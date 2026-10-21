// node tools/faults-build.mjs — data/faults/*.json(고장 하나에 파일 하나) → js/faults.data.js (DL.FAULT_DATA)
// file://에선 fetch가 안 되니 JSON을 스크립트로 감싼다. 둘 다 커밋한다(SPEC 13-1). 의존성 없음.
// 순서: 옛 고장(legacy) 먼저 → 기계 순(관람차·롤러코스터·하모니아·사파리·고목·스테이지) → id
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, '..', 'data', 'faults');
const OUT = join(HERE, '..', 'js', 'faults.data.js');
const MACHINE_ORDER = ['wheel', 'coaster', 'harmonia', 'safari', 'tree', 'stage'];
const LEGACY_ORDER = ['wheel-3-10', 'coaster-2', 'harmonia-1'];

const faults = readdirSync(DIR).filter((n) => n.endsWith('.json')).sort().map((n) => {
  const j = JSON.parse(readFileSync(join(DIR, n), 'utf8'));
  if (j.id + '.json' !== n) throw new Error(n + ': 파일 이름과 id가 달라요 (' + j.id + ')');
  return j;
});

function rank(f) {
  const li = LEGACY_ORDER.indexOf(f.id);
  const mi = MACHINE_ORDER.indexOf(f.machine);
  return [f.legacy ? 0 : 1, li < 0 ? 99 : li, mi < 0 ? 99 : mi];
}
faults.sort((a, b) => {
  const ra = rank(a), rb = rank(b);
  for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
});

const body = JSON.stringify({ faults }, null, 2);
const text = '/* faults.data.js — 생성물. 고치지 말고 data/faults/*.json을 고친 뒤 `node tools/faults-build.mjs` (SPEC 13-1) */\n'
  + '(function () {\n'
  + '  var root = typeof window !== \'undefined\' ? window : globalThis;\n'
  + '  root.DL = root.DL || {};\n'
  + '  root.DL.FAULT_DATA = ' + body.replace(/\n/g, '\n  ') + ';\n'
  + '})();\n';
writeFileSync(OUT, text);
console.log('faults.data.js: 고장 ' + faults.length + '개 — ' + faults.map((f) => f.id).join(', '));
