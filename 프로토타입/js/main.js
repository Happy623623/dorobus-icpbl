/* main.js — 부팅과 흐름 연결 (주인: C). 이벤트를 받아 World·Repair·Pages·UI·Sim을 부른다.
   다른 사람 파일이 아직 없으면 건너뛰고(대신 화면), 있으면 계약(SPEC 5·7·9절)대로 부른다.
   검사·시연용 쿼리: ?screen=title|dashboard|room|island|repair|result|banner|ride|season  &stage=1~4  &done=1~3  &panel=R|T|I|faults|stages|menu|help  &demo=day|stage|season */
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
    try { Promise.resolve(w.init(canvas, overlay)).then(ok, fail); }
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

  /* ───────── 화면 이동 (nav) ───────── */
  var firstIsland = true;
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
        if (worldOK) UI().tip('파란 포털로 걸어가면 가상의 섬이에요 · WASD·방향키·클릭 · Space 점프 · Shift 달리기');
        else UI().tip('3D 없이 보는 중이에요', [{ label: '가상의 섬으로', primary: true, onClick: function () { go('island'); } }]);
      });
    }
    if (to === 'island') {
      if (S().screen === 'island' || S().screen === 'repair') {
        if (opts.focus && !repairOpen()) focusOn(opts.focus);
        return Promise.resolve();
      }
      leaveRide();
      return ensureWorld().then(function () {
        DL.set('screen', 'island');
        UI().show('island');
        return within(wcall('show', 'island', opts.focus ? { focus: opts.focus } : undefined), 8000);
      }).then(function () {
        if (S().screen !== 'island') return;
        wcall('setInput', true);
        wcall('sync');
        if (firstIsland) {
          firstIsland = false;
          DL.emit('chat:post', { from: 'sign', text: data().sign.welcome, kind: 'system' });
          setTimeout(flushNews, short(2400));
          if (DL.Sim) DL.Sim.start();
          setTimeout(function () {
            if (S().screen !== 'island' || Main.sitting || Main.busy) return;
            if (U.$('#modal-root') && U.$('#modal-root').childNodes.length) return;   // 창이 열려 있으면 가리지 않는다
            UI().toast('관람차 밑 점검대에서 민서가 짝을 찾고 있어요', { sub: '빈 코드석에 앉으면 함께 고쳐요. 전광판을 누르면 오늘의 고장이 보여요.', ms: 6000 });
          }, short(4200));
        }
        else flushNews();
        if (!worldOK) {
          UI().tip('3D 없이 보는 중이에요', [
            { label: '관람차 코드석에 앉기', primary: true, onClick: function () { sitFlow('wheel-seat-code'); } },
            { label: '오늘의 고장', onClick: function () { UI().openPanel('faults'); } }]);
        }
        if (opts.focus) focusOn(opts.focus);
      });
    }
    return Promise.resolve();
  }

  function focusOn(target) {
    if (!worldOK) {
      if (target === 'wheel' || target === 'coaster' || target === 'harmonia' || target === 'safari') sitFlow(target + '-seat-code');
      return;
    }
    var p = wcall('focus', target, 1600);
    if (target !== 'wheel' && target !== 'coaster' && target !== 'harmonia' && target !== 'safari') return;
    // '가 보기'는 보여 주기만 하지 않고 빈 의자까지 걸어가 앉는다(짝이 있는 쪽 옆자리 먼저)
    p.then(function () { return U.sleep(short(900)); }).then(function () {
      if (S().screen !== 'island' || Main.busy || Main.sitting || Main.riding || repairOpen()) return;
      var occ = function (id) { return DL.Sim && DL.Sim.occupant(id); };
      var code = target + '-seat-code', circ = target + '-seat-circuit';
      // ★1 연습 고장은 혼자 풀리는 손의 자리부터(회로 혼자면 회로석, 아니면 코드석)
      var f = faultForMachine(target);
      var order = f && soloSide(f.id) === 'circuit' ? [circ, code] : [code, circ];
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
    if (h.near) UI().hint({ id: h.id, label: h.label, enabled: h.enabled !== false });
    else if (UI().hintId() === h.id) UI().hint(null);
  }

  function onUse(p) {
    var id = p && p.id;
    if (!id || Main.busy) return;
    var st = S();
    if (id === 'room-portal') { go('island'); return; }
    if (id === 'island-portal') { go('room'); return; }
    if (id === 'room-window') {
      var w = st.machines.wheel;
      var lit = w.stage >= 2 ? 120 : w.lines.reduce(function (a, b) { return a + b; }, 0);
      wcall('focus', 'window', 1400);
      UI().toast('창밖으로 가상의 섬이 보여요', { sub: '관람차 전구 ' + lit + '개가 켜져 있어요 · 친구들이 고칠 때마다 창밖도 같이 바뀌어요' });
      return;
    }
    if (id === 'room-shelf') { UI().openPanel('I'); return; }
    if (id === 'sign') { UI().openPanel('faults'); return; }
    if (id === 'wheel-ride') { startRide(); return; }
    if (id === 'safari-gate') {
      if (st.machines.safari && st.machines.safari.stage >= 1) {
        UI().toast('사파리 도로 카가 열렸어요', { sub: '운전면허 시험장 점검대에 앉으면 도로 카 고장을 고쳐요' });
        wcall('focus', 'safari', 1600);
      } else UI().toast('관람차 3단계가 끝나면 열려요', { sub: '그다음엔 사파리 도로 카를 고쳐요' });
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
    var fault = faultForMachine(machine);
    if (!fault) { UI().toast('이 점검대엔 오늘 고장이 없어요'); return; }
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

    var hasPartner = DL.Sim && DL.Sim.occupant(otherSeat(seatId));
    // 서버가 붙어 있으면 짝은 서버가 찾아 준다(13-4-7). 30초 안에 없으면 가상 친구
    if (netOn() && !hasPartner) {
      Main.waitMatch = { token: token, seatId: seatId, fault: fault, role: role };
      try { DL.Net.send('match:find', { faultId: fault.id, role: role, learned: S().player.learned.slice() }); } catch (e) { console.warn('[Main] match:find', e); }
      UI().tip('같은 고장을 고칠 친구를 찾고 있어요 · 30초 안에 없으면 가상 친구가 와요', [{ label: '일어나기', onClick: function () { cancelSit(); } }]);
      setTimeout(function () {
        if (!Main.waitMatch || Main.waitMatch.token !== token) return;
        Main.waitMatch = null;
        botPartner(seatId, token, fault, role, false);
      }, 30000);
      return;
    }
    botPartner(seatId, token, fault, role, hasPartner);
  }

  function botPartner(seatId, token, fault, role, hasPartner) {
    var machine = seatId.split('-')[0];
    // 연습 고장은 혼자 푸는 판: 앉은 자리와 상관없이 혼자 풀리는 쪽 손을 내가 맡는다(가상 짝일 때만 — 서버 짝은 손을 서버가 맞춘다)
    var side = soloSide(fault.id);
    if (side && side !== role) {
      role = side;
      var sideName = side === 'code' ? '코드' : '회로';
      UI().toast('이번 판은 ' + sideName + ' 칩 하나만 고치면 돼요', { sub: '연습 고장이라 내가 ' + sideName + ' 손을 맡아요 · 칩 하나 바꾸고 준비 → 가상 시험', ms: 5200 });
    }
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

  function cancelSit() {
    Main.waitMatch = null;
    Main.sitToken = null;
    Main.sitting = null;
    DL.set('player.seat', null);
    UI().tip(null);
    wcall('player.stand');
    wcall('setInput', true);
  }

  function openRepair(fault, role, partner, seatId, boardId, board) {
    if (boardId) myBoards[boardId] = true;   // 내 판의 전구는 repair:solved 흐름이 켠다(net:island:bulb와 겹치지 않게)
    Main.repair = { fault: fault, role: role, partner: partner, seatId: seatId, startedAt: Date.now(), boardId: boardId || null };
    DL.set('screen', 'repair');
    UI().setRepairMode(true);
    UI().demo.open(false); // 펼친 시연 도구가 '가상 시험' 버튼을 가리지 않게
    UI().guide('repair');
    wcall('setInput', false);
    if (DL.Repair && DL.Repair.open) {
      var o = { faultId: fault.id, role: role, partner: { id: partner.id, name: partner.name } };
      if (boardId) {
        o.boardId = boardId;
        if (partner.color) o.partner.color = partner.color;
        if (board) { o.state = board.state; o.version = board.version; o.practice = !!board.practice; }
      }
      try { DL.Repair.open(o); }
      catch (e) { console.error('[Main] Repair.open', e); standInRepair(fault, role, partner); }
    } else {
      standInRepair(fault, role, partner);
    }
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
    if (ctx.boardId && DL.Net && DL.Net.send) DL.Net.send('board:leave', { boardId: ctx.boardId });   // 짝에게 board:partner-left, 혼자 남았으면 서버가 이어 하기로 저장
    endSeat(ctx.partner && ctx.partner.id, false);
    if (S().screen === 'repair') DL.set('screen', 'island');
    UI().guide('island');
    wcall('setInput', true);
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

  function titleSnapshot() {
    var recs = S().player.records.filter(function (r) { return !r.practice; });
    var partners = {};
    recs.forEach(function (r) { if (r.partner) partners[r.partner.name] = 1; });
    return {
      'first-light': Math.min(1, recs.length),
      'five-partners': Math.min(5, Object.keys(partners).length),
      'keep-testing': recs.some(function (r) { return r.attempts > 5; }) ? 1 : 0,
      'star-three': recs.some(function (r) { return r.star >= 3; }) ? 1 : 0
    };
  }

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
    var practice = fault.status === 'done';
    var me = st.player;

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
          cinema = within(wcall('lightBulb', { machine: 'wheel', line: target.line, bulb: target.bulb, names: [me.name, partner.name] }), 9000);
        }
      } else if (machine === 'coaster') {
        // B의 signal은 1부터 센다(2번 신호등 = index 1)
        target = { index: nextSignal(p.signal != null ? p.signal - 1 : (fault.index != null ? fault.index : 1)) };
        if (target.index >= 0 && !skip) cinema = within(wcall('lightSignal', { index: target.index }), 6000);
      } else if (machine === 'harmonia') {
        if (!skip) cinema = within(wcall('harmoniaNote'), 7000);
      }
    }
    var codexInfo = null;

    return cinema.then(ok).then(function () {
      var before = titleSnapshot();
      var capOk = !practice && st.player.playsToday < st.player.playsCap;
      var record = {
        id: U.uid(), faultId: fault.id, machine: machine, title: fault.title, star: star,
        partner: { id: partner.id, name: partner.name }, role: p.role || ctx.role || 'code',
        seconds: p.seconds != null ? p.seconds : Math.round((Date.now() - (ctx.startedAt || Date.now())) / 1000),
        attempts: p.attempts || 1,
        concepts: p.concepts && p.concepts.length ? p.concepts : (data().concepts[fault.id] || []),
        log: p.log || p.rounds || p.trials || null,
        notes: p.notes && p.notes.length ? p.notes.slice() : null,
        day: st.day, dateLabel: st.dateLabel, practice: practice,
        line: target && target.line, bulb: target && target.bulb
      };
      var gainedTitle = null;
      DL.update(function (s) {
        var m = s.machines[machine];
        if (!practice) {
          if (machine === 'wheel' && m.stage === 1 && target) {
            m.lines[target.line - 1] = Math.min(10, m.lines[target.line - 1] + 1);
            s.bulbNames['wheel:' + target.line + ':' + target.bulb] = [s.player.name, partner.name];
            m.progress = m.lines.reduce(function (a, b) { return a + b; }, 0);
          } else {
            m.progress = Math.min(m.goal, m.progress + 1);
          }
          if (machine === 'coaster' && target && target.index >= 0) m.signals[target.index] = 1;
          var f = s.faultsToday.filter(function (x) { return x.id === fault.id; })[0];
          if (f) f.status = 'done';
          if (capOk) {
            s.player.cells += data().rewards.cellsPerPlay;
            s.player.contribution += data().rewards.contributionPerStar * star;
            s.player.playsToday += 1;
          }
        }
        s.player.records.push(record);
        codexInfo = codexAdd(s, fault, p.conceptId);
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
        gains: {
          contribution: capOk ? data().rewards.contributionPerStar * star : 0,
          cells: capOk ? data().rewards.cellsPerPlay : 0,
          playsToday: S().player.playsToday, playsCap: S().player.playsCap,
          machineName: m2.name,
          progressText: m2.stage >= 4 ? '완성' : m2.progress + '/' + m2.goal,
          progressSub: machine === 'wheel' && target ? target.line + '번 줄 ' + S().machines.wheel.lines[target.line - 1] + '/10' : m2.stage + '단계 · 모두의 진행',
          title: tShow ? { name: tShow.name, p: snap[tShow.id], goal: tShow.goal, got: !!gainedTitle && gainedTitle.id === tShow.id } : null
        },
        remaining: S().faultsToday.filter(function (f) { return f.status !== 'done' && !f.own; }).length,
        capReached: !practice && S().player.playsToday >= S().player.playsCap,
        mark: fault.mark || null,
        codex: codexInfo,
        canAuthor: !!(DL.flags.authoring && star >= 2 && !fault.own && canAuthorFrom(fault.id))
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
        var nf = S().faultsToday.filter(function (f) { return f.status !== 'done' && !f.own; })[0];
        if (nf) {
          focusOn(nf.machine);
          UI().toast('다음은 ' + nf.title + '이에요', { sub: data().machines[nf.machine].name + ' 점검대 빈자리에 앉으면 짝을 찾아요' });
        }
      } else if (act === 'stages') {
        UI().openPanel('stages');
      } else if (act === 'author') {
        openAuthor(fault.id);
      } else if (act === 'day') {
        return runDemo('day');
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
      'star-three': recs.some(function (r) { return r.star >= 3; }) ? 1 : 0
    };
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
        if (machine === 'wheel' && x.stage >= 4 && s.machines.safari && s.machines.safari.stage < 1) {
          s.machines.safari.stage = 1;
          s.machines.safari.progress = 0;
        }
        if (machine === 'wheel') {
          x.lines = x.lines.map(function () { return 10; });
          for (var l = 1; l <= 12; l++) for (var b = 1; b <= 10; b++) {
            var k = 'wheel:' + l + ':' + b;
            if (!s.bulbNames[k]) s.bulbNames[k] = [U.pick(data().rankingPool).name, U.pick(data().rankingPool).name];
          }
        }
      });
      refreshFaultTitles();
      // 옆으로 잇기 (13-4-5): 관람차를 다 살리면 사파리 도로 카 고장이 바로 오늘의 고장에 들어온다
      if (machine === 'wheel' && from === 3) openSafari();
      wcall('sync');
      var sg = data().stages[machine][from - 1];
      DL.emit('chat:post', { from: 'sign', text: data().sign.stageOpen(sg), kind: 'system' });
      if (DL.Sim) DL.Sim.reactStage(machine, from);
      UI().guide('stage');
      DL.set('screen', 'result');
      return UI().showBanner(machine, from);
    }).then(ok).then(function (act) {
      // 옆으로 잇기 (13-4-5): 관람차를 다 살리면 사파리 도로 카가 열린다
      if (machine === 'wheel' && from === 3) {
        DL.emit('chat:post', { from: 'sign', text: data().unlocks.safari.title + ' · ' + data().unlocks.safari.headline, kind: 'system' });
        return UI().showBanner('safari', 0, data().unlocks.safari).then(function (a2) { return a2 === 'close' ? act : a2; });
      }
      return act;
    }).then(ok).then(function (act) {
      DL.set('screen', 'island');
      UI().guide('island');
      Main.busy = false;
      UI().demo.busy(false);
      wcall('setInput', true);
      if (act === 'ride') return startRide();
      if (act === 'safari') { wcall('focus', 'safari', 1800); UI().toast('사파리 도로 카가 열렸어요', { sub: '운전면허 시험장 점검대에 앉으면 도로 카 고장을 고쳐요' }); }
      if (act === 'window') return go('room').then(function () {
        wcall('focus', 'window', 1600);
        UI().toast('창밖에도 관람차 불빛이 보여요', { sub: '움직이면 다시 방이 보여요 · 창문 앞에서 E를 누르면 또 볼 수 있어요' });
      });
      if (!nextStageMachine()) UI().demo.nudge('season');
    }).catch(onAbort).catch(function (e) {
      console.error('[Main] 단계 처리 중 오류', e);
      Main.busy = false; UI().demo.busy(false);
    });
  }

  // 오늘의 고장 제목을 지금 상태에 맞춘다 (id는 고장 정의 그대로 둔다)
  function refreshFaultTitles() {
    DL.update(function (s) {
      s.faultsToday.forEach(function (f) {
        // 옛 고장 3개만 제목을 지금 상태로 바꾼다. 새 고장·출제는 제목이 곧 고장 설명이다
        var legacy = LEGACY.indexOf(f.id) >= 0;
        if (f.machine === 'wheel') {
          if (s.machines.wheel.stage === 1) {
            var t = nextBulb();
            if (t) { f.line = t.line; f.bulb = t.bulb; if (legacy) f.title = '관람차 ' + t.line + '번 줄 ' + (t.bulb === 10 ? '마지막 전구' : t.bulb + '번째 전구'); }
          } else {
            delete f.line; delete f.bulb;
            if (legacy) f.title = '관람차 점검 · 헐거워진 전구';
          }
        } else if (f.machine === 'coaster') {
          var i = s.machines.coaster.signals.indexOf(0);
          if (i >= 0) { f.index = i; if (legacy) f.title = '롤러코스터 ' + (i + 1) + '번 신호등'; }
          else { delete f.index; if (legacy) f.title = '롤러코스터 신호등 점검'; }
        } else if (f.machine === 'harmonia' && legacy) {
          var played = s.player.records.some(function (r) { return r.machine === 'harmonia' && !r.practice; });
          f.title = played ? '하모니아 음 하나 더' : '하모니아 첫 음';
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

  /* ───────── 고장 찾기 · 오늘의 고장 뽑기 (SPEC 13-4-2) ───────── */
  var LEGACY = ['wheel-3-10', 'coaster-2', 'harmonia-1'];
  function FA() { return DL.FAULTS || {}; }
  function faultDef(id) {
    var F = FA();
    var f = null;
    if (typeof F.get === 'function') { try { f = F.get(id); } catch (e) { f = null; } }
    return f || (Object.prototype.hasOwnProperty.call(F, id) ? F[id] : null) || null;
  }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  // 판 상태를 한 겹으로: {circuit:{…}, code:{…}} 모양이 와도 칸 이름은 하나뿐이라 합친다
  function flat(s) {
    if (!s || typeof s !== 'object') return s;
    if (s.circuit && typeof s.circuit === 'object' && s.code && typeof s.code === 'object') {
      var o = {};
      Object.keys(s.circuit).forEach(function (k) { o[k] = s.circuit[k]; });
      Object.keys(s.code).forEach(function (k) { o[k] = s.code[k]; });
      return o;
    }
    return clone(s);
  }
  // 연습 고장 중 한 손 혼자 풀리는 것이면 그 손('circuit'|'code'), 아니면 null (★2·★3은 늘 null)
  function soloSide(id) {
    var f = faultDef(id);
    if (!f || !f.practice || typeof f.solo !== 'function') return null;
    try {
      var c = !!f.solo('circuit').passes, k = !!f.solo('code').passes;
      return c && !k ? 'circuit' : k && !c ? 'code' : null;
    } catch (e) { return null; }
  }
  // 오늘 이 기계 점검대에서 고칠 고장: 아직 안 고친 것 먼저, 내가 낸 고장은 빼고
  function faultForMachine(machine) {
    var list = S().faultsToday.filter(function (f) { return f.machine === machine && !f.own; });
    return list.filter(function (f) { return f.status !== 'done'; })[0] || list[0] || null;
  }

  function bookByName(name) { return data().conceptBook.filter(function (c) { return c.name === name; })[0] || null; }
  function conceptOf(id, f) {
    f = f || faultDef(id);
    var c = f && f.concept;
    if (c && (c.id || c.name)) {
      var b = (c.id && data().conceptById(c.id)) || bookByName(c.name) || {};
      var card = c.card || {};
      return { id: c.id || b.id, name: c.name || b.name, dimc: c.dimc || b.dimc || '메이킹',
        level: f.level != null && f.level !== 0 ? f.level : (b.level || 0), pic: card.pic || b.pic || 'led', line: card.line || b.line || '' };
    }
    var e = (S().faultsToday || []).filter(function (x) { return x.id === id; })[0];
    var cid = (e && e.conceptId) || data().faultConcept[id] || (f && f.baseId && data().faultConcept[f.baseId]);
    var bk = cid && data().conceptById(cid);
    return bk ? clone(bk) : null;
  }

  function markAt(i, id) {
    var f = faultDef(id);
    if (f && f.author && f.author.kind === 'kid') return '친구 출제';
    return i === 0 ? '복습' : i === 1 ? '미리 보기' : '공방';
  }
  function entryFrom(id, mark) {
    var f = faultDef(id);
    if (!f) return null;
    var c = conceptOf(id, f);
    var a = f.author && f.author.kind === 'kid' ? f.author.name : null;
    var e = { id: id, machine: f.machine, title: f.title, star: f.star || 1, status: 'open', seat: f.machine,
      level: f.level != null && f.level !== 0 ? f.level : (c ? c.level : 0),
      conceptId: c ? c.id : null, conceptName: c ? c.name : null, mark: mark, author: a };
    if (a && a === S().player.name) e.own = true;
    if (f.line) e.line = f.line;
    if (f.bulb) e.bulb = f.bulb;
    if (f.place) e.place = f.place;
    return e;
  }
  // DL.FAULTS.today가 아직 없을 때: 지금 3개 + 출제가 있으면 셋째 칸을 친구 출제로
  function fallbackToday(o) {
    var ids = LEGACY.filter(faultDef);
    var kid = o.pool.filter(function (id) { var f = faultDef(id); return f && f.author && f.author.kind === 'kid'; });
    if (kid.length) ids[2] = kid[kid.length - 1];
    return ids;
  }
  function todayIds() {
    var st = S(), F = FA();
    var opts = { level: st.player.level, learned: st.player.learned.slice(), pool: st.pool.slice() };
    if (typeof F.today === 'function') {
      try {
        var ids = F.today(opts);
        if (ids && ids.length) {
          // B1: id 배열에 .items = [{id, mark, level, conceptId, conceptName, author}]가 붙어 온다
          var items = {};
          (ids.items || []).forEach(function (it) { if (it && it.id) items[it.id] = it; });
          var out = ids.map(function (x) { return typeof x === 'string' ? x : x && x.id; }).filter(function (x) { return x && faultDef(x); });
          out.items = items;
          return out;
        }
      } catch (e) { console.warn('[Main] FAULTS.today', e); }
    }
    return fallbackToday(opts);
  }
  function rollToday() {
    var st = S();
    var before = {};
    (st.faultsToday || []).forEach(function (f) { before[f.id] = f; });
    var list = [];
    var ids = todayIds();
    var items = ids.items || {};
    ids.forEach(function (id, i) {
      if (list.some(function (x) { return x.id === id; })) return;
      var it = items[id] || {};
      var e = entryFrom(id, it.mark || markAt(i, id));
      if (!e) return;
      if (it.level != null && it.level !== 0) e.level = it.level;
      if (it.conceptId) { e.conceptId = it.conceptId; e.conceptName = it.conceptName || e.conceptName; }
      // 같은 날 다시 뽑을 때(레벨을 바꿈) 이미 고친 고장은 그대로 '고쳤어요'
      if (before[id] && before[id].day === st.day) { e.status = before[id].status; if (before[id].solvedBy) e.solvedBy = before[id].solvedBy; }
      e.day = st.day;
      list.push(e);
    });
    // 관람차 점검대는 칩 하나로 풀리는 연습판(<id>-easy)부터 연다(준우 10/25). ★2 판은 그다음으로 그대로 남긴다
    var wi = -1;
    list.forEach(function (x, i) { if (wi < 0 && x.machine === 'wheel' && !x.own) wi = i; });
    var easyId = wi >= 0 ? list[wi].id + '-easy' : null;
    if (easyId && soloSide(easyId) && !list.some(function (x) { return x.id === easyId; })) {
      var ee = entryFrom(easyId, list[wi].mark);
      if (ee) {
        if (before[easyId] && before[easyId].day === st.day) { ee.status = before[easyId].status; if (before[easyId].solvedBy) ee.solvedBy = before[easyId].solvedBy; }
        ee.day = st.day;
        list.splice(wi, 0, ee);
      }
    }
    // 새로 열린 기계(사파리)는 오늘의 고장에 늘 하나 뜬다
    var sf = st.machines.safari;
    if (sf && sf.stage >= 1 && sf.stage < 4 && !list.some(function (x) { return x.machine === 'safari'; })) {
      var sid = addSafariFault();
      var se = sid && entryFrom(sid, ((conceptOf(sid) || {}).level || 0) > st.player.level ? '미리 보기' : '공방');
      if (se) { se.day = st.day; if (before[sid] && before[sid].day === st.day) se.status = before[sid].status; list.push(se); }
    }
    if (!list.length) return;
    var used = list.map(function (x) { return x.id; });
    DL.update(function (s) {
      s.faultsToday = list;
      // 오늘 판에 오른 출제는 후보에서 뺀다(같은 출제가 매일 다시 뜨지 않게). 기계 고장은 남긴다
      s.pool = s.pool.filter(function (id) { var f = faultDef(id); return !(used.indexOf(id) >= 0 && f && f.author && f.author.kind === 'kid'); });
    });
    refreshFaultTitles();
  }

  /* ───────── 개념 도감 (13-4-4) ───────── */
  function codexAdd(s, fault, conceptId) {
    var c = conceptOf(fault.id);
    if (conceptId && (!c || c.id !== conceptId) && data().conceptById(conceptId)) c = clone(data().conceptById(conceptId));
    if (!c || !c.id) return null;
    var cx = s.player.codex;
    var e = cx[c.id];
    if (!e) {
      e = cx[c.id] = { count: 0, first: data().shortDate(s.day), mark: fault.mark || null,
        name: c.name, dimc: c.dimc, level: c.level, pic: c.pic, line: c.line };
    }
    e.count += 1;
    if (fault.mark === '복습' || fault.mark === '미리 보기') e.mark = fault.mark;
    return { id: c.id, name: e.name, count: e.count, isNew: e.count === 1 };
  }

  /* ───────── 옆으로 잇기 (13-4-5) ───────── */
  function nextStageMachine() {
    var m = S().machines;
    return data().machineOrder.filter(function (k) { return m[k] && m[k].stage >= 1 && m[k].stage < 4; })[0] || null;
  }
  function rawFault(id) {
    var D = DL.FAULT_DATA, arr = (D && D.faults) || [];
    var r = arr.filter(function (x) { return x && x.id === id; })[0];
    if (r) return r;
    var F = FA();
    if (typeof F.list === 'function') {
      try { r = (F.list() || []).filter(function (x) { return x && x.id === id; })[0]; } catch (e) { r = null; }
    }
    return r || null;
  }
  // 판정 객체를 빌려 새 고장을 단다 (B1의 register가 없을 때만 쓰는 대체)
  function runtimeFault(base, o) {
    if (!base) return null;
    var nf = Object.create(base);
    Object.keys(o).forEach(function (k) { if (k !== 'initial' && k !== 'solved') nf[k] = o[k]; });
    if (o.initial) {
      var init = clone(o.initial), solved = clone(o.solved);
      nf.initial = init;
      nf.fresh = function () { return clone(init); };
      if (solved) {
        var set = {};
        Object.keys(solved).forEach(function (k) { if (JSON.stringify(solved[k]) !== JSON.stringify(init[k])) set[k] = solved[k]; });
        nf.solutions = [{ id: 'back', label: '원래대로', set: set }];
        nf.answers = nf.solutions;
        nf.solve = function () { return clone(solved); };
      }
      nf.solo = function (role) { return localSolo(nf, init, role); };
    }
    FA()[o.id] = nf;
    return nf;
  }
  function addSafariFault() {
    var id = 'safari-stop';
    if (faultDef(id)) return id;
    var over = { id: id, machine: 'safari', place: '운전면허 시험장', title: '도로 카가 STOP 앞에서 안 멈춰요',
      cause: '도로 카 앞 센서 선을 다시 꽂다가 잘못 연결된 곳이 생겼어요.' };
    var F = FA();
    var raw = rawFault('coaster-train-signal');
    if (raw && typeof F.register === 'function') {
      try {
        var j = clone(raw);
        Object.keys(over).forEach(function (k) { j[k] = over[k]; });
        F.register(j);
        if (faultDef(id)) return id;
      } catch (e) { console.warn('[Main] FAULTS.register', e); }
    }
    return runtimeFault(faultDef('coaster-train-signal') || faultDef('coaster-2'), over) ? id : null;
  }
  function openSafari() {
    var id = addSafariFault();
    DL.update(function (s) {
      if (s.machines.safari.stage < 1) { s.machines.safari.stage = 1; s.machines.safari.progress = 0; }
      if (id && s.pool.indexOf(id) < 0) s.pool.push(id);
    });
    rollToday();
    wcall('sync');
  }

  /* ───────── 고장 내기 · 출제 (13-4-6) ───────── */
  var KEY_LABEL = {
    wirePin: '신호선 핀', gndWire: 'GND 선', partFlip: '부품 방향', resistor: '저항',
    modePin: 'pinMode 핀', mode: '핀 모드', cmd: '명령', writePin: '출력 핀', level: 'HIGH/LOW', freq: '주파수',
    sensorPin: '센서 선 핀', ledPin: 'LED 선 핀', buzzerPin: '부저 선 핀', readPin: '읽는 핀', cmp: '비교',
    threshold: '기준 값', outPin: '내보내는 핀', onAct: '그러면', offAct: '아니면', when: '감지 조건', dist: '거리', note: '음'
  };
  function valText(f, k, v) {
    // 회로 칸 둘은 칩 글이 없으니 아이 말로 먼저
    if (k === 'partFlip') return v ? '거꾸로' : '바로';
    if (k === 'gndWire') return v ? 'GND' : '빠짐';
    if (typeof f.chipText === 'function') { try { var t = f.chipText(k, v); if (t != null) return String(t); } catch (e) { /* 아래로 */ } }
    if (k === 'resistor') return FA().resLabel ? FA().resLabel(v) : v + 'Ω';
    if (k === 'freq' || k === 'note') { var nn = (FA().NOTE_NAMES || {})[v]; return nn ? nn + '(' + v + ')' : v + 'Hz'; }
    if (k === 'cmp') return v === '<' ? '보다 작으면' : v === '>' ? '보다 크면' : String(v);
    return v == null ? '없음' : String(v);
  }
  function ownerOf(f, k) {
    if (f.owners && f.owners[k]) return f.owners[k];
    if (FA().OWNERS && FA().OWNERS[k]) return FA().OWNERS[k];
    if (f.editable && f.editable.circuit && Object.prototype.hasOwnProperty.call(f.editable.circuit, k)) return 'circuit';
    return /^(wirePin|gndWire|partFlip|resistor|sensorPin|ledPin|buzzerPin)$/.test(k) ? 'circuit' : 'code';
  }
  function solvedOf(f) { try { return f && typeof f.solve === 'function' ? flat(f.solve(0)) : null; } catch (e) { return null; } }
  function allOk(f, s) {
    try {
      if (typeof f.checks === 'function') { var c = f.checks(s); return !!(c && c.length && c.every(Boolean)); }
      if (typeof f.run === 'function') { var r = f.run(s); return !!(r && r.pass); }
    } catch (e) { /* 판정 실패 = 통과 아님 */ }
    return false;
  }
  // 한 사람이 자기 쪽만 만져서 통과할 수 있나 (faults.js solo와 같은 일, 시작 상태를 받는다)
  function localSolo(f, start, role) {
    if (!f || !f.options) return { role: role, passes: false };
    var keys = Object.keys(f.options).filter(function (k) { return ownerOf(f, k) === role; });
    var passes = false, count = 0;
    (function walk(i, s) {
      if (passes || count > 20000) return;
      if (i === keys.length) { count++; if (allOk(f, s)) passes = true; return; }
      f.options[keys[i]].forEach(function (v) { var n = clone(s); n[keys[i]] = v; walk(i + 1, n); });
    })(0, clone(start));
    return { role: role, passes: passes, states: count };
  }
  function canAuthorFrom(id) {
    var f = faultDef(id);
    return !!(f && f.options && solvedOf(f));
  }
  function authorKeys(f, solved) {
    return Object.keys(f.options).map(function (k) {
      return { key: k, side: ownerOf(f, k), label: KEY_LABEL[k] || k, now: solved[k], nowText: valText(f, k, solved[k]),
        options: f.options[k].filter(function (v) { return JSON.stringify(v) !== JSON.stringify(solved[k]); })
          .map(function (v) { return { v: v, text: valText(f, k, v) }; }) };
    }).filter(function (x) { return x.options.length; });
  }
  function openAuthor(faultId) {
    var f = faultDef(faultId);
    var solved = solvedOf(f);
    if (!f || !f.options || !solved) { UI().toast('이 판으로는 아직 고장을 낼 수 없어요'); return; }
    var entry = S().faultsToday.filter(function (x) { return x.id === faultId; })[0];
    UI().openAuthor({
      title: (entry && entry.title) || f.title,
      machineName: (data().machines[f.machine] || {}).name || '',
      keys: authorKeys(f, solved),
      clues: data().clues,
      submit: function (pick) { return submitAuthor(f, solved, pick, { kind: 'kid', name: S().player.name }); }
    });
  }
  function particle2(word) {
    var ch = String(word).charCodeAt(String(word).length - 1);
    if (ch < 0xAC00 || ch > 0xD7A3) return '는';
    return ((ch - 0xAC00) % 28) ? '은' : '는';
  }
  function checkWords(text) {
    if (UI().mask(text) !== text) return '전화번호나 아이디는 쓸 수 없어요';
    var bad = data().blockedWords.filter(function (w) { return text.indexOf(w) >= 0; })[0];
    if (bad) return "'" + bad + "'" + particle2(bad) + ' 섬 이야기에 쓰지 않는 말이에요. 다른 말로 써 줘요';
    return null;
  }
  function submitAuthor(f, solved, pick, author) {
    var text = String(pick.text || '').trim().slice(0, 40);
    var bad = checkWords(text);
    if (bad) return { error: 'words', msg: bad };
    if (!pick.breaks || !pick.breaks.length) return { error: 'empty', msg: '망가뜨릴 칸을 하나 골라요' };
    if (!pick.clue) return { error: 'empty', msg: '단서를 하나 골라요' };
    var broken = clone(solved);
    pick.breaks.forEach(function (b) { broken[b.key] = b.value; });
    if (localSolo(f, broken, 'circuit').passes || localSolo(f, broken, 'code').passes) {
      return { error: 'solo', msg: '한쪽만 망가뜨리면 혼자 풀려요. 다른 쪽도 하나 골라요' };
    }
    var id = createAuthored(f, solved, broken, pick.breaks, pick.clue, text, author);
    if (id === 'solo') return { error: 'solo', msg: '한쪽만 망가뜨리면 혼자 풀려요. 다른 쪽도 하나 골라요' };
    if (!id) return { error: 'fail', msg: '지금은 접수하지 못했어요. 다른 칸으로 해 볼래요?' };
    DL.update(function (s) {
      if (s.pool.indexOf(id) < 0) s.pool.push(id);
      if (author.name === s.player.name) s.player.authored.push(id);
    });
    if (author.name === S().player.name) UI().toast('내일 전광판에 올라가요', { sub: '친구가 풀면 기여도 +10과 소식 한 줄이 와요' });
    return { ok: true, id: id };
  }
  function createAuthored(base, solved, broken, breaks, clue, text, author) {
    var F = FA();
    var mname = (data().machines[base.machine] || {}).name || '';
    var id = 'kid-' + base.id + '-' + U.uid();
    var title = author.name + particle(author.name) + ' 낸 고장 · ' + mname;
    var cause = clue + (text ? ' · ' + text : '');
    if (typeof F.fromAuthor === 'function' && typeof F.register === 'function') {
      try {
        var b0 = breaks[0];
        var req = breaks.length > 1
          ? { baseId: base.id, breaks: breaks.map(function (b) { return { side: b.side, key: b.key, value: b.value }; }), clue: cause, author: author }
          : { baseId: base.id, breakSide: b0.side, breakKey: b0.key, breakValue: b0.value, clue: cause, author: author };
        var json = F.fromAuthor(req);
        if (json && json.error === 'solo') return 'solo';
        if (json && !json.error) {
          json.title = title; json.cause = cause; json.author = author;
          if (!json.id) json.id = id;
          F.register(json);
          if (faultDef(json.id)) return json.id;
        }
      } catch (e) { console.warn('[Main] FAULTS.fromAuthor', e); }
    }
    var nf = runtimeFault(base, { id: id, baseId: base.id, title: title, cause: cause, author: author, star: Math.max(2, base.star || 2),
      practice: false, legacy: false, source: 'kid', initial: broken, solved: solved });
    return nf ? id : null;
  }
  // 칸 두 개(회로 하나 · 코드 하나)를 골라 혼자 못 푸는 고장을 자동으로 만든다 (시연 · 가상 친구 출제)
  function autoAuthor(name) {
    var bases = ['wheel-night-light', 'wheel-3-10', 'harmonia-first-note', 'harmonia-1'].map(faultDef).filter(function (f) { return f && f.options && solvedOf(f); });
    var base = bases[0];
    if (!base) return null;
    var solved = solvedOf(base);
    var ks = authorKeys(base, solved);
    var circ = ks.filter(function (k) { return k.side === 'circuit'; }), code = ks.filter(function (k) { return k.side === 'code'; });
    var tries = 0;
    for (var i = 0; i < circ.length; i++) for (var j = 0; j < code.length; j++) {
      if (++tries > 30) return null;
      var a = circ[i], b = code[j];
      var brk = [{ key: a.key, side: 'circuit', value: a.options[0].v }, { key: b.key, side: 'code', value: b.options[0].v }];
      var r = submitAuthor(base, solved, { breaks: brk, clue: U.pick(data().clues), text: '' }, { kind: 'kid', name: name });
      if (r.ok) return r.id;
    }
    return null;
  }
  function demoAuthor() {
    if (!DL.flags.authoring) { UI().toast('출제가 꺼져 있어요'); return Promise.resolve(); }
    var id = autoAuthor(S().player.name);
    if (!id) { UI().toast('지금은 고장을 낼 판이 없어요'); return Promise.resolve(); }
    UI().toast(S().player.name + particle(S().player.name) + ' 낸 고장이 접수됐어요', { sub: '내일 전광판에 올라가요 · 시연 도구의 다음 날을 눌러 보세요', ms: 4200 });
    return Promise.resolve();
  }
  // 오늘 뜬 내 출제를 하준·서윤이 70초쯤 뒤 푼다 (가상 친구)
  function scheduleFriendSolve() {
    clearTimeout(Main.friendSolveTimer);
    var mine = S().faultsToday.filter(function (f) { return f.own && f.status !== 'done'; })[0];
    if (!mine) return;
    var fid = mine.id;
    var done = function () {
      var e = S().faultsToday.filter(function (f) { return f.id === fid; })[0];
      if (!e || e.status === 'done') return;
      var me = S().player.name;
      var line = '하준·서윤이 ' + me + particle(me) + ' 낸 고장을 풀었어요';
      DL.update(function (s) {
        var x = s.faultsToday.filter(function (f) { return f.id === fid; })[0];
        if (x) { x.status = 'done'; x.solvedBy = ['하준', '서윤']; }
        s.player.contribution += 10;
        s.player.newsQueue = (s.player.newsQueue || []).concat([line]);
        s.news = (s.news || []).concat([line]);
        var w = s.machines.wheel;
        if (e.machine === 'wheel' && w.stage === 1) {
          // 아이 몫(곧 다 켜질 줄)은 남기고 가장 덜 켜진 줄에 켠다
          var keep = nextBulb(), li = -1, low = 11;
          w.lines.forEach(function (c, i) { if (c < 10 && c < low && !(keep && i === keep.line - 1)) { low = c; li = i; } });
          if (li >= 0) {
            w.lines[li] += 1;
            s.bulbNames['wheel:' + (li + 1) + ':' + w.lines[li]] = ['하준', '서윤', me];
            w.progress = w.lines.reduce(function (a, b) { return a + b; }, 0);
          }
        } else if (s.machines[e.machine] && s.machines[e.machine].stage < 4) {
          var m = s.machines[e.machine]; m.progress = Math.min(m.goal - 1, m.progress + 1);
        }
      });
      refreshFaultTitles();
      wcall('sync');
      DL.emit('chat:post', { from: 'sign', text: line, kind: 'system' });
      if (S().screen === 'island' || S().screen === 'room' || S().screen === 'dashboard') {
        UI().toast(line, { sub: '기여도 +10 · 전구에 이름 셋(하준 · 서윤 · ' + me + ')이 새겨졌어요' });
      }
    };
    if (DL.Sim && DL.Sim.solveAuthored) { try { DL.Sim.solveAuthored(mine, done); return; } catch (e) { console.warn('[Main] Sim.solveAuthored', e); } }
    Main.friendSolveTimer = setTimeout(done, 70000);
  }

  /* ───────── 밤사이 소식 (13-4-3) ───────── */
  var newsDay = 0;
  function buildNews(bulbs, friendNews) {
    var st = S();
    var lines = [];
    var people = 18 + Math.floor(Math.random() * 9);
    lines.push(data().sign.newsBulbs(people, bulbs));
    (st.player.newsQueue || []).forEach(function (l) { lines.push(l); });
    if (friendNews) lines.push(friendNews);
    var k = nextStageMachine();
    if (k) {
      var m = st.machines[k];
      lines.push('이번 주 ' + m.name + ' ' + (m.stage >= 3 ? '완성' : (m.stage + 1) + '단계') + '까지 ' + Math.max(0, m.goal - m.progress) + '개 남았어요');
    }
    return lines;
  }
  function flushNews() {
    var st = S();
    if (!st.news || !st.news.length || newsDay === st.day) return;
    if (st.screen !== 'island') return;
    newsDay = st.day;
    st.news.slice(0, 4).forEach(function (t, i) {
      setTimeout(function () { DL.emit('chat:post', { from: 'sign', kind: 'news', text: t }); }, i * short(2200));
    });
  }

  /* ───────── 서버 (13-4-7) ───────── */
  var myBoards = {};
  function netOn() { return !!(DL.Net && DL.flags.net && S().net && S().net.connected); }
  function initNet() {
    DL.on('net:status', function (p) {
      p = p || {};
      DL.update(function (s) {
        s.net = { connected: !!p.connected };
        if (p.connected && typeof p.online === 'number') s.online = p.online;
      });
    });
    DL.on('net:match:found', function (p) {
      p = p || {};
      var w = Main.waitMatch;
      if (!w || Main.sitToken !== w.token) return;
      Main.waitMatch = null;
      UI().tip(null);
      var partner = p.partner && (p.partner.name || p.partner.id) ? { id: p.partner.id || 'net', name: p.partner.name || '친구', color: p.partner.color } : { id: 'net', name: '친구' };
      openRepair(w.fault, p.role || w.role, partner, w.seatId, p.boardId, { state: p.state, version: p.version, practice: p.practice });
    });
    // 남의 판에서 켜진 전구: 내 판이 아니면 섬 상태에 놓고 전광판 소식 한 줄 (내 판은 repair:solved가 켠다)
    DL.on('net:island:bulb', function (p) {
      p = p || {};
      if (!p.machine || (p.boardId && myBoards[p.boardId])) return;
      var names = Array.isArray(p.names) ? p.names : [];
      DL.update(function (s) {
        var m = s.machines && s.machines[p.machine];
        if (!m) return;
        if (p.machine === 'wheel' && p.line && p.bulb && Array.isArray(m.lines)) {
          m.lines[p.line - 1] = Math.min(10, Math.max(m.lines[p.line - 1] || 0, p.bulb));
          s.bulbNames = s.bulbNames || {};
          s.bulbNames['wheel:' + p.line + ':' + p.bulb] = names;
          m.progress = m.lines.reduce(function (a, b) { return a + b; }, 0);
        } else {
          if (p.machine === 'coaster' && p.signal && Array.isArray(m.signals)) m.signals[p.signal - 1] = 1;
          if (typeof m.progress === 'number' && typeof m.goal === 'number') m.progress = Math.min(m.goal, m.progress + 1);
        }
      });
      wcall('sync');
      var mname = (data().machines[p.machine] && data().machines[p.machine].name) || p.machine;
      var who = names.length ? names.join(' · ') + particle(names[names.length - 1]) + ' ' : '';
      DL.emit('chat:post', { from: 'sign', kind: 'news', text: who + mname + (p.line ? ' ' + p.line + '번 줄' : '') + ' 전구를 켰어요' });
    });
    if (!(DL.Net && DL.flags.net && typeof DL.Net.connect === 'function')) return;
    try { DL.Net.connect(); } catch (e) { console.warn('[Main] Net.connect', e); }
  }

  function dumpState() {
    var st = S();
    console.log('[DUMP] ' + JSON.stringify({
      day: st.day, screen: st.screen, level: st.player.level, learned: st.player.learned,
      today: st.faultsToday.map(function (f) { return [f.id, f.machine, f.mark, f.status, f.title, f.conceptName, f.level]; }),
      pool: st.pool, authored: st.player.authored, news: st.news, codex: st.player.codex,
      safari: st.machines.safari, wheel: [st.machines.wheel.stage, st.machines.wheel.progress],
      contribution: st.player.contribution, net: st.net
    }));
  }

  /* ───────── 시연 도구 ───────── */
  function closeOpenThings() {
    UI().closePanels();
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
    if (kind === 'author') return demoAuthor();
    if (kind === 'day') {
      closeOpenThings();
      var bulbs = 3;
      DL.update(function (s) { newMorning(s, 1); friendsOvernight(s, bulbs, 2); });
      // 내 출제가 없으면 가상 친구 하나가 밤사이 고장을 낸다(친구 출제 칸이 비지 않게, 예시)
      var friendNews = null;
      var mineWaiting = S().pool.some(function (id) { var f = faultDef(id); return f && f.author && f.author.kind === 'kid' && f.author.name === S().player.name; });
      if (!mineWaiting && DL.flags.authoring) {
        var who = U.pick(['민서', '예린', '도윤']);
        if (autoAuthor(who)) friendNews = who + particle(who) + ' 고장을 하나 냈어요. 오늘의 고장에 올라왔어요';
      }
      rollToday();
      var newsLines = buildNews(bulbs, friendNews);
      DL.update(function (s) { s.news = newsLines; s.player.newsQueue = []; });
      newsDay = 0;
      refreshFaultTitles();
      wcall('sync');
      DL.emit('chat:post', { from: 'sign', text: data().sign.morning, kind: 'system' });
      if (S().screen === 'island') setTimeout(flushNews, short(1600));
      if (DL.Sim) DL.Sim.newDay();
      scheduleFriendSolve();
      UI().toast(S().dateLabel + ' 아침이에요', { sub: '오늘의 고장 3개를 새로 뽑았어요 · ' + newsLines[0], ms: 4200 });
      var nm = nextStageMachine();
      if (nm) { var mm = S().machines[nm]; if (mm.progress >= mm.goal) return completeStage(nm); }
      return Promise.resolve();
    }
    if (kind === 'stage') {
      var tk = nextStageMachine();
      if (!tk) { UI().toast('네 기계를 다 살렸어요', { sub: '시즌 끝을 눌러 보세요' }); return Promise.resolve(); }
      var wh = S().machines[tk];
      closeOpenThings();
      DL.update(function (s) {
        newMorning(s, 7);
        s.season.week = Math.min(s.season.weeks - 1, s.season.week + 1);
        // 그 주에 아이도 4판쯤 했다고 본다 (예시)
        s.player.contribution += 80;
        s.player.cells += 4 * data().rewards.cellsPerPlay;
        data().machineOrder.forEach(function (k) {
          var m = s.machines[k];
          if (k !== tk && m && m.stage >= 1 && m.stage < 4) m.progress = Math.min(m.goal - 1, m.progress + 18);
        });
      });
      rollToday();
      refreshFaultTitles();
      UI().toast('일주일이 지났어요', { sub: '모두가 고친 기록이 쌓여 ' + wh.name + ' ' + wh.stage + '단계가 다 찼어요 (' + S().player.name + '도 4판 · 예시)', ms: 4200 });
      if (DL.Sim) DL.Sim.newDay();
      return completeStage(tk);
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
          s.player.inventory.push({ id: 'memento-wheel', kind: 'memento', name: '관람차 미니어처', desc: s.season.name.replace(' 시즌', '') + ' · ' + s.player.name + '이 켠 ' + line + '번 줄', placed: true });
          s.player.contribution = 0;
          s.season = { name: '2026 겨울 시즌', week: 1, weeks: 12 };
          s.day += 1;
          s.dateLabel = data().dateLabel(s.day);
          s.player.playsToday = 0;
          s.faultsToday.forEach(function (f) { f.status = 'open'; });
        });
        rollToday();
        refreshFaultTitles();
        Main.busy = false;
        UI().demo.busy(false);
        return go('room');
      }).then(function () {
        wcall('sync');
        wcall('focus', 'shelf', 1600);
        UI().toast('선반에 관람차 미니어처를 놓았어요', { sub: '밤이면 불이 켜져요 · 기여도·순위는 새 시즌에 처음부터예요', ms: 5000 });
      }).catch(onAbort).catch(function (e) {
        console.error('[Main] 시즌 처리 중 오류', e);
        Main.busy = false; UI().demo.busy(false);
      });
    }
    return Promise.resolve();
  }

  function resetAll() {
    UI().closePanels();
    if (DL.Repair && DL.Repair.isOpen && DL.Repair.isOpen()) { try { DL.Repair.close(); } catch (e) { console.warn(e); } }
    if (pagesOpen() && DL.Pages && DL.Pages.close) { try { DL.Pages.close(); } catch (e) { console.warn(e); } }
    if (Main.riding) wcall('endRide');
    Main.repair = null; Main.sitting = null; Main.sitToken = null; Main.riding = false; Main.rideTop = false;
    Main.busy = false; Main.nudged = false; Main.waitMatch = null;
    clearTimeout(Main.friendSolveTimer);
    if (DL.Sim) DL.Sim.reset();
    DL.resetState();
    rollToday();
    newsDay = 0;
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
    if (n >= 4) openSafari();   // ?stage=4로 열어도 사파리 도로 카는 열려 있어야 한다
    refreshFaultTitles();
  }

  function sampleSolve() {
    return {
      faultId: 'wheel-3-10', machine: 'wheel', line: 3, bulb: 10, partner: { id: 'minseo', name: '민서' }, role: 'code',
      seconds: 192, attempts: 3, concepts: ['디지털 출력', '핀 번호 맞추기', 'LED 방향'], star: 2,
      log: ['1회차 — 코드에서 확인 신호가 멈췄어요 (pinMode와 digitalWrite 핀이 달라요)', '2회차 — 부품에서 확인 신호가 멈췄어요 (LED가 거꾸로)', '3회차 — 네 칸 모두 초록 · 통과'],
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
      var f = S().faultsToday[0];
      Main.sitting = 'wheel-seat-code';
      wcall('player.sitAt', 'wheel-seat-code');
      openRepair(f, 'code', { id: 'minseo', name: '민서' }, 'wheel-seat-code');
    });
    else if (screen === 'result') after = go('island').then(function () { return onSolvedNoWait(sampleSolve()); });
    else if (screen === 'banner') after = go('island').then(function () {
      var done = parseInt(q('done') || '2', 10);
      if (q('machine') === 'safari') {
        applyStage(4); openSafari(); wcall('sync');
        DL.set('screen', 'result');
        UI().showBanner('safari', 0, data().unlocks.safari).then(function () { DL.set('screen', 'island'); });
        return;
      }
      applyStage(done + 1);
      wcall('sync');
      DL.set('screen', 'result');
      UI().guide('stage');
      UI().showBanner('wheel', done).then(function () { DL.set('screen', 'island'); UI().guide('island'); });
    });
    else if (screen === 'ride') after = go('island').then(function () { if (S().machines.wheel.stage < 3) applyStage(3); return startRide(); });
    else if (screen === 'season') after = go('island').then(function () { return runDemo('season'); });
    else if (screen === 'author') after = go('island').then(function () {
      var f = S().faultsToday.filter(function (x) { return x.star >= 2 && canAuthorFrom(x.id); })[0];
      if (f) setTimeout(function () { openAuthor(f.id); }, 300);
    });
    else after = go('title');

    after.then(function () {
      var panel = q('panel');
      if (panel) setTimeout(function () { UI().openPanel(panel); }, 300);
      var demoKind = q('demo');
      // 여러 개는 쉼표로 차례로: ?demo=author,day
      if (demoKind) demoKind.split(',').forEach(function (k, i) { setTimeout(function () { runDemo(k); }, 600 + i * 900); });
      var dump = q('dump');
      if (dump) setTimeout(dumpState, parseInt(dump, 10) || 3000);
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
    DL.on('repair:closed', onRepairClosed);
    DL.on('demo', function (p) { if (p && p.kind) runDemo(p.kind); });
    DL.on('repair:card-seen', function (p) {
      var id = p && p.conceptId;
      if (!id || S().player.seenCards.indexOf(id) >= 0) return;
      S().player.seenCards.push(id);    // 조용히 기록만 (토스트·다시 그리기 없음)
    });
    rollToday();
    initNet();
    initWorld();
    route();
  }

  Main.go = go;
  Main.rollToday = rollToday;
  Main.openAuthor = openAuthor;
  Main.faultDef = faultDef;
  Main.conceptOf = conceptOf;
  Main.sitFlow = sitFlow;
  Main.completeStage = completeStage;
  Main.runDemo = runDemo;
  Main.startRide = startRide;
  Main.worldOK = function () { return worldOK; };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
