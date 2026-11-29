/* rail-3d.js — 롤러코스터 레일 깔기 3D 화면 (영균 11/29 "생동감 · 스피디 · 3D 틱 · 카메라 좁게 · 탁탁탁 치고 나가는 느낌").
   규칙은 rail-run.js, 여기는 그리기 · 카메라 · 타격감(파편 · 흔들림 · 소리) · HUD 만. 섬과 같은 Babylon.
   DL.Rail3D.mount(box, opts) → { destroy, state }
     opts = { me: { name, color }, partner: { name, color }, seed?, onEnd?(score), onQuit?, quitLabel? }
   생김새는 도로랜드 것: 우든 코스터 레일 · 숲 · 옛 물길 · 코스터 차량 · 역의 신호등. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var PAL = {
    grassA: '#7fbf5a', grassB: '#74b352', dirt: '#8a6a44', water: '#3b8fd0', waterDeep: '#2f78b5',
    rock: '#8e95a3', rockHi: '#b6bcc8', trunk: '#7a5230', leaf: '#3f8f45', leafHi: '#5fb25a', tuft: '#5aa64a', flower: '#ffd257',
    tie: '#8b5a2b', rail: '#c9ced8', post: '#6b4423',
    car: '#e2553f', carHi: '#ff8a6b', wagon: '#e0aa3e', seat: '#2b2f4a', wheel: '#2a2a33', lamp: '#fff2a8',
    skin: '#f5d1b0', station: '#c98b4a', signalOff: '#c0392b', signalOn: '#36e07a', sky: '#9fd6f5'
  };
  var SIGNALS = 8;   // 롤러코스터 1단계 = 신호등 8개 (data.js stages.coaster)

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ga(name) { var ch = String(name).charCodeAt(String(name).length - 1); return name + (ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 ? '이' : '가'); }

  /* ───────── 소리 (Web Audio, 첫 클릭 뒤) ───────── */
  function makeSound() {
    var ac = null;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
    function env(node, t, peak, dur) { var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); node.connect(g); g.connect(ac.destination); return g; }
    function noise(dur, freq, peak) {
      var t = ac.currentTime, len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ac.createBufferSource(); src.buffer = buf;
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; src.connect(f);
      env(f, t, peak, dur); src.start(t);
    }
    function tone(freq, dur, type, peak, at) {
      var t = ac.currentTime + (at || 0), o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      env(o, t, peak || 0.2, dur); o.start(t); o.stop(t + dur + 0.05);
      return o;
    }
    function safe(fn) { return function () { if (!ac) return; try { if (ac.state === 'suspended') ac.resume(); fn.apply(null, arguments); } catch (e) { /* 소리가 막혀도 판은 돈다 */ } }; }
    return {
      hit: safe(function (kind) { if (kind === 1) { noise(0.12, 1800, 0.5); tone(140, 0.08, 'square', 0.08); } else { tone(95, 0.12, 'triangle', 0.4); noise(0.06, 900, 0.25); } }),
      brk: safe(function (kind) { noise(0.3, kind === 1 ? 2400 : 1200, 0.6); tone(kind === 1 ? 70 : 110, 0.25, 'triangle', 0.35); tone(880, 0.1, 'sine', 0.12, 0.08); }),
      place: safe(function () { tone(520, 0.06, 'square', 0.12); noise(0.08, 3000, 0.25); tone(260, 0.1, 'triangle', 0.2); }),
      take: safe(function () { tone(660, 0.07, 'sine', 0.15); tone(990, 0.08, 'sine', 0.12, 0.05); }),
      station: safe(function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.18, i * 0.09); }); }),
      warn: safe(function () { tone(330, 0.12, 'square', 0.08); }),
      derail: safe(function () { noise(0.8, 700, 0.7); tone(60, 0.6, 'sawtooth', 0.25); }),
      go: safe(function () { tone(392, 0.12, 'square', 0.12); tone(784, 0.25, 'square', 0.12, 0.12); }),
      close: function () { try { if (ac && ac.close) ac.close(); } catch (e) { /* */ } }
    };
  }

  function mount(box, opts) {
    var R = DL.RailRun, B = window.BABYLON;
    var o = Object.assign({ me: { name: '나', color: '#ff9f43' }, partner: { name: '민서', color: '#f7a8b8' } }, opts || {});
    box.classList.add('r3');
    box.innerHTML =
      '<canvas class="r3-canvas" aria-label="롤러코스터 레일 깔기"></canvas>' +
      '<div class="r3-hud">' +
      '<div class="r3-top"><div class="r3-signals" data-signals></div>' +
      '<div class="r3-gap"><span>레일 여유</span><div class="r3-bar"><i data-gap></i></div></div>' +
      '<div class="r3-stats"><span>물자칸 <b data-stock>0</b></span><span>들고 있음 <b data-carry>0</b>/' + R.CFG.carryMax + '</span><span data-clock>0.0</span></div></div>' +
      (o.onQuit ? '<button type="button" class="r3-quit" data-quit>' + esc(o.quitLabel || '일어나기') + '</button>' : '') +
      '<div class="r3-labels" data-labels></div><div class="r3-big" data-big></div><div class="r3-vignette" data-vig></div>' +
      '<div class="r3-keys"><span><kbd>←↑↓→</kbd> <kbd>WASD</kbd> 걷기</span><span><kbd>Space</kbd> 물자칸 옆: 레일 들기 · 빛나는 칸: 깔기 · 바위/나무 옆: <b>탁탁탁</b></span></div>' +
      '<div class="r3-pad"><button type="button" data-dir="0,-1" aria-label="위">▲</button><button type="button" data-dir="-1,0" aria-label="왼쪽">◀</button><button type="button" data-dir="0,1" aria-label="아래">▼</button><button type="button" data-dir="1,0" aria-label="오른쪽">▶</button><button type="button" class="act" data-act>탁!</button></div>' +
      '<div class="r3-over" data-over></div></div>';
    var q = function (s) { return box.querySelector(s); };
    var canvas = q('.r3-canvas');
    var alive = true, offs = [];
    function on(t, ev, fn, cap) { t.addEventListener(ev, fn, cap); offs.push(function () { t.removeEventListener(ev, fn, cap); }); }
    if (o.onQuit) q('[data-quit]').onclick = function () { o.onQuit(); };

    /* ───────── 장면 ───────── */
    var engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    var scene = new B.Scene(engine);
    var sky = B.Color3.FromHexString(PAL.sky);
    scene.clearColor = new B.Color4(sky.r, sky.g, sky.b, 1);
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = sky; scene.fogStart = 16; scene.fogEnd = 30;
    scene.ambientColor = new B.Color3(0.35, 0.35, 0.4);
    var cam = new B.FreeCamera('cam', new B.Vector3(0, 10, -8), scene);
    cam.fov = 0.78; cam.minZ = 0.3; cam.maxZ = 80;
    var hemi = new B.HemisphericLight('hemi', new B.Vector3(0.2, 1, -0.3), scene);
    hemi.intensity = 0.72; hemi.groundColor = new B.Color3(0.45, 0.42, 0.5);
    var sun = new B.DirectionalLight('sun', new B.Vector3(-0.45, -1, 0.55), scene);
    sun.intensity = 0.95; sun.position = new B.Vector3(10, 20, -10);
    var shadows = new B.ShadowGenerator(1024, sun);
    shadows.usePercentageCloserFiltering = true; shadows.bias = 0.002; shadows.darkness = 0.35;

    var mats = {};
    function mat(hex, emissive) {
      var k = hex + (emissive || '');
      if (mats[k]) return mats[k];
      var m = new B.StandardMaterial('m' + k, scene);
      m.diffuseColor = B.Color3.FromHexString(hex);
      m.specularColor = new B.Color3(0.08, 0.08, 0.08);
      if (emissive) m.emissiveColor = B.Color3.FromHexString(hex).scale(emissive);
      mats[k] = m;
      return m;
    }
    // 같은 모양은 원본 하나 + 여러 벌(instance). 원본은 땅 아래에 숨겨 둔다
    var protos = {};
    function proto(name, make, hex, cast) {
      var m = make(name); m.material = mat(hex); m.position.y = -60; m.receiveShadows = true;
      if (cast) shadows.addShadowCaster(m);
      protos[name] = m; return m;
    }
    var MB = B.MeshBuilder;
    proto('grassA', function (n) { return MB.CreateBox(n, { width: 1, height: 0.4, depth: 1 }, scene); }, PAL.grassA);
    proto('grassB', function (n) { return MB.CreateBox(n, { width: 1, height: 0.4, depth: 1 }, scene); }, PAL.grassB);
    proto('water', function (n) { return MB.CreateBox(n, { width: 1, height: 0.2, depth: 1 }, scene); }, PAL.water);
    protos.water.material = mat(PAL.water, 0.15);
    proto('rock', function (n) { return MB.CreateIcoSphere(n, { radius: 0.42, subdivisions: 1, flat: true }, scene); }, PAL.rock, true);
    proto('rockHi', function (n) { return MB.CreateIcoSphere(n, { radius: 0.22, subdivisions: 1, flat: true }, scene); }, PAL.rockHi, true);
    proto('trunk', function (n) { return MB.CreateCylinder(n, { height: 0.5, diameter: 0.18, tessellation: 6 }, scene); }, PAL.trunk, true);
    proto('leaf', function (n) { return MB.CreateCylinder(n, { height: 0.9, diameterTop: 0, diameterBottom: 0.8, tessellation: 7 }, scene); }, PAL.leaf, true);
    proto('leafHi', function (n) { return MB.CreateCylinder(n, { height: 0.6, diameterTop: 0, diameterBottom: 0.55, tessellation: 7 }, scene); }, PAL.leafHi, true);
    proto('tuft', function (n) { return MB.CreateCylinder(n, { height: 0.18, diameterTop: 0, diameterBottom: 0.12, tessellation: 4 }, scene); }, PAL.tuft);
    proto('flower', function (n) { return MB.CreateSphere(n, { diameter: 0.1, segments: 4 }, scene); }, PAL.flower);
    proto('tie', function (n) { return MB.CreateBox(n, { width: 0.16, height: 0.08, depth: 0.78 }, scene); }, PAL.tie, true);
    proto('rail', function (n) { return MB.CreateBox(n, { width: 0.5, height: 0.07, depth: 0.07 }, scene); }, PAL.rail, true);
    protos.rail.material = mat(PAL.rail); protos.rail.material.specularColor = new B.Color3(0.6, 0.6, 0.6);

    function inst(name, x, y, z) { var m = protos[name].createInstance(name + Math.random()); m.position.set(x, y, z); return m; }
    function wx(c) { return c + 0.5; }
    function wz(r) { return R.ROWS / 2 - r - 0.5; }
    function hash(c, r) { var h = Math.sin(c * 127.1 + r * 311.7) * 43758.5453; return h - Math.floor(h); }

    /* ───────── 판 상태 ───────── */
    var st = R.create(o.seed != null ? o.seed : Math.floor(Math.random() * 1e9), [
      { name: o.me.name, color: o.me.color }, { name: o.partner.name, color: o.partner.color, bot: true }
    ]);
    var started = false, ended = false, sfx = makeSound();

    /* ───────── 땅 · 바위 · 나무 · 역 (보이는 열만) ───────── */
    var cols = {}, deco = {}, built = { lo: 0, hi: -1 };
    function buildCol(c) {
      var list = [];
      for (var r = 0; r < R.ROWS; r++) {
        var g = R.cell(st, c, r), x = wx(c), z = wz(r), h = hash(c, r);
        if (g === R.WATER) { var w = inst('water', x, -0.22, z); list.push(w); continue; }
        list.push(inst((c + r) % 2 ? 'grassA' : 'grassB', x, -0.2, z));
        if (g === R.ROCK) {
          var rk = new B.TransformNode('rk', scene); rk.position.set(x, 0, z);
          var a = inst('rock', 0, 0.28, 0); a.parent = rk; a.rotation.y = h * 6; a.scaling.set(1 + h * 0.2, 0.85 + h * 0.3, 1);
          var b2 = inst('rockHi', 0.15 - h * 0.3, 0.52, 0.1); b2.parent = rk; b2.rotation.y = h * 3;
          deco[R.key(c, r)] = rk; list.push(rk);
        } else if (g === R.TREE) {
          var tr = new B.TransformNode('tr', scene); tr.position.set(x + (h - 0.5) * 0.15, 0, z + (hash(r, c) - 0.5) * 0.15);
          var t1 = inst('trunk', 0, 0.25, 0); t1.parent = tr;
          var t2 = inst('leaf', 0, 0.85, 0); t2.parent = tr;
          var t3 = inst('leafHi', 0, 1.3, 0); t3.parent = tr;
          var s = 0.9 + h * 0.35; tr.scaling.set(s, s, s); tr.rotation.y = h * 6;
          deco[R.key(c, r)] = tr; list.push(tr);
        } else if (h < 0.14) {
          list.push(inst('tuft', x + (h - 0.07) * 4, 0.09, z + (hash(r, c) - 0.5) * 0.6));
          if (h < 0.05) list.push(inst('flower', x + 0.2, 0.2, z - 0.15));
        }
        var sta = R.stationAt(st, c, r);
        if (sta) list.push(buildStation(sta));
      }
      cols[c] = list.concat(edgeDeco(c));
    }
    function buildStation(sta) {
      var n = new B.TransformNode('st', scene); n.position.set(wx(sta.c), 0, wz(sta.r));
      var plat = MB.CreateBox('plat', { width: 1.2, height: 0.12, depth: 1.2 }, scene); plat.parent = n; plat.position.y = 0.02; plat.material = mat(PAL.station); plat.receiveShadows = true;
      var pole = MB.CreateCylinder('pole', { height: 1.6, diameter: 0.08 }, scene); pole.parent = n; pole.position.set(0.45, 0.8, 0.45); pole.material = mat('#4a4f63');
      var head = MB.CreateBox('head', { width: 0.26, height: 0.42, depth: 0.22 }, scene); head.parent = n; head.position.set(0.45, 1.7, 0.45); head.material = mat('#2b2f4a');
      var lamp = MB.CreateSphere('lamp', { diameter: 0.17, segments: 8 }, scene); lamp.parent = n; lamp.position.set(0.45, 1.72, 0.33);
      lamp.material = sta.reached ? mat(PAL.signalOn, 1) : mat(PAL.signalOff, 0.6);
      var flag = MB.CreateBox('flag', { width: 0.5, height: 0.3, depth: 0.03 }, scene); flag.parent = n; flag.position.set(-0.4, 1.2, 0.5); flag.material = mat('#f2f0ff');
      var fp = MB.CreateCylinder('fp', { height: 1.4, diameter: 0.05 }, scene); fp.parent = n; fp.position.set(-0.65, 0.7, 0.5); fp.material = mat('#4a4f63');
      [pole, head, flag].forEach(function (m) { shadows.addShadowCaster(m); });
      sta.mesh = n; sta.lamp = lamp;
      return n;
    }
    // 판 바깥: 넓은 땅 한 장 + 위아래 가장자리 숲 (꾸밈 — 규칙에는 없는 칸)
    var outer = MB.CreateGround('outer', { width: 400, height: 60 }, scene);
    outer.position.y = -0.41; outer.material = mat('#5f9a45'); outer.receiveShadows = true;
    function edgeDeco(c) {
      var list = [];
      [-1, -2, R.ROWS, R.ROWS + 1].forEach(function (r) {
        var h = hash(c, r + 99), x = wx(c) + (h - 0.5) * 0.4, z = wz(r);
        if (h < 0.55) {
          var tr = new B.TransformNode('et', scene); tr.position.set(x, -0.2, z);
          var t1 = inst('trunk', 0, 0.25, 0); t1.parent = tr;
          var t2 = inst('leaf', 0, 0.85, 0); t2.parent = tr;
          var t3 = inst('leafHi', 0, 1.3, 0); t3.parent = tr;
          var s = 1.1 + h * 0.8; tr.scaling.set(s, s, s); list.push(tr);
        } else if (h < 0.7) { var rk = inst('rock', x, 0.0, z); rk.rotation.y = h * 9; list.push(rk); }
      });
      return list;
    }
    function dropCol(c) { (cols[c] || []).forEach(function (m) { m.dispose(); }); delete cols[c]; }
    function updateCols(fx) {
      var lo = Math.max(0, Math.floor(fx) - 13), hi = Math.floor(fx) + 17;
      for (var c = built.lo; c < lo && c <= built.hi; c++) dropCol(c);
      for (var c2 = Math.max(lo, built.hi + 1); c2 <= hi; c2++) buildCol(c2);
      for (var c3 = lo; c3 < built.lo; c3++) buildCol(c3);
      built.lo = lo; built.hi = Math.max(built.hi, hi);
    }

    /* ───────── 레일 (칸마다 반쪽 둘: 들어오는 쪽 · 나가는 쪽) ───────── */
    var trackNodes = [];
    var DIRV = { E: [1, 0], W: [-1, 0], N: [0, -1], S: [0, 1] };
    function dirTo(a, b) { return b[0] > a[0] ? 'E' : b[0] < a[0] ? 'W' : b[1] < a[1] ? 'N' : 'S'; }
    function buildTrack(i, drop) {
      if (trackNodes[i]) trackNodes[i].dispose();
      var t = st.track, p = t[i], dirs = [i > 0 ? dirTo(p, t[i - 1]) : 'W'];
      if (i < t.length - 1) dirs.push(dirTo(p, t[i + 1]));
      var n = new B.TransformNode('tk', scene); n.position.set(wx(p[0]), 0.02, wz(p[1]));
      dirs.forEach(function (d) {
        var v = DIRV[d], ax = v[0], az = -v[1], horiz = ax !== 0;
        var tie = inst('tie', ax * 0.3, 0.04, az * 0.3); tie.parent = n; tie.rotation.y = horiz ? 0 : Math.PI / 2;
        [-0.24, 0.24].forEach(function (off) {
          var rl = inst('rail', ax * 0.25 + (horiz ? 0 : off), 0.11, az * 0.25 + (horiz ? off : 0)); rl.parent = n;
          rl.rotation.y = horiz ? 0 : Math.PI / 2;
        });
      });
      var mid = inst('tie', 0, 0.04, 0); mid.parent = n; mid.rotation.y = dirs[0] === 'E' || dirs[0] === 'W' ? 0 : Math.PI / 2;
      if (drop) { n.position.y = 0.9; n.metadata = { dropT: 0 }; drops.push(n); }
      trackNodes[i] = n;
    }
    var drops = [];

    /* ───────── 열차 (코스터 차량 + 물자칸) ───────── */
    function carMesh(color, wagon) {
      var n = new B.TransformNode('car', scene);
      var body = MB.CreateBox('b', { width: 0.86, height: 0.38, depth: 0.6 }, scene); body.parent = n; body.position.y = 0.36; body.material = mat(color);
      var stripe = MB.CreateBox('s', { width: 0.88, height: 0.08, depth: 0.62 }, scene); stripe.parent = n; stripe.position.y = 0.44; stripe.material = mat(wagon ? '#fff1c9' : PAL.carHi);
      [[-0.28, -0.3], [0.28, -0.3], [-0.28, 0.3], [0.28, 0.3]].forEach(function (w) {
        var wh = MB.CreateCylinder('w', { height: 0.08, diameter: 0.24, tessellation: 10 }, scene); wh.parent = n; wh.rotation.x = Math.PI / 2; wh.position.set(w[0], 0.16, w[1]); wh.material = mat(PAL.wheel);
      });
      if (!wagon) {
        var seat = MB.CreateBox('seat', { width: 0.32, height: 0.18, depth: 0.48 }, scene); seat.parent = n; seat.position.set(-0.12, 0.6, 0); seat.material = mat(PAL.seat);
        var nose = MB.CreateCylinder('nose', { height: 0.6, diameter: 0.38, tessellation: 12 }, scene); nose.parent = n; nose.rotation.x = Math.PI / 2; nose.position.set(0.42, 0.36, 0); nose.material = mat(color);
        var lamp = MB.CreateSphere('l', { diameter: 0.16, segments: 8 }, scene); lamp.parent = n; lamp.position.set(0.62, 0.42, 0); lamp.material = mat(PAL.lamp, 1);
        var bar = MB.CreateTorus('bar', { diameter: 0.36, thickness: 0.04, tessellation: 16 }, scene); bar.parent = n; bar.rotation.z = Math.PI / 2; bar.position.set(0.02, 0.62, 0); bar.material = mat('#ffd257');
      }
      n.getChildMeshes().forEach(function (m) { shadows.addShadowCaster(m); m.receiveShadows = true; });
      return n;
    }
    var engineNode = carMesh(PAL.car, false), wagonNode = carMesh(PAL.wagon, true);
    var stack = [];
    for (var si = 0; si < 9; si++) {
      var sb = MB.CreateBox('stk', { width: 0.62, height: 0.06, depth: 0.12 }, scene); sb.parent = wagonNode;
      sb.position.set(0, 0.6 + Math.floor(si / 3) * 0.07, -0.16 + (si % 3) * 0.16); sb.material = mat(PAL.tie); stack.push(sb);
    }
    var trainTilt = 0;

    /* ───────── 사람 ───────── */
    function person(p) {
      var n = new B.TransformNode('kid', scene);
      var body = MB.CreateCapsule('body', { height: 0.62, radius: 0.2 }, scene); body.parent = n; body.position.y = 0.36; body.material = mat(p.color);
      var head = MB.CreateSphere('head', { diameter: 0.38, segments: 10 }, scene); head.parent = n; head.position.y = 0.86; head.material = mat(PAL.skin);
      var cap = MB.CreateSphere('cap', { diameter: 0.4, segments: 10, slice: 0.5 }, scene); cap.parent = n; cap.position.y = 0.9; cap.material = mat(p.color);
      var bill = MB.CreateBox('bill', { width: 0.2, height: 0.03, depth: 0.26 }, scene); bill.parent = n; bill.position.set(0.2, 0.92, 0); bill.material = mat(p.color);
      [-0.08, 0.08].forEach(function (z) { var e = MB.CreateSphere('eye', { diameter: 0.05, segments: 4 }, scene); e.parent = n; e.position.set(0.18, 0.86, z); e.material = mat('#1d1f33'); });
      var arm = new B.TransformNode('arm', scene); arm.parent = n; arm.position.set(0.05, 0.55, -0.24);
      var handle = MB.CreateBox('h', { width: 0.06, height: 0.42, depth: 0.06 }, scene); handle.parent = arm; handle.position.y = 0.18; handle.material = mat(PAL.trunk);
      var hh = MB.CreateBox('hh', { width: 0.24, height: 0.12, depth: 0.12 }, scene); hh.parent = arm; hh.position.y = 0.4; hh.material = mat('#5d6475');
      var carry = [];
      for (var k = 0; k < 3; k++) { var c = MB.CreateBox('c', { width: 0.12, height: 0.06, depth: 0.55 }, scene); c.parent = n; c.position.set(0, 1.12 + k * 0.08, 0); c.material = mat(PAL.tie); carry.push(c); }
      n.getChildMeshes().forEach(function (m) { shadows.addShadowCaster(m); });
      var label = document.createElement('div'); label.className = 'r3-name'; label.innerHTML = esc(p.bot ? p.name : '▼ ' + p.name) + '<span class="r3-say"></span>';
      q('[data-labels]').appendChild(label);
      return { node: n, arm: arm, carry: carry, label: label, say: label.querySelector('.r3-say'), swing: 0, bob: 0 };
    }
    var kids = st.players.map(person);

    /* ───────── 깔 수 있는 칸 표시 ───────── */
    var marks = [0, 1, 2].map(function () {
      var m = MB.CreateBox('mark', { width: 0.9, height: 0.04, depth: 0.9 }, scene);
      var mm = new B.StandardMaterial('mk' + Math.random(), scene); mm.diffuseColor = B.Color3.FromHexString('#ffd257'); mm.emissiveColor = B.Color3.FromHexString('#ffd257'); mm.alpha = 0.5;
      m.material = mm; m.isVisible = false; return m;
    });

    /* ───────── 파편 · 흔들림 · 글자 ───────── */
    var bits = [], shake = 0;
    function burst(x, y, z, hex, n, power) {
      for (var i = 0; i < n; i++) {
        var b = MB.CreateBox('bit', { size: 0.07 + Math.random() * 0.07 }, scene);
        b.material = mat(hex); b.position.set(x, y, z);
        var a = Math.random() * Math.PI * 2, sp = (0.6 + Math.random()) * (power || 1);
        bits.push({ m: b, v: new B.Vector3(Math.cos(a) * sp * 1.6, 2 + Math.random() * 2.5 * (power || 1), Math.sin(a) * sp * 1.6), life: 0.7 + Math.random() * 0.3, spin: (Math.random() - 0.5) * 12 });
      }
    }
    function pop(x, y, z, text, cls) {
      var d = document.createElement('div'); d.className = 'r3-pop ' + (cls || ''); d.textContent = text;
      q('[data-labels]').appendChild(d);
      pops.push({ el: d, p: new B.Vector3(x, y, z), t: 0 });
    }
    var pops = [];
    function project(v) {
      var w = engine.getRenderWidth(), h = engine.getRenderHeight();
      var p = B.Vector3.Project(v, B.Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(w, h));
      var k = canvas.clientWidth / w;
      return { x: p.x * k, y: p.y * k, ok: p.z > 0 && p.z < 1 };
    }
    function big(text, ms, cls) {
      var el = q('[data-big]'); el.textContent = text; el.className = 'r3-big on ' + (cls || '');
      clearTimeout(big.t); big.t = setTimeout(function () { el.className = 'r3-big'; }, ms || 900);
    }

    /* ───────── 입력 (e.code — 한글 자판에서도) ───────── */
    var keys = {}, pressQueued = false, padDir = [0, 0], padHeld = false;
    var CODE = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', KeyW: 'u', KeyS: 'd', KeyA: 'l', KeyD: 'r', Space: 'act', KeyE: 'act', Enter: 'act' };
    on(window, 'keydown', function (e) {
      var k = CODE[e.code]; if (!k || !alive) return;
      if (!started || ended) return;   // 시작 전 · 끝난 뒤엔 단추가 받는다
      e.preventDefault(); e.stopPropagation();
      if (k === 'act' && !keys.act) pressQueued = true;
      keys[k] = true;
    }, true);
    on(window, 'keyup', function (e) { var k = CODE[e.code]; if (!k) return; if (started && !ended) e.stopPropagation(); keys[k] = false; }, true);
    on(window, 'blur', function () { keys = {}; });
    box.querySelectorAll('.r3-pad [data-dir]').forEach(function (bt) {
      var d = bt.dataset.dir.split(',').map(Number);
      on(bt, 'pointerdown', function (e) { e.preventDefault(); padDir = d; });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { on(bt, ev, function () { padDir = [0, 0]; }); });
    });
    var actBtn = q('.r3-pad [data-act]');
    on(actBtn, 'pointerdown', function (e) { e.preventDefault(); pressQueued = true; padHeld = true; });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { on(actBtn, ev, function () { padHeld = false; }); });
    function input() {
      var mx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0) + padDir[0], my = (keys.d ? 1 : 0) - (keys.u ? 1 : 0) + padDir[1];
      var inp = { mx: mx, my: my, press: pressQueued, held: !!keys.act || padHeld };
      pressQueued = false;
      return inp;
    }

    /* ───────── HUD ───────── */
    function hud() {
      var lamps = '';
      for (var i = 0; i < SIGNALS; i++) lamps += '<i class="' + (i < st.signals ? 'on' : '') + '"></i>';
      q('[data-signals]').innerHTML = '<span>신호등</span>' + lamps + (st.signals > SIGNALS ? '<b>+' + (st.signals - SIGNALS) + '</b>' : '');
      var g = R.gap(st), bar = q('[data-gap]');
      bar.style.width = Math.max(0, Math.min(1, g / 7)) * 100 + '%';
      bar.className = g < 2.5 ? 'low' : '';
      q('[data-vig]').className = 'r3-vignette' + (g < 2.5 && st.phase === 'run' ? ' on' : '');
      q('[data-stock]').textContent = st.stock;
      q('[data-carry]').textContent = st.players[0].carry;
      q('[data-clock]').textContent = st.phase === 'countdown' ? '' : st.runT.toFixed(1) + '초';
    }
    hud();

    /* ───────── 사건 → 타격감 ───────── */
    function react(ev) {
      if (ev.type === 'hit' || ev.type === 'break') {
        var x = wx(ev.c), z = wz(ev.r), rock = ev.kind === R.ROCK, d = deco[R.key(ev.c, ev.r)];
        var me = ev.who === st.players[0];
        var kid = kids[st.players.indexOf(ev.who)]; if (kid) kid.swing = 1;
        if (ev.type === 'hit') {
          burst(x, 0.5, z, rock ? PAL.rock : (Math.random() < 0.5 ? PAL.trunk : PAL.leaf), rock ? 6 : 5, 0.8);
          if (d) { d.metadata = { squash: 1 }; squashing.push(d); }
          shake = Math.max(shake, me ? (rock ? 0.13 : 0.09) : 0.04);
          if (me || Math.random() < 0.5) sfx.hit(ev.kind);
          if (me) pop(x, 1.2, z, ['탁!', '탁!', '퍽!'][ev.left % 3]);
        } else {
          burst(x, 0.5, z, rock ? PAL.rockHi : PAL.leafHi, 14, 1.3);
          burst(x, 0.5, z, rock ? PAL.rock : PAL.trunk, 8, 1);
          if (d) { d.dispose(); delete deco[R.key(ev.c, ev.r)]; }
          shake = Math.max(shake, me ? 0.22 : 0.08);
          sfx.brk(ev.kind);
          pop(x, 1.3, z, '+1 레일', 'gain');
          // 칸이 풀로 바뀐다
          dropCol(ev.c); if (ev.c >= built.lo && ev.c <= built.hi) buildCol(ev.c);
        }
      } else if (ev.type === 'place') {
        buildTrack(st.track.length - 1, true);
        if (st.track.length > 1) buildTrack(st.track.length - 2, false);
        if (ev.who === st.players[0]) { sfx.place(); shake = Math.max(shake, 0.05); } else if (Math.random() < 0.6) sfx.place();
      } else if (ev.type === 'take') {
        if (ev.who === st.players[0]) { sfx.take(); var wp = R.wagonPos(st); pop(wp.x, 1.2, R.ROWS / 2 - wp.y, '레일 +' + ev.n, 'gain'); }
      } else if (ev.type === 'station') {
        var sta = R.stationAt(st, ev.c, ev.r);
        if (sta && sta.lamp) sta.lamp.material = mat(PAL.signalOn, 1);
        ['#ffd257', '#f7a8b8', '#8ec5ff', '#36e07a', '#ff9f43'].forEach(function (h) { burst(wx(ev.c), 1.5, wz(ev.r), h, 6, 1.6); });
        sfx.station(); shake = Math.max(shake, 0.12);
        big(ev.n <= SIGNALS ? '신호등 ' + ev.n + '/' + SIGNALS + ' 켜짐!' : '역 ' + ev.n + ' 통과!', 1300, 'good');
      } else if (ev.type === 'go') { sfx.go(); big('출발!', 800, 'good'); }
      else if (ev.type === 'derail') { sfx.derail(); shake = 0.5; end(); }
    }
    var squashing = [];

    /* ───────── 매 프레임 ───────── */
    var focus = 4, last = performance.now(), warnT = 0;
    for (var ti = 0; ti < st.track.length; ti++) buildTrack(ti, false);
    function frame() {
      if (!alive) return;
      var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (started && !ended) {
        R.step(st, dt, input());
        st.events.slice().forEach(react);
        if (st.phase === 'countdown') big(String(Math.ceil(st.countdown)), 300);
        warnT -= dt;
        if (R.gap(st) < 2.5 && st.phase === 'run' && warnT <= 0) { sfx.warn(); warnT = 0.6; }
      }
      // 카메라: 열차와 나 사이, 조금 앞을 본다
      var ep = R.posAt(st, st.s), me = st.players[0];
      var want = ep.x + 2.4 + Math.max(-1, Math.min(4, me.x - ep.x - 2)) * 0.55;
      focus += (want - focus) * Math.min(1, dt * 2.5);
      updateCols(focus);
      var sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      shake *= Math.pow(0.02, dt);
      cam.position.set(focus - 0.6 + sx, 9.6 + sy, -8.4);
      cam.setTarget(new B.Vector3(focus + 0.4 + sx * 0.5, 0, 0.6));
      // 열차
      var wp = R.wagonPos(st), ahead = R.posAt(st, st.s + 0.08), behind = R.posAt(st, st.s - 0.08);
      var bob = st.phase === 'run' ? Math.sin(now / 90) * 0.015 : 0;
      engineNode.position.set(ep.x, bob, R.ROWS / 2 - ep.y);
      engineNode.rotation.y = Math.atan2(ahead.y - behind.y, ahead.x - behind.x);
      var wa = R.posAt(st, st.s - 1.07), wb = R.posAt(st, st.s - 1.23);
      wagonNode.position.set(wp.x, -bob, R.ROWS / 2 - wp.y);
      wagonNode.rotation.y = Math.atan2(wa.y - wb.y, wa.x - wb.x);
      if (st.phase === 'lose') { trainTilt = Math.min(1.2, trainTilt + dt * 3); engineNode.rotation.z = trainTilt; engineNode.position.y = trainTilt * 0.2; }
      stack.forEach(function (b, i) { b.isVisible = i < st.stock; });
      // 사람
      st.players.forEach(function (p, i) {
        var k = kids[i];
        if (p.moving) k.bob += dt * 14;
        k.node.position.set(p.x, p.moving ? Math.abs(Math.sin(k.bob)) * 0.08 : 0, R.ROWS / 2 - p.y);
        var target = p.dir, cur = k.node.rotation.y, diff = Math.atan2(Math.sin(target - cur), Math.cos(target - cur));
        k.node.rotation.y = cur + diff * Math.min(1, dt * 16);
        k.swing = Math.max(0, k.swing - dt * 7);
        k.arm.rotation.z = k.swing > 0 ? -1.5 + 2.6 * k.swing : 0.5;   // 탁: 뒤로 들었다가 앞으로 내리친다
        k.carry.forEach(function (c, j) { c.isVisible = j < p.carry; });
        var s = project(new B.Vector3(p.x, 1.45 + p.carry * 0.08, R.ROWS / 2 - p.y));
        k.label.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px)';
        k.label.style.display = s.ok ? '' : 'none';
        var said = p.sayT > 0 ? p.say : '';
        if (k.say.textContent !== said) { k.say.textContent = said; k.say.className = 'r3-say' + (said ? ' on' : ''); }
      });
      // 깔 수 있는 칸
      var e = R.trackEnd(st), mi = 0, low = R.gap(st) < 2.5 && st.phase === 'run';
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var c = e[0] + d[0], r = e[1] + d[1];
        if (!R.canPlace(st, c, r) || mi >= marks.length) return;
        var m = marks[mi++]; m.isVisible = true; m.position.set(wx(c), 0.03 + Math.sin(now / 160) * 0.02, wz(r));
        m.material.emissiveColor = B.Color3.FromHexString(low ? '#ff5a5a' : '#ffd257');
        m.material.alpha = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(now / (low ? 70 : 180)));
      });
      for (; mi < marks.length; mi++) marks[mi].isVisible = false;
      // 레일 떨어지기 · 바위 출렁 · 파편 · 글자
      drops = drops.filter(function (n) {
        n.metadata.dropT += dt / 0.16; var t = Math.min(1, n.metadata.dropT);
        n.position.y = 0.02 + 0.9 * (1 - t) * (1 - t);
        if (t >= 1) { burst(n.position.x, 0.1, n.position.z, PAL.dirt, 4, 0.5); return false; }
        return true;
      });
      squashing = squashing.filter(function (d) {
        if (d.isDisposed()) return false;
        d.metadata.squash = Math.max(0, d.metadata.squash - dt * 6);
        var s = d.metadata.squash, base = d.metadata.base || (d.metadata.base = d.scaling.x);
        d.scaling.set(base * (1 + 0.18 * s), base * (1 - 0.22 * s), base * (1 + 0.18 * s));
        return s > 0;
      });
      bits = bits.filter(function (b) {
        b.life -= dt; b.v.y -= 12 * dt;
        b.m.position.addInPlace(b.v.scale(dt)); b.m.rotation.x += b.spin * dt; b.m.rotation.z += b.spin * dt;
        if (b.m.position.y < 0.03) { b.m.position.y = 0.03; b.v.scaleInPlace(0.4); b.v.y = Math.abs(b.v.y) * 0.3; }
        b.m.scaling.setAll(Math.max(0.01, Math.min(1, b.life * 2)));
        if (b.life <= 0) { b.m.dispose(); return false; }
        return true;
      });
      pops = pops.filter(function (pp) {
        pp.t += dt; var s = project(pp.p.add(new B.Vector3(0, pp.t * 0.9, 0)));
        pp.el.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px) scale(' + (1 + Math.max(0, 0.3 - pp.t)) + ')';
        pp.el.style.opacity = String(Math.max(0, 1 - pp.t / 0.9));
        if (pp.t > 0.9) { pp.el.remove(); return false; }
        return true;
      });
      hud();
      scene.render();
    }
    engine.runRenderLoop(frame);
    var ro = window.ResizeObserver ? new ResizeObserver(function () { engine.resize(); }) : null;
    if (ro) ro.observe(box); else on(window, 'resize', function () { engine.resize(); });

    /* ───────── 시작 · 끝 ───────── */
    function over(html, wire) { var el = q('[data-over]'); el.innerHTML = html; el.hidden = false; if (wire) wire(el); }
    function start() {
      q('[data-over]').hidden = true; started = true; last = performance.now(); canvas.focus && canvas.focus();
    }
    function end() {
      ended = true;
      var sc = R.score(st);
      setTimeout(function () {
        if (!alive) return;
        over('<div class="r3-card"><div class="r3-eyebrow">' + esc(o.partner.name) + '와 같이 · 탈선!</div>' +
          '<div class="r3-score">신호등 <b>' + Math.min(sc.signals, SIGNALS) + '</b>/' + SIGNALS + (sc.signals > SIGNALS ? ' · 그 뒤로 역 ' + (sc.signals - SIGNALS) + '개' : '') + '</div>' +
          '<div class="r3-sub">' + sc.distance + '칸 달림 · ' + sc.seconds.toFixed(0) + '초 · 가장 아슬아슬했던 순간 여유 ' + (isFinite(st.minGap) ? st.minGap.toFixed(1) : '-') + '칸</div>' +
          '<div class="r3-row"><button type="button" class="r3-btn main" data-again>다시 달리기</button>' + (o.onQuit ? '<button type="button" class="r3-btn" data-q>' + esc(o.quitLabel || '일어나기') + '</button>' : '') + '</div></div>', function (el) {
          el.querySelector('[data-again]').onclick = function () { api.destroy(); var next = mount(box, Object.assign({}, opts, { seed: null, autostart: true })); api.destroy = next.destroy; api.state = next.state; };
          var qq = el.querySelector('[data-q]'); if (qq) qq.onclick = function () { o.onQuit(); };
          el.querySelector('[data-again]').focus();
        });
        if (o.onEnd) o.onEnd(sc);
      }, 1400);
    }
    if (o.autostart) start();
    else over('<div class="r3-card"><div class="r3-eyebrow">롤러코스터 점검 · 둘이 · ' + esc(o.partner.name) + '와 같이</div>' +
      '<h2>열차가 멈추지 않아요. 레일을 이어 깔아요!</h2>' +
      '<ul class="r3-rules"><li><b>물자칸</b>(노란 차) 옆에서 <kbd>Space</kbd> → 레일 들기</li><li>레일 끝 옆 <b class="gold">빛나는 칸</b>에 서서 <kbd>Space</kbd> → 철컥! 깔기</li>' +
      '<li>바위 · 나무 옆에서 <kbd>Space</kbd> <b>탁탁탁</b> → 부수면 물자칸에 레일 +1</li><li>역에 닿을 때마다 롤러코스터 <b>신호등</b>이 하나씩 켜져요. ' + esc(ga(o.partner.name)) + ' 내가 안 하는 쪽 일을 맡아요.</li></ul>' +
      '<div class="r3-row"><button type="button" class="r3-btn main" data-go>출발!</button></div></div>', function (el) {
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

  DL.Rail3D = { mount: mount, SIGNALS: SIGNALS };
})();
