// node 프로토타입/tests/raid-core.test.js — 물 스킬 성장 식 · 롤롤이 토벌 규칙 (기획/27: 스킬 레벨 = 이펙트, 사람 레벨 = 체급 · 체력, 2분 안팎, 게임 오버 없음)
// + 보스 기믹(기획/31): 퀴즈 땅(HP 75% O · X · 35% 보기 넷 — 정답 칸이면 버프, 틀린 칸이면 쓰러짐) · 2단계 변신(패턴 없음 · 반지름 15 → 13.5)
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
require(path.join(REPO, '프로토타입/js/skills.js'));
require(path.join(REPO, '프로토타입/js/data.js'));   // 보스 퀴즈 문제 은행(DL.data.raid.quiz)
require(path.join(REPO, '프로토타입/js/raid-core.js'));
const SK = globalThis.DL.Skills, R = globalThis.DL.RaidCore;

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }

const PARTY = [{ name: '민서', color: '#ff7eb6', level: 9 }, { name: '하준', color: '#7c9cff', level: 12 }, { name: '도윤', color: '#5ad17a', level: 6 }];
const ME = { name: '나', color: '#ff9f43', level: 7, skills: { dash: { level: 5 }, bubble: { level: 4 }, whirl: { level: 6 }, tide: { level: 10 } } };
function fight(opts) { const st = R.create(Object.assign({ seed: 7, player: ME, party: PARTY }, opts || {})); R.start(st); return st; }
function runOut(st, limit) { const evs = []; while (st.phase === 'fight' && st.t < (limit || 999)) { R.step(st, 1 / 30); evs.push(...st.events); } return evs; }
function calm(st) { st.boss.idleT = 999; st.quizDone = [true, true]; st.players.forEach((p) => { p.bot = false; p.moveTo = null; }); }   // 보스도 봇도 멈춘 판(규칙만 보려고 — 퀴즈 땅도 이미 지난 것으로)

t('스킬 넷 = 롤러코스터 물 계열, 처음 단축키 Q W E R, 계약 필드가 다 있다', () => {
  assert.deepStrictEqual(SK.SLOTS.map((c) => SK.keyName(c) + SK.DEFAULT_LOADOUT[c]), ['Qdash', 'Wbubble', 'Ewhirl', 'Rtide']);
  assert.ok(SK.LIST.every((s) => s.key == null), '스킬에 키가 붙어 있지 않다 — 키는 loadout 이 정한다');
  assert.deepStrictEqual(SK.LIST.map((s) => s.name), ['물살 돌진', '물방울 폭탄', '소용돌이', '해일']);
  SK.LIST.forEach((s) => ['cd', 'range', 'shape', 'power', 'desc', 'color', 'impact'].forEach((k) => assert.ok(s[k] != null, s.id + '.' + k)));
});

t('도감 줄 = 놀이기구 다섯 + 산성비 오락기 · 칸 24 · 줄마다 스킬 넷 (롤러코스터 물 = 기본, 나머지 = 그 기구 · 오락기 계열)', () => {
  assert.deepStrictEqual(SK.FAMILIES.map((f) => f.ride + ':' + f.name), ['롤러코스터:물', '관람차:햇빛 · 숲', '하모니아:소리', '전광판:소식 · 신호', '사파리:동물', '산성비:비']);
  assert.strictEqual(SK.TOTAL, 24); assert.strictEqual(SK.ALL.length, 24);
  // 여는 곳: 놀이기구는 '○○ 점검대', 산성비는 광장 오락기(기획/32)
  assert.deepStrictEqual(SK.FAMILIES.map((f) => f.where), ['롤러코스터 점검대', '관람차 점검대', '하모니아 점검대', '전광판 점검대', '사파리 점검대', '산성비 오락기']);
  assert.deepStrictEqual(SK.family('rain').skills.map((id) => SK.get(id).name), ['소나기 돌진', '빗방울 폭탄', '비구름 회오리', '장대비']);
  assert.deepStrictEqual(SK.FAMILIES[0].skills, SK.LIST.map((s) => s.id));
  assert.ok(SK.FAMILIES[0].base && SK.FAMILIES.slice(1).every((f) => !f.base && f.skills.length === 4 && f.size === 4));
  assert.strictEqual(SK.familyOf('whirl').id, 'coaster'); assert.strictEqual(SK.familyOf('basic'), null);
  assert.strictEqual(SK.familyOf('wheel-dash').id, 'wheel'); assert.strictEqual(SK.family('safari').ride, '사파리');
  // 이름은 겹치지 않고, 각 줄은 물 스킬 넷과 같은 모양 하나씩
  const names = SK.ALL.map((s) => s.name); assert.strictEqual(new Set(names).size, names.length);
  SK.FAMILIES.forEach((f) => assert.deepStrictEqual(f.skills.map((id) => SK.kind(id)), ['dash', 'bubble', 'whirl', 'tide'], f.id));
});

t('계열 스킬 = 같은 모양 물 스킬의 숫자를 그대로 읽는다 (운영자가 물 스킬을 고치면 같이)', () => {
  const w = SK.get('wheel-tide'), t0 = SK.get('tide');
  ['cd', 'range', 'shape', 'width', 'power', 'hits', 'impact', 'lock'].forEach((k) => assert.strictEqual(w[k], t0[k], k));
  assert.strictEqual(SK.damage('safari-bubble', 9), SK.damage('bubble', 9));
  const cd0 = t0.cd; t0.cd = 31; assert.strictEqual(SK.get('board-tide').cd, 31); t0.cd = cd0;
  assert.notStrictEqual(w.color, t0.color); assert.strictEqual(SK.kind('harmonia-whirl'), 'whirl'); assert.strictEqual(SK.kind('basic'), 'basic');
  assert.deepStrictEqual(SK.aimAt('wheel-dash', 0, 0, 0, 0, 20), SK.aimAt('dash', 0, 0, 0, 0, 20));
});

t('기본 스킬: 처음 상태(normalize)는 물 넷 Lv1 · 나머지 0 · 옛 저장(물 0, 칸 없음)도 고쳐진다 · famOpen 은 상태 한 곳에서', () => {
  const s = SK.normalize({});
  assert.strictEqual(Object.keys(s).length, 24);
  assert.ok(SK.LIST.every((x) => s[x.id].level === 1) && SK.KIN.every((x) => s[x.id].level === 0));
  assert.ok(SK.famOpen(s, 'coaster') && !SK.famOpen(s, 'wheel'));
  const old = SK.normalize({ dash: { level: 0, xp: 0 }, bubble: { level: 3, xp: 7 } });
  assert.strictEqual(old.dash.level, 1); assert.deepStrictEqual(old.bubble, { level: 3, xp: 7 }); assert.strictEqual(old['wheel-dash'].level, 0);
  SK.FAMILIES[1].skills.forEach((id) => { s[id].level = 1; });
  assert.ok(SK.famOpen(s, 'wheel')); assert.ok(!SK.famOpen(s, 'nope'));
});

t('단축키 끼우기: 빈 칸 없이 바꾸기 · 같은 칸 = 그대로 · 물총 · 없는 스킬 · 없는 키 = 안 됨', () => {
  const L = Object.assign({}, SK.DEFAULT_LOADOUT);
  assert.strictEqual(SK.equip(L, 'KeyQ', 'whirl'), true);
  assert.deepStrictEqual(L, { KeyQ: 'whirl', KeyW: 'bubble', KeyE: 'dash', KeyR: 'tide' });
  assert.strictEqual(SK.equip(L, 'KeyQ', 'whirl'), false);
  assert.strictEqual(SK.equip(L, 'KeyQ', 'basic'), false);
  assert.strictEqual(SK.equip(L, 'KeyQ', 'nope'), false);
  assert.strictEqual(SK.equip(L, 'KeyD', 'tide'), false);
  assert.deepStrictEqual(Object.values(L).sort(), ['bubble', 'dash', 'tide', 'whirl']);
  assert.strictEqual(SK.keyOf(L, 'dash'), 'KeyE'); assert.strictEqual(SK.keyName('KeyE'), 'E');
});

t('스킬 레벨 → 이펙트 단계: Lv1~4 = 1, Lv5~9 = 2, Lv10 = 3, 잠김 = 0', () => {
  assert.deepStrictEqual([0, 1, 4, 5, 9, 10].map(SK.tier), [0, 1, 1, 2, 2, 3]);
});

t('사람 레벨이 오르면 같은 스킬 피해 · 체력이 오른다 (스킬 레벨은 피해에 안 들어감)', () => {
  for (const s of SK.LIST.concat([SK.BASIC])) {
    assert.ok(SK.damage(s.id, 8) > SK.damage(s.id, 7), s.id + ' 체급');
    assert.ok(SK.damage(s.id, 12) > SK.damage(s.id, 8), s.id);
  }
  assert.ok(SK.hp(8) > SK.hp(7) && SK.hp(12) > SK.hp(8));
  assert.ok(SK.damage('tide', 7) > SK.damage('dash', 7) && SK.damage('dash', 7) > SK.damage('basic', 7), '필살기가 가장 세다');
  assert.strictEqual(SK.damage('nope', 7), 0);
});

t('스킬 경험치: 미니게임 한 판이면 Lv1 → 5 (이펙트가 바뀜), 쓰면 조금, 잠긴 스킬은 안 오름, 10 에서 멈춤', () => {
  const s = { level: 1, xp: 0 }, r = SK.addXp(s, SK.XP_MINIGAME);
  assert.strictEqual(r.level, 5); assert.ok(r.leveledUp && r.tierUp); assert.strictEqual(s.level, 5);
  const u = { level: 5, xp: 0 }; assert.strictEqual(SK.addXp(u, SK.XP_USE).leveledUp, false);
  assert.ok(SK.XP_USE * 10 < SK.xpFor(5), '스킬 열 번 써도 한 레벨이 안 된다');
  const locked = { level: 0 }; assert.strictEqual(SK.addXp(locked, 9999).level, 0);
  const top = { level: 9, xp: 0 }; const r2 = SK.addXp(top, 99999); assert.strictEqual(r2.level, 10); assert.strictEqual(top.xp, 0); assert.ok(r2.tierUp);
  assert.strictEqual(SK.xpFor(10), Infinity);
});

t('롤러코스터 과제: 코스터 점수 { meters, signals, seconds } 로 판정, 과제마다 물 스킬 하나를 크게 키운다', () => {
  assert.ok(SK.coasterTasks.length >= 4);
  assert.deepStrictEqual(SK.coasterTasks.map((x) => x.skill).sort(), ['bubble', 'dash', 'tide', 'whirl']);
  const m300 = SK.coasterTasks.find((x) => x.id === 'm300');
  assert.strictEqual(m300.text, '롤러코스터 300m 달리기'); assert.strictEqual(m300.skill, 'dash');
  assert.ok(m300.test({ meters: 300, signals: 0, seconds: 10 })); assert.ok(!m300.test({ meters: 299 }));
  assert.deepStrictEqual(SK.tasksDone({ meters: 320, signals: 1, seconds: 40 }).map((x) => x.id), ['m300']);
  assert.strictEqual(SK.tasksDone({ meters: 1200, signals: 5, seconds: 90 }).length, 4);
  assert.strictEqual(SK.tasksDone(null).length, 0);
});

t('바닥 공격 범위: 줄 · 동그라미 · 부채꼴 · 도넛(가운데는 안전)', () => {
  const line = { shape: 'line', x: 0, z: 0, ang: 0, len: 10, width: 2 };   // +z 로 10, 폭 2
  assert.ok(R.hitTest(line, 0, 5)); assert.ok(R.hitTest(line, 0.9, 9.9)); assert.ok(!R.hitTest(line, 1.2, 5)); assert.ok(!R.hitTest(line, 0, 10.5)); assert.ok(!R.hitTest(line, 0, -0.5));
  assert.ok(R.hitTest(line, 1.2, 5, 0.3), '넓혀 보면 닿음');
  const side = { shape: 'line', x: 0, z: 0, ang: Math.PI / 2, len: 6, width: 2 };   // +x 로
  assert.ok(R.hitTest(side, 5, 0)); assert.ok(!R.hitTest(side, 0, 5));
  const c = { shape: 'circle', x: 3, z: 3, r: 2 };
  assert.ok(R.hitTest(c, 4, 4)); assert.ok(!R.hitTest(c, 5.5, 3));
  const cone = { shape: 'cone', x: 0, z: 0, ang: 0, spread: Math.PI / 2, r: 8 };   // 앞으로 ±45°
  assert.ok(R.hitTest(cone, 0, 7)); assert.ok(R.hitTest(cone, 3, 4)); assert.ok(!R.hitTest(cone, 5, 2), '옆은 안전'); assert.ok(!R.hitTest(cone, 0, -3), '뒤는 안전'); assert.ok(!R.hitTest(cone, 0, 9));
  const donut = { shape: 'donut', x: 0, z: 0, r0: 4, r1: 12 };
  assert.ok(!R.hitTest(donut, 0, 3), '가운데는 안전'); assert.ok(R.hitTest(donut, 0, 6)); assert.ok(R.hitTest(donut, 8, 8)); assert.ok(!R.hitTest(donut, 0, 13), '아주 멀어도 안전');
  assert.ok(!R.hitTest(donut, 0, 3.9, 0.5), '가운데 구멍은 넓혀 보지 않는다');
});

t('바닥 공격이 터지면 범위 안 사람만 다치고, 구르기(무적) 중이면 안 다친다', () => {
  const st = fight(); calm(st);
  const [me, a] = st.players;
  me.x = 0; me.z = -6; a.x = 8; a.z = 8;
  st.teles.push({ id: 99, kind: 'sweep', shape: 'circle', x: 0, z: -6, r: 3, t0: st.t, fill: 0.2, dmg: 400, done: false, react: {} });
  R.step(st, 0.25);
  assert.strictEqual(me.hp, me.hpMax - 400); assert.strictEqual(a.hp, a.hpMax);
  const before = me.hp;
  st.teles.push({ id: 100, kind: 'sweep', shape: 'circle', x: me.x, z: me.z, r: 3, t0: st.t, fill: 0.2, dmg: 400, done: false, react: {} });
  assert.strictEqual(R.order(st, 0, { type: 'dodge', x: me.x + 5, z: me.z }), 'ok');
  R.step(st, 0.1); R.step(st, 0.1); R.step(st, 0.05);
  assert.strictEqual(me.hp, before, '구르는 동안은 무적');
});

t('명령: 잠긴 스킬은 안 나가고, 쿨타임 동안 다시 못 쓰고, 쓰면 보스 체력이 준다', () => {
  const st = fight({ player: { name: '나', level: 7, skills: { dash: { level: 0 }, bubble: { level: 3 } } } }); calm(st);
  const b = st.boss, me = st.players[0];
  me.x = 0; me.z = b.z - 6;
  assert.strictEqual(R.order(st, 0, { type: 'cast', id: 'dash', x: b.x, z: b.z }), 'locked');
  assert.strictEqual(R.order(st, 0, { type: 'cast', id: 'tide', x: b.x, z: b.z }), 'locked', '없는 스킬 = 잠김');
  const hp0 = b.hp;
  assert.strictEqual(R.order(st, 0, { type: 'cast', id: 'bubble', x: b.x, z: b.z }), 'ok');
  assert.strictEqual(R.order(st, 0, { type: 'cast', id: 'bubble', x: b.x, z: b.z }), 'cd');
  for (let i = 0; i < 30; i++) R.step(st, 1 / 30);
  assert.ok(b.hp < hp0, '물방울 폭탄이 맞음'); assert.strictEqual(me.skillUse.bubble, 1);
  assert.ok(me.damage === hp0 - b.hp);
});

t('계열 스킬도 토벌에서 돈다: 햇살 돌진 = 물살 돌진과 같은 돌진 · 같은 피해, 사건 · 기록은 제 id · 쿨타임 칸 차례 = 물총 + 가진 스킬', () => {
  const st = fight({ player: { name: '나', level: 7, skills: { 'wheel-dash': { level: 5 }, bubble: { level: 2 } } } }); calm(st);
  const b = st.boss, me = st.players[0];
  assert.deepStrictEqual(R.cdKeys(me), ['basic', 'bubble', 'wheel-dash']);
  assert.deepStrictEqual(Object.keys(me.cds), ['basic', 'bubble', 'wheel-dash']);
  assert.strictEqual(R.order(st, 0, { type: 'cast', id: 'dash', x: b.x, z: b.z }), 'locked', '안 가져온 물살 돌진은 잠김');
  me.x = 0; me.z = b.z - 7;
  const hp0 = b.hp, z0 = me.z;
  assert.strictEqual(R.order(st, 0, { type: 'cast', id: 'wheel-dash', x: b.x, z: b.z }), 'ok');
  assert.ok(me.dash, '돌진 중'); const ev = st.events.filter((e) => e.type === 'cast')[0];
  assert.strictEqual(ev.id, 'wheel-dash'); assert.strictEqual(ev.tier, 2);
  for (let i = 0; i < 20; i++) R.step(st, 1 / 30);
  assert.ok(me.z > z0 + 2, '보스 쪽으로 달려감'); assert.ok(b.hp < hp0, '맞음');
  assert.strictEqual(me.skillUse['wheel-dash'], 1); assert.strictEqual(me.cds['wheel-dash'] > 0, true);
  assert.ok(Math.abs(R.estDps({ level: 7, skills: { 'wheel-dash': 1 } }) - R.estDps({ level: 7, skills: { dash: 1 } })) < 1e-9, '체급 어림도 같다');
});

t('약점: 1단계엔 없다 · 2단계(50% 아래)에 등 뒤 톱니가 열리고, 앞에서 맞히면 안 쌓이고 뒤에서 맞히면 쌓인다', () => {
  const st = fight(); calm(st);
  const b = st.boss, me = st.players[0];
  b.x = 0; b.z = 0; b.face = 0;   // 롤롤이가 +z 를 본다 → 등은 -z
  b.target = 1; st.players[1].x = 0; st.players[1].z = 4;   // 앞의 친구를 노려보고 있게(가만히 있으면 노리는 쪽으로 돌아선다)
  me.x = 0; me.z = -7; me.cds.basic = 0;
  R.order(st, 0, { type: 'basic', x: 0, z: 0 }); for (let i = 0; i < 10; i++) R.step(st, 1 / 30);
  assert.strictEqual(b.stagger, 0, '1단계엔 약점 없음');
  b.hp = Math.floor(b.hpMax * 0.49); me.cds.basic = 0; R.order(st, 0, { type: 'basic', x: 0, z: 0 }); for (let i = 0; i < 10; i++) R.step(st, 1 / 30);
  assert.strictEqual(b.phase, 2); assert.ok(!b.weak, '변신하는 동안은 톱니가 아직 없다');
  for (let i = 0; i < R.CFG.transformTime * 30; i++) R.step(st, 1 / 30);
  assert.ok(b.weak, '변신이 끝나면 2단계 약점이 열림'); b.face = 0;
  const s1 = b.stagger;
  me.x = 0; me.z = 7; me.cds.basic = 0; R.order(st, 0, { type: 'basic', x: 0, z: 0 }); for (let i = 0; i < 10; i++) R.step(st, 1 / 30);
  assert.strictEqual(b.stagger, s1, '앞(얼굴)에서 맞히면 안 쌓임');
  me.x = 0; me.z = -7; me.cds.basic = 0; R.order(st, 0, { type: 'basic', x: 0, z: 0 }); for (let i = 0; i < 10; i++) R.step(st, 1 / 30);
  assert.ok(b.stagger > s1, '등(톱니)에서 맞히면 쌓임');
});

t('기절: 게이지가 차면 5초 기절 · 바닥 공격이 사라지고 · 피해 ×1.5 · 끝나면 다시 약점', () => {
  const st = fight(); calm(st);
  const b = st.boss, me = st.players[0];
  b.hp = Math.floor(b.hpMax * 0.45); b.phase = 2; b.weak = true; b.x = 0; b.z = 0; b.face = 0;
  st.teles.push({ id: 5, kind: 'loop', shape: 'donut', x: 0, z: 0, r0: 4, r1: 12, t0: st.t, fill: 9, dmg: 500, done: false, react: {} });
  b.stagger = 0.99; me.x = 0; me.z = -6; me.cds.basic = 0;
  R.order(st, 0, { type: 'basic', x: R.weakPos(b).x, z: R.weakPos(b).z });
  const evs = []; for (let i = 0; i < 10; i++) { R.step(st, 1 / 30); evs.push(...st.events); }
  assert.ok(evs.some((e) => e.type === 'stagger')); assert.ok(b.dizzyT > 4.5 && b.dizzyT <= 5);
  assert.strictEqual(st.teles.length, 0, '범위가 사라짐'); assert.ok(evs.some((e) => e.type === 'cancel'));
  assert.ok(!b.weak, '기절 중엔 톱니가 숨는다');
  me.cds.basic = 0; R.order(st, 0, { type: 'basic', x: 0, z: 0 });
  const ev2 = []; for (let i = 0; i < 10; i++) { R.step(st, 1 / 30); ev2.push(...st.events); }
  const h = ev2.find((e) => e.type === 'hit');
  assert.ok(h && h.dizzy, '기절 중 맞힘');
  const base = SK.damage('basic', 7) * (h.crit ? R.CFG.critMul : 1);
  assert.ok(h.amount >= base * 1.5 * 0.9 && h.amount <= base * 1.5 * 1.1, '×1.5 — ' + h.amount + ' / ' + base);
  for (let i = 0; i < 6 * 30; i++) R.step(st, 1 / 30);
  assert.strictEqual(b.dizzyT, 0); assert.ok(b.weak, '깨어나면 톱니가 다시');
});

t('쓰러져도 게임 오버 없음: 혼자면 5초 뒤 일어나고, 봇이 오면 더 빨리 일으켜 준다', () => {
  const st = fight(); calm(st);
  const me = st.players[0];
  me.hp = 10; st.teles.push({ id: 7, kind: 'sweep', shape: 'circle', x: me.x, z: me.z, r: 3, t0: st.t, fill: 0.05, dmg: 400, done: false, react: {} });
  R.step(st, 0.1);
  assert.ok(me.down);
  for (let i = 0; i < 4.8 * 30; i++) R.step(st, 1 / 30);
  assert.ok(me.down, '5초 전엔 아직');
  for (let i = 0; i < 0.4 * 30; i++) R.step(st, 1 / 30);
  assert.ok(!me.down && me.hp > 0, '5초 뒤 스스로 일어남');
  assert.strictEqual(st.phase, 'fight');
  // 봇이 일으켜 주기
  const st2 = fight({ seed: 3 }); st2.boss.idleT = 999;
  const m2 = st2.players[0]; m2.bot = false;
  m2.hp = 10; st2.teles.push({ id: 8, kind: 'sweep', shape: 'circle', x: m2.x, z: m2.z, r: 2, t0: st2.t, fill: 0.05, dmg: 400, done: false, react: {} });
  R.step(st2, 0.1); assert.ok(m2.down);
  let up = null; for (let i = 0; i < 5 * 30 && up == null; i++) { R.step(st2, 1 / 30); const e = st2.events.find((x) => x.type === 'revive' && x.who === 0); if (e) up = { t: st2.t, by: e.by }; }
  assert.ok(up && up.by != null, '봇이 일으켜 줌'); assert.ok(up.t < 0.1 + 4.5, '5초보다 빨리 — ' + (up && up.t.toFixed(2)));
});

t('한 판 끝: 체력 0 이면 승리(cleared), 3분이 지나면 도망(cleared=false) — 둘 다 결과가 나온다', () => {
  const st = fight(); calm(st);
  st.boss.hp = 1; st.players[0].x = 0; st.players[0].z = st.boss.z - 5; st.players[0].cds.basic = 0;
  R.order(st, 0, { type: 'basic', x: st.boss.x, z: st.boss.z });
  const evs = runOut(st, 5);
  assert.strictEqual(st.phase, 'won'); assert.ok(evs.some((e) => e.type === 'end' && e.cleared));
  const r = R.result(st);
  assert.strictEqual(r.cleared, true); assert.ok(r.damage >= 1); assert.ok(r.partyDamage >= r.damage);
  ['damage', 'partyDamage', 'seconds', 'cleared', 'skillUse'].forEach((k) => assert.ok(k in r, k));
  const st2 = fight(); calm(st2); st2.boss.hp = st2.boss.hpMax;
  runOut(st2, 400);
  assert.strictEqual(st2.phase, 'timeup'); assert.strictEqual(R.result(st2).cleared, false); assert.strictEqual(R.result(st2).seconds, 180);
});

t('봇만으로 한 판(기본 파티: 나 Lv7 · 민서 9 · 하준 12 · 도윤 6): 3분 안에 이긴다, 2분 안팎', () => {
  const times = [];
  for (const seed of [11, 22, 33, 44, 55, 66]) {
    const st = R.create({ seed, player: Object.assign({ bot: true }, ME), party: PARTY }); R.start(st);
    const evs = runOut(st, 200);
    assert.strictEqual(st.phase, 'won', 'seed ' + seed + ' 못 이김 (' + st.t.toFixed(0) + '초)');
    assert.ok(evs.some((e) => e.type === 'phase2'), '2단계를 지난다'); assert.ok(evs.some((e) => e.type === 'stagger'), '기절을 한 번은 본다');
    assert.ok(evs.some((e) => e.type === 'slam'), '바닥 공격이 터진다');
    times.push(st.t);
  }
  const avg = times.reduce((a, c) => a + c, 0) / times.length;
  console.log('       봇 넷 평균 ' + avg.toFixed(0) + '초 (' + times.map((x) => x.toFixed(0)).join(' · ') + ')');
  assert.ok(avg >= 90 && avg <= 150, '90~150초여야 함');
  // 나는 가만히(봇 셋만) 있어도 3분 안엔 끝난다
  const st = R.create({ seed: 5, player: ME, party: PARTY }); R.start(st); runOut(st, 200);
  console.log('       나 가만히 + 봇 셋 ' + st.t.toFixed(0) + '초');
  assert.strictEqual(st.phase, 'won');
});

t('넘기기(발표자용): 몇 초 안에 승리, 딜은 체급만큼 그럴듯하게 나뉜다', () => {
  const st = fight({ player: ME }); st.players[0].bot = false;
  for (let i = 0; i < 90; i++) R.step(st, 1 / 30);
  assert.ok(R.skip(st));
  const t0 = st.t; runOut(st, t0 + 15);
  assert.strictEqual(st.phase, 'won', '넘기기 뒤 못 이김');
  const r = R.result(st);
  assert.ok(r.seconds < 180 && r.seconds > 30, '시간 ' + r.seconds);
  assert.ok(r.damage > 0 && r.ranking[0].name === '하준', '레벨 12 가 1등');
  assert.ok(r.skipped);
});

t('움직임 숫자 · 겨눈 자리는 섬과 같은 곳(skills.js MOVE · aimAt) 하나에서: 토벌 규칙이 그 값을 그대로 쓴다', () => {
  assert.strictEqual(R.CFG.speed, SK.MOVE.speed); assert.strictEqual(R.CFG.dodgeDist, SK.MOVE.dodge.dist);
  assert.strictEqual(R.CFG.dodgeTime, SK.MOVE.dodge.time); assert.strictEqual(R.CFG.dodgeCd, SK.MOVE.dodge.cd); assert.strictEqual(R.CFG.dodgeInvuln, SK.MOVE.dodge.invuln);
  // 물살 돌진: 커서가 사거리 안이면 커서 자리까지, 밖이면 사거리 끝까지
  const a = SK.aimAt('dash', 0, 0, 0, 2, 0); assert.ok(Math.abs(a.d - 2) < 1e-9 && Math.abs(a.x - 2) < 1e-9);
  const f = SK.aimAt('dash', 0, 0, 0, 30, 0); assert.strictEqual(f.d, SK.get('dash').range);
  const n = SK.aimAt('dash', 0, 0, Math.PI / 2, 0.1, 0); assert.ok(Math.abs(n.x - 1) < 1e-9, '발밑이면 바라보는 쪽 1칸');
  assert.ok(SK.get('dash').toCursor, '돌진은 커서까지(겨누기 표시도 그 길이)');
  // 토벌에서 2m 앞을 겨눈 물살 돌진 = 2m 를 impact 초 동안
  const st = fight({ player: ME }); calm(st);
  const me = st.players[0], b = st.boss; b.x = 12; b.z = 12; me.x = -4; me.z = -4; me.face = 0;
  assert.strictEqual(R.order(st, 0, { type: 'cast', id: 'dash', x: -2, z: -4 }), 'ok');
  let t = 0; while (me.dash && t < 2) { R.step(st, 1 / 120); t += 1 / 120; }
  assert.ok(Math.abs(me.x - -2) < 0.02 && Math.abs(me.z - -4) < 0.02, '2m 만 감 — ' + me.x.toFixed(2));
  assert.ok(Math.abs(t - SK.get('dash').impact) < 0.02, '시간 ' + t.toFixed(3));
  // 구르기 = MOVE.dodge 거리 · 시간, 구르는 중엔 스킬 'busy'(조작이 잠깐 기억했다 쓴다)
  me.x = -4; me.z = -4; me.dodgeCd = 0;
  assert.strictEqual(R.order(st, 0, { type: 'dodge', x: 0, z: -4 }), 'ok');
  assert.strictEqual(R.order(st, 0, { type: 'cast', id: 'bubble', x: 0, z: 0 }), 'busy');
  assert.strictEqual(R.order(st, 0, { type: 'dodge', x: 0, z: -4 }), 'busy', '구르는 중엔 또 못 구름');
  let t2 = 0; while (me.dodge && t2 < 2) { R.step(st, 1 / 120); t2 += 1 / 120; }
  assert.ok(Math.abs(me.x - (-4 + SK.MOVE.dodge.dist)) < 0.02, '구르기 거리 ' + me.x.toFixed(2));
  assert.ok(Math.abs(t2 - SK.MOVE.dodge.time) < 0.02, '구르기 시간 ' + t2.toFixed(3));
  assert.strictEqual(R.order(st, 0, { type: 'dodge', x: 0, z: 0 }), 'cd', '쿨타임');
  assert.strictEqual(SK.moveEase('dash', 0.5), 0.5); assert.ok(SK.moveEase('dodge', 0.5) > 0.5, '구르기는 처음이 빠르다');
});

t('쓴 뒤 굳는 시간(lock)도 skills.js 한 곳: W 뒤 바로 Q = busy, 굳는 동안 걷지 않고 끝나면 걷는다 (섬도 같은 값을 읽는다)', () => {
  assert.deepStrictEqual(['basic', 'dash', 'bubble', 'whirl', 'tide'].map((id) => SK.get(id).lock), [0.05, 0, 0.18, 0.2, 0.45]);
  const st = fight({ player: ME }); calm(st);
  const me = st.players[0], b = st.boss; b.x = 12; b.z = 12; me.x = -4; me.z = -4;
  for (const id of ['bubble', 'whirl', 'tide']) {
    me.lock = 0; Object.keys(me.cds).forEach((k) => { me.cds[k] = 0; });
    assert.strictEqual(R.order(st, 0, { type: 'cast', id, x: 0, z: 0 }), 'ok');
    assert.strictEqual(me.lock, SK.get(id).lock, id + ' 굳는 시간');
    assert.strictEqual(R.order(st, 0, { type: 'cast', id: 'dash', x: 0, z: -4 }), 'busy', id + ' 뒤 바로 Q');
  }
  me.lock = 0; me.cds.bubble = 0;
  R.order(st, 0, { type: 'cast', id: 'bubble', x: 0, z: 0 }); R.order(st, 0, { type: 'move', x: -4, z: 4 });
  const x0 = me.x, z0 = me.z; R.step(st, 0.1);
  assert.ok(Math.hypot(me.x - x0, me.z - z0) < 1e-9, '굳는 동안은 안 걷는다');
  for (let i = 0; i < 12; i++) R.step(st, 1 / 60);
  assert.ok(Math.hypot(me.x - x0, me.z - z0) > 0.2, '끝나면 걷는다');
  assert.strictEqual(R.order(st, 0, { type: 'cast', id: 'dash', x: me.x, z: me.z + 2 }), 'ok', '굳음이 끝나면 Q');
});

t('넘기기는 지난 걸음의 사건을 다시 보내지 않는다 (같은 맞힘 · 숫자가 두 번 그려지던 버그)', () => {
  const st = fight({ player: ME }); calm(st);
  const me = st.players[0]; me.x = 0; me.z = st.boss.z - 6; me.cds.basic = 0;
  R.order(st, 0, { type: 'basic', x: st.boss.x, z: st.boss.z });
  let hitStep = null; for (let i = 0; i < 30 && !hitStep; i++) { R.step(st, 1 / 30); if (st.events.some((e) => e.type === 'hit')) hitStep = st.events.slice(); }
  assert.ok(hitStep, '물총이 맞음');
  R.skip(st);
  assert.ok(!st.events.some((e) => e.type === 'hit'), '넘기기 사건에 지난 맞힘이 없다');
  assert.ok(st.events.some((e) => e.type === 'skip'));
  assert.strictEqual(R.skip({ phase: 'won', events: [{ type: 'hit' }], boss: {} }), false);
});

t('진짜 파티: 사람 자리(human)는 봇이 몰지 않고 명령만 받는다 · 나가면 toBot 으로 봇이 이어 받는다', () => {
  const party = PARTY.map((m, i) => (i === 1 ? Object.assign({ human: true }, m) : m));
  const st = fight({ party });
  const h = st.players[2];
  assert.strictEqual(h.human, true); assert.strictEqual(h.bot, false); assert.strictEqual(st.players[1].bot, true);
  const x0 = h.x, z0 = h.z;
  for (let i = 0; i < 60; i++) R.step(st, 1 / 30);
  assert.ok(Math.hypot(h.x - x0, h.z - z0) < 0.01, '명령 없이는 가만히');
  assert.ok(!st.events.some((e) => e.type === 'say' && e.who === 2));
  assert.strictEqual(R.order(st, 2, { type: 'move', x: 0, z: 0 }), 'ok');
  for (let i = 0; i < 15; i++) R.step(st, 1 / 30);
  assert.ok(Math.hypot(h.x - x0, h.z - z0) > 1, '명령하면 걷는다');
  assert.strictEqual(R.toBot(st, 2), true);
  assert.strictEqual(h.bot, true); assert.strictEqual(h.human, false);
  assert.strictEqual(R.toBot(st, 0), false, '나는 봇으로 바꾸지 않는다');
  const evs = runOut(st, 200);
  assert.ok(h.damage > 0 && evs.some((e) => e.type === 'cast' && e.who === 2), '봇이 된 자리도 싸운다');
});

t('진짜 파티: 쓰러진 친구(사람)도 봇이 일으키러 간다', () => {
  const party = PARTY.map((m, i) => (i === 0 ? Object.assign({ human: true }, m) : m));
  const st = fight({ party }); st.boss.idleT = 999;
  const h = st.players[1]; h.hp = 1;
  R.step(st, 1 / 30);
  st.boss.act = { kind: 'hold', until: 1e9 };
  h.hp = 0; h.down = true; h.downT = 99;
  let by = null;
  for (let i = 0; i < 30 * 12 && by == null; i++) { R.step(st, 1 / 30); const r = st.events.find((e) => e.type === 'revive' && e.who === 1); if (r) by = r.by; }
  assert.ok(by != null && st.players[by].bot, '봇이 일으켜 줌');
});


/* ───────── 보스 퀴즈 땅 · 2단계 변신 (기획/31) ───────── */
const Q = () => R.quizBank();
function quizFight(seed) { const st = fight({ seed: seed || 7 }); st.boss.idleT = 999; st.players.forEach((p) => { p.bot = false; p.moveTo = null; }); return st; }
function hitBossTo(st, k) {   // 내 물총 한 방으로 보스 체력을 k 바로 아래로 (넘기는 순간 눈금이 열린다)
  const b = st.boss, me = st.players[0];
  b.hp = Math.floor(b.hpMax * k) + 1; me.x = b.x; me.z = b.z - 6; me.cds.basic = 0; me.lock = 0;
  R.order(st, 0, { type: 'basic', x: b.x, z: b.z });
  const evs = []; for (let i = 0; i < 12; i++) { R.step(st, 1 / 30); evs.push(...st.events); }
  return evs;
}
function stepFor(st, sec) { const evs = []; for (let i = 0; i < Math.round(sec * 30); i++) { R.step(st, 1 / 30); evs.push(...st.events); } return evs; }

t('문제 은행: 20개 넘게 · 학습 문제만(DIMC 넷이 고르게 · 세계관 없음) · O · X 반 · 보기 넷 반 · 정답 번호가 칸 안 · 한 줄 40자 · 보기 10자 (기획/33 3절)', () => {
  const bank = Q();
  assert.ok(bank.length >= 20, bank.length + '개');
  assert.ok(bank.some((x) => x.a.length === 2) && bank.some((x) => x.a.length === 4));
  bank.forEach((x, i) => {
    assert.ok(x.a.length === 2 || x.a.length === 4, i + '번 보기 수');
    assert.ok(Number.isInteger(x.c) && x.c >= 0 && x.c < x.a.length, i + '번 정답');
    assert.ok(x.q.length > 0 && x.q.length <= 40, i + '번 문제 길이 ' + x.q.length);
    assert.ok(x.a.every((y) => y.length >= 1 && y.length <= 10), i + '번 보기 길이');
    if (x.a.length === 2) assert.deepStrictEqual(x.a, ['O', 'X']);
  });
  const F4 = ['디지털', 'AI', '메이킹', '컴퓨팅'];
  bank.forEach((x, i) => assert.ok(F4.includes(x.f), i + '번 분야 ' + x.f + ' — 학습 문제만(세계관 문제 뺌, 영균 12/5)'));
  const per = F4.map((f) => bank.filter((x) => x.f === f).length);
  assert.ok(Math.min(...per) >= 5 && Math.max(...per) - Math.min(...per) <= 1, '넷이 고르게 ' + per.join(' · '));
  F4.forEach((f) => { const fx = bank.filter((x) => x.f === f); assert.ok(fx.some((x) => x.a.length === 2) && fx.some((x) => x.a.length === 4), f + ': O · X 와 보기 넷 둘 다'); });
  const ox = bank.filter((x) => x.a.length === 2);
  assert.ok(Math.abs(ox.length * 2 - bank.length) <= 2, 'O · X 반 · 보기 넷 반: ' + ox.length + ' / ' + bank.length);
  assert.ok(ox.some((x) => x.c === 0) && ox.some((x) => x.c === 1), 'O 정답 · X 정답이 고루');
});

t('칸 판정(화면 기준): O · X = 왼쪽 반 O · 오른쪽 반 X, 보기 넷 = 위 1 2 / 아래 3 4 — 경계선은 오른쪽 · 위 칸으로 정확히', () => {
  const a = R.CFG.quizAng, F = (f, r) => ({ x: Math.sin(a) * f + Math.cos(a) * r, z: Math.cos(a) * f - Math.sin(a) * r });   // 화면 위 f · 오른쪽 r → 바닥 x · z
  const at = (n, f, r) => { const p = F(f, r); return R.quizZone(n, p.x, p.z); };
  assert.strictEqual(at(2, 5, -3), 0); assert.strictEqual(at(2, -9, -0.01), 0); assert.strictEqual(at(2, 0, 4), 1); assert.strictEqual(at(2, 7, 0.01), 1);
  assert.strictEqual(R.quizZone(2, 0, 0), 1, '가운데 = 오른쪽(X)');
  assert.deepStrictEqual([at(4, 3, -3), at(4, 3, 3), at(4, -3, -3), at(4, -3, 3)], [0, 1, 2, 3]);
  assert.deepStrictEqual([at(4, 0, -3), at(4, 0, 3), at(4, -0.001, 3)], [0, 1, 3], '가로 경계 = 위 칸');
  for (const n of [2, 4]) for (let i = 0; i < n; i++) { const s = R.quizSpot(n, i); assert.strictEqual(R.quizZone(n, s.x, s.z), i, 'quizSpot 은 제 칸 안 ' + n + ':' + i); }
  // 화면 기준: O(0)은 쿼터뷰 카메라(파티가 서는 쪽 startAng 에서 가운데를 봄)의 왼쪽
  const o = R.quizSpot(2, 0), cam = { x: -Math.sin(R.CFG.startAng), z: -Math.cos(R.CFG.startAng) }, right = { x: cam.z, z: -cam.x };
  assert.ok(o.x * right.x + o.z * right.z < 0, 'O 는 화면 왼쪽');
});

t('퀴즈 1: HP 75% 를 넘으면 O · X 퀴즈 — 롤롤이는 가운데로 떠가고 · 바닥 공격 범위가 모두 취소되고 · 안 맞는다 · 사건엔 번호만', () => {
  const st = quizFight(); const b = st.boss;
  b.x = 4; b.z = 3;
  st.teles.push({ id: 77, kind: 'sweep', shape: 'circle', x: 9, z: 9, r: 2, t0: st.t, fill: 5, dmg: 300, done: false, react: {} });
  st.queue.push({ at: st.t + 2, stomp: 0, who: 1 });
  const evs = hitBossTo(st, R.CFG.quizAt[0]);
  const qe = evs.find((e) => e.type === 'quiz');
  assert.ok(qe, '퀴즈 사건'); assert.strictEqual(qe.n, 2); assert.strictEqual(qe.k, 0); assert.strictEqual(qe.dur, R.CFG.quizTime[2]);
  assert.ok(Number.isInteger(qe.q) && Q()[qe.q].a.length === 2, 'O · X 문제 번호');
  assert.strictEqual(Object.keys(qe).filter((k) => typeof qe[k] === 'string' && k !== 'type').length, 0, '글이 없다(번호만)');
  assert.ok(evs.some((e) => e.type === 'cancel' && e.tele.id === 77)); assert.strictEqual(st.teles.length, 0); assert.strictEqual(st.queue.length, 0);
  assert.ok(st.quiz && st.quiz.n === 2);
  stepFor(st, 1);
  assert.ok(Math.hypot(b.x, b.z) < 0.01, '가운데로 떠감');
  const hp0 = b.hp, me = st.players[0]; me.x = 0; me.z = -6; me.cds.basic = 0; me.lock = 0;
  R.order(st, 0, { type: 'basic', x: 0, z: 0 }); R.order(st, 0, { type: 'cast', id: 'tide', x: 0, z: 0 });
  const e2 = stepFor(st, 1);
  assert.strictEqual(b.hp, hp0, '퀴즈 동안 안 맞는다'); assert.ok(!e2.some((e) => e.type === 'hit'));
  assert.ok(!e2.some((e) => e.type === 'pattern' || e.type === 'tele'), '퀴즈 동안 공격 없음');
});

t('퀴즈 판정: 시간이 끝나면 틀린 칸 사람은 쓰러지고(구르기 무적도 소용없음) · 맞힌 사람은 10초 동안 피해 ×1.2 · 이미 쓰러진 사람은 판정 안 함', () => {
  const st = quizFight(); hitBossTo(st, R.CFG.quizAt[0]);
  const Z = st.quiz, [me, a, c, d] = st.players;
  const good = R.quizSpot(2, Z.c, 6), bad = R.quizSpot(2, 1 - Z.c, 6);
  me.x = good.x; me.z = good.z; a.x = bad.x; a.z = bad.z; a.invulnT = 99; c.x = good.x + 0.5; c.z = good.z; d.down = true; d.downT = 99; d.hp = 0;
  const evs = stepFor(st, Z.dur + 0.2);
  const end = evs.find((e) => e.type === 'quizEnd');
  assert.ok(end); assert.strictEqual(end.c, Z.c); assert.deepStrictEqual(end.good.slice().sort(), [0, 2]); assert.deepStrictEqual(end.bad, [1]);
  assert.ok(a.down, '틀린 칸 = 쓰러짐'); assert.ok(evs.some((e) => e.type === 'down' && e.who === 1));
  assert.ok(!me.down && me.buffT > 9 && c.buffT > 9 && a.buffT === 0 && d.buffT === 0, JSON.stringify([me.buffT, c.buffT, a.buffT, d.buffT]));
  assert.strictEqual(st.quiz, null);
  // 버프 = 피해 ×1.2 (치명 · 약점 · 기절 없는 물총 한 방으로 비교)
  const b = st.boss; stepFor(st, R.CFG.quizAfter + 0.1); b.idleT = 999;
  st.rnd = () => 0.5;   // 치명 없음 · 흔들림 가운데
  me.x = b.x; me.z = b.z - 6; me.cds.basic = 0; const hp0 = b.hp;
  R.order(st, 0, { type: 'basic', x: b.x, z: b.z }); stepFor(st, 0.4);
  const withBuff = hp0 - b.hp; me.buffT = 0; me.cds.basic = 0; const hp1 = b.hp;
  R.order(st, 0, { type: 'basic', x: b.x, z: b.z }); stepFor(st, 0.4);
  const noBuff = hp1 - b.hp;
  assert.ok(noBuff > 0 && Math.abs(withBuff / noBuff - R.CFG.quizBuffMul) < 0.02, withBuff + ' / ' + noBuff);
  // 쓰러진 사람은 원래 규칙대로 5초 뒤 일어난다(게임 오버 없음)
  stepFor(st, R.CFG.downTime);
  assert.ok(!a.down && st.phase === 'fight');
});

t('봇 정답률: seed 난수라 같은 seed 면 같은 결과 · 여러 판이면 대략 85% · 봇은 고른 칸으로 걸어가 정해진 말을 한다', () => {
  function botPicks(seed) { const st = fight({ seed }); st.boss.idleT = 999; R.force(st, 'quiz', 0); R.step(st, 1 / 30); return Object.keys(st.quiz.bots).map((i) => st.quiz.bots[i].zone + ':' + st.quiz.bots[i].right); }
  assert.deepStrictEqual(botPicks(123), botPicks(123));
  let right = 0, all = 0;
  for (let s = 1; s <= 300; s++) botPicks(s).forEach((r) => { all++; if (/true$/.test(r)) right++; });
  const k = right / all; console.log('       봇 정답률 ' + (k * 100).toFixed(1) + '% (' + all + '번)');
  assert.ok(k > 0.8 && k < 0.9, String(k));
  // 판정은 봇이 고른 칸 그대로(제 시간 안에 걸어감) · 말은 정해진 표(SAYS)의 말만
  for (const seed of [9, 10, 11, 12]) {
    const st = fight({ seed }); st.boss.idleT = 999; R.force(st, 'quiz', seed % 2);
    R.step(st, 1 / 30); const plan = Object.assign({}, st.quiz.bots);
    const evs = stepFor(st, st.quiz.dur + 0.2), end = evs.find((e) => e.type === 'quizEnd');
    Object.keys(plan).forEach((i) => assert.strictEqual(end.good.indexOf(+i) >= 0, plan[i].right, 'seed ' + seed + ' 봇 ' + i));
    const says = evs.filter((e) => e.type === 'say').map((e) => e.text);
    assert.ok(says.some((x) => /같아!$/.test(x)), says.join(','));
    assert.ok(says.every((x) => R.SAYS.indexOf(x) >= 0));
  }
});

t('2단계 변신: HP 50% 에서 변신 시간(transformTime) 동안 패턴 없음 · 경고(shrinkWarn) 뒤 반지름 15 → 13.5 · 바깥 사람은 피해 없이 안으로 밀린다 · 그다음 퀴즈 2(보기 넷, 35%)', () => {
  const st = quizFight(); st.quizDone = [true, false]; const b = st.boss, [me, a] = st.players;
  st.teles.push({ id: 5, kind: 'sweep', shape: 'circle', x: 9, z: 9, r: 2, t0: st.t, fill: 5, dmg: 300, done: false, react: {} });
  b.idleT = 0.01;   // 바로 공격하려던 참
  let evs = hitBossTo(st, R.CFG.phase2);
  assert.ok(evs.some((e) => e.type === 'phase2') && evs.some((e) => e.type === 'transform'));
  const tr = evs.find((e) => e.type === 'transform'); assert.strictEqual(tr.dur, R.CFG.transformTime); assert.strictEqual(tr.rad, R.CFG.arenaR2); assert.strictEqual(tr.warn, R.CFG.shrinkWarn);
  assert.strictEqual(st.teles.length, 0, '변신 전 범위 취소'); assert.strictEqual(st.queue.length, 0);
  a.x = 0; a.z = 14.3; a.moveTo = null; const hpA = a.hp;
  evs = stepFor(st, R.CFG.shrinkWarn - 0.5);   // 변신은 맞은 순간(hitBossTo 안 0.2초쯤) 시작했다
  assert.ok(st.trans && st.t < st.trans.shrinkAt); assert.strictEqual(st.arenaR, R.CFG.arenaR, '경고 동안은 그대로'); assert.ok(Math.abs(a.z - 14.3) < 1e-9);
  evs = evs.concat(stepFor(st, R.CFG.transformTime - R.CFG.shrinkWarn + 0.6));
  assert.ok(!evs.some((e) => e.type === 'pattern' || e.type === 'tele'), '변신 동안 패턴 없음');
  assert.ok(evs.some((e) => e.type === 'shrink' && e.rad === R.CFG.arenaR2));
  assert.strictEqual(st.arenaR, R.CFG.arenaR2);
  assert.ok(Math.hypot(a.x, a.z) <= R.CFG.arenaR2 - 0.6 + 1e-9, '안으로 밀림 ' + Math.hypot(a.x, a.z).toFixed(2)); assert.strictEqual(a.hp, hpA, '피해 없음');
  assert.strictEqual(st.trans, null); assert.ok(b.weak, '변신이 끝나면 톱니');
  // 줄어든 반지름을 모든 가두기가 쓴다: 걷기 · 정령 자리
  assert.strictEqual(R.order(st, 0, { type: 'move', x: 0, z: 30 }), 'ok'); assert.ok(Math.abs(me.moveTo.z - (R.CFG.arenaR2 - 0.6)) < 1e-9);
  b.summonT = 0; b.idleT = 0.01; b.act = { kind: 'idle', until: 0 }; const se = stepFor(st, 0.5);
  assert.ok(se.some((e) => e.type === 'minion'), '정령 소환');
  st.minions.forEach((m) => assert.ok(Math.hypot(m.x, m.z) <= R.CFG.arenaR2 - 0.6 + 1e-9, '정령 자리'));
  // 퀴즈 2: 2단계에서 35% 를 넘으면 보기 넷
  b.idleT = 999; b.act = { kind: 'idle', until: 0 }; st.teles = []; st.queue = []; st.minions = [];
  evs = hitBossTo(st, R.CFG.quizAt[1]);
  const q2 = evs.find((e) => e.type === 'quiz'); assert.ok(q2 && q2.n === 4 && q2.k === 1 && Q()[q2.q].a.length === 4, JSON.stringify(q2));
  assert.strictEqual(q2.dur, R.CFG.quizTime[4]);
});

t('눈금이 한 번에 겹쳐도 하나씩: 큰 한 방으로 75% · 50% 를 같이 넘으면 퀴즈 1 → 끝나고 변신', () => {
  const st = quizFight(); const b = st.boss;
  const evs = hitBossTo(st, 0.45);
  assert.ok(evs.some((e) => e.type === 'quiz') && !evs.some((e) => e.type === 'transform'), '퀴즈가 먼저');
  const e2 = stepFor(st, R.CFG.quizTime[2] + R.CFG.quizAfter + 0.3);
  assert.ok(e2.some((e) => e.type === 'quizEnd') && e2.some((e) => e.type === 'transform'), '퀴즈가 끝나면 변신');
  assert.strictEqual(b.phase, 2);
});

t('같은 seed = 같은 문제 · seed 가 다르면 문제가 바뀐다 · 문제 은행이 비면 퀴즈 없이 넘어간다', () => {
  const plan = (seed) => R.create({ seed, player: ME, party: PARTY }).quizPlan;
  assert.deepStrictEqual(plan(42), plan(42));
  const firsts = new Set(); for (let s = 1; s < 60; s++) firsts.add(plan(s)[0]);
  assert.ok(firsts.size >= 4, '여러 문제 ' + firsts.size);
  for (let s = 1; s < 30; s++) { const p = plan(s); assert.strictEqual(Q()[p[0]].a.length, 2); assert.strictEqual(Q()[p[1]].a.length, 4); }
  const saved = globalThis.DL.data.raid.quiz; globalThis.DL.data.raid.quiz = [];
  try {
    const st = quizFight(); const evs = hitBossTo(st, 0.7);
    assert.ok(!evs.some((e) => e.type === 'quiz') && st.quizDone[0] && !st.quiz, '은행이 비면 건너뜀');
  } finally { globalThis.DL.data.raid.quiz = saved; }
});

t('넘기기 · 시간 끝: 퀴즈 중이어도 판정 없이 지우고 · 변신 모습 · 줄어든 경기장으로 바로', () => {
  const st = quizFight(); hitBossTo(st, R.CFG.quizAt[0]); assert.ok(st.quiz);
  const w = R.quizSpot(2, 1 - st.quiz.c, 6); st.players[1].x = w.x; st.players[1].z = w.z;
  assert.ok(R.skip(st));
  const types = st.events.map((e) => e.type);
  assert.ok(types.indexOf('quizEnd') >= 0 && st.events.find((e) => e.type === 'quizEnd').skip === true);
  assert.ok(types.indexOf('transform') >= 0 && st.events.find((e) => e.type === 'transform').dur === 0 && types.indexOf('shrink') >= 0);
  assert.strictEqual(st.arenaR, R.CFG.arenaR2); assert.ok(!st.players[1].down, '넘기기로 쓰러지지 않음');
  st.players.slice(1).forEach((p) => { p.bot = true; });   // 친구 봇이 마무리
  const evs = runOut(st, st.t + 15); assert.strictEqual(st.phase, 'won'); assert.ok(!evs.some((e) => e.type === 'quiz'), '넘긴 뒤엔 퀴즈 없음');
  const s2 = quizFight(); hitBossTo(s2, R.CFG.quizAt[0]); s2.t = R.CFG.timeMax - 0.01; s2.quiz.until = s2.t + 5; R.step(s2, 0.05);   // 퀴즈 도중에 3분이 다 됨
  assert.strictEqual(s2.phase, 'timeup'); assert.ok(s2.events.some((e) => e.type === 'quizEnd' && e.skip)); assert.strictEqual(s2.quiz, null);
});

// Codex 12/5 G6 (2): 경기장이 이미 준 뒤(1.2초~) 변신 도중 넘기면 '바로 내려앉음' 사건이 빠져, 규칙은 용암을 켰는데 그림은 4초 떨어지기를 이어 갔다(안 보이는 용암에 데임)
t('넘기기 (Codex 12/5 G6): 변신 어느 때에 넘겨도 바로 내려앉음(transform dur 0) 사건이 한 번 · 줄이기(shrink)는 판 전체에 한 번 · 사건 뒤 용암이 켜짐', () => {
  [['1단계', -1], ['변신 0.5초(줄기 전)', 0.5], ['변신 1.33초(준 뒤)', 1.33], ['변신 3.9초', 3.9]].forEach(([name, at]) => {
    const st = fight(); calm(st); const all = [];
    if (at >= 0) { R.force(st, 'transform'); all.push(...stepFor(st, at)); assert.ok(st.trans, name + ': 변신 중'); }
    assert.ok(R.skip(st)); all.push(...st.events);
    const land = st.events.filter((e) => e.type === 'transform' && e.dur === 0);
    assert.strictEqual(land.length, 1, name + ': 바로 내려앉음 사건 ' + land.length + '개');
    assert.strictEqual(all.filter((e) => e.type === 'shrink').length, 1, name + ': 줄이기 사건은 한 번만');
    assert.ok(!st.trans && R.lavaOn(st), name + ': 넘긴 뒤 용암 켜짐(그림도 굴에 내려앉음)');
    assert.ok(st.events.indexOf(land[0]) < st.events.findIndex((e) => e.type === 'skip'), name + ': 내려앉음이 skip 보다 먼저');
  });
  const st = fight(); calm(st); R.force(st, 'transform'); stepFor(st, R.CFG.transformTime + 0.2); assert.ok(R.lavaOn(st));   // 이미 내려앉은 뒤: 또 내려앉지 않는다
  R.skip(st); assert.ok(!st.events.some((e) => e.type === 'transform' || e.type === 'shrink'), '이미 굴이면 변신 사건 없음');
});
t('시험 · 발표 도구 force: 다음 걸음에 퀴즈 k · 변신 (싸우는 중에만)', () => {
  const st = fight(); st.boss.idleT = 999;
  assert.strictEqual(R.force({ phase: 'ready' }, 'quiz', 0), false); assert.strictEqual(R.force(st, 'nope'), false);
  assert.ok(R.force(st, 'quiz', 1)); R.step(st, 1 / 30);
  assert.ok(st.quiz && st.quiz.n === 4 && st.quizDone[0] && st.quizDone[1]);
  stepFor(st, R.CFG.quizTime[4] + R.CFG.quizAfter + 0.3);
  assert.ok(R.force(st, 'transform')); const evs = stepFor(st, 0.1);
  assert.ok(evs.some((e) => e.type === 'transform') && st.boss.phase === 2 && st.boss.hp <= st.boss.hpMax * R.CFG.phase2);
});

t('변신으로 경기장이 줄면 쓰러진 사람 · 정령도 안으로 (Codex 12/5: 쓰러진 채 14.4 에 남던 것)', () => {
  const st = fight(); st.boss.idleT = 999;
  const p = st.players[0]; p.x = 14.4; p.z = 0; p.hp = 0; p.down = true; p.downT = 5;
  st.minions.push({ uid: 9999, x: 0, z: -14.6, hp: 100 });
  assert.ok(R.force(st, 'transform')); stepFor(st, R.CFG.transformTime + 0.2);
  assert.strictEqual(st.arenaR, R.CFG.arenaR2);
  st.players.concat(st.minions).forEach((o) => assert.ok(Math.hypot(o.x, o.z) <= R.CFG.arenaR2 + 1e-6, JSON.stringify({ x: o.x, z: o.z })));
});

t('퀴즈 도중 봇이 된 자리(친구가 나감 · toBot)도 시작 때 봇과 같은 규칙(seed)으로 칸을 골라 걸어간다 (Codex 12/5 P2)', () => {
  const party = PARTY.map((m, i) => Object.assign({}, m, { human: i === 0 }));   // 1번 자리 = 진짜 친구
  for (const seed of [3, 4, 5, 6]) {
    const st = R.create({ seed, player: ME, party }); R.start(st); st.boss.idleT = 999;
    const a = st.players[1]; assert.ok(a.human && !a.bot);
    R.force(st, 'quiz', seed % 2); R.step(st, 1 / 30);
    assert.ok(st.quiz && !st.quiz.bots[1], '사람 자리는 처음엔 계획 없음');
    a.x = 0; a.z = -2; a.moveTo = null;   // 칸 경계 가까이 서 있다가 나감
    stepFor(st, 0.3);
    assert.ok(R.toBot(st, 1));
    const plan = st.quiz && st.quiz.bots[1];
    assert.ok(plan && plan.zone >= 0 && plan.zone < st.quiz.n && typeof plan.right === 'boolean', '봇이 된 순간 칸 계획: ' + JSON.stringify(plan));
    const n = st.quiz.n, evs = stepFor(st, st.quiz.dur), end = evs.find((e) => e.type === 'quizEnd');
    assert.ok(end, '퀴즈 끝');
    assert.strictEqual(R.quizZone(n, a.x, a.z), plan.zone, 'seed ' + seed + ': 고른 칸으로 걸어감');
    assert.strictEqual(end.good.indexOf(1) >= 0, plan.right, 'seed ' + seed + ': 판정 = 고른 대로');
  }
  // 같은 seed · 같은 때 나가면 같은 계획(파티장 판이 하나라도 다시 돌리면 같다)
  const again = (seed) => { const st = R.create({ seed, player: ME, party }); R.start(st); st.boss.idleT = 999; R.force(st, 'quiz', 0); R.step(st, 1 / 30); stepFor(st, 0.3); R.toBot(st, 1); return JSON.stringify(st.quiz.bots[1]); };
  assert.strictEqual(again(8), again(8));
});

t('경기장이 줄면 롤롤이 몸도 안으로 — 가운데 12.6 · 몸 끝 14.7 이 13.5 밖에 남지 않게 (Codex 12/5 P2)', () => {
  const st = fight(); st.boss.idleT = 999;
  const b = st.boss; b.x = 15 - R.CFG.bossR - 0.3; b.z = 0;   // 1단계에서 갈 수 있는 가장 바깥(12.6)
  st.players.forEach((p) => { p.bot = false; p.moveTo = null; p.x = b.x - 3; p.z = 0.5; });   // 모두 롤롤이 바로 앞(4.2 안) — 롤롤이가 걸어서 저절로 들어오지 않게
  const body = () => Math.hypot(b.x, b.z) + R.CFG.bossR;
  assert.ok(R.force(st, 'transform'));
  // 줄어드는 동안 · 다 줄고 변신이 끝나기 전 · 끝난 뒤 모두
  for (let i = 0; i < Math.round((R.CFG.transformTime + 1) * 30); i++) {
    R.step(st, 1 / 30);
    assert.ok(body() <= st.arenaR + 1e-6, st.t.toFixed(2) + '초: 몸 끝 ' + body().toFixed(2) + ' > 반지름 ' + st.arenaR.toFixed(2));
  }
  assert.strictEqual(st.arenaR, R.CFG.arenaR2);
});


/* ───────── 2단계 용암 굴 · 용암 웅덩이 (기획/33 4절 · 영균 12/5) ───────── */
const POOLS = R.CFG.lavaPools;
const inPool = (x, z) => R.lavaAt(x, z, 0) >= 0;
t('퀴즈 시간이 짧다: O · X 5초 · 보기 넷 6.5초 · 터진 뒤 0.8초 · 변신 4초 — 한 판 보스 체력은 기믹 시간만큼 저절로 맞춰진다', () => {
  assert.deepStrictEqual(R.CFG.quizTime, { 2: 5, 4: 6.5 }); assert.strictEqual(R.CFG.quizAfter, 0.8); assert.strictEqual(R.CFG.transformTime, 4);
  const party = [ME].concat(PARTY), sum = party.reduce((a, m) => a + R.estDps(m), 0);
  const gim = R.CFG.quizTime[2] + R.CFG.quizTime[4] + 2 * R.CFG.quizAfter + R.CFG.transformTime;   // raid-core gimmickSeconds 와 같은 식
  assert.strictEqual(R.runHp(party), Math.round(sum * 0.9 * (R.CFG.targetSeconds - gim) / 1000) * 1000, '체력 = 딜 × (목표 시간 − 기믹 ' + gim + '초)');
});
t('웅덩이 자리: 3~4곳 · 경기장(13.5) 안에 가운데 · 서로 안 겹침 · 퀴즈 칸 자리(O · X 와 보기 넷, 봇 자리 · 바닥 글씨 자리) · 들어오는 자리 · 롤롤이 시작 자리와 안 겹침', () => {
  assert.ok(POOLS.length >= 3 && POOLS.length <= 4, POOLS.length + '곳');
  POOLS.forEach((L, i) => { assert.ok(Math.hypot(L.x, L.z) < R.CFG.arenaR2, i + '번 가운데가 경기장 안'); assert.ok(L.r >= 1 && L.r <= 3, i + '번 반지름'); });
  for (let i = 0; i < POOLS.length; i++) for (let j = i + 1; j < POOLS.length; j++) assert.ok(Math.hypot(POOLS[i].x - POOLS[j].x, POOLS[i].z - POOLS[j].z) > POOLS[i].r + POOLS[j].r + 3, i + '·' + j + ' 사이 길');
  const pad = R.CFG.lavaPad + 0.2, a = R.CFG.quizAng;
  const spots = [];
  [2, 4].forEach((n) => { for (let z = 0; z < n; z++) { spots.push(['칸 ' + n + '-' + z, R.quizSpot(n, z)]); for (let i = 0; i < 4; i++) spots.push(['봇 ' + n + '-' + z + '-' + i, R.quizBotSpot(n, z, i)]); } });
  // 바닥 글씨 자리(raid-3d labelAt 과 같은 식) — 아이가 글씨를 보고 걸어가는 곳
  const lab = (f, r) => ({ x: Math.sin(a) * f + Math.cos(a) * r, z: Math.cos(a) * f - Math.sin(a) * r });
  [[0, -7], [0, 7], [4.2, -6.5], [4.2, 6.5], [-4.2, -6.5], [-4.2, 6.5]].forEach(([f, r]) => spots.push(['글씨 ' + f + ',' + r, lab(f, r)]));
  const st = R.create({ seed: 1, player: ME, party: PARTY }); st.players.forEach((p) => spots.push(['들어오는 자리 ' + p.i, { x: p.x, z: p.z }]));
  spots.forEach(([name, s]) => assert.strictEqual(R.lavaAt(s.x, s.z, pad), -1, name + ' (' + s.x.toFixed(1) + ', ' + s.z.toFixed(1) + ')가 웅덩이에 걸림'));
  POOLS.forEach((L, i) => assert.ok(Math.hypot(L.x, L.z) > L.r + R.CFG.bossR + 1, i + '번이 롤롤이 시작 자리(가운데)에 걸림'));
  // 바닥 글씨 판(6.4 칸) 둘레도 웅덩이 밖
  [[0, -7], [0, 7]].forEach(([f, r]) => { for (let df = -3; df <= 3; df += 1) for (let dr = -3; dr <= 3; dr += 1) { const p = lab(f + df, r + dr); assert.ok(!inPool(p.x, p.z), 'O · X 글씨 판 ' + (f + df) + ',' + (r + dr)); } });
});
t('2단계 전엔 웅덩이 자리에 서도 안 데고 · 변신하는 동안도 안 데고 · 내려앉은 뒤엔 웅덩이 위 사람만 데인다(시간마다 · 0 이면 쓰러짐)', () => {
  const st = fight(); calm(st); const [me, a, b2] = st.players, L = POOLS[0];
  me.x = L.x; me.z = L.z; a.x = 0; a.z = -9;
  let evs = stepFor(st, 2);
  assert.ok(!R.lavaOn(st) && !evs.some((e) => e.type === 'burn'), '1단계엔 웅덩이 없음'); assert.strictEqual(me.hp, me.hpMax);
  assert.ok(R.force(st, 'transform')); evs = stepFor(st, R.CFG.transformTime - 0.3);
  assert.ok(st.trans && !R.lavaOn(st) && !evs.some((e) => e.type === 'burn'), '변신(떨어지는 중)엔 안 데임');
  evs = stepFor(st, 0.5);
  assert.ok(!st.trans && R.lavaOn(st), '내려앉음 → 웅덩이 켜짐');
  assert.ok(!inPool(me.x, me.z), '내려앉을 때 웅덩이 자리에 있던 나는 피해 없이 둘레 밖으로'); assert.strictEqual(me.hp, me.hpMax);
  // 웅덩이로 들어가면 데인다
  me.x = L.x; me.z = L.z; a.x = -2; a.z = 4; b2.x = 0; b2.z = -9; me.invulnT = 0;
  const hp0 = me.hp; evs = stepFor(st, 1.0);
  const burns = evs.filter((e) => e.type === 'burn');
  assert.ok(burns.length >= 4 && burns.length <= 5, '1초에 ' + burns.length + '번(0.25초마다)'); assert.ok(burns.every((e) => e.who === 0 && e.amount === Math.round(R.CFG.lavaBurn * R.CFG.lavaTick)));
  assert.strictEqual(me.hp, hp0 - burns.reduce((s, e) => s + e.amount, 0)); assert.strictEqual(a.hp, a.hpMax, '웅덩이 밖은 안 데임');
  // 구르기 무적 · 쓰러짐
  me.invulnT = 1; evs = stepFor(st, 0.5); assert.ok(!evs.some((e) => e.type === 'burn'), '무적이면 안 데임');
  me.hp = 50; me.invulnT = 0; evs = stepFor(st, 0.3);
  assert.ok(me.down && evs.some((e) => e.type === 'down' && e.who === 0), '0 이면 쓰러짐'); assert.ok(!inPool(me.x, me.z), '쓰러진 몸은 둘레 밖으로(일어나자마자 또 데지 않게)');
  stepFor(st, R.CFG.downTime + 0.2); assert.ok(!me.down && !stepFor(st, 1).some((e) => e.type === 'burn'), '일어난 뒤 안 데임');
});
t('봇은 웅덩이를 피해 걷고 · 서고 · 일으키러 간다: 긴 판 내내 봇은 웅덩이 위에 없고 데지 않는다 (seed 여럿)', () => {
  for (const seed of [11, 22, 33, 44]) {
    const st = R.create({ seed, player: Object.assign({ bot: true }, ME), party: PARTY }); R.start(st);
    R.force(st, 'transform');
    let inside = 0, frames = 0, burned = 0, moved = 0, last = st.players.map((p) => [p.x, p.z]);
    while (st.phase === 'fight' && st.t < 170) {
      R.step(st, 1 / 30);
      burned += st.events.filter((e) => e.type === 'burn').length;
      if (!R.lavaOn(st)) continue;
      frames++;
      st.players.forEach((p, i) => { if (!p.dash && !p.dodge && inPool(p.x, p.z)) inside++; moved += Math.hypot(p.x - last[i][0], p.z - last[i][1]); last[i] = [p.x, p.z]; });
    }
    assert.ok(frames > 30 * 20, 'seed ' + seed + ': 웅덩이 판을 20초 넘게 봄 (' + (frames / 30).toFixed(0) + '초)');
    assert.strictEqual(inside, 0, 'seed ' + seed + ': 봇이 웅덩이 위에 ' + inside + '번');
    assert.strictEqual(burned, 0, 'seed ' + seed + ': 봇이 데임 ' + burned + '번');
    assert.ok(moved > 50, 'seed ' + seed + ': 봇이 멈춰 버리지 않음(걸은 거리 ' + moved.toFixed(0) + ')');
    assert.strictEqual(st.phase, 'won', 'seed ' + seed + ': 용암 판도 이긴다');
  }
});
t('봇 길찾기: 웅덩이 건너편으로 가라 하면 돌아서 간다(끝 웅덩이는 경기장 안쪽으로) · 일으키러 가는 자리도 웅덩이 밖', () => {
  const st = fight(); calm(st); R.force(st, 'transform'); stepFor(st, R.CFG.transformTime + 0.2); assert.ok(R.lavaOn(st));
  st.boss.x = -9; st.boss.z = -9;   // 길 밖으로
  const p = st.players[1]; p.bot = true; p.ai.think = 999;
  [[0, 0], [1, 1], [2, 3], [3, 0]].forEach(([ia, ib]) => {
    const A = POOLS[ia], B = POOLS[ib];
    // 웅덩이 A 를 사이에 두고 건너편으로: A 가운데를 지나는 줄 위 양쪽 끝
    const dx = A.x - (ia === ib ? 0 : B.x), dz = A.z - (ia === ib ? 0 : B.z), d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, off = A.r + 2.2;
    const from = R.outOfLava(st, A.x - ux * off, A.z - uz * off, 1), to = R.outOfLava(st, A.x + ux * off, A.z + uz * off, 1);
    const f2 = { x: from.x, z: from.z }, t2 = { x: to.x, z: to.z };
    if (Math.hypot(t2.x, t2.z) > R.CFG.arenaR2 - 1) { const s = (R.CFG.arenaR2 - 1.5) / Math.hypot(t2.x, t2.z); t2.x *= s; t2.z *= s; }
    p.x = f2.x; p.z = f2.z; p.moveTo = R.outOfLava(st, t2.x, t2.z, R.CFG.lavaPad + 0.1); p.down = false;
    let touched = false, k = 0;
    for (; k < 30 * 8 && p.moveTo; k++) { R.step(st, 1 / 30); if (inPool(p.x, p.z)) touched = true; }
    assert.ok(!touched, ia + '번 웅덩이를 밟음'); assert.ok(!p.moveTo, ia + '번 건너편에 닿음 (' + p.x.toFixed(1) + ', ' + p.z.toFixed(1) + ')');
  });
  // 용암에서 쓰러진 나를 일으키러: 봇이 웅덩이를 밟지 않고 와서 일으킨다
  const me = st.players[0], L = POOLS[3]; st.players.forEach((q, i) => { q.bot = i > 0; q.ai.think = 0; q.down = false; });
  me.x = L.x; me.z = L.z; me.hp = 10; me.invulnT = 0; p.x = L.x + L.r + 4; p.z = L.z;
  let by = null, stepped = false;
  for (let i = 0; i < 30 * 8 && by == null; i++) { R.step(st, 1 / 30); st.players.slice(1).forEach((q) => { if (!q.dash && !q.dodge && inPool(q.x, q.z)) stepped = true; }); const r = st.events.find((e) => e.type === 'revive' && e.who === 0); if (r) by = r.by; }
  assert.ok(by != null && by > 0, '봇이 일으켜 줌'); assert.ok(!stepped, '일으키러 오며 웅덩이를 안 밟음');
});
// Codex 12/5 G6 (1): 봇이 멀리 있는 웅덩이까지 옆으로 돌고 · 경기장 끝에서 도는 쪽을 뒤집어 목적지에 못 가던 것
const lavaFight = (seed) => { const st = R.create({ seed, player: ME, party: PARTY }); R.start(st); R.force(st, 'transform'); stepFor(st, R.CFG.transformTime + 0.2); assert.ok(R.lavaOn(st)); return st; };
const poolGap = (x, z) => Math.min(...POOLS.map((L) => Math.hypot(x - L.x, z - L.z) - L.r));   // 웅덩이 가장자리까지(음수 = 웅덩이 안)
t('봇 길찾기 (Codex 12/5 G6): seed 1 · 2단계 · 봇 1 을 (3.1, −11.6)에 두고 보기 넷 퀴즈 — 정답 칸(−9.2, 0.8)에 닿아 산다 · 웅덩이를 안 밟는다', () => {
  const st = lavaFight(1), p = st.players[1]; p.x = 3.1058; p.z = -11.5911;
  R.force(st, 'quiz', 1); R.step(st, 1 / 30);
  const Z = st.quiz, plan = Z.bots[1]; assert.ok(Z && Z.n === 4 && plan.right && plan.zone === Z.c, '봇 1 이 정답 칸을 고른 판');
  let gap = 1e9, end = null;
  while (!end && st.t < Z.until + 1) { R.step(st, 1 / 30); gap = Math.min(gap, poolGap(p.x, p.z)); end = st.events.find((e) => e.type === 'quizEnd'); }
  assert.ok(end && end.good.includes(1), '봇 1 이 정답 칸에서 끝남 (' + p.x.toFixed(1) + ', ' + p.z.toFixed(1) + ' = 칸 ' + R.quizZone(4, p.x, p.z) + ')');
  assert.ok(!p.down, '봇 1 이 안 쓰러짐'); assert.ok(gap >= 0.3, '웅덩이 가장자리에 ' + gap.toFixed(2) + '까지 다가감');
});
t('봇 길찾기 (Codex 12/5 G6): 2단계 경기장 곳곳 → 퀴즈 칸 자리(O · X · 보기 넷) · 아무 자리 — 제때 닿고 · 웅덩이에 안 들어가고 · 도는 쪽을 뒤집지 않는다', () => {
  const st = lavaFight(3); calm(st); st.boss.dizzyT = 1e9;   // 롤롤이는 가운데 가만히(걸어와 몸으로 길을 막지 않게 — 걸음만 본다)
  const p = st.players[1]; p.bot = true; p.ai.think = 1e9;   // 생각은 멈추고(목적지를 이 시험이 준다) 걸음(botStep)만 본다
  const starts = [], goals = [];
  for (let x = -12; x <= 12; x += 2) for (let z = -12; z <= 12; z += 2) if (Math.hypot(x, z) <= R.CFG.arenaR2 - 1.2 && Math.hypot(x, z) > R.CFG.bossR + 1.2 && poolGap(x, z) > R.CFG.lavaPad + 0.3) starts.push({ x, z });
  [2, 4].forEach((n) => { for (let zn = 0; zn < n; zn++) for (let i = 0; i < 4; i++) goals.push(R.quizBotSpot(n, zn, i)); });
  const rnd = (() => { let a = 12345; return () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }; })();   // 정해진 난수(판마다 같다)
  for (let k = 0; k < 24; k++) { const a = rnd() * Math.PI * 2, r = 3.5 + rnd() * 9; goals.push({ x: Math.sin(a) * r, z: Math.cos(a) * r }); }
  const sp = R.CFG.botSpeed, pad = R.CFG.lavaPad + 0.1;
  let runs = 0; const bad = [];
  starts.forEach((s0) => goals.forEach((g0) => {
    const gd = Math.hypot(g0.x, g0.z), gm = R.CFG.arenaR2 - 1.2, gk = gd > gm ? gm / gd : 1, g = R.outOfLava(st, g0.x * gk, g0.z * gk, pad);   // 봇 목적지는 늘 경기장 안 · 웅덩이 밖(botThink 와 같은 꼴)
    if (Math.hypot(g.x - s0.x, g.z - s0.z) < 1 || Math.hypot(g.x, g.z) < R.CFG.bossR + 1.2) return;
    p.x = s0.x; p.z = s0.z; p.moveTo = { x: g.x, z: g.z }; p.ai.detour = null; p.down = false; p.hp = p.hpMax; st.boss.x = 0; st.boss.z = 0; st.t = 20;   // 판 시계는 매번 처음처럼(길 수천 개 — 3분 끝에 안 걸리게)
    const straight = Math.hypot(g.x - s0.x, g.z - s0.z), sx = g.x - s0.x, sz = g.z - s0.z, sk = Math.max(0, Math.min(1, -(s0.x * sx + s0.z * sz) / (straight * straight)));
    const viaBoss = Math.hypot(s0.x + sx * sk, s0.z + sz * sk) < R.CFG.bossR + R.CFG.playerR + 0.3;   // 롤롤이 몸을 지나는 줄은 몸에 밀려 미끄러지는 만큼 더(웅덩이와 상관없음)
    const limit = (straight * 1.25 + 4) / sp + (viaBoss ? 2 : 0);   // 웅덩이 하나 돌아가는 길(반 바퀴 ≈ 둘레 지름 × 1.6)까지
    let n = 0, gap = 1e9, flips = 0, last = null;
    for (; n < 30 * 12 && p.moveTo; n++) {
      R.step(st, 1 / 30); gap = Math.min(gap, poolGap(p.x, p.z));
      const D = p.ai.detour; if (D && last && D.i === last.i && D.s !== last.s) flips++; last = D ? { i: D.i, s: D.s } : last;   // 같은 웅덩이 · 같은 목적지인데 도는 쪽이 바뀜
    }
    runs++;
    if (p.moveTo || n / 30 > limit || gap < 0.3 || p.hp < p.hpMax || flips) bad.push((flips ? '뒤집음 ' + flips + ' ' : '') +'(' + s0.x + ',' + s0.z + ')→(' + g.x.toFixed(1) + ',' + g.z.toFixed(1) + ') ' + (p.moveTo ? '못 닿음' : (n / 30).toFixed(1) + '초/' + limit.toFixed(1)) + ' 가장자리 ' + gap.toFixed(2));
  }));
  assert.ok(runs > 1500, '길 ' + runs + '개');
  assert.strictEqual(bad.length, 0, bad.length + '/' + runs + '개 실패: ' + bad.slice(0, 5).join(' · '));
});
t('봇 길찾기 (Codex 12/5 G6): 진짜 퀴즈 판(O · X · 보기 넷 · seed 여럿 · 봇 자리 곳곳) — 갈 시간이 있었던 봇은 모두 고른 칸에서 끝나고 웅덩이를 안 밟는다', () => {
  let checked = 0; const bad = [];
  for (const seed of [1, 2, 5, 8, 13]) for (const k of [0, 1]) for (let rot = 0; rot < 8; rot++) {
    const st = lavaFight(seed); st.players.forEach((q) => { q.bot = q.i > 0; q.down = false; q.hp = q.hpMax; q.moveTo = null; });
    st.players.forEach((q, i) => { if (!i) return; const a = rot * Math.PI / 4 + i * 2.1, r = 6 + ((rot + i) % 3) * 2.5; const o = R.outOfLava(st, Math.sin(a) * r, Math.cos(a) * r, R.CFG.lavaPad + 0.3); q.x = o.x; q.z = o.z; });
    st.players[0].x = 0; st.players[0].z = -4;
    if (k) st.quizDone[0] = true;
    R.force(st, 'quiz', k); R.step(st, 1 / 30);
    const Z = st.quiz; if (!Z) { bad.push('seed ' + seed + ' 퀴즈가 안 열림'); continue; }
    const from = st.players.map((q) => ({ x: q.x, z: q.z })), gap = st.players.map(() => 1e9);
    let end = null;
    while (!end && st.t < Z.until + 1) { R.step(st, 1 / 30); st.players.forEach((q, i) => { if (q.bot && !q.dash && !q.dodge) gap[i] = Math.min(gap[i], poolGap(q.x, q.z)); }); end = st.events.find((e) => e.type === 'quizEnd'); }
    st.players.forEach((q, i) => {
      if (!q.bot) return;
      const m = Z.bots[i], s = R.quizBotSpot(Z.n, m.zone, i), need = (m.at - Z.t0) + (Math.hypot(s.x - from[i].x, s.z - from[i].z) * 1.25 + 4) / R.CFG.botSpeed;
      if (gap[i] < 0.3) bad.push('seed ' + seed + ' 봇 ' + i + ' 웅덩이 가장자리 ' + gap[i].toFixed(2));
      if (need > Z.dur - 0.2) return;   // 처음부터 시간이 모자란 자리(웅덩이가 없어도 못 가는 곳)는 빼고
      checked++;
      if (R.quizZone(Z.n, q.x, q.z) !== m.zone) bad.push('seed ' + seed + ' 퀴즈 ' + Z.n + ' 봇 ' + i + ' (' + from[i].x.toFixed(1) + ',' + from[i].z.toFixed(1) + ')→칸 ' + m.zone + ' 인데 칸 ' + R.quizZone(Z.n, q.x, q.z) + ' (' + q.x.toFixed(1) + ',' + q.z.toFixed(1) + ')');
    });
  }
  assert.ok(checked > 120, '본 봇 ' + checked);
  assert.strictEqual(bad.length, 0, bad.length + '개: ' + bad.slice(0, 5).join(' · '));
});

console.log(`\n월드 보스 토벌 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
