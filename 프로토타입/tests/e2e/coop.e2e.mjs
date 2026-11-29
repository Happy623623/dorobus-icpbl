// node 프로토타입/tests/e2e/coop.e2e.mjs [사진폴더] — 협동 판 시안(coop.html)의 네 판을 크롬에서 끝까지 한 번씩
// 나 = 아이처럼 내 색 칸 · 조각 · 톱니만 누른다. 짝(가상 친구)은 알아서 둔다. 결과 카드가 뜨면 통과.
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'coop.html')).href;
const SHOTS = process.argv[2] || null;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

// 결과 카드가 뜰 때까지 step() 을 120ms 마다 부른다 (step 은 페이지 안에서 도는 식)
const playUntilResult = (step, ms = 90000) => b.eval(`new Promise(function (done) {
  var t0 = Date.now();
  (function go() {
    var r = document.querySelector('#gameRoot [data-result]');
    if (r && !r.hidden && r.querySelector('.coop-grade')) return done(r.querySelector('.coop-grade').textContent);
    if (Date.now() - t0 > ${ms}) return done(null);
    var st = DL.coopDebug.game().state();
    (${step})(st);
    setTimeout(go, 120);
  })();
})`);
const open = async (kind, star) => {
  await b.eval(`location.hash = '${kind}'; true`);
  await b.sleep(150);
  if (star) { await b.eval(`document.querySelector('[data-star="${star}"]').click(); true`); await b.sleep(150); }
};

const b = await launch({ port: 9341 });
try {
  await b.goto(PAGE);
  await b.waitFor('!!window.DL && !!DL.CoopView');
  ok('고르기 화면에 판 네 개', await b.eval('document.querySelectorAll(".pick").length === 4'));
  if (SHOTS) await b.shot(join(SHOTS, 'coop-menu.png'));

  for (const star of [1, 3]) {
    await open('lightpath', star);
    ok(`빛길 ★${star}: 판이 그려지고 고르기는 가려짐`, await b.eval(`document.querySelectorAll('.coop-tile').length > 0 && getComputedStyle(document.getElementById('viewMenu')).display === 'none'`));
    const g = await playUntilResult(`function (bd) {
      var LP = DL.Lightpath, mine = LP.frontier(bd, LP.lit(bd)).filter(function (i) { return bd.cells[i].owner === 0; })[0];
      if (mine != null) document.querySelector('.coop-tile[data-i="' + mine + '"]').click();
    }`);
    ok(`빛길 ★${star}: 나 + 하준이 풀어 결과가 뜸`, !!g, g);
    if (SHOTS) await b.shot(join(SHOTS, `coop-light-${star}.png`));
  }

  for (const star of [1, 3]) {
    await open('melody', star);
    ok(`소리 ★${star}: 톱니 6개`, await b.eval(`document.querySelectorAll('.coop-gear').length === 6`));
    const g = await playUntilResult(`function (m) {
      var ML = DL.Melody, turn = document.querySelector('[data-turn]');
      if (turn && turn.textContent === '내 차례!' && ML.whoseTurn(m) === 0) document.querySelector('.coop-gear[data-g="' + ML.expected(m) + '"]').click();
    }`, 120000);
    ok(`소리 ★${star}: 차례를 주고받아 끝까지`, !!g, g);
    if (SHOTS && star === 3) await b.shot(join(SHOTS, 'coop-melody-3.png'));
  }

  await open('dots', 2);
  ok('도트 ★2: 칸 36개 · 보기 그림', await b.eval(`document.querySelectorAll('.coop-dot').length === 36 && !!document.querySelector('[data-mini]')`));
  const gd = await playUntilResult(`function (bd) {
    var w = DL.Dots.wrong(bd).filter(function (i) { return bd.owner[i] === 0; })[0];
    if (w != null) document.querySelector('.coop-dot[data-i="' + w + '"]').click();
  }`);
  ok('도트 ★2: 둘이 그림 완성', !!gd, gd);
  if (SHOTS) await b.shot(join(SHOTS, 'coop-dots-2.png'));

  await open('rail');
  await b.eval(`document.querySelector('#gameRoot [data-go]').click(); true`);
  await b.sleep(5600);
  const key = (type, k) => b.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: 39 });
  await key('keyDown', 'ArrowRight'); await b.sleep(400); await key('keyUp', 'ArrowRight');
  await b.sleep(1500);
  const clock = await b.eval(`document.querySelector('#gameRoot [data-clock]').textContent`);
  ok('레일: 출발 뒤 시계가 돌고 안내 창이 사라짐', Number(clock) > 0.5 && await b.eval(`document.querySelector('#gameRoot [data-result]').hidden`), clock);
  ok('레일: 둘이 (나 + 민서)', await b.eval(`DL.coopDebug.game().state().players.length === 2`));
  if (SHOTS) await b.shot(join(SHOTS, 'coop-rail-run.png'));

  ok('콘솔 오류 0', b.errors.length === 0, b.errors.join(' | '));
} finally {
  b.close();
}
console.log(`\n협동 판 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
