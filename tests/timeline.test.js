import { test } from "node:test";
import assert from "node:assert/strict";
import { accuracyTimeline, standings } from "../shared.js";
test("daily accuracy accumulates finals by day and ends at the standings", () => {
  const users = [{ id: 1, name: "A" }, { id: 2, name: "B" }];
  const games = [
    { id: "a", day: "2026-10-21", status: "final", winner: "BOS" },
    { id: "b", day: "2026-10-20", status: "final", winner: "NYK" },
    { id: "c", day: "2026-10-21", status: "final", winner: "MIA" },
    { id: "d", day: "2026-10-22", status: "scheduled" },
    { id: "e", day: "2026-10-22", status: "postponed" },
  ];
  const picks = [
    { user_id: 1, game_id: "a", team: "BOS" },
    { user_id: 1, game_id: "b", team: "NYK" },
    { user_id: 2, game_id: "c", team: "ORL" },
    { user_id: 2, game_id: "d", team: "LAL" },
  ];
  const t = accuracyTimeline(users, games, picks);
  assert.deepEqual(t.days, ["2026-10-20", "2026-10-21"]);
  assert.deepEqual(t.series[0].pts, [[1, 1], [2, 3]]);
  assert.deepEqual(t.series[1].pts, [[0, 1], [0, 3]]);
  for (const row of standings(users, games, picks)) {
    const last = t.series.find((s) => s.id === row.id).pts.at(-1);
    assert.deepEqual(last, [row.correct, row.total]);
  }
});
