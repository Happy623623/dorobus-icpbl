/* repair.js — 함께 고치기 판 (주인: B)
   SPEC 7-1~7-4. 한 판을 두 아이가 같이 본다: 회로 담당(손) + 코드 담당(코드), 측정기 하나, 확인 신호 4칸, 가상 시험.
   밖으로 내보내는 것: DL.Repair = { open, close, isOpen }  (결과는 'repair:solved' / 'repair:closed' 이벤트로만)
   말은 큰 채팅 하나로만: DL.emit('chat:post', {from, text, kind}) · 아이 입력은 DL.on('chat:send') */
(function () {
  'use strict';

  var DL = window.DL = window.DL || {};
  var NS = 'http://www.w3.org/2000/svg';

  var FRIEND_COLORS = { '민서': '#F7A8B8', '하준': '#8EC5FF', '서윤': '#FFD27A', '도윤': '#B9A6F2', '예린': '#9AE0C8', '지호': '#FFB38A' };
  var ROLE_NAMES = { circuit: '회로 담당', code: '코드 담당' };
  // 자리 이름은 그 고장의 분야로(메이킹 자리 · 컴퓨팅 자리 · 디지털 자리 …). 분야를 모르면 옛 이름
  function roleName(r) { return DL.Flow && S && S.fault ? DL.Flow.seatName(S.fault, r) : ROLE_NAMES[r]; }
  var CELLS = ['code', 'link', 'parts', 'output'];
  var CELL_NAMES = { code: '코드', link: '연결', parts: '부품', output: '출력' };
  var NOTE_NAMES = { 196: '솔', 262: '도', 330: '미', 440: '라' };
  var IDLE_SELF_MS = 25000;   // 7-4: 25초 넘게 아무 일이 없으면 짝이 자기 쪽을 스스로 고친다
  var HINT_GAP_MS = 18000;

  /* ───────────────────────── 판 그림 좌표 (SVG viewBox 0 0 560 346) ───────────────────────── */
  var G = {
    slotX: 188,
    pins: { D2: 66, D3: 92, D4: 118, D5: 144, D6: 170, D7: 196, '5V': 256, GND: 284 },
    col: function (i) { return 258 + i * 22; },
    row: { a: 136, b: 154, c: 172, d: 190, e: 208, f: 240, g: 258, h: 276, i: 294, j: 312 },
    loose: { x: 221, y: 334 }
  };
  G.sigHole = { x: G.col(1), y: G.row.d };
  G.r1 = { x: G.col(1), y: G.row.b };
  G.r2 = { x: G.col(5), y: G.row.b };

  /* ───────────────────────── 작은 도구 ───────────────────────── */
  function h(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (p) { node.style.setProperty(p, v[p]); });
      else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(node, arguments[i]);
    return node;
  }
  function add(node, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(node, x); }); return; }
    node.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  function sv(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (attrs[k] == null) return;
      if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]);
    });
    if (parent) parent.appendChild(n);
    return n;
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clock() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function rm() { return !!DL.reducedMotion; }
  function emit(evt, p) { if (typeof DL.emit === 'function') DL.emit(evt, p); }
  function sound(name) {
    var args = Array.prototype.slice.call(arguments, 1);
    try { if (DL.audio && typeof DL.audio[name] === 'function') DL.audio[name].apply(DL.audio, args); } catch (e) { /* 소리는 없어도 된다 */ }
  }
  function fmtV(m) {
    if (!m) return '';
    if (m.v == null) return '—';
    return (m.wave ? '≈' : '') + m.v.toFixed(1) + 'V';
  }
  function resLabel(v) { return v >= 1000 ? (v / 1000) + 'kΩ' : v + 'Ω'; }

  // 받침 있는 말 뒤에 붙는 조사: 은/는, 이/가, 으로/로, 이야/야
  var DIGIT_BATCHIM = [1, 1, 0, 1, 0, 0, 1, 1, 1, 0];   // 영 일 이 삼 사 오 육 칠 팔 구
  var DIGIT_RIEUL = [0, 1, 0, 0, 0, 0, 0, 1, 1, 0];
  var WORD_BATCHIM = { OUTPUT: 1, INPUT: 1, tone: 1, 'tone()': 1, Hz: 1, kΩ: 1, Ω: 1 };
  function tail(word) {
    word = String(word);
    var last = word.charAt(word.length - 1);
    var code = word.charCodeAt(word.length - 1);
    if (code >= 0xAC00 && code <= 0xD7A3) { var b = (code - 0xAC00) % 28; return { has: b !== 0, rieul: b === 8 }; }
    if (/\d/.test(last)) return { has: !!DIGIT_BATCHIM[+last], rieul: !!DIGIT_RIEUL[+last] };
    for (var k in WORD_BATCHIM) if (word.slice(-k.length) === k) return { has: true, rieul: false };
    if (/[LMNR]$/.test(word)) return { has: true, rieul: /[LR]$/.test(word) };
    return { has: false, rieul: false };
  }
  function eun(w) { return w + (tail(w).has ? '은' : '는'); }
  function ga(w) { return w + (tail(w).has ? '이' : '가'); }
  function ro(w) { var t = tail(w); return w + (t.has && !t.rieul ? '으로' : '로'); }
  function iya(w) { return w + (tail(w).has ? '이야' : '야'); }

  /* ───────────────────────── 세션 ───────────────────────── */
  var S = null;

  function later(ms, fn) {
    var sess = S;
    if (!sess) return 0;
    var id = setTimeout(function () {
      sess.timers.delete(id);
      if (S !== sess) return;
      fn();
    }, Math.max(0, ms));
    sess.timers.add(id);
    return id;
  }
  function wait(ms) { return new Promise(function (res) { later(ms, res); }); }

  function open(opts) {
    opts = opts || {};
    if (S) close();
    var F = DL.FAULTS;
    var fault = F && (F[opts.faultId] || (F.get && F.get(opts.faultId)));
    if (!fault) { console.warn('[Repair] 모르는 고장:', opts.faultId); return false; }
    var root = document.getElementById('repair-root');
    if (!root) { console.warn('[Repair] #repair-root 없음'); return false; }

    var role = opts.role === 'circuit' ? 'circuit' : 'code';
    var pIn = opts.partner || { id: 'minseo', name: '민서' };
    var friend = (DL.data && typeof DL.data.friendById === 'function' && pIn.id) ? DL.data.friendById(pIn.id) : null;
    var player = (DL.state && DL.state.player) || {};

    S = {
      fault: fault,
      role: role,
      botRole: role === 'circuit' ? 'code' : 'circuit',
      partner: { id: pIn.id || 'partner', name: pIn.name || '짝', color: pIn.color || (friend && friend.color) || FRIEND_COLORS[pIn.name] || '#F7A8B8' },
      me: { name: player.name || '지안', color: player.color || '#7CC79A' },
      st: fault.fresh(),
      attempts: 0,
      rounds: [],
      ready: { me: false, them: false },
      meter: { holder: 'them', probe: false, last: null, lastBy: null, told: false },
      testing: false, solved: false, closing: false,
      openedAt: clock(),
      lastKid: clock(),
      lastKidKey: null,
      lastStop: null,
      pointArmed: false,
      timers: new Set(),
      offs: [],
      el: {},
      cursorKey: null,
      native: { mood: 'calm', until: 0, target: null },
      bot: {
        chain: Promise.resolve(), busy: 0,
        noticed: {}, hint: {}, lastHintAt: 0, lastSelf: clock(),
        choiceOpen: false, choiceChips: null, offer: null, asked: null, pickN: null, wireBy: null, alignedSeen: null,
        pausedUntil: 0, lastProbe: 0, lastDrift: 0, introDone: false
      }
    };

    // 서버에 붙은 판 (net.js): 판 주인은 서버, 짝은 진짜 친구, 짝 봇은 쉰다 (기획/20 2단계)
    if (opts.net) {
      S.net = opts.net;
      S.st = JSON.parse(JSON.stringify(opts.net.st));
      S.meter.holder = opts.net.meter === 'me' ? 'me' : 'them';
      S.alone = !opts.net.partner;
      S.canSolo = !!(fault.practice || (opts.net.handoff && !opts.net.handoff.live));
    }
    // 커리큘럼 키트 고장(kits.js)은 회로판·블록·짝 봇을 kitboard.js 가 맡는다 (기획/20 1단계)
    S.kb = DL.KitBoard && DL.KitBoard.supports(fault) ? DL.KitBoard : null;
    if (S.kb) S.ctx = kitCtx();

    root.innerHTML = '';
    root.hidden = false;
    build(root);
    renderAll();

    S.offs.push(DL.on ? DL.on('chat:send', onChatSend) : function () {});
    var onKey = function (e) { onKeyDown(e); };
    document.addEventListener('keydown', onKey, true);
    S.offs.push(function () { document.removeEventListener('keydown', onKey, true); });
    var onDoc = function (e) { if (S && S.el.pop && !S.el.pop.contains(e.target) && !e.target.closest('[data-pop-owner]')) closePop(); };
    document.addEventListener('pointerdown', onDoc, true);
    S.offs.push(function () { document.removeEventListener('pointerdown', onDoc, true); });
    if (window.ResizeObserver) {
      var ro2 = new ResizeObserver(function () { relayout(); });
      ro2.observe(S.el.stage);
      S.offs.push(function () { ro2.disconnect(); });
    }
    var tick = setInterval(function () { if (S) botTick(); }, 1000);
    S.offs.push(function () { clearInterval(tick); });
    if (S.net) netWire();

    requestAnimationFrame(function () {
      if (!S) return;
      S.el.panel.classList.add('is-in');
      if (S.net && S.alone) S.el.cursor.classList.remove('is-on'); else cursorHome(true);
    });
    botIntro();
    return true;
  }

  function close() {
    if (!S) return;
    var sess = S;
    var solved = sess.solved;
    var faultId = sess.fault.id;
    sess.timers.forEach(function (id) { clearTimeout(id); });
    sess.timers.clear();
    sess.offs.forEach(function (off) { try { off(); } catch (e) { /* 이미 풀림 */ } });
    var leave = sess.net && !solved ? sess.net.send('session:leave', {}) : null;
    S = null;
    var root = document.getElementById('repair-root');
    if (root) { root.hidden = true; root.innerHTML = ''; }
    emit('repair:closed', { faultId: faultId, solved: solved, online: !!sess.net, leave: leave });
  }

  function isOpen() { return !!S; }

  /* ───────────────────────── 그리기: 뼈대 ───────────────────────── */
  function build(root) {
    var f = S.fault, el = S.el;
    var panel = el.panel = h('section', {
      class: 'rp', 'data-role': S.role, 'data-fault': f.id, 'data-part': f.part, 'data-kit': f.kit || 'arduino',
      role: 'dialog', 'aria-label': '함께 고치기 · ' + f.title,
      style: { '--me': S.me.color, '--mate': S.partner.color, '--light': f.light || '#FFC24B', '--light-deep': f.lightDeep || f.light || '#E39B12' }
    });

    // 위 띠
    var stars = h('span', { class: 'rp-stars', 'aria-label': '난이도 별 ' + f.star + '개' });
    for (var i = 1; i <= 3; i++) stars.appendChild(h('i', { class: i <= f.star ? 'on' : '' , 'aria-hidden': 'true', text: '★' }));
    el.round = h('b', { class: 'rp-round-n', text: '1' });
    el.mateChip = h('span', { class: 'rp-person is-mate' },
      h('i', { class: 'rp-dot', 'aria-hidden': 'true' }),
      h('span', { class: 'rp-person-name', text: S.partner.name }),
      h('span', { class: 'rp-person-role', text: roleName(S.botRole) }),
      h('span', { class: 'rp-typing', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
    var top = h('header', { class: 'rp-top' },
      h('div', { class: 'rp-mach', 'aria-hidden': 'true', html: machineIcon(f.machine) }),
      h('div', { class: 'rp-titles' },
        h('h2', { class: 'rp-title' }, h('span', { text: f.title }), stars),
        h('p', { class: 'rp-cause', text: f.cause })),
      h('div', { class: 'rp-round', 'aria-live': 'polite' }, h('span', { text: '가상 시험' }), el.round, h('span', { text: '회차' })),
      h('div', { class: 'rp-people' },
        h('span', { class: 'rp-person is-me' }, h('i', { class: 'rp-dot', 'aria-hidden': 'true' }),
          h('span', { class: 'rp-person-name', text: '나' }), h('span', { class: 'rp-person-role', text: roleName(S.role) })),
        el.mateChip),
      h('button', { class: 'rp-leave', type: 'button', onclick: function () { close(); } }, '일어나기'));

    // 가운데 판
    var stage = el.stage = h('div', { class: 'rp-stage' });
    el.circuitPane = S.kb ? S.kb.buildCircuit(S.ctx) : buildCircuitPane();
    el.codePane = S.kb ? S.kb.buildCode(S.ctx) : buildCodePane();
    stage.appendChild(el.circuitPane);
    stage.appendChild(el.codePane);
    stage.appendChild(buildTray());
    el.circuitHint = h('p', { class: 'rp-circuit-hint', role: 'status' });
    stage.appendChild(el.circuitHint);
    el.fx = sv('svg', { class: 'rp-fx', 'aria-hidden': 'true' });
    el.lead = sv('path', { class: 'rp-lead', d: '' }, el.fx);
    el.tip = sv('g', { class: 'rp-tip' }, el.fx);
    sv('circle', { r: 5, cx: 0, cy: 0 }, el.tip);
    sv('path', { d: 'M0 0 L9 -15 L14 -12 L5 3 Z' }, el.tip);
    stage.appendChild(el.fx);
    el.dim = h('div', { class: 'rp-dim', 'aria-hidden': 'true' });
    stage.appendChild(el.dim);
    el.bloom = h('div', { class: 'rp-bloom', 'aria-hidden': 'true' });
    stage.appendChild(el.bloom);
    el.native = buildNative();
    stage.appendChild(el.native);
    el.cursor = h('div', { class: 'rp-cursor', 'aria-hidden': 'true' },
      h('span', { class: 'rp-cursor-arrow', html: '<svg viewBox="0 0 20 24" width="20" height="24"><path d="M2 1.5v18.2l4.9-4.6 3.5 7.6 3.3-1.5-3.5-7.4h6.9z"/></svg>' }),
      h('span', { class: 'rp-cursor-name', text: S.partner.name }));
    stage.appendChild(el.cursor);
    el.passbar = h('div', { class: 'rp-passbar', role: 'status' },
      h('b', { text: '가상 시험 통과' }), h('span', { text: '진짜 섬에 적용해요' }));
    stage.appendChild(el.passbar);
    stage.addEventListener('click', onStageClick);
    stage.addEventListener('keydown', onStageKey);
    stage.addEventListener('pointerover', onStageHover);
    stage.addEventListener('pointerout', onStageOut);

    // 아래 띠: 확인 신호 + 준비 + 가상 시험
    var lamps = h('ol', { class: 'rp-lamps' });
    el.lamps = CELLS.map(function (c) {
      var li = h('li', { class: 'rp-lamp', 'data-cell': c },
        h('span', { class: 'rp-lamp-lens', 'aria-hidden': 'true' }, h('i')),
        h('span', { class: 'rp-lamp-name', text: CELL_NAMES[c] }));
      lamps.appendChild(li);
      return li;
    });
    el.signalLabel = h('span', { class: 'rp-signal-state', 'aria-live': 'polite', text: '아직 시험 전이에요' });
    el.readyBtn = h('button', { class: 'rp-ready', type: 'button', 'aria-pressed': 'false', onclick: toggleReady },
      h('i', { class: 'rp-ready-box', 'aria-hidden': 'true' }), h('span', { text: '준비' }));
    el.pready = h('span', { class: 'rp-pready' }, h('i', { class: 'rp-dot', 'aria-hidden': 'true' }), h('span', { class: 'rp-pready-t' }));
    el.testBtn = h('button', { class: 'rp-test', type: 'button', disabled: true, onclick: runTest }, h('span', { text: '가상 시험' }));
    el.goHint = h('p', { class: 'rp-go-hint', 'aria-live': 'polite' });
    el.demoBtn = h('button', { class: 'rp-demo-solve', type: 'button', onclick: demoSolve, text: '시연: 바로 고치기' });
    var bar = h('div', { class: 'rp-bar' },
      h('div', { class: 'rp-signal', role: 'group', 'aria-label': '확인 신호' },
        h('div', { class: 'rp-signal-head' }, h('span', { class: 'rp-signal-title', text: '확인 신호' }), el.signalLabel),
        lamps),
      h('div', { class: 'rp-go' },
        h('div', { class: 'rp-go-row' }, el.readyBtn, el.pready, el.testBtn),
        el.goHint, el.demoBtn));

    // 말하기
    var QUICK = [['here', '여기!'], ['mine', '내가 할게'], ['check', '이거 맞아?'], ['wait', '잠깐'], ['good', '좋아!']];
    el.quick = h('div', { class: 'rp-quick' });
    QUICK.forEach(function (q) {
      el.quick.appendChild(h('button', { class: 'rp-say', type: 'button', 'data-q': q[0], onclick: function () { onQuick(q[0], q[1]); } }, q[1]));
    });
    el.context = h('div', { class: 'rp-context', 'aria-live': 'polite' });
    var talk = h('div', { class: 'rp-talk' },
      h('span', { class: 'rp-talk-title', text: '말하기' }),
      el.quick, el.context,
      h('span', { class: 'rp-talk-note', text: '왼쪽 채팅에 나와요' }));

    // 시험 기록
    el.log = h('ol', { class: 'rp-log-list' });
    var log = h('div', { class: 'rp-log' }, h('span', { class: 'rp-log-title', text: '시험 기록' }), el.log);

    panel.appendChild(top);
    panel.appendChild(stage);
    panel.appendChild(bar);
    panel.appendChild(talk);
    panel.appendChild(log);
    root.appendChild(panel);
    if (S.kb) S.kb.decorate(S.ctx);
  }

  function lockBadge(owner) {
    var mine = owner === S.role;
    return h('div', { class: 'rp-pane-tag' + (mine ? ' is-mine' : ' is-theirs') },
      mine
        ? [h('i', { class: 'rp-dot is-me', 'aria-hidden': 'true' }), h('span', { text: '내 담당' })]
        : [h('span', { class: 'rp-lock', 'aria-hidden': 'true', html: '<svg viewBox="0 0 12 14" width="11" height="13"><rect x="1" y="6" width="10" height="7.5" rx="1.6"/><path d="M3.3 6V4.2a2.7 2.7 0 0 1 5.4 0V6" fill="none" stroke-width="1.6"/></svg>' }),
           h('span', { text: S.partner.name + ' 담당' }), h('small', { text: '누르면 가리켜요' })]);
  }

  /* ───────────────────────── 회로판 ───────────────────────── */
  function buildCircuitPane() {
    var f = S.fault, el = S.el;
    var pane = h('section', { class: 'rp-pane rp-circuit' + (S.role === 'circuit' ? ' is-mine' : ' is-theirs'), 'data-owner': 'circuit', 'aria-label': '회로판 · ' + (S.role === 'circuit' ? '내 담당' : S.partner.name + ' 담당') });
    pane.appendChild(lockBadge('circuit'));
    var svg = el.svg = sv('svg', { class: 'rp-svg', viewBox: '0 0 560 346', role: 'img', 'aria-label': '도로 보드와 브레드보드 회로' });
    var defs = sv('defs', null, svg);
    defs.innerHTML =
      '<linearGradient id="rpPcb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4277E0"/><stop offset="1" stop-color="#2D5BC2"/></linearGradient>' +
      '<filter id="rpShadow" x="-10%" y="-10%" width="130%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="3.2" flood-color="#1C2440" flood-opacity=".22"/></filter>' +
      '<filter id="rpSoft" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.4" flood-color="#1C2440" flood-opacity=".28"/></filter>' +
      '<filter id="rpGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<radialGradient id="rpHalo"><stop offset="0" style="stop-color:var(--light);stop-opacity:.95"/><stop offset=".35" style="stop-color:var(--light);stop-opacity:.42"/><stop offset="1" style="stop-color:var(--light);stop-opacity:0"/></radialGradient>' +
      '<linearGradient id="rpLens" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>' +
      '<linearGradient id="rpBuzz" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3A3F4D"/><stop offset=".45" stop-color="#22262F"/><stop offset="1" stop-color="#15181F"/></linearGradient>';

    drawBoard(svg);
    drawBreadboard(svg);

    // 부품 층 (선 → 저항 → 부품 순서로 겹친다)
    el.gWires = sv('g', { class: 'rp-wires' }, svg);
    el.halo = sv('circle', { class: 'rp-halo', cx: f.part === 'led' ? 379 : 390, cy: f.part === 'led' ? 74 : 80, r: 74, fill: 'url(#rpHalo)' }, svg);
    drawResistor(svg);
    if (f.part === 'led') drawLed(svg); else drawBuzzer(svg);
    drawWires();

    // 측정 지점 (측정기를 들었을 때만 보인다)
    var probes = sv('g', { class: 'rp-probes' }, svg);
    var p2x = f.part === 'led' ? G.col(6) : G.col(7);
    [['leg:r1', G.r1.x + 10, G.r1.y], ['leg:r2', G.r2.x - 10, G.r2.y], ['leg:p1', G.col(5), 124], ['leg:p2', p2x, 124]].forEach(function (p) {
      var g = sv('g', { class: 'rp-probe', 'data-probe': p[0], 'data-k': p[0], tabindex: '-1', role: 'button', 'aria-label': f.measure(S.st, p[0]).label + ' 재기' }, probes);
      sv('circle', { cx: p[1], cy: p[2], r: 9, class: 'rp-probe-hit' }, g);
      sv('circle', { cx: p[1], cy: p[2], r: 4.5, class: 'rp-probe-dot' }, g);
    });

    var wrap = h('div', { class: 'rp-svgwrap' }, svg);
    pane.appendChild(wrap);
    return pane;
  }

  function drawBoard(svg) {
    var g = sv('g', { class: 'rp-board' }, svg);
    // USB · 전원 잭 (보드 밖으로 살짝 나온다)
    sv('rect', { x: 26, y: 20, width: 46, height: 30, rx: 3, fill: '#C9D0DA', stroke: '#98A2B2', 'stroke-width': 1 }, g);
    sv('rect', { x: 33, y: 26, width: 32, height: 12, rx: 2, fill: '#8C96A7' }, g);
    sv('rect', { x: 106, y: 22, width: 40, height: 30, rx: 4, fill: '#1E2230' }, g);
    sv('circle', { cx: 126, cy: 37, r: 7, fill: '#0E1018' }, g);
    // 기판
    sv('rect', { x: 14, y: 34, width: 192, height: 296, rx: 14, fill: 'url(#rpPcb)', filter: 'url(#rpShadow)' }, g);
    sv('rect', { x: 20, y: 40, width: 180, height: 284, rx: 10, fill: 'none', stroke: 'rgba(255,255,255,.22)', 'stroke-width': 1 }, g);
    // 배선 무늬
    var tr = sv('g', { fill: 'none', stroke: '#7FA6F2', 'stroke-opacity': '.38', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    [[96, 186, 66], [96, 200, 92], [96, 214, 118], [96, 228, 144], [96, 242, 170], [96, 256, 196]].forEach(function (t, i) {
      sv('path', { d: 'M' + t[0] + ' ' + t[1] + ' H' + (120 + i * 6) + ' L' + (150) + ' ' + t[2] + ' H176' }, tr);
    });
    sv('path', { d: 'M64 300 V312 H150 L164 284 H176' }, tr);
    sv('path', { d: 'M48 300 V318 H156 L170 256 H176' }, tr);
    // 칩 (세로 DIP)
    sv('rect', { x: 58, y: 176, width: 38, height: 118, rx: 3, fill: '#1D2230' }, g);
    sv('circle', { cx: 77, cy: 184, r: 3, fill: '#2C3344' }, g);
    for (var i = 0; i < 9; i++) {
      sv('rect', { x: 52, y: 182 + i * 12.4, width: 6, height: 4, fill: '#C3CAD6' }, g);
      sv('rect', { x: 96, y: 182 + i * 12.4, width: 6, height: 4, fill: '#C3CAD6' }, g);
    }
    // 수정 진동자 · 리셋 버튼 · ON 불
    sv('rect', { x: 112, y: 214, width: 22, height: 10, rx: 5, fill: '#D3D9E3', stroke: '#9BA5B5' }, g);
    sv('rect', { x: 118, y: 66, width: 18, height: 18, rx: 2, fill: '#E7EBF2' }, g);
    sv('circle', { cx: 127, cy: 75, r: 5, fill: '#C7413A' }, g);
    sv('rect', { x: 120, y: 296, width: 9, height: 5, rx: 1, fill: '#7CE38E' }, g);
    sv('text', { x: 132, y: 301, class: 'rp-silk-s', text: 'ON' }, g);
    // 나사 구멍
    [[30, 316], [30, 120], [154, 316]].forEach(function (p) {
      sv('circle', { cx: p[0], cy: p[1], r: 6, fill: '#E3E9F1', stroke: '#C8D0DC', 'stroke-width': 2 }, g);
    });
    // 이름
    sv('text', { x: 36, y: 96, class: 'rp-silk-logo', text: 'DORO' }, g);
    sv('text', { x: 37, y: 113, class: 'rp-silk-s', text: '도로 보드' }, g);
    // 핀 헤더
    sv('rect', { x: 176, y: 52, width: 24, height: 158, rx: 3, fill: '#191D27' }, g);
    sv('rect', { x: 176, y: 242, width: 24, height: 56, rx: 3, fill: '#191D27' }, g);
    sv('text', { x: 188, y: 47, class: 'rp-silk-s', 'text-anchor': 'middle', text: '디지털' }, g);
    sv('text', { x: 188, y: 237, class: 'rp-silk-s', 'text-anchor': 'middle', text: '전원' }, g);
    var pinsG = S.el.pinsG = sv('g', { class: 'rp-pins' }, g);
    Object.keys(G.pins).forEach(function (name) {
      var y = G.pins[name];
      var pg = sv('g', { class: 'rp-pin', 'data-k': 'pin:' + name, 'data-probe': 'pin:' + name, tabindex: '0', role: 'button', 'aria-label': name + ' 핀' }, pinsG);
      sv('rect', { x: 128, y: y - 12, width: 76, height: 24, rx: 6, class: 'rp-pin-hit' }, pg);
      sv('rect', { x: G.slotX - 5, y: y - 5, width: 10, height: 10, rx: 1.5, class: 'rp-pin-slot' }, pg);
      sv('text', { x: 168, y: y + 4, 'text-anchor': 'end', class: 'rp-pin-label', text: name }, pg);
      sv('circle', { cx: G.slotX, cy: y, r: 1, class: 'rp-anchor', 'data-a': 'pin:' + name }, pg);
    });
  }

  function drawBreadboard(svg) {
    var g = sv('g', { class: 'rp-bb' }, svg);
    sv('rect', { x: 238, y: 112, width: 304, height: 222, rx: 9, fill: '#FBFCFE', stroke: '#D5DCE7', 'stroke-width': 1, filter: 'url(#rpShadow)' }, g);
    sv('rect', { x: 240, y: 218, width: 300, height: 12, fill: '#EDF1F7' }, g);
    var holes = sv('g', { fill: '#C4CCD9' }, g);
    var rows = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
    for (var c = 0; c < 13; c++) {
      rows.forEach(function (r) {
        sv('rect', { x: G.col(c) - 2.6, y: G.row[r] - 2.6, width: 5.2, height: 5.2, rx: 1 }, holes);
      });
    }
    // 줄 글자 (아주 작게)
    ['a', 'e', 'f', 'j'].forEach(function (r) {
      sv('text', { x: 246, y: G.row[r] + 3, class: 'rp-bb-label', text: r }, g);
    });
    [1, 5, 10].forEach(function (c) {
      sv('text', { x: G.col(c - 1), y: 125, 'text-anchor': 'middle', class: 'rp-bb-label', text: String(c) }, g);
    });
  }

  function drawResistor(svg) {
    var g = S.el.res = sv('g', { class: 'rp-res', 'data-k': 'res', tabindex: '0', role: 'button', 'aria-label': '저항' }, svg);
    var y = G.r1.y;
    sv('path', { d: 'M' + G.r1.x + ' ' + y + ' H' + G.r2.x, stroke: '#A8B0BD', 'stroke-width': 2.4, 'stroke-linecap': 'round', fill: 'none' }, g);
    sv('rect', { x: G.r1.x - 2, y: y - 2, width: 4, height: 4, fill: '#7F8898' }, g);
    sv('rect', { x: G.r2.x - 2, y: y - 2, width: 4, height: 4, fill: '#7F8898' }, g);
    var body = sv('g', { filter: 'url(#rpSoft)' }, g);
    sv('rect', { x: 300, y: y - 7, width: 48, height: 14, rx: 7, fill: '#E9D4A4' }, body);
    sv('ellipse', { cx: 304, cy: y, rx: 6.5, ry: 8.5, fill: '#E9D4A4' }, body);
    sv('ellipse', { cx: 344, cy: y, rx: 6.5, ry: 8.5, fill: '#E9D4A4' }, body);
    S.el.bands = [310, 317, 324].map(function (x) { return sv('rect', { x: x, y: y - 7.4, width: 4, height: 14.8, rx: .6 }, g); });
    sv('rect', { x: 336, y: y - 8, width: 4, height: 16, rx: .6, fill: '#C9A33A' }, g);
    sv('rect', { x: 300, y: y - 5, width: 48, height: 3, rx: 1.5, fill: '#fff', opacity: .35 }, g);
    S.el.resText = sv('text', { x: 324, y: y + 22, 'text-anchor': 'middle', class: 'rp-tag-text' }, g);
    sv('rect', { x: 294, y: y - 13, width: 60, height: 40, class: 'rp-hit' }, g);
    sv('circle', { cx: 324, cy: y, r: 1, class: 'rp-anchor', 'data-a': 'res' }, g);
  }

  function drawLed(svg) {
    var cx = 379;
    var g = S.el.part = sv('g', { class: 'rp-part rp-led', 'data-k': 'part', tabindex: '0', role: 'button', 'aria-label': 'LED' }, svg);
    var inner = S.el.partInner = sv('g', { class: 'rp-flip' }, g);
    // 다리: 긴 다리(+)는 꺾여 있고, 짧은 다리(−)는 곧다. 납작한 테두리 쪽이 −
    sv('path', { d: 'M373 103 V113 L366.5 120 L368 136', class: 'rp-leg' }, inner);
    sv('path', { d: 'M385 103 L390 114 V136', class: 'rp-leg' }, inner);
    sv('text', { x: 353, y: 119, class: 'rp-polar', text: '+' }, inner);
    // 몸통 (지름 28 — 판에서 가장 눈에 띄는 부품)
    S.el.lens = sv('path', { d: 'M365 98 V67 A14 14 0 0 1 393 67 V98 Z', class: 'rp-led-lens' }, inner);
    sv('path', { d: 'M365 98 V67 A14 14 0 0 1 393 67 V98 Z', fill: 'url(#rpLens)' }, inner);
    sv('path', { d: 'M372 98 V86 H375 V98 Z', class: 'rp-led-post' }, inner);
    sv('path', { d: 'M382 98 V81 H390 L388 88 V98 Z', class: 'rp-led-post' }, inner);
    sv('path', { d: 'M362 96 H396 V103 H362 Q360 99.5 362 96 Z', class: 'rp-led-rim' }, inner);
    sv('ellipse', { cx: 371, cy: 70, rx: 3, ry: 7.5, fill: '#fff', opacity: .72 }, inner);
    S.el.core = sv('circle', { cx: cx, cy: 74, r: 9, class: 'rp-led-core' }, inner);
    sv('rect', { x: 350, y: 46, width: 56, height: 94, class: 'rp-hit' }, g);
    sv('circle', { cx: cx, cy: 76, r: 1, class: 'rp-anchor', 'data-a': 'part' }, g);
  }

  function drawBuzzer(svg) {
    var g = S.el.part = sv('g', { class: 'rp-part rp-buzzer', 'data-k': 'part', tabindex: '0', role: 'button', 'aria-label': '부저' }, svg);
    var inner = S.el.partInner = sv('g', { class: 'rp-flip' }, g);
    sv('path', { d: 'M378 100 V112 L368 120 V136', class: 'rp-leg' }, inner);
    sv('path', { d: 'M402 100 L412 114 V136', class: 'rp-leg' }, inner);
    sv('rect', { x: 366, y: 68, width: 48, height: 33, rx: 4, fill: 'url(#rpBuzz)' }, inner);
    sv('ellipse', { cx: 390, cy: 68, rx: 24, ry: 7, fill: '#3B4150' }, inner);
    sv('ellipse', { cx: 390, cy: 68, rx: 4, ry: 1.6, fill: '#0C0E13' }, inner);
    sv('text', { x: 371, y: 92, class: 'rp-polar rp-polar-buzz', text: '+' }, inner);
    sv('path', { d: 'M368 101 H412', stroke: '#0E1015', 'stroke-width': 1.4 }, inner);
    S.el.waves = sv('g', { class: 'rp-waves', fill: 'none' }, g);
    [0, 1, 2].forEach(function (i) {
      sv('path', { d: 'M' + (420 + i * 9) + ' ' + (58 - i * 6) + ' q' + (8 + i * 3) + ' ' + (16 + i * 6) + ' 0 ' + (34 + i * 12), style: '--i:' + i }, S.el.waves);
    });
    sv('rect', { x: 358, y: 54, width: 64, height: 86, class: 'rp-hit' }, g);
    sv('circle', { cx: 390, cy: 84, r: 1, class: 'rp-anchor', 'data-a': 'part' }, g);
  }

  function wirePath(x1, y1, x2, y2, kind) {
    if (kind === 'sig') return 'M' + x1 + ' ' + y1 + ' C' + (x1 + 52) + ' ' + y1 + ' ' + (x2 - 46) + ' ' + y2 + ' ' + x2 + ' ' + y2;
    return 'M' + x1 + ' ' + y1 + ' C' + (x1 + 70) + ' ' + (y1 + 22) + ' ' + (x2 + 12) + ' ' + (y2 + 76) + ' ' + x2 + ' ' + y2;
  }

  function drawWires() {
    var g = S.el.gWires;
    g.innerHTML = '';
    var mk = function (k, color, dark, label) {
      var w = sv('g', { class: 'rp-wire', 'data-k': k, 'data-probe': k, tabindex: '0', role: 'button', 'aria-label': label }, g);
      var o = {
        g: w,
        shade: sv('path', { class: 'rp-wire-shade' }, w),
        body: sv('path', { class: 'rp-wire-body', stroke: color }, w),
        shine: sv('path', { class: 'rp-wire-shine' }, w),
        hit: sv('path', { class: 'rp-wire-hit' }, w),
        headA: sv('rect', { width: 12, height: 8, rx: 2, fill: dark }, w),
        headB: sv('rect', { width: 9, height: 9, rx: 2, fill: dark }, w),
        pinB: sv('rect', { width: 2, height: 6, fill: '#C9CFD8' }, w),
        anchor: sv('circle', { r: 1, class: 'rp-anchor', 'data-a': k }, w)
      };
      return o;
    };
    S.el.wSig = mk('wire-sig', '#F4893B', '#B9581D', '주황 신호선');
    S.el.wGnd = mk('wire-gnd', '#30364A', '#151821', '검정 선');
    S.el.wSig.at = boardEnd('sig');
    S.el.wGnd.at = boardEnd('gnd');
    placeWire(S.el.wSig, 'sig', S.el.wSig.at);
    placeWire(S.el.wGnd, 'gnd', S.el.wGnd.at);
  }

  function boardEnd(kind) {
    if (kind === 'sig') return { x: G.slotX, y: G.pins[S.st.wirePin] || G.pins.D2 };
    return S.st.gndWire === 'GND' ? { x: G.slotX, y: G.pins.GND } : { x: G.loose.x, y: G.loose.y };
  }
  function gndHole() { return { x: S.fault.part === 'led' ? G.col(6) : G.col(7), y: G.row.d }; }

  function placeWire(w, kind, a) {
    var b = kind === 'sig' ? G.sigHole : gndHole();
    var d = wirePath(a.x, a.y, b.x, b.y, kind);
    w.shade.setAttribute('d', d);
    w.body.setAttribute('d', d);
    w.shine.setAttribute('d', d);
    w.hit.setAttribute('d', d);
    var plugged = !(kind === 'gnd' && S.st.gndWire !== 'GND' && !w.moving);
    w.headA.setAttribute('x', a.x + (plugged ? 3 : -6));
    w.headA.setAttribute('y', a.y - 4);
    w.headA.setAttribute('transform', plugged ? '' : 'rotate(-28 ' + a.x + ' ' + a.y + ')');
    w.pinB.setAttribute('x', a.x - (plugged ? 3 : 9));
    w.pinB.setAttribute('y', a.y - 3);
    w.pinB.setAttribute('transform', plugged ? 'rotate(90 ' + (a.x - 2) + ' ' + a.y + ')' : 'rotate(62 ' + a.x + ' ' + a.y + ')');
    w.headB.setAttribute('x', b.x - 4.5);
    w.headB.setAttribute('y', b.y - 4.5);
    w.anchor.setAttribute('cx', kind === 'gnd' && !plugged ? a.x : (a.x + b.x) / 2 + (kind === 'sig' ? 0 : 30));
    w.anchor.setAttribute('cy', kind === 'gnd' && !plugged ? a.y : (a.y + b.y) / 2 + (kind === 'sig' ? 0 : 34));
    w.g.classList.toggle('is-loose', !plugged);
  }

  // 선 끝이 핀 사이를 옮겨 가는 움직임
  function moveWire(kind, to) {
    var w = kind === 'sig' ? S.el.wSig : S.el.wGnd;
    var from = w.at || to;
    w.at = to;
    if (rm()) { placeWire(w, kind, to); return; }
    var t0 = clock(), dur = 420, sess = S;
    w.moving = true;
    (function step() {
      if (S !== sess) return;
      var t = Math.min(1, (clock() - t0) / dur);
      var e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      var lift = Math.sin(t * Math.PI) * 18;
      placeWire(w, kind, { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e - lift });
      if (t < 1) requestAnimationFrame(step); else { w.moving = false; placeWire(w, kind, to); }
    })();
  }

  /* 측정기 받침 */
  function buildTray() {
    var el = S.el;
    el.meterSvg = h('div', { class: 'rp-meter', 'data-k': 'meter', html:
      '<svg viewBox="0 0 132 58" width="132" height="58" aria-hidden="true">' +
      '<rect x="1" y="1" width="130" height="56" rx="11" fill="#2A3150"/>' +
      '<rect x="4" y="4" width="124" height="50" rx="9" fill="none" stroke="rgba(255,255,255,.08)"/>' +
      '<rect x="9" y="9" width="78" height="40" rx="5" fill="#C9D6B6"/>' +
      '<rect x="9" y="9" width="78" height="10" rx="4" fill="#fff" opacity=".18"/>' +
      '<text class="rp-lcd" x="83" y="37" text-anchor="end">-.-</text>' +
      '<text class="rp-lcd-u" x="14" y="44">DC V</text>' +
      '<circle cx="106" cy="31" r="11" fill="#1B2036" stroke="#4A5372" stroke-width="1.5"/>' +
      '<path d="M106 31 L106 22" stroke="#F2C230" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="123" cy="10" r="3.6" fill="#D8423A" data-a="jack"/><circle cx="123" cy="49" r="3.6" fill="#0E1018"/>' +
      '</svg>' });
    el.lcd = $('.rp-lcd', el.meterSvg);
    el.lcdUnit = $('.rp-lcd-u', el.meterSvg);
    el.meterWho = h('b', { class: 'rp-meter-who' });
    el.meterRead = h('span', { class: 'rp-meter-read' });
    el.meterBtns = h('div', { class: 'rp-meter-btns' });
    return h('div', { class: 'rp-tray' }, el.meterSvg, h('div', { class: 'rp-meter-info' }, el.meterWho, el.meterRead), el.meterBtns);
  }

  /* ───────────────────────── 코드 ───────────────────────── */
  function buildCodePane() {
    var f = S.fault;
    var pane = h('section', { class: 'rp-pane rp-code' + (S.role === 'code' ? ' is-mine' : ' is-theirs'), 'data-owner': 'code', 'aria-label': '코드 · ' + (S.role === 'code' ? '내 담당' : S.partner.name + ' 담당') });
    pane.appendChild(lockBadge('code'));
    S.el.lines = h('ol', { class: 'rp-lines' });
    var card = h('div', { class: 'rp-codecard' },
      h('div', { class: 'rp-tabbar' },
        h('span', { class: 'rp-file', text: f.file }),
        h('span', { class: 'rp-upload', text: '도로 보드에 올라가요' })),
      S.el.lines);
    pane.appendChild(card);
    if (f.score) pane.appendChild(buildScore(f.score));
    return pane;
  }

  function buildScore(score) {
    return h('div', { class: 'rp-score', 'data-k': 'score', tabindex: '-1', html:
      '<svg viewBox="0 0 92 46" width="92" height="46" aria-hidden="true">' +
      [8, 15, 22, 29, 36].map(function (y) { return '<line x1="4" x2="88" y1="' + y + '" y2="' + y + '"/>'; }).join('') +
      '<line x1="44" x2="64" y1="43" y2="43" class="rp-ledger"/>' +
      '<ellipse cx="54" cy="43" rx="5.6" ry="4.2" transform="rotate(-20 54 43)" class="rp-note"/>' +
      '<line x1="59.2" x2="59.2" y1="42" y2="18" class="rp-stem"/>' +
      '</svg>' +
      '<div class="rp-score-t"><small>악보 첫 음</small><b>' + score.note + ' (' + score.hz + 'Hz)</b></div>' });
  }

  function chip(key, text) {
    var f = S.fault;
    if (!f.options[key]) return h('span', { class: key === 'mode' || key === 'level' ? 'c-const' : 'c-num', text: text });
    return h('button', { class: 'rp-chip', type: 'button', 'data-k': 'chip:' + key, 'data-key': key, 'data-pop-owner': '1',
      'aria-haspopup': 'listbox', 'aria-label': chipLabel(key) + ' ' + text, tabindex: S.role === 'code' ? '0' : '-1' }, h('span', { class: 'rp-chip-v', text: text }));
  }
  function chipLabel(key) {
    return { modePin: 'pinMode 핀 번호', mode: 'pinMode 방향', writePin: '핀 번호', level: '켜기 끄기', cmd: '명령', freq: '주파수' }[key] || key;
  }

  function renderCode() {
    if (S.kb) { S.kb.renderCode(S.ctx); return; }
    var s = S.st, f = S.fault;
    var ol = S.el.lines;
    var flash = S.el.lines.dataset.flash || '';
    ol.innerHTML = '';
    var L = function () { var li = h('li'); for (var i = 0; i < arguments.length; i++) add(li, arguments[i]); ol.appendChild(li); return li; };
    var fn = function (t) { return h('span', { class: 'c-fn', text: t }); };
    var kw = function (t) { return h('span', { class: 'c-kw', text: t }); };
    L(h('span', { class: 'c-cm', text: '// ' + f.comment }));
    L(kw('void'), ' ', fn('setup'), '() {');
    L('  ', fn('pinMode'), '(', chip('modePin', s.modePin), ', ', chip('mode', s.mode), ');');
    L('}');
    L('');
    L(kw('void'), ' ', fn('loop'), '() {');
    var cmdNode = f.options.cmd ? chip('cmd', s.cmd) : fn(s.cmd);
    if (s.cmd === 'tone') L('  ', cmdNode, '(', chip('writePin', s.writePin), ', ', chip('freq', s.freq), ');');
    else L('  ', cmdNode, '(', chip('writePin', s.writePin), ', ', chip('level', s.level), ');');
    L('}');
    if (flash) {
      var c = $('[data-key="' + flash.split('|')[0] + '"]', ol);
      if (c) { c.classList.add('is-changed'); if (flash.split('|')[1] === 'them') c.classList.add('by-mate'); }
    }
  }

  /* ───────────────────────── 네이티 ───────────────────────── */
  function buildNative() {
    return h('div', { class: 'rp-native is-calm', 'aria-hidden': 'true', html:
      '<svg viewBox="0 0 56 68" width="56" height="68">' +
      '<defs><linearGradient id="rpNat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--nat)"/><stop offset=".82" style="stop-color:#2AA7A0"/></linearGradient></defs>' +
      '<ellipse class="rp-nat-glow" cx="28" cy="40" rx="24" ry="26"/>' +
      '<g class="rp-nat-body">' +
      '<path class="rp-nat-flame" d="M28 4c4 9 15 16 15 33 0 13-7 24-15 24S13 50 13 37c0-9 4-14 8-19 1 5 3 7 5 8-1-9 1-15 2-22z"/>' +
      '<path class="rp-nat-core" d="M28 26c3 5 8 9 8 17 0 7-4 12-8 12s-8-5-8-12c0-5 3-8 5-11 .6 3 1.6 4 3 5-.4-4 0-7 0-11z"/>' +
      '<g class="rp-nat-eyes"><ellipse cx="23.5" cy="43" rx="2.1" ry="2.9"/><ellipse cx="32.5" cy="43" rx="2.1" ry="2.9"/></g>' +
      '</g></svg>' });
  }

  // 감정으로만: calm 하늘(평온) · curious 초록(호기심) · tense 노랑(긴장) · harmony 흰색(조화)
  function nativeMood(mood, target, ms) {
    if (!S) return;
    var n = S.native;
    n.mood = mood; n.target = target || null; n.until = ms ? clock() + ms : 0;
    var el = S.el.native;
    el.className = 'rp-native is-' + mood;
    var body = $('.rp-nat-body', el), eyes = $('.rp-nat-eyes', el);
    var lean = 0, gx = 0, gy = 0;
    if (target) {
      var c = centerOf(target), me = elCenter(el);
      if (c && me) {
        var dx = c.x - me.x, dy = c.y - me.y;
        var len = Math.max(1, Math.hypot(dx, dy));
        lean = Math.max(-24, Math.min(24, dx / len * 26));
        gx = dx / len * 2.6; gy = dy / len * 2;
      }
    }
    body.style.transform = 'rotate(' + lean.toFixed(1) + 'deg)';
    eyes.style.transform = 'translate(' + gx.toFixed(1) + 'px,' + gy.toFixed(1) + 'px)';
    if (ms) later(ms + 30, function () { if (S.native.until && clock() >= S.native.until && !S.solved) nativeMood('calm'); });
  }

  /* ───────────────────────── 전부 다시 그리기 ───────────────────────── */
  function renderAll() {
    renderCircuit();
    renderCode();
    renderMeter();
    renderReady();
    renderRound();
    renderLog();
    renderContext();
    resetLamps();
  }

  function renderCircuit() {
    if (S.kb) { S.kb.renderCircuit(S.ctx); return; }
    var s = S.st, f = S.fault, el = S.el;
    var bands = (DL.FAULTS.RES_BANDS || {})[s.resistor] || ['#D8423A', '#D8423A', '#7A4A2A'];
    el.bands.forEach(function (b, i) { b.setAttribute('fill', bands[i]); });
    el.resText.textContent = resLabel(s.resistor);
    el.res.setAttribute('aria-label', '저항 ' + resLabel(s.resistor));
    el.part.classList.toggle('is-flipped', !!s.partFlip);
    el.part.setAttribute('aria-label', (f.part === 'led' ? 'LED' : '부저') + (s.partFlip ? ' · 긴 다리가 오른쪽' : ' · 긴 다리가 왼쪽') + (S.role === 'circuit' ? ' · 눌러서 뒤집기' : ''));
    $$('.rp-pin', el.svg).forEach(function (p) {
      var k = p.getAttribute('data-k').slice(4);
      p.classList.toggle('is-sig', k === s.wirePin);
      p.classList.toggle('is-gnd', k === 'GND' && s.gndWire === 'GND');
    });
    var sigTo = boardEnd('sig');
    if (el.wSig.at && (el.wSig.at.x !== sigTo.x || el.wSig.at.y !== sigTo.y)) moveWire('sig', sigTo);
    var gTo = boardEnd('gnd');
    if (el.wGnd.at && (el.wGnd.at.x !== gTo.x || el.wGnd.at.y !== gTo.y)) moveWire('gnd', gTo);
    else placeWire(el.wGnd, 'gnd', el.wGnd.at);
  }

  function renderMeter() {
    var m = S.meter, el = S.el;
    var mine = m.holder === 'me';
    el.meterSvg.classList.toggle('is-mine', mine);
    el.meterSvg.classList.toggle('is-probing', mine && m.probe);
    el.circuitPane.classList.toggle('is-probing', mine && m.probe);
    el.panel.classList.toggle('is-probing', mine && m.probe);
    var kitRead = !!(m.last && m.last.lcd != null);   // 키트 측정: 빛 값 · cm · 감지 같은 단위를 그대로
    el.lcd.textContent = m.last ? (kitRead ? m.last.lcd : (m.last.v == null ? '- - -' : (m.last.wave ? '~' : '') + m.last.v.toFixed(1))) : '-.-';
    if (el.lcdUnit) el.lcdUnit.textContent = kitRead ? (m.last.unit || '') : 'DC V';
    el.meterWho.textContent = mine ? (m.probe ? '내가 재는 중' : '내가 들고 있어요') : ga(S.partner.name) + ' 들고 있어요';
    el.meterSvg.classList.toggle('is-stale', !!m.stale);
    el.meterRead.textContent = m.last
      ? (m.stale ? '아까 ' : '') + (m.lastBy === 'me' ? '' : S.partner.name + ' · ') + m.last.label + ' ' + (kitRead ? m.last.text : (m.last.v == null ? '어디에도 안 이어짐' : fmtV(m.last) + (m.last.wave ? ' 떨림' : '')))
      : (mine ? '핀이나 부품 다리에 대 보세요' : '측정기는 하나예요');
    el.meterBtns.innerHTML = '';
    if (mine) {
      el.meterBtns.appendChild(h('button', { class: 'rp-btn-s' + (m.probe ? ' is-on' : ''), type: 'button', 'aria-pressed': m.probe ? 'true' : 'false',
        onclick: function () { S.meter.probe = !S.meter.probe; disarmPoint(); if (!S.meter.probe) hideLead(); renderMeter(); kidActive(); } }, m.probe ? '내려놓기' : '대 보기'));
      el.meterBtns.appendChild(h('button', { class: 'rp-btn-s', type: 'button', onclick: giveMeter }, '측정기 넘기기'));
    } else {
      el.meterBtns.appendChild(h('button', { class: 'rp-btn-s', type: 'button', onclick: askMeter, disabled: S.meter.asked ? true : null }, S.meter.asked ? '부탁했어요' : '달라고 하기'));
    }
  }

  function renderReady() {
    var r = S.ready, el = S.el;
    el.readyBtn.setAttribute('aria-pressed', r.me ? 'true' : 'false');
    el.readyBtn.classList.toggle('is-on', r.me);
    el.pready.classList.toggle('is-on', r.them);
    $('.rp-pready-t', el.pready).textContent = S.partner.name + (r.them ? ' 준비됐어요' : ' 아직');
    var them = r.them || (S.net && S.alone && S.canSolo);
    var can = r.me && them && !S.testing && !S.solved;
    el.testBtn.disabled = !can;
    el.testBtn.classList.toggle('is-armed', can);
    el.readyBtn.disabled = S.testing || S.solved;
    el.demoBtn.hidden = !!S.net || S.testing || S.solved;
    var hint;
    if (S.solved) hint = '';
    else if (S.testing) hint = '확인 신호를 보내는 중이에요';
    else if (can) hint = '둘 다 준비했어요. 가상 시험을 눌러요';
    else if (r.them && !r.me) hint = ga(S.partner.name) + ' 준비했어요. 나도 준비를 눌러요';
    else if (r.me && !r.them) hint = ga(S.partner.name) + ' 준비하기를 기다려요';
    else if (S.net && S.alone && !S.canSolo) hint = '빈자리에 친구가 오면 같이 시험해요 · 내 쪽만 고쳐 두고 일어나도 이어서 고쳐요';
    else if (S.readyReset) hint = '판이 바뀌어서 준비가 풀렸어요';
    else hint = '둘 다 준비해야 가상 시험을 돌릴 수 있어요';
    el.goHint.textContent = hint;
  }

  function renderRound() {
    S.el.round.textContent = String(S.solved ? S.attempts : S.attempts + 1);
  }

  function renderLog() {
    var el = S.el;
    el.log.innerHTML = '';
    if (!S.rounds.length) {
      el.log.appendChild(h('li', { class: 'is-empty', text: '아직 시험 기록이 없어요. 틀려도 깎이는 건 없어요 — 멈춘 칸이 다음 할 일을 알려 줘요.' }));
      return;
    }
    S.rounds.slice().reverse().forEach(function (r) {
      el.log.appendChild(h('li', { class: r.pass ? 'is-pass' : 'is-stop' }, h('i', { 'aria-hidden': 'true' }), h('span', { text: r.text })));
    });
  }

  function resetLamps() {
    S.el.lamps.forEach(function (l) { l.className = 'rp-lamp'; });
    S.el.signalLabel.textContent = S.attempts ? '판이 바뀌었어요. 다시 시험해 볼 수 있어요' : '아직 시험 전이에요';
  }

  /* ───────────────────────── 말하기 칩 (상황 문장) ───────────────────────── */
  function renderContext() {
    if (!S) return;
    var box = S.el.context;
    box.innerHTML = '';
    contextChips().slice(0, 3).forEach(function (c) {
      box.appendChild(h('button', { class: 'rp-say is-context', type: 'button', onclick: function () { sayMine(c.text, 'quick'); botHear(c.intent, c); renderContext(); } }, c.text));
    });
  }

  function contextChips() {
    if (S.kb) return S.kb.contextChips(S.ctx);
    var s = S.st, f = S.fault, out = [];
    if (S.solved || S.testing) return out;
    var issues = f.issues(s);
    var has = function (id) { return issues.some(function (i) { return i.id === id; }); };
    var B = S.bot;
    // 답이 둘일 때: 몇 번으로 맞출지 고르기 (짝이 물어본 뒤)
    if (B.choiceOpen && (has('pins-differ') || has('wire-pin'))) out = out.concat(B.choiceChips || []);
    // 짝이 "내가 할까?" 하고 물었을 때
    if (B.offer && B.offer.chip && !B.choiceOpen) out.push(B.offer.chip);
    if (B.asked && (has(B.asked) || B.asked === 'freq')) {
      var q = B.asked;
      if (q === 'flipped') {
        out.push({ text: '긴 다리가 +야', intent: 'tell-long-plus' });
        out.push({ text: f.part === 'led' ? '짧은 다리가 +야' : '+ 표시는 상관없어', intent: 'tell-short-plus' });
      } else if (q === 'gnd-off') out.push({ text: '검정 선이 빠졌어', intent: 'ask-gnd' });
      else if (q === 'too-dim' || q === 'too-quiet') out.push({ text: '220Ω으로 바꿔 줘', intent: 'ask-res' });
      else if (q === 'mode-input') out.push({ text: 'INPUT 말고 OUTPUT이야', intent: 'ask-output' });
      else if (q === 'level-low') out.push({ text: 'HIGH여야 켜져', intent: 'ask-level' });
      else if (q === 'need-tone') out.push({ text: '소리는 tone()이야', intent: 'ask-tone' });
      else if (q === 'wrong-note' || q === 'freq') {
        out.push({ text: '262야, 도', intent: 'tell-freq', hz: 262 });
        out.push({ text: '440이야', intent: 'tell-freq', hz: 440 });
      }
    }
    if (S.meter.last && S.meter.lastBy === 'me' && !S.meter.told) {
      var m = S.meter.last;
      out.push({ text: m.v == null ? eun(m.label) + ' 어디에도 안 이어졌어' : eun(m.label) + ' ' + iya(fmtV(m)), intent: 'tell-reading', m: m });
    }
    // 내 쪽 고장에서 멈췄을 때: 힌트 달라고 하기
    var stop = S.lastStop;
    if (stop && !stop.pass && has(stop.why) && sideOf(stop.why) === S.role && out.length < 3) out.push({ text: '어디가 이상해?', intent: 'ask-hint' });
    // 같은 말 두 번 안 보이게
    var seen = {};
    return out.filter(function (c) { if (seen[c.text]) return false; seen[c.text] = 1; return true; });
  }

  function sideOf(issueId) {
    var it = S.fault.issues(S.st).filter(function (i) { return i.id === issueId; })[0];
    return it ? it.side : null;
  }

  /* ───────────────────────── 아이 쪽 조작 ───────────────────────── */
  function kidActive(key) {
    S.lastKid = clock();
    if (key) S.lastKidKey = key;
  }

  function onStageClick(e) {
    if (!S || S.closing) return;
    if (S.testing || S.solved) return;
    var t = e.target.closest('[data-k]');
    var k = t ? t.getAttribute('data-k') : null;
    var pane = e.target.closest('.rp-pane');
    if (k === 'meter') return;

    if (S.pointArmed) {
      e.preventDefault();
      pointAt(k || (pane ? 'area:' + pane.getAttribute('data-owner') : null), 'me', e);
      disarmPoint();
      return;
    }
    if (S.meter.holder === 'me' && S.meter.probe && pane && pane.getAttribute('data-owner') === 'circuit') {
      var p = e.target.closest('[data-probe]');
      if (p) measureBy('me', p.getAttribute('data-probe'));
      return;
    }
    if (pane && pane.getAttribute('data-owner') !== S.role) {
      if (k && k.indexOf('leg:p') === 0) k = 'part';
      else if (k && k.indexOf('leg:r') === 0) k = 'res';
      pointAt(k || 'area:' + pane.getAttribute('data-owner'), 'me', e);
      return;
    }
    if (!k) return;
    ownAction(k, t);
  }

  function onStageKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target.closest('[data-k]');
    if (!t || t.tagName === 'BUTTON') return;
    e.preventDefault();
    var r = t.getBoundingClientRect();
    t.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
  }

  function onKeyDown(e) {
    if (!S) return;
    if (e.key === 'Escape') {
      if (S.el.pop) { closePop(); e.stopPropagation(); return; }
      if (S.pointArmed) { disarmPoint(); e.stopPropagation(); return; }
      if (S.meter.probe) { S.meter.probe = false; hideLead(); renderMeter(); e.stopPropagation(); }
    }
  }

  // 오래 보는 곳: 고장 근처를 2.5초 넘게 보면 네이티가 호기심
  var hoverTimer = 0;
  function onStageHover(e) {
    if (!S || S.solved) return;
    var t = e.target.closest('[data-k]');
    if (!t) return;
    var k = t.getAttribute('data-k');
    clearTimeout(hoverTimer);
    var sess = S;
    hoverTimer = setTimeout(function () {
      if (S !== sess || S.testing || S.native.mood === 'tense') return;
      var near = S.fault.issues(S.st).some(function (i) { return i.target === k || (i.target === 'part' && k.indexOf('leg:p') === 0) || (i.target === 'wire-sig' && k === 'pin:' + S.st.wirePin); });
      if (near && S.native.mood === 'calm') nativeMood('curious', k, 4200);
    }, 2500);
  }
  function onStageOut() { clearTimeout(hoverTimer); }

  function ownAction(k, t) {
    if (S.kb) { S.kb.ownAction(S.ctx, k, t); return; }
    var s = S.st, f = S.fault;
    closePop();
    if (S.role === 'circuit') {
      if (k.indexOf('pin:') === 0) {
        var pin = k.slice(4);
        if (pin === '5V') { circuitHint('5V는 늘 켜져 있어서 코드로 끄고 켤 수 없어요. 신호선은 D 핀에 꽂아요'); return; }
        if (pin === 'GND') {
          if (s.gndWire !== 'GND' && f.options.gndWire) { change('gndWire', 'GND', 'me'); circuitHint('검정 선을 GND에 꽂았어요'); }
          else circuitHint('검정 선은 이미 GND에 꽂혀 있어요');
          return;
        }
        if (pin === s.wirePin) { circuitHint('주황 선이 이미 ' + pin + '에 꽂혀 있어요'); return; }
        change('wirePin', pin, 'me');
        circuitHint('주황 선을 ' + ro(pin) + ' 옮겼어요');
        return;
      }
      if (k === 'wire-gnd' && s.gndWire !== 'GND' && f.options.gndWire) { change('gndWire', 'GND', 'me'); circuitHint('검정 선을 GND에 꽂았어요'); return; }
      if (k === 'wire-sig') { circuitHint('옮길 D 핀을 누르면 주황 선이 그쪽으로 가요'); return; }
      if (k === 'wire-gnd') { circuitHint('검정 선은 GND에 꽂혀 있어요'); return; }
      if (k === 'part' || k.indexOf('leg:p') === 0) { change('partFlip', !s.partFlip, 'me'); circuitHint((f.part === 'led' ? 'LED' : '부저') + '를 뒤집었어요'); return; }
      if (k === 'res' || k.indexOf('leg:r') === 0) { openResPop(); return; }
    } else {
      if (k.indexOf('chip:') === 0) { openChipPop(k.slice(5)); return; }
    }
  }

  function circuitHint(text) {
    var el = S.el.circuitHint;
    el.textContent = text;
    el.classList.add('is-on');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('is-on'); }, 2600);
  }

  /* 판 바꾸기 — 누구든 이 길로만 */
  function change(key, value, by) {
    if (!S || S.testing || S.solved) return false;
    var owner = S.fault.owners[key];
    var byRole = by === 'me' ? S.role : S.botRole;
    if (owner !== byRole) return false;
    if (S.st[key] === value) return false;
    if (S.net && by === 'me') {
      S.net.send('board:intent', { key: key, value: value }).then(function (r) { if (S && r && !r.ok && r.why) circuitHint('바꾸지 못했어요 · 다시 눌러 보세요'); });
      kidActive(key);
      return true;
    }
    return applyChange(key, value, by);
  }

  // 판에 실제로 반영 (내 판 · 짝 봇 · 서버가 보낸 바뀜 모두 이 길)
  function applyChange(key, value, by) {
    if (!S || S.st[key] === value) return false;
    var owner = S.fault.owners[key];
    S.st[key] = value;
    sound('click');
    if (owner === 'code') S.el.lines.dataset.flash = key + '|' + by;
    renderCircuit();
    renderCode();
    if (owner === 'code') delete S.el.lines.dataset.flash;
    // 판이 바뀌면 준비는 풀린다
    if (S.ready.me || S.ready.them) { S.ready.me = false; S.ready.them = false; S.readyReset = true; }
    resetLamps();
    renderReady();
    // 측정기: 탐침이 아직 닿아 있으면 새 값, 이미 뗐으면 '아까' 값으로 흐리게
    if (S.meter.last && S.meter.lastPoint) {
      if (S.leadPoint === S.meter.lastPoint) { S.meter.last = S.fault.measure(S.st, S.meter.lastPoint); S.meter.stale = false; }
      else S.meter.stale = true;
      renderMeter();
    }
    showChangeTag(key, by);
    if (by === 'me') { kidActive(key); botSawKidChange(key); }
    renderContext();
    return true;
  }

  function showChangeTag(key, by) {
    var k = S.kb ? S.kb.targetOf(key) : ({ wirePin: 'wire-sig', gndWire: 'wire-gnd', partFlip: 'part', resistor: 'res' }[key] || 'chip:' + key);
    var c = centerOf(k);
    if (!c) return;
    var who = by === 'me' ? '내가' : ga(S.partner.name);
    var tag = h('span', { class: 'rp-changed' + (by === 'me' ? ' by-me' : ' by-mate'), text: who + ' 바꿨어요', style: { left: c.x + 'px', top: (c.y - c.h / 2 - 6) + 'px' } });
    S.el.stage.appendChild(tag);
    later(1900, function () { tag.remove(); });
  }

  /* 코드 칩 고르기 */
  function openChipPop(key) {
    var f = S.fault, s = S.st;
    var btn = $('[data-key="' + key + '"]', S.el.codePane);
    if (!btn) return;
    var opts = f.options[key];
    var list = h('div', { class: 'rp-pop', role: 'listbox', 'aria-label': S.kb ? S.kb.chipLabel(key) : chipLabel(key) });
    opts.forEach(function (v) {
      var on = s[key] === v;
      list.appendChild(h('button', { class: 'rp-pop-opt' + (on ? ' is-on' : ''), type: 'button', role: 'option', 'aria-selected': on ? 'true' : 'false',
        onclick: function (e) { closePop(); change(key, v, 'me'); if (e.detail === 0) { var b = $('[data-key="' + key + '"]', S.el.codePane); if (b) b.focus(); } } },
        h('span', { class: 'rp-pop-v', text: S.kb ? S.kb.valueLabel(key, v) : String(v) })));
    });
    showPop(list, btn);
  }

  function openResPop() {
    var s = S.st, f = S.fault;
    var list = h('div', { class: 'rp-pop rp-pop-res', role: 'listbox', 'aria-label': '저항 고르기' });
    f.options.resistor.forEach(function (v) {
      var bands = DL.FAULTS.RES_BANDS[v];
      var on = s.resistor === v;
      list.appendChild(h('button', { class: 'rp-pop-opt' + (on ? ' is-on' : ''), type: 'button', role: 'option', 'aria-selected': on ? 'true' : 'false',
        onclick: function () { closePop(); change('resistor', v, 'me'); circuitHint('저항을 ' + ro(resLabel(v)) + ' 바꿨어요'); } },
        h('span', { class: 'rp-band', html: bands.map(function (b) { return '<i style="background:' + b + '"></i>'; }).join('') + '<i style="background:#C9A33A"></i>' }),
        h('span', { class: 'rp-pop-v', text: resLabel(v) }),
        h('small', { text: DL.FAULTS.RES_WORDS[v] })));
    });
    showPop(list, S.el.res);
  }

  function showPop(node, anchor) {
    closePop();
    var panel = S.el.panel;
    panel.appendChild(node);
    S.el.pop = node;
    var pr = panel.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
    var w = node.offsetWidth, hgt = node.offsetHeight;
    var x = Math.max(8, Math.min(pr.width - w - 8, ar.left - pr.left + ar.width / 2 - w / 2));
    var y = ar.bottom - pr.top + 6;
    if (y + hgt > pr.height - 8) y = ar.top - pr.top - hgt - 6;
    node.style.left = x + 'px';
    node.style.top = Math.max(8, y) + 'px';
    var first = $('.is-on', node) || $('button', node);
    if (first) first.focus();
  }
  function closePop() { if (S && S.el.pop) { S.el.pop.remove(); S.el.pop = null; } }

  /* 측정 */
  function measureBy(who, point) {
    if (S.net && who === 'me') { S.net.send('meter:measure', { point: point }); return null; }
    return applyReading(who, point, S.fault.measure(S.st, point));
  }
  function applyReading(who, point, m) {
    S.meter.last = m;
    S.meter.lastBy = who;
    S.meter.lastPoint = point;
    S.meter.stale = false;
    (S.meter.readings = S.meter.readings || {})[point] = m;
    if (who === 'me') { S.meter.told = false; kidActive('probe'); }
    renderMeter();
    showLead(point);
    if (who === 'me') {
      renderContext();
      // 측정으로 고장 가까이 가면 네이티가 궁금해한다
      if ((m.v == null) || (point === 'leg:p1' && S.st.partFlip && m.v > 0)) nativeMood('curious', point, 3500);
    }
    return m;
  }
  function showLead(point) {
    var a = centerOf('jack'), b = centerOf(point);
    if (!a || !b) return;
    S.el.lead.setAttribute('d', 'M' + a.x + ' ' + a.y + ' C' + (a.x + 18) + ' ' + (a.y - 50) + ' ' + (b.x - 6) + ' ' + (b.y + 70) + ' ' + b.x + ' ' + b.y);
    S.el.tip.setAttribute('transform', 'translate(' + b.x + ' ' + b.y + ')');
    S.el.fx.classList.add('is-probing');
    S.el.fx.classList.toggle('by-mate', S.meter.lastBy === 'them');
    S.leadPoint = point;
  }
  function hideLead() { if (S) { S.el.fx.classList.remove('is-probing'); S.leadPoint = null; } }

  function askMeter() {
    S.meter.asked = true;
    renderMeter();
    sayMine('측정기 줘', 'quick');
    kidActive('meter');
    if (S.net) { S.net.send('meter:ask', {}); return; }
    botHear('ask-meter');
  }
  function giveMeter() {
    if (S.net) {
      if (S.alone) { circuitHint('측정기를 받을 짝이 아직 없어요'); return; }
      sayMine('측정기 넘겨 줄게', 'quick');
      S.net.send('meter:give', {});
      kidActive('meter');
      return;
    }
    S.meter.holder = 'them';
    S.meter.probe = false;
    S.meter.asked = false;
    hideLead();
    renderMeter();
    sayMine('측정기 넘겨 줄게', 'quick');
    kidActive('meter');
    botRun(function () {
      return botSay('고마워! 나도 재 볼게').then(function () { return botProbeSomething(true); });
    });
  }

  /* 가리키기 */
  function armPoint() {
    S.pointArmed = true;
    S.el.panel.classList.add('is-pointing');
    $('[data-q="here"]', S.el.quick).classList.add('is-on');
    circuitHint('가리킬 곳을 눌러요');
  }
  function disarmPoint() {
    if (!S) return;
    S.pointArmed = false;
    S.el.panel.classList.remove('is-pointing');
    var b = $('[data-q="here"]', S.el.quick);
    if (b) b.classList.remove('is-on');
  }

  function pointAt(k, by, e) {
    var c = k && k.indexOf('area:') !== 0 ? centerOf(k) : null;
    if (!c && e) {
      var sr = S.el.stage.getBoundingClientRect();
      c = { x: e.clientX - sr.left, y: e.clientY - sr.top, w: 30, h: 30 };
    }
    if (!c) return;
    ring(c, by);
    if (by === 'me') {
      sayMine('여기!', 'quick');
      kidActive(k);
      if (S.net) S.net.send('point', { k: k });
      else botHear('point', { k: k });
    }
  }

  function ring(c, by) {
    var size = Math.max(40, Math.min(110, Math.max(c.w, c.h) + 22));
    var r = h('span', { class: 'rp-ring ' + (by === 'me' ? 'by-me' : 'by-mate'), style: { left: c.x + 'px', top: c.y + 'px', width: size + 'px', height: size + 'px' } },
      h('b', { text: (by === 'me' ? '나' : S.partner.name) + ' · 여기!' }));
    S.el.stage.appendChild(r);
    later(2600, function () { r.remove(); });
  }

  function sayMine(text, kind) {
    emit('chat:post', { from: 'me', text: text, kind: kind || 'quick' });
    if (S && S.net && !S.alone) S.net.send('say:quick', { text: text });
  }

  function onQuick(id, text) {
    if (!S || S.solved) return;
    if (id === 'here') { if (S.pointArmed) disarmPoint(); else armPoint(); return; }
    sayMine(text, 'quick');
    kidActive('quick:' + id);
    botHear('quick-' + id);
  }

  function onChatSend(p) {
    if (!S || S.solved || !p || !p.text) return;
    kidActive('chat');
    botHearText(String(p.text));
  }

  /* 준비 · 가상 시험 */
  function toggleReady() {
    if (S.testing || S.solved) return;
    if (S.net) { S.net.send('board:ready', { ready: !S.ready.me }); kidActive('ready'); return; }
    S.ready.me = !S.ready.me;
    S.readyReset = false;
    kidActive('ready');
    renderReady();
    if (S.ready.me) botOnKidReady();
  }

  function runTest() {
    if (!S || S.testing || S.solved) return;
    if (S.net) {
      if (S.el.testBtn.disabled) return;
      closePop(); disarmPoint();
      kidActive('test');
      S.net.send('board:test', {}).then(function (r) { if (S && r && !r.ok) circuitHint(r.why === 'not-ready' ? '둘 다 준비해야 시험할 수 있어요' : '시험을 보내지 못했어요 · 다시 눌러 보세요'); });
      return;
    }
    if (!(S.ready.me && S.ready.them)) return;
    closePop(); disarmPoint();
    S.attempts += 1;
    kidActive('test');
    playTest(S.fault.run(S.st), S.attempts, null, null);
  }

  // 시연: 둘의 판을 정답으로 맞추고 바로 가상 시험 (짝 봇 판만. 서버 판은 서버가 판정한다)
  function demoSolve() {
    if (!S || S.net || S.testing || S.solved) return;
    closePop(); disarmPoint();
    var goal = S.fault.solve();
    Object.keys(goal).forEach(function (k) {
      if (S.fault.owners[k]) applyChange(k, goal[k], S.fault.owners[k] === S.role ? 'me' : 'them');
    });
    S.ready.me = true; S.ready.them = true; S.readyReset = false;
    S.attempts += 1;
    kidActive('test');
    playTest(S.fault.run(S.st), S.attempts, null, null);
  }

  // 가상 시험 연출: 확인 신호 4칸이 차례로 → 멈춘 칸 또는 통과. 서버 판이면 서버가 판정한 결과를 그린다
  function playTest(result, round, line, solved) {
    if (!S) return;
    S.testing = true;
    S.attempts = round;
    S.netLine = line;
    S.netSolved = solved;
    renderReady();
    S.el.panel.classList.add('is-testing');
    if (!result.pass) nativeMood('tense', null, 0);
    S.el.signalLabel.textContent = '확인 신호를 보내는 중…';
    var step = rm() ? 240 : 400;
    var lamps = S.el.lamps;
    lamps.forEach(function (l) { l.className = 'rp-lamp'; });
    var i = 0;
    (function next() {
      if (!S) return;
      var lamp = lamps[i];
      lamp.className = 'rp-lamp is-wait';
      later(step * 0.62, function () {
        var ok = result.checks[i] && (result.stopIndex < 0 || i < result.stopIndex);
        if (ok) {
          lamp.className = 'rp-lamp is-ok';
          sound('tone', 520 + i * 90, 70, 'triangle', 0.05);
          i += 1;
          if (i < 4) later(step * 0.38, next);
          else later(260, function () { testDone(round, result); });
        } else {
          lamp.className = 'rp-lamp is-wait is-stop';
          later(380, function () { testDone(round, result); });
        }
      });
    })();
    // 출력 칸까지 갔으면 부품이 실제로 반응한다 (어둡게라도)
    if (result.stopCell === 'output' || result.pass) later(step * 3 + 120, function () { partReact(result); });
  }

  function partReact(result) {
    if (S.kb) { S.kb.react(S.ctx, result); return; }
    var f = S.fault, el = S.el;
    var c = centerOf('part');
    if (c) { el.stage.style.setProperty('--bx', c.x + 'px'); el.stage.style.setProperty('--by', c.y + 'px'); }
    if (f.part === 'led') {
      var cls = result.level < 0.5 ? 'is-lit-dim' : 'is-lit';
      el.panel.classList.add(cls);
      if (result.level > 1.1) el.panel.classList.add('is-lit-hot');
      if (!result.pass) later(1700, function () { el.panel.classList.remove(cls); });
    } else {
      el.panel.classList.add('is-sounding');
      if (result.freq) sound('tone', result.freq, result.pass ? 1300 : 520, 'triangle', result.pass ? 0.16 : 0.08);
      if (!result.pass) later(900, function () { el.panel.classList.remove('is-sounding'); });
    }
  }

  function testDone(round, result) {
    if (!S) return;
    var text = S.netLine || S.fault.logLine(S.st, round, result);
    S.netLine = null;
    S.rounds.push({ n: round, pass: result.pass, cell: result.stopCell, why: result.why, text: text });
    (result.notes || []).forEach(function (n) { S.rounds.push({ n: round, pass: true, note: true, text: '　' + n }); });
    S.testing = false;
    S.lastStop = result;
    if (S.pending && S.pending.length) {
      var q = S.pending; S.pending = [];
      q.forEach(function (p) { applyChange(p.key, p.value, p.by === S.role ? 'me' : 'them'); });
    }
    S.el.panel.classList.remove('is-testing');
    renderLog();
    if (result.pass) { passSequence(result); return; }
    S.el.signalLabel.textContent = CELL_NAMES[result.stopCell] + '에서 확인 신호가 멈췄어요';
    S.ready.me = false; S.ready.them = false; S.readyReset = false;
    renderRound();
    renderReady();
    sound('fail');
    nativeMood('curious', result.target, 7000);
    botOnTest(result);
    renderContext();
  }

  function passSequence(result) {
    S.solved = true;
    renderRound();
    renderReady();
    renderContext();
    S.el.signalLabel.textContent = '네 칸 모두 확인 신호가 왔어요';
    S.el.panel.classList.add('is-solved');
    hideLead();
    cursorAway();
    nativeMood('harmony');
    if (!S.kb && !S.el.panel.classList.contains('is-lit') && S.fault.part === 'led') partReact(result);
    if (!S.kb && S.fault.part === 'buzzer' && !S.el.panel.classList.contains('is-sounding')) partReact(result);
    later(rm() ? 200 : 520, function () { S.el.panel.classList.add('is-passed'); });
    botSayNow(S.kb ? S.fault.passLine : (S.fault.part === 'led' ? '됐다!! 불 켜졌어!' : '됐다!! 도 소리 났어!'));
    later(1400, function () { emit('chat:post', { from: S.partner.name, text: '👏', kind: 'emote' }); });
    var tgt = S.netSolved && S.netSolved.target;
    var payload = {
      faultId: S.fault.id, machine: S.fault.machine,
      line: tgt && tgt.line ? tgt.line : S.fault.line, bulb: tgt && tgt.bulb ? tgt.bulb : S.fault.bulb,
      signal: tgt && tgt.index != null ? tgt.index + 1 : S.fault.signal, online: !!S.net,
      helper: !!(S.net && DL.Net && DL.Net.lastReward && DL.Net.lastReward.faultId === S.fault.id && DL.Net.lastReward.helper),
      relay: !!(S.net && S.net.handoff && !S.net.handoff.live),
      partner: { id: S.partner.id, name: S.partner.name },
      role: S.role,
      seconds: Math.max(1, Math.round((clock() - S.openedAt) / 1000)),
      attempts: S.attempts,
      concepts: S.fault.concepts.slice(),
      star: S.fault.star,
      rounds: S.rounds.filter(function (r) { return !r.note; }).map(function (r) { return r.text; }),
      notes: (result.notes || []).slice()
    };
    later((rm() ? 300 : 520) + 1200, function () {
      emit('repair:solved', payload);
      later(60, close);
    });
  }

  /* ───────────────────────── 화면 좌표 ───────────────────────── */
  function elCenter(node) {
    if (!S || !node) return null;
    var r = node.getBoundingClientRect(), sr = S.el.stage.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { x: r.left - sr.left + r.width / 2, y: r.top - sr.top + r.height / 2, w: r.width, h: r.height };
  }
  function centerOf(k) {
    if (!S || !k) return null;
    var esc = String(k).replace(/"/g, '');
    var a = $('[data-a="' + esc + '"]', S.el.stage);
    var e = $('[data-k="' + esc + '"]', S.el.stage);
    var ca = a ? elCenter(a) : null, ce = e ? elCenter(e) : null;
    if (ca && ce) return { x: ca.x, y: ca.y, w: ce.w, h: ce.h };
    return ca || ce;
  }

  function relayout() {
    if (!S) return;
    if (S.cursorKey) cursorTo(S.cursorKey, true);
    if (S.leadPoint) showLead(S.leadPoint);
  }

  /* ───────────────────────── 짝 커서 ───────────────────────── */
  function cursorAt(x, y, instant) {
    var c = S.el.cursor;
    c.classList.toggle('is-instant', !!instant || rm());
    c.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    c.classList.add('is-on');
  }
  function cursorTo(k, instant) {
    var c = centerOf(k);
    if (!c) return wait(0);
    S.cursorKey = k;
    var cur = S.el.cursor;
    var prev = cur._p || { x: c.x, y: c.y };
    var dist = Math.hypot(c.x - prev.x, c.y - prev.y);
    var ms = instant || rm() ? 0 : Math.round(Math.min(900, 280 + dist * 1.1));
    cur.style.transitionDuration = ms + 'ms';
    cur._p = { x: c.x, y: c.y };
    cursorAt(c.x, c.y, instant);
    return wait(ms + 60);
  }
  function cursorHome(instant) {
    var pane = S.botRole === 'circuit' ? S.el.circuitPane : S.el.codePane;
    var c = elCenter(pane);
    if (!c) return;
    S.cursorKey = null;
    S.el.cursor._p = { x: c.x + 20, y: c.y + 10 };
    S.el.cursor.style.transitionDuration = instant ? '0ms' : '700ms';
    cursorAt(c.x + 20, c.y + 10, instant);
  }
  // 불이 켜질 때 부품을 가리지 않게 짝 커서를 비켜 둔다
  function cursorAway() {
    var c = centerOf('part'), sr = S.el.stage.getBoundingClientRect();
    if (!c) return;
    var x = Math.min(sr.width - 60, c.x + 120), y = Math.min(sr.height - 40, c.y + 110);
    S.cursorKey = null;
    S.el.cursor.style.transitionDuration = '600ms';
    S.el.cursor._p = { x: x, y: y };
    cursorAt(x, y);
  }
  function cursorPress() {
    var cur = S.el.cursor;
    cur.classList.add('is-press');
    return wait(200).then(function () { cur.classList.remove('is-press'); return wait(120); });
  }
  function cursorDrift() {
    var cur = S.el.cursor;
    var p = cur._p;
    if (!p) return;
    var x = p.x + rand(-26, 26), y = p.y + rand(-18, 18);
    cur.style.transitionDuration = '1400ms';
    cursorAt(x, y);
  }

  /* ───────────────────────── 짝 봇 ───────────────────────── */
  // 사람처럼: 생각하고 → 치는 중 → 말하고, 커서로 자기 쪽만 만진다.
  // 자기 쪽 고장은 아이가 알려 주거나(빠른 말·상황 문장·가리키기·채팅·판을 바꿔 보여 주기) 25초 넘게 조용할 때만 고친다.
  function botRun(fn) {
    var sess = S;
    if (!sess) return;
    var B = sess.bot;
    B.busy += 1;
    B.chain = B.chain.then(function () {
      if (S !== sess) return null;
      return whenIdle().then(fn);
    }).catch(function (err) { console.error('[Repair] 짝 봇 오류', err); })
      .then(function () { B.busy = Math.max(0, B.busy - 1); });
  }
  function whenIdle() {
    return new Promise(function (res) {
      (function check() { if (!S) return; if (!S.testing) res(); else later(250, check); })();
    });
  }

  function botSay(text, think) {
    var sess = S;
    if (!sess || !text) return Promise.resolve();
    var pre = think != null ? think : rand(500, 900);
    var typing = Math.min(1700, 380 + text.length * 34);
    if (rm()) { pre = Math.min(pre, 300); typing = Math.min(typing, 500); }
    return wait(pre).then(function () {
      sess.el.mateChip.classList.add('is-typing');
      return wait(typing);
    }).then(function () {
      sess.el.mateChip.classList.remove('is-typing');
      emit('chat:post', { from: sess.partner.name, text: text, kind: 'chat' });
    });
  }
  function botSayNow(text) { emit('chat:post', { from: S.partner.name, text: text, kind: 'chat' }); }
  function botReply(text) { botRun(function () { return botSay(text); }); }

  function botChange(key, value) {
    return whenIdle().then(function () {
      if (!S || S.st[key] === value) return null;
      var target = S.kb ? S.kb.targetOf(key) : ({ wirePin: 'wire-sig', gndWire: 'wire-gnd', partFlip: 'part', resistor: 'res' }[key] || 'chip:' + key);
      return cursorTo(target).then(cursorPress).then(function () {
        if (S && S.kb) { var nx = S.kb.moveTo(key, value, S.st); return nx ? cursorTo(nx).then(cursorPress) : null; }
        if (key === 'wirePin') return cursorTo('pin:' + value).then(cursorPress);
        if (key === 'gndWire') return cursorTo('pin:GND').then(cursorPress);
      }).then(whenIdle).then(function () { if (S) change(key, value, 'them'); });
    });
  }

  function botProbe(point, silent) {
    if (!S || S.meter.holder !== 'them') return Promise.resolve(null);
    S.bot.lastProbe = clock();
    var out = S.meter.lastBy === 'them' && S.leadPoint;   // 탐침을 이미 들고 있으면 바로 다음 곳으로
    return (out ? Promise.resolve() : cursorTo('meter').then(cursorPress)).then(function () { return cursorTo(point); }).then(function () {
      if (!S) return null;
      var m = measureBy('them', point);
      later(3400, function () { if (S.meter.lastBy === 'them' && S.leadPoint === point) hideLead(); });
      return m;
    }).then(function (m) {
      if (!m || silent) return m;
      return botSay(readingLine(m), 300).then(function () { return m; });
    });
  }

  function readingLine(m) {
    if (m.lcd != null) return m.label + '에 대 보니까 ' + m.text;
    if (m.v == null) return eun(m.label) + ' 어디에도 안 이어진 것 같아';
    if (m.wave) return m.label + '에 대 보니까 ' + m.v.toFixed(1) + 'V쯤에서 떨려';
    return m.label + '에 대 보니까 ' + (m.v === 5 ? '5V' : m.v === 0 ? '0V' : m.v.toFixed(1) + 'V') + ' 나와';
  }

  function botProbeSomething(silent) {
    if (S && S.net) return Promise.resolve();
    if (S && S.kb) return S.kb.bot.probeSomething(S.ctx, silent);
    if (!S || S.meter.holder !== 'them') return Promise.resolve();
    var s = S.st;
    var pts = ['pin:' + s.wirePin, 'pin:D' + s.writePin, 'leg:r1', 'leg:p1', 'leg:p2'];
    return botProbe(pick(pts), silent);
  }

  function wireNum() { return +String(S.st.wirePin).slice(1); }
  function hasIssue(id) { return S.fault.issues(S.st).some(function (i) { return i.id === id; }); }
  function pinsAligned() { return S.st.modePin === S.st.writePin; }

  function botIntro() {
    if (S.net) return;
    if (S.kb) { S.kb.bot.intro(S.ctx); return; }
    var f = S.fault, B = S.bot;
    botRun(function () {
      return wait(900).then(function () {
        return botSay(S.botRole === 'circuit' ? '왔다! 난 회로 볼게. 코드 쪽 부탁해' : '왔다! 난 코드 볼게. 회로 쪽 부탁해', 200);
      }).then(function () {
        if (f.practice) {
          return botSay(S.role === 'circuit'
            ? '이건 선 하나만 보면 될 것 같아. 혼자서도 할 수 있을 거야, 응원할게!'
            : '이건 회로 쪽 선 하나만 보면 될 것 같아. 뭐가 빠졌는지 같이 찾아 줘!');
        }
      }).then(function () { return wait(500); }).then(function () {
        if (hasIssue('pins-differ')) return introPins();
        return botProbe('pin:D' + S.st.writePin, true).then(function (m) {
          if (!m) return null;
          var quiet = f.part === 'buzzer' && S.st.cmd !== 'tone';
          return botSay(readingLine(m) + (quiet ? '. 근데 부저는 아무 소리도 안 나' : ''), 250);
        });
      }).then(function () { B.introDone = true; B.lastSelf = clock(); cursorHome(); });
    });
  }

  // 관람차: pinMode(3)·digitalWrite(5) 어긋남을 측정으로 알려 주고, 몇 번으로 맞출지 고르게 한다
  function introPins() {
    var s = S.st, a = s.modePin, b = s.writePin;
    var ma, mb;
    return botProbe('pin:D' + a, true).then(function (m) { ma = m; return wait(400); })
      .then(function () { return botProbe('pin:D' + b, true); })
      .then(function (m) {
        mb = m;
        S.bot.noticed['pins-differ'] = true;
        var both0 = ma && mb && ma.v === 0 && mb.v === 0;
        if (S.botRole === 'circuit') {
          var line = both0 ? 'D' + a + '도 D' + b + '도 0V야. ' : readingLine(mb) + '. ';
          return botSay(line + '선은 ' + S.st.wirePin + '에 꽂혀 있는데… 코드에서 핀이 서로 다른 거 아냐?', 250)
            .then(function () { return wait(900); })
            .then(botAskChoice);
        }
        return botSay((both0 ? 'D' + a + '도 D' + b + '도 0V야. ' : '') + 'pinMode는 ' + a + '인데 digitalWrite는 ' + b + '네. 둘 중 뭐로 맞출까? 선은 지금 어디 꽂혀 있어?', 250)
          .then(function () { openChoice(); });
      });
  }

  // 고르기 칩 두 개: 선 핀(선 그대로) / 다른 핀(선을 옮김)
  function openChoice() {
    var s = S.st, B = S.bot;
    var w = wireNum();
    var other = s.modePin !== w ? s.modePin : s.writePin;
    if (other === w) other = w === 5 ? 3 : 5;
    B.choiceOpen = true;
    B.offer = null;
    B.choiceChips = S.role === 'code'
      ? [{ text: ro(String(w)) + ' 맞출게', intent: 'pick', n: w },
         { text: ro(String(other)) + ' 맞출게, 선 옮겨 줘', intent: 'pick', n: other }]
      : [{ text: '선은 ' + iya('D' + w) + '. ' + ro(String(w)) + ' 맞춰 줘', intent: 'pick', n: w },
         { text: '선 ' + ro('D' + other) + ' 옮길게. ' + ro(String(other)) + ' 맞춰 줘', intent: 'pick', n: other }];
    renderContext();
  }

  function botAskChoice() {
    var s = S.st;
    var w = wireNum();
    var other = s.modePin !== w ? s.modePin : s.writePin;
    if (other === w) other = w === 5 ? 3 : 5;
    var text = S.botRole === 'circuit'
      ? ro(String(w)) + ' 맞출 거면 선은 그대로 둘게. ' + ro(String(other)) + ' 맞추면 내가 선을 ' + ro('D' + other) + ' 옮길게'
      : '선이 ' + s.wirePin + '면 ' + ro(String(w)) + ', ' + ro('D' + other) + ' 옮기면 ' + ro(String(other)) + ' 맞출게';
    return botSay(text, 200).then(function () { openChoice(); });
  }

  // 아이가 고른 번호 n
  function botPick(n) {
    var B = S.bot;
    var w = wireNum();
    B.choiceOpen = false; B.offer = null; B.pickN = n;
    B.wireBy = n === w ? 'none' : (S.botRole === 'circuit' ? 'bot' : 'kid');
    renderContext();
    if (S.botRole === 'circuit') {
      if (n === w) { botReply('좋아! 선은 ' + S.st.wirePin + '에 그대로 둘게. 코드 둘 다 ' + ro(String(n)) + ' 맞춰 줘'); return; }
      botRun(function () {
        return botSay('오케이, 선 ' + ro('D' + n) + ' 옮길게', 300)
          .then(function () { return botChange('wirePin', 'D' + n); })
          .then(function () { return botSay('옮겼어! 코드도 둘 다 ' + ro(String(n)) + ' 맞춰 줘', 200); });
      });
      return;
    }
    botRun(function () {
      return botSay('알겠어, 둘 다 ' + ro(String(n)) + ' 맞출게', 300)
        .then(function () { return botAlign(n); })
        .then(function () { return botSay(n === wireNum() ? '맞췄어!' : '맞췄어! 선은 네가 ' + ro('D' + n) + ' 옮겨 줘', 200); });
    });
  }

  function botAlign(n) {
    return botChange('modePin', n).then(function () { return botChange('writePin', n); });
  }

  // 짝 쪽에서 할 수 있는 고치기
  function canBotFix(id) {
    if (S.botRole === 'circuit') {
      if (id === 'wire-pin') return pinsAligned();
      return id === 'flipped' || id === 'gnd-off' || id === 'too-dim' || id === 'too-quiet';
    }
    return id === 'pins-differ' || id === 'wire-pin' || id === 'mode-input' || id === 'level-low' || id === 'need-tone' || id === 'wrong-note';
  }

  function botFix(id, announce) {
    var s = S.st, f = S.fault, B = S.bot;
    var partName = f.part === 'led' ? 'LED' : '부저';
    var plan = null;
    if (!canBotFix(id)) return Promise.resolve(false);
    if (S.botRole === 'circuit') {
      if (id === 'wire-pin') plan = { say: '선 ' + ro('D' + s.writePin) + ' 옮길게', key: 'wirePin', value: 'D' + s.writePin, done: '옮겼어! 이제 ' + iya('D' + s.writePin) };
      if (id === 'flipped') plan = { say: partName + ' 뒤집을게', key: 'partFlip', value: false, done: '뒤집었어! 긴 다리가 저항 쪽이야' };
      if (id === 'gnd-off') plan = { say: '검정 선 GND에 꽂을게', key: 'gndWire', value: 'GND', done: '꽂았어!' };
      if (id === 'too-dim' || id === 'too-quiet') plan = { say: '저항 220Ω으로 바꿀게', key: 'resistor', value: 220, done: '바꿨어. 빨강-빨강-갈색!' };
    } else {
      if (id === 'wire-pin' || id === 'pins-differ') {
        var target = (B.wireBy === 'kid' && B.pickN) ? B.pickN : wireNum();
        return botSeq([
          function () { return announce !== false ? botSay('코드 둘 다 ' + ro(String(target)) + ' 맞출게') : null; },
          function () { return botAlign(target); },
          function () { return botSay('맞췄어! 위아래 둘 다 ' + target, 200); }
        ]);
      }
      if (id === 'mode-input') plan = { say: 'OUTPUT으로 바꿀게', key: 'mode', value: 'OUTPUT', done: '바꿨어. 이제 내보내기야!' };
      if (id === 'level-low') plan = { say: 'HIGH로 바꿀게', key: 'level', value: 'HIGH', done: '바꿨어!' };
      if (id === 'need-tone') {
        return botSeq([
          function () { return announce !== false ? botSay('tone()으로 바꿀게') : null; },
          function () { return botChange('cmd', 'tone'); },
          function () {
            if (f.score && S.st.freq !== f.score.hz) return botSay('바꿨어! 근데 주파수는 몇으로 하지? 지금 ' + iya(String(S.st.freq)), 200).then(function () { S.bot.asked = 'freq'; renderContext(); });
            return botSay('바꿨어!', 200);
          }
        ]);
      }
      if (id === 'wrong-note' || id === 'freq') plan = { say: '262Hz로 할게', key: 'freq', value: 262, done: '바꿨어. 도!' };
    }
    if (!plan) return Promise.resolve(false);
    return botSeq([
      function () { return announce !== false ? botSay(plan.say) : null; },
      function () { return botChange(plan.key, plan.value); },
      function () { return botSay(plan.done, 200); }
    ]);
  }
  function botSeq(steps) {
    return steps.reduce(function (p, fn) { return p.then(function () { if (!S) return null; return fn(); }); }, Promise.resolve()).then(function () {
      if (!S) return true;
      var B = S.bot;
      if (B.asked && B.asked !== 'freq' && !hasIssue(B.asked)) B.asked = null;
      if (B.asked === 'freq' && S.fault.score && S.st.freq === S.fault.score.hz) B.asked = null;
      if (B.offer && B.offer.id && !hasIssue(B.offer.id)) B.offer = null;
      renderContext();
      return true;
    });
  }

  function botOwnIssues() {
    var role = S.botRole, B = S.bot;
    return S.fault.issues(S.st).filter(function (i) {
      if (!canBotFix(i.id)) return false;
      if (i.side === role) return true;
      return i.side === 'either' && B.wireBy !== 'kid';
    });
  }

  function makeOffer(id, say, chipText) {
    botRun(function () {
      return botSay(say, 400).then(function () {
        if (!hasIssue(id)) return;
        S.bot.offer = { id: id, chip: { text: chipText, intent: 'accept-offer' } };
        renderContext();
      });
    });
  }
  // 물어본 뒤에야 대답 칩이 뜬다
  function botAsk(text, asked) {
    botRun(function () { return botSay(text).then(function () { S.bot.asked = asked; renderContext(); }); });
  }
  function acceptOffer() {
    var B = S.bot, o = B.offer;
    if (!o) return false;
    B.offer = null;
    if (o.id === 'wire-pin' || o.id === 'pins-differ') B.wireBy = S.botRole === 'circuit' ? 'bot' : 'none';
    renderContext();
    botRun(function () { return botSay(pick(['오케이!', '알겠어!']), 200).then(function () { return botFix(o.id, false); }); });
    return true;
  }

  // 아이 말(빠른 말·상황 문장·가리키기)을 듣는다
  function botHear(intent, data) {
    if (!S || S.solved) return;
    if (S.net) return;
    if (S.kb) { S.kb.bot.hear(S.ctx, intent, data); return; }
    var s = S.st, f = S.fault, B = S.bot;
    var partName = f.part === 'led' ? 'LED' : '부저';
    var circuitBot = S.botRole === 'circuit';
    var reply = botReply;
    var fix = function (id, announce) { botRun(function () { return botFix(id, announce); }); };

    switch (intent) {
      case 'pick':
        botPick(data.n);
        return;
      case 'accept-offer':
        acceptOffer();
        return;
      case 'quick-mine':
        if (B.choiceOpen) { reply('좋아, 네가 해! 몇으로 맞출지 정하면 말해 줘'); }
        else if (B.offer) { B.offer = null; B.wireBy = 'kid'; reply('좋아, 네가 해!'); }
        else reply(pick(['응, 맡길게!', '좋아, 해 봐!']));
        B.pausedUntil = clock() + IDLE_SELF_MS;
        renderContext();
        return;
      case 'quick-wait':
        B.pausedUntil = clock() + IDLE_SELF_MS;
        reply('응, 기다릴게');
        return;
      case 'quick-good':
        if (B.offer) { acceptOffer(); return; }
        if (B.choiceOpen && B.choiceChips) { reply('좋아! 근데 ' + B.choiceChips[0].n + '이랑 ' + B.choiceChips[1].n + ' 중에 뭐로 할래?'); return; }
        reply(pick(['좋아!!', '헤헤 좋아', '오케이!']));
        return;
      case 'quick-check':
        botCheck();
        return;
      case 'ask-hint':
        botHint(true);
        return;
      case 'ask-meter':
        botRun(function () {
          return wait(400).then(function () { return cursorTo('meter'); }).then(cursorPress).then(function () {
            S.meter.holder = 'me'; S.meter.probe = true; S.meter.asked = false; hideLead(); renderMeter();
            return botSay('자, 여기! 핀이나 다리에 대 봐', 150);
          }).then(function () { cursorHome(); });
        });
        return;
      case 'ask-move-wire':
        if (!circuitBot) { reply('선은 네 쪽이야! 네가 옮겨 줘'); return; }
        if (!pinsAligned()) { reply('코드 핀 두 개가 서로 달라서 어디로 옮길지 모르겠어. 몇으로 맞출 거야?'); return; }
        B.wireBy = 'bot'; B.offer = null; B.choiceOpen = false;
        botRun(function () { return botSay('오케이!', 150).then(function () { return botFix('wire-pin', false); }); });
        renderContext();
        return;
      case 'ask-align':
        if (circuitBot) { reply('코드는 네 쪽이야! 네가 맞춰 줘'); return; }
        botPick((data && data.n) || wireNum());
        return;
      case 'tell-long-plus':
        B.asked = null;
        if (circuitBot && s.partFlip) { botRun(function () { return botSay('아! 긴 다리가 +면 저항 쪽이어야 하는데 반대로 꽂혀 있었네. 뒤집을게').then(function () { return botFix('flipped', false); }); }); }
        else if (circuitBot) reply('그럼 지금 맞게 꽂혀 있어!');
        else reply('맞아, 긴 다리가 +! ' + partName + '는 네 쪽이야');
        renderContext();
        return;
      case 'tell-short-plus':
        B.asked = 'flipped';
        if (circuitBot && s.partFlip) reply(f.part === 'led' ? '짧은 다리가 +? 그럼 지금이 맞는 건데… 전에 보니까 긴 다리가 +였던 것 같은데' : '+ 표시가 상관없으면 지금 그대로인데… 부저도 방향이 있지 않았나?');
        else reply('음… 긴 다리가 + 아니었어?');
        renderContext();
        return;
      case 'ask-flip':
        if (circuitBot) fix('flipped'); else reply(partName + '는 네 쪽이야! 네가 뒤집어 줘');
        return;
      case 'ask-gnd':
        if (circuitBot) { botRun(function () { return botSay('어디? 아 진짜 검정 선 끝이 떠 있네!').then(function () { return botFix('gnd-off', false); }); }); }
        else reply('검정 선은 네 쪽이야! 보드 GND에 꽂아 봐');
        return;
      case 'ask-res':
        if (circuitBot) fix('too-dim'); else reply('저항은 네 쪽이야! 빨강-빨강-갈색이 220Ω이야');
        return;
      case 'ask-output':
        if (!circuitBot) { botRun(function () { return botSay('아 INPUT이었네! 불 켜려면 내보내야지').then(function () { return botFix('mode-input', false); }); }); }
        else reply('코드는 네 쪽이야! pinMode 칸을 눌러 봐');
        return;
      case 'ask-level':
        if (!circuitBot) fix('level-low'); else reply('코드는 네 쪽이야!');
        return;
      case 'ask-tone':
        if (!circuitBot) fix('need-tone'); else reply('코드는 네 쪽이야! 명령 칸을 눌러 봐');
        return;
      case 'tell-freq':
        var hz = (data && data.hz) || 262;
        B.asked = null;
        if (!circuitBot && s.cmd === 'tone') { botRun(function () { return botSay(hz + 'Hz? 알겠어').then(function () { return botChange('freq', hz); }).then(function () { return botSay('바꿨어!', 200); }); }); }
        else if (!circuitBot) reply('아직 tone()이 아니라서 주파수를 못 넣어');
        else reply('주파수는 코드 쪽이야! 네가 바꿔 줘');
        renderContext();
        return;
      case 'tell-reading':
        S.meter.told = true;
        botHearReading(data && data.m);
        renderContext();
        return;
      case 'point':
        botHearPoint(data && data.k);
        return;
    }
  }

  function botHearReading(m) {
    if (!m) return;
    var s = S.st;
    if (m.v == null) {
      S.bot.noticed['gnd-off'] = true;
      if (S.botRole === 'circuit') botAsk('어디에도 안 이어졌다고? 내 쪽 선이 빠졌나 봐', 'gnd-off');
      else botReply('어디에도 안 이어졌으면 선이 빠진 거 아냐?');
      return;
    }
    if (m.point === 'pin:' + s.wirePin && m.v === 0 && (hasIssue('pins-differ') || hasIssue('wire-pin'))) {
      botReply('선 꽂힌 데가 0V면 코드가 거기를 안 켜는 거네!');
      if (!S.bot.choiceOpen && hasIssue('pins-differ') && !S.bot.pickN) botRun(function () { return botAskChoice(); });
      return;
    }
    var rd = S.meter.readings || {};
    var front = (m.point === 'leg:p1' || m.point === 'leg:r2') ? m : (rd['leg:p1'] || rd['leg:r2']);
    var back = m.point === 'leg:p2' ? m : rd['leg:p2'];
    if (front && front.v >= 4.9 && s.partFlip && s.gndWire === 'GND' && (m === front || (m === back && back.v === 0))) {
      S.bot.noticed.flipped = true;
      var both = back && back.v === 0 && front.v >= 4.9;
      if (S.botRole === 'circuit') botAsk(both ? '앞 다리는 5V, 뒤 다리는 0V? 전기가 부품에서 막혔다! 다리 방향이 이상한가…' : '부품 앞까지 5V인데 안 켜진다고? 다리 방향이 이상한가…', 'flipped');
      else botReply(both ? '앞은 5V인데 뒤는 0V면 부품에서 막힌 거네! 다리 방향 볼래?' : '앞까지 5V면 부품에서 막힌 거 아냐?');
      return;
    }
    botReply(m.v === 0 ? '0V구나. 거긴 전기가 안 오네' : '오 ' + fmtV(m) + '구나');
  }

  function botHearPoint(k) {
    var s = S.st, f = S.fault, B = S.bot;
    if (!k) return;
    var circuitBot = S.botRole === 'circuit';
    var partName = f.part === 'led' ? 'LED' : '부저';
    var reply = botReply;
    var ownPane = (k.indexOf('chip:') === 0 || k === 'score' || k === 'area:code') ? 'code' : 'circuit';
    if (ownPane !== S.botRole) {
      // 아이가 자기 쪽을 가리켰다: "여기 맞아?"
      var it = f.issues(s).filter(function (i) { return i.target === k || (k === 'chip:modePin' && i.id === 'pins-differ'); })[0];
      reply(it ? '응, 거기 좀 수상해 보여' : '거긴 괜찮아 보여');
      return;
    }
    if (k === 'area:circuit' || k === 'area:code') { reply('어디? 조금만 더 정확히 눌러 줘'); return; }
    if (circuitBot) {
      if (k === 'part' || k.indexOf('leg:p') === 0) {
        B.asked = null;
        if (s.partFlip) botRun(function () { return botSay('여기? 아! 긴 다리가 반대쪽이네. 뒤집을게').then(function () { return botFix('flipped', false); }); });
        else reply(partName + ' 방향은 맞아 보여. 긴 다리가 저항 쪽이야');
        renderContext();
        return;
      }
      if (k.indexOf('pin:') === 0) {
        var pin = k.slice(4);
        if (pin === '5V') { reply('5V는 늘 켜져 있는 핀이라 안 쓸 거야'); return; }
        if (pin === 'GND') { if (s.gndWire !== 'GND') botRun(function () { return botSay('GND? 아 검정 선이 빠져 있었네!').then(function () { return botFix('gnd-off', false); }); }); else reply('검정 선은 GND에 잘 꽂혀 있어'); return; }
        if (pin === s.wirePin) { reply('주황 선은 지금 ' + pin + '에 꽂혀 있어'); return; }
        B.choiceOpen = false; B.offer = null; B.wireBy = 'bot';
        botRun(function () { return botSay(ro(pin) + ' 옮기라고? 알겠어').then(function () { return botChange('wirePin', pin); }).then(function () { return botSay('옮겼어!', 200); }); });
        renderContext();
        return;
      }
      if (k === 'wire-sig') {
        if (hasIssue('wire-pin') && pinsAligned()) { B.choiceOpen = false; B.offer = null; B.wireBy = 'bot'; botRun(function () { return botSay('주황 선? 코드가 ' + s.writePin + '번이니까 ' + ro('D' + s.writePin) + ' 옮길게').then(function () { return botFix('wire-pin', false); }); }); renderContext(); }
        else if (hasIssue('pins-differ')) reply('주황 선은 ' + s.wirePin + '에 있어. 코드 핀이 서로 달라서 어디로 옮길지 모르겠어');
        else reply('주황 선은 ' + s.wirePin + '에 잘 꽂혀 있어');
        return;
      }
      if (k === 'wire-gnd') {
        if (s.gndWire !== 'GND') botRun(function () { return botSay('아 검정 선 끝이 떠 있네!').then(function () { return botFix('gnd-off', false); }); });
        else reply('검정 선은 GND에 잘 꽂혀 있어');
        return;
      }
      if (k === 'res' || k.indexOf('leg:r') === 0) {
        if (s.resistor >= 10000) botRun(function () { return botSay('저항? 갈색-검정-주황이면 10kΩ이네. 너무 크다!').then(function () { return botFix('too-dim', false); }); });
        else reply('저항은 ' + resLabel(s.resistor) + '이야. ' + DL.FAULTS.RES_WORDS[s.resistor]);
        return;
      }
      reply('응 봤어');
      return;
    }
    // 코드 봇
    if (k === 'chip:modePin' || k === 'chip:writePin') {
      if (hasIssue('wire-pin') || hasIssue('pins-differ')) {
        var n = (B.wireBy === 'kid' && B.pickN) ? B.pickN : wireNum();
        B.choiceOpen = false; B.offer = null;
        botRun(function () { return botSay('숫자? 선이 ' + s.wirePin + '에 있으니까 둘 다 ' + ro(String(n)) + ' 맞출게').then(function () { return botAlign(n); }).then(function () { return botSay('맞췄어!', 200); }); });
        renderContext();
      } else reply(s.writePin + '번 맞는 것 같아. 선도 ' + iya(s.wirePin));
      return;
    }
    if (k === 'chip:mode') {
      if (s.mode !== 'OUTPUT') botRun(function () { return botSay('아 INPUT이네! 불 켜려면 OUTPUT이지').then(function () { return botFix('mode-input', false); }); });
      else reply('OUTPUT 맞아');
      return;
    }
    if (k === 'chip:cmd') {
      if (f.part === 'buzzer' && s.cmd !== 'tone') botRun(function () { return botSay('아, 소리는 tone()이지!').then(function () { return botFix('need-tone', false); }); });
      else reply(s.cmd + ' 맞는 것 같아');
      return;
    }
    if (k === 'chip:level') {
      if (s.level !== 'HIGH') botRun(function () { return botSay('LOW면 꺼지지! HIGH로 할게').then(function () { return botFix('level-low', false); }); });
      else reply('HIGH 맞아. 켜는 거');
      return;
    }
    if (k === 'chip:freq' || k === 'score') {
      if (s.cmd === 'tone' && f.score && s.freq !== f.score.hz) {
        if (k === 'score') botRun(function () { return botSay('악보 첫 음이 도구나! 262Hz로 할게').then(function () { return botChange('freq', 262); }).then(function () { return botSay('바꿨어!', 200); }); });
        else botAsk('주파수 몇으로 할까? 악보에 뭐라고 써 있어?', 'freq');
      } else if (k === 'score') reply('도는 262Hz구나. 기억해 둘게');
      else reply('주파수는 지금 ' + iya(String(s.freq)));
      return;
    }
    reply('응 봤어');
  }

  // 자유 채팅을 쉬운 낱말로 알아듣는다
  function botHearText(text) {
    if (S.net) return;
    if (S.kb) { S.kb.bot.hearText(S.ctx, text); return; }
    var t = text.replace(/\s+/g, ' ').trim();
    var circuitBot = S.botRole === 'circuit';
    var num = (t.match(/[2-7]/) || [])[0];
    var reply = botReply;
    if (/고마|땡큐|감사/.test(t)) { reply(pick(['나도 고마워!', '헤헤 같이 하니까 재밌다'])); return; }
    if (/안녕|하이|ㅎㅇ|반가/.test(t)) { reply('안녕! 같이 하자'); return; }
    if (/준비/.test(t)) { if (!S.ready.me) reply('너도 준비 눌러 줘!'); else botOnKidReady(); return; }
    if (/뒤집|거꾸로|반대/.test(t)) { botHear('ask-flip'); return; }
    if (/검정|gnd|그라운드|빠졌|빠진/i.test(t)) { botHear('ask-gnd'); return; }
    if (/output|아웃풋|내보내/i.test(t)) { botHear('ask-output'); return; }
    if (/tone|톤/i.test(t)) { botHear('ask-tone'); return; }
    if (/262|도\s*음|도\s*소리|악보/.test(t)) { botHear('tell-freq', { hz: 262 }); return; }
    if (/high/i.test(t)) { botHear('ask-level'); return; }
    if (/저항|220/.test(t)) { botHear('ask-res'); return; }
    if (/측정|재 ?봐|몇 ?v/i.test(t)) { if (S.meter.holder === 'them') botRun(function () { return botProbeSomething(false); }); else reply('측정기는 너한테 있어! 대 봐'); return; }
    if (S.bot.choiceOpen && num) { botPick(+num); return; }
    if (/(선|옮겨|꽂)/.test(t)) {
      if (circuitBot) { if (num) botHearPoint('pin:D' + num); else botHear('ask-move-wire'); }
      else if (num && +num !== wireNum()) botHear('ask-align', { n: +num });
      else reply('선은 네 쪽이야!');
      return;
    }
    if (num && (/(코드|숫자|번|바꿔|맞춰|핀)/.test(t) || t.length <= 4)) {
      if (!circuitBot) botHear('ask-align', { n: +num });
      else botHearPoint('pin:D' + num);
      return;
    }
    if (/바꿔|고쳐|해 ?줘/.test(t)) {
      var B = S.bot;
      if (B.offer) { acceptOffer(); return; }
      var own = botOwnIssues().filter(function (i) { return B.noticed[i.id] || (S.lastStop && S.lastStop.why === i.id); })[0];
      if (own) { botRun(function () { return botFix(own.id); }); return; }
      reply('뭘 바꿀까? 가리켜 줘!');
      return;
    }
    if (/\?|뭐|어디|어떻게/.test(t)) { botCheck(); return; }
    if (/좋아|오케|ㅇㅋ|응|그래/.test(t)) { botHear('quick-good'); return; }
    if (/잠깐|기다/.test(t)) { botHear('quick-wait'); return; }
    reply(pick(['응응', '오케이!', '알겠어']));
  }

  // "이거 맞아?" — 마지막으로 바꾼 곳을 보고 대답한다
  function botCheck() {
    var s = S.st, f = S.fault;
    var key = S.lastKidKey;
    var reply = botReply;
    var issues = f.issues(s);
    if ((key === 'modePin' || key === 'writePin') && hasIssue('pins-differ')) { reply('위에는 ' + s.modePin + '인데 아래는 ' + iya(String(s.writePin)) + '!'); return; }
    if ((key === 'modePin' || key === 'writePin') && hasIssue('wire-pin')) { reply('코드는 ' + s.writePin + '번으로 맞았는데 선은 ' + iya(s.wirePin)); return; }
    if (key === 'mode' && s.mode === 'INPUT') { reply('INPUT은 받는 거 아냐? 불 켜는 건 내보내는 거고'); return; }
    if (key === 'level' && s.level === 'LOW') { reply('LOW면 꺼지는 거 아냐?'); return; }
    if (key === 'freq' && f.score && s.freq !== f.score.hz) { reply('악보 첫 음은 ' + f.score.note + '라고 써 있는데?'); return; }
    if (key === 'resistor' && s.resistor >= 10000) { reply('10kΩ은 너무 커서 어두울 것 같아'); return; }
    if (key === 'partFlip' && s.partFlip) { reply('긴 다리가 + 아니었나?'); return; }
    if (key === 'wirePin' && hasIssue('wire-pin')) { reply('코드는 ' + s.writePin + '번인데 선은 ' + iya(s.wirePin)); return; }
    if (!issues.length) { reply('응, 다 맞는 것 같아! 준비 누르자'); return; }
    if (S.lastStop && !S.lastStop.pass && hasIssue(S.lastStop.why)) { reply('음… 아직 ' + CELL_NAMES[S.lastStop.stopCell] + ' 쪽이 걸리는 것 같아'); return; }
    if (key && issues.every(function (i) { return i.side !== S.role; })) { reply('응, 그건 맞는 것 같아! 한번 시험해 볼까?'); return; }
    reply('잘 모르겠어. 가상 시험 한번 돌려 볼까?');
  }

  // 힌트는 낮은 단계부터. 가상 시험 바로 뒤엔 앞에 "○○에서 멈췄어."를 붙인다.
  var HINTS = {
    'pins-differ': ['pinMode랑 digitalWrite 숫자가 달라!', function (s) { return 'pinMode는 ' + s.modePin + '인데 digitalWrite는 ' + iya(String(s.writePin)) + '. 둘을 같은 숫자로 맞춰야 해'; }],
    'mode-input': ['코드 쪽 한 번 같이 볼래?', 'pinMode 줄이 좀 수상해. 불 켜는 핀은 뭐라고 쓰더라?', 'INPUT은 받는 거고, 내보내는 건 OUTPUT 아니었나?'],
    'level-low': ['켜는 칸 볼래?', 'LOW면 꺼지는 거 아냐? 켜려면 HIGH!'],
    'need-tone': ['부저는 소리를 어떻게 내더라?', 'digitalWrite는 켜기만 해서 안 떨린대. 소리는 tone()이었던 것 같아'],
    'wrong-note': [function (s) { return '소리 났다! 근데 ' + (NOTE_NAMES[s.freq] || s.freq) + ' 소리야. 악보 첫 음이랑 달라'; }, '악보 카드에 도는 262Hz라고 써 있어'],
    'flipped': [function () { return S.fault.part === 'led' ? 'LED 다리 긴 쪽이 어디였지?' : '부저 + 다리가 어느 쪽이었지?'; }, '긴 다리가 +라서 저항 쪽으로 가야 하는 것 같아'],
    'gnd-off': ['선 다 꽂혀 있어?', function () { return S.fault.part === 'led' ? 'LED 짧은 다리 쪽 검정 선이 어디에도 안 꽂혀 있는 것 같아' : '검정 선이 어디에도 안 꽂혀 있는 것 같아'; }, '검정 선 끝을 보드 GND에 꽂으면 될 것 같아'],
    'too-dim': ['너무 어두워! 저항이 너무 큰가?', '저항 띠가 갈색-검정-주황이면 10kΩ이야. 220Ω은 빨강-빨강-갈색!'],
    'too-quiet': ['소리가 너무 작아! 저항이 너무 큰가?', '저항 띠가 갈색-검정-주황이면 10kΩ이야. 너무 커!'],
    'wire-pin': [function (s) { return '코드는 ' + s.writePin + '번인데 선은 ' + s.wirePin + '에 꽂혀 있어'; }, function (s) { return '코드를 ' + ro(String(+s.wirePin.slice(1))) + ' 바꾸거나, 선을 ' + ro('D' + s.writePin) + ' 옮기면 될 것 같아'; }]
  };
  var QUESTIONS = {
    'flipped': function () { return S.fault.part === 'led' ? '어? LED 다리 긴 쪽이 어디였지?' : '어? 부저 + 다리가 어느 쪽이었지?'; },
    'gnd-off': '연결에서 멈췄네. 내 쪽 선 중에 뭐가 빠졌나?',
    'too-dim': '출력까지 왔는데 너무 어둡다… 저항을 뭘로 해야 하지?',
    'too-quiet': '소리가 너무 작아… 저항이 너무 큰가?',
    'mode-input': '코드에서 멈췄네? 내 코드 어디가 틀렸지…',
    'pins-differ': function (s) { return '코드에서 멈췄어. pinMode는 ' + s.modePin + ', digitalWrite는 ' + s.writePin + '… 뭐로 맞추지? 선은 어디 꽂혀 있어?'; },
    'level-low': '코드에서 멈췄어. 켜는 게 HIGH였나 LOW였나?',
    'need-tone': '코드에서 멈췄어. 부저 소리 내는 명령이 뭐였더라?',
    'wrong-note': function () { return '소리 났다! 근데 ' + (NOTE_NAMES[S.st.freq] || S.st.freq) + ' 소리야. 몇 Hz로 하지?'; }
  };

  function lineOf(x) { return typeof x === 'function' ? x(S.st) : x; }

  // 아이 쪽 고장 힌트: 한 단계씩 (고쳐 주지는 않는다)
  function botHint(asked, id, prefix) {
    var stop = S.lastStop;
    var why = id || (stop && !stop.pass && hasIssue(stop.why) ? stop.why : null);
    if (!why) {
      if (asked) botReply('음… 가상 시험 한번 더 돌려 보자. 어디서 멈추는지 보면 알 것 같아');
      return;
    }
    var list = HINTS[why] || [];
    if (!list.length) return;
    var B = S.bot;
    var lv = B.hint[why] || 0;
    B.lastHintAt = clock();
    if (lv >= list.length) { if (asked) botReply(lineOf(list[list.length - 1])); return; }
    B.hint[why] = lv + 1;
    var text = lineOf(list[lv]);
    if (prefix && why !== 'wrong-note') text = prefix + text;
    if (S.fault.practice && lv === 0 && S.role === 'circuit') text = '거의 다 왔어! ' + text;
    botReply(text);
    var it = S.fault.issues(S.st).filter(function (i) { return i.id === why; })[0];
    if (it) nativeMood('curious', it.target, 5000);
  }

  function botOnTest(result) {
    if (S.net) return;
    if (S.kb) { S.kb.bot.onTest(S.ctx, result); return; }
    var B = S.bot, s = S.st;
    var it = S.fault.issues(s).filter(function (i) { return i.id === result.why; })[0];
    if (!it) return;
    B.lastSelf = clock();
    if (result.why === 'wire-pin') {
      // 둘 중 누가 맞춰도 되는 고장: 짝이 할 수 있으면 "내가 할까?" 하고 묻는다
      var w = wireNum(), n = s.writePin;
      if (S.botRole === 'circuit') makeOffer('wire-pin', '연결에서 멈췄어. ' + lineOf(HINTS['wire-pin'][0]) + '. 내가 선을 ' + ro('D' + n) + ' 옮길까?', '응, 선 ' + ro('D' + n) + ' 옮겨 줘');
      else makeOffer('wire-pin', '연결에서 멈췄어. 선은 ' + s.wirePin + '인데 코드는 ' + iya(String(n)) + '. 코드를 ' + ro(String(w)) + ' 바꿀까?', '응, ' + ro(String(w)) + ' 맞춰 줘');
      return;
    }
    if (it.side === S.botRole) {
      B.noticed[result.why] = true;
      botRun(function () {
        return wait(300).then(function () {
          if (result.target) { var c = centerOf(result.target); if (c) ring(c, 'them'); }
          return botSay(lineOf(QUESTIONS[result.why]) || '어 내 쪽인가? 잠깐 볼게', 400);
        }).then(function () {
          if (result.why === 'pins-differ') openChoice();
          else { B.asked = result.why; renderContext(); }
        });
      });
      return;
    }
    // 아이 쪽에서 멈췄다: 1단계 힌트
    B.hint[result.why] = 0;
    B.noticed[result.why] = true;
    later(900, function () { botHint(false, result.why, CELL_NAMES[result.stopCell] + '에서 멈췄어. '); });
  }

  function botOnKidReady() {
    if (S.net) return;
    if (S.ready.them) return;
    botRun(function () {
      return wait(rand(700, 1300)).then(function () {
        if (!S || !S.ready.me || S.ready.them || S.testing) return;
        S.ready.them = true;
        renderReady();
        if (Math.random() < 0.6) return botSay(pick(['나도 준비!', '준비됐어', '좋아, 준비!']), 100);
      });
    });
  }

  // 아이가 판을 바꾼 걸 본다 (같은 판을 둘이 보니까)
  function botSawKidChange(key) {
    if (S.net) return;
    if (S.kb) { S.kb.bot.sawKidChange(S.ctx, key); return; }
    var B = S.bot, s = S.st;
    // 코드 담당 아이가 pinMode·digitalWrite를 같은 핀으로 맞췄다
    if (S.role === 'code' && (key === 'modePin' || key === 'writePin') && pinsAligned() && B.alignedSeen !== s.writePin) {
      var n = s.writePin;
      B.alignedSeen = n;
      B.choiceOpen = false;
      if (n === wireNum()) {
        botReply(B.pickN === n || !B.pickN ? 'D' + n + ' 맞췄다! 선도 ' + iya(s.wirePin) : ro(String(n)) + ' 맞췄구나! 선은 그대로 둘게');
      } else if (S.botRole === 'circuit') {
        B.wireBy = 'bot';
        botRun(function () {
          return botSay(ro(String(n)) + ' 맞췄네? 그럼 선을 ' + ro('D' + n) + ' 옮길게', 300)
            .then(function () { return botChange('wirePin', 'D' + n); })
            .then(function () { return botSay('옮겼어!', 200); });
        });
      }
      renderContext();
      return;
    }
    // 회로 담당 아이가 선을 옮겼다: "선은 지금 어디 꽂혀 있어?"의 대답
    if (S.role === 'circuit' && key === 'wirePin' && S.botRole === 'code') {
      var x = wireNum();
      if (hasIssue('pins-differ') || (hasIssue('wire-pin') && B.wireBy === 'kid')) {
        B.choiceOpen = false; B.pickN = x; B.wireBy = 'none';
        botRun(function () {
          return botSay(ro('D' + x) + ' 옮겼구나! 코드도 둘 다 ' + ro(String(x)) + ' 맞출게', 300)
            .then(function () { return botAlign(x); })
            .then(function () { return botSay('맞췄어!', 200); });
        });
        renderContext();
        return;
      }
      if (hasIssue('wire-pin')) { makeOffer('wire-pin', '어? 선이 ' + s.wirePin + '로 갔네. 코드도 ' + ro(String(x)) + ' 바꿀까?', '응, ' + ro(String(x)) + ' 맞춰 줘'); return; }
    }
    // 아이가 자기 쪽 고장을 고쳤으면 가끔 반가워한다
    if (S.lastStop && S.lastStop.why && !hasIssue(S.lastStop.why) && B.cheeredFor !== S.lastStop.why && sideOf(S.lastStop.why) !== S.botRole) {
      B.cheeredFor = S.lastStop.why;
      if (Math.random() < 0.75) botReply(pick(['오 그거다!', '좋아 좋아', '오, 이번엔 될 것 같아']));
    }
  }

  function botTick() {
    if (S.net) return;
    if (S.kb) { S.kb.bot.tick(S.ctx); return; }
    var B = S.bot;
    var t = clock();
    if (!B.introDone || B.busy || S.testing || S.solved) return;
    var idle = t - S.lastKid;
    // 커서가 가만있지 않게
    if (t - B.lastDrift > 3600) { B.lastDrift = t; cursorDrift(); }
    if (t < B.pausedUntil) return;

    // 25초 규칙: 아무 일이 없으면 자기 쪽만 스스로 고친다
    if (idle > IDLE_SELF_MS && t - B.lastSelf > IDLE_SELF_MS) {
      B.lastSelf = t;
      var own = botOwnIssues().filter(function (i) { return B.noticed[i.id] || (S.lastStop && S.lastStop.why === i.id); })[0];
      if (own) {
        B.choiceOpen = false; B.offer = null;
        if (own.id === 'wire-pin' || own.id === 'pins-differ') B.wireBy = S.botRole === 'circuit' ? 'bot' : 'none';
        var intro = (own.id === 'wire-pin' || own.id === 'pins-differ')
          ? (S.botRole === 'code' ? '대답이 없어서 선 따라 ' + ro(String(wireNum())) + ' 맞출게!' : '대답이 없어서 내가 선 옮길게!')
          : '한참 조용하네… 내 쪽 다시 볼게';
        botRun(function () { return botSay(intro).then(function () { return botFix(own.id, false); }); });
        renderContext();
        return;
      }
      // 아이 쪽에 알고 있는 고장이 남아 있으면 한 단계 더 알려 준다
      var kidSide = S.fault.issues(S.st).filter(function (i) { return i.side === S.role && (B.noticed[i.id] || (S.lastStop && S.lastStop.why === i.id)); })[0];
      if (kidSide && (B.hint[kidSide.id] || 0) < (HINTS[kidSide.id] || []).length) { botHint(false, kidSide.id); return; }
      if (!S.ready.them) {
        botRun(function () {
          return botSay(S.attempts ? '한 번 더 돌려 볼까? 난 준비할게' : '준비 누르고 가상 시험 한번 돌려 볼까? 어디서 멈추는지 보자').then(function () {
            if (S && !S.testing) { S.ready.them = true; renderReady(); }
          });
        });
        return;
      }
    }
    // 아이 쪽에서 막혔으면 한 단계씩 더 알려 준다
    var stop = S.lastStop;
    if (stop && !stop.pass && hasIssue(stop.why) && sideOf(stop.why) === S.role && idle > HINT_GAP_MS && t - B.lastHintAt > HINT_GAP_MS) {
      botHint(false);
      return;
    }
    // 가끔 측정기를 대 본다
    if (S.meter.holder === 'them' && idle > 7000 && t - B.lastProbe > 16000) {
      B.lastProbe = t;
      botRun(function () { return botProbeSomething(true).then(function () { cursorHome(); }); });
    }
  }

  /* ───────────────────────── 아이콘 ───────────────────────── */
  function machineIcon(m) {
    if (m === 'coaster') return '<svg viewBox="0 0 40 40" width="40" height="40"><path d="M4 30c6 0 7-16 14-16s6 10 10 10 5-8 8-8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M4 34h32" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".5"/><path d="M10 34v-8M18 34V16M28 34v-9" stroke="currentColor" stroke-width="1.6" opacity=".5"/><circle cx="31" cy="12" r="3.2" fill="var(--light)"/></svg>';
    if (m === 'harmonia') return '<svg viewBox="0 0 40 40" width="40" height="40"><circle cx="17" cy="22" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="17" cy="22" r="2.6" fill="currentColor"/><path d="M17 10.5v-3M17 36.5v-3M5.5 22h-3M31.5 22h-3M8.9 13.9l-2-2M27.1 32.1l-2-2M8.9 30.1l-2 2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M31 6v13" stroke="currentColor" stroke-width="2"/><ellipse cx="28.4" cy="19.5" rx="3.4" ry="2.6" fill="var(--light)"/></svg>';
    return '<svg viewBox="0 0 40 40" width="40" height="40"><circle cx="20" cy="18" r="12.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M20 5.5v25M7.5 18h25M11.2 9.2l17.6 17.6M28.8 9.2 11.2 26.8" stroke="currentColor" stroke-width="1.2" opacity=".55"/><circle cx="20" cy="18" r="2.6" fill="currentColor"/><path d="M14 36l6-12 6 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="5.5" r="2.6" fill="currentColor"/><circle cx="32.5" cy="18" r="2.6" fill="currentColor"/><circle cx="7.5" cy="18" r="2.6" fill="currentColor"/><circle cx="28.8" cy="26.8" r="3.2" fill="var(--light)"/></svg>';
  }

  /* 서버 판: 서버가 보낸 것으로만 그린다 */
  function netWire() {
    var n = S.net;
    var target = function (key) { return S.kb ? S.kb.targetOf(key) : ({ wirePin: 'wire-sig', gndWire: 'wire-gnd', partFlip: 'part', resistor: 'res' }[key] || 'chip:' + key); };
    n.on('board:patch', function (p) {
      var by = p.by === S.role ? 'me' : 'them';
      if (S.testing) { (S.pending = S.pending || []).push(p); return; }   // 시험 연출 중에 온 바뀜은 끝난 뒤에
      applyChange(p.key, p.value, by);
      if (by === 'them') { S.lastMate = clock(); cursorTo(target(p.key)); }
    });
    n.on('board:ready', function (p) {
      S.ready.me = !!p.ready[S.role];
      S.ready.them = !!p.ready[S.botRole];
      S.readyReset = false;
      renderReady();
    });
    n.on('board:result', function (p) { playTest(p.result, p.round, p.line, p.solved); });
    n.on('meter:reading', function (p) { applyReading(p.by === S.role ? 'me' : 'them', p.point, p.m); });
    n.on('meter:holder', function (p) {
      S.meter.holder = p.holder === S.role ? 'me' : 'them';
      S.meter.probe = false; S.meter.asked = false;
      hideLead(); renderMeter();
    });
    n.on('meter:asked', function () { circuitHint(ga(S.partner.name) + ' 측정기를 달래요 · 측정기 넘기기를 눌러요'); });
    n.on('point', function (p) {
      var c = p.k && p.k.indexOf('area:') !== 0 ? centerOf(p.k) : null;
      if (!c && p.k) { var pane = p.k === 'area:circuit' ? S.el.circuitPane : p.k === 'area:code' ? S.el.codePane : null; c = pane ? elCenter(pane) : null; }
      if (c) ring(c, 'them');
    });
    n.on('partner:left', function (p) {
      S.alone = true;
      S.canSolo = !!S.fault.practice;
      S.meter.holder = 'me';
      setMate({ id: 'empty', name: '빈자리' });
      S.el.cursor.classList.remove('is-on');
      renderReady(); renderMeter();
      emit('chat:post', { from: 'system', text: ga(p.name) + ' 자리에서 일어났어요. 빈자리에 다른 친구가 오면 이어서 같이 고쳐요', kind: 'system' });
    });
    n.on('partner:joined', function (p) {
      S.alone = false;
      setMate(p.partner);
      cursorHome(true);
      renderReady();
      emit('chat:post', { from: 'system', text: ga(p.partner.name) + ' 빈자리에 앉았어요. 같이 고쳐요!', kind: 'system' });
    });
    S.offs.push(function () { n.close(); });
  }
  function setMate(p) {
    S.partner = { id: p.id, name: p.name, color: p.color || S.partner.color };
    S.el.panel.style.setProperty('--mate', S.partner.color);
    $$('.rp-person.is-mate .rp-person-name, .rp-cursor-name', S.el.panel).forEach(function (n) { n.textContent = S.partner.name; });
    $$('.rp-pane-tag.is-theirs > span:not(.rp-lock)', S.el.panel).forEach(function (n) { n.textContent = S.partner.name + ' 담당'; });
  }

  /* kitboard.js 에 넘기는 판 도구 묶음. S 는 늘 지금 판 */
  function kitCtx() {
    return {
      get S() { return S; },
      h: h, sv: sv, $: $, $$: $$, rm: rm, clock: clock, rand: rand, pick: pick, later: later, wait: wait, emit: emit, sound: sound,
      ro: ro, eun: eun, iya: iya,
      lockBadge: lockBadge, change: change, circuitHint: circuitHint, closePop: closePop, openChipPop: openChipPop,
      measureBy: measureBy, ring: ring, centerOf: centerOf,
      renderContext: renderContext, renderMeter: renderMeter, renderReady: renderReady,
      cursorTo: cursorTo, cursorPress: cursorPress, cursorHome: cursorHome, cursorDrift: cursorDrift,
      botRun: botRun, botSay: botSay, botSayNow: botSayNow, botReply: botReply, botChange: botChange, botProbe: botProbe,
      nativeMood: nativeMood, sayMine: sayMine,
      IDLE_SELF_MS: IDLE_SELF_MS, HINT_GAP_MS: HINT_GAP_MS, CELL_NAMES: CELL_NAMES
    };
  }

  DL.Repair = { open: open, close: close, isOpen: isOpen };
})();
