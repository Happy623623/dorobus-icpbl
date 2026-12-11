// node 프로토타입/tests/e2e/app-ops.e2e.mjs [사진폴더] — 운영자 화면 · 운영 숫자와 토벌 흐름이 만나는 경계 (Codex 최종 검수 G #1 · #2 · #8 되풀이 막기)
// ① 토벌 중 운영자 화면을 열고 그동안 토벌이 끝나면 → 섬으로 돌아오는 순간 결과가 열린다 (#1)
// ② 미니게임 경험치 0 은 운영자 저장에서 거절 · 그래도 0 이 들어와도(운영 밖) 새 스킬 연출은 끝나고, N(빨리 감기)으로도 멈추지 않는다 (#2)
// ③ 섬 전체 HP 를 1,000 으로 두고 토벌 한 판 → HP 0 = 이달 완료 · 순위 정산 편지 · 포털 닫힘 · 셀이 더 안 나감
//    · HP 0 으로 저장한 채 처음부터 해도 완료로 시작 (#8) ④ 콘솔 오류 0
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
const shot = async (n) => { if (SHOTS) await b.shot(join(SHOTS, 'ops-' + n + '.png')); };
const D = (e) => b.eval('(function(){ var D = DL.appDebug; return ' + e + '; })()');
// 페이지가 멈추면(끝없는 반복) 시험도 멈추지 않게 시간 제한
const evalT = (e, ms) => Promise.race([b.eval(e), new Promise((r) => setTimeout(() => r('__timeout'), ms))]);
const SPY = `(function(){ if (window.__spy) return true; window.__spy = true; var m0 = DL.Raid.mount;
  DL.Raid.mount = function (box, o) { var f = o.onEnd; o.onEnd = function (r) { window.__raidEnd = r; if (f) f(r); }; return m0(box, o); }; return true; })()`;
async function toFight() {
  await D('D.go(6)');
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro && DL.appDebug.raid().inIntro()', 10000, 50);
  await b.eval('DL.appDebug.raid().skipIntro(); true');
  return b.waitFor('DL.appDebug.raid().state().phase === "fight"', 4000, 50);
}
async function skipRaid() {   // 토벌 안 '시연: 넘기기' = 진짜 끝(onEnd)
  await b.eval('window.__raidEnd = null; document.querySelector(".rd [data-skip]").click(); true');
  return b.waitFor('!!window.__raidEnd', 20000, 50);
}

try {
  await b.goto(URL('screen=island'));
  ok('보통 모드 섬', await b.waitFor('!!window.DL && DL.RaidFlow && DL.RaidFlow.ready() && DL.appDebug.step() === 2', 40000, 200));
  await b.eval('DL.MobaControls.noLock = true; ' + SPY);
  await D('(D.model().skills.dash.level = 5, true)');   // 롤러코스터를 깬 아이처럼(물 스킬은 처음부터 · 보스 포털도 늘 열림, 영균 12/6)

  // ① 토벌 중 운영자 화면 → 그동안 끝남 → 돌아오면 결과
  ok('토벌 싸움', await toFight());
  await b.eval('DL.Main.go("operator"); true');
  await b.waitFor('DL.state.screen === "page" && !document.getElementById("page-root").hidden', 5000);
  const ended = await skipRaid(); await b.sleep(900);
  const mid = await b.eval('({ step: DL.appDebug.step(), applied: DL.state.player.raid.applied })');
  await b.eval('DL.Pages.close(); true');
  const opened = await b.waitFor('DL.state.screen === "island" && DL.appDebug.step() === 7 && !!document.querySelector(".d-ov.on .d-result")', 5000, 100);
  await b.waitFor('DL.appDebug.done()', 15000, 100);
  const after = await b.eval('({ applied: DL.state.player.raid.applied, runs: DL.state.player.raid.runs, dmg: DL.state.player.raid.last && DL.state.player.raid.last.damage })');
  ok('운영자 화면에 있는 동안 토벌이 끝나면 → 섬으로 돌아오는 순간 결과(7단계)가 열리고 적용된다', ended && mid.step === 6 && opened && after.applied === true && after.runs === 1 && after.dmg === (await b.eval('window.__raidEnd.damage')), JSON.stringify({ mid, after }));
  await shot('result-after-page');
  await D('D.go(2)'); await b.waitFor('DL.appDebug.step() === 2 && !document.querySelector(".d-ov.on")', 4000);

  // ② 경험치 0
  const rej = await b.eval('DL.Ops.setSkills({ xpMinigame: 0, xpUse: 0 })');
  ok('운영자 화면: 미니게임 경험치 0 은 저장 거절(쉬운 글) · 값 그대로', !rej.ok && rej.errors.some((x) => /미니게임 경험치/.test(x)) && (await b.eval('DL.Skills.XP_MINIGAME')) > 0, JSON.stringify(rej.errors));
  await b.eval('DL.Skills.XP_MINIGAME = 0; DL.Skills.XP_USE = 0; true');   // 운영 밖에서 0 이 들어온 때(옛 저장값 등)도 연출은 끝나야 한다
  const fresh = '(function(){ var m = DL.appDebug.model(); m.skills.dash.level = 0; m.skills.dash.xp = 0; Object.keys(m.tasks).forEach(function (k) { delete m.tasks[k]; }); return true; })()';
  await b.eval(fresh);
  await D('D.go(3)'); await b.waitFor('!!document.querySelector(".d-ov.on.coaster")', 6000);
  await b.eval('DL.appDebug.next(); true');   // 과제 달성으로 넘기기 → 새 스킬 연출
  await b.waitFor('!!document.querySelector(".d-unlock")', 5000);
  const doneSlow = await evalT('new Promise(function (r) { var t0 = performance.now(); (function f() { if (DL.appDebug.done()) r(true); else if (performance.now() - t0 > 20000) r(false); else setTimeout(f, 100); })(); })', 25000);
  const lvA = await b.eval('DL.appDebug.model().skills.dash.level');
  ok('경험치 0 이어도 새 스킬 연출이 끝나고 첫 해금 보너스로 2단계 모양(Lv5)까지 간다', doneSlow === true && lvA === 5, JSON.stringify({ doneSlow, lvA }));
  await D('D.go(2)'); await b.waitFor('DL.appDebug.step() === 2', 4000);
  await b.eval(fresh);
  await D('D.go(3)'); await b.waitFor('!!document.querySelector(".d-ov.on.coaster")', 6000);
  await b.eval('DL.appDebug.next(); true');
  await b.waitFor('!!document.querySelector(".d-unlock")', 5000);
  const ff = await evalT('(DL.appDebug.next(), new Promise(function (r) { setTimeout(function () { r(DL.appDebug.done()); }, 300); }))', 5000);
  ok('N(빨리 감기)으로 연출을 넘겨도 끝없이 돌지 않는다(페이지가 바로 답한다)', ff === true, String(ff));
  await b.eval('DL.Ops.reset("skills"); true');
  await D('D.go(4)'); await b.waitFor('DL.appDebug.step() === 4 && !document.querySelector(".d-ov.on")', 4000);

  // ③ HP 1,000 → 한 판으로 완료 · 정산 · 포털 닫힘
  const set = await b.eval('DL.Ops.setBoss({ hpLeft: 1000 })');
  const c0 = await b.eval('DL.state.player.cells'), mail0 = await b.eval('DL.state.player.mail.length');
  await toFight(); await skipRaid();
  await b.waitFor('DL.appDebug.step() === 7 && DL.appDebug.done()', 15000, 100);
  const w = await b.eval('({ hp: DL.state.worldBoss.hpLeft, done: DL.state.worldBoss.done, mail: DL.state.player.mail.slice(0, 2).map(function (m) { return m.id; }), monthDone: DL.state.player.raid.monthDone, cells: DL.state.player.cells })');
  ok('HP 1,000 → 토벌 한 판으로 HP 0 = 이달 완료 · 순위 정산 편지(우편함)', set.ok && w.hp === 0 && w.done === true && w.mail.some((id) => /^m-month-/.test(id)) && w.monthDone === (await b.eval('DL.state.worldBoss.month')) && (await b.eval('DL.state.player.mail.length')) === mail0 + 2, JSON.stringify(w));
  await D('D.go(4)'); await b.waitFor('DL.appDebug.step() === 4 && !document.querySelector(".d-ov.on")', 4000);
  await D('D.go(5)'); await b.sleep(400);
  const blocked = await b.eval('({ step: DL.appDebug.step(), party: !!document.querySelector(".d-party"), toast: document.querySelector(".d-toast").textContent, cells: DL.state.player.cells })');
  ok('완료된 달: 보스 포털로 못 들어가고 셀이 더 나가지 않는다', blocked.step === 4 && !blocked.party && /끝났어요/.test(blocked.toast) && blocked.cells === c0 + (await b.eval('DL.data.raid.cellsPerRaid')), JSON.stringify(blocked));
  await shot('month-done-gate');
  // HP 0 으로 저장한 채 처음부터
  await b.eval('DL.Ops.setBoss({ hpLeft: 0 }); DL.RaidFlow.reset(); true');
  await b.waitFor('DL.state.screen === "title"', 5000); await b.sleep(300);
  const rs = await b.eval('({ hp: DL.state.worldBoss.hpLeft, done: DL.state.worldBoss.done })');
  ok('HP 0 으로 저장한 채 처음부터 → 완료로 시작(HP · 완료가 어긋나지 않음)', rs.hp === 0 && rs.done === true, JSON.stringify(rs));
  await b.eval('DL.Ops.reset(); DL.RaidFlow.reset(); true'); await b.sleep(300);
  ok('되돌리면 다시 열린 달', (await b.eval('DL.state.worldBoss.done')) === false && (await b.eval('DL.state.worldBoss.hpLeft')) > 0);
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} catch (e) { fail++; console.log('  FAIL 시험 도중 멈춤: ' + (e && e.stack || e)); }
finally { b.close(); }
console.log(`\n운영 숫자 × 토벌 흐름 경계: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
