/* ui.js — 화면 전환, 시작·대시보드·마이룸·섬 HUD, 채팅, 패널(R·T·I), 결과 카드, 단계 배너, 시즌, 시연 도구, 길잡이 (주인: C)
   흐름(무엇을 언제)은 main.js가 정한다. 여기는 그리는 일과 버튼이 보내는 이벤트만. */
(function () {
  'use strict';
  var DL = window.DL;
  var U = DL.util, el = U.el;
  function data() { return DL.data; }
  function S() { return DL.state; }

  /* ───────── 아이콘 (인라인 SVG) ───────── */
  var ICON = {
    home: '<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>',
    grid: '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.5" fill="currentColor" stroke="none"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1.5" fill="currentColor" stroke="none"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.5" fill="currentColor" stroke="none"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.5" fill="currentColor" stroke="none"/>',
    chat: '<path d="M4 5h16v11H9.5L5 20V16H4z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.7.3-1.2.9-1.2 1.7v.4"/><circle cx="12" cy="17" r=".7" fill="currentColor"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    exit: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M3.5 12H14"/><path d="m10 8 4 4-4 4"/>',
    people: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="16.6" cy="8.6" r="2.6"/><path d="M15.6 13.7A4.6 4.6 0 0 1 21 18.3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.6 6.6 8.4 6 8.4-6"/>',
    pad: '<path d="M7 8h10a4 4 0 0 1 4 4.2l-.3 3.6a2.3 2.3 0 0 1-4 1.3L15 15H9l-1.7 2.1a2.3 2.3 0 0 1-4-1.3L3 12.2A4 4 0 0 1 7 8z"/><path d="M8 10.5v3.2M6.4 12.1h3.2"/><circle cx="15.5" cy="11.2" r=".7" fill="currentColor"/><circle cx="17.2" cy="13" r=".7" fill="currentColor"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    bag: '<path d="M5 8.5h14l-1.1 11.5H6.1z" fill="currentColor" stroke="none"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
    book: '<path d="M6 3.5h10.5A2.5 2.5 0 0 1 19 6v14.5H8.5A2.5 2.5 0 0 1 6 18z" fill="currentColor" stroke="none"/><path d="M9.5 8h6M9.5 11h4" stroke="#A3ABBA"/>',
    trophy: '<path d="M8 4h8v5.5a4 4 0 0 1-8 0z" fill="currentColor" stroke="none"/><path d="M8 6H5.2a3 3 0 0 0 3 4.4M16 6h2.8a3 3 0 0 1-3 4.4"/><path d="M12 13.5v4M8.5 20.5h7"/>',
    smile: '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="M8.6 13.8a4 4 0 0 0 6.8 0" stroke="#A3ABBA"/><circle cx="9.2" cy="10" r="1" fill="#A3ABBA" stroke="none"/><circle cx="14.8" cy="10" r="1" fill="#A3ABBA" stroke="none"/>',
    smileLine: '<circle cx="12" cy="12" r="9"/><path d="M8.6 14a4 4 0 0 0 6.8 0"/><circle cx="9.2" cy="10" r=".8" fill="currentColor"/><circle cx="14.8" cy="10" r=".8" fill="currentColor"/>',
    paw: '<ellipse cx="12" cy="16" rx="4.6" ry="3.8" fill="currentColor" stroke="none"/><circle cx="6.5" cy="10.5" r="1.9" fill="currentColor" stroke="none"/><circle cx="17.5" cy="10.5" r="1.9" fill="currentColor" stroke="none"/><circle cx="9.5" cy="6.8" r="1.9" fill="currentColor" stroke="none"/><circle cx="14.5" cy="6.8" r="1.9" fill="currentColor" stroke="none"/>',
    image: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m4.5 16 4.2-4.2 4 4 2.6-2.6 4.2 4.2"/>',
    send: '<path d="M4.5 11.5 20 4.5l-5.2 15-3-6.6z" fill="currentColor"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    chev: '<path d="m6 9.5 6 6 6-6"/>',
    camera: '<path d="M4 8.5h3l2-3h6l2 3h3V19H4z"/><circle cx="12" cy="13.2" r="3.4"/>',
    sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.6a7.6 7.6 0 0 1 0 10.8"/>',
    mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
    wheel: '<circle cx="12" cy="10.5" r="7"/><circle cx="12" cy="10.5" r="1.3"/><path d="M12 3.5v14M5 10.5h14M7 5.5l10 10M17 5.5l-10 10"/><path d="M8.2 21 12 12l3.8 9"/>',
    coaster: '<path d="M2.5 17.5c3 0 4-9 8-9s4 6 7 6 2.6-4.5 4-4.5"/><path d="M4.5 17.5V21M10.5 11v10M17.5 15v6"/>',
    harmonia: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.6" cy="17.5" r="2.4"/><circle cx="16.6" cy="15.5" r="2.4"/>',
    star: '<path d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 18.9l1-5.4-4-3.8 5.4-.7z"/>',
    // 개념 도감: 펼친 책 + 가운데 접힌 자리, 오른쪽 장에 카드 한 장
    codex: '<path d="M12 6.2C9.8 4.8 6.6 4.4 3.5 5v13.2c3.1-.6 6.3-.2 8.5 1.3 2.2-1.5 5.4-1.9 8.5-1.3V5c-3.1-.6-6.3-.2-8.5 1.2z"/><path d="M12 6.2v13.3"/><rect x="14.3" y="8.6" width="3.8" height="5" rx=".8" fill="currentColor" stroke="none"/>',
    safari: '<path d="M4 15.5V12l2.2-4.2h9.4L18.5 12h1.5v3.5z"/><circle cx="7.6" cy="16.6" r="1.9"/><circle cx="16.2" cy="16.6" r="1.9"/><path d="M7.3 11.6h9"/>'
  };

  function icon(name, cls) {
    return el('svg', { 'class': 'i' + (cls ? ' ' + cls : ''), viewBox: '0 0 24 24', 'aria-hidden': 'true', html: ICON[name] || '' });
  }
  function mIcon(machine) { return icon(machine === 'coaster' ? 'coaster' : machine === 'harmonia' ? 'harmonia' : machine === 'safari' ? 'safari' : 'wheel'); }
  // 오늘의 고장 표시: 복습 초록 · 미리 보기 파랑 · 친구 출제 분홍 · 공방 회색 (13-4-2)
  var MARK_CLASS = { '복습': 'm-review', '미리 보기': 'm-preview', '친구 출제': 'm-friend', '공방': 'm-forge' };
  function markPill(mark) {
    if (!mark) return null;
    return el('span', { 'class': 'mark ' + (MARK_CLASS[mark] || 'm-forge') }, mark);
  }
  function faultMeta(f) {
    var bits = [];
    if (f.conceptName) bits.push((f.level ? '레벨 ' + f.level + ' · ' : '') + f.conceptName);
    if (f.author) bits.push(f.own ? '내가 낸 고장' : f.author + particle(f.author, '이', '가') + ' 냄');
    if (f.solvedBy) bits.push(f.solvedBy.join('·') + particle(f.solvedBy[f.solvedBy.length - 1], '이', '가') + ' 풀었어요');
    return bits.join(' · ');
  }

  var LOGO = '<svg viewBox="0 0 44 30" aria-hidden="true"><g fill="currentColor"><rect x="0" y="3.5" width="17" height="5" rx="2.5"/><rect x="5" y="12.5" width="13" height="5" rx="2.5"/><rect x="2" y="21.5" width="15" height="5" rx="2.5"/><path d="M18 1.5h8.5a13.5 13.5 0 0 1 0 27H18z"/></g><circle cx="32" cy="23.5" r="5.4" fill="#fff"/><circle cx="32" cy="23.5" r="3.4" fill="#A9C6FF"/></svg>';
  var KID = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 8V4" stroke="#4E9E6A" stroke-width="1.6" stroke-linecap="round"/><circle cx="16" cy="3.4" r="1.7" fill="#4E9E6A"/><rect x="8.5" y="8" width="15" height="20" rx="7.5" fill="#7CC79A"/><rect x="11" y="12.5" width="10" height="5.2" rx="2.6" fill="#E9F8EE"/><circle cx="13.6" cy="15.1" r="1" fill="#2F6B47"/><circle cx="18.4" cy="15.1" r="1" fill="#2F6B47"/></svg>';
  var CELL = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 1.8 17 5.9v8.2L10 18.2 3 14.1V5.9z" fill="#3F6FD8"/><path d="M10 5.2l4 2.4v4.8l-4 2.4-4-2.4V7.6z" fill="#CFE0FF"/></svg>';

  /* ───────── 작은 도움 함수 ───────── */
  function friendColor(name) {
    if (name === 'me' || name === S().player.name) return S().player.color;
    var f = data().friendByName(name);
    return f ? f.color : '#C9D1E2';
  }
  function displayName(from) { return from === 'me' ? S().player.name : from; }
  function stars(n) { return el('span', { 'class': 'stars', 'aria-label': '별 ' + n + '개' }, data().stars(n)); }
  function secondsText(s) {
    s = Math.max(0, Math.round(s || 0));
    var m = Math.floor(s / 60), r = s % 60;
    return m ? (m + '분 ' + (r ? r + '초' : '')).trim() : r + '초';
  }
  function particle(word, withBatchim, without) {   // 받침에 맞는 조사
    var ch = String(word).charCodeAt(String(word).length - 1);
    if (ch < 0xAC00 || ch > 0xD7A3) return without;
    return ((ch - 0xAC00) % 28) ? withBatchim : without;
  }
  function stageLabel(m) { return m.stage >= 4 ? '다 살렸어요' : m.stage + '단계'; }

  // 전화번호·@아이디·메일·긴 숫자 가리기
  function mask(t) {
    return String(t == null ? '' : t)
      .replace(/(01[016789])[\s.\-]?\d{3,4}[\s.\-]?\d{4}/g, '$1-****-****')
      .replace(/\b0\d{1,2}[\s.\-]\d{3,4}[\s.\-]\d{4}\b/g, '0**-****-****')
      .replace(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g, '***@***')
      .replace(/@[A-Za-z0-9_.]{2,}/g, '@***')
      .replace(/\d{9,}/g, function (m) { return m.replace(/\d/g, '*'); });
  }

  function world() { return DL.World || null; }
  function safe(fn) { try { var r = fn(); if (r && r.catch) r.catch(function () {}); return r; } catch (e) { return null; } }

  /* ───────── 관람차 미터 SVG (12칸 호 = lines) ───────── */
  var GONDOLA = ['#FFD27A', '#8EC5FF', '#F7A8B8', '#9AE0C8', '#FFB38A', '#B9A6F2'];
  function pt(cx, cy, r, deg) { var a = deg * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
  function wheelSVG(w, opts) {
    opts = opts || {};
    var cx = 50, cy = 50, R = 36;
    var svg = el('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    var spin = el('g', { 'class': 'wheel-spin' });
    var faultLine = opts.faultLine;  // 0-based, 깜빡일 줄
    for (var i = 0; i < 12; i++) {
      var mid = -90 + i * 30;
      var a0 = mid - 13, a1 = mid + 13;
      var p0 = pt(cx, cy, R, a0), p1 = pt(cx, cy, R, a1), pm = pt(cx, cy, R, mid);
      var d = 'M' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + ' A' + R + ' ' + R + ' 0 0 1 ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2);
      var fill;
      if (w.stage >= 2) fill = U.clamp((w.stage >= 4 ? 1 : w.progress / w.goal) * 12 - i, 0, 1);
      else fill = U.clamp((w.lines[i] || 0) / 10, 0, 1);
      spin.appendChild(el('line', { x1: cx, y1: cy, x2: pm[0].toFixed(2), y2: pm[1].toFixed(2), stroke: '#CBD3E3', 'stroke-width': 1.2 }));
      spin.appendChild(el('path', { d: d, fill: 'none', stroke: w.stage >= 2 ? '#FFE3A3' : '#DCE3F0', 'stroke-width': 7, 'stroke-linecap': 'butt' }));
      if (fill > 0) spin.appendChild(el('path', { d: d, fill: 'none', stroke: '#FFC24B', 'stroke-width': 7, pathLength: 1, 'stroke-dasharray': fill.toFixed(3) + ' 1' }));
      if (faultLine === i && w.stage === 1 && fill < 1) {
        var pe = pt(cx, cy, R, a0 + 26 * fill + 1.3);
        spin.appendChild(el('circle', { cx: pe[0].toFixed(2), cy: pe[1].toFixed(2), r: 2.6, fill: '#FFC24B', 'class': 'wheel-blink' }));
      }
      var full = w.stage >= 2 || (w.lines[i] || 0) >= 10;
      var pg = pt(cx, cy, R + 9, mid);
      spin.appendChild(el('circle', { cx: pg[0].toFixed(2), cy: pg[1].toFixed(2), r: 4, fill: full ? GONDOLA[i % 6] : '#fff', stroke: full ? 'none' : '#C3CCDD', 'stroke-width': 1.2 }));
    }
    spin.appendChild(el('circle', { cx: cx, cy: cy, r: 5, fill: '#fff', stroke: '#B8C2D6', 'stroke-width': 1.5 }));
    svg.appendChild(spin);
    if (w.stage >= 3 && !DL.reducedMotion) {
      spin.appendChild(el('animateTransform', { attributeName: 'transform', type: 'rotate', from: '0 50 50', to: '360 50 50', dur: '40s', repeatCount: 'indefinite' }));
    }
    return svg;
  }

  // 결과·기념물용: 밤에 불 켜진 관람차 미니어처
  function miniatureSVG() {
    var svg = el('svg', { viewBox: '0 0 220 200', 'aria-hidden': 'true' });
    var cx = 110, cy = 92, R = 70;
    svg.appendChild(el('path', { d: 'M70 190 110 92 150 190', fill: 'none', stroke: '#5A6690', 'stroke-width': 5, 'stroke-linecap': 'round' }));
    svg.appendChild(el('rect', { x: 52, y: 186, width: 116, height: 8, rx: 4, fill: '#3A4570' }));
    svg.appendChild(el('circle', { cx: cx, cy: cy, r: R, fill: 'none', stroke: '#FFC24B', 'stroke-width': 2.5, opacity: .9 }));
    svg.appendChild(el('circle', { cx: cx, cy: cy, r: R - 10, fill: 'none', stroke: '#FFC24B', 'stroke-width': 1, opacity: .45 }));
    for (var i = 0; i < 12; i++) {
      var a = -90 + i * 30;
      var p = pt(cx, cy, R, a);
      svg.appendChild(el('line', { x1: cx, y1: cy, x2: p[0], y2: p[1], stroke: '#FFC24B', 'stroke-width': 1, opacity: .55 }));
      for (var b = 1; b <= 10; b++) {
        var q = pt(cx, cy, R * b / 10.5, a);
        svg.appendChild(el('circle', { cx: q[0].toFixed(1), cy: q[1].toFixed(1), r: 1.3, fill: '#FFD889' }));
      }
      svg.appendChild(el('rect', { x: (p[0] - 6).toFixed(1), y: (p[1] - 3).toFixed(1), width: 12, height: 10, rx: 3, fill: GONDOLA[i % 6], stroke: i === 2 ? '#fff' : 'none', 'stroke-width': 1.5 }));
    }
    svg.appendChild(el('circle', { cx: cx, cy: cy, r: 6, fill: '#FFE3A3' }));
    return svg;
  }

  /* ───────── 뿌리 노드 ───────── */
  var R = {};
  var refreshers = [];      // 상태가 바뀌면 다시 그릴 것들
  var refreshQueued = false;
  function onRefresh(fn) { refreshers.push(fn); return fn; }
  function dropRefresh(fn) { var i = refreshers.indexOf(fn); if (i >= 0) refreshers.splice(i, 1); }
  function refreshAll() {
    refreshQueued = false;
    refreshers.slice().forEach(function (fn) { try { fn(); } catch (e) { console.error('[UI] 다시 그리기 오류', e); } });
  }

  /* ───────── 길잡이 ───────── */
  var GUIDE = [['dashboard', '도로버스'], ['room', '마이룸'], ['island', '가상의 섬'], ['repair', '함께 고치기'], ['record', '기록'], ['stage', '단계']];
  var guideNow = 'dashboard';
  var guideSeen = {};
  function guideEl() {
    var ol = el('ol', { 'class': 'guide', 'aria-label': '지금 어디까지 왔나' });
    function draw() {
      ol.innerHTML = '';
      GUIDE.forEach(function (g) {
        var cls = g[0] === guideNow ? 'now' : guideSeen[g[0]] ? 'seen' : '';
        ol.appendChild(el('li', { 'class': cls, 'aria-current': g[0] === guideNow ? 'step' : null }, g[1]));
      });
    }
    draw();
    ol._draw = draw;
    return ol;
  }
  function setGuide(step) {
    guideNow = step;
    guideSeen[step] = true;
    U.$$('.guide').forEach(function (o) { if (o._draw) o._draw(); });
  }

  /* ───────── 왼쪽 세로 바 ───────── */
  function leftBar(space) {
    var soundBtn;
    function soundIcon() { soundBtn.innerHTML = ''; soundBtn.appendChild(icon(DL.audio.muted ? 'mute' : 'gear')); }
    var bar = el('nav', { 'class': 'lbar', 'aria-label': '마이룸 메뉴' },
      el('div', { 'class': 'avatar', title: S().player.name, html: KID }),
      el('button', { type: 'button', 'aria-label': space === 'island' ? '마이룸으로' : '마이룸', 'data-tip': space === 'island' ? '마이룸으로' : '마이룸', onclick: function () {
        if (space === 'island') DL.emit('nav', { to: 'room' }); else UI.toast('지금 마이룸이에요');
      } }, icon('home')),
      el('button', { type: 'button', 'aria-label': '메뉴', 'data-tip': '메뉴', onclick: function () { UI.openPanel('menu'); } }, icon('grid')),
      el('button', { type: 'button', 'class': 'lbar-codex', 'aria-label': '개념 도감 (G)', 'data-tip': '개념 도감 · G', onclick: function () { UI.openPanel('G'); } }, icon('codex')),
      el('div', { 'class': 'sp' }),
      el('button', { type: 'button', 'class': 'on', 'aria-label': '채팅 열고 닫기', 'data-tip': '채팅', onclick: function () { UI.toggleChat(); } }, icon('chat')),
      el('button', { type: 'button', 'aria-label': '조작 도움말', 'data-tip': '도움말', onclick: function () { UI.openPanel('help'); } }, icon('help')),
      soundBtn = el('button', { type: 'button', 'aria-label': '소리 켜고 끄기', 'data-tip': '소리', onclick: function () {
        DL.audio.muted = !DL.audio.muted; soundIcon();
        UI.toast(DL.audio.muted ? '소리를 껐어요' : '소리를 켰어요');
      } }),
      el('button', { type: 'button', 'class': 'exit', 'aria-label': space === 'island' ? '마이룸으로' : '마이룸에서 나가기', 'data-tip': space === 'island' ? '마이룸으로' : '나가기', onclick: function () {
        if (space === 'island') { DL.emit('nav', { to: 'room' }); return; }
        UI.confirm({ icon: 'exit', title: '마이룸에서 나가기', text: '마이룸에서 나가 대시보드로 이동해요.', ok: '나가기', cancel: '취소', danger: true })
          .then(function (yes) { if (yes) DL.emit('nav', { to: 'dashboard' }); });
      } }, icon('exit'))
    );
    soundIcon();
    return bar;
  }

  /* ───────── 채팅 ───────── */
  var chat = { root: null, log: null, input: null, pop: null, open: true };
  var chatHistory = [];   // 화면을 옮겨도 남게 기록해 둔다

  function chatLine(p) {
    var from = p.from || 'system';
    var text = mask(p.text);
    var kind = p.kind || (from === 'system' ? 'system' : 'chat');
    if (from === 'sign') {
      if (kind === 'news') return el('div', { 'class': 'msg sign news' }, el('span', { 'class': 'msg-name' }, '밤사이 소식'), text);
      return el('div', { 'class': 'msg sign' }, el('span', { 'class': 'msg-name' }, '전광판'), text);
    }
    if (from === 'system' || kind === 'system') {
      return el('div', { 'class': 'msg sys' }, text);
    }
    var name = displayName(from);
    var dot = el('i', { 'class': 'msg-dot', style: { background: friendColor(from) } });
    if (kind === 'help') {
      var go = p.machine ? el('button', { type: 'button', onclick: function () { DL.emit('nav', { to: 'island', focus: p.machine }); } }, '가 보기') : null;
      return el('div', { 'class': 'msg help' }, el('span', { 'class': 'help-tag' }, '도와줘'), dot, el('b', { 'class': 'msg-name' }, name), el('span', { 'class': 'msg-text' }, text), go);
    }
    if (kind === 'emote') {
      return el('div', { 'class': 'msg emote' }, dot, el('b', { 'class': 'msg-name' }, name), text);
    }
    return el('div', { 'class': 'msg' + (from === 'me' ? ' me' : '') + (kind === 'quick' ? ' quick' : '') },
      dot, el('b', { 'class': 'msg-name' }, name), el('span', { 'class': 'msg-text' }, text));
  }

  function chatAppend(p) {
    chatHistory.push(p);
    if (chatHistory.length > 120) chatHistory.shift();
    if (!chat.log) return;
    var atBottom = chat.log.scrollHeight - chat.log.scrollTop - chat.log.clientHeight < 40;
    chat.log.appendChild(chatLine(p));
    while (chat.log.childNodes.length > 80) chat.log.removeChild(chat.log.firstChild);
    if (atBottom || p.from === 'me') chat.log.scrollTop = chat.log.scrollHeight;
  }

  function sendChat() {
    var t = chat.input.value.trim();
    if (!t) return;
    chat.input.value = '';
    chatAppend({ from: 'me', text: t, kind: 'chat' });
    var W = world();
    if (W && W.bots && W.bots.say) safe(function () { return W.bots.say('me', mask(t)); });
    DL.emit('chat:send', { text: t });
  }

  function emoteMe(e) {
    chatAppend({ from: 'me', text: e.symbol + ' ' + e.label, kind: 'emote' });
    var W = world();
    if (W && W.bots && W.bots.emote) safe(function () { return W.bots.emote('me', e.symbol); });
    if (chat.pop) chat.pop.hidden = true;
  }

  function chatEl(space) {
    chat.log = el('div', { 'class': 'chat-log', role: 'log', 'aria-label': '채팅' });
    chatHistory.forEach(function (p) { chat.log.appendChild(chatLine(p)); });
    chat.input = el('input', { type: 'text', placeholder: '채팅을 입력해 주세요', maxlength: 80, 'aria-label': '채팅 입력',
      onkeydown: function (e) {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendChat(); }
        if (e.key === 'Escape') chat.input.blur();
      },
      onkeyup: function (e) { e.stopPropagation(); }
    });
    chat.pop = el('div', { 'class': 'emote-pop', hidden: true, role: 'menu', 'aria-label': '감정표현' },
      data().emotes.map(function (e) { return el('button', { type: 'button', title: e.label, 'aria-label': e.label, onclick: function () { emoteMe(e); } }, e.symbol); }));
    var row = el('div', { 'class': 'chat-in' },
      el('button', { type: 'button', 'class': 'chat-toggle chat-emote', 'aria-label': '채팅 기록 보기', onclick: function () { chat.root.classList.toggle('open'); } }, icon('chat', 's')),
      chat.input,
      space === 'island' ? el('button', { type: 'button', 'class': 'chat-emote', 'aria-label': '감정표현 (V)', title: '감정표현 (V)', onclick: function () { chat.pop.hidden = !chat.pop.hidden; } }, icon('smileLine', 's')) : null,
      el('button', { type: 'button', 'class': 'chat-send', 'aria-label': '보내기', onclick: sendChat }, icon('send', 's'))
    );
    chat.root = el('section', { 'class': 'chat', 'aria-label': '채팅' }, chat.log, row, chat.pop);
    chat.root.hidden = !chat.open;
    setTimeout(function () { if (chat.log) chat.log.scrollTop = chat.log.scrollHeight; }, 0);
    return chat.root;
  }

  /* ───────── 전광판 띠 메시지 ───────── */
  var news = [];   // 최근 소식(띠에 계속 돈다)
  function signMessages() {
    var st = S();
    var msgs = [];
    st.faultsToday.forEach(function (f) { if (f.status !== 'done' && !f.own) msgs.push((f.mark ? f.mark + ' · ' : '') + data().sign.faultLine(f)); });
    if (!msgs.length) msgs.push('오늘의 고장을 모두 고쳤어요. 내일 아침 새 고장이 올라와요');
    news.slice(-3).forEach(function (n) { msgs.push(n); });
    var w = st.machines.wheel;
    msgs.push(w.stage >= 4 ? '관람차 · 다 살렸어요' : '관람차 ' + w.stage + '단계 ' + w.progress + '/' + w.goal);
    msgs.push(data().sign.online(st.online));
    return msgs;
  }

  /* ───────── HUD ───────── */
  var hud = { space: null, ticker: null, hint: null, tip: null, hintId: null, refresh: null, ride: null };

  function clearHUD() {
    if (hud.ticker) { hud.ticker.destroy(); hud.ticker = null; }
    if (hud.refresh) { dropRefresh(hud.refresh); hud.refresh = null; }
    R.hud.innerHTML = '';
    hud.space = null; hud.hint = null; hud.tip = null; hud.hintId = null; hud.ride = null;
    chat.root = chat.log = chat.input = chat.pop = null;
    document.body.classList.remove('is-repair');
  }

  function meterEl() {
    var box = el('button', { type: 'button', 'class': 'meter', 'aria-label': '관람차 단계 보기' });
    box.addEventListener('click', function () { UI.openPanel('stages'); });
    function draw() {
      var st = S(), w = st.machines.wheel, c = st.machines.coaster, h = st.machines.harmonia;
      var fl = null;
      st.faultsToday.forEach(function (f) { if (f.machine === 'wheel' && f.status !== 'done') fl = (f.line || 3) - 1; });
      var lvl = Math.round(DL.harmoniaLevel() * 100);
      var pips = el('span', { 'class': 'stage-pips', 'aria-hidden': 'true' }, [1, 2, 3].map(function (n) {
        return el('i', { 'class': w.stage > n ? 'done' : w.stage === n ? 'now' : '' });
      }));
      var nearLine = null;
      if (w.stage === 1) {
        var best = -1;
        w.lines.forEach(function (n, i) { if (n < 10 && n > best) { best = n; nearLine = i; } });
      }
      box.innerHTML = '';
      box.appendChild(el('div', { 'class': 'meter-wheel' },
        wheelSVG(w, { faultLine: fl }),
        el('div', null,
          el('div', { 'class': 'meter-k' }, '관람차 ' + (w.stage >= 4 ? '3단계까지' : stageLabel(w)), pips),
          w.stage >= 4 ? el('div', { 'class': 'meter-big num' }, '완성')
            : el('div', { 'class': 'meter-big num' }, String(w.progress), el('small', null, '/' + w.goal)),
          el('div', { 'class': 'meter-line' }, w.stage === 1 && nearLine != null ? (nearLine + 1) + '번 줄 ' + w.lines[nearLine] + '/10' : w.stage === 2 ? '모터·회전 고장' : w.stage === 3 ? '태양광 고장' : '사파리 길 열림')
        )
      ));
      box.appendChild(el('div', { 'class': 'meter-harm' },
        el('div', { 'class': 'row' }, el('span', null, '하모니아 밝기'), el('span', null, lvl + '%')),
        el('div', { 'class': 'bar' }, el('i', { style: { width: lvl + '%' } }))
      ));
      var sf = st.machines.safari;
      box.appendChild(el('div', { 'class': 'meter-small' },
        el('span', null, '롤러코스터 ', el('b', null, stageLabel(c))), el('span', null, c.stage >= 4 ? '' : c.progress + '/' + c.goal),
        el('span', null, '하모니아 ', el('b', null, stageLabel(h))), el('span', null, h.stage >= 4 ? '' : h.progress + '/' + h.goal),
        sf ? el('span', { 'class': sf.stage < 1 ? 'locked' : '' }, '사파리 도로 카 ', sf.stage < 1 ? icon('lock', 's') : el('b', null, stageLabel(sf))) : null,
        sf ? el('span', { 'class': sf.stage < 1 ? 'locked' : '' }, sf.stage < 1 ? '잠김' : sf.stage >= 4 ? '' : sf.progress + '/' + sf.goal) : null
      ));
    }
    draw();
    box._draw = draw;
    return box;
  }

  function peopleEl(n) {
    var num = el('span', null, String(n));
    var dot = el('i', { 'class': 'net-dot' });
    var p = el('div', { 'class': 'people', 'aria-label': '지금 함께 있는 사람' }, icon('people'), num, dot);
    p._num = num;
    p._draw = function () {
      var on = !!(S().net && S().net.connected);
      dot.className = 'net-dot' + (on ? ' on' : '');
      dot.title = on ? '서버에 연결됐어요 · 진짜 친구와 같이' : '혼자 연습 · 가상 친구가 움직여요';
      p.setAttribute('aria-label', '지금 함께 있는 사람 · ' + dot.title);
    };
    p._draw();
    return p;
  }

  function buildHUD(space) {
    clearHUD();
    hud.space = space;
    var root = R.hud;
    root.appendChild(leftBar(space));
    root.appendChild(guideEl());
    var people = peopleEl(space === 'island' ? S().online : 1);
    var right = el('div', { 'class': 'hud-right' }, people);
    var meter = null;
    if (space === 'island') {
      meter = meterEl();
      right.appendChild(meter);
      var cv = el('canvas', { 'aria-label': '전광판' });
      root.appendChild(el('div', { 'class': 'sign-band' }, cv));
      hud.ticker = DL.Dot.ticker(cv, { rows: 14, speed: 26, font: '"IBM Plex Sans KR"' });
      hud.ticker.setMessages(signMessages());
    }
    root.appendChild(right);
    root.appendChild(chatEl(space));
    hud.tip = el('div', { 'class': 'hint tip', hidden: true });
    hud.hint = el('button', { type: 'button', 'class': 'hint', hidden: true });
    root.appendChild(hud.tip);
    root.appendChild(hud.hint);
    hud.refresh = onRefresh(function () {
      if (meter) meter._draw();
      people._num.textContent = String(space === 'island' ? S().online : 1);
      people._draw();
      if (hud.ticker) hud.ticker.setMessages(signMessages());
    });
  }

  /* ───────── 화면 (screen-root) ───────── */
  var screenRefresh = null;
  var dashTicker = null;
  function clearScreen() {
    if (screenRefresh) { dropRefresh(screenRefresh); screenRefresh = null; }
    if (dashTicker) { dashTicker.destroy(); dashTicker = null; }
    R.screen.innerHTML = '';
  }

  function titleScreen() {
    clearScreen();
    var load = el('div', { 'class': 'title-load', hidden: UI.worldReady || !DL.World }, el('i'), '섬을 불러오는 중이에요');
    UI._titleLoad = load;
    R.screen.appendChild(el('section', { 'class': 'title', 'aria-label': '시작' },
      load,
      el('h1', { 'class': 'title-name' }, '도로랜드 가상의 섬'),
      el('p', { 'class': 'title-lead' }, '당신만의 특별한 모험이 시작됩니다.'),
      el('div', { 'class': 'title-actions' },
        el('button', { type: 'button', 'class': 'btn btn-primary', onclick: function () { DL.emit('nav', { to: 'dashboard' }); } }, '직접 해 보기'),
        el('button', { type: 'button', 'class': 'btn btn-glass', onclick: function () { demo.open = false; demoBuild(); DL.emit('nav', { to: 'answers' }); } }, '멘토님 질문별 답'),
        el('button', { type: 'button', 'class': 'btn btn-glass', onclick: function () { demo.open = false; demoBuild(); DL.emit('nav', { to: 'operator' }); } }, '운영자 화면')
      ),
      el('p', { 'class': 'title-note' }, '가상 친구 6명은 컴퓨터가 움직여요 · 숫자는 예시예요 · 오른쪽 아래 시연 도구로 시간을 넘길 수 있어요')
    ));
  }

  function dashboardScreen() {
    clearScreen();
    var st = S();
    var cellsEl = el('span', null, U.fmt(st.player.cells));
    var cv = el('canvas', { 'class': 'mini-sign' });
    var list = el('ul', { 'class': 'faults' });
    var onlineEl = el('span', { 'class': 'num' });
    var wheelNum = el('span', { 'class': 'num' });
    var wheelLbl = el('span');
    var wheelBar = el('i');
    var wheelHint = el('p', { 'class': 'today-hint' });
    var lvBtn = el('button', { type: 'button', 'class': 'today-level', onclick: function () { UI.openPanel('level'); } });

    var page = el('div', { 'class': 'dash' },
      el('header', { 'class': 'dash-top' },
        el('div', { 'class': 'logo', 'aria-label': 'DOROBUS' }, el('span', { html: LOGO }), el('b', null, 'DOROBUS')),
        el('div', { 'class': 'sp' }),
        el('span', { 'class': 'pill-cell', 'aria-label': '셀' }, el('span', { html: CELL, style: { display: 'grid' } }), cellsEl),
        el('span', { 'class': 'pill-lv' }, 'Lv. ' + st.player.level),
        el('span', { 'class': 'icon-btn', 'aria-label': '우편함' }, icon('mail', 'l')),
        el('span', { 'class': 'profile' }, el('span', { 'class': 'avatar', html: KID }), el('span', null, st.player.name), icon('chev', 's'))
      ),
      el('nav', { 'class': 'dash-tabs', 'aria-label': '도로버스 탭' },
        el('span', { 'class': 'on' }, '대시보드'), el('span', null, '내 수업'), el('span', null, '공작소'), el('span', null, '실제 계정 전환'), el('span', null, '미니게임')),
      el('main', { 'class': 'dash-body' },
        el('section', { 'class': 'hello' },
          el('div', { 'class': 'hello-text' },
            el('div', { 'class': 'hello-live' }, el('i'), '접속중'),
            el('h1', null, '안녕하세요,', el('b', null, st.player.name + '님')),
            el('p', null, '오늘의 수업과 미션이 준비되어 있어요.')),
          el('div', { 'class': 'hello-stats' },
            el('div', null, el('strong', null, '1', el('small', null, '개')), el('span', null, '수강 중인 수업')),
            el('div', null, el('strong', null, '0', el('small', null, '개')), el('span', null, '제출해야 할 과제')))
        ),
        el('section', { 'class': 'today', 'aria-label': '가상의 섬 오늘의 고장' },
          el('span', { 'class': 'today-new' }, '새 카드'),
          el('div', null,
            el('h2', null, '가상의 섬 · 오늘의 고장'),
            el('p', { 'class': 'today-sub' }, '마이룸 파란 포털 너머에서 친구와 둘이 고쳐요. 고치면 모두의 화면에 불이 켜져요.'),
            cv, lvBtn, list),
          el('div', { 'class': 'today-side' },
            el('div', { 'class': 'today-online' }, '지금 가상의 섬에', onlineEl),
            el('div', { 'class': 'today-wheel' }, wheelLbl, wheelNum),
            el('div', { 'class': 'bar' }, wheelBar),
            wheelHint,
            el('ol', { 'class': 'route', 'aria-label': '들어가는 길' },
              [['대시보드', 'here'], ['마이룸', ''], ['파란 포털', 'portal'], ['가상의 섬', '']].map(function (r) {
                return el('li', { 'class': r[1] }, el('span', null, r[0]));
              })),
            el('button', { type: 'button', 'class': 'btn btn-primary', onclick: function () { DL.emit('nav', { to: 'room' }); } }, '마이룸에서 들어가기'))
        ),
        el('section', { 'class': 'ghost', 'aria-hidden': 'true' },
          el('h3', null, '이번 주 학습 현황'),
          el('div', { 'class': 'ghost-chart' }),
          el('div', { 'class': 'ghost-days' }, ['월', '화', '수', '목', '금', '토', '일'].map(function (d) { return el('span', null, d); })))
      )
    );
    R.screen.appendChild(page);
    dashTicker = DL.Dot.ticker(cv, { rows: 14, speed: 22, font: '"IBM Plex Sans KR"' });

    function draw() {
      var s = S(), w = s.machines.wheel;
      cellsEl.textContent = U.fmt(s.player.cells);
      list.innerHTML = '';
      var learnedN = s.player.learned.length;
      lvBtn.innerHTML = '';
      lvBtn.appendChild(el('span', null, '내 레벨 ', el('b', { 'class': 'num' }, String(s.player.level)), ' · 배운 개념 ', el('b', { 'class': 'num' }, String(learnedN))));
      lvBtn.appendChild(el('span', { 'class': 'today-level-go' }, '바꾸기'));
      s.faultsToday.forEach(function (f) {
        var meta = faultMeta(f);
        list.appendChild(el('li', { 'class': 'fault' + (f.status === 'done' ? ' done' : '') + (f.own ? ' own' : '') },
          el('span', { 'class': 'fault-ico' }, mIcon(f.machine)),
          el('div', { 'class': 'fault-t' }, el('b', null, f.title), meta ? el('small', null, meta) : null),
          markPill(f.mark), stars(f.star),
          el('span', { 'class': 'fault-st' }, f.status === 'done' ? (f.solvedBy ? '풀렸어요' : '고쳤어요') : f.own ? '내일 친구가' : '열림')));
      });
      onlineEl.textContent = s.online + '명';
      wheelLbl.textContent = '관람차 ' + stageLabel(w);
      wheelNum.textContent = w.stage >= 4 ? '완성' : w.progress + '/' + w.goal;
      wheelBar.style.width = (w.stage >= 4 ? 100 : Math.round(w.progress / w.goal * 100)) + '%';
      var open = s.faultsToday.filter(function (f) { return f.machine === 'wheel' && f.status !== 'done'; })[0];
      wheelHint.textContent = w.stage === 1 && open ? (open.line || 3) + '번 줄이 ' + w.lines[(open.line || 3) - 1] + '/10이에요. 하나 남았어요' : '전구 하나 = 고장 하나 = 둘의 이름';
      dashTicker.setMessages(s.faultsToday.map(function (f) { return (f.mark ? f.mark + ' · ' : '') + data().sign.faultLine(f) + (f.status === 'done' ? ' · 고쳤어요' : ''); }).concat((s.news || []).slice(0, 2), [data().sign.online(s.online)]));
    }
    draw();
    screenRefresh = onRefresh(draw);
  }

  /* ───────── 패널 (modal-root) ───────── */
  var modalStack = [];
  function closeTop() {
    var m = modalStack.pop();
    if (m) { if (m._onClose) m._onClose(); m.remove(); }
    return !!m;
  }
  function closeAllModals() { while (modalStack.length) closeTop(); }
  function pushModal(node) {
    if (typeof clearToasts === 'function') clearToasts();
    R.modal.appendChild(node);
    modalStack.push(node);
    // 창 자체에 포커스(첫 Tab이 창 안 첫 버튼으로 간다)
    setTimeout(function () {
      var f = node.querySelector('[autofocus]') || node.querySelector('.panel,.sheet,.photo') || node;
      if (!f.hasAttribute('tabindex')) f.setAttribute('tabindex', '-1');
      f.focus({ preventScroll: true });
    }, 30);
    return node;
  }

  function panel(title, opts, body, foot) {
    opts = opts || {};
    var back = el('div', { 'class': 'back', role: 'dialog', 'aria-modal': 'true', 'aria-label': title,
      onclick: function (e) { if (e.target === back) closeTop(); } },
      el('div', { 'class': 'panel', style: opts.width ? { width: 'min(' + opts.width + 'px,100%)' } : null },
        el('div', { 'class': 'panel-head' },
          el('h2', null, title),
          opts.count ? el('span', { 'class': 'count' }, opts.count) : null,
          el('span', { 'class': 'sp' }),
          el('button', { type: 'button', 'class': 'panel-x', 'aria-label': '닫기', onclick: closeTop }, icon('x'))),
        el('div', { 'class': 'panel-body' }, body),
        foot ? el('div', { 'class': 'panel-foot' }, foot) : null));
    return pushModal(back);
  }

  function rankingData() {
    var st = S();
    var week = st.season.week;
    var rows = data().rankingPool.map(function (p) { return { name: p.name, color: p.color, pts: p.rate * week, me: false }; });
    rows.push({ name: st.player.name, color: st.player.color, pts: st.player.contribution, me: true });
    rows.sort(function (a, b) { return b.pts - a.pts || (a.me ? -1 : 1); });
    var n = rows.length;
    var gold = Math.ceil(n * 0.1), silver = Math.ceil(n * 0.3);
    rows.forEach(function (r, i) { r.rank = i + 1; r.tier = r.rank <= gold ? 'gold' : r.rank <= silver ? 'silver' : ''; });
    return { rows: rows, n: n, me: rows.filter(function (r) { return r.me; })[0] };
  }

  function rankList(rd, showTop) {
    var ul = el('ol', { 'class': 'rank-list' });
    function row(r) {
      return el('li', { 'class': 'rank-row' + (r.me ? ' me' : '') },
        el('span', { 'class': 'num' }, String(r.rank)),
        el('span', { 'class': 'who' }, el('i', { 'class': 'msg-dot', style: { background: r.color || '#D5DBE8' } }), el('span', null, r.name + (r.me ? ' (나)' : ''))),
        el('span', { 'class': 'pts' }, U.fmt(r.pts)),
        r.tier ? el('span', { 'class': 'plate ' + r.tier }, r.tier === 'gold' ? '금빛 이름표' : '은빛 이름표') : el('span'));
    }
    var top = rd.rows.slice(0, showTop);
    top.forEach(function (r) { ul.appendChild(row(r)); });
    if (rd.me.rank > showTop) {
      if (rd.me.rank > showTop + 2) ul.appendChild(el('li', { 'class': 'rank-gap' }, '⋯'));
      rd.rows.slice(Math.max(showTop, rd.me.rank - 2), rd.me.rank + 1).forEach(function (r) { ul.appendChild(row(r)); });
    }
    return ul;
  }

  function titleProgress() {
    var recs = S().player.records.filter(function (r) { return !r.practice; });
    var partners = {};
    recs.forEach(function (r) { if (r.partner) partners[r.partner.name] = 1; });
    return {
      'first-light': Math.min(1, recs.length),
      'five-partners': Math.min(5, Object.keys(partners).length),
      'keep-testing': recs.some(function (r) { return r.attempts > 5; }) ? 1 : 0,
      'star-three': recs.some(function (r) { return r.star >= 3; }) ? 1 : 0
    };
  }

  var PANELS = {
    menu: function () {
      var back = el('div', { 'class': 'sheet-back', onclick: function (e) { if (e.target === back) closeTop(); } },
        el('aside', { 'class': 'sheet', role: 'dialog', 'aria-label': '메뉴' },
          el('h2', null, '메뉴'),
          el('div', { 'class': 'sheet-list' },
            el('button', { type: 'button', 'class': 'menu-btn', onclick: function () { closeTop(); UI.openPanel('I'); } }, icon('bag'), '인벤토리', el('span', { 'class': 'sp' }), el('span', { 'class': 'k' }, 'I')),
            el('button', { type: 'button', 'class': 'menu-btn', onclick: function () { closeTop(); UI.openPanel('T'); } }, icon('book'), '칭호북', el('span', { 'class': 'sp' }), el('span', { 'class': 'k' }, 'T')),
            el('button', { type: 'button', 'class': 'menu-btn', onclick: function () { closeTop(); UI.openPanel('R'); } }, icon('trophy'), '랭킹', el('span', { 'class': 'sp' }), el('span', { 'class': 'k' }, 'R')),
            el('button', { type: 'button', 'class': 'menu-btn', disabled: hud.space !== 'island', onclick: function () { closeTop(); UI.openEmote(); } }, icon('smile'), '감정표현', el('span', { 'class': 'sp' }), hud.space !== 'island' ? el('small', null, '섬에서') : null, el('span', { 'class': 'k' }, 'V')),
            el('button', { type: 'button', 'class': 'menu-btn', disabled: true }, icon('paw'), '펫', el('span', { 'class': 'sp' }), el('span', { 'class': 'k' }, 'P')),
            el('button', { type: 'button', 'class': 'menu-btn', disabled: true }, icon('image'), '창작물', el('span', { 'class': 'sp' }), el('span', { 'class': 'k' }, 'C'))
          )));
      return pushModal(back);
    },

    R: function () {
      var st = S();
      var rd = rankingData();
      return panel('랭킹', { count: st.season.name + ' · ' + st.season.week + '/' + st.season.weeks + '주' },
        [el('p', { 'class': 'panel-note' }, '기여도 순이에요. 고장 하나를 고치면 ★ 하나에 10씩 올라요. 시즌이 끝나면 기여도·순위는 처음부터, 살린 기계는 그대로예요.'),
          el('div', { 'class': 'rank-tiers' },
            el('span', { 'class': 'tier tier-gold' }, el('i'), '상위 10% 금빛 이름표'),
            el('span', { 'class': 'tier tier-silver' }, el('i'), '상위 30% 은빛 이름표'),
            el('span', { 'class': 'tier tier-all' }, el('i'), '참여한 모두 기념물')),
          rankList(rd, 7),
          el('p', { 'class': 'panel-note', style: { margin: '12px 0 0' } }, '이번 시즌 ' + rd.n + '명 참여 · 랭킹의 다른 이름은 예시예요')]);
    },

    T: function () {
      var prog = titleProgress();
      var got = S().player.titles;
      return panel('칭호북', { count: got.length + '/' + data().titles.length },
        el('div', { 'class': 'title-grid' }, data().titles.map(function (t) {
          var p = prog[t.id] || 0, has = got.indexOf(t.id) >= 0;
          return el('div', { 'class': 'ttl' + (has ? ' got' : '') },
            el('h3', null, t.name), el('p', null, t.how),
            el('div', { 'class': 'bar' }, el('i', { style: { width: Math.round(p / t.goal * 100) + '%' } })),
            el('div', { 'class': 'ttl-st' }, el('span', null, p + '/' + t.goal), has ? el('b', null, '받았어요') : el('span', null, '이번 주')));
        })));
    },

    I: function () {
      var inv = S().player.inventory;
      var items = inv.length ? inv.map(function (it) {
        var pic = el('div', { 'class': 'inv-pic' });
        if (it.src) pic.appendChild(el('img', { src: it.src, alt: it.name }));
        else pic.appendChild(miniatureSVG());
        return el('div', { 'class': 'inv' }, pic, el('h3', null, it.name), it.desc ? el('p', null, it.desc) : null,
          it.placed ? el('span', { 'class': 'placed' }, '마이룸에 놓였어요') : null);
      }) : [el('div', { 'class': 'inv-empty' }, '아직 비어 있어요. 관람차 꼭대기 사진, 시즌 기념물이 여기에 들어와요.')];
      var RW = data().rewards;
      return panel('인벤토리', { count: inv.length + '개' }, [
        el('div', { 'class': 'inv-grid' }, items),
        el('div', { 'class': 'shop' }, el('h3', null, '가상의 섬에서 셀을 쓰는 곳'),
          el('div', { 'class': 'shop-row' }, el('span', null, '내 전구 색 바꾸기 (모두가 봐요)'), el('span', null, RW.bulbColorCost + '셀')),
          el('div', { 'class': 'shop-row' }, el('span', null, '관람차 꼭대기 사진 · 마이룸 액자 (2단계부터)'), el('span', null, RW.photoCost + '셀')),
          el('div', { 'class': 'shop-row' }, el('span', null, '도로랜드 창문 가구 · 창밖에 섬의 실제 불빛'), el('span', null, RW.windowCost + '셀')),
          el('p', { 'class': 'panel-note', style: { margin: '10px 0 0' } }, '셀로 전구를 켤 수는 없어요. 전구는 고쳐야만 켜져요.'))
      ]);
    },

    faults: function () {
      var st = S();
      return panel('오늘의 고장', { count: st.dateLabel }, [
        el('p', { 'class': 'panel-note' }, '매일 아침 전광판에 새 고장 3개가 올라와요. 점검대의 빈자리에 앉으면 짝과 함께 고쳐요.'),
        el('div', { 'class': 'flist' }, st.faultsToday.map(function (f) {
          var done = f.status === 'done';
          return el('div', { 'class': 'fitem' + (done ? ' done' : '') },
            el('span', { 'class': 'fault-ico' }, mIcon(f.machine)),
            el('div', null, el('b', null, f.title, ' ', markPill(f.mark)), el('span', null, ((data().machines[f.machine] || {}).name || '') + ' 점검대 · ', stars(f.star), f.conceptName ? ' · ' + f.conceptName : '', done ? ' · 고쳤어요' : '')),
            el('button', { type: 'button', 'class': 'btn ' + (done ? 'btn-line' : 'btn-primary'), onclick: function () {
              closeAllModals(); DL.emit('nav', { to: 'island', focus: f.machine });
            } }, done ? '연습하러 가기' : '가 보기'));
        }))
      ]);
    },

    stages: function () {
      var st = S();
      var w = st.machines.wheel;
      var ladder = el('ol', { 'class': 'ladder' }, data().stages.wheel.map(function (sg) {
        var state = w.stage > sg.n ? 'done' : w.stage === sg.n ? 'now' : '';
        return el('li', { 'class': 'rung ' + state },
          el('span', { 'class': 'num' }, String(sg.n)),
          el('div', null,
            el('div', { 'class': 'rung-st' }, state === 'done' ? '다 찼어요' : state === 'now' ? '지금 채우는 중 · ' + w.progress + '/' + w.goal : '잠겨 있어요'),
            el('h3', null, sg.n + '단계 · ' + sg.headline),
            el('ul', null, sg.unlock.map(function (u) { return el('li', null, u); })),
            state === 'now' ? el('div', { 'class': 'bar' }, el('i', { style: { width: Math.round(w.progress / w.goal * 100) + '%' } })) : null));
      }));
      var canStage = w.stage < 4;
      return panel('관람차 단계', { count: '모두가 함께 채워요' }, [
        el('p', { 'class': 'panel-note' }, '전구 하나 = 고장 하나. 12줄 × 10개 = 120개가 차면 한 단계가 열려요. 실제로는 한 단계가 1~2주 걸려요.'),
        ladder
      ], [
        el('button', { type: 'button', 'class': 'btn btn-line', onclick: closeTop }, '닫기'),
        el('button', { type: 'button', 'class': 'btn btn-primary', disabled: !canStage, onclick: function () { closeAllModals(); DL.emit('demo', { kind: 'stage' }); } }, canStage ? '일주일 뒤로 넘겨 보기 (시연)' : '시즌 끝을 눌러 보세요')
      ]);
    },

    // 개념 도감 (13-4-4): 위 DIMC 막대 4개, 아래 개념 카드 격자
    G: function () {
      var st = S(), cx = st.player.codex || {};
      var book = data().conceptBook;
      // 고장이 준 개념 id가 표와 다르면 이름으로 맞춘다
      function entryFor(c) {
        if (cx[c.id]) return cx[c.id];
        var k = Object.keys(cx).filter(function (id) { return cx[id].name === c.name; })[0];
        return k ? cx[k] : null;
      }
      var cards = book.map(function (c) { return { c: c, e: entryFor(c) }; });
      // 모은 카드 먼저, 빈 칸은 레벨 순으로 뒤에
      cards.sort(function (a, b) { return (a.e ? 0 : 1) - (b.e ? 0 : 1); });
      Object.keys(cx).forEach(function (id) {
        var e = cx[id];
        if (!book.some(function (c) { return c.id === id || c.name === e.name; })) cards.push({ c: { id: id, name: e.name, dimc: e.dimc, level: e.level, pic: e.pic, line: e.line }, e: e });
      });
      var sums = {};
      data().DIMC.forEach(function (d) { sums[d] = 0; });
      Object.keys(cx).forEach(function (id) { var d = cx[id].dimc; if (sums[d] != null) sums[d] += cx[id].count; });
      var max = Math.max(4, Math.max.apply(null, data().DIMC.map(function (d) { return sums[d]; })));
      var got = Object.keys(cx).length;
      var bars = el('div', { 'class': 'dimc', role: 'list', 'aria-label': 'DIMC 4역량 — 개념을 다시 쓴 횟수' }, data().DIMC.map(function (d) {
        return el('div', { 'class': 'dimc-row', role: 'listitem' },
          el('span', { 'class': 'dimc-k' }, d),
          el('span', { 'class': 'dimc-bar' }, el('i', { 'class': 'd-' + ({ '디지털': 'dig', 'AI': 'ai', '메이킹': 'mk', '컴퓨팅': 'cp' })[d], style: { width: Math.round(sums[d] / max * 100) + '%' } })),
          el('b', { 'class': 'dimc-n num' }, String(sums[d])));
      }));
      var grid = el('div', { 'class': 'codex-grid' }, cards.map(function (x) {
        var c = x.c, e = x.e;
        if (!e) {
          return el('div', { 'class': 'ccard blank' + (c.locked ? ' far' : '') },
            el('div', { 'class': 'ccard-pic' }, el('span', { 'class': 'q' }, '?')),
            el('p', { 'class': 'ccard-when' }, c.level ? '레벨 ' + c.level + '에서' : '옛 고장에서'),
            el('p', { 'class': 'ccard-dimc' }, c.dimc));
        }
        return el('div', { 'class': 'ccard' },
          el('div', { 'class': 'ccard-pic', html: conceptPic(e.pic || c.pic) }),
          el('div', { 'class': 'ccard-top' }, el('span', { 'class': 'ccard-lv' }, c.level ? '레벨 ' + c.level : '옛 고장'), markPill(e.mark)),
          el('h3', null, e.name || c.name),
          el('p', { 'class': 'ccard-line' }, e.line || c.line),
          el('div', { 'class': 'ccard-foot' },
            el('span', null, '처음 쓴 날 ', el('b', null, e.first)),
            el('span', null, '다시 쓴 횟수 ', el('b', { 'class': 'num' }, String(e.count)))));
      }));
      return panel('개념 도감', { count: got + '/' + cards.length + '장', width: 820 }, [
        el('p', { 'class': 'panel-note' }, '고장을 풀면 그 고장의 개념 카드가 들어와요. 같은 개념을 또 쓰면 다시 쓴 횟수가 올라가요. 막대는 점수가 아니라 다시 쓴 횟수예요.'),
        bars, grid
      ]);
    },

    // 내 레벨 · 배운 개념 (13-4-2) — 바꾸면 오늘의 고장을 다시 뽑는다
    level: function () {
      var st = S();
      var body = el('div', { 'class': 'lv-panel' });
      function apply(fn) {
        DL.update(fn);
        if (DL.Main && DL.Main.rollToday) DL.Main.rollToday();
        draw();
      }
      function draw() {
        body.innerHTML = '';
        var lv = S().player.level, learned = S().player.learned;
        body.appendChild(el('h3', null, '내 레벨'));
        body.appendChild(el('div', { 'class': 'lv-row', role: 'radiogroup', 'aria-label': '내 레벨' }, [1, 2, 3, 4, 5, 6, 7, 8].map(function (n) {
          return el('button', { type: 'button', role: 'radio', 'aria-checked': String(n === lv), 'class': 'lv-chip num' + (n === lv ? ' on' : ''),
            onclick: function () { apply(function (s) { s.player.level = n; }); } }, String(n));
        })));
        body.appendChild(el('h3', null, '이 개념 배웠어요'));
        body.appendChild(el('div', { 'class': 'lv-concepts' }, data().learnable.map(function (id) {
          var c = data().conceptById(id);
          var on = learned.indexOf(id) >= 0;
          return el('label', { 'class': 'lv-c' + (on ? ' on' : '') },
            el('input', { type: 'checkbox', checked: on, onchange: function () {
              apply(function (s) {
                var i = s.player.learned.indexOf(id);
                if (i >= 0) s.player.learned.splice(i, 1); else s.player.learned.push(id);
              });
            } }),
            el('span', null, c.name), el('small', null, c.level ? '레벨 ' + c.level : '옛'));
        })));
        var t = S().faultsToday;
        body.appendChild(el('div', { 'class': 'lv-now' }, el('span', null, '지금 뽑힌 오늘의 고장'),
          el('ul', null, t.map(function (f) { return el('li', null, markPill(f.mark), el('span', null, f.title)); }))));
      }
      draw();
      return panel('내 레벨 · 배운 개념', { width: 560 }, [
        el('p', { 'class': 'panel-note' }, '도로버스가 레벨을 알려 주기 전까지는 스스로 표시해요. 바꾸면 오늘의 고장을 다시 골라요: 내 레벨 복습 하나 · 다음 레벨 미리 보기 하나 · 친구가 낸 고장 하나.'),
        body
      ], [el('button', { type: 'button', 'class': 'btn btn-primary', onclick: closeTop }, '다 골랐어요')]);
    },

    help: function () {
      return panel('조작 도움말', null, [
        el('div', { 'class': 'keys' },
          el('span', null, el('span', { 'class': 'kbd' }, 'W'), el('span', { 'class': 'kbd' }, 'A'), el('span', { 'class': 'kbd' }, 'S'), el('span', { 'class': 'kbd' }, 'D')), el('span', null, '걷기 (방향키도 돼요). 땅을 누르면 그쪽으로 걸어가요'),
          el('span', null, el('span', { 'class': 'kbd' }, 'Space'), ' ', el('span', { 'class': 'kbd' }, 'Shift')), el('span', null, 'Space 점프 · Shift를 누른 채 걸으면 달리기'),
          el('span', { 'class': 'kbd' }, 'E'), el('span', null, '가까운 곳 쓰기 · 점검대에 앉기'),
          el('span', { 'class': 'kbd' }, 'Enter'), el('span', null, '채팅 쓰기'),
          el('span', null, el('span', { 'class': 'kbd' }, 'I'), ' ', el('span', { 'class': 'kbd' }, 'T'), ' ', el('span', { 'class': 'kbd' }, 'R')), el('span', null, '인벤토리 · 칭호북 · 랭킹'),
          el('span', { 'class': 'kbd' }, 'G'), el('span', null, '개념 도감 · 풀어서 모은 개념 카드와 DIMC 막대'),
          el('span', { 'class': 'kbd' }, 'V'), el('span', null, '감정표현 (가상의 섬에서)'),
          el('span', { 'class': 'kbd' }, 'Esc'), el('span', null, '창 닫기')),
        el('p', { 'class': 'panel-note', style: { margin: '16px 0 0' } }, '가상 친구 6명(민서·하준·서윤·도윤·예린·지호)은 컴퓨터가 움직여요. 실제 서비스에선 같은 채널의 진짜 친구들이에요.')
      ]);
    }
  };

  /* ───────── 알림 · 자막 ───────── */
  var toastEl = null, toastTimer = 0, captionEl = null, captionTimer = 0;
  function toast(text, opts) {
    opts = opts || {};
    if (!toastEl) { toastEl = el('div', { 'class': 'toast', role: 'status' }); R.toast.appendChild(toastEl); }
    toastEl.innerHTML = '';
    toastEl.appendChild(el('span', { 'class': 'dot' }));
    toastEl.appendChild(el('div', null, text, opts.sub ? el('small', null, opts.sub) : null));
    clearTimeout(toastTimer);
    void toastEl.offsetWidth;            // 다시 그리게 한 뒤 바로 켠다(프레임을 기다리면 지우기와 엇갈린다)
    toastEl.classList.add('on');
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, opts.ms || 3200);
  }
  function clearToasts() {
    clearTimeout(toastTimer); clearTimeout(captionTimer);
    if (toastEl) toastEl.classList.remove('on');
    if (captionEl) captionEl.classList.remove('on');
  }
  function caption(text, ms) {
    if (!captionEl) { captionEl = el('div', { 'class': 'caption', role: 'status' }); R.toast.appendChild(captionEl); }
    captionEl.textContent = text;
    clearTimeout(captionTimer);
    void captionEl.offsetWidth;
    captionEl.classList.add('on');
    captionTimer = setTimeout(function () { captionEl.classList.remove('on'); }, ms || 3600);
  }

  /* ───────── 결과 카드 ───────── */
  function showResult(info) {
    // info: {record, practice, gains:{contribution, cells, playsToday, playsCap, progressText, title:{name, got, p, goal}}, remaining, capReached}
    var rec = info.record;
    var me = S().player;
    var tries = el('ol', { 'class': 'tries' });
    var log = rec.log && rec.log.length ? rec.log.slice() : null;
    var n = Math.max(1, rec.attempts || 1);
    if (log) {
      log.forEach(function (line, i) { tries.appendChild(el('li', { 'class': i === log.length - 1 && /통과/.test(line) ? 'ok' : '' }, line)); });
      if (!/통과/.test(log[log.length - 1] || '')) tries.appendChild(el('li', { 'class': 'ok' }, el('span', { 'class': 'num' }, n + '회차'), '확인 신호 네 칸이 모두 초록 · 통과'));
    } else {
      for (var i = 1; i < n; i++) tries.appendChild(el('li', null, el('span', { 'class': 'num' }, i + '회차'), '확인 신호가 중간에 멈췄어요. 고쳐서 다시'));
      tries.appendChild(el('li', { 'class': 'ok' }, el('span', { 'class': 'num' }, n + '회차'), '확인 신호 네 칸이 모두 초록 · 통과'));
    }
    (rec.notes || []).forEach(function (t) { tries.appendChild(el('li', { 'class': 'note' }, String(t).trim())); });
    var partner = rec.partner || { name: '짝' };
    var roleMe = rec.role === 'circuit' ? '회로' : '코드';
    var roleThem = rec.role === 'circuit' ? '코드' : '회로';
    var g = info.gains || {};
    var stamp = el('div', { 'class': 'stamp' + (info.practice ? ' practice' : ''), 'aria-label': info.practice ? '연습 통과' : '통과' },
      el('div', null, el('b', null, '통과'), el('small', null, info.practice ? '연습 시험' : '가상 시험 ' + n + '회차')));

    var gains = info.practice ? null : el('div', { 'class': 'gains' },
      el('div', { 'class': 'gain' + (g.contribution ? ' got' : '') }, el('span', null, '기여도'), el('b', { 'class': 'num' }, '+' + (g.contribution || 0)), el('small', null, '★' + rec.star + ' × 10')),
      el('div', { 'class': 'gain' + (g.cells ? ' got' : '') }, el('span', null, '셀'), el('b', { 'class': 'num' }, '+' + (g.cells || 0)), el('small', null, '오늘 ' + g.playsToday + '/' + g.playsCap)),
      el('div', { 'class': 'gain' }, el('span', null, g.machineName || '관람차'), el('b', { 'class': 'num' }, g.progressText || ''), el('small', null, g.progressSub || '모두의 진행')),
      el('div', { 'class': 'gain' + (g.title && g.title.got ? ' got' : '') }, el('span', null, '칭호 진행'),
        g.title ? el('span', { 'class': 'gain-title' }, g.title.name) : el('span', { 'class': 'gain-title' }, '-'),
        g.title ? el('small', null, g.title.p + '/' + g.title.goal + (g.title.got ? ' · 받았어요!' : '')) : null));

    var remaining = info.remaining;
    var nextBtn = remaining > 0
      ? el('button', { type: 'button', 'class': 'btn btn-primary', 'data-act': 'next' }, '다른 고장 (오늘 ' + remaining + '판 남음)')
      : el('button', { type: 'button', 'class': 'btn btn-primary', 'data-act': 'day' }, '다음 날로 넘기기 (시연)');

    var card = el('article', { 'class': 'record', 'aria-label': '시험 기록' },
      el('div', { 'class': 'record-in' },
        el('header', { 'class': 'record-head' },
          el('h2', null, '시험 기록'), el('span', { 'class': 'sp' }), el('span', null, S().dateLabel + ' · ' + S().channel)),
        el('dl', { 'class': 'sheet-rows' },
          el('dt', null, '고장'), el('dd', null, el('b', null, rec.title), ' ', stars(rec.star), ' ', markPill(info.mark)),
          el('dt', null, '짝'), el('dd', null,
            el('span', { 'class': 'pair' }, el('i', { style: { background: me.color } }), el('b', null, me.name), el('small', null, roleMe)),
            el('span', { 'class': 'pair' }, el('i', { style: { background: friendColor(partner.name) } }), el('b', null, partner.name), el('small', null, roleThem))),
          el('dt', null, '가상 시험'), el('dd', null, n + '회차 통과'),
          el('dt', null, '걸린 시간'), el('dd', null, secondsText(rec.seconds)),
          el('dt', null, '다시 쓴 개념'), el('dd', null, el('div', { 'class': 'tags' }, (rec.concepts || []).map(function (c) { return el('span', { 'class': 'tag' }, c); }))),
          el('dt', null, '회차 기록'), el('dd', null, tries)),
        stamp,
        gains,
        info.practice
          ? el('p', { 'class': 'record-cap' }, '이 고장은 오늘 이미 고쳐졌어요. 연습 시험은 보상 없이 기록만 남아요.')
          : el('p', { 'class': 'record-mutual' }, el('b', null, partner.name), '의 시험 기록에도 ', el('b', null, me.name), particle(me.name, '이', '가') + ' 짝으로 남아요.'),
        info.capReached ? el('p', { 'class': 'record-cap' }, '오늘 보상은 다 받았어요. 연습 시험은 계속할 수 있어요.') : null,
        info.codex ? el('p', { 'class': 'record-codex' }, el('span', { 'class': 'rc-ico' }, icon('codex', 's')),
          info.codex.isNew ? ['도감에 ', el('b', null, '‘' + info.codex.name + '’'), ' 카드가 들어왔어요'] : ['도감 ', el('b', null, '‘' + info.codex.name + '’'), ' 카드를 다시 썼어요 (' + info.codex.count + '번째)'],
          el('button', { type: 'button', 'class': 'rc-open', onclick: function () { UI.openPanel('G'); } }, '도감 보기')) : null,
        el('div', { 'class': 'record-actions' },
          nextBtn,
          info.canAuthor ? el('button', { type: 'button', 'class': 'btn btn-author', 'data-act': 'author' }, '이 판으로 고장 내기') : null,
          el('button', { type: 'button', 'class': 'btn btn-line', 'data-act': 'stages' }, '단계 보기'),
          el('button', { type: 'button', 'class': 'btn btn-text', 'data-act': 'island' }, '섬으로'))
      ));
    clearScreen();
    clearToasts();
    var veil = el('div', { 'class': 'veil' }, card);
    R.screen.appendChild(veil);
    requestAnimationFrame(function () {
      stamp.classList.add('drop');
      setTimeout(function () { DL.audio.thud(); }, 260);
    });
    setTimeout(function () { nextBtn.focus({ preventScroll: true }); }, 60);
    return new Promise(function (resolve) {
      veil.addEventListener('click', function (e) {
        var b = e.target.closest('[data-act]');
        if (!b) return;
        clearScreen();
        resolve(b.getAttribute('data-act'));
      });
    });
  }

  /* ───────── 단계 배너 ───────── */
  function showBanner(machine, completed, override) {
    var sg = override || (data().stages[machine] || [])[completed - 1];
    if (!sg) return Promise.resolve('close');
    clearScreen();
    var acts = [];
    if (machine === 'safari' && completed === 0) acts.push(['safari', '운전면허 시험장 보기', 'btn-primary']);
    if (machine === 'wheel' && completed === 2) acts.push(['ride', '직접 타 보기', 'btn-primary']);
    if (machine === 'wheel' && completed === 3) acts.push(['safari', '사파리 길 보기', 'btn-primary']);
    if (machine === 'wheel' && completed === 1) acts.push(['window', '마이룸 창밖 보기', 'btn-glass']);
    acts.push(['close', '섬으로', acts.length ? 'btn-glass' : 'btn-primary']);
    var node = el('section', { 'class': 'banner', role: 'dialog', 'aria-label': sg.title + ' ' + sg.headline },
      el('div', { 'class': 'banner-in' },
        el('p', { 'class': 'banner-kicker rise' }, completed === 0 ? '옆으로 이어져요 · 새 기계가 열렸어요' : '모두가 켠 불이 다 찼어요'),
        el('h2', { 'class': 'rise' }, sg.title),
        el('h3', { 'class': 'rise d2' }, sg.headline),
        sg.quote ? el('blockquote', { 'class': 'rise d2' }, '“' + sg.quote + '”', el('small', null, '도로랜드 이야기책')) : null,
        sg.unlock ? el('p', { 'class': 'banner-can rise d3' }, '새로 할 수 있는 것') : null,
        sg.unlock ? el('ul', { 'class': 'rise d3' }, sg.unlock.map(function (u) { return el('li', null, u); })) : null,
        el('div', { 'class': 'banner-actions rise d3' }, acts.map(function (a) {
          return el('button', { type: 'button', 'class': 'btn ' + a[2], 'data-act': a[0] }, a[1]);
        }))));
    clearToasts();
    R.screen.appendChild(node);
    DL.audio.chime();
    setTimeout(function () { var b = node.querySelector('.btn'); if (b) b.focus({ preventScroll: true }); }, 60);
    return new Promise(function (resolve) {
      node.addEventListener('click', function (e) {
        var b = e.target.closest('[data-act]');
        if (!b) return;
        clearScreen();
        resolve(b.getAttribute('data-act'));
      });
    });
  }

  /* ───────── 시즌 끝 ───────── */
  function showSeason() {
    clearScreen();
    var st = S();
    var rd = rankingData();
    var me = rd.me;
    var tierText = me.tier === 'gold' ? '금빛 이름표' : me.tier === 'silver' ? '은빛 이름표' : '기념물';
    var w = st.machines;
    var saved = ['wheel', 'coaster', 'harmonia'].map(function (k) {
      var m = w[k];
      return m.name + ' ' + (m.stage >= 4 ? '다 살림' : m.stage > 1 ? (m.stage - 1) + '단계 완성' : '1단계 ' + m.progress + '/' + m.goal);
    }).join(' · ');
    var lineNo = (st.player.records.filter(function (r) { return r.machine === 'wheel' && r.line; })[0] || { line: 3 }).line;
    var node = el('section', { 'class': 'season', role: 'dialog', 'aria-label': '시즌 끝' },
      el('div', { 'class': 'season-in' },
        el('header', { 'class': 'season-head' },
          el('h2', null, st.season.name + '이 끝났어요'),
          el('p', null, st.season.weeks + '주 동안 모두가 켠 불: ' + saved)),
        el('div', { 'class': 'season-card' },
          el('h3', null, '랭킹 · 기여도 순'),
          el('p', { 'class': 'panel-note' }, st.player.name + ' ' + me.rank + '위 / ' + rd.n + '명 · 받는 것: ' + tierText + (me.tier ? ' + 기념물' : '')),
          el('div', { 'class': 'rank-tiers' },
            el('span', { 'class': 'tier tier-gold' }, el('i'), '상위 10% 금빛 이름표'),
            el('span', { 'class': 'tier tier-silver' }, el('i'), '상위 30% 은빛 이름표'),
            el('span', { 'class': 'tier tier-all' }, el('i'), '참여한 모두 기념물')),
          rankList(rd, 5)),
        el('div', { 'class': 'memento' },
          el('div', { 'class': 'memento-case' }, miniatureSVG()),
          el('div', { 'class': 'memento-plate' }, el('b', null, '관람차 미니어처'), st.season.name.replace(' 시즌', '') + ' · ' + st.player.name + particle(st.player.name, '이', '가') + ' 켠 ' + lineNo + '번 줄'),
          el('p', null, '이름 새긴 기념물이 인벤토리에 들어왔어요. 내 방 선반에 놓으면 밤마다 불이 켜져요.'),
          el('button', { type: 'button', 'class': 'btn btn-primary', 'data-act': 'place' }, '내 방에 놓기'),
          el('p', { 'class': 'season-reset' }, '기여도·순위는 다음 시즌에 처음부터 시작해요. 살린 관람차는 그대로예요.'))
      ));
    R.screen.appendChild(node);
    setTimeout(function () { var b = node.querySelector('.btn-primary'); if (b) b.focus({ preventScroll: true }); }, 60);
    return new Promise(function (resolve) {
      node.addEventListener('click', function (e) {
        var b = e.target.closest('[data-act]');
        if (!b) return;
        clearScreen();
        resolve(b.getAttribute('data-act'));
      });
    });
  }

  /* ───────── 사진 카드 ───────── */
  function showPhoto(src) {
    var back;
    return new Promise(function (resolve) {
      back = el('div', { 'class': 'back', role: 'dialog', 'aria-label': '꼭대기 사진' },
        el('figure', { 'class': 'photo', style: { margin: 0 } },
          el('div', { 'class': 'photo-img' }, src ? el('img', { src: src, alt: '관람차 꼭대기에서 본 가상의 섬' }) : miniatureSVG()),
          el('p', null, '관람차 꼭대기에서'),
          el('small', null, S().dateLabel + ' · ' + S().player.name + ' · 인벤토리에 액자로 들어왔어요'),
          el('div', { 'class': 'photo-actions' },
            el('button', { type: 'button', 'class': 'btn btn-primary', onclick: function () { closeTop(); resolve('ok'); } }, '마이룸 벽에 걸기'))));
      back._onClose = function () { resolve('ok'); };
      pushModal(back);
    });
  }

  /* ───────── 확인 창 ───────── */
  function confirmBox(o) {
    return new Promise(function (resolve) {
      var done = false;
      function finish(v) { if (done) return; done = true; closeTop(); resolve(v); }
      var back = el('div', { 'class': 'back', role: 'alertdialog', 'aria-label': o.title, onclick: function (e) { if (e.target === back) finish(false); } },
        el('div', { 'class': 'panel', style: { width: 'min(440px,100%)', textAlign: 'center' } },
          el('div', { 'class': 'panel-body', style: { padding: '30px 28px 22px' } },
            o.icon ? el('div', { style: { color: o.danger ? 'var(--exit)' : 'var(--dorobus)', display: 'grid', placeItems: 'center', marginBottom: '10px' } }, icon(o.icon, 'l')) : null,
            el('h2', { style: { margin: '0 0 6px', fontSize: '20px' } }, o.title),
            el('p', { style: { margin: 0, color: 'var(--ink-2)' } }, o.text)),
          el('div', { 'class': 'panel-foot', style: { justifyContent: 'stretch' } },
            o.cancel ? el('button', { type: 'button', 'class': 'btn btn-line', style: { flex: 1 }, onclick: function () { finish(false); } }, o.cancel) : null,
            el('button', { type: 'button', 'class': 'btn ' + (o.danger ? 'btn-line' : 'btn-primary'), style: o.danger ? { flex: 1, color: 'var(--exit)', borderColor: '#F3C9C8' } : { flex: 1 }, onclick: function () { finish(true); } }, o.ok || '확인'))));
      back._onClose = function () { if (!done) { done = true; resolve(false); } };
      pushModal(back);
    });
  }

  /* ───────── 개념 카드 그림 (light · ir · sonar · led · buzzer) ───────── */
  var PIC = {
    // 조도센서: 둥근 머리에 꼬불한 띠 + 다리 둘, 위에 빛
    light: '<circle cx="24" cy="18" r="9.5" fill="#FFE7A8" stroke="#E39B12" stroke-width="1.6"/><path d="M18.5 15.5h3v3h3v-3h3v3" fill="none" stroke="#B5651D" stroke-width="1.6" stroke-linejoin="round"/><path d="M20.5 27.5v13M27.5 27.5v13" stroke="#8A93AB" stroke-width="1.8" stroke-linecap="round"/><path d="M38 6.5l-3.2 3.2M41 13h-4.4M10 6.5l3.2 3.2M7 13h4.4" stroke="#FFC24B" stroke-width="1.8" stroke-linecap="round"/>',
    // 적외선 센서: 검은 네모 몸통에 눈 두 개
    ir: '<rect x="8" y="12" width="32" height="18" rx="3" fill="#1C2440"/><circle cx="18" cy="21" r="5" fill="#3A3F55" stroke="#8A93AB" stroke-width="1.2"/><circle cx="30" cy="21" r="5" fill="#E7EAF2" stroke="#8A93AB" stroke-width="1.2"/><path d="M18 30v10M24 30v10M30 30v10" stroke="#8A93AB" stroke-width="1.8" stroke-linecap="round"/><path d="M36 8c2.4 1.4 3.6 3.2 3.6 5.4" fill="none" stroke="#FF8CC6" stroke-width="1.6" stroke-linecap="round"/>',
    // 초음파 센서: 파란 판에 둥근 눈 두 개
    sonar: '<rect x="5" y="13" width="38" height="16" rx="2.5" fill="#5B8DEF"/><circle cx="15.5" cy="21" r="6.6" fill="#DCE3F0" stroke="#1C2440" stroke-width="1.4"/><circle cx="32.5" cy="21" r="6.6" fill="#DCE3F0" stroke="#1C2440" stroke-width="1.4"/><circle cx="15.5" cy="21" r="2.6" fill="#8A93AB"/><circle cx="32.5" cy="21" r="2.6" fill="#8A93AB"/><path d="M19 29v11M24 29v11M29 29v11" stroke="#8A93AB" stroke-width="1.8" stroke-linecap="round"/>',
    // LED: 둥근 머리, 다리 하나가 길다
    led: '<path d="M15 26V17a9 9 0 0 1 18 0v9z" fill="#FFC24B" stroke="#E39B12" stroke-width="1.6"/><rect x="13" y="26" width="22" height="3.4" rx="1" fill="#E39B12"/><path d="M20 29.4v12M28 29.4v8" stroke="#8A93AB" stroke-width="1.8" stroke-linecap="round"/><path d="M21 14a4 4 0 0 1 4-3" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
    // 부저: 검은 원통 + 가운데 구멍 + 표시
    buzzer: '<circle cx="24" cy="20" r="12" fill="#1C2440"/><circle cx="24" cy="20" r="2.6" fill="#4A5372"/><path d="M28 10.6h3.4M29.7 8.9v3.4" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/><path d="M20 32v9M28 32v9" stroke="#8A93AB" stroke-width="1.8" stroke-linecap="round"/><path d="M38.5 14.5a9 9 0 0 1 0 11" fill="none" stroke="#5FD0FF" stroke-width="1.8" stroke-linecap="round"/>'
  };
  function conceptPic(name) {
    return '<svg viewBox="0 0 48 48" aria-hidden="true">' + (PIC[name] || PIC.led) + '</svg>';
  }

  /* ───────── 고장 내기 (13-4-6) ─────────
     ctx: {title, machineName, keys:[{key, side, label, nowText, options:[{v,text}]}], clues:[], submit(pick) -> {ok}|{error, msg}} */
  function openAuthor(ctx) {
    closeAllModals();
    var st = { breaks: [], open: null, clue: null, text: '', second: false, msg: null, msgKind: null };
    var body = el('div', { 'class': 'au' });
    var sendBtn = el('button', { type: 'button', 'class': 'btn btn-primary', onclick: send }, '내일 전광판에 내기');
    var keyOf = {};
    ctx.keys.forEach(function (k) { keyOf[k.key] = k; });

    function pick(k, opt) {
      var b = { key: k.key, side: k.side, value: opt.v, text: opt.text };
      var i = st.breaks.map(function (x) { return x.key; }).indexOf(k.key);
      if (i >= 0) st.breaks[i] = b;
      else if (!st.second || !st.breaks.length) st.breaks = [b];
      else st.breaks = [st.breaks[0], b];
      st.open = null;
      st.msg = null;
      draw();
    }
    function send() {
      var r = ctx.submit({ breaks: st.breaks.map(function (b) { return { key: b.key, side: b.side, value: b.value }; }), clue: st.clue, text: st.text });
      if (r && r.ok) { closeTop(); return; }
      st.msg = (r && r.msg) || '다시 해 볼래요?';
      st.msgKind = r && r.error;
      if (r && r.error === 'solo') st.second = true;
      draw();
    }
    function side(name, title, sub) {
      var ks = ctx.keys.filter(function (k) { return k.side === name; });
      return el('section', { 'class': 'au-side au-' + name },
        el('header', null, el('h3', null, title), el('small', null, sub)),
        el('ul', { 'class': 'au-keys' }, ks.map(function (k) {
          var b = st.breaks.filter(function (x) { return x.key === k.key; })[0];
          var open = st.open === k.key;
          return el('li', { 'class': (b ? 'broken' : '') + (open ? ' open' : '') },
            el('button', { type: 'button', 'class': 'au-key', 'aria-expanded': String(open), onclick: function () { st.open = open ? null : k.key; draw(); } },
              el('span', { 'class': 'au-k' }, k.label),
              el('span', { 'class': 'au-v' }, b ? [el('s', null, k.nowText), ' ', el('b', null, b.text)] : k.nowText)),
            open ? el('div', { 'class': 'au-opts', role: 'group', 'aria-label': k.label + ' 바꿀 값' }, k.options.map(function (o) {
              return el('button', { type: 'button', 'class': 'au-opt' + (b && b.value === o.v ? ' on' : ''), onclick: function () { pick(k, o); } }, o.text);
            })) : null);
        })));
    }
    function draw() {
      body.innerHTML = '';
      var need = st.second ? '두 칸까지 (회로 하나 · 코드 하나)' : '딱 한 칸';
      body.appendChild(el('ol', { 'class': 'au-steps' },
        el('li', { 'class': st.breaks.length ? 'done' : 'now' }, '망가뜨릴 칸 고르기 · ' + need),
        el('li', { 'class': st.clue ? 'done' : st.breaks.length ? 'now' : '' }, '단서 한 줄'),
        el('li', { 'class': st.breaks.length && st.clue ? 'now' : '' }, '내일 전광판에')));
      body.appendChild(el('div', { 'class': 'au-board' },
        side('circuit', '회로 손', '선·부품·저항'),
        side('code', '코드 손', '블록 칩')));
      body.appendChild(el('div', { 'class': 'au-clue' },
        el('h3', null, '단서'),
        el('div', { 'class': 'au-clues', role: 'radiogroup', 'aria-label': '단서 고르기' }, ctx.clues.map(function (c) {
          return el('button', { type: 'button', role: 'radio', 'aria-checked': String(st.clue === c), 'class': 'au-c' + (st.clue === c ? ' on' : ''),
            onclick: function () { st.clue = c; st.msg = null; draw(); } }, c);
        })),
        el('label', { 'class': 'au-free' },
          el('span', null, '한마디 더 (안 써도 돼요)'),
          (function () {
            var count = el('small', { 'class': 'au-count num' }, st.text.length + '/40');
            var inp = el('input', { type: 'text', maxlength: 40, value: st.text, placeholder: '예: 관람차 쪽 바람이 셌어요',
              oninput: function () { st.text = inp.value; count.textContent = inp.value.length + '/40'; },
              onkeydown: function (e) { e.stopPropagation(); }, onkeyup: function (e) { e.stopPropagation(); } });
            return el('span', { 'class': 'au-in' }, inp, count);
          })())));
      if (st.msg) body.appendChild(el('p', { 'class': 'au-msg' + (st.msgKind === 'solo' ? ' solo' : ''), role: 'status' }, st.msg));
      sendBtn.disabled = !(st.breaks.length && st.clue);
    }
    draw();
    return panel('이 판으로 고장 내기', { count: ctx.title, width: 820 }, [
      el('p', { 'class': 'panel-note' }, '방금 고친 판(정답)이에요. 하나만 망가뜨리면 내일 친구의 오늘의 고장이 돼요. 혼자서는 못 푸는 고장만 받아요. 글은 채팅과 같은 규칙으로 가려져요.'),
      body
    ], [el('button', { type: 'button', 'class': 'btn btn-line', onclick: closeTop }, '그만두기'), sendBtn]);
  }


  /* ───────── 시연 도구 ───────── */
  var demo = { root: null, open: false, busy: false, hot: null };
  function demoBuild() {
    R.demo.innerHTML = '';
    if (!demo.open) {
      R.demo.appendChild(el('button', { type: 'button', 'class': 'demo-pill' + (demo.hot ? ' nudge' : ''), onclick: function () { demo.open = true; demoBuild(); } }, icon('clock', 's'), '시연 도구'));
      return;
    }
    var st = S(), w = st.machines.wheel;
    function btn(kind, title, sub, disabled) {
      return el('button', { type: 'button', 'class': 'demo-btn' + (demo.hot === kind ? ' hot' : ''), disabled: demo.busy || !!disabled,
        onclick: function () { demo.hot = null; demo.open = false; demoBuild(); DL.emit('demo', { kind: kind }); } }, el('b', null, title), el('small', null, sub));
    }
    var nextK = data().machineOrder.filter(function (k) { var m = st.machines[k]; return m && m.stage >= 1 && m.stage < 4; })[0];
    var stageDone = !nextK;
    var nm = nextK ? st.machines[nextK] : null;
    R.demo.appendChild(el('section', { 'class': 'demo', 'aria-label': '시연 도구' },
      el('div', { 'class': 'demo-head' }, el('h2', null, '시연 도구'),
        el('button', { type: 'button', 'aria-label': '시연 도구 접기', onclick: function () { demo.open = false; demoBuild(); } }, icon('chev', 's'))),
      el('div', { 'class': 'demo-read' },
        el('span', null, el('b', null, st.dateLabel), ' · ', st.season.name.replace('2026 ', ''), ' ' + st.season.week + '/' + st.season.weeks + '주'),
        el('span', null, '관람차 ', el('b', null, w.stage >= 4 ? '다 살림' : w.stage + '단계 ' + w.progress + '/' + w.goal), ' · 오늘 ', el('b', null, st.player.playsToday + '/' + st.player.playsCap + '판'),
          st.pool.length ? [' · 출제 대기 ', el('b', null, st.pool.filter(function (id) { var f = DL.Main && DL.Main.faultDef ? DL.Main.faultDef(id) : null; return f && f.author && f.author.kind === 'kid'; }).length + '개')] : null)),
      el('div', { 'class': 'demo-btns' },
        btn('day', '다음 날', '오늘의 고장을 새로 뽑아요 · 밤사이 소식 · 어제 낸 고장이 친구 출제로'),
        btn('stage', '일주일 뒤', stageDone ? '네 기계를 다 살렸어요. 시즌 끝을 눌러 보세요' : nm.name + ' ' + nm.stage + '단계를 꽉 채우고 다음 단계로', stageDone),
        DL.flags.authoring ? btn('author', '출제 하나 넣기', st.player.name + particle(st.player.name, '이', '가') + ' 낸 고장을 하나 만들어요 · 다음 날 전광판에') : null,
        btn('season', '시즌 끝', '랭킹 · 이름 새긴 기념물 · 내 방에 놓기'),
        btn('reset', '처음부터', '모든 숫자를 처음으로 · 시작 화면')),
      el('div', { 'class': 'demo-links' },
        el('button', { type: 'button', onclick: function () { demo.open = false; demoBuild(); DL.emit('nav', { to: 'answers' }); } }, '멘토님 질문별 답'),
        el('button', { type: 'button', onclick: function () { demo.open = false; demoBuild(); DL.emit('nav', { to: 'operator' }); } }, '운영자 화면'),
        el('button', { type: 'button', onclick: function () { demo.open = false; demoBuild(); DL.emit('nav', { to: 'title' }); } }, '시작 화면'))
    ));
  }

  /* ───────── 키보드 ───────── */
  function typing(e) {
    var t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      if (chat.pop && !chat.pop.hidden) { chat.pop.hidden = true; return; }
      if (closeTop()) { e.preventDefault(); }
      return;
    }
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    var scr = S().screen;
    if (scr !== 'room' && scr !== 'island') return;
    if (modalStack.length || R.screen.childNodes.length) return;
    var k = e.key.toLowerCase();
    if (k === 'i') { UI.openPanel('I'); e.preventDefault(); }
    else if (k === 't') { UI.openPanel('T'); e.preventDefault(); }
    else if (k === 'r') { UI.openPanel('R'); e.preventDefault(); }
    else if (k === 'g') { UI.openPanel('G'); e.preventDefault(); }
    else if (k === 'v' && hud.space === 'island') { UI.openEmote(); e.preventDefault(); }
    else if (e.key === 'Enter' && chat.input) { chat.input.focus(); e.preventDefault(); }
  }

  /* ───────── 내보내기 ───────── */
  var UI = DL.UI = {
    worldReady: false,
    icon: icon,
    mask: mask,
    wheelSVG: wheelSVG,

    init: function () {
      R.hud = U.$('#hud'); R.screen = U.$('#screen-root'); R.modal = U.$('#modal-root');
      R.toast = U.$('#toast-root'); R.demo = U.$('#demo-root');
      DL.on('state', function () {
        if (refreshQueued) return;
        refreshQueued = true;
        requestAnimationFrame(refreshAll);
      });
      onRefresh(function () { if (demo.open) demoBuild(); });
      DL.on('chat:post', function (p) {
        if (!p || !p.text) return;
        chatAppend(p);
        if (hud.ticker && (p.from === 'sign' || p.kind === 'system' || p.kind === 'news')) {
          hud.ticker.push(p.text, { flash: p.from === 'sign' });
          if (p.from === 'sign' && p.text !== data().sign.welcome && news.indexOf(p.text) < 0) { news.push(p.text); if (news.length > 6) news.shift(); }
        }
      });
      window.addEventListener('keydown', onKey);
      demoBuild();
    },

    // 화면 바꾸기: 'title' | 'dashboard' | 'room' | 'island' | 'page' | 'none'
    show: function (name) {
      closeAllModals();
      if (name === 'title') { clearHUD(); titleScreen(); }
      else if (name === 'dashboard') { clearHUD(); dashboardScreen(); setGuide('dashboard'); }
      else if (name === 'room') { clearScreen(); buildHUD('room'); setGuide('room'); }
      else if (name === 'island') { clearScreen(); buildHUD('island'); setGuide('island'); }
      else { clearHUD(); clearScreen(); }
    },
    clearScreen: clearScreen,
    space: function () { return hud.space; },

    setWorldReady: function () {
      UI.worldReady = true;
      if (UI._titleLoad) UI._titleLoad.hidden = true;
    },

    guide: setGuide,

    setRepairMode: function (on) {
      document.body.classList.toggle('is-repair', !!on);
      if (on) { UI.hint(null); if (chat.pop) chat.pop.hidden = true; }
      setTimeout(function () { if (chat.log) chat.log.scrollTop = chat.log.scrollHeight; }, 320);
    },

    toggleChat: function (force) {
      chat.open = force == null ? !chat.open : !!force;
      if (chat.root) chat.root.hidden = !chat.open;
    },

    openEmote: function () {
      if (!chat.pop) return;
      if (!chat.open) UI.toggleChat(true);
      chat.pop.hidden = false;
      var b = chat.pop.querySelector('button'); if (b) b.focus();
    },

    // 핫스폿 안내: {id, label, enabled} 또는 null(지우기)
    hint: function (h) {
      if (!hud.hint) return;
      if (!h) { hud.hint.hidden = true; hud.hintId = null; if (hud.tip && hud.tip._want) hud.tip.hidden = false; return; }
      hud.hintId = h.id;
      hud.hint.innerHTML = '';
      hud.hint.className = 'hint' + (h.enabled ? '' : ' off');
      hud.hint.onclick = h.enabled ? function () { DL.emit('world:use', { id: h.id }); } : null;
      hud.hint.disabled = !h.enabled;
      if (h.enabled) { hud.hint.appendChild(el('span', { 'class': 'kbd' }, 'E')); hud.hint.appendChild(el('span', null, h.label)); }
      else { hud.hint.appendChild(icon('lock', 's')); hud.hint.appendChild(el('span', null, h.label)); }
      hud.hint.hidden = false;
      if (hud.tip) hud.tip.hidden = true;
    },
    hintId: function () { return hud.hintId; },

    // 아래 가운데 안내 (마이룸 첫 안내, 짝 기다리기 등). actions: [{label, primary, onClick}]
    tip: function (content, actions) {
      if (!hud.tip) return;
      if (!content) { hud.tip._want = false; hud.tip.hidden = true; return; }
      hud.tip.innerHTML = '';
      hud.tip.appendChild(icon(actions && actions.length ? 'clock' : 'pad', 'l'));
      hud.tip.appendChild(el('span', null, content));
      if (actions && actions.length) {
        hud.tip.appendChild(el('span', { 'class': 'hint-actions' }, actions.map(function (a) {
          return el('button', { type: 'button', 'class': 'btn ' + (a.primary ? 'btn-primary' : 'btn-line'), onclick: a.onClick }, a.label);
        })));
      }
      hud.tip._want = true;
      if (!hud.hintId) hud.tip.hidden = false;
    },

    rideBar: function (o) {
      if (hud.ride) { hud.ride.remove(); hud.ride = null; }
      if (!o) return;
      var kids = [el('p', null, o.text)];
      if (o.onPhoto) kids.push(el('button', { type: 'button', 'class': 'btn btn-primary', disabled: !!o.photoDisabled, onclick: o.onPhoto }, icon('camera', 's'), o.photoLabel || '사진 찍기'));
      if (o.onDown) kids.push(el('button', { type: 'button', 'class': 'btn btn-line', onclick: o.onDown }, '내려가기'));
      hud.ride = el('div', { 'class': 'ride-bar' }, kids);
      R.hud.appendChild(hud.ride);
      if (hud.tip) hud.tip.hidden = true;
      if (hud.hint) hud.hint.hidden = true;
    },

    openPanel: function (name) {
      if (!PANELS[name]) return null;
      // 같은 패널이 위에 있으면 닫기(단축키 토글)
      var top = modalStack[modalStack.length - 1];
      if (top && top._panel === name) { closeTop(); return null; }
      closeAllModals();
      if (chat.pop) chat.pop.hidden = true;
      var node = PANELS[name]();
      if (node) node._panel = name;
      return node;
    },
    closePanels: closeAllModals,

    openAuthor: openAuthor,
    conceptPic: conceptPic,
    markPill: markPill,
    toast: toast,
    caption: caption,
    clearToasts: clearToasts,
    showResult: showResult,
    showBanner: showBanner,
    showSeason: showSeason,
    showPhoto: showPhoto,
    confirm: confirmBox,

    // 가운데에 잠깐 띄우는 대신 화면 (repair.js가 없을 때 등)
    standIn: function (o) {
      return new Promise(function (resolve) {
        clearScreen();
        var node = el('div', { 'class': 'veil' }, el('div', { 'class': 'stand-in' },
          el('h2', null, o.title), el('p', null, o.text),
          el('div', { 'class': 'record-actions' }, (o.actions || []).map(function (a) {
            return el('button', { type: 'button', 'class': 'btn ' + (a.primary ? 'btn-primary' : 'btn-line'), onclick: function () { clearScreen(); resolve(a.id); } }, a.label);
          }))));
        R.screen.appendChild(node);
      });
    },

    loading: function (on, text) {
      var old = U.$('.loading-veil');
      if (old) old.remove();
      if (!on) return;
      R.screen.appendChild(el('div', { 'class': 'veil loading-veil' }, el('div', { 'class': 'title-load', style: { position: 'static', fontSize: '15px' } }, el('i'), text || '불러오는 중이에요')));
    },

    chatClear: function () { chatHistory.length = 0; news.length = 0; if (chat.log) chat.log.innerHTML = ''; },

    demo: {
      busy: function (b) { demo.busy = !!b; demoBuild(); },
      nudge: function (kind) { demo.hot = kind; demo.open = true; demoBuild(); },
      refresh: demoBuild,
      open: function (b) { demo.open = !!b; demoBuild(); }
    },

    reset: function () {
      closeAllModals();
      clearHUD(); clearScreen();
      UI.chatClear();
      guideSeen = {}; guideNow = 'dashboard';
      demo.hot = null; demo.busy = false; demo.open = false; demoBuild();
      chat.open = true;
    }
  };
})();
