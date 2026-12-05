// 토벌 진짜 파티 (party.mjs): 방 규칙만 한 번 · 진짜 서버 + 소켓 손님으로 파티장 중계 한 바퀴
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createRequire } from 'node:module';
import { Parties, cleanOrder, cleanProfile, cleanSnap, ALL_SKILL_IDS, QUIZ_MAX } from '../party.mjs';
import { startServer, publicId } from '../index.mjs';

// 모양이 맞는 상태 묶음 (raid-net.js encode 와 같은 수: 보스 12 · 사람마다 22 · 정령 6)
function snapOf(r, n = 1, extra = {}) {
  return Object.assign({ r, n, t: n / 15, ph: 'fight', b: Array(12).fill(0), p: [Array(22).fill(0), Array(22).fill(0)], m: [], te: [], e: [] }, extra);
}

function rules() {
  const sent = [];
  let r = 0.1;
  const P = new Parties({ emit: (to, ev, p) => sent.push({ to, ev, p }), rnd: () => { r = (r * 9301 + 0.49297) % 1; return r; }, profileOf: (pid) => ({ name: pid, color: '#123456' }) });
  return { P, sent, last: (ev) => sent.filter((x) => x.ev === ev).pop() };
}

test('방 규칙: 만들기 · 코드로 들어가기 · 넷까지 · 파티장만 시작 · 빈자리는 봇', () => {
  const { P, last } = rules();
  const a = P.create('A', { level: 7, skills: { tide: { level: 10 }, dash: 99, hack: 5 } });
  assert.equal(a.ok, true); assert.equal(a.seat, 0);
  const code = a.party.code;
  assert.match(code, /^[A-HJ-NP-Z2-9]{4}$/);
  assert.deepEqual(a.party.seats[0].skills, { dash: { level: 10 }, bubble: { level: 0 }, whirl: { level: 0 }, tide: { level: 10 } }, '스킬은 넷 · 0~10 만');
  // 계열 스킬(관람차 햇살 돌진 …)은 가진 것만 · 명령도 받는다 · 이름 목록 = skills.js ALL
  assert.deepEqual(cleanProfile({ skills: { 'wheel-dash': { level: 5 }, 'board-tide': 0, 'wheel-hack': 3 } }).skills, { dash: { level: 0 }, bubble: { level: 0 }, whirl: { level: 0 }, tide: { level: 0 }, 'wheel-dash': { level: 5 } });
  assert.deepEqual(cleanOrder({ type: 'cast', id: 'safari-tide', x: 1, z: 1 }), { type: 'cast', id: 'safari-tide', x: 1, z: 1 });
  const SK = createRequire(import.meta.url)('../../프로토타입/js/skills.js');
  assert.deepEqual(ALL_SKILL_IDS, SK.ALL.map((s) => s.id), '서버 스킬 이름 = 프로토타입/js/skills.js ALL');
  assert.equal(P.join('B', 'zzzz').why, 'none');
  assert.equal(P.join('B', 'x!').why, 'bad-code');
  const b = P.join('B', code.toLowerCase(), { level: 3 });
  assert.equal(b.ok, true); assert.equal(b.seat, 1);
  assert.equal(P.join('C', code).seat, 2);
  assert.equal(P.join('D', code).seat, 3);
  assert.equal(P.join('E', code).why, 'full');
  assert.equal(P.start('B').why, 'not-leader');
  P.leave('C');
  assert.equal(P.start('A', { bots: [{ name: '민서<script>', level: 9 }] }).ok, true);
  const s = last('party:start');
  assert.deepEqual(s.to.players.sort(), ['A', 'B', 'D']);
  assert.deepEqual(s.p.roster.map((x) => (x.bot ? 'bot:' + x.name : x.id)), ['A', 'B', 'bot:민서script', 'D'], '자리 순서 그대로 · 빈자리 = 봇');
  assert.equal(P.join('E', code).why, 'started', '싸우는 중엔 못 들어감');
  assert.equal(P.finish('A').ok, true);
  assert.equal(P.join('E', code).seat, 2, '끝나면 다시 들어올 수 있다');
});

test('방 규칙: 빠른 매칭 = 열린 방 중 사람 많은 곳, 없으면 새 열린 방 · 닫힌(코드) 방엔 안 들어감', () => {
  const { P } = rules();
  const closed = P.create('A', {}).party.code;
  const q1 = P.quick('B', {});
  assert.notEqual(q1.party.code, closed); assert.equal(q1.party.open, true);
  P.quick('C', {});
  assert.equal(P.of('C').code, q1.party.code, '열린 방으로');
  const other = P.create('D', {}, { open: true }).party.code;
  assert.notEqual(other, q1.party.code);
  assert.equal(P.quick('E', {}).party.code, q1.party.code, '사람이 더 많은 열린 방 먼저');
});

test('방 규칙: 싸우기 전 파티장이 나가면 다음 사람이 자리 0 파티장 · 아무도 없으면 방이 사라짐', () => {
  const { P } = rules();
  const code = P.create('A', {}).party.code;
  P.join('B', code); P.join('C', code);
  P.leave('A');
  const party = P.parties.get(code);
  assert.equal(party.leader, 'B'); assert.equal(party.seats[0], 'B'); assert.equal(party.seats.filter(Boolean).length, 2);
  P.leave('B'); P.leave('C');
  assert.equal(P.parties.has(code), false);
});

test('중계 규칙: 친구 명령 → 파티장에 자리 번호 붙여서 · 이상한 명령은 버림 · 상태는 파티장만 · 나가면 봇 · 파티장이 나가면 끝', () => {
  const { P, sent, last } = rules();
  const code = P.create('A', {}).party.code;
  P.join('B', code); P.join('C', code);
  assert.equal(P.order('B', { type: 'move', x: 1, z: 2, r: 0 }).why, 'not-started');
  P.start('A');
  assert.equal(P.order('B', { type: 'move', x: 1.23456, z: -999, r: 1 }).ok, true);
  assert.deepEqual(last('raid:order'), { to: { player: 'A' }, ev: 'raid:order', p: { run: 1, seat: 1, o: { type: 'move', x: 1.23, z: -60 } } });
  assert.equal(P.order('B', { type: 'cast', id: 'nuke', x: 0, z: 0, r: 1 }).why, 'bad-order');
  assert.equal(P.order('B', { type: 'move', x: 'a', z: 0, r: 1 }).why, 'bad-order');
  assert.equal(P.order('A', { type: 'stop', r: 1 }).why, 'host');
  assert.equal(P.snap('B', snapOf(1)).why, 'not-host');
  assert.equal(P.snap('A', snapOf(99)).why, 'bad-snap', '지난 판 상태는 안 나름');
  assert.equal(P.snap('A', snapOf(1)).to, 2);
  assert.deepEqual(last('raid:snap').to.players.sort(), ['B', 'C']);
  P.leave('C', 'disconnect');
  assert.deepEqual(last('raid:left').p, { seat: 2, run: 1, why: 'disconnect' });
  assert.deepEqual(last('raid:left').to.players.sort(), ['A', 'B']);
  const n = sent.length;
  P.leave('A', 'disconnect');
  assert.deepEqual(sent.slice(n).map((x) => x.ev), ['party:ended']);
  assert.deepEqual(last('party:ended').to.players, ['B']);
  assert.equal(P.of('B'), null); assert.equal(P.parties.has(code), false);
});

test('정리: 명령 · 내 정보 숫자만', () => {
  assert.equal(cleanOrder({ type: 'eval' }), null);
  assert.equal(cleanProfile(null, { name: '지안' }).name, '지안', 'null 도 빈 정보로');
  assert.deepEqual(cleanOrder({ type: 'dodge' }), { type: 'dodge' });
  assert.deepEqual(cleanOrder({ type: 'cast', id: 'tide', x: 1, z: 1, extra: 'x' }), { type: 'cast', id: 'tide', x: 1, z: 1 });
  assert.equal(cleanOrder({ type: 'move', x: 1 }), null);
  assert.equal(cleanProfile({ level: 999 }).level, 30);
  assert.equal(cleanProfile({ level: 'x' }).level, 1);
  assert.equal(cleanProfile({ name: '<b>민서</b>!!' }, { name: '지안' }).name, 'b민서b', '앱 이름도 hello 와 같은 규칙으로');
  assert.equal(cleanProfile({}, { name: '지안' }).name, '지안');
  assert.equal(cleanProfile({ color: 'red' }, { color: '#123456' }).color, '#123456');
});

function client(port, name) {
  const s = connect('http://localhost:' + port, { transports: ['websocket'], forceNew: true });
  const seen = [];
  s.onAny((ev, p) => seen.push({ ev, p }));
  const call = (ev, p) => new Promise((r) => s.emit(ev, p, r));
  const wait = (ev, ms = 3000, pred = () => true) => new Promise((res, rej) => {
    const hit = seen.find((x) => x.ev === ev && pred(x.p));
    if (hit) return res(hit.p);
    const t = setTimeout(() => { s.offAny(f); rej(new Error(name + ': ' + ev + ' 안 옴')); }, ms);
    const f = (e, p) => { if (e === ev && pred(p)) { clearTimeout(t); s.offAny(f); res(p); } };
    s.onAny(f);
  });
  return { s, seen, call, wait, hello: () => call('hello', { name }) };
}

test('진짜 서버: 파티장 중계 한 바퀴 (만들기 → 코드로 들어감 → 시작 → 명령 · 상태 → 친구 끊김 = 봇 → 파티장 끊김 = 끝)', async () => {
  const srv = await startServer({ port: 0, quiet: true });
  const [h, m, k] = ['지안', '민서', '하준'].map((n) => client(srv.port, n));
  try {
    for (const c of [h, m, k]) assert.equal((await c.hello()).ok, true);
    const made = await h.call('party:create', { profile: { level: 7 } });
    assert.equal(made.ok, true);
    assert.equal(made.party.seats[0].name, '지안', '이름은 hello 때 정리된 것');
    const j = await m.call('party:join', { code: made.party.code, profile: { level: 9, skills: { tide: { level: 3 } } } });
    assert.equal(j.seat, 1);
    const up = await h.wait('party:update', 2000, (p) => p.seats[1] && p.seats[1].name === '민서');
    assert.equal(up.seats[1].level, 9);
    assert.equal((await m.call('party:start', {})).why, 'not-leader');
    assert.equal((await h.call('party:start', { bots: [{ name: '도윤', level: 6 }] })).ok, true);
    const sm = await m.wait('party:start'), sh = await h.wait('party:start');
    assert.deepEqual(sm, sh, '같은 자리표');
    assert.deepEqual(sm.roster.slice(0, 3).map((r) => r.name), ['지안', '민서', '도윤']);
    assert.deepEqual(sm.roster.map((r) => r.bot), [false, false, true, true], '빈자리 둘 = 봇');
    assert.equal((await k.call('party:join', { code: made.party.code })).why, 'started');
    // 친구 명령 → 파티장
    m.s.emit('raid:order', { type: 'move', x: 3, z: 4, r: sm.run });
    const o = await h.wait('raid:order');
    assert.deepEqual(o, { run: sm.run, seat: 1, o: { type: 'move', x: 3, z: 4 } });
    // 파티장 상태 → 친구 (1초에 15번 보내도 다 간다)
    for (let i = 0; i < 15; i++) h.s.emit('raid:snap', snapOf(sm.run, i));
    await m.wait('raid:snap', 2000, (p) => p.n === 14);
    assert.equal(m.seen.filter((x) => x.ev === 'raid:snap').length, 15);
    assert.equal(h.seen.filter((x) => x.ev === 'raid:snap').length, 0, '파티장에겐 안 돌아옴');
    // 친구가 끊김 → 파티장에 raid:left
    m.s.disconnect();
    assert.deepEqual(await h.wait('raid:left'), { seat: 1, run: sm.run, why: 'disconnect' });
    // 다시: 하준이 끝난 판의 방에 들어왔다가 파티장이 끊기면 party:ended
    assert.equal((await h.call('party:finish', {})).ok, true);
    assert.equal((await k.call('party:join', { code: made.party.code })).seat, 1);
    await h.call('party:start', {});
    await k.wait('party:start');
    h.s.disconnect();
    assert.equal((await k.wait('party:ended')).why, 'host-left');
    assert.equal(srv.parties.parties.size, 0);
  } finally {
    for (const c of [h, m, k]) c.s.disconnect();
    await srv.close();
  }
});

test('진짜 서버: 토벌 중계 한도는 따로 (상태 · 명령이 잦아도 다른 이벤트 한도를 안 먹음 · 넘치면 버림)', async () => {
  const srv = await startServer({ port: 0, quiet: true });
  const [h, m] = ['지안', '민서'].map((n) => client(srv.port, n));
  try {
    for (const c of [h, m]) await c.hello();
    const code = (await h.call('party:create', {})).party.code;
    await m.call('party:join', { code });
    await h.call('party:start', {});
    const run = (await m.wait('party:start')).run;
    for (let i = 0; i < 60; i++) h.s.emit('raid:snap', snapOf(run, i));
    await new Promise((r) => setTimeout(r, 300));
    const got = m.seen.filter((x) => x.ev === 'raid:snap').length;
    assert.ok(got >= 30 && got <= 40, '1초 40개까지만: ' + got);
    assert.equal((await h.call('party:finish', {})).ok, true, '다른 이벤트는 그대로 됨');
  } finally {
    for (const c of [h, m]) c.s.disconnect();
    await srv.close();
  }
});

/* ───────── Codex 12/5 D 검수 회귀 시험 ───────── */
test('#2 null 프로필로 들어와도 자리 · 가입 목록이 함께 — 나가면 자리가 빈다(유령 자리 없음)', () => {
  const { P } = rules();
  const code = P.create('A', {}).party.code;
  for (const who of ['X1', 'X2', 'X3']) assert.equal(P.join(who, code, null).ok, true);
  for (const who of ['X1', 'X2', 'X3']) P.leave(who);
  const party = P.parties.get(code);
  assert.deepEqual(party.seats, ['A', null, null, null]);
  for (const v of [null, 'x', 7, []]) { P.join('Y', code, v); assert.equal(P.of('Y'), party); P.leave('Y'); }
  assert.deepEqual(party.seats, ['A', null, null, null], '어떤 입력에도 자리 = 가입 목록');
});

test('#3 · #6 상태 묶음은 서버가 다시 만든다: 글(말풍선 · 공격 이름 · 링크)은 하나도 안 지나가고, 모양이 틀리면 통째로 버림', () => {
  const CAST = { type: 'cast', who: 0, id: 'tide', fx: 1, fz: 2, tx: 3, tz: 4, ang: 0.5 };
  const bad = { r: 1, n: 1, t: 0.1, ph: 'fight', b: Array(12).fill(0), p: [Array(22).fill(0), Array(22).fill(0)], m: [], te: [],
    e: [{ type: 'say', who: 1, text: '내 번호 010-1234-5678 www.x.com', s: 2 }, { type: 'say', who: 1, text: '링크 www.x.com' },
      { type: 'pattern', kind: 'charge', name: '카톡 abc123' }, Object.assign({ note: '연락해' }, CAST), { type: 'evil', x: 1 },
      { type: 'tele', tele: { id: 3, shape: 'circle', kind: 'stomp', x: 1, z: 2, r: 2.7, t0: 1, fill: 0.9, label: 'www.x.com', react: { 0: 0.2 } } }] };
  const c = cleanSnap(bad, 1);
  assert.ok(c);
  assert.equal(JSON.stringify(c).match(/[가-힣]|www|010/), null, '한글 · 링크 · 번호 글자가 남지 않음: ' + JSON.stringify(c.e));
  assert.deepEqual(c.e.map((e) => e.type), ['say', 'pattern', 'cast', 'tele'], '말풍선 번호 없는 say · 모르는 사건은 버림');
  assert.deepEqual(c.e[0], { type: 'say', who: 1, s: 2 });
  assert.deepEqual(c.e[3].tele, { id: 3, kind: 'stomp', shape: 'circle', x: 1, z: 2, r: 2.7, t0: 1, fill: 0.9 });
  // 모양이 틀린 묶음 (Codex 재현: { r, t:0.1, e:[] })
  assert.equal(cleanSnap({ r: 1, t: 0.1, e: [] }, 1), null);
  assert.equal(cleanSnap(snapOf(1, 1, { p: [Array(21).fill(0)] }), 1), null);
  assert.equal(cleanSnap(snapOf(1, 1, { b: Array(12).fill('x') }), 1), null);
  assert.equal(cleanSnap(snapOf(1, 1, { p: Array(5).fill(Array(22).fill(0)) }), 1), null, '사람 넷까지');
  assert.equal(cleanSnap(snapOf(1, 1, { e: Array(161).fill({ type: 'go' }) }), 1), null, '사건 160개까지');
  const BIG = { type: 'cast', who: 0, id: 'bubble', fx: 1.2345678901, fz: 2.2345678901, tx: 3.2345678901, tz: 4.2345678901, ang: 0.2345678901, tier: 1.2345678901 };
  assert.equal(cleanSnap(snapOf(1, 1, { e: Array(150).fill(BIG) }), 1), null, '합친 크기 12KB 까지');
});

test('G #5 사건마다 꼭 있어야 할 칸 · 자료형 · 자리 번호 범위 (Codex 재현: { type:"slam", hit:1 } 이 친구 화면에서 터짐)', () => {
  const tele = { id: 3, shape: 'circle', x: 1, z: 2, r: 2.7, t0: 1, fill: 0.9 };
  const keep = (e) => cleanSnap(snapOf(1, 1, { e: [e] }), 1).e;
  assert.deepEqual(keep({ type: 'slam', hit: 1, tele }), [], 'hit 가 배열이 아니면 버림');
  assert.deepEqual(keep({ type: 'slam', hit: [0, 1], tele }).length, 1);
  assert.deepEqual(keep({ type: 'slam', hit: [0, 7], tele }), [], '없는 자리 번호');
  assert.deepEqual(keep({ type: 'slam', hit: [0] }), [], 'tele 없음');
  assert.deepEqual(keep({ type: 'tele', tele: { id: 3 } }), [], 'tele 속 칸 모자람');
  assert.deepEqual(keep({ type: 'cancel', tele: { id: 3 } }).length, 1, '지우기는 id 만이면 됨');
  assert.deepEqual(keep({ type: 'cast', who: 5, id: 'tide', fx: 0, fz: 0, tx: 0, tz: 0 }), [], '사람은 둘뿐');
  assert.deepEqual(keep({ type: 'hurt', who: 0, amount: '9', x: 0, z: 0 }), [], '숫자 자리에 글');
  assert.deepEqual(keep({ type: 'minion', m: { uid: 1, x: 0, z: 0, target: 1 } })[0].m, { uid: 1, x: 0, z: 0, target: 1 });
  assert.deepEqual(keep({ type: 'minion', m: [1, 2] }), []);
  assert.deepEqual(keep({ type: 'revive', who: 1, by: null }), [{ who: 1, type: 'revive' }], '혼자 일어남(by 없음)');
  assert.deepEqual(keep({ type: 'end', cleared: 'yes' }), []);
});

test('보스 퀴즈 · 2단계 변신 · 용암 데임 사건(기획/31 · 33): 번호 · 칸 수 · 자리만 지나가고 글은 하나도 안 지나감 · 꼴이 틀리면 버림', () => {
  const keep = (e, n = 2) => cleanSnap(snapOf(1, 1, { e: [e], p: Array(n).fill(Array(22).fill(0)) }), 1).e;
  assert.deepEqual(keep({ type: 'quiz', q: 11, n: 2, dur: 8, k: 0, text: '하모니아는 음악을 에너지로', a: ['O', 'X'], name: '010-1234-5678' }), [{ type: 'quiz', q: 11, n: 2, dur: 8, k: 0 }], '문제 글 · 보기 글은 버림 — 친구 화면이 번호로 제 은행에서 찾는다');
  assert.deepEqual(keep({ type: 'quizEnd', q: 5, n: 4, c: 2, good: [0], bad: [1] }), [{ type: 'quizEnd', q: 5, n: 4, c: 2, good: [0], bad: [1] }]);
  assert.deepEqual(keep({ type: 'quizEnd', q: 5, c: 0, good: [], bad: [], skip: true })[0].skip, true);
  assert.deepEqual(keep({ type: 'quizEnd', q: 5, c: 0 }), [], '맞힌 · 쓰러진 자리 목록은 꼭 있어야 함');
  assert.deepEqual(keep({ type: 'transform', dur: 4, rad: 13.5, warn: 1.2 }), [{ type: 'transform', dur: 4, rad: 13.5, warn: 1.2 }]);
  assert.deepEqual(keep({ type: 'shrink', rad: 13.5 }), [{ type: 'shrink', rad: 13.5 }]);
  // 2단계 용암 웅덩이(기획/33): 데임 = 자리 · 숫자만 (말 · 이름은 버림)
  assert.deepEqual(keep({ type: 'burn', who: 1, amount: 80, x: 5.7, z: 5.7, text: '앗 뜨거!' }), [{ type: 'burn', who: 1, amount: 80, x: 5.7, z: 5.7 }]);
  assert.deepEqual(keep({ type: 'burn', who: 1, amount: '80', x: 0, z: 0 }), [], '숫자 자리에 글');
  assert.deepEqual(keep({ type: 'burn', who: 4, amount: 80, x: 0, z: 0 }), [], '없는 자리 번호');
  assert.deepEqual(keep({ type: 'burn', who: 0, amount: 80 }), [], '자리(x · z) 없음');
  // 꼴이 틀린 것
  assert.deepEqual(keep({ type: 'quiz', q: '11', n: 2, dur: 8 }), [], '문제 번호가 글');
  assert.deepEqual(keep({ type: 'quiz', q: 1.5, n: 2, dur: 8 }), [], '문제 번호가 정수가 아님');
  assert.deepEqual(keep({ type: 'quiz', q: 60, n: 2, dur: 8 }), [], '문제 은행 한도(60) 밖');
  assert.deepEqual(keep({ type: 'quiz', q: 3, n: 3, dur: 8 }), [], '칸은 둘이나 넷');
  assert.deepEqual(keep({ type: 'quiz', q: 3, n: 2 }), [], '시간 없음');
  assert.deepEqual(keep({ type: 'quizEnd', q: 3, c: 4, good: [], bad: [] }), [], '정답 칸 0~3');
  assert.deepEqual(keep({ type: 'quizEnd', q: 3, c: 1, good: [0, 5], bad: [] }), [], '없는 자리 번호가 섞이면 버림');
  assert.deepEqual(keep({ type: 'transform', dur: '2.5', rad: 13.5 }), []);
  assert.deepEqual(keep({ type: 'shrink' }), []);
});

test('문제 번호 한도 = 운영자 화면 문제 은행 한도(ops.js QUIZ.max) · 처음 은행은 그 안', () => {
  const req = createRequire(import.meta.url), had = globalThis.window;
  globalThis.window = globalThis;
  try {
    req('../../프로토타입/js/skills.js'); req('../../프로토타입/js/data.js'); req('../../프로토타입/js/ops.js');
    assert.equal(globalThis.DL.Ops.QUIZ.max, QUIZ_MAX, '서버 QUIZ_MAX = ops.js QUIZ.max');
    assert.ok(globalThis.DL.data.raid.quiz.length <= QUIZ_MAX);
  } finally { if (had === undefined) delete globalThis.window; }
});

test('퀴즈 · 경기장 칸 qz: 숫자 열 개(문제 번호 · 칸 수 · 남은 초 · 전체 초 · 반지름 · 변신 남은 초 · 자리 넷 버프) — 없어도 되고, 틀리면 묶음째 버림', () => {
  const ok = [11, 2, 6.5, 8, 15, 0, 10, 0, 0, 0];
  assert.deepEqual(cleanSnap(snapOf(1, 1, { qz: ok }), 1).qz, ok);
  assert.deepEqual(cleanSnap(snapOf(1, 1, { qz: [-1, 0, 0, 0, 13.5, 1.2, 0, 0, 0, 0] }), 1).qz[4], 13.5);
  assert.ok(cleanSnap(snapOf(1, 1), 1), 'qz 없는 묶음도 된다');
  assert.equal(cleanSnap(snapOf(1, 1), 1).qz, undefined);
  for (const bad of [ok.slice(0, 9), ok.concat([0]), ['11', 2, 6.5, 8, 15, 0, 0, 0, 0, 0], [1.5, 2, 6, 8, 15, 0, 0, 0, 0, 0], [60, 2, 6, 8, 15, 0, 0, 0, 0, 0], [3, 3, 6, 8, 15, 0, 0, 0, 0, 0],
    [-1, 2, 0, 0, 15, 0, 0, 0, 0, 0], [3, 2, 6, 8, 99, 0, 0, 0, 0, 0], [3, 2, -1, 8, 15, 0, 0, 0, 0, 0], [3, 2, 6, 8, 15, 0, 0, 0, 0, 1e9], 'qz', null]) {
    assert.equal(cleanSnap(snapOf(1, 1, { qz: bad }), 1), null, JSON.stringify(bad));
  }
});

test('G #6 잘못된 봇 정보로 시작해도 방이 "싸우는 중"에 갇히지 않음 (자리표를 먼저 만들고 바꿈)', () => {
  const { P, last } = rules();
  const code = P.create('A', {}).party.code;
  for (const bots of [[null], ['x', 7, []], null, 'abc', [{ name: '<b>', level: 'z' }]]) {
    assert.equal(P.start('A', { bots }).ok, true, JSON.stringify(bots));
    assert.equal(last('party:start').p.roster.filter((r) => r.bot).length, 3);
    assert.equal(P.finish('A').ok, true);
  }
  assert.equal(P.parties.get(code).started, false);
});

test('G #7 준비 · 시작 때 받은 지금 프로필이 다음 판 자리표에 (처음 들어올 때 값이 남지 않음)', () => {
  const { P, last } = rules();
  const code = P.create('A', { level: 7, skills: { dash: { level: 5 } } }).party.code;
  P.join('B', code, { level: 7, skills: { dash: { level: 5 } } });
  P.start('A'); P.finish('A');
  P.setReady('B', true, { level: 8, skills: { dash: { level: 6 } } });
  P.start('A', { profile: { level: 9, skills: { tide: { level: 2 } } } });
  const r = last('party:start').p.roster;
  assert.equal(r[1].level, 8); assert.equal(r[1].skills.dash.level, 6);
  assert.equal(r[0].level, 9); assert.equal(r[0].skills.tide.level, 2);
  P.setReady('B', true, { level: 30 });
  assert.equal(P.parties.get(code).profiles.B.level, 8, '싸우는 중인 판의 자리표는 그대로');
});

test('#7 명령은 판 번호가 지금 판과 같을 때만 (지난 판 명령을 새 판으로 붙이지 않음)', () => {
  const { P, last } = rules();
  const code = P.create('A', {}).party.code;
  P.join('B', code);
  P.start('A'); P.finish('A'); P.setReady('B', true); P.start('A');
  const run = P.parties.get(code).run;
  assert.equal(P.order('B', { type: 'move', x: 1, z: 2, r: run - 1 }).why, 'stale');
  assert.equal(P.order('B', { type: 'move', x: 1, z: 2 }).why, 'stale', '번호 없는 명령도');
  assert.equal(P.order('B', { type: 'move', x: 1, z: 2, r: run }).ok, true);
  assert.equal(last('raid:order').p.o.r, undefined, '파티장에겐 판 번호를 run 으로 따로');
});

test('#10 파티 찾기 화면에 있는 친구만 사람 자리 · 화면 밖 친구 자리는 그 판만 봇 · 시작 소식 · 명령도 판에 든 사람만', () => {
  const { P, last } = rules();
  const code = P.create('A', {}).party.code;
  P.join('B', code); P.join('C', code);
  P.start('A'); P.finish('A');                     // 첫 판 끝 → 모두 결과 화면(아직 화면에 없음)
  P.setReady('C', true);                           // C 만 파티 찾기로 돌아옴
  P.start('A', { bots: [{ name: '도윤' }] });
  const s = last('party:start');
  assert.deepEqual(s.to.players.sort(), ['A', 'C'], '시작 소식은 판에 든 사람만');
  assert.deepEqual(s.p.roster.map((r) => (r.bot ? 'bot' : r.id)), ['A', 'bot', 'C', 'bot'], 'B 자리는 이번 판 봇');
  assert.equal(P.order('B', { type: 'stop', r: s.p.run }).why, 'not-in-run');
  P.snap('A', snapOf(s.p.run));
  assert.deepEqual(last('raid:snap').to.players, ['C']);
  assert.equal(P.view(P.parties.get(code)).seats[1].inRun, false);
  P.leave('B');
  assert.notEqual(last('raid:left') && last('raid:left').p.seat, 1, '판에 없던 친구가 나가도 raid:left 없음');
});

test('#1 · #4 · #5 진짜 서버: 공개 id ≠ 토큰 · 남의 공개 id 로 hello 해도 그 아이를 못 끊음 · 한 연결 한 아이 · 바이너리 거절', async () => {
  const srv = await startServer({ port: 0, quiet: true });
  const [h, m, x] = ['지안', '민서', '하준'].map((n) => client(srv.port, n));
  try {
    const tokH = 'tok-leader-0001', tokM = 'tok-member-0002';
    const rh = await h.call('hello', { name: '지안', token: tokH });
    await m.call('hello', { name: '민서', token: tokM });
    assert.equal(rh.token, tokH, '토큰은 나만');
    assert.equal(rh.me.id, publicId(tokH)); assert.notEqual(rh.me.id, tokH);
    const code = (await h.call('party:create', {})).party.code;
    const j = await m.call('party:join', { code });
    const leaderId = j.party.leader;
    assert.notEqual(leaderId, tokH, '파티에 보이는 파티장 id 는 토큰이 아니다');
    assert.ok(j.party.seats.every((x2) => !x2 || !/^tok-/.test(x2.id)));
    // 민서가 본 파티장 id 로 다른 연결에서 hello → 새 아이가 될 뿐, 지안은 그대로
    const rx = await x.call('hello', { name: '하준', token: leaderId.replace(/[^a-z0-9-]/gi, '').padEnd(8, 'x') });
    assert.equal(rx.ok, true);
    assert.notEqual(rx.me.id, leaderId);
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(h.s.connected, true, '지안 연결이 살아 있다');
    assert.equal(srv.parties.parties.has(code), true, '방도 그대로');
    // 한 연결 한 아이 (#4)
    assert.equal((await m.call('hello', { name: '민서', token: 'tok-other-0003' })).why, 'identity');
    assert.equal((await m.call('hello', { name: '민서', token: tokM })).ok, true, '같은 아이 다시 hello 는 괜찮음');
    // 바이너리 거절 (#5)
    assert.equal((await x.call('party:create', { profile: { blob: Buffer.alloc(15000) } })).why, 'binary');
    await h.call('party:start', {});
    const run = (await m.wait('party:start')).run;
    h.s.emit('raid:snap', Object.assign(snapOf(run, 1), { pad: Buffer.alloc(15000) }));
    h.s.emit('raid:snap', snapOf(run, 2));
    await m.wait('raid:snap', 2000, (p) => p.n === 2);
    assert.equal(m.seen.filter((y) => y.ev === 'raid:snap' && y.p.n === 1).length, 0, '바이너리가 낀 상태는 안 나름');
  } finally {
    for (const c of [h, m, x]) c.s.disconnect();
    await srv.close();
  }
});
