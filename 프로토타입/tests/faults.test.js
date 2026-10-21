// node 프로토타입/tests/faults.test.js — 판정 시험: 정답이 통과하고, ★2·★3은 한 사람만으로는 못 푸는지
// 앞쪽 47개 = 옛 고장 3개(led·buzzer) 시험 그대로. 뒤쪽 = SPEC 13-1 새 키트(light·ir·sonar) · today · fromAuthor · blocks.
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
require(path.join(REPO, '프로토타입/js/faults.data.js'));
require(path.join(REPO, '프로토타입/js/faults.js'));
const F = globalThis.DL.FAULTS;
const LEGACY = ['wheel-3-10', 'coaster-2', 'harmonia-1'];

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok   ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
const all4 = (c) => c.every(Boolean);
const set = (f, patch) => Object.assign(f.fresh(), patch);

console.log('고장 목록:', Object.keys(F).join(', '));
t('옛 고장 id 3개가 맨 앞에 그 순서로 열거된다', () => assert.deepStrictEqual(Object.keys(F).slice(0, 3), LEGACY));

for (const id of LEGACY) {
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

console.log('\n[wheel-3-10 세부] 처음: 선 D3 · LED 거꾸로 · pinMode(3, OUTPUT) · digitalWrite(5, HIGH)');
const W = F['wheel-3-10'];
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
const C = F['coaster-2'];
t('롤러코스터: 검정 선 빠짐 → LED 짧은 다리 = 어디에도 안 이어짐(null)', () => {
  assert.strictEqual(C.measure(C.fresh(), 'leg:p2').v, null);
  assert.strictEqual(C.measure(C.fresh(), 'leg:p1').v, 5);
  assert.strictEqual(C.measure(C.solve(0), 'leg:p1').v, 2.1);
});
const H = F['harmonia-1'];
t('하모니아: digitalWrite → D6 5V (떨림 없음), tone → ≈2.5V 떨림', () => {
  const a = H.measure(H.fresh(), 'pin:D6');
  assert.strictEqual(a.v, 5); assert.strictEqual(a.wave, false);
  const b = H.measure(H.solve(0), 'pin:D6');
  assert.strictEqual(b.v, 2.5); assert.strictEqual(b.wave, true);
});

console.log('\n[harmonia-1 세부]');
t('tone만 (440Hz), 부저 바로 → 출력에서 멈춤: "라 소리가 났어요"', () => {
  const s = set(H, { cmd: 'tone', partFlip: false });
  const r = H.run(s);
  assert.strictEqual(r.stopCell, 'output'); assert.strictEqual(r.why, 'wrong-note');
  assert.ok(H.logLine(s, 2, r).includes('라 소리가 났어요'), H.logLine(s, 2, r));
});
t('부저만 바로 (digitalWrite) → 코드에서 멈춤 (need-tone)', () => assert.strictEqual(H.run(set(H, { partFlip: false })).why, 'need-tone'));
t('tone 262, 부저 거꾸로 → 부품에서 멈춤', () => assert.strictEqual(H.run(set(H, { cmd: 'tone', freq: 262 })).stopCell, 'parts'));
t('통과하면 freq=262 를 돌려준다', () => assert.strictEqual(H.run(H.solve(0)).freq, 262));

console.log('\n[coaster-2 세부]');
t('처음: 연결에서 멈춤 (gnd-off)', () => { const r = C.run(C.fresh()); assert.strictEqual(r.stopCell, 'link'); assert.strictEqual(r.why, 'gnd-off'); });
t('issues: 처음 상태에선 회로 쪽 하나뿐', () => assert.deepStrictEqual(C.issues(C.fresh()).map(i => i.side), ['circuit']));
t('wheel issues: 코드(핀 어긋남) + 둘 중 하나(선 핀) + 회로(LED)', () =>
  assert.deepStrictEqual(W.issues(W.fresh()).map(i => i.id + ':' + i.side), ['pins-differ:code', 'wire-pin:either', 'flipped:circuit']));

const OLD_COUNT = pass + fail;
console.log('\n(옛 시험 ' + OLD_COUNT + '개 끝)');

console.log('\n━━━━━━━━ 새 시험 (SPEC 13-1) ━━━━━━━━');
const fs = require('fs');
const NEW = ['wheel-night-light', 'coaster-train-signal', 'harmonia-first-note'];
const EASY = ['wheel-night-light-easy', 'harmonia-first-note-easy'];
t('고장 8개: 옛 3 + 새 3 + easy 2', () => {
  assert.strictEqual(F.list().length, 8);
  for (const id of LEGACY.concat(NEW, EASY)) assert.ok(F.get(id), id);
  assert.deepStrictEqual(F.list().filter(f => f.legacy).map(f => f.id), LEGACY);
});
t('faults.data.js = data/faults/*.json (빌드 결과가 json과 같다)', () => {
  const dir = path.join(REPO, '프로토타입/data/faults');
  const files = fs.readdirSync(dir).filter(n => n.endsWith('.json'));
  assert.strictEqual(files.length, globalThis.DL.FAULT_DATA.faults.length);
  for (const n of files) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
    assert.deepStrictEqual(globalThis.DL.FAULT_DATA.faults.find(x => x.id === j.id), j, n);
  }
});
for (const id of NEW.concat(EASY)) {
  const f = F.get(id);
  console.log('\n[' + id + '] ★' + f.star + ' ' + f.kit + ' L' + f.level + ' ' + f.title);
  t('validate 통과 + 키트·레벨·개념 카드', () => {
    const v = F.validate(f.json);
    assert.ok(v.ok, JSON.stringify(v.errors)); assert.deepStrictEqual(v.warnings, []);
    assert.ok(['light', 'ir', 'sonar'].includes(f.kit)); assert.ok(f.level >= 1);
    assert.ok(f.concept.card && f.concept.card.title && f.concept.card.line);
  });
  t('(a) 처음 상태는 통과 못 함', () => {
    const r = f.run(f.fresh());
    assert.strictEqual(r.pass, false);
    console.log('       처음 시험: ' + f.logLine(f.fresh(), 1, r) + '  checks=' + JSON.stringify(r.checks));
  });
  f.answers.forEach((a, i) => t('(b) answers "' + a.label + '" → 4칸 모두 true', () => assert.deepStrictEqual(f.checks(f.solve(i)), [true, true, true, true])));
  const circ = f.solo('circuit'), code = f.solo('code');
  console.log('       회로만: ' + JSON.stringify(circ) + '\n       코드만: ' + JSON.stringify(code));
  if (f.practice) {
    t('(c) ★1 연습: 코드 담당 혼자 풀린다', () => assert.strictEqual(code.passes, true));
    t('(c) ★1 연습: 회로만으로는 못 푼다', () => assert.strictEqual(circ.passes, false));
  } else {
    t('(c) 회로 쪽 값만 (모든 조합) 바꿔서는 통과 못 함', () => assert.strictEqual(circ.passes, false));
    t('(c) 코드 쪽 값만 (모든 조합) 바꿔서는 통과 못 함', () => assert.strictEqual(code.passes, false));
  }
  t('editable 2~8칸 · 처음 값이 options 안 · owners가 편', () => {
    const keys = Object.keys(f.options);
    assert.ok(keys.length >= 2 && keys.length <= 8, keys.length);
    keys.forEach(k => {
      assert.ok(f.options[k].includes(f.initial[k]), k);
      assert.ok(f.editable[f.owners[k]] && f.editable[f.owners[k]][k], k + ' owner');
    });
  });
}

console.log('\n[wheel-night-light 세부] 센서 A1·코드 A0 · 보다 크면 → 밤인데 꺼짐');
const L = F.get('wheel-night-light');
const setL = (p) => Object.assign(L.fresh(), p);
t('처음 값이 SPEC 13-1-4와 같다', () => {
  const s = L.fresh();
  assert.deepStrictEqual([s.sensorPin, s.readPin, s.cmp, s.threshold, s.onAct, s.offAct, s.ledPin, s.outPin, s.partFlip],
    ['A1', 'A0', '>', 300, '켜기', '끄기', 'D3', 3, false]);
});
t('처음: 코드에서 멈춤 (cmp-flip → chip:cmp, "밤인데 안 켜져요")', () => {
  const r = L.run(L.fresh());
  assert.strictEqual(r.why, 'cmp-flip'); assert.strictEqual(r.target, 'chip:cmp');
  assert.ok(L.logLine(L.fresh(), 1, r).includes('밤인데 안 켜져요'));
});
t('cmp만 고침 → 연결에서 멈춤 (sensor-pin → wire-sensor)', () => {
  const r = L.run(setL({ cmp: '<' }));
  assert.strictEqual(r.stopCell, 'link'); assert.strictEqual(r.why, 'sensor-pin'); assert.strictEqual(r.target, 'wire-sensor');
});
t('둘 다 A1 + 보다 작으면 → 통과 (판정 규칙상 맞음)', () => assert.ok(L.run(setL({ cmp: '<', readPin: 'A1' })).pass));
t('threshold 100 → "밤인데 안 켜져요", 900 → "낮에도 켜져 있어요" (chip:threshold)', () => {
  const a = L.run(setL({ cmp: '<', sensorPin: 'A0', threshold: 100 }));
  assert.strictEqual(a.target, 'chip:threshold'); assert.strictEqual(a.say, '밤인데 안 켜져요');
  const b = L.run(setL({ cmp: '<', sensorPin: 'A0', threshold: 900 }));
  assert.strictEqual(b.target, 'chip:threshold'); assert.strictEqual(b.say, '낮에도 켜져 있어요');
});
t('onAct·offAct 둘 다 켜기 → chip:onAct', () => assert.strictEqual(L.run(setL({ cmp: '<', sensorPin: 'A0', offAct: '켜기' })).target, 'chip:onAct'));
t('보다 크면 + 끄기/켜기(거꾸로의 거꾸로) → 코드 칸 true', () => assert.strictEqual(L.checks(setL({ onAct: '끄기', offAct: '켜기' }))[0], true));
t('LED 선 D5인데 코드는 D3 → 연결 wire-pin', () => assert.strictEqual(L.run(setL({ cmp: '<', sensorPin: 'A0', ledPin: 'D5' })).why, 'wire-pin'));
t('LED 거꾸로 → 부품에서 멈춤', () => assert.strictEqual(L.run(setL({ cmp: '<', sensorPin: 'A0', partFlip: true })).stopCell, 'parts'));
t('measure: A핀 전압 — 센서가 꽂힌 A1 0.6V(밤 120), A0 0V, 신호선 0.6V', () => {
  const s = L.fresh();
  assert.strictEqual(L.measure(s, 'pin:A1').v, 0.6);
  assert.strictEqual(L.measure(s, 'pin:A0').v, 0);
  assert.strictEqual(L.measure(s, 'wire-sensor').v, 0.6);
  assert.strictEqual(L.measure(s, 'leg:s2').v, 0.6);
  assert.strictEqual(L.measure(s, 'leg:s1').v, 5);
  assert.ok(L.measure(s, 'leg:s1').label.includes('조도센서'));
});
t('measure: 낮 800이면 약 3.9V (scene을 바꾼 고장)', () => {
  const day = F.make(Object.assign({}, L.json, { scene: { light: 800 } }));
  assert.strictEqual(day.measure(day.fresh(), 'pin:A1').v, 3.9);
});
t('measure: 정답이면 D3 5V, LED 긴 다리 2.1V / 처음엔 D3 0V', () => {
  assert.strictEqual(L.measure(L.solve(0), 'pin:D3').v, 5);
  assert.strictEqual(L.measure(L.solve(0), 'leg:p1').v, 2.1);
  assert.strictEqual(L.measure(L.fresh(), 'pin:D3').v, 0);
});
t('issues: 처음엔 코드(cmp) + 연결(센서 선, 회로만 고칠 수 있음)', () =>
  assert.deepStrictEqual(L.issues(L.fresh()).map(i => i.id + ':' + i.side), ['cmp-flip:code', 'sensor-pin:circuit']));
t('circuitParts에 sensor:light', () => assert.deepStrictEqual(L.circuitParts(), ['board', 'breadboard', 'resistor', 'led', 'sensor:light']));

console.log('\n[coaster-train-signal 세부] 적외선 · 조건문');
const I = F.get('coaster-train-signal');
t('처음: 코드에서 멈춤 (when-flip → chip:when)', () => {
  const r = I.run(I.fresh());
  assert.strictEqual(r.why, 'when-flip'); assert.strictEqual(r.target, 'chip:when');
});
t('measure: 센서 신호 text "감지됨" / 열차 없으면 "안 됨"', () => {
  assert.strictEqual(I.measure(I.fresh(), 'wire-sensor').text, '감지됨');
  assert.strictEqual(I.measure(I.fresh(), 'pin:D2').text, '감지됨');
  const none = F.make(Object.assign({}, I.json, { scene: { train: false } }));
  assert.strictEqual(none.measure(none.fresh(), 'leg:s2').text, '안 됨');
});
t('감지됨이면 끄기 → act-flip (chip:onAct)', () => assert.strictEqual(I.run(Object.assign(I.fresh(), { when: '감지됨', onAct: '끄기', offAct: '켜기' })).why, 'act-flip'));
t('circuitParts에 sensor:ir', () => assert.ok(I.circuitParts().includes('sensor:ir')));

console.log('\n[harmonia-first-note 세부] 초음파 · 7cm · 도');
const S = F.get('harmonia-first-note');
const setS = (p) => Object.assign(S.fresh(), p);
t('처음: 코드에서 멈춤 dist-short "소리가 안 나요"', () => {
  const r = S.run(S.fresh());
  assert.strictEqual(r.why, 'dist-short'); assert.strictEqual(r.target, 'chip:dist'); assert.strictEqual(r.say, '소리가 안 나요');
});
t('dist 10 → 코드에서 wrong-note (chip:note)', () => {
  const s = setS({ dist: 10 }); const r = S.run(s);
  assert.strictEqual(r.why, 'wrong-note'); assert.strictEqual(r.target, 'chip:note');
  assert.ok(S.logLine(s, 2, r).includes('라(440) 소리가 나요'), S.logLine(s, 2, r));
});
t('dist 10 + 도 → 부품에서 멈춤(부저 거꾸로)', () => assert.strictEqual(S.run(setS({ dist: 10, note: 262 })).stopCell, 'parts'));
t('보다 크면 + 5cm → 손이 없어도 울려요 (always-on)', () => assert.strictEqual(S.run(setS({ cmp: '>', note: 262 })).why, 'always-on'));
t('정답 dist 10·20·40 모두 통과 + freq 262', () => {
  [10, 20, 40].forEach(d => assert.ok(S.run(setS({ dist: d, note: 262, partFlip: false })).pass, d));
  assert.strictEqual(S.run(S.solve(0)).freq, 262);
});
t('measure: 센서 text "거리 7cm", 부저 핀은 정답일 때만 2.5V 떨림', () => {
  assert.strictEqual(S.measure(S.fresh(), 'wire-sensor').text, '거리 7cm');
  assert.strictEqual(S.measure(S.fresh(), 'pin:D6').v, 0);
  const m = S.measure(S.solve(0), 'pin:D6');
  assert.strictEqual(m.v, 2.5); assert.strictEqual(m.wave, true);
});
t('circuitParts: 저항 없음 + buzzer + sensor:sonar', () => assert.deepStrictEqual(S.circuitParts(), ['board', 'breadboard', 'buzzer', 'sensor:sonar']));
t('score는 scene.note에서 (도 262)', () => assert.deepStrictEqual(S.score, { note: '도', hz: 262 }));

console.log('\n[blocks · chipText]');
const KIT_OF = { 'wheel-3-10': 'led', 'harmonia-1': 'buzzer', 'wheel-night-light': 'light', 'coaster-train-signal': 'ir', 'harmonia-first-note': 'sonar' };
for (const id of Object.keys(KIT_OF)) {
  const f = F.get(id);
  t('blocks(' + KIT_OF[id] + '): chip 키가 전부 코드 칸, 코드 쪽 options는 모두 블록에 칩으로', () => {
    const b = f.blocks(f.fresh());
    assert.ok(Array.isArray(b) && b.length >= 2);
    const chips = [];
    b.forEach(row => {
      assert.ok(['set', 'if', 'do', 'else'].includes(row.kind), row.kind);
      row.parts.forEach(p => { if (typeof p === 'object') chips.push(p.chip); else assert.strictEqual(typeof p, 'string'); });
    });
    assert.ok(chips.length >= 2);
    chips.forEach(k => assert.ok(f.kitOwners[k] === 'code', k + '는 코드 칸이어야 함'));
    assert.ok(chips.filter(k => k in f.options).length >= 1, '누를 칩이 하나도 없음');
    Object.keys(f.options).filter(k => f.owners[k] === 'code').forEach(k => {
      if (k === 'level' || k === 'freq') return;   // 옛 키트: cmd에 따라 level|freq 중 하나만 보인다
      assert.ok(chips.includes(k), '코드 칩 ' + k + '이 블록에 없음');
    });
  });
}
t('blocks(buzzer): tone이면 freq 칩, digitalWrite면 level 칩', () => {
  const H2 = F.get('harmonia-1');
  assert.ok(JSON.stringify(H2.blocks(H2.solve(0))).includes('"freq"'));
  assert.ok(JSON.stringify(H2.blocks(H2.fresh())).includes('"level"'));
});
t('chipText', () => {
  assert.strictEqual(F.chipText('outPin', 3), 'D3');
  assert.strictEqual(F.chipText('readPin', 'A0'), 'A0');
  assert.strictEqual(F.chipText('readPin', 7), 'D7');
  assert.strictEqual(F.chipText('cmp', '<'), '보다 작으면');
  assert.strictEqual(F.chipText('cmp', '>'), '보다 크면');
  assert.strictEqual(F.chipText('note', 262), '도(262)');
  assert.strictEqual(F.chipText('freq', 196), '솔(196)');
  assert.strictEqual(F.chipText('threshold', 300), '300');
  assert.strictEqual(F.chipText('dist', 10), '10cm');
  assert.strictEqual(F.chipText('onAct', '켜기'), '켜기');
  assert.strictEqual(L.chipText('mode', 'OUTPUT'), 'OUTPUT');
});

console.log('\n[today()]');
const markOf = (r) => r.items.map(x => x.mark);
t('learned=[light-sensor], 레벨 3 → [복습 light ★2, 미리 보기 easy(L≤4, 안 배운), 공방]', () => {
  const r = F.today({ level: 3, learned: ['light-sensor'], pool: [] });
  assert.strictEqual(r.length, 3);
  assert.strictEqual(r[0], 'wheel-night-light');
  assert.deepStrictEqual(markOf(r), ['복습', '미리 보기', '공방']);
  assert.strictEqual(r[1], 'harmonia-first-note-easy');   // L1 easy (L5 적외선은 레벨+1을 넘음)
  assert.ok(!F.get(r[2]).legacy);
  assert.strictEqual(new Set(r).size, 3);
  console.log('       ' + JSON.stringify(r.items.map(x => x.id + '/' + x.mark)));
});
t('같은 기계 겹치지 않게: 3개 기계가 다 다르다', () => {
  const r = F.today({ level: 3, learned: ['light-sensor'], pool: [] });
  assert.strictEqual(new Set(r.map(id => F.get(id).machine)).size, 3);
});
t('레벨 4 + 조도·초음파 배움 → 미리 보기는 L5 적외선 연습', () => {
  const r = F.today({ level: 4, learned: ['light-sensor', 'ultrasonic'], pool: [] });
  assert.strictEqual(r.items[1].mark, '미리 보기'); assert.strictEqual(r[1], 'coaster-train-signal');
});
t('아무것도 안 배움 → 복습 없이도 항상 3개, legacy 없음', () => {
  const r = F.today({ level: 1, learned: [], pool: [] });
  assert.strictEqual(r.length, 3);
  r.forEach(id => assert.ok(!F.get(id).legacy, id));
  assert.ok(!markOf(r).includes('복습'));
});
t('items에 level · conceptId · conceptName · author', () => {
  const it = F.today({ level: 3, learned: ['light-sensor'], pool: [] }).items[0];
  assert.deepStrictEqual([it.level, it.conceptId, it.conceptName, it.author.kind], [3, 'light-sensor', '조도센서 회로', 'company']);
});

console.log('\n[fromAuthor · register]');
t('한쪽(회로 하나)만 망가뜨리면 {error:"solo"}', () => {
  const r = F.fromAuthor({ baseId: 'wheel-night-light', breakSide: 'circuit', breakKey: 'partFlip', breakValue: true, clue: '다리', author: { kind: 'kid', name: '지안' } });
  assert.deepStrictEqual(r, { error: 'solo' });
});
t('코드 하나만 망가뜨려도 {error:"solo"}', () => {
  const r = F.fromAuthor({ baseId: 'harmonia-first-note', breakSide: 'code', breakKey: 'note', breakValue: 330, author: { kind: 'kid', name: '지안' } });
  assert.deepStrictEqual(r, { error: 'solo' });
});
let kidJson;
t('두 쪽(회로 + 코드) 망가뜨리면 받는다: v2 JSON, validate 통과, 혼자 못 풂', () => {
  kidJson = F.fromAuthor({ baseId: 'wheel-night-light', breaks: [
    { side: 'circuit', key: 'partFlip', value: true }, { side: 'code', key: 'threshold', value: 900 }],
  clue: 'LED 다리를 봐요', author: { kind: 'kid', name: '지안' } });
  assert.ok(!kidJson.error, JSON.stringify(kidJson));
  assert.strictEqual(kidJson.schema, 'doroland.fault/2');
  assert.strictEqual(kidJson.author.kind, 'kid');
  assert.deepStrictEqual(kidJson.editable, L.json.editable);
  assert.strictEqual(kidJson.initial.circuit.partFlip, true);
  assert.strictEqual(kidJson.initial.code.threshold, 900);
  assert.strictEqual(kidJson.initial.circuit.sensorPin, 'A0');   // 정답 상태(solve(0))에서 시작
  const v = F.validate(kidJson); assert.ok(v.ok, JSON.stringify(v)); assert.deepStrictEqual(v.warnings, []);
});
t('없는 칸 · 같은 값은 거절', () => {
  assert.strictEqual(F.fromAuthor({ baseId: 'wheel-night-light', breakSide: 'code', breakKey: 'readPin', breakValue: 'A1' }).error, 'bad-key');
  assert.strictEqual(F.fromAuthor({ baseId: 'wheel-night-light', breakSide: 'code', breakKey: 'cmp', breakValue: '<' }).error, 'same');
});
t('register → get·list에 들어가고, today가 pool의 아이 출제를 "친구 출제"로', () => {
  const f = F.register(kidJson);
  assert.strictEqual(F.get(kidJson.id), f);
  assert.strictEqual(F.list().length, 9);
  const r = F.today({ level: 3, learned: ['light-sensor'], pool: [kidJson.id] });
  assert.strictEqual(r[2], kidJson.id); assert.strictEqual(r.items[2].mark, '친구 출제');
  assert.strictEqual(r.items[2].author.name, '지안');
  assert.ok(!r.slice(0, 2).includes(kidJson.id));
});
t('옛 키트(led)에서도 출제: 두 쪽 망가뜨리면 받는다', () => {
  const j = F.fromAuthor({ baseId: 'wheel-3-10', breaks: [
    { side: 'circuit', key: 'partFlip', value: true }, { side: 'code', key: 'level', value: 'LOW' }], author: { kind: 'kid', name: '민서' } });
  assert.ok(!j.error, JSON.stringify(j));
  assert.ok(F.validate(j).ok, JSON.stringify(F.validate(j)));
});

console.log('\n[judge.mjs]');
const { execFileSync } = require('child_process');
const judge = (...a) => JSON.parse(execFileSync(process.execPath, [path.join(REPO, '프로토타입/tools/judge.mjs'), ...a], { encoding: 'utf8' }));
const WNL = path.join(REPO, '프로토타입/data/faults/wheel-night-light.json');
t('run / solo / validate 세 명령이 JSON을 낸다', () => {
  const r = judge('run', WNL);
  assert.strictEqual(r.pass, false); assert.strictEqual(r.stopCell, 'code');
  const so = judge('solo', WNL);
  assert.strictEqual(so.circuit.passes, false); assert.strictEqual(so.code.passes, false);
  assert.deepStrictEqual(judge('validate', WNL), { ok: true, errors: [], warnings: [] });
});
t('run에 상태 파일({circuit,code})을 주면 그 상태로 판정', () => {
  const tmp = path.join(require('os').tmpdir(), 'dl-judge-state-' + process.pid + '.json');
  fs.writeFileSync(tmp, JSON.stringify({ circuit: { sensorPin: 'A0' }, code: { cmp: '<' } }));
  try { assert.strictEqual(judge('run', WNL, tmp).pass, true); } finally { fs.unlinkSync(tmp); }
});
t('validate가 틀린 고장을 잡는다 (칸 이름)', () => {
  const bad = JSON.parse(JSON.stringify(L.json));
  bad.editable = { circuit: { sensorPin: ['A0', 'A1'] }, code: { wirePin: ['D2', 'D3'] } };
  const v = F.validate(bad);
  assert.strictEqual(v.ok, false); assert.ok(v.errors.some(e => e.includes('wirePin')), JSON.stringify(v.errors));
});

console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패 (옛 ' + OLD_COUNT + ' + 새 ' + (pass + fail - OLD_COUNT) + ')');
process.exit(fail ? 1 : 0);
