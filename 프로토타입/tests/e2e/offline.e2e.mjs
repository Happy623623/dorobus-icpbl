// node 프로토타입/tests/e2e/offline.e2e.mjs — 인터넷이 없는 발표장(F 12/5): 바빌론 CDN(jsdelivr) · 구글 글꼴을 막고 로컬 서버로 연다
// ① 앱(index.html): vendor/ 의 같은 9.29.0 으로 3D 가 뜨고 시작 → 섬까지(조작 준비) · 모델(glb)을 읽는다(찰흙 0) · 콘솔 오류 0
// ② 토벌 판(raid.html) · 코스터 판(coaster.html)도 vendor 로 뜬다 · 오류 0 ③ 글꼴이 안 와도 한글이 시스템 글꼴로 보인다(글자 폭 0 아님)
// ④ .glb 를 안 내주는 곳: glb 를 막아도 cc0-models.js 묶음으로 모델
// 인터넷이 있을 때(CDN 이 됨)는 CDN 을 먼저 쓰고 vendor 는 읽지 않는다 — 이 시험은 막힌 쪽만 본다.
import { launch, serve } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };
const server = await serve();
const b = await launch({});
try {
  await b.send('Network.enable');
  await b.send('Network.setBlockedURLs', { urls: ['*cdn.jsdelivr.net*', '*fonts.googleapis.com*', '*fonts.gstatic.com*', '*unpkg.com*', '*cdnjs.cloudflare.com*'] });
  await b.send('Network.setCacheDisabled', { cacheDisabled: true });
  // ① 앱
  await b.goto(server.base + 'index.html?present=1');
  const up = await b.waitFor('!!window.BABYLON && !!window.DL && !!DL.Main', 60000, 100);
  const ver = await b.eval('(window.BABYLON && BABYLON.Engine && BABYLON.Engine.Version) || null');
  const vend = await b.eval('[].map.call(document.scripts, function (s) { return s.src; }).filter(function (u) { return /\\/vendor\\//.test(u); })');
  ok('CDN 을 막아도 vendor/ 의 바빌론 9.29.0 · glTF 로더로 뜬다', up && ver === '9.29.0' && vend.length === 2 && (await b.eval('!!BABYLON.GLTFFileLoader')), JSON.stringify({ ver, vend: vend.map((u) => u.split('/').pop()) }));
  await b.eval('DL.Main.go("island"); true');
  const isl = await b.waitFor('DL.RaidFlow && DL.RaidFlow.ready()', 90000, 200);
  await b.sleep(2000);
  const art = await b.eval('({ a: DL.World.art(), st: DL.Models.status() })');
  ok('인터넷 없이 시작 → 섬까지(조작 준비) · 아이 · 봇이 모델(찰흙 0) · 모델 읽기 실패 0', isl && art.a.models > 0 && art.a.clay === 0 && art.st.failed.length === 0 && art.st.loaded.length > 0, JSON.stringify({ models: art.a.models, clay: art.a.clay, loaded: art.st.loaded.length, failed: art.st.failed }));
  // ③ 글꼴: 웹 글꼴이 안 와도 한글이 보인다(시스템 한글 글꼴 — 글자 폭이 0 이 아니고 네모(두부)가 아님 ≈ 한 글자 폭이 글자 크기의 0.6 배 이상)
  const font = await b.eval(`(function(){ var c = document.createElement('canvas').getContext('2d'), fams = [getComputedStyle(document.body).fontFamily, getComputedStyle(document.documentElement).getPropertyValue('--font-display')];
    return fams.map(function (f) { c.font = '40px ' + f; return Math.round(c.measureText('도로랜드').width); }); })()`);
  ok('글꼴이 안 와도 한글이 시스템 글꼴로 그려진다 (네 글자 폭 > 100px)', font.every((w) => w > 100), JSON.stringify(font));
  if (SHOTS) await b.shot(join(SHOTS, 'offline-island.png'));
  await b.eval('DL.Main.go("dashboard"); true'); await b.sleep(800);
  if (SHOTS) await b.shot(join(SHOTS, 'offline-dashboard.png'));
  ok('콘솔 오류 0 (앱 · 인터넷 없음)', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
  // ④ .glb 를 안 내주는 곳(예: claude.ai 공유 페이지)에서도 모델: glb 를 막으면 묶음(cc0-models.js)으로 갈아탄다
  b.errors.length = 0;
  await b.send('Network.setBlockedURLs', { urls: ['*cdn.jsdelivr.net*', '*fonts.googleapis.com*', '*fonts.gstatic.com*', '*.glb'] });
  await b.goto(server.base + 'index.html?present=1');
  await b.waitFor('!!window.DL && !!DL.Main', 60000, 100);
  await b.eval('DL.Main.go("island"); true');
  await b.waitFor('DL.RaidFlow && DL.RaidFlow.ready()', 90000, 200);
  await b.waitFor('DL.World.art().models > 0', 30000, 200);
  const g = await b.eval('({ a: DL.World.art(), st: DL.Models.status(), bundle: !!(DL.ModelData && Object.keys(DL.ModelData).length) })');
  ok('.glb 를 못 받아도 묶음으로 갈아타 아이 · 봇이 모델(찰흙 0) · 모델 실패 0', g.bundle && g.a.models > 0 && g.a.clay === 0 && g.st.failed.length === 0, JSON.stringify({ models: g.a.models, clay: g.a.clay, failed: g.st.failed }));
  ok('콘솔 오류 0 (glb 막힘)', b.errors.filter((x) => !/\.glb/.test(x)).length === 0, b.errors.slice(0, 3).join(' | '));
  await b.send('Network.setBlockedURLs', { urls: ['*cdn.jsdelivr.net*', '*fonts.googleapis.com*', '*fonts.gstatic.com*', '*unpkg.com*', '*cdnjs.cloudflare.com*'] });
  // ② 토벌 · 코스터 시험판
  for (const [page, ready] of [['raid.html?seed=5', '!!window.DL && !!DL.raidDebug && !!document.querySelector("[data-go]")'], ['coaster.html', '!!window.BABYLON && !!document.querySelector("[data-go]")']]) {
    b.errors.length = 0;
    await b.goto(server.base + page);
    const r = await b.waitFor(ready, 60000, 200);
    await b.sleep(800);
    ok(page.split('?')[0] + ': 인터넷 없이 vendor 로 뜬다 · 오류 0', r && (await b.eval('BABYLON.Engine.Version')) === '9.29.0' && b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
  }
} catch (e) { ok('시험이 끝까지 돈다', false, String(e && e.stack || e)); }
finally { b.close(); server.close(); }
console.log(`\n인터넷 없음 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
