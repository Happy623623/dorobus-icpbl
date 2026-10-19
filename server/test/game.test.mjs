// node --test server/test/ — 서버 규칙 시험 (통신 없이 Game 만)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadEngine } from '../engine.mjs';
import { Game, initialMachines, REWARD } from '../game.mjs';
import { maskChat } from '../safety.mjs';

const { faults } = loadEngine();

function setup(opt = {}) {
  const out = [];
  const g = new Game({ faults, matchWaitMs: opt.wait ?? 40, emit: (to, ev, p) => out.push({ to, ev, p }), ...opt });
  const got = (pid, ev) => out.filter((o) => o.ev === ev && (o.to.player === pid || (o.to.players || []).includes(pid) || (o.to.allBut && !o.to.allBut.includes(pid)) || o.to.all));
  const last = (pid, ev) => got(pid, ev).slice(-1)[0]?.p;
  return { g, out, got, last };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('접속: 채널 30명마다 새 채널, 처음 섬 상태는 화면과 같다', () => {
  const { g } = setup();
  const r = g.join('a', { name: '지안' });
  assert.equal(r.channel, '가상의 섬 1채널');
  assert.deepEqual(r.snapshot.machines, initialMachines());
  for (let i = 0; i < 29; i++) g.join('p' + i, { name: '친구' });
  assert.equal(g.join('late', { name: '늦게' }).channel, '가상의 섬 2채널');
});

test('짝 찾기: 기다리던 아이와 묶이고 손이 서로 다르다', () => {
  const { g, last } = setup();
  g.join('a', { name: '지안' }); g.join('b', { name: '민서' });
  assert.equal(g.findMatch('a', 'wheel-3-10').waiting, true);
  const r = g.findMatch('b', 'wheel-3-10');
  assert.ok(r.sessionId);
  const fa = last('a', 'match:found'), fb = last('b', 'match:found');
  assert.equal(fa.sessionId, fb.sessionId);
  assert.notEqual(fa.role, fb.role);
  assert.equal(fa.partner.name, '민서');
  assert.deepEqual(fa.st, faults['wheel-3-10'].fresh());
});

test('레벨 섞기: 배운 아이는 아직 안 배운 아이와 먼저 묶인다 (먼저 온 아이보다)', () => {
  const { g, last } = setup();
  g.join('knowsA', { name: '하준', dlsLevel: 4 });     // L3 무드등을 배움
  g.join('newD', { name: '도윤', dlsLevel: 1 });       // 아직 안 배움
  g.join('knowsE', { name: '예린', dlsLevel: 5 });
  // 둘 다 회로 손을 골라 기다린다(서로 안 묶임) → 코드 손으로 온 예린은 둘 다와 맞는데, 먼저 온 하준보다 안 배운 도윤과 묶인다
  g.findMatch('knowsA', 'wheel-3-10', 'circuit');
  g.findMatch('newD', 'wheel-3-10', 'circuit');
  g.findMatch('knowsE', 'wheel-3-10', 'code');
  assert.equal(last('knowsE', 'match:found').partner.name, '도윤');
  assert.equal(last('knowsE', 'match:found').mixed, true);
  assert.equal(g.tickets.length, 1);
  assert.equal(g.tickets[0].pid, 'knowsA');
});

test('같은 손을 고른 둘은 묶이지 않는다', () => {
  const { g } = setup();
  g.join('a'); g.join('b');
  g.findMatch('a', 'wheel-3-10', 'circuit');
  assert.equal(g.findMatch('b', 'wheel-3-10', 'circuit').waiting, true);
  assert.equal(g.tickets.length, 2);
});

test('30초(여기선 40ms) 안에 짝이 없으면 match:timeout, 줄에서 빠진다', async () => {
  const { g, last } = setup({ wait: 30 });
  g.join('a');
  g.findMatch('a', 'harmonia-1');
  await sleep(60);
  assert.equal(last('a', 'match:timeout').faultId, 'harmonia-1');
  assert.equal(g.tickets.length, 0);
});

function pair(g, fault = 'wheel-3-10') {
  g.join('c', { name: '코드' }); g.join('k', { name: '회로' });
  g.findMatch('c', fault, 'code');
  const r = g.findMatch('k', fault, 'circuit');
  return r.sessionId;
}

test('판 바꾸기: 남의 손 칸 · 없는 값은 거절, 내 칸은 둘에게 patch', () => {
  const { g, got } = setup();
  const sid = pair(g);
  assert.equal(g.intent('c', sid, 'ledFlip', false).why, 'not-your-hand');
  assert.equal(g.intent('c', sid, 'limit', 77).why, 'bad-value');
  assert.equal(g.intent('c', sid, 'nope', 1).why, 'not-editable');
  assert.equal(g.intent('x', sid, 'op', '<').why, 'no-session');
  const r = g.intent('c', sid, 'op', '<');
  assert.equal(r.v, 1);
  assert.equal(got('k', 'board:patch').slice(-1)[0].p.key, 'op');
  assert.equal(got('c', 'board:patch').slice(-1)[0].p.by, 'code');
});

test('가상 시험은 둘 다 준비해야 하고, 판이 바뀌면 준비가 풀린다', () => {
  const { g } = setup();
  const sid = pair(g);
  g.setReady('c', sid, true);
  assert.equal(g.test('c', sid).why, 'not-ready');
  g.setReady('k', sid, true);
  g.intent('k', sid, 'ledFlip', false);
  assert.equal(g.test('c', sid).why, 'not-ready');
});

test('통과: 판정은 화면과 같은 엔진, 전구 3번 줄 10번째가 켜지고 다른 아이들에게만 island:bulb', () => {
  const { g, got, last } = setup();
  g.join('w', { name: '구경' });
  const sid = pair(g);
  g.intent('c', sid, 'op', '<'); g.intent('c', sid, 'limit', 50); g.intent('k', sid, 'ledFlip', false);
  g.setReady('c', sid, true); g.setReady('k', sid, true);
  assert.equal(g.test('k', sid).pass, true);
  const res = last('c', 'board:result');
  assert.equal(res.result.pass, true);
  assert.deepEqual(res.solved.target, { line: 3, bulb: 10 });
  assert.deepEqual(res.solved.names, ['회로', '코드']);
  assert.equal(g.machines.wheel.lines[2], 10);
  assert.equal(g.machines.wheel.progress, 88);
  assert.equal(got('w', 'island:bulb').length, 1);
  assert.equal(got('c', 'island:bulb').length, 0);
  assert.equal(g.players.get('c').sessionId, null);
});

test('한 판 실패는 기록 문장을 둘에게 · 회차가 오른다', () => {
  const { g, last } = setup();
  const sid = pair(g);
  g.setReady('c', sid, true); g.setReady('k', sid, true);
  g.test('c', sid);
  const r = last('k', 'board:result');
  assert.equal(r.round, 1);
  assert.equal(r.result.stopCell, 'code');
  assert.ok(r.line.startsWith('1회차 — 코드에서'));
});

test('보상은 하루 3판까지 (과몰입 막기)', () => {
  const { g } = setup();
  g.join('a', { name: '연습' });
  for (let i = 0; i < 4; i++) {
    const { sessionId } = g.startAlone('a', 'coaster-2', 'circuit');
    g.intent('a', sessionId, 'irAim', 'rail');
    g.setReady('a', sessionId, true);
    assert.equal(g.test('a', sessionId).pass, true);
  }
  const st = g.players.get('a').stats;
  assert.equal(st.playsToday, REWARD.playsCap);
  assert.equal(st.records, 4);
});

test('★1 연습은 혼자 시험할 수 있고, ★2는 혼자서는 시험 못 한다', () => {
  const { g } = setup();
  g.join('a');
  const s1 = g.startAlone('a', 'coaster-2', 'circuit').sessionId;
  g.intent('a', s1, 'irAim', 'rail'); g.setReady('a', s1, true);
  assert.equal(g.test('a', s1).pass, true);
  const s2 = g.startAlone('a', 'wheel-3-10', 'code').sessionId;
  g.setReady('a', s2, true);
  assert.equal(g.test('a', s2).why, 'not-ready');
});

test('이어 하기: 혼자 내 쪽만 고쳐 두고 일어나면, 다음 아이가 그 판을 이어 받아 둘 다 이름이 남는다', () => {
  const { g, last } = setup();
  g.join('a', { name: '지안' });
  const s1 = g.startAlone('a', 'wheel-3-10', 'code').sessionId;
  g.intent('a', s1, 'op', '<'); g.intent('a', s1, 'limit', 50);
  assert.equal(g.leaveSession('a', s1).kept, 'handoff');
  g.join('b', { name: '서윤' });
  const r = g.findMatch('b', 'wheel-3-10');
  assert.equal(r.handoff, true);
  const f = last('b', 'match:found');
  assert.equal(f.role, 'circuit');
  assert.equal(f.st.op, '<');
  assert.equal(f.handoff.from, '지안');
  g.intent('b', r.sessionId, 'ledFlip', false);
  g.setReady('b', r.sessionId, true);
  assert.equal(g.test('b', r.sessionId).pass, true);
  assert.deepEqual(last('b', 'board:result').solved.names, ['서윤', '지안']);
});

test('아무것도 안 고치고 일어나면 이어 하기를 남기지 않는다', () => {
  const { g } = setup();
  g.join('a');
  const s = g.startAlone('a', 'wheel-3-10', 'code').sessionId;
  assert.equal(g.leaveSession('a', s).kept, null);
  assert.equal(g.handoffs.length, 0);
});

test('빈자리: 혼자 하는 판에 같은 고장을 찾는 아이가 바로 들어온다', () => {
  const { g, last } = setup();
  g.join('a', { name: '지안' }); g.join('b', { name: '민서' });
  const s = g.startAlone('a', 'wheel-3-10', 'code').sessionId;
  const r = g.findMatch('b', 'wheel-3-10');
  assert.equal(r.sessionId, s);
  assert.equal(last('b', 'match:found').role, 'circuit');
  assert.equal(last('a', 'partner:joined').partner.name, '민서');
});

test('짝이 나가면 남은 아이에게 알리고, 측정기를 넘기고, 빈자리가 열린다', () => {
  const { g, last } = setup();
  const sid = pair(g);
  g.leaveSession('k', sid);
  assert.equal(last('c', 'partner:left').name, '회로');
  assert.equal(g.sessions.get(sid).meter, 'c');
  g.join('n', { name: '새짝' });
  assert.equal(g.findMatch('n', 'wheel-3-10').sessionId, sid);
});

test('끊기면 줄에서 빠지고 판에서 일어난 것으로 친다', () => {
  const { g, last } = setup();
  g.join('a'); g.findMatch('a', 'wheel-3-10');
  g.leave('a');
  assert.equal(g.tickets.length, 0);
  const sid = pair(g);
  g.leave('k');
  assert.equal(last('c', 'partner:left').why, 'disconnect');
});

test('측정기는 하나: 든 사람만 재고, 넘기면 바뀐다', () => {
  const { g, last } = setup();
  const sid = pair(g);
  assert.equal(g.measure('c', sid, 'pin:A0').ok, false);
  assert.equal(g.measure('k', sid, 'pin:A0').m.v, 10);
  assert.equal(last('c', 'meter:reading').m.text.startsWith('빛 값 10'), true);
  g.giveMeter('k', sid);
  assert.equal(g.measure('c', sid, 'sensor').ok, true);
});

test('빠른 말은 정해진 말만 그대로, 나머지는 가림 규칙을 거친 채팅', () => {
  const { g, last } = setup();
  const sid = pair(g);
  g.quick('c', sid, '여기!');
  assert.equal(last('k', 'chat:post').kind, 'quick');
  g.quick('c', sid, '긴 다리가 +야. 뒤집어 줘');
  assert.equal(last('k', 'chat:post').kind, 'quick');
  g.quick('c', sid, '내 번호 010-1234-5678');
  assert.equal(last('k', 'chat:post').text.includes('1234'), false);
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
  const ok = maskChat('좋아 같이 하자! 3번 줄 고치자');
  assert.equal(ok.masked, false);
  assert.equal(ok.text, '좋아 같이 하자! 3번 줄 고치자');
  assert.equal(maskChat('가'.repeat(200)).text.length, 80);
});

test('채널 채팅은 채널에만, 최근 30개를 접속할 때 준다', () => {
  const { g, out } = setup();
  g.join('a', { name: '지안' });
  for (let i = 0; i < 35; i++) g.chat('a', '안녕 ' + i);
  const r = g.join('b', { name: '민서' });
  assert.equal(r.chat.length, 30);
  assert.equal(out.filter((o) => o.ev === 'chat:post')[0].to.channel, '가상의 섬 1채널');
});

test("'이 개념 배웠어요' 표시가 레벨 섞기에 쓰인다", () => {
  const { g, last } = setup();
  g.join('x', { name: '배움', dlsLevel: 1 });
  g.join('y', { name: '처음', dlsLevel: 1 });
  g.join('z', { name: '셋째', dlsLevel: 1 });
  g.updateProfile('x', { learned: ['light-sensor'] });
  g.findMatch('x', 'wheel-3-10', 'circuit');
  g.findMatch('y', 'wheel-3-10', 'circuit');
  // 셋째(안 배움)는 먼저 온 '처음'보다 '배움'과 묶인다
  g.findMatch('z', 'wheel-3-10', 'code');
  assert.equal(last('z', 'match:found').partner.name, '배움');
});

test('신고는 남고, 메시지 id · 사유 길이가 제한된다', () => {
  const { g } = setup();
  g.join('a');
  const r = g.report('a', 'b', 'm1', '가'.repeat(100));
  assert.ok(r.ok);
  assert.equal(g.reports[0].reason.length, 40);
});
