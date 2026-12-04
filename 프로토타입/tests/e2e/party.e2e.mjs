// node 프로토타입/tests/e2e/party.e2e.mjs — 월드 보스 토벌 '진짜 파티'(파티장 중계, 기획/28 D)를 서버 + 크롬 둘로.
// 지안(파티장) · 민서(친구). 확인: 방 만들기 → 코드로 들어감 → 빈자리 둘 = 봇 → 시작 → 민서 우클릭 걷기가 파티장 판에서 민서를 움직임
// → 민서 물방울 폭탄이 두 화면 모두에서 보스 체력을 깎음(민서 화면에 내 스킬 그림) → 보스 퀴즈 · 변신(기획/31): 민서 화면에도 같은 문제 번호 · 글 · 줄어든 경기장
// → 상태 크기 · 빠르기 → 민서 창이 꺼지면 그 자리 = 봇, 판은 계속
// → 서버 없이(file://) 열면 혼자(봇 셋) 그대로. 크롬마다 저장 공간이 따로라 다른 아이로 들어간다.
// api.eval 은 CDP Runtime.evaluate 로 우리 시험 페이지 안에서 우리가 쓴 식만 돌린다 (시험 전용). 바빌론은 CDN(인터넷 필요).
import { launch } from './cdp.mjs';
import { startServer } from '../../../server/index.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const shot = (b, name) => (SHOTS ? b.shot(join(SHOTS, name)) : null);
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const srv = await startServer({ port: 0, quiet: true });
const base = 'http://localhost:' + srv.port + '/raid.html?net=1&intro=0';
const A = await launch({ port: 9371 }), B = await launch({ port: 9372 });
const G = 'DL.raidDebug.game()', N = 'DL.raidDebug.net()';
const mouse = (b, type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (b, p, button) => { await mouse(b, 'mouseMoved', p.x, p.y); await mouse(b, 'mousePressed', p.x, p.y, button); await b.sleep(50); await mouse(b, 'mouseReleased', p.x, p.y, button); };
const key = async (b, code, vk) => { await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code.slice(3).toLowerCase(), windowsVirtualKeyCode: vk }); await b.sleep(40); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code.slice(3).toLowerCase(), windowsVirtualKeyCode: vk }); await b.sleep(60); };
const p1 = (b) => b.eval(`(function(){ var s = ${G}.state(), p = s.players[1]; return { x: p.x, z: p.z, human: !!p.human, bot: p.bot, name: p.name, dmg: p.damage, use: p.skillUse, phase: s.phase, hp: s.boss.hp }; })()`);
// 롤롤이가 시험 동안 공격 · 걷기를 쉬게 (파티장 판에서만 — 친구 화면은 그 판을 그대로 받는다)
const calm = () => A.eval(`(function(){ var s = ${G}.state(); s.boss.idleT = 999; s.boss.move = null; s.boss.act = { kind: 'hold', until: 1e9 }; s.teles.forEach(function(t){ t.done = true; }); s.teles = []; s.queue = []; s.quizDone = [true, true]; return true; })()`);   // 퀴즈는 아래에서 직접 연다

try {
  console.log('\n[방]');
  await A.goto(base + '&name=지안');
  await B.goto(base + '&name=민서&lv=9');
  ok('둘 다 서버에 붙고 방 화면', await A.waitFor('!!(window.DL&&DL.RaidNet&&DL.RaidNet.state.online&&document.querySelector("[data-create]"))', 20000) && await B.waitFor('!!(DL.RaidNet&&DL.RaidNet.state.online&&document.querySelector("[data-joinf]"))', 20000));
  await A.eval('document.querySelector("[data-create]").click(); true');
  ok('지안: 파티 만들기 → 코드 4글자', await A.waitFor('!!document.querySelector("[data-code]")', 4000));
  const code = await A.eval('document.querySelector("[data-code]").textContent');
  ok('코드 모양', /^[A-HJ-NP-Z2-9]{4}$/.test(code), code);
  await B.eval(`(function(){ var i = document.querySelector('[data-codein]'); i.value = ${JSON.stringify(code.toLowerCase())}; i.dispatchEvent(new Event('input')); document.querySelector('[data-joinf] button').click(); return true; })()`);
  ok('민서: 코드로 들어감 → 지안 화면에 민서 · 빈자리 둘(봇)', await A.waitFor('document.querySelectorAll("[data-seats] .rn-seat:not(.empty)").length===2 && document.querySelectorAll("[data-seats] .rn-seat.empty").length===2 && document.querySelector("[data-seats]").textContent.indexOf("민서")>=0', 4000));
  await shot(A, 'party-lobby-host.png'); await shot(B, 'party-lobby-member.png');
  ok('민서 화면엔 시작 단추 대신 "기다려요"', await B.waitFor('!document.querySelector("[data-start]") && document.body.textContent.indexOf("파티장이 시작하길 기다려요")>=0', 3000));

  console.log('\n[시작 → 같은 판]');
  await A.eval('DL.MobaControls.noLock = true; document.querySelector("[data-start]").click(); true');
  await B.eval('DL.MobaControls.noLock = true; true');
  ok('둘 다 판이 뜨고 싸움', await A.waitFor(`!!(DL.raidDebug&&DL.raidDebug.net&&${G}&&${G}.state().phase==="fight")`, 25000) && await B.waitFor(`!!(DL.raidDebug&&DL.raidDebug.net&&${G}&&${G}.state().phase==="fight")`, 25000));
  const roles = { a: await A.eval(`${N}.role + ':' + ${N}.seat`), b: await B.eval(`${N}.role + ':' + ${N}.seat`) };
  ok('지안 = 파티장(자리 0) · 민서 = 친구(자리 1)', roles.a === 'host:0' && roles.b === 'member:1', JSON.stringify(roles));
  const ros = await A.eval(`${G}.state().players.map(function(p){ return p.name + (p.me ? ':me' : p.human ? ':human' : ':bot'); }).join(',')`);
  ok('파티장 판: 나 · 민서(사람) · 봇 둘', /^지안:me,민서:human,[^,]+:bot,[^,]+:bot$/.test(ros), ros);
  const rosB = await B.eval(`${G}.state().players.map(function(p){ return p.name + (p.me ? ':me' : p.bot ? ':bot' : ':human'); }).join(',')`);
  ok('민서 화면: 나(민서)가 0번 · 지안 · 봇 둘', /^민서:me,지안:human,[^,]+:bot,[^,]+:bot$/.test(rosB), rosB);
  await calm();
  await A.sleep(400);

  console.log('\n[민서 우클릭 걷기 → 파티장 판에서 민서가 걷는다]');
  const m0 = await p1(A);
  const meB = await B.eval(`(function(){ var s = ${G}.state(), m = s.players[0], a = Math.atan2(m.x - s.boss.x, m.z - s.boss.z); return { x: m.x, z: m.z, tx: m.x + Math.sin(a + 1.2) * 3.5, tz: m.z + Math.cos(a + 1.2) * 3.5 }; })()`);
  ok('민서 화면의 내 자리 = 파티장 판의 민서 자리(0.3 안)', Math.hypot(meB.x - m0.x, meB.z - m0.z) < 0.3, JSON.stringify({ meB, m0 }));
  const tgt = { x: Math.max(-12, Math.min(12, meB.tx)), z: Math.max(-12, Math.min(12, meB.tz)) };
  const scr = await B.eval(`${G}.ground(${tgt.x}, ${tgt.z})`);
  // 두 화면에서 장면마다 '처음 움직인 때'를 잰다 (같은 맥 시계 Date.now)
  const watch = (b, i) => b.eval(`(function(){ var s = ${G}.state(), p = s.players[${i}], x0 = p.x, z0 = p.z; window.__moved = 0; (function f(){ if (Math.hypot(p.x - x0, p.z - z0) > 0.05) { window.__moved = Date.now(); return; } requestAnimationFrame(f); })(); return true; })()`);
  await watch(A, 1); await watch(B, 0);
  const t0 = await B.eval('Date.now()');
  await click(B, scr, 'right');
  ok('파티장 판에서 민서가 출발', await A.waitFor('window.__moved > 0', 3000));
  ok('민서 화면의 나도 출발', await B.waitFor('window.__moved > 0', 3000));
  const lat = { host: (await A.eval('window.__moved')) - t0, own: (await B.eval('window.__moved')) - t0 };
  console.log('       우클릭 → 파티장 판 ' + lat.host + 'ms · 민서 화면의 나 ' + lat.own + 'ms (같은 맥, 상태 1초 15번 · 0.05초 늦게 그림)');
  // 보통 130~170ms(파티장 40 + 다음 상태 기다림 ≤67 + 0.05초 늦게 그림). 헤드리스 크롬 둘이 소프트웨어 WebGL 로 같이 돌고 다른 시험까지 겹치면 장면이 느려 330ms 까지 봤다 → 한도 500
  ok('같은 맥에서 내 화면 반응 500ms 안', lat.own < 500, JSON.stringify(lat));
  await A.sleep(1300);
  const m1 = await p1(A);
  ok('파티장 판: 민서가 누른 자리에 도착(0.6 안)', Math.hypot(m1.x - tgt.x, m1.z - tgt.z) < 0.6, JSON.stringify({ m1: [m1.x, m1.z], tgt }));
  const meB1 = await B.eval(`(function(){ var m = ${G}.state().players[0]; return { x: m.x, z: m.z }; })()`);
  ok('민서 화면의 나도 같은 자리(0.3 안)', Math.hypot(meB1.x - m1.x, meB1.z - m1.z) < 0.3, JSON.stringify(meB1));
  const others = await B.eval(`(function(){ var s = ${G}.state(); return { boss: [s.boss.x, s.boss.z], jian: [s.players[1].x, s.players[1].z] }; })()`);
  const hostView = await A.eval(`(function(){ var s = ${G}.state(); return { boss: [s.boss.x, s.boss.z], jian: [s.players[0].x, s.players[0].z] }; })()`);
  ok('민서 화면의 롤롤이 · 지안 = 파티장 판과 같은 자리', Math.hypot(others.boss[0] - hostView.boss[0], others.boss[1] - hostView.boss[1]) < 0.3 && Math.hypot(others.jian[0] - hostView.jian[0], others.jian[1] - hostView.jian[1]) < 0.5, JSON.stringify({ others, hostView }));

  console.log('\n[민서 스킬 → 두 화면에서 보스 체력이 준다]');
  await calm();
  await B.eval(`(function(){ window.__fx = []; var o = DL.SkillFX.cast; DL.SkillFX.cast = function (s, a) { window.__fx.push(a.id + ':' + a.scale); return o.apply(this, arguments); }; return true; })()`);
  const d0 = (await p1(A)).dmg, hpB0 = await B.eval(`${G}.state().boss.hp`), dmgB0 = await B.eval(`${G}.state().players[0].damage`);
  ok('민서는 아직 딜 0 (걷기만 함)', d0 === 0 && dmgB0 === 0, JSON.stringify({ d0, dmgB0 }));
  const bossScr = await B.eval(`(function(){ var b = ${G}.state().boss; return ${G}.ground(b.x, b.z); })()`);
  await mouse(B, 'mouseMoved', bossScr.x, bossScr.y); await B.sleep(80);
  await key(B, 'KeyW', 87);
  await click(B, bossScr, 'left');
  ok('파티장 판: 민서가 물방울 폭탄을 씀 · 딜이 들어감', await A.waitFor(`(function(){ var p = ${G}.state().players[1]; return (p.skillUse.bubble || 0) >= 1 && p.damage > 0; })()`, 4000), JSON.stringify(await p1(A)));
  ok('민서 화면: 보스 체력이 줄고 내 딜이 보임', await B.waitFor(`${G}.state().boss.hp < ${hpB0} && ${G}.state().players[0].damage > 0`, 4000));
  ok('민서 화면: 내 스킬 그림(물방울 폭탄, 크게)이 나옴', await B.waitFor('window.__fx.indexOf("bubble:1") >= 0', 3000), await B.eval('JSON.stringify(window.__fx)'));
  await shot(B, 'party-member-fight.png'); await shot(A, 'party-host-fight.png');
  ok('민서 화면: 스킬 칸 쿨타임이 돈다', await B.eval(`${G}.state().players[0].cds.bubble > 0`));
  const hpA = await A.eval(`${G}.state().boss.hp`);
  await B.sleep(300);
  const hpB = await B.eval(`${G}.state().boss.hp`);
  ok('보스 체력: 민서 화면 ≈ 파티장 판 (0.5초 어치 안)', Math.abs(hpB - hpA) <= (await A.eval(`${G}.state().boss.hpMax`)) * 0.03, JSON.stringify({ hpA, hpB }));

  console.log('\n[보스 퀴즈 · 변신 → 민서 화면도 같은 문제]');
  await calm();
  ok('민서(친구)는 퀴즈를 못 연다 — 파티장만', (await B.eval('DL.raidDebug.quiz(0)')) === false);
  await A.eval('DL.raidDebug.quiz(0)');
  ok('두 화면 모두 문제 카드', await A.waitFor(`${G}.quizView().on`, 4000) && await B.waitFor(`${G}.quizView().on && ${G}.quizView().labels.length === 2`, 4000));
  await B.sleep(500);
  const qa = await A.eval(`(function(){ var v = ${G}.quizView(); return { q: v.q, text: v.text, labels: v.labels.map(function (l) { return l.text; }) }; })()`);
  const qb = await B.eval(`(function(){ var v = ${G}.quizView(), s = ${G}.state(); return { q: v.q, text: v.text, labels: v.labels.map(function (l) { return l.text; }), sq: s.quiz && s.quiz.q, left: s.quiz ? s.quiz.until - s.t : -1, bank: DL.RaidCore.quizBank()[v.q].q }; })()`);
  ok('민서 화면 = 같은 문제 번호 · 같은 글(번호로 제 문제 은행에서) · 같은 바닥 글씨 · 남은 시간', qa.q === qb.q && qb.sq === qa.q && qa.text === qb.text && qb.text === qb.bank && qa.labels.join() === qb.labels.join() && qb.left > 3 && qb.left <= 8, JSON.stringify({ qa, qb }));
  await shot(B, 'party-member-quiz.png');
  ok('퀴즈가 끝나면 민서 화면에도 결과("정답은 …")', await B.waitFor(`${G}.quizView().res && /정답은/.test(${G}.quizView().hint)`, 12000), await B.eval(`${G}.quizView().hint`));
  await A.sleep(2600);
  await A.eval('DL.raidDebug.transform()');
  ok('파티장이 변신 → 민서 화면도 어두워지고 경기장 반지름 13.5', await B.waitFor(`${G}.state().arenaR === 13.5 && ${G}.quizView().transformed`, 6000) && await B.waitFor(`${G}.quizView().dusk === 1`, 4000), JSON.stringify(await B.eval(`(function(){ var v = ${G}.quizView(); return { r: v.arenaR, dusk: v.dusk, t: v.transformed }; })()`)));
  await shot(B, 'party-member-transform.png');
  await calm();

  console.log('\n[상태 크기 · 빠르기]');
  const s0 = await A.eval(`JSON.stringify(${N}.stats)`), tA0 = Date.now();
  await A.sleep(3000);
  const sA = JSON.parse(await A.eval(`JSON.stringify(${N}.stats)`)), sA0 = JSON.parse(s0), sec = (Date.now() - tA0) / 1000;
  const rate = (sA.snaps - sA0.snaps) / sec, avg = (sA.bytes - sA0.bytes) / Math.max(1, sA.snaps - sA0.snaps);
  const sB = JSON.parse(await B.eval(`JSON.stringify(${N}.stats)`));
  console.log('       파티장 보냄: 1초 ' + rate.toFixed(1) + '번 · 평균 ' + Math.round(avg) + 'B · 가장 큰 것 ' + sA.maxBytes + 'B · 친구 명령 받음 ' + sA.orders + ' / 민서 받음 ' + sB.snaps + '개 · 보낸 명령 ' + sB.orders);
  ok('상태 1초 12~16번', rate >= 12 && rate <= 16.5, rate.toFixed(1));
  ok('상태 하나 평균 2KB 아래 · 가장 커도 서버 한도(16KB) 아래', avg < 2048 && sA.maxBytes < 16 * 1024, JSON.stringify({ avg: Math.round(avg), max: sA.maxBytes }));

  console.log('\n[민서 창이 꺼짐 → 그 자리 = 봇, 판은 계속]');
  await A.eval(`(function(){ var s = ${G}.state(); s.boss.idleT = 1; s.boss.act = { kind: 'idle', until: 0 }; return true; })()`);   // 롤롤이 다시 움직임
  const before = await p1(A);
  B.close();
  ok('파티장 판: 민서 자리가 봇으로', await A.waitFor(`(function(){ var p = ${G}.state().players[1]; return p.bot && !p.human; })()`, 5000));
  ok('파티장 화면에 "민서 나갔어요" 알림', await A.waitFor('!!document.querySelector(".rn-toast") && document.querySelector(".rn-toast").textContent.indexOf("민서")>=0', 2000));
  await shot(A, 'party-host-left-toast.png');
  await A.sleep(2500);
  const after = await p1(A);
  ok('봇이 된 민서 자리가 움직이고 싸운다 · 판은 계속', after.phase === 'fight' && (Math.hypot(after.x - before.x, after.z - before.z) > 0.5 || after.dmg > before.dmg), JSON.stringify({ before: [before.x, before.z, before.dmg], after: [after.x, after.z, after.dmg] }));
  ok('서버: 방은 그대로 · 민서 자리 빔', srv.parties.parties.size === 1 && [...srv.parties.parties.values()][0].seats.filter(Boolean).length === 1);

  console.log('\n[파티장 넘기기 → 끝 → 방이 다시 열림]');
  await A.eval(`${G}.skip(); true`);
  ok('넘기기 → 결과', await A.waitFor('!!window.__raidResult', 12000));
  ok('서버: 판이 끝나 방이 다시 열림(started=false)', await A.waitFor('true', 10) && await (async () => { for (let i = 0; i < 30; i++) { if (![...srv.parties.parties.values()][0].started) return true; await A.sleep(100); } return false; })());

  const errs = A.errors.filter((e) => !/favicon|404/.test(e));
  ok('파티장 화면 콘솔 오류 0', errs.length === 0, errs.slice(0, 5).join('\n       '));
} catch (e) {
  fail++;
  console.log('  FAIL 시험 도중 멈춤: ' + e.message);
} finally {
  A.close(); B.close();
}

console.log('\n[앱(index.html) 파티 찾기 → 같은 판]');
const X = await launch({ port: 9374 }), Y = await launch({ port: 9375 });
try {
  const app = 'http://localhost:' + srv.port + '/index.html?present=1';
  await X.goto(app + '&name=지안'); await Y.goto(app + '&name=하준');
  ok('두 앱이 뜨고 서버에 붙음', await X.waitFor('!!(window.DL&&DL.appDebug&&DL.Net&&DL.Net.online&&DL.appDebug.step()===1)', 30000) && await Y.waitFor('!!(window.DL&&DL.appDebug&&DL.Net&&DL.Net.online&&DL.appDebug.step()===1)', 30000));
  for (const b of [X, Y]) await b.eval('DL.MobaControls.noLock = true; DL.appDebug.go(5); true');
  ok('파티 찾기: 기본은 봇 셋 · 입장 켜짐 · 아래에 "친구랑 하기"', await X.waitFor('document.querySelectorAll(".d-ps.in").length === 3 && !document.querySelector("[data-enter]").disabled && !!document.querySelector(".rn-bar [data-rn-create]")', 15000) && await Y.waitFor('!!document.querySelector(".rn-bar [data-rn-joinf]")', 15000));
  await X.eval('document.querySelector("[data-rn-create]").click(); true');
  ok('지안: 파티 만들기 → 코드', await X.waitFor('!!document.querySelector(".rn-bar [data-code]")', 4000));
  const code2 = await X.eval('document.querySelector(".rn-bar [data-code]").textContent');
  await Y.eval(`(function(){ var i = document.querySelector('[data-rn-code]'); i.value = ${JSON.stringify(code2)}; document.querySelector('[data-rn-joinf] button').click(); return true; })()`);
  ok('지안 칸에 하준(진짜 친구) · 나머지 둘 = 봇', await X.waitFor('document.querySelectorAll(".d-ps.real").length === 1 && document.querySelector(".d-ps.real").textContent.indexOf("하준") >= 0 && document.querySelectorAll(".d-ps.in").length === 3', 4000));
  ok('하준 화면: 입장 꺼짐 · "파티장이 입장하길 기다려요"', await Y.waitFor('document.querySelector("[data-enter]").disabled && document.querySelector(".d-pnote").textContent.indexOf("파티장") >= 0', 4000));
  await shot(X, 'party-app-host.png');
  await X.eval('document.querySelector("[data-enter]").click(); true');
  const inRaid = (b) => b.waitFor('DL.appDebug.step() === 6 && !!DL.appDebug.raid() && DL.appDebug.raid().state().players.length === 4', 20000);
  ok('지안이 입장 → 둘 다 토벌로', await inRaid(X) && await inRaid(Y));
  const ax = await X.eval('DL.appDebug.raid().state().players.map(function(p){ return p.name + (p.me ? ":me" : p.human ? ":human" : ":bot"); }).join(",")');
  const ay = await Y.eval('DL.appDebug.raid().state().players.map(function(p){ return p.name + (p.me ? ":me" : p.bot ? ":bot" : ":human"); }).join(",")');
  ok('지안 판: 나 · 하준(사람) · 봇 둘 / 하준 화면: 나(하준) · 지안 · 봇 둘', /^지안:me,하준:human,[^,]+:bot,[^,]+:bot$/.test(ax) && /^하준:me,지안:human,[^,]+:bot,[^,]+:bot$/.test(ay), ax + ' / ' + ay);
  for (const b of [X, Y]) { await b.eval('(function(){ var r = DL.appDebug.raid(); if (r.inIntro && r.inIntro()) r.skipIntro(); return true; })()'); }
  ok('하준 화면이 파티장 판을 받는다(보스 체력이 같이 준다)', await Y.waitFor('DL.appDebug.raid().state().phase === "fight" && DL.appDebug.raid().state().boss.hp < DL.appDebug.raid().state().boss.hpMax', 15000));
  await shot(Y, 'party-app-member.png');
  // Codex G #3: 파티장이 N(발표자 넘기기)을 누르면 진짜 끝으로 — 친구도 같은 결과로 가고 '파티장이 나갔어요'가 안 뜬다
  await Y.eval('DL.appDebug.next(); true');   // 친구의 N 은 아무것도 안 함
  ok('친구가 N 을 눌러도 판은 그대로', (await Y.eval('DL.appDebug.step() === 6 && DL.appDebug.raid().state().phase === "fight"')));
  await X.eval('DL.appDebug.next(); true');
  ok('파티장 N → 두 앱 모두 결과(7단계) · 친구 화면에 "파티장이 나갔어요" 없음', await X.waitFor('DL.appDebug.step() === 7', 30000) && await Y.waitFor('DL.appDebug.step() === 7', 30000) && !(await Y.eval('!!document.querySelector(".rn-over")')));
  ok('둘 다 같은 판의 결과(파티 딜이 같다)', (await X.eval('DL.appDebug.model().raid.partyDamage')) === (await Y.eval('DL.appDebug.model().raid.partyDamage')), JSON.stringify([await X.eval('DL.appDebug.model().raid'), await Y.eval('DL.appDebug.model().raid.partyDamage')]).slice(0, 200));
  ok('서버: 파티는 그대로(파티장이 떠나지 않음)', [...srv.parties.parties.values()].some((p) => p.seats.filter(Boolean).length === 2));
  const errs = [...X.errors, ...Y.errors].filter((e) => !/favicon|404/.test(e));
  ok('두 앱 콘솔 오류 0', errs.length === 0, errs.slice(0, 5).join('\n       '));
} catch (e) {
  fail++;
  console.log('  FAIL 시험 도중 멈춤: ' + e.message);
} finally {
  X.close(); Y.close();
}

console.log('\n[서버 없이 = 혼자(봇 셋) 그대로]');
const C = await launch({ port: 9373 });
try {
  await C.goto(pathToFileURL(join(HERE, '..', '..', 'raid.html')).href + '?net=1&auto&intro=0');
  ok('file:// 로 열면 "서버에 안 붙었어요" · 혼자 단추', await C.waitFor('!!document.querySelector("[data-solo]") && document.body.textContent.indexOf("서버에 안 붙었어요")>=0', 15000));
  await C.eval('document.querySelector("[data-solo]").click(); true');
  ok('혼자 시작 → 봇 셋 파티로 싸움', await C.waitFor(`!!(DL.raidDebug && ${G}.state().phase === "fight" && ${G}.state().players.length === 4 && ${G}.state().players.slice(1).every(function(p){ return p.bot; }))`, 25000));
  await C.sleep(2500);
  ok('봇이 싸운다 (보스 체력이 준다)', await C.eval(`${G}.state().boss.hp < ${G}.state().boss.hpMax`));
  const errs = C.errors.filter((e) => !/favicon|404|ERR_FILE_NOT_FOUND|socket\.io/.test(e));
  ok('콘솔 오류 0', errs.length === 0, errs.slice(0, 5).join('\n       '));
} catch (e) {
  fail++;
  console.log('  FAIL 시험 도중 멈춤: ' + e.message);
} finally {
  C.close();
  await srv.close();
}

console.log(`\n진짜 파티 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
