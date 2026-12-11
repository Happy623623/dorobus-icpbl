// node 프로토타입/tests/e2e/raid-hit.e2e.mjs [사진폴더] — 보스 타격감(기획/33 1절, 영균 12/5 "때린 게 손에 오게")
// 진짜 우클릭으로 롤롤이에게 물총을 계속 쏘고, 디버그 API(stats().hit)로 본다:
// ① 맞은 자리 별 터짐 · 튀는 조각이 생긴다(미리 만든 풀) ② 롤롤이가 그림만 밀린다 — 규칙 좌표는 그대로
// ③ 콤보 숫자가 2 넘게 오르고 오른쪽에 보인다 · 10 에서 통통 · 2초 안 맞히면 사라진다
// ④ HP 흰 띠가 맞은 직후 진짜 띠보다 넓다(깎인 만큼 남음) — 한 번도 좁아지지 않는다
// ⑤ 피해 숫자가 넘쳤다가 제자리(크게 → 1) · 치명타 숫자는 훨씬 크고 노랑 ⑥ 맞는 동안 장면 공용 이미지 처리 설정이 안 바뀜(12/5 18fps 사건) ⑦ 콘솔 오류 0
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', '..', 'raid.html')).href + '?seed=5&auto=1&intro=0';
const SHOTS = process.argv[2] || process.env.SHOTS || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? '  ok   ' : '  FAIL ') + name + (extra ? ' — ' + extra : '')); };

const b = await launch({ port: 9365 });
const G = 'DL.raidDebug.game()';
const mouse = async (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button) => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };
// 롤롤이는 공격 · 걷기를 쉬고, 친구 봇도 쉰다(내 맞힘만 보게) · 나를 롤롤이 앞 6칸에
const calm = () => b.eval(`(function(){ var s = ${G}.state(); s.boss.idleT = 99; s.boss.move = null; s.boss.act = { kind: 'hold', until: 1e9 }; s.teles.forEach(function(t){ t.done = true; }); s.teles = []; s.queue = []; s.players.forEach(function (p) { if (!p.me) p.bot = false; }); var m = s.players[0]; m.hp = m.hpMax; m.down = false; m.dodge = null; m.dash = null; m.dodgeCd = 0; var a = Math.atan2(m.x - s.boss.x, m.z - s.boss.z); m.x = s.boss.x + Math.sin(a) * 6; m.z = s.boss.z + Math.cos(a) * 6; m.moveTo = null; Object.keys(m.cds).forEach(function (k) { m.cds[k] = 0; }); return true; })()`);
// 디버그 값 + 화면에서 잰 것(콤보 글자 · 자리 · 보이나, HP 흰 띠 · 진짜 띠 너비)
const hit = () => b.eval(`(function(){ var h = ${G}.stats().hit, cb = document.querySelector('[data-combo]'), r = cb.getBoundingClientRect(); h.comboText = cb.textContent; h.comboSeen = h.comboOn && getComputedStyle(cb).opacity !== '0' && r.width > 0; h.comboX = r.left + r.width / 2;
  h.ghostW = document.querySelector('[data-bghost]').getBoundingClientRect().width; h.curW = document.querySelector('[data-bcur]').getBoundingClientRect().width; return h; })()`);
try {
  await b.goto(PAGE);
  ok('토벌 판이 바로 싸움으로 뜬다', await b.waitFor(`!!window.DL && !!DL.raidDebug && ${G}.state().phase === 'fight'`, 30000, 100));
  await calm(); await b.sleep(300);
  const h0 = await hit();
  ok('디버그 API 에 타격감 값이 있다 · 처음엔 콤보 0 · 안 보임', h0 && h0.combo === 0 && !h0.comboOn && !h0.comboSeen, JSON.stringify(h0));

  // 장면마다 크롬 안에서 잰다: 흰 띠 ≥ 진짜 띠 · 그림 자리 - 규칙 자리(밀려남) · 규칙 자리 그대로 · 숫자 크기(넘침) · 콤보 통통 · 이미지 처리 바뀜 수
  await b.eval(`(function(){ var g = ${G}, sc = g.scene(), s = g.state(), bn = sc.getTransformNodeByName('boss'), cb = document.querySelector('[data-combo]');
    var r = window.__hit = { frames: 0, minGap: 1e9, maxGap: 0, maxOff: 0, ruleMove: 0, maxPop: 0, bump: false, ip: 0, bx: s.boss.x, bz: s.boss.z };
    window.__ipO = sc.imageProcessingConfiguration.onUpdateParameters.add(function () { r.ip++; });
    new MutationObserver(function () { if (cb.classList.contains('bump')) r.bump = true; }).observe(cb, { attributes: true, attributeFilter: ['class'] });
    (function f() { if (r.stop) return; r.frames++;
      var gw = document.querySelector('[data-bghost]').getBoundingClientRect().width, cw = document.querySelector('[data-bcur]').getBoundingClientRect().width;
      r.minGap = Math.min(r.minGap, gw - cw); r.maxGap = Math.max(r.maxGap, gw - cw);
      r.maxOff = Math.max(r.maxOff, Math.hypot(bn.position.x - s.boss.x, bn.position.z - s.boss.z)); r.ruleMove = Math.max(r.ruleMove, Math.hypot(s.boss.x - r.bx, s.boss.z - r.bz));
      document.querySelectorAll('.rd-pop.mine, .rd-pop.crit').forEach(function (e) { var m = /scale\\(([\\d.]+)\\)/.exec(e.style.transform || ''); if (m && +e.style.opacity > 0) r.maxPop = Math.max(r.maxPop, +m[1]); });
      requestAnimationFrame(f); })();
    return true; })()`);
  // 진짜 우클릭으로 롤롤이 = 물총 계속
  const bp = await b.eval(`(function(){ var s = ${G}.state(); return ${G}.ground(s.boss.x, s.boss.z); })()`);
  await click(bp, 'right');
  await b.waitFor(`${G}.stats().hit.combo >= 3`, 6000, 30);
  const h1 = await hit();
  if (SHOTS) await b.shot(join(SHOTS, 'raid-hit.png'));
  ok('맞은 자리 별 터짐이 생긴다(풀에서)', h1.bursts >= 2, '별 ' + h1.bursts + ' · 지금 켜진 것 ' + h1.liveBursts);
  ok('때린 쪽 반대로 조각이 튄다', h1.chipsMade >= 8, '조각 ' + h1.chipsMade);
  ok('콤보 숫자가 1 넘게 오르고 화면 오른쪽에 보인다', h1.combo > 1 && h1.comboSeen && h1.comboX > 1280 * 0.7 && /콤보\s*\d+/.test(h1.comboText), h1.combo + ' · "' + h1.comboText + '" · x ' + Math.round(h1.comboX));
  ok('HP 흰 띠가 있고 맞은 직후 진짜 띠 이상', h1.ghostW >= h1.curW - 0.5 && h1.ghostW > 0, '흰 ' + h1.ghostW.toFixed(1) + ' · 진짜 ' + h1.curW.toFixed(1));
  // 10 콤보까지 계속 쏜다
  await b.waitFor(`${G}.stats().hit.combo >= 11`, 9000, 50);
  const h2 = await hit();
  const r = await b.eval('(function(){ var r = window.__hit; r.stop = true; DL.raidDebug.game().scene().imageProcessingConfiguration.onUpdateParameters.remove(window.__ipO); return r; })()');
  ok('HP 흰 띠는 한 번도 진짜 띠보다 좁아지지 않고, 깎인 만큼 남는 때가 있다', r.minGap >= -0.5 && r.maxGap >= 1, '최소 ' + r.minGap.toFixed(2) + 'px · 최대 ' + r.maxGap.toFixed(1) + 'px · ' + r.frames + '장면');
  ok('롤롤이가 그림만 밀린다 (규칙 좌표는 그대로)', r.maxOff > 0.08 && r.ruleMove < 1e-6 && h2.maxKb > 0.08, '그림 ' + r.maxOff.toFixed(3) + ' · 규칙 ' + r.ruleMove);
  ok('피해 숫자가 넘쳤다가 제자리 (크게 튀어나옴)', r.maxPop >= 1.2, '최대 ×' + r.maxPop.toFixed(2));
  ok('콤보 10 에서 한 번 통통', h2.combo >= 11 && r.bump, '콤보 ' + h2.combo + ' · 통통 ' + r.bump);
  ok('맞는 동안 장면 공용 이미지 처리 설정이 안 바뀐다 (18fps 사건)', r.ip === 0, r.ip + '번');
  const crit = await b.eval(`(function(){ var L = document.querySelector('[data-labels]'), a = document.createElement('div'), c = document.createElement('div'); a.className = 'rd-pop mine'; c.className = 'rd-pop crit'; a.textContent = c.textContent = '99'; L.appendChild(a); L.appendChild(c);
    var fa = parseFloat(getComputedStyle(a).fontSize), fc = parseFloat(getComputedStyle(c).fontSize), col = getComputedStyle(c).color; a.remove(); c.remove(); return { fa: fa, fc: fc, col: col }; })()`);
  const rgb = (crit.col.match(/\d+/g) || []).map(Number);
  ok('치명타 숫자는 훨씬 크고 노랑', crit.fc >= crit.fa * 1.8 && rgb[0] > 220 && rgb[1] > 190 && rgb[2] < 140, crit.fa + 'px → ' + crit.fc + 'px · ' + crit.col);

  // 쏘기를 멈추면(옆 땅 우클릭) 2초 뒤 콤보가 사라진다
  const me = await b.eval(`(function(){ var s = ${G}.state(), m = s.players[0]; return ${G}.ground(m.x + (m.x - s.boss.x) * 0.3, m.z + (m.z - s.boss.z) * 0.3); })()`);
  await click(me, 'right');
  await b.sleep(900);
  const h3 = await hit();
  await b.sleep(1700);
  const h4 = await hit();
  ok('2초 안 맞히면 콤보가 사라진다', h3.comboSeen && h4.combo === 0 && !h4.comboOn, '0.9초 ' + h3.combo + '(' + h3.comboOn + ') → 2.6초 ' + h4.combo + '(' + h4.comboOn + ')');
  ok('조각 · 별은 다 끝나면 풀로 돌아간다(쌓이지 않음)', h4.liveChips === 0 && h4.liveBursts === 0, '조각 ' + h4.liveChips + ' · 별 ' + h4.liveBursts);
  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} finally {
  b.close();
}
console.log(`\n보스 타격감 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
