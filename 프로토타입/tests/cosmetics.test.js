// node 프로토타입/tests/cosmetics.test.js — 치장 상태 한 곳(cosmetics.js · 기획/32 작업자 2)
// ① 처음 토벌 성공 치장 = 보상표 firstClear(운영자가 고름) · 한 아이에 한 번 ② 상자로 받으면 인벤토리 + 받은 편지, 우편함으로 받으면 안 받은 편지
// ③ 쓰기 · 벗기는 가진 것만 · 상태는 player.wear.head 한 곳 ④ 운영자 보상표: 목록에 있는 치장만 · '' = 없음 · 처음 값으로
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
globalThis.window = globalThis;
const bus = {};
globalThis.DL = {
  on(ev, fn) { (bus[ev] = bus[ev] || []).push(fn); },
  emit(ev, p) { (bus[ev] || []).forEach((fn) => fn(p)); },
  resetState() { globalThis.DL.state = globalThis.DL.data.initialState(); }
};
require(path.join(REPO, '프로토타입/js/skills.js'));
require(path.join(REPO, '프로토타입/js/data.js'));
require(path.join(REPO, '프로토타입/js/ops.js'));
require(path.join(REPO, '프로토타입/js/cosmetics.js'));
const DL = globalThis.DL, C = DL.Cosmetics, O = DL.Ops;

let pass = 0, fail = 0;
function t(name, fn) { try { DL.resetState(); fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const P = () => DL.state.player;

console.log('\n[처음 상태]');
t('처음 아이: 쓴 것 없음 · 가진 치장 없음 · 처음 토벌 성공 치장 = 롤롤이 헬멧(보상표)', () => {
  assert.deepStrictEqual(P().wear, { head: null });
  assert.strictEqual(C.wearOf(P()), null);
  assert.strictEqual(DL.data.raid.firstClear, 'rollo-helmet');
  assert.strictEqual(C.firstClear(P()).name, '롤롤이 헬멧');
});
t('가지지 않은 치장은 못 쓴다 · 없는 id 도', () => {
  assert.strictEqual(C.setWear(P(), 'rollo-helmet'), false);
  assert.strictEqual(C.setWear(P(), 'nope'), false);
  assert.strictEqual(C.wearOf(P()), null);
});

console.log('\n[보스 상자로 받기]');
t('상자: 인벤토리에 치장 하나 · 받은 편지 · 한 번 표시 — 머리는 날아가 닿을 때(setWear)', () => {
  const mail0 = P().mail.length;
  const c = C.grantFirstClear(P(), 'chest');
  assert.strictEqual(c.id, 'rollo-helmet');
  assert.deepStrictEqual(P().inventory.filter((x) => x.kind === 'cosmetic').map((x) => x.id), ['rollo-helmet']);
  assert.strictEqual(P().mail.length, mail0 + 1);
  assert.strictEqual(P().mail[0].id, 'm-first-rollo-helmet'); assert.strictEqual(P().mail[0].claimed, true);
  assert.strictEqual(P().raid.firstClear, 'rollo-helmet');
  assert.strictEqual(C.wearOf(P()), null, '아직 안 씀(날아가는 중)');
  assert.ok(C.setWear(P(), 'rollo-helmet'));
  assert.strictEqual(P().wear.head, 'rollo-helmet');
});
t('한 아이에 한 번: 두 번째 토벌 성공엔 없음(상자 · 우편함 모두)', () => {
  C.grantFirstClear(P(), 'chest');
  const inv = P().inventory.length, mail = P().mail.length;
  assert.strictEqual(C.firstClear(P()), null);
  assert.strictEqual(C.grantFirstClear(P(), 'chest'), null);
  assert.strictEqual(C.grantFirstClear(P(), 'mail'), null);
  assert.strictEqual(P().inventory.length, inv); assert.strictEqual(P().mail.length, mail);
});

console.log('\n[우편함으로 받기 · 쓰고 벗기]');
t('우편함: 안 받은 편지(치장 물건)만 — 인벤토리는 받기를 눌러야', () => {
  const c = C.grantFirstClear(P(), 'mail');
  assert.strictEqual(c.id, 'rollo-helmet');
  assert.strictEqual(P().mail[0].claimed, false);
  assert.deepStrictEqual(P().mail[0].items, [{ id: 'rollo-helmet', kind: 'cosmetic', name: '롤롤이 헬멧', n: 1 }]);
  assert.strictEqual(C.owns(P(), 'rollo-helmet'), false);
});
t('쓰기 → 벗기 → 다시 쓰기 (바뀌었을 때만 true)', () => {
  C.grantFirstClear(P(), 'chest');
  assert.ok(C.setWear(P(), 'rollo-helmet'));
  assert.strictEqual(C.setWear(P(), 'rollo-helmet'), false, '같은 걸 또 쓰면 그대로');
  assert.ok(C.setWear(P(), null)); assert.strictEqual(P().wear.head, null);
  assert.ok(C.setWear(P(), 'rollo-helmet')); assert.strictEqual(C.wearOf(P(), 'head'), 'rollo-helmet');
});
t('처음부터(initialState) = 다시 안 씀 · 안 가짐 · 다시 받을 수 있음', () => {
  C.grantFirstClear(P(), 'chest'); C.setWear(P(), 'rollo-helmet');
  DL.resetState();
  assert.strictEqual(C.wearOf(P()), null); assert.strictEqual(C.owns(P(), 'rollo-helmet'), false); assert.ok(C.firstClear(P()));
});

console.log('\n[운영자 보상표]');
t('보상표 읽기: 처음 토벌 성공 치장 · 고를 목록', () => {
  const r = O.rewards();
  assert.strictEqual(r.firstClear, 'rollo-helmet');
  assert.deepStrictEqual(r.cosmetics.map((c) => c.id), ['rollo-helmet', 'rollo-helmet-gold']);
});
t('황금 헬멧으로 바꾸면 처음 토벌 성공이 그것 · 없는 id 는 거절(아무것도 안 바뀜) · 없음("") 이면 치장 없음', () => {
  assert.ok(O.setRewards({ firstClear: 'rollo-helmet-gold' }).ok);
  assert.strictEqual(C.firstClear(P()).id, 'rollo-helmet-gold');
  const bad = O.setRewards({ firstClear: 'cape', cellsPerRaid: 70 });
  assert.ok(!bad.ok && bad.errors.some((e) => /치장/.test(e)), bad.errors.join(' / '));
  assert.strictEqual(DL.data.raid.firstClear, 'rollo-helmet-gold'); assert.strictEqual(DL.data.raid.cellsPerRaid, 60);
  assert.ok(O.setRewards({ firstClear: '' }).ok);
  assert.strictEqual(C.firstClear(P()), null); assert.strictEqual(C.grantFirstClear(P(), 'chest'), null);
  O.reset('rewards');
  assert.strictEqual(DL.data.raid.firstClear, 'rollo-helmet');
});

console.log(`\n치장 상태 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
