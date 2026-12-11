// Current conference standings from ESPN's public standings feed, for the Season page.
// The Worker cron calls refreshStandings every 30 minutes; it fetches only once
// the stored standings are older than REFRESH.
import { EAST, WEST } from "../shared.js";
import { teamCode } from "./results.js";
const FEED = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings?season=2027&seasontype=2";
const REFRESH = 24 * 3600000;
// One conference from the feed, all 15 teams in seed order (the page shows 10; the rest
// let a pick be measured as 1-2 seeds off). Throws unless it is complete and consistent.
export function parseConference(child, teams) {
  const rows = (child?.standings?.entries || []).map((e) => {
    const stat = (name) => Number(e.stats?.find((s) => s.name === name)?.value);
    return { team: teamCode(e.team?.abbreviation), seed: stat("playoffSeed"), wins: stat("wins"), losses: stat("losses") };
  });
  if (rows.length !== teams.length) throw Error(`expected ${teams.length} teams, got ${rows.length}`);
  rows.sort((a, b) => a.seed - b.seed);
  rows.forEach((r, i) => {
    if (!teams.includes(r.team)) throw Error(`unexpected team ${r.team}`);
    if (r.seed !== i + 1) throw Error(`bad seeds near ${r.team}`);
    if (![r.wins, r.losses].every((n) => Number.isInteger(n) && n >= 0)) throw Error(`bad record for ${r.team}`);
  });
  return rows.map(({ team, wins, losses }) => ({ team, wins, losses }));
}
export async function refreshStandings(env, { fetcher = fetch, now = Date.now(), force = false } = {}) {
  const db = env.DB;
  const last = await db.prepare("SELECT MAX(updated) AS u FROM current_standings").first();
  if (!force && last?.u != null && now - last.u < REFRESH) return { skipped: true };
  try {
    const r = await fetcher(FEED);
    if (!r.ok) throw Error(`HTTP ${r.status}`);
    const children = (await r.json()).children || [];
    const find = (abbr) => children.find((c) => c.abbreviation === abbr);
    const conferences = { east: parseConference(find("East"), EAST), west: parseConference(find("West"), WEST) };
    await db.batch(
      Object.entries(conferences).map(([conference, teams]) =>
        db
          .prepare(
            "INSERT INTO current_standings VALUES(?,?,?) ON CONFLICT(conference) DO UPDATE SET teams=excluded.teams,updated=excluded.updated",
          )
          .bind(conference, JSON.stringify(teams), now),
      ),
    );
    return { updated: Object.keys(conferences) };
  } catch (e) {
    // Keep the last good standings; the next daily refresh tries again.
    console.warn("Current standings:", e.message);
    return { error: e.message };
  }
}
