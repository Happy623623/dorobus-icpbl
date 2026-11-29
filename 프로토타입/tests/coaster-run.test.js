// node 프로토타입/tests/coaster-run.test.js — 롤러코스터 레일 질주 규칙 (영균 11/30 "좌우로만 · 스피디 · 리듬감 · 누가 더 오래 가나")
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

// 나 = 잘하는 아이 흉내(봇, 길 따라 놓고 막히면 침) · 또는 가만히. 짝은 눈치 봇
function run(seed, withMe, limit = 600) {
  const st = C.create(seed, [{ name: '나', bot: withMe, role: 'lay' }, { name: '민서', bot: true }]);
  C.start(st);
  for (let i = 0; i < 30 * limit && st.phase !== 'over'; i++) C.step(st, 1 / 30, {});
  return st;
}
// 박자를 일부러 피하거나 맞춰 Space 한 번
function press(st, beat) { st.beat = beat ? Math.round(st.beat) + 1 : Math.floor(st.beat) + 0.5; st.t += 1; C.step(st, 0.0001, { act: true }); }

t('구간마다 끝 줄에 역, 레일 끝에서 앞으로 갈 길이 있다', () => {
  for (const seed of SEEDS) {
    const st = C.create(seed, [{ name: '나' }]);
    st.stations.forEach((s) => assert.strictEqual(s.z % C.CHUNK, C.CHUNK - 1));
    assert.ok(C.plannedRoute(st).length >= 12, '길 없음 ' + seed);
  }
});

t('커서는 맨 앞줄 · ←→ 만. Space: 바로 앞 · 비스듬히 옆이면 레일, 두 칸 옆이면 못 놓음', () => {
  const st = C.create(3, [{ name: '나' }]);
  C.start(st); st.phase = 'run';
  const p = st.players[0];
  for (let z = 4; z < 9; z++) for (let x = 0; x < C.COLS; x++) st.rows[z][x] = C.GRASS;
  const e = C.trackEnd(st);
  p.x = e[0]; press(st, false);
  assert.deepStrictEqual(C.trackEnd(st), [e[0], e[1] + 1]); C.step(st, 0.0001, {}); assert.strictEqual(p.z, e[1] + 2, '커서가 맨 앞줄을 따라간다');
  C.step(st, 0.0001, { dx: 1 }); press(st, false);
  assert.deepStrictEqual(C.trackEnd(st), [e[0] + 1, e[1] + 2]);
  const n = st.track.length;
  C.step(st, 0.0001, { dx: 1 }); C.step(st, 0.0001, { dx: 1 }); press(st, false);
  assert.strictEqual(st.track.length, n, '두 칸 옆에 놓임');
  assert.ok(st.events.some((x) => x.type === 'far'));
});

t('바위는 3번 · 나무는 2번 탁, 박자에 맞추면 두 배로 세게 · 콤보', () => {
  const st = C.create(5, [{ name: '나' }]);
  C.start(st); st.phase = 'run';
  const p = st.players[0], R = C.frontRow(st);
  p.x = 0; st.rows[R][0] = C.ROCK; st.hp[C.key(0, R)] = 3;
  press(st, false); press(st, false); assert.strictEqual(C.cell(st, 0, R), C.ROCK);
  press(st, false); assert.strictEqual(C.cell(st, 0, R), C.GRASS);
  st.rows[R][0] = C.ROCK; st.hp[C.key(0, R)] = 3;
  press(st, true); press(st, true);
  assert.strictEqual(C.cell(st, 0, R), C.GRASS, '박자 맞춰 두 번이면 바위가 깨져야');
  assert.ok(st.combo >= 2 && st.bestCombo >= 2);
  st.rows[R][0] = C.TREE; st.hp[C.key(0, R)] = 2;
  press(st, false); assert.strictEqual(st.combo, 0, '박자를 놓치면 콤보가 끊긴다');
});

t('물 위에는 못 놓는다', () => {
  const st = C.create(7, [{ name: '나' }]);
  const e = C.trackEnd(st);
  st.rows[e[1] + 1][e[0]] = C.WATER;
  assert.ok(!C.canPlace(st, e[0], e[1] + 1));
});

t('짝은 혼자 앞서 깔지 않고(급할 때만), 누구도 코스터보다 maxAhead 줄 넘게 앞서 못 놓는다', () => {
  for (const seed of SEEDS.slice(0, 10)) for (const withMe of [false, true]) {
    const st = C.create(seed, [{ name: '나', bot: withMe, role: 'lay' }, { name: '민서', bot: true }]);
    C.start(st);
    let most = 0;
    for (let i = 0; i < 30 * 120 && st.phase !== 'over'; i++) { C.step(st, 1 / 30, {}); if (st.phase === 'run') most = Math.max(most, C.gap(st)); }
    if (!withMe) assert.ok(most <= C.CFG.botLayGap + 1.6, '짝 혼자 ' + most.toFixed(1) + '줄 앞섬 ' + seed);
    else assert.ok(most <= C.CFG.maxAhead + 1, '둘이 ' + most.toFixed(1) + '줄 앞섬 ' + seed);
  }
});

t('점점 빨라지고 박자도 빨라진다 · 짝 혼자면 금방 탈선, 둘이면 훨씬 오래 간다 · 끝없이 가지는 않는다', () => {
  let alone = 0, together = 0, endless = 0, faster = 0;
  for (const seed of SEEDS) {
    const a = run(seed, false), b = run(seed, true);
    alone += C.meters(a); together += C.meters(b);
    if (b.phase !== 'over') endless++;
    if (b.v > C.CFG.v0 && C.bpm(b) > C.CFG.bpm0) faster++;
  }
  const a = alone / SEEDS.length, b = together / SEEDS.length;
  console.log(`       평균 거리: 짝 혼자 ${a.toFixed(0)}m · 둘이 ${b.toFixed(0)}m`);
  assert.ok(b >= a * 2, '둘이 해도 별 차이 없음');
  assert.strictEqual(endless, 0, '10분 넘게 탈선 안 함');
  assert.strictEqual(faster, SEEDS.length);
});

console.log(`\n롤러코스터 레일 질주 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
