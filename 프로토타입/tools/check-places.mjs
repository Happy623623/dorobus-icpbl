#!/usr/bin/env node
/* tools/check-places.mjs — 시안의 장소 이름이 회사 섬 지도와 어긋나지 않는지 (기획/20 4단계 · 닻 완료 조건 ④)
 *   node 프로토타입/tools/check-places.mjs   → 어긋남 0 이면 0 으로 끝남
 * ① faults/places.json(장소 카드)의 이름이 모두 회사 지도에 있다
 * ② 화면 글(js)에 회사 지도에 없는 장소 이름(…광장 · …언덕 · …정문 · …항구 · …동굴 · …등대)이 없다 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAP = resolve(ROOT, '..', '자료', '도로랜드-섬-지도-2026-10-19.md');
const company = [...readFileSync(MAP, 'utf8').matchAll(/^- \*\*(.+?)\*\* \(/gm)].map((m) => m[1]);
const cards = JSON.parse(readFileSync(join(ROOT, 'faults', 'places.json'), 'utf8')).places;
const problems = [];
for (const c of cards) if (!company.includes(c.name)) problems.push('장소 카드 "' + c.name + '" 가 회사 지도에 없음');
const ok = new Set(company.flatMap((n) => [n, ...n.split(/\s+/)]));
const PLACE = /([가-힣]{1,8}\s?(?:광장|언덕|정문|항구|동굴|등대|호수|폭포|해변|마을|타워|하우스))/g;
for (const f of readdirSync(join(ROOT, 'js')).filter((x) => x.endsWith('.js') && x !== 'faults-data.js')) {
  const src = readFileSync(join(ROOT, 'js', f), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  for (const m of src.matchAll(PLACE)) {
    const w = m[1].trim();
    if (ok.has(w) || [...ok].some((n) => n.length > 1 && (w.endsWith(n) || n.endsWith(w)))) continue;
    if (/^(가장 높은 |높은 )?언덕$|^중앙 광장$|^광장 입구$/.test(w)) continue;   // 지도 설명 낱말(가장 높은 언덕 · 중앙 광장)
    problems.push(f + ': "' + w + '" 는 회사 지도에 없는 장소 이름');
  }
}
console.log('회사 지도 장소 ' + company.length + '개 · 장소 카드 ' + cards.length + '개 · 어긋남 ' + problems.length + '개');
problems.forEach((p) => console.log('  - ' + p));
process.exit(problems.length ? 1 : 0);
