/* sim.js — 가상 친구 연출 (주인: C): 걷기·앉기·채팅·감정표현·다른 고장 해결.
   실제 서비스에선 같은 채널의 진짜 아이들이다. 여기선 컴퓨터가 움직인다. */
(function () {
  'use strict';
  var DL = window.DL;
  var U = DL.util;
  function data() { return DL.data; }
  function W() { return DL.World || null; }

  // World 호출은 늘 감싼다: 없거나 실패해도 흐름은 간다
  function call(path) {
    var args = Array.prototype.slice.call(arguments, 1);
    var w = W();
    if (!w) return Promise.resolve();
    var parts = path.split('.');
    var obj = w, fn;
    for (var i = 0; i < parts.length - 1; i++) { obj = obj && obj[parts[i]]; }
    fn = obj && obj[parts[parts.length - 1]];
    if (typeof fn !== 'function') return Promise.resolve();
    try { return Promise.resolve(fn.apply(obj, args)).catch(function (e) { console.warn('[Sim] ' + path, e); }); }
    catch (e) { console.warn('[Sim] ' + path, e); return Promise.resolve(); }
  }
  function within(p, ms) { return Promise.race([p, U.sleep(ms)]); }

  var timers = [];
  function later(ms, fn) {
    var t = setTimeout(function () { timers.splice(timers.indexOf(t), 1); try { fn(); } catch (e) { console.error('[Sim]', e); } }, ms);
    timers.push(t);
    return t;
  }
  function rand(a, b) { return a + Math.random() * (b - a); }

  var started = false;
  var spawned = {};          // id -> true
  var seatOf = {};           // friendId -> seatId
  var occupant = {};         // seatId -> friendId
  var busy = {};             // friendId -> 'partner' | 'coaster' | 'walk' ...
  var helpOn = {};
  var wanderIdx = 0;
  var lastSpeaker = null;

  function friend(id) { return data().friendById(id); }
  function busyFlow() { return !!(DL.Main && DL.Main.busy); }
  function onIsland() { var s = DL.state.screen; return s === 'island' || s === 'repair' || s === 'result'; }

  function say(id, text, kind) {
    var f = friend(id);
    if (!f || !text) return;
    lastSpeaker = id;
    DL.emit('chat:post', { from: f.name, text: text, kind: kind || 'chat' });
  }
  function emote(id, symbol) { call('bots.emote', id, symbol); }

  function sit(id, seatId) {
    if (seatOf[id]) delete occupant[seatOf[id]];
    seatOf[id] = seatId; occupant[seatId] = id;
    call('bots.sit', id, seatId);
  }
  function stand(id) {
    if (seatOf[id]) { delete occupant[seatOf[id]]; delete seatOf[id]; }
    call('bots.stand', id);
  }
  function setHelp(id, on) { helpOn[id] = !!on; call('bots.setHelp', id, !!on); }
  function walk(id, target) { return call('bots.walkTo', id, target); }

  // 자리를 맡고 걸어가서 앉는다. 늦어도 maxMs 안에는 앉는다.
  function goSit(id, seatId, minMs, maxMs) {
    occupant[seatId] = id;
    var t0 = Date.now();
    return within(walk(id, seatId), maxMs || 9000).then(function () {
      var wait = Math.max(0, (minMs || 0) - (Date.now() - t0));
      return U.sleep(wait);
    }).then(function () { sit(id, seatId); });
  }

  function spawnFriends(ids) {
    var list = ids.filter(function (id) { return !spawned[id]; }).map(function (id) {
      var f = friend(id);
      spawned[id] = true;
      return { id: f.id, name: f.name, color: f.color, spawn: id === 'jiho' ? 'island-spawn' : 'wp-plaza' };
    });
    if (list.length) call('bots.spawn', list);
  }

  /* ───────── 첫 진입 시나리오 ───────── */
  function minseoAsks(again) {
    if (busy.minseo) return;
    // 오늘의 고장에 관람차 고장이 없으면(뽑기가 바뀜) 이 연출은 건너뛴다
    var fault = DL.state.faultsToday.filter(function (f) { return f.machine === 'wheel' && !f.own && f.status !== 'done'; })[0];
    if (!fault) return;
    var seat = 'wheel-seat-circuit';
    if (occupant[seat] && occupant[seat] !== 'minseo') return;
    busy.minseo = 'asking';
    goSit('minseo', seat, again ? 0 : 2800, 6000).then(function () {
      if (busy.minseo !== 'asking') return;
      setHelp('minseo', true);
      DL.emit('chat:post', { from: '민서', text: again ? data().chat.minseoHelpAgain : data().chat.minseoHelp, kind: 'help', machine: 'wheel' });
    });
  }

  function coasterPair() {
    // 오늘 롤러코스터 고장이 없으면 하준·서윤은 그냥 걷는다
    var has = DL.state.faultsToday.some(function (f) { return f.machine === 'coaster'; });
    if (!has) { walk('hajun', 'wp-tree'); walk('seoyun', 'wp-plaza'); return; }
    busy.hajun = busy.seoyun = 'coaster';
    goSit('hajun', 'coaster-seat-circuit', 0, 8000);
    goSit('seoyun', 'coaster-seat-code', 0, 8000);
    later(24000, function () { say('hajun', data().chat.coasterWork[0]); });
    later(46000, function () { say('seoyun', data().chat.coasterWork[1]); });
    later(58000, function () { say('hajun', data().chat.coasterWork[2]); });
    later(70000, coasterDone);
  }

  function coasterDone() {
    if (busyFlow() || DL.state.screen !== 'island' && DL.state.screen !== 'repair') { later(8000, coasterDone); return; }
    var sig = DL.state.machines.coaster.signals;
    var idx = 5;
    if (sig[idx]) { idx = sig.indexOf(0); if (idx < 0) idx = 7; }
    // 아이의 오늘의 고장(2번 신호등)은 남겨 둔다
    var mine = DL.state.faultsToday.filter(function (f) { return f.machine === 'coaster' && f.status !== 'done'; })[0];
    if (mine && idx === (mine.index != null ? mine.index : 1)) { var alt = sig.indexOf(0, idx + 1); idx = alt >= 0 ? alt : idx; }
    DL.update(function (s) {
      var c = s.machines.coaster;
      c.signals[idx] = 1;
      c.progress = Math.min(c.goal - 1, c.progress + 1);
    });
    if (DL.state.screen === 'island') call('lightSignal', { index: idx });
    call('sync');
    DL.emit('chat:post', { from: 'sign', text: data().sign.lit('하준', '서윤', '롤러코스터 ' + (idx + 1) + '번 신호등'), kind: 'system' });
    say('seoyun', data().chat.coasterDone[0]);
    emote('hajun', '👏'); emote('seoyun', '😄');
    later(1800, function () { say('doyun', data().chat.reactSignal[0]); });
    later(2600, function () {
      stand('hajun'); stand('seoyun');
      busy.hajun = busy.seoyun = null;
      walk('hajun', 'wp-tree'); walk('seoyun', 'wp-plaza');
    });
  }

  function doyunWander() {
    var pts = ['wp-plaza', 'wp-tree', 'wp-sign', 'wp-harmonia', 'wp-wheel', 'wp-coaster'];
    if (!busy.doyun) {
      walk('doyun', pts[wanderIdx % pts.length]);
      wanderIdx += 1;
      if (Math.random() < 0.45) later(4200, function () { if (!busy.doyun) emote('doyun', U.pick(data().chat.doyunEmote)); });
    }
    later(rand(9000, 13000), doyunWander);
  }

  function idleChat() {
    var repair = DL.Repair && DL.Repair.isOpen && DL.Repair.isOpen();
    var free = data().friends.filter(function (f) { return spawned[f.id] && busy[f.id] !== 'partner' && f.id !== lastSpeaker; });
    if (free.length && onIsland()) {
      var f = U.pick(free);
      var pool = f.id === 'yerin' ? data().chat.yerin.concat(data().chat.idle) : data().chat.idle;
      say(f.id, U.pick(pool));
    }
    later(repair ? rand(45000, 70000) : rand(20000, 40000), idleChat);
  }

  function onlineDrift() {
    var n = DL.state.online + (Math.random() < 0.5 ? -1 : 1);
    DL.set('online', U.clamp(n, 21, 26));
    later(rand(12000, 18000), onlineDrift);
  }

  function jihoArrives() {
    spawnFriends(['jiho']);
    later(600, function () {
      walk('jiho', 'wp-plaza');
      say('jiho', U.pick(data().chat.jihoArrive));
      emote('jiho', '👋');
    });
  }

  /* ───────── 아이 채팅에 반응 ───────── */
  function onChatSend(p) {
    if (!started || !p || !p.text) return;
    if (DL.Repair && DL.Repair.isOpen && DL.Repair.isOpen()) return;   // 판 안에선 짝 봇(B)이 받는다
    if (Math.random() < 0.2) return;
    var free = data().friends.filter(function (f) { return spawned[f.id] && busy[f.id] !== 'partner'; });
    if (!free.length) return;
    var f = U.pick(free);
    var text = null;
    data().chat.replies.some(function (r) { if (r.re.test(p.text)) { text = U.pick(r.say); return true; } return false; });
    later(rand(1400, 2800), function () { say(f.id, text || U.pick(data().chat.fallbackReply)); });
  }

  // 큰 채팅에 친구 말이 올라오면 3D 말풍선도 띄운다 (sim·짝 봇(B) 모두)
  function onChatPost(p) {
    if (!p || !p.from || p.from === 'me' || p.from === 'sign' || p.from === 'system') return;
    var f = data().friendByName(p.from);
    if (!f || !spawned[f.id]) return;
    if (p.kind === 'emote') { call('bots.emote', f.id, String(p.text).split(' ')[0]); return; }
    if (p.kind && p.kind !== 'chat' && p.kind !== 'quick' && p.kind !== 'help') return;
    call('bots.say', f.id, p.text, 3500);
  }

  /* ───────── 내보내기 ───────── */
  DL.Sim = {
    // 섬에 처음 들어왔을 때 (main이 부름)
    start: function () {
      if (started) return;
      started = true;
      spawnFriends(['minseo', 'hajun', 'seoyun', 'doyun', 'yerin']);
      later(200, function () { minseoAsks(false); });
      later(300, coasterPair);
      later(500, function () { walk('yerin', 'wp-harmonia'); });
      later(2500, doyunWander);
      later(7000, function () { say('doyun', '노을 진짜 예쁘다'); });
      later(rand(20000, 30000), idleChat);
      later(14000, onlineDrift);
      later(40000, jihoArrives);
    },
    started: function () { return started; },

    occupant: function (seatId) { return occupant[seatId] || null; },

    // 아이가 앉은 자리의 짝을 찾는다. 이미 앉은 친구가 있으면 바로, 없으면 4~6초 뒤 걸어와 앉는다.
    callPartner: function (seatId) {
      var parts = seatId.split('-');
      var machine = parts[0];
      var role = parts[2];
      var other = machine + '-seat-' + (role === 'code' ? 'circuit' : 'code');
      var sitting = occupant[other];
      if (sitting) {
        // 이미 앉았거나 그 자리로 가는 중인 친구가 짝이 된다
        busy[sitting] = 'partner';
        setHelp(sitting, false);
        var f0 = friend(sitting);
        var waitSeat = function (left) {
          if (seatOf[sitting] === other || left <= 0) return Promise.resolve();
          return U.sleep(200).then(function () { return waitSeat(left - 200); });
        };
        return waitSeat(7000).then(function () {
          if (seatOf[sitting] !== other) sit(sitting, other);
          return { id: f0.id, name: f0.name };
        });
      }
      var prefer = { wheel: ['minseo', 'doyun', 'jiho'], coaster: ['hajun', 'seoyun', 'doyun'], harmonia: ['yerin', 'jiho', 'doyun'], safari: ['doyun', 'jiho', 'yerin'] }[machine] || [];
      var all = prefer.concat(data().friends.map(function (f) { return f.id; }));
      var pick = null;
      for (var i = 0; i < all.length; i++) {
        var id = all[i];
        if (!busy[id] || busy[id] === 'asking') { pick = id; break; }
      }
      if (!pick) pick = 'doyun';
      if (busy[pick] === 'asking') { setHelp(pick, false); stand(pick); }
      if (!spawned[pick]) spawnFriends([pick]);
      busy[pick] = 'partner';
      occupant[other] = pick;
      var f = friend(pick);
      return U.sleep(rand(1200, 1800)).then(function () {
        say(pick, '내가 갈게!');
        return goSit(pick, other, rand(2800, 4200), 7000);
      }).then(function () { return { id: f.id, name: f.name }; });
    },

    // 판이 끝난 뒤 짝을 놓아준다. solved=false이고 민서가 원래 자리면 그대로 [도와줘].
    release: function (friendId, solved) {
      if (!friendId) return;
      busy[friendId] = null;
      setHelp(friendId, false);
      if (!solved && friendId === 'minseo' && seatOf.minseo === 'wheel-seat-circuit') {
        busy.minseo = 'asking';
        setHelp('minseo', true);
        return;
      }
      later(solved ? 2400 : 600, function () {
        stand(friendId);
        later(400, function () { walk(friendId, U.pick(['wp-plaza', 'wp-tree', 'wp-sign'])); });
      });
    },

    // 아이가 불을 켰을 때 주변 친구들
    celebrate: function (kind, partnerId) {
      var lines = kind === 'signal' ? data().chat.reactSignal : kind === 'note' ? data().chat.reactNote : data().chat.reactLight;
      var others = data().friends.filter(function (f) { return spawned[f.id] && f.id !== partnerId; });
      others.slice(0, 4).forEach(function (f, i) {
        later(300 + i * 260, function () { emote(f.id, i % 2 ? '❤️' : '👏'); });
      });
      if (others.length) later(900, function () { say(U.pick(others).id, lines[0]); });
      if (others.length > 1) later(2600, function () { say(U.pick(others).id, lines[lines.length - 1]); });
    },

    reactStage: function (machine, completed) {
      var pool = completed === 1 ? data().chat.reactStageFirst : completed === 3 ? data().chat.reactStageLast : data().chat.reactStage;
      var fr = data().friends.filter(function (f) { return spawned[f.id]; });
      fr.forEach(function (f, i) { later(400 + i * 200, function () { emote(f.id, i % 2 ? '😮' : '👏'); }); });
      if (fr.length) {
        later(1200, function () { say(U.pick(fr).id, pool[0]); });
        later(3400, function () { say(U.pick(fr).id, pool[1]); });
      }
    },

    // 아이가 낸 고장(친구 출제)을 하준·서윤이 70초쯤 뒤 푼다 (13-4-6). 끝나면 done()
    solveAuthored: function (fault, done) {
      var ms = 70000;
      // 점검대 자리는 아이 몫으로 비워 두고, 둘은 전광판 앞에 모여 푼다
      var free = started && !busy.hajun && !busy.seoyun;
      if (!free) { later(ms, done); return; }
      busy.hajun = busy.seoyun = 'authored';
      later(2000, function () { walk('hajun', 'wp-sign'); walk('seoyun', 'wp-sign'); });
      later(20000, function () { say('hajun', '오늘 친구 출제 고장 우리가 풀어 볼래?'); });
      later(44000, function () { say('seoyun', '단서 보니까 선 하나가 바뀐 것 같아'); });
      later(ms, function () {
        var wait = function () {
          if (busyFlow()) { later(6000, wait); return; }
          emote('hajun', '👏'); emote('seoyun', '😄');
          say('seoyun', '풀었다! 낸 사람 대단하다');
          done();
          later(2400, function () {
            stand('hajun'); stand('seoyun');
            busy.hajun = busy.seoyun = null;
            walk('hajun', 'wp-tree'); walk('seoyun', 'wp-plaza');
          });
        };
        wait();
      });
    },

    // 다음 날: 아침 인사, 민서가 다시 관람차 점검대에서 짝을 찾는다
    newDay: function () {
      if (!started) return;
      var fr = data().friends.filter(function (f) { return spawned[f.id]; });
      if (fr.length) later(1500, function () { say(U.pick(fr).id, U.pick(data().chat.newDay)); });
      if (busy.minseo !== 'partner') {
        if (busy.minseo === 'asking') { busy.minseo = null; }
        later(2500, function () { minseoAsks(true); });
      }
    },

    reset: function () {
      timers.slice().forEach(clearTimeout);
      timers.length = 0;
      Object.keys(spawned).forEach(function (id) { call('bots.remove', id); });
      spawned = {}; seatOf = {}; occupant = {}; busy = {}; helpOn = {};
      wanderIdx = 0; lastSpeaker = null;
      started = false;
    }
  };

  DL.on('chat:send', onChatSend);
  DL.on('chat:post', onChatPost);
})();
