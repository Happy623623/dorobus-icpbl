/* raid-flow.js — 앱(index.html) 섬의 토벌 흐름 (12/4 demo-flow.js 를 앱으로 옮김, 기획/27 대본 · 기획/28 A단계).
   섬 = 진짜 섬 DL.World(main.js 가 롤 조작 · 쿼터뷰로 연다) 위에 섬 층 DL.IslandRaid(island-raid.js), 미니게임 = DL.Coaster3D,
   스킬 = DL.Skills · DL.SkillFX, 토벌 = DL.Raid (기획/27 3절 계약). 조작은 섬 · 마이룸 · 토벌 모두 moba-controls.js 하나.
   상태는 앱 상태 하나(DL.state): 사람 레벨 · 경험치 · 스킬 · 단축키 · 과제 · 이달 내 딜 = state.player, 섬 전체 HP = state.worldBoss.
   결과는 앱에 이미 있는 그릇으로: 셀(player.cells) · 우편함(player.mail) · 랭킹 R(이달 딜 순위) · 칭호북 T(토벌 칭호) · 전광판(섬 3D · 대시보드).
   월드 보스 전체 HP · 순위 · 다른 아이들은 서버 없이 꾸민 숫자와 봇. 파티는 기본 봇 — DL.RaidNet(진짜 사람, D단계)이 있으면 그 판을 파티 찾기에 붙인다.

   단계(시연 대본 1~8): 1 마이룸(시작 → 대시보드 → 마이룸 → 포털) 2 섬 3 미니게임 → 스킬 성장 4 섬에서 써 보기 5 파티 6 토벌 7 결과 8 한 달 뒤.
   영균 12/6: 물 스킬 넷은 처음부터(기본 스킬) · 롤러코스터는 '다 했다 치고 넘어가기'도 · 다른 기구 점검대 = 미니게임 대신 '끝까지 했다 치고' 카드로 그 계열 넷을 연다
   · 다음에 갈 곳을 섬(떠 있는 핀) · 작은 지도(큰 핀) · HUD(다음: … · 거리, 화면 밖이면 가장자리 화살표) 세 곳에 크게.
   발표자 모드(index.html?present=1): 위 가운데 단계 막대 + N = 다음 · 건너뛰기. 보통 때는 단계 막대 없이 같은 흐름이 아이의 행동으로 돈다.

   DL.RaidFlow = { enter(), leave(), active() → bool, blocksKeys() → bool, ranking(), myRank(), boardData(), openBoard(), month(), reset(), presenting }
   DL.appDebug = 크롬 시험 · 발표자 도구용 (hub · model() · step() · phase() · done() · next · go · raid() · rank() · minimap() · loadout() · resetCooldowns()) */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function q(name) { try { return new URLSearchParams(location.search).get(name); } catch (e) { return null; } }
  function UI() { return DL.UI; }
  function MAIN() { return DL.Main; }
  function ST() { return DL.state; }
  function P() { return DL.state.player; }

  var PRESENT = q('present') === '1';
  var SK = DL.Skills, FX = DL.SkillFX;
  var IDS = SK.ALL.map(function (s) { return s.id; });   // 모든 스킬(물 넷 + 기구 계열) — 앱 상태 player.skills 의 칸
  function BASIC_CD() { return SK.BASIC.cd; }   // 물총 쿨타임 = 토벌과 같은 값(skills.js BASIC) — 운영자 화면이 바꾸면 바로(복사해 두지 않는다)
  var SLOTS = SK.SLOTS;
  function keyName(code) { return String(code || '').replace(/^Key/, ''); }
  function keyOfId(id) { return SK.keyOf(M.loadout, id); }
  function info(id) { var l = SK.get(id) || {}; return Object.assign({}, l, { key: keyName(keyOfId(id)) }); }
  function kb(id) { return '<kbd>' + esc(keyName(keyOfId(id)) || '?') + '</kbd>'; }
  function tierOf(lv) { return clamp(+SK.tier(lv) || 1, 1, 3); }
  function needOf(lv) { var n = +SK.xpFor(lv); return isFinite(n) ? n : 0; }
  function xpFrac(st) { var n = needOf(st.level); return n > 0 ? clamp((st.xp || 0) / n, 0, 1) : 1; }
  function addXp(st, amt) { var r = SK.addXp(st, amt) || {}; return { level: st.level, leveledUp: !!r.leveledUp }; }
  function dmgOf(id, pl) { return +SK.damage(id, pl) || 0; }
  function hpOf(pl) { return +SK.hp(pl) || 0; }
  function XP_MINIGAME() { return SK.XP_MINIGAME; }   // 스킬 경험치(미니게임 · 쓰기)도 그때그때 DL.Skills 에서 — 운영자 화면 '스킬 숫자'(ops.js)
  function XP_USE() { return SK.XP_USE; }

  /* ═════════ 모델 = 앱 상태(DL.state) — 따로 저장하지 않는다 ═════════
     M.* 는 DL.state 를 바로 읽고 쓴다(처음부터 · 이어 하기 · 서버 상태가 모두 같은 곳을 본다). */
  var M = {};
  [['level', function () { return P(); }, 'level'], ['exp', function () { return P(); }, 'exp'], ['skills', function () { return P(); }, 'skills'],
    ['loadout', function () { return P(); }, 'loadout'], ['tasks', function () { return P(); }, 'raidTasks'], ['island', function () { return ST(); }, 'worldBoss'],
    ['myMonth', function () { return P().raid; }, 'myMonth'], ['raid', function () { return P().raid; }, 'last'], ['applied', function () { return P().raid; }, 'applied'],
    ['scale', function () { return ST().worldBoss; }, 'scale'],
    ['cells', function () { return P(); }, 'cells'], ['mail', function () { return P(); }, 'mail'], ['titles', function () { return P(); }, 'titles']
  ].forEach(function (d) { Object.defineProperty(M, d[0], { enumerable: true, get: function () { return d[1]()[d[2]]; }, set: function (v) { d[1]()[d[2]] = v; } }); });
  function changed() { DL.emit('state', { path: 'player', value: P() }); }   // 대시보드 · 패널이 다시 그린다

  /* ═════════ 꾸민 숫자 (서버 없음) ═════════ */
  function ME() { return { name: P().name, color: P().color }; }
  var BOTS = [
    { name: '하린', color: '#ff8fb1', level: 18 }, { name: '시우', color: '#7fd6a7', level: 11 }, { name: '유나', color: '#ffd166', level: 13 },
    { name: '건우', color: '#8ec5ff', level: 9 }, { name: '채원', color: '#c9a7ff', level: 15 }
  ];
  var CHAT = ['롤롤이 잡으러 갈 사람?', '파티 구해요~ 딜러 한 명!', '오늘 롤롤이 HP 많이 깎였네', '롤러코스터 과제 깼어?', '소용돌이 10레벨 됐다!!', '이번 달 10위 안에 들자', '광장 전광판 봤어? 나 5위!'];
  var PARTY = [{ name: '민서', color: '#F7A8B8', level: 9 }, { name: '하준', color: '#8EC5FF', level: 12 }, { name: '도윤', color: '#B9A6F2', level: 6 }];
  var OTHERS = [   // 진짜 레이드 한 판(Q · W 만 연 아이, 내 딜 약 11~15만)이면 14위 → 9위 안팎
    ['하린', 812400], ['채원', 790150], ['시우', 655900], ['유나', 601220], ['건우', 588030], ['서윤', 512700], ['지호', 468300], ['예린', 431900],
    ['주원', 318200], ['하준', 304800], ['민서', 289600], ['아린', 266100], ['태오', 231400], ['도윤', 198700], ['소율', 176300], ['이준', 150200], ['다은', 133800], ['로운', 120500]];
  var FAKE_RAID = { damage: 184320, partyDamage: 712500, seconds: 124, cleared: true, skillUse: { dash: 14, bubble: 9 } };

  function ranking() {
    var sc = M.scale || 1;
    var list = OTHERS.map(function (x) { return { name: x[0], dmg: x[1] * sc }; }).concat([{ name: ME().name, dmg: M.myMonth * sc, me: true }]);
    list.sort(function (a, b) { return b.dmg - a.dmg; });
    list.forEach(function (r, i) { r.rank = i + 1; });
    return list;
  }
  function myRank() { return ranking().filter(function (r) { return r.me; })[0]; }
  function boardData() { var rk = ranking(), w = M.island; return { month: w.month, boss: w.boss, hpMax: w.hpMax, hpLeft: w.hpLeft, days: w.days, done: w.done, top: rk.slice(0, 5), me: myRank(), runs: P().raid.runs }; }
  function tierOfRank(r) { var T = DL.data.raid.tiers; for (var i = 0; i < T.length; i++) if (r <= T[i].max) return T[i]; return T[T.length - 1]; }

  /* ═════════ 소리: CC0 효과음(sound.js)을 먼저, 파일이 없으면(file:// 등) 예전 합성음 — 이름(unlock · cast · hit · pop · lvl · fan · tick · nope)은 그대로 ═════════ */
  var SND = DL.Sound;
  var sfx = (function () {
    var ac = null;
    function ctx() {
      if (!ac) { try { ac = (SND && SND.ctx()) || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
      if (ac && ac.state === 'suspended' && !document.hidden) ac.resume();
      return ac;
    }
    function tone(f, dur, type, peak, at, to) {
      if (DL.audio && DL.audio.muted) return;
      var c = ctx(); if (!c) return; var t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak || 0.15, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(SND && c === SND.ctx() ? SND.sfxBus() : c.destination); o.start(t); o.stop(t + dur + 0.05);
    }
    function S(name, o) { return !!(SND && SND.play(name, o)); }   // 진짜 소리를 냈으면 true → 합성음은 건너뛴다
    function safe(fn) { return function () { try { fn.apply(null, arguments); } catch (e) { /* 소리가 막혀도 흐름은 돈다 */ } }; }
    // 섬에서 쓰는 스킬 소리 = 토벌(raid-3d)과 같은 소리 · 계열 스킬은 같은 모양 물 스킬 소리(아래 cast 가 kind 로 찾는다)
    var CAST = {
      dash: function () { return S('whoosh') && (S('splash', { vol: 0.4, rate: 1.2 }) || true); },
      bubble: function () { return S('plop'); },
      whirl: function () { return S('swirl'); },
      tide: function () { return S('whoosh') && (S('splashBig', { at: 0.5 }) || true); }
    };
    return {
      unlock: safe(function () { if (SND) SND.unlock(); ctx(); }),
      cast: safe(function (tier, id) { if ((CAST[SK.kind(id)] ||function () { return S('splash'); })()) return; tone(320, 0.25, 'triangle', 0.12, 0, 900 + tier * 200); tone(80, 0.2, 'sine', 0.3, 0, 40); }),
      hit: safe(function () { if (S('pew')) return; tone(180, 0.08, 'square', 0.08, 0, 90); }),   // 물총 · 토벌 화면의 딜 숫자
      pop: safe(function () { if (S('pop')) return; tone(660, 0.1, 'sine', 0.16, 0, 1320); tone(990, 0.08, 'sine', 0.1, 0.05); }),
      lvl: safe(function () { if (S('jLvl')) return; [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.18, 'triangle', 0.13, i * 0.07); }); }),
      fan: safe(function () { if (S('jFan')) return; [392, 523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.12, i * 0.09); }); }),
      tick: safe(function () { if (S('tick')) return; tone(1200, 0.03, 'square', 0.04); }),
      nope: safe(function () { if (S('nope')) return; tone(240, 0.12, 'triangle', 0.1, 0, 180); })
    };
  })();

  /* ═════════ 화면 틀 (#raid-root — 섬 HUD · 덮개. 발표자 단계 막대는 #present-root) ═════════ */
  var root = $('#raid-root');
  root.classList.add('rl');
  root.innerHTML =
    '<div class="d-hub" id="d-hub"></div>' +
    '<div class="d-hud" id="d-hud" hidden>' +
    '  <div class="d-me d-card"><div class="d-face"></div><div class="d-me-txt"><div class="d-me-name"><span data-myname></span> <b data-lv>Lv7</b></div>' +
    '    <div class="d-bar hp"><i data-hp></i><span data-hpt></span></div><div class="d-bar xp"><i data-xp></i><span data-xpt></span></div></div></div>' +
    '  <button type="button" class="d-boss d-card" data-bossbtn data-ui aria-label="이번 달 토벌 보기"><div class="d-boss-t"><span data-bmonth>12월</span> 월드 보스 <b>「롤롤이」</b></div><div class="d-bar boss"><i data-bhp></i></div><div class="d-boss-s"><span><span data-bpct></span> · <span data-bdays></span></span><span class="d-boss-r" data-brank></span></div></button>' +
    '  <div class="d-goal" data-goal hidden><span class="d-goal-pin" aria-hidden="true"></span><span class="d-goal-t"><small>다음</small><b data-goaltext></b></span><em data-goaldist></em></div>' +
    '  <div class="d-hint" data-hint></div>' +
    '  <div class="d-prompt" data-prompt hidden></div>' +
    '  <div class="d-skills" data-skills></div>' +
    '  <button type="button" class="d-month" data-month hidden>한 달 뒤 →</button>' +
    '  <button type="button" class="mp-btn" data-mpbtn data-ui aria-label="미니게임 (G)"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="11" rx="5.5"/><path d="M8 10.5 v4 M6 12.5 h4"/><circle cx="15.5" cy="11.5" r="1.1"/><circle cx="17.5" cy="13.8" r="1.1"/></svg><span>미니게임</span><kbd>G</kbd></button>' +
    '</div>' +
    '<div class="d-ov" id="d-ov"></div>' +
    '<div class="d-goal-arrow" data-goalarrow hidden aria-hidden="true"><i></i><span data-goalarrowt></span></div>' +
    '<div class="d-toast" data-toast></div>' +
    '<canvas class="d-confetti" data-confetti></canvas>';
  var hud = $('#d-hud'), ov = $('#d-ov');
  var STEP_NAMES = ['마이룸', '섬', '미니게임', '새 스킬', '파티', '토벌', '결과', '한 달 뒤'];
  var steps = null;
  if (PRESENT) {
    steps = $('#present-root') || document.body.appendChild(document.createElement('div'));
    steps.classList.add('rl');
    steps.innerHTML = '<nav class="d-steps d-card" aria-label="시연 단계"><ol data-steps></ol><button type="button" class="d-next" data-next>다음 ▶</button></nav>';
    $('[data-steps]', steps).innerHTML = STEP_NAMES.map(function (n, i) { return '<li><button type="button" data-go="' + (i + 1) + '"><b>' + (i + 1) + '</b><span>' + n + '</span></button></li>'; }).join('');
    document.body.classList.add('is-present');
  }

  function toast(text, ms) { var t = $('[data-toast]', root); t.textContent = text; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('on'); }, ms || 1800); }
  function hint(html) { var h = $('[data-hint]', root); h.innerHTML = html || ''; h.hidden = !html; }

  /* ═════════ 섬 층 (처음 섬에 들어올 때 한 번 얹는다) ═════════ */
  var hub = null, lastChat = '';
  function mountHub() {
    if (hub) return hub;
    hub = DL.IslandRaid.mount($('#d-hub'), {
      me: { name: ME().name, color: ME().color, level: M.level }, bots: BOTS, chat: CHAT, fx: FX, board: boardData(),
      skillColor: function (id) { return id === 'basic' ? '#9fe3ff' : info(id).color; },
      loadout: function () { return M.loadout; },
      enabled: function () { return islandOn(); },
      holdCursor: function () { return S.on && ST().screen === 'island' && !panelOpen() && !menuOpen(); },   // 큰 지도 · 미니게임 모음(G)이 떠 있으면 마우스를 푼다(진짜 마우스로 누른다)
      canCast: function (id) { var s = M.skills[id]; return !(s && s.level > 0) ? 'locked' : cds[id] > performance.now() ? 'cd' : 'ok'; },
      onSkill: function (id) { useSkill(id); },
      onDeny: function (id, why) { sfx.nope(); flashSlot(id); if (why === 'locked') toast('「' + info(id).name + '」은 아직 잠겨 있어요 · ' + lockText(id)); },
      onBasic: function () { return basicReady(); },
      onKey: function (code) { if (code === 'KeyE' && hub.near()) { interact(); return true; } return false; },
      onNear: function (id) { showPrompt(id); },
      onUse: function (id) { if (islandOn()) interact(id); },
      onMobPop: function (e) { if (e.by !== 'me') return; sfx.pop(); if (lastSkill && M.skills[lastSkill].level > 0) gainSkillXp(lastSkill, XP_USE() * 2, true); else hub.pop('+경험치', 'gold'); },
      // 말풍선 셋 중 하나쯤만 채팅 창에도(같은 말이 줄줄이 쌓이지 않게)
      onBotChat: function (name, text) { if (text === lastChat || Math.random() < 0.55) return; lastChat = text; DL.emit('chat:post', { from: name, text: text, kind: 'chat' }); }
    });
    hub.whenReady.then(function () { if (S.on) { hub.setBoard(boardData()); mountMini(); } });
    return hub;
  }

  /* ═════════ HUD ═════════ */
  var cds = { basic: 0 }, lastSkill = null; IDS.forEach(function (id) { cds[id] = 0; });
  var svg = DL.SkillIcons.svg;   // 스킬 그림은 skillbook.js 한 곳(섬 스킬 칸 · 새 스킬 카드 · 스킬북이 같이 쓴다)
  // 잠긴 스킬이 어디서 열리나 = 그 기구 점검대(물 스킬은 처음부터 열려 있어 잠길 일이 없다)
  function lockText(id) { var f = SK.familyOf(id); return f ? f.where : '다른 기구 점검대'; }   // 여는 곳(skills.js FAMILIES where — 산성비는 오락기)
  function renderSkills() {
    var html = '<div class="d-slot basic" data-slot="basic"><div class="d-ic">' + svg('basic') + '</div><kbd>우클릭</kbd><span class="d-sn">물총</span><i class="d-cd"></i></div>';
    SLOTS.forEach(function (code) {   // 칸 차례 = Q W E R, 그 칸에 끼운 스킬(M.loadout)
      var id = M.loadout[code], s = M.skills[id]; if (!s) return;
      var inf = info(id), lock = !(s.level > 0), tr = lock ? 0 : tierOf(s.level);
      html += '<div class="d-slot ' + (lock ? 'lock' : 't' + tr) + '" data-slot="' + id + '" data-key="' + code + '" style="--sc:' + inf.color + '">' +
        '<div class="d-ic">' + svg(lock ? 'lock' : id) + '</div>' +
        '<kbd>' + inf.key + '</kbd>' + (lock ? '' : '<b class="d-lv">Lv' + s.level + '</b>') +
        '<span class="d-sn">' + esc(lock ? lockText(id) : inf.name) + '</span>' +
        (lock ? '' : '<span class="d-sxp"><i style="width:' + Math.round(xpFrac(s) * 100) + '%"></i></span>') + '<i class="d-cd"></i></div>';
    });
    if (DL.SkillBook) html += DL.SkillBook.buttonHTML();   // 스킬 칸 끝에 책 단추(K)
    $('[data-skills]', root).innerHTML = html;
  }
  function renderMe() {
    $('[data-myname]', root).textContent = ME().name;
    $('[data-lv]', root).textContent = 'Lv' + M.level;
    var face = $('.d-face', root); face.style.setProperty('--pc', ME().color); if (!face.firstChild && UI() && UI().kid) face.innerHTML = UI().kid;
    var hp = hpOf(M.level); $('[data-hp]', root).style.width = '100%'; $('[data-hpt]', root).textContent = '체력 ' + fmt(hp);
    $('[data-xp]', root).style.width = Math.round(M.exp * 100) + '%'; $('[data-xpt]', root).textContent = '경험치 ' + Math.round(M.exp * 100) + '%';
    var w = M.island, k = w.hpLeft / w.hpMax;
    $('[data-bmonth]', root).textContent = w.month;
    $('[data-bhp]', root).style.width = (k * 100).toFixed(1) + '%';
    $('[data-bpct]', root).textContent = w.done ? '토벌 완료!' : 'HP ' + (k * 100).toFixed(1) + '%';
    $('[data-bdays]', root).textContent = w.done ? '이달 끝' : w.days + '일 남음';
    $('[data-brank]', root).innerHTML = '내 순위 <b>' + myRank().rank + '위</b>';
    if (hub) { hub.setLevel(M.level); hub.setBoard(boardData()); }
  }
  /* ═════════ 다음에 갈 곳 (영균 12/6 "롤러코스터가 열렸으면 맵에 크게 좀 표시를") ═════════
     규칙 한 곳: 롤러코스터 과제 전 = 롤러코스터 점검대 → 그다음 = 보스 포털(이달 토벌이 끝나면 없음).
     같은 목표를 섬 3D(떠 있는 핀 · 빛기둥, island-raid setTarget) · 작은 지도(큰 핀, points kind 'goal') · HUD(다음: … · 거리, 화면 밖이면 가장자리 화살표)가 같이 읽는다. */
  var GOAL_COLOR = { coaster: '#ff7e9c', gate: '#9a7bff' };
  function goalNow() {
    if (!hub || !hub.ready() || !S.on || !onIsland()) return null;
    var Pl = hub.places, id = !coasterDone() ? 'coaster' : !M.island.done ? 'gate' : null, p = id && Pl[id];
    return p ? { id: id, x: p.x, z: p.z, label: id === 'coaster' ? '롤러코스터 점검대' : '보스 포털 · 나무 터널', color: GOAL_COLOR[id] } : null;
  }
  var goalSig = '';
  function goalTick() {
    var g = goalNow(), show = !!g && !hud.hidden && islandOn(), el = $('[data-goal]', root), ar = $('[data-goalarrow]', root);
    var sig = g ? g.id + '|' + g.label : '';
    if (sig !== goalSig && hub && hub.ready()) { goalSig = sig; hub.setTarget(g); }
    el.hidden = !show; if (!show) { ar.hidden = true; return; }
    var me = hub.me(), d = Math.round(Math.hypot(g.x - me.x, g.z - me.z));
    $('[data-goaltext]', el).textContent = g.label; $('[data-goaldist]', el).textContent = d + 'm';
    el.style.setProperty('--gc', g.color);
    // 섬 3D 핀 이름표가 위 '다음' 줄과 겹치면 이름표만 숨긴다(같은 말이 두 번 겹쳐 보이지 않게 — 핀 · 빛기둥은 그대로)
    var tag = document.querySelector('[data-goal-tag]');
    if (tag) { var a = tag.getBoundingClientRect(), c = el.getBoundingClientRect(); tag.style.opacity = a.width && a.left < c.right + 8 && c.left < a.right + 8 && a.top < c.bottom + 8 && c.top < a.bottom + 8 ? '0' : ''; }
    // 화면 밖(또는 위 · 아래 HUD 띠 밑에 가려짐)이면 화살표(어느 쪽인지). 보이는 칸 = 위 HUD 띠(나 · 다음 · 보스) · 아래 띠(채팅 · 스킬 칸 · 지도)를 뺀 네모.
    // 화살표는 그 칸 가운데에서 목표 쪽으로 그은 줄이 칸 테두리와 만나는 자리
    var sc = hub.screen(g.x, g.z, 6), W = innerWidth, H = innerHeight, L = 70, R = W - 70, T = 120, B = H - 170, cx = (L + R) / 2, cy = (T + B) / 2;
    var off = !sc.ok || sc.x < L || sc.y < T || sc.x > R || sc.y > B;
    if (!off || d < 4) { ar.hidden = true; return; }
    var dx = sc.x - cx, dy = sc.y - cy; if (!sc.ok) { dx = -dx; dy = -dy; }
    var k = Math.min((R - L) / 2 / (Math.abs(dx) || 1e-6), (B - T) / 2 / (Math.abs(dy) || 1e-6));
    var ax = cx + dx * k, ay = cy + dy * k, hb = $('[data-hint]', root), hr = hb && !hb.hidden && hb.innerHTML ? hb.getBoundingClientRect() : null;
    if (hr && hr.width && ax < hr.right + 34 && ay < hr.bottom + 40) ax = hr.right + 40;   // 왼쪽 위 안내 판 위에 앉지 않게 오른쪽으로
    ar.hidden = false; ar.style.setProperty('--gc', g.color);
    ar.style.transform = 'translate(' + ax.toFixed(0) + 'px,' + ay.toFixed(0) + 'px)';
    ar.querySelector('i').style.transform = 'rotate(' + Math.atan2(dy, dx).toFixed(3) + 'rad)';
    $('[data-goalarrowt]', ar).textContent = g.label.split(' · ')[0] + ' ' + d + 'm';
  }
  function cdTick() {
    try { goalTick(); } catch (e) { /* 표시는 덤 */ }
    var now = performance.now();
    Object.keys(cds).forEach(function (id) {
      var el = $('[data-slot="' + id + '"] .d-cd', root); if (!el) return;
      var total = id === 'basic' ? BASIC_CD() : (info(id).cd || 3), left = Math.max(0, (cds[id] - now) / 1000);
      el.style.setProperty('--cd', String(left / total)); el.parentNode.classList.toggle('cool', left > 0);
    });
    requestAnimationFrame(cdTick);
  }
  requestAnimationFrame(cdTick);
  function flashSlot(id) { var el = $('[data-slot="' + id + '"]', root); if (!el) return; el.classList.remove('fire'); void el.offsetWidth; el.classList.add('fire'); }

  /* ═════════ 스킬 쓰기 · 경험치 ═════════ */
  function useSkill(id) {
    var s = M.skills[id], now = performance.now();
    if (!(s.level > 0)) { sfx.nope(); toast('「' + info(id).name + '」은 아직 잠겨 있어요 · ' + lockText(id)); flashSlot(id); return false; }
    if (cds[id] > now) { sfx.nope(); return false; }
    var tr = tierOf(s.level);
    hub.cast(id, tr);
    cds[id] = now + (info(id).cd || 3) * 1000; lastSkill = id;
    sfx.cast(tr, id); flashSlot(id);
    gainSkillXp(id, XP_USE(), false);
    if (S.step === 4 && SK.kind(id) === 'dash') hint('좋아요! ' + esc(info(id).name) + '은 <b>이동 + 물보라</b>예요.<br>이제 롤러코스터 <b>나무 터널</b>의 <b>보스 포털</b>로 가요 (우클릭)');
    return true;
  }
  // 물총(기본 공격): 이상 현상을 우클릭하면 조작이 사거리 안에서 계속 부른다 — 쿨타임이 지났을 때만 쏜다
  function basicReady() {
    var now = performance.now(); if (cds.basic > now) return false;
    cds.basic = now + BASIC_CD() * 1000; flashSlot('basic'); sfx.hit();
    return true;
  }
  function gainSkillXp(id, amt, show) {
    var s = M.skills[id], before = s.level, tb = tierOf(before), r = addXp(s, amt);
    if (show) hub.pop('+' + amt + ' 스킬 경험치', 'gold');
    if (r.level > before) {
      sfx.lvl(); hub.pop(info(id).name + ' Lv' + r.level + '!', 'gold');
      if (tierOf(r.level) > tb) toast('「' + info(id).name + '」 이펙트가 한 단계 바뀌었어요!', 2400);
      checkTitles();
    }
    renderSkills();
  }

  /* ═════════ 가까운 곳 · E ═════════ */
  var DONE_MSG = '이번 달 토벌은 끝났어요! 순위 보상은 우편함에 · 다음 달 새 보스를 기다려요';
  var PROMPTS = { sign: '전광판 · 이번 달 토벌', coaster: '롤러코스터 점검대 · 과제', gate: '보스 포털 · 토벌 입장', portal: '마이룸 포털', info: '광장 인포메이션 · 이번 달 토벌' };
  function arcadeLabel() { return '산성비 오락기 · ' + (SK.famOpen(M.skills, 'rain') ? '비 스킬 열림' : '비 스킬'); }
  // 다른 기구 점검대 → 그 기구 계열(skills.js FAMILIES). 미니게임은 준비 중 — '끝까지 했다 치고 넘어가기' 카드(영균 12/6)
  var RIDES = { 'ride-wheel': 'wheel', 'ride-harmonia': 'harmonia', 'ride-board': 'board', 'ride-safari': 'safari' };
  function rideLabel(id) { var f = SK.family(RIDES[id]); return f ? f.ride + ' 점검대 · ' + (SK.famOpen(M.skills, f.id) ? f.name + ' 스킬 열림' : f.name + ' 스킬') : ''; }
  function showPrompt(id) {
    var p = $('[data-prompt]', root);
    if (!id || !islandOn()) { p.hidden = true; return; }
    p.innerHTML = '<kbd>E</kbd> ' + esc(id === 'gate' && M.island.done ? '보스 포털 · 이번 달 토벌 끝' : RIDES[id] ? rideLabel(id) : id === 'arcade' ? arcadeLabel() : PROMPTS[id]); p.hidden = false;
  }
  function interact(at) {
    var id = at || hub.near(); if (!id) return false;
    if (id === 'portal') { if (MAIN()) MAIN().go('room'); return true; }
    if (id === 'sign' || id === 'info') { openBoard(); return true; }
    if (RIDES[id]) { openRide(RIDES[id]); return true; }   // 다른 기구 점검대: 미니게임 준비 중 카드 → 끝까지 했다 치고 그 계열 넷을 연다
    if (id === 'arcade') { openRain(); return true; }   // 광장 산성비 오락기: 진짜 30초 타자 판 → 비 스킬 넷
    if (id === 'coaster') { goStep(3); return true; }
    if (id === 'gate' && M.island.done) { toast(DONE_MSG, 2600); return true; }   // 정산이 끝난 달은 포털이 닫힌다(검수 12/5 #5)
    if (id === 'gate') { goStep(5); return true; }   // 물 스킬은 처음부터 있다(영균 12/6) — 롤러코스터를 안 깨도 토벌에 갈 수 있다
    return false;
  }

  /* ═════════ 단계 · 장면(phase) 진행 ═════════ */
  var S = { on: false, step: 0, pi: 0, phases: [], seq: null, coaster: null, raid: null, pend: 0, lobby: null };
  function panelOpen() { return !!(UI() && UI().panelOpen && UI().panelOpen()); }
  function onIsland() { return ST().screen === 'island'; }
  function islandOn() { return S.on && onIsland() && !ov.children.length && hud.hidden === false && !panelOpen() && !menuOpen(); }   // 큰 지도(M) · 미니게임 모음(G)이 떠 있으면 섬 단축키(K · E …)도 쉰다
  function menuOpen() { return !!((DL.BigMap && DL.BigMap.isOpen()) || (DL.MinigamePortal && DL.MinigamePortal.isOpen())); }
  // 롤러코스터 과제를 하나라도 깼나(물 스킬은 처음부터 열려 있으니 '깼나'는 과제 표 raidTasks 한 곳에서 본다)
  function coasterDone() { return SK.coasterTasks.some(function (t) { return !!M.tasks[t.id]; }); }
  function islandStep() { return coasterDone() ? 4 : 2; }
  function newSeq() {
    var seq = { fast: false, done: false, pend: [], stale: false };
    seq.wait = function (ms) {
      if (seq.stale) return new Promise(function () {});
      if (seq.fast) return Promise.resolve();
      return new Promise(function (r) { var t = setTimeout(function () { seq.pend = seq.pend.filter(function (p) { return p.r !== r; }); r(); }, ms); seq.pend.push({ t: t, r: r }); }).then(function () { if (seq.stale) return new Promise(function () {}); });
    };
    seq.tween = function (ms, fn) {
      if (seq.stale) return new Promise(function () {});
      if (seq.fast) { fn(1); return Promise.resolve(); }
      return new Promise(function (r) {
        var t0 = performance.now();
        (function f() { if (seq.stale) return; var k = seq.fast ? 1 : clamp((performance.now() - t0) / ms, 0, 1); fn(1 - Math.pow(1 - k, 3)); if (k >= 1) r(); else requestAnimationFrame(f); })();
      });
    };
    seq.ff = function () { seq.fast = true; seq.pend.forEach(function (p) { clearTimeout(p.t); p.r(); }); seq.pend = []; };
    return seq;
  }
  function runPhase(i) {
    if (S.seq) S.seq.stale = true;
    S.pi = i; var p = S.phases[i], seq = newSeq(); S.seq = seq;
    updateNext();
    Promise.resolve(p.run(seq)).then(function () {
      if (seq.stale) return;
      seq.done = true; updateNext();
      if (p.auto) advance();
    });
  }
  function advance() { if (S.pi + 1 < S.phases.length) runPhase(S.pi + 1); else if (S.step < 8) goStep(S.step + 1); }
  function next() {
    sfx.unlock();
    if (panelOpen()) { UI().closePanels(); return; }
    if (DL.SkillBook && DL.SkillBook.isOpen()) DL.SkillBook.close();
    var p = S.phases[S.pi], seq = S.seq; if (!p) { goStep(1); return; }
    if (!seq.done) { if (p.skip) p.skip(seq); else seq.ff(); return; }
    advance();
  }
  function updateNext() {
    if (!steps) return;
    var p = S.phases[S.pi], seq = S.seq, b = $('[data-next]', steps);
    var label = p ? (seq && seq.done ? (p.nextLabel || p.label) : p.label) : '';
    if (typeof label === 'function') label = label();
    b.textContent = '다음 ▶ ' + (label || '');
    b.hidden = S.step === 8 && S.pi === S.phases.length - 1 && seq && seq.done;
    [].forEach.call(steps.querySelectorAll('[data-go]'), function (el) { var n = +el.getAttribute('data-go'); el.parentNode.className = n === S.step ? 'on' : n < S.step ? 'past' : ''; });
  }
  var timers = [];
  function later(seq, fn, ms) {
    if (seq && seq.stale) return;
    var t = setTimeout(function () { timers = timers.filter(function (x) { return x !== t; }); if (!(seq && seq.stale)) fn(); }, ms);
    timers.push(t);
  }
  function clearStage() {
    timers.forEach(clearTimeout); timers = []; S.month = false; S.skipKey = null;
    if (S.seq) S.seq.stale = true;
    if (S.coaster) { try { S.coaster.destroy(); } catch (e) { /* */ } S.coaster = null; }
    if (S.rain) { try { S.rain.destroy(); } catch (e) { /* */ } S.rain = null; }
    if (S.loot) { try { S.loot.cancel(); } catch (e) { /* */ } S.loot = null; }   // 보스 상자(loot.js) — 토벌 장면과 같이 치운다(보여 주기만 — 정산은 이긴 순간 이미 끝)
    S.lootHide = false;
    if (S.raid) { try { S.raid.destroy(); } catch (e) { /* */ } S.raid = null; }
    if (S.lobby) { try { S.lobby.destroy(); } catch (e) { /* */ } S.lobby = null; }
    if (S.raidNet) {   // 진짜 파티 판을 떠남: 싸우는 중이었으면 파티에서도 나간다(내 자리 → 파티장 판의 봇 · 파티장이면 모두 끝)
      var ph = S.raidNet.state && S.raidNet.state.phase;
      if (ph === 'fight' || ph === 'ready') DL.RaidNet.leave();
      S.raidNet.destroy(); S.raidNet = null;
    }
    unWinter();   // 다음 달 겨울 연출(8단계)을 걷는다
    ov.innerHTML = ''; ov.className = 'd-ov'; hud.classList.remove('final'); document.body.classList.remove('rl-full');
    if (hub && hub.ready()) { hub.cinematic(false); hub.clearAim(); hub.setInput(true); hub.pause(false); }
    hud.hidden = !S.on; $('[data-month]', root).hidden = true; $('[data-prompt]', root).hidden = true;
    confetti.stop();
    if (DL.SkillBook) DL.SkillBook.close();   // 장면이 바뀌면 스킬북은 닫는다
    if (DL.BigMap) DL.BigMap.close();   // 큰 지도(M)도 — 남으면 그림 · 매 프레임이 돌고, 섬에 돌아와도 '열림'이라 E · K · 스킬이 막혔다(Codex 12/5)
    if (DL.MinigamePortal) DL.MinigamePortal.close();   // 미니게임 모음(G)도 같은 까닭으로
    hint('');
  }
  function ensure(n) {
    if (n >= 4 && !coasterDone()) growCoaster(SK.coasterTasks.slice(), true);   // 발표자가 단계를 건너뛰면 롤러코스터를 다 했다 치고(과제 넷 · 경험치)
    if (n >= 7 && !M.raid) { M.raid = Object.assign({}, FAKE_RAID); M.applied = false; }
    if (n >= 8 && !M.applied) applyRaid();
  }
  function goStep(n) {
    if (n === 1) { leaveStage(); roomIdle(); if (onIsland() && MAIN()) MAIN().go('room'); return; }
    if ((n === 5 || n === 6) && M.island.done) { toast(DONE_MSG, 2600); n = islandStep(); }   // 끝난 달엔 파티 · 토벌로 못 간다 — 순위 보상(우편함)과 이달 순위가 어긋나지 않게
    if (!onIsland() || !S.on || !S.ready) { S.pend = n; if (!S.on && MAIN()) MAIN().go('island'); return; }   // 섬에 들어가면(준비까지) enter() 가 이어서 연다 — 그사이 요청은 마지막 것 하나만
    clearStage(); ensure(n); S.growth = null;   // 다른 단계로 가면 못 본 성장 연출은 버린다(경험치는 이미 받음)
    if (n !== 2 && n !== 4) S.gotSkills = null;   // '스킬 얻는 순간'은 미니게임에서 섬으로 바로 돌아올 때만(다른 장면으로 건너뛰면 버린다)
    if (n !== 7) S.shown = null;   // 결과 화면이 보여 줄 앞뒤 값(applyRaid 가 떠 둠)도 결과 화면으로 바로 갈 때만
    S.step = n; S.ride = null; S.phases = STEPS[n](); renderSkills(); renderMe();
    bgm();
    runPhase(0);
  }
  function overlay(cls, html, full) {
    ov.innerHTML = html; ov.className = 'd-ov on ' + (cls || '');
    if (hub) hub.setInput(false); $('[data-prompt]', root).hidden = true;
    if (full) { if (hub) hub.pause(true); hud.hidden = true; document.body.classList.add('rl-full'); }
    if (UI()) UI().closePanels();
    return ov;
  }

  /* ═════════ 1. 마이룸 (진짜 앱 화면: 시작 → 대시보드 → 마이룸 → 포털) ═════════ */
  var ROOM_NEXT = { title: ['대시보드', 'dashboard'], dashboard: ['마이룸', 'room'], room: ['섬으로', 'island'], page: ['시작 화면', 'title'] };
  function stepRoom() {
    return [{
      label: function () { var n = ROOM_NEXT[ST().screen]; return n ? n[0] : '섬으로'; },
      run: function () { return new Promise(function () {}); },
      // N = 지금 화면의 다음 화면으로(시작 → 대시보드 → 마이룸 → 섬). 섬에 들어가면 enter() 가 2단계를 연다
      skip: function () { var n = ROOM_NEXT[ST().screen] || ['', 'island']; if (MAIN()) MAIN().go(n[1]); }
    }];
  }
  function leaveStage() {
    clearStage(); S.on = false; S.ready = false; S.entering = null; hud.hidden = true;
    bgm();
  }
  // 배경음 = 화면마다: 시작 · 대시보드 · 마이룸 = lobby · 섬 = island · 결과 = result. 코스터 · 토벌은 그 판(coaster-3d · raid-3d)이 제 음악을 튼다
  function bgm() {
    if (!SND || S.coaster || S.raid) return;
    var scr = ST().screen;
    SND.music(scr === 'island' && S.on ? (S.step === 7 ? 'result' : 'island') : scr === 'island' ? 'island' : 'lobby');
  }
  DL.on('state', function (p) { if (p && (p.path === 'screen' || p.path === '*')) { bgm(); flushPend(); } });
  // 운영자 화면(ops.js)이 이번 달 보스 · 보상 · 스킬 숫자를 바꾸면 섬 보스 판 · 3D 전광판 · 스킬 칸을 새 값으로
  DL.on('ops', function () { syncMonth(); if (S.on) { renderMe(); renderSkills(); } });
  DL.on('state', function (p) { if (p && (p.path === '*' || p.path === 'worldBoss')) syncMonth(); });   // 처음부터(resetState) · 운영자 보스 저장
  // 1단계에 앉혀 두기만(화면은 옮기지 않는다 — 화면을 옮기는 중에 불려도 엇갈리지 않게). N 이 그때 화면의 다음으로 간다
  function roomIdle() {
    if (S.seq) S.seq.stale = true;
    S.step = 1; S.phases = stepRoom(); S.pi = 0; S.seq = newSeq();
    updateNext();
  }

  /* ═════════ 2 · 4. 섬 ═════════ */
  function islandPhase(label, text, onEnter) {
    return {
      label: label,
      run: function (seq) {
        hint(text); if (onEnter) onEnter();
        if (S.gotSkills) { var g = S.gotSkills; S.gotSkills = null; later(seq, function () { skillGet(g); }, 250); }   // 미니게임에서 막 돌아옴 → 빛기둥 · 아이콘이 칸으로
        return new Promise(function () {});
      },
      skip: function () { advance(); }
    };
  }
  function stepIsland() {
    return [islandPhase('롤러코스터 점검대', '<b>우클릭</b> 걷기 · 이상 현상 <b>우클릭</b> = 물총<br>' + SLOTS.map(function (c) { return '<kbd>' + keyName(c) + '</kbd>'; }).join('') + ' 누르고 <b>클릭</b> = 물 스킬(처음부터 넷 다!) · <kbd>D</kbd> 구르기<br>「다음」 핀을 따라 <b>롤러코스터 점검대</b> → 스킬을 크게 키워요')];
  }
  function stepTry() {
    return [islandPhase('보스 포털', '스킬이 자랐어요! ' + kb('dash') + ' 누르고 <b>클릭</b> = <b>' + esc(info('dash').name) + '</b><br>커서 쪽으로 돌진해요<br>그다음 핀 = 롤러코스터 <b>나무 터널</b>의 <b>보스 포털</b>', function () {
      if (PRESENT && S.from3) { var d = hub.places.coaster; if (d) hub.teleport(d.x + 1.2, d.z - 1.6); setTimeout(function () { hub.say('me', keyName(keyOfId('dash')) + ' 로 써 볼까?', 2200); }, 400); }
      S.from3 = false;
    })];
  }

  /* ═════════ 3. 롤러코스터 점검대 → 미니게임 → 스킬 성장 ═════════
     물 스킬 넷은 처음부터 열려 있다(영균 12/6). 미니게임 과제마다 그 물 스킬이 크게 자란다(+XP_MINIGAME, Lv1 → Lv5 = 2단계 모양).
     '다 했다 치고 넘어가기'(단추 · P) = 끝까지 한 것과 같은 결과: 과제 넷 모두 · 경험치 · 성장 연출. 발표자 N 도 같은 길. */
  var PASS_SCORE = { meters: 1200, signals: 8, rows: 800, seconds: 90, topSpeed: 14, breaks: 40, placed: 200, derails: 0 };
  var SKIP_KEY = 'KeyP';   // 넘기기 키: 코스터(방향키 · WASD · Space) · 섬(QWER · D · E · K · Y) · 발표자(N)와 겹치지 않는다
  function taskPass(t, sc) { try { return !!t.test(sc); } catch (e) { return false; } }
  // 이 판에 깬 과제 → 과제 표에 남기고, 키울 스킬 목록을 돌려준다. silent = 연출 없이 경험치까지(발표자가 단계를 건너뛸 때)
  function growCoaster(passed, silent) {
    passed.forEach(function (t) { M.tasks[t.id] = true; });
    var ids = passed.map(function (t) { return t.skill; }).filter(function (id, i, a) { return id && a.indexOf(id) === i; });
    if (silent) { ids.forEach(function (id) { addXp(M.skills[id], XP_MINIGAME()); }); checkTitles(); changed(); }
    return ids;
  }
  function stepCoaster() {
    var done = null, grown = null;
    function finish(sc, forced) {
      var passed = SK.coasterTasks.filter(function (t) { return forced || taskPass(t, sc); });
      if (!passed.length) return false;
      grown = growCoaster(passed, false);
      renderTasks();
      if (done) { settleGrowth(grown, false); var d = done; done = null; later(S.seq, d, forced ? 200 : 1400); }   // 경험치는 지금(연출 전에 나가도 남게)
      return true;
    }
    function renderTasks() {
      var ul = $('[data-tasks]', ov); if (!ul) return;
      ul.innerHTML = SK.coasterTasks.map(function (t) {
        var ok = !!M.tasks[t.id], u = t.skill ? info(t.skill) : null;
        return '<li class="' + (ok ? 'ok' : '') + '"><i>' + (ok ? '✓' : '') + '</i><span>' + esc(t.text) + '</span>' + (u ? '<em>「' + esc(u.name) + '」 +' + XP_MINIGAME() + '</em>' : '<em class="xp">스킬 경험치</em>') + '</li>';
      }).join('');
    }
    function skipAll(seq) { if (!done || seq.stale) return; if (S.coaster) { try { S.coaster.destroy(); } catch (e) { /* */ } S.coaster = null; } finish(PASS_SCORE, true); }
    return [{
      label: '다 했다 치고 넘어가기',
      run: function (seq) {
        overlay('coaster', '<div class="d-cz"><header class="d-cz-h d-card"><b>롤러코스터 점검대</b><span>짝 민서와 둘이 · 과제를 깨면 물 스킬이 <em>크게 자라요</em></span></header>' +
          '<div class="d-cz-b"><div class="d-cz-game" data-game></div><aside class="d-cz-side d-card"><h3>롤러코스터 과제</h3><ul class="d-tasks" data-tasks></ul>' +
          '<p class="d-cz-note">깬 과제마다 그 스킬이 <b>+' + XP_MINIGAME() + '</b> — Lv1 이 한 번에 Lv5(이펙트 2단계)</p>' +
          '<button type="button" class="d-btn main d-skipall" data-skip>다 했다 치고 넘어가기 <kbd>P</kbd></button>' +
          '<button type="button" class="d-btn" data-leave>섬으로 나가기</button></aside></div></div>', true);
        renderTasks();
        return new Promise(function (resolve) {
          done = resolve;
          var box = $('[data-game]', ov);
          try {
            S.coaster = DL.Coaster3D.mount(box, { me: { name: ME().name, color: ME().color }, partner: { name: '민서', color: '#ff7eb6' }, onEnd: function (sc) { if (!seq.stale && !finish(sc, false)) toast('아직 과제를 못 깼어요 — 다시 달려 봐요!'); }, onQuit: function () { goStep(islandStep()); }, quitLabel: '섬으로' });
          } catch (e) { console.warn('[RaidFlow] 미니게임', e); box.innerHTML = '<div class="d-fake">미니게임을 열지 못했어요</div>'; }
          $('[data-skip]', ov).onclick = function () { skipAll(seq); };
          $('[data-leave]', ov).onclick = function () { goStep(islandStep()); };
          S.skipKey = function () { skipAll(seq); };
        });
      },
      skip: function (seq) { skipAll(seq); },
      auto: true
    }, {
      label: '연출 넘기기', nextLabel: '섬에서 써 보기',
      run: function (seq) { S.skipKey = null; return growCinematic(seq, { ids: grown || ['dash'], eyebrow: '롤러코스터 과제 달성!', at: hub.places.coaster }); },
      auto: false
    }];
  }

  /* ═════════ 다른 기구 점검대: 미니게임 준비 중 → '끝까지 했다 치고 넘어가기' (영균 12/6) ═════════
     카드(기구 · 계열 · 준비 중 · 단추) → 그 계열 스킬 넷을 연다(Lv1) → 롤러코스터와 같은 성장 연출(미니게임 한 판 = +XP_MINIGAME, 넷 모두).
     열렸는지는 앱 상태 player.skills 한 곳(SK.famOpen) — 처음부터(resetState)면 다시 잠긴다. 다시 해도 된다(끝까지 한 판 = 경험치). */
  function openRide(famId) {
    if (!S.on || !S.ready || !SK.family(famId)) return false;
    clearStage();
    S.ride = famId; S.phases = stepRide(famId); renderSkills(); renderMe(); bgm();
    runPhase(0);
    return true;
  }
  function stepRide(famId) {
    var F = SK.family(famId), go = null, wasOpen = SK.famOpen(M.skills, famId);
    function grant() {
      if (!go) return; var g = go; go = null;
      settleGrowth(F.skills.slice(), !wasOpen); g();
    }
    return [{
      label: '끝까지 했다 치고 넘어가기',
      run: function () {
        var place = hub.places.rides && hub.places.rides[famId];
        var cards = F.skills.map(function (id) { var I = info(id), lv = M.skills[id].level; return '<li style="--sc:' + I.color + '"><span class="d-ride-ic">' + svg(lv > 0 ? id : 'lock') + '</span><b>' + esc(I.name) + '</b><small>' + (lv > 0 ? 'Lv' + lv : '???') + '</small></li>'; }).join('');
        overlay('ride', '<div class="d-ride d-card" data-ride="' + famId + '" style="--fc:' + F.color + '"><div class="d-eyebrow">' + esc(F.ride) + ' 점검대</div>' +
          '<h2>' + esc(F.ride) + ' <em>' + esc(F.name) + '</em> 스킬</h2><p class="d-ride-line">' + esc(F.line) + '</p>' +
          '<ul class="d-ride-skills">' + cards + '</ul>' +
          '<p class="d-ride-soon"><b>미니게임은 준비 중이에요</b><br>' + (wasOpen ? '벌써 열었어요 · 한 판 더 하면 넷 모두 스킬 경험치 +' + XP_MINIGAME() : '끝까지 했다 치면 이 스킬 넷이 열려요') + '</p>' +
          '<div class="d-prow"><button type="button" class="d-btn" data-rideleave>섬으로</button><button type="button" class="d-btn main" data-ridego>끝까지 했다 치고 넘어가기</button></div></div>');
        if (place) hub.faceTo(place.x, place.z);
        return new Promise(function (resolve) {
          go = resolve;
          $('[data-ridego]', ov).onclick = grant;
          $('[data-rideleave]', ov).onclick = function () { go = null; goStep(islandStep()); };
          var b = $('[data-ridego]', ov); if (b) b.focus();
        });
      },
      skip: function () { grant(); },
      auto: true
    }, {
      label: '연출 넘기기', nextLabel: '섬으로',
      run: function (seq) { return growCinematic(seq, { ids: F.skills.slice(), eyebrow: F.ride + ' 미니게임 — 끝까지 했다 치고!', isNew: !wasOpen, at: hub.places.rides && hub.places.rides[famId], goLabel: '섬에서 써 보기 ▶' }); },
      auto: false
    }, {
      label: '섬으로',
      run: function () { goStep(islandStep()); return new Promise(function () {}); }
    }];
  }

  /* ═════════ 광장 산성비 오락기 (기획/32 · 영균 12/5 "산성비도 연동") ═════════
     도로버스 타자 미니게임 '산성비'(acid-rain.js) 진짜 30초 판 → 끝나면(또는 '다 했다 치고 넘어가기' P · 발표자 N) 비 계열 넷이 열린다(Lv1)
     → 다른 기구와 같은 성장 연출(growCinematic). 길은 다른 기구 점검대(openRide)와 같다: 상태 = player.skills 한 곳(SK.famOpen). */
  function openRain() {
    if (!S.on || !S.ready || !SK.family('rain')) return false;
    clearStage();
    S.ride = 'rain'; S.phases = stepRain(); renderSkills(); renderMe(); bgm();
    runPhase(0);
    return true;
  }
  function stepRain() {
    var F = SK.family('rain'), go = null, wasOpen = SK.famOpen(M.skills, 'rain'), result = null;
    // 비 넷 열기 = 판이 끝난 그 순간(상태). 연출(성장 카드 · 스킬 얻는 순간)만 뒤에 — 그사이 '섬으로 나가기'를 눌러도 스킬은 남는다(Codex 12/5)
    var settled = false;
    function unlock(res) {
      if (res) result = res;
      if (!settled) { settled = true; settleGrowth(F.skills.slice(), !wasOpen); }
    }
    function grant(res) {
      if (!go) return; var g = go; go = null; S.skipKey = null;
      unlock(res); g();
    }
    function skipAll(seq) { if (!go || seq.stale) return; if (S.rain) { try { S.rain.destroy(); } catch (e) { /* */ } S.rain = null; } grant(null); }
    return [{
      label: '다 했다 치고 넘어가기',
      run: function (seq) {
        var list = F.skills.map(function (id) { var I = info(id), lv = M.skills[id].level; return '<li class="' + (lv > 0 ? 'on' : '') + '" style="--sc:' + I.color + '"><span class="d-ride-ic">' + svg(lv > 0 ? id : 'lock') + '</span><b>' + esc(I.name) + '</b><small>' + (lv > 0 ? 'Lv' + lv : '???') + '</small></li>'; }).join('');
        overlay('rain', '<div class="d-cz" data-rain><header class="d-cz-h d-card"><b>산성비</b><span>30초 · 떨어지는 낱말을 치고 Enter</span></header>' +
          '<div class="d-cz-b"><div class="d-cz-game" data-game></div><aside class="d-cz-side d-card"><h3>비 스킬</h3><ul class="d-rain-skills">' + list + '</ul>' +
          '<p class="d-cz-note">' + (wasOpen ? '한 판 더 하면 넷 모두 <b>+' + XP_MINIGAME() + '</b>' : '한 판 끝까지 하면 넷이 열려요') + '</p>' +
          '<button type="button" class="d-btn main d-skipall" data-skip>다 했다 치고 넘어가기 <kbd>P</kbd></button>' +
          '<button type="button" class="d-btn" data-leave>섬으로 나가기</button></aside></div></div>', true);
        return new Promise(function (resolve) {
          go = resolve;
          var box = $('[data-game]', ov);
          try { S.rain = DL.AcidRain.mount(box, { seconds: 30, onEnd: function (r) { if (seq.stale) return; unlock(r); later(seq, function () { grant(r); }, 1400); } }); }
          catch (e) { console.warn('[RaidFlow] 산성비', e); box.innerHTML = '<div class="d-fake">산성비를 열지 못했어요</div>'; }
          $('[data-skip]', ov).onclick = function () { skipAll(seq); };
          $('[data-leave]', ov).onclick = function () { go = null; goStep(islandStep()); };
          S.skipKey = function () { skipAll(seq); };
        });
      },
      skip: function (seq) { skipAll(seq); },
      auto: true
    }, {
      label: '연출 넘기기', nextLabel: '섬으로',
      run: function (seq) {
        if (S.rain) { try { S.rain.destroy(); } catch (e) { /* */ } S.rain = null; }
        return growCinematic(seq, { ids: F.skills.slice(), eyebrow: result ? '산성비 ' + result.score.toLocaleString('ko-KR') + '점!' : '산성비 — 다 했다 치고!', isNew: !wasOpen, at: hub.places.arcade, goLabel: '섬에서 써 보기 ▶' });
      },
      auto: false
    }, {
      label: '섬으로',
      run: function () { goStep(islandStep()); return new Promise(function () {}); }
    }];
  }

  /* 미니게임 보상 정산 한 곳(Codex 12/5 — 상자 · 산성비와 같은 규칙: 끝난 순간 상태에 다 주고, 연출은 보여 주기만).
     ids 를 열고(Lv1) · 첫 스킬에 XP_MINIGAME(처음 연 스킬이면 2단계 모양까지) · 나머지에 XP_MINIGAME. 연출이 쓸 '받기 전' 모습을 S.growth 에 둔다 */
  function settleGrowth(ids, isNew) {
    ids = (ids && ids.length ? ids : ['dash']).filter(function (k) { return M.skills[k]; });
    ids.forEach(function (k) { var s0 = M.skills[k]; if (!(s0.level > 0)) { s0.level = 1; s0.xp = 0; isNew = true; } });
    var first = M.skills[ids[0]], before = { level: first.level, xp: first.xp || 0 };
    ids.slice(1).forEach(function (k) { addXp(M.skills[k], XP_MINIGAME()); });
    addXp(first, XP_MINIGAME());
    if (isNew && tierOf(first.level) < 2) addXp(first, xpToTier2(first));
    renderSkills(); checkTitles(); changed();
    S.gotSkills = { ids: ids.slice(), isNew: !!isNew };   // 연출 전에 섬으로 나가도 '스킬 얻는 순간'은 나온다
    return (S.growth = { ids: ids.slice(), isNew: !!isNew, before: before });
  }
  // 지금 스킬 상태에서 2단계 모양(Lv5)까지 남은 경험치
  function xpToTier2(st) { var need = 0, lv = st.level, xp = st.xp || 0; while (tierOf(lv) < 2 && lv < 99) { need += Math.max(0, needOf(lv) - xp); xp = 0; lv++; } return Math.max(1, need); }
  /* 성장 연출(롤러코스터 과제 · 다른 기구 '끝까지 했다 치고' 같이): 첫 스킬의 경험치 막대가 차오르며 이펙트가 바뀌는 것을 보여 주고,
     같이 자란 스킬은 바로 경험치를 받아 아래 줄에 적는다. o = { ids, eyebrow, isNew?, at?: { x, z }, goLabel? } */
  function growCinematic(seq, o) {
    if (S.coaster) { try { S.coaster.destroy(); } catch (e) { /* */ } S.coaster = null; }
    var ids = (o.ids && o.ids.length ? o.ids : ['dash']).filter(function (k) { return M.skills[k]; });
    var id = ids[0], inf = info(id), real = M.skills[id];
    // 경험치는 미니게임이 끝난 그 순간 settleGrowth 가 이미 줬다(없으면 — 발표자 건너뛰기 등 — 여기서 준다).
    // 막대 연출은 받기 전 모습(st = 사본)에서 같은 양을 조금씩 부어 다시 보여 주기만 한다
    var g = S.growth && S.growth.ids[0] === id ? S.growth : settleGrowth(ids, !!o.isNew); S.growth = null;
    var isNew = g.isNew, st = { level: g.before.level, xp: g.before.xp };
    var more = ids.slice(1).map(function (k) { return '「' + info(k).name + '」 Lv' + M.skills[k].level; });
    S.gotSkills = { ids: ids.slice(), isNew: isNew };   // 섬으로 돌아가면 '스킬 얻는 순간'(skillGet)이 이 스킬들을 칸으로 날린다
    ov.innerHTML = ''; ov.className = 'd-ov'; document.body.classList.remove('rl-full');
    hud.hidden = false; hub.pause(false); hub.setInput(false); hub.cinematic(true);
    var cz = o.at; if (cz) hub.teleport(cz.x + 1.2, cz.z - 1.6); hub.faceScreen(-1);
    renderSkills();
    overlay('unlock', '<div class="d-unlock d-card" style="--sc:' + inf.color + '"><div class="d-eyebrow">' + esc(o.eyebrow || '') + '</div>' +
      '<div class="d-unlock-key">' + (inf.key ? '<kbd>' + inf.key + '</kbd>' : '') + '<div class="d-unlock-ic">' + svg(id) + '</div></div>' +
      (isNew ? '<h2>새 스킬 <em>「' + esc(inf.name) + '」</em>!</h2>' : '<h2><em>「' + esc(inf.name) + '」</em> 쑥쑥!</h2>') +
      '<div class="d-ulv"><b data-ulv>Lv1</b><div class="d-bar sxp"><i data-uxp></i></div><span data-utier>1단계 모양</span></div>' +
      '<p class="d-unote" data-unote>스킬 레벨이 오르면 <b>이펙트 모양</b>이 바뀌어요 (Lv1 · 5 · 10)</p>' +
      (more.length ? '<p class="d-umore" data-umore>' + esc(more.join(' · ')) + (isNew ? ' — 같이 열렸어요' : ' — 같이 자랐어요') + '</p>' : '') +
      '<button type="button" class="d-btn main" data-ugo hidden>' + esc(o.goLabel || '섬에서 써 보기 ▶') + '</button></div>');
    hub.setInput(false); hud.hidden = false; hub.pause(false);
    var ulv = $('[data-ulv]', ov), uxp = $('[data-uxp]', ov), ut = $('[data-utier]', ov), un = $('[data-unote]', ov);
    function show() { ulv.textContent = 'Lv' + st.level; uxp.style.width = Math.round(xpFrac(st) * 100) + '%'; ut.textContent = tierOf(st.level) + '단계 모양'; }
    function fx(tr) { hub.cast(id, tr, { noMove: true, noHit: true }); sfx.cast(tr, id); }
    show(); sfx.fan();
    S.from3 = true;
    return seq.wait(500).then(function () { fx(tierOf(st.level)); return seq.wait(1300); })
      .then(function () { fx(tierOf(st.level)); un.innerHTML = '미니게임 보너스 <b>스킬 경험치 +' + XP_MINIGAME() + '</b>'; return seq.wait(900); })
      .then(function () {
        // 큰 경험치를 조금씩 부어 막대가 차오르는 것을 보여 준다
        // 붓는 횟수는 정해져 있다(본 경험치 24번 + 2단계 보너스 최대 12번) — 운영자가 경험치를 0 으로 둬도 연출은 끝난다 (검수 G #2)
        var total = XP_MINIGAME(), chunks = 24, per = total / chunks, i = 0, t0 = tierOf(st.level), BONUS = 12, bonus = 0, bper = 0;
        function pour() {
          if (seq.stale) return Promise.resolve();
          var lv0 = st.level;
          if (i < chunks) { addXp(st, per); i++; }
          else if (isNew && tierOf(st.level) < 2 && bonus < BONUS) {        // 처음 연 스킬: 2단계 모양까지는 꼭 보여 준다(남은 만큼을 12번에 나눠)
            if (!bper) bper = Math.max(per, Math.ceil(xpToTier2(st) / BONUS));
            addXp(st, bper); bonus++;
          }
          else return Promise.resolve();
          show(); sfx.tick();
          if (st.level > lv0) { sfx.lvl(); ulv.classList.remove('bump'); void ulv.offsetWidth; ulv.classList.add('bump'); }
          if (tierOf(st.level) > t0) { t0 = tierOf(st.level); un.innerHTML = '<b class="big">이펙트가 바뀌었어요!</b> ' + t0 + '단계 모양'; return seq.wait(200).then(function () { fx(t0); return seq.wait(1200); }).then(pour); }
          return seq.wait(70).then(pour);
        }
        return pour();
      })
      .then(function () { st.level = real.level; st.xp = real.xp; show(); renderSkills(); return seq.wait(600); })   // 연출 끝 = 실제 값(이미 받은 것)
      .then(function () { fx(tierOf(st.level)); var b = $('[data-ugo]', ov); if (b) { b.hidden = false; b.onclick = function () { advance(); }; b.focus(); } });
  }

  /* ═════════ 스킬 얻는 순간 (기획/32 작업자 2 — 설명 글 대신 캐릭터 · 화면이 보여 준다) ═════════
     미니게임에서 섬으로 돌아오면: 내 캐릭터가 빛기둥 속에서 빛나고(loot.js pillar), 얻은 스킬 아이콘이 화면 가운데에서 스킬 칸으로 날아와 꽂힌다.
     새로 연 계열 스킬은 같은 모양(kind) 칸에 바로 끼워진다 = 섬에서 바로 써 볼 수 있다(도감 K 에서 언제든 다시 바꾼다).
     키운 스킬(이미 있던 것)은 끼워져 있는 칸으로, 칸에 없으면 도감 단추로 날아간다. 조작은 막지 않는다 */
  function slotForKind(id) { var k = SK.kind(id); for (var i = 0; i < SLOTS.length; i++) if (SK.kind(M.loadout[SLOTS[i]]) === k) return SLOTS[i]; return null; }
  function skillGet(g) {
    if (!DL.Loot || !hub || !hub.ready() || !S.on || !onIsland()) return false;
    var ids = (g.ids || []).filter(function (k) { return M.skills[k] && M.skills[k].level > 0; }).slice(0, 4);
    if (!ids.length) return false;
    var sc = DL.World.scene(), av = sc && sc.getTransformNodeByName('av-me');
    hub.cinematic(true); later(S.seq, function () { if (onIsland() && hub.ready()) hub.cinematic(false); }, 2600);   // 잠깐 가까이 — 빛기둥 속 내 캐릭터가 크게
    if (av) DL.Loot.pillar(sc, av, { color: info(ids[0]).color, ms: 2300 });
    S.skillGetAt = performance.now(); S.skillGetIds = ids.slice();
    ids.forEach(function (id, i) {
      var code = g.isNew ? slotForKind(id) : keyOfId(id);
      DL.Loot.fly({ svg: svg(id), color: info(id).color, delay: 750 + i * 170,   // 빛기둥 속 캐릭터를 먼저 보여 주고, 아이콘은 내 머리 위에서 톡
        from: function () { var m = hub.me(), p = hub.screen(m.x, m.z, 4.2); return p && p.ok ? { x: p.x + (i - (ids.length - 1) / 2) * 78, y: p.y } : null; },
        to: function () { return code ? $('.d-skills [data-key="' + code + '"]', root) : $('.d-skills [data-book]', root); },
        onLand: function () {
          if (g.isNew && code && M.loadout[code] !== id && !S.raid) { SK.equip(M.loadout, code, id); changed(); }
          renderSkills();
        } });
    });
    return true;
  }

  /* ═════════ 보스 상자 (토벌에서 이기면 — 결과 화면 전에) ═════════
     경기장 가운데 쿵 → 누르면(클릭 · E · Space) 열림 → 처음 토벌 성공 치장(운영자 보상표 firstClear)이 내 머리로 날아가 씌워진다.
     이미 받았으면 보상 상자 물건만 통통. 상자는 보여 주기만: 치장 받기 · 씌우기는 이긴 순간 settleRaid 가 이미 했다(상자 중에 떠나도 남게, Codex 12/5).
     cos = 이번에 받은 치장(없으면 null). 그동안 토벌 아바타엔 안 보이게 두었다가(S.lootHide) 상자에서 날아와 닿을 때 보인다 */
  function bossChest(fin, cos) {
    var R = S.raid, sc = null, meI = 0;
    try { sc = R.scene(); var me = R.state().players.filter(function (p) { return p.me; })[0]; meI = me ? me.i : 0; } catch (e) { sc = null; }
    if (!sc) { S.lootHide = false; fin(); return; }
    S.loot = DL.Loot.chest({
      scene: sc, cosmetic: cos || null,
      me: function () { return sc.isDisposed ? null : sc.getTransformNodeByName('ch' + meI); },
      onWear: function () { S.lootHide = false; },   // 이어서 loot.js 가 Cosmetics.apply() — 이제 토벌 아바타에도 씌워진다
      onDone: function () { S.loot = null; S.lootHide = false; fin(); }
    });
  }
  // 토벌의 내 아바타도 상태(player.wear)를 따른다 — 판마다(다시 도전 포함) 장면이 새로 생기니 그때그때 찾는다
  // (보스 상자에서 치장이 날아오는 동안만 쉰다 — 상태엔 이미 씌워져 있다)
  if (DL.Cosmetics) DL.Cosmetics.track('raid', function () {
    var R = S.raid; if (!R || S.lootHide) return null;
    var sc = R.scene(), me = R.state().players.filter(function (p) { return p.me; })[0];
    return sc && me ? { scene: sc, root: 'ch' + me.i } : null;
  });

  /* ═════════ 5. 파티 찾기 (보스 포털) — 기본 봇, 진짜 사람은 DL.RaidNet(D단계)이 있을 때 ═════════ */
  var party = PARTY.slice();
  function stepParty() {
    return [{
      label: '파티 채우기', nextLabel: '입장',
      run: function (seq) {
        var g = hub.places.gate; if (g && PRESENT) hub.teleport(g.x, g.z);
        overlay('party', '<div class="d-party d-card"><div class="d-eyebrow">월드 보스 토벌 · 4명</div><h2>' + esc(M.island.month) + ' 월드 보스 <em>「' + esc(M.island.boss) + '」</em> 파티 찾기</h2>' +
          '<div class="d-slots4" data-slots>' + [0, 1, 2, 3].map(function (i) { return '<div class="d-ps' + (i ? ' wait' : ' me') + '" data-ps="' + i + '">' + (i ? '<i class="spin"></i><span>찾는 중…</span>' : psHTML(ME().name, ME().color, M.level, '나')) + '</div>'; }).join('') + '</div>' +
          '<p class="d-pnote">비슷한 레벨끼리 자동으로 모여요 · 빈자리는 도로랜드 친구(봇)가 채워요 · 섬 전체 HP 를 같이 깎아요</p>' +
          '<div class="d-prow"><button type="button" class="d-btn" data-pleave>섬으로</button><button type="button" class="d-btn main" data-enter disabled>입장!</button></div></div>');
        var btn = $('[data-enter]', ov);
        // 입장: 진짜 파티의 파티장이면 시작을 보내고(모두 onStart 로 같이 들어감), 아니면 봇 파티로 바로
        btn.onclick = function () { if (S.lobby && S.lobby.enter && S.lobby.enter()) { btn.disabled = true; return; } advance(); };
        S.netStart = null;
        $('[data-pleave]', ov).onclick = function () { goStep(islandStep()); };
        party = PARTY.slice();
        function fill(list) {
          list.forEach(function (p, i) { var el = $('[data-ps="' + (i + 1) + '"]', ov); if (el) { el.className = 'd-ps in' + (p.bot === false ? ' real' : ''); el.innerHTML = psHTML(p.name, p.color, p.level, p.bot === false ? '친구' : ''); } });
        }
        // 진짜 사람 파티(D단계): raid-net.js 가 있으면 파티 찾기 판을 거기에 맡긴다 — 모자란 자리는 봇으로 채워 돌려준다
        if (DL.RaidNet && DL.RaidNet.lobby) {
          try {
            S.lobby = DL.RaidNet.lobby($('[data-slots]', ov), {
              me: { name: ME().name, color: ME().color, level: M.level, skills: raidSkills() }, bots: PARTY.slice(), boss: M.island.boss,
              onParty: function (list) { party = (list || []).slice(0, 3); fill(party); },
              onReady: function (list) { if (list) party = list.slice(0, 3); fill(party); btn.disabled = false; btn.focus(); $('.d-pnote', ov).textContent = '파티 완성! 입장하면 바로 토벌이 시작돼요'; },
              onWait: function (text) { btn.disabled = true; $('.d-pnote', ov).textContent = text; },
              onStart: function (m) { S.netStart = m; advance(); }   // 파티장이 입장 → 파티 모두 같은 판으로
            });
            return new Promise(function () {});
          } catch (e) { console.warn('[RaidFlow] 진짜 파티를 못 열어 봇으로 채워요', e); S.lobby = null; }
        }
        return seq.wait(700).then(function step(i) {
          i = i || 0; if (i >= PARTY.length) return;
          var p = PARTY[i], el = $('[data-ps="' + (i + 1) + '"]', ov); if (!el) return;
          el.className = 'd-ps in'; el.innerHTML = psHTML(p.name, p.color, p.level); sfx.pop();
          return seq.wait(650).then(function () { return step(i + 1); });
        }).then(function () {
          fill(PARTY);
          btn.disabled = false; btn.focus(); $('.d-pnote', ov).textContent = '파티 완성! 입장하면 바로 토벌이 시작돼요';
        });
      },
      skip: function (seq) { if (S.lobby) { advance(); return; } seq.ff(); },
      auto: false
    }];
  }
  // 토벌에 들고 가는 스킬 = 단축키 칸에 끼운 넷(도감에서 고른 것). 판 체력 어림(raid-core runHp)도 이 넷으로
  function raidSkills() { var o = {}; SLOTS.forEach(function (c) { var id = M.loadout[c], st = id && M.skills[id]; if (st && st.level > 0) o[id] = { level: st.level }; }); return o; }
  function psHTML(name, color, lv, tag) { return '<div class="d-pav" style="--pc:' + color + '"><i></i></div><b>' + esc(name) + '</b><span>Lv' + lv + '</span>' + (tag ? '<em>' + tag + '</em>' : ''); }

  /* ═════════ 6. 토벌 ═════════ */
  function stepRaid() {
    var resolveRaid = null, settled = false;
    // 정산은 판이 끝난 그 순간 한 번(결과 · 섬 HP · 셀 · 우편함 · 칭호 · 처음 토벌 치장과 씌우기). 상자 · 결과 화면은 그다음 보여 주기만이라
    // 그사이 화면을 떠나도 이긴 결과가 사라지지 않는다(Codex 12/5). 판이 살아 있을 때만 불린다(끝나기 전 처음부터 · 섬 떠나기면 판째로 버려짐, 검수 12/5 #4).
    // chest = 보스 상자를 보여 줄 판 → 처음 토벌 치장은 상자에서(인벤토리에 바로 · 씌움), 아니면 applyRaid 가 우편함 편지로. 돌려주는 값 = 상자에서 날릴 치장
    function settleRaid(res, chest) {
      if (settled) return null; settled = true;
      var cos = null;
      M.raid = Object.assign({}, FAKE_RAID, res || {}, { real: !!res }); M.applied = false;
      if (chest && res && res.cleared && DL.Cosmetics) {
        S.lootHide = true;   // 씌우기는 지금 상태에 — 토벌 아바타엔 상자에서 날아와 닿을 때 보인다(bossChest)
        DL.update(function (s) { cos = DL.Cosmetics.grantFirstClear(s.player, 'chest'); if (cos) DL.Cosmetics.setWear(s.player, cos.id); });
        if (!cos) S.lootHide = false;
      }
      applyRaid();
      return cos;
    }
    function end(seq) { if (!resolveRaid || (seq && seq.stale)) return; var r = resolveRaid; resolveRaid = null; r(); }
    return [{
      label: '토벌 넘기기',
      run: function (seq) {
        overlay('raid', '<div class="d-raid" data-raid></div>', true);
        return new Promise(function (resolve) {
          resolveRaid = resolve;
          var box = $('[data-raid]', ov);
          var skills = raidSkills();
          // 진짜 파티(raid-net.js): 파티장 = 진짜 규칙 + 친구 명령 · 친구 = 파티장 판을 받아 그림. 자리표(roster)가 파티 · 씨앗을 정한다
          var start = S.netStart; S.netStart = null;
          var net = S.raidNet = start && DL.RaidNet ? DL.RaidNet.adapter(start, {
            onEnded: function (m) { DL.RaidNet.endedCard(box, function () { goStep(islandStep()); }, m); },   // 파티장이 나감 · 내 연결이 끊김
            onLeft: function (name) { DL.RaidNet.toast(box, name + ' 나갔어요 — 그 자리는 봇이 이어 싸워요'); }
          }) : null;
          S.raid = DL.Raid.mount(box, {
            net: net || undefined, seed: start ? start.seed : undefined,
            player: { name: ME().name, color: ME().color, level: M.level, skills: skills }, party: party.slice(),
            loadout: Object.assign({}, M.loadout),   // 섬에서 도감으로 고른 단축키 그대로(싸우는 동안은 안 바뀜)
            world: { bossName: M.island.boss, hpMax: M.island.hpMax, hpLeft: M.island.hpLeft },
            onEnd: function (res) {
              if (net && net.role === 'host') DL.RaidNet.finish();
              if (seq.stale) return;
              // 이겼으면 결과 화면 전에 경기장 가운데 보스 상자(loot.js) — 토벌 화면이 보일 때만(운영자 화면 등 뒤에서 끝나면 바로 결과, 첫 치장은 우편함으로)
              var chest = !!(res && res.cleared && DL.Loot && onIsland());
              var cos = settleRaid(res, chest);
              var fin = function () { later(seq, function () { end(seq); }, 300); };
              if (chest) bossChest(fin, cos); else fin();
            },
            onQuit: function () { goStep(islandStep()); }, quitLabel: '섬으로', autostart: true,
            resultCard: false   // 결과는 7단계 화면이 보여 준다(토벌 안 결과 카드가 잠깐 떴다 사라지지 않게)
          });
        });
      },
      // N: 보스 등장 오프닝 중이면 오프닝만 넘기고(싸움을 보여 줄 수 있게), 싸우는 중이면 토벌째로 넘긴다
      skip: function () {
        if (S.loot) { S.loot.finish(); return; }   // 보스 상자: 바로 열고(치장도 씌우고) 결과로
        if (S.raid && S.raid.inIntro && S.raid.inIntro()) { S.raid.skipIntro(); return; }
        // 진짜 파티: 판을 지우고 가짜 결과를 만들면 파티를 떠나 친구는 '파티장이 나갔어요'가 된다(Codex G #3) →
        // 파티장은 진짜 넘기기(남은 체력을 깎고 끝은 판이 내서 친구에게도 감), 친구는 아무것도 안 함(넘기기는 파티장만)
        if (S.raid && S.raidNet) { if (S.raidNet.role === 'host') S.raid.skip(); return; }
        if (S.raid) { try { S.raid.destroy(); } catch (e) { /* */ } S.raid = null; } settleRaid(null, false); end(S.seq);
      },
      auto: true
    }];
  }

  /* ═════════ 7. 결과 → 앱 그릇(셀 · 우편함 · 랭킹 · 칭호) ═════════ */
  // 정산 한 곳(한 판에 한 번 — M.applied). 결과 화면이 보여 줄 앞 값(섬 HP · 순위 · 레벨)과 받은 것을 S.shown 에 떠 둔다
  function applyRaid() {
    if (M.applied) return null; M.applied = true;
    var before = { hp: M.island.hpLeft, rank: myRank().rank, lv: M.level, exp: M.exp };
    var r = M.raid || FAKE_RAID, R = DL.data.raid, out = { cells: R.cellsPerRaid, title: null };
    DL.update(function (s) {
      var w = s.worldBoss, p = s.player;
      w.hpLeft = Math.max(0, w.hpLeft - (r.partyDamage || 0));
      p.raid.myMonth += r.damage || 0;
      p.raid.runs += 1;
      p.exp += 0.55; if (p.exp >= 1) { p.level += 1; p.exp -= 1; }
      p.cells += R.cellsPerRaid;
      // 처음 토벌 성공 치장: 보스 상자에서 못 열었으면(토벌이 화면 뒤에서 끝남) 우편함 편지로 — 한 아이에 한 번(cosmetics.js)
      if (r.real && r.cleared && DL.Cosmetics) DL.Cosmetics.grantFirstClear(p, 'mail');
      p.mail.unshift({ id: 'm-raid-' + p.raid.runs, from: '도로랜드 운영실', title: '「' + w.boss + '」 토벌 보상 상자', body: '내 딜 ' + fmt(r.damage || 0) + ' · 파티 딜 ' + fmt(r.partyDamage || 0) + ' · ' + Math.round(r.seconds || 0) + '초. 섬 전체 HP 를 같이 깎아 줘서 고마워요!',
        items: R.items.map(function (it) { return { id: it.id, name: it.name, n: it.n }; }), cells: 0, read: false, claimed: false, at: w.month + ' ' + (31 - w.days) + '일' });
    });
    out.title = checkTitles();
    syncMonth();   // 이번 판으로 섬 전체 HP 가 0 이 되면 이달 토벌 완료 · 순위 정산(우편함)
    S.shown = { before: before, got: out };
    return out;
  }
  // 이달 상태 규칙 한 곳: 섬 전체 HP 0 = 완료, 완료면 한 번 정산(순위 보상 편지 · 칭호). 결과 적용 · 운영자 저장(ops 이벤트) · 처음부터(state '*') 모두 여기로 (검수 G #8)
  var syncing = false;
  function syncMonth() {
    var w = ST().worldBoss; if (!w || syncing || S.month) return;
    syncing = true;
    try {
      if (w.hpLeft <= 0 && !w.done) { w.hpLeft = 0; w.done = true; }
      if (w.done && P().raid.monthDone !== w.month) finishMonth();
    } finally { syncing = false; }
  }
  // 칭호 목표 수 = 보상표(DL.data.raid.titles)의 goal — 운영자 화면이 바꾸면 바로
  function goalOf(id) { var t = DL.data.raid.titles.filter(function (x) { return x.id === id; })[0]; return Math.max(1, (t && +t.goal) || 1); }
  // 칭호북(T): 조건을 채운 토벌 칭호를 넣는다 — 새로 받은 첫 칭호를 돌려준다
  function checkTitles(extra) {
    var got = null, p = P(), dash = M.skills.dash.level;
    var have = { 'first-raid': p.raid.runs >= goalOf('first-raid'), 'dash-5': dash >= goalOf('dash-5'), 'raid-5': p.raid.runs >= goalOf('raid-5') };
    (extra || []).forEach(function (id) { have[id] = true; });
    DL.data.raid.titles.forEach(function (t) {
      if (have[t.id] && p.titles.indexOf(t.id) < 0) { p.titles.push(t.id); if (!got) got = t; }
    });
    if (got) changed();
    return got;
  }
  function titleProgress(id) {
    var p = P();
    if (id === 'first-raid') return Math.min(goalOf(id), p.raid.runs);
    if (id === 'dash-5') return Math.min(goalOf(id), M.skills.dash.level);
    if (id === 'raid-5') return Math.min(goalOf(id), p.raid.runs);
    return p.titles.indexOf(id) >= 0 ? 1 : 0;
  }
  function stepResult() {
    return [{
      label: '결과 넘기기', nextLabel: '섬으로',
      run: function (seq) {
        applyRaid();   // 보통은 토벌이 끝난 순간 이미 했다(settleRaid) — 발표자가 결과로 바로 건너뛰면 여기서
        var sh = S.shown || { before: { hp: M.island.hpLeft, rank: myRank().rank, lv: M.level, exp: M.exp }, got: { cells: 0, title: null } };   // 이미 보여 준 판이면 바뀐 것 없음
        S.shown = null;
        var r = M.raid || FAKE_RAID, hp0 = sh.before.hp, rank0 = sh.before.rank, lv0 = sh.before.lv, exp0 = sh.before.exp, got = sh.got;
        var hp1 = M.island.hpLeft, rank1 = myRank().rank, lv1 = M.level, exp1 = M.exp;
        var dm0 = dmgOf('dash', lv0), dm1 = dmgOf('dash', lv1), up = dm0 ? Math.round((dm1 / dm0 - 1) * 100) : 0, h0 = hpOf(lv0), h1 = hpOf(lv1);
        var items = DL.data.raid.items.map(function (it) { return '<span>' + esc(it.name) + ' ×' + it.n + '</span>'; }).join('');
        overlay('result', '<div class="d-result d-card"><div class="d-eyebrow">' + (r.cleared === false ? '토벌 끝!' : '토벌 성공!') + ' · ' + Math.round(r.seconds || 0) + '초</div><h2>「' + esc(M.island.boss) + '」 토벌 결과</h2>' +
          '<div class="d-rrow"><div class="d-rstat main"><span>내 딜</span><b data-rd>0</b></div><div class="d-rstat"><span>파티 딜</span><b data-rp>0</b></div></div>' +
          '<div class="d-rblock" data-rb1><div class="d-rlab">섬 전체 HP <em data-rminus></em></div><div class="d-bar boss big"><i data-rhp style="width:' + (hp0 / M.island.hpMax * 100) + '%"></i><span data-rhpt>' + fmt(hp0) + '</span></div></div>' +
          '<div class="d-rgrid"><div class="d-rblock" data-rb2><div class="d-rlab">이달 내 딜 순위</div><div class="d-rank"><b data-rk>' + rank0 + '위</b><em data-rkup></em></div></div>' +
          '<div class="d-rblock" data-rb3><div class="d-rlab">경험치 <b data-rlv>Lv' + lv0 + '</b></div><div class="d-bar xp big"><i data-rxp style="width:' + Math.round(exp0 * 100) + '%"></i></div></div></div>' +
          '<div class="d-lvup" data-lvup hidden><div class="d-lvup-t">레벨 업! <b>Lv' + lv0 + ' → Lv' + lv1 + '</b></div><div class="d-lvup-s"><span>스킬 체급 <b>+' + up + '%</b><small>물살 돌진 ' + fmt(dm0) + ' → ' + fmt(dm1) + '</small></span><span>체력 <b>+' + fmt(h1 - h0) + '</b><small>' + fmt(h0) + ' → ' + fmt(h1) + '</small></span></div></div>' +
          '<div class="d-rewards" data-rew hidden><span class="c" data-rcell>셀 +' + got.cells + '</span><span class="m">우편함 · 보상 상자</span>' + items + (got.title ? '<span class="t">칭호 「' + esc(got.title.name) + '」</span>' : '') + '</div>' +
          '<button type="button" class="d-btn main" data-rgo hidden>섬으로 돌아가기</button></div>');
        var qq = function (s) { return $(s, ov); };
        return seq.wait(300)
          .then(function () { return seq.tween(1000, function (k) { qq('[data-rd]').textContent = fmt((r.damage || 0) * k); qq('[data-rp]').textContent = fmt((r.partyDamage || 0) * k); if (k < 1) sfx.tick(); }); })
          .then(function () { qq('[data-rb1]').classList.add('on'); qq('[data-rminus]').textContent = '− ' + fmt(hp0 - hp1); return seq.wait(300); })
          .then(function () { return seq.tween(1400, function (k) { var v = hp0 + (hp1 - hp0) * k; qq('[data-rhp]').style.width = (v / M.island.hpMax * 100) + '%'; qq('[data-rhpt]').textContent = fmt(v); }); })
          .then(function () { renderMe(); qq('[data-rb2]').classList.add('on'); return seq.wait(300); })
          .then(function () { var last = rank0; return seq.tween(900, function (k) { var v = Math.round(rank0 + (rank1 - rank0) * k); if (v !== last) { last = v; sfx.tick(); } qq('[data-rk]').textContent = v + '위'; }); })
          .then(function () { if (rank1 < rank0) { qq('[data-rkup]').textContent = '▲' + (rank0 - rank1); sfx.pop(); } qq('[data-rb3]').classList.add('on'); return seq.wait(300); })
          .then(function () {
            if (lv1 > lv0) return seq.tween(800, function (k) { qq('[data-rxp]').style.width = (exp0 + (1 - exp0) * k) * 100 + '%'; })
              .then(function () { qq('[data-rlv]').textContent = 'Lv' + lv1; qq('[data-rxp]').style.width = '0%'; sfx.lvl(); qq('[data-lvup]').hidden = false; return seq.tween(500, function (k) { qq('[data-rxp]').style.width = exp1 * k * 100 + '%'; }); });
            return seq.tween(800, function (k) { qq('[data-rxp]').style.width = (exp0 + (exp1 - exp0) * k) * 100 + '%'; });
          })
          .then(function () { return seq.wait(700); })
          .then(function () { qq('[data-rew]').hidden = false; sfx.fan(); renderMe(); var b = qq('[data-rgo]'); b.hidden = false; b.onclick = function () { advance(); }; b.focus(); });
      },
      auto: false
    }, {
      label: '한 달 뒤',
      run: function () {
        ov.innerHTML = ''; ov.className = 'd-ov'; document.body.classList.remove('rl-full'); hud.hidden = false; hub.setInput(true); hub.pause(false); renderMe(); renderSkills();
        var g = hub.places.gate; if (g) hub.teleport(g.x - 1.5, g.z - 2.5);
        hint('<b>Lv' + M.level + '</b> 이 됐어요! 보상은 <b>우편함</b>에 · 셀 +' + DL.data.raid.cellsPerRaid + '<br>전광판의 <b>섬 전체 HP</b>가 줄고 내 순위가 올랐어요<br>이렇게 한 달 동안 여러 번 토벌해요');
        if (PRESENT) { var mb = $('[data-month]', root); mb.hidden = false; mb.onclick = function () { advance(); }; }
        setTimeout(function () { if (hub.ready()) hub.say('me', '레벨 ' + M.level + '!', 2000); }, 300);
        return new Promise(function () {});
      },
      skip: function () { advance(); }
    }];
  }

  /* ═════════ 8. 한 달 뒤 → 토벌 완료 · 순위 보상(우편함 · 칭호) · 다음 달 예고 ═════════ */
  function finishMonth() {
    var me = myRank(), tier = tierOfRank(me.rank), R = DL.data.raid, w = M.island, got = null;
    if (P().raid.monthDone === w.month) return null;
    DL.update(function (s) {
      s.player.raid.monthDone = w.month;
      s.player.mail.unshift({ id: 'm-month-' + w.month, from: '도로랜드 운영실', title: w.month + ' 「' + w.boss + '」 딜 순위 보상 · ' + me.rank + '위', body: '섬의 모두가 ' + w.month + ' 월드 보스를 토벌했어요! 이달 딜 순위 ' + me.rank + '위 — ' + tier.name + ' 보상이에요.',
        items: [{ id: 'tier-' + tier.id, name: tier.item, n: 1 }].concat(tier.id !== 'all' ? [{ id: 'box', name: R.tiers[R.tiers.length - 1].item, n: 1 }] : []), cells: R.monthCells, read: false, claimed: false, at: w.month + ' 31일' });
    });
    if (tier.title) got = checkTitles([tier.title]);
    return got;
  }
  // 다음 달로 넘어가는 연출(영균 12/14 '눈만 오고 장난하냐 → 섬 전체가 움직이게'): ms 동안
  //   ① 카메라가 롤러코스터 보스 구역 위로 높이 올라 넓게 → ② 이번 달 이상 현상(보라 소용돌이 · 먹구름)이 흩어져 사라짐 →
  //   ③ 카메라가 관람차(섬 지도 '관람차' 챕터 4 — 언덕 위 태양광 관람차, 자료/도로랜드-섬-지도-2026-10-19.md)로 미끄러져 감 →
  //   ④ 관람차 둘레에 다음 달 보스의 어두운 소용돌이가 자라남 · 그동안 하늘 · 빛 · 땅이 겨울로(눈 · 차가운 빛 · 하얀 땅)
  // 계절은 눈 · 색만(회사 CH.5 겨울 캠프의 장소 · 이야기는 쓰지 않는다 — CLAUDE.md 11/9 계절 메모).
  // 이 단계에서만: 원래 값은 S.winter 에 두고 unWinter(clearStage)가 되돌린다(평소 섬은 그대로)
  function winter(seq, ms) {
    var W = DL.World, sc = W && W.scene && W.scene(); if (!sc || S.winter) return Promise.resolve();
    var B = BABYLON, C3 = B.Color3, V3 = B.Vector3, WH = new C3(0.93, 0.96, 1), cam = sc.activeCamera;
    var hemi = sc.getLightByName('hemi'), sun = sc.getLightByName('sun');
    var mats = sc.materials.filter(function (m) { return m.diffuseColor || m.albedoColor; }).map(function (m) {
      var k = m.diffuseColor ? 'diffuseColor' : 'albedoColor';
      return { m: m, k: k, c: m[k].clone(), e: m.emissiveColor ? m.emissiveColor.clone() : null, tex: !!(m.diffuseTexture || m.albedoTexture) };
    });
    var W0 = S.winter = { mats: mats, fog: sc.fogColor.clone(), dens: sc.fogDensity, hemi: hemi && hemi.diffuse.clone(), hemiG: hemi && hemi.groundColor && hemi.groundColor.clone(), sun: sun && sun.intensity,
      cam: cam && { r: cam.radius, b: cam.beta, a: cam.alpha, ru: cam.upperRadiusLimit, bl: cam.lowerBetaLimit }, ps: null, sky: [], sw: null, swMats: [] };
    // 화면 전체 색: 후처리 색 곡선으로 채도를 빼고 푸르게 · 밝게(땅 · 풀이 그림(텍스처)이라 재질 색만으론 하얗게 안 된다)
    var pipe = (sc.postProcessRenderPipelineManager.supportedPipelines || [])[0], ipp = pipe && pipe.imageProcessing, cur = new B.ColorCurves();
    if (ipp) { W0.ipp = { p: ipp, on: ipp.colorCurvesEnabled, c: ipp.colorCurves }; ipp.colorCurves = cur; ipp.colorCurvesEnabled = true; cur.globalHue = 210; }
    // 눈: 섬 가운데 위 넓은 상자에서 떨어지는 흰 점(카메라가 움직여도 보이게 넓게)
    var tex = new B.DynamicTexture('snowDot', 32, sc, false), cx = tex.getContext();
    var g = cx.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = g; cx.fillRect(0, 0, 32, 32); tex.update(); tex.hasAlpha = true;
    var ps = W0.ps = new B.ParticleSystem('snow', 9000, sc); ps.particleTexture = tex;
    ps.emitter = new V3(0, 46, 0); ps.minEmitBox = new V3(-95, 0, -95); ps.maxEmitBox = new V3(95, 10, 95);
    ps.direction1 = new V3(-1.5, -8, -0.5); ps.direction2 = new V3(1.5, -11, 0.5); ps.minEmitPower = 1; ps.maxEmitPower = 1.4; ps.gravity = new V3(0, -1, 0);
    ps.minSize = 0.35; ps.maxSize = 0.8; ps.minLifeTime = 5; ps.maxLifeTime = 7; ps.emitRate = 0; ps.color1 = new B.Color4(1, 1, 1, 0.95); ps.color2 = new B.Color4(0.9, 0.95, 1, 0.8); ps.colorDead = new B.Color4(1, 1, 1, 0);
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; ps.preWarmCycles = 60; ps.preWarmStepOffset = 5; ps.start();
    var FOG = C3.FromHexString('#cfdff0'), SKYL = C3.FromHexString('#dfe9ff');
    // 자리: 이번 달 보스 구역(롤러코스터 나무 터널) · 관람차
    var zone = hub.places.zone || { x: 0, z: 0 }, wheelN = sc.getTransformNodeByName('wheel'), wp = wheelN ? wheelN.position : new V3(0, 0, 0);
    var bossSky = sc.getTransformNodeByName('boss-sky'), peek = sc.getTransformNodeByName('boss-peek-root');
    if (bossSky) W0.sky = bossSky.getChildMeshes().map(function (m) { return { m: m, v: m.visibility }; });
    if (peek) W0.sky = W0.sky.concat(peek.getChildMeshes().map(function (m) { return { m: m, v: m.visibility }; }));   // 고개 내미는 롤롤이도 함께 사라진다
    // 땅에 내려앉는 눈: 섬 안쪽 평지(높이 0)를 덮는 하얀 판 — 풀 · 길 그림(텍스처)은 재질 색으로 안 하얘지므로
    var R0 = (DL.ISLAND && DL.ISLAND.size && DL.ISLAND.size.radius) || 58;
    var snowM = new B.StandardMaterial('winter-snow-m', sc); snowM.disableLighting = true; snowM.emissiveColor = new C3(0.95, 0.97, 1); snowM.alpha = 0; snowM.backFaceCulling = false;
    var snowD = W0.snow = B.MeshBuilder.CreateDisc('winter-snow', { radius: R0 - 6, tessellation: 96 }, sc); snowD.rotation.x = Math.PI / 2; snowD.position.y = 0.05; snowD.material = snowM; snowD.isPickable = false; W0.snowM = snowM;
    // 다음 달 소용돌이: 이번 달 것을 본떠 관람차 둘레에 — 자기 재질(어두운 보라)로, 0 에서 자라난다
    var sw = null, swSpin = [];
    if (bossSky && wheelN) {
      sw = W0.sw = bossSky.instantiateHierarchy(null, { doNotInstantiate: true }, function (src, cl) {
        cl.name = 'next-' + src.name;
        if (cl.material) {
          var mm = cl.material.clone('next-' + cl.material.name); W0.swMats.push(mm); cl.material = mm;
          if (/vortex/.test(src.name)) { mm.emissiveTexture = null; mm.diffuseColor = new C3(0.5, 0.2, 0.85); mm.emissiveColor = new C3(0.25, 0.05, 0.45); mm.alpha = 0.9; swSpin.push(cl); }
          else if (/glow/.test(src.name)) { mm.emissiveColor = C3.FromHexString('#7a4ec2'); }
          else if (mm.emissiveColor) { mm.emissiveColor = mm.emissiveColor.scale(0.5); swSpin.push(cl); }
        }
      });
      sw.position.set(wp.x, wp.y, wp.z); sw.scaling.setAll(0.001);
    }
    // 카메라: 나를 안 따라가게(free) 두고 보는 자리 · 거리 · 높이를 직접 옮긴다
    if (W.view) W.view.follow('free');
    if (cam) { cam.upperRadiusLimit = Math.max(cam.upperRadiusLimit || 0, 110); cam.lowerBetaLimit = Math.min(cam.lowerBetaLimit || 0, 0.4); }
    var t0 = cam && cam.target ? cam.target.clone() : new V3(0, 0, 0), r0 = cam && cam.radius, b0 = cam && cam.beta, a0 = cam && cam.alpha;
    var P1 = new V3(zone.x, 4, zone.z), P2 = new V3(wp.x, wp.y + 20, wp.z), cap = $('.d-wcap', ov);
    function sm(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
    return seq.tween(ms, function (k) {
      var w = sm((k - 0.05) / 0.95);                       // 겨울: 처음부터 끝까지 서서히
      var c1 = sm(k / 0.3), c2 = sm((k - 0.42) / 0.36);     // 카메라: ① 보스 구역 위로 높이 → ③ 관람차로
      if (cam) {
        var tg = V3.Lerp(V3.Lerp(t0, P1, c1), P2, c2); cam.target.copyFrom(tg);
        cam.radius = r0 + (88 - r0) * c1 + (80 - 88) * c2;
        cam.beta = b0 + (0.86 - b0) * c1 + (0.98 - 0.86) * c2;
        cam.alpha = a0 + 0.35 * c2;
      }
      var fade = sm((k - 0.25) / 0.2);                      // ② 이번 달 이상 현상이 흩어진다
      W0.sky.forEach(function (o) { o.m.visibility = o.v * (1 - fade); });
      if (sw) {                                              // ④ 다음 달 소용돌이가 자란다
        var gr = sm((k - 0.55) / 0.4); sw.scaling.setAll(0.001 + 0.8 * gr);
        swSpin.forEach(function (m, i) { m.rotation.y += (i % 2 ? -0.03 : 0.04); });
      }
      mats.forEach(function (o) {
        C3.LerpToRef(o.c, WH, w * 0.62, o.m[o.k]);
        if (o.e) C3.LerpToRef(o.e, o.tex ? new C3(0.6, 0.64, 0.72) : new C3(0.34, 0.37, 0.44), w * (o.tex ? 0.85 : 0.7), o.m.emissiveColor);   // 그림(텍스처) 땅 · 풀은 더 하얗게
      });
      C3.LerpToRef(W0.fog, FOG, w, sc.fogColor); sc.fogDensity = W0.dens * (1 - 0.3 * w);
      if (hemi) C3.LerpToRef(W0.hemi, SKYL, w, hemi.diffuse);
      if (sun) sun.intensity = W0.sun * (1 - 0.25 * w);
      if (ipp) { cur.globalSaturation = -38 * w; cur.globalDensity = 24 * w; cur.globalExposure = 22 * w; }
      snowM.alpha = 0.62 * w;
      ps.emitRate = 1600 * Math.min(1, k * 2.5);
      if (cap) cap.style.opacity = String(sm((k - 0.78) / 0.12));
    });
  }
  function unWinter() {
    var W0 = S.winter; if (!W0) return; S.winter = null;
    var sc = DL.World.scene(), cam = sc && sc.activeCamera, hemi = sc && sc.getLightByName('hemi'), sun = sc && sc.getLightByName('sun');
    W0.mats.forEach(function (o) { o.m[o.k].copyFrom(o.c); if (o.e) o.m.emissiveColor.copyFrom(o.e); });
    if (sc) { sc.fogColor.copyFrom(W0.fog); sc.fogDensity = W0.dens; }
    if (hemi && W0.hemi) hemi.diffuse.copyFrom(W0.hemi); if (sun && W0.sun != null) sun.intensity = W0.sun;
    if (cam && W0.cam) { cam.radius = W0.cam.r; cam.beta = W0.cam.b; cam.alpha = W0.cam.a; cam.upperRadiusLimit = W0.cam.ru; cam.lowerBetaLimit = W0.cam.bl; }
    if (DL.World.view) { DL.World.view.follow('auto'); DL.World.view.center(); }
    W0.sky.forEach(function (o) { o.m.visibility = o.v; });
    if (W0.sw) W0.sw.dispose(false, false); W0.swMats.forEach(function (m) { m.dispose(false, false); });
    if (W0.snow) W0.snow.dispose(); if (W0.snowM) W0.snowM.dispose();
    if (W0.ps) { var t = W0.ps.particleTexture; W0.ps.dispose(); if (t) t.dispose(); }
    if (W0.ipp) { W0.ipp.p.colorCurves = W0.ipp.c; W0.ipp.p.colorCurvesEnabled = W0.ipp.on; }
  }
  function stepMonth() {
    return [{
      label: '넘기기', nextLabel: '순위 보상',
      run: function (seq) {
        var p = hub.places.sign; if (p) hub.teleport(p.x, p.z - 3); hud.classList.add('final');
        // 영균 12/14: '한 달 동안 모두가 깎아'가 자연스럽게 — 날짜가 흐르는 동안 여러 파티의 토벌 성공이 차례로 올라오고(피드) · 이달 판 수가 오르고 · 섬 HP 가 계단처럼 준다
        overlay('month', '<div class="d-month-card d-card" data-mc><div class="d-mtop"><div class="d-cal"><span>' + esc(M.island.month) + '</span><b data-day>13</b></div>' +
          '<div class="d-runs"><span>이번 달 토벌</span><div><b data-runs>212</b>판</div><small>섬의 모두가 함께 깎는 중</small></div></div>' +
          '<p data-mt>한 달 뒤… 섬의 모두가 ' + esc(M.island.boss) + '를 토벌했어요</p><ul class="d-feed" data-feed></ul>' +
          '<div class="d-bar boss big"><i data-mhp style="width:' + (M.island.hpLeft / M.island.hpMax * 100) + '%"></i><span data-mhpt>' + fmt(M.island.hpLeft) + '</span></div>' + contHTML('순위 보상 보기') + '</div>');
        wireCont();
        hub.setInput(false);
        S.month = true;
        var hp0 = M.island.hpLeft, d0 = M.island.days, s0 = M.scale;
        var FEED = [['하린', 31], ['서준', 28], ['유나', 24], ['도하', 33], ['채원', 29], ['시우', 26], ['민서', 35], ['하준', 27], ['예린', 30], ['도윤', 32]], NF = FEED.length, shown = 0;
        var feed = $('[data-feed]', ov);
        return seq.tween(4400, function (k) {
            $('[data-day]', ov).textContent = Math.round(13 + (31 - 13) * k);
            $('[data-runs]', ov).textContent = fmt(Math.round(212 + (1284 - 212) * k));
            var q = k * NF, want = Math.min(NF, Math.floor(q) + 1);
            while (shown < want) {
              var f = FEED[shown++], li = document.createElement('li');
              li.innerHTML = '<b>' + f[0] + ' 파티</b><span>토벌 성공</span><em>−' + f[1] + '만</em>';
              feed.insertBefore(li, feed.firstChild);
              while (feed.children.length > 4) feed.removeChild(feed.lastChild);
            }
            var frac = Math.min(NF, Math.floor(q) + Math.min(1, (q % 1) * 3)) / NF;   // 피드 하나마다 빠르게 줄고 잠깐 멈춘다
            M.island.hpLeft = hp0 * (1 - frac); M.island.days = Math.max(0, Math.round(d0 * (1 - k))); M.scale = s0 + 0.5 * k;
            $('[data-mhp]', ov).style.width = (M.island.hpLeft / M.island.hpMax * 100) + '%'; $('[data-mhpt]', ov).textContent = fmt(M.island.hpLeft);
            if (Math.random() < 0.3) renderMe();
          })
          .then(function () {
            M.island.hpLeft = 0; M.island.days = 0; M.island.done = true; S.month = false; finishMonth(); renderMe(); changed();
            var c = $('[data-mc]', ov); c.classList.add('done');
            $('[data-mt]', ov).innerHTML = '<b class="d-done">토벌 완료!</b><br>섬 전체 HP 0 — ' + esc(M.island.month) + '의 「' + esc(M.island.boss) + '」를 모두 함께 잡았어요';
            sfx.fan(); confetti.start(); hub.fireworks();
            return seq.wait(2400);
          });
      },
      auto: false
    }, {
      label: '넘기기', nextLabel: '다음 달 예고',
      run: function (seq) {
        var rk = ranking(), me = myRank(), tier = tierOfRank(me.rank), T = DL.data.raid.tiers;
        overlay('rank', '<div class="d-rankc d-card"><div class="d-eyebrow">' + esc(M.island.month) + ' 「' + esc(M.island.boss) + '」 딜 순위 보상</div>' +
          '<div class="d-podium">' + [1, 0, 2].map(function (i) { var r = rk[i]; return '<div class="d-pod p' + (i + 1) + '" data-pod><b>' + r.rank + '위</b><span>' + esc(r.name) + '</span><small>' + fmt(r.dmg) + '</small></div>'; }).join('') + '</div>' +
          '<ol class="d-rlist" start="4">' + rk.slice(3, 10).map(function (r) { return '<li class="' + (r.me ? 'me' : '') + '"><b>' + r.rank + '위</b><span>' + esc(r.name) + '</span><small>' + fmt(r.dmg) + '</small></li>'; }).join('') + '</ol>' +
          '<div class="d-rewtab">' + T.map(function (t) { var tt = DL.data.raid.titles.filter(function (x) { return x.id === t.title; })[0]; return '<div class="' + t.id + (t.id === tier.id ? ' mine' : '') + '"><b>' + t.name + '</b>' + (tt ? '칭호 「' + esc(tt.name) + '」 · ' : '참여 보상 · ') + esc(t.item) + '</div>'; }).join('') + '</div>' +
          '<p class="d-myrew">나는 <b>' + me.rank + '위</b> — ' + (tier.id === 'gold' ? '1~3위 보상!' : tier.id === 'silver' ? '4~10위 보상 + 참여 보상을 받아요' : '참여 보상을 받아요') + ' · <b>우편함</b>으로 왔어요</p>' + contHTML('다음 달 예고') + '</div>');
        wireCont();
        sfx.fan(); confetti.start();
        return seq.wait(2000);
      },
      auto: false
    }, {
      label: '넘기기', nextLabel: '한 바퀴 정리',
      run: function (seq) {
        confetti.stop();
        overlay('teaser', '<div class="d-teaser"><div class="d-eyebrow dark">다음 달 월드 보스 예고</div><div class="d-sil" aria-hidden="true"><i></i><i></i><i></i><b></b>' + [0, 1, 2, 3, 4, 5].map(function (k) { var a = k / 6 * Math.PI * 2 + 0.5; return '<s style="left:' + (117 + Math.cos(a) * 118) + 'px;top:' + (102 + Math.sin(a) * 118) + 'px"></s>'; }).join('') + '</div>' +
          '<h2>1월 · <em>???</em></h2><p>관람차 쪽에서 이상한 빛이 새어 나와요…<br>새 미니게임 · 새 스킬 계열 · 새 보스</p>' + contHTML('한 바퀴 정리') + '</div>');
        wireCont();
        return seq.wait(2200).then(function () {   // 예고 카드를 걷고 섬이 겨울로 바뀐다(아래 winter)
          if (seq.stale) return;
          ov.className = 'd-ov on winter'; ov.innerHTML = '<div class="d-wcap" style="opacity:0"><b>1월</b> · 다음 보스는 관람차에서</div>' + contHTML('한 바퀴 정리');
          wireCont();
          return winter(seq, 8000).then(function () { return seq.wait(1500); });
        });
      },
      auto: false
    }, {
      label: '', nextLabel: '',
      run: function () {
        overlay('end', '<div class="d-end d-card"><h2>다시 들어올 이유가 도는 한 바퀴</h2><div class="d-loop">' +
          '<svg viewBox="0 0 400 400" aria-hidden="true"><defs><marker id="ar" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="16" markerHeight="16" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#ff8f5a"/></marker></defs>' +
          [0, 1, 2, 3, 4].map(function (i) { var a0 = (i / 5) * Math.PI * 2 - Math.PI / 2 + 0.36, a1 = ((i + 1) / 5) * Math.PI * 2 - Math.PI / 2 - 0.36, Rr = 150; return '<path d="M' + (200 + Rr * Math.cos(a0)) + ' ' + (200 + Rr * Math.sin(a0)) + ' A' + Rr + ' ' + Rr + ' 0 0 1 ' + (200 + Rr * Math.cos(a1)) + ' ' + (200 + Rr * Math.sin(a1)) + '" fill="none" stroke="#ff8f5a" stroke-width="5" stroke-linecap="round" marker-end="url(#ar)"/>'; }).join('') + '</svg>' +
          [['섬', '돌아다니며 스킬 · 작은 이상 현상 · 친구'], ['미니게임', '기구마다 스킬 계열 열기 · 스킬 레벨 ↑ (이펙트)'], ['월드 보스 토벌', '파티로 여러 번 · 섬 전체 HP 깎기'], ['사람 레벨 ↑', '스킬 체급 · 체력 → 더 어려운 토벌'], ['한 달에 보스 하나', '딜 순위 보상 → 다음 달 새 보스']].map(function (n, i) {
            var a = (i / 5) * Math.PI * 2 - Math.PI / 2; return '<div class="d-node n' + i + '" style="left:' + (50 + 38 * Math.cos(a)) + '%;top:' + (50 + 38 * Math.sin(a)) + '%"><b>' + n[0] + '</b><span>' + n[1] + '</span></div>';
          }).join('') + '<div class="d-loop-c">혼자 · 짝 · 파티<br><b>섬 하나에 모두</b></div></div>' +
          '<div class="d-prow"><button type="button" class="d-btn" data-back>섬으로</button><button type="button" class="d-btn" data-again>처음부터</button></div></div>');
        $('[data-again]', ov).onclick = function () { reset(); };
        $('[data-back]', ov).onclick = function () { goStep(islandStep()); };
        return Promise.resolve();
      },
      auto: false
    }];
  }

  // 카드 안 '다음' 단추: 연출 중이면 연출을 끝까지 보여 주고(N 과 같다), 끝났으면 다음 장면으로
  function contHTML(label) { return '<div class="d-prow"><button type="button" class="d-btn main" data-cont>' + esc(label) + ' ▶</button></div>'; }
  function wireCont() { var b = $('[data-cont]', ov); if (b) b.onclick = function () { next(); }; }

  var STEPS = { 2: stepIsland, 3: stepCoaster, 4: stepTry, 5: stepParty, 6: stepRaid, 7: stepResult, 8: stepMonth };

  /* ═════════ 전광판 = 이번 달 토벌 (앱 패널 'raid' — ui.js 가 그린다) ═════════ */
  function openBoard() {
    if (!UI()) return;
    var top = UI().panelOpen && UI().panelOpen();
    if (top === 'raid') { UI().closePanels(); return; }
    if (hub && hub.controls) hub.controls.clear();
    UI().openPanel('raid');
  }

  /* ═════════ 종이 꽃가루 ═════════ */
  var confetti = (function () {
    var cv = $('[data-confetti]', root), cx = cv.getContext('2d'), bits = [], on = false, raf = 0, until = 0;
    function frame() {
      var w = cv.width = innerWidth, h = cv.height = innerHeight; cx.clearRect(0, 0, w, h);
      if (on && performance.now() < until) for (var i = 0; i < 4; i++) bits.push({ x: Math.random() * w, y: -10, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, r: Math.random() * 6, c: ['#ff8fb1', '#ffd25a', '#7fe0ff', '#b8a4ff', '#7dffa8'][i % 5], s: 6 + Math.random() * 6 });
      bits = bits.filter(function (b) { b.x += b.vx; b.y += b.vy; b.r += 0.1; cx.save(); cx.translate(b.x, b.y); cx.rotate(b.r); cx.fillStyle = b.c; cx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); cx.restore(); return b.y < h + 20; });
      if (bits.length || (on && performance.now() < until)) raf = requestAnimationFrame(frame); else { raf = 0; cx.clearRect(0, 0, w, h); }
    }
    return { start: function () { on = true; until = performance.now() + 3500; if (!raf) raf = requestAnimationFrame(frame); }, stop: function () { on = false; bits = []; } };
  })();

  /* ═════════ 키 · 단추 ═════════ */
  // 섬 조작(스킬 · 이동 · 공격 · E)은 moba-controls.js 가 받는다. 여기는 발표자 키(N)와 이번 달 토벌 판 닫기(E)만
  window.addEventListener('keydown', function (e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (PRESENT && e.code === 'KeyN') { e.preventDefault(); next(); return; }
    if (e.code === SKIP_KEY && S.skipKey && (S.step === 3 || S.ride === 'rain')) { e.preventDefault(); e.stopImmediatePropagation(); S.skipKey(); return; }   // 롤러코스터: 다 했다 치고 넘어가기
    if (S.on && onIsland() && e.code === 'KeyE' && UI() && UI().panelOpen && UI().panelOpen() === 'raid') { e.preventDefault(); e.stopImmediatePropagation(); UI().closePanels(); return; }   // 닫는 E 가 섬 조작(소용돌이)으로 새지 않게
    if (islandOn()) sfx.unlock();
  }, true);
  if (steps) {
    $('[data-next]', steps).onclick = function () { next(); };
    [].forEach.call(steps.querySelectorAll('[data-go]'), function (b) { b.onclick = function () { if (UI()) UI().closePanels(); goStep(+b.getAttribute('data-go')); }; });
  }
  $('[data-bossbtn]', root).addEventListener('click', function () { openBoard(); });
  // 스킬 칸을 누르면 그 키를 누른 것과 같다(겨누기 표시 → 섬을 클릭해 쓰기)
  $('[data-skills]', root).addEventListener('click', function (e) {
    if (e.target.closest('[data-book]')) { if (DL.SkillBook) DL.SkillBook.toggle(); return; }
    var s = e.target.closest('[data-slot]'); if (!s || !islandOn()) return; var id = s.getAttribute('data-slot'); if (id === 'basic') toast('물총 = 작은 이상 현상을 우클릭'); else hub.aim(id);
  });

  /* ═════════ 작은 지도(minimap.js) · 스킬북(skillbook.js) ═════════ */
  // 스킬북: 섬과 토벌 모두 앱 상태를 읽는다(K · 책 단추). 덮개(미니게임 · 파티 · 결과)와 패널이 떠 있으면 K 는 안 먹는다
  // 단축키 칸: 섬에서는 도감에서 끌어 넣어 바꾼다(그 자리에서 섬 조작 · 스킬 칸이 따른다). 토벌 중에는 보기만
  if (DL.SkillBook) DL.SkillBook.bind({
    skills: function () { return M.skills; }, personLevel: function () { return M.level; }, enabled: function () { return !panelOpen() && (islandOn() || !!S.raid); },
    loadout: function () { return M.loadout; },
    equipBlock: function () { return S.raid ? '토벌 중에는 못 바꿔요 · 섬에서 바꿔요' : ''; },
    equip: function (code, id) {
      if (S.raid || !(M.skills[id] && M.skills[id].level > 0)) return false;   // 잠긴 스킬은 못 끼운다
      var ch = SK.equip(M.loadout, code, id);
      if (ch) { if (hub) hub.clearAim(); renderSkills(); }
      return ch;
    }
  });
  // 큰 지도(M · 작은 지도 누르기, bigmap.js): 섬이 손에 잡힐 때만 열린다. 열린 동안 섬 조작 · 마우스 가두기는 쉰다(island-raid.js). 우클릭 = 거기로 걷기
  if (DL.BigMap) DL.BigMap.bind({
    enabled: function () { return islandOn() && !!hub && hub.ready(); },
    geometry: function () { return mapGeo || (hub && hub.ready() ? (mapGeo = DL.World.mapGeometry()) : null); },
    points: function () { return mapPoints(true); },
    up: function () { var c = islandCam(); return c && c.alpha != null ? Math.atan2(-Math.cos(c.alpha), -Math.sin(c.alpha)) : 0; },
    onWalk: function (x, z) { if (!islandOn()) return; sfx.unlock(); if (hub.controls) hub.controls.clear(); hub.walkTo(x, z); }
  });
  // 미니게임 모음(G · 작은 지도 옆 단추, minigame-portal.js · 기획/33 2절): 큰 지도와 같은 때만 열린다. 바로 가기 = 그 기구 앞으로 옮겨 그 기구의 E 와 같은 길(interact)
  // 기구 계열 → 섬 핫스폿 id: 롤러코스터 = 점검대 · 산성비 = 광장 오락기 · 나머지 = 그 기구 점검대(RIDES)
  var PORTAL_AT = { coaster: 'coaster', rain: 'arcade' };
  Object.keys(RIDES).forEach(function (h) { PORTAL_AT[RIDES[h]] = h; });
  function portalGo(famId) {
    var id = PORTAL_AT[famId]; if (!id || !islandOn() || !hub.ready()) return false;
    var Pl = hub.places, p = id === 'coaster' ? Pl.coaster : id === 'arcade' ? Pl.arcade : Pl.rides && Pl.rides[famId];
    sfx.unlock(); if (hub.controls) hub.controls.clear();
    if (p) hub.teleport(p.x + 1.2, p.z - 1.6);   // 성장 연출(growCinematic)이 세우는 자리와 같다
    return interact(id);
  }
  if (DL.MinigamePortal) DL.MinigamePortal.bind({
    enabled: function () { return islandOn() && !!hub && hub.ready(); },
    skills: function () { return M.skills; },
    go: portalGo,
    onOpen: function (on) { if (on) { if (DL.SkillBook) DL.SkillBook.close(); if (hub && hub.controls) hub.controls.clear(); } $('[data-mpbtn]', root).classList.toggle('on', on); }
  });
  $('[data-mpbtn]', root).addEventListener('click', function () { if (DL.MinigamePortal) DL.MinigamePortal.toggle(); });
  // 지도 글자는 회사 섬 지도의 이름만 쓴다: 자료/도로랜드-섬-지도-2026-10-19.md — 롤러코스터 · 나무 터널(32행) · 관리동 · 정비동(63행) · 하모니아 · 관람차 · 회전목마 · 사파리.
  // 전광판 · 점검대 · 보스 포털 · 마이룸 포털은 섬의 진짜 핫스폿 자리(island-raid.js places).
  // 땅 이름은 줄인다(영균 12/6 "uiux 가 구린 듯"): 큰 기구 넷만 · 광장 둘레(점검대 · 전광판과 겹치는 곳)는 지도가 알아서 뺀다
  var LANDMARKS = ['회전목마'];   // 롤러코스터 · 관람차 · 하모니아 · 전광판 · 사파리는 점검대 점이 이름을 단다(같은 이름 두 번 안 쓰게)
  var mapGeo = null, mini = null;
  function islandCam() { var sc = hub && hub.ready() && DL.World.scene(); return sc ? sc.activeCamera : null; }
  // 작은 지도 · 큰 지도(M)가 같이 읽는 섬 위 점들 — big = 큰 지도(장소 이름은 지도가 다 달고, 작은 이상 현상 점 · '다음:' 글자는 뺀다)
  function mapPoints(big) {
    if (!hub.ready() || (hud.hidden && !big)) return [];
    var Pl = hub.places, out = [], me = hub.me();
    if (Pl.zone) out.push({ kind: 'zone', x: Pl.zone.x, z: Pl.zone.z, r: Pl.zone.r, label: '나무 터널', boss: true });
    if (Pl.arcade) out.push({ kind: 'arcade', x: Pl.arcade.x, z: Pl.arcade.z, label: big ? '산성비 오락기' : '산성비', color: SK.family('rain').color });   // 광장 산성비 오락기(기획/32)
    if (!big) ((mapGeo && mapGeo.places) || []).forEach(function (p) { if (LANDMARKS.indexOf(p.name) >= 0) out.push({ kind: 'landmark', x: p.x, z: p.z, label: p.name }); });   // 큰 지도는 장소 이름을 스스로 다 단다
    var g = goalNow();
    // 장소 이름표는 짧게(지도는 작다). 다음에 갈 곳은 이름표를 핀이 단다
    [['sign', 'place', '#ffb627', '전광판'], ['coaster', 'ride', '#38c6f4', '롤러코스터'], ['gate', 'portal', '#9a7bff', '보스 포털'], ['portal', 'portal', '#5fb8f0', '마이룸']].forEach(function (d) {
      var p = Pl[d[0]]; if (!p) return;
      if (g && g.id === d[0]) return;   // 다음에 갈 곳이면 큰 핀이 대신 그린다(같은 자리에 두 번 겹치지 않게)
      var o = { kind: d[1], x: p.x, z: p.z, label: d[3], color: d[2] };
      if (d[0] === 'coaster') o.open = true;   // 물 스킬 = 처음부터 열림
      out.push(o);
    });
    // 다른 기구 점검대: 계열 색 점 · 열렸으면 '열림' 표(상태 한 곳: player.skills → SK.famOpen)
    Object.keys(Pl.rides || {}).forEach(function (f) { var p = Pl.rides[f], F = SK.family(f); if (p && F) out.push({ kind: 'ride', x: p.x, z: p.z, color: F.color, open: SK.famOpen(M.skills, f), label: F.ride }); });
    if (g) out.push({ kind: 'goal', x: g.x, z: g.z, color: g.color, label: big ? '' : '다음: ' + g.label.split(' · ')[0] });
    if (!big) hub.mobs().forEach(function (m) { if (!m.dead) out.push({ kind: 'enemy', x: m.x, z: m.z }); });
    BOTS.forEach(function (b, i) { var p = DL.World.bots.pos('isl-bot-' + i); if (p) out.push({ kind: 'ally', x: p.x, z: p.z, color: b.color }); });   // 봇 id = island-raid.js 가 붙인 이름
    out.push({ kind: 'me', x: me.x, z: me.z, yaw: me.face });
    return out;
  }
  function mountMini() {
    if (mini || !DL.Minimap) return;
    mini = DL.Minimap.mount(hud, {
      title: '도로랜드', span: 100, home: { x: -6, z: 0 }, follow: true,   // 100m 한 변: 마이룸 포털(남) ~ 나무 터널(북)이 한눈에
      shape: function () { if (!hub.ready()) return null; mapGeo = DL.World.mapGeometry(); return mapGeo && { outline: mapGeo.outline, paths: mapGeo.paths, plaza: mapGeo.plaza }; },
      up: function () { var c = islandCam(); return c && c.alpha != null ? Math.atan2(-Math.cos(c.alpha), -Math.sin(c.alpha)) : 0; },   // 쿼터뷰 카메라가 보는 쪽이 지도 위
      view: function () { var v = hub.view(), c = islandCam(); if (v && c) v.quad = DL.Minimap.groundQuad(c, 0); return v; },   // 카메라 틀 = 화면 네 귀퉁이가 닿는 땅
      points: function () { return mapPoints(false); },
      onLook: function (x, z) { if (islandOn()) hub.look(x, z); },   // 카메라가 풀려 있을 때(free)만 옮겨진다 — Y 로 따라가기를 고정하면 그대로
      onOpen: function () { if (islandOn() && DL.BigMap) DL.BigMap.open(); },   // 누르기(끌지 않고) = 큰 지도(기획/32)
      onMove: function (x, z) {
        if (!islandOn()) return;
        sfx.unlock();
        if (hub.controls) hub.controls.clear();   // 땅 우클릭처럼 새 명령: 공격 대상 · 겨누기를 끊는다
        hub.walkTo(x, z);
      }
    });
  }

  /* ═════════ 앱과 잇기 (main.js 가 부른다) ═════════ */
  // 섬 화면이 열린 뒤: 섬 층을 얹고 · 카메라 쿼터뷰 · HUD · 단계(발표자가 고른 단계 또는 섬 단계)
  // 한 번 들어가면 같은 약속을 돌려준다(두 번 불려도 단계를 두 번 열지 않는다 — 검수 12/5 #2)
  // 미뤄 둔 단계 열기 — 섬이 준비돼 있고 화면이 섬일 때만. 섬 위에 페이지(운영자 화면 등)가 떠 있던 동안 토벌이 끝나면
  // 결과 단계(7)가 여기 기억돼 있다가 섬으로 돌아오는 순간 열린다 (검수 G #1)
  function flushPend() { if (S.on && S.ready && onIsland() && S.pend) { var n = S.pend; S.pend = 0; goStep(n); } }
  function enter() {
    if (S.on && S.entering) return S.entering.then(flushPend);
    SK.normalize(M.skills);   // 옛 저장 · 서버 상태도 지금 규칙(모든 칸 · 물 스킬 Lv1 이상)으로 — 규칙은 skills.js 한 곳
    var h = mountHub();
    S.on = true; S.ready = false; hud.hidden = false;
    P().tag = P().name + ' Lv' + M.level;
    renderSkills(); renderMe();
    return (S.entering = h.whenReady.then(function () {
      if (!S.on) return;
      S.ready = true;
      mountMini();
      DL.World.camera('quarter', 0);
      var n = S.pend || 0; S.pend = 0;
      if (!n) n = (S.step === 2 || S.step === 4) && S.phases.length ? 0 : islandStep();   // 섬 단계면 그대로 이어 가고, 덮개 단계였으면 섬 단계로
      if (n) goStep(n); else { clearStage(); runPhase(S.pi); }
    }));
  }
  // 섬을 떠날 때(마이룸 · 대시보드 · 시작): 덮개 · 미니게임 · 토벌을 닫고 HUD 를 숨긴다
  function leave() {
    if (!S.on) return;
    leaveStage();
    if (PRESENT) roomIdle();
  }
  function reset() {
    leaveStage();
    for (var k in cds) cds[k] = 0;
    S.step = 0; S.pi = 0; S.phases = []; S.pend = 0;
    if (MAIN()) MAIN().runDemo('reset');   // 앱 상태 처음으로(DL.resetState) · 시작 화면
    if (PRESENT) roomIdle();
  }
  // 시연 도구 '한 달 뒤': 섬으로 가서 8단계(토벌 완료 · 순위 보상 · 예고)
  function month() { if (!M.raid) { M.raid = Object.assign({}, FAKE_RAID); M.applied = true; } goStep(8); }

  DL.RaidFlow = {
    presenting: PRESENT,
    enter: enter, leave: leave, reset: reset, month: month,
    active: function () { return S.on; },
    ready: function () { return S.on && !!S.ready; },   // 섬 층까지 다 준비됨(섬 조작이 마우스를 받아 쥘 수 있음)
    blocksKeys: function () { return S.on && (ov.children.length > 0 || !!S.raid || menuOpen()); },   // 큰 지도 · 미니게임 모음이 떠 있는 동안도(I · T · V 가 그 밑에 패널을 열지 않게)
    ranking: ranking, myRank: myRank, boardData: boardData, openBoard: openBoard, titleProgress: titleProgress, tierOf: tierOfRank,
    step: function () { return S.step; }
  };

  // 크롬 시험 · 발표자 도구용
  DL.appDebug = {
    get hub() { return mountHub(); },
    model: function () { return M; },   // 앱 상태를 바로 읽고 쓰는 모델(시험이 스킬 레벨을 바꾸면 앱 상태가 바뀐다) · 셀 · 우편함 · 칭호도 함께
    step: function () { return S.step; }, phase: function () { return S.pi; },
    done: function () { return !!(S.seq && S.seq.done); }, next: next, go: goStep, temp: [], rank: function () { return myRank().rank; },
    raid: function () { return S.raid; }, minimap: function () { return mini; }, loadout: function () { return Object.assign({}, M.loadout); },
    resetCooldowns: function () { for (var k in cds) cds[k] = 0; return true; },
    goal: function () { return goalNow(); },   // 시험용: 지금 다음에 갈 곳 { id, x, z, label }
    ride: function (f) { return openRide(f); },   // 시험용: 섬 스킬 쿨타임을 0 으로(같은 입력 재기를 기다림 없이)
    rain: function () { return S.rain; }, openRain: function () { return openRain(); },   // 시험용: 산성비 판(acid-rain.js api) · 오락기 열기
    loot: function () { return S.loot; },   // 시험용: 지금 보스 상자(loot.js handle — state() · open() · finish())
    skillGot: function () { return S.skillGetAt ? { at: S.skillGetAt, ids: S.skillGetIds.slice() } : null; }   // 시험용: 마지막 '스킬 얻는 순간'
  };
  if (PRESENT) {
    roomIdle();
    DL.on('state', function (p) { if (S.step === 1 && p && (p.path === 'screen' || p.path === '*')) updateNext(); });   // 1단계 '다음 ▶' 글자 = 지금 화면의 다음 화면
  }
})();
