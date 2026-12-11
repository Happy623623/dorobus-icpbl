/* ui.js — 화면 전환, 시작·대시보드·마이룸·섬 HUD, 채팅, 패널(R·T·I·우편함·이번 달 토벌·메뉴·도움말), 알림, 시연 도구 (주인: C)
   12/4 E단계(기획/29): 옛 점검대의 결과 카드 · 단계 배너 · 시즌 · 사진 · 관람차 미터 · 오늘의 고장 · 개념 도감 · 길잡이는 지웠다. 토벌 결과는 raid-flow.js 가 그린다.
   흐름(무엇을 언제)은 main.js가 정한다. 여기는 그리는 일과 버튼이 보내는 이벤트만.
   12/4 토벌 이식: 섬 HUD 의 내 판 · 보스 판 · 스킬 칸 · 작은 지도는 raid-flow.js(#raid-root)가 그리고, 여기는 채팅 · 메뉴 줄 · 패널만.
   랭킹(R) = 이달 딜 순위 · 칭호북(T) = 토벌 칭호 · 우편함 = 보상 편지 · 'raid' 패널 = 이번 달 토벌(전광판 · 대시보드 · 인포메이션). */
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
    cards: '<rect x="3.5" y="6" width="11" height="14" rx="2" fill="currentColor" stroke="none"/><path d="M8.5 4h10a2 2 0 0 1 2 2v12" fill="none"/>',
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
    star: '<path d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 18.9l1-5.4-4-3.8 5.4-.7z"/>'
  };

  function icon(name, cls) {
    return el('svg', { 'class': 'i' + (cls ? ' ' + cls : ''), viewBox: '0 0 24 24', 'aria-hidden': 'true', html: ICON[name] || '' });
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

  /* ───────── 왼쪽 세로 바 ───────── */
  function leftBar(space) {
    var soundBtn;
    function soundIcon() { soundBtn.innerHTML = ''; soundBtn.appendChild(icon(DL.audio.muted ? 'mute' : 'gear')); }
    var bar = el('nav', { 'class': 'lbar', 'aria-label': '마이룸 메뉴', 'data-ui': '' },
      el('div', { 'class': 'avatar', title: S().player.name, html: KID }),
      el('button', { type: 'button', 'aria-label': space === 'island' ? '마이룸으로' : '마이룸', 'data-tip': space === 'island' ? '마이룸으로' : '마이룸', onclick: function () {
        if (space === 'island') DL.emit('nav', { to: 'room' }); else UI.toast('지금 마이룸이에요');
      } }, icon('home')),
      el('button', { type: 'button', 'aria-label': '메뉴', 'data-tip': '메뉴', onclick: function () { UI.openPanel('menu'); } }, icon('grid')),
      mailBtn(),
      el('div', { 'class': 'sp' }),
      el('button', { type: 'button', 'class': 'on', 'aria-label': '채팅 열고 닫기', 'data-tip': '채팅', 'data-island-hide': '', onclick: function () { UI.toggleChat(); } }, icon('chat')),
      el('button', { type: 'button', 'aria-label': '조작 도움말', 'data-tip': '도움말', onclick: function () { UI.openPanel('help'); } }, icon('help')),
      soundBtn = el('button', { type: 'button', 'aria-label': '소리 켜고 끄기', 'data-tip': '소리', onclick: function () {
        DL.audio.muted = !DL.audio.muted; soundIcon();
        UI.toast(DL.audio.muted ? '소리를 껐어요' : '소리를 켰어요');
      } }),
      el('button', { type: 'button', 'class': 'exit', 'data-island-hide': '', 'aria-label': space === 'island' ? '마이룸으로' : '마이룸에서 나가기', 'data-tip': space === 'island' ? '마이룸으로' : '나가기', onclick: function () {
        if (space === 'island') { DL.emit('nav', { to: 'room' }); return; }
        UI.confirm({ icon: 'exit', title: '마이룸에서 나가기', text: '마이룸에서 나가 대시보드로 이동해요.', ok: '나가기', cancel: '취소', danger: true })
          .then(function (yes) { if (yes) DL.emit('nav', { to: 'dashboard' }); });
      } }, icon('exit'))
    );
    soundIcon();
    return bar;
  }

  // 우편함 단추(안 읽은 편지 수 표시) — 왼쪽 바 · 대시보드가 같이 쓴다
  function unread() { return (S().player.mail || []).filter(function (m) { return !m.read || !m.claimed; }).length; }
  function mailBtn(cls) {
    var b = el('button', { type: 'button', 'class': cls || '', 'aria-label': '우편함', 'data-tip': '우편함', 'data-mail': '', onclick: function () { UI.openPanel('mail'); } }, icon('mail', cls ? 'l' : null));
    var badge = el('span', { 'class': 'badge' });
    b.appendChild(badge);
    function draw() { if (!b.isConnected && b._drawn) { dropRefresh(draw); return; } b._drawn = true; var n = unread(); badge.textContent = String(n); badge.hidden = !n; }
    draw(); onRefresh(draw);
    return b;
  }

  /* ───────── 채팅 ───────── */
  var chat = { root: null, log: null, input: null, pop: null, open: true };
  var chatHistory = [];   // 화면을 옮겨도 남게 기록해 둔다

  function chatLine(p) {
    var from = p.from || 'system';
    var text = mask(p.text);
    var kind = p.kind || (from === 'system' ? 'system' : 'chat');
    if (from === 'sign') {
      return el('div', { 'class': 'msg sign' }, el('span', { 'class': 'msg-name' }, '전광판'), text);
    }
    if (from === 'system' || kind === 'system') {
      return el('div', { 'class': 'msg sys' }, text);
    }
    var name = displayName(from);
    var dot = el('i', { 'class': 'msg-dot', style: { background: friendColor(from) } });
    if (kind === 'emote') {
      return el('div', { 'class': 'msg emote' }, dot, el('b', { 'class': 'msg-name' }, name), text);
    }
    if (p.fromId && DL.Net && DL.Net.isMuted && DL.Net.isMuted(p.fromId)) return el('div', { 'class': 'msg', hidden: true });
    var line = el('div', { 'class': 'msg' + (from === 'me' ? ' me' : '') + (kind === 'quick' ? ' quick' : '') },
      dot, el('b', { 'class': 'msg-name' }, name), el('span', { 'class': 'msg-text' }, text));
    line.__fromId = p.fromId || null;
    // 서버에서 온 다른 아이의 글: 신고 (net.js). 신고하면 그 아이 글은 내 화면에서 가린다
    if (p.fromId && DL.Net && DL.Net.online && from !== 'me') {
      line.appendChild(el('button', { type: 'button', 'class': 'msg-report', 'aria-label': name + ' 글 신고', onclick: function () {
        DL.Net.report(p.fromId, p.id, '채팅').then(function () {
          UI.toast('신고했어요', { sub: '선생님이 확인해요. ' + name + '의 글은 내 화면에서 가려요.' });
        });
      } }, '신고'));
    }
    return line;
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
    chat.root = el('section', { 'class': 'chat', 'aria-label': '채팅', 'data-ui': '' }, chat.log, row, chat.pop);
    chat.root.hidden = !chat.open;
    setTimeout(function () { if (chat.log) chat.log.scrollTop = chat.log.scrollHeight; }, 0);
    return chat.root;
  }

  /* ───────── HUD ───────── */
  var hud = { space: null, hint: null, tip: null, hintId: null, refresh: null };

  function clearHUD() {
    if (hud.refresh) { dropRefresh(hud.refresh); hud.refresh = null; }
    R.hud.innerHTML = '';
    hud.space = null; hud.hint = null; hud.tip = null; hud.hintId = null;
    chat.root = chat.log = chat.input = chat.pop = null;
    document.body.classList.remove('on-island');
  }

  function peopleEl(n) {
    var p = el('div', { 'class': 'people', 'aria-label': '지금 함께 있는 사람' }, icon('people'), el('span', null, String(n)));
    return p;
  }

  function buildHUD(space) {
    clearHUD();
    hud.space = space;
    document.body.classList.toggle('on-island', space === 'island');
    var root = R.hud;
    root.appendChild(leftBar(space));
    // 섬(12/4 토벌): 내 판 · 보스 판 · 스킬 칸 · 작은 지도 · 전광판은 raid-flow.js 가 그린다. 여기는 메뉴 줄 · 채팅 · 안내
    var people = peopleEl(space === 'island' ? S().online : 1);
    var right = space === 'island' ? null : el('div', { 'class': 'hud-right' }, people);
    if (right) root.appendChild(right);
    root.appendChild(chatEl(space));
    hud.tip = el('div', { 'class': 'hint tip', hidden: true });
    hud.hint = el('button', { type: 'button', 'class': 'hint', hidden: true });
    root.appendChild(hud.tip);
    root.appendChild(hud.hint);
    hud.refresh = onRefresh(function () {
      if (right) people.lastChild.textContent = String(space === 'island' ? S().online : 1);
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
        el('button', { type: 'button', 'class': 'btn btn-glass', onclick: function () { demo.open = false; demoBuild(); DL.emit('nav', { to: 'answers', section: 'flow' }); } }, '최종 흐름'),
        el('button', { type: 'button', 'class': 'btn btn-glass', onclick: function () { demo.open = false; demoBuild(); DL.emit('nav', { to: 'operator' }); } }, '운영자 화면')
      ),
      el('p', { 'class': 'title-note' }, '섬의 다른 아이들 · 파티 친구는 컴퓨터가 움직여요 · 숫자는 예시예요 · 오른쪽 아래 시연 도구로 한 달 뒤로 넘길 수 있어요')
    ));
  }

  /* ───────── 대시보드 미니게임 탭 (기획/32) ─────────
     도로버스 미니게임 화면 결(자료/화면/05-미니게임.jpeg: 파란 띠 · '전체 · 타자' · 카드 · 플레이하기)에 산성비 카드 하나.
     산성비 = 도로버스 타자 미니게임(자료/IC-PBL-안내서-2026-2-원문.txt 417행). 여기는 연습장(혼자 · 내 기록만, 영균 11/30 '문은 둘') —
     비 스킬은 섬 광장 오락기에서 연다(카드 한 줄이 그걸 말한다). 플레이하기 = 같은 판(acid-rain.js)을 창으로 */
  var dashTab = 'dash';
  function rainArt() {
    var w = ['우산', '소나기', '무지개', '관람차'], pos = [[18, 34], [120, 60], [210, 26], [70, 96]];
    return '<span class="mg-cloud"></span>' + w.map(function (t, i) { return '<i style="left:' + pos[i][0] + 'px;top:' + pos[i][1] + 'px">' + t + '</i>'; }).join('') +
      '<span class="mg-town"><svg viewBox="0 0 330 46" preserveAspectRatio="none"><g fill="currentColor"><rect y="32" width="330" height="14"/><circle cx="60" cy="20" r="15" fill="none" stroke="currentColor" stroke-width="3"/><path d="M110 34 Q150 4 190 26 T270 18" fill="none" stroke="currentColor" stroke-width="4"/><path d="M280 32 L300 14 L320 32 Z"/></g></svg></span>' +
      '<span class="mg-new">NEW</span>';
  }
  function minigameTab() {
    var rec = el('b', { 'data-mgbest': '' }, S().player.rainBest ? U.fmt(S().player.rainBest) + '점' : '기록 없음');
    var card = el('article', { 'class': 'mg-card', 'data-mgcard': 'acid-rain' },
      el('div', { 'class': 'mg-art', html: rainArt() }),
      el('div', { 'class': 'mg-meta', html: '<b>타자</b> | 보통 | 30초' }),
      el('h3', null, '산성비'),
      el('p', null, '하늘에서 떨어지는 낱말을 땅에 닿기 전에 쳐서 없애요.'),
      el('div', { 'class': 'mg-isle', 'data-mgisle': '' }, '섬 오락기에서도 할 수 있어요 · 비 스킬'),
      el('div', { 'class': 'mg-rec' }, el('span', null, '내 기록'), rec),
      el('button', { type: 'button', 'class': 'mg-play', 'data-mgplay': '', onclick: function () { playRain(function (r) { rec.textContent = U.fmt(r.score) + '점'; }); } }, '플레이하기'));
    return el('main', { 'class': 'dash-body mg', 'data-minigames': '' },
      el('section', { 'class': 'mg-band' }, el('h1', null, '미니게임'), el('p', null, '짧고 재미있는 게임으로 실력을 키워보세요.')),
      el('div', { 'class': 'mg-body' }, el('div', { 'class': 'mg-chips' }, el('span', { 'class': 'on' }, '전체'), el('span', null, '타자')), el('div', { 'class': 'mg-cards' }, card)));
  }
  function playRain(onBest) {
    if (!DL.AcidRain || document.querySelector('[data-mgmodal]')) return;
    var box = el('div', { 'class': 'mg-modal-box' }), game = null;
    var wrap = el('div', { 'class': 'mg-modal', 'data-mgmodal': '' }, box);
    function close() { if (game) game.destroy(); wrap.remove(); }
    box.appendChild(el('div', { 'class': 'mg-modal-h' }, el('span', null, '산성비'), el('button', { type: 'button', 'data-mgclose': '', onclick: close }, '닫기')));
    document.body.appendChild(wrap);
    game = DL.AcidRain.mount(box, { seconds: 30, onEnd: function (r) {
      var p = S().player; if (!(p.rainBest >= r.score)) { p.rainBest = r.score; if (onBest) onBest(r); DL.emit('state', { path: 'player', value: p }); }
    } });
  }

  function dashboardScreen() {
    clearScreen();
    var st = S();
    var cellsEl = el('span', null, U.fmt(st.player.cells));
    var lvEl = el('span', { 'class': 'pill-lv' }, 'Lv. ' + st.player.level);
    var cv = el('canvas', { 'class': 'mini-sign' });
    var hpBar = el('i'), hpTxt = el('span'), daysEl = el('span', { 'class': 'num' }), rankEl = el('span', { 'class': 'num' }), runsEl = el('span', { 'class': 'num' });
    var onlineEl = el('span', { 'class': 'num' });
    var top3 = el('ol', { 'class': 'raid-top' });
    var mail = mailBtn('icon-btn');
    // 탭: 대시보드 · 미니게임(기획/32 — 도로버스 미니게임 탭에 산성비 카드. 다른 탭은 이 시연에 없다)
    var dashMain = null, gamesMain = null;
    function tab(name) {
      if (name === 'games' && !gamesMain) gamesMain = minigameTab();
      var on = name === 'games' ? gamesMain : dashMain, off = name === 'games' ? dashMain : gamesMain;
      if (off && off.parentNode) off.parentNode.replaceChild(on, off);
      tabDash.classList.toggle('on', name !== 'games'); tabGames.classList.toggle('on', name === 'games');
      dashTab = name;
    }
    var tabDash = el('button', { type: 'button', 'class': 'tab-btn on', 'data-dashtab': 'dash', onclick: function () { tab('dash'); } }, '대시보드');
    var tabGames = el('button', { type: 'button', 'class': 'tab-btn', 'data-dashtab': 'games', onclick: function () { tab('games'); } }, '미니게임');

    var page = el('div', { 'class': 'dash' },
      el('header', { 'class': 'dash-top' },
        el('div', { 'class': 'logo', 'aria-label': 'DOROBUS' }, el('span', { html: LOGO }), el('b', null, 'DOROBUS')),
        el('div', { 'class': 'sp' }),
        el('span', { 'class': 'pill-cell', 'aria-label': '셀' }, el('span', { html: CELL, style: { display: 'grid' } }), cellsEl),
        lvEl,
        mail,
        el('span', { 'class': 'profile' }, el('span', { 'class': 'avatar', html: KID }), el('span', null, st.player.name), icon('chev', 's'))
      ),
      el('nav', { 'class': 'dash-tabs', 'aria-label': '도로버스 탭' },
        tabDash, el('span', null, '내 수업'), el('span', null, '공작소'), el('span', null, '실제 계정 전환'), tabGames),
      dashMain = el('main', { 'class': 'dash-body' },
        el('section', { 'class': 'hello' },
          el('div', { 'class': 'hello-text' },
            el('div', { 'class': 'hello-live' }, el('i'), '접속중'),
            el('h1', null, '안녕하세요,', el('b', null, st.player.name + '님')),
            el('p', null, '오늘의 수업과 미션이 준비되어 있어요.')),
          el('div', { 'class': 'hello-stats' },
            el('div', null, el('strong', null, '1', el('small', null, '개')), el('span', null, '수강 중인 수업')),
            el('div', null, el('strong', null, '0', el('small', null, '개')), el('span', null, '제출해야 할 과제')))
        ),
        // 이번 달 월드 보스 토벌 (12/4) — 섬 전체가 같이 깎는 HP · 남은 날 · 내 딜 순위. 마이룸 포털 → 도로랜드 섬 → 나무 터널 보스 포털
        el('section', { 'class': 'today raid-card', 'aria-label': '이번 달 월드 보스 토벌' },
          el('span', { 'class': 'today-new' }, '월드 보스'),
          el('div', null,
            el('h2', null, S().worldBoss.month + ' 월드 보스 「' + S().worldBoss.boss + '」 토벌'),
            el('p', { 'class': 'today-sub' }, '마이룸 포털 너머 도로랜드 섬 · 롤러코스터 나무 터널. 섬의 모두가 한 달 동안 함께 깎아요.'),
            cv,
            el('div', { 'class': 'raid-hp' }, hpBar, hpTxt),
            top3),
          el('div', { 'class': 'today-side' },
            el('div', { 'class': 'today-online' }, '남은 날', daysEl),
            el('div', { 'class': 'today-online' }, '이달 내 딜 순위', rankEl),
            el('div', { 'class': 'today-online' }, '내 토벌', runsEl),
            el('div', { 'class': 'today-online' }, '지금 도로랜드 섬에', onlineEl),
            el('ol', { 'class': 'route', 'aria-label': '들어가는 길' },
              [['대시보드', 'here'], ['마이룸', ''], ['파란 포털', 'portal'], ['도로랜드 섬', '']].map(function (r) {
                return el('li', { 'class': r[1] }, el('span', null, r[0]));
              })),
            el('button', { type: 'button', 'class': 'btn btn-line', 'data-raidpanel': '', onclick: function () { UI.openPanel('raid'); } }, '이번 달 토벌 보기'),
            el('button', { type: 'button', 'class': 'btn btn-primary', onclick: function () { DL.emit('nav', { to: 'room' }); } }, '마이룸에서 들어가기'))
        ),
        el('section', { 'class': 'ghost', 'aria-hidden': 'true' },
          el('h3', null, '이번 주 학습 현황'),
          el('div', { 'class': 'ghost-chart' }),
          el('div', { 'class': 'ghost-days' }, ['월', '화', '수', '목', '금', '토', '일'].map(function (d) { return el('span', null, d); })))
      )
    );
    R.screen.appendChild(page);
    if (dashTab === 'games') tab('games');
    dashTicker = DL.Dot.ticker(cv, { rows: 14, speed: 22, font: '"IBM Plex Sans KR"' });

    function draw() {
      var s = S(), w = s.worldBoss, RF = DL.RaidFlow;
      cellsEl.textContent = U.fmt(s.player.cells);
      lvEl.textContent = 'Lv. ' + s.player.level;
      var k = w.hpMax ? w.hpLeft / w.hpMax : 0;
      hpBar.style.width = (k * 100).toFixed(1) + '%';
      hpTxt.textContent = w.done ? '토벌 완료!' : '남은 HP ' + U.fmt(w.hpLeft) + ' (' + (k * 100).toFixed(1) + '%)';
      daysEl.textContent = w.done ? '끝' : w.days + '일';
      var me = RF ? RF.myRank() : null;
      rankEl.textContent = me ? me.rank + '위' : '-';
      runsEl.textContent = s.player.raid.runs + '판';
      onlineEl.textContent = s.online + '명';
      top3.innerHTML = '';
      (RF ? RF.ranking().slice(0, 3) : []).forEach(function (r) { top3.appendChild(el('li', { 'class': r.me ? 'me' : '' }, el('b', null, r.rank + '위'), el('span', null, r.name), el('small', { 'class': 'num' }, U.fmt(r.dmg)))); });
      dashTicker.setMessages(w.done ? [w.month + ' 월드 보스 ' + w.boss + ' 토벌 완료! 다음 달 새 보스를 기다려요'] :
        [w.month + ' 월드 보스 ' + w.boss + '  남은 HP ' + (k * 100).toFixed(0) + '%', '남은 날 ' + w.days + '일', me ? '이달 내 딜 순위 ' + me.rank + '위' : '', data().sign.online(s.online)]);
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

  /* 인벤토리 치장 한 칸: 그림(롤롤이 헬멧 — 분홍 코스터 차 · 큰 눈) · 쓰기/벗기. 누르면 그 자리에서 단추만 바뀐다(창은 그대로) */
  function cosSVG(c) {
    var sh = (c && c.shell) || '#ff8fa3', tr = (c && c.trim) || '#fff3e0';
    return '<svg viewBox="0 0 120 90" aria-hidden="true"><ellipse cx="60" cy="80" rx="40" ry="6" fill="rgba(74,63,92,.12)"/>' +
      '<circle cx="28" cy="70" r="9" fill="#6a5a86"/><circle cx="92" cy="70" r="9" fill="#6a5a86"/><circle cx="28" cy="70" r="3.5" fill="' + tr + '"/><circle cx="92" cy="70" r="3.5" fill="' + tr + '"/>' +
      '<rect x="14" y="24" width="92" height="50" rx="25" fill="' + sh + '"/><rect x="14" y="56" width="92" height="9" rx="4.5" fill="' + tr + '"/>' +
      '<ellipse cx="60" cy="22" rx="26" ry="8" fill="#7a5a96"/><path d="M44 20 Q60 6 76 20" fill="none" stroke="#ffd166" stroke-width="4" stroke-linecap="round"/>' +
      '<ellipse cx="46" cy="42" rx="9" ry="10.5" fill="#fff"/><ellipse cx="74" cy="42" rx="9" ry="10.5" fill="#fff"/><ellipse cx="47" cy="43" rx="5" ry="6" fill="#3b3350"/><ellipse cx="75" cy="43" rx="5" ry="6" fill="#3b3350"/>' +
      '<circle cx="45" cy="40" r="1.8" fill="#fff"/><circle cx="73" cy="40" r="1.8" fill="#fff"/><ellipse cx="31" cy="52" rx="5" ry="3" fill="#ffa3bb"/><ellipse cx="89" cy="52" rx="5" ry="3" fill="#ffa3bb"/>' +
      '<circle cx="22" cy="44" r="4" fill="#fff6c2"/><circle cx="98" cy="44" r="4" fill="#fff6c2"/><ellipse cx="60" cy="54" rx="4" ry="2" fill="#5a3050"/></svg>';
  }
  function cosItem(it) {
    var C = DL.Cosmetics, c = C ? C.get(it.id) : null;
    function on() { return !!C && C.wearOf(S().player, (c && c.slot) || 'head') === it.id; }
    var btn = el('button', { type: 'button', 'class': 'cos-btn', 'data-wear': it.id });
    var card = el('div', { 'class': 'inv cos', 'data-cos': it.id }, el('div', { 'class': 'inv-pic cos', html: cosSVG(c) }), el('h3', null, it.name), it.desc ? el('p', null, it.desc) : null, btn);
    function draw() { var w = on(); btn.textContent = w ? '벗기' : '쓰기'; btn.classList.toggle('off', w); card.classList.toggle('on', w); btn.setAttribute('aria-pressed', w ? 'true' : 'false'); }
    btn.onclick = function () {
      if (!C) return;
      var w = on(), changedNow = false;
      DL.update(function (s) { changedNow = C.setWear(s.player, w ? null : it.id); });
      if (changedNow && DL.audio && DL.audio.chime && !w) DL.audio.chime();
      draw();
    };
    draw();
    return card;
  }

  var PANELS = {
    menu: function () {
      var back = el('div', { 'class': 'sheet-back', onclick: function (e) { if (e.target === back) closeTop(); } },
        el('aside', { 'class': 'sheet', role: 'dialog', 'aria-label': '메뉴' },
          el('h2', null, '메뉴'),
          el('div', { 'class': 'sheet-list' },
            el('button', { type: 'button', 'class': 'menu-btn', onclick: function () { closeTop(); UI.openPanel('I'); } }, icon('bag'), '인벤토리', el('span', { 'class': 'sp' }), el('span', { 'class': 'k' }, 'I')),
            el('button', { type: 'button', 'class': 'menu-btn', onclick: function () { closeTop(); UI.openPanel('T'); } }, icon('book'), '칭호북', el('span', { 'class': 'sp' }), el('span', { 'class': 'k' }, 'T')),
            el('button', { type: 'button', 'class': 'menu-btn', onclick: function () { closeTop(); UI.openPanel('R'); } }, icon('trophy'), '랭킹 · 이달 딜 순위', el('span', { 'class': 'sp' }), hud.space === 'island' ? null : el('span', { 'class': 'k' }, 'R')),
            el('button', { type: 'button', 'class': 'menu-btn', onclick: function () { closeTop(); UI.openPanel('mail'); } }, icon('mail'), '우편함', el('span', { 'class': 'sp' }), unread() ? el('small', null, '새 편지 ' + unread()) : null),
            el('button', { type: 'button', 'class': 'menu-btn', onclick: function () { closeTop(); UI.openPanel('raid'); } }, icon('star'), '이번 달 토벌', el('span', { 'class': 'sp' })),
            el('button', { type: 'button', 'class': 'menu-btn', disabled: hud.space !== 'island' || !DL.SkillBook, onclick: function () { closeTop(); if (DL.SkillBook) DL.SkillBook.open(); } }, icon('cards'), '스킬 도감', el('span', { 'class': 'sp' }), hud.space !== 'island' ? el('small', null, '섬에서') : null, el('span', { 'class': 'k' }, 'K')),
            el('button', { type: 'button', 'class': 'menu-btn', disabled: hud.space !== 'island', onclick: function () { closeTop(); UI.openEmote(); } }, icon('smile'), '감정표현', el('span', { 'class': 'sp' }), hud.space !== 'island' ? el('small', null, '섬에서') : null, el('span', { 'class': 'k' }, 'V')),
            el('button', { type: 'button', 'class': 'menu-btn', disabled: true }, icon('paw'), '펫', el('span', { 'class': 'sp' }), el('span', { 'class': 'k' }, 'P')),
            el('button', { type: 'button', 'class': 'menu-btn', disabled: true }, icon('image'), '창작물', el('span', { 'class': 'sp' }), el('span', { 'class': 'k' }, 'C'))
          )));
      return pushModal(back);
    },

    // 랭킹(R) = 이달 월드 보스 딜 순위 (12/4 토벌). 매달 처음부터 · 순위 보상은 토벌 완료 때 우편함으로
    R: function () {
      var RF = DL.RaidFlow, w = S().worldBoss;
      if (!RF) return panel('랭킹', null, el('p', { 'class': 'panel-note' }, '토벌 정보가 없어요'));
      var rk = RF.ranking(), me = RF.myRank(), tier = RF.tierOf(me.rank);
      function row(r) {
        var t = RF.tierOf(r.rank);
        return el('li', { 'class': r.me ? 'me' : '' }, el('span', { 'class': 'n' }, r.rank + '위'), el('span', null, r.name + (r.me ? ' (나)' : '')), el('span', { 'class': 'd' }, U.fmt(Math.round(r.dmg))),
          t.id === 'all' ? el('span') : el('span', { 'class': 't ' + t.id }, t.name + ' 보상'));
      }
      var list = el('ol', { 'class': 'rk-list' }, rk.slice(0, 8).map(row));
      if (me.rank > 8) { list.appendChild(el('li', { 'class': 'gap' }, '⋯')); list.appendChild(row(me)); }
      return panel('랭킹', { count: w.month + ' 월드 보스 「' + w.boss + '」 딜 순위', width: 620 }, el('div', { 'class': 'rl-panel', 'data-rank': '' },
        el('div', { 'class': 'rk-head' }, el('span', null, '이달 내 순위'), el('b', null, me.rank + '위'), el('span', null, U.fmt(Math.round(me.dmg)) + ' 딜'), el('span', { 'class': 'sp' }), el('span', null, '받을 보상 · ' + tier.name)),
        list,
        el('p', { 'class': 'rk-note' }, '토벌할 때마다 내 딜이 쌓여요. 섬 전체 HP 가 0 이 되면 토벌 완료 — 순위 보상은 우편함으로 오고, 다음 달 1일에 순위만 처음부터예요. 다른 이름은 예시예요.')));
    },

    // 칭호북(T) = 토벌 칭호
    T: function () {
      var got = S().player.titles, RF = DL.RaidFlow, list = data().raid.titles;
      var have = list.filter(function (t) { return got.indexOf(t.id) >= 0; }).length;
      return panel('칭호북', { count: have + '/' + list.length, width: 680 }, el('div', { 'class': 'rl-panel' }, el('div', { 'class': 'tt-grid' }, list.map(function (t) {
        var p = RF ? RF.titleProgress(t.id) : 0, has = got.indexOf(t.id) >= 0;
        if (has) p = t.goal;
        return el('div', { 'class': 'tt' + (has ? ' got' : ''), 'data-title': t.id },
          el('h3', null, t.name), el('p', null, t.how),
          el('div', { 'class': 'bar' }, el('i', { style: { width: Math.round(Math.min(1, p / t.goal) * 100) + '%' } })),
          el('div', { 'class': 'st' }, el('span', null, Math.min(p, t.goal) + '/' + t.goal), has ? el('b', null, '받았어요') : el('span', null, '토벌로 받아요')));
      }))));
    },

    // 우편함 — 토벌 보상 상자 · 순위 보상 편지. '받기' = 물건은 인벤토리, 셀은 셀로
    mail: function () {
      var box = el('div', { 'class': 'mail-list' });
      function draw() {
        box.innerHTML = '';
        var list = S().player.mail || [];
        if (!list.length) box.appendChild(el('p', { 'class': 'panel-note' }, '편지가 없어요. 토벌하면 보상 상자가 와요.'));
        list.forEach(function (m) {
          var items = (m.items || []).map(function (it) { return el('span', null, it.name + (it.n > 1 ? ' ×' + it.n : '')); });
          if (m.cells) items.push(el('span', { 'class': 'c' }, '셀 +' + m.cells));
          box.appendChild(el('article', { 'class': 'mail' + (!m.read || !m.claimed ? ' new' : ''), 'data-mailid': m.id },
            el('span', { 'class': 'mail-ic' }, icon('mail')),
            el('h3', null, m.title), el('span', { 'class': 'at' }, m.at || ''),
            el('p', null, (m.from ? m.from + ' · ' : '') + m.body),
            items.length ? el('div', { 'class': 'items' }, items) : null,
            !m.claimed ? el('button', { type: 'button', 'class': 'btn btn-primary', 'data-claim': m.id, onclick: function () { claim(m.id); } }, '받기') : null));
        });
      }
      function claim(id) {
        var got = null;
        DL.update(function (s) {
          var m = (s.player.mail || []).filter(function (x) { return x.id === id; })[0]; if (!m || m.claimed) return;
          m.claimed = true; m.read = true; got = m;
          s.player.cells += m.cells || 0;
          (m.items || []).forEach(function (it) {
            var have = s.player.inventory.filter(function (x) { return x.id === it.id; })[0];
            if (have) { if (have.kind !== 'cosmetic') have.n = (have.n || 1) + (it.n || 1); }   // 치장은 하나면 된다(겹쳐 쌓지 않음)
            else s.player.inventory.push({ id: it.id, kind: it.kind || 'raid', name: it.name, n: it.n || 1, desc: it.kind === 'cosmetic' ? ((DL.data.cosmetic && DL.data.cosmetic(it.id) || {}).desc || m.title) : m.title });
          });
        });
        if (got) { DL.audio.chime(); toast('보상을 받았어요', { sub: (got.items || []).map(function (it) { return it.name + (it.n > 1 ? ' ×' + it.n : ''); }).concat(got.cells ? ['셀 +' + got.cells] : []).join(' · ') + ' · 인벤토리(I)에 들어왔어요' }); }
        draw();
      }
      draw();
      // 열면 읽은 것으로(받기 전 상자는 그대로 '새 편지')
      DL.update(function (s) { (s.player.mail || []).forEach(function (m) { if (m.claimed) m.read = true; }); });
      var all = el('button', { type: 'button', 'class': 'btn btn-line', onclick: function () { (S().player.mail || []).filter(function (m) { return !m.claimed; }).map(function (m) { return m.id; }).forEach(claim); } }, '모두 받기');
      return panel('우편함', { count: (S().player.mail || []).length + '통', width: 640 }, el('div', { 'class': 'rl-panel' }, box), [all, el('button', { type: 'button', 'class': 'btn btn-primary', onclick: closeTop }, '닫기')]);
    },

    // 이번 달 토벌 — 섬 전광판 · 대시보드 · 광장 인포메이션에서 연다 (월드 보스 HP · 남은 날 · 딜 순위 · 순위 보상)
    raid: function () {
      var RF = DL.RaidFlow; if (!RF) return null;
      var d = RF.boardData(), rk = RF.ranking(), tier = RF.tierOf(d.me.rank), T = data().raid.tiers;
      var rows = rk.slice(0, 8).map(function (r) { return el('li', { 'class': r.me ? 'me' : '' }, el('b', null, r.rank + '위'), el('span', null, r.name), el('small', null, U.fmt(Math.round(r.dmg)))); });
      if (d.me.rank > 8) { rows.push(el('li', { 'class': 'gap' }, '…')); rows.push(el('li', { 'class': 'me' }, el('b', null, d.me.rank + '위'), el('span', null, d.me.name), el('small', null, U.fmt(Math.round(d.me.dmg))))); }
      return panel('이번 달 토벌', { count: d.month + ' · 섬 전체가 함께', width: 680 }, el('div', { 'class': 'rl-panel' }, el('div', { 'class': 'd-board', 'data-board': '' },
        el('span', { 'class': 'd-eyebrow' }, d.month + ' 월드 보스'), el('h2', null, '「' + d.boss + '」'),
        el('div', { 'class': 'd-bar' }, el('i', { style: { width: (d.hpLeft / d.hpMax * 100) + '%' } }), el('span', null, U.fmt(Math.round(d.hpLeft)) + ' / ' + U.fmt(d.hpMax))),
        d.done ? el('p', { 'class': 'd-done' }, '토벌 완료!') : el('p', { 'class': 'd-bsub', html: '남은 날 <b>' + d.days + '일</b> · 섬의 모두가 같이 깎는 HP · 나는 <b>' + d.me.rank + '위</b> · 토벌 ' + d.runs + '판' }),
        el('ol', { 'class': 'd-rlist' }, rows),
        el('div', { 'class': 'd-tiers' }, T.map(function (t) { var tt = data().raid.titles.filter(function (x) { return x.id === t.title; })[0]; return el('div', { 'class': t.id === tier.id ? 'mine' : '' }, el('b', null, t.name), (tt ? '칭호 「' + tt.name + '」 · ' : '') + t.item); })))),
        [el('span', { 'class': 'panel-note', style: { margin: 0, flex: 1 } }, '보스 포털 = 롤러코스터 나무 터널 · 파티 4명(빈자리는 봇)'), el('button', { type: 'button', 'class': 'btn btn-primary', onclick: closeTop }, '닫기')]);
    },

    I: function () {
      var inv = S().player.inventory;
      var items = inv.length ? inv.map(function (it) {
        if (it.kind === 'cosmetic') return cosItem(it);   // 치장: 쓰기 · 벗기(상태 player.wear 한 곳 — 섬 · 마이룸 · 토벌 머리가 같이 바뀐다)
        var pic = el('div', { 'class': 'inv-pic' + (it.kind === 'raid' ? ' raid' : '') });
        if (it.src) pic.appendChild(el('img', { src: it.src, alt: it.name }));
        else if (it.kind === 'raid') pic.appendChild(el('span', { 'class': 'inv-raid', html: DL.SkillIcons ? DL.SkillIcons.svg(/결정|물방울/.test(it.name) ? 'bubble' : /인형/.test(it.name) ? 'whirl' : 'tide') : '' }));   // 토벌 보상(우편함에서 받은 것)
        else pic.appendChild(icon('bag'));
        return el('div', { 'class': 'inv' }, pic, el('h3', null, it.name + (it.n > 1 ? ' ×' + it.n : '')), it.desc ? el('p', null, it.desc) : null,
          it.placed ? el('span', { 'class': 'placed' }, '마이룸에 놓였어요') : null);
      }) : [el('div', { 'class': 'inv-empty' }, '아직 비어 있어요. 토벌 보상 상자는 우편함에서 받으면 여기에 들어와요.')];
      return panel('인벤토리', { count: inv.length + '개' }, [
        el('div', { 'class': 'inv-grid' }, items),
        el('div', { 'class': 'shop' }, el('h3', null, '셀을 쓰는 곳'),
          el('div', { 'class': 'shop-row' }, el('span', null, '상점 · 마이룸 가구와 스킨 (도로버스 상점)'), el('span', null, '셀')),
          el('p', { 'class': 'panel-note', style: { margin: '10px 0 0' } }, '셀은 토벌 한 판마다 조금 · 순위 보상으로 받아요. 셀로 스킬 레벨이나 보스 HP 를 살 수는 없어요 — 직접 해야 올라요.'))
      ]);
    },

    help: function () {
      return panel('조작 도움말', null, [
        el('div', { 'class': 'keys' },
          el('span', { 'class': 'kbd' }, '우클릭'), el('span', null, '그 자리로 걷기 · 이상 현상을 누르면 물총 · 장소(포털 · 점검대 · 전광판)를 누르면 걸어가 써요'),
          el('span', null, el('span', { 'class': 'kbd' }, 'Q'), el('span', { 'class': 'kbd' }, 'W'), el('span', { 'class': 'kbd' }, 'E'), el('span', { 'class': 'kbd' }, 'R')), el('span', null, '스킬 겨누기 → 왼쪽 클릭으로 쓰기 (섬 · 토벌 같아요)'),
          el('span', { 'class': 'kbd' }, 'D'), el('span', null, '구르기'),
          el('span', null, el('span', { 'class': 'kbd' }, 'Space'), ' ', el('span', { 'class': 'kbd' }, 'Y')), el('span', null, '카메라를 나에게 · 카메라 따라가기 고정 (화면 끝에 커서를 대면 화면이 밀려요)'),
          el('span', { 'class': 'kbd' }, 'E'), el('span', null, '가까운 곳 쓰기 (스킬 E 보다 먼저)'),
          el('span', { 'class': 'kbd' }, 'K'), el('span', null, '스킬 도감 · Q W E R 에 끌어 넣기 (섬에서)'),
          el('span', null, el('span', { 'class': 'kbd' }, 'I'), ' ', el('span', { 'class': 'kbd' }, 'T')), el('span', null, '인벤토리 · 칭호북 (랭킹은 메뉴 · 마이룸에선 R)'),
          el('span', { 'class': 'kbd' }, 'Enter'), el('span', null, '채팅 쓰기'),
          el('span', { 'class': 'kbd' }, 'V'), el('span', null, '감정표현 (도로랜드 섬에서)'),
          el('span', { 'class': 'kbd' }, 'Esc'), el('span', null, '창 닫기 · 마우스 풀기')),
        el('p', { 'class': 'panel-note', style: { margin: '16px 0 0' } }, '섬의 다른 아이들 · 파티 친구는 컴퓨터가 움직여요(서버에 친구가 있으면 진짜 사람). 숫자는 예시예요.')
      ]);
    }
  };

  /* ───────── 알림 · 자막 ───────── */
  var toastEl = null, toastTimer = 0;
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
    clearTimeout(toastTimer);
    if (toastEl) toastEl.classList.remove('on');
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

  /* ───────── 시연 도구 ───────── */
  var demo = { root: null, open: false, busy: false, hot: null };
  function demoBuild() {
    R.demo.innerHTML = '';
    if (!demo.open) {
      R.demo.appendChild(el('button', { type: 'button', 'class': 'demo-pill' + (demo.hot ? ' nudge' : ''), onclick: function () { demo.open = true; demoBuild(); } }, icon('clock', 's'), '시연 도구'));
      return;
    }
    var st = S(), w = st.worldBoss;
    function btn(kind, title, sub, disabled) {
      return el('button', { type: 'button', 'class': 'demo-btn' + (demo.hot === kind ? ' hot' : ''), disabled: demo.busy || !!disabled,
        onclick: function () { demo.hot = null; demo.open = false; demoBuild(); DL.emit('demo', { kind: kind }); } }, el('b', null, title), el('small', null, sub));
    }
    R.demo.appendChild(el('section', { 'class': 'demo', 'aria-label': '시연 도구' },
      el('div', { 'class': 'demo-head' }, el('h2', null, '시연 도구'),
        el('button', { type: 'button', 'aria-label': '시연 도구 접기', onclick: function () { demo.open = false; demoBuild(); } }, icon('chev', 's'))),
      el('div', { 'class': 'demo-read' },
        el('span', null, el('b', null, w.month + ' 월드 보스 「' + w.boss + '」'), ' · ', w.done ? '토벌 완료' : '남은 HP ' + Math.round(w.hpLeft / w.hpMax * 100) + '% · ' + w.days + '일'),
        el('span', null, '나 ', el('b', null, 'Lv' + st.player.level), ' · 토벌 ', el('b', null, st.player.raid.runs + '판'), ' · 셀 ', el('b', null, U.fmt(st.player.cells)))),
      el('div', { 'class': 'demo-btns' },
        btn('month', '한 달 뒤', w.done ? '이미 토벌 완료예요' : '섬 전체 HP 0 · 토벌 완료 · 딜 순위 보상 · 다음 달 예고', w.done),
        btn('reset', '처음부터', '모든 숫자를 처음으로 · 시작 화면'),
        el('a', { 'class': 'demo-btn', href: '?present=1' + (/[?&]gfx=\w+/.test(location.search) ? '&' + /[?&](gfx=\w+)/.exec(location.search)[1] : '') }, el('b', null, '발표 모드'), el('small', null, '단계 막대 1~8 · N 으로 넘기기'))),
      el('div', { 'class': 'demo-links' },
        el('button', { type: 'button', onclick: function () { demo.open = false; demoBuild(); DL.emit('nav', { to: 'answers' }); } }, '멘토님 질문별 답'),
        el('button', { type: 'button', onclick: function () { demo.open = false; demoBuild(); DL.emit('nav', { to: 'answers', section: 'flow' }); } }, '최종 흐름'),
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
    if (DL.RaidFlow && DL.RaidFlow.blocksKeys()) return;   // 미니게임 · 파티 · 토벌 · 결과 덮개 동안은 섬 단축키를 안 받는다
    var k = e.key.toLowerCase();
    // 섬(12/4 롤 조작): Q W E R = 스킬 · D = 구르기 · K = 스킬 도감(skillbook.js) — 그래서 랭킹 R 은 마이룸에서만 키로, 섬에선 메뉴로
    if (k === 'i') { UI.openPanel('I'); e.preventDefault(); }
    else if (k === 't') { UI.openPanel('T'); e.preventDefault(); }
    else if (k === 'r' && scr === 'room') { UI.openPanel('R'); e.preventDefault(); }
    else if (k === 'v' && hud.space === 'island') { UI.openEmote(); e.preventDefault(); }
    else if (e.key === 'Enter' && chat.input) { chat.input.focus(); e.preventDefault(); }
  }

  /* ───────── 내보내기 ───────── */
  var UI = DL.UI = {
    worldReady: false,
    icon: icon,
    kid: KID,   // 도로버스 아바타 그림(섬 내 판 · 대시보드가 같이 쓴다)
    mask: mask,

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
      });
      window.addEventListener('keydown', onKey);
      demoBuild();
    },

    // 화면 바꾸기: 'title' | 'dashboard' | 'room' | 'island' | 'page' | 'none'
    show: function (name) {
      closeAllModals();
      if (name === 'title') { clearHUD(); titleScreen(); }
      else if (name === 'dashboard') { clearHUD(); dashboardScreen(); }
      else if (name === 'room') { clearScreen(); buildHUD('room'); }
      else if (name === 'island') { clearScreen(); buildHUD('island'); }
      else { clearHUD(); clearScreen(); }
    },
    clearScreen: clearScreen,
    space: function () { return hud.space; },

    setWorldReady: function () {
      UI.worldReady = true;
      if (UI._titleLoad) UI._titleLoad.hidden = true;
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

    panel: panel,
    // 지금 맨 위 창: 패널 이름('raid' · 'R' · …) · 이름 없는 창이면 'modal' · 없으면 null (raid-flow.js 가 섬 조작을 멈출 때 본다)
    panelOpen: function () { var t = modalStack[modalStack.length - 1]; return t ? (t._panel || 'modal') : null; },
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

    toast: toast,
    clearToasts: clearToasts,
    confirm: confirmBox,

    // 불러오는 중(F 12/5): 파스텔 카드 · 통통 튀는 세 점 · 모델 받기 진행 막대. 0.2초 안에 끝나면 아예 안 보인다(깜빡임 없음 — CSS 늦게 나타나기),
    // 끝나면 짧게 사라진다. 진행 = 받기 시작한 모델 파일 중 끝난 수(DL.Models.progress) — 모델이 다 오면 '마무리 중'(셰이더 준비)
    loading: function (on, text) {
      U.$$('.loading-veil').forEach(function (old) {
        if (old._raf) cancelAnimationFrame(old._raf);
        if (!old.classList.contains('out')) { old.classList.add('out'); setTimeout(function () { old.remove(); }, 220); }
      });
      if (!on) return;
      var bar = el('i'), note = el('small', null, ''), veil = el('div', { 'class': 'veil loading-veil', role: 'status', 'aria-live': 'polite' },
        el('div', { 'class': 'load-card' }, el('div', { 'class': 'load-dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), el('b', null, text || '불러오는 중이에요'), el('div', { 'class': 'load-bar' }, bar), note));
      R.screen.appendChild(veil);
      (function tick() {
        if (!veil.isConnected || veil.classList.contains('out')) return;
        var p = DL.Models && DL.Models.progress ? DL.Models.progress() : null, k = p && p.total ? p.done / p.total : 0;
        bar.style.width = Math.round(12 + 80 * k) + '%';
        note.textContent = p && p.total ? (p.done < p.total ? '모델 ' + p.done + ' / ' + p.total : '마무리 중이에요') : '';
        veil._raf = requestAnimationFrame(tick);
      })();
    },

    chatClear: function () { chatHistory.length = 0; if (chat.log) chat.log.innerHTML = ''; },

    demo: {
      busy: function (b) { demo.busy = !!b; demoBuild(); },
      refresh: demoBuild,
      open: function (b) { demo.open = !!b; demoBuild(); }
    },

    reset: function () {
      closeAllModals();
      clearHUD(); clearScreen();
      UI.chatClear();
      demo.hot = null; demo.busy = false; demo.open = false; demoBuild();
      chat.open = true;
    }
  };
})();
