// node 프로토타입/tests/e2e/hud.e2e.mjs [사진폴더] — 토벌 시연(demo.html) · 토벌 시험판(raid.html)의 오른쪽 아래 작은 지도(minimap.js) · 스킬북 K(skillbook.js).
// 조작은 진짜 마우스 · 키 이벤트(CDP Input.*). 마우스 가두기(pointer lock)는 헤드리스에서 안 되니 DL.MobaControls.noLock = true 로 끈다(다른 크롬 시험과 같다).
// ① 섬: 지도가 보이고 · 걸으면 내 화살표가 움직이고 · 지도 우클릭 = 거기로 걷기 · 지도 왼쪽 클릭 = 카메라를 거기로(free 일 때)
// ② 섬: K = 스킬북 열기 · 넷 스킬 레벨 = 모델 · 숫자 = skills.js · 책 단추 · K · Esc 로 닫힘
// ③ 토벌: 지도 · 우클릭 걷기 · 왼쪽 클릭 카메라 · K 로 열어도 싸움은 계속 돈다
// ④ 겹침 0: 지도 · 스킬 칸 · 단계 막대 · 보스 막대 · 내 판 … 1280×720 · 1440×900 · 800×720 ⑤ 토벌 시험판 혼자서도 지도 · 스킬북 ⑥ 콘솔 오류 0
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'demo.html')).href;
const RAIDPAGE = pathToFileURL(join(HERE, '..', '..', 'raid.html')).href + '?auto&intro=0';
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9361 });
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'hud-' + name + '.png')); };
const KEYS = { KeyK: [75, 'k'], Escape: [27, 'Escape'], KeyY: [89, 'y'] };
const tap = async (code) => { const [vk, key] = KEYS[code]; await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk }); await b.sleep(40); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk }); await b.sleep(150); };
const mouse = (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button = 'left') => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };
const D = (expr) => b.eval('(function(){ var D = DL.demoDebug, H = D.hub, W = DL.World; return ' + expr + '; })()');
const RD = (e) => D('(function(){ var G = D.raid(); return ' + e + '; })()');
const size = async (w, h) => { await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await b.sleep(700); };
// 보이는 판끼리 겹치나(1px 넘게) · 화면 밖으로 나가나 — 첫 줄 = 지도 쪽이 꼭 있어야 하는 판
const overlap = (sels) => b.eval(`(function(){ var R = ${JSON.stringify(sels)}.map(function (s) { var e = [].filter.call(document.querySelectorAll(s), function (x) { var r = x.getBoundingClientRect(); return r.width && getComputedStyle(x).opacity !== '0'; })[0]; return e ? { s: s, r: e.getBoundingClientRect() } : null; }).filter(Boolean), out = [];
  for (var i = 0; i < R.length; i++) for (var j = i + 1; j < R.length; j++) { var a = R[i].r, c = R[j].r; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push(R[i].s + '×' + R[j].s); }
  R.forEach(function (x) { if (x.r.left < -1 || x.r.right > innerWidth + 1 || x.r.top < -1 || x.r.bottom > innerHeight + 1) out.push(x.s + ' 밖'); });
  return { out: out, seen: R.map(function (x) { return x.s; }) }; })()`);
const ISL_HUD = ['.d-hud .mm', '.d-skills', '.d-steps', '.d-me', '.d-boss', '.d-hint', '.d-month', ".d-skills [data-book]"];
const RAID_HUD = ['.rd .mm', '.rd-skills', '.d-steps', '.rd-boss', '.rd-timer', '.rd-meter', '.rd-side', '.rd-me', '.rd-keys'];
const islandMap = () => D('D.minimap().drawn()');
const visible = (sel) => b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 50 && getComputedStyle(e).opacity !== '0' && !!e.offsetParent; })()`);

async function toIsland() {
  await D('D.go(2)');
  await b.waitFor('DL.demoDebug.step() === 2 && !document.querySelector(".d-ov.on")', 4000);
  await b.sleep(900);
}
async function toRaid() {
  await D('D.go(6)');
  await b.waitFor('!!DL.demoDebug.raid() && DL.demoDebug.raid().inIntro()', 8000, 50);
  await RD('G.skipIntro()');
  await b.waitFor('DL.demoDebug.raid().state().phase === "fight" && !document.querySelector(".rd.intro")', 3000, 50);
  await RD('(function(){ var s = G.state(); s.boss.idleT = 99; s.boss.move = null; s.boss.act = { kind: "hold", until: 1e9 }; s.boss.x = 8; s.boss.z = 8; s.teles = []; s.queue = []; s.players.forEach(function (p) { if (!p.me) { p.bot = false; p.moveTo = null; } }); return true; })()');
  await b.sleep(700);
}

try {
  await b.goto(PAGE);
  ok('demo.html 이 뜬다 · 작은 지도 · 스킬북 모듈', await b.waitFor('!!window.DL && !!DL.Minimap && !!DL.SkillBook && !!DL.demoDebug && DL.demoDebug.hub.ready()', 40000, 200));
  await b.eval('DL.MobaControls.noLock = true');
  await toIsland();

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
  // 지도 왼쪽 클릭 = 카메라를 거기로 (카메라가 풀린 free 일 때 — 섬은 free 로 시작)
  const mode = await D('H.view().mode');
  const far = await D('(function(){ var p = H.me(); return { x: p.x - 18, z: p.z + 10 }; })()');
  const fc = await D(`D.minimap().toClient(${far.x}, ${far.z})`);
  await click(fc, 'left'); await b.sleep(400);
  const v1 = await D('H.view()'), p3 = await D('H.me()');
  ok('섬: 지도 왼쪽 클릭 = 카메라만 거기로 (나는 그대로)', mode === 'free' && Math.hypot(v1.x - far.x, v1.z - far.z) < 2 && Math.hypot(p3.x - p2.x, p3.z - p2.z) < 0.05, mode + ' · 카메라 ' + Math.hypot(v1.x - far.x, v1.z - far.z).toFixed(2) + 'm 앞');
  const mv = await islandMap(), fm = await b.eval(`(function(){ var r = document.querySelector(".d-hud .mm canvas").getBoundingClientRect(); return { x: ${fc.x} - r.left, y: ${fc.y} - r.top }; })()`);
  ok('섬: 지도 위 카메라 틀이 옮긴 자리로', !!mv.view && Math.hypot(mv.view.x - fm.x, mv.view.y - fm.y) < 4, JSON.stringify({ view: mv.view && [Math.round(mv.view.x), Math.round(mv.view.y)], click: [Math.round(fm.x), Math.round(fm.y)] }));
  await shot('island-look');
  await tap('KeyY'); await b.sleep(500);   // 따라가기 고정 → 카메라가 나에게

  // ② 스킬북
  await tap('KeyK'); await b.sleep(250);
  const book = await b.eval(`(function(){ var e = document.querySelector("[data-skillbook]"); if (!e || e.hidden) return null;
    var rows = {}; [].forEach.call(e.querySelectorAll("[data-sbrow]"), function (r) { rows[r.getAttribute("data-sbrow")] = r.getAttribute("data-lv"); });
    return { rows: rows, detail: e.querySelector("[data-sbdetail]").getAttribute("data-sbdetail"), text: e.textContent, btn: document.querySelector(".d-skills [data-book]").classList.contains("on") }; })()`);
  const model = await D('(function(){ var s = D.model().skills, o = {}; Object.keys(s).forEach(function (k) { o[k] = String(s[k].level); }); return o; })()');
  ok('K = 스킬북이 열린다 (책 단추도 켜짐)', !!book && book.btn, book ? Object.keys(book.rows).join(',') : '안 열림');
  ok('스킬북: Q W E R 넷의 레벨 = 시연 모델 · 물총 · 구르기(D)까지 여섯 줄', !!book && ['dash', 'bubble', 'whirl', 'tide'].every((k) => book.rows[k] === model[k]) && 'basic' in book.rows && 'dodge' in book.rows && /구르기/.test(book.text), JSON.stringify(book && book.rows) + ' · 모델 ' + JSON.stringify(model));
  const nums = await b.eval(`(function(){ var e = document.querySelector("[data-skillbook]"), id = e.querySelector("[data-sbdetail]").getAttribute("data-sbdetail"), lv = DL.demoDebug.model().level, S = DL.Skills;
    return { id: id, dmg: S.damage(id, lv).toLocaleString("ko-KR"), hp: S.hp(lv).toLocaleString("ko-KR"), xp: S.XP_MINIGAME, use: S.XP_USE, t: e.textContent }; })()`);
  ok('스킬북: 피해 · 체력 = skills.js(사람 레벨) · 경험치 +' + nums.xp + ' / +' + nums.use + ' · 물 순환 이야기', nums.t.includes(nums.dmg) && nums.t.includes(nums.hp) && nums.t.includes('+' + nums.xp) && nums.t.includes('+' + nums.use) && /물을 순환/.test(nums.t), nums.id + ' 피해 ' + nums.dmg + ' · 체력 ' + nums.hp);
  const bookOv = await overlap(['.sb-card', '.d-me', '.d-boss', '.d-skills', '.d-steps']);
  ok('스킬북 판이 1280×720 에서 위 HUD(나 · 보스 · 단계)와 아래 스킬 칸을 가리지 않는다', bookOv.out.length === 0 && bookOv.seen.length === 5, bookOv.out.join(', '));
  await shot('book-1280');
  // 다른 줄을 누르면 그 스킬 설명
  const tideRow = await b.eval('(function(){ var r = document.querySelector("[data-sbrow=tide]").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()');
  await click(tideRow); await b.sleep(200);
  ok('스킬북: 줄을 누르면 그 스킬(해일 · 잠김 → 열리는 과제)', await b.eval('document.querySelector("[data-sbdetail]").getAttribute("data-sbdetail") === "tide" && /1,000m/.test(document.querySelector("[data-sbdetail]").textContent)'));
  await tap('KeyK'); await b.sleep(150);
  const closedK = await b.eval('document.querySelector("[data-skillbook]").hidden');
  const bb = await b.eval('(function(){ var r = document.querySelector(".d-skills [data-book]").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()');
  await click(bb); await b.sleep(200);
  const openedBtn = await b.eval('!document.querySelector("[data-skillbook]").hidden');
  await tap('Escape'); await b.sleep(150);
  ok('스킬북: K 로 닫힘 · 책 단추로 열림 · Esc 로 닫힘', closedK && openedBtn && (await b.eval('document.querySelector("[data-skillbook]").hidden')));

  const isl1280 = await overlap(ISL_HUD);
  ok('섬 1280×720: 지도 · 스킬 칸 · 단계 막대 · 안내 · 내 판 · 보스 판이 겹치지 않는다', isl1280.out.length === 0 && isl1280.seen.includes('.d-hud .mm'), isl1280.out.join(', ') || isl1280.seen.join(' '));

  // ③ 토벌
  await toRaid();
  const rd0 = await RD('G.state().players[0]');
  ok('토벌: 오른쪽 아래 작은 지도가 보인다', (await visible('.rd .mm')) && !!(await b.eval('DL.demoDebug.raid().minimap().drawn().me')));
  await b.eval(`window.__rm = { r: document.querySelector(".rd .mm canvas").getBoundingClientRect() }`);
  const tgtR = { x: +(rd0.x * 0.5).toFixed(2), z: +(rd0.z * 0.5).toFixed(2) };   // 나와 가운데 사이(경기장 안)
  const rc = await b.eval(`DL.demoDebug.raid().minimap().toClient(${tgtR.x}, ${tgtR.z})`);
  const pm0 = await b.eval('DL.demoDebug.raid().minimap().drawn().me');
  await click(rc, 'right'); await b.sleep(1300);
  const rd1 = await RD('G.state().players[0]'), pm1 = await b.eval('DL.demoDebug.raid().minimap().drawn().me');
  ok('토벌: 지도를 우클릭하면 그 자리로 걷고 지도 위 화살표도 움직인다', Math.hypot(rd1.x - tgtR.x, rd1.z - tgtR.z) < 0.6 && Math.hypot(pm1.x - pm0.x, pm1.y - pm0.y) > 10, Math.hypot(rd1.x - tgtR.x, rd1.z - tgtR.z).toFixed(2) + 'm 앞 · 화살표 ' + Math.hypot(pm1.x - pm0.x, pm1.y - pm0.y).toFixed(1) + 'px');
  const rmode = await RD('G.view().mode');
  const lookT = { x: -6, z: 7 };
  const lc = await b.eval(`DL.demoDebug.raid().minimap().toClient(${lookT.x}, ${lookT.z})`);
  await click(lc, 'left'); await b.sleep(300);
  const rv = await b.eval('DL.demoDebug.raid().minimap().drawn().view'), rvw = await b.eval('(function(){ var M = DL.demoDebug.raid().minimap(), v = M.drawn().view; return M.toWorld(window.__rm.r.left + v.x, window.__rm.r.top + v.y); })()'), rcam = await RD('G.view()');
  ok('토벌: 지도 왼쪽 클릭 = 카메라를 거기로 (카메라 틀도 따라감)', !!rv && Math.hypot(rcam.x - lookT.x, rcam.z - lookT.z) < 1.5 && Math.hypot(rvw.x - lookT.x, rvw.z - lookT.z) < 1.5, rmode + ' · 카메라 ' + Math.hypot(rcam.x - lookT.x, rcam.z - lookT.z).toFixed(2) + 'm · 틀 ' + Math.hypot(rvw.x - lookT.x, rvw.z - lookT.z).toFixed(2) + 'm 앞');
  await tap('KeyY'); await b.sleep(400);
  const raid1280 = await overlap(RAID_HUD);
  ok('토벌 1280×720: 지도 · 스킬 칸 · 단계 막대 · 보스 막대 · 시간 · 딜 순위 · 파티 · 내 체력 · 조작 안내가 겹치지 않는다', raid1280.out.length === 0 && raid1280.seen.includes('.rd .mm') && raid1280.seen.includes('.d-steps'), raid1280.out.join(', ') || raid1280.seen.join(' '));
  await shot('raid-1280');
  const t0 = await RD('G.state().t');
  await tap('KeyK'); await b.sleep(900);
  const rbook = await b.eval('(function(){ var e = document.querySelector("[data-skillbook]"); return e && !e.hidden ? e.querySelector("[data-sbrow=dash]").getAttribute("data-lv") : null; })()');
  const t1 = await RD('G.state().t');
  ok('토벌: K = 스킬북(같은 모델) · 열려 있어도 싸움은 계속 돈다', rbook === String(await D('D.model().skills.dash.level')) && t1 - t0 > 0.5, 'Lv' + rbook + ' · 싸움 시간 +' + (t1 - t0).toFixed(2) + '초');
  const rbOv = await overlap(['.sb-card', '.rd-boss', '.rd-skills']);
  ok('토벌: 스킬북이 위 보스 막대 · 아래 스킬 칸을 가리지 않는다', rbOv.out.length === 0 && rbOv.seen.length === 3, rbOv.out.join(', '));
  await shot('raid-book-1280');
  await tap('Escape'); await b.sleep(150);
  ok('토벌: Esc = 스킬북만 닫힘 (토벌은 그대로)', (await b.eval('document.querySelector("[data-skillbook]").hidden')) && (await RD('G.state().phase')) === 'fight');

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
  const solo = await b.eval('(function(){ var e = document.querySelector("[data-skillbook]"); if (!e || e.hidden) return null; var o = {}; [].forEach.call(e.querySelectorAll("[data-sbrow]"), function (r) { o[r.getAttribute("data-sbrow")] = r.getAttribute("data-lv"); }); return o; })()');
  const demo = await b.eval('(function(){ var s = DL.Raid.DEMO.player.skills, o = {}; Object.keys(s).forEach(function (k) { o[k] = String(s[k].level); }); return o; })()');
  ok('토벌 시험판: K = 스킬북, 레벨 = 그 판의 나(DL.Raid.DEMO)', !!solo && ['dash', 'bubble', 'whirl', 'tide'].every((k) => solo[k] === demo[k]), JSON.stringify(solo));
  await tap('KeyK');
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n작은 지도 · 스킬북 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
