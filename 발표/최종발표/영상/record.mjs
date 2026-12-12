// record.mjs — 최종 발표 시연 영상 촬영 (헤드리스 크롬 + CDP 화면 받기)
//   node 발표/최종발표/영상/record.mjs [프레임폴더]        (ONLY=quiz 를 주면 O · X 퀴즈 장면 하나만 — make-video 의 SPLICE 와 같이 쓴다)
// 앱(프로토타입/index.html?present=1)을 고치지 않는다. 장면은 DL.appDebug · 게임 판 디버그 API · 진짜 마우스 · 키 입력으로 몰아간다.
// 장면마다 seg(label) ~ end() 사이만 프레임을 남긴다(로딩 · 기다림은 잘림). 결과 = 프레임 폴더 + timeline.json(장면 이름 · 프레임 · 길이).
// 그다음 make-video.mjs 가 30fps mp4 · 자막(.srt · 구운 판) · 장 카드 · 확대 · 소리 트랙을 만든다.
// 강조(둥근 테두리 · 스포트라이트 · 라벨)는 촬영 중 페이지 덧판(#rec-hl)으로 그리고, 확대는 zooms(언제 · 어디를 · 몇 배)만 적어 두면 make-video 가 넣는다.
// 소리: 앱을 로컬 http 서버로 띄운다(sound.js 는 file:// 이면 소리 파일을 안 읽고 합성음만 낸다). 앱이 실제로 낸 소리를
//   배경음 줄(musicBus) · 효과음 줄(sfxBus, 합성음 포함) 따로 MediaRecorder 로 받는다 → music.webm · sfx.webm. 시각 = 이 컴퓨터 시계(Date.now, 프레임과 같은 시계).
//   DL.Sound.play · music · musicRate 부름도 audio.json 에 적는다(싱크 확인용).
// 화면에 보이는 마우스 화살표 · 클릭 고리 · 누른 키 표시는 촬영용 덧판(#rec-*)이다 — 헤드리스 크롬은 진짜 커서를 그리지 않는다.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { serve } = await import(join(HERE, '..', '..', '..', '프로토타입', 'tests', 'e2e', 'cdp.mjs'));   // 프로토타입/ 을 http 로 내주는 시험용 정적 서버
const srv = await serve();
const PAGE = srv.base + 'index.html?present=1';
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
  const now = Date.now(), ts = m.params.metadata && m.params.metadata.timestamp ? m.params.metadata.timestamp * 1000 : 0;
  const t = ts && Math.abs(ts - now) < 1000 ? ts : now, buf = Buffer.from(m.params.data, 'base64');   // 그려진 시각(소리와 같은 시계) — 없으면 도착 시각
  b.send('Page.screencastFrameAck', { sessionId: m.params.sessionId }).catch(() => {});
  rec.last = buf;
  if (rec.on) addFrame(buf, Math.max(t, rec.seg.t0));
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
  await b.eval('window.__hl && window.__hl.clear()').catch(() => {});   // 강조는 장면과 같이 끝난다(확대는 make-video 가 장면마다 1 배로 되돌림)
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


// 퀴즈 땅 한 판: k = 0(O · X) · 1(보기 넷). 정답 칸에 서 있는 모습이 꼭 나오게(늦으면 자막 "정답!"과 화면이 어긋난다 — 12/12 7번째 촬영)
async function quizScene(k, label) {
  const n = k ? 4 : 2;
  await RD('(function(){ var m = s.players[0], a = Math.atan2(m.x, m.z); m.x = Math.sin(a) * 5; m.z = Math.cos(a) * 5; m.moveTo = null; return true; })()');   // 가운데에서 5m — 어느 칸이든 2초 안
  await RD(`G.force("quiz", ${k})`);
  await b.waitFor(`DL.appDebug.raid().quizView().on && DL.appDebug.raid().quizView().labels.length === ${n}`, 4000, 20);
  const q = await RD(`(function(){ var p = DL.RaidCore.quizSpot(${n}, s.quiz.c${k ? '' : ', 5.5'}); return { x: p.x, z: p.z, scr: G.ground(p.x, p.z), c: s.quiz.c, until: s.quiz.until }; })()`);
  await hl('qcard', R_SEL('[data-quiz]'), { spot: true, label, side: 'bottom', pad: 6 });
  await hl('qans', R_PT(P_RAID(`${q.x}, ${q.z}`), 190, 150), { label: '정답 칸', side: k ? 'top' : 'bottom', circle: true });   // O · X: 정답 칸이 문제 카드 라벨 바로 옆이라 아래로
  await sleep(900);
  await click(q.scr, 'right', 450);
  await sleep(900);
  await unhl('qcard');
  await peek('quiz' + k);
  const inZone = `(function(){ var G = DL.appDebug.raid(), s = G.state(); if (!s.quiz) return true; var m = s.players[0]; return DL.RaidCore.quizZone(${n}, m.x, m.z) === s.quiz.c && Math.hypot(m.x - ${q.x}, m.z - ${q.z}) < 2.5; })()`;
  await b.waitFor(`(function(){ var s = DL.appDebug.raid().state(); return !s.quiz || s.t > s.quiz.until - 1.5; })()`, 12000, 40);
  if (!(await b.eval(inZone))) { console.log('  퀴즈: 정답 칸에 아직 못 감 → 다시 걷기'); await RD(`(function(){ var m = s.players[0]; m.moveTo = { x: ${q.x}, z: ${q.z} }; return true; })()`); }
  await b.waitFor('!DL.appDebug.raid().state().quiz', 12000, 50);
  const ok = await RD('(function(){ var m = s.players[0]; return { down: m.down, buff: m.buffT }; })()');
  console.log('  퀴즈 ' + (k ? '보기 넷' : 'O · X') + ': ' + (ok.buff > 0 && !ok.down ? '정답(버프)' : '! 틀림 ' + JSON.stringify(ok)));
}


// ONLY=quiz: O · X 퀴즈 장면 하나만 다시 찍는다(12/12 — 라벨 겹침 고치기). 섬 장면들은 건너뛰고 바로 토벌로 들어가,
// 기존 촬영(rec8)의 퀴즈 장면 첫 화면과 맞춘다: 스킬 칸 Q 물살 돌진 · W 빗방울 폭탄 · E 비구름 회오리 · R 장대비(비 넷 Lv5) · 남은 시간 2:40 · 보스 82%.
// make-video.mjs 가 SPLICE 로 이 장면을 rec8 의 'quiz' 자리에 같은 길이로 끼워 넣는다
async function onlyQuiz() {
  console.log('스킬 칸 ' + await D(`(function(){ var M = D.model(); ['rain-dash', 'rain-bubble', 'rain-whirl', 'rain-tide'].forEach(function (k) { if (M.skills[k]) { M.skills[k].level = Math.max(M.skills[k].level || 0, 5); M.skills[k].xp = M.skills[k].xp || 0; } });
    var L = M.loadout; L.KeyQ = 'dash'; L.KeyW = 'rain-bubble'; L.KeyE = 'rain-whirl'; L.KeyR = 'rain-tide'; return JSON.stringify(L); })()`));
  await D('D.go(6)');
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro()', 60000, 50);
  await RD('G.skipIntro()');
  await b.waitFor('DL.appDebug.raid().state().phase === "fight"', 5000, 50);
  await b.waitFor('DL.appDebug.raid().stats().models.chars >= 1', 15000, 100);
  bossFloor = 0.8; guardOn();
  await tap('KeyY', false);
  await b.eval('window.__recHide(false)');
  cur = { x: 760, y: 300 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await play(10500);   // 찍지 않음 — 봇 · 보스가 싸움 중인 모습으로 · 토벌 첫 10초의 조작 안내 띠가 사라진 뒤에
  await hold();
  await RD('(function(){ s.boss.hp = Math.round(s.boss.hpMax * 0.82); s.t = DL.RaidCore.CFG.timeMax - 160.4; return true; })()');
  await sleep(400);
  await seg('quiz');
  await quizScene(0, '퀴즈 땅 — 정답 칸에 서야 버텨요');
  await unhl('qans');
  await sleep(2100);   // 정답! · 공격력 버프 (rec8 과 같은 흐름)
  await end();
  guardOff();
}

/* ───────── 소리 받기 ───────── */
const AUDIO_HOOK = `(function(){ var C = window.__conns = [], orig = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dst) { try { if (C.length < 400) C.push([this, dst]); } catch (e) {} return orig.apply(this, arguments); }; })()`;
// sound.js 의 소리 길: master ← musicBus · sfxBus(합성음도 sfxBus). 두 버스에 녹음기를 하나씩 단다
const AUDIO_START = `(function(){
  var S = DL.Sound, ac = S.ctx(), sfx = S.sfxBus(), C = window.__conns;
  var master = C.filter(function (c) { return c[1] === ac.destination && c[0] instanceof GainNode; })[0][0];
  var music = C.filter(function (c) { return c[1] === master && c[0] !== sfx; })[0][0];
  var R = window.__AR = { t0: {}, t1: {}, events: [] };
  function rec(k, node) { var d = ac.createMediaStreamDestination(); node.connect(d); var m = new MediaRecorder(d.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 }), parts = [];
    m.ondataavailable = function (e) { if (e.data.size) parts.push(e.data); }; m.onstart = function () { R.t0[k] = Date.now(); }; R[k] = { m: m, parts: parts }; m.start(1000); }
  rec('music', music); rec('sfx', sfx);
  // 부름 기록(싱크 확인용): 이름 · 옵션 · 시각 · 진짜 소리를 냈나
  ['play', 'music', 'musicRate'].forEach(function (fn) { var o = S[fn]; S[fn] = function (name, opt) { var r = o.apply(S, arguments); try { R.events.push({ k: fn, name: name, o: opt && typeof opt === 'object' ? { vol: opt.vol, rate: opt.rate, at: opt.at } : opt, t: Date.now(), ok: r }); } catch (e) {} return r; }; });
  return { state: ac.state, rate: ac.sampleRate };
})()`;
const AUDIO_STOP = `new Promise(function (res) { var R = window.__AR, n = 0, out = {};
  ['music', 'sfx'].forEach(function (k) { R[k].m.onstop = function () { R.t1[k] = Date.now(); new Blob(R[k].parts, { type: 'audio/webm' }).arrayBuffer().then(function (ab) { var s = '', u = new Uint8Array(ab); for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); out[k] = btoa(s);
    if (++n === 2) res({ music: out.music, sfx: out.sfx, t0: R.t0, t1: R.t1, events: R.events, stats: DL.Sound.stats() }); }); }; R[k].m.stop(); }); })`;

/* ───────── 강조 덧판(촬영 중 페이지 위) — 둥근 테두리 · 스포트라이트(주변 어둡게) · 화살표 달린 라벨 ─────────
   대상 자리는 매 장면 다시 잰다(get = 화면 칸 {x,y,w,h} 를 돌려주는 식 — DOM 칸이든 3D 점을 화면으로 옮긴 것이든). */
const HL_JS = `(function(){ if (window.__hl) return true;
  var st = document.createElement('style'); st.textContent = [
    '#rec-hl{position:fixed;inset:0;pointer-events:none;z-index:2147483600}',
    '.rec-spot{position:fixed;border-radius:22px;box-shadow:0 0 0 4000px rgba(14,10,30,.52);opacity:0;transition:opacity .35s}',
    '.rec-spot.circ,.rec-hring.circ{border-radius:50%}',
    '.rec-hring{position:fixed;border:5px solid #ffd34d;border-radius:20px;box-shadow:0 0 0 3px rgba(30,20,60,.35),0 0 26px rgba(255,211,77,.85),inset 0 0 14px rgba(255,211,77,.35);opacity:0;transition:opacity .3s;animation:recPulse 1s ease-in-out infinite}',
    '@keyframes recPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.045)}}',
    '.rec-hlab{position:fixed;padding:9px 18px 10px;border-radius:14px;background:#ffd34d;color:#211a38;font:800 23px/1.2 "Apple SD Gothic Neo",system-ui,sans-serif;letter-spacing:-.3px;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,.35);opacity:0;transition:opacity .3s}',
    '.rec-hlab::after{content:"";position:absolute;width:0;height:0;border:11px solid transparent}',
    '.rec-hlab.top::after{left:50%;top:100%;margin-left:-11px;border-top-color:#ffd34d}',
    '.rec-hlab.bottom::after{left:50%;bottom:100%;margin-left:-11px;border-bottom-color:#ffd34d}',
    '.rec-hlab.left::after{top:50%;left:100%;margin-top:-11px;border-left-color:#ffd34d}',
    '.rec-hlab.right::after{top:50%;right:100%;margin-top:-11px;border-right-color:#ffd34d}',
    '.rec-on{opacity:1!important}'
  ].join('\\n'); document.head.appendChild(st);
  var root = document.createElement('div'); root.id = 'rec-hl'; document.documentElement.appendChild(root);
  var L = {};
  function el(cls) { var d = document.createElement('div'); d.className = cls; root.appendChild(d); return d; }
  function place(w) {
    var r = null; try { r = w.get(); } catch (e) { r = null; }
    var vis = !!(r && r.w > 0 && r.h > 0);
    ['spot', 'ring', 'lab'].forEach(function (k) { if (w[k]) w[k].style.visibility = vis ? 'visible' : 'hidden'; });
    if (!vis) return;
    var p = w.o.pad == null ? 8 : w.o.pad, x = r.x - p, y = r.y - p, W = r.w + 2 * p, H = r.h + 2 * p;
    [w.spot, w.ring].forEach(function (e) { if (!e) return; e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = W + 'px'; e.style.height = H + 'px'; });
    if (w.lab) {
      var lw = w.lab.offsetWidth, lh = w.lab.offsetHeight, side = w.o.side || 'top', g = 18, lx, ly;
      if (side === 'top') { lx = x + W / 2 - lw / 2; ly = y - lh - g; }
      else if (side === 'bottom') { lx = x + W / 2 - lw / 2; ly = y + H + g; }
      else if (side === 'left') { lx = x - lw - g; ly = y + H / 2 - lh / 2; }
      else { lx = x + W + g; ly = y + H / 2 - lh / 2; }
      lx = Math.max(8, Math.min(innerWidth - lw - 8, lx)); ly = Math.max(8, Math.min(innerHeight - lh - 8, ly));
      // 먼저 놓인 라벨과 겹치면 비켜 놓는다(위 라벨은 더 위로 · 나머지는 아래로) — 12/12 O · X 퀴즈 두 라벨 겹침
      for (var i = 0; i < placed.length; i++) { var o = placed[i], m = 10;
        if (lx < o.r + m && o.l < lx + lw + m && ly < o.b + m && o.t < ly + lh + m) ly = side === 'top' ? o.t - lh - m : o.b + m; }
      w.lab.style.left = lx + 'px'; w.lab.style.top = ly + 'px';
      placed.push({ l: lx, t: ly, r: lx + lw, b: ly + lh });
    }
  }
  var placed = [];
  (function tick() { placed = []; for (var k in L) place(L[k]); requestAnimationFrame(tick); })();
  window.__hl = {
    show: function (id, src, o) {
      window.__hl.hide(id, true); o = o || {};
      var w = { o: o, get: new Function('try { return (' + src + '); } catch (e) { return null; }') };
      if (o.spot) w.spot = el('rec-spot' + (o.circle ? ' circ' : ''));
      if (o.ring !== false) w.ring = el('rec-hring' + (o.circle ? ' circ' : ''));
      if (o.label) { w.lab = el('rec-hlab ' + (o.side || 'top')); w.lab.textContent = o.label; }
      L[id] = w; place(w);
      requestAnimationFrame(function () { ['spot', 'ring', 'lab'].forEach(function (k) { if (w[k]) w[k].classList.add('rec-on'); }); });
      return true;
    },
    hide: function (id, now) { var w = L[id]; if (!w) return true; delete L[id]; ['spot', 'ring', 'lab'].forEach(function (k) { var e = w[k]; if (!e) return; if (now) e.remove(); else { e.classList.remove('rec-on'); setTimeout(function () { e.remove(); }, 400); } }); return true; },
    clear: function () { Object.keys(L).forEach(function (k) { window.__hl.hide(k, true); }); return true; }
  };
  return true; })()`;
// 대상 자리 식(페이지 안에서 매 장면 계산)
const R_SEL = (sel) => `(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`;
const R_TEXT = (sel, re) => `(function(){ var c = document.querySelector(${JSON.stringify(sel)}); if (!c) return null; var best = null; [].forEach.call(c.querySelectorAll('*'), function (e) { if (!${re}.test(e.textContent)) return; var r = e.getBoundingClientRect(); if (r.width && (!best || r.width * r.height < best.w * best.h)) best = { x: r.left, y: r.top, w: r.width, h: r.height }; }); return best; })()`;
const R_PT = (pt, w, h, dy = 0) => `(function(){ var p = ${pt}; if (!p) return null; return { x: p.x - ${w} / 2, y: p.y - ${h} / 2 + ${dy}, w: ${w}, h: ${h} }; })()`;
const P_ISLAND = (x, z, hgt = 0) => `DL.appDebug.hub.screen(${x}, ${z}, ${hgt})`;
const P_RAID = (xz) => `(function(){ var G = DL.appDebug.raid(); if (!G) return null; var s = G.state(); return G.ground(${xz}); })()`;   // xz 는 s 를 쓰는 식 'a, b'
const P_ME_RAID = P_RAID('s.players[0].x, s.players[0].z');
const P_BOSS_RAID = P_RAID('s.boss.x, s.boss.z');
const hl = (id, src, o) => b.eval(`window.__hl.show(${JSON.stringify(id)}, ${JSON.stringify(src)}, ${JSON.stringify(o || {})})`);
const unhl = (id) => b.eval(`window.__hl.hide(${JSON.stringify(id)})`);
const rectNow = (src) => b.eval(`(function(){ try { return (${src}); } catch (e) { return null; } })()`);

/* ───────── 확대 표시(영상 단계에서 부드럽게 당기고 푼다) ─────────
   zooms = [{ t(컴퓨터 시계 ms), z(배), cx, cy(CSS 좌표 — 확대 가운데), ramp(초) }] — make-video.mjs 가 장면 시각으로 옮겨 ffmpeg 식으로 만든다. 장면이 끝나면 1 배로 돌아간다 */
const zooms = [];
async function zoomOn(src, z = 1.35, ramp = 0.8) {
  const r = typeof src === 'string' ? await rectNow(src) : src;
  if (!r) { console.log('  (확대 대상 없음)'); return; }
  zooms.push({ t: Date.now(), z, cx: r.x + (r.w || 0) / 2, cy: r.y + (r.h || 0) / 2, ramp });
}
function zoomOff(ramp = 0.7) { zooms.push({ t: Date.now(), z: 1, ramp }); }

/* ───────── 토벌: 실제 플레이처럼 — 보스 둘레를 돌며 거리 조절 · Q W E R 번갈아 · 사이사이 우클릭 물총 · 빨간 예고는 걸어서 피함 ───────── */
const bossScr = () => RD('G.ground(s.boss.x, s.boss.z)');
const cdZero = () => RD('(function(){ var m = s.players[0]; Object.keys(m.cds).forEach(function (c) { m.cds[c] = 0; }); return true; })()');
const hold = () => RD('(function(){ s.boss.idleT = 99; s.boss.move = null; s.boss.act = { kind: "hold", until: 1e9 }; s.teles.forEach(function (t) { t.done = true; }); s.teles = []; s.queue = []; return true; })()');
const release = (idle = 1.2) => RD(`(function(){ if (s.boss.act && s.boss.act.kind === 'hold') { s.boss.act = { kind: 'idle', until: 0 }; s.boss.idleT = ${idle}; } return true; })()`);
// 내가 빨간 범위 안이면: 가까운 안전한 자리(범위 · 용암 · 경기장 밖 · 보스 몸 피함)로 우클릭
async function flee() {
  const e = await RD(`(function(){ var C = DL.RaidCore, m = s.players[0], act = s.teles.filter(function (t) { return !t.done; });
    if (!act.some(function (t) { return C.hitTest(t, m.x, m.z, 0.7); })) return null;
    var best = null, bd = 1e9;
    [2, 3, 4.2, 5.5, 7].forEach(function (r) { for (var k = 0; k < 16; k++) { var a = k * Math.PI / 8, x = m.x + Math.sin(a) * r, z = m.z + Math.cos(a) * r;
      if (Math.hypot(x, z) > s.arenaR - 1.2 || Math.hypot(x - s.boss.x, z - s.boss.z) < C.CFG.bossR + 1) continue;
      if (C.lavaOn(s) && C.lavaAt(x, z, 0.8) >= 0) continue;
      if (act.some(function (t) { return C.hitTest(t, x, z, 1.0); })) continue;
      if (r < bd) { bd = r; best = { x: x, z: z }; } } });
    return best ? G.ground(best.x, best.z) : null; })()`);
  if (!e) return false;
  await click(e, 'right', 200);
  return true;
}
let orbitA = null, skillI = 0;
const SKS = ['KeyW', 'KeyE', 'KeyQ', 'KeyR'];
async function play(ms, o = {}) {
  const t0 = Date.now();
  if (orbitA == null) orbitA = await RD('Math.atan2(s.players[0].x - s.boss.x, s.players[0].z - s.boss.z)');
  let step = 0;
  while (Date.now() - t0 < ms) {
    if (await flee()) { await sleep(520); continue; }
    const kind = step++ % 3;
    if (kind === 0) {   // 둘레를 돌며 자리 잡기(거리 5~7m)
      orbitA += 0.6;
      const p = await RD(`(function(){ var C = DL.RaidCore, R = 5 + Math.random() * 2, x = s.boss.x + Math.sin(${orbitA}) * R, z = s.boss.z + Math.cos(${orbitA}) * R, d = Math.hypot(x, z), lim = s.arenaR - 2;
        if (d > lim) { x *= lim / d; z *= lim / d; } if (C.lavaOn(s)) { var q = C.outOfLava(s, x, z, 1); x = q.x; z = q.z; } return G.ground(x, z); })()`);
      await click(p, 'right', 240); await sleep(560);
    } else if (kind === 1 && !o.noSkill) {   // 스킬 하나 겨눠 쓰기
      await cdZero();
      const k = SKS[skillI++ % SKS.length], p = await bossScr();
      await moveTo(p, 230); await tap(k); await sleep(80); await click(p, 'left', 60); await sleep(620);
    } else {             // 롤롤이 우클릭 = 물총
      await click(await bossScr(), 'right', 220); await sleep(650);
    }
  }
}


/* ═════════ 장면들 ═════════ */
try {
  // 소리 줄을 찾으려고 AudioNode.connect 를 적어 둔다(앱 스크립트보다 먼저) — 연결은 그대로 한다
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: AUDIO_HOOK });
  await b.send('Page.navigate', { url: PAGE }); await sleep(400);
  await b.waitFor('!!window.DL && !!DL.appDebug && DL.UI && DL.UI.worldReady && DL.Main.worldOK() && !!DL.Loot && !!DL.Cosmetics', 60000, 200);
  await b.eval('DL.MobaControls.noLock = true');
  await b.eval(OVERLAY);
  // 롤러코스터 점검대는 이미 했다 치고(다음 핀 = 보스 포털) — 영상은 산성비 오락기 길로 간다
  await D('(function(){ DL.Skills.coasterTasks.forEach(function (t) { D.model().tasks[t.id] = true; }); return true; })()');
  // 소리 열기(첫 키 = 브라우저 자동 재생 규칙) → 효과음 파일을 다 읽을 때까지 → 녹음 시작
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'ShiftLeft', key: 'Shift', windowsVirtualKeyCode: 16 });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ShiftLeft', key: 'Shift', windowsVirtualKeyCode: 16 });
  await b.eval('DL.Sound.ready().then(function () { return true; })');
  console.log('소리 ' + JSON.stringify(await b.eval('DL.Sound.stats()')));
  console.log('녹음 ' + JSON.stringify(await b.eval(AUDIO_START)));
  await b.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });

  await b.eval(HL_JS);
  const SKIP_TITLE = '[].filter.call(document.querySelectorAll(".title .btn"), function (x) { return /직접 해 보기/.test(x.textContent); })[0].click(); true';
  if (process.env.ONLY === 'quiz') await onlyQuiz(); else {   // 보통 = 처음부터 끝까지

  /* ═══ 시작 · 도로버스 기존 화면 → 도로랜드 오픈월드 ═══ */
  /* 1. 대시보드: 이번 달 토벌 카드 */
  await b.eval(SKIP_TITLE);
  await b.waitFor('DL.state.screen === "dashboard" && !!document.querySelector(".raid-card")', 6000);
  await sleep(1200);
  cur = { x: 760, y: 300 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await seg('dashboard');
  await sleep(1400);                                        // 장 카드가 뜨는 동안
  await zoomOn(R_SEL('.raid-card'), 1.22, 0.9);
  await moveTo((await center('.raid-card')) || { x: 420, y: 515 }, 700);
  await hl('card', R_TEXT('.raid-card', '/남은 HP/'), { label: '이번 달 월드 보스 · 섬 전체 HP', side: 'top', pad: 6 });
  await sleep(2600);
  await unhl('card');
  zoomOff(0.6);
  await sleep(700);
  const enterBtn = await b.eval('(function(){ var e = [].filter.call(document.querySelectorAll(".raid-card .btn"), function (x) { return /마이룸에서 들어가기/.test(x.textContent); })[0]; var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()');
  await hl('btn', `(function(){ var e = [].filter.call(document.querySelectorAll(".raid-card .btn"), function (x) { return /마이룸에서 들어가기/.test(x.textContent); })[0]; var r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`, { pad: 5 });
  await moveTo(enterBtn, 600); await sleep(500);
  await click(enterBtn, 'left', 150);
  await sleep(250);
  await end();

  /* 2. 마이룸 → 포털 → 섬 → 산성비 오락기 */
  await b.waitFor('DL.state.screen === "room" && DL.World.active() === "room" && !!DL.World.roomScene() && DL.World.art().room', 12000, 100);
  await sleep(1400);
  const portal = await b.eval('DL.World.hotspots("room").filter(function (h) { return h.id === "room-portal"; })[0]');
  const P_ROOM = `(function(){ var B = BABYLON, sc = DL.World.roomScene(), cam = sc.activeCamera, eng = sc.getEngine(), w = eng.getRenderWidth(), h = eng.getRenderHeight();
    var p = B.Vector3.Project(new B.Vector3(${portal.x}, 1.3, ${portal.z}), B.Matrix.Identity(), sc.getTransformMatrix(), cam.viewport.toGlobal(w, h)), r = document.getElementById('world-canvas').getBoundingClientRect(), k = r.width / w; return { x: r.left + p.x * k, y: r.top + p.y * k }; })()`;
  cur = { x: 640, y: 470 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await seg('room');
  await hl('portal', R_PT(P_ROOM, 120, 150), { label: '마이룸 포털', side: 'right', circle: true });
  await sleep(1300);
  await click(await roomScr(portal.x, portal.z), 'right', 600);
  await sleep(400); await unhl('portal');
  await b.waitFor('DL.state.screen !== "room"', 9000, 30);
  await end();
  await b.waitFor('DL.state.screen === "island" && (DL.appDebug.step() === 2 || DL.appDebug.step() === 4) && DL.appDebug.hub.ready() && !document.querySelector(".d-ov.on")', 20000, 100);
  await b.waitFor('DL.World.art().models >= 1', 15000, 200);
  await sleep(1500);
  const arc = await D('H.places.arcade');
  cur = { x: 760, y: 420 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await seg('island');
  await sleep(1500);                                        // 섬 풍경 · 다른 아이들
  await hl('arcade', R_PT(P_ISLAND(arc.x, arc.z, 1.4), 120, 170), { label: '산성비 오락기', side: 'top' });
  await sleep(1200);
  await click(await scr(arc.x, arc.z, 0), 'right', 650);
  await sleep(500); await unhl('arcade');
  if (!(await b.waitFor('!!document.querySelector(".d-ov.on.rain [data-acidrain]")', 7000, 30))) { console.log('  오락기 우클릭이 안 열림 → openRain'); await D('D.openRain()'); await b.waitFor('!!document.querySelector("[data-acidrain]")', 4000); }
  await end();

  /* ═══ 순환 ① 놀이기구 미니게임 ═══ */
  /* 3. 산성비: 3 · 2 · 1 → (처음 10초 잘라 냄) → 낱말이 잦아진 판 */
  await b.eval('window.__recHide(true)');
  await seg('rain0');
  await b.waitFor('DL.appDebug.rain() && DL.appDebug.rain().state().running', 6000, 30);
  await sleep(700);
  const typeFor = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const w = await D('(function(){ var r = D.rain(), s = r && r.state(); if (!s || !s.running) return null; var ws = s.words.filter(function (w) { return w.y > 60; }).sort(function (a, c) { return c.y - a.y; }); return ws[0] ? ws[0].text : null; })()');
      if (!w) { await sleep(120); continue; }
      for (const ch of w) { await b.send('Input.insertText', { text: ch }); await sleep(95); }
      await sleep(90); await tap('Enter', false); await sleep(160);
    }
  };
  await typeFor(1500);
  await end();
  await typeFor(9000);
  await seg('rain');
  await zoomOn(R_SEL('.d-cz-game'), 1.18, 0.9);
  await typeFor(7600);
  zoomOff(0.6);
  await typeFor(700);
  await D('D.rain().finish()');
  await b.waitFor('!!document.querySelector(".d-unlock")', 6000, 30);
  await end();

  /* 4. 성장 카드(비 스킬 넷 해금 · 레벨 · 이펙트) → 섬에서 아이콘이 Q W E R 칸으로 */
  await seg('grow', 1.15);
  await hl('unlock', R_SEL('.d-unlock'), { spot: true, ring: false, pad: 10 });
  await sleep(1200);
  await hl('lv', R_SEL('.d-ulv'), { label: '스킬 레벨 업 → 이펙트 모양이 바뀜', side: 'top', pad: 8 });
  await b.waitFor('DL.appDebug.done() && !!document.querySelector("[data-ugo]") && !document.querySelector("[data-ugo]").hidden', 25000, 50);
  await sleep(700);
  await unhl('lv'); await unhl('unlock');
  await b.eval('window.__recHide(false)');
  cur = { x: 640, y: 380 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await clickSel('[data-ugo]', 'left', 500);
  await sleep(60);
  await end();
  await seg('get');
  await b.waitFor('!!DL.appDebug.skillGot() && document.querySelectorAll(".lt-fly").length >= 1', 5000, 30);
  await hl('slots', R_SEL('.d-skills'), { label: '새 스킬 → Q W E R 칸', side: 'top', pad: 6 });
  await zoomOn(R_SEL('.d-skills'), 1.3, 0.8);
  await b.waitFor('document.querySelectorAll(".lt-fly").length === 0', 7000, 50);
  await sleep(1400);
  await unhl('slots'); zoomOff(0.6);
  await sleep(700);
  await end();

  /* ═══ 순환 ② 스킬 도감 · QWER 장착 ═══ */
  /* 5. 스킬 도감(K) → 물살 돌진을 Q 칸에 */
  await sleep(1500);
  await moveTo({ x: 640, y: 360 }, 1);
  await seg('book');
  await sleep(1500);                                        // 장 카드
  await tap('KeyK');
  await b.waitFor('!!document.querySelector("[data-sbslot=KeyQ]")', 3000, 30);
  await sleep(700);
  const R_QWER = `(function(){ var q = document.querySelector('[data-sbslot=KeyQ]'), r = document.querySelector('[data-sbslot=KeyR]'); if (!q || !r) return null; var a = q.getBoundingClientRect(), c = r.getBoundingClientRect(); return { x: a.left, y: a.top, w: c.right - a.left, h: Math.max(a.height, c.height) }; })()`;
  await hl('row', R_QWER, { label: '내가 고른 스킬 넷 = Q W E R', side: 'bottom', pad: 6 });
  await zoomOn(`(function(){ var r = ${R_QWER}; return r && { x: r.x, y: r.y + 120, w: r.w, h: r.h }; })()`, 1.3, 0.8);   // 칸 줄과 그 아래 카드 몇 줄이 같이 보이게
  await sleep(1300);
  await drag(await center('[data-sbcard=dash][data-drag]') || await center('[data-sbcard=dash]'), await center('[data-sbslot=KeyQ]'), 900);
  await unhl('row');
  await hl('q', R_SEL('[data-sbslot=KeyQ]'), { label: 'Q 칸에 끼우기', side: 'bottom', pad: 6 });
  await sleep(1800);
  await unhl('q'); zoomOff(0.6);
  await sleep(600);
  await tap('KeyK');
  await sleep(500);
  await end();

  /* 6. 섬에서 써 보기 (이상 현상에 R 장대비 · W 빗방울 폭탄 · 물총) */
  await D('(function(){ var me = H.me(), ms = H.mobs().filter(function (m) { return !m.dead; }); ms.sort(function (a, c) { return Math.hypot(a.x-me.x,a.z-me.z) - Math.hypot(c.x-me.x,c.z-me.z); }); var m = ms[0]; H.teleport(m.x - 5.5, m.z - 3.5); return m; })()');
  await sleep(300);
  await tap('Space', false); await sleep(600);
  const wheel = async (dy, n) => { for (let i = 0; i < n; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 360, deltaX: 0, deltaY: dy }); await sleep(60); } };
  await wheel(-120, 4); await sleep(900);
  await tap('Space', false); await sleep(700);
  await D('D.resetCooldowns()');
  await moveTo({ x: 640, y: 330 }, 1);
  await seg('try');
  await sleep(600);
  const near = async () => D('(function(){ var me = H.me(), ms = H.mobs().filter(function (m) { return !m.dead; }); ms.sort(function (a, c) { return Math.hypot(a.x-me.x,a.z-me.z) - Math.hypot(c.x-me.x,c.z-me.z); }); return ms[0] ? H.screen(ms[0].x, ms[0].z, 0) : null; })()');
  let t = await near(); if (t) { await moveTo(t, 450); await tap('KeyR'); await sleep(150); await click(t, 'left', 120); }
  await sleep(1600);
  await D('D.resetCooldowns()');
  t = await near(); if (t) { await moveTo(t, 380); await tap('KeyW'); await sleep(150); await click(t, 'left', 120); }
  await sleep(1300);
  t = await near(); if (t) { await click(t, 'right', 380); }
  await sleep(1500);
  await end();
  await wheel(120, 4); await sleep(500);

  /* ═══ 순환 ③ 4인 파티 월드 보스 토벌 ═══ */
  /* 7. 나무 터널 보스 포털 → 파티 찾기(빈자리 봇) → 입장 */
  await D('(function(){ var g = H.places.gate, z = H.places.zone; H.teleport(g.x + (g.x - z.x) * 0.5, g.z + (g.z - z.z) * 0.5); return true; })()');
  await sleep(300); await tap('Space', false); await sleep(1500);
  await moveTo({ x: 600, y: 420 }, 1);
  const gate = await D('H.places.gate');
  await seg('gate');
  await sleep(1300);                                        // 장 카드
  await hl('gate', R_PT(P_ISLAND(gate.x, gate.z, 1.6), 130, 190), { label: '보스 포털 · 나무 터널', side: 'right' });
  await sleep(1000);
  await click(await D(`H.screen(${gate.x}, ${gate.z}, 1)`), 'right', 600);
  await b.waitFor('DL.appDebug.step() === 5 && !!document.querySelector("[data-enter]")', 9000, 30);
  await unhl('gate');
  await hl('slots4', R_SEL('[data-slots]'), { label: '4인 파티 · 빈자리는 봇이 채워요', side: 'top', pad: 8 });
  await b.waitFor('document.querySelectorAll(".d-ps.in").length === 3 && !document.querySelector("[data-enter]").disabled', 9000, 50);
  await sleep(1500);
  await unhl('slots4');
  await clickSel('[data-enter]', 'left', 550);
  await b.waitFor('DL.appDebug.step() === 6 && !!DL.appDebug.raid()', 6000, 30);
  await end();

  /* 8. 토벌 오프닝(전부) */
  await b.eval('window.__recHide(true)');
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro()', 12000, 20);
  await seg('intro');
  await b.waitFor('!DL.appDebug.raid().inIntro()', 9000, 30);
  await b.waitFor('DL.appDebug.raid().state().phase === "fight"', 3000, 30);
  await sleep(700);
  await end();

  /* 9. 싸움: 둘레를 돌며 · 스킬 · 물총 + 섬 전체 HP(서버 공유) 강조 */
  await b.waitFor('DL.appDebug.raid().stats().models.chars >= 1', 10000, 100);
  bossFloor = 0.8; guardOn();
  await tap('KeyY', false);   // 카메라가 나를 따라가게
  await RD('(function(){ s.boss.idleT = 4; return true; })()');   // 처음 몇 초는 우리 쪽 공격부터
  await sleep(500);
  await b.eval('window.__recHide(false)');
  cur = { x: 760, y: 300 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await seg('fight');
  await play(2600);
  await hl('world', R_SEL('.rd-world'), { label: '섬 전체 HP = 서버 모두가 같이 깎는 HP', side: 'bottom', pad: 6 });
  await zoomOn(R_SEL('.rd-boss'), 1.55, 0.8);
  await play(3200);
  await unhl('world'); zoomOff(0.7);
  await play(2600);
  await peek('fight');
  await end();

  /* 10. 기믹 ① 바닥 공격 예고 — '바퀴 쿵쿵'(발밑 원) · 뒤의 둘은 내 발밑으로 → 걸어서 피함 */
  await RD('(function(){ window.__pw = {}; var P = DL.RaidCore.PATTERNS; Object.keys(P).forEach(function (k) { window.__pw[k] = P[k].weight; P[k].weight = k === "stomp" ? 3 : 0; }); s.boss.last = "charge"; s.teles.forEach(function (t) { t.done = true; }); s.teles = []; s.queue = []; s.boss.move = null; s.boss.idleT = 1.4; s.boss.act = { kind: "idle", until: 0 }; return true; })()');
  await seg('tele');
  await click(await bossScr(), 'right', 300);
  await b.waitFor('DL.appDebug.raid().stats().teles > 0', 6000, 20);
  await RD('(function(){ var P = DL.RaidCore.PATTERNS; Object.keys(window.__pw || {}).forEach(function (k) { P[k].weight = window.__pw[k]; }); s.queue.forEach(function (q) { if (q.stomp != null) q.who = s.players[0].i; }); return s.queue.length; })()');
  await hl('me', R_PT(P_ME_RAID, 110, 120, -30), { label: '빨간 예고 = 곧 쿵! 피해요', side: 'top', ring: false });
  await zoomOn(R_PT(P_ME_RAID, 10, 10), 1.3, 0.6);
  const tT = Date.now(); let fled = 0;
  while (Date.now() - tT < 3600) { if (await flee()) { fled++; if (fled === 1) await peek('tele'); await sleep(380); } else await sleep(90); }
  console.log('  바닥 공격 피함 ' + fled + '번');
  await unhl('me'); zoomOff(0.6);
  await play(2200);
  await end();

  /* 11. 기믹 ② 퀴즈 땅 (O · X) — 문제 카드 → 정답 칸으로 걸어감 */
  await hold();
  await sleep(400);
  await seg('quiz');
  await quizScene(0, '퀴즈 땅 — 정답 칸에 서야 버텨요');
  await unhl('qans');
  await sleep(2100);   // 정답! · 공격력 버프
  await end();

  /* 12. 기믹 ③ 2단계 변신 → 용암 굴 (처음부터 끝까지, 넓게) */
  await hold(); bossFloor = 0;
  await RD('G.zoom(30)');
  await RD('(function(){ var m = s.players[0], a = Math.atan2(m.x, m.z), r = Math.min(9, Math.hypot(m.x, m.z)); m.x = Math.sin(a) * r; m.z = Math.cos(a) * r; m.moveTo = null; return true; })()');
  await sleep(1200);
  await seg('transform');
  await sleep(400);
  await RD('G.force("transform")');
  await b.waitFor('!!DL.appDebug.raid().state().trans', 3000, 20);
  await zoomOn(R_PT(P_BOSS_RAID, 10, 10), 1.25, 0.7);
  await sleep(1300); zoomOff(0.9);
  await peek('trans-mid');
  await b.waitFor('!DL.appDebug.raid().state().trans', 9000, 30);
  bossFloor = 0.42;   // 2단계 퀴즈(35%)는 장면에서 연다
  await hold();
  await sleep(1700);
  await peek('trans-after');
  await end();

  /* 13. 기믹 ③ 용암 웅덩이 — 웅덩이 강조 → 밟았다가 빠져나옴(이 장면만 체력을 채우지 않음) */
  keepMe = false;
  const pool = await RD(`(function(){ var m = s.players[0], P = DL.RaidCore.CFG.lavaPools.filter(function (p) { return p.r >= 2; }).sort(function (a, c) { return Math.hypot(a.x-m.x,a.z-m.z) - Math.hypot(c.x-m.x,c.z-m.z); })[0];
    var d = Math.hypot(P.x, P.z) || 1, ux = -P.x / d, uz = -P.z / d; m.x = P.x + ux * (P.r + 1.6); m.z = P.z + uz * (P.r + 1.6); m.moveTo = null; m.hp = m.hpMax; return { x: P.x, z: P.z, r: P.r }; })()`);
  await RD('G.zoom(26)');
  await sleep(1100);
  await seg('lava');
  const poolR = await RD(`(function(){ var a = G.ground(${pool.x - pool.r}, ${pool.z}), c = G.ground(${pool.x + pool.r}, ${pool.z}), d = G.ground(${pool.x}, ${pool.z - pool.r}), e = G.ground(${pool.x}, ${pool.z + pool.r}); return Math.max(Math.hypot(c.x - a.x, c.y - a.y), Math.hypot(e.x - d.x, e.y - d.y)); })()`);
  await hl('pool', R_PT(P_RAID(`${pool.x}, ${pool.z}`), Math.round(poolR + 20), Math.round(poolR * 0.75 + 20)), { label: '용암 웅덩이 — 위에 서면 데어요', side: 'top', circle: true, ring: true });
  await zoomOn(R_PT(P_RAID(`${pool.x}, ${pool.z}`), 10, 10), 1.3, 0.7);
  await sleep(1300);
  await click(await gnd(pool.x, pool.z), 'right', 450);
  const inLava = `(function(){ var m = DL.appDebug.raid().state().players[0]; return Math.hypot(m.x - ${pool.x}, m.z - ${pool.z}) < ${pool.r} - 0.4; })()`;
  if (!(await b.waitFor(inLava, 1300, 30))) { await RD(`(function(){ var m = s.players[0]; m.moveTo = { x: ${pool.x}, z: ${pool.z} }; return true; })()`); await b.waitFor(inLava, 1500, 30); }
  await sleep(1500);
  await peek('lava');
  await click(await RD(`(function(){ var m = s.players[0], o = DL.RaidCore.outOfLava(s, m.x, m.z, 1.6); return G.ground(o.x, o.z); })()`), 'right', 300);
  await sleep(900);
  await unhl('pool'); zoomOff(0.7);
  keepMe = true;
  await release(0.8);
  await play(2200);
  await end();

  /* 14. 기믹 ② 2단계 퀴즈 땅 (보기 넷) */
  await hold();
  await RD('G.zoom(0)');
  await sleep(900);
  await seg('quiz4');
  await quizScene(1, '2단계 퀴즈 — 보기 넷');
  await unhl('qans');
  await sleep(1800);
  await end();

  /* 15. 마무리 → 이김 */
  bossFloor = 0;
  await release(1.5);
  await seg('finish');
  await play(2400, { noSkill: false });
  await RD('(function(){ s.quizDone[1] = true; s.boss.hp = Math.min(s.boss.hp, Math.round(s.boss.hpMax * 0.012)); s.boss.idleT = 99; s.boss.act = { kind: "hold", until: 1e9 }; return s.boss.hp; })()');
  await cdZero();
  { const p = await bossScr(); await moveTo(p, 300); await tap('KeyR'); await sleep(120); await click(p, 'left', 80); }
  await sleep(900);
  if (!(await RD('s.boss.hp <= 0 || s.phase !== "fight"'))) { await cdZero(); const p = await bossScr(); await moveTo(p, 250); await tap('KeyE'); await sleep(100); await click(p, 'left', 80); await sleep(900); }
  if (!(await RD('s.boss.hp <= 0 || s.phase !== "fight"'))) { await click(await bossScr(), 'right', 200); }
  await b.waitFor('!!DL.appDebug.loot() && DL.appDebug.loot().state() === "wait"', 15000, 50);
  await sleep(600);
  await end();
  guardOff();

  /* ═══ 순환 ④ 보상 · 강해지는 캐릭터 ═══ */
  /* 16. 보스 상자 → 롤롤이 헬멧이 머리에 */
  await seg('chest');
  await sleep(1300);                                        // 장 카드
  const cp = await RD('DL.Loot.toClient(G.scene(), new BABYLON.Vector3(0, 0.6, 0))');
  await hl('chest', R_PT(`DL.Loot.toClient(DL.appDebug.raid().scene(), new BABYLON.Vector3(0, 0.7, 0))`, 170, 150), { label: '보스 상자', side: 'top' });
  await sleep(700);
  await click(cp, 'left', 500);
  await b.waitFor('DL.appDebug.loot() && DL.appDebug.loot().state() === "open"', 2000, 20);
  await sleep(200);
  await unhl('chest');
  await end();
  await b.eval('window.__recHide(true)');
  await RD(`(function(){ var sc = G.scene(), V = BABYLON.Vector3, A = 0.75, d = 5.5, h = 3.0; sc.onBeforeRenderObservable.add(function () { var cam = sc.activeCamera, r = sc.getTransformNodeByName('ch0'); if (!cam || !r) return; r.computeWorldMatrix(true); var m = r.getAbsolutePosition(), ux = -m.x, uz = -m.z, ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; var rx = ux * Math.cos(A) - uz * Math.sin(A), rz = ux * Math.sin(A) + uz * Math.cos(A); cam.position.set(m.x + rx * d, h, m.z + rz * d); cam.setTarget(new V(m.x + ux * 0.3, 1.3, m.z + uz * 0.3)); }); return true; })()`);
  const P_HEAD = `(function(){ var G = DL.appDebug.raid(); if (!G) return null; var r = G.scene().getTransformNodeByName('ch0'); if (!r) return null; r.computeWorldMatrix(true); var m = r.getAbsolutePosition(); return DL.Loot.toClient(G.scene(), new BABYLON.Vector3(m.x, m.y + 2.15, m.z)); })()`;
  await seg('helmet');
  await b.waitFor('(function(){ var G = DL.appDebug.raid(), sc = G && G.scene(), r = sc && sc.getTransformNodeByName("ch0"); return !!(r && r.__dlCos && !r.__dlCos.dead && r.__dlCos.id === "rollo-helmet"); })()', 6000, 30);
  await hl('head', R_PT(P_HEAD, 300, 250), { label: '첫 토벌 보상 · 롤롤이 헬멧', side: 'right', circle: true });
  await sleep(2300);
  await peek('helmet');
  await end();

  /* 17. 결과 카드: 섬 전체 HP 줄어듦 → 레벨 업(스킬 · 체력) → 셀 +60 */
  await b.waitFor('DL.appDebug.step() === 7 && !!document.querySelector(".d-result")', 12000, 30);
  await seg('result');
  await zoomOn(R_SEL('.d-result'), 1.12, 0.9);
  await b.waitFor('document.querySelector("[data-rb1]") && document.querySelector("[data-rb1]").classList.contains("on")', 6000, 30);
  await hl('rhp', R_SEL('[data-rb1]'), { label: '섬 전체 HP가 줄었어요', side: 'top', pad: 6 });
  await b.waitFor('document.querySelector("[data-rb2]") && document.querySelector("[data-rb2]").classList.contains("on")', 6000, 30);
  await sleep(1200);
  await unhl('rhp');
  await b.waitFor('!document.querySelector("[data-lvup]").hidden', 6000, 30);
  await hl('rlv', R_SEL('[data-lvup]'), { label: '레벨 업 → 스킬 피해 · 체력 ↑', side: 'top', pad: 6 });
  await b.waitFor('!document.querySelector("[data-rew]").hidden', 6000, 30);
  await sleep(500);
  await unhl('rlv');
  await hl('rcell', R_SEL('[data-rcell]'), { label: '셀 → 도로버스 상점', side: 'top', pad: 6 });
  await sleep(2200);
  await unhl('rcell'); zoomOff(0.6);
  await sleep(500);
  await end();

  /* 18. 섬으로 → 우편함 → (끝 카드) */
  await b.eval('window.__recHide(false)');
  cur = { x: 640, y: 560 }; await b.eval(`window.__recCur(${cur.x}, ${cur.y})`);
  await clickSel('[data-rgo]', 'left', 200);
  await b.waitFor('DL.appDebug.step() === 7 && !document.querySelector(".d-ov.on")', 4000, 30);
  await sleep(1500);
  await seg('mail');
  await sleep(500);
  await clickSel('.lbar [data-mail]', 'left', 650);
  await b.waitFor('!!document.querySelector(".mail-list")', 3000, 30);
  await sleep(300);
  await hl('mail', R_SEL('.mail-list'), { label: '보상 편지는 우편함으로', side: 'left', pad: 4 });
  await sleep(2600);
  await end();

  }   // ONLY 가 아닐 때(처음부터 끝까지) 끝
  await b.send('Page.stopScreencast');
  await sleep(4000);   // 끝 화면을 더 머무는 동안(make-video END_HOLD)의 소리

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
    return { label: s.label, speed: s.speed, t0: s.t0, t1: s.t1, dur: fr.reduce((a, [, d]) => a + d, 0), frames: fr };
  });
  writeFileSync(join(OUT, 'timeline.json'), JSON.stringify({ size: [1920, 1080], css: [W, H], zooms, segs }, null, 1));
  // 소리: 녹음을 멈추고 두 줄(webm) · 시각 · 부름 기록을 남긴다
  try {
    const A = await b.eval(AUDIO_STOP);
    writeFileSync(join(OUT, 'music.webm'), Buffer.from(A.music, 'base64'));
    writeFileSync(join(OUT, 'sfx.webm'), Buffer.from(A.sfx, 'base64'));
    writeFileSync(join(OUT, 'audio.json'), JSON.stringify({ t0: A.t0, t1: A.t1, events: A.events, stats: A.stats }, null, 1));
    console.log('소리 녹음 ' + ((A.t1.music - A.t0.music) / 1000).toFixed(1) + 's · 부름 ' + A.events.length + '번 · ' + JSON.stringify(A.stats));
  } catch (e) { console.log('소리 저장 실패 ' + (e && e.message)); }
  let t = 0; segs.forEach((s) => { console.log(s.label.padEnd(10) + ' ' + t.toFixed(2) + ' → ' + (t + s.dur).toFixed(2)); t += s.dur; });
  console.log('합계 ' + t.toFixed(2) + 's');
  b.close(); srv.close();
}
