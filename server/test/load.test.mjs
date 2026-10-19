// 부하 시험 — 한 채널 30명(채널 정원), 14쌍이 동시에 고친다 (닻 완료 조건 ⑤)
// 확인: 모든 소식이 나머지 아이들에게 1초 안 · 전구가 겹치거나 빠지지 않음 · 섬 상태가 모두 같음
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { startServer } from '../index.mjs';

const FIX = {
  'wheel-3-10': { code: [['op', '<'], ['limit', 50]], circuit: [['ledFlip', false]] },
  'coaster-2': { code: [], circuit: [['irAim', 'rail']] },
  'harmonia-1': { code: [['cutA', 10], ['cutB', 20]], circuit: [['sonarSwap', false], ['buzzFlip', false]] }
};

function client(port, name) {
  const s = connect('http://localhost:' + port, { transports: ['websocket'], forceNew: true });
  const bulbs = [];
  s.on('island:bulb', (p) => bulbs.push({ p, t: Date.now() }));
  const found = new Promise((r) => s.once('match:found', r));
  const call = (ev, p) => new Promise((r) => s.emit(ev, p, r));
  return { s, name, bulbs, found, call };
}

test('30명 한 채널 · 14쌍 동시에: 소식 1초 안, 전구 겹침 0, 섬 상태 일치', async () => {
  const srv = await startServer({ port: 0, quiet: true, matchWaitMs: 5000 });
  const kids = Array.from({ length: 30 }, (_, i) => client(srv.port, '아이' + (i + 1)));
  try {
    const hellos = await Promise.all(kids.map((k) => k.call('hello', { name: k.name, dlsLevel: 1 + (Object.keys(kids).length % 8) })));
    assert.ok(hellos.every((h) => h.ok));
    assert.ok(hellos.every((h) => h.channel === '가상의 섬 1채널'), '30명이 한 채널');
    const faults = ['wheel-3-10', 'wheel-3-10', 'wheel-3-10', 'wheel-3-10', 'wheel-3-10', 'wheel-3-10', 'coaster-2', 'coaster-2', 'coaster-2', 'harmonia-1', 'harmonia-1', 'harmonia-1', 'harmonia-1', 'harmonia-1'];
    const pairs = faults.map((f, i) => ({ f, a: kids[i * 2], b: kids[i * 2 + 1] }));
    const watchers = kids.slice(28);   // 판에 안 앉은 두 아이
    for (const p of pairs) { await p.a.call('match:find', { faultId: p.f, role: 'code' }); await p.b.call('match:find', { faultId: p.f, role: 'circuit' }); }
    const sessions = await Promise.all(pairs.map(async (p) => { const [ma, mb] = await Promise.all([p.a.found, p.b.found]); assert.equal(ma.sessionId, mb.sessionId); return ma.sessionId; }));
    // 동시에 고치기
    const t0 = Date.now();
    await Promise.all(pairs.map(async (p, i) => {
      const sid = sessions[i];
      for (const [k, v] of FIX[p.f].code) await p.a.call('board:intent', { sessionId: sid, key: k, value: v });
      for (const [k, v] of FIX[p.f].circuit) await p.b.call('board:intent', { sessionId: sid, key: k, value: v });
      await p.a.call('board:ready', { sessionId: sid, ready: true });
      await p.b.call('board:ready', { sessionId: sid, ready: true });
      const r = await p.a.call('board:test', { sessionId: sid });
      assert.equal(r.pass, true, p.f);
    }));
    const tSolved = Date.now();
    await new Promise((r) => setTimeout(r, 400));
    // 구경하는 둘은 14개 소식을 다 받는다. 각 쌍은 자기 것을 뺀 13개
    for (const w of watchers) assert.equal(w.bulbs.length, 14, w.name + ' 소식 ' + w.bulbs.length);
    for (const p of pairs) for (const k of [p.a, p.b]) assert.equal(k.bulbs.length, 13, k.name);
    const worst = Math.max(...watchers.flatMap((w) => w.bulbs.map((b) => b.t - t0)));
    console.log('       14쌍 고치기 ' + (tSolved - t0) + 'ms · 마지막 소식까지 ' + worst + 'ms (같은 맥)');
    assert.ok(worst < 1000, '마지막 소식 ' + worst + 'ms');
    // 관람차 전구 6개가 서로 다른 자리, 롤러코스터 신호 3개 서로 다름
    const wheel = watchers[0].bulbs.filter((b) => b.p.machine === 'wheel').map((b) => b.p.target.line + ':' + b.p.target.bulb);
    assert.equal(new Set(wheel).size, 6, '관람차 전구 겹침: ' + wheel.join(','));
    const sig = watchers[0].bulbs.filter((b) => b.p.machine === 'coaster').map((b) => b.p.target.index);
    assert.equal(new Set(sig).size, 3, '신호 겹침: ' + sig.join(','));
    const m = srv.game.machines;
    assert.equal(m.wheel.progress, 87 + 6);
    assert.equal(m.coaster.signals.filter(Boolean).length, 5 + 3);
    assert.equal(m.harmonia.progress, 41 + 5);
    // 모두가 마지막에 받은 섬 상태 = 서버 상태
    const last = watchers[0].bulbs.slice(-1)[0].p.machines;
    assert.deepEqual(last, m);
    await srv.store.flush();
    const n = await srv.store.db.query('SELECT count(*)::int AS n FROM repair_record');
    assert.equal(n.rows[0].n, 14);
    const lp = await srv.store.db.query('SELECT count(*)::int AS n FROM light_point');
    assert.equal(lp.rows[0].n, 6);
  } finally {
    kids.forEach((k) => k.s.close());
    await srv.close();
  }
});

test('31번째 아이는 2채널로, 채널 채팅은 섞이지 않는다', async () => {
  const srv = await startServer({ port: 0, quiet: true });
  const kids = Array.from({ length: 31 }, (_, i) => client(srv.port, '아이' + (i + 1)));
  try {
    const hs = await Promise.all(kids.map((k) => k.call('hello', { name: k.name })));
    assert.equal(hs.filter((h) => h.channel === '가상의 섬 2채널').length, 1);
    const late = kids[hs.findIndex((h) => h.channel === '가상의 섬 2채널')];
    const heard = [];
    late.s.on('chat:post', (m) => heard.push(m));
    await kids[0].call('chat:send', { text: '1채널 안녕' });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(heard.length, 0);
  } finally {
    kids.forEach((k) => k.s.close());
    await srv.close();
  }
});
