// node 프로토타입/tests/e2e/raid.e2e.mjs [사진폴더] — 월드 보스 토벌 시험판(raid.html)을 크롬에서
// ① 뜬다 · 시작 ② 왼쪽 클릭한 자리로 걷는다 ③ Q W E R 키로 스킬 → 보스 체력이 줄고 딜 숫자가 뜬다 ④ Space 구르기
// ⑤ '시연: 넘기기' → 승리 → 결과 카드에 내 딜 · onEnd 가 불린다 ⑥ 콘솔 오류 0. 바빌론은 CDN(인터넷 필요).
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'raid.html')).href + '?seed=5';
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9351 });
const G = 'DL.raidDebug.game()';
const VK = { KeyQ: 81, KeyW: 87, KeyE: 69, KeyR: 82, KeyA: 65, Space: 32 };
const key = async (code) => {
  const k = code === 'Space' ? ' ' : code.slice(3).toLowerCase();
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: VK[code] }); await b.sleep(40);
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: VK[code] }); await b.sleep(60);
};
const mouse = async (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const at = (x, z) => b.eval(`${G}.ground(${x}, ${z})`);
const st = () => b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; return { phase: s.phase, t: s.t, me: [m.x, m.z], hp: s.boss.hp, hpMax: s.boss.hpMax, boss: [s.boss.x, s.boss.z], use: m.skillUse, dmg: m.damage, dodge: !!m.dodge || m.dodgeCd > 0, down: m.down }; })()`);
// 롤롤이가 시험 동안 공격을 쉬게(범위가 시험을 흔들지 않게) · 나를 보스 앞 6칸에 세운다
const calm = () => b.eval(`(function(){ var s = ${G}.state(); s.boss.idleT = 99; s.teles.forEach(function(t){ t.done = true; }); s.teles = []; s.queue = []; var m = s.players[0]; m.hp = m.hpMax; m.down = false; var a = Math.atan2(m.x - s.boss.x, m.z - s.boss.z); m.x = s.boss.x + Math.sin(a) * 6; m.z = s.boss.z + Math.cos(a) * 6; m.moveTo = null; return true; })()`);
try {
  await b.goto(PAGE);
  ok('토벌 판이 뜬다 (바빌론 · 시작 카드)', await b.waitFor('!!window.DL && !!DL.raidDebug && !!document.querySelector("[data-go]")', 25000));
  await b.sleep(1200);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-start.png'));
  await b.eval('document.querySelector("[data-go]").click(); true');
  await b.sleep(500);
  ok('시작하면 싸움이 열린다', (await st()).phase === 'fight');

  // ② 왼쪽 클릭으로 걷기
  await calm();
  const s0 = await st();
  const goal = [s0.me[0] + 3.5, s0.me[1] - 3.5];
  const p = await at(goal[0], goal[1]);
  await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, 'left'); await b.sleep(60); await mouse('mouseReleased', p.x, p.y, 'left');
  await b.sleep(1300);
  const s1 = await st();
  const d0 = Math.hypot(goal[0] - s0.me[0], goal[1] - s0.me[1]), d1 = Math.hypot(goal[0] - s1.me[0], goal[1] - s1.me[1]);
  ok('클릭한 자리로 걸어간다', d1 < 0.6 && d0 > 3, d0.toFixed(1) + ' → ' + d1.toFixed(1));

  // ③ Q W E R — 커서는 롤롤이 위
  await calm();
  const s2 = await st();
  const bp = await at(s2.boss[0], s2.boss[1]);
  await mouse('mouseMoved', bp.x, bp.y);
  await b.sleep(150);
  for (const code of ['KeyW', 'KeyE', 'KeyQ']) { await key(code); await b.sleep(450); }
  await b.sleep(500);
  const pops = await b.eval('[].filter.call(document.querySelectorAll(".rd-pop"), function (e) { return +e.style.opacity > 0; }).length');
  if (SHOTS) await b.shot(join(SHOTS, 'raid-fight.png'));
  await calm();
  const bp2 = await at((await st()).boss[0], (await st()).boss[1]);
  await mouse('mouseMoved', bp2.x, bp2.y);
  await key('KeyR');
  await b.sleep(760);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-tide.png'));
  await b.sleep(900);
  const s3 = await st();
  ok('Q W E R 로 스킬이 나가고 롤롤이 체력이 준다', s3.use.dash === 1 && s3.use.bubble === 1 && s3.use.whirl === 1 && s3.use.tide === 1 && s3.hp < s2.hp && s3.dmg > 0, JSON.stringify(s3.use) + ' · ' + Math.round(s2.hp) + ' → ' + Math.round(s3.hp));
  ok('딜 숫자가 튀어 오른다', pops >= 3, pops + '개');

  // ④ Space 구르기
  await calm();
  await key('Space');
  const s4 = await st();
  ok('Space 로 구르기(쿨타임이 돈다)', s4.dodge);

  // 오른쪽 클릭 물총
  const before = (await st()).dmg;
  const bp3 = await at((await st()).boss[0], (await st()).boss[1]);
  for (let i = 0; i < 4; i++) { await mouse('mousePressed', bp3.x, bp3.y, 'right'); await b.sleep(80); await mouse('mouseReleased', bp3.x, bp3.y, 'right'); await b.sleep(380); }
  ok('오른쪽 클릭으로 물총이 맞는다', (await st()).dmg > before);

  // 잠깐 진짜 싸움(보스가 공격하고 봇이 움직인다) — 바닥 공격 범위가 뜨는지
  await b.eval(`(function(){ var s = ${G}.state(); s.boss.idleT = 0.1; return true; })()`);
  const teled = await b.waitFor(`${G}.stats().teles > 0`, 6000, 100);
  ok('롤롤이가 바닥 공격 범위를 보여 준다', teled);
  await b.sleep(500);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-tele.png'));
  const stats = await b.eval(`${G}.stats()`);
  console.log('       화면: ' + JSON.stringify(stats));

  // ⑤ 넘기기 → 승리 → 결과 카드 · onEnd
  await b.eval('document.querySelector("[data-skip]").click(); true');
  const card = await b.waitFor('!!document.querySelector("[data-again]")', 20000, 200);
  const res = await b.eval('window.__raidResult || null');
  const cardText = await b.eval('(document.querySelector(".rd-myd b") || {}).textContent || ""');
  ok('넘기기 → 승리 → 결과 카드에 내 딜', card && res && res.cleared === true && cardText.replace(/,/g, '') === String(res.damage), cardText + ' · ' + (res && JSON.stringify({ damage: res.damage, partyDamage: res.partyDamage, seconds: res.seconds })));
  ok('onEnd 결과 = 계약 모양 { damage, partyDamage, seconds, cleared, skillUse }', !!res && ['damage', 'partyDamage', 'seconds', 'cleared', 'skillUse'].every((k) => k in res) && res.partyDamage >= res.damage && res.skillUse.tide === 1);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-result.png'));
  // 잠긴 스킬: 다시 띄워(destroy → mount) 물살 돌진만 연 아이 — 나머지 칸은 잠김, 눌러도 안 나간다
  await b.eval('(function(){ var box = document.getElementById("raid"); DL.raidDebug.game().destroy(); window.__g2 = DL.Raid.mount(box, { player: { name: "나", level: 3, skills: { dash: { level: 2 } } }, autostart: true }); return true; })()');
  await b.sleep(900);
  const locked = await b.eval('["bubble","whirl","tide"].every(function (id) { return document.querySelector("[data-slot=" + id + "]").classList.contains("locked"); }) && !document.querySelector("[data-slot=dash]").classList.contains("locked")');
  const pressW = await b.eval('window.__g2.press("KeyW")');
  ok('잠긴 스킬 칸은 회색 · 눌러도 안 나간다 (다시 띄우기도 된다)', locked && pressW === 'locked', 'W → ' + pressW);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-locked.png'));
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n월드 보스 토벌 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
