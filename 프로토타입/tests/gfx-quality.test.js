// node 프로토타입/tests/gfx-quality.test.js — 자동 품질 규칙(js/gfx.js autoQuality, F 12/5): 느리면 한 칸씩 내리고 · 빨라지면 되돌리고 · 왔다 갔다 막기 · 기억
// 섬 · 토벌 · 코스터가 같은 규칙 하나를 쓴다. 바빌론 없이(가짜 칸) 시간만 흘려서 본다.
'use strict';
const path = require('path');
const assert = require('assert');
globalThis.window = globalThis;
let NOW = 0;
globalThis.performance = { now: () => NOW };
globalThis.location = { search: '' };
require(path.join(__dirname, '..', 'js', 'gfx.js'));
const G = globalThis.DL.Gfx;

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
function fakeSteps(log) { return ['msaa', 'ink', 'fx', 'res'].map((n) => ({ name: n, down: () => log.push('-' + n), up: () => log.push('+' + n) })); }
// ms 동안 dt 간격으로 장면을 흘린다(work = 우리 일 시간)
function run(aq, ms, dt, work) { for (let t = 0; t < ms; t += dt) { NOW += dt; aq.tick(dt, work); } }

t('빠르면(16.7ms) 아무것도 안 내린다', () => {
  const log = [], aq = G.autoQuality({ steps: fakeSteps(log) });
  run(aq, 20000, 16.7, 3);
  assert.strictEqual(aq.level(), 0); assert.deepStrictEqual(log, []);
});
t('느리면(33ms) 2초씩 재서 한 칸씩 내린다 — 바꾼 뒤 첫 2초는 버림(셰이더 다시 짓는 동안)', () => {
  const log = [], aq = G.autoQuality({ steps: fakeSteps(log) });
  run(aq, 2100, 33, 20); assert.strictEqual(aq.level(), 0, '처음 2초는 버린다');
  run(aq, 2000, 33, 20); assert.strictEqual(aq.level(), 1);
  run(aq, 2000, 33, 20); assert.strictEqual(aq.level(), 1, '바꾼 뒤 2초는 버린다');
  run(aq, 2000, 33, 20); assert.strictEqual(aq.level(), 2);
  run(aq, 20000, 33, 20); assert.strictEqual(aq.level(), 4, '끝 칸에서 멈춘다');
  assert.deepStrictEqual(log, ['-msaa', '-ink', '-fx', '-res']);
});
t('가운데값은 16.7 이어도 자주 빠지는 장면(평균 20ms 넘음)이면 내린다 — 주사율에 붙은 가운데값이 놓치는 끊김', () => {
  const log = [], aq = G.autoQuality({ steps: fakeSteps(log) });
  for (let i = 0; i < 400; i++) { const dt = i % 3 === 2 ? 33.4 : 16.7; NOW += dt; aq.tick(dt, 10); }
  assert.ok(aq.level() >= 1, 'level ' + aq.level());
});
t('빨라지면(주사율에 붙고 일 시간 7ms 안) 세 번 잇달아 확인 뒤 위 칸부터 되돌린다', () => {
  const log = [], aq = G.autoQuality({ steps: fakeSteps(log) });
  aq.set(2); log.length = 0;
  run(aq, 2000 * 4 + 50, 16.7, 4); assert.strictEqual(aq.level(), 1);
  assert.deepStrictEqual(log, ['+ink']);
});
t('일 시간이 크면(화면은 60 이어도 여유 없음) 되돌리지 않는다', () => {
  const log = [], aq = G.autoQuality({ steps: fakeSteps(log) });
  aq.set(2);
  run(aq, 30000, 16.7, 12); assert.strictEqual(aq.level(), 2);
});
t('올리자마자 다시 느려지면 내리고, 다음 올리기는 30초 뒤(깜빡임 막기)', () => {
  const log = [], aq = G.autoQuality({ steps: fakeSteps(log) });
  aq.set(1);
  run(aq, 2000 * 4 + 50, 16.7, 4); assert.strictEqual(aq.level(), 0, '빨라서 올림');
  run(aq, 4100, 33, 20); assert.strictEqual(aq.level(), 1, '바로 느려져서 내림');
  const t0 = NOW;
  while (aq.level() === 1 && NOW - t0 < 60000) run(aq, 100, 16.7, 4);
  assert.ok(NOW - t0 >= 30000, '30초 안에 다시 올리지 않는다 (' + Math.round((NOW - t0) / 1000) + '초)');
});
t('탭을 떠났다 오는 긴 틈(250ms 넘음)은 재지 않는다', () => {
  const log = [], aq = G.autoQuality({ steps: fakeSteps(log) });
  run(aq, 20000, 900, 1); assert.strictEqual(aq.level(), 0);
});
t('enabled() 가 false 면(제목 화면 · 멈춤) 재지 않는다', () => {
  const log = [], aq = G.autoQuality({ steps: fakeSteps(log), enabled: () => false });
  run(aq, 20000, 40, 30); assert.strictEqual(aq.level(), 0);
});
t('key 가 있으면 고른 칸을 기억해 다음 판(다시 도전)은 거기서 시작한다', () => {
  const a = G.autoQuality({ key: 'test', steps: fakeSteps([]) });
  run(a, 8100, 40, 30); const lv = a.level(); assert.ok(lv >= 2);
  const log = [], b = G.autoQuality({ key: 'test', steps: fakeSteps(log) });
  assert.strictEqual(b.level(), lv); assert.strictEqual(log.length, lv);
});

console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
