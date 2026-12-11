/* raid-3d.js — 월드 보스 「롤롤이」 토벌 화면: 쿼터뷰(위에서 비스듬히) · 파스텔 놀이공원 원형 경기장 · 귀엽고 찰진 타격감 · HUD.
   규칙은 raid-core.js(DL.RaidCore), 스킬 숫자는 skills.js(DL.Skills), 스킬 그림은 skill-fx.js(DL.SkillFX). 여기는 그리기 · 입력 · 소리 · HUD 만.
   DL.Raid.mount(box, opts) → { destroy, state, ... }
     opts = { player: { name, color, level, skills: { dash:{level}, bubble:{level}, whirl:{level}, tide:{level} } },   // 없거나 0 = 잠김
              party: [{ name, color, level }], world: { bossName, hpMax, hpLeft }, onEnd(result), onQuit?, quitLabel?, autostart?, seed?,
              loadout?({ KeyQ: 스킬 id, KeyW, KeyE, KeyR } — 단축키 칸, 스킬 도감에서 고른 것. 들어올 때 한 번 읽고 싸우는 동안은 그대로. 없으면 skills.js 처음 칸),
              intro?(기본 true — 시작할 때 보스 등장 오프닝 약 5초, 클릭 · Space · Esc 로 건너뜀. 시험은 false),
              resultCard?(기본 true — false 면 끝 연출 뒤 결과 카드 없이 onEnd 만: 시연 흐름이 자기 결과 화면을 쓸 때) }
     result = { damage, partyDamage(파티 전체 — 내 것 포함), seconds, cleared, skillUse: { id: 횟수 }, ranking, rank, skipped }
     api = { destroy, state, start, skip, skipIntro, inIntro, result, ground, stats, fx, pause, press, scene, zoom, controls, timers, minimap, loadout, inner, force, quizView }
     보스 기믹(기획/31): 퀴즈 땅(바닥 칸 · 큰 글씨 · 위 문제 카드 · 터짐) · 2단계 변신(모습 · 어두워짐 · 금 · 가장자리 조각 떨어짐) — 규칙은 raid-core, 여기는 그림만
   조작(노트북) = 섬과 같은 moba-controls.js: 우클릭 = 걷기(누르고 있으면 계속) · 우클릭 롤롤이 · 정령 = 물총을 계속 · Q W E R = 겨누기 표시 → 왼쪽 클릭(또는 같은 키)으로 쓰기 ·
   우클릭 · Esc = 겨누기 취소 · D = 구르기(잠깐 무적) · Space = 카메라를 나에게 · Y = 카메라 고정 · 가장자리 = 화면 밀기. e.code 라 한글 자판도 된다.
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
  // 그림 비교판(?gfx=hi | toon, js/gfx.js) — 안 붙이면 null(예전 그대로). &cam=low 면 더 낮게 · 좁은 화각으로
  var GFX = DL.Gfx && DL.Gfx.mode ? DL.Gfx : null, FOV = 0.78;
  if (GFX && GFX.camLow) { PITCH = GFX.CAM_LOW.raid.pitch; DIST = GFX.CAM_LOW.raid.dist; FOV = GFX.CAM_LOW.raid.fov; }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function KD(id) { var S = DL.Skills; return S && S.kind ? S.kind(id) : id; }   // 그림 · 소리 · 동작은 모양으로(계열 스킬 = 같은 모양 물 스킬)
  function short(n) { n = Math.round(n); return n >= 10000 ? (n / 10000).toFixed(n >= 100000 ? 0 : 1) + '만' : fmt(n); }
  function mmss(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function jong(name) { var ch = String(name).charCodeAt(String(name).length - 1); return ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 !== 0; }
  function ga(name) { return name + (jong(name) ? '이' : '가'); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(k) { return 1 - (1 - k) * (1 - k); }

  /* ───────── 소리: CC0 효과음 · 배경음(sound.js)을 먼저, 파일이 없으면(file:// 등) 예전 합성음 ─────────
   * 이름(pew · splash · hit …)은 그대로라 부르는 곳은 안 바뀐다. 롤롤이 목소리 · 김 · 오프닝 웅 소리는 합성음 그대로(귀여운 목소리 = 우리 것). */
  function makeSound() {
    var SND = DL.Sound, ac = null, master = null, own = false;
    try {
      ac = SND && SND.ctx();
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); own = true; }
      master = ac.createGain(); master.gain.value = 0.7; master.connect(own ? ac.destination : SND.sfxBus());
    } catch (e) { ac = null; }
    function S(name, o) { return !!(SND && SND.play(name, o)); }   // 진짜 소리를 냈으면 true → 합성음은 건너뛴다
    if (SND) { SND.music(null); SND.preload('raid'); }             // 오프닝은 제 소리로(배경음 끔) · 싸움 음악은 미리 읽어 둔다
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
    function safe(fn) { return function () { if (!ac) return; try { if (ac.state === 'suspended' && !document.hidden) ac.resume(); fn.apply(null, arguments); } catch (e) { /* 소리가 막혀도 판은 돈다 */ } }; }
    var BASS = [98, 98, 130.8, 130.8, 110, 110, 87.3, 98];
    var MEL = [587.3, 784, 880, 784, 659.3, 587.3, 523.3, 587.3, 659.3, 784, 987.8, 880, 784, 659.3, 587.3, 523.3];
    return {
      beat: safe(function (n, k) {
        if (SND && SND.musicOn('raid')) return;   // 진짜 배경음이 돌면 합성 박자는 쉰다
        tone(120, 0.1, 'sine', 0.3, 0, 48);
        if (n % 2) noise(0.06, 2400, 0.06, 0, 'bandpass');
        noise(0.025, 9000, 0.025 + k * 0.02, 0.23, 'highpass');
        tone(BASS[n % 8], 0.32, 'triangle', 0.1);
        if (n % 2 === 0 || k > 0.5) marimba(MEL[n % 16], 0.05 + k * 0.02);
      }),
      pew: safe(function () { if (S('pew')) return; tone(1100, 0.06, 'square', 0.03, 0, 520); noise(0.04, 4000, 0.06, 0, 'highpass'); }),
      plop: safe(function () { if (S('plop')) return; tone(420, 0.12, 'sine', 0.18, 0, 980); }),
      pop: safe(function (big) { if (S('pop', { rate: big ? 0.8 : 1.1 })) { if (big) S('splash', { vol: 0.6 }); return; } tone(big ? 300 : 520, 0.1, 'sine', 0.22, 0, big ? 1300 : 1600); noise(big ? 0.3 : 0.15, 2600, big ? 0.35 : 0.2); }),
      splash: safe(function (k) { if (S(k > 0.6 ? 'splashBig' : 'splash', { vol: 0.45 + 0.55 * k })) return; noise(0.25 + k * 0.25, 1500 + k * 1500, 0.25 + k * 0.2, 0, 'lowpass', 400); tone(90, 0.18, 'sine', 0.25 * k, 0, 45); }),
      whoosh: safe(function () { if (S('whoosh')) { S('splash', { vol: 0.3, rate: 1.25 }); return; } noise(0.22, 600, 0.16, 0, 'bandpass', 3000); }),
      swirl: safe(function () { if (S('swirl')) return; for (var i = 0; i < 5; i++) tone(300 + i * 80, 0.12, 'sine', 0.05, i * 0.09, 600 + i * 90); noise(0.6, 900, 0.1, 0, 'bandpass', 2400); }),
      whomp: safe(function () { if (S('splashBig')) { S('thud', { rate: 0.8 }); return; } tone(140, 0.7, 'sine', 0.6, 0, 32); noise(0.9, 1200, 0.45, 0.02, 'lowpass', 200); tone(70, 0.5, 'triangle', 0.35, 0.05, 30); [523, 659, 784, 1046].forEach(function (f, i) { marimba(f, 0.07, 0.15 + i * 0.05); }); }),
      // 맞는 소리: 높낮이를 조금씩 바꾸고(같은 소리 반복이 덜 들리게) 콤보가 쌓일수록 살짝 높아진다(ck 0~1) · 내 치명타는 금속 '챙'을 한 겹 더
      hit: safe(function (crit, mine, ck) {
        var r = (crit ? 0.9 : 0.94) + Math.random() * 0.14 + (ck || 0) * 0.16, p = mine ? 1 : 0.4;
        if (S(crit ? 'crit' : 'hit', { vol: mine ? 1 : 0.4, pan: mine ? 0 : (Math.random() - 0.5) * 0.6, rate: r })) { if (crit && mine && !S('clang', { rate: 1.55 + Math.random() * 0.25, vol: 0.3 })) { tone(1870 * r, 0.22, 'triangle', 0.07, 0.005, 1790 * r); tone(2950 * r, 0.16, 'sine', 0.045, 0.005); } return; }
        tone(200 * r, 0.07, 'square', 0.06 * p, 0, 90 * r); noise(0.06, (crit ? 3400 : 1800) * r, (crit ? 0.3 : 0.18) * p); tone(70 * r, 0.09, 'sine', 0.35 * p, 0, 40);
        if (crit) { tone(1320 * r, 0.08, 'triangle', 0.08 * p, 0.01, 1760 * r); if (mine) { tone(1870 * r, 0.22, 'triangle', 0.07, 0.005, 1790 * r); tone(2950 * r, 0.16, 'sine', 0.045, 0.005); tone(4130 * r, 0.1, 'sine', 0.025, 0.005); } }   // 금속 '챙' = 어긋난 높은 음 몇 개
      }),
      warn: safe(function () { if (S('warn')) return; tone(660, 0.06, 'triangle', 0.06); tone(880, 0.06, 'triangle', 0.05, 0.08); }),
      slam: safe(function () { if (S('slam')) return; tone(90, 0.3, 'sine', 0.55, 0, 35); noise(0.3, 900, 0.35, 0, 'lowpass', 150); }),
      hurt: safe(function () { if (S('thud', { rate: 1.25 })) return; tone(520, 0.16, 'triangle', 0.16, 0, 260); noise(0.08, 1800, 0.15); }),
      dodge: safe(function () { if (S('whoosh', { rate: 1.3 })) return; noise(0.16, 1800, 0.12, 0, 'bandpass', 5000); tone(500, 0.08, 'sine', 0.05, 0, 900); }),
      boss: safe(function (kind) {
        if (kind === 'stagger') S('stun'); else if (kind === 'mad') S('clang', { rate: 0.8, vol: 0.5 });   // 목소리는 합성 그대로, 진짜 소리를 한 겹 더
        if (kind === 'stagger') voice([900, 700, 1000, 600, 800, 420], 0, 'triangle');
        else if (kind === 'mad') voice([300, 520, 380, 640], 0, 'square');
        else if (kind === 'hurt') voice([700, 1100], 0, 'triangle');
        else voice([420, 760, 520], 0, 'square');
      }),
      steam: safe(function () { noise(0.4, 5000, 0.05, 0, 'highpass'); }),
      revive: safe(function () { if (S('revive')) return; [659, 784, 988, 1319].forEach(function (f, i) { marimba(f, 0.1, i * 0.07); }); }),
      down: safe(function () { if (S('down')) return; tone(500, 0.5, 'triangle', 0.12, 0, 150); }),
      minion: safe(function () { if (S('pluck', { rate: 1.4, vol: 0.6 })) return; tone(1200, 0.05, 'square', 0.03, 0, 600); }),
      poof: safe(function () { if (S('pop', { rate: 1.3 })) return; noise(0.15, 3000, 0.12, 0, 'bandpass'); tone(880, 0.06, 'sine', 0.06, 0, 1400); }),
      win: safe(function () { if (SND) SND.music('result', { delay: 1.6, fadeIn: 1.2 }); if (S('jWin')) return; [523, 659, 784, 1046, 784, 1046, 1319].forEach(function (f, i) { marimba(f, 0.16, i * 0.11); tone(f / 2, 0.2, 'triangle', 0.06, i * 0.11); }); }),
      go: safe(function () { if (SND) SND.music('raid', { fadeIn: 0.4 }); if (S('jGo')) return; marimba(523, 0.14); marimba(659, 0.14, 0.12); marimba(784, 0.14, 0.24); marimba(1046, 0.18, 0.36); }),
      // 오프닝: 장면이 딱 바뀔 때 '뿅' · 낮게 웅 · 멀리서 레일 덜컹 · 귀엽게 화난 으르렁
      blip: safe(function (n) { if (S('blip', { rate: 0.9 + (n % 7) * 0.08 })) return; var f = [392, 523, 587, 659, 784, 880, 1046][n % 7]; tone(f, 0.07, 'square', 0.05); tone(f * 2, 0.05, 'sine', 0.04, 0.03); }),
      hum: safe(function () { tone(55, 2.6, 'sine', 0.16, 0, 50); tone(82, 2.4, 'triangle', 0.05, 0.1, 78); }),
      rattle: safe(function (k) { if (S('woodLight', { vol: 0.25 + 0.6 * k, rate: 1.2 })) return; noise(0.035, 2600, 0.05 + k * 0.1, 0, 'bandpass'); noise(0.035, 2000, 0.04 + k * 0.08, 0.07, 'bandpass'); tone(160, 0.05, 'square', 0.02 * k, 0, 120); }),
      roar: safe(function () { S('slam', { rate: 0.75, vol: 0.7 }); voice([380, 620, 470, 760, 520, 300], 0, 'square'); voice([760, 1240, 940, 1500], 0.02, 'triangle'); noise(0.5, 4500, 0.08, 0.05, 'highpass'); }),
      close: function () {
        if (SND && SND.current() === 'raid') SND.music(null);   // 결과 음악(result)은 다음 화면까지 이어 둔다
        try { if (master) master.disconnect(); if (own && ac && ac.close) ac.close(); } catch (e) { /* */ }
      }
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
        build(Object.assign({}, o2, { autostart: true, seed: null, intro: false }));   // 다시 도전은 오프닝 없이 바로
      });
    }
    build(opts || {});
    var api = {
      inner: function () { return outer.inner; },   // 시험용: 지금 판(다시 도전하면 바뀐다) — 옛 판이 다 치워졌는지 보려고
      destroy: function () { if (outer.inner) outer.inner.destroy(); },
      state: function () { return outer.inner.state(); }
    };
    ['start', 'skip', 'skipIntro', 'inIntro', 'ground', 'result', 'stats', 'fx', 'pause', 'press', 'scene', 'zoom', 'controls', 'timers', 'view', 'look', 'minimap', 'loadout', 'force', 'quizView'].forEach(function (k) { api[k] = function () { return outer.inner[k].apply(null, arguments); }; });
    return api;
  }

  function mountOnce(box, opts, again) {
    var B = window.BABYLON, R = DL.RaidCore, SK = DL.Skills, FX = DL.SkillFX, V3 = B.Vector3, MB = B.MeshBuilder, C3 = B.Color3;
    var o = Object.assign({}, opts || {});
    /* ── 진짜 파티(raid-net.js, 기획/28 D) ── opts.net 이 있으면 규칙 R 을 감싼 것을 쓴다:
       파티장 = 진짜 규칙 + 친구 명령 넣기 · 상태 보내기 / 친구 = 받은 상태로 그리는 거울 판(명령은 파티장에게). 그리기 · 입력 · 소리는 아래 그대로.
       net 이 있으면 창을 떠나도 멈추지 않고(남이 같이 싸운다), '다시 도전'은 파티장이 모두 함께 다시 시작한다. 없으면(혼자 · 봇 파티) 지금과 똑같다. */
    if (o.net) R = o.net.core(R);
    var player = o.player ? Object.assign({ name: '나', color: '#ff9f43', level: 1, skills: {} }, o.player) : DEMO.player;   // 안 주면 시연 기본값
    var party = (o.party || DEMO.party).slice(0, 3);
    var world = Object.assign({}, DEMO.world, o.world || {});
    var st = R.create({ seed: o.seed, player: player, party: party, world: world });
    var me = st.players[0], boss = st.boss;
    var sfx = makeSound(), alive = true, offs = [], ended = false, paused = false;
    function on(t, ev, fn, cap) { t.addEventListener(ev, fn, cap); offs.push(function () { t.removeEventListener(ev, fn, cap); }); }
    // 이 판이 거는 타이머는 모두 여기로 — 다시 도전 · 나가기(destroy) 때 남김없이 지운다
    var timers = new Set();
    function later(fn, ms) { var id = setTimeout(function () { timers.delete(id); if (alive) fn(); }, ms); timers.add(id); return id; }
    function unlater(id) { if (id != null) { clearTimeout(id); timers.delete(id); } }

    box.classList.add('rd');
    // 단축키 칸(스킬 도감에서 고른 것): 키 → 스킬. 스킬 칸 차례 · 글자와 조작 키가 모두 이것 하나를 읽는다
    var LOAD = {}; SK.SLOTS.forEach(function (c) { var id = (o.loadout || {})[c]; LOAD[c] = SK.get(id) ? id : SK.DEFAULT_LOADOUT[c]; });
    var slots = [{ id: 'basic', key: '우클릭', S: SK.BASIC }].concat(SK.SLOTS.map(function (c) { return { id: LOAD[c], key: SK.keyName(c), S: SK.get(LOAD[c]) }; })).concat([{ id: 'dodge', key: 'D', S: { name: '구르기', cd: R.CFG.dodgeCd, color: '#9fb4d8' } }]);
    // 잠긴 스킬이 어디서 열리나(skills.js where = 그 기구 점검대 · 산성비 오락기) — 섬 스킬 칸 · 도감과 같은 말
    function lockHint(id) { var f = SK.familyOf(id); return { short: f ? f.where : '다른 기구 점검대', long: f ? f.ride + ' 미니게임' : '' }; }
    box.innerHTML =
      '<canvas class="rd-canvas" aria-label="월드 보스 롤롤이 토벌"></canvas>' +
      '<div class="rd-hud">' +
      '<div class="rd-labels" data-labels><div class="rd-bsay" data-bsay>문제!</div></div>' +
      '<div class="rd-boss rd-panel">' +
        '<div class="rd-btop"><span class="rd-btag">월드 보스</span><b class="rd-bname">' + esc(world.bossName) + '</b><span class="rd-phase" data-phase>1단계</span><span class="rd-layer" data-layer>×24</span></div>' +
        '<div class="rd-bbar"><i class="rd-bnext" data-bnext></i><i class="rd-bghost" data-bghost></i><i class="rd-bcur" data-bcur></i><span class="rd-bpct" data-bpct>100%</span></div>' +
        '<div class="rd-btotal"><i data-btotal></i><b class="m50"><em>2단계</em></b><b class="m20"><em>폭주</em></b></div>' +
        '<div class="rd-stag" data-stag><span class="rd-stagt" data-stagt>기절 게이지 · 2단계부터</span><div class="rd-stagbar"><i data-stagi></i></div></div>' +
        '<div class="rd-world">섬 전체 HP <b data-world>' + fmt(world.hpLeft) + '</b> / ' + fmt(world.hpMax) + '</div>' +
      '</div>' +
      '<div class="rd-timer rd-panel"><span>남은 시간</span><b data-timer>3:00</b></div>' +
      '<div class="rd-side">' +
        '<div class="rd-tools">' + '<button type="button" class="rd-skip" data-skip title="발표자용: 싸움을 마무리 장면으로 넘겨요">시연: 넘기기</button>' +
          (o.onQuit ? '<button type="button" class="rd-quit" data-quit>' + esc(o.quitLabel || '나가기') + '</button>' : '') + '</div>' +
        '<div class="rd-party" data-party></div>' +
      '</div>' +
      '<div class="rd-meter rd-panel"><div class="rd-mh">파티 딜 순위</div><div data-meter></div></div>' +
      '<div class="rd-me rd-panel"><span class="rd-buff" data-buff hidden>정답 버프 ×' + R.CFG.quizBuffMul + ' <b data-bufft></b></span><div class="rd-mename"><span class="rd-lv">Lv' + me.level + '</span><b>' + esc(me.name) + '</b><span class="rd-mehp" data-mehp></span></div><div class="rd-hpbar"><i data-mebar></i></div></div>' +
      '<div class="rd-skills rd-panel">' + slots.map(function (sl) {
        var lv = sl.id === 'basic' || sl.id === 'dodge' ? null : me.skills[sl.id], tr = lv == null ? null : SK.tier(lv), locked = lv === 0, lh = locked ? lockHint(sl.id) : null;
        return '<div class="rd-slot' + (locked ? ' locked' : '') + (lv == null ? ' small' : '') + '" data-slot="' + sl.id + '" style="--sc:' + (sl.S.color || '#9fb4d8') + '"' +
          (locked ? ' title="' + esc(sl.S.name + ' — ' + lh.short + (lh.long ? ': ' + lh.long : '') + '로 열어요') + '"' : ' title="' + esc(sl.S.name + (sl.S.desc ? ' — ' + sl.S.desc : '')) + '"') + '>' +
          '<span class="rd-sbox"><span class="ic">' + (locked ? ICON.lock : ICON[sl.id] || ICON[KD(sl.id)]) + '</span><i class="cd"></i><span class="cdn"></span>' +
          '<kbd>' + esc(sl.key) + '</kbd>' + (lv ? '<span class="lv" style="--tc:' + SK.TIERS[tr].color + '">Lv' + lv + '</span>' : '') + '</span>' +
          '<span class="nm">' + esc(locked ? lh.short : sl.S.name) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="rd-keys" data-keys aria-hidden="true"><span><b>우클릭</b> 이동</span><span><b>우클릭</b> 공격</span><span><kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>R</kbd> 누르고 클릭</span><span><kbd>D</kbd> 구르기</span><span><kbd>Space</kbd> 카메라 나에게</span></div>' +
      '<div class="rd-quiz" data-quiz aria-live="polite"><div class="rd-qtop"><span class="rd-qtag">' + esc(world.bossName) + '의 문제</span><span class="rd-qno" data-qno></span><span class="rd-qf" data-qf hidden></span></div>' +
        '<b class="rd-qtext" data-qtext></b><div class="rd-qans" data-qans></div><div class="rd-qhint" data-qhint></div>' +
        '<div class="rd-qbar"><span class="rd-qtrack"><i data-qbar></i></span><b data-qsec></b></div></div>' +
      '<div class="rd-callout" data-callout></div><div class="rd-big" data-big></div><div class="rd-tip rd-panel" data-tip></div>' +
      '<div class="rd-combo" data-combo aria-hidden="true"><span>콤보</span><b data-combon>0</b></div>' +
      '<div class="rd-hurt" data-hurt></div><div class="rd-down rd-panel" data-down hidden></div>' +
      '<div class="rd-cine" data-cine aria-hidden="true"><i class="rd-lb t"></i><i class="rd-lb b"></i><div class="rd-flash" data-flash></div>' +
        '<div class="rd-namecard" data-namecard><small>12월 월드 보스</small><b>' + esc(world.bossName) + '</b><span>정비동에서 폭주한 코스터 차량</span></div>' +
        '<button type="button" class="rd-introskip" data-introskip>건너뛰기 <kbd>Space</kbd></button></div>' +
      '<div class="rd-pause" data-pause hidden><b>잠깐 멈춤</b><span>클릭하면 이어서 싸워요</span></div>' +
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
    var cam = new B.FreeCamera('cam', new V3(-12, 18, -12), scene); cam.minZ = 0.5; cam.maxZ = 300; cam.fov = FOV;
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
    var gfxOut = GFX ? GFX.apply(scene, { kind: 'raid', sun: sun, hemi: hemi, sg: shadows, cameras: [cam] }) : null;   // 그림 비교판일 때만
    // 맞을 때 화면 번쩍(밝기)이 모든 재질을 다시 준비시키지 않게 · 느린 노트북이면 품질을 차례로 내리고 빨라지면 되돌린다(js/gfx.js — 섬과 같은 규칙)
    if (DL.Gfx && DL.Gfx.soloImageProcessing) DL.Gfx.soloImageProcessing(pipe, scene);
    var aq = DL.Gfx && DL.Gfx.autoQuality ? DL.Gfx.autoQuality({ key: 'raid', steps: DL.Gfx.qualitySteps({ engine: engine, pipe: pipe, gfx: gfxOut, sg: shadows }), enabled: function () { return alive && !paused; } }) : null;
    var GLOWK = GFX ? GFX.TUNE.raid.glowK : 1;   // 그림 비교판: 재질이 스스로 빛나는 기운을 줄여 빛 · 그림자가 모양을 그리게

    var mats = {};
    function mat(hex, glowK, alpha, opt) {
      var k = hex + '|' + (glowK || 0) + '|' + (alpha || 1) + '|' + (opt || '');
      if (mats[k]) return mats[k];
      var m = new B.StandardMaterial('m' + k, scene);
      m.diffuseColor = C3.FromHexString(hex); m.specularColor = new C3(0.06, 0.06, 0.06);
      m.emissiveColor = C3.FromHexString(hex).scale((glowK || 0.08) * GLOWK);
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
    /* 소품 빚기 도우미(섬 3차): 조각마다 꼭짓점 색을 칠해 한 메시로 합친다 → 등불 · 관람차가 그리기 몇 번 */
    function vpaint(m, hex) { var q = C3.FromHexString(hex), n = m.getTotalVertices(), a = new Float32Array(n * 4); for (var i = 0; i < n; i++) { a[i * 4] = q.r; a[i * 4 + 1] = q.g; a[i * 4 + 2] = q.b; a[i * 4 + 3] = 1; } m.setVerticesData(B.VertexBuffer.ColorKind, a, false); return m; }
    var vcMats = {};
    function vcMat(glowK, lit) {   // 꼭짓점 색을 쓰는 흰 재질(장난감처럼 살짝 반질) · lit = 빛 안 받고 스스로 빛남(꼬마전구)
      var key = (glowK || 0) + (lit ? 'L' : ''); if (vcMats[key]) return vcMats[key];
      var m = new B.StandardMaterial('vc' + key, scene); m.diffuseColor = C3.White(); m.specularColor = new C3(0.22, 0.22, 0.22); m.specularPower = 40;
      m.emissiveColor = new C3(glowK || 0.1, glowK || 0.1, glowK || 0.1);
      if (lit) { m.disableLighting = true; m.emissiveColor = C3.White(); m.diffuseColor = C3.Black(); }
      return (vcMats[key] = m);
    }
    function vmerge(list, name, parent, glowK, lit) { var m = B.Mesh.MergeMeshes(list, true, true); m.name = name; m.material = vcMat(glowK, lit); m.isPickable = false; if (parent) m.parent = parent; return m; }
    function rod(a, b, d, tess) {   // a → b 를 잇는 둥근 막대
      var dir = b.subtract(a), len = dir.length(), m = MB.CreateCylinder('rod', { height: len, diameter: d, tessellation: tess || 8 }, scene);
      m.position = a.add(b).scale(0.5); dir.normalize();
      var ax = V3.Cross(V3.Up(), dir), s = ax.length();
      m.rotationQuaternion = s < 1e-5 ? (dir.y < 0 ? B.Quaternion.RotationAxis(V3.Right(), Math.PI) : B.Quaternion.Identity()) : B.Quaternion.RotationAxis(ax.scale(1 / s), Math.acos(clamp(V3.Dot(V3.Up(), dir), -1, 1)));
      return m;
    }
    function piece(m, x, y, z, hex, rx, ry, rz) { m.position.set(x, y, z); if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0); return vpaint(m, hex); }

    /* ───────── 경기장: 타일 바닥 · 하얀 울타리 · 풍선 · 가장자리를 휘감는 레일 · 응원하는 관객 ───────── */
    var AR = R.CFG.arenaR, FLOOR = null;   // AR = 처음 경기장 반지름(그림 크기). 지금 싸울 수 있는 반지름은 st.arenaR(변신 뒤 13.5)
    // 섬 3차(기획/28 B · 토벌 경기장 소품): 유약 바른 둥근 타일(타일마다 가운데가 밝은 그러데이션 · 테두리 그늘 · 반짝 점) · 줄눈 ·
    //   가운데 하모니아 톱니 안에 물결 무늬 · 바깥 테두리 띠 = 분홍 · 크림 번갈아 + 작은 별. 테두리 = 크림 둥근 턱 + 금빛 구슬 띠 + 줄무늬 옆면
    function shade(hex, k) { var q = C3.FromHexString(hex); return k > 0 ? C3.Lerp(q, C3.White(), k).toHexString() : q.scale(1 + k).toHexString(); }
    (function floor() {
      var W = 2048, t = new B.DynamicTexture('tiles', { width: W, height: W }, scene, true), c = t.getContext(), cx = 512, TAU2 = Math.PI * 2;
      c.save(); c.scale(W / 1024, W / 1024);   // 1024 기준 좌표로 그리고 2048 로 찍는다(줄눈이 또렷하게)
      c.fillStyle = '#fffaf3'; c.fillRect(0, 0, 1024, 1024);   // 줄눈 색
      var bands = [[0, 76], [80, 150], [150, 230], [230, 315], [315, 400], [400, 470], [470, 512]];
      function sector(r0, r1, a0, a1, g) {   // 줄눈만큼 안으로 줄인 부채꼴 타일
        var ga0 = g / r1, ga1 = g / Math.max(r0, 1);
        c.beginPath();
        c.arc(cx, cx, r1 - g, a0 + ga0, a1 - ga0);
        c.arc(cx, cx, Math.max(r0 + g, 1), a1 - ga1, a0 + ga1, true);
        c.closePath();
      }
      bands.forEach(function (bd, bi) {
        if (bi === 0) return;
        var segs = Math.round(bd[1] / 22) * 2;
        for (var s = 0; s < segs; s++) {
          var a0 = s / segs * TAU2, a1 = (s + 1) / segs * TAU2, am = (a0 + a1) / 2, rm = (bd[0] + bd[1]) / 2;
          var col = bi === 6 ? (s % 2 ? '#ffc4d2' : '#fff0e6') : PAL.tiles[(s + bi) % 2 === 0 ? 0 : 1 + (bi % 4)];
          var tx = cx + Math.cos(am) * rm, ty = cx + Math.sin(am) * rm, gr = c.createRadialGradient(tx - 6, ty - 6, 2, tx, ty, (bd[1] - bd[0]) * 0.9);
          gr.addColorStop(0, shade(col, 0.45)); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col, -0.07));
          sector(bd[0], bd[1], a0, a1, 3.2); c.fillStyle = gr; c.fill();
          c.strokeStyle = shade(col, -0.12); c.lineWidth = 1.6; c.stroke();
          // 유약 반짝: 타일 바깥쪽에 작은 흰 타원
          var hr = rm + (bd[1] - bd[0]) * 0.18, ha = am - 0.25 / (bi + 1);
          c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(cx + Math.cos(ha) * hr, cx + Math.sin(ha) * hr, 4.5, 2.2, am + Math.PI / 2, 0, TAU2); c.fill();
          if (bi === 6 && s % 2 === 0) {   // 테두리 띠: 크림 타일 위 작은 금빛 별
            c.fillStyle = '#ffd36b'; c.beginPath();
            for (var p = 0; p < 10; p++) { var pa = -Math.PI / 2 + p * Math.PI / 5, pr = p % 2 ? 3.2 : 7.5; c.lineTo(tx + Math.cos(pa) * pr, ty + Math.sin(pa) * pr); }
            c.closePath(); c.fill();
          }
        }
      });
      // 띠 사이 금빛 가는 고리(줄눈 위 장식)
      [150, 315, 470].forEach(function (r) { c.strokeStyle = 'rgba(232,186,92,0.7)'; c.lineWidth = 2.4; c.beginPath(); c.arc(cx, cx, r, 0, TAU2); c.stroke(); });
      // 가운데: 하모니아 톱니(금빛 · 이 16개) 안에 물결 무늬 원
      c.fillStyle = '#f2c766'; c.beginPath();
      for (var k = 0; k < 64; k++) { var ka = k / 64 * TAU2, kr = (k % 4 < 2) ? 78 : 70; c.lineTo(cx + Math.cos(ka) * kr, cx + Math.sin(ka) * kr); }
      c.closePath(); c.fill(); c.strokeStyle = '#d9a63e'; c.lineWidth = 2; c.stroke();
      var wg = c.createRadialGradient(cx - 14, cx - 14, 6, cx, cx, 64); wg.addColorStop(0, '#e6f7ff'); wg.addColorStop(1, '#9fdcff');
      c.fillStyle = wg; c.beginPath(); c.arc(cx, cx, 62, 0, TAU2); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.beginPath(); c.arc(cx, cx, 62, 0, TAU2); c.stroke();
      c.lineWidth = 7; c.lineCap = 'round';
      [-18, 0, 18].forEach(function (dy) { c.beginPath(); for (var x = -42; x <= 42; x += 3) c.lineTo(cx + x, cx + dy + Math.sin(x / 8) * 6); c.stroke(); });
      for (var bb = 0; bb < 8; bb++) { var ba = bb / 8 * TAU2 + 0.2; c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(cx + Math.cos(ba) * 50, cx + Math.sin(ba) * 50, 2.6, 0, TAU2); c.fill(); }
      c.restore();
      t.update(); t.anisotropicFilteringLevel = 8;
      var top = MB.CreateDisc('floor', { radius: AR + 0.9, tessellation: 96 }, scene); top.rotation.x = Math.PI / 2; top.position.y = 0;
      var fm = new B.StandardMaterial('floorM', scene); fm.diffuseTexture = t; fm.specularColor = new C3(0.16, 0.16, 0.16); fm.specularPower = 40; fm.emissiveColor = new C3(0.06, 0.05, 0.07);
      top.material = fm; top.receiveShadows = true; top.isPickable = false;
      // 옆면: 분홍 · 크림 세로 줄무늬(케이크 옆면처럼) · 위 = 크림 둥근 턱 · 안쪽 금빛 구슬 띠 · 아래 분홍 받침 턱
      var stx = new B.DynamicTexture('rimStripe', { width: 256, height: 16 }, scene, true), sc = stx.getContext();
      for (var sx = 0; sx < 16; sx++) { sc.fillStyle = sx % 2 ? '#fff3e6' : PAL.rimSide; sc.fillRect(sx * 16, 0, 16, 16); }
      stx.update(); stx.uScale = 9;
      var side = MB.CreateCylinder('floorSide', { height: 0.6, diameter: (AR + 0.9) * 2, tessellation: 96, cap: B.Mesh.NO_CAP }, scene); side.position.y = -0.31;
      var sm = new B.StandardMaterial('floorSideM', scene); sm.diffuseTexture = stx; sm.specularColor = new C3(0.1, 0.1, 0.1); sm.emissiveColor = new C3(0.14, 0.12, 0.13);
      side.material = sm; side.receiveShadows = true; side.isPickable = false;
      var rim = MB.CreateTorus('rim', { diameter: (AR + 0.9) * 2, thickness: 0.5, tessellation: 96 }, scene); rim.position.y = 0.04; rim.scaling.y = 0.75; rim.material = mat('#fff6ea', 0.3, 1, 'soft'); rim.receiveShadows = true; rim.isPickable = false;
      var bead = MB.CreateTorus('rimBead', { diameter: (AR + 0.45) * 2, thickness: 0.12, tessellation: 96 }, scene); bead.position.y = 0.03; bead.material = mat('#ffd36b', 0.28); bead.isPickable = false;
      var lip = MB.CreateTorus('rimLip', { diameter: (AR + 0.95) * 2, thickness: 0.3, tessellation: 96 }, scene); lip.position.y = -0.58; lip.material = mat(PAL.rimSide, 0.2); lip.isPickable = false;
      // 바깥 잔디 · 산책길
      var g = MB.CreateDisc('grass', { radius: 90, tessellation: 64 }, scene); g.rotation.x = Math.PI / 2; g.position.y = -0.62; g.material = mat(PAL.grass, 0.2); g.receiveShadows = true;
      var pth = MB.CreateTorus('walk', { diameter: 46, thickness: 4.5, tessellation: 80 }, scene); pth.scaling.y = 0.02; pth.position.y = -0.6; pth.material = mat(PAL.path, 0.2); pth.receiveShadows = true;
      FLOOR = { top: top, side: side, rim: rim, bead: bead, lip: lip, fm: fm, sm: sm, R0: AR + 0.9 };   // 2단계 변신이 바깥 띠를 떼어 낼 때 쓴다(아래 transformFx)
    })();
    /* 찰흙 소품(코드로 만든 울타리 · 레일 · 나무 · 관객 · 부서진 레일)은 모아 둔다: CC0 모델(models.js)이 오면 치우고 모델로 바꾼다.
       모델을 못 읽으면(로더 없음 · 오류) 그대로 남아 대역이 된다. 아래 modelUp() */
    var clay = [];
    function recording(fn) {
      var a = scene.onNewMeshAddedObservable.add(function (m) { clay.push(m); }), b = scene.onNewTransformNodeAddedObservable.add(function (n) { clay.push(n); });
      try { return fn(); } finally { scene.onNewMeshAddedObservable.remove(a); scene.onNewTransformNodeAddedObservable.remove(b); }
    }
    // 모양 원본
    // 풍선(섬 3차): 물방울 꼴(아래가 좁은 돌림 단면) + 묶은 매듭 하나로 · 끈 = 꼬불꼬불 리본 · 묶음 아래 금빛 추
    (function balloonProtos() {
      var prof = [new V3(0, -0.62, 0), new V3(0.07, -0.6, 0), new V3(0.04, -0.55, 0), new V3(0.03, -0.51, 0)];
      for (var k = 0; k <= 14; k++) { var u = k / 14, y = -0.5 + u, r = 0.43 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.05)), 0.75) * (0.82 + 0.18 * u); prof.push(new V3(Math.max(r, 0.03), y, 0)); }
      prof.push(new V3(0, 0.52, 0));
      PAL.balloons.forEach(function (c, i) { var bm = MB.CreateLathe('bl', { shape: prof, tessellation: 18, closed: false }, scene); bm.position.y = 0.08; bm.bakeCurrentTransformIntoVertices(); proto('balloon' + i, bm, mat(c, 0.3, 1, 'soft'), true); });
      var curl = []; for (var j = 0; j <= 48; j++) { var tt = j / 48; curl.push(new V3(Math.sin(tt * Math.PI * 5) * 0.035, 0.8 - tt * 1.6, Math.cos(tt * Math.PI * 5) * 0.035)); }
      proto('string', MB.CreateTube('bs', { path: curl, radius: 0.014, tessellation: 4 }, scene), mat('#ffffff', 0.5));
      var wt = MB.CreateCylinder('bwt', { height: 0.22, diameterTop: 0.2, diameterBottom: 0.3, tessellation: 12 }, scene);
      proto('bweight', wt, mat('#ffd36b', 0.25), true);
    })();
    recording(function () {
      proto('post', MB.CreateCylinder('po', { height: 1.0, diameter: 0.16, tessellation: 8 }, scene), mat(PAL.post, 0.3), true);
      proto('cap', MB.CreateSphere('pc', { diameter: 0.26, segments: 8 }, scene), mat(PAL.fence, 0.3));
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
    });

    // 하얀 울타리 + 풍선 묶음
    var balloons = [];
    (function fence() {
      var r = AR + 0.55, n = 56;
      recording(function () {
        for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; inst('post', Math.sin(a) * r, 0.5, Math.cos(a) * r); inst('cap', Math.sin(a) * r, 1.02, Math.cos(a) * r); }
        [0.4, 0.8].forEach(function (y) { var bar = MB.CreateTorus('bar', { diameter: r * 2, thickness: 0.08, tessellation: 96 }, scene); bar.position.y = y; bar.material = mat(PAL.fence, 0.3); bar.isPickable = false; });
      });
      for (var k = 0; k < 10; k++) {
        var a2 = (k + 0.5) / 10 * Math.PI * 2, n2 = new B.TransformNode('bal', scene);
        n2.position.set(Math.sin(a2) * r, 1.0, Math.cos(a2) * r);
        for (var j = 0; j < 3; j++) {
          var bx = (j - 1) * 0.46, bh = 2.4 + (j % 2) * 0.45;
          var bi2 = inst('balloon' + ((k + j) % 6), bx, bh, 0, n2); bi2.rotation.z = -bx * 0.35; bi2.rotation.y = j * 1.3;
          var s = inst('string', bx * 0.5, (bh - 0.35) / 2, 0, n2); s.rotation.z = -bx * 0.3; s.scaling.y = (bh - 0.65) / 1.6;   // 추(0.15) → 매듭(bh − 0.5)
        }
        inst('bweight', 0, 0.11, 0, n2);
        balloons.push({ n: n2, ph: k * 1.7 });
      }
    })();
    // 가장자리를 휘감는 나무 레일(출렁출렁 높이가 바뀌는 코스터 길) + 작은 열차
    var railPath = [], RR = AR + 3.2;
    function railAt(a) { return new V3(Math.sin(a) * RR, 1.6 + 1.1 * Math.sin(a * 3) + 0.5 * Math.sin(a * 7), Math.cos(a) * RR); }
    for (var ri = 0; ri <= 180; ri++) railPath.push(railAt(ri / 180 * Math.PI * 2));
    var LOOP_A = Math.PI * 0.35;   // 레일이 한 바퀴 크게 도는 곳(장식)
    recording(function rails() {
      [-0.36, 0.36].forEach(function (off) {
        var p = railPath.map(function (v) { var d = Math.hypot(v.x, v.z); return new V3(v.x / d * (d + off), v.y + 0.2, v.z / d * (d + off)); });
        var tb = MB.CreateTube('rail', { path: p, radius: 0.09, tessellation: 8 }, scene); tb.material = mat(PAL.rail, 0.25, 1, 'soft'); tb.isPickable = false; caster(tb);
      });
      for (var j = 0; j < 120; j++) {
        var a = j / 120 * Math.PI * 2, v = railAt(a), t = inst('tie', v.x, v.y + 0.1, v.z); t.rotation.y = a + Math.PI / 2;
        if (j % 5 === 0) { var s = inst('support', v.x, v.y / 2, v.z); s.scaling.y = v.y; }
      }
      // 레일이 한 바퀴 크게 도는 곳(장식)
      var loop = MB.CreateTorus('loop', { diameter: 5.2, thickness: 0.18, tessellation: 48 }, scene); var la = LOOP_A, lv = railAt(la);
      loop.position.set(lv.x * 1.08, lv.y + 2.6, lv.z * 1.08); loop.rotation.set(Math.PI / 2, la, 0); loop.material = mat(PAL.rail, 0.25, 1, 'soft'); caster(loop);
    });
    var train = [], trainGap = 0.075;   // 열차 칸 사이(레일 위 각도) — 모델 칸이 길면 modelUp 이 늘린다
    (function miniTrain() {
      for (var i = 0; i < 3; i++) {
        var n = new B.TransformNode('tr', scene), body = MB.CreateCapsule('tb', { height: 1.3, radius: 0.42, tessellation: 12 }, scene);
        body.parent = n; body.rotation.x = Math.PI / 2; body.position.y = 0.55; body.scaling.set(1, 0.8, 1); body.material = mat(PAL.cars[i % 3], 0.15, 1, 'soft'); caster(body);
        var hd = sph('rider', 0.4, PAL.skin, 0.2); hd.parent = n; hd.position.y = 1.0;
        clay.push(body, hd);   // 칸 노드(n)는 남기고 몸만 모델로 바꾼다
        train.push(n);
      }
    })();
    // 관객: 동글동글한 사람들이 울타리 밖에서 통통 뛰며 응원
    var crowd = [], cheer = 0;
    recording(function people() {
      for (var i = 0; i < 64; i++) {
        var a = (i + hash(i, 3) * 0.6) / 64 * Math.PI * 2, r = AR + 5.6 + hash(i, 9) * 3.2;
        if (Math.abs(Math.sin(a - Math.PI * 0.35)) < 0.08) continue;
        var n = new B.TransformNode('cw', scene); n.position.set(Math.sin(a) * r, -0.6, Math.cos(a) * r); n.rotation.y = a + Math.PI;
        var s = 0.9 + hash(i, 5) * 0.5; n.scaling.setAll(s);
        inst('crowd' + (i % 6), 0, 0.55, 0, n); inst('dot', 0.15, 0.75, 0.38, n); inst('dot', -0.15, 0.75, 0.38, n);
        crowd.push({ n: n, ph: hash(i, 11) * 6, y0: -0.6, sp: 6 + hash(i, 13) * 4 });
      }
    });
    // 바깥 나무 · 꽃 · 먼 관람차 (나무 · 꽃 자리는 모델로 바꿔도 같은 자리: treeAt · flowerAt)
    function treeAt(i) { var a = hash(i, 21) * Math.PI * 2, r = 27 + hash(i, 23) * 26; return { x: Math.sin(a) * r, z: Math.cos(a) * r, s: 0.8 + hash(i, 25) * 0.8 }; }
    function flowerAt(j) { var a2 = hash(j, 31) * Math.PI * 2, r2 = 24 + hash(j, 33) * 20; return { x: Math.sin(a2) * r2, z: Math.cos(a2) * r2 }; }
    var wheelCabs = [];   // 먼 관람차 곤돌라(바퀴가 돌아도 똑바로)
    (function outside() {
      recording(function () {
        for (var i = 0; i < 70; i++) {
          var tp = treeAt(i), n = new B.TransformNode('tree', scene);
          n.position.set(tp.x, -0.6, tp.z); n.scaling.setAll(tp.s);
          inst('trunk', 0, 0.6, 0, n); inst('crownA', 0, 2.0, 0, n); inst('crownB', 0.3, 3.0, -0.1, n);
        }
        for (var j = 0; j < 90; j++) { var fp = flowerAt(j); inst('flower' + (j % 3), fp.x, -0.5, fp.z); }
      });
      // 먼 관람차(섬 3차) — 섬 지도 '관람차' 줄: "섬에서 가장 높은 언덕 위에 선 태양광 관람차" → 곤돌라 지붕에 작은 태양광 판.
      //   서 있는 틀(A자 다리 둘 · 가로대 · 둥근 받침 · 매표 부스)은 돌지 않고, 바퀴(테 두 겹 · 바퀴살 · 축 · 테두리 꼬마전구)만 돈다. 곤돌라는 늘 똑바로 매달린다
      var WP = new V3(30, 11, 34), stand = new B.TransformNode('wheelStand', scene); stand.position.copyFrom(WP); stand.rotation.y = -Math.PI / 4;
      var sp2 = [];
      [-1, 1].forEach(function (sz) {
        [-1, 1].forEach(function (sd) { sp2.push(vpaint(rod(new V3(sd * 4.6, -11.3, sz * 1.9), new V3(0, 0, sz * 1.15), 0.5, 10), '#ffffff')); });
        sp2.push(vpaint(rod(new V3(-2.7, -5, sz * 1.62), new V3(2.7, -5, sz * 1.62), 0.26, 8), '#ffd6e0'));
        sp2.push(vpaint(rod(new V3(-3.8, -9.4, sz * 1.82), new V3(3.8, -9.4, sz * 1.82), 0.26, 8), '#ffd6e0'));
      });
      sp2.push(piece(MB.CreateCylinder('wb', { height: 0.5, diameter: 11, tessellation: 32 }, scene), 0, -11.4, 0, '#fff3e6'));
      sp2.push(piece(MB.CreateTorus('wb', { diameter: 11, thickness: 0.36, tessellation: 40 }, scene), 0, -11.15, 0, '#ffb3c7'));
      sp2.push(piece(MB.CreateBox('wb', { width: 2.2, height: 1.8, depth: 1.6 }, scene), 3.4, -10.3, 3.2, '#fff3e6'));
      sp2.push(piece(MB.CreateCylinder('wb', { height: 0.7, diameterTop: 0.3, diameterBottom: 3.3, tessellation: 4 }, scene), 3.4, -9.05, 3.2, '#ff8fa3', 0, Math.PI / 4));
      var standM = vmerge(sp2, 'wstand', stand, 0.12); standM.freezeWorldMatrix();
      var wheel = new B.TransformNode('wheel', scene); wheel.parent = stand;
      var wp = [], wl = [];
      [-0.7, 0.7].forEach(function (z) {
        wp.push(piece(MB.CreateTorus('wr', { diameter: 20, thickness: 0.36, tessellation: 64 }, scene), 0, 0, z, '#ffb3c7', Math.PI / 2));
        wp.push(piece(MB.CreateTorus('wr', { diameter: 13, thickness: 0.18, tessellation: 48 }, scene), 0, 0, z, '#ffd6e0', Math.PI / 2));
        for (var s3 = 0; s3 < 10; s3++) { var a3 = s3 * Math.PI / 5; wp.push(vpaint(rod(new V3(0, 0, z * 0.9), new V3(Math.sin(a3) * 10, Math.cos(a3) * 10, z), 0.14, 6), '#ffffff')); }
        for (var l3 = 0; l3 < 30; l3++) { var a4 = (l3 + 0.5) / 30 * Math.PI * 2; wl.push(piece(MB.CreateSphere('wl', { diameter: 0.3, segments: 4 }, scene), Math.sin(a4) * 10, Math.cos(a4) * 10, z * 1.3, l3 % 2 ? '#fff1b0' : '#ffc4d8')); }
      });
      for (var s4 = 0; s4 < 10; s4++) { var a5 = s4 * Math.PI / 5; wp.push(vpaint(rod(new V3(Math.sin(a5) * 10, Math.cos(a5) * 10, -0.75), new V3(Math.sin(a5) * 10, Math.cos(a5) * 10, 0.75), 0.18, 6), '#ffffff')); }
      wp.push(piece(MB.CreateCylinder('wh', { height: 2.0, diameter: 1.9, tessellation: 20 }, scene), 0, 0, 0, '#fff3e6', Math.PI / 2));
      wp.push(piece(MB.CreateCylinder('wh', { height: 2.5, diameter: 0.9, tessellation: 16 }, scene), 0, 0, 0, '#ffd36b', Math.PI / 2));
      vmerge(wp, 'wbody', wheel, 0.14);
      vmerge(wl, 'wlights', wheel, 0, true);
      // 곤돌라: 매다는 고리 · 둥근 지붕(태양광 판) · 몸(그 칸 색) · 창 띠 · 바닥
      for (var s2 = 0; s2 < 10; s2++) {
        var an = s2 * Math.PI / 5, cn = new B.TransformNode('wcab', scene); cn.parent = wheel; cn.position.set(Math.sin(an) * 10, Math.cos(an) * 10, 0);
        var col = PAL.balloons[s2 % 6], cp = [];
        cp.push(piece(MB.CreateCylinder('c', { height: 0.9, diameter: 0.14, tessellation: 6 }, scene), 0, -0.45, 0, '#ffffff'));
        cp.push(piece(MB.CreateSphere('c', { diameter: 1.8, segments: 10, slice: 0.5 }, scene), 0, -1.0, 0, '#fff6ea', 0, 0, 0));
        cp.push(piece(MB.CreateBox('c', { width: 0.95, height: 0.06, depth: 0.75 }, scene), 0, -0.2, 0, '#4a6fb0', 0, 0, -0.18));
        cp.push(piece(MB.CreateCylinder('c', { height: 1.2, diameterTop: 1.75, diameterBottom: 1.45, tessellation: 14 }, scene), 0, -1.62, 0, col));
        cp.push(piece(MB.CreateCylinder('c', { height: 0.42, diameter: 1.72, tessellation: 14 }, scene), 0, -1.42, 0, '#e3f5ff'));
        cp.push(piece(MB.CreateCylinder('c', { height: 0.16, diameter: 1.6, tessellation: 14 }, scene), 0, -2.26, 0, '#fff6ea'));
        vmerge(cp, 'wcabm', cn, 0.14);
        wheelCabs.push(cn);
      }
      outsideWheel = wheel;
    })();
    var outsideWheel;
    // 경기장 등불 여섯: 싸울 땐 은은하게, 오프닝(불 꺼진 경기장)에선 깜빡깜빡
    var lamps = [];
    (function lampPosts() {
      for (var i = 0; i < 6; i++) {
        var a = (i + 0.25) / 6 * Math.PI * 2, r = AR + 1.9, n = new B.TransformNode('lamp', scene);
        n.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); n.rotation.y = a + Math.PI;
        // 섬 3차: 공원 등 — 둥근 받침 두 단 · 분홍 띠 · 가는 기둥(마디 고리) · 꼭대기 구슬 · 말린 팔(꼬불 장식) · 육각 등갓 · 등 테 기둥 여섯 · 꼭지 · 아래 방울. 몸은 한 메시(꼭짓점 색)
        var CRM = '#fff3df', PNK = '#ff8fa3', GLD = '#ffd36b', lp = [], LX = 0.95, LY = 3.86;
        lp.push(piece(MB.CreateCylinder('lp', { height: 0.28, diameterTop: 0.6, diameterBottom: 0.78, tessellation: 18 }, scene), 0, 0.14, 0, CRM));
        lp.push(piece(MB.CreateTorus('lp', { diameter: 0.64, thickness: 0.1, tessellation: 20 }, scene), 0, 0.3, 0, PNK));
        lp.push(piece(MB.CreateCylinder('lp', { height: 0.4, diameterTop: 0.26, diameterBottom: 0.48, tessellation: 16 }, scene), 0, 0.52, 0, CRM));
        lp.push(piece(MB.CreateCylinder('lp', { height: 3.4, diameterTop: 0.13, diameterBottom: 0.2, tessellation: 10 }, scene), 0, 2.38, 0, CRM));
        [0.85, 2.2, 3.55].forEach(function (y) { lp.push(piece(MB.CreateTorus('lp', { diameter: 0.24, thickness: 0.07, tessellation: 14 }, scene), 0, y, 0, y > 3 ? GLD : PNK)); });
        lp.push(piece(MB.CreateSphere('lp', { diameter: 0.26, segments: 8 }, scene), 0, 4.14, 0, GLD));
        var armP = []; for (var ak = 0; ak <= 12; ak++) { var au = ak / 12; armP.push(new V3(0, 3.85 + au * 0.55 + Math.sin(au * Math.PI) * 0.22, au * LX)); }   // 기둥 → 등 꼭지(LY + 0.55)
        lp.push(vpaint(MB.CreateTube('lp', { path: armP, radius: 0.045, tessellation: 6 }, scene), CRM));
        var curlP = []; for (var ck = 0; ck <= 16; ck++) { var cu = ck / 16, ca2 = cu * Math.PI * 1.6, cr2 = 0.26 * (1 - cu * 0.7); curlP.push(new V3(0, 3.62 + Math.sin(ca2) * cr2 + cu * 0.12, 0.08 + (1 - Math.cos(ca2)) * cr2 * 0.9)); }
        lp.push(vpaint(MB.CreateTube('lp', { path: curlP, radius: 0.032, tessellation: 5 }, scene), CRM));
        lp.push(piece(MB.CreateCylinder('lp', { height: 0.3, diameterTop: 0.1, diameterBottom: 0.68, tessellation: 6 }, scene), 0, LY + 0.36, LX, PNK));
        lp.push(piece(MB.CreateSphere('lp', { diameter: 0.14, segments: 6 }, scene), 0, LY + 0.55, LX, GLD));
        lp.push(piece(MB.CreateCylinder('lp', { height: 0.08, diameter: 0.56, tessellation: 6 }, scene), 0, LY + 0.2, LX, CRM));
        lp.push(piece(MB.CreateCylinder('lp', { height: 0.1, diameterTop: 0.5, diameterBottom: 0.3, tessellation: 6 }, scene), 0, LY - 0.25, LX, CRM));
        lp.push(piece(MB.CreateSphere('lp', { diameter: 0.12, segments: 6 }, scene), 0, LY - 0.36, LX, PNK));
        for (var fb = 0; fb < 6; fb++) { var fa = fb / 6 * Math.PI * 2 + Math.PI / 6; lp.push(piece(MB.CreateCylinder('lp', { height: 0.44, diameter: 0.04, tessellation: 4 }, scene), Math.cos(fa) * 0.24, LY - 0.02, LX + Math.sin(fa) * 0.24, CRM)); }
        var post = vmerge(lp, 'lpost', n, 0.16); caster(post);
        var bm = new B.StandardMaterial('lbulb' + i, scene); bm.disableLighting = true; bm.emissiveColor = C3.FromHexString(PAL.light);
        var bulb = MB.CreateCylinder('lbulb', { height: 0.4, diameterTop: 0.44, diameterBottom: 0.34, tessellation: 6 }, scene); bulb.parent = n; bulb.position.set(0, LY - 0.02, LX); bulb.material = bm;   // 등 유리(깜빡임 = 이 재질)
        // 불빛 기둥: 어두울 때만 보이는 연한 빛 원뿔(깜빡이면 같이 깜빡)
        var beamM = new B.StandardMaterial('lbeam' + i, scene); beamM.disableLighting = true; beamM.emissiveColor = C3.FromHexString('#fff1b0'); beamM.alpha = 0; beamM.backFaceCulling = false; beamM.disableDepthWrite = true;
        var beam = MB.CreateCylinder('lbeamc', { height: 3.8, diameterTop: 0.35, diameterBottom: 3.4, tessellation: 24, cap: B.Mesh.NO_CAP }, scene); beam.parent = n; beam.position.set(0, 1.75, 0.95); beam.material = beamM;
        n.getChildMeshes().forEach(function (m) { m.isPickable = false; });
        lamps.push({ n: n, bulb: bulb, m: bm, beam: beamM, ph: hash(i, 41) * 9, on: 1 });
      }
    })();
    // 부서진 레일: 롤롤이가 정비동에서 뛰쳐나오며 끊고 온 자리(경기장 북동쪽 레일). 휘어 떨어진 레일 토막 · 흩어진 침목 · 튀는 불꽃은 오프닝 두 번째 장면
    var BROKE_A = Math.PI * 0.28, broken = new B.TransformNode('broken', scene);
    var brokeC = railAt(BROKE_A); broken.position.set(brokeC.x, 0, brokeC.z); broken.rotation.y = BROKE_A + Math.PI / 2;
    recording(function brokenRails() {
      [[-1.6, 0.5, 0.35, -0.5], [1.4, 0.25, -0.5, 0.7], [0.2, 0.12, 0.9, 0.2]].forEach(function (d, k) {
        var path = []; for (var j = 0; j <= 10; j++) { var u = j / 10; path.push(new V3(d[0] + (u - 0.5) * 2.6, d[1] + Math.sin(u * Math.PI) * (0.5 + k * 0.2), d[2] + Math.sin(u * 2.4) * d[3])); }
        [-0.2, 0.2].forEach(function (off) { var tb = MB.CreateTube('brail', { path: path.map(function (v) { return new V3(v.x, v.y, v.z + off); }), radius: 0.08, tessellation: 8 }, scene); tb.parent = broken; tb.material = mat(PAL.rail, 0.25, 1, 'soft'); tb.isPickable = false; caster(tb); });
      });
      for (var t = 0; t < 7; t++) { var tie = inst('tie', (hash(t, 51) - 0.5) * 4.4, 0.06 + hash(t, 53) * 0.12, (hash(t, 55) - 0.5) * 2.4, broken); tie.rotation.set((hash(t, 57) - 0.5) * 0.6, hash(t, 59) * 3, (hash(t, 61) - 0.5) * 0.5); }
    });
    // 움직이지 않는 장식은 위치 계산을 굳힌다(매 프레임 계산 안 함)
    scene.meshes.forEach(function (m) { if (/^(post|cap|tie|support|trunk|crownA|crownB|flower\d|rail|loop|bar|floor|floorSide|rim|rimBead|rimLip|grass|walk|lpost|wstand)$/.test(m.name)) m.freezeWorldMatrix(); });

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
    // 바닥 공격 범위는 그리기 묶음 1 에: 땅의 물보라 · 웅덩이(묶음 0) 위에 그려 가려지지 않게. 깊이는 지우지 않아 사람 · 보스 몸에는 가려진다(땅에 붙은 것처럼)
    scene.setRenderingAutoClearDepthStencil(1, false, false, false);
    var teleBase = mat(PAL.tele, 0, 0.3, 'flat'), teleFill = mat(PAL.tele, 0, 0.5, 'flat'), teleEdge = mat(PAL.teleEdge, 0, 0.95, 'flat'), teleFlash = mat('#ffffff', 0, 0.8, 'flat'), teleLine = mat('#ffffff', 0, 0.85, 'flat');
    [teleBase, teleFill, teleEdge, teleFlash, teleLine].forEach(function (m, i) { m.zOffset = -1 - i; m.disableDepthWrite = true; });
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
      function add(m, y, mt) { m.parent = root; m.position.y = y; m.material = mt; m.renderingGroupId = 1; m.isPickable = false; g.nodes.push(m); return m; }
      if (t.shape === 'line') {
        g.base = add(MB.CreateGround('tb', { width: 1, height: 1 }, scene), 0.03, teleBase); g.base.scaling.set(t.width, 1, t.len); g.base.position.z = t.len / 2;
        g.fill = add(MB.CreateGround('tf', { width: 1, height: 1 }, scene), 0.04, teleFill);
        add(strip([[-t.width / 2, 0], [t.width / 2, 0], [t.width / 2, t.len], [-t.width / 2, t.len]], true, 0.2), 0.05, teleEdge);
        add(strip([[-t.width / 2 + 0.2, 0.2], [t.width / 2 - 0.2, 0.2], [t.width / 2 - 0.2, t.len - 0.2], [-t.width / 2 + 0.2, t.len - 0.2]], true, 0.06), 0.05, teleLine);
        // 화살표 줄무늬 (어느 쪽으로 오는지)
        for (var i = 1; i < t.len / 2.4; i++) { var ch = add(strip([[-t.width * 0.3, i * 2.4 - 0.5], [0, i * 2.4 + 0.3], [t.width * 0.3, i * 2.4 - 0.5]], false, 0.18), 0.05, teleEdge); ch.visibility = 0.5; }
      } else if (t.shape === 'circle') {
        g.base = add(fan(Math.PI * 2, 40), 0.03, teleBase); g.base.scaling.set(t.r, 1, t.r);
        g.fill = add(fan(Math.PI * 2, 40), 0.04, teleFill);
        add(strip(circlePts(t.r, 48), true, 0.2), 0.05, teleEdge); add(strip(circlePts(t.r - 0.2, 48), true, 0.06), 0.05, teleLine);
      } else if (t.shape === 'cone') {
        g.base = add(fan(t.spread, 28), 0.03, teleBase); g.base.scaling.set(t.r, 1, t.r);
        g.fill = add(fan(t.spread, 28), 0.04, teleFill);
        var pts = [[0, 0]]; for (var k = 0; k <= 24; k++) { var a = -t.spread / 2 + t.spread * k / 24; pts.push([Math.sin(a) * t.r, Math.cos(a) * t.r]); }
        add(strip(pts, true, 0.2), 0.05, teleEdge);
      } else if (t.shape === 'donut') {
        g.base = add(fan(Math.PI * 2, 56, t.r0 / t.r1), 0.03, teleBase); g.base.scaling.set(t.r1, 1, t.r1);
        g.fill = add(fan(Math.PI * 2, 56, t.r0 / t.r1), 0.04, teleFill); g.fillMesh = g.fill;
        add(strip(circlePts(t.r1, 64), true, 0.22), 0.05, teleEdge); add(strip(circlePts(t.r1 - 0.22, 64), true, 0.06), 0.05, teleLine); add(strip(circlePts(t.r0, 40), true, 0.24), 0.05, teleLine);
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

    /* ───────── 보스 퀴즈 땅 · 2단계 변신 그림 (기획/31 · 영균 12/5) ─────────
       규칙(칸 나누기 · 시간 · 반지름)은 raid-core 하나(quizZone · quizSpot · CFG). 여기는 바닥 색 칸 · 큰 글씨 · 문제 카드 · 터짐 · 변신 연출만.
       바닥 글씨 · 칸은 빛을 안 받는 재질(어두워진 2단계에서도 또렷이) · 그리기 묶음 1(바닥 공격 범위와 같은 층 — 사람 · 보스 몸에는 가려진다).
       생김새는 우리 것(파스텔 놀이공원 · 나무 레일 · 롤롤이) — 다른 게임의 생김새 · 이름은 쓰지 않는다. */
    var QCOL = { 2: ['#3f9dff', '#ff4f74'], 4: ['#ffb31f', '#2fc47e', '#3f9dff', '#a66bff'] };   // O 파랑 · X 빨강 / 1 노랑 · 2 초록 · 3 파랑 · 4 보라
    var QFONT = "'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
    var quizG = null, quizK = 0, quizMats = {};
    function quizQ(q) { var bk = R.quizBank ? R.quizBank(st) : []; return bk[q] || null; }   // 이 판의 은행(진짜 파티 = 처음 은행)
    function qmat(hex, alpha, z) {   // 빛 안 받는 반투명 색(칸 · 선) — 같은 색은 같이 쓴다
      var k = hex + '|' + alpha + '|' + z; if (quizMats[k]) return quizMats[k];
      var m = new B.StandardMaterial('qm' + k, scene); m.disableLighting = true; m.emissiveColor = C3.FromHexString(hex); m.alpha = alpha;
      m.backFaceCulling = false; m.disableDepthWrite = true; m.zOffset = z || -3; m.fogEnabled = false;
      return (quizMats[k] = m);
    }
    // 바닥 글씨 판: O · X 는 커다란 글자 하나, 보기 넷은 번호 동그라미 + 답 (흰 테 · 짙은 그늘 = 어느 바닥 색 위에서도 읽힘)
    function labelTex(n, i, txt) {
      var four = n === 4, W = four ? 1024 : 512, H = four ? 320 : 512, t = new B.DynamicTexture('qlt', { width: W, height: H }, scene, true), c = t.getContext(), col = QCOL[n][i];
      c.clearRect(0, 0, W, H); c.lineJoin = 'round'; c.textBaseline = 'middle'; c.textAlign = 'center';
      if (!four) {
        c.font = '420px ' + QFONT;
        c.lineWidth = 64; c.strokeStyle = 'rgba(38,22,58,0.78)'; c.strokeText(txt, W / 2, H / 2 + 22);
        c.lineWidth = 34; c.strokeStyle = '#ffffff'; c.strokeText(txt, W / 2, H / 2 + 22);
        c.fillStyle = col; c.fillText(txt, W / 2, H / 2 + 22);
      } else {
        var cx = 150, cy = H / 2, rr = 118;
        c.fillStyle = 'rgba(38,22,58,0.7)'; c.beginPath(); c.arc(cx + 6, cy + 10, rr + 14, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(cx, cy, rr + 14, 0, Math.PI * 2); c.fill();
        c.fillStyle = col; c.beginPath(); c.arc(cx, cy, rr, 0, Math.PI * 2); c.fill();
        c.font = '200px ' + QFONT; c.fillStyle = '#ffffff'; c.fillText(String(i + 1), cx, cy + 12);
        var fs = 170; c.font = fs + 'px ' + QFONT;
        while (fs > 70 && c.measureText(txt).width > W - 330) { fs -= 8; c.font = fs + 'px ' + QFONT; }
        var tx = 310 + (W - 310) / 2;
        c.lineWidth = 40; c.strokeStyle = 'rgba(38,22,58,0.8)'; c.strokeText(txt, tx, cy + 10);
        c.lineWidth = 18; c.strokeStyle = col; c.strokeText(txt, tx, cy + 10);
        c.fillStyle = '#ffffff'; c.fillText(txt, tx, cy + 10);
      }
      t.hasAlpha = true; t.update(); t.anisotropicFilteringLevel = 8;
      return t;
    }
    // 바닥 글씨 자리: O · X 는 칸 가운데(화면 옆) · 보기 넷은 칸 안에서 화면 바깥쪽으로(가운데 떠 있는 롤롤이에 가리지 않게)
    function labelAt(n, i) {
      var a = R.CFG.quizAng, f = n === 2 ? 0 : i < 2 ? 4.2 : -4.2, r = n === 2 ? (i ? 7 : -7) : i % 2 ? 6.5 : -6.5;
      return { x: Math.sin(a) * f + Math.cos(a) * r, z: Math.cos(a) * f - Math.sin(a) * r };
    }
    function quizOpen(e) {
      quizClose(true);
      var Q = quizQ(e.q), n = e.n, Rr = st.arenaR + 0.6, root = new B.TransformNode('quiz', scene), g = { q: e.q, n: n, root: root, zones: [], labels: [], lines: [], t: 0, endT: -1, last: -1, c: -1, k: e.k };
      function add(m, y) { m.parent = root; m.position.y = y; m.renderingGroupId = 1; m.isPickable = false; return m; }
      for (var i = 0; i < n; i++) {
        var s0 = R.quizSpot(n, i, 1), ang = Math.atan2(s0.x, s0.z), col = QCOL[n][i];
        var z = add(fan(n === 2 ? Math.PI : Math.PI / 2, 40), 0.035); z.rotation.y = ang; z.scaling.set(Rr, 1, Rr); z.material = qmat(col, 0.42, -3);
        var a0 = ang - (n === 2 ? Math.PI / 2 : Math.PI / 4), a1 = ang + (n === 2 ? Math.PI / 2 : Math.PI / 4), arc = [];
        for (var k = 0; k <= 24; k++) { var aa = a0 + (a1 - a0) * k / 24; arc.push([Math.sin(aa) * (Rr - 0.25), Math.cos(aa) * (Rr - 0.25)]); }
        var edge = add(strip(arc, false, 0.5), 0.045); edge.material = qmat(col, 0.95, -4);
        var txt = Q ? String(Q.a[i]) : (n === 2 ? ['O', 'X'][i] : String(i + 1));
        var tex = labelTex(n, i, txt), lm = new B.StandardMaterial('qlm' + i, scene);
        lm.emissiveTexture = tex; lm.opacityTexture = tex; lm.disableLighting = true; lm.diffuseColor = C3.Black(); lm.specularColor = C3.Black();   // 빛을 안 받으면 diffuse 는 안 쓰인다 → 글씨는 emissive 로 · 투명은 opacity 로
        lm.backFaceCulling = false; lm.disableDepthWrite = true; lm.zOffset = -6; lm.fogEnabled = false;
        var w = n === 4 ? 6.6 : 6.4, h = n === 4 ? w * 320 / 1024 : 6.4, sp = labelAt(n, i);
        var lab = add(MB.CreateGround('qlabel', { width: w, height: h }, scene), 0.06); lab.position.x = sp.x; lab.position.z = sp.z; lab.rotation.y = R.CFG.quizAng; lab.material = lm;
        g.zones.push({ mesh: z, edge: edge, col: col }); g.labels.push({ mesh: lab, mat: lm, tex: tex, text: txt, x: sp.x, z: sp.z });
      }
      // 칸 사이 흰 선(경계) — O · X 는 화면 세로 한 줄, 보기 넷은 십자
      var qa = R.CFG.quizAng, fx = Math.sin(qa), fz = Math.cos(qa), rx = Math.cos(qa), rz = -Math.sin(qa);
      var dirs = n === 2 ? [[fx, fz]] : [[fx, fz], [rx, rz]];
      dirs.forEach(function (d) { var ln = add(strip([[-d[0] * Rr, -d[1] * Rr], [d[0] * Rr, d[1] * Rr]], false, 0.34), 0.05); ln.material = qmat('#ffffff', 0.95, -5); g.lines.push(ln); });
      quizG = g;
      box.classList.add('quiz-on');   // 문제를 푸는 동안 보스 막대 대신 문제 카드가 위에(보스 체력은 그동안 안 줄어든다)
      // 문제 카드 (화면 위 가운데) — 글은 내 문제 은행에서 번호로(진짜 파티에서도 같은 글)
      var card = q('[data-quiz]');
      card.className = 'rd-quiz on n' + n;
      q('[data-qno]').textContent = (e.k === 1 ? '두 번째' : '첫 번째') + ' 문제';
      q('[data-qf]').textContent = Q && Q.f ? Q.f : '';
      q('[data-qf]').hidden = !(Q && Q.f);
      q('[data-qtext]').textContent = Q ? Q.q : '문제 ' + (e.q + 1);
      q('[data-qans]').innerHTML = n === 2 ? '<span style="--qc:' + QCOL[2][0] + '"><b>O</b> 화면 왼쪽</span><span style="--qc:' + QCOL[2][1] + '"><b>X</b> 화면 오른쪽</span>'
        : (Q ? Q.a : [1, 2, 3, 4]).map(function (a, i) { return '<span style="--qc:' + QCOL[4][i] + '"><b>' + (i + 1) + '</b> ' + esc(a) + '</span>'; }).join('');
      q('[data-qhint]').textContent = '정답 칸으로 걸어가요! 틀린 칸은 터져요';
      q('[data-qsec]').textContent = String(Math.ceil(e.dur));
      setStyle(q('[data-qbar]'), 'width', '100%');
      q('[data-bsay]').classList.add('on');
      shield.setEnabled(true); shield.scaling.setAll(0.2);
      sfx.boss('pat'); sfx.warn(); addShake(0.25);
      FX.ring(scene, new V3(0, 0, 0), { size: Rr * 2, color: '#ffffff', dur: 0.5, thick: 2 });
    }
    function quizTick(dt) {
      quizK += (((st.quiz || (transFx && !transFx.done)) && !ended ? 1 : 0) - quizK) * Math.min(1, dt * 3);   // 퀴즈 · 변신 동안 카메라가 경기장 전체를 담는다
      var g = quizG; if (!g) return;
      g.t += dt;
      var T = performance.now() / 1000;
      if (g.endT < 0) {
        var Z = st.quiz, left = Z ? Math.max(0, Z.until - st.t) : 0, dur = Z ? Z.dur : 1;
        setStyle(q('[data-qbar]'), 'width', (left / dur * 100).toFixed(1) + '%');
        var sec = Math.ceil(left - 1e-6); if (sec !== g.last) { g.last = sec; q('[data-qsec]').textContent = String(sec); if (sec <= 2 && sec > 0 && g.t > 0.3) { sfx.blip(sec + 2); q('[data-quiz]').classList.add('hurry'); } }   // 짧은 퀴즈(5 · 6.5초): 서두르라는 빨강은 마지막 2초만
        g.zones.forEach(function (zz, i) { zz.mesh.visibility = 0.85 + 0.15 * Math.sin(T * 4 + i); });
        g.labels.forEach(function (L, i) { var s = 1 + Math.sin(T * 3 + i * 1.3) * 0.03 + (left < 2 ? Math.abs(Math.sin(T * 9)) * 0.05 : 0); L.mesh.scaling.set(s, 1, s); });
        if (g.t > 1.2) q('[data-bsay]').classList.remove('on');   // "문제!"는 처음 잠깐만(그 뒤엔 위 카드가 말한다) — 짧은 퀴즈라 카드가 처음부터 끝까지 읽히게(기획/33)
        if (!Z && g.t > 1.5) quizClose(true);   // 끝 소식 없이 사라졌으면(넘기기 등) 치운다
      } else {
        var k = (g.t - g.endT) / 1.1;
        g.zones.forEach(function (zz, i) { var bad = i !== g.c; zz.mesh.visibility = bad ? Math.max(0, 1 - k * 1.4) : 1 - Math.max(0, k - 0.5) * 2; zz.edge.visibility = zz.mesh.visibility; });
        g.labels.forEach(function (L, i) { var bad = i !== g.c; L.mesh.visibility = bad ? Math.max(0, 1 - k * 1.6) : Math.max(0, 1 - Math.max(0, k - 0.55) * 2.2); if (!bad) { var s = 1 + Math.max(0, 0.25 - k) * 1.2; L.mesh.scaling.set(s, 1, s); } });
        g.lines.forEach(function (ln) { ln.visibility = Math.max(0, 1 - k * 1.5); });
        (g.pillars || []).forEach(function (p) { var pk = clamp((g.t - g.endT - p.d) / 0.7, 0, 1); p.m.scaling.y = Math.min(1, pk * 6); p.m.visibility = pk >= 1 ? 0 : Math.min(1, (1 - pk) * 1.6); p.m.scaling.x = p.m.scaling.z = 1 + pk * 0.6; });
        (g.cracks || []).forEach(function (cm) { cm.mesh.visibility = Math.max(0, 1 - Math.max(0, k - 0.4) * 1.6); });
        if (k >= 1) quizClose(false);
      }
    }
    function quizEnd(e) {
      var g = quizG;
      q('[data-bsay]').classList.remove('on');
      if (e.skip || !g) { quizClose(true); return; }
      e.good = e.good || []; e.bad = e.bad || [];
      g.endT = g.t; g.c = e.c;
      var n = g.n, mine = e.good.indexOf(0) >= 0 ? 'good' : e.bad.indexOf(0) >= 0 ? 'bad' : '';
      // 틀린 칸: 빨갛게 번쩍 → 빛기둥 · 금 · 흔들림 · 쾅
      g.pillars = []; g.cracks = [];
      g.zones.forEach(function (zz, i) {
        if (i === e.c) { zz.mesh.material = qmat(zz.col, 0.55, -3); FX.sparkle(scene, new V3(g.labels[i].x, 1.2, g.labels[i].z), { n: 18, speed: 4, up: 5, color: '#fff3a8' }); return; }
        zz.mesh.material = qmat('#ff3355', 0.55, -3); zz.edge.material = qmat('#ffffff', 0.95, -4);
        [[4.2, -1.6], [7.5, 1.8], [10.5, -0.4], [6, 0]].slice(0, n === 2 ? 4 : 3).forEach(function (pq, j) {
          var sp = R.quizSpot(n, i, Math.min(pq[0], st.arenaR - 1.2), pq[1] * (n === 2 ? 2.2 : 1));
          var pm = MB.CreateCylinder('qpil', { height: 10, diameterTop: 1.6, diameterBottom: 1.1, tessellation: 14, cap: B.Mesh.NO_CAP }, scene);
          pm.position.set(sp.x, 5, sp.z); pm.material = qmat(j % 2 ? '#ffffff' : '#ff9ab4', 0.6, 0); pm.isPickable = false; pm.scaling.y = 0.01;
          pm.parent = g.root; g.pillars.push({ m: pm, d: j * 0.07 });
          FX.puff(scene, new V3(sp.x, 0.3, sp.z), { n: 3, size: 1.1, color: '#ffd1dc' });
        });
        var c0 = R.quizSpot(n, i, n === 2 ? 3 : 2.5), lines = crackLines(c0.x, c0.z, n === 2 ? 6 : 4, st.arenaR - 0.6, R.quizSpot(n, i, 1));
        var cm = crackMesh(lines, 0.22, qmat('#3a1530', 0.9, -4), 0.055); cm.set(1); cm.mesh.parent = g.root; g.cracks.push(cm);
        var cz = R.quizSpot(n, i, 7); FX.ring(scene, new V3(cz.x, 0.1, cz.z), { size: 9, color: '#ff8fa3', dur: 0.45, thick: 2 });
      });
      g.labels.forEach(function (L, i) { if (i !== e.c) L.mat.emissiveColor = C3.FromHexString('#ff6f8f').scale(0.35); });
      addShake(mine === 'bad' ? 1.1 : 0.75); hitstop(60); sfx.slam(); later(function () { sfx.whomp(); }, 90);
      // 문제 카드 → 결과
      var Q = quizQ(g.q), ans = n === 2 ? ['O', 'X'][e.c] : (e.c + 1) + '번' + (Q ? ' ' + Q.a[e.c] : '');
      var card = q('[data-quiz]');
      card.className = 'rd-quiz on res ' + (mine || 'none') + ' n' + n;
      q('[data-qhint]').innerHTML = '정답은 <b>' + esc(ans) + '</b>' + (mine === 'good' ? ' · 공격력 ×' + R.CFG.quizBuffMul + ' (' + R.CFG.quizBuff + '초)' : mine === 'bad' ? ' · 5초 뒤 일어나요' : '');
      unlater(quizEnd.t); quizEnd.t = later(function () { q('[data-quiz]').className = 'rd-quiz'; box.classList.remove('quiz-on'); }, 1800);   // 정답 카드: 싸움이 다시 시작된(quizAfter) 뒤 잠깐 더
      if (mine === 'good') { big('정답!', 1300, 'good'); sfx.revive(); pop(me.x, 2.6, me.z, '공격력 ×' + R.CFG.quizBuffMul, 'weak', 1.2); }
      else if (mine === 'bad') big('틀렸어요…', 1300, 'mad');
      e.good.forEach(function (i) { var p = st.players[i]; if (!p) return; if (!p.me) pop(p.x, 2.5, p.z, '정답!', 'party', 0.9); FX.sparkle(scene, new V3(p.x, 1.4, p.z), { n: 8, speed: 2.5, up: 3, color: '#ffe066' }); });
    }
    function quizClose(now) {
      var g = quizG; if (!g) return;
      quizG = null;
      g.labels.forEach(function (L) { L.tex.dispose(); L.mat.dispose(); });
      (g.cracks || []).forEach(function (cm) { cm.mesh.dispose(); });
      g.root.dispose();
      if (now) { q('[data-quiz]').className = 'rd-quiz'; q('[data-bsay]').classList.remove('on'); box.classList.remove('quiz-on'); }
    }

    /* 금(갈라짐): 한 점에서 바깥으로 지그재그로 뻗는 줄 여러 개(가지 몇 개) — 한 메시로, set(k) 로 길이의 k 만큼 보인다(퍼지는 연출) */
    function crackLines(ox, oz, n, rMax, dir) {
      var out = [], base = dir ? Math.atan2(dir.x, dir.z) : Math.random() * Math.PI * 2, spread = dir ? Math.PI / 2.2 : Math.PI * 2;
      for (var i = 0; i < n; i++) {
        var a = dir ? base + (i / Math.max(1, n - 1) - 0.5) * spread + (Math.random() - 0.5) * 0.3 : base + i / n * spread + (Math.random() - 0.5) * 0.5;
        var x = ox, z = oz, pts = [[x, z]];
        for (var j = 0; j < 26; j++) {
          var ja = a + (Math.random() - 0.5) * 1.5; a += (Math.random() - 0.5) * 0.35; var stp = 0.45 + Math.random() * 0.5, nx = x + Math.sin(ja) * stp, nz = z + Math.cos(ja) * stp;   // 지그재그(갈라진 금)
          if (Math.hypot(nx, nz) > rMax) break;
          x = nx; z = nz; pts.push([x, z]);
          if (j > 2 && Math.random() < 0.22) {   // 가지
            var ba = a + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5), bx = x, bz = z, bp = [[bx, bz]];
            for (var m = 0; m < 3 + Math.random() * 4; m++) { ba += (Math.random() - 0.5) * 0.6; bx += Math.sin(ba) * 0.7; bz += Math.cos(ba) * 0.7; if (Math.hypot(bx, bz) > rMax) break; bp.push([bx, bz]); }
            if (bp.length > 1) out.push({ pts: bp, w: 0.55 });
          }
        }
        if (pts.length > 1) out.push({ pts: pts, w: 1 });
      }
      return out;
    }
    function crackMesh(lines, w, m, y) {
      var pos = [], idx = [], nrm = [], meta = [], v = 0;
      lines.forEach(function (L) {
        var P = L.pts, n = P.length, acc = 0; L.cum = [0];
        for (var i = 1; i < n; i++) { acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); L.cum.push(acc); }
        L.len = acc;
        for (var j = 0; j < n; j++) {
          var a = P[Math.max(0, j - 1)], c = P[Math.min(n - 1, j + 1)], tx = c[0] - a[0], tz = c[1] - a[1], tl = Math.hypot(tx, tz) || 1;
          var ww = w * L.w * (1 - 0.8 * L.cum[j] / (acc || 1)) / 2, nx = -tz / tl * ww, nz = tx / tl * ww;
          meta.push({ L: L, j: j, nx: nx, nz: nz });
          pos.push(P[j][0] + nx, y, P[j][1] + nz, P[j][0] - nx, y, P[j][1] - nz); nrm.push(0, 1, 0, 0, 1, 0);
          if (j < n - 1) { var p0 = v + j * 2; idx.push(p0, p0 + 2, p0 + 3, p0, p0 + 3, p0 + 1); }
        }
        v += n * 2;
      });
      var mesh = new B.Mesh('crack', scene);
      if (!pos.length) return { mesh: mesh, set: function () {} };   // 금이 하나도 없으면(가장자리에서 시작) 빈 메시
      var vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.applyToMesh(mesh, true);
      mesh.material = m; mesh.renderingGroupId = 1; mesh.isPickable = false;
      var buf = new Float32Array(pos.length);
      function at(L, d) { var P = L.pts; for (var i = 1; i < P.length; i++) if (L.cum[i] >= d) { var k = (d - L.cum[i - 1]) / ((L.cum[i] - L.cum[i - 1]) || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k]; } return P[P.length - 1]; }
      function set(k) {
        meta.forEach(function (M, i) {
          var L = M.L, lim = L.len * k, x = L.pts[M.j][0], z = L.pts[M.j][1], nx = M.nx, nz = M.nz;
          if (L.cum[M.j] > lim) { var tp = at(L, lim); x = tp[0]; z = tp[1]; nx = 0; nz = 0; }
          buf[i * 6] = x + nx; buf[i * 6 + 1] = y; buf[i * 6 + 2] = z + nz; buf[i * 6 + 3] = x - nx; buf[i * 6 + 4] = y; buf[i * 6 + 5] = z - nz;
        });
        mesh.updateVerticesData(B.VertexBuffer.PositionKind, buf);
      }
      return { mesh: mesh, set: set };
    }

    /* 2단계 변신 — 땅속 용암 굴로 떨어진다 (기획/31 2절 · 기획/33 4절 · 영균 12/5 "아래로 지하로 떨어지면서 용암 같은 곳으로 가는 느낌, 맵 구조도 더 다르고")
       롤롤이: 떨며 빛나다 커지고, 짙은 자홍 · 보라로 바뀌며 새 부품(뿔 모양 레일 조각 · 불꽃 굴뚝 · 빛나는 눈)이 붙는다.
       경기장(변신 R.CFG.transformTime = 4초): 포효 · 바닥에 금이 퍼지고 바깥 띠가 붉게 깜빡(경고 shrinkWarn) → 가장자리 조각이 떨어져 나가고(shrinkFx, 반지름 15 → 13.5)
         → 경기장째 땅속으로 쑥(caveSink: 섬 풍경 · 하늘이 위로 빠져나가고 바위 굴 벽이 빠르게 위로 스친다 · 흔들림 · 우르릉)
         → 쿵 내려앉음(caveLand: 큰 흔들림 · 먼지) → 용암 굴: 둘레를 감싼 끓는 용암 바다 · 멀리 어두운 바위 벽 · 바위 기둥 · 떠오르는 불씨 · 주황 빛,
           바닥은 검은 현무암 + 빛나는 금, 용암 웅덩이 넷(자리는 규칙 R.CFG.lavaPools 하나 — 위에 서면 데인다).
       설정: 롤러코스터가 멈춰 물이 돌지 못하자 땅속 물길이 이상 현상으로 끓어오른 곳 — 용암처럼 보이게(영균 12/5). 섬 지도에 없는 곳이라 이름을 붙이지 않는다.
       규칙 좌표(사람 · 롤롤이 · 범위)는 그대로 y = 0 — 경기장이 내려가는 대신 바깥(섬 · 굴 벽)이 위로 올라간다(그림만). 섬 풍경은 2단계 동안 꺼 둔다.
       성능: 용암 무늬 재질 하나(바다 · 웅덩이가 같이 씀)의 무늬 자리만 매 장면 움직인다 · 굴 소품은 한 메시로 합침 · 불씨는 thin instance 하나 · 장면 공용 설정은 변신 4초 동안에만 바꾼다. */
    var transFx = null, duskK = 0, falls = [], PH2 = null, CAVE = null, ISLE = null;
    var SINK = { at: 0.4, land: 0.85, rise: 130, shaftR: 19, shaftH: 110 };   // 변신 시간 비율: 쑥 내려가기 시작 · 쿵 / 섬 · 굴 벽이 올라가는 높이 · 굴 벽 반지름 · 높이
    var CAVE_ENV = { fog: C3.FromHexString('#2a0e16'), fogStart: 26, fogEnd: 110, hemi: 0.5, sun: 0.42, vig: 2.4, vigC: new B.Color4(0.32, 0.06, 0.02, 0),
      hemiC: C3.FromHexString('#ffc08a'), groundC: C3.FromHexString('#ff5a1e').scale(0.75), sunC: C3.FromHexString('#ffa060') };   // 어둑한 붉은 안개 · 아래(용암)에서 올라오는 주황 빛 · 따뜻한 해
    var LIGHTC = { hemiC: hemi.diffuse.clone(), groundC: hemi.groundColor.clone(), sunC: sun.diffuse.clone() };
    function setDusk(k) {   // 0 = 섬 낮 · 1 = 용암 굴 — 변신 동안에만 조금씩 바꾸고 그 뒤엔 그대로(맞을 때 장면 공용 설정을 건드리지 않는다)
      duskK = k;
      hemi.intensity = LIGHT.hemi * (1 - (1 - CAVE_ENV.hemi) * k); sun.intensity = LIGHT.sun * (1 - (1 - CAVE_ENV.sun) * k);
      C3.LerpToRef(LIGHTC.hemiC, CAVE_ENV.hemiC, k, hemi.diffuse); C3.LerpToRef(LIGHTC.groundC, CAVE_ENV.groundC, k, hemi.groundColor); C3.LerpToRef(LIGHTC.sunC, CAVE_ENV.sunC, k, sun.diffuse);
      C3.LerpToRef(LIGHT.fog, CAVE_ENV.fog, k, scene.fogColor); scene.clearColor.r = scene.fogColor.r; scene.clearColor.g = scene.fogColor.g; scene.clearColor.b = scene.fogColor.b;
      scene.fogStart = 34 + (CAVE_ENV.fogStart - 34) * k; scene.fogEnd = 78 + (CAVE_ENV.fogEnd - 78) * k;
      if (pipe) { pipe.imageProcessing.vignetteWeight = 1.2 + (CAVE_ENV.vig - 1.2) * k; pipe.imageProcessing.vignetteColor = new B.Color4(0.4 + (CAVE_ENV.vigC.r - 0.4) * k, 0.25 + (CAVE_ENV.vigC.g - 0.25) * k, 0.4 + (CAVE_ENV.vigC.b - 0.4) * k, 0); }
      lamps.forEach(function (l) { l.beam.alpha = 0.12 * k; });   // 어두워지면 등불 빛기둥이 켜진다(떨어지기 전까지 — 등불은 섬 풍경이라 그 뒤엔 꺼진다)
    }
    /* 용암 굴 그림 (처음 변신 때 한 번 빚고 꺼 둔다) */
    function wrapDraw(c, W, H, fn) { [-W, 0, W].forEach(function (ox) { [-H, 0, H].forEach(function (oy) { c.save(); c.translate(ox, oy); fn(); c.restore(); }); }); }   // 이어 붙여도 이음매가 없게 아홉 번
    function lavaTexture() {   // 끓는 용암: 붉은 주황 바탕 · 밝은 노랑 덩이 · 분홍 기운 · 검붉은 껍질 조각 · 갈라진 밝은 줄
      var W = 512, t = new B.DynamicTexture('lavaTex', { width: W, height: W }, scene, true), c = t.getContext(), i;
      c.fillStyle = '#d8401f'; c.fillRect(0, 0, W, W);
      for (i = 0; i < 34; i++) { var x = hash(i, 201) * W, y = hash(i, 203) * W, r = 30 + hash(i, 205) * 70, col = i % 5 === 0 ? '255,110,160' : i % 2 ? '255,190,80' : '255,140,50';
        wrapDraw(c, W, W, function () { var g = c.createRadialGradient(x, y, 2, x, y, r); g.addColorStop(0, 'rgba(' + col + ',0.95)'); g.addColorStop(1, 'rgba(' + col + ',0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }); }
      for (i = 0; i < 22; i++) { var px = hash(i, 211) * W, py = hash(i, 213) * W, pr = 16 + hash(i, 215) * 30;
        wrapDraw(c, W, W, function () { c.fillStyle = 'rgba(70,14,16,0.55)'; c.beginPath(); for (var k = 0; k < 7; k++) { var a = k / 7 * Math.PI * 2, rr = pr * (0.6 + hash(i * 7 + k, 217) * 0.5); c.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr); } c.closePath(); c.fill(); }); }
      c.lineCap = 'round';
      for (i = 0; i < 26; i++) { var lx = hash(i, 221) * W, ly = hash(i, 223) * W, la = hash(i, 225) * 6.3;
        wrapDraw(c, W, W, function () { c.strokeStyle = 'rgba(255,236,150,0.85)'; c.lineWidth = 2 + hash(i, 227) * 3; c.beginPath(); c.moveTo(lx, ly); var x2 = lx, y2 = ly, a2 = la; for (var k = 0; k < 6; k++) { a2 += (hash(i * 9 + k, 229) - 0.5) * 1.4; x2 += Math.cos(a2) * 14; y2 += Math.sin(a2) * 14; c.lineTo(x2, y2); } c.stroke(); }); }
      t.update(); t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
      return t;
    }
    function rockTexture() {   // 굴 바위: 위는 어두운 자주 밤색 · 아래(용암 쪽)는 주황으로 달아오름 · 세로 결(떨어질 때 줄무늬로 스친다)
      var W = 256, t = new B.DynamicTexture('caveRock', { width: W, height: W }, scene, true), c = t.getContext(), i;
      var g = c.createLinearGradient(0, 0, 0, W); g.addColorStop(0, '#1d1019'); g.addColorStop(0.62, '#3a1b20'); g.addColorStop(0.9, '#7a2c1c'); g.addColorStop(1, '#ff7a32');
      c.fillStyle = g; c.fillRect(0, 0, W, W);
      for (i = 0; i < 70; i++) { var x = hash(i, 241) * W, w = 1 + hash(i, 243) * 5, y0 = hash(i, 245) * W, h = 30 + hash(i, 247) * 140, dark = i % 3;
        wrapDraw(c, W, W, function () { c.fillStyle = dark ? 'rgba(10,4,10,0.35)' : 'rgba(255,170,120,0.12)'; c.fillRect(x, y0, w, h); }); }
      for (i = 0; i < 40; i++) { var cx2 = hash(i, 251) * W, cy2 = hash(i, 253) * W * 0.85, cr = 4 + hash(i, 255) * 14;
        wrapDraw(c, W, W, function () { c.fillStyle = 'rgba(8,2,8,0.3)'; c.beginPath(); c.ellipse(cx2, cy2, cr, cr * 1.8, 0, 0, Math.PI * 2); c.fill(); }); }
      t.update(); t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
      return t;
    }
    function basaltTextures() {   // 바닥: 검은 현무암 판(조각마다 결이 조금씩 다름) + 빛나는 금(따로 그린 빛 무늬 = 스스로 빛남)
      var W = 1024, d = new B.DynamicTexture('basalt', { width: W, height: W }, scene, true), e = new B.DynamicTexture('basaltGlow', { width: W / 2, height: W / 2 }, scene, true);
      var c = d.getContext(), c2 = e.getContext(), i, k;
      c.fillStyle = '#2b2026'; c.fillRect(0, 0, W, W);
      for (i = 0; i < 180; i++) { var x = hash(i, 301) * W, y = hash(i, 303) * W, r = 18 + hash(i, 305) * 46, sh = 30 + Math.floor(hash(i, 307) * 26);
        c.fillStyle = 'rgb(' + (sh + 8) + ',' + (sh - 4) + ',' + (sh + 2) + ')'; c.beginPath(); for (k = 0; k < 6; k++) { var a = k / 6 * Math.PI * 2 + hash(i, 309), rr = r * (0.75 + hash(i * 6 + k, 311) * 0.35); c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill();
        c.strokeStyle = 'rgba(12,6,10,0.8)'; c.lineWidth = 3; c.stroke(); }
      c2.fillStyle = '#000000'; c2.fillRect(0, 0, W / 2, W / 2); c2.lineCap = 'round'; c2.lineJoin = 'round';
      function crack(x0, y0, a0, n, w) {   // 갈라진 금 한 줄(가지) — 현무암 판에는 어두운 홈, 빛 무늬에는 주황 빛
        var pts = [[x0, y0]], x1 = x0, y1 = y0, a1 = a0;
        for (var j = 0; j < n; j++) { a1 += (hash(x0 + j, y0 + 313) - 0.5) * 1.2; x1 += Math.cos(a1) * 22; y1 += Math.sin(a1) * 22; pts.push([x1, y1]); }
        c.strokeStyle = '#120a0e'; c.lineWidth = w + 4; c.beginPath(); pts.forEach(function (p, q2) { if (q2) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke();
        [[w * 2.4, 'rgba(255,90,30,0.35)'], [w, 'rgba(255,170,70,1)']].forEach(function (L) { c2.strokeStyle = L[1]; c2.lineWidth = L[0] / 2; c2.beginPath(); pts.forEach(function (p, q2) { if (q2) c2.lineTo(p[0] / 2, p[1] / 2); else c2.moveTo(p[0] / 2, p[1] / 2); }); c2.stroke(); });
      }
      for (i = 0; i < 26; i++) crack(hash(i, 321) * W, hash(i, 323) * W, hash(i, 325) * 6.3, 6 + Math.floor(hash(i, 327) * 10), 2 + hash(i, 329) * 3);
      d.update(); e.update();
      return { d: d, e: e };
    }
    function ringMesh(name, r0, r1, segs, y, tile) {   // 납작한 고리(r0 = 0 이면 원판) · 무늬는 세계 x · z 를 tile 로 나눈 자리(바다와 웅덩이 무늬가 이어진다)
      var m = new B.Mesh(name, scene), pos = [], idx = [], nrm = [], uv = [];
      for (var i = 0; i <= segs; i++) { var a = i / segs * Math.PI * 2, s = Math.sin(a), co = Math.cos(a);
        [r0, r1].forEach(function (r) { pos.push(s * r, y, co * r); nrm.push(0, 1, 0); uv.push(s * r / tile, co * r / tile); }); }
      for (var j = 0; j < segs; j++) { var b = j * 2; idx.push(b, b + 1, b + 3, b, b + 3, b + 2); }
      var vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.uvs = uv; vd.applyToMesh(m);
      m.isPickable = false;
      return m;
    }
    function buildCave() {
      if (CAVE) return CAVE;
      var o = CAVE = { root: new B.TransformNode('cave', scene), on: false, floorDone: false, burnFxT: {} };
      // 용암(바다 · 웅덩이 같이): 빛 안 받고 스스로 빛남 · 매 장면 무늬 자리만 천천히(caveTick)
      o.lavaTex = lavaTexture();
      o.lavaM = new B.StandardMaterial('lavaM', scene); o.lavaM.disableLighting = true; o.lavaM.emissiveTexture = o.lavaTex; o.lavaM.diffuseColor = C3.Black(); o.lavaM.specularColor = C3.Black(); o.lavaM.emissiveColor = C3.Black(); o.lavaM.backFaceCulling = false;   // 빛 = 무늬만(emissiveColor 는 무늬에 더해지니 검정)
      o.rockTex = rockTexture();
      o.rockM = new B.StandardMaterial('caveRockM', scene); o.rockM.disableLighting = true; o.rockM.emissiveTexture = o.rockTex; o.rockM.diffuseColor = C3.Black(); o.rockM.specularColor = C3.Black();
      o.rimM = mat('#3a2730', 0.06);   // 경기장 턱 · 웅덩이 둘레: 어두운 현무암(빛을 받아 주황으로 물든다)
      var bt = basaltTextures(); o.basalt = bt.d; o.glow = bt.e;
      // 둘레 용암 바다(경기장 옆면 바로 아래부터 멀리까지)
      o.sea = ringMesh('caveSea', 13.9, 120, 96, -1.35, 8); o.sea.material = o.lavaM; o.sea.parent = o.root;
      // 경기장 밑 바위(떨어질 때 보이는 경기장 아래 · 용암 위로 살짝 드러남)
      o.base = MB.CreateCylinder('caveBase', { height: 6, diameterTop: 2 * 14.45, diameterBottom: 12, tessellation: 48, cap: B.Mesh.NO_CAP, faceUV: [new B.Vector4(0, 0, 1, 1), new B.Vector4(0, 0, 9, 1), new B.Vector4(0, 0, 1, 1)] }, scene);
      o.base.position.y = -3.6; o.base.material = o.rockM; o.base.isPickable = false; o.base.setEnabled(false);
      // 먼 바위 벽(안쪽 면만 그린다) · 바위 기둥 · 용암에 잠긴 낮은 바위 — 한 메시로
      var wall = MB.CreateCylinder('caveWall', { height: 80, diameter: 128, tessellation: 64, cap: B.Mesh.NO_CAP, sideOrientation: B.Mesh.BACKSIDE, faceUV: [new B.Vector4(0, 0, 1, 1), new B.Vector4(0, 0, 12, 1), new B.Vector4(0, 0, 1, 1)] }, scene);
      wall.position.y = 30; wall.material = o.rockM; wall.isPickable = false; wall.parent = o.root;
      var rocks = [];
      for (var i = 0; i < 9; i++) {   // 기둥은 화면 위쪽(카메라 맞은편) 반에만 — 앞쪽에 서서 싸움을 가리지 않게
        var a = YAW + (hash(i, 401) - 0.5) * 3.6, r = 22 + hash(i, 403) * 24, h = 9 + hash(i, 405) * 16, pc = MB.CreateCylinder('cp', { height: h, diameterTop: 0.8 + hash(i, 407) * 1.4, diameterBottom: 3.2 + hash(i, 409) * 2.6, tessellation: 9, faceUV: [new B.Vector4(0, 0, 1, 1), new B.Vector4(0, 0, 2, 1), new B.Vector4(0, 0, 1, 1)] }, scene);
        pc.position.set(Math.sin(a) * r, h / 2 - 1.6, Math.cos(a) * r); pc.rotation.set((hash(i, 411) - 0.5) * 0.25, hash(i, 413) * 3, (hash(i, 415) - 0.5) * 0.25); rocks.push(pc);
      }
      for (var j = 0; j < 10; j++) {
        var a2 = j / 10 * Math.PI * 2 + hash(j, 421) * 0.4, r2 = 16.5 + hash(j, 423) * 5, rk = MB.CreateSphere('cr', { diameter: 2 + hash(j, 425) * 2.4, segments: 6 }, scene);
        rk.position.set(Math.sin(a2) * r2, -1.4, Math.cos(a2) * r2); rk.scaling.set(1.3, 0.55, 1); rk.rotation.y = hash(j, 427) * 3; rocks.push(rk);
      }
      o.rocks = B.Mesh.MergeMeshes(rocks, true, true); o.rocks.name = 'caveRocks'; o.rocks.material = o.rockM; o.rocks.isPickable = false; o.rocks.parent = o.root;
      // 용암 웅덩이(규칙 R.CFG.lavaPools 자리 그대로): 바닥보다 빛나는 용암 · 둘레 어두운 턱 · 바닥에 번지는 주황 빛
      var pools = [], lips = [], halos = [];
      R.CFG.lavaPools.forEach(function (L) {
        var d = ringMesh('lp', 0, L.r, 40, 0.03, 8), uv = d.getVerticesData(B.VertexBuffer.UVKind), ps = d.getVerticesData(B.VertexBuffer.PositionKind);
        for (var q2 = 0; q2 < uv.length / 2; q2++) { uv[q2 * 2] = (ps[q2 * 3] + L.x) / 8; uv[q2 * 2 + 1] = (ps[q2 * 3 + 2] + L.z) / 8; }   // 바다와 같은 무늬 자리
        d.setVerticesData(B.VertexBuffer.UVKind, uv); d.position.set(L.x, 0, L.z); pools.push(d);
        var lp = MB.CreateTorus('ll', { diameter: L.r * 2 + 0.1, thickness: 0.34, tessellation: 40 }, scene); lp.position.set(L.x, 0.05, L.z); lp.scaling.y = 0.45; lips.push(lp);
        var hl = ringMesh('lh', 0, L.r + 1.2, 40, 0.02, 1), hu = hl.getVerticesData(B.VertexBuffer.UVKind);
        for (var q3 = 0; q3 < hu.length / 2; q3++) { hu[q3 * 2] = hu[q3 * 2] / (L.r + 1.2) * 0.5 + 0.5; hu[q3 * 2 + 1] = hu[q3 * 2 + 1] / (L.r + 1.2) * 0.5 + 0.5; }
        hl.setVerticesData(B.VertexBuffer.UVKind, hu); hl.position.set(L.x, 0, L.z); halos.push(hl);
      });
      if (pools.length) {
        o.pools = B.Mesh.MergeMeshes(pools, true, true); o.pools.name = 'lavaPools'; o.pools.material = o.lavaM; o.pools.isPickable = false; o.pools.parent = o.root;
        o.lips = B.Mesh.MergeMeshes(lips, true, true); o.lips.name = 'lavaLips'; o.lips.material = o.rimM; o.lips.isPickable = false; o.lips.parent = o.root; o.lips.receiveShadows = true;
        var ht = new B.DynamicTexture('lavaHalo', { width: 128, height: 128 }, scene, true), hc = ht.getContext(), hg = hc.createRadialGradient(64, 64, 20, 64, 64, 64);
        hg.addColorStop(0, 'rgba(255,120,50,0.85)'); hg.addColorStop(0.6, 'rgba(255,90,40,0.35)'); hg.addColorStop(1, 'rgba(255,80,40,0)'); hc.fillStyle = hg; hc.fillRect(0, 0, 128, 128); ht.hasAlpha = true; ht.update();
        var hm = new B.StandardMaterial('lavaHaloM', scene); hm.disableLighting = true; hm.emissiveTexture = ht; hm.opacityTexture = ht; hm.diffuseColor = C3.Black(); hm.specularColor = C3.Black(); hm.disableDepthWrite = true; hm.backFaceCulling = false;
        o.halos = B.Mesh.MergeMeshes(halos, true, true); o.halos.name = 'lavaHalos'; o.halos.material = hm; o.halos.isPickable = false; o.halos.parent = o.root;
      }
      // 떠오르는 불씨: 작은 빛 알갱이 하나를 thin instance 로 여럿(그리기 한 번) — 위치는 caveTick 이 옮긴다
      var em = MB.CreateSphere('caveEmber', { diameter: 0.18, segments: 2 }, scene), emM = new B.StandardMaterial('caveEmberM', scene);
      emM.disableLighting = true; emM.emissiveColor = C3.FromHexString('#ffb066'); emM.diffuseColor = C3.Black(); em.material = emM; em.isPickable = false; em.parent = o.root; em.alwaysSelectAsActiveMesh = true;
      o.embers = []; o.emBuf = new Float32Array(70 * 16);
      for (var e2 = 0; e2 < 70; e2++) o.embers.push(newEmber({}, e2, true));
      em.thinInstanceSetBuffer('matrix', o.emBuf, 16, false); o.ember = em;
      // 떨어지는 굴 벽(쑥 내려가는 동안만): 안쪽 면만 그린 긴 원통 — 위 끝이 풀밭 높이에서 시작해 위로 빠져나간다
      o.shaft = MB.CreateCylinder('caveShaft', { height: SINK.shaftH, diameter: SINK.shaftR * 2, tessellation: 48, cap: B.Mesh.NO_CAP, sideOrientation: B.Mesh.BACKSIDE, faceUV: [new B.Vector4(0, 0, 1, 1), new B.Vector4(0, 0, 7, 5), new B.Vector4(0, 0, 1, 1)] }, scene);
      o.shaft.material = o.rockM; o.shaft.isPickable = false; o.shaft.setEnabled(false);
      o.root.getChildMeshes().forEach(function (m) { m.isPickable = false; });
      o.root.setEnabled(false);
      return o;
    }
    function newEmber(E, i, first) {   // 경기장 둘레 용암 위 아무 데서나 태어나 위로 떠오른다
      var a = Math.random() * Math.PI * 2, r = 14.5 + Math.random() * 26;
      E.x = Math.sin(a) * r; E.z = Math.cos(a) * r; E.y = first ? -1.2 + Math.random() * 9 : -1.2; E.vy = 0.9 + Math.random() * 1.6; E.top = 5 + Math.random() * 6; E.ph = Math.random() * 6; E.s = 0.6 + Math.random() * 0.9;
      return E;
    }
    // 섬 풍경(산책길 · 울타리 · 풍선 · 레일 · 열차 · 관객 · 나무 · 꽃 · 먼 관람차 · 등불 · 부서진 레일 · CC0 모델 소품)을 한 노드 아래로 모은다 — 위로 올려 보내고 끈다
    var ISLE_RX = /^(walk|post|cap|bar|bal|rail|tie|support|loop|tr|cw|tree|flower\d|wheelStand|lamp|broken|k-.+)$/;
    function gatherIsland() {
      if (ISLE) { sweepIsland(); return ISLE; }
      ISLE = { up: new B.TransformNode('isleUp', scene), list: [], sweepT: 1 };
      sweepIsland();
      var g = scene.getMeshByName('grass'); if (g) g.setEnabled(false);   // 경기장 아래까지 깔린 풀밭은 끄고 → 가운데가 뚫린 풀밭 고리(굴 입구)로
      var ring = ringMesh('grassRing', SINK.shaftR, 95, 72, -0.62, 1); ring.material = mat(PAL.grass, 0.2); ring.parent = ISLE.up; ring.receiveShadows = true; ISLE.ring = ring;
      return ISLE;
    }
    function sweepIsland() {   // 늦게 읽힌 CC0 모델 소품 · 관객도(굴에 내려앉은 뒤라도) 같은 노드 아래로 — 그 노드가 꺼져 있으면 같이 꺼진다
      var up = ISLE.up;
      scene.rootNodes.slice().forEach(function (n) {
        var fan = fans.some(function (f) { return f.n === n; });
        if (n === up || !(fan || ISLE_RX.test(n.name))) return;
        [n].concat(n.getDescendants ? n.getDescendants(false) : []).forEach(function (d) { if (d.isWorldMatrixFrozen && d.unfreezeWorldMatrix) d.unfreezeWorldMatrix(); });   // 굳힌 위치 계산을 풀어야 같이 올라간다
        n.setParent(up); ISLE.list.push(n);
      });
      ISLE.list = ISLE.list.filter(function (n) { return !n.isDisposed(); });   // 모델이 와서 치운 찰흙 소품은 뺀다
    }
    // 바닥 · 경기장 테두리를 용암 굴 모습으로 (같은 바닥 재질이라 안쪽 원판 · 남은 조각이 같이 바뀐다)
    function caveFloor() {
      var C = buildCave(), F2 = transFx && transFx.floor;
      if (!C.floorDone) { C.floorDone = true; FLOOR.fm.diffuseTexture = C.basalt; FLOOR.fm.emissiveTexture = C.glow; FLOOR.fm.emissiveColor = new C3(0.03, 0.02, 0.02); FLOOR.fm.specularColor = new C3(0.14, 0.11, 0.1); }
      if (F2) { F2.side.material = C.rockM; F2.rim.material = C.rimM; F2.glowRim.material = qmat('#ff7a2a', 1, 0); F2.pit.setEnabled(false); }
    }
    function caveSink() {   // 쑥 내려가기 시작: 섬 풍경을 모으고 · 굴 벽 · 경기장 밑 바위를 켠다
      var C = buildCave(), I = gatherIsland();
      C.shaft.position.y = -0.62 - SINK.shaftH / 2; C.shaft.setEnabled(true); C.base.setEnabled(true);
      if (transFx && transFx.floor) transFx.floor.pit.setEnabled(false);
      I.up.position.y = 0;
      sfx.hum(); sfx.whoosh(); addShake(0.6);
      big('땅이 꺼진다!', 1000, 'mad');
    }
    function caveLift(y) { if (ISLE) ISLE.up.position.y = y; if (CAVE) CAVE.shaft.position.y = y - 0.62 - SINK.shaftH / 2; if (ISLE && y > 45 && ISLE.up.isEnabled()) ISLE.up.setEnabled(false); }   // 섬이 화면 위로 다 빠지면 끈다
    function caveLand(instant) {   // 쿵: 용암 굴
      var C = buildCave(), I = gatherIsland();
      I.up.setEnabled(false); C.shaft.setEnabled(false); C.base.setEnabled(true);
      C.root.setEnabled(true); C.on = true;
      caveFloor(); setDusk(1);
      if (instant) return;
      addShake(1.3); hitstop(90); sfx.slam(); later(function () { sfx.whomp(); }, 80); cheer = 1.2;
      FX.ring(scene, new V3(0, 0.1, 0), { size: 30, color: '#ff9a4a', dur: 0.7, thick: 3 });
      for (var f = 0; f < 16; f++) { var fa = f / 16 * Math.PI * 2; FX.puff(scene, new V3(Math.sin(fa) * 13.6, 0.3, Math.cos(fa) * 13.6), { n: 2, size: 1.3, color: '#d8b8b0' }); }
      for (var p = 0; p < R.CFG.lavaPools.length; p++) { var L = R.CFG.lavaPools[p]; FX.sparkle(scene, new V3(L.x, 0.4, L.z), { n: 14, speed: 3, up: 5, color: '#ffb066' }); }
    }
    // 매 장면(용암 굴이 켜진 뒤): 용암 무늬가 천천히 일렁이고 · 불씨가 떠오르고 · 웅덩이에 선 사람 발밑이 치익
    function caveTick(dt) {
      var C = CAVE; if (!C || !C.on || !dt) return;
      var T = performance.now() / 1000;
      C.lavaTex.uOffset = (T * 0.011) % 1; C.lavaTex.vOffset = Math.sin(T * 0.17) * 0.07 + T * 0.004;
      C.lavaTex.level = 0.88 + 0.12 * Math.sin(T * 1.3);   // 숨 쉬듯 밝아졌다 어두워졌다(무늬 밝기 하나)
      var buf = C.emBuf, mx = B.Matrix;
      C.embers.forEach(function (E, i) {
        E.y += E.vy * dt; if (E.y > E.top) newEmber(E, i, false);
        var k = clamp((E.y + 1.2) / (E.top + 1.2), 0, 1), s = E.s * (1 - k * k) + 0.05;
        mx.ScalingToRef(s, s, s, TMPM); TMPM.setTranslationFromFloats(E.x + Math.sin(T * 1.7 + E.ph) * 0.35, E.y, E.z + Math.cos(T * 1.3 + E.ph) * 0.35); TMPM.copyToArray(buf, i * 16);
      });
      C.ember.thinInstanceBufferUpdated('matrix');
      if (ISLE && (ISLE.sweepT -= dt) <= 0) { ISLE.sweepT = 1; sweepIsland(); }
      if (Math.random() < dt * 3) { var a = Math.random() * Math.PI * 2, r = 14.6 + Math.random() * 9; FX.sparkle(scene, new V3(Math.sin(a) * r, -1.2, Math.cos(a) * r), { n: 3, speed: 1.4, up: 2.4, color: '#ff9a4a' }); }   // 보글
      if (!R.lavaOn(st)) return;
      st.players.forEach(function (p) {
        if (p.down || R.lavaAt(p.x, p.z, 0) < 0) return;
        C.burnFxT[p.i] = (C.burnFxT[p.i] || 0) - dt; if (C.burnFxT[p.i] > 0) return; C.burnFxT[p.i] = 0.12;
        FX.sparkle(scene, new V3(p.x, 0.25, p.z), { n: 2, speed: 1.6, up: 2.6, color: '#ffb066' });
      });
    }
    var TMPM = B.Matrix.Identity();
    // 시험용(quizView().cave): 용암 굴이 켜졌나 · 굴 메시가 보이나 · 섬 풍경이 꺼졌나 · 경기장 밖에 아직 보이는 다른 메시(stray)
    function caveView() {
      var C = CAVE, vis = function (m) { return !!m && m.isEnabled() && m.isVisible && m.visibility > 0; }, stray = [];
      scene.meshes.forEach(function (m) {
        if (!vis(m) || !m.getTotalVertices() || (C && (m === C.shaft || m === C.base || m.isDescendantOf(C.root)))) return;
        var c = m.getBoundingInfo().boundingSphere.centerWorld; if (Math.hypot(c.x, c.z) > SINK.shaftR - 1 && c.y > -2 && c.y < 40) stray.push(m.name);
      });
      return { on: !!(C && C.on), sea: vis(C && C.sea), walls: vis(scene.getMeshByName('caveWall')) && !!(C && C.root.isEnabled()), rocks: vis(C && C.rocks), pools: vis(C && C.pools), embers: vis(C && C.ember), floor: !!(C && C.floorDone),
        island: ISLE ? ISLE.list.length : 0, islandOn: ISLE ? ISLE.list.filter(function (n) { return n.isEnabled(); }).length : -1, grass: vis(scene.getMeshByName('grass')), strayN: stray.length, stray: stray.slice(0, 8) };
    }
    // 용암 웅덩이에 데임(raid-core burn) — 큰 맞음(hurt)보다 가볍게: 작은 숫자 · 치익 소리 · 살짝 붉게
    function burnFx(ev) {
      var p = st.players[ev.who], ch = p ? chars[p.i] : null; if (!p) return;
      if (ch) ch.hurt = Math.max(ch.hurt || 0, 0.6);
      FX.sparkle(scene, new V3(ev.x, 0.4, ev.z), { n: 5, speed: 2, up: 3, color: '#ff9a3c' });
      if (!p.me) return;
      pop(ev.x, 2.3, ev.z, '-' + fmt(ev.amount), 'ouch', 0.6); hurtFlash(0.35); addShake(0.12); sfx.steam();
      if (!burnFx.told) { burnFx.told = true; tip('용암 웅덩이는 뜨거워요! 얼른 밖으로 나와요'); }
    }
    // 변신 부품(처음 변신 때 한 번 빚는다): 뿔 모양 레일 조각 둘 · 불꽃 굴뚝 · 빛나는 눈동자
    function buildPh2() {
      if (PH2) return PH2;
      var o = { horns: new B.TransformNode('horns', scene), flame: new B.TransformNode('flame', scene) };
      o.horns.parent = bossS; o.flame.parent = bossS;
      var railM = bmat('#7c2a8c', 0.2, 'soft'), tieM = bmat('#3d2550', 0.12), tipM = new B.StandardMaterial('hornTip', scene);
      o.mats = [railM, tieM];   // 이미 변신 색 — 색 바꾸기에서 뺀다
      tipM.disableLighting = true; tipM.emissiveColor = C3.FromHexString('#ff6fe0');
      [-1, 1].forEach(function (sd) {
        var path = [];
        for (var i = 0; i <= 12; i++) { var s = i / 12; path.push(new V3(sd * (0.5 + 0.55 * s + 0.25 * s * s), 2.5 + 1.25 * Math.sin(s * Math.PI / 2), 0.7 - 0.95 * s * s)); }
        [-0.11, 0.11].forEach(function (off) { var tb = MB.CreateTube('horn', { path: path.map(function (p) { return new V3(p.x, p.y, p.z + off); }), radius: 0.07, tessellation: 8, cap: B.Mesh.CAP_ALL }, scene); tb.parent = o.horns; tb.material = railM; caster(tb); });
        for (var k = 1; k < 12; k += 2) { var tt = MB.CreateBox('htie', { width: 0.1, height: 0.1, depth: 0.32 }, scene); tt.parent = o.horns; tt.position.copyFrom(path[k]); tt.material = tieM; }
        var tip = sph('htip', 0.26, '#ff6fe0', 0, 'flat', 10); tip.parent = o.horns; tip.position.copyFrom(path[12]); tip.material = tipM;
      });
      // 불꽃 굴뚝: 굴뚝 위로 자홍 불꽃 두 겹(깜빡이며 춤춘다)
      o.flame.position.set(0, 3.1, -1.25);
      var f1 = MB.CreateCylinder('fl1', { height: 1.1, diameterTop: 0, diameterBottom: 0.62, tessellation: 12 }, scene), f2 = MB.CreateCylinder('fl2', { height: 0.7, diameterTop: 0, diameterBottom: 0.36, tessellation: 10 }, scene);
      var fm1 = new B.StandardMaterial('flM1', scene); fm1.disableLighting = true; fm1.emissiveColor = C3.FromHexString('#ff4fd0'); fm1.alpha = 0.88;
      var fm2 = new B.StandardMaterial('flM2', scene); fm2.disableLighting = true; fm2.emissiveColor = C3.FromHexString('#ffe0f6');
      f1.parent = o.flame; f1.position.y = 0.45; f1.material = fm1; f2.parent = o.flame; f2.position.y = 0.32; f2.material = fm2;
      o.f1 = f1; o.f2 = f2;
      // 빛나는 눈: 눈동자를 자홍빛으로
      o.pupilM = new B.StandardMaterial('pupilGlow', scene); o.pupilM.disableLighting = true; o.pupilM.emissiveColor = C3.FromHexString('#ff3fb4');
      [o.horns, o.flame].forEach(function (x) { x.getChildMeshes().forEach(function (m) { m.isPickable = false; }); x.setEnabled(false); });
      PH2 = o;
      return o;
    }
    function duskOf(c) { return C3.Lerp(c, C3.FromHexString('#5c2378'), 0.5).scale(0.92); }
    function swapPalette() {
      var o = buildPh2();
      if (o.swapped) return; o.swapped = true;
      var eyeM = BP.eyes.map(function (e) { return e.material; });
      bossMats.forEach(function (bm) {
        if (o.mats.indexOf(bm.m) >= 0) return;
        if (eyeM.indexOf(bm.m) >= 0) { bm.d0 = bm.m.diffuseColor.clone(); bm.d1 = C3.FromHexString('#ffe3f6'); bm.e0 = bm.base.clone(); bm.e1 = C3.FromHexString('#ff8fdc').scale(0.75); return; }   // 빛나는 눈
        if (bm.m.disableLighting) { if (bm.m.diffuseColor && bm.base.r > 0.9 && bm.base.g > 0.9 && bm.base.b < 0.85) bm.base = C3.FromHexString('#ff74d8'); return; }   // 전조등(연노랑) → 자홍빛 · 톱니 · 볼터치는 그대로
        bm.d0 = bm.m.diffuseColor.clone(); bm.d1 = duskOf(bm.d0); bm.e0 = bm.base.clone(); bm.e1 = C3.Lerp(bm.base, C3.FromHexString('#ff3fb0').scale(0.3), 0.55);
      });
      BP.pupils.forEach(function (pu) { pu.getChildMeshes().forEach(function (m) { if (m.name === 'pd') m.material = o.pupilM; }); });
      o.horns.setEnabled(true); o.flame.setEnabled(true); o.pop = 0;
      BP.chim.scaling.set(1.15, 1.7, 1.15); BP.chim.position.y = 2.75;
    }
    function paletteK(k) { bossMats.forEach(function (bm) { if (!bm.d0) return; C3.LerpToRef(bm.d0, bm.d1, k, bm.m.diffuseColor); C3.LerpToRef(bm.e0, bm.e1, k, bm.base); }); }
    function transformOpen(e) {
      var old = transFx; if (old && old.band) { old.band.dispose(); old.bandLine.dispose(); old.band = null; }   // 변신 도중 넘기기: 깜빡이던 띠를 치운다
      if (old && !old.done) { old.cracks.mesh.dispose(); old.glow.mesh.dispose(); }   // · 퍼지던 금도(새 금과 두 겹으로 남지 않게, Codex 12/5 G6)
      var X = transFx = { t: 0, dur: e.dur || 0, warn: e.warn || 0, rad: e.rad, done: false, roared: false, rattleT: 0, sunk: false, landed: false, floor: old && old.floor };
      var bx = boss.x, bz = boss.z;
      var lines = crackLines(bx, bz, 9, e.rad + 0.6, null);
      X.cracks = crackMesh(lines, 0.24, qmat('#24102f', 0.92, -2), 0.02);
      X.glow = crackMesh(lines, 0.07, qmat('#ff5fd0', 0.95, -3), 0.025);
      buildCave();   // 굴 그림은 미리 빚어 둔다(내려앉는 순간 멈칫하지 않게)
      if (X.dur > 0 && X.warn > 0) {
        var band = fan(Math.PI * 2, 72, e.rad / FLOOR.R0); band.scaling.set(FLOOR.R0, 1, FLOOR.R0); band.position.y = 0.04; band.renderingGroupId = 1; band.isPickable = false;
        band.material = qmat('#ff2d55', 0.4, -3); X.band = band;
        var bl = strip(circlePts(e.rad, 96), true, 0.22); bl.position.y = 0.05; bl.renderingGroupId = 1; bl.material = qmat('#ff2d55', 0.95, -4); bl.isPickable = false; X.bandLine = bl;
        big(esc(world.bossName) + '가 변신한다!', 1500, 'mad');
        later(function () { tip('바깥 띠가 무너져요! 안쪽으로!'); }, 250);
        sfx.boss('mad'); sfx.roar(); addShake(0.5);
      } else transformSnap(X);   // 넘기기 · 늦게 들어옴: 2단계 모습 · 용암 굴로 바로
    }
    function transformSnap(X) {   // 떨어지기를 건너뛰고 바로 굴에 내려앉은 모습
      if (X.band) { X.band.dispose(); X.bandLine.dispose(); X.band = null; }
      swapPalette(); paletteK(1); bossN.scaling.setAll(1.16); cars.forEach(function (c) { c.n.scaling.setAll(1.1); });
      X.cracks.set(1); X.glow.set(1); X.sunk = X.landed = true; caveLand(true); X.done = true;
    }
    function transformTick(dt) {
      caveTick(dt);
      var X = transFx; if (!X || X.done) return;
      if (!X.landed && R.lavaOn(st)) { transformSnap(X); return; }   // 규칙은 이미 굴(용암이 데는 중)인데 그림이 아직 떨어지는 중이면 바로 내려앉힌다 — 안 보이는 용암에 데지 않게(Codex 12/5 G6)
      X.t += dt; var k = X.dur > 0 ? Math.min(1, X.t / X.dur) : 1;
      var ks = SINK.at, kl = SINK.land, u = clamp((k - ks) / (kl - ks), 0, 1);
      // 빛: 포효 · 금 동안 반쯤 어두워지고(경고) → 떨어지는 동안 용암 굴 빛으로
      setDusk(k < ks ? 0.45 * Math.sin(Math.min(1, k / ks) * Math.PI / 2) : 0.45 + 0.55 * u);
      var ck = clamp((k - 0.03) / (ks - 0.03), 0, 1); X.cracks.set(ck); X.glow.set(ck);
      if (k >= 0.5) { swapPalette(); paletteK(clamp((k - 0.5) / 0.3, 0, 1)); }
      var grow = 1 + 0.16 * ease(clamp((k - 0.45) / 0.4, 0, 1)); bossN.scaling.setAll(grow); cars.forEach(function (c) { c.n.scaling.setAll(1 + (grow - 1) * 0.6); });
      if (X.band) { X.band.visibility = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(X.t * 18)); X.bandLine.visibility = X.band.visibility; }
      // 쑥: 섬 풍경 · 굴 벽이 점점 빨리 위로(= 경기장이 떨어진다)
      if (k >= ks && !X.sunk) { X.sunk = true; caveSink(); }
      if (X.sunk && !X.landed) caveLift(SINK.rise * u * u);
      if (k >= kl && !X.landed) { X.landed = true; caveLand(false); }
      shake = Math.max(shake, X.sunk && !X.landed ? 0.18 + 0.22 * u : 0.1 + 0.18 * Math.min(1, k / ks));
      X.rattleT -= dt; if (X.rattleT <= 0) { X.rattleT = X.sunk && !X.landed ? 0.1 : 0.22 - 0.1 * k; sfx.rattle(X.sunk && !X.landed ? 1 : 0.4 + 0.6 * k); }
      if (Math.random() < 0.3) FX.sparkle(scene, new V3(boss.x + (Math.random() - 0.5) * 3, 1 + Math.random() * 3, boss.z + (Math.random() - 0.5) * 3), { n: 2, speed: 2, up: 3, color: k > 0.5 ? '#ff6fe0' : '#ffd1f0' });
      if (X.sunk && !X.landed && Math.random() < 0.5) { var fa = Math.random() * Math.PI * 2; FX.sparkle(scene, new V3(Math.sin(fa) * 14.2, -0.4, Math.cos(fa) * 14.2), { n: 2, speed: 1.2, up: 6 + u * 10, color: '#ffd1c0' }); }   // 가장자리에서 흙 부스러기가 위로 날린다(떨어지는 느낌)
      if (k >= 1) {
        X.done = true; paletteK(1); setDusk(1);
        sfx.roar(); addShake(0.7); bossSquash = 1;
        FX.ring(scene, new V3(boss.x, 0.2, boss.z), { size: 10, color: '#ff6fe0', dur: 0.6, thick: 2 });
        big('2단계!', 1100, 'mad');
        later(function () { tip('빛나는 용암 웅덩이는 밟지 마요!'); }, 500);
        later(function () { tip('등 뒤의 빛나는 톱니를 맞히면 기절해요!'); }, 2400);
      }
    }
    function shrinkFx(e) {
      var X = transFx || {}, r1 = e.rad + 0.9, R0 = FLOOR.R0;
      if (X.band) { X.band.dispose(); X.bandLine.dispose(); X.band = null; }
      // 바닥 무늬를 그대로 이어 받는 UV(바닥 원판 = 자리의 1차식) — 안쪽 원판 · 떨어지는 조각에 같은 무늬
      var uv = floorUV();
      var inner = MB.CreateDisc('floorIn', { radius: r1, tessellation: 96 }, scene); inner.rotation.x = Math.PI / 2; inner.computeWorldMatrix(true);
      var ip = inner.getVerticesData(B.VertexBuffer.PositionKind), iu = [], wm = inner.getWorldMatrix();
      for (var i = 0; i < ip.length; i += 3) { var w = V3.TransformCoordinates(new V3(ip[i], ip[i + 1], ip[i + 2]), wm); iu.push(uv.u(w.x, w.z), uv.v(w.x, w.z)); }
      inner.setVerticesData(B.VertexBuffer.UVKind, iu); inner.material = FLOOR.fm; inner.receiveShadows = true; inner.isPickable = false; inner.freezeWorldMatrix();
      FLOOR.top.setEnabled(false);
      // 새 가장자리: 줄무늬 옆면 · 크림 턱 · 갈라진 자홍 빛 테 · 그 바깥은 보랏빛 낭떠러지
      var side = MB.CreateCylinder('floorSide2', { height: 0.6, diameter: r1 * 2, tessellation: 96, cap: B.Mesh.NO_CAP }, scene); side.position.y = -0.31; side.material = FLOOR.sm; side.isPickable = false;
      var rim = MB.CreateTorus('rim2', { diameter: r1 * 2, thickness: 0.5, tessellation: 96 }, scene); rim.position.y = 0.04; rim.scaling.y = 0.75; rim.material = FLOOR.rim.material; rim.isPickable = false;
      var glowRim = MB.CreateTorus('rimGlow', { diameter: r1 * 2 + 0.5, thickness: 0.16, tessellation: 96 }, scene); glowRim.position.y = -0.12; glowRim.material = qmat('#ff4fd0', 1, 0); glowRim.isPickable = false;
      var pit = fan(Math.PI * 2, 96, r1 / (R0 + 0.8)); pit.scaling.set(R0 + 0.8, 1, R0 + 0.8); pit.position.y = -0.5; pit.isPickable = false;
      var pm = new B.StandardMaterial('pitM', scene); pm.disableLighting = true; pm.emissiveColor = C3.FromHexString('#1b0f2c'); pm.backFaceCulling = false; pit.material = pm;
      [FLOOR.side, FLOOR.rim, FLOOR.bead, FLOOR.lip].forEach(function (m) { m.setEnabled(false); });
      // 가장자리 조각: 띠(r1 ~ R0)를 스물두 조각으로 — 차례로 들썩이다 튀어 오르며 빙글빙글 떨어진다
      var N = 22, segs = 4, sideM = mat(PAL.rimSide, 0.2);
      for (var c = 0; c < N; c++) {
        var a0 = c / N * Math.PI * 2 + 0.01, a1 = (c + 1) / N * Math.PI * 2 - 0.01, am = (a0 + a1) / 2, rm = (r1 + R0) / 2, cx = Math.sin(am) * rm, cz = Math.cos(am) * rm;
        var node = new B.TransformNode('chunk', scene); node.position.set(cx, 0, cz);
        var tp = [], tu = [], ti = [], sp = [], si = [], s1 = [];
        for (var j = 0; j <= segs; j++) {
          var a = a0 + (a1 - a0) * j / segs;
          [r1, R0].forEach(function (rr) { var x = Math.sin(a) * rr, z = Math.cos(a) * rr; tp.push(x - cx, 0, z - cz); tu.push(uv.u(x, z), uv.v(x, z)); });
          [R0, r1].forEach(function (rr) { var x = Math.sin(a) * rr, z = Math.cos(a) * rr; sp.push(x - cx, 0, z - cz, x - cx, -0.6, z - cz); });
        }
        for (var j2 = 0; j2 < segs; j2++) {
          var b0 = j2 * 2; ti.push(b0, b0 + 1, b0 + 3, b0, b0 + 3, b0 + 2, b0, b0 + 3, b0 + 1, b0, b0 + 2, b0 + 3);   // 앞 · 뒤 둘 다(재질은 바닥 것 그대로)
          var s0 = j2 * 4; [0, 2].forEach(function (o2) { var p = s0 + o2, q2 = s0 + 4 + o2; s1.push(p, q2, q2 + 1, p, q2 + 1, p + 1); });
        }
        [0, segs * 4].forEach(function (e0) { s1.push(e0, e0 + 1, e0 + 3, e0, e0 + 3, e0 + 2); });   // 두 끝 막기
        for (var t3 = 0; t3 < s1.length; t3 += 3) si.push(s1[t3], s1[t3 + 1], s1[t3 + 2], s1[t3], s1[t3 + 2], s1[t3 + 1]);   // 앞 · 뒤 둘 다
        var top = new B.Mesh('chunkTop', scene), vd = new B.VertexData(), nn = []; for (var nq = 0; nq < tp.length / 3; nq++) nn.push(0, 1, 0);
        vd.positions = tp; vd.indices = ti; vd.uvs = tu; vd.normals = nn; vd.applyToMesh(top);
        top.material = FLOOR.fm; top.parent = node; top.isPickable = false;
        var sd = new B.Mesh('chunkSide', scene), vd2 = new B.VertexData(), n2 = []; B.VertexData.ComputeNormals(sp, s1, n2); vd2.positions = sp; vd2.indices = si; vd2.normals = n2; vd2.applyToMesh(sd);
        sd.material = sideM; sd.parent = node; sd.isPickable = false;
        var out = 1.4 + hash(c, 91) * 1.6;
        falls.push({ n: node, t: 0, d: 0.08 + (c / N) * 0.35 + hash(c, 93) * 0.15, vx: Math.sin(am) * out, vz: Math.cos(am) * out, vy: 3 + hash(c, 95) * 2.8, wx: (hash(c, 97) - 0.5) * 8, wz: (hash(c, 99) - 0.5) * 8, life: 2.6 });   // 한 바퀴 물결처럼 차례로
      }
      // 울타리 · 풍선: 가장자리와 함께 — 울타리는 낭떠러지로, 풍선은 하늘로 날아간다
      scene.meshes.filter(function (m) { return /^(k-station-fence|post|cap|bar)$/.test(m.name) && m.isEnabled(); }).forEach(function (m, i) {
        if (m.isWorldMatrixFrozen) m.unfreezeWorldMatrix();
        falls.push({ n: m, t: 0, d: 0.12 + (i % 5) * 0.02, vx: 0, vz: 0, vy: 0.5, wx: 0, wz: 0, life: 1.6, fence: true, y0: m.position.y });
      });
      balloons.forEach(function (bl, i) { falls.push({ n: bl.n, t: 0, d: 0.05 + i * 0.04, balloon: true, life: 4, vx: Math.sin(i * 2.1) * 0.6, vz: Math.cos(i * 2.1) * 0.6 }); });
      balloons.length = 0;
      X.floor = { inner: inner, side: side, rim: rim, glowRim: glowRim, pit: pit };
      sfx.slam(); later(function () { sfx.whomp(); }, 120); addShake(1.0); hitstop(70);
      for (var f = 0; f < 12; f++) { var fa = f / 12 * Math.PI * 2; FX.puff(scene, new V3(Math.sin(fa) * (R0 - 0.7), 0.2, Math.cos(fa) * (R0 - 0.7)), { n: 1, size: 0.8, color: '#fff3f8' }); }
      if (CAVE && CAVE.on) caveFloor();   // 넘기기(변신 모습으로 바로): 이미 용암 굴이면 새 테두리도 굴 모습으로
    }
    function fallTick(dt) {
      if (!falls.length) return;
      falls = falls.filter(function (F) {
        F.t += dt; var t = F.t - F.d;
        if (F.n.isDisposed && F.n.isDisposed()) return false;
        if (t < 0) { if (!F.fence && !F.balloon) { F.n.position.y = Math.sin(F.t * 70) * 0.03; } return true; }
        if (F.balloon) { F.n.position.y += dt * (2 + t * 2.5); F.n.position.x += F.vx * dt * 3; F.n.position.z += F.vz * dt * 3; F.n.rotation.z = Math.sin(t * 3) * 0.2; }
        else if (F.fence) { F.vy -= 18 * dt; F.n.position.y += F.vy * dt; }
        else {
          F.vy -= 16 * dt; F.n.position.x += F.vx * dt; F.n.position.z += F.vz * dt; F.n.position.y += F.vy * dt;
          F.n.rotation.x += F.wx * dt; F.n.rotation.z += F.wz * dt;
          if (!F.puffed) { F.puffed = true; FX.sparkle(scene, new V3(F.n.position.x, 0.3, F.n.position.z), { n: 3, speed: 2, up: 3, color: '#ffd1f0' }); }
        }
        if (t >= F.life) { if (F.balloon || F.fence) F.n.setEnabled(false); else F.n.dispose(); return false; }
        return true;
      });
    }
    function floorUV() {   // 바닥 원판 UV 를 세계 x · z 의 1차식으로(가운데 꼭짓점 + 두 꼭짓점으로 푼다)
      var m = FLOOR.top; m.computeWorldMatrix(true);
      var P = m.getVerticesData(B.VertexBuffer.PositionKind), U = m.getVerticesData(B.VertexBuffer.UVKind), wm = m.getWorldMatrix(), pts = [];
      for (var i = 0; i < P.length / 3; i++) { var w = V3.TransformCoordinates(new V3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), wm); pts.push({ x: w.x, z: w.z, u: U[i * 2], v: U[i * 2 + 1] }); }
      var o = pts.reduce(function (a, p) { return Math.hypot(p.x, p.z) < Math.hypot(a.x, a.z) ? p : a; });
      var px = pts.reduce(function (a, p) { return Math.abs(p.x - o.x) - Math.abs(p.z - o.z) > Math.abs(a.x - o.x) - Math.abs(a.z - o.z) ? p : a; });
      var pz = pts.reduce(function (a, p) { return Math.abs(p.z - o.z) - Math.abs(p.x - o.x) > Math.abs(a.z - o.z) - Math.abs(a.x - o.x) ? p : a; });
      var ax = px.x - o.x, az = px.z - o.z, bx = pz.x - o.x, bz = pz.z - o.z, det = ax * bz - az * bx || 1;
      function solve(du1, du2) { return { gx: (du1 * bz - du2 * az) / det, gz: (ax * du2 - bx * du1) / det }; }
      var su = solve(px.u - o.u, pz.u - o.u), sv = solve(px.v - o.v, pz.v - o.v);
      return { u: function (x, z) { return o.u + su.gx * (x - o.x) + su.gz * (z - o.z); }, v: function (x, z) { return o.v + sv.gx * (x - o.x) + sv.gz * (z - o.z); } };
    }

    // 퀴즈 동안 롤롤이를 감싸는 얇은 막(안 맞음을 보여 준다)
    var shield = MB.CreateSphere('shield', { diameter: 6.6, segments: 20 }, scene), shieldM = new B.StandardMaterial('shieldM', scene);
    shieldM.diffuseColor = C3.FromHexString('#d6f1ff'); shieldM.emissiveColor = C3.FromHexString('#7fd0ff').scale(0.55); shieldM.specularColor = new C3(0.6, 0.6, 0.6); shieldM.alpha = 0.2; shieldM.backFaceCulling = false;
    shield.material = shieldM; shield.parent = bossJ; shield.isPickable = false; shield.setEnabled(false);

    /* ───────── 쿼터뷰 카메라 · 흔들림 · 땅 위 커서 ───────── */
    var camT = new V3(me.x * 0.6 + boss.x * 0.4, 0, me.z * 0.6 + boss.z * 0.4), shake = 0, kickCam = 0, dist = DIST, zoomTo = 0, focusBoss = false;
    // 카메라 모드(moba-controls.js view): free = 가만히(가장자리 밀기만) · me = 나를 가운데(Space 누르는 동안) · auto = 나와 롤롤이를 같이 담기(Y 고정 · 연출 · 쓰러짐)
    var camMode = 'auto';
    function camView() { return { x: camT.x, z: camT.z, mode: camMode }; }
    function camLook(x, z) { var d = Math.hypot(x, z), r = st.arenaR; if (d > r) { x *= r / d; z *= r / d; } camT.x = x; camT.z = z; }
    function placeCam(dt) {
      var cine = focusBoss || zoomTo, free = camMode === 'free' && !cine, onMe = camMode === 'me' && !cine;
      var fk = focusBoss ? 1 : onMe ? 0 : 0.5, up = focusBoss || onMe ? 0 : framing.off, tx = me.x * (1 - fk) + bossN.position.x * fk + Math.sin(YAW) * up, tz = me.z * (1 - fk) + bossN.position.z * fk + Math.cos(YAW) * up, sep = Math.hypot(me.x - bossN.position.x, me.z - bossN.position.z);
      if (!free) { var ck = Math.min(1, dt * (onMe ? 14 : 3.5)); camT.x += (tx - camT.x) * ck; camT.z += (tz - camT.z) * ck; }
      var qk = cine || onMe ? 0 : quizK;   // 퀴즈: 경기장 가운데 조금 위를 보며 물러나 모든 칸 · 글씨가 화면에(위 문제 카드 아래로)
      if (qk > 0.001) { var qck = Math.min(1, dt * 3) * qk; camT.x += (Math.sin(YAW) * 0.4 - camT.x) * qck; camT.z += (Math.cos(YAW) * 0.4 - camT.z) * qck; }
      dist += ((zoomTo || DIST + (free || onMe ? 0 : framing.zoom + clamp(sep - 9, 0, 8) * 0.35) * (1 - qk) + qk * 9 - kickCam * 1.2) - dist) * Math.min(1, dt * 2.5);
      var hd = dist * Math.cos(PITCH), h = dist * Math.sin(PITCH);
      var sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake, px = HK ? HK.push.x : 0, pz = HK ? HK.push.z : 0;   // px · pz = 맞힐 때 롤롤이 쪽으로 살짝 밀림
      cam.position.set(camT.x - Math.sin(YAW) * hd + sx + px, h + sy, camT.z - Math.cos(YAW) * hd - sx + pz);
      cam.setTarget(new V3(camT.x + sx * 0.3 + px, 0.8, camT.z - sx * 0.3 + pz));
    }
    // 화면 맞추기: 나와 보스(머리 끝)가 위 HUD · 아래 스킬 칸 사이 띠 안에 들어오게 — 화면 위치를 보고 조금씩 옮기고 물러난다
    var framing = { off: 0, zoom: 0 };
    function reframe(dt) {
      if (focusBoss || zoomTo || camMode !== 'auto') return;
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
    var pops = [], popPool = [], POP_MAX = 16, partyAcc = {}, lastMine = null;
    var KEEP = { crit: 1, ouch: 1, weak: 1 };   // 넘쳐도 버리지 않는 숫자(내 치명타 · 내가 다침 · 약점)
    function pop(x, y, z, text, cls, life) {
      if (pops.length >= POP_MAX) {
        if (!KEEP[cls]) return null;
        var old = pops.filter(function (pp) { return !KEEP[pp.cls]; })[0]; if (old) old.t = old.life;   // 덜 중요한 숫자 하나를 먼저 보낸다
      }
      if (cls === 'party' && pops.filter(function (pp) { return pp.cls === 'party'; }).length >= 6) return null;
      var el = popPool.pop() || document.createElement('div');
      el.className = 'rd-pop ' + (cls || ''); el.textContent = text; el.style.opacity = '1';
      if (!el.parentNode) labelsEl.appendChild(el);
      var side = cls === 'party' ? (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 40) : (Math.random() - 0.5) * (cls === 'crit' ? 30 : 50);
      var e = { el: el, p: new V3(x, y, z), t: 0, life: life || (cls === 'crit' ? 1.05 : cls === 'party' ? 0.7 : 0.8), ox: side, oy: -Math.random() * 14, cls: cls, vx: cls === 'party' ? side * 0.4 : (Math.random() - 0.5) * 40, amt: 0 };
      pops.push(e);
      return e;
    }
    function popMine(x, y, z, amount) {   // 내 보통 숫자: 0.12초 안에 또 맞히면 한 숫자로 합친다(소용돌이 · 물총 연타)
      if (lastMine && lastMine.t < 0.12 && pops.indexOf(lastMine) >= 0) { lastMine.amt += amount; lastMine.el.textContent = fmt(lastMine.amt); lastMine.t = 0; return; }
      lastMine = pop(x, y, z, fmt(amount), 'mine'); if (lastMine) lastMine.amt = amount;
    }
    function popParty(who, x, z, amount) { var a = partyAcc[who] || (partyAcc[who] = { sum: 0, t: 0, x: x, z: z }); a.sum += amount; a.x = x; a.z = z; }
    function flushParty(dt) {
      Object.keys(partyAcc).forEach(function (k) { var a = partyAcc[k]; a.t += dt; if (a.t >= 0.4) { pop(a.x, 1.5 + Math.random() * 0.8, a.z, short(a.sum), 'party'); delete partyAcc[k]; } });
    }
    function big(text, ms, cls) { var el = q('[data-big]'); el.innerHTML = text; el.className = 'rd-big on ' + (cls || ''); unlater(big.t); big.t = later(function () { el.className = 'rd-big'; }, ms || 1100); }
    function callout(text, cls) { var el = q('[data-callout]'); el.textContent = text; el.className = 'rd-callout on ' + (cls || ''); unlater(callout.t); callout.t = later(function () { el.className = 'rd-callout'; }, 1300); }
    function tip(text) { var el = q('[data-tip]'); el.textContent = text; el.className = 'rd-tip on'; unlater(tip.t); tip.t = later(function () { el.className = 'rd-tip'; }, 1600); }
    function hurtFlash(k) { var el = q('[data-hurt]'); el.style.opacity = String(Math.min(1, k)); el.className = 'rd-hurt on'; unlater(hurtFlash.t); hurtFlash.t = later(function () { el.className = 'rd-hurt'; el.style.opacity = '0'; }, 60); }   // 번쩍 뒤 0 으로 (CSS 가 천천히 사라지게)

    /* ───────── 입력: 섬과 같은 조작(moba-controls.js) — 우클릭 걷기 · 우클릭 적 = 물총 계속 · Q W E R 겨누고 클릭 · D 구르기 · 카메라(가장자리 · Space · Y) ───────── */
    // 커서 자리는 조작(moba-controls)이 읽은 것 하나 — 마우스가 갇혔으면 그린 커서 자리
    function updateMouseGround() { var sc = ctl.screen(); mouse.x = sc.x; mouse.y = sc.y; mouse.in = sc.inside; if (mouse.x < 0) return; var g = groundAt(mouse.x, mouse.y); if (g) { mouse.gx = g.x; mouse.gz = g.z; } }
    var cursorKick = 0;
    var KEYS = LOAD;
    function shakeSlot(id) { var el = q('[data-slot="' + id + '"]'); if (!el) return; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
    // 조작이 낸 명령(물총 · 스킬 · 구르기)의 사건은 그 자리에서 그린다 — 다음 걸음(R.step)이 st.events 를 비우므로 기다리면 내 스킬 그림 · 소리가 사라진다
    function act(cmd) { var n0 = st.events.length, r = R.order(st, 0, cmd); if (r === 'ok') st.events.splice(n0).forEach(react); return r; }   // 그린 사건은 빼낸다 — frame 의 입력 사건 줄이 또 그리지 않게(두 번 그림 방지)
    var ctl = DL.MobaControls.attach({
      canvas: canvas, scene: scene, camera: function () { return cam; },
      player: function () { return { x: me.x, z: me.z, y: 0, face: me.face }; },
      enabled: function () { return st.phase === 'fight' && !paused && !ended && !me.down && !intro; },
      enemyAt: function (x, z) {
        var best = null, bd = 1e9;
        st.minions.forEach(function (m) { var d = Math.hypot(m.x - x, m.z - z); if (d < 1.1 && d < bd) { bd = d; best = { minion: m.uid }; } });
        if (best) return best;
        return boss.hp > 0 && Math.hypot(boss.x - x, boss.z - z) < R.CFG.bossR + 0.5 ? { boss: true } : null;
      },
      enemyPos: function (t) {
        if (t.boss) return boss.hp > 0 ? { x: boss.x, z: boss.z } : null;
        var m = st.minions.filter(function (mm) { return mm.uid === t.minion; })[0];
        return m ? { x: m.x, z: m.z } : null;
      },
      attackRange: function () { return SK.BASIC.range - 1.2 + (ctl && ctl.target() && ctl.target().boss ? R.CFG.bossR : 0); },
      onMove: function (x, z, info) { if (R.order(st, 0, { type: 'move', x: x, z: z }) === 'ok' && info.click) cursorKick = 1; },
      onStop: function () { R.order(st, 0, { type: 'stop' }); },
      onAttack: function (t, x, z) { if (me.cds.basic <= 0) act({ type: 'basic', x: x, z: z }); },
      skills: KEYS,
      shape: function (id) { var S = SK.get(id); return { kind: S.shape === 'circle' ? 'circle' : S.width >= 4 ? 'wave' : 'line', range: S.range, width: S.width, radius: S.radius, color: S.color, toCursor: !!S.toCursor }; },
      canCast: function (id) { return !(me.skills[id] > 0) ? 'locked' : me.cds[id] > 0 ? 'cd' : 'ok'; },
      // 'busy'(구르기 · 돌진 · 짧은 굳음 중)는 조작이 0.4초 기억했다가 쓴다 — 흔들지 않는다
      onCast: function (id, x, z) { var r = act({ type: 'cast', id: id, x: x, z: z }); if (r !== 'ok' && r !== 'busy') shakeSlot(id); return r; },
      onDeny: function (id, why) { if (why === 'locked') tip('아직 잠긴 스킬이에요 — ' + lockHint(id).short + '로 열어요'); shakeSlot(id); },
      onDodge: function (x, z) { var r = act({ type: 'dodge', x: x, z: z }); if (r === 'cd') shakeSlot('dodge'); return r === 'ok'; },
      view: { follow: function (m) { camMode = m; }, pan: function (dx, dz) { camLook(camT.x + dx, camT.z + dz); }, center: function () { camT.x = me.x; camT.z = me.z; } },
      holdCursor: function () { return !ended && !paused && st.phase === 'fight' && !(DL.SkillBook && DL.SkillBook.isOpen()); }   // 쓰러진 동안도 가둬 둔다 · 멈춤 · 결과 화면 · 스킬 도감이 열리면 풂
    });
    offs.push(function () { ctl.destroy(); });
    function press(code) { return ctl.press(code); }   // 시험 · 발표 도구용: 키를 누른 것과 같다(겨누기가 열린다)
    q('[data-skip]').onclick = function () { doSkip(); };

    /* ───────── 때린 손맛(기획/33 1절, 영균 12/5 "타격감이 더"): 맞은 자리 별 터짐 · 튀는 조각 · 롤롤이 밀려남 · 콤보 · 카메라 살짝 밀림 ─────────
       미리 만든 메시를 켜고 끄기만 한다(풀). 맞을 때 장면 공용 설정(이미지 처리 · 모든 재질)은 건드리지 않는다 — 12/5 18fps 사건.
       밀려남은 그림만(bossN 자리에 더하는 값) — 규칙 좌표(boss.x · z)는 그대로. */
    var HK = (function () {
      function rays(name, n) {   // 뾰족한 빛살 별(길고 짧은 살이 번갈아) — 카메라를 보는 판
        var m = new B.Mesh(name, scene), pos = [0, 0, 0], idx = [], nrm = [0, 0, -1];
        for (var i = 0; i < n * 2; i++) { var a = i * Math.PI / n, r = i % 2 ? 0.13 : i % 4 ? 0.34 : 0.5; pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); nrm.push(0, 0, -1); }
        for (var j = 0; j < n * 2; j++) idx.push(0, 1 + j, 1 + (j + 1) % (n * 2));
        var vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.applyToMesh(m); m.isPickable = false; return m;
      }
      var mW = mat('#ffe14d', 0, 1, 'flat'), mG = mat('#ffa22e', 0, 1, 'flat'), mP = mat('#ffc7d6', 0, 1, 'flat'), mC = mat('#ffffff', 0, 1, 'flat');   // 빛살: 보통 노랑 · 치명타 주황 금 · 친구 분홍(맞으면 몸이 하얗게 번쩍여서 흰 별은 묻힌다) · 가운데는 흰 별
      var bursts = [];
      for (var i = 0; i < 10; i++) {
        var n = new B.TransformNode('hkb' + i, scene); n.billboardMode = B.TransformNode.BILLBOARDMODE_ALL;
        var r = rays('hkr' + i, 8); r.parent = n; r.material = mW;
        var c = starMesh('hkc' + i, 0.3); c.parent = n; c.material = mC; c.position.z = -0.02;
        n.setEnabled(false); bursts.push({ n: n, r: r, c: c, t: 0, life: 0.2, size: 1, on: false, spin: 0 });
      }
      // 튀는 조각: thin instance 하나(그리기 한 번) — 롤롤이 껍데기 · 테두리 · 바퀴 색 조각
      var CAP = 90, chip = MB.CreateBox('hkchip', { size: 1 }, scene), chM = new B.StandardMaterial('hkchipM', scene);
      chM.diffuseColor = new C3(1, 1, 1); chM.emissiveColor = new C3(0.42, 0.42, 0.42); chM.specularColor = new C3(0, 0, 0); chip.material = chM; chip.isPickable = false; chip.alwaysSelectAsActiveMesh = true;
      var cm = new Float32Array(CAP * 16), cc = new Float32Array(CAP * 4), P = new Float32Array(CAP * 3), Vv = new Float32Array(CAP * 3), life = new Float32Array(CAP), max = new Float32Array(CAP), size = new Float32Array(CAP), rot = new Float32Array(CAP * 2), cn = 0;
      chip.thinInstanceSetBuffer('matrix', cm, 16, false); chip.thinInstanceSetBuffer('color', cc, 4, false); chip.thinInstanceCount = 0; chip.isVisible = false;
      var tq = new B.Quaternion(), tsc = new V3(1, 1, 1), tpos = new V3(), tm = new B.Matrix();
      function addChip(x, y, z, vx, vy, vz, s, hex) {
        if (cn >= CAP) return; var i = cn++, q3 = C3.FromHexString(hex);
        P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; Vv[i * 3] = vx; Vv[i * 3 + 1] = vy; Vv[i * 3 + 2] = vz;
        life[i] = max[i] = 0.55 + Math.random() * 0.4; size[i] = s; rot[i * 2] = Math.random() * 6; rot[i * 2 + 1] = 8 + Math.random() * 10;
        cc[i * 4] = q3.r; cc[i * 4 + 1] = q3.g; cc[i * 4 + 2] = q3.b; cc[i * 4 + 3] = 1;
      }
      function killChip(i) {
        var j = --cn; if (i === j) return;
        for (var a = 0; a < 3; a++) { P[i * 3 + a] = P[j * 3 + a]; Vv[i * 3 + a] = Vv[j * 3 + a]; }
        for (var b2 = 0; b2 < 4; b2++) cc[i * 4 + b2] = cc[j * 4 + b2];
        life[i] = life[j]; max[i] = max[j]; size[i] = size[j]; rot[i * 2] = rot[j * 2]; rot[i * 2 + 1] = rot[j * 2 + 1];
      }
      var kb = { x: 0, z: 0 }, push = { x: 0, z: 0 }, bar = 0;
      var cb = { n: 0, t: 0, kick: 0, el: q('[data-combo]'), num: q('[data-combon]'), shown: false, lv: '0' };
      var stat = { bursts: 0, chipsMade: 0, maxKb: 0 };
      function burst(x, y, z, sz, m, life0) {
        var u = null; for (var i = 0; i < bursts.length; i++) if (!bursts[i].on) { u = bursts[i]; break; }
        if (!u) { if (m === mP) return null; u = bursts.reduce(function (a, b) { return b.t / b.life > a.t / a.life ? b : a; }); }   // 다 쓰는 중이면 내 것은 제일 오래된 것을 빌린다(친구 것은 건너뜀)
        u.on = true; u.t = 0; u.life = life0; u.size = sz; u.spin = (Math.random() - 0.5) * 6; u.r.material = m; u.r.rotation.z = Math.random() * Math.PI;
        u.n.position.set(x, y, z); u.n.scaling.setAll(0.01); u.n.setEnabled(true); return u;
      }
      return {
        kb: kb, stat: stat, combo: cb,
        hit: function (ev, p, mine, sz) {
          var dx = boss.x - p.x, dz = boss.z - p.z, L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;   // 때린 사람 → 롤롤이 = 밀리는 쪽
          // 밀려남: 큰 스킬 · 치명타일수록 크게, 친구 것은 조금 — 바로 밀렸다가(멈칫 동안 그대로) 스르르 돌아온다
          var amp = (0.12 + sz * 0.62) * (ev.crit ? 1.6 : 1) * (mine ? 1 : 0.3);
          kb.x = kb.x * 0.45 + dx * amp; kb.z = kb.z * 0.45 + dz * amp; var kl = Math.hypot(kb.x, kb.z); if (kl > 1) { kb.x /= kl; kb.z /= kl; kl = 1; } stat.maxKb = Math.max(stat.maxKb, kl);
          // 맞은 자리 별: 몸에 묻히지 않게 카메라 쪽으로 조금 당긴다
          var cx = cam.position.x - ev.x, cy = cam.position.y - 1.7, cz = cam.position.z - ev.z, cl = Math.hypot(cx, cy, cz) || 1, y = 0.6 + Math.random() * 0.7;   // 카메라 쪽으로 당기면 높아진다 — 숫자(1.9~2.8)보다 아래에 보이게
          var hx = ev.x + cx / cl * 1.1, hy = y + cy / cl * 1.1, hz = ev.z + cz / cl * 1.1;
          if (mine) {
            if (burst(hx, hy, hz, (2.2 + sz * 2.2) * (ev.crit ? 1.5 : 1), ev.crit ? mG : mW, ev.crit ? 0.3 : 0.2)) stat.bursts++;
            // 조각: 때린 쪽 반대로 부채꼴로 튄다
            var n = 4 + Math.round(sz * 8) + (ev.crit ? 5 : 0), cols = [boss.phase === 2 ? PAL.boss2 : PAL.boss, PAL.bossTrim, '#ffffff', PAL.wheel, ev.crit ? PAL.spark : PAL.blush];
            for (var i = 0; i < n; i++) { var sp = 3.2 + Math.random() * 3.8 + sz * 3, side = (Math.random() - 0.5) * 2.8; addChip(ev.x, y, ev.z, dx * sp - dz * side, 2.2 + Math.random() * 3.6, dz * sp + dx * side, 0.09 + Math.random() * 0.11 + sz * 0.06, cols[i % cols.length]); }
            stat.chipsMade += n;
            // 카메라가 롤롤이 쪽으로 살짝 밀린다
            var pk = 0.18 + sz * 0.4 + (ev.crit ? 0.18 : 0); push.x = Math.max(-0.8, Math.min(0.8, push.x * 0.5 + dx * pk)); push.z = Math.max(-0.8, Math.min(0.8, push.z * 0.5 + dz * pk));
            // 콤보: 2초 안에 또 맞히면 이어진다 · 10 · 25 · 50 에서 한 번 통통
            cb.n++; cb.t = 0; cb.kick = 1; cb.num.textContent = String(cb.n);
            var lv = cb.n >= 50 ? '3' : cb.n >= 25 ? '2' : cb.n >= 10 ? '1' : '0'; if (lv !== cb.lv) { cb.lv = lv; cb.el.dataset.lv = lv; }
            if (cb.n >= 2 && !cb.shown) { cb.shown = true; cb.el.classList.add('on'); }
            if (cb.n === 10 || cb.n === 25 || cb.n === 50) { cb.el.classList.remove('bump'); void cb.el.offsetWidth; cb.el.classList.add('bump'); sfx.blip(cb.n === 50 ? 6 : cb.n === 25 ? 5 : 4); }
            bar = Math.max(bar, 0.55 + sz * 0.6 + (ev.crit ? 0.4 : 0));
          } else {
            if (Math.random() < 0.35 && burst(hx, hy, hz, 0.9, mP, 0.16)) stat.bursts++;
            bar = Math.max(bar, 0.25);
          }
        },
        comboK: function () { return Math.min(1, cb.n / 40); },
        bar: function (dt) { bar = Math.max(0, bar - dt * 4); return bar; },
        push: push,
        tick: function (adt, dt) {
          // 밀려남 · 카메라 밀림이 돌아온다(멈칫 동안은 그대로)
          var kd = Math.pow(0.0015, adt), pd = Math.pow(0.002, adt); kb.x *= kd; kb.z *= kd; push.x *= pd; push.z *= pd;
          for (var i = 0; i < bursts.length; i++) {
            var u = bursts[i]; if (!u.on) continue;
            u.t += adt; var k = u.t / u.life;
            if (k >= 1) { u.on = false; u.n.setEnabled(false); continue; }
            var s = u.size * (k < 0.22 ? ease(k / 0.22) * 1.25 : 1.25 - (k - 0.22) / 0.78 * 0.45);   // 확 터졌다 줄어듦
            u.n.scaling.setAll(Math.max(0.01, s)); u.r.rotation.z += u.spin * adt; u.c.scaling.setAll(k < 0.3 ? 1.3 : Math.max(0.05, 1.3 - (k - 0.3) * 2.4));
            var vis = k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55; u.r.visibility = vis; u.c.visibility = vis;
          }
          if (cn || chip.isVisible) {
            for (var c = 0; c < cn; c++) {
              life[c] -= adt; if (life[c] <= 0) { killChip(c); c--; continue; }
              var o = c * 3; Vv[o + 1] -= 16 * adt;
              P[o] += Vv[o] * adt; P[o + 1] += Vv[o + 1] * adt; P[o + 2] += Vv[o + 2] * adt;
              if (P[o + 1] < 0.06) { P[o + 1] = 0.06; Vv[o + 1] = Math.abs(Vv[o + 1]) * 0.3; Vv[o] *= 0.5; Vv[o + 2] *= 0.5; rot[c * 2 + 1] *= 0.6; }
              rot[c * 2] += rot[c * 2 + 1] * adt; var a = rot[c * 2], sk = size[c] * Math.min(1, life[c] / max[c] * 3);
              B.Quaternion.RotationYawPitchRollToRef(a * 1.3, a, a * 0.7, tq); tsc.set(sk, sk * 0.7, sk); tpos.set(P[o], P[o + 1], P[o + 2]);
              B.Matrix.ComposeToRef(tsc, tq, tpos, tm); tm.copyToArray(cm, c * 16);
            }
            chip.thinInstanceCount = cn; chip.isVisible = cn > 0;
            if (cn) { chip.thinInstanceBufferUpdated('matrix'); chip.thinInstanceBufferUpdated('color'); }
          }
          // 콤보: 2초 안 맞히면 사라짐 · 맞힐 때마다 숫자가 톡
          if (cb.n) { cb.t += dt; if (cb.t > 2) { cb.n = 0; cb.lv = '0'; cb.el.dataset.lv = '0'; if (cb.shown) { cb.shown = false; cb.el.classList.remove('on', 'bump'); } } }
          if (cb.kick > 0) { cb.kick = Math.max(0, cb.kick - dt * 7); cb.num.style.transform = cb.kick ? 'scale(' + (1 + cb.kick * 0.4).toFixed(3) + ')' : ''; }
        },
        live: function () { return { bursts: bursts.filter(function (u) { return u.on; }).length, chips: cn }; },
        warm: function () {   // 처음 맞힐 때 멈칫하지 않게: 바닥 밑에서 거의 안 보이게 한 번 그려 재질을 미리 준비
          [mW, mG, mP].forEach(function (m) { burst(camT.x, -3, camT.z, 0.01, m, 0.05); });
          addChip(camT.x, -3, camT.z, 0, 0, 0, 0.01, '#ffffff'); if (cn) life[cn - 1] = max[cn - 1] = 0.05;
        }
      };
    })();
    HK.warm();
    function hitStats() {   // 시험용: 때린 손맛이 실제로 났나(맞은 자리 별 · 조각 · 콤보 · 밀려남 · HP 흰 띠 %) — 화면 배치를 다시 재지 않는 값만(stats 를 자주 불러도 가볍게)
      var lv = HK.live();
      return { bursts: HK.stat.bursts, chipsMade: HK.stat.chipsMade, liveBursts: lv.bursts, liveChips: lv.chips, maxKb: +HK.stat.maxKb.toFixed(3), kb: +Math.hypot(HK.kb.x, HK.kb.z).toFixed(3),
        combo: HK.combo.n, comboOn: HK.combo.shown, ghost: parseFloat(q('[data-bghost]').style.width) || 0, cur: parseFloat(q('[data-bcur]').style.width) || 0 };
    }

    /* ───────── 맞힘 · 범위 · 쓰러짐 … 하나하나에 반응 ───────── */
    var stopT = 0, bossFlash = 0, bossSquash = 0, bossHurtVoice = 0, steamT = 0, flinch = 0;
    function addShake(k) { shake = Math.max(shake, k); }
    function hitstop(ms) { stopT = Math.max(stopT, ms / 1000); }
    function react(ev) {
      var p = ev.who != null ? st.players[ev.who] : null, ch = p ? chars[p.i] : null;
      switch (ev.type) {
        case 'cast': {
          var S = ev.id === 'basic' ? SK.BASIC : SK.get(ev.id), K = KD(ev.id), from = new V3(ev.fx, 0, ev.fz), to = new V3(ev.tx, 0, ev.tz);
          FX.cast(scene, { id: ev.id, tier: ev.tier || 1, from: from, to: to, color: p.me ? S.color : p.color, scale: p.me ? 1 : 0.72, noLens: !p.me, onShake: p.me ? addShake : null });   // 화면을 덮는 물보라 · 흔들림은 내 스킬만
          if (ch) ch.kick = K === 'tide' ? 1.6 : 1;
          if (ch && ch.M && ANIM[K]) { ch.act = ANIM[K]; ch.actT = ch.act[1]; ch.restart = true; }   // 모델: 스킬 동작
          if (p.me) {
            if (K === 'basic') sfx.pew(); else if (K === 'dash') sfx.whoosh(); else if (K === 'bubble') sfx.plop(); else if (K === 'whirl') sfx.swirl();
            else if (K === 'tide') { sfx.whoosh(); later(function () { sfx.whomp(); }, 650); kickCam = 1; big(esc(S && S.name ? S.name : '해일') + '!', 700, 'tide'); }
            if (ev.id !== 'basic') { var sl = q('[data-slot="' + ev.id + '"]'); if (sl) { sl.classList.remove('fire'); void sl.offsetWidth; sl.classList.add('fire'); } }
          } else if (ev.id !== 'basic' && Math.random() < 0.5) { if (K === 'bubble') sfx.plop(); else if (K === 'tide') sfx.whomp(); }
          break;
        }
        case 'hit': {
          var hk = KD(ev.id), mine = p.me, sz = hk === 'tide' ? 1 : hk === 'dash' ? 0.6 : hk === 'bubble' ? 0.45 : hk === 'whirl' ? 0.25 : 0.18;
          var y = 1.9 + Math.random() * 0.9;
          if (!mine) popParty(ev.who, ev.x, ev.z, ev.amount);
          else if (ev.crit) pop(ev.x, y, ev.z, fmt(ev.amount) + '!', 'crit');
          else popMine(ev.x, y, ev.z, ev.amount);
          if (ev.weak && mine && (!popMine.weakT || performance.now() - popMine.weakT > 500)) { popMine.weakT = performance.now(); pop(ev.x, y + 0.7, ev.z, '약점!', 'weak', 0.7); }
          bossFlash = Math.max(bossFlash, mine ? 1 : 0.55); bossSquash = Math.max(bossSquash, clamp(sz * (ev.crit ? 1.5 : 1) + 0.15, 0.2, 1)); flinch = 1;
          HK.hit(ev, p, mine, sz);   // 밀려남 · 맞은 자리 별 · 조각 · 콤보 · 카메라 밀림 · HP 띠 흔들림
          if (mine) {
            FX.splash(scene, new V3(ev.x, 1.4, ev.z), { size: 0.6 + sz, color: hk === ev.id || hk === 'basic' ? '#9fe3ff' : (SK.get(ev.id) || {}).color || '#9fe3ff' });
            if (ev.crit || sz >= 0.45) FX.ring(scene, new V3(ev.x, 0.6, ev.z), { size: 2 + sz * 4, color: ev.crit ? '#ffe066' : '#ffffff', dur: 0.3 });
            if (ev.crit) FX.sparkle(scene, new V3(ev.x, 2, ev.z), { n: 6, speed: 3, up: 3 });
            addShake(0.12 + sz * (ev.crit ? 0.55 : 0.35));
            if (hk === 'tide') hitstop(90); else if (ev.crit && sz >= 0.45) hitstop(70); else if (hk === 'dash' || (ev.crit && hk === 'basic')) hitstop(45); else if (hk === 'basic') hitstop(25);   // 물총 한 발에도 아주 짧게 멈칫
            sfx.hit(ev.crit, true, HK.comboK());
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
          if (p.me) pop(ev.x, 2.3, ev.z, '-' + fmt(ev.amount), 'ouch', 0.8);
          if (ch) ch.hurt = 1;
          if (ch && ch.M && !(ch.actT > 0)) { ch.act = ANIM.hurt; ch.actT = ANIM.hurt[1]; ch.restart = true; }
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
          later(function () { if (boss.dizzyT > 0) tip('지금이 기회! 피해 ×1.5'); }, 600);
          break;
        }
        case 'recover': callout(world.bossName + ': 정신 차렸다!'); break;
        case 'phase2': {   // 큰 글자 · 안내는 바로 뒤 'transform'(변신 연출)이 낸다
          BP.blush.forEach(function (b) { b.material.emissiveColor = C3.FromHexString(PAL.blushMad); b.scaling.setAll(1.35); });
          BP.shellM.diffuseColor = C3.FromHexString(PAL.boss2);
          break;
        }
        case 'transform': transformOpen(ev); break;
        case 'shrink': shrinkFx(ev); break;
        case 'burn': burnFx(ev); break;
        case 'quiz': quizOpen(ev); break;
        case 'quizEnd': quizEnd(ev); break;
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
    var hudCache = {}, meterT = 0, chip = { clock: 0, hist: [[0, 1]], w: 1 }, bbarEl = q('.rd-bbar');
    function setText(sel, v) { if (hudCache[sel] === v) return; hudCache[sel] = v; q(sel).textContent = v; }
    function setStyle(el, k, v) { var key = k + (el.dataset.k || (el.dataset.k = String(Math.random()))); if (hudCache[key] === v) return; hudCache[key] = v; if (k.charAt(0) === '-') el.style.setProperty(k, v); else el.style[k] = v; }
    var partyEl = q('[data-party]');
    partyEl.innerHTML = st.players.slice(1).map(function (p) {
      return '<div class="rd-pf rd-panel" data-pf="' + p.i + '" style="--pc:' + p.color + '"><span class="av"></span><div><div class="nm"><b>' + esc(p.name) + '</b><span>Lv' + p.level + '</span><em>쓰러짐</em></div><div class="bar"><i></i></div></div></div>';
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
      // 흰 띠(깎인 만큼): 0.4초 전 HP 를 따라간다 — 맞으면 깎인 만큼 남았다가 0.4초 뒤 따라 줄어든다(연타 중에도 늘 0.4초 뒤)
      chip.clock += dt;
      if (hudCache.layerIdx !== idx) { hudCache.layerIdx = idx; chip.hist.length = 0; chip.hist.push([chip.clock, 1]); chip.w = 1; }   // 새 줄 = 꽉 찬 흰 띠에서 시작
      if (frac !== chip.hist[chip.hist.length - 1][1]) chip.hist.push([chip.clock, frac]);
      while (chip.hist.length > 1 && chip.hist[1][0] <= chip.clock - 0.4) chip.hist.shift();
      var chipTo = chip.hist[0][1]; chip.w = chipTo > chip.w ? chipTo : chip.w + (chipTo - chip.w) * Math.min(1, dt * 14); if (chip.w < frac) chip.w = frac;
      setStyle(ghost, 'width', (chip.w * 100).toFixed(2) + '%');
      var bsh = HK.bar(dt);   // 맞으면 HP 띠가 살짝 흔들린다
      setStyle(bbarEl, 'transform', bsh > 0.02 ? 'translate(' + ((Math.random() - 0.5) * bsh * 8).toFixed(1) + 'px,' + ((Math.random() - 0.5) * bsh * 4).toFixed(1) + 'px)' : 'none');
      setStyle(q('[data-btotal]'), 'width', (b.hp / b.hpMax * 100).toFixed(2) + '%');
      var hk = b.hp / b.hpMax, ph = b.dizzyT > 0 ? 'stag' : b.enraged ? 'rage' : b.phase === 2 ? 'mad' : 'p1';
      setText('[data-bpct]', (hk * 100).toFixed(hk < 0.1 && hk > 0 ? 1 : 0) + '%');
      setText('[data-phase]', { stag: '기절!', rage: '폭주!', mad: '2단계 · 화남', p1: '1단계' }[ph]);
      if (hudCache.ph !== ph) { hudCache.ph = ph; q('[data-phase]').className = 'rd-phase ' + ph; box.dataset.bphase = ph; }
      var sgc = b.dizzyT > 0 ? 'full' : b.phase === 2 ? 'on' : 'off';
      if (hudCache.sg !== sgc) { hudCache.sg = sgc; q('[data-stag]').className = 'rd-stag ' + sgc; }
      setText('[data-stagt]', sgc === 'full' ? '기절! 피해 ×1.5' : sgc === 'on' ? '기절 게이지 · 등 톱니를 맞혀요' : '기절 게이지 · 2단계부터');
      setStyle(q('[data-stagi]'), 'width', ((b.dizzyT > 0 ? b.dizzyT / R.CFG.dizzyTime : b.phase === 2 ? b.stagger : 0) * 100).toFixed(1) + '%');
      var res = R.result(st);
      setText('[data-world]', fmt(Math.max(0, world.hpLeft - res.partyDamage)));
      var left = R.CFG.timeMax - st.t; setText('[data-timer]', mmss(left));
      q('.rd-timer').className = 'rd-timer rd-panel' + (left < 30 && st.phase === 'fight' ? ' low' : '');
      // 나
      setText('[data-mehp]', fmt(me.hp) + ' / ' + fmt(me.hpMax));
      var bf = me.buffT > 0 && !ended; if (hudCache.bf !== bf) { hudCache.bf = bf; q('[data-buff]').hidden = !bf; }
      if (bf) setText('[data-bufft]', Math.ceil(me.buffT) + '초');
      setStyle(q('[data-mebar]'), 'width', (me.hp / me.hpMax * 100).toFixed(1) + '%');
      q('.rd-me').className = 'rd-me rd-panel' + (me.hp / me.hpMax < 0.3 ? ' low' : '') + (me.down ? ' down' : '');
      if (hudCache.down !== me.down) { hudCache.down = me.down; box.classList.toggle('me-down', me.down && !ended); }
      // 스킬 칸
      slots.forEach(function (sl) {
        var el = q('[data-slot="' + sl.id + '"]'), cdv = sl.id === 'dodge' ? me.dodgeCd : me.cds[sl.id] || 0, full = sl.id === 'dodge' ? R.CFG.dodgeCd : sl.S.cd;
        var pct = cdv > 0 ? cdv / full : 0;
        setStyle(el, '--p', pct.toFixed(3));
        var lbl = cdv > 0.05 && full > 1 ? (cdv < 1 ? cdv.toFixed(1) : String(Math.ceil(cdv))) : '';
        var cn = el.querySelector('.cdn'); if (cn.textContent !== lbl) cn.textContent = lbl;
        var qd = ctl.pending() === sl.id; if (el.dataset.qd !== String(qd)) { el.dataset.qd = String(qd); el.classList.toggle('queued', qd); }
        var ready = cdv <= 0 && !(me.skills[sl.id] === 0);
        if (el.dataset.ready !== String(ready)) { el.dataset.ready = String(ready); el.classList.toggle('ready', ready); if (ready && sl.id !== 'basic' && sl.id !== 'dodge' && st.t > 1) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); } }
      });
      // 파티 칸
      st.players.slice(1).forEach(function (p) {
        var el = partyEl.querySelector('[data-pf="' + p.i + '"]');
        setStyle(el.querySelector('i'), 'width', (p.hp / p.hpMax * 100).toFixed(1) + '%');
        if (el.dataset.dn !== String(p.down)) { el.dataset.dn = String(p.down); el.className = 'rd-pf rd-panel' + (p.down ? ' down' : ''); }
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
        var kk = helper ? helper.revive.t / R.CFG.reviveTime : 1 - me.downT / R.CFG.downTime;
        var msg = '<span class="rd-ring' + (helper ? ' help' : '') + '" style="--k:' + clamp(kk, 0, 1).toFixed(2) + '"><b>' + (helper ? '♥' : Math.ceil(me.downT)) + '</b></span>' +
          '<span class="rd-dtx"><b>쓰러졌어요</b>' + (helper ? '<small>' + esc(ga(helper.name)) + ' 일으켜 주는 중…</small>' : '<small>' + Math.ceil(me.downT) + '초 뒤 일어나요 · 친구가 오면 더 빨리!</small>') + '</span>';
        if (dn.innerHTML !== msg) dn.innerHTML = msg;
        dn.hidden = false;
      } else dn.hidden = true;
    }

    /* ───────── 매 프레임 ───────── */
    var last = performance.now(), prevNow = last, beat = 0, fpsAvg = 60, runT = 0;
    var music = { on: false };
    function frame() {
      if (!alive) return;
      var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      fpsAvg += (1 / Math.max(0.001, dt) - fpsAvg) * 0.05;
      var simDt = dt;
      if (stopT > 0) { stopT -= dt; simDt = 0; }
      if (paused) simDt = 0;
      updateMouseGround();
      if (intro) introTick(dt);
      // 입력(키 · 클릭 · 매 장면 조작)이 걸음 밖에서 낸 사건(내 스킬 · 물총 · 구르기)은 다음 걸음(R.step)이 비우기 전에 먼저 그린다.
      // 안 그러면 내 스킬 그림 · 소리 · 칸 번쩍 · 동작이 통째로 사라진다(친구 봇은 걸음 안에서 내서 멀쩡했다)
      if (st.phase === 'fight' && st.events.length) { var outside = st.events; st.events = []; outside.forEach(react); }
      if (st.phase === 'fight' && simDt > 0) {
        R.step(st, simDt);
        st.events.slice().forEach(react);
        st.events = [];   // 그린 사건은 비운다 — 위 줄이 다음 장면에 입력 사건만 보게
        // 규칙 쪽에서 사라진 범위인데 그림이 남았으면 지운다(그림이 바닥에 붙어 남지 않게)
        for (var tid in teles) { var tg = teles[tid]; if (tg.t.done || st.teles.indexOf(tg.t) < 0) dropTele(tid, false); }
        flushParty(simDt);
        if (keysT > 0) { keysT -= simDt; if (keysT <= 0) box.classList.remove('keys-on'); }
        runT += simDt;
        var b0 = Math.floor(beat), bpm = boss.enraged ? 156 : boss.phase === 2 ? 144 : 132;
        beat += simDt * bpm / 60;
        if (Math.floor(beat) > b0) sfx.beat(Math.floor(beat), boss.phase === 2 ? 1 : 0.3);
      }
      var gdt = paused ? 0 : dt;
      quizTick(gdt); transformTick(gdt); fallTick(gdt);
      animate(dt, now / 1000, stopT > 0);
      hud(dt);
      scene.render();
      if (aq) aq.tick(now - prevNow, performance.now() - now);
      prevNow = now;
    }
    var bossT = 0, blinkT = 2, lastBossX = boss.x, lastBossZ = boss.z, wheelSpin = 0, endT = 0, runAway = null, hoverY = 0, bsayEl = null;
    function animate(dt, T, hs) {
      var adt = hs ? 0 : dt;   // 멈칫(hitstop) 동안엔 흰 번쩍 · 찌그러진 자세가 그대로 머문다
      bossFlash = Math.max(0, bossFlash - adt * 9); bossSquash = Math.max(0, bossSquash - adt * 5); flinch = Math.max(0, flinch - adt * 6);
      shake = Math.max(0, shake * Math.pow(0.004, dt) - dt * 0.05); kickCam = Math.max(0, kickCam - dt * 1.5); cheer = Math.max(0, cheer - dt * 0.5); cursorKick = Math.max(0, cursorKick - dt * 5);
      if (pipe) { pipe.chromaticAberration.aberrationAmount = shake * 25; pipe.imageProcessing.exposure = 0.98 - duskK * 0.08 + bossFlash * 0.04 + kickCam * 0.15; }
      // 롤롤이
      if (runAway) {
        runAway.t += dt; var rk = Math.min(1, runAway.t / 2.2);
        boss.x = runAway.x + Math.sin(runAway.a) * rk * rk * 30; boss.z = runAway.z + Math.cos(runAway.a) * rk * rk * 30; boss.face = runAway.a;
      }
      HK.tick(adt, paused ? 0 : dt);
      bossN.position.x = boss.x + HK.kb.x; bossN.position.z = boss.z + HK.kb.z;   // 밀려남은 그림만(규칙 좌표는 그대로)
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
        if (intro) { jumpY = intro.hop || 0; if (jumpY > 0) lean = 0.3; }   // 오프닝: 울타리를 붕 넘어 들어온다
        bossS.rotation.x += ((lean + flinch * -0.08) - bossS.rotation.x) * Math.min(1, dt * 12);
      }
      hoverY += ((st.quiz && !ended ? 1.6 : 0) - hoverY) * Math.min(1, dt * 3);   // 퀴즈: 가운데에 떠서 문제를 낸다
      bossJ.position.y = 1.4 + jumpY + hop + hoverY + Math.sin(T * 2.2) * 0.12 * (hoverY / 1.6) + (boss.dizzyT > 0 ? 0 : Math.abs(Math.sin(bossT * 2.6)) * 0.06);
      if (shield.isEnabled()) { var shk = st.quiz && !ended ? 1 : 0; shield.scaling.setAll(Math.max(0.01, shield.scaling.x + (shk * (1 + Math.sin(T * 3) * 0.03) - shield.scaling.x) * Math.min(1, dt * 6))); shieldM.alpha = 0.12 + 0.08 * Math.sin(T * 4); if (!shk && shield.scaling.x < 0.05) shield.setEnabled(false); }
      var bsEl = bsayEl || (bsayEl = q('[data-bsay]')); if (bsEl.classList.contains('on')) { var bsp = project(new V3(boss.x + Math.cos(YAW) * 2.8, 1.4 + hoverY + 1.5 * bossN.scaling.y, boss.z - Math.sin(YAW) * 2.8)); bsEl.style.transform = 'translate(' + bsp.x.toFixed(1) + 'px,' + bsp.y.toFixed(1) + 'px)'; }   // 머리 오른쪽 위(위 문제 카드에 안 가리게)
      if (transFx && !transFx.done) { var tk = Math.min(1, transFx.t / Math.max(0.01, transFx.dur)); bossS.rotation.z = Math.sin(T * 55) * 0.05 * (0.4 + tk); bossS.rotation.x = Math.sin(T * 47) * 0.03 * tk; }
      if (PH2 && PH2.swapped) {   // 2단계: 불꽃 굴뚝이 춤추고 · 뿔이 톡 붙는다
        PH2.pop = Math.min(1, PH2.pop + dt * 3); var pk = PH2.pop < 0.6 ? PH2.pop / 0.6 * 1.2 : 1.2 - (PH2.pop - 0.6) / 0.4 * 0.2; PH2.horns.scaling.setAll(Math.max(0.01, pk));
        PH2.f1.scaling.set(1 + Math.sin(T * 23) * 0.12, 1 + Math.sin(T * 17) * 0.25, 1 + Math.cos(T * 21) * 0.12); PH2.f2.scaling.y = 1 + Math.sin(T * 29) * 0.3; PH2.flame.rotation.y += dt * 3;
      }
      bossJ.rotation.x = flip;
      var wob = Math.sin(bossT * 4) * 0.025;
      bossS.scaling.set(1 + sq * 0.16 - wob, 1 - sq * 0.22 + wob, 1 + sq * 0.16 - wob);
      BP.arms[0].rotation.y = armL; BP.arms[1].rotation.y = armR; BP.arms[0].rotation.z = Math.sin(T * 2) * 0.1; BP.arms[1].rotation.z = -Math.sin(T * 2) * 0.1;
      // 눈 깜빡 · 눈동자는 나를 본다 · 기절하면 빙글빙글
      blinkT -= dt; var blink = blinkT < 0.12 ? 0.15 : 1; if (blinkT < 0) blinkT = 2 + Math.random() * 2.5;
      var dizzy = boss.dizzyT > 0 || (runAway && ended);
      var lid = intro ? intro.eye : 1;   // 오프닝: 감은 눈 → 번쩍
      BP.eyes.forEach(function (e, i) { e.scaling.y = 1.12 * (dizzy ? 1 : blink) * lid; BP.pupils[i].setEnabled(!dizzy && blink > 0.5 && lid > 0.5); BP.swirls[i].setEnabled(dizzy); BP.swirls[i].rotation.z += dt * 8; });
      var lx = clamp((me.x - boss.x) * 0.02, -0.08, 0.08); BP.pupils.forEach(function (p, i) { p.position.x = (i ? 0.52 : -0.52) + lx; });
      var roar = intro ? intro.roar : 0;
      BP.mouth.scaling.y = 0.42 + (tele ? 0.25 : 0) + flinch * 0.3 + (dizzy ? 0.2 : 0) + roar * 0.55;
      var mad = boss.phase === 2 || (intro && intro.snapped);   // 오프닝에서 눈을 번쩍 뜬 뒤 = 귀엽게 화난 얼굴
      BP.brows.forEach(function (b, i) { b.position.y = 0.86 - (mad ? 0.1 : 0) - roar * 0.08 + (dizzy ? 0.14 : 0); b.rotation.z = Math.PI / 2 + (i ? 1 : -1) * (dizzy ? -0.2 : mad ? 0.62 + roar * 0.12 : 0.42); });
      if (intro) BP.blush.forEach(function (b) { b.scaling.setAll(1 + roar * 0.35); });
      // 약점 톱니
      var gearOn = boss.weak && boss.dizzyT <= 0 && st.phase === 'fight';
      if (BP.gear.isEnabled() !== gearOn) { BP.gear.setEnabled(gearOn); if (gearOn) FX.sparkle(scene, BP.gear.getAbsolutePosition(), { n: 10, speed: 2, color: PAL.gear }); }
      if (gearOn) { BP.gear.rotation.z += dt * 4; var pl = 1 + Math.sin(T * 8) * 0.12; BP.gear.scaling.setAll(pl); BP.halo.visibility = 0.6 + Math.sin(T * 8) * 0.3; }
      // 화나면 김이 폭폭
      steamT -= dt;
      if ((boss.phase === 2 || boss.enraged) && steamT <= 0 && st.phase === 'fight') { steamT = boss.enraged ? 0.25 : 0.6; FX.puff(scene, BP.chim.getAbsolutePosition().add(new V3(0, 0.35, 0)), { n: 1, size: 0.42 }); if (Math.random() < 0.15) sfx.steam(); }
      // 흰 번쩍
      var tglow = transFx && !transFx.done ? (0.25 + 0.25 * Math.sin(T * 22)) * Math.min(1, transFx.t / Math.max(0.01, transFx.dur) * 1.5) : 0;   // 변신: 몸이 자홍빛으로 번쩍번쩍
      bossMats.forEach(function (bm) { bm.m.emissiveColor.copyFrom(bm.base); if (bossFlash > 0) bm.m.emissiveColor.r += (1 - bm.base.r) * bossFlash * 0.85, bm.m.emissiveColor.g += (1 - bm.base.g) * bossFlash * 0.85, bm.m.emissiveColor.b += (1 - bm.base.b) * bossFlash * 0.85; if (tglow) { bm.m.emissiveColor.r += tglow; bm.m.emissiveColor.b += tglow * 0.8; } });
      if (boss.phase === 2 || (intro && intro.snapped)) BP.blush.forEach(function (b) { b.material.emissiveColor.copyFrom(C3.FromHexString(PAL.blushMad)); });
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
        if (c.M) {   // 모델: 자세는 동작이 맡고, 몸 노드는 돌진 숙임 · 맞힘 반동만
          modelAnim(c, p, sp, adt);
          c.body.rotation.x += ((p.dash ? 0.3 : 0) - c.kick * 0.12 - c.body.rotation.x) * Math.min(1, dt * 14);
          c.body.position.y = p.dodge || p.down ? 0 : (c.kick > 1 ? (c.kick - 1) * 0.6 : 0); c.body.position.z = 0;
          if (p.dash && Math.random() < 0.7) FX.splash(scene, new V3(p.x, 0.2, p.z), { size: 0.35, color: '#bfefff' });
        } else if (p.down) {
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
        c.body.rotation.z = intro && intro.t > IT.lamp && intro.t < IT.burst ? Math.sin(T * 38 + p.i) * 0.05 : 0;   // 오프닝: 긴장해서 달달
        if (!c.M) c.gun.position.z = 0.28 - c.kick * 0.12;   // 모델은 쏘는 동작이 반동을 맡는다
        if (c.ring) { c.ring.scaling.setAll((1 + Math.sin(T * 4) * 0.06) * (p.buffT > 0 ? 1.25 : 1)); c.ring.setEnabled(!p.down); var rm2 = p.buffT > 0 ? mat('#ffd23f', 0.6, 0.95, 'flat') : mat(p.color, 0.6, 0.9, 'flat'); if (c.ring.material !== rm2) c.ring.material = rm2; }
        if (p.buffT > 0 && Math.random() < dt * 6) FX.sparkle(scene, new V3(p.x, 0.6, p.z), { n: 1, speed: 1.5, up: 2.5, color: '#ffe066' });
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
        var a = (T * 0.22 - i * trainGap) % (Math.PI * 2), v = railAt(a), v2 = railAt(a + 0.02);
        n.position.set(v.x, v.y + 0.2, v.z); n.lookAt(new V3(v2.x, v2.y + 0.2, v2.z));
      });
      var ex = 1 + cheer + (boss.dizzyT > 0 ? 0.6 : 0);
      crowd.forEach(function (c) { c.n.position.y = c.y0 + Math.abs(Math.sin(T * c.sp * (0.6 + 0.2 * ex) + c.ph)) * 0.25 * ex; });
      fans.forEach(function (f) { var w = ex > 1.4 || Math.sin(T * 0.7 + f.ph) > 0.55 ? 'Cheer' : 'Idle'; if (f.anim !== w) { if (f.g) f.g.stop(); f.anim = w; f.g = f.M.anims[w]; if (f.g) f.g.start(true, 0.9 + f.ph * 0.1); } });   // 모델 관객
      if (outsideWheel) { outsideWheel.rotation.z += dt * 0.08; for (var wc = 0; wc < wheelCabs.length; wc++) wheelCabs[wc].rotation.z = -outsideWheel.rotation.z; }   // 곤돌라는 늘 똑바로
      // 커서
      cursorN.position.set(mouse.gx, 0, mouse.gz); cursorN.rotation.y += dt * 1.5;
      var overBoss = Math.hypot(mouse.gx - boss.x, mouse.gz - boss.z) < R.CFG.bossR + 0.3;
      var cs2 = (1 + Math.sin(T * 6) * 0.06) * (1 + cursorKick * 0.4) * (overBoss ? 1.5 : 1); cursorN.scaling.set(cs2, 1, cs2);
      cursorN.setEnabled(st.phase === 'fight' && !paused && !ended && !me.down);
      cr1.material = overBoss ? mat('#ff7a90', 0, 0.95, 'flat') : mat('#ffffff', 0, 0.9, 'flat');
      // 튀는 숫자
      pops = pops.filter(function (pp) {
        pp.t += dt; var k = pp.t / pp.life, s = project(pp.p.add(new V3(0, pp.t * 1.2, 0)));
        var cr = pp.cls === 'crit', pk = Math.min(1, pp.t / (cr ? 0.24 : 0.16)), c1 = cr ? 6 : pp.cls === 'party' ? 1.7 : 4, u = pk - 1, sc3 = pk < 1 ? Math.max(0.2, 1 + (c1 + 1) * u * u * u + c1 * u * u) : 1;   // 튀어나올 때 넘쳤다가(치명타는 훨씬 크게) 제자리
        pp.el.style.transform = 'translate(' + (s.x + pp.ox + pp.vx * pp.t).toFixed(1) + 'px,' + (s.y + pp.oy).toFixed(1) + 'px) scale(' + sc3.toFixed(2) + ')';
        pp.el.style.opacity = String(k > 0.7 ? Math.max(0, (1 - k) / 0.3) : 1);
        if (k >= 1) { pp.el.style.opacity = '0'; popPool.push(pp.el); return false; }
        return true;
      });
      if (intro) introCam(dt);
      else { reframe(dt); placeCam(dt); }
    }

    /* ───────── 보스 등장 오프닝 (약 5초 · 클릭 · Space · Esc 로 건너뜀) ─────────
       불 꺼진 경기장 → 카메라가 딱 딱 끊어 보여 준다: 부서진 레일 · 깜빡이는 등불 · 긴장한 파티 얼굴(멀리서 레일이 덜컹덜컹)
       → 롤롤이가 울타리를 넘어 쾅 등장(화면 흔들림) → 얼굴 가까이: 눈 번쩍 · 귀엽게 화난 으르렁 + 김 → 이름 카드 쾅
       → 카메라가 물러나 싸움 시점(쿼터뷰)에 앉고 "시작!".
       이름 카드의 말은 회사 섬 지도에서만 가져온다(다른 설정을 지어내지 않는다):
         자료/도로랜드-섬-지도-2026-10-19.md 63행 「관리동 · 정비동 — 롤러코스터 차량을 손보는 정비동」 · 32행 「롤러코스터 … 나무 터널」
         → 롤롤이 = 정비동에서 (이상 현상으로) 폭주한 롤러코스터 차량 (CLAUDE.md 방향 11/30 · 기획/27). */
    var intro = null, introPlayed = false, wantIntro = o.intro !== false;
    var IT = { rails: 0.8, lamp: 1.4, party: 2.0, burst: 2.75, land: 3.2, face: 3.45, snap: 3.62, card: 4.25, done: 5.45 };
    var LIGHT = { hemi: hemi.intensity, sun: sun.intensity, fog: fogC.clone() }, DARK = C3.FromHexString('#2b2342');
    var partyAng = R.CFG.startAng, BURST_A = partyAng + Math.PI;   // 롤롤이는 파티 맞은편(경기장 너머)에서 뛰어든다
    function setLight(k) {   // 0 = 불 꺼진 경기장 · 1 = 싸움 조명
      hemi.intensity = 0.14 + (LIGHT.hemi - 0.14) * k; sun.intensity = 0.06 + (LIGHT.sun - 0.06) * k;
      C3.LerpToRef(DARK, LIGHT.fog, k, scene.fogColor); scene.clearColor.r = scene.fogColor.r; scene.clearColor.g = scene.fogColor.g; scene.clearColor.b = scene.fogColor.b;
      if (pipe) pipe.imageProcessing.vignetteWeight = 1.2 + (1 - k) * 3.5;
    }
    function playIntro() {
      if (intro || introPlayed) return false;
      introPlayed = true;
      intro = { t: 0, cut: -1, eye: 0.08, roar: 0, light: 0, sparkT: 0, rattleT: 0, hop: 0, said: false, landed: false, snapped: false, carded: false };
      box.classList.add('intro');
      q('[data-over]').hidden = true;
      setLight(0);
      bossN.setEnabled(false); cars.forEach(function (c) { c.n.setEnabled(false); });
      st.players.forEach(function (p) { p.face = Math.atan2(-p.x, -p.z); });   // 다들 경기장 가운데를 본다
      flashEl(0.9);
      sfx.blip(0); sfx.hum();
      return true;
    }
    function flashEl(k) { var f = q('[data-flash]'); f.style.transition = 'none'; f.style.opacity = String(k); void f.offsetWidth; f.style.transition = ''; f.style.opacity = '0'; }
    function cut(n) {   // 장면이 딱 바뀔 때: 짧은 소리 + 아주 짧은 흰 번쩍
      if (intro.cut === n) return; intro.cut = n;
      if (n > 0 && n < 4) { sfx.blip(n); flashEl(0.18); }
    }
    function lampFlicker(T, dark) {   // 어두울 땐 대부분 켜져 있다가 툭툭 꺼진다(고장 난 등불). 밝으면 늘 켜짐 · 빛기둥 없음
      lamps.forEach(function (l, i) {
        var on = dark ? (Math.sin(T * (17 + i * 5) + l.ph) > 0.8 || Math.sin(T * 7.3 + l.ph * 3) > 0.92 ? 0.06 : 1) : 1;
        var beam = dark ? 0.16 * on : 0;
        if (l.on !== on || l.b !== beam) { l.on = on; l.b = beam; l.m.emissiveColor = C3.FromHexString(PAL.light).scale(on); l.beam.alpha = beam; }
      });
    }
    function burstPos(k) {   // 경기장 밖(반지름 30) → 가운데. 울타리 위를 붕 넘는다
      var e = 1 - Math.pow(1 - k, 2.2), r = 30 * (1 - e);
      return { x: Math.sin(BURST_A) * r, z: Math.cos(BURST_A) * r, y: Math.sin(Math.min(1, k * 1.15) * Math.PI) * 5.5 };
    }
    function introTick(dt) {
      var I0 = intro; I0.t += dt; var t = I0.t, T = performance.now() / 1000;
      lampFlicker(T, t < IT.land + 0.25);
      // 1) 들어옴: 불 꺼진 경기장 · 2) 부서진 레일(불꽃) · 3) 깜빡이는 등불 · 4) 긴장한 파티
      if (t < IT.rails) cut(0);
      else if (t < IT.lamp) { cut(1); I0.sparkT -= dt; if (I0.sparkT <= 0) { I0.sparkT = 0.16; FX.sparkle(scene, new V3(broken.position.x + (Math.random() - 0.5) * 2, 0.4, broken.position.z + (Math.random() - 0.5) * 2), { n: 5, speed: 3, up: 3, size: 0.3, color: '#ffd166' }); } }
      else if (t < IT.party) cut(2);
      else if (t < IT.burst) {
        cut(3);
        if (!I0.said) { I0.said = true; [['…뭐야?', 0], ['덜컹덜컹 소리…', 1], ['온다!', 2]].forEach(function (s2) { var c = chars[s2[1] + 1] || chars[0]; c.sayT = 1.4; c.sayText = s2[0]; }); }
      }
      // 멀리서 레일 덜컹덜컹 — 점점 빨라진다
      if (t > 0.4 && t < IT.land) { I0.rattleT -= dt; if (I0.rattleT <= 0) { var kk = (t - 0.4) / (IT.land - 0.4); I0.rattleT = 0.34 - kk * 0.24; sfx.rattle(0.3 + kk * 0.7); if (t > IT.party) shake = Math.max(shake, 0.05 + kk * 0.12); } }
      // 5) 쾅 등장
      if (t >= IT.burst && t < IT.face) {
        cut(4);
        if (!bossN.isEnabled()) {
          bossN.setEnabled(true); cars.forEach(function (c) { c.n.setEnabled(true); });
          var p0 = burstPos(0); trail.length = 0; for (var i = 0; i < 80; i++) trail.push({ x: p0.x + Math.sin(BURST_A) * i * 0.15, z: p0.z + Math.cos(BURST_A) * i * 0.15 });
          sfx.boss('mad');
        }
        var kb = clamp((t - IT.burst) / (IT.land - IT.burst), 0, 1), bp = burstPos(kb);
        boss.x = bp.x; boss.z = bp.z; boss.face = BURST_A + Math.PI; I0.hop = kb < 1 ? bp.y : 0;
        if (kb >= 1 && !I0.landed) {
          I0.landed = true; boss.x = 0; boss.z = 0; I0.hop = 0;
          sfx.slam(); sfx.whomp(); addShake(1.1); bossSquash = 1; cheer = 2;
          FX.ring(scene, new V3(0, 0, 0), { size: 11, color: '#ffffff', dur: 0.5, thick: 2 }); FX.puff(scene, new V3(0, 0.3, 0), { n: 8, size: 1.1, color: '#fff0e0' }); FX.splash(scene, new V3(0, 0, 0), { size: 2, color: '#ffd1dc' });
        }
      }
      // 불이 딱 딱 딱 켜진다(내려앉은 뒤)
      var lk = t < IT.land ? 0 : t < IT.land + 0.1 ? 0.35 : t < IT.land + 0.2 ? 0.65 : 1;
      if (lk !== I0.light) { I0.light = lk; setLight(lk); if (lk > 0) sfx.blip(5); }
      // 6) 얼굴 가까이: 눈 번쩍 · 으르렁 · 김
      if (t >= IT.face && t < IT.card) {
        cut(5);
        if (t >= IT.snap && !I0.snapped) { I0.snapped = true; I0.eye = 1; sfx.roar(); addShake(0.45); bossSquash = 0.6; }
        if (I0.snapped) { I0.roar = Math.max(0, 1 - (t - IT.snap) / 0.6); if (Math.random() < 0.5) FX.puff(scene, BP.chim.getAbsolutePosition().add(new V3(0, 0.35, 0)), { n: 1, size: 0.5 }); }
      }
      // 7) 이름 카드 쾅 → 물러나 싸움 시점
      if (t >= IT.card) {
        cut(6); I0.roar = 0; I0.eye = 1;
        if (!I0.carded) { I0.carded = true; q('[data-namecard]').classList.add('on'); sfx.slam(); addShake(0.5); }
      }
      if (t >= IT.done) endIntro(false);
    }
    // 장면마다 카메라 자리 · 보는 곳 (그 장면 안에서 살짝 밀고 들어간다)
    function introCam(dt) {
      var t = intro.t, me0 = st.players[0], P = new V3(), L = new V3(), pc = { x: 0, z: 0 };
      st.players.forEach(function (p) { pc.x += p.x / st.players.length; pc.z += p.z / st.players.length; });
      var ux = Math.sin(partyAng), uz = Math.cos(partyAng);   // 가운데 → 파티 쪽
      if (t < IT.rails) { var k0 = t / IT.rails; P.set(ux * (24 - k0 * 3), 10 - k0, uz * (24 - k0 * 3)); L.set(0, 1, 0); }
      else if (t < IT.lamp) {
        // 레일 바깥 풀밭에서 비스듬히: 부서진 레일 너머로 어두운 경기장이 보인다
        var k1 = (t - IT.rails) / (IT.lamp - IT.rails), bx = broken.position.x, bz = broken.position.z, oa = BROKE_A + 0.36, orr = RR + 5.4 - k1 * 0.9;
        P.set(Math.sin(oa) * orr, 3.3 - k1 * 0.4, Math.cos(oa) * orr); L.set(bx * 0.9, 0.5, bz * 0.9);
      } else if (t < IT.party) {
        // 경기장 안쪽 낮은 자리에서 등불을 올려다본다: 깜빡이는 전구 · 빛기둥 · 그 뒤로 이어지는 울타리
        var k2 = (t - IT.lamp) / (IT.party - IT.lamp), la = Math.atan2(lamps[1].n.position.x, lamps[1].n.position.z), lr = AR + 1.9, ca = la - 0.24 + k2 * 0.04, cr = AR - 1.2;
        P.set(Math.sin(ca) * cr, 1.4 + k2 * 0.3, Math.cos(ca) * cr); L.set(Math.sin(la) * (lr - 0.95), 2.9, Math.cos(la) * (lr - 0.95));
      } else if (t < IT.burst) { var k3 = (t - IT.party) / (IT.burst - IT.party); P.set(pc.x - ux * (4.4 - k3 * 0.8), 1.9, pc.z - uz * (4.4 - k3 * 0.8)); L.set(pc.x, 1.4, pc.z); }
      else if (t < IT.face) { P.set(ux * 17, 8.5, uz * 17); L.set(boss.x * 0.5, 1.5 + intro.hop * 0.5, boss.z * 0.5); }
      else if (t < IT.card) { var k5 = (t - IT.face) / (IT.card - IT.face), fx = Math.sin(boss.face), fz = Math.cos(boss.face); P.set(boss.x + fx * (6.6 - k5 * 0.9), 2.6, boss.z + fz * (6.6 - k5 * 0.9)); L.set(boss.x, 2.25, boss.z); }
      else {
        // 이름 카드: 얼굴 가까이 → 싸움 시점(placeCam 과 같은 자리)으로 부드럽게
        var k6 = clamp((t - IT.card) / (IT.done - IT.card - 0.15), 0, 1), e6 = k6 * k6 * (3 - 2 * k6), fx2 = Math.sin(boss.face), fz2 = Math.cos(boss.face);
        var gT = new V3(me0.x * 0.5, 0.8, me0.z * 0.5), hd = DIST * Math.cos(PITCH), gP = new V3(gT.x - Math.sin(YAW) * hd, DIST * Math.sin(PITCH), gT.z - Math.cos(YAW) * hd);
        P.copyFrom(V3.Lerp(new V3(boss.x + fx2 * 5.7, 2.6, boss.z + fz2 * 5.7), gP, e6)); L.copyFrom(V3.Lerp(new V3(boss.x, 2.25, boss.z), gT, e6));
      }
      var sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      cam.position.set(P.x + sx, P.y + sy, P.z - sx); cam.setTarget(new V3(L.x + sx * 0.3, L.y, L.z - sx * 0.3));
    }
    function endIntro(skipped) {
      if (!intro) return;
      intro = null;
      box.classList.remove('intro');
      bossN.setEnabled(true); cars.forEach(function (c) { c.n.setEnabled(true); });
      boss.x = 0; boss.z = 0; boss.face = R.CFG.startAng;
      trail.length = 0; for (var i = 0; i < 80; i++) trail.push({ x: -Math.sin(boss.face) * i * 0.15, z: -Math.cos(boss.face) * i * 0.15 });
      lastBossX = 0; lastBossZ = 0;
      setLight(1); lampFlicker(0, false);
      q('[data-namecard]').classList.remove('on');
      BP.blush.forEach(function (b) { b.scaling.setAll(boss.phase === 2 ? 1.35 : 1); });
      if (skipped) { shake = 0; sfx.blip(6); }
      chars.forEach(function (c) { c.sayT = 0; });
      // 카메라는 싸움 시점 그 자리에서 이어 간다(튀지 않게)
      camT.x = me.x * 0.5; camT.z = me.z * 0.5; dist = DIST; framing.off = 0; framing.zoom = 0;
      beginFight();
    }

    /* ───────── 시작 · 끝 ───────── */
    function over(html, wire) { var el = q('[data-over]'); el.innerHTML = html; el.hidden = false; if (wire) wire(el); }
    var keysT = 0;
    function start() {   // 시작 단추 · autostart: 오프닝이 있으면 오프닝부터
      if (st.phase !== 'ready' || intro) return;
      q('[data-over]').hidden = true;
      if (wantIntro && !introPlayed) { playIntro(); return; }
      beginFight();
    }
    function beginFight() {
      if (st.phase !== 'ready') return;
      introPlayed = true;
      q('[data-over]').hidden = true; R.start(st); last = performance.now(); sfx.go(); big('시작!', 900, 'good');
      keysT = 10; box.classList.add('keys-on');   // 조작 안내는 처음 10초만
      if (!o.net && (awayBeforeFight || document.hidden)) { awayBeforeFight = false; setPaused(true, true); }
    }
    function doSkip() {   // 발표자 '시연: 넘기기' — 오프닝이면 오프닝째로
      if (ended) return false;
      if (intro) endIntro(true);
      if (st.phase === 'ready') beginFight();
      if (!R.skip(st)) return false;
      st.events.forEach(react); st.events = [];   // 그린 사건은 비운다(다음 장면이 또 그리지 않게)
      return true;
    }
    function endRun(cleared) {
      if (ended) return; ended = true; wonRun = !!cleared;
      ctl.clear(); quizClose(true);
      Object.keys(teles).forEach(function (id) { dropTele(id, false); });
      box.classList.add('ended'); box.classList.remove('keys-on', 'me-down');
      cheer = 3; sfx.win();
      runAway = { t: -0.9, x: boss.x, z: boss.z, a: Math.atan2(boss.x || 0.01, boss.z || 0.01) };
      if (cleared) { big(esc(ga(world.bossName)) + ' 비틀거리며<br>도망쳤다!', 2600, 'win'); FX.sparkle(scene, new V3(boss.x, 3, boss.z), { n: 40, speed: 6, up: 6 }); for (var i = 0; i < 6; i++) (function (i) { later(function () { FX.sparkle(scene, new V3((Math.random() - 0.5) * 16, 6, (Math.random() - 0.5) * 16), { n: 20, speed: 5, color: PAL.balloons[i % 6], grav: 4 }); }, i * 220); })(i); }
      else big('시간 끝!<br>' + esc(ga(world.bossName)) + ' 도망쳤어요', 2600, 'mad');
      var res = R.result(st);
      later(function () { showResult(res); }, 2400);
    }
    var endCalled = false;
    function showResult(res) {
      if (o.resultCard !== false) {
        var before = world.hpLeft, after = Math.max(0, world.hpLeft - res.partyDamage), share = res.partyDamage ? Math.round(res.damage / res.partyDamage * 100) : 0;
        var top = Math.max(1, res.ranking[0].damage), wk0 = before / world.hpMax * 100, wk1 = after / world.hpMax * 100;
        over('<div class="rd-card rd-result">' +
          '<div class="rd-eyebrow' + (res.cleared ? '' : ' lose') + '">' + (res.cleared ? '토벌 성공' : '시간 끝') + ' · ' + mmss(res.seconds) + '</div>' +
          '<h2>' + (res.cleared ? esc(ga(world.bossName)) + ' 비틀거리며 도망쳤다!' : esc(ga(world.bossName)) + ' 도망쳤어요… 그래도 많이 깎았어요!') + '</h2>' +
          '<div class="rd-myd"><span>내 딜</span><b>' + fmt(res.damage) + '</b><small>파티의 ' + share + '% · 파티 ' + res.rank + '등</small></div>' +
          '<ol class="rd-rank">' + res.ranking.map(function (r) { return '<li class="' + (r.me ? 'me' : '') + '" style="--pc:' + r.color + '"><span class="n">' + esc(r.me ? '나' : r.name) + ' <small>Lv' + r.level + '</small></span><span class="bar"><i style="width:' + (r.damage / top * 100).toFixed(1) + '%"></i></span><b>' + fmt(r.damage) + '</b></li>'; }).join('') + '</ol>' +
          '<div class="rd-wsum"><div class="rd-wbar"><i class="was" style="width:' + wk0.toFixed(2) + '%"></i><i class="now" style="--from:' + wk0.toFixed(2) + '%;width:' + wk1.toFixed(2) + '%"></i></div>' +
          '<span>섬 전체 HP <b>' + fmt(before) + '</b> → <b class="after">' + fmt(after) + '</b> <small>(우리 파티 −' + fmt(res.partyDamage) + ')</small></span></div>' +
          '<div class="rd-row"><button type="button" class="rd-btn main" data-again' + (o.net && o.net.role !== 'host' ? ' disabled>파티장을 기다려요' : '>다시 도전') + '</button>' + (o.onQuit ? '<button type="button" class="rd-btn" data-q>' + esc(o.quitLabel || '나가기') + '</button>' : '') + '</div></div>', function (el) {
          el.querySelector('[data-again]').onclick = function () { if (o.net) o.net.again(); else again(); };
          var qq = el.querySelector('[data-q]'); if (qq) qq.onclick = function () { o.onQuit(); };
          try { el.querySelector('[data-again]').focus({ focusVisible: false }); } catch (e) { /* 옛 브라우저 */ }
        });
      }
      if (!endCalled) { endCalled = true; if (o.onEnd) try { o.onEnd(res); } catch (e) { setTimeout(function () { throw e; }); } }
    }

    /* ───────── 멈춤: 창을 떠나면(다른 창 클릭 · 탭 바꿈) 싸움이 잠깐 멈춘다 — 돌아와 클릭하면 이어서 ───────── */
    var autoPaused = false;
    function setPaused(v, auto) {
      paused = !!v; autoPaused = paused && !!auto;
      q('[data-pause]').hidden = !autoPaused; box.classList.toggle('paused', autoPaused);
      if (paused) ctl.clear();
      last = performance.now();
    }
    function canAutoPause() { return !o.net && st.phase === 'fight' && !ended && !intro && !paused; }
    // 오프닝 · 시작 카드 동안 창을 떠났으면 기억해 두었다가, 싸움이 시작될 때 멈춘 채로 시작한다(뒤에서 혼자 싸우지 않게). 돌아오면(focus) 잊는다
    var awayBeforeFight = false;
    on(window, 'blur', function () { if (canAutoPause()) setPaused(true, true); else if (st.phase === 'ready') awayBeforeFight = true; });
    on(window, 'focus', function () { if (st.phase === 'ready') awayBeforeFight = false; });
    on(document, 'visibilitychange', function () { if (!document.hidden) return; if (canAutoPause()) setPaused(true, true); else if (st.phase === 'ready') awayBeforeFight = true; });
    // 오프닝 건너뛰기 · 멈춤 풀기: 화면 클릭 · Space · Esc · Enter (건너뛰기 단추도)
    on(box, 'pointerdown', function (e) {
      if (intro) { e.preventDefault(); e.stopPropagation(); endIntro(true); }
      else if (autoPaused) { e.preventDefault(); e.stopPropagation(); setPaused(false); }
    }, true);
    on(window, 'keydown', function (e) {
      if (!(e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter')) return;
      if (intro) { e.preventDefault(); e.stopImmediatePropagation(); endIntro(true); }
      else if (autoPaused) { e.preventDefault(); e.stopImmediatePropagation(); setPaused(false); }
    }, true);

    /* ───────── 오른쪽 아래 작은 지도(minimap.js) · 스킬 칸 끝 책 단추 → 스킬북(skillbook.js). 둘 다 있을 때만 ─────────
       경기장 = 롤러코스터 나무 터널 너머(자료/도로랜드-섬-지도-2026-10-19.md 32행) — 이름은 위 보스 막대에 있으니 지도엔 점만. 지도 위 = 카메라가 보는 쪽(YAW). */
    var mini = null, unbindBook = null;
    if (DL.Minimap) {
      mini = DL.Minimap.mount(q('.rd-hud'), {
        title: '토벌장', span: AR * 2 + 5,
        shape: function () { return { circle: { x: 0, z: 0, r: st.arenaR, lava: R.lavaOn(st) ? R.CFG.lavaPools : null } }; },   // 2단계 변신 뒤 13.5 · 용암 굴이면 웅덩이까지
        up: function () { return YAW; },
        view: function () { var v = camView(); v.quad = DL.Minimap.groundQuad(cam, 0, 40); return v; },   // 카메라 틀 = 화면 네 귀퉁이가 닿는 땅 · 왼쪽 클릭 = 카메라를 거기로(경기장 안으로 가둠)
        points: function () {
          var out = boss.hp > 0 ? [{ kind: 'boss', x: boss.x, z: boss.z, r: R.CFG.bossR, yaw: boss.face }] : [];
          st.minions.forEach(function (m) { out.push({ kind: 'enemy', x: m.x, z: m.z }); });
          st.players.forEach(function (p) { out.push(p.me ? { kind: 'me', x: p.x, z: p.z, yaw: p.face } : { kind: 'ally', x: p.x, z: p.z, color: p.color }); });
          return out;
        },
        onLook: function (x, z) { camLook(x, z); },
        onMove: function (x, z) {   // 우클릭 = 거기로 걷기(땅 우클릭과 같은 명령 — 공격 대상 · 겨누기는 끊는다)
          if (st.phase !== 'fight' || paused || ended || me.down || intro) return;
          ctl.clear(); if (R.order(st, 0, { type: 'move', x: x, z: z }) === 'ok') cursorKick = 1;
        }
      });
      offs.push(function () { mini.destroy(); });
    }
    if (DL.SkillBook) {
      // 시연(demo-flow)이 이미 스킬북을 묶었으면 그것(경험치까지 있는 모델)을 쓰고, 토벌 시험판(raid.html) 혼자면 이 판의 레벨로 묶는다
      // 혼자일 때 단축키 칸은 보기만(바꾸기 equip 을 주지 않는다) — 싸우는 동안은 키가 그대로
      if (!DL.SkillBook.bound()) unbindBook = DL.SkillBook.bind({ skills: function () { return me.skills; }, personLevel: function () { return me.level; }, loadout: function () { return LOAD; } });
      q('.rd-skills').insertAdjacentHTML('beforeend', DL.SkillBook.buttonHTML());
      q('.rd-skills [data-book]').onclick = function (e) { e.stopPropagation(); DL.SkillBook.toggle(); };
      offs.push(function () { if (unbindBook) unbindBook(); });
    }

    /* ───────── CC0 모델로 갈아입기 (js/models.js · 출처 assets/cc0/CREDITS.md) ─────────
       파티 = KayKit 캐릭터(사람마다 정한 몸 + 그 사람 색으로 옷 물들이기 + 상태별 동작), 경기장 = Kenney 코스터 키트(나무 레일 · 기둥 · 열차 · 울타리 · 나무 · 꽃 · 가게).
       롤롤이 · 고장 정령은 우리 것 그대로(재질만 반질하게 — 모델 옆에서 찰흙처럼 안 보이게). 남는 찰흙 소품(등불 · 풍선 · 먼 관람차 · 테두리)은 각지게(로우폴리) 맞춘다.
       못 읽으면(로더 없음 · 오류) 찰흙 그대로 — 오류 없이. 규칙 · 크기 · 맞는 반지름 · 카메라 · HUD 는 그대로. */
    // 파티 몸 = DL.Models.CAST (나 = 마법사 · 1 = 도적 · 2 = 기사 투구 벗음 · 3 = 마법사 모자 벗음) — 섬(world.js)도 같은 표라 같은 아이가 같은 모습
    var MODEL_S = 0.72;   // 모델 키 ≈ 2.4 × 0.72 × 몸 1.22 ≈ 2.1 = 찰흙 꼬마 머리 끝과 같은 키(이름표 · 맞는 반지름 그대로)
    // 스킬 → 동작 [이름, 보여 줄 초, 빠르기]. 물살 돌진은 달리기(몸을 숙여)로
    var ANIM = (DL.Models && DL.Models.ACT) || {};   // 스킬 → 동작 표(섬과 같은 표, js/models.js)
    var fans = [], wonRun = false, modelState = { chars: 0, kit: false, fans: 0 };
    var kmats = {};
    function kmat(hex, gloss) {   // 키트와 같은 결의 재질(그늘이 너무 어둡지 않은 파스텔 · 프레넬 테두리 없음)
      var k = hex + (gloss ? '|g' : ''); if (kmats[k]) return kmats[k];
      var m = new B.StandardMaterial('k' + k, scene); m.diffuseColor = C3.FromHexString(hex); m.emissiveColor = C3.FromHexString(hex).scale(0.16);
      m.specularColor = gloss ? new C3(0.3, 0.3, 0.3) : new C3(0.08, 0.08, 0.08); m.specularPower = gloss ? 48 : 16;
      return (kmats[k] = m);
    }
    function facet(m, hex, gloss) { if (!m || m.isDisposed()) return; try { m.convertToFlatShadedMesh(); } catch (e) { /* 인스턴스가 있는 원본 등 */ } if (hex) m.material = kmat(hex, gloss); }
    function playAnim(c, name, loop, speed, restart) { DL.Models.play(c, name, loop, speed, restart); }   // 섬 아바타와 같은 동작 틀기(js/models.js)
    // 매 장면: 지금 상태에 맞는 동작 하나(쓰러짐 > 일어나기 > 구르기 > 이김 > 스킬 > 달리기 > 아야 > 쉬기)
    function modelAnim(c, p, sp, dt) {
      c.actT = Math.max(0, (c.actT || 0) - dt); c.animLeft = (c.animLeft || 0) - dt; c.reviveT = Math.max(0, (c.reviveT || 0) - dt);
      if (c.wasDown && !p.down) c.reviveT = 0.85; c.wasDown = p.down;
      var want = 'Idle', loop = true, speed = 1, act = c.actT > 0 ? c.act : null;
      if (p.down) { want = (c.anim === 'Death_A' && c.animLeft <= 0) || c.anim === 'Death_A_Pose' ? 'Death_A_Pose' : 'Death_A'; loop = want === 'Death_A_Pose'; }
      else if (c.reviveT > 0) { want = 'Lie_StandUp'; loop = false; speed = 1.6; }
      else if (p.dodge) { want = 'Dodge_Forward'; loop = false; var dg = c.M.anims.Dodge_Forward; speed = dg ? (dg.to - dg.from) / 60 / Math.max(0.15, p.dodge.dur) : 1; }   // 구르기 시간(규칙)에 딱 맞게
      else if (ended && wonRun) want = 'Cheer';   // 이기면 하던 스킬 동작보다 환호가 먼저(느린 컴퓨터에서 주문 동작이 끝날 때까지 혼자 서 있지 않게)
      else if (act && !(act === ANIM.basic && sp > 0.5) && act !== ANIM.hurt) { want = act[0]; loop = false; speed = act[2]; }
      else if (p.dash) { want = 'Running_A'; speed = 1.8; }
      else if (sp > 0.5) { want = 'Running_A'; speed = clamp(sp / 5.2, 0.75, 1.5); }
      else if (act === ANIM.hurt) { want = act[0]; loop = false; speed = act[2]; }
      if (want !== c.anim || c.restart) playAnim(c, want, loop, speed, c.restart && want === (c.act && c.act[0]));
      else if (c.animG) c.animG.speedRatio = speed;
      c.restart = false;
    }
    function wearModel(c, i) {
      var CAST = DL.Models.CAST, cast = CAST[i % CAST.length];
      return DL.Models.character(scene, cast.model, { color: c.p.color, hide: cast.hide }).then(function (M) {
        if (!alive) { M.dispose(); return; }
        var hold = new B.TransformNode('chm', scene); hold.parent = c.body; hold.scaling.setAll(MODEL_S);
        M.root.parent = hold;
        M.meshes.forEach(function (m) { m.receiveShadows = true; caster(m); });
        // 찰흙 몸 조각은 버리고, 물총은 오른손에 · 물통은 등에
        c.body.getChildMeshes(true).forEach(function (m) { if (m.name === 'tank') return; m.dispose(); });
        var hand = M.node('handslot.r'), chest = M.node('chest'), tank = c.body.getChildMeshes(true).filter(function (m) { return m.name === 'tank'; })[0];
        if (hand) { c.gun.parent = hand; c.gun.position.set(0, 0.08, 0.12); c.gun.rotation.set(0, Math.PI / 2, 0); c.gun.scaling.setAll(1.3); }   // 손 자리 축: y 로 90° 돌려야 총구가 앞
        if (tank && chest) { tank.parent = chest; tank.position.set(0, 0.25, -0.42); tank.rotation.set(0, 0, 0); tank.scaling.setAll(1.15); }
        c.gun.getChildMeshes().concat(tank ? [tank] : []).forEach(function (m) { facet(m); });
        c.M = M; c.anim = ''; c.inv = null;
        playAnim(c, 'Idle', true, 1);
        modelState.chars++;
      });
    }
    function thin(K, name, list, opt) {   // 같은 모델 여럿 = thin instance 하나(그리기 한 번)
      var m = K.make(name, 'k-' + name); if (!m) return null;
      var buf = new Float32Array(list.length * 16), q = new B.Quaternion(), mx = new B.Matrix();
      list.forEach(function (t, i) {
        B.Quaternion.RotationYawPitchRollToRef(t.yaw || 0, t.pitch || 0, t.roll || 0, q);
        B.Matrix.ComposeToRef(new V3(t.sx || t.s || 1, t.sy || t.s || 1, t.sz || t.s || 1), q, new V3(t.x, t.y, t.z), mx); mx.copyToArray(buf, i * 16);
      });
      m.thinInstanceSetBuffer('matrix', buf, 16, true); m.thinInstanceRefreshBoundingInfo(false);
      m.receiveShadows = true; if (opt && opt.cast) caster(m);
      m.freezeWorldMatrix();
      return m;
    }
    function buildKit(K) {
      // 둘레 나무 레일: 짧은 레일 조각 128개를 출렁이는 길(railAt) 위에 이어 놓는다 + 4칸마다 기둥
      var N = 128, segs = [], sups = [];
      for (var k = 0; k < N; k++) {
        var p0 = railAt(k / N * Math.PI * 2), p1 = railAt((k + 1) / N * Math.PI * 2), dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z, hd = Math.hypot(dx, dz);
        segs.push({ x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 - 0.05, z: (p0.z + p1.z) / 2, yaw: Math.atan2(dx, dz), pitch: -Math.atan2(dy, hd), sx: 1.3, sy: 1.3, sz: Math.hypot(hd, dy) * 1.04 });
        if (k % 4 === 0) sups.push({ x: p0.x, y: -0.62, z: p0.z, sx: 1.25, sz: 1.25, sy: p0.y + 0.55 });
      }
      thin(K, 'coaster-wood-track', segs, { cast: true }); thin(K, 'support-small-bottom', sups, { cast: true });
      // 레일이 크게 한 바퀴 도는 곳(장식) — 레일 바깥 풀밭에 세운다
      var lv = railAt(LOOP_A), lr = RR + 2.6, lo = K.make('coaster-wood-looping', 'k-loop');
      if (lo) { lo.position.set(Math.sin(LOOP_A) * lr, -0.62, Math.cos(LOOP_A) * lr); lo.rotation.y = LOOP_A + Math.PI / 2; lo.scaling.setAll(1.45); lo.receiveShadows = true; caster(lo); lo.freezeWorldMatrix(); }
      // 울타리: 역 난간 조각을 경기장 테두리에
      var fr = AR + 0.55, fn = 64, fence = [];
      for (var f = 0; f < fn; f++) { var fa = (f + 0.5) / fn * Math.PI * 2; fence.push({ x: Math.sin(fa) * fr, y: 0, z: Math.cos(fa) * fr, yaw: fa + Math.PI / 2, sx: fr * 2 * Math.PI / fn / 1.5 * 1.02, sy: 1.5, sz: 1.2 }); }
      thin(K, 'station-fence', fence, { cast: true });
      // 열차: 앞차 + 객차 둘 (키트 열차는 앞이 -Z → 뒤로 돌려 단다)
      train.forEach(function (n, i) {
        var car = K.make(i === 0 ? 'coaster-train-front' : 'coaster-train', 'k-car' + i); if (!car) return;
        car.parent = n; car.rotation.y = Math.PI; car.scaling.setAll(1.3); car.position.y = 0.2; car.receiveShadows = true; caster(car);
      });
      trainGap = 0.105;
      // 바깥: 나무 · 꽃 · 풀 (찰흙 나무와 같은 자리)
      var trees = [], bigs = [], fl = [], gr = [];
      for (var t = 0; t < 70; t++) { var tp = treeAt(t); (t % 3 ? trees : bigs).push({ x: tp.x, y: -0.62, z: tp.z, yaw: hash(t, 27) * 6.28, s: tp.s * (t % 3 ? 3.0 : 2.4) }); }
      for (var j = 0; j < 90; j++) { var fp = flowerAt(j); fl.push({ x: fp.x, y: -0.6, z: fp.z, yaw: hash(j, 35) * 6.28, s: 1.9 }); }
      for (var g = 0; g < 110; g++) { var ga3 = hash(g, 71) * Math.PI * 2, gr3 = RR + 1.8 + hash(g, 73) * 22; gr.push({ x: Math.sin(ga3) * gr3, y: -0.6, z: Math.cos(ga3) * gr3, yaw: hash(g, 75) * 6.28, s: 1.8 + hash(g, 77) }); }
      thin(K, 'tree', trees, { cast: true }); thin(K, 'tree-large', bigs, { cast: true }); thin(K, 'flowers', fl); thin(K, 'grass', gr);
      // 산책길 가게 · 의자 · 쓰레기통: 경기장을 보고 선다(앞 = -Z). 파티 쪽 · 부서진 레일 · 고리 장식은 비운다
      [['stall-food', 0.04], ['stall-drinks', 0.6], ['stall-information', 1.62], ['stall-food', 1.0]].forEach(function (sd, i) {
        var a = sd[1] * Math.PI, r = 25.5, s = K.make(sd[0], 'k-stall' + i); if (!s) return;
        s.position.set(Math.sin(a) * r, -0.62, Math.cos(a) * r); s.rotation.y = a; s.scaling.setAll(2.2); s.receiveShadows = true; caster(s); s.freezeWorldMatrix();
      });
      var benches = [], bins = [];
      [0.16, 0.5, 0.72, 1.12, 1.5, 1.75].forEach(function (b, i) { var a = b * Math.PI, r = 24.6; benches.push({ x: Math.sin(a) * r, y: -0.62, z: Math.cos(a) * r, yaw: a + Math.PI, s: 2.1 }); var a2 = a + 0.06; bins.push({ x: Math.sin(a2) * r, y: -0.62, z: Math.cos(a2) * r, s: 2 }); });
      thin(K, 'bench', benches, { cast: true }); thin(K, 'trash', bins, { cast: true });
      // 부서진 레일(오프닝 두 번째 장면): 휘어 떨어진 레일 토막 셋 + 흩어진 침목
      [[-1.5, 0.35, 0.3, 0.3, -0.35, 0.2], [1.3, 0.2, -0.5, -0.5, 0.25, -0.3], [0.1, 0.08, 0.9, 1.3, 0.1, 0.1]].forEach(function (d, k2) {
        var piece = K.make('coaster-wood-straight', 'k-broke' + k2); if (!piece) return;
        piece.parent = broken; piece.position.set(d[0], d[1], d[2]); piece.rotation.set(d[4], d[3] + Math.PI / 2, d[5]); piece.scaling.setAll(0.75);
        piece.position.x -= Math.sin(d[3] + Math.PI / 2) * 1.5; piece.position.z -= Math.cos(d[3] + Math.PI / 2) * 1.5;   // 조각 길이 4 × 0.75 의 가운데를 그 자리에
        piece.receiveShadows = true; caster(piece);
      });
      for (var tt = 0; tt < 7; tt++) { var tie = K.make('coaster-wood-segment', 'k-tie' + tt); if (!tie) continue; tie.parent = broken; tie.position.set((hash(tt, 51) - 0.5) * 4.4, 0.06 + hash(tt, 53) * 0.12, (hash(tt, 55) - 0.5) * 2.4); tie.rotation.set((hash(tt, 57) - 0.5) * 0.6, hash(tt, 59) * 3, (hash(tt, 61) - 0.5) * 0.5); tie.scaling.setAll(1.4); }
      modelState.kit = true;
    }
    // 관객: 동글동글 찰흙 대신 KayKit 아이들 여섯이 가게 앞에서 응원(cheer 가 크면 환호 동작)
    var FAN_SPOTS = [[0.08, 23.0], [0.1, 22.6], [0.58, 22.8], [0.64, 23.1], [1.58, 22.9], [1.66, 22.7]];
    function addFan(i) {
      var models = ['Rogue', 'Mage', 'Knight'], hide = [[], ['Mage_Hat'], ['Knight_Helmet']][i % 3];
      return DL.Models.character(scene, models[i % 3], { color: PAL.crowd[i % PAL.crowd.length], hide: hide }).then(function (M) {
        if (!alive) { M.dispose(); return; }
        var a = FAN_SPOTS[i][0] * Math.PI, r = FAN_SPOTS[i][1], n = new B.TransformNode('fan', scene);
        n.position.set(Math.sin(a) * r, -0.62, Math.cos(a) * r); n.rotation.y = a + Math.PI + (hash(i, 81) - 0.5) * 0.5; n.scaling.setAll(MODEL_S * 1.22 * (0.85 + hash(i, 83) * 0.2));
        M.root.parent = n; M.meshes.forEach(function (m) { m.receiveShadows = true; });
        var f = { n: n, M: M, anim: '', ph: hash(i, 85) * 2 }; fans.push(f); modelState.fans++;
      });
    }
    function modelUp() {
      if (!DL.Models || !B.SceneLoader || !(B.SceneLoader.IsPluginForExtensionAvailable ? B.SceneLoader.IsPluginForExtensionAvailable('.glb') : true)) return;
      DL.Models.kit(scene, 'kenney-coaster/coaster-kit.glb', { pastel: 0.3 }).then(function (K) {
        if (!alive) return;
        // 찰흙 소품을 치우고(원본 · 인스턴스 · 묶음 노드) 모델로
        clay.forEach(function (x) { if (!x.isDisposed()) x.dispose(); }); clay.length = 0; crowd.length = 0;
        buildKit(K);
        // 남는 우리 소품(등불 · 풍선 · 먼 관람차 · 경기장 테두리)은 섬 3차에서 둥근 장난감 꼴로 다시 빚었다 — 각지게 바꾸지 않고 테두리 턱만 키트 결 재질로
        var rimM = scene.getMeshByName('rim'); if (rimM) rimM.material = kmat('#fff6ea', true);
        // 롤롤이 · 정령: 찰흙 같은 부드러운 테두리 빛(프레넬)을 끄고 칠한 장난감처럼 반질하게
        Object.keys(mats).forEach(function (k) { var m = mats[k]; if (m.emissiveFresnelParameters) m.emissiveFresnelParameters.isEnabled = false; if (!m.disableLighting) { m.specularColor = new C3(0.26, 0.26, 0.26); m.specularPower = 42; } });
        bossMats.forEach(function (bm) { if (bm.m.emissiveFresnelParameters) bm.m.emissiveFresnelParameters.isEnabled = false; if (!bm.m.disableLighting) { bm.m.specularColor = new C3(0.3, 0.3, 0.3); bm.m.specularPower = 48; } });
        for (var i = 0; i < FAN_SPOTS.length; i++) addFan(i).catch(function () { /* 관객 하나쯤 없어도 판은 돈다 */ });
      }).catch(function () { /* 키트를 못 읽음 = 찰흙 경기장 그대로 */ });
      chars.forEach(function (c, i) { wearModel(c, i).catch(function () { /* 이 사람은 찰흙 그대로 */ }); });
    }
    modelUp();

    // 처음 쓸 때 멈칫하지 않게: 시작 화면 뒤에서 이펙트를 한 번씩 그려 둔다
    FX.warm(scene, new V3(camT.x, -0.5, camT.z));
    engine.runRenderLoop(frame);
    var ro = window.ResizeObserver ? new ResizeObserver(function () { engine.resize(); }) : null;
    if (ro) ro.observe(box); else on(window, 'resize', function () { engine.resize(); });

    if (o.autostart) start();
    else {
      var skillList = SK.SLOTS.map(function (c) { var s = SK.get(LOAD[c]), lv = me.skills[s.id]; return '<li class="' + (lv ? '' : 'off') + '"><kbd>' + SK.keyName(c) + '</kbd> <b>' + esc(s.name) + '</b> ' + (lv ? '<span class="lv" style="--tc:' + SK.TIERS[SK.tier(lv)].color + '">Lv' + lv + '</span>' : '<span class="lv off">잠김</span>') + '</li>'; }).join('');
      over('<div class="rd-card">' +
        '<div class="rd-eyebrow">월드 보스 토벌 · 파티 ' + st.players.length + '명</div>' +
        '<h2>폭주 코스터 「' + esc(world.bossName) + '」를 막아요!</h2>' +
        '<ul class="rd-rules"><li><b>우클릭</b> 그 자리로 걸어가요 · 롤롤이를 <b>우클릭</b>하면 물총을 계속 쏴요</li><li><kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>R</kbd> 누르면 겨누기 → <b>왼쪽 클릭</b>으로 물 스킬 (우클릭 · Esc 취소)</li>' +
        '<li>바닥이 <b class="red">빨갛게 차오르면</b> 피해요 · <kbd>D</kbd> 구르기(잠깐 무적)</li><li>화나면 등에 <b class="gold">빛나는 톱니</b>가 생겨요 — 맞히면 기절!</li></ul>' +
        '<ul class="rd-sk">' + skillList + '</ul>' +
        '<div class="rd-chips">' + st.players.map(function (p) { return '<span style="--pc:' + p.color + '">' + esc(p.me ? '나' : p.name) + ' <small>Lv' + p.level + '</small></span>'; }).join('') + '</div>' +
        '<div class="rd-row"><button type="button" class="rd-btn main" data-go>토벌 시작!</button></div></div>', function (el) {
        var go = el.querySelector('[data-go]'); go.onclick = start; try { go.focus({ focusVisible: false }); } catch (e) { /* */ }
      });
    }
    q('[data-introskip]').onclick = function (e) { e.stopPropagation(); endIntro(true); };

    return {
      state: function () { return st; },
      start: start,
      skip: function () { return doSkip(); },
      skipIntro: function () { if (!intro) return false; endIntro(true); return true; },   // 발표자 N · 시험용: 오프닝만 건너뜀
      inIntro: function () { return !!intro; },
      view: camView, look: camLook,          // 카메라 · 미니맵: 지금 보는 땅 { x, z, mode } · 그 자리로 옮기기
      result: function () { return R.result(st); },
      ground: function (x, z) { var s = project(new V3(x, 0, z)), r = canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; },
      stats: function () { return { hit: hitStats(), models: modelState, anim: chars.map(function (c) { return c.anim || ''; }), fps: Math.round(fpsAvg), meshes: scene.meshes.length, active: scene.getActiveMeshes().length, effects: FX.active(scene), particles: FX.particles(scene), pops: pops.length, teles: Object.keys(teles).length, intro: intro ? +intro.t.toFixed(2) : null, paused: paused, quality: aq ? aq.stats() : null }; },
      fx: function (id, tier) {   // 시험 · 사진용: 규칙 없이 그림만 (물살 돌진은 게임처럼 보스 몸 앞에서 멈춤)
        var b = new V3(boss.x, 0, boss.z), m = new V3(me.x, 0, me.z), d = b.subtract(m); d.y = 0; var L = d.length();
        var to = KD(id) === 'dash' ? m.add(d.scale(Math.max(0, L - R.CFG.bossR - 0.7) / (L || 1))) : b;
        return FX.cast(scene, { id: id, tier: tier, from: m, to: to, onShake: addShake });
      },
      pause: function (v) { setPaused(v, false); return paused; },
      zoom: function (d, onBoss) { zoomTo = d || 0; focusBoss = !!onBoss; return zoomTo; },   // 시험 · 사진용: 카메라 거리를 고정(0 = 원래대로)
      force: function (what, k) { return !!(R.force && R.force(st, what, k)); },   // 시험 · 사진 · 발표: 다음 걸음에 퀴즈 k(0 O · X · 1 보기 넷) · 2단계 변신 (진짜 파티는 파티장만)
      quizView: function () {   // 시험용: 지금 문제 카드 · 바닥 글씨(화면 자리) · 경기장 · 용암 굴(cave)
        var c = q('[data-quiz]'), r = canvas.getBoundingClientRect();
        return { on: c.classList.contains('on'), res: c.classList.contains('res'), text: q('[data-qtext]').textContent, hint: q('[data-qhint]').textContent, sec: q('[data-qsec]').textContent,
          q: quizG ? quizG.q : null, n: quizG ? quizG.n : 0, card: (function () { var b = c.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, pe: getComputedStyle(c).pointerEvents }; })(),
          labels: quizG ? quizG.labels.map(function (L) { var s2 = project(new V3(L.x, 0, L.z)); return { text: L.text, x: r.left + s2.x, y: r.top + s2.y, on: L.mesh.isEnabled() && L.mesh.visibility > 0.05 }; }) : [],
          arenaR: st.arenaR, dusk: +duskK.toFixed(2), hemi: +hemi.intensity.toFixed(3), fog: scene.fogColor.toHexString(), chunks: falls.length, transformed: !!(PH2 && PH2.swapped), bossScale: +bossN.scaling.x.toFixed(2), cave: caveView() };
      },
      press: function (code) { return press(code); },
      controls: function () { return ctl; },   // 시험용: 겨누기 자리(aimPoint) · 기억해 둔 스킬
      timers: function () { return timers.size; },   // 시험용: 이 판이 걸어 둔 타이머 수
      scene: function () { return scene; },
      loadout: function () { return Object.assign({}, LOAD); },   // 시험용: 이 판의 단축키 칸
      minimap: function () { return mini; },   // 시험용: 오른쪽 아래 작은 지도(minimap.js api — toClient · toWorld · drawn)
      destroy: function () {
        if (!alive) return;
        alive = false;
        offs.forEach(function (f) { f(); });
        if (ro) ro.disconnect();
        timers.forEach(function (id) { clearTimeout(id); }); timers.clear();
        engine.stopRenderLoop(); scene.dispose();
        // 다시 도전 · 다시 들어오기를 여러 번 해도 WebGL 판이 쌓이지 않게 바로 놓아준다
        try { var gl = engine._gl, lose = gl && gl.getExtension('WEBGL_lose_context'); engine.dispose(); if (lose) lose.loseContext(); } catch (e) { /* */ }
        sfx.close();
        box.innerHTML = ''; box.classList.remove('rd', 'intro', 'ended', 'keys-on', 'me-down', 'paused'); delete box.dataset.bphase;
      }
    };
  }

  DL.Raid = { mount: mount, PAL: PAL, DEMO: DEMO };
})();
