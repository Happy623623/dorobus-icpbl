// node 프로토타입/tests/e2e/island-art.e2e.mjs [사진폴더] — 섬 그림(기획/28 B): 아이 · 소품 · 롤러코스터 · 마이룸이 CC0 모델로 갈아입는가
// ① 묶음(cc0-models.js) = glb ② demo.html 섬: 나 + 봇 모두 KayKit 모델(찰흙 0) · 소품 키트 넷(나무 · 꽃 · 바위 · 가로등 · 의자 · 레일) · 읽기 실패 0
// ③ 우클릭으로 걷는다 · 걷는 동안 달리기 동작(Running_A) · 서면 쉬기(Idle) · 스킬 동작(물방울 폭탄 = Throw)
// ④ 나무 터널 이상 현상 구역의 시든 나무 · 부서진 레일도 갈아입음 ⑤ 마이룸 가구 · 내 모델 ⑥ 모델을 못 읽으면 찰흙 그대로 · 걷기 그대로 · 오류 0 ⑦ 콘솔 오류 0
// 2차(기획/28 B): ⑧ 다시 빚은 우리 기구(점검대 · 승강장 · 전광판 틀 · 하모니아 · 회전목마 · 관람차 데크 · 인포메이션 · 포털 틀)가 있고 움직인다 · 꽃 여러 종 · 노점
// ⑨ 물살 파도(tide)가 다 줄 때 납작한 파도가 까만 호로 그려지지 않는다(12/4 광장 검은 호) ⑩ 그리는 시간 ≤ 찰흙(?models=off)의 1.5배
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'index.html')).href + '?present=1';   // 진짜 앱 발표 모드(12/4 A: demo.html → index.html?present=1)
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const pk = spawnSync(process.execPath, [join(HERE, '..', '..', 'tools', 'pack-models.mjs'), '--check'], { encoding: 'utf8' });
ok('묶음 cc0-models.js = assets/cc0/**.glb (pack-models.mjs --check)', pk.status === 0, (pk.stdout || pk.stderr).trim());

const b = await launch({});
const mouse = (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const rclick = async (p) => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, 'right'); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, 'right'); };
async function island(extra = '') {
  b.errors.length = 0;
  await b.goto(PAGE + extra);
  const up = await b.waitFor('!!window.DL && !!DL.appDebug && !!DL.UI && DL.UI.worldReady && DL.Main.worldOK()', 60000, 200);
  if (!up) return false;
  await b.eval('DL.appDebug.go(2); true');   // 발표 2단계 = 섬
  if (!(await b.waitFor('DL.appDebug.step() === 2 && DL.appDebug.hub.ready()', 15000))) return false;
  await b.sleep(1500);
  return true;
}
// 그리는 시간(ms): 광장 · 넓게 본 섬 두 자리에서 장면 그리기 31번의 가운데 값(pass 1 과 같은 방법 — scene.render + 픽셀 하나 읽기로 GPU 를 기다림)
async function frameCost() {
  const out = {};
  const P = await b.eval('DL.appDebug.hub.places');
  for (const [k, setup] of [['plaza', `DL.appDebug.hub.teleport(${P.sign.x * 0.7}, ${P.sign.z * 0.7}); DL.World.view.lookAt(${P.sign.x * 0.8}, ${P.sign.z * 0.8});`],
    ['wide', `DL.appDebug.hub.teleport(${P.sign.x * 0.3}, ${P.sign.z * 0.3}); var c = DL.World.scene().activeCamera; c.upperRadiusLimit = 200; c.radius = 75; c.upperBetaLimit = 1.5; c.lowerBetaLimit = 0.3; c.beta = 0.85;`]]) {
    await b.eval(`(function(){ DL.World.quality = 'fixed'; ${setup} return true; })()`);
    await b.sleep(1500);
    out[k] = await b.eval(`(function(){ var sc = DL.World.scene(), gl = sc.getEngine()._gl, px = new Uint8Array(4), t = [];
      for (var i = 0; i < 31; i++) { var t0 = performance.now(); sc.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - t0); }
      t.sort(function (a, b) { return a - b; }); return +t[15].toFixed(2); })()`);
  }
  return out;
}
// 우클릭 걷기 — 걷는 동안 동작 · 다 걸은 뒤 거리
async function walk(dx, dz) {
  const me0 = await b.eval('DL.appDebug.hub.me()');
  const t = await b.eval(`DL.appDebug.hub.screen(${me0.x + dx}, ${me0.z + dz}, 0)`);
  await rclick(t);
  await b.sleep(250);
  const mid = await b.eval('DL.World.player.anim()');
  await b.sleep(1200);
  const me1 = await b.eval('DL.appDebug.hub.me()');
  // 다 걸었으면(이상 현상을 쫓아가는 중이면 세운다) 쉬기로 돌아오나
  if (!(await b.waitFor('!DL.World.playerPos().moving', 2500))) await b.eval('DL.World.player.stop(); true');
  await b.sleep(400);
  return { mid, end: await b.eval('DL.World.player.anim()'), walked: Math.hypot(me1.x - me0.x, me1.z - me0.z) };
}

try {
  // ② 모델 있음
  ok('섬이 뜬다 (index.html?present=1 → 2단계 섬)', await island());
  const loaded = await b.waitFor('(function(){ var a = DL.World.art(); return a.clay === 0 && a.models >= 4 && a.dress && a.dress.trees > 0; })()', 20000);
  const art = await b.eval('DL.World.art()');
  ok('나 + 봇 모두 KayKit 모델 (찰흙 아이 0) · 토벌 파티와 같은 몸 표', loaded && art.clay === 0 && art.models === art.bots + 1, JSON.stringify({ models: art.models, clay: art.clay, bots: art.bots }));
  const d = art.dress || {};
  ok('소품 키트 다섯 · 나무 · 꽃 · 바위 · 가로등 · 의자 · 롤러코스터 레일 · 기둥이 모델로', d.kits && d.kits.length === 5 && d.trees > 100 && d.flowers > 20 && d.rocks > 10 && d.lamps > 8 && d.benches > 3 && d.coaster && d.coaster.segs > 40 && d.coaster.sups > 5, JSON.stringify(d));
  const st = await b.eval('DL.Models.status()');
  ok('모델 읽기 실패 0', st.failed.length === 0 && st.loaded.length >= 7, JSON.stringify(st));
  const clayOn = await b.eval(`(function(){ var sc = DL.World.scene(), names = ['ft', 'fb', 'fc', 'flower', 'bush', 'lpost', 'benches', 'c-rails', 'c-spine', 'c-tie', 'c-sup', 'beach-rocks', 'bt-crown', 'wide-flower', 'pl-main-street-stalls'];
    return sc.meshes.filter(function (m) { return names.indexOf(m.name) >= 0 && m.isEnabled(); }).map(function (m) { return m.name; }); })()`);
  ok('갈아입은 찰흙 소품은 숨김 (나무 · 꽃 · 덤불 · 가로등 · 의자 · 레일 · 바위 · 고목 잎)', clayOn.length === 0, JSON.stringify(clayOn));
  if (SHOTS) await b.shot(join(SHOTS, 'island-art.png'));
  // ⑧ 다시 빚은 기구 · 꽃 · 노점
  ok('꽃 여러 종(꽃 키트 6종 이상) · 넓힌 섬 꽃 · 정문 거리 노점 10채가 모델로', d.flowerKinds >= 6 && d.wideFlowers > 50 && d.stalls === 10, JSON.stringify({ kinds: d.flowerKinds, wide: d.wideFlowers, stalls: d.stalls }));
  const rides = await b.eval(`(function(){ var sc = DL.World.scene(), need = ['console-coaster', 'console-harmonia', 'console-wheel', 'console-sign', 'station', 'sign-frame-art', 'h-base', 'h-tower', 'car-base', 'car-deck', 'horse0', 'horse5', 'deck', 'info-desk', 'portal-frame'];
    var have = {}; sc.meshes.forEach(function (m) { if (m.isEnabled() && need.indexOf(m.name) >= 0) have[m.name] = (have[m.name] || 0) + m.getTotalVertices(); });
    return { missing: need.filter(function (n) { return !have[n]; }), rounded: (have['console-coaster'] || 0) > 2000 }; })()`);
  ok('우리 기구를 다시 빚음: 점검대 넷 · 승강장 · 전광판 틀 · 하모니아 · 회전목마(마루 · 목마) · 관람차 데크 · 인포메이션 · 포털 틀 (둥근 도형)', rides.missing.length === 0 && rides.rounded, JSON.stringify(rides));
  const snap = `(function(){ var sc = DL.World.scene(), g = function (n) { return sc.getTransformNodeByName(n) || sc.getMeshByName(n); };
    var e = function (n) { var m = sc.getMaterialByName(n); return m ? +(m.emissiveColor.r + m.emissiveColor.g + m.emissiveColor.b).toFixed(3) : null; };
    return { spin: +g('car-spin').rotation.y.toFixed(3), horse: +g('hb0').position.y.toFixed(3), nod: +g('hb0').rotation.x.toFixed(3), cube: +g('car-cube0').rotation.y.toFixed(3),
      bulbA: e('sign-bulb-a'), base: e('h-baselights'), beacon: e('beacon-coaster'), wheel: +g('wheel-spin').rotation.z.toFixed(3), gear: +g('gi0').rotation.y.toFixed(3), toy: DL.World.art().toyAnim }; })()`;
  const s0 = await b.eval(snap); await b.sleep(700); const s1 = await b.eval(snap);
  const moved = ['spin', 'horse', 'nod', 'cube', 'bulbA', 'base', 'beacon', 'gear'].filter((k) => s0[k] !== s1[k]);
  ok('기구가 움직인다: 회전목마 돌기 · 목마 오르내림 · 끄덕임 · 파란 큐브 · 전광판 전구 흐름 · 하모니아 받침 숨쉬기 · 점검대 경광등 · 톱니', moved.length === 8 && s1.toy >= 8, JSON.stringify({ moved, s0, s1 }));
  // ⑨ 검은 호: 물살 파도 3단계를 쓰고, 파도가 다 줄어드는 동안 납작(높이 0)한 파도가 켜져 있지 않고 화면에 갑자기 까만 점이 늘지 않는다
  const arc = await b.eval(`new Promise(function (done) {
    var sc = DL.World.scene(), e = sc.getEngine(), gl = e._gl, W = e.getRenderWidth(), H = e.getRenderHeight(), px = new Uint8Array(W * H * 4), hist = [], flat = 0, fr = 0;
    function dark() { gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); var n = 0; for (var y = 0; y < H; y += 2) for (var x = 0; x < W; x += 2) { var i = (y * W + x) * 4; if (px[i] < 20 && px[i + 1] < 20 && px[i + 2] < 24) n++; } return n; }
    var base = []; var ob = sc.onAfterRenderObservable.add(function () {
      fr++;
      if (fr < 12) { base.push(dark()); if (fr === 11) DL.appDebug.hub.cast('tide', 3); return; }
      sc.meshes.forEach(function (m) { if (m.name === 'fxwave' && m.material && m.isEnabled() && Math.abs(m.scaling.y) < 0.01) flat++; });
      if (fr % 2 === 0) hist.push(dark());
      if (fr > 12 + 200) { sc.onAfterRenderObservable.remove(ob); base.sort(function (a, b) { return a - b; }); done({ flat: flat, base: base[base.length >> 1], max: Math.max.apply(null, hist) }); }
    });
  })`);
  ok('물살 파도가 다 줄어도 까만 호가 그려지지 않는다 (납작한 파도 0 · 까만 점 급증 없음)', arc.flat === 0 && arc.max <= arc.base + 250, JSON.stringify(arc));
  const costModels = await frameCost();
  // ③ 걷기 · 동작
  await b.sleep(600);
  ok('가만히 = 쉬기(Idle)', (await b.eval('DL.World.player.anim()')) === 'Idle', await b.eval('DL.World.player.anim()'));
  const w = await walk(5, 3);
  ok('우클릭으로 걷는다 · 걷는 동안 달리기(Running_A) · 서면 쉬기(Idle)', w.walked > 2 && w.mid === 'Running_A' && w.end === 'Idle', JSON.stringify(w));
  await b.eval('DL.appDebug.hub.cast("bubble", 1); true');
  let ca = ''; for (let i = 0; i < 10 && ca !== 'Throw'; i++) { await b.sleep(40); ca = await b.eval('DL.World.player.anim()'); }
  ok('섬에서 스킬을 쓰면 스킬 동작(물방울 폭탄 = Throw)', ca === 'Throw', ca);
  const botAnims = await b.eval('DL.World.art().anims');
  ok('봇도 동작이 돈다 (Idle · Running_A 등)', botAnims.slice(1).every((a) => !!a), JSON.stringify(botAnims));
  // ④ 이상 현상 구역
  const zoneOk = await b.waitFor('(function(){ var z = DL.World.art().dress.zone; return !!z && z.trees > 0 && z.rails > 0; })()', 10000);
  ok('나무 터널 이상 현상 구역: 시든 나무 · 부서진 레일도 모델로', zoneOk, JSON.stringify((await b.eval('DL.World.art().dress')).zone));
  // ⑤ 마이룸
  await b.eval('DL.World.show("room").then(function () { return true; })');
  await b.sleep(800);
  const room = await b.eval('({ r: DL.IslandDress.roomStatus(), me: DL.World.art().room })');
  ok('마이룸: 가구가 모델로 · 내 아이도 모델', room.r && room.r.pieces >= 6 && room.me, JSON.stringify(room));
  if (SHOTS) await b.shot(join(SHOTS, 'island-art-room.png'));
  ok('콘솔 오류 0 (모델 있음)', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));

  // ⑥ 모델을 못 읽으면: 묶음도 없고 fetch 도 막히면 → 찰흙 그대로 · 걷기 그대로 · 오류 0
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.DL = window.DL || {}; Object.defineProperty(window.DL, 'ModelData', { get: function () { return undefined; }, set: function () {}, configurable: false });" });
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: "(function () { var f = window.fetch; window.fetch = function (u) { if (String(u).indexOf('assets/cc0') >= 0) return Promise.reject(new TypeError('시험: 막음')); return f.apply(this, arguments); }; })();" });
  ok('모델을 막아도 섬이 뜬다', await island());
  await b.sleep(1500);
  const fb = await b.eval(`({ a: DL.World.art(), fails: DL.Models.status().failed.length, clay: DL.World.scene().meshes.filter(function (m) { return (m.name === 'ft' || m.name === 'lpost' || m.name === 'c-rails') && m.isEnabled(); }).length })`);
  ok('모델을 못 읽으면 찰흙 그대로 (아이 · 나무 · 가로등 · 레일)', fb.a.models === 0 && fb.a.clay === fb.a.bots + 1 && fb.fails > 0 && fb.clay === 3, JSON.stringify(fb));
  const w2 = await walk(-4, 3);
  ok('찰흙이어도 우클릭으로 걷는다 (동작 이름 없음 = 찰흙 걷기)', w2.walked > 2 && w2.mid === null, JSON.stringify(w2));
  if (SHOTS) await b.shot(join(SHOTS, 'island-art-fallback.png'));
  ok('콘솔 오류 0 (모델 없음)', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
  // ⑩ 그리는 시간: 찰흙(?models=off, 같은 섬)과 견줘 1.5배 이하(기획/28 B — 노트북 성능). 다른 시험이 같이 돌면 흔들려서 찰흙은 두 번 재어 큰 쪽을 쓴다
  ok('찰흙(models=off) 섬도 뜬다', await island('&models=off'));
  await b.sleep(1200);
  const costClay = await frameCost(), again = await frameCost();
  const ratio = {}; for (const k of Object.keys(costClay)) ratio[k] = +(costModels[k] / Math.max(costClay[k], again[k])).toFixed(2);
  ok('그리는 시간 ≤ 찰흙의 1.5배 (광장 · 넓게 본 섬)', Object.values(ratio).every((r) => r <= 1.5), JSON.stringify({ models: costModels, clay: costClay, clay2: again, ratio }));
} catch (e) { ok('시험이 끝까지 돈다', false, String(e && e.stack || e)); }
finally { b.close(); }
console.log(`\n섬 그림 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
