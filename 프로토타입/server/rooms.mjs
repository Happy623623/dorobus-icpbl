// rooms.mjs — 채널(접속자 · 기계 · 전구)과 판(상태 · 손 · 잠금 · 버전 · 회차). 서버가 주인이다(기획/20 2-1).
// 화면은 '하고 싶은 것'만 보내고, 여기서 손·버전·잠금을 확인한 뒤 바뀐 부분만 둘에게 보낸다.
import * as judge from './judge.mjs';
import * as store from './store.mjs';

export const DEFAULT_CHANNEL = 'island-3';
export const CHANNEL_LABEL = { 'island-3': '가상의 섬 3채널' };
export const LOCK_MS = Number(process.env.LOCK_MS || 10000);
const ROLES = ['circuit', 'code'];

export const chRoom = (ch) => `ch:${ch}`;
export const bRoom = (id) => `b:${id}`;

export function createRooms(io) {
  const players = new Map();      // socket.id → { id, name, color, learned, channel, boardId }
  const lockTimers = new Map();   // 'boardId:key' → timeout

  const S = () => store.get();

  function online(ch) {
    const r = io.sockets.adapter.rooms.get(chRoom(ch));
    return r ? r.size : 0;
  }

  function who(p) { return { id: p.id, name: p.name, color: p.color }; }

  function boardSummary(b) {
    return {
      id: b.id, faultId: b.faultId, status: b.status, round: b.round, version: b.version,
      hands: Object.fromEntries(ROLES.map((r) => [r, b.hands[r] ? { name: b.hands[r].name, left: !!b.hands[r].left } : null]))
    };
  }

  function channelState(p) {
    const s = S();
    const boards = Object.values(s.boards)
      .filter((b) => b.channel === p.channel && b.status !== 'solved')
      .map(boardSummary);
    return {
      channel: p.channel, label: CHANNEL_LABEL[p.channel] || p.channel,
      online: online(p.channel), machines: s.machines, bulbNames: s.bulbNames,
      boards, me: { id: p.id }
    };
  }

  /* ───────── 판 ───────── */

  function roleOf(b, playerId) {
    return ROLES.find((r) => b.hands[r] && b.hands[r].id === playerId && !b.hands[r].left) || null;
  }

  function createBoard(f, channel) {
    const id = store.nextId('b');
    const b = {
      id, faultId: f.id, channel, state: f.fresh(), version: 0, round: 0,
      practice: !!f.practice, status: 'open',
      hands: { circuit: null, code: null }, people: [], ready: {}, locks: {},
      previous: null, createdAt: Date.now(), updatedAt: Date.now()
    };
    S().boards[id] = b;
    return b;
  }

  function seat(b, socket, p, role) {
    b.hands[role] = { id: p.id, name: p.name, color: p.color, left: false };
    if (!b.people.some((x) => x.id === p.id)) b.people.push({ id: p.id, name: p.name, role });
    p.boardId = b.id;
    socket.join(bRoom(b.id));
  }

  function partnerOf(b, role) {
    const other = role === 'circuit' ? 'code' : 'circuit';
    const h = b.hands[other];
    return h ? { id: h.id, name: h.name, color: h.color, left: !!h.left } : null;
  }

  function foundPayload(b, role, extra) {
    return { boardId: b.id, faultId: b.faultId, role, partner: partnerOf(b, role), state: b.state, version: b.version, round: b.round, practice: b.practice, ...extra };
  }

  // 판에 손을 확인하는 공통 길. 실패면 board:reject를 보내고 null
  function onBoard(socket, payload, needKey) {
    const p = players.get(socket.id);
    const reject = (reason, extra) => { socket.emit('board:reject', { boardId: payload && payload.boardId, key: payload && payload.key, reason, ...extra }); return null; };
    if (!p) return reject('not-joined');
    const b = payload && S().boards[payload.boardId];
    if (!b || b.status === 'solved' || b.status === 'saved') return reject('no-board');
    const role = roleOf(b, p.id);
    if (!role) return reject('not-on-board');
    const f = judge.get(b.faultId);
    if (!f) return reject('no-fault');
    if (needKey) {
      const owner = judge.ownerOf(f, payload.key);
      if (!owner || !(f.options && payload.key in f.options)) return reject('not-editable');
      if (owner !== role) return reject('not-your-hand', { owner });
    }
    return { p, b, role, f, reject };
  }

  function clearLock(b, key, auto) {
    const t = lockTimers.get(`${b.id}:${key}`);
    if (t) { clearTimeout(t); lockTimers.delete(`${b.id}:${key}`); }
    const was = b.locks[key];
    delete b.locks[key];
    if (was) io.to(bRoom(b.id)).emit('board:lock', { boardId: b.id, key, on: false, by: was.by, auto: !!auto });
  }

  function intent(socket, payload) {
    const c = onBoard(socket, payload, true);
    if (!c) return;
    const { p, b, role, f, reject } = c;
    const { key, value } = payload;
    if (typeof payload.version !== 'number' || payload.version < b.version) return reject('stale', { version: b.version });
    if (!judge.allowedValue(f, key, value)) return reject('bad-value');
    const lock = b.locks[key];
    if (lock && lock.by !== p.id && Date.now() - lock.at < LOCK_MS) return reject('locked', { by: lock.by });
    b.state = judge.applyKey(f, b.state, key, value);
    b.version++;
    b.ready = {};                                   // 바뀌면 준비는 다시
    b.updatedAt = Date.now();
    io.to(bRoom(b.id)).emit('board:patch', { boardId: b.id, key, value, by: p.id, role, version: b.version });
    store.save();
  }

  function lock(socket, payload) {
    const c = onBoard(socket, payload, true);
    if (!c) return;
    const { p, b, reject } = c;
    const key = payload.key;
    if (payload.on) {
      const cur = b.locks[key];
      if (cur && cur.by !== p.id && Date.now() - cur.at < LOCK_MS) return reject('locked', { by: cur.by });
      b.locks[key] = { by: p.id, at: Date.now() };
      const tk = `${b.id}:${key}`;
      if (lockTimers.has(tk)) clearTimeout(lockTimers.get(tk));
      lockTimers.set(tk, setTimeout(() => clearLock(b, key, true), LOCK_MS));   // 10초 지나면 저절로 풀림
      io.to(bRoom(b.id)).emit('board:lock', { boardId: b.id, key, on: true, by: p.id });
    } else if (b.locks[key] && b.locks[key].by === p.id) {
      clearLock(b, key, false);
    }
  }

  function presentRoles(b) { return ROLES.filter((r) => b.hands[r] && !b.hands[r].left); }

  function ready(socket, payload) {
    const c = onBoard(socket, payload, false);
    if (!c) return;
    const { b, role, f } = c;
    b.ready[role] = payload.ready !== false;
    io.to(bRoom(b.id)).emit('board:ready', { boardId: b.id, role, ready: b.ready[role] });
    const present = presentRoles(b);
    const go = b.practice ? present.some((r) => b.ready[r]) : present.length > 0 && present.every((r) => b.ready[r]);
    if (!go) return;
    b.round++;
    b.ready = {};
    const r = judge.run(f, b.state);
    io.to(bRoom(b.id)).emit('board:result', { boardId: b.id, ...r, round: b.round });
    if (r.pass) solved(b, f);
    store.save();
  }

  /* ───────── 전구 · 단계 ───────── */

  function lightBulb(f, names) {
    const s = S();
    const m = s.machines[f.machine];
    if (!m || m.stage === 0 || m.stage >= 4) return { bulb: null, ups: [] };
    let line = null, bulb = null, signal = null;
    if (f.machine === 'wheel') {
      if (m.stage === 1 && Array.isArray(m.lines)) {
        let i = f.line && m.lines[f.line - 1] < 10 ? f.line - 1 : m.lines.findIndex((n) => n < 10);
        if (i >= 0) { m.lines[i]++; line = i + 1; bulb = m.lines[i]; }
      } else {
        line = (Math.floor(m.progress / 10) % 12) + 1; bulb = (m.progress % 10) + 1;
      }
    } else if (f.machine === 'coaster' && Array.isArray(m.signals)) {
      let i = f.signal ? f.signal - 1 : m.signals.indexOf(0);
      if (i >= 0 && i < m.signals.length) { m.signals[i] = 1; signal = i + 1; }
    }
    m.progress++;
    if (bulb == null) bulb = m.progress;
    const at = line != null ? `${f.machine}:${line}:${bulb}` : `${f.machine}:${m.stage}:${bulb}`;
    s.bulbNames[at] = names;
    const ups = [];
    if (m.progress >= m.goal) {
      m.stage++; m.progress = 0;
      ups.push({ machine: f.machine, stage: m.stage });
      // 13-4-5 옆으로 잇기: 관람차를 다 살리면 사파리가 열린다
      if (f.machine === 'wheel' && m.stage >= 4 && s.machines.safari && s.machines.safari.stage === 0) {
        s.machines.safari.stage = 1;
        ups.push({ machine: 'safari', stage: 1 });
      }
    }
    return {
      bulb: { machine: f.machine, line, bulb, signal, names, faultId: f.id, stage: m.stage, progress: m.progress, goal: m.goal },
      ups
    };
  }

  function solved(b, f) {
    b.status = 'solved';
    b.updatedAt = Date.now();
    const names = [...new Set(b.people.map((x) => x.name))];
    const rec = {
      boardId: b.id, faultId: b.faultId, machine: f.machine, names,
      people: b.people.map((x) => ({ id: x.id, name: x.name, role: x.role })),
      rounds: b.round, resumed: !!b.previous, at: new Date().toISOString()
    };
    S().records.push(rec);
    const { bulb, ups } = lightBulb(f, names);
    if (bulb) io.to(chRoom(b.channel)).emit('island:bulb', { ...bulb, boardId: b.id });
    for (const u of ups) io.to(chRoom(b.channel)).emit('stage:up', u);
    // 판에 있던 아이들은 판에서 내린다
    for (const r of ROLES) {
      const h = b.hands[r];
      if (!h) continue;
      for (const [sid, p] of players) if (p.id === h.id && p.boardId === b.id) {
        p.boardId = null;
        const sock = io.sockets.sockets.get(sid);
        if (sock) sock.leave(bRoom(b.id));
      }
    }
    for (const key of Object.keys(b.locks)) clearLock(b, key, true);
    // 이어받기 목록에서 빼고, 끝난 판은 기록만 남긴다(state.json이 커지지 않게)
    const list = S().handoffs[b.faultId];
    if (list) S().handoffs[b.faultId] = list.filter((id) => id !== b.id);
    delete S().boards[b.id];
    if (S().records.length > 5000) S().records.splice(0, S().records.length - 5000);
    store.save();
  }

  /* ───────── 이어 하기(저장) ───────── */

  // 판을 이어받을 수 있게 저장: 자리를 비운 손이 있어야 한다
  function saveForHandoff(b, p) {
    if (!b || b.status === 'solved') return false;
    if (p) {
      const role = roleOf(b, p.id);
      if (role) b.hands[role].left = true;
      p.boardId = null;
    }
    for (const key of Object.keys(b.locks)) clearLock(b, key, true);
    if (presentRoles(b).length > 0) return false;              // 아직 누가 남아 있으면 그 아이가 계속한다
    const saveable = b.people.length > 0;
    if (!saveable) { b.status = 'solved'; return false; }
    b.status = 'saved';
    b.ready = {};
    b.updatedAt = Date.now();
    const list = (S().handoffs[b.faultId] = S().handoffs[b.faultId] || []);
    if (!list.includes(b.id)) list.push(b.id);
    store.save();
    return true;
  }

  function leaveBoard(socket, p, why) {
    if (!p || !p.boardId) return;
    const b = S().boards[p.boardId];
    socket.leave(bRoom(p.boardId));
    if (!b) { p.boardId = null; return; }
    const role = roleOf(b, p.id);
    const saved = saveForHandoff(b, p);
    if (saved) socket.emit('board:handoff-saved', { boardId: b.id, faultId: b.faultId, role, state: b.state, version: b.version, why });
    else if (b.status !== 'solved') io.to(bRoom(b.id)).emit('board:partner-left', { boardId: b.id, role, name: p.name });
  }

  // 이어받기: 저장된 판을 다음 아이에게
  function takeHandoff(socket, p, faultId) {
    const list = S().handoffs[faultId] || [];
    for (const id of list) {
      const b = S().boards[id];
      if (!b || b.status !== 'saved') continue;
      if (b.people.some((x) => x.id === p.id)) continue;           // 자기가 저장한 판은 남이 이어받는다
      const open = ROLES.filter((r) => !b.hands[r] || b.hands[r].left);
      const prevHands = ROLES.filter((r) => b.hands[r] && b.hands[r].left);
      // 앞사람이 고친 손은 남겨 두고, 비어 있던 손을 맡는다
      const role = open.find((r) => !b.hands[r]) || open[0];
      if (!role) continue;
      const prev = prevHands.map((r) => b.hands[r]).filter(Boolean).pop();
      b.previous = prev ? { name: prev.name, id: prev.id } : null;
      b.status = 'open';
      S().handoffs[faultId] = list.filter((x) => x !== id);
      seat(b, socket, p, role);
      store.save();
      return { b, role };
    }
    return null;
  }

  return {
    players, online, channelState, who, createBoard, seat, foundPayload, partnerOf,
    intent, lock, ready, leaveBoard, saveForHandoff, takeHandoff, roleOf, boardSummary,
    clearAllLocks() { for (const t of lockTimers.values()) clearTimeout(t); lockTimers.clear(); }
  };
}
