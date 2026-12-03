// node 프로토타입/tests/e2e/models.e2e.mjs [사진폴더] — 토벌(raid.html)의 CC0 모델(js/models.js · assets/cc0) 갈아입기
// ① 묶음(cc0-models.js) = glb (pack-models.mjs --check) ② file:// 로 열어도 모델이 뜬다: 파티 넷 · 경기장 키트 · 관객 · 실패 0
// ③ 키 · 자리 = 찰흙 꼬마와 같다(맞는 반지름 · 이름표 그대로) ④ 상태 → 동작: 쉬기 · 달리기 · 구르기 · 쓰러짐 · 이김
// ⑤ 다시 도전 세 번: 동작 묶음 · 물건이 쌓이지 않는다 ⑥ 모델을 못 읽으면(묶음 없음 + file:// fetch 막힘) 찰흙 그대로 · 오류 0 ⑦ 콘솔 오류 0
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'raid.html')).href + '?seed=5&auto&intro=0';
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const pk = spawnSync(process.execPath, [join(HERE, '..', '..', 'tools', 'pack-models.mjs'), '--check'], { encoding: 'utf8' });
ok('묶음 cc0-models.js = assets/cc0/**.glb (pack-models.mjs --check)', pk.status === 0, (pk.stdout || pk.stderr).trim());

const b = await launch({ port: 9363 });
const G = 'DL.raidDebug.game()';
const ready = (n) => b.waitFor(`(function(){ try { var m = ${G}.stats().models; return m.chars === 4 && m.kit && m.fans === ${n}; } catch (e) { return false; } })()`, 25000);
const calm = () => b.eval(`(function(){ var s = ${G}.state(); s.boss.idleT = 99; s.boss.move = null; s.boss.act = { kind: 'hold', until: 1e9 }; s.teles.forEach(function (t) { t.done = true; }); s.teles = []; s.queue = []; s.players.forEach(function (p) { p.hp = p.hpMax; }); return true; })()`);
const myAnim = () => b.eval(`${G}.stats().anim[0]`);
try {
  await b.goto(PAGE);
  await b.sleep(600);
  const t0 = Date.now();
  ok('file:// 로 열어도 모델이 뜬다: 파티 넷 · 경기장 키트 · 관객 여섯', await ready(6), JSON.stringify(await b.eval(`(function(){ try { return ${G}.stats().models; } catch (e) { return String(e); } })()`)));
  const st = await b.eval('DL.Models.status()');
  ok('모델 읽기 실패 0 (KayKit 셋 + 동작 + Kenney 키트)', st.failed.length === 0 && st.loaded.length === 5, JSON.stringify(st) + ' · ' + (Date.now() - t0) + 'ms');
  // ③ 키 · 자리: 모델 키 ≈ 2.1(찰흙 꼬마 머리 끝) · 발이 바닥 · 몸 노드 = 규칙 자리
  const geo = await b.eval(`(function(){ var sc = ${G}.scene(), s = ${G}.state(), out = [];
    sc.transformNodes.filter(function (n) { return n.name === 'chm'; }).forEach(function (h) { var bb = h.getHierarchyBoundingVectors(true), p = h.parent.parent.position; out.push({ h: +(bb.max.y - bb.min.y).toFixed(2), foot: +bb.min.y.toFixed(2), x: +p.x.toFixed(2) }); });
    return { n: out.length, list: out, rule: s.players.map(function (p) { return +p.x.toFixed(2); }) }; })()`);
  ok('파티 모델 키 1.7~2.8(숨긴 모자 · 투구도 상자에 들어감) · 발은 바닥(±0.3) — 맞는 반지름 · 이름표 자리 그대로', geo.n === 4 && geo.list.every((g) => g.h > 1.7 && g.h < 2.8 && Math.abs(g.foot) < 0.3), JSON.stringify(geo.list));
  ok('그림 자리 = 규칙 자리 (모델은 그림만 바꾼다)', geo.list.every((g) => geo.rule.some((x) => Math.abs(x - g.x) < 0.3)), JSON.stringify(geo));
  // ④ 상태 → 동작
  await calm(); await b.sleep(500);
  ok('가만히 = 쉬기(Idle)', (await myAnim()) === 'Idle', await myAnim());
  await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; m.moveTo = { x: m.x + 5, z: m.z }; return true; })()`);
  await b.sleep(300);
  ok('걸으면 = 달리기(Running_A)', (await myAnim()) === 'Running_A', await myAnim());
  await b.sleep(900); await calm();
  await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; m.dodgeCd = 0; return DL.RaidCore.order(s, 0, { type: 'dodge', x: m.x - 3, z: m.z }); })()`);
  await b.sleep(90);
  ok('구르기 = 구르는 동작(Dodge_Forward)', (await myAnim()) === 'Dodge_Forward', await myAnim());
  await b.sleep(600); await calm();
  const castR = await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; m.cds.bubble = 0; m.dodge = null; m.dash = null; return DL.RaidCore.order(s, 0, { type: 'cast', id: 'bubble', x: s.boss.x, z: s.boss.z }); })()`);
  let castA = ''; for (let i = 0; i < 12 && castA !== 'Throw'; i++) { await b.sleep(50); castA = await myAnim(); }
  ok('스킬 = 스킬 동작(물방울 폭탄 = Throw)', castA === 'Throw', castR + ' · ' + castA);
  await b.sleep(700);
  await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; m.hp = 0; m.down = true; m.downT = 5; m.moveTo = null; return true; })()`);
  await b.sleep(1400);
  ok('쓰러지면 = 쓰러지는 동작 → 누운 자세(Death_A → Death_A_Pose)', /^Death_A/.test(await myAnim()), await myAnim());
  if (SHOTS) await b.shot(join(SHOTS, 'models-down.png'));
  await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; m.down = false; m.hp = m.hpMax; m.downT = 0; return true; })()`);
  await b.sleep(200);
  ok('다시 일어나면 = 일어나는 동작(Lie_StandUp)', (await myAnim()) === 'Lie_StandUp', await myAnim());
  await b.eval(`${G}.skip()`); await b.sleep(2300);
  const endA = await b.eval(`${G}.stats().anim`);
  ok('토벌 성공 = 모두 환호(Cheer)', endA.every((a) => a === 'Cheer'), JSON.stringify(endA));
  if (SHOTS) await b.shot(join(SHOTS, 'models-win.png'));
  // ⑤ 다시 도전 세 번
  await b.waitFor('!!document.querySelector("[data-again]")', 8000);
  // 물건 수는 스킬 그림이 다 사라진 뒤끼리 견준다(12/5: 결과 카드 때 막 쏜 스킬 그림 fxdisc · fxstar … 가 아직 남아 763 → 825 로 흔들림 — 3초 뒤엔 같은 수, 샌 것 아님)
  const fxQuiet = () => b.waitFor(`${G}.stats().effects === 0`, 10000, 100);
  await fxQuiet();
  const groupsA = await b.eval(`${G}.scene().animationGroups.length`), meshA = await b.eval(`${G}.stats().meshes`);
  for (let i = 0; i < 3; i++) {
    await b.eval('document.querySelector("[data-again]").click(); true');
    await b.sleep(300); await ready(6); await b.eval(`${G}.skip()`); await b.waitFor('!!document.querySelector("[data-again]")', 8000);
  }
  await fxQuiet();
  const groupsB = await b.eval(`${G}.scene().animationGroups.length`), meshB = await b.eval(`${G}.stats().meshes`);
  ok('다시 도전 세 번: 동작 묶음 · 물건이 쌓이지 않는다 (새 장면마다 같은 수)', groupsA === groupsB && Math.abs(meshA - meshB) < 40, 'groups ' + groupsA + ' → ' + groupsB + ' · meshes ' + meshA + ' → ' + meshB);
  ok('콘솔 오류 0 (모델 있음)', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));

  // ⑥ 묶음이 없으면 glb 를 fetch 로 받는다(http 로 열 때와 같은 길 — 시험 크롬은 file:// 읽기를 허락해 둠)
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.DL = window.DL || {}; Object.defineProperty(window.DL, 'ModelData', { get: function () { return undefined; }, set: function () {}, configurable: false });" });
  await b.goto(PAGE);
  await b.sleep(600);
  ok('묶음 없이 glb 를 받아도 모델이 뜬다 (http 길)', (await ready(6)) && (await b.eval('DL.Models.status().embedded')) === 0, JSON.stringify(await b.eval('DL.Models.status()')));
  // ⑦ 모델을 못 읽으면: 묶음도 없고 fetch 도 막히면 → 찰흙 그대로 · 판은 돈다 · 오류 0
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: "(function () { var f = window.fetch; window.fetch = function (u) { if (String(u).indexOf('assets/cc0') >= 0) return Promise.reject(new TypeError('시험: 막음')); return f.apply(this, arguments); }; })();" });
  await b.goto(PAGE);
  await b.sleep(600);
  await b.waitFor(`(function(){ try { return ${G}.state().phase === 'fight'; } catch (e) { return false; } })()`, 25000);
  await b.sleep(2500);
  const fb = await b.eval(`({ m: ${G}.stats().models, fails: DL.Models.status().failed.length, clay: ${G}.scene().meshes.filter(function (m) { return m.name === 'torso' || m.name === 'post' || m.name === 'rail'; }).length, t: ${G}.state().t })`);
  ok('모델을 못 읽으면 찰흙 그대로 (꼬마 · 울타리 · 레일) · 싸움은 돈다', fb.m.chars === 0 && !fb.m.kit && fb.fails > 0 && fb.clay > 10 && fb.t > 1, JSON.stringify(fb));
  if (SHOTS) await b.shot(join(SHOTS, 'models-fallback.png'));
  ok('콘솔 오류 0 (모델 없음)', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\nCC0 모델 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
