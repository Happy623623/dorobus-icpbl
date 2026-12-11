// node 프로토타입/tests/e2e/operator.e2e.mjs [사진폴더] — 운영자 화면(토벌 운영)에서 바꾼 숫자가 앱에 바로 반영되는가 (12/4 E단계 · 기획/29)
// ① 시작 화면 → 운영자 화면: 여섯 칸(이번 달 월드 보스 · 보상표 · 스킬 숫자 · 보스 퀴즈 · 안전 · 통계) · 미리 보기
// ② 보스 섬 전체 HP 20,000,000 · 남은 15,000,000 저장 → 틀린 값(남은 > 전체)은 거절 · 상태 그대로
// ③ 보상표 판마다 셀 77 저장 ④ 닫기 → 대시보드 카드 = 새 HP · 75.0% ⑤ 섬 3D 전광판 · 보스 판 = 75%
// ⑥ 섬에 있는 채로 다시 운영자 화면 → 남은 HP 14,000,000 → 닫으면 전광판이 70% 로 (운영 바뀜 이벤트)
// ⑦ 결과(7단계) = 섬 전체 HP 가 새 값에서 줄고 · 셀 +77 · 내 셀 +77 ⑧ 스킬 숫자 · 안전(쉬어 가기 1분 → 안내) ⑨ 콘솔 오류 0
// ⑩ 보스 퀴즈(문제 은행, 기획/31): 고치기 · 더하기 · 지우기 → 저장하면 DL.data.raid.quiz 가 바로 · 빈 문제 · 정답 안 고름은 거절 · 미리 보기 카드
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'index.html')).href + '?present=1';
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch();
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'operator-' + name + '.png')); };
const text = (sel) => b.eval('(document.querySelector(' + JSON.stringify(sel) + ') || {}).textContent || ""');
const D = (expr) => b.eval('(function(){ var D = DL.appDebug; return ' + expr + '; })()');
const setIn = (k, v) => b.eval(`(function(){ var i = document.querySelector('[data-k="${k}"]'); if (!i) return false; if (i.type === 'checkbox') i.checked = ${JSON.stringify(v)}; else i.value = ${JSON.stringify(String(v))}; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const save = (part) => b.eval(`(function(){ var x = document.querySelector('[data-act="save"][data-part="${part}"]'); if (!x) return false; x.click(); return true; })()`);
const view = async (id) => { await b.eval(`document.querySelector('.op-nav__item[data-view="${id}"]').click(); true`); return b.waitFor(`!!document.querySelector('.op-nav__item[data-view="${id}"][aria-current="page"]')`, 2000); };
const closePage = () => b.eval('document.querySelector(".pg-bar__close").click(); true');

try {
  await b.goto(PAGE);
  ok('앱이 뜬다 · 3D 준비', await b.waitFor('!!window.DL && !!DL.appDebug && !!DL.Ops && !!document.querySelector(".title")', 25000) && await b.waitFor('DL.UI.worldReady && DL.Main.worldOK()', 40000, 200));
  await b.eval('DL.MobaControls.noLock = true');

  console.log('\n[① 운영자 화면]');
  await b.eval('[].filter.call(document.querySelectorAll(".title .btn"), function (x) { return /운영자 화면/.test(x.textContent); })[0].click(); true');
  ok('시작 → 운영자 화면 · 여섯 칸 메뉴 · 첫 칸 = 이번 달 월드 보스', await b.waitFor('!!document.querySelector(".pg--operator [data-form=boss]")', 4000) &&
    (await b.eval('[].map.call(document.querySelectorAll(".op-nav__item"), function (x) { return x.textContent; }).join("|")')) === '이번 달 월드 보스|보상표|스킬 숫자|보스 퀴즈|안전|통계');
  ok('옛 칸(AI 고장 만들기 · 오늘·내일 고장 · 고장 틀)은 없다', !(await b.eval('/고장 틀|AI로 고장|내일 고장/.test(document.querySelector(".op").textContent)')));
  ok('보스 칸 = 지금 상태 (롤롤이 · 10,000,000 · 6,200,000)', (await b.eval('document.querySelector("[data-k=name]").value')) === '롤롤이' && (await b.eval('+document.querySelector("[data-k=hpMax]").value')) === 10000000 && (await b.eval('+document.querySelector("[data-k=hpLeft]").value')) === 6200000);
  await shot('1-boss');

  console.log('\n[② 보스 HP]');
  await setIn('hpLeft', 30000000);
  await save('boss');
  ok('남은 HP > 섬 전체 HP 는 거절 · 상태 그대로', await b.waitFor('!!document.querySelector("[data-note=boss] .op-warn")', 2000) && (await b.eval('DL.state.worldBoss.hpLeft')) === 6200000, await text('[data-note=boss]'));
  await setIn('hpMax', 20000000);
  await setIn('hpLeft', 15000000);
  ok('저장 전 미리 보기: 섬 전광판 75% · HP 막대', /남은 HP 75%/.test(await text('[data-calc=boss] .op-sign__t')) && /15,000,000 \/ 20,000,000/.test(await text('[data-calc=boss] .op-hpbar')), await text('[data-calc=boss] .op-sign__t'));
  await save('boss');
  ok('저장 → 바로 반영 (앱 상태 · 보상표의 보스)', await b.waitFor('!!document.querySelector("[data-note=boss] .op-done")', 2000) &&
    (await b.eval('DL.state.worldBoss.hpMax === 20000000 && DL.state.worldBoss.hpLeft === 15000000 && DL.data.raid.boss.hpMax === 20000000')));
  await shot('2-boss-saved');

  console.log('\n[③ 보상표]');
  ok('보상표 칸', await view('rewards') && (await b.eval('+document.querySelector("[data-k=cellsPerRaid]").value')) === 60);
  await setIn('cellsPerRaid', 77);
  ok('미리 보기: 한 달 20판이면 셀', /1,740/.test(await text('[data-calc=rewards]')), (await text('[data-calc=rewards] .op-calc')).slice(0, 60));
  await save('rewards');
  ok('저장 → 판마다 셀 77', await b.waitFor('DL.data.raid.cellsPerRaid === 77', 2000));
  await shot('3-rewards');

  console.log('\n[스킬 숫자 · 안전 · 통계]');
  ok('스킬 숫자 칸: 스킬 넷 + 물총 · 경험치', await view('skills') && (await b.eval('document.querySelectorAll(".op-skilltable tbody tr").length')) === 5 && (await b.eval('+document.querySelector("[data-k=xpMinigame]").value')) === 300);
  await setIn('list.dash.cd', 3);
  await save('skills');
  ok('물살 돌진 쿨타임 3초 저장 → DL.Skills', await b.waitFor('DL.Skills.get("dash").cd === 3', 2000));
  await shot('4-skills');
  // ⑩ 보스 퀴즈
  const qn0 = await b.eval('DL.data.raid.quiz.length');
  ok('보스 퀴즈 칸: 문제 은행 그대로(O · X 줄 · 보기 넷 줄) · 미리 보기 카드 둘', await view('quiz') && (await b.eval('document.querySelectorAll(".op-q").length')) === qn0 &&
    (await b.eval('document.querySelectorAll(".op-q__ans.is-ox").length')) === (await b.eval('DL.data.raid.quiz.filter(function (x) { return x.a.length === 2; }).length')) && (await b.eval('document.querySelectorAll(".op-qprev:not(.is-empty)").length')) === 2);
  ok('진짜 파티는 처음 문제 은행이라는 한 줄 (Codex 12/5 P1)', /진짜 파티 판은 처음 문제 은행으로 나와요/.test(await text('[data-quizparty]')));
  await setIn('q.0.q', '운영자가 고친 O X 문제예요.');
  ok('고치면 오른쪽 미리 보기 카드가 바로 바뀜(저장 전)', /운영자가 고친 O X 문제예요/.test(await text('[data-calc=quiz]')));
  await b.eval('document.querySelector(\'[data-act="qadd"][data-n="4"]\').click(); true');
  ok('+ 보기 넷 문제 더하기 → 빈 줄 하나 · 고친 글은 그대로', await b.waitFor(`document.querySelectorAll('.op-q').length === ${qn0 + 1}`, 2000) && (await b.eval(`document.querySelector('[data-k="q.0.q"]').value`)) === '운영자가 고친 O X 문제예요.');
  await save('quiz');
  ok('빈 문제 · 정답 안 고른 채 저장 → 거절 · 문제 은행 그대로', await b.waitFor('!!document.querySelector("[data-note=quiz] .op-warn")', 2000) && (await b.eval('DL.data.raid.quiz.length')) === qn0 && /빈 보기|문제 글|정답/.test(await text('[data-note=quiz]')), await text('[data-note=quiz]'));
  await setIn(`q.${qn0}.q`, '도로랜드 한가운데 있는 장치는?');
  for (const [j, v] of ['하모니아', '등대', '항구', '풍차'].entries()) await setIn(`q.${qn0}.a.${j}`, v);
  await b.eval(`(function(){ var r = document.querySelectorAll('[data-k="q.${qn0}.c"]')[0]; r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await shot('10-quiz-edit');
  await save('quiz');
  ok('채워서 저장 → 문제 은행에 바로(고친 글 · 새 문제 · 정답 번호)', await b.waitFor('!!document.querySelector("[data-note=quiz] .op-done")', 2000) &&
    (await b.eval(`JSON.stringify(DL.data.raid.quiz[${qn0}])`)) === JSON.stringify({ f: 'AI', q: '도로랜드 한가운데 있는 장치는?', a: ['하모니아', '등대', '항구', '풍차'], c: 0 }) && (await b.eval('DL.data.raid.quiz[0].q')) === '운영자가 고친 O X 문제예요.', await b.eval(`JSON.stringify(DL.data.raid.quiz[${qn0}])`));
  await b.eval(`document.querySelector('[data-act="qdel"][data-i="${qn0}"]').click(); true`);
  await save('quiz');
  ok('지우기 → 저장 → 문제 수가 처음대로', await b.waitFor(`DL.data.raid.quiz.length === ${qn0}`, 2000));
  await b.eval('document.querySelector(\'[data-act="reset"][data-part="quiz"]\').click(); true');
  ok('처음 값으로 → 문제 은행이 처음 글로', await b.waitFor(`DL.data.raid.quiz[0].q === '내 비밀번호는 친한 친구에게는 알려 줘도 괜찮아요.'`, 2000));
  await shot('10-quiz');
  ok('안전 칸: 늘 켜짐 셋 · 쉬어 가기 · 보호자 · 선생님', await view('safety') && (await b.eval('document.querySelectorAll(".op-pill.is-ok").length')) === 3 && (await b.eval('document.querySelectorAll(".op-check").length')) === 8);
  await setIn('nudgeMin', 1);
  await setIn('parent.reports', true);
  await save('safety');
  ok('쉬어 가기 1분 · 보호자가 신고도 봄 저장', await b.waitFor('DL.data.safety.nudgeMin === 1 && DL.data.safety.parent.reports === true', 2000));
  await shot('5-safety');
  ok('통계 칸: 예시 표시 · 지표 넷 · 막대 그림 · 이 기기 지금', await view('stats') && /예시/.test(await text('.op-head')) && (await b.eval('document.querySelectorAll(".op-kpi").length')) === 4 && (await b.eval('document.querySelectorAll(".op-chart svg rect").length')) === 14 && /20,000,000/.test(await text('[data-live-stats]')));
  await shot('6-stats');

  console.log('\n[④ 대시보드 · ⑤ 섬 전광판]');
  await closePage();
  ok('닫기 → 시작 화면', await b.waitFor('DL.state.screen === "title" && !!document.querySelector(".title")', 3000));
  await b.eval('[].filter.call(document.querySelectorAll(".title .btn"), function (x) { return /직접 해 보기/.test(x.textContent); })[0].click(); true');
  ok('대시보드 카드 = 새 HP 15,000,000 · 75.0%', await b.waitFor('DL.state.screen === "dashboard" && /15,000,000/.test(document.querySelector(".raid-card").textContent) && /75\\.0%/.test(document.querySelector(".raid-card").textContent)', 4000), (await text('.raid-card')).slice(0, 90));
  await shot('7-dashboard');
  await D('D.go(2)');
  ok('섬(2단계)', await b.waitFor('DL.state.screen === "island" && DL.appDebug.step() === 2 && DL.appDebug.hub.ready()', 25000));
  await b.sleep(600);
  ok('섬 3D 전광판 · 보스 판 = 75%', /남은 HP 75%/.test(await D('D.hub.board()')) && /HP 75\.0%/.test(await text('[data-bpct]')), (await D('D.hub.board()')).slice(0, 60) + ' / ' + await text('[data-bpct]'));

  console.log('\n[⑥ 섬에 있는 채로 바꾸기]');
  await b.eval('DL.Main.go("operator", { section: "boss" }); true');
  await b.waitFor('!!document.querySelector("[data-form=boss]")', 3000);
  await setIn('hpLeft', 14000000);
  await save('boss');
  await b.waitFor('!!document.querySelector("[data-note=boss] .op-done")', 2000);
  await closePage();
  ok('닫으면 섬으로 · 전광판 70% · 보스 판 70.0% (다시 그림)', await b.waitFor('DL.state.screen === "island" && /남은 HP 70%/.test(DL.appDebug.hub.board()) && /HP 70\\.0%/.test(document.querySelector("[data-bpct]").textContent)', 3000), await D('D.hub.board()'));
  await shot('8-island');

  console.log('\n[⑦ 결과]');
  const cells0 = await b.eval('DL.state.player.cells');
  await D('(D.model().applied = false, D.model().raid = null, D.go(7), true)');
  ok('결과(7단계) 화면', await b.waitFor('DL.appDebug.step() === 7 && !!document.querySelector(".d-result")', 6000));
  ok('결과의 섬 전체 HP 가 새 값(14,000,000)에서 시작', /14,000,000/.test(await text('[data-rhpt]')), await text('[data-rhpt]'));
  ok('결과가 다 나오면: 셀 +77 · 내 셀 +77 · HP 는 파티 딜만큼 줄어 있음', await b.waitFor('DL.appDebug.done() && !document.querySelector("[data-rew]").hidden', 15000, 200) &&
    /셀 \+77/.test(await text('[data-rcell]')) && (await b.eval('DL.state.player.cells')) === cells0 + 77 && (await b.eval('DL.state.worldBoss.hpLeft')) === 14000000 - 712500 && /13,287,500/.test(await text('[data-rhpt]')), await text('[data-rcell]') + ' / ' + await text('[data-rhpt]'));
  await shot('9-result');

  console.log('\n[⑧ 과몰입 안내]');
  const mins = await b.eval('DL.Main.tickPlay(61)');
  ok('쉬어 가기 1분 → 1분 넘게 놀면 안내', mins >= 1 && /쉬어 가요/.test(await text('.toast')), await text('.toast'));

  const errs = b.errors.filter((e) => !/favicon|ERR_FILE_NOT_FOUND|404|ERR_FAILED|Failed to load resource/.test(e));
  ok('콘솔 오류 0', errs.length === 0, errs.slice(0, 4).join(' | '));
} catch (e) {
  fail++;
  console.log('  FAIL 시험 도중 멈춤: ' + e.message);
} finally {
  b.close();
}
console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
