// node --test server/test/ — 서버 규칙 시험 (통신 없이 Game 만)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { loadEngine, PROTO_DIR, FAULT_DIR } from '../engine.mjs';
import { Game, initialMachines, REWARD, RULES, levelOf, gradeOf } from '../game.mjs';
import { maskChat } from '../safety.mjs';
import { loadFaults, loadConcepts, validate } from '../../프로토타입/tools/pack-faults.mjs';

const { faults } = loadEngine();

// 시험 아이는 메이킹 · 컴퓨팅 Lv.4 로 시작한다 (★3 까지 앉을 수 있고, 도우미 Lv.5 는 아님). 자리 조건 시험은 xp 를 따로 준다
const SKILLED = { M: 300, C: 300 };
function setup(opt = {}) {
  const out = [];
  const g = new Game({ faults, matchWaitMs: opt.wait ?? 40, emit: (to, ev, p) => out.push({ to, ev, p }), ...opt });
  const join0 = g.join.bind(g);
  g.join = (pid, info = {}) => join0(pid, { xp: SKILLED, ...info });
  const got = (pid, ev) => out.filter((o) => o.ev === ev && (o.to.player === pid || (o.to.players || []).includes(pid) || (o.to.allBut && !o.to.allBut.includes(pid)) || o.to.all));
  const last = (pid, ev) => got(pid, ev).slice(-1)[0]?.p;
  return { g, out, got, last };
}
// 관람차 3번 줄 무드등을 정답으로 고치고 시험한다 (코드 손 c · 회로 손 k)
function fixWheel(g, sid, c = 'c', k = 'k') {
  g.intent(c, sid, 'op', '<'); g.intent(c, sid, 'limit', 50); g.intent(k, sid, 'ledFlip', false);
  g.setReady(c, sid, true); g.setReady(k, sid, true);
  return g.test(k, sid);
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

test('도우미 짝 먼저: 그 자리 분야가 낮은 아이는, 먼저 온 아이보다 그 분야 Lv.5 짝과 먼저 묶인다', () => {
  const { g, last } = setup();
  g.join('low', { name: '도윤', xp: { M: 100, C: 100 } });     // 메이킹 Lv.2 · 컴퓨팅 Lv.2
  g.join('pro', { name: '하준', xp: { M: 100, C: 600 } });     // 컴퓨팅 Lv.7
  g.join('new', { name: '예린', xp: { M: 100, C: 100 } });     // 컴퓨팅 Lv.2
  // 둘 다 코드 손(컴퓨팅)을 골라 기다린다 → 회로 손으로 온 도윤은 둘 다와 맞는데, 먼저 온 예린보다 컴퓨팅이 센 하준과 묶인다
  g.findMatch('new', 'wheel-3-10', 'code');
  g.findMatch('pro', 'wheel-3-10', 'code');
  g.findMatch('low', 'wheel-3-10', 'circuit');
  assert.equal(last('low', 'match:found').partner.name, '하준');
  assert.equal(last('low', 'match:found').helperPair, true);
  assert.equal(g.tickets.length, 1);
  assert.equal(g.tickets[0].pid, 'new');
});

test('도우미가 생기지 않으면 먼저 온 아이와 묶인다', () => {
  const { g, last } = setup();
  g.join('a', { name: '먼저' }); g.join('b', { name: '나중' }); g.join('c', { name: '셋째' });
  g.findMatch('a', 'wheel-3-10', 'code');
  g.findMatch('b', 'wheel-3-10', 'code');
  g.findMatch('c', 'wheel-3-10', 'circuit');
  assert.equal(last('c', 'match:found').partner.name, '먼저');
  assert.equal(last('c', 'match:found').helperPair, false);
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

test('통과: 판정은 화면과 같은 엔진, 전구 3번 줄 10번째가 켜지고 다른 아이들에게만 island:bulb (등급 포함)', () => {
  const { g, got, last } = setup();
  g.join('w', { name: '구경' });
  const sid = pair(g);
  assert.equal(fixWheel(g, sid).pass, true);
  const res = last('c', 'board:result');
  assert.equal(res.result.pass, true);
  assert.deepEqual(res.solved.target, { line: 3, bulb: 10 });
  assert.deepEqual(res.solved.names, ['회로', '코드']);
  assert.equal(res.solved.grade, 'S');
  assert.equal(g.machines.wheel.lines[2], 10);
  assert.equal(g.machines.wheel.progress, 88);
  assert.equal(got('w', 'island:bulb').length, 1);
  assert.equal(last('w', 'island:bulb').grade, 'S');
  assert.equal(last('w', 'island:bulb').upgrade, false);
  assert.equal(got('c', 'island:bulb').length, 0);
  assert.equal(g.players.get('c').sessionId, null);
  assert.equal(g.snapshot().bulbGrades['wheel:3:10'], 'S');
  assert.equal(g.join('late', { name: '늦게' }).snapshot.bulbGrades['wheel:3:10'], 'S');
});

/* ───────── 능력치 · 등급 (기획/24) ───────── */

test('규칙 숫자는 rules.json 한 곳: 서버 RULES = 화면 묶음 DL.RULES', () => {
  const file = JSON.parse(readFileSync(join(FAULT_DIR, 'rules.json'), 'utf8'));
  assert.deepEqual(RULES, file);
  const require = createRequire(import.meta.url);
  const keep = globalThis.DL;
  globalThis.DL = {};
  require(join(PROTO_DIR, 'js', 'faults-data.js'));
  assert.deepEqual(globalThis.DL.RULES, file);
  globalThis.DL = keep;
  assert.equal(REWARD.playsCap, file.playsCap);
  assert.equal(levelOf(0), 1); assert.equal(levelOf(99), 1); assert.equal(levelOf(100), 2); assert.equal(levelOf(450), 5);
});

test('고장 JSON 검사: level 이 있으면 거절, fields · hintSteps 는 꼭 있어야', () => {
  const list = loadFaults();
  const concepts = loadConcepts();
  assert.deepEqual(validate(list, concepts), []);
  const bad = list.map((d) => ({ ...d }));
  bad[0].level = 3;
  delete bad[1].fields;
  bad[2].hintSteps = ['하나'];
  bad[3].hints = ['예전 이름'];
  const errs = validate(bad, concepts).join('\n');
  assert.match(errs, /level 은 쓰지 않는다/);
  assert.match(errs, /fields 없음/);
  assert.match(errs, /hintSteps 는 글 3개/);
  assert.match(errs, /hints 가 아니라 hintSteps/);
  assert.equal(validate(list, { levels: [] }).length > 0, true, '수업 레벨 묶음 개념 표는 거절');
});

test('등급은 사람마다 연 힌트 수로: 0개 S · 1개 A · 2~3개 B, 줄여 보내도 내려가지 않는다', () => {
  assert.deepEqual([0, 1, 2, 3].map((n) => gradeOf(n)), ['S', 'A', 'B', 'B']);
  const { g, got } = setup();
  const sid = pair(g);
  assert.equal(g.hint('k', sid, 2).grade, 'B');
  assert.equal(g.hint('k', sid, 0).n, 2, '줄여 보내면 무시');
  assert.equal(g.hint('c', sid, 1).grade, 'A');
  assert.equal(g.hint('c', sid, 9).n, 3, '3개보다 많이는 없음');
  assert.equal(g.hint('x', sid, 1).ok, false);
  assert.equal(g.hint('c', sid, -1).ok, false);
  const { g: g2, got: got2 } = setup();
  const sid2 = pair(g2);
  g2.hint('c', sid2, 1);                          // 코드 손만 힌트 1개
  fixWheel(g2, sid2);
  const rc = got2('c', 'player:reward').slice(-1)[0].p, rk = got2('k', 'player:reward').slice(-1)[0].p;
  assert.equal(rc.grade, 'A');
  assert.equal(rk.grade, 'S', '짝이 힌트를 봐도 내 등급은 그대로');
  assert.equal(got.length >= 0, true);
});

test('경험치는 내 자리 분야에만: grades[g].xp × 별, 빛 조각 · 고장별 최고 등급도 남는다', () => {
  const { g, last } = setup();
  const sid = pair(g);                             // ★2 관람차: 회로 = M, 코드 = C
  g.hint('c', sid, 2);
  fixWheel(g, sid);
  const k = last('k', 'player:reward'), c = last('c', 'player:reward');
  // 모양: { faultId, capOk, helper, grade, field, xpGain, levelUp, stats }
  assert.deepEqual(Object.keys(k).sort(), ['capOk', 'faultId', 'field', 'grade', 'helper', 'levelUp', 'stats', 'xpGain']);
  assert.equal(k.field, 'M'); assert.equal(k.grade, 'S'); assert.equal(k.xpGain, RULES.grades.S.xp * 2);
  assert.deepEqual(k.stats.xp, { M: 300 + 80, C: 300, I: 0, D: 0 });
  assert.equal(k.stats.shards, RULES.grades.S.shards);
  assert.deepEqual(k.stats.best, { 'wheel-3-10': 'S' });
  assert.equal(k.levelUp, false);
  assert.equal(c.field, 'C'); assert.equal(c.grade, 'B'); assert.equal(c.xpGain, RULES.grades.B.xp * 2);
  assert.deepEqual(c.stats.xp, { M: 300, C: 330, I: 0, D: 0 });
  assert.equal(c.stats.shards, RULES.grades.B.shards);
  assert.equal(c.stats.cells, 1000 + RULES.cellsPerPlay);
  // 다시 고쳐 S 를 받으면 최고 등급이 오른다 (내려가지는 않음)
  const sid2 = pair(g);
  fixWheel(g, sid2);
  assert.equal(last('c', 'player:reward').stats.best['wheel-3-10'], 'S');
  // 레벨이 오르면 levelUp
  const { g: g3, last: last3 } = setup();
  g3.join('c', { name: '코드', xp: { M: 300, C: 390 } }); g3.join('k', { name: '회로' });
  g3.findMatch('c', 'wheel-3-10', 'code'); const s3 = g3.findMatch('k', 'wheel-3-10', 'circuit').sessionId;
  fixWheel(g3, s3);
  assert.equal(last3('c', 'player:reward').levelUp, true);
});

test('자리 조건: 그 자리 분야 레벨이 모자라면 앉지 못한다 (★1 은 누구나)', () => {
  const { g } = setup();
  g.join('n', { name: '처음', xp: {} });           // 모두 Lv.1
  assert.deepEqual(g.findMatch('n', 'wheel-3-10', 'circuit'), { ok: false, why: 'level', need: 2, field: 'M' });
  assert.deepEqual(g.findMatch('n', 'harmonia-1', 'code'), { ok: false, why: 'level', need: 4, field: 'C' });
  assert.equal(g.findMatch('n', 'wheel-3-10').why, 'level');
  assert.equal(g.startAlone('n', 'wheel-3-10', 'code').why, 'level');
  assert.equal(g.tickets.length, 0);
  assert.ok(g.startAlone('n', 'coaster-2', 'circuit').sessionId, '★1 연습은 Lv.1 도 앉는다');
  // 한 자리만 되면 그 자리로 줄을 선다
  g.join('m', { name: '메이커', xp: { M: 100 } });
  assert.equal(g.findMatch('m', 'wheel-3-10', 'code').why, 'level');
  assert.equal(g.findMatch('m', 'wheel-3-10').waiting, true);
  assert.equal(g.tickets[0].role, 'circuit');
  // 시드는 0~5000 으로 자른다
  g.join('big', { name: '큰수', xp: { M: 99999, C: -5, I: 'x' } });
  assert.deepEqual(g.players.get('big').stats.xp, { M: 5000, C: 0, I: 0, D: 0 });
});

test('빈자리에도 자리 조건: 낮은 아이는 열린 판에 들어가지 않고 줄을 선다', () => {
  const { g } = setup();
  g.join('a', { name: '지안' });
  const s = g.startAlone('a', 'wheel-3-10', 'code').sessionId;
  g.join('n', { name: '처음', xp: { C: 100 } });   // 컴퓨팅만 Lv.2 → 빈 회로 자리(M)는 안 됨
  const r = g.findMatch('n', 'wheel-3-10');
  assert.equal(r.waiting, true);
  assert.equal(g.sessions.get(s).seats.circuit, null);
});

test('도우미: 내 자리 분야 Lv.5 이상 · 짝은 그 분야가 아직 낮을 때만', () => {
  const { g, last } = setup();
  g.join('c', { name: '코드', xp: { M: 300, C: 500 } });   // 컴퓨팅 Lv.6
  g.join('k', { name: '회로', xp: { M: 300, C: 100 } });   // 컴퓨팅 Lv.2
  g.findMatch('c', 'wheel-3-10', 'code');
  const sid = g.findMatch('k', 'wheel-3-10', 'circuit').sessionId;
  fixWheel(g, sid);
  assert.equal(last('c', 'player:reward').helper, true);
  assert.equal(last('k', 'player:reward').helper, false, '회로 자리(M)는 둘 다 Lv.4');
  assert.equal(g.players.get('c').stats.helped, 1);
  // 짝도 그 분야가 높으면 도우미가 아니다
  const { g: g2, last: last2 } = setup();
  g2.join('c', { name: '코드', xp: { M: 300, C: 500 } }); g2.join('k', { name: '회로', xp: { M: 300, C: 400 } });
  g2.findMatch('c', 'wheel-3-10', 'code');
  fixWheel(g2, g2.findMatch('k', 'wheel-3-10', 'circuit').sessionId);
  assert.equal(last2('c', 'player:reward').helper, false);
});

test('전구 빛: 이미 켜진 전구를 더 높은 등급으로 다시 고치면 올라가고, 내려가지는 않는다', () => {
  const { g, last } = setup();
  g.join('w', { name: '구경' });
  // 처음: 둘 다 힌트 3개 → B 로 3번 줄 10번째
  let sid = pair(g);
  g.hint('c', sid, 3); g.hint('k', sid, 3);
  fixWheel(g, sid);
  assert.equal(g.bulbGrades['wheel:3:10'], 'B');
  const progress = g.machines.wheel.progress;
  // 한 사람만 A(힌트 1) → 전구 빛 = 둘 중 높은 등급 A, 새 전구 대신 그 전구를 올린다
  sid = pair(g);
  g.hint('c', sid, 3); g.hint('k', sid, 1);
  fixWheel(g, sid);
  assert.equal(g.bulbGrades['wheel:3:10'], 'A');
  assert.equal(last('w', 'island:bulb').upgrade, true);
  assert.deepEqual(last('w', 'island:bulb').target, { line: 3, bulb: 10 });
  assert.equal(g.machines.wheel.progress, progress, '다시 고치기는 새 전구가 아니다');
  // B 로 다시 고치면 그 전구는 그대로(A), 다음 빈 전구가 켜진다
  sid = pair(g);
  g.hint('c', sid, 3); g.hint('k', sid, 3);
  fixWheel(g, sid);
  assert.equal(g.bulbGrades['wheel:3:10'], 'A');
  assert.equal(last('w', 'island:bulb').upgrade, false);
  assert.notDeepEqual(last('w', 'island:bulb').target, { line: 3, bulb: 10 });
  assert.equal(g.machines.wheel.progress, progress + 1);
  // 같은 자리에 낮은 등급이 와도 내려가지 않는다 (되살린 섬 상태 등)
  g.bulbGrades['wheel:1:10'] = 'S';
  g.machines.wheel.lines[0] = 9;
  sid = pair(g);
  g.hint('c', sid, 3); g.hint('k', sid, 3);
  const r = g.solve(Object.assign(g.sessions.get(sid), { fault: Object.assign(Object.create(faults['wheel-3-10']), { line: 1, bulb: 10 }) }));
  assert.deepEqual(r.target, { line: 1, bulb: 10 });
  assert.equal(g.bulbGrades['wheel:1:10'], 'S');
  assert.equal(r.grade, 'S');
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

test('신고는 남고, 메시지 id · 사유 길이가 제한된다', () => {
  const { g } = setup();
  g.join('a');
  const r = g.report('a', 'b', 'm1', '가'.repeat(100));
  assert.ok(r.ok);
  assert.equal(g.reports[0].reason.length, 40);
});
