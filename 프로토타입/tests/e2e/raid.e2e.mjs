// node 프로토타입/tests/e2e/raid.e2e.mjs [사진폴더] — 월드 보스 토벌 시험판(raid.html)을 크롬에서
// ① 뜬다 · 시작 ② 우클릭한 자리로 걷는다(바로 출발 · 넘치지 않고 멈춤 · 왼쪽 클릭은 안 걷는다)
// ③ Q W E R = 겨누기 표시 → 왼쪽 클릭으로 스킬 → 보스 체력이 줄고 딜 숫자가 뜬다 · 우클릭 · Esc 취소 ④ Space 구르기 ⑤ 우클릭 롤롤이 = 물총 계속
// 모두 진짜 마우스 · 키 이벤트(CDP Input.*)로 — 사람이 할 수 있는 조작인지 본다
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
const VK = { KeyQ: 81, KeyW: 87, KeyE: 69, KeyR: 82, KeyA: 65, Space: 32, Escape: 27 };
const key = async (code) => {
  const k = code === 'Space' ? ' ' : code === 'Escape' ? 'Escape' : code.slice(3).toLowerCase();
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: VK[code] }); await b.sleep(40);
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: VK[code] }); await b.sleep(60);
};
const mouse = async (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button) => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };
const aimOf = () => b.eval('(document.querySelector(".rd-canvas") || {}).getAttribute ? document.querySelector(".rd-canvas").getAttribute("data-aim") : null');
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

  // ② 우클릭으로 걷기 — 왼쪽 클릭은 안 걷고, 우클릭은 바로(1~2장면 안에) 출발해 그 자리에 딱 멈춘다
  await calm();
  const s0 = await st();
  const goal = [s0.me[0] + 3.5, s0.me[1] - 3.5];
  const p = await at(goal[0], goal[1]);
  await click(p, 'left');
  await b.sleep(400);
  const sl = await st();
  ok('왼쪽 클릭만으로는 걷지 않는다', Math.hypot(sl.me[0] - s0.me[0], sl.me[1] - s0.me[1]) < 0.05);
  // 우클릭한 뒤 50ms 마다 내 자리를 잰다 (크롬 안에서 재야 CDP 왕복이 끼지 않는다)
  await b.eval(`(function(){ var g = ${G}; window.__trace = []; var t0 = performance.now(); (function f(){ var m = g.state().players[0]; window.__trace.push([performance.now() - t0, m.x, m.z]); if (window.__trace.length < 40) setTimeout(f, 50); })(); return true; })()`);
  await click(p, 'right');
  await b.sleep(2100);
  const tr = await b.eval('window.__trace');
  const dist = (q) => Math.hypot(goal[0] - q[1], goal[1] - q[2]);
  const firstMove = tr.findIndex((q) => Math.hypot(q[1] - tr[0][1], q[2] - tr[0][2]) > 0.05);
  const d0 = dist(tr[0]), dEnd = dist(tr[tr.length - 1]);
  let overshoot = 0; for (let i = 1; i < tr.length; i++) overshoot = Math.max(overshoot, dist(tr[i]) - dist(tr[i - 1]));
  ok('우클릭하면 바로 출발한다 (100ms 안)', firstMove >= 0 && tr[firstMove][0] < 160, firstMove >= 0 ? Math.round(tr[firstMove][0]) + 'ms' : '안 움직임');
  const still = tr.slice(-6).every((q) => Math.hypot(q[1] - tr[tr.length - 1][1], q[2] - tr[tr.length - 1][2]) < 1e-6);
  ok('우클릭한 자리에 넘치지 않고 딱 멈춘다 (클릭 화소 오차 안)', dEnd < 0.25 && overshoot < 0.02 && still && d0 > 3, d0.toFixed(1) + ' → ' + dEnd.toFixed(2) + ' · 넘침 ' + overshoot.toFixed(3));
  ok('땅에 클릭 표시 · 마지막 명령 = 걷기', (await b.eval('document.querySelector(".rd-canvas").getAttribute("data-order")')) === 'move');

  // ③ Q W E R — 키를 누르면 겨누기 표시, 왼쪽 클릭(롤롤이 위)으로 쓴다
  await calm();
  const s2 = await st();
  const bp = await at(s2.boss[0], s2.boss[1]);
  await mouse('mouseMoved', bp.x, bp.y);
  await b.sleep(150);
  await key('KeyQ');
  const aimQ = await aimOf();
  await b.sleep(120);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-aim-q.png'));
  await key('Escape');
  const aimEsc = await aimOf();
  ok('Q = 겨누기 표시가 열리고 Esc 로 닫힌다 (아직 안 나감)', aimQ === 'dash' && !aimEsc && !(await st()).use.dash, aimQ + ' → ' + aimEsc);
  await key('KeyW');
  await mouse('mousePressed', bp.x + 300, bp.y, 'right'); await b.sleep(40); await mouse('mouseReleased', bp.x + 300, bp.y, 'right');
  ok('겨누는 중 우클릭 = 취소 + 걷기', !(await aimOf()) && !(await st()).use.bubble && (await b.eval('document.querySelector(".rd-canvas").getAttribute("data-order")')) === 'move');
  await calm();
  const s2b = await st();
  const bq = await at(s2b.boss[0], s2b.boss[1]);
  for (const code of ['KeyW', 'KeyE', 'KeyQ']) { await key(code); await mouse('mouseMoved', bq.x, bq.y); await b.sleep(60); await click(bq, 'left'); await b.sleep(450); }
  await b.sleep(500);
  const pops = await b.eval('[].filter.call(document.querySelectorAll(".rd-pop"), function (e) { return +e.style.opacity > 0; }).length');
  if (SHOTS) await b.shot(join(SHOTS, 'raid-fight.png'));
  await calm();
  const bp2 = await at((await st()).boss[0], (await st()).boss[1]);
  await mouse('mouseMoved', bp2.x, bp2.y);
  await key('KeyR'); await b.sleep(120);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-aim-r.png'));
  await key('KeyR');   // 같은 키 한 번 더 = 쓰기
  await b.sleep(760);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-tide.png'));
  await b.sleep(900);
  const s3 = await st();
  ok('Q W E R 겨누고 클릭(R 은 두 번)으로 스킬이 나가고 롤롤이 체력이 준다', s3.use.dash === 1 && s3.use.bubble === 1 && s3.use.whirl === 1 && s3.use.tide === 1 && s3.hp < s2.hp && s3.dmg > 0, JSON.stringify(s3.use) + ' · ' + Math.round(s2.hp) + ' → ' + Math.round(s3.hp));
  ok('딜 숫자가 튀어 오른다', pops >= 3, pops + '개');

  // ④ Space 구르기
  await calm();
  await key('Space');
  const s4 = await st();
  ok('Space 로 구르기(쿨타임이 돈다)', s4.dodge);

  // 우클릭 롤롤이 = 사거리까지 걸어가 물총을 계속 (다른 명령 전까지)
  await calm();
  const before = await st();
  const bp3 = await at(before.boss[0], before.boss[1]);
  await click(bp3, 'right');
  await b.sleep(1800);
  const after = await st();
  ok('우클릭 롤롤이 = 물총을 계속 쏜다 (한 번 클릭으로 여러 발)', after.dmg > before.dmg && (after.use.basic || 0) - (before.use.basic || 0) >= 3 && (await b.eval('document.querySelector(".rd-canvas").getAttribute("data-order")')) === 'attack', '물총 ' + ((after.use.basic || 0) - (before.use.basic || 0)) + '발');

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
  await key('KeyW');
  const aimW = await aimOf();
  const nope = await b.eval('document.querySelector("[data-slot=bubble]").classList.contains("nope")');
  ok('잠긴 스킬 칸은 회색 · W 를 눌러도 겨누기가 안 열린다 (다시 띄우기도 된다)', locked && !aimW && nope, 'W → ' + aimW + ' · 흔들림 ' + nope);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-locked.png'));
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n월드 보스 토벌 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
