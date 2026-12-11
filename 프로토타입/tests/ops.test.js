// node 프로토타입/tests/ops.test.js — 운영 숫자 한 곳(DL.Ops, ops.js · 기획/29 E단계)
// ① 읽기 = 보상표 · 스킬 · 안전 · 지금 보스 상태 그대로 ② 쓰기는 검사를 통과해야만, 하나라도 틀리면 아무것도 안 바뀜
// ③ 쓰면 앱이 읽는 곳(DL.data.raid · DL.Skills · DL.data.safety · DL.state.worldBoss)이 바로 바뀌고 'ops' · 'state' 이벤트가 난다
// ④ 처음 값으로 되돌리기 ⑤ 처음 상태(initialState)도 운영자가 바꾼 보스에서 나온다
// ⑥ 보스 퀴즈 문제 은행(기획/31): 더하기 · 고치기 · 지우기 = 고친 목록 저장, 틀린 입력(빈 문제 · 정답 번호 범위 밖 · 보기 수)은 통째로 거절
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
// core.js 는 화면(소리 · 도트)까지 붙어 node 에서 안 돈다 → 이벤트 버스 · 처음 상태만 같은 모양으로 둔다
const bus = {};
globalThis.DL = {
  on(ev, fn) { (bus[ev] = bus[ev] || []).push(fn); },
  emit(ev, p) { (bus[ev] || []).forEach((fn) => fn(p)); },
  resetState() { globalThis.DL.state = globalThis.DL.data.initialState(); }
};
require(path.join(REPO, '프로토타입/js/skills.js'));
require(path.join(REPO, '프로토타입/js/data.js'));
require(path.join(REPO, '프로토타입/js/ops.js'));
const DL = globalThis.DL, O = DL.Ops, SK = DL.Skills;
DL.resetState();

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const heard = [];
DL.on('ops', (p) => heard.push('ops:' + p.part));
DL.on('state', (p) => { if (p && p.path === 'worldBoss') heard.push('state:worldBoss'); });

console.log('\n[읽기]');
t('보스 = 지금 상태 worldBoss (처음 값은 data.raid.boss 에서)', () => {
  const b = O.boss();
  assert.strictEqual(b.name, '롤롤이'); assert.strictEqual(b.hpMax, DL.state.worldBoss.hpMax); assert.strictEqual(b.hpLeft, DL.state.worldBoss.hpLeft);
  assert.strictEqual(DL.state.worldBoss.hpMax, DL.data.raid.boss.hpMax);
});
t('스킬 = DL.Skills 숫자 (체급 1 피해 = power × attack(1))', () => {
  const s = O.skills(), dash = s.list.find((x) => x.id === 'dash');
  assert.strictEqual(dash.dmg1, Math.round(SK.get('dash').power * SK.attack(1)));
  assert.strictEqual(dash.cd, SK.get('dash').cd);
  assert.strictEqual(s.xpMinigame, SK.XP_MINIGAME);
  assert.ok(s.list.some((x) => x.basic), '기본 공격(물총)도 있다');
});

console.log('\n[보스 쓰기]');
t('보스 HP · 이름 · 기간을 바꾸면 상태 · 보상표가 바로 바뀌고 이벤트가 난다', () => {
  heard.length = 0;
  const r = O.setBoss({ name: '폭주 롤롤이', hpMax: '20,000,000', hpLeft: 15000000, days: 20, start: '2026-12-01', end: '2026-12-31' });
  assert.ok(r.ok, r.errors.join(' / '));
  assert.strictEqual(DL.state.worldBoss.hpMax, 20000000);
  assert.strictEqual(DL.state.worldBoss.hpLeft, 15000000);
  assert.strictEqual(DL.state.worldBoss.boss, '폭주 롤롤이');
  assert.strictEqual(DL.data.raid.boss.hpMax, 20000000);
  assert.deepStrictEqual(heard, ['state:worldBoss', 'ops:boss']);
});
t('틀린 값이 하나라도 있으면 아무것도 안 바뀐다 (남은 HP > 섬 전체 HP · 끝 < 시작 · 달 모양)', () => {
  const before = JSON.stringify(DL.state.worldBoss);
  const r = O.setBoss({ hpMax: 1000000, hpLeft: 2000000, start: '2026-12-10', end: '2026-12-01', month: '열두달' });
  assert.ok(!r.ok); assert.ok(r.errors.length >= 3, r.errors.join(' / '));
  assert.strictEqual(JSON.stringify(DL.state.worldBoss), before);
});
t('남은 HP 0 = 토벌 완료, 다시 채우면 이달 토벌이 다시 열린다', () => {
  assert.ok(O.setBoss({ hpLeft: 0 }).ok); assert.strictEqual(DL.state.worldBoss.done, true);
  assert.ok(O.setBoss({ hpLeft: 5000 }).ok); assert.strictEqual(DL.state.worldBoss.done, false);
});
t('처음 상태(처음부터)도 운영자가 바꾼 보스에서 나온다', () => {
  DL.resetState();
  assert.strictEqual(DL.state.worldBoss.hpMax, 20000000);
  assert.strictEqual(DL.state.worldBoss.boss, '폭주 롤롤이');
});

console.log('\n[보상표 쓰기]');
t('판마다 셀 · 순위 칸 · 칭호 이름을 바꾸면 data.raid 가 바로 바뀐다 (순위 칸 이름도 따라감)', () => {
  const r = O.setRewards({ cellsPerRaid: 77, tiers: [{ max: 5 }, { max: 20, item: '큰 롤롤이 인형' }], titles: [{ name: '첫 출동' }] });
  assert.ok(r.ok, r.errors.join(' / '));
  assert.strictEqual(DL.data.raid.cellsPerRaid, 77);
  assert.deepStrictEqual(DL.data.raid.tiers.map((x) => x.name), ['1~5위', '6~20위', '모두에게']);
  assert.strictEqual(DL.data.raid.tiers[1].item, '큰 롤롤이 인형');
  assert.strictEqual(DL.data.raid.tiers[2].max, Infinity);
  assert.strictEqual(DL.data.raid.titles[0].name, '첫 출동');
});
t('셀은 500 까지 · 순위 칸은 앞이 작아야 · 이름은 비면 안 됨', () => {
  const r = O.setRewards({ cellsPerRaid: 9999, tiers: [{ max: 30 }, { max: 10 }], titles: [{ name: ' ' }] });
  assert.ok(!r.ok); assert.strictEqual(r.errors.length, 3, r.errors.join(' / '));
  assert.strictEqual(DL.data.raid.cellsPerRaid, 77);
});

console.log('\n[스킬 숫자 쓰기]');
t('피해 · 쿨타임 · 사거리 · 경험치를 바꾸면 DL.Skills 가 바로 바뀐다 (토벌 피해 식도)', () => {
  const r = O.setSkills({ list: [{ id: 'dash', dmg1: 600, cd: 5, range: 9 }, { id: 'basic', cd: 0.5 }], xpMinigame: 400, xpUse: 3 });
  assert.ok(r.ok, r.errors.join(' / '));
  assert.strictEqual(SK.damage('dash', 1), 600);
  assert.strictEqual(SK.get('dash').cd, 5); assert.strictEqual(SK.get('dash').range, 9);
  assert.strictEqual(SK.BASIC.cd, 0.5);
  assert.strictEqual(SK.XP_MINIGAME, 400); assert.strictEqual(SK.XP_USE, 3);
});
t('물총 사거리는 고정 · 쓰기 경험치가 미니게임보다 크면 거절', () => {
  const r0 = O.setSkills({ list: [{ id: 'basic', range: 20 }] });
  assert.ok(r0.ok); assert.strictEqual(SK.BASIC.range, 9);
  const r = O.setSkills({ xpMinigame: 10, xpUse: 50 });
  assert.ok(!r.ok); assert.strictEqual(SK.XP_MINIGAME, 400);
});

t('미니게임 경험치 0 은 거절(스킬은 미니게임에서 자란다 — 검수 G #2) · 쓰기 경험치 0 은 된다', () => {
  const r = O.setSkills({ xpMinigame: 0, xpUse: 0 });
  assert.ok(!r.ok); assert.strictEqual(SK.XP_MINIGAME, 400);
  assert.ok(O.setSkills({ xpMinigame: 400, xpUse: 0 }).ok); assert.strictEqual(SK.XP_USE, 0);
});
t('남은 HP 0 으로 저장한 채 처음부터 = 완료로 시작(처음 상태도 HP 에서 — 검수 G #8)', () => {
  assert.ok(O.setBoss({ hpLeft: 0 }).ok);
  assert.strictEqual(DL.data.initialState().worldBoss.done, true);
  assert.ok(O.setBoss({ hpLeft: 5000 }).ok);
  assert.strictEqual(DL.data.initialState().worldBoss.done, false);
});

console.log('\n[안전 쓰기]');
t('쉬어 가기 분 · 보호자 · 선생님 보기', () => {
  assert.ok(O.setSafety({ nudgeMin: 1, parent: { reports: true }, teacher: { titles: true } }).ok);
  assert.strictEqual(DL.data.safety.nudgeMin, 1);
  assert.strictEqual(DL.data.safety.parent.reports, true); assert.strictEqual(DL.data.safety.teacher.titles, true);
  assert.ok(!O.setSafety({ nudgeMin: 999 }).ok);
});

console.log('\n[보스 퀴즈 문제 은행]');
t('읽기 = DL.data.raid.quiz 의 복사본 (O · X 와 보기 넷 · 정답 번호)', () => {
  const q = O.quiz();
  assert.ok(q.length >= 12); assert.deepStrictEqual(q, DL.data.raid.quiz);
  q[0].q = '바꿔도'; assert.notStrictEqual(DL.data.raid.quiz[0].q, '바꿔도', '복사본이라 원본은 그대로');
});
t('더하기 · 고치기 · 지우기 → 같은 배열이 바로 바뀌고(토벌이 읽는 표) · ops:quiz 이벤트', () => {
  heard.length = 0;
  const bank = DL.data.raid.quiz, list = O.quiz();
  list[0].q = '  고친 문제예요.  ';
  list.splice(1, 1);                                                        // 지우기
  list.push({ f: 'AI', q: '새 보기 넷 문제', a: ['하나', '둘', '셋', '넷'], c: '2' });   // 더하기 (정답 번호는 글자로 와도 된다)
  const r = O.setQuiz(list);
  assert.ok(r.ok, r.errors.join(' / '));
  assert.strictEqual(DL.data.raid.quiz, bank, '같은 배열');
  assert.strictEqual(bank[0].q, '고친 문제예요.');
  assert.strictEqual(bank.length, list.length);
  assert.deepStrictEqual(bank[bank.length - 1], { f: 'AI', q: '새 보기 넷 문제', a: ['하나', '둘', '셋', '넷'], c: 2 });
  assert.deepStrictEqual(heard, ['ops:quiz']);
});
t('틀린 입력은 통째로 거절 · 아무것도 안 바뀜: 빈 문제 · 40자 넘음 · 정답 번호 범위 밖 · 정답 안 고름 · 보기 수 · 빈 보기 · 같은 보기 · 꼴 하나가 없음', () => {
  const before = JSON.stringify(DL.data.raid.quiz);
  const ok = O.quiz();
  const bad = [
    [Object.assign({}, ok[0], { q: '   ' })],
    [Object.assign({}, ok[0], { q: '가'.repeat(41) })],
    [Object.assign({}, ok[0], { c: 2 })],
    [Object.assign({}, ok[0], { c: '' })],
    [Object.assign({}, ok[0], { a: ['O', 'X', '세모'] })],
    [{ f: 'AI', q: '빈 보기', a: ['하나', '', '셋', '넷'], c: 0 }],
    [{ f: 'AI', q: '같은 보기', a: ['하나', '하나', '셋', '넷'], c: 0 }],
    [{ f: 'AI', q: '보기가 길어요', a: ['열한 글자가 넘는 보기예요', '둘', '셋', '넷'], c: 0 }]
  ];
  bad.forEach((b, i) => { const r = O.setQuiz(b.concat(ok.slice(1))); assert.ok(!r.ok && r.errors.length >= 1, i + '번 틀린 입력이 통과함'); });
  assert.ok(!O.setQuiz(ok.filter((x) => x.a.length === 4)).ok, 'O · X 가 하나도 없음');
  assert.ok(!O.setQuiz(ok.filter((x) => x.a.length === 2)).ok, '보기 넷이 하나도 없음');
  assert.ok(!O.setQuiz(null).ok && !O.setQuiz([]).ok);
  const r = O.setQuiz([Object.assign({}, ok[0], { c: 9 })].concat(ok.slice(1)));
  assert.ok(/1번 문제/.test(r.errors.join(' ')), '몇 번 문제인지 알려 줌: ' + r.errors.join(' / '));
  assert.strictEqual(JSON.stringify(DL.data.raid.quiz), before);
});
t('글자 가리기: < > · 제어 문자는 빠지고 · 분야는 DIMC 넷 중 하나(아니면 디지털) · 세계관은 이제 없는 분야', () => {
  const list = O.quiz(); list[0] = { f: '해킹', q: '<b>굵게</b> 문제', a: ['O', 'X'], c: 0 };
  assert.ok(O.setQuiz(list).ok);
  assert.strictEqual(DL.data.raid.quiz[0].q, 'b굵게/b 문제'); assert.strictEqual(DL.data.raid.quiz[0].f, '디지털');
  assert.deepStrictEqual(O.QUIZ.fields, ['디지털', 'AI', '메이킹', '컴퓨팅']);
  const l2 = O.quiz(); l2[1] = Object.assign({}, l2[1], { f: '세계관' }); assert.ok(O.setQuiz(l2).ok); assert.strictEqual(DL.data.raid.quiz[1].f, '디지털');
});

console.log('\n[처음 값으로]');
t('reset() = 보스 · 보상표 · 스킬 · 안전 모두 처음 값', () => {
  O.reset();
  assert.strictEqual(DL.data.raid.boss.hpMax, 10000000); assert.strictEqual(DL.state.worldBoss.hpMax, 10000000);
  assert.strictEqual(DL.data.raid.cellsPerRaid, 60);
  assert.deepStrictEqual(DL.data.raid.tiers.map((x) => x.name), ['1~3위', '4~10위', '모두에게']);
  assert.strictEqual(DL.data.raid.titles[0].name, '첫 토벌');
  assert.strictEqual(SK.get('dash').cd, 6); assert.strictEqual(SK.BASIC.cd, 0.42); assert.strictEqual(SK.XP_MINIGAME, 300);
  assert.strictEqual(DL.data.safety.nudgeMin, 30); assert.strictEqual(DL.data.safety.parent.reports, false);
  assert.strictEqual(DL.data.raid.quiz[0].q, '내 비밀번호는 친한 친구에게는 알려 줘도 괜찮아요.'); assert.strictEqual(DL.data.raid.quiz.length, 24);
});
t("reset('quiz') = 문제 은행만 처음으로", () => {
  const list = O.quiz(); list.pop(); assert.ok(O.setQuiz(list).ok); assert.strictEqual(DL.data.raid.quiz.length, 23);
  O.reset('quiz'); assert.strictEqual(DL.data.raid.quiz.length, 24);
});

t('진짜 파티 판은 처음 문제 은행 — 이 브라우저에서 고친 은행은 혼자 · 봇 판에만 (Codex 12/5 P1: 번호만 오가서 파티장 · 친구 글 · 정답이 갈렸다)', () => {
  require(path.join(REPO, '프로토타입/js/raid-core.js'));
  require(path.join(REPO, '프로토타입/js/raid-net.js'));
  const R = DL.RaidCore, RN = DL.RaidNet, base = O.quiz();
  function fakeSock() { const h = {}; return { on(ev, fn) { (h[ev] = h[ev] || []).push(fn); }, off(ev, fn) { h[ev] = (h[ev] || []).filter((f) => f !== fn); }, emit(ev, p, ack) { if (typeof ack === 'function') ack({ ok: true }); } }; }
  const roster = [{ id: 'uHOST', name: '지안', color: '#ff9f43', level: 7, bot: false }, { id: 'uMEMB', name: '민서', color: '#ff7eb6', level: 9, bot: false }, { name: '하준', color: '#7c9cff', level: 12, bot: true }, { name: '도윤', color: '#5ad17a', level: 6, bot: true }];
  const START = { code: 'ABCD', run: 7, seed: 5, leader: 'uHOST', roster };
  // 이 브라우저의 운영자가 글과 정답을 모두 고쳤다(친구 브라우저는 모른다)
  assert.ok(O.setQuiz(base.map((x) => Object.assign({}, x, { q: '고친 ' + x.q.slice(0, 20), c: (x.c + 1) % x.a.length }))).ok);
  const edited = O.quiz();
  try {
    assert.ok(edited.every((x, i) => x.q !== base[i].q && x.c !== base[i].c), '글 · 정답이 모두 바뀜');
    assert.deepStrictEqual(O.quizBank(), edited, '혼자 판 = 고친 은행'); assert.deepStrictEqual(O.quizBank({ party: true }), base, '진짜 파티 = 처음 은행');
    const solo = R.create({ seed: 5 }); R.start(solo); solo.boss.idleT = 999; R.force(solo, 'quiz', 0); R.step(solo, 1 / 30);
    assert.strictEqual(solo.quiz.c, edited[solo.quiz.q].c, '혼자 판 정답 = 고친 은행'); assert.strictEqual(R.quizBank(solo)[solo.quiz.q].q, edited[solo.quiz.q].q);
    // 파티장: 판정(정답 c)도, 그리는 글(raid-3d 가 R.quizBank(st) 로 찾음)도 처음 은행
    RN._useSocket(fakeSock(), { id: 'uHOST' });
    const W = RN.adapter(START, {}).core(R), st = W.create({ world: {} }); W.start(st); st.boss.idleT = 999;
    assert.ok(W.force(st, 'quiz', 0)); W.step(st, 1 / 30);
    const q = st.quiz.q;
    assert.strictEqual(st.quiz.c, base[q].c, '파티장 정답 = 처음 은행'); assert.strictEqual(W.quizBank(st)[q].q, base[q].q, '파티장 글 = 처음 은행');
    // 친구: 같은 번호 → 같은 글
    RN._useSocket(fakeSock(), { id: 'uMEMB' });
    const W2 = RN.adapter(START, {}).core(R), st2 = W2.create({ world: {} });
    assert.strictEqual(W2.quizBank(st2)[q].q, base[q].q, '친구 글 = 처음 은행');
    assert.deepStrictEqual(W2.quizBank(st2)[q].a, W.quizBank(st)[q].a, '보기도 같다');
  } finally { O.reset('quiz'); }
});

console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
