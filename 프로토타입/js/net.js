/* net.js — 화면 ↔ 섬 서버 통신 (주인: S). SPEC 13-5 · 기획/20 2-2.
   서버에 붙으면 진짜 친구, 못 붙으면 지금 그대로(가상 친구 sim.js). file://로 열면 시도도 하지 않는다.

   DL.Net.connect(url?)       서버가 내주는 /socket.io/socket.io.js를 이때만 <script>로 넣고 io()로 연결
   DL.Net.connected           연결되어 channel:state를 받았나
   DL.Net.send(evt, payload)  서버로 보냄(연결 전이면 false)
   DL.Net.on(evt, fn) → off   서버 이벤트 구독 (= DL.on('net:' + evt, fn))
   DL.Net.me                  서버가 준 내 id ({id})

   서버에서 오는 모든 이벤트는 DL.emit('net:' + evt, payload)로 그대로 올린다(예: net:match:found).
   상태: DL.emit('net:status', {connected:true, online}) / {connected:false, reason}  */
(function () {
  'use strict';

  var DL = window.DL = window.DL || {};
  var TIMEOUT_MS = 8000;      // 3D가 뜨는 첫 몇 초는 느린 노트북에서 스크립트 받기도 더디다 (10/22: 2초는 Aside에서 놓쳤다)
  var RETRY_MS = 6000;        // 못 붙으면 두 번까지 다시 시도 (서버가 나중에 켜지는 경우도)
  var socket = null;
  var timer = null;
  var trying = false;
  var retries = 0;
  var lastBase = null;

  function emit(evt, payload) { if (typeof DL.emit === 'function') DL.emit(evt, payload); }

  function status(connected, extra) {
    Net.connected = connected;
    var p = { connected: connected };
    if (extra) Object.keys(extra).forEach(function (k) { p[k] = extra[k]; });
    emit('net:status', p);
  }

  function player() {
    var p = (DL.state && DL.state.player) || {};
    return { name: p.name || '친구', color: p.color || '#7CC79A', learned: Array.isArray(p.learned) ? p.learned : [] };
  }

  function giveUp(reason) {
    clearTimeout(timer); timer = null;
    trying = false;
    if (socket && !Net.connected) {
      try { socket.io.opts.reconnection = false; socket.close(); } catch (e) { /* 이미 닫힘 */ }
      socket = null; Net.socket = null;
    }
    if (!Net.connected) {
      status(false, { reason: reason });
      if ((reason === 'timeout' || reason === 'no-server') && retries < 2) {
        retries++;
        setTimeout(function () { if (!socket && !trying && !Net.connected) Net.connect(lastBase); }, RETRY_MS);
      }
    }
  }

  function attach(base) {
    /* global io */
    socket = window.io(base, { transports: ['websocket', 'polling'], reconnectionAttempts: 5, timeout: TIMEOUT_MS });
    Net.socket = socket;

    // 연결될 때마다(다시 붙을 때도) 채널에 들어간다
    socket.on('connect', function () {
      socket.emit('channel:join', player());
    });

    // 서버 이벤트를 그대로 화면 버스로
    socket.onAny(function (evt, payload) {
      if (evt === 'channel:state') {
        // 들어갈 때(다시 붙을 때도) 한 번: 연결됨 + 서버의 접속자 수
        Net.me = payload && payload.me ? payload.me : null;
        clearTimeout(timer); timer = null; trying = false;
        status(true, { online: payload ? payload.online : null, channel: payload ? payload.label : null });
      }
      emit('net:' + evt, payload);
    });

    socket.on('disconnect', function (reason) {
      if (Net.connected) status(false, { reason: reason });
    });
  }

  var Net = DL.Net = {
    connected: false,
    socket: null,
    me: null,

    connect: function (url) {
      if (location.protocol === 'file:') { status(false, { reason: 'file' }); return false; }
      if (socket || trying) return true;
      var base = (url || location.origin).replace(/\/$/, '');
      lastBase = base;
      trying = true;
      timer = setTimeout(function () { giveUp('timeout'); }, TIMEOUT_MS);
      if (typeof window.io === 'function') { attach(base); return true; }
      var s = document.createElement('script');
      s.src = base + '/socket.io/socket.io.js';
      s.async = true;
      s.onload = function () {
        if (!trying) return;                       // 이미 기다리다 포기함(다시 시도가 예약돼 있음)
        if (typeof window.io !== 'function') return giveUp('no-client');
        attach(base);
      };
      s.onerror = function () { giveUp('no-server'); };
      document.head.appendChild(s);
      return true;
    },

    send: function (evt, payload) {
      if (!socket || !Net.connected) return false;
      socket.emit(evt, payload == null ? {} : payload);
      return true;
    },

    on: function (evt, fn) {
      if (typeof DL.on === 'function') return DL.on('net:' + evt, fn);
      return function () {};
    },

    disconnect: function () {
      clearTimeout(timer); timer = null; trying = false;
      if (socket) { try { socket.close(); } catch (e) { /* 이미 닫힘 */ } }
      socket = null; Net.socket = null;
      if (Net.connected) { Net.connected = false; status(false, { reason: 'closed' }); }
    }
  };
})();
