/* skillbook.js — 스킬북(K) + 섬 · 토벌이 같이 쓰는 스킬 그림(DL.SkillIcons). 읽기만 하는 판: 열어도 싸움 · 섬은 그대로 돈다.
   한 스킬에 보이는 것: 그림 · 이름 · 키 · 잠김/열림 · 스킬 레벨 + 다음 레벨까지 경험치 · 이펙트 단계(1 · 2 · 3, skills.js tier) 띠
     · 내 사람 레벨에서의 숫자(피해 · 쿨타임 · 사거리) · 어디서 얻나(롤러코스터 과제 · XP_MINIGAME · XP_USE).
   왜 물인가 = 롤러코스터는 "물을 순환시켜 맑은 물이 흐르도록" 한다
     (자료/도로랜드-이야기책-웹툰-원문-2026-10-12.md 79행 · 자료/도로랜드-스토리-소개-자막.txt 영상 10:38).

   DL.SkillIcons = { svg(id) → '<svg …>', ids }   // 'basic' | 'dash' | 'bubble' | 'whirl' | 'tide' | 'dodge' | 'lock' | 'book' (선 그림, 색은 CSS stroke)
   DL.SkillBook  = { bind(src) → unbind(), bound() → bool, buttonHTML() → 책 단추(data-book · data-ui), open(src?), close(), toggle(src?), isOpen(), el() }
     src = { skills() → { dash: { level, xp } | 레벨 숫자, … }, personLevel() → 숫자, enabled?() → bool(K 가 먹히나) }
     bind: K(열기 · 닫기) · Esc(닫기)를 받는다. 마지막에 bind 한 것이 쓰인다(시연 흐름 위에 토벌 시험판이 얹혀도 겹치지 않게). */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function num(n) { return Math.round(n * 100) / 100; }

  /* ───────── 스킬 그림 (24칸 선 그림 — 섬 스킬 칸 · 새 스킬 카드 · 스킬북이 같이 쓴다) ───────── */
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
  DL.SkillIcons = { ids: Object.keys(ICON), svg: function (id) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[id] || ICON.basic) + '</svg>'; } };
  var svg = DL.SkillIcons.svg;

  /* ───────── 자료 ───────── */
  var ORDER = ['basic', 'dash', 'bubble', 'whirl', 'tide', 'dodge'];
  function SK() { return DL.Skills; }
  function info(id) {
    var S = SK();
    if (id === 'dodge') { var D = S.MOVE.dodge; return { id: 'dodge', key: 'D', name: '구르기', color: '#9fb4d8', desc: '누르면 커서 쪽으로 데굴! 구르는 동안 잠깐 안 맞아요', cd: D.cd, dist: D.dist, invuln: D.invuln }; }
    var s = S.get(id); return s ? Object.assign({}, s, id === 'basic' ? { key: '우클릭' } : {}) : null;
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
  function taskFor(id) { return (SK().coasterTasks || []).filter(function (t) { return t.unlock === id; })[0] || null; }

  /* ───────── 그리기 ───────── */
  var root = null, cur = null, sel = null, tick = 0, sig = '';
  function build() {
    root = document.createElement('section');
    root.className = 'sb'; root.setAttribute('data-ui', ''); root.setAttribute('data-skillbook', ''); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '스킬북');
    root.hidden = true;
    root.addEventListener('pointerdown', function (e) { e.stopPropagation(); });   // 판 위 클릭이 뒤의 섬 · 토벌로 새지 않게
    root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    root.addEventListener('click', function (e) {
      var x = e.target.closest('[data-sbx]'); if (x) { close(); return; }
      var r = e.target.closest('[data-sbrow]'); if (r) { sel = r.getAttribute('data-sbrow'); sig = ''; render(); }
    });
    document.body.appendChild(root);
  }
  function rowHTML(id, src, pl) {
    var I = info(id), st = stateOf(src, id), fixed = id === 'basic' || id === 'dodge', lock = !fixed && !(st.level > 0), S = SK();
    var tr = fixed ? 0 : S.tier(st.level), need = fixed || lock ? 0 : S.xpFor(st.level), k = need && isFinite(need) && st.xp != null ? Math.max(0, Math.min(1, st.xp / need)) : st.level >= S.MAX_LEVEL ? 1 : 0;
    return '<button type="button" class="sb-row' + (lock ? ' lock' : '') + (sel === id ? ' on' : '') + (tr ? ' t' + tr : '') + '" data-sbrow="' + id + '" data-lv="' + (fixed ? '' : st.level) + '" style="--sc:' + I.color + '">' +
      '<span class="sb-ic">' + svg(lock ? 'lock' : id) + '</span><span class="sb-rn"><b>' + esc(I.name) + '</b>' +
      (fixed ? '<small>처음부터 있어요</small>' : lock ? '<small>잠김</small>' : '<span class="sb-mini"><i style="width:' + Math.round(k * 100) + '%"></i></span>') + '</span>' +
      (fixed ? '' : lock ? '' : '<em class="sb-rl" style="--tc:' + S.TIERS[tr].color + '">Lv' + st.level + '</em>') + '<kbd>' + esc(I.key) + '</kbd></button>';
  }
  function detailHTML(id, src, pl) {
    var S = SK(), I = info(id), st = stateOf(src, id), fixed = id === 'basic' || id === 'dodge', lock = !fixed && !(st.level > 0), task = taskFor(id);
    var h = '<div class="sb-dh" style="--sc:' + I.color + '"><span class="sb-big">' + svg(id) + '</span><div><div class="sb-dn"><kbd>' + esc(I.key) + '</kbd><b>' + esc(I.name) + '</b>' +
      (fixed ? '' : lock ? '<em class="sb-tag lock">잠김</em>' : '<em class="sb-tag" style="--tc:' + S.TIERS[S.tier(st.level)].color + '">Lv' + st.level + '</em>') + '</div>' +
      '<p class="sb-desc">' + esc(I.desc || '') + '</p></div></div>';
    // 스킬 레벨 · 경험치
    if (!fixed) {
      var need = lock ? 0 : S.xpFor(st.level), max = st.level >= S.MAX_LEVEL;
      h += '<div class="sb-blk"><div class="sb-lab">스킬 레벨 <small>오를수록 이펙트 모양이 바뀌어요 · 피해는 그대로</small></div>';
      if (lock) h += '<p class="sb-lockp">아직 잠겨 있어요 — ' + (task ? '롤러코스터 과제 「' + esc(task.text) + '」를 깨면 열려요' : '다른 기구 과제로 열려요') + '</p>';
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
      (task ? '롤러코스터 미니게임 과제 「' + esc(task.text) + '」를 깨면 열려요.' : '롤러코스터 미니게임 과제를 깨면 열려요.') +
      '<br>미니게임에서 크게(과제 하나에 <b>+' + S.XP_MINIGAME + '</b>), 그냥 쓰면 조금(한 번에 <b>+' + S.XP_USE + '</b>) 올라요.</p></div>';
    else h += '<div class="sb-blk"><p class="sb-from">' + (id === 'basic' ? '우클릭한 상대에게 계속 쏴요. 레벨이 없고, 사람 레벨이 오르면 세져요.' : '<kbd>D</kbd> 를 누르면 커서 쪽으로 굴러요. 바닥이 빨갛게 차오르면 굴러서 피해요.') + '</p></div>';
    return h;
  }
  function render() {
    if (!root || !cur) return;
    var src = cur, pl = Math.max(1, Math.floor(+(src.personLevel && src.personLevel()) || 1)), S = SK();
    var s = JSON.stringify([sel, pl, ORDER.map(function (id) { var v = stateOf(src, id); return [v.level, v.xp]; })]);
    if (s === sig) return; sig = s;
    root.innerHTML = '<div class="sb-card">' +
      '<header class="sb-head"><span class="sb-hic">' + svg('book') + '</span><div class="sb-ht"><h2>스킬북</h2><small>롤러코스터 계열 · 물 스킬</small></div>' +
      '<div class="sb-me"><span>나 <b data-sbpl>Lv' + pl + '</b></span><span>체력 <b>' + fmt(S.hp(pl)) + '</b></span></div>' +
      '<button type="button" class="sb-x" data-sbx aria-label="스킬북 닫기">닫기 <kbd>K</kbd></button></header>' +
      '<div class="sb-body"><nav class="sb-list">' + ORDER.map(function (id) { return rowHTML(id, src, pl); }).join('') + '</nav>' +
      '<div class="sb-detail" data-sbdetail="' + sel + '">' + detailHTML(sel, src, pl) + '</div></div>' +
      '<footer class="sb-story">롤러코스터는 <b>물을 순환시켜 맑은 물이 흐르게</b> 해요. 그래서 롤러코스터에서 얻는 스킬은 모두 물이에요.</footer></div>';
  }

  /* ───────── 열기 · 닫기 · 키 ───────── */
  var srcs = [];
  function top() { return srcs[srcs.length - 1] || null; }
  function open(src) {
    cur = src || top(); if (!cur || !SK()) return false;
    if (!root) build();
    if (!sel) { var S = SK(); sel = (S.LIST.filter(function (s) { return stateOf(cur, s.id).level > 0; })[0] || S.LIST[0]).id; }
    sig = ''; render(); root.hidden = false; mark(true);
    clearInterval(tick); tick = setInterval(render, 400);   // 열어 둔 동안 경험치 · 레벨이 바뀌면 다시 그린다(바뀐 게 없으면 그대로)
    return true;
  }
  function close() { if (!root || root.hidden) return false; root.hidden = true; clearInterval(tick); tick = 0; mark(false); return true; }
  function mark(on) { [].forEach.call(document.querySelectorAll('[data-book]'), function (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); }   // 책 단추에 '열림' 표시
  function isOpen() { return !!root && !root.hidden; }
  function toggle(src) { return isOpen() ? (close(), false) : open(src); }
  window.addEventListener('keydown', function (e) {
    var s = top(); if (!s || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.code === 'KeyK') { if (e.repeat) return; if (!isOpen() && s.enabled && !s.enabled()) return; e.preventDefault(); toggle(s); return; }
    if (e.code === 'Escape' && isOpen()) { e.preventDefault(); e.stopImmediatePropagation(); close(); }   // Esc 는 먼저 스킬북만 닫는다(겨누기 취소 · 오프닝 넘기기로 새지 않게)
  }, true);
  function bind(src) {
    srcs.push(src);
    return function () { var i = srcs.indexOf(src); if (i >= 0) srcs.splice(i, 1); if (cur === src) { close(); cur = null; } };
  }

  // 스킬 칸 옆 책 단추(섬 · 토벌 같은 모양). 누르는 처리는 쓰는 쪽이 [data-book] 으로 단다
  function buttonHTML() { return '<button type="button" class="sb-btn' + (isOpen() ? ' on' : '') + '" data-book data-ui title="스킬북 (K)" aria-label="스킬북 (K)">' + svg('book') + '<kbd>K</kbd></button>'; }

  DL.SkillBook = { bind: bind, bound: function () { return srcs.length > 0; }, buttonHTML: buttonHTML, open: open, close: close, toggle: toggle, isOpen: isOpen, el: function () { return root; } };
})();
