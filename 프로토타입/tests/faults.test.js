// node 프로토타입/tests/faults.test.js — 모든 고장(공작소 아두이노 3 + 커리큘럼 키트) 판정 시험: 정답이 통과하고, ★2·★3은 한 사람만으로는 못 푸는지.
// 공작소 세 고장의 세부 시험은 옛 SPEC 7-3 그대로(id 끝 '-ino'). 키트 세부는 tests/kits.test.js
// 12/4 E단계(기획/29): 앱은 고장을 더 쓰지 않는다. 이 엔진(tools/judge/)은 고장공방(AI+X 기말)이 tools/judge.mjs 로 부르는 판정 한 벌이라 시험을 남긴다.
'use strict';
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
// 고장은 faults/*.json 을 바로 읽는다(judge.mjs · 고장공방과 같은 길)
const FAULT_DIR = path.join(REPO, '프로토타입/faults');
const NOT_FAULTS = ['concepts.json', 'places.json', 'rules.json'];
globalThis.DL = {
  FAULT_DATA: fs.readdirSync(FAULT_DIR).filter((f) => f.endsWith('.json') && !NOT_FAULTS.includes(f)).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(FAULT_DIR, f), 'utf8'))),
  CONCEPTS: JSON.parse(fs.readFileSync(path.join(FAULT_DIR, 'concepts.json'), 'utf8'))
};
require(path.join(REPO, '프로토타입/tools/judge/faults.js'));
require(path.join(REPO, '프로토타입/tools/judge/kits.js'));
const F = globalThis.DL.FAULTS;

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok   ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
const all4 = (c) => c.every(Boolean);
const set = (f, patch) => Object.assign(f.fresh(), patch);

console.log('고장 목록:', Object.keys(F).join(', '));
t('고장 id 7개만 열거된다 (도움 값은 숨김)', () => assert.deepStrictEqual(Object.keys(F).sort(), ['coaster-2', 'coaster-2-ino', 'harmonia-1', 'harmonia-1-ino', 'sign-dots', 'wheel-3-10', 'wheel-3-10-ino']));
t('오늘의 고장 네 자리(wheel-3-10 · coaster-2 · harmonia-1 · sign-dots)는 키트 고장이다', () => ['wheel-3-10', 'coaster-2', 'harmonia-1', 'sign-dots'].forEach(id => assert.notStrictEqual(F[id].kit, 'arduino', id)));

for (const id of Object.keys(F)) {
  const f = F[id];
  console.log('\n[' + id + '] ★' + f.star + ' ' + f.title);
  t('(a) 처음 상태는 통과 못 함', () => {
    const r = f.run(f.fresh());
    assert.strictEqual(r.pass, false);
    console.log('       처음 시험: ' + f.logLine(f.fresh(), 1, r) + '  checks=' + JSON.stringify(r.checks));
  });
  f.solutions.forEach((sol, i) => {
    t('(b) 정답 "' + sol.label + '" → 4칸 모두 true', () => {
      const c = f.checks(f.solve(i));
      assert.deepStrictEqual(c, [true, true, true, true]);
    });
  });
  const circ = f.solo('circuit'), code = f.solo('code');
  console.log('       회로만: ' + JSON.stringify(circ) + '\n       코드만: ' + JSON.stringify(code));
  if (f.practice) {
    t('(c) ★1 연습: 회로 담당 혼자 통과 가능(정상)', () => assert.strictEqual(circ.passes, true));
    t('(c) ★1 연습: 코드만으로는 통과 못 함', () => assert.strictEqual(code.passes, false));
  } else {
    t('(c) 회로 쪽 값만 (가능한 모든 조합) 바꿔서는 통과 못 함', () => assert.strictEqual(circ.passes, false));
    t('(c) 코드 쪽 값만 (가능한 모든 조합) 바꿔서는 통과 못 함', () => assert.strictEqual(code.passes, false));
  }
  t('owners: 모든 option 값에 담당이 있다', () => {
    Object.keys(f.options).forEach(k => assert.ok(f.owners[k] === 'circuit' || f.owners[k] === 'code', k));
  });
  t('처음 상태의 값은 모두 options 안에 있다', () => {
    Object.keys(f.options).forEach(k => assert.ok(f.options[k].includes(f.initial[k]), k + '=' + f.initial[k]));
  });
}

console.log('\n[wheel-3-10-ino 세부] 처음: 선 D3 · LED 거꾸로 · pinMode(3, OUTPUT) · digitalWrite(5, HIGH)');
const W = F['wheel-3-10-ino'];
t('처음 값이 SPEC 7-3과 같다', () => {
  const s = W.fresh();
  assert.deepStrictEqual([s.wirePin, s.partFlip, s.resistor, s.modePin, s.mode, s.writePin, s.level], ['D3', true, 220, 3, 'OUTPUT', 5, 'HIGH']);
});
t('(d) 정답 1: 코드 둘 다 3 + 선 D3 + LED 바로 → 통과', () => assert.ok(all4(W.checks(set(W, { modePin: 3, writePin: 3, wirePin: 'D3', partFlip: false })))));
t('(d) 정답 2: 코드 둘 다 5 + 선 D5 + LED 바로 → 통과', () => assert.ok(all4(W.checks(set(W, { modePin: 5, writePin: 5, wirePin: 'D5', partFlip: false })))));
t('(d) pinMode·digitalWrite 핀이 다르면 code 칸 false (처음 상태)', () => assert.strictEqual(W.checks(W.fresh())[0], false));
t('(d) pinMode 5 · digitalWrite 3 처럼 거꾸로 어긋나도 code 칸 false', () => assert.strictEqual(W.checks(set(W, { modePin: 5, writePin: 3, partFlip: false }))[0], false));
t('(d) 핀이 달라도 모든 선 위치·LED 방향에서 code 칸 false', () => {
  for (const m of [2,3,4,5,6,7]) for (const w of [2,3,4,5,6,7]) if (m !== w)
    for (const pin of W.options.wirePin) for (const flip of [true, false])
      assert.strictEqual(W.checks(set(W, { modePin: m, writePin: w, wirePin: pin, partFlip: flip }))[0], false);
});
t('코드 둘 다 5인데 선은 D3 → 연결에서 멈춤 (why=wire-pin)', () => {
  const r = W.run(set(W, { modePin: 5, partFlip: false }));
  assert.strictEqual(r.stopCell, 'link'); assert.strictEqual(r.why, 'wire-pin');
});
t('코드 3·선 D3 맞췄는데 LED 거꾸로 → 부품에서 멈춤', () => assert.strictEqual(W.run(set(W, { writePin: 3 })).stopCell, 'parts'));
t('LOW → 코드에서 멈춤 (why=level-low)', () => assert.strictEqual(W.run(set(W, { writePin: 3, partFlip: false, level: 'LOW' })).why, 'level-low'));
t('저항 10kΩ → 출력에서 "너무 어두워요"로 멈춤', () => {
  const s = set(W, { writePin: 3, partFlip: false, resistor: 10000 });
  const r = W.run(s);
  assert.strictEqual(r.stopCell, 'output');
  assert.ok(W.logLine(s, 3, r).includes('너무 어두워요'), W.logLine(s, 3, r));
});
t('저항 100Ω → 통과 + 기록 "밝지만 오래 못 가요"', () => {
  const s = set(W, { writePin: 3, partFlip: false, resistor: 100 });
  const r = W.run(s);
  assert.ok(r.pass); assert.ok(r.notes[0].includes('밝지만 오래 못 가요'));
});
t('시험 기록 문장: "1회차 — 연결에서 확인 신호가 멈췄어요"', () => {
  const s = set(W, { modePin: 5, partFlip: false });
  assert.strictEqual(W.logLine(s, 1, W.run(s)), '1회차 — 연결에서 확인 신호가 멈췄어요');
});
t('회로 담당 혼자(선·LED·저항 모든 조합 36개) → 통과 0', () => assert.strictEqual(W.solo('circuit').passes, false));
t('코드 담당 혼자(핀·HIGH/LOW 모든 조합) → 통과 0', () => assert.strictEqual(W.solo('code').passes, false));

console.log('\n[측정값]');
const s0 = W.fresh();
t('처음: D3 0V (OUTPUT인데 아무도 HIGH를 안 씀), D5 0V (OUTPUT 아님)', () => {
  assert.strictEqual(W.measure(s0, 'pin:D3').v, 0);
  assert.strictEqual(W.measure(s0, 'pin:D5').v, 0);
  assert.strictEqual(W.measure(s0, 'pin:GND').v, 0);
  assert.strictEqual(W.measure(s0, 'pin:5V').v, 5);
});
t('코드를 3으로 맞추면 D3 5V, 5로 맞추면 D5 5V', () => {
  assert.strictEqual(W.measure(set(W, { writePin: 3 }), 'pin:D3').v, 5);
  assert.strictEqual(W.measure(set(W, { modePin: 5 }), 'pin:D5').v, 5);
});
t('정답(3): 저항 앞 5V, LED 긴 다리 2.1V, 짧은 다리 0V', () => {
  const s = W.solve(0);
  assert.strictEqual(W.measure(s, 'leg:r1').v, 5);
  assert.strictEqual(W.measure(s, 'leg:p1').v, 2.1);
  assert.strictEqual(W.measure(s, 'leg:p2').v, 0);
  assert.ok(W.measure(s, 'leg:p1').label.includes('긴 다리'));
});
t('LED 거꾸로(코드 3): LED 앞까지 5V, 뒤 0V — 전기가 막힘', () => {
  const s = set(W, { writePin: 3 });
  assert.strictEqual(W.measure(s, 'leg:p1').v, 5);
  assert.strictEqual(W.measure(s, 'leg:p2').v, 0);
  assert.ok(W.measure(s, 'leg:p1').label.includes('짧은 다리'));
});
const C = F['coaster-2-ino'];
t('롤러코스터: 검정 선 빠짐 → LED 짧은 다리 = 어디에도 안 이어짐(null)', () => {
  assert.strictEqual(C.measure(C.fresh(), 'leg:p2').v, null);
  assert.strictEqual(C.measure(C.fresh(), 'leg:p1').v, 5);
  assert.strictEqual(C.measure(C.solve(0), 'leg:p1').v, 2.1);
});
const H = F['harmonia-1-ino'];
t('하모니아: digitalWrite → D6 5V (떨림 없음), tone → ≈2.5V 떨림', () => {
  const a = H.measure(H.fresh(), 'pin:D6');
  assert.strictEqual(a.v, 5); assert.strictEqual(a.wave, false);
  const b = H.measure(H.solve(0), 'pin:D6');
  assert.strictEqual(b.v, 2.5); assert.strictEqual(b.wave, true);
});

console.log('\n[harmonia-1-ino 세부]');
t('tone만 (440Hz), 부저 바로 → 출력에서 멈춤: "라 소리가 났어요"', () => {
  const s = set(H, { cmd: 'tone', partFlip: false });
  const r = H.run(s);
  assert.strictEqual(r.stopCell, 'output'); assert.strictEqual(r.why, 'wrong-note');
  assert.ok(H.logLine(s, 2, r).includes('라 소리가 났어요'), H.logLine(s, 2, r));
});
t('부저만 바로 (digitalWrite) → 코드에서 멈춤 (need-tone)', () => assert.strictEqual(H.run(set(H, { partFlip: false })).why, 'need-tone'));
t('tone 262, 부저 거꾸로 → 부품에서 멈춤', () => assert.strictEqual(H.run(set(H, { cmd: 'tone', freq: 262 })).stopCell, 'parts'));
t('통과하면 freq=262 를 돌려준다', () => assert.strictEqual(H.run(H.solve(0)).freq, 262));

console.log('\n[coaster-2-ino 세부]');
t('처음: 연결에서 멈춤 (gnd-off)', () => { const r = C.run(C.fresh()); assert.strictEqual(r.stopCell, 'link'); assert.strictEqual(r.why, 'gnd-off'); });
t('issues: 처음 상태에선 회로 쪽 하나뿐', () => assert.deepStrictEqual(C.issues(C.fresh()).map(i => i.side), ['circuit']));
t('wheel issues: 코드(핀 어긋남) + 둘 중 하나(선 핀) + 회로(LED)', () =>
  assert.deepStrictEqual(W.issues(W.fresh()).map(i => i.id + ':' + i.side), ['pins-differ:code', 'wire-pin:either', 'flipped:circuit']));

console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
