#!/usr/bin/env node
/* tools/pack-faults.mjs — 고장 JSON 을 화면이 읽는 한 파일로 묶는다. 의존성 없음.
 *
 *   node 프로토타입/tools/pack-faults.mjs          묶기 (js/faults-data.js 를 다시 씀)
 *   node 프로토타입/tools/pack-faults.mjs --check  묶은 파일이 JSON 과 같은지만 본다 (다르면 1로 끝남)
 *
 * 왜: 화면은 file:// 로 열려서 JSON 을 fetch 할 수 없다. 서버(server/)와 고장공방은 faults/*.json 을 그대로 읽고,
 *     화면만 이 묶음(DL.FAULT_DATA · DL.CONCEPTS · DL.ISLAND · DL.RULES)을 읽는다. 새 고장 = faults/ 에 JSON 1개 + 이 명령 1번.
 *     규칙 숫자(등급 S·A·B · 분야 4칸 · 별→레벨 · 도우미)는 faults/rules.json 한 곳 — 서버도 같은 파일을 읽는다 (기획/24 3절).
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'faults');
const OUT = join(ROOT, 'js', 'faults-data.js');

const KIT_KEYS = {
  arduino: ['wirePin', 'gndWire', 'partFlip', 'resistor', 'modePin', 'mode', 'cmd', 'writePin', 'level', 'freq'],
  mood: ['sensePin', 'ledPin', 'ledFlip', 'sensorFace', 'readPin', 'op', 'limit', 'outPin'],
  sonar: ['sonarSwap', 'buzzPin', 'buzzFlip', 'cutA', 'cutB', 'outPin'],
  ir: ['irAim', 'irPin', 'readPin', 'thenColor'],
  dots: ['panelFlip', 'dataPin', 'outPin', 'rows', 'r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7']
};
const MACHINES = ['wheel', 'coaster', 'harmonia', 'sign'];
export const NOT_FAULTS = ['concepts.json', 'places.json', 'rules.json'];
const ROLES = ['circuit', 'code'];

export function loadFaults(dir = DIR) {
  // 고장이 아닌 표: concepts.json(분야별 개념) · places.json(장소 카드) · rules.json(규칙 숫자)
  const files = readdirSync(dir).filter((f) => f.endsWith('.json') && !NOT_FAULTS.includes(f)).sort();
  const list = files.map((f) => {
    const d = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    d._file = f;
    return d;
  });
  list.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.id.localeCompare(b.id));
  return list;
}

export function loadConcepts(dir = DIR) {
  return JSON.parse(readFileSync(join(dir, 'concepts.json'), 'utf8'));
}

export function loadRules(dir = DIR) {
  return JSON.parse(readFileSync(join(dir, 'rules.json'), 'utf8'));
}

// 규칙 숫자 검사 — 서버와 화면이 같은 숫자를 믿고 쓰므로 모양이 어긋나면 묶지 않는다
export function validateRules(r) {
  const errs = [];
  const at = 'rules.json: ';
  const ids = (r.fields || []).map((f) => f.id);
  if (ids.join(',') !== 'M,C,I,D') errs.push(at + 'fields 는 M · C · I · D 네 칸');
  (r.fields || []).forEach((f) => { if (!f.name || !/^#[0-9A-Fa-f]{6}$/.test(f.color || '')) errs.push(at + 'fields.' + f.id + ' 이름 · 색'); });
  const g = r.grades || {};
  if (Object.keys(g).join(',') !== 'S,A,B') errs.push(at + 'grades 는 S · A · B 차례');
  for (const k of ['S', 'A', 'B']) {
    const x = g[k] || {};
    for (const n of ['maxHint', 'xp', 'shards', 'rank']) if (!Number.isInteger(x[n]) || x[n] < 0) errs.push(at + 'grades.' + k + '.' + n + ' 은 0 이상 정수');
  }
  if (g.S && g.A && g.B && !(g.S.maxHint < g.A.maxHint && g.A.maxHint < g.B.maxHint)) errs.push(at + 'maxHint 는 S < A < B');
  if (g.S && g.A && g.B && !(g.S.rank > g.A.rank && g.A.rank > g.B.rank)) errs.push(at + 'rank 는 S > A > B');
  for (const n of ['xpPerLevel', 'helperLevel', 'cellsPerPlay', 'playsCap', 'showCost']) if (!Number.isInteger(r[n]) || r[n] <= 0) errs.push(at + n + ' 은 1 이상 정수');
  const sl = r.starLevel || {};
  for (const s of ['1', '2', '3']) if (!Number.isInteger(sl[s]) || sl[s] < 1) errs.push(at + 'starLevel.' + s + ' 없음');
  if (sl['1'] !== 1) errs.push(at + '★1 은 늘 누구나 (starLevel.1 = 1)');
  return errs;
}

// 모양 검사 — 화면·서버가 기대는 칸이 다 있나. 판정이 맞는지는 tests/ 가 본다.
export function validate(list, concepts, rules = loadRules()) {
  const errs = [];
  const ids = new Set();
  const known = new Set();
  const fieldIds = (rules.fields || []).map((f) => f.id);
  if (!concepts.fields || concepts.levels) errs.push('concepts.json: 분야 묶음(fields)만 둔다 (levels 없음)');
  Object.entries(concepts.fields || {}).forEach(([fid, cs]) => {
    if (!fieldIds.includes(fid)) errs.push('concepts.json: 모르는 분야 ' + fid);
    cs.forEach((c) => { if (known.has(c.id)) errs.push('concepts.json: 개념 id 겹침 ' + c.id); known.add(c.id); });
  });
  for (const d of list) {
    const at = d._file + ': ';
    for (const k of ['id', 'kit', 'machine', 'title', 'star', 'cause', 'initial', 'options', 'solutions', 'fields', 'hintSteps']) {
      if (d[k] == null) errs.push(at + k + ' 없음');
    }
    // 수업 레벨은 게임이 읽지 않는다 (기획/24 2절)
    if ('level' in d) errs.push(at + 'level 은 쓰지 않는다 (수업과 분리)');
    if (d.card && /\(L\d\)/.test(d.card.kitName || '')) errs.push(at + 'card.kitName 에 레벨 표시');
    if (d.fields) {
      if (Object.keys(d.fields).sort().join(',') !== 'circuit,code') errs.push(at + 'fields 는 circuit · code 두 자리');
      ROLES.forEach((r) => { if (!fieldIds.includes(d.fields[r])) errs.push(at + 'fields.' + r + ' 는 ' + fieldIds.join('·') + ' 중 하나'); });
    }
    if (d.hintSteps && !(Array.isArray(d.hintSteps) && d.hintSteps.length === 3 && d.hintSteps.every((h) => typeof h === 'string' && h.trim() && h.length <= 120))) {
      errs.push(at + 'hintSteps 는 글 3개 (120자 이하)');
    }
    // hints 는 엔진이 문제 id 별 힌트(객체)로 쓰는 이름 — 3단계 힌트 목록은 hintSteps 에
    if (Array.isArray(d.hints)) errs.push(at + '3단계 힌트는 hints 가 아니라 hintSteps');
    if (d.star && !(rules.starLevel || {})[d.star]) errs.push(at + 'rules.starLevel 에 ★' + d.star + ' 없음');
    if (ids.has(d.id)) errs.push(at + 'id 겹침 ' + d.id);
    ids.add(d.id);
    if (d._file !== d.id + '.json') errs.push(at + '파일 이름은 id.json 이어야 함');
    const keys = KIT_KEYS[d.kit];
    if (!keys) { errs.push(at + '모르는 kit ' + d.kit); continue; }
    if (!MACHINES.includes(d.machine)) errs.push(at + '모르는 machine ' + d.machine);
    if (![1, 2, 3].includes(d.star)) errs.push(at + 'star 는 1~3');
    if (d.conceptId && !known.has(d.conceptId)) errs.push(at + 'concepts.json 에 없는 conceptId ' + d.conceptId);
    if (d.kit !== 'arduino' && !d.card) errs.push(at + '처음 아이용 개념 카드(card) 없음');
    for (const k of Object.keys(d.options || {})) {
      if (!keys.includes(k)) errs.push(at + 'options 에 모르는 칸 ' + k);
      if (d.initial && k in d.initial && !d.options[k].some((v) => v === d.initial[k])) errs.push(at + 'initial.' + k + ' 가 options 밖');
    }
    for (const k of Object.keys(d.initial || {})) if (!keys.includes(k)) errs.push(at + 'initial 에 모르는 칸 ' + k);
    (d.solutions || []).forEach((s, i) => Object.keys(s.set || {}).forEach((k) => {
      if (!keys.includes(k)) errs.push(at + 'solutions[' + i + '] 에 모르는 칸 ' + k);
    }));
  }
  return errs;
}

function render(list, concepts, island, rules) {
  const clean = list.map(({ _file, ...d }) => d);
  return '/* 자동 생성 — tools/pack-faults.mjs 가 faults/*.json 에서 만든다. 손으로 고치지 않는다.\n' +
    '   고장 ' + clean.length + '개 · 개념 분야 ' + Object.keys(concepts.fields).length + '칸 · 규칙 rules.json */\n' +
    '(function () {\n' +
    "  var root = typeof window !== 'undefined' ? window : globalThis;\n" +
    '  var DL = root.DL = root.DL || {};\n' +
    '  DL.FAULT_DATA = ' + JSON.stringify(clean, null, 1).replace(/\n/g, '\n  ') + ';\n' +
    '  DL.CONCEPTS = ' + JSON.stringify(concepts, null, 1).replace(/\n/g, '\n  ') + ';\n' +
    '  DL.ISLAND = ' + JSON.stringify(island, null, 1).replace(/\n/g, '\n  ') + ';\n' +
    '  DL.RULES = ' + JSON.stringify(rules, null, 1).replace(/\n/g, '\n  ') + ';\n' +
    '})();\n';
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const list = loadFaults();
  const concepts = loadConcepts();
  const rules = loadRules();
  const errs = validateRules(rules).concat(validate(list, concepts, rules));
  if (errs.length) {
    console.error('고장 JSON 검사 실패:\n  ' + errs.join('\n  '));
    process.exit(1);
  }
  const island = JSON.parse(readFileSync(join(DIR, 'places.json'), 'utf8'));
  const text = render(list, concepts, island, rules);
  if (process.argv.includes('--check')) {
    let cur = '';
    try { cur = readFileSync(OUT, 'utf8'); } catch (e) { /* 없음 */ }
    if (cur.replace(/\r\n/g, '\n') !== text) {  // 윈도 autocrlf 로 받은 사본도 같게 본다
    console.error('js/faults-data.js 가 faults/*.json 과 다릅니다. node 프로토타입/tools/pack-faults.mjs 를 돌리세요.'); process.exit(1); }
    console.log('faults-data.js 최신 · 고장 ' + list.length + '개');
  } else {
    writeFileSync(OUT, text);
    console.log('묶음 → js/faults-data.js · 고장 ' + list.length + '개: ' + list.map((d) => d.id).join(', '));
  }
}
