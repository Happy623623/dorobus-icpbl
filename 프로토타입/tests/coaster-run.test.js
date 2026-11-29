// node 프로토타입/tests/coaster-run.test.js — 롤러코스터 레일 질주 규칙 (영균 11/30 "5칸 · 20초면 1초 안에 판단 못 하면 죽는 속도 · 짝이 혼자 앞서 깔지 않게")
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

// 나 = 손 빠른 아이 흉내(봇, 0.16초마다 한 번 · 길 따라 놓고 막히면 침) · 또는 가만히. 짝은 눈치 봇
function run(seed, withMe, limit = 300) {
  const st = C.create(seed, [{ name: '나', bot: withMe, role: 'lay', act: 0.16, move: 0.09 }, { name: '민서', bot: true }]);
  C.start(st);
  for (let i = 0; i < 30 * limit && st.phase !== 'over'; i++) C.step(st, 1 / 30, {});
  return st;
}
function press(st) { st.t += 1; C.step(st, 0.0001, { act: true }); }

t('판은 5칸 · 구간마다 끝 줄에 역 · 레일 끝에서 앞으로 갈 길이 있다', () => {
  assert.strictEqual(C.COLS, 5);
  for (const seed of SEEDS) {
    const st = C.create(seed, [{ name: '나' }]);
    st.stations.forEach((s) => assert.strictEqual(s.z % C.CHUNK, C.CHUNK - 1));
    assert.ok(C.plannedRoute(st).length >= 10, '길 없음 ' + seed);
  }
});

t('커서는 맨 앞줄 안에서만. Space: 바로 앞 · 비스듬히 옆이면 레일, 두 칸 옆이면 못 놓음', () => {
  const st = C.create(3, [{ name: '나' }]);
  C.start(st); st.phase = 'run';
  const p = st.players[0];
  for (let z = 4; z < 9; z++) for (let x = 0; x < C.COLS; x++) st.rows[z][x] = C.GRASS;
  const e = C.trackEnd(st);
  p.x = e[0]; press(st);
  assert.deepStrictEqual(C.trackEnd(st), [e[0], e[1] + 1]); C.step(st, 0.0001, {}); assert.strictEqual(p.z, e[1] + 2, '커서가 맨 앞줄을 따라간다');
  C.step(st, 0.0001, { dx: 1 }); press(st);
  assert.deepStrictEqual(C.trackEnd(st), [e[0] + 1, e[1] + 2]);
  const n = st.track.length;
  p.x = e[0] - 1; press(st);
  assert.strictEqual(st.track.length, n, '두 칸 옆에 놓임');
  assert.ok(st.events.some((x) => x.type === 'far'));
});

t('바위는 2번 · 나무는 1번 탁, 물 위에는 못 놓는다', () => {
  const st = C.create(5, [{ name: '나' }]);
  C.start(st); st.phase = 'run';
  const p = st.players[0], R = C.frontRow(st);
  p.x = 0; st.rows[R][0] = C.ROCK; st.hp[C.key(0, R)] = 2;
  press(st); assert.strictEqual(C.cell(st, 0, R), C.ROCK);
  press(st); assert.strictEqual(C.cell(st, 0, R), C.GRASS);
  st.rows[R][0] = C.TREE; st.hp[C.key(0, R)] = 1;
  press(st); assert.strictEqual(C.cell(st, 0, R), C.GRASS);
  const e = C.trackEnd(st);
  st.rows[e[1] + 1][e[0]] = C.WATER;
  assert.ok(!C.canPlace(st, e[0], e[1] + 1));
});

t('20초쯤이면 줄당 0.3초 아래, 1초 여유는 5줄 안팎 — 그 이상 앞서 못 놓는다', () => {
  assert.ok(C.speedAt(20) >= 3.5, '20초 속도 ' + C.speedAt(20).toFixed(2));
  assert.ok(C.CFG.maxAhead / C.speedAt(20) <= 1.6, '20초에 여유 ' + (C.CFG.maxAhead / C.speedAt(20)).toFixed(2) + '초');
  assert.ok(C.speedAt(0) <= 2);
});

t('짝은 혼자 앞서 깔지 않고(급할 때만), 누구도 코스터보다 maxAhead 줄 넘게 앞서 못 놓는다', () => {
  for (const seed of SEEDS.slice(0, 10)) for (const withMe of [false, true]) {
    const st = C.create(seed, [{ name: '나', bot: withMe, role: 'lay', act: 0.16, move: 0.09 }, { name: '민서', bot: true }]);
    C.start(st);
    let most = 0;
    for (let i = 0; i < 30 * 60 && st.phase !== 'over'; i++) { C.step(st, 1 / 30, {}); if (st.phase === 'run') most = Math.max(most, C.gap(st)); }
    if (!withMe) assert.ok(most <= C.CFG.botLayGap + 1.6, '짝 혼자 ' + most.toFixed(1) + '줄 앞섬 ' + seed);
    else assert.ok(most <= C.CFG.maxAhead + 1, '둘이 ' + most.toFixed(1) + '줄 앞섬 ' + seed);
  }
});

t('짝 혼자면 금방 탈선, 손 빠른 나와 둘이면 몇 배 오래 간다 · 5분 넘게 가지는 않는다', () => {
  let alone = 0, together = 0, endless = 0, ta = 0, tb = 0;
  for (const seed of SEEDS) {
    const a = run(seed, false), b = run(seed, true);
    alone += C.meters(a); together += C.meters(b); ta += a.runT; tb += b.runT;
    if (b.phase !== 'over') endless++;
  }
  const n = SEEDS.length;
  console.log(`       평균: 짝 혼자 ${(alone / n).toFixed(0)}m · ${(ta / n).toFixed(0)}초 / 둘이 ${(together / n).toFixed(0)}m · ${(tb / n).toFixed(0)}초`);
  assert.ok(together >= alone * 3, '둘이 해도 별 차이 없음');
  assert.strictEqual(endless, 0, '5분 넘게 탈선 안 함');
});

console.log(`\n롤러코스터 레일 질주 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
