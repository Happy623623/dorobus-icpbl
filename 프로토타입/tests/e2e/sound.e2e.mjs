// node 프로토타입/tests/e2e/sound.e2e.mjs — CC0 소리(js/sound.js)를 http 로 열어 크롬에서
// ① http 로 열면 효과음 파일이 읽힌다(DL.Sound.loaded() > 0 · 못 읽은 파일 0) ② 시작 → 오프닝 동안은 배경음 없음 → 싸움 시작 = 토벌 배경음이 진짜로 돈다
// ③ Q(물살 돌진) · W(물방울 감옥)를 진짜 키 · 클릭으로 쓰면 그 이름의 진짜 소리가 나간다(합성음이 아니라 파일 — DL.Sound.stats 로 센다)
// ④ M = 소리 끄기/켜기 ⑤ 코스터 판(coaster.html)은 코스터 배경음 · 앱(index.html) 화면마다 배경음 · 앱 소리 단추 ⑥ file:// 이면 아무것도 읽지 않고(합성음으로) 오류 없음 ⑦ 콘솔 오류 0.
// 정적 파일 서버는 이 시험이 띄운다(프로토타입/ 폴더 그대로). 바빌론은 CDN(인터넷 필요).
import { launch } from './cdp.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };
const server = createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  try { const body = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(body); }
  catch (e) { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port + '/';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };
const b = await launch({ port: 9357 });
const G = 'DL.raidDebug.game()';
const VK = { KeyQ: 81, KeyW: 87, KeyM: 77, Space: 32 };
const key = async (code) => {
  const k = code === 'Space' ? ' ' : code.slice(3).toLowerCase();
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: VK[code] }); await b.sleep(40);
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: VK[code] }); await b.sleep(60);
};
const mouse = async (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button = 'left') => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };
const center = (sel) => b.eval(`(function(){ var r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const stats = () => b.eval('DL.Sound.stats()');
// 롤롤이가 쉬게 하고 나를 보스 앞 6칸에 세운다(raid.e2e 와 같은 방법)
const calm = () => b.eval(`(function(){ var s = ${G}.state(); s.boss.idleT = 99; s.boss.move = null; s.boss.act = { kind: 'hold', until: 1e9 }; s.teles.forEach(function(t){ t.done = true; }); s.teles = []; s.queue = []; var m = s.players[0]; m.hp = m.hpMax; m.down = false; m.dodge = null; m.dash = null; m.dodgeCd = 0; var a = Math.atan2(m.x - s.boss.x, m.z - s.boss.z); m.x = s.boss.x + Math.sin(a) * 6; m.z = s.boss.z + Math.cos(a) * 6; m.moveTo = null; Object.keys(m.cds).forEach(function (k) { m.cds[k] = 0; }); return true; })()`);

try {
  // ① http 로 열면 파일이 읽힌다
  await b.goto(BASE + 'raid.html?seed=5');
  ok('토벌 판이 뜬다 (http)', await b.waitFor('!!window.DL && !!DL.Sound && !!DL.raidDebug && !!document.querySelector("[data-go]")', 25000));
  await b.eval('DL.Sound.ready().then(function(){ return true; })');
  const s0 = await stats();
  const want = await b.eval('Object.keys(DL.Sound.SFX).reduce(function (n, k) { return n + DL.Sound.SFX[k].files.length; }, 0)');
  ok('효과음 파일이 다 읽힌다 (DL.Sound.loaded() > 0 · 못 읽은 것 0)', s0.loaded > 0 && s0.loaded >= want && s0.failed === 0, JSON.stringify({ loaded: s0.loaded, want, failed: s0.failed }));
  ok('이름표의 소리마다 파일이 있다 (pew · splash · hit · jWin …)', await b.eval('Object.keys(DL.Sound.SFX).every(DL.Sound.has)'));

  // ② 시작 단추 = 진짜 클릭(소리 열기) → 오프닝 중엔 배경음 없음 → Space 로 넘기면 토벌 배경음
  await click(await center('[data-go]'));
  await b.sleep(300);
  const i0 = await b.eval(`({ intro: ${G}.inIntro(), cur: DL.Sound.current(), state: DL.Sound.stats().state })`);
  ok('첫 클릭에 소리가 열린다 · 오프닝 동안은 배경음 없음(오프닝 제 소리)', i0.intro && i0.cur === null && i0.state === 'running', JSON.stringify(i0));
  await key('Space');
  ok('싸움 시작 = 토벌 배경음(raid)이 진짜로 돈다', await b.waitFor(`DL.Sound.current() === 'raid' && DL.Sound.musicOn('raid')`, 10000), JSON.stringify(await b.eval('({ cur: DL.Sound.current(), on: DL.Sound.musicOn("raid") })')));
  ok('시작 징글(jGo)은 파일 소리', ((await stats()).byName.jGo || 0) >= 1);

  // ③ 스킬 = 진짜 소리
  await calm();
  const sp = await b.eval(`(function(){ var s = ${G}.state(); return ${G}.ground(s.boss.x, s.boss.z); })()`);
  const before = await stats();
  // 내 스킬 그림(SkillFX.cast, 크기 1 = 내 것)도 센다 — 조작이 낸 사건이 다음 걸음에 지워져 내 스킬 그림 · 소리가 안 나던 버그(12/4)가 다시 안 나게
  await b.eval('(function(){ window.__fx = []; var FC = DL.SkillFX.cast; DL.SkillFX.cast = function (sc, o) { if (o.scale === 1) window.__fx.push(o.id); return FC.apply(this, arguments); }; return true; })()');
  for (const code of ['KeyQ', 'KeyW']) { await key(code); await mouse('mouseMoved', sp.x, sp.y); await b.sleep(60); await click(sp); await b.sleep(500); }
  const after = await stats();
  const myFx = await b.eval('window.__fx');
  ok('내 스킬은 그림도 그 자리에서 한 번씩만 나간다 (Q · W — 두 번 그리지 않음)', myFx.filter((x) => x === 'dash').length === 1 && myFx.filter((x) => x === 'bubble').length === 1, JSON.stringify(myFx));
  const d = (n) => (after.byName[n] || 0) - (before.byName[n] || 0);
  ok('Q 물살 돌진 = 휙(whoosh) · W 물방울 감옥 = 보글(plop) 파일 소리가 나간다', d('whoosh') >= 1 && d('plop') >= 1 && after.plays > before.plays, JSON.stringify({ whoosh: d('whoosh'), plop: d('plop'), plays: after.plays - before.plays }));

  // ④ M = 끄기 / 켜기
  await key('KeyM');
  const m1 = await b.eval('DL.Sound.muted()');
  await key('KeyM');
  const m2 = await b.eval('DL.Sound.muted()');
  ok('M = 소리 끄기 → 다시 켜기', m1 === true && m2 === false);

  // ⑤ 코스터 판 = 코스터 배경음
  await b.goto(BASE + 'coaster.html');
  ok('코스터 판이 뜬다 (http)', await b.waitFor('!!window.DL && !!DL.Sound && !!document.querySelector("canvas")', 25000));
  await click({ x: 640, y: 360 });
  ok('코스터 판 = 코스터 배경음(coaster)이 돈다', await b.waitFor(`DL.Sound.current() === 'coaster' && DL.Sound.musicOn('coaster')`, 10000), JSON.stringify(await b.eval('({ cur: DL.Sound.current(), st: DL.Sound.stats() })')));

  // ⑤-2 앱(index.html 발표 모드): 시작 · 대시보드 · 마이룸 = lobby · 섬 = island · 토벌 결과(7) = result · 앱 소리 단추(DL.audio.muted) = 같은 끄기
  await b.goto(BASE + 'index.html?present=1');
  ok('앱이 뜬다 (http)', await b.waitFor('!!window.DL && !!DL.Sound && !!DL.appDebug && !!DL.Main && DL.UI && DL.UI.worldReady', 40000, 200));
  await click({ x: 640, y: 600 });
  ok('시작 화면 = lobby 배경음', await b.waitFor(`DL.state.screen === 'title' && DL.Sound.current() === 'lobby' && DL.Sound.musicOn('lobby')`, 10000), JSON.stringify(await b.eval('({ scr: DL.state.screen, cur: DL.Sound.current(), st: DL.Sound.stats() })')));
  await b.eval("DL.Main.go('island'); true");
  ok('섬 = island 배경음', await b.waitFor(`DL.state.screen === 'island' && DL.Sound.current() === 'island' && DL.Sound.musicOn('island')`, 20000), JSON.stringify(await b.eval('({ scr: DL.state.screen, cur: DL.Sound.current() })')));
  await b.waitFor('DL.appDebug.hub.ready()', 15000);
  await b.eval('DL.appDebug.go(7); true');
  ok('토벌 결과(7) = result 배경음', await b.waitFor(`DL.Sound.current() === 'result' && DL.Sound.musicOn('result')`, 10000), JSON.stringify(await b.eval('({ step: DL.appDebug.step(), cur: DL.Sound.current() })')));
  const am = await b.eval('(function(){ DL.audio.muted = true; var a = DL.Sound.muted(); DL.audio.muted = false; return [a, DL.Sound.muted(), DL.audio.muted]; })()');
  ok('앱 소리 단추(DL.audio.muted) = DL.Sound 끄기와 같은 값', am[0] === true && am[1] === false && am[2] === false, JSON.stringify(am));

  // ⑥ file:// = 아무것도 안 읽고 합성음으로, 오류 없음
  await b.goto(pathToFileURL(join(ROOT, 'raid.html')).href + '?seed=5');
  ok('file:// 로 열어도 뜬다', await b.waitFor('!!window.DL && !!DL.Sound && !!DL.raidDebug', 25000));
  await b.sleep(500);
  const f0 = await stats();
  ok('file:// = 파일을 읽지 않는다(합성음으로) · play() 는 false', f0.loaded === 0 && f0.failed === 0 && (await b.eval('DL.Sound.play("hit")')) === false, JSON.stringify(f0));

  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close(); server.close();
}
console.log('\nCC0 소리 크롬 결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
