/* net.js — 서버(server/index.mjs)에 붙어 섬 채널의 진짜 친구들과 함께 있는다. 주인: C
   - http(s) 로 열렸고 서버가 /socket.io/socket.io.js 를 주면 붙는다. file:// 시안은 지금처럼 가상 친구와 — 이 파일이 아무것도 안 한다.
   - ?online=0 이면 붙지 않는다. ?name=지안 으로 이름을 정한다(탭마다 다른 아이: 토큰은 sessionStorage — 새로고침하면 같은 아이로 이어진다).
   - 하는 일: hello(토큰 → 공개 id) · 채널 · 접속 수(presence) · 채널 채팅(서버가 가린 글만) · 신고 → 그 아이 글은 내 화면에서 가림.
   - 토벌 파티는 raid-net.js 가 이 연결(DL.Net.sock)을 같이 쓴다.
   12/4 E단계(기획/29): 옛 점검대 짝 찾기 · 판 어댑터 · 힌트 · 전구 소식 · 섬 상태는 지웠다(서버 쪽도 함께). */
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
        // 답: { ok, token, me:{id(공개), name, color}, channel, chat:[최근 30], online }
        sock.emit('hello', { token: token, name: name, color: p.color }, function (r) {
          if (!r || !r.ok) { if (first) { first = false; resolve(false); } return; }
          store('dl-token', r.token);
          Net.online = true;
          Net.me = r.me;
          Net.channel = r.channel;
          DL.set('channel', r.channel);
          DL.set('player.name', r.me.name);
          if (typeof r.online === 'number') DL.set('online', r.online);
          if (first) (r.chat || []).forEach(function (m) { if (m.fromId !== r.me.id) DL.emit('chat:post', { from: m.from, text: m.text, kind: 'chat', fromId: m.fromId, id: m.id }); });
          DL.emit('net:online', { me: r.me, channel: r.channel });
          if (first) { first = false; resolve(true); }
        });
      });
      sock.on('disconnect', function () { Net.online = false; DL.emit('net:offline', {}); });
      sock.on('presence', function (p) { if (p && typeof p.total === 'number') DL.set('online', p.total); });
      sock.on('chat:post', function (m) {
        if (!m || (Net.me && m.fromId === Net.me.id) || muted[m.fromId]) return;
        DL.emit('chat:post', { from: m.from, text: m.text, kind: 'chat', fromId: m.fromId, id: m.id });
      });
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
  Net.chat = function (text) { return call('chat:send', { text: text }); };

  var muted = {};
  Net.isMuted = function (id) { return !!muted[id]; };
  // 신고: 서버에 남기고, 그 아이 글은 내 화면에서 바로 가린다(운영자 화면 '안전' — 끌 수 없음)
  Net.report = function (targetId, messageId, reason) {
    muted[targetId] = true;
    try {
      document.querySelectorAll('.chat-log .msg').forEach(function (n) { if (n.__fromId === targetId) n.remove(); });
    } catch (e) { /* */ }
    return call('report', { targetId: targetId, messageId: messageId, reason: reason });
  };

  // 채널 채팅: 아이가 친 글을 서버로 (화면엔 이미 내 말풍선이 그려졌다)
  if (DL.on) DL.on('chat:send', function (p) { if (Net.online && p && p.text) Net.chat(p.text); });

  Net.ready = wanted() ? loadScript('/socket.io/socket.io.js').then(connect).catch(function () { return false; }) : Promise.resolve(false);
})();
