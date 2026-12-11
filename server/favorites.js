// Award favorites from Kalshi's public market data (no credentials needed).
// The Worker cron calls refreshFavorites every 30 minutes; it fetches only
// once the stored odds are older than REFRESH.
const BASE = "https://api.elections.kalshi.com/trade-api/v2";
export const SERIES = {
  MVP: "KXNBAMVP",
  DPOY: "KXNBADPOY",
  ROTY: "KXNBAROY",
  "6MOTY": "KXNBASIXTH",
  MIP: "KXNBAMIMP",
  CPOTY: "KXNBACLUTCH",
  COTY: "KXNBACOY",
  EOTY: "KXNBAEXEC",
  FMVP: "KXNBAFINMVP",
};
const SEASON = "27"; // Kalshi event suffix for the 2026-27 season
const REFRESH = 24 * 3600000;
export const TOP = 5;
// Win probability for one candidate market: the bid/ask midpoint when the book
// is two-sided. Otherwise the last trade, kept within the one quote there is,
// since a stale trade in a thin market can be far from where it trades now.
export function probability(m) {
  const bid = Number(m.yes_bid_dollars) || 0,
    ask = Number(m.yes_ask_dollars) || 0;
  let p = Number(m.last_price_dollars) || 0;
  if (bid > 0 && ask > 0) p = (bid + ask) / 2;
  else {
    if (ask > 0) p = Math.min(p, ask);
    if (bid > 0) p = Math.max(p, bid);
  }
  return p;
}
export function topCandidates(markets, series, k = TOP) {
  return markets
    .filter((m) => m.event_ticker === `${series}-${SEASON}` && m.status === "active" && m.yes_sub_title)
    .map((m) => ({ name: m.yes_sub_title, prob: Math.round(probability(m) * 1000) / 1000 }))
    .filter((c) => c.prob > 0)
    .sort((a, b) => b.prob - a.prob || a.name.localeCompare(b.name))
    .slice(0, k);
}
export async function refreshFavorites(env, { fetcher = fetch, now = Date.now(), force = false } = {}) {
  const db = env.DB;
  // At most one refresh per REFRESH; an award that failed keeps its old odds until the next one.
  const last = await db.prepare("SELECT MAX(updated) AS u FROM award_odds").first();
  if (!force && last?.u != null && now - last.u < REFRESH) return { skipped: true };
  const report = { updated: [], errors: [] };
  const statements = [];
  for (const [category, series] of Object.entries(SERIES)) {
    try {
      const r = await fetcher(`${BASE}/markets?series_ticker=${series}&status=open&limit=1000`);
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const top = topCandidates((await r.json()).markets || [], series);
      if (!top.length) throw Error("no open markets");
      statements.push(
        db.prepare(
          "INSERT INTO award_odds VALUES(?,?,?) ON CONFLICT(category) DO UPDATE SET candidates=excluded.candidates,updated=excluded.updated",
        ).bind(category, JSON.stringify(top), now),
      );
      report.updated.push(category);
    } catch (e) {
      // Keep the last good odds for this award.
      report.errors.push(`${category}: ${e.message}`);
    }
  }
  if (statements.length) await db.batch(statements);
  if (report.errors.length) console.warn("Award favorites:", report.errors.join("; "));
  return report;
}
