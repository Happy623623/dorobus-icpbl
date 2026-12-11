// node 프로토타입/tests/e2e/app.e2e.mjs [사진폴더] — 진짜 앱(index.html, 발표 모드 ?present=1)의 토벌 흐름을 크롬에서 처음부터 끝까지 (12/4 demo.e2e 를 앱으로 옮김).
// 섬 = 진짜 섬(world.js 회사 지도 섬) · 조작 = 마이룸 · 섬 · 토벌이 같은 moba-controls.js(롤 방식).
// 조작은 모두 진짜 마우스 · 키 이벤트(CDP Input.*)로 한다 — 사람이 할 수 있는지 본다. 멀리 옮기는 것만 시험 준비로 바로 세운다(teleport).
// ① 시작 → 대시보드(이번 달 토벌 카드) → 마이룸(우클릭으로 걷고, 포털을 우클릭하면 걸어가 들어감) → 섬(마이룸 포털 받침)
// ② 우클릭 걷기: 바로 출발 · 넘치지 않고 멈춤 · 누르고 끌면 따라감 · 왼쪽 클릭은 안 걷기
// ③ 이상 현상 우클릭 = 물총 계속 ④ W 겨누기 → 클릭 = 물방울 폭탄 · Esc 취소 ⑤ 전광판(진짜 전광판 앞 E) = 이번 달 토벌 판
// ⑥ 관람차 점검대 = 곧 열려요(도감) · 롤러코스터 점검대 의자 우클릭 → 미니게임(Coaster3D) ⑦ 새 스킬 카드 Lv5 ⑧ Q 겨누기 → 클릭 = 물살 돌진
// ⑨ 롤러코스터 나무 터널(이상 현상 구역) 보스 포털 우클릭 → 파티(봇) → 토벌 ⑩ 토벌: 보스 등장 오프닝 → Space 건너뛰기 · 같은 조작
// ⑪ 결과 → 앱 그릇: 셀 +60 · 우편함 보상 상자(받기 → 인벤토리) · 랭킹 R(이달 딜 순위) · 칭호북 T(첫 토벌) · 섬으로 돌아오면 섬이 그려지고 걷는다
//    · 한 달 뒤(토벌 완료 · 순위 보상 편지 · 칭호) · 예고 · 한 바퀴 ⑫ 처음부터 → N 만으로 시작 화면에서 한 바퀴 카드까지
// ⑬ 같은 입력 = 같은 움직임: 섬과 토벌에서 Q(2m 앞) · D 구르기 · 걷다가 W 를 똑같이 눌러 거리 · 시간 · 멈춤을 견준다(장면마다 잼)
// ⑭ 새 명령 규칙(구르기 = 공격 대상 끊기) · 섬 길찾기가 새 장애물을 피함 · 구르기가 장애물을 뚫지 않음 · 전광판 첫 문구 ⑮ demo.html = 발표 모드로 넘김 ⑯ 콘솔 오류 0.
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'index.html')).href + '?present=1';
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9353 });
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'app-' + name + '.png')); };
// 마이룸 장면의 땅 자리 → 화면 자리 (마이룸 카메라로)
const roomScr = (x, z) => b.eval(`(function(){ var B = BABYLON, sc = DL.World.roomScene(), cam = sc.activeCamera, eng = sc.getEngine(), w = eng.getRenderWidth(), h = eng.getRenderHeight();
  var p = B.Vector3.Project(new B.Vector3(${x}, 0, ${z}), B.Matrix.Identity(), sc.getTransformMatrix(), cam.viewport.toGlobal(w, h)), r = document.getElementById('world-canvas').getBoundingClientRect(), k = r.width / w;
  return { x: r.left + p.x * k, y: r.top + p.y * k }; })()`);
const KEYS = { KeyN: [78, 'n'], KeyW: [87, 'w'], KeyQ: [81, 'q'], KeyE: [69, 'e'], Escape: [27, 'Escape'], Space: [32, ' '], KeyD: [68, 'd'], KeyY: [89, 'y'] };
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
const D = (expr) => b.eval('(function(){ var D = DL.appDebug, H = D.hub, W = DL.World; return ' + expr + '; })()');
const text = (sel) => b.eval('(document.querySelector(' + JSON.stringify(sel) + ') || {}).textContent || ""');
const scr = (x, z, h = 0) => D(`H.screen(${x}, ${z}, ${h})`);
const aimOf = (sel) => b.eval(`(document.querySelector(${JSON.stringify(sel)}) || { getAttribute: function () { return null; } }).getAttribute("data-aim")`);
const orderOf = (sel) => b.eval(`(document.querySelector(${JSON.stringify(sel)}) || { getAttribute: function () { return null; } }).getAttribute("data-order")`);
// 크롬 안에서 장면마다(requestAnimationFrame) 내 자리를 잰다 (CDP 왕복이 끼지 않게). 누른 순간(pointerdown · keydown)도 같은 시계로 window.__in 에
const ISL = 'DL.World.playerPos()', RAIDP = 'DL.appDebug.raid().state().players[0]';
const recStart = (posExpr = ISL, n = 120) => b.eval(`(function(){ window.__tr = []; window.__in = []; var t0 = performance.now(); window.__t0 = t0;
  if (!window.__inHook) { window.__inHook = true; ['pointerdown', 'keydown'].forEach(function (k) { window.addEventListener(k, function (e) { if (window.__in) window.__in.push([performance.now() - window.__t0, k + ':' + (e.code || e.button)]); }, true); }); }
  (function f(){ var p; try { p = ${posExpr}; } catch (e) { return; } window.__tr.push([performance.now() - t0, p.x, p.z]); if (window.__tr.length < ${n}) requestAnimationFrame(f); })(); return true; })()`);   // 재는 동안 판이 닫히면(토벌 → 결과) 조용히 멈춘다
const traceStart = (n = 140) => recStart(ISL, n);
// 한 번 움직인 것: 처음 움직인 장면 바로 앞 ~ 마지막으로 움직인 장면 (거리 · 시간)
const motion = (tr) => { let s0 = -1, e = -1; for (let i = 1; i < tr.length; i++) if (Math.hypot(tr[i][1] - tr[i - 1][1], tr[i][2] - tr[i - 1][2]) > 1e-4) { if (s0 < 0) s0 = i; e = i; } if (s0 < 0) return { dist: 0, dur: 0 }; return { dist: +Math.hypot(tr[e][1] - tr[s0 - 1][1], tr[e][2] - tr[s0 - 1][2]).toFixed(3), dur: Math.round(tr[e][0] - tr[s0 - 1][0]) }; };

// 토벌 HUD 판 + 시연 단계 막대 · 알림이 서로 겹치는지
const hudOverlap = `(function(){ var sel = ['.rd-boss', '.rd-timer', '.rd-meter', '.rd-side', '.rd-me', '.rd-skills', '.rd-keys', '.d-steps'], R = sel.map(function (s) { var e = document.querySelector(s); if (!e) return null; var r = e.getBoundingClientRect(), o = getComputedStyle(e).opacity; return r.width && o !== '0' ? { s: s, r: r } : null; }).filter(Boolean), out = [];
  for (var i = 0; i < R.length; i++) for (var j = i + 1; j < R.length; j++) { var a = R[i].r, c = R[j].r; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push(R[i].s + '×' + R[j].s); }
  R.forEach(function (x) { if (x.r.left < -1 || x.r.right > innerWidth + 1 || x.r.top < -1 || x.r.bottom > innerHeight + 1) out.push(x.s + ' 밖'); });
  return out; })()`;
const RD = (e) => D('(function(){ var G = D.raid(); return ' + e + '; })()');
// 같은 입력을 섬 · 토벌에 똑같이: ① Q 겨누고 2m 앞 클릭 ② 3m 앞을 보고 D, 0.3초 뒤 또 D(쿨타임) ③ 7m 앞 우클릭으로 걷다가 W 겨누고 클릭
// ④ 7m 앞 우클릭 걷기 빠르기 ⑤ W 를 쓰자마자 Q Q(같은 키 두 번 = 쓰기) → Q 는 W 의 굳는 시간(skills.js lock)만큼 뒤에 나간다
const keyNow = async (code) => { const [vk, k] = KEYS[code]; await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: vk }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: vk }); };
const speedOf = (tr) => { const mv = []; for (let i = 1; i < tr.length; i++) if (Math.hypot(tr[i][1] - tr[i - 1][1], tr[i][2] - tr[i - 1][2]) > 1e-4) mv.push(tr[i]); const vs = []; for (let i = 0, j = 0; i < mv.length; i++) { while (j < mv.length && mv[j][0] - mv[i][0] < 100) j++; if (j >= mv.length) break; vs.push(Math.hypot(mv[j][1] - mv[i][1], mv[j][2] - mv[i][2]) / ((mv[j][0] - mv[i][0]) / 1000)); } vs.sort((a, c) => a - c); return vs.length ? +vs[vs.length >> 1].toFixed(2) : 0; };
async function sameInput(env, place, scrAt, pos, x0, z0) {
  const P = env === 'raid' ? RAIDP : ISL, out = {};
  const resetCd = () => (env === 'raid' ? RD('(function(){ var m = G.state().players[0]; Object.keys(m.cds).forEach(function (k) { m.cds[k] = 0; }); m.lock = 0; return true; })()') : D('D.resetCooldowns()'));
  await resetCd();
  await place(x0, z0); await b.sleep(1300);
  let me = await pos(), t = await scrAt(me.x + 2, me.z);
  await mouse('mouseMoved', t.x, t.y); await b.sleep(50); await tap('KeyQ');
  me = await pos(); t = await scrAt(me.x + 2, me.z); await mouse('mouseMoved', t.x, t.y);   // 누르기 바로 앞 화면으로 다시 맞춘다(카메라가 아직 조금 따라오는 중일 수 있어서)
  await recStart(P, 70); await click(t, 'left'); await b.sleep(800);
  out.q = motion(await b.eval('window.__tr'));
  await place(x0, z0); await b.sleep(1300);
  me = await pos(); t = await scrAt(me.x + 3, me.z);
  await mouse('mouseMoved', t.x, t.y); await b.sleep(50); await recStart(P, 70); await tap('KeyD'); await b.sleep(800);
  out.roll = motion(await b.eval('window.__tr'));
  const rr = await pos(); await recStart(P, 30); await tap('KeyD'); await b.sleep(400);
  out.roll2 = +Math.hypot((await pos()).x - rr.x, (await pos()).z - rr.z).toFixed(3);
  await place(x0, z0); await b.sleep(1300);
  me = await pos();
  const far = await scrAt(me.x + 7, me.z), nearT = await scrAt(me.x + 3, me.z + 2.5);
  const use0 = env === 'raid' ? await RD('G.state().players[0].skillUse.bubble || 0') : await D('D.model().skills.bubble.xp');
  await click(far, 'right'); await b.sleep(350);
  await mouse('mouseMoved', nearT.x, nearT.y); await tap('KeyW'); await click(nearT, 'left'); await b.sleep(250);
  const a = await pos(); await b.sleep(600); const c = await pos();
  const use1 = env === 'raid' ? await RD('G.state().players[0].skillUse.bubble || 0') : await D('D.model().skills.bubble.xp');
  out.walked = +Math.hypot(a.x - me.x, a.z - me.z).toFixed(2); out.castStop = +Math.hypot(c.x - a.x, c.z - a.z).toFixed(3); out.cast = use1 > use0;
  // ④ 걷기 빠르기
  await place(x0, z0); await b.sleep(1300);
  me = await pos(); const far2 = await scrAt(me.x + 7, me.z);
  await recStart(P, 90); await click(far2, 'right'); await b.sleep(1400);
  out.speed = speedOf(await b.eval('window.__tr'));
  // ⑤ W → 바로 Q Q: W 를 누른(클릭한) 순간부터 돌진이 움직이기 시작할 때까지
  await resetCd(); await place(x0, z0); await b.sleep(1300);
  me = await pos();
  const wT = await scrAt(me.x + 3, me.z + 2.5), qT = await scrAt(me.x + 2, me.z);
  await mouse('mouseMoved', wT.x, wT.y); await tap('KeyW');
  await recStart(P, 70);
  await mouse('mousePressed', wT.x, wT.y, 'left'); await mouse('mouseReleased', wT.x, wT.y, 'left');
  await mouse('mouseMoved', qT.x, qT.y); await keyNow('KeyQ'); await keyNow('KeyQ');
  await b.sleep(900);
  const wq = await b.eval('({ tr: window.__tr, inp: window.__in })');
  const tW = (wq.inp.filter((x) => x[1] === 'pointerdown:0')[0] || [0])[0], tQ = (wq.inp.filter((x) => x[1] === 'keydown:KeyQ').slice(-1)[0] || [0])[0];
  let mv0 = -1; for (let i = 1; i < wq.tr.length; i++) if (Math.hypot(wq.tr[i][1] - wq.tr[i - 1][1], wq.tr[i][2] - wq.tr[i - 1][2]) > 1e-4) { mv0 = i; break; }
  out.wq = mv0 > 0 ? Math.round(wq.tr[mv0 - 1][0] - tW) : -1; out.wqKeys = Math.round(tQ - tW);
  return out;
}

try {
  // ① 진짜 앱 화면: 시작 → 대시보드 → 마이룸 → 포털 → 섬
  await b.goto(PAGE);
  ok('index.html?present=1 이 뜬다 (시작 화면 · 발표 단계 막대 1단계)', await b.waitFor('!!window.BABYLON && !!window.DL && !!DL.World && !!DL.appDebug && !!document.querySelector(".title") && DL.appDebug.step() === 1 && !!document.querySelector(".d-steps li.on [data-go=\\"1\\"]")', 25000));
  ok('3D 가 다 뜬다', await b.waitFor('DL.UI.worldReady && DL.Main.worldOK()', 40000, 200));
  await b.eval('DL.MobaControls.noLock = true');
  await b.sleep(500);
  await shot('1-title');
  await b.eval('[].filter.call(document.querySelectorAll(".title .btn"), function (x) { return /직접 해 보기/.test(x.textContent); })[0].click(); true');
  ok('직접 해 보기 → 대시보드: 이번 달 토벌 카드(섬 전체 HP · 남은 날 · 내 순위) · 셀 · Lv7', await b.waitFor('DL.state.screen === "dashboard" && !!document.querySelector(".raid-card")', 4000) && /6,200,000/.test(await text('.raid-card')) && /14위/.test(await text('.raid-card')) && /18일/.test(await text('.raid-card')) && /Lv\. 7/.test(await text('.pill-lv')), (await text('.raid-card')).slice(0, 80));
  await b.sleep(400);
  await shot('1-dashboard');
  await clickEl('[data-raidpanel]');
  ok('대시보드 → 이번 달 토벌 판', await b.waitFor('!!document.querySelector("[data-board]") && /롤롤이/.test(document.querySelector("[data-board]").textContent)', 2000));
  await tap('Escape');
  await b.eval('[].filter.call(document.querySelectorAll(".raid-card .btn"), function (x) { return /마이룸에서 들어가기/.test(x.textContent); })[0].click(); true');
  ok('마이룸으로 (롤 조작 안내)', await b.waitFor('DL.state.screen === "room" && DL.World.active() === "room" && /우클릭/.test((document.querySelector(".hint.tip") || {}).textContent || "")', 8000), await text('.hint.tip'));
  await b.sleep(900);
  await shot('1-room');
  // 마이룸 우클릭 걷기 (왼쪽 클릭은 안 걷는다)
  const rp0 = await b.eval('DL.World.roomPos()');
  const rgo = await roomScr(rp0.x + 2.2, rp0.z - 1.2);
  await click(rgo, 'left'); await b.sleep(400);
  const rpL = await b.eval('DL.World.roomPos()');
  await click(rgo, 'right'); await b.sleep(1300);
  const rp1 = await b.eval('DL.World.roomPos()');
  ok('마이룸: 왼쪽 클릭은 안 걷고 · 우클릭한 자리로 걷는다', Math.hypot(rpL.x - rp0.x, rpL.z - rp0.z) < 0.05 && Math.hypot(rp1.x - (rp0.x + 2.2), rp1.z - (rp0.z - 1.2)) < 0.5, JSON.stringify({ from: [rp0.x, rp0.z].map((v) => +v.toFixed(2)), to: [rp1.x, rp1.z].map((v) => +v.toFixed(2)) }));
  // 포털을 우클릭 → 걸어가 → 섬
  const portal = await b.eval('DL.World.hotspots("room").filter(function (h) { return h.id === "room-portal"; })[0]');
  await click(await roomScr(portal.x, portal.z), 'right');
  ok('마이룸 포털 우클릭 → 걸어가 들어감 → 섬 (2단계) · 마이룸 포털 받침에 선다', await b.waitFor('DL.state.screen === "island" && DL.appDebug.step() === 2 && DL.appDebug.hub.ready()', 12000) && (await D('Math.hypot(H.me().x - H.places.portal.x, H.me().z - H.places.portal.z)')) < 8);
  await b.sleep(1500);
  await shot('2-island');
  const islHud = await b.eval(`(function(){ var sel = ['.d-me', '.d-boss', '.d-hint', '.d-skills', '.d-hud .mm', '.lbar', '.chat', '.d-steps'], R = sel.map(function (s) { var e = document.querySelector(s); if (!e) return null; var r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).opacity !== '0' ? { s: s, r: r } : null; }).filter(Boolean), out = [];
    for (var i = 0; i < R.length; i++) for (var j = i + 1; j < R.length; j++) { var a = R[i].r, c = R[j].r; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push(R[i].s + '×' + R[j].s); }
    return { n: R.length, out: out, old: !!document.querySelector('.meter, .flow-chips, .sign-band, .guide') }; })()`);
  ok('섬 HUD: 내 판 · 보스 판 · 안내 · 스킬 칸 · 지도 · 메뉴 줄 · 채팅 · 단계 막대가 겹치지 않고, 옛 관람차 미터 · 능력치 칩 · 고장 띠는 없다', islHud.n === 8 && islHud.out.length === 0 && !islHud.old, JSON.stringify(islHud));
  const sign = await b.eval('({ lines: DL.World.signLines(), board: DL.appDebug.hub.board() })');
  ok('섬 3D 전광판에 처음부터 월드 보스 문구가 걸린다 (준비 전 받은 문구도 빠지지 않음)', !!sign.lines && /월드 보스/.test(sign.lines[0]) && /남은 HP/.test(sign.lines[0]) && sign.board === sign.lines.join('|'), JSON.stringify(sign.lines));

  // ①' 섬 카메라(롤 방식, 영균 12/3) — 토벌과 같은 조작 모듈: 보통은 안 따라감 · 가장자리 = 화면 밀기 · Space 누르는 동안 나에게 · Y 고정
  await b.eval('DL.MobaControls.noLock = true');
  const iv0 = await D('H.view()'), im0 = await D('H.me()');
  ok('섬 카메라: 처음엔 풀린 카메라(free)', iv0 && iv0.mode === 'free', JSON.stringify(iv0));
  const iwalk = await scr(im0.x + (iv0.x - im0.x) * 0.5 + 3, im0.z + (iv0.z - im0.z) * 0.5 + 2);
  await click(iwalk, 'right'); await b.sleep(1100);
  const iv1 = await D('H.view()'), im1 = await D('H.me()');
  ok('섬 카메라: 걸어가도 화면은 그 자리', Math.hypot(im1.x - im0.x, im1.z - im0.z) > 2 && Math.hypot(iv1.x - iv0.x, iv1.z - iv0.z) < 0.05, JSON.stringify({ walked: Math.hypot(im1.x - im0.x, im1.z - im0.z).toFixed(1), cam: Math.hypot(iv1.x - iv0.x, iv1.z - iv0.z).toFixed(3) }));
  const icv = await b.eval(`(function(){ var r = document.querySelector('#world-canvas').getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; })()`);
  await mouse('mouseMoved', icv.l + icv.w / 2, icv.t + icv.h - 3); await b.sleep(500);
  await mouse('mouseMoved', icv.l + icv.w / 2, icv.t + icv.h / 2);
  const iv2 = await D('H.view()');
  ok('섬 카메라: 커서를 아래 가장자리에 대면 화면이 아래로 밀린다', Math.hypot(iv2.x - iv1.x, iv2.z - iv1.z) > 3, Math.hypot(iv2.x - iv1.x, iv2.z - iv1.z).toFixed(1) + 'm');
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 }); await b.sleep(150);
  const iv3 = await D('H.view()'), im3 = await D('H.me()');
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 }); await b.sleep(80);
  ok('섬 카메라: Space = 바로 나에게 (구르지 않음)', iv3.mode === 'me' && Math.hypot(iv3.x - im3.x, iv3.z - im3.z) < 0.6 && (await orderOf('#world-canvas')) !== 'dodge', JSON.stringify({ mode: iv3.mode, off: Math.hypot(iv3.x - im3.x, iv3.z - im3.z).toFixed(2) }));
  await tap('KeyY');
  ok('섬 카메라: Y = 따라가기 고정 (아래 옛 시험은 따라가는 카메라에서 잰다)', (await D('H.view().mode')) === 'auto');
  await D(`(function(){ H.teleport(${im0.x}, ${im0.z}); return true; })()`); await b.sleep(1000);   // 처음 자리(마이룸 포털 받침)로 — 아래 걷기 시험이 거기서 잰다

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
  await b.sleep(2150);   // 재는 동안엔 사진을 찍지 않는다(화면 캡처가 장면 하나를 늦춰 걸음 빠르기 창이 흔들린다 — 사진은 재고 난 뒤)
  const tr = await b.eval('window.__tr'), tPress = (await b.eval('(window.__in.filter(function (x) { return x[1] === "pointerdown:2"; })[0] || [0])'))[0];
  const dist = (q) => Math.hypot(goal.x - q[1], goal.z - q[2]);
  const first = tr.findIndex((q) => Math.hypot(q[1] - tr[0][1], q[2] - tr[0][2]) > 0.05);
  let over = 0; for (let i = 1; i < tr.length; i++) over = Math.max(over, dist(tr[i]) - dist(tr[i - 1]));
  const still = tr.slice(-6).every((q) => Math.hypot(q[1] - tr[tr.length - 1][1], q[2] - tr[tr.length - 1][2]) < 1e-6);
  ok('섬: 우클릭하면 바로 출발 (장면마다 재서 누른 뒤 100ms 안)', first >= 0 && tr[first][0] - tPress < 100, first >= 0 ? Math.round(tr[first][0] - tPress) + 'ms' : '안 움직임');
  ok('섬: 우클릭한 자리에 넘치지 않고 딱 멈춘다', dist(tr[tr.length - 1]) < 0.3 && over < 0.03 && still, dist(tr[0]).toFixed(1) + ' → ' + dist(tr[tr.length - 1]).toFixed(2) + ' · 넘침 ' + over.toFixed(3));
  // 걷는 속도가 고르다 (가속 · 미끄러짐 없음): 장면마다 잰 자리로 100ms 창마다 빠르기 — 토벌과 같은 6.2m/s 근처
  const moving = []; for (let i = first; i < tr.length; i++) { if (Math.hypot(tr[i][1] - tr[i - 1][1], tr[i][2] - tr[i - 1][2]) < 1e-4) break; moving.push(tr[i]); }
  moving.pop();   // 닿는 장면은 '그 점에 딱 선다'라 한 걸음이 짧다(설계) — 그 장면이 낀 창은 빼고 잰다(12/5: 닿는 때에 따라 창 하나가 5.0 안팎으로 흔들렸다)
  const vs = []; for (let i = 0, j = 0; i < moving.length; i++) { while (j < moving.length && moving[j][0] - moving[i][0] < 100) j++; if (j >= moving.length) break; vs.push(Math.hypot(moving[j][1] - moving[i][1], moving[j][2] - moving[i][2]) / ((moving[j][0] - moving[i][0]) / 1000)); }
  const vmin = Math.min(...vs), vmax = Math.max(...vs);
  ok('섬: 걷는 속도가 고르다 (처음부터 같은 빠르기 · 100ms 창)', vs.length >= 4 && vmin > 5.2 && vmax < 7.2, vs.length + '창 · ' + vmin.toFixed(1) + '~' + vmax.toFixed(1) + 'm/s');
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
  const ord = await orderOf('#world-canvas');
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
  const aimW = await aimOf('#world-canvas');
  await b.sleep(150);
  await shot('2-aim-w');
  await tap('Escape');
  const aimEsc = await aimOf('#world-canvas');
  ok('섬: W = 겨누기 표시 · Esc 로 닫힘 (아직 안 나감)', aimW === 'bubble' && !aimEsc && (await D('D.model().skills.bubble.xp')) === 0, aimW + ' → ' + aimEsc);
  await tap('KeyW');
  await click(m2s, 'left');
  await b.sleep(250);
  await shot('2-skill');
  await b.sleep(900);
  const bubbleXp = await D('D.model().skills.bubble');
  ok('섬: W 겨누고 클릭 = 물방울 폭탄 (스킬 경험치 +)', bubbleXp.xp > 0 && !(await aimOf('#world-canvas')), JSON.stringify(bubbleXp));

  // ⑤ 전광판 (진짜 전광판 앞)
  await D('(function(){ var p = H.places.sign; H.teleport(p.x, p.z); return true; })()');
  await b.sleep(600);
  ok('전광판 앞 → "E 전광판 · 이번 달 토벌"', /전광판/.test(await text('[data-prompt]')));
  await shot('2-sign');
  await tap('KeyE');
  await b.sleep(400);
  const board = await text('[data-board]');
  ok('전광판 = 이번 달 토벌 판(앱 패널): 섬 전체 HP · 남은 날 · 딜 순위(나 14위)', /6,200,000/.test(board) && /남은 날/.test(board) && /14위/.test(board) && /1위/.test(board), board.slice(0, 100));
  await shot('2-board');
  await tap('KeyE');
  ok('E 로 닫힘 (닫는 E 가 스킬로 새지 않음)', await b.waitFor('!document.querySelector("[data-board]")', 1500) && !(await aimOf('#world-canvas')));

  // ⑥' 다른 기구 점검대(관람차) = 옛 판 대신 '미니게임은 준비 중' 카드(영균 12/6) — 여기서는 열지 않고 섬으로 (여는 것은 progression.e2e)
  const wseat = await b.eval('DL.World.hotspots().filter(function (h) { return h.id === "wheel-seat-code"; })[0]');
  await D(`(function(){ H.teleport(${wseat.x} + 3, ${wseat.z} - 3); return true; })()`);
  await b.sleep(500);
  await click(await scr(wseat.x, wseat.z), 'right');
  ok('관람차 점검대 우클릭 → 걸어가 → 카드: 관람차 · 햇빛 · 숲 · "미니게임은 준비 중이에요" · "끝까지 했다 치고 넘어가기" (옛 협동 · 아두이노 판은 안 열림)', await b.waitFor('!!document.querySelector(".d-ride[data-ride=wheel]") && /관람차/.test(document.querySelector(".d-ride").textContent) && /햇빛/.test(document.querySelector(".d-ride").textContent) && /미니게임은 준비 중이에요/.test(document.querySelector(".d-ride").textContent) && /끝까지 했다 치고 넘어가기/.test(document.querySelector("[data-ridego]").textContent)', 6000) && !(await b.eval('!!document.querySelector(".rp.is-in, .coop, #coop-root:not([hidden])")')) && (await D('D.step()')) === 2, await text('.d-ride'));
  await shot('2-ride-card');
  await clickEl('[data-rideleave]');
  ok('카드 "섬으로" → 그대로 섬(관람차 스킬은 안 열림)', await b.waitFor('!document.querySelector(".d-ride") && DL.appDebug.step() === 2', 2000) && (await D('D.model().skills["wheel-dash"].level')) === 0);

  // ⑥ 롤러코스터 점검대 의자를 우클릭 → 걸어가 앉으면 미니게임
  await D('(function(){ var c = H.places.coaster; H.teleport(c.x + 4, c.z - 4); return true; })()');
  await b.sleep(500);
  await shot('2-coaster-desk');
  const cs = await D('(function(){ var c = H.places.coaster; return H.screen(c.x, c.z); })()');
  await click(cs, 'right');
  ok('점검대 의자 우클릭 → 걸어가 → 미니게임 덮개 + 과제 목록', await b.waitFor('DL.appDebug.step() === 3 && document.querySelectorAll(".d-tasks li").length > 0 && !!document.querySelector("[data-skip]")', 6000));
  await b.sleep(1500);
  await shot('3-coaster');
  await clickEl('[data-skip]');
  ok('시연 넘기기 → 새 스킬 카드', await b.waitFor('!!document.querySelector(".d-unlock")', 3000), await text('.d-unlock h2'));
  await b.sleep(1400);
  await shot('3-unlock-t1');
  const lv5 = await b.waitFor('DL.appDebug.done() && DL.appDebug.model().skills.dash.level >= 5', 20000, 200);
  ok('스킬 경험치가 차서 물살 돌진 Lv5 (2단계 모양)', lv5 && /2단계/.test(await text('[data-utier]')), JSON.stringify(await D('D.model().skills.dash')));
  await shot('3-unlock-t2');

  // ⑧ 섬에서 Q 겨누기 → 클릭
  await clickEl('[data-ugo]');
  ok('섬으로 → Q 안내', await b.waitFor('DL.appDebug.step() === 4', 2000) && /Q/.test(await text('[data-hint]')));
  await b.sleep(900);
  const q0 = await D('H.me()');
  const qt = await scr(q0.x + 2, q0.z + 6);
  await mouse('mouseMoved', qt.x, qt.y);
  await tap('KeyQ');
  const aimQ = await aimOf('#world-canvas');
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
  ok('보스 포털 우클릭 → 걸어가 → 파티 찾기 → 셋이 자동으로 채워짐', await b.waitFor('DL.appDebug.step() === 5 && document.querySelectorAll(".d-ps.in").length === 3 && !document.querySelector("[data-enter]").disabled', 9000));
  await shot('5-party');
  await clickEl('[data-enter]');
  ok('입장 → 토벌 화면', await b.waitFor('DL.appDebug.step() === 6 && !!document.querySelector("[data-raid]") && !!document.querySelector(".rd-canvas")', 4000));
  await b.waitFor('(DL.appDebug.raid().stats().intro || 0) >= 1.2', 6000, 30);
  const intro = await b.eval('({ on: DL.appDebug.raid().inIntro(), cls: document.querySelector(".rd").classList.contains("intro"), label: document.querySelector(".rd-tn") && getComputedStyle(document.querySelector(".rd-tn")).opacity })');
  await shot('6-raid-intro');
  ok('토벌 입장 = 보스 등장 오프닝 (섬 이름표가 위로 새지 않음)', intro.on && intro.cls && !(await b.eval('[].some.call(document.querySelectorAll(".dlw-av"), function (e) { var r = e.getBoundingClientRect(); return r.width && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest(".dlw-av"); })')), JSON.stringify(intro));
  await tap('Space');
  ok('Space = 오프닝 건너뛰기 → 싸움', await b.waitFor('!DL.appDebug.raid().inIntro() && DL.appDebug.raid().state().phase === "fight"', 1500, 50));
  ok('토벌 카메라도 처음엔 풀림 · 구르기 키는 D (스킬 칸 · 조작 안내)', (await b.eval('DL.appDebug.raid().view().mode')) === 'free' && /D/.test(await text('[data-slot="dodge"] kbd, .rd-slot[data-slot="dodge"]')), await text('.rd-keys'));
  await tap('KeyY');
  await b.sleep(600);
  const raidOv = await b.eval(hudOverlap);
  ok('토벌 화면 판(보스 막대 · 시간 · 딜 순위 · 파티 · 내 체력 · 스킬 칸 · 조작 안내)과 시연 단계 막대가 겹치지 않는다', raidOv.length === 0, raidOv.join(', '));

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
  // ⑬ 같은 입력 재기(토벌 쪽): 보스는 멀리 멈춰 두고, 친구들도 세워 둔다
  const raidPlace = (x, z) => R(`(function(){ var s = G.state(); s.boss.idleT = 99; s.boss.move = null; s.boss.act = { kind: 'hold', until: 1e9 }; s.boss.x = 9; s.boss.z = 9; s.teles.forEach(function (t) { t.done = true; }); s.teles = []; s.queue = []; s.minions = []; var m = s.players[0]; m.x = ${x}; m.z = ${z}; m.moveTo = null; m.dodge = null; m.dash = null; m.dodgeCd = 0; m.lock = 0; m.hp = m.hpMax; m.down = false; Object.keys(m.cds).forEach(function (k) { m.cds[k] = 0; }); s.players.forEach(function (p) { if (!p.me) { p.bot = false; p.moveTo = null; p.x = 9; p.z = -9 + p.i * 1.5; } }); return true; })()`);
  const raidSame2 = await sameInput('raid', raidPlace, (x, z) => R(`G.ground(${x}, ${z})`), () => R('(function(){ var m = G.state().players[0]; return { x: m.x, z: m.z }; })()'), -6, -4);
  console.log('       토벌 같은 입력: ' + JSON.stringify(raidSame2));

  // 6 → 7. 토벌 넘기기 → 결과
  const hpBefore = await D('D.model().island.hpLeft'), cellsBefore = await D('D.model().cells'), mailBefore = await D('D.model().mail.length');
  await tap('KeyN');
  ok('N(다음) → 결과', await b.waitFor('DL.appDebug.step() === 7 && !!document.querySelector(".d-result")', 4000));
  await b.sleep(1800);
  await shot('7-result-mid');
  const resDone = await b.waitFor('DL.appDebug.done() && !!document.querySelector("[data-rgo]") && !document.querySelector("[data-rgo]").hidden', 15000, 200);
  const m7 = await D('D.model()');
  const rank7 = await D('D.rank()');
  ok('결과: 섬 전체 HP 가 파티 딜만큼 줄고 Lv8 · 순위 오름', resDone && m7.island.hpLeft < hpBefore && m7.level === 8 && rank7 < 14 && /Lv8/.test(await text('.d-lvup')), 'HP ' + hpBefore + ' → ' + m7.island.hpLeft + ' · Lv' + m7.level + ' · ' + rank7 + '위');
  await shot('7-result');
  // ⑪ 결과 → 앱 그릇: 셀 · 우편함 · 칭호 · 랭킹 · 대시보드 레벨
  const m7b = await D('({ cells: D.model().cells, mail: D.model().mail.map(function (m) { return m.id + ":" + m.claimed; }), titles: D.model().titles.slice() })');
  ok('결과 → 셀 +60 · 우편함에 보상 상자(안 받음) · 칭호북에 「첫 토벌」', m7b.cells === cellsBefore + 60 && m7b.mail.length === mailBefore + 1 && /^m-raid-1:false$/.test(m7b.mail[0]) && m7b.titles.indexOf('first-raid') >= 0 && /셀 \+60/.test(await text('.d-rewards')), JSON.stringify(m7b));
  await clickEl('[data-rgo]');
  ok('섬으로 → "한 달 뒤" 단추', await b.waitFor('!document.querySelector("[data-month]").hidden', 2000));
  ok('섬 HUD 보스 판 · 3D 전광판이 줄어든 HP · 오른 순위를 보여 준다', /9위|1\d위|[1-8]위/.test(await text('[data-brank]')) && (await text('[data-brank]')).indexOf('14위') < 0 && /남은 HP/.test((await b.eval('DL.World.signLines()'))[0]) && (await b.eval('DL.World.signLines()'))[0].indexOf('62%') < 0, (await text('[data-brank]')) + ' · ' + (await b.eval('DL.World.signLines()'))[0]);
  // 우편함: 메뉴 줄의 우편함 단추(안 읽은 수) → 받기 → 인벤토리
  ok('메뉴 줄 우편함 단추에 새 편지 표시', /^[1-9]/.test(await text('.lbar [data-mail] .badge')), await text('.lbar [data-mail] .badge'));
  await clickEl('.lbar [data-mail]');
  ok('우편함이 열리고 토벌 보상 상자 편지가 맨 위', await b.waitFor('!!document.querySelector("[data-mailid=m-raid-1] [data-claim]")', 2000), await text('.mail-list'));
  await shot('7-mail');
  await clickEl('[data-mailid=m-raid-1] [data-claim]');
  const inv7 = await b.eval('DL.state.player.inventory.filter(function (i) { return i.kind === "raid"; }).map(function (i) { return i.name + "×" + i.n; })');
  ok('받기 → 물건이 인벤토리로 (물방울 결정 ×12 · 코스터 나사 ×3)', inv7.join() === '물방울 결정×12,코스터 나사×3' && !(await b.eval('!!document.querySelector("[data-mailid=m-raid-1] [data-claim]")')), inv7.join());
  await tap('Escape'); await b.sleep(200);
  await b.eval('DL.UI.openPanel("R"); true'); await b.sleep(300);
  ok('랭킹(R 패널) = 이달 딜 순위 · 내 순위 = 결과의 순위', new RegExp(rank7 + '위').test(await text('[data-rank] .rk-head')) && /딜 순위/.test(await text('.panel-head')), await text('[data-rank] .rk-head'));
  await shot('7-rank');
  await tap('Escape'); await b.sleep(200);
  await b.eval('DL.UI.openPanel("T"); true'); await b.sleep(300);
  ok('칭호북(T) = 토벌 칭호 · 「첫 토벌」 받음', await b.eval('!!document.querySelector("[data-title=first-raid].got")'));
  await tap('Escape'); await b.sleep(200);
  await b.sleep(900);
  await shot('7-island');
  const rid0 = await b.eval('DL.World.scene().getRenderId()'); await b.sleep(400); const rid1 = await b.eval('DL.World.scene().getRenderId()');
  await b.sleep(1200);   // 카메라가 쿼터뷰로 돌아오길 기다린 뒤 화면 자리를 잰다
  // 곧게 걸어갈 수 있는(장애물 · 장소 없는) 4m 앞 자리를 골라 우클릭
  const back0 = await D('H.me()'), backG = await b.eval(`(function(){ var W = DL.World, p = W.playerPos(), hs = W.hotspots();
    for (var k = 0; k < 16; k++) { var a = k * Math.PI / 8, x = p.x + Math.sin(a) * 4, z = p.z + Math.cos(a) * 4, w = W.walkable(x, z);
      if (Math.hypot(w.x - x, w.z - z) < 1e-6 && W.findPath(p.x, p.z, x, z).length === 1 && hs.every(function (h) { return Math.hypot(h.x - x, h.z - z) > h.r + 1; })) return { x: x, z: z }; }
    return null; })()`);
  const backT = await scr(backG.x, backG.z);
  await click(backT, 'right'); await b.sleep(1100);
  const back1 = await D('H.me()');
  ok('토벌에서 돌아오면 섬이 다시 그려지고(장면이 돈다) 우클릭으로 걷는다', rid1 - rid0 >= 10 && Math.hypot(back1.x - back0.x, back1.z - back0.z) > 3, '장면 +' + (rid1 - rid0) + ' · ' + Math.hypot(back1.x - back0.x, back1.z - back0.z).toFixed(1) + 'm · 화면에서 우클릭한 자리 ' + Math.hypot(back1.x - backG.x, back1.z - backG.z).toFixed(2) + 'm 앞');

  // 8. 한 달 뒤
  await clickEl('[data-month]');
  ok('한 달 뒤 → 토벌 완료!', await b.waitFor('DL.appDebug.step() === 8 && DL.appDebug.model().island.done && /토벌 완료/.test(document.querySelector(".d-month-card").textContent)', 8000, 200));
  await b.sleep(600);
  await shot('8-done');
  const m8 = await D('({ mail: D.model().mail[0].id, titles: D.model().titles.slice(), rank: D.rank() })');
  ok('토벌 완료 → 우편함에 이달 딜 순위 보상 편지 · 순위 칸 칭호(4~10위 「물살 수호대」)', /^m-month-/.test(m8.mail) && (m8.rank > 10 || m8.titles.indexOf(m8.rank <= 3 ? 'rank-3' : 'rank-10') >= 0), JSON.stringify(m8));
  await b.waitFor('DL.appDebug.done()', 5000);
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
  ok('처음부터 → 앱 상태 처음으로 · 시작 화면 · 1단계', await b.waitFor('DL.appDebug.step() === 1 && DL.state.screen === "title" && !!document.querySelector(".title") && DL.state.player.level === 7 && DL.state.player.raid.runs === 0', 5000));
  let presses = 0;
  while (presses < 60 && !(await b.eval('document.querySelectorAll(".d-node").length === 5'))) { await tap('KeyN'); await b.sleep(250); presses++; }
  ok('N 만 눌러도 시작 화면 → 대시보드 → 마이룸 → 섬 → … → 8 한 바퀴 카드까지 간다', await b.eval('document.querySelectorAll(".d-node").length === 5'), 'N ' + presses + '번 · Lv' + (await D('D.model().level')));

  // ⑬ 같은 입력 재기(섬 쪽): 섬의 트인 풀밭을 찾아 토벌과 똑같이 누른다
  await D('D.go(4)');
  await b.waitFor('DL.appDebug.step() === 4 && !document.querySelector(".d-ov.on")', 4000);
  await b.sleep(800);
  const open = await b.eval(`(function(){ var W = DL.World, hs = W.hotspots();
    // 장애물 · 장소 · 분수 광장(작은 이상 현상 · 봇이 도는 곳)에서 떨어진 자리
    function clear(x, z) { var w = W.walkable(x, z); return Math.hypot(w.x - x, w.z - z) < 1e-6 && Math.hypot(x, z + 6) > 26 && hs.every(function (h) { return Math.hypot(h.x - x, h.z - z) > h.r + 3; }); }
    for (var gz = -42; gz <= 42; gz += 7) for (var gx = -42; gx <= 42; gx += 7) {
      var ok = true; for (var x = gx - 15; x <= gx + 15 && ok; x += 0.5) for (var dz = -3; dz <= 3 && ok; dz += 1.5) if (!clear(x, gz + dz)) ok = false;
      if (ok && W.findPath(gx - 14, gz, gx + 14, gz).length === 1) return { x: gx, z: gz };
    }
    return null; })()`);
  ok('섬에 트인 풀밭(30m 줄)이 있다 — 아래 재기용', !!open, JSON.stringify(open));
  const islPlace = (x, z) => D(`(function(){ H.teleport(${x}, ${z}, Math.PI / 2); return true; })()`);
  const islSame = await sameInput('island', islPlace, (x, z) => scr(x, z), () => D('H.me()'), open.x - 13, open.z);
  console.log('       섬 같은 입력: ' + JSON.stringify(islSame));
  const near = (a, c, tol) => Math.abs(a - c) <= tol;
  ok('같은 입력 = 같은 움직임 ①: Q 를 2m 앞에 = 섬 · 토벌 모두 2m 를 같은 시간에', near(islSame.q.dist, 2, 0.15) && near(raidSame2.q.dist, 2, 0.15) && near(islSame.q.dur, raidSame2.q.dur, 50), '섬 ' + JSON.stringify(islSame.q) + ' · 토벌 ' + JSON.stringify(raidSame2.q));
  ok('같은 입력 = 같은 움직임 ②: D 구르기 = 섬 · 토벌 모두 4.2m 를 같은 시간에, 쿨타임 안에 또 누르면 안 구름', near(islSame.roll.dist, 4.2, 0.15) && near(raidSame2.roll.dist, 4.2, 0.15) && near(islSame.roll.dur, raidSame2.roll.dur, 50) && islSame.roll2 < 0.01 && raidSame2.roll2 < 0.01, '섬 ' + JSON.stringify(islSame.roll) + ' · 토벌 ' + JSON.stringify(raidSame2.roll));
  const LOCKW = 180;   // skills.js bubble.lock = 0.18초
  ok('같은 입력 = 같은 움직임 ④: 걷기 빠르기 = 섬 · 토벌 모두 skills.js MOVE.speed(6.2m/s)', near(islSame.speed, 6.2, 0.35) && near(raidSame2.speed, 6.2, 0.35) && near(islSame.speed, raidSame2.speed, 0.3), '섬 ' + islSame.speed + ' · 토벌 ' + raidSame2.speed);
  ok('같은 입력 = 같은 움직임 ⑤: W 쓰자마자 Q = 섬 · 토벌 모두 W 의 굳는 시간(0.18초) 뒤에 돌진이 나간다', islSame.wqKeys < 120 && raidSame2.wqKeys < 120 && islSame.wq >= LOCKW - 30 && raidSame2.wq >= LOCKW - 30 && near(islSame.wq, raidSame2.wq, 50), '섬 ' + islSame.wq + 'ms(키 ' + islSame.wqKeys + ') · 토벌 ' + raidSame2.wq + 'ms(키 ' + raidSame2.wqKeys + ')');
  ok('같은 입력 = 같은 움직임 ③: 걷다가 W 쓰기 = 섬 · 토벌 모두 그 자리에 선다', islSame.walked > 0.5 && raidSame2.walked > 0.5 && islSame.castStop < 0.01 && raidSame2.castStop < 0.01 && islSame.cast && raidSame2.cast, '섬 ' + JSON.stringify(islSame) + ' · 토벌 ' + JSON.stringify(raidSame2));

  // 섬 겨누기 표시 = 실제 움직임: +x 를 보고 서서 발밑 뒤(0.1m)를 겨누면 표시도 돌진도 앞으로 1m (토벌 시험과 같은 것)
  await D('D.resetCooldowns()'); await islPlace(open.x - 13, open.z); await b.sleep(1300);
  const ib = await D('H.me()');
  await tap('KeyQ');
  const ibs = await scr(ib.x - 0.1, ib.z); await mouse('mouseMoved', ibs.x, ibs.y); await b.sleep(120);
  const iap = await D('H.controls.aimPoint()');
  await tap('KeyQ'); await b.sleep(600);
  const ib1 = await D('H.me()');
  ok('섬: 겨누기 표시 = 실제 움직임 — 발밑 뒤를 겨누면 표시 · 돌진 모두 바라보는 쪽으로 1m', iap && Math.abs(iap.x - (ib.x + 1)) < 0.03 && Math.abs(iap.z - ib.z) < 0.03 && Math.abs(iap.d - 1) < 1e-6 && Math.abs(ib1.x - (ib.x + 1)) < 0.05 && Math.abs(ib1.z - ib.z) < 0.05, JSON.stringify({ aim: iap && [+(iap.x - ib.x).toFixed(2), +(iap.z - ib.z).toFixed(2), iap.d], moved: [+(ib1.x - ib.x).toFixed(2), +(ib1.z - ib.z).toFixed(2)] }));

  // ⑭ 새 명령 규칙: 이상 현상을 우클릭(공격) → D(구르기) = 공격 대상 · 쫓기가 끊긴다 (다시 쫓아가지 않음)
  const mobT = await D(`(function(){ var m = H.mobs().filter(function (x) { return !x.dead; })[0]; H.teleport(m.x - 9, m.z - 2, 0); return m; })()`);
  await b.sleep(300);
  // 이상 현상은 떠다니며 흔들린다 — 누르는 순간 비켜 갔으면 다시 겨눠 누른다(최대 3번, 시험 준비)
  let tgtA = false;
  for (let k = 0; k < 3 && !tgtA; k++) {
    const mobS = await D(`(function(){ var me = H.me(), m = H.mobs().filter(function (x) { return !x.dead; }).sort(function (a, c) { return Math.hypot(a.x-me.x,a.z-me.z) - Math.hypot(c.x-me.x,c.z-me.z); })[0]; return H.screen(m.x, m.z, 1); })()`);
    await click(mobS, 'right'); await b.sleep(150);
    tgtA = await D('!!H.controls.target()');
  }
  const awayS = await D('(function(){ var me = H.me(); return H.screen(me.x - 4, me.z - 3); })()');
  await mouse('mouseMoved', awayS.x, awayS.y); await tap('KeyD'); await b.sleep(400);
  const dz0 = await D('H.me()'); await b.sleep(800); const dz1 = await D('H.me()');
  ok('섬: 공격 중 D(구르기) = 새 명령 — 공격 대상이 풀리고 다시 쫓지 않는다', tgtA && !(await D('H.controls.target()')) && (await orderOf('#world-canvas')) === 'dodge' && Math.hypot(dz1.x - dz0.x, dz1.z - dz0.z) < 0.01, JSON.stringify({ tgtA, after: Math.hypot(dz1.x - dz0.x, dz1.z - dz0.z).toFixed(3) }));

  // ⑭ 섬 길찾기: 곧은 길 한가운데에 장애물을 더하면 길이 그 장애물을 지나지 않는다 (그래프 잇기도 고친다)
  const navT = await b.eval(`(function(){ var W = DL.World, o = ${JSON.stringify(open)}, A = [o.x - 14, o.z], Bp = [o.x + 14, o.z];
    var before = W.findPath(A[0], A[1], Bp[0], Bp[1]).length;
    W.addObstacle({ x: o.x, z: o.z, r: 2 });
    var path = W.findPath(A[0], A[1], Bp[0], Bp[1]), pts = [A].concat(path), near = 1e9;
    for (var i = 1; i < pts.length; i++) { var ax = pts[i-1][0], az = pts[i-1][1], vx = pts[i][0] - ax, vz = pts[i][1] - az, L = vx*vx + vz*vz || 1, t = Math.max(0, Math.min(1, ((o.x - ax) * vx + (o.z - az) * vz) / L)); near = Math.min(near, Math.hypot(ax + vx * t - o.x, az + vz * t - o.z)); }
    return { before: before, n: path.length, near: +near.toFixed(2) }; })()`);
  ok('섬 길찾기: 새 장애물(반지름 2)을 더하면 길이 돌아간다 (장애물 가운데에서 2m 넘게)', navT.before === 1 && navT.n > 1 && navT.near > 2, JSON.stringify(navT));
  // ⑭ 구르기가 장애물을 뚫지 않는다: 2m 앞 나무(반지름 0.6)를 향해 4.2m 구르기 → 나무 앞에서 멈춤
  await b.eval(`(function(){ var o = ${JSON.stringify(open)}; DL.World.addObstacle({ x: o.x - 9, z: o.z, r: 0.6 }); return true; })()`);
  await islPlace(open.x - 11, open.z); await b.sleep(1300);
  const tre = await D('H.me()'), treS = await scr(open.x - 7, open.z);
  await mouse('mouseMoved', treS.x, treS.y); await recStart(ISL, 60); await tap('KeyD'); await b.sleep(700);
  const treM = motion((await b.eval('window.__tr'))), tre1 = await D('H.me()');
  ok('섬: 나무를 향해 구르면 나무 앞에서 멈춘다 (뚫고 지나가지 않음 · 4.2m 를 넘지 않음)', tre1.x < open.x - 9 - 0.6 - 0.4 && treM.dist <= 4.2 + 1e-3 && tre1.x > tre.x + 0.3, JSON.stringify({ from: +tre.x.toFixed(2), to: +tre1.x.toFixed(2), tree: open.x - 9, moved: treM.dist }));
  // ⑮ demo.html = 발표 모드 앱으로 넘김 (주소 뒤 값은 그대로)
  const errs = b.errors.slice();
  await b.goto(pathToFileURL(join(HERE, '..', '..', 'demo.html')).href + '?gfx=off');
  ok('demo.html → index.html?…present=1 (gfx 값도 그대로)', await b.waitFor('/index\\.html\\?gfx=off&present=1/.test(location.href) && !!window.DL && !!DL.appDebug && DL.appDebug.step() === 1', 15000), await b.eval('location.href'));
  ok('콘솔 오류 0', errs.length === 0 && b.errors.length === 0, errs.concat(b.errors).slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n앱 토벌 흐름 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
