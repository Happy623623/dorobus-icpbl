// node 프로토타입/tests/coaster-run.test.js — 롤러코스터 질주 규칙 (영균 11/29 "순간순간 피하는 느낌 · 점점 빨라지게")
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
require(path.join(REPO, '프로토타입/js/data.js'));
require(path.join(REPO, '프로토타입/js/coop-core.js'));
require(path.join(REPO, '프로토타입/js/coaster-run.js'));
const C = globalThis.DL.CoasterRun;

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const SEEDS = Array.from({ length: 40 }, (_, i) => 900 + i * 17);

// 나도 짝 봇처럼 (잘하는 아이 흉내) · 또는 가만히
function run(seed, withMe, limit = 240) {
  const st = C.create(seed, [{ name: '나', bot: withMe }, { name: '민서', bot: true }]);
  C.start(st);
  for (let i = 0; i < 60 * limit && st.phase === 'run'; i++) C.step(st, 1 / 60, {});
  return st;
}

t('어느 줄도 세 갈래가 다 나무로 막히지 않는다 (언제나 피할 길)', () => {
  for (const seed of SEEDS) {
    const st = C.create(seed, [{ name: '나' }]);
    for (let z = 0; z < 4000; z += 50) { st.z = z; st.v = Math.min(C.CFG.vMax, C.CFG.v0 + z / 60); st.dist = z; st.genZ = Math.max(st.genZ, z); }
    st.rows.forEach((row) => assert.ok(row.items.filter((it) => it.kind === 'log').length < 3, '막힌 줄 ' + row.z));
  }
});

t('손은 맡은 사람만: 핸들은 나(처음), 점프 · 숙이기는 짝 — 남의 손은 안 움직인다', () => {
  const st = C.create(1, [{ name: '나' }, { name: '민서', bot: true }]);
  C.start(st);
  assert.ok(C.control(st, 0, 'left'));
  assert.ok(!C.control(st, 0, 'jump'));
  assert.ok(st.events.some((e) => e.type === 'notmine'));
});

t('점점 빨라지고, 역마다 자리를 바꾼다', () => {
  const st = run(SEEDS[0], true, 60);
  assert.ok(st.v > C.CFG.v0 + 5, '속도 ' + st.v);
  assert.ok(st.z > C.CFG.stationEvery, '역을 못 지남');
});

t('둘이 잘하면 멀리 가며 신호등을 고치고, 내가 가만히 있으면 금방 끝난다', () => {
  let alone = 0, together = 0, sig = 0;
  for (const seed of SEEDS) { alone += run(seed, false).dist; const st = run(seed, true); together += st.dist; sig += st.signals; }
  const a = alone / SEEDS.length, b = together / SEEDS.length;
  console.log(`       평균 거리: 나 가만히 ${a.toFixed(0)}m · 둘이 ${b.toFixed(0)}m · 둘이 신호등 평균 ${(sig / SEEDS.length).toFixed(1)}`);
  assert.ok(a < 700, '가만히 있어도 멀리 감');
  assert.ok(b > a * 2.5, '둘이 해도 별 차이 없음');
  assert.ok(sig / SEEDS.length >= 1, '신호등을 거의 못 고침');
});

console.log(`\n롤러코스터 질주 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
