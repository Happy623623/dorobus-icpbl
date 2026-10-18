#!/usr/bin/env node
/* tools/build.mjs — 한 파일로 묶기 (주인: D). 의존성 없음, node 18 이상.
 *
 *   node 프로토타입/tools/build.mjs
 *
 * 만드는 것 (SPEC 9절)
 *   프로토타입/dist/도로랜드-가상의-섬.html   index.html 의 로컬 css·js 를 내용으로 바꿔 넣은 완전한 문서
 *   프로토타입/dist/artifact.html            <!doctype>·<html>·<head>·<body> 껍데기를 벗긴 본문.
 *                                            맨 앞 <title> + <meta name="claude:viewport-fit-sides">,
 *                                            그 뒤 <link>(구글 글꼴) · <style> · 본문 · <script> 순서
 * CDN(바빌론·구글 글꼴)은 주소 그대로 둔다. 아직 없는 파일은 경고만 하고 건너뛴다.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT_FULL = join(DIST, '도로랜드-가상의-섬.html');
const OUT_ARTIFACT = join(DIST, 'artifact.html');
const warnings = [];
const warn = (msg) => { warnings.push(msg); console.warn('경고: ' + msg); };

/* index.html 이 아직 없을 때 쓰는 뼈대 (SPEC 3절 DOM · 2절 로드 순서) */
const FALLBACK_INDEX = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>도로랜드 가상의 섬</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Do+Hyeon&family=IBM+Plex+Mono:wght@500&family=IBM+Plex+Sans+KR:wght@400;500;700&display=swap">
<link rel="stylesheet" href="css/base.css">
<link rel="stylesheet" href="css/repair.css">
<link rel="stylesheet" href="css/pages.css">
</head>
<body>
<div id="app">
  <canvas id="world-canvas"></canvas>
  <div id="world-overlay"></div>
  <div id="hud"></div>
  <div id="screen-root"></div>
  <div id="repair-root" hidden></div>
  <div id="page-root" hidden></div>
  <div id="modal-root"></div>
  <div id="toast-root"></div>
  <div id="demo-root"></div>
</div>
<script src="https://cdn.jsdelivr.net/npm/babylonjs@9.29.0/babylon.js"></script>
<script src="js/core.js"></script>
<script src="js/data.js"></script>
<script src="js/faults.js"></script>
<script src="js/world.js"></script>
<script src="js/repair.js"></script>
<script src="js/sim.js"></script>
<script src="js/ui.js"></script>
<script src="js/pages.js"></script>
<script src="js/main.js"></script>
</body>
</html>
`;

function read(rel) {
  const p = join(ROOT, rel);
  return existsSync(p) ? readFileSync(p, 'utf8') : null;
}
function isLocal(url) {
  return !!url && !/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(url) && !/^(?:data|blob|https?):/i.test(url);
}
function attr(tag, name) {
  const m = tag.match(new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'));
  return m ? (m[1] ?? m[2] ?? m[3]) : null;
}
function cleanPath(url) {
  return decodeURI(url.split(/[?#]/)[0]).replace(/^\.\//, '');
}
const kb = (s) => (Buffer.byteLength(s, 'utf8') / 1024).toFixed(1) + ' KB';

/* ── 1. index.html 읽기 ── */
let html = read('index.html');
if (html == null) {
  warn('index.html 이 없어 SPEC 3절 뼈대로 묶습니다');
  html = FALLBACK_INDEX;
}
const inlined = [];

/* ── 2. 로컬 스타일시트 → <style> ── */
html = html.replace(/<link\b[^>]*>/gi, (tag) => {
  const rel = (attr(tag, 'rel') || '').toLowerCase().split(/\s+/);
  const href = attr(tag, 'href');
  if (!rel.includes('stylesheet') || !isLocal(href)) return tag;
  const rel2 = cleanPath(href);
  const css = read(rel2);
  if (css == null) { warn(rel2 + ' 이 없어 건너뜁니다'); return '<!-- 빠짐: ' + rel2 + ' -->'; }
  inlined.push(rel2 + ' (' + kb(css) + ')');
  return '<style data-src="' + rel2 + '">\n' + css.replace(/<\/style/gi, '<\\/style') + '\n</style>';
});

/* ── 3. 로컬 스크립트 → 인라인 <script> (순서 그대로) ── */
html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (whole, attrs) => {
  const src = attr(' ' + attrs, 'src');
  if (!src || !isLocal(src)) return whole;
  const rel2 = cleanPath(src);
  const js = read(rel2);
  if (js == null) { warn(rel2 + ' 이 없어 건너뜁니다'); return '<!-- 빠짐: ' + rel2 + ' -->'; }
  if (js.includes('<!--')) warn(rel2 + ' 안에 "<!--" 가 있습니다. 인라인 스크립트에서 문제가 될 수 있어요');
  inlined.push(rel2 + ' (' + kb(js) + ')');
  // </script 가 글 속에 있으면 HTML 이 스크립트를 일찍 닫는다 → <\/script (JS 문자열·정규식에서 같은 뜻)
  return '<script data-src="' + rel2 + '">\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>';
});

mkdirSync(DIST, { recursive: true });
writeFileSync(OUT_FULL, html);

/* ── 4. artifact.html: 껍데기 벗기기 ── */
const headM = html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i);
const bodyM = html.match(/<body\b([^>]*)>([\s\S]*?)<\/body\s*>/i);
let head = headM ? headM[1] : '';
let body = bodyM ? bodyM[2] : html.replace(/<!doctype[^>]*>/i, '').replace(/<\/?html\b[^>]*>/gi, '');
if (bodyM && bodyM[1].trim()) warn('<body' + bodyM[1] + '> 의 속성은 artifact.html 에서 빠집니다');

const titleM = head.match(/<title\b[^>]*>[\s\S]*?<\/title\s*>/i);
const title = titleM ? titleM[0].trim() : '<title>도로랜드 가상의 섬</title>';

const SCRIPT_RE = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
const STYLE_RE = /<style\b[^>]*>[\s\S]*?<\/style\s*>/gi;
const LINK_RE = /<link\b[^>]*>/gi;
const take = (src, re) => src.match(re) || [];

const links = [...take(head, LINK_RE), ...take(body, LINK_RE)];
const styles = [...take(head, STYLE_RE), ...take(body, STYLE_RE)];
const scripts = [...take(head, SCRIPT_RE), ...take(body, SCRIPT_RE)]; // 머리 것 먼저 = 원래 실행 순서
body = body.replace(SCRIPT_RE, '').replace(STYLE_RE, '').replace(LINK_RE, '')
  .replace(/<!-- 빠짐: [^>]*-->\s*/g, '').replace(/\n{3,}/g, '\n\n').trim();

const artifact = [
  title,
  '<meta name="claude:viewport-fit-sides" content="cover">',
  ...links,
  ...styles,
  body,
  ...scripts
].join('\n') + '\n';
writeFileSync(OUT_ARTIFACT, artifact);

/* ── 5. 보고 ── */
console.log('묶은 파일 ' + inlined.length + '개');
inlined.forEach((f) => console.log('  ' + f));
console.log('→ ' + OUT_FULL + '  ' + kb(html));
console.log('→ ' + OUT_ARTIFACT + '  ' + kb(artifact));
if (warnings.length) console.log('경고 ' + warnings.length + '개 (위). 빠진 파일이 생기면 다시 돌리세요.');
