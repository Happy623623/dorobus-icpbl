// node 프로토타입/tests/e2e/kits.e2e.mjs — 진짜 크롬에서 커리큘럼 키트 고장 셋을 아이처럼 눌러 끝까지 푼다.
// 짝은 가상 친구(민서, 짝 봇). 확인: 콘솔 오류 0 · 개념 카드 · 블록 · 시험 상황 · 짝에게 말해서 짝 쪽 고치기 · 통과 → repair:solved.
// 화면 크기 1280×720 (회사 기준 노트북). 바빌론은 CDN 이라 인터넷이 필요하다.
// api.eval 은 CDP Runtime.evaluate 로 우리 시험 페이지 안에서 우리가 쓴 식만 돌린다 (시험 전용).
import { launch } from './cdp.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const INDEX = pathToFileURL(join(ROOT, 'index.html')).href;
const SHOTS = process.env.SHOTS || join(ROOT, 'tests', 'e2e', 'shots');
mkdirSync(SHOTS, { recursive: true });

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? '\n       ' + extra : '')); } };

const b = await launch();
const $ = (sel) => 'document.querySelector(' + JSON.stringify(sel) + ')';
const click = (sel) => b.eval('(function(){var e=' + $(sel) + '; if(!e) return false; var r=e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2})); return true;})()');
const clickText = (sel, text) => b.eval('(function(){var e=[].slice.call(document.querySelectorAll(' + JSON.stringify(sel) + ')).filter(function(x){return x.textContent.indexOf(' + JSON.stringify(text) + ')>=0})[0]; if(!e) return false; e.click(); return true;})()');
const lastLog = () => b.eval('(function(){var l=document.querySelector(".rp-log-list li"); return l?l.textContent:"";})()');
const chips = () => b.eval('[].slice.call(document.querySelectorAll(".rp-context .rp-say")).map(function(x){return x.textContent})');

async function openFault(fault, role) {
  await b.goto(INDEX + '?screen=repair&board=arduino&fault=' + fault + '&role=' + role);
  await b.eval('window.__solved=null; (function hook(){ if(window.DL&&DL.on){ DL.on("repair:solved", function(p){ window.__solved=p; }); } else setTimeout(hook,50); })(); true');
  return b.waitFor('!!document.querySelector(".rp.is-in")', 15000);
}
async function pickChip(key, label) {
  await click('[data-key="' + key + '"]');
  await b.waitFor('!!document.querySelector(".rp-pop")', 2000);
  const r = await clickText('.rp-pop-opt', label);
  await b.sleep(150);
  return r;
}
async function readyAndTest() {
  await click('.rp-ready');
  const armed = await b.waitFor('!document.querySelector(".rp-test").disabled', 9000);
  if (!armed) return 'not-armed';
  const before = await b.eval('document.querySelectorAll(".rp-log-list li:not(.is-empty)").length');
  await click('.rp-test');
  await b.waitFor('document.querySelectorAll(".rp-log-list li:not(.is-empty)").length > ' + before + ' || !!window.__solved', 9000);
  await b.sleep(300);
  return lastLog();
}
async function layout(name) {
  const m = await b.eval(`(function(){
    var q=function(s){return document.querySelector(s)}; var R=function(e){return e?e.getBoundingClientRect():null};
    var panel=R(q('.rp')), code=R(q('.rp-code')), scen=R(q('.kb-scen')), blocks=q('.kb-blocks'), top=R(q('.rp-top')), svg=R(q('.rp-circuit .rp-svg'));
    return { vw: innerWidth, vh: innerHeight, panelBottom: Math.round(panel.bottom), scenBottom: scen?Math.round(scen.bottom):null, codeBottom: Math.round(code.bottom),
      blocksOverflow: blocks ? blocks.scrollHeight - blocks.clientHeight : null, topH: Math.round(top.height), svgW: Math.round(svg.width), svgH: Math.round(svg.height),
      docOverflowX: document.documentElement.scrollWidth - innerWidth };
  })()`);
  console.log('       배치 ' + name + ': ' + JSON.stringify(m));
  ok(name + ' · 시험 상황 카드가 판 안에 보임', m.scenBottom != null && m.scenBottom <= m.panelBottom + 1, JSON.stringify(m));
  ok(name + ' · 가로 넘침 없음', m.docOverflowX <= 0, String(m.docOverflowX));
  return m;
}

try {
  /* A. 관람차 곤돌라 조명 (조도센서) — 나 = 코드 손(컴퓨팅 자리), 짝 = 회로 손(메이킹 자리) */
  console.log('\n[A] 관람차 곤돌라 조명 · 코드 손');
  ok('판이 열림', await openFault('wheel-3-10', 'code'));
  ok('처음 보는 개념이라 개념 카드가 먼저 뜸', await b.waitFor('!!document.querySelector(".kb-card")', 3000));
  const chipA = await b.eval('document.querySelector(".kb-lv").textContent');
  ok('개념 칩 = 내 자리 분야 + 개념 (수업 레벨 없음)', /^컴퓨팅/.test(chipA.replace(/\s/g, '')) && chipA.includes('조도센서') && !/L\d|복습|미리 보기/.test(chipA), chipA);
  await b.shot(join(SHOTS, 'A1-card.png'));
  await clickText('.kb-card-ok', '알겠어요');
  ok('블록 칩 4종 (읽는 핀 · 비교 · 기준 · 내보내는 핀)', (await b.eval('[].slice.call(document.querySelectorAll(".kb-blocks [data-key]")).map(function(x){return x.dataset.key}).filter(function(v,i,a){return a.indexOf(v)===i}).join(",")')) === 'readPin,op,limit,outPin');
  ok('시험 상황 3칸 (낮 · 해 질 녘 · 밤)', (await b.eval('document.querySelectorAll(".kb-scen-item").length')) === 3);
  await layout('A');
  ok('비교를 < 로', await pickChip('op', '< 작으면'));
  ok('기준을 50으로', await pickChip('limit', '50'));
  let line = await readyAndTest();
  ok('1회차: 부품에서 멈춤 (LED 는 짝 쪽)', line.includes('부품에서'), line);
  ok('짝이 "LED 다리를 봐야겠다" 하고 말할 칩이 뜸', await b.waitFor('[].slice.call(document.querySelectorAll(".rp-context .rp-say")).some(function(x){return x.textContent.indexOf("뒤집어 줘")>=0})', 8000), JSON.stringify(await chips()));
  await clickText('.rp-context .rp-say', '뒤집어 줘');
  ok('짝이 LED 를 뒤집음', await b.waitFor('!document.querySelector(".rp-part.is-flipped")', 12000));
  await b.shot(join(SHOTS, 'A2-fixed.png'));
  line = await readyAndTest();
  ok('2회차: 통과 → repair:solved', await b.waitFor('!!window.__solved', 8000), line);
  const solvedA = await b.eval('window.__solved');
  ok('solved 에 커리큘럼 개념 · 회차 · 전구 자리', solvedA && solvedA.concepts.includes('조도센서') && solvedA.attempts === 2 && solvedA.line === 3, JSON.stringify(solvedA));
  ok('채팅: 개념 도감에 ‘조도센서 회로’ 카드', await b.waitFor('[].slice.call(document.querySelectorAll(".chat-log .msg")).some(function(x){return x.textContent.indexOf("개념 도감에")>=0&&x.textContent.indexOf("조도센서 회로")>=0})', 15000));
  await b.waitFor('!document.querySelector(".rp.is-in") && !(window.DL&&DL.Main&&DL.Main.busy)', 15000);
  await b.eval('DL.UI.closePanels(); DL.UI.openPanel("B"); true');
  ok('개념 도감: 모은 카드 1장(조도센서 회로) · 분야별 묶음(수업 레벨 없음) · 섬에 있는 카드 2장 이상', await b.waitFor('document.querySelectorAll(".book-card.got").length===1', 3000) &&
    (await b.eval('document.querySelector(".book-card.got h4").textContent')) === '조도센서 회로' &&
    (await b.eval('[].slice.call(document.querySelectorAll(".book-lv b")).map(function(x){return x.textContent}).join(",")')).includes('메이킹') &&
    !/L\d/.test(await b.eval('document.querySelector(".book").textContent')) &&
    (await b.eval('document.querySelectorAll(".book-card.open").length')) >= 2);
  await b.shot(join(SHOTS, 'A3-book.png'));
  await b.eval('DL.UI.closePanels(); true');

  /* B. 롤러코스터 2번 신호등 (적외선) — 나 = 회로 손, ★1 연습 */
  console.log('\n[B] 롤러코스터 신호등 · 회로 손 연습');
  ok('판이 열림', await openFault('coaster-2', 'circuit'));
  await b.waitFor('!!document.querySelector(".kb-card")', 3000);
  await clickText('.kb-card-ok', '알겠어요');
  ok('센서 태그: 보는 곳 하늘', (await b.eval('document.querySelector(".kb-under").textContent')) === '보는 곳: 하늘');
  await click('[data-k="sensor"]');
  ok('센서를 레일 쪽으로 돌림', await b.waitFor('document.querySelector(".kb-under").textContent==="보는 곳: 레일"', 2000));
  await layout('B');
  line = await readyAndTest();
  ok('1회차에 통과', await b.waitFor('!!window.__solved', 8000), line);

  /* C. 하모니아 첫 소절 (초음파) — 나 = 회로 손(메이킹 자리), 짝 = 블록 */
  console.log('\n[C] 하모니아 첫 소절 · 회로 손');
  ok('판이 열림', await openFault('harmonia-1', 'circuit'));
  await b.sleep(700);
  if (await b.eval('!!document.querySelector(".kb-card")')) await click('.kb-card-ok');
  ok('개념 카드를 닫으면 판을 만질 수 있음', !(await b.eval('!!document.querySelector(".kb-card")')));
  ok('개념 칩에 내 자리 분야(메이킹)', (await b.eval('document.querySelector(".kb-lv").textContent')).includes('메이킹'));
  await click('[data-k="wire-trig"]');
  await click('[data-k="part"]');
  await b.sleep(300);
  ok('Trig·Echo 바로 · 부저 바로', !(await b.eval('!!document.querySelector(".rp-part.is-flipped")')));
  await layout('C');
  line = await readyAndTest();
  ok('1회차: 코드에서 멈춤 (구간 순서는 짝 쪽)', line.includes('코드에서'), line);
  ok('"위 칸이 더 작아야 해" 칩', await b.waitFor('[].slice.call(document.querySelectorAll(".rp-context .rp-say")).some(function(x){return x.textContent.indexOf("더 작아야")>=0})', 8000), JSON.stringify(await chips()));
  await clickText('.rp-context .rp-say', '더 작아야');
  ok('짝이 구간을 10 · 20 으로', await b.waitFor('(function(){var a=document.querySelector("[data-key=cutA]"), c=document.querySelector("[data-key=cutB]"); return a&&c&&a.textContent==="10"&&c.textContent==="20";})()', 15000));
  line = await readyAndTest();
  ok('2회차: 통과', await b.waitFor('!!window.__solved', 8000), line);
  await b.shot(join(SHOTS, 'C-pass.png'));

  /* D. 공작소 도전(아두이노)도 그대로 열린다 */
  console.log('\n[D] 공작소 도전 (옛 아두이노 판)');
  ok('wheel-3-10-ino 판이 열림 · 글자 코드', await openFault('wheel-3-10-ino', 'code') && await b.waitFor('!!document.querySelector(".rp-lines li")', 3000));
  ok('키트 판 요소 없음', !(await b.eval('!!document.querySelector(".kb-blocks")')));

  const errs = b.errors.filter((e) => !/favicon|ERR_FILE_NOT_FOUND/.test(e));
  ok('콘솔 오류 0', errs.length === 0, errs.slice(0, 5).join('\n       '));
} catch (e) {
  fail++;
  console.log('  FAIL 시험 도중 멈춤: ' + e.message);
} finally {
  b.close();
}
console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패 · 화면: ' + SHOTS);
process.exit(fail ? 1 : 0);
