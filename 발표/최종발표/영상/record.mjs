// record.mjs — 최종 발표 시연 영상 촬영 (헤드리스 크롬 + CDP 화면 받기)
//   node 발표/최종발표/영상/record.mjs [프레임폴더]
// 앱(프로토타입/index.html?present=1)을 고치지 않는다. 장면은 DL.appDebug · 게임 판 디버그 API · 진짜 마우스 · 키 입력으로 몰아간다.
// 장면마다 seg(label) ~ end() 사이만 프레임을 남긴다(로딩 · 기다림은 잘림). 결과 = 프레임 폴더 + timeline.json(장면 이름 · 프레임 · 길이).
// 그다음 make-video.mjs 가 30fps mp4 · 자막(.srt · 구운 판)을 만든다.
// 화면에 보이는 마우스 화살표 · 클릭 고리 · 누른 키 표시는 촬영용 덧판(#rec-*)이다 — 헤드리스 크롬은 진짜 커서를 그리지 않는다.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '..', '..', '..', '프로토타입', 'index.html');
const PAGE = pathToFileURL(APP).href + '?present=1';
const OUT = process.argv[2] || '/Users/dasuks/.claude/jobs/df619ec7/tmp/video/rec';
const FR = join(OUT, 'frames');
const SHOTS = process.env.SHOTS || '';     // 시험 촬영: 장면마다 사진 한 장
mkdirSync(FR, { recursive: true }); if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const W = 1280, H = 720, SCALE = 1.5;      // CSS 1280×720 · 화면 1920×1080
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ───────── 크롬 (tests/e2e/cdp.mjs 와 같은 방식 + 이벤트 구독) ───────── */
async function launch() {
  const dir = mkdtempSync(join(tmpdir(), 'dl-rec-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--window-size=' + W + ',' + H,
    '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const kill = () => { try { proc.kill('SIGKILL'); } catch (e) { /* */ } try { rmSync(dir, { recursive: true, force: true }); } catch (e) { /* */ } };
  process.on('exit', kill);
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) { try { port = +readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0] || 0; } catch (e) { /* */ } if (!port) await sleep(100); }
  if (!port) { kill(); throw new Error('크롬이 안 뜸'); }
  let list = null;
  for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); } catch (e) { await sleep(100); } }
  const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pending = new Map(), listeners = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.j(new Error(msg.error.message)) : p.r(msg.result); }
    else if (msg.method) listeners.forEach((fn) => fn(msg));
  };
  const send = (method, params = {}) => new Promise((r, j) => { const n = ++id; pending.set(n, { r, j }); ws.send(JSON.stringify({ id: n, method, params })); });
  const errors = [];
  listeners.push((m) => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: false });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });   // 창 없는 크롬에서도 입력 칸 focus 가 먹게(산성비 타자)
  const api = {
    errors, send, on: (fn) => listeners.push(fn),
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) + ' :: ' + expr.slice(0, 200));
      return r.result.value;
    },
    async waitFor(expr, ms = 8000, step = 50) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await api.eval(expr)) return true; await sleep(step); } console.log('  (기다림 시간 넘김) ' + expr.slice(0, 120)); return false; },
    async shot(path) { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path, Buffer.from(r.data, 'base64')); },
    close() { try { ws.close(); } catch (e) { /* */ } kill(); }
  };
  return api;
}

const b = await launch();

/* ───────── 녹화: 장면(seg)마다 프레임 · 도착 시각 ───────── */
const rec = { on: false, seg: null, segs: [], last: null, n: 0 };
function addFrame(buf, t) { const f = join(FR, String(++rec.n).padStart(6, '0') + '.jpg'); writeFileSync(f, buf); rec.seg.frames.push([f, t]); }
b.on((m) => {
  if (m.method !== 'Page.screencastFrame') return;
  const t = Date.now(), buf = Buffer.from(m.params.data, 'base64');
  b.send('Page.screencastFrameAck', { sessionId: m.params.sessionId }).catch(() => {});
  rec.last = buf;
  if (rec.on) addFrame(buf, t);
});
// speed = 이 장면을 몇 배 빠르게(걷기 · 메뉴 구간을 줄일 때)
async function seg(label, speed = 1) {
  if (rec.on) await end();
  await sleep(120);                                    // 덧판 · 순간이동 뒤 새 프레임이 먼저 들어오게
  rec.seg = { label, speed, frames: [], t0: Date.now() };
  if (rec.last) addFrame(rec.last, rec.seg.t0);         // 화면이 멈춰 있으면 새 프레임이 안 온다 → 지금 화면으로 시작
  rec.on = true;
  console.log('▶ ' + label);
}
async function end() {
  if (!rec.on) return;
  rec.on = false; rec.seg.t1 = Date.now(); rec.segs.push(rec.seg);
  const s = rec.seg; console.log('  ■ ' + s.label + ' ' + ((s.t1 - s.t0) / 1000 / s.speed).toFixed(2) + 's · ' + s.frames.length + '장');
  if (SHOTS) await b.shot(join(SHOTS, String(rec.segs.length).padStart(2, '0') + '-' + s.label + '.png'));
}
// 녹화 중 확인 사진(SHOTS 있을 때만)
const peek = async (name) => { if (SHOTS) await b.shot(join(SHOTS, String(rec.segs.length).padStart(2, '0') + 'x-' + name + '.png')); };

/* ───────── 입력: 진짜 CDP 입력 + 보이는 커서 덧판 ───────── */
const OVERLAY = `(function(){ if (window.__rec) return true; window.__rec = true;
  var st = document.createElement('style'); st.textContent = [
    '.d-steps{display:none!important}',            /* 발표자 단계 막대 */
    '.d-hint{display:none!important}',             /* 발표자용 긴 안내 글(자막이 대신 말한다) */
    '.d-skipall,[data-skip],[data-month],.rd-skipbtn,[data-introskip]{display:none!important}',   /* 발표자 넘기기 단추 */
    '#rec-cur{position:fixed;left:0;top:0;z-index:2147483646;pointer-events:none;width:30px;height:36px;transform:translate(-100px,-100px);transition:opacity .25s;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}',
    '#rec-cur.off{opacity:0}',
    '.rec-ring{position:fixed;z-index:2147483645;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:4px solid #5be37d;animation:recRing .55s ease-out forwards}',
    '.rec-ring.l{border-color:#ffd34d}',
    '@keyframes recRing{0%{transform:scale(.25);opacity:1}100%{transform:scale(1.25);opacity:0}}',
    '.rec-key{position:fixed;z-index:2147483646;pointer-events:none;min-width:46px;height:46px;padding:0 10px;border-radius:11px;background:#fff;color:#2a2440;font:800 26px/46px "Apple SD Gothic Neo",system-ui,sans-serif;text-align:center;box-shadow:0 4px 0 #b9b2cc,0 6px 14px rgba(0,0,0,.35);animation:recKey .9s ease-out forwards}',
    '@keyframes recKey{0%{transform:translateY(8px) scale(.7);opacity:0}15%{transform:translateY(0) scale(1.08);opacity:1}30%{transform:scale(1)}75%{opacity:1}100%{transform:translateY(-14px);opacity:0}}'
  ].join('\\n'); document.head.appendChild(st);
  var c = document.createElement('div'); c.id = 'rec-cur'; c.className = 'off';
  c.innerHTML = '<svg viewBox="0 0 30 36" width="30" height="36"><path d="M3 2 L3 29 L10 22.5 L14.6 33 L19.4 31 L14.9 20.8 L24.5 20.8 Z" fill="#fff" stroke="#1e1a2e" stroke-width="2.2" stroke-linejoin="round"/></svg>';
  document.documentElement.appendChild(c);
  window.__recCur = function (x, y) { c.style.transform = 'translate(' + (x - 3) + 'px,' + (y - 2) + 'px)'; c.classList.remove('off'); window.__recXY = [x, y]; };
  window.__recHide = function (v) { c.classList.toggle('off', !!v); };
  window.__recRing = function (x, y, l) { var r = document.createElement('div'); r.className = 'rec-ring' + (l ? ' l' : ''); r.style.left = x + 'px'; r.style.top = y + 'px'; document.documentElement.appendChild(r); setTimeout(function () { r.remove(); }, 600); };
  window.__recKey = function (k) { var p = window.__recXY || [innerWidth / 2, innerHeight / 2], e = document.createElement('div'); e.className = 'rec-key'; e.textContent = k; e.style.left = Math.min(innerWidth - 70, p[0] + 26) + 'px'; e.style.top = Math.max(10, p[1] - 58) + 'px'; document.documentElement.appendChild(e); setTimeout(function () { e.remove(); }, 950); };
  return true; })()`;
let cur = { x: W / 2, y: H / 2 };
const clampP = (p) => ({ x: Math.max(40, Math.min(W - 40, p.x)), y: Math.max(40, Math.min(H - 40, p.y)) });   // 가장자리 = 화면 밀기 — 커서를 안쪽에만
const mev = (type, x, y, button = 'none', buttons = 0) => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
async function moveTo(p, ms = 380, held = null) {
  p = clampP(p);
  const a = { ...cur }, n = Math.max(1, Math.round(ms / 16));
  for (let i = 1; i <= n; i++) {
    const k = i / n, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;   // 부드럽게
    const x = a.x + (p.x - a.x) * e, y = a.y + (p.y - a.y) * e;
    await mev('mouseMoved', x, y, held || 'none', held === 'left' ? 1 : held === 'right' ? 2 : 0);
    await b.eval(`window.__recCur(${x.toFixed(1)}, ${y.toFixed(1)})`);
    await sleep(Math.max(1, 16 - 4));
  }
  cur = p;
}
async function click(p, button = 'left', ms = 380) {
  await moveTo(p, ms); p = cur;
  await b.eval(`window.__recRing(${p.x}, ${p.y}, ${button === 'left'})`);
  await mev('mousePressed', p.x, p.y, button, button === 'right' ? 2 : 1); await sleep(45); await mev('mouseReleased', p.x, p.y, button, 0);
}
async function drag(a, z, ms = 700) {
  await moveTo(a, 350);
  await mev('mousePressed', cur.x, cur.y, 'left', 1); await sleep(80);
  await moveTo(z, ms, 'left');
  await sleep(60); await mev('mouseReleased', cur.x, cur.y, 'left', 0); await sleep(150);
}
const KEYS = { KeyQ: [81, 'q', 'Q'], KeyW: [87, 'w', 'W'], KeyE: [69, 'e', 'E'], KeyR: [82, 'r', 'R'], KeyK: [75, 'k', 'K'], KeyD: [68, 'd', 'D'], KeyY: [89, 'y', 'Y'], Escape: [27, 'Escape', 'Esc'], Space: [32, ' ', 'Space'], Enter: [13, 'Enter', ''] };
async function tap(code, show = true) {
  const [vk, key, label] = KEYS[code];
  if (show && label) await b.eval(`window.__recKey(${JSON.stringify(label)})`);
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk, ...(code === 'Enter' ? { text: '\r' } : {}) });
  await sleep(40);
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk });
  await sleep(60);
}
const center = (sel) => b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; var r = e.getBoundingClientRect(); if (!r.width) return null; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
async function clickSel(sel, button = 'left', ms = 420) { const p = await center(sel); if (!p) { console.log('  (없음) ' + sel); return false; } await click(p, button, ms); return true; }
const D = (e) => b.eval('(function(){ var D = DL.appDebug, H = D.hub, W = DL.World; return ' + e + '; })()');
const RD = (e) => D('(function(){ var G = D.raid(), s = G && G.state(); return ' + e + '; })()');
const scr = (x, z, h = 0) => D(`H.screen(${x}, ${z}, ${h})`);
const roomScr = (x, z) => b.eval(`(function(){ var B = BABYLON, sc = DL.World.roomScene(), cam = sc.activeCamera, eng = sc.getEngine(), w = eng.getRenderWidth(), h = eng.getRenderHeight();
  var p = B.Vector3.Project(new B.Vector3(${x}, 0, ${z}), B.Matrix.Identity(), sc.getTransformMatrix(), cam.viewport.toGlobal(w, h)), r = document.getElementById('world-canvas').getBoundingClientRect(), k = r.width / w;
  return { x: r.left + p.x * k, y: r.top + p.y * k }; })()`);
const gnd = (x, z) => RD(`G.ground(${x}, ${z})`);
// 토벌: 나를 지켜 둔다(영상이 쓰러짐으로 끊기지 않게) — 체력만 채움
const keepMeUp = () => RD('(function(){ var m = s.players[0]; m.hp = m.hpMax; if (m.down) { m.down = false; m.downT = 0; } return true; })()');
let guard = null;
// bossFloor = 보스 체력 바닥(비율) — 친구 봇이 때려도 퀴즈 · 변신이 엉뚱한 때 저절로 열리지 않게(기믹은 장면에서 force 로 연다)
let bossFloor = 0, keepMe = true;
function guardOn() {
  if (guard) return;
  guard = setInterval(() => {
    if (keepMe) keepMeUp().catch(() => {});
    if (bossFloor > 0) RD(`(function(){ var f = Math.round(s.boss.hpMax * ${bossFloor}); if (s.boss.hp < f) s.boss.hp = f; return true; })()`).catch(() => {});
  }, 120);
}
function guardOff() { clearInterval(guard); guard = null; }
// 보스 체력을 비율로(장면 사이에만)
const bossHpAt = (k) => RD(`(function(){ s.boss.hp = Math.max(s.boss.hp > s.boss.hpMax * ${k} ? s.boss.hpMax * ${k} : s.boss.hp, 1); return s.boss.hp / s.boss.hpMax; })()`);

/* ═════════ 장면들 ═════════ */
try {
  await b.send('Page.navigate', { url: PAGE }); await sleep(400);
  await b.waitFor('!!window.DL && !!DL.appDebug && DL.UI && DL.UI.worldReady && DL.Main.worldOK() && !!DL.Loot && !!DL.Cosmetics', 60000, 200);
  await b.eval('DL.MobaControls.noLock = true');
  await b.eval(OVERLAY);
  // 롤러코스터 점검대는 이미 했다 치고(다음 핀 = 보스 포털) — 영상은 산성비 오락기 길로 간다
  await D('(function(){ DL.Skills.coasterTasks.forEach(function (t) { D.model().tasks[t.id] = true; }); return true; })()');
  await b.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });

  /* 1. 대시보드 */
  await b.eval('[].filter.call(document.querySelectorAll(".title .btn"), function (x) { return /직접 해 보기/.test(x.textContent); })[0].click(); true');
  await b.waitFor('DL.state.screen === "dashboard" && !!document.querySelector(".raid-card")', 6000);
  await sleep(1200);
  cur = { x: 700, y: 330 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await seg('dashboard');
  await sleep(700);
  await moveTo((await center('.raid-card .d-bar, .raid-card [class*=hp], .raid-card')) || { x: 420, y: 515 }, 700);
  await sleep(1300);
  const enterBtn = await b.eval('(function(){ var e = [].filter.call(document.querySelectorAll(".raid-card .btn"), function (x) { return /마이룸에서 들어가기/.test(x.textContent); })[0]; var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()');
  await click(enterBtn, 'left', 650);
  await sleep(250);
  await end();

  /* 2. 마이룸 → 포털 */
  await b.waitFor('DL.state.screen === "room" && DL.World.active() === "room" && !!DL.World.roomScene() && DL.World.art().room', 12000, 100);
  await sleep(1400);
  const portal = await b.eval('DL.World.hotspots("room").filter(function (h) { return h.id === "room-portal"; })[0]');
  cur = { x: 640, y: 450 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await seg('room', 1.15);
  await sleep(500);
  await click(await roomScr(portal.x, portal.z), 'right', 600);
  await b.waitFor('DL.state.screen !== "room"', 9000, 30);
  await end();

  /* 3. 섬 도착 → 산성비 오락기 */
  await b.waitFor('DL.state.screen === "island" && (DL.appDebug.step() === 2 || DL.appDebug.step() === 4) && DL.appDebug.hub.ready() && !document.querySelector(".d-ov.on")', 20000, 100);
  await b.waitFor('DL.World.art().models >= 1', 15000, 200);
  await sleep(1500);
  cur = { x: 760, y: 420 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await seg('island');
  await sleep(900);
  const arc = await D('H.places.arcade');
  await click(await scr(arc.x, arc.z, 0), 'right', 650);
  const opened = await b.waitFor('!!document.querySelector(".d-ov.on.rain [data-acidrain]")', 7000, 30);
  if (!opened) { console.log('  오락기 우클릭이 안 열림 → openRain'); await D('D.openRain()'); await b.waitFor('!!document.querySelector("[data-acidrain]")', 4000); }
  await end();

  /* 4. 산성비 */
  await b.eval('window.__recHide(true)');
  // 3 · 2 · 1 · 시작! 까지 찍고 → 처음 10초(낱말이 드문 때)는 잘라 내고 → 낱말이 잦아진 10~19초를 찍는다
  await seg('rain0');
  await b.waitFor('DL.appDebug.rain() && DL.appDebug.rain().state().running', 6000, 30);
  await sleep(700);
  const typeFor = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const w = await D('(function(){ var r = D.rain(), s = r && r.state(); if (!s || !s.running) return null; var ws = s.words.filter(function (w) { return w.y > 60; }).sort(function (a, c) { return c.y - a.y; }); return ws[0] ? ws[0].text : null; })()');
      if (!w) { await sleep(120); continue; }
      for (const ch of w) { await b.send('Input.insertText', { text: ch }); await sleep(95); }
      await sleep(90);
      await tap('Enter', false);
      await sleep(160);
    }
  };
  await typeFor(900);
  await end();
  await typeFor(9000);
  await seg('rain');
  await typeFor(7500);
  await peek('rain-play');
  await D('D.rain().finish()');
  await b.waitFor('!!document.querySelector(".d-unlock")', 6000, 30);
  await end();

  /* 5. 성장 카드 (비 스킬 넷이 열림 · 경험치 막대 · 이펙트 모양) */
  await seg('grow', 1.3);
  await b.waitFor('DL.appDebug.done() && !!document.querySelector("[data-ugo]") && !document.querySelector("[data-ugo]").hidden', 25000, 50);
  await peek('grow-end');
  await sleep(500);
  /* 6. 스킬 얻는 순간 */
  await b.eval('window.__recHide(false)');
  cur = { x: 640, y: 380 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await clickSel('[data-ugo]', 'left', 500);
  await sleep(60);
  await end();                 // 섬으로 돌아오며 자리가 바뀌는 한 장면은 자르고
  await seg('get');            // 빛기둥 · 아이콘이 칸으로 날아가는 것부터
  await b.waitFor('!!DL.appDebug.skillGot() && document.querySelectorAll(".lt-fly").length >= 1', 5000, 30);
  await b.waitFor('document.querySelectorAll(".lt-fly").length === 0', 7000, 50);
  await sleep(700);
  await end();

  /* 7. 스킬 도감(K) → 물살 돌진을 Q 에 */
  await sleep(1500);   // 가까이 카메라가 돌아올 때까지(잘림)
  await moveTo({ x: 640, y: 360 }, 1);
  await seg('book');
  await sleep(300);
  await tap('KeyK');
  await b.waitFor('!!document.querySelector("[data-sbslot=KeyQ]")', 3000, 30);
  await sleep(900);
  await drag(await center('[data-sbcard=dash][data-drag]') || await center('[data-sbcard=dash]'), await center('[data-sbslot=KeyQ]'), 900);
  await sleep(1100);
  await peek('book');
  await tap('KeyK');
  await sleep(500);
  await end();

  /* 8. 섬에서 써 보기 (이상 현상에 R 장대비 · Q 물살 돌진) */
  const mob = await D('(function(){ var me = H.me(), ms = H.mobs().filter(function (m) { return !m.dead; }); ms.sort(function (a, c) { return Math.hypot(a.x-me.x,a.z-me.z) - Math.hypot(c.x-me.x,c.z-me.z); }); var m = ms[0]; H.teleport(m.x - 5.5, m.z - 3.5); return m; })()');
  await sleep(300);
  await tap('Space', false); await sleep(600);
  // 카메라를 조금 당긴다(휠) — 스킬 이펙트가 크게 보이게. 끝나면 되돌린다
  const wheel = async (dy, n) => { for (let i = 0; i < n; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 360, deltaX: 0, deltaY: dy }); await sleep(60); } };
  const zoom0 = await D('(function(){ var c = DL.World.scene().activeCamera; return c && c.radius; })()');
  await wheel(-120, 4); await sleep(900);
  console.log('  섬 카메라 거리 ' + zoom0 + ' → ' + await D('(function(){ var c = DL.World.scene().activeCamera; return c && c.radius; })()'));
  await tap('Space', false); await sleep(700);
  await D('D.resetCooldowns()');
  await moveTo({ x: 640, y: 330 }, 1);
  await seg('try');
  await sleep(200);
  const near = async () => D('(function(){ var me = H.me(), ms = H.mobs().filter(function (m) { return !m.dead; }); ms.sort(function (a, c) { return Math.hypot(a.x-me.x,a.z-me.z) - Math.hypot(c.x-me.x,c.z-me.z); }); return ms[0] ? H.screen(ms[0].x, ms[0].z, 0) : null; })()');
  let t = await near(); if (t) { await moveTo(t, 450); await tap('KeyR'); await sleep(150); await click(t, 'left', 120); }
  await sleep(1400);
  await D('D.resetCooldowns()');
  t = await near(); if (t) { await moveTo(t, 380); await tap('KeyW'); await sleep(150); await click(t, 'left', 120); }
  await sleep(1200);
  t = await near(); if (t) { await click(t, 'right', 380); }
  await sleep(1100);
  await end();
  await wheel(120, 4); await sleep(500);

  /* 9. 보스 포털 · 파티 */
  await D('(function(){ var g = H.places.gate, z = H.places.zone; H.teleport(g.x + (g.x - z.x) * 0.5, g.z + (g.z - z.z) * 0.5); return true; })()');
  await sleep(300); await tap('Space', false); await sleep(1500);
  await moveTo({ x: 600, y: 420 }, 1);
  await seg('gate');
  await sleep(600);
  const gp = await D('(function(){ var g = H.places.gate; return H.screen(g.x, g.z, 1); })()');
  await click(gp, 'right', 600);
  await b.waitFor('DL.appDebug.step() === 5 && !!document.querySelector("[data-enter]")', 9000, 30);
  await b.waitFor('document.querySelectorAll(".d-ps.in").length === 3 && !document.querySelector("[data-enter]").disabled', 9000, 50);
  await sleep(700);
  await clickSel('[data-enter]', 'left', 550);
  await b.waitFor('DL.appDebug.step() === 6 && !!DL.appDebug.raid()', 6000, 30);
  await end();

  /* 10. 토벌 오프닝(5.4초 전부) */
  await b.eval('window.__recHide(true)');
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro()', 12000, 20);
  await seg('intro');
  await b.waitFor('!DL.appDebug.raid().inIntro()', 9000, 30);
  await b.waitFor('DL.appDebug.raid().state().phase === "fight"', 3000, 30);
  await sleep(400);
  await end();

  /* 11. 싸움: 롤롤이 우클릭 = 물총 · Q W E R */
  await b.waitFor('DL.appDebug.raid().stats().models.chars >= 1', 10000, 100);
  bossFloor = 0.8; guardOn();
  await tap('KeyY', false);   // 카메라가 나를 따라가게
  await RD('(function(){ s.boss.idleT = 3.5; return true; })()');   // 처음 몇 초는 공격 없이(우리 쪽 공격부터 보이게)
  await sleep(500);
  const bossScr = () => RD('G.ground(s.boss.x, s.boss.z)');
  const cdZero = () => RD('(function(){ var m = s.players[0]; Object.keys(m.cds).forEach(function (c) { m.cds[c] = 0; }); return true; })()');
  const hold = () => RD('(function(){ s.boss.idleT = 99; s.boss.move = null; s.boss.act = { kind: "hold", until: 1e9 }; s.teles.forEach(function (t) { t.done = true; }); s.teles = []; s.queue = []; return true; })()');
  cur = { x: 760, y: 300 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await seg('fight');
  await click(await bossScr(), 'right', 420);
  await sleep(1000);
  for (const k of ['KeyW', 'KeyE', 'KeyR']) {
    await cdZero();
    const p = await bossScr(); await moveTo(p, 260); await tap(k); await sleep(110); await click(p, 'left', 80);
    await sleep(950);
  }
  await click(await bossScr(), 'right', 300);
  await sleep(900);
  await peek('fight');
  await end();

  /* 12. 바닥 공격 예고(빨간 범위) 피하기 — '바퀴 쿵쿵'(사람 발밑 원)만 나오게 잠깐 무게를 바꾸고 바로 되돌린다 */
  await RD('(function(){ window.__pw = {}; var P = DL.RaidCore.PATTERNS; Object.keys(P).forEach(function (k) { window.__pw[k] = P[k].weight; P[k].weight = k === "stomp" ? 3 : 0; }); s.boss.last = "charge"; s.teles.forEach(function (t) { t.done = true; }); s.teles = []; s.queue = []; s.boss.move = null; s.boss.idleT = 0.6; s.boss.act = { kind: "idle", until: 0 }; return true; })()');
  await seg('tele');
  await b.waitFor('DL.appDebug.raid().stats().teles > 0', 6000, 20);
  await RD('(function(){ var P = DL.RaidCore.PATTERNS; Object.keys(window.__pw || {}).forEach(function (k) { P[k].weight = window.__pw[k]; }); return true; })()');
  // 내 발밑에 원이 생기면 그 원 밖으로 우클릭(원마다 한 번) — 4초 동안
  const fled = new Set(); const tT = Date.now();
  while (Date.now() - tT < 3600) {
    const e = await RD(`(function(){ var m = s.players[0], out = null;
      s.teles.forEach(function (t) { if (out || t.done) return; var r = (t.r || 2.7), dx = m.x - (t.x || 0), dz = m.z - (t.z || 0), d = Math.hypot(dx, dz); if (d < r + 0.4) { var a = d > 0.05 ? Math.atan2(dx, dz) : Math.atan2(-m.x, -m.z), R = r + 2.2; out = { id: t.id || (t.x + ',' + t.z), x: t.x + Math.sin(a) * R, z: t.z + Math.cos(a) * R }; } });
      if (out) { var o = Math.hypot(out.x, out.z), lim = s.arenaR - 1.5; if (o > lim) { out.x *= lim / o; out.z *= lim / o; } out.scr = G.ground(out.x, out.z); }
      return out; })()`);
    if (e && !fled.has(String(e.id))) { fled.add(String(e.id)); await click(e.scr, 'right', 220); if (fled.size === 1) await peek('tele'); }
    await sleep(120);
  }
  console.log('  바닥 공격 피함 ' + fled.size + '번');
  await b.waitFor('DL.appDebug.raid().stats().teles === 0', 4000, 30);
  await sleep(500);
  await click(await bossScr(), 'right', 300);
  await sleep(600);
  await end();

  /* 13. 퀴즈 땅 (O · X) */
  await hold();
  await sleep(500);
  await seg('quiz');
  await RD('G.force("quiz", 0)');
  await b.waitFor('DL.appDebug.raid().quizView().on && DL.appDebug.raid().quizView().labels.length === 2', 4000, 20);
  await sleep(1400);   // 문제 읽기 · 카메라가 물러남
  const qg = await RD('(function(){ var p = DL.RaidCore.quizSpot(2, s.quiz.c, 5.5); return { x: p.x, z: p.z, scr: G.ground(p.x, p.z), c: s.quiz.c }; })()');
  await click(qg.scr, 'right', 500);
  await peek('quiz');
  await b.waitFor('!DL.appDebug.raid().state().quiz', 12000, 50);
  await sleep(2000);   // 정답! · 버프
  await end();

  /* 14. 2단계 변신 → 용암 굴 (처음부터 끝까지, 넓게) */
  await hold(); bossFloor = 0;
  await RD('G.zoom(30)');
  await RD('(function(){ var m = s.players[0], a = Math.atan2(m.x, m.z), r = Math.min(9, Math.hypot(m.x, m.z)); m.x = Math.sin(a) * r; m.z = Math.cos(a) * r; m.moveTo = null; return true; })()');
  await sleep(1200);
  await seg('transform');
  await sleep(300);
  await RD('G.force("transform")');
  await b.waitFor('!!DL.appDebug.raid().state().trans', 3000, 20);
  await sleep(1200); await peek('trans-mid');
  await b.waitFor('!DL.appDebug.raid().state().trans', 9000, 30);
  bossFloor = 0.42;   // 2단계 퀴즈(35%)는 장면에서 연다
  await sleep(1700);
  await peek('trans-after');
  await end();

  /* 15. 용암 웅덩이 (위에 서면 데임) — 이 장면만 내 체력을 채우지 않는다(데는 것이 보이게) */
  await hold();
  keepMe = false;
  await RD('(function(){ var m = s.players[0]; m.hp = m.hpMax; return true; })()');
  await sleep(700);
  await seg('lava');
  await sleep(600);
  const pool = await RD('(function(){ var m = s.players[0], P = DL.RaidCore.CFG.lavaPools.slice().sort(function (a, c) { return Math.hypot(a.x-m.x,a.z-m.z) - Math.hypot(c.x-m.x,c.z-m.z); })[0]; return { x: P.x, z: P.z, r: P.r, scr: G.ground(P.x, P.z) }; })()');
  await click(pool.scr, 'right', 500);
  const inLava = `(function(){ var m = DL.appDebug.raid().state().players[0]; return Math.hypot(m.x - ${pool.x}, m.z - ${pool.z}) < ${pool.r}; })()`;
  if (!(await b.waitFor(inLava, 2500, 30))) {   // 길 찾기가 웅덩이 앞에서 멈추면 그 안으로 한 걸음 더
    await RD(`(function(){ var m = s.players[0]; m.moveTo = { x: ${pool.x}, z: ${pool.z} }; return true; })()`);
    await b.waitFor(inLava, 2500, 30);
  }
  await sleep(1400);
  await peek('lava');
  const out = await RD(`(function(){ var m = s.players[0], o = DL.RaidCore.outOfLava(s, m.x, m.z, 1.6); return G.ground(o.x, o.z); })()`);
  await click(out, 'right', 300);
  await sleep(1100);
  keepMe = true;
  await end();

  /* 16. 2단계 퀴즈 땅 (보기 넷) */
  await hold();
  await RD('G.zoom(0)');
  await sleep(900);
  await seg('quiz4');
  await RD('G.force("quiz", 1)');
  await b.waitFor('DL.appDebug.raid().quizView().on && DL.appDebug.raid().quizView().labels.length === 4', 4000, 20);
  await sleep(1500);
  const q4 = await RD('(function(){ var p = DL.RaidCore.quizSpot(4, s.quiz.c); return { x: p.x, z: p.z, scr: G.ground(p.x, p.z), c: s.quiz.c }; })()');
  await click(q4.scr, 'right', 500);
  await peek('quiz4');
  await b.waitFor('!DL.appDebug.raid().state().quiz', 14000, 50);
  await sleep(1800);
  await end();

  /* 17. 마무리 → 이김 */
  bossFloor = 0;
  await RD('(function(){ s.quizDone[1] = true; s.boss.hp = Math.min(s.boss.hp, Math.round(s.boss.hpMax * 0.012)); s.boss.idleT = 99; s.boss.act = { kind: "hold", until: 1e9 }; return s.boss.hp; })()');
  await cdZero();
  await seg('finish');
  await sleep(300);
  { const p = await bossScr(); await moveTo(p, 350); await tap('KeyR'); await sleep(120); await click(p, 'left', 80); }
  await sleep(900);
  if (!(await RD('s.boss.hp <= 0 || s.phase !== "fight"'))) { await cdZero(); const p = await bossScr(); await moveTo(p, 250); await tap('KeyE'); await sleep(100); await click(p, 'left', 80); await sleep(900); }
  if (!(await RD('s.boss.hp <= 0 || s.phase !== "fight"'))) { await click(await bossScr(), 'right', 200); }
  await b.waitFor('!!DL.appDebug.loot() && DL.appDebug.loot().state() === "wait"', 15000, 50);
  await sleep(500);
  await end();
  guardOff();

  /* 18. 보스 상자 → 헬멧 */
  await b.eval('window.__recHide(false)');
  await seg('chest');
  const cp = await RD('DL.Loot.toClient(G.scene(), new BABYLON.Vector3(0, 0.6, 0))');
  await click(cp, 'left', 500);
  await b.waitFor('DL.appDebug.loot() && DL.appDebug.loot().state() === "open"', 2000, 20);
  await sleep(150);
  await end();
  await b.eval('window.__recHide(true)');
  await RD(`(function(){ var sc = G.scene(), V = BABYLON.Vector3, A = 0.75, d = 5.5, h = 3.0; sc.onBeforeRenderObservable.add(function () { var cam = sc.activeCamera, r = sc.getTransformNodeByName('ch0'); if (!cam || !r) return; r.computeWorldMatrix(true); var m = r.getAbsolutePosition(), ux = -m.x, uz = -m.z, ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; var rx = ux * Math.cos(A) - uz * Math.sin(A), rz = ux * Math.sin(A) + uz * Math.cos(A); cam.position.set(m.x + rx * d, h, m.z + rz * d); cam.setTarget(new V(m.x + ux * 0.3, 1.3, m.z + uz * 0.3)); }); return true; })()`);
  await seg('helmet');
  await b.waitFor('(function(){ var G = DL.appDebug.raid(), sc = G && G.scene(), r = sc && sc.getTransformNodeByName("ch0"); return !!(r && r.__dlCos && !r.__dlCos.dead && r.__dlCos.id === "rollo-helmet"); })()', 6000, 30);
  await sleep(1300);
  await peek('helmet');
  await end();

  /* 19. 결과 카드 */
  await b.waitFor('DL.appDebug.step() === 7 && !!document.querySelector(".d-result")', 12000, 30);
  await seg('result', 1.1);
  await b.waitFor('DL.appDebug.done() && !!document.querySelector("[data-rgo]") && !document.querySelector("[data-rgo]").hidden', 15000, 50);
  await sleep(1400);
  await end();

  /* 20. 섬으로 → 우편함 */
  await b.eval('window.__recHide(false)');
  cur = { x: 640, y: 560 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await clickSel('[data-rgo]', 'left', 200);
  await b.waitFor('DL.appDebug.step() === 7 && !document.querySelector(".d-ov.on")', 4000, 30);
  await sleep(1500);
  await seg('mail');
  await sleep(500);
  await clickSel('.lbar [data-mail]', 'left', 650);
  await b.waitFor('!!document.querySelector(".mail-list")', 3000, 30);
  await sleep(2600);
  await end();

  await b.send('Page.stopScreencast');
  const errs = b.errors.filter((e) => !/favicon|net::ERR_FILE_NOT_FOUND|Failed to load resource/.test(e));
  console.log('콘솔 오류 ' + errs.length + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
} catch (e) {
  console.log('ERR ' + (e && e.stack || e));
  if (rec.on) await end().catch(() => {});
} finally {
  guardOff();
  // 장면표: 프레임마다 화면에 머무는 시간(초) — 장면 빠르기(speed)를 반영
  const segs = rec.segs.map((s) => {
    const fr = s.frames.map(([f, t], i) => [f, ((i + 1 < s.frames.length ? s.frames[i + 1][1] : s.t1) - t) / 1000 / s.speed]).filter(([, d]) => d > 0.0005);
    return { label: s.label, speed: s.speed, dur: fr.reduce((a, [, d]) => a + d, 0), frames: fr };
  });
  writeFileSync(join(OUT, 'timeline.json'), JSON.stringify({ size: [1920, 1080], segs }, null, 1));
  let t = 0; segs.forEach((s) => { console.log(s.label.padEnd(10) + ' ' + t.toFixed(2) + ' → ' + (t + s.dur).toFixed(2)); t += s.dur; });
  console.log('합계 ' + t.toFixed(2) + 's');
  b.close();
}
