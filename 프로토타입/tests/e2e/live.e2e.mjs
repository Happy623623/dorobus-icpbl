// node 프로토타입/tests/e2e/live.e2e.mjs — 서버 + 진짜 크롬 셋: 두 아이가 서로의 화면에서 바뀜을 보며 같은 판을 고친다.
// 지안(코드석) · 민서(회로석) · 구경(섬). 확인: 짝 찾기 → 서로의 바뀜이 보임 → 빠른 말 → 둘 다 준비 → 서버 판정 통과
// → 구경 화면에 1초 안 소식 · 채팅 가림 · DB 기록. 크롬마다 저장 공간이 따로라 다른 아이로 들어간다.
// api.eval 은 CDP Runtime.evaluate 로 우리 시험 페이지 안에서 우리가 쓴 식만 돌린다 (시험 전용).
import { launch } from './cdp.mjs';
import { startServer } from '../../../server/index.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? '\n       ' + extra : '')); } };

const srv = await startServer({ port: 0, quiet: true });
const base = 'http://localhost:' + srv.port + '/index.html';
const A = await launch({ port: 9341 }), B = await launch({ port: 9342 }), W = await launch({ port: 9343 });
const $ = (sel) => 'document.querySelector(' + JSON.stringify(sel) + ')';
const click = (b, sel) => b.eval('(function(){var e=' + $(sel) + '; if(!e) return false; var r=e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2})); return true;})()');
const clickText = (b, sel, text) => b.eval('(function(){var e=[].slice.call(document.querySelectorAll(' + JSON.stringify(sel) + ')).filter(function(x){return x.textContent.indexOf(' + JSON.stringify(text) + ')>=0})[0]; if(!e) return false; e.click(); return true;})()');
const hook = (b) => b.eval('window.__solved=null; (function h(){ if(window.DL&&DL.on){ DL.on("repair:solved", function(p){ window.__solved=p; }); } else setTimeout(h,50); })(); true');
const chatHas = (b, text) => b.eval('[].slice.call(document.querySelectorAll(".chat-log .msg")).some(function(x){return x.textContent.indexOf(' + JSON.stringify(text) + ')>=0})');

try {
  console.log('\n[접속]');
  await W.goto(base + '?screen=island&name=구경');
  ok('구경: 서버에 붙음', await W.waitFor('!!(window.DL&&DL.Net&&DL.Net.online)', 15000));
  await A.goto(base + '?screen=sit&board=arduino&seat=wheel-seat-code&name=지안');
  await hook(A);
  ok('지안: 붙고 짝을 찾는 중', await A.waitFor("!!(window.DL&&DL.Net&&DL.Net.online)", 15000));
  await B.goto(base + '?screen=sit&board=arduino&seat=wheel-seat-circuit&name=민서');
  await hook(B);
  ok('지안·민서 판이 열림', await A.waitFor('!!document.querySelector(".rp.is-in")', 20000) && await B.waitFor('!!document.querySelector(".rp.is-in")', 20000));
  ok('지안 화면의 짝 = 민서 (진짜 친구)', (await A.eval('document.querySelector(".rp-person.is-mate .rp-person-name").textContent')) === '민서');
  ok('민서 화면의 짝 = 지안', (await B.eval('document.querySelector(".rp-person.is-mate .rp-person-name").textContent')) === '지안');
  ok('지안 = 코드 담당, 민서 = 회로 담당', (await A.eval('document.querySelector(".rp").dataset.role')) === 'code' && (await B.eval('document.querySelector(".rp").dataset.role')) === 'circuit');
  for (const b of [A, B]) { await b.waitFor('!!document.querySelector(".kb-card")', 3000); await clickText(b, '.kb-card-ok', '알겠어요'); }

  console.log('\n[같은 판을 둘이]');
  await click(A, '[data-key="op"]');
  await A.waitFor('!!document.querySelector(".rp-pop")', 2000);
  await clickText(A, '.rp-pop-opt', '< 작으면');
  ok('지안이 바꾼 비교(<)가 민서 화면에 보임', await B.waitFor('document.querySelector("[data-key=op]").textContent==="<"', 3000));
  await click(A, '[data-key="limit"]');
  await A.waitFor('!!document.querySelector(".rp-pop")', 2000);
  await clickText(A, '.rp-pop-opt', '50');
  ok('지안이 회로(LED)를 누르면 가리키기만 (남의 손)', (await click(A, '[data-k="part"]')) && !(await A.waitFor('!document.querySelector(".rp-part.is-flipped")', 800)));
  await click(B, '[data-k="part"]');
  ok('민서가 뒤집은 LED 가 지안 화면에서도 바로', await A.waitFor('!document.querySelector(".rp-part.is-flipped")', 3000));
  await clickText(A, '.rp-quick .rp-say', '좋아!');
  ok('지안의 빠른 말 "좋아!"가 민서 채팅에', await B.waitFor('[].slice.call(document.querySelectorAll(".chat-log .msg")).some(function(x){return x.textContent.indexOf("지안")>=0&&x.textContent.indexOf("좋아!")>=0})', 3000));

  console.log('\n[둘 다 준비 → 서버 판정]');
  await click(A, '.rp-ready');
  ok('지안 준비 → 민서 화면에 "지안 준비됐어요"', await B.waitFor('document.querySelector(".rp-pready").classList.contains("is-on")', 3000));
  await click(B, '.rp-ready');
  ok('둘 다 준비 → 가상 시험 단추가 켜짐', await A.waitFor('!document.querySelector(".rp-test").disabled', 3000));
  await W.eval('window.__t=null; (function h(){ if(window.DL&&DL.on){ DL.on("chat:post", function(p){ if(p.from==="sign"&&p.text.indexOf("짝이")>=0&&!window.__t) window.__t=Date.now(); }); } else setTimeout(h,50); })(); true');
  const t0 = await A.eval('Date.now()');
  await click(A, '.rp-test');
  ok('통과 → 지안·민서 모두 repair:solved', await A.waitFor('!!window.__solved', 10000) && await B.waitFor('!!window.__solved', 10000));
  ok('서버가 정한 전구 자리(3번 줄 10번째)', (await A.eval('window.__solved.line+"/"+window.__solved.bulb')) === '3/10');
  ok('구경 화면에 소식이 옴', await W.waitFor('!!window.__t', 5000));
  const dt = (await W.eval('window.__t')) - t0;
  console.log('       시험 단추 → 구경 화면 소식: ' + dt + 'ms (같은 맥 시계)');
  ok('구경 화면까지 1초 안', dt < 1000, dt + 'ms');
  ok('구경 화면 채팅: "지안 · 민서 짝이 관람차 3번 줄 전구를 켰어요"', await chatHas(W, '관람차 3번 줄 전구를 켰어요'));
  ok('구경 화면 섬 상태: 3번 줄 10/10', await W.waitFor('DL.state.machines.wheel.lines[2]===10', 8000));

  console.log('\n[채팅 가림 · 기록]');
  await A.waitFor('!document.querySelector(".rp.is-in")', 8000);
  await A.eval('(function(){var i=document.querySelector(".chat-in input"); i.value="내 번호 010-1111-2222 야"; i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true})); return true;})()');
  await W.waitFor('[].slice.call(document.querySelectorAll(".chat-log .msg")).some(function(x){return x.textContent.indexOf("번호")>=0})', 4000);
  ok('구경 화면엔 번호가 가려져 보임', (await chatHas(W, '번호 가림')) && !(await chatHas(W, '1111')));
  const recs = await (await fetch('http://localhost:' + srv.port + '/api/records')).json();
  ok('DB 기록 1건 · 두 이름', recs.length === 1 && /지안/.test(recs[0].names) && /민서/.test(recs[0].names), JSON.stringify(recs));

  const errs = [...A.errors, ...B.errors, ...W.errors].filter((e) => !/favicon|ERR_FILE_NOT_FOUND|404/.test(e));
  ok('세 화면 콘솔 오류 0', errs.length === 0, errs.slice(0, 5).join('\n       '));
} catch (e) {
  fail++;
  console.log('  FAIL 시험 도중 멈춤: ' + e.message);
} finally {
  A.close(); B.close(); W.close();
  await srv.close();
}
console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
