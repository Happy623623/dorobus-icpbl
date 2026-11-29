// node 프로토타입/tests/e2e/coop.e2e.mjs [사진폴더] — 협동 판 시안(coop.html)을 크롬에서 끝까지 한 번씩
// ② 관람차 빛길: 내 조각만 눌러 돌리고, 하준(가상 친구)이 나머지를 이어 받아 풀리는지
// ④ 롤러코스터 레일: 출발 → 열차가 움직이고, 키로 걷고 레일을 드는지
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'coop.html')).href;
const SHOTS = process.argv[2] || null;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9341 });
try {
  await b.goto(PAGE);
  await b.waitFor('!!window.DL && !!DL.Lightpath && !!DL.Rail');
  ok('고르기 화면에 판 두 개', await b.eval('document.querySelectorAll(".pick").length === 2'));
  if (SHOTS) await b.shot(join(SHOTS, 'coop-menu.png'));

  for (const star of [1, 3]) {
    await b.eval(`location.hash = 'lightpath'; document.querySelector('[data-star="${star}"]').click(); true`);
    await b.sleep(200);
    const tiles = await b.eval('document.querySelectorAll("#lpBoard .tile").length');
    ok(`★${star} 판이 그려짐`, tiles > 0, tiles + '칸');
    ok(`★${star} 고르기 화면은 가려짐`, await b.eval(`getComputedStyle(document.getElementById('viewMenu')).display === 'none'`));
    // 나: 빛 끝의 내 조각을 맞을 때까지 누른다. 하준은 알아서 둔다
    const solved = await b.eval(`new Promise(function (done) {
      var t0 = Date.now();
      (function play() {
        if (!document.getElementById('lpResult').hidden) return done(true);
        if (Date.now() - t0 > 60000) return done(false);
        // 나 = 빛 끝의 내 조각을 돌리는 아이 (하준 쪽 조각은 못 누른다)
        var lp = DL.coopDebug.light(), LP = DL.Lightpath;
        var mine = LP.frontier(lp.b, LP.lit(lp.b)).filter(function (i) { return lp.b.cells[i].owner === 0; })[0];
        if (mine != null) document.querySelector('#lpBoard .tile[data-i="' + mine + '"]').click();
        setTimeout(play, 120);
      })();
    })`);
    ok(`★${star} 나 + 하준이 풀어 결과가 뜸`, solved);
    if (SHOTS) await b.shot(join(SHOTS, `coop-light-${star}.png`));
  }

  await b.eval(`location.hash = 'rail'; true`);
  await b.sleep(300);
  if (SHOTS) await b.shot(join(SHOTS, 'coop-rail-start.png'));
  await b.eval(`document.getElementById('rlStart').click(); true`);
  await b.sleep(5600);
  const key = (type, key) => b.send('Input.dispatchKeyEvent', { type, key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: key === ' ' ? 32 : 39 });
  await key('keyDown', 'ArrowRight'); await b.sleep(400); await key('keyUp', 'ArrowRight');
  await b.sleep(1500);
  const moved = await b.eval(`document.getElementById('rlClock').textContent`);
  ok('레일: 출발 뒤 시계가 돈다', Number(moved) > 0.5, moved);
  ok('레일: 출발 뒤 안내 창이 사라짐', await b.eval(`getComputedStyle(document.getElementById('rlResult')).display === 'none'`));
  if (SHOTS) await b.shot(join(SHOTS, 'coop-rail-run.png'));

  ok('콘솔 오류 0', b.errors.length === 0, b.errors.join(' | '));
} finally {
  b.close();
}
console.log(`\n협동 판 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
