// test/lib.mjs — 시험 공통: 서버 켜기·끄기, 소켓 손님, 기다리기
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { io as connect } from 'socket.io-client';

export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PORT = Number(process.env.PORT || 8750);
export const URL = `http://127.0.0.1:${PORT}`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function health() {
  try {
    const r = await fetch(`${URL}/healthz`, { signal: AbortSignal.timeout(800) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

const spawned = [];
// 시험이 켠 서버를 (멈췄어도) 끈다. detached로 다시 켜 둔 것은 건드리지 않는다
export function killSpawned() {
  for (const c of spawned) if (c.exitCode == null && c.signalCode == null) { try { c.kill('SIGTERM'); } catch { /* 없음 */ } }
}

// 서버 켜기. detached면 시험이 끝나도 남는다(이미 켜져 있던 서버를 껐다 켤 때)
export async function startServer(env = {}, { detached = false } = {}) {
  const child = spawn(process.execPath, ['index.mjs'], {
    cwd: SERVER_DIR,
    env: { ...process.env, PORT: String(PORT), ...env },
    stdio: detached ? 'ignore' : ['ignore', 'pipe', 'pipe'],
    detached
  });
  if (detached) child.unref();
  else {
    spawned.push(child);
    child.stdout.on('data', (d) => process.stdout.write(`  [서버] ${d}`));
    child.stderr.on('data', (d) => process.stdout.write(`  [서버 오류] ${d}`));
  }
  for (let i = 0; i < 60; i++) {
    const h = await health();
    if (h && h.pid === child.pid) return { child, health: h };
    await sleep(100);
  }
  throw new Error('서버가 6초 안에 켜지지 않았어요');
}

export async function stopServer(pid) {
  try { process.kill(pid, 'SIGTERM'); } catch { /* 이미 꺼짐 */ }
  for (let i = 0; i < 50; i++) {
    if (!(await health())) return;
    await sleep(100);
  }
  throw new Error('서버가 5초 안에 꺼지지 않았어요');
}

export function cleanDir(dir) { rmSync(dir, { recursive: true, force: true }); }

// 소켓 손님
export function client(name) {
  const s = connect(URL, { transports: ['websocket'], forceNew: true, reconnection: false });
  s.label = name;
  return s;
}

// evt가 pred를 만족하며 올 때까지 (먼저 걸어 두고 나서 보낸다)
export function waitFor(s, evt, pred = () => true, ms = 3000) {
  return new Promise((resolve, reject) => {
    const h = (p) => { if (pred(p)) { clearTimeout(t); s.off(evt, h); resolve(p); } };
    const t = setTimeout(() => { s.off(evt, h); reject(new Error(`${s.label}: '${evt}'가 ${ms}ms 안에 안 왔어요`)); }, ms);
    s.on(evt, h);
  });
}

export async function join(s, extra = {}) {
  const w = waitFor(s, 'channel:state');
  s.emit('channel:join', { name: s.label, color: '#7CC79A', learned: [], ...extra });
  const st = await w;
  s.id_ = st.me.id;
  return st;
}

let fails = 0;
export function check(ok, msg) {
  if (ok) console.log(`  통과  ${msg}`);
  else { fails++; console.log(`  실패  ${msg}`); }
}
export const failures = () => fails;
