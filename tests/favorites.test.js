import test from "node:test";
import assert from "node:assert/strict";
import { probability, topCandidates, refreshFavorites, SERIES } from "../server/favorites.js";

const market = (name, bid, ask, last, extra = {}) => ({
  event_ticker: "KXNBAMVP-27",
  status: "active",
  yes_sub_title: name,
  yes_bid_dollars: String(bid),
  yes_ask_dollars: String(ask),
  last_price_dollars: String(last),
  ...extra,
});

test("probability uses the bid/ask midpoint, falling back to the last trade", () => {
  assert.equal(probability(market("A", 0.66, 0.68, 0.5)), 0.67);
  assert.equal(probability(market("B", 0, 0.06, 0.16)), 0.06);
  assert.equal(probability(market("C", 0.3, 0, 0.1)), 0.3);
  assert.equal(probability(market("D", 0, 0, 0.04)), 0.04);
});

test("top candidates keep this season's open markets, sorted and capped", () => {
  const top = topCandidates(
    [
      market("Luka Dončić", 0.21, 0.22, 0.22),
      market("Victor Wembanyama", 0.67, 0.68, 0.67),
      market("Old Season", 0.9, 0.95, 0.9, { event_ticker: "KXNBAMVP-26" }),
      market("Closed", 0.5, 0.6, 0.5, { status: "closed" }),
      market("Nobody", 0, 0, 0),
      ...["C", "D", "E", "F"].map((n, i) => market(n, 0.01 * (i + 1), 0.01 * (i + 2), 0)),
    ],
    "KXNBAMVP",
    3,
  );
  assert.deepEqual(top, [
    { name: "Victor Wembanyama", prob: 0.675 },
    { name: "Luka Dončić", prob: 0.215 },
    { name: "F", prob: 0.045 },
  ]);
});

function fakeDb(rows = new Map()) {
  return {
    rows,
    prepare(sql) {
      const stmt = {
        bind: (...args) => ({ sql, args }),
        first: async () => ({
          u: rows.size ? Math.max(...[...rows.values()].map((r) => r.updated)) : null,
        }),
      };
      return stmt;
    },
    async batch(statements) {
      for (const { args: [category, candidates, updated] } of statements)
        rows.set(category, { candidates: JSON.parse(candidates), updated });
    },
  };
}

test("refresh skips fresh odds, and a failing award keeps its last odds", async () => {
  const DB = fakeDb();
  let calls = 0;
  const fetcher = async (url) => {
    calls++;
    const series = new URL(url).searchParams.get("series_ticker");
    if (series === "KXNBAEXEC") return new Response("down", { status: 503 });
    return Response.json({ markets: [market("X", 0.4, 0.5, 0.4, { event_ticker: series + "-27" })] });
  };
  const first = await refreshFavorites({ DB }, { fetcher, now: 1000 });
  assert.equal(calls, 9);
  assert.equal(first.updated.length, 8);
  assert.match(first.errors[0], /^EOTY: HTTP 503/);
  assert.deepEqual(DB.rows.get("MVP").candidates, [{ name: "X", prob: 0.45 }]);

  // Refreshes at most once a day, even with EOTY missing.
  calls = 0;
  assert.deepEqual(await refreshFavorites({ DB }, { fetcher, now: 2000 }), { skipped: true });
  assert.equal(calls, 0);
  await refreshFavorites({ DB }, { fetcher, now: 1000 + 86400000 });
  assert.equal(calls, 9);
  assert.equal(Object.keys(SERIES).length, 9);
});
