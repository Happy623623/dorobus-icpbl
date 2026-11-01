#!/usr/bin/env node
/* tools/check-no-curriculum.mjs — 게임이 수업 정보를 읽지 않는가 (기획/24 2절: 커리큘럼이 바뀌어도 고칠 파일 0개)
 *
 *   node 프로토타입/tools/check-no-curriculum.mjs            저장소 검사
 *   node 프로토타입/tools/check-no-curriculum.mjs --root DIR  다른 사본 검사 (시험용)
 *
 * 보는 곳: 고장 JSON · 화면 묶음(faults-data.js) · 서버 · DB 스키마 · 접속 층(net.js) · 고장공방(파이썬 · 예시)
 * 걸리는 것: 수업 레벨 · '배웠어요' · 수업 요일 · 레벨 섞기 같은 표시, 고장 JSON 맨 위의 "level", 개념 표의 levels.
 * 걸리면 파일:줄 을 찍고 1 로 끝난다. 의존성 없음. */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const at = process.argv.indexOf('--root');
const ROOT = at > 0 ? resolve(process.argv[at + 1]) : resolve(HERE, '..', '..');

// 글자 표시 — 낱말 하나하나가 수업(커리큘럼) 쪽 정보를 가리킨다
export const MARKERS = [
  /dlsLevel/, /dls_level/, /learned/, /class_weekday/, /knows_concept/, /mixed_levels/,
  /\(L[1-8]\)/, /레벨 섞기/, /배웠어요/, /커리큘럼/, /수업/, /회차/
];

function walk(dir, ok) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__pycache__' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, ok));
    else if (ok(name)) out.push(p);
  }
  return out;
}
const files = (dir, ok) => (existsSync(dir) ? readdirSync(dir).filter(ok).map((n) => join(dir, n)) : []);

export function targets(root = ROOT) {
  const P = join(root, '프로토타입');
  const F = join(P, 'faults');
  return {
    faultJson: files(F, (n) => n.endsWith('.json') && !['concepts.json', 'places.json', 'rules.json'].includes(n)),
    concepts: [join(F, 'concepts.json')].filter(existsSync),
    text: [
      ...files(F, (n) => n.endsWith('.json')),
      join(P, 'js', 'faults-data.js'),
      join(P, 'js', 'net.js'),
      ...files(join(root, 'server'), (n) => n.endsWith('.mjs')),
      join(root, 'db', 'schema.sql'),
      ...walk(join(root, '고장공방'), (n) => n.endsWith('.py')),
      ...walk(join(root, '고장공방', 'examples'), (n) => n.endsWith('.json'))
    ].filter(existsSync),
    bundle: join(P, 'js', 'faults-data.js'),
    forgeExamples: walk(join(root, '고장공방', 'examples'), (n) => n.endsWith('.json'))
  };
}

// 맨 위 "level" 키가 있는 줄 (없으면 1)
function lineOfKey(text, key) {
  const lines = text.split(/\r?\n/);
  const i = lines.findIndex((l) => new RegExp('^\\s{0,2}"' + key + '"\\s*:').test(l));
  return i >= 0 ? i + 1 : 1;
}

export function scan(root = ROOT) {
  const T = targets(root);
  const hits = [];
  const rel = (p) => relative(root, p).replace(/\\/g, '/');
  for (const p of T.text) {
    readFileSync(p, 'utf8').split(/\r?\n/).forEach((line, i) => {
      for (const re of MARKERS) if (re.test(line)) hits.push(rel(p) + ':' + (i + 1) + '  ' + re.source + '  │ ' + line.trim().slice(0, 90));
    });
  }
  // 고장 JSON: 맨 위 level 키 (판의 digitalWrite 값 initial.level 은 수업 정보가 아니므로 맨 위만 본다)
  for (const p of T.faultJson) {
    const text = readFileSync(p, 'utf8');
    const d = JSON.parse(text);
    if ('level' in d) hits.push(rel(p) + ':' + lineOfKey(text, 'level') + '  "level" 키 (수업 레벨)');
  }
  for (const p of T.forgeExamples) {
    const text = readFileSync(p, 'utf8');
    const d = JSON.parse(text);
    const list = Array.isArray(d.faults) ? d.faults : [d];
    list.forEach((f) => { if (f && typeof f === 'object' && 'level' in f) hits.push(rel(p) + ':' + lineOfKey(text, 'level') + '  "level" 키 (수업 레벨)'); });
  }
  for (const p of T.concepts) {
    const text = readFileSync(p, 'utf8');
    if ('levels' in JSON.parse(text)) hits.push(rel(p) + ':' + lineOfKey(text, 'levels') + '  개념 표에 수업 레벨 묶음(levels)');
  }
  // 화면 묶음: 실제로 돌려서 고장마다 맨 위 level · 개념 표 levels 를 본다
  if (existsSync(T.bundle)) {
    const box = { window: undefined, globalThis: {} };
    box.globalThis = box;
    try {
      vm.runInNewContext(readFileSync(T.bundle, 'utf8'), box);
      const DL = box.DL || {};
      (DL.FAULT_DATA || []).forEach((f) => { if ('level' in f) hits.push(rel(T.bundle) + '  고장 ' + f.id + ' 에 level'); });
      if (DL.CONCEPTS && 'levels' in DL.CONCEPTS) hits.push(rel(T.bundle) + '  DL.CONCEPTS.levels');
    } catch (e) {
      hits.push(rel(T.bundle) + '  묶음을 읽지 못함: ' + e.message);
    }
  }
  return { hits, count: T.text.length };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { hits, count } = scan();
  if (hits.length) {
    console.error('수업 정보가 남아 있습니다 (' + hits.length + '곳):\n  ' + hits.join('\n  '));
    process.exit(1);
  }
  console.log('수업 정보 0 · 파일 ' + count + '개 확인');
}
