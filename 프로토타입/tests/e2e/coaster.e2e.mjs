// node 프로토타입/tests/e2e/coaster.e2e.mjs [사진폴더] — 롤러코스터 레일 나르기 시험판(coaster.html)을 크롬에서
// ① 출발 → ← 를 누르고 있어 뒤 끝까지 걸어가 Space 로 뜯기 ② → 로 앞 끝까지 가서 ↑ 로 오르막 놓기
// ③ 나를 봇으로 바꿔 둘이 달려 역(신호등)까지 · 빨라짐 ④ 손을 놓으면 탈선 → 간 거리 카드 ⑤ 콘솔 오류 0. 바빌론은 CDN(인터넷 필요).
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
const key = (type, code) => b.send('Input.dispatchKeyEvent', { type, code, key: code === 'Space' ? ' ' : code, windowsVirtualKeyCode: VK[code] });
const tap = async (code) => { await key('keyDown', code); await b.sleep(50); await key('keyUp', code); await b.sleep(150); };
const G = 'DL.coasterDebug.game().state()';
const st = () => b.eval('(function(){ var C = DL.CoasterRun, s = ' + G + ', p = s.players[0]; return { phase: s.phase, track: s.track.length, tail: C.tailZ(s), head: C.head(s), me: p.z, carry: p.carry, v: s.v, base: C.speedAt(s.runT), signals: s.signals, meters: C.meters(s), atTail: C.atTail(s, p), atHead: C.atHead(s, p) }; })()');
try {
  await b.goto(PAGE);
  ok('3D 판이 뜬다 (바빌론 · 출발 단추)', await b.waitFor('!!window.DL && !!DL.coasterDebug && !!document.querySelector("[data-go]")', 20000));
  await b.sleep(900);
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-start.png'));
  await b.eval('document.querySelector("[data-go]").click(); true');
  await b.eval('(function(){ ' + G + '.players[1].bot = false; })(); true');       // 짝은 잠깐 쉬게(시험이 짝 손에 안 흔들리게)
  await b.waitFor(G + '.phase === "run" && DL.CoasterRun.canPick(' + G + ')', 15000, 100);
  // ① 뒤 끝까지 걷기(← 누르고 있기) → Space 뜯기
  const a = await st();
  await key('keyDown', 'ArrowLeft');
  const reachedTail = await b.waitFor('DL.CoasterRun.atTail(' + G + ', ' + G + '.players[0])', 6000, 50);
  await key('keyUp', 'ArrowLeft'); await b.sleep(100);
  await tap('Space');
  const c = await st();
  ok('← 를 누르고 있으면 뒤 끝까지 걷고, Space 로 맨 뒤 레일을 뜯어 머리에 인다', reachedTail && c.carry === 1 && c.track === a.track - 1 && c.tail === a.tail + 1, JSON.stringify({ from: a.me, at: c.me, carry: c.carry, track: a.track + '→' + c.track }));
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-carry.png'));
  // ② 앞 끝까지 걷기(→) → ↑ 오르막
  await b.eval('(function(){ var s = ' + G + ', C = DL.CoasterRun, z = C.headZ(s); for (var i = 1; i < 4; i++) s.mask[z + i] = 0; })(); true');   // 앞 세 칸은 비워 둔다(씨앗에 안 흔들리게)
  await key('keyDown', 'ArrowRight');
  const reachedHead = await b.waitFor('DL.CoasterRun.atHead(' + G + ', ' + G + '.players[0])', 6000, 50);
  await key('keyUp', 'ArrowRight'); await b.sleep(80);
  const d0 = await st();
  await tap('ArrowUp');
  const d = await st();
  ok('→ 로 앞 끝까지 가서 ↑ 를 누르면 한 칸 위로 오르막이 놓인다', reachedHead && d.carry === 0 && d.head[0] === d0.head[0] + 1 && d.head[1] === d0.head[1] + 1, JSON.stringify({ before: d0.head, after: d.head, carry: d.carry }));
  // ③ 둘 다 봇 → 역(신호등) · 빨라짐
  await b.eval('(function(){ var s = ' + G + '; s.players[0].bot = true; s.players[0].role = "back"; s.players[1].bot = true; })(); true');
  await b.sleep(3500);
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-run.png'));
  const reached = await b.waitFor(G + '.signals >= 1 || ' + G + '.phase === "over"', 45000, 300);
  const e = await st();
  ok('둘이 나르면 역을 지나 신호등이 켜지고, 코스터가 빨라진다', reached && e.signals >= 1 && e.base > a.base + 0.05, JSON.stringify({ signals: e.signals, base: +e.base.toFixed(2), base0: +a.base.toFixed(2), v: +e.v.toFixed(2), meters: e.meters }));
  await b.sleep(400);
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-station.png'));
  // ④ 손을 놓으면 탈선 → 카드
  await b.eval('(function(){ ' + G + '.players.forEach(function (p) { p.bot = false; }); })(); true');
  const over = await b.waitFor('!!document.querySelector("[data-again]")', 40000, 300);
  const card = await b.eval('(document.querySelector(".c3-score") || {}).textContent || ""');
  const stats = await b.eval('(document.querySelector(".c3-stats") || {}).textContent || ""');
  ok('손을 놓으면 레일 끝에서 탈선 → 간 거리 · 기록 · 신호등 · 최고 속도 · 초 카드', over && /\d+m/.test(card.replace(/\s/g, '')) && /신호등/.test(stats) && /km\/h/.test(stats) && /초/.test(stats), card + ' | ' + stats);
  if (SHOTS) await b.shot(join(SHOTS, 'coaster-end.png'));
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n롤러코스터 레일 나르기 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
