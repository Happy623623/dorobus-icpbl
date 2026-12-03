// node 프로토타입/tests/raid-net.test.js — 토벌 진짜 파티 어댑터(raid-net.js)를 가짜 소켓으로 (그림 없이).
// Codex 12/5 D 검수 회귀: #3 말풍선은 번호로만(글 안 보냄 · 받으면 내 표의 말) · #6 모양이 틀린 상태는 버림(오류 없음)
// · #7 명령에 판 번호 · #8 연결이 끊기면 판이 멈추고 명령도 안 보냄 · 파티장이 보낸 상태가 서버 검사(cleanSnap)를 통과하는 모양인지.
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
require(path.join(REPO, '프로토타입/js/skills.js'));
require(path.join(REPO, '프로토타입/js/raid-core.js'));
require(path.join(REPO, '프로토타입/js/raid-net.js'));
const R = globalThis.DL.RaidCore, RN = globalThis.DL.RaidNet;

let pass = 0, fail = 0;
const tests = [];
function t(name, fn) { tests.push([name, fn]); }

function fakeSock() {
  const h = {}, sent = [];
  return {
    sent, h,
    on(ev, fn) { (h[ev] = h[ev] || []).push(fn); },
    off(ev, fn) { h[ev] = (h[ev] || []).filter((f) => f !== fn); },
    emit(ev, p, ack) { sent.push({ ev, p }); if (typeof ack === 'function') ack({ ok: true }); },
    fire(ev, p) { (h[ev] || []).slice().forEach((f) => f(p)); }
  };
}
const ROSTER = [
  { id: 'uHOST', name: '지안', color: '#ff9f43', level: 7, skills: { dash: { level: 5 }, bubble: { level: 4 }, whirl: { level: 0 }, tide: { level: 0 } }, bot: false },
  { id: 'uMEMB', name: '민서', color: '#ff7eb6', level: 9, skills: { dash: { level: 5 }, bubble: { level: 4 }, whirl: { level: 0 }, tide: { level: 0 } }, bot: false },
  { name: '하준', color: '#7c9cff', level: 12, bot: true },
  { name: '도윤', color: '#5ad17a', level: 6, bot: true }
];
const START = { code: 'ABCD', run: 7, seed: 5, leader: 'uHOST', roster: ROSTER };
function snapOf(n, extra) { return Object.assign({ r: 7, n, t: n / 15, ph: 'fight', b: Array(12).fill(0).map((v, i) => (i === 3 || i === 4 ? 1000 : i === 5 ? 1 : 0)), p: ROSTER.map(() => Array(22).fill(0).map((v, i) => (i === 3 || i === 4 ? 1000 : i === 9 || i === 12 ? -1 : 0))), m: [], te: [], e: [] }, extra || {}); }
function member() {
  const s = fakeSock();
  RN._useSocket(s, { id: 'uMEMB' });
  const hooks = { ended: null };
  const net = RN.adapter(START, { onEnded: (m) => { hooks.ended = m; } });
  const W = net.core(R);
  const st = W.create({ world: {} });
  W.start(st);
  return { s, net, W, st, hooks };
}

t('#6 모양이 틀린 상태(Codex 재현 { r, t:0.1, e:[] })는 버리고 오류가 없다 · 맞는 것만 그린다', () => {
  const { s, W, st, net } = member();
  s.fire('raid:snap', { r: 7, t: 0.1, e: [] });
  s.fire('raid:snap', { r: 7, n: 2, t: 0.2, ph: 'fight', b: [1], p: [], m: [], te: [], e: [] });
  for (let i = 0; i < 30; i++) W.step(st, 1 / 30);
  assert.strictEqual(net.stats.bad, 2);
  s.fire('raid:snap', snapOf(3)); s.fire('raid:snap', snapOf(4));
  for (let i = 0; i < 30; i++) W.step(st, 1 / 30);
  assert.strictEqual(st.boss.hp, 1000, '맞는 묶음은 들어감');
});

t('#3 말풍선은 번호(s) → 내 표의 말 · 글이 와도 쓰지 않음 · 모르는 번호는 버림 · 공격 이름도 내 표에서', () => {
  const { s, W, st } = member();
  s.fire('raid:snap', snapOf(1, { e: [{ type: 'say', who: 2, s: 0, text: '010-1234-5678' }, { type: 'say', who: 2, s: 99 }, { type: 'pattern', kind: 'charge', name: 'www.x.com' }] }));
  s.fire('raid:snap', snapOf(2));
  let evs = [];
  for (let i = 0; i < 30; i++) { W.step(st, 1 / 30); evs = evs.concat(st.events); }
  const says = evs.filter((e) => e.type === 'say');
  assert.deepStrictEqual(says.map((e) => e.text), [R.SAYS[0]]);
  assert.strictEqual(evs.filter((e) => e.type === 'pattern')[0].name, R.PATTERNS.charge.name);
});

t('#7 친구 명령에 판 번호(r)가 붙는다', () => {
  const { s, W, st } = member();
  s.fire('raid:snap', snapOf(1)); s.fire('raid:snap', snapOf(2));
  W.step(st, 1 / 30);
  assert.strictEqual(W.order(st, 0, { type: 'move', x: 1, z: 2 }), 'ok');
  const o = s.sent.filter((x) => x.ev === 'raid:order').pop();
  assert.deepStrictEqual(o.p, { type: 'move', x: 1, z: 2, r: 7 });
});

t('#8 내 연결이 끊기면 판이 멈추고(over) 명령을 안 보내며 돌아가기 덮개 소식(offline)', () => {
  const { s, W, st, hooks } = member();
  s.fire('raid:snap', snapOf(1)); s.fire('raid:snap', snapOf(2));
  W.step(st, 1 / 30);
  s.fire('disconnect');
  assert.strictEqual(st.phase, 'over');
  assert.deepStrictEqual(hooks.ended, { why: 'offline' });
  const n = s.sent.length;
  W.order(st, 0, { type: 'move', x: 3, z: 3 });
  s.fire('raid:snap', snapOf(3));
  for (let i = 0; i < 600; i++) W.step(st, 1 / 60);
  assert.strictEqual(st.phase, 'over'); assert.strictEqual(s.sent.length, n, '명령 0');
});

t('파티장 상태 = 서버 검사(cleanSnap)를 통과하는 모양 · 봇 말풍선은 글 없이 번호만', async () => {
  const { cleanSnap } = await import(path.join(REPO, 'server/party.mjs'));
  const s = fakeSock();
  RN._useSocket(s, { id: 'uHOST' });
  const net = RN.adapter(START, {});
  const W = net.core(R);
  const st = W.create({ world: {} });
  W.start(st);
  let clock = 0; RN._clock = () => clock;   // 1초 15번 보내기를 걸음 시계로
  W.order(st, 0, { type: 'cast', id: 'bubble', x: 0, z: 0 });
  for (let i = 0; i < 60 * 40 && st.phase === 'fight'; i++) { clock += 1 / 60; W.step(st, 1 / 60); }
  RN._clock = null;
  const snaps = s.sent.filter((x) => x.ev === 'raid:snap').map((x) => x.p);
  assert.ok(snaps.length > 300);
  const bad = snaps.filter((x) => !cleanSnap(x, 7));
  assert.strictEqual(bad.length, 0, '서버가 버린 묶음: ' + JSON.stringify(bad[0] || {}).slice(0, 200));
  const evs = snaps.flatMap((x) => x.e);
  assert.ok(evs.some((e) => e.type === 'cast' && e.who === 0 && e.id === 'bubble'), '파티장 자신의 걸음 밖 스킬도 보냄');
  const says = evs.filter((e) => e.type === 'say');
  assert.ok(says.length > 0 && says.every((e) => Number.isInteger(e.s) && e.text === undefined), '말풍선 = 번호만');
  assert.ok(evs.every((e) => e.name === undefined));
  assert.ok(Math.max(...snaps.map((x) => JSON.stringify(x).length)) < 12 * 1024);
});

t('#9 앱 소켓이 끊겼다 다시 붙으면(net:online) 파티도 다시 온라인 — 방 만들기가 offline 으로 거절되지 않음', async () => {
  const s = fakeSock(), on = {};
  globalThis.location = { protocol: 'http:', hostname: 'localhost', search: '' };
  globalThis.DL.on = (ev, fn) => { (on[ev] = on[ev] || []).push(fn); };
  globalThis.DL.Net = { ready: Promise.resolve(true), sock: s, me: { id: 'uAPP' } };
  assert.strictEqual((await RN.connect()).ok, true);
  s.fire('disconnect');
  assert.strictEqual(RN.state.online, false);
  assert.strictEqual((await RN.create(false)).why, 'offline', '끊긴 동안은 offline');
  (on['net:online'] || []).forEach((f) => f({ me: { id: 'uAPP' } }));   // net.js 가 다시 hello 한 뒤 내는 소식
  assert.strictEqual(RN.state.online, true);
  assert.notStrictEqual((await RN.create(false)).why, 'offline');
  assert.ok(s.sent.some((x) => x.ev === 'party:create'));
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
  }
  console.log(`\n진짜 파티 어댑터 결과: ${pass}개 통과, ${fail}개 실패`);
  process.exit(fail ? 1 : 0);
})();
