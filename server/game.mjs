// game.mjs — 가상의 섬 서버 규칙 (통신과 떨어진 순수 규칙. index.mjs 가 Socket.IO 에 잇는다).
// 서버가 주인인 것: 판 상태 · 누가 무엇을 만지나 · 판정 · 전구와 단계 · 채널 접속자 · 짝 대기열 · 이어 하기 (기획/20 2-1).
// 화면은 '하고 싶은 것'(의도)만 보내고, 서버가 손을 확인해 반영한 뒤 바뀐 부분만 둘에게 보낸다.
//
// emit(to, event, payload): to = { player } | { players: [...] } | { channel } | { all: true } | { allBut: [...] }
//
// 능력치 · 등급 (기획/24): 아이는 분야 4칸(M 메이킹 · C 컴퓨팅 · I AI · D 디지털)의 경험치를 가진다.
// 판의 자리마다 분야가 있고(고장 JSON 의 fields), 고치면 그 자리 분야만 오른다. 등급 S·A·B 는 그 사람이 연 힌트 수로 정한다.
// 숫자는 모두 프로토타입/faults/rules.json 한 곳 — 화면도 같은 파일(DL.RULES)을 읽는다.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { maskChat } from './safety.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const RULES = JSON.parse(readFileSync(resolve(HERE, '..', '프로토타입', 'faults', 'rules.json'), 'utf8'));

const ROLES = ['circuit', 'code'];
const FIELDS = ['M', 'C', 'I', 'D'];
const DEFAULT_FIELDS = { circuit: 'M', code: 'C' };
const XP_SEED_MAX = 5000;   // 시연용 처음 경험치 상한
const other = (r) => (r === 'circuit' ? 'code' : 'circuit');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const WHEEL_LINES = [10, 10, 9, 8, 7, 9, 6, 8, 7, 6, 4, 3];   // 프로토타입/js/data.js 와 같은 처음 값
const QUICK = new Set(['여기!', '내가 할게', '이거 맞아?', '잠깐', '좋아!', '측정기 줘', '측정기 넘겨 줄게', '응, 네가 맞춰 줘', '어디가 이상해?']);

export const REWARD = { contributionPerStar: 10, cellsPerPlay: RULES.cellsPerPlay, playsCap: RULES.playsCap };

/* 규칙 숫자로 하는 계산 — 서버 규칙과 시험이 같이 쓴다 */
export function levelOf(xp, rules = RULES) { return 1 + Math.floor(Math.max(0, xp || 0) / rules.xpPerLevel); }
export function gradeOf(hints, rules = RULES) {
  const n = Math.max(0, hints || 0);
  if (n <= rules.grades.S.maxHint) return 'S';
  if (n <= rules.grades.A.maxHint) return 'A';
  return 'B';
}
export function betterGrade(a, b, rules = RULES) {
  if (!a) return b || null;
  if (!b) return a;
  return rules.grades[b].rank > rules.grades[a].rank ? b : a;
}
function emptyXp() { return { M: 0, C: 0, I: 0, D: 0 }; }
function seedXp(x) {
  const out = emptyXp();
  if (!x || typeof x !== 'object') return out;
  for (const k of FIELDS) {
    const v = Number(x[k]);
    if (Number.isFinite(v)) out[k] = Math.max(0, Math.min(XP_SEED_MAX, Math.round(v)));
  }
  return out;
}

export function initialMachines() {
  return {
    wheel: { name: '관람차', stage: 1, progress: WHEEL_LINES.reduce((a, b) => a + b, 0), goal: 120, lines: WHEEL_LINES.slice() },
    coaster: { name: '롤러코스터', stage: 1, progress: 54, goal: 120, signals: [1, 0, 1, 1, 1, 0, 1, 0] },
    harmonia: { name: '하모니아', stage: 1, progress: 41, goal: 120 },
    sign: { name: '전광판', stage: 1, progress: 63, goal: 120 }
  };
}

export class Game {
  constructor({ faults, emit, now = () => Date.now(), timer = setTimeout, clearTimer = clearTimeout,
    matchWaitMs = 30000, channelCap = 30, todayIds = ['wheel-3-10', 'coaster-2', 'harmonia-1'], store = null, rules = RULES } = {}) {
    this.faults = faults;
    this.rules = rules;
    this.emit = emit || (() => {});
    this.now = now;
    this.timer = timer;
    this.clearTimer = clearTimer;
    this.matchWaitMs = matchWaitMs;
    this.channelCap = channelCap;
    this.todayIds = todayIds;
    this.store = store;
    this.players = new Map();     // id → { id, name, color, channel, sessionId, ticket, stats: { cells, xp:{M,C,I,D}, shards, best, … } }
    this.channels = new Map();    // 이름 → Set(id)
    this.sessions = new Map();    // id → 판
    this.tickets = [];            // 짝 대기열 [{ pid, faultId, role, at, timer }]
    this.handoffs = [];           // 이어 하기 [{ id, faultId, st, role(채운 쪽), by:{id,name}, at, version }]
    this.machines = initialMachines();
    this.bulbNames = {};          // 'wheel:3:10' → [이름, 이름]
    this.bulbGrades = {};         // 'wheel:3:10' → 'S' | 'A' | 'B' (전구 빛. 내려가지 않는다)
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
      // 처음 온 아이: 능력치 0. 시연은 접속할 때 xp 를 실어 보내 처음 값을 정할 수 있다 (한 번만, 0~5000)
      p = { id: pid, stats: { cells: 1000, contribution: 0, playsToday: 0, records: 0, helped: 0, xp: seedXp(info.xp), shards: 0, best: {} } };
      this.players.set(pid, p);
    }
    p.name = cleanName(info.name) || p.name || '친구';
    p.color = /^#[0-9a-fA-F]{6}$/.test(info.color || '') ? info.color : (p.color || '#7CC79A');
    p.online = true;
    if (!p.channel) p.channel = this.pickChannel();
    this.channels.get(p.channel).add(pid);
    this.presence(p.channel);
    return { me: this.publicPlayer(p), channel: p.channel, snapshot: this.snapshot(p.channel), chat: this.chatLog.get(p.channel) || [], stats: clone(p.stats) };
  }

  /* ───────── 능력치 ───────── */
  fieldOf(fault, role) { return ((fault && fault.fields) || DEFAULT_FIELDS)[role]; }
  level(p, field) { return p ? levelOf(p.stats.xp[field], this.rules) : 1; }
  needLevel(fault) { return this.rules.starLevel[String(fault.star)] || 1; }
  // 이 아이가 앉을 수 있는 자리: 그 자리 분야 레벨 ≥ 별에 맞는 레벨 (★1 은 누구나)
  seatsFor(p, fault) {
    const need = this.needLevel(fault);
    return ROLES.filter((r) => this.level(p, this.fieldOf(fault, r)) >= need);
  }
  levelRefusal(p, fault, role) {
    const need = this.needLevel(fault);
    // 어느 자리를 원했는지 모르면, 더 가까운 분야를 알려 준다
    const r = role || ROLES.slice().sort((a, b) => this.level(p, this.fieldOf(fault, b)) - this.level(p, this.fieldOf(fault, a)))[0];
    return { ok: false, why: 'level', need, field: this.fieldOf(fault, r) };
  }
  // 도우미: 그 판에서 내 자리 분야 레벨 ≥ helperLevel 이고, 짝은 그 분야가 아직 낮을 때
  isHelper(p, mate, fault, role) {
    if (!p || !mate) return false;
    const f = this.fieldOf(fault, role);
    return this.level(p, f) >= this.rules.helperLevel && this.level(mate, f) < this.rules.helperLevel;
  }
  // 이렇게 앉으면 도우미가 생기나 (짝 찾기에서 먼저 묶는다)
  helperPair(seats, fault) {
    const c = this.players.get(seats.circuit), k = this.players.get(seats.code);
    return this.isHelper(c, k, fault, 'circuit') || this.isHelper(k, c, fault, 'code');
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
    return { machines: clone(this.machines), bulbNames: { ...this.bulbNames }, bulbGrades: { ...this.bulbGrades }, online: this.onlineCount(), today: this.todayIds.slice() };
  }

  /* ───────── 짝 찾기 ─────────
     0) 자리 조건: 그 자리 분야 레벨이 모자라면 앉지 못한다 ({ok:false, why:'level', need, field})
     1) 같은 고장의 이어 하기가 있으면 그 판을 이어 받는다 (채운 쪽의 반대 손)
     2) 같은 고장을 기다리는 아이 중 손이 맞는 아이 — 도우미가 생기는 짝을 먼저 (한쪽이 그 자리 분야 Lv.5↑, 다른 쪽은 아직 낮음)
     3) 없으면 줄을 서고, matchWaitMs 안에 아무도 없으면 match:timeout (화면이 이어 하기를 권한다) */
  findMatch(pid, faultId, role = null) {
    const p = this.players.get(pid);
    const fault = this.faults[faultId];
    if (!p || !fault) return { ok: false, why: 'unknown' };
    if (p.sessionId) return { ok: false, why: 'busy' };
    if (role && !ROLES.includes(role)) role = null;
    const can = this.seatsFor(p, fault);
    if (role ? !can.includes(role) : !can.length) return this.levelRefusal(p, fault, role);
    if (!role && can.length === 1) role = can[0];   // 한 자리만 앉을 수 있으면 그 자리로
    this.cancelMatch(pid, true);
    // 짝 찾기 한 번 = 기록 한 줄 (지표: 30초 안 짝 만남)
    const tid = this.id('t');
    this.log('ticketOpen', { id: tid, pid, name: p.name, faultId, role, at: this.now() });
    const done = (sessionId) => this.log('ticketDone', { id: tid, sessionId, waitedMs: 0, at: this.now() });

    for (const s of this.sessions.values()) {
      if (!s.open || s.solved || s.faultId !== faultId) continue;
      const empty = ROLES.find((r) => !s.seats[r]);
      if (!empty || (role && role !== empty) || this.roleOf(s, pid)) continue;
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

    const seatsWith = (t) => (role ? { [role]: pid, [other(role)]: t.pid } : t.role ? { [t.role]: t.pid, [other(t.role)]: pid } : { circuit: t.pid, code: pid });
    const fits = this.tickets.filter((t) => t.faultId === faultId && t.pid !== pid && !(role && t.role && role === t.role))
      .map((t) => ({ t, seats: seatsWith(t) }))
      .map((x) => ({ ...x, helper: this.helperPair(x.seats, fault) }));
    if (fits.length) {
      // 도우미가 생기는 짝을 먼저, 같으면 먼저 온 아이
      fits.sort((a, b) => ((a.helper ? 0 : 1) - (b.helper ? 0 : 1)) || (a.t.at - b.t.at));
      const { t, seats } = fits[0];
      this.removeTicket(t);
      const s = this.openSession(fault, seats);
      done(s.id);
      this.log('ticketDone', { id: t.id, sessionId: s.id, waitedMs: this.now() - t.at, at: this.now() });
      return { ok: true, sessionId: s.id };
    }

    const ticket = { id: tid, pid, faultId, role, at: this.now() };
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
    const can = this.seatsFor(p, fault);
    if (ROLES.includes(role) ? !can.includes(role) : !can.length) return this.levelRefusal(p, fault, ROLES.includes(role) ? role : null);
    role = ROLES.includes(role) ? role : (fault.practice && can.includes('circuit') ? 'circuit' : can.includes('code') ? 'code' : can[0]);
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
      hints: { circuit: 0, code: 0 },              // 자리마다 연 힌트 수 (등급 S·A·B 는 사람마다 따로)
      attempts: 0, rounds: [],
      meter: seats.circuit || seats.code,          // 측정기는 하나 — 처음엔 회로 손이 든다
      openedAt: this.now(),
      solved: false, helperPair: this.helperPair(seats, fault), from: opt.from || null, alone: !!opt.alone, touched: {}, handoffId: opt.handoffId || null,
      channel: (this.players.get(seats.circuit || seats.code) || {}).channel || null,
      open: !!opt.alone                            // 빈 자리가 열려 있나 (같은 고장을 찾는 아이가 들어올 수 있다)
    };
    if (opt.from) s.credit.push(opt.from);
    this.sessions.set(s.id, s);
    this.log('sessionOpen', { s, people: ROLES.filter((r) => s.seats[r]).map((r) => { const q = this.players.get(s.seats[r]); return { id: q.id, name: q.name, role: r }; }) });
    for (const r of ROLES) {
      const pid = s.seats[r];
      if (!pid) continue;
      const p = this.players.get(pid);
      p.sessionId = s.id;
      this.cancelMatch(pid, true);
      const mate = s.seats[other(r)] ? this.publicPlayer(this.players.get(s.seats[other(r)])) : null;
      this.emit({ player: pid }, 'match:found', {
        sessionId: s.id, faultId: fault.id, role: r, partner: mate, st: s.st, v: s.version,
        meter: s.meter === pid ? 'me' : 'them', handoff: opt.from ? { from: opt.from.name } : null, alone: !mate, helperPair: s.helperPair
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

  // 힌트: 화면이 '지금까지 연 힌트 수'(0~3)를 알린다. 자리마다 가장 큰 값만 남는다 (줄여서 등급을 올릴 수 없다)
  hint(pid, sessionId, n) {
    const s = this.getSession(pid, sessionId);
    if (!s) return { ok: false, why: 'no-session' };
    if (s.solved) return { ok: false, why: 'locked' };
    if (!Number.isInteger(n) || n < 0) return { ok: false, why: 'bad-value' };
    const role = this.roleOf(s, pid);
    s.hints[role] = Math.max(s.hints[role], Math.min(n, this.rules.grades.B.maxHint));
    return { ok: true, n: s.hints[role], grade: gradeOf(s.hints[role], this.rules) };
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

  /* 통과: 전구 하나 · 두 사람 이름 · 등급 빛 · 능력치 — 모두의 섬에 */
  solve(s) {
    s.solved = true;
    const f = s.fault;
    const R = this.rules;
    const names = [];
    const people = [];
    for (const r of ROLES) {
      const p = this.players.get(s.seats[r]);
      if (p) { names.push(p.name); people.push({ p, role: r, grade: gradeOf(s.hints[r], R), hints: s.hints[r] }); }
    }
    s.credit.forEach((c) => { if (!names.includes(c.name)) names.push(c.name); });
    // 전구 빛 = 고친 두 사람 중 더 높은 등급
    const grade = people.reduce((g, x) => betterGrade(g, x.grade, R), null) || 'B';
    const m = this.machines[f.machine];
    let target = null;
    let upgrade = false;
    let lit = grade;   // 섬에 보이는 빛 (관람차는 그 전구의 등급)
    if (f.machine === 'wheel' && m.stage === 1) {
      const key = (t) => 'wheel:' + t.line + ':' + t.bulb;
      const prefer = f.line && f.bulb ? { line: f.line, bulb: f.bulb } : null;
      const had = prefer && m.lines[prefer.line - 1] >= prefer.bulb ? this.bulbGrades[key(prefer)] : null;
      if (had && R.grades[grade].rank > R.grades[had].rank) {
        // 이미 켜진 전구를 더 높은 등급으로 다시 고쳤다: 새 전구 대신 그 전구의 빛을 올린다
        target = prefer;
        upgrade = true;
      } else {
        target = nextBulb(m, prefer);
        if (target) {
          m.lines[target.line - 1] = Math.min(10, m.lines[target.line - 1] + 1);
          m.progress = m.lines.reduce((a, b) => a + b, 0);
        }
      }
      if (target) {
        this.bulbNames[key(target)] = names.slice(0, 2);
        this.bulbGrades[key(target)] = betterGrade(this.bulbGrades[key(target)], grade, R);   // 내려가지 않는다
        lit = this.bulbGrades[key(target)];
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
      if (m.lines) {
        m.lines = m.lines.map(() => 0);
        // 새 단계는 빈 관람차: 앞 단계 전구 빛은 지운다
        Object.keys(this.bulbGrades).forEach((k) => { if (k.startsWith(f.machine + ':')) delete this.bulbGrades[k]; });
      }
    }
    const seconds = Math.max(1, Math.round((this.now() - s.openedAt) / 1000));
    const record = { id: this.id('r'), faultId: f.id, machine: f.machine, names, star: f.star, attempts: s.attempts, seconds,
      concepts: f.concepts || [], conceptId: f.conceptId || null, target, upgrade, grade, at: this.now(), handoff: !!s.from };
    this.records.push(record);
    // 보상: 셀은 하루 3판까지만 (과몰입 막기). 경험치 · 빛 조각 · 등급 기록은 제한 없음 (기획/24 3절)
    // 도우미는 판을 시작할 때의 레벨로 본다 (이번 판 경험치로 바뀌기 전)
    const helpers = people.map(({ p, role }) => this.isHelper(p, this.players.get(s.seats[other(role)]), f, role));
    const rewards = [];
    people.forEach(({ p, role, grade: g, hints }, i) => {
      const st = p.stats;
      const capOk = st.playsToday < REWARD.playsCap;
      if (capOk) { st.playsToday += 1; st.cells += REWARD.cellsPerPlay; st.contribution += REWARD.contributionPerStar * f.star; }
      st.records += 1;
      const helper = helpers[i];
      if (helper) st.helped += 1;
      const field = this.fieldOf(f, role);
      const before = levelOf(st.xp[field], R);
      const xpGain = R.grades[g].xp * f.star;
      st.xp[field] += xpGain;
      const levelUp = levelOf(st.xp[field], R) > before;
      const shards = R.grades[g].shards;
      st.shards += shards;
      st.best[f.id] = betterGrade(st.best[f.id], g, R);
      rewards.push({ id: p.id, name: p.name, role, capOk, helper, grade: g, hints, field, xpGain, xpTotal: st.xp[field], shards, shardsTotal: st.shards });
      this.emit({ player: p.id }, 'player:reward', { faultId: f.id, capOk, helper, grade: g, field, xpGain, levelUp, stats: clone(st) });
    });
    s.credit.forEach((c) => { if (!rewards.some((r) => r.id === c.id)) rewards.push({ id: c.id, name: c.name, role: c.role, capOk: false, helper: false, credit: true }); });
    if (this.store && this.store.saveRecord) this.store.saveRecord(record, s, rewards);
    const payload = { machine: f.machine, faultId: f.id, target, names, grade: lit, upgrade, machines: clone(this.machines), stageUp };
    // 고친 두 사람은 자기 화면의 통과 연출이 전구를 켠다 — 나머지 모두에게만 알린다
    this.emit({ allBut: this.sessionPlayers(s) }, 'island:bulb', payload);
    for (const pid of this.sessionPlayers(s)) { const p = this.players.get(pid); if (p) p.sessionId = null; }
    this.sessions.delete(s.id);
    return { target, names, grade: payload.grade, upgrade, stageUp, machines: payload.machines, record: record.id };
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
    const names = { wheel: '관람차', coaster: '롤러코스터', harmonia: '하모니아', sign: '전광판' };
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
    const p = this.players.get(pid);
    if (!this.seatsFor(p, s.fault).includes(empty)) return null;   // 자리 조건 (findMatch 가 먼저 거른다)
    s.seats[empty] = pid;
    s.open = false;
    s.ready = { circuit: false, code: false };
    s.hints[empty] = 0;                       // 새 사람은 힌트 0개부터
    s.helperPair = this.helperPair(s.seats, s.fault);
    p.sessionId = s.id;
    this.log('seatJoin', { s, person: { id: p.id, name: p.name, role: empty } });
    const mateId = s.seats[other(empty)];
    const mate = this.players.get(mateId);
    this.emit({ player: pid }, 'match:found', {
      sessionId: s.id, faultId: s.faultId, role: empty, partner: this.publicPlayer(mate), st: s.st, v: s.version,
      meter: s.meter === pid ? 'me' : 'them', handoff: { from: mate.name, live: true }, alone: false, helperPair: s.helperPair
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
