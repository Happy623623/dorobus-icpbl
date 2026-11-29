// node 프로토타입/tests/e2e/coaster.e2e.mjs [사진폴더] — 롤러코스터 질주 시험판(coaster.html)을 크롬에서
// ① 출발 → ←→ 로 갈래 옮기기 · 남의 손(↑)은 알림만 ② 나를 짝 봇처럼 바꿔 40초 달려 역을 지나고 빨라지는지 ③ 콘솔 오류 0. 바빌론은 CDN(인터넷 필요).
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'coaster.html')).href;
const SHOTS = process.argv[2] || process.env.SHOTS || null;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9349 });
const tap = async (code) => { await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code, windowsVirtualKeyCode: { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39 }[code] }); await b.sleep(40); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code }); };
const st = () => b.eval('(function(){ var s = DL.coasterDebug.game().state(); return { phase: s.phase, lane: s.lane, v: s.v, z: s.z, signals: s.signals, hearts: s.hearts, roles: s.roles }; })()');
try {
  await b.goto(PAGE);
  ok('3D 판이 뜬다 (바빌론 · 출발 단추)', await b.waitFor('!!window.DL && !!DL.coasterDebug && !!document.querySelector("[data-go]")', 20000));
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-start.png'));
  await b.eval('document.querySelector("[data-go]").click(); true');
  await b.sleep(500);
  const a = await st();
  ok('출발 뒤 달린다', a.phase === 'run' && a.z > 1, JSON.stringify(a));
  await tap('ArrowLeft'); await b.sleep(150);
  const c = await st();
  ok('←로 왼쪽 갈래 (핸들은 나)', c.lane === a.lane - 1, a.lane + ' → ' + c.lane);
  await tap('ArrowUp'); await b.sleep(100);
  ok('↑는 짝 담당이라 알림만', await b.eval('document.querySelector("[data-tip]").className.indexOf("on") >= 0'));
  await b.sleep(1200);
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-run.png'));
  // 나를 짝 봇처럼 (시험 전용) — 둘이 잘하면 역을 지나고 빨라지는지
  await b.eval('(function(){ DL.coasterDebug.game().state().players[0].bot = true; })(); true');
  await b.waitFor('DL.coasterDebug.game().state().z > 320 || DL.coasterDebug.game().state().phase !== "run"', 60000, 500);
  const d = await st();
  ok('역을 지나 자리를 바꾸고 더 빨라진다', d.z > 320 && d.v > a.v + 3 && d.roles.steer === 1, JSON.stringify(d));
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-fast.png'));
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n롤러코스터 질주 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
