/* net.js — 서버(server/index.mjs)에 붙어 진짜 친구와 고친다 (기획/20 2·3단계). 주인: C
   - http(s) 로 열렸고 서버가 /socket.io/socket.io.js 를 주면 붙는다. file:// 시안(dist)은 지금처럼 가상 친구와 혼자 — 이 파일이 아무것도 안 한다.
   - ?online=0 이면 붙지 않는다. ?name=지안 으로 이름을 정한다(탭마다 다른 아이: 토큰은 sessionStorage).
   - 판 하나는 DL.Net.session(m) 이 만든 어댑터로 repair.js 에 넘긴다: send(이벤트, 값) · on(이벤트, fn) — 그 판의 이벤트만.
   서버가 판의 주인이다. 화면은 의도만 보내고, 서버가 보낸 바뀜(patch)으로 그린다. */
(function () {
  'use strict';

  var DL = window.DL = window.DL || {};
  var Net = DL.Net = { online: false, me: null, channel: null, sock: null };
  var NAMES = ['지안', '민서', '하준', '서윤', '도윤', '예린', '지호', '유나', '시우', '하린'];

  function q(k) { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } }
  function store(k, v) {
    try {
      if (v === undefined) return sessionStorage.getItem(k);
      sessionStorage.setItem(k, v);
    } catch (e) { /* 개인정보 보호 창 등 */ }
    return v;
  }
  function rnd() { return 'k' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); }
  // 우리 서버로 열렸을 때만 붙는다: 이 기기 · 같은 와이파이 주소 · 또는 ?online=1 (claude.ai 같은 다른 곳에 올린 한 파일 시안은 붙지 않는다)
  function wanted() {
    if (!/^https?:$/.test(location.protocol) || q('online') === '0') return false;
    if (q('online') === '1') return true;
    var h = location.hostname;
    return h === 'localhost' || h === '127.0.0.1' || /^(10|192\.168)\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /\.local$/.test(h);
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  var listeners = [];   // 판 어댑터들의 구독
  function onAny(ev, fn) { var o = { ev: ev, fn: fn }; listeners.push(o); return function () { var i = listeners.indexOf(o); if (i >= 0) listeners.splice(i, 1); }; }
  function fire(ev, p) { listeners.slice().forEach(function (o) { if (o.ev === ev) { try { o.fn(p); } catch (e) { console.error('[Net] ' + ev, e); } } }); }

  var SESSION_EVENTS = ['board:patch', 'board:ready', 'board:result', 'meter:reading', 'meter:holder', 'meter:asked', 'point', 'partner:left', 'partner:joined'];
  var MATCH_EVENTS = ['match:found', 'match:timeout', 'match:cancelled', 'match:waiting'];

  function connect() {
    if (typeof window.io !== 'function') return false;
    var token = store('dl-token') || store('dl-token', rnd());
    var name = q('name') || store('dl-name') || store('dl-name', NAMES[Math.floor(Math.random() * NAMES.length)]);
    if (q('name')) store('dl-name', q('name'));
    var sock = Net.sock = window.io({ transports: ['websocket', 'polling'] });
    return new Promise(function (resolve) {
      var first = true;
      sock.on('connect', function () {
        var p = (DL.state && DL.state.player) || {};
        // 시연 처음 능력치: 화면 상태의 분야 경험치(stats.M·C·I·D)를 서버가 처음 한 번만 받는다 (기획/24 5절)
        var st = p.stats || {};
        var xp = ['M', 'C', 'I', 'D'].some(function (k) { return typeof st[k] === 'number'; }) ? { M: st.M || 0, C: st.C || 0, I: st.I || 0, D: st.D || 0 } : undefined;
        sock.emit('hello', { token: token, name: name, color: p.color, xp: xp }, function (r) {
          if (!r || !r.ok) { if (first) { first = false; resolve(false); } return; }
          store('dl-token', r.token);
          Net.online = true;
          Net.me = r.me;
          Net.channel = r.channel;
          applySnapshot(r.snapshot, true);
          DL.set('channel', r.channel);
          DL.set('player.name', r.me.name);
          if (first) (r.chat || []).forEach(function (m) { if (m.fromId !== r.me.id) DL.emit('chat:post', { from: m.from, text: m.text, kind: 'chat' }); });
          DL.emit('net:online', { me: r.me, channel: r.channel, stats: r.stats });
          if (first) { first = false; resolve(true); }
        });
      });
      sock.on('disconnect', function () { Net.online = false; DL.emit('net:offline', {}); });
      sock.on('presence', function (p) { if (p && typeof p.total === 'number') DL.set('online', p.total); });
      sock.on('chat:post', function (m) {
        if (!m || (Net.me && m.fromId === Net.me.id) || muted[m.fromId]) return;
        DL.emit('chat:post', { from: m.from, text: m.text, kind: m.kind === 'quick' || m.kind === 'help' ? m.kind : 'chat', machine: m.machine, fromId: m.fromId, id: m.id });
      });
      sock.on('island:bulb', onRemoteBulb);
      // 보상: { faultId, capOk, helper, grade, field, xpGain, levelUp, stats:{ cells, contribution, playsToday, xp:{M,C,I,D}, shards, best } }
      sock.on('player:reward', function (p) { Net.lastReward = p; DL.emit('net:reward', p); });
      SESSION_EVENTS.concat(MATCH_EVENTS).forEach(function (ev) { sock.on(ev, function (p) { fire(ev, p); }); });
      setTimeout(function () { if (first) { first = false; resolve(false); } }, 6000);
    });
  }

  function call(ev, payload) {
    return new Promise(function (res) {
      if (!Net.sock || !Net.online) { res({ ok: false, why: 'offline' }); return; }
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; res({ ok: false, why: 'timeout' }); } }, 8000);
      Net.sock.emit(ev, payload || {}, function (r) { if (done) return; done = true; clearTimeout(t); res(r || { ok: true }); });
    });
  }
  Net.call = call;

  /* 섬 상태를 서버 것으로 (처음 접속 · 다른 아이가 불을 켤 때) */
  function applySnapshot(snap, first) {
    if (!snap || !snap.machines) return;
    DL.update(function (s) {
      Object.keys(snap.machines).forEach(function (k) {
        var src = snap.machines[k], dst = s.machines[k];
        if (!dst) return;
        ['stage', 'progress', 'goal'].forEach(function (f) { if (src[f] != null) dst[f] = src[f]; });
        if (src.lines) dst.lines = src.lines.slice();
        if (src.signals) dst.signals = src.signals.slice();
      });
      if (snap.bulbNames) s.bulbNames = Object.assign({}, first ? {} : s.bulbNames, snap.bulbNames);
      // 전구 빛(S·A·B): 서버 것을 덮되 화면이 가진 처음 값은 지우지 않는다 (서버는 켜진 뒤 고친 전구만 안다)
      if (snap.bulbGrades) s.bulbGrades = Object.assign({}, s.bulbGrades || {}, snap.bulbGrades);
      if (typeof snap.online === 'number') s.online = snap.online;
    });
    if (DL.World && DL.World.sync) try { DL.World.sync(); } catch (e) { /* 아직 안 떴음 */ }
  }

  function onRemoteBulb(p) {
    if (!p) return;
    var w = DL.World;
    var st = DL.state;
    var onIsland = st && (st.screen === 'island' || st.screen === 'repair');
    var names = (p.names || []).slice(0, 2);
    var who = names.join(' · ');
    var cine = Promise.resolve();
    if (onIsland && w && !(DL.Repair && DL.Repair.isOpen())) {
      try {
        if (p.machine === 'wheel' && p.target && p.target.line) cine = Promise.resolve(w.lightBulb({ machine: 'wheel', line: p.target.line, bulb: p.target.bulb, names: names, grade: p.grade, upgrade: !!p.upgrade }));
        else if (p.machine === 'coaster' && p.target && p.target.index != null) cine = Promise.resolve(w.lightSignal({ index: p.target.index }));
      } catch (e) { /* 연출 실패는 상태만 맞춘다 */ }
    }
    var where = p.machine === 'wheel' && p.target ? '관람차 ' + p.target.line + '번 줄 전구' : p.machine === 'coaster' && p.target ? '롤러코스터 ' + (p.target.index + 1) + '번 신호등' : '하모니아 소리';
    var verb = p.upgrade ? ' 빛을 올렸어요' : ' 켰어요';
    DL.emit('chat:post', { from: 'sign', text: who + ' 짝이 ' + where + (p.machine === 'coaster' && p.target ? '을' : '를') + verb, kind: 'system', grade: p.grade });
    var grades = null;
    if (p.machine === 'wheel' && p.target && p.target.line && p.grade) { grades = {}; grades['wheel:' + p.target.line + ':' + p.target.bulb] = p.grade; }
    Promise.race([cine, new Promise(function (r) { setTimeout(r, 6000); })]).then(function () { applySnapshot({ machines: p.machines, bulbGrades: grades }); });
  }

  /* 짝 찾기: 30초 안에 짝 → found, 없으면 timeout. alone 은 혼자 시작(★1 연습 · 내 쪽만 고쳐 두기) */
  function waitMatch(start) {
    return new Promise(function (res) {
      var offs = [];
      var finish = function (x) { offs.forEach(function (f) { f(); }); res(x); };
      offs.push(onAny('match:found', function (m) { finish({ kind: 'found', m: m }); }));
      offs.push(onAny('match:timeout', function () { finish({ kind: 'timeout' }); }));
      offs.push(onAny('match:cancelled', function () { finish({ kind: 'cancel' }); }));
      offs.push(onAny('match:waiting', function (m) { DL.emit('net:waiting', m); }));
      start().then(function (r) { if (!r || !r.ok) finish({ kind: 'error', why: r && r.why }); });
    });
  }
  Net.find = function (faultId, role) { return waitMatch(function () { return call('match:find', { faultId: faultId, role: role || null }); }); };
  Net.alone = function (faultId, role) { return waitMatch(function () { return call('alone:start', { faultId: faultId, role: role }); }); };
  Net.cancel = function () { return call('match:cancel', {}); };
  Net.chat = function (text) { return call('chat:send', { text: text }); };
  var muted = {};
  Net.isMuted = function (id) { return !!muted[id]; };
  // 신고: 서버에 남기고, 그 아이 글은 내 화면에서 가린다
  Net.report = function (targetId, messageId, reason) {
    muted[targetId] = true;
    try {
      document.querySelectorAll('.chat-log .msg').forEach(function (n) { if (n.__fromId === targetId) n.remove(); });
    } catch (e) { /* */ }
    return call('report', { targetId: targetId, messageId: messageId, reason: reason });
  };
  // 힌트: 지금 판에서 내가 연 힌트 수(0~3)를 서버에 알린다. 서버가 등급 S·A·B 를 정한다 (오프라인이면 아무것도 안 함)
  Net.current = null;
  Net.hint = function (n) {
    if (!Net.online || !Net.current) return Promise.resolve({ ok: false, why: 'offline' });
    return call('board:hint', { sessionId: Net.current, n: n });
  };

  /* 판 어댑터 (repair.js 가 받는다) */
  Net.session = function (m) {
    var sid = m.sessionId;
    var offs = [];
    Net.current = sid;
    return {
      sessionId: sid, role: m.role, partner: m.partner, st: m.st, v: m.v, meter: m.meter, alone: !!m.alone, handoff: m.handoff || null,
      send: function (ev, p) { var o = Object.assign({ sessionId: sid }, p || {}); return call(ev, o); },
      on: function (ev, fn) {
        var off = onAny(ev, function (p) { if (p && p.sessionId === sid) fn(p); });
        offs.push(off);
        return off;
      },
      close: function () { offs.forEach(function (f) { f(); }); offs.length = 0; if (Net.current === sid) Net.current = null; }
    };
  };

  // 채널 채팅: 아이가 친 글을 서버로 (화면엔 이미 내 말풍선이 그려졌다)
  if (DL.on) DL.on('chat:send', function (p) { if (Net.online && p && p.text) Net.chat(p.text); });

  Net.ready = wanted() ? loadScript('/socket.io/socket.io.js').then(connect).catch(function () { return false; }) : Promise.resolve(false);
})();
