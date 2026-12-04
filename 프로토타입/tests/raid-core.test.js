// node 프로토타입/tests/raid-core.test.js — 물 스킬 성장 식 · 롤롤이 토벌 규칙 (기획/27: 스킬 레벨 = 이펙트, 사람 레벨 = 체급 · 체력, 2분 안팎, 게임 오버 없음)
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
require(path.join(REPO, '프로토타입/js/skills.js'));
require(path.join(REPO, '프로토타입/js/raid-core.js'));
const SK = globalThis.DL.Skills, R = globalThis.DL.RaidCore;

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }

const PARTY = [{ name: '민서', color: '#ff7eb6', level: 9 }, { name: '하준', color: '#7c9cff', level: 12 }, { name: '도윤', color: '#5ad17a', level: 6 }];
const ME = { name: '나', color: '#ff9f43', level: 7, skills: { dash: { level: 5 }, bubble: { level: 4 }, whirl: { level: 6 }, tide: { level: 10 } } };
function fight(opts) { const st = R.create(Object.assign({ seed: 7, player: ME, party: PARTY }, opts || {})); R.start(st); return st; }
function runOut(st, limit) { const evs = []; while (st.phase === 'fight' && st.t < (limit || 999)) { R.step(st, 1 / 30); evs.push(...st.events); } return evs; }
function calm(st) { st.boss.idleT = 999; st.players.forEach((p) => { p.bot = false; p.moveTo = null; }); }   // 보스도 봇도 멈춘 판(규칙만 보려고)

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
  assert.strictEqual(b.phase, 2); assert.ok(b.weak, '2단계에 약점이 열림');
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

console.log(`\n월드 보스 토벌 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
