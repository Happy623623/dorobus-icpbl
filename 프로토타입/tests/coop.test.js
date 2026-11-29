// node 프로토타입/tests/coop.test.js — 협동 판 ② 관람차 빛길 · ④ 롤러코스터 레일 (기획/26)
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
require(path.join(REPO, '프로토타입/js/data.js'));
require(path.join(REPO, '프로토타입/js/coop-lightpath.js'));
require(path.join(REPO, '프로토타입/js/coop-rail.js'));
const { Lightpath: LP, Rail } = globalThis.DL;

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }

const SEEDS = Array.from({ length: 60 }, (_, i) => 1000 + i * 7);

t('빛길: 별 1~3 판이 모두 만들어지고, 정답대로 돌리면 관람차까지 빛이 간다', () => {
  for (const stars of [1, 2, 3]) for (const seed of SEEDS) {
    const b = LP.generate(stars, seed);
    assert.ok(!LP.solved(b), `섞은 판이 이미 풀림 ★${stars} ${seed}`);
    b.path.forEach((i) => { b.cells[i].rot = LP.shapeFor(b.cells[i].sol).rot; });
    assert.ok(LP.solved(b), `정답인데 안 풀림 ★${stars} ${seed}`);
  }
});

t('빛길: 길 조각은 나와 짝이 30~70%씩 나눠 갖고, 첫 칸은 내 것', () => {
  for (const seed of SEEDS) {
    const b = LP.generate(2, seed);
    const mine = b.path.filter((i) => b.cells[i].owner === 0).length;
    assert.ok(mine >= b.path.length * 0.3 && mine <= b.path.length * 0.7);
    assert.strictEqual(b.cells[b.start[0] * b.w].owner, 0);
  }
});

t('빛길: ★3 은 관람차가 둘(갈림길) — 하나만 이으면 안 풀린다', () => {
  for (const seed of SEEDS) {
    const b = LP.generate(3, seed);
    assert.strictEqual(b.goals.length, 2);
    assert.ok(b.cells.some((c) => c.sol != null && c.kind === 'tee'), '갈림 조각 없음');
  }
});

t('빛길: 내 색이 아닌 조각은 내가 못 돌린다', () => {
  const b = LP.generate(1, 42);
  const theirs = b.cells.findIndex((c) => c.owner === 1);
  const before = b.cells[theirs].rot;
  assert.strictEqual(LP.tap(b, theirs, 0), false);
  assert.strictEqual(b.cells[theirs].rot, before);
});

t('빛길: 나(같은 규칙의 봇)와 짝 봇이 번갈아 두면 풀린다 — 짝 혼자서는 못 푼다', () => {
  for (const stars of [1, 2, 3]) for (const seed of SEEDS) {
    const rnd = globalThis.DL.data.seeded(seed);
    const solo = LP.generate(stars, seed);
    for (let k = 0; k < 200; k++) { const a = LP.botChoose(solo, rnd, 1); if (a && a.type === 'rotate') LP.tap(solo, a.i, 1); }
    assert.ok(!LP.solved(solo), `짝 혼자 풀어 버림 ★${stars} ${seed}`);

    const b = LP.generate(stars, seed);
    let moves = 0;
    for (; moves < 400 && !LP.solved(b); moves++) {
      const who = moves % 2;
      const a = LP.botChoose(b, rnd, who);
      if (a && a.type === 'rotate') LP.tap(b, a.i, who);
      if (stars === 3 && moves === 6) LP.codexStrike(b, rnd);
    }
    assert.ok(LP.solved(b), `둘이 해도 안 풀림 ★${stars} ${seed}`);
  }
});

t('빛길: 등급 = 시간 (기준 안 S · 1.5배 안 A · 그 위 B), 부품 = 등급 × 별', () => {
  assert.deepStrictEqual(LP.grade(20, 25, 1), { grade: 'S', parts: 3 });
  assert.deepStrictEqual(LP.grade(37, 25, 2), { grade: 'A', parts: 4 });
  assert.deepStrictEqual(LP.grade(90, 55, 3), { grade: 'B', parts: 3 });
});

// 레일: 같은 판을 '나 없이(가만히)' · '나도 같이(사람 속도로 나르는 봇)' 두 번 돌린다
function runRail(seed, withMe) {
  const crew = [{ name: '나', color: '#fff', bot: withMe, role: 'carry' }, { name: '민서', bot: true, role: 'carry' }, { name: '하준', bot: true, role: 'clear' }];
  const st = Rail.create(seed, crew);
  if (withMe) { st.players[0].speed = Rail.CFG.playerSpeed; st.players[0].carryMax = Rail.CFG.carryMax; }
  for (let i = 0; i < 30 * 300 && st.phase !== 'win' && st.phase !== 'lose'; i++) Rail.step(st, 1 / 30, { mx: 0, my: 0 });
  return st;
}

t('레일: 판마다 레일 끝에서 역까지 길이 있다 (강에 틈이 있다)', () => {
  for (const seed of SEEDS) assert.ok(Rail.plannedRoute(Rail.create(seed, [{ name: '나' }])).length > 10, '길 없음 ' + seed);
});

t('레일: 가상 친구 둘만으로는 대부분 탈선, 내가 같이 하면 대부분 성공', () => {
  let alone = 0, together = 0, times = [];
  for (const seed of SEEDS) {
    if (runRail(seed, false).phase === 'win') alone++;
    const st = runRail(seed, true);
    if (st.phase === 'win') { together++; times.push(st.t); }
  }
  const avg = times.reduce((a, b) => a + b, 0) / Math.max(1, times.length);
  console.log(`       둘만 성공 ${alone}/${SEEDS.length} · 셋이 성공 ${together}/${SEEDS.length} · 성공 평균 ${avg.toFixed(0)}초`);
  assert.ok(alone <= SEEDS.length * 0.35, '친구 둘만으로 너무 쉽게 성공');
  assert.ok(together >= SEEDS.length * 0.7, '셋이 해도 너무 자주 탈선');
});

t('레일: 레일은 레일 끝 바로 옆 풀 칸에만 깔린다', () => {
  const st = Rail.create(5, [{ name: '나' }]);
  const e = Rail.trackEnd(st);
  assert.ok(Rail.canPlace(st, e[0] + 1, e[1]));
  assert.ok(!Rail.canPlace(st, e[0] + 2, e[1]));
  assert.ok(!Rail.canPlace(st, e[0], e[1]));
});

console.log(`\n협동 판 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
