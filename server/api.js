import { runSync, syncStatus } from './results.js';
import { canonicalAwardName } from "../award-directory.js";
import { seasonPredictionsLocked, AWARDS, TEAMS, validPrediction, easternDay } from "../shared.js";
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
const hex = (bytes) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
async function hash(value) {
  return hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
}
async function password(value, salt = random()) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(value),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 100000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return `${salt}:${hex(new Uint8Array(bits))}`;
}
function equal(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
// Polling reads every game and pick; D1 bills each row read. state_version
// (bumped by triggers on writes to games, predictions, outcomes, users and pick
// deletes) lets a warm isolate reuse its last snapshot. Pick inserts and edits
// instead raise picks.seq, so a poll after a pick reads only the changed picks
// through the picks_seq index. Keyed by binding so separate databases never
// share a snapshot.
const snapshots = new WeakMap();
const pickKey = (p) => p.user_id + ":" + p.game_id;
async function snapshot(db) {
  const head = await db
    .prepare(
      "SELECT v,(SELECT MAX(seq) FROM picks) AS seq FROM state_version WHERE id=1",
    )
    .first();
  const version = head?.v,
    seq = head?.seq ?? 0;
  const cached = snapshots.get(db);
  if (version != null && cached?.version === version) {
    if (seq > cached.seq) {
      const { results } = await db
        .prepare("SELECT user_id,game_id,team,updated,seq FROM picks WHERE seq>?")
        .bind(cached.seq)
        .all();
      for (const p of results) cached.picks.set(pickKey(p), p);
      cached.seq = Math.max(cached.seq, seq, ...results.map((p) => p.seq));
    }
    return cached;
  }
  // Read after the version and seq: a concurrent write leaves a newer version
  // or seq for the next request to notice, never stale data under a current one.
  const [users, games, picks, predictions, outcomes, odds, current] = await Promise.all(
    [
      "SELECT id,name FROM users ORDER BY id",
      // No ORDER BY: without an index, D1 bills the sort as a second pass over
      // every game. Sorted below instead.
      "SELECT * FROM games",
      "SELECT user_id,game_id,team,updated,seq FROM picks",
      "SELECT * FROM predictions",
      "SELECT * FROM outcomes",
      "SELECT * FROM award_odds",
      "SELECT * FROM current_standings",
    ].map((sql) => db.prepare(sql).all()),
  );
  games.results.sort(
    (a, b) => a.tipoff - b.tipoff || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const parse = (rows) =>
    rows.map((p) => ({ ...p, value: JSON.parse(p.value) }));
  const data = {
    version,
    seq,
    users: users.results,
    games: games.results,
    gameById: new Map(games.results.map((g) => [g.id, g])),
    picks: new Map(picks.results.map((p) => [pickKey(p), p])),
    predictions: parse(predictions.results),
    outcomes: parse(outcomes.results),
    favorites: odds.results.map((o) => ({ ...o, candidates: JSON.parse(o.candidates) })),
    standings: current.results.map((c) => ({ ...c, teams: JSON.parse(c.teams) })),
  };
  if (version != null) snapshots.set(db, data);
  return data;
}
export async function onRequest({ request, env }) {
  const url = new URL(request.url),
    path = url.pathname.replace("/api/", ""),
    db = env.DB,
    now = Date.now();
  if (!db)
    return json(
      {
        error:
          "Database is not connected. Add the Cloudflare D1 binding named DB and initialize it.",
      },
      503,
    );
  if (!["GET", "POST"].includes(request.method))
    return json({ error: "Method not allowed" }, 405);
  if (request.method === "POST" && request.headers.get("Origin") !== url.origin)
    return json({ error: "Invalid request origin" }, 403);
  try {
    const query = (sql, ...args) => db.prepare(sql).bind(...args);
    if (path === "accounts" && request.method === "GET") {
      const { results } = await query(
        "SELECT id,name,password IS NOT NULL AS registered FROM users ORDER BY id",
      ).all();
      return json(results);
    }
    if (path === "login" && request.method === "POST") {
      const body = await request.json();
      if (
        typeof body.password !== "string" ||
        body.password.length < 8 ||
        body.password.length > 128
      )
        return json({ error: "Use a password of 8–128 characters." }, 400);
      const who = await query(
        "SELECT * FROM users WHERE id=?",
        Number(body.id) || 0,
      ).first();
      if (!who) return json({ error: "Choose an account from the list." }, 400);
      const key = `login:${request.headers.get("CF-Connecting-IP") || "local"}:${who.id}`;
      await query(
        "INSERT INTO attempts(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END",
        key,
        now + 900000,
        now,
        now,
      ).run();
      const attempts = await query(
        "SELECT count FROM attempts WHERE key=?",
        key,
      ).first();
      if (attempts.count > 15)
        return json(
          { error: "Too many attempts. Try again in 15 minutes." },
          429,
        );
      if (!who.password) {
        if (body.setup !== true)
          return json(
            {
              error:
                "Your password was reset. Confirm a new password to finish setup.",
              code: "SETUP_REQUIRED",
            },
            409,
          );
        const result = await query(
          "UPDATE users SET password=? WHERE id=? AND password IS NULL",
          await password(body.password),
          who.id,
        ).run();
        if (!result.meta.changes)
          return json(
            { error: "Account was already claimed. Please sign in." },
            409,
          );
      } else if (
        !equal(
          await password(body.password, who.password.split(":")[0]),
          who.password,
        )
      )
        return json({ error: "Incorrect password." }, 401);
      await query("DELETE FROM attempts WHERE key=?", key).run();
      const token = random();
      await query(
        "INSERT INTO sessions VALUES(?,?,?)",
        await hash(token),
        who.id,
        now + 30 * 86400000,
      ).run();
      const response = json({ id: who.id, name: who.name, admin: who.admin });
      response.headers.set(
        "Set-Cookie",
        `nba_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`,
      );
      return response;
    }
    const token = request.headers
      .get("Cookie")
      ?.match(/(?:^|;\s*)nba_session=([^;]+)/)?.[1];
    const user = token
      ? await query(
          "SELECT u.id,u.name,u.admin FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?",
          await hash(token),
          now,
        ).first()
      : null;
    if (!user && !(path === "state" && request.method === "GET"))
      return json({ error: "Please sign in." }, 401);
    if (path === "logout" && request.method === "POST") {
      await query(
        "DELETE FROM sessions WHERE token=?",
        await hash(token),
      ).run();
      const response = json({ ok: true });
      response.headers.set(
        "Set-Cookie",
        "nba_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0",
      );
      return response;
    }
    if (path === "state" && request.method === "GET") {
      const data = await snapshot(db);
      // Other players' picks stay hidden until tip-off (or a final result).
      // Hidden picks reveal only that a pick exists: no team, no timestamp.
      // Visibility depends on the current time, so it is applied per request.
      const picks = Array.from(data.picks.values(), (p) => {
        const g = data.gameById.get(p.game_id);
        const shown =
          p.user_id === user?.id || g.tipoff <= now || g.status === "final";
        return {
          user_id: p.user_id,
          game_id: p.game_id,
          team: shown ? p.team : null,
          updated: shown ? p.updated : null,
          hidden: shown ? 0 : 1,
        };
      });
      return json({
        user,
        ...(user?.admin ? { sync: await syncStatus(db) } : {}),
        users: data.users,
        games: data.games,
        picks,
        predictions: data.predictions,
        outcomes: data.outcomes,
        favorites: data.favorites,
        standings: data.standings,
        now,
      });
    }
    if (request.method !== "POST") return json({ error: "Not found" }, 404);
    const body = await request.json();
    // Caps how fast one account can churn picks and predictions: each change
    // costs D1 writes, and prediction changes force every poller to re-read.
    if (
      (path === "pick" || path === "prediction") &&
      env.WRITE_LIMITER &&
      !(await env.WRITE_LIMITER.limit({ key: "user:" + user.id })).success
    )
      return json(
        { error: "Too many changes. Wait a minute and try again." },
        429,
      );
    if (path === "pick") {
      const result = await query(
        "INSERT INTO picks(user_id,game_id,team,updated,seq) SELECT ?,id,?,?,(SELECT COALESCE(MAX(seq),0)+1 FROM picks) FROM games WHERE id=? AND status='scheduled' AND tipoff>? AND (home=? OR away=?) ON CONFLICT(user_id,game_id) DO UPDATE SET team=excluded.team,updated=excluded.updated,seq=excluded.seq",
        user.id,
        body.team,
        now,
        body.game_id,
        now,
        body.team,
        body.team,
      ).run();
      if (!result.meta.changes)
        return json(
          { error: "This game is locked or the selection is invalid." },
          409,
        );
      return json({ ok: true });
    }
    if (path === "prediction") {
      if (seasonPredictionsLocked(now))
        return json({ error: "Season predictions locked on October 21 at 7:00 PM Eastern." }, 409);
      if (AWARDS.includes(body.category) && body.category !== "EOTY") {
        const canonical =
          typeof body.value === "string"
            ? canonicalAwardName(body.category, body.value)
            : null;
        if (canonical === null)
          return json({ error: "Choose a name from the award selector." }, 400);
        body.value = canonical;
      }

      if (!validPrediction(body.category, body.value))
        return json(
          {
            error:
              "Invalid prediction. Teams cannot repeat within a conference.",
          },
          400,
        );
      await query(
        "INSERT INTO predictions VALUES(?,?,?,?) ON CONFLICT(user_id,category) DO UPDATE SET value=excluded.value,updated=excluded.updated",
        user.id,
        body.category,
        JSON.stringify(body.value),
        now,
      ).run();
      return json({ ok: true });
    }
    if (!user.admin) return json({ error: "Admin access required." }, 403);
    if (path === "admin/sync") return json(await runSync(env, { dryRun: body.dryRun === true }));
    if (path === "admin/auto-result") {
      await query('UPDATE games SET manual_result=0 WHERE id=?',body.id).run();
      return json({ok:true});
    }
    if (path === "admin/game") {
      const { id, home, away, status, winner } = body,
        tipoff = Number(body.tipoff);
      if (
        typeof id !== "string" ||
        !id.trim() ||
        id.length > 80 ||
        !TEAMS.includes(home) ||
        !TEAMS.includes(away) ||
        home === away ||
        !Number.isFinite(tipoff) ||
        tipoff < Date.UTC(2026, 6, 1) ||
        tipoff > Date.UTC(2027, 6, 1) ||
        !["scheduled", "postponed", "canceled", "final"].includes(status) ||
        (status === "final" && ![home, away].includes(winner))
      )
        return json(
          { error: "Check the teams, date, status, and winner." },
          400,
        );
      const previous = await query(
        "SELECT * FROM games WHERE id=?",
        id,
      ).first();
      if (previous && (previous.home !== home || previous.away !== away))
        return json(
          {
            error:
              "Teams on an existing game cannot be changed. Cancel it and add the correct matchup.",
          },
          400,
        );
      await query(
        "INSERT INTO games(id,home,away,tipoff,day,status,winner,manual_result,result_source) VALUES(?,?,?,?,?,?,?,1,'manual') ON CONFLICT(id) DO UPDATE SET tipoff=excluded.tipoff,day=excluded.day,status=excluded.status,winner=excluded.winner,manual_result=1,result_source='manual',home_score=NULL,away_score=NULL,result_updated=NULL",
        id,
        home,
        away,
        tipoff,
        easternDay(tipoff),
        status,
        status === "final" ? winner : null,
      ).run();
      return json({ ok: true });
    }
    if (path === "admin/outcome") {
      if (!validPrediction(body.category, body.value))
        return json({ error: "Invalid outcome." }, 400);
      await query(
        "INSERT INTO outcomes VALUES(?,?) ON CONFLICT(category) DO UPDATE SET value=excluded.value",
        body.category,
        JSON.stringify(body.value),
      ).run();
      return json({ ok: true });
    }
    if (path === "admin/reset") {
      const id = Number(body.id);
      if (![2, 3, 4, 5].includes(id))
        return json({ error: "Only friend accounts can be reset here." }, 400);
      await db.batch([
        query("UPDATE users SET password=NULL WHERE id=?", id),
        query("DELETE FROM sessions WHERE user_id=?", id),
        query("DELETE FROM attempts WHERE key LIKE ?", `login:%:${id}`),
      ]);
      return json({ ok: true });
    }
    return json({ error: "Not found" }, 404);
  } catch (error) {
    console.error(error);
    return json(
      {
        error: "Request failed. Check that the database has been initialized.",
      },
      500,
    );
  }
}
