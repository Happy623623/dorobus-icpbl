// 진짜 서버 + 소켓 손님 셋: 둘이 같은 판을 고치고, 셋째 화면에 1초 안에 전구가 보이는가 · DB 에 남는가 · 다시 켜도 남는가
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io as connect } from 'socket.io-client';
import { startServer } from '../index.mjs';

function client(port, name, extra = {}) {
  const s = connect('http://localhost:' + port, { transports: ['websocket'], forceNew: true });
  const seen = [];
  s.onAny((ev, p) => seen.push({ ev, p, t: Date.now() }));
  const call = (ev, p) => new Promise((r) => s.emit(ev, p, r));
  const wait = (ev, ms = 3000, pred = () => true) => new Promise((res, rej) => {
    const hit = seen.find((x) => x.ev === ev && pred(x.p));
    if (hit) return res(hit);
    const t = setTimeout(() => { s.offAny(f); rej(new Error(name + ': ' + ev + ' 안 옴')); }, ms);
    const f = (e, p) => { if (e === ev && pred(p)) { clearTimeout(t); s.offAny(f); res({ ev, p, t: Date.now() }); } };
    s.onAny(f);
  });
  return { s, seen, call, wait, hello: () => call('hello', { name, ...extra }) };
}

test('둘이 같은 판 → 통과 → 셋째 화면에 1초 안에 전구, DB 에 기록·개념 도감·등급·능력치', async () => {
  const srv = await startServer({ port: 0, quiet: true, matchWaitMs: 500 });
  // 민서는 메이킹 Lv.6 (회로 자리 도우미), 지안은 메이킹 Lv.2 · 컴퓨팅 Lv.4
  const XP = [{ M: 100, C: 300 }, { M: 500, C: 100 }, {}];
  const [a, b, w] = ['지안', '민서', '구경'].map((n, i) => client(srv.port, n, { xp: XP[i] }));
  try {
    for (const c of [a, b, w]) assert.equal((await c.hello()).ok, true);
    await a.call('match:find', { faultId: 'wheel-3-10', role: 'code' });
    await b.call('match:find', { faultId: 'wheel-3-10' });
    const fa = (await a.wait('match:found')).p, fb = (await b.wait('match:found')).p;
    assert.equal(fa.sessionId, fb.sessionId);
    assert.equal(fb.role, 'circuit');
    assert.equal(fa.helperPair, true);
    const sid = fa.sessionId;
    assert.equal((await a.call('board:intent', { sessionId: sid, key: 'ledFlip', value: false })).why, 'not-your-hand');
    await a.call('board:intent', { sessionId: sid, key: 'op', value: '<' });
    const patch = await b.wait('board:patch', 1000, (p) => p.key === 'op');
    assert.equal(patch.p.by, 'code');
    await a.call('board:intent', { sessionId: sid, key: 'limit', value: 50 });
    await b.call('board:intent', { sessionId: sid, key: 'ledFlip', value: false });
    const h = await a.call('board:hint', { sessionId: sid, n: 1 });
    assert.deepEqual(h, { ok: true, n: 1, grade: 'A' });
    await a.call('board:ready', { sessionId: sid, ready: true });
    await b.call('board:ready', { sessionId: sid, ready: true });
    const t0 = Date.now();
    assert.equal((await a.call('board:test', { sessionId: sid })).pass, true);
    const bulb = await w.wait('island:bulb', 1000);
    assert.ok(bulb.t - t0 < 1000, '셋째 화면까지 ' + (bulb.t - t0) + 'ms');
    assert.deepEqual(bulb.p.target, { line: 3, bulb: 10 });
    assert.deepEqual(bulb.p.names.sort(), ['민서', '지안']);
    assert.equal(bulb.p.grade, 'S', '전구 빛 = 둘 중 높은 등급');
    const ra = (await a.wait('player:reward')).p, rb = (await b.wait('player:reward')).p;
    assert.equal(ra.grade, 'A'); assert.equal(ra.field, 'C'); assert.equal(ra.xpGain, 50);
    assert.equal(rb.grade, 'S'); assert.equal(rb.field, 'M'); assert.equal(rb.helper, true);
    assert.deepEqual(rb.stats.xp, { M: 580, C: 100, I: 0, D: 0 });
    assert.equal(a.seen.filter((x) => x.ev === 'island:bulb').length, 0);
    const res = (await b.wait('board:result')).p;
    assert.equal(res.solved.target.line, 3);
    // 채팅은 가려서 채널에
    await w.call('chat:send', { text: '내 카톡 아이디 abc1234' });
    const chat = await a.wait('chat:post', 1000, (p) => p.from === '구경');
    assert.equal(chat.p.text.includes('abc1234'), false);
    // DB
    await srv.store.flush();
    const rec = await srv.store.recentRecords(5);
    assert.equal(rec.length, 1);
    assert.equal(rec[0].fault, 'wheel-3-10');
    assert.equal(rec[0].grades, 'SA', '회로 S · 코드 A');
    const book = await srv.store.db.query('SELECT student_id, concept_id, times FROM concept_book ORDER BY student_id');
    assert.equal(book.rows.length, 2);
    assert.ok(book.rows.every((r) => r.concept_id === 'light-sensor'));
    const lp = await srv.store.db.query('SELECT line, bulb, grade FROM light_point');
    assert.deepEqual(lp.rows[0], { line: 3, bulb: 10, grade: 'S' });
    const ps = await srv.store.db.query('SELECT st.display_name AS name, p.field, p.xp FROM player_stat p JOIN student st ON st.id = p.player_id ORDER BY name');
    assert.deepEqual(ps.rows, [{ name: '민서', field: 'M', xp: 580 }, { name: '지안', field: 'C', xp: 350 }]);
    const best = await srv.store.db.query('SELECT grade FROM player_best ORDER BY grade');
    assert.deepEqual(best.rows.map((r) => r.grade), ['A', 'S']);
    const sh = await srv.store.db.query('SELECT sum(shards)::int AS n FROM student');
    assert.equal(sh.rows[0].n, 3 + 2);
    const helper = await srv.store.db.query("SELECT st.display_name FROM student_title t JOIN student st ON st.id = t.student_id WHERE title_id = 'helper'");
    assert.deepEqual(helper.rows.map((r) => r.display_name), ['민서']);
    const cells = await srv.store.db.query('SELECT sum(cells)::int AS c FROM cell_balance');
    assert.equal(cells.rows[0].c, 60);
    const att = await srv.store.db.query('SELECT count(*)::int AS n FROM attempt');
    assert.equal(att.rows[0].n, 1);
  } finally {
    [a, b, w].forEach((c) => c.s.close());
    await srv.close();
  }
});

test('짝이 없으면 시간 끝 → 혼자 시작(이어 하기) → 일어나면 다음 아이가 이어 받는다', async () => {
  const srv = await startServer({ port: 0, quiet: true, matchWaitMs: 150 });
  const a = client(srv.port, '지안', { xp: { C: 100 } }), b = client(srv.port, '서윤', { xp: { M: 100 } });
  try {
    await a.hello(); await b.hello();
    await a.call('match:find', { faultId: 'wheel-3-10' });
    await a.wait('match:timeout', 1000);
    const al = await a.call('alone:start', { faultId: 'wheel-3-10', role: 'code' });
    assert.ok(al.sessionId, '자리 조건 통과 (컴퓨팅 Lv.2)');
    await a.call('board:intent', { sessionId: al.sessionId, key: 'op', value: '<' });
    await a.call('board:intent', { sessionId: al.sessionId, key: 'limit', value: 50 });
    assert.equal((await a.call('session:leave', { sessionId: al.sessionId })).kept, 'handoff');
    await b.call('match:find', { faultId: 'wheel-3-10' });
    const f = (await b.wait('match:found')).p;
    assert.equal(f.handoff.from, '지안');
    assert.equal(f.st.op, '<');
    await b.call('board:intent', { sessionId: f.sessionId, key: 'ledFlip', value: false });
    await b.call('board:ready', { sessionId: f.sessionId, ready: true });
    assert.equal((await b.call('board:test', { sessionId: f.sessionId })).pass, true);
    const res = (await b.wait('board:result')).p;
    assert.deepEqual(res.solved.names, ['서윤', '지안']);
    await srv.store.flush();
    const relay = await srv.store.db.query("SELECT count(*)::int AS n FROM student_title WHERE title_id = 'relay'");
    assert.equal(relay.rows[0].n, 1);
    const seats = await srv.store.db.query("SELECT ss.role FROM session_seat ss JOIN repair_session rs ON rs.id = ss.session_id WHERE rs.outcome = 'solved' ORDER BY ss.role");
    assert.deepEqual(seats.rows.map((r) => r.role), ['circuit', 'code']);
    const left = await srv.store.db.query("SELECT count(*)::int AS n FROM repair_session WHERE outcome = 'handoff'");
    assert.equal(left.rows[0].n, 1, '혼자 고쳐 두고 일어난 판도 기록');
    const m = await (await fetch('http://localhost:' + srv.port + '/api/metrics')).json();
    assert.equal(m['짝 만남'].분모, 2);        // 지안: 시간 끝 · 서윤: 이어 받음
    assert.equal(m['짝 만남'].분자, 1);
    assert.equal(m['한 판 완료율'].값, 50);     // 닫힌 판 2 (남김 1 · 통과 1)
  } finally {
    a.s.close(); b.s.close();
    await srv.close();
  }
});

test('서버를 껐다 켜도 전구 · 이어 하기가 남는다 (PGlite 파일)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dl-db-'));
  try {
    let srv = await startServer({ port: 0, quiet: true, dbDir: dir });
    const a = client(srv.port, '연습', { xp: { M: 300 } });
    await a.hello();
    const s1 = await a.call('alone:start', { faultId: 'coaster-2', role: 'circuit' });
    await a.call('board:intent', { sessionId: s1.sessionId, key: 'irAim', value: 'rail' });
    await a.call('board:ready', { sessionId: s1.sessionId, ready: true });
    assert.equal((await a.call('board:test', { sessionId: s1.sessionId })).pass, true);
    const s2 = await a.call('alone:start', { faultId: 'harmonia-1', role: 'circuit' });
    await a.call('board:intent', { sessionId: s2.sessionId, key: 'sonarSwap', value: false });
    await a.call('session:leave', { sessionId: s2.sessionId });
    a.s.close();
    const before = srv.game.machines.coaster.signals.slice();
    await srv.close();
    srv = await startServer({ port: 0, quiet: true, dbDir: dir });
    assert.deepEqual(srv.game.machines.coaster.signals, before);
    assert.equal(srv.game.machines.coaster.signals[1], 1);
    assert.equal(srv.game.handoffs.length, 1);
    assert.equal(srv.game.handoffs[0].faultId, 'harmonia-1');
    await srv.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
