// game.mjs — 가상의 섬 서버 규칙 (통신과 떨어진 순수 규칙. index.mjs 가 Socket.IO 에 잇는다).
// 서버가 주인인 것: 판 상태 · 누가 무엇을 만지나 · 판정 · 전구와 단계 · 채널 접속자 · 짝 대기열 · 이어 하기 (기획/20 2-1).
// 화면은 '하고 싶은 것'(의도)만 보내고, 서버가 손을 확인해 반영한 뒤 바뀐 부분만 둘에게 보낸다.
//
// emit(to, event, payload): to = { player } | { players: [...] } | { channel } | { all: true } | { allBut: [...] }
import { maskChat } from './safety.mjs';

const ROLES = ['circuit', 'code'];
const other = (r) => (r === 'circuit' ? 'code' : 'circuit');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const WHEEL_LINES = [10, 10, 9, 8, 7, 9, 6, 8, 7, 6, 4, 3];   // 프로토타입/js/data.js 와 같은 처음 값
const QUICK = new Set(['여기!', '내가 할게', '이거 맞아?', '잠깐', '좋아!', '측정기 줘', '측정기 넘겨 줄게', '응, 네가 맞춰 줘', '어디가 이상해?']);

export const REWARD = { contributionPerStar: 10, cellsPerPlay: 30, playsCap: 3 };

export function initialMachines() {
  return {
    wheel: { name: '관람차', stage: 1, progress: WHEEL_LINES.reduce((a, b) => a + b, 0), goal: 120, lines: WHEEL_LINES.slice() },
    coaster: { name: '롤러코스터', stage: 1, progress: 54, goal: 120, signals: [1, 0, 1, 1, 1, 0, 1, 0] },
    harmonia: { name: '하모니아', stage: 1, progress: 41, goal: 120 }
  };
}

export class Game {
  constructor({ faults, emit, now = () => Date.now(), timer = setTimeout, clearTimer = clearTimeout,
    matchWaitMs = 30000, channelCap = 30, todayIds = ['wheel-3-10', 'coaster-2', 'harmonia-1'], store = null } = {}) {
    this.faults = faults;
    this.emit = emit || (() => {});
    this.now = now;
    this.timer = timer;
    this.clearTimer = clearTimer;
    this.matchWaitMs = matchWaitMs;
    this.channelCap = channelCap;
    this.todayIds = todayIds;
    this.store = store;
    this.players = new Map();     // id → { id, name, color, dlsLevel, learned:Set, channel, sessionId, ticket, stats }
    this.channels = new Map();    // 이름 → Set(id)
    this.sessions = new Map();    // id → 판
    this.tickets = [];            // 짝 대기열 [{ pid, faultId, role, knows, at, timer }]
    this.handoffs = [];           // 이어 하기 [{ id, faultId, st, role(채운 쪽), by:{id,name}, at, version }]
    this.machines = initialMachines();
    this.bulbNames = {};          // 'wheel:3:10' → [이름, 이름]
    this.records = [];
    this.chatLog = new Map();     // 채널 → 최근 30개
    this.seq = 0;
  }

  id(prefix) { this.seq += 1; return prefix + this.now().toString(36) + this.seq.toString(36); }
  // 지표 기록은 저장소로 (없으면 버림). 규칙은 기다리지 않는다
  log(kind, data) { if (this.store && this.store.event) this.store.event(kind, data); }

  /* ───────── 접속 · 채널 ───────── */
  join(pid, info = {}) {
    let p = this.players.get(pid);
    if (!p) {
      p = { id: pid, stats: { cells: 1000, contribution: 0, playsToday: 0, records: 0, helped: 0 } };
      this.players.set(pid, p);
    }
    p.name = cleanName(info.name) || p.name || '친구';
    p.color = /^#[0-9a-fA-F]{6}$/.test(info.color || '') ? info.color : (p.color || '#7CC79A');
    p.dlsLevel = Number.isInteger(info.dlsLevel) && info.dlsLevel >= 1 && info.dlsLevel <= 8 ? info.dlsLevel : (p.dlsLevel ?? null);
    p.learned = new Set(Array.isArray(info.learned) ? info.learned.filter((x) => typeof x === 'string').slice(0, 40) : (p.learned ? [...p.learned] : []));
    p.online = true;
    if (!p.channel) p.channel = this.pickChannel();
    this.channels.get(p.channel).add(pid);
    this.presence(p.channel);
    return { me: this.publicPlayer(p), channel: p.channel, snapshot: this.snapshot(p.channel), chat: this.chatLog.get(p.channel) || [] };
  }

  // '이 개념 배웠어요' 표시 · 레벨 (짝 찾기의 레벨 섞기에 쓴다)
  updateProfile(pid, info = {}) {
    const p = this.players.get(pid);
    if (!p) return { ok: false };
    if (Number.isInteger(info.dlsLevel) && info.dlsLevel >= 1 && info.dlsLevel <= 8) p.dlsLevel = info.dlsLevel;
    if (Array.isArray(info.learned)) p.learned = new Set(info.learned.filter((x) => typeof x === 'string' && x.length <= 40).slice(0, 40));
    if (this.store && this.store.saveProfile) this.store.saveProfile({ id: p.id, name: p.name, dlsLevel: p.dlsLevel, learned: [...p.learned] });
    return { ok: true, learned: [...p.learned] };
  }

  pickChannel() {
    let n = 1;
    for (;;) {
      const name = '가상의 섬 ' + n + '채널';
      if (!this.channels.has(name)) this.channels.set(name, new Set());
      if (this.channels.get(name).size < this.channelCap) return name;
      n += 1;
    }
  }

  leave(pid) {
    const p = this.players.get(pid);
    if (!p) return;
    this.cancelMatch(pid, true);
    if (p.sessionId) this.leaveSession(pid, p.sessionId, 'disconnect');
    p.online = false;
    const ch = this.channels.get(p.channel);
    if (ch) { ch.delete(pid); this.presence(p.channel); }
  }

  presence(channel) {
    const ids = [...(this.channels.get(channel) || [])];
    this.emit({ channel }, 'presence', { channel, online: ids.length, total: this.onlineCount(), people: ids.map((id) => this.publicPlayer(this.players.get(id))) });
  }
  onlineCount() { let n = 0; this.players.forEach((p) => { if (p.online) n += 1; }); return n; }

  publicPlayer(p) { return p ? { id: p.id, name: p.name, color: p.color } : null; }

  snapshot() {
    return { machines: clone(this.machines), bulbNames: { ...this.bulbNames }, online: this.onlineCount(), today: this.todayIds.slice() };
  }

  knows(p, fault) {
    if (!fault) return false;
    if (fault.conceptId && p.learned && p.learned.has(fault.conceptId)) return true;
    return typeof p.dlsLevel === 'number' && typeof fault.level === 'number' && p.dlsLevel >= fault.level;
  }

  /* ───────── 짝 찾기 ─────────
     1) 같은 고장의 이어 하기가 있으면 그 판을 이어 받는다 (채운 쪽의 반대 손)
     2) 같은 고장을 기다리는 아이 중 손이 맞는 아이 — 배운 아이 + 아직 안 배운 아이를 먼저 (레벨 섞기)
     3) 없으면 줄을 서고, matchWaitMs 안에 아무도 없으면 match:timeout (화면이 이어 하기를 권한다) */
  findMatch(pid, faultId, role = null) {
    const p = this.players.get(pid);
    const fault = this.faults[faultId];
    if (!p || !fault) return { ok: false, why: 'unknown' };
    if (p.sessionId) return { ok: false, why: 'busy' };
    if (role && !ROLES.includes(role)) role = null;
    this.cancelMatch(pid, true);
    const knows = this.knows(p, fault);
    // 짝 찾기 한 번 = 기록 한 줄 (지표: 30초 안 짝 만남)
    const tid = this.id('t');
    this.log('ticketOpen', { id: tid, pid, name: p.name, faultId, role, knows, at: this.now() });
    const done = (sessionId) => this.log('ticketDone', { id: tid, sessionId, waitedMs: 0, at: this.now() });

    for (const s of this.sessions.values()) {
      if (!s.open || s.solved || s.faultId !== faultId) continue;
      const empty = ROLES.find((r) => !s.seats[r]);
      if (!empty || (role && role !== empty) || this.roleOf(s, pid)) continue;
      s.mixed = s.mixed || this.knows(this.players.get(s.seats[other(empty)]), fault) !== knows;
      this.joinOpenSeat(pid, s);
      done(s.id);
      return { ok: true, sessionId: s.id, live: true };
    }

    const ho = this.handoffs.find((h) => h.faultId === faultId && (!role || role !== h.role) && h.by.id !== pid);
    if (ho) {
      this.handoffs.splice(this.handoffs.indexOf(ho), 1);
      const s = this.openSession(fault, { [ho.role]: null, [other(ho.role)]: pid }, { st: ho.st, from: { ...ho.by, role: ho.role }, version: ho.version, handoffId: ho.id });
      done(s.id);
      return { ok: true, sessionId: s.id, handoff: true };
    }

    const fits = this.tickets.filter((t) => t.faultId === faultId && t.pid !== pid && !(role && t.role && role === t.role));
    if (fits.length) {
      fits.sort((a, b) => ((a.knows !== knows ? 0 : 1) - (b.knows !== knows ? 0 : 1)) || (a.at - b.at));
      const t = fits[0];
      this.removeTicket(t);
      const seats = role ? { [role]: pid, [other(role)]: t.pid } : t.role ? { [t.role]: t.pid, [other(t.role)]: pid } : { circuit: t.pid, code: pid };
      const s = this.openSession(fault, seats, { mixed: t.knows !== knows });
      done(s.id);
      this.log('ticketDone', { id: t.id, sessionId: s.id, waitedMs: this.now() - t.at, at: this.now() });
      return { ok: true, sessionId: s.id };
    }

    const ticket = { id: tid, pid, faultId, role, knows, at: this.now() };
    ticket.timer = this.timer(() => {
      if (!this.tickets.includes(ticket)) return;
      this.removeTicket(ticket);
      this.log('ticketDone', { id: tid, sessionId: null, expired: true, waitedMs: this.matchWaitMs, at: this.now() });
      this.emit({ player: pid }, 'match:timeout', { faultId, waitedMs: this.matchWaitMs });
    }, this.matchWaitMs);
    this.tickets.push(ticket);
    p.ticket = ticket;
    this.emit({ player: pid }, 'match:waiting', { faultId, waitMs: this.matchWaitMs, waiting: this.tickets.filter((x) => x.faultId === faultId).length });
    return { ok: true, waiting: true };
  }

  removeTicket(t) {
    const i = this.tickets.indexOf(t);
    if (i >= 0) this.tickets.splice(i, 1);
    this.clearTimer(t.timer);
    const p = this.players.get(t.pid);
    if (p && p.ticket === t) p.ticket = null;
  }

  cancelMatch(pid, silent) {
    const p = this.players.get(pid);
    if (!p || !p.ticket) return false;
    this.log('ticketDone', { id: p.ticket.id, sessionId: null, cancelled: true, waitedMs: this.now() - p.ticket.at, at: this.now() });
    this.removeTicket(p.ticket);
    if (!silent) this.emit({ player: pid }, 'match:cancelled', {});
    return true;
  }

  /* 혼자 시작: ★1 연습 고장, 또는 짝을 못 만나 '이어 하기'(내 쪽만 고쳐 두기) */
  startAlone(pid, faultId, role) {
    const p = this.players.get(pid);
    const fault = this.faults[faultId];
    if (!p || !fault || p.sessionId) return { ok: false, why: !fault ? 'unknown' : 'busy' };
    role = ROLES.includes(role) ? role : (fault.practice ? 'circuit' : 'code');
    this.cancelMatch(pid, true);
    const s = this.openSession(fault, { [role]: pid, [other(role)]: null }, { alone: true });
    return { ok: true, sessionId: s.id };
  }

  openSession(fault, seats, opt = {}) {
    const s = {
      id: this.id('s'),
      faultId: fault.id, fault,
      seats: { circuit: seats.circuit || null, code: seats.code || null },
      credit: [],                                  // 이 판을 고친 사람 (이어 하기면 앞사람도)
      st: opt.st ? clone(opt.st) : fault.fresh(),
      version: opt.version || 0,
      ready: { circuit: false, code: false },
      attempts: 0, rounds: [],
      meter: seats.circuit || seats.code,          // 측정기는 하나 — 처음엔 회로 손이 든다
      openedAt: this.now(),
      solved: false, mixed: !!opt.mixed, from: opt.from || null, alone: !!opt.alone, touched: {}, handoffId: opt.handoffId || null,
      channel: (this.players.get(seats.circuit || seats.code) || {}).channel || null,
      open: !!opt.alone                            // 빈 자리가 열려 있나 (같은 고장을 찾는 아이가 들어올 수 있다)
    };
    if (opt.from) s.credit.push(opt.from);
    this.sessions.set(s.id, s);
    this.log('sessionOpen', { s, people: ROLES.filter((r) => s.seats[r]).map((r) => { const q = this.players.get(s.seats[r]); return { id: q.id, name: q.name, dlsLevel: q.dlsLevel, role: r }; }) });
    for (const r of ROLES) {
      const pid = s.seats[r];
      if (!pid) continue;
      const p = this.players.get(pid);
      p.sessionId = s.id;
      this.cancelMatch(pid, true);
      const mate = s.seats[other(r)] ? this.publicPlayer(this.players.get(s.seats[other(r)])) : null;
      this.emit({ player: pid }, 'match:found', {
        sessionId: s.id, faultId: fault.id, role: r, partner: mate, st: s.st, v: s.version,
        meter: s.meter === pid ? 'me' : 'them', handoff: opt.from ? { from: opt.from.name } : null, alone: !mate, mixed: s.mixed
      });
    }
    return s;
  }

  roleOf(s, pid) { return s.seats.circuit === pid ? 'circuit' : s.seats.code === pid ? 'code' : null; }
  sessionPlayers(s) { return ROLES.map((r) => s.seats[r]).filter(Boolean); }
  getSession(pid, sessionId) {
    const s = this.sessions.get(sessionId);
    if (!s || !this.roleOf(s, pid)) return null;
    return s;
  }

  /* ───────── 판 바꾸기: 자기 손 칸만, 고를 수 있는 값만 ───────── */
  intent(pid, sessionId, key, value) {
    const s = this.getSession(pid, sessionId);
    if (!s) return { ok: false, why: 'no-session' };
    if (s.solved || s.testing) return { ok: false, why: 'locked' };
    const role = this.roleOf(s, pid);
    const f = s.fault;
    if (!f.options[key]) return { ok: false, why: 'not-editable' };
    if (f.owners[key] !== role) return { ok: false, why: 'not-your-hand' };
    if (!f.options[key].some((v) => same(v, value))) return { ok: false, why: 'bad-value' };
    if (same(s.st[key], value)) return { ok: true, same: true };
    s.st[key] = value;
    s.version += 1;
    s.touched[role] = true;
    const wasReady = s.ready.circuit || s.ready.code;
    s.ready = { circuit: false, code: false };
    this.emit({ players: this.sessionPlayers(s) }, 'board:patch', { sessionId, key, value, by: role, v: s.version, readyReset: wasReady });
    return { ok: true, v: s.version };
  }

  setReady(pid, sessionId, on) {
    const s = this.getSession(pid, sessionId);
    if (!s || s.solved || s.testing) return { ok: false };
    s.ready[this.roleOf(s, pid)] = !!on;
    this.emit({ players: this.sessionPlayers(s) }, 'board:ready', { sessionId, ready: { ...s.ready } });
    return { ok: true };
  }

  canTest(s) {
    const filled = ROLES.filter((r) => s.seats[r]);
    if (!filled.length || s.solved || s.testing) return false;
    // 둘이 해야 하는 판은 둘 다 있어야. 단 ★1 연습, 이어 받은 판(앞사람이 자기 쪽을 해 두고 갔다)은 혼자도 시험한다
    if (filled.length < 2 && !s.fault.practice && !s.from) return false;
    return filled.every((r) => s.ready[r]);
  }

  test(pid, sessionId) {
    const s = this.getSession(pid, sessionId);
    if (!s) return { ok: false, why: 'no-session' };
    if (!this.canTest(s)) return { ok: false, why: 'not-ready' };
    s.attempts += 1;
    const result = s.fault.run(s.st);
    const line = s.fault.logLine(s.st, s.attempts, result);
    s.rounds.push({ n: s.attempts, pass: result.pass, why: result.why, text: line });
    s.ready = { circuit: false, code: false };
    let solved = null;
    if (result.pass) solved = this.solve(s);
    this.emit({ players: this.sessionPlayers(s) }, 'board:result', { sessionId, round: s.attempts, result, line, solved });
    return { ok: true, pass: result.pass };
  }

  /* 통과: 전구 하나 · 두 사람 이름 · 기여도 — 모두의 섬에 */
  solve(s) {
    s.solved = true;
    const f = s.fault;
    const names = [];
    const people = [];
    for (const r of ROLES) { const p = this.players.get(s.seats[r]); if (p) { names.push(p.name); people.push({ p, role: r }); } }
    s.credit.forEach((c) => { if (!names.includes(c.name)) names.push(c.name); });
    const m = this.machines[f.machine];
    let target = null;
    if (f.machine === 'wheel' && m.stage === 1) {
      target = nextBulb(m, { line: f.line, bulb: f.bulb });
      if (target) {
        m.lines[target.line - 1] = Math.min(10, m.lines[target.line - 1] + 1);
        this.bulbNames['wheel:' + target.line + ':' + target.bulb] = names.slice(0, 2);
        m.progress = m.lines.reduce((a, b) => a + b, 0);
      }
    } else {
      m.progress = Math.min(m.goal, m.progress + 1);
      if (f.machine === 'coaster') {
        const i = nextSignal(m, f.signal != null ? f.signal - 1 : null);
        if (i >= 0) { m.signals[i] = 1; target = { index: i }; }
      }
    }
    let stageUp = null;
    if (m.progress >= m.goal && m.stage < 4) {
      m.stage += 1; stageUp = m.stage;
      m.progress = 0;
      if (m.lines) m.lines = m.lines.map(() => 0);
    }
    const seconds = Math.max(1, Math.round((this.now() - s.openedAt) / 1000));
    const record = { id: this.id('r'), faultId: f.id, machine: f.machine, names, star: f.star, attempts: s.attempts, seconds,
      concepts: f.concepts || [], conceptId: f.conceptId || null, target, at: this.now(), mixed: s.mixed, handoff: !!s.from };
    this.records.push(record);
    // 보상: 하루 3판까지만 (과몰입 막기). 레벨 섞기로 짝지어 배운 쪽이 도왔으면 '도우미' 한 번
    const rewards = [];
    for (const { p, role } of people) {
      const st = p.stats;
      const capOk = st.playsToday < REWARD.playsCap;
      if (capOk) { st.playsToday += 1; st.cells += REWARD.cellsPerPlay; st.contribution += REWARD.contributionPerStar * f.star; }
      st.records += 1;
      const helper = s.mixed && this.knows(p, f);
      if (helper) st.helped += 1;
      rewards.push({ id: p.id, name: p.name, dlsLevel: p.dlsLevel, role, capOk, helper });
      this.emit({ player: p.id }, 'player:reward', { faultId: f.id, capOk, helper, stats: { ...st } });
    }
    s.credit.forEach((c) => { if (!rewards.some((r) => r.id === c.id)) rewards.push({ id: c.id, name: c.name, role: c.role, capOk: false, helper: false, credit: true }); });
    if (this.store && this.store.saveRecord) this.store.saveRecord(record, s, rewards);
    const payload = { machine: f.machine, faultId: f.id, target, names, machines: clone(this.machines), stageUp };
    // 고친 두 사람은 자기 화면의 통과 연출이 전구를 켠다 — 나머지 모두에게만 알린다
    this.emit({ allBut: this.sessionPlayers(s) }, 'island:bulb', payload);
    for (const pid of this.sessionPlayers(s)) { const p = this.players.get(pid); if (p) p.sessionId = null; }
    this.sessions.delete(s.id);
    return { target, names, stageUp, machines: payload.machines, record: record.id };
  }

  /* ───────── 측정기 · 가리키기 · 빠른 말 ───────── */
  measure(pid, sessionId, point) {
    const s = this.getSession(pid, sessionId);
    if (!s || s.meter !== pid || typeof point !== 'string' || point.length > 24) return { ok: false };
    const m = s.fault.measure(s.st, point);
    this.emit({ players: this.sessionPlayers(s) }, 'meter:reading', { sessionId, by: this.roleOf(s, pid), point, m });
    return { ok: true, m };
  }
  giveMeter(pid, sessionId) {
    const s = this.getSession(pid, sessionId);
    if (!s || s.meter !== pid) return { ok: false };
    const to = s.seats[other(this.roleOf(s, pid))];
    if (!to) return { ok: false };
    s.meter = to;
    this.emit({ players: this.sessionPlayers(s) }, 'meter:holder', { sessionId, holder: this.roleOf(s, to) });
    return { ok: true };
  }
  askMeter(pid, sessionId) {
    const s = this.getSession(pid, sessionId);
    if (!s || s.meter === pid) return { ok: false };
    this.emit({ player: s.meter }, 'meter:asked', { sessionId });
    return { ok: true };
  }
  point(pid, sessionId, k) {
    const s = this.getSession(pid, sessionId);
    if (!s || typeof k !== 'string' || k.length > 32) return { ok: false };
    const to = s.seats[other(this.roleOf(s, pid))];
    if (to) this.emit({ player: to }, 'point', { sessionId, k, by: this.roleOf(s, pid) });
    return { ok: true };
  }
  quick(pid, sessionId, text) {
    const s = this.getSession(pid, sessionId);
    const p = this.players.get(pid);
    if (!s || !p) return { ok: false };
    // 정해진 빠른 말 + 고장 데이터의 상황 문장만 지나간다. 나머지는 채팅으로(가림 규칙)
    const allowed = new Set(QUICK);
    Object.values(s.fault.asks || {}).forEach((a) => a && a.chip && allowed.add(a.chip));
    const ok = typeof text === 'string' && text.length <= 40 && allowed.has(text);
    const out = ok ? text : maskChat(text).text;
    const to = s.seats[other(this.roleOf(s, pid))];
    if (to) this.emit({ player: to }, 'chat:post', { from: p.name, fromId: p.id, text: out, kind: ok ? 'quick' : 'chat' });
    return { ok: true, quick: ok };
  }

  /* ───────── 채널 채팅 (가림) · 신고 ───────── */
  chat(pid, text) {
    const p = this.players.get(pid);
    if (!p) return { ok: false };
    const m = maskChat(text);
    if (!m.text) return { ok: false };
    const msg = { id: this.id('m'), from: p.name, fromId: p.id, text: m.text, kind: 'chat', masked: m.masked, at: this.now() };
    const log = this.chatLog.get(p.channel) || [];
    log.push(msg); if (log.length > 30) log.shift();
    this.chatLog.set(p.channel, log);
    if (this.store && this.store.saveChat) this.store.saveChat(msg, p.channel);
    this.emit({ channel: p.channel }, 'chat:post', msg);
    return { ok: true, masked: m.masked, text: m.text };
  }
  // [도와줘]: 점검대에 앉아 짝을 찾는다고 채널에 알린다 (화면은 '가 보기' 단추를 단다)
  helpAsk(pid, faultId) {
    const p = this.players.get(pid);
    const f = this.faults[faultId];
    if (!p || !f) return { ok: false };
    const names = { wheel: '관람차', coaster: '롤러코스터', harmonia: '하모니아' };
    this.emit({ channel: p.channel }, 'chat:post', { id: this.id('m'), from: p.name, fromId: p.id, text: names[f.machine] + ' 점검대에서 같이 고칠 사람!', kind: 'help', machine: f.machine, faultId, at: this.now() });
    return { ok: true };
  }
  report(pid, targetId, messageId, reason) {
    const r = { id: this.id('rep'), by: pid, target: String(targetId || ''), messageId: messageId ? String(messageId) : null, reason: String(reason || '').slice(0, 40), at: this.now() };
    if (this.store && this.store.saveReport) this.store.saveReport(r);
    (this.reports = this.reports || []).push(r);
    return { ok: true, id: r.id };
  }

  /* ───────── 일어나기 · 이어 하기 ─────────
     짝이 나가면 남은 아이는 계속 고칠 수 있고, 새 짝 찾기를 누르면 그 판에 새 짝이 들어온다.
     혼자 남은 판에서 일어나면, 고쳐 둔 게 있을 때만 '이어 하기'로 남겨 다음 아이가 이어 받는다. */
  leaveSession(pid, sessionId, why = 'leave') {
    const s = this.sessions.get(sessionId);
    const p = this.players.get(pid);
    if (!s || !p) return { ok: false };
    const role = this.roleOf(s, pid);
    if (!role) return { ok: false };
    s.seats[role] = null;
    s.ready = { circuit: false, code: false };
    p.sessionId = null;
    const left = s.seats[other(role)];
    if (!s.solved && s.touched[role]) s.credit.push({ id: p.id, name: p.name, role });
    if (left) {
      if (s.meter === pid) s.meter = left;
      s.open = !s.solved;
      this.emit({ player: left }, 'partner:left', { sessionId, name: p.name, why, meter: 'me' });
      return { ok: true, kept: 'partner' };
    }
    this.sessions.delete(s.id);
    if (!s.solved) this.log('sessionClose', { s, outcome: s.touched[role] || s.from ? 'handoff' : 'left', at: this.now() });
    if (!s.solved && (s.touched[role] || s.from)) {
      const ho = { id: this.id('h'), faultId: s.faultId, st: clone(s.st), role, by: { id: p.id, name: p.name }, at: this.now(), version: s.version };
      this.handoffs.push(ho);
      if (this.store && this.store.saveHandoff) this.store.saveHandoff(ho);
      return { ok: true, kept: 'handoff', handoffId: ho.id };
    }
    return { ok: true, kept: null };
  }

  // 빈 자리에 새 짝 들이기: 혼자 시작한 판 · 짝이 나간 판은 열려 있어 같은 고장을 찾는 아이가 들어온다
  joinOpenSeat(pid, s) {
    const empty = ROLES.find((r) => !s.seats[r]);
    if (!empty) return null;
    s.seats[empty] = pid;
    s.open = false;
    s.ready = { circuit: false, code: false };
    const p = this.players.get(pid);
    p.sessionId = s.id;
    this.log('seatJoin', { s, person: { id: p.id, name: p.name, dlsLevel: p.dlsLevel, role: empty } });
    const mateId = s.seats[other(empty)];
    const mate = this.players.get(mateId);
    this.emit({ player: pid }, 'match:found', {
      sessionId: s.id, faultId: s.faultId, role: empty, partner: this.publicPlayer(mate), st: s.st, v: s.version,
      meter: s.meter === pid ? 'me' : 'them', handoff: { from: mate.name, live: true }, alone: false, mixed: s.mixed
    });
    this.emit({ player: mateId }, 'partner:joined', { sessionId: s.id, partner: this.publicPlayer(p), role: empty });
    return s;
  }
}

/* 프로토타입/js/main.js 의 nextBulb · nextSignal 과 같은 규칙 */
export function nextBulb(w, prefer) {
  if (prefer && prefer.line && prefer.bulb && w.lines[prefer.line - 1] === prefer.bulb - 1) return { line: prefer.line, bulb: prefer.bulb };
  let best = -1, li = -1;
  w.lines.forEach((n, i) => { if (n < 10 && n > best) { best = n; li = i; } });
  if (li < 0) return null;
  return { line: li + 1, bulb: best + 1 };
}
export function nextSignal(c, prefer) {
  if (prefer != null && c.signals[prefer] === 0) return prefer;
  return c.signals.indexOf(0);
}

function cleanName(n) {
  if (typeof n !== 'string') return '';
  const t = n.replace(/[^가-힣A-Za-z0-9 ]/g, '').trim().slice(0, 8);
  return t;
}
function clone(o) { return JSON.parse(JSON.stringify(o)); }
