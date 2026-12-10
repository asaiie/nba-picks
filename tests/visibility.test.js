import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { onRequest } from '../server/api.js';

function database(t) {
  const dir = mkdtempSync(join(tmpdir(), 'nba-visibility-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (sql, args = [], script = false) => {
    const result = spawnSync('python3', ['-c', `import sqlite3,json,sys
c=sqlite3.connect(sys.argv[1]); c.row_factory=sqlite3.Row
sql,args,script=json.loads(sys.stdin.read())
if script: c.executescript(sql); rows=[]; changes=0
else:
 cur=c.execute(sql,args); rows=[dict(r) for r in cur.fetchall()]; changes=max(cur.rowcount,0)
c.commit(); print(json.dumps({'results':rows,'meta':{'changes':changes}}))`, join(dir, 'db.sqlite')], { input: JSON.stringify([sql, args, script]), encoding: 'utf8' });
    if (result.status) throw Error(result.stderr);
    return JSON.parse(result.stdout);
  };
  for (const file of ['0001.sql', '0004_result_sync.sql', '0008_state_version.sql'])
    run(readFileSync(new URL('../migrations/' + file, import.meta.url), 'utf8'), [], true);
  const statement = (sql, args = []) => ({ run: async () => run(sql, args), all: async () => run(sql, args), first: async () => run(sql, args).results[0] || null });
  return { run, prepare: (sql) => ({ ...statement(sql), bind: (...args) => statement(sql, args) }) };
}

async function state(DB, token) {
  const headers = token ? { Cookie: 'nba_session=' + token } : {};
  const response = await onRequest({ env: { DB }, request: new Request('https://nba.amitsai.com/api/state', { headers }) });
  assert.equal(response.status, 200);
  return (await response.json()).picks;
}

test("other players' picks are hidden until tip-off, own picks always visible", async (t) => {
  const DB = database(t), now = Date.now();
  const games = [
    ['future', 'scheduled', now + 3600000, null],
    ['started', 'scheduled', now - 60000, null],
    ['final', 'final', now - 86400000, 'BOS'],
    ['postponed', 'postponed', now + 3600000, null],
  ];
  for (const [id, status, tipoff, winner] of games)
    DB.run("INSERT INTO games(id,home,away,tipoff,day,status,winner) VALUES(?,'BOS','NYK',?,'2026-11-14',?,?)", [id, tipoff, status, winner]);
  for (const user of [1, 2])
    for (const [id] of games) DB.run('INSERT INTO picks VALUES(?,?,?,?)', [user, id, user === 1 ? 'BOS' : 'NYK', now - 1000]);
  for (const [user, token] of [[1, 'admin-token'], [2, 'friend-token']])
    DB.run('INSERT INTO sessions VALUES(?,?,?)', [createHash('sha256').update(token).digest('hex'), user, now + 86400000]);

  const find = (picks, user, game) => picks.find((p) => p.user_id === user && p.game_id === game);
  const visible = { future: false, started: true, final: true, postponed: false };

  // The admin is also a player and gets no early look.
  for (const [me, other, token] of [[1, 2, 'admin-token'], [2, 1, 'friend-token']]) {
    const picks = await state(DB, token);
    for (const [id] of games) {
      const mine = find(picks, me, id);
      assert.equal(mine.hidden, 0, `own pick on ${id}`);
      assert.equal(mine.team, me === 1 ? 'BOS' : 'NYK');
      const theirs = find(picks, other, id);
      assert.ok(theirs, `other player's pick on ${id} is listed`);
      if (visible[id]) {
        assert.equal(theirs.hidden, 0);
        assert.equal(theirs.team, other === 1 ? 'BOS' : 'NYK');
      } else {
        assert.equal(theirs.hidden, 1, `${id} is hidden`);
        assert.equal(theirs.team, null);
        assert.equal(theirs.updated, null);
      }
    }
  }

  const guest = await state(DB);
  for (const p of guest) assert.equal(Boolean(p.hidden), !visible[p.game_id]);
  assert.ok(guest.filter((p) => p.hidden).every((p) => p.team === null && p.updated === null));
});

test('state snapshot is reused until a write bumps the version, and reveals at tip-off', async (t) => {
  const DB = database(t), now = Date.now();
  let reads = 0;
  const counting = { ...DB, prepare: (sql) => { if (/FROM picks/.test(sql)) reads++; return DB.prepare(sql); } };
  DB.run("INSERT INTO games(id,home,away,tipoff,day) VALUES('soon','BOS','NYK',?,'2026-11-14')", [now + 1500]);
  DB.run("INSERT INTO picks VALUES(2,'soon','NYK',?)", [now]);

  assert.equal((await state(counting)).length, 1);
  assert.equal((await state(counting))[0].hidden, 1);
  assert.equal(reads, 1, 'unchanged version reuses the snapshot');

  DB.run("UPDATE picks SET team='BOS' WHERE game_id='soon'");
  DB.run("INSERT INTO picks VALUES(1,'soon','BOS',?)", [now]);
  assert.equal((await state(counting)).length, 2, 'writes invalidate the snapshot');
  assert.equal(reads, 2);

  await new Promise((r) => setTimeout(r, 1600));
  const revealed = await state(counting);
  assert.ok(revealed.every((p) => p.hidden === 0 && p.team === 'BOS'), 'tip-off reveals without a write');
  assert.equal(reads, 2);
});
