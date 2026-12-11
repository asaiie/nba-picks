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
  for (const file of ['0001.sql', '0004_result_sync.sql', '0008_state_version.sql', '0009_pick_sequence.sql', '0010_cup_final.sql', '0011_award_odds.sql', '0012_current_standings.sql'])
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
    for (const [id] of games) DB.run('INSERT INTO picks(user_id,game_id,team,updated) VALUES(?,?,?,?)', [user, id, user === 1 ? 'BOS' : 'NYK', now - 1000]);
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

test('state snapshot: picks refresh incrementally, other writes reload, tip-off reveals', async (t) => {
  const DB = database(t), now = Date.now();
  const reads = { full: 0, delta: 0 };
  const counting = { ...DB, prepare: (sql) => {
    if (/^SELECT user_id,game_id,team,updated,seq FROM picks$/.test(sql)) reads.full++;
    if (/FROM picks WHERE seq>\?/.test(sql)) reads.delta++;
    return DB.prepare(sql);
  } };
  DB.run("INSERT INTO games(id,home,away,tipoff,day) VALUES('soon','BOS','NYK',?,'2026-11-14')", [now + 1500]);
  DB.run("INSERT INTO games(id,home,away,tipoff,day) VALUES('later','BOS','NYK',?,'2026-11-15')", [now + 86400000]);
  DB.run("INSERT INTO picks(user_id,game_id,team,updated) VALUES(2,'soon','NYK',?)", [now]);
  DB.run('INSERT INTO sessions VALUES(?,?,?)', [createHash('sha256').update('friend').digest('hex'), 2, now + 86400000]);

  assert.equal((await state(counting)).length, 1);
  assert.equal((await state(counting))[0].hidden, 1);
  assert.deepEqual(reads, { full: 1, delta: 0 }, 'unchanged state reuses the snapshot');

  // Writers that do not set seq (migrations, console) are numbered by triggers.
  DB.run("UPDATE picks SET team='BOS' WHERE game_id='soon'");
  DB.run("INSERT INTO picks(user_id,game_id,team,updated) VALUES(1,'soon','BOS',?)", [now]);
  // The pick endpoint numbers its own writes.
  const pick = (team) => onRequest({ env: { DB: counting }, request: new Request('https://nba.amitsai.com/api/pick', {
    method: 'POST', headers: { Origin: 'https://nba.amitsai.com', Cookie: 'nba_session=friend' }, body: JSON.stringify({ game_id: 'later', team }) }) });
  assert.equal((await pick('NYK')).status, 200);
  assert.equal((await pick('BOS')).status, 200);
  let picks = await state(counting);
  assert.equal(picks.length, 3);
  assert.deepEqual(reads, { full: 1, delta: 1 }, 'pick changes read only the changed rows');
  assert.equal(DB.run("SELECT team FROM picks WHERE game_id='later'").results[0].team, 'BOS');

  DB.run("DELETE FROM picks WHERE user_id=1");
  assert.equal((await state(counting)).length, 2, 'deletes force a full reload');
  assert.equal(reads.full, 2);

  await new Promise((r) => setTimeout(r, 1600));
  picks = await state(counting);
  assert.ok(picks.filter((p) => p.game_id === 'soon').every((p) => p.hidden === 0 && p.team === 'BOS'), 'tip-off reveals without a write');
  assert.deepEqual(reads, { full: 2, delta: 1 });
});

test('pick and prediction changes are rate limited per account', async (t) => {
  const DB = database(t), now = Date.now();
  DB.run("INSERT INTO games(id,home,away,tipoff,day) VALUES('later','BOS','NYK',?,'2026-11-15')", [now + 86400000]);
  DB.run('INSERT INTO sessions VALUES(?,?,?)', [createHash('sha256').update('friend').digest('hex'), 2, now + 86400000]);
  const keys = [];
  const WRITE_LIMITER = { limit: async ({ key }) => ({ success: keys.push(key) <= 1 }) };
  const post = (path, body) => onRequest({ env: { DB, WRITE_LIMITER }, request: new Request('https://nba.amitsai.com/api/' + path, {
    method: 'POST', headers: { Origin: 'https://nba.amitsai.com', Cookie: 'nba_session=friend' }, body: JSON.stringify(body) }) });
  assert.equal((await post('pick', { game_id: 'later', team: 'BOS' })).status, 200);
  const limited = await post('pick', { game_id: 'later', team: 'NYK' });
  assert.equal(limited.status, 429);
  assert.equal((await post('prediction', { category: 'MVP', value: 'x' })).status, 429);
  assert.deepEqual(keys, ['user:2', 'user:2', 'user:2']);
  assert.equal(DB.run("SELECT team FROM picks WHERE game_id='later'").results[0].team, 'BOS');
});
