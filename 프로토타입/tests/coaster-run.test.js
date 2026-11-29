// node 프로토타입/tests/coaster-run.test.js — 롤러코스터 레일 질주 규칙 (영균 11/29 "좌우로 길 놓기 · 점점 빨라짐 · 둘 다 놓고 부수기")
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

// 나 = 잘하는 아이 흉내(봇, 주로 놓기) · 또는 가만히. 짝은 눈치 봇
function run(seed, withMe, limit = 180) {
  const st = C.create(seed, [{ name: '나', bot: withMe, role: 'lay' }, { name: '민서', bot: true }]);
  C.start(st);
  for (let i = 0; i < 30 * limit && st.phase !== 'over'; i++) C.step(st, 1 / 30, {});
  return st;
}

t('구간마다 끝 줄에 역, 레일 끝에서 다음 역까지 길이 있다', () => {
  for (const seed of SEEDS) {
    const st = C.create(seed, [{ name: '나' }]);
    st.stations.forEach((s) => assert.strictEqual(s.z % C.CHUNK, C.CHUNK - 1));
    assert.ok(C.plannedRoute(st).length > 8, '길 없음 ' + seed);
  }
});

t('커서 칸에 Space: 레일 끝 옆이면 놓고(재료 -1), 바위면 3번 두드려 부수고(재료 +2)', () => {
  const st = C.create(3, [{ name: '나' }]);
  C.start(st); st.phase = 'run';
  const p = st.players[0], e = C.trackEnd(st), stock = st.stock;
  p.x = e[0]; p.z = e[1] + 1; st.rows[p.z][p.x] = C.GRASS;
  C.step(st, 0.001, { act: true });
  assert.strictEqual(C.trackEnd(st)[1], e[1] + 1); assert.strictEqual(st.stock, stock - 1 + (st.events.some((x) => x.type === 'regen') ? 1 : 0));
  p.z += 2; st.rows[p.z][p.x] = C.ROCK; st.hp[C.key(p.x, p.z)] = 3;
  const s2 = st.stock;
  for (let k = 0; k < 3; k++) { st.t += 0.2; C.step(st, 0.001, { act: true }); }
  assert.strictEqual(C.cell(st, p.x, p.z), C.GRASS); assert.ok(st.stock >= s2 + 2);
});

t('뒤로는 못 놓는다 · 물 위에도 못 놓는다', () => {
  const st = C.create(5, [{ name: '나' }]);
  const e = C.trackEnd(st);
  assert.ok(!C.canPlace(st, e[0], e[1] - 1));
  st.rows[e[1] + 1][e[0]] = C.WATER;
  assert.ok(!C.canPlace(st, e[0], e[1] + 1));
});

t('점점 빨라지고, 둘이 잘하면 역을 여럿 지나며 신호등을 켠다 · 짝 혼자면 금방 탈선', () => {
  let alone = 0, together = 0, rows = 0;
  for (const seed of SEEDS) { alone += run(seed, false).signals; const st = run(seed, true); together += st.signals; rows += C.trackEnd(st)[1]; }
  const a = alone / SEEDS.length, b = together / SEEDS.length;
  console.log(`       3분 동안 평균 신호등: 짝 혼자 ${a.toFixed(1)} · 둘이 ${b.toFixed(1)} (둘이 평균 ${(rows / SEEDS.length).toFixed(0)}줄)`);
  assert.ok(a <= 1.5, '짝 혼자서도 멀리 감');
  assert.ok(b >= a + 2, '둘이 해도 별 차이 없음');
});

console.log(`\n롤러코스터 레일 질주 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
