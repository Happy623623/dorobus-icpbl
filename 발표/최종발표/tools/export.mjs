// 제출용 내보내기: 장마다 1920×1080 그림(PPTX 용) + 글자가 살아 있는 PDF(링크 클릭 가능).
//   /opt/homebrew/bin/node 발표/최종발표/tools/export.mjs [출력 폴더]
//   → <출력>/slides/NN-<id>.jpg · <출력>/notes.json(장마다 발표 노트) · <출력>/최종발표.pdf
//   이어서 make-pptx.py 가 그림 + 노트(+ 시연 장 유튜브 링크)로 PPTX 를 만든다.
// 장 원본 = project/slides/*.html (아티팩트와 같은 파일), 그림 /_blob/<id> 는 build-html.py 의 BLOB 표대로 html/img/ 에서.
import { launch } from '../../../프로토타입/tests/e2e/cdp.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(dirname(fileURLToPath(import.meta.url)));
const PROJ = join(HERE, 'project');
const OUT = process.argv[2] || join(HERE, 'export');
mkdirSync(join(OUT, 'slides'), { recursive: true });
const deck = JSON.parse(readFileSync(join(PROJ, 'deck.json'), 'utf8'));
const BLOB = Object.fromEntries([...readFileSync(join(HERE, 'tools/build-html.py'), 'utf8').matchAll(/'([0-9a-f]{32})': \('[^']+', '([^']+)'\)/g)].map(m => [m[1], m[2]]));

let body = ''; const notes = [];
for (const id of deck.order) {
  const s = readFileSync(join(PROJ, 'slides', id + '.html'), 'utf8');
  const a = /<aside>([\s\S]*?)<\/aside>/.exec(s);
  notes.push({ id, note: a ? a[1].replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim() : '' });
  body += s.replace(/\/_blob\/([0-9a-f]{32})/g, (m, k) => BLOB[k] && existsSync(join(HERE, 'html/img', BLOB[k])) ? 'file://' + join(HERE, 'html/img', BLOB[k]) : m);
}
writeFileSync(join(OUT, 'notes.json'), JSON.stringify(notes, null, 1));
const fonts = Object.values(deck.faces).map(f => f.href).filter(Boolean).map(h => `<link rel=stylesheet href="${h}">`).join('');
const css = readFileSync(join(PROJ, 'deck.css'), 'utf8');
writeFileSync(join(OUT, 'deck-print.html'), `<!doctype html><meta charset=utf8>${fonts}<style>@page{size:1920px 1080px;margin:0}html,body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}section{position:relative;width:1920px;height:1080px;overflow:hidden;box-sizing:border-box;break-after:page;page-break-after:always}aside{display:none}*{animation:none!important;transition:none!important}${css}</style>${body}`);

const b = await launch({ width: 1920, height: 1080 });
await b.goto('file://' + join(OUT, 'deck-print.html'));
await b.waitFor('document.fonts.status === "loaded" && [...document.images].every(i => i.complete)', 30000, 200); await b.sleep(1500);
let n = 0;
for (const id of deck.order) {
  n++;
  const y = await b.eval(`document.getElementById(${JSON.stringify(id)}).getBoundingClientRect().top + scrollY`);
  const s = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, clip: { x: 0, y, width: 1920, height: 1080, scale: 1 }, captureBeyondViewport: true });
  writeFileSync(join(OUT, 'slides', String(n).padStart(2, '0') + '-' + id + '.jpg'), Buffer.from(s.data, 'base64'));
}
const pdf = await b.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
writeFileSync(join(OUT, '최종발표.pdf'), Buffer.from(pdf.data, 'base64'));
await b.close();
console.log('장 ' + n + '개 · 그림 · notes.json · 최종발표.pdf → ' + OUT);
