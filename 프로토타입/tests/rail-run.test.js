// node 프로토타입/tests/rail-run.test.js — 롤러코스터 레일 깔기(끝없는 판) 규칙 (docs/MILESTONE.md, 영균 11/29)
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
require(path.join(REPO, '프로토타입/js/data.js'));
require(path.join(REPO, '프로토타입/js/rail-run.js'));
const R = globalThis.DL.RailRun;

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const SEEDS = Array.from({ length: 40 }, (_, i) => 500 + i * 13);

// 나 = 사람 빠르기로 부수는 봇(잘하는 아이 흉내, 짝은 그 반대 일 = 나르고 깔기), 가만히 = 아무것도 안 하는 나
function run(seed, withMe, limit = 180) {
  const st = R.create(seed, [{ name: '나', bot: withMe, role: 'gather' }, { name: '민서', bot: true }]);
  if (withMe) { st.players[0].speed = R.CFG.playerSpeed; st.players[0].carryMax = R.CFG.carryMax; }
  for (let i = 0; i < 30 * limit && st.phase !== 'lose'; i++) R.step(st, 1 / 30, { mx: 0, my: 0 });
  return st;
}

t('구간마다 끝 칸에 역이 있고, 레일 끝에서 다음 역까지 길이 있다', () => {
  for (const seed of SEEDS) {
    const st = R.create(seed, [{ name: '나' }]);
    assert.ok(st.stations.length >= 2);
    st.stations.forEach((s) => assert.strictEqual(s.c % R.CHUNK, R.CHUNK - 1));
    assert.ok(R.plannedRoute(st).length > 10, '길 없음 ' + seed);
  }
});

t('바위는 3번 · 나무는 2번 두드려야 부서지고, 부수면 물자칸 레일 +1', () => {
  const st = R.create(7, [{ name: '나' }]);
  st.phase = 'run';
  // 내 바로 오른쪽에 바위를 둔다
  const p = st.players[0], c = Math.floor(p.x) + 1, r = Math.floor(p.y);
  st.cols[c][r] = R.ROCK; st.hp[R.key(c, r)] = 3; p.dir = 0;
  const stock = st.stock;
  const hits = [];
  for (let k = 0; k < 3; k++) { st.t += 0.2; R.step(st, 0.001, { press: true }); hits.push(st.events.map((e) => e.type).join(',')); }
  assert.strictEqual(R.cell(st, c, r), R.GRASS, hits.join(' | '));
  assert.ok(st.stock >= stock + 1);
});

t('끝없이 간다: 역에 닿으면 신호등 +1 · 열차가 빨라진다', () => {
  const st = run(SEEDS[0], true, 90);
  assert.ok(st.signals >= 1, '역 0개');
  assert.ok(st.v > R.CFG.v0);
  assert.ok(st.cols.length > R.CHUNK * 2, '맵이 안 늘어남');
});

t('짝 혼자서는 금방 탈선, 둘이면 역을 여럿 지난다 (3분)', () => {
  let alone = 0, together = 0, lostTogether = 0;
  for (const seed of SEEDS) {
    alone += run(seed, false).signals;
    const st = run(seed, true);
    together += st.signals;
    if (st.phase === 'lose') lostTogether++;
  }
  const a = alone / SEEDS.length, b = together / SEEDS.length;
  console.log(`       3분 동안 평균 역: 짝 혼자 ${a.toFixed(1)} · 둘이 ${b.toFixed(1)} (둘이 탈선 ${lostTogether}/${SEEDS.length})`);
  assert.ok(a <= 1.5, '짝 혼자서도 너무 멀리 감');
  assert.ok(b >= a + 2, '둘이 해도 별 차이 없음');
});

console.log(`\n레일 깔기 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
