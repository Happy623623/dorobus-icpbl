// node 프로토타입/tests/e2e/progression.e2e.mjs [사진폴더] — 영균 12/6 진행 · 화면 고침 (크롬, 진짜 앱 index.html?present=1)
// ① 처음 아이도 Q W E R 물 스킬을 섬에서 바로 쓴다(기본 스킬) ② 다음에 갈 곳 = 롤러코스터 점검대: 섬 3D 핀 · 작은 지도 큰 핀 · HUD '다음: … · 거리' · 화면 밖 화살표
// ③ 롤러코스터 '다 했다 치고 넘어가기'(P) = 끝까지 한 것과 같음(과제 넷 · 물 넷 Lv5) → 다음 = 보스 포털
// ④ 관람차 점검대 카드 '끝까지 했다 치고' → 햇빛 · 숲 넷이 열림 · 도감 수집 8/24 · 햇살 돌진을 Q 에 끌어 넣기 → 섬 · 토벌에서 Q = 햇살 돌진(관람차 색)
// ⑤ 처음부터 = 다시 잠김 ⑥ 좁은 창에서 HUD 가 겹치지 않음 ⑦ 콘솔 오류 0
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';
import { writeFileSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'index.html')).href + '?present=1';
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9371 });
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'prog-' + name + '.png')); };
const clipShot = async (name, sel, pad = 8) => {
  if (!SHOTS) return;
  const r = await b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  if (!r) return;
  const c = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: r.h + pad * 2, scale: 2 } });
  writeFileSync(join(SHOTS, 'prog-' + name + '.png'), Buffer.from(c.data, 'base64'));
};
const KEYS = { KeyK: [75, 'k'], Escape: [27, 'Escape'], KeyY: [89, 'y'], KeyQ: [81, 'q'], KeyW: [87, 'w'], KeyE: [69, 'e'], KeyR: [82, 'r'], KeyP: [80, 'p'] };
const tap = async (code) => { const [vk, key] = KEYS[code]; await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk }); await b.sleep(40); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk }); await b.sleep(150); };
const mouse = (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button = 'left') => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };
const center = (sel) => b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const clickSel = async (sel) => { const p = await center(sel); if (p) await click(p); await b.sleep(150); return !!p; };
const drag = async (fromSel, toSel) => {
  const a = await center(fromSel), z = await center(toSel); if (!a || !z) return false;
  await mouse('mouseMoved', a.x, a.y); await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 8; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x + (z.x - a.x) * i / 8, y: a.y + (z.y - a.y) * i / 8, button: 'left', buttons: 1 }); await b.sleep(25); }
  await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: z.x, y: z.y, button: 'left', buttons: 0, clickCount: 1 }); await b.sleep(200);
  return true;
};
const D = (expr) => b.eval('(function(){ var D = DL.appDebug, H = D.hub, W = DL.World; return ' + expr + '; })()');
const RD = (e) => D('(function(){ var G = D.raid(); return ' + e + '; })()');
const text = (sel) => b.eval('(document.querySelector(' + JSON.stringify(sel) + ') || {}).textContent || ""');
const scr = (x, z, h = 0) => D(`H.screen(${x}, ${z}, ${h})`);
const shown = (sel) => b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.hidden) return false; var r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none'; })()`);
const size = async (w, h) => { await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await b.sleep(800); };
const overlap = (sels) => b.eval(`(function(){ var R = ${JSON.stringify(sels)}.map(function (s) { var e = [].filter.call(document.querySelectorAll(s), function (x) { var r = x.getBoundingClientRect(); return r.width && !x.hidden && getComputedStyle(x).opacity !== '0'; })[0]; return e ? { s: s, r: e.getBoundingClientRect() } : null; }).filter(Boolean), out = [];
  for (var i = 0; i < R.length; i++) for (var j = i + 1; j < R.length; j++) { var a = R[i].r, c = R[j].r; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push(R[i].s + '×' + R[j].s); }
  R.forEach(function (x) { if (x.r.left < -1 || x.r.right > innerWidth + 1 || x.r.top < -1 || x.r.bottom > innerHeight + 1) out.push(x.s + ' 밖'); });
  return { out: out, seen: R.map(function (x) { return x.s; }) }; })()`);
// 쓴 스킬 그림을 센다(섬 · 토벌 모두 DL.SkillFX.cast 를 부른다) — id · 색
const castSpy = () => b.eval('(function(){ window.__casts = []; if (!DL.SkillFX.__spy) { var o = DL.SkillFX.cast; DL.SkillFX.cast = function (sc, op) { if (window.__casts) window.__casts.push({ id: op && op.id, color: op && op.color }); return o.apply(this, arguments); }; DL.SkillFX.__spy = true; } return true; })()');
// 섬에서 내 앞 d m 를 겨누고 그 키를 누른 뒤 클릭
async function castAt(code, dx, dz) {
  await D('D.resetCooldowns()');
  const me = await D('H.me()'), t = await scr(me.x + dx, me.z + dz);
  await mouse('mouseMoved', t.x, t.y); await b.sleep(60); await tap(code);
  await click(t, 'left'); await b.sleep(900);
}
const near = (a, c, r = 0.5) => !!a && !!c && Math.hypot(a.x - c.x, a.z - c.z) < r;

try {
  await b.goto(PAGE);
  ok('앱이 뜬다', await b.waitFor('!!window.DL && !!DL.appDebug && DL.UI && DL.UI.worldReady && DL.Main.worldOK()', 45000, 200));
  await b.eval('DL.MobaControls.noLock = true');
  await D('D.go(2)');
  ok('섬 2단계(처음 아이)', await b.waitFor('DL.appDebug.step() === 2 && DL.state.screen === "island" && !document.querySelector(".d-ov.on") && DL.appDebug.hub.ready()', 20000));
  await b.sleep(1200);

  // ① 기본 스킬: 처음부터 물 넷 Lv1 · 다른 계열 0 · 스킬 칸에 자물쇠 없음
  const lv0 = await D('(function(){ var s = D.model().skills; return { water: ["dash","bubble","whirl","tide"].map(function (k) { return s[k].level; }), wheel: s["wheel-dash"].level, n: Object.keys(s).length }; })()');
  ok('처음 아이: 물 스킬 넷 Lv1 · 관람차 계열 0 · 스킬 칸 24(산성비 비 넷 포함, 기획/32)', lv0.water.every((v) => v >= 1) && lv0.wheel === 0 && lv0.n === 24, JSON.stringify(lv0));
  ok('섬 스킬 칸 Q W E R 에 잠긴 칸이 없다', await b.eval('document.querySelectorAll(".d-skills .d-slot[data-key]").length === 4 && !document.querySelector(".d-skills .d-slot.lock")'));
  await castSpy();
  await D('(function(){ var p = H.places.sign; H.teleport(p.x + 2, p.z - 6); return true; })()'); await b.sleep(900);
  const xp0 = await D('(function(){ var s = D.model().skills; return { dash: s.dash.xp, whirl: s.whirl.xp, tide: s.tide.xp }; })()');
  const m0 = await D('H.me()');
  await castAt('KeyQ', 2.5, 2.5);
  const m1 = await D('H.me()');
  await castAt('KeyE', 3, 4);
  await castAt('KeyR', 3, 4);
  const xp1 = await D('(function(){ var s = D.model().skills; return { dash: s.dash.xp, whirl: s.whirl.xp, tide: s.tide.xp }; })()');
  const ids = (await b.eval('window.__casts')).map((c) => c.id);
  ok('처음 아이가 섬에서 바로 Q(물살 돌진) · E(소용돌이) · R(해일)을 쓴다', xp1.dash > xp0.dash && xp1.whirl > xp0.whirl && xp1.tide > xp0.tide && Math.hypot(m1.x - m0.x, m1.z - m0.z) > 2 && ['dash', 'whirl', 'tide'].every((k) => ids.includes(k)), JSON.stringify({ xp0, xp1, ids }));

  // ② 다음에 갈 곳 = 롤러코스터 점검대 (세 곳)
  await tap('KeyY'); await b.sleep(600);
  const g1 = await D('({ goal: D.goal(), target: H.target(), coaster: H.places.coaster, mm: D.minimap().drawn() })');
  ok('다음 = 롤러코스터 점검대 (섬 3D 핀 자리 = 점검대)', g1.goal && g1.goal.id === 'coaster' && near(g1.target, g1.coaster), JSON.stringify(g1.goal));
  const goalTxt = await text('[data-goal]');
  ok('HUD: "다음 · 롤러코스터 점검대 · 거리 m"', (await shown('[data-goal]')) && /다음/.test(goalTxt) && /롤러코스터 점검대/.test(goalTxt) && /\d+m/.test(goalTxt), goalTxt);
  ok('작은 지도: 큰 핀이 그려진다(지도 안이든 가장자리든)', !!g1.mm.goal, JSON.stringify(g1.mm.goal));
  // 점검대 가까이: 3D 핀 이름표가 화면 안에 보이고, 화살표는 없다
  await D('(function(){ var c = H.places.coaster; H.teleport(c.x + 6, c.z - 8); return true; })()'); await b.sleep(1500);
  ok('점검대 가까이: 섬 3D 핀 · 이름표가 보인다 · 가장자리 화살표는 숨음', (await shown('[data-goal-tag]')) && /롤러코스터 점검대/.test(await text('[data-goal-tag]')) && !(await shown('[data-goalarrow]')) && (await b.eval('DL.World.scene().getTransformNodeByName("goal-beacon").isEnabled()')));
  await shot('island-goal');
  await clipShot('minimap', '.d-hud .mm');
  const mmNear = await D('D.minimap().drawn()');
  ok('작은 지도: 가까우면 핀이 지도 안에', mmNear.goal && !mmNear.goal.out, JSON.stringify(mmNear.goal));
  // 멀리(마이룸 포털 받침 쪽): 화면 밖 → 가장자리 화살표
  await D('(function(){ var p = H.places.portal; H.teleport(p.x + 3, p.z + 3); return true; })()'); await b.sleep(1500);
  const arr = await b.eval('(function(){ var e = document.querySelector("[data-goalarrow]"); if (!e || e.hidden) return null; var r = e.getBoundingClientRect(); return { x: r.left, y: r.top, t: e.textContent }; })()');
  ok('점검대가 화면 밖이면 가장자리 화살표(롤러코스터 점검대 · 거리)', !!arr && /롤러코스터/.test(arr.t) && /\d+m/.test(arr.t) && arr.x >= 0 && arr.x <= 1280 && arr.y >= 0 && arr.y <= 720, JSON.stringify(arr));
  await shot('island-arrow');

  // ③ 롤러코스터: 다 했다 치고 넘어가기
  await D('D.go(3)');
  ok('롤러코스터 점검대 → 미니게임 + "다 했다 치고 넘어가기 P" 단추(누구나)', await b.waitFor('DL.appDebug.step() === 3 && !!document.querySelector("[data-skip]") && /다 했다 치고 넘어가기/.test(document.querySelector("[data-skip]").textContent)', 8000));
  await b.sleep(1500);
  await shot('coaster-skip');
  await tap('KeyP');
  ok('P = 다 했다 치고 → 성장 카드', await b.waitFor('!!document.querySelector(".d-unlock")', 4000));
  ok('끝까지 한 것과 같음: 과제 넷 ✓ · 물 넷 모두 Lv5(2단계 모양)', await b.waitFor('DL.appDebug.done() && Object.keys(DL.appDebug.model().tasks).length === 4 && ["dash","bubble","whirl","tide"].every(function (k) { return DL.appDebug.model().skills[k].level >= 5; })', 20000, 200) && /2단계/.test(await text('[data-utier]')), JSON.stringify(await D('(function(){ var s = D.model().skills; return [s.dash.level, s.bubble.level, s.whirl.level, s.tide.level, Object.keys(D.model().tasks)]; })()')));
  await clickSel('[data-ugo]');
  ok('섬으로 → 4단계 · 다음 = 보스 포털(섬 핀도 포털로)', await b.waitFor('DL.appDebug.step() === 4 && !document.querySelector(".d-ov.on") && !!DL.appDebug.goal() && DL.appDebug.goal().id === "gate"', 4000) && near(await D('H.target()'), await D('H.places.gate')) && /보스 포털/.test(await text('[data-goal]')), await text('[data-goal]'));
  await D('(function(){ var g = H.places.gate; H.teleport(g.x - 8, g.z - 9); return true; })()'); await b.sleep(1500);
  await shot('island-goal-gate');

  // ④ 관람차 점검대: 끝까지 했다 치고 → 햇빛 · 숲 넷
  const wseat = await b.eval('DL.World.hotspots().filter(function (h) { return h.id === "wheel-seat-code"; })[0]');
  await D(`(function(){ H.teleport(${wseat.x} + 3, ${wseat.z} - 3); return true; })()`); await b.sleep(700);
  await click(await scr(wseat.x, wseat.z), 'right');
  ok('관람차 점검대 우클릭 → 카드(관람차 · 햇빛 · 숲 · 준비 중 · 끝까지 했다 치고)', await b.waitFor('!!document.querySelector(".d-ride[data-ride=wheel]")', 6000) && /미니게임은 준비 중이에요/.test(await text('.d-ride')) && (await b.eval('document.querySelectorAll(".d-ride-skills li").length')) === 4, await text('.d-ride'));
  await b.sleep(400);
  await shot('ride-card');
  await clickSel('[data-ridego]');
  ok('끝까지 했다 치고 → 새 스킬 카드 「햇살 돌진」', await b.waitFor('!!document.querySelector(".d-unlock") && /햇살 돌진/.test(document.querySelector(".d-unlock").textContent)', 4000), await text('.d-unlock h2'));
  ok('관람차 넷 모두 열림(+ 미니게임 한 판 경험치) · 같이 열린 셋이 카드에', await b.waitFor('DL.appDebug.done() && DL.Skills.famOpen(DL.appDebug.model().skills, "wheel")', 20000, 200) && /씨앗 폭탄/.test(await text('[data-umore]')) && /숲의 물결/.test(await text('[data-umore]')), JSON.stringify(await D('DL.Skills.family("wheel").skills.map(function (k) { return k + ":" + D.model().skills[k].level; })')));
  await shot('ride-reveal');
  await clickSel('[data-ugo]');
  ok('섬으로 돌아옴 (4단계 그대로)', await b.waitFor('DL.appDebug.step() === 4 && !document.querySelector(".d-ov.on")', 4000));
  await b.sleep(500);
  const mmRide = await D('D.minimap().drawn()');
  ok('작은 지도 그림이 돈다 (점 · 글자)', mmRide.points > 10 && mmRide.labels > 2, JSON.stringify({ p: mmRide.points, l: mmRide.labels }));

  // 도감: 수집 8 / 24 · 햇살 돌진 → Q
  await tap('KeyK'); await b.sleep(400);
  const cnt = (await text('[data-sbcount]')).replace(/\s+/g, ' ').trim();
  ok('도감: 수집 8 / 24 · 관람차 줄 카드 넷(햇살 돌진 · 씨앗 폭탄 · 꽃잎 회오리 · 숲의 물결)', cnt === '수집 8 / 24' && (await b.eval('[].map.call(document.querySelectorAll("[data-sbfam=wheel] [data-sbcard][data-drag]"), function (c) { return c.getAttribute("data-sbcard"); }).join()')) === 'wheel-dash,wheel-bubble,wheel-whirl,wheel-tide', cnt);
  await shot('book-wheel');
  await drag('[data-sbcard=wheel-dash]', '[data-sbslot=KeyQ]');
  const L = await D('D.loadout()');
  ok('햇살 돌진을 Q 칸에 끌어 넣음 (섬 스킬 칸도 따라)', L.KeyQ === 'wheel-dash' && (await b.eval('document.querySelector(".d-skills [data-key=KeyQ]").getAttribute("data-slot")')) === 'wheel-dash', JSON.stringify(L));
  await tap('KeyK'); await b.sleep(200);

  // 섬에서 Q = 햇살 돌진 (관람차 색)
  await castSpy();
  await D('(function(){ var p = H.places.sign; H.teleport(p.x + 2, p.z - 6); return true; })()'); await b.sleep(900);
  const w0 = await D('D.model().skills["wheel-dash"].xp'), wm0 = await D('H.me()');
  await D('D.resetCooldowns()');
  const tq = await scr(wm0.x + 3, wm0.z + 3);
  await mouse('mouseMoved', tq.x, tq.y); await b.sleep(60); await tap('KeyQ');
  await click(tq, 'left'); await b.sleep(260);
  await shot('wheel-cast-island');
  await b.sleep(700);
  const wc = await b.eval('window.__casts.filter(function (c) { return c.id === "wheel-dash"; })[0] || null');
  const wm1 = await D('H.me()');
  ok('섬: Q = 햇살 돌진 — 관람차 색(#f2b53a) 그림 · 돌진으로 이동 · 스킬 경험치 +', !!wc && wc.color === '#f2b53a' && Math.hypot(wm1.x - wm0.x, wm1.z - wm0.z) > 2 && (await D('D.model().skills["wheel-dash"].xp')) > w0, JSON.stringify(wc));

  // 토벌에서도 Q = 햇살 돌진
  await D('D.go(6)');
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro()', 9000, 50);
  await RD('G.skipIntro()');
  ok('토벌: 단축키 칸 Q = 햇살 돌진 · 들고 온 스킬 = 끼운 넷', await b.waitFor('DL.appDebug.raid().state().phase === "fight"', 4000, 50) && (await RD('G.loadout().KeyQ')) === 'wheel-dash' && (await RD('G.state().players[0].skills["wheel-dash"] > 0 && G.state().players[0].skills.dash === 0')));
  await RD('(function(){ var s = G.state(); s.boss.idleT = 99; s.boss.move = null; s.boss.act = { kind: "hold", until: 1e9 }; s.boss.x = 0; s.boss.z = 0; s.teles = []; s.queue = []; var m = s.players[0]; m.x = 0; m.z = -7; m.moveTo = null; m.lock = 0; Object.keys(m.cds).forEach(function (k) { m.cds[k] = 0; }); s.players.forEach(function (p) { if (!p.me) { p.bot = false; p.moveTo = null; } }); return true; })()');
  await castSpy(); await b.sleep(600);
  const bp = await RD('G.ground(0, 0)');
  await mouse('mouseMoved', bp.x, bp.y); await b.sleep(60); await tap('KeyQ'); await click(bp, 'left'); await b.sleep(220);
  await shot('wheel-cast-raid');
  await b.sleep(500);
  const ru = await RD('G.state().players[0].skillUse'), rc = await b.eval('window.__casts.filter(function (c) { return c.id === "wheel-dash"; })[0] || null');
  ok('토벌: Q = 햇살 돌진 — 규칙 · 기록은 제 id · 그림은 관람차 색', ru['wheel-dash'] === 1 && !!rc && rc.color === '#f2b53a', JSON.stringify({ ru, rc }));
  ok('토벌 스킬 칸 Q = 햇살 돌진 그림 · 이름', /햇살 돌진/.test(await text('.rd-skills [data-slot="wheel-dash"]')));
  await RD('G.skip()');
  await b.waitFor('DL.appDebug.step() === 7', 20000, 100);   // 이기면 결과 전에 보스 상자(기획/32 — 누르지 않으면 3.5초 뒤 저절로 열림)

  // ⑤ 처음부터 → 다시 잠김 (상태 한 곳)
  await b.eval('DL.RaidFlow.reset()');
  ok('처음부터 → 관람차 계열 다시 잠김 · 물 넷 Lv1 · 과제 0 · 단축키 처음 칸', await b.waitFor('DL.state.screen === "title"', 5000) && (await b.eval('(function(){ var s = DL.state.player.skills; return s["wheel-dash"].level === 0 && s.dash.level === 1 && Object.keys(DL.state.player.raidTasks).length === 0 && DL.state.player.loadout.KeyQ === "dash"; })()')));

  // ⑥ 좁은 창: 다음 줄 · 나 · 보스 판이 겹치지 않음
  await D('D.go(2)');
  await b.waitFor('DL.appDebug.step() === 2 && DL.state.screen === "island" && !document.querySelector(".d-ov.on")', 15000);
  await b.sleep(900);
  const wide = await overlap(['.d-hud .d-goal', '.d-me', '.d-boss', '.d-steps', '.d-hint']);
  ok('1280×720: 다음 줄이 나 · 보스 · 단계 막대 · 안내와 겹치지 않는다', wide.out.length === 0 && wide.seen.includes('.d-hud .d-goal'), wide.out.join(', ') || wide.seen.join(' '));
  await size(760, 640);
  const narrow = await overlap(['.d-hud .d-goal', '.d-me', '.d-boss', '.d-hint']);
  ok('좁은 창(760): 다음 줄이 나 · 보스 · 안내와 겹치지 않는다 · 화면 안', narrow.out.length === 0 && narrow.seen.includes('.d-hud .d-goal'), narrow.out.join(', ') || narrow.seen.join(' '));
  await shot('narrow');
  await size(1280, 720);

  const errs = b.errors.filter((e) => !/favicon|net::ERR_FILE_NOT_FOUND|Failed to load resource/.test(e));
  ok('콘솔 오류 0', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) {
  fail++; console.log('  FAIL 예외 — ' + (e && e.stack || e));
} finally {
  b.close();
}
console.log(`\n진행 · 화면 고침(영균 12/6) 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
