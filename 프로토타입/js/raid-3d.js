/* raid-3d.js — 월드 보스 「롤롤이」 토벌 화면: 쿼터뷰(위에서 비스듬히) · 파스텔 놀이공원 원형 경기장 · 귀엽고 찰진 타격감 · HUD.
   규칙은 raid-core.js(DL.RaidCore), 스킬 숫자는 skills.js(DL.Skills), 스킬 그림은 skill-fx.js(DL.SkillFX). 여기는 그리기 · 입력 · 소리 · HUD 만.
   DL.Raid.mount(box, opts) → { destroy, state, ... }
     opts = { player: { name, color, level, skills: { dash:{level}, bubble:{level}, whirl:{level}, tide:{level} } },   // 없거나 0 = 잠김
              party: [{ name, color, level }], world: { bossName, hpMax, hpLeft }, onEnd(result), onQuit?, quitLabel?, autostart?, seed? }
     result = { damage, partyDamage(파티 전체 — 내 것 포함), seconds, cleared, skillUse: { id: 횟수 }, ranking, rank, skipped }
   조작(노트북): 왼쪽 클릭(누르고 있기) = 그 자리로 걷기 · Q W E R = 커서 쪽으로 스킬 · 오른쪽 클릭 / A = 물총 · Space = 구르기(잠깐 무적). e.code 라 한글 자판도 된다.
   생김새는 도로랜드 것(파스텔 놀이공원 · 나무 레일 · 풍선 · 도로랜드 롤러코스터 차가 괴물이 된 「롤롤이」). 다른 게임의 생김새 · 이름은 쓰지 않는다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var PAL = {
    fog: '#f6ecff', grass: '#a8e6a0', grass2: '#94dc8e', path: '#ffe9c9',
    tiles: ['#fff4e2', '#ffdccb', '#d4f3e2', '#e6dcff', '#d3efff'], grout: '#ffffff', rim: '#ffffff', rimSide: '#ffb6c8',
    fence: '#fff6e8', rail: '#ff6f7d', tie: '#c98a56', post: '#ffffff', trunk: '#a86b42', leafA: '#6fd27a', leafB: '#93e38a',
    balloons: ['#ff8a8a', '#ffd166', '#7fd6a7', '#8ec5ff', '#c9a7ff', '#ff9ad5'],
    crowd: ['#ffb3c7', '#ffd59a', '#b5e8c4', '#bcd8ff', '#d9c7ff', '#ffc9a8'],
    skin: '#ffe0c2', ink: '#3b3350',
    boss: '#ff8fa3', boss2: '#ff6f86', bossTrim: '#fff3e0', wheel: '#6a5a86', hub: '#fff3e0', blush: '#ffa3bb', blushMad: '#ff4f6a', light: '#fff6c2',
    cars: ['#b9a4ff', '#7fdcc0', '#ffd36b'], gear: '#ffc94d',
    tele: '#ff7a90', teleEdge: '#ff4f6d', minion: '#a68cf2', minion2: '#6d55b8', spark: '#ffe66b',
    layers: ['#ff8fa3', '#ffb86b', '#ffe066', '#8be08f', '#6fd0ff', '#b8a4ff']
  };
  // opts 를 안 주면 쓰는 시연 기본값 (기획/27 대본: 나 Lv7 · 민서 · 하준 · 도윤, 12월 보스)
  var DEMO = {
    player: { name: '나', color: '#ff9f43', level: 7, skills: { dash: { level: 5 }, bubble: { level: 4 }, whirl: { level: 6 }, tide: { level: 10 } } },
    party: [{ name: '민서', color: '#ff7eb6', level: 9 }, { name: '하준', color: '#7c9cff', level: 12 }, { name: '도윤', color: '#5ad17a', level: 6 }],
    world: { bossName: '롤롤이', hpMax: 10000000, hpLeft: 6200000 }
  };
  var YAW = Math.PI / 4, PITCH = 0.92, DIST = 19.5;   // 쿼터뷰: 45° 비스듬히 · 약 52° 내려다봄

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function short(n) { n = Math.round(n); return n >= 10000 ? (n / 10000).toFixed(n >= 100000 ? 0 : 1) + '만' : fmt(n); }
  function mmss(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function jong(name) { var ch = String(name).charCodeAt(String(name).length - 1); return ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 !== 0; }
  function ga(name) { return name + (jong(name) ? '이' : '가'); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(k) { return 1 - (1 - k) * (1 - k); }

  /* ───────── 소리: 통통 튀는 전투 음악 + 퐁 · 철썩 · 쿵 · 뿌잉 (Web Audio, 시작 단추를 누른 뒤) ───────── */
  function makeSound() {
    var ac = null, master = null;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.7; master.connect(ac.destination); } catch (e) { ac = null; }
    function env(node, t, peak, dur) { var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); node.connect(g); g.connect(master); }
    var nb = null;
    function noiseBuf() { if (nb) return nb; var len = Math.floor(ac.sampleRate), d; nb = ac.createBuffer(1, len, ac.sampleRate); d = nb.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; return nb; }
    function noise(dur, freq, peak, at, type, to) {
      var t = ac.currentTime + (at || 0), s = ac.createBufferSource(); s.buffer = noiseBuf(); var f = ac.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(freq, t);
      if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
      s.connect(f); env(f, t, peak, dur); s.start(t); s.stop(t + dur + 0.05);
    }
    function tone(freq, dur, type, peak, at, to) {
      var t = ac.currentTime + (at || 0), o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      env(o, t, peak || 0.2, dur); o.start(t); o.stop(t + dur + 0.05);
    }
    function marimba(f, peak, at) { tone(f, 0.2, 'sine', peak, at); tone(f * 4, 0.04, 'sine', peak * 0.3, at); }
    function voice(notes, at, type) {   // 귀여운 괴물 목소리: 음이 꺾이는 짧은 소리
      var t = ac.currentTime + (at || 0), o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = type || 'square'; f.type = 'lowpass'; f.frequency.value = 2200;
      o.frequency.setValueAtTime(notes[0], t);
      for (var i = 1; i < notes.length; i++) o.frequency.exponentialRampToValueAtTime(notes[i], t + i * 0.07);
      var lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 28; lg.gain.value = 30; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + notes.length * 0.07 + 0.1);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + notes.length * 0.07 + 0.08);
      o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + notes.length * 0.07 + 0.12);
    }
    function safe(fn) { return function () { if (!ac) return; try { if (ac.state === 'suspended') ac.resume(); fn.apply(null, arguments); } catch (e) { /* 소리가 막혀도 판은 돈다 */ } }; }
    var BASS = [98, 98, 130.8, 130.8, 110, 110, 87.3, 98];
    var MEL = [587.3, 784, 880, 784, 659.3, 587.3, 523.3, 587.3, 659.3, 784, 987.8, 880, 784, 659.3, 587.3, 523.3];
    return {
      beat: safe(function (n, k) {
        tone(120, 0.1, 'sine', 0.3, 0, 48);
        if (n % 2) noise(0.06, 2400, 0.06, 0, 'bandpass');
        noise(0.025, 9000, 0.025 + k * 0.02, 0.23, 'highpass');
        tone(BASS[n % 8], 0.32, 'triangle', 0.1);
        if (n % 2 === 0 || k > 0.5) marimba(MEL[n % 16], 0.05 + k * 0.02);
      }),
      pew: safe(function () { tone(1100, 0.06, 'square', 0.03, 0, 520); noise(0.04, 4000, 0.06, 0, 'highpass'); }),
      plop: safe(function () { tone(420, 0.12, 'sine', 0.18, 0, 980); }),
      pop: safe(function (big) { tone(big ? 300 : 520, 0.1, 'sine', 0.22, 0, big ? 1300 : 1600); noise(big ? 0.3 : 0.15, 2600, big ? 0.35 : 0.2); }),
      splash: safe(function (k) { noise(0.25 + k * 0.25, 1500 + k * 1500, 0.25 + k * 0.2, 0, 'lowpass', 400); tone(90, 0.18, 'sine', 0.25 * k, 0, 45); }),
      whoosh: safe(function () { noise(0.22, 600, 0.16, 0, 'bandpass', 3000); }),
      swirl: safe(function () { for (var i = 0; i < 5; i++) tone(300 + i * 80, 0.12, 'sine', 0.05, i * 0.09, 600 + i * 90); noise(0.6, 900, 0.1, 0, 'bandpass', 2400); }),
      whomp: safe(function () { tone(140, 0.7, 'sine', 0.6, 0, 32); noise(0.9, 1200, 0.45, 0.02, 'lowpass', 200); tone(70, 0.5, 'triangle', 0.35, 0.05, 30); [523, 659, 784, 1046].forEach(function (f, i) { marimba(f, 0.07, 0.15 + i * 0.05); }); }),
      hit: safe(function (crit, mine) { var p = mine ? 1 : 0.4; tone(200, 0.07, 'square', 0.06 * p, 0, 90); noise(0.06, crit ? 3400 : 1800, (crit ? 0.3 : 0.18) * p); tone(70, 0.09, 'sine', 0.35 * p, 0, 40); if (crit) tone(1320, 0.08, 'triangle', 0.08 * p, 0.01, 1760); }),
      warn: safe(function () { tone(660, 0.06, 'triangle', 0.06); tone(880, 0.06, 'triangle', 0.05, 0.08); }),
      slam: safe(function () { tone(90, 0.3, 'sine', 0.55, 0, 35); noise(0.3, 900, 0.35, 0, 'lowpass', 150); }),
      hurt: safe(function () { tone(520, 0.16, 'triangle', 0.16, 0, 260); noise(0.08, 1800, 0.15); }),
      dodge: safe(function () { noise(0.16, 1800, 0.12, 0, 'bandpass', 5000); tone(500, 0.08, 'sine', 0.05, 0, 900); }),
      boss: safe(function (kind) {
        if (kind === 'stagger') voice([900, 700, 1000, 600, 800, 420], 0, 'triangle');
        else if (kind === 'mad') voice([300, 520, 380, 640], 0, 'square');
        else if (kind === 'hurt') voice([700, 1100], 0, 'triangle');
        else voice([420, 760, 520], 0, 'square');
      }),
      steam: safe(function () { noise(0.4, 5000, 0.05, 0, 'highpass'); }),
      revive: safe(function () { [659, 784, 988, 1319].forEach(function (f, i) { marimba(f, 0.1, i * 0.07); }); }),
      down: safe(function () { tone(500, 0.5, 'triangle', 0.12, 0, 150); }),
      minion: safe(function () { tone(1200, 0.05, 'square', 0.03, 0, 600); }),
      poof: safe(function () { noise(0.15, 3000, 0.12, 0, 'bandpass'); tone(880, 0.06, 'sine', 0.06, 0, 1400); }),
      win: safe(function () { [523, 659, 784, 1046, 784, 1046, 1319].forEach(function (f, i) { marimba(f, 0.16, i * 0.11); tone(f / 2, 0.2, 'triangle', 0.06, i * 0.11); }); }),
      go: safe(function () { marimba(523, 0.14); marimba(659, 0.14, 0.12); marimba(784, 0.14, 0.24); marimba(1046, 0.18, 0.36); }),
      close: function () { try { if (ac && ac.close) ac.close(); } catch (e) { /* */ } }
    };
  }

  /* ───────── HUD 아이콘(간단한 그림) ───────── */
  var ICON = {
    basic: '<svg viewBox="0 0 40 40"><rect x="6" y="15" width="18" height="9" rx="4" fill="#ffd166"/><rect x="21" y="17" width="9" height="5" rx="2" fill="#5fb8f0"/><rect x="9" y="21" width="6" height="10" rx="3" fill="#ffb84d"/><circle cx="35" cy="19" r="3" fill="#7fd8ff"/></svg>',
    dash: '<svg viewBox="0 0 40 40"><path d="M5 27 Q12 17 19 25 T33 21" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M27 13 L36 20 L27 27" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="14" r="2.5" fill="#fff" opacity=".8"/></svg>',
    bubble: '<svg viewBox="0 0 40 40"><circle cx="20" cy="21" r="12" fill="rgba(255,255,255,.35)" stroke="#fff" stroke-width="3"/><path d="M13 17 Q15 12 20 12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="33" cy="9" r="3" fill="none" stroke="#fff" stroke-width="2"/><circle cx="8" cy="33" r="2" fill="#fff"/></svg>',
    whirl: '<svg viewBox="0 0 40 40"><path d="M20 21 m0 0 a2 2 0 1 1 3 -1 a5 5 0 1 1 -8 -3 a9 9 0 1 1 1 14 a13 13 0 0 1 -9 -12" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg>',
    tide: '<svg viewBox="0 0 40 40"><path d="M3 32 Q8 10 24 9 Q34 9 36 18 Q30 13 25 17 Q22 21 27 25 Q20 27 17 22 Q14 30 3 32 Z" fill="#fff"/><circle cx="11" cy="34" r="2" fill="#fff"/><circle cx="31" cy="31" r="2.5" fill="#fff"/></svg>',
    dodge: '<svg viewBox="0 0 40 40"><path d="M10 26 A11 11 0 1 1 29 27" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M24 30 L30 27 L28 20" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lock: '<svg viewBox="0 0 40 40"><rect x="11" y="18" width="18" height="14" rx="4" fill="#fff"/><path d="M14 18 V14 a6 6 0 0 1 12 0 V18" fill="none" stroke="#fff" stroke-width="3.5"/></svg>'
  };

  function mount(box, opts) {
    var outer = { inner: null };
    function build(o2) {
      outer.inner = mountOnce(box, o2, function () {   // 다시 도전
        outer.inner.destroy();
        build(Object.assign({}, o2, { autostart: true, seed: null }));
      });
    }
    build(opts || {});
    var api = {
      destroy: function () { if (outer.inner) outer.inner.destroy(); },
      state: function () { return outer.inner.state(); }
    };
    ['start', 'skip', 'ground', 'result', 'stats', 'fx', 'pause', 'press', 'scene', 'zoom'].forEach(function (k) { api[k] = function () { return outer.inner[k].apply(null, arguments); }; });
    return api;
  }

  function mountOnce(box, opts, again) {
    var B = window.BABYLON, R = DL.RaidCore, SK = DL.Skills, FX = DL.SkillFX, V3 = B.Vector3, MB = B.MeshBuilder, C3 = B.Color3;
    var o = Object.assign({}, opts || {});
    var player = o.player ? Object.assign({ name: '나', color: '#ff9f43', level: 1, skills: {} }, o.player) : DEMO.player;   // 안 주면 시연 기본값
    var party = (o.party || DEMO.party).slice(0, 3);
    var world = Object.assign({}, DEMO.world, o.world || {});
    var st = R.create({ seed: o.seed, player: player, party: party, world: world });
    var me = st.players[0], boss = st.boss;
    var sfx = makeSound(), alive = true, offs = [], ended = false, paused = false;
    function on(t, ev, fn, cap) { t.addEventListener(ev, fn, cap); offs.push(function () { t.removeEventListener(ev, fn, cap); }); }

    box.classList.add('rd');
    var slots = [{ id: 'basic', key: '우클릭 · A', S: SK.BASIC }].concat(SK.LIST.map(function (s) { return { id: s.id, key: s.key, S: s }; })).concat([{ id: 'dodge', key: 'Space', S: { name: '구르기', cd: R.CFG.dodgeCd } }]);
    box.innerHTML =
      '<canvas class="rd-canvas" aria-label="월드 보스 롤롤이 토벌"></canvas>' +
      '<div class="rd-hud">' +
      '<div class="rd-labels" data-labels></div>' +
      '<div class="rd-boss"><div class="rd-btop"><span class="rd-btag">월드 보스</span><b class="rd-bname">' + esc(world.bossName) + '</b><span class="rd-bstate" data-bstate></span><span class="rd-layer" data-layer>×24</span></div>' +
      '<div class="rd-bbar"><i class="rd-bnext" data-bnext></i><i class="rd-bghost" data-bghost></i><i class="rd-bcur" data-bcur></i></div>' +
      '<div class="rd-btotal"><i data-btotal></i><b class="m50" title="2단계"></b><b class="m20" title="폭주"></b></div>' +
      '<div class="rd-stag" data-stag><span>기절 게이지</span><div><i data-stagi></i></div></div>' +
      '<div class="rd-world">섬 전체 HP <b data-world>' + fmt(world.hpLeft) + '</b> / ' + fmt(world.hpMax) + '</div></div>' +
      '<div class="rd-timer"><span>남은 시간</span><b data-timer>3:00</b></div>' +
      '<div class="rd-party" data-party></div>' +
      '<div class="rd-meter"><div class="rd-mh">파티 딜 순위</div><div data-meter></div></div>' +
      '<div class="rd-me"><div class="rd-mename"><span class="rd-lv">Lv' + me.level + '</span><b>' + esc(me.name) + '</b><span class="rd-mehp" data-mehp></span></div><div class="rd-hpbar"><i data-mebar></i></div></div>' +
      '<div class="rd-skills">' + slots.map(function (sl) {
        var lv = sl.id === 'basic' || sl.id === 'dodge' ? null : me.skills[sl.id], tr = lv == null ? null : SK.tier(lv);
        return '<div class="rd-slot' + (lv === 0 ? ' locked' : '') + (sl.id === 'basic' || sl.id === 'dodge' ? ' small' : '') + '" data-slot="' + sl.id + '" style="--sc:' + (sl.S.color || '#9fb4d8') + '">' +
          '<span class="ic">' + (lv === 0 ? ICON.lock : ICON[sl.id]) + '</span><i class="cd"></i><span class="cdn"></span><kbd>' + esc(sl.key) + '</kbd>' +
          (lv != null ? '<span class="lv" style="--tc:' + SK.TIERS[tr].color + '">' + (lv ? 'Lv' + lv : '잠김') + '</span>' : '') +
          '<span class="nm">' + esc(sl.S.name) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="rd-callout" data-callout></div><div class="rd-big" data-big></div><div class="rd-tip" data-tip></div>' +
      '<div class="rd-hurt" data-hurt></div><div class="rd-down" data-down hidden></div>' +
      '<button type="button" class="rd-skip" data-skip>시연: 넘기기</button>' +
      (o.onQuit ? '<button type="button" class="rd-quit" data-quit>' + esc(o.quitLabel || '나가기') + '</button>' : '') +
      '<div class="rd-over" data-over></div></div>';
    var q = function (s) { return box.querySelector(s); };
    var canvas = q('.rd-canvas'), labelsEl = q('[data-labels]');
    if (o.onQuit) q('[data-quit]').onclick = function () { o.onQuit(); };

    /* ───────── 장면 · 빛 · 그림자 · 화면 효과 ───────── */
    var engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    var scene = new B.Scene(engine);
    scene.skipPointerMovePicking = true;
    var fogC = C3.FromHexString(PAL.fog);
    scene.clearColor = new B.Color4(fogC.r, fogC.g, fogC.b, 1);
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = fogC; scene.fogStart = 34; scene.fogEnd = 78;
    var cam = new B.FreeCamera('cam', new V3(-12, 18, -12), scene); cam.minZ = 0.5; cam.maxZ = 300; cam.fov = 0.78;
    var hemi = new B.HemisphericLight('h', new V3(0.2, 1, -0.3), scene); hemi.intensity = 0.66; hemi.diffuse = C3.FromHexString('#fff8f0'); hemi.groundColor = C3.FromHexString('#b8a8d8').scale(0.55);
    var sun = new B.DirectionalLight('sun', new V3(0.35, -1, 0.55), scene); sun.intensity = 0.72; sun.diffuse = C3.FromHexString('#fff1dc'); sun.position = new V3(-14, 30, -20);
    var shadows = new B.ShadowGenerator(2048, sun); shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM; shadows.bias = 0.0045; shadows.darkness = 0.42;
    sun.autoCalcShadowZBounds = true;
    var pipe = null;
    try {
      pipe = new B.DefaultRenderingPipeline('fx', true, scene, [cam]);
      pipe.samples = 4; pipe.fxaaEnabled = true;
      pipe.bloomEnabled = true; pipe.bloomThreshold = 0.95; pipe.bloomWeight = 0.25; pipe.bloomKernel = 48; pipe.bloomScale = 0.5;
      pipe.imageProcessingEnabled = true; pipe.imageProcessing.contrast = 1.1; pipe.imageProcessing.exposure = 0.98;
      pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = 1.2; pipe.imageProcessing.vignetteColor = new B.Color4(0.4, 0.25, 0.4, 0);
      pipe.chromaticAberrationEnabled = true; pipe.chromaticAberration.aberrationAmount = 0;
    } catch (e) { pipe = null; /* 효과가 안 되는 컴퓨터면 그냥 그린다 */ }

    var mats = {};
    function mat(hex, glowK, alpha, opt) {
      var k = hex + '|' + (glowK || 0) + '|' + (alpha || 1) + '|' + (opt || '');
      if (mats[k]) return mats[k];
      var m = new B.StandardMaterial('m' + k, scene);
      m.diffuseColor = C3.FromHexString(hex); m.specularColor = new C3(0.06, 0.06, 0.06);
      m.emissiveColor = C3.FromHexString(hex).scale(glowK || 0.08);
      if (alpha) m.alpha = alpha;
      if (opt === 'soft') {
        m.emissiveFresnelParameters = new B.FresnelParameters(); m.emissiveFresnelParameters.leftColor = new C3(0.36, 0.34, 0.32);
        m.emissiveFresnelParameters.rightColor = C3.FromHexString(hex).scale(0.1); m.emissiveFresnelParameters.power = 2.2; m.emissiveFresnelParameters.bias = 0.1;
      }
      if (opt === 'flat') { m.disableLighting = true; m.emissiveColor = C3.FromHexString(hex); m.backFaceCulling = false; }
      return (mats[k] = m);
    }
    function caster(m) { shadows.addShadowCaster(m); return m; }
    var protos = {};
    function proto(name, mesh, m, cast) { mesh.material = m; mesh.position.y = -80; mesh.isPickable = false; mesh.receiveShadows = true; if (cast) caster(mesh); protos[name] = mesh; return mesh; }
    function inst(name, x, y, z, parent) { var m = protos[name].createInstance(name); m.position.set(x || 0, y || 0, z || 0); m.isPickable = false; if (parent) m.parent = parent; return m; }
    function sph(name, d, hex, glow, opt, seg) { var m = MB.CreateSphere(name, { diameter: d, segments: seg || 16 }, scene); m.material = mat(hex, glow, 1, opt); m.isPickable = false; return m; }
    function starMesh(name, r) {   // 별 모양(뾰족 다섯)
      var m = new B.Mesh(name, scene), pos = [0, 0, 0], idx = [], nrm = [0, 0, -1];
      for (var i = 0; i < 10; i++) { var a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; pos.push(Math.cos(a) * rr, Math.sin(a) * rr, 0); nrm.push(0, 0, -1); }
      for (var j = 0; j < 10; j++) idx.push(0, 1 + j, 1 + (j + 1) % 10);
      var vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.applyToMesh(m); m.isPickable = false;
      return m;
    }
    function hash(a, b) { var h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); }

    /* ───────── 경기장: 타일 바닥 · 하얀 울타리 · 풍선 · 가장자리를 휘감는 레일 · 응원하는 관객 ───────── */
    var AR = R.CFG.arenaR;
    (function floor() {
      var t = new B.DynamicTexture('tiles', { width: 1024, height: 1024 }, scene, true), c = t.getContext(), W = 1024, cx = W / 2;
      c.fillStyle = PAL.tiles[0]; c.fillRect(0, 0, W, W);
      var bands = [[0, 70], [70, 150], [150, 230], [230, 315], [315, 400], [400, 470], [470, 512]];
      bands.forEach(function (bd, bi) {
        var segs = bi === 0 ? 1 : Math.round(bd[1] / 22) * 2;
        for (var s = 0; s < segs; s++) {
          var a0 = s / segs * Math.PI * 2, a1 = (s + 1) / segs * Math.PI * 2;
          c.fillStyle = bi === 6 ? '#ffc4d2' : PAL.tiles[(s + bi) % 2 === 0 ? 0 : 1 + (bi % 4)];
          c.beginPath(); c.arc(cx, cx, bd[1], a0, a1); c.arc(cx, cx, bd[0], a1, a0, true); c.closePath(); c.fill();
          c.strokeStyle = PAL.grout; c.lineWidth = 5; c.stroke();
        }
      });
      // 가운데: 물결 무늬 원 + 별
      c.fillStyle = '#bfe9ff'; c.beginPath(); c.arc(cx, cx, 66, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 7; c.lineCap = 'round';
      [-18, 0, 18].forEach(function (dy) { c.beginPath(); for (var x = -44; x <= 44; x += 4) c.lineTo(cx + x, cx + dy + Math.sin(x / 8) * 6); c.stroke(); });
      t.update();
      var top = MB.CreateDisc('floor', { radius: AR + 0.9, tessellation: 96 }, scene); top.rotation.x = Math.PI / 2; top.position.y = 0;
      var fm = new B.StandardMaterial('floorM', scene); fm.diffuseTexture = t; fm.specularColor = new C3(0.05, 0.05, 0.05); fm.emissiveColor = new C3(0.06, 0.05, 0.07);
      top.material = fm; top.receiveShadows = true; top.isPickable = false;
      var side = MB.CreateCylinder('floorSide', { height: 0.6, diameter: (AR + 0.9) * 2, tessellation: 96 }, scene); side.position.y = -0.31; side.material = mat(PAL.rimSide, 0.18); side.receiveShadows = true;
      var rim = MB.CreateTorus('rim', { diameter: (AR + 0.9) * 2, thickness: 0.45, tessellation: 96 }, scene); rim.position.y = 0.02; rim.material = mat(PAL.rim, 0.3, 1, 'soft'); rim.receiveShadows = true;
      // 바깥 잔디 · 산책길
      var g = MB.CreateDisc('grass', { radius: 90, tessellation: 64 }, scene); g.rotation.x = Math.PI / 2; g.position.y = -0.62; g.material = mat(PAL.grass, 0.2); g.receiveShadows = true;
      var pth = MB.CreateTorus('walk', { diameter: 46, thickness: 4.5, tessellation: 80 }, scene); pth.scaling.y = 0.02; pth.position.y = -0.6; pth.material = mat(PAL.path, 0.2); pth.receiveShadows = true;
    })();
    // 모양 원본
    proto('post', MB.CreateCylinder('po', { height: 1.0, diameter: 0.16, tessellation: 8 }, scene), mat(PAL.post, 0.3), true);
    proto('cap', MB.CreateSphere('pc', { diameter: 0.26, segments: 8 }, scene), mat(PAL.fence, 0.3));
    PAL.balloons.forEach(function (c, i) { var bm = MB.CreateSphere('bl', { diameter: 0.85, segments: 12 }, scene); bm.scaling.y = 1.15; bm.bakeCurrentTransformIntoVertices(); proto('balloon' + i, bm, mat(c, 0.3, 1, 'soft'), true); });
    proto('string', MB.CreateCylinder('bs', { height: 1.6, diameter: 0.025 }, scene), mat('#ffffff', 0.5));
    proto('tie', MB.CreateBox('tie', { width: 1.1, height: 0.1, depth: 0.22 }, scene), mat(PAL.tie), true);
    proto('support', MB.CreateCylinder('sp', { height: 1, diameter: 0.16, tessellation: 8 }, scene), mat('#ffffff', 0.25), true);
    proto('trunk', MB.CreateCylinder('tk', { height: 1.2, diameterTop: 0.35, diameterBottom: 0.5, tessellation: 10 }, scene), mat(PAL.trunk), true);
    proto('crownA', MB.CreateSphere('ca', { diameter: 2.2, segments: 12 }, scene), mat(PAL.leafA, 0.12, 1, 'soft'), true);
    proto('crownB', MB.CreateSphere('cb', { diameter: 1.5, segments: 12 }, scene), mat(PAL.leafB, 0.12, 1, 'soft'), true);
    PAL.crowd.forEach(function (c, i) { var cb = MB.CreateSphere('cr', { diameter: 1, segments: 12 }, scene); cb.scaling.set(0.85, 1.05, 0.85); cb.bakeCurrentTransformIntoVertices(); proto('crowd' + i, cb, mat(c, 0.2, 1, 'soft'), true); });
    proto('dot', MB.CreateSphere('dt', { diameter: 0.12, segments: 6 }, scene), mat(PAL.ink, 0.1));
    proto('flower0', MB.CreateSphere('f0', { diameter: 0.3, segments: 6 }, scene), mat('#ff9ad5', 0.35));
    proto('flower1', MB.CreateSphere('f1', { diameter: 0.3, segments: 6 }, scene), mat('#ffd166', 0.35));
    proto('flower2', MB.CreateSphere('f2', { diameter: 0.3, segments: 6 }, scene), mat('#ffffff', 0.35));

    // 하얀 울타리 + 풍선 묶음
    var balloons = [];
    (function fence() {
      var r = AR + 0.55, n = 56;
      for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; inst('post', Math.sin(a) * r, 0.5, Math.cos(a) * r); inst('cap', Math.sin(a) * r, 1.02, Math.cos(a) * r); }
      [0.4, 0.8].forEach(function (y) { var bar = MB.CreateTorus('bar', { diameter: r * 2, thickness: 0.08, tessellation: 96 }, scene); bar.position.y = y; bar.material = mat(PAL.fence, 0.3); bar.isPickable = false; });
      for (var k = 0; k < 10; k++) {
        var a2 = (k + 0.5) / 10 * Math.PI * 2, n2 = new B.TransformNode('bal', scene);
        n2.position.set(Math.sin(a2) * r, 1.0, Math.cos(a2) * r);
        for (var j = 0; j < 3; j++) {
          var bx = (j - 1) * 0.42, bh = 2.4 + (j % 2) * 0.45;
          inst('balloon' + ((k + j) % 6), bx, bh, 0, n2); var s = inst('string', bx * 0.5, bh * 0.5 - 0.1, 0, n2); s.rotation.z = -bx * 0.25;
        }
        balloons.push({ n: n2, ph: k * 1.7 });
      }
    })();
    // 가장자리를 휘감는 나무 레일(출렁출렁 높이가 바뀌는 코스터 길) + 작은 열차
    var railPath = [], RR = AR + 3.2;
    function railAt(a) { return new V3(Math.sin(a) * RR, 1.6 + 1.1 * Math.sin(a * 3) + 0.5 * Math.sin(a * 7), Math.cos(a) * RR); }
    (function rails() {
      for (var i = 0; i <= 180; i++) railPath.push(railAt(i / 180 * Math.PI * 2));
      [-0.36, 0.36].forEach(function (off) {
        var p = railPath.map(function (v) { var d = Math.hypot(v.x, v.z); return new V3(v.x / d * (d + off), v.y + 0.2, v.z / d * (d + off)); });
        var tb = MB.CreateTube('rail', { path: p, radius: 0.09, tessellation: 8 }, scene); tb.material = mat(PAL.rail, 0.25, 1, 'soft'); tb.isPickable = false; caster(tb);
      });
      for (var j = 0; j < 120; j++) {
        var a = j / 120 * Math.PI * 2, v = railAt(a), t = inst('tie', v.x, v.y + 0.1, v.z); t.rotation.y = a + Math.PI / 2;
        if (j % 5 === 0) { var s = inst('support', v.x, v.y / 2, v.z); s.scaling.y = v.y; }
      }
      // 레일이 한 바퀴 크게 도는 곳(장식)
      var loop = MB.CreateTorus('loop', { diameter: 5.2, thickness: 0.18, tessellation: 48 }, scene); var la = Math.PI * 0.35, lv = railAt(la);
      loop.position.set(lv.x * 1.08, lv.y + 2.6, lv.z * 1.08); loop.rotation.set(Math.PI / 2, la, 0); loop.material = mat(PAL.rail, 0.25, 1, 'soft'); caster(loop);
    })();
    var train = [];
    (function miniTrain() {
      for (var i = 0; i < 3; i++) {
        var n = new B.TransformNode('tr', scene), body = MB.CreateCapsule('tb', { height: 1.3, radius: 0.42, tessellation: 12 }, scene);
        body.parent = n; body.rotation.x = Math.PI / 2; body.position.y = 0.55; body.scaling.set(1, 0.8, 1); body.material = mat(PAL.cars[i % 3], 0.15, 1, 'soft'); caster(body);
        var hd = sph('rider', 0.4, PAL.skin, 0.2); hd.parent = n; hd.position.y = 1.0;
        train.push(n);
      }
    })();
    // 관객: 동글동글한 사람들이 울타리 밖에서 통통 뛰며 응원
    var crowd = [], cheer = 0;
    (function people() {
      for (var i = 0; i < 64; i++) {
        var a = (i + hash(i, 3) * 0.6) / 64 * Math.PI * 2, r = AR + 5.6 + hash(i, 9) * 3.2;
        if (Math.abs(Math.sin(a - Math.PI * 0.35)) < 0.08) continue;
        var n = new B.TransformNode('cw', scene); n.position.set(Math.sin(a) * r, -0.6, Math.cos(a) * r); n.rotation.y = a + Math.PI;
        var s = 0.9 + hash(i, 5) * 0.5; n.scaling.setAll(s);
        inst('crowd' + (i % 6), 0, 0.55, 0, n); inst('dot', 0.15, 0.75, 0.38, n); inst('dot', -0.15, 0.75, 0.38, n);
        crowd.push({ n: n, ph: hash(i, 11) * 6, y0: -0.6, sp: 6 + hash(i, 13) * 4 });
      }
    })();
    // 바깥 나무 · 꽃 · 먼 관람차
    (function outside() {
      for (var i = 0; i < 70; i++) {
        var a = hash(i, 21) * Math.PI * 2, r = 27 + hash(i, 23) * 26, n = new B.TransformNode('tree', scene);
        n.position.set(Math.sin(a) * r, -0.6, Math.cos(a) * r); var s = 0.8 + hash(i, 25) * 0.8; n.scaling.setAll(s);
        inst('trunk', 0, 0.6, 0, n); inst('crownA', 0, 2.0, 0, n); inst('crownB', 0.3, 3.0, -0.1, n);
      }
      for (var j = 0; j < 90; j++) { var a2 = hash(j, 31) * Math.PI * 2, r2 = 24 + hash(j, 33) * 20; inst('flower' + (j % 3), Math.sin(a2) * r2, -0.5, Math.cos(a2) * r2); }
      var wheel = new B.TransformNode('wheel', scene); wheel.position.set(30, 11, 34); wheel.rotation.y = -Math.PI / 4;
      var rimW = MB.CreateTorus('wrim', { diameter: 20, thickness: 0.6, tessellation: 48 }, scene); rimW.parent = wheel; rimW.rotation.x = Math.PI / 2; rimW.material = mat('#ffb3c7', 0.35);
      for (var s2 = 0; s2 < 10; s2++) { var an = s2 * Math.PI / 5, cab = sph('cab', 1.8, PAL.balloons[s2 % 6], 0.3, null, 10); cab.parent = wheel; cab.position.set(Math.sin(an) * 10, Math.cos(an) * 10, 0); }
      [-1, 1].forEach(function (sd) { var l = MB.CreateCylinder('leg', { height: 14, diameter: 0.6 }, scene); l.parent = wheel; l.position.set(sd * 3, -5, 0); l.rotation.z = -sd * 0.22; l.material = mat('#ffffff', 0.3); });
      outsideWheel = wheel;
    })();
    var outsideWheel;
    // 움직이지 않는 장식은 위치 계산을 굳힌다(매 프레임 계산 안 함)
    scene.meshes.forEach(function (m) { if (/^(post|cap|tie|support|trunk|crownA|crownB|flower\d|rail|loop|bar|floor|floorSide|rim|grass|walk)$/.test(m.name)) m.freezeWorldMatrix(); });

    /* ───────── 캐릭터: 동글동글 꼬마 + 물통 가방 + 물총 ───────── */
    function makeChar(p) {
      var root = new B.TransformNode('ch' + p.i, scene), body = new B.TransformNode('chb', scene); body.parent = root; root.scaling.setAll(1.22);
      var dark = C3.FromHexString(p.color).scale(0.78).toHexString();
      var torso = MB.CreateCapsule('torso', { height: 0.95, radius: 0.34, tessellation: 14 }, scene); torso.parent = body; torso.position.y = 0.58; torso.material = mat(p.color, 0.18, 1, 'soft'); caster(torso);
      var head = sph('head', 0.84, PAL.skin, 0.2, 'soft', 18); head.parent = body; head.position.y = 1.32; caster(head);
      var hair = MB.CreateSphere('hair', { diameter: 0.9, segments: 16, slice: 0.5 }, scene); hair.parent = body; hair.position.y = 1.38; hair.rotation.x = -0.25; hair.material = mat(dark, 0.18, 1, 'soft');
      [-1, 1].forEach(function (sd) {
        var e = sph('eye', 0.12, PAL.ink, 0.1, null, 8); e.parent = body; e.position.set(sd * 0.16, 1.32, 0.38); e.scaling.y = 1.3;
        var ch = sph('cheek', 0.13, '#ffb3c8', 0.4, null, 8); ch.parent = body; ch.position.set(sd * 0.28, 1.2, 0.33); ch.scaling.z = 0.4;
        var ft = sph('foot', 0.26, dark, 0.15, null, 8); ft.parent = body; ft.position.set(sd * 0.15, 0.1, 0.04); ft.scaling.z = 1.3;
      });
      var tank = MB.CreateCapsule('tank', { height: 0.62, radius: 0.19, tessellation: 12 }, scene); tank.parent = body; tank.position.set(0, 0.8, -0.34); tank.material = mat('#8fdcff', 0.3, 1, 'soft');
      var gun = new B.TransformNode('gun', scene); gun.parent = body; gun.position.set(0.36, 0.72, 0.28);
      var gb = MB.CreateBox('gb', { width: 0.16, height: 0.18, depth: 0.42 }, scene); gb.parent = gun; gb.material = mat('#ffd166', 0.25, 1, 'soft');
      var gn = MB.CreateCylinder('gn', { height: 0.22, diameter: 0.1, tessellation: 8 }, scene); gn.parent = gun; gn.rotation.x = Math.PI / 2; gn.position.z = 0.3; gn.material = mat('#5fb8f0', 0.3);
      var ring = null;
      if (p.me) {
        ring = MB.CreateTorus('mering', { diameter: 1.3, thickness: 0.09, tessellation: 32 }, scene); ring.parent = root; ring.position.y = 0.05; ring.material = mat(p.color, 0.6, 0.9, 'flat');
      }
      var el = document.createElement('div'); el.className = 'rd-tag' + (p.me ? ' me' : ''); el.style.setProperty('--pc', p.color);
      el.innerHTML = '<span class="rd-tn">' + esc(p.me ? '나' : p.name) + '</span><span class="rd-th"><i></i></span><span class="rd-say"></span>';
      labelsEl.appendChild(el);
      return { p: p, root: root, body: body, gun: gun, ring: ring, el: el, hpEl: el.querySelector('.rd-th i'), sayEl: el.querySelector('.rd-say'), kick: 0, roll: 0, lastHp: -1, said: '', bob: Math.random() * 6 };
    }
    var chars = st.players.map(makeChar);

    /* ───────── 롤롤이: 폭주 코스터 앞차 머리(큰 눈 · 볼터치 · 화난 눈썹 · 전조등 볼) + 따라오는 객차 셋 + 레일 팔 ───────── */
    var bossMats = [];
    function bmat(hex, glow, opt) { var m = mat(hex, glow, 1, opt).clone('b' + hex + bossMats.length); bossMats.push({ m: m, base: m.emissiveColor.clone() }); return m; }
    var bossN = new B.TransformNode('boss', scene), bossJ = new B.TransformNode('bossJ', scene), bossS = new B.TransformNode('bossS', scene);
    bossJ.parent = bossN; bossS.parent = bossJ; bossJ.position.y = 1.4; bossS.position.y = -1.4;   // 공중제비는 몸 가운데를 축으로, 찌그러짐은 바닥을 축으로
    var BP = {};
    (function bossBody() {
      var shellM = bmat(PAL.boss, 0.14, 'soft');
      var shell = MB.CreateCapsule('shell', { height: 3.4, radius: 1.28, tessellation: 22, capSubdivisions: 10 }, scene); shell.parent = bossS; shell.rotation.x = Math.PI / 2; shell.scaling.set(1.12, 0.9, 1); shell.position.y = 1.4; shell.material = shellM; caster(shell);
      BP.shellM = shellM;
      var band = MB.CreateTorus('band', { diameter: 2.5, thickness: 0.28, tessellation: 32 }, scene); band.parent = bossS; band.scaling.set(1.15, 1, 1.42); band.position.y = 1.05; band.material = bmat(PAL.bossTrim, 0.25);
      var seat = sph('seat', 1.9, '#7a5a96', 0.12, null, 16); seat.parent = bossS; seat.scaling.set(0.95, 0.28, 0.85); seat.position.set(0, 2.42, -0.35); seat.material = bmat('#7a5a96', 0.12);
      var bar = MB.CreateTorus('sbar', { diameter: 1.3, thickness: 0.13, tessellation: 24 }, scene); bar.parent = bossS; bar.rotation.x = Math.PI / 2; bar.scaling.set(1, 1, 0.75); bar.position.set(0, 2.62, 0.25); bar.material = bmat('#ffd166', 0.3, 'soft');
      // 눈
      BP.eyes = []; BP.pupils = []; BP.swirls = [];
      var swirlTex = new B.DynamicTexture('swirl', { width: 128, height: 128 }, scene, true), sc2 = swirlTex.getContext();
      sc2.fillStyle = '#ffffff'; sc2.fillRect(0, 0, 128, 128); sc2.strokeStyle = PAL.ink; sc2.lineWidth = 9; sc2.lineCap = 'round'; sc2.beginPath();
      for (var a = 0; a < Math.PI * 6; a += 0.1) { var rr = 4 + a * 3; sc2.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); }
      sc2.stroke(); swirlTex.update();
      var swM = new B.StandardMaterial('swM', scene); swM.diffuseTexture = swirlTex; swM.emissiveColor = new C3(0.6, 0.6, 0.6); swM.backFaceCulling = false;
      // 얼굴: 위에서 내려다보는 카메라 쪽으로 살짝 들어 올린다
      var face = new B.TransformNode('face', scene); face.parent = bossS; face.position.set(0, 1.4, 0); face.rotation.x = -0.32; BP.face = face;
      [-1, 1].forEach(function (sd) {
        var w = sph('ew', 0.92, '#ffffff', 0.55, null, 20); w.parent = face; w.position.set(sd * 0.52, 0.34, 1.36); w.scaling.set(1, 1.12, 0.55); w.material = bmat('#ffffff', 0.55);
        var pu = new B.TransformNode('pu', scene); pu.parent = face; pu.position.set(sd * 0.52, 0.3, 1.58);
        var pd = sph('pd', 0.55, PAL.ink, 0.1, null, 16); pd.parent = pu; pd.scaling.set(1, 1.15, 0.5);
        var sp1 = sph('sp1', 0.18, '#ffffff', 0, 'flat', 8); sp1.parent = pu; sp1.position.set(-0.1, 0.12, 0.12);
        var sp2 = sph('sp2', 0.09, '#ffffff', 0, 'flat', 6); sp2.parent = pu; sp2.position.set(0.1, -0.08, 0.13);
        var swd = MB.CreateDisc('swd', { radius: 0.36, tessellation: 24 }, scene); swd.parent = face; swd.position.set(sd * 0.52, 0.34, 1.64); swd.rotation.y = Math.PI; swd.material = swM; swd.setEnabled(false);
        var brow = MB.CreateCapsule('brow', { height: 0.8, radius: 0.1, tessellation: 8 }, scene); brow.parent = face; brow.position.set(sd * 0.52, 0.86, 1.3); brow.rotation.set(0.35, 0, Math.PI / 2 + sd * 0.42); brow.material = bmat('#5a3f5c', 0.1);
        var blush = MB.CreateDisc('blush', { radius: 0.28, tessellation: 20 }, scene); blush.parent = face; blush.position.set(sd * 0.98, -0.06, 1.2); blush.rotation.y = Math.PI + sd * 0.7; blush.material = bmat(PAL.blush, 0.6, 'flat');
        var lamp = sph('lamp', 0.46, PAL.light, 0, 'flat', 14); lamp.parent = bossS; lamp.position.set(sd * 0.98, 0.82, 1.32); lamp.material = bmat(PAL.light, 1, 'flat');
        var lr = MB.CreateTorus('lr', { diameter: 0.5, thickness: 0.09, tessellation: 16 }, scene); lr.parent = bossS; lr.position.set(sd * 0.98, 0.82, 1.34); lr.rotation.x = Math.PI / 2; lr.material = bmat(PAL.bossTrim, 0.3);
        BP.eyes.push(w); BP.pupils.push(pu); BP.swirls.push(swd); (BP.brows = BP.brows || []).push(brow); (BP.blush = BP.blush || []).push(blush);
      });
      var mouth = sph('mouth', 0.62, '#5a3050', 0.1, null, 14); mouth.parent = face; mouth.position.set(0, -0.3, 1.55); mouth.scaling.set(1, 0.42, 0.45); mouth.material = bmat('#5a3050', 0.1);
      var tongue = sph('tongue', 0.3, '#ff8fa3', 0.3, null, 10); tongue.parent = mouth; tongue.position.set(0, -0.18, 0.1); tongue.scaling.set(1, 0.8, 0.8);
      BP.mouth = mouth;
      // 바퀴
      BP.wheels = [];
      [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (w) {
        var n = new B.TransformNode('wh', scene); n.parent = bossS; n.position.set(w[0] * 1.3, 0.48, w[1] * 1.0);
        var tire = MB.CreateCylinder('tire', { height: 0.36, diameter: 0.98, tessellation: 20 }, scene); tire.parent = n; tire.rotation.z = Math.PI / 2; tire.material = bmat(PAL.wheel, 0.12); caster(tire);
        var hub = sph('hub', 0.38, PAL.hub, 0.3, null, 10); hub.parent = n; hub.position.x = w[0] * 0.18; hub.scaling.x = 0.5;
        BP.wheels.push(n);
      });
      // 굴뚝(김이 나오는 곳)
      var chim = MB.CreateCylinder('chim', { height: 0.55, diameterTop: 0.55, diameterBottom: 0.42, tessellation: 14 }, scene); chim.parent = bossS; chim.position.set(0, 2.6, -1.25); chim.material = bmat(PAL.bossTrim, 0.25);
      BP.chim = chim;
      // 레일 팔: 굽은 레일 한 토막 + 침목 + 동그란 손
      BP.arms = [];
      [-1, 1].forEach(function (sd) {
        var pv = new B.TransformNode('arm', scene); pv.parent = bossS; pv.position.set(sd * 1.42, 1.4, 0.3);
        var path = [];
        for (var i = 0; i <= 12; i++) { var s = i / 12; path.push(new V3(sd * (0.15 + 1.35 * Math.sin(s * Math.PI / 2)), -0.35 * s + 0.25 * Math.sin(s * Math.PI), 1.25 * (1 - Math.cos(s * Math.PI / 2)))); }
        [-0.13, 0.13].forEach(function (off) {
          var p2 = path.map(function (v) { return new V3(v.x, v.y + off, v.z); });
          var tb = MB.CreateTube('armr', { path: p2, radius: 0.075, tessellation: 8 }, scene); tb.parent = pv; tb.material = bmat(PAL.rail, 0.25, 'soft'); caster(tb);
        });
        for (var k = 1; k < 12; k += 2) { var tt = MB.CreateBox('at', { width: 0.12, height: 0.36, depth: 0.12 }, scene); tt.parent = pv; tt.position.copyFrom(path[k]); tt.material = bmat(PAL.tie, 0.12); }
        var hand = sph('hand', 0.5, PAL.bossTrim, 0.3, 'soft', 12); hand.parent = pv; hand.position.copyFrom(path[12]); hand.material = bmat(PAL.bossTrim, 0.3, 'soft'); caster(hand);
        BP.arms.push(pv);
      });
      // 약점 톱니 (2단계에 등 뒤에서 빛남)
      var gear = new B.TransformNode('gear', scene); gear.parent = bossS; gear.position.set(0, 2.05, -1.78);
      var gm = bmat(PAL.gear, 0.9, 'flat');
      var gr = MB.CreateTorus('gr', { diameter: 0.95, thickness: 0.26, tessellation: 24 }, scene); gr.parent = gear; gr.rotation.x = Math.PI / 2; gr.material = gm;
      for (var g = 0; g < 8; g++) { var tooth = MB.CreateBox('gt', { width: 0.22, height: 0.26, depth: 0.2 }, scene); tooth.parent = gear; var ga2 = g * Math.PI / 4; tooth.position.set(Math.cos(ga2) * 0.6, Math.sin(ga2) * 0.6, 0); tooth.rotation.z = ga2; tooth.material = gm; }
      var gc = sph('gc', 0.34, '#fff6c2', 0, 'flat', 10); gc.parent = gear;
      var halo = MB.CreateDisc('halo', { radius: 1.1, tessellation: 32 }, scene); halo.parent = gear; halo.position.z = -0.05; halo.rotation.y = Math.PI;
      var hm = new B.StandardMaterial('haloM', scene); hm.disableLighting = true; hm.emissiveColor = C3.FromHexString('#ffe27a'); hm.alpha = 0.35; hm.backFaceCulling = false; halo.material = hm;
      gear.setEnabled(false); BP.gear = gear; BP.halo = halo;
      // 기절 별
      BP.stars = new B.TransformNode('dz', scene); BP.stars.parent = bossS; BP.stars.position.y = 3.3;
      for (var s3 = 0; s3 < 4; s3++) {
        var star = starMesh('dzs', 0.42); star.parent = BP.stars; var an2 = s3 * Math.PI / 2; star.position.set(Math.cos(an2) * 1.3, 0, Math.sin(an2) * 1.3);
        star.billboardMode = B.Mesh.BILLBOARDMODE_ALL; star.material = mat(s3 % 2 ? '#ffffff' : PAL.spark, 0, 1, 'flat');
      }
      BP.stars.setEnabled(false);
    })();
    // 따라오는 객차 셋 (꼬리처럼 머리가 지나간 길을 따라간다)
    var cars = PAL.cars.map(function (hex, i) {
      var n = new B.TransformNode('car' + i, scene), s = new B.TransformNode('cars', scene); s.parent = n;
      var sh = MB.CreateCapsule('cs', { height: 2.5, radius: 0.98, tessellation: 18 }, scene); sh.parent = s; sh.rotation.x = Math.PI / 2; sh.scaling.set(1.05, 0.82, 1); sh.position.y = 1.05; sh.material = bmat(hex, 0.15, 'soft'); caster(sh);
      var bd = MB.CreateTorus('cb', { diameter: 1.95, thickness: 0.22, tessellation: 28 }, scene); bd.parent = s; bd.scaling.set(1.08, 1, 1.32); bd.position.y = 0.85; bd.material = bmat(PAL.bossTrim, 0.25);
      var se = sph('cse', 1.4, '#7a5a96', 0.12, null, 14); se.parent = s; se.scaling.set(0.95, 0.28, 0.85); se.position.y = 1.86;
      [[-1, 0.7], [1, 0.7], [-1, -0.7], [1, -0.7]].forEach(function (w) { var t = MB.CreateCylinder('ct', { height: 0.3, diameter: 0.72, tessellation: 16 }, scene); t.parent = s; t.rotation.z = Math.PI / 2; t.position.set(w[0] * 1.0, 0.36, w[1]); t.material = mat(PAL.wheel, 0.12); });
      var cp = sph('cpl', 0.4, PAL.wheel, 0.12, null, 10); cp.parent = s; cp.position.set(0, 0.6, 1.35);
      return { n: n, s: s, sq: 0 };
    });
    var trail = [];
    (function () { for (var i = 0; i < 80; i++) trail.push({ x: boss.x - Math.sin(boss.face) * i * 0.15, z: boss.z - Math.cos(boss.face) * i * 0.15 }); })();
    function trailAt(dist) {
      var acc = 0, prev = { x: bossN.position.x, z: bossN.position.z };
      for (var i = 0; i < trail.length; i++) {
        var p = trail[i], d = Math.hypot(p.x - prev.x, p.z - prev.z);
        if (acc + d >= dist) { var k = (dist - acc) / (d || 1); return { x: prev.x + (p.x - prev.x) * k, z: prev.z + (p.z - prev.z) * k }; }
        acc += d; prev = p;
      }
      return prev;
    }

    /* ───────── 고장 정령 (2단계에 롤롤이가 부르는 꼬마 괴물) ───────── */
    var minionMeshes = {};
    function makeMinion(m) {
      var n = new B.TransformNode('mn', scene), s = new B.TransformNode('mns', scene); s.parent = n; n.scaling.setAll(1.35);
      var b = sph('mb', 1.05, PAL.minion, 0.38, 'soft', 14); b.parent = s; b.position.y = 0.5; b.scaling.set(1, 0.85, 1); caster(b);
      var e = sph('me', 0.46, '#ffffff', 0.5, null, 12); e.parent = s; e.position.set(0, 0.6, 0.38); e.scaling.z = 0.5;
      var pu = sph('mp', 0.22, PAL.ink, 0.1, null, 8); pu.parent = s; pu.position.set(0, 0.6, 0.5);
      var an = MB.CreateCylinder('ma', { height: 0.45, diameter: 0.05 }, scene); an.parent = s; an.position.y = 1.15; an.material = mat(PAL.minion2, 0.2);
      var sp = sph('msp', 0.22, PAL.spark, 0, 'flat', 8); sp.parent = s; sp.position.y = 1.42;
      n.position.set(m.x, 0, m.z); s.scaling.setAll(0.01);
      minionMeshes[m.uid] = { n: n, s: s, spark: sp, born: 0, hit: 0 };
    }

    /* ───────── 바닥 공격 범위: 연한 빨강 바탕 + 진한 테두리 + 차오르는 속 ───────── */
    var teleBase = mat(PAL.tele, 0, 0.2, 'flat'), teleFill = mat(PAL.tele, 0, 0.42, 'flat'), teleEdge = mat(PAL.teleEdge, 0, 0.9, 'flat'), teleFlash = mat('#ffffff', 0, 0.75, 'flat');
    [teleBase, teleFill, teleEdge, teleFlash].forEach(function (m, i) { m.zOffset = -1 - i; m.disableDepthWrite = true; });
    function fan(spread, segs, r0) {
      var m = new B.Mesh('fan', scene), pos = [], idx = [], nrm = [], full = spread >= Math.PI * 2 - 0.01;
      var n = segs;
      if (r0) {
        for (var i = 0; i <= n; i++) { var a = -spread / 2 + spread * i / n; pos.push(Math.sin(a) * r0, 0, Math.cos(a) * r0, Math.sin(a), 0, Math.cos(a)); nrm.push(0, 1, 0, 0, 1, 0); }
        for (var j = 0; j < n; j++) { var b = j * 2; idx.push(b, b + 1, b + 3, b, b + 3, b + 2); }
      } else {
        pos.push(0, 0, 0); nrm.push(0, 1, 0);
        for (var k = 0; k <= n; k++) { var a2 = -spread / 2 + spread * k / n; pos.push(Math.sin(a2), 0, Math.cos(a2)); nrm.push(0, 1, 0); }
        for (var l = 1; l <= n; l++) idx.push(0, l, l + 1);
        if (full) { /* 닫힌 원 */ }
      }
      var vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.applyToMesh(m, true);
      m.isPickable = false;
      return m;
    }
    function strip(points, closed, w) {
      var m = new B.Mesh('edge', scene), pos = [], idx = [], nrm = [], n = points.length;
      for (var i = 0; i < n; i++) {
        var a = points[(i - 1 + n) % n], b = points[i], c = points[(i + 1) % n];
        if (!closed && i === 0) a = b; if (!closed && i === n - 1) c = b;
        var tx = c[0] - a[0], tz = c[1] - a[1], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl * w / 2, nz = tx / tl * w / 2;
        pos.push(b[0] + nx, 0, b[1] + nz, b[0] - nx, 0, b[1] - nz); nrm.push(0, 1, 0, 0, 1, 0);
      }
      var segs = closed ? n : n - 1;
      for (var j = 0; j < segs; j++) { var p = j * 2, q2 = ((j + 1) % n) * 2; idx.push(p, q2, q2 + 1, p, q2 + 1, p + 1); }
      var vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.applyToMesh(m);
      m.isPickable = false;
      return m;
    }
    function circlePts(r, n) { var out = []; for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; out.push([Math.sin(a) * r, Math.cos(a) * r]); } return out; }
    var teles = {};
    function makeTele(t) {
      var g = { t: t, nodes: [], root: new B.TransformNode('tele', scene) }, root = g.root;
      root.position.set(t.x, 0, t.z); root.rotation.y = t.ang || 0;
      function add(m, y, mt) { m.parent = root; m.position.y = y; m.material = mt; g.nodes.push(m); return m; }
      if (t.shape === 'line') {
        g.base = add(MB.CreateGround('tb', { width: 1, height: 1 }, scene), 0.03, teleBase); g.base.scaling.set(t.width, 1, t.len); g.base.position.z = t.len / 2;
        g.fill = add(MB.CreateGround('tf', { width: 1, height: 1 }, scene), 0.04, teleFill);
        add(strip([[-t.width / 2, 0], [t.width / 2, 0], [t.width / 2, t.len], [-t.width / 2, t.len]], true, 0.16), 0.05, teleEdge);
        // 화살표 줄무늬 (어느 쪽으로 오는지)
        for (var i = 1; i < t.len / 2.4; i++) { var ch = add(strip([[-t.width * 0.3, i * 2.4 - 0.5], [0, i * 2.4 + 0.3], [t.width * 0.3, i * 2.4 - 0.5]], false, 0.18), 0.05, teleEdge); ch.visibility = 0.5; }
      } else if (t.shape === 'circle') {
        g.base = add(fan(Math.PI * 2, 40), 0.03, teleBase); g.base.scaling.set(t.r, 1, t.r);
        g.fill = add(fan(Math.PI * 2, 40), 0.04, teleFill);
        add(strip(circlePts(t.r, 48), true, 0.16), 0.05, teleEdge);
      } else if (t.shape === 'cone') {
        g.base = add(fan(t.spread, 28), 0.03, teleBase); g.base.scaling.set(t.r, 1, t.r);
        g.fill = add(fan(t.spread, 28), 0.04, teleFill);
        var pts = [[0, 0]]; for (var k = 0; k <= 24; k++) { var a = -t.spread / 2 + t.spread * k / 24; pts.push([Math.sin(a) * t.r, Math.cos(a) * t.r]); }
        add(strip(pts, true, 0.16), 0.05, teleEdge);
      } else if (t.shape === 'donut') {
        g.base = add(fan(Math.PI * 2, 56, t.r0 / t.r1), 0.03, teleBase); g.base.scaling.set(t.r1, 1, t.r1);
        g.fill = add(fan(Math.PI * 2, 56, t.r0 / t.r1), 0.04, teleFill); g.fillMesh = g.fill;
        add(strip(circlePts(t.r1, 64), true, 0.18), 0.05, teleEdge); add(strip(circlePts(t.r0, 40), true, 0.2), 0.05, mat('#ffffff', 0, 0.9, 'flat'));
      }
      if (t.kind === 'stomp') {   // 하늘에서 떨어지는 커다란 바퀴
        var w = new B.TransformNode('fw', scene), tire = MB.CreateCylinder('fwt', { height: 0.9, diameter: 2.6, tessellation: 24 }, scene);
        tire.parent = w; tire.rotation.z = Math.PI / 2; tire.material = mat(PAL.wheel, 0.15); caster(tire);
        var hub = sph('fwh', 1.1, PAL.hub, 0.3, null, 12); hub.parent = w; hub.scaling.x = 0.95;
        w.position.set(t.x, 30, t.z); w.rotation.y = Math.random() * 3; g.wheel = w; g.nodes.push(w);
      }
      teles[t.id] = g;
      return g;
    }
    function updateTele(g) {
      var t = g.t, k = clamp((st.t - t.t0) / t.fill, 0, 1), soon = k > 0.82;
      if (t.shape === 'line') { g.fill.scaling.set(t.width, 1, Math.max(0.01, t.len * k)); g.fill.position.z = t.len * k / 2; }
      else if (t.shape === 'circle' || t.shape === 'cone') g.fill.scaling.set(Math.max(0.01, t.r * k), 1, Math.max(0.01, t.r * k));
      else if (t.shape === 'donut') { var rr = t.r0 + (t.r1 - t.r0) * k; g.fill.scaling.set(rr, 1, rr); setDonutInner(g.fill, t.r0 / rr); }
      g.fill.visibility = soon ? 0.7 + 0.3 * Math.sin(performance.now() / 30) : 1;
      if (g.wheel) { var wk = clamp((k - 0.68) / 0.32, 0, 1); g.wheel.position.y = 1.3 + 26 * (1 - wk * wk); g.wheel.rotation.x += 0.2; }
    }
    function setDonutInner(m, inner) {   // 도넛 속: 안쪽 반지름은 그대로 두고 바깥만 차오른다
      var pos = m.getVerticesData(B.VertexBuffer.PositionKind);
      for (var i = 0; i < pos.length; i += 6) { var d = Math.hypot(pos[i + 3], pos[i + 5]) || 1; pos[i] = pos[i + 3] / d * inner; pos[i + 2] = pos[i + 5] / d * inner; }
      m.updateVerticesData(B.VertexBuffer.PositionKind, pos);
    }
    function dropTele(id, slam) {
      var g = teles[id]; if (!g) return;
      delete teles[id];
      if (!slam) { if (g.wheel && !g.wheel.isDisposed()) g.wheel.dispose(); g.root.dispose(); return; }
      g.nodes.forEach(function (m) { if (m !== g.base && !m.isDisposed()) m.dispose(); });
      g.base.material = teleFlash; var t0 = performance.now();
      flashes.push({ m: g.root, base: g.base, t0: t0 });
    }
    var flashes = [];

    /* ───────── 쿼터뷰 카메라 · 흔들림 · 땅 위 커서 ───────── */
    var camT = new V3(me.x * 0.6 + boss.x * 0.4, 0, me.z * 0.6 + boss.z * 0.4), shake = 0, kickCam = 0, dist = DIST, zoomTo = 0, focusBoss = false;
    function placeCam(dt) {
      var fk = focusBoss ? 1 : 0.5, up = focusBoss ? 0 : framing.off, tx = me.x * (1 - fk) + bossN.position.x * fk + Math.sin(YAW) * up, tz = me.z * (1 - fk) + bossN.position.z * fk + Math.cos(YAW) * up, sep = Math.hypot(me.x - bossN.position.x, me.z - bossN.position.z);
      camT.x += (tx - camT.x) * Math.min(1, dt * 3.5); camT.z += (tz - camT.z) * Math.min(1, dt * 3.5);
      dist += ((zoomTo || DIST + framing.zoom + clamp(sep - 9, 0, 8) * 0.35 - kickCam * 1.2) - dist) * Math.min(1, dt * 2.5);
      var hd = dist * Math.cos(PITCH), h = dist * Math.sin(PITCH);
      var sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      cam.position.set(camT.x - Math.sin(YAW) * hd + sx, h + sy, camT.z - Math.cos(YAW) * hd - sx);
      cam.setTarget(new V3(camT.x + sx * 0.3, 0.8, camT.z - sx * 0.3));
    }
    // 화면 맞추기: 나와 보스(머리 끝)가 위 HUD · 아래 스킬 칸 사이 띠 안에 들어오게 — 화면 위치를 보고 조금씩 옮기고 물러난다
    var framing = { off: 0, zoom: 0 };
    function reframe(dt) {
      if (focusBoss || zoomTo) return;
      var H = canvas.clientHeight || 1, my = project(new V3(me.x, 0, me.z)).y / H, by = project(new V3(bossN.position.x, 3.3, bossN.position.z)).y / H;
      var top = 0.27, bot = 0.76, lowOut = my > bot, highOut = by < top;
      if (lowOut && highOut) framing.zoom = Math.min(10, framing.zoom + dt * 8);
      else if (my < bot - 0.08 && by > top + 0.08) framing.zoom = Math.max(0, framing.zoom - dt * 2);
      if (lowOut && !highOut) framing.off -= (my - bot) * 26 * dt;
      else if (highOut && !lowOut) framing.off += (top - by) * 26 * dt;
      else framing.off *= Math.max(0, 1 - dt * 0.4);
      framing.off = clamp(framing.off, -7, 7);
    }
    placeCam(1);
    var cursorN = new B.TransformNode('cursor', scene);
    var cr1 = MB.CreateTorus('cr1', { diameter: 1.2, thickness: 0.07, tessellation: 32 }, scene); cr1.parent = cursorN; cr1.position.y = 0.06; cr1.material = mat('#ffffff', 0, 0.9, 'flat'); cr1.isPickable = false;
    var cr2 = fan(Math.PI * 2, 24); cr2.parent = cursorN; cr2.position.y = 0.05; cr2.scaling.set(0.5, 1, 0.5); cr2.material = mat('#ffffff', 0, 0.25, 'flat');
    var crTicks = []; for (var ci = 0; ci < 4; ci++) { var tk = MB.CreateBox('ct', { width: 0.12, height: 0.04, depth: 0.32 }, scene); tk.parent = cursorN; var ca = ci * Math.PI / 2; tk.position.set(Math.sin(ca) * 0.85, 0.06, Math.cos(ca) * 0.85); tk.rotation.y = ca; tk.material = mat('#ffffff', 0, 0.95, 'flat'); crTicks.push(tk); }
    var mouse = { x: -1, y: -1, gx: me.x, gz: me.z + 4, in: false };
    function groundAt(cx, cy) {
      var ray = scene.createPickingRay(cx, cy, B.Matrix.Identity(), cam);
      if (Math.abs(ray.direction.y) < 1e-4) return null;
      var tt = -ray.origin.y / ray.direction.y; if (tt < 0) return null;
      return { x: ray.origin.x + ray.direction.x * tt, z: ray.origin.z + ray.direction.z * tt };
    }
    function project(v) {
      var w = engine.getRenderWidth(), h = engine.getRenderHeight();
      var p = V3.Project(v, B.Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(w, h)), k = canvas.clientWidth / w;
      return { x: p.x * k, y: p.y * k, ok: p.z > 0 && p.z < 1 };
    }

    /* ───────── 튀는 숫자(딜) · 큰 글자 · 알림 ───────── */
    var pops = [], popPool = [];
    function pop(x, y, z, text, cls, life) {
      var live = pops.filter(function (p) { return p.cls === cls; }).length;
      if (cls === 'party' && live > 18) return;
      var el = popPool.pop() || document.createElement('div');
      el.className = 'rd-pop ' + (cls || ''); el.textContent = text; el.style.opacity = '1';
      if (!el.parentNode) labelsEl.appendChild(el);
      var ox = (Math.random() - 0.5) * (cls === 'crit' ? 40 : 60), oy = -Math.random() * 18;
      pops.push({ el: el, p: new V3(x, y, z), t: 0, life: life || (cls === 'crit' ? 1.0 : 0.8), ox: ox, oy: oy, cls: cls, vx: (Math.random() - 0.5) * 50 });
    }
    function big(text, ms, cls) { var el = q('[data-big]'); el.innerHTML = text; el.className = 'rd-big on ' + (cls || ''); clearTimeout(big.t); big.t = setTimeout(function () { el.className = 'rd-big'; }, ms || 1100); }
    function callout(text, cls) { var el = q('[data-callout]'); el.textContent = text; el.className = 'rd-callout on ' + (cls || ''); clearTimeout(callout.t); callout.t = setTimeout(function () { el.className = 'rd-callout'; }, 1300); }
    function tip(text) { var el = q('[data-tip]'); el.textContent = text; el.className = 'rd-tip on'; clearTimeout(tip.t); tip.t = setTimeout(function () { el.className = 'rd-tip'; }, 1600); }
    function hurtFlash(k) { var el = q('[data-hurt]'); el.style.opacity = String(Math.min(1, k)); el.className = 'rd-hurt on'; clearTimeout(hurtFlash.t); hurtFlash.t = setTimeout(function () { el.className = 'rd-hurt'; el.style.opacity = '0'; }, 60); }   // 번쩍 뒤 0 으로 (CSS 가 천천히 사라지게)

    /* ───────── 입력: 왼쪽 클릭(누르고 있기) 걷기 · QWER 커서 쪽 · 오른쪽 클릭 / A 물총 · Space 구르기 ───────── */
    var hold = { move: false, shoot: false, keyA: false, moveT: 0 };
    function updateMouseGround() { if (mouse.x < 0) return; var g = groundAt(mouse.x, mouse.y); if (g) { mouse.gx = g.x; mouse.gz = g.z; } }
    on(canvas, 'pointermove', function (e) { var r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.in = true; });
    on(canvas, 'pointerleave', function () { mouse.in = false; });
    on(canvas, 'pointerdown', function (e) {
      var r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; updateMouseGround();
      try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* */ }
      if (st.phase !== 'fight' || paused) return;
      e.preventDefault();
      if (e.button === 2) { hold.shoot = true; shoot(); }
      else if (e.button === 0) { hold.move = true; moveOrder(true); }
    });
    on(window, 'pointerup', function (e) { if (e.button === 2) hold.shoot = false; if (e.button === 0) hold.move = false; });
    on(canvas, 'contextmenu', function (e) { e.preventDefault(); });
    on(window, 'blur', function () { hold.move = hold.shoot = hold.keyA = false; });
    function moveOrder(click) {
      if (me.down) return;
      R.order(st, 0, { type: 'move', x: mouse.gx, z: mouse.gz });
      if (click) { FX.ring(scene, new V3(mouse.gx, 0, mouse.gz), { size: 1.4, color: '#ffffff', dur: 0.3 }); cursorKick = 1; }
    }
    function shoot() { if (R.order(st, 0, { type: 'basic', x: mouse.gx, z: mouse.gz }) === 'ok') { /* 소리는 cast 이벤트에서 */ } }
    var cursorKick = 0;
    var KEYS = { KeyQ: 'dash', KeyW: 'bubble', KeyE: 'whirl', KeyR: 'tide' };
    function press(code) {
      if (st.phase !== 'fight' || paused) return 'off';
      updateMouseGround();
      if (KEYS[code]) {
        var id = KEYS[code], r = R.order(st, 0, { type: 'cast', id: id, x: mouse.gx, z: mouse.gz });
        if (r === 'locked') { tip('아직 잠긴 스킬이에요 — 롤러코스터 과제로 열어요'); shakeSlot(id); }
        else if (r === 'cd') { shakeSlot(id); }
        return r;
      }
      if (code === 'Space') return R.order(st, 0, { type: 'dodge', x: mouse.gx, z: mouse.gz });
      if (code === 'KeyA') { hold.keyA = true; shoot(); return 'ok'; }
      return 'none';
    }
    function shakeSlot(id) { var el = q('[data-slot="' + id + '"]'); if (!el) return; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
    on(window, 'keydown', function (e) {
      if (st.phase !== 'fight' || ended) return;
      if (!KEYS[e.code] && e.code !== 'Space' && e.code !== 'KeyA') return;
      e.preventDefault(); e.stopPropagation();
      if (e.repeat) return;
      press(e.code);
    }, true);
    on(window, 'keyup', function (e) { if (e.code === 'KeyA') hold.keyA = false; }, true);
    q('[data-skip]').onclick = function () { if (st.phase === 'ready') start(); R.skip(st); st.events.forEach(react); };

    /* ───────── 맞힘 · 범위 · 쓰러짐 … 하나하나에 반응 ───────── */
    var stopT = 0, bossFlash = 0, bossSquash = 0, bossHurtVoice = 0, steamT = 0, flinch = 0;
    function addShake(k) { shake = Math.max(shake, k); }
    function hitstop(ms) { stopT = Math.max(stopT, ms / 1000); }
    function react(ev) {
      var p = ev.who != null ? st.players[ev.who] : null, ch = p ? chars[p.i] : null;
      switch (ev.type) {
        case 'cast': {
          var S = ev.id === 'basic' ? SK.BASIC : SK.get(ev.id), from = new V3(ev.fx, 0, ev.fz), to = new V3(ev.tx, 0, ev.tz);
          FX.cast(scene, { id: ev.id, tier: ev.tier || 1, from: from, to: to, color: p.me ? S.color : p.color, scale: p.me ? 1 : 0.72, noLens: !p.me, onShake: p.me ? addShake : null });   // 화면을 덮는 물보라 · 흔들림은 내 스킬만
          if (ch) ch.kick = ev.id === 'tide' ? 1.6 : 1;
          if (p.me) {
            if (ev.id === 'basic') sfx.pew(); else if (ev.id === 'dash') sfx.whoosh(); else if (ev.id === 'bubble') sfx.plop(); else if (ev.id === 'whirl') sfx.swirl();
            else if (ev.id === 'tide') { sfx.whoosh(); setTimeout(function () { if (alive) sfx.whomp(); }, 650); kickCam = 1; big('해일!', 700, 'tide'); }
            if (ev.id !== 'basic') { var sl = q('[data-slot="' + ev.id + '"]'); if (sl) { sl.classList.remove('fire'); void sl.offsetWidth; sl.classList.add('fire'); } }
          } else if (ev.id !== 'basic' && Math.random() < 0.5) { if (ev.id === 'bubble') sfx.plop(); else if (ev.id === 'tide') sfx.whomp(); }
          break;
        }
        case 'hit': {
          var mine = p.me, sz = ev.id === 'tide' ? 1 : ev.id === 'dash' ? 0.6 : ev.id === 'bubble' ? 0.45 : ev.id === 'whirl' ? 0.25 : 0.18;
          var y = 2.4 + Math.random() * 1.2;
          var cls = mine ? (ev.crit ? 'crit' : 'mine') : 'party';
          pop(ev.x, y, ev.z, fmt(ev.amount) + (ev.crit && mine ? '!' : ''), cls);
          if (ev.weak && (mine || Math.random() < 0.4)) pop(ev.x, y + 0.7, ev.z, '약점', 'weak', 0.7);
          bossFlash = Math.max(bossFlash, mine ? 1 : 0.55); bossSquash = Math.max(bossSquash, clamp(sz * (ev.crit ? 1.5 : 1) + 0.15, 0.2, 1)); flinch = 1;
          if (mine) {
            FX.splash(scene, new V3(ev.x, 1.4, ev.z), { size: 0.6 + sz, color: '#9fe3ff' });
            if (ev.crit || sz >= 0.45) FX.ring(scene, new V3(ev.x, 0.6, ev.z), { size: 2 + sz * 4, color: ev.crit ? '#ffe066' : '#ffffff', dur: 0.3 });
            if (ev.crit) FX.sparkle(scene, new V3(ev.x, 2, ev.z), { n: 6, speed: 3, up: 3 });
            addShake(0.12 + sz * (ev.crit ? 0.55 : 0.35));
            if (ev.id === 'tide') hitstop(90); else if (ev.crit && sz >= 0.45) hitstop(70); else if (ev.id === 'dash' || (ev.crit && ev.id === 'basic')) hitstop(45);
            sfx.hit(ev.crit, true);
            if (ev.id !== 'basic') sfx.splash(sz);
          } else if (Math.random() < 0.35) sfx.hit(false, false);
          if (ev.weak && BP.gear.isEnabled()) { FX.sparkle(scene, BP.gear.getAbsolutePosition(), { n: 4, speed: 2, color: PAL.gear }); }
          bossHurtVoice -= 1; if (bossHurtVoice <= 0 && (ev.crit || sz >= 0.6)) { sfx.boss('hurt'); bossHurtVoice = 6; }
          break;
        }
        case 'tele': {
          var g = makeTele(ev.tele); updateTele(g); sfx.warn();
          break;
        }
        case 'slam': {
          var t = ev.tele; dropTele(t.id, true); sfx.slam();
          var pc = t.shape === 'line' ? { x: t.x + Math.sin(t.ang) * t.len * 0.5, z: t.z + Math.cos(t.ang) * t.len * 0.5 } : { x: t.x, z: t.z };
          if (t.shape === 'circle') { FX.ring(scene, new V3(t.x, 0, t.z), { size: t.r * 2.2, color: '#ffffff', dur: 0.35 }); FX.splash(scene, new V3(t.x, 0, t.z), { size: 1.6, color: '#ffd1dc' }); addShake(me.down ? 0.2 : 0.35); }
          else if (t.shape === 'donut') { FX.ring(scene, new V3(t.x, 0, t.z), { size: t.r1 * 2.1, color: '#ffffff', dur: 0.55, thick: 3 }); FX.ring(scene, new V3(t.x, 0, t.z), { size: t.r1 * 1.6, color: PAL.tele, dur: 0.5 }); addShake(0.6); }
          else if (t.shape === 'cone') { FX.ring(scene, new V3(t.x, 0, t.z), { size: t.r * 1.6, color: '#ffffff', dur: 0.35 }); addShake(0.35); }
          else { for (var s = 0; s < 5; s++) FX.splash(scene, new V3(t.x + Math.sin(t.ang) * t.len * s / 5, 0, t.z + Math.cos(t.ang) * t.len * s / 5), { size: 1.2, color: '#ffd1dc' }); addShake(0.4); }
          if (ev.hit.indexOf(0) >= 0) addShake(0.7);
          break;
        }
        case 'cancel': dropTele(ev.tele.id, false); break;
        case 'pattern': callout(world.bossName + ': ' + ev.name, ev.kind === 'loop' ? 'safe' : ''); sfx.boss(ev.kind === 'summon' ? 'mad' : 'pat'); break;
        case 'hurt': {
          var hp = new V3(ev.x, 2.2, ev.z);
          pop(ev.x, 2.3, ev.z, '-' + fmt(ev.amount), p.me ? 'ouch' : 'ouchs', 0.8);
          if (ch) ch.hurt = 1;
          if (p.me) { hurtFlash(0.9); addShake(0.5); sfx.hurt(); hitstop(50); }
          FX.splash(scene, hp, { size: 0.6, color: '#ffc2cf' });
          break;
        }
        case 'down': if (ch) ch.downAnim = 0; if (p.me) sfx.down(); break;
        case 'revive': if (ch) { FX.sparkle(scene, new V3(p.x, 1.2, p.z), { n: 14, speed: 2.5, up: 4, color: '#9cf0b4' }); FX.ring(scene, new V3(p.x, 0, p.z), { size: 3, color: '#9cf0b4' }); } if (p.me) { sfx.revive(); big(ev.by != null ? esc(ga(st.players[ev.by].name)) + ' 일으켜 줬어요!' : '다시 일어났어요!', 1000, 'good'); } break;
        case 'dodge': if (ch) ch.roll = 0.0001; if (p.me) sfx.dodge(); FX.splash(scene, new V3(ev.fx, 0, ev.fz), { size: 0.5, color: '#ffffff' }); break;
        case 'stagger': {
          big('기절!', 1300, 'stag'); sfx.boss('stagger'); hitstop(120); addShake(0.8); cheer = 1.5;
          FX.sparkle(scene, new V3(boss.x, 3.5, boss.z), { n: 26, speed: 5, up: 5 }); FX.ring(scene, new V3(boss.x, 0, boss.z), { size: 9, color: '#ffe066', dur: 0.6, thick: 2 });
          setTimeout(function () { if (alive && boss.dizzyT > 0) tip('지금이 기회! 피해 ×1.5'); }, 600);
          break;
        }
        case 'recover': callout(world.bossName + ': 정신 차렸다!'); break;
        case 'phase2': {
          big(esc(world.bossName) + '가 화났다!', 1500, 'mad'); sfx.boss('mad'); addShake(0.6);
          BP.blush.forEach(function (b) { b.material.emissiveColor = C3.FromHexString(PAL.blushMad); b.scaling.setAll(1.35); });
          BP.shellM.diffuseColor = C3.FromHexString(PAL.boss2);
          setTimeout(function () { if (alive) tip('등 뒤의 빛나는 톱니를 맞히면 기절해요!'); }, 1200);
          break;
        }
        case 'enrage': big('폭주!', 1200, 'mad'); sfx.boss('mad'); addShake(0.5); break;
        case 'minion': makeMinion(ev.m); sfx.minion(); break;
        case 'minionHit': { var mm = minionMeshes[ev.uid]; if (mm) mm.hit = 1; if (p && p.me) pop(ev.x, 1.6, ev.z, fmt(ev.amount), 'mine small'); break; }
        case 'minionDie': { var md = minionMeshes[ev.uid]; if (md) { FX.sparkle(scene, new V3(ev.x, 0.8, ev.z), { n: 8, speed: 3, color: '#c9a7ff' }); FX.puff(scene, new V3(ev.x, 0.4, ev.z), { n: 4, size: 0.8, color: '#e6dcff' }); md.n.dispose(); delete minionMeshes[ev.uid]; sfx.poof(); } break; }
        case 'say': if (ch) { ch.sayT = 1.8; ch.sayText = ev.text; } break;
        case 'skip': tip('시연: 넘기기 — 마무리만 보여 줘요'); break;
        case 'end': endRun(ev.cleared); break;
      }
    }

    /* ───────── HUD ───────── */
    var hudCache = {}, meterT = 0;
    function setText(sel, v) { if (hudCache[sel] === v) return; hudCache[sel] = v; q(sel).textContent = v; }
    function setStyle(el, k, v) { var key = k + (el.dataset.k || (el.dataset.k = String(Math.random()))); if (hudCache[key] === v) return; hudCache[key] = v; if (k.charAt(0) === '-') el.style.setProperty(k, v); else el.style[k] = v; }
    var partyEl = q('[data-party]');
    partyEl.innerHTML = st.players.slice(1).map(function (p) {
      return '<div class="rd-pf" data-pf="' + p.i + '" style="--pc:' + p.color + '"><span class="av"></span><div><div class="nm"><b>' + esc(p.name) + '</b><span>Lv' + p.level + '</span></div><div class="bar"><i></i></div></div></div>';
    }).join('');
    var meterRows = {};
    q('[data-meter]').innerHTML = st.players.map(function (p) { return '<div class="rd-mr' + (p.me ? ' me' : '') + '" data-mr="' + p.i + '" style="--pc:' + p.color + '"><i></i><span class="n">' + esc(p.me ? '나' : p.name) + '</span><b>0</b></div>'; }).join('');
    st.players.forEach(function (p) { meterRows[p.i] = q('[data-mr="' + p.i + '"]'); });
    function hud(dt) {
      var b = boss, L = b.layers, per = b.hpMax / L, idx = Math.max(1, Math.ceil(b.hp / per - 1e-9)), frac = b.hp > 0 ? (b.hp - (idx - 1) * per) / per : 0;
      if (b.hp <= 0) idx = 0;
      setText('[data-layer]', idx > 1 ? '×' + idx : idx === 1 ? '마지막 줄!' : '');
      var curC = PAL.layers[idx % PAL.layers.length], nextC = idx > 1 ? PAL.layers[(idx - 1) % PAL.layers.length] : 'transparent';
      var cur = q('[data-bcur]'), ghost = q('[data-bghost]'), next = q('[data-bnext]');
      setStyle(cur, 'width', (frac * 100).toFixed(2) + '%'); setStyle(cur, 'background', curC); setStyle(next, 'background', nextC);
      if (hudCache.layerIdx !== idx) { hudCache.layerIdx = idx; ghost.style.transition = 'none'; ghost.style.width = '100%'; void ghost.offsetWidth; ghost.style.transition = ''; }
      setStyle(ghost, 'width', (frac * 100).toFixed(2) + '%');
      setStyle(q('[data-btotal]'), 'width', (b.hp / b.hpMax * 100).toFixed(2) + '%');
      setText('[data-bstate]', b.dizzyT > 0 ? '기절!' : b.enraged ? '폭주' : b.phase === 2 ? '화남' : '');
      q('[data-bstate]').className = 'rd-bstate' + (b.dizzyT > 0 ? ' stag' : b.phase === 2 || b.enraged ? ' mad' : '');
      var sg = q('[data-stag]'); sg.className = 'rd-stag' + (b.phase === 2 ? ' on' : '') + (b.dizzyT > 0 ? ' full' : '');
      setStyle(q('[data-stagi]'), 'width', ((b.dizzyT > 0 ? b.dizzyT / R.CFG.dizzyTime : b.stagger) * 100).toFixed(1) + '%');
      var res = R.result(st);
      setText('[data-world]', fmt(Math.max(0, world.hpLeft - res.partyDamage)));
      var left = R.CFG.timeMax - st.t; setText('[data-timer]', mmss(left));
      q('.rd-timer').className = 'rd-timer' + (left < 30 && st.phase === 'fight' ? ' low' : '');
      // 나
      setText('[data-mehp]', fmt(me.hp) + ' / ' + fmt(me.hpMax));
      setStyle(q('[data-mebar]'), 'width', (me.hp / me.hpMax * 100).toFixed(1) + '%');
      q('.rd-me').className = 'rd-me' + (me.hp / me.hpMax < 0.3 ? ' low' : '') + (me.down ? ' down' : '');
      // 스킬 칸
      slots.forEach(function (sl) {
        var el = q('[data-slot="' + sl.id + '"]'), cdv = sl.id === 'dodge' ? me.dodgeCd : me.cds[sl.id] || 0, full = sl.id === 'dodge' ? R.CFG.dodgeCd : sl.S.cd;
        var pct = cdv > 0 ? cdv / full : 0;
        setStyle(el, '--p', pct.toFixed(3));
        var lbl = cdv > 0.05 && full > 1 ? (cdv < 10 ? cdv.toFixed(1) : String(Math.ceil(cdv))) : '';
        var cn = el.querySelector('.cdn'); if (cn.textContent !== lbl) cn.textContent = lbl;
        var ready = cdv <= 0 && !(me.skills[sl.id] === 0);
        if (el.dataset.ready !== String(ready)) { el.dataset.ready = String(ready); el.classList.toggle('ready', ready); if (ready && sl.id !== 'basic' && sl.id !== 'dodge' && st.t > 1) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); } }
      });
      // 파티 칸
      st.players.slice(1).forEach(function (p) {
        var el = partyEl.querySelector('[data-pf="' + p.i + '"]');
        setStyle(el.querySelector('i'), 'width', (p.hp / p.hpMax * 100).toFixed(1) + '%');
        el.className = 'rd-pf' + (p.down ? ' down' : '');
      });
      // 딜 순위 (0.25초마다)
      meterT -= dt;
      if (meterT <= 0) {
        meterT = 0.25;
        var top = Math.max(1, res.ranking[0].damage);
        res.ranking.forEach(function (r, k) {
          var p = st.players.filter(function (x) { return x.name === r.name && x.me === r.me; })[0], row = meterRows[p.i];
          row.style.order = String(k); row.querySelector('i').style.width = (r.damage / top * 100).toFixed(1) + '%'; row.querySelector('b').textContent = short(r.damage);
        });
      }
      // 쓰러짐 알림
      var dn = q('[data-down]');
      if (me.down && st.phase === 'fight') {
        var helper = st.players.filter(function (x) { return x.revive && x.revive.of === 0; })[0];
        var msg = helper ? esc(ga(helper.name)) + ' 일으켜 주는 중… <i style="--k:' + (helper.revive.t / R.CFG.reviveTime).toFixed(2) + '"></i>' : '쓰러졌어요 · <b>' + Math.ceil(me.downT) + '</b>초 뒤 일어나요 <small>친구가 오면 더 빨리!</small>';
        if (dn.innerHTML !== msg) dn.innerHTML = msg;
        dn.hidden = false;
      } else dn.hidden = true;
    }

    /* ───────── 매 프레임 ───────── */
    var last = performance.now(), beat = 0, fpsAvg = 60, runT = 0;
    var music = { on: false };
    function frame() {
      if (!alive) return;
      var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      fpsAvg += (1 / Math.max(0.001, dt) - fpsAvg) * 0.05;
      var simDt = dt;
      if (stopT > 0) { stopT -= dt; simDt = 0; }
      if (paused) simDt = 0;
      updateMouseGround();
      if (st.phase === 'fight' && simDt > 0) {
        hold.moveT -= simDt;
        if (hold.move && hold.moveT <= 0) { hold.moveT = 0.08; moveOrder(false); }
        if ((hold.shoot || hold.keyA) && me.cds.basic <= 0) shoot();
        R.step(st, simDt);
        st.events.slice().forEach(react);
        runT += simDt;
        var b0 = Math.floor(beat), bpm = boss.enraged ? 156 : boss.phase === 2 ? 144 : 132;
        beat += simDt * bpm / 60;
        if (Math.floor(beat) > b0) sfx.beat(Math.floor(beat), boss.phase === 2 ? 1 : 0.3);
      }
      animate(dt, now / 1000, stopT > 0);
      hud(dt);
      scene.render();
    }
    var bossT = 0, blinkT = 2, lastBossX = boss.x, lastBossZ = boss.z, wheelSpin = 0, endT = 0, runAway = null;
    function animate(dt, T, hs) {
      var adt = hs ? 0 : dt;   // 멈칫(hitstop) 동안엔 흰 번쩍 · 찌그러진 자세가 그대로 머문다
      bossFlash = Math.max(0, bossFlash - adt * 9); bossSquash = Math.max(0, bossSquash - adt * 5); flinch = Math.max(0, flinch - adt * 6);
      shake = Math.max(0, shake * Math.pow(0.004, dt) - dt * 0.05); kickCam = Math.max(0, kickCam - dt * 1.5); cheer = Math.max(0, cheer - dt * 0.5); cursorKick = Math.max(0, cursorKick - dt * 5);
      if (pipe) { pipe.chromaticAberration.aberrationAmount = shake * 25; pipe.imageProcessing.exposure = 0.98 + bossFlash * 0.04 + kickCam * 0.15; }
      // 롤롤이
      if (runAway) {
        runAway.t += dt; var rk = Math.min(1, runAway.t / 2.2);
        boss.x = runAway.x + Math.sin(runAway.a) * rk * rk * 30; boss.z = runAway.z + Math.cos(runAway.a) * rk * rk * 30; boss.face = runAway.a;
      }
      bossN.position.x = boss.x; bossN.position.z = boss.z;
      var face = boss.face + (runAway ? Math.sin(T * 20) * 0.2 : 0), turn = Math.atan2(Math.sin(face - bossN.rotation.y), Math.cos(face - bossN.rotation.y));
      bossN.rotation.y += turn * Math.min(1, dt * 14);
      var moved = Math.hypot(boss.x - lastBossX, boss.z - lastBossZ); lastBossX = boss.x; lastBossZ = boss.z;
      wheelSpin += moved * 2.2 + dt * (boss.move ? 0 : 0.3);
      BP.wheels.forEach(function (w) { w.rotation.x = wheelSpin; });
      if (Math.hypot(trail[0].x - boss.x, trail[0].z - boss.z) > 0.15) { trail.unshift({ x: boss.x, z: boss.z }); if (trail.length > 140) trail.pop(); }
      bossT += dt;
      // 자세: 쉬기 · 공격 준비 · 기절 · 화남
      var tele = null; for (var id in teles) { if (teles[id].t.kind !== 'stomp' || !tele) tele = teles[id].t; }
      var lean = 0, jumpY = 0, flip = 0, armL = Math.sin(T * 3) * 0.25, armR = -Math.sin(T * 3) * 0.25, hop = 0, sq = bossSquash;
      if (boss.dizzyT > 0 || (st.phase !== 'fight' && st.phase !== 'ready')) {
        bossS.rotation.z = Math.sin(T * 5) * 0.18; bossS.rotation.x = Math.sin(T * 3.3) * 0.08;
        BP.stars.setEnabled(true); BP.stars.rotation.y += dt * 5;
        armL = 0.9 + Math.sin(T * 6) * 0.3; armR = -0.9 - Math.sin(T * 6 + 1) * 0.3;
      } else {
        BP.stars.setEnabled(false); bossS.rotation.z *= 0.85;
        if (tele) {
          var k = clamp((st.t - tele.t0) / tele.fill, 0, 1);
          if (tele.kind === 'charge') { lean = -0.28 * k; wheelSpin += dt * 30 * k; if (Math.random() < k) FX.puff(scene, new V3(boss.x - Math.sin(boss.face) * 2, 0.2, boss.z - Math.cos(boss.face) * 2), { n: 1, size: 0.5, color: '#fff0e0' }); }
          else if (tele.kind === 'sweep') { armR = -0.3 - k * 1.2; armL = 0.3 + k * 1.2; lean = -0.12 * k; }
          else if (tele.kind === 'loop') {
            if (k < 0.62) { sq = Math.max(sq, k * 0.6); }
            else { var jk = (k - 0.62) / 0.38; jumpY = Math.sin(jk * Math.PI) * 6.5; flip = -jk * Math.PI * 2; }
          } else if (tele.kind === 'stomp') { hop = Math.abs(Math.sin(T * 9)) * 0.5; }
        }
        if (boss.move) { lean = 0.22; FX.puff(scene, new V3(boss.x, 0.2, boss.z), { n: 1, size: 0.7, color: '#fff0e0' }); }
        bossS.rotation.x += ((lean + flinch * -0.08) - bossS.rotation.x) * Math.min(1, dt * 12);
      }
      bossJ.position.y = 1.4 + jumpY + hop + (boss.dizzyT > 0 ? 0 : Math.abs(Math.sin(bossT * 2.6)) * 0.06);
      bossJ.rotation.x = flip;
      var wob = Math.sin(bossT * 4) * 0.025;
      bossS.scaling.set(1 + sq * 0.16 - wob, 1 - sq * 0.22 + wob, 1 + sq * 0.16 - wob);
      BP.arms[0].rotation.y = armL; BP.arms[1].rotation.y = armR; BP.arms[0].rotation.z = Math.sin(T * 2) * 0.1; BP.arms[1].rotation.z = -Math.sin(T * 2) * 0.1;
      // 눈 깜빡 · 눈동자는 나를 본다 · 기절하면 빙글빙글
      blinkT -= dt; var blink = blinkT < 0.12 ? 0.15 : 1; if (blinkT < 0) blinkT = 2 + Math.random() * 2.5;
      var dizzy = boss.dizzyT > 0 || (runAway && ended);
      BP.eyes.forEach(function (e, i) { e.scaling.y = 1.12 * (dizzy ? 1 : blink); BP.pupils[i].setEnabled(!dizzy && blink > 0.5); BP.swirls[i].setEnabled(dizzy); BP.swirls[i].rotation.z += dt * 8; });
      var lx = clamp((me.x - boss.x) * 0.02, -0.08, 0.08); BP.pupils.forEach(function (p, i) { p.position.x = (i ? 0.52 : -0.52) + lx; });
      BP.mouth.scaling.y = 0.42 + (tele ? 0.25 : 0) + flinch * 0.3 + (dizzy ? 0.2 : 0);
      BP.brows.forEach(function (b, i) { b.position.y = 0.86 - (boss.phase === 2 ? 0.08 : 0) + (dizzy ? 0.14 : 0); b.rotation.z = Math.PI / 2 + (i ? 1 : -1) * (dizzy ? -0.2 : boss.phase === 2 ? 0.6 : 0.42); });
      // 약점 톱니
      var gearOn = boss.weak && boss.dizzyT <= 0 && st.phase === 'fight';
      if (BP.gear.isEnabled() !== gearOn) { BP.gear.setEnabled(gearOn); if (gearOn) FX.sparkle(scene, BP.gear.getAbsolutePosition(), { n: 10, speed: 2, color: PAL.gear }); }
      if (gearOn) { BP.gear.rotation.z += dt * 4; var pl = 1 + Math.sin(T * 8) * 0.12; BP.gear.scaling.setAll(pl); BP.halo.visibility = 0.6 + Math.sin(T * 8) * 0.3; }
      // 화나면 김이 폭폭
      steamT -= dt;
      if ((boss.phase === 2 || boss.enraged) && steamT <= 0 && st.phase === 'fight') { steamT = boss.enraged ? 0.25 : 0.6; FX.puff(scene, BP.chim.getAbsolutePosition().add(new V3(0, 0.35, 0)), { n: 1, size: 0.42 }); if (Math.random() < 0.15) sfx.steam(); }
      // 흰 번쩍
      bossMats.forEach(function (bm) { bm.m.emissiveColor.copyFrom(bm.base); if (bossFlash > 0) bm.m.emissiveColor.r += (1 - bm.base.r) * bossFlash * 0.85, bm.m.emissiveColor.g += (1 - bm.base.g) * bossFlash * 0.85, bm.m.emissiveColor.b += (1 - bm.base.b) * bossFlash * 0.85; });
      if (boss.phase === 2) BP.blush.forEach(function (b) { b.material.emissiveColor.copyFrom(C3.FromHexString(PAL.blushMad)); });
      // 객차: 머리가 지나간 길을 따라간다
      cars.forEach(function (c, i) {
        var a = trailAt(3.0 + i * 2.35), b2 = trailAt(3.0 + i * 2.35 + 0.6);
        c.n.position.set(a.x, 0, a.z); c.n.rotation.y = Math.atan2(a.x - b2.x, a.z - b2.z);
        c.s.position.y = jumpY * Math.max(0, 1 - i * 0.3) + Math.abs(Math.sin(bossT * 2.6 - i * 0.8)) * 0.06;
        var cs = bossSquash * (1 - i * 0.25); c.s.scaling.set(1 + cs * 0.12, 1 - cs * 0.18, 1 + cs * 0.12);
        c.s.rotation.z = boss.dizzyT > 0 ? Math.sin(T * 5 - i) * 0.15 : 0;
      });
      // 사람들
      chars.forEach(function (c) {
        var p = c.p, r = c.root;
        var mvx = p.x - r.position.x, mvz = p.z - r.position.z, sp = Math.hypot(mvx, mvz) / Math.max(dt, 0.001);
        r.position.x = p.x; r.position.z = p.z;
        var fa = Math.atan2(Math.sin(p.face - r.rotation.y), Math.cos(p.face - r.rotation.y)); r.rotation.y += fa * Math.min(1, dt * 16);
        c.kick = Math.max(0, c.kick - dt * 5); c.hurt = Math.max(0, (c.hurt || 0) - dt * 4);
        c.bob += dt * (sp > 0.5 ? 14 : 3);
        var walkY = sp > 0.5 ? Math.abs(Math.sin(c.bob)) * 0.12 : Math.sin(c.bob) * 0.02;
        if (p.down) {
          c.downAnim = Math.min(1, (c.downAnim || 0) + dt * 4);
          c.body.rotation.x = -Math.PI / 2 * ease(c.downAnim); c.body.position.y = 0.3 * c.downAnim; c.body.position.z = -0.4 * c.downAnim;
        } else {
          c.downAnim = 0;
          if (p.dodge) { c.body.rotation.x = Math.PI * 2 * (p.dodge.t / p.dodge.dur); c.body.position.y = 0.25 * Math.sin(Math.PI * p.dodge.t / p.dodge.dur); }
          else if (p.dash) { c.body.rotation.x = 0.5; c.body.position.y = 0.3; if (Math.random() < 0.7) FX.splash(scene, new V3(p.x, 0.2, p.z), { size: 0.35, color: '#bfefff' }); }
          else { c.body.rotation.x += (0.12 * Math.min(1, sp / 6) - c.kick * 0.25 - c.body.rotation.x) * Math.min(1, dt * 14); c.body.position.y = walkY + (c.kick > 1 ? (c.kick - 1) * 0.8 : 0); }
          c.body.position.z = 0;
        }
        var s = 1 + c.kick * 0.1 - c.hurt * 0.1; c.body.scaling.set(s + c.hurt * 0.1, 1 - c.kick * 0.12 + c.hurt * 0.05, s);
        c.gun.position.z = 0.28 - c.kick * 0.12;
        if (c.ring) { c.ring.scaling.setAll(1 + Math.sin(T * 4) * 0.06); c.ring.setEnabled(!p.down); }
        var invis = p.invulnT > 0 && !p.dodge && !p.dash ? (Math.sin(T * 40) > 0 ? 0.5 : 1) : 1;
        if (c.inv !== invis) { c.inv = invis; c.body.getChildMeshes().forEach(function (m) { m.visibility = invis; }); }
        // 이름표 · 체력 · 말풍선
        var sc = project(new V3(p.x, 2.35, p.z));
        c.el.style.transform = 'translate(' + sc.x.toFixed(1) + 'px,' + sc.y.toFixed(1) + 'px)'; c.el.style.display = sc.ok ? '' : 'none';
        var hpk = (p.hp / p.hpMax).toFixed(2); if (c.lastHp !== hpk) { c.lastHp = hpk; c.hpEl.style.width = hpk * 100 + '%'; }
        c.sayT = Math.max(0, (c.sayT || 0) - dt);
        var said = c.sayT > 0 ? c.sayText : ''; if (c.said !== said) { c.said = said; c.sayEl.textContent = said; c.sayEl.className = 'rd-say' + (said ? ' on' : ''); }
        c.el.classList.toggle('down', p.down);
      });
      // 고장 정령
      st.minions.forEach(function (m) {
        var mm = minionMeshes[m.uid]; if (!mm) return;
        mm.born = Math.min(1, mm.born + dt * 3); mm.hit = Math.max(0, mm.hit - dt * 6);
        mm.n.position.x = m.x; mm.n.position.z = m.z;
        var tg = st.players[m.target]; if (tg) mm.n.rotation.y = Math.atan2(tg.x - m.x, tg.z - m.z);
        var bounce = Math.abs(Math.sin(T * 9 + m.uid)) * 0.35, s2 = ease(mm.born) * (1 - mm.hit * 0.25);
        mm.s.position.y = bounce; mm.s.scaling.set(s2 * (1 + mm.hit * 0.3), s2 * (1 - bounce * 0.2), s2 * (1 + mm.hit * 0.3));
        mm.spark.scaling.setAll(0.8 + Math.sin(T * 20 + m.uid) * 0.4);
      });
      // 바닥 공격 범위
      for (var tid in teles) updateTele(teles[tid]);
      flashes = flashes.filter(function (f) { var k = (performance.now() - f.t0) / 260; f.base.visibility = Math.max(0, 0.9 * (1 - k)); if (k >= 1) { f.m.dispose(); return false; } return true; });
      // 경기장이 살아 있게: 풍선 · 열차 · 관객 · 관람차
      balloons.forEach(function (bl) { bl.n.position.y = 1.0 + Math.sin(T * 1.6 + bl.ph) * 0.15; bl.n.rotation.z = Math.sin(T * 1.1 + bl.ph) * 0.06; });
      train.forEach(function (n, i) {
        var a = (T * 0.22 - i * 0.075) % (Math.PI * 2), v = railAt(a), v2 = railAt(a + 0.02);
        n.position.set(v.x, v.y + 0.2, v.z); n.lookAt(new V3(v2.x, v2.y + 0.2, v2.z));
      });
      var ex = 1 + cheer + (boss.dizzyT > 0 ? 0.6 : 0);
      crowd.forEach(function (c) { c.n.position.y = c.y0 + Math.abs(Math.sin(T * c.sp * (0.6 + 0.2 * ex) + c.ph)) * 0.25 * ex; });
      if (outsideWheel) outsideWheel.rotation.z += dt * 0.08;
      // 커서
      cursorN.position.set(mouse.gx, 0, mouse.gz); cursorN.rotation.y += dt * 1.5;
      var overBoss = Math.hypot(mouse.gx - boss.x, mouse.gz - boss.z) < R.CFG.bossR + 0.3;
      var cs2 = (1 + Math.sin(T * 6) * 0.06) * (1 + cursorKick * 0.4) * (overBoss ? 1.5 : 1); cursorN.scaling.set(cs2, 1, cs2);
      cursorN.setEnabled(st.phase === 'fight' && !paused);
      cr1.material = overBoss ? mat('#ff7a90', 0, 0.95, 'flat') : mat('#ffffff', 0, 0.9, 'flat');
      // 튀는 숫자
      pops = pops.filter(function (pp) {
        pp.t += dt; var k = pp.t / pp.life, s = project(pp.p.add(new V3(0, pp.t * 1.2, 0)));
        var sc3 = pp.t < 0.1 ? 1.7 - pp.t * 7 : 1;
        pp.el.style.transform = 'translate(' + (s.x + pp.ox + pp.vx * pp.t).toFixed(1) + 'px,' + (s.y + pp.oy).toFixed(1) + 'px) scale(' + sc3.toFixed(2) + ')';
        pp.el.style.opacity = String(k > 0.7 ? Math.max(0, (1 - k) / 0.3) : 1);
        if (k >= 1) { pp.el.style.opacity = '0'; popPool.push(pp.el); return false; }
        return true;
      });
      reframe(dt);
      placeCam(dt);
    }

    /* ───────── 시작 · 끝 ───────── */
    function over(html, wire) { var el = q('[data-over]'); el.innerHTML = html; el.hidden = false; if (wire) wire(el); }
    function start() {
      if (st.phase !== 'ready') return;
      q('[data-over]').hidden = true; R.start(st); last = performance.now(); sfx.go(); big('토벌 시작!', 900, 'good');
    }
    function endRun(cleared) {
      if (ended) return; ended = true;
      hold.move = hold.shoot = hold.keyA = false;
      Object.keys(teles).forEach(function (id) { dropTele(id, false); });
      cheer = 3; sfx.win();
      runAway = { t: -0.9, x: boss.x, z: boss.z, a: Math.atan2(boss.x || 0.01, boss.z || 0.01) };
      if (cleared) { big(esc(world.bossName) + '가 비틀거리며<br>도망쳤다!', 2600, 'win'); FX.sparkle(scene, new V3(boss.x, 3, boss.z), { n: 40, speed: 6, up: 6 }); for (var i = 0; i < 6; i++) (function (i) { setTimeout(function () { if (alive) FX.sparkle(scene, new V3((Math.random() - 0.5) * 16, 6, (Math.random() - 0.5) * 16), { n: 20, speed: 5, color: PAL.balloons[i % 6], grav: 4 }); }, i * 220); })(i); }
      else big('시간 끝!<br>' + esc(world.bossName) + '가 도망쳤어요', 2600, 'mad');
      var res = R.result(st);
      setTimeout(function () { if (alive) showResult(res); }, 2400);
    }
    var endCalled = false;
    function showResult(res) {
      var before = world.hpLeft, after = Math.max(0, world.hpLeft - res.partyDamage), share = res.partyDamage ? Math.round(res.damage / res.partyDamage * 100) : 0;
      var top = Math.max(1, res.ranking[0].damage);
      over('<div class="rd-card">' +
        '<div class="rd-eyebrow">' + (res.cleared ? '토벌 성공' : '시간 끝') + ' · ' + mmss(res.seconds) + '</div>' +
        '<h2>' + (res.cleared ? esc(world.bossName) + '가 비틀거리며 도망쳤다!' : esc(world.bossName) + '가 도망쳤어요… 그래도 많이 깎았어요!') + '</h2>' +
        '<div class="rd-myd"><span>내 딜</span><b>' + fmt(res.damage) + '</b><small>파티의 ' + share + '% · ' + res.rank + '등</small></div>' +
        '<ol class="rd-rank">' + res.ranking.map(function (r) { return '<li class="' + (r.me ? 'me' : '') + '" style="--pc:' + r.color + '"><span class="n">' + esc(r.me ? '나' : r.name) + ' <small>Lv' + r.level + '</small></span><span class="bar"><i style="width:' + (r.damage / top * 100).toFixed(1) + '%"></i></span><b>' + fmt(r.damage) + '</b></li>'; }).join('') + '</ol>' +
        '<div class="rd-wsum">섬 전체 HP <b>' + fmt(before) + '</b> → <b class="after">' + fmt(after) + '</b> <small>(파티 −' + fmt(res.partyDamage) + ')</small></div>' +
        '<div class="rd-row"><button type="button" class="rd-btn main" data-again>다시 도전</button>' + (o.onQuit ? '<button type="button" class="rd-btn" data-q>' + esc(o.quitLabel || '나가기') + '</button>' : '') + '</div></div>', function (el) {
        el.querySelector('[data-again]').onclick = function () { again(); };
        var qq = el.querySelector('[data-q]'); if (qq) qq.onclick = function () { o.onQuit(); };
        el.querySelector('[data-again]').focus();
      });
      if (!endCalled) { endCalled = true; if (o.onEnd) try { o.onEnd(res); } catch (e) { setTimeout(function () { throw e; }); } }
    }

    // 처음 쓸 때 멈칫하지 않게: 시작 화면 뒤에서 이펙트를 한 번씩 그려 둔다
    FX.warm(scene, new V3(camT.x, -0.5, camT.z));
    engine.runRenderLoop(frame);
    var ro = window.ResizeObserver ? new ResizeObserver(function () { engine.resize(); }) : null;
    if (ro) ro.observe(box); else on(window, 'resize', function () { engine.resize(); });

    if (o.autostart) start();
    else {
      var skillList = SK.LIST.map(function (s) { var lv = me.skills[s.id]; return '<li class="' + (lv ? '' : 'off') + '"><kbd>' + s.key + '</kbd> <b>' + esc(s.name) + '</b> ' + (lv ? '<span class="lv" style="--tc:' + SK.TIERS[SK.tier(lv)].color + '">Lv' + lv + '</span>' : '<span class="lv off">잠김</span>') + '</li>'; }).join('');
      over('<div class="rd-card">' +
        '<div class="rd-eyebrow">월드 보스 토벌 · 파티 ' + st.players.length + '명</div>' +
        '<h2>폭주 코스터 「' + esc(world.bossName) + '」를 막아요!</h2>' +
        '<ul class="rd-rules"><li><b>왼쪽 클릭</b>(누르고 있기) 그 자리로 걸어가요</li><li><kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>R</kbd> 커서 쪽으로 물 스킬 · <b>오른쪽 클릭</b> 또는 <kbd>A</kbd> 물총</li>' +
        '<li>바닥이 <b class="red">빨갛게 차오르면</b> 피해요 · <kbd>Space</kbd> 구르기(잠깐 무적)</li><li>화나면 등에 <b class="gold">빛나는 톱니</b>가 생겨요 — 맞히면 기절!</li></ul>' +
        '<ul class="rd-sk">' + skillList + '</ul>' +
        '<div class="rd-chips">' + st.players.map(function (p) { return '<span style="--pc:' + p.color + '">' + esc(p.me ? '나' : p.name) + ' <small>Lv' + p.level + '</small></span>'; }).join('') + '</div>' +
        '<div class="rd-row"><button type="button" class="rd-btn main" data-go>토벌 시작!</button></div></div>', function (el) {
        var go = el.querySelector('[data-go]'); go.onclick = start; go.focus();
      });
    }

    return {
      state: function () { return st; },
      start: start,
      skip: function () { if (st.phase === 'ready') start(); R.skip(st); st.events.forEach(react); return true; },
      result: function () { return R.result(st); },
      ground: function (x, z) { var s = project(new V3(x, 0, z)), r = canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; },
      stats: function () { return { fps: Math.round(fpsAvg), meshes: scene.meshes.length, active: scene.getActiveMeshes().length, effects: FX.active(scene), particles: FX.particles(scene), pops: pops.length, teles: Object.keys(teles).length }; },
      fx: function (id, tier) {   // 시험 · 사진용: 규칙 없이 그림만 (물살 돌진은 게임처럼 보스 몸 앞에서 멈춤)
        var b = new V3(boss.x, 0, boss.z), m = new V3(me.x, 0, me.z), d = b.subtract(m); d.y = 0; var L = d.length();
        var to = id === 'dash' ? m.add(d.scale(Math.max(0, L - R.CFG.bossR - 0.7) / (L || 1))) : b;
        return FX.cast(scene, { id: id, tier: tier, from: m, to: to, onShake: addShake });
      },
      pause: function (v) { paused = !!v; return paused; },
      zoom: function (d, onBoss) { zoomTo = d || 0; focusBoss = !!onBoss; return zoomTo; },   // 시험 · 사진용: 카메라 거리를 고정(0 = 원래대로)
      press: function (code) { return press(code); },
      scene: function () { return scene; },
      destroy: function () {
        if (!alive) return;
        alive = false;
        offs.forEach(function (f) { f(); });
        if (ro) ro.disconnect();
        engine.stopRenderLoop(); scene.dispose(); engine.dispose(); sfx.close();
        box.innerHTML = ''; box.classList.remove('rd');
      }
    };
  }

  DL.Raid = { mount: mount, PAL: PAL, DEMO: DEMO };
})();
