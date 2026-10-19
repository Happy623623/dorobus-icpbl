// node 프로토타입/tests/kits.test.js — 커리큘럼 키트 고장(조도센서 · 초음파 · 적외선) 판정 시험
// ① 4칸 판정과 시험 상황 흉내(sim)가 모든 상태에서 같은 답을 내는가 (값만 보는 판정이 실제 동작과 어긋나지 않게)
// ② 회로 손 · 코드 손 한쪽만으론 못 푸는가 (★1 연습은 회로 손 혼자 풀림)
// ③ fix() 가 그 손의 칸만 고치고, 고치면 그 문제가 사라지는가
// ④ 측정기 · 기록 문장 · 커리큘럼 레벨 연결
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
require(path.join(REPO, '프로토타입/js/faults-data.js'));
require(path.join(REPO, '프로토타입/js/faults.js'));
require(path.join(REPO, '프로토타입/js/kits.js'));
const F = globalThis.DL.FAULTS;
const CONCEPTS = globalThis.DL.CONCEPTS;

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
t('키트 고장 3개 (조도 · 적외선 · 초음파)', () => assert.deepStrictEqual(KIT_IDS.map((id) => F[id].kit).sort(), ['ir', 'mood', 'sonar']));

for (const id of KIT_IDS) {
  const f = F[id];
  const states = allStates(f);
  console.log('\n[' + id + '] ' + f.kitName + ' · L' + f.level + ' ' + f.concept + ' · ★' + f.star + ' · 상태 ' + states.length + '개');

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
  t('④ 모든 문제 id 에 힌트 두 단계가 있다', () => {
    const ids = new Set();
    states.forEach((s) => f.issues(s).forEach((i) => ids.add(i.id)));
    ids.forEach((i) => assert.ok(f.hints[i] && f.hints[i].length >= 2, i));
  });
  t('④ 처음 아이용 개념 카드 · 커리큘럼 레벨 · 개념 표 연결', () => {
    assert.ok(f.card && f.card.title && f.card.lines.length >= 2);
    const lv = CONCEPTS.levels.find((l) => l.level === f.level);
    assert.ok(lv, 'L' + f.level + ' 없음');
    assert.ok(lv.concepts.some((c) => c.id === f.conceptId), f.conceptId + ' 가 L' + f.level + ' 핵심 배움에 없음');
  });
  t('④ 기록 문장: 멈춘 칸 이름으로 시작, 통과는 "통과"', () => {
    const r = f.run(f.fresh());
    assert.ok(f.logLine(f.fresh(), 1, r).startsWith('1회차 — '));
    assert.ok(f.logLine(f.solve(0), 2, f.run(f.solve(0))).endsWith('통과'));
  });
  t('④ 이야기 선: 원인 문장에 비밀 낱말 없음', () => {
    ['일루아', '환원', '응축', '코덱스', '원류민', '이상 현상', '폭풍'].forEach((w) => assert.ok(!f.cause.includes(w), w));
  });
}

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

console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
