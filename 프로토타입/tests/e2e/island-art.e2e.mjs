// node 프로토타입/tests/e2e/island-art.e2e.mjs [사진폴더] — 섬 그림(기획/28 B): 아이 · 소품 · 롤러코스터 · 마이룸이 CC0 모델로 갈아입는가
// ① 묶음(cc0-models.js) = glb ② demo.html 섬: 나 + 봇 모두 KayKit 모델(찰흙 0) · 소품 키트 넷(나무 · 꽃 · 바위 · 가로등 · 의자 · 레일) · 읽기 실패 0
// ③ 우클릭으로 걷는다 · 걷는 동안 달리기 동작(Running_A) · 서면 쉬기(Idle) · 스킬 동작(물방울 폭탄 = Throw)
// ④ 나무 터널 이상 현상 구역의 시든 나무 · 부서진 레일도 갈아입음 ⑤ 마이룸 가구 · 내 모델 ⑥ 모델을 못 읽으면 찰흙 그대로 · 걷기 그대로 · 오류 0 ⑦ 콘솔 오류 0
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
async function island() {
  b.errors.length = 0;
  await b.goto(PAGE);
  const up = await b.waitFor('!!window.DL && !!DL.appDebug && !!DL.UI && DL.UI.worldReady && DL.Main.worldOK()', 60000, 200);
  if (!up) return false;
  await b.eval('DL.appDebug.go(2); true');   // 발표 2단계 = 섬
  if (!(await b.waitFor('DL.appDebug.step() === 2 && DL.appDebug.hub.ready()', 15000))) return false;
  await b.sleep(1500);
  return true;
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
  ok('소품 키트 넷 · 나무 · 꽃 · 바위 · 가로등 · 의자 · 롤러코스터 레일 · 기둥이 모델로', d.kits && d.kits.length === 4 && d.trees > 100 && d.flowers > 20 && d.rocks > 10 && d.lamps > 8 && d.benches > 3 && d.coaster && d.coaster.segs > 40 && d.coaster.sups > 5, JSON.stringify(d));
  const st = await b.eval('DL.Models.status()');
  ok('모델 읽기 실패 0', st.failed.length === 0 && st.loaded.length >= 7, JSON.stringify(st));
  const clayOn = await b.eval(`(function(){ var sc = DL.World.scene(), names = ['ft', 'fb', 'fc', 'flower', 'bush', 'lpost', 'benches', 'c-rails', 'c-spine', 'c-tie', 'c-sup', 'beach-rocks', 'bt-crown'];
    return sc.meshes.filter(function (m) { return names.indexOf(m.name) >= 0 && m.isEnabled(); }).map(function (m) { return m.name; }); })()`);
  ok('갈아입은 찰흙 소품은 숨김 (나무 · 꽃 · 덤불 · 가로등 · 의자 · 레일 · 바위 · 고목 잎)', clayOn.length === 0, JSON.stringify(clayOn));
  if (SHOTS) await b.shot(join(SHOTS, 'island-art.png'));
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
} catch (e) { ok('시험이 끝까지 돈다', false, String(e && e.stack || e)); }
finally { b.close(); }
console.log(`\n섬 그림 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
