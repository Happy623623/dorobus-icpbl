// node --test server/test/ — 서버 규칙 시험 (통신 없이 Game 만): 채널 · 접속 목록 · 채팅 가림 · 신고
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, cleanName } from '../game.mjs';
import { maskChat } from '../safety.mjs';

function setup(opt = {}) {
  const out = [];
  const g = new Game({ emit: (to, ev, p) => out.push({ to, ev, p }), ...opt });
  const last = (ev) => out.filter((o) => o.ev === ev).slice(-1)[0];
  return { g, out, last };
}

test('접속: 처음 답은 { me, channel, chat, online }, 이름 · 색은 정리하고 xp 같은 다른 칸은 읽지 않는다', () => {
  const { g } = setup();
  const r = g.join('a', { name: '지안<b>!', color: '#123456', xp: { M: 5000 } });
  assert.deepEqual(Object.keys(r).sort(), ['channel', 'chat', 'me', 'online']);
  assert.deepEqual(r.me, { id: 'a', name: '지안b', color: '#123456' });
  assert.equal(r.channel, '가상의 섬 1채널');
  assert.deepEqual(r.chat, []);
  assert.equal(r.online, 1);
  assert.deepEqual(Object.keys(g.players.get('a')).sort(), ['channel', 'color', 'id', 'name', 'online'], 'xp 가 남지 않는다');
  // 이상한 색 · 빈 이름은 앞 값 · 기본값
  const r2 = g.join('a', { name: '', color: 'red' });
  assert.deepEqual(r2.me, { id: 'a', name: '지안b', color: '#123456' });
  assert.equal(g.join('b', {}).me.name, '친구');
  assert.equal(cleanName('아주아주긴이름입니다'), '아주아주긴이름입');
});

test('채널 정원 30: 31번째 아이는 2채널로, 나간 자리는 다시 찬다', () => {
  const { g } = setup();
  for (let i = 0; i < 30; i++) assert.equal(g.join('k' + i, { name: '아이' + i }).channel, '가상의 섬 1채널');
  assert.equal(g.join('late', { name: '늦게' }).channel, '가상의 섬 2채널');
  assert.equal(g.onlineCount(), 31);
  g.leave('k0');
  assert.equal(g.join('next', {}).channel, '가상의 섬 1채널');
  // 다시 들어온 아이는 앞 채널로
  assert.equal(g.join('late', {}).channel, '가상의 섬 2채널');
});

test('접속 목록: 들어오고 나갈 때 그 채널에 presence { channel, online, total, people }', () => {
  const { g, last } = setup({ channelCap: 2 });
  g.join('a', { name: '지안' });
  g.join('b', { name: '민서' });
  g.join('c', { name: '서윤' });   // 2채널
  let p = last('presence');
  assert.deepEqual(p.to, { channel: '가상의 섬 2채널' });
  assert.deepEqual(p.p, { channel: '가상의 섬 2채널', online: 1, total: 3, people: [{ id: 'c', name: '서윤', color: '#7CC79A' }] });
  g.leave('b');
  p = last('presence');
  assert.deepEqual(p.to, { channel: '가상의 섬 1채널' });
  assert.equal(p.p.online, 1);
  assert.equal(p.p.total, 2);
  assert.deepEqual(p.p.people.map((x) => x.id), ['a']);
  assert.equal(g.players.get('b').online, false);
  g.leave('nobody');   // 모르는 아이는 조용히 넘어간다
});

test('채팅 가림: 전화번호 · 메일 · 링크 · 연락처 아이디 · 욕', () => {
  const cases = [
    ['내 번호 010-1234-5678 이야', '1234'],
    ['01012345678', '5678'],
    ['카톡 아이디 abc123 추가해', 'abc123'],
    ['인스타 @doroland_kid', 'doroland_kid'],
    ['mail me a.b@gmail.com', 'gmail'],
    ['여기 봐 https://example.com/x', 'example'],
    ['ㅅㅂ 왜 안돼', 'ㅅㅂ']
  ];
  for (const [inp, gone] of cases) {
    const m = maskChat(inp);
    assert.equal(m.masked, true, inp);
    assert.equal(m.text.includes(gone), false, inp + ' → ' + m.text);
  }
  const ok = maskChat('좋아 같이 하자! 보스 3번 남았다');
  assert.equal(ok.masked, false);
  assert.equal(ok.text, '좋아 같이 하자! 보스 3번 남았다');
  assert.equal(maskChat('가'.repeat(200)).text.length, 80);
});

test('채팅: 가린 글이 채널에 chat:post, 답은 { ok, masked, text }, 빈 글 · 모르는 아이는 거절', () => {
  const store = { chats: [], saveChat(m, ch) { this.chats.push({ m, ch }); } };
  const { g, last } = setup({ store });
  g.join('a', { name: '지안' });
  const r = g.chat('a', '내 번호 010-1234-5678');
  assert.equal(r.ok, true);
  assert.equal(r.masked, true);
  assert.equal(r.text.includes('5678'), false);
  const post = last('chat:post');
  assert.deepEqual(post.to, { channel: '가상의 섬 1채널' });
  assert.deepEqual(Object.keys(post.p).sort(), ['at', 'from', 'fromId', 'id', 'kind', 'masked', 'text']);
  assert.equal(post.p.kind, 'chat');
  assert.equal(post.p.from, '지안');
  assert.equal(post.p.fromId, 'a');
  assert.equal(post.p.text, r.text);
  assert.equal(store.chats.length, 1);
  assert.equal(store.chats[0].ch, '가상의 섬 1채널');
  assert.equal(store.chats[0].m.text.includes('5678'), false, '저장도 가린 글만');
  assert.equal(g.chat('a', '   ').ok, false);
  assert.equal(g.chat('ghost', '안녕').ok, false);
});

test('채널 채팅은 채널에만, 최근 30개를 접속할 때 준다', () => {
  const { g, out } = setup({ channelCap: 2 });
  g.join('a', { name: '지안' });
  for (let i = 0; i < 35; i++) g.chat('a', '안녕 ' + i);
  const r = g.join('b', { name: '민서' });
  assert.equal(r.chat.length, 30);
  assert.equal(r.chat[0].text, '안녕 5');
  assert.equal(r.chat[29].text, '안녕 34');
  assert.ok(out.filter((o) => o.ev === 'chat:post').every((o) => o.to.channel === '가상의 섬 1채널'));
  // 2채널 아이는 1채널 글을 받지 않는다
  const c = g.join('c', { name: '서윤' });
  assert.equal(c.channel, '가상의 섬 2채널');
  assert.deepEqual(c.chat, []);
  g.chat('c', '2채널 안녕');
  assert.equal(g.join('d', {}).chat.length, 1);
  assert.equal(g.join('b', {}).chat.length, 30, '1채널 기록은 그대로');
});

test('신고는 남고, 대상 · 메시지 id · 사유 길이가 제한된다', () => {
  const store = { reps: [], saveReport(r) { this.reps.push(r); } };
  const { g } = setup({ store });
  g.join('a', { name: '지안' });
  const r = g.report('a', 'b'.repeat(100), 'm'.repeat(100), '가'.repeat(100));
  assert.equal(r.ok, true);
  assert.ok(r.id);
  const rep = g.reports[0];
  assert.equal(rep.id, r.id);
  assert.equal(rep.reason.length, 40);
  assert.equal(rep.target.length, 40);
  assert.equal(rep.messageId.length, 40);
  assert.equal(rep.byName, '지안');
  assert.equal(store.reps.length, 1);
  assert.equal(g.report('a', 'b', null, null).ok, true);
  assert.equal(g.reports[1].messageId, null);
  assert.equal(g.reports[1].reason, '');
});
