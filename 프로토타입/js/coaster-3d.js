/* coaster-3d.js — 롤러코스터 레일 질주 3D 화면. 아기자기한 파스텔 낮 섬(영균 11/30 "아기자기하게").
   규칙은 coaster-run.js, 여기는 그리기 · 코스터 뒤에서 따라가는 카메라 · 부드러운 빛 · 그림자 · 박자에 맞춰 통통 · 속도감 · 타격감 · 음악 · HUD 만.
   DL.Coaster3D.mount(box, opts) → { destroy, state }
     opts = { me: { name, color }, partner: { name, color }, seed?, autostart?, onEnd?(score), onQuit?, quitLabel? }
   생김새는 도로랜드 것: 놀이공원 섬(동글동글한 나무 · 꽃 · 울타리 · 깃발 줄) · 옛 물길 · 나무 레일 코스터 · 역의 신호등 · 먼 관람차. 다른 게임의 생김새는 베끼지 않는다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var PAL = {
    skyTop: '#6cc0ff', skyMid: '#9fdcff', horizon: '#fff3dc', fog: '#e8f6ff',
    grassA: '#7fd35f', grassB: '#71c653', dirt: '#d9a771', meadow: '#8fd46c',
    rail: '#ff6f7d', tie: '#c98a56', rock: '#c4c0d6', rockSpot: '#a19cba', trunk: '#a86b42', leafA: '#5fcf6b', leafB: '#86e27a', fruit: '#ff8f7a',
    water: '#62d2f0', car: '#ff8f6b', carTrim: '#fff3e0', wheel: '#6a5a86', head: '#fff6c2', skin: '#ffe0c2',
    fence: '#fff6e8', gold: '#ffc94d', ok: '#5ad17a', bad: '#ff6b6b',
    flowers: ['#ff8fb1', '#ffffff', '#ffd25a', '#b8a4ff'], flags: ['#ff8a8a', '#ffd166', '#7fd6a7', '#8ec5ff', '#c9a7ff']
  };
  var S = 1.6, SIGNALS = 8, BEST_KEY = 'dl.coaster.best';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function jong(name) { var ch = String(name).charCodeAt(String(name).length - 1); return ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 !== 0; }
  function wa(name) { return name + (jong(name) ? '과' : '와'); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function readBest() { try { return +(localStorage.getItem(BEST_KEY) || 0) || 0; } catch (e) { return 0; } }
  function saveBest(m) { try { localStorage.setItem(BEST_KEY, String(m)); } catch (e) { /* 저장이 막혀도 판은 돈다 */ } }

  /* ───────── 소리: 통통 튀는 박자 음악(부드러운 킥 · 마림바 · 베이스) + 효과음. Web Audio, 출발 단추를 누른 뒤 ───────── */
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
    function marimba(f, peak, at) { tone(f, 0.22, 'sine', peak, at); tone(f * 4, 0.05, 'sine', peak * 0.3, at); }
    function safe(fn) { return function () { if (!ac) return; try { if (ac.state === 'suspended') ac.resume(); fn.apply(null, arguments); } catch (e) { /* 소리가 막혀도 판은 돈다 */ } }; }
    var BASS = [130.8, 130.8, 110, 110, 87.3, 87.3, 98, 98];          // C · Am · F · G 두 박씩
    var MEL = [523.3, 659.3, 784, 659.3, 440, 523.3, 659.3, 523.3, 349.2, 440, 523.3, 440, 392, 493.9, 587.3, 493.9];
    return {
      beat: safe(function (n, bpm, k) {
        var half = 30 / bpm;
        tone(110, 0.12, 'sine', 0.38, 0, 50);                                   // 부드러운 킥
        noise(0.03, 8000, 0.03 + k * 0.03, half, 'highpass');                    // 엇박 찰랑
        tone(BASS[n % 8], half * 1.6, 'triangle', 0.14);                         // 베이스
        marimba(MEL[(n * 2) % 16], 0.09);                                        // 마림바
        if (k > 0.2) marimba(MEL[(n * 2 + 1) % 16], 0.07, half);                 // 빨라지면 반 박마다
      }),
      hit: safe(function (kind, beat) {
        if (beat) { marimba(1046.5, 0.16); tone(1568, 0.06, 'triangle', 0.06, 0.03); }
        if (kind === 1) { noise(0.08, 1500, 0.35); tone(220, 0.06, 'triangle', 0.12); } else { tone(160, 0.09, 'triangle', 0.3); noise(0.04, 900, 0.16); }
      }),
      brk: safe(function (kind) { noise(0.22, kind === 1 ? 2000 : 1200, 0.35); [784, 988, 1175].forEach(function (f, i) { marimba(f, 0.1, i * 0.05); }); }),
      place: safe(function (beat, combo) { var f = 523.3 * Math.pow(1.06, Math.min(combo, 12)); tone(f, 0.05, 'square', beat ? 0.06 : 0.04); tone(180, 0.06, 'triangle', 0.2); if (beat) marimba(f * 2, 0.08, 0.02); }),
      nope: safe(function () { tone(260, 0.12, 'triangle', 0.12, 0, 180); }),
      station: safe(function () { [523, 659, 784, 1046].forEach(function (f, i) { marimba(f, 0.14, i * 0.08); }); }),
      warn: safe(function () { tone(440, 0.07, 'triangle', 0.1); }),
      derail: safe(function () { noise(0.6, 600, 0.4); tone(300, 0.7, 'triangle', 0.2, 0, 80); }),
      go: safe(function () { marimba(523, 0.15); marimba(784, 0.15, 0.14); marimba(1046, 0.15, 0.28); }),
      close: function () { try { if (ac && ac.close) ac.close(); } catch (e) { /* */ } }
    };
  }

  function mount(box, opts) {
    var C = DL.CoasterRun, B = window.BABYLON, CFG = C.CFG, V3 = B.Vector3, MB = B.MeshBuilder, C3 = B.Color3;
    var o = Object.assign({ me: { name: '나', color: '#ff9f43' }, partner: { name: '민서', color: '#ff7eb6' } }, opts || {});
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

    /* ───────── 장면 · 햇빛 · 그림자 · 화면 효과 ───────── */
    var engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    var scene = new B.Scene(engine);
    var fogC = C3.FromHexString(PAL.fog);
    scene.clearColor = new B.Color4(fogC.r, fogC.g, fogC.b, 1);
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = fogC; scene.fogStart = 38; scene.fogEnd = 95;
    var cam = new B.FreeCamera('cam', new V3(0, 6, -7), scene); cam.minZ = 0.3; cam.maxZ = 400; cam.fov = 0.9;
    var hemi = new B.HemisphericLight('h', new V3(0.1, 1, -0.2), scene); hemi.intensity = 0.62; hemi.diffuse = C3.FromHexString('#fff8ee'); hemi.groundColor = C3.FromHexString('#8fc57a').scale(0.6);
    var sun = new B.DirectionalLight('sun', new V3(-0.45, -1, 0.4), scene); sun.intensity = 0.75; sun.diffuse = C3.FromHexString('#fff1d8'); sun.position = new V3(20, 40, -20);
    var shadows = new B.ShadowGenerator(2048, sun); shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM; shadows.bias = 0.004; shadows.darkness = 0.45;
    var pipe = null;
    try {
      pipe = new B.DefaultRenderingPipeline('fx', true, scene, [cam]);
      pipe.samples = 4; pipe.fxaaEnabled = true;
      pipe.bloomEnabled = true; pipe.bloomThreshold = 0.92; pipe.bloomWeight = 0.15; pipe.bloomKernel = 48; pipe.bloomScale = 0.5;
      pipe.imageProcessingEnabled = true; pipe.imageProcessing.contrast = 1.12; pipe.imageProcessing.exposure = 0.95;
      pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = 1.1; pipe.imageProcessing.vignetteColor = new B.Color4(0.35, 0.25, 0.3, 0);
      pipe.chromaticAberrationEnabled = true; pipe.chromaticAberration.aberrationAmount = 0;
    } catch (e) { pipe = null; /* 효과가 안 되는 컴퓨터면 그냥 그린다 */ }

    var mats = {};
    function mat(hex, glowK, alpha, opt) {
      var k = hex + '|' + (glowK || 0) + '|' + (alpha || 1) + '|' + (opt || '');
      if (mats[k]) return mats[k];
      var m = new B.StandardMaterial('m' + k, scene);
      m.diffuseColor = C3.FromHexString(hex); m.specularColor = new C3(0.06, 0.06, 0.06);
      m.emissiveColor = C3.FromHexString(hex).scale(glowK || 0.06);                                         // 그늘도 칙칙하지 않게 살짝 밝힘
      if (alpha) m.alpha = alpha;
      if (opt === 'soft') {                                                                                // 가장자리가 하얗게 뜨는 말랑한 느낌
        m.emissiveFresnelParameters = new B.FresnelParameters(); m.emissiveFresnelParameters.leftColor = new C3(0.35, 0.33, 0.3);
        m.emissiveFresnelParameters.rightColor = C3.FromHexString(hex).scale(0.1); m.emissiveFresnelParameters.power = 2.2; m.emissiveFresnelParameters.bias = 0.1;
      }
      if (opt === 'flat') { m.disableLighting = true; m.emissiveColor = C3.FromHexString(hex); }
      return (mats[k] = m);
    }
    function caster(m) { shadows.addShadowCaster(m); return m; }

    // 하늘: 지평선은 크림빛, 위로 갈수록 맑은 하늘색
    var skyM = new B.StandardMaterial('sky', scene);
    (function () {
      var t = new B.DynamicTexture('grad', { width: 4, height: 256 }, scene, false), c = t.getContext(), g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, PAL.skyTop); g.addColorStop(0.55, PAL.skyMid); g.addColorStop(0.9, PAL.horizon); g.addColorStop(1, PAL.horizon);
      c.fillStyle = g; c.fillRect(0, 0, 4, 256); t.update(); skyM.emissiveTexture = t;
    })();
    skyM.disableLighting = true; skyM.backFaceCulling = false; skyM.fogEnabled = false; skyM.diffuseColor = new C3(0, 0, 0);
    var sky = MB.CreateCylinder('skyc', { height: 200, diameter: 380, tessellation: 32, cap: B.Mesh.NO_CAP }, scene); sky.material = skyM; sky.position.y = 70; sky.infiniteDistance = true;

    // 먼 풍경(카메라를 따라 지평선에 머문다): 둥근 언덕 · 뭉게구름 · 도로랜드 관람차
    var far = new B.TransformNode('far', scene), wheel, clouds = [];
    (function () {
      [['#8fd47a', -60, 150, 70], ['#7cc96c', 50, 165, 80], ['#a3dd8a', -20, 185, 90], ['#93d27e', 95, 140, 60], ['#86cf73', -110, 130, 60]].forEach(function (h) {
        var hill = MB.CreateSphere('hill', { diameter: h[3], segments: 16 }, scene); hill.parent = far; hill.scaling.set(0.8, 0.22, 0.8); hill.position.set(h[1] * 1.4, -3, h[2] + 60); hill.material = mat(h[0], 0.3);
      });
      wheel = new B.TransformNode('wheel', scene); wheel.parent = far; wheel.position.set(-55, 13, 190);
      var rim = MB.CreateTorus('rim', { diameter: 22, thickness: 0.8, tessellation: 48 }, scene); rim.parent = wheel; rim.rotation.x = Math.PI / 2; rim.material = mat('#ffb3c7', 0.35);
      var hub = MB.CreateSphere('hub', { diameter: 2, segments: 12 }, scene); hub.parent = wheel; hub.material = mat(PAL.carTrim, 0.3);
      for (var s = 0; s < 10; s++) {
        var ang = s * Math.PI / 5;
        var sp = MB.CreateBox('sp', { width: 0.25, height: 11, depth: 0.25 }, scene); sp.parent = wheel; sp.rotation.z = -ang; sp.position.set(Math.sin(ang) * 5.5, Math.cos(ang) * 5.5, 0); sp.material = mat('#ffffff', 0.3);
        var cab = MB.CreateSphere('cab', { diameter: 2, segments: 10 }, scene); cab.parent = wheel; cab.position.set(Math.sin(ang) * 11, Math.cos(ang) * 11, 0); cab.material = mat(PAL.flags[s % 5], 0.3);
      }
      [-1, 1].forEach(function (sd) { var l = MB.CreateCylinder('leg', { height: 17, diameter: 0.7 }, scene); l.parent = far; l.position.set(-55 + sd * 4, 5, 190); l.rotation.z = sd * 0.24; l.material = mat('#ffffff', 0.3); });
      for (var c = 0; c < 9; c++) {
        var cl = new B.TransformNode('cloud', scene); cl.parent = far; cl.position.set(-120 + c * 30 + Math.random() * 14, 28 + Math.random() * 16, 120 + Math.random() * 60);
        for (var p = 0; p < 4; p++) { var puff = MB.CreateSphere('puff', { diameter: 7 + Math.random() * 6, segments: 10 }, scene); puff.parent = cl; puff.position.set(p * 4 - 6, Math.random() * 2, Math.random() * 2); puff.scaling.y = 0.7; puff.material = mat('#ffffff', 0.85); }
        clouds.push(cl);
      }
      far.getChildMeshes().forEach(function (m) { m.material.fogEnabled = false; });
    })();

    /* ───────── 모양 원본 (instance 로 찍는다) ───────── */
    var waterM = new B.StandardMaterial('water', scene);
    (function () {
      var t = new B.DynamicTexture('wt', { width: 64, height: 64 }, scene, true), c = t.getContext();
      c.fillStyle = PAL.water; c.fillRect(0, 0, 64, 64);
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 4; c.lineCap = 'round';
      [[8, 14, 26], [36, 40, 56], [14, 50, 30]].forEach(function (w) { c.beginPath(); c.moveTo(w[0], w[1]); c.quadraticCurveTo((w[0] + w[2]) / 2, w[1] - 5, w[2], w[1]); c.stroke(); });
      t.update(); waterM.diffuseTexture = t; waterM.emissiveColor = new C3(0.25, 0.3, 0.32); waterM.specularColor = new C3(0.5, 0.5, 0.5); waterM.specularPower = 32;
    })();
    var protos = {};
    function proto(name, mesh, m, cast) { mesh.material = m; mesh.position.y = -80; mesh.isPickable = false; mesh.receiveShadows = true; if (cast) caster(mesh); protos[name] = mesh; return mesh; }
    proto('grassA', MB.CreateBox('gA', { width: S, height: 0.3, depth: S }, scene), mat(PAL.grassA));
    proto('grassB', MB.CreateBox('gB', { width: S, height: 0.3, depth: S }, scene), mat(PAL.grassB));
    proto('slab', MB.CreateBox('slab', { width: C.COLS * S + 0.3, height: 0.9, depth: S }, scene), mat(PAL.dirt, 0.18));
    proto('meadow', MB.CreateBox('md', { width: 14, height: 0.3, depth: S }, scene), mat(PAL.meadow, 0.15));
    proto('water', MB.CreateBox('wtr', { width: S, height: 0.1, depth: S }, scene), waterM);
    var rk = MB.CreateIcoSphere('rk', { radius: 0.55, subdivisions: 2 }, scene); rk.scaling.set(1.05, 0.72, 0.95); rk.bakeCurrentTransformIntoVertices();
    proto('rock', rk, mat(PAL.rock, 0.12, 1, 'soft'), true);
    proto('pebble', MB.CreateIcoSphere('pb', { radius: 0.2, subdivisions: 2 }, scene), mat(PAL.rockSpot, 0.12, 1, 'soft'), true);
    proto('trunk', MB.CreateCylinder('tk', { height: 0.7, diameterTop: 0.2, diameterBottom: 0.28, tessellation: 10 }, scene), mat(PAL.trunk), true);
    proto('crownA', MB.CreateSphere('ca', { diameter: 1.15, segments: 12 }, scene), mat(PAL.leafA, 0.12, 1, 'soft'), true);
    proto('crownB', MB.CreateSphere('cb', { diameter: 0.8, segments: 12 }, scene), mat(PAL.leafB, 0.12, 1, 'soft'), true);
    proto('fruit', MB.CreateSphere('fr', { diameter: 0.14, segments: 6 }, scene), mat(PAL.fruit, 0.3));
    PAL.flowers.forEach(function (c, i) { proto('flower' + i, MB.CreateSphere('fl', { diameter: 0.16, segments: 6 }, scene), mat(c, 0.35)); });
    proto('tie', MB.CreateBox('tie', { width: 1.1, height: 0.1, depth: 0.22 }, scene), mat(PAL.tie), true);
    var railM = MB.CreateCylinder('rl', { height: 1, diameter: 0.12, tessellation: 10 }, scene);
    railM.rotation.x = Math.PI / 2; railM.bakeCurrentTransformIntoVertices();          // 원본을 숨기기 전에 눕혀 굳힌다
    proto('rail', railM, mat(PAL.rail, 0.25, 1, 'soft'), true);
    proto('joint', MB.CreateSphere('jt', { diameter: 0.14, segments: 8 }, scene), mat(PAL.rail, 0.25));
    proto('post', MB.CreateBox('po', { width: 0.14, height: 0.7, depth: 0.14 }, scene), mat(PAL.fence, 0.3), true);
    proto('postCap', MB.CreateSphere('pc', { diameter: 0.2, segments: 6 }, scene), mat(PAL.fence, 0.3));
    proto('bar', MB.CreateBox('br', { width: 0.06, height: 0.08, depth: S }, scene), mat(PAL.fence, 0.3));
    proto('pole', MB.CreateCylinder('pl', { height: 3.4, diameter: 0.14, tessellation: 8 }, scene), mat(PAL.tie), true);
    proto('string', MB.CreateBox('sg', { width: C.COLS * S + 2.6, height: 0.03, depth: 0.03 }, scene), mat('#ffffff', 0.4));
    PAL.flags.forEach(function (c, i) {
      var f = MB.CreateDisc('fg', { radius: 0.32, tessellation: 3, sideOrientation: B.Mesh.DOUBLESIDE }, scene); f.rotation.z = -Math.PI / 2; f.bakeCurrentTransformIntoVertices();
      proto('flag' + i, f, mat(c, 0.3));
    });
    function inst(name, x, y, z, parent) { var m = protos[name].createInstance(name); m.position.set(x || 0, y || 0, z || 0); m.isPickable = false; if (parent) m.parent = parent; return m; }
    function wx(x) { return (x - (C.COLS - 1) / 2) * S; }
    function wz(z) { return z * S; }
    function hash(a, b) { var h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); }

    /* ───────── 판 ───────── */
    var st = C.create(o.seed != null ? o.seed : Math.floor(Math.random() * 1e9), [
      { name: o.me.name, color: o.me.color }, { name: o.partner.name, color: o.partner.color, bot: true }
    ]);
    var sfx = makeSound(), ended = false;

    /* ───────── 줄(잔디 · 흙판 · 바위 · 나무 · 물 · 역 · 울타리 · 깃발 줄 · 꽃 · 바깥 숲) — 보이는 줄만 ───────── */
    var rowsBuilt = {}, deco = {}, built = { lo: 0, hi: -1 }, arches = [];
    function tree(px, pz, h, big) {
      var n = new B.TransformNode('tr', scene); n.position.set(px, 0, pz);
      inst('trunk', 0, 0.35, 0, n); inst('crownA', 0, 1.05, 0, n); inst('crownB', 0.12, 1.6, -0.05, n);
      if (h > 0.5) { inst('fruit', 0.4, 1.0, -0.3, n); inst('fruit', -0.35, 1.25, -0.25, n); }
      var s = (big ? 1.35 : 0.68) + h * 0.2; n.scaling.set(s, s * (0.95 + h * 0.15), s); n.rotation.y = h * 6;
      return n;
    }
    function buildRow(z) {
      var list = [], pz = wz(z);
      list.push(inst('slab', 0, -0.6, pz));
      [-1, 1].forEach(function (sd) { list.push(inst('meadow', sd * (C.COLS * S / 2 + 7.2), -0.35, pz)); });
      for (var x = 0; x < C.COLS; x++) {
        var g = C.cell(st, x, z), px = wx(x), h = hash(x, z);
        if (g === C.WATER) { list.push(inst('water', px, -0.12, pz)); continue; }
        list.push(inst((x + z) % 2 ? 'grassA' : 'grassB', px, -0.15, pz));
        if (g === C.ROCK) {
          var rn = new B.TransformNode('rk', scene); rn.position.set(px, 0, pz);
          inst('rock', 0, 0.35, 0, rn); inst('pebble', 0.45 - h * 0.3, 0.12, -0.35, rn);
          rn.rotation.y = h * 6; var rs = 0.95 + h * 0.2; rn.scaling.set(rs, rs, rs);
          deco[C.key(x, z)] = rn; list.push(rn);
        } else if (g === C.TREE) {
          var tr = tree(px + (h - 0.5) * 0.2, pz, h, false);
          deco[C.key(x, z)] = tr; list.push(tr);
        } else if (h < 0.16) list.push(inst('flower' + Math.floor(h * 25) % 4, px + (h - 0.08) * 6, 0.05, pz + 0.4));
        var sta = C.stationAt(st, x, z);
        if (sta) list.push(buildStation(sta));
      }
      [-1, 1].forEach(function (sd) {                                      // 판 가장자리 하얀 울타리
        var n = new B.TransformNode('fc', scene); n.position.set(sd * (C.COLS * S / 2 + 0.35), 0, pz);
        inst('post', 0, 0.3, 0, n); inst('postCap', 0, 0.68, 0, n); inst('bar', 0, 0.45, 0, n); inst('bar', 0, 0.2, 0, n); list.push(n);
      });
      if (z % 9 === 4) {                                                   // 깃발 줄 문 — 박자에 맞춰 통통
        var ar = new B.TransformNode('arch', scene); ar.position.set(0, 0, pz);
        inst('pole', wx(-1) - 0.3, 1.7, 0, ar); inst('pole', wx(C.COLS) + 0.3, 1.7, 0, ar); inst('string', 0, 3.25, 0, ar);
        var fl = new B.TransformNode('flags', scene); fl.parent = ar; fl.position.y = 3.2;
        for (var f = 0; f < 11; f++) inst('flag' + (f % 5), -C.COLS * S / 2 + f * (C.COLS * S / 10), -0.28 - Math.sin(f / 10 * Math.PI) * 0.25, 0, fl);
        arches.push(fl); list.push(ar);
      }
      [-2.2, -3.6, -5, -7, C.COLS + 1.2, C.COLS + 2.6, C.COLS + 4, C.COLS + 6].forEach(function (xx) {   // 바깥 숲 · 꽃밭 (꾸밈)
        var hh = hash(xx + 50, z);
        if (hh < 0.4) list.push(tree(wx(xx) + (hh - 0.2) * 1.2, pz + hh, hh, true));
        else if (hh < 0.75) list.push(inst('flower' + Math.floor(hh * 40) % 4, wx(xx) + hh, -0.15, pz + hh * 0.8));
      });
      rowsBuilt[z] = list;
    }
    function buildStation(sta) {
      var n = new B.TransformNode('st', scene); n.position.set(wx(sta.x), 0, wz(sta.z));
      var plat = MB.CreateCylinder('plat', { height: 0.14, diameter: S * 1.25, tessellation: 24 }, scene); plat.parent = n; plat.position.y = 0.04; plat.material = mat('#ffe7b8', 0.2); plat.receiveShadows = true;
      var pole = MB.CreateCylinder('spole', { height: 2.2, diameter: 0.12 }, scene); pole.parent = n; pole.position.set(0.9, 1.1, 0.3); pole.material = mat('#ffffff', 0.25); caster(pole);
      var head = MB.CreateCapsule('shead', { height: 0.7, radius: 0.2 }, scene); head.parent = n; head.position.set(0.9, 2.3, 0.3); head.material = mat('#6a5a86', 0.15); caster(head);
      var lamp = MB.CreateSphere('lamp', { diameter: 0.26, segments: 10 }, scene); lamp.parent = n; lamp.position.set(0.9, 2.38, 0.12);
      lamp.material = sta.reached ? mat(PAL.ok, 0, 1, 'flat') : mat(PAL.bad, 0, 1, 'flat');
      var balloon = new B.TransformNode('bal', scene); balloon.parent = n; balloon.position.set(-0.5, 3.4, 0);   // 멀리서도 보이는 풍선 = 다음 역
      var bb = MB.CreateSphere('bb', { diameter: 0.9, segments: 12 }, scene); bb.parent = balloon; bb.scaling.y = 1.15; bb.material = sta.reached ? mat(PAL.ok, 0.3, 1, 'soft') : mat(PAL.gold, 0.3, 1, 'soft'); caster(bb);
      var str = MB.CreateCylinder('bs', { height: 3, diameter: 0.02 }, scene); str.parent = balloon; str.position.y = -1.9; str.material = mat('#ffffff', 0.5);
      sta.lamp = lamp; sta.balloon = bb; sta.bnode = balloon;
      return n;
    }
    function dropRow(z) { (rowsBuilt[z] || []).forEach(function (m) { m.dispose(); }); delete rowsBuilt[z]; }
    function updateRows(fz) {
      var lo = Math.max(0, Math.floor(fz) - 5), hi = Math.floor(fz) + 34;
      for (var z = built.lo; z < lo && z <= built.hi; z++) dropRow(z);
      for (var z2 = Math.max(lo, built.hi + 1); z2 <= hi; z2++) buildRow(z2);
      built.lo = lo; built.hi = Math.max(built.hi, hi);
      arches = arches.filter(function (a) { return !a.isDisposed(); });
      trackNodes.forEach(function (n, i) { if (n && st.track[i][1] < lo) { n.dispose(); trackNodes[i] = null; } });
    }

    /* ───────── 레일: 앞 칸에서 이 칸까지 한 토막 (비스듬하면 비스듬히) ───────── */
    var trackNodes = [], drops = [];
    function buildTrack(i, drop) {
      if (trackNodes[i]) trackNodes[i].dispose();
      var b = st.track[i], a = i > 0 ? st.track[i - 1] : [b[0], b[1] - 1];
      var ax = wx(a[0]), az = wz(a[1]), bx = wx(b[0]), bz = wz(b[1]), len = Math.hypot(bx - ax, bz - az);
      var n = new B.TransformNode('tk', scene); n.position.set((ax + bx) / 2, 0.02, (az + bz) / 2); n.rotation.y = Math.atan2(bx - ax, bz - az);
      [-0.38, 0.38].forEach(function (off) { var r = inst('rail', off, 0.2, 0, n); r.scaling.z = len + 0.06; inst('joint', off, 0.2, len / 2, n); });
      [-0.3, 0, 0.3].forEach(function (f) { inst('tie', 0, 0.08, f * len, n); });
      if (drop) { n.position.y = 1.4; n.metadata = { dropT: 0 }; drops.push(n); }
      trackNodes[i] = n;
    }
    for (var ti0 = 0; ti0 < st.track.length; ti0++) buildTrack(ti0, false);

    /* ───────── 코스터 (동글동글한 차 + 크림 띠 + 바퀴 + 타는 둘) ───────── */
    var car = new B.TransformNode('car', scene);
    (function () {
      var body = MB.CreateCapsule('b', { height: 1.9, radius: 0.48, tessellation: 18, capSubdivisions: 8 }, scene); body.parent = car; body.rotation.x = Math.PI / 2; body.scaling.set(1.05, 1, 0.66); body.position.y = 0.6;
      body.material = mat(PAL.car, 0.15, 1, 'soft');
      var band = MB.CreateTorus('band', { diameter: 1.0, thickness: 0.12, tessellation: 24 }, scene); band.parent = car; band.scaling.set(1.02, 1, 1.85); band.position.y = 0.72; band.material = mat(PAL.carTrim, 0.25);
      [[-0.5, 0.55], [0.5, 0.55], [-0.5, -0.55], [0.5, -0.55]].forEach(function (w) { var wh = MB.CreateCylinder('w', { height: 0.14, diameter: 0.36, tessellation: 16 }, scene); wh.parent = car; wh.rotation.z = Math.PI / 2; wh.position.set(w[0], 0.3, w[1]); wh.material = mat(PAL.wheel, 0.12); });
      [-0.22, 0.22].forEach(function (sx) { var hl = MB.CreateSphere('hl', { diameter: 0.18, segments: 8 }, scene); hl.parent = car; hl.position.set(sx, 0.62, 1.0); hl.material = mat(PAL.head, 0, 1, 'flat'); });
      [[o.me.color, 0.25], [o.partner.color, -0.45]].forEach(function (r) {
        var bd = MB.CreateCapsule('bd', { height: 0.5, radius: 0.18 }, scene); bd.parent = car; bd.position.set(0, 1.0, r[1]); bd.material = mat(r[0], 0.2, 1, 'soft');
        var hd = MB.CreateSphere('hd', { diameter: 0.36, segments: 12 }, scene); hd.parent = car; hd.position.set(0, 1.4, r[1]); hd.material = mat(PAL.skin, 0.2);
        var hat = MB.CreateSphere('hat', { diameter: 0.38, segments: 12, slice: 0.5 }, scene); hat.parent = car; hat.position.set(0, 1.46, r[1]); hat.material = mat(r[0], 0.2);
      });
      car.getChildMeshes().forEach(caster);
    })();

    /* ───────── 맨 앞줄 띠 · 놓을 수 있는 칸 · 커서 둘 ───────── */
    var front = MB.CreateBox('front', { width: C.COLS * S, height: 0.02, depth: S * 0.96 }, scene); front.material = mat('#ffffff', 0, 0.22, 'flat');
    var marks = [0, 1, 2].map(function () { var m = MB.CreateBox('mk', { width: S * 0.84, height: 0.03, depth: S * 0.84 }, scene); var mm = new B.StandardMaterial('mk' + Math.random(), scene); mm.emissiveColor = C3.FromHexString(PAL.gold); mm.disableLighting = true; mm.alpha = 0.5; m.material = mm; m.isVisible = false; return m; });
    function makeCursor(color) {
      var n = new B.TransformNode('cur', scene), m = mat(color, 0.35, 1, 'soft');
      var frame = MB.CreateTorus('ring', { diameter: S * 0.95, thickness: 0.12, tessellation: 4 }, scene); frame.parent = n; frame.rotation.y = Math.PI / 4; frame.position.y = 0.12; frame.material = m;
      var fill = MB.CreateBox('fill', { width: S * 0.9, height: 0.02, depth: S * 0.9 }, scene); fill.parent = n; fill.position.y = 0.06; fill.material = mat(color, 0, 0.28, 'flat');
      var tip = new B.TransformNode('tip', scene); tip.parent = n; tip.position.y = 2.1;
      var cone = MB.CreateCylinder('ctip', { height: 0.5, diameterTop: 0.5, diameterBottom: 0, tessellation: 12 }, scene); cone.parent = tip; cone.material = m; caster(cone);
      var ball = MB.CreateSphere('cball', { diameter: 0.5, segments: 12 }, scene); ball.parent = tip; ball.position.y = 0.3; ball.scaling.y = 0.5; ball.material = m;
      var ghost = new B.TransformNode('gh', scene); ghost.parent = n;
      [-0.38, 0.38].forEach(function (off) { var gr = MB.CreateBox('gr', { width: 0.1, height: 0.1, depth: S }, scene); gr.parent = ghost; gr.position.set(off, 0.22, 0); gr.material = mat(PAL.rail, 0.5, 0.45); });
      return { node: n, frame: frame, tip: tip, ghost: ghost, kick: 0 };
    }
    var cursors = st.players.map(function (p) { return makeCursor(p.color); });
    var labels = st.players.map(function (p, i) {
      var d = document.createElement('div'); d.className = 'c3-name'; d.style.setProperty('--pc', p.color);
      d.innerHTML = '<span class="c3-nm">' + esc(i ? p.name : '나') + '</span><span class="c3-say"></span>';
      q('[data-labels]').appendChild(d); return { el: d, say: d.querySelector('.c3-say') };
    });

    /* ───────── 파편 · 고리 · 글자 · 흔들림 ───────── */
    var bits = [], rings = [], pops = [], squashing = [], shake = 0, pulse = 0, flash = 0;
    function burst(x, y, z, hex, n, power) {
      var m = mat(hex, 0.3);
      for (var i = 0; i < n; i++) {
        var b = MB.CreateBox('bit', { size: 0.07 + Math.random() * 0.11 }, scene); b.material = m; b.position.set(x, y, z);
        var a = Math.random() * Math.PI * 2, sp = (0.6 + Math.random()) * (power || 1);
        bits.push({ m: b, v: new V3(Math.cos(a) * sp * 2, 2 + Math.random() * 3.2 * (power || 1), Math.sin(a) * sp * 2), life: 0.6 + Math.random() * 0.35, spin: (Math.random() - 0.5) * 12 });
      }
    }
    function ring(x, z, hex, size) {
      var r = MB.CreateTorus('ring', { diameter: 1, thickness: 0.08, tessellation: 24 }, scene); r.position.set(x, 0.2, z); r.material = mat(hex, 0, 1, 'flat');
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
      bar.style.width = Math.max(0, Math.min(1, g / CFG.maxAhead)) * 100 + '%'; bar.className = g < 2 ? 'low' : '';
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
      q('[data-core]').style.transform = 'scale(' + (1 + pulse * 0.4) + ')';
    }

    function react(ev) {
      var me = ev.who === st.players[0];
      if (ev.type === 'beat') { pulse = 1; sfx.beat(st.beats, C.bpm(st), Math.max(0, C.speedK(st))); return; }
      if (ev.type === 'hit' || ev.type === 'break') {
        var x = wx(ev.x), z = wz(ev.z), rock = ev.kind === C.ROCK, d = deco[C.key(ev.x, ev.z)];
        var cu = cursors[st.players.indexOf(ev.who)]; if (cu) cu.kick = 1;
        if (ev.type === 'hit') {
          burst(x, 0.6, z, rock ? PAL.rock : (Math.random() < 0.5 ? PAL.leafA : PAL.leafB), ev.beat ? 9 : 6, ev.beat ? 1.1 : 0.8);
          if (d) { d.metadata = d.metadata || {}; d.metadata.base = (d.metadata.base || d.scaling.x) * 0.88; d.metadata.squash = 1; squashing.push(d); }
          shake = Math.max(shake, me ? (rock ? 0.14 : 0.1) : 0.04);
          if (me || Math.random() < 0.5) sfx.hit(ev.kind, ev.beat && me);
          if (me) pop(x, 1.7, z, ev.beat ? '딱!' : '탁', ev.beat ? 'beat' : '');
          if (ev.beat && me) ring(x, z, PAL.gold, 2.4);
        } else {
          burst(x, 0.6, z, rock ? PAL.rock : PAL.leafA, 14, 1.3); burst(x, 0.8, z, PAL.flowers[Math.floor(Math.random() * 4)], 8, 1.1);
          ring(x, z, '#ffffff', 3);
          if (d) { d.dispose(); delete deco[C.key(ev.x, ev.z)]; }
          shake = Math.max(shake, me ? 0.22 : 0.07); sfx.brk(ev.kind);
          pop(x, 1.9, z, rock ? '쾅!' : '뚝!', 'gold');
          dropRow(ev.z); if (ev.z >= built.lo && ev.z <= built.hi) buildRow(ev.z);
        }
      } else if (ev.type === 'place') {
        buildTrack(st.track.length - 1, true);
        var pc = cursors[st.players.indexOf(ev.who)]; if (pc) pc.kick = 1;
        if (me) { sfx.place(ev.beat, st.combo); shake = Math.max(shake, 0.04); if (ev.beat) { pop(wx(ev.x), 1.5, wz(ev.z), '딱!', 'beat'); ring(wx(ev.x), wz(ev.z), PAL.gold, 2); } }
        else if (Math.random() < 0.6) sfx.place(false, 0);
      } else if (ev.type === 'far') { if (me) { sfx.nope(); tip('레일 끝 바로 앞이나 비스듬히 옆 칸에서 놓아요'); } }
      else if (ev.type === 'ahead') { if (me) { sfx.nope(); tip('너무 앞섰어요 — 코스터가 따라올 때까지 앞길 바위를 부숴요'); } }
      else if (ev.type === 'water') { if (me) { sfx.nope(); tip('물에는 못 놓아요 — 틈으로 건너요'); } }
      else if (ev.type === 'station') {
        var sta = C.stationAt(st, ev.x, ev.z);
        if (sta && sta.lamp) { sta.lamp.material = mat(PAL.ok, 0, 1, 'flat'); if (sta.balloon) sta.balloon.material = mat(PAL.ok, 0.3, 1, 'soft'); }
        PAL.flags.forEach(function (h) { burst(wx(ev.x), 2.2, wz(ev.z), h, 7, 1.6); });
        ring(wx(ev.x), wz(ev.z), PAL.ok, 5); sfx.station(); shake = Math.max(shake, 0.1); flash = Math.max(flash, 0.3);
        big(ev.n <= SIGNALS ? '신호등 ' + ev.n + '/' + SIGNALS : '역 ' + ev.n + ' 통과!', 1100, 'good');
      } else if (ev.type === 'go') { sfx.go(); big('출발!', 800, 'good'); }
      else if (ev.type === 'derail') { sfx.derail(); shake = 0.6; end(); }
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
      // 박자에 맞춰 깃발 줄 · 앞줄 띠가 통통
      arches.forEach(function (a, i) { a.position.y = 3.2 + pulse * 0.12; a.rotation.x = Math.sin(now / 300 + i) * 0.08; });
      front.material.alpha = 0.15 + pulse * 0.18;
      waterM.diffuseTexture.vOffset = (now / 1000 * 0.5) % 1;
      clouds.forEach(function (c, i) { c.position.x += dt * (0.6 + i * 0.05); if (c.position.x > 140) c.position.x = -140; });
      if (pipe) { pipe.chromaticAberration.aberrationAmount = k * 8; pipe.imageProcessing.exposure = 0.95 + flash * 0.25; }
      // 코스터
      var cp = C.posAt(st, st.s), ah = C.posAt(st, st.s + 0.15), bh = C.posAt(st, st.s - 0.15);
      car.position.set(wx(cp.x), 0.02 + (st.phase === 'run' ? Math.abs(Math.sin(now / 90)) * 0.03 * (1 + k) : 0), wz(cp.z));
      var want = Math.atan2(wx(ah.x) - wx(bh.x), wz(ah.z) - wz(bh.z));
      var turn = Math.atan2(Math.sin(want - car.rotation.y), Math.cos(want - car.rotation.y));
      car.rotation.y += turn * Math.min(1, dt * 12);
      if (st.phase === 'over') { carTilt = Math.min(1.3, carTilt + dt * 3); car.rotation.z = carTilt; car.position.y = carTilt * 0.35; }
      else car.rotation.z += (-turn * 0.6 - car.rotation.z) * Math.min(1, dt * 8);
      // 카메라: 코스터 바로 뒤 위에서 앞을 본다. 빠를수록 시야가 넓어진다
      focus += (cp.z - focus) * Math.min(1, dt * 5);
      camX += (wx(cp.x) * 0.5 - camX) * Math.min(1, dt * 4);
      updateRows(focus);
      far.position.z = wz(focus); far.position.x = camX * 0.3; wheel.rotation.z += dt * 0.1;
      sun.position.set(20 + camX, 40, wz(focus) - 20);
      shake *= Math.pow(0.012, dt);
      var sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      cam.fov += ((0.88 + k * 0.28) - cam.fov) * Math.min(1, dt * 3);
      cam.position.set(camX + sx, 7.2 - k * 0.8 + sy, wz(focus) - 6.6 + k * 0.6);
      cam.setTarget(new V3(camX * 0.6 + sx * 0.5, 0, wz(focus) + 7.4));
      // 맨 앞줄 · 놓을 수 있는 칸
      var R = C.frontRow(st), e = C.trackEnd(st), low = C.gap(st) < 2 && st.phase === 'run', mi = 0;
      front.position.set(0, 0.03, wz(R));
      for (var dx = -1; dx <= 1; dx++) {
        var x = e[0] + dx; if (!C.canPlace(st, x, R)) continue;
        var mk = marks[mi++]; mk.isVisible = true; mk.position.set(wx(x), 0.04, wz(R));
        mk.material.emissiveColor = C3.FromHexString(low ? PAL.bad : PAL.gold);
        mk.material.alpha = 0.35 + 0.25 * pulse + (low ? 0.2 * (0.5 + 0.5 * Math.sin(now / 60)) : 0);
      }
      for (; mi < marks.length; mi++) marks[mi].isVisible = false;
      st.stations.forEach(function (s, i) { if (s.bnode && !s.bnode.isDisposed()) s.bnode.position.y = 3.4 + Math.sin(now / 500 + i) * 0.15; });
      // 커서
      st.players.forEach(function (p, i) {
        var cu = cursors[i], tx = wx(p.x) + (i ? 0.04 : -0.04), tz = wz(p.z);
        cu.node.position.x += (tx - cu.node.position.x) * Math.min(1, dt * 26);
        cu.node.position.z += (tz - cu.node.position.z) * Math.min(1, dt * 18);
        cu.kick = Math.max(0, cu.kick - dt * 6);
        var sc = 1 + pulse * 0.08 + cu.kick * 0.2; cu.frame.scaling.set(sc, 1, sc);
        cu.tip.position.y = 2.1 + Math.abs(Math.sin(now / 260 + i)) * 0.18 - cu.kick * 0.6;
        cu.ghost.setEnabled(C.canPlace(st, p.x, p.z));
        var s = project(new V3(cu.node.position.x, 2.9, cu.node.position.z));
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
        if (t >= 1) { burst(n.position.x, 0.2, n.position.z, PAL.dirt, 4, 0.5); return false; }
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
    // 속도선: 화면 가장자리로 흩어지는 하얀 바람 줄
    function drawLines(k) {
      var w = lines.clientWidth, h = lines.clientHeight;
      if (lines.width !== w || lines.height !== h) { lines.width = w; lines.height = h; }
      lctx.clearRect(0, 0, w, h);
      if (st.phase !== 'run' || k < 0.12) return;
      var n = Math.floor(4 + k * 22), cx = w / 2, cy = h * 0.38;
      lctx.lineWidth = 2 + k * 1.5; lctx.lineCap = 'round'; lctx.strokeStyle = 'rgba(255,255,255,' + (0.1 + k * 0.3) + ')';
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, r0 = (0.5 + Math.random() * 0.3) * Math.max(w, h) * 0.5, len = 18 + k * 80 * Math.random();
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
      '<li><kbd>Space</kbd> 빈 칸이면 <b class="rail">철컥, 레일</b> · 바위 · 나무면 <b>탁!</b> (바위 3번 · 나무 2번)</li>' +
      '<li>비스듬히 옆 칸에 놓으면 길이 그쪽으로 꺾여요. 물은 틈으로만 건너요</li>' +
      '<li>음악 박자에 맞춰 치면 <b class="gold">딱!</b> 두 배로 세게. 박자는 점점 빨라져요</li>' +
      '<li>' + esc(o.partner.name) + '는 앞길의 바위 · 나무를 미리 부숴 줘요. 레일은 내가 놓아요!</li></ul>' +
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
