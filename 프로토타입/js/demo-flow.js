/* demo-flow.js — 토벌 시연 한 흐름(기획/27 2절 대본 1~8). 발표자가 처음부터 끝까지 한 번에 보여 줄 수 있게, 단계 표시 · "다음 ▶"(N) 건너뛰기.
   섬 = 진짜 섬 DL.World(world.js, index.html 과 같은 회사 지도 섬) 위에 시연 층 DL.DemoIsland(demo-island.js), 미니게임 = DL.Coaster3D,
   스킬 = DL.Skills · DL.SkillFX, 토벌 = DL.Raid (기획/27 3절 계약). 조작은 섬 · 토벌 모두 moba-controls.js 하나(우클릭 이동 · 공격, Q W E R 겨누고 클릭, D 구르기, 가장자리 화면 밀기 · Space 카메라 나에게).
   스킬 · 레이드 모듈이 아직 없으면 이 파일 안의 '임시' 대역이 대신 돈다(화면 왼쪽 아래에 '임시' 표시). 합쳐지면 저절로 진짜를 쓴다.
   월드 보스 전체 HP · 순위 · 다른 아이들은 서버 없이 꾸민 숫자와 봇. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ═════════ 임시 대역 (진짜 모듈이 오면 안 쓴다) ═════════ */
  var DEF = {
    dash: { name: '물살 돌진', color: '#4fc3ff', cd: 2.5 },
    bubble: { name: '물방울 폭탄', color: '#7fd8ff', cd: 4 },
    whirl: { name: '소용돌이', color: '#5fd0e0', cd: 6 },
    tide: { name: '해일', color: '#3fa8ff', cd: 9 }
  };
  var IDS = ['dash', 'bubble', 'whirl', 'tide'];
  var FakeSkills = (function () {
    var base = { dash: 120, bubble: 160, whirl: 140, tide: 260 };
    function need(lv) { return 30 + lv * 15; }
    return {
      LIST: IDS.map(function (id) { return { id: id, name: DEF[id].name }; }),
      tier: function (lv) { return lv >= 10 ? 3 : lv >= 5 ? 2 : 1; },
      need: need,
      addXp: function (st, amt) { st.xp = (st.xp || 0) + amt; var up = false; while (st.level < 10 && st.xp >= need(st.level)) { st.xp -= need(st.level); st.level++; up = true; } if (st.level >= 10) st.xp = 0; return { level: st.level, leveledUp: up }; },
      damage: function (id, pl) { return Math.round((base[id] || 120) * (1 + 0.1 * (pl - 1))); },
      hp: function (pl) { return 600 + pl * 90; },
      XP_MINIGAME: 90, XP_USE: 6,
      coasterTasks: [
        { id: 'run200', text: '둘이 200m 달리기', test: function (s) { return s.meters >= 200; }, unlock: 'dash' },
        { id: 'sig2', text: '신호등 2개 켜기', test: function (s) { return s.signals >= 2; }, unlock: null },
        { id: 'run600', text: '600m 달리기 (어려움)', test: function (s) { return s.meters >= 600; }, unlock: null }
      ]
    };
  })();

  // 임시 스킬 이펙트: 물방울 공 · 고리만 (진짜 이펙트는 skill-fx.js)
  var FakeFX = {
    cast: function (scene, o) {
      var B = window.BABYLON, V3 = B.Vector3, MB = B.MeshBuilder, tier = o.tier || 1, col = B.Color3.FromHexString(o.color || '#4fc3ff');
      var m = new B.StandardMaterial('ffx', scene); m.emissiveColor = col; m.disableLighting = true; m.alpha = 0.85;
      var w = new B.StandardMaterial('ffxw', scene); w.emissiveColor = new B.Color3(1, 1, 1); w.disableLighting = true;
      var bits = [], t = 0, hit = false, dur = { dash: 0.35, bubble: 0.5, whirl: 0.7, tide: 0.65 }[o.id] || 0.5, size = 0.5 + tier * 0.35;
      var from = o.from.clone(), to = o.to.clone();
      var ball = MB.CreateSphere('ffxb', { diameter: size * (o.id === 'bubble' ? 2.2 : o.id === 'tide' ? 2.6 : 1.2), segments: 12 }, scene); ball.material = m; ball.isPickable = false;
      var ring = MB.CreateTorus('ffxr', { diameter: 1, thickness: 0.12 + tier * 0.05, tessellation: 32 }, scene); ring.material = m; ring.isPickable = false; ring.setEnabled(false);
      function spray(p, n) { for (var i = 0; i < n; i++) { var s = MB.CreateSphere('ffxd', { diameter: 0.14 + Math.random() * 0.2 * tier, segments: 4 }, scene); s.material = i % 3 ? m : w; s.isPickable = false; s.position.copyFrom(p); var a = Math.random() * 6.28; bits.push({ s: s, v: new V3(Math.cos(a) * (2 + Math.random() * 3), 2 + Math.random() * 4, Math.sin(a) * (2 + Math.random() * 3)), l: 0.7 }); } }
      var obs = scene.onBeforeRenderObservable.add(function () {
        var dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000); t += dt;
        var k = clamp(t / dur, 0, 1);
        if (o.id === 'whirl') { ball.position.copyFrom(from); ball.scaling.setAll(0.4 + k); ring.setEnabled(true); ring.position.copyFrom(from); ring.scaling.setAll(1 + k * (3 + tier)); ring.rotation.y += dt * 10; }
        else { ball.position.copyFrom(V3.Lerp(from, to, k)); ball.position.y += Math.sin(k * Math.PI) * (o.id === 'bubble' ? 2.5 : 0.3); if (o.id === 'dash' && Math.random() < 0.7) spray(ball.position, 1); }
        if (k >= 1 && !hit) { hit = true; ball.setEnabled(false); ring.setEnabled(true); ring.position.copyFrom(o.id === 'whirl' ? from : to); ring.position.y = 0.3; spray(ring.position, 8 + tier * 8); if (o.onHit) try { o.onHit(ring.position.clone()); } catch (e) { /* */ } }
        if (hit) { ring.scaling.addInPlace(new V3(dt * 9, 0, dt * 9)); ring.visibility = Math.max(0, ring.visibility - dt * 2.5); }
        bits = bits.filter(function (b) { b.l -= dt; b.v.y -= 12 * dt; b.s.position.addInPlace(b.v.scale(dt)); if (b.l <= 0) { b.s.dispose(); return false; } return true; });
        if (hit && t > dur + 0.8) { scene.onBeforeRenderObservable.remove(obs); ball.dispose(); ring.dispose(); bits.forEach(function (b) { b.s.dispose(); }); m.dispose(); w.dispose(); }
      });
      return { duration: dur };
    }
  };

  /* ═════════ 모듈 고르기 ═════════ */
  var SK = DL.Skills || FakeSkills, FX = DL.SkillFX || FakeFX;
  var BASIC_CD = (SK.BASIC && SK.BASIC.cd) || 0.42;   // 물총 쿨타임 = 토벌과 같은 값(skills.js BASIC)
  var TEMP = [];
  if (!DL.Skills) TEMP.push('스킬 자료');
  if (!DL.SkillFX) TEMP.push('스킬 이펙트');
  if (!DL.Raid) TEMP.push('토벌(레이드)');
  if (!DL.Coaster3D) TEMP.push('미니게임');
  function info(id) { var l = (SK.LIST || []).filter(function (x) { return x.id === id; })[0] || {}; return Object.assign({}, DEF[id], l, { key: keyName(keyOfId(id)), name: l.name || DEF[id].name }); }
  // 단축키 칸(영균 12/4 도감에서 Q W E R 에 골라 끼움): 모델 M.loadout 하나 — 섬 조작 · 섬 스킬 칸 · 토벌이 모두 이것을 읽는다
  var SLOTS = SK.SLOTS || ['KeyQ', 'KeyW', 'KeyE', 'KeyR'];
  function keyName(code) { return String(code || '').replace(/^Key/, ''); }
  function keyOfId(id) { for (var i = 0; i < SLOTS.length; i++) if (M.loadout[SLOTS[i]] === id) return SLOTS[i]; return null; }
  function defaultLoadout() { var o = {}; SLOTS.forEach(function (c, i) { o[c] = (SK.DEFAULT_LOADOUT || {})[c] || IDS[i]; }); return o; }
  function kb(id) { return '<kbd>' + esc(keyName(keyOfId(id)) || '?') + '</kbd>'; }
  function tierOf(lv) { try { return clamp(+SK.tier(lv) || 1, 1, 3); } catch (e) { return 1; } }
  function needOf(lv) { var f = SK.need || SK.xpNeed || SK.xpFor; try { return f ? +f(lv) : 0; } catch (e) { return 0; } }
  function xpFrac(st) { var n = needOf(st.level); return n > 0 ? clamp((st.xp || 0) / n, 0, 1) : clamp(((st.xp || 0) % 100) / 100, 0, 1); }
  function addXp(st, amt) { var r = {}; try { r = SK.addXp(st, amt) || {}; } catch (e) { r = {}; } if (r.level != null) st.level = r.level; return { level: st.level, leveledUp: !!r.leveledUp }; }
  function dmgOf(id, pl) { try { return +SK.damage(id, pl) || 0; } catch (e) { return 0; } }
  function hpOf(pl) { try { return +SK.hp(pl) || 0; } catch (e) { return 0; } }
  var XP_MINIGAME = +SK.XP_MINIGAME || 90, XP_USE = +SK.XP_USE || 6;

  /* ═════════ 꾸민 숫자 (서버 없음) ═════════ */
  var ME = { name: '나', color: '#ff9f43' };
  var BOTS = [
    { name: '하린', color: '#ff8fb1', level: 18 }, { name: '시우', color: '#7fd6a7', level: 11 }, { name: '유나', color: '#ffd166', level: 13 },
    { name: '건우', color: '#8ec5ff', level: 9 }, { name: '채원', color: '#c9a7ff', level: 15 }
  ];
  var CHAT = ['롤롤이 잡으러 갈 사람?', '파티 구해요~ 딜러 한 명!', '오늘 롤롤이 HP 많이 깎였네', '롤러코스터 과제 깼어?', '소용돌이 10레벨 됐다!!', '이번 달 10위 안에 들자', '광장 전광판 봤어? 나 5위!'];
  var PARTY = [{ name: '민서', color: '#F7A8B8', level: 9 }, { name: '하준', color: '#8EC5FF', level: 12 }, { name: '도윤', color: '#B9A6F2', level: 6 }];
  var OTHERS = [   // 진짜 레이드 한 판(Q · W 만 연 시연 아이, 내 딜 약 11~15만)이면 14위 → 9위 안팎
    ['하린', 812400], ['채원', 790150], ['시우', 655900], ['유나', 601220], ['건우', 588030], ['서윤', 512700], ['지호', 468300], ['예린', 431900],
    ['주원', 318200], ['하준', 304800], ['민서', 289600], ['아린', 266100], ['태오', 231400], ['도윤', 198700], ['소율', 176300], ['이준', 150200], ['다은', 133800], ['로운', 120500]];
  var FAKE_RAID = { damage: 184320, partyDamage: 712500, seconds: 124, cleared: true, skillUse: { dash: 14, bubble: 9 } };

  function freshModel() {
    return {
      level: 7, exp: 0.62,
      skills: { dash: { level: 0, xp: 0 }, bubble: { level: 3, xp: 0 }, whirl: { level: 0, xp: 0 }, tide: { level: 0, xp: 0 } },
      loadout: defaultLoadout(),
      island: { hpMax: 10000000, hpLeft: 6200000, days: 18, done: false },
      myMonth: 212500, raid: null, applied: false, tasks: {}, scale: 1
    };
  }
  var M = freshModel();
  function ranking() {
    var list = OTHERS.map(function (x) { return { name: x[0], dmg: x[1] * M.scale }; }).concat([{ name: ME.name, dmg: M.myMonth * M.scale, me: true }]);
    list.sort(function (a, b) { return b.dmg - a.dmg; });
    list.forEach(function (r, i) { r.rank = i + 1; });
    return list;
  }
  function myRank() { return ranking().filter(function (r) { return r.me; })[0]; }
  function boardData() { var rk = ranking(); return { month: '12월', boss: '롤롤이', hpMax: M.island.hpMax, hpLeft: M.island.hpLeft, days: M.island.days, done: M.island.done, top: rk.slice(0, 5), me: myRank() }; }

  /* ═════════ 소리 (작게) ═════════ */
  var sfx = (function () {
    var ac = null;
    function ctx() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } } if (ac && ac.state === 'suspended') ac.resume(); return ac; }
    function tone(f, dur, type, peak, at, to) {
      var c = ctx(); if (!c) return; var t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak || 0.15, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    }
    function safe(fn) { return function () { try { fn.apply(null, arguments); } catch (e) { /* 소리가 막혀도 흐름은 돈다 */ } }; }
    return {
      unlock: safe(function () { ctx(); }),
      cast: safe(function (tier) { tone(320, 0.25, 'triangle', 0.12, 0, 900 + tier * 200); tone(80, 0.2, 'sine', 0.3, 0, 40); }),
      hit: safe(function () { tone(180, 0.08, 'square', 0.08, 0, 90); }),
      pop: safe(function () { tone(660, 0.1, 'sine', 0.16, 0, 1320); tone(990, 0.08, 'sine', 0.1, 0.05); }),
      lvl: safe(function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.18, 'triangle', 0.13, i * 0.07); }); }),
      fan: safe(function () { [392, 523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.12, i * 0.09); }); }),
      tick: safe(function () { tone(1200, 0.03, 'square', 0.04); }),
      nope: safe(function () { tone(240, 0.12, 'triangle', 0.1, 0, 180); })
    };
  })();

  /* ═════════ 화면 틀 ═════════ */
  var root = $('#demo');
  root.innerHTML =
    '<div class="d-hub" id="d-hub"></div>' +
    '<div class="d-hud" id="d-hud" hidden>' +
    '  <div class="d-me panel"><div class="d-face"></div><div class="d-me-txt"><div class="d-me-name">나 <b data-lv>Lv7</b></div>' +
    '    <div class="d-bar hp"><i data-hp></i><span data-hpt></span></div><div class="d-bar xp"><i data-xp></i><span data-xpt></span></div></div></div>' +
    '  <div class="d-boss panel"><div class="d-boss-t">12월 월드 보스 <b>「롤롤이」</b></div><div class="d-bar boss"><i data-bhp></i></div><div class="d-boss-s"><span data-bpct></span><span data-bdays></span></div></div>' +
    '  <div class="d-hint" data-hint></div>' +
    '  <div class="d-prompt" data-prompt hidden></div>' +
    '  <div class="d-skills" data-skills></div>' +
    '  <button type="button" class="d-month" data-month hidden>한 달 뒤 →</button>' +
    '</div>' +
    '<div class="d-ov" id="d-ov"></div>' +
    '<nav class="d-steps panel" aria-label="시연 단계"><ol data-steps></ol><button type="button" class="d-next" data-next>다음 ▶</button></nav>' +
    '<div class="d-toast" data-toast></div>' +
    '<canvas class="d-confetti" data-confetti></canvas>' +
    (TEMP.length ? '<div class="d-temp" title="다른 작업자 모듈이 합쳐지면 사라져요">임시: ' + esc(TEMP.join(' · ')) + '</div>' : '');
  var hud = $('#d-hud'), ov = $('#d-ov');
  var STEP_NAMES = ['마이룸', '섬', '미니게임', '새 스킬', '파티', '토벌', '결과', '한 달 뒤'];
  $('[data-steps]').innerHTML = STEP_NAMES.map(function (n, i) { return '<li><button type="button" data-go="' + (i + 1) + '"><b>' + (i + 1) + '</b><span>' + n + '</span></button></li>'; }).join('');

  function toast(text, ms) { var t = $('[data-toast]'); t.textContent = text; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('on'); }, ms || 1800); }
  function hint(html) { var h = $('[data-hint]'); h.innerHTML = html || ''; h.hidden = !html; }

  /* ═════════ 섬 ═════════ */
  var hub = DL.DemoIsland.mount($('#d-hub'), {
    me: { name: ME.name, color: ME.color, level: M.level }, bots: BOTS, chat: CHAT, fx: FX, board: boardData(),
    skillColor: function (id) { return id === 'basic' ? '#9fe3ff' : info(id).color; },
    loadout: function () { return M.loadout; },
    enabled: function () { return islandOn() && !S.panel; },
    canCast: function (id) { var s = M.skills[id]; return !(s && s.level > 0) ? 'locked' : cds[id] > performance.now() ? 'cd' : 'ok'; },
    onSkill: function (id) { useSkill(id); },
    onDeny: function (id, why) { sfx.nope(); flashSlot(id); if (why === 'locked') toast('「' + info(id).name + '」은 아직 잠겨 있어요 · ' + lockText(id)); },
    onBasic: function () { return basicReady(); },
    onKey: function (code) { if (code === 'KeyE' && hub.near()) { interact(); return true; } return false; },
    onNear: function (id) { showPrompt(id); },
    onUse: function (id) { if (islandOn() && !S.panel) interact(id); },
    onMobPop: function (e) { if (e.by !== 'me') return; sfx.pop(); if (lastSkill && M.skills[lastSkill].level > 0) gainSkillXp(lastSkill, XP_USE * 2, true); else hub.pop('+경험치', 'gold'); }
  });

  /* ═════════ HUD ═════════ */
  var cds = { basic: 0, dash: 0, bubble: 0, whirl: 0, tide: 0 }, lastSkill = null;
  var svg = DL.SkillIcons.svg;   // 스킬 그림은 skillbook.js 한 곳(섬 스킬 칸 · 새 스킬 카드 · 스킬북이 같이 쓴다)
  function lockText(id) {
    var t = (SK.coasterTasks || []).filter(function (x) { return x.unlock === id; })[0];
    return t ? '롤러코스터 과제' : '다른 기구 과제';
  }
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
    $('[data-skills]').innerHTML = html;
  }
  function renderMe() {
    $('[data-lv]').textContent = 'Lv' + M.level;
    var hp = hpOf(M.level); $('[data-hp]').style.width = '100%'; $('[data-hpt]').textContent = '체력 ' + fmt(hp);
    $('[data-xp]').style.width = Math.round(M.exp * 100) + '%'; $('[data-xpt]').textContent = '경험치 ' + Math.round(M.exp * 100) + '%';
    var k = M.island.hpLeft / M.island.hpMax;
    $('[data-bhp]').style.width = (k * 100).toFixed(1) + '%';
    $('[data-bpct]').textContent = M.island.done ? '토벌 완료!' : '남은 HP ' + (k * 100).toFixed(1) + '%';
    $('[data-bdays]').textContent = M.island.done ? '' : '남은 날 ' + M.island.days + '일';
    hub.setLevel(M.level);
    hub.setBoard(boardData());
  }
  function cdTick() {
    var now = performance.now();
    Object.keys(cds).forEach(function (id) {
      var el = $('[data-slot="' + id + '"] .d-cd'); if (!el) return;
      var total = id === 'basic' ? BASIC_CD : (info(id).cd || 3), left = Math.max(0, (cds[id] - now) / 1000);
      el.style.setProperty('--cd', String(left / total)); el.parentNode.classList.toggle('cool', left > 0);
    });
    requestAnimationFrame(cdTick);
  }
  requestAnimationFrame(cdTick);
  function flashSlot(id) { var el = $('[data-slot="' + id + '"]'); if (!el) return; el.classList.remove('fire'); void el.offsetWidth; el.classList.add('fire'); }

  /* ═════════ 스킬 쓰기 · 경험치 ═════════ */
  function useSkill(id) {
    var s = M.skills[id], now = performance.now();
    if (!(s.level > 0)) { sfx.nope(); toast('「' + info(id).name + '」은 아직 잠겨 있어요 · ' + lockText(id)); flashSlot(id); return false; }
    if (cds[id] > now) { sfx.nope(); return false; }
    var tr = tierOf(s.level);
    hub.cast(id, tr);
    cds[id] = now + (info(id).cd || 3) * 1000; lastSkill = id;
    sfx.cast(tr); flashSlot(id);
    gainSkillXp(id, XP_USE, false);
    if (S.step === 4 && id === 'dash') hint('좋아요! 물살 돌진은 <b>이동 + 물보라</b>예요.<br>이제 롤러코스터 <b>나무 터널</b>의 <b>보스 포털</b>로 가요 (우클릭)');
    return true;
  }
  // 물총(기본 공격): 이상 현상을 우클릭하면 조작이 사거리 안에서 계속 부른다 — 쿨타임이 지났을 때만 쏜다
  function basicReady() {
    var now = performance.now(); if (cds.basic > now) return false;
    cds.basic = now + BASIC_CD * 1000; flashSlot('basic'); sfx.hit();   // 토벌과 같은 물총 쿨타임(skills.js BASIC)
    return true;
  }
  function gainSkillXp(id, amt, show) {
    var s = M.skills[id], before = s.level, tb = tierOf(before), r = addXp(s, amt);
    if (show) hub.pop('+' + amt + ' 스킬 경험치', 'gold');
    if (r.level > before) {
      sfx.lvl(); hub.pop(info(id).name + ' Lv' + r.level + '!', 'gold');
      if (tierOf(r.level) > tb) toast('「' + info(id).name + '」 이펙트가 한 단계 바뀌었어요!', 2400);
    }
    renderSkills();
  }

  /* ═════════ 가까운 곳 · E ═════════ */
  var PROMPTS = { sign: '전광판 크게 보기', coaster: '롤러코스터 점검대 · 과제', gate: '보스 포털 · 토벌 입장', portal: '마이룸 포털' };
  function showPrompt(id) {
    var p = $('[data-prompt]');
    if (!id || !islandOn()) { p.hidden = true; return; }
    p.innerHTML = '<kbd>E</kbd> ' + PROMPTS[id]; p.hidden = false;
  }
  function interact(at) {
    var id = at || hub.near(); if (!id) return false;
    if (id === 'portal') { toast('시연에서는 섬에 남아요 — 마이룸 포털은 여기로 들어온 곳'); return true; }
    if (id === 'sign') { openBoard(); return true; }
    if (id === 'coaster') { if (S.step <= 3) goStep(3); else toast('롤러코스터 과제는 이미 깼어요! 다른 과제는 다음 시즌에'); return true; }
    if (id === 'gate') { if (S.step < 4) { toast('먼저 롤러코스터 과제로 새 스킬을 받아 와요!'); return true; } if (S.step <= 5) goStep(5); else if (S.step >= 7) goStep(5); return true; }
    return false;
  }

  /* ═════════ 단계 · 장면(phase) 진행 ═════════ */
  var S = { step: 0, pi: 0, phases: [], seq: null, coaster: null, raid: null, panel: null };
  function islandOn() { return !ov.children.length && hud.hidden === false; }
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
    if (S.panel) { closePanel(); return; }
    var p = S.phases[S.pi], seq = S.seq; if (!p) return;
    if (!seq.done) { if (p.skip) p.skip(seq); else seq.ff(); return; }
    advance();
  }
  function updateNext() {
    var p = S.phases[S.pi], seq = S.seq, b = $('[data-next]');
    var label = p ? (seq && seq.done ? (p.nextLabel || p.label) : p.label) : '';
    b.textContent = '다음 ▶ ' + (label || '');
    b.hidden = S.step === 8 && S.pi === S.phases.length - 1 && seq && seq.done;
    [].forEach.call(document.querySelectorAll('[data-go]'), function (el) { var n = +el.getAttribute('data-go'); el.parentNode.className = n === S.step ? 'on' : n < S.step ? 'past' : ''; });
  }
  function clearStage() {
    if (S.seq) S.seq.stale = true;
    if (S.coaster) { try { S.coaster.destroy(); } catch (e) { /* */ } S.coaster = null; }
    if (S.raid) { try { S.raid.destroy(); } catch (e) { /* */ } S.raid = null; }
    S.panel = null; ov.innerHTML = ''; ov.className = 'd-ov'; hud.classList.remove('final');
    hub.cinematic(false); hub.clearAim(); hub.setInput(true); hub.pause(false);
    hud.hidden = false; $('[data-month]').hidden = true; $('[data-prompt]').hidden = true;
    confetti.stop();
    if (DL.SkillBook) DL.SkillBook.close();   // 장면이 바뀌면 스킬북은 닫는다
    hint('');
  }
  function ensure(n) {
    if (n >= 4 && !(M.skills.dash.level >= 5)) { M.skills.dash.level = 5; M.skills.dash.xp = 0; }
    if (n >= 7 && !M.raid) M.raid = Object.assign({}, FAKE_RAID);
    if (n >= 8 && !M.applied) applyRaid();
  }
  function goStep(n) {
    clearStage(); ensure(n);
    S.step = n; S.phases = STEPS[n](); renderSkills(); renderMe();
    runPhase(0);
  }
  function overlay(cls, html, full) {
    ov.innerHTML = html; ov.className = 'd-ov on ' + (cls || '');
    hub.setInput(false); $('[data-prompt]').hidden = true;
    if (full) { hub.pause(true); hud.hidden = true; }
    return ov;
  }

  /* ═════════ 1. 마이룸 → 섬 포털 ═════════ */
  function stepTitle() {
    return [{
      label: '섬으로',
      run: function (seq) {
        overlay('title', '<div class="d-title">' +
          '<div class="d-room" aria-hidden="true"><div class="d-wall"></div><div class="d-floor"></div><div class="d-door"><i></i></div><div class="d-bed"></div><div class="d-plant"></div></div>' +
          '<div class="d-title-card panel"><div class="d-eyebrow">도로버스 마이룸</div><h1>마이룸 → <em>도로랜드 섬</em></h1>' +
          '<p>마이룸 벽의 포털을 열면, 모두가 함께 있는 도로랜드 섬으로 가요.<br>섬에서 놀고 → 미니게임으로 스킬을 얻고 → 친구들과 월드 보스를 토벌해요.</p>' +
          '<button type="button" class="d-btn main" data-portal>포털 열기 ▶</button><small>마이룸 화면은 회사 것 — 여기서는 포털만 보여 줘요</small></div></div>', true);
        return new Promise(function (resolve) {
          var btn = $('[data-portal]', ov);
          var go = function () { if (seq.stale || !hub.ready()) return; sfx.unlock(); sfx.fan(); ov.classList.add('wipe'); setTimeout(resolve, 650); };
          if (!hub.ready()) { btn.disabled = true; btn.textContent = '섬 불러오는 중…'; hub.whenReady.then(function () { if (seq.stale) return; btn.disabled = false; btn.textContent = '포털 열기 ▶'; btn.focus(); }); }
          btn.onclick = go; btn.focus();
          S.phases[0].skip = go;
        });
      },
      auto: true
    }];
  }

  /* ═════════ 2 · 4. 섬 ═════════ */
  function islandPhase(label, text, onEnter) {
    return {
      label: label,
      run: function () { hint(text); if (onEnter) onEnter(); return new Promise(function () {}); },
      skip: function () { advance(); }
    };
  }
  function stepIsland() {
    return [islandPhase('롤러코스터 점검대', '<b>우클릭</b> 걷기 · 이상 현상 <b>우클릭</b> = 물총<br>' + kb('bubble') + ' 누르고 <b>클릭</b> = 물방울 폭탄 · <kbd>D</kbd> 구르기 · <kbd>Space</kbd> 카메라 나에게<br>광장 <b>전광판</b> 구경 → 북서쪽 <b>롤러코스터 점검대</b>', function () {
      var sp = hub.places.spawn; if (sp) { var p = hub.me(); if (Math.hypot(p.x - sp.x, p.z - sp.z) > 30) hub.teleport(sp.x, sp.z); }
    })];
  }
  function stepTry() {
    return [islandPhase('보스 포털', '새 스킬! ' + kb('dash') + ' 누르고 <b>클릭</b> = <b>물살 돌진</b><br>커서 쪽으로 돌진해요<br>그다음 롤러코스터 <b>나무 터널</b>의 <b>보스 포털</b>', function () {
      var d = hub.places.coaster; if (d) hub.teleport(d.x + 1.2, d.z - 1.6);
      setTimeout(function () { hub.say('me', keyName(keyOfId('dash')) + ' 로 써 볼까?', 2200); }, 400);
    })];
  }

  /* ═════════ 3. 롤러코스터 점검대 → 미니게임 → 스킬 해금 ═════════ */
  var PASS_SCORE = { meters: 1200, signals: 8, rows: 800, seconds: 90, topSpeed: 14, breaks: 40, placed: 200, derails: 0 };
  function taskPass(t, sc) { try { return !!t.test(sc); } catch (e) { return false; } }
  function stepCoaster() {
    var done = null;
    function finish(sc, forced) {
      var tasks = SK.coasterTasks || [];
      tasks.forEach(function (t) { if (forced || taskPass(t, sc)) M.tasks[t.id] = true; });
      M.lastScore = sc;
      renderTasks();
      var passed = tasks.filter(function (t) { return M.tasks[t.id]; });
      if (!passed.length) return false;
      if (done) { var d = done; done = null; setTimeout(d, forced ? 200 : 1400); }
      return true;
    }
    function renderTasks() {
      var ul = $('[data-tasks]', ov); if (!ul) return;
      ul.innerHTML = (SK.coasterTasks || []).map(function (t) {
        var ok = !!M.tasks[t.id], u = t.unlock ? info(t.unlock) : null;
        return '<li class="' + (ok ? 'ok' : '') + '"><i>' + (ok ? '✓' : '') + '</i><span>' + esc(t.text) + '</span>' + (u ? '<em>해금 「' + esc(u.name) + '」</em>' : '<em class="xp">스킬 경험치</em>') + '</li>';
      }).join('');
    }
    return [{
      label: '과제 달성으로 넘기기',
      run: function (seq) {
        overlay('coaster', '<div class="d-cz"><header class="d-cz-h panel"><b>롤러코스터 점검대</b><span>짝 민서와 둘이 · 과제를 깨면 <em>새 스킬</em>을 얻어요</span></header>' +
          '<div class="d-cz-b"><div class="d-cz-game" data-game></div><aside class="d-cz-side panel"><h3>롤러코스터 과제</h3><ul class="d-tasks" data-tasks></ul>' +
          '<p class="d-cz-note">깬 과제마다 <b>스킬 경험치</b>가 크게 올라요</p>' +
          '<button type="button" class="d-btn presenter" data-skip>시연: 과제 달성으로 넘기기</button><button type="button" class="d-btn" data-leave>섬으로 나가기</button></aside></div></div>', true);
        renderTasks();
        return new Promise(function (resolve) {
          done = resolve;
          var box = $('[data-game]', ov);
          if (DL.Coaster3D) {
            try {
              S.coaster = DL.Coaster3D.mount(box, { me: { name: ME.name, color: ME.color }, partner: { name: '민서', color: '#ff7eb6' }, onEnd: function (sc) { if (!seq.stale && !finish(sc, false)) toast('아직 과제를 못 깼어요 — 다시 달려 봐요!'); }, onQuit: function () { goStep(2); }, quitLabel: '섬으로' });
            } catch (e) { console.warn('[Demo] 미니게임', e); box.innerHTML = '<div class="d-fake">미니게임을 열지 못했어요</div>'; }
          } else box.innerHTML = '<div class="d-fake"><b>미니게임 자리 (임시)</b><p>coaster-3d.js 가 합쳐지면 여기서 롤러코스터가 열려요</p></div>';
          $('[data-skip]', ov).onclick = function () { S.phases[S.pi].skip(seq); };
          $('[data-leave]', ov).onclick = function () { goStep(2); };
        });
      },
      skip: function () {
        if (S.coaster) { try { S.coaster.destroy(); } catch (e) { /* */ } S.coaster = null; }
        finish(PASS_SCORE, true);
      },
      auto: true
    }, {
      label: '연출 넘기기', nextLabel: '섬에서 써 보기',
      run: unlockCinematic,
      auto: false
    }];
  }
  function unlockCinematic(seq) {
    if (S.coaster) { try { S.coaster.destroy(); } catch (e) { /* */ } S.coaster = null; }
    var tasks = SK.coasterTasks || [], passed = tasks.filter(function (t) { return M.tasks[t.id]; });
    var id = (passed.filter(function (t) { return t.unlock && !(M.skills[t.unlock].level > 0); })[0] || {}).unlock || 'dash';
    var inf = info(id), st = M.skills[id];
    if (!(st.level > 0)) { st.level = 1; st.xp = 0; }
    ov.innerHTML = ''; ov.className = 'd-ov';
    hud.hidden = false; hub.pause(false); hub.setInput(false); hub.cinematic(true);
    var cz = hub.places.coaster; if (cz) hub.teleport(cz.x + 1.2, cz.z - 1.6); hub.faceScreen(-1);
    renderSkills();
    overlay('unlock', '<div class="d-unlock panel" style="--sc:' + inf.color + '"><div class="d-eyebrow">롤러코스터 과제 달성!</div>' +
      '<div class="d-unlock-key"><kbd>' + inf.key + '</kbd><div class="d-unlock-ic">' + svg(id) + '</div></div>' +
      '<h2>새 스킬 <em>「' + esc(inf.name) + '」</em>!</h2>' +
      '<div class="d-ulv"><b data-ulv>Lv1</b><div class="d-bar sxp"><i data-uxp></i></div><span data-utier>1단계 모양</span></div>' +
      '<p class="d-unote" data-unote>스킬 레벨이 오르면 <b>이펙트 모양</b>이 바뀌어요 (Lv1 · 5 · 10)</p>' +
      '<button type="button" class="d-btn main" data-ugo hidden>섬에서 써 보기 ▶</button></div>');
    hub.setInput(false); hud.hidden = false; hub.pause(false);
    var ulv = $('[data-ulv]', ov), uxp = $('[data-uxp]', ov), ut = $('[data-utier]', ov), un = $('[data-unote]', ov);
    function show() { ulv.textContent = 'Lv' + st.level; uxp.style.width = Math.round(xpFrac(st) * 100) + '%'; ut.textContent = tierOf(st.level) + '단계 모양'; }
    function fx(tr) { hub.cast(id, tr, { noMove: true, noHit: true }); sfx.cast(tr); }
    show(); sfx.fan();
    return seq.wait(500).then(function () { fx(1); return seq.wait(1300); })
      .then(function () { fx(1); un.innerHTML = '과제 보너스 <b>스킬 경험치 +' + XP_MINIGAME + '</b>'; return seq.wait(900); })
      .then(function () {
        // 과제마다 큰 경험치를 조금씩 부어 막대가 차오르는 것을 보여 준다
        var total = XP_MINIGAME, chunks = 24, per = total / chunks, i = 0, t0 = tierOf(st.level);
        function pour() {
          if (seq.stale) return Promise.resolve();
          var before = st.level;
          if (i < chunks) { addXp(st, per); i++; }
          else if (tierOf(st.level) < 2) addXp(st, per);                  // 첫 해금 보너스: 2단계 모양까지는 꼭 보여 준다
          else return Promise.resolve();
          show(); sfx.tick();
          if (st.level > before) { sfx.lvl(); ulv.classList.remove('bump'); void ulv.offsetWidth; ulv.classList.add('bump'); }
          if (tierOf(st.level) > t0) { t0 = tierOf(st.level); un.innerHTML = '<b class="big">이펙트가 바뀌었어요!</b> ' + t0 + '단계 모양'; return seq.wait(200).then(function () { fx(t0); return seq.wait(1200); }).then(pour); }
          return seq.wait(70).then(pour);
        }
        return pour();
      })
      .then(function () { show(); renderSkills(); return seq.wait(600); })
      .then(function () { fx(tierOf(st.level)); var b = $('[data-ugo]', ov); if (b) { b.hidden = false; b.onclick = function () { advance(); }; b.focus(); } });
  }

  /* ═════════ 5. 파티 찾기 ═════════ */
  function stepParty() {
    return [{
      label: '파티 채우기', nextLabel: '입장',
      run: function (seq) {
        var g = hub.places.gate; if (g) hub.teleport(g.x, g.z);
        overlay('party', '<div class="d-party panel"><div class="d-eyebrow">월드 보스 토벌 · 4명</div><h2>12월 월드 보스 <em>「롤롤이」</em> 파티 찾기</h2>' +
          '<div class="d-slots4">' + [0, 1, 2, 3].map(function (i) { return '<div class="d-ps' + (i ? ' wait' : ' me') + '" data-ps="' + i + '">' + (i ? '<i class="spin"></i><span>찾는 중…</span>' : psHTML(ME.name, ME.color, M.level, '나')) + '</div>'; }).join('') + '</div>' +
          '<p class="d-pnote">비슷한 레벨끼리 자동으로 모여요 · 섬 전체 HP 를 같이 깎아요</p>' +
          '<button type="button" class="d-btn main" data-enter disabled>입장!</button></div>');
        var btn = $('[data-enter]', ov);
        btn.onclick = function () { advance(); };
        return seq.wait(700).then(function step(i) {
          i = i || 0; if (i >= PARTY.length) return;
          var p = PARTY[i], el = $('[data-ps="' + (i + 1) + '"]', ov); if (!el) return;
          el.className = 'd-ps in'; el.innerHTML = psHTML(p.name, p.color, p.level); sfx.pop();
          return seq.wait(650).then(function () { return step(i + 1); });
        }).then(function () {
          PARTY.forEach(function (p, i) { var el = $('[data-ps="' + (i + 1) + '"]', ov); if (el && !el.classList.contains('in')) { el.className = 'd-ps in'; el.innerHTML = psHTML(p.name, p.color, p.level); } });
          btn.disabled = false; btn.focus(); $('.d-pnote', ov).textContent = '파티 완성! 입장하면 바로 토벌이 시작돼요';
        });
      },
      auto: false
    }];
  }
  function psHTML(name, color, lv, tag) { return '<div class="d-pav" style="--pc:' + color + '"><i></i></div><b>' + esc(name) + '</b><span>Lv' + lv + '</span>' + (tag ? '<em>' + tag + '</em>' : ''); }

  /* ═════════ 6. 토벌 ═════════ */
  function stepRaid() {
    var resolveRaid = null;
    function end(res) { if (!resolveRaid) return; M.raid = Object.assign({}, FAKE_RAID, res || {}); M.applied = false; var r = resolveRaid; resolveRaid = null; r(); }
    return [{
      label: '토벌 넘기기',
      run: function (seq) {
        overlay('raid', '<div class="d-raid" data-raid></div>', true);
        return new Promise(function (resolve) {
          resolveRaid = resolve;
          var box = $('[data-raid]', ov);
          var skills = {}; IDS.forEach(function (id) { skills[id] = { level: M.skills[id].level || 0 }; });
          if (DL.Raid) {
            try {
              S.raid = DL.Raid.mount(box, {
                player: { name: ME.name, color: ME.color, level: M.level, skills: skills }, party: PARTY.slice(),
                loadout: Object.assign({}, M.loadout),   // 섬에서 도감으로 고른 단축키 그대로(싸우는 동안은 안 바뀜)
                world: { bossName: '롤롤이', hpMax: M.island.hpMax, hpLeft: M.island.hpLeft },
                onEnd: function (res) { if (!seq.stale) setTimeout(function () { end(res); }, 300); },
                onQuit: function () { goStep(4); }, autostart: true,
                resultCard: false   // 결과는 시연의 7단계 화면이 보여 준다(토벌 안 결과 카드가 잠깐 떴다 사라지지 않게)
              });
            } catch (e) { console.warn('[Demo] 레이드', e); fakeRaid(box, seq, end); }
          } else fakeRaid(box, seq, end);
        });
      },
      // 발표자 N: 보스 등장 오프닝 중이면 오프닝만 넘기고(싸움을 보여 줄 수 있게), 싸우는 중이면 토벌째로 넘긴다
      skip: function () {
        if (S.raid && S.raid.inIntro && S.raid.inIntro()) { S.raid.skipIntro(); return; }
        if (S.raid) { try { S.raid.destroy(); } catch (e) { /* */ } S.raid = null; } end(null);
      },
      auto: true
    }];
  }
  // 임시 레이드: 진짜 raid-3d.js 가 합쳐지기 전까지 흐름만 잇는다
  function fakeRaid(box, seq, end) {
    box.innerHTML = '<div class="d-fraid"><div class="d-fake-tag">임시 — 레이드 모듈(raid-3d.js)이 합쳐지면 여기서 진짜 토벌이 열려요</div>' +
      '<div class="d-fboss"><div class="d-fbody"><i></i><i></i><b></b></div></div><h2>「롤롤이」</h2>' +
      '<div class="d-bar boss big"><i data-fhp style="width:100%"></i></div>' +
      '<div class="d-fparty">' + [{ name: ME.name, color: ME.color, level: M.level }].concat(PARTY).map(function (p) { return '<span style="--pc:' + p.color + '"><i></i>' + esc(p.name) + ' Lv' + p.level + '</span>'; }).join('') + '</div>' +
      '<div class="d-fnums" data-fnums></div></div>';
    var hp = $('[data-fhp]', box), nums = $('[data-fnums]', box), n = 0;
    var iv = setInterval(function () {
      if (seq.stale || !box.isConnected) { clearInterval(iv); return; }
      n++; hp.style.width = Math.max(0, 100 - n * 4) + '%';
      var d = document.createElement('b'); d.textContent = fmt(1200 + Math.random() * 4000); d.style.left = (20 + Math.random() * 60) + '%'; nums.appendChild(d); setTimeout(function () { d.remove(); }, 700);
      if (n % 3 === 0) sfx.hit();
      if (n >= 25) { clearInterval(iv); setTimeout(function () { end(null); }, 500); }
    }, 160);
  }

  /* ═════════ 7. 결과 ═════════ */
  function applyRaid() {
    if (M.applied) return; M.applied = true;
    var r = M.raid || FAKE_RAID;
    M.island.hpLeft = Math.max(0, M.island.hpLeft - (r.partyDamage || 0));
    M.myMonth += r.damage || 0;
    M.exp += 0.55; if (M.exp >= 1) { M.level += 1; M.exp -= 1; }
  }
  function stepResult() {
    return [{
      label: '결과 넘기기', nextLabel: '섬으로',
      run: function (seq) {
        var r = M.raid || FAKE_RAID, hp0 = M.island.hpLeft, rank0 = myRank().rank, lv0 = M.level, exp0 = M.exp;
        applyRaid();
        var hp1 = M.island.hpLeft, rank1 = myRank().rank, lv1 = M.level, exp1 = M.exp;
        var dm0 = dmgOf('dash', lv0), dm1 = dmgOf('dash', lv1), up = dm0 ? Math.round((dm1 / dm0 - 1) * 100) : 0, h0 = hpOf(lv0), h1 = hpOf(lv1);
        overlay('result', '<div class="d-result panel"><div class="d-eyebrow">' + (r.cleared === false ? '토벌 끝!' : '토벌 성공!') + ' · ' + Math.round(r.seconds || 0) + '초</div><h2>「롤롤이」 토벌 결과</h2>' +
          '<div class="d-rrow"><div class="d-rstat main"><span>내 딜</span><b data-rd>0</b></div><div class="d-rstat"><span>파티 딜</span><b data-rp>0</b></div></div>' +
          '<div class="d-rblock" data-rb1><div class="d-rlab">섬 전체 HP <em data-rminus></em></div><div class="d-bar boss big"><i data-rhp style="width:' + (hp0 / M.island.hpMax * 100) + '%"></i><span data-rhpt>' + fmt(hp0) + '</span></div></div>' +
          '<div class="d-rgrid"><div class="d-rblock" data-rb2><div class="d-rlab">이달 내 딜 순위</div><div class="d-rank"><b data-rk>' + rank0 + '위</b><em data-rkup></em></div></div>' +
          '<div class="d-rblock" data-rb3><div class="d-rlab">경험치 <b data-rlv>Lv' + lv0 + '</b></div><div class="d-bar xp big"><i data-rxp style="width:' + Math.round(exp0 * 100) + '%"></i></div></div></div>' +
          '<div class="d-lvup" data-lvup hidden><div class="d-lvup-t">레벨 업! <b>Lv' + lv0 + ' → Lv' + lv1 + '</b></div><div class="d-lvup-s"><span>스킬 체급 <b>+' + up + '%</b><small>물살 돌진 ' + fmt(dm0) + ' → ' + fmt(dm1) + '</small></span><span>체력 <b>+' + fmt(h1 - h0) + '</b><small>' + fmt(h0) + ' → ' + fmt(h1) + '</small></span></div></div>' +
          '<div class="d-rewards" data-rew hidden><span>물방울 결정 ×12</span><span>코스터 나사 ×3</span><span class="t">칭호 「첫 토벌」</span></div>' +
          '<button type="button" class="d-btn main" data-rgo hidden>섬으로 돌아가기</button></div>');
        var q = function (s) { return $(s, ov); };
        return seq.wait(300)
          .then(function () { return seq.tween(1000, function (k) { q('[data-rd]').textContent = fmt((r.damage || 0) * k); q('[data-rp]').textContent = fmt((r.partyDamage || 0) * k); if (k < 1) sfx.tick(); }); })
          .then(function () { q('[data-rb1]').classList.add('on'); q('[data-rminus]').textContent = '− ' + fmt(hp0 - hp1); return seq.wait(300); })
          .then(function () { return seq.tween(1400, function (k) { var v = hp0 + (hp1 - hp0) * k; q('[data-rhp]').style.width = (v / M.island.hpMax * 100) + '%'; q('[data-rhpt]').textContent = fmt(v); }); })
          .then(function () { renderMe(); q('[data-rb2]').classList.add('on'); return seq.wait(300); })
          .then(function () { var last = rank0; return seq.tween(900, function (k) { var v = Math.round(rank0 + (rank1 - rank0) * k); if (v !== last) { last = v; sfx.tick(); } q('[data-rk]').textContent = v + '위'; }); })
          .then(function () { if (rank1 < rank0) { q('[data-rkup]').textContent = '▲' + (rank0 - rank1); sfx.pop(); } q('[data-rb3]').classList.add('on'); return seq.wait(300); })
          .then(function () {
            if (lv1 > lv0) return seq.tween(800, function (k) { q('[data-rxp]').style.width = (exp0 + (1 - exp0) * k) * 100 + '%'; })
              .then(function () { q('[data-rlv]').textContent = 'Lv' + lv1; q('[data-rxp]').style.width = '0%'; sfx.lvl(); q('[data-lvup]').hidden = false; return seq.tween(500, function (k) { q('[data-rxp]').style.width = exp1 * k * 100 + '%'; }); });
            return seq.tween(800, function (k) { q('[data-rxp]').style.width = (exp0 + (exp1 - exp0) * k) * 100 + '%'; });
          })
          .then(function () { return seq.wait(700); })
          .then(function () { q('[data-rew]').hidden = false; sfx.fan(); renderMe(); var b = q('[data-rgo]'); b.hidden = false; b.onclick = function () { advance(); }; b.focus(); });
      },
      auto: false
    }, {
      label: '한 달 뒤',
      run: function () {
        ov.innerHTML = ''; ov.className = 'd-ov'; hud.hidden = false; hub.setInput(true); hub.pause(false); renderMe(); renderSkills();
        var g = hub.places.gate; if (g) hub.teleport(g.x - 1.5, g.z - 2.5);
        hint('<b>Lv' + M.level + '</b> 이 됐어요!<br>전광판의 <b>섬 전체 HP</b>가 줄고 내 순위가 올랐어요<br>이렇게 한 달 동안 여러 번 토벌해요');
        var mb = $('[data-month]'); mb.hidden = false; mb.onclick = function () { advance(); };
        setTimeout(function () { hub.say('me', '레벨 ' + M.level + '!', 2000); }, 300);
        return new Promise(function () {});
      },
      skip: function () { advance(); }
    }];
  }

  /* ═════════ 8. 한 달 뒤 ═════════ */
  function stepMonth() {
    return [{
      label: '넘기기', nextLabel: '순위 보상',
      run: function (seq) {
        var p = hub.places.sign; if (p) hub.teleport(p.x, p.z - 3); hud.classList.add('final');
        overlay('month', '<div class="d-month-card panel" data-mc><div class="d-cal"><span>12월</span><b data-day>13</b></div><p data-mt>한 달 뒤… 섬의 모두가 롤롤이를 토벌했어요</p>' +
          '<div class="d-bar boss big"><i data-mhp style="width:' + (M.island.hpLeft / M.island.hpMax * 100) + '%"></i><span data-mhpt>' + fmt(M.island.hpLeft) + '</span></div></div>');
        hub.setInput(false);
        var hp0 = M.island.hpLeft, d0 = M.island.days, s0 = M.scale;
        return seq.tween(1000, function (k) { $('[data-day]', ov).textContent = Math.round(13 + (31 - 13) * k); })
          .then(function () { return seq.tween(2200, function (k) {
            M.island.hpLeft = hp0 * (1 - k); M.island.days = Math.max(0, Math.round(d0 * (1 - k))); M.scale = s0 + 0.5 * k;
            $('[data-mhp]', ov).style.width = (M.island.hpLeft / M.island.hpMax * 100) + '%'; $('[data-mhpt]', ov).textContent = fmt(M.island.hpLeft);
            if (Math.random() < 0.3) renderMe();
          }); })
          .then(function () {
            M.island.hpLeft = 0; M.island.days = 0; M.island.done = true; renderMe();
            var c = $('[data-mc]', ov); c.classList.add('done');
            $('[data-mt]', ov).innerHTML = '<b class="d-done">토벌 완료!</b><br>섬 전체 HP 0 — 12월의 「롤롤이」를 모두 함께 잡았어요';
            sfx.fan(); confetti.start(); hub.fireworks();
            return seq.wait(2400);
          });
      },
      auto: false
    }, {
      label: '넘기기', nextLabel: '다음 달 예고',
      run: function (seq) {
        var rk = ranking(), me = myRank();
        var tier = function (r) { return r <= 3 ? 'gold' : r <= 10 ? 'silver' : 'all'; };
        overlay('rank', '<div class="d-rankc panel"><div class="d-eyebrow">12월 「롤롤이」 딜 순위 보상</div>' +
          '<div class="d-podium">' + [1, 0, 2].map(function (i) { var r = rk[i]; return '<div class="d-pod p' + (i + 1) + '" data-pod><b>' + r.rank + '위</b><span>' + esc(r.name) + '</span><small>' + fmt(r.dmg) + '</small></div>'; }).join('') + '</div>' +
          '<ol class="d-rlist" start="4">' + rk.slice(3, 10).map(function (r) { return '<li class="' + (r.me ? 'me' : '') + '"><b>' + r.rank + '위</b><span>' + esc(r.name) + '</span><small>' + fmt(r.dmg) + '</small></li>'; }).join('') + '</ol>' +
          '<div class="d-rewtab"><div class="gold"><b>1~3위</b>칭호 「롤롤이 사냥꾼」 · 황금 롤롤이 인형(마이룸 가구)</div><div class="silver' + (tier(me.rank) === 'silver' ? ' mine' : '') + '"><b>4~10위</b>칭호 「물살 수호대」 · 롤롤이 인형(마이룸 가구)</div><div class="all"><b>모두에게</b>참여 보상 · 코스터 부품 상자</div></div>' +
          '<p class="d-myrew">나는 <b>' + me.rank + '위</b> — ' + (tier(me.rank) === 'gold' ? '1~3위 보상!' : tier(me.rank) === 'silver' ? '4~10위 보상 + 참여 보상을 받아요' : '참여 보상을 받아요') + '</p></div>');
        sfx.fan(); confetti.start();
        return seq.wait(2000);
      },
      auto: false
    }, {
      label: '넘기기', nextLabel: '한 바퀴 정리',
      run: function (seq) {
        confetti.stop();
        overlay('teaser', '<div class="d-teaser"><div class="d-eyebrow dark">다음 달 월드 보스 예고</div><div class="d-sil" aria-hidden="true"><i></i><i></i><i></i><b></b>' + [0, 1, 2, 3, 4, 5].map(function (k) { var a = k / 6 * Math.PI * 2 + 0.5; return '<s style="left:' + (117 + Math.cos(a) * 118) + 'px;top:' + (102 + Math.sin(a) * 118) + 'px"></s>'; }).join('') + '</div>' +
          '<h2>1월 · <em>???</em></h2><p>관람차 쪽에서 이상한 빛이 새어 나와요…<br>새 미니게임 · 새 스킬 계열 · 새 보스</p></div>');
        return seq.wait(1800);
      },
      auto: false
    }, {
      label: '', nextLabel: '',
      run: function () {
        overlay('end', '<div class="d-end panel"><h2>다시 들어올 이유가 도는 한 바퀴</h2><div class="d-loop">' +
          '<svg viewBox="0 0 400 400" aria-hidden="true"><defs><marker id="ar" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="16" markerHeight="16" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#ff8f5a"/></marker></defs>' +
          [0, 1, 2, 3, 4].map(function (i) { var a0 = (i / 5) * Math.PI * 2 - Math.PI / 2 + 0.36, a1 = ((i + 1) / 5) * Math.PI * 2 - Math.PI / 2 - 0.36, R = 150; return '<path d="M' + (200 + R * Math.cos(a0)) + ' ' + (200 + R * Math.sin(a0)) + ' A' + R + ' ' + R + ' 0 0 1 ' + (200 + R * Math.cos(a1)) + ' ' + (200 + R * Math.sin(a1)) + '" fill="none" stroke="#ff8f5a" stroke-width="5" stroke-linecap="round" marker-end="url(#ar)"/>'; }).join('') + '</svg>' +
          [['섬', '돌아다니며 스킬 · 작은 이상 현상 · 친구'], ['미니게임', '과제 → 스킬 해금 · 스킬 레벨 ↑ (이펙트)'], ['월드 보스 토벌', '파티로 여러 번 · 섬 전체 HP 깎기'], ['사람 레벨 ↑', '스킬 체급 · 체력 → 더 어려운 토벌'], ['한 달에 보스 하나', '딜 순위 보상 → 다음 달 새 보스']].map(function (n, i) {
            var a = (i / 5) * Math.PI * 2 - Math.PI / 2; return '<div class="d-node n' + i + '" style="left:' + (50 + 38 * Math.cos(a)) + '%;top:' + (50 + 38 * Math.sin(a)) + '%"><b>' + n[0] + '</b><span>' + n[1] + '</span></div>';
          }).join('') + '<div class="d-loop-c">혼자 · 짝 · 파티<br><b>섬 하나에 모두</b></div></div>' +
          '<button type="button" class="d-btn" data-again>처음부터</button></div>');
        $('[data-again]', ov).onclick = function () { M = freshModel(); S.step = 0; for (var k in cds) cds[k] = 0; goStep(1); };
        return Promise.resolve();
      },
      auto: false
    }];
  }

  var STEPS = { 1: stepTitle, 2: stepIsland, 3: stepCoaster, 4: stepTry, 5: stepParty, 6: stepRaid, 7: stepResult, 8: stepMonth };

  /* ═════════ 전광판 크게 보기 ═════════ */
  function openBoard() {
    var d = boardData(), rk = ranking();
    S.panel = true;
    var el = document.createElement('div'); el.className = 'd-panel-wrap'; el.innerHTML = '<div class="d-board panel"><button type="button" class="d-x" data-x aria-label="닫기">×</button>' +
      '<div class="d-eyebrow">' + d.month + ' 월드 보스</div><h2>「' + d.boss + '」</h2>' +
      '<div class="d-bar boss big"><i style="width:' + (d.hpLeft / d.hpMax * 100) + '%"></i><span>' + fmt(d.hpLeft) + ' / ' + fmt(d.hpMax) + '</span></div>' +
      '<p class="d-bsub">' + (d.done ? '토벌 완료!' : '남은 날 <b>' + d.days + '일</b> · 섬의 모두가 같이 깎는 HP') + '</p>' +
      '<ol class="d-rlist">' + rk.slice(0, 8).map(function (r) { return '<li class="' + (r.me ? 'me' : '') + '"><b>' + r.rank + '위</b><span>' + esc(r.name) + '</span><small>' + fmt(r.dmg) + '</small></li>'; }).join('') +
      (d.me.rank > 8 ? '<li class="gap">…</li><li class="me"><b>' + d.me.rank + '위</b><span>나</span><small>' + fmt(d.me.dmg) + '</small></li>' : '') + '</ol></div>';
    document.body.appendChild(el); S.panelEl = el;
    hub.setInput(false);
    $('[data-x]', el).onclick = closePanel; el.onclick = function (e) { if (e.target === el) closePanel(); };
  }
  function closePanel() { if (S.panelEl) S.panelEl.remove(); S.panelEl = null; S.panel = null; if (!ov.children.length) hub.setInput(true); }

  /* ═════════ 종이 꽃가루 ═════════ */
  var confetti = (function () {
    var cv = $('[data-confetti]'), cx = cv.getContext('2d'), bits = [], on = false, raf = 0, until = 0;
    function frame() {
      var w = cv.width = innerWidth, h = cv.height = innerHeight; cx.clearRect(0, 0, w, h);
      if (on && performance.now() < until) for (var i = 0; i < 4; i++) bits.push({ x: Math.random() * w, y: -10, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, r: Math.random() * 6, c: ['#ff8fb1', '#ffd25a', '#7fe0ff', '#b8a4ff', '#7dffa8'][i % 5], s: 6 + Math.random() * 6 });
      bits = bits.filter(function (b) { b.x += b.vx; b.y += b.vy; b.r += 0.1; cx.save(); cx.translate(b.x, b.y); cx.rotate(b.r); cx.fillStyle = b.c; cx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); cx.restore(); return b.y < h + 20; });
      if (bits.length || (on && performance.now() < until)) raf = requestAnimationFrame(frame); else { raf = 0; cx.clearRect(0, 0, w, h); }
    }
    return { start: function () { on = true; until = performance.now() + 3500; if (!raf) raf = requestAnimationFrame(frame); }, stop: function () { on = false; bits = []; } };
  })();

  /* ═════════ 키 · 단추 ═════════ */
  // 섬 조작(스킬 · 이동 · 공격 · E)은 moba-controls.js 가 받는다. 여기는 발표자 키(N)와 전광판 판 닫기만
  window.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === 'KeyN') { e.preventDefault(); next(); return; }
    if (S.panel && (e.code === 'Escape' || e.code === 'KeyE')) { e.preventDefault(); e.stopImmediatePropagation(); closePanel(); return; }   // 닫는 E 가 섬 조작(소용돌이)으로 새지 않게
    if (islandOn()) sfx.unlock();
  });
  $('[data-next]').onclick = function () { next(); };
  [].forEach.call(document.querySelectorAll('[data-go]'), function (b) { b.onclick = function () { closePanel(); goStep(+b.getAttribute('data-go')); }; });
  // 스킬 칸을 누르면 그 키를 누른 것과 같다(겨누기 표시 → 섬을 클릭해 쓰기)
  $('[data-skills]').addEventListener('click', function (e) {
    if (e.target.closest('[data-book]')) { if (DL.SkillBook) DL.SkillBook.toggle(); return; }
    var s = e.target.closest('[data-slot]'); if (!s || !islandOn()) return; var id = s.getAttribute('data-slot'); if (id === 'basic') toast('물총 = 작은 이상 현상을 우클릭'); else hub.aim(id);
  });

  /* ═════════ 작은 지도(minimap.js) · 스킬북(skillbook.js) ═════════ */
  // 스킬북: 섬과 토벌(시연 안) 모두 이 모델 M 을 읽는다(K · 책 단추). 덮개(미니게임 · 파티 · 결과)와 전광판 판이 떠 있으면 K 는 안 먹는다
  // 단축키 칸: 섬에서는 도감에서 끌어 넣어 바꾼다(그 자리에서 섬 조작 · 스킬 칸이 따른다). 토벌 중에는 보기만 — 싸우는 도중 키가 바뀌어 헷갈리지 않게
  if (DL.SkillBook) DL.SkillBook.bind({
    skills: function () { return M.skills; }, personLevel: function () { return M.level; }, enabled: function () { return !S.panel && (islandOn() || !!S.raid); },
    loadout: function () { return M.loadout; },
    equipBlock: function () { return S.raid ? '토벌 중에는 못 바꿔요 · 섬에서 바꿔요' : ''; },
    equip: function (code, id) {
      if (S.raid || !(M.skills[id] && M.skills[id].level > 0)) return false;   // 잠긴 스킬은 못 끼운다
      var changed = SK.equip ? SK.equip(M.loadout, code, id) : false;
      if (changed) { hub.clearAim(); renderSkills(); }
      return changed;
    }
  });
  // 지도 글자는 회사 섬 지도의 이름만 쓴다: 자료/도로랜드-섬-지도-2026-10-19.md — 롤러코스터 · 나무 터널(32행) · 관리동 · 정비동(63행) · 하모니아 · 관람차 · 회전목마 · 사파리.
  // 전광판 · 점검대 · 보스 포털 · 마이룸 포털은 섬의 진짜 핫스폿 자리(demo-island.js places).
  var LANDMARKS = ['하모니아', '관람차', '롤러코스터', '회전목마', '사파리', '관리동 · 정비동'];
  var mapGeo = null;
  function islandCam() { var sc = hub.ready() && DL.World.scene(); return sc ? sc.activeCamera : null; }
  var mini = DL.Minimap ? DL.Minimap.mount(hud, {
    title: '도로랜드', span: 100, home: { x: -6, z: 0 }, follow: true,   // 100m 한 변: 마이룸 포털(남) ~ 나무 터널(북)이 한눈에
    shape: function () { if (!hub.ready()) return null; mapGeo = DL.World.mapGeometry(); return mapGeo && { outline: mapGeo.outline, paths: mapGeo.paths, plaza: mapGeo.plaza }; },
    up: function () { var c = islandCam(); return c && c.alpha != null ? Math.atan2(-Math.cos(c.alpha), -Math.sin(c.alpha)) : 0; },   // 쿼터뷰 카메라가 보는 쪽이 지도 위
    view: function () { var v = hub.view(), c = islandCam(); if (v && c) v.quad = DL.Minimap.groundQuad(c, 0); return v; },   // 카메라 틀 = 화면 네 귀퉁이가 닿는 땅
    points: function () {
      if (!hub.ready()) return [];
      var P = hub.places, out = [], me = hub.me();
      if (P.zone) out.push({ kind: 'zone', x: P.zone.x, z: P.zone.z, r: P.zone.r, label: '나무 터널' });
      ((mapGeo && mapGeo.places) || []).forEach(function (p) { if (LANDMARKS.indexOf(p.name) >= 0) out.push({ kind: 'landmark', x: p.x, z: p.z, label: p.name }); });
      [['sign', 'place', '#ffb627'], ['coaster', 'place', '#ff7e9c'], ['gate', 'portal', '#9a7bff'], ['portal', 'portal', '#5fb8f0']].forEach(function (d) { var p = P[d[0]]; if (p) out.push({ kind: d[1], x: p.x, z: p.z, label: p.label, color: d[2] }); });
      hub.mobs().forEach(function (m) { if (!m.dead) out.push({ kind: 'enemy', x: m.x, z: m.z }); });
      BOTS.forEach(function (b, i) { var p = DL.World.bots.pos('demo-bot-' + i); if (p) out.push({ kind: 'ally', x: p.x, z: p.z, color: b.color }); });   // 봇 id = demo-island.js 가 붙인 이름
      out.push({ kind: 'me', x: me.x, z: me.z, yaw: me.face });
      return out;
    },
    onLook: function (x, z) { if (islandOn()) hub.look(x, z); },   // 카메라가 풀려 있을 때(free)만 옮겨진다 — Y 로 따라가기를 고정하면 그대로
    onMove: function (x, z) {
      if (!islandOn() || S.panel) return;
      sfx.unlock();
      if (hub.controls) hub.controls.clear();   // 땅 우클릭처럼 새 명령: 공격 대상 · 겨누기를 끊는다
      hub.walkTo(x, z);
    }
  }) : null;

  // 크롬 시험 · 발표자 도구용
  DL.demoDebug = {
    hub: hub, model: function () { return M; }, step: function () { return S.step; }, phase: function () { return S.pi; },
    done: function () { return !!(S.seq && S.seq.done); }, next: next, go: goStep, temp: TEMP.slice(), rank: function () { return myRank().rank; },
    raid: function () { return S.raid; }, minimap: function () { return mini; }, loadout: function () { return Object.assign({}, M.loadout); },
    resetCooldowns: function () { for (var k in cds) cds[k] = 0; return true; }   // 시험용: 섬 스킬 쿨타임을 0 으로(같은 입력 재기를 기다림 없이)
  };
  goStep(1);
})();
