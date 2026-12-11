// 진짜 서버 + 소켓 손님: 셋이 한 채널 → 가린 채팅이 나머지 둘에게 1초 안 · 접속 목록 · 새로고침(같은 토큰) 이어 받기 · DB 에 남는가 · 다시 켜도 남는가
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io as connect } from 'socket.io-client';
import { startServer, publicId } from '../index.mjs';

function client(port, name, extra = {}) {
  const s = connect('http://localhost:' + port, { transports: ['websocket'], forceNew: true });
  const seen = [];
  s.onAny((ev, p) => seen.push({ ev, p, t: Date.now() }));
  const call = (ev, p) => new Promise((r) => s.emit(ev, p, r));
  const wait = (ev, ms = 3000, pred = () => true) => new Promise((res, rej) => {
    const hit = seen.find((x) => x.ev === ev && pred(x.p));
    if (hit) return res(hit);
    const t = setTimeout(() => { s.offAny(f); rej(new Error(name + ': ' + ev + ' 안 옴')); }, ms);
    const f = (e, p) => { if (e === ev && pred(p)) { clearTimeout(t); s.offAny(f); res({ ev, p, t: Date.now() }); } };
    s.onAny(f);
  });
  const lastPresence = () => seen.filter((x) => x.ev === 'presence').slice(-1)[0]?.p;
  return { s, seen, call, wait, lastPresence, hello: (more = {}) => call('hello', { name, ...extra, ...more }) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const gone = (sock, ms = 2000) => new Promise((res, rej) => {
  if (!sock.connected) return res();
  const t = setTimeout(() => rej(new Error('연결이 안 끊김')), ms);
  sock.once('disconnect', (why) => { clearTimeout(t); res(why); });
});

test('셋이 한 채널: 가린 채팅이 나머지 둘에게 1초 안 · 접속 목록 3명 · DB 에 가린 글 · 신고', async () => {
  const srv = await startServer({ port: 0, quiet: true });
  const [a, b, c] = ['지안', '민서', '서윤'].map((n) => client(srv.port, n));
  try {
    // hello 전에는 아무것도 못 한다
    assert.equal((await a.call('chat:send', { text: '안녕' })).why, 'hello-first');
    const hs = [];
    for (const x of [a, b, c]) hs.push(await x.hello({ color: '#336699' }));
    for (const h of hs) {
      assert.equal(h.ok, true);
      assert.deepEqual(Object.keys(h).sort(), ['channel', 'chat', 'me', 'ok', 'online', 'token']);
      assert.equal(h.channel, '가상의 섬 1채널');
      assert.equal(h.me.id, publicId(h.token), '공개 id = 토큰의 해시');
      assert.notEqual(h.me.id, h.token);
    }
    assert.equal(hs[2].online, 3);
    const pres = (await a.wait('presence', 1000, (p) => p.total === 3)).p;
    assert.equal(pres.online, 3);
    assert.deepEqual(pres.people.map((p) => p.name).sort(), ['민서', '서윤', '지안']);
    assert.ok(pres.people.every((p) => /^u[\w-]{16}$/.test(p.id)), '접속 목록에도 공개 id 만');

    const t0 = Date.now();
    const ack = await c.call('chat:send', { text: '내 카톡 아이디 abc1234 · 010-1234-5678' });
    assert.equal(ack.ok, true);
    assert.equal(ack.masked, true);
    for (const x of [a, b]) {
      const got = await x.wait('chat:post', 1000, (p) => p.from === '서윤');
      assert.ok(got.t - t0 < 1000, '도착 ' + (got.t - t0) + 'ms');
      assert.equal(got.p.kind, 'chat');
      assert.equal(got.p.fromId, hs[2].me.id);
      assert.equal(got.p.masked, true);
      assert.equal(got.p.text, ack.text);
      assert.equal(/abc1234|5678/.test(got.p.text), false);
    }
    const msgId = a.seen.find((x) => x.ev === 'chat:post').p.id;
    const rep = await a.call('report', { targetId: hs[2].me.id, messageId: msgId, reason: '연락처' });
    assert.equal(rep.ok, true);
    assert.ok(rep.id);

    const health = await (await fetch('http://localhost:' + srv.port + '/health')).json();
    assert.deepEqual(health, { ok: true, online: 3, store: 'pglite(메모리)' });

    await srv.store.flush();
    const cm = await srv.store.db.query('SELECT channel_name, student_id, text_masked, masked FROM chat_message');
    assert.equal(cm.rows.length, 1);
    assert.equal(cm.rows[0].text_masked, ack.text, '가린 글만 남는다');
    assert.equal(/abc1234|5678/.test(cm.rows[0].text_masked), false);
    assert.equal(cm.rows[0].masked, true);
    assert.equal(cm.rows[0].student_id, hs[2].me.id);
    // 글 신고: 대상 글은 report_message, 쓴 아이는 chat_message 에서 (BCNF — report 에 다시 적지 않는다)
    const rp = await srv.store.db.query('SELECT r.reporter_id, m.student_id AS target_id, rm.message_id, r.reason FROM report r JOIN report_message rm ON rm.report_id = r.id JOIN chat_message m ON m.id = rm.message_id');
    assert.deepEqual(rp.rows, [{ reporter_id: hs[0].me.id, target_id: hs[2].me.id, message_id: msgId, reason: '연락처' }]);
    assert.equal((await srv.store.db.query('SELECT count(*)::int AS n FROM report_student')).rows[0].n, 0, '글 신고는 사람 신고 표에 안 들어간다');
    const who = await srv.store.db.query('SELECT display_name FROM student WHERE id = $1', [hs[0].me.id]);
    assert.equal(who.rows[0].display_name, '지안', '신고해도 신고자 이름이 바뀌지 않는다');
    const m = await (await fetch('http://localhost:' + srv.port + '/api/metrics')).json();
    assert.deepEqual(Object.keys(m), ['체류', '주 2일 이상 접속', '채팅', '신고']);
    assert.equal(m['채팅'].값, 1);
    assert.equal(m['채팅'].가림, 1);
    assert.equal(m['신고'].값, 1);
  } finally {
    [a, b, c].forEach((x) => x.s.close());
    await srv.close();
  }
});

test('새로고침: 같은 토큰으로 새 연결이 hello 하면 같은 공개 id · 앞 연결은 끊기고 · 접속 목록은 그대로', async () => {
  const srv = await startServer({ port: 0, quiet: true });
  const a = client(srv.port, '지안'), b = client(srv.port, '민서'), c = client(srv.port, '서윤');
  let a2 = null;
  try {
    const ha = await a.hello({ token: 'kid-token-0001' });
    assert.equal(ha.token, 'kid-token-0001');
    await b.hello(); await c.hello();
    // 한 연결 = 한 아이: 같은 연결로 다른 아이가 되려 하면 거절
    assert.equal((await a.call('hello', { token: 'other-kid-0002' })).why, 'identity');
    // 남이 받은 공개 id 를 토큰으로 써도 그 아이가 되지 않는다
    const fake = client(srv.port, '가짜');
    const hf = await fake.hello({ token: ha.me.id });
    assert.notEqual(hf.me.id, ha.me.id);
    fake.s.close();
    await b.wait('presence', 2000, (p) => p.total === 3);

    a2 = client(srv.port, '지안');
    const cut = gone(a.s);
    const h2 = await a2.hello({ token: 'kid-token-0001' });
    assert.equal(h2.ok, true);
    assert.equal(h2.me.id, ha.me.id, '같은 아이');
    assert.equal(h2.channel, ha.channel);
    await cut;
    assert.equal(a.s.connected, false, '앞 연결은 끊김');
    await sleep(150);
    const p = b.lastPresence();
    assert.equal(p.total, 3);
    assert.equal(p.online, 3);
    assert.equal(p.people.filter((x) => x.id === ha.me.id).length, 1, '한 번만');
    assert.equal(srv.game.onlineCount(), 3);
    // 이어 받은 연결로 채팅이 그대로 된다
    await a2.call('chat:send', { text: '다시 왔어' });
    assert.equal((await b.wait('chat:post', 1000, (q) => q.text === '다시 왔어')).p.fromId, ha.me.id);
    // 진짜로 나가면 목록에서 빠진다
    a2.s.close();
    const after = (await b.wait('presence', 2000, (q) => q.total === 2)).p;
    assert.equal(after.people.some((x) => x.id === ha.me.id), false);
  } finally {
    [a, b, c, a2].forEach((x) => x && x.s.close());
    await srv.close();
  }
});

test('서버를 껐다 켜도 채팅 · 접속 기록이 남는다 (PGlite 파일)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dl-db-'));
  try {
    let srv = await startServer({ port: 0, quiet: true, dbDir: dir });
    const a = client(srv.port, '연습');
    const h = await a.hello();
    await a.call('chat:send', { text: '남아 있어라' });
    a.s.close();
    // 끊긴 뒤 접속 기록이 쓰일 때까지
    for (let i = 0; i < 40 && srv.game.onlineCount() > 0; i++) await sleep(25);
    await srv.store.flush();
    await srv.close();
    srv = await startServer({ port: 0, quiet: true, dbDir: dir });
    try {
      const cm = await srv.store.db.query('SELECT student_id, text_masked FROM chat_message');
      assert.deepEqual(cm.rows, [{ student_id: h.me.id, text_masked: '남아 있어라' }]);
      const v = await srv.store.db.query('SELECT student_id FROM visit');
      assert.deepEqual(v.rows.map((r) => r.student_id), [h.me.id]);
      const m = await srv.store.metrics();
      assert.equal(m['체류'].아이, 1);
      assert.equal(m['채팅'].값, 1);
    } finally {
      await srv.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
