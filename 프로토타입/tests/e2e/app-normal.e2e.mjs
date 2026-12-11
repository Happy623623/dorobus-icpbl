// node 프로토타입/tests/e2e/app-normal.e2e.mjs [사진폴더] — 앱 보통 모드(발표 모드 아님) · 마우스 가두기 길 · 진짜 토벌 끝 (Codex 12/5 A 검수 8건의 되풀이 막기)
// app.e2e 는 발표 모드에서 마우스 가두기를 끄고 토벌을 N 으로 넘긴다(가짜 결과). 여기서는 그 밖의 길을 잰다:
// ① 마이룸 → 섬: 갇힌 마우스(흉내)일 때 그린 커서는 하나만 · Esc(풀림) 뒤 0 (#6)
// ② 마이룸 카메라: Y 고정 · Space 나에게 · 가장자리 밀기가 섬과 같다 (#7)
// ③ 갇힌 채 점검대 미니게임 · 토벌에 들어가면 마우스가 바로 풀린다(덮인 섬은 안 그려져도) (#1)
// ④ 섬으로 가는 중에 다시 눌러도 들어가기는 한 번 — 전환 중 미니게임을 열면 그대로 남는다 (#2)
// ⑤ 진짜 토벌 끝(토벌 안 '시연: 넘기기' → onEnd) → 결과 = 그 판의 딜 · 셀 +60 (#8)
// ⑥ 토벌이 끝난 직후 처음부터 · 마이룸으로 떠나면 그 판 결과가 되살아나지 않는다 (#4)
// ⑦ 시연 도구 '한 달 뒤'(보통 모드) → 카드 안 단추로 순위 보상 · 예고 · 한 바퀴 · 섬으로 (#3) ⑧ 끝난 달엔 보스 포털이 닫힌다 (#5) ⑨ 콘솔 오류 0
// 갇힌 마우스는 헤드리스가 못 주니 raid.e2e 처럼 흉내 낸다: document.pointerLockElement = 섬 캔버스, exitPointerLock = 흉내 풀기.
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = (q) => pathToFileURL(join(HERE, '..', '..', 'index.html')).href + (q ? '?' + q : '');
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };
const b = await launch();
const shot = async (n) => { if (SHOTS) await b.shot(join(SHOTS, 'normal-' + n + '.png')); };
const KEYS = { KeyY: [89, 'y'], Space: [32, ' '], KeyE: [69, 'e'] };
const key = async (code, down = true, up = true) => { const [vk, k] = KEYS[code]; if (down) await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: vk }); if (up) await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: vk }); await b.sleep(120); };
const mouse = (x, y) => b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
const errs = [];
// 갇힌 마우스 흉내 · 그린 커서 세기
const FAKE_LOCK = `(function(){ window.__lk = true; window.__exits = 0;
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: function () { return window.__lk ? document.getElementById('world-canvas') : null; } });
  document.exitPointerLock = function () { window.__lk = false; window.__exits++; }; return true; })()`;
const CURSORS = `[].filter.call(document.body.children, function (e) { return e.getAttribute('aria-hidden') === 'true' && e.style.position === 'fixed' && /translate/.test(e.style.transform) && e.style.display !== 'none'; }).length`;
// 토벌 판을 열 때 onEnd 를 엿본다(그리고 시험이 원하면 끝난 바로 그 순간 처음부터 · 마이룸으로)
const SPY = `(function(){ if (window.__spy) return true; window.__spy = true; var m0 = DL.Raid.mount;
  DL.Raid.mount = function (box, o) { var f = o.onEnd; o.onEnd = function (r) { window.__raidEnd = r; if (f) f(r); if (window.__onEnd === 'reset') DL.RaidFlow.reset(); if (window.__onEnd === 'room') DL.Main.go('room'); }; return m0(box, o); };
  return true; })()`;
const D = (e) => b.eval('(function(){ var D = DL.appDebug; return ' + e + '; })()');
async function toRaidFight() {
  await D('D.go(6)');
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro && DL.appDebug.raid().inIntro()', 10000, 50);
  await b.eval('DL.appDebug.raid().skipIntro(); true');
  return b.waitFor('DL.appDebug.raid().state().phase === "fight"', 4000, 50);
}

try {
  // ① 마이룸 → 섬: 커서 하나
  await b.goto(URL('screen=room'));
  ok('보통 모드(단계 막대 없음) · 마이룸', await b.waitFor('!!window.DL && DL.state.screen === "room" && DL.Main.worldOK() && !!DL.Main.roomControls() && DL.World.active() === "room"', 40000, 200) && !(await b.eval('!!document.querySelector(".d-steps")')));
  await b.eval(FAKE_LOCK); await b.sleep(300);
  const c0 = await b.eval(CURSORS);
  await b.eval('DL.Main.go("island"); true');
  await b.waitFor('DL.state.screen === "island" && DL.RaidFlow.active() && DL.appDebug.step() === 2', 15000, 100); await b.sleep(400);
  const c1 = await b.eval(CURSORS);
  await b.eval('window.__lk = false; true'); await b.sleep(200);   // Esc = 브라우저가 풂
  const c2 = await b.eval(CURSORS);
  ok('마이룸 → 섬(갇힌 마우스): 그린 커서 = 마이룸 1 → 섬 1(마이룸 커서는 바로 숨음) → 풀리면 0', c0 === 1 && c1 === 1 && c2 === 0, JSON.stringify({ room: c0, island: c1, esc: c2 }));

  // ② 마이룸 카메라 = 섬과 같은 규칙
  await b.eval('DL.Main.go("room"); true');
  await b.waitFor('DL.state.screen === "room" && DL.World.active() === "room"', 8000); await b.sleep(700);
  const rc = () => b.eval('DL.Main.roomControls()');
  const mode0 = await b.eval('DL.Main.roomControls().viewMode()');
  await b.eval('DL.World.view.lookAt(-4, -3); true'); await b.sleep(200);
  const lk0 = await b.eval('DL.World.view.look()');
  await key('Space', true, false); await b.sleep(150);
  const lk1 = await b.eval('DL.World.view.look()'), me1 = await b.eval('DL.World.roomPos()');
  await key('Space', false, true);
  ok('마이룸 Space = 카메라를 나에게 (섬과 같다)', Math.hypot(lk0.x + 4, lk0.z + 3) < 0.01 && Math.hypot(lk1.x - Math.max(-4.5, Math.min(4.5, me1.x)), lk1.z - Math.max(-3.5, Math.min(1.5, me1.z))) < 0.05, JSON.stringify({ before: lk0, after: lk1, me: me1 }));
  const lk2 = await b.eval('DL.World.view.look()');
  await mouse(1279, 400); await b.sleep(600); await mouse(640, 400); await b.sleep(100);
  const lk3 = await b.eval('DL.World.view.look()');
  ok('마이룸 가장자리 밀기: 커서를 오른쪽 끝에 대면 카메라가 밀린다(방 안쪽까지만)', mode0 === 'free' && Math.hypot(lk3.x - lk2.x, lk3.z - lk2.z) > 0.5 && Math.abs(lk3.x) <= 4.5 + 1e-6, JSON.stringify({ mode0, from: lk2, to: lk3 }));
  await key('KeyY'); await b.sleep(100);
  ok('마이룸 Y = 따라가기 고정', (await b.eval('DL.Main.roomControls().viewMode()')) === 'auto');
  await key('KeyY');
  void rc;

  // ③ 갇힌 채 미니게임 · 토벌에 들어가면 바로 풀린다
  await b.eval('DL.Main.go("island"); true');
  await b.waitFor('DL.state.screen === "island" && DL.RaidFlow.active() && DL.appDebug.hub.ready()', 15000); await b.sleep(400);
  await b.eval(FAKE_LOCK); await b.sleep(200);
  const held = await b.eval('({ c: ' + CURSORS + ', lk: window.__lk })');
  await D('D.go(3)');
  const freed = await b.waitFor('!!document.querySelector(".d-ov.on.coaster") && window.__lk === false', 1500, 30);
  ok('갇힌 채 점검대 미니게임 → 섬이 멈춰도 마우스가 바로 풀린다 · 그린 커서 0', held.lk === true && held.c === 1 && freed && (await b.eval(CURSORS)) === 0, JSON.stringify({ held, exits: await b.eval('window.__exits'), cursors: await b.eval(CURSORS) }));
  await shot('coaster-after-lock');
  await b.eval('document.querySelector("[data-leave]").click(); true');
  await b.waitFor('DL.appDebug.step() === 2 && !document.querySelector(".d-ov.on")', 4000);
  await b.eval(FAKE_LOCK); await b.sleep(200);
  await b.eval(SPY);
  await D('D.go(6)');
  const freedR = await b.waitFor('!!document.querySelector(".rd-canvas") && window.__lk === false', 3000, 30);
  ok('갇힌 채 토벌 → 마우스가 섬 캔버스에서 바로 풀린다(토벌 캔버스가 새로 쥘 수 있게)', freedR, 'exits ' + (await b.eval('window.__exits')));
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro && DL.appDebug.raid().inIntro()', 8000, 50);
  await b.eval('DL.appDebug.raid().skipIntro(); true');
  await b.waitFor('DL.appDebug.raid().state().phase === "fight"', 4000, 50);

  // ⑤ 진짜 토벌 끝 → 결과
  const cells0 = await b.eval('DL.state.player.cells');
  await b.eval('window.__raidEnd = null; document.querySelector(".rd [data-skip]").click(); true');
  const ended = await b.waitFor('!!window.__raidEnd && DL.appDebug.step() === 7 && DL.appDebug.done()', 20000, 100);
  const got = await b.eval('({ end: window.__raidEnd && { damage: window.__raidEnd.damage, partyDamage: window.__raidEnd.partyDamage, seconds: window.__raidEnd.seconds }, last: DL.state.player.raid.last && { damage: DL.state.player.raid.last.damage, partyDamage: DL.state.player.raid.last.partyDamage }, cells: DL.state.player.cells, shown: document.querySelector("[data-rd]").textContent })');
  ok('진짜 토벌 끝(onEnd) → 결과 = 그 판의 딜(가짜 결과 아님) · 셀 +60', ended && got.end && got.last.damage === got.end.damage && got.last.partyDamage === got.end.partyDamage && got.end.damage !== 184320 && got.shown.replace(/,/g, '') === String(got.end.damage) && got.cells === cells0 + 60, JSON.stringify(got));
  await shot('real-result');

  // ⑥ 끝난 직후 떠나기
  await D('D.go(2)'); await b.waitFor('DL.appDebug.step() === 2 && !document.querySelector(".d-ov.on")', 4000);
  const runs0 = await b.eval('DL.state.player.raid.runs');
  await toRaidFight();
  await b.eval('window.__raidEnd = null; window.__onEnd = "room"; document.querySelector(".rd [data-skip]").click(); true');
  await b.waitFor('!!window.__raidEnd', 20000, 50); await b.sleep(700);
  const left = await b.eval('({ screen: DL.state.screen, step: DL.appDebug.step(), runs: DL.state.player.raid.runs, applied: DL.state.player.raid.applied, ov: !!document.querySelector(".d-ov.on") })');
  // 정산은 끝난 그 순간 한 번(Codex 12/5 — 상자 · 결과 화면 중에 떠나도 이긴 결과가 남게) → 판 수 +1 한 번 · 늦게 온 예약(결과 화면 열기)은 버림
  ok('토벌이 끝난 바로 그 순간 마이룸으로 떠나면: 결과는 끝난 순간 한 번만 적용 · 늦게 온 예약(결과 화면)은 버림', left.screen === 'room' && left.runs === runs0 + 1 && left.applied === true && left.step !== 7 && !left.ov, JSON.stringify(left));
  await b.eval('DL.Main.go("island"); true');
  await b.waitFor('DL.state.screen === "island" && DL.RaidFlow.active() && DL.appDebug.step() === 4', 15000);
  await toRaidFight();
  await b.eval('window.__raidEnd = null; window.__onEnd = "reset"; document.querySelector(".rd [data-skip]").click(); true');
  await b.waitFor('!!window.__raidEnd', 20000, 50); await b.sleep(700);
  const rs = await b.eval('({ screen: DL.state.screen, last: DL.state.player.raid.last, applied: DL.state.player.raid.applied, runs: DL.state.player.raid.runs, cells: DL.state.player.cells, level: DL.state.player.level })');
  ok('토벌이 끝난 바로 그 순간 처음부터 → 그 판 결과가 되살아나지 않는다(last 없음 · applied · 처음 숫자)', rs.screen === 'title' && rs.last === null && rs.applied === true && rs.runs === 0 && rs.cells === 1000 && rs.level === 7, JSON.stringify(rs));
  await b.eval('window.__onEnd = null; true');

  // ④ 섬으로 가는 중 또 누르기
  await b.eval('DL.Main.go("room"); true');
  await b.waitFor('DL.state.screen === "room" && DL.World.active() === "room"', 8000); await b.sleep(300);
  // 첫 전환이 화면 이름만 '섬'으로 바꾸고 아직 3D 를 바꾸는 중일 때(발표자 N 연타와 같은 틈) 또 섬 · 미니게임 · 섬
  await b.eval(`(async function(){ DL.Main.go('island'); while (DL.state.screen !== 'island') await new Promise(function (r) { setTimeout(r, 5); });
    DL.Main.go('island'); DL.appDebug.go(3); DL.Main.go('island'); return true; })()`);
  await b.waitFor('DL.RaidFlow.active() && DL.appDebug.step() === 3', 10000); await b.sleep(1800);
  const tr = await b.eval('({ step: DL.appDebug.step(), coaster: !!document.querySelector(".d-ov.on.coaster"), screen: DL.state.screen })');
  ok('섬으로 가는 중에 또 눌러도(섬 · 미니게임 · 섬) 들어가기는 한 번 — 연 미니게임이 그대로 남는다', tr.step === 3 && tr.coaster && tr.screen === 'island', JSON.stringify(tr));
  await b.eval('document.querySelector("[data-leave]").click(); true');
  await b.waitFor('!document.querySelector(".d-ov.on")', 3000);

  // ⑦ 보통 모드 '한 달 뒤' (시연 도구)
  await b.eval('DL.Main.go("dashboard"); true');
  await b.waitFor('DL.state.screen === "dashboard" && !!document.querySelector("#demo-root .demo-pill")', 6000);
  await b.eval('document.querySelector("#demo-root .demo-pill").click(); true'); await b.sleep(200);
  await b.eval('[].filter.call(document.querySelectorAll("#demo-root .demo-btn"), function (x) { return /한 달 뒤/.test(x.textContent); })[0].click(); true');
  ok('시연 도구 한 달 뒤 → 섬 · 토벌 완료 카드에 다음 단추', await b.waitFor('DL.appDebug.step() === 8 && !!document.querySelector(".d-month-card [data-cont]") && DL.appDebug.done()', 15000, 100));
  const seen = [];
  for (const [sel, name] of [['.d-rankc', '순위 보상'], ['.d-teaser', '예고'], ['.d-end', '한 바퀴']]) {
    await b.waitFor('DL.appDebug.done()', 6000, 50);   // 연출이 끝난 뒤의 단추 = 다음 장면 (연출 중에 누르면 연출만 끝까지)
    await b.eval('document.querySelector("[data-cont]").click(); true');
    if (await b.waitFor('!!document.querySelector(' + JSON.stringify(sel) + ')', 4000)) seen.push(name);
    await b.sleep(300);
  }
  await shot('month-end');
  await b.eval('document.querySelector("[data-back]").click(); true');
  const back = await b.waitFor('DL.appDebug.step() === 4 && !document.querySelector(".d-ov.on")', 4000);
  ok('보통 모드에서도 카드 단추로 순위 보상 → 예고 → 한 바퀴 → 섬으로', seen.length === 3 && back, seen.join(' → '));

  // ⑧ 끝난 달엔 보스 포털이 닫힌다
  const mail0 = await b.eval('DL.state.player.mail[0].id');
  await b.eval('(function(){ var g = DL.appDebug.hub.places.gate; DL.appDebug.hub.teleport(g.x, g.z); return true; })()'); await b.sleep(500);
  const pr = await b.eval('document.querySelector("[data-prompt]").textContent');
  await key('KeyE'); await b.sleep(300);
  const t1 = await b.eval('({ step: DL.appDebug.step(), toast: document.querySelector(".d-toast").textContent })');
  await D('D.go(5)'); await b.sleep(400);
  const t2 = await b.eval('({ step: DL.appDebug.step(), party: !!document.querySelector(".d-party"), mail: DL.state.player.mail[0].id, rank: DL.appDebug.rank() })');
  ok('끝난 달: 보스 포털 = "이번 달 토벌 끝" · E · 단계 이동 모두 파티로 안 감 · 순위 보상 편지 그대로', /토벌 끝/.test(pr) && t1.step === 4 && /끝났어요/.test(t1.toast) && t2.step === 4 && !t2.party && t2.mail === mail0, JSON.stringify({ pr, t1, t2 }));

  errs.push(...b.errors);
  ok('콘솔 오류 0', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { fail++; console.log('  FAIL 시험 도중 멈춤: ' + (e && e.stack || e)); }
finally { b.close(); }
console.log(`\n앱 보통 모드 · 마우스 가두기 · 진짜 토벌 끝: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
