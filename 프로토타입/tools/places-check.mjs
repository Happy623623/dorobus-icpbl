// node tools/places-check.mjs — 섬 장소 이름이 회사 지도와 어긋나는 것 0인지 대조 (MILESTONE 완료 ④)
// 회사 지도: 자료/도로랜드-섬-지도-2026-10-19.md 의 "- **이름** (…)" 줄. 우리 표: js/places.js 의 DL.PLACES[].name
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const proto = path.join(here, '..');
const mapPath = path.join(proto, '..', '자료', '도로랜드-섬-지도-2026-10-19.md');

const map = readFileSync(mapPath, 'utf8');
const company = new Set();
for (const m of map.matchAll(/^- \*\*([^*]+)\*\*/gm)) company.add(m[1].trim());
// 지도의 '관람차'는 우리 표에서도 '관람차'. 괄호 설명은 지도 쪽엔 없다.

createRequire(import.meta.url)(path.join(proto, 'js', 'places.js'));
const ours = globalThis.DL.PLACES.map((p) => p.name);

const bad = ours.filter((n) => !company.has(n));
const dup = ours.filter((n, i) => ours.indexOf(n) !== i);
console.log(`우리 장소 ${ours.length}곳 · 회사 지도 ${company.size}곳 · 어긋남 ${bad.length} · 겹침 ${dup.length}`);
if (bad.length) console.log('  지도에 없는 이름:', bad.join(' · '));
if (dup.length) console.log('  겹친 이름:', dup.join(' · '));
process.exit(bad.length || dup.length ? 1 : 0);
