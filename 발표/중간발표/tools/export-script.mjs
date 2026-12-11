// 발표 조각에서 대본(.md)을 뽑는다: 본편 + 시연 순서 + 예상 질문
// node tools/export-script.mjs  → 대본.md (폴더를 따로 주려면 인자로)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = process.argv[2] || fileURLToPath(new URL('..', import.meta.url));
const read = f => readFileSync(`${dir}/src/${f}`, 'utf8');
const secs = [...(read('3-plain.html') + read('4-qa.html')).matchAll(/<section([^>]*)>([\s\S]*?)<\/section>/g)].map(m => {
  const at = k => (new RegExp(` data-${k}(?:="([^"]*)")?`).exec(m[1]) || [])[1];
  const aside = c => { const open = `<aside class="${c}">`, i = m[2].indexOf(open); return i < 0 ? '' : m[2].slice(i + open.length, m[2].indexOf('</aside>', i)); };
  return { id: / id="([^"]+)"/.exec(m[1])[1], name: at('name'), time: +at('time') || 0, demo: +at('demo') || 0, q: at('q'), apx: / data-apx/.test(m[1]), note: aside('note'), qa: aside('qa') };
});
const md = h => h
  .replace(/<time>([^<]*)<\/time>/g, '`$1` ')
  .replace(/<span class="tab">([^<]*)<\/span>/g, '[$1] ')
  .replace(/<li>/g, '\n1. ').replace(/<\/li>/g, '')
  .replace(/<\/?(ol|ul)[^>]*>/g, '\n')
  .replace(/<p class="cue">([\s\S]*?)<\/p>/g, '\n> $1\n')
  .replace(/<p[^>]*>/g, '\n').replace(/<\/p>/g, '\n')
  .replace(/<\/?b>/g, '**').replace(/<br\s*\/?>/g, ' ')
  .replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const mmss = t => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
const main = secs.slice(0, secs.findIndex(s => s.id === 's-qindex')), apx = secs.filter(s => s.apx);
const talk = main.reduce((a, s) => a + s.time, 0), demo = main.reduce((a, s) => a + s.demo, 0);
let t = 0, out = `# 중간발표 대본 — 모여봐요 도로랜드\n\n8분 발표 + 2분 질의응답. 슬라이드 약 ${mmss(talk)} + 시연 ${mmss(demo)} = **${mmss(talk + demo)}**. 질문은 부록 ${apx.length}장으로 답합니다.\n\n단축키 — → 다음 · ← 이전 · N 이 장의 대본 · Q 질문 목록 · M 음악 · F 전체 화면 · S 전체 대본\n`;
main.forEach((s, i) => {
  const from = t; t += s.time + s.demo;
  out += `\n## ${i + 1}. ${s.name}  \`${mmss(from)} – ${mmss(t)}\`${s.demo ? ` (시연 ${s.demo / 60}분 포함)` : ''}\n\n${md(s.note)}\n`;
});
out += `\n---\n\n## 예상 질문 — 15초 안쪽으로 답하고, 필요하면 Q → 그 칸을 눌러 장을 띄웁니다\n`;
apx.forEach((s, i) => { out += `\n**Q${i + 1}. ${s.q}** _(부록 ${i + 1} · ${s.name})_\n${md(s.qa)}\n`; });
writeFileSync(`${dir}/대본.md`, out);
console.log('main', main.length, 'apx', apx.length, 'talk', mmss(talk), 'demo', mmss(demo));
