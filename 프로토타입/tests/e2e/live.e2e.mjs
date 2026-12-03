// node 프로토타입/tests/e2e/live.e2e.mjs — 서버 + 진짜 크롬 셋: 섬 채널에 같이 있는 아이들 (12/4 E단계, 옛 '둘이 같은 판' 시험을 지금 흐름으로 고쳐 씀 · 기획/29)
// 지안 · 민서 · 구경 셋이 마이룸으로 들어온다. 확인: 서버에 붙음 → 접속 수 3 → 지안 채팅의 번호가 다른 둘에게 가려져 1초 안에 →
// 구경이 지안을 신고하면 지안 글이 구경 화면에서 바로 사라지고 서버에 남음 → 지안이 새로고침해도 같은 아이(공개 id 그대로, 앞 연결 정리) · 접속 수 3 그대로 → 콘솔 오류 0.
// 크롬마다 저장 공간이 따로라 다른 아이로 들어간다. api.eval 은 CDP Runtime.evaluate 로 우리 시험 페이지 안에서 우리가 쓴 식만 돌린다 (시험 전용).
import { launch } from './cdp.mjs';
import { startServer } from '../../../server/index.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? '\n       ' + extra : '')); } };

const srv = await startServer({ port: 0, quiet: true });
const base = 'http://localhost:' + srv.port + '/index.html?screen=room&name=';
const A = await launch(), B = await launch(), W = await launch();
const chatHas = (b, text) => b.eval('[].slice.call(document.querySelectorAll(".chat-log .msg")).some(function(x){return x.textContent.indexOf(' + JSON.stringify(text) + ')>=0})');
const say = (b, text) => b.eval('(function(){var i=document.querySelector(".chat-in input"); if(!i) return false; i.value=' + JSON.stringify(text) + '; i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true})); return true;})()');

try {
  console.log('\n[접속]');
  await W.goto(base + encodeURIComponent('구경'));
  await A.goto(base + encodeURIComponent('지안'));
  await B.goto(base + encodeURIComponent('민서'));
  for (const [b, n] of [[W, '구경'], [A, '지안'], [B, '민서']]) ok(n + ': 서버에 붙음 · 마이룸 채팅 칸', await b.waitFor('!!(window.DL&&DL.Net&&DL.Net.online) && !!document.querySelector(".chat-in input")', 30000));
  ok('셋 다 같은 채널', (await A.eval('DL.Net.channel')) === (await W.eval('DL.Net.channel')) && (await B.eval('DL.Net.channel')) === (await W.eval('DL.Net.channel')));
  ok('접속 수(presence) = 3 이 화면에 들어감', await W.waitFor('DL.state.online === 3', 5000), String(await W.eval('DL.state.online')));
  const idA = await A.eval('DL.Net.me.id');
  ok('공개 id 는 토큰이 아님', !!idA && idA !== (await A.eval('sessionStorage.getItem("dl-token")')));

  console.log('\n[채팅 가림]');
  const t0 = Date.now();
  await say(A, '내 번호 010-1111-2222 야');
  ok('민서 · 구경 화면에 옴', await W.waitFor('[].slice.call(document.querySelectorAll(".chat-log .msg")).some(function(x){return x.textContent.indexOf("번호")>=0})', 3000) && await B.waitFor('[].slice.call(document.querySelectorAll(".chat-log .msg")).some(function(x){return x.textContent.indexOf("번호")>=0})', 1000));
  const dt = Date.now() - t0;
  console.log('       지안 보냄 → 구경 · 민서 화면: ' + dt + 'ms (같은 맥)');
  ok('1초 안', dt < 1000, dt + 'ms');
  ok('번호는 가려져 보임 (서버가 가림)', (await chatHas(W, '번호 가림')) && !(await chatHas(W, '1111')) && !(await chatHas(B, '1111')));

  console.log('\n[신고 → 바로 가림]');
  ok('구경 화면: 지안 글에 신고 단추', await W.eval('!!document.querySelector(".chat-log .msg .msg-report")'));
  await W.eval('document.querySelector(".chat-log .msg .msg-report").click(); true');
  ok('신고하면 지안 글이 구경 화면에서 사라짐', await W.waitFor('!' + '[].slice.call(document.querySelectorAll(".chat-log .msg")).some(function(x){return x.textContent.indexOf("번호")>=0})', 3000));
  ok('민서 화면엔 그대로 (내 화면만 가림)', await chatHas(B, '번호 가림'));
  await say(A, '다시 안녕');
  await B.waitFor('[].slice.call(document.querySelectorAll(".chat-log .msg")).some(function(x){return x.textContent.indexOf("다시 안녕")>=0})', 3000);
  ok('가린 아이의 새 글도 구경 화면엔 안 옴', !(await chatHas(W, '다시 안녕')));
  await srv.store.flush();
  const m = await (await fetch('http://localhost:' + srv.port + '/api/metrics')).json();
  ok('서버에 신고 1건 · 채팅 2건(가림 1)', m['신고'] && m['신고'].값 === 1 && m['채팅'] && m['채팅'].값 === 2, JSON.stringify({ 신고: m['신고'], 채팅: m['채팅'] }));

  console.log('\n[새로고침 = 이어 하기]');
  await A.goto(base + encodeURIComponent('지안'));
  ok('지안 새로고침 → 다시 붙음', await A.waitFor('!!(window.DL&&DL.Net&&DL.Net.online)', 30000));
  ok('같은 아이(공개 id 그대로)', (await A.eval('DL.Net.me.id')) === idA);
  await W.sleep(600);
  ok('접속 수는 3 그대로 (앞 연결 정리)', (await W.eval('DL.state.online')) === 3 && srv.game.onlineCount() === 3, String(await W.eval('DL.state.online')));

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
