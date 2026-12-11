// 크롬 원격 조종(CDP) 최소 도구 — 라이브러리 0개, Node 24 의 fetch · WebSocket 만 쓴다.
// launch() 가 띄운 크롬은 process 가 끝날 때 반드시 끈다 (남은 헤드리스 크롬이 맥 크롬을 막는다).
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// port 는 예전 호출을 위해 받기만 한다 — 크롬이 빈 포트를 스스로 고르게(0) 하고 DevToolsActivePort 파일에서 읽는다.
// 작업자 여럿이 같은 시험을 동시에 돌려도 서로의 크롬에 붙지 않게(12/4 포트 겹침으로 시험이 멈추거나 남의 크롬에 붙음)
export async function launch({ port: _fixed, width = 1280, height = 720 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'dl-cdp-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir,
    '--window-size=' + width + ',' + height, '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
    '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
  const kill = () => { try { proc.kill('SIGKILL'); } catch (e) { /* 이미 끝남 */ } try { rmSync(dir, { recursive: true, force: true }); } catch (e) { /* */ } };
  process.on('exit', kill);
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) {
    try { port = +readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0] || 0; } catch (e) { /* 아직 */ }
    if (!port) await sleep(100);
  }
  if (!port) { kill(); throw new Error('크롬이 안 뜸 (DevToolsActivePort 없음)'); }
  let list = null;
  for (let i = 0; i < 50 && !list; i++) {
    try { list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); } catch (e) { await sleep(100); }
  }
  if (!list) { kill(); throw new Error('크롬이 안 뜸'); }
  const page = list.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.j(new Error(msg.error.message)) : p.r(msg.result); }
    else if (msg.method) listeners.forEach((fn) => fn(msg));
  };
  const send = (method, params = {}) => new Promise((r, j) => { const n = ++id; pending.set(n, { r, j }); ws.send(JSON.stringify({ id: n, method, params })); });
  const errors = [];
  listeners.push((m) => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  // E2E_CPU=4 처럼 주면 CPU 를 그만큼 느리게(느린 노트북 · 부하 흉내) — 부하 때만 흔들리는 시험을 혼자서 다시 내 보려고
  if (+process.env.E2E_CPU > 1) await send('Emulation.setCPUThrottlingRate', { rate: +process.env.E2E_CPU });

  const api = {
    errors, send,
    async goto(url) { await send('Page.navigate', { url }); await sleep(300); },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    },
    async waitFor(expr, ms = 8000, step = 100) {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) { if (await api.eval(expr)) return true; await sleep(step); }
      return false;
    },
    async shot(path) { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path, Buffer.from(r.data, 'base64')); return path; },
    sleep,
    close() { try { ws.close(); } catch (e) { /* */ } kill(); }
  };
  return api;
}

// 프로토타입/ 폴더를 http 로 내주는 정적 서버(시연 = 로컬 서버와 같은 길: glb · 소리를 fetch 로 읽는다) — sound · offline · perf 시험이 같이 쓴다
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp4': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };
export async function serve(root = ROOT) {
  const server = createServer(async (req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    try { const body = await readFile(join(root, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(body); }
    catch (e) { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { base: 'http://127.0.0.1:' + server.address().port + '/', close: () => server.close() };
}
