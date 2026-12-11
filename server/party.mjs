// party.mjs — 월드 보스 토벌 '진짜 파티' 방 규칙 (기획/28 D · 영균 12/4 "파티는 진짜 사람도 되게, 기본은 봇").
// 통신과 떨어진 순수 규칙. index.mjs 가 Socket.IO 에 잇는다 (game.mjs 와 같은 짜임).
//
// 누가 무엇의 주인인가 (파티장 중계):
//   서버 = 방 · 자리 · 파티장만 안다. 토벌 규칙(raid-core.js)은 서버에서 돌리지 않는다.
//   파티장 브라우저 = 토벌 판의 주인. raid-core 를 돌리고, 친구들의 명령을 받아 R.order(st, 자리, 명령)로 넣고, 짧은 상태(snapshot)를 1초에 15번 보낸다.
//   친구 브라우저 = 판을 돌리지 않는다. 명령만 보내고, 받은 상태를 그린다.
//   빈자리 = 파티장 판의 봇. 친구가 나가면 그 자리도 봇이 이어 받는다. 파티장이 나가면 판이 끝난다("파티장이 나갔어요").
//
// emit(to, event, payload): to = { player } | { players: [...] }
// 자리 0 = 파티장. 자리 번호 = 파티장 판의 st.players 번호. pid = 공개 id(index.mjs publicId — 비밀 토큰이 아님).
//
// 안전(Codex 12/5 D 검수): 처음 만난 아이끼리 묶이므로
//   · 파티장이 보내는 상태는 서버가 다시 만든다(cleanSnap): 숫자 · 정해진 낱말(사건 종류 · 스킬 · 공격 · 모양)만 지나가고 글은 하나도 안 지나간다.
//     봇 말풍선은 글 대신 번호(raid-core SAYS) — 파티장이 친구 머리 위에 아무 글(번호 · 링크)을 띄울 수 없다.
//   · 판에 넣는 사람 = 시작할 때 파티 찾기 화면에 있던 사람(ready)만. 화면 밖 친구가 사람 자리를 비워 두지 않게.
//   · 명령은 판 번호(r)가 지금 판과 같을 때만.
export const PARTY_MAX = 4;
export const CODE_LEN = 4;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 헷갈리는 글자(0 · O · 1 · I) 뺌 — 친구에게 불러 주기 쉽게
const SKILL_IDS = ['dash', 'bubble', 'whirl', 'tide'];       // 프로토타입/js/skills.js LIST 와 같은 넷 (서버는 그 파일을 읽지 않는다 — 숫자는 화면 몫)
// 다른 기구 계열 스킬(skills.js KIN, 영균 12/6) — 기구 id × 물 스킬 모양. 프로필에는 가진 것만 실린다. 같은지는 tests/party.test.mjs 가 skills.js 와 견준다
const FAMILY_IDS = ['wheel', 'harmonia', 'board', 'safari', 'rain'];   // rain = 광장 산성비 오락기 계열(기획/32)
export const ALL_SKILL_IDS = SKILL_IDS.concat(FAMILY_IDS.flatMap((f) => SKILL_IDS.map((k) => f + '-' + k)));
const ORDER_TYPES = new Set(['move', 'stop', 'basic', 'cast', 'dodge']);
// 상태 묶음에 들어올 수 있는 것 (raid-core.js 사건 · raid-net.js encode 와 같은 모양)
// 보스 퀴즈 · 2단계 변신(기획/31): quiz · quizEnd · transform · shrink — 문제 글은 보내지 않고 번호(q)만. 친구 화면이 자기 문제 은행에서 글을 찾는다
// 2단계 용암 웅덩이(기획/33): burn = 누가 · 얼마 · 어디서 데었나(숫자만). 웅덩이 자리는 raid-core CFG 고정이라 보내지 않는다
const EVENT_TYPES = new Set(['go', 'cast', 'hit', 'tele', 'slam', 'cancel', 'pattern', 'hurt', 'down', 'revive', 'dodge', 'stagger', 'recover', 'phase2', 'enrage',
  'minion', 'minionHit', 'minionDie', 'minionBite', 'say', 'skip', 'end', 'left', 'quiz', 'quizEnd', 'transform', 'shrink', 'burn']);
const WORDS = { id: new Set(['basic'].concat(ALL_SKILL_IDS)), kind: new Set(['charge', 'stomp', 'sweep', 'loop', 'summon', 'idle']), shape: new Set(['line', 'circle', 'cone', 'donut']) };
const PHASES = new Set(['ready', 'fight', 'won', 'timeup']);
export const SNAP_MAX = { players: 4, pLen: 22, bLen: 12, qzLen: 10, minions: 12, mLen: 6, teles: 16, events: 160, keys: 24, bytes: 12 * 1024 };
export const QUIZ_MAX = 60;   // 문제 은행 크기 한도(프로토타입/js/ops.js QUIZ.max 와 같은 수) — 문제 번호는 0 ~ 59
const LEVEL_MAX = 30, SKILL_MAX = 10, COORD_MAX = 60;

// 아이가 보낸 내 정보: 레벨 · 스킬은 숫자만. 이름 · 색은 앱 화면의 것을 hello 이름과 같은 규칙(한글 · 영문 · 숫자 8자)으로 가려 받고, 없으면 hello 때 것
export function cleanName(n) { return typeof n === 'string' ? n.replace(/[^가-힣A-Za-z0-9 ]/g, '').trim().slice(0, 8) : ''; }
export function cleanProfile(info, base = {}) {
  if (!info || typeof info !== 'object') info = {};   // null · 글자 등도 빈 정보로 (전엔 null 이면 자리를 잡은 뒤 터져 유령 자리가 남았다, #2)
  const lv = Math.round(Number(info.level));
  const skills = {};
  const src = info.skills && typeof info.skills === 'object' ? info.skills : {};
  for (const id of ALL_SKILL_IDS) {
    const v = src[id], n = Math.round(Number(v && typeof v === 'object' ? v.level : v)), L = Number.isFinite(n) ? Math.max(0, Math.min(SKILL_MAX, n)) : 0;
    if (SKILL_IDS.includes(id) || L > 0) skills[id] = { level: L };   // 물 넷은 늘 · 계열 스킬은 가진 것만(자리표를 작게)
  }
  return {
    name: cleanName(info.name) || base.name || '친구',
    color: /^#[0-9a-fA-F]{6}$/.test(info.color || '') ? info.color : (base.color || '#7CC79A'),
    level: Number.isFinite(lv) ? Math.max(1, Math.min(LEVEL_MAX, lv)) : 1,
    skills
  };
}
// 빈자리 봇 (파티장이 시작할 때 보낸 것). 이름은 가린 글자만
function cleanBot(b, k) {
  if (!b || typeof b !== 'object') b = {};   // null · 글자 봇도 기본 봇으로 (G #6)
  const name = cleanName(b.name);
  return {
    name: name || ['민서', '하준', '도윤'][k % 3],
    color: /^#[0-9a-fA-F]{6}$/.test(b.color || '') ? b.color : ['#ff7eb6', '#7c9cff', '#5ad17a'][k % 3],
    level: Math.max(1, Math.min(LEVEL_MAX, Math.round(Number(b.level)) || 6)),
    bot: true
  };
}
// 친구가 보낸 명령: 정해진 다섯 가지 · 좌표는 경기장 근처 숫자만 · 스킬 이름은 넷 중 하나
export function cleanOrder(o) {
  if (!o || typeof o !== 'object' || !ORDER_TYPES.has(o.type)) return null;
  const out = { type: o.type };
  for (const k of ['x', 'z']) {
    if (o[k] == null) continue;
    const v = Number(o[k]);
    if (!Number.isFinite(v)) return null;
    out[k] = Math.round(Math.max(-COORD_MAX, Math.min(COORD_MAX, v)) * 100) / 100;
  }
  if (o.type === 'move' && (out.x == null || out.z == null)) return null;
  if (o.type === 'cast') { if (!ALL_SKILL_IDS.includes(o.id)) return null; out.id = o.id; }
  if (Number.isInteger(o.r)) out.r = o.r;
  return out;
}

/* ───────── 상태 묶음 다시 만들기 ─────────
   파티장이 보낸 것을 그대로 나르지 않는다: 정해진 모양의 숫자 배열 · 사건만 새로 만들어 나른다. 모양이 틀리면 통째로 버린다(null).
   사건 안의 값: 유한한 숫자 · 참거짓 · 숫자 배열 · 정해진 낱말(id · kind · shape)만. 그 밖의 글(봇 말 · 공격 이름 포함)은 버린다 —
   친구 화면은 말풍선을 번호(s)로, 공격 이름을 kind 로 자기 표에서 찾는다. */
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const nums = (a, len) => Array.isArray(a) && a.length === len && a.every(num);
/* 사건 안의 칸마다 자료형 하나 (G #5: 전엔 아무 칸이나 숫자면 지나가 { type:'slam', hit:1 } 이 친구 화면에서 터졌다).
   idx = 자리 번호(0 ~ 사람 수-1) · num · bool · word(정해진 낱말) · idxs = 자리 번호 배열 · tele · m = 아래 속 칸표. 표에 없는 칸은 버린다 */
const F = {
  who: 'idx', by: 'idx', target: 'idx', hit: 'idxs', id: 'word', kind: 'word', shape: 'word',
  amount: 'num', x: 'num', z: 'num', fx: 'num', fz: 'num', tx: 'num', tz: 'num', ang: 'num', tier: 'num', uid: 'int', s: 'int',
  crit: 'bool', weak: 'bool', dizzy: 'bool', big: 'bool', cleared: 'bool', tele: 'tele', m: 'm',
  // 보스 퀴즈 · 변신: q = 문제 번호 · n = 칸 수(2 · 4) · c = 정답 칸 · k = 몇 번째 퀴즈(0 · 1) · good · bad = 맞힌 · 쓰러진 자리 · dur · warn = 초 · rad = 반지름
  q: 'quizNo', n: 'zones', c: 'zone', k: 'zone', good: 'idxs', bad: 'idxs', skip: 'bool', dur: 'num', warn: 'num', rad: 'num'
};
const TELE_F = { id: 'int', kind: 'word', shape: 'word', x: 'num', z: 'num', ang: 'num', len: 'num', width: 'num', r: 'num', r0: 'num', r1: 'num', spread: 'num', t0: 'num', fill: 'num', dmg: 'num', i: 'num', done: 'bool' };
const M_F = { uid: 'int', x: 'num', z: 'num', hp: 'num', hpMax: 'num', target: 'idx', hitCd: 'num', hitT: 'num', t: 'num' };
// 사건마다 꼭 있어야 하는 칸 (raid-core.js ev(...) · raid-3d.js react 가 읽는 칸)
const NEED = {
  cast: ['who', 'id', 'fx', 'fz', 'tx', 'tz'], hit: ['who', 'id', 'amount', 'x', 'z'], tele: ['tele'], slam: ['tele', 'hit'], cancel: ['tele'],
  pattern: ['kind'], hurt: ['who', 'amount', 'x', 'z'], down: ['who'], revive: ['who'], dodge: ['who', 'fx', 'fz', 'tx', 'tz'],
  minion: ['m'], minionHit: ['uid', 'x', 'z', 'amount'], minionDie: ['uid', 'x', 'z'], minionBite: ['uid', 'who'], say: ['who', 's'], left: ['who'], end: ['cleared'],
  quiz: ['q', 'n', 'dur'], quizEnd: ['q', 'c', 'good', 'bad'], transform: ['dur', 'rad'], shrink: ['rad'], burn: ['who', 'amount', 'x', 'z']
};
const TELE_NEED = ['id', 'shape', 'x', 'z', 't0', 'fill'], M_NEED = ['uid', 'x', 'z'];
function cleanFields(e, table, nPeople) {
  const out = {};
  for (const k of Object.keys(table)) {
    if (!(k in e)) continue;
    const v = e[k], ty = table[k];
    let ok = false;
    if (ty === 'num') ok = num(v);
    else if (ty === 'int') ok = Number.isInteger(v);
    else if (ty === 'bool') ok = typeof v === 'boolean';
    else if (ty === 'word') ok = typeof v === 'string' && WORDS[k] && WORDS[k].has(v);
    else if (ty === 'idx') ok = Number.isInteger(v) && v >= 0 && v < nPeople;
    else if (ty === 'quizNo') ok = Number.isInteger(v) && v >= 0 && v < QUIZ_MAX;
    else if (ty === 'zones') ok = v === 2 || v === 4;
    else if (ty === 'zone') ok = Number.isInteger(v) && v >= 0 && v < 4;
    else if (ty === 'idxs') ok = Array.isArray(v) && v.length <= SNAP_MAX.players && v.every((x) => Number.isInteger(x) && x >= 0 && x < nPeople);
    else if (ty === 'tele' || ty === 'm') {
      const c = v && typeof v === 'object' && !Array.isArray(v) ? cleanFields(v, ty === 'tele' ? TELE_F : M_F, nPeople) : null;
      ok = !!c && (ty === 'tele' ? (e.type === 'cancel' ? ['id'] : TELE_NEED) : M_NEED).every((q) => q in c);
      if (ok) { out[k] = c; continue; }
    }
    if (ok) out[k] = Array.isArray(v) ? v.slice() : v;
  }
  return out;
}
// 사건 하나: 종류가 정해진 것이고, 꼭 있어야 할 칸이 모두 맞는 자료형으로 있을 때만 (아니면 null = 버림)
export function cleanEvent(x, nPeople) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || !EVENT_TYPES.has(x.type)) return null;
  const c = cleanFields(x, F, nPeople);
  if (!(NEED[x.type] || []).every((k) => k in c)) return null;
  c.type = x.type;
  return c;
}
/* 퀴즈 · 경기장 칸 qz (raid-net.js encode): [문제 번호(-1 = 없음), 칸 수(0 · 2 · 4), 남은 초, 전체 초, 경기장 반지름, 변신 남은 초, 자리 0~3 정답 버프 남은 초]
   없어도 된다(옛 파티장) · 있으면 숫자 열 개가 정해진 범위 안이어야 한다(문제 번호는 정수, 반지름은 경기장 크기 안) */
function okQz(a) {
  if (!nums(a, SNAP_MAX.qzLen)) return false;
  const [q, n, left, dur, rad, trans] = a;
  return Number.isInteger(q) && q >= -1 && q < QUIZ_MAX && (q < 0 ? n === 0 : n === 2 || n === 4) &&
    left >= 0 && left <= 30 && dur >= 0 && dur <= 30 && rad >= 5 && rad <= 20 && trans >= 0 && trans <= 10 && a.slice(6).every((v) => v >= 0 && v <= 30);
}
export function cleanSnap(s, run) {
  if (!s || typeof s !== 'object' || s.r !== run || !Number.isInteger(s.n) || !num(s.t) || !PHASES.has(s.ph)) return null;
  if (!nums(s.b, SNAP_MAX.bLen)) return null;
  if (s.qz !== undefined && !okQz(s.qz)) return null;
  if (!Array.isArray(s.p) || !s.p.length || s.p.length > SNAP_MAX.players || !s.p.every((p) => nums(p, SNAP_MAX.pLen))) return null;
  if (!Array.isArray(s.m) || s.m.length > SNAP_MAX.minions || !s.m.every((m) => nums(m, SNAP_MAX.mLen))) return null;
  if (!Array.isArray(s.te) || s.te.length > SNAP_MAX.teles || !s.te.every(Number.isInteger)) return null;
  if (!Array.isArray(s.e) || s.e.length > SNAP_MAX.events) return null;
  const e = s.e.map((x) => cleanEvent(x, s.p.length)).filter(Boolean);
  const out = { r: s.r, n: s.n, t: s.t, ph: s.ph, b: s.b.slice(), p: s.p.map((p) => p.slice()), m: s.m.map((m) => m.slice()), te: s.te.slice(), e };
  if (s.qz !== undefined) out.qz = s.qz.slice();
  if (JSON.stringify(out).length > SNAP_MAX.bytes) return null;   // 합친 크기도 본다
  return out;
}

export class Parties {
  constructor({ emit, rnd = Math.random, now = () => Date.now(), profileOf = () => ({}), maxParties = 2000 } = {}) {
    this.emit = emit || (() => {});
    this.rnd = rnd;
    this.now = now;
    this.profileOf = profileOf;     // pid → { name, color } (index.mjs: game.players 것)
    this.maxParties = maxParties;
    this.parties = new Map();       // 코드 → { code, open, leader, seats:[pid|null ×4], profiles:{pid→profile}, ready:Set, inRun:Set, started, run, seed, at }
    this.byPlayer = new Map();      // pid → 코드
    this.runs = 0;
  }

  newCode() {
    for (let n = 0; n < 50; n++) {
      let c = '';
      for (let i = 0; i < CODE_LEN; i++) c += CODE_CHARS[Math.floor(this.rnd() * CODE_CHARS.length)];
      if (!this.parties.has(c)) return c;
    }
    return null;
  }
  of(pid) { const c = this.byPlayer.get(pid); return c ? this.parties.get(c) : null; }
  seatOf(party, pid) { return party ? party.seats.indexOf(pid) : -1; }
  humans(party) { return party.seats.filter(Boolean); }

  // 화면에 보여 줄 방 (아이 토큰 id 는 자리 비교용으로만 — 이름 · 색 · 레벨)
  view(party) {
    if (!party) return null;
    return {
      code: party.code, open: party.open, started: party.started, run: party.run, leader: party.leader,
      seats: party.seats.map((pid) => (pid ? { id: pid, ...party.profiles[pid], ready: party.ready.has(pid), inRun: party.inRun.has(pid) } : null))
    };
  }
  update(party) { this.emit({ players: this.humans(party) }, 'party:update', this.view(party)); }

  /* ───────── 만들기 · 들어가기 · 빠른 매칭 ───────── */
  // 입력을 다 확인하고(프로필 · 코드) 나서야 바꾼다 — 자리 · 가입 목록은 한꺼번에 (#2)
  create(pid, info, { open = false } = {}) {
    const profile = cleanProfile(info, this.profileOf(pid));
    if (this.parties.size >= this.maxParties) return { ok: false, why: 'busy' };
    const code = this.newCode();
    if (!code) return { ok: false, why: 'busy' };
    this.leave(pid, 'switch');
    const party = { code, open: !!open, leader: pid, seats: [pid, null, null, null], profiles: { [pid]: profile }, ready: new Set([pid]), inRun: new Set(), started: false, run: 0, seed: 0, at: this.now() };
    this.parties.set(code, party);
    this.byPlayer.set(pid, code);
    this.update(party);
    return { ok: true, party: this.view(party), seat: 0 };
  }
  join(pid, code, info) {
    const profile = cleanProfile(info, this.profileOf(pid));
    const c = typeof code === 'string' ? code.trim().toUpperCase() : '';
    if (!new RegExp('^[' + CODE_CHARS + ']{' + CODE_LEN + '}$').test(c)) return { ok: false, why: 'bad-code' };
    const party = this.parties.get(c);
    if (!party) return { ok: false, why: 'none' };
    const mine = this.of(pid);
    if (mine === party) return { ok: true, party: this.view(party), seat: this.seatOf(party, pid) };
    if (party.started) return { ok: false, why: 'started' };   // 싸우는 중엔 못 들어간다 (끝나면 다시)
    const seat = party.seats.indexOf(null);
    if (seat < 0) return { ok: false, why: 'full' };
    this.leave(pid, 'switch');
    party.seats[seat] = pid;
    party.profiles[pid] = profile;
    party.ready.add(pid);   // 파티 찾기 화면에서 들어왔다
    this.byPlayer.set(pid, party.code);
    this.update(party);
    return { ok: true, party: this.view(party), seat };
  }
  // 빠른 매칭: 열린 방 중 사람이 가장 많은(곧 찰) 방에 · 없으면 열린 방을 새로 만든다
  quick(pid, info) {
    const mine = this.of(pid);
    if (mine && !mine.started && mine.open) return { ok: true, party: this.view(mine), seat: this.seatOf(mine, pid) };
    let best = null;
    for (const p of this.parties.values()) {
      if (!p.open || p.started || p === mine) continue;
      const n = this.humans(p).length;
      if (n >= PARTY_MAX) continue;
      if (!best || n > this.humans(best).length || (n === this.humans(best).length && p.at < best.at)) best = p;
    }
    if (best) return this.join(pid, best.code, info);
    return this.create(pid, info, { open: true });
  }
  setOpen(pid, open) {
    const party = this.of(pid);
    if (!party || party.leader !== pid) return { ok: false, why: 'not-leader' };
    party.open = !!open;
    this.update(party);
    return { ok: true };
  }
  // 파티 찾기 화면에 있나(다음 판에 사람으로 넣어도 되나). 화면이 열리면 true, 떠나면 false. 시작하면 모두 false 로 돌아간다
  // 준비할 때 지금 프로필(레벨 · 스킬)도 받는다 — 같은 파티로 다시 할 때 처음 들어올 때 값이 남지 않게 (G #7)
  setReady(pid, on, info) {
    const party = this.of(pid);
    if (!party) return { ok: false, why: 'no-party' };
    let profile = info && typeof info === 'object' ? cleanProfile(info, this.profileOf(pid)) : null;
    if (profile && party.started && party.inRun.has(pid)) profile = null;   // 싸우는 중인 판의 자리표는 그대로
    if (profile && JSON.stringify(profile) === JSON.stringify(party.profiles[pid])) profile = null;
    if (!!on === party.ready.has(pid) && !profile) return { ok: true };   // 바뀐 게 없으면 알리지도 않는다(화면 → 준비 → 알림 → 화면 … 돌지 않게)
    if (profile) party.profiles[pid] = profile;
    if (on) party.ready.add(pid); else party.ready.delete(pid);
    this.update(party);
    return { ok: true };
  }

  /* ───────── 나가기 · 끊김 ─────────
     싸우기 전: 자리를 비운다. 파티장이 나가면 다음 사람이 파티장, 아무도 없으면 방을 지운다.
     싸우는 중: 친구가 나가면 파티장에게 raid:left (그 자리 → 봇). 파티장이 나가면 남은 친구들에게 party:ended (판을 끝냄). */
  leave(pid, why = 'leave') {
    const party = this.of(pid);
    if (!party) return { ok: true, none: true };
    const seat = this.seatOf(party, pid);
    this.byPlayer.delete(pid);
    if (seat >= 0) party.seats[seat] = null;
    delete party.profiles[pid]; party.ready.delete(pid);
    const wasInRun = party.inRun.delete(pid);
    if (party.started && pid === party.leader) {
      const rest = this.humans(party);
      this.emit({ players: rest }, 'party:ended', { code: party.code, why: 'host-left' });
      rest.forEach((p) => this.byPlayer.delete(p));
      this.parties.delete(party.code);
      return { ok: true, ended: true };
    }
    if (!this.humans(party).length) { this.parties.delete(party.code); return { ok: true, closed: true }; }
    if (party.started && wasInRun) {
      this.emit({ players: [...party.inRun] }, 'raid:left', { seat, run: party.run, why });   // 파티장은 그 자리를 봇으로, 친구들은 이름 옆에 '봇'
    } else if (party.started && pid !== party.leader) {
      // 이번 판에 없던 친구: 자리만 비운다
    } else if (pid === party.leader) {
      // 다음 사람이 파티장 — 자리 0 으로 옮긴다(자리 0 = 판을 돌리는 사람)
      const next = party.seats.find(Boolean);
      party.seats[party.seats.indexOf(next)] = null;
      party.seats[0] = next;
      party.leader = next;
    }
    this.update(party);
    return { ok: true };
  }

  /* ───────── 시작 · 끝 ─────────
     시작: 파티장만. 빈자리는 파티장이 보낸 봇으로 채워 모두에게 같은 자리표(roster)를 보낸다 → 모든 화면이 같은 순서로 판을 만든다. */
  start(pid, { bots = [], profile } = {}) {
    const party = this.of(pid);
    if (!party) return { ok: false, why: 'no-party' };
    if (party.leader !== pid) return { ok: false, why: 'not-leader' };
    if (party.started) return { ok: false, why: 'started' };
    // 먼저 다 만들고(자리표 · 파티장 프로필) 그다음에 상태를 바꾼다 — 중간에 터져 '싸우는 중'에 갇히지 않게 (G #6, D #2 와 같은 원인)
    // 사람 자리 = 파티장 + 파티 찾기 화면에 있는 친구(ready). 화면 밖 친구(결과 · 섬)는 이번 판엔 봇 — 판을 못 받는 사람 자리가 생기지 않게 (D #10)
    const lead = profile && typeof profile === 'object' ? cleanProfile(profile, this.profileOf(pid)) : party.profiles[pid];
    const list = Array.isArray(bots) ? bots : [];
    const inRun = new Set(party.seats.filter((p) => p && (p === party.leader || party.ready.has(p))));
    let k = 0;
    const roster = party.seats.map((p) => (p && inRun.has(p) ? { id: p, ...(p === pid ? lead : party.profiles[p]), bot: false } : cleanBot(list[k], k++)));
    party.profiles[pid] = lead;
    party.inRun = inRun;
    party.started = true;
    this.runs += 1;
    party.run = this.runs;
    party.seed = Math.floor(this.rnd() * 1e9);
    party.ready = new Set();
    const msg = { code: party.code, run: party.run, seed: party.seed, leader: party.leader, roster };
    this.emit({ players: [...party.inRun] }, 'party:start', msg);
    this.update(party);
    return { ok: true, run: party.run };
  }
  // 파티장 판이 끝났다(결과 화면) → 방으로 돌아가 다시 시작할 수 있다. 들어오기도 다시 열린다
  finish(pid) {
    const party = this.of(pid);
    if (!party || party.leader !== pid) return { ok: false, why: 'not-leader' };
    if (!party.started) return { ok: true };
    party.started = false;
    party.inRun = new Set();
    this.update(party);
    return { ok: true };
  }

  /* ───────── 싸우는 중 중계 ───────── */
  // 친구 → 파티장: 명령에 자리 번호를 붙여 넘긴다 (파티장 자신의 명령은 자기 판에 바로 넣으니 오지 않는다)
  order(pid, o) {
    const party = this.of(pid);
    if (!party || !party.started) return { ok: false, why: 'not-started' };
    if (pid === party.leader) return { ok: false, why: 'host' };
    if (!party.inRun.has(pid)) return { ok: false, why: 'not-in-run' };
    const cmd = cleanOrder(o);
    if (!cmd) return { ok: false, why: 'bad-order' };
    if (cmd.r !== party.run) return { ok: false, why: 'stale' };   // 지난 판 명령을 새 판으로 붙이지 않는다 (#7)
    delete cmd.r;
    this.emit({ player: party.leader }, 'raid:order', { run: party.run, seat: this.seatOf(party, pid), o: cmd });
    return { ok: true };
  }
  // 파티장 → 이번 판 친구들: 상태 묶음을 서버가 다시 만들어 나른다 (cleanSnap — 모양 · 글 · 크기)
  snap(pid, s) {
    const party = this.of(pid);
    if (!party || !party.started || party.leader !== pid) return { ok: false, why: 'not-host' };
    const clean = cleanSnap(s, party.run);
    if (!clean) return { ok: false, why: 'bad-snap' };
    const to = [...party.inRun].filter((p) => p !== pid);
    if (to.length) this.emit({ players: to }, 'raid:snap', clean);
    return { ok: true, to: to.length };
  }
}
