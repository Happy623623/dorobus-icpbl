// node 프로토타입/tests/e2e/handoff.e2e.mjs — 짝이 없을 때: 시간 끝 → [내 쪽만 고쳐 두기] → 일어나기 → 다음 아이가 이어 받아 통과.
// 짝 대기는 시험이라 2초로 줄였다(실제 30초). 크롬 둘, 저장 공간이 따로라 다른 아이.
// api.eval 은 CDP Runtime.evaluate 로 우리 시험 페이지 안에서 우리가 쓴 식만 돌린다 (시험 전용).
import { launch } from './cdp.mjs';
import { startServer } from '../../../server/index.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? '\n       ' + extra : '')); } };

const srv = await startServer({ port: 0, quiet: true, matchWaitMs: 2000 });
const base = 'http://localhost:' + srv.port + '/index.html';
const A = await launch({ port: 9351 }), B = await launch({ port: 9352 });
const $ = (sel) => 'document.querySelector(' + JSON.stringify(sel) + ')';
const click = (b, sel) => b.eval('(function(){var e=' + $(sel) + '; if(!e) return false; var r=e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2})); return true;})()');
const clickText = (b, sel, text) => b.eval('(function(){var e=[].slice.call(document.querySelectorAll(' + JSON.stringify(sel) + ')).filter(function(x){return x.textContent.indexOf(' + JSON.stringify(text) + ')>=0})[0]; if(!e) return false; e.click(); return true;})()');
const pageHas = (b, text) => b.eval('document.body.innerText.indexOf(' + JSON.stringify(text) + ')>=0');

try {
  console.log('\n[지안 혼자]');
  await A.goto(base + '?screen=sit&seat=wheel-seat-code&name=지안');
  ok('짝 찾는 중 안내', await A.waitFor('document.body.innerText.indexOf("짝을 찾고 있어요")>=0', 20000));
  ok('2초 뒤 "짝이 아직 없어요" + 세 갈래', await A.waitFor('document.body.innerText.indexOf("짝이 아직 없어요")>=0', 8000) && await pageHas(A, '내 쪽만 고쳐 두기') && await pageHas(A, '가상 친구와 하기'));
  await clickText(A, 'button', '내 쪽만 고쳐 두기');
  ok('판이 열림 · 짝 자리 = 빈자리', await A.waitFor('!!document.querySelector(".rp.is-in")', 8000) && (await A.eval('document.querySelector(".rp-person.is-mate .rp-person-name").textContent')) === '빈자리');
  await A.waitFor('!!document.querySelector(".kb-card")', 3000);
  ok('개념 카드에 "수업에서 배웠어요"', await pageHas(A, '수업에서 배웠어요'));
  await clickText(A, '.kb-card-ok', '알겠어요');
  ok('혼자는 시험 못 함 안내', await pageHas(A, '빈자리에 친구가 오면 같이 시험해요'));
  await click(A, '[data-key="op"]'); await A.waitFor('!!document.querySelector(".rp-pop")', 2000); await clickText(A, '.rp-pop-opt', '< 작으면');
  ok('혼자여도 내 쪽은 서버에 반영', await A.waitFor('document.querySelector("[data-key=op]").textContent==="<"', 3000));
  await click(A, '[data-key="limit"]'); await A.waitFor('!!document.querySelector(".rp-pop")', 2000); await clickText(A, '.rp-pop-opt', '50');
  await A.waitFor('document.querySelector("[data-key=limit]").textContent==="50"', 3000);
  await click(A, '.rp-leave');
  ok('일어나면 "내가 고친 부분을 남겨 뒀어요"', await A.waitFor('document.body.innerText.indexOf("내가 고친 부분을 남겨 뒀어요")>=0', 6000));
  ok('서버에 이어 하기 1개', srv.game.handoffs.length === 1);

  console.log('\n[서윤이 이어 받음]');
  await B.goto(base + '?screen=sit&seat=wheel-seat-circuit&name=서윤');
  ok('바로 판이 열림 (기다림 없음)', await B.waitFor('!!document.querySelector(".rp.is-in")', 20000));
  ok('채팅: "지안가 남겨 둔 판을 이어 받았어요"', await B.waitFor('document.body.innerText.indexOf("남겨 둔 판을 이어 받았어요")>=0', 3000));
  ok('지안이 고쳐 둔 값이 그대로 (비교 <, 기준 50)', (await B.eval('document.querySelector("[data-key=op]").textContent+"|"+document.querySelector("[data-key=limit]").textContent')) === '<|50');
  await B.waitFor('!!document.querySelector(".kb-card")', 3000);
  await clickText(B, '.kb-card-ok', '알겠어요');
  await click(B, '[data-k="part"]');
  await B.waitFor('!document.querySelector(".rp-part.is-flipped")', 3000);
  await B.eval('window.__solved=null; DL.on("repair:solved", function(p){ window.__solved=p; }); true');
  await click(B, '.rp-ready');
  ok('이어 받은 판은 혼자 시험할 수 있음', await B.waitFor('!document.querySelector(".rp-test").disabled', 3000));
  await click(B, '.rp-test');
  ok('통과', await B.waitFor('!!window.__solved', 10000));
  await srv.store.flush();
  const recs = await (await fetch('http://localhost:' + srv.port + '/api/records')).json();
  ok('기록에 두 이름 (서윤 · 지안)', recs.length === 1 && /서윤/.test(recs[0].names) && /지안/.test(recs[0].names), JSON.stringify(recs));
  const errs = [...A.errors, ...B.errors].filter((e) => !/favicon|404/.test(e));
  ok('콘솔 오류 0', errs.length === 0, errs.slice(0, 4).join('\n       '));
} catch (e) {
  fail++;
  console.log('  FAIL 시험 도중 멈춤: ' + e.message);
} finally {
  A.close(); B.close();
  await srv.close();
}
console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
