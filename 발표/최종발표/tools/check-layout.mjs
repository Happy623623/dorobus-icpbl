// 덱 배치 검사: 제목 · 큰 글이 두 줄로 꺾였나, 핀 박힌 칸의 글이 넘치나. 장마다 사진도 out/ 에 찍는다.
//   /opt/homebrew/bin/node 발표/최종발표/tools/check-layout.mjs [project 폴더] [장 id ...]   → 걸리면 exit 1
// 그림 /_blob/<id> 는 build-html.py 의 BLOB 표대로 html/img/ 에서 읽는다(인터넷: 구글 글꼴만).
import { launch } from '../../../프로토타입/tests/e2e/cdp.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(dirname(fileURLToPath(import.meta.url)));
const PROJ = process.argv[2] || join(HERE, 'project');
const deck = JSON.parse(readFileSync(join(PROJ, 'deck.json'), 'utf8'));
const ids = process.argv.length > 3 ? process.argv.slice(3) : deck.order;
const BLOB = Object.fromEntries([...readFileSync(join(HERE, 'tools/build-html.py'), 'utf8').matchAll(/'([0-9a-f]{32})': \('[^']+', '([^']+)'\)/g)].map(m => [m[1], m[2]]));
const OUT = join(HERE, 'tools/out'); mkdirSync(OUT, { recursive: true });

let body = '';
for (const id of ids) body += readFileSync(join(PROJ, 'slides', id + '.html'), 'utf8').replace(/\/_blob\/([0-9a-f]{32})/g, (m, k) => BLOB[k] && existsSync(join(HERE, 'html/img', BLOB[k])) ? 'file://' + join(HERE, 'html/img', BLOB[k]) : m);
const fonts = Object.values(deck.faces).map(f => f.href).filter(Boolean).map(h => `<link rel=stylesheet href="${h}">`).join('');
writeFileSync(join(OUT, 'check.html'), `<!doctype html><meta charset=utf8>${fonts}<style>body{margin:0}section{position:relative;width:1920px;height:1080px;overflow:hidden;box-sizing:border-box}aside{display:none}*{animation:none!important}${readFileSync(join(PROJ, 'deck.css'), 'utf8')}</style>${body}`);

const b = await launch({ width: 1920, height: 1080 });
await b.goto('file://' + join(OUT, 'check.html'));
await b.waitFor('document.fonts.status === "loaded"', 20000, 200); await b.sleep(1200);
const bad = JSON.parse(await b.eval(`JSON.stringify((() => { const r = [];
  for (const e of document.querySelectorAll('section h1, section h2, section .zline, section .ps-loop .b, section .lp-backlb, section .lp-st .h')) {
    const lh = parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.2;
    const n = Math.round(e.getBoundingClientRect().height / lh);
    if (n > 1 && !e.querySelector('br')) r.push(e.closest('section').id + ': ' + n + '줄 — ' + e.textContent.trim().slice(0, 30)); }
  // 화면(1920 × 1080) 밖으로 나간 글 · 카드 (표지 · 끝 장의 큰 그림은 일부러 넘칠 수 있어 뺀다)
  for (const sec of document.querySelectorAll('section')) {
    if (sec.id === 'cover' || sec.id === 'end') continue;
    const S = sec.getBoundingClientRect();
    for (const e of sec.querySelectorAll('p, h1, h2, h3, div, img')) {
      const q = e.getBoundingClientRect();
      if (q.width && (q.right > S.right + 2 || q.bottom > S.bottom + 2 || q.left < S.left - 2)) r.push(sec.id + ': 화면 밖 — ' + (e.className || e.tagName) + ' ' + (e.textContent || '').trim().slice(0, 20));
    }
  }
  for (const e of document.querySelectorAll('section *')) {
    if (getComputedStyle(e).position === 'absolute' && e.scrollHeight > e.clientHeight + 2 && e.clientHeight > 0 && getComputedStyle(e).overflow !== 'visible') r.push(e.closest('section').id + ': 넘침 — ' + (e.className || e.tagName)); }
  return r; })())`));
for (const id of ids) {
  const y = await b.eval(`document.getElementById(${JSON.stringify(id)}).getBoundingClientRect().top + scrollY`);
  const s = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 75, clip: { x: 0, y, width: 1920, height: 1080, scale: 0.5 }, captureBeyondViewport: true });
  writeFileSync(join(OUT, id + '.jpg'), Buffer.from(s.data, 'base64'));
}
await b.close();
console.log(bad.length ? bad.join('\n') : '배치 검사 통과 (' + ids.length + '장)');
process.exit(bad.length ? 1 : 0);
