// index.mjs — 가상의 섬 실시간 서버. 회사 스택 그대로: Node · Express 5 · Socket.IO (PostgreSQL 은 store.mjs).
//
//   node server/index.mjs            → http://localhost:5173 (PORT 로 바꿈, PORT=0 이면 빈 포트)
//   같은 와이파이의 다른 기기는 http://<이 맥 IP>:5173 으로 들어온다 (실행하면 주소를 찍어 준다)
//
// 하는 일: hello(토큰 → 공개 id) · 섬 채널(정원 30) · 접속 목록 · 채널 채팅(가림) · 신고 · 접속 기록 · 지표 · 토벌 파티 중계.
// 채널 · 채팅 규칙은 game.mjs, 파티 중계는 party.mjs. 여기는 이벤트를 잇기만 한다. 화면 파일은 프로토타입/ 을 그대로 내준다.
import express from 'express';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { randomUUID, createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { Game } from './game.mjs';
import { openStore } from './store.mjs';
import { Parties } from './party.mjs';

const PROTO_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '프로토타입');

// 공개 id: 화면 · 다른 아이에게 보이는 id(채팅 fromId · 접속 목록 · 파티 자리)는 토큰(비밀)이 아니라 토큰의 해시.
// 전에는 토큰을 그대로 보여 줘서, 받은 id 로 hello 하면 그 아이로 들어가 앞 연결을 끊을 수 있었다(Codex 12/5 D #1).
export function publicId(token) { return 'u' + createHash('sha256').update('doroland-pid:' + token).digest('base64url').slice(0, 16); }
// 바이너리(Buffer · ArrayBuffer) 첨부는 받지 않는다 — 첨부는 소켓 16KB 한도를 따로 지나간다(#5)
function hasBin(x, d = 0) {
  if (x == null || typeof x !== 'object') return false;
  if (ArrayBuffer.isView(x) || x instanceof ArrayBuffer || (typeof Blob !== 'undefined' && x instanceof Blob)) return true;
  if (d > 6) return true;
  for (const k in x) if (hasBin(x[k], d + 1)) return true;
  return false;
}

export async function startServer({ port = Number(process.env.PORT ?? 5173), quiet = false, db = process.env.DATABASE_URL || null, dbDir = process.env.DB_DIR || null } = {}) {
  const store = await openStore({ url: db, dir: dbDir });
  const app = express();
  app.disable('x-powered-by');
  app.get('/health', (req, res) => res.json({ ok: true, online: game.onlineCount(), store: store.kind }));
  app.get('/api/metrics', async (req, res) => res.json(await store.metrics()));
  app.use(express.static(PROTO_DIR, { index: 'index.html', extensions: ['html'] }));

  const http = createServer(app);
  const io = new Server(http, { serveClient: true, maxHttpBufferSize: 16 * 1024 });

  const game = new Game({
    store,
    emit(to, ev, payload) { if (to.channel) io.to('c:' + to.channel).emit(ev, payload); }
  });
  // 월드 보스 토벌 진짜 파티 (party.mjs) — 이름 · 색은 hello 때 정리된 game 것을 쓴다
  const parties = new Parties({
    profileOf: (pid) => { const p = game.players.get(pid); return p ? { name: p.name, color: p.color } : {}; },
    emit(to, ev, payload) {
      if (to.player) io.to('p:' + to.player).emit(ev, payload);
      else if (to.players && to.players.length) io.to(to.players.map((p) => 'p:' + p)).emit(ev, payload);
    }
  });

  // 1초에 한 사람이 보낼 수 있는 이벤트 수 (장난 막기)
  const LIMIT = 20;
  // 토벌 중계는 따로 센다: 파티장 상태 1초 15번 + 친구 명령(걷기 누르고 있기 1초 10번 · 물총 · 스킬)
  const RAID_LIMIT = 40;

  io.on('connection', (sock) => {
    let pid = null;
    let count = 0, windowStart = Date.now(), rcount = 0, rwindow = Date.now();
    const raidGuard = () => {
      const t = Date.now();
      if (t - rwindow > 1000) { rwindow = t; rcount = 0; }
      rcount += 1;
      return rcount <= RAID_LIMIT;
    };
    const guard = () => {
      const t = Date.now();
      if (t - windowStart > 1000) { windowStart = t; count = 0; }
      count += 1;
      return count <= LIMIT;
    };
    const on = (ev, fn) => sock.on(ev, (...args) => {
      const ack = typeof args[args.length - 1] === 'function' ? args.pop() : null;
      if (!guard()) { if (ack) ack({ ok: false, why: 'too-fast' }); return; }
      if (hasBin(args)) { if (ack) ack({ ok: false, why: 'binary' }); return; }
      if (ev !== 'hello' && !pid) { if (ack) ack({ ok: false, why: 'hello-first' }); return; }
      let out;
      try { out = fn(args[0] || {}); } catch (e) { console.error('[서버] ' + ev, e); out = { ok: false, why: 'error' }; }
      if (ack) ack(out ?? { ok: true });
    });

    on('hello', (m) => {
      const token = typeof m.token === 'string' && /^[a-z0-9-]{8,40}$/i.test(m.token) ? m.token : randomUUID();
      const id = publicId(token);
      // 한 연결은 한 아이: 다른 아이로 바꾸려면 연결을 새로 (전엔 바꾸면 앞 신원의 방 · 구독이 남았다, #4). 같은 아이의 다시 hello 는 괜찮다
      if (pid && id !== pid) return { ok: false, why: 'identity' };
      // 같은 아이가 새로고침하면 앞 연결을 정리한다
      for (const s of io.sockets.sockets.values()) if (s !== sock && s.data.pid === id) s.disconnect(true);
      pid = id;
      sock.data.pid = pid;
      sock.data.since = Date.now();
      const r = game.join(pid, m);
      sock.join('p:' + pid);
      sock.join('c:' + r.channel);
      return { ok: true, token, ...r };   // token = 비밀(이 기기만 앎) · r.me.id = 공개 id
    });
    on('chat:send', (m) => game.chat(pid, m.text));
    on('report', (m) => game.report(pid, m.targetId, m.messageId, m.reason));
    // 토벌 파티: 방 만들기(코드) · 코드로 들어가기 · 빠른 매칭 · 나가기 · 시작(파티장) · 끝(파티장 판이 끝남)
    on('party:create', (m) => parties.create(pid, m.profile, { open: !!m.open }));
    on('party:join', (m) => parties.join(pid, m.code, m.profile));
    on('party:quick', (m) => parties.quick(pid, m.profile));
    on('party:open', (m) => parties.setOpen(pid, m.open));
    on('party:ready', (m) => parties.setReady(pid, m.on, m.profile));
    on('party:leave', () => parties.leave(pid, 'leave'));
    on('party:start', (m) => parties.start(pid, { bots: m.bots, profile: m.profile }));
    on('party:finish', () => parties.finish(pid));
    // 싸우는 중 중계 — 답(ack) 없이 자주 오니 한도를 따로 센다
    const onRaid = (ev, fn) => sock.on(ev, (m, ...rest) => { if (!pid || !raidGuard() || rest.length || hasBin(m)) return; try { fn(m || {}); } catch (e) { console.error('[서버] ' + ev, e); } });
    onRaid('raid:order', (m) => parties.order(pid, m));
    onRaid('raid:snap', (m) => parties.snap(pid, m));
    sock.on('disconnect', () => {
      if (!pid) return;
      const pl = game.players.get(pid);
      if (pl && sock.data.since) store.visit({ id: pid, name: pl.name }, sock.data.since, Date.now());
      // 다른 탭이 같은 아이로 이미 들어왔으면 그대로 둔다
      for (const s of io.sockets.sockets.values()) if (s.data.pid === pid) return;
      parties.leave(pid, 'disconnect');
      game.leave(pid);
    });
  });

  await new Promise((r) => http.listen(port, r));
  const actual = http.address().port;
  if (!quiet) {
    const ips = Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
    console.log('가상의 섬 서버 · 저장: ' + store.kind);
    console.log('  이 기기:      http://localhost:' + actual);
    ips.forEach((ip) => console.log('  같은 와이파이: http://' + ip + ':' + actual));
  }
  return {
    port: actual, game, parties, io, store,
    async close() { io.close(); await new Promise((r) => http.close(() => r())); await store.close(); }
  };
}

const isMain = process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href;
if (isMain) startServer();
