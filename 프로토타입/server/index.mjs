// index.mjs — 가상의 섬 서버 (Node · Express 5 · Socket.IO — 도로버스 스택)
// node index.mjs → http://127.0.0.1:8750 · ../(프로토타입 폴더)를 정적으로 내준다. 계약: SPEC 13-5 · 기획/20 2-1·2-2
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as store from './store.mjs';
import * as judge from './judge.mjs';
import { mask, checkClue, cleanName, cleanColor } from './safety.mjs';
import { createRooms, chRoom, bRoom, DEFAULT_CHANNEL } from './rooms.mjs';
import { createMatch, MATCH_WAIT_MS } from './match.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const PORT = Number(process.env.PORT || 8750);
const HOST = process.env.HOST || '127.0.0.1';

/* ───────── 저장된 상태 되살리기 ───────── */
const loaded = store.load();
{
  const s = store.get();
  // 켜는 순간 접속자는 없다: 하던 판은 모두 '이어받기 기다림'으로
  for (const b of Object.values(s.boards)) {
    if (b.status === 'solved') continue;
    for (const r of ['circuit', 'code']) if (b.hands[r]) b.hands[r].left = true;
    b.locks = {}; b.ready = {};
    if (b.people && b.people.length) {
      b.status = 'saved';
      const list = (s.handoffs[b.faultId] = s.handoffs[b.faultId] || []);
      if (!list.includes(b.id)) list.push(b.id);
    } else {
      b.status = 'solved';
    }
  }
  judge.restoreAuthored(s.authored);
}

/* ───────── HTTP: 정적 파일 ───────── */
const app = express();
app.disable('x-powered-by');
// 서버 폴더(데이터·신고 기록)는 내주지 않는다
app.use('/server', (req, res) => res.status(404).end());
app.get('/healthz', (req, res) => {
  res.json({ ok: true, pid: process.pid, port: PORT, matchWaitMs: MATCH_WAIT_MS, dataDir: store.DATA_DIR, judge: judge.loadedFiles });
});
app.use(express.static(ROOT, { index: 'index.html', dotfiles: 'ignore' }));

const http = createServer(app);
const io = new Server(http, { serveClient: true, maxHttpBufferSize: 64 * 1024 });

const rooms = createRooms(io);
const match = createMatch(io, rooms);

/* ───────── 소켓 ───────── */
io.on('connection', (socket) => {
  const me = () => rooms.players.get(socket.id);
  const safe = (fn) => (payload) => {
    try { fn(payload && typeof payload === 'object' ? payload : {}); }
    catch (e) { console.error('[socket]', e); socket.emit('error:server', { message: '서버가 이 요청을 처리하지 못했어요' }); }
  };

  socket.on('channel:join', safe((m) => {
    let p = me();
    const channel = typeof m.channel === 'string' && m.channel ? m.channel.slice(0, 40) : DEFAULT_CHANNEL;
    if (p && p.channel !== channel) socket.leave(chRoom(p.channel));
    p = Object.assign(p || { id: socket.id, boardId: null }, {
      name: cleanName(m.name), color: cleanColor(m.color),
      learned: Array.isArray(m.learned) ? m.learned.filter((x) => typeof x === 'string').slice(0, 50) : [],
      channel
    });
    rooms.players.set(socket.id, p);
    socket.join(chRoom(channel));
    socket.emit('channel:state', rooms.channelState(p));
    socket.to(chRoom(channel)).emit('channel:presence', { online: rooms.online(channel), joined: rooms.who(p) });
  }));

  socket.on('help:ask', safe((m) => {
    const p = me(); if (!p) return;
    io.to(chRoom(p.channel)).emit('help:ask', { from: rooms.who(p), faultId: m.faultId || null, boardId: p.boardId || null });
  }));

  socket.on('match:find', safe((m) => match.find(socket, m)));
  socket.on('match:cancel', safe(() => match.cancel(socket)));

  socket.on('board:intent', safe((m) => rooms.intent(socket, m)));
  socket.on('board:lock', safe((m) => rooms.lock(socket, m)));
  socket.on('board:ready', safe((m) => rooms.ready(socket, m)));
  // 이어 하기: 자기 손을 고쳐 두고 저장(다음 아이가 이어받는다)
  socket.on('board:save', safe(() => { const p = me(); if (p) rooms.leaveBoard(socket, p, 'save'); }));
  socket.on('board:leave', safe(() => { const p = me(); if (p) rooms.leaveBoard(socket, p, 'leave'); }));

  socket.on('say:quick', safe((m) => {
    const p = me(); if (!p || !p.boardId || m.boardId !== p.boardId) return;
    const t = mask(m.text).text.slice(0, 40);
    if (t) io.to(bRoom(p.boardId)).emit('say:quick', { boardId: p.boardId, by: p.id, name: p.name, text: t });
  }));

  socket.on('point', safe((m) => {
    const p = me(); if (!p || !p.boardId || m.boardId !== p.boardId) return;
    const target = String(m.target ?? '').slice(0, 40);
    io.to(bRoom(p.boardId)).emit('point', { boardId: p.boardId, by: p.id, name: p.name, target });
  }));

  const said = [];   // 도배 막기: 5초에 8번까지
  socket.on('chat', safe((m) => {
    const p = me(); if (!p) return;
    const now = Date.now();
    while (said.length && now - said[0] > 5000) said.shift();
    if (said.length >= 8) return socket.emit('chat:slow', { waitMs: 5000 - (now - said[0]) });
    said.push(now);
    const r = mask(m.text);
    const text = r.text.trim();
    if (!text) return;
    io.to(chRoom(p.channel)).emit('chat', { from: rooms.who(p), text, masked: r.masked, t: m.t });
  }));

  socket.on('fault:author', safe((m) => {
    const p = me(); if (!p) return;
    const spec = m.fault && typeof m.fault === 'object' ? { ...m.fault } : null;
    if (!spec) return socket.emit('fault:rejected', { reason: 'bad-fault' });
    const clue = checkClue(spec.clue || '');
    if (!clue.ok) return socket.emit('fault:rejected', { reason: 'story', word: clue.word });
    spec.clue = clue.text;
    spec.author = { kind: 'kid', name: p.name };
    const f = judge.author(spec);
    if (f.error) return socket.emit('fault:rejected', { reason: f.error });
    store.get().authored.push({ ...spec, id: f.id });
    store.save();
    socket.emit('fault:accepted', { id: f.id, title: f.title, machine: f.machine });
    socket.to(chRoom(p.channel)).emit('fault:new', { id: f.id, machine: f.machine, title: f.title, author: { name: p.name }, clue: spec.clue });
  }));

  socket.on('report', safe((m) => {
    const p = me(); if (!p) return;
    let targetName = null;
    for (const x of rooms.players.values()) if (x.id === m.targetId) targetName = x.name;
    store.report({ from: p.id, fromName: p.name, targetId: String(m.targetId ?? '').slice(0, 64), targetName, reason: mask(m.reason).text, channel: p.channel, boardId: p.boardId });
    socket.emit('report:ok', { targetId: m.targetId });
  }));

  socket.on('net:ping', safe((m) => socket.emit('net:pong', { t: m.t ?? null, server: Date.now() })));

  socket.on('disconnect', () => {
    const p = me();
    match.remove(socket.id);
    if (!p) return;
    rooms.leaveBoard(socket, p, 'disconnect');
    rooms.players.delete(socket.id);
    io.to(chRoom(p.channel)).emit('channel:presence', { online: rooms.online(p.channel), left: p.id });
  });
});

http.listen(PORT, HOST, () => {
  console.log(`[섬 서버] http://${HOST}:${PORT}  판정: ${judge.loadedFiles.join(' + ')}  대기: ${MATCH_WAIT_MS}ms  상태: ${loaded.restored ? '복원 ' + loaded.file : '처음 값'}`);
});

function shutdown() {
  store.flush();
  rooms.clearAllLocks();
  io.close();
  http.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
