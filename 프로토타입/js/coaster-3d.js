/* coaster-3d.js — 롤러코스터 레일 나르기 3D 화면. 아기자기한 파스텔 낮 섬(영균 11/30 "아기자기하게") · 옆에서 보는 시점, 코스터는 왼쪽 → 오른쪽.
   규칙은 coaster-run.js. 여기는 그리기 · 옆에서 따라가는 카메라 · 부드러운 빛 · 그림자 · 속도감 · 찰진 타격감(멈칫 · 흔들림 · 먼지) · 음악 · HUD 만.
   세계 좌표: 칸 z → 세계 z(화면 오른쪽), 높이 h → 세계 y. 카메라는 +x 쪽에서 -x 를 본다(뒤 = -x: 승강장 · 공원 건물 · 언덕 · 관람차).
   DL.Coaster3D.mount(box, opts) → { destroy, state }
     opts = { me: { name, color }, partner: { name, color }, seed?, autostart?, onEnd?(score), onQuit?, quitLabel? }
   생김새는 도로랜드 것: 나무 기둥 위 빨간 레일 · 동글한 코스터 3량 · 동글동글한 일꾼 둘 · 매표소 · 깃발 줄 · 풍선 · 새 · 먼 관람차. 다른 게임의 생김새는 베끼지 않는다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var PAL = {
    skyTop: '#6cc0ff', skyMid: '#9fdcff', horizon: '#fff3dc', fog: '#e8f6ff',
    grassA: '#7fd35f', grassB: '#71c653', dirt: '#d9a771', meadow: '#8fd46c', path: '#f3d9a8',
    rail: '#ff5d6c', tie: '#c98a56', stilt: '#d9a46c', brace: '#c08850', trunk: '#a86b42', leafA: '#5fcf6b', leafB: '#86e27a', fruit: '#ff8f7a',
    cars: ['#ff8f6b', '#8ec5ff', '#ffd166'], carTrim: '#fff3e0', wheel: '#6a5a86', head: '#fff6c2', skin: '#ffe0c2', eye: '#4a3f5c',
    fence: '#fff6e8', gold: '#ffc94d', ok: '#5ad17a', bad: '#ff6b6b',
    flowers: ['#ff8fb1', '#ffffff', '#ffd25a', '#b8a4ff'], flags: ['#ff8a8a', '#ffd166', '#7fd6a7', '#8ec5ff', '#c9a7ff'],
    houses: ['#ffd6e0', '#d6ecff', '#fff0c2', '#e2d9ff', '#d9f5e4'], roofs: ['#ff8f8f', '#7fb8ff', '#ffb35c', '#a58cff', '#5fcf8b'],
    riders: ['#ffb3c7', '#9fd8ff', '#ffe08a', '#c4b5ff', '#a8e6c4', '#ffc49e']
  };
  var S = 1.7, HS = 1.3, Y0 = 1.15, SIGNALS = 8, BEST_KEY = 'dl.coaster.best';
  function Zw(z) { return z * S; }
  function Yw(h) { return Y0 + h * HS; }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function jong(name) { var ch = String(name).charCodeAt(String(name).length - 1); return ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 !== 0; }
  function wa(name) { return name + (jong(name) ? '과' : '와'); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function readBest() { try { return +(localStorage.getItem(BEST_KEY) || 0) || 0; } catch (e) { return 0; } }
  function saveBest(m) { try { localStorage.setItem(BEST_KEY, String(m)); } catch (e) { /* 저장이 막혀도 판은 돈다 */ } }

  /* ───────── 소리: CC0 배경음(빨라지면 같이 빨라짐) · 효과음(sound.js)을 먼저, 파일이 없으면(file:// 등) 예전 합성음 ─────────
   * 이름(place · pick · station …)은 그대로라 부르는 곳은 안 바뀐다. 손님 '꺄'는 합성음 그대로. */
  function makeSound() {
    var SND = DL.Sound, ac = null, master = null, own = false;
    try {
      ac = SND && SND.ctx();
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); own = true; }
      master = ac.createGain(); master.gain.value = 0.8; master.connect(own ? ac.destination : SND.sfxBus());
    } catch (e) { ac = null; }
    function S(name, o) { return !!(SND && SND.play(name, o)); }   // 진짜 소리를 냈으면 true → 합성음은 건너뛴다
    if (SND) { SND.musicRate(1); SND.music('coaster'); }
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
    function safe(fn) { return function () { if (!ac) return; try { if (ac.state === 'suspended' && !document.hidden) ac.resume(); fn.apply(null, arguments); } catch (e) { /* 소리가 막혀도 판은 돈다 */ } }; }
    var BASS = [130.8, 130.8, 110, 110, 87.3, 87.3, 98, 98];          // C · Am · F · G 두 박씩
    var MEL = [523.3, 659.3, 784, 659.3, 440, 523.3, 659.3, 523.3, 349.2, 440, 523.3, 440, 392, 493.9, 587.3, 493.9];
    return {
      beat: safe(function (n, bpm, k) {
        if (SND && SND.musicOn('coaster')) { SND.musicRate(1 + 0.18 * k); return; }   // 진짜 배경음이 돌면 합성 박자 대신 음악을 조금씩 빠르게
        var half = 30 / bpm;
        tone(110, 0.12, 'sine', 0.3, 0, 50);                                    // 부드러운 킥
        noise(0.03, 8000, 0.02 + k * 0.03, half, 'highpass');                    // 엇박 찰랑
        tone(BASS[n % 8], half * 1.6, 'triangle', 0.12);                         // 베이스
        marimba(MEL[(n * 2) % 16], 0.07);                                        // 마림바
        if (k > 0.3) marimba(MEL[(n * 2 + 1) % 16], 0.05, half);                 // 빨라지면 반 박마다
      }),
      place: safe(function (n, d) { if (S('wood', { rate: (d > 0 ? 1.12 : d < 0 ? 0.9 : 1) * Math.pow(1.03, n % 5) })) return; var f = (d > 0 ? 523 : d < 0 ? 330 : 392) * Math.pow(1.0595, n % 5); tone(95, 0.12, 'sine', 0.7, 0, 42); noise(0.06, 1400, 0.5); tone(f, 0.06, 'square', 0.07, 0.01); }),
      pick: safe(function (n) { if (S('woodLight', { rate: 1.1 + n * 0.06 })) return; tone(420 + n * 90, 0.09, 'sine', 0.3, 0, 900 + n * 120); noise(0.03, 4000, 0.18, 0, 'highpass'); }),
      hand: safe(function (n) { if (S('pluck', { rate: 1 + n * 0.06 })) return; marimba(659 + n * 60, 0.12); tone(1318, 0.04, 'sine', 0.05, 0.03); }),
      nope: safe(function () { if (S('nope')) return; tone(260, 0.12, 'triangle', 0.14, 0, 170); tone(200, 0.1, 'triangle', 0.1, 0.08, 150); }),
      station: safe(function () { if (S('jStation')) return; [523, 659, 784, 1046].forEach(function (f, i) { marimba(f, 0.14, i * 0.08); }); }),
      whee: safe(function () { noise(0.5, 900, 0.12, 0, 'bandpass'); }),
      warn: safe(function () { if (S('warn', { vol: 0.7 })) return; tone(440, 0.07, 'triangle', 0.1); }),
      derail: safe(function () { if (S('plank')) { S('clang'); S('slam', { rate: 0.8 }); return; } noise(0.7, 600, 0.6); tone(300, 0.8, 'triangle', 0.25, 0, 70); tone(60, 0.4, 'sine', 0.7, 0, 30); }),
      go: safe(function () { if (S('jGo')) return; marimba(523, 0.15); marimba(784, 0.15, 0.14); marimba(1046, 0.15, 0.28); }),
      close: function () {
        if (SND && SND.current() === 'coaster') { SND.music(null); SND.musicRate(1); }
        try { if (master) master.disconnect(); if (own && ac && ac.close) ac.close(); } catch (e) { /* */ }
      }
    };
  }

  function mount(box, opts) {
    var C = DL.CoasterRun, B = window.BABYLON, CFG = C.CFG, V3 = B.Vector3, MB = B.MeshBuilder, C3 = B.Color3;
    var o = Object.assign({ me: { name: '나', color: '#ff9f43' }, partner: { name: '민서', color: '#ff7eb6' } }, opts || {});
    var best = readBest();
    box.classList.add('c3');
    box.innerHTML =
      '<canvas class="c3-canvas" aria-label="롤러코스터 레일 나르기"></canvas><canvas class="c3-lines" aria-hidden="true"></canvas>' +
      '<div class="c3-hud">' +
      '<div class="c3-tl"><div class="c3-dist"><b data-dist>0</b><span>m</span></div><div class="c3-best">최고 기록 <b data-best>' + fmt(best) + '</b> m</div></div>' +
      '<div class="c3-tc"><div class="c3-signals" data-signals></div><div class="c3-gap"><div class="c3-bar"><i data-gap></i></div><span>레일 여유</span></div></div>' +
      '<div class="c3-tr"><div class="c3-speed"><b data-speed>0</b><span>km/h</span></div></div>' +
      '<div class="c3-carry" data-carry><span>들고 있는 레일</span><span class="c3-stack" data-stack></span><b data-carryn>0/3</b></div>' +
      '<div class="c3-keys"><span><kbd>←</kbd><kbd>→</kbd> 걷기</span><span>뒤 끝에서 <kbd>Space</kbd> 뜯기</span><span>앞 끝에서 <kbd>↑</kbd> 오르막 · <kbd>Space</kbd> 평지 · <kbd>↓</kbd> 내리막</span></div>' +
      (o.onQuit ? '<button type="button" class="c3-quit" data-quit>' + esc(o.quitLabel || '일어나기') + '</button>' : '') +
      '<div class="c3-pad"><div class="c3-pad-walk"><button type="button" data-pad="l" aria-label="왼쪽으로 걷기">←</button><button type="button" data-pad="r" aria-label="오른쪽으로 걷기">→</button></div>' +
      '<div class="c3-pad-act"><button type="button" data-pad="u" aria-label="오르막">↑</button><button type="button" class="act" data-pad="sp" aria-label="뜯기 · 평지">●</button><button type="button" data-pad="d" aria-label="내리막">↓</button></div></div>' +
      '<div class="c3-labels" data-labels></div><div class="c3-big" data-big></div><div class="c3-vignette" data-vig></div><div class="c3-flash" data-flash></div><div class="c3-tip" data-tip></div>' +
      '<div class="c3-over" data-over></div></div>';
    var q = function (s) { return box.querySelector(s); };
    var canvas = q('.c3-canvas'), lines = q('.c3-lines'), lctx = lines.getContext('2d');
    var alive = true, offs = [];
    function on(t, ev, fn, cap) { t.addEventListener(ev, fn, cap); offs.push(function () { t.removeEventListener(ev, fn, cap); }); }
    if (o.onQuit) q('[data-quit]').onclick = function () { o.onQuit(); };

    /* ───────── 장면 · 햇빛 · 그림자 · 화면 효과 ───────── */
    var engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    var scene = new B.Scene(engine);
    var fogC = C3.FromHexString(PAL.fog);
    scene.clearColor = new B.Color4(fogC.r, fogC.g, fogC.b, 1);
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = fogC; scene.fogStart = 60; scene.fogEnd = 160;
    var cam = new B.FreeCamera('cam', new V3(30, 6, 0), scene); cam.minZ = 0.5; cam.maxZ = 600; cam.fov = 0.55;
    var hemi = new B.HemisphericLight('h', new V3(0.3, 1, -0.2), scene); hemi.intensity = 0.62; hemi.diffuse = C3.FromHexString('#fff8ee'); hemi.groundColor = C3.FromHexString('#8fc57a').scale(0.6);
    var sun = new B.DirectionalLight('sun', new V3(-0.5, -1, 0.35), scene); sun.intensity = 0.78; sun.diffuse = C3.FromHexString('#fff1d8'); sun.position = new V3(20, 40, -20);
    var shadows = new B.ShadowGenerator(2048, sun); shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM; shadows.bias = 0.004; shadows.darkness = 0.4;
    var pipe = null;
    try {
      pipe = new B.DefaultRenderingPipeline('fx', true, scene, [cam]);
      pipe.samples = 4; pipe.fxaaEnabled = true;
      pipe.bloomEnabled = true; pipe.bloomThreshold = 0.92; pipe.bloomWeight = 0.15; pipe.bloomKernel = 48; pipe.bloomScale = 0.5;
      pipe.imageProcessingEnabled = true; pipe.imageProcessing.contrast = 1.12; pipe.imageProcessing.exposure = 0.95;
      pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = 1.1; pipe.imageProcessing.vignetteColor = new B.Color4(0.35, 0.25, 0.3, 0);
      pipe.chromaticAberrationEnabled = true; pipe.chromaticAberration.aberrationAmount = 0;
    } catch (e) { pipe = null; /* 효과가 안 되는 컴퓨터면 그냥 그린다 */ }
    // 번쩍(밝기)이 모든 재질을 다시 준비시키지 않게 · 느린 노트북이면 품질을 차례로 내리고 빨라지면 되돌린다(js/gfx.js — 섬 · 토벌과 같은 규칙)
    if (DL.Gfx && DL.Gfx.soloImageProcessing) DL.Gfx.soloImageProcessing(pipe, scene);
    var aq = DL.Gfx && DL.Gfx.autoQuality ? DL.Gfx.autoQuality({ key: 'coaster', steps: DL.Gfx.qualitySteps({ engine: engine, pipe: pipe, sg: shadows }), enabled: function () { return alive; } }) : null;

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
    var sky = MB.CreateCylinder('skyc', { height: 300, diameter: 560, tessellation: 32, cap: B.Mesh.NO_CAP }, scene); sky.material = skyM; sky.position.y = 90; sky.infiniteDistance = true;

    // 먼 풍경(카메라를 따라 지평선에 머문다): 둥근 언덕 · 뭉게구름 · 도로랜드 관람차
    var far = new B.TransformNode('far', scene), wheel, clouds = [];
    (function () {
      [['#8fd47a', -60, 150, 70], ['#7cc96c', 50, 165, 80], ['#a3dd8a', -20, 185, 90], ['#93d27e', 95, 140, 60], ['#86cf73', -110, 130, 60]].forEach(function (h) {
        var hill = MB.CreateSphere('hill', { diameter: h[3], segments: 16 }, scene); hill.parent = far; hill.scaling.set(0.8, 0.3, 0.8); hill.position.set(-h[2] - 20, -3, h[1] * 1.6); hill.material = mat(h[0], 0.3);
      });
      wheel = new B.TransformNode('wheel', scene); wheel.parent = far; wheel.position.set(-150, 15, 55); wheel.rotation.y = Math.PI / 2;
      var rim = MB.CreateTorus('rim', { diameter: 22, thickness: 0.8, tessellation: 48 }, scene); rim.parent = wheel; rim.rotation.x = Math.PI / 2; rim.material = mat('#ffb3c7', 0.35);
      var hub = MB.CreateSphere('hub', { diameter: 2, segments: 12 }, scene); hub.parent = wheel; hub.material = mat(PAL.carTrim, 0.3);
      for (var s = 0; s < 10; s++) {
        var ang = s * Math.PI / 5;
        var sp = MB.CreateBox('sp', { width: 0.25, height: 11, depth: 0.25 }, scene); sp.parent = wheel; sp.rotation.z = -ang; sp.position.set(Math.sin(ang) * 5.5, Math.cos(ang) * 5.5, 0); sp.material = mat('#ffffff', 0.3);
        var cab = MB.CreateSphere('cab', { diameter: 2, segments: 10 }, scene); cab.parent = wheel; cab.position.set(Math.sin(ang) * 11, Math.cos(ang) * 11, 0); cab.material = mat(PAL.flags[s % 5], 0.3);
      }
      [-1, 1].forEach(function (sd) { var l = MB.CreateCylinder('leg', { height: 19, diameter: 0.7 }, scene); l.parent = far; l.position.set(-150, 6, 55 + sd * 4); l.rotation.x = -sd * 0.24; l.material = mat('#ffffff', 0.3); });
      for (var c = 0; c < 10; c++) {
        var cl = new B.TransformNode('cloud', scene); cl.parent = far; cl.position.set(-110 - Math.random() * 60, 30 + Math.random() * 22, -170 + c * 36 + Math.random() * 14); cl.rotation.y = Math.PI / 2;
        for (var p = 0; p < 4; p++) { var puff = MB.CreateSphere('puff', { diameter: 7 + Math.random() * 6, segments: 10 }, scene); puff.parent = cl; puff.position.set(p * 4 - 6, Math.random() * 2, Math.random() * 2); puff.scaling.y = 0.7; puff.material = mat('#ffffff', 0.85); }
        clouds.push(cl);
      }
      far.getChildMeshes().forEach(function (m) { m.material.fogEnabled = false; });
    })();

    // 땅: 카메라를 따라가는 넓은 잔디 + 앞쪽 산책길
    var ground = MB.CreateBox('ground', { width: 70, height: 1, depth: 400 }, scene); ground.position.set(-20, -0.5, 0); ground.material = mat(PAL.grassA, 0.1); ground.receiveShadows = true;
    var walk = MB.CreateBox('walk', { width: 1.6, height: 0.04, depth: 400 }, scene); walk.position.set(3.2, 0.01, 0); walk.material = mat(PAL.path, 0.2); walk.receiveShadows = true;
    var track0 = MB.CreateBox('bed', { width: 2.2, height: 0.04, depth: 400 }, scene); track0.position.set(0, 0.012, 0); track0.material = mat(PAL.grassB, 0.1); track0.receiveShadows = true;

    /* ───────── 모양 원본 (instance 로 찍는다) ───────── */
    var protos = {};
    function proto(name, mesh, m, cast) { mesh.material = m; mesh.position.y = -80; mesh.isPickable = false; mesh.receiveShadows = true; if (cast) caster(mesh); protos[name] = mesh; return mesh; }
    function inst(name, x, y, z, parent) { var m = protos[name].createInstance(name); m.position.set(x || 0, y || 0, z || 0); m.isPickable = false; if (parent) m.parent = parent; return m; }
    var railC = MB.CreateCylinder('rl', { height: 1, diameter: 0.15, tessellation: 10 }, scene); railC.rotation.x = Math.PI / 2; railC.bakeCurrentTransformIntoVertices();   // 원본을 숨기기 전에 눕혀 굳힌다
    proto('rail', railC, mat(PAL.rail, 0.25, 1, 'soft'), true);
    proto('tie', MB.CreateBox('tie', { width: 1.25, height: 0.1, depth: 0.24 }, scene), mat(PAL.tie, 0.12), true);
    proto('ledger', MB.CreateBox('ldg', { width: 0.12, height: 0.2, depth: 1 }, scene), mat(PAL.brace, 0.12), true);
    proto('stilt', MB.CreateBox('stl', { width: 0.17, height: 1, depth: 0.17 }, scene), mat(PAL.stilt, 0.14), true);
    proto('brace', MB.CreateBox('brc', { width: 1.15, height: 0.09, depth: 0.09 }, scene), mat(PAL.brace, 0.12), true);
    proto('foot', MB.CreateCylinder('ft', { height: 0.12, diameter: 0.36, tessellation: 10 }, scene), mat('#e6ded2', 0.2));
    proto('trunk', MB.CreateCylinder('tk', { height: 1, diameterTop: 0.26, diameterBottom: 0.36, tessellation: 10 }, scene), mat(PAL.trunk), true);
    proto('crownA', MB.CreateSphere('ca', { diameter: 1, segments: 12 }, scene), mat(PAL.leafA, 0.12, 1, 'soft'), true);
    proto('crownB', MB.CreateSphere('cb', { diameter: 1, segments: 12 }, scene), mat(PAL.leafB, 0.12, 1, 'soft'), true);
    proto('fruit', MB.CreateSphere('fr', { diameter: 0.16, segments: 6 }, scene), mat(PAL.fruit, 0.3));
    proto('bush', MB.CreateSphere('bu', { diameter: 1, segments: 10 }, scene), mat(PAL.meadow, 0.12, 1, 'soft'), true);
    proto('dot', MB.CreateSphere('dt', { diameter: 0.13, segments: 6 }, scene), mat('#ffffff', 0, 0.45, 'flat'));
    PAL.flowers.forEach(function (c, i) { proto('flower' + i, MB.CreateSphere('fl', { diameter: 0.2, segments: 6 }, scene), mat(c, 0.35)); });
    PAL.houses.forEach(function (c, i) {
      proto('house' + i, MB.CreateBox('hs', { width: 2.4, height: 2, depth: 2.6 }, scene), mat(c, 0.2), true);
      var roof = MB.CreateCylinder('rf', { height: 2.8, diameter: 2.6, tessellation: 3 }, scene); roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.bakeCurrentTransformIntoVertices();
      proto('roof' + i, roof, mat(PAL.roofs[i], 0.2), true);
    });
    proto('tent', MB.CreateCylinder('tn', { height: 1.6, diameter: 3, tessellation: 16 }, scene), mat('#fff3e0', 0.25), true);
    PAL.roofs.forEach(function (c, i) { proto('cone' + i, MB.CreateCylinder('cn', { height: 1.6, diameterTop: 0, diameterBottom: 3.4, tessellation: 16 }, scene), mat(c, 0.2), true); });
    proto('lamp', MB.CreateCylinder('lp', { height: 2.2, diameter: 0.1, tessellation: 8 }, scene), mat('#6a5a86', 0.15));
    proto('bulb', MB.CreateSphere('lb', { diameter: 0.3, segments: 8 }, scene), mat('#fff6c2', 0, 1, 'flat'));
    proto('pole', MB.CreateCylinder('pl', { height: 1, diameter: 0.13, tessellation: 8 }, scene), mat('#ffffff', 0.25), true);
    PAL.flags.forEach(function (c, i) {
      var f = MB.CreateDisc('fg', { radius: 0.3, tessellation: 3, sideOrientation: B.Mesh.DOUBLESIDE }, scene); f.rotation.z = -Math.PI / 2; f.rotation.y = Math.PI / 2; f.bakeCurrentTransformIntoVertices();
      proto('flag' + i, f, mat(c, 0.3));
      proto('balloon' + i, MB.CreateSphere('bl', { diameter: 0.7, segments: 12 }, scene), mat(c, 0.25, 1, 'soft'), true);
    });
    proto('string', MB.CreateCylinder('st', { height: 1, diameter: 0.025, tessellation: 4 }, scene), mat('#ffffff', 0.5));

    /* ───────── 판 ───────── */
    var st = C.create(o.seed != null ? o.seed : Math.floor(Math.random() * 1e9), [
      { name: o.me.name, color: o.me.color }, { name: o.partner.name, color: o.partner.color, bot: true }
    ]);
    var sfx = makeSound(), ended = false;
    function hash(a, b) { var h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); }

    /* ───────── 칸(땅 장식 · 장애물 · 역 · 높이 점) — 보이는 칸만 ───────── */
    var colsBuilt = {}, dotsByZ = {}, stationsById = {};
    function tree(px, py, pz, s, h, parent) {
      var n = new B.TransformNode('tr', scene); n.position.set(px, py, pz); if (parent) n.parent = parent;
      var tk = inst('trunk', 0, 0.5, 0, n); void tk;
      var a = inst('crownA', 0, 1.3, 0, n); a.scaling.set(1.5, 1.3, 1.5);
      var b = inst('crownB', 0.2, 1.95, -0.1, n); b.scaling.set(1.05, 0.95, 1.05);
      if (h > 0.5) { inst('fruit', 0.55, 1.2, 0.45, n); inst('fruit', -0.4, 1.55, 0.5, n); }
      n.scaling.setAll(s); n.rotation.y = h * 6;
      return n;
    }
    function buildObstacle(ob) {
      var n = new B.TransformNode('ob', scene), zc = (Zw(ob.z0) + Zw(ob.z1)) / 2, w = (ob.z1 - ob.z0 + 1) * S, h = hash(ob.id, 3);
      n.position.set(0, 0, zc);
      if (ob.kind === 'tree') {                                              // h0~1: 동글한 나무(땅부터 h1 위까지)
        var t = tree(0, 0, 0, 1.15 + h * 0.1, h, n); void t;
      } else if (ob.kind === 'booth') {                                      // h0: 매표소 (줄무늬 차양 · 창 · 간판)
        var body = MB.CreateBox('bt', { width: 1.4, height: Yw(0) + 0.35, depth: w - 0.5 }, scene); body.parent = n; body.position.y = (Yw(0) + 0.35) / 2; body.material = mat(PAL.houses[Math.floor(h * 5)], 0.2); caster(body); body.receiveShadows = true;
        var win = MB.CreateBox('bw', { width: 0.05, height: 0.6, depth: w - 1.3 }, scene); win.parent = n; win.position.set(0.72, Yw(0) - 0.25, 0); win.material = mat('#8ec5ff', 0.4);
        for (var i = 0; i < 6; i++) { var aw = MB.CreateBox('aw', { width: 1.8, height: 0.16, depth: (w - 0.2) / 6 }, scene); aw.parent = n; aw.position.set(0.2, Yw(0) + 0.45, -(w - 0.2) / 2 + (i + 0.5) * (w - 0.2) / 6); aw.rotation.z = -0.25; aw.material = mat(i % 2 ? '#ffffff' : '#ff8f8f', 0.25); caster(aw); }
        var sign = MB.CreateBox('bs', { width: 0.08, height: 0.36, depth: 1.1 }, scene); sign.parent = n; sign.position.set(0.95, Yw(0) + 0.72, 0); sign.material = mat(PAL.gold, 0.35);
      } else if (ob.kind === 'flags') {                                      // h2: 깃발 줄 (뒤쪽 기둥 둘 사이)
        [-1, 1].forEach(function (sd) { var p = inst('pole', -0.9, (Yw(2) + 0.5) / 2, sd * w / 2, n); p.scaling.y = Yw(2) + 0.5; });
        var sg = inst('string', -0.45, Yw(2) + 0.35, 0, n); sg.rotation.x = Math.PI / 2; sg.scaling.y = w;
        var nf = Math.round(w / 0.55);
        for (var f = 0; f < nf; f++) { var zz = -w / 2 + (f + 0.5) * w / nf, sag = -0.25 * (1 - Math.pow(2 * zz / w, 2)); var fl = inst('flag' + (f % 5), 0, Yw(2) + 0.1 + sag, zz, n); fl.scaling.setAll(1.15); }
      } else if (ob.kind === 'ride') {                                       // h2: 다른 놀이기구의 팔 (전구 달린 줄무늬 들보 + 찻잔)
        var post = inst('pole', -1.1, (Yw(2) + 0.2) / 2, 0, n); post.scaling.set(2.2, Yw(2) + 0.2, 2.2);
        for (var s = 0; s < 5; s++) { var bm = MB.CreateBox('rb', { width: 0.55, height: 0.42, depth: w / 5 + 0.01 }, scene); bm.parent = n; bm.position.set(0, Yw(2) + 0.1, -w / 2 + (s + 0.5) * w / 5); bm.material = mat(s % 2 ? '#ffffff' : '#c9a7ff', 0.25); caster(bm); }
        for (var b2 = 0; b2 < 6; b2++) inst('bulb', 0.3, Yw(2) + 0.36, -w / 2 + (b2 + 0.5) * w / 6, n).scaling.setAll(0.6);
        var cup = MB.CreateCylinder('cup', { height: 0.5, diameterTop: 0.9, diameterBottom: 0.55, tessellation: 16 }, scene); cup.parent = n; cup.position.set(0, Yw(2) - 0.38, w / 2 - 0.5); cup.material = mat('#ff8fb1', 0.25, 1, 'soft'); caster(cup);
      } else if (ob.kind === 'balloons') {                                   // h3~4: 풍선 다발
        for (var k = 0; k < 6; k++) {
          var ang = k / 6 * Math.PI * 2, rr = k ? 0.45 : 0;
          var bl = inst('balloon' + ((k + Math.floor(h * 5)) % 5), Math.cos(ang) * rr * 0.6, Yw(3.6) + (k ? Math.sin(ang) * 0.55 : 0.15), Math.sin(ang) * rr + (k ? 0 : 0), n); bl.scaling.set(1, 1.18, 1);
          var sg2 = inst('string', 0, Yw(3) - 0.15, 0, n); sg2.scaling.y = 1.1; sg2.rotation.z = (k - 2.5) * 0.08;
        }
        n.metadata = { bob: h * 6 };
      } else {                                                               // 새 (h4 · h3): 동글한 새, 날개를 퍼덕인다
        var yy = Yw(ob.h0);
        var bd = MB.CreateSphere('bd', { diameter: 0.75, segments: 12 }, scene); bd.parent = n; bd.position.y = yy; bd.scaling.set(0.9, 0.85, 1.1); bd.material = mat(h < 0.5 ? '#ffffff' : '#9fd8ff', 0.25, 1, 'soft'); caster(bd);
        var bk = MB.CreateCylinder('bk', { height: 0.25, diameterTop: 0, diameterBottom: 0.16, tessellation: 6 }, scene); bk.parent = n; bk.rotation.x = -Math.PI / 2; bk.position.set(0, yy + 0.02, -0.5); bk.material = mat(PAL.gold, 0.3);
        var ey = MB.CreateSphere('be', { diameter: 0.09, segments: 6 }, scene); ey.parent = n; ey.position.set(0.3, yy + 0.12, -0.25); ey.material = mat(PAL.eye, 0.1);
        var wings = [];
        [-1, 1].forEach(function (sd) { var wg = MB.CreateSphere('bwg', { diameter: 0.6, segments: 8 }, scene); wg.parent = n; wg.scaling.set(0.15, 0.5, 0.8); wg.position.set(sd * 0.35, yy + 0.1, 0.05); wg.material = bd.material; wings.push({ m: wg, sd: sd }); });
        n.metadata = { bob: h * 6, wings: wings, y: yy };
      }
      return n;
    }
    function buildStation(sta) {
      var n = new B.TransformNode('st', scene), y = Yw(sta.h); n.position.set(0, 0, Zw(sta.z));
      var deck = MB.CreateBox('deck', { width: 1.2, height: 0.16, depth: S * 1.5 }, scene); deck.parent = n; deck.position.set(-1.25, y - 0.2, 0); deck.material = mat('#ffe7b8', 0.2); deck.receiveShadows = true; caster(deck);
      [-1, 1].forEach(function (sd) { var lg = inst('stilt', -1.25, (y - 0.28) / 2, sd * S * 0.6, n); lg.scaling.y = y - 0.28; });
      [-1, 1].forEach(function (sd) { var rp = inst('pole', -1.7, y + 0.8, sd * S * 0.62, n); rp.scaling.y = 2; });
      var roof = MB.CreateBox('sroof', { width: 1.6, height: 0.14, depth: S * 1.7 }, scene); roof.parent = n; roof.position.set(-1.35, y + 1.85, 0); roof.rotation.z = 0.18; roof.material = mat('#ff8f8f', 0.25); caster(roof);
      var lampPole = inst('pole', -0.8, y + 0.55, S * 0.55, n); lampPole.scaling.y = 1.5;
      var lampHead = MB.CreateCapsule('lh', { height: 0.6, radius: 0.17 }, scene); lampHead.parent = n; lampHead.position.set(-0.8, y + 1.45, S * 0.55); lampHead.material = mat('#6a5a86', 0.15); caster(lampHead);
      var lamp = MB.CreateSphere('lamp', { diameter: 0.24, segments: 10 }, scene); lamp.parent = n; lamp.position.set(-0.64, y + 1.5, S * 0.55);
      lamp.material = sta.reached ? mat(PAL.ok, 0, 1, 'flat') : mat(PAL.bad, 0, 1, 'flat');
      var glow = MB.CreateBox('sglow', { width: 1.0, height: HS * 0.9, depth: S * 0.9 }, scene); glow.parent = n; glow.position.set(0, y + 0.25, 0); glow.material = mat(sta.reached ? PAL.ok : PAL.gold, 0, 0.18, 'flat');
      var bal = new B.TransformNode('sbal', scene); bal.parent = n; bal.position.set(-1.25, y + 2.9, 0);
      var bb = MB.CreateSphere('sbb', { diameter: 0.8, segments: 12 }, scene); bb.parent = bal; bb.scaling.y = 1.15; bb.material = sta.reached ? mat(PAL.ok, 0.3, 1, 'soft') : mat(PAL.gold, 0.3, 1, 'soft'); caster(bb);
      var bs = inst('string', 0, -0.75, 0, bal); bs.scaling.y = 1.0;
      stationsById[sta.n] = { sta: sta, lamp: lamp, glow: glow, balloon: bb, bnode: bal, node: n };
      return n;
    }
    function buildCol(z) {
      var list = [], pz = Zw(z), h = hash(z, 1);
      ensureCol(z);
      // 뒤쪽(-x): 공원 건물 · 큰 나무 · 가로등 (판을 가리지 않는 먼 쪽)
      if (z % 5 === 0) {
        var i = Math.floor(hash(z, 7) * 5), bx = -8 - hash(z, 8) * 4;
        if (hash(z, 9) < 0.6) { var hs = inst('house' + i, bx, 1, pz, null); hs.rotation.y = 0; list.push(hs); list.push(inst('roof' + i, bx, 2.85, pz)); }
        else { list.push(inst('tent', bx, 0.8, pz)); list.push(inst('cone' + i, bx, 2.4, pz)); }
      }
      if (h < 0.35) list.push(tree(-6.5 - h * 6, 0, pz + h, 0.75 + h * 0.6, 0));            // 장식 나무는 멀리 · 작게(장애물 나무와 헷갈리지 않게)
      else if (h < 0.7) { var bu = inst('bush', -3.4, 0.2, pz + h, null); bu.scaling.set(1.1, 0.6, 1.3); list.push(bu); }
      if (z % 4 === 2) { list.push(inst('lamp', -2.4, 1.1, pz)); list.push(inst('bulb', -2.4, 2.25, pz)); }
      // 앞쪽(+x, 카메라 쪽): 낮은 꽃 · 덤불만
      [1.6, 2.3, 4.2, 5.0].forEach(function (xx, k) {
        var hh = hash(z + k * 13, 4);
        if (hh < 0.4) list.push(inst('flower' + Math.floor(hh * 40) % 4, xx + hh * 0.5, 0.08, pz + hh * S));
        else if (hh > 0.93 && xx > 4) { var b = inst('bush', xx, 0.15, pz + hh, null); b.scaling.set(0.9, 0.5, 1.1); list.push(b); }
      });
      // 높이 점: 앞 끝 앞쪽 칸에서만 보인다 — 놓을 수 있는 칸(장애물 칸은 비움)
      var dots = new B.TransformNode('dots', scene);
      for (var hh2 = 0; hh2 < C.LEVELS; hh2++) if (!C.blocked(st, z, hh2)) inst('dot', 0.7, Yw(hh2), pz, dots);
      dots.setEnabled(false); dotsByZ[z] = dots; list.push(dots);
      st.obstacles.forEach(function (ob) { if (ob.z0 === z) list.push(buildObstacle(ob)); });
      st.stations.forEach(function (sta) { if (sta.z === z) list.push(buildStation(sta)); });
      colsBuilt[z] = list;
    }
    function ensureCol(z) { C.ensure(st, z + 2); }
    function dropCol(z) { (colsBuilt[z] || []).forEach(function (m) { m.dispose(); }); delete colsBuilt[z]; delete dotsByZ[z]; }
    function updateCols(lo, hi) {
      lo = Math.max(-6, Math.floor(lo)); hi = Math.ceil(hi);
      for (var z in colsBuilt) if (+z < lo - 3 || +z > hi + 3) dropCol(+z);
      for (var z2 = lo; z2 <= hi; z2++) if (!colsBuilt[z2]) buildCol(z2);
    }

    /* ───────── 레일 조각: 칸 z 의 기둥 + (다음 칸까지의) 비스듬한 레일 ───────── */
    var pieces = {}, anims = [];
    function segInto(n, a, b, z) {                                             // 칸 a → b 레일 토막 (n 안에)
      var seg = new B.TransformNode('seg', scene); seg.parent = n;
      var dz = Zw(b[0]) - Zw(a[0]), dy = Yw(b[1]) - Yw(a[1]), len = Math.hypot(dz, dy);
      seg.position.set(0, Yw(a[1]), Zw(a[0])); seg.rotation.x = -Math.atan2(dy, dz);
      [-0.42, 0.42].forEach(function (x) { var r = inst('rail', x, 0, len / 2, seg); r.scaling.z = len + 0.05; var l = inst('ledger', x, -0.17, len / 2, seg); l.scaling.z = len; });
      [0.17, 0.5, 0.83].forEach(function (f) { inst('tie', 0, -0.1, f * len, seg); });
      void z;
      return seg;
    }
    function stiltsInto(n, nd) {
      var y = Yw(nd[1]) - 0.22, s = new B.TransformNode('stl', scene); s.parent = n; s.position.set(0, 0, Zw(nd[0]));
      [-0.5, 0.5].forEach(function (x) { var p = inst('stilt', x, y / 2, 0, s); p.scaling.y = y; inst('foot', x, 0.06, 0, s); });
      for (var yy = 0.75; yy < y - 0.3; yy += 1.1) inst('brace', 0, yy, 0, s);
      return s;
    }
    function sig(i) { var a = st.track[i], b = st.track[i + 1]; return a[1] + ',' + (b ? b[1] : 'x'); }
    var dropNext = {}, growNext = {};
    function syncTrack() {
      var seen = {};
      for (var i = 0; i < st.track.length; i++) {
        var nd = st.track[i], z = nd[0], s = sig(i), pc = pieces[z];
        seen[z] = 1;
        if (pc && pc.sig === s) continue;
        if (pc) pc.node.dispose();
        var n = new B.TransformNode('pc', scene), stl = stiltsInto(n, nd), seg = st.track[i + 1] ? segInto(n, nd, st.track[i + 1], z) : null;
        pieces[z] = { node: n, sig: s, seg: seg, stl: stl };
        if (seg && dropNext[z]) { seg.position.y += 1.6; anims.push({ kind: 'drop', m: seg, y0: seg.position.y - 1.6, t: 0 }); }
        if (growNext[z]) { stl.scaling.y = 0.01; anims.push({ kind: 'grow', m: stl, t: 0 }); }
        delete dropNext[z]; delete growNext[z];
      }
      for (var k in pieces) if (!seen[k]) { pieces[k].node.dispose(); delete pieces[k]; }
    }

    /* ───────── 작은 레일 조각(머리에 이는 것 · 날아가는 것) ───────── */
    function mini(parent) {
      var n = new B.TransformNode('mini', scene); if (parent) n.parent = parent;
      [-0.2, 0.2].forEach(function (x) { var r = inst('rail', x, 0.06, 0, n); r.scaling.set(0.7, 0.7, 0.85); });
      [-0.26, 0.26].forEach(function (z) { var t = inst('tie', 0, 0, z, n); t.scaling.set(0.5, 0.9, 0.8); });
      return n;
    }

    /* ───────── 코스터 3량 (동글동글한 차 + 크림 띠 + 바퀴 + 손님 둘씩) ───────── */
    var cars = [0, 1, 2].map(function (ci) {
      var car = new B.TransformNode('car', scene), arms = [];
      var body = MB.CreateCapsule('b', { height: 1.45, radius: 0.46, tessellation: 18, capSubdivisions: 8 }, scene); body.parent = car; body.rotation.x = Math.PI / 2; body.scaling.set(1.0, 1, 0.62); body.position.y = 0.42;
      body.material = mat(PAL.cars[ci], 0.15, 1, 'soft');
      var band = MB.CreateTorus('band', { diameter: 0.92, thickness: 0.1, tessellation: 24 }, scene); band.parent = car; band.scaling.set(1.0, 1, 1.5); band.position.y = 0.55; band.material = mat(PAL.carTrim, 0.25);
      [[-0.45, 0.42], [0.45, 0.42], [-0.45, -0.42], [0.45, -0.42]].forEach(function (w) { var wh = MB.CreateCylinder('w', { height: 0.12, diameter: 0.3, tessellation: 16 }, scene); wh.parent = car; wh.rotation.z = Math.PI / 2; wh.position.set(w[0], 0.12, w[1]); wh.material = mat(PAL.wheel, 0.12); });
      if (ci === 0) [-0.2, 0.2].forEach(function (sx) { var hl = MB.CreateSphere('hl', { diameter: 0.17, segments: 8 }, scene); hl.parent = car; hl.position.set(sx, 0.48, 0.78); hl.material = mat(PAL.head, 0, 1, 'flat'); });
      [0.25, -0.3].forEach(function (rz, ri) {
        var col = PAL.riders[(ci * 2 + ri) % PAL.riders.length];
        var bd = MB.CreateCapsule('rd', { height: 0.42, radius: 0.15 }, scene); bd.parent = car; bd.position.set(0, 0.78, rz); bd.material = mat(col, 0.2, 1, 'soft');
        var hd = MB.CreateSphere('rh', { diameter: 0.32, segments: 12 }, scene); hd.parent = car; hd.position.set(0, 1.12, rz); hd.material = mat(PAL.skin, 0.2);
        var hair = MB.CreateSphere('rhr', { diameter: 0.34, segments: 12, slice: 0.5 }, scene); hair.parent = car; hair.position.set(0, 1.16, rz); hair.material = mat(['#6a4a3a', '#3a3a4a', '#a0603a'][(ci + ri) % 3], 0.15);
        [-1, 1].forEach(function (sd) {
          var pv = new B.TransformNode('arm', scene); pv.parent = car; pv.position.set(sd * 0.15, 0.92, rz);
          var arm = MB.CreateCapsule('ra', { height: 0.36, radius: 0.05 }, scene); arm.parent = pv; arm.position.y = 0.16; arm.material = mat(PAL.skin, 0.2);
          arms.push({ pv: pv, sd: sd });
        });
      });
      car.getChildMeshes().forEach(caster);
      return { node: car, arms: arms, lift: 0 };
    });

    /* ───────── 일꾼 둘 (동글한 몸 · 모자 · 머리 위 레일) ───────── */
    function makeWorker(p) {
      var n = new B.TransformNode('wk', scene), col = p.color, body = new B.TransformNode('wb', scene); body.parent = n;
      var torso = MB.CreateSphere('wt', { diameter: 0.66, segments: 14 }, scene); torso.parent = body; torso.position.y = 0.42; torso.scaling.set(1, 1.05, 1); torso.material = mat(col, 0.18, 1, 'soft');
      var hd = MB.CreateSphere('wh', { diameter: 0.52, segments: 14 }, scene); hd.parent = body; hd.position.y = 0.92; hd.material = mat(PAL.skin, 0.2);
      [-0.1, 0.1].forEach(function (zz) { var e = MB.CreateSphere('we', { diameter: 0.07, segments: 6 }, scene); e.parent = body; e.position.set(0.24, 0.95, zz); e.material = mat(PAL.eye, 0.1); });
      var blush = MB.CreateSphere('wbl', { diameter: 0.09, segments: 6 }, scene); blush.parent = body; blush.position.set(0.22, 0.86, 0.17); blush.material = mat('#ff9fae', 0.4);
      var hat = MB.CreateSphere('wht', { diameter: 0.56, segments: 14, slice: 0.5 }, scene); hat.parent = body; hat.position.y = 1.02; hat.material = mat(col, 0.22, 1, 'soft');
      var brim = MB.CreateCylinder('wbr', { height: 0.05, diameter: 0.72, tessellation: 18 }, scene); brim.parent = body; brim.position.set(0.06, 1.03, 0); brim.material = mat('#fff3e0', 0.3);
      var feet = [-0.13, 0.13].map(function (zz) { var f = MB.CreateSphere('wf', { diameter: 0.2, segments: 8 }, scene); f.parent = n; f.position.set(0.04, 0.06, zz); f.scaling.set(1.2, 0.7, 1.4); f.material = mat('#6a5a86', 0.15); return f; });
      var stack = new B.TransformNode('wsk', scene); stack.parent = body; stack.position.y = 1.36;
      var minis = [0, 1, 2].map(function (k) { var m = mini(stack); m.position.y = k * 0.16; m.rotation.y = (k - 1) * 0.12; m.setEnabled(false); return m; });
      n.getChildMeshes().forEach(caster);
      return { node: n, body: body, feet: feet, minis: minis, squash: 0, shakeT: 0, walkT: 0, x: 0.78 };
    }
    var workers = st.players.map(makeWorker);
    workers.forEach(function (w, i) { var p = st.players[i]; w.node.position.set(w.x, Yw(C.hAt(st, p.z)) + 0.06, Zw(p.z)); });
    var labels = st.players.map(function (p, i) {
      var d = document.createElement('div'); d.className = 'c3-name'; d.style.setProperty('--pc', p.color);
      d.innerHTML = '<span class="c3-nm">' + esc(i ? p.name : '나') + '</span><span class="c3-say"></span>';
      q('[data-labels]').appendChild(d); return { el: d, say: d.querySelector('.c3-say') };
    });

    /* ───────── 앞 끝 미리 보기(세 갈래) · 뒤 끝 표시 ───────── */
    var ghostOk = mat('#ffffff', 0, 0.38, 'flat'), ghostBad = mat(PAL.bad, 0, 0.45, 'flat');
    var ghosts = [-1, 0, 1].map(function (d) {
      var n = new B.TransformNode('gh', scene), parts = [];
      [-0.42, 0.42].forEach(function (x) { var r = MB.CreateBox('gr', { width: 0.13, height: 0.13, depth: 1 }, scene); r.parent = n; r.position.x = x; parts.push(r); });
      [0.25, 0.75].forEach(function () { var t = MB.CreateBox('gt', { width: 1.2, height: 0.07, depth: 0.2 }, scene); t.parent = n; parts.push(t); });
      var chip = document.createElement('div'); chip.className = 'c3-chip'; chip.innerHTML = '<kbd>' + (d > 0 ? '↑' : d < 0 ? '↓' : 'Space') + '</kbd>';
      q('[data-labels]').appendChild(chip);
      return { d: d, node: n, parts: parts, chip: chip };
    });
    var tailMark = MB.CreateBox('tailmk', { width: 1.25, height: 0.05, depth: S * 0.9 }, scene); tailMark.material = mat(PAL.gold, 0, 0.5, 'flat');
    var tailChip = document.createElement('div'); tailChip.className = 'c3-chip tail'; tailChip.innerHTML = '<kbd>Space</kbd> 뜯기'; q('[data-labels]').appendChild(tailChip);

    /* ───────── 파편 · 고리 · 글자 · 흔들림 ───────── */
    var bits = [], rings = [], pops = [], shake = 0, pulse = 0, flash = 0, stop = 0, punch = 0, music = 0, placed = 0, wheeT = 0;
    function burst(x, y, z, hex, n, power) {
      var m = mat(hex, 0.3);
      for (var i = 0; i < n; i++) {
        var b = MB.CreateBox('bit', { size: 0.07 + Math.random() * 0.12 }, scene); b.material = m; b.position.set(x, y, z);
        var a = Math.random() * Math.PI * 2, sp = (0.6 + Math.random()) * (power || 1);
        bits.push({ m: b, v: new V3(Math.cos(a) * sp * 1.4, 1.5 + Math.random() * 3 * (power || 1), Math.sin(a) * sp * 2.2), life: 0.55 + Math.random() * 0.35, spin: (Math.random() - 0.5) * 12, floor: Math.max(0.05, y - 0.3) });
      }
    }
    function ring(x, y, z, hex, size) {
      var r = MB.CreateTorus('ring', { diameter: 1, thickness: 0.08, tessellation: 24 }, scene); r.position.set(x, y, z); r.rotation.z = Math.PI / 2; r.material = mat(hex, 0, 1, 'flat');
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
    function headPos(i) { var w = workers[i]; return w.body.getAbsolutePosition().add(new V3(0, 1.36 + st.players[i].carry * 0.16, 0)); }

    /* ───────── 입력: ←→ 누르고 있는 동안 걷기 · ↑ Space ↓ 한 번 = 한 손 (e.code — 한글 자판에서도) ───────── */
    var held = { l: false, r: false }, pend = { up: false, down: false, space: false };
    var CODE = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'sp' };
    function down(k) { if (k === 'l' || k === 'r') held[k] = true; else if (k === 'u') pend.up = true; else if (k === 'd') pend.down = true; else if (k === 'sp') pend.space = true; }
    function up(k) { if (k === 'l' || k === 'r') held[k] = false; }
    function playing() { return st.phase === 'countdown' || st.phase === 'run'; }
    on(window, 'keydown', function (e) {
      var k = CODE[e.code]; if (!k || !playing() || ended) return;
      e.preventDefault(); e.stopPropagation();
      if (e.repeat && k !== 'l' && k !== 'r') return;
      down(k);
    }, true);
    on(window, 'keyup', function (e) { var k = CODE[e.code]; if (!k) return; if (playing() && !ended) e.stopPropagation(); up(k); }, true);
    on(window, 'blur', function () { held.l = held.r = false; });
    Array.prototype.forEach.call(box.querySelectorAll('[data-pad]'), function (bt) {
      on(bt, 'pointerdown', function (e) { e.preventDefault(); if (playing() && !ended) down(bt.dataset.pad); });
      on(bt, 'pointerup', function () { up(bt.dataset.pad); });
      on(bt, 'pointerleave', function () { up(bt.dataset.pad); });
      on(bt, 'pointercancel', function () { up(bt.dataset.pad); });
    });

    /* ───────── HUD ───────── */
    var hudCache = {};
    function set(sel, v) { if (hudCache[sel] === v) return; hudCache[sel] = v; q(sel).textContent = v; }
    function hud() {
      var sg = String(st.signals);
      if (hudCache.sig !== sg) {
        hudCache.sig = sg;
        var s = '<span>신호등</span>'; for (var j = 0; j < SIGNALS; j++) s += '<i class="' + (j < st.signals ? 'on' : '') + '"></i>';
        if (st.signals > SIGNALS) s += '<b>+' + (st.signals - SIGNALS) + '</b>';
        q('[data-signals]').innerHTML = s;
      }
      var g = C.gap(st), bar = q('[data-gap]'), low = g < 2 && st.phase === 'run';
      bar.style.width = Math.max(0, Math.min(1, g / (CFG.rails - 2))) * 100 + '%'; bar.className = low ? 'low' : '';
      q('[data-vig]').className = 'c3-vignette' + (low ? ' on' : '');
      var m = C.meters(st);
      set('[data-dist]', fmt(m));
      q('.c3-dist').className = 'c3-dist' + (best > 0 && m > best ? ' record' : '');
      set('[data-speed]', String(Math.round(st.v * CFG.meters * 3.6)));
      q('.c3-speed').className = 'c3-speed' + (C.speedK(st) > 0.5 ? ' hot' : '');
      var me = st.players[0], cs = String(me.carry);
      if (hudCache.carry !== cs) {
        hudCache.carry = cs;
        var h = ''; for (var c = 0; c < C.MAXC; c++) h += '<i class="' + (c < me.carry ? 'on' : '') + '"></i>';
        q('[data-stack]').innerHTML = h; q('[data-carryn]').textContent = me.carry + '/' + C.MAXC;
        q('[data-carry]').className = 'c3-carry' + (me.carry >= C.MAXC ? ' full' : '');
      }
    }

    var NOPE = { middle: '뒤 끝에서 뜯고 · 앞 끝에서 놓아요', full: '3개까지만 들 수 있어요', notyet: '코스터가 다 지나간 칸만 뜯어요', empty: '레일이 없어요 — 뒤 끝에서 뜯어 와요', edge: '더는 못 가요 (높이 끝)', blocked: '막혔어요 — 위나 아래로 돌아가요' };
    function react(ev) {
      var pi = ev.who ? st.players.indexOf(ev.who) : -1, me = pi === 0;
      if (ev.type === 'place') {
        dropNext[ev.z - 1] = 1; growNext[ev.z] = 1; placed++;
        var w = workers[pi]; if (w) w.squash = 1;
        var x = 0, y = Yw(ev.h), z = Zw(ev.z);
        burst(x, y - 0.1, z, PAL.dirt, me ? 9 : 5, 0.7); burst(x, 0.1, z, PAL.dirt, 4, 0.5);
        if (me) { sfx.place(placed, ev.d); shake = Math.max(shake, 0.22); punch = Math.max(punch, 0.6); stop = Math.max(stop, 0.035); pop(0.8, y + 3.1, z + 0.5, ev.d > 0 ? '쿵! ↗' : ev.d < 0 ? '쿵! ↘' : '쿵!', ''); }
        else { sfx.place(placed, ev.d); shake = Math.max(shake, 0.08); }
      } else if (ev.type === 'pick') {
        var pc = pieces[ev.z];
        if (pc) {
          delete pieces[ev.z];
          if (pc.seg) {
            var from = pc.seg.getAbsolutePosition().clone(), fly = mini(null); fly.position.copyFrom(from); fly.scaling.setAll(1.6);
            anims.push({ kind: 'fly', m: fly, from: from, to: function () { return headPos(pi); }, t: 0, dur: 0.24 });
            pc.seg.dispose();
          }
          anims.push({ kind: 'sink', m: pc.node, t: 0 });
        }
        var w2 = workers[pi]; if (w2) w2.squash = 0.6;
        if (me || Math.random() < 0.7) sfx.pick(ev.carry);
        if (me) { pop(0.8, Yw(ev.h) + 3.1, Zw(ev.z), '뽁!', 'gold'); shake = Math.max(shake, 0.06); }
        burst(0, 0.1, Zw(ev.z), PAL.dirt, 4, 0.5);
      } else if (ev.type === 'handoff') {
        var fi = st.players.indexOf(ev.from), ti = st.players.indexOf(ev.to), f3 = headPos(fi), hf = mini(null); hf.position.copyFrom(f3);
        anims.push({ kind: 'fly', m: hf, from: f3, to: function () { return headPos(ti); }, t: 0, dur: 0.16, arc: 0.8 });
        sfx.hand(ev.to.carry); workers[ti].squash = 0.35;
        if (ti === 0) pop(workers[0].node.position.x, workers[0].node.position.y + 3.3, workers[0].node.position.z, '받았다!', 'gold');
      } else if (ev.type === 'nope') {
        if (me) { sfx.nope(); tip(NOPE[ev.why] || '여기서는 못 해요'); workers[0].shakeT = 0.3; if (ev.why === 'blocked' || ev.why === 'edge') { var gh = ghosts[ev.d + 1]; if (gh) gh.kick = 1; } }
      } else if (ev.type === 'station') {
        var so = stationsById[(st.stations.filter(function (s) { return s.z === ev.z; })[0] || {}).n];
        if (so) { so.lamp.material = mat(PAL.ok, 0, 1, 'flat'); so.balloon.material = mat(PAL.ok, 0.3, 1, 'soft'); so.glow.material = mat(PAL.ok, 0, 0.18, 'flat'); }
        PAL.flags.forEach(function (h) { burst(-1, Yw(ev.h) + 1.5, Zw(ev.z), h, 7, 1.5); });
        ring(0, Yw(ev.h) + 0.5, Zw(ev.z), PAL.ok, 5); sfx.station(); shake = Math.max(shake, 0.12); flash = Math.max(flash, 0.3);
        big(ev.n <= SIGNALS ? '신호등 ' + ev.n + '/' + SIGNALS : '역 ' + ev.n + ' 통과!', 1100, 'good');
      } else if (ev.type === 'whee') {
        if (wheeT <= 0) { var c0 = cars[0].node.position; pop(c0.x + 0.6, c0.y + 1.8, c0.z, '꺄!', 'pink'); sfx.whee(); wheeT = 1.6; }
      } else if (ev.type === 'go') { sfx.go(); big('출발!', 800, 'good'); }
      else if (ev.type === 'derail') {
        sfx.derail(); shake = 1.1; flash = 1; stop = 0.12;
        var hz = Zw(C.headZ(st)), hy = Yw(C.head(st)[1]);
        burst(0, hy, hz, PAL.rail, 14, 1.6); burst(0, hy, hz, PAL.dirt, 14, 1.4); ring(0, hy, hz, PAL.bad, 5);
        pop(0.8, hy + 2, hz, '탈선!', 'bad');
        end();
      }
    }

    /* ───────── 매 프레임 ───────── */
    var last = performance.now(), warnT = 0, view = { z: 8, w: 18 }, derailT = 0;
    var prevNow = performance.now();
    function frame() {
      if (!alive) return;
      var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (playing()) {
        var inp = { walk: (held.r ? 1 : 0) - (held.l ? 1 : 0), up: pend.up, down: pend.down, space: pend.space };
        if (stop > 0) stop -= dt;                                              // 멈칫(놓는 순간 판이 잠깐 선다) — 그동안 누른 건 다음으로
        else {
          pend = { up: false, down: false, space: false };
          C.step(st, dt, inp); st.events.slice().forEach(react);
        }
        var bpm = 100 + 70 * C.speedK(st), b0 = Math.floor(music);
        music += dt * bpm / 60;
        if (Math.floor(music) > b0) { pulse = 1; sfx.beat(Math.floor(music), bpm, C.speedK(st)); }
        if (st.phase === 'countdown') big(String(Math.ceil(st.countdown)), 300);
        warnT -= dt;
        if (C.gap(st) < 2 && st.phase === 'run' && warnT <= 0) { sfx.warn(); warnT = 0.45; }
      } else if (stop > 0) stop -= dt;
      syncTrack();
      var k = C.speedK(st);
      pulse = Math.max(0, pulse - dt * 4.5); flash = Math.max(0, flash - dt * 2.5); punch = Math.max(0, punch - dt * 7); wheeT -= dt;
      q('[data-flash]').style.opacity = String(Math.min(0.85, flash * 0.8));
      clouds.forEach(function (c, i) { c.position.z -= dt * (0.6 + i * 0.05); if (c.position.z < -180) c.position.z = 180; });
      if (pipe) { pipe.chromaticAberration.aberrationAmount = k * 6; pipe.imageProcessing.exposure = 0.95 + flash * 0.25; }

      // 코스터 3량: 레일을 따라 간격을 두고. 내리막에선 손님이 손을 든다
      var tz = C.tailZ(st), hz = C.headZ(st);
      if (st.phase === 'over') derailT += dt;
      cars.forEach(function (c, i) {
        var z = Math.max(tz, st.cz - i * CFG.carGap), y = Yw(C.hAt(st, z));
        var ya = Yw(C.hAt(st, Math.min(hz, z + 0.12))), yb = Yw(C.hAt(st, Math.max(tz, z - 0.12)));
        var ang = Math.atan2(ya - yb, (Math.min(hz, z + 0.12) - Math.max(tz, z - 0.12)) * S || 1);
        var n = c.node;
        if (st.phase === 'over') {                                             // 탈선: 앞 차부터 앞으로 튕겨 나간다
          var tt = Math.max(0, derailT - i * 0.06);
          n.position.set(tt * 1.2, y + 0.12 + tt * 4 - tt * tt * 9 * (i ? 0.6 : 1), Zw(z) + tt * (3 - i));
          n.rotation.x = -ang - tt * (4 - i); n.rotation.z = tt * 2 * (i % 2 ? -1 : 1);
          if (n.position.y < 0.4) n.position.y = 0.4;
        } else {
          n.position.set(0, y + 0.12 + (st.phase === 'run' ? Math.abs(Math.sin(now / 80 + i)) * 0.025 * (1 + k) : 0), Zw(z));
          n.rotation.x += (-ang - n.rotation.x) * Math.min(1, dt * 14);
        }
        var raise = C.slopeAt(st, z) < 0 && st.v > 1.05 && st.phase === 'run' ? 1 : 0;
        c.lift += (raise - c.lift) * Math.min(1, dt * 10);
        c.arms.forEach(function (a) { a.pv.rotation.x = 0; a.pv.rotation.z = a.sd * (0.4 + c.lift * 2.3) + Math.sin(now / 90 + i) * 0.15 * c.lift; });
      });

      // 일꾼: 레일 높이를 따라 걷는다(통통 튀며). 같은 칸이면 살짝 비켜 선다
      st.players.forEach(function (p, i) {
        var w = workers[i], o2 = st.players[1 - i], near = o2 && Math.abs(o2.z - p.z) < 0.45 ? (i ? 0.22 : -0.22) : 0;
        var tzw = Zw(p.z) + near * S * 0.5, ty = Yw(C.hAt(st, p.z)) + 0.04;
        var moving = Math.abs(tzw - w.node.position.z) > 0.01;
        w.node.position.z += (tzw - w.node.position.z) * Math.min(1, dt * 22);
        w.node.position.y += (ty - w.node.position.y) * Math.min(1, dt * 22);
        w.walkT += moving ? dt * 16 : 0;
        w.body.position.y = moving ? Math.abs(Math.sin(w.walkT)) * 0.12 : 0;
        w.feet.forEach(function (f, j) { f.position.x = 0.04 + (moving ? Math.sin(w.walkT + j * Math.PI) * 0.1 : 0); });
        w.squash = Math.max(0, w.squash - dt * 5);
        var sq = w.squash; w.body.scaling.set(1 + 0.28 * sq, 1 - 0.3 * sq, 1 + 0.28 * sq);
        w.shakeT = Math.max(0, w.shakeT - dt);
        w.body.rotation.y = w.shakeT > 0 ? Math.sin(w.shakeT * 50) * 0.5 : (p.dir > 0 ? -0.5 : p.dir < 0 ? 0.5 : 0) * (moving ? 1 : 0.4);
        w.minis.forEach(function (m, j) { m.setEnabled(j < p.carry); });
        var s = project(new V3(w.node.position.x, w.node.position.y + 1.95 + p.carry * 0.16, w.node.position.z));
        var L = labels[i];
        L.el.style.transform = 'translate(' + (s.x + near * 70) + 'px,' + s.y + 'px)'; L.el.style.display = s.ok ? '' : 'none';
        var said = p.sayT > 0 ? p.say : '';
        if (L.say.textContent !== said) { L.say.textContent = said; L.say.className = 'c3-say' + (said ? ' on' : ''); }
      });

      // 앞 끝 미리 보기 세 갈래 (막힌 곳은 빨갛게, 높이 끝은 안 보임) · 뒤 끝 표시
      var me = st.players[0], meHead = C.atHead(st, me) && st.phase !== 'over', e = C.head(st);
      ghosts.forEach(function (g) {
        var c = C.placeCheck(st, g.d), show = st.phase !== 'over' && c.h >= 0 && c.h < C.LEVELS;
        g.node.setEnabled(show); g.kick = Math.max(0, (g.kick || 0) - dt * 4);
        if (!show) { g.chip.style.display = 'none'; return; }
        var a = new V3(0, Yw(e[1]), Zw(e[0])), dz = S, dy = Yw(c.h) - Yw(e[1]), len = Math.hypot(dz, dy);
        g.node.position.copyFrom(a); g.node.rotation.x = -Math.atan2(dy, dz);
        var m = c.ok ? ghostOk : ghostBad;
        g.parts.forEach(function (pt, j) { pt.material = m; if (j < 2) { pt.position.z = len / 2; pt.scaling.z = len; } else { pt.position.set(0, -0.08, len * (j === 2 ? 0.3 : 0.75)); } });
        g.node.scaling.setAll(1 + g.kick * 0.15);
        m.alpha = c.ok ? (meHead ? 0.45 + pulse * 0.15 : 0.3) : 0.5;
        var sp = project(new V3(0.9, Yw(c.h) + 0.1, Zw(e[0] + 1)));
        g.chip.style.display = meHead && sp.ok ? '' : 'none';
        g.chip.style.transform = 'translate(' + sp.x + 'px,' + sp.y + 'px)'; g.chip.className = 'c3-chip' + (c.ok ? '' : ' bad');
      });
      var tn = C.nodeAt(st, tz), tn2 = C.nodeAt(st, tz + 1), canP = C.canPick(st) && st.phase === 'run';
      if (tn && tn2) {
        tailMark.setEnabled(canP); tailMark.position.set(0, (Yw(tn[1]) + Yw(tn2[1])) / 2 + 0.12, Zw(tz + 0.5)); tailMark.rotation.x = -Math.atan2(Yw(tn2[1]) - Yw(tn[1]), S);
        tailMark.material.alpha = 0.25 + 0.3 * pulse;
        var tp = project(new V3(0.9, Yw(tn[1]) + 0.2, Zw(tz + 0.3)));
        tailChip.style.display = canP && C.atTail(st, me) && me.carry < C.MAXC && tp.ok ? '' : 'none';
        tailChip.style.transform = 'translate(' + tp.x + 'px,' + tp.y + 'px)';
      }
      Object.keys(stationsById).forEach(function (id, i) { var so = stationsById[id]; if (so.bnode.isDisposed()) { delete stationsById[id]; return; } so.bnode.position.y = Yw(so.sta.h) + 2.9 + Math.sin(now / 500 + i) * 0.15; });

      // 카메라: 옆에서. 코스터는 화면 왼쪽 1/3 쯤, 뒤 끝과 앞 끝(+앞길)이 다 보이게. 빠를수록 살짝 멀어진다
      var aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight()), f = 0.3;
      var wantW = Math.max(14 + k * 4, (st.cz - tz + 1.6) / f, (hz + 5 - st.cz) / (1 - f));
      view.w += (wantW - view.w) * Math.min(1, dt * 2.5);
      var wantZ = st.cz + view.w * (0.5 - f);
      view.z += (wantZ - view.z) * Math.min(1, dt * 5);
      var Ww = view.w * S, Hv = Math.max(Ww / aspect, 12), dist = (Hv / 2) / Math.tan(cam.fov / 2);
      var cy = Hv * 0.5 - Hv * 0.11 - 0.4;                                     // 땅이 화면 아래 11% 쯤
      updateCols(view.z - view.w * 0.6 - 2, view.z + view.w * 0.6 + 4);
      far.position.z = Zw(view.z); wheel.rotation.x += dt * 0.1;
      ground.position.z = walk.position.z = track0.position.z = Zw(view.z);
      sun.position.set(20, 40, Zw(view.z) - 20);
      scene.fogStart = dist + 20; scene.fogEnd = dist + 140;
      shake = Math.max(shake * Math.pow(0.006, dt), st.phase === 'run' ? k * 0.05 : 0);
      var sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      cam.position.set(dist, cy + dist * 0.09 + sy, Zw(view.z) + sx);
      cam.setTarget(new V3(0, cy + sy * 0.5, Zw(view.z) + sx * 0.5));
      cam.fov += ((0.55 - punch * 0.012) - cam.fov) * Math.min(1, dt * 8);

      // 애니메이션 · 파편 · 고리 · 글자
      anims = anims.filter(function (a) {
        if (a.m.isDisposed && a.m.isDisposed()) return false;
        if (a.kind === 'drop') { a.t += dt / 0.12; var t = Math.min(1, a.t); a.m.position.y = a.y0 + 1.6 * (1 - t) * (1 - t); return t < 1; }
        if (a.kind === 'grow') { a.t += dt / 0.14; var t2 = Math.min(1, a.t); a.m.scaling.y = 0.01 + 0.99 * (1 - Math.pow(1 - t2, 3)); return t2 < 1; }
        if (a.kind === 'sink') { a.t += dt / 0.2; var t3 = Math.min(1, a.t); a.m.scaling.y = Math.max(0.01, 1 - t3); if (t3 >= 1) { a.m.dispose(); return false; } return true; }
        if (a.kind === 'fly') {
          a.t += dt / a.dur; var t4 = Math.min(1, a.t), to = a.to();
          a.m.position = V3.Lerp(a.from, to, t4); a.m.position.y += Math.sin(t4 * Math.PI) * (a.arc || 1.4);
          a.m.rotation.x = t4 * 6; a.m.scaling.setAll(1.6 - 0.6 * t4);
          if (t4 >= 1) { a.m.dispose(); return false; } return true;
        }
        return false;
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
        pp.el.style.opacity = String(Math.max(0, 1 - pp.t / 0.8));
        if (pp.t > 0.8) { pp.el.remove(); return false; } return true;
      });
      animateObstacles(now);
      for (var dz in dotsByZ) { var on2 = +dz > hz && +dz <= hz + 9 && st.phase !== 'over'; if (dotsByZ[dz].isEnabled() !== on2) dotsByZ[dz].setEnabled(on2); }
      drawLines(k, dt);
      hud();
      scene.render();
      if (aq) aq.tick(now - prevNow, performance.now() - now);
      prevNow = now;
    }
    function animateObstacles(now) {
      for (var z in colsBuilt) colsBuilt[z].forEach(function (n) {
        var md = n.metadata; if (!md || md.bob == null) return;
        var b = Math.sin(now / 420 + md.bob) * 0.08;
        if (md.wings) { n.position.y = b; md.wings.forEach(function (w) { w.m.rotation.z = w.sd * (0.3 + Math.sin(now / 70 + md.bob) * 0.6); }); }
        else n.position.y = b;
      });
    }
    // 속도선: 오른쪽에서 왼쪽으로 스쳐 가는 하얀 바람 줄 — 빠를수록 많고 길다
    var winds = [];
    function drawLines(k, dt) {
      var w = lines.clientWidth, h = lines.clientHeight;
      if (lines.width !== w || lines.height !== h) { lines.width = w; lines.height = h; }
      lctx.clearRect(0, 0, w, h);
      if (st.phase !== 'run') { winds.length = 0; return; }
      var want = Math.floor(2 + k * 26);
      while (winds.length < want) winds.push({ x: w + Math.random() * w * 0.5, y: h * 0.12 + Math.random() * h * 0.7, len: 40 + Math.random() * 110, sp: 0.8 + Math.random() * 0.6 });
      lctx.lineCap = 'round';
      winds = winds.filter(function (l, i) {
        l.x -= (700 + k * 2200) * l.sp * dt;
        if (l.x + l.len * (1 + k * 2) < 0) { if (i >= want) return false; l.x = w + Math.random() * 80; l.y = h * 0.12 + Math.random() * h * 0.7; }
        lctx.lineWidth = 1.5 + k * 2; lctx.strokeStyle = 'rgba(255,255,255,' + (0.16 + k * 0.38) + ')';
        lctx.beginPath(); lctx.moveTo(l.x, l.y); lctx.lineTo(l.x + l.len * (1 + k * 2), l.y); lctx.stroke();
        return true;
      });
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
          '<div class="c3-stats"><span>신호등 <b>' + Math.min(sc.signals, SIGNALS) + '</b>/' + SIGNALS + '</span><span>최고 <b>' + Math.round(sc.topSpeed * CFG.meters * 3.6) + '</b> km/h</span><span><b>' + sc.seconds.toFixed(0) + '</b>초</span></div>' +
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
      '<h2>레일이 모자라요!<br>뒤에서 뜯어 앞에 놓아 오래 달려요</h2>' +
      '<ul class="c3-rules"><li><kbd>←</kbd><kbd>→</kbd> 로 레일 위를 걸어요</li>' +
      '<li>코스터가 지나간 <b>뒤 끝</b>에서 <kbd>Space</kbd> 로 뜯어요 (3개까지 머리에 이고)</li>' +
      '<li><b>앞 끝</b>에서 <kbd>↑</kbd> 오르막 · <kbd>Space</kbd> 평지 · <kbd>↓</kbd> 내리막 — 나무 · 깃발 · 풍선은 피해서</li>' +
      '<li><b class="gold">내리막은 빨라지고 오르막은 느려져요.</b> ' + esc(wa(o.partner.name)) + ' 붙어 서면 레일이 앞사람에게 넘어가요</li></ul>' +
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
