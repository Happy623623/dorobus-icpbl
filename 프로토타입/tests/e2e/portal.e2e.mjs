// node 프로토타입/tests/e2e/portal.e2e.mjs [사진폴더] — 기획/33 2절 미니게임 모음 (크롬, 진짜 앱 index.html?present=1 · 1280×720)
// ① G = 열림 · 카드 여섯(롤러코스터 · 산성비 먼저) · 카드마다 기구 이름 · 계열 · 한 줄 · 스킬 넷(Lv / 자물쇠) · 시간 · 바로 가기 · 흐름 띠 · 단계 번호 없음
// ② 열린 동안 섬 단축키는 쉰다(Q 겨누기 · I 패널 · M 큰 지도 · E) · Esc · G 닫힘 · 작은 지도 옆 단추로도 열림
// ③ 산성비 바로 가기 = 산성비 판 + 내가 오락기 옆 · 롤러코스터 바로 가기 = 코스터 판(3단계) · 관람차 바로 가기 = 관람차 점검대 카드
// ④ 덮개 · 토벌 중엔 안 열림 · 단계 · 화면이 바뀌면 닫힘 ⑤ 콘솔 오류 0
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

const b = await launch({});
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'portal-' + name + '.png')); };
const KEYS = { KeyG: [71, 'g'], KeyQ: [81, 'q'], KeyE: [69, 'e'], KeyI: [73, 'i'], KeyM: [77, 'm'], KeyK: [75, 'k'], Escape: [27, 'Escape'] };
const tap = async (code) => { const [vk, key] = KEYS[code]; await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk }); await b.sleep(40); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk }); await b.sleep(150); };
const tab = async (shift) => { const m = shift ? 8 : 0; await b.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Tab', key: 'Tab', windowsVirtualKeyCode: 9, modifiers: m }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Tab', key: 'Tab', windowsVirtualKeyCode: 9, modifiers: m }); await b.sleep(40); };
const mouse = (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p) => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, 'left'); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, 'left'); };
const center = (sel) => b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, top: r.top, bottom: r.bottom }; })()`);
const clickSel = async (sel) => { const p = await center(sel); if (p) await click(p); await b.sleep(250); return !!p; };
const D = (expr) => b.eval('(function(){ var D = DL.appDebug, H = D.hub, W = DL.World, MP = DL.MinigamePortal; return ' + expr + '; })()');
const isOpen = () => b.eval('DL.MinigamePortal.isOpen() && !!document.querySelector("[data-mgportal]")');
const onIsland2 = () => b.waitFor('DL.appDebug.step() === 2 && DL.state.screen === "island" && !document.querySelector(".d-ov.on") && DL.RaidFlow.ready()', 10000);
const far = () => D('(H.teleport(0, -36), W.view.center(), true)');

try {
  await b.goto(PAGE);
  ok('앱이 뜬다', await b.waitFor('!!window.DL && !!DL.appDebug && DL.UI && DL.UI.worldReady && DL.Main.worldOK()', 45000, 200));
  await b.eval('DL.MobaControls.noLock = true');
  await D('D.go(2)');
  ok('섬 2단계', await b.waitFor('DL.appDebug.step() === 2 && DL.state.screen === "island" && !document.querySelector(".d-ov.on") && DL.appDebug.hub.ready()', 20000));
  await b.sleep(1500);

  // ① G = 열림 · 카드 여섯
  ok('G 는 다른 단축키와 안 겹친다(섬 스킬 칸 · 고정 키에 없음)', await b.eval('Object.keys(DL.appDebug.loadout()).indexOf("KeyG") < 0 && DL.Skills.SLOTS.indexOf("KeyG") < 0'));
  const btn = await center('[data-mpbtn]'), mm = await center('.d-hud .mm'), sk = await center('.d-skills');
  ok('작은 지도 바로 위에 미니게임 단추(G)', !!btn && !!mm && btn.bottom <= mm.top && mm.top - btn.bottom < 30 && Math.abs((btn.x + btn.w / 2) - (mm.x + mm.w / 2)) < 2 && /미니게임/.test(await b.eval('document.querySelector("[data-mpbtn]").textContent')), JSON.stringify({ btn, mm }));
  ok('단추가 스킬 칸 · 도감 단추를 안 가린다', !!sk && (btn.x - btn.w / 2 >= sk.x + sk.w / 2 || btn.bottom <= sk.top), JSON.stringify({ btn, sk }));
  await tap('KeyG');
  ok('G = 미니게임 모음이 열린다', await b.waitFor('DL.MinigamePortal.isOpen() && !!document.querySelector("[data-mgportal]")', 3000));
  const cards = await D('MP.cards()');
  ok('카드 여섯 — 롤러코스터 · 산성비 먼저, 그다음 관람차 · 하모니아 · 전광판 · 사파리', cards.map((c) => c.ride).join() === '롤러코스터,산성비,관람차,하모니아,전광판,사파리', cards.map((c) => c.ride).join());
  const dom = await b.eval(`[].map.call(document.querySelectorAll('[data-mgportal] [data-mpcard]'), function (c) { return { id: c.getAttribute('data-mpcard'), h: c.querySelector('h3').textContent, fam: c.querySelector('.mp-fam').textContent, line: c.querySelector('.mp-line').textContent,
    time: c.querySelector('.mp-time').textContent, ic: c.querySelectorAll('.mp-skills li').length, on: c.querySelectorAll('.mp-skills li.on').length, lv: [].map.call(c.querySelectorAll('.mp-skills li.on small'), function (s) { return s.textContent; }).join(),
    art: !!c.querySelector('.mp-art svg'), go: !!c.querySelector('[data-mpgo]') && c.querySelector('[data-mpgo]').textContent }; })`);
  ok('화면 카드도 여섯', dom.length === 6 && dom.map((c) => c.id).join() === 'coaster,rain,wheel,harmonia,board,safari', dom.map((c) => c.id).join());
  ok('카드마다: 그림 · 기구 이름 · 계열 · 한 줄 · 스킬 넷 · 바로 가기', dom.every((c) => c.art && c.h && /스킬$/.test(c.fam) && c.line.length > 5 && c.ic === 4 && c.go === '바로 가기'), JSON.stringify(dom[0]));
  ok('한 줄 = 도감 계열 한 줄(F.line)', await b.eval(`DL.Skills.FAMILIES.every(function (f) { var c = document.querySelector('[data-mgportal] [data-mpcard="' + f.id + '"] .mp-line'); return c && c.textContent === f.line; })`));
  ok('시간: 롤러코스터 1~2분 · 산성비 30초 · 나머지 준비 중', dom[0].time === '1~2분' && dom[1].time === '30초' && dom.slice(2).every((c) => c.time === '준비 중'), dom.map((c) => c.time).join());
  ok('물 스킬 넷은 열림(Lv) · 비 스킬은 자물쇠', dom[0].on === 4 && /^Lv\d+(,Lv\d+){3}$/.test(dom[0].lv) && dom[1].on === 0 && (await b.eval('document.querySelectorAll("[data-mpcard=rain] .mp-skills li").length')) === 4, JSON.stringify({ c: dom[0].lv, r: dom[1].on }));
  const txt = await b.eval('document.querySelector("[data-mgportal]").textContent');
  ok('흐름 띠 · 단계 번호 · 긴 설명 없음(카드 글 = 이름 · 계열 · 한 줄 · 시간뿐)', !/단계|STEP|①|→|▶/.test(txt) && !(await b.eval('!!document.querySelector("[data-mgportal] .d-steps, [data-mgportal] ol")')), txt.slice(0, 80));
  const box = await center('[data-mgportal] .mp-box');
  ok('1280×720 한 화면에 카드 여섯이 다 들어간다', box && box.top >= 0 && box.bottom <= 720 && await b.eval('(function(){ var c = document.querySelectorAll("[data-mgportal] [data-mpcard]"); return [].every.call(c, function (e) { var r = e.getBoundingClientRect(); return r.bottom <= 720 && r.right <= 1280; }); })()'), JSON.stringify(box));
  await shot('open');

  // ② 열린 동안 섬 단축키는 쉰다
  await tap('KeyQ');
  ok('Q = 겨누기 안 열림', !(await b.eval('document.querySelector("#world-canvas").getAttribute("data-aim")')) && await isOpen());
  await tap('KeyI');
  ok('I = 가방 패널 안 열림', !(await b.eval('DL.UI.panelOpen && DL.UI.panelOpen()')) && await isOpen());
  await tap('KeyM');
  ok('M = 큰 지도 안 열림', !(await b.eval('DL.BigMap.isOpen()')) && await isOpen());
  await tap('KeyE');
  ok('E = 덮개 안 열림', !(await b.eval('!!document.querySelector(".d-ov.on")')) && await isOpen());
  await tap('Escape');
  ok('Esc = 닫힘', !(await isOpen()));
  await tap('KeyG'); await tap('KeyG');
  ok('G 다시 = 닫힘(G 로 열고 G 로 닫음)', !(await isOpen()));
  await clickSel('[data-mpbtn]');
  ok('작은 지도 옆 단추 = 열림', await isOpen());
  await clickSel('[data-mgportal] [data-mpclose]');
  ok('× = 닫힘', !(await isOpen()));
  // Codex 12/5 G6: 열린 판 밖(뒤 메뉴 · 채팅)으로 Tab 이 새지 않고 · 채팅 칸에 있어도 Esc 로 닫힌다 — 큰 지도(M)도 같은 규칙
  const CHAT = '.chat-in input';
  for (const [name, key, sel, openQ] of [['미니게임 모음', 'KeyG', '[data-mgportal]', 'DL.MinigamePortal.isOpen()'], ['큰 지도', 'KeyM', '[data-bigmap]', 'DL.BigMap.isOpen()'], ['스킬 도감', 'KeyK', '[data-skillbook]', 'DL.SkillBook.isOpen()']]) {   // 도감(K)도 같은 원인
    await tap(key);
    const inside = [];
    for (let i = 0; i < 18; i++) { await tab(i >= 9); inside.push(await b.eval(`!!document.activeElement && !!document.activeElement.closest(${JSON.stringify(sel)})`)); }   // 단추 수(모음 7)보다 많이 — 앞 · 뒤 끝을 넘겨 본다
    ok(name + ': 열린 동안 Tab 아홉 번 · Shift+Tab 아홉 번 = 포커스가 판 안에만', inside.every(Boolean) && await b.eval(openQ), inside.map(Number).join(''));
    await b.eval(`document.querySelector(${JSON.stringify(CHAT)}).focus(); true`);
    await tab();
    ok(name + ': 채팅 칸에서 Tab = 판 안으로 돌아옴', await b.eval(`!!document.activeElement.closest(${JSON.stringify(sel)})`));
    await b.eval(`document.querySelector(${JSON.stringify(CHAT)}).focus(); true`);
    const inChat = await b.eval(`document.activeElement === document.querySelector(${JSON.stringify(CHAT)})`);
    await tap('Escape');
    ok(name + ': 채팅 칸에 포커스가 있어도 Esc = 닫힘', inChat && !(await b.eval(openQ)), JSON.stringify({ inChat }));
    await b.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur(); true');
  }
  await tap('KeyM');
  ok('큰 지도가 떠 있으면 G 는 안 먹는다', await b.eval('DL.BigMap.isOpen()') && (await tap('KeyG'), !(await isOpen())));
  await tap('KeyI');
  ok('큰 지도가 떠 있는 동안 I 도 패널을 안 연다(같은 규칙)', !(await b.eval('DL.UI.panelOpen && DL.UI.panelOpen()')));
  await tap('KeyM');

  // ③ 산성비 바로 가기
  await far(); await b.sleep(400);
  const arc = await D('H.places.arcade');
  await tap('KeyG');
  await clickSel('[data-mgportal] [data-mpgo=rain]');
  ok('산성비 바로 가기 = 모음이 닫히고 산성비 판', !(await isOpen()) && await b.waitFor('!!document.querySelector(".d-ov.rain [data-acidrain]")', 5000));
  const meR = await D('H.me()');
  ok('산성비 바로 가기 = 내가 오락기 옆', Math.hypot(meR.x - arc.x, meR.z - arc.z) < 3, JSON.stringify({ me: meR, arc }));
  await shot('rain');
  // ④ 덮개가 떠 있으면 안 열림
  await b.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()');
  await tap('KeyG');
  ok('덮개(산성비 판)가 떠 있으면 G 는 안 먹는다', !(await isOpen()));
  await clickSel('.d-ov.rain [data-leave]');
  ok('섬으로 돌아옴', await onIsland2());

  // 롤러코스터 바로 가기 = 3단계 코스터 판
  await far(); await b.sleep(400);
  const cs = await D('H.places.coaster');
  await tap('KeyG');
  await clickSel('[data-mgportal] [data-mpgo=coaster]');
  ok('롤러코스터 바로 가기 = 코스터 판(3단계)', !(await isOpen()) && await b.waitFor('DL.appDebug.step() === 3 && !!document.querySelector(".d-ov.coaster [data-game]")', 6000));
  const meC = await D('H.me()');
  ok('롤러코스터 바로 가기 = 내가 점검대 옆', Math.hypot(meC.x - cs.x, meC.z - cs.z) < 3, JSON.stringify({ me: meC, cs }));
  await shot('coaster');
  await clickSel('.d-ov.coaster [data-leave]');
  ok('섬으로 돌아옴', await onIsland2());

  // 관람차(준비 중) 바로 가기 = 그 점검대 E 와 같은 카드
  await far(); await b.sleep(400);
  await tap('KeyG');
  await clickSel('[data-mgportal] [data-mpgo=wheel]');
  ok('관람차 바로 가기 = 관람차 점검대 카드(E 와 같은 길)', await b.waitFor('!!document.querySelector(".d-ov.on [data-ride=wheel]")', 5000));
  const meW = await D('(function(){ var m = H.me(), p = H.places.rides.wheel; return Math.hypot(m.x - p.x, m.z - p.z); })()');
  ok('관람차 바로 가기 = 내가 점검대 옆', meW < 3, String(meW));
  await clickSel('[data-rideleave]');
  ok('섬으로 돌아옴', await onIsland2());

  // 단계가 바뀌면 · 화면이 바뀌면 닫힘
  await tap('KeyG');
  ok('열고', await isOpen());
  await D('(D.go(2), true)'); await b.sleep(300);
  ok('단계가 바뀌면(섬 다시 열기) 닫힌다', !(await isOpen()) && !(await b.eval('!!document.querySelector("[data-mgportal]")')));
  await onIsland2();
  await tap('KeyG');
  await b.eval('DL.Main.go("room"); true');
  await b.waitFor('DL.state.screen === "room"', 8000, 100);
  ok('화면이 바뀌면(마이룸) 닫힌다 · 마이룸에선 G 안 먹음', !(await isOpen()) && (await tap('KeyG'), !(await isOpen())));
  await b.eval('DL.Main.go("island"); true');
  await b.waitFor('DL.state.screen === "island" && DL.RaidFlow.ready() && !document.querySelector(".d-ov.on")', 15000, 100);

  // 토벌 중엔 안 열림
  await D('D.go(6)');
  await b.waitFor('!!DL.appDebug.raid()', 10000, 50);
  await b.sleep(300);
  await tap('KeyG');
  ok('토벌 중엔 G 가 안 먹는다', !!(await D('!!D.raid()')) && !(await isOpen()));
  await D('(D.go(2), true)');
  ok('토벌에서 섬으로', await onIsland2());
  await tap('KeyG');
  ok('섬에 돌아오면 다시 열린다', await isOpen());
  await tap('Escape');

  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} catch (e) { ok('시험이 끝까지 돈다', false, String(e && e.stack || e)); }
finally { b.close(); }
console.log(`\n미니게임 모음(G · 바로 가기) 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
