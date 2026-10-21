/* core.js — DL 이름공간 · 이벤트 버스 · 상태 · 유틸 · 소리 · 도트 전광판 (주인: C)
   SPEC 4절이 계약이다. 이 파일은 다른 파일을 부르지 않는다(가장 먼저 로드된다). */
(function () {
  'use strict';

  var DL = window.DL = window.DL || {};

  /* ───────────────────────── 이벤트 버스 ───────────────────────── */
  var handlers = Object.create(null);

  DL.on = function (evt, fn) {
    (handlers[evt] || (handlers[evt] = [])).push(fn);
    return function () { DL.off(evt, fn); };
  };

  DL.off = function (evt, fn) {
    var list = handlers[evt];
    if (!list) return;
    var i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  };

  // 한 번만 받기 (계약 밖의 편의 함수)
  DL.once = function (evt, fn) {
    var off = DL.on(evt, function (p, e) { off(); fn(p, e); });
    return off;
  };

  DL.emit = function (evt, payload) {
    var list = handlers[evt];
    if (!list || !list.length) return;
    list.slice().forEach(function (fn) {
      try { fn(payload, evt); }
      catch (err) { console.error('[DL] "' + evt + '" 처리 중 오류', err); }
    });
  };

  /* ───────────────────────── 상태 ───────────────────────── */
  // 처음 값의 원본은 data.js(DL.data.initialState). core만 따로 불러도 돌도록 같은 모양의 예비 값을 둔다.
  function fallbackState() {
    return {
      screen: 'title',
      day: 1, dateLabel: '10월 19일 (월)',
      player: { id: 'me', name: '지안', color: '#7CC79A', cells: 1000, level: 1, contribution: 0,
        playsToday: 0, playsCap: 3, records: [], titles: [], inventory: [], seat: null },
      machines: {
        wheel: { name: '관람차', stage: 1, progress: 87, goal: 120, lines: [10, 10, 9, 8, 7, 9, 6, 8, 7, 6, 4, 3] },
        coaster: { name: '롤러코스터', stage: 1, progress: 54, goal: 120, signals: [1, 0, 1, 1, 1, 0, 1, 0] },
        harmonia: { name: '하모니아', stage: 1, progress: 41, goal: 120 }
      },
      online: 23, channel: '가상의 섬 3채널',
      season: { name: '2026 가을 시즌', week: 3, weeks: 12 },
      faultsToday: [
        { id: 'wheel-3-10', machine: 'wheel', title: '관람차 3번 줄 마지막 전구', star: 2, status: 'open', seat: 'wheel' },
        { id: 'coaster-2', machine: 'coaster', title: '롤러코스터 2번 신호등', star: 1, status: 'open', seat: 'coaster' },
        { id: 'harmonia-1', machine: 'harmonia', title: '하모니아 첫 음', star: 3, status: 'open', seat: 'harmonia' }
      ],
      bulbNames: {}
    };
  }

  function clone(v) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(clone);
    var out = {};
    Object.keys(v).forEach(function (k) { out[k] = clone(v[k]); });
    return out;
  }

  DL.state = fallbackState();

  DL.get = function (path) {
    if (!path) return DL.state;
    var parts = String(path).split('.');
    var cur = DL.state;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  };

  DL.set = function (path, value) {
    var parts = String(path).split('.');
    var cur = DL.state;
    for (var i = 0; i < parts.length - 1; i++) {
      var k = parts[i];
      if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = /^\d+$/.test(parts[i + 1]) ? [] : {};
      cur = cur[k];
    }
    cur[parts[parts.length - 1]] = value;
    DL.emit('state', { path: path, value: value });
    return value;
  };

  DL.update = function (fn) {
    fn(DL.state);
    DL.emit('state', { path: '*', value: DL.state });
  };

  // 처음 상태로 되돌린다. DL.state 객체는 그대로 두고 안을 바꾼다(다른 파일이 잡고 있는 참조가 살아 있게).
  DL.resetState = function () {
    var src = (DL.data && typeof DL.data.initialState === 'function') ? DL.data.initialState() : fallbackState();
    var fresh = clone(src);
    Object.keys(DL.state).forEach(function (k) { delete DL.state[k]; });
    Object.keys(fresh).forEach(function (k) { DL.state[k] = fresh[k]; });
    DL.emit('state', { path: '*', value: DL.state });
  };

  // 켜고 끄는 스위치 (SPEC 13-4-1): 상태의 flags를 그대로 가리킨다. DL.flags.authoring · DL.flags.net
  Object.defineProperty(DL, 'flags', {
    configurable: true,
    get: function () { return (DL.state && DL.state.flags) || { authoring: true, net: true }; }
  });

  // 하모니아 밝기 = 세 기계 (stage-1 + progress/goal)/3 의 평균 (0~1)
  DL.harmoniaLevel = function () {
    var m = (DL.state && DL.state.machines) || {};
    var keys = ['wheel', 'coaster', 'harmonia'];
    var sum = 0;
    keys.forEach(function (k) {
      var x = m[k];
      if (!x) return;
      if (x.stage >= 4) { sum += 1; return; }
      var p = x.goal ? x.progress / x.goal : 0;
      sum += Math.max(0, Math.min(1, ((x.stage - 1) + p) / 3));
    });
    return sum / keys.length;
  };

  /* ───────────────────────── 움직임 줄이기 ───────────────────────── */
  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { mq = null; }
  var forced = /[?&]motion=reduce/.test(location.search);
  DL.reducedMotion = forced || !!(mq && mq.matches);
  if (mq && !forced) {
    var onMq = function () { DL.reducedMotion = mq.matches; };
    if (mq.addEventListener) mq.addEventListener('change', onMq);
    else if (mq.addListener) mq.addListener(onMq);
  }

  /* ───────────────────────── 유틸 ───────────────────────── */
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var SVG_TAGS = /^(svg|g|path|circle|rect|line|polyline|polygon|ellipse|text|tspan|defs|use|clipPath|mask|linearGradient|radialGradient|stop|pattern|title|animate|animateTransform)$/;
  var uidN = 0;

  function appendChildren(node, kids) {
    kids.forEach(function (c) {
      if (c == null || c === false || c === true) return;
      if (Array.isArray(c)) { appendChildren(node, c); return; }
      if (c instanceof Node) { node.appendChild(c); return; }
      node.appendChild(document.createTextNode(String(c)));
    });
  }

  function el(tag, attrs) {
    var kids = Array.prototype.slice.call(arguments, 2);
    // attrs 자리에 글·노드·배열이 오면 자식으로 본다
    if (attrs == null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) {
      if (attrs != null) kids.unshift(attrs);
      attrs = {};
    }
    var isSvg = SVG_TAGS.test(tag);
    var node = isSvg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class' || k === 'className') node.setAttribute('class', Array.isArray(v) ? v.filter(Boolean).join(' ') : v);
      else if (k === 'style') {
        if (typeof v === 'string') node.style.cssText = v;
        else Object.keys(v).forEach(function (s) {
          if (s.indexOf('--') === 0) node.style.setProperty(s, v[s]); else node.style[s] = v[s];
        });
      }
      else if (k === 'dataset') Object.keys(v).forEach(function (d) { node.dataset[d] = v[d]; });
      else if (k === 'html') node.innerHTML = v;
      else if (k === 'text') node.textContent = v;
      else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else if (!isSvg && (k === 'value' || k === 'checked')) node[k] = v;
      else if (v === true) node.setAttribute(k, '');
      else node.setAttribute(k, v);
    });
    appendChildren(node, kids);
    return node;
  }

  DL.util = {
    clamp: function (v, a, b) { return Math.max(a, Math.min(b, v)); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sleep: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); },
    el: el,
    $: function (sel, root) { return (root || document).querySelector(sel); },
    $$: function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); },
    fmt: function (n) { return Number(n || 0).toLocaleString('ko-KR'); },
    pick: function (arr) { return arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : undefined; },
    uid: function () { uidN += 1; return 'dl' + uidN.toString(36) + Math.random().toString(36).slice(2, 6); }
  };

  /* ───────────────────────── 소리 (WebAudio, 첫 클릭 뒤에만) ───────────────────────── */
  var actx = null;
  var unlocked = false;

  function unlock(e) {
    if (e && e.isTrusted === false) return;          // 스크립트가 만든 이벤트로는 열지 않는다
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    unlocked = true;
    if (!actx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) actx = new AC();
      } catch (e) { actx = null; }
    }
    if (actx && actx.state === 'suspended' && actx.resume) actx.resume().catch(function () {});
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) {
    window.addEventListener(t, unlock, { capture: true, passive: true });
  });

  function tone(freq, ms, type, gain, delay) {
    if (!unlocked || !actx || DL.audio.muted) return;
    try {
      var t0 = actx.currentTime + (delay || 0) / 1000;
      var dur = Math.max(0.02, (ms || 120) / 1000);
      var g = actx.createGain();
      var o = actx.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      var peak = gain == null ? 0.15 : gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* 소리는 없어도 흐름은 간다 */ }
  }

  DL.audio = {
    muted: false,
    tone: function (freq, ms, type, gain) { tone(freq, ms, type || 'sine', gain == null ? 0.15 : gain, 0); },
    // 불 켜짐: 작은 종 네 번 (도·미·솔·도)
    chime: function () {
      [1046.5, 1318.5, 1568, 2093].forEach(function (f, i) {
        tone(f, 950, 'sine', 0.085, i * 95);
        tone(f * 2, 420, 'triangle', 0.018, i * 95);
      });
    },
    click: function () { tone(1400, 45, 'triangle', 0.05, 0); },
    fail: function () { tone(330, 180, 'triangle', 0.07, 0); tone(262, 260, 'triangle', 0.06, 150); },
    // 계약 밖: 도장 찍는 소리(낮은 퉁)
    thud: function () { tone(110, 160, 'sine', 0.22, 0); tone(220, 90, 'triangle', 0.05, 0); }
  };

  /* ───────────────────────── 도트 전광판 ───────────────────────── */
  // 글자를 보이지 않는 캔버스에 크게 그린 뒤, 칸마다 픽셀을 평균 내어 켜짐/꺼짐을 정한다.
  var SS = 4;                       // 한 점을 몇 픽셀로 샘플링하나
  var bitmapCache = new Map();
  var metricCache = new Map();
  var scratch = null;

  function scratchCtx() {
    if (!scratch) scratch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    return scratch;
  }

  // font는 '"Do Hyeon"' 같은 글꼴 이름, 또는 '500 "IBM Plex Sans KR"'처럼 굵기를 앞에 붙인 것
  function fontCss(px, font) {
    var m = /^\s*(\d{3}|bold|normal|lighter|bolder)\s+(.+)$/.exec(font);
    return m ? m[1] + ' ' + px + 'px ' + m[2] : px + 'px ' + font;
  }

  // 한글 높이가 rows의 약 88%가 되게 글자 크기를 정한다
  function fontPxFor(rows, font) {
    var key = rows + '|' + font;
    if (metricCache.has(key)) return metricCache.get(key);
    var g = scratchCtx();
    g.font = fontCss(100, font);
    var m = g.measureText('도로랜드가상섬');
    var asc = m.actualBoundingBoxAscent || 80;
    var desc = m.actualBoundingBoxDescent || 10;
    var h = asc + desc;
    var px = (rows * SS * 0.88) / h * 100;
    var res = { px: px, asc: asc * px / 100, desc: desc * px / 100 };
    metricCache.set(key, res);
    return res;
  }

  function rasterize(text, rows, font) {
    text = String(text == null ? '' : text);
    var key = rows + '|' + font + '|' + text;
    var hit = bitmapCache.get(key);
    if (hit) return hit;
    var met = fontPxFor(rows, font);
    var g = scratchCtx();
    var c = g.canvas;
    g.font = fontCss(met.px, font);
    var w = Math.max(SS, Math.ceil(g.measureText(text).width) + SS);
    var hPx = rows * SS;
    c.width = w; c.height = hPx;
    g.clearRect(0, 0, w, hPx);
    g.font = fontCss(met.px, font);
    g.fillStyle = '#fff';
    g.textBaseline = 'alphabetic';
    var baseline = (hPx + met.asc - met.desc) / 2;
    g.fillText(text, 0, baseline);
    var data = g.getImageData(0, 0, w, hPx).data;
    var cols = Math.ceil(w / SS);
    var bits = new Uint8Array(cols * rows);
    var area = SS * SS * 255;
    for (var r = 0; r < rows; r++) {
      for (var cc = 0; cc < cols; cc++) {
        var sum = 0;
        for (var yy = 0; yy < SS; yy++) {
          var py = r * SS + yy;
          var rowOff = py * w;
          for (var xx = 0; xx < SS; xx++) {
            var px = cc * SS + xx;
            if (px < w) sum += data[(rowOff + px) * 4 + 3];
          }
        }
        if (sum / area > 0.36) bits[r * cols + cc] = 1;
      }
    }
    // 오른쪽 빈 칸 잘라 내기
    var last = 0;
    for (var col = 0; col < cols; col++) {
      for (var rr = 0; rr < rows; rr++) if (bits[rr * cols + col]) { last = col; break; }
    }
    var res = { cols: Math.max(1, last + 1), stride: cols, rows: rows, bits: bits };
    bitmapCache.set(key, res);
    if (bitmapCache.size > 160) bitmapCache.delete(bitmapCache.keys().next().value);
    return res;
  }

  function bitAt(bmp, col, row) {
    if (col < 0 || col >= bmp.cols || row < 0 || row >= bmp.rows) return 0;
    return bmp.bits[row * bmp.stride + col];
  }

  // 글꼴이 늦게 오면 캐시를 비워 다시 그린다
  if (document.fonts) {
    var clearCaches = function () { bitmapCache.clear(); metricCache.clear(); };
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', clearCaches);
    if (document.fonts.ready) document.fonts.ready.then(clearCaches).catch(function () {});
    try {
      document.fonts.load('20px "Do Hyeon"').then(clearCaches).catch(function () {});
      document.fonts.load('20px "IBM Plex Sans KR"').then(clearCaches).catch(function () {});
    } catch (e) { /* 없음 */ }
  }

  var DEF = { rows: 12, on: '#FFC24B', off: 'rgba(255,194,75,.10)', font: '"Do Hyeon"' };

  function geometry(opts, ctx) {
    var x = opts.x || 0, y = opts.y || 0;
    var w = opts.w != null ? opts.w : ctx.canvas.width;
    var h = opts.h != null ? opts.h : ctx.canvas.height;
    var rows = opts.rows || DEF.rows;
    var cols = opts.cols || Math.max(1, Math.floor(w / (h / rows)));
    var pitch = Math.min(w / cols, h / rows);
    return {
      x: x + (w - cols * pitch) / 2, y: y + (h - rows * pitch) / 2,
      cols: cols, rows: rows, pitch: pitch, r: pitch * 0.36
    };
  }

  // litFn(col,row) -> 0/1. 꺼진 점 한 번, 켜진 점 번짐+심 두 번에 나눠 그린다.
  function paint(ctx, geo, litFn, on, off, bright) {
    var c, r, cx, cy;
    var TAU = Math.PI * 2;
    ctx.beginPath();
    for (r = 0; r < geo.rows; r++) {
      cy = geo.y + (r + 0.5) * geo.pitch;
      for (c = 0; c < geo.cols; c++) {
        if (litFn(c, r)) continue;
        cx = geo.x + (c + 0.5) * geo.pitch;
        ctx.moveTo(cx + geo.r, cy); ctx.arc(cx, cy, geo.r, 0, TAU);
      }
    }
    ctx.fillStyle = off; ctx.fill();

    var halo = geo.r * 1.75;
    ctx.save();
    ctx.globalAlpha = bright ? 0.42 : 0.26;
    ctx.beginPath();
    for (r = 0; r < geo.rows; r++) {
      cy = geo.y + (r + 0.5) * geo.pitch;
      for (c = 0; c < geo.cols; c++) {
        if (!litFn(c, r)) continue;
        cx = geo.x + (c + 0.5) * geo.pitch;
        ctx.moveTo(cx + halo, cy); ctx.arc(cx, cy, halo, 0, TAU);
      }
    }
    ctx.fillStyle = on; ctx.fill();
    ctx.restore();

    ctx.beginPath();
    for (r = 0; r < geo.rows; r++) {
      cy = geo.y + (r + 0.5) * geo.pitch;
      for (c = 0; c < geo.cols; c++) {
        if (!litFn(c, r)) continue;
        cx = geo.x + (c + 0.5) * geo.pitch;
        ctx.moveTo(cx + geo.r, cy); ctx.arc(cx, cy, geo.r, 0, TAU);
      }
    }
    ctx.fillStyle = bright ? '#FFE3A3' : on; ctx.fill();
  }

  DL.Dot = {
    // opts: {x,y,w,h, cols?, rows=12, on, off, offsetX=0, font, bg?}
    // offsetX = 글이 왼쪽으로 몇 칸(점) 흘러갔나. 0이면 글 첫 칸이 판 왼쪽 끝, 음수면 오른쪽에서 들어오는 중.
    // 돌려주는 값: {cols, rows, textCols} — textCols는 글 전체 길이(점 칸 수). 스크롤 계산에 쓴다.
    draw: function (ctx, text, opts) {
      opts = opts || {};
      var geo = geometry(opts, ctx);
      var font = opts.font || DEF.font;
      var bmp = rasterize(text, geo.rows, font);
      var shift = Math.floor(opts.offsetX || 0);
      if (opts.bg) {
        ctx.fillStyle = opts.bg;
        ctx.fillRect(opts.x || 0, opts.y || 0, opts.w != null ? opts.w : ctx.canvas.width, opts.h != null ? opts.h : ctx.canvas.height);
      }
      paint(ctx, geo, function (c, r) { return bitAt(bmp, c + shift, r); }, opts.on || DEF.on, opts.off || DEF.off, false);
      return { cols: geo.cols, rows: geo.rows, textCols: bmp.cols };
    },

    // 글 길이(점 칸 수)
    measure: function (text, rows, font) { return rasterize(text, rows || DEF.rows, font || DEF.font).cols; },

    // 왼쪽으로 흐르는 전광판. opts: {rows=12, speed=24(점/초), gap=18(점), on, off, bg='#141B33', font}
    ticker: function (canvas, opts) {
      opts = Object.assign({ rows: DEF.rows, speed: 24, gap: 18, on: DEF.on, off: DEF.off, bg: '#141B33', font: DEF.font }, opts || {});
      var ctx = canvas.getContext('2d');
      var messages = [];
      var queue = [];
      var items = [];         // 지금 판 위에 있는 글 {text, pos(점 칸, 실수), bmp}
      var rot = 0;
      var raf = 0, dead = false, lastT = 0;
      var flashUntil = 0, flashStart = 0;
      var W = 0, H = 0;

      canvas.setAttribute('role', 'img');

      function resize() {
        var rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return false;
        var dpr = Math.min(2, window.devicePixelRatio || 1);
        var w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
        if (w !== W || h !== H) { W = canvas.width = w; H = canvas.height = h; }
        return true;
      }

      function nextText() {
        if (queue.length) return queue.shift();
        if (!messages.length) return null;
        var t = messages[rot % messages.length];
        rot += 1;
        return t;
      }

      function label() {
        var all = items.map(function (i) { return i.text; });
        canvas.setAttribute('aria-label', '전광판: ' + (all.length ? all.join(' / ') : messages.join(' / ')));
      }

      function frame(t) {
        if (dead) return;
        if (!canvas.isConnected) { dead = true; return; }
        raf = requestAnimationFrame(frame);
        if (!resize()) { lastT = t; return; }
        var dt = lastT ? Math.min(0.5, (t - lastT) / 1000) : 0;
        lastT = t;
        var rows = opts.rows;
        var geo = geometry({ rows: rows }, ctx);
        var cols = geo.cols;
        ctx.clearRect(0, 0, W, H);
        if (opts.bg) { ctx.fillStyle = opts.bg; ctx.fillRect(0, 0, W, H); }

        // 깜빡임(새 소식): 판 전체가 세 번 켜졌다 꺼진다
        if (t < flashUntil) {
          var phase = Math.floor((t - flashStart) / 120) % 2 === 0;
          paint(ctx, geo, function () { return phase; }, opts.on, opts.off, false);
          return;
        }

        var speed = DL.reducedMotion ? opts.speed * 0.6 : opts.speed;
        items.forEach(function (it) { it.pos -= speed * dt; });
        items = items.filter(function (it) { return it.pos + it.bmp.cols > 0; });

        var tail = items.length ? items[items.length - 1] : null;
        if (!tail || tail.pos + tail.bmp.cols < cols - opts.gap) {
          var txt = nextText();
          if (txt != null) {
            // 판이 비어 있으면 왼쪽 가까이에서 바로 보이게 시작한다(빈 판으로 몇 초 기다리지 않게)
            var start = tail ? Math.max(cols, tail.pos + tail.bmp.cols + opts.gap) : Math.min(cols, 3);
            items.push({ text: txt, pos: start, bmp: rasterize(txt, rows, opts.font), bright: false });
            label();
          }
        }
        var list = items;
        paint(ctx, geo, function (c, r) {
          for (var i = 0; i < list.length; i++) {
            var it = list[i];
            var col = c - Math.floor(it.pos);
            if (col >= 0 && col < it.bmp.cols && bitAt(it.bmp, col, r)) return 1;
          }
          return 0;
        }, opts.on, opts.off, false);
      }

      raf = requestAnimationFrame(frame);

      return {
        setMessages: function (arr) {
          messages = (arr || []).filter(function (s) { return s != null && s !== ''; }).map(String);
          // 돌던 순서는 이어 간다(상태가 자주 바뀌어도 뒤쪽 글이 밀리지 않게)
          if (messages.length) rot = rot % messages.length;
          label();
        },
        // 새 소식. flash면 판을 비우고 깜빡인 뒤 바로 흐른다.
        push: function (msg, o) {
          if (msg == null || msg === '') return;
          msg = String(msg);
          if (o && o.flash) {
            items = [];
            queue.unshift(msg);
            if (!DL.reducedMotion) {
              flashStart = performance.now();
              flashUntil = flashStart + 720;
            }
          } else {
            queue.push(msg);
          }
        },
        destroy: function () { dead = true; cancelAnimationFrame(raf); }
      };
    }
  };
})();
