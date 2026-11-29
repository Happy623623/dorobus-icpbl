// node 프로토타입/tests/e2e/rail3d.e2e.mjs [사진폴더] — 롤러코스터 레일 깔기 3D 시험판(rail3d.html)을 크롬에서
// ① 출발 → 키로 걷고 Space 로 탁탁탁 ② 나를 '부수는 봇'으로 바꿔 40초 달려 역(신호등)까지 ③ 콘솔 오류 0. 바빌론은 CDN(인터넷 필요).
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'rail3d.html')).href;
const SHOTS = process.argv[2] || process.env.SHOTS || null;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9347 });
const key = (type, code, k) => b.send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: { Space: 32, ArrowRight: 39, ArrowUp: 38 }[code] });
try {
  await b.goto(PAGE);
  ok('3D 판이 뜬다 (바빌론 · 출발 단추)', await b.waitFor('!!window.DL && !!DL.railDebug && !!document.querySelector("[data-go]")', 20000));
  if (SHOTS) await b.shot(join(SHOTS, 'rail3d-start.png'));
  await b.eval('document.querySelector("[data-go]").click(); true');
  await b.sleep(3600);
  const st = () => b.eval('(function(){ var s = DL.railDebug.game().state(); return { phase: s.phase, s: s.s, track: s.track.length, signals: s.signals, x: s.players[0].x, hits: s.__hits || 0 }; })()');
  await b.eval('(function(){ var s = DL.railDebug.game().state(); var orig = DL.RailRun.step; window.__hitCount = 0; })(); true');
  const a = await st();
  ok('출발 뒤 열차가 달린다', a.phase === 'run', JSON.stringify(a));
  await key('keyDown', 'ArrowRight', 'ArrowRight'); await b.sleep(500); await key('keyUp', 'ArrowRight', 'ArrowRight');
  const c = await st();
  ok('방향키로 걷는다', c.x > a.x + 0.5, a.x.toFixed(1) + ' → ' + c.x.toFixed(1));
  for (let i = 0; i < 6; i++) { await key('keyDown', 'Space', ' '); await b.sleep(60); await key('keyUp', 'Space', ' '); await b.sleep(120); }
  if (SHOTS) await b.shot(join(SHOTS, 'rail3d-run.png'));
  // 나를 '부수는 봇'으로 (시험 전용) — 둘이 잘하면 역까지 가는지
  await b.eval('(function(){ var p = DL.railDebug.game().state().players[0]; p.bot = true; p.role = "gather"; })(); true');
  const reached = await b.waitFor('DL.railDebug.game().state().signals >= 1 || DL.railDebug.game().state().phase === "lose"', 60000, 500);
  const d = await st();
  ok('둘이 달리면 역에 닿아 신호등이 켜진다', reached && d.signals >= 1, JSON.stringify(d));
  if (SHOTS) await b.shot(join(SHOTS, 'rail3d-station.png'));
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n레일 3D 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
