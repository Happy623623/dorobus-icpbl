/* coaster-3d.js — 롤러코스터 레일 질주 3D 화면. 네온 밤 질주(영균 11/30 "디자인 이쁘게 · 스피디 · 리듬감").
   규칙은 coaster-run.js, 여기는 그리기 · 코스터 뒤에서 따라가는 카메라 · 빛(번짐 · 색 보정 · 박자에 맞춰 깜빡) · 속도감 · 타격감 · 음악 · HUD 만.
   DL.Coaster3D.mount(box, opts) → { destroy, state }
     opts = { me: { name, color }, partner: { name, color }, seed?, autostart?, onEnd?(score), onQuit?, quitLabel? }
   생김새는 도로랜드 것: 밤 놀이공원 · 하모니아 빛을 머금은 숲(일루아) · 옛 물길 · 코스터 레일 · 역의 신호등 · 먼 관람차. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var PAL = {
    night: '#06051a', fog: '#0d0930', tile: '#0c0a24', grid: '#2fd8ff', edge: '#ff4fd8',
    rail: '#3ef0ff', tie: '#2a2150', rock: '#1d1438', rockWire: '#b98cff', trunk: '#1a1030', leaf: '#0b2a2a', leafWire: '#38ffb4', orb: '#7ad8ff',
    water: '#0a2a6a', car: '#141836', carGlow: '#ff3d9a', head: '#fff3c4', tail: '#ff2a4a',
    gold: '#ffd257', ok: '#36f08a', bad: '#ff4a5a', post1: '#2fd8ff', post2: '#ff4fd8'
  };
  var S = 1.6, SIGNALS = 8, BEST_KEY = 'dl.coaster.best';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function jong(name) { var ch = String(name).charCodeAt(String(name).length - 1); return ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 !== 0; }
  function wa(name) { return name + (jong(name) ? '과' : '와'); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function readBest() { try { return +(localStorage.getItem(BEST_KEY) || 0) || 0; } catch (e) { return 0; } }
  function saveBest(m) { try { localStorage.setItem(BEST_KEY, String(m)); } catch (e) { /* 저장이 막혀도 판은 돈다 */ } }

  /* ───────── 소리: 박자 음악(킥 · 하이햇 · 베이스) + 효과음. Web Audio, 출발 단추를 누른 뒤 ───────── */
  function makeSound() {
    var ac = null, master = null;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.8; master.connect(ac.destination); } catch (e) { ac = null; }
    function env(node, t, peak, dur) { var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); node.connect(g); g.connect(master); }
    var nb = null;
    function noiseBuf() { if (nb) return nb; var len = Math.floor(ac.sampleRate * 1), d; nb = ac.createBuffer(1, len, ac.sampleRate); d = nb.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; return nb; }
    function noise(dur, freq, peak, at, type) { var t = ac.currentTime + (at || 0), s = ac.createBufferSource(); s.buffer = noiseBuf(); var f = ac.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq; s.connect(f); env(f, t, peak, dur); s.start(t); s.stop(t + dur + 0.05); }
    function tone(freq, dur, type, peak, at, to) {
      var t = ac.currentTime + (at || 0), o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      env(o, t, peak || 0.2, dur); o.start(t); o.stop(t + dur + 0.05);
    }
    function safe(fn) { return function () { if (!ac) return; try { if (ac.state === 'suspended') ac.resume(); fn.apply(null, arguments); } catch (e) { /* 소리가 막혀도 판은 돈다 */ } }; }
    var BASS = [55, 55, 43.65, 43.65, 65.41, 65.41, 49, 49];   // A · F · C · G 두 박씩
    var ARP = [440, 523.25, 659.25, 523.25];
    return {
      beat: safe(function (n, bpm, k) {
        var half = 30 / bpm;
        tone(150, 0.16, 'sine', 0.55, 0, 42);                                  // 킥
        noise(0.04, 7000, 0.07 + k * 0.05, half, 'highpass');                   // 하이햇(엇박)
        tone(BASS[n % 8], half * 0.9, 'sawtooth', 0.07, 0);                     // 베이스
        if (k > 0.25) tone(ARP[n % 4] * (k > 0.6 ? 2 : 1), 0.09, 'square', 0.03, half);   // 빨라지면 반짝이 소리
        if (n % 4 === 0 && k > 0.45) noise(0.12, 2500, 0.08, 0, 'bandpass');    // 스네어 느낌
      }),
      hit: safe(function (kind, beat) {
        if (beat) { tone(1320, 0.07, 'triangle', 0.22); tone(660, 0.05, 'square', 0.06); }
        if (kind === 1) { noise(0.1, 1800, 0.45); tone(140, 0.07, 'square', 0.08); } else { tone(110, 0.1, 'triangle', 0.4); noise(0.05, 900, 0.22); }
      }),
      brk: safe(function (kind) { noise(0.32, kind === 1 ? 2600 : 1300, 0.5); tone(kind === 1 ? 70 : 110, 0.25, 'triangle', 0.3); tone(1760, 0.12, 'sine', 0.1, 0.06); }),
      place: safe(function (beat, combo) { var f = 520 * Math.pow(1.06, Math.min(combo, 12)); tone(f, 0.06, 'square', beat ? 0.13 : 0.08); noise(0.05, 4000, 0.18, 0, 'highpass'); if (beat) tone(f * 2, 0.08, 'sine', 0.08, 0.02); }),
      nope: safe(function () { tone(200, 0.12, 'square', 0.08, 0, 140); }),
      station: safe(function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.16, i * 0.07); }); }),
      warn: safe(function () { tone(330, 0.08, 'square', 0.06); }),
      derail: safe(function () { noise(0.9, 700, 0.6); tone(80, 0.8, 'sawtooth', 0.22, 0, 30); }),
      go: safe(function () { tone(392, 0.12, 'square', 0.12); tone(784, 0.3, 'square', 0.12, 0.14); }),
      close: function () { try { if (ac && ac.close) ac.close(); } catch (e) { /* */ } }
    };
  }

  function gradientTexture(scene, stops) {
    var t = new BABYLON.DynamicTexture('grad', { width: 4, height: 256 }, scene, false), c = t.getContext();
    var g = c.createLinearGradient(0, 0, 0, 256);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    c.fillStyle = g; c.fillRect(0, 0, 4, 256); t.update();
    return t;
  }

  function mount(box, opts) {
    var C = DL.CoasterRun, B = window.BABYLON, CFG = C.CFG, V3 = B.Vector3, MB = B.MeshBuilder, C3 = B.Color3;
    var o = Object.assign({ me: { name: '나', color: '#ffb02e' }, partner: { name: '민서', color: '#ff5fc8' } }, opts || {});
    var best = readBest();
    box.classList.add('c3');
    box.innerHTML =
      '<canvas class="c3-canvas" aria-label="롤러코스터 레일 질주"></canvas><canvas class="c3-lines" aria-hidden="true"></canvas>' +
      '<div class="c3-hud">' +
      '<div class="c3-tl"><div class="c3-dist"><b data-dist>0</b><span>m</span></div><div class="c3-best">최고 <b data-best>' + fmt(best) + '</b> m</div></div>' +
      '<div class="c3-tc"><div class="c3-signals" data-signals></div><div class="c3-gap"><div class="c3-bar"><i data-gap></i></div><span>레일 여유</span></div></div>' +
      '<div class="c3-tr"><div class="c3-speed"><b data-speed>0</b><span>km/h</span></div><div class="c3-bpm"><b data-bpm>0</b> BPM</div></div>' +
      '<div class="c3-beat" aria-hidden="true"><div class="c3-ticks" data-ticks></div><div class="c3-core" data-core></div><div class="c3-combo" data-combo></div></div>' +
      '<div class="c3-keys"><span><kbd>←</kbd><kbd>→</kbd> 내 커서</span><span><kbd>Space</kbd> 레일 · 바위 · 나무 <b>탁!</b></span><span>박자에 맞추면 <b>딱!</b></span></div>' +
      (o.onQuit ? '<button type="button" class="c3-quit" data-quit>' + esc(o.quitLabel || '일어나기') + '</button>' : '') +
      '<div class="c3-pad"><button type="button" data-pad="l" aria-label="왼쪽">←</button><button type="button" data-pad="r" aria-label="오른쪽">→</button><button type="button" class="act" data-pad="act">탁!</button></div>' +
      '<div class="c3-labels" data-labels></div><div class="c3-big" data-big></div><div class="c3-vignette" data-vig></div><div class="c3-tip" data-tip></div>' +
      '<div class="c3-over" data-over></div></div>';
    var q = function (s) { return box.querySelector(s); };
    var canvas = q('.c3-canvas'), lines = q('.c3-lines'), lctx = lines.getContext('2d');
    var alive = true, offs = [];
    function on(t, ev, fn, cap) { t.addEventListener(ev, fn, cap); offs.push(function () { t.removeEventListener(ev, fn, cap); }); }
    if (o.onQuit) q('[data-quit]').onclick = function () { o.onQuit(); };
    var ticks = [];
    for (var tk = 0; tk < 8; tk++) { var ti = document.createElement('i'); q('[data-ticks]').appendChild(ti); ticks.push(ti); }

    /* ───────── 장면 · 빛 · 화면 효과 ───────── */
    var engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    var scene = new B.Scene(engine);
    var night = C3.FromHexString(PAL.night);
    scene.clearColor = new B.Color4(night.r, night.g, night.b, 1);
    scene.fogMode = B.Scene.FOGMODE_EXP2; scene.fogColor = C3.FromHexString(PAL.fog); scene.fogDensity = 0.022;
    scene.ambientColor = new C3(0.15, 0.12, 0.3);
    var cam = new B.FreeCamera('cam', new V3(0, 6, -7), scene); cam.minZ = 0.3; cam.maxZ = 400; cam.fov = 0.95;
    var hemi = new B.HemisphericLight('h', new V3(0, 1, 0), scene); hemi.intensity = 0.45; hemi.diffuse = new C3(0.55, 0.5, 1); hemi.groundColor = new C3(0.15, 0.05, 0.25);
    var moon = new B.DirectionalLight('moon', new V3(0.4, -1, 0.6), scene); moon.intensity = 0.35; moon.diffuse = new C3(0.6, 0.75, 1);
    var glow = new B.GlowLayer('glow', scene, { mainTextureSamples: 2, blurKernelSize: 40 }); glow.intensity = 0.6;
    var pipe = null;
    try {
      pipe = new B.DefaultRenderingPipeline('fx', true, scene, [cam]);
      pipe.samples = 4; pipe.fxaaEnabled = true;
      pipe.imageProcessingEnabled = true;
      pipe.imageProcessing.toneMappingEnabled = true; pipe.imageProcessing.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
      pipe.imageProcessing.exposure = 1.25; pipe.imageProcessing.contrast = 1.35;
      pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = 2.2; pipe.imageProcessing.vignetteColor = new B.Color4(0.05, 0, 0.12, 0);
      pipe.chromaticAberrationEnabled = true; pipe.chromaticAberration.aberrationAmount = 0;
      pipe.grainEnabled = true; pipe.grain.intensity = 7; pipe.grain.animated = true;
    } catch (e) { pipe = null; /* 효과가 안 되는 컴퓨터면 그냥 그린다 */ }

    var mats = {};
    function mat(hex, glowK, alpha, opt) {
      var k = hex + '|' + (glowK || 0) + '|' + (alpha || 1) + '|' + (opt || '');
      if (mats[k]) return mats[k];
      var m = new B.StandardMaterial('m' + k, scene);
      m.diffuseColor = C3.FromHexString(hex); m.specularColor = new C3(0.15, 0.15, 0.25); m.specularPower = 48;
      if (glowK) m.emissiveColor = C3.FromHexString(hex).scale(glowK);
      if (alpha) m.alpha = alpha;
      if (opt === 'wire') { m.wireframe = true; m.disableLighting = true; }
      if (opt === 'add') { m.disableLighting = true; m.alphaMode = B.Engine.ALPHA_ADD; m.backFaceCulling = false; }
      if (opt === 'flat') { m.disableLighting = true; }
      return (mats[k] = m);
    }

    // 하늘: 위는 깊은 밤, 지평선은 보랏빛 · 분홍 노을빛
    var skyM = new B.StandardMaterial('sky', scene);
    skyM.emissiveTexture = gradientTexture(scene, [[0, '#ff4fa8'], [0.08, '#7a2bb8'], [0.22, '#2a0f5c'], [0.5, '#0a0624'], [1, '#05031a']]);
    skyM.emissiveTexture.vScale = -1; skyM.disableLighting = true; skyM.backFaceCulling = false; skyM.fogEnabled = false; skyM.diffuseColor = new C3(0, 0, 0);
    var sky = MB.CreateCylinder('skyc', { height: 160, diameter: 360, tessellation: 32, cap: B.Mesh.NO_CAP }, scene); sky.material = skyM; sky.position.y = 60; sky.infiniteDistance = true;
    glow.addExcludedMesh(sky);
    // 별
    var starM = mat('#ffffff', 1, 1, 'flat'); starM.fogEnabled = false;
    var star = MB.CreateBox('star', { size: 0.5 }, scene); star.material = starM; star.infiniteDistance = true;
    var sm = [];
    for (var si = 0; si < 220; si++) {
      var a = Math.random() * Math.PI * 2, el = 0.25 + Math.random() * 1.1, r = 170, sc = 0.3 + Math.random() * 0.8;
      B.Matrix.Compose(new V3(sc, sc, sc), B.Quaternion.Identity(), new V3(Math.cos(a) * r * Math.cos(el), 10 + Math.sin(el) * r * 0.7, Math.sin(a) * r * Math.cos(el))).copyToArray(sm, si * 16);
    }
    star.thinInstanceSetBuffer('matrix', new Float32Array(sm), 16);
    glow.addExcludedMesh(star);

    // 먼 풍경(카메라를 따라 지평선에 머문다): 산 그림자 · 도로랜드 관람차
    var far = new B.TransformNode('far', scene), wheel;
    (function () {
      var mtn = mat('#120a2e', 0, 1, 'flat');
      for (var i = 0; i < 9; i++) {
        var side = i % 2 ? 1 : -1, m = MB.CreateCylinder('mt', { height: 18 + Math.random() * 18, diameterTop: 0, diameterBottom: 40 + Math.random() * 30, tessellation: 5 }, scene);
        m.material = mtn; m.parent = far; m.position.set(side * (40 + Math.random() * 70), 4, 110 + Math.random() * 40); m.rotation.y = Math.random();
      }
      wheel = new B.TransformNode('wheel', scene); wheel.parent = far; wheel.position.set(-62, 12, 170);
      var ring = MB.CreateTorus('ring', { diameter: 22, thickness: 0.6, tessellation: 48 }, scene); ring.parent = wheel; ring.rotation.x = Math.PI / 2; ring.material = mat(PAL.edge, 1.4, 1, 'flat');
      var ring2 = MB.CreateTorus('ring2', { diameter: 15, thickness: 0.3, tessellation: 40 }, scene); ring2.parent = wheel; ring2.rotation.x = Math.PI / 2; ring2.material = mat(PAL.grid, 1.2, 1, 'flat');
      for (var s = 0; s < 12; s++) {
        var ang = s * Math.PI / 6;
        var sp = MB.CreateBox('sp', { width: 0.15, height: 11, depth: 0.15 }, scene); sp.parent = wheel; sp.rotation.z = -ang; sp.position.set(Math.sin(ang) * 5.5, Math.cos(ang) * 5.5, 0); sp.material = mat('#9a7bff', 0.9, 1, 'flat');
        var cab = MB.CreateSphere('cab', { diameter: 1.1, segments: 6 }, scene); cab.parent = wheel; cab.position.set(Math.sin(ang) * 11, Math.cos(ang) * 11, 0); cab.material = mat(s % 2 ? PAL.gold : PAL.grid, 1.3, 1, 'flat');
      }
      var leg = mat('#2a1d5a', 0.4, 1, 'flat');
      [-1, 1].forEach(function (sd) { var l = MB.CreateBox('leg', { width: 0.4, height: 14, depth: 0.4 }, scene); l.parent = far; l.position.set(-62 + sd * 4, 5, 170); l.rotation.z = sd * 0.24; l.material = leg; });
      far.getChildMeshes().forEach(function (m) { m.material.fogEnabled = false; });
    })();

    /* ───────── 모양 원본 (instance 로 찍는다) ───────── */
    function gridTexture() {
      var t = new B.DynamicTexture('grid', { width: 128, height: 128 }, scene, true), c = t.getContext();
      c.fillStyle = '#000'; c.fillRect(0, 0, 128, 128);
      c.strokeStyle = PAL.grid; c.lineWidth = 3; c.globalAlpha = 0.9; c.strokeRect(2, 2, 124, 124);
      c.globalAlpha = 0.25; c.fillStyle = PAL.grid; c.fillRect(60, 60, 8, 8);
      t.update(); return t;
    }
    var tileM = new B.StandardMaterial('tile', scene);
    tileM.diffuseColor = C3.FromHexString(PAL.tile); tileM.specularColor = new C3(0.2, 0.2, 0.4); tileM.specularPower = 64;
    tileM.emissiveTexture = gridTexture(); tileM.emissiveTexture.level = 0.35;
    var waterM = new B.StandardMaterial('water', scene);
    (function () {
      var t = new B.DynamicTexture('wt', { width: 64, height: 64 }, scene, true), c = t.getContext();
      var g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#081a4a'); g.addColorStop(0.5, '#2f7bff'); g.addColorStop(1, '#081a4a');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64); t.update();
      waterM.emissiveTexture = t; waterM.diffuseColor = C3.FromHexString(PAL.water); waterM.alpha = 0.92; waterM.specularColor = new C3(0.6, 0.7, 1); waterM.specularPower = 96;
    })();
    var protos = {};
    function proto(name, mesh, m) { mesh.material = m; mesh.position.y = -80; mesh.isPickable = false; protos[name] = mesh; return mesh; }
    proto('tile', MB.CreateBox('tile', { width: S * 0.98, height: 0.3, depth: S * 0.98 }, scene), tileM);
    proto('water', MB.CreateBox('wtr', { width: S, height: 0.12, depth: S }, scene), waterM);
    proto('rock', MB.CreateIcoSphere('rk', { radius: 0.6, subdivisions: 1, flat: true }, scene), mat(PAL.rock));
    proto('rockW', MB.CreateIcoSphere('rkw', { radius: 0.62, subdivisions: 1, flat: true }, scene), mat(PAL.rockWire, 0.8, 1, 'wire'));
    proto('trunk', MB.CreateCylinder('tk', { height: 0.7, diameter: 0.22, tessellation: 6 }, scene), mat(PAL.trunk));
    proto('leaf', MB.CreateCylinder('lf', { height: 1.6, diameterTop: 0, diameterBottom: 1.15, tessellation: 6 }, scene), mat(PAL.leaf));
    proto('leafW', MB.CreateCylinder('lfw', { height: 1.62, diameterTop: 0, diameterBottom: 1.18, tessellation: 6 }, scene), mat(PAL.leafWire, 0.6, 1, 'wire'));
    proto('orb', MB.CreateSphere('orb', { diameter: 0.14, segments: 6 }, scene), mat(PAL.orb, 1.1, 1, 'flat'));
    proto('tie', MB.CreateBox('tie', { width: 1.05, height: 0.08, depth: 0.18 }, scene), mat('#5a3fa0', 0.45));
    var railM = MB.CreateCylinder('rl', { height: 1, diameter: 0.11, tessellation: 8 }, scene);
    railM.rotation.x = Math.PI / 2; railM.bakeCurrentTransformIntoVertices();          // 원본을 숨기기 전에 눕혀 굳힌다
    proto('rail', railM, mat(PAL.rail, 1.1));
    proto('joint', MB.CreateSphere('jt', { diameter: 0.13, segments: 6 }, scene), mat(PAL.rail, 1.1));
    proto('post', MB.CreateCylinder('po', { height: 1.6, diameter: 0.08, tessellation: 6 }, scene), mat('#1c1840'));
    proto('cap1', MB.CreateSphere('c1', { diameter: 0.22, segments: 6 }, scene), mat(PAL.post1, 1.6, 1, 'flat'));
    proto('cap2', MB.CreateSphere('c2', { diameter: 0.22, segments: 6 }, scene), mat(PAL.post2, 1.6, 1, 'flat'));
    var archM = mat(PAL.edge, 1, 1, 'flat');
    proto('archV', MB.CreateBox('av', { width: 0.07, height: 3.4, depth: 0.07 }, scene), archM);
    proto('archH', MB.CreateBox('ah', { width: C.COLS * S + 2.4, height: 0.07, depth: 0.07 }, scene), archM);
    function inst(name, x, y, z, parent) { var m = protos[name].createInstance(name); m.position.set(x || 0, y || 0, z || 0); m.isPickable = false; if (parent) m.parent = parent; return m; }
    function wx(x) { return (x - (C.COLS - 1) / 2) * S; }
    function wz(z) { return z * S; }
    function hash(a, b) { var h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); }
    var ground = MB.CreateGround('ground', { width: 300, height: 400 }, scene); ground.position.y = -0.3;
    var gm = new B.StandardMaterial('gm', scene); gm.diffuseColor = new C3(0.02, 0.015, 0.06); gm.specularColor = new C3(0, 0, 0);
    gm.emissiveTexture = gridTexture(); gm.emissiveTexture.level = 0.08; gm.emissiveTexture.uScale = 300 / (S * 2); gm.emissiveTexture.vScale = 400 / (S * 2); ground.material = gm;

    /* ───────── 판 ───────── */
    var st = C.create(o.seed != null ? o.seed : Math.floor(Math.random() * 1e9), [
      { name: o.me.name, color: o.me.color }, { name: o.partner.name, color: o.partner.color, bot: true }
    ]);
    var sfx = makeSound(), ended = false;

    /* ───────── 줄(바닥 · 바위 · 나무 · 물 · 역 · 가장자리 빛기둥 · 빛의 숲 · 문) — 보이는 줄만 ───────── */
    var rowsBuilt = {}, deco = {}, built = { lo: 0, hi: -1 };
    function tree(px, pz, h, parent, big) {
      var n = new B.TransformNode('tr', scene); n.position.set(px, 0, pz); if (parent) n.parent = parent;
      inst('trunk', 0, 0.35, 0, n); inst('leaf', 0, 1.35, 0, n); inst('leafW', 0, 1.35, 0, n); inst('orb', 0, 2.25, 0, n);
      var s = (big ? 1.25 : 0.62) + h * 0.25; n.scaling.set(s, s * (0.9 + h * 0.3), s); n.rotation.y = h * 6;
      return n;
    }
    function buildRow(z) {
      var list = [];
      for (var x = 0; x < C.COLS; x++) {
        var g = C.cell(st, x, z), px = wx(x), pz = wz(z), h = hash(x, z);
        if (g === C.WATER) { list.push(inst('water', px, -0.16, pz)); continue; }
        list.push(inst('tile', px, -0.15, pz));
        if (g === C.ROCK) {
          var rk = new B.TransformNode('rk', scene); rk.position.set(px, 0, pz);
          inst('rock', 0, 0.45, 0, rk); inst('rockW', 0, 0.45, 0, rk);
          rk.rotation.y = h * 6; rk.scaling.set(1 + h * 0.15, 0.85 + h * 0.35, 1);
          deco[C.key(x, z)] = rk; list.push(rk);
        } else if (g === C.TREE) {
          var tr = tree(px + (h - 0.5) * 0.2, pz, h);
          deco[C.key(x, z)] = tr; list.push(tr);
        }
        var sta = C.stationAt(st, x, z);
        if (sta) list.push(buildStation(sta));
      }
      if (z % 2 === 0) [-1, C.COLS].forEach(function (xx, i) {   // 가장자리 빛기둥 — 지나갈 때 속도가 느껴진다
        var n = new B.TransformNode('pst', scene); n.position.set(wx(xx) + (i ? -0.15 : 0.15), 0, wz(z));
        inst('post', 0, 0.8, 0, n); inst((z / 2) % 2 ? 'cap1' : 'cap2', 0, 1.65, 0, n); list.push(n);
      });
      if (z % 9 === 4) {                                                   // 빛의 문 — 박자에 맞춰 깜빡
        var ar = new B.TransformNode('arch', scene); ar.position.set(0, 0, wz(z));
        inst('archV', wx(-1) - 0.2, 1.7, 0, ar); inst('archV', wx(C.COLS) + 0.2, 1.7, 0, ar); inst('archH', 0, 3.4, 0, ar); list.push(ar);
      }
      [-2, -3, -4, -6, C.COLS + 1, C.COLS + 2, C.COLS + 3, C.COLS + 5].forEach(function (xx) {   // 판 바깥 빛의 숲 (꾸밈)
        var hh = hash(xx + 50, z); if (hh > 0.45) return;
        list.push(tree(wx(xx) + (hh - 0.2) * 1.2, wz(z) + hh, hh, null, true));
      });
      rowsBuilt[z] = list;
    }
    function buildStation(sta) {
      var n = new B.TransformNode('st', scene); n.position.set(wx(sta.x), 0, wz(sta.z));
      var plat = MB.CreateBox('plat', { width: S * 1.1, height: 0.1, depth: S * 1.1 }, scene); plat.parent = n; plat.position.y = 0.02; plat.material = mat('#20184a', 0.2);
      var rim = MB.CreateTorus('rim', { diameter: S * 1.25, thickness: 0.06, tessellation: 4 }, scene); rim.parent = n; rim.rotation.y = Math.PI / 4; rim.position.y = 0.1; rim.material = mat(PAL.gold, 1.2, 1, 'flat');
      var pole = MB.CreateCylinder('pole', { height: 2.4, diameter: 0.1 }, scene); pole.parent = n; pole.position.set(0.85, 1.2, 0.3); pole.material = mat('#2a2550');
      var head = MB.CreateBox('head', { width: 0.34, height: 0.55, depth: 0.3 }, scene); head.parent = n; head.position.set(0.85, 2.5, 0.3); head.material = mat('#0e0c24');
      var lamp = MB.CreateSphere('lamp', { diameter: 0.26, segments: 8 }, scene); lamp.parent = n; lamp.position.set(0.85, 2.52, 0.14);
      lamp.material = sta.reached ? mat(PAL.ok, 1.6, 1, 'flat') : mat(PAL.bad, 1.4, 1, 'flat');
      var beam = MB.CreateCylinder('beam', { height: 14, diameterTop: 0.9, diameterBottom: 0.5, tessellation: 12, cap: B.Mesh.NO_CAP }, scene); beam.parent = n; beam.position.y = 7;
      beam.material = mat(sta.reached ? PAL.ok : PAL.gold, 0.6, 0.16, 'add'); glow.addExcludedMesh(beam);
      sta.lamp = lamp; sta.beam = beam;
      return n;
    }
    function dropRow(z) { (rowsBuilt[z] || []).forEach(function (m) { m.dispose(); }); delete rowsBuilt[z]; }
    function updateRows(fz) {
      var lo = Math.max(0, Math.floor(fz) - 5), hi = Math.floor(fz) + 30;
      for (var z = built.lo; z < lo && z <= built.hi; z++) dropRow(z);
      for (var z2 = Math.max(lo, built.hi + 1); z2 <= hi; z2++) buildRow(z2);
      built.lo = lo; built.hi = Math.max(built.hi, hi);
      trackNodes.forEach(function (n, i) { if (n && st.track[i][1] < lo) { n.dispose(); trackNodes[i] = null; } });
    }

    /* ───────── 레일: 앞 칸에서 이 칸까지 한 토막 (비스듬하면 비스듬히) ───────── */
    var trackNodes = [], drops = [];
    function buildTrack(i, drop) {
      if (trackNodes[i]) trackNodes[i].dispose();
      var b = st.track[i], a = i > 0 ? st.track[i - 1] : [b[0], b[1] - 1];
      var ax = wx(a[0]), az = wz(a[1]), bx = wx(b[0]), bz = wz(b[1]), len = Math.hypot(bx - ax, bz - az);
      var n = new B.TransformNode('tk', scene); n.position.set((ax + bx) / 2, 0.02, (az + bz) / 2); n.rotation.y = Math.atan2(bx - ax, bz - az);
      [-0.38, 0.38].forEach(function (off) { var r = inst('rail', off, 0.16, 0, n); r.scaling.z = len + 0.06; inst('joint', off, 0.16, len / 2, n); });
      [-0.25, 0.25].forEach(function (f) { inst('tie', 0, 0.06, f * len, n); });
      if (drop) { n.position.y = 1.4; n.metadata = { dropT: 0 }; drops.push(n); }
      trackNodes[i] = n;
    }
    for (var ti0 = 0; ti0 < st.track.length; ti0++) buildTrack(ti0, false);

    /* ───────── 코스터 (매끈한 차 + 분홍 띠 + 앞불 · 꼬리불 + 타는 둘) ───────── */
    var car = new B.TransformNode('car', scene);
    (function () {
      var body = MB.CreateCapsule('b', { height: 1.9, radius: 0.46, tessellation: 16, capSubdivisions: 6 }, scene); body.parent = car; body.rotation.x = Math.PI / 2; body.scaling.set(1.05, 1, 0.62); body.position.y = 0.5;
      body.material = mat(PAL.car); body.material.specularColor = new C3(0.8, 0.8, 1); body.material.specularPower = 128;
      var band = MB.CreateBox('band', { width: 1.0, height: 0.07, depth: 1.86 }, scene); band.parent = car; band.position.y = 0.62; band.material = mat(PAL.carGlow, 0.9, 1, 'flat');
      [-0.49, 0.49].forEach(function (sx) { var sk = MB.CreateBox('sk', { width: 0.05, height: 0.05, depth: 1.7 }, scene); sk.parent = car; sk.position.set(sx, 0.24, 0); sk.material = mat(PAL.rail, 1.4, 1, 'flat'); });
      var hl = MB.CreateSphere('hl', { diameter: 0.22, segments: 8 }, scene); hl.parent = car; hl.position.set(0, 0.52, 0.98); hl.material = mat(PAL.head, 2, 1, 'flat');
      [-0.32, 0.32].forEach(function (sx) { var tl = MB.CreateBox('tl', { width: 0.18, height: 0.08, depth: 0.04 }, scene); tl.parent = car; tl.position.set(sx, 0.55, -0.97); tl.material = mat(PAL.tail, 2, 1, 'flat'); });
      var cone = MB.CreateCylinder('cone', { height: 9, diameterTop: 0.25, diameterBottom: 4.2, tessellation: 16, cap: B.Mesh.NO_CAP }, scene); cone.parent = car; cone.rotation.x = Math.PI / 2; cone.position.set(0, 0.45, 5.4);
      cone.material = mat('#fff0b0', 0.25, 0.09, 'add'); glow.addExcludedMesh(cone);
      [[o.me.color, 0.25], [o.partner.color, -0.45]].forEach(function (r) {
        var bd = MB.CreateCapsule('bd', { height: 0.5, radius: 0.16 }, scene); bd.parent = car; bd.position.set(0, 0.95, r[1]); bd.material = mat(r[0], 0.7);
        var hd = MB.CreateSphere('hd', { diameter: 0.3, segments: 8 }, scene); hd.parent = car; hd.position.set(0, 1.32, r[1]); hd.material = mat('#f2e6ff', 0.25);
      });
      var headLight = new B.SpotLight('head', new V3(0, 0.6, 1), new V3(0, -0.12, 1), Math.PI / 3, 6, scene); headLight.parent = car; headLight.intensity = 1.6; headLight.range = 16; headLight.diffuse = C3.FromHexString('#ffe8b0');
    })();

    /* ───────── 맨 앞줄 빛띠 · 놓을 수 있는 칸 · 커서 둘 ───────── */
    var front = MB.CreateBox('front', { width: C.COLS * S, height: 0.03, depth: S * 0.98 }, scene); front.material = mat(PAL.grid, 0.5, 0.18, 'add'); glow.addExcludedMesh(front);
    var marks = [0, 1, 2].map(function () { var m = MB.CreateBox('mk', { width: S * 0.86, height: 0.04, depth: S * 0.86 }, scene); var mm = new B.StandardMaterial('mk' + Math.random(), scene); mm.emissiveColor = C3.FromHexString(PAL.gold); mm.disableLighting = true; mm.alpha = 0.4; m.material = mm; m.isVisible = false; return m; });
    function makeCursor(color) {
      var n = new B.TransformNode('cur', scene), m = mat(color, 1.6, 1, 'flat'), frame = new B.TransformNode('fr', scene); frame.parent = n;
      [[0, S / 2], [0, -S / 2], [S / 2, 0], [-S / 2, 0]].forEach(function (p, i) {
        var bar = MB.CreateBox('cb', { width: i < 2 ? S + 0.08 : 0.08, height: 0.06, depth: i < 2 ? 0.08 : S + 0.08 }, scene); bar.parent = frame; bar.position.set(p[0], 0.12, p[1]); bar.material = m;
      });
      var beam = MB.CreateCylinder('cbeam', { height: 3.2, diameter: S * 0.8, tessellation: 4, cap: B.Mesh.NO_CAP }, scene); beam.parent = n; beam.rotation.y = Math.PI / 4; beam.position.y = 1.6; beam.material = mat(color, 0.5, 0.12, 'add'); glow.addExcludedMesh(beam);
      var tip = MB.CreateCylinder('ctip', { height: 0.4, diameterTop: 0.36, diameterBottom: 0, tessellation: 4 }, scene); tip.parent = n; tip.position.y = 2.0; tip.material = m;
      var ghost = new B.TransformNode('gh', scene); ghost.parent = n;
      [-0.38, 0.38].forEach(function (off) { var gr = MB.CreateBox('gr', { width: 0.08, height: 0.08, depth: S }, scene); gr.parent = ghost; gr.position.set(off, 0.18, 0); gr.material = mat(PAL.rail, 0.8, 0.5, 'add'); });
      return { node: n, frame: frame, tip: tip, ghost: ghost, kick: 0 };
    }
    var cursors = st.players.map(function (p) { return makeCursor(p.color); });
    var labels = st.players.map(function (p, i) {
      var d = document.createElement('div'); d.className = 'c3-name'; d.style.setProperty('--pc', p.color);
      d.innerHTML = '<span class="c3-nm">' + esc(i ? p.name : '나') + '</span><span class="c3-say"></span>';
      q('[data-labels]').appendChild(d); return { el: d, say: d.querySelector('.c3-say') };
    });

    /* ───────── 파편 · 빛 고리 · 글자 · 흔들림 ───────── */
    var bits = [], rings = [], pops = [], squashing = [], shake = 0, pulse = 0, flash = 0;
    function burst(x, y, z, hex, n, power) {
      var m = mat(hex, 1.6, 1, 'flat');
      for (var i = 0; i < n; i++) {
        var b = MB.CreateBox('bit', { size: 0.06 + Math.random() * 0.1 }, scene); b.material = m; b.position.set(x, y, z);
        var a = Math.random() * Math.PI * 2, sp = (0.6 + Math.random()) * (power || 1);
        bits.push({ m: b, v: new V3(Math.cos(a) * sp * 2.2, 2 + Math.random() * 3.5 * (power || 1), Math.sin(a) * sp * 2.2), life: 0.6 + Math.random() * 0.35, spin: (Math.random() - 0.5) * 14 });
      }
    }
    function ring(x, z, hex, size) {
      var r = MB.CreateTorus('ring', { diameter: 1, thickness: 0.06, tessellation: 24 }, scene); r.position.set(x, 0.2, z); r.material = mat(hex, 1.8, 1, 'flat');
      rings.push({ m: r, t: 0, size: size || 2.2 });
    }
    function project(v) {
      var w = engine.getRenderWidth(), h = engine.getRenderHeight();
      var p = V3.Project(v, B.Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(w, h));
      var k = canvas.clientWidth / w;
      return { x: p.x * k, y: p.y * k, ok: p.z > 0 && p.z < 1 };
    }
    function pop(x, y, z, text, cls) { var d = document.createElement('div'); d.className = 'c3-pop ' + (cls || ''); d.textContent = text; q('[data-labels]').appendChild(d); pops.push({ el: d, p: new V3(x, y, z), t: 0 }); }
    function big(text, ms, cls) { var el = q('[data-big]'); el.textContent = text; el.className = 'c3-big on ' + (cls || ''); clearTimeout(big.t); big.t = setTimeout(function () { el.className = 'c3-big'; }, ms || 900); }
    function tip(text) { var el = q('[data-tip]'); el.textContent = text; el.className = 'c3-tip on'; clearTimeout(tip.t); tip.t = setTimeout(function () { el.className = 'c3-tip'; }, 1400); }

    /* ───────── 입력: ←→ 한 번 = 한 칸 (누르고 있으면 반복) · Space 한 번 = 한 박자 (e.code — 한글 자판에서도) ───────── */
    var pend = { dx: 0, act: false }, rep = { k: null, t: 0 };
    var CODE = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', Space: 'act', KeyE: 'act' };
    function press(k) { if (k === 'act') pend.act = true; else { pend.dx = k === 'l' ? -1 : 1; rep.k = k; rep.t = 0.2; } }
    on(window, 'keydown', function (e) {
      var k = CODE[e.code]; if (!k || st.phase === 'ready' || ended) return;
      e.preventDefault(); e.stopPropagation();
      if (e.repeat) return;
      press(k);
    }, true);
    on(window, 'keyup', function (e) { var k = CODE[e.code]; if (!k) return; if (st.phase !== 'ready' && !ended) e.stopPropagation(); if (rep.k === k) rep.k = null; }, true);
    on(window, 'blur', function () { rep.k = null; });
    Array.prototype.forEach.call(box.querySelectorAll('[data-pad]'), function (bt) {
      on(bt, 'pointerdown', function (e) { e.preventDefault(); if (st.phase !== 'ready' && !ended) press(bt.dataset.pad); });
      on(bt, 'pointerup', function () { if (rep.k === bt.dataset.pad) rep.k = null; });
      on(bt, 'pointerleave', function () { if (rep.k === bt.dataset.pad) rep.k = null; });
    });

    /* ───────── HUD ───────── */
    var hudCache = {};
    function set(sel, v) { if (hudCache[sel] === v) return; hudCache[sel] = v; q(sel).textContent = v; }
    function hud() {
      var sig = String(st.signals);
      if (hudCache.sig !== sig) {
        hudCache.sig = sig;
        var s = '<span>신호등</span>'; for (var j = 0; j < SIGNALS; j++) s += '<i class="' + (j < st.signals ? 'on' : '') + '"></i>';
        if (st.signals > SIGNALS) s += '<b>+' + (st.signals - SIGNALS) + '</b>';
        q('[data-signals]').innerHTML = s;
      }
      var g = C.gap(st), bar = q('[data-gap]');
      bar.style.width = Math.max(0, Math.min(1, g / 7)) * 100 + '%'; bar.className = g < 2 ? 'low' : '';
      q('[data-vig]').className = 'c3-vignette' + (g < 2 && st.phase === 'run' ? ' on' : '');
      var m = C.meters(st);
      set('[data-dist]', fmt(m));
      q('.c3-dist').className = 'c3-dist' + (best > 0 && m > best ? ' record' : '');
      set('[data-speed]', String(Math.round(st.v * CFG.meters * 3.6 * 1.6)));
      set('[data-bpm]', String(Math.round(C.bpm(st))));
      set('[data-combo]', st.combo >= 2 ? '딱 ×' + st.combo : '');
      // 박자 표시: 양쪽에서 가운데로 다가오는 눈금, 가운데에 닿는 순간이 박자
      var f = st.beat - Math.floor(st.beat);
      for (var i = 0; i < 4; i++) {
        var d = (i + 1 - f) * 34;
        ticks[i].style.transform = 'translateX(' + (-d) + 'px)'; ticks[i + 4].style.transform = 'translateX(' + d + 'px)';
        ticks[i].style.opacity = ticks[i + 4].style.opacity = String(Math.max(0, 1 - (i + 1 - f) / 4));
      }
      q('[data-core]').style.transform = 'scale(' + (1 + pulse * 0.5) + ')';
    }

    function react(ev) {
      var me = ev.who === st.players[0];
      if (ev.type === 'beat') { pulse = 1; sfx.beat(st.beats, C.bpm(st), Math.max(0, C.speedK(st))); return; }
      if (ev.type === 'hit' || ev.type === 'break') {
        var x = wx(ev.x), z = wz(ev.z), rock = ev.kind === C.ROCK, d = deco[C.key(ev.x, ev.z)], wire = rock ? PAL.rockWire : PAL.leafWire;
        var cu = cursors[st.players.indexOf(ev.who)]; if (cu) cu.kick = 1;
        if (ev.type === 'hit') {
          burst(x, 0.7, z, wire, ev.beat ? 10 : 6, ev.beat ? 1.1 : 0.8);
          if (d) { d.metadata = d.metadata || {}; d.metadata.base = (d.metadata.base || d.scaling.x) * 0.88; d.metadata.squash = 1; squashing.push(d); }
          shake = Math.max(shake, me ? (rock ? 0.16 : 0.11) : 0.04);
          if (me || Math.random() < 0.5) sfx.hit(ev.kind, ev.beat && me);
          if (me) pop(x, 1.7, z, ev.beat ? '딱!' : '탁', ev.beat ? 'beat' : '');
          if (ev.beat && me) ring(x, z, PAL.gold, 2.4);
        } else {
          burst(x, 0.7, z, wire, 18, 1.4); burst(x, 0.7, z, rock ? '#ffffff' : PAL.orb, 8, 1.1);
          ring(x, z, wire, 3.2);
          if (d) { d.dispose(); delete deco[C.key(ev.x, ev.z)]; }
          shake = Math.max(shake, me ? 0.26 : 0.08); flash = Math.max(flash, me ? 0.5 : 0.15); sfx.brk(ev.kind);
          pop(x, 1.9, z, rock ? '쾅!' : '뚝!', 'gold');
          dropRow(ev.z); if (ev.z >= built.lo && ev.z <= built.hi) buildRow(ev.z);
        }
      } else if (ev.type === 'place') {
        buildTrack(st.track.length - 1, true);
        var pc = cursors[st.players.indexOf(ev.who)]; if (pc) pc.kick = 1;
        if (me) { sfx.place(ev.beat, st.combo); shake = Math.max(shake, 0.05); if (ev.beat) { pop(wx(ev.x), 1.5, wz(ev.z), '딱!', 'beat'); ring(wx(ev.x), wz(ev.z), PAL.rail, 2); } }
        else if (Math.random() < 0.6) sfx.place(false, 0);
      } else if (ev.type === 'far') { if (me) { sfx.nope(); tip('레일 끝 바로 앞이나 비스듬히 옆 칸에서 놓아요'); } }
      else if (ev.type === 'water') { if (me) { sfx.nope(); tip('물에는 못 놓아요 — 틈으로 건너요'); } }
      else if (ev.type === 'station') {
        var sta = C.stationAt(st, ev.x, ev.z);
        if (sta && sta.lamp) { sta.lamp.material = mat(PAL.ok, 1.6, 1, 'flat'); if (sta.beam) sta.beam.material = mat(PAL.ok, 0.6, 0.16, 'add'); }
        [PAL.gold, PAL.edge, PAL.grid, PAL.ok].forEach(function (h) { burst(wx(ev.x), 2.2, wz(ev.z), h, 7, 1.7); });
        ring(wx(ev.x), wz(ev.z), PAL.ok, 5); sfx.station(); shake = Math.max(shake, 0.12); flash = Math.max(flash, 0.4);
        big(ev.n <= SIGNALS ? '신호등 ' + ev.n + '/' + SIGNALS : '역 ' + ev.n + ' 통과!', 1100, 'good');
      } else if (ev.type === 'go') { sfx.go(); big('출발!', 800, 'good'); }
      else if (ev.type === 'derail') { sfx.derail(); shake = 0.7; flash = 1; end(); }
    }

    /* ───────── 매 프레임 ───────── */
    var last = performance.now(), warnT = 0, carTilt = 0, focus = 2, camX = 0;
    function frame() {
      if (!alive) return;
      var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (st.phase === 'countdown' || st.phase === 'run') {
        if (rep.k) { rep.t -= dt; if (rep.t <= 0) { pend.dx = rep.k === 'l' ? -1 : 1; rep.t = CFG.moveRepeat; } }
        var inp = { dx: pend.dx, act: pend.act };
        pend = { dx: 0, act: false };
        C.step(st, dt, inp);
        st.events.slice().forEach(react);
        if (st.phase === 'countdown') big(String(Math.ceil(st.countdown)), 300);
        warnT -= dt;
        if (C.gap(st) < 2 && st.phase === 'run' && warnT <= 0) { sfx.warn(); warnT = 0.45; }
      }
      var k = Math.max(0, C.speedK(st));
      pulse = Math.max(0, pulse - dt * 4.5); flash = Math.max(0, flash - dt * 3);
      // 박자에 맞춰 바닥 · 문 · 앞줄이 숨 쉰다
      tileM.emissiveTexture.level = 0.3 + pulse * 0.55 + k * 0.15;
      archM.emissiveColor = C3.FromHexString(PAL.edge).scale(0.25 + pulse * 0.9);
      front.material.alpha = 0.12 + pulse * 0.22;
      waterM.emissiveTexture.vOffset = (now / 1000 * 0.6) % 1;
      glow.intensity = 0.55 + pulse * 0.25;
      if (pipe) { pipe.chromaticAberration.aberrationAmount = k * 28 + flash * 40; pipe.imageProcessing.exposure = 1.2 + flash * 0.6; }
      // 코스터
      var cp = C.posAt(st, st.s), ah = C.posAt(st, st.s + 0.15), bh = C.posAt(st, st.s - 0.15);
      car.position.set(wx(cp.x), 0.02 + (st.phase === 'run' ? Math.sin(now / 55) * 0.015 * (1 + k) : 0), wz(cp.z));
      var want = Math.atan2(wx(ah.x) - wx(bh.x), wz(ah.z) - wz(bh.z));
      var turn = Math.atan2(Math.sin(want - car.rotation.y), Math.cos(want - car.rotation.y));
      car.rotation.y += turn * Math.min(1, dt * 12);
      if (st.phase === 'over') { carTilt = Math.min(1.3, carTilt + dt * 3); car.rotation.z = carTilt; car.position.y = carTilt * 0.35; }
      else car.rotation.z += (-turn * 0.8 - car.rotation.z) * Math.min(1, dt * 8);
      // 카메라: 코스터 바로 뒤 낮게, 앞을 본다. 빠를수록 시야가 넓어지고 낮아진다
      focus += (cp.z - focus) * Math.min(1, dt * 5);
      camX += (wx(cp.x) * 0.55 - camX) * Math.min(1, dt * 4);
      updateRows(focus);
      far.position.z = wz(focus); far.position.x = camX * 0.3; wheel.rotation.z += dt * 0.12;
      shake *= Math.pow(0.012, dt);
      var sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      cam.fov += ((0.92 + k * 0.32 + pulse * 0.015) - cam.fov) * Math.min(1, dt * 3);
      cam.position.set(camX + sx, 6.8 - k * 0.9 + sy, wz(focus) - 6.8 + k * 0.8);
      cam.setTarget(new V3(camX * 0.6 + sx * 0.5, 0, wz(focus) + 7));
      // 맨 앞줄 · 놓을 수 있는 칸
      var R = C.frontRow(st), e = C.trackEnd(st), low = C.gap(st) < 2 && st.phase === 'run', mi = 0;
      front.position.set(0, 0.03, wz(R));
      for (var dx = -1; dx <= 1; dx++) {
        var x = e[0] + dx; if (!C.canPlace(st, x, R)) continue;
        var mk = marks[mi++]; mk.isVisible = true; mk.position.set(wx(x), 0.04, wz(R));
        mk.material.emissiveColor = C3.FromHexString(low ? PAL.bad : PAL.gold);
        mk.material.alpha = 0.22 + 0.3 * pulse + (low ? 0.2 * (0.5 + 0.5 * Math.sin(now / 60)) : 0);
      }
      for (; mi < marks.length; mi++) marks[mi].isVisible = false;
      // 커서
      st.players.forEach(function (p, i) {
        var cu = cursors[i], tx = wx(p.x) + (i ? 0.04 : -0.04), tz = wz(p.z);
        cu.node.position.x += (tx - cu.node.position.x) * Math.min(1, dt * 26);
        cu.node.position.z += (tz - cu.node.position.z) * Math.min(1, dt * 18);
        cu.kick = Math.max(0, cu.kick - dt * 6);
        var sc = 1 + pulse * 0.08 + cu.kick * 0.18; cu.frame.scaling.set(sc, 1, sc);
        cu.tip.position.y = 2.0 + Math.sin(now / 240 + i) * 0.08 - cu.kick * 0.5;
        cu.ghost.setEnabled(C.canPlace(st, p.x, p.z));
        var s = project(new V3(cu.node.position.x, 2.5, cu.node.position.z));
        var L = labels[i], same = st.players[1 - i] && st.players[1 - i].x === p.x ? (i ? 24 : -24) : 0;   // 같은 칸이면 이름표를 양옆으로
        L.el.style.transform = 'translate(' + (s.x + same) + 'px,' + s.y + 'px)'; L.el.style.display = s.ok ? '' : 'none';
        var said = p.sayT > 0 ? p.say : '';
        if (L.say.textContent !== said) { L.say.textContent = said; L.say.className = 'c3-say' + (said ? ' on' : ''); }
      });
      // 레일 떨어지기 · 출렁 · 파편 · 고리 · 글자
      drops = drops.filter(function (n) {
        if (n.isDisposed()) return false;
        n.metadata.dropT += dt / 0.12; var t = Math.min(1, n.metadata.dropT);
        n.position.y = 0.02 + 1.4 * (1 - t) * (1 - t);
        if (t >= 1) { burst(n.position.x, 0.2, n.position.z, PAL.rail, 5, 0.5); return false; }
        return true;
      });
      squashing = squashing.filter(function (d) {
        if (d.isDisposed()) return false;
        d.metadata.squash = Math.max(0, d.metadata.squash - dt * 6);
        var sq = d.metadata.squash, base = d.metadata.base;
        d.scaling.set(base * (1 + 0.22 * sq), base * (1 - 0.28 * sq), base * (1 + 0.22 * sq));
        return sq > 0;
      });
      bits = bits.filter(function (b) {
        b.life -= dt; b.v.y -= 13 * dt; b.m.position.addInPlace(b.v.scale(dt)); b.m.rotation.x += b.spin * dt; b.m.rotation.z += b.spin * dt;
        if (b.m.position.y < 0.05) { b.m.position.y = 0.05; b.v.scaleInPlace(0.4); b.v.y = Math.abs(b.v.y) * 0.3; }
        b.m.scaling.setAll(Math.max(0.01, Math.min(1, b.life * 2)));
        if (b.life <= 0) { b.m.dispose(); return false; } return true;
      });
      rings = rings.filter(function (r) {
        r.t += dt / 0.35; var s = 0.4 + r.t * r.size; r.m.scaling.set(s, 1, s); r.m.visibility = Math.max(0, 1 - r.t);
        if (r.t >= 1) { r.m.dispose(); return false; } return true;
      });
      pops = pops.filter(function (pp) {
        pp.t += dt; var s = project(pp.p.add(new V3(0, pp.t * 1.4, 0)));
        pp.el.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px) scale(' + (1 + Math.max(0, 0.35 - pp.t) * 1.5) + ')';
        pp.el.style.opacity = String(Math.max(0, 1 - pp.t / 0.7));
        if (pp.t > 0.7) { pp.el.remove(); return false; } return true;
      });
      drawLines(k);
      hud();
      scene.render();
    }
    // 속도선: 화면 가운데 위쪽에서 바깥으로 날아가는 빛줄기
    function drawLines(k) {
      var w = lines.clientWidth, h = lines.clientHeight;
      if (lines.width !== w || lines.height !== h) { lines.width = w; lines.height = h; }
      lctx.clearRect(0, 0, w, h);
      if (st.phase !== 'run' || k < 0.08) return;
      var n = Math.floor(6 + k * 34), cx = w / 2, cy = h * 0.36;
      lctx.lineWidth = 1.5 + k;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, r0 = (0.42 + Math.random() * 0.35) * Math.max(w, h) * 0.5, len = 20 + k * 110 * Math.random();
        lctx.strokeStyle = i % 3 ? 'rgba(120,240,255,' + (0.05 + k * 0.2) + ')' : 'rgba(255,120,220,' + (0.05 + k * 0.16) + ')';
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
      var sc = C.score(st), record = sc.meters > best;
      if (record) saveBest(sc.meters);
      setTimeout(function () {
        if (!alive) return;
        over('<div class="c3-card"><div class="c3-eyebrow">' + esc(wa(o.partner.name)) + ' 같이 · 탈선!</div>' +
          '<div class="c3-score"><b>' + fmt(sc.meters) + '</b><span>m</span></div>' +
          '<div class="c3-rec' + (record ? ' new' : '') + '">' + (record ? (best > 0 ? '새 기록! (전 ' + fmt(best) + ' m)' : '첫 기록!') : '최고 기록 ' + fmt(best) + ' m') + '</div>' +
          '<div class="c3-stats"><span>신호등 <b>' + Math.min(sc.signals, SIGNALS) + '</b>/' + SIGNALS + '</span><span>최고 콤보 <b>' + sc.bestCombo + '</b></span><span>최고 <b>' + Math.round(sc.topSpeed * CFG.meters * 3.6 * 1.6) + '</b> km/h</span><span><b>' + sc.seconds.toFixed(0) + '</b>초</span></div>' +
          '<div class="c3-row"><button type="button" class="c3-btn main" data-again>다시 달리기</button>' + (o.onQuit ? '<button type="button" class="c3-btn" data-q>' + esc(o.quitLabel || '일어나기') + '</button>' : '') + '</div></div>', function (el) {
          el.querySelector('[data-again]').onclick = function () { api.destroy(); var nx = mount(box, Object.assign({}, opts, { seed: null, autostart: true })); api.destroy = nx.destroy; api.state = nx.state; };
          var qq = el.querySelector('[data-q]'); if (qq) qq.onclick = function () { o.onQuit(); };
          el.querySelector('[data-again]').focus();
        });
        if (o.onEnd) o.onEnd(sc);
      }, 1300);
    }
    if (o.autostart) start();
    else over('<div class="c3-card"><div class="c3-eyebrow">도로랜드 롤러코스터 · 둘이 · ' + esc(wa(o.partner.name)) + ' 같이</div>' +
      '<h2>코스터가 달려와요.<br>앞에 레일을 놓아 오래 달려요!</h2>' +
      '<ul class="c3-rules"><li><kbd>←</kbd><kbd>→</kbd> 커서는 레일 맨 앞줄에서 좌우로만 움직여요</li>' +
      '<li><kbd>Space</kbd> 빈 칸이면 <b class="cy">철컥, 레일</b> · 바위 · 나무면 <b>탁!</b> (바위 3번 · 나무 2번)</li>' +
      '<li>비스듬히 옆 칸에 놓으면 길이 그쪽으로 꺾여요. 물은 틈으로만 건너요</li>' +
      '<li>음악 박자에 맞춰 치면 <b class="gold">딱!</b> 두 배로 세게. 박자는 점점 빨라져요</li>' +
      '<li>' + esc(o.partner.name) + '도 똑같이 놓고 부숴요. 누가 뭘 할지는 눈치껏!</li></ul>' +
      (best > 0 ? '<div class="c3-rec">우리 최고 기록 ' + fmt(best) + ' m</div>' : '') +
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
