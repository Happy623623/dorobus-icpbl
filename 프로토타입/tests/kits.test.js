// node 프로토타입/tests/kits.test.js — 키트 고장(조도센서 · 초음파 · 적외선 · 도트 전광판) 판정 시험
// ① 4칸 판정과 시험 상황 흉내(sim)가 모든 상태에서 같은 답을 내는가 (값만 보는 판정이 실제 동작과 어긋나지 않게)
// ② 회로 손 · 코드 손 한쪽만으론 못 푸는가 (★1 연습은 회로 손 혼자 풀림)
// ③ fix() 가 그 손의 칸만 고치고, 고치면 그 문제가 사라지는가
// ④ 측정기 · 기록 문장 · 개념 표 · 자리 분야(fields) · 3단계 힌트 — 수업 레벨은 읽지 않는다 (기획/24)
//
// 고장은 faults/*.json 을 바로 읽는다(서버 engine.mjs 와 같은 길). 묶음(faults-data.js)이 늦어도 새 고장을 시험할 수 있게.
'use strict';
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
const FAULT_DIR = path.join(REPO, '프로토타입/faults');
const NOT_FAULTS = ['concepts.json', 'places.json', 'rules.json'];
const DATA = fs.readdirSync(FAULT_DIR).filter((f) => f.endsWith('.json') && !NOT_FAULTS.includes(f)).sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(FAULT_DIR, f), 'utf8')));
const CONCEPTS = JSON.parse(fs.readFileSync(path.join(FAULT_DIR, 'concepts.json'), 'utf8'));
globalThis.DL = { FAULT_DATA: DATA, CONCEPTS };
require(path.join(REPO, '프로토타입/js/faults.js'));
require(path.join(REPO, '프로토타입/js/kits.js'));
const F = globalThis.DL.FAULTS;

// 개념 표: 새 모양 {fields:{M:[..]}} · 옛 모양 {levels:[{concepts}]} 둘 다 읽는다 (바뀌는 중)
function allConcepts(c) {
  const out = [];
  if (c.fields) Object.keys(c.fields).forEach((k) => (c.fields[k] || []).forEach((x) => out.push(x.id)));
  if (c.levels) c.levels.forEach((l) => (l.concepts || []).forEach((x) => out.push(x.id)));
  (c.extra || []).forEach((x) => out.push(x.id));
  return out;
}
const FIELD_IDS = ['M', 'C', 'I', 'D'];

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok   ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
const set = (f, patch) => Object.assign(f.fresh(), patch);

// 고장의 모든 선택 칸 조합
function allStates(f) {
  const keys = Object.keys(f.options);
  const out = [];
  (function walk(i, s) {
    if (i === keys.length) { out.push(Object.assign({}, s)); return; }
    for (const v of f.options[keys[i]]) { s[keys[i]] = v; walk(i + 1, s); }
  })(0, f.fresh());
  return out;
}

const KIT_IDS = Object.keys(F).filter((id) => F[id].kit && F[id].kit !== 'arduino');
t('키트 고장 4개 (조도 · 적외선 · 초음파 · 도트)', () => assert.deepStrictEqual(KIT_IDS.map((id) => F[id].kit).sort(), ['dots', 'ir', 'mood', 'sonar']));

for (const id of KIT_IDS) {
  const f = F[id];
  const states = allStates(f);
  console.log('\n[' + id + '] ' + f.kitName + ' · ' + f.concept + ' · ★' + f.star + ' · 상태 ' + states.length + '개');

  t('① 모든 상태: 4칸 모두 초록 ⇔ 모든 시험 상황이 기대대로', () => {
    let bad = 0, first = null;
    for (const s of states) {
      const cells = f.checks(s).every(Boolean);
      const scen = f.sim(s).every((x) => x.ok);
      if (cells !== scen) { bad++; if (!first) first = { s, cells, scen }; }
    }
    assert.strictEqual(bad, 0, '어긋남 ' + bad + '개, 예: ' + JSON.stringify(first));
  });
  t('① 출력 칸만 막힌 상태에선 시험 상황 하나 이상이 틀린다', () => {
    for (const s of states) {
      const c = f.checks(s);
      if (c[0] && c[1] && c[2] && !c[3]) assert.ok(f.sim(s).some((x) => !x.ok), JSON.stringify(s));
    }
  });
  t('② 처음 상태는 통과 못 함 · 정답은 통과', () => {
    assert.strictEqual(f.run(f.fresh()).pass, false);
    f.solutions.forEach((sol, i) => assert.strictEqual(f.run(f.solve(i)).pass, true, sol.label));
  });
  const circ = f.solo('circuit'), code = f.solo('code');
  console.log('       회로만: ' + JSON.stringify(circ) + '\n       코드만: ' + JSON.stringify(code));
  if (f.practice) {
    t('② ★1 연습: 회로 손 혼자 통과 가능 · 코드만으론 못 함', () => { assert.ok(circ.passes); assert.ok(!code.passes); });
  } else {
    t('② 회로 손만 (모든 조합) → 통과 못 함', () => assert.strictEqual(circ.passes, false));
    t('② 코드 손만 (모든 조합) → 통과 못 함', () => assert.strictEqual(code.passes, false));
  }
  t('③ 처음 문제마다 fix() 가 자기 손 칸만 고치고, 고치면 그 문제가 사라진다', () => {
    const s0 = f.fresh();
    for (const it of f.issues(s0)) {
      const roles = it.side === 'either' ? ['circuit', 'code'] : [it.side];
      for (const role of roles) {
        const p = f.fix(it.id, role, s0);
        assert.ok(p, it.id + ' · ' + role + ' 고칠 값 없음');
        Object.keys(p).forEach((k) => assert.strictEqual(f.owners[k], role, it.id + ': ' + k + ' 는 ' + role + ' 칸이 아님'));
        const s1 = Object.assign({}, s0, p);
        assert.ok(!f.issues(s1).some((x) => x.id === it.id), it.id + ' 가 ' + role + ' 고침 뒤에도 남음');
      }
    }
  });
  t('③ 처음 문제를 모두 fix() 로 고치면 통과', () => {
    let s = f.fresh();
    for (let n = 0; n < 8; n++) {
      const it = f.issues(s)[0];
      if (!it) break;
      const role = it.side === 'either' ? 'circuit' : it.side;
      s = Object.assign({}, s, f.fix(it.id, role, s));
    }
    assert.strictEqual(f.run(s).pass, true, JSON.stringify(f.issues(s)));
  });
  t('④ 모든 문제 id 에 짝 말(hints) 두 단계가 있다', () => {
    const ids = new Set();
    states.forEach((s) => f.issues(s).forEach((i) => ids.add(i.id)));
    ids.forEach((i) => assert.ok(f.hints[i] && f.hints[i].length >= 2, i));
  });
  t('④ 처음 아이용 개념 카드 · 개념 표 연결 (수업 레벨 없이)', () => {
    assert.ok(f.card && f.card.title && f.card.lines.length >= 2);
    assert.ok(allConcepts(CONCEPTS).includes(f.conceptId), f.conceptId + ' 가 concepts.json 에 없음');
  });
  t('④ 기록 문장: 멈춘 칸 이름으로 시작, 통과는 "통과"', () => {
    const r = f.run(f.fresh());
    assert.ok(f.logLine(f.fresh(), 1, r).startsWith('1회차 — '));
    assert.ok(f.logLine(f.solve(0), 2, f.run(f.solve(0))).endsWith('통과'));
  });
  t('④ 이야기 선: 원인 문장에 비밀 낱말 없음', () => {
    ['일루아', '환원', '응축', '코덱스', '원류민', '이상 현상', '폭풍'].forEach((w) => assert.ok(!f.cause.includes(w), w));
  });
  // 기획/24 §4: 자리 분야 · 3단계 힌트. 다른 고장은 다른 작업에서 붙는 중이라, 붙어 있으면 모양을 본다
  if (f.fields || id === 'sign-dots') {
    t('④ 자리 분야: circuit · code 가 M·C·I·D 중 하나', () => {
      assert.ok(f.fields, 'fields 없음');
      ['circuit', 'code'].forEach((r) => assert.ok(FIELD_IDS.includes(f.fields[r]), r + ' = ' + f.fields[r]));
    });
  }
  if (f.hintSteps || id === 'sign-dots') {
    t('④ 3단계 힌트(hintSteps): 글 3개 (작은 → 중간 → 답에 가까운)', () => {
      const hs = f.hintSteps;
      assert.ok(Array.isArray(hs) && hs.length === 3 && hs.every((x) => typeof x === 'string' && x.length > 5), JSON.stringify(hs));
    });
  }
}

console.log('\n[수업과 분리 (기획/24)]');
t('키트 정의에 수업 레벨 없음', () => Object.keys(DL.KITS).forEach((k) => assert.ok(!('level' in DL.KITS[k]), k + '.level')));
t('새 고장(전광판 도트)에 level 키 없음 · (L숫자) 표시 없음', () => {
  const d = DATA.find((x) => x.id === 'sign-dots');
  assert.ok(!('level' in d));
  assert.ok(!/\(L\d\)/.test(JSON.stringify(d)));
});
t('kits.js · kitboard.js 가 수업 정보를 읽지 않음', () => {
  for (const file of ['kits.js', 'kitboard.js']) {
    const src = fs.readFileSync(path.join(REPO, '프로토타입/js', file), 'utf8');
    ['dlsLevel', 'CONCEPTS.levels', '배웠어요', 'f.level', "'L' + "].forEach((w) => assert.ok(!src.includes(w), file + ' 에 ' + w));
  }
});

console.log('\n[wheel-3-10 무드등 세부]');
const M = F['wheel-3-10'];
t('처음: 조건 > 90 · LED 거꾸로 → 코드에서 멈춤 (op-reversed)', () => { const r = M.run(M.fresh()); assert.strictEqual(r.stopCell, 'code'); assert.strictEqual(r.why, 'op-reversed'); });
t('< 로만 바꾸면 → 부품(LED)에서 멈춤', () => assert.strictEqual(M.run(set(M, { op: '<' })).stopCell, 'parts'));
t('< · LED 바로 · 기준 90 → 출력 "낮에도 켜져요"', () => {
  const s = set(M, { op: '<', ledFlip: false }); const r = M.run(s);
  assert.strictEqual(r.why, 'limit-high'); assert.ok(M.logLine(s, 3, r).includes('낮에도 켜져요'));
});
t('기준 20 → 출력 "해 질 녘엔 안 켜져요"', () => {
  const s = set(M, { op: '<', ledFlip: false, limit: 20 }); assert.ok(M.logLine(s, 3, M.run(s)).includes('해 질 녘엔 안 켜져요'));
});
t('센서가 LED 를 보면 밤에 깜빡임(flicker) · 부품에서 멈춤', () => {
  const s = Object.assign(M.solve(0), { sensorFace: 'led' });
  assert.strictEqual(M.run(s).why, 'sensor-face');
  assert.strictEqual(M.sim(s).find((x) => x.id === 'night').got, 'flicker');
});
t('측정: 센서 선이 꽂힌 A0 = 빛 10(밤), 안 꽂힌 A1 = 들쭉날쭉', () => {
  assert.strictEqual(M.measure(M.fresh(), 'pin:A0').v, 10);
  assert.strictEqual(M.measure(M.fresh(), 'pin:A1').v, null);
});
t('측정: 처음(조건 >)엔 밤에 D5 0V, 고치면 5V', () => {
  assert.strictEqual(M.measure(M.fresh(), 'pin:D5').v, 0);
  assert.strictEqual(M.measure(M.solve(0), 'pin:D5').v, 5);
});

console.log('\n[harmonia-1 초음파 세부]');
const H = F['harmonia-1'];
t('처음: 구간 20·10 → 코드에서 멈춤 (cut-order)', () => assert.strictEqual(H.run(H.fresh()).why, 'cut-order'));
t('Trig·Echo 바뀜 → 거리 0cm, 모든 손에서 도', () => {
  const s = set(H, { cutA: 10, cutB: 20, buzzFlip: false });
  assert.strictEqual(H.run(s).why, 'sonar-swap');
  assert.deepStrictEqual(H.sim(s).map((x) => x.got), ['도', '도', '도']);
});
t('구간 10·30 → 출력 "도·미·미 소리가 났어요"', () => {
  const s = set(H, { cutA: 10, cutB: 30, sonarSwap: false, buzzFlip: false });
  assert.ok(H.logLine(s, 4, H.run(s)).includes('도·미·미 소리가 났어요'));
});
t('통과하면 첫 소리 262Hz(도)', () => assert.strictEqual(H.run(H.solve(0)).freq, 262));

console.log('\n[coaster-2 적외선 세부]');
const I = F['coaster-2'];
t('처음: 센서가 하늘 → 부품에서 멈춤 · "열차가 와도 초록 그대로예요"', () => {
  const r = I.run(I.fresh()); assert.strictEqual(r.why, 'ir-aim'); assert.ok(I.logLine(I.fresh(), 1, r).includes('초록 그대로'));
});
t('감지되면 초록으로 바꾸면 코드에서 멈춤', () => assert.strictEqual(I.run(set(I, { irAim: 'rail', thenColor: 'green' })).why, 'then-green'));
t('정답: 열차 → 빨강, 빈 레일 → 초록', () => assert.deepStrictEqual(I.sim(I.solve(0)).map((x) => x.got), ['red', 'green']));

console.log('\n[sign-dots 전광판 도트 세부]');
const D = F['sign-dots'];
const picture = DATA.find((x) => x.id === 'sign-dots').picture;
t('자리 분야: 도트 자리 = 디지털(D) · 코드 자리 = 컴퓨팅(C) · 전광판 · ★2', () => {
  assert.deepStrictEqual(D.fields, { circuit: 'D', code: 'C' });
  assert.strictEqual(D.machine, 'sign'); assert.strictEqual(D.star, 2); assert.strictEqual(D.conceptId, 'pixel-dots');
});
t('그림은 좌우가 다르다 (뒤집힘이 눈에 보인다)', () => assert.notDeepStrictEqual(picture.map((r) => r.split('').reverse().join('')), picture));
t('처음: 반복 7줄 · 모듈 거꾸로 · 7번째 줄 거꾸로 → 코드에서 멈춤 "맨 아래 줄이 안 켜져요"', () => {
  const r = D.run(D.fresh());
  assert.strictEqual(r.pass, false); assert.strictEqual(r.why, 'loop-short');
  assert.ok(D.logLine(D.fresh(), 1, r).includes('맨 아래 줄이 안 켜져요'));
  assert.deepStrictEqual(D.issues(D.fresh()).map((i) => i.id), ['loop-short', 'panel-flipped', 'row-wrong']);
});
t('처음 전광판: 거꾸로 적힌 7번째 줄만 (모듈이 거꾸로라) 맞아 보이고, 나머지 줄은 좌우가 뒤집힘', () => {
  const g = D.sim(D.fresh())[0].grid;
  assert.strictEqual(g[6], picture[6]);
  assert.strictEqual(g[0], picture[0].split('').reverse().join(''));
  assert.strictEqual(g[7], '00000000');
});
t('정답: 전광판이 그림과 같다 (match)', () => {
  const r = D.run(D.solve(0)); assert.strictEqual(r.pass, true);
  assert.deepStrictEqual(D.sim(D.solve(0))[0].grid, picture);
});
t('반쪽 고침 ① 도트 자리만 (모듈 바로) → 코드에서 멈춤', () => assert.strictEqual(D.run(set(D, { panelFlip: false })).why, 'loop-short'));
t('반쪽 고침 ② 코드 자리만 (반복 8 · 7번째 줄 바로) → 부품에서 멈춤 · 글자 좌우 뒤집힘', () => {
  const s = set(D, { rows: 8, r6: picture[6] }); const r = D.run(s);
  assert.strictEqual(r.why, 'panel-flipped'); assert.ok(D.logLine(s, 2, r).includes('좌우로 뒤집혀'));
});
t('반쪽 고침 ③ 모듈 바로 + 반복 8 (줄은 그대로) → 출력에서 멈춤 · 7번째 줄만 다름', () => {
  const s = set(D, { panelFlip: false, rows: 8 }); const r = D.run(s);
  assert.strictEqual(r.stopCell, 'output'); assert.strictEqual(r.why, 'row-wrong'); assert.strictEqual(r.target, 'blk:r6');
  const g = D.sim(s)[0].grid;
  assert.deepStrictEqual(g.map((row, i) => row === picture[i]), [true, true, true, true, true, true, false, true]);
});
t('신호 선 핀이 다르면 → 연결에서 멈춤 · 전광판이 깜깜', () => {
  const s = Object.assign(D.solve(0), { dataPin: 'D7' }); const r = D.run(s);
  assert.strictEqual(r.why, 'data-pin'); assert.strictEqual(D.sim(s)[0].got, 'blank');
});
t('짝 말: 틀린 줄은 7번째, 답에 가까운 말에 ●○ 모양', () => {
  assert.ok(D.hints['row-wrong'][0].includes('7번째 줄'));
  assert.ok(D.hints['row-wrong'][1].includes('○●○○○●○○'));
  assert.ok(D.asks['row-wrong'].chip.includes('○●○○○●○○'));
});
t('측정: 내보내는 핀 D6 은 그림 신호, D7 은 0V · 모듈은 켜진 칸 수', () => {
  assert.strictEqual(D.measure(D.fresh(), 'pin:D6').wave, true);
  assert.strictEqual(D.measure(D.fresh(), 'pin:D7').v, 0);
  assert.strictEqual(D.measure(D.solve(0), 'part').v, picture.join('').split('').filter((x) => x === '1').length);
});

console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
