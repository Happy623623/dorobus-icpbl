// match.mjs — 짝 찾기(기획/20 3단계): 같은 고장 대기열 → 배운 아이 + 안 배운 아이를 먼저 묶는다 → 없으면 선착순
// → 30초 안에 없으면 이어 하기(match:handoff: 혼자 자기 손만 고쳐 저장 → 다음 아이가 이어받는다).
// 손은 서버가 정한다: 안 배운 아이에게 회로 손, 둘이 같으면 번갈아.
import * as judge from './judge.mjs';

export const MATCH_WAIT_MS = Number(process.env.MATCH_WAIT_MS || 30000);

export function createMatch(io, rooms) {
  const queues = new Map();   // faultId → [{ socket, p, learned, at, timer }]
  let flip = 0;               // 둘이 같을 때 번갈아

  function remove(socketId) {
    for (const [fid, q] of queues) {
      const i = q.findIndex((t) => t.socket.id === socketId);
      if (i >= 0) { clearTimeout(q[i].timer); q.splice(i, 1); if (!q.length) queues.delete(fid); return fid; }
    }
    return null;
  }

  function knows(f, learned) {
    const cid = judge.conceptId(f);
    return Array.isArray(learned) && learned.includes(cid);
  }

  function pickPartner(q, learned) {
    // 배운 아이 ↔ 안 배운 아이를 먼저
    const mixed = q.find((t) => t.learned !== learned);
    return mixed || q[0] || null;
  }

  function rolesFor(a, b) {
    // a = 먼저 온 아이, b = 나중 온 아이. 안 배운 아이가 회로 손
    if (a.learned !== b.learned) return a.learned ? ['code', 'circuit'] : ['circuit', 'code'];
    flip ^= 1;
    return flip ? ['circuit', 'code'] : ['code', 'circuit'];
  }

  function find(socket, payload) {
    const p = rooms.players.get(socket.id);
    if (!p) return socket.emit('match:error', { reason: 'not-joined' });
    const f = judge.get(payload && payload.faultId);
    if (!f) return socket.emit('match:error', { reason: 'no-fault', faultId: payload && payload.faultId });
    if (p.boardId) rooms.leaveBoard(socket, p, 'new-match');
    remove(socket.id);
    const learnedList = Array.isArray(payload.learned) ? payload.learned : p.learned;
    const learned = knows(f, learnedList);

    // 1) 저장된 판이 있으면 이어받는다
    const h = rooms.takeHandoff(socket, p, f.id);
    if (h) {
      socket.emit('match:found', rooms.foundPayload(h.b, h.role, { resumed: true, previous: h.b.previous ? { name: h.b.previous.name } : null }));
      return;
    }

    // 2) 기다리는 아이와 묶는다
    const q = queues.get(f.id) || [];
    const other = pickPartner(q.filter((t) => t.p.id !== p.id), learned);
    if (other) {
      remove(other.socket.id);
      const [ra, rb] = rolesFor(other, { learned });
      const b = rooms.createBoard(f, p.channel);
      rooms.seat(b, other.socket, other.p, ra);
      rooms.seat(b, socket, p, rb);
      other.socket.emit('match:found', rooms.foundPayload(b, ra, { waitedMs: Date.now() - other.at }));
      socket.emit('match:found', rooms.foundPayload(b, rb, { waitedMs: 0 }));
      return;
    }

    // 3) 대기열에 올리고 30초를 잰다
    const ticket = { socket, p, learned, at: Date.now(), timer: null };
    ticket.timer = setTimeout(() => handoff(ticket, f), MATCH_WAIT_MS);
    q.push(ticket);
    queues.set(f.id, q);
    socket.emit('match:waiting', { faultId: f.id, waitMs: MATCH_WAIT_MS, queue: q.length });
  }

  // 30초 안에 짝이 없으면: 혼자 자기 손만 고치는 판을 연다
  function handoff(ticket, f) {
    if (remove(ticket.socket.id) == null) return;
    const role = ticket.learned ? 'code' : 'circuit';
    const b = rooms.createBoard(f, ticket.p.channel);
    b.status = 'handoff';
    rooms.seat(b, ticket.socket, ticket.p, role);
    ticket.socket.emit('match:handoff', { ...rooms.foundPayload(b, role, {}), waitedMs: Date.now() - ticket.at });
  }

  function cancel(socket) {
    const fid = remove(socket.id);
    if (fid) socket.emit('match:cancelled', { faultId: fid });
  }

  return { find, cancel, remove, queues };
}
