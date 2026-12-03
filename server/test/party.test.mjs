// 토벌 진짜 파티 (party.mjs): 방 규칙만 한 번 · 진짜 서버 + 소켓 손님으로 파티장 중계 한 바퀴
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { Parties, cleanOrder, cleanProfile } from '../party.mjs';
import { startServer } from '../index.mjs';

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
  assert.equal(P.order('B', { type: 'move', x: 1, z: 2 }).why, 'not-started');
  P.start('A');
  assert.equal(P.order('B', { type: 'move', x: 1.23456, z: -999 }).ok, true);
  assert.deepEqual(last('raid:order'), { to: { player: 'A' }, ev: 'raid:order', p: { run: 1, seat: 1, o: { type: 'move', x: 1.23, z: -60 } } });
  assert.equal(P.order('B', { type: 'cast', id: 'nuke', x: 0, z: 0 }).why, 'bad-order');
  assert.equal(P.order('B', { type: 'move', x: 'a', z: 0 }).why, 'bad-order');
  assert.equal(P.order('A', { type: 'stop' }).why, 'host');
  assert.equal(P.snap('B', { r: 1 }).why, 'not-host');
  assert.equal(P.snap('A', { r: 99 }).why, 'bad-snap', '지난 판 상태는 안 나름');
  assert.equal(P.snap('A', { r: 1, t: 1 }).to, 2);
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
    m.s.emit('raid:order', { type: 'move', x: 3, z: 4 });
    const o = await h.wait('raid:order');
    assert.deepEqual(o, { run: sm.run, seat: 1, o: { type: 'move', x: 3, z: 4 } });
    // 파티장 상태 → 친구 (1초에 15번 보내도 다 간다)
    for (let i = 0; i < 15; i++) h.s.emit('raid:snap', { r: sm.run, n: i, t: i / 15 });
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
    for (let i = 0; i < 60; i++) h.s.emit('raid:snap', { r: run, n: i });
    await new Promise((r) => setTimeout(r, 300));
    const got = m.seen.filter((x) => x.ev === 'raid:snap').length;
    assert.ok(got >= 30 && got <= 40, '1초 40개까지만: ' + got);
    assert.equal((await h.call('party:finish', {})).ok, true, '다른 이벤트는 그대로 됨');
  } finally {
    for (const c of [h, m]) c.s.disconnect();
    await srv.close();
  }
});
