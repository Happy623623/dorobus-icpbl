/* coaster-3d.js — 롤러코스터 질주 3D 화면 (영균 11/29 "순간순간 피하는 느낌 · 속도감 · 점점 빨라지게").
   규칙은 coaster-run.js, 여기는 그리기 · 따라가는 카메라 · 속도감(시야 넓어짐 · 속도선 · 흔들림) · 소리 · HUD 만. 섬과 같은 Babylon.
   DL.Coaster3D.mount(box, opts) → { destroy, state }
     opts = { me: { name, color }, partner: { name, color }, seed?, autostart?, onEnd?(score), onQuit?, quitLabel? }
   생김새는 도로랜드 것: 숲 위를 달리는 우든 코스터 · 나무 받침 · 역 문의 신호등. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var PAL = {
    sky: '#9fd6f5', ground: '#6aa84f', groundFar: '#5c9a45', tie: '#8b5a2b', rail: '#d5d9e2', post: '#7a4e2a',
    trunk: '#7a5230', leaf: '#3f8f45', leafHi: '#5fb25a', rock: '#8e95a3',
    car: '#e2553f', carHi: '#ff8a6b', seat: '#2b2f4a', skin: '#f5d1b0',
    log: '#7b4f2a', logEnd: '#c79a62', gap: '#1b1410', crack: '#ff7a2f', bar: '#ffd257', barDark: '#2b2f4a',
    gear: '#ffc93c', gateWood: '#a8743f', signalOff: '#c0392b', signalOn: '#36e07a'
  };
  var SIGNALS = 8, SEG = 4, NSEG = 44;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function wa(name) { var ch = String(name).charCodeAt(String(name).length - 1); return name + (ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 ? '과' : '와'); }
  function ga(name) { var ch = String(name).charCodeAt(String(name).length - 1); return name + (ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 ? '이' : '가'); }
  function trackY(z) { return 1.3 + 0.9 * Math.sin(z / 38) + 0.35 * Math.sin(z / 13.7); }   // 언덕을 오르내리는 레일

  /* ───────── 소리 (Web Audio, 출발 단추를 누른 뒤) ───────── */
  function makeSound() {
    var ac = null, rumble = null;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
    function env(node, t, peak, dur) { var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); node.connect(g); g.connect(ac.destination); }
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
        var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 200;
        var g = ac.createGain(); g.gain.value = 0.05;
        s.connect(f); f.connect(g); g.connect(ac.destination); s.start();
        rumble = { s: s, f: f, g: g };
      }),
      speed: function (k) { if (rumble) { rumble.f.frequency.value = 160 + k * 900; rumble.g.gain.value = 0.04 + k * 0.06; } },
      lane: safe(function () { noise(0.12, 2500, 0.18); }),
      jump: safe(function () { tone(300, 0.25, 'square', 0.1, 0, 700); }),
      duck: safe(function () { tone(500, 0.18, 'square', 0.08, 0, 220); }),
      part: safe(function (n) { tone(880 + (n % 8) * 60, 0.12, 'triangle', 0.18); tone(1320 + (n % 8) * 60, 0.1, 'sine', 0.1, 0.05); }),
      dodge: safe(function () { tone(1200, 0.06, 'sine', 0.06); }),
      crash: safe(function () { noise(0.5, 900, 0.7); tone(90, 0.4, 'sawtooth', 0.25, 0, 40); }),
      station: safe(function (ok) { (ok ? [523, 659, 784, 1046] : [392, 330]).forEach(function (f, i) { tone(f, 0.24, 'triangle', 0.18, i * 0.09); }); }),
      go: safe(function () { tone(392, 0.12, 'square', 0.12); tone(784, 0.3, 'square', 0.12, 0.14); }),
      close: function () { try { if (rumble) rumble.s.stop(); if (ac && ac.close) ac.close(); } catch (e) { /* */ } }
    };
  }

  function mount(box, opts) {
    var C = DL.CoasterRun, B = window.BABYLON, CFG = C.CFG;
    var o = Object.assign({ me: { name: '나', color: '#ff9f43' }, partner: { name: '민서', color: '#f7a8b8' } }, opts || {});
    box.classList.add('c3');
    box.innerHTML =
      '<canvas class="c3-canvas" aria-label="롤러코스터 질주"></canvas><canvas class="c3-lines" aria-hidden="true"></canvas>' +
      '<div class="c3-hud">' +
      '<div class="c3-top"><div class="c3-box c3-hearts" data-hearts></div><div class="c3-box c3-signals" data-signals></div>' +
      '<div class="c3-box c3-parts"><i class="c3-gear"></i><b data-parts>0</b>/' + CFG.partsNeed + '</div>' +
      '<div class="c3-box c3-speed"><b data-speed>0</b> km/h · <span data-dist>0</span> m</div></div>' +
      '<div class="c3-roles" data-roles></div>' +
      (o.onQuit ? '<button type="button" class="c3-quit" data-quit>' + esc(o.quitLabel || '일어나기') + '</button>' : '') +
      '<div class="c3-labels" data-labels></div><div class="c3-big" data-big></div><div class="c3-flash" data-flash></div><div class="c3-tip" data-tip></div>' +
      '<div class="c3-over" data-over></div></div>';
    var q = function (s) { return box.querySelector(s); };
    var canvas = q('.c3-canvas'), lines = q('.c3-lines'), lctx = lines.getContext('2d');
    var alive = true, offs = [];
    function on(t, ev, fn, cap) { t.addEventListener(ev, fn, cap); offs.push(function () { t.removeEventListener(ev, fn, cap); }); }
    if (o.onQuit) q('[data-quit]').onclick = function () { o.onQuit(); };

    /* ───────── 장면 ───────── */
    var engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    var scene = new B.Scene(engine), MB = B.MeshBuilder, V3 = B.Vector3;
    var sky = B.Color3.FromHexString(PAL.sky);
    scene.clearColor = new B.Color4(sky.r, sky.g, sky.b, 1);
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = sky; scene.fogStart = 45; scene.fogEnd = 120;
    var cam = new B.FreeCamera('cam', new V3(0, 4, -6), scene); cam.minZ = 0.2; cam.maxZ = 200; cam.fov = 0.9;
    var hemi = new B.HemisphericLight('h', new V3(0.2, 1, -0.2), scene); hemi.intensity = 0.75; hemi.groundColor = new B.Color3(0.45, 0.45, 0.5);
    var sun = new B.DirectionalLight('s', new V3(-0.4, -1, 0.35), scene); sun.intensity = 0.9;
    var shadows = new B.ShadowGenerator(1024, sun); shadows.usePercentageCloserFiltering = true; shadows.bias = 0.003; shadows.darkness = 0.35;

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
    function proto(name, mesh, hex, cast) { mesh.material = mat(hex); mesh.position.y = -80; if (cast) shadows.addShadowCaster(mesh); mesh.receiveShadows = true; protos[name] = mesh; }
    proto('tie', MB.CreateBox('tie', { width: 1.25, height: 0.09, depth: 0.18 }, scene), PAL.tie, true);
    proto('rail', MB.CreateBox('rail', { width: 0.08, height: 0.08, depth: SEG + 0.02 }, scene), PAL.rail, true);
    protos.rail.material = mat(PAL.rail); protos.rail.material.specularColor = new B.Color3(0.7, 0.7, 0.7);
    proto('post', MB.CreateBox('post', { width: 0.16, height: 1, depth: 0.16 }, scene), PAL.post, true);
    proto('beam', MB.CreateBox('beam', { width: 5.6, height: 0.12, depth: 0.14 }, scene), PAL.post, true);
    proto('trunk', MB.CreateCylinder('trunk', { height: 1.2, diameter: 0.35, tessellation: 6 }, scene), PAL.trunk, true);
    proto('leaf', MB.CreateCylinder('leaf', { height: 2.4, diameterTop: 0, diameterBottom: 2, tessellation: 7 }, scene), PAL.leaf, true);
    proto('leafHi', MB.CreateCylinder('leafHi', { height: 1.6, diameterTop: 0, diameterBottom: 1.4, tessellation: 7 }, scene), PAL.leafHi, true);
    proto('rock', MB.CreateIcoSphere('rock', { radius: 0.8, subdivisions: 1, flat: true }, scene), PAL.rock, true);
    function inst(name) { return protos[name].createInstance(name + Math.random()); }

    var ground = MB.CreateGround('g', { width: 160, height: 260 }, scene); ground.material = mat(PAL.ground); ground.receiveShadows = true;

    /* ───────── 레일 (조각 44개를 앞뒤로 돌려 쓴다) ───────── */
    var segs = [];
    for (var i = 0; i < NSEG; i++) {
      var n = new B.TransformNode('seg', scene);
      C.LANE_X.forEach(function (lx) {
        [-0.38, 0.38].forEach(function (off) { var r = inst('rail'); r.parent = n; r.position.set(lx + off, 0.12, 0); });
        [-1.2, 0, 1.2].forEach(function (tz) { var t = inst('tie'); t.parent = n; t.position.set(lx, 0.04, tz); });
      });
      var bm = inst('beam'); bm.parent = n; bm.position.set(0, -0.08, 0);
      var pl = inst('post'), pr = inst('post'); pl.parent = n; pr.parent = n;
      segs.push({ node: n, z: i * SEG, postL: pl, postR: pr });
    }
    function placeSeg(s) {
      var y = trackY(s.z), y2 = trackY(s.z + 0.5);
      s.node.position.set(0, y, s.z);
      s.node.rotation.x = -Math.atan2(y2 - y, 0.5);
      [s.postL, s.postR].forEach(function (p, k) { p.position.set(k ? 2.8 : -2.8, -y / 2 - 0.05, 0); p.scaling.y = y + 0.1; });
    }
    segs.forEach(placeSeg);

    /* ───────── 둘레 숲 (돌려 쓴다) ───────── */
    var trees = [];
    for (var ti = 0; ti < 70; ti++) {
      var tn = new B.TransformNode('tree', scene), kind = ti % 7 === 0 ? 'rock' : 'tree';
      if (kind === 'tree') { var a = inst('trunk'); a.parent = tn; a.position.y = 0.6; var b = inst('leaf'); b.parent = tn; b.position.y = 2.2; var c = inst('leafHi'); c.parent = tn; c.position.y = 3.3; }
      else { var rk = inst('rock'); rk.parent = tn; rk.position.y = 0.3; rk.rotation.y = ti; }
      trees.push({ node: tn, z: -10 + ti * 3.2 });
    }
    function placeTree(t, k) {
      var side = k % 2 ? 1 : -1, h = Math.sin(k * 91.7 + t.z * 0.13) * 0.5 + 0.5;
      t.node.position.set(side * (4.2 + h * 12), 0, t.z);
      var s = 0.7 + h * 0.9; t.node.scaling.set(s, s, s);
    }
    trees.forEach(placeTree);

    /* ───────── 차 · 두 사람 ───────── */
    var car = new B.TransformNode('car', scene);
    var body = MB.CreateBox('body', { width: 1.25, height: 0.5, depth: 2.1 }, scene); body.parent = car; body.position.y = 0.45; body.material = mat(PAL.car);
    var stripe = MB.CreateBox('stripe', { width: 1.27, height: 0.1, depth: 2.12 }, scene); stripe.parent = car; stripe.position.y = 0.56; stripe.material = mat(PAL.carHi);
    var nose = MB.CreateCylinder('nose', { height: 1.25, diameter: 0.55, tessellation: 14 }, scene); nose.parent = car; nose.rotation.z = Math.PI / 2; nose.position.set(0, 0.45, 1.05); nose.material = mat(PAL.car);
    var lamp = MB.CreateSphere('lamp', { diameter: 0.22, segments: 8 }, scene); lamp.parent = car; lamp.position.set(0, 0.55, 1.33); lamp.material = mat('#fff2a8', 1);
    [[-0.5, 0.7], [0.5, 0.7], [-0.5, -0.7], [0.5, -0.7]].forEach(function (w) { var wh = MB.CreateCylinder('w', { height: 0.1, diameter: 0.3, tessellation: 10 }, scene); wh.parent = car; wh.rotation.z = Math.PI / 2; wh.position.set(w[0], 0.17, w[1]); wh.material = mat('#2a2a33'); });
    [0.35, -0.55].forEach(function (z) { var sb = MB.CreateBox('seat', { width: 1.0, height: 0.45, depth: 0.12 }, scene); sb.parent = car; sb.position.set(0, 0.85, z - 0.25); sb.material = mat(PAL.seat); });
    var bar = MB.CreateTorus('bar', { diameter: 0.9, thickness: 0.05, tessellation: 18 }, scene); bar.parent = car; bar.rotation.x = Math.PI / 2; bar.position.set(0, 0.92, 0.55); bar.material = mat('#ffd257');
    function rider(color, z) {
      var n = new B.TransformNode('rider', scene); n.parent = car; n.position.set(0, 0.62, z);
      var bd = MB.CreateCapsule('bd', { height: 0.62, radius: 0.22 }, scene); bd.parent = n; bd.position.y = 0.3; bd.material = mat(color);
      var hd = MB.CreateSphere('hd', { diameter: 0.38, segments: 10 }, scene); hd.parent = n; hd.position.y = 0.78; hd.material = mat(PAL.skin);
      var cp = MB.CreateSphere('cp', { diameter: 0.41, segments: 10, slice: 0.5 }, scene); cp.parent = n; cp.position.y = 0.82; cp.material = mat(color);
      var arms = [-0.28, 0.28].map(function (x) { var a = MB.CreateCapsule('arm', { height: 0.5, radius: 0.07 }, scene); a.parent = n; a.position.set(x, 0.5, 0.05); a.material = mat(color); return a; });
      return { node: n, arms: arms };
    }
    var front = rider(o.me.color, 0.35), back = rider(o.partner.color, -0.6);
    car.getChildMeshes().forEach(function (m) { shadows.addShadowCaster(m); });
    var lbl = {};
    [['me', o.me.name], ['partner', o.partner.name]].forEach(function (x) {
      var d = document.createElement('div'); d.className = 'c3-name'; d.innerHTML = '<span class="c3-nm">' + esc(x[1]) + '</span><span class="c3-say"></span>';
      q('[data-labels]').appendChild(d); lbl[x[0]] = { el: d, say: d.querySelector('.c3-say') };
    });

    /* ───────── 장애물 · 부품 · 역 ───────── */
    var objs = {};   // row.id + ':' + lane → mesh
    function makeObj(row, it) {
      var x = C.LANE_X[it.lane], y = trackY(row.z), n = new B.TransformNode('ob', scene);
      n.position.set(x, y, row.z);
      if (it.kind === 'log') {
        var lg = MB.CreateCylinder('log', { height: 1.5, diameter: 0.62, tessellation: 10 }, scene); lg.parent = n; lg.rotation.z = Math.PI / 2; lg.position.y = 0.42; lg.material = mat(PAL.log);
        [-0.75, 0.75].forEach(function (e) { var en = MB.CreateCylinder('end', { height: 0.02, diameter: 0.6, tessellation: 10 }, scene); en.parent = n; en.rotation.z = Math.PI / 2; en.position.set(e, 0.42, 0); en.material = mat(PAL.logEnd); });
        var lf = MB.CreateIcoSphere('lf', { radius: 0.45, subdivisions: 1, flat: true }, scene); lf.parent = n; lf.position.set(0.55, 0.75, 0.15); lf.material = mat(PAL.leaf);
      } else if (it.kind === 'gap') {
        var hole = MB.CreateBox('hole', { width: 1.2, height: 0.16, depth: 1.8 }, scene); hole.parent = n; hole.position.y = 0.1; hole.material = mat(PAL.gap);
        [-0.3, 0.3].forEach(function (cz) { var ck = MB.CreateBox('ck', { width: 1.0, height: 0.03, depth: 0.06 }, scene); ck.parent = n; ck.position.set(0, 0.2, cz); ck.rotation.y = cz * 0.8; ck.material = mat(PAL.crack, 1); });
        [-0.62, 0.62].forEach(function (cx) { var pst = MB.CreateBox('wp', { width: 0.1, height: 0.5, depth: 0.1 }, scene); pst.parent = n; pst.position.set(cx, 0.35, -1); pst.material = mat('#ff5a5a', 0.4); });
      } else if (it.kind === 'bar') {
        var bb = MB.CreateBox('bb', { width: 1.5, height: 0.22, depth: 0.25 }, scene); bb.parent = n; bb.position.y = 1.45; bb.material = mat(it.lane % 2 ? PAL.bar : PAL.barDark);
        if (it.lane !== 1) { var ps = MB.CreateBox('bp', { width: 0.14, height: 1.6, depth: 0.14 }, scene); ps.parent = n; ps.position.set(it.lane === 0 ? -0.8 : 0.8, 0.75, 0); ps.material = mat(PAL.post); }
      } else if (it.kind === 'part') {
        var gr = MB.CreateTorus('gear', { diameter: 0.42, thickness: 0.12, tessellation: 16 }, scene); gr.parent = n; gr.position.y = 0.85; gr.rotation.x = Math.PI / 2; gr.material = mat(PAL.gear, 0.45);
        for (var k = 0; k < 6; k++) { var tooth = MB.CreateBox('tooth', { width: 0.1, height: 0.1, depth: 0.1 }, scene); tooth.parent = gr; var a = k / 6 * Math.PI * 2; tooth.position.set(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0); tooth.material = gr.material; }
        n.metadata = { spin: true };
      }
      n.getChildMeshes().forEach(function (m) { shadows.addShadowCaster(m); });
      return n;
    }
    var gates = {};
    function makeGate(z, idx) {
      var y = trackY(z), n = new B.TransformNode('gate', scene); n.position.set(0, y, z);
      [-3.1, 3.1].forEach(function (x) { var p = MB.CreateBox('gp', { width: 0.3, height: 3.4, depth: 0.3 }, scene); p.parent = n; p.position.set(x, 1.6, 0); p.material = mat(PAL.gateWood); });
      var top = MB.CreateBox('gt', { width: 6.8, height: 0.5, depth: 0.4 }, scene); top.parent = n; top.position.y = 3.3; top.material = mat(PAL.gateWood);
      var sign = MB.CreateBox('gs', { width: 1.6, height: 0.55, depth: 0.08 }, scene); sign.parent = n; sign.position.set(0, 3.3, -0.25); sign.material = mat('#f2f0ff');
      var head = MB.CreateBox('sh', { width: 0.5, height: 0.9, depth: 0.35 }, scene); head.parent = n; head.position.set(2.4, 2.6, -0.1); head.material = mat('#2b2f4a');
      var lampM = MB.CreateSphere('sl', { diameter: 0.34, segments: 10 }, scene); lampM.parent = n; lampM.position.set(2.4, 2.65, -0.3); lampM.material = mat(PAL.signalOff, 0.6);
      n.getChildMeshes().forEach(function (m) { shadows.addShadowCaster(m); });
      gates[idx] = { node: n, lamp: lampM };
    }

    /* ───────── 파편 · 글자 · 흔들림 ───────── */
    var bits = [], pops = [], shake = 0, flashT = 0;
    function burst(p, hex, n, power) {
      for (var i = 0; i < n; i++) {
        var b = MB.CreateBox('bit', { size: 0.08 + Math.random() * 0.1 }, scene); b.material = mat(hex, 0.3); b.position.copyFrom(p);
        var a = Math.random() * Math.PI * 2, sp = (0.5 + Math.random()) * (power || 1);
        bits.push({ m: b, v: new V3(Math.cos(a) * sp * 2, 2 + Math.random() * 3 * (power || 1), Math.sin(a) * sp * 2 + st.v * 0.6), life: 0.7 + Math.random() * 0.3 });
      }
    }
    function project(v) {
      var w = engine.getRenderWidth(), h = engine.getRenderHeight();
      var p = V3.Project(v, B.Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(w, h));
      var k = canvas.clientWidth / w;
      return { x: p.x * k, y: p.y * k, ok: p.z > 0 && p.z < 1 };
    }
    function pop(p, text, cls) { var d = document.createElement('div'); d.className = 'c3-pop ' + (cls || ''); d.textContent = text; q('[data-labels]').appendChild(d); pops.push({ el: d, p: p.clone(), t: 0 }); }
    function big(text, ms, cls) { var el = q('[data-big]'); el.textContent = text; el.className = 'c3-big on ' + (cls || ''); clearTimeout(big.t); big.t = setTimeout(function () { el.className = 'c3-big'; }, ms || 900); }
    function tip(text) { var el = q('[data-tip]'); el.textContent = text; el.className = 'c3-tip on'; clearTimeout(tip.t); tip.t = setTimeout(function () { el.className = 'c3-tip'; }, 1600); }

    /* ───────── 판 ───────── */
    var st = C.create(o.seed != null ? o.seed : Math.floor(Math.random() * 1e9), [
      { name: o.me.name, color: o.me.color }, { name: o.partner.name, color: o.partner.color, bot: true }
    ]);
    var sfx = makeSound(), ended = false;

    /* ───────── 입력: 눌린 순간만 (e.code — 한글 자판에서도) · 손가락은 밀기 ───────── */
    var pressed = {};
    var CODE = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'duck', KeyS: 'duck' };
    on(window, 'keydown', function (e) {
      var k = CODE[e.code]; if (!k || st.phase !== 'run') return;
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) pressed[k] = true;
    }, true);
    on(window, 'keyup', function (e) { if (CODE[e.code] && st.phase === 'run') e.stopPropagation(); }, true);
    var sw = null;
    on(canvas, 'pointerdown', function (e) { sw = { x: e.clientX, y: e.clientY }; });
    on(canvas, 'pointerup', function (e) {
      if (!sw) return;
      var dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (Math.abs(dx) > Math.abs(dy)) pressed[dx < 0 ? 'left' : 'right'] = true; else pressed[dy < 0 ? 'jump' : 'duck'] = true;
    });

    /* ───────── HUD ───────── */
    function roleText() {
      var meSteer = st.roles.steer === 0;
      q('[data-roles]').innerHTML =
        '<div class="c3-role ' + (meSteer ? 'me' : 'them') + '"><b>' + esc(meSteer ? '나' : o.partner.name) + '</b> 핸들 <kbd>←</kbd><kbd>→</kbd></div>' +
        '<div class="c3-role ' + (meSteer ? 'them' : 'me') + '"><b>' + esc(meSteer ? o.partner.name : '나') + '</b> 점프 <kbd>↑</kbd> · 숙이기 <kbd>↓</kbd></div>';
    }
    function hud() {
      var h = ''; for (var i = 0; i < CFG.hearts; i++) h += '<i class="' + (i < st.hearts ? 'on' : '') + '">♥</i>';
      q('[data-hearts]').innerHTML = h;
      var s = '<span>신호등</span>'; for (var j = 0; j < SIGNALS; j++) s += '<i class="' + (j < st.signals ? 'on' : '') + '"></i>';
      q('[data-signals]').innerHTML = s;
      q('[data-parts]').textContent = st.parts;
      q('[data-speed]').textContent = Math.round(st.v * 3.6);
      q('[data-dist]').textContent = Math.floor(st.dist);
    }
    roleText(); hud();

    function react(ev) {
      var carPos = car.position;
      if (ev.type === 'lane') { sfx.lane(); camRoll = ev.dir * 0.05; }
      else if (ev.type === 'jump') { sfx.jump(); }
      else if (ev.type === 'duck') { sfx.duck(); }
      else if (ev.type === 'part') { sfx.part(ev.n); burst(carPos.add(new V3(0, 1, 1.5)), PAL.gear, 6, 0.6); pop(carPos.add(new V3(0, 1.8, 2)), '+1', 'gold'); }
      else if (ev.type === 'dodge') { sfx.dodge(); pop(carPos.add(new V3(0, 2.2, 3)), ev.kind === 'gap' ? '휙!' : ev.kind === 'bar' ? '슉!' : '휙!', 'ok'); }
      else if (ev.type === 'crash') {
        sfx.crash(); shake = 0.6; flashT = 0.35;
        burst(carPos.add(new V3(0, 0.8, 1.6)), ev.kind === 'log' ? PAL.log : ev.kind === 'bar' ? PAL.bar : PAL.crack, 16, 1.4);
        big(ev.hearts > 0 ? '쾅! ♥' + ev.hearts : '쾅!', 900, 'bad');
      } else if (ev.type === 'station') {
        var g = gates[Math.round(ev.z / CFG.stationEvery)];
        if (g && ev.fixed) g.lamp.material = mat(PAL.signalOn, 1);
        sfx.station(ev.fixed); shake = Math.max(shake, 0.15);
        if (ev.fixed) ['#ffd257', '#f7a8b8', '#8ec5ff', '#36e07a'].forEach(function (hx) { burst(carPos.add(new V3(0, 3, 4)), hx, 8, 1.5); });
        big(ev.fixed ? '신호등 ' + ev.n + ' 고침! · 자리 바꿔!' : '부품이 모자라요 · 자리 바꿔!', 1500, ev.fixed ? 'good' : '');
        roleText();
      } else if (ev.type === 'notmine') {
        tip(ev.role === 'hop' ? '점프 · 숙이기는 ' + o.partner.name + ' 담당! (역에서 바꿔요)' : '핸들은 ' + o.partner.name + ' 담당! (역에서 바꿔요)');
      } else if (ev.type === 'over') { end(); }
      else if (ev.type === 'go') { sfx.go(); sfx.startRumble(); big('출발!', 800, 'good'); }
    }

    /* ───────── 매 프레임 ───────── */
    var last = performance.now(), camRoll = 0;
    function frame() {
      if (!alive) return;
      var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (st.phase === 'run') {
        var inp = pressed; pressed = {};
        C.step(st, dt, inp);
        st.events.slice().forEach(react);
      }
      var k = (st.v - CFG.v0) / (CFG.vMax - CFG.v0);
      sfx.speed(k);
      // 차
      var y = trackY(st.z), y2 = trackY(st.z + 0.6), hgt = C.height(st);
      car.position.set(st.x, y + hgt, st.z);
      car.rotation.x = -Math.atan2(y2 - y, 0.6) - (st.jump > 0 ? 0.12 : 0);
      car.rotation.z = (C.LANE_X[st.lane] - st.x) * 0.25;
      car.getChildMeshes().forEach(function (m) { m.visibility = st.invuln > 0 && st.phase === 'run' ? (Math.floor(now / 80) % 2 ? 0.35 : 1) : 1; });
      var crouch = st.duck > 0 ? 0.55 : 1;
      [front, back].forEach(function (r, i) {
        r.node.scaling.y += (crouch - r.node.scaling.y) * Math.min(1, dt * 20);
        var up = st.jump > 0 ? -2.6 : 0.35 + Math.sin(now / 200 + i) * 0.05;
        r.arms.forEach(function (a, j) { a.rotation.x = up; a.rotation.z = (j ? -1 : 1) * (st.jump > 0 ? 0.3 : 0.1); });
      });
      // 레일 · 숲 돌려 쓰기
      segs.forEach(function (s) { if (s.z < st.z - 12) { s.z += NSEG * SEG; placeSeg(s); } });
      trees.forEach(function (t, i) { if (t.z < st.z - 12) { t.z += trees.length * 3.2; placeTree(t, i); } });
      ground.position.z = st.z + 60;
      // 장애물 · 부품 만들고 치우기
      st.rows.forEach(function (row) {
        row.items.forEach(function (it) {
          var key = row.id + ':' + it.lane;
          if (!objs[key] && !row.done && row.z - st.z < 110) objs[key] = makeObj(row, it);
          if (objs[key] && row.done && it.kind === 'part' && it.lane === C.laneAt(st) && C.height(st) < 1.2) { objs[key].dispose(); objs[key] = null; }
        });
      });
      Object.keys(objs).forEach(function (key) {
        var m = objs[key]; if (!m) return;
        if (m.position.z < st.z - 0.8) { m.dispose(); delete objs[key]; return; }   // 차 뒤로 넘어가면 바로 치운다 (카메라 앞을 가리지 않게)
        if (m.metadata && m.metadata.spin) m.rotation.y += dt * 4;
      });
      var gi = Math.ceil((st.z + 1) / CFG.stationEvery);
      for (var g = gi; g <= gi + 1; g++) if (!gates[g] && g * CFG.stationEvery - st.z < 115) makeGate(g * CFG.stationEvery, g);
      Object.keys(gates).forEach(function (gk) { if (gates[gk] && gates[gk].node.position.z < st.z - 10) { gates[gk].node.dispose(); delete gates[gk]; } });
      // 카메라: 바로 뒤, 빠를수록 시야가 넓어지고 낮게
      shake *= Math.pow(0.015, dt); camRoll *= Math.pow(0.02, dt);
      var sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      cam.fov += ((0.88 + k * 0.38) - cam.fov) * Math.min(1, dt * 3);
      cam.position.set(st.x * 0.55 + sx, y + 2.7 - k * 0.5 + hgt * 0.5 + sy, st.z - 5.6 + k * 0.6);
      cam.setTarget(new V3(st.x * 0.35, trackY(st.z + 9) + 0.6, st.z + 9));
      cam.rotation.z = camRoll + sx * 0.05;
      // 속도선
      drawLines(k);
      // 이름 · 말풍선
      var me = st.players[0], pa = st.players[1];
      [['me', front, me], ['partner', back, pa]].forEach(function (x) {
        var s = project(x[1].node.getAbsolutePosition().add(new V3(0, 1.25, 0)));
        x[0] === 'me' && (lbl.me.el.style.display = 'none');
        var L = lbl[x[0]]; L.el.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px)';
        var said = x[2].sayT > 0 ? x[2].say : '';
        if (L.say.textContent !== said) { L.say.textContent = said; L.say.className = 'c3-say' + (said ? ' on' : ''); }
      });
      // 파편 · 글자
      bits = bits.filter(function (b) {
        b.life -= dt; b.v.y -= 14 * dt; b.m.position.addInPlace(b.v.scale(dt)); b.m.rotation.x += dt * 9; b.m.scaling.setAll(Math.max(0.01, Math.min(1, b.life * 2)));
        if (b.life <= 0) { b.m.dispose(); return false; } return true;
      });
      pops = pops.filter(function (pp) {
        pp.t += dt; var s = project(pp.p.add(new V3(0, pp.t * 1.2, st.z - pp.p.z)));
        pp.el.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px) scale(' + (1 + Math.max(0, 0.3 - pp.t)) + ')';
        pp.el.style.opacity = String(Math.max(0, 1 - pp.t / 0.7));
        if (pp.t > 0.7) { pp.el.remove(); return false; } return true;
      });
      if (flashT > 0) flashT -= dt;
      q('[data-flash]').style.opacity = String(Math.max(0, flashT / 0.35) * 0.6);
      hud();
      scene.render();
    }
    function drawLines(k) {
      var w = lines.clientWidth, h = lines.clientHeight;
      if (lines.width !== w || lines.height !== h) { lines.width = w; lines.height = h; }
      lctx.clearRect(0, 0, w, h);
      if (st.phase !== 'run' || k < 0.15) return;
      var n = Math.floor(10 + k * 30), cx = w / 2, cy = h * 0.42;
      lctx.strokeStyle = 'rgba(255,255,255,' + (0.08 + k * 0.22) + ')'; lctx.lineWidth = 2;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, r0 = (0.35 + Math.random() * 0.3) * Math.max(w, h) * 0.5, len = 30 + k * 90 * Math.random();
        lctx.beginPath(); lctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); lctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len)); lctx.stroke();
      }
    }
    engine.runRenderLoop(frame);
    var ro = window.ResizeObserver ? new ResizeObserver(function () { engine.resize(); }) : null;
    if (ro) ro.observe(box); else on(window, 'resize', function () { engine.resize(); });

    /* ───────── 시작 · 끝 ───────── */
    function over(html, wire) { var el = q('[data-over]'); el.innerHTML = html; el.hidden = false; if (wire) wire(el); }
    function start() { q('[data-over]').hidden = true; C.start(st); st.events.slice().forEach(react); last = performance.now(); }
    function end() {
      if (ended) return;
      ended = true;
      var sc = C.score(st);
      setTimeout(function () {
        if (!alive) return;
        over('<div class="c3-card"><div class="c3-eyebrow">' + esc(wa(o.partner.name)) + ' 같이 · 점검 주행 끝</div>' +
          '<div class="c3-score"><b>' + sc.distance + '</b> m</div>' +
          '<div class="c3-sub">신호등 ' + Math.min(sc.signals, SIGNALS) + '/' + SIGNALS + ' 고침 · 최고 ' + Math.round(sc.topSpeed * 3.6) + ' km/h · ' + sc.seconds.toFixed(0) + '초</div>' +
          '<div class="c3-row"><button type="button" class="c3-btn main" data-again>다시 달리기</button>' + (o.onQuit ? '<button type="button" class="c3-btn" data-q>' + esc(o.quitLabel || '일어나기') + '</button>' : '') + '</div></div>', function (el) {
          el.querySelector('[data-again]').onclick = function () { api.destroy(); var nx = mount(box, Object.assign({}, opts, { seed: null, autostart: true })); api.destroy = nx.destroy; api.state = nx.state; };
          var qq = el.querySelector('[data-q]'); if (qq) qq.onclick = function () { o.onQuit(); };
          el.querySelector('[data-again]').focus();
        });
        if (o.onEnd) o.onEnd(sc);
      }, 1100);
    }
    if (o.autostart) start();
    else over('<div class="c3-card"><div class="c3-eyebrow">롤러코스터 점검 주행 · 둘이 · ' + esc(wa(o.partner.name)) + ' 한 차에</div>' +
      '<h2>멈추지 않는 코스터, 순간순간 피해요!</h2>' +
      '<ul class="c3-rules"><li><b>쓰러진 나무</b> → 옆 레일로 <kbd>←</kbd><kbd>→</kbd></li><li><b>끊긴 레일</b> → 점프 <kbd>↑</kbd></li><li><b>낮은 들보</b> → 숙이기 <kbd>↓</kbd></li>' +
      '<li>손을 나눠요: 처음엔 <b>내가 핸들</b>, ' + esc(ga(o.partner.name)) + ' 점프 · 숙이기. <b>역마다 자리를 바꿔요.</b></li>' +
      '<li>금빛 <b>부품</b> ' + CFG.partsNeed + '개를 모아 역에 가면 롤러코스터 <b>신호등</b>을 하나 고쳐요. 점점 빨라져요!</li></ul>' +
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
