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

t('G #5 꼴이 틀린 사건({ type:"slam", hit:1 } · 없는 자리 · tele 없는 범위)은 친구 화면이 버리고 오류가 없다', () => {
  const { s, W, st } = member();
  s.fire('raid:snap', snapOf(1, { e: [{ type: 'slam', hit: 1, tele: { id: 1 } }, { type: 'cast', who: 9, id: 'tide' }, { type: 'tele', tele: 5 }, { type: 'down', who: 1 }] }));
  s.fire('raid:snap', snapOf(2));
  let evs = [];
  for (let i = 0; i < 30; i++) { W.step(st, 1 / 30); evs = evs.concat(st.events); }
  assert.deepStrictEqual(evs.map((e) => e.type), ['down'], '맞는 사건만');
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

t('계열 스킬(햇살 돌진)을 끼운 파티장: 상태 묶음 쿨타임 칸 = 물총 + 가진 스킬 차례 · 서버 검사 통과 · 친구 화면이 같은 칸으로 받는다', async () => {
  const { cleanSnap } = await import(path.join(REPO, 'server/party.mjs'));
  const roster = [Object.assign({}, ROSTER[0], { skills: { 'wheel-dash': { level: 5 }, bubble: { level: 4 } } }), ROSTER[1], ROSTER[2], ROSTER[3]];
  const start = Object.assign({}, START, { roster });
  const s = fakeSock();
  RN._useSocket(s, { id: 'uHOST' });
  const W = RN.adapter(start, {}).core(R), st = W.create({ world: {} });
  W.start(st);
  let clock = 0; RN._clock = () => clock;
  assert.strictEqual(W.order(st, 0, { type: 'cast', id: 'wheel-dash', x: 0, z: 0 }), 'ok');
  for (let i = 0; i < 8; i++) { clock += 1 / 60; W.step(st, 1 / 60); }
  RN._clock = null;
  const snap = s.sent.filter((x) => x.ev === 'raid:snap').map((x) => x.p).pop();
  assert.ok(cleanSnap(snap, 7), '서버 검사 통과');
  assert.deepStrictEqual(R.cdKeys(st.players[0]), ['basic', 'bubble', 'wheel-dash']);
  assert.ok(snap.p[0][17] > 5, '햇살 돌진 쿨타임 = 셋째 칸: ' + snap.p[0].slice(15, 20));
  assert.ok(snap.e.some((e) => e.type === 'cast' && e.id === 'wheel-dash'));
  // 친구 화면: 같은 자리표 → 같은 차례로 받는다
  const m = fakeSock();
  RN._useSocket(m, { id: 'uMEMB' });
  const W2 = RN.adapter(start, {}).core(R), st2 = W2.create({ world: {} });
  W2.start(st2);
  m.fire('raid:snap', snap); m.fire('raid:snap', Object.assign({}, snap, { n: snap.n + 1, t: snap.t + 0.07 }));
  for (let i = 0; i < 10; i++) W2.step(st2, 1 / 30);
  const host = st2.players.filter((p) => p.name === '지안')[0];
  assert.ok(host.cds['wheel-dash'] > 4, JSON.stringify(host.cds));
});

t('보스 퀴즈 · 변신(기획/31): 파티장 상태 묶음이 서버 검사를 통과 · 글 없이 번호만 · 친구 화면은 같은 문제 번호 · 남은 초 · 반지름 · 내 자리로 바꾼 맞힌 사람', async () => {
  const { cleanSnap } = await import(path.join(REPO, 'server/party.mjs'));
  const hadData = !!(globalThis.DL.data && globalThis.DL.data.raid);
  if (!hadData) require(path.join(REPO, '프로토타입/js/data.js'));   // 문제 은행(친구 화면도 같은 표)
  try {
    const s = fakeSock();
    RN._useSocket(s, { id: 'uHOST' });
    const W = RN.adapter(START, {}).core(R), st = W.create({ world: {} });
    W.start(st); st.boss.idleT = 999;
    let clock = 0; RN._clock = () => clock;
    const run = (sec) => { for (let i = 0; i < sec * 60; i++) { clock += 1 / 60; W.step(st, 1 / 60); } };
    assert.strictEqual(W.force(st, 'quiz', 0), true);
    run(0.5);
    // 민서(자리 1, 사람 — 명령이 없으니 제자리)를 정답 칸에 세워 둔다 → 판정 '맞힘'
    const Z = st.quiz, good = R.quizSpot(2, Z.c, 6); st.players[1].x = good.x; st.players[1].z = good.z;
    run(Z.dur + 0.3);
    assert.ok(W.force(st, 'transform')); run(R.CFG.transformTime + 0.5);
    // 용암 굴에 내려앉은 뒤(기획/33): 민서(사람)를 웅덩이에 세우면 데임 사건이 숫자로만 간다
    assert.ok(R.lavaOn(st)); const L = R.CFG.lavaPools[0]; st.players[1].x = L.x; st.players[1].z = L.z; st.players[1].invulnT = 0;
    run(0.6);
    RN._clock = null;
    const snaps = s.sent.filter((x) => x.ev === 'raid:snap').map((x) => x.p);
    const bad = snaps.filter((x) => !cleanSnap(x, 7));
    assert.strictEqual(bad.length, 0, '서버가 버린 묶음: ' + JSON.stringify(bad[0] || {}).slice(0, 240));
    const evs = snaps.flatMap((x) => x.e), types = evs.map((e) => e.type);
    ['quiz', 'quizEnd', 'phase2', 'transform', 'shrink', 'burn'].forEach((k) => assert.ok(types.indexOf(k) >= 0, k));
    assert.ok(evs.filter((e) => e.type === 'burn').every((e) => e.who === 1 && e.amount > 0), '데임 = 민서 자리');
    const qe = evs.find((e) => e.type === 'quiz'), qend = evs.find((e) => e.type === 'quizEnd');
    assert.strictEqual(qe.q, Z.q); assert.ok(JSON.stringify(evs.filter((e) => /quiz/.test(e.type))).match(/[가-힣]/) === null, '퀴즈 사건에 글 없음');
    assert.ok(qend.good.indexOf(1) >= 0, '민서 맞힘');
    const qzQuiz = snaps.find((x) => x.qz && x.qz[0] === Z.q);
    assert.ok(qzQuiz && qzQuiz.qz[1] === 2 && qzQuiz.qz[2] > 0 && qzQuiz.qz[4] === 15, JSON.stringify(qzQuiz && qzQuiz.qz));
    assert.strictEqual(snaps[snaps.length - 1].qz[4], 13.5, '변신 뒤 반지름');
    // 친구(민서) 화면: 서버가 다시 지은 묶음을 받는다
    const m = fakeSock();
    RN._useSocket(m, { id: 'uMEMB' });
    const W2 = RN.adapter(START, {}).core(R), st2 = W2.create({ world: {} });
    W2.start(st2);
    assert.strictEqual(W2.force(st2, 'quiz', 0), false, '친구는 퀴즈를 못 연다');
    let got = [], sawQuiz = null;
    snaps.forEach((x, i) => {
      m.fire('raid:snap', cleanSnap(x, 7));
      W2.step(st2, 1 / 15); got = got.concat(st2.events);
      if (st2.quiz && !sawQuiz) sawQuiz = Object.assign({}, st2.quiz);
    });
    for (let i = 0; i < 30; i++) { W2.step(st2, 1 / 30); got = got.concat(st2.events); }
    const mq = got.find((e) => e.type === 'quiz'), mend = got.find((e) => e.type === 'quizEnd');
    assert.ok(mq && mq.q === Z.q && R.quizBank()[mq.q].q === R.quizBank()[Z.q].q, '같은 문제 번호 → 같은 글');
    assert.ok(sawQuiz && sawQuiz.q === Z.q && sawQuiz.n === 2 && sawQuiz.until > st2.t - 99, JSON.stringify(sawQuiz));
    assert.ok(mend.good.indexOf(0) >= 0, '민서 화면에선 나(0번)가 맞힘: ' + JSON.stringify(mend));
    assert.ok(got.some((e) => e.type === 'transform') && got.some((e) => e.type === 'shrink'));
    assert.ok(got.some((e) => e.type === 'burn' && e.who === 0), '민서 화면: 내(0번)가 데임');
    assert.strictEqual(st2.arenaR, 13.5);
  } finally { RN._clock = null; if (!hadData) delete globalThis.DL.data; }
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

// 앱 파티 찾기(네 칸) 시험용 아주 작은 화면 흉내: 줄(bar) 하나만 붙였다 뗀다
function fakeDoc() {
  const el = () => ({ className: '', innerHTML: '', hidden: false, querySelector: () => null, querySelectorAll: () => [], remove() { this.gone = true; } });
  globalThis.document = { createElement: el };
  return { insertAdjacentElement() {} };
}
// 답(ack)을 붙잡아 두었다가 나중에 돌려주는 소켓 — '요청 → 화면 떠남 → 늦은 답' 재현용
function slowSock() {
  const s = fakeSock(), held = [];
  s.emit = (ev, p, ack) => { s.sent.push({ ev, p }); if (typeof ack === 'function') held.push({ ev, p, ack }); };
  s.held = held;
  return s;
}

t('G #4 파티에 들어가는 답이 화면을 떠난 뒤에 와도 바로 나간다 (화면 밖 사람이 ready 로 남지 않음)', async () => {
  const s = slowSock();
  RN._useSocket(s, { id: 'uLATE' }); RN.state.party = null;
  const slots = fakeDoc();
  const lobby = RN.lobby(slots, { me: { name: '하준', color: '#7c9cff', level: 7 }, bots: [], onParty() {}, onReady() {} });
  const pr = lobby.join('ABCD');
  lobby.destroy();                                   // 답 오기 전에 섬으로
  assert.ok(!s.sent.some((x) => x.ev === 'party:leave'), '아직 파티가 아니니 나가기도 없음');
  const j = s.held.find((x) => x.ev === 'party:join');
  j.ack({ ok: true, seat: 1, party: { code: 'ABCD', leader: 'uHOST', started: false, seats: [{ id: 'uHOST', name: '지안' }, { id: 'uLATE', name: '하준', ready: true }, null, null] } });
  await pr; await new Promise((r) => setTimeout(r, 0));
  assert.ok(s.sent.some((x) => x.ev === 'party:leave'), '늦은 답 → 나가기를 보냄');
});

t('G #7 준비할 때 지금 프로필(레벨 · 스킬)을 같이 보낸다 · 같으면 다시 안 보냄 · 시작 때도', async () => {
  const s = fakeSock();
  RN._useSocket(s, { id: 'uMEMB' });
  let prof = { level: 7, skills: { dash: { level: 5 } } };
  RN.profile(() => prof);
  RN.state.party = { code: 'ABCD', leader: 'uHOST', started: false, seats: [{ id: 'uHOST' }, { id: 'uMEMB', ready: true }, null, null] };
  await RN.setReady(true);
  prof = { level: 8, skills: { dash: { level: 6 } } };
  await RN.setReady(true);
  const sent = s.sent.filter((x) => x.ev === 'party:ready');
  assert.strictEqual(sent.length >= 1, true);
  assert.deepStrictEqual(sent[sent.length - 1].p, { on: true, profile: prof }, '이미 준비였어도 바뀐 프로필은 보냄');
  const n = sent.length;
  await RN.setReady(true);
  assert.strictEqual(s.sent.filter((x) => x.ev === 'party:ready').length, n, '같으면 안 보냄(알림이 돌지 않게)');
  await RN.start([]);
  assert.deepStrictEqual(s.sent.filter((x) => x.ev === 'party:start').pop().p.profile, prof);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
  }
  console.log(`\n진짜 파티 어댑터 결과: ${pass}개 통과, ${fail}개 실패`);
  process.exit(fail ? 1 : 0);
})();
