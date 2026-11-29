// node 프로토타입/tests/e2e/island-coop.e2e.mjs — 원래 섬에서 점검대에 앉으면 협동 판이 뜨는지 (docs/MILESTONE.md · 영균 11/29)
// 네 점검대 → 빛길 · 레일 · 소리 · 도트. 관람차는 끝까지 풀어서 repair:solved → 전구 기록이 남는지까지 본다.
// 짝은 옆자리 가상 친구(file:// = 서버 없음). 바빌론은 CDN 이라 인터넷이 필요하다.
import { launch } from './cdp.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const INDEX = pathToFileURL(join(ROOT, 'index.html')).href;
const SHOTS = process.env.SHOTS || join(ROOT, 'tests', 'e2e', 'shots');
mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9345 });
// 레벨 제한에 안 걸리는 자리를 골라 앉는다
async function sitAt(machine) {
  await b.goto(INDEX + '?screen=island');
  await b.waitFor('!!window.DL && !!DL.Main && DL.state && DL.state.screen === "island"', 20000);
  await b.eval('window.__solved=null; DL.on("repair:solved", function(p){ window.__solved=p; }); true');
  const seat = await b.eval(`(function(){
    var f = DL.state.faultsToday.filter(function(x){ return x.machine === '${machine}'; })[0];
    var role = !DL.Flow.lockFor(f, 'code') ? 'code' : !DL.Flow.lockFor(f, 'circuit') ? 'circuit' : null;
    if (!role) return null;
    DL.emit('flow:sit', { seatId: '${machine}-seat-' + role });
    return role;
  })()`);
  const up = await b.waitFor('!!document.querySelector("#coop-root .coop") && !document.getElementById("coop-root").hidden', 25000);
  return { seat, up };
}

try {
  // 관람차: 빛길을 끝까지
  const w = await sitAt('wheel');
  ok('관람차 점검대에 앉으면 빛길 판이 뜬다 (아두이노 판 아님)', w.up && await b.eval('!!document.querySelector("#coop-root .coop-tile") && document.getElementById("repair-root").hidden'), 'seat ' + w.seat);
  ok('둘이: 짝 이름이 판에 보인다', await b.eval('!!document.querySelector("#coop-root .coop-face b").textContent'), await b.eval('document.querySelector("#coop-root .coop-face b").textContent'));
  await b.shot(join(SHOTS, 'island-coop-wheel.png'));
  const before = await b.eval('DL.state.player.records.length');
  const graded = await b.eval(`new Promise(function (done) {
    var t0 = Date.now();
    (function go() {
      var card = document.querySelector('#coop-root [data-result] .coop-grade');
      if (card && !document.querySelector('#coop-root [data-result]').hidden) { document.querySelector('#coop-root [data-ok]').click(); return done(card.textContent); }
      if (Date.now() - t0 > 90000) return done(null);
      var bd = DL.Main.coop.state(), LP = DL.Lightpath;
      var mine = LP.frontier(bd, LP.lit(bd)).filter(function (i) { return bd.cells[i].owner === 0; })[0];
      if (mine != null) document.querySelector('#coop-root .coop-tile[data-i="' + mine + '"]').click();
      setTimeout(go, 120);
    })();
  })`);
  ok('빛길을 둘이 풀면 결과 카드 → 불 켜러 가기', !!graded, graded);
  ok('repair:solved 에 시간 등급이 실려 간다', await b.waitFor('!!window.__solved && window.__solved.grade === ' + JSON.stringify(graded), 5000));
  ok('판이 닫히고 기록이 하나 늘어난다', await b.waitFor(`document.getElementById('coop-root').hidden && DL.state.player.records.length === ${before + 1}`, 30000),
    await b.eval('DL.state.player.records.length + "개 · " + JSON.stringify((DL.state.player.records[0] || {}).coop)'));

  for (const [machine, sel, name] of [['coaster', 'canvas', '레일'], ['harmonia', '.coop-gear', '소리'], ['sign', '.coop-dot', '도트']]) {
    const s = await sitAt(machine);
    ok(`${name}: ${machine} 점검대 → ${name} 판`, s.up && await b.eval(`!!document.querySelector('#coop-root ${sel}')`), 'seat ' + s.seat);
    if (machine === 'harmonia') await b.shot(join(SHOTS, 'island-coop-harmonia.png'));
  }
  // 시연 도구 '다음 날' → 열린 판도 같이 닫힌다 (검수 11/29: 판이 남아 보상을 두 번 받던 문제)
  await b.eval('DL.emit("demo", { kind: "day" }); true');
  ok('시연 도구로 날을 넘기면 판도 닫힌다', await b.waitFor('document.getElementById("coop-root").hidden && !DL.Main.coop', 8000));
  await sitAt('sign');
  // 일어나기 → 판이 닫히고 섬으로
  await b.eval('document.querySelector("#coop-root [data-quit]").click(); true');
  ok('일어나기 → 판이 닫히고 다시 걸을 수 있다', await b.waitFor('document.getElementById("coop-root").hidden && DL.state.screen === "island"', 5000));

  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n섬 협동 판 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
