// node 프로토타입/tests/e2e/coaster.e2e.mjs [사진폴더] — 롤러코스터 레일 질주 시험판(coaster.html)을 크롬에서
// ① 출발 → 커서를 레일 끝 앞으로 옮겨 Space 로 레일 놓기 ② 나를 봇으로 바꿔 둘이 달려 역(신호등)까지 · 빨라짐 ③ 콘솔 오류 0. 바빌론은 CDN(인터넷 필요).
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'coaster.html')).href;
const SHOTS = process.argv[2] || process.env.SHOTS || null;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9349 });
const VK = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Space: 32 };
const tap = async (code) => { await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code === 'Space' ? ' ' : code, windowsVirtualKeyCode: VK[code] }); await b.sleep(50); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code === 'Space' ? ' ' : code, windowsVirtualKeyCode: VK[code] }); await b.sleep(60); };
const st = () => b.eval('(function(){ var s = DL.coasterDebug.game().state(); var e = s.track[s.track.length-1]; return { phase: s.phase, track: s.track.length, end: e, me: [s.players[0].x, s.players[0].z], v: s.v, signals: s.signals, stock: s.stock }; })()');
try {
  await b.goto(PAGE);
  ok('3D 판이 뜬다 (바빌론 · 출발 단추)', await b.waitFor('!!window.DL && !!DL.coasterDebug && !!document.querySelector("[data-go]")', 20000));
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-start.png'));
  await b.eval('document.querySelector("[data-go]").click(); true');
  await b.sleep(400);
  // 내 커서는 레일 끝 바로 앞(4줄째)에서 시작 → Space 로 놓고, ↑ Space 로 하나 더
  const a = await st();
  await tap('Space'); await tap('ArrowUp'); await tap('Space');
  const c = await st();
  ok('Space 로 레일 끝 앞에 레일을 놓는다 (두 칸)', c.track === a.track + 2, a.track + ' → ' + c.track + ' · 커서 ' + c.me);
  await b.sleep(3500);
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-run.png'));
  await b.eval('(function(){ var p = DL.coasterDebug.game().state().players[0]; p.bot = true; p.role = "lay"; })(); true');
  const reached = await b.waitFor('DL.coasterDebug.game().state().signals >= 1 || DL.coasterDebug.game().state().phase === "over"', 70000, 500);
  const d = await st();
  ok('둘이 달리면 역을 이어 신호등이 켜지고 빨라진다', reached && d.signals >= 1 && d.v > a.v, JSON.stringify(d));
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-station.png'));
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n롤러코스터 레일 질주 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
