/* sound.js — DL.Sound: CC0 효과음 · 배경음 한 곳 (기획/28 C)
 * 파일은 assets/cc0/audio/ (출처 · 허락 = assets/cc0/CREDITS.md). 이름표(SFX · MUSIC)만 바꾸면 다른 소리로 갈아 끼운다.
 * - http(s) 로 열 때만 파일을 읽는다(fetch + decodeAudioData). file:// 이면 아무것도 읽지 않고 play() 가 false 를 돌려준다
 *   → 부르는 쪽(raid-3d · coaster-3d · demo-flow 의 makeSound)이 예전 합성음을 그대로 낸다. 소리가 없어도 판은 돈다.
 * - 합성음도 같은 AudioContext · 효과음 줄(sfxBus)을 쓴다 → 끄기(M) · 소리 크기가 둘 다에 먹는다.
 * - 첫 클릭 · 키에서 소리를 연다(브라우저 자동 재생 규칙). 창을 떠나면(document.hidden) 소리를 멈추고 돌아오면 잇는다.
 * - 같은 소리를 빠르게 여러 번 내면 높낮이를 조금씩 흔들고(기계음처럼 안 들리게), 한꺼번에 겹치는 수를 막는다. */
(function () {
  'use strict';
  var DL = window.DL = window.DL || {};

  var BASE = (function () {
    var s = document.currentScript && document.currentScript.src;
    return (s ? s.replace(/js\/[^\/]*$/, '') : '') + 'assets/cc0/audio/';
  })();
  var CAN_FETCH = /^https?:$/.test(location.protocol);

  /* ───────── 이름표: 이름 → 파일(여럿이면 그중 하나) · 크기 · 높낮이 흔들기(jit) · 동시에 몇 개까지(max) ───────── */
  var IMP = 'kenney-impact-sounds/', UI = 'kenney-interface-sounds/', RPG = 'kenney-rpg-audio/', JNG = 'kenney-music-jingles/', WTR = 'oga-rubberduck-water/';
  function many(dir, stem, nums) { return nums.map(function (n) { return dir + stem + n + '.ogg'; }); }
  var SFX = {
    // 물 스킬
    pew: { files: many(WTR, 'splash_', ['09', '10']), vol: 0.35, rate: 1.35, jit: 0.12, max: 3 },          // 물총 퓻
    plop: { files: many(WTR, 'bubble_', ['01', '02', '03']), vol: 0.75, jit: 0.1, max: 3 },               // 물방울 감옥
    pop: { files: many(UI, 'drop_', ['002', '003', '004']), vol: 0.6, jit: 0.12, max: 4 },               // 방울 톡 터짐
    splash: { files: many(WTR, 'splash_', ['02', '06', '14', '15']), vol: 0.6, jit: 0.08, max: 4 },      // 철썩
    splashBig: { files: many(WTR, 'splash_', ['01', '07']), vol: 0.9, jit: 0.05, max: 2 },              // 해일 덮침
    whoosh: { files: many(RPG, 'cloth', ['1', '2', '3', '4']), vol: 0.75, rate: 1.1, jit: 0.12, max: 3 }, // 물살 돌진 · 구르기 휙
    swirl: { files: [WTR + 'loop_bubbles_1.ogg'], vol: 0.6, dur: 1.4, max: 2 },                          // 소용돌이 보글보글
    // 타격감
    hit: { files: many(IMP, 'impactPunch_medium_', ['000', '001', '002']), vol: 0.55, jit: 0.1, max: 5 },
    crit: { files: many(IMP, 'impactPunch_heavy_', ['000', '001', '002']), vol: 0.85, jit: 0.06, max: 3 },
    thud: { files: many(IMP, 'impactSoft_heavy_', ['000', '001', '002']), vol: 0.85, jit: 0.08, max: 3 },   // 맞음 · 쿵
    slam: { files: many(IMP, 'impactPlate_heavy_', ['000', '001', '002']), vol: 0.8, jit: 0.05, max: 3 },  // 롤롤이 내려찍기
    clang: { files: [IMP + 'impactMetal_heavy_001.ogg'], vol: 0.6, jit: 0.05, max: 2 },                 // 화남 · 탈선 쇳소리
    stun: { files: [IMP + 'impactBell_heavy_000.ogg'], vol: 0.45, max: 1 },                             // 기절 땡
    // 롤러코스터
    wood: { files: many(IMP, 'impactWood_heavy_', ['000', '001', '002']), vol: 0.85, jit: 0.06, max: 4 },  // 레일 쿵
    woodLight: { files: many(IMP, 'impactWood_light_', ['000', '001', '002']), vol: 0.6, jit: 0.1, max: 4 }, // 레일 줍기 · 덜컹
    plank: { files: [IMP + 'impactPlank_medium_000.ogg'], vol: 0.85, max: 1 },                           // 탈선 우당탕
    // 화면 · 알림
    pluck: { files: many(UI, 'pluck_', ['001', '002']), vol: 0.5, jit: 0.08, max: 3 },
    warn: { files: [UI + 'bong_001.ogg'], vol: 0.45, max: 2 },
    nope: { files: many(UI, 'error_', ['004', '001']), vol: 0.5, max: 1 },
    down: { files: [UI + 'error_003.ogg'], vol: 0.55, rate: 0.85, max: 1 },
    tick: { files: [UI + 'tick_002.ogg'], vol: 0.35, jit: 0.05, max: 2, gap: 0.035 },
    blip: { files: [UI + 'select_001.ogg'], vol: 0.55, max: 2 },
    revive: { files: [UI + 'confirmation_002.ogg'], vol: 0.6, max: 1 },
    // 짧은 음악(징글)
    jGo: { files: [JNG + 'jingles_HIT01.ogg'], vol: 0.7, max: 1 },        // 싸움 · 출발 시작
    jWin: { files: [JNG + 'jingles_STEEL02.ogg'], vol: 0.8, max: 1 },     // 이겼다
    jFan: { files: [JNG + 'jingles_STEEL03.ogg'], vol: 0.75, max: 1 },    // 보상 · 포털
    jLvl: { files: [JNG + 'jingles_STEEL10.ogg'], vol: 0.75, max: 1 },    // 레벨 업
    jStation: { files: [JNG + 'jingles_PIZZI02.ogg'], vol: 0.7, max: 1 }  // 역 도착(신호등 고침)
  };
  var MUSIC = {
    lobby: { file: 'music/lobby-qubodup-menu.ogg', vol: 0.5 },             // 시작 · 대시보드 · 마이룸: 잔잔하고 귀여운 대기 음악
    island: { file: 'music/island-happy-vibes.m4a', vol: 0.55 },           // 섬: 밝은 섬 분위기
    coaster: { file: 'music/coaster-flowerbed-fields.ogg', vol: 0.5 },     // 코스터 미니게임: 통통 튀는 칩튠
    raid: { file: 'music/raid-junkala-level2.m4a', vol: 0.45 },            // 토벌: 빠른 칩튠(이음매 없이 돈다)
    result: { file: 'music/result-party-happy-theme.ogg', vol: 0.5 }       // 결과 · 보상
  };

  /* ───────── 소리 길: master ← music · sfx ───────── */
  var ac = null, master = null, musicBus = null, sfxBus = null;
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      ac = new AC();
      master = ac.createGain(); master.connect(ac.destination);
      musicBus = ac.createGain(); musicBus.connect(master);
      sfxBus = ac.createGain(); sfxBus.connect(master);
    }
  } catch (e) { ac = null; }

  var PREF_KEY = 'dl-sound';
  var pref = { master: 0.9, music: 0.8, sfx: 1, muted: false };
  try { var saved = JSON.parse(localStorage.getItem(PREF_KEY) || 'null'); if (saved) ['master', 'music', 'sfx'].forEach(function (k) { if (typeof saved[k] === 'number') pref[k] = saved[k]; }); } catch (e) { /* 저장이 막혀도 기본값 */ }
  // 소리 크기만 기억한다. 끄기는 기억하지 않는다(발표 날 지난번에 꺼 둔 채로 시작하지 않게)
  function savePref() { try { localStorage.setItem(PREF_KEY, JSON.stringify({ master: pref.master, music: pref.music, sfx: pref.sfx })); } catch (e) { /* */ } }
  function applyGain(fast) {
    if (!ac) return;
    var t = ac.currentTime, k = fast ? 0.01 : 0.08;
    master.gain.setTargetAtTime(pref.muted ? 0 : pref.master, t, k);
    musicBus.gain.setTargetAtTime(pref.music, t, k);
    sfxBus.gain.setTargetAtTime(pref.sfx, t, k);
  }
  applyGain(true);

  /* ───────── 읽기 ───────── */
  var buffers = {}, loading = {}, failed = 0;
  function load(file) {
    if (!ac || !CAN_FETCH) return Promise.resolve(null);
    if (buffers[file]) return Promise.resolve(buffers[file]);
    if (loading[file]) return loading[file];
    loading[file] = fetch(BASE + file).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (ab) { return new Promise(function (res, rej) { var p = ac.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); }); })
      .then(function (buf) { buffers[file] = buf; return buf; })
      .catch(function () { failed++; return null; });   // 없거나 못 읽는 파일 = 합성음으로(오류를 던지지 않는다)
    return loading[file];
  }
  // 효과음 54개는 첫 화면이 다 그려지고 손이 빌 때 받는다(F 12/5 — 예전엔 스크립트를 읽자마자 받아 섬 셰이더 · 모델 받기와 겹쳤다).
  // 첫 클릭 · 키가 먼저 오면 그때 바로. 아직 못 받은 소리는 부르는 쪽이 합성음으로 낸다(play() → false)
  var readyP = null;
  function loadAll() { if (!readyP) readyP = Promise.all(Object.keys(SFX).reduce(function (a, k) { return a.concat(SFX[k].files.map(load)); }, [])); return readyP; }
  function whenIdle() { if (window.requestIdleCallback) requestIdleCallback(loadAll, { timeout: 1500 }); else setTimeout(loadAll, 300); }
  if (ac && CAN_FETCH) { if (document.readyState === 'complete') whenIdle(); else window.addEventListener('load', whenIdle, { once: true }); }

  /* ───────── 효과음 ───────── */
  var voices = {}, lastAt = {}, stats = { plays: 0, byName: {}, music: 0 };
  // 진짜 소리를 냈으면(또는 일부러 건너뛰었으면) true, 파일이 없거나 실패하면 false → 부르는 쪽이 합성음을 낸다
  function play(name, o) { try { return playNow(name, o); } catch (e) { return false; } }
  function playNow(name, o) {
    var d = SFX[name]; o = o || {};
    if (!d || !ac) return false;
    var have = d.files.map(function (f) { return buffers[f]; }).filter(Boolean);
    if (!have.length) return false;
    if (document.hidden) return true;                                   // 안 보이는 동안은 내지 않는다(합성음도 내지 않게 true)
    var now = ac.currentTime + (o.at || 0);
    if ((voices[name] || 0) >= (d.max || 4)) return true;               // 너무 많이 겹치면 건너뛴다
    if (lastAt[name] != null && Math.abs(now - lastAt[name]) < (d.gap || 0.025)) return true;
    lastAt[name] = now;
    var src = ac.createBufferSource(), g = ac.createGain(), out = g;
    src.buffer = have[Math.floor(Math.random() * have.length)];
    var jit = o.jit != null ? o.jit : (d.jit || 0);
    src.playbackRate.value = (d.rate || 1) * (o.rate || 1) * (1 + (Math.random() - 0.5) * jit);
    var vol = (d.vol != null ? d.vol : 1) * (o.vol != null ? o.vol : 1);
    g.gain.setValueAtTime(vol, now);
    var dur = o.dur || d.dur;
    if (dur) { g.gain.setValueAtTime(vol, now + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, now + dur); }
    src.connect(g);
    if (o.pan && ac.createStereoPanner) { var p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); out = p; }
    out.connect(sfxBus);
    voices[name] = (voices[name] || 0) + 1;
    src.onended = function () { voices[name] = Math.max(0, (voices[name] || 1) - 1); try { out.disconnect(); } catch (e) { /* */ } };
    src.start(now); if (dur) src.stop(now + dur + 0.02);
    stats.plays++; stats.byName[name] = (stats.byName[name] || 0) + 1;
    return true;
  }

  /* ───────── 배경음: 이름 하나만 돈다, 바꿀 때 서로 겹쳐 넘긴다(crossfade) ───────── */
  var cur = null, curNode = null, rate = 1;
  function fadeOut(node, sec) {
    if (!node) return;
    var t = ac.currentTime;
    try { node.g.gain.cancelScheduledValues(t); node.g.gain.setValueAtTime(node.g.gain.value, t); node.g.gain.linearRampToValueAtTime(0.0001, t + sec); node.src.stop(t + sec + 0.05); } catch (e) { /* 이미 멈춤 */ }
  }
  function music(name, o) {
    o = o || {};
    if (name === cur) return cur;
    cur = name || null;
    if (!ac) return cur;
    var fade = o.fade != null ? o.fade : 0.9;
    fadeOut(curNode, fade); curNode = null;
    if (!cur || !MUSIC[cur]) return cur;
    var want = cur;
    load(MUSIC[want].file).then(function (buf) {
      if (!buf || cur !== want || curNode) return;
      var src = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime + (o.delay || 0);
      src.buffer = buf; src.loop = true; src.playbackRate.value = rate;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(MUSIC[want].vol, t + (o.fadeIn != null ? o.fadeIn : 0.8));
      src.connect(g); g.connect(musicBus); src.start(t);
      src.onended = function () { try { g.disconnect(); } catch (e) { /* */ } };
      curNode = { name: want, src: src, g: g };
      stats.music++;
    });
    return cur;
  }
  // 롤러코스터가 빨라지면 음악도 조금씩 빨라진다(1 = 원래 빠르기)
  function musicRate(r) {
    rate = Math.max(0.5, Math.min(2, r || 1));
    if (curNode && ac) { try { curNode.src.playbackRate.setTargetAtTime(rate, ac.currentTime, 0.3); } catch (e) { /* */ } }
  }

  /* ───────── 열기 · 창 떠남 · 끄기(M) ───────── */
  var unlocked = false;
  function unlock() {
    if (!ac) return;
    unlocked = true;
    if (CAN_FETCH) loadAll();   // 손이 비기 전에 먼저 눌렀으면 지금 받는다
    if (ac.state === 'suspended' && !document.hidden) { try { var p = ac.resume(); if (p && p.catch) p.catch(function () { /* */ }); } catch (e) { /* */ } }
  }
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  document.addEventListener('visibilitychange', function () {
    if (!ac) return;
    try {
      if (document.hidden) { if (ac.state === 'running') ac.suspend(); }
      else if (unlocked) ac.resume();
    } catch (e) { /* */ }
  });

  var badge = null, badgeT = 0;
  function showBadge() {
    if (!document.body) return;
    if (!badge) {
      badge = document.createElement('div');
      badge.setAttribute('role', 'status');
      badge.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:99999;padding:8px 14px;border-radius:999px;background:rgba(30,34,48,.82);color:#fff;font:600 14px/1.2 system-ui,sans-serif;pointer-events:none;transition:opacity .25s;opacity:0';
      document.body.appendChild(badge);
    }
    badge.textContent = pref.muted ? '소리 끔 (M)' : '소리 켬 (M)';
    badge.style.opacity = '1';
    clearTimeout(badgeT); badgeT = setTimeout(function () { badge.style.opacity = '0'; }, 1200);
  }
  function mute(v) { pref.muted = v == null ? !pref.muted : !!v; applyGain(); savePref(); return pref.muted; }
  // 앱(index.html)의 소리 단추는 DL.audio.muted 를 바꾼다(ui.js) — 그 값을 여기 끄기와 하나로 묶는다(core.js 합성음도 같은 값을 본다)
  if (DL.audio) {
    try {
      pref.muted = !!DL.audio.muted;
      Object.defineProperty(DL.audio, 'muted', { configurable: true, enumerable: true, get: function () { return pref.muted; }, set: function (v) { mute(!!v); } });
    } catch (e) { /* 못 묶어도 각자 끈다 */ }
  }
  // M = 소리 끄기/켜기. 앱(index.html)은 M 이 '지도'라(ui.js) DL.UI 가 있으면 비켜 준다 — 앱에는 단추로 붙인다
  window.addEventListener('keydown', function (e) {
    if (e.code !== 'KeyM' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (DL.UI || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) || (e.target && e.target.isContentEditable)) return;
    mute(); showBadge();
  });

  DL.Sound = {
    ctx: function () { return ac; },
    sfxBus: function () { return sfxBus; },
    ready: function () { return loadAll(); },
    loaded: function () { return Object.keys(buffers).length; },          // 읽어 둔 파일 수(file:// 이면 0)
    has: function (name) { var d = SFX[name]; return !!(d && d.files.some(function (f) { return buffers[f]; })); },
    play: play,
    music: music,
    musicRate: musicRate,
    current: function () { return cur; },
    musicOn: function (name) { return !!(curNode && curNode.name === name); },   // 그 배경음이 진짜로 돌고 있나(합성 박자를 끌지 정할 때)
    preload: function (name) { return MUSIC[name] ? load(MUSIC[name].file) : Promise.resolve(null); },
    unlock: unlock,
    mute: mute,
    muted: function () { return pref.muted; },
    volume: function (v) { if (v) { ['master', 'music', 'sfx'].forEach(function (k) { if (typeof v[k] === 'number') pref[k] = Math.max(0, Math.min(1, v[k])); }); applyGain(); savePref(); } return { master: pref.master, music: pref.music, sfx: pref.sfx }; },
    stats: function () { return { plays: stats.plays, byName: Object.assign({}, stats.byName), music: stats.music, loaded: Object.keys(buffers).length, failed: failed, state: ac ? ac.state : 'none' }; },
    SFX: SFX, MUSIC: MUSIC
  };
})();
