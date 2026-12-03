#!/usr/bin/env node
/* tools/judge.mjs — 고장 판정 도구. 판정 엔진(tools/judge/faults.js · kits.js — 12/4 E단계에 앱 js/ 에서 옮김, 앱은 더 안 씀)을 불러 고장 JSON 을 검사한다.
 * 판정은 한 벌뿐이다: 고장공방(파이썬)은 이 도구를 부른다 — 규칙을 파이썬에 다시 베끼지 않는다.
 *
 *   node 프로토타입/tools/judge.mjs 고장.json [...]     (또는 표준 입력으로 JSON 하나 · 배열)
 *   node 프로토타입/tools/judge.mjs --describe          키트 정의(누가 무엇을 만지나 · 처음 값 · 시험 상황 · 문제 id)
 *
 * 내놓는 것 (고장마다): { id, kit, ok, checks: { answer, two_people, consistency }, issues, firstLog }
 *   answer      처음 상태는 통과 못 함 + 정답(solutions)은 모두 통과
 *   two_people  회로 손만 · 코드 손만 바꾼 모든 조합이 통과 못 함 (★1 연습은 회로 손 혼자 통과해야 함)
 *   consistency 키트 고장: 모든 상태에서 4칸 판정 ⇔ 시험 상황이 모두 기대대로 (값만 보는 판정이 실제 동작과 같은가)
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConcepts } from './pack-faults.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

function engine(defs) {
  globalThis.DL = { FAULT_DATA: defs, CONCEPTS: loadConcepts() };
  for (const f of ['faults.js', 'kits.js']) {
    const p = join(ROOT, 'tools', 'judge', f);
    delete require.cache[p];
    require(p);
  }
  return globalThis.DL;
}

function allStates(f, cap = 20000) {
  const keys = Object.keys(f.options);
  const out = [];
  (function walk(i, s) {
    if (out.length >= cap) return;
    if (i === keys.length) { out.push({ ...s }); return; }
    for (const v of f.options[keys[i]]) { s[keys[i]] = v; walk(i + 1, s); }
  })(0, f.fresh());
  return out;
}

// 정답이 안 적힌 초안: 처음 상태에서 가장 적게 바꿔 통과하는 상태를 찾아 정답으로 단다 (생성기는 정답 규칙을 몰라도 된다)
function autoSolve(defs) {
  const DL = engine(defs.map((d) => ({ ...JSON.parse(JSON.stringify(d)), solutions: [{ id: 'tmp', label: '', set: {} }] })));
  return defs.map((d) => {
    if (d.solutions && d.solutions.length) return d;
    const f = DL.FAULTS[d.id];
    if (!f) return d;
    const s0 = f.fresh();
    let best = null, bestN = Infinity;
    for (const s of allStates(f)) {
      if (!f.run(s).pass) continue;
      const diff = Object.keys(f.options).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(s0[k]));
      if (diff.length < bestN) { bestN = diff.length; best = Object.fromEntries(diff.map((k) => [k, s[k]])); }
    }
    return best ? { ...d, solutions: [{ id: 'auto', label: '바꾸는 칸 ' + bestN + '개 (판정 도구가 찾음)', set: best }] } : d;
  });
}

export function judge(defs) {
  defs = autoSolve(defs);
  const DL = engine(defs.map((d) => JSON.parse(JSON.stringify(d))));
  return defs.map((d) => {
    const f = DL.FAULTS[d.id];
    if (!f) return { id: d.id, ok: false, error: '엔진이 만들지 못함 (kit · 칸 이름 확인)' };
    const first = f.run(f.fresh());
    const sols = (f.solutions || []).map((s, i) => ({ id: s.id, pass: f.run(f.solve(i)).pass }));
    const answer = { ok: !first.pass && sols.length > 0 && sols.every((s) => s.pass), initialFails: !first.pass, solutions: sols };
    const circuit = f.solo('circuit'), code = f.solo('code');
    const two = f.practice
      ? { ok: circuit.passes && !code.passes, practice: true, circuit, code }
      : { ok: !circuit.passes && !code.passes, practice: false, circuit, code };
    let consistency = { ok: true, skipped: true };
    if (f.kit && f.kit !== 'arduino') {
      const states = allStates(f);
      let bad = 0, example = null;
      for (const s of states) {
        const cells = f.checks(s).every(Boolean), scen = f.sim(s).every((x) => x.ok);
        if (cells !== scen) { bad += 1; if (!example) example = s; }
      }
      consistency = { ok: bad === 0, states: states.length, mismatches: bad, example };
    }
    return {
      id: f.id, kit: f.kit || 'arduino', star: f.star, solutions: d.solutions || [],
      ok: answer.ok && two.ok && consistency.ok,
      checks: { answer, two_people: two, consistency },
      issues: f.issues(f.fresh()),
      firstLog: f.logLine(f.fresh(), 1, first)
    };
  });
}

export function describe() {
  const DL = engine([]);
  const out = {};
  for (const [k, kit] of Object.entries(DL.KITS)) {
    out[k] = { name: kit.name, level: kit.level, part: kit.part, owners: kit.owners, base: kit.base,
      scenarios: kit.scenarios, hints: kit.hints, problemIds: Object.keys(kit.hints) };
  }
  return out;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (process.argv.includes('--describe')) {
    process.stdout.write(JSON.stringify(describe(), null, 1) + '\n');
  } else {
    const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
    let defs = [];
    if (files.length) defs = files.flatMap((p) => { const d = JSON.parse(readFileSync(p, 'utf8')); return Array.isArray(d) ? d : [d]; });
    else { const d = JSON.parse(readFileSync(0, 'utf8')); defs = Array.isArray(d) ? d : [d]; }
    const res = judge(defs);
    process.stdout.write(JSON.stringify(res) + '\n');
    process.exit(res.every((r) => r.ok) ? 0 : 1);
  }
}
