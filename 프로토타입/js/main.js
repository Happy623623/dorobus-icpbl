/* main.js — 부팅과 흐름 연결 (주인: C). 이벤트를 받아 World·RaidFlow·Pages·UI 를 부른다.
   12/4 토벌 이식(기획/28 A): 섬 = 토벌 흐름(raid-flow.js · island-raid.js), 조작 = 앱 전체 롤 방식(moba-controls.js, world.init controls:'moba').
   12/4 E단계(기획/29): 섬 점검대의 옛 협동 판 · 아두이노 판 · 고장 · 전구 · 단계 · 관람차 타기 · 시즌 흐름을 지웠다. 길은 하나다.
   과몰입 안내: 마이룸 · 섬에서 보낸 시간을 세어 운영자 설정(DL.data.safety.nudgeMin, 운영자 화면 '안전')마다 쉬어 가기를 알린다.
   검사·시연용 쿼리: ?screen=title|dashboard|room|island|answers|operator (&section=)  &panel=R|T|I|mail|raid|menu|help  &demo=month  &tools=open  &present=1(발표 모드, raid-flow.js) */
(function () {
  'use strict';
  var DL = window.DL;
  var U = DL.util;
  function data() { return DL.data; }
  function S() { return DL.state; }
  function UI() { return DL.UI; }

  var Main = DL.Main = { busy: false };

  /* ───────── World 부르기 (없거나 실패해도 흐름은 간다) ───────── */
  var worldOK = false;
  var worldTried = false;
  var resolveReady;
  var ready = new Promise(function (r) { resolveReady = r; });

  function W() { return worldOK ? DL.World : null; }
  function wcall(path) {
    var args = Array.prototype.slice.call(arguments, 1);
    var w = W();
    if (!w) return Promise.resolve();
    var parts = path.split('.');
    var obj = w;
    for (var i = 0; i < parts.length - 1; i++) obj = obj && obj[parts[i]];
    var fn = obj && obj[parts[parts.length - 1]];
    if (typeof fn !== 'function') return Promise.resolve();
    try { return Promise.resolve(fn.apply(obj, args)).catch(function (e) { console.warn('[Main] World.' + path, e); }); }
    catch (e) { console.warn('[Main] World.' + path, e); return Promise.resolve(); }
  }
  function within(p, ms) { return Promise.race([Promise.resolve(p), U.sleep(ms)]); }

  function initWorld() {
    var w = DL.World;
    var canvas = U.$('#world-canvas'), overlay = U.$('#world-overlay');
    if (!w || typeof w.init !== 'function' || typeof BABYLON === 'undefined') {
      worldTried = true;
      if (w && typeof BABYLON === 'undefined') UI().toast('3D 엔진을 불러오지 못했어요', { sub: '인터넷 연결을 확인하고 새로고침해 주세요. 화면 흐름은 그대로 볼 수 있어요.', ms: 6000 });
      resolveReady(false);
      return;
    }
    var done = false;
    function ok() {
      if (done) return; done = true;
      var late = worldTried;      // 기다리다 먼저 넘어간 뒤에 늦게 준비됨
      worldTried = true; worldOK = true;
      UI().setWorldReady();
      resolveReady(true);
      if (late) {
        // 지금 화면에 3D를 붙인다
        var scr = S().screen;
        var name = scr === 'room' ? 'room' : scr === 'island' ? 'island' : scr === 'title' ? 'title' : null;
        if (name) {
          wcall('show', name).then(function () {
            wcall('sync');
            if (scr === 'room' || scr === 'island') { wcall('setInput', true); UI().tip(null); }
          });
        }
      }
    }
    function fail(e) {
      if (done) return; done = true; worldTried = true; worldOK = false;
      console.warn('[Main] World.init 실패', e);
      UI().setWorldReady();
      UI().toast('3D 화면을 열지 못했어요', { sub: '화면 흐름은 그대로 볼 수 있어요.', ms: 6000 });
      resolveReady(false);
    }
    DL.once('world:ready', ok);
    // 앱 전체 롤 방식(영균 12/4): 키보드 이동 · 왼쪽 클릭 걷기 · E 를 world.js 가 받지 않고 moba-controls.js 가 받는다. 섬 카메라 = 쿼터뷰
    try { Promise.resolve(w.init(canvas, overlay, { controls: 'moba', camera: 'quarter' })).then(ok, fail); }
    catch (e) { fail(e); }
  }

  function ensureWorld() {
    if (worldTried) return Promise.resolve(worldOK);
    UI().loading(true, '섬을 불러오는 중이에요');
    return within(ready, 20000).then(function () {
      UI().loading(false);
      if (!worldTried) {
        // 너무 늦으면 한 번만 기다리고 3D 없이 이어 간다. 늦게 준비되면 그때 붙는다.
        worldTried = true;
        UI().toast('3D 화면이 늦어지고 있어요', { sub: '화면 흐름은 그대로 볼 수 있어요. 준비되면 바로 붙어요.', ms: 5000 });
      }
      return worldOK;
    });
  }

  /* ───────── 마이룸 조작(롤 방식) · 마우스 가두기 풀기 ───────── */
  var roomCtl = null;
  function ensureRoomControls() {
    if (roomCtl || !worldOK || !DL.IslandRaid) return;
    roomCtl = DL.IslandRaid.roomControls({
      enabled: function () { return S().screen === 'room' && !UI().panelOpen() && !Main.busy; },
      // 마이룸 → 섬으로 가는 동안(포털을 지나 섬이 준비될 때까지)은 마이룸이 계속 쥔다 — 섬 조작이 받아 쥘 때까지 마우스가 풀리지 않게
      holdCursor: function () { return !UI().panelOpen() && (S().screen === 'room' || (!!islandGo && !(DL.RaidFlow && DL.RaidFlow.ready()))); },
      onUse: function (id) { DL.emit('world:use', { id: id }); }
    });
  }
  function freeMouse() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* */ } }
  function leaveIsland() { if (DL.RaidFlow) DL.RaidFlow.leave(); }

  /* ───────── 화면 이동 (nav) ───────── */
  var firstIsland = true;
  var islandGo = null;   // 섬으로 가는 중인 전환(한 번만)
  var pageReturn = null;
  var dashPaused = false;   // F 성능: 대시보드가 3D 를 덮어 멈춰 둔 동안
  var navClosing = false;   // nav로 페이지를 닫는 중이면 관찰자는 손대지 않는다

  function pagesOpen() { var p = U.$('#page-root'); return p && !p.hidden; }

  function go(to, opts) {
    opts = opts || {};
    if (to === 'answers' || to === 'operator') return openPage(to, opts);
    if (pagesOpen() && DL.Pages && DL.Pages.close) {
      navClosing = true;
      try { DL.Pages.close(); } catch (e) { console.warn(e); }
      Promise.resolve().then(function () { navClosing = false; });
    }
    pageReturn = null;

    if (to === 'title' || to === 'dashboard' || to === 'room') {
      if (Main.busy) { Main.busy = false; UI().demo.busy(false); }
      UI().closePanels();
      UI().clearToasts();
    }

    if (to !== 'island') leaveIsland();
    if (dashPaused && to !== 'dashboard') { dashPaused = false; wcall('pause', false); }   // F 성능: 대시보드에서 멈춘 3D 를 다시 그린다(이 멈춤만 푼다 — 섬 덮개의 멈춤은 토벌 흐름 것)
    if (to === 'title' || to === 'dashboard') freeMouse();

    if (to === 'title') {
      DL.set('screen', 'title');
      UI().show('title');
      wcall('setInput', false);
      return within(ready, 30000).then(function () { if (S().screen === 'title') return wcall('show', 'title'); });
    }
    if (to === 'dashboard') {
      DL.set('screen', 'dashboard');
      UI().show('dashboard');
      wcall('setInput', false);
      dashPaused = true; wcall('pause', true);   // F 성능: 흰 대시보드가 3D 를 다 덮는 동안 섬 · 마이룸을 그리지 않는다(느린 노트북에서 대시보드가 30fps 로 끌리던 것)
      return Promise.resolve();
    }
    if (to === 'room') {
      return ensureWorld().then(function () {
        DL.set('screen', 'room');
        UI().show('room');
        return within(wcall('show', 'room'), 8000);
      }).then(function () {
        if (S().screen !== 'room') return;
        wcall('setInput', true);
        ensureRoomControls();
        if (worldOK) UI().tip('우클릭으로 걸어요 · 파란 포털로 가면 도로랜드 섬이에요');
        else UI().tip('3D 없이 보는 중이에요', [{ label: '가상의 섬으로', primary: true, onClick: function () { go('island'); } }]);
      });
    }
    if (to === 'island') {
      // 섬으로 가는 중이면 그 길을 같이 쓴다 — 전환 중에 또 눌러도(발표자 N 연타) 들어가기 마무리(RaidFlow.enter)는 한 번 (검수 12/5 #2)
      if (islandGo) return islandGo;
      if (S().screen === 'island') {
        if (DL.RaidFlow && !DL.RaidFlow.active() && worldOK) return DL.RaidFlow.enter();
        return Promise.resolve();
      }
      var myGo = islandGo = ensureWorld().then(function () {
        DL.set('screen', 'island');
        UI().show('island');
        return within(wcall('show', 'island', { noIntro: true }), 8000);
      }).then(function () {
        if (S().screen !== 'island') return;
        wcall('setInput', true);
        wcall('sync');
        if (firstIsland) {
          firstIsland = false;
          DL.emit('chat:post', { from: 'sign', text: data().sign.welcome, kind: 'system' });
        }
        if (!worldOK) { UI().tip('3D 없이 보는 중이에요 · 도로랜드 섬은 3D 가 있어야 열려요'); return; }
        // 섬 = 토벌 흐름(raid-flow.js): 섬 층 · HUD · 단계를 연다
        if (DL.RaidFlow) return DL.RaidFlow.enter();
      });
      var done = function () { if (islandGo === myGo) islandGo = null; };
      myGo.then(done, done);
      return myGo;
    }
    return Promise.resolve();
  }

  function openPage(to, opts) {
    if (!DL.Pages || !DL.Pages.open) {
      UI().toast('이 페이지는 아직 준비 중이에요', { sub: 'pages.js가 없어요' });
      return Promise.resolve();
    }
    if (S().screen !== 'page') pageReturn = S().screen;
    UI().closePanels();
    wcall('setInput', false);
    DL.set('screen', 'page');
    // 닫으면 돌아갈 화면(pageReturn)을 페이지에 알려 준다 — nav 없이 Main.go 로 열어도 제자리로
    try { DL.Pages.open(to, { section: opts.section, from: pageReturn }); } catch (e) { console.error('[Main] Pages.open', e); }
    return Promise.resolve();
  }

  // 페이지가 스스로 닫히면(숨겨지면) 원래 화면으로 돌아간다
  function watchPages() {
    var root = U.$('#page-root');
    if (!root || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (root.hidden && S().screen === 'page' && !navClosing) {
        var back = pageReturn || 'title';
        pageReturn = null;
        DL.set('screen', back);
        if (back === 'room' || back === 'island') wcall('setInput', true);
      }
    }).observe(root, { attributes: true, attributeFilter: ['hidden'] });
  }

  /* ───────── 3D 이벤트 (마이룸) ───────── */
  function onHotspot(h) {
    if (!h) return;
    if (S().screen === 'island' && DL.RaidFlow && DL.RaidFlow.active()) return;   // 섬 안내('E …')는 토벌 흐름이 그린다
    if (h.near) UI().hint({ id: h.id, label: h.label, enabled: h.enabled !== false });
    else if (UI().hintId() === h.id) UI().hint(null);
  }

  function onUse(p) {
    var id = p && p.id;
    if (!id || Main.busy) return;
    var st = S();
    if (id === 'room-portal') { go('island'); return; }
    // 섬의 장소(점검대 · 전광판 · 보스 포털 · 마이룸 포털)는 토벌 흐름(island-raid.js)이 받는다
    if (st.screen === 'island' && DL.RaidFlow && DL.RaidFlow.active()) return;
    if (id === 'island-portal') { go('room'); return; }
    if (id === 'room-window') {
      var wb = st.worldBoss;
      wcall('focus', 'window', 1400);
      UI().toast('창밖으로 도로랜드 섬이 보여요', { sub: wb.month + ' 월드 보스 「' + wb.boss + '」 남은 HP ' + Math.round(wb.hpLeft / wb.hpMax * 100) + '% · 섬의 모두가 같이 깎고 있어요' });
      return;
    }
    if (id === 'room-shelf') { UI().openPanel('I'); return; }
  }

  /* ───────── 과몰입 안내 (운영자 화면 '안전' — DL.data.safety.nudgeMin) ─────────
     마이룸 · 섬에서 화면이 보일 때만 센다. 정한 분마다 한 번 쉬어 가기를 알린다(막지는 않는다 — 노는 시간은 보호자 · 선생님 화면에 보인다) */
  var PLAY_TICK = 10;
  function tickPlay(sec) {
    var st = S(), p = st.player;
    if (sec == null) {
      if (st.screen !== 'room' && st.screen !== 'island') return null;
      if (document.hidden) return null;
      sec = PLAY_TICK;
    }
    var before = p.playSec || 0;
    p.playSec = before + sec;
    var n = (data().safety && data().safety.nudgeMin) || 0;
    if (!n) return null;
    if (Math.floor(p.playSec / (n * 60)) <= Math.floor(before / (n * 60))) return null;
    var mins = Math.round(p.playSec / 60);
    UI().toast('오늘 ' + mins + '분 놀았어요 · 잠깐 쉬어 가요', { sub: '눈을 쉬고 물 한 잔! 보스는 기다려 줘요 — ' + n + '분마다 알려 줘요', ms: 6000 });
    return mins;
  }

  /* ───────── 시연 도구 ───────── */
  function runDemo(kind) {
    if (kind === 'reset') return resetAll();
    if (Main.busy) { UI().toast('지금 연출이 끝나면 눌러 주세요'); return Promise.resolve(); }
    // 토벌(12/4): 한 달 뒤 = 섬으로 가서 토벌 완료 · 딜 순위 보상 · 다음 달 예고 (raid-flow.js 8단계)
    if (kind === 'month') { if (DL.RaidFlow) DL.RaidFlow.month(); return Promise.resolve(); }
    return Promise.resolve();
  }

  function resetAll() {
    leaveIsland();
    UI().closePanels();
    if (pagesOpen() && DL.Pages && DL.Pages.close) { try { DL.Pages.close(); } catch (e) { console.warn(e); } }
    Main.busy = false;
    DL.resetState();
    UI().reset();
    firstIsland = true;
    wcall('sync');
    return go('title');
  }

  /* ───────── 검사·시연용 시작 위치 ───────── */
  function q(name) { var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(location.search); return m ? decodeURIComponent(m[1]) : null; }

  function route() {
    var screen = q('screen') || 'title';
    var after;
    if (screen === 'dashboard' || screen === 'room' || screen === 'title' || screen === 'island') after = go(screen);
    else if (screen === 'answers' || screen === 'operator') { go('title'); after = go(screen, { section: q('section') }); }
    else after = go('title');

    after.then(function () {
      var panel = q('panel');
      if (panel) setTimeout(function () { UI().openPanel(panel); }, 300);
      var demoKind = q('demo');
      if (demoKind) setTimeout(function () { runDemo(demoKind); }, 600);
      if (q('tools') === 'open') UI().demo.open(true);
    });
  }

  /* ───────── 부팅 ───────── */
  function boot() {
    DL.resetState();
    UI().init();
    watchPages();
    DL.on('nav', function (p) { if (p && p.to) go(p.to, p); });
    DL.on('world:hotspot', onHotspot);
    DL.on('world:use', onUse);
    DL.on('demo', function (p) { if (p && p.kind) runDemo(p.kind); });
    setInterval(function () { tickPlay(); }, PLAY_TICK * 1000);
    initWorld();
    ready.then(function (okW) { if (okW) ensureRoomControls(); });
    route();
  }

  Main.go = go;
  Main.runDemo = runDemo;
  Main.tickPlay = tickPlay;   // 시험용: 논 시간을 더해 과몰입 안내를 바로 본다
  Main.worldOK = function () { return worldOK; };
  Main.roomControls = function () { return roomCtl; };   // 시험용: 마이룸 조작(카메라 모드 등)

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
