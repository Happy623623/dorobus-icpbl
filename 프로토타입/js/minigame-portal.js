/* minigame-portal.js — 미니게임 모음 (G · 작은 지도 옆 단추, 기획/33 2절 · 영균 12/5 "미니게임 리스트 나오게 … 누르면 요약 나와서 바로 갈 수 있게").
   카드 하나 = 기구 하나(skills.js FAMILIES 여섯 줄). 진짜로 할 수 있는 판(롤러코스터 · 산성비)이 먼저.
   카드 = 기구 그림(계열 색) · 기구 이름 · 계열 이름 · 한 줄(F.line) · 얻는 스킬 넷(열렸으면 Lv, 아니면 자물쇠) · 걸리는 시간 · [바로 가기].
   게임 메뉴처럼 — 흐름 띠 · 단계 번호 · 설명 글 덩어리를 넣지 않는다(영균 12/5 "PPT 아님"). G · Esc · × = 닫기. 뿌리에 data-ui(마우스를 가둔 동안에도 화면 판으로 본다).
   바로 가기 = 닫고 src.go(famId) — 그 기구 앞으로 옮겨 그 기구의 E 와 같은 길(raid-flow.js interact)로 연다. 여기서 미니게임을 직접 열지 않는다.

   DL.MinigamePortal.bind(src)   src = { enabled() → 열어도 되나, skills() → player.skills, go(famId), onOpen?(on) }
   DL.MinigamePortal.open() · close() · toggle() · isOpen() · cards() → 시험용 [{ id, ride, name, color, time, ready, skills: [{ id, level }] }] */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var SK = function () { return DL.Skills; };
  // 진짜로 할 수 있는 판과 걸리는 시간(코스터 = 레일 나르기 한 판 · 산성비 = 30초 타자 판). 나머지 기구는 아직 준비 중
  var PLAY = { coaster: '1~2분', rain: '30초' };
  var SOON = '준비 중';

  /* ───── 카드 머리 그림: 기구 생김새를 줄인 흰 도형(160×90) — 배경은 계열 색(CSS --fc) ───── */
  var ART = {
    // 롤러코스터: 오르내리는 레일 · 기둥 · 앞차
    coaster: '<path d="M6 74 C30 74 34 22 56 22 S82 62 102 62 S128 30 154 30" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' +
      '<g stroke="#fff" stroke-opacity=".55" stroke-width="3"><path d="M56 26 V86 M102 66 V86 M140 34 V86 M30 52 V86"/></g>' +
      '<g transform="translate(46 8) rotate(-4)"><rect width="22" height="13" rx="5" fill="#fff"/><circle cx="6" cy="14" r="2.6" fill="#fff"/><circle cx="16" cy="14" r="2.6" fill="#fff"/></g>',
    // 산성비: 비구름 · 떨어지는 빗방울
    rain: '<g fill="#fff"><circle cx="62" cy="34" r="16"/><circle cx="84" cy="26" r="20"/><circle cx="106" cy="36" r="14"/><rect x="50" y="34" width="68" height="16" rx="8"/></g>' +
      '<g fill="#fff" fill-opacity=".8"><path d="M58 60 q4 7 0 10 q-4 -3 0 -10z"/><path d="M80 66 q4 7 0 10 q-4 -3 0 -10z"/><path d="M102 58 q4 7 0 10 q-4 -3 0 -10z"/><path d="M70 76 q3 5 0 8 q-3 -3 0 -8z"/><path d="M92 78 q3 5 0 8 q-3 -3 0 -8z"/></g>',
    // 관람차: 바퀴 · 살 · 칸 · 다리 · 해
    wheel: '<circle cx="130" cy="18" r="9" fill="#fff" fill-opacity=".7"/><g fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"><circle cx="76" cy="42" r="30"/>' +
      '<path d="M76 12 V72 M46 42 H106 M55 21 L97 63 M97 21 L55 63"/><path d="M62 86 L76 42 L90 86"/></g>' +
      '<g fill="#fff"><circle cx="76" cy="12" r="5"/><circle cx="106" cy="42" r="5"/><circle cx="76" cy="72" r="5"/><circle cx="46" cy="42" r="5"/><circle cx="76" cy="42" r="4"/></g>',
    // 하모니아: 톱니바퀴 · 음표 · 빛줄기
    harmonia: '<g fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"><path d="M10 30 H150 M10 40 H150 M10 50 H150"/></g>' +
      '<g transform="translate(58 52)"><circle r="20" fill="none" stroke="#fff" stroke-width="7" stroke-dasharray="8 6"/><circle r="12" fill="#fff"/><circle r="5" fill="currentColor"/></g>' +
      '<g fill="#fff"><ellipse cx="104" cy="58" rx="7" ry="5.5" transform="rotate(-20 104 58)"/><path d="M110 56 V22 L128 28 V34 L114 30 V56z"/><ellipse cx="128" cy="66" rx="5.5" ry="4.5" transform="rotate(-20 128 66)"/><rect x="131" y="38" width="3" height="28"/></g>',
    // 전광판: 다리 달린 판 · 점 글자(몇 칸 켜짐)
    board: '<rect x="28" y="12" width="104" height="56" rx="8" fill="#fff"/><rect x="36" y="20" width="88" height="40" rx="4" fill="currentColor" fill-opacity=".35"/>' +
      '<g fill="#fff">' + (function () { var s = '', on = [0, 1, 2, 7, 9, 12, 13, 14, 16, 19, 23, 26, 27, 28, 30, 33, 37, 38]; for (var i = 0; i < 40; i++) if (on.indexOf(i) >= 0) s += '<circle cx="' + (42 + (i % 10) * 8.6) + '" cy="' + (26 + Math.floor(i / 10) * 9) + '" r="2.6"/>'; return s; })() + '</g>' +
      '<path d="M50 68 V86 M110 68 V86" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
    // 사파리: 기린 · 나무
    safari: '<g fill="#fff" fill-opacity=".6"><circle cx="128" cy="34" r="16"/><rect x="125" y="44" width="6" height="42" rx="3"/></g>' +
      '<g fill="#fff"><ellipse cx="62" cy="60" rx="24" ry="12"/><path d="M76 56 L90 16 L98 18 L86 60z"/><ellipse cx="96" cy="16" rx="10" ry="6" transform="rotate(-15 96 16)"/>' +
      '<rect x="44" y="64" width="5" height="22" rx="2.5"/><rect x="56" y="66" width="5" height="20" rx="2.5"/><rect x="68" y="66" width="5" height="20" rx="2.5"/><rect x="78" y="64" width="5" height="22" rx="2.5"/><path d="M90 9 v-6 M95 8 v-6" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></g>' +
      '<g fill="currentColor" fill-opacity=".35"><circle cx="56" cy="58" r="3.5"/><circle cx="68" cy="54" r="3"/><circle cx="72" cy="64" r="3"/><circle cx="84" cy="40" r="2.5"/></g>'
  };
  function art(id) { return '<svg viewBox="0 0 160 90" aria-hidden="true">' + (ART[id] || '<circle cx="80" cy="45" r="24" fill="#fff"/>') + '</svg>'; }

  var src = null, root = null, lastFocus = null;
  function isOpen() { return !!root; }
  function can() { return !!src && (!src.enabled || !!src.enabled()); }
  // 카드 차례 = 진짜 판 먼저, 나머지는 도감(FAMILIES) 차례 그대로
  function fams() { var F = (SK() && SK().FAMILIES) || []; return F.filter(function (f) { return PLAY[f.id]; }).concat(F.filter(function (f) { return !PLAY[f.id]; })); }
  function lvOf(skills, id) { var v = skills && skills[id]; return typeof v === 'number' ? v : v ? +v.level || 0 : 0; }
  function cards() {
    var skills = src && src.skills ? src.skills() : {};
    return fams().map(function (f) { return { id: f.id, ride: f.ride, name: f.name, color: f.color, time: PLAY[f.id] || SOON, ready: !!PLAY[f.id], skills: f.skills.map(function (id) { return { id: id, level: lvOf(skills, id) }; }) }; });
  }
  function cardHTML(c) {
    var F = SK().family(c.id), svg = DL.SkillIcons ? DL.SkillIcons.svg : function () { return ''; };
    var ic = c.skills.map(function (s) {
      var I = SK().get(s.id) || {}, on = s.level > 0;
      return '<li class="' + (on ? 'on' : '') + '" style="--sc:' + esc(I.color || c.color) + '" title="' + esc(I.name || '') + '"><span class="mp-ic">' + svg(on ? s.id : 'lock') + '</span><small>' + (on ? 'Lv' + s.level : '') + '</small></li>';
    }).join('');
    return '<li class="mp-card' + (c.ready ? ' ready' : '') + '" data-mpcard="' + c.id + '" style="--fc:' + esc(c.color) + '">' +
      '<div class="mp-art">' + art(c.id) + '<span class="mp-time' + (c.ready ? '' : ' soon') + '">' + esc(c.time) + '</span></div>' +
      '<div class="mp-body"><h3>' + esc(c.ride) + '</h3><span class="mp-fam">' + esc(c.name) + ' 스킬</span>' +
      '<p class="mp-line">' + esc(F ? F.line : '') + '</p><ul class="mp-skills">' + ic + '</ul>' +
      '<button type="button" class="mp-go" data-mpgo="' + c.id + '">바로 가기</button></div></li>';
  }

  function open() {
    if (root || !can()) return false;
    lastFocus = document.activeElement;
    root = document.createElement('div');
    root.className = 'mp'; root.setAttribute('data-ui', ''); root.setAttribute('data-mgportal', '');
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', '미니게임');
    root.innerHTML = '<div class="mp-box"><header class="mp-h"><h2>미니게임</h2>' +
      '<button type="button" class="mp-x" data-mpclose aria-label="닫기">×<kbd>G</kbd></button></header>' +
      '<ul class="mp-grid">' + cards().map(cardHTML).join('') + '</ul></div>';
    document.body.appendChild(root);
    root.querySelector('[data-mpclose]').addEventListener('click', function (e) { e.stopPropagation(); close(); });
    root.addEventListener('pointerdown', function (e) { if (e.target === root) close(); });   // 바깥(어두운 곳) 누르면 닫힘
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mpgo]'); if (!b) return;
      var id = b.getAttribute('data-mpgo'); close(); if (src && src.go) src.go(id);
    });
    var first = root.querySelector('[data-mpgo]'); if (first) try { first.focus({ preventScroll: true }); } catch (e) { /* */ }
    if (src.onOpen) src.onOpen(true);
    return true;
  }
  function close() {
    if (!root) return false;
    root.remove(); root = null;
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* */ }
    lastFocus = null;
    if (src && src.onOpen) src.onOpen(false);
    return true;
  }
  function toggle() { return isOpen() ? (close(), false) : open(); }

  // G = 열기 · 닫기, Esc = 닫기. 열린 동안 이 두 키는 섬 조작 · 다른 판으로 새지 않는다(나머지 섬 단축키는 쓰는 쪽이 isOpen 을 보고 쉰다)
  //   열린 동안 Esc · Tab 은 글 칸(채팅)보다 먼저 본다 — Esc 는 어디에 있든 닫고, Tab 은 판 안에서만 돈다(뒤 메뉴 · 채팅으로 새지 않게, Codex 12/5 G6). G 는 글 칸이면 글자로
  window.addEventListener('keydown', function (e) {
    if (!src || e.ctrlKey || e.metaKey || e.altKey) return;
    if (root && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) close(); return; }
    if (root && DL.util.trapTab(root, e)) { e.stopImmediatePropagation(); return; }
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (root && e.code === 'KeyG') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) close(); return; }
    if (e.code === 'KeyG' && !e.repeat && can()) { e.preventDefault(); e.stopImmediatePropagation(); open(); }
  }, true);

  DL.MinigamePortal = { bind: function (s) { src = s; }, open: open, close: close, toggle: toggle, isOpen: isOpen, cards: cards };
})();
