// node 프로토타입/tests/e2e/gfx.e2e.mjs [사진폴더] — 그림 비교판(js/gfx.js) 이 켜지는지 · 안 붙이면 아무것도 안 하는지
// ① 기본 = hi(영균 12/5 테두리 선 뺌) · ?gfx=off 면 DL.Gfx.mode = '' · apply 를 한 번도 안 부름(섬 · 토벌 예전 그대로)
// ② 앱 섬(index.html?screen=island)&gfx=hi · toon: 섬이 뜨고 걸을 수 있고(우클릭) · 3겹 그림자 · (toon) 테두리 선 · 콘솔 오류 0
// ③ raid.html?gfx=hi · ?gfx=toon&cam=low: 토벌이 뜨고 시작 · 스킬이 나간다 · 콘솔 오류 0. 바빌론은 CDN(인터넷 필요).
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const url = (f, q) => pathToFileURL(join(HERE, '..', '..', f)).href + (q ? '?' + q : '');
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };
const b = await launch({ port: 9363 });
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'gfx-' + name + '.png')); };
const mouse = (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button) => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };

async function island(q) {
  b.errors.length = 0;
  await b.goto(url('index.html', 'screen=island&' + q));   // 앱 섬(12/4 이식 — demo.html 은 앱 발표 모드로 넘긴다)
  const up = await b.waitFor('!!window.DL && !!DL.appDebug && DL.state.screen === "island" && DL.RaidFlow.active() && DL.appDebug.hub.ready()', 60000, 200);
  if (!up) return { up };
  await b.eval('DL.MobaControls.noLock = true');
  await b.sleep(1500);
  const me0 = await b.eval('DL.appDebug.hub.me()');
  const t = await b.eval(`DL.appDebug.hub.screen(${me0.x + 3}, ${me0.z + 2}, 0)`);
  await click(t, 'right'); await b.sleep(1200);
  const me1 = await b.eval('DL.appDebug.hub.me()');
  const g = await b.eval('(function(){ var x = DL.Gfx.last.island; return x ? { csm: x.csm, ink: x.ink.length, shade: !!DL.World.scene()._dlShade } : null; })()');
  return { up, g, walked: Math.hypot(me1.x - me0.x, me1.z - me0.z), errors: b.errors.slice() };
}
async function raid(q) {
  b.errors.length = 0;
  await b.goto(url('raid.html', q));
  const up = await b.waitFor('!!window.DL && !!DL.raidDebug && !!document.querySelector("[data-go]")', 30000);
  if (!up) return { up };
  await b.eval('document.querySelector("[data-go]").click(); true');
  await b.sleep(1500);
  const hp0 = await b.eval('DL.raidDebug.game().state().boss.hp');
  await b.eval('DL.raidDebug.game().fx("tide", 3); true');
  await b.sleep(1500);
  const s = await b.eval('(function(){ var G = DL.raidDebug.game(), x = DL.Gfx.last.raid; return { phase: G.state().phase, fps: G.stats().fps, g: x ? { ink: x.ink.length } : null }; })()');
  return { up, hp0, ...s, errors: b.errors.slice() };
}

try {
  // ① gfx=off 면 그대로 · 아무것도 안 붙이면 hi
  await b.goto(url('raid.html', 'seed=5&intro=0'));
  await b.waitFor('!!window.DL && !!DL.Gfx', 30000);
  ok('기본 그림 = hi (테두리 선 없음)', (await b.eval('DL.Gfx.mode')) === 'hi');
  await b.goto(url('raid.html', 'gfx=off&seed=5&intro=0'));
  await b.waitFor('!!window.DL && !!DL.raidDebug && !!document.querySelector("[data-go]")', 30000);
  const plain = await b.eval('({ mode: DL.Gfx.mode, last: Object.keys(DL.Gfx.last).length, fov: DL.raidDebug.game().scene().activeCamera.fov })');
  ok('gfx=off: DL.Gfx.mode = "" · apply 안 부름 · 토벌 카메라 화각 0.78 그대로', plain.mode === '' && plain.last === 0 && Math.abs(plain.fov - 0.78) < 1e-6, JSON.stringify(plain));

  // ② 섬
  for (const [q, toon] of [['gfx=hi', false], ['gfx=toon', true]]) {
    const r = await island(q);
    ok(`섬 ?${q}: 뜨고 · 그림 비교판이 붙는다(3겹 그림자${toon ? ' · 테두리 선' : ''})`, r.up && r.g && r.g.csm && r.g.shade && (toon ? r.g.ink > 0 : r.g.ink === 0), JSON.stringify(r.g));
    ok(`섬 ?${q}: 우클릭으로 걷는다`, r.walked > 1, (r.walked || 0).toFixed(2) + 'm');
    ok(`섬 ?${q}: 콘솔 오류 0`, r.errors && r.errors.length === 0, (r.errors || []).slice(0, 3).join(' | '));
    await shot('island-' + q.replace(/\W/g, ''));
  }
  // ③ 토벌
  for (const [q, toon] of [['gfx=hi&seed=5&intro=0', false], ['gfx=toon&cam=low&seed=5&intro=0', true]]) {
    const r = await raid(q);
    ok(`토벌 ?${q}: 뜨고 싸움이 시작된다${toon ? ' · 테두리 선' : ''}`, r.up && r.phase === 'fight' && r.g && (toon ? r.g.ink > 0 : r.g.ink === 0), JSON.stringify({ phase: r.phase, g: r.g, fps: r.fps }));
    ok(`토벌 ?${q}: 콘솔 오류 0`, r.errors && r.errors.length === 0, (r.errors || []).slice(0, 3).join(' | '));
    await shot('raid-' + q.split('&')[0].replace(/\W/g, ''));
  }
} catch (e) { ok('시험이 끝까지 돈다', false, String(e && e.stack || e)); }
finally { b.close(); }
console.log(`\n그림 비교판: ${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
