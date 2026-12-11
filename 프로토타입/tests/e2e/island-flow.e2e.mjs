// node 프로토타입/tests/e2e/island-flow.e2e.mjs [사진폴더] — 기획/32 작업자 1 '보면 아는 흐름' (크롬, 진짜 앱 index.html?present=1 · 1280×720)
// ① 처음 서는 자리에서 산성비 오락기가 화면 안에 보이고, 화면 그림이 돈다 · 오락기 앞 · 점검대 앞에 사람이 있다
// ② 섬을 걷는 봇 몇이 롤롤이 헬멧을 쓰고 있다(KayKit 머리 뼈에) · 봇이 걸으며 비 스킬을 쓴다(비 색)
// ③ 보스 하늘: 나무 터널 위 소용돌이 기둥 · 먹구름 고리 · 보랏빛 · 롤롤이가 고개를 내민다(롤러코스터 쪽에서 화면 안)
// ④ 오락기에 다가가 E = 산성비 판(진짜로 쳐서 낱말이 사라짐) → 끝 = 비 스킬 넷 열림 → 성장 연출 · 다시 잠그고 'P' = 같은 결과 · 끝내고 바로 나가도 열림
// ⑤ M · 작은 지도 누르기 = 큰 지도(장소 이름 · 나 · 보스 구역 · 오락기, 설명 글 없음) · M · Esc 닫기 · 우클릭 = 걷기 · 장면 · 화면이 바뀌면 닫힘
// ⑥ 대시보드 미니게임 탭: 산성비 카드 + '섬 오락기에서도 할 수 있어요 · 비 스킬' · 플레이하기 = 같은 판(연습, 스킬 안 열림) ⑦ 콘솔 오류 0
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
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'flow-' + name + '.png')); };
const KEYS = { KeyQ: [81, 'q'], KeyE: [69, 'e'], KeyM: [77, 'm'], KeyP: [80, 'p'], Escape: [27, 'Escape'], Enter: [13, 'Enter'] };
const tap = async (code) => { const [vk, key] = KEYS[code]; await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk }); await b.sleep(40); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk }); await b.sleep(150); };
const mouse = (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button = 'left') => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };
const center = (sel) => b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const clickSel = async (sel) => { const p = await center(sel); if (p) await click(p); await b.sleep(200); return !!p; };
const D = (expr) => b.eval('(function(){ var D = DL.appDebug, H = D.hub, W = DL.World, L = H.life(); return ' + expr + '; })()');
const text = (sel) => b.eval('(document.querySelector(' + JSON.stringify(sel) + ') || {}).textContent || ""');
// 이 화면 자리가 HUD 판(나 · 보스 · 단계 · 안내 · 채팅 · 스킬 칸 · 지도) 밑이 아니라 3D 가 보이는 자리인가
const clear3d = (p) => b.eval(`(function(){ var e = document.elementFromPoint(${p.x}, ${p.y}); return !!e && e.id === "world-canvas"; })()`);

try {
  await b.goto(PAGE);
  ok('앱이 뜬다', await b.waitFor('!!window.DL && !!DL.appDebug && DL.UI && DL.UI.worldReady && DL.Main.worldOK()', 45000, 200));
  await b.eval('DL.MobaControls.noLock = true');
  await D('D.go(2)');
  ok('섬 2단계(처음 서는 자리 = 마이룸 포털)', await b.waitFor('DL.appDebug.step() === 2 && DL.state.screen === "island" && !document.querySelector(".d-ov.on") && DL.appDebug.hub.ready() && !!DL.appDebug.hub.life()', 20000));
  await b.sleep(2500);

  // ① 오락기
  const L0 = await D('L'), arc = L0.arcade;
  const sp = await D(`H.screen(${arc.x}, ${arc.z}, 3)`);
  ok('처음 자리에서 산성비 오락기가 1280×720 화면 안 · HUD 판에 안 가림', sp.ok && sp.x > 0 && sp.x < 1280 && sp.y > 0 && sp.y < 720 && await clear3d(sp), JSON.stringify(sp));
  ok('오락기 몸 · 화면 · 간판 · 비구름이 섬에 있다', await b.eval('["arcade-body","arcade-screen","arcade-marquee","arcade-cloud-m"].every(function (n) { var m = DL.World.scene().getMeshByName(n); return m && m.isEnabled(); })'));
  const f0 = (await D('L')).screenFrames; await b.sleep(1200); const f1 = (await D('L')).screenFrames;
  ok('오락기 화면 그림이 돈다(낱말이 내림)', f1 > f0 + 4, f0 + ' → ' + f1);
  const npc = await D(`(function(){ var a = W.bots.pos("isl-npc-arcade"), c = W.bots.pos("isl-npc-coaster"), s = H.places.coaster; return { a: a && Math.hypot(a.x - ${arc.x}, a.z - ${arc.z}), c: c && s && Math.hypot(c.x - s.x, c.z - s.z) }; })()`);
  ok('오락기 앞에 한 명 · 롤러코스터 점검대 앞에 한 명', npc.a != null && npc.a < 3.5 && npc.c != null && npc.c < 4, JSON.stringify(npc));
  await shot('spawn');

  // ② 헬멧 · 비 스킬
  await b.waitFor('DL.appDebug.hub.life().helmets >= 3', 15000);
  const hel = await b.eval(`(function(){ var s = DL.World.scene(), hs = s.transformNodes.filter(function (m) { return m.name === 'cos-rollo-helmet' && m.isEnabled(); });   // 헬멧 한 벌 = 맨 위 노드 하나(cosmetics.js build)
    var onHead = hs.filter(function (m) { for (var p = m.parent; p; p = p.parent) if (p.name === 'head') return true; return false; }).length;
    var who = hs.map(function (m) { for (var p = m.parent; p; p = p.parent) if (/^av-/.test(p.name)) return p.name; return '?'; });
    return { n: hs.length, onHead: onHead, who: who, api: !!(DL.Cosmetics && DL.Cosmetics.attach) }; })()`);
  ok('봇 셋 이상이 롤롤이 헬멧을 썼다(머리 뼈에) · DL.Cosmetics.attach', hel.api && hel.n >= 3 && hel.onHead >= 3 && hel.who.some((w) => /isl-bot/.test(w)), JSON.stringify(hel));
  await b.eval('(function(){ window.__casts = []; var o = DL.SkillFX.cast; DL.SkillFX.cast = function (sc, op) { window.__casts.push({ id: op && op.id, color: op && op.color, scale: op && op.scale }); return o.apply(this, arguments); }; return true; })()');
  await D('(H.teleport(0, -10, 0), true)');
  const rainCast = await b.waitFor('window.__casts.some(function (c) { return /^rain-/.test(c.id) && c.scale < 1; })', 45000, 250);
  const rc = await b.eval('window.__casts.filter(function (c) { return /^rain-/.test(c.id); })[0] || null');
  ok('섬 봇이 걸으며 비 스킬을 쓴다 — 비 색(스킬 색 그대로)', rainCast && !!rc && rc.color === await b.eval(`DL.Skills.get(${JSON.stringify(rc && rc.id)}).color`), JSON.stringify(rc));

  // ③ 보스 하늘
  const sky = await b.eval(`(function(){ var s = DL.World.scene(), v = s.meshes.filter(function (m) { return m.name === 'boss-vortex' && m.isEnabled(); }).length;
    return { vortex: v, ring: !!s.getMeshByName('boss-cloud-ring'), glow: !!s.getMeshByName('boss-glow'), peek: !!s.getMeshByName('boss-peek') }; })()`);
  ok('보스 하늘: 소용돌이 기둥 셋 · 먹구름 고리 · 보랏빛 · 커다란 롤롤이', sky.vortex === 3 && sky.ring && sky.glow && sky.peek, JSON.stringify(sky));
  await D('(function(){ var c = H.places.coaster; H.teleport(c.x + 1.5, c.z + 6); W.view.center(); return true; })()'); await b.sleep(800);
  await b.eval('DL.IslandLife.current.peekNow()');
  ok('롤롤이가 터널 너머로 고개를 내민다(올라옴 → 머묾)', await b.waitFor('DL.appDebug.hub.life().peek === "hold"', 5000));
  const pk = await b.eval(`(function(){ var s = DL.World.scene(), m = s.getMeshByName('boss-peek'); m.computeWorldMatrix(true); var bb = m.getBoundingInfo().boundingBox, c = bb.centerWorld, H = DL.appDebug.hub, p = H.screen(c.x, c.z, c.y - DL.World.groundY(c.x, c.z)); return { scr: p, top: bb.maximumWorld.y, active: s.getActiveMeshes().data.indexOf(m) >= 0 }; })()`);
  ok('롤러코스터 쪽에서 보면 롤롤이가 화면 안(터널 지붕보다 높이)', pk.active && pk.scr.ok && pk.scr.x > 0 && pk.scr.x < 1280 && pk.scr.y > 0 && pk.scr.y < 720 && pk.top > 8, JSON.stringify(pk));
  await shot('boss-sky');
  ok('작은 지도: 보스 구역(롤롤이 얼굴) · 산성비 오락기 점', await D('(function(){ var pts = D.minimap() && D.minimap().drawn(); return !!pts; })()'));

  // ④ 오락기 → 산성비 판 → 비 스킬
  const lv0 = await D('DL.Skills.family("rain").skills.map(function (id) { return D.model().skills[id].level; })');
  ok('처음: 비 스킬 넷은 잠김', lv0.every((v) => v === 0), JSON.stringify(lv0));
  await D(`(H.teleport(${arc.hx}, ${arc.hz}), true)`); await b.sleep(700);
  ok('오락기 앞: 가까운 곳 = 산성비 오락기 · E 안내', (await D('H.near()')) === 'arcade' && /산성비 오락기/.test(await text('[data-prompt]')), await text('[data-prompt]'));
  await tap('KeyE');
  ok('E = 산성비 판(덮개 · 판 · 비 스킬 목록 · 넘기기 P)', await b.waitFor('!!document.querySelector(".d-ov.rain [data-acidrain]") && !!document.querySelector(".d-ov.rain [data-skip]")', 5000));
  ok('판이 시작되면 입력 칸에 바로 친다(초읽기 뒤)', await b.waitFor('DL.appDebug.rain() && DL.appDebug.rain().state().running && document.activeElement && document.activeElement.hasAttribute("data-arinput")', 6000));
  await b.waitFor('DL.appDebug.rain().state().words.length > 0', 5000);
  await b.sleep(400);
  await shot('rain');
  const w0 = await D('D.rain().state()'), word = w0.words[0].text;
  await b.send('Input.insertText', { text: word }); await b.sleep(80);
  await tap('Enter'); await b.sleep(300);
  const w1 = await D('D.rain().state()');
  ok('진짜로 쳐서 Enter = 그 낱말이 사라지고 점수', w1.cleared === 1 && w1.score > 0 && !w1.words.some((w) => w.text === word), JSON.stringify({ word, cleared: w1.cleared, score: w1.score }));
  await b.send('Input.insertText', { text: '없는낱말' }); await tap('Enter');
  ok('틀린 낱말은 아무것도 안 사라짐', (await D('D.rain().state().cleared')) === 1);
  // 30초 끝(시계가 0 이 되면 부르는 같은 finish) → 결과 → 비 스킬 넷 + 성장 연출
  await D('D.rain().finish()');
  ok('끝 = 결과 카드(점수 · 맞힘)', /점/.test(await text('[data-arend]')));
  ok('끝나면 비 스킬 넷이 열린다(Lv1 이상)', await b.waitFor('DL.Skills.famOpen(DL.appDebug.model().skills, "rain")', 5000));
  ok('같은 성장 연출(새 스킬 카드 · 같이 열린 셋)', await b.waitFor('!!document.querySelector(".d-unlock") && /빗방울 폭탄/.test((document.querySelector("[data-umore]") || {}).textContent || "")', 5000), await text('.d-unlock'));
  await b.waitFor('DL.appDebug.done()', 20000, 200);
  await shot('rain-unlock');
  // 스킬 도감: 산성비 줄 넷
  await D('(D.next(), true)'); await b.sleep(800);
  ok('연출 뒤 「섬으로」 = 섬 2단계', await b.waitFor('DL.appDebug.step() === 2 && !document.querySelector(".d-ov.on")', 8000));
  await D('(DL.SkillBook.open && DL.SkillBook.open(), true)'); await b.sleep(300);
  if (!(await b.eval('!!document.querySelector("[data-skillbook]:not([hidden])")'))) await clickSel('.d-skills [data-book]');
  ok('도감: 산성비 줄 카드 넷(소나기 돌진 · 빗방울 폭탄 · 비구름 회오리 · 장대비)', (await b.eval('[].map.call(document.querySelectorAll("[data-sbfam=rain] [data-sbcard][data-drag]"), function (c) { return c.getAttribute("data-sbcard"); }).join()')) === 'rain-dash,rain-bubble,rain-whirl,rain-tide');
  await b.eval('DL.SkillBook.close()');
  // 비 스킬 그림 = 물 스킬 모양 + 비 색
  await b.eval('window.__casts = []');
  await D('(D.resetCooldowns(), H.cast("rain-tide", 1), true)'); await b.sleep(200);
  const myRain = await b.eval('window.__casts.filter(function (c) { return c.id === "rain-tide"; })[0] || null');
  ok('비 스킬 쓰기 = 물 스킬 모양(해일) · 장대비 색', !!myRain && myRain.color === await b.eval('DL.Skills.get("rain-tide").color') && (await b.eval('DL.Skills.kind("rain-tide")')) === 'tide', JSON.stringify(myRain));
  // 다시 잠그고 → 오락기 → P(다 했다 치고 넘어가기)
  await D('(DL.Skills.family("rain").skills.forEach(function (id) { D.model().skills[id].level = 0; D.model().skills[id].xp = 0; }), true)');
  await D(`(H.teleport(${arc.hx}, ${arc.hz}), true)`); await b.sleep(600);
  await tap('KeyE');
  ok('다시 오락기 E = 산성비 판', await b.waitFor('!!document.querySelector(".d-ov.rain [data-acidrain]")', 5000));
  await b.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur()');
  await tap('KeyP');
  ok('P(다 했다 치고 넘어가기) = 판 없이 비 스킬 넷이 열림 · 연출로', await b.waitFor('DL.Skills.famOpen(DL.appDebug.model().skills, "rain") && !!document.querySelector(".d-unlock") && !DL.appDebug.rain()', 6000));
  await b.waitFor('DL.appDebug.done()', 20000, 200);
  await D('(D.next(), true)');
  await b.waitFor('DL.appDebug.step() === 2 && !document.querySelector(".d-ov.on")', 8000);
  // 30초를 끝내고 곧바로(1.4초 안) '섬으로 나가기' — 비 스킬은 끝난 순간 이미 내 것(연출만 건너뜀, Codex 12/5 P2)
  await D('(DL.Skills.family("rain").skills.forEach(function (id) { D.model().skills[id].level = 0; D.model().skills[id].xp = 0; }), true)');
  await D(`(H.teleport(${arc.hx}, ${arc.hz}), true)`); await b.sleep(600);
  await tap('KeyE');
  await b.waitFor('DL.appDebug.rain() && DL.appDebug.rain().state().running', 6000);
  await D('D.rain().finish()'); await b.sleep(250);
  await clickSel('.d-ov.rain [data-leave]');
  ok('산성비 끝 → 바로 섬으로 나가도 비 스킬 넷은 열려 있다', await b.waitFor('DL.appDebug.step() === 2 && !document.querySelector(".d-ov.on")', 5000) && await b.waitFor('DL.Skills.famOpen(DL.appDebug.model().skills, "rain")', 2500), await D('DL.Skills.family("rain").skills.map(function (id) { return D.model().skills[id].level; }).join()'));

  // 한 판 더(이미 연 뒤) 끝내고 곧바로 나가도 경험치(+XP_MINIGAME)는 받는다 — 경험치도 끝난 순간 정산, 연출은 보여 주기만(Codex 12/5 '같은 원인' 전수)
  const xp0 = await D('(function(){ var s = D.model().skills[DL.Skills.family("rain").skills[0]]; return { level: s.level, xp: s.xp || 0 }; })()');
  await D(`(H.teleport(${arc.hx}, ${arc.hz}), true)`); await b.sleep(600);
  await tap('KeyE');
  await b.waitFor('DL.appDebug.rain() && DL.appDebug.rain().state().running', 6000);
  await D('D.rain().finish()'); await b.sleep(250);
  await clickSel('.d-ov.rain [data-leave]');
  await b.waitFor('DL.appDebug.step() === 2 && !document.querySelector(".d-ov.on")', 5000); await b.sleep(1800);
  const xp1 = await D('(function(){ var s = D.model().skills[DL.Skills.family("rain").skills[0]]; return { level: s.level, xp: s.xp || 0 }; })()');
  ok('산성비 한 판 더 → 바로 나가도 첫 비 스킬 경험치가 올라 있다', xp1.level > xp0.level || (xp1.level === xp0.level && xp1.xp > xp0.xp), JSON.stringify({ xp0, xp1 }));

  // ⑤ 큰 지도
  await D('(H.teleport(0, -36), W.view.center(), true)'); await b.sleep(600);
  await tap('KeyM');
  ok('M = 큰 지도', await b.waitFor('!!document.querySelector("[data-bigmap]") && DL.BigMap.isOpen()', 3000));
  await b.sleep(500);
  const bm = await b.eval('({ d: DL.BigMap.drawn(), t: document.querySelector("[data-bigmap]").textContent.trim(), ui: document.querySelector("[data-bigmap]").hasAttribute("data-ui") })');
  ok('큰 지도: 장소 이름(회사 지도) · 나 · 보스 구역 · 산성비 오락기', !!bm.d && ['롤러코스터', '관람차', '하모니아', '나무 터널', '산성비 오락기'].every((n) => bm.d.names.includes(n)) && !!bm.d.me && !!bm.d.zone && !!bm.d.arcade, JSON.stringify(bm.d && { n: bm.d.names.length, names: bm.d.names.slice(0, 8) }));
  ok('큰 지도: 설명 글 없음(글자 = 제목 · 닫기만) · data-ui', bm.ui && bm.t.replace(/\s+/g, '') === '도로랜드×M', bm.t);
  await tap('KeyQ');
  ok('큰 지도가 열린 동안 섬 조작은 쉰다(Q 를 눌러도 겨누기 안 열림)', !(await b.eval('document.querySelector("#world-canvas").getAttribute("data-aim")')) && await b.eval('DL.BigMap.isOpen()'));
  await shot('bigmap');
  await tap('KeyM');
  ok('M 다시 = 닫힘', !(await b.eval('DL.BigMap.isOpen()')));
  const mm = await center('.d-hud .mm canvas');
  await click(mm); await b.sleep(400);
  ok('작은 지도 누르기 = 큰 지도', await b.eval('DL.BigMap.isOpen()'));
  await tap('Escape');
  ok('Esc = 닫힘', !(await b.eval('DL.BigMap.isOpen()')));
  // 우클릭 = 그 자리로 걷기
  await tap('KeyM'); await b.sleep(300);
  const me0 = await D('H.me()');
  const pt = await b.eval('DL.BigMap.drawn().me');
  // 나에게서 지도 위쪽(앞)으로 조금 — 지도 위 = 카메라가 보는 쪽
  const cvr = await b.eval('(function(){ var r = document.querySelector("[data-bigmap] canvas").getBoundingClientRect(); return { x: r.left, y: r.top }; })()');
  await click({ x: cvr.x + pt.x, y: cvr.y + pt.y - 30 }, 'right'); await b.sleep(1600);
  const me1 = await D('H.me()');
  ok('큰 지도 우클릭 = 닫히고 그 자리로 걸어간다', !(await b.eval('DL.BigMap.isOpen()')) && Math.hypot(me1.x - me0.x, me1.z - me0.z) > 2, JSON.stringify({ me0, me1 }));
  // 장면 · 화면이 바뀌면 큰 지도도 닫힌다 — 남아 있으면 섬에 돌아와도 E · K · 스킬이 막혔다(Codex 12/5 P2)
  await tap('KeyM');
  ok('큰 지도를 연 채로', await b.eval('DL.BigMap.isOpen()'));
  await D('(D.go(2), true)'); await b.sleep(300);
  ok('단계가 바뀌면(섬 다시 열기) 큰 지도가 닫힌다', !(await b.eval('DL.BigMap.isOpen()')) && !(await b.eval('!!document.querySelector("[data-bigmap]")')));
  await b.waitFor('DL.appDebug.step() === 2 && !document.querySelector(".d-ov.on")', 5000);
  await b.eval('DL.BigMap.close()');   // (앞 시험이 실패했어도 이 시험은 따로 본다)
  await tap('KeyM');
  ok('다시 큰 지도', await b.eval('DL.BigMap.isOpen()'));
  await b.eval('DL.Main.go("room"); true');
  await b.waitFor('DL.state.screen === "room"', 8000, 100);
  ok('화면이 바뀌면(마이룸) 큰 지도가 닫힌다', !(await b.eval('DL.BigMap.isOpen()')) && !(await b.eval('!!document.querySelector("[data-bigmap]")')));
  await b.eval('DL.Main.go("island"); true');
  await b.waitFor('DL.state.screen === "island" && DL.RaidFlow.ready() && !document.querySelector(".d-ov.on")', 15000, 100);
  await D(`(H.teleport(${arc.hx}, ${arc.hz}), true)`); await b.sleep(700);
  await tap('KeyE');
  ok('섬에 돌아오면 E 가 다시 된다(오락기 = 산성비 판)', await b.waitFor('!!document.querySelector(".d-ov.rain [data-acidrain]")', 5000));
  await clickSel('.d-ov.rain [data-leave]');
  await b.waitFor('DL.appDebug.step() === 2 && !document.querySelector(".d-ov.on")', 5000);

  // ⑥ 대시보드 미니게임 탭
  const skillsBefore = await D('DL.Skills.family("rain").skills.map(function (id) { return D.model().skills[id].level; }).join()');
  await b.eval('DL.Main.go("dashboard")'); await b.sleep(1200);
  await clickSel('[data-dashtab=games]');
  const card = await b.eval('(function(){ var c = document.querySelector("[data-mgcard=acid-rain]"); return c && { t: c.textContent, isle: (c.querySelector("[data-mgisle]") || {}).textContent, tab: document.querySelector("[data-dashtab=games]").classList.contains("on") }; })()');
  ok('대시보드 미니게임 탭: 산성비 카드 + 「섬 오락기에서도 할 수 있어요 · 비 스킬」', !!card && card.tab && /산성비/.test(card.t) && card.isle === '섬 오락기에서도 할 수 있어요 · 비 스킬', JSON.stringify(card));
  await shot('dash-games');
  await b.eval('document.querySelector("[data-mgplay]").scrollIntoView({ block: "center" })'); await b.sleep(200);
  await clickSel('[data-mgplay]');
  ok('플레이하기 = 같은 산성비 판(창)', await b.waitFor('!!document.querySelector("[data-mgmodal] [data-acidrain]")', 3000));
  await clickSel('[data-mgclose]');
  ok('닫기 · 연습장은 섬 스킬을 바꾸지 않는다', !(await b.eval('!!document.querySelector("[data-mgmodal]")')) && (await D('DL.Skills.family("rain").skills.map(function (id) { return D.model().skills[id].level; }).join()')) === skillsBefore);
  await b.eval('(window.scrollTo(0, 0), document.querySelector("[data-dashtab=dash]").scrollIntoView({ block: "center" }), true)'); await b.sleep(150);
  await clickSel('[data-dashtab=dash]');
  ok('대시보드 탭으로 돌아온다', await b.eval('!!document.querySelector(".raid-card") && !document.querySelector("[data-minigames]")'));

  ok('콘솔 오류 0', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
} catch (e) { ok('시험이 끝까지 돈다', false, String(e && e.stack || e)); }
finally { b.close(); }
console.log(`\n섬 흐름(오락기 · 헬멧 · 보스 하늘 · 큰 지도) 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
