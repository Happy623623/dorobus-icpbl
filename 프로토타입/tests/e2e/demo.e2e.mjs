// node 프로토타입/tests/e2e/demo.e2e.mjs [사진폴더] — 토벌 시연 한 흐름(demo.html)을 크롬에서 처음부터 끝까지.
// 섬 = 진짜 섬(world.js, index.html 과 같은 회사 지도 섬) · 조작 = 섬과 토벌이 같은 moba-controls.js.
// 조작은 모두 진짜 마우스 · 키 이벤트(CDP Input.*)로 한다 — 사람이 할 수 있는지 본다. 멀리 옮기는 것만 시험 준비로 바로 세운다(teleport).
// ① 마이룸 카드 → 포털 → 섬(마이룸 포털 받침) ② 우클릭 걷기: 바로 출발 · 넘치지 않고 멈춤 · 누르고 끌면 따라감 · 왼쪽 클릭은 안 걷기
// ③ 이상 현상 우클릭 = 물총 계속 ④ W 겨누기 → 클릭 = 물방울 폭탄 · Esc 취소 ⑤ 전광판(진짜 전광판 앞 E) ⑥ 롤러코스터 점검대 의자 우클릭 → 미니게임
// ⑦ 새 스킬 카드 Lv5 ⑧ Q 겨누기 → 클릭 = 물살 돌진 ⑨ 롤러코스터 나무 터널(이상 현상 구역) 보스 포털 우클릭 → 파티 → 토벌
// ⑩ 토벌 안에서도 같은 조작(우클릭 이동 · Q 겨누기 · 클릭) ⑪ 결과 · 한 달 뒤 · 순위 · 예고 · 한 바퀴 ⑫ N 만으로 한 바퀴 ⑬ 콘솔 오류 0.
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'demo.html')).href;
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9353 });
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'demo-' + name + '.png')); };
const KEYS = { KeyN: [78, 'n'], KeyW: [87, 'w'], KeyQ: [81, 'q'], KeyE: [69, 'e'], Escape: [27, 'Escape'], Space: [32, ' '] };
const tap = async (code) => {
  const [vk, key] = KEYS[code];
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk });
  await b.sleep(40);
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk });
  await b.sleep(120);
};
const mouse = (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button = 'left') => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };
const clickEl = async (sel) => { const r = await b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`); if (r) await click(r, 'left'); return !!r; };
const D = (expr) => b.eval('(function(){ var D = DL.demoDebug, H = D.hub, W = DL.World; return ' + expr + '; })()');
const text = (sel) => b.eval('(document.querySelector(' + JSON.stringify(sel) + ') || {}).textContent || ""');
const scr = (x, z, h = 0) => D(`H.screen(${x}, ${z}, ${h})`);
const aimOf = (sel) => b.eval(`(document.querySelector(${JSON.stringify(sel)}) || { getAttribute: function () { return null; } }).getAttribute("data-aim")`);
const orderOf = (sel) => b.eval(`(document.querySelector(${JSON.stringify(sel)}) || { getAttribute: function () { return null; } }).getAttribute("data-order")`);
// 크롬 안에서 50ms 마다 내 자리를 잰다 (CDP 왕복이 끼지 않게)
const traceStart = (n = 40) => b.eval(`(function(){ window.__tr = []; var t0 = performance.now(); (function f(){ var p = DL.World.playerPos(); window.__tr.push([performance.now() - t0, p.x, p.z]); if (window.__tr.length < ${n}) setTimeout(f, 50); })(); return true; })()`);

try {
  await b.goto(PAGE);
  ok('demo.html 이 뜬다 (바빌론 · 진짜 섬 · 마이룸 카드)', await b.waitFor('!!window.BABYLON && !!window.DL && !!DL.World && !!DL.demoDebug && !!document.querySelector("[data-portal]")', 25000));
  const temp = await D('D.temp');
  console.log('       임시 대역: ' + (temp.length ? temp.join(', ') : '없음 (모두 진짜 모듈)'));
  ok('섬이 다 뜨면 포털 단추가 열린다', await b.waitFor('DL.demoDebug.hub.ready() && !document.querySelector("[data-portal]").disabled', 40000, 200));
  await b.sleep(500);
  await shot('1-title');

  await clickEl('[data-portal]');
  ok('포털 → 섬 (2단계) · 마이룸 포털 받침에 선다', await b.waitFor('DL.demoDebug.step() === 2', 4000) && (await D('Math.hypot(H.me().x - H.places.portal.x, H.me().z - H.places.portal.z)')) < 8);
  await b.sleep(1500);
  await shot('2-island');

  // ② 우클릭 걷기
  const p0 = await D('H.me()');
  const goal = { x: p0.x + 4, z: p0.z + 5 };
  const gs = await scr(goal.x, goal.z);
  await click(gs, 'left');
  await b.sleep(400);
  const pl = await D('H.me()');
  ok('왼쪽 클릭만으로는 걷지 않는다', Math.hypot(pl.x - p0.x, pl.z - p0.z) < 0.05);
  await traceStart();
  await click(gs, 'right');
  await b.sleep(60);
  await shot('2-move-marker');
  await b.sleep(2090);
  const tr = await b.eval('window.__tr');
  const dist = (q) => Math.hypot(goal.x - q[1], goal.z - q[2]);
  const first = tr.findIndex((q) => Math.hypot(q[1] - tr[0][1], q[2] - tr[0][2]) > 0.05);
  let over = 0; for (let i = 1; i < tr.length; i++) over = Math.max(over, dist(tr[i]) - dist(tr[i - 1]));
  const still = tr.slice(-6).every((q) => Math.hypot(q[1] - tr[tr.length - 1][1], q[2] - tr[tr.length - 1][2]) < 1e-6);
  ok('섬: 우클릭하면 바로 출발 (100ms 안)', first >= 0 && tr[first][0] < 160, first >= 0 ? Math.round(tr[first][0]) + 'ms' : '안 움직임');
  ok('섬: 우클릭한 자리에 넘치지 않고 딱 멈춘다', dist(tr[tr.length - 1]) < 0.3 && over < 0.03 && still, dist(tr[0]).toFixed(1) + ' → ' + dist(tr[tr.length - 1]).toFixed(2) + ' · 넘침 ' + over.toFixed(3));
  // 걷는 속도가 고르다 (가속 · 미끄러짐 없음): 50ms 마다 간 거리
  const steps = []; for (let i = first + 1; i < tr.length; i++) { const d = Math.hypot(tr[i][1] - tr[i - 1][1], tr[i][2] - tr[i - 1][2]); if (d > 0.01) steps.push(d / ((tr[i][0] - tr[i - 1][0]) / 1000)); }
  const mid = steps.slice(1, -1), vmin = Math.min(...mid), vmax = Math.max(...mid);
  ok('섬: 걷는 속도가 고르다 (처음부터 같은 빠르기)', mid.length >= 3 && vmin > 4.5 && vmax < 8, mid.map((v) => v.toFixed(1)).join(' '));
  // 누르고 끌기: 오른쪽 버튼을 누른 채 커서를 옮기면 따라간다
  const h0 = await D('H.me()');
  const ha = await scr(h0.x + 3, h0.z + 3), hb = await scr(h0.x - 3, h0.z + 6);
  await mouse('mouseMoved', ha.x, ha.y); await mouse('mousePressed', ha.x, ha.y, 'right');
  for (let i = 1; i <= 8; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: ha.x + (hb.x - ha.x) * i / 8, y: ha.y + (hb.y - ha.y) * i / 8, button: 'right', buttons: 2 }); await b.sleep(90); }
  await b.sleep(600);
  const cur = await D('H.controls.mouse()');               // 손을 떼는 순간 커서 아래 땅 (카메라가 따라오니 계속 앞으로 간다)
  await mouse('mouseReleased', hb.x, hb.y, 'right');
  await b.sleep(1600);
  const h1 = await D('H.me()');
  await b.sleep(200);
  const h2 = await D('H.me()');
  const ang = (ax, az, bx, bz) => Math.acos(Math.max(-1, Math.min(1, (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1)))) * 180 / Math.PI;
  const dragAng = ang(h1.x - h0.x, h1.z - h0.z, cur.x - h0.x, cur.z - h0.z);
  ok('섬: 우클릭을 누른 채 끌면 커서 쪽으로 계속 걷고, 떼면 그 자리에서 멈춘다', Math.hypot(h1.x - h0.x, h1.z - h0.z) > 4 && dragAng < 20 && Math.hypot(h2.x - h1.x, h2.z - h1.z) < 1e-6, Math.hypot(h1.x - h0.x, h1.z - h0.z).toFixed(1) + 'm · 커서와 ' + dragAng.toFixed(0) + '°');

  // ③ 작은 이상 현상 우클릭 = 물총 계속 (분수 광장 둘레)
  const mob = await D('(function(){ var m = H.mobs().filter(function (x) { return !x.dead; })[0]; H.teleport(m.x - 4.5, m.z - 2); return m; })()');
  await b.sleep(400);
  const mobsBefore = await D('H.mobs().filter(function (m) { return !m.dead; }).length');
  const ms = await D(`(function(){ var m = H.mobs().filter(function (x) { return !x.dead; }).sort(function (a, c) { var me = H.me(); return Math.hypot(a.x-me.x,a.z-me.z) - Math.hypot(c.x-me.x,c.z-me.z); })[0]; return H.screen(m.x, m.z, 1); })()`);
  await click(ms, 'right');
  await b.sleep(250);
  const ord = await orderOf('.di-canvas');
  await shot('2-attack');
  await b.sleep(1400);
  const mobsAfter = await D('H.mobs().filter(function (m) { return !m.dead; }).length');
  ok('섬: 이상 현상 우클릭 = 물총을 계속 쏴서 터뜨린다', ord === 'attack' && mobsAfter < mobsBefore, ord + ' · ' + mobsBefore + ' → ' + mobsAfter);

  // ④ W 겨누기 → 클릭
  const m2 = await D(`(function(){ var m = H.mobs().filter(function (x) { return !x.dead; })[0]; H.teleport(m.x - 5, m.z - 3); return m; })()`);
  await b.sleep(300);
  const m2s = await D(`(function(){ var me = H.me(), m = H.mobs().filter(function (x) { return !x.dead; }).sort(function (a, c) { return Math.hypot(a.x-me.x,a.z-me.z) - Math.hypot(c.x-me.x,c.z-me.z); })[0]; return H.screen(m.x, m.z); })()`);
  await mouse('mouseMoved', m2s.x, m2s.y);
  await tap('KeyW');
  const aimW = await aimOf('.di-canvas');
  await b.sleep(150);
  await shot('2-aim-w');
  await tap('Escape');
  const aimEsc = await aimOf('.di-canvas');
  ok('섬: W = 겨누기 표시 · Esc 로 닫힘 (아직 안 나감)', aimW === 'bubble' && !aimEsc && (await D('D.model().skills.bubble.xp')) === 0, aimW + ' → ' + aimEsc);
  await tap('KeyW');
  await click(m2s, 'left');
  await b.sleep(250);
  await shot('2-skill');
  await b.sleep(900);
  const bubbleXp = await D('D.model().skills.bubble');
  ok('섬: W 겨누고 클릭 = 물방울 폭탄 (스킬 경험치 +)', bubbleXp.xp > 0 && !(await aimOf('.di-canvas')), JSON.stringify(bubbleXp));

  // ⑤ 전광판 (진짜 전광판 앞)
  await D('(function(){ var p = H.places.sign; H.teleport(p.x, p.z); return true; })()');
  await b.sleep(600);
  ok('전광판 앞 → "E 전광판 크게 보기"', /전광판/.test(await text('[data-prompt]')));
  await shot('2-sign');
  await tap('KeyE');
  await b.sleep(400);
  const board = await text('.d-board');
  ok('전광판 = 섬 전체 HP · 남은 날 · 딜 순위(나 14위)', /6,200,000/.test(board) && /남은 날/.test(board) && /14위/.test(board) && /1위/.test(board), board.slice(0, 100));
  await tap('KeyE');
  ok('E 로 닫힘', await b.waitFor('!document.querySelector(".d-board")', 1500));

  // ⑥ 롤러코스터 점검대 의자를 우클릭 → 걸어가 앉으면 미니게임
  await D('(function(){ var c = H.places.coaster; H.teleport(c.x + 4, c.z - 4); return true; })()');
  await b.sleep(500);
  await shot('2-coaster-desk');
  const cs = await D('(function(){ var c = H.places.coaster; return H.screen(c.x, c.z); })()');
  await click(cs, 'right');
  ok('점검대 의자 우클릭 → 걸어가 → 미니게임 덮개 + 과제 목록', await b.waitFor('DL.demoDebug.step() === 3 && document.querySelectorAll(".d-tasks li").length > 0 && !!document.querySelector("[data-skip]")', 6000));
  await b.sleep(1500);
  await shot('3-coaster');
  await clickEl('[data-skip]');
  ok('시연 넘기기 → 새 스킬 카드', await b.waitFor('!!document.querySelector(".d-unlock")', 3000), await text('.d-unlock h2'));
  await b.sleep(1400);
  await shot('3-unlock-t1');
  const lv5 = await b.waitFor('DL.demoDebug.done() && DL.demoDebug.model().skills.dash.level >= 5', 20000, 200);
  ok('스킬 경험치가 차서 물살 돌진 Lv5 (2단계 모양)', lv5 && /2단계/.test(await text('[data-utier]')), JSON.stringify(await D('D.model().skills.dash')));
  await shot('3-unlock-t2');

  // ⑧ 섬에서 Q 겨누기 → 클릭
  await clickEl('[data-ugo]');
  ok('섬으로 → Q 안내', await b.waitFor('DL.demoDebug.step() === 4', 2000) && /Q/.test(await text('[data-hint]')));
  await b.sleep(900);
  const q0 = await D('H.me()');
  const qt = await scr(q0.x + 2, q0.z + 6);
  await mouse('mouseMoved', qt.x, qt.y);
  await tap('KeyQ');
  const aimQ = await aimOf('.di-canvas');
  await b.sleep(150);
  await shot('4-aim-q');
  await click(qt, 'left');
  await b.sleep(200);
  await shot('4-dash');
  await b.sleep(500);
  const q1 = await D('H.me()');
  const islandSame = aimQ === 'dash' && Math.hypot(q1.x - q0.x, q1.z - q0.z) > 3;
  ok('섬: Q = 겨누기 표시 → 클릭 = 물살 돌진', islandSame, aimQ + ' · ' + Math.hypot(q1.x - q0.x, q1.z - q0.z).toFixed(1) + ' 이동');

  // ⑨ 이상 현상 구역(롤러코스터 나무 터널) — 밝은 섬에서 우중충한 구역으로 넘어가는 모습 · 보스 포털 우클릭
  await D('(function(){ var z = H.places.zone; H.teleport(z.x - 11, z.z - 7); return true; })()');   // 구역 서쪽 밝은 풀밭에서 우중충한 구역 · 터널을 본다
  await b.sleep(1600);
  await shot('4-zone-edge');
  await D('(function(){ var g = H.places.gate, z = H.places.zone; H.teleport(g.x + (g.x - z.x) * 0.5, g.z + (g.z - z.z) * 0.5); return true; })()');
  await b.sleep(1500);
  await shot('4-zone-in');
  const gp = await D('(function(){ var g = H.places.gate; return H.screen(g.x, g.z); })()');
  await click(gp, 'right');
  ok('보스 포털 우클릭 → 걸어가 → 파티 찾기 → 셋이 자동으로 채워짐', await b.waitFor('DL.demoDebug.step() === 5 && document.querySelectorAll(".d-ps.in").length === 3 && !document.querySelector("[data-enter]").disabled', 9000));
  await shot('5-party');
  await clickEl('[data-enter]');
  ok('입장 → 토벌 화면', await b.waitFor('DL.demoDebug.step() === 6 && !!document.querySelector("[data-raid]") && !!document.querySelector(".rd-canvas")', 4000));
  await b.sleep(2500);

  // ⑩ 토벌 안에서도 같은 조작
  const R = (e) => D('(function(){ var G = D.raid(); return ' + e + '; })()');
  await R('(function(){ var s = G.state(); s.boss.idleT = 99; s.teles = []; s.queue = []; return true; })()');
  const r0 = await R('(function(){ var m = G.state().players[0]; return [m.x, m.z]; })()');
  const rg = await R(`G.ground(${r0[0]} + 3, ${r0[1]} - 3)`);
  await click(rg, 'right');
  await b.sleep(900);
  const r1 = await R('(function(){ var m = G.state().players[0]; return [m.x, m.z]; })()');
  const rbp = await R('(function(){ var s = G.state(); return G.ground(s.boss.x, s.boss.z); })()');
  await mouse('mouseMoved', rbp.x, rbp.y);
  await tap('KeyQ');
  const raidAim = await aimOf('.rd-canvas');
  await b.sleep(120);
  await shot('6-raid-aim');
  await click(rbp, 'left');
  await b.sleep(500);
  const raidUse = await R('G.state().players[0].skillUse');
  const raidSame = Math.hypot(r1[0] - (r0[0] + 3), r1[1] - (r0[1] - 3)) < 0.4 && raidAim === 'dash' && raidUse.dash === 1;
  ok('토벌: 우클릭 이동 · Q 겨누기 → 클릭 = 물살 돌진', raidSame, raidAim + ' · ' + JSON.stringify(raidUse));
  ok('같은 조작: 섬과 토벌 모두 우클릭 이동 · Q 겨누기 · 왼쪽 클릭 쓰기 (moba-controls.js 하나)', islandSame && raidSame && first >= 0);
  await shot('6-raid');

  // 6 → 7. 토벌 넘기기 → 결과
  const hpBefore = await D('D.model().island.hpLeft');
  await tap('KeyN');
  ok('N(다음) → 결과', await b.waitFor('DL.demoDebug.step() === 7 && !!document.querySelector(".d-result")', 4000));
  await b.sleep(1800);
  await shot('7-result-mid');
  const resDone = await b.waitFor('DL.demoDebug.done() && !!document.querySelector("[data-rgo]") && !document.querySelector("[data-rgo]").hidden', 15000, 200);
  const m7 = await D('D.model()');
  const rank7 = await D('D.rank()');
  ok('결과: 섬 전체 HP 가 파티 딜만큼 줄고 Lv8 · 순위 오름', resDone && m7.island.hpLeft < hpBefore && m7.level === 8 && rank7 < 14 && /Lv8/.test(await text('.d-lvup')), 'HP ' + hpBefore + ' → ' + m7.island.hpLeft + ' · Lv' + m7.level + ' · ' + rank7 + '위');
  await shot('7-result');
  await clickEl('[data-rgo]');
  ok('섬으로 → "한 달 뒤" 단추', await b.waitFor('!document.querySelector("[data-month]").hidden', 2000));
  await b.sleep(900);
  await shot('7-island');

  // 8. 한 달 뒤
  await clickEl('[data-month]');
  ok('한 달 뒤 → 토벌 완료!', await b.waitFor('DL.demoDebug.step() === 8 && DL.demoDebug.model().island.done && /토벌 완료/.test(document.querySelector(".d-month-card").textContent)', 8000, 200));
  await b.sleep(600);
  await shot('8-done');
  await b.waitFor('DL.demoDebug.done()', 5000);
  await tap('KeyN');
  ok('딜 순위 보상 (1~3위 · 4~10위 · 모두에게)', await b.waitFor('!!document.querySelector(".d-rankc") && /모두에게/.test(document.querySelector(".d-rankc").textContent)', 3000));
  await b.sleep(600);
  await shot('8-rank');
  await tap('KeyN'); await tap('KeyN');
  ok('다음 달 보스 예고', await b.waitFor('!!document.querySelector(".d-teaser")', 3000));
  await shot('8-teaser');
  await tap('KeyN'); await tap('KeyN');
  ok('한 바퀴 정리 카드', await b.waitFor('document.querySelectorAll(".d-node").length === 5', 3000));
  await b.sleep(400);
  await shot('8-end');

  // 발표자: 처음부터 N 만 눌러 끝까지 (미니게임 · 토벌 · 연출을 모두 건너뜀)
  await clickEl('[data-again]');
  ok('처음부터 → 1단계', await b.waitFor('DL.demoDebug.step() === 1 && !!document.querySelector("[data-portal]")', 3000));
  let presses = 0;
  while (presses < 60 && !(await b.eval('document.querySelectorAll(".d-node").length === 5'))) { await tap('KeyN'); await b.sleep(250); presses++; }
  ok('N 만 눌러도 1 → 8 한 바퀴 카드까지 간다', await b.eval('document.querySelectorAll(".d-node").length === 5'), 'N ' + presses + '번 · Lv' + (await D('D.model().level')));
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n토벌 시연 한 흐름 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
