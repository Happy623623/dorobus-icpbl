// node 프로토타입/tests/e2e/demo.e2e.mjs [사진폴더] — 토벌 시연 한 흐름(demo.html)을 크롬에서 처음부터 끝까지.
// ① 바빌론 · 마이룸 카드 → 포털 → 섬 ② 클릭으로 걷기 ③ 스킬 키(W) · 기본 공격(A) ④ 전광판 = 섬 HP · 딜 순위
// ⑤ 점검대 → 미니게임 덮개 → '시연: 과제 달성으로 넘기기' → 새 스킬 카드 · Lv5(2단계 모양) ⑥ Q 로 물살 돌진
// ⑦ 토벌 입구 → 파티 찾기 → 토벌(진짜 또는 임시) → 결과: 섬 HP 감소 · Lv8 ⑧ 한 달 뒤 → 토벌 완료 · 순위 · 예고 · 한 바퀴 ⑨ 콘솔 오류 0.
// 바빌론 · 글꼴은 CDN(인터넷 필요).
import { launch } from './cdp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'demo.html')).href;
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9353 });
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'demo-' + name + '.png')); };
const KEYS = { KeyN: [78, 'n'], KeyW: [87, 'w'], KeyA: [65, 'a'], KeyQ: [81, 'q'], KeyE: [69, 'e'] };
const tap = async (code) => {
  const [vk, key] = KEYS[code];
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk });
  await b.sleep(40);
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk });
  await b.sleep(120);
};
const click = async (x, y, button = 'left') => {
  await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, clickCount: 1, buttons: button === 'left' ? 1 : 2 });
  await b.sleep(60);
  await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, clickCount: 1 });
};
const D = (expr) => b.eval('(function(){ var D = DL.demoDebug; return ' + expr + '; })()');
const text = (sel) => b.eval('(document.querySelector(' + JSON.stringify(sel) + ') || {}).textContent || ""');

try {
  await b.goto(PAGE);
  ok('demo.html 이 뜬다 (바빌론 · 섬 · 마이룸 카드)', await b.waitFor('!!window.BABYLON && !!window.DL && !!DL.demoDebug && !!document.querySelector("[data-portal]")', 25000));
  const temp = await D('D.temp');
  console.log('       임시 대역: ' + (temp.length ? temp.join(', ') : '없음 (모두 진짜 모듈)'));
  await b.sleep(900);
  await shot('1-title');

  await b.eval('document.querySelector("[data-portal]").click(); true');
  ok('포털 → 섬 (2단계)', await b.waitFor('DL.demoDebug.step() === 2', 4000));
  await b.sleep(1600);
  await shot('2-island');

  // 클릭으로 걷기: 화면 오른쪽 아래를 누르면 내가 움직인다
  const p0 = await D('D.hub.me()');
  await click(860, 520);
  await b.sleep(900);
  const p1 = await D('D.hub.me()');
  ok('클릭으로 걷기', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 1.5, JSON.stringify([p0.x.toFixed(1), p0.z.toFixed(1)]) + ' → ' + JSON.stringify([p1.x.toFixed(1), p1.z.toFixed(1)]));

  // 스킬 키: 작은 이상 현상 쪽을 겨누고 W(물방울 폭탄) · A(기본 공격)
  const mobsBefore = await D('D.hub.mobs().filter(function (m) { return !m.dead; }).length');
  await D('(function(){ var me = D.hub.me(), m = D.hub.mobs().filter(function (x) { return !x.dead; }).sort(function (a, c) { return Math.hypot(a.x-me.x,a.z-me.z) - Math.hypot(c.x-me.x,c.z-me.z); })[0]; D.hub.teleport(m.x - 3, m.z - 3); D.hub.faceTo(m.x, m.z); return true; })()');
  await b.sleep(300);
  await tap('KeyW');
  await b.sleep(250);
  await shot('2-skill');
  await b.sleep(700);
  await D('(function(){ var me = D.hub.me(), m = D.hub.mobs().filter(function (x) { return !x.dead; }).sort(function (a, c) { return Math.hypot(a.x-me.x,a.z-me.z) - Math.hypot(c.x-me.x,c.z-me.z); })[0]; D.hub.teleport(m.x - 1.4, m.z); D.hub.faceTo(m.x, m.z); return true; })()');
  await tap('KeyA'); await b.sleep(500); await tap('KeyA'); await b.sleep(500);
  const mobsAfter = await D('D.hub.mobs().filter(function (m) { return !m.dead; }).length');
  const bubbleXp = await D('D.model().skills.bubble');
  ok('W 물방울 폭탄 · A 기본 공격으로 작은 이상 현상이 터진다 (스킬 경험치 +)', mobsAfter < mobsBefore && bubbleXp.xp > 0, mobsBefore + ' → ' + mobsAfter + ' · 물방울 ' + JSON.stringify(bubbleXp));

  // 전광판: 가까이 가서 E
  await D('(function(){ var p = D.hub.places.sign; D.hub.teleport(p.nx, p.nz - 0.5, Math.PI); return true; })()');
  await b.sleep(500);
  ok('전광판 앞 → "E 전광판 크게 보기"', /전광판/.test(await text('[data-prompt]')));
  await shot('2-sign');
  await tap('KeyE');
  await b.sleep(400);
  const board = await text('.d-board');
  ok('전광판 = 섬 전체 HP · 남은 날 · 딜 순위(나 14위)', /6,200,000/.test(board) && /남은 날/.test(board) && /14위/.test(board) && /1위/.test(board), board.slice(0, 120));
  await shot('2-board');
  await tap('KeyE');
  ok('E 로 닫힘', await b.waitFor('!document.querySelector(".d-board")', 1500));

  // 점검대 → 미니게임
  await D('(function(){ var p = D.hub.places.coaster; D.hub.teleport(p.nx, p.nz); return true; })()');
  await b.sleep(500);
  ok('점검대 앞 → "E 롤러코스터 과제"', /롤러코스터 과제/.test(await text('[data-prompt]')));
  await tap('KeyE');
  ok('미니게임 덮개 + 과제 목록', await b.waitFor('DL.demoDebug.step() === 3 && document.querySelectorAll(".d-tasks li").length > 0 && !!document.querySelector("[data-skip]")', 4000));
  await b.sleep(1500);
  await shot('3-coaster');
  await b.eval('document.querySelector("[data-skip]").click(); true');
  ok('시연 넘기기 → 새 스킬 카드', await b.waitFor('!!document.querySelector(".d-unlock")', 3000), await text('.d-unlock h2'));
  await b.sleep(1400);
  await shot('3-unlock-t1');
  const lv5 = await b.waitFor('DL.demoDebug.done() && DL.demoDebug.model().skills.dash.level >= 5', 20000, 200);
  ok('스킬 경험치가 차서 물살 돌진 Lv5 (2단계 모양)', lv5 && /2단계/.test(await text('[data-utier]')), JSON.stringify(await D('D.model().skills.dash')));
  await shot('3-unlock-t2');

  // 4. 섬에서 Q
  await b.eval('document.querySelector("[data-ugo]").click(); true');
  ok('섬으로 → Q 안내', await b.waitFor('DL.demoDebug.step() === 4', 2000) && /Q/.test(await text('[data-hint]')));
  const q0 = await D('D.hub.me()');
  await tap('KeyQ');
  await b.sleep(250);
  await shot('4-dash');
  await b.sleep(400);
  const q1 = await D('D.hub.me()');
  ok('Q 물살 돌진 = 앞으로 돌진', Math.hypot(q1.x - q0.x, q1.z - q0.z) > 3, Math.hypot(q1.x - q0.x, q1.z - q0.z).toFixed(1) + ' 이동');

  // 5. 토벌 입구 → 파티 찾기
  await D('(function(){ var p = D.hub.places.gate; D.hub.teleport(p.nx, p.nz); return true; })()');
  await b.sleep(500);
  ok('토벌 입구 앞 → "E 토벌 입장"', /토벌 입장/.test(await text('[data-prompt]')));
  await tap('KeyE');
  ok('파티 찾기 → 셋이 자동으로 채워짐', await b.waitFor('DL.demoDebug.step() === 5 && document.querySelectorAll(".d-ps.in").length === 3 && !document.querySelector("[data-enter]").disabled', 6000));
  await shot('5-party');
  await b.eval('document.querySelector("[data-enter]").click(); true');
  ok('입장 → 토벌 화면', await b.waitFor('DL.demoDebug.step() === 6 && !!document.querySelector("[data-raid]") && document.querySelector("[data-raid]").children.length > 0', 4000));
  await b.sleep(2500);
  await shot('6-raid');

  // 6 → 7. 토벌 넘기기 → 결과
  const hpBefore = await D('D.model().island.hpLeft');
  await tap('KeyN');
  ok('N(다음) → 결과', await b.waitFor('DL.demoDebug.step() === 7 && !!document.querySelector(".d-result")', 4000));
  await b.sleep(1800);
  await shot('7-result-mid');
  const resDone = await b.waitFor('DL.demoDebug.done() && !!document.querySelector("[data-rgo]") && !document.querySelector("[data-rgo]").hidden', 15000, 200);
  const m7 = await D('D.model()');
  const rank7 = await D('D.rank()');
  ok('결과: 섬 전체 HP 가 파티 딜만큼 줄고 Lv8 · 순위 오름', resDone && m7.island.hpLeft < hpBefore && m7.level === 8 && rank7 < 14 && /Lv8/.test(await text('.d-lvup')), 'HP ' + hpBefore + ' → ' + m7.island.hpLeft + ' · Lv' + m7.level + ' · ' + rank7 + '위');
  await shot('7-result');
  await b.eval('document.querySelector("[data-rgo]").click(); true');
  ok('섬으로 → "한 달 뒤" 단추', await b.waitFor('!document.querySelector("[data-month]").hidden', 2000));
  await b.sleep(900);
  await shot('7-island');

  // 8. 한 달 뒤
  await b.eval('document.querySelector("[data-month]").click(); true');
  ok('한 달 뒤 → 토벌 완료!', await b.waitFor('DL.demoDebug.step() === 8 && DL.demoDebug.model().island.done && /토벌 완료/.test(document.querySelector(".d-month-card").textContent)', 8000, 200));
  await b.sleep(600);
  await shot('8-done');
  await b.waitFor('DL.demoDebug.done()', 5000);
  await tap('KeyN');
  ok('딜 순위 보상 (1~3위 · 4~10위 · 모두에게)', await b.waitFor('!!document.querySelector(".d-rankc") && /모두에게/.test(document.querySelector(".d-rankc").textContent)', 3000));
  await b.sleep(600);
  await shot('8-rank');
  await tap('KeyN'); await tap('KeyN');
  ok('다음 달 보스 예고', await b.waitFor('!!document.querySelector(".d-teaser")', 3000));
  await shot('8-teaser');
  await tap('KeyN'); await tap('KeyN');
  ok('한 바퀴 정리 카드', await b.waitFor('document.querySelectorAll(".d-node").length === 5', 3000));
  await b.sleep(400);
  await shot('8-end');

  // 발표자: 처음부터 N 만 눌러 끝까지 (미니게임 · 토벌 · 연출을 모두 건너뜀)
  await b.eval('document.querySelector("[data-again]").click(); true');
  ok('처음부터 → 1단계', await b.waitFor('DL.demoDebug.step() === 1 && !!document.querySelector("[data-portal]")', 3000));
  let presses = 0;
  while (presses < 60 && !(await b.eval('document.querySelectorAll(".d-node").length === 5'))) { await tap('KeyN'); await b.sleep(250); presses++; }
  ok('N 만 눌러도 1 → 8 한 바퀴 카드까지 간다', await b.eval('document.querySelectorAll(".d-node").length === 5'), 'N ' + presses + '번 · Lv' + (await D('D.model().level')));
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n토벌 시연 한 흐름 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
