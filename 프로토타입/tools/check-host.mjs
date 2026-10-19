#!/usr/bin/env node
/* tools/check-host.mjs — 섬 접속점 지키기 (기획/21 합치기 준비 2번)
 *   ① 3D 섬 밖의 코드(main · sim · ui · net · pages · repair · kitboard)가 3D 섬에 부탁하는 일이 모두 DL.Island.HOST 안에 있다
 *   ② 지금 3D 섬(world.js 의 DL.World)이 HOST 를 모두 들어준다
 * 회사 섬을 그리는 쪽을 새로 만들 때도 ② 만 맞추면 된다. 목록 밖의 부탁이 생기면 여기서 잡힌다. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
globalThis.DL = {};
require(join(ROOT, 'js/island.js'));
const HOST = new Set(globalThis.DL.Island.HOST);

const used = new Map();   // 이름 → [파일...]
const note = (name, file) => { if (!used.has(name)) used.set(name, new Set()); used.get(name).add(file); };
for (const f of ['main.js', 'sim.js', 'ui.js', 'net.js', 'pages.js', 'repair.js', 'kitboard.js']) {
  const src = readFileSync(join(ROOT, 'js', f), 'utf8');
  const fn = f === 'main.js' ? 'wcall' : f === 'sim.js' ? 'call' : null;                          // main.wcall · sim.call (net.js 의 call 은 서버 부탁이라 뺀다)
  if (fn) for (const m of src.matchAll(new RegExp('\\b' + fn + "\\('([a-zA-Z.]+)'", 'g'))) note(m[1], f);
  for (const m of src.matchAll(/DL\.World\.([a-zA-Z]+)(?:\.([a-zA-Z]+))?/g)) note(m[2] && ['player', 'bots'].includes(m[1]) ? m[1] + '.' + m[2] : m[1], f);
  for (const m of src.matchAll(/\bW\.(bots|player)\.([a-zA-Z]+)/g)) note(m[1] + '.' + m[2], f);      // ui.world() → W
  for (const m of src.matchAll(/\bw\.(lightBulb|lightSignal|harmoniaNote|sync|show|focus)\(/g)) note(m[1], f);   // net.js
}
const problems = [];
for (const [name, files] of used) if (!HOST.has(name)) problems.push('접속점 밖의 부탁: ' + name + ' (' + [...files].join(', ') + ')');

// ② world.js 의 DL.World 가 들어주는 것
const w = readFileSync(join(ROOT, 'js/world.js'), 'utf8');
const exp = w.slice(w.lastIndexOf('  DL.World = {'));   // 위쪽의 대역(바빌론이 없을 때)이 아니라 마지막 진짜 정의
const have = new Set();
for (const m of exp.matchAll(/^    ([a-zA-Z]+)\s*[:,(]/gm)) have.add(m[1]);
for (const grp of ['player', 'bots']) {
  const i = exp.indexOf('    ' + grp + ': {');
  if (i < 0) continue;
  const body = exp.slice(i, exp.indexOf('\n    }', i));
  for (const m of body.matchAll(/^      ([a-zA-Z]+)\s*[:(]/gm)) have.add(grp + '.' + m[1]);
}
for (const h of HOST) if (!have.has(h)) problems.push('지금 3D 섬이 안 들어주는 접속점: ' + h);

console.log('섬 접속점 ' + HOST.size + '가지 · 3D 섬 밖에서 쓰는 것 ' + used.size + '가지 · 어긋남 ' + problems.length + '개');
problems.forEach((p) => console.log('  - ' + p));
process.exit(problems.length ? 1 : 0);
