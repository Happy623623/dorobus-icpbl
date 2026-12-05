/* skillbook.js — 스킬 도감(K) + 섬 · 토벌이 같이 쓰는 스킬 그림(DL.SkillIcons).
   영균 12/4: ① 스킬북은 한 스킬 설명 창이 아니라 '도감' — 놀이기구 미니게임마다 그 기구 계열 스킬이 열리니, 기구 줄마다 카드를 주르륵 늘어놓고 일부만 채운다
             ② Q W E R 는 아이가 고른다 — 도감 카드를 Q W E R 칸에 끌어 넣는다(누르고 → 칸 누르기도 된다). 섬 · 토벌 키와 스킬 칸이 그대로 따른다.
   줄 · 계열 이름 · 한 줄 설명은 skills.js FAMILIES 한 곳(원문 출처도 거기). 롤러코스터(물) 줄 = 처음부터 열린 기본 스킬(영균 12/6),
   나머지 줄은 그 기구 점검대에서 열기 전까지 '???' 실루엣 — 열면 이름 · 레벨이 보이고 Q W E R 에 끼울 수 있다.
   카드를 누르면 그 스킬 설명(그림 · 레벨 · 경험치 · 이펙트 단계 · 숫자 · 어디서 얻나), '← 도감' 으로 돌아온다.
   열어 둔 동안 섬 · 싸움은 그대로 돈다(읽기 판). 끼우기는 쓰는 쪽(src.equip)이 받는다 — 없거나 막혀 있으면(토벌 중) 보기만.

   DL.SkillIcons = { svg(id) → '<svg …>', ids }   // 'basic' | 'dash' | 'bubble' | 'whirl' | 'tide' | 'dodge' | 'lock' | 'book' (선 그림, 색은 CSS stroke) · 계열 스킬 id 는 같은 모양 그림
   DL.SkillBook  = { bind(src) → unbind(), bound() → bool, buttonHTML() → 책 단추(data-book · data-ui), open(src?), close(), toggle(src?), isOpen(), el(), show(id) }
     src = { skills() → { dash: { level, xp } | 레벨 숫자, … }, personLevel() → 숫자, enabled?() → bool(K 가 먹히나),
             loadout?() → { KeyQ: id, KeyW, KeyE, KeyR },              // 지금 단축키 칸(보여 주기)
             equip?(code, id) → bool(바뀌었나),                          // 칸에 끼우기. 없으면 보기만
             equipBlock?() → '' | '못 바꾸는 까닭' }                     // 예: 토벌 중
     bind: K(열기 · 닫기) · Esc(닫기)를 받는다. 마지막에 bind 한 것이 쓰인다(시연 흐름 위에 토벌 시험판이 얹혀도 겹치지 않게).
   화면에서 확인할 수 있게: 카드 [data-sbcard="id" | "?"] · 기구 줄 [data-sbfam] · 단축키 칸 [data-sbslot="KeyQ"][data-id] · 설명 [data-sbdetail] · 수집 [data-sbcount]. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function num(n) { return Math.round(n * 100) / 100; }
  function jong(w) { var ch = String(w).charCodeAt(String(w).length - 1); return ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 !== 0; }
  function eul(w) { return '「' + w + '」' + (jong(w) ? '을' : '를'); }   // 「소용돌이」를 · 「해일」을
  function nun(w) { return '「' + w + '」' + (jong(w) ? '은' : '는'); }

  /* ───────── 스킬 그림 (24칸 선 그림 — 섬 스킬 칸 · 새 스킬 카드 · 도감이 같이 쓴다) ───────── */
  var ICON = {
    basic: '<path d="M6 20 L18 8 M14 6 l5 -1 -1 5" />',
    dash: '<path d="M3 15 q4 -6 8 0 t8 0" /><path d="M14 6 l6 3 -6 3" />',
    bubble: '<circle cx="12" cy="13" r="7" /><circle cx="9.5" cy="10.5" r="1.6" />',
    whirl: '<path d="M12 12 m-1 0 a1 1 0 1 1 2 0 a3 3 0 1 1 -5 -2 a6 6 0 1 1 9 6" />',
    tide: '<path d="M2 18 q5 -12 11 -6 q3 3 0 6 q6 0 9 -8" />',
    dodge: '<path d="M6 16 a7 7 0 1 1 12 1" /><path d="M15 19 l3.5 -2 -1 -4" />',
    lock: '<rect x="6" y="11" width="12" height="9" rx="2" /><path d="M8.5 11 V8 a3.5 3.5 0 0 1 7 0 V11" />',
    book: '<path d="M4 5.5 q4 -1.5 8 1 v13 q-4 -2.5 -8 -1 z" /><path d="M20 5.5 q-4 -1.5 -8 1 v13 q4 -2.5 8 -1 z" />'
  };
  function iconOf(id) { var k = ICON[id] ? id : DL.Skills && DL.Skills.kind ? DL.Skills.kind(id) : id; return ICON[k] || ICON.basic; }
  DL.SkillIcons = { ids: Object.keys(ICON), svg: function (id) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + iconOf(id) + '</svg>'; } };
  var svg = DL.SkillIcons.svg;

  /* ───────── 자료 ───────── */
  var FIXED = ['basic', 'dodge'];   // 물총(우클릭) · 구르기(D) = 처음부터 · 키 고정 · 도감 수에 안 셈
  function SK() { return DL.Skills; }
  function isFixed(id) { return FIXED.indexOf(id) >= 0; }
  function loadOf(src) { return (src && src.loadout && src.loadout()) || (SK().DEFAULT_LOADOUT || {}); }
  function keyLabel(src, id) {
    if (id === 'basic') return '우클릭';
    if (id === 'dodge') return 'D';
    return SK().keyName(SK().keyOf(loadOf(src), id)) || '';
  }
  function info(id, src) {
    var S = SK();
    if (id === 'dodge') { var D = S.MOVE.dodge; return { id: 'dodge', key: 'D', name: '구르기', color: '#9fb4d8', desc: '누르면 커서 쪽으로 데굴! 구르는 동안 잠깐 안 맞아요', cd: D.cd, dist: D.dist, invuln: D.invuln }; }
    var s = S.get(id); return s ? Object.assign({}, s, { key: keyLabel(src, id) }) : null;
  }
  // 이펙트 단계별 레벨 구간: tier() 를 1 ~ MAX 로 훑어 만든다(숫자를 두 곳에 두지 않게)
  function tierRanges() {
    var S = SK(), out = {};
    for (var L = 1; L <= S.MAX_LEVEL; L++) { var t = S.tier(L); if (!out[t]) out[t] = { from: L, to: L }; else out[t].to = L; }
    return [1, 2, 3].map(function (t) { var r = out[t] || { from: 0, to: 0 }; return { t: t, name: S.TIERS[t].name, color: S.TIERS[t].color, from: r.from, to: r.to }; });
  }
  function stateOf(src, id) {
    var all = (src && src.skills && src.skills()) || {}, v = all[id];
    if (typeof v === 'number') return { level: v, xp: null };
    return v ? { level: +v.level || 0, xp: v.xp == null ? null : +v.xp } : { level: 0, xp: null };
  }
  function owned(src, id) { return !isFixed(id) && stateOf(src, id).level > 0; }
  function taskFor(id) { return (SK().coasterTasks || []).filter(function (t) { return t.skill === id; })[0] || null; }   // 이 스킬을 크게 키우는 롤러코스터 과제
  function rideOf(id) { var f = SK().familyOf(id); return f ? f.ride : '놀이기구'; }
  function whereOf(id) { var f = SK().familyOf(id); return f ? f.where || f.ride + ' 점검대' : '놀이기구 점검대'; }   // 여는 곳(skills.js FAMILIES where — 산성비는 오락기)
  function familyIs(id, fam) { var f = SK().familyOf(id); return !!f && f.id === fam; }
  function isBase(id) { var f = SK().familyOf(id); return !!(f && f.base); }
  function blockOf(src) { return !src || !src.equip ? '여기서는 보기만 해요' : (src.equipBlock && src.equipBlock()) || ''; }
  function countOwned(src) { var n = 0; SK().FAMILIES.forEach(function (f) { f.skills.forEach(function (id) { if (owned(src, id)) n++; }); }); return n; }

  /* ───────── 상태 ───────── */
  var root = null, cur = null, tick = 0, sig = '';
  var view = 'book', sel = null, armed = null, msg = null, hover = null, flashKey = null;   // armed = 눌러서 고른 카드(다음에 누른 칸에 끼운다)
  function say(text, kind) { msg = { text: text, kind: kind || '' }; }

  /* ───────── 그리기 ───────── */
  function pips(t, color) {   // 이펙트 단계 1 · 2 · 3 점
    return '<span class="sb-pips" aria-label="이펙트 ' + t + '단계">' + [1, 2, 3].map(function (i) { return '<i' + (i <= t ? ' class="on"' : '') + '></i>'; }).join('') + '</span>';
  }
  function cardHTML(id, src) {
    var S = SK(), I = info(id, src), st = stateOf(src, id), lock = !(st.level > 0), t = lock ? 0 : S.tier(st.level), key = keyLabel(src, id), task = taskFor(id);
    var tc = S.TIERS[t].color, title = lock ? I.name + ' — ' + whereOf(id) + '에서 열려요' : I.name + ' — ' + I.desc;
    return '<button type="button" class="sb-c' + (lock ? ' lock' : ' own t' + t) + (key ? ' eq' : '') + (armed === id ? ' armed' : '') + '" data-sbcard="' + id + '" data-lv="' + st.level + '"' +
      (lock ? '' : ' data-drag') + ' style="--sc:' + I.color + ';--tc:' + tc + '" title="' + esc(title) + '">' +
      '<span class="sb-cic">' + svg(id) + (lock ? '<span class="sb-clk">' + svg('lock') + '</span>' : '') + '</span>' +
      '<span class="sb-ct"><b>' + esc(I.name) + '</b>' +
      (lock ? '<small>' + esc(whereOf(id)) + '</small>' : '<span class="sb-cl"><em>Lv' + st.level + '</em>' + pips(t, tc) + '</span>') + '</span>' +
      (key ? '<kbd class="sb-ck">' + esc(key) + '</kbd>' : '') + '</button>';
  }
  function unknownHTML(f) {
    return '<button type="button" class="sb-c unknown" data-sbcard="?" data-fam="' + f.id + '" aria-disabled="true" title="' + esc(f.where + '에서 열려요') + '">' +
      '<span class="sb-cic"><i>?</i></span><span class="sb-ct"><b>???</b><small>' + esc(f.where) + '</small></span></button>';
  }
  function famHTML(f, src) {
    // 기본 줄(물)은 늘 카드 · 다른 줄은 연 스킬만 카드, 아직 안 연 칸은 '???'(그 기구 점검대에서 연다)
    var have = f.skills.filter(function (id) { return owned(src, id); }).length, real = f.base || have > 0;
    var cards = f.skills.map(function (id) { return f.base || owned(src, id) ? cardHTML(id, src) : unknownHTML(f); });
    for (var i = f.skills.length; i < f.size; i++) cards.push(unknownHTML(f));
    return '<section class="sb-fam' + (real ? '' : ' off') + '" data-sbfam="' + f.id + '" style="--fc:' + f.color + '">' +
      '<div class="sb-fh"><div class="sb-fr"><b>' + esc(f.ride) + '</b><span class="sb-fn">' + esc(f.name) + '</span><em class="sb-fc">' + have + ' / ' + f.size + '</em></div>' +
      '<small class="sb-fl">' + esc(f.line) + '</small>' + (real ? '' : '<small class="sb-fo">' + esc(f.where) + '에서 열려요</small>') + '</div>' +
      '<div class="sb-cards">' + cards.join('') + '</div></section>';
  }
  function loadHTML(src) {
    var S = SK(), L = loadOf(src), block = blockOf(src);
    var slots = S.SLOTS.map(function (code) {
      var id = L[code], I = id && info(id, src), st = stateOf(src, id), lock = !(st.level > 0), t = lock ? 0 : S.tier(st.level);
      return '<button type="button" class="sb-slot' + (lock ? ' lock' : '') + (flashKey === code ? ' flash' : '') + '" data-sbslot="' + code + '" data-id="' + esc(id || '') + '" style="--sc:' + (I ? I.color : '#c9c3d6') + ';--tc:' + S.TIERS[t].color + '"' +
        ' aria-label="' + esc(S.keyName(code) + ' 칸: ' + (I ? I.name : '비어 있음')) + '">' +
        '<kbd>' + S.keyName(code) + '</kbd><span class="sb-sic">' + svg(lock ? 'lock' : id) + '</span><span class="sb-sn">' + esc(I ? I.name : '비어 있음') + '</span>' +
        (lock ? '' : '<em>Lv' + st.level + '</em>') + '</button>';
    }).join('');
    var base = FIXED.map(function (id) {
      var I = info(id, src);
      return '<button type="button" class="sb-slot fixed" data-sbcard="' + id + '" style="--sc:' + I.color + '"><kbd>' + esc(I.key) + '</kbd><span class="sb-sic">' + svg(id) + '</span><span class="sb-sn">' + esc(I.name) + '</span></button>';
    }).join('');
    var note = msg ? msg.text : block ? block : armed ? '「' + info(armed, src).name + '」 — 끼울 칸(Q W E R)을 눌러요' : '카드를 칸에 끌어 넣거나, 카드를 누른 뒤 칸을 눌러요';
    return '<div class="sb-load' + (block ? ' ro' : '') + (armed ? ' armed' : '') + '" data-sbload>' +
      '<div class="sb-lg"><span class="sb-lt">단축키</span><div class="sb-slots">' + slots + '</div></div>' +
      '<div class="sb-lg base"><span class="sb-lt">기본</span><div class="sb-slots">' + base + '</div></div>' +
      '<p class="sb-msg' + (msg ? ' ' + msg.kind : block ? ' ro' : '') + '" data-sbmsg role="status">' + esc(note) + '</p></div>';
  }
  function detailHTML(id, src, pl) {
    var S = SK(), I = info(id, src), st = stateOf(src, id), fixed = isFixed(id), lock = !fixed && !(st.level > 0), task = taskFor(id), ride = rideOf(id);
    var h = '<div class="sb-dh" style="--sc:' + I.color + '"><span class="sb-big">' + svg(id) + '</span><div><div class="sb-dn">' + (I.key ? '<kbd>' + esc(I.key) + '</kbd>' : '') + '<b>' + esc(I.name) + '</b>' +
      (fixed ? '<em class="sb-tag base">기본</em>' : lock ? '<em class="sb-tag lock">잠김</em>' : '<em class="sb-tag" style="--tc:' + S.TIERS[S.tier(st.level)].color + '">Lv' + st.level + '</em>') + '</div>' +
      '<p class="sb-desc">' + esc(I.desc || '') + '</p></div></div>';
    // 스킬 레벨 · 경험치
    if (!fixed) {
      var need = lock ? 0 : S.xpFor(st.level), max = st.level >= S.MAX_LEVEL;
      h += '<div class="sb-blk"><div class="sb-lab">스킬 레벨 <small>오를수록 이펙트 모양이 바뀌어요 · 피해는 그대로</small></div>';
      if (lock) h += '<p class="sb-lockp">아직 잠겨 있어요 — ' + esc(whereOf(id)) + ' 미니게임으로 열려요</p>';
      else h += '<div class="sb-xp"><b>Lv' + st.level + '</b><div class="sb-bar"><i style="width:' + (max ? 100 : st.xp == null ? 0 : Math.round(Math.min(1, st.xp / need) * 100)) + '%"></i></div><span>' +
        (max ? '최고 레벨!' : st.xp == null ? '다음 레벨까지 ' + fmt(need) : fmt(st.xp) + ' / ' + fmt(need)) + '</span></div>';
      var now = lock ? 0 : S.tier(st.level);
      h += '<ol class="sb-tiers">' + tierRanges().map(function (r) {
        return '<li class="' + (r.t === now ? 'on' : r.t < now ? 'past' : '') + '" style="--tc:' + r.color + '"><b>' + r.t + '단계 · ' + esc(r.name) + '</b><span>Lv' + r.from + (r.to > r.from ? '~' + r.to : '') + '</span></li>';
      }).join('') + '</ol></div>';
    }
    // 숫자 (내 사람 레벨에서)
    var cells = [];
    if (id === 'dodge') {
      cells.push(['거리', num(I.dist) + 'm'], ['쿨타임', num(I.cd) + '초'], ['안 맞는 시간', num(I.invuln) + '초']);
    } else {
      var dmg = S.damage(id, pl);
      cells.push(['피해', fmt(dmg) + (I.hits > 1 ? ' × ' + I.hits + '번' : '')], ['쿨타임', num(I.cd) + '초'], ['사거리', num(I.range) + 'm']);
      if (I.shape === 'circle') cells.push(['둘레', '반지름 ' + num(I.radius) + 'm']); else cells.push(['폭', num(I.width) + 'm']);
    }
    h += '<div class="sb-blk"><div class="sb-lab">숫자 <small>사람 레벨 Lv' + pl + ' 기준 · 사람 레벨이 오르면 피해 · 체력이 커져요</small></div><div class="sb-nums">' +
      cells.map(function (c) { return '<div><span>' + c[0] + '</span><b>' + esc(c[1]) + '</b></div>'; }).join('') + '</div></div>';
    // 어디서 얻나
    if (!fixed) h += '<div class="sb-blk"><div class="sb-lab">어디서 얻나</div><p class="sb-from">' +
      (isBase(id) ? '처음부터 있는 <b>기본 스킬</b>이에요. ' + esc(ride) + ' 미니게임 과제' + (task ? ' 「' + esc(task.text) + '」' : '') + '로 크게 자라요.'
        : esc(whereOf(id)) + ' 미니게임으로 열려요' + (familyIs(id, 'rain') ? '' : '(지금은 “끝까지 했다 치고 넘어가기”)') + '. 같은 모양 물 스킬과 숫자가 같아요.') +
      '<br>미니게임에서 크게(한 판에 <b>+' + S.XP_MINIGAME + '</b>), 그냥 쓰면 조금(한 번에 <b>+' + S.XP_USE + '</b>) 올라요.</p></div>';
    else h += '<div class="sb-blk"><p class="sb-from">' + (id === 'basic' ? '우클릭한 상대에게 계속 쏴요. 레벨이 없고, 사람 레벨이 오르면 세져요.' : '<kbd>D</kbd> 를 누르면 커서 쪽으로 굴러요. 바닥이 빨갛게 차오르면 굴러서 피해요.') + '</p></div>';
    return h;
  }
  function render(force) {
    if (!root || !cur) return;
    var src = cur, S = SK(), pl = Math.max(1, Math.floor(+(src.personLevel && src.personLevel()) || 1)), L = loadOf(src);
    var s = JSON.stringify([view, sel, armed, msg, flashKey, pl, blockOf(src), S.SLOTS.map(function (c) { return L[c]; }),
      (S.ALL || S.LIST).map(function (x) { var v = stateOf(src, x.id); return [v.level, v.xp]; })]);
    if (s === sig && !force) return; sig = s;
    var keepScroll = root.querySelector('.sb-body'), top = keepScroll && view === 'book' && keepScroll.getAttribute('data-view') === 'book' ? keepScroll.scrollTop : 0;
    var body = view === 'detail' && sel
      ? '<div class="sb-detail" data-sbdetail="' + sel + '"><button type="button" class="sb-back" data-sbback>← 도감으로</button>' + detailHTML(sel, src, pl) + '</div>'
      : '<div class="sb-book" data-sbbook>' + S.FAMILIES.map(function (f) { return famHTML(f, src); }).join('') + '</div>';
    root.innerHTML = '<div class="sb-card">' +
      '<header class="sb-head"><span class="sb-hic">' + svg('book') + '</span><div class="sb-ht"><h2>스킬 도감</h2><small>물 스킬은 처음부터 · 놀이기구 점검대 · 산성비 오락기에서 그 계열 스킬이 열려요</small></div>' +
      '<span class="sb-count" data-sbcount>수집 <b>' + countOwned(src) + '</b> / ' + S.TOTAL + '</span>' +
      '<div class="sb-me"><span>나 <b data-sbpl>Lv' + pl + '</b></span><span>체력 <b>' + fmt(S.hp(pl)) + '</b></span></div>' +
      '<button type="button" class="sb-x" data-sbx aria-label="스킬 도감 닫기">닫기 <kbd>K</kbd></button></header>' +
      loadHTML(src) +
      '<div class="sb-body" data-view="' + (view === 'detail' && sel ? 'detail' : 'book') + '">' + body + '</div></div>';
    if (top) root.querySelector('.sb-body').scrollTop = top;
  }

  /* ───────── 끼우기 ───────── */
  function equip(code, id) {
    var src = cur, S = SK(); if (!src) return false;
    var block = blockOf(src); if (block) { say(block, 'no'); return false; }
    if (!id || id === '?') { say('아직 열리지 않은 칸이에요', 'no'); return false; }
    if (isFixed(id)) { say(info(id, src).name + '은 키가 정해져 있어요', 'no'); return false; }
    if (!owned(src, id)) { say('아직 잠긴 스킬이에요 · ' + whereOf(id) + '에서 열어요', 'no'); return false; }
    if (loadOf(src)[code] === id) { say(nun(info(id, src).name) + ' 벌써 ' + S.keyName(code) + ' 칸에 있어요'); return false; }
    var ok = !!src.equip(code, id);
    if (ok) { say(S.keyName(code) + ' 칸에 ' + eul(info(id, src).name) + ' 끼웠어요', 'ok'); flashKey = code; setTimeout(function () { if (flashKey === code) { flashKey = null; render(); } }, 700); }
    else say('못 끼웠어요', 'no');
    return ok;
  }
  function unknownMsg(el) { var f = SK().FAMILIES.filter(function (x) { return x.id === el.getAttribute('data-fam'); })[0]; say((f ? f.where : '다른 기구 점검대') + '에서 열려요 · 섬의 ' + (f ? f.ride + (f.id === 'rain' ? ' 오락기' : '') : '그 기구') + ' 앞으로 가 봐요'); }

  /* ───────── 끌어 넣기 (진짜 마우스 · pointer 사건) ───────── */
  var drag = null, eatClick = false;
  function slotAt(x, y) { var el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('[data-sbslot]') : null; }
  function dragMove(e) {
    if (!drag) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
      if (blockOf(cur)) { say(blockOf(cur), 'no'); drag = null; render(); return; }
      drag.on = true; armed = null;
      drag.ghost = document.createElement('div'); drag.ghost.className = 'sb-ghost'; drag.ghost.setAttribute('aria-hidden', 'true');
      var I = info(drag.id, cur); drag.ghost.style.setProperty('--sc', I.color); drag.ghost.innerHTML = '<span class="sb-cic">' + svg(drag.id) + '</span><b>' + esc(I.name) + '</b>';
      document.body.appendChild(drag.ghost); root.classList.add('dragging');
    }
    e.preventDefault();
    drag.ghost.style.transform = 'translate(' + (e.clientX - 22) + 'px,' + (e.clientY - 22) + 'px)';
    var sl = slotAt(e.clientX, e.clientY), code = sl && sl.getAttribute('data-sbslot');
    [].forEach.call(root.querySelectorAll('[data-sbslot]'), function (x) { x.classList.toggle('over', x.getAttribute('data-sbslot') === code); });
  }
  function dragEnd(e, cancel) {
    if (!drag) return;
    var d = drag; drag = null;
    if (!d.on) return;
    eatClick = true; setTimeout(function () { eatClick = false; }, 0);
    if (d.ghost) d.ghost.remove(); root.classList.remove('dragging');
    var sl = !cancel && e && slotAt(e.clientX, e.clientY);
    if (sl) equip(sl.getAttribute('data-sbslot'), d.id); else say('칸 위에 놓아야 끼워져요');
    sig = ''; render();
  }
  window.addEventListener('pointermove', dragMove, true);
  window.addEventListener('pointerup', function (e) { dragEnd(e, false); }, true);
  window.addEventListener('pointercancel', function () { dragEnd(null, true); }, true);
  window.addEventListener('blur', function () { dragEnd(null, true); });

  function build() {
    root = document.createElement('section');
    root.className = 'sb'; root.setAttribute('data-ui', ''); root.setAttribute('data-skillbook', ''); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '스킬 도감');
    root.hidden = true;
    root.addEventListener('pointerdown', function (e) {
      e.stopPropagation();   // 판 위 클릭이 뒤의 섬 · 토벌로 새지 않게
      if (e.button !== 0) return;
      var c = e.target.closest('[data-sbcard][data-drag]'); if (!c) return;
      drag = { id: c.getAttribute('data-sbcard'), x0: e.clientX, y0: e.clientY, on: false };
      e.preventDefault();   // 끄는 동안 글자가 칠해지지 않게
    });
    root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    root.addEventListener('pointerover', function (e) { var c = e.target.closest('[data-sbcard]'); hover = c ? c.getAttribute('data-sbcard') : null; });
    root.addEventListener('pointerleave', function () { hover = null; });
    root.addEventListener('click', function (e) {
      if (eatClick) return;
      var t = e.target;
      if (t.closest('[data-sbx]')) { close(); return; }
      if (t.closest('[data-sbback]')) { view = 'book'; armed = null; msg = null; render(); return; }
      var sl = t.closest('[data-sbslot]');
      if (sl) {
        var code = sl.getAttribute('data-sbslot');
        if (armed) { var a = armed; armed = null; equip(code, a); render(); return; }
        var id = sl.getAttribute('data-id'); if (id) { sel = id; view = 'detail'; msg = null; render(); }
        return;
      }
      var c = t.closest('[data-sbcard]'); if (!c) return;
      var cid = c.getAttribute('data-sbcard');
      if (cid === '?') { armed = null; unknownMsg(c); render(); return; }
      sel = cid; view = 'detail'; msg = null;
      armed = owned(cur, cid) && !blockOf(cur) ? cid : null;   // 누른 카드 = 다음에 누른 칸에 끼운다(끌기가 어려울 때 · 키보드)
      render();
    });
    document.body.appendChild(root);
  }

  /* ───────── 열기 · 닫기 · 키 ───────── */
  var srcs = [];
  function top() { return srcs[srcs.length - 1] || null; }
  function open(src) {
    cur = src || top(); if (!cur || !SK()) return false;
    if (!root) build();
    view = 'book'; armed = null; msg = null; flashKey = null;
    sig = ''; render(); root.hidden = false; mark(true);
    clearInterval(tick); tick = setInterval(render, 400);   // 열어 둔 동안 경험치 · 레벨 · 칸이 바뀌면 다시 그린다(바뀐 게 없으면 그대로)
    return true;
  }
  function close() { if (!root || root.hidden) return false; dragEnd(null, true); root.hidden = true; clearInterval(tick); tick = 0; armed = null; mark(false); return true; }
  function mark(on) { [].forEach.call(document.querySelectorAll('[data-book]'), function (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); }   // 책 단추에 '열림' 표시
  function isOpen() { return !!root && !root.hidden; }
  function toggle(src) { return isOpen() ? (close(), false) : open(src); }
  // 한 스킬 설명으로 바로(시험 · 새 스킬 연출용)
  function show(id) { if (!isOpen() && !open()) return false; sel = id; view = 'detail'; armed = null; msg = null; render(); return true; }
  window.addEventListener('keydown', function (e) {
    var s = top(); if (!s || e.ctrlKey || e.metaKey || e.altKey) return;
    // 열린 동안 Tab 은 도감 안에서만 돌고, Esc 는 글 칸(채팅)에 있어도 도감부터 닫는다 — 미니게임 모음 · 큰 지도와 같은 규칙(Codex 12/5 G6 같은 원인)
    if (isOpen() && DL.util && DL.util.trapTab(root, e)) { e.stopImmediatePropagation(); return; }
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !(isOpen() && e.code === 'Escape')) return;
    if (e.code === 'KeyK') { if (e.repeat) return; if (!isOpen() && s.enabled && !s.enabled()) return; e.preventDefault(); toggle(s); return; }
    if (!isOpen()) return;
    if (e.code === 'Escape') {   // Esc 는 먼저 도감 일만(끌기 취소 → 고른 카드 풀기 → 닫기). 겨누기 취소 · 오프닝 넘기기로 새지 않게
      e.preventDefault(); e.stopImmediatePropagation();
      if (drag) dragEnd(null, true); else if (armed) { armed = null; msg = null; render(); } else close();
      return;
    }
    // 카드에 마우스를 올리거나(키보드로 고르고) Q W E R = 그 칸에 끼운다. 그 키는 섬 · 토벌 조작으로 보내지 않는다
    if (SK().SLOTS.indexOf(e.code) >= 0) {
      var f = document.activeElement && root.contains(document.activeElement) && document.activeElement.closest('[data-sbcard]');
      var id = armed || (f && f.getAttribute('data-sbcard')) || hover;
      if (!id || blockOf(cur)) return;   // 고른 카드가 없거나 토벌 중이면 그 키는 원래대로(겨누기)
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) { armed = null; equip(e.code, id); render(); }
    }
  }, true);
  function bind(src) {
    srcs.push(src);
    return function () { var i = srcs.indexOf(src); if (i >= 0) srcs.splice(i, 1); if (cur === src) { close(); cur = null; } };
  }

  // 스킬 칸 옆 책 단추(섬 · 토벌 같은 모양). 누르는 처리는 쓰는 쪽이 [data-book] 으로 단다
  function buttonHTML() { return '<button type="button" class="sb-btn' + (isOpen() ? ' on' : '') + '" data-book data-ui title="스킬 도감 (K)" aria-label="스킬 도감 (K)">' + svg('book') + '<kbd>K</kbd></button>'; }

  DL.SkillBook = { bind: bind, bound: function () { return srcs.length > 0; }, buttonHTML: buttonHTML, open: open, close: close, toggle: toggle, isOpen: isOpen, show: show, el: function () { return root; } };
})();
