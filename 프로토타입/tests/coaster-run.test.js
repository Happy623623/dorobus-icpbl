// node 프로토타입/tests/coaster-run.test.js — 롤러코스터 레일 나르기 규칙 (영균 11/30 "옆 시점 · 높이 5칸 · 레일은 정해진 개수 · 뒤에서 뜯어 앞에 놓기 · 일꾼 둘")
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
require(path.join(REPO, '프로토타입/js/data.js'));
require(path.join(REPO, '프로토타입/js/coaster-run.js'));
const C = globalThis.DL.CoasterRun;

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const SEEDS = Array.from({ length: 40 }, (_, i) => 700 + i * 11);
const DT = 1 / 30;

// 나 = 손 빠른 아이 흉내(봇: 0.2초마다 한 손 · 걷기 5.5칸/초) 또는 가만히(손 놓음). 짝(민서)은 눈치 봇
function run(seed, meRole, limit = 300, watch) {
  const me = meRole ? { name: '나', bot: true, role: meRole, act: 0.2, walk: 5.5 } : { name: '나' };
  const st = C.create(seed, [me, { name: '민서', bot: true }]);
  C.start(st);
  for (let i = 0; i < limit / DT && st.phase !== 'over'; i++) { C.step(st, DT, {}); if (watch) watch(st); }
  return st;
}
function fresh(seed = 3) {   // 둘 다 사람(입력 없음), 바로 달리는 판
  const st = C.create(seed, [{ name: '나' }, { name: '민서' }]);
  C.start(st); C.step(st, 3.01, {});
  assert.strictEqual(st.phase, 'run');
  return st;
}
const press = (st, input) => { st.t += 1; C.step(st, 0.0001, input); };

t('구간마다 역이 하나 · 늘 지나갈 길이 있다(높이 DP) · 역은 처음 레일 끝에서 갈 수 있고 역에서도 앞으로 이어진다', () => {
  for (const seed of SEEDS) {
    const st = C.create(seed, [{ name: '나' }]);
    C.ensure(st, C.CHUNK * 12);
    const e = C.head(st), cols = C.CHUNK * 11;
    const reach = C.reachable(st, e[0], e[1], cols);
    reach.forEach((bits, k) => assert.ok(bits, '막힘 seed ' + seed + ' z ' + (e[0] + k + 1)));
    const perChunk = {};
    st.stations.forEach((s) => { perChunk[Math.floor(s.z / C.CHUNK)] = (perChunk[Math.floor(s.z / C.CHUNK)] || 0) + 1; });
    for (let k = 0; k < 11; k++) assert.strictEqual(perChunk[k], 1, '구간 ' + k + ' 역 ' + perChunk[k]);
    st.stations.filter((s) => s.z < e[0] + cols - 12).forEach((s) => {
      assert.ok(reach[s.z - e[0] - 1] & (1 << s.h), '역에 못 감 seed ' + seed + ' z ' + s.z);
      assert.ok(!C.blocked(st, s.z, s.h));
      C.reachable(st, s.z, s.h, 10).forEach((b) => assert.ok(b, '역에서 막힘 seed ' + seed));
    });
    const kinds = new Set(st.obstacles.map((o) => o.kind));
    ['tree', 'booth', 'flags', 'ride', 'balloons', 'bird'].forEach((k) => assert.ok(kinds.has(k), k + ' 없음 seed ' + seed));
    st.obstacles.forEach((o) => assert.ok(o.h1 <= 1 ? ['tree', 'booth'].includes(o.kind) : o.h0 === 2 ? ['flags', 'ride'].includes(o.kind) : ['balloons', 'bird', 'birdLow'].includes(o.kind), '높이 · 종류 ' + o.kind));
  }
});

t('뒤 끝에서만 · 코스터가 다 지나간 칸만 뜯는다', () => {
  const st = fresh(), p = st.players[0];
  p.z = C.tailZ(st); st.cz = C.tailZ(st) + 1.5;
  press(st, { space: true });
  assert.strictEqual(p.carry, 0, '코스터가 아직 위에 있는데 뜯음');
  assert.ok(st.events.some((e) => e.type === 'nope' && e.why === 'notyet'));
  st.cz = C.tailZ(st) + 3;
  const tz = C.tailZ(st), n = st.track.length;
  press(st, { space: true });
  assert.strictEqual(p.carry, 1); assert.strictEqual(C.tailZ(st), tz + 1); assert.strictEqual(st.track.length, n - 1);
  p.z = C.tailZ(st) + 3;
  press(st, { space: true });
  assert.strictEqual(p.carry, 1, '가운데에서 뜯음');
  assert.ok(st.events.some((e) => e.type === 'nope' && e.why === 'middle'));
});

t('한 사람이 3개까지만 · 레일 개수는 늘 그대로', () => {
  const st = fresh(), p = st.players[0];
  st.cz = C.tailZ(st) + 6.5;
  for (let i = 0; i < 5; i++) { p.z = C.tailZ(st); press(st, { space: true }); }
  assert.strictEqual(p.carry, C.MAXC);
  assert.ok(st.events.some((e) => e.type === 'nope' && e.why === 'full'));
  assert.strictEqual(C.railsTotal(st), C.CFG.rails);
});

t('앞 끝에서 ↑ 오르막 · Space 평지 · ↓ 내리막 — 높이 끝 · 장애물 칸에는 못 놓는다', () => {
  const st = fresh(), p = st.players[0];
  st.cz = C.tailZ(st) + 6.5;
  for (let i = 0; i < 3; i++) { p.z = C.tailZ(st); press(st, { space: true }); }
  for (let z = C.headZ(st) + 1; z < C.headZ(st) + 6; z++) st.mask[z] = 0;
  p.z = C.headZ(st);
  let e = C.head(st);
  press(st, { up: true }); assert.deepStrictEqual(C.head(st), [e[0] + 1, e[1] + 1], '오르막');
  assert.strictEqual(C.cellOf(p), C.headZ(st), '놓은 칸 위로 올라선다');
  e = C.head(st); press(st, { space: true }); assert.deepStrictEqual(C.head(st), [e[0] + 1, e[1]], '평지');
  e = C.head(st); press(st, { down: true }); assert.deepStrictEqual(C.head(st), [e[0] + 1, e[1] - 1], '내리막');
  assert.strictEqual(p.carry, 0);
  press(st, { space: true }); assert.ok(st.events.some((x) => x.type === 'nope' && x.why === 'empty'), '빈손');
  p.carry = 1;
  st.track[st.track.length - 1][1] = 4;
  press(st, { up: true }); assert.ok(st.events.some((x) => x.type === 'nope' && x.why === 'edge'), '맨 위에서 오르막');
  st.track[st.track.length - 1][1] = 0;
  press(st, { down: true }); assert.ok(st.events.some((x) => x.type === 'nope' && x.why === 'edge'), '맨 아래에서 내리막');
  st.mask[C.headZ(st) + 1] = 1 << 0;
  press(st, { space: true }); assert.ok(st.events.some((x) => x.type === 'nope' && x.why === 'blocked'), '장애물');
  press(st, { up: true }); assert.strictEqual(C.head(st)[1], 1, '장애물 옆 높이에는 놓인다');
});

t('같은 칸 · 옆 칸이면 앞(머리 쪽) 사람에게 레일이 넘어간다, 멀면 안 넘어간다', () => {
  const st = fresh(), a = st.players[0], b = st.players[1];
  a.z = C.tailZ(st) + 5; b.z = a.z - 1; b.carry = 2; a.lastInput = st.t; b.lastInput = st.t;
  for (let i = 0; i < 20; i++) C.step(st, DT, { walk: 0 });
  assert.strictEqual(a.carry, 2, '앞 사람이 받음'); assert.strictEqual(b.carry, 0);
  a.z = C.tailZ(st) + 6; b.z = a.z - 3; b.carry = 1; a.carry = 0; a.lastInput = st.t;
  for (let i = 0; i < 20; i++) C.step(st, DT, {});
  assert.strictEqual(a.carry, 0, '세 칸 떨어졌는데 넘어감');
});

t('내리막은 빨라지고 오르막은 느려진다', () => {
  function timeOver(hs) {
    const st = fresh(9);
    st.track = hs.map((h, i) => [i, h]); st.cz = 2; st.v = C.CFG.v0; st.runT = 20;
    st.players.forEach((p) => { p.z = 0; });
    let t = 0; while (st.cz < 7 && st.phase === 'run') { C.step(st, DT, {}); t += DT; }
    return t;
  }
  const down = timeOver([4, 4, 4, 3, 2, 1, 0, 0, 0, 0, 0, 0]), up = timeOver([0, 0, 0, 1, 2, 3, 4, 4, 4, 4, 4, 4]), flat = timeOver([2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]);
  console.log(`       5칸 지나는 데: 내리막 ${down.toFixed(2)}초 · 평지 ${flat.toFixed(2)}초 · 오르막 ${up.toFixed(2)}초`);
  assert.ok(down < flat && flat < up && down < up * 0.75);
});

t('짝은 내가 앞 끝에서 놓는 동안 혼자 앞서 놓지 않고 뒤에서 날라다 준다', () => {
  let laysAhead = 0, hands = 0, mine = 0;
  for (const seed of SEEDS.slice(0, 10)) {
    run(seed, 'lay', 120, (st) => st.events.forEach((e) => {
      if (e.type === 'place' && e.who === st.players[1] && C.atHead(st, st.players[0]) && e.gap > 1.3) laysAhead++;
      if (e.type === 'place' && e.who === st.players[0]) mine++;
      if (e.type === 'handoff' && e.to === st.players[0]) hands++;
    }));
  }
  assert.strictEqual(laysAhead, 0, '짝이 내 앞에서 놓음 ' + laysAhead + '번');
  assert.ok(hands > 100 && mine > 100, '이어 나르기 ' + hands + ' · 내가 놓음 ' + mine);
});

t('내가 뒤에서 들고 오면 짝은 앞을 지키며 마중 나와 받아서 놓는다 (사람 손 흉내)', () => {
  const st = C.create(711, [{ name: '나' }, { name: '민서', bot: true }]);
  C.start(st);
  let hands = 0, minseoLays = 0, front = 0, ticks = 0, mode = 'fetch', waited = 0;
  for (let i = 0; i < 60 / DT && st.phase !== 'over'; i++) {
    const p = st.players[0], inp = { walk: 0 };
    if (mode === 'fetch') {                                     // 뒤 끝까지 가서 뜯는다 — 3개거나 1초 넘게 기다리면 들고 간다
      if (!C.atTail(st, p)) inp.walk = -1;
      else if (C.canPick(st)) inp.space = i % 6 === 0;
      else waited += DT;
      if (p.carry >= C.MAXC || (p.carry > 0 && waited > 1)) { mode = 'deliver'; waited = 0; }
    } else {                                                    // 앞으로 들고 간다 — 앞 끝이면 평지로 놓는다
      if (!C.atHead(st, p)) inp.walk = 1; else inp.space = i % 6 === 0;
      if (p.carry === 0) mode = 'fetch';
    }
    C.step(st, DT, inp);
    if (st.phase === 'run') { ticks++; if (st.players[1].cur === 'front') front++; }
    st.events.forEach((e) => { if (e.type === 'handoff' && e.to === st.players[1]) hands++; if (e.type === 'place' && e.who === st.players[1]) minseoLays++; });
  }
  assert.ok(front / ticks > 0.6, '짝이 앞을 지킨 비율 ' + (front / ticks).toFixed(2));
  assert.ok(hands >= 10 && minseoLays >= 10, '받음 ' + hands + ' · 놓음 ' + minseoLays);
});

t('평균: 짝 혼자(나 손 놓음) 20~35초 · 손 빠른 나와 둘이 90~150초 · 누구도 5분을 못 넘긴다 · 레일 개수는 늘 그대로', () => {
  const sum = { alone: 0, back: 0, front: 0 }, met = { alone: 0, back: 0, front: 0 }, sig = { alone: 0, back: 0, front: 0 };
  let endless = 0, leak = 0;
  for (const seed of SEEDS) for (const k of ['alone', 'back', 'front']) {
    const st = run(seed, k === 'alone' ? null : k, 300, (s) => { if (C.railsTotal(s) !== C.CFG.rails) leak++; });
    if (st.phase !== 'over') endless++;
    sum[k] += st.runT; met[k] += C.meters(st); sig[k] += st.signals;
  }
  const n = SEEDS.length, f = (k) => `${(sum[k] / n).toFixed(0)}초 · ${(met[k] / n).toFixed(0)}m · 신호등 ${(sig[k] / n).toFixed(1)}`;
  console.log(`       평균 (${n}판): 짝 혼자 ${f('alone')} / 둘이(나 = 뒤에서 나름) ${f('back')} / 둘이(나 = 앞에서 놓음) ${f('front')}`);
  assert.strictEqual(leak, 0, '레일 개수가 바뀜');
  assert.strictEqual(endless, 0, '5분 넘게 탈선 안 함');
  const a = sum.alone / n, b = sum.back / n, c = sum.front / n;
  assert.ok(a >= 18 && a <= 38, '짝 혼자 ' + a.toFixed(0) + '초');
  assert.ok(b >= 85 && b <= 160 && c >= 85 && c <= 160, '둘이 ' + b.toFixed(0) + ' · ' + c.toFixed(0) + '초');
});

console.log(`\n롤러코스터 레일 나르기 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
