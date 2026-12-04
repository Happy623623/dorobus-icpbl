// node 프로토타입/tests/e2e/loot.e2e.mjs [사진폴더] — 얻은 게 내 몸에 남음(기획/32 작업자 2 · 영균 12/5) (크롬, 진짜 앱 index.html?present=1)
// ① 스킬 얻는 순간: 롤러코스터 · 관람차 '끝까지 했다 치고' → 섬으로 → 내 캐릭터 빛기둥 · 아이콘 넷이 가운데에서 스킬 칸으로 날아와 꽂힘(같은 모양 칸에 바로 끼워짐) → 바로 써 봄
// ② 보스 상자: 토벌에서 이기면 경기장 가운데에 상자가 떨어지고(기다림) → 클릭하면 열림 → 롤롤이 헬멧이 내 머리(KayKit 머리 뼈)로 → 결과 화면
// ③ 섬 · 마이룸에서도 쓰고 있음(같은 모양) · 인벤토리(I)에서 벗기 · 다시 쓰기 = 상태 player.wear 한 곳 · 우편함엔 받은 편지
// ④ 두 번째 이김: 상자는 오지만 치장은 다시 안 줌 · 상자 중에 떠나도 결과 · 치장 · 씌우기는 남음(정산은 한 번) ⑤ 운영자 보상표에 치장 고르기 ⑥ 콘솔 오류 0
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

const b = await launch({ port: 9381 });
const shot = async (name) => { if (SHOTS) await b.shot(join(SHOTS, 'loot-' + name + '.png')); };
const KEYS = { KeyQ: [81, 'q'], KeyI: [73, 'i'], KeyE: [69, 'e'], Escape: [27, 'Escape'] };
const tap = async (code) => { const [vk, key] = KEYS[code]; await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk }); await b.sleep(40); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk }); await b.sleep(150); };
const mouse = (type, x, y, button = 'none') => b.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mousePressed' ? (button === 'right' ? 2 : 1) : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
const click = async (p, button = 'left') => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, button); await b.sleep(50); await mouse('mouseReleased', p.x, p.y, button); };
const center = (sel) => b.eval(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; var r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const clickSel = async (sel) => { const p = await center(sel); if (p) await click(p); await b.sleep(150); return !!p; };
const D = (expr) => b.eval('(function(){ var D = DL.appDebug, H = D.hub, W = DL.World; return ' + expr + '; })()');
const RD = (e) => D('(function(){ var G = D.raid(); return ' + e + '; })()');
const scr = (x, z, h = 0) => D(`H.screen(${x}, ${z}, ${h})`);
// 아바타에 붙은 치장: 무엇 · KayKit 머리 뼈에 붙었나 · 원래 모자는 숨었나
const wornAt = (sceneExpr, rootName) => b.eval(`(function(){ var sc = ${sceneExpr}; if (!sc) return null; var r = sc.getTransformNodeByName(${JSON.stringify(rootName)}); if (!r) return null; var h = r.__dlCos; if (!h || h.dead) return { id: null };
  var hats = r.getDescendants(false, function (x) { return /_(Hat|Helmet)$/.test(x.name); }); return { id: h.id, bone: !!(h.node && h.node.parent && h.node.parent.name === 'head'), parts: h.node ? h.node.getChildMeshes().length : 0, hatHidden: hats.every(function (x) { return !x.isEnabled(); }) }; })()`);

try {
  await b.goto(PAGE);
  ok('앱이 뜬다', await b.waitFor('!!window.DL && !!DL.appDebug && DL.UI && DL.UI.worldReady && DL.Main.worldOK() && !!DL.Loot && !!DL.Cosmetics', 45000, 200));
  await b.eval('DL.MobaControls.noLock = true');
  await D('D.go(2)');
  ok('섬 2단계', await b.waitFor('DL.appDebug.step() === 2 && DL.state.screen === "island" && !document.querySelector(".d-ov.on") && DL.appDebug.hub.ready()', 20000));
  await b.waitFor('DL.World.art().models >= 1', 15000, 200);
  await b.sleep(800);

  // ① 스킬 얻는 순간 (롤러코스터): 다 했다 치고 → 섬으로 → 키운 물 넷이 제 칸으로(단축키는 그대로)
  await D('D.go(3)');
  await b.waitFor('!!document.querySelector(".d-ov.on.coaster")', 8000);
  await b.eval('DL.appDebug.next(); true');
  await b.waitFor('DL.appDebug.done() && !!document.querySelector("[data-ugo]") && !document.querySelector("[data-ugo]").hidden', 25000, 200);
  await b.eval('document.querySelector("[data-ugo]").click(); true');
  const cg = await b.waitFor('!!DL.appDebug.skillGot() && DL.appDebug.skillGot().ids.indexOf("dash") >= 0 && document.querySelectorAll(".lt-fly").length >= 1', 4000, 40);
  ok('롤러코스터 뒤 섬으로 → 스킬 얻는 순간(물 넷) · 단축키 그대로', cg && (await D('D.loadout().KeyQ')) === 'dash', JSON.stringify(await D('D.skillGot()')));
  await b.waitFor('document.querySelectorAll(".lt-fly").length === 0', 6000, 80);
  await b.sleep(2200);

  // ① 스킬 얻는 순간: 관람차 점검대 '끝까지 했다 치고'
  await D('D.ride("wheel")');
  await b.waitFor('!!document.querySelector("[data-ridego]")', 4000);
  await b.sleep(300);
  await b.eval('document.querySelector("[data-ridego]").click(); true');
  await b.waitFor('DL.appDebug.done() && !!document.querySelector("[data-ugo]") && !document.querySelector("[data-ugo]").hidden', 20000, 200);
  const before = await D('D.loadout()');
  await clickSel('[data-ugo]');
  const fired = await b.waitFor('!!DL.appDebug.skillGot() && !!DL.World.scene().getMeshByName("lt-pillar") && document.querySelectorAll(".lt-fly").length >= 1', 4000, 40);
  ok('섬으로 → 빛기둥(내 자리) · 아이콘이 화면에 뜸 · 덮개 없음', fired && !(await b.eval('!!document.querySelector(".d-ov.on")')), JSON.stringify(await D('D.skillGot()')));
  await b.sleep(520);
  await shot('skill-get');
  const pil = await b.eval('(function(){ var sc = DL.World.scene(), p = sc.getMeshByName("lt-pillar"), me = sc.getTransformNodeByName("av-me"); if (!p || !me) return null; me.computeWorldMatrix(true); var a = me.getAbsolutePosition(); return Math.hypot(p.position.x - a.x, p.position.z - a.z); })()');
  ok('빛기둥은 내 캐릭터 자리', pil != null && pil < 0.6, String(pil));
  await b.sleep(400);
  await shot('skill-fly');
  const landed = await b.waitFor('document.querySelectorAll(".lt-fly").length === 0', 6000, 80);
  const after = await D('D.loadout()');
  ok('아이콘 넷이 꽂히면 같은 모양 칸에 관람차 넷이 끼워짐 (Q W E R)', landed && before.KeyQ === 'dash' && after.KeyQ === 'wheel-dash' && after.KeyW === 'wheel-bubble' && after.KeyE === 'wheel-whirl' && after.KeyR === 'wheel-tide' && (await b.eval('document.querySelector(".d-skills [data-key=KeyQ]").getAttribute("data-slot")')) === 'wheel-dash', JSON.stringify(after));
  ok('빛기둥은 끝나면 치워진다', await b.waitFor('!DL.World.scene().getMeshByName("lt-pillar")', 4000));
  // 바로 써 보기: Q 겨누기 → 클릭
  await b.eval('(function(){ window.__casts = []; var o = DL.SkillFX.cast; DL.SkillFX.cast = function (sc, op) { window.__casts.push(op && op.id); return o.apply(this, arguments); }; return true; })()');
  await D('D.resetCooldowns()');
  const me = await D('H.me()'), tq = await scr(me.x + 3, me.z + 3);
  await mouse('mouseMoved', tq.x, tq.y); await b.sleep(60); await tap('KeyQ'); await click(tq, 'left'); await b.sleep(500);
  ok('바로 써 볼 수 있다: Q = 햇살 돌진', (await b.eval('window.__casts')).indexOf('wheel-dash') >= 0, JSON.stringify(await b.eval('window.__casts')));

  // ② 보스 상자
  await D('D.go(6)');
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro()', 12000, 50);
  await RD('G.skipIntro()');
  await b.waitFor('DL.appDebug.raid().state().phase === "fight"', 5000, 50);
  await b.waitFor('DL.appDebug.raid().stats().models.chars >= 1', 10000, 100);
  ok('토벌 시작: 아직 헬멧 없음', (await wornAt('DL.appDebug.raid().scene()', 'ch0')).id === null);
  await RD('G.skip()');
  ok('이기면 경기장 가운데에 상자가 떨어진다(결과 화면 전)', await b.waitFor('!!DL.appDebug.loot() && DL.appDebug.loot().state() === "drop"', 8000, 40) && (await D('D.step()')) === 6);
  const chestPos = await RD('(function(){ var n = G.scene().getTransformNodeByName("lt-chest"); return n ? { x: n.position.x, z: n.position.z } : null; })()');
  ok('상자 = 경기장 가운데(0, 0)', !!chestPos && Math.hypot(chestPos.x, chestPos.z) < 0.01, JSON.stringify(chestPos));
  ok('쿵 → 기다림(누르기 전엔 결과로 안 감)', await b.waitFor('DL.appDebug.loot() && DL.appDebug.loot().state() === "wait"', 4000, 40) && (await D('D.step()')) === 6);
  ok('이긴 순간 정산: 헬멧은 이미 내 것 · 씌움(상태) — 그래도 토벌 아바타엔 상자에서 날아올 때까지 안 보임', (await b.eval('DL.Cosmetics.owns(DL.state.player, "rollo-helmet") && DL.state.player.wear.head === "rollo-helmet"')) && (await wornAt('DL.appDebug.raid().scene()', 'ch0')).id === null);
  await b.sleep(500);
  await shot('chest-drop');
  const cp = await RD('DL.Loot.toClient(G.scene(), new BABYLON.Vector3(0, 0.6, 0))');
  await click(cp, 'left');
  ok('상자를 클릭 → 열림', await b.waitFor('DL.appDebug.loot() && DL.appDebug.loot().state() === "open"', 1500, 30), JSON.stringify(cp));
  await b.sleep(900);
  await shot('chest-open');
  ok('열면 첫 토벌 성공 치장이 인벤토리 · 우편함(받은 편지)에', await b.waitFor('DL.Cosmetics.owns(DL.state.player, "rollo-helmet") && DL.state.player.mail.some(function (m) { return m.id === "m-first-rollo-helmet" && m.claimed; })', 3000));
  ok('헬멧이 날아가 내 머리에 씌워짐 (토벌 아바타 · 상태 wear.head)', await b.waitFor('(function(){ var G = DL.appDebug.raid(), sc = G && G.scene(), r = sc && sc.getTransformNodeByName("ch0"); return !!(r && r.__dlCos && !r.__dlCos.dead && r.__dlCos.id === "rollo-helmet"); })() && DL.state.player.wear.head === "rollo-helmet"', 5000, 50));
  const rw = await wornAt('DL.appDebug.raid() && DL.appDebug.raid().scene()', 'ch0');
  ok('토벌 아바타: 롤롤이 헬멧이 KayKit 머리 뼈에 · 원래 모자는 숨김', !!rw && rw.id === 'rollo-helmet' && rw.bone && rw.parts > 10 && rw.hatHidden, JSON.stringify(rw));
  await b.sleep(250);
  await shot('chest-worn');
  ok('그다음 원래 결과 화면', await b.waitFor('DL.appDebug.step() === 7 && !!document.querySelector(".d-result")', 6000, 100) && !(await D('D.loot()')));
  await b.waitFor('DL.appDebug.done()', 15000, 200);

  // ③ 섬 · 마이룸에서도 · 인벤토리에서 벗기
  await D('D.go(4)');
  await b.waitFor('DL.appDebug.step() === 4 && !document.querySelector(".d-ov.on")', 6000);
  const iw = await (async () => { await b.waitFor('(function(){ var r = DL.World.scene().getTransformNodeByName("av-me"); return r && r.__dlCos && r.__dlCos.node && r.__dlCos.node.parent && r.__dlCos.node.parent.name === "head"; })()', 4000, 100); return wornAt('DL.World.scene()', 'av-me'); })();
  ok('섬으로 돌아와도 쓰고 있음(같은 모양 · 머리 뼈)', !!iw && iw.id === 'rollo-helmet' && iw.bone && iw.hatHidden, JSON.stringify(iw));
  await D('H.cinematic(true)'); await b.sleep(1300);
  await shot('helmet-island');
  await D('H.cinematic(false)');
  await b.eval('DL.Main.go("room"); true');
  await b.waitFor('DL.state.screen === "room" && DL.World.active() === "room"', 8000, 100);
  await b.waitFor('!!DL.World.roomScene() && DL.World.art().room', 10000, 100);
  await b.waitFor('(function(){ var r = DL.World.roomScene().getTransformNodeByName("av-me"); return r && r.__dlCos && r.__dlCos.node && r.__dlCos.node.parent && r.__dlCos.node.parent.name === "head"; })()', 4000, 100);
  const mw = await wornAt('DL.World.roomScene()', 'av-me');
  ok('마이룸에서도 쓰고 있음', !!mw && mw.id === 'rollo-helmet' && mw.bone, JSON.stringify(mw));
  await b.eval('DL.World.player.face(Math.PI); true'); await b.sleep(700);   // 사진용: 카메라 쪽을 보게(헬멧 얼굴)
  await shot('helmet-room');
  await tap('KeyI');
  ok('인벤토리(I): 롤롤이 헬멧 칸 · "벗기"', await b.waitFor('!!document.querySelector("[data-cos=rollo-helmet] [data-wear]") && document.querySelector("[data-cos=rollo-helmet] [data-wear]").textContent === "벗기"', 3000), await b.eval('(document.querySelector(".inv-grid") || {}).textContent || ""'));
  await shot('inventory');
  await clickSel('[data-cos=rollo-helmet] [data-wear]');
  ok('벗기 → 상태 wear.head = null · 마이룸 머리에서 사라짐 · 단추 "쓰기"', await b.waitFor('DL.state.player.wear.head === null && document.querySelector("[data-cos=rollo-helmet] [data-wear]").textContent === "쓰기"', 2000) && (await wornAt('DL.World.roomScene()', 'av-me')).id === null);
  const isl0 = await wornAt('DL.World.scene()', 'av-me');
  ok('섬 아바타도 같이 벗음(상태 한 곳) · 원래 모자 되돌림', !!isl0 && isl0.id === null && (await b.eval('DL.World.scene().getTransformNodeByName("av-me").getDescendants(false, function (x) { return x.name === "Mage_Hat"; }).every(function (x) { return x.isEnabled(); })')), JSON.stringify(isl0));
  await clickSel('[data-cos=rollo-helmet] [data-wear]');
  ok('다시 쓰기 → 마이룸 · 섬 모두 다시', await b.waitFor('DL.state.player.wear.head === "rollo-helmet"', 2000) && (await wornAt('DL.World.roomScene()', 'av-me')).id === 'rollo-helmet' && (await wornAt('DL.World.scene()', 'av-me')).id === 'rollo-helmet');
  await tap('Escape');

  // ④ 두 번째 이김: 상자는 오고 · 치장은 다시 안 줌
  await b.eval('DL.Main.go("island"); true');
  await b.waitFor('DL.state.screen === "island" && DL.RaidFlow.ready()', 10000, 100);
  await D('D.go(6)');
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro()', 12000, 50);
  await RD('G.skipIntro()'); await b.waitFor('DL.appDebug.raid().state().phase === "fight"', 5000, 50);
  await b.waitFor('DL.appDebug.raid().stats().models.chars >= 1', 10000, 100); await b.sleep(400);
  const rw2 = await wornAt('DL.appDebug.raid().scene()', 'ch0');
  ok('다음 토벌: 들어갈 때부터 헬멧(상태를 따름)', !!rw2 && rw2.id === 'rollo-helmet' && rw2.bone, JSON.stringify(rw2));
  const inv0 = await b.eval('DL.state.player.inventory.length'), mails0 = await b.eval('DL.state.player.mail.filter(function (m) { return /^m-first-/.test(m.id); }).length');
  await RD('G.skip()');
  ok('두 번째 이김: 상자는 또 옴 · 치장 없음', await b.waitFor('!!DL.appDebug.loot()', 8000, 40) && (await D('D.loot().cosmetic')) === null);
  await tap('KeyE');   // E 로도 연다
  ok('E 로 열기 → 결과 · 치장 · 첫 토벌 편지 그대로', await b.waitFor('DL.appDebug.step() === 7', 12000, 100) && (await b.eval('DL.state.player.inventory.length')) === inv0 && (await b.eval('DL.state.player.mail.filter(function (m) { return /^m-first-/.test(m.id); }).length')) === mails0);
  await b.waitFor('DL.appDebug.done()', 15000, 200);

  // ④-2 상자가 떨어지는 동안 · 연 뒤에 화면을 떠나도 이긴 결과 · 첫 치장 · 씌우기는 남는다(정산은 이긴 순간 한 번, 상자는 보여 주기만 — Codex 12/5 P2)
  const clearFirst = `DL.update(function (s) { var p = s.player; p.raid.firstClear = null; p.inventory = (p.inventory || []).filter(function (it) { return it.kind !== 'cosmetic'; }); p.mail = p.mail.filter(function (m) { return !/^m-first-/.test(m.id); }); p.wear = { head: null }; }); true`;
  const snap = () => b.eval('(function(){ var p = DL.state.player; return { runs: p.raid.runs, hp: DL.state.worldBoss.hpLeft, cells: p.cells, last: p.raid.last && { cleared: p.raid.last.cleared, real: p.raid.last.real }, owns: DL.Cosmetics.owns(p, "rollo-helmet"), wear: p.wear && p.wear.head, first: p.mail.some(function (m) { return m.id === "m-first-rollo-helmet"; }), box: p.mail.some(function (m) { return m.id === "m-raid-" + p.raid.runs; }) }; })()');
  const winToChest = async (st) => {
    await D('D.go(6)');
    await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro()', 12000, 50);
    await RD('G.skipIntro()'); await b.waitFor('DL.appDebug.raid().state().phase === "fight"', 5000, 50);
    await RD('G.skip()');
    return b.waitFor('!!DL.appDebug.loot() && DL.appDebug.loot().state() === ' + JSON.stringify(st), 8000, 30);
  };
  const settled = (a, z) => z.runs === a.runs + 1 && z.hp < a.hp && z.cells > a.cells && !!z.last && z.last.cleared && z.last.real && z.owns && z.wear === 'rollo-helmet' && z.first && z.box;
  for (const [label, st, act] of [['떨어지는 중', 'drop', null], ['연 바로 뒤', 'wait', 'D.loot().open()']]) {
    await b.eval(clearFirst);
    const a = await snap();
    ok('(' + label + ') 이겨서 상자가 나옴', await winToChest(st) && (await D('!!D.loot().cosmetic')));
    if (act) { await D(act); await b.waitFor('DL.appDebug.loot() && DL.appDebug.loot().state() === "open"', 1500, 20); }
    await b.eval('DL.Main.go("room"); true');
    await b.waitFor('DL.state.screen === "room"', 8000, 100); await b.sleep(400);
    const z = await snap();
    ok('(' + label + ') 마이룸으로 떠나도: 판 수 +1 · 섬 HP 줄고 · 셀 · 보상 편지 · 결과 저장 · 헬멧 받고 · 씌움', settled(a, z), JSON.stringify({ a, z }));
    ok('(' + label + ') 상자는 치워짐', !(await D('D.loot()')) && !(await b.eval('DL.Loot.active()')));
    await b.eval('DL.Main.go("island"); true');
    await b.waitFor('DL.state.screen === "island" && DL.RaidFlow.ready() && !document.querySelector(".d-ov.on")', 15000, 100);
  }
  // 정산은 한 번만: 상자를 끝까지 봐도 판 수 · 셀이 두 번 오르지 않는다
  await b.eval(clearFirst);
  const a3 = await snap();
  await winToChest('wait'); await D('D.loot().finish()');
  await b.waitFor('DL.appDebug.step() === 7 && DL.appDebug.done()', 15000, 100);
  const z3 = await snap();
  ok('상자를 끝까지 보고 결과 화면까지: 판 수 +1 · 셀 +1번만 · 헬멧', z3.runs === a3.runs + 1 && z3.cells - a3.cells === (await b.eval('DL.data.raid.cellsPerRaid')) && z3.wear === 'rollo-helmet', JSON.stringify({ a3, z3 }));
  ok('결과 화면 = 이번 판(섬 HP 가 줄어드는 막대 · 셀 +)', /셀 \+/.test(await b.eval('(document.querySelector("[data-rcell]") || {}).textContent || ""')) && (await b.eval('(document.querySelector("[data-rminus]") || {}).textContent || ""')) !== '− 0', await b.eval('(document.querySelector("[data-rminus]") || {}).textContent || ""'));

  // ⑤ 운영자 보상표: 처음 토벌 성공 치장 고르기
  await b.eval('DL.Main.go("operator", { section: "rewards" }); true');
  ok('운영자 보상표: 처음 토벌 성공 치장 고르기(없음 · 롤롤이 헬멧 · 황금 롤롤이 헬멧)', await b.waitFor('!!document.querySelector("select[data-k=firstClear]")', 4000) && (await b.eval('[].map.call(document.querySelectorAll("select[data-k=firstClear] option"), function (o) { return o.textContent; }).join()')) === '없음,롤롤이 헬멧,황금 롤롤이 헬멧' && (await b.eval('document.querySelector("select[data-k=firstClear]").value')) === 'rollo-helmet');
  await b.eval('(function(){ var s = document.querySelector("select[data-k=firstClear]"); s.value = "rollo-helmet-gold"; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()');
  await b.eval('document.querySelector("[data-act=save][data-part=rewards]").click(); true');
  ok('저장 → 보상표 firstClear = 황금 · 미리 보기 글도', await b.waitFor('DL.data.raid.firstClear === "rollo-helmet-gold"', 2000) && /황금 롤롤이 헬멧/.test(await b.eval('(document.querySelector("[data-firstclear]") || {}).textContent || ""')));
  await b.eval('DL.Ops.reset("rewards"); document.querySelector(".pg-bar__close").click(); true');

  const errs = b.errors.filter((e) => !/favicon|net::ERR_FILE_NOT_FOUND|Failed to load resource/.test(e));
  ok('콘솔 오류 0', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) {
  fail++; console.log('  FAIL 예외 — ' + (e && e.stack || e));
} finally {
  b.close();
}
console.log(`\n얻은 게 내 몸에 남음(기획/32) 크롬 결과: ${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
