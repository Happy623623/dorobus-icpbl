// node 프로토타입/tests/e2e/hud.e2e.mjs [사진폴더] — 앱(index.html 발표 모드, 12/4 이식) · 토벌 시험판(raid.html)의 오른쪽 아래 작은 지도(minimap.js) · 스킬북 K(skillbook.js).
// 조작은 진짜 마우스 · 키 이벤트(CDP Input.*). 마우스 가두기(pointer lock)는 헤드리스에서 안 되니 DL.MobaControls.noLock = true 로 끈다(다른 크롬 시험과 같다).
// ① 섬: 지도가 보이고 · 걸으면 내 화살표가 움직이고 · 지도 우클릭 = 거기로 걷기 · 지도 왼쪽 클릭 = 카메라를 거기로(free 일 때)
// ② 섬: K = 스킬 도감(영균 12/4) — 놀이기구 다섯 줄(롤러코스터 물 = 처음부터 열림(영균 12/6) · 나머지 = 점검대에서 열기 전 ???) · 수집 수 · 카드 → 설명 · 도감에서 Q W E R 로 끌어 넣기(진짜 마우스 끌기)
//    · 바꾸기 · 누르고 → 칸 누르기 · ??? 카드는 못 끼움 · 계열이 열리면 줄이 바로 바뀜 · 끼운 키 = 섬 스킬 칸 · 그 키로 겨누기 · 도감이 열린 동안 마우스를 가두지 않음
// ③ 토벌: 지도 · 우클릭 걷기 · 왼쪽 클릭 카메라 · 섬에서 고른 단축키 그대로(스킬 칸 차례 · 키) · K 로 열어도 싸움은 계속 · 토벌 중엔 못 바꿈 · 마우스 안 가둠
// ④ 겹침 0: 지도 · 스킬 칸 · 단계 막대 · 보스 막대 · 내 판 … 1280×720 · 1440×900 · 800×720 ⑤ 토벌 시험판 혼자서도 지도 · 스킬북 ⑥ 콘솔 오류 0
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'index.html')).href + '?present=1';
const RAIDPAGE = pathToFileURL(join(HERE, '..', '..', 'raid.html')).href + '?auto&intro=0';
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9361 });
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'hud-' + name + '.png')); };
const KEYS = { KeyK: [75, 'k'], Escape: [27, 'Escape'], KeyY: [89, 'y'], KeyQ: [81, 'q'], KeyW: [87, 'w'], KeyE: [69, 'e'], KeyR: [82, 'r'] };
const tap = async (code) => { const [vk, key] = KEYS[code]; await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk }); await b.sleep(40); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk }); await b.sleep(150); };
const mouse = (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button = 'left') => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };
// 진짜 마우스로 끌기: 누르고 → 여러 번 움직이고 → 놓기 (도감 카드 → 단축키 칸)
const center = (sel) => b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const drag = async (fromSel, toSel) => {
  const a = await center(fromSel), z = await center(toSel); if (!a || !z) return false;
  await mouse('mouseMoved', a.x, a.y); await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 8; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x + (z.x - a.x) * i / 8, y: a.y + (z.y - a.y) * i / 8, button: 'left', buttons: 1 }); await b.sleep(25); }
  await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: z.x, y: z.y, button: 'left', buttons: 0, clickCount: 1 }); await b.sleep(200);
  return true;
};
const clickSel = async (sel) => { const p = await center(sel); if (p) await click(p); await b.sleep(150); return !!p; };
const LOAD = () => D('D.loadout()');
const bookMsg = () => b.eval('(document.querySelector("[data-sbmsg]") || {}).textContent || ""');
// 마우스 가두기 요청을 센다(헤드리스는 진짜 가두기를 못 하니 requestPointerLock 을 바꿔 끼워 몇 번 불렸나만 본다)
const lockSpy = () => b.eval('(function(){ window.__pl = 0; HTMLCanvasElement.prototype.requestPointerLock = function () { window.__pl++; return Promise.resolve(); }; DL.MobaControls.noLock = false; return true; })()');
const D = (expr) => b.eval('(function(){ var D = DL.appDebug, H = D.hub, W = DL.World; return ' + expr + '; })()');
const RD = (e) => D('(function(){ var G = D.raid(); return ' + e + '; })()');
const size = async (w, h) => { await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await b.sleep(700); };
// 보이는 판끼리 겹치나(1px 넘게) · 화면 밖으로 나가나 — 첫 줄 = 지도 쪽이 꼭 있어야 하는 판
const overlap = (sels) => b.eval(`(function(){ var R = ${JSON.stringify(sels)}.map(function (s) { var e = [].filter.call(document.querySelectorAll(s), function (x) { var r = x.getBoundingClientRect(); return r.width && getComputedStyle(x).opacity !== '0'; })[0]; return e ? { s: s, r: e.getBoundingClientRect() } : null; }).filter(Boolean), out = [];
  for (var i = 0; i < R.length; i++) for (var j = i + 1; j < R.length; j++) { var a = R[i].r, c = R[j].r; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push(R[i].s + '×' + R[j].s); }
  R.forEach(function (x) { if (x.r.left < -1 || x.r.right > innerWidth + 1 || x.r.top < -1 || x.r.bottom > innerHeight + 1) out.push(x.s + ' 밖'); });
  return { out: out, seen: R.map(function (x) { return x.s; }) }; })()`);
const ISL_HUD = ['.d-hud .mm', '.d-skills', '.d-steps', '.d-me', '.d-boss', '.d-hint', '.d-month', ".d-skills [data-book]", '.lbar', '.chat'];   // 앱 섬: 메뉴 줄(.lbar) · 채팅도 같이
const RAID_HUD = ['.rd .mm', '.rd-skills', '.d-steps', '.rd-boss', '.rd-timer', '.rd-meter', '.rd-side', '.rd-me', '.rd-keys'];
const islandMap = () => D('D.minimap().drawn()');
const visible = (sel) => b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 50 && getComputedStyle(e).opacity !== '0' && !!e.offsetParent; })()`);

async function toIsland() {
  await D('D.go(2)');   // 시작 화면이면 앱이 섬으로 데려간 뒤 2단계를 연다
  await b.waitFor('DL.appDebug.step() === 2 && DL.state.screen === "island" && !document.querySelector(".d-ov.on")', 15000);
  await b.sleep(900);
}
async function toRaid() {
  await D('D.go(6)');
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro()', 8000, 50);
  await RD('G.skipIntro()');
  await b.waitFor('DL.appDebug.raid().state().phase === "fight" && !document.querySelector(".rd.intro")', 3000, 50);
  await RD('(function(){ var s = G.state(); s.boss.idleT = 99; s.boss.move = null; s.boss.act = { kind: "hold", until: 1e9 }; s.boss.x = 8; s.boss.z = 8; s.teles = []; s.queue = []; s.players.forEach(function (p) { if (!p.me) { p.bot = false; p.moveTo = null; } }); return true; })()');
  await b.sleep(700);
}

try {
  await b.goto(PAGE);
  ok('index.html?present=1 이 뜬다 · 작은 지도 · 스킬북 모듈', await b.waitFor('!!window.DL && !!DL.Minimap && !!DL.SkillBook && !!DL.appDebug && DL.UI.worldReady', 40000, 200));
  await b.eval('DL.MobaControls.noLock = true');
  await toIsland();
  ok('앱 섬으로 (시작 화면에서 발표 단계 2 = 섬)', await b.waitFor('DL.state.screen === "island" && DL.appDebug.hub.ready() && !!document.querySelector(".d-hud .mm")', 8000));

  // ① 섬 지도
  const m0 = await islandMap();
  ok('섬: 오른쪽 아래 작은 지도가 보이고 나 · 장소 · 친구 · 이상 현상이 그려진다', (await visible('.d-hud .mm')) && !!m0.me && m0.points >= 10 && !!m0.view, JSON.stringify({ me: m0.me && [Math.round(m0.me.x), Math.round(m0.me.y)], n: m0.points, view: !!m0.view }));
  const mr = await b.eval('(function(){ var r = document.querySelector(".d-hud .mm").getBoundingClientRect(); return { r: innerWidth - r.right, b: innerHeight - r.bottom, w: r.width, h: r.height }; })()');
  ok('섬: 지도는 오른쪽 아래 200px 네모', Math.abs(mr.r - 12) < 2 && Math.abs(mr.b - 12) < 2 && Math.abs(mr.w - 200) < 2 && Math.abs(mr.w - mr.h) < 1, JSON.stringify(mr));
  await shot('island-1280');
  // 3D 땅을 우클릭해 걸으면 지도 위 내 화살표가 따라 움직인다
  const p0 = await D('H.me()'), g0 = await D(`H.screen(${'H.me().x + 6'}, ${'H.me().z + 4'})`);
  await click(g0, 'right'); await b.sleep(1800);
  const p1 = await D('H.me()'), m1 = await islandMap();
  ok('섬: 걸으면 지도 위 내 화살표가 움직인다', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 4 && Math.hypot(m1.me.x - m0.me.x, m1.me.y - m0.me.y) > 4, Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1) + 'm · 화살표 ' + Math.hypot(m1.me.x - m0.me.x, m1.me.y - m0.me.y).toFixed(1) + 'px');
  // 지도 우클릭 = 거기로 걷기 (걸어갈 수 있는 12m 앞 자리)
  const tgt = await b.eval(`(function(){ var W = DL.World, p = W.playerPos();
    for (var k = 0; k < 16; k++) { var a = k * Math.PI / 8, x = p.x + Math.sin(a) * 12, z = p.z + Math.cos(a) * 12, w = W.walkable(x, z); if (Math.hypot(w.x - x, w.z - z) < 1e-6) return { x: x, z: z }; } return null; })()`);
  const tc = await D(`D.minimap().toClient(${tgt.x}, ${tgt.z})`);
  await click(tc, 'right'); await b.sleep(250);
  const moving = await D('H.me().moving');
  await b.sleep(2800);
  const p2 = await D('H.me()');
  ok('섬: 지도를 우클릭하면 그 자리로 걸어간다', moving && Math.hypot(p2.x - tgt.x, p2.z - tgt.z) < 1.5, '남은 거리 ' + Math.hypot(p2.x - tgt.x, p2.z - tgt.z).toFixed(2) + 'm (지도 한 칸 ≈ ' + (100 / 200).toFixed(2) + 'm)');
  // 지도 왼쪽 끌기 = 카메라를 거기로 (카메라가 풀린 free 일 때 — 섬은 free 로 시작). 끌지 않고 누르기만 = 큰 지도(기획/32, island-flow.e2e 가 본다)
  const mode = await D('H.view().mode');
  const far = await D('(function(){ var p = H.me(); return { x: p.x - 18, z: p.z + 10 }; })()');
  const fc = await D(`D.minimap().toClient(${far.x}, ${far.z})`);
  await mouse('mouseMoved', fc.x - 14, fc.y); await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: fc.x - 14, y: fc.y, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 4; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: fc.x - 14 + 14 * i / 4, y: fc.y, button: 'left', buttons: 1 }); await b.sleep(30); }
  await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: fc.x, y: fc.y, button: 'left', buttons: 0, clickCount: 1 }); await b.sleep(400);
  ok('섬: 지도를 끌면 큰 지도는 안 열린다', !(await b.eval('DL.BigMap && DL.BigMap.isOpen()')));
  const v1 = await D('H.view()'), p3 = await D('H.me()');
  ok('섬: 지도 왼쪽 끌기 = 카메라만 거기로 (나는 그대로)', mode === 'free' && Math.hypot(v1.x - far.x, v1.z - far.z) < 2 && Math.hypot(p3.x - p2.x, p3.z - p2.z) < 0.05, mode + ' · 카메라 ' + Math.hypot(v1.x - far.x, v1.z - far.z).toFixed(2) + 'm 앞');
  const mv = await islandMap(), fm = await b.eval(`(function(){ var r = document.querySelector(".d-hud .mm canvas").getBoundingClientRect(); return { x: ${fc.x} - r.left, y: ${fc.y} - r.top }; })()`);
  ok('섬: 지도 위 카메라 틀이 옮긴 자리로', !!mv.view && Math.hypot(mv.view.x - fm.x, mv.view.y - fm.y) < 4, JSON.stringify({ view: mv.view && [Math.round(mv.view.x), Math.round(mv.view.y)], click: [Math.round(fm.x), Math.round(fm.y)] }));
  await shot('island-look');
  await tap('KeyY'); await b.sleep(500);   // 따라가기 고정 → 카메라가 나에게

  // ② 스킬 도감
  await tap('KeyK'); await b.sleep(300);
  const book = await b.eval(`(function(){ var e = document.querySelector("[data-skillbook]"); if (!e || e.hidden) return null;
    var fams = [].map.call(e.querySelectorAll("[data-sbfam]"), function (f) { return { id: f.getAttribute("data-sbfam"), cards: [].map.call(f.querySelectorAll("[data-sbcard]"), function (c) { return { id: c.getAttribute("data-sbcard"), lv: c.getAttribute("data-lv"), lock: c.classList.contains("lock"), t: c.textContent }; }), t: f.textContent }; });
    return { fams: fams, count: e.querySelector("[data-sbcount]").textContent, text: e.textContent, btn: document.querySelector(".d-skills [data-book]").classList.contains("on"),
      base: [].map.call(e.querySelectorAll(".sb-slot.fixed"), function (x) { return x.getAttribute("data-sbcard") + ':' + x.querySelector("kbd").textContent; }) }; })()`);
  const model = await D('(function(){ var s = D.model().skills, o = {}; Object.keys(s).forEach(function (k) { o[k] = String(s[k].level); }); return o; })()');
  const have = Object.values(model).filter((v) => +v > 0).length;
  ok('K = 스킬 도감이 열린다 (책 단추도 켜짐)', !!book && book.btn, book ? book.count : '안 열림');
  ok('도감: 놀이기구 다섯 줄 + 산성비 오락기 — 롤러코스터 · 관람차 · 하모니아 · 전광판 · 사파리 · 산성비, 줄마다 4칸', !!book && book.fams.map((f) => f.id).join() === 'coaster,wheel,harmonia,board,safari,rain' && book.fams.every((f) => f.cards.length === 4), book && book.fams.map((f) => f.id + f.cards.length).join(' '));
  const coaster = book.fams[0];
  ok('도감: 롤러코스터 줄 = 물 스킬 넷, 처음부터 모두 열림(기본 스킬 · Lv1 이상) · 레벨 = 앱 모델', coaster.cards.map((c) => c.id).join() === 'dash,bubble,whirl,tide' && coaster.cards.every((c) => c.lv === model[c.id] && !c.lock && +c.lv >= 1) && /물을 순환/.test(coaster.t), JSON.stringify(coaster.cards.map((c) => c.id + c.lv)));
  ok('도감: 다른 줄은 열기 전 ??? 실루엣 · 「○○ 점검대(산성비는 오락기)에서 열려요」', book.fams.slice(1).every((f) => f.cards.every((c) => c.id === '?' && /\?\?\?/.test(c.t)) && new RegExp(['관람차 점검대', '하모니아 점검대', '전광판 점검대', '사파리 점검대', '산성비 오락기'][book.fams.indexOf(f) - 1] + '에서 열려요').test(f.t)));
  ok('도감: 수집 ' + have + ' / 24 · 기본(물총 우클릭 · 구르기 D)은 따로', book.count.replace(/\s+/g, ' ').trim() === '수집 ' + have + ' / 24' && book.base.join() === 'basic:우클릭,dodge:D', book.count + ' · ' + book.base.join(' '));
  const bookOv = await overlap(['.sb-card', '.d-me', '.d-boss', '.d-skills', '.d-steps', '.d-hud .mm', '.lbar']);   // 앱 메뉴 줄(.lbar)은 도감이 열린 동안 비킨다(보이면 겹침으로 센다)
  ok('도감 판이 1280×720 에서 위 HUD(나 · 보스 · 단계) · 아래 스킬 칸 · 작은 지도를 가리지 않는다', bookOv.out.length === 0 && bookOv.seen.length === 6, bookOv.out.join(', ') || bookOv.seen.join(' '));
  ok('도감: 1280×720 에서 여섯 줄이 스크롤 없이 다 보인다', await b.eval('(function(){ var e = document.querySelector(".sb-body"); return e.scrollHeight <= e.clientHeight + 1; })()'));
  await shot('book-1280');
  // 카드 → 설명(숫자 = skills.js) → ← 도감
  await clickSel('[data-sbcard=bubble]');
  const nums = await b.eval(`(function(){ var e = document.querySelector("[data-skillbook]"), d = e.querySelector("[data-sbdetail]"), lv = DL.appDebug.model().level, S = DL.Skills;
    return d && { id: d.getAttribute("data-sbdetail"), dmg: S.damage("bubble", lv).toLocaleString("ko-KR"), hp: S.hp(lv).toLocaleString("ko-KR"), xp: S.XP_MINIGAME, use: S.XP_USE, t: e.textContent }; })()`);
  ok('도감: 카드를 누르면 그 스킬 설명 — 피해 · 체력 = skills.js · 경험치 +' + (nums && nums.xp) + ' / +' + (nums && nums.use), !!nums && nums.id === 'bubble' && nums.t.includes(nums.dmg) && nums.t.includes(nums.hp) && nums.t.includes('+' + nums.xp) && nums.t.includes('+' + nums.use), nums && nums.id + ' 피해 ' + nums.dmg);
  await shot('book-detail-1280');
  await clickSel('[data-sbback]');
  ok('도감: ← 도감으로 = 줄 목록', await b.eval('!document.querySelector("[data-sbdetail]") && document.querySelectorAll("[data-sbfam]").length === 6'));
  // 기본 스킬 설명: 처음부터 있음 · 롤러코스터 과제로 크게 자람(해일 = 1,000m)
  const L0 = await LOAD();
  await clickSel('[data-sbcard=tide]');
  const tideD = await b.eval('(function(){ var d = document.querySelector("[data-sbdetail]"); return d ? d.getAttribute("data-sbdetail") + "|" + (/기본 스킬/.test(d.textContent) && /1,000m/.test(d.textContent)) : ""; })()');
  await clickSel('[data-sbback]');
  ok('도감: 해일 설명 = 처음부터 있는 기본 스킬 · 롤러코스터 과제(1,000m)로 크게 자람', tideD === 'tide|true' && JSON.stringify(await LOAD()) === JSON.stringify(L0), tideD);
  // ??? 카드: 끌어도 · 누르고 칸을 눌러도 안 끼워진다
  await drag('[data-sbfam=wheel] [data-sbcard="?"]', '[data-sbslot=KeyR]');
  const afterQDrag = await LOAD();
  await clickSel('[data-sbfam=wheel] [data-sbcard="?"]');
  const qMsg = await bookMsg();
  await clickSel('[data-sbslot=KeyR]');
  ok('도감: ??? 카드는 못 끼운다 (끌기 · 누르고 칸) · 「관람차 점검대에서 열려요」', JSON.stringify(afterQDrag) === JSON.stringify(L0) && JSON.stringify(await LOAD()) === JSON.stringify(L0) && /관람차 점검대에서 열려요/.test(qMsg), qMsg);
  if (await b.eval('!!document.querySelector("[data-sbback]")')) await clickSel('[data-sbback]');
  // 관람차 계열이 열리면(앱 상태 player.skills — 점검대 '끝까지 했다 치고'가 하는 일) 그 줄 카드 넷이 바로 보이고 끌 수 있게, 수집 +4
  await D('(DL.Skills.family("wheel").skills.forEach(function (id) { D.model().skills[id].level = 1; }), true)'); await b.sleep(600);
  ok('도감: 관람차 계열이 열리면 그 줄 카드 넷이 바로 바뀌고 수집 +4', await b.eval('(function(){ var c = document.querySelectorAll("[data-sbfam=wheel] [data-sbcard][data-drag]"); return c.length === 4 && c[0].getAttribute("data-sbcard") === "wheel-dash" && /햇살 돌진/.test(c[0].textContent) && /수집\\s*' + (have + 4) + '\\s*\\/\\s*24/.test(document.querySelector("[data-sbcount]").textContent); })()'));
  // 진짜 마우스로 소용돌이 카드 → Q 칸
  await drag('[data-sbcard=whirl]', '[data-sbslot=KeyQ]');
  const L1 = await LOAD(), m1msg = await bookMsg();
  const ui1 = await b.eval('({ slot: document.querySelector("[data-sbslot=KeyQ]").getAttribute("data-id"), card: (document.querySelector("[data-sbcard=whirl] .sb-ck") || {}).textContent, hud: document.querySelector(".d-skills [data-key=KeyQ]").getAttribute("data-slot"), hudKey: document.querySelector(".d-skills [data-key=KeyQ] kbd").textContent })');
  ok('끌어 넣기: 소용돌이 → Q · 원래 Q(물살 돌진)는 소용돌이가 있던 E 로 · 도감 칸 · 카드 키 · 섬 스킬 칸이 따라 바뀜', L1.KeyQ === 'whirl' && L1.KeyE === 'dash' && L1.KeyW === L0.KeyW && ui1.slot === 'whirl' && ui1.card === 'Q' && ui1.hud === 'whirl' && ui1.hudKey === 'Q' && /Q 칸에 「소용돌이」를 끼웠어요/.test(m1msg), JSON.stringify(L1) + ' · ' + m1msg);
  await shot('book-equip-1280');
  // 도감이 열린 동안은 마우스를 가두지 않는다(카드를 진짜 마우스로 끌어야 하니까) — 닫으면 다시 가둔다
  await lockSpy();
  const blank = { x: 70, y: 330 };
  const onCanvas = await b.eval(`document.elementFromPoint(${blank.x}, ${blank.y}).id === "world-canvas"`);
  await click(blank); await b.sleep(150);
  const plOpen = await b.eval('window.__pl');
  await tap('KeyK'); await b.sleep(200);
  await click(blank); await b.sleep(150);
  const plClosed = await b.eval('window.__pl');
  await b.eval('(DL.MobaControls.noLock = true, true)');
  ok('도감이 열린 동안 섬을 눌러도 마우스를 가두지 않고, 닫으면 다시 가둔다', onCanvas && plOpen === 0 && plClosed === 1, '열림 ' + plOpen + '번 · 닫힘 ' + plClosed + '번');
  // 닫고 Q = 소용돌이 겨누기
  const g = await D('H.screen(H.me().x + 4, H.me().z + 3)');
  await mouse('mouseMoved', g.x, g.y); await b.sleep(60);
  await tap('KeyQ'); await b.sleep(120);
  const aimQ = await b.eval('document.querySelector("#world-canvas").getAttribute("data-aim")');
  await tap('Escape'); await b.sleep(100);
  ok('섬: Q = 소용돌이 겨누기 (도감에서 고른 키)', aimQ === 'whirl', 'data-aim=' + aimQ);
  // 바꾸기: 물방울 폭탄(W) → Q(소용돌이) = 두 칸이 자리를 바꾼다
  await tap('KeyK'); await b.sleep(300);
  await drag('[data-sbcard=bubble]', '[data-sbslot=KeyQ]');
  const L2 = await LOAD();
  ok('바꾸기: 물방울 폭탄 → Q 칸(소용돌이) = Q 물방울 폭탄 · W 소용돌이', L2.KeyQ === 'bubble' && L2.KeyW === 'whirl' && L2.KeyE === 'dash' && L2.KeyR === 'tide', JSON.stringify(L2));
  // 누르고 → 칸 누르기 (끌기가 어려울 때 · 마우스가 갇혔을 때): 소용돌이 카드 → R 칸
  await clickSel('[data-sbcard=whirl]');
  const armedMsg = await bookMsg();
  await clickSel('[data-sbslot=KeyR]');
  const L3 = await LOAD();
  ok('누르고 → 칸 누르기: 소용돌이 → R (해일은 W 로)', /끼울 칸/.test(armedMsg) && L3.KeyR === 'whirl' && L3.KeyW === 'tide' && L3.KeyQ === 'bubble' && L3.KeyE === 'dash' && (await b.eval('document.querySelector(".d-skills [data-key=KeyR]").getAttribute("data-slot")')) === 'whirl', armedMsg + ' · ' + JSON.stringify(L3));
  await tap('KeyK'); await b.sleep(150);
  const closedK = await b.eval('document.querySelector("[data-skillbook]").hidden');
  const bb = await center('.d-skills [data-book]');
  await click(bb); await b.sleep(200);
  const openedBtn = await b.eval('!document.querySelector("[data-skillbook]").hidden');
  await tap('Escape'); await b.sleep(150);
  ok('도감: K 로 닫힘 · 책 단추로 열림 · Esc 로 닫힘', closedK && openedBtn && (await b.eval('document.querySelector("[data-skillbook]").hidden')));

  const isl1280 = await overlap(ISL_HUD);
  ok('섬 1280×720: 지도 · 스킬 칸 · 단계 막대 · 안내 · 내 판 · 보스 판 · 메뉴 줄 · 채팅이 겹치지 않는다', isl1280.out.length === 0 && isl1280.seen.includes('.d-hud .mm'), isl1280.out.join(', ') || isl1280.seen.join(' '));

  // ③ 토벌
  await toRaid();
  const rd0 = await RD('G.state().players[0]');
  ok('토벌: 오른쪽 아래 작은 지도가 보인다', (await visible('.rd .mm')) && !!(await b.eval('DL.appDebug.raid().minimap().drawn().me')));
  await b.eval(`window.__rm = { r: document.querySelector(".rd .mm canvas").getBoundingClientRect() }`);
  const tgtR = { x: +(rd0.x * 0.5).toFixed(2), z: +(rd0.z * 0.5).toFixed(2) };   // 나와 가운데 사이(경기장 안)
  const rc = await b.eval(`DL.appDebug.raid().minimap().toClient(${tgtR.x}, ${tgtR.z})`);
  const pm0 = await b.eval('DL.appDebug.raid().minimap().drawn().me');
  await click(rc, 'right'); await b.sleep(1300);
  const rd1 = await RD('G.state().players[0]'), pm1 = await b.eval('DL.appDebug.raid().minimap().drawn().me');
  ok('토벌: 지도를 우클릭하면 그 자리로 걷고 지도 위 화살표도 움직인다', Math.hypot(rd1.x - tgtR.x, rd1.z - tgtR.z) < 0.6 && Math.hypot(pm1.x - pm0.x, pm1.y - pm0.y) > 10, Math.hypot(rd1.x - tgtR.x, rd1.z - tgtR.z).toFixed(2) + 'm 앞 · 화살표 ' + Math.hypot(pm1.x - pm0.x, pm1.y - pm0.y).toFixed(1) + 'px');
  const rmode = await RD('G.view().mode');
  const lookT = { x: -6, z: 7 };
  const lc = await b.eval(`DL.appDebug.raid().minimap().toClient(${lookT.x}, ${lookT.z})`);
  await click(lc, 'left'); await b.sleep(300);
  const rv = await b.eval('DL.appDebug.raid().minimap().drawn().view'), rvw = await b.eval('(function(){ var M = DL.appDebug.raid().minimap(), v = M.drawn().view; return M.toWorld(window.__rm.r.left + v.x, window.__rm.r.top + v.y); })()'), rcam = await RD('G.view()');
  ok('토벌: 지도 왼쪽 클릭 = 카메라를 거기로 (카메라 틀도 따라감)', !!rv && Math.hypot(rcam.x - lookT.x, rcam.z - lookT.z) < 1.5 && Math.hypot(rvw.x - lookT.x, rvw.z - lookT.z) < 1.5, rmode + ' · 카메라 ' + Math.hypot(rcam.x - lookT.x, rcam.z - lookT.z).toFixed(2) + 'm · 틀 ' + Math.hypot(rvw.x - lookT.x, rvw.z - lookT.z).toFixed(2) + 'm 앞');
  await tap('KeyY'); await b.sleep(400);
  const raid1280 = await overlap(RAID_HUD);
  ok('토벌 1280×720: 지도 · 스킬 칸 · 단계 막대 · 보스 막대 · 시간 · 딜 순위 · 파티 · 내 체력 · 조작 안내가 겹치지 않는다', raid1280.out.length === 0 && raid1280.seen.includes('.rd .mm') && raid1280.seen.includes('.d-steps'), raid1280.out.join(', ') || raid1280.seen.join(' '));
  await shot('raid-1280');
  // 섬에서 고른 단축키가 토벌로 그대로: 스킬 칸 차례 · 키 글자 · 실제 키
  const LI = await LOAD(), LR = await RD('G.loadout()');
  const rslots = await b.eval('[].map.call(document.querySelectorAll(".rd-skills [data-slot]"), function (e) { return e.getAttribute("data-slot") + ":" + e.querySelector("kbd").textContent; })');
  ok('토벌: 단축키 = 섬에서 고른 것 · 스킬 칸 차례 · 글자(Q W E R)도 따라감', JSON.stringify(LR) === JSON.stringify(LI) && rslots.join() === ['basic:우클릭', 'Q', 'W', 'E', 'R'].map((k, i) => i ? LI['Key' + k] + ':' + k : k).concat(['dodge:D']).join(), rslots.join(' '));
  const rg = await b.eval('DL.appDebug.raid().ground(0, 0)');
  await mouse('mouseMoved', rg.x, rg.y); await b.sleep(60);
  await tap('KeyQ'); await b.sleep(120);
  const raQ = await b.eval('document.querySelector(".rd-canvas").getAttribute("data-aim")');
  await tap('Escape'); await b.sleep(80);
  await tap('KeyR'); await b.sleep(120);
  const raR = await b.eval('document.querySelector(".rd-canvas").getAttribute("data-aim")');
  await tap('Escape'); await b.sleep(80);
  ok('토벌: Q = ' + LI.KeyQ + ' · R = ' + LI.KeyR + ' 겨누기 (섬과 같은 키)', raQ === LI.KeyQ && raR === LI.KeyR, raQ + ' · ' + raR);
  const t0 = await RD('G.state().t');
  await tap('KeyK'); await b.sleep(900);
  const rbook = await b.eval('(function(){ var e = document.querySelector("[data-skillbook]"); return e && !e.hidden ? e.querySelector("[data-sbcard=dash]").getAttribute("data-lv") : null; })()');
  const t1 = await RD('G.state().t');
  ok('토벌: K = 스킬 도감(같은 모델) · 열려 있어도 싸움은 계속 돈다', rbook === String(await D('D.model().skills.dash.level')) && t1 - t0 > 0.5, 'Lv' + rbook + ' · 싸움 시간 +' + (t1 - t0).toFixed(2) + '초');
  const rbOv = await overlap(['.sb-card', '.rd-boss', '.rd-skills', '.rd-meter', '.rd-side', '.rd .mm']);
  ok('토벌: 도감이 위 보스 막대 · 아래 스킬 칸 · 양옆 칸 · 작은 지도를 가리지 않는다', rbOv.out.length === 0 && rbOv.seen.length === 6, rbOv.out.join(', '));
  await shot('raid-book-1280');
  await drag('[data-sbcard=dash]', '[data-sbslot=KeyQ]');
  const rmsg = await bookMsg();
  ok('토벌 중엔 단축키를 못 바꾼다 (끌어도 그대로 · 「섬에서 바꿔요」)', JSON.stringify(await LOAD()) === JSON.stringify(LI) && JSON.stringify(await RD('G.loadout()')) === JSON.stringify(LI) && /토벌 중에는 못 바꿔요/.test(rmsg), rmsg);
  await lockSpy();
  const rblank = { x: 110, y: 420 };
  const onRCanvas = await b.eval(`document.elementFromPoint(${rblank.x}, ${rblank.y}).classList.contains("rd-canvas")`);
  await click(rblank); await b.sleep(150);
  const rplOpen = await b.eval('window.__pl');
  await tap('Escape'); await b.sleep(150);
  ok('토벌: Esc = 도감만 닫힘 (토벌은 그대로)', (await b.eval('document.querySelector("[data-skillbook]").hidden')) && (await RD('G.state().phase')) === 'fight');
  await click(rblank); await b.sleep(150);
  const rplClosed = await b.eval('window.__pl');
  await b.eval('(DL.MobaControls.noLock = true, true)');
  ok('토벌: 도감이 열린 동안 마우스를 가두지 않고, 닫으면 다시 가둔다', onRCanvas && rplOpen === 0 && rplClosed === 1, '열림 ' + rplOpen + '번 · 닫힘 ' + rplClosed + '번');

  // ④ 다른 창 크기
  for (const [w, h] of [[1440, 900], [800, 720]]) {
    await size(w, h);
    await toIsland();
    const io = await overlap(ISL_HUD);
    ok(`섬 ${w}×${h}: 지도와 HUD 판이 겹치지 않는다`, io.out.length === 0 && io.seen.includes('.d-hud .mm'), io.out.join(', ') || io.seen.join(' '));
    await shot('island-' + w);
    await toRaid();
    const ro = await overlap(RAID_HUD);
    ok(`토벌 ${w}×${h}: 지도와 HUD 판이 겹치지 않는다`, ro.out.length === 0 && ro.seen.includes('.rd .mm'), ro.out.join(', ') || ro.seen.join(' '));
    await shot('raid-' + w);
  }
  await size(1280, 720);

  // ⑤ 토벌 시험판(raid.html) 혼자: 그 판의 레벨로 스킬북을 묶는다
  await b.goto(RAIDPAGE);
  ok('토벌 시험판: 작은 지도 · 책 단추', await b.waitFor('!!document.querySelector(".rd .mm") && !!document.querySelector(".rd-skills [data-book]")', 15000, 200));
  await b.sleep(800);
  await tap('KeyK'); await b.sleep(250);
  const solo = await b.eval('(function(){ var e = document.querySelector("[data-skillbook]"); if (!e || e.hidden) return null; var o = {}; [].forEach.call(e.querySelectorAll("[data-sbcard][data-lv]"), function (r) { o[r.getAttribute("data-sbcard")] = r.getAttribute("data-lv"); }); o.slots = [].map.call(e.querySelectorAll("[data-sbslot]"), function (s) { return s.getAttribute("data-id"); }).join(); o.msg = e.querySelector("[data-sbmsg]").textContent; return o; })()');
  const demo = await b.eval('(function(){ var s = DL.Raid.DEMO.player.skills, o = {}; Object.keys(s).forEach(function (k) { o[k] = String(s[k].level); }); return o; })()');
  ok('토벌 시험판: K = 스킬 도감, 레벨 = 그 판의 나(DL.Raid.DEMO) · 단축키 = 처음 칸 · 보기만', !!solo && ['dash', 'bubble', 'whirl', 'tide'].every((k) => solo[k] === demo[k]) && solo.slots === 'dash,bubble,whirl,tide' && /보기만/.test(solo.msg), JSON.stringify(solo));
  await tap('KeyK');
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n작은 지도 · 스킬 도감 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
