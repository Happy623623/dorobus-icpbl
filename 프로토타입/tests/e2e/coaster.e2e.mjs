// node 프로토타입/tests/e2e/coaster.e2e.mjs [사진폴더] — 롤러코스터 레일 질주 시험판(coaster.html)을 크롬에서
// ① 출발 → Space 로 맨 앞줄에 레일 · → Space 로 비스듬히 하나 더 ② 나를 봇으로 바꿔 둘이 달려 역(신호등)까지 · 빨라짐 · 박자 ③ 탈선하면 거리 기록 카드 ④ 콘솔 오류 0. 바빌론은 CDN(인터넷 필요).
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'coaster.html')).href;
const SHOTS = process.argv[2] || process.env.SHOTS || null;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9349 });
const VK = { ArrowLeft: 37, ArrowRight: 39, Space: 32 };
const tap = async (code) => { await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code === 'Space' ? ' ' : code, windowsVirtualKeyCode: VK[code] }); await b.sleep(50); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code === 'Space' ? ' ' : code, windowsVirtualKeyCode: VK[code] }); await b.sleep(120); };
const st = () => b.eval('(function(){ var s = DL.coasterDebug.game().state(); var e = s.track[s.track.length-1]; return { phase: s.phase, track: s.track.length, end: e, me: [s.players[0].x, s.players[0].z], v: s.v, signals: s.signals, beats: s.beats, meters: DL.CoasterRun.meters(s) }; })()');
try {
  await b.goto(PAGE);
  ok('3D 판이 뜬다 (바빌론 · 출발 단추)', await b.waitFor('!!window.DL && !!DL.coasterDebug && !!document.querySelector("[data-go]")', 20000));
  await b.sleep(800);
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-start.png'));
  await b.eval('document.querySelector("[data-go]").click(); true');
  await b.sleep(400);
  // 길을 비워 두고(시험이 씨앗에 안 흔들리게) 내 커서는 레일 끝 바로 앞 → Space, → Space 로 비스듬히
  await b.eval('(function(){ var s = DL.coasterDebug.game().state(); s.players[1].bot = false; var e = s.track[s.track.length-1]; for (var z = e[1] + 1; z < e[1] + 4; z++) for (var x = 0; x < 7; x++) s.rows[z][x] = 0; s.players[0].x = Math.min(e[0], 5); })(); true');
  const a = await st();
  await tap('Space'); await tap('ArrowRight'); await tap('Space');
  const c = await st();
  ok('Space 로 맨 앞줄에 레일, → 뒤 Space 로 비스듬히 하나 더 (두 칸)', c.track === a.track + 2 && c.end[0] === a.me[0] + 1, a.track + ' → ' + c.track + ' · 끝 ' + c.end + ' · 커서 ' + c.me);
  await b.eval('(function(){ var s = DL.coasterDebug.game().state(); s.players[1].bot = true; })(); true');
  await b.sleep(3000);
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-run.png'));
  await b.eval('(function(){ var p = DL.coasterDebug.game().state().players[0]; p.bot = true; p.role = "lay"; })(); true');
  const reached = await b.waitFor('DL.coasterDebug.game().state().signals >= 1 || DL.coasterDebug.game().state().phase === "over"', 40000, 400);
  const d = await st();
  ok('둘이 달리면 역을 지나 신호등이 켜지고, 빨라지고, 박자가 흐른다', reached && d.signals >= 1 && d.v > a.v && d.beats > 10, JSON.stringify(d));
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-station.png'));
  await b.eval('(function(){ var s = DL.coasterDebug.game().state(); s.players.forEach(function (p) { p.bot = false; }); s.v = DL.CoasterRun.CFG.vMax; })(); true');   // 둘이 멀리 깔아 둔 만큼 빨리 달려 끝낸다
  const over = await b.waitFor('!!document.querySelector("[data-again]")', 30000, 300);
  const card = await b.eval('(document.querySelector(".c3-score") || {}).textContent || ""');
  ok('손을 놓으면 탈선 → 간 거리 카드', over && /\d+m/.test(card.replace(/\s/g, '')), card);
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-end.png'));
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n롤러코스터 레일 질주 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
