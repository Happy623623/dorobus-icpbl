/* coaster-3d.js — 롤러코스터 레일 질주 3D 화면 (영균 11/29 "좌우로 길 놓기 · 속도감 · 점점 빨라짐 · 둘 다 놓고 부수기").
   규칙은 coaster-run.js, 여기는 그리기 · 코스터 뒤에서 따라가는 카메라 · 속도감(시야 · 속도선 · 흔들림) · 타격감 · 소리 · HUD 만. 섬과 같은 Babylon.
   DL.Coaster3D.mount(box, opts) → { destroy, state }
     opts = { me: { name, color }, partner: { name, color }, seed?, autostart?, onEnd?(score), onQuit?, quitLabel? }
   생김새는 도로랜드 것: 숲 · 옛 물길 · 우든 코스터 레일 · 코스터 차량 · 역의 신호등. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var PAL = {
    sky: '#9fd6f5', grassA: '#7fbf5a', grassB: '#74b352', outer: '#5f9a45', water: '#3b8fd0', dirt: '#8a6a44',
    rock: '#8e95a3', rockHi: '#b6bcc8', trunk: '#7a5230', leaf: '#3f8f45', leafHi: '#5fb25a', tuft: '#5aa64a',
    tie: '#8b5a2b', rail: '#d5d9e2', car: '#e2553f', carHi: '#ff8a6b', seat: '#2b2f4a', skin: '#f5d1b0',
    station: '#c98b4a', signalOff: '#c0392b', signalOn: '#36e07a', gold: '#ffd257'
  };
  var S = 1.6, SIGNALS = 8;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function jong(name) { var ch = String(name).charCodeAt(String(name).length - 1); return ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 !== 0; }
  function wa(name) { return name + (jong(name) ? '과' : '와'); }

  /* ───────── 소리 (Web Audio, 출발 단추를 누른 뒤) ───────── */
  function makeSound() {
    var ac = null, rumble = null;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
    function env(node, t, peak, dur) { var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); node.connect(g); g.connect(ac.destination); }
    function noiseBuf(sec) { var len = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; return b; }
    function noise(dur, freq, peak) { var t = ac.currentTime, s = ac.createBufferSource(); s.buffer = noiseBuf(dur); var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; s.connect(f); env(f, t, peak, dur); s.start(t); }
    function tone(freq, dur, type, peak, at, to) {
      var t = ac.currentTime + (at || 0), o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      env(o, t, peak || 0.2, dur); o.start(t); o.stop(t + dur + 0.05);
    }
    function safe(fn) { return function () { if (!ac) return; try { if (ac.state === 'suspended') ac.resume(); fn.apply(null, arguments); } catch (e) { /* 소리가 막혀도 판은 돈다 */ } }; }
    return {
      startRumble: safe(function () {
        if (rumble) return;
        var s = ac.createBufferSource(); s.buffer = noiseBuf(2); s.loop = true;
        var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
        var g = ac.createGain(); g.gain.value = 0.04;
        s.connect(f); f.connect(g); g.connect(ac.destination); s.start();
        rumble = { s: s, f: f, g: g };
      }),
      speed: function (k) { if (rumble) { rumble.f.frequency.value = 150 + k * 800; rumble.g.gain.value = 0.03 + k * 0.06; } },
      move: safe(function () { tone(900, 0.03, 'sine', 0.04); }),
      hit: safe(function (kind) { if (kind === 1) { noise(0.12, 1800, 0.5); tone(140, 0.08, 'square', 0.08); } else { tone(95, 0.12, 'triangle', 0.4); noise(0.06, 900, 0.25); } }),
      brk: safe(function (kind) { noise(0.3, kind === 1 ? 2400 : 1200, 0.6); tone(kind === 1 ? 70 : 110, 0.25, 'triangle', 0.35); tone(880, 0.1, 'sine', 0.12, 0.08); }),
      place: safe(function () { tone(520, 0.06, 'square', 0.12); noise(0.08, 3000, 0.25); tone(260, 0.1, 'triangle', 0.2); }),
      nope: safe(function () { tone(200, 0.12, 'square', 0.08, 0, 140); }),
      station: safe(function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.18, i * 0.09); }); }),
      warn: safe(function () { tone(330, 0.1, 'square', 0.07); }),
      derail: safe(function () { noise(0.8, 700, 0.7); tone(60, 0.6, 'sawtooth', 0.25); }),
      go: safe(function () { tone(392, 0.12, 'square', 0.12); tone(784, 0.3, 'square', 0.12, 0.14); }),
      close: function () { try { if (rumble) rumble.s.stop(); if (ac && ac.close) ac.close(); } catch (e) { /* */ } }
    };
  }

  function mount(box, opts) {
    var C = DL.CoasterRun, B = window.BABYLON, CFG = C.CFG, V3 = B.Vector3, MB = B.MeshBuilder;
    var o = Object.assign({ me: { name: '나', color: '#ff9f43' }, partner: { name: '민서', color: '#f7a8b8' } }, opts || {});
    box.classList.add('c3');
    box.innerHTML =
      '<canvas class="c3-canvas" aria-label="롤러코스터 레일 질주"></canvas><canvas class="c3-lines" aria-hidden="true"></canvas>' +
      '<div class="c3-hud">' +
      '<div class="c3-top"><div class="c3-box c3-signals" data-signals></div>' +
      '<div class="c3-box c3-gap"><span>레일 여유</span><div class="c3-bar"><i data-gap></i></div></div>' +
      '<div class="c3-box c3-stock">레일 재료 <b data-stock>0</b></div>' +
      '<div class="c3-box c3-speed"><b data-speed>0</b> km/h</div></div>' +
      '<div class="c3-keys"><span><kbd>←</kbd><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd> 내 커서</span><span><kbd>Space</kbd> 레일 놓기 · 바위 · 나무 <b>탁!</b></span><span><kbd>Space</kbd> 누른 채 움직이면 연달아</span></div>' +
      (o.onQuit ? '<button type="button" class="c3-quit" data-quit>' + esc(o.quitLabel || '일어나기') + '</button>' : '') +
      '<div class="c3-labels" data-labels></div><div class="c3-big" data-big></div><div class="c3-vignette" data-vig></div><div class="c3-tip" data-tip></div>' +
      '<div class="c3-over" data-over></div></div>';
    var q = function (s) { return box.querySelector(s); };
    var canvas = q('.c3-canvas'), lines = q('.c3-lines'), lctx = lines.getContext('2d');
    var alive = true, offs = [];
    function on(t, ev, fn, cap) { t.addEventListener(ev, fn, cap); offs.push(function () { t.removeEventListener(ev, fn, cap); }); }
    if (o.onQuit) q('[data-quit]').onclick = function () { o.onQuit(); };

    /* ───────── 장면 ───────── */
    var engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    var scene = new B.Scene(engine);
    var sky = B.Color3.FromHexString(PAL.sky);
    scene.clearColor = new B.Color4(sky.r, sky.g, sky.b, 1);
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = sky; scene.fogStart = 30; scene.fogEnd = 60;
    var cam = new B.FreeCamera('cam', new V3(0, 9, -7), scene); cam.minZ = 0.3; cam.maxZ = 120; cam.fov = 0.85;
    var hemi = new B.HemisphericLight('h', new V3(0.2, 1, -0.3), scene); hemi.intensity = 0.72; hemi.groundColor = new B.Color3(0.45, 0.42, 0.5);
    var sun = new B.DirectionalLight('s', new V3(-0.45, -1, 0.5), scene); sun.intensity = 0.95;
    var shadows = new B.ShadowGenerator(1024, sun); shadows.usePercentageCloserFiltering = true; shadows.bias = 0.002; shadows.darkness = 0.35;

    var mats = {};
    function mat(hex, glow, alpha) {
      var k = hex + '|' + (glow || 0) + '|' + (alpha || 1);
      if (mats[k]) return mats[k];
      var m = new B.StandardMaterial('m' + k, scene);
      m.diffuseColor = B.Color3.FromHexString(hex); m.specularColor = new B.Color3(0.08, 0.08, 0.08);
      if (glow) m.emissiveColor = B.Color3.FromHexString(hex).scale(glow);
      if (alpha) m.alpha = alpha;
      return (mats[k] = m);
    }
    var protos = {};
    function proto(name, mesh, hex, cast) { mesh.material = mat(hex); mesh.position.y = -80; mesh.receiveShadows = true; if (cast) shadows.addShadowCaster(mesh); protos[name] = mesh; }
    proto('grassA', MB.CreateBox('gA', { width: S, height: 0.4, depth: S }, scene), PAL.grassA);
    proto('grassB', MB.CreateBox('gB', { width: S, height: 0.4, depth: S }, scene), PAL.grassB);
    proto('water', MB.CreateBox('wt', { width: S, height: 0.2, depth: S }, scene), PAL.water); protos.water.material = mat(PAL.water, 0.18);
    proto('rock', MB.CreateIcoSphere('rk', { radius: 0.62, subdivisions: 1, flat: true }, scene), PAL.rock, true);
    proto('rockHi', MB.CreateIcoSphere('rh', { radius: 0.32, subdivisions: 1, flat: true }, scene), PAL.rockHi, true);
    proto('trunk', MB.CreateCylinder('tk', { height: 0.7, diameter: 0.26, tessellation: 6 }, scene), PAL.trunk, true);
    proto('leaf', MB.CreateCylinder('lf', { height: 1.3, diameterTop: 0, diameterBottom: 1.15, tessellation: 7 }, scene), PAL.leaf, true);
    proto('leafHi', MB.CreateCylinder('lh', { height: 0.85, diameterTop: 0, diameterBottom: 0.8, tessellation: 7 }, scene), PAL.leafHi, true);
    proto('tuft', MB.CreateCylinder('tf', { height: 0.22, diameterTop: 0, diameterBottom: 0.16, tessellation: 4 }, scene), PAL.tuft);
    proto('tie', MB.CreateBox('ti', { width: 1.2, height: 0.1, depth: 0.2 }, scene), PAL.tie, true);
    proto('rail', MB.CreateBox('ra', { width: 0.09, height: 0.09, depth: S / 2 + 0.05 }, scene), PAL.rail, true);
    protos.rail.material = mat(PAL.rail); protos.rail.material.specularColor = new B.Color3(0.6, 0.6, 0.6);
    function inst(name, x, y, z) { var m = protos[name].createInstance(name + Math.random()); m.position.set(x || 0, y || 0, z || 0); return m; }
    function wx(x) { return (x - (C.COLS - 1) / 2) * S; }
    function wz(z) { return z * S; }
    function hash(a, b) { var h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); }
    var outer = MB.CreateGround('outer', { width: 120, height: 200 }, scene); outer.position.y = -0.41; outer.material = mat(PAL.outer); outer.receiveShadows = true;

    /* ───────── 판 ───────── */
    var st = C.create(o.seed != null ? o.seed : Math.floor(Math.random() * 1e9), [
      { name: o.me.name, color: o.me.color }, { name: o.partner.name, color: o.partner.color, bot: true }
    ]);
    var sfx = makeSound(), ended = false;

    /* ───────── 줄(땅 · 바위 · 나무 · 물 · 역 · 가장자리 숲) — 보이는 줄만 ───────── */
    var rowsBuilt = {}, deco = {}, built = { lo: 0, hi: -1 };
    function buildRow(z) {
      var list = [];
      for (var x = 0; x < C.COLS; x++) {
        var g = C.cell(st, x, z), px = wx(x), pz = wz(z), h = hash(x, z);
        if (g === C.WATER) { list.push(inst('water', px, -0.22, pz)); continue; }
        list.push(inst((x + z) % 2 ? 'grassA' : 'grassB', px, -0.2, pz));
        if (g === C.ROCK) {
          var rk = new B.TransformNode('rk', scene); rk.position.set(px, 0, pz);
          var a = inst('rock', 0, 0.4, 0); a.parent = rk; a.rotation.y = h * 6; a.scaling.set(1 + h * 0.2, 0.85 + h * 0.3, 1);
          var b2 = inst('rockHi', 0.2 - h * 0.4, 0.78, 0.1); b2.parent = rk;
          deco[C.key(x, z)] = rk; list.push(rk);
        } else if (g === C.TREE) {
          var tr = new B.TransformNode('tr', scene); tr.position.set(px + (h - 0.5) * 0.2, 0, pz);
          var t1 = inst('trunk', 0, 0.35, 0); t1.parent = tr; var t2 = inst('leaf', 0, 1.2, 0); t2.parent = tr; var t3 = inst('leafHi', 0, 1.85, 0); t3.parent = tr;
          var sc = 0.95 + h * 0.3; tr.scaling.set(sc, sc, sc); tr.rotation.y = h * 6;
          deco[C.key(x, z)] = tr; list.push(tr);
        } else if (h < 0.12) list.push(inst('tuft', px + (h - 0.06) * 6, 0.1, pz + 0.3));
        var sta = C.stationAt(st, x, z);
        if (sta) list.push(buildStation(sta));
      }
      [-1, -2, -3, C.COLS, C.COLS + 1, C.COLS + 2].forEach(function (xx) {   // 판 바깥 숲 (꾸밈)
        var hh = hash(xx + 50, z); if (hh > 0.6) return;
        var tn = new B.TransformNode('et', scene); tn.position.set(wx(xx) + (hh - 0.3) * 0.8, -0.2, wz(z));
        var e1 = inst('trunk', 0, 0.35, 0); e1.parent = tn; var e2 = inst('leaf', 0, 1.2, 0); e2.parent = tn; var e3 = inst('leafHi', 0, 1.85, 0); e3.parent = tn;
        var s2 = 1.1 + hh; tn.scaling.set(s2, s2, s2); list.push(tn);
      });
      rowsBuilt[z] = list;
    }
    function buildStation(sta) {
      var n = new B.TransformNode('st', scene); n.position.set(wx(sta.x), 0, wz(sta.z));
      var plat = MB.CreateBox('plat', { width: S * 1.2, height: 0.12, depth: S * 1.2 }, scene); plat.parent = n; plat.position.y = 0.02; plat.material = mat(PAL.station); plat.receiveShadows = true;
      var pole = MB.CreateCylinder('pole', { height: 2.2, diameter: 0.1 }, scene); pole.parent = n; pole.position.set(0.75, 1.1, 0.4); pole.material = mat('#4a4f63');
      var head = MB.CreateBox('head', { width: 0.34, height: 0.55, depth: 0.3 }, scene); head.parent = n; head.position.set(0.75, 2.3, 0.4); head.material = mat('#2b2f4a');
      var lamp = MB.CreateSphere('lamp', { diameter: 0.24, segments: 8 }, scene); lamp.parent = n; lamp.position.set(0.75, 2.33, 0.24);
      lamp.material = sta.reached ? mat(PAL.signalOn, 1) : mat(PAL.signalOff, 0.6);
      var flag = MB.CreateBox('flag', { width: 0.7, height: 0.4, depth: 0.04 }, scene); flag.parent = n; flag.position.set(-0.55, 1.7, 0.5); flag.material = mat('#f2f0ff');
      var fp = MB.CreateCylinder('fp', { height: 2, diameter: 0.06 }, scene); fp.parent = n; fp.position.set(-0.9, 1, 0.5); fp.material = mat('#4a4f63');
      [pole, head, flag].forEach(function (m) { shadows.addShadowCaster(m); });
      sta.lamp = lamp;
      return n;
    }
    function dropRow(z) { (rowsBuilt[z] || []).forEach(function (m) { m.dispose(); }); delete rowsBuilt[z]; }
    function updateRows(fz) {
      var lo = Math.max(0, Math.floor(fz) - 6), hi = Math.floor(fz) + 26;
      for (var z = built.lo; z < lo && z <= built.hi; z++) dropRow(z);
      for (var z2 = Math.max(lo, built.hi + 1); z2 <= hi; z2++) buildRow(z2);
      built.lo = lo; built.hi = Math.max(built.hi, hi);
      trackNodes.forEach(function (n, i) { if (n && st.track[i][1] < lo) { n.dispose(); trackNodes[i] = null; } });
    }

    /* ───────── 레일 (칸마다 반쪽 둘) ───────── */
    var trackNodes = [], drops = [];
    function dirTo(a, b) { return [b[0] - a[0], b[1] - a[1]]; }
    function buildTrack(i, drop) {
      if (trackNodes[i]) trackNodes[i].dispose();
      var t = st.track, p = t[i], dirs = [i > 0 ? dirTo(p, t[i - 1]) : [0, -1]];
      if (i < t.length - 1) dirs.push(dirTo(p, t[i + 1]));
      var n = new B.TransformNode('tk', scene); n.position.set(wx(p[0]), 0.02, wz(p[1]));
      dirs.forEach(function (d) {
        var alongZ = d[0] === 0;
        var tie = inst('tie', d[0] * S * 0.3, 0.05, d[1] * S * 0.3); tie.parent = n; tie.rotation.y = alongZ ? 0 : Math.PI / 2;
        [-0.4, 0.4].forEach(function (off) {
          var rl = inst('rail', d[0] * S * 0.25 + (alongZ ? off : 0), 0.14, d[1] * S * 0.25 + (alongZ ? 0 : off)); rl.parent = n;
          rl.rotation.y = alongZ ? 0 : Math.PI / 2;
        });
      });
      var mid = inst('tie', 0, 0.05, 0); mid.parent = n; mid.rotation.y = dirs[0][0] === 0 ? 0 : Math.PI / 2;
      if (drop) { n.position.y = 1.3; n.metadata = { dropT: 0 }; drops.push(n); }
      trackNodes[i] = n;
    }
    for (var ti = 0; ti < st.track.length; ti++) buildTrack(ti, false);

    /* ───────── 코스터 (차 + 타는 둘) ───────── */
    var car = new B.TransformNode('car', scene);
    (function () {
      var body = MB.CreateBox('b', { width: 1.1, height: 0.5, depth: 1.5 }, scene); body.parent = car; body.position.y = 0.45; body.material = mat(PAL.car);
      var stripe = MB.CreateBox('s', { width: 1.12, height: 0.1, depth: 1.52 }, scene); stripe.parent = car; stripe.position.y = 0.56; stripe.material = mat(PAL.carHi);
      var nose = MB.CreateCylinder('n', { height: 1.1, diameter: 0.5, tessellation: 14 }, scene); nose.parent = car; nose.rotation.z = Math.PI / 2; nose.position.set(0, 0.45, 0.75); nose.material = mat(PAL.car);
      var lamp = MB.CreateSphere('l', { diameter: 0.2, segments: 8 }, scene); lamp.parent = car; lamp.position.set(0, 0.55, 1.0); lamp.material = mat('#fff2a8', 1);
      [[-0.45, 0.5], [0.45, 0.5], [-0.45, -0.5], [0.45, -0.5]].forEach(function (w) { var wh = MB.CreateCylinder('w', { height: 0.1, diameter: 0.28, tessellation: 10 }, scene); wh.parent = car; wh.rotation.z = Math.PI / 2; wh.position.set(w[0], 0.17, w[1]); wh.material = mat('#2a2a33'); });
      [[o.me.color, 0.2], [o.partner.color, -0.45]].forEach(function (r) {
        var bd = MB.CreateCapsule('bd', { height: 0.55, radius: 0.18 }, scene); bd.parent = car; bd.position.set(0, 0.85, r[1]); bd.material = mat(r[0]);
        var hd = MB.CreateSphere('hd', { diameter: 0.32, segments: 8 }, scene); hd.parent = car; hd.position.set(0, 1.25, r[1]); hd.material = mat(PAL.skin);
      });
      car.getChildMeshes().forEach(function (m) { shadows.addShadowCaster(m); });
    })();

    /* ───────── 커서 둘 (내 색 · 짝 색) ───────── */
    function makeCursor(color) {
      var n = new B.TransformNode('cur', scene), m = mat(color, 0.45);
      [[0, S / 2], [0, -S / 2], [S / 2, 0], [-S / 2, 0]].forEach(function (p, i) {
        var bar = MB.CreateBox('cb', { width: i < 2 ? S : 0.14, height: 0.1, depth: i < 2 ? 0.14 : S }, scene); bar.parent = n; bar.position.set(p[0], 0.08, p[1]); bar.material = m;
      });
      var ghost = new B.TransformNode('gh', scene); ghost.parent = n;
      var gt = MB.CreateBox('gt', { width: 1.2, height: 0.1, depth: 0.2 }, scene); gt.parent = ghost; gt.position.y = 0.1; gt.material = mat(PAL.tie, 0.3, 0.55);
      [-0.4, 0.4].forEach(function (off) { var gr = MB.CreateBox('gr', { width: 0.09, height: 0.09, depth: S }, scene); gr.parent = ghost; gr.position.set(off, 0.16, 0); gr.material = mat(PAL.rail, 0.3, 0.55); });
      var ham = new B.TransformNode('ham', scene); ham.parent = n; ham.position.set(0.3, 1.2, -0.2);
      var hh = MB.CreateBox('hh', { width: 0.5, height: 0.24, depth: 0.24 }, scene); hh.parent = ham; hh.material = mat('#5d6475');
      var hd = MB.CreateBox('hd', { width: 0.1, height: 0.7, depth: 0.1 }, scene); hd.parent = ham; hd.position.set(0.12, -0.4, 0); hd.material = mat(PAL.trunk);
      return { node: n, ghost: ghost, ham: ham, swing: 0 };
    }
    var cursors = st.players.map(function (p) { return makeCursor(p.color); });
    var labels = st.players.map(function (p, i) {
      var d = document.createElement('div'); d.className = 'c3-name'; d.innerHTML = '<span class="c3-nm">' + esc(i ? p.name : '나') + '</span><span class="c3-say"></span>';
      q('[data-labels]').appendChild(d); return { el: d, say: d.querySelector('.c3-say') };
    });
    var marks = [0, 1, 2].map(function () { var m = MB.CreateBox('mk', { width: S * 0.9, height: 0.04, depth: S * 0.9 }, scene); var mm = new B.StandardMaterial('mk' + Math.random(), scene); mm.diffuseColor = B.Color3.FromHexString(PAL.gold); mm.emissiveColor = B.Color3.FromHexString(PAL.gold); mm.alpha = 0.45; m.material = mm; m.isVisible = false; return m; });

    /* ───────── 파편 · 글자 · 흔들림 ───────── */
    var bits = [], pops = [], squashing = [], shake = 0;
    function burst(x, y, z, hex, n, power) {
      for (var i = 0; i < n; i++) {
        var b = MB.CreateBox('bit', { size: 0.09 + Math.random() * 0.1 }, scene); b.material = mat(hex); b.position.set(x, y, z);
        var a = Math.random() * Math.PI * 2, sp = (0.6 + Math.random()) * (power || 1);
        bits.push({ m: b, v: new V3(Math.cos(a) * sp * 2, 2.2 + Math.random() * 3 * (power || 1), Math.sin(a) * sp * 2), life: 0.7 + Math.random() * 0.3, spin: (Math.random() - 0.5) * 12 });
      }
    }
    function project(v) {
      var w = engine.getRenderWidth(), h = engine.getRenderHeight();
      var p = V3.Project(v, B.Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(w, h));
      var k = canvas.clientWidth / w;
      return { x: p.x * k, y: p.y * k, ok: p.z > 0 && p.z < 1 };
    }
    function pop(x, y, z, text, cls) { var d = document.createElement('div'); d.className = 'c3-pop ' + (cls || ''); d.textContent = text; q('[data-labels]').appendChild(d); pops.push({ el: d, p: new V3(x, y, z), t: 0 }); }
    function big(text, ms, cls) { var el = q('[data-big]'); el.textContent = text; el.className = 'c3-big on ' + (cls || ''); clearTimeout(big.t); big.t = setTimeout(function () { el.className = 'c3-big'; }, ms || 900); }
    function tip(text) { var el = q('[data-tip]'); el.textContent = text; el.className = 'c3-tip on'; clearTimeout(tip.t); tip.t = setTimeout(function () { el.className = 'c3-tip'; }, 1500); }

    /* ───────── 입력: 방향키 한 번 = 한 칸 (누르고 있으면 반복) · Space 눌린 순간 + 누르고 있음 (e.code — 한글 자판에서도) ───────── */
    var keys = {}, pend = { dx: 0, dz: 0, act: false }, rep = { k: null, t: 0 };
    var CODE = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'act', KeyE: 'act' };
    var MOVE = { l: [-1, 0], r: [1, 0], u: [0, 1], d: [0, -1] };
    function push(k) { var m = MOVE[k]; pend.dx = m[0]; pend.dz = m[1]; }
    on(window, 'keydown', function (e) {
      var k = CODE[e.code]; if (!k || st.phase === 'ready' || ended) return;
      e.preventDefault(); e.stopPropagation();
      if (e.repeat) return;
      keys[k] = true;
      if (k === 'act') pend.act = true; else { push(k); rep.k = k; rep.t = 0.22; }
    }, true);
    on(window, 'keyup', function (e) { var k = CODE[e.code]; if (!k) return; if (st.phase !== 'ready' && !ended) e.stopPropagation(); keys[k] = false; if (rep.k === k) rep.k = null; }, true);
    on(window, 'blur', function () { keys = {}; rep.k = null; });

    /* ───────── HUD ───────── */
    function hud() {
      var s = '<span>신호등</span>'; for (var j = 0; j < SIGNALS; j++) s += '<i class="' + (j < st.signals ? 'on' : '') + '"></i>';
      if (st.signals > SIGNALS) s += '<b>+' + (st.signals - SIGNALS) + '</b>';
      q('[data-signals]').innerHTML = s;
      var g = C.gap(st), bar = q('[data-gap]');
      bar.style.width = Math.max(0, Math.min(1, g / 6)) * 100 + '%'; bar.className = g < 2 ? 'low' : '';
      q('[data-vig]').className = 'c3-vignette' + (g < 2 && st.phase === 'run' ? ' on' : '');
      q('[data-stock]').textContent = st.stock;
      q('[data-stock]').parentNode.className = 'c3-box c3-stock' + (st.stock === 0 ? ' empty' : '');
      q('[data-speed]').textContent = Math.round(st.v * S * 3.6 * 6);
    }

    function react(ev) {
      var me = ev.who === st.players[0];
      if (ev.type === 'hit' || ev.type === 'break') {
        var x = wx(ev.x), z = wz(ev.z), rock = ev.kind === C.ROCK, d = deco[C.key(ev.x, ev.z)];
        var cu = cursors[st.players.indexOf(ev.who)]; if (cu) cu.swing = 1;
        if (ev.type === 'hit') {
          burst(x, 0.6, z, rock ? PAL.rock : (Math.random() < 0.5 ? PAL.trunk : PAL.leaf), 6, 0.8);
          if (d) { d.metadata = d.metadata || {}; d.metadata.squash = 1; squashing.push(d); }
          shake = Math.max(shake, me ? (rock ? 0.18 : 0.12) : 0.05);
          if (me || Math.random() < 0.5) sfx.hit(ev.kind);
          if (me) pop(x, 1.6, z, ['탁!', '탁!', '퍽!'][Math.max(0, ev.left) % 3]);
        } else {
          burst(x, 0.6, z, rock ? PAL.rockHi : PAL.leafHi, 14, 1.3); burst(x, 0.6, z, rock ? PAL.rock : PAL.trunk, 8, 1);
          if (d) { d.dispose(); delete deco[C.key(ev.x, ev.z)]; }
          shake = Math.max(shake, me ? 0.28 : 0.1); sfx.brk(ev.kind);
          pop(x, 1.8, z, '+' + ev.gain + ' 재료', 'gold');
          dropRow(ev.z); if (ev.z >= built.lo && ev.z <= built.hi) buildRow(ev.z);
        }
      } else if (ev.type === 'place') {
        buildTrack(st.track.length - 1, true); if (st.track.length > 1) buildTrack(st.track.length - 2, false);
        if (me) { sfx.place(); shake = Math.max(shake, 0.06); } else if (Math.random() < 0.6) sfx.place();
      } else if (ev.type === 'nostock') { if (me) { sfx.nope(); tip('레일 재료가 없어요! 바위 · 나무를 부수면 생겨요'); } }
      else if (ev.type === 'station') {
        var sta = C.stationAt(st, ev.x, ev.z); if (sta && sta.lamp) sta.lamp.material = mat(PAL.signalOn, 1);
        ['#ffd257', '#f7a8b8', '#8ec5ff', '#36e07a', '#ff9f43'].forEach(function (h) { burst(wx(ev.x), 2, wz(ev.z), h, 6, 1.6); });
        sfx.station(); shake = Math.max(shake, 0.15);
        big(ev.n <= SIGNALS ? '신호등 ' + ev.n + '/' + SIGNALS + ' 켜짐!' : '역 ' + ev.n + ' 통과!', 1300, 'good');
      } else if (ev.type === 'go') { sfx.go(); sfx.startRumble(); big('출발!', 800, 'good'); }
      else if (ev.type === 'derail') { sfx.derail(); shake = 0.6; end(); }
    }

    /* ───────── 매 프레임 ───────── */
    var last = performance.now(), warnT = 0, carTilt = 0, focus = 2;
    function frame() {
      if (!alive) return;
      var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (st.phase === 'countdown' || st.phase === 'run') {
        if (rep.k) { rep.t -= dt; if (rep.t <= 0) { push(rep.k); rep.t = CFG.moveRepeat; } }
        var inp = { dx: pend.dx, dz: pend.dz, act: pend.act, hold: !!keys.act };
        if (inp.dx || inp.dz) sfx.move();
        pend = { dx: 0, dz: 0, act: false };
        C.step(st, dt, inp);
        st.events.slice().forEach(react);
        if (st.phase === 'countdown') big(String(Math.ceil(st.countdown)), 300);
        warnT -= dt;
        if (C.gap(st) < 2 && st.phase === 'run' && warnT <= 0) { sfx.warn(); warnT = 0.5; }
      }
      var k = (st.v - CFG.v0) / (CFG.vMax - CFG.v0);
      sfx.speed(k);
      // 코스터
      var cp = C.posAt(st, st.s), ah = C.posAt(st, st.s + 0.1), bh = C.posAt(st, st.s - 0.1);
      car.position.set(wx(cp.x), st.phase === 'run' ? Math.sin(now / 70) * 0.02 : 0, wz(cp.z));
      var want = Math.atan2(ah.x - bh.x, ah.z - bh.z);
      car.rotation.y += Math.atan2(Math.sin(want - car.rotation.y), Math.cos(want - car.rotation.y)) * Math.min(1, dt * 12);
      if (st.phase === 'over') { carTilt = Math.min(1.3, carTilt + dt * 3); car.rotation.z = carTilt; car.position.y = carTilt * 0.3; }
      // 카메라: 코스터 바로 뒤 위에서 앞을 본다. 빠를수록 시야가 넓어진다
      focus += (cp.z - focus) * Math.min(1, dt * 4);
      updateRows(focus);
      shake *= Math.pow(0.015, dt);
      var sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      cam.fov += ((0.82 + k * 0.3) - cam.fov) * Math.min(1, dt * 3);
      cam.position.set(wx(cp.x) * 0.45 + sx, 9.2 - k * 0.8 + sy, wz(focus) - 8.2);
      cam.setTarget(new V3(wx(cp.x) * 0.25 + sx * 0.5, 0, wz(focus) + 7.5));
      // 커서
      st.players.forEach(function (p, i) {
        var cu = cursors[i], tx = wx(p.x), tz = wz(p.z);
        cu.node.position.x += (tx - cu.node.position.x) * Math.min(1, dt * 22);
        cu.node.position.z += (tz - cu.node.position.z) * Math.min(1, dt * 22);
        cu.node.position.y = 0.02 + Math.abs(Math.sin(now / 260 + i)) * 0.05;
        var obs = C.isObstacle(st, p.x, p.z);
        cu.ghost.setEnabled(!obs && C.canPlace(st, p.x, p.z));
        cu.ham.setEnabled(obs || cu.swing > 0);
        cu.swing = Math.max(0, cu.swing - dt * 7);
        cu.ham.rotation.z = cu.swing > 0 ? -1.2 + 2.2 * cu.swing : 0.5 + Math.sin(now / 200) * 0.1;
        var s = project(new V3(cu.node.position.x, 1.9, cu.node.position.z));
        var L = labels[i]; L.el.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px)'; L.el.style.display = s.ok ? '' : 'none';
        var said = p.sayT > 0 ? p.say : '';
        if (L.say.textContent !== said) { L.say.textContent = said; L.say.className = 'c3-say' + (said ? ' on' : ''); }
      });
      // 놓을 수 있는 칸
      var e = C.trackEnd(st), mi = 0, low = C.gap(st) < 2 && st.phase === 'run';
      [[0, 1], [-1, 0], [1, 0]].forEach(function (d) {
        var x = e[0] + d[0], z = e[1] + d[1];
        if (!C.canPlace(st, x, z) || mi >= marks.length) return;
        var m = marks[mi++]; m.isVisible = true; m.position.set(wx(x), 0.03, wz(z));
        m.material.emissiveColor = B.Color3.FromHexString(low ? '#ff5a5a' : PAL.gold);
        m.material.alpha = 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(now / (low ? 70 : 180)));
      });
      for (; mi < marks.length; mi++) marks[mi].isVisible = false;
      // 레일 떨어지기 · 출렁 · 파편 · 글자
      drops = drops.filter(function (n) {
        if (n.isDisposed()) return false;
        n.metadata.dropT += dt / 0.14; var t = Math.min(1, n.metadata.dropT);
        n.position.y = 0.02 + 1.3 * (1 - t) * (1 - t);
        if (t >= 1) { burst(n.position.x, 0.15, n.position.z, PAL.dirt, 4, 0.5); return false; }
        return true;
      });
      squashing = squashing.filter(function (d) {
        if (d.isDisposed()) return false;
        d.metadata.squash = Math.max(0, d.metadata.squash - dt * 6);
        var sq = d.metadata.squash, base = d.metadata.base || (d.metadata.base = d.scaling.x);
        d.scaling.set(base * (1 + 0.2 * sq), base * (1 - 0.25 * sq), base * (1 + 0.2 * sq));
        return sq > 0;
      });
      bits = bits.filter(function (b) {
        b.life -= dt; b.v.y -= 13 * dt; b.m.position.addInPlace(b.v.scale(dt)); b.m.rotation.x += b.spin * dt; b.m.rotation.z += b.spin * dt;
        if (b.m.position.y < 0.04) { b.m.position.y = 0.04; b.v.scaleInPlace(0.4); b.v.y = Math.abs(b.v.y) * 0.3; }
        b.m.scaling.setAll(Math.max(0.01, Math.min(1, b.life * 2)));
        if (b.life <= 0) { b.m.dispose(); return false; } return true;
      });
      pops = pops.filter(function (pp) {
        pp.t += dt; var s = project(pp.p.add(new V3(0, pp.t * 1.2, 0)));
        pp.el.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px) scale(' + (1 + Math.max(0, 0.3 - pp.t)) + ')';
        pp.el.style.opacity = String(Math.max(0, 1 - pp.t / 0.8));
        if (pp.t > 0.8) { pp.el.remove(); return false; } return true;
      });
      drawLines(k);
      hud();
      scene.render();
    }
    function drawLines(k) {
      var w = lines.clientWidth, h = lines.clientHeight;
      if (lines.width !== w || lines.height !== h) { lines.width = w; lines.height = h; }
      lctx.clearRect(0, 0, w, h);
      if (st.phase !== 'run' || k < 0.2) return;
      var n = Math.floor(8 + k * 24), cx = w / 2, cy = h * 0.35;
      lctx.strokeStyle = 'rgba(255,255,255,' + (0.06 + k * 0.18) + ')'; lctx.lineWidth = 2;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, r0 = (0.45 + Math.random() * 0.3) * Math.max(w, h) * 0.5, len = 25 + k * 70 * Math.random();
        lctx.beginPath(); lctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); lctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len)); lctx.stroke();
      }
    }
    hud();
    engine.runRenderLoop(frame);
    var ro = window.ResizeObserver ? new ResizeObserver(function () { engine.resize(); }) : null;
    if (ro) ro.observe(box); else on(window, 'resize', function () { engine.resize(); });

    /* ───────── 시작 · 끝 ───────── */
    function over(html, wire) { var el = q('[data-over]'); el.innerHTML = html; el.hidden = false; if (wire) wire(el); }
    function start() { q('[data-over]').hidden = true; C.start(st); last = performance.now(); }
    function end() {
      if (ended) return;
      ended = true;
      var sc = C.score(st);
      setTimeout(function () {
        if (!alive) return;
        over('<div class="c3-card"><div class="c3-eyebrow">' + esc(wa(o.partner.name)) + ' 같이 · 탈선!</div>' +
          '<div class="c3-score">신호등 <b>' + Math.min(sc.signals, SIGNALS) + '</b>/' + SIGNALS + '</div>' +
          '<div class="c3-sub">' + sc.rows + '줄 달림 · ' + sc.seconds.toFixed(0) + '초 · 최고 ' + Math.round(sc.topSpeed * S * 3.6 * 6) + ' km/h · 가장 아슬아슬했던 여유 ' + (isFinite(st.minGap) ? st.minGap.toFixed(1) : '-') + '칸</div>' +
          '<div class="c3-row"><button type="button" class="c3-btn main" data-again>다시 달리기</button>' + (o.onQuit ? '<button type="button" class="c3-btn" data-q>' + esc(o.quitLabel || '일어나기') + '</button>' : '') + '</div></div>', function (el) {
          el.querySelector('[data-again]').onclick = function () { api.destroy(); var nx = mount(box, Object.assign({}, opts, { seed: null, autostart: true })); api.destroy = nx.destroy; api.state = nx.state; };
          var qq = el.querySelector('[data-q]'); if (qq) qq.onclick = function () { o.onQuit(); };
          el.querySelector('[data-again]').focus();
        });
        if (o.onEnd) o.onEnd(sc);
      }, 1300);
    }
    if (o.autostart) start();
    else over('<div class="c3-card"><div class="c3-eyebrow">롤러코스터 점검 · 둘이 · ' + esc(wa(o.partner.name)) + ' 같이</div>' +
      '<h2>코스터가 달려와요. 앞에 레일을 놓아요!</h2>' +
      '<ul class="c3-rules"><li><kbd>←</kbd><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd> 로 <b>내 커서</b>를 움직여요</li>' +
      '<li>레일 끝 옆 <b class="gold">빛나는 칸</b>에서 <kbd>Space</kbd> → 철컥! 레일 (앞 · 왼쪽 · 오른쪽 어디로든)</li>' +
      '<li>바위 · 나무 위에서 <kbd>Space</kbd> <b>탁탁탁</b> → 부수면 레일 재료가 생겨요</li>' +
      '<li><kbd>Space</kbd> 를 누른 채 움직이면 연달아 놓아요. 점점 빨라져요!</li>' +
      '<li>' + esc(o.partner.name) + '도 똑같이 놓고 부숴요. 누가 뭘 할지는 눈치껏! 역을 이으면 신호등이 켜져요.</li></ul>' +
      '<div class="c3-row"><button type="button" class="c3-btn main" data-go>출발!</button></div></div>', function (el) {
      var go = el.querySelector('[data-go]'); go.onclick = start; go.focus();
    });

    var api = {
      state: function () { return st; },
      destroy: function () {
        if (!alive) return;
        alive = false;
        offs.forEach(function (f) { f(); });
        if (ro) ro.disconnect();
        engine.stopRenderLoop(); scene.dispose(); engine.dispose(); sfx.close();
        box.innerHTML = '';
      }
    };
    return api;
  }

  DL.Coaster3D = { mount: mount, SIGNALS: SIGNALS };
})();
