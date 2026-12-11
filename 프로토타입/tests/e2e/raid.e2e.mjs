// node 프로토타입/tests/e2e/raid.e2e.mjs [사진폴더] — 월드 보스 토벌 시험판(raid.html)을 크롬에서
// ⓪ 보스 등장 오프닝: 시작하면 오프닝(HUD 숨김 · 조작 안 받음 · 이름 카드) → Space 로 건너뛰기 → 싸움 · 조작 안내 10초
// ① 뜬다 · 시작 ② 우클릭한 자리로 걷는다(바로 출발 — 장면마다 재서 100ms 안 · 넘치지 않고 멈춤 · 왼쪽 클릭은 안 걷는다)
// ③ Q W E R = 겨누기 표시 → 왼쪽 클릭으로 스킬 → 보스 체력이 줄고 딜 숫자가 뜬다 · 우클릭 · Esc 취소 ④ D 구르기 · 카메라(가장자리 밀기 · Space 나에게 · Y 고정 · 마우스 가두기) ⑤ 우클릭 롤롤이 = 물총 계속
// ⑥ 새 명령 규칙(섬과 같다): 구르기 · 스킬은 공격 대상 · 쫓기를 끊는다 · 걷다가 스킬 = 그 자리에 선다 · 구르는 중 누른 스킬은 끝나고 나간다
// ⑦ 버그 다시 안 나게: 시험이 지운 범위 그림이 바닥에 남지 않음 · 딜 숫자 16개 넘게 안 쌓임 · 쓰러지면 흑백 · 조작 안 받음 · 창을 떠나면 멈춤
// ⑦' 보스 퀴즈 땅(문제 카드 · 바닥 글씨 · 정답 칸으로 걸어가면 산다 · 안 맞음) · 2단계 변신(땅속 용암 굴로 떨어짐 · 섬 풍경 꺼짐 · 반지름 13.5 · 안으로 밀림 · 용암 웅덩이) · 보기 넷 퀴즈
// ⑧ '시연: 넘기기' → 승리 → 결과 카드 · onEnd ⑨ 다시 도전 세 번 해도 창 이벤트 · 캔버스가 쌓이지 않음 ⑩ 시간 0 = 도망 결과 ⑪ 1440×900 겹침 없음 ⑫ 콘솔 오류 0.
// 모두 진짜 마우스 · 키 이벤트(CDP Input.*)로 — 사람이 할 수 있는 조작인지 본다. 바빌론은 CDN(인터넷 필요).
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
// 창 · 문서에 붙은 이벤트 듣개 수를 센다(다시 도전 · 다시 들어오기가 듣개를 남기는지)
await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `(function(){ var live = new Map(), n = 0, A = EventTarget.prototype.addEventListener, D = EventTarget.prototype.removeEventListener;
  function key(t, c) { return t + '|' + (typeof c === 'boolean' ? c : !!(c && c.capture)); }
  EventTarget.prototype.addEventListener = function (t, f, c) { if ((this === window || this === document) && f) { var s = live.get(f) || new Set(), k = key(t, c); if (!s.has(k)) { s.add(k); live.set(f, s); n++; } } return A.call(this, t, f, c); };
  EventTarget.prototype.removeEventListener = function (t, f, c) { if ((this === window || this === document) && f) { var s = live.get(f); if (s && s.delete(key(t, c))) n--; } return D.call(this, t, f, c); };
  window.__winListeners = function () { return n; };
  // 타이머마다 만든 곳(호출 줄 셋)을 같이 적는다 — 남은 타이머가 누구 것인지 실패 메시지에 바로 보이게
  var ST = window.setTimeout, CT = window.clearTimeout, SI = window.setInterval, CI = window.clearInterval, tos = new Map(), ivs = new Map();
  function where() { return String(new Error().stack || '').split(String.fromCharCode(10)).slice(3, 6).map(function (l) { return l.trim().replace(/^at /, '').replace(/[a-z]+:[^ )]*[/]/g, ''); }).join(' < '); }
  // 타이머마다 { 만든 곳 · 만든 때 · 걸어 둔 ms } — 끝난 때(gone)도 적어 '기다림 끝에서 몇 ms 더 살았나'를 잴 수 있게 (12/6 실패 메시지가 비어 나오던 것: 세기와 묻기 사이에 끝났다)
  var ST = window.setTimeout, CT = window.clearTimeout, SI = window.setInterval, CI = window.clearInterval, tos = new Map(), ivs = new Map(), gone = new Map();
  function where() { return String(new Error().stack || '').split(String.fromCharCode(10)).slice(3, 6).map(function (l) { return l.trim().replace(/^at /, '').replace(/[a-z]+:[^ )]*[/]/g, ''); }).join(' < '); }
  function rec(ms) { return { w: where(), t: performance.now(), ms: +ms || 0 }; }
  function end(map, id) { if (map.has(id)) { map.delete(id); gone.set(id, performance.now()); } }
  window.setTimeout = function (fn, ms) { var a = [].slice.call(arguments, 2), id = ST.call(window, function () { end(tos, id); if (typeof fn === 'function') fn.apply(this, a); }, ms); tos.set(id, rec(ms)); return id; };
  window.clearTimeout = function (id) { end(tos, id); return CT.call(window, id); };
  window.setInterval = function (fn, ms) { var id = SI.apply(window, arguments); ivs.set(id, rec(ms)); return id; };
  window.clearInterval = function (id) { end(ivs, id); return CI.call(window, id); };
  window.__liveTimers = function () { return tos.size + ivs.size; };
  function list() { var now = performance.now(), o = []; [['timeout', tos], ['interval', ivs]].forEach(function (k) { k[1].forEach(function (r, id) { o.push({ id: id, kind: k[0], where: r.w, age: Math.round(now - r.t), ms: r.ms }); }); }); return o; }
  window.__liveTimerWhere = function () { return list(); };
  // 세기와 어디서를 한 번에(사이에 끝나 빈 목록이 되지 않게) · 끝난 때 묻기
  window.__timerSnap = function () { return { n: tos.size + ivs.size, at: performance.now(), list: list() }; };
  window.__timerGone = function (id) { return gone.has(id) ? gone.get(id) : null; }; })();` });
const G = 'DL.raidDebug.game()';
const VK = { KeyQ: 81, KeyW: 87, KeyE: 69, KeyR: 82, KeyA: 65, KeyD: 68, KeyY: 89, Space: 32, Escape: 27 };
const key = async (code) => {
  const k = code === 'Space' ? ' ' : code === 'Escape' ? 'Escape' : code.slice(3).toLowerCase();
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: VK[code] }); await b.sleep(40);
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: VK[code] }); await b.sleep(60);
};
const mouse = async (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button) => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };
const aimOf = () => b.eval('(document.querySelector(".rd-canvas") || {}).getAttribute ? document.querySelector(".rd-canvas").getAttribute("data-aim") : null');
const orderOf = () => b.eval('document.querySelector(".rd-canvas").getAttribute("data-order")');
const at = (x, z) => b.eval(`${G}.ground(${x}, ${z})`);
const st = () => b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; return { phase: s.phase, t: s.t, me: [m.x, m.z], hp: s.boss.hp, hpMax: s.boss.hpMax, boss: [s.boss.x, s.boss.z], use: m.skillUse, dmg: m.damage, dodge: !!m.dodge || m.dodgeCd > 0, down: m.down, moveTo: m.moveTo }; })()`);
// 롤롤이가 시험 동안 공격도 걷기도 쉬게(범위 · 몸이 시험을 흔들지 않게 — act 를 멈춤으로) · 나를 보스 앞 6칸에 세운다
const calm = () => b.eval(`(function(){ var s = ${G}.state(); s.boss.idleT = 99; s.boss.move = null; s.boss.act = { kind: 'hold', until: 1e9 }; s.teles.forEach(function(t){ t.done = true; }); s.teles = []; s.queue = []; var m = s.players[0]; m.hp = m.hpMax; m.down = false; m.dodge = null; m.dash = null; m.dodgeCd = 0; var a = Math.atan2(m.x - s.boss.x, m.z - s.boss.z); m.x = s.boss.x + Math.sin(a) * 6; m.z = s.boss.z + Math.cos(a) * 6; if (DL.RaidCore.lavaOn(s)) { var o = DL.RaidCore.outOfLava(s, m.x, m.z, 1); m.x = o.x; m.z = o.z; } m.moveTo = null; Object.keys(m.cds).forEach(function (k) { m.cds[k] = 0; }); return true; })()`);
// 장면마다(requestAnimationFrame) 내 자리를 잰다 — 크롬 안에서 재야 CDP 왕복이 끼지 않는다
// 누른 순간(pointerdown · keydown)도 같은 시계로 적는다: window.__in = [시각, 종류]
const recStart = (n = 120) => b.eval(`(function(){ var g = ${G}; window.__tr = []; window.__in = []; var t0 = performance.now();
  if (!window.__inHook) { window.__inHook = true; ['pointerdown', 'keydown'].forEach(function (k) { window.addEventListener(k, function (e) { if (window.__in) window.__in.push([performance.now() - window.__t0, k + ':' + (e.code || e.button)]); }, true); }); }
  window.__t0 = t0; (function f(){ var m = g.state().players[0]; window.__tr.push([performance.now() - t0, m.x, m.z]); if (window.__tr.length < ${n}) requestAnimationFrame(f); })(); return true; })()`);
const visiblePanelsOverlap = () => b.eval(`(function(){ var sel = ['.rd-boss', '.rd-timer', '.rd-meter', '.rd-side', '.rd-me', '.rd-skills', '.rd-keys'], R = sel.map(function (s) { var e = document.querySelector(s); if (!e) return null; var r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).opacity !== '0' ? { s: s, r: r } : null; }).filter(Boolean), out = [];
  for (var i = 0; i < R.length; i++) for (var j = i + 1; j < R.length; j++) { var a = R[i].r, c = R[j].r; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push(R[i].s + '×' + R[j].s); }
  var box = document.querySelector('.rd').getBoundingClientRect(); R.forEach(function (x) { if (x.r.left < box.left - 1 || x.r.right > box.right + 1 || x.r.top < box.top - 1 || x.r.bottom > box.bottom + 1) out.push(x.s + ' 밖'); });
  return out; })()`);
try {
  await b.goto(PAGE);
  ok('토벌 판이 뜬다 (바빌론 · 시작 카드)', await b.waitFor('!!window.DL && !!DL.raidDebug && !!document.querySelector("[data-go]")', 25000));
  await b.sleep(1200);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-start.png'));
  const lis0 = await b.eval('window.__winListeners()');

  // ⓪ 보스 등장 오프닝
  await b.eval('document.querySelector("[data-go]").click(); true');
  await b.sleep(200);
  const in0 = await b.eval(`({ intro: ${G}.inIntro(), cls: document.querySelector('.rd').classList.contains('intro'), phase: ${G}.state().phase, q: ${G}.press('KeyQ') })`);
  ok('시작 → 보스 등장 오프닝 (HUD 숨김 · 싸움 전 · 조작 안 받음)', in0.intro && in0.cls && in0.phase === 'ready' && in0.q === 'off', JSON.stringify(in0));
  for (const [t, name] of [[1.1, 'rails'], [1.75, 'lamp'], [2.4, 'party'], [2.95, 'burst'], [3.8, 'roar'], [4.7, 'name']]) {
    await b.waitFor(`(${G}.stats().intro || 99) >= ${t}`, 8000, 15);
    if (SHOTS) await b.shot(join(SHOTS, 'raid-intro-' + name + '.png'));
  }
  const skipBtn = await b.eval(`(function(){ var r = document.querySelector('[data-introskip]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; })()`);
  const card = await b.eval(`({ on: document.querySelector('[data-namecard]').classList.contains('on'), text: document.querySelector('[data-namecard]').textContent, still: ${G}.inIntro() })`);
  ok('이름 카드 「롤롤이」 · 정비동에서 폭주한 코스터 차량 (회사 섬 지도 관리동 · 정비동)', card.on && /롤롤이/.test(card.text) && /정비동에서 폭주한 코스터 차량/.test(card.text) && card.still, card.text);
  await key('Space');
  await b.sleep(150);
  const in1 = await b.eval(`({ intro: ${G}.inIntro(), phase: ${G}.state().phase, keys: document.querySelector('.rd').classList.contains('keys-on'), card: document.querySelector('[data-namecard]').classList.contains('on'), dodge: !!${G}.state().players[0].dodge })`);
  ok('Space = 오프닝 건너뛰기 → 바로 싸움 · 조작 안내가 뜬다 (그 Space 는 구르기로 새지 않음)', !in1.intro && in1.phase === 'fight' && in1.keys && !in1.card && !in1.dodge, JSON.stringify(in1));
  await b.eval(`(function(){ ${G}.state().quizDone = [true, true]; return true; })()`);   // 봇이 깎다 75% 를 넘어도 퀴즈가 앞 시험을 흔들지 않게 — 퀴즈는 아래 ⑦' 에서 직접 연다
  await b.sleep(600);
  const skipGone = await b.eval(`(function(){ var e = document.querySelector('[data-introskip]'), hit = document.elementFromPoint(${skipBtn.x}, ${skipBtn.y}); return { display: getComputedStyle(e).display, hit: !!(hit && hit.closest('[data-introskip]')) }; })()`);
  ok('오프닝이 끝나면 건너뛰기 단추가 사라진다 (그 자리 클릭 · Tab 을 먹지 않음)', skipBtn.w > 0 && skipGone.display === 'none' && !skipGone.hit, JSON.stringify(skipGone));
  if (SHOTS) await b.shot(join(SHOTS, 'raid-fight-1280.png'));
  const ov1 = await visiblePanelsOverlap();
  ok('1280×720: 보스 막대 · 시간 · 딜 순위 · 파티 · 내 체력 · 스킬 칸 · 조작 안내가 겹치지 않는다', ov1.length === 0, ov1.join(', '));

  // ①' 카메라(롤 방식, 영균 12/3): 보통은 안 따라감 · 커서를 가장자리에 대면 화면만 민다 · Space 누르는 동안 나를 가운데 · Y = 따라가기 고정
  await b.eval('DL.MobaControls.noLock = true');
  await calm();
  const v0 = await b.eval(`${G}.view()`), cv0 = await st();
  ok('카메라: 싸움이 시작되면 풀린 카메라(free)', v0.mode === 'free', JSON.stringify(v0));
  const wgo = await at(cv0.me[0] + (v0.x - cv0.me[0]) * 0.8, cv0.me[1] + (v0.z - cv0.me[1]) * 0.8);   // 화면 가운데 쪽으로 걷는다(가장자리 HUD 를 피해서)
  await click(wgo, 'right'); await b.sleep(900);
  const v1 = await b.eval(`${G}.view()`), cv1 = await st();
  ok('카메라: 걸어가도 화면은 그 자리 (나만 움직임)', Math.hypot(cv1.me[0] - cv0.me[0], cv1.me[1] - cv0.me[1]) > 2 && Math.hypot(v1.x - v0.x, v1.z - v0.z) < 0.05, JSON.stringify({ wgo, me: cv0.me, walked: Math.hypot(cv1.me[0] - cv0.me[0], cv1.me[1] - cv0.me[1]).toFixed(1), cam: Math.hypot(v1.x - v0.x, v1.z - v0.z).toFixed(3) }));
  const cvs = await b.eval(`(function(){ var r = document.querySelector('.rd-canvas').getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; })()`);
  const lp0 = await at(v1.x, v1.z);
  await mouse('mouseMoved', cvs.l + 4, cvs.t + cvs.h / 2); await b.sleep(500);
  await mouse('mouseMoved', cvs.l + cvs.w / 2, cvs.t + cvs.h / 2);
  const v2 = await b.eval(`${G}.view()`), lp1 = await at(v1.x, v1.z);
  ok('카메라: 커서를 왼쪽 가장자리에 대면 화면이 왼쪽으로 밀린다 (보던 땅이 화면 오른쪽으로)', Math.hypot(v2.x - v1.x, v2.z - v1.z) > 3 && lp1.x - lp0.x > 100 && Math.abs(lp1.y - lp0.y) < 60, JSON.stringify({ moved: Math.hypot(v2.x - v1.x, v2.z - v1.z).toFixed(1), screenDx: Math.round(lp1.x - lp0.x), screenDy: Math.round(lp1.y - lp0.y) }));
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 }); await b.sleep(120);
  const vSp = await b.eval(`${G}.view()`), cSp = await st();
  await click(await at(cSp.me[0] - 3, cSp.me[1] + 3), 'right'); await b.sleep(500);
  const vSp2 = await b.eval(`${G}.view()`), cSp2 = await st();
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 }); await b.sleep(80);
  ok('카메라: Space 누르면 바로 나에게 · 누르는 동안은 걸어도 따라온다 · 구르지 않는다', vSp.mode === 'me' && Math.hypot(vSp.x - cSp.me[0], vSp.z - cSp.me[1]) < 0.3 && Math.hypot(vSp2.x - cSp2.me[0], vSp2.z - cSp2.me[1]) < 0.6 && !cSp.dodge, JSON.stringify({ mode: vSp.mode, off: Math.hypot(vSp.x - cSp.me[0], vSp.z - cSp.me[1]).toFixed(2), offWalk: Math.hypot(vSp2.x - cSp2.me[0], vSp2.z - cSp2.me[1]).toFixed(2) }));
  ok('카메라: Space 를 떼면 다시 풀린 카메라', (await b.eval(`${G}.view().mode`)) === 'free');
  await key('KeyY');
  const vY = await b.eval(`${G}.view().mode`); await key('KeyY');
  const vY2 = await b.eval(`${G}.view().mode`);
  ok('카메라: Y = 따라가기 고정 켜고 끄기', vY === 'auto' && vY2 === 'free', vY + ' → ' + vY2);
  // 마우스 가두기: 크롬이 허락하면 화면을 누를 때 가두고, 그린 커서는 화면 끝에서 멈춘다. 헤드리스가 안 주면 그렇다고만 적는다(그땐 가장자리 띠로 민다 — 위에서 잼)
  await b.eval('DL.MobaControls.noLock = false');
  await click({ x: cvs.l + cvs.w / 2, y: cvs.t + cvs.h / 2 }, 'right'); await b.sleep(300);
  const lk = await b.eval(`document.pointerLockElement === document.querySelector('.rd-canvas')`);
  if (lk) {
    for (let i = 0; i < 6; i++) await mouse('mouseMoved', cvs.l + cvs.w / 2 + 300 * (i + 1), cvs.t + cvs.h / 2);
    await b.sleep(150);
    const sc = await b.eval(`${G}.controls().screen()`), curOn = await b.eval(`[].some.call(document.body.children, function (e) { return e.getAttribute('aria-hidden') === 'true' && /translate/.test(e.style.transform) && e.style.display !== 'none'; })`);
    ok('마우스 가두기: 화면을 누르면 갇히고 그린 커서가 오른쪽 끝에서 멈춘다', sc.x >= cvs.w - 2 && sc.x <= cvs.w && curOn, JSON.stringify({ sc, curOn }));
    await b.eval('document.exitPointerLock(); true'); await b.sleep(100);
  } else console.log('  · 마우스 가두기: 헤드리스 크롬이 Pointer Lock 을 주지 않음 — 아래에서 갇힌 상태를 흉내 내 잰다');
  // 갇힌 상태 흉내(헤드리스용): pointerLockElement = 토벌 캔버스, 움직임은 movementX · Y 로만 온다
  const fake = await b.eval(`(async function(){
    var cv = document.querySelector('.rd-canvas'), c = ${G}.controls(), rc = cv.getBoundingClientRect(), out = {};
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: function () { return cv; } });
    var mv = function (dx, dy) { window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, movementX: dx, movementY: dy, clientX: 5, clientY: 5 })); };
    var frame = function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); };
    mv(-99999, 0); out.left = c.screen().x;
    mv(99999, 99999); out.right = c.screen(); out.w = rc.width; out.h = rc.height;
    var v0 = ${G}.view(); mv(-99999, -400); for (var i = 0; i < 20; i++) await frame(); var v1 = ${G}.view(); out.pan = Math.hypot(v1.x - v0.x, v1.z - v0.z);
    var cur = [].filter.call(document.body.children, function (e) { return e.getAttribute('aria-hidden') === 'true' && /translate/.test(e.style.transform); })[0];
    out.cursor = !!cur && cur.style.display !== 'none';
    // 그린 커서 아래의 화면 단추는 대신 눌린다 (게임은 그 클릭을 안 받음)
    var btn = document.createElement('button'); btn.textContent = '시험'; btn.style.cssText = 'position:fixed;left:' + (rc.left + rc.width / 2 - 40) + 'px;top:' + (rc.top + rc.height / 2 - 20) + 'px;width:80px;height:40px;z-index:99'; var hits = 0, ctx = 0; btn.onclick = function () { hits++; }; btn.oncontextmenu = function () { ctx++; }; document.body.appendChild(btn);
    mv(-99999, -99999); mv(Math.round(rc.width / 2), Math.round(rc.height / 2));
    var ord0 = cv.getAttribute('data-order');
    cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerId: 1 }));
    cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 2, pointerId: 1 }));
    out.hits = hits; out.ctx = ctx; out.orderSame = cv.getAttribute('data-order') === ord0; btn.remove();
    delete document.pointerLockElement; await frame(); out.cursorAfter = cur && cur.style.display;
    return out; })()`);
  ok('마우스 가두기(흉내): 커서가 화면 끝에서 멈추고 · 끝에 대면 화면이 밀리고 · 그린 커서가 보이고 · 화면 단추는 그린 커서로 눌린다(왼쪽 = click · 오른쪽 = contextmenu, 땅 명령으로 새지 않음)', fake.left === 0 && fake.right.x === fake.w - 1 && fake.right.y === fake.h - 1 && fake.pan > 2 && fake.cursor && fake.hits === 1 && fake.ctx === 1 && fake.orderSame && fake.cursorAfter === 'none', JSON.stringify(fake));
  await b.eval('DL.MobaControls.noLock = true');
  await key('KeyY');   // 아래 옛 시험은 따라가는 카메라에서 화면 자리를 잰다

  // ② 우클릭으로 걷기 — 왼쪽 클릭은 안 걷고, 우클릭은 바로(100ms 안) 출발해 그 자리에 딱 멈춘다
  // 길이 보스 몸을 스치지 않게: 보스는 가운데, 나는 보스에서 (+x, -z) 쪽 6칸 — 가는 쪽(+3.5, -3.5)이 보스에서 멀어진다
  await calm();
  await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; s.boss.x = 0; s.boss.z = 0; m.x = 4.24; m.z = -4.24; return true; })()`);
  await b.sleep(1800);   // 카메라가 새 자리를 다 따라온 뒤에 화면 자리를 잰다
  const s0 = await st();
  const goal = [s0.me[0] + 3.5, s0.me[1] - 3.5];
  let p = await at(goal[0], goal[1]);
  await click(p, 'left');
  await b.sleep(400);
  const sl = await st();
  ok('왼쪽 클릭만으로는 걷지 않는다', Math.hypot(sl.me[0] - s0.me[0], sl.me[1] - s0.me[1]) < 0.05);
  p = await at(goal[0], goal[1]);   // 누르기 바로 앞 화면으로 다시
  await mouse('mouseMoved', p.x, p.y);
  await recStart(140);
  await mouse('mousePressed', p.x, p.y, 'right');
  await b.sleep(50); await mouse('mouseReleased', p.x, p.y, 'right');
  await b.sleep(2100);
  const tr = await b.eval('window.__tr'), tPress = (await b.eval('window.__in.filter(function (x) { return x[1] === "pointerdown:2"; })[0] || [0]'))[0];
  const dist = (q) => Math.hypot(goal[0] - q[1], goal[1] - q[2]);
  const firstMove = tr.findIndex((q) => Math.hypot(q[1] - tr[0][1], q[2] - tr[0][2]) > 0.02);
  const lat = firstMove >= 0 ? tr[firstMove][0] - tPress : 1e9;
  const d0 = dist(tr[0]), dEnd = dist(tr[tr.length - 1]);
  let overshoot = 0; for (let i = 1; i < tr.length; i++) overshoot = Math.max(overshoot, dist(tr[i]) - dist(tr[i - 1]));
  ok('우클릭하면 바로 출발한다 (장면마다 재서 100ms 안)', firstMove >= 0 && lat < 100, Math.round(lat) + 'ms');
  const still = tr.slice(-6).every((q) => Math.hypot(q[1] - tr[tr.length - 1][1], q[2] - tr[tr.length - 1][2]) < 1e-6);
  ok('우클릭한 자리에 넘치지 않고 딱 멈춘다 (클릭 화소 오차 안)', dEnd < 0.25 && overshoot < 0.02 && still && d0 > 3, d0.toFixed(1) + ' → ' + dEnd.toFixed(2) + ' · 넘침 ' + overshoot.toFixed(3));
  ok('땅에 클릭 표시 · 마지막 명령 = 걷기', (await orderOf()) === 'move');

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
  ok('겨누는 중 우클릭 = 취소 + 걷기', !(await aimOf()) && !(await st()).use.bubble && (await orderOf()) === 'move');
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
  ok('딜 숫자가 튀어 오른다', pops >= 2, pops + '개');
  // 쿨타임 표시 = 진짜 쿨타임 (해일 24초: 칸의 숫자 · 그늘이 규칙의 남은 시간과 같다)
  const cdv = await b.eval(`(function(){ var m = ${G}.state().players[0], el = document.querySelector('[data-slot=tide]'); return { real: m.cds.tide, label: el.querySelector('.cdn').textContent, p: +getComputedStyle(el).getPropertyValue('--p') }; })()`);
  ok('쿨타임 숫자 · 그늘 = 규칙의 남은 쿨타임', cdv.real > 1 && Math.abs(+cdv.label - Math.ceil(cdv.real)) <= 1 && Math.abs(cdv.p - cdv.real / 24) < 0.05, JSON.stringify(cdv));

  // 겨누기 표시 = 실제 움직임: 바라보는 쪽(+z) 반대편 0.1m(발밑 뒤)를 겨누면 표시도 돌진도 앞으로 1m
  await calm();
  const sb = await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; s.boss.x = 9; s.boss.z = 9; m.x = -4; m.z = -6; m.face = 0; return { x: m.x, z: m.z }; })()`);
  await b.sleep(1800);   // 카메라가 새 자리를 다 따라온 뒤
  await key('KeyQ');
  const behind = await at(sb.x, sb.z - 0.1);   // 누르기 바로 앞 화면 자리
  await mouse('mouseMoved', behind.x, behind.y); await b.sleep(120);
  const ap = await b.eval(`${G}.controls().aimPoint()`);
  await key('KeyQ'); await b.sleep(500);
  const sb1 = await st();
  ok('겨누기 표시 = 실제 움직임: 발밑 뒤를 겨누면 표시 · 돌진 모두 바라보는 쪽으로 1m', ap && Math.abs(ap.x - sb.x) < 0.02 && Math.abs(ap.z - (sb.z + 1)) < 0.02 && Math.abs(ap.d - 1) < 1e-6 && Math.abs(sb1.me[0] - sb.x) < 0.03 && Math.abs(sb1.me[1] - (sb.z + 1)) < 0.03, JSON.stringify({ aim: ap && [ap.x.toFixed(2), ap.z.toFixed(2), ap.d], moved: sb1.me.map((v) => v.toFixed(2)) }));

  // ④ D 구르기 (Space 는 카메라)
  await calm();
  await key('KeyD');
  const s4 = await st();
  ok('D 로 구르기(쿨타임이 돈다)', s4.dodge);

  // ⑤ 우클릭 롤롤이 = 사거리까지 걸어가 물총을 계속 (다른 명령 전까지)
  await calm();
  await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; m.x = s.boss.x - 11; m.z = s.boss.z - 11; return true; })()`);   // 사거리 밖에서
  const before = await st();
  const bp3 = await at(before.boss[0], before.boss[1]);
  await click(bp3, 'right');
  await b.sleep(2200);
  const after = await st();
  ok('사거리 밖 롤롤이 우클릭 = 걸어가서 물총을 계속 쏜다', after.dmg > before.dmg && (after.use.basic || 0) - (before.use.basic || 0) >= 3 && (await orderOf()) === 'attack', '물총 ' + ((after.use.basic || 0) - (before.use.basic || 0)) + '발');

  // ⑥ 새 명령 규칙: 공격 중 구르기 → 공격 대상이 풀리고 다시 쫓지 않는다
  const sh0 = (await st()).use.basic || 0;
  const away = await at(after.me[0] - 4, after.me[1] - 4);
  await mouse('mouseMoved', away.x, away.y); await key('KeyD');
  await b.sleep(1200);
  const sAfterDodge = await st();
  ok('공격 중 구르기 = 새 명령: 공격 대상 · 쫓기를 끊는다 (다시 쫓아가 쏘지 않음)', (await orderOf()) === 'dodge' && (sAfterDodge.use.basic || 0) - sh0 <= 1 && !sAfterDodge.moveTo, '물총 +' + ((sAfterDodge.use.basic || 0) - sh0));
  // 걷다가 스킬 = 그 자리에 선다 (섬과 같은 규칙)
  await calm();
  const sw = await st();
  const far = await at(sw.me[0] - 5, sw.me[1] + 5), wpt = await at(sw.boss[0], sw.boss[1]);
  await click(far, 'right'); await b.sleep(250);
  await key('KeyW'); await click(wpt, 'left'); await b.sleep(250);
  const w1 = await st(); await b.sleep(500); const w2 = await st();
  ok('걷다가 스킬(W) = 그 자리에 서서 쓴다 (다시 걷지 않음)', w1.use.bubble >= 1 && Math.hypot(w2.me[0] - w1.me[0], w2.me[1] - w1.me[1]) < 0.01 && !w2.moveTo, JSON.stringify({ use: w1.use.bubble, moved: Math.hypot(w2.me[0] - w1.me[0], w2.me[1] - w1.me[1]).toFixed(3) }));
  // 구르는 중 누른 스킬은 끝나자마자 나간다(0.4초 기억)
  await calm();
  const sq = await st(), sqb = await at(sq.boss[0], sq.boss[1]);
  await mouse('mouseMoved', sqb.x, sqb.y);
  await key('KeyD'); await key('KeyQ'); await click(sqb, 'left');
  const pend = await b.eval(`({ p: ${G}.state().players[0].dodge ? 'dodging' : 'done' })`);
  await b.sleep(500);
  const sq2 = await st();
  ok('구르는 중 누른 Q 는 버려지지 않고 구르기가 끝나면 나간다', (sq2.use.dash || 0) === (sq.use.dash || 0) + 1, pend.p + ' · dash ' + (sq.use.dash || 0) + ' → ' + (sq2.use.dash || 0));

  // ⑦ 버그 다시 안 나게
  await b.eval(`(function(){ var s = ${G}.state(); s.boss.idleT = 0.05; s.boss.act = { kind: 'idle', until: 0 }; return true; })()`);
  await b.waitFor(`${G}.stats().teles > 0`, 6000, 50);
  await b.sleep(300);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-tele.png'));
  await calm(); await b.sleep(200);
  ok('규칙이 지운 바닥 범위 그림은 다음 장면에 같이 사라진다 (바닥에 붙어 남지 않음)', (await b.eval(`${G}.stats().teles`)) === 0);
  // 딜 숫자 홍수: 친구 셋이 마구 때려도 화면 숫자는 16개를 넘지 않는다
  await b.eval(`(function(){ var s = ${G}.state(); s.players.forEach(function (p) { if (!p.me) { p.cds = { basic: 0, dash: 0, bubble: 0, whirl: 0, tide: 0 }; p.ai.aggro = 1; } }); return true; })()`);
  let maxPops = 0; for (let i = 0; i < 20; i++) { maxPops = Math.max(maxPops, await b.eval(`${G}.stats().pops`)); await b.sleep(80); }
  ok('딜 숫자가 화면을 덮지 않는다 (동시에 16개 이하 · 친구 숫자는 모아서)', maxPops <= 16, '최대 ' + maxPops + '개');
  // 쓰러짐: 흑백 + 가운데 판, 조작은 안 받는다
  await calm();
  await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; m.hp = 0; m.down = true; m.downT = 4; s.players.forEach(function (p) { if (!p.me) p.bot = false; }); return true; })()`);
  await b.sleep(250);
  const dn = await b.eval(`({ cls: document.querySelector('.rd').classList.contains('me-down'), panel: !document.querySelector('[data-down]').hidden && /쓰러졌어요/.test(document.querySelector('[data-down]').textContent), q: ${G}.press('KeyQ'), aim: document.querySelector('.rd-canvas').getAttribute('data-aim') })`);
  const dme0 = await st(); await click(await at(dme0.me[0] + 3, dme0.me[1]), 'right'); await b.sleep(300); const dme1 = await st();
  if (SHOTS) await b.shot(join(SHOTS, 'raid-down.png'));
  ok('쓰러지면 화면이 흑백 · 가운데에 쓰러짐 판 · 스킬 · 걷기를 안 받는다', dn.cls && dn.panel && dn.q === 'off' && !dn.aim && Math.hypot(dme1.me[0] - dme0.me[0], dme1.me[1] - dme0.me[1]) < 0.01, JSON.stringify(dn));
  await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; m.downT = 0.01; s.players.forEach(function (p) { if (!p.me) p.bot = true; }); return true; })()`);
  await b.sleep(400);
  ok('다시 일어나면 흑백이 풀린다', !(await b.eval(`document.querySelector('.rd').classList.contains('me-down')`)) && !(await st()).down);
  // 창을 떠나면 멈춤 → 클릭하면 이어서
  await calm();
  await b.eval('window.dispatchEvent(new Event("blur")); true');
  const tp0 = (await st()).t; await b.sleep(500); const tp1 = (await st()).t;
  const pauseShown = await b.eval('!document.querySelector("[data-pause]").hidden');
  if (SHOTS) await b.shot(join(SHOTS, 'raid-pause.png'));
  await click(await at(0, 0), 'left'); await b.sleep(300);
  const tp2 = (await st()).t;
  ok('창을 떠나면 싸움이 멈추고(시간이 안 감) · 클릭하면 이어서', pauseShown && tp1 === tp0 && tp2 > tp1 && !(await b.eval('DL.raidDebug.game().stats().paused')), tp0.toFixed(2) + ' → ' + tp1.toFixed(2) + ' → ' + tp2.toFixed(2));
  // ⑦' 보스 퀴즈 땅 · 2단계 변신 (기획/31): 문제 카드 · 바닥 글씨 · 정답 칸으로 걸어가면 산다 · 변신 = 어두워짐 · 반지름 13.5 · 바깥 사람은 안으로
  await calm();
  const env0 = await b.eval(`${G}.quizView()`);
  await b.eval(`DL.raidDebug.quiz(0)`);
  ok('퀴즈 1(O · X): 위 가운데 문제 카드 · 바닥 글씨 둘이 화면 안 · 카드는 클릭을 막지 않음', await b.waitFor(`${G}.quizView().on && ${G}.quizView().labels.length === 2`, 4000));
  await b.sleep(700);   // 카메라가 경기장 전체로 물러날 때까지
  const qv = await b.eval(`(function(){ var v = ${G}.quizView(), s = ${G}.state(), Q = DL.RaidCore.quizBank()[s.quiz.q], c = document.querySelector('.rd-canvas').getBoundingClientRect(), sk = document.querySelector('.rd-skills').getBoundingClientRect();
    return { v: v, want: Q.q, a: Q.a, c: s.quiz.c, n: s.quiz.n, inView: v.labels.every(function (l) { return l.x > c.left && l.x < c.right && l.y > v.card.bottom && l.y < sk.top; }), bossBar: getComputedStyle(document.querySelector('.rd-boss')).opacity }; })()`);
  ok('문제 카드 글 = 문제 은행의 그 번호 글 · 바닥 글씨 = O · X · 카드 아래 · 스킬 칸 위 · 보스 막대는 잠깐 숨김', qv.v.text === qv.want && qv.v.labels.map((l) => l.text).join('') === 'OX' && qv.inView && qv.v.card.pe === 'none' && qv.bossBar === '0', JSON.stringify({ text: qv.v.text, labels: qv.v.labels, card: qv.v.card, bossBar: qv.bossBar }));
  if (SHOTS) await b.shot(join(SHOTS, 'raid-quiz-ox.png'));
  // 정답 칸으로 걸어간다(우클릭) — 내가 있는 쪽 반의 정답 자리
  const qgoal = await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0], p = DL.RaidCore.quizSpot(2, s.quiz.c, 5.5); return { x: p.x, z: p.z, scr: ${G}.ground(p.x, p.z), from: [m.x, m.z] }; })()`);
  await click(qgoal.scr, 'right');
  await b.waitFor(`(function(){ var m = ${G}.state().players[0]; return Math.hypot(m.x - ${qgoal.x}, m.z - ${qgoal.z}) < 0.6; })()`, 5000);
  const hpQ0 = await b.eval(`${G}.state().boss.hp`);
  await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; m.cds.basic = 0; return true; })()`);
  await click(await b.eval(`${G}.ground(${G}.state().boss.x, ${G}.state().boss.z)`), 'right');   // 롤롤이를 우클릭 = 물총 — 퀴즈 동안은 안 맞는다
  await b.sleep(600);
  await click(qgoal.scr, 'right');   // 다시 정답 자리로(물총을 쏘러 다가갔으면)
  const hpQ1 = await b.eval(`${G}.state().boss.hp`);
  ok('퀴즈 동안 롤롤이는 안 맞는다 (물총을 쏴도 체력 그대로)', hpQ1 === hpQ0, hpQ0 + ' → ' + hpQ1);
  await b.waitFor(`!${G}.state().quiz`, 12000, 100);
  await b.sleep(250);
  const qr = await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0], v = ${G}.quizView(); return { down: m.down, buff: m.buffT, res: v.res, hint: v.hint, badge: !document.querySelector('[data-buff]').hidden, zone: DL.RaidCore.quizZone(2, m.x, m.z) }; })()`);
  ok('정답 칸에 서 있으면 산다 · "정답!" · 결과 카드 "정답은 …" · 공격력 ×1.2 버프 표시', !qr.down && qr.buff > 8 && qr.res && /정답은/.test(qr.hint) && qr.badge && qr.zone === qv.c, JSON.stringify(qr));
  if (SHOTS) await b.shot(join(SHOTS, 'raid-quiz-ox-result.png'));
  await b.sleep(2600);
  ok('결과 카드가 사라지면 보스 막대가 돌아온다', (await b.eval(`getComputedStyle(document.querySelector('.rd-boss')).opacity`)) === '1' && !(await b.eval(`${G}.quizView().on`)));

  // 2단계 변신: 나를 가장자리(14.2)에 세워 두고
  await calm();
  await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0], a = Math.atan2(m.x, m.z); m.x = Math.sin(a) * 14.2; m.z = Math.cos(a) * 14.2; m.moveTo = null; return true; })()`);
  const hpMe0 = await b.eval(`${G}.state().players[0].hp`);
  await b.eval(`DL.raidDebug.transform()`);
  await b.waitFor(`!!${G}.state().trans`, 3000, 30);
  await b.sleep(650);
  const tm = await b.eval(`(function(){ var v = ${G}.quizView(), s = ${G}.state(); return { dusk: v.dusk, arenaR: s.arenaR, trans: !!s.trans, phase: s.boss.phase, cave: v.cave }; })()`);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-transform-mid.png'));
  ok('변신 시작: 2단계 · 경기장이 어두워지는 중 · 경고 동안은 반지름 그대로 · 아직 섬 위', tm.trans && tm.phase === 2 && tm.dusk > 0.2 && tm.arenaR === 15 && !tm.cave.on && tm.cave.island === 0, JSON.stringify(tm));
  // 쑥 떨어지는 중(변신 약 0.4 ~ 0.85): 섬 풍경이 위로 빠져나가고 굴 벽이 스친다
  await b.waitFor(`(function(){ var s = ${G}.state(); return !!s.trans && s.t - s.trans.t0 > DL.RaidCore.CFG.transformTime * 0.62; })()`, 4000, 20);
  const tf = await b.eval(`(function(){ var v = ${G}.quizView(), sh = ${G}.scene().getMeshByName('caveShaft'), up = ${G}.scene().getTransformNodeByName('isleUp'); return { cave: v.cave, shaft: !!sh && sh.isEnabled(), lift: up ? +up.position.y.toFixed(1) : -1 }; })()`);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-transform-fall.png'));
  ok('떨어지는 중: 섬 풍경을 한 노드로 모아 위로 올려 보냄 · 바위 굴 벽이 보임 · 아직 용암 굴 전 · 바닥 풀밭은 꺼짐', tf.cave.island > 10 && tf.lift > 5 && tf.shaft && !tf.cave.on && !tf.cave.grass, JSON.stringify(tf));
  await b.waitFor(`!${G}.state().trans`, 6000, 30);
  const tp = await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; return { r: Math.hypot(m.x, m.z), hp: m.hp }; })()`);   // 끝난 바로 그때(롤롤이가 다시 공격하기 전)
  await b.sleep(900);
  const ta = { v: await b.eval(`${G}.quizView()`), r: tp.r, hp: tp.hp };
  ok('변신 뒤: 반지름 13.5 · 가장자리에 있던 나는 피해 없이 안으로 밀림 · 장면이 바뀜(빛 · 붉은 안개) · 롤롤이가 커지고 모습이 바뀜', ta.v.arenaR === 13.5 && ta.r <= 12.9 + 1e-6 && ta.hp === hpMe0 && ta.v.dusk === 1 && ta.v.hemi < env0.hemi * 0.7 && ta.v.fog !== env0.fog && ta.v.transformed && ta.v.bossScale > 1.1,
    JSON.stringify({ r: ta.r, hp: [hpMe0, ta.hp], dusk: ta.v.dusk, hemi: [env0.hemi, ta.v.hemi], fog: [env0.fog, ta.v.fog], scale: ta.v.bossScale }));
  const cv = ta.v.cave;
  ok('용암 굴: 용암 바다 · 먼 바위 벽 · 기둥 · 불씨 · 용암 웅덩이가 보이고 바닥은 현무암', cv.on && cv.sea && cv.walls && cv.rocks && cv.embers && cv.pools && cv.floor, JSON.stringify(cv));
  ok('섬 풍경(나무 · 레일 · 울타리 · 관객 · 등불 · 먼 관람차 · 풀밭)은 꺼지고 경기장 밖에 남은 섬 메시 0', cv.island > 10 && cv.islandOn === 0 && !cv.grass && cv.strayN === 0, JSON.stringify(cv));
  const mmv = await b.eval(`${G}.minimap().drawn()`);
  ok('작은 지도도 용암 굴: 줄어든 원(13.5) · 웅덩이가 그려짐', mmv.r === 13.5 && mmv.pools === (await b.eval(`DL.RaidCore.CFG.lavaPools.length`)), JSON.stringify({ r: mmv.r, pools: mmv.pools }));
  // 웅덩이에 걸어 들어가면 데인다(내 발밑 치익 · 작은 숫자) — 규칙은 raid-core, 여기는 그림이 같이 가는지만
  const burn = await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0], L = DL.RaidCore.CFG.lavaPools[0], hp = m.hp; m.x = L.x; m.z = L.z; m.moveTo = null; m.invulnT = 0; return hp; })()`);
  await b.sleep(700);
  const burned = await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0], o = DL.RaidCore.outOfLava(s, m.x, m.z, 1); var hp = m.hp; m.x = o.x; m.z = o.z; return { hp: hp, down: m.down }; })()`);
  ok('용암 웅덩이에 서면 HP 가 준다', burned.hp < burn || burned.down, JSON.stringify({ before: burn, after: burned }));
  await b.eval(`${G}.zoom(34)`); await b.sleep(900);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-transform-after.png'));
  await b.eval(`${G}.zoom(0)`);

  // 퀴즈 2(보기 넷): 네 귀퉁이 · 바닥 글씨 넷 — 어두워진 2단계에서도 읽히게
  await calm();
  await b.eval(`DL.raidDebug.quiz(1)`);
  await b.waitFor(`${G}.quizView().on && ${G}.quizView().labels.length === 4`, 4000);
  await b.sleep(900);
  const q4 = await b.eval(`(function(){ var v = ${G}.quizView(), s = ${G}.state(), Q = DL.RaidCore.quizBank()[s.quiz.q], c = document.querySelector('.rd-canvas').getBoundingClientRect(), sk = document.querySelector('.rd-skills').getBoundingClientRect();
    return { text: v.text, want: Q.q, labels: v.labels.map(function (l) { return l.text; }), a: Q.a, inView: v.labels.every(function (l) { return l.x > c.left + 40 && l.x < c.right - 40 && l.y > v.card.bottom + 10 && l.y < sk.top - 10; }), chips: document.querySelectorAll('[data-qans] span').length }; })()`);
  ok('퀴즈 2(보기 넷): 카드 글 · 보기 넷 칩 · 바닥 글씨 넷 = 문제 은행 · 모두 화면 안', q4.text === q4.want && q4.labels.join('|') === q4.a.join('|') && q4.chips === 4 && q4.inView, JSON.stringify(q4));
  if (SHOTS) await b.shot(join(SHOTS, 'raid-quiz-four.png'));
  await b.waitFor(`!${G}.state().quiz`, 14000, 100);
  await b.sleep(400);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-quiz-four-result.png'));
  await b.sleep(2400);
  await b.eval(`(function(){ var s = ${G}.state(); s.players.forEach(function (p) { if (p.down) { p.downT = 0.01; } }); return true; })()`);
  await b.sleep(300);

  // 2단계 화면(약점 · 기절 게이지)
  await b.eval(`(function(){ var s = ${G}.state(); s.boss.hp = Math.floor(s.boss.hpMax * 0.45); s.boss.phase = 2; s.boss.weak = true; s.boss.stagger = 0.6; s.boss.idleT = 0.4; s.boss.act = { kind: 'idle', until: 0 }; return true; })()`);
  await b.sleep(900);
  const ph2 = await b.eval(`({ chip: document.querySelector('.rd-phase').textContent, stag: document.querySelector('[data-stag]').className })`);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-phase2.png'));
  ok('2단계: 단계 표시 · 기절 게이지가 켜진다', /2단계/.test(ph2.chip) && /\bon\b/.test(ph2.stag), JSON.stringify(ph2));

  // ⑧ 넘기기 → 승리 → 결과 카드 · onEnd
  await b.eval('document.querySelector("[data-skip]").click(); true');
  const cardOk = await b.waitFor('!!document.querySelector("[data-again]")', 20000, 200);
  const res = await b.eval('window.__raidResult || null');
  const cardText = await b.eval('(document.querySelector(".rd-myd b") || {}).textContent || ""');
  ok('넘기기 → 승리 → 결과 카드에 내 딜', cardOk && res && res.cleared === true && cardText.replace(/,/g, '') === String(res.damage), cardText + ' · ' + (res && JSON.stringify({ damage: res.damage, partyDamage: res.partyDamage, seconds: res.seconds })));
  ok('onEnd 결과 = 계약 모양 { damage, partyDamage, seconds, cleared, skillUse }', !!res && ['damage', 'partyDamage', 'seconds', 'cleared', 'skillUse'].every((k) => k in res) && res.partyDamage >= res.damage && res.skillUse.tide === 1);
  await b.sleep(1400);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-result.png'));

  // ⑨ 다시 도전 세 번: 창 · 문서 듣개 · 캔버스 · 장면 물건이 쌓이지 않는다
  // 타이머 수는 '가라앉은 때'끼리 견준다(12/5 부하 때 0 → 1 의 원인 = 바빌론이 셰이더 컴파일을 16ms 마다 묻는 interval(Effect._checkIsReady).
  // 다시 도전마다 새 엔진이 셰이더를 다시 짓고, 부하가 크면 결과 카드 300ms 뒤에도 하나가 아직 짓는 중이었다 — 112ms 뒤 스스로 끝남, 샌 것 아님).
  // 새는 타이머는 끝나지 않으니 기다려도 줄지 않는다 → 정해진 시간 안에 기준까지 내려오는지로 가른다(재는 때가 달라 흔들리지 않게)
  const settledTimers = async (limit) => {
    if (limit == null) { let last = -1, same = 0; for (let i = 0; i < 80 && same < 6; i++) { const n = await b.eval('window.__liveTimers()'); same = n === last ? same + 1 : 0; last = n; await b.sleep(100); } return { n: last, list: [] }; }
    await b.waitFor(`window.__liveTimers() <= ${limit}`, 10000, 100);
    return b.eval('window.__timerSnap()');   // 10초 기다림 끝의 수와 '누가 만들었나'를 한 번에
  };
  // 물건 수도 같은 까닭으로 스킬 그림이 다 사라진 뒤끼리 견준다(models.e2e 12/5 와 같은 흔들림)
  const fxQuiet = () => b.waitFor(`${G}.stats().effects === 0`, 10000, 100);
  await fxQuiet();
  const lisA = await b.eval('window.__winListeners()'), meshA = await b.eval(`${G}.stats().meshes`), timA = (await settledTimers()).n;
  const oldInfo = [];
  for (let i = 0; i < 3; i++) {
    await b.eval(`(function(){ var g = ${G}; window.__old = g.inner(); window.__oldScene = g.scene(); window.__oldEngine = g.scene().getEngine(); window.__oldCanvas = document.querySelector('.rd-canvas'); window.__oldTimers = window.__old.timers(); return true; })()`);
    await b.eval('document.querySelector("[data-again]").click(); true');
    oldInfo.push(await b.eval(`({ before: window.__oldTimers, after: window.__old.timers(), scene: window.__oldScene.isDisposed === true, engine: window.__oldEngine.isDisposed === true || window.__oldEngine._isDisposed === true, canvas: !window.__oldCanvas.isConnected, same: window.__old === ${G}.inner() })`));
    await b.waitFor(`${G}.state().phase === 'fight'`, 6000, 100);
    if (i === 0) ok('다시 도전 = 오프닝 없이 바로 싸움', !(await b.eval(`${G}.inIntro()`)));
    if (i === 1) {   // Codex 12/5 G6: 경기장이 준 뒤(1.2초~ · 내려앉기 전) 변신 도중 넘기면 — 규칙이 용암을 켜는 그 순간 그림도 용암 굴(안 보이는 용암에 데지 않게)
      await b.eval(`${G}.force('transform')`);
      await b.waitFor(`(function(){ var s = ${G}.state(); return !!s.trans && s.trans.shrunk && s.t - s.trans.t0 > 1.33; })()`, 5000, 20);
      const sk = await b.eval(`(function(){ var s = ${G}.state(), before = ${G}.quizView().cave.on; ${G}.skip(); return { before: before, lava: DL.RaidCore.lavaOn(s), cave: ${G}.quizView().cave.on }; })()`);
      await b.sleep(150);
      const sk2 = await b.eval(`(function(){ var c = ${G}.quizView().cave; return { on: c.on, islandOn: c.islandOn, sea: c.sea, crack: ${G}.scene().meshes.filter(function (m) { return m.name === 'crack' && !m.isDisposed(); }).length }; })()`);
      ok('변신 도중(경기장이 준 뒤) 넘기기 = 그 자리에서 용암 굴 · 섬 풍경 꺼짐 · 금 메시 두 겹 아님 (규칙 용암과 그림이 같은 때, Codex 12/5 G6)', !sk.before && sk.lava && sk.cave && sk2.on && sk2.islandOn === 0 && sk2.sea && sk2.crack === 2, JSON.stringify({ sk, sk2 }));
    } else await b.sleep(300);
    await b.eval(`${G}.skip(); true`);
    await b.waitFor('!!document.querySelector("[data-again]")', 8000, 100);
  }
  ok('다시 도전 = 옛 판의 장면 · 엔진이 버려지고 캔버스가 빠지고, 걸어 둔 타이머가 0 이 된다', oldInfo.every((x) => x.scene && x.engine && x.canvas && x.after === 0 && !x.same), JSON.stringify(oldInfo));
  const snapB = await settledTimers(timA), timB = snapB.n;
  let why = '';
  if (timB > timA) {   // 진단만(판정은 위에서 끝남): 남은 타이머마다 만든 곳 · 나이 · 걸어 둔 ms, 그리고 10초 기다림 끝에서 몇 ms 더 살았나(5초 안에 끝나면)
    const ids = snapB.list.map((x) => x.id);
    await b.waitFor(`${JSON.stringify(ids)}.every(function (id) { return window.__timerGone(id) != null; })`, 5000, 50);
    const past = await b.eval(`${JSON.stringify(ids)}.map(function (id) { var g = window.__timerGone(id); return g == null ? '5000ms 넘게 살아 있음' : Math.round(g - ${snapB.at}) + 'ms 더 살았음'; })`);
    why = ' · 남은 것: ' + JSON.stringify(snapB.list.map((x, i) => Object.assign({}, x, { past: past[i] })));
  }
  ok('다시 도전 세 번 뒤 살아 있는 타이머가 늘지 않는다 (같은 결과 카드 상태 · 가라앉은 뒤끼리)', timB <= timA, timA + ' → ' + timB + why);
  await fxQuiet();
  const lisB = await b.eval('window.__winListeners()'), meshB = await b.eval(`${G}.stats().meshes`), canv = await b.eval('document.querySelectorAll("canvas:not(.mm-cv)").length'), mmc = await b.eval('document.querySelectorAll(".mm-cv").length');   // 작은 지도(minimap.js)의 2D 캔버스는 따로 센다
  ok('다시 도전 세 번 해도 창 · 문서 듣개 · 캔버스 · 장면 물건이 쌓이지 않는다', lisB === lisA && canv === 1 && mmc <= 1 && Math.abs(meshB - meshA) < 40, '듣개 ' + lis0 + ' / ' + lisA + ' → ' + lisB + ' · 캔버스 ' + canv + ' · 지도 ' + mmc + ' · 물건 ' + meshA + ' → ' + meshB);

  // 오프닝 중에 창을 떠나면(blur) → 오프닝이 끝나도 싸움은 멈춘 채로 시작, 돌아와 클릭하면 이어서
  await b.eval('(function(){ var box = document.getElementById("raid"); DL.raidDebug.game().destroy(); window.__g5 = DL.Raid.mount(box, { autostart: true, seed: 3 }); return true; })()');
  await b.sleep(700);
  const inI = await b.eval('window.__g5.inIntro()');
  await b.eval('window.dispatchEvent(new Event("blur")); true');
  await b.waitFor('window.__g5.state().phase === "fight"', 9000, 100);
  const c0 = await b.eval('({ t: window.__g5.state().t, paused: window.__g5.stats().paused, overlay: !document.querySelector("[data-pause]").hidden })');
  await b.sleep(600);
  const c1 = await b.eval('window.__g5.state().t');
  if (SHOTS) await b.shot(join(SHOTS, 'raid-intro-blur-paused.png'));
  const cBox = await b.eval('(function(){ var r = document.querySelector(".rd").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()');
  await click(cBox, 'left'); await b.sleep(400);
  const c2 = await b.eval('window.__g5.state().t');
  ok('오프닝 중에 창을 떠나면 싸움이 멈춘 채로 시작한다 (뒤에서 혼자 싸우지 않음) · 클릭하면 이어서', inI && c0.paused && c0.overlay && c1 === c0.t && c2 > c1, JSON.stringify({ inI, c0, c1, c2 }));
  await b.eval('window.__g5.destroy(); true');

  // ⑩ 시간 0 = 도망 결과(시간 끝) · 타이머 0:00
  await b.eval('(function(){ var box = document.getElementById("raid"); DL.raidDebug.game().destroy(); window.__raidResult = null; window.__g3 = DL.Raid.mount(box, { autostart: true, intro: false, seed: 9, onEnd: function (r) { window.__raidResult = r; } }); return true; })()');
  await b.sleep(500);
  await b.eval('(function(){ var s = window.__g3.state(); s.t = DL.RaidCore.CFG.timeMax - 0.05; return true; })()');
  await b.waitFor('!!window.__raidResult', 6000, 100);
  const tu = await b.eval(`({ r: window.__raidResult, timer: document.querySelector('[data-timer]').textContent, eyebrow: (document.querySelector('.rd-eyebrow') || {}).textContent })`);
  ok('3분이 다 되면 = 도망(cleared false) 결과 · 타이머 0:00 · 결과 카드 "시간 끝"', tu.r && tu.r.cleared === false && tu.timer === '0:00' && /시간 끝/.test(tu.eyebrow || ''), JSON.stringify({ cleared: tu.r && tu.r.cleared, timer: tu.timer, eyebrow: tu.eyebrow }));
  if (SHOTS) await b.shot(join(SHOTS, 'raid-timeup.png'));
  // 잠긴 스킬: 다시 띄워(destroy → mount) 물살 돌진만 연 아이 — 나머지 칸은 잠김 · 과제 안내, 눌러도 안 나간다
  await b.eval('(function(){ var box = document.getElementById("raid"); window.__g3.destroy(); window.__g2 = DL.Raid.mount(box, { player: { name: "나", level: 3, skills: { dash: { level: 2 } } }, autostart: true, intro: false }); return true; })()');
  await b.sleep(900);
  const locked = await b.eval('["bubble","whirl","tide"].every(function (id) { var e = document.querySelector("[data-slot=" + id + "]"); return e.classList.contains("locked") && /롤러코스터 점검대/.test(e.textContent); }) && !document.querySelector("[data-slot=dash]").classList.contains("locked")');
  await key('KeyW');
  const aimW = await aimOf();
  const nope = await b.eval('document.querySelector("[data-slot=bubble]").classList.contains("nope")');
  ok('잠긴 스킬 칸은 회색 + "롤러코스터 점검대"(안 가져온 칸 — 앱에선 물 넷이 처음부터 열림) · W 를 눌러도 겨누기가 안 열린다 (다시 띄우기도 된다)', locked && !aimW && nope, 'W → ' + aimW + ' · 흔들림 ' + nope);
  if (SHOTS) await b.shot(join(SHOTS, 'raid-locked.png'));

  // ⑪ 1440×900: 겹침 없음
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await b.eval('(function(){ var box = document.getElementById("raid"); window.__g2.destroy(); window.__g4 = DL.Raid.mount(box, { autostart: true, intro: false, seed: 5 }); return true; })()');
  await b.sleep(1500);
  const ov2 = await visiblePanelsOverlap();
  if (SHOTS) await b.shot(join(SHOTS, 'raid-fight-1440.png'));
  ok('1440×900: HUD 판끼리 겹치지 않고 화면 안에', ov2.length === 0, ov2.join(', '));
  // 싸우는 판 그대로(새로 띄우지 않고) 창 크기를 바꾼다: 1024 · 800 · 640 너비
  const narrow = [];
  for (const [w, h] of [[1024, 640], [800, 600], [640, 480]]) {
    await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await b.sleep(700);
    const ov = await visiblePanelsOverlap(), bw = await b.eval('Math.round(document.querySelector(".rd").getBoundingClientRect().width)');
    narrow.push(w + '(판 ' + bw + '): ' + (ov.join(', ') || '겹침 0'));
    if (SHOTS && w === 800) await b.shot(join(SHOTS, 'raid-fight-800.png'));
    if (ov.length) narrow.bad = true;
  }
  const runOn = await b.eval('window.__g4.state().phase === "fight" && window.__g4.stats().fps > 0');
  ok('싸우는 중에 창을 1024 · 800 · 640 으로 줄여도 HUD 판이 겹치지 않는다', !narrow.bad && runOn, narrow.join(' · '));
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n월드 보스 토벌 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
