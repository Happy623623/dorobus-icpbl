/* main.js — 부팅과 흐름 연결 (주인: C). 이벤트를 받아 World·RaidFlow·Pages·UI 를 부른다.
   12/4 토벌 이식(기획/28 A): 섬 = 토벌 흐름(raid-flow.js · island-raid.js), 조작 = 앱 전체 롤 방식(moba-controls.js, world.init controls:'moba').
   섬 점검대의 옛 협동 판 · 아두이노 판 · 고장 · 전구 · 단계 배너는 섬 흐름에서 끊었다. 옛 함수는 ?board=arduino 시험 길(kits · live · handoff e2e)만 쓰고 E단계에서 지운다.
   검사·시연용 쿼리: ?screen=title|dashboard|room|island|answers|operator (&section=)  &panel=R|T|I|mail|raid|menu|help  &demo=month  &present=1(발표 모드, raid-flow.js)
   옛 시험 길: ?screen=repair|sit|result|banner|ride|season &board=arduino */
(function () {
  'use strict';
  var DL = window.DL;
  var U = DL.util;
  function data() { return DL.data; }
  function S() { return DL.state; }
  function UI() { return DL.UI; }

  var Main = DL.Main = { busy: false, flow: 0 };
  // 연출 사슬(통과→불→결과, 단계, 시즌)마다 번호를 받는다. 다른 화면으로 떠나면 번호가 바뀌어 남은 사슬은 멈춘다.
  var ABORT = { abort: true };
  function guard(my) { return function (v) { if (my !== Main.flow) throw ABORT; return v; }; }
  function onAbort(e) { if (e !== ABORT) throw e; }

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
  function short(ms) { return DL.reducedMotion ? Math.min(ms, 1200) : ms; }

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
        var name = scr === 'room' ? 'room' : (scr === 'island' || scr === 'repair' || scr === 'result' || scr === 'season') ? 'island' : scr === 'title' ? 'title' : null;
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
  var navClosing = false;   // nav로 페이지를 닫는 중이면 관찰자는 손대지 않는다

  function repairOpen() { return !!(DL.Repair && DL.Repair.isOpen && DL.Repair.isOpen()) || !!Main.repair; }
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
      Main.flow += 1;
      if (Main.busy) { Main.busy = false; UI().demo.busy(false); }
      closeOpenThings();
      UI().clearToasts();
    }

    if (to !== 'island') leaveIsland();
    if (to === 'title' || to === 'dashboard') freeMouse();

    if (to === 'title') {
      leaveRide();
      DL.set('screen', 'title');
      UI().show('title');
      wcall('setInput', false);
      return within(ready, 30000).then(function () { if (S().screen === 'title') return wcall('show', 'title'); });
    }
    if (to === 'dashboard') {
      leaveRide();
      DL.set('screen', 'dashboard');
      UI().show('dashboard');
      wcall('setInput', false);
      return Promise.resolve();
    }
    if (to === 'room') {
      leaveRide();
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
      if (S().screen === 'island' || S().screen === 'repair') {
        if (DL.RaidFlow && !DL.RaidFlow.active() && S().screen === 'island' && worldOK) return DL.RaidFlow.enter();
        return Promise.resolve();
      }
      leaveRide();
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

  function focusOn(target) {
    if (!worldOK) {
      if (target === 'wheel' || target === 'coaster' || target === 'harmonia') sitFlow(target + '-seat-code');
      return;
    }
    var p = wcall('focus', target, 1600);
    if (target !== 'wheel' && target !== 'coaster' && target !== 'harmonia') return;
    // '가 보기'는 보여 주기만 하지 않고 빈 의자까지 걸어가 앉는다(짝이 있는 쪽 옆자리 먼저)
    p.then(function () { return U.sleep(short(900)); }).then(function () {
      if (S().screen !== 'island' || Main.busy || Main.sitting || Main.riding || repairOpen()) return;
      var occ = function (id) { return DL.Sim && DL.Sim.occupant(id); };
      var code = target + '-seat-code', circ = target + '-seat-circuit';
      // ★1 연습 고장은 회로 손 혼자 푸는 판이라 회로석부터
      var f = S().faultsToday.filter(function (x) { return x.machine === target; })[0];
      var def = f && DL.FAULTS && DL.FAULTS[f.id];
      var order = def && def.practice ? [circ, code] : [code, circ];
      var seat = order.filter(function (id) { return !occ(id); })[0] || null;
      if (seat) { wcall('player.goUse', seat); return; }
      var names = order.map(function (id) { var who = data().friendById(occ(id)); return who ? who.name : '친구'; });
      UI().toast(names.join('·') + particle(names[names.length - 1]) + ' 고치고 있어요', { sub: '끝나면 자리가 나요. 다른 점검대를 먼저 봐도 돼요' });
      wcall('focus', 'player', 900);
    });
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
    try { DL.Pages.open(to, { section: opts.section }); } catch (e) { console.error('[Main] Pages.open', e); }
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

  /* ───────── 3D 이벤트 ───────── */
  function onHotspot(h) {
    if (!h || Main.riding || repairOpen() || Main.sitting) return;
    if (S().screen === 'island' && DL.RaidFlow && DL.RaidFlow.active()) return;   // 섬 안내('E …')는 토벌 흐름이 그린다
    if (h.near) UI().hint({ id: h.id, label: h.label, enabled: h.enabled !== false });
    else if (UI().hintId() === h.id) UI().hint(null);
  }

  function onUse(p) {
    var id = p && p.id;
    if (!id || Main.busy) return;
    var st = S();
    if (id === 'room-portal') { go('island'); return; }
    // 섬의 장소(점검대 · 전광판 · 보스 포털 · 마이룸 포털)는 토벌 흐름(island-raid.js)이 받는다 — 옛 협동 판 · 아두이노 판으로 가지 않는다
    if (st.screen === 'island' && DL.RaidFlow && DL.RaidFlow.active()) return;
    if (id === 'island-portal') { go('room'); return; }
    if (id === 'room-window') {
      var wb = st.worldBoss;
      wcall('focus', 'window', 1400);
      UI().toast('창밖으로 도로랜드 섬이 보여요', { sub: wb.month + ' 월드 보스 「' + wb.boss + '」 남은 HP ' + Math.round(wb.hpLeft / wb.hpMax * 100) + '% · 섬의 모두가 같이 깎고 있어요' });
      return;
    }
    if (id === 'room-shelf') { UI().openPanel('I'); return; }
    if (id === 'sign') { UI().openPanel('map'); return; }
    if (id === 'info-desk') { UI().openPanel('info'); return; }
    if (id === 'wheel-ride') { startRide(); return; }
    if (id === 'safari-gate') {
      if (st.machines.wheel.stage >= 4) {
        UI().toast('사파리 길이 열렸어요', { sub: '관람차가 나무와 식물에 물을 보내요. 사파리 고장은 다음 시즌에 와요' });
        wcall('focus', 'safari', 1600);
      } else UI().toast('관람차 3단계가 끝나면 열려요');
      return;
    }
    if (/-seat-(circuit|code)$/.test(id)) { sitFlow(id); return; }
  }

  function onBulb(b) {
    if (!b) return;
    var names = b.names && b.names.length ? b.names : null;
    var where = b.line + '번 줄 ' + (b.bulb === 10 ? '마지막' : b.bulb + '번째') + ' 전구';
    if (names) UI().toast(where, { sub: names.join(' · ') + particle(names[names.length - 1]) + ' 고쳐서 켰어요' });
    else UI().toast(where, { sub: '아직 꺼져 있어요. 고치면 고친 둘의 이름이 새겨져요' });
  }
  function particle(word) {
    var ch = String(word).charCodeAt(String(word).length - 1);
    if (ch < 0xAC00 || ch > 0xD7A3) return '가';
    return ((ch - 0xAC00) % 28) ? '이' : '가';
  }

  /* ───────── 앉기 → 짝 → 판 ───────── */
  function otherSeat(seatId) {
    var p = seatId.split('-');
    return p[0] + '-seat-' + (p[2] === 'code' ? 'circuit' : 'code');
  }

  function sitFlow(seatId) {
    if (Main.busy || repairOpen() || Main.sitting || Main.riding) return;
    if (S().screen !== 'island') return;
    var parts = seatId.split('-');
    var machine = parts[0], role = parts[2];
    var fault = S().faultsToday.filter(function (f) { return f.machine === machine; })[0];
    if (!fault) { UI().toast('이 점검대엔 오늘 고장이 없어요'); return; }
    // 레벨 제한: 상위 고장은 그 자리 분야 능력치가 있어야 앉는다(기획/24). ★1은 늘 누구나
    var lock = DL.Flow && DL.Flow.lockFor(fault, role);
    if (lock) {
      UI().toast(lock.name + ' Lv.' + lock.need + '부터 앉을 수 있어요', { sub: '지금 ' + lock.name + ' Lv.' + lock.have + ' · 옆자리는 어때요? 쉬운 고장의 ' + lock.name + ' 자리에서 고치면 올라요' });
      return;
    }
    if (DL.Sim && DL.Sim.occupant(seatId)) {
      var who = data().friendById(DL.Sim.occupant(seatId));
      var nm = who ? who.name : '친구';
      UI().toast(nm + particle(nm) + ' 앉아 있어요', { sub: '옆자리에 앉아 보세요' });
      return;
    }
    Main.sitting = seatId;
    var token = Main.sitToken = U.uid();
    DL.set('player.seat', seatId);
    UI().hint(null);
    wcall('player.sitAt', seatId);
    wcall('setInput', false);

    // 협동 판은 이번엔 가상 친구와만 (영균 11/29 — 서버로 둘이 같은 판은 다음)
    if (DL.Net && DL.Net.online && !coopKind(fault)) { onlineSit(seatId, fault, role, token); return; }
    botSit(seatId, fault, role, token);
  }

  // 점검대 판 = 둘이 하는 협동 판 (기획/26, 영균 11/29 "아두이노 판 대신"). 관람차 빛길 · 롤러코스터 레일 · 하모니아 소리 · 전광판 도트.
  // 임시: ?board=arduino 면 옛 아두이노 판 — 고장공방(AI+X 12/2)이 같은 고장 자료를 써서 12/2 뒤 영균 확인을 받고 지운다(docs/MILESTONE.md)
  function coopKind(fault) {
    if (q('board') === 'arduino' || !DL.CoopView) return null;
    return DL.CoopView.kindFor(fault.machine);
  }
  function openCoop(fault, role, partner, kind) {
    var root = U.$('#coop-root'), me = S().player, friend = data().friendById(partner.id);
    root.innerHTML = '';
    root.hidden = false;
    var host = root.appendChild(document.createElement('div'));
    var mine = function () { return Main.coop === board; };   // 시연 도구가 먼저 닫은 판이면 아무것도 안 한다
    var board = Main.coop = DL.CoopView.mount(host, {
      kind: kind, star: Math.min(3, fault.star || 1),
      me: { name: me.name, color: me.color || '#7CC79A' },
      partner: { name: partner.name, color: partner.color || (friend && friend.color) || '#F7A8B8' },
      doneLabel: '불 켜러 가기',
      onQuit: function () { if (!mine()) return; closeCoop(); DL.emit('repair:closed', { faultId: fault.id, solved: false }); },
      onDone: function (res) {
        if (!mine()) return;
        closeCoop();
        DL.emit('repair:solved', { faultId: fault.id, machine: fault.machine, line: fault.line, bulb: fault.bulb, partner: partner, role: role,
          seconds: res.seconds, attempts: 1, grade: res.grade, star: fault.star, coop: res });
      }
    });
  }
  function closeCoop() {
    if (Main.coop) { Main.coop.destroy(); Main.coop = null; }
    var root = U.$('#coop-root');
    if (root) { root.hidden = true; root.innerHTML = ''; }
  }

  // 가상 친구(짝 봇)와 앉기 — file:// 시안, 또는 서버에서 짝이 없을 때 고른 경우
  function botSit(seatId, fault, role, token) {
    var machine = fault.machine;
    var hasPartner = DL.Sim && DL.Sim.occupant(otherSeat(seatId));
    if (!hasPartner) {
      DL.emit('chat:post', { from: 'me', text: data().machines[machine].name + ' 점검대에서 같이 고칠 사람!', kind: 'help' });
      UI().tip('짝을 기다리고 있어요 · 같은 채널 친구들에게 [도와줘]가 떴어요', [{ label: '일어나기', onClick: function () { cancelSit(); } }]);
    }
    var partnerP = DL.Sim ? DL.Sim.callPartner(seatId) : Promise.resolve({ id: 'minseo', name: '민서' });
    partnerP.then(function (partner) {
      if (Main.sitToken !== token) { if (DL.Sim && partner) DL.Sim.release(partner.id, false); return; }
      UI().tip(null);
      openRepair(fault, role, partner, seatId);
    });
  }

  // 서버: 같은 고장을 고르는 진짜 친구와 30초 안에 묶는다. 없으면 이어 하기 · 가상 친구 · 일어나기 (기획/20 3단계)
  function onlineSit(seatId, fault, role, token) {
    var def = DL.FAULTS && DL.FAULTS[fault.id];
    var practice = !!(def && def.practice);
    var mname = data().machines[fault.machine].name;
    DL.emit('chat:post', { from: 'me', text: mname + ' 점검대에서 같이 고칠 사람!', kind: 'help' });
    DL.Net.call('help:ask', { faultId: fault.id });
    UI().tip('짝을 찾고 있어요 · 같은 고장을 고르는 친구와 30초 안에 묶여요', [
      // 새 표로 바꿔야 취소된 찾기 결과가 가상 친구 판을 닫지 않는다
      { label: '가상 친구와 하기', onClick: function () { var t = Main.sitToken = U.uid(); DL.Net.cancel(); UI().tip(null); botSit(seatId, fault, role, t); } },
      { label: '그만 찾기', onClick: function () { DL.Net.cancel(); cancelSit(); } }
    ]);
    DL.Net.find(fault.id, role).then(function (r) {
      if (Main.sitToken !== token) { if (r.kind === 'found') DL.Net.call('session:leave', { sessionId: r.m.sessionId }); return; }
      UI().tip(null);
      if (r.kind === 'found') { openOnline(fault, seatId, r.m); return; }
      if (r.kind !== 'timeout') { cancelSit(); return; }
      UI().tip('짝이 아직 없어요', [
        { label: practice ? '혼자 연습하기' : '내 쪽만 고쳐 두기', primary: true, onClick: function () {
          UI().tip(null);
          DL.Net.alone(fault.id, role).then(function (a) { if (Main.sitToken === token && a.kind === 'found') openOnline(fault, seatId, a.m); else cancelSit(); });
        } },
        { label: '가상 친구와 하기', onClick: function () { UI().tip(null); botSit(seatId, fault, role, token); } },
        { label: '일어나기', onClick: function () { cancelSit(); } }
      ]);
    });
  }
  function openOnline(fault, seatId, m) {
    var partner = m.partner || { id: 'empty', name: '빈자리' };
    if (m.handoff && m.handoff.from) {
      var who = m.handoff.from + particle(m.handoff.from);
      DL.emit('chat:post', { from: 'system', text: m.handoff.live ? who + ' 고치던 판에 앉았어요' : who + ' 남겨 둔 판을 이어 받았어요. 고치면 둘 이름이 함께 남아요', kind: 'system' });
    }
    var def = DL.FAULTS && DL.FAULTS[fault.id];
    if (m.alone && !(def && def.practice)) DL.emit('chat:post', { from: 'system', text: '내 쪽부터 고쳐 둬요. 같은 고장을 고르는 친구가 오면 빈자리에 앉아요', kind: 'system' });
    openRepair(fault, m.role, partner, seatId, DL.Net.session(m));
  }

  function cancelSit() {
    Main.sitToken = null;
    Main.sitting = null;
    DL.set('player.seat', null);
    UI().tip(null);
    wcall('player.stand');
    wcall('setInput', true);
  }

  function openRepair(fault, role, partner, seatId, net) {
    Main.repair = { fault: fault, role: role, partner: partner, seatId: seatId, startedAt: Date.now(), online: !!net };
    DL.set('screen', 'repair');
    UI().setRepairMode(true);
    UI().demo.open(false); // 펼친 시연 도구가 '가상 시험' 버튼을 가리지 않게
    UI().guide('repair');
    wcall('setInput', false);
    var kind = coopKind(fault);
    if (kind) { openCoop(fault, role, partner, kind); return; }   // 등급은 걸린 시간으로 — 힌트는 안 씀
    if (DL.Repair && DL.Repair.open) {
      try { DL.Repair.open({ faultId: fault.id, role: role, partner: { id: partner.id, name: partner.name, color: partner.color }, net: net || null }); }
      catch (e) { console.error('[Main] Repair.open', e); standInRepair(fault, role, partner); }
    } else {
      standInRepair(fault, role, partner);
    }
    if (DL.Flow) DL.Flow.hints.start(fault.id, role);   // 힌트 0/3 — 연 만큼 등급이 내려간다
  }

  // repair.js가 아직 없을 때: 흐름이 막히지 않게 대신 판
  function standInRepair(fault, role, partner) {
    UI().standIn({
      title: fault.title + ' · 함께 고치기',
      text: '함께 고치기 판(repair.js)이 아직 없어요. 시연을 이어 가려면 통과로 넘겨 보세요.',
      actions: [{ id: 'pass', label: '가상 시험 통과로 넘기기', primary: true }, { id: 'leave', label: '일어나기' }]
    }).then(function (act) {
      if (act === 'pass') {
        DL.emit('repair:solved', { faultId: fault.id, machine: fault.machine, line: fault.line || 3, bulb: fault.bulb || 10,
          partner: partner, role: role, seconds: 204, attempts: 3, concepts: data().concepts[fault.id] || [], star: fault.star });
      } else DL.emit('repair:closed', { faultId: fault.id, solved: false });
    });
  }

  function endSeat(partnerId, solved) {
    Main.sitting = null;
    Main.sitToken = null;
    DL.set('player.seat', null);
    UI().setRepairMode(false);
    wcall('player.stand');
    if (DL.Sim && partnerId && data().friendById(partnerId)) DL.Sim.release(partnerId, solved);
  }

  function onRepairClosed(p) {
    if (p && p.solved) return;              // 통과는 repair:solved에서 처리
    if (!Main.repair) return;
    var ctx = Main.repair;
    Main.repair = null;
    endSeat(ctx.partner && ctx.partner.id, false);
    if (S().screen === 'repair') DL.set('screen', 'island');
    UI().guide('island');
    wcall('setInput', true);
    if (p && p.online && p.leave) {
      p.leave.then(function (r) {
        if (r && r.kept === 'handoff') UI().toast('내가 고친 부분을 남겨 뒀어요', { sub: '다음에 이 고장을 고르는 친구가 이어서 고쳐요. 고치면 내 이름도 함께 남아요.', ms: 6000 });
        else if (r && r.kept === 'partner') UI().toast('자리에서 일어났어요', { sub: '짝이 이어서 고쳐요. 빈자리엔 다른 친구가 올 수 있어요.' });
        else UI().toast('자리에서 일어났어요', { sub: '틀려도 깎이는 건 없어요. 다시 앉으면 짝을 새로 찾아요.' });
      });
      return;
    }
    UI().toast('자리에서 일어났어요', { sub: '틀려도 깎이는 건 없어요. 다시 앉으면 처음부터 같이 고쳐요.' });
  }

  /* ───────── 통과 → 불 → 상태 → 결과 ───────── */
  function nextBulb(prefer) {
    var w = S().machines.wheel;
    if (prefer && prefer.line && prefer.bulb && w.lines[prefer.line - 1] === prefer.bulb - 1) return { line: prefer.line, bulb: prefer.bulb };
    var best = -1, li = -1;
    w.lines.forEach(function (n, i) { if (n < 10 && n > best) { best = n; li = i; } });
    if (li < 0) return null;
    return { line: li + 1, bulb: best + 1 };
  }
  function nextSignal(prefer) {
    var sig = S().machines.coaster.signals;
    if (prefer != null && sig[prefer] === 0) return prefer;
    var i = sig.indexOf(0);
    return i;
  }

  function titleSnapshot() { return titleSnapshotOf(S()); }

  function onSolved(p) {
    p = p || {};
    var ctx = Main.repair || {};
    Main.repair = null;
    var st = S();
    var fault = st.faultsToday.filter(function (f) { return f.id === p.faultId; })[0] || ctx.fault ||
      st.faultsToday.filter(function (f) { return f.machine === p.machine; })[0];
    if (!fault) { console.warn('[Main] 알 수 없는 고장', p.faultId); return; }
    var partner = p.partner || ctx.partner || { id: 'minseo', name: '민서' };
    var machine = p.machine || fault.machine;
    var star = p.star || fault.star;
    var practice = fault.status === 'done';   // 이미 고쳐진 고장 = 다시 고치기(더 높은 등급으로 빛을 올린다)
    var me = st.player;
    var role0 = p.role || ctx.role || 'code';
    var hintsN = DL.Flow ? DL.Flow.hints.count() : 0;
    var grade = p.grade || (DL.Flow ? DL.Flow.hints.grade() : 'B');
    if (DL.Flow) DL.Flow.hints.stop();

    var my = ++Main.flow;
    var ok = guard(my);
    Main.busy = true;
    UI().demo.busy(true);
    endSeat(partner.id, true);
    DL.set('screen', 'island');
    wcall('setInput', false);

    var target = null;
    var cinema = Promise.resolve();
    var skip = !!p._skipCinema;
    if (!practice) {
      if (machine === 'wheel' && st.machines.wheel.stage === 1) {
        target = nextBulb({ line: p.line || fault.line, bulb: p.bulb || fault.bulb });
        if (target && !skip) {
          setTimeout(function () { UI().caption(data().sign.lightCaption, 4200); }, short(1500));
          cinema = within(wcall('lightBulb', { machine: 'wheel', line: target.line, bulb: target.bulb, names: [me.name, partner.name], grade: grade }), 9000);
        }
      } else if (machine === 'coaster') {
        // B의 signal은 1부터 센다(2번 신호등 = index 1)
        target = { index: nextSignal(p.signal != null ? p.signal - 1 : (fault.index != null ? fault.index : 1)) };
        if (target.index >= 0 && !skip) cinema = within(wcall('lightSignal', { index: target.index }), 6000);
      } else if (machine === 'harmonia') {
        if (!skip) cinema = within(wcall('harmoniaNote'), 7000);
      }
    }
    // 다시 고치기: 내가 예전에 켠 전구를 이번 등급으로 올린다(내려가지 않는다)
    var raised = null;
    if (practice && DL.Flow) {
      var prev = st.player.records.filter(function (r) { return r.faultId === fault.id && r.line && r.bulb; })[0];
      if (prev) {
        var key = 'wheel:' + prev.line + ':' + prev.bulb;
        var up = DL.Flow.setBulbGrade(key, grade);
        if (up.raised) {
          raised = up;
          if (!skip) cinema = within(wcall('upgradeBulb', { line: prev.line, bulb: prev.bulb, grade: grade }), 4000);
        }
      }
    }

    return cinema.then(ok).then(function () {
      var before = titleSnapshot();
      var capOk = !practice && st.player.playsToday < st.player.playsCap;
      var record = {
        id: U.uid(), faultId: fault.id, machine: machine, title: fault.title, star: star,
        partner: { id: partner.id, name: partner.name }, role: role0, grade: grade, hints: hintsN,
        seconds: p.seconds != null ? p.seconds : Math.round((Date.now() - (ctx.startedAt || Date.now())) / 1000),
        attempts: p.attempts || 1,
        coop: p.coop ? p.coop.kind : null,
        concepts: p.coop ? [] : p.concepts && p.concepts.length ? p.concepts : (data().concepts[fault.id] || []),   // 협동 판은 수업 개념을 안 쓴다
        log: p.log || p.rounds || p.trials || null,
        notes: p.notes && p.notes.length ? p.notes.slice() : null,
        day: st.day, dateLabel: st.dateLabel, practice: practice, helper: !!p.helper, relay: !!p.relay,
        line: target && target.line, bulb: target && target.bulb
      };
      var gainedTitle = null;
      var fdef = DL.FAULTS && DL.FAULTS[fault.id];
      var cid = fdef && fdef.conceptId;
      var firstConcept = !practice && !p.coop && cid && fdef.kit !== 'arduino' && !st.player.records.some(function (r) { var f2 = DL.FAULTS[r.faultId]; return !r.practice && f2 && f2.conceptId === cid; });
      // 등급 → 내 자리 분야 경험치 · 빛 조각 · 이달 순위 점수(고장별 최고 등급). 다시 고쳐도 받는다(셀만 하루 3판)
      var flow = DL.Flow ? DL.Flow.award({ faultId: fault.id, role: role0, star: star, grade: grade }) : null;
      if (flow) {
        flow.hints = p.coop ? null : hintsN;
        if (p.coop) flow.timeNote = p.coop.raw.toFixed(1) + '초' + (p.coop.mistakes ? ' · 실수 ' + p.coop.mistakes + '번' : '') + ' · 걸린 시간으로 매겨요';
        if (flow.helper) record.helper = true;   // 내 자리 분야 Lv.5 = 도우미
        if (raised) { flow.raised = true; flow.raisedText = DL.RULES.grades[raised.old || 'B'].light + '에서 ' + DL.RULES.grades[raised.now].light + '으로'; }
        if (flow.vehicle) Main.pendingVehicle = flow.vehicle;
      }
      DL.update(function (s) {
        var m = s.machines[machine];
        if (!practice) {
          if (machine === 'wheel' && m.stage === 1 && target) {
            m.lines[target.line - 1] = Math.min(10, m.lines[target.line - 1] + 1);
            s.bulbNames['wheel:' + target.line + ':' + target.bulb] = [s.player.name, partner.name];
            s.bulbGrades = s.bulbGrades || {};
            s.bulbGrades['wheel:' + target.line + ':' + target.bulb] = grade;
            m.progress = m.lines.reduce(function (a, b) { return a + b; }, 0);
          } else {
            m.progress = Math.min(m.goal, m.progress + 1);
          }
          if (machine === 'coaster' && target && target.index >= 0) m.signals[target.index] = 1;
          var f = s.faultsToday.filter(function (x) { return x.id === fault.id; })[0];
          if (f) f.status = 'done';
          if (capOk) {
            s.player.cells += data().rewards.cellsPerPlay;
            s.player.playsToday += 1;
          }
        }
        s.player.records.push(record);
        var after = titleSnapshotOf(s);
        data().titles.forEach(function (t) {
          if (after[t.id] >= t.goal && s.player.titles.indexOf(t.id) < 0) { s.player.titles.push(t.id); if (!gainedTitle) gainedTitle = t; }
        });
      });
      wcall('sync');

      if (!practice) {
        var lit = machine === 'wheel' && target ? target.line + '번 줄' : machine === 'coaster' && target ? '롤러코스터 ' + (target.index + 1) + '번 신호등' : machine === 'harmonia' ? '하모니아 첫 음' : data().machines[machine].name;
        DL.emit('chat:post', { from: 'sign', text: data().sign.lit(me.name, partner.name, lit), kind: 'system' });
        if (machine === 'wheel' && target && S().machines.wheel.lines[target.line - 1] === 10) {
          DL.emit('chat:post', { from: 'system', text: target.line + '번 곤돌라에 불이 들어왔어요', kind: 'system' });
        }
        if (firstConcept) DL.emit('chat:post', { from: 'system', text: '개념 도감에 ‘' + fdef.concept + '’ 카드가 들어왔어요 · B 를 눌러 봐요', kind: 'system' });
        if (DL.Sim) DL.Sim.celebrate(machine === 'coaster' ? 'signal' : machine === 'harmonia' ? 'note' : 'light', partner.id);
        DL.audio.chime();
      }

      // 결과 카드에 보일 칭호 한 줄: 새로 받은 것, 없으면 가장 가까운 것
      var snap = titleSnapshot();
      var tShow = gainedTitle;
      if (!tShow) {
        var bestRatio = -1;
        data().titles.forEach(function (t) {
          if (S().player.titles.indexOf(t.id) >= 0) return;
          var r = snap[t.id] / t.goal;
          if (snap[t.id] > before[t.id] && r > bestRatio) { bestRatio = r; tShow = t; }
        });
        if (!tShow) data().titles.forEach(function (t) { if (!tShow && S().player.titles.indexOf(t.id) < 0) tShow = t; });
      }
      var m2 = S().machines[machine];
      var info = {
        record: record,
        practice: practice,
        flow: flow,
        gains: {
          contribution: flow ? flow.points : 0,
          cells: capOk ? data().rewards.cellsPerPlay : 0,
          playsToday: S().player.playsToday, playsCap: S().player.playsCap,
          machineName: m2.name,
          progressText: m2.stage >= 4 ? '완성' : m2.progress + '/' + m2.goal,
          progressSub: machine === 'wheel' && target ? target.line + '번 줄 ' + S().machines.wheel.lines[target.line - 1] + '/10' : m2.stage + '단계 · 모두의 진행',
          title: tShow ? { name: tShow.name, p: snap[tShow.id], goal: tShow.goal, got: !!gainedTitle && gainedTitle.id === tShow.id } : null
        },
        remaining: S().faultsToday.filter(function (f) { return f.status !== 'done'; }).length,
        capReached: !practice && S().player.playsToday >= S().player.playsCap
      };
      return U.sleep(skip ? 0 : short(1400)).then(ok).then(function () {
        DL.set('screen', 'result');
        UI().guide('record');
        return UI().showResult(info);
      });
    }).then(ok).then(function (act) {
      DL.set('screen', 'island');
      UI().guide('island');
      Main.busy = false;
      UI().demo.busy(false);
      wcall('setInput', true);
      var m = S().machines[machine];
      if (m.stage < 4 && m.progress >= m.goal) return completeStage(machine);
      if (act === 'next') {
        var nf = S().faultsToday.filter(function (f) { return f.status !== 'done'; })[0];
        if (nf) {
          focusOn(nf.machine);
          UI().toast('다음은 ' + nf.title + '이에요', { sub: data().machines[nf.machine].name + ' 점검대 빈자리에 앉으면 짝을 찾아요' });
        }
      } else if (act === 'stages') {
        UI().openPanel('stages');
      } else if (act === 'day') {
        return runDemo('day');
      }
      // 새 탈것을 받았으면 바로 태워 준다 (능력치 K 에서 내리거나 바꿀 수 있다)
      if (Main.pendingVehicle && DL.Flow) {
        var v = Main.pendingVehicle; Main.pendingVehicle = null;
        setTimeout(function () { DL.Flow.ride(v.id); }, short(600));
      }
      // 처음 한 번: 시연 도구의 '일주일 뒤'를 살짝 가리킨다
      if (!practice && !Main.nudged) { Main.nudged = true; UI().demo.nudge('stage'); }
    }).catch(onAbort).catch(function (e) {
      console.error('[Main] 통과 처리 중 오류', e);
      Main.busy = false; UI().demo.busy(false);
    });
  }

  function titleSnapshotOf(s) {
    var recs = s.player.records.filter(function (r) { return !r.practice; });
    var partners = {};
    recs.forEach(function (r) { if (r.partner) partners[r.partner.name] = 1; });
    return {
      'first-light': Math.min(1, recs.length),
      'five-partners': Math.min(5, Object.keys(partners).length),
      'keep-testing': recs.some(function (r) { return r.attempts > 5; }) ? 1 : 0,
      'star-three': recs.some(function (r) { return r.star >= 3; }) ? 1 : 0,
      'helper': recs.some(function (r) { return r.helper; }) ? 1 : 0,
      'relay': recs.some(function (r) { return r.relay; }) ? 1 : 0,
      'gold-light': s.player.records.some(function (r) { return r.grade === 'S'; }) ? 1 : 0,
      'two-fields': DL.Flow ? Math.min(2, fiveCount(s)) : 0,
      'all-fields': DL.Flow ? fiveCount(s) : 0
    };
  }
  function fiveCount(s) {
    var st = s.player.stats || {};
    return DL.Flow.ORDER.filter(function (k) { return DL.Flow.levelOf(st[k] || 0) >= 5; }).length;
  }

  /* ───────── 단계 완성 ───────── */
  function completeStage(machine, opts) {
    opts = opts || {};
    var m = S().machines[machine];
    if (!m || m.stage >= 4) return Promise.resolve();
    var from = m.stage;
    var my = ++Main.flow;
    var ok = guard(my);
    Main.busy = true;
    UI().demo.busy(true);
    var pre = S().screen === 'island' ? Promise.resolve() : go('island');
    return pre.then(ok).then(function () {
      wcall('setInput', false);
      UI().closePanels();
      DL.update(function (s) {
        var x = s.machines[machine];
        x.progress = x.goal;
      });
      if (machine === 'wheel' && from === 1) setTimeout(function () { UI().caption(data().sign.lightCaption, 4600); }, short(1600));
      return opts.skipCinema ? null : within(wcall('stageCinematic', machine, from + 1), 16000);
    }).then(ok).then(function () {
      DL.update(function (s) {
        var x = s.machines[machine];
        x.stage = from + 1;
        x.progress = x.stage >= 4 ? x.goal : 6;
        if (machine === 'wheel') {
          x.lines = x.lines.map(function () { return 10; });
          for (var l = 1; l <= 12; l++) for (var b = 1; b <= 10; b++) {
            var k = 'wheel:' + l + ':' + b;
            if (!s.bulbNames[k]) s.bulbNames[k] = [U.pick(data().rankingPool).name, U.pick(data().rankingPool).name];
          }
        }
      });
      refreshFaultTitles();
      wcall('sync');
      var sg = data().stages[machine][from - 1];
      DL.emit('chat:post', { from: 'sign', text: data().sign.stageOpen(sg), kind: 'system' });
      if (DL.Sim) DL.Sim.reactStage(machine, from);
      UI().guide('stage');
      DL.set('screen', 'result');
      return UI().showBanner(machine, from);
    }).then(ok).then(function (act) {
      DL.set('screen', 'island');
      UI().guide('island');
      Main.busy = false;
      UI().demo.busy(false);
      wcall('setInput', true);
      if (act === 'ride') return startRide();
      if (act === 'safari') { wcall('focus', 'safari', 1800); UI().toast('사파리 길이 열렸어요', { sub: '사파리 고장은 다음 시즌에 와요' }); }
      if (act === 'window') return go('room').then(function () {
        wcall('focus', 'window', 1600);
        UI().toast('창밖에도 관람차 불빛이 보여요', { sub: '움직이면 다시 방이 보여요 · 창문 앞에서 E를 누르면 또 볼 수 있어요' });
      });
      if (S().machines.wheel.stage >= 4) UI().demo.nudge('season');
    }).catch(onAbort).catch(function (e) {
      console.error('[Main] 단계 처리 중 오류', e);
      Main.busy = false; UI().demo.busy(false);
    });
  }

  // 오늘의 고장 제목을 지금 상태에 맞춘다 (id는 고장 정의 그대로 둔다)
  function refreshFaultTitles() {
    DL.update(function (s) {
      s.faultsToday.forEach(function (f) {
        if (f.machine === 'wheel') {
          if (s.machines.wheel.stage === 1) {
            var t = nextBulb();
            if (t) { f.line = t.line; f.bulb = t.bulb; f.title = '관람차 ' + t.line + '번 줄 ' + (t.bulb === 10 ? '마지막 전구' : t.bulb + '번째 전구'); }
          } else {
            delete f.line; delete f.bulb;
            f.title = '관람차 점검 · 헐거워진 전구';
          }
        } else if (f.machine === 'coaster') {
          var i = s.machines.coaster.signals.indexOf(0);
          if (i >= 0) { f.index = i; f.title = '롤러코스터 ' + (i + 1) + '번 신호등'; }
          else { delete f.index; f.title = '롤러코스터 신호등 점검'; }
        } else if (f.machine === 'harmonia') {
          var played = s.player.records.some(function (r) { return r.machine === 'harmonia' && !r.practice; });
          f.title = played ? '하모니아 다음 소절' : '하모니아 첫 소절';
        }
      });
    });
  }

  /* ───────── 관람차 타기 ───────── */
  function startRide() {
    var w = S().machines.wheel;
    if (w.stage < 3) { UI().toast('2단계가 끝나면 탈 수 있어요'); return Promise.resolve(); }
    if (Main.riding || repairOpen()) return Promise.resolve();
    var p = S().screen === 'island' ? Promise.resolve() : go('island');
    return p.then(function () {
      Main.riding = true;
      Main.rideTop = false;
      DL.set('screen', 'island');
      wcall('setInput', false);
      UI().hint(null);
      UI().rideBar({ text: '곤돌라가 올라가고 있어요' });
      var rideP = wcall('ride');
      // 꼭대기 신호가 안 오면(3D 없음 등) 잠시 뒤 꼭대기로 본다
      within(rideP, worldOK ? 14000 : 600).then(function () { if (Main.riding && !Main.rideTop) atTop(); });
    });
  }

  function atTop() {
    if (!Main.riding || Main.rideTop) return;
    Main.rideTop = true;
    showTopBar();
  }

  function showTopBar() {
    var cost = data().rewards.photoCost;
    var has = S().player.inventory.some(function (i) { return i.id === 'photo-top'; });
    UI().rideBar({
      text: '꼭대기예요. 노란 표시가 오늘의 고장이에요',
      photoLabel: has ? '사진을 찍었어요' : '사진 찍기 · ' + cost + '셀',
      photoDisabled: has,
      onPhoto: takePhoto,
      onDown: leaveRideAnimated
    });
  }

  function takePhoto() {
    var cost = data().rewards.photoCost;
    if (S().player.cells < cost) { UI().toast('셀이 모자라요', { sub: '고장을 고치면 한 판에 30셀을 받아요' }); return; }
    UI().rideBar({ text: '찰칵' });
    within(wcall('screenshot'), 6000).then(function (src) {
      if (typeof src !== 'string') src = null;
      DL.update(function (s) {
        s.player.cells -= cost;
        s.player.inventory = s.player.inventory.filter(function (i) { return i.id !== 'photo-top'; });
        s.player.inventory.push({ id: 'photo-top', kind: 'photo', name: '관람차 꼭대기 사진', desc: s.dateLabel + ' · 마이룸 액자', src: src, placed: true });
      });
      wcall('sync');
      return UI().showPhoto(src);
    }).then(function () {
      if (Main.riding) showTopBar();
    });
  }

  function leaveRideAnimated() {
    UI().rideBar({ text: '내려가는 중이에요' });
    return within(wcall('endRide'), 12000).then(function () { leaveRide(); });
  }

  function leaveRide() {
    if (!Main.riding) return;
    Main.riding = false;
    Main.rideTop = false;
    UI().rideBar(null);
    wcall('setInput', true);
  }

  function onRide(p) {
    if (!p) return;
    if (p.phase === 'top') atTop();
    else if (p.phase === 'end') leaveRide();
  }

  /* ───────── 시연 도구 ───────── */
  function closeOpenThings() {
    UI().closePanels();
    closeCoop();
    if (Main.sitting && !Main.repair) cancelSit();
    if (DL.Repair && DL.Repair.isOpen && DL.Repair.isOpen()) {
      var ctx = Main.repair;
      Main.repair = null;
      try { DL.Repair.close(); } catch (e) { console.warn(e); }
      endSeat(ctx && ctx.partner && ctx.partner.id, false);
    } else if (Main.repair) {
      var c2 = Main.repair; Main.repair = null;
      endSeat(c2.partner && c2.partner.id, false);
    }
    if (S().screen === 'result' || S().screen === 'repair') { UI().clearScreen(); DL.set('screen', 'island'); }
    if (Main.riding) { wcall('endRide'); leaveRide(); }
  }

  function friendsOvernight(s, bulbs, other) {
    var w = s.machines.wheel;
    var target = nextBulb();
    if (w.stage === 1) {
      for (var n = 0; n < bulbs; n++) {
        var cand = -1, low = 11;
        w.lines.forEach(function (c, i) { if (c < 10 && c < low && !(target && i === target.line - 1)) { low = c; cand = i; } });
        if (cand < 0) break;
        w.lines[cand] += 1;
        s.bulbNames['wheel:' + (cand + 1) + ':' + w.lines[cand]] = [U.pick(data().rankingPool).name, U.pick(data().rankingPool).name];
      }
      w.progress = w.lines.reduce(function (a, b) { return a + b; }, 0);
    } else if (w.stage < 4) {
      w.progress = Math.min(w.goal - 1, w.progress + bulbs);
    }
    ['coaster', 'harmonia'].forEach(function (k) {
      var m = s.machines[k];
      if (m.stage < 4) m.progress = Math.min(m.goal - 1, m.progress + other);
    });
  }

  function newMorning(s, days) {
    s.day += days;
    s.dateLabel = data().dateLabel(s.day);
    s.player.playsToday = 0;
    s.faultsToday.forEach(function (f) { f.status = 'open'; });
  }

  function runDemo(kind) {
    if (kind === 'reset') return resetAll();
    if (Main.busy) { UI().toast('지금 연출이 끝나면 눌러 주세요'); return Promise.resolve(); }
    // 토벌(12/4): 한 달 뒤 = 섬으로 가서 토벌 완료 · 딜 순위 보상 · 다음 달 예고 (raid-flow.js 8단계)
    if (kind === 'month') { if (DL.RaidFlow) DL.RaidFlow.month(); return Promise.resolve(); }
    if (kind === 'day') {
      closeOpenThings();
      DL.update(function (s) { newMorning(s, 1); friendsOvernight(s, 3, 2); });
      refreshFaultTitles();
      wcall('sync');
      DL.emit('chat:post', { from: 'sign', text: data().sign.morning, kind: 'system' });
      if (DL.Sim) DL.Sim.newDay();
      UI().toast(S().dateLabel + ' 아침이에요', { sub: '오늘의 고장 3개가 새로 올라왔어요 · 밤사이 친구들이 전구 3개를 켰어요', ms: 4200 });
      var w = S().machines.wheel;
      if (w.stage < 4 && w.progress >= w.goal) return completeStage('wheel');
      return Promise.resolve();
    }
    if (kind === 'stage') {
      var wh = S().machines.wheel;
      if (wh.stage >= 4) { UI().toast('관람차를 다 살렸어요', { sub: '시즌 끝을 눌러 보세요' }); return Promise.resolve(); }
      closeOpenThings();
      DL.update(function (s) {
        newMorning(s, 7);
        s.season.week = Math.min(s.season.weeks - 1, s.season.week + 1);
        // 그 주에 아이도 4판쯤 했다고 본다 (예시)
        s.player.contribution += 80;
        s.player.cells += 4 * data().rewards.cellsPerPlay;
        ['coaster', 'harmonia'].forEach(function (k) {
          var m = s.machines[k];
          if (m.stage < 4) m.progress = Math.min(m.goal - 1, m.progress + 18);
        });
      });
      refreshFaultTitles();
      UI().toast('일주일이 지났어요', { sub: '모두가 고친 기록이 쌓여 관람차 ' + wh.stage + '단계가 다 찼어요 (' + S().player.name + '도 4판 · 예시)', ms: 4200 });
      if (DL.Sim) DL.Sim.newDay();
      return completeStage('wheel');
    }
    if (kind === 'season') {
      closeOpenThings();
      var my = ++Main.flow;
      var ok = guard(my);
      Main.busy = true;
      UI().demo.busy(true);
      DL.update(function (s) {
        var left = Math.max(0, s.season.weeks - s.season.week);
        s.player.contribution += 70 * left;
        s.day += 7 * left;
        s.dateLabel = data().dateLabel(s.day);
        s.season.week = s.season.weeks;
      });
      var pre = S().screen === 'island' || S().screen === 'room' ? Promise.resolve() : go('island');
      return pre.then(ok).then(function () {
        UI().show('none');
        wcall('setInput', false);
        DL.set('screen', 'season');
        return UI().showSeason();
      }).then(ok).then(function () {
        var st = S();
        var line = (st.player.records.filter(function (r) { return r.machine === 'wheel' && r.line; })[0] || { line: 3 }).line;
        DL.update(function (s) {
          s.player.inventory = s.player.inventory.filter(function (i) { return i.id !== 'memento-wheel'; });
          s.player.inventory.push({ id: 'memento-wheel', kind: 'memento', name: '관람차 미니어처', desc: s.season.name.replace(' 시즌', '') + ' · ' + s.player.name + particle(s.player.name) + ' 켠 ' + line + '번 줄', placed: true });
          // 매달 1일: 순위(점수 · 고장별 최고 등급)만 처음부터. 섬 · 전구 · 능력치 · 탈것 · 칭호는 그대로(회사 3차 답 5번)
          s.player.contribution = 0;
          s.player.best = {};
          s.season = { name: '2026년 12월 시즌', week: 1, weeks: 4 };
          s.day += 1;
          s.dateLabel = data().dateLabel(s.day);
          s.player.playsToday = 0;
          s.faultsToday.forEach(function (f) { f.status = 'open'; });
        });
        refreshFaultTitles();
        Main.busy = false;
        UI().demo.busy(false);
        return go('room');
      }).then(function () {
        wcall('sync');
        wcall('focus', 'shelf', 1600);
        UI().toast('선반에 관람차 미니어처를 놓았어요', { sub: '12월 시즌 시작 · 순위만 처음부터, 능력치·전구·탈것은 그대로예요', ms: 5000 });
      }).catch(onAbort).catch(function (e) {
        console.error('[Main] 시즌 처리 중 오류', e);
        Main.busy = false; UI().demo.busy(false);
      });
    }
    return Promise.resolve();
  }

  function resetAll() {
    leaveIsland();
    UI().closePanels();
    closeCoop();
    if (DL.Repair && DL.Repair.isOpen && DL.Repair.isOpen()) { try { DL.Repair.close(); } catch (e) { console.warn(e); } }
    if (pagesOpen() && DL.Pages && DL.Pages.close) { try { DL.Pages.close(); } catch (e) { console.warn(e); } }
    if (Main.riding) wcall('endRide');
    Main.repair = null; Main.sitting = null; Main.sitToken = null; Main.riding = false; Main.rideTop = false;
    Main.busy = false; Main.nudged = false;
    if (DL.Sim) DL.Sim.reset();
    DL.resetState();
    UI().reset();
    firstIsland = true;
    wcall('player.stand');
    wcall('sync');
    return go('title');
  }

  /* ───────── 검사·시연용 시작 위치 ───────── */
  function q(name) { var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(location.search); return m ? decodeURIComponent(m[1]) : null; }

  function applyStage(n) {
    n = Math.max(1, Math.min(4, n | 0));
    if (n <= 1) return;
    DL.update(function (s) {
      var w = s.machines.wheel;
      w.stage = n;
      w.progress = n >= 4 ? w.goal : 34;
      w.lines = w.lines.map(function () { return 10; });
      s.season.week = Math.min(s.season.weeks - 1, s.season.week + (n - 1));
      s.day += 7 * (n - 1);
      s.dateLabel = data().dateLabel(s.day);
    });
    refreshFaultTitles();
  }

  function sampleSolve() {
    return {
      faultId: 'wheel-3-10', machine: 'wheel', line: 3, bulb: 10, partner: { id: 'minseo', name: '민서' }, role: 'code',
      seconds: 192, attempts: 3, concepts: ['조도센서', '만약 ~라면', 'LED 방향'], star: 2,
      log: ['1회차 — 코드에서 확인 신호가 멈췄어요', '2회차 — 출력에서 확인 신호가 멈췄어요 (낮에도 켜져요)', '3회차 — 네 칸 모두 확인 신호가 왔어요. 통과'],
      _skipCinema: true
    };
  }

  function route() {
    var screen = q('screen') || 'title';
    var stage = q('stage');
    if (stage) applyStage(parseInt(stage, 10));
    var after = Promise.resolve();
    if (screen === 'dashboard' || screen === 'room' || screen === 'title') after = go(screen);
    else if (screen === 'island') after = go('island');
    else if (screen === 'repair') after = go('island').then(function () {
      // ?screen=repair&fault=harmonia-1&role=circuit — 고장·역할을 골라 바로 연다 (시연 · 시험용)
      var want = q('fault');
      var f = S().faultsToday.filter(function (x) { return x.id === want; })[0];
      var def = want && DL.FAULTS && DL.FAULTS[want];
      if (!f && def) f = { id: want, machine: def.machine, title: def.title, star: def.star, line: def.line, bulb: def.bulb };
      f = f || S().faultsToday[0];
      var role = q('role') === 'circuit' ? 'circuit' : 'code';
      var seat = f.machine + '-seat-' + role;
      Main.sitting = seat;
      wcall('player.sitAt', seat);
      openRepair(f, role, { id: 'minseo', name: '민서' }, seat);
    });
    else if (screen === 'result') after = go('island').then(function () { return onSolvedNoWait(sampleSolve()); });
    else if (screen === 'sit') after = go('island').then(function () {
      // ?screen=sit&seat=wheel-seat-code — 점검대에 바로 앉는다 (서버 시연 · 둘이 접속 시험)
      return (DL.Net ? DL.Net.ready : Promise.resolve(false)).then(function () { sitFlow(q('seat') || 'wheel-seat-code'); });
    });
    else if (screen === 'banner') after = go('island').then(function () {
      var done = parseInt(q('done') || '2', 10);
      applyStage(done + 1);
      wcall('sync');
      DL.set('screen', 'result');
      UI().guide('stage');
      UI().showBanner('wheel', done).then(function () { DL.set('screen', 'island'); UI().guide('island'); });
    });
    else if (screen === 'ride') after = go('island').then(function () { if (S().machines.wheel.stage < 3) applyStage(3); return startRide(); });
    else if (screen === 'season') after = go('island').then(function () { return runDemo('season'); });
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

  // 결과 화면 바로 보기용: 화면이 열린 걸 기다리지 않고 진행
  function onSolvedNoWait(p) { onSolved(p); return Promise.resolve(); }

  /* ───────── 부팅 ───────── */
  function boot() {
    DL.resetState();
    UI().init();
    watchPages();
    DL.on('nav', function (p) { if (p && p.to) go(p.to, p); });
    DL.on('world:hotspot', onHotspot);
    DL.on('world:use', onUse);
    DL.on('world:bulb', onBulb);
    DL.on('world:ride', onRide);
    DL.on('repair:solved', onSolved);
    DL.on('repair:closed', function (p) { if (DL.Flow) DL.Flow.hints.stop(); onRepairClosed(p); });
    DL.on('flow:sit', function (p) { if (p && p.seatId) sitFlow(p.seatId); });
    DL.on('demo', function (p) { if (p && p.kind) runDemo(p.kind); });
    initWorld();
    ready.then(function (okW) { if (okW) ensureRoomControls(); });
    route();
  }

  Main.go = go;
  Main.sitFlow = sitFlow;
  Main.completeStage = completeStage;
  Main.runDemo = runDemo;
  Main.startRide = startRide;
  Main.worldOK = function () { return worldOK; };
  Main.roomControls = function () { return roomCtl; };   // 시험용: 마이룸 조작(카메라 모드 등)

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
