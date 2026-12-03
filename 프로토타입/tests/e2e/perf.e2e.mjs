// node 프로토타입/tests/e2e/perf.e2e.mjs — 학생 노트북 흉내(CPU 4배 느리게 · 1280×720 · toon 기본)로 발표 길이 버티는지 (F 12/5, 기획/28 '노트북 성능')
// ① 처음 열기 → 곧장 섬: 섬이 손에 잡히기(RaidFlow.ready)까지 N 초 안
// ② 토벌 싸움(스킬을 계속 쏨): 자동 품질이 자리 잡은 뒤 장면 사이 가운데값이 M ms 아래 · 맞을 때 번쩍이 재질을 다시 준비시키지 않음
// ③ 대시보드 동안 3D 를 그리지 않는다(흰 화면 뒤) ④ 콘솔 오류 0.
// N · M 고른 까닭(12/5 이 맥에서 잼, 4배): 섬 준비 4.1 ~ 4.3초 → N = 12초(약 3배 여유: 다른 시험 · 작업자가 같이 돌아도). 토벌 가운데값 고치기 전 50ms(20fps),
// 고친 뒤 16.7 ~ 33ms → M = 40ms(고치기 전 값 50 은 걸리고, 화면 주사율 두 칸 33.3 은 통과). 장면 사이는 화면 주사율(16.7ms) 단위로 끊겨 나온다.
// 시연과 같은 길(로컬 서버 http — glb · 소리를 fetch). 바빌론은 CDN(막히면 vendor/).
import { launch, serve } from './cdp.mjs';

const RATE = +(process.env.PERF_CPU || 4), N_SEC = 12, M_MS = 40;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };
const server = await serve();
const b = await launch({});
// 장면 사이 시간(rAF) 가운데값 · 95% — 크롬 안에서 잰다(CDP 왕복이 끼지 않게)
const frames = (ms) => b.eval(`new Promise(function (res) { var t = [], last = performance.now(), end = last + ${ms}; (function f(now) { t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else { t.shift(); t.sort(function (a, c) { return a - c; }); res({ n: t.length, med: +t[t.length >> 1].toFixed(1), p95: +t[Math.floor(t.length * 0.95)].toFixed(1) }); } })(performance.now()); })`);
try {
  // 캐시 데우기(바빌론 CDN · 글꼴) — 발표 노트북도 한 번은 열어 본 상태
  await b.goto(server.base + 'index.html?present=1');
  await b.waitFor('!!window.DL && !!DL.Main', 60000);
  await b.sleep(1500);
  await b.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  // ① 처음 열기 → 섬
  await b.goto(server.base + 'index.html?present=1');
  await b.waitFor('!!window.DL && !!DL.Main', 60000, 20);
  await b.eval('DL.Main.go("island"); true');
  const up = await b.waitFor('DL.RaidFlow && DL.RaidFlow.ready()', 60000, 50);
  const tIsl = await b.eval('Math.round(performance.now())');
  ok(`처음 열기 → 섬이 손에 잡히기까지 ${N_SEC}초 안 (CPU ${RATE}배 느리게)`, up && tIsl < N_SEC * 1000, (tIsl / 1000).toFixed(2) + '초');
  // ③ 대시보드 = 3D 멈춤 · 섬으로 돌아오면 다시 그림
  await b.eval('DL.Main.go("dashboard"); true'); await b.sleep(400);
  const dash = await b.eval('(function(){ var s = DL.World.scene(), n0 = s.getFrameId(); return new Promise(function (r) { setTimeout(function () { r(s.getFrameId() - n0); }, 600); }); })()');
  await b.eval('DL.Main.go("island"); true');
  await b.waitFor('DL.RaidFlow && DL.RaidFlow.ready()', 60000, 50);
  const back = await b.eval('(function(){ var s = DL.World.scene(), n0 = s.getFrameId(); return new Promise(function (r) { setTimeout(function () { r(s.getFrameId() - n0); }, 600); }); })()');
  ok('대시보드(흰 화면)가 덮는 동안 섬을 그리지 않고 · 섬으로 오면 다시 그린다', dash === 0 && back > 3, JSON.stringify({ dash, back }));
  // ② 토벌: 오프닝 건너뛰고 모든 스킬을 계속 쏜다(그림만 — 규칙은 봇이 돌림) → 자동 품질이 자리 잡을 때까지(칸이 6초 안 바뀜, 최대 30초) → 3초 잼
  await b.eval('DL.appDebug.go(6); true');
  await b.waitFor('!!DL.appDebug.raid() && (DL.appDebug.raid().inIntro() || DL.appDebug.raid().state().phase === "fight")', 60000, 100);
  await b.eval('DL.appDebug.raid().skipIntro(); true');
  await b.waitFor('DL.appDebug.raid().state().phase === "fight"', 20000, 100);
  await b.eval(`(function(){ var g = DL.appDebug.raid(), ids = ['dash', 'bubble', 'whirl', 'tide'], i = 0; window.__fxT = setInterval(function () { try { g.fx(ids[i++ % 4], 3); var s = g.state(); s.boss.hp = Math.max(s.boss.hp, s.boss.hpMax * 0.6); s.t = Math.min(s.t, 60); } catch (e) {} }, 350); return true; })()`);
  let last = '', same = 0;
  for (let i = 0; i < 60 && same < 12; i++) { const q = await b.eval('JSON.stringify(DL.appDebug.raid().stats().quality.down)'); same = q === last ? same + 1 : 0; last = q; await b.sleep(500); }
  // 맞을 때 번쩍(밝기)이 재질을 다시 준비시키지 않는다: 3초 동안 공용 밝기 설정이 한 번도 안 바뀜
  await b.eval(`(function(){ var sc = DL.appDebug.raid().scene(); window.__ipN = 0; window.__ipO = sc.imageProcessingConfiguration.onUpdateParameters.add(function () { window.__ipN++; }); return true; })()`);
  const f = await frames(3000);
  const ipN = await b.eval('(function(){ DL.appDebug.raid().scene().imageProcessingConfiguration.onUpdateParameters.remove(window.__ipO); return window.__ipN; })()');
  const q = await b.eval('DL.appDebug.raid().stats().quality');
  await b.eval('clearInterval(window.__fxT); true');
  ok(`토벌(스킬 계속) 장면 사이 가운데값 < ${M_MS}ms (자동 품질 자리 잡은 뒤)`, f.med < M_MS, JSON.stringify({ ...f, quality: q.down, log: q.log.map((x) => x.why) }));
  ok('토벌: 화면 번쩍(밝기 · 비네트)이 장면 공용 설정을 안 건드린다 (재질 다시 준비 0)', ipN === 0, '공용 설정 바뀐 수 ' + ipN);
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} catch (e) { ok('시험이 끝까지 돈다', false, String(e && e.stack || e)); }
finally { b.close(); server.close(); }
console.log(`\n노트북 성능 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
