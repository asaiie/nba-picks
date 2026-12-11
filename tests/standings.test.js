import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseConference, refreshStandings } from "../server/standings.js";
import { EAST, WEST } from "../shared.js";
const fixture = JSON.parse(readFileSync(new URL("./fixtures/standings.json", import.meta.url)));
const conf = (abbr) => fixture.children.find((c) => c.abbreviation === abbr);

test("parses seeds 1-10 with ESPN codes mapped to ours", () => {
  const east = parseConference(conf("East"), EAST),
    west = parseConference(conf("West"), WEST);
  assert.equal(east.length, 15);
  assert.deepEqual(east[0], { team: "PHI", wins: 18, losses: 7 });
  assert.equal(east[5].team, "NYK");
  assert.deepEqual(west[0], { team: "SAS", wins: 20, losses: 5 });
  assert.equal(west[7].team, "GSW");
});

test("rejects incomplete or inconsistent conferences", () => {
  const short = structuredClone(conf("East"));
  short.standings.entries.pop();
  assert.throws(() => parseConference(short, EAST), /expected 15/);
  assert.throws(() => parseConference(conf("West"), EAST), /unexpected team/);
  const dup = structuredClone(conf("East"));
  dup.standings.entries[0].stats.find((s) => s.name === "playoffSeed").value = 2;
  dup.standings.entries[1].stats.find((s) => s.name === "playoffSeed").value = 2;
  assert.throws(() => parseConference(dup, EAST), /bad seeds/);
});

test("refreshes at most daily and keeps old standings on a bad feed", async () => {
  const rows = new Map();
  const DB = {
    prepare: (sql) => ({
      first: async () => ({ u: rows.size ? Math.max(...[...rows.values()].map((r) => r.updated)) : null }),
      bind: (...args) => ({ args }),
    }),
    batch: async (list) => list.forEach(({ args: [c, teams, updated] }) => rows.set(c, { teams: JSON.parse(teams), updated })),
  };
  let calls = 0;
  const good = async () => (calls++, Response.json(fixture));
  assert.deepEqual(await refreshStandings({ DB }, { fetcher: good, now: 1000 }), { updated: ["east", "west"] });
  assert.equal(rows.get("west").teams[0].team, "SAS");
  assert.deepEqual(await refreshStandings({ DB }, { fetcher: good, now: 2000 }), { skipped: true });
  assert.equal(calls, 1);
  const broken = async () => Response.json({ children: [conf("East")] });
  const r = await refreshStandings({ DB }, { fetcher: broken, now: 1000 + 86400000 });
  assert.ok(r.error);
  assert.equal(rows.get("east").updated, 1000);
});
