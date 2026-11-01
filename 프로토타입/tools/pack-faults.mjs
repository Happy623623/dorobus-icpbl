#!/usr/bin/env node
/* tools/pack-faults.mjs — 고장 JSON 을 화면이 읽는 한 파일로 묶는다. 의존성 없음.
 *
 *   node 프로토타입/tools/pack-faults.mjs          묶기 (js/faults-data.js 를 다시 씀)
 *   node 프로토타입/tools/pack-faults.mjs --check  묶은 파일이 JSON 과 같은지만 본다 (다르면 1로 끝남)
 *
 * 왜: 화면은 file:// 로 열려서 JSON 을 fetch 할 수 없다. 서버(server/)와 고장공방은 faults/*.json 을 그대로 읽고,
 *     화면만 이 묶음(DL.FAULT_DATA · DL.CONCEPTS)을 읽는다. 새 고장 = faults/ 에 JSON 1개 + 이 명령 1번.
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
  ir: ['irAim', 'irPin', 'readPin', 'thenColor']
};
const MACHINES = ['wheel', 'coaster', 'harmonia'];
export const NOT_FAULTS = ['concepts.json', 'places.json'];

export function loadFaults(dir = DIR) {
  // 고장이 아닌 표: concepts.json(커리큘럼 개념) · places.json(장소 카드)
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

// 모양 검사 — 화면·서버가 기대는 칸이 다 있나. 판정이 맞는지는 tests/ 가 본다.
export function validate(list, concepts) {
  const errs = [];
  const ids = new Set();
  const known = new Set();
  concepts.levels.forEach((l) => l.concepts.forEach((c) => known.add(c.id)));
  (concepts.extra || []).forEach((c) => known.add(c.id));
  for (const d of list) {
    const at = d._file + ': ';
    for (const k of ['id', 'kit', 'machine', 'title', 'star', 'cause', 'initial', 'options', 'solutions']) {
      if (d[k] == null) errs.push(at + k + ' 없음');
    }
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

function render(list, concepts, island) {
  const clean = list.map(({ _file, ...d }) => d);
  return '/* 자동 생성 — tools/pack-faults.mjs 가 faults/*.json 에서 만든다. 손으로 고치지 않는다.\n' +
    '   고장 ' + clean.length + '개 · 개념 표 레벨 ' + concepts.levels.length + '개 */\n' +
    '(function () {\n' +
    "  var root = typeof window !== 'undefined' ? window : globalThis;\n" +
    '  var DL = root.DL = root.DL || {};\n' +
    '  DL.FAULT_DATA = ' + JSON.stringify(clean, null, 1).replace(/\n/g, '\n  ') + ';\n' +
    '  DL.CONCEPTS = ' + JSON.stringify(concepts, null, 1).replace(/\n/g, '\n  ') + ';\n' +
    '  DL.ISLAND = ' + JSON.stringify(island, null, 1).replace(/\n/g, '\n  ') + ';\n' +
    '})();\n';
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const list = loadFaults();
  const concepts = loadConcepts();
  const errs = validate(list, concepts);
  if (errs.length) {
    console.error('고장 JSON 검사 실패:\n  ' + errs.join('\n  '));
    process.exit(1);
  }
  const island = JSON.parse(readFileSync(join(DIR, 'places.json'), 'utf8'));
  const text = render(list, concepts, island);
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
