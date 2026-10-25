// 글 바로 고치기 서버 — 발표 폴더를 내주고, 화면에서 고친 글을 src 원본에 써 넣은 뒤 build.sh 를 돌린다
//   보통은 sh 발표/중간발표/edit.sh  (직접: node 발표/중간발표/tools/edit-server.mjs)
// - 127.0.0.1:8742 에서만 듣는다 (바깥 기기에서는 못 붙는다).
//   노트북에서 고칠 땐 EDIT_HOST=<맥미니 테일스케일 IP> — 그 주소에서만 듣는다(테일스케일에 묶인 내 기기만 닿음).
// - 쓰는 파일은 src/3-plain.html · src/4-qa.html 두 개뿐. 다른 파일은 읽어서 내주기만 한다.
// - 저장 요청 { id, kind: slide|note|qa, before, after } — 그 장(<section id>) 안에서 'before'가
//   한 덩어리(태그 사이 글 전체)로 정확히 한 번 나올 때만 'after'로 바꾼다. 못 찾거나 여러 번이면 안 쓴다.
// Node 내장 모듈만 쓴다.
import { createServer } from 'node:http';
import { readFile, writeFile, realpath, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HOST = process.env.EDIT_HOST || '127.0.0.1', PORT = 8742;
const ROOT = await realpath(path.resolve(fileURLToPath(new URL('..', import.meta.url))));   // 발표/중간발표
const FILES = ['3-plain.html', '4-qa.html'];                                 // 쓸 수 있는 파일 — 이 둘뿐
const MAX_BODY = 64 * 1024, MAX_TEXT = 16 * 1024;
const HOSTS = new Set([`${HOST}:${PORT}`, `localhost:${PORT}`]);
const ORIGINS = new Set([...HOSTS].map(h => `http://${h}`));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};
// 고친 글에 남을 수 있는 태그 (화면이 정리해서 보낸 것만 받는다). 대본은 시연 순서의 시각 · 탭 이름까지.
const TAG_OK = { slide: /^<(br|\/?(mark|b|strong|em|i|small)|\/span|span class="num")>$/, qa: null, note: /^<(br|\/?(mark|b|strong|em|i|small|time)|\/span|span class="(num|tab)")>$/ };
TAG_OK.qa = TAG_OK.slide;

const send = (res, code, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
};
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');
const no = (res, code, kind, reason) => json(res, code, { ok: false, code: kind, reason });

// ── 정적 파일 (이 폴더 안만, 숨김 파일 · 폴더 밖 경로는 막는다)
async function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, '주소를 못 읽었어요'); }
  if (rel === '/') { res.writeHead(302, { Location: '/' + encodeURIComponent('중간발표.html') + '?edit' }); return res.end(); }
  const parts = rel.split('/').filter(Boolean);
  if (rel.includes('\0') || rel.includes('\\') || parts.some(p => p.startsWith('.'))) return send(res, 403, '열 수 없는 경로예요');
  const file = path.resolve(ROOT, ...parts);
  try {
    const real = await realpath(file);
    if (!real.startsWith(ROOT + path.sep)) return send(res, 403, '열 수 없는 경로예요');
    if (!(await stat(real)).isFile()) return send(res, 404, '없어요');
    const body = await readFile(real);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(real).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { send(res, 404, '없어요'); }
}

// ── 장 찾기 · 바꿀 자리 찾기
function findSection(text, id) {
  const re = new RegExp(`<section\\b[^>]*\\sid="${id}"[^>]*>`, 'g');
  const m = re.exec(text);
  if (!m) return null;
  if (re.exec(text)) return { dup: true };
  const start = m.index + m[0].length, end = text.indexOf('</section>', start);
  return end < 0 ? null : { start, end };
}
// kind 에 따라 장 안에서 찾을 구역: slide = 숨은 aside 밖 · note = <aside class="note"> 안 · qa = <aside class="qa"> 안
function zones(text, sec, kind) {
  const asides = [], re = /<aside\b([^>]*)>[\s\S]*?<\/aside>/g;
  re.lastIndex = sec.start;
  for (let m; (m = re.exec(text)) && m.index < sec.end;) {
    const cls = (/\sclass="([^"]*)"/.exec(m[1]) || [])[1] || '';
    asides.push({ s: m.index, e: m.index + m[0].length, cls, in: m.index + m[0].indexOf('>') + 1 });
  }
  if (kind === 'slide') {
    const out = []; let at = sec.start;
    for (const a of asides) { out.push([at, a.s]); at = a.e; }
    out.push([at, sec.end]);
    return out;
  }
  return asides.filter(a => a.cls === kind).map(a => [a.in, a.e - '</aside>'.length]);
}
// 'before'가 태그와 태그 사이 글 전체로 나오는 자리만 센다 (문장 한가운데 일부를 바꾸지 않게)
function hits(text, before, zs) {
  const out = [];
  for (let i = text.indexOf(before); i >= 0; i = text.indexOf(before, i + 1)) {
    const j = i + before.length;
    if (text[i - 1] !== '>' || !text.startsWith('</', j)) continue;
    if (zs.some(([s, e]) => i >= s && j <= e)) out.push(i);
  }
  return out;
}

// ── 빌드 (build.sh 그대로)
const build = () => new Promise(resolve => {
  execFile('sh', [path.join(ROOT, 'build.sh')], { cwd: ROOT, timeout: 60_000 }, (err, stdout, stderr) => {
    const log = (String(stdout) + String(stderr)).trim();
    resolve({ ok: !err && log.includes('문법 OK'), log });
  });
});

// 저장은 한 번에 하나씩
let queue = Promise.resolve();
const serial = fn => (queue = queue.then(fn, fn));

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('too big'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function save(req, res) {
  const origin = req.headers.origin;
  if (origin && !ORIGINS.has(origin)) return no(res, 403, 'origin', '다른 사이트에서 온 요청은 받지 않아요');
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return no(res, 415, 'type', 'JSON으로 보내 주세요');
  if (+req.headers['content-length'] > MAX_BODY) return no(res, 413, 'size', '요청이 너무 커요');
  let raw;
  try { raw = await readBody(req); } catch (e) { return no(res, e.status || 400, 'size', '요청이 너무 커요'); }
  let q;
  try { q = JSON.parse(raw); } catch { return no(res, 400, 'json', 'JSON을 못 읽었어요'); }
  if (!q || typeof q !== 'object' || Array.isArray(q)) return no(res, 400, 'json', '요청 모양이 달라요');
  const extra = Object.keys(q).filter(k => !['id', 'kind', 'before', 'after', 'file'].includes(k));
  if (extra.length) return no(res, 400, 'field', `모르는 항목: ${extra.join(', ')}`);
  const { id, kind, before, after } = q;
  if (typeof id !== 'string' || !/^s-[a-z0-9-]{1,40}$/.test(id)) return no(res, 400, 'id', '장 id가 이상해요');
  if (!['slide', 'note', 'qa'].includes(kind)) return no(res, 400, 'kind', '종류는 slide · note · qa 중 하나예요');
  if (typeof before !== 'string' || typeof after !== 'string' || !before || before.length > MAX_TEXT || after.length > MAX_TEXT)
    return no(res, 400, 'text', '고치기 전 · 뒤 글이 비었거나 너무 길어요');
  if (!after.replace(/<br>/g, '').trim()) return no(res, 400, 'empty', '빈 글은 저장하지 않아요');
  const bad = (after.match(/<[^>]*>?/g) || []).filter(t => !TAG_OK[kind].test(t));
  if (bad.length || /[<>]/.test(after.replace(/<[^>]*>/g, ''))) return no(res, 400, 'tag', `글에 쓸 수 없는 태그가 있어요: ${bad.slice(0, 3).join(' ')}`);
  // 파일은 장 id로 찾는다. file 을 굳이 보냈다면 허용된 두 파일 이름이어야 한다.
  let only = FILES;
  if (q.file !== undefined) {
    const f = typeof q.file === 'string' ? q.file.replace(/^src\//, '') : '';
    if (!FILES.includes(f)) return no(res, 403, 'file', '그 파일은 고칠 수 없어요 (src/3-plain.html · src/4-qa.html 만)');
    only = [f];
  }
  if (before === after) return json(res, 200, { ok: true, changed: false });

  return serial(async () => {
    let found = null;
    for (const f of only) {
      const full = path.join(ROOT, 'src', f), text = await readFile(full, 'utf8'), sec = findSection(text, id);
      if (sec && sec.dup) return no(res, 409, 'dup-id', `장 id ${id}가 ${f}에 두 번 있어요`);
      if (sec) { found = { f, full, text, sec }; break; }
    }
    if (!found) return no(res, 404, 'no-slide', `장 ${id}를 못 찾았어요`);
    const { f, full, text, sec } = found;
    const at = hits(text, before, zones(text, sec, kind));
    if (at.length === 0) return no(res, 409, 'not-found', '원본의 이 장에서 고치기 전 글을 못 찾았어요');
    if (at.length > 1) return no(res, 409, 'many', `같은 글이 이 장에 ${at.length}번 있어요`);
    const i = at[0], line = text.slice(0, i).split('\n').length;
    const next = text.slice(0, i) + after + text.slice(i + before.length);
    await writeFile(full, next);
    const b = await build();
    if (!b.ok) {   // 빌드가 깨지면 원본을 되돌린다
      await writeFile(full, text); await build();
      return json(res, 500, { ok: false, code: 'build', reason: '다시 만들기가 실패해서 되돌렸어요', log: b.log });
    }
    console.log(`저장 ${id} (${kind}) src/${f}:${line}`);
    return json(res, 200, { ok: true, changed: true, file: `src/${f}`, line, build: b.log.split('\n').slice(-2).join(' | ') });
  });
}

const server = createServer(async (req, res) => {
  try {
    if (!HOSTS.has(req.headers.host || '')) return send(res, 403, '이 주소로는 열 수 없어요');
    const { pathname } = new URL(req.url, `http://${HOST}:${PORT}`);
    if (pathname === '/__edit/ping') {
      if (req.method !== 'GET') return send(res, 405, 'GET 만 돼요');
      return json(res, 200, { ok: true, app: 'midterm-edit' });
    }
    if (pathname === '/__edit/save') {
      if (req.method !== 'POST') return send(res, 405, 'POST 만 돼요');
      return await save(req, res);
    }
    if (pathname.startsWith('/__edit/')) return send(res, 404, '없어요');
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '읽기만 돼요');
    return await serveStatic(req, res, pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) no(res, 500, 'server', '서버 오류');
  }
});
server.on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? `${PORT} 포트를 이미 쓰고 있어요 — 고치기 서버가 벌써 켜져 있을 수 있어요` : e.message);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  console.log(`글 바로 고치기 서버: http://${HOST}:${PORT}/${encodeURIComponent('중간발표.html')}?edit   (끄기: Ctrl+C)`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(); process.exit(0); });
