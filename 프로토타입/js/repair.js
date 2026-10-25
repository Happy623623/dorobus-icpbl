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
  G.apins = { A0: 146, A1: 168 };
  G.aSlotX = 32;
  G.sensX = (G.col(10) + G.col(11)) / 2;   // 센서 다리 두 개가 10·11열에 꽂힌다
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
    if (m.text) return m.text;
    if (m.v == null) return '—';
    return (m.wave ? '≈' : '') + m.v.toFixed(1) + 'V';
  }
  function resLabel(v) { return v >= 1000 ? (v / 1000) + 'kΩ' : v + 'Ω'; }

  /* ───────────────────────── 키트 (SPEC 13-1-1) ─────────────────────────
     led·buzzer = 옛 키트(판정·짝 봇 대본 그대로). light·ir·sonar = 새 키트(짝 봇은 f.issues()의 side·target으로 일반 처리). */
  var LEGACY_KITS = { led: 1, buzzer: 1 };
  var OUT_KEYS = ['ledPin', 'buzzerPin', 'wirePin'];
  var KEY_NAMES = {
    wirePin: '주황 선', ledPin: '주황 선', buzzerPin: '주황 선', sensorPin: '파랑 선', gndWire: '검정 선', partFlip: '부품 방향', resistor: '저항',
    modePin: '핀 모드 번호', mode: '핀 모드', cmd: '명령', writePin: '핀 번호', level: '켜기 끄기', freq: '음',
    readPin: '읽는 핀', cmp: '비교', threshold: '기준 값', outPin: '내보내는 핀', onAct: '맞을 때 할 일', offAct: '아닐 때 할 일',
    when: '감지 조건', dist: '거리', note: '음'
  };
  var SENSOR_NAMES = { light: '조도센서', ir: '적외선 센서', sonar: '초음파 센서' };
  function eul(w) { return w + (tail(w).has ? '을' : '를'); }
  function newKit() { return !!(S && S.fault.kit && !LEGACY_KITS[S.fault.kit]); }

  // 칩에 보이는 글: faults.js의 f.chipText가 있으면 그것, 없으면 옛 키트용 근사
  function chipText(key, v) {
    var f = S && S.fault;
    if (f && typeof f.chipText === 'function') {
      try { var t = f.chipText(key, v); if (t != null && t !== '') return String(t); } catch (e) { /* 아래 근사로 */ }
    }
    if (v == null) return '—';
    if (key === 'freq' || key === 'note') return NOTE_NAMES[v] ? NOTE_NAMES[v] + '(' + v + ')' : v + 'Hz';
    if (key === 'outPin' || (key === 'readPin' && typeof v === 'number')) return 'D' + v;
    if (key === 'cmp') return v === '<' ? '보다 작으면' : v === '>' ? '보다 크면' : String(v);
    if (key === 'dist') return v + 'cm';
    return String(v);
  }

  // 회로판에 그릴 부품: f.circuitParts()가 있으면 그것, 없으면 f.part로
  function partsOf(f) {
    var list = null;
    if (typeof f.circuitParts === 'function') { try { list = f.circuitParts(); } catch (e) { list = null; } }
    if (!Array.isArray(list) || !list.length) list = ['board', 'breadboard', 'resistor', f.part === 'buzzer' ? 'buzzer' : 'led'];
    var sensor = null;
    list.forEach(function (p) { if (String(p).indexOf('sensor:') === 0) sensor = String(p).slice(7); });
    var out = list.indexOf('buzzer') >= 0 ? 'buzzer' : list.indexOf('led') >= 0 ? 'led' : (f.part === 'buzzer' ? 'buzzer' : 'led');
    return { res: list.indexOf('resistor') >= 0, out: out, sensor: SENSOR_NAMES[sensor] ? sensor : null, list: list };
  }
  function outKeyOf(st) {
    for (var i = 0; i < OUT_KEYS.length; i++) if (Object.prototype.hasOwnProperty.call(st, OUT_KEYS[i])) return OUT_KEYS[i];
    return 'wirePin';
  }
  function scoreOf(f) {
    if (f.score) return f.score;
    var n = f.scene && f.scene.note;
    return n ? { note: NOTE_NAMES[n] || '', hz: n } : null;
  }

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
    var fault = F && ((F.get && F.get(opts.faultId)) || F[opts.faultId] ||
      (typeof F.list === 'function' ? (F.list() || []).filter(function (x) { return x && x.id === opts.faultId; })[0] : null));
    if (!fault) { console.warn('[Repair] 모르는 고장:', opts.faultId); return false; }
    var root = document.getElementById('repair-root');
    if (!root) { console.warn('[Repair] #repair-root 없음'); return false; }

    var role = opts.role === 'circuit' ? 'circuit' : 'code';
    var pIn = opts.partner || { id: 'minseo', name: '민서' };
    var friend = (DL.data && typeof DL.data.friendById === 'function' && pIn.id) ? DL.data.friendById(pIn.id) : null;
    var player = (DL.state && DL.state.player) || {};
    var learned = Array.isArray(player.learned) ? player.learned : [];
    var conceptId = fault.concept && fault.concept.id;
    var parts = partsOf(fault);
    var st0 = fault.fresh();
    // 진짜 짝(서버 판): 판 상태 · 버전은 서버가 주인. 이어 하기면 앞사람이 고친 값이 들어 있다
    var net = opts.boardId ? { boardId: opts.boardId, version: typeof opts.version === 'number' ? opts.version : 0, practice: !!opts.practice } : null;
    if (net && opts.state && typeof opts.state === 'object') st0 = JSON.parse(JSON.stringify(opts.state));
    if (net) net.server = JSON.parse(JSON.stringify(st0));

    S = {
      fault: fault,
      parts: parts,
      part: parts.out,
      outKey: outKeyOf(st0),
      wireSel: 'sig',
      review: !!(conceptId && learned.indexOf(conceptId) >= 0),
      showCard: !!(conceptId && fault.concept.card && learned.indexOf(conceptId) < 0),
      role: role,
      botRole: role === 'circuit' ? 'code' : 'circuit',
      partner: { id: pIn.id || 'partner', name: pIn.name || '짝', color: pIn.color || (friend && friend.color) || FRIEND_COLORS[pIn.name] || '#F7A8B8' },
      me: { name: player.name || '지안', color: player.color || '#7CC79A' },
      st: st0,
      attempts: 0,
      rounds: [],
      ready: { me: false, them: false },
      meter: { holder: net ? 'me' : 'them', probe: false, last: null, lastBy: null, told: false },
      net: net,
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
    var tick = setInterval(function () { if (S && !S.net) botTick(); }, 1000);
    S.offs.push(function () { clearInterval(tick); });

    requestAnimationFrame(function () {
      if (!S) return;
      S.el.panel.classList.add('is-in');
      cursorHome(true);
      if (S.el.card) { var ok = $('.rp-card-ok', S.el.card); if (ok) ok.focus({ preventScroll: true }); }
    });
    if (S.el.card) later(30000, function () { closeCard(); });   // 13-2-4: 30초 뒤 저절로 닫힌다
    if (S.net) netAttach();
    else botIntro();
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
    S = null;
    var root = document.getElementById('repair-root');
    if (root) { root.hidden = true; root.innerHTML = ''; }
    emit('repair:closed', { faultId: faultId, solved: solved });
  }

  function isOpen() { return !!S; }

  /* ───────────────────────── 그리기: 뼈대 ───────────────────────── */
  function build(root) {
    var f = S.fault, el = S.el;
    var panel = el.panel = h('section', {
      class: 'rp', 'data-role': S.role, 'data-fault': f.id, 'data-part': S.part,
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
      h('span', { class: 'rp-person-role', text: ROLE_NAMES[S.botRole] }),
      h('span', { class: 'rp-typing', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
    // 환경 띠(13-2-3) · 개념 · 복습(13-2-4)
    var tags = h('span', { class: 'rp-tags' });
    if (f.scene && f.scene.label) tags.appendChild(h('span', { class: 'rp-tag is-scene' }, h('i', { 'aria-hidden': 'true', html: sceneIcon(f.scene) }), h('span', { text: f.scene.label })));
    if (f.concept && f.concept.name) tags.appendChild(h('span', { class: 'rp-tag is-concept', text: f.concept.name + (f.level ? ' · 레벨 ' + f.level : '') }));
    if (S.review) tags.appendChild(h('span', { class: 'rp-tag is-review', text: '복습' }));
    var top = h('header', { class: 'rp-top' },
      h('div', { class: 'rp-mach', 'aria-hidden': 'true', html: machineIcon(f.machine) }),
      h('div', { class: 'rp-titles' },
        h('h2', { class: 'rp-title' }, h('span', { text: f.title }), stars),
        tags.childNodes.length ? tags : null,
        h('p', { class: 'rp-cause', text: f.cause })),
      h('div', { class: 'rp-round', 'aria-live': 'polite' }, h('span', { text: '가상 시험' }), el.round, h('span', { text: '회차' })),
      h('div', { class: 'rp-people' },
        h('span', { class: 'rp-person is-me' }, h('i', { class: 'rp-dot', 'aria-hidden': 'true' }),
          h('span', { class: 'rp-person-name', text: '나' }), h('span', { class: 'rp-person-role', text: ROLE_NAMES[S.role] })),
        el.mateChip),
      h('button', { class: 'rp-leave', type: 'button', onclick: function () { close(); } }, '일어나기'));

    // 가운데 판
    var stage = el.stage = h('div', { class: 'rp-stage' });
    el.circuitPane = buildCircuitPane();
    el.codePane = buildCodePane();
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
    if (S.showCard) { el.card = buildCard(); stage.appendChild(el.card); }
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
    el.testBtn = h('button', { class: 'rp-test', type: 'button', disabled: true, onclick: function () { runTest(); } }, h('span', { text: '가상 시험' }));   // 클릭 이벤트가 서버 결과(srv)로 들어가면 늘 '멈춤'이 된다
    el.goHint = h('p', { class: 'rp-go-hint', 'aria-live': 'polite' });
    var bar = h('div', { class: 'rp-bar' },
      h('div', { class: 'rp-signal', role: 'group', 'aria-label': '확인 신호' },
        h('div', { class: 'rp-signal-head' }, h('span', { class: 'rp-signal-title', text: '확인 신호' }), el.signalLabel),
        lamps),
      h('div', { class: 'rp-go' },
        h('div', { class: 'rp-go-row' }, el.readyBtn, el.pready, el.testBtn),
        el.goHint));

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
  }

  /* ───────────────────────── 개념 카드 (13-2-4: 처음 배우는 아이용) ───────────────────────── */
  function buildCard() {
    var f = S.fault, c = f.concept.card || {};
    var lv = f.level | 0;
    var kicker = (f.concept.name || '') + (f.concept.dimc ? ' · ' + f.concept.dimc : '');
    var card = h('div', { class: 'rp-card', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'rp-card-t' },
      h('div', { class: 'rp-card-pic', 'aria-hidden': 'true', html: picSvg(c.pic || S.parts.sensor || S.part) }),
      h('div', { class: 'rp-card-body' },
        kicker ? h('span', { class: 'rp-card-kicker', text: kicker }) : null,
        h('h3', { class: 'rp-card-t', id: 'rp-card-t', text: c.title || f.concept.name || '' }),
        c.line ? h('p', { class: 'rp-card-line', text: c.line }) : null,
        lv ? h('p', { class: 'rp-card-when' }, h('span', { text: '수업에서 배우는 날' }), h('b', { text: '레벨 ' + lv })) : null,
        h('div', { class: 'rp-card-foot' },
          h('button', { class: 'rp-card-ok', type: 'button', onclick: function () { closeCard(); } }, '알겠어요'),
          h('span', { class: 'rp-card-note', text: '틀려도 괜찮아요. 시험하면서 알게 돼요' }))),
      h('span', { class: 'rp-card-timer', 'aria-hidden': 'true' }, h('i')));
    return h('div', { class: 'rp-card-wrap' }, card);
  }
  function closeCard() {
    if (!S || !S.el.card) return;
    var node = S.el.card;
    S.el.card = null;
    node.classList.add('is-out');
    setTimeout(function () { node.remove(); }, rm() ? 0 : 280);
    S.lastKid = clock();
    emit('repair:card-seen', { conceptId: S.fault.concept && S.fault.concept.id });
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
    el.halo = sv('circle', { class: 'rp-halo', cx: S.part === 'led' ? 379 : 390, cy: S.part === 'led' ? 74 : 80, r: 74, fill: 'url(#rpHalo)' }, svg);
    if (S.parts.res) drawResistor(svg);
    if (S.part === 'led') drawLed(svg); else drawBuzzer(svg);
    if (S.parts.sensor) drawSensor(svg);
    drawWires();

    // 측정 지점 (측정기를 들었을 때만 보인다)
    var probes = sv('g', { class: 'rp-probes' }, svg);
    var p2x = S.part === 'led' ? G.col(6) : G.col(7);
    var pts = [['leg:p1', G.col(5), 124], ['leg:p2', p2x, 124]];
    if (S.parts.res) pts = [['leg:r1', G.r1.x + 10, G.r1.y], ['leg:r2', G.r2.x - 10, G.r2.y]].concat(pts);
    if (S.parts.sensor) pts = pts.concat([['leg:s1', G.col(10), 124], ['leg:s2', G.col(11), 124]]);
    pts.forEach(function (p) {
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
    // 아날로그 핀 A0·A1 (보드 왼쪽, 13-2-2) — 조도센서 선이 꽂히는 곳
    sv('rect', { x: 20, y: 134, width: 24, height: 46, rx: 3, fill: '#191D27' }, g);
    Object.keys(G.apins).forEach(function (name) {
      var y = G.apins[name];
      var pg = sv('g', { class: 'rp-pin is-analog', 'data-k': 'pin:' + name, 'data-probe': 'pin:' + name, tabindex: '0', role: 'button', 'aria-label': name + ' 핀' }, pinsG);
      sv('rect', { x: 16, y: y - 11, width: 54, height: 22, rx: 6, class: 'rp-pin-hit' }, pg);
      sv('rect', { x: G.aSlotX - 5, y: y - 5, width: 10, height: 10, rx: 1.5, class: 'rp-pin-slot' }, pg);
      sv('text', { x: 49, y: y + 4, class: 'rp-pin-label', text: name }, pg);
      sv('circle', { cx: G.aSlotX, cy: y, r: 1, class: 'rp-anchor', 'data-a': 'pin:' + name }, pg);
    });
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

  /* 센서 (13-2-2) — 다리 끝이 (±11, 0). 판에선 10·11열 a줄에, 카드에선 그림으로 같은 모양을 쓴다 */
  function sensorMarkup(kind) {
    if (kind === 'light') return '' +
      '<path class="rp-leg" d="M-5 -49 L-11 -24 V0"/><path class="rp-leg" d="M5 -49 L11 -24 V0"/>' +
      '<g class="rp-sens-rays" stroke="#F2C230" stroke-width="2.2" stroke-linecap="round">' +
      '<path d="M0 -86 V-93"/><path d="M-18 -79 L-23 -84"/><path d="M18 -79 L23 -84"/><path d="M-24 -62 H-31"/><path d="M24 -62 H31"/></g>' +
      '<circle cx="0" cy="-62" r="15.5" fill="#F4E6BF" stroke="#C9A86A" stroke-width="1.4"/>' +
      '<path d="M-9 -69 H8 V-64.5 H-8 V-60 H8 V-55.5 H-6" fill="none" stroke="#B5482B" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<ellipse cx="-6.5" cy="-71" rx="4.2" ry="2.4" fill="#fff" opacity=".6"/>' +
      '<text x="20" y="-40" class="rp-sens-tag">빛</text>';
    if (kind === 'ir') return '' +
      '<path class="rp-leg" d="M-11 -40 V0"/><path class="rp-leg" d="M11 -40 V0"/>' +
      '<rect x="-31" y="-80" width="62" height="42" rx="5" fill="#26324E"/>' +
      '<rect x="-31" y="-80" width="62" height="5" rx="2.5" fill="#fff" opacity=".1"/>' +
      '<rect x="-24" y="-101" width="19" height="25" rx="3.5" fill="#1A1C24"/>' +
      '<rect x="5" y="-101" width="19" height="25" rx="3.5" fill="#0B0C10"/>' +
      '<rect x="-21" y="-98" width="5" height="10" rx="2.2" fill="#fff" opacity=".24"/>' +
      '<rect x="8" y="-98" width="5" height="10" rx="2.2" fill="#fff" opacity=".2"/>' +
      '<circle cx="22" cy="-47" r="2.6" fill="#7CE38E"/>' +
      '<text x="-24" y="-46" class="rp-sens-silk">적외선</text>';
    if (kind === 'sonar') return '' +
      '<path class="rp-leg" d="M-11 -40 V0"/><path class="rp-leg" d="M11 -40 V0"/>' +
      '<rect x="-45" y="-84" width="90" height="46" rx="5" fill="#2F66C8"/>' +
      [-22, 22].map(function (x) {
        return '<circle cx="' + x + '" cy="-61" r="17.5" fill="#D5DAE2" stroke="#9AA3B2" stroke-width="1.4"/>' +
          '<circle cx="' + x + '" cy="-61" r="11.5" fill="#2A2F3A"/>' +
          '<circle cx="' + x + '" cy="-61" r="7" fill="none" stroke="#454C5B" stroke-width="1.2"/>' +
          '<ellipse cx="' + (x - 7) + '" cy="-69" rx="4" ry="2.4" fill="#fff" opacity=".7"/>';
      }).join('') +
      '<text x="0" y="-41.5" text-anchor="middle" class="rp-sens-silk">초음파</text>';
    return '';
  }
  function picSvg(kind) {
    var body = sensorMarkup(kind);
    if (kind === 'led') body = '<path class="rp-leg" d="M-6 -40 V-28 L-12 -20 V0"/><path class="rp-leg" d="M6 -40 V0"/>' +
      '<path d="M-15 -40 V-76 A15 15 0 0 1 15 -76 V-40 Z" fill="#FFC24B"/><path d="M-18 -44 H18 V-37 H-18 Z" fill="#E39B12"/>' +
      '<ellipse cx="-7" cy="-74" rx="3.2" ry="8" fill="#fff" opacity=".7"/>';
    if (kind === 'buzzer') body = '<path class="rp-leg" d="M-8 -40 V0"/><path class="rp-leg" d="M8 -40 V0"/>' +
      '<rect x="-25" y="-78" width="50" height="38" rx="4" fill="#22262F"/><ellipse cx="0" cy="-78" rx="25" ry="7.5" fill="#3B4150"/>' +
      '<ellipse cx="0" cy="-78" rx="4" ry="1.6" fill="#0C0E13"/><path d="M33 -92 q9 16 0 32 M42 -98 q12 22 0 44" fill="none" stroke="#5FD0FF" stroke-width="2.4" stroke-linecap="round"/>';
    return '<svg viewBox="-56 -112 112 122" width="112" height="122"><ellipse cx="0" cy="2" rx="40" ry="6" fill="#1C2440" opacity=".08"/>' + body + '</svg>';
  }
  function sceneIcon(sc) {
    if (sc.light != null) return sc.light < 400
      ? '<svg viewBox="0 0 14 14" width="13" height="13"><path d="M9.6 1.6A5.6 5.6 0 1 0 12.4 9 4.6 4.6 0 0 1 9.6 1.6z" fill="currentColor"/></svg>'
      : '<svg viewBox="0 0 14 14" width="13" height="13"><circle cx="7" cy="7" r="3.2" fill="currentColor"/><path d="M7 .8v2M7 11.2v2M.8 7h2M11.2 7h2M2.6 2.6l1.4 1.4M10 10l1.4 1.4M2.6 11.4 4 10M10 4l1.4-1.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
    if (sc.dist != null) return '<svg viewBox="0 0 14 14" width="13" height="13"><path d="M1 9.5h12M1 7v5M13 7v5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/><path d="M4 4.5h6M8 2.5l2 2-2 2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';
    return '<svg viewBox="0 0 14 14" width="13" height="13"><circle cx="7" cy="7" r="3.4" fill="currentColor"/></svg>';
  }
  function drawSensor(svg) {
    var kind = S.parts.sensor;
    var g = S.el.sensor = sv('g', { class: 'rp-sensor rp-sensor-' + kind, 'data-k': 'sensor', tabindex: '0', role: 'button', 'aria-label': SENSOR_NAMES[kind] }, svg);
    var inner = sv('g', { transform: 'translate(' + G.sensX + ' ' + G.row.a + ')' }, g);
    inner.innerHTML = sensorMarkup(kind);
    sv('rect', { x: G.sensX - 48, y: G.row.a - 106, width: 96, height: 100, class: 'rp-hit' }, g);
    sv('circle', { cx: G.sensX, cy: G.row.a - 60, r: 1, class: 'rp-anchor', 'data-a': 'sensor' }, g);
  }

  function pinPos(name) {
    if (G.apins[name] != null) return { x: G.aSlotX, y: G.apins[name] };
    return { x: G.slotX, y: G.pins[name] != null ? G.pins[name] : G.pins.D2 };
  }
  function sigHole() { return S.parts.res ? G.sigHole : { x: G.col(5), y: G.row.d }; }
  function sensHole() { return { x: G.col(10), y: G.row.d }; }

  function wirePath(x1, y1, x2, y2, kind) {
    if (kind === 'sens') {
      // A 핀(보드 왼쪽)에서 오면 보드 아래로 크게 돌아 브레드보드로
      var c = x1 < 100 ? [x1 - 30, y1 + 168, x2 - 120, y2 + 150] : [x1 + 70, y1 + 120, x2 - 50, y2 + 120];
      return { d: 'M' + x1 + ' ' + y1 + ' C' + c[0] + ' ' + c[1] + ' ' + c[2] + ' ' + c[3] + ' ' + x2 + ' ' + y2,
        mid: { x: (x1 + 3 * c[0] + 3 * c[2] + x2) / 8, y: (y1 + 3 * c[1] + 3 * c[3] + y2) / 8 } };
    }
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
    if (S.parts.sensor) {
      S.el.wSens = mk('wire-sensor', '#49A8FF', '#1F5FB8', '파랑 센서 선');
      S.el.wSens.at = boardEnd('sens');
      placeWire(S.el.wSens, 'sens', S.el.wSens.at);
    }
  }
  function wireOf(kind) { return kind === 'sig' ? S.el.wSig : kind === 'sens' ? S.el.wSens : S.el.wGnd; }

  function boardEnd(kind) {
    if (kind === 'sig') return pinPos(S.st[S.outKey]);
    if (kind === 'sens') return pinPos(S.st.sensorPin);
    return S.st.gndWire === 'GND' ? { x: G.slotX, y: G.pins.GND } : { x: G.loose.x, y: G.loose.y };
  }
  function gndHole() { return { x: S.part === 'led' ? G.col(6) : G.col(7), y: G.row.d }; }

  function placeWire(w, kind, a) {
    var b = kind === 'sig' ? sigHole() : kind === 'sens' ? sensHole() : gndHole();
    var d = wirePath(a.x, a.y, b.x, b.y, kind);
    var mid = null;
    if (typeof d === 'object') { mid = d.mid; d = d.d; }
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
    w.anchor.setAttribute('cx', mid ? mid.x : kind === 'gnd' && !plugged ? a.x : (a.x + b.x) / 2 + (kind === 'sig' ? 0 : 30));
    w.anchor.setAttribute('cy', mid ? mid.y : kind === 'gnd' && !plugged ? a.y : (a.y + b.y) / 2 + (kind === 'sig' ? 0 : 34));
    w.g.classList.toggle('is-loose', !plugged);
  }

  // 선 끝이 핀 사이를 옮겨 가는 움직임
  function moveWire(kind, to) {
    var w = wireOf(kind);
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
    // 13-2-1: 엔트리 느낌의 블록. 줄 번호 편집기는 없앴다. (S.el.lines = 블록 더미, 이름은 옛 코드와 맞춤)
    S.el.lines = h('div', { class: 'rp-blocks', role: 'group', 'aria-label': '코드 블록' });
    var card = h('div', { class: 'rp-codecard' },
      h('div', { class: 'rp-tabbar' },
        h('span', { class: 'rp-file', text: f.file || ((f.place || f.machineName || '도로 보드') + ' 블록') }),
        h('span', { class: 'rp-upload', text: '도로 보드에 올라가요' })),
      S.el.lines);
    pane.appendChild(card);
    var sc = scoreOf(f);
    if (sc) pane.appendChild(buildScore(sc));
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

  // {chip:key}: f.options에 있으면 누르는 칩, 없으면 고정 값 글
  function chip(key) {
    var f = S.fault;
    var text = chipText(key, S.st[key]);
    var owner = f.owners ? f.owners[key] : 'code';
    if (!f.options || !f.options[key] || (owner && owner !== 'code')) return h('span', { class: 'rp-val', text: text });
    return h('button', { class: 'rp-chip', type: 'button', 'data-k': 'chip:' + key, 'data-key': key, 'data-pop-owner': '1',
      'aria-haspopup': 'listbox', 'aria-label': chipLabel(key) + ' ' + text, tabindex: S.role === 'code' ? '0' : '-1' },
      h('span', { class: 'rp-chip-v', text: text }), h('i', { class: 'rp-chip-caret', 'aria-hidden': 'true' }));
  }
  function chipLabel(key) { return KEY_NAMES[key] || key; }

  // 옛 키트(led·buzzer)용 블록: [핀 모드 (modePin) (mode)] [(cmd) (writePin) (level|freq)]
  function legacyBlocks(s) {
    return [
      { kind: 'set', parts: ['핀 모드', { chip: 'modePin' }, { chip: 'mode' }] },
      { kind: 'do', parts: [{ chip: 'cmd' }, { chip: 'writePin' }, { chip: s.cmd === 'tone' ? 'freq' : 'level' }] }
    ];
  }
  function blocksOf(s) {
    var f = S.fault, list = null;
    if (typeof f.blocks === 'function') { try { list = f.blocks(s); } catch (e) { console.warn('[Repair] f.blocks', e); } }
    return Array.isArray(list) && list.length ? list : legacyBlocks(s);
  }
  function blockEl(b, z) {
    var kind = { set: 'set', if: 'if', else: 'else', do: 'do' }[b.kind] || 'set';
    var node = h('div', { class: 'rp-blk is-' + kind, style: { 'z-index': String(z) } });
    (b.parts || []).forEach(function (p) {
      if (p && typeof p === 'object' && p.chip) node.appendChild(chip(p.chip));
      else if (p != null && p !== '') node.appendChild(h('span', { class: p === '←' ? 'rp-bt is-arrow' : 'rp-bt', text: String(p) }));
    });
    return node;
  }

  // 블록 더미: if 머리 → 팔(들여쓴 do) → else 머리 → 팔 → 발. C자 모양은 머리·팔·발이 같은 주황으로 이어져서 생긴다
  function renderCode() {
    var box = S.el.lines;
    var flash = box.dataset.flash || '';
    var list = blocksOf(S.st);
    var z = list.length + 3;
    box.innerHTML = '';
    box.appendChild(h('div', { class: 'rp-hat', style: { 'z-index': String(z + 1) } },
      h('i', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 12 12" width="11" height="11"><path d="M3 1.6v8.8L10.2 6z" fill="currentColor"/></svg>' }),
      h('span', { text: '시작하면' })));
    var cblk = null, arm = null;
    function closeC() {
      if (!arm) cblk.appendChild(h('div', { class: 'rp-arm' }));
      cblk.appendChild(h('div', { class: 'rp-cfoot', 'aria-hidden': 'true' }));
      cblk = null; arm = null;
    }
    list.forEach(function (b, i) {
      var zi = z - i;
      var node = blockEl(b, zi);
      var ind = b.indent | 0;
      if (b.kind === 'if') {
        if (cblk) closeC();
        cblk = h('div', { class: 'rp-cblk', style: { 'z-index': String(zi) } });
        box.appendChild(cblk);
        cblk.appendChild(node);
        return;
      }
      if (b.kind === 'else' && cblk) {
        if (!arm) cblk.appendChild(h('div', { class: 'rp-arm' }));
        arm = null;
        cblk.appendChild(node);
        return;
      }
      if (ind > 0 && cblk) {
        if (!arm) { arm = h('div', { class: 'rp-arm', style: { 'z-index': String(zi) } }); cblk.appendChild(arm); }
        if (ind > 1) node.style.marginLeft = (ind - 1) * 18 + 'px';
        arm.appendChild(node);
        return;
      }
      if (cblk) closeC();
      if (ind > 0) node.style.marginLeft = ind * 18 + 'px';
      box.appendChild(node);
    });
    if (cblk) closeC();
    if (flash) {
      var parts = flash.split('|');
      $$('[data-key="' + parts[0] + '"]', box).forEach(function (c) {
        c.classList.add('is-changed');
        if (parts[1] === 'them') c.classList.add('by-mate');
      });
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
    var s = S.st, f = S.fault, el = S.el;
    if (el.res) {
      var bands = (DL.FAULTS.RES_BANDS || {})[s.resistor] || ['#D8423A', '#D8423A', '#7A4A2A'];
      el.bands.forEach(function (b, i) { b.setAttribute('fill', bands[i]); });
      el.resText.textContent = resLabel(s.resistor);
      el.res.setAttribute('aria-label', '저항 ' + resLabel(s.resistor));
    }
    el.part.classList.toggle('is-flipped', !!s.partFlip);
    el.part.setAttribute('aria-label', (S.part === 'led' ? 'LED' : '부저') + (s.partFlip ? ' · 긴 다리가 오른쪽' : ' · 긴 다리가 왼쪽') + (S.role === 'circuit' ? ' · 눌러서 뒤집기' : ''));
    $$('.rp-pin', el.svg).forEach(function (p) {
      var k = p.getAttribute('data-k').slice(4);
      p.classList.toggle('is-sig', k === s[S.outKey]);
      p.classList.toggle('is-sens', !!S.parts.sensor && k === s.sensorPin);
      p.classList.toggle('is-gnd', k === 'GND' && s.gndWire === 'GND');
    });
    var sigTo = boardEnd('sig');
    if (el.wSig.at && (el.wSig.at.x !== sigTo.x || el.wSig.at.y !== sigTo.y)) moveWire('sig', sigTo);
    if (el.wSens) {
      var sTo = boardEnd('sens');
      if (el.wSens.at && (el.wSens.at.x !== sTo.x || el.wSens.at.y !== sTo.y)) moveWire('sens', sTo);
    }
    if (el.wSig) el.wSig.g.classList.toggle('is-selected', S.role === 'circuit' && S.wireSel === 'sig' && !!el.wSens);
    if (el.wSens) el.wSens.g.classList.toggle('is-selected', S.role === 'circuit' && S.wireSel === 'sensor');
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
    el.lcd.textContent = m.last ? (m.last.text ? m.last.text : m.last.v == null ? '- - -' : (m.last.wave ? '~' : '') + m.last.v.toFixed(1)) : '-.-';
    el.lcd.classList.toggle('is-text', !!(m.last && m.last.text));
    el.meterWho.textContent = mine ? (m.probe ? '내가 재는 중' : '내가 들고 있어요') : S.partner.name + '가 들고 있어요';
    el.meterSvg.classList.toggle('is-stale', !!m.stale);
    el.meterRead.textContent = m.last
      ? (m.stale ? '아까 ' : '') + (m.lastBy === 'me' ? '' : S.partner.name + ' · ') + m.last.label + ' ' + (m.last.text ? m.last.text : m.last.v == null ? '어디에도 안 이어짐' : fmtV(m.last) + (m.last.wave ? ' 떨림' : ''))
      : (mine ? '핀이나 부품 다리에 대 보세요' : '측정기는 하나예요');
    el.meterBtns.innerHTML = '';
    if (mine) {
      el.meterBtns.appendChild(h('button', { class: 'rp-btn-s' + (m.probe ? ' is-on' : ''), type: 'button', 'aria-pressed': m.probe ? 'true' : 'false',
        onclick: function () { S.meter.probe = !S.meter.probe; disarmPoint(); if (!S.meter.probe) hideLead(); renderMeter(); kidActive(); } }, m.probe ? '내려놓기' : '대 보기'));
      if (!S.net) el.meterBtns.appendChild(h('button', { class: 'rp-btn-s', type: 'button', onclick: giveMeter }, '측정기 넘기기'));
    } else {
      el.meterBtns.appendChild(h('button', { class: 'rp-btn-s', type: 'button', onclick: askMeter, disabled: S.meter.asked ? true : null }, S.meter.asked ? '부탁했어요' : '달라고 하기'));
    }
  }

  function renderReady() {
    var r = S.ready, el = S.el;
    el.readyBtn.setAttribute('aria-pressed', r.me ? 'true' : 'false');
    el.readyBtn.classList.toggle('is-on', r.me);
    el.pready.classList.toggle('is-on', r.them);
    var solo = !!S.fault.practice;   // 13-2-5: 연습 고장은 혼자서도 가상 시험(짝은 응원만)
    $('.rp-pready-t', el.pready).textContent = S.partner.name + (r.them ? ' 준비됐어요' : solo ? ' 응원 중' : ' 아직');
    var can = r.me && (r.them || solo) && !S.testing && !S.solved;
    el.testBtn.disabled = !can;
    el.testBtn.classList.toggle('is-armed', can);
    el.readyBtn.disabled = S.testing || S.solved;
    var hint;
    if (S.solved) hint = '';
    else if (S.testing) hint = '확인 신호를 보내는 중이에요';
    else if (can && solo && !r.them) hint = '연습 고장이라 혼자서도 가상 시험을 돌릴 수 있어요';
    else if (solo && !r.me) hint = '연습 고장이에요. 준비를 누르면 혼자서도 시험할 수 있어요';
    else if (can) hint = '둘 다 준비했어요. 가상 시험을 눌러요';
    else if (r.them && !r.me) hint = S.partner.name + '가 준비했어요. 나도 준비를 눌러요';
    else if (r.me && !r.them) hint = S.partner.name + '가 준비하기를 기다려요';
    else if (S.readyReset) hint = '판이 바뀌어서 준비가 풀렸어요';
    else hint = '둘 다 준비해야 가상 시험을 돌릴 수 있어요';
    if (S.net) {   // 진짜 짝: 가상 시험은 둘 다 준비되면 서버가 바로 돌린다
      el.testBtn.disabled = true;
      el.testBtn.classList.remove('is-armed');
      if (!S.solved && !S.testing) {
        if (r.me && !(r.them || solo)) hint = S.partner.name + '가 준비하면 바로 가상 시험이 돌아요';
        else if (r.them && !r.me) hint = S.partner.name + '가 준비했어요. 나도 준비를 누르면 바로 시험해요';
        else if (!r.me && !S.readyReset) hint = solo ? '준비를 누르면 바로 가상 시험이 돌아요' : '둘 다 준비하면 가상 시험이 바로 돌아요';
      }
    }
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
    var s = S.st, f = S.fault, out = [];
    if (S.solved || S.testing) return out;
    var issues = f.issues(s);
    var has = function (id) { return issues.some(function (i) { return i.id === id; }); };
    var B = S.bot;
    // 답이 둘일 때: 몇 번으로 맞출지 고르기 (짝이 물어본 뒤)
    if (B.choiceOpen && (has('pins-differ') || has('wire-pin'))) out = out.concat(B.choiceChips || []);
    // 짝이 "내가 할까?" 하고 물었을 때
    if (B.offer && B.offer.chip && !B.choiceOpen) out.push(B.offer.chip);
    if (B.asked && newKit() && has(B.asked) && B.asked !== 'flipped' && B.asked !== 'gnd-off') {
      out.push({ text: '응, 네 쪽 고쳐 줘', intent: 'fix-asked' });
    } else if (B.asked && (has(B.asked) || B.asked === 'freq')) {
      var q = B.asked;
      if (q === 'flipped') {
        out.push({ text: '긴 다리가 +야', intent: 'tell-long-plus' });
        out.push({ text: S.part === 'led' ? '짧은 다리가 +야' : '+ 표시는 상관없어', intent: 'tell-short-plus' });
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
      out.push({ text: m.text ? eun(m.label) + ' ' + iya(m.text) : m.v == null ? eun(m.label) + ' 어디에도 안 이어졌어' : eun(m.label) + ' ' + iya(fmtV(m)), intent: 'tell-reading', m: m });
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
    if (e.target.closest('.rp-card-wrap')) return;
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
      else if (k && k.indexOf('leg:s') === 0) k = 'sensor';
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
      if (S.el.card) { closeCard(); e.stopPropagation(); return; }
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
      var near = S.fault.issues(S.st).some(function (i) { return i.target === k || (i.target === 'part' && k.indexOf('leg:p') === 0) || (i.target === 'wire-sig' && k === 'pin:' + S.st[S.outKey]) || (i.target === 'wire-sensor' && (k === 'sensor' || k === 'pin:' + S.st.sensorPin || k.indexOf('leg:s') === 0)); });
      if (near && S.native.mood === 'calm') nativeMood('curious', k, 4200);
    }, 2500);
  }
  function onStageOut() { clearTimeout(hoverTimer); }

  function ownAction(k, t) {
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
        // 핀을 누르면 고른 선(기본 주황, 파랑 선 끝을 눌렀으면 파랑)이 그쪽으로 간다. A 핀은 센서 선 자리
        var isA = pin.charAt(0) === 'A';
        var useSens = !!S.parts.sensor && (isA || S.wireSel === 'sensor');
        if (isA && !useSens) { circuitHint('A 핀은 센서 선이 꽂히는 곳이에요'); return; }
        var key = useSens ? 'sensorPin' : S.outKey;
        var wname = useSens ? '파랑 선' : '주황 선';
        S.wireSel = 'sig';
        if (!f.options[key]) { circuitHint(wname + '은 이번엔 그대로 둬요'); renderCircuit(); return; }
        if (f.options[key].indexOf(pin) < 0) { circuitHint(wname + '은 ' + pin + '에 꽂을 수 없어요'); renderCircuit(); return; }
        if (pin === s[key]) { circuitHint(wname + '이 이미 ' + pin + '에 꽂혀 있어요'); renderCircuit(); return; }
        change(key, pin, 'me');
        circuitHint(wname + '을 ' + ro(pin) + ' 옮겼어요');
        return;
      }
      if (k === 'wire-gnd' && s.gndWire !== 'GND' && f.options.gndWire) { change('gndWire', 'GND', 'me'); circuitHint('검정 선을 GND에 꽂았어요'); return; }
      if (k === 'wire-sensor') {
        S.wireSel = S.wireSel === 'sensor' ? 'sig' : 'sensor';
        renderCircuit();
        circuitHint(S.wireSel === 'sensor' ? '파랑 선을 옮길 핀을 눌러요' + (f.options.sensorPin ? ' (' + f.options.sensorPin.join(' · ') + ')' : '') : '파랑 선 고르기를 풀었어요');
        return;
      }
      if (k === 'sensor') { circuitHint((SENSOR_NAMES[S.parts.sensor] || '센서') + '는 그대로 둬요. 파랑 선 끝을 눌러 핀을 바꿔요'); return; }
      if (k === 'wire-sig') { S.wireSel = 'sig'; renderCircuit(); circuitHint('옮길 D 핀을 누르면 주황 선이 그쪽으로 가요'); return; }
      if (k === 'wire-gnd') { circuitHint('검정 선은 GND에 꽂혀 있어요'); return; }
      if (k === 'part' || k.indexOf('leg:p') === 0) { change('partFlip', !s.partFlip, 'me'); circuitHint((S.part === 'led' ? 'LED' : '부저') + '를 뒤집었어요'); return; }
      if ((k === 'res' || k.indexOf('leg:r') === 0) && S.el.res) { openResPop(); return; }
    } else {
      if (k.indexOf('chip:') === 0) { openChipPop(k.slice(5), t); return; }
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
    if (by === 'me' && S.net) netIntent(key, value);
    renderContext();
    return true;
  }

  function showChangeTag(key, by) {
    var c = centerOf(keyTarget(key));
    if (!c) return;
    var who = by === 'me' ? '내가' : S.partner.name + '가';
    var tag = h('span', { class: 'rp-changed' + (by === 'me' ? ' by-me' : ' by-mate'), text: who + ' 바꿨어요', style: { left: c.x + 'px', top: (c.y - c.h / 2 - 6) + 'px' } });
    S.el.stage.appendChild(tag);
    later(1900, function () { tag.remove(); });
  }

  function keyTarget(key) {
    if (key === 'sensorPin') return 'wire-sensor';
    if (key === 'wirePin' || key === 'ledPin' || key === 'buzzerPin') return 'wire-sig';
    return { gndWire: 'wire-gnd', partFlip: 'part', resistor: 'res' }[key] || 'chip:' + key;
  }

  /* 코드 칩 고르기 */
  function openChipPop(key, anchor) {
    var f = S.fault, s = S.st;
    var btn = (anchor && anchor.getAttribute && anchor.getAttribute('data-key') === key) ? anchor : $('[data-key="' + key + '"]', S.el.codePane);
    if (!btn) return;
    var opts = f.options[key];
    var list = h('div', { class: 'rp-pop', role: 'listbox', 'aria-label': chipLabel(key) });
    opts.forEach(function (v) {
      var on = s[key] === v;
      list.appendChild(h('button', { class: 'rp-pop-opt' + (on ? ' is-on' : ''), type: 'button', role: 'option', 'aria-selected': on ? 'true' : 'false',
        onclick: function (e) { closePop(); change(key, v, 'me'); if (e.detail === 0) { var b = $('[data-key="' + key + '"]', S.el.codePane); if (b) b.focus(); } } },
        h('span', { class: 'rp-pop-v', text: chipText(key, v) })));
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
    var m = S.fault.measure(S.st, point);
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
      if ((m.v == null && !m.text) || (point === 'leg:p1' && S.st.partFlip && m.v > 0)) nativeMood('curious', point, 3500);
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
    botHear('ask-meter');
  }
  function giveMeter() {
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
      if (S.net && k) DL.Net.send('point', { boardId: S.net.boardId, target: k });
      sayMine('여기!', 'quick');
      kidActive(k);
      botHear('point', { k: k });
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
    if (S && S.net && DL.Net) DL.Net.send('say:quick', { boardId: S.net.boardId, text: text });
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
    S.ready.me = !S.ready.me;
    S.readyReset = false;
    kidActive('ready');
    renderReady();
    if (S.net) { DL.Net.send('board:ready', { boardId: S.net.boardId, ready: S.ready.me }); return; }
    if (S.ready.me) botOnKidReady();
  }

  function runTest(srv) {
    if (S && S.net && !srv) return;   // 진짜 짝: 둘 다 준비되면 서버가 판정해 board:result로 준다
    if (!S || S.testing || S.solved || !(srv || (S.ready.me && (S.ready.them || S.fault.practice)))) return;
    closePop(); disarmPoint();
    S.testing = true;
    S.attempts += 1;
    var round = srv && srv.round ? srv.round : S.attempts;
    var result = srv ? netResult(srv) : S.fault.run(S.st);
    kidActive('test');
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
    var f = S.fault, el = S.el;
    var c = centerOf('part');
    if (c) { el.stage.style.setProperty('--bx', c.x + 'px'); el.stage.style.setProperty('--by', c.y + 'px'); }
    if (S.part === 'led') {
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
    var text = S.fault.logLine(S.st, round, result);
    S.rounds.push({ n: round, pass: result.pass, cell: result.stopCell, why: result.why, text: text });
    (result.notes || []).forEach(function (n) { S.rounds.push({ n: round, pass: true, note: true, text: '　' + n }); });
    S.testing = false;
    S.lastStop = result;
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
    if (!S.el.panel.classList.contains('is-lit') && S.part === 'led') partReact(result);
    if (S.part === 'buzzer' && !S.el.panel.classList.contains('is-sounding')) partReact(result);
    later(rm() ? 200 : 520, function () { S.el.panel.classList.add('is-passed'); });
    var sc = scoreOf(S.fault);
    botSayNow(S.part === 'led' ? '됐다!! 불 켜졌어!' : '됐다!! ' + (sc && sc.note ? sc.note + ' ' : '') + '소리 났어!');
    if (!S.net) later(1400, function () { emit('chat:post', { from: S.partner.name, text: '👏', kind: 'emote' }); });
    var payload = {
      faultId: S.fault.id, machine: S.fault.machine,
      line: S.fault.line, bulb: S.fault.bulb, signal: S.fault.signal,
      partner: { id: S.partner.id, name: S.partner.name },
      role: S.role,
      seconds: Math.max(1, Math.round((clock() - S.openedAt) / 1000)),
      attempts: S.attempts,
      concepts: (S.fault.concepts || (S.fault.concept && S.fault.concept.name ? [S.fault.concept.name] : [])).slice(),
      conceptId: S.fault.concept ? S.fault.concept.id : null,
      level: S.fault.level || 0,
      star: S.fault.star,
      rounds: S.rounds.filter(function (r) { return !r.note; }).map(function (r) { return r.text; }),
      notes: (result.notes || []).slice()
    };
    if (S.net) payload.boardId = S.net.boardId;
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
    if (S && S.net) return;   // 진짜 짝: 봇은 쉰다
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
  function botSayNow(text) { if (S && S.net) return; emit('chat:post', { from: S.partner.name, text: text, kind: 'chat' }); }
  function botReply(text) { botRun(function () { return botSay(text); }); }

  function botChange(key, value) {
    return whenIdle().then(function () {
      if (!S || S.st[key] === value) return null;
      var target = keyTarget(key);
      return cursorTo(target).then(cursorPress).then(function () {
        if (key === 'wirePin' || key === S.outKey || key === 'sensorPin') return cursorTo('pin:' + value).then(cursorPress);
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
    if (m.text) return m.label + '에 대 보니까 ' + m.text + (tail(m.text).has ? '이라고' : '라고') + ' 나와';
    if (m.v == null) return eun(m.label) + ' 어디에도 안 이어진 것 같아';
    if (m.wave) return m.label + '에 대 보니까 ' + m.v.toFixed(1) + 'V쯤에서 떨려';
    return m.label + '에 대 보니까 ' + (m.v === 5 ? '5V' : m.v === 0 ? '0V' : m.v.toFixed(1) + 'V') + ' 나와';
  }

  function botProbeSomething(silent) {
    if (!S || S.meter.holder !== 'them') return Promise.resolve();
    var s = S.st;
    var pts = newKit()
      ? ['pin:' + s[S.outKey], 'leg:p1', 'leg:p2'].concat(S.parts.sensor ? ['wire-sensor', 'leg:s1'] : [])
      : ['pin:' + s.wirePin, 'pin:D' + s.writePin, 'leg:r1', 'leg:p1', 'leg:p2'];
    return botProbe(pick(pts), silent);
  }

  function wireNum() { return +String(S.st[S.outKey]).replace(/\D/g, ''); }
  function hasIssue(id) { return S.fault.issues(S.st).some(function (i) { return i.id === id; }); }
  function pinsAligned() { return S.st.modePin === S.st.writePin; }

  function botIntro() {
    if (S && S.net) return;   // 진짜 짝: 봇은 쉰다
    var f = S.fault, B = S.bot;
    botRun(function () {
      return wait(900).then(function () {
        return botSay(S.botRole === 'circuit' ? '왔다! 난 회로 볼게. 코드 쪽 부탁해' : '왔다! 난 코드 볼게. 회로 쪽 부탁해', 200);
      }).then(function () {
        if (f.practice && newKit()) {
          var sides = f.issues(S.st).map(function (i) { return i.side; });
          var kidOnly = sides.length && sides.every(function (x) { return x === S.role || x === 'either'; });
          return botSay(kidOnly ? '이건 네 쪽만 보면 될 것 같아. 혼자서도 할 수 있을 거야, 응원할게!' : '연습 고장이야. 천천히 같이 보자, 응원할게!');
        }
        if (f.practice) {
          return botSay(S.role === 'circuit'
            ? '이건 선 하나만 보면 될 것 같아. 혼자서도 할 수 있을 거야, 응원할게!'
            : '이건 회로 쪽 선 하나만 보면 될 것 같아. 뭐가 빠졌는지 같이 찾아 줘!');
        }
      }).then(function () { return wait(500); }).then(function () {
        if (newKit()) return introKit();
        if (hasIssue('pins-differ')) return introPins();
        return botProbe('pin:D' + S.st.writePin, true).then(function (m) {
          if (!m) return null;
          var quiet = S.part === 'buzzer' && S.st.cmd !== 'tone';
          return botSay(readingLine(m) + (quiet ? '. 근데 부저는 아무 소리도 안 나' : ''), 250);
        });
      }).then(function () { B.introDone = true; B.lastSelf = clock(); cursorHome(); });
    });
  }

  // 새 키트 첫마디 (13-2-5): light = 센서 선과 읽는 핀 어긋남 / ir = 응원만 / sonar = 부저 방향 + 거리 비교
  function introKit() {
    var f = S.fault, s = S.st, kit = f.kit;
    if (kit === 'light' && s.sensorPin != null && s.readPin != null && String(s.sensorPin) !== String(s.readPin)) {
      // 읽는 핀이 칩이 아니면(고정) 맞출 곳은 회로 쪽 파랑 선 하나다
      S.bot.noticed['sensor-pin'] = true;
      var head = '센서 선이 ' + s.sensorPin + '에 꽂혀 있는데 코드는 ' + eul(String(s.readPin)) + ' 읽어… ';
      var codeCan = !!(f.options && f.options.readPin);
      return botProbe('wire-sensor', true).then(function () {
        if (S.botRole === 'circuit' && !codeCan) {
          return botSay(head + '내가 ' + ro(String(s.readPin)) + ' 옮길게', 250).then(function () { return botFix('sensor-pin', false); });
        }
        if (S.botRole === 'code' && !codeCan) return botSay(head + '파랑 선을 ' + ro(String(s.readPin)) + ' 옮겨 줄래?', 250);
        return botSay(head + '하나로 맞출래?', 250);
      });
    }
    if (kit === 'sonar') {
      var lines = [];
      if (s.partFlip) { S.bot.noticed.flipped = true; lines.push('부저 다리가 거꾸로 같아'); }
      var d = f.scene && f.scene.dist;
      if (d != null && s.dist != null && (s.cmp == null || s.cmp === '<') && !(d < s.dist)) lines.push(d + 'cm인데 ' + s.dist + '보다 작아야 울리면 안 울리잖아');
      return lines.reduce(function (p, t) { return p.then(function () { return botSay(t, 300); }); }, Promise.resolve());
    }
    return null;
  }

  // 새 키트: 고장(issue)의 target으로 짝이 바꿀 칸·값을 찾는다. 값은 정답(answers) 먼저, 없으면 고를 수 있는 값 중 그 고장이 사라지는 것
  function issueKey(it, role) {
    if (it.id === 'sensor-pin') return role === 'circuit' ? 'sensorPin' : 'readPin';
    if (it.id === 'wire-pin') return role === 'circuit' ? S.outKey : ('outPin' in S.st ? 'outPin' : 'writePin');
    var t = it.target || '';
    if (t.indexOf('chip:') === 0) return t.slice(5);
    return { 'wire-sensor': 'sensorPin', 'wire-sig': S.outKey, 'wire-gnd': 'gndWire', part: 'partFlip', res: 'resistor' }[t] || null;
  }
  function answerSets() {
    var list = S.fault.answers || S.fault.solutions || [];
    return list.map(function (a) {
      var set = (a && a.set) || {}, o = {};
      Object.keys(set).forEach(function (k) {
        if ((k === 'circuit' || k === 'code') && set[k] && typeof set[k] === 'object') Object.keys(set[k]).forEach(function (kk) { o[kk] = set[k][kk]; });
        else o[k] = set[k];
      });
      return o;
    });
  }
  function genericPlan(id) {
    var f = S.fault;
    var it = f.issues(S.st).filter(function (x) { return x.id === id; })[0];
    if (!it || (it.side !== S.botRole && it.side !== 'either')) return null;
    var key = issueKey(it, S.botRole);
    var opts = key && f.options && f.options[key];
    if (!opts || (f.owners && f.owners[key] !== S.botRole)) return null;
    var tries = [];
    answerSets().forEach(function (a) { if (Object.prototype.hasOwnProperty.call(a, key)) tries.push(a[key]); });
    tries = tries.concat(opts);
    for (var i = 0; i < tries.length; i++) {
      var v = tries[i];
      if (opts.indexOf(v) < 0 || v === S.st[key]) continue;
      var next = {};
      Object.keys(S.st).forEach(function (k) { next[k] = S.st[k]; });
      next[key] = v;
      if (!f.issues(next).some(function (x) { return x.id === id; })) return { key: key, value: v };
    }
    return null;
  }
  function genericHints(why) {
    var it = S.fault.issues(S.st).filter(function (i) { return i.id === why; })[0];
    if (!it) return [];
    var nm = KEY_NAMES[issueKey(it, S.role)] || '그 칸';
    var sc = S.fault.scene && S.fault.scene.label;
    return [eun(nm) + ' 한번 볼래? 좀 수상해 보여',
      sc ? "위에 있는 '" + sc + "'" + (tail(sc).has ? '을' : '를') + ' 보고 블록을 위에서부터 소리 내서 읽어 봐' : '블록을 위에서부터 소리 내서 읽어 봐'];
  }
  function hintList(why) { return HINTS[why] || (newKit() ? genericHints(why) : []); }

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
        return botSay((both0 ? 'D' + a + '도 D' + b + '도 0V야. ' : '') + '핀 모드는 ' + a + '인데 아래 블록은 ' + b + '네. 둘 중 뭐로 맞출까? 선은 지금 어디 꽂혀 있어?', 250)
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
    if (newKit()) return !!genericPlan(id);
    if (S.botRole === 'circuit') {
      if (id === 'wire-pin') return pinsAligned();
      return id === 'flipped' || id === 'gnd-off' || id === 'too-dim' || id === 'too-quiet';
    }
    return id === 'pins-differ' || id === 'wire-pin' || id === 'mode-input' || id === 'level-low' || id === 'need-tone' || id === 'wrong-note';
  }

  function botFix(id, announce) {
    var s = S.st, f = S.fault, B = S.bot;
    var partName = S.part === 'led' ? 'LED' : '부저';
    var plan = null;
    if (newKit()) {
      var gp = genericPlan(id);
      if (!gp) return Promise.resolve(false);
      var vt = chipText(gp.key, gp.value);
      var vq = /\s/.test(vt) ? "'" + vt + "'" + ro(vt).slice(vt.length) : ro(vt);   // 띄어쓴 칩 글은 따옴표로 묶는다
      var say = gp.key === 'partFlip' ? partName + ' 뒤집을게' : gp.key === 'gndWire' ? '검정 선 GND에 꽂을게'
        : eul(KEY_NAMES[gp.key] || gp.key) + ' ' + vq + ' 바꿀게';
      return botSeq([
        function () { return announce !== false ? botSay(say) : null; },
        function () { return botChange(gp.key, gp.value); },
        function () { return botSay(gp.key === 'partFlip' ? '뒤집었어!' : '바꿨어!', 200); }
      ]);
    }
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
    if (S && S.net) return;   // 진짜 짝: 봇은 쉰다
    if (!S || S.solved) return;
    var s = S.st, f = S.fault, B = S.bot;
    var partName = S.part === 'led' ? 'LED' : '부저';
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
      case 'fix-asked':
        var aid = B.asked;
        B.asked = null;
        if (aid && canBotFix(aid)) botRun(function () { return botSay(pick(['오케이!', '알겠어!']), 200).then(function () { return botFix(aid, false); }); });
        else reply('음… 내 쪽에서 뭘 바꿔야 할지 모르겠어. 가리켜 줘!');
        renderContext();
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
        if (circuitBot && s.partFlip) reply(S.part === 'led' ? '짧은 다리가 +? 그럼 지금이 맞는 건데… 수업 때 긴 다리가 +였던 것 같은데' : '+ 표시가 상관없으면 지금 그대로인데… 부저도 방향이 있지 않았나?');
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
        else reply('코드는 네 쪽이야! 핀 모드 블록을 눌러 봐');
        return;
      case 'ask-level':
        if (!circuitBot) fix('level-low'); else reply('코드는 네 쪽이야!');
        return;
      case 'ask-tone':
        if (!circuitBot) fix('need-tone'); else reply('코드는 네 쪽이야! 명령 칩을 눌러 봐');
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
    if (m.text) { botReply('오, ' + m.label + ' ' + iya(m.text) + '? 기억해 둘게'); return; }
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
    var partName = S.part === 'led' ? 'LED' : '부저';
    var reply = botReply;
    var ownPane = (k.indexOf('chip:') === 0 || k === 'score' || k === 'area:code') ? 'code' : 'circuit';
    if (newKit()) {
      if (k === 'area:circuit' || k === 'area:code') { reply('어디? 조금만 더 정확히 눌러 줘'); return; }
      var hit = f.issues(s).filter(function (i) {
        return i.target === k || (i.target === 'wire-sensor' && (k === 'sensor' || k.indexOf('leg:s') === 0 || k === 'pin:' + s.sensorPin)) ||
          (i.target === 'wire-sig' && k === 'pin:' + s[S.outKey]) || (i.target === 'part' && k.indexOf('leg:p') === 0);
      })[0];
      if (ownPane !== S.botRole) { reply(hit ? '응, 거기 좀 수상해 보여' : '거긴 괜찮아 보여'); return; }
      if (hit && canBotFix(hit.id)) {
        B.asked = null;
        botRun(function () { return botSay('여기? 아 알겠어', 300).then(function () { return botFix(hit.id, true); }); });
        renderContext();
        return;
      }
      reply(hit ? '음, 거긴 네 쪽이랑 같이 맞춰야 할 것 같아' : '거긴 괜찮아 보여');
      return;
    }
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
      if (S.part === 'buzzer' && s.cmd !== 'tone') botRun(function () { return botSay('아, 소리는 tone()이지!').then(function () { return botFix('need-tone', false); }); });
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
    if (S && S.net) return;   // 진짜 짝: 봇은 쉰다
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
    if (newKit()) {
      if (/바꿔|고쳐|해 ?줘|맞춰|옮겨|꽂아/.test(t)) {
        var own0 = botOwnIssues()[0];
        if (own0) { botRun(function () { return botFix(own0.id); }); return; }
        reply('내 쪽은 괜찮아 보여. 네 쪽 블록 같이 볼래?');
        return;
      }
      if (/\?|뭐|어디|어떻게/.test(t)) { botCheck(); return; }
      if (/좋아|오케|ㅇㅋ|응|그래/.test(t)) { botHear('quick-good'); return; }
      if (/잠깐|기다/.test(t)) { botHear('quick-wait'); return; }
      reply(pick(['응응', '오케이!', '알겠어']));
      return;
    }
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
    'pins-differ': ['핀 모드 블록이랑 아래 블록 숫자가 달라!', function (s) { return '핀 모드는 ' + s.modePin + '인데 아래 블록은 ' + iya(String(s.writePin)) + '. 둘을 같은 숫자로 맞춰야 해'; }],
    'mode-input': ['코드 쪽 한 번 같이 볼래?', '핀 모드 블록이 좀 수상해. 불 켜는 핀은 뭐라고 쓰더라?', 'INPUT은 받는 거고, 내보내는 건 OUTPUT 아니었나?'],
    'level-low': ['켜는 칸 볼래?', 'LOW면 꺼지는 거 아냐? 켜려면 HIGH!'],
    'need-tone': ['부저는 소리를 어떻게 내더라?', 'digitalWrite는 켜기만 해서 안 떨린대. 소리는 tone()이었던 것 같아'],
    'wrong-note': [function (s) { return '소리 났다! 근데 ' + (NOTE_NAMES[s.freq] || s.freq) + ' 소리야. 악보 첫 음이랑 달라'; }, '악보 카드에 도는 262Hz라고 써 있어'],
    'flipped': [function () { return S.part === 'led' ? 'LED 다리 긴 쪽이 어디였지?' : '부저 + 다리가 어느 쪽이었지?'; }, '긴 다리가 +라서 저항 쪽으로 가야 하는 것 같아'],
    'gnd-off': ['선 다 꽂혀 있어?', function () { return S.part === 'led' ? 'LED 짧은 다리 쪽 검정 선이 어디에도 안 꽂혀 있는 것 같아' : '검정 선이 어디에도 안 꽂혀 있는 것 같아'; }, '검정 선 끝을 보드 GND에 꽂으면 될 것 같아'],
    'too-dim': ['너무 어두워! 저항이 너무 큰가?', '저항 띠가 갈색-검정-주황이면 10kΩ이야. 220Ω은 빨강-빨강-갈색!'],
    'too-quiet': ['소리가 너무 작아! 저항이 너무 큰가?', '저항 띠가 갈색-검정-주황이면 10kΩ이야. 너무 커!'],
    'wire-pin': [function (s) { return '코드는 ' + s.writePin + '번인데 선은 ' + s.wirePin + '에 꽂혀 있어'; }, function (s) { return '코드를 ' + ro(String(+s.wirePin.slice(1))) + ' 바꾸거나, 선을 ' + ro('D' + s.writePin) + ' 옮기면 될 것 같아'; }]
  };
  var QUESTIONS = {
    'flipped': function () { return S.part === 'led' ? '어? LED 다리 긴 쪽이 어디였지?' : '어? 부저 + 다리가 어느 쪽이었지?'; },
    'gnd-off': '연결에서 멈췄네. 내 쪽 선 중에 뭐가 빠졌나?',
    'too-dim': '출력까지 왔는데 너무 어둡다… 저항을 뭘로 해야 하지?',
    'too-quiet': '소리가 너무 작아… 저항이 너무 큰가?',
    'mode-input': '코드에서 멈췄네? 내 코드 어디가 틀렸지…',
    'pins-differ': function (s) { return '코드에서 멈췄어. 핀 모드는 ' + s.modePin + ', 아래 블록은 ' + s.writePin + '… 뭐로 맞추지? 선은 어디 꽂혀 있어?'; },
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
    var list = hintList(why);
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
    if (S && S.net) return;   // 진짜 짝: 봇은 쉰다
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
    if (S && S.net) return;   // 진짜 짝: 봇은 쉰다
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
    if (S && S.net) return;   // 진짜 짝: 봇은 쉰다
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
    if (S && S.net) return;   // 진짜 짝: 봇은 쉰다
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
      if (kidSide && (B.hint[kidSide.id] || 0) < hintList(kidSide.id).length) { botHint(false, kidSide.id); return; }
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

  /* ───────────────────────── 진짜 짝 (서버 판) ─────────────────────────
     opts.boardId가 있을 때만. 기획/20 2-1 "서버가 주인" · 2-2 이벤트 표 · server/README.md.
     내 손: 화면에 먼저 반영 → board:intent → board:patch로 확정(거절이면 서버 값으로 되돌림).
     상대 손: board:patch(by가 내가 아님) → 판에 적용 + 짝 커서. 채팅엔 안 올린다. */
  function netMe() { return DL.Net && DL.Net.me ? DL.Net.me.id : null; }
  function netAttach() {
    var sess = S;
    function on(evt, fn) {
      if (typeof DL.on !== 'function') return;
      sess.offs.push(DL.on('net:' + evt, function (p) {
        if (S !== sess || !p || p.boardId !== sess.net.boardId) return;
        fn(p);
      }));
    }
    on('board:patch', netPatch);
    on('board:reject', netReject);
    on('board:lock', function (p) { if (p.on && p.by !== netMe() && p.key) mateAt(keyTarget(p.key)); });
    on('point', function (p) { if (p.by !== netMe() && p.target) { var k = String(p.target); if (k.indexOf('area:') === 0 || centerOf(k)) pointAt(k, 'them'); } });
    on('say:quick', function (p) { if (p.by !== netMe() && p.text) emit('chat:post', { from: p.name || S.partner.name, text: String(p.text), kind: 'quick' }); });
    on('board:ready', function (p) {
      if (p.role === S.role) S.ready.me = !!p.ready; else S.ready.them = !!p.ready;
      S.readyReset = false;
      renderReady();
    });
    on('board:result', function (p) { runTest(p); });
    on('board:partner-left', function (p) {
      if (S.solved) return;
      netToast((p.name || S.partner.name) + '가 판에서 나갔어요');
      S.ready.them = false;
      renderReady();
    });
  }
  function netIntent(key, value) {
    var ok = DL.Net && DL.Net.send('board:intent', { boardId: S.net.boardId, key: key, value: value, version: S.net.version });
    if (!ok) netReject({ key: key, reason: 'offline' });
  }
  // 서버 값을 판에 그대로 놓는다(손·준비 검사 없이). 바뀐 게 없으면 그대로
  function setKey(key, value) {
    if (S.st[key] === value) return;
    S.st[key] = value;
    renderCircuit();
    renderCode();
    resetLamps();
    renderReady();
    if (S.meter.last && S.meter.lastPoint && S.leadPoint === S.meter.lastPoint) { S.meter.last = S.fault.measure(S.st, S.meter.lastPoint); renderMeter(); }
    renderContext();
  }
  function netPatch(p) {
    if (typeof p.version === 'number') S.net.version = Math.max(S.net.version, p.version);
    S.net.server[p.key] = p.value;
    if (p.by === netMe()) { setKey(p.key, p.value); return; }   // 내가 보낸 것이 확정됨
    mateAt(keyTarget(p.key));
    if (!change(p.key, p.value, 'them')) setKey(p.key, p.value);
  }
  function netReject(p) {
    if (typeof p.version === 'number') S.net.version = Math.max(S.net.version, p.version);
    if (p.key && Object.prototype.hasOwnProperty.call(S.net.server, p.key)) setKey(p.key, S.net.server[p.key]);
    netToast(p.reason === 'not-your-hand' || p.reason === 'locked' ? '지금은 상대 손이에요' : '다시 시도해요');
  }
  function netToast(text) {
    if (DL.UI && typeof DL.UI.toast === 'function') DL.UI.toast(text, { ms: 2200 });
    else circuitHint(text);
  }
  // 서버 판정 + 같은 판 상태로 낸 로컬 결과(밝기·소리 높이·노트는 로컬 값)
  function netResult(srv) {
    var local = S.fault.run(S.st), r = {};
    Object.keys(local).forEach(function (k) { r[k] = local[k]; });
    r.pass = !!srv.pass;
    if (Array.isArray(srv.checks)) r.checks = srv.checks;
    r.stopCell = srv.stopCell; r.why = srv.why; r.target = srv.target;
    if (local.pass !== r.pass || local.stopCell !== r.stopCell) r.stopIndex = r.pass ? -1 : Math.max(0, (r.checks || []).indexOf(false));
    return r;
  }
  // 짝 커서: 상대가 만진 칸 위에 잠깐
  function mateAt(k) {
    if (!S || !k || !centerOf(k)) return;
    cursorTo(k);
    clearTimeout(S.mateTimer);
    var sess = S;
    S.mateTimer = later(2200, function () { if (S === sess && !S.solved) cursorHome(); });
  }

  /* ───────────────────────── 아이콘 ───────────────────────── */
  function machineIcon(m) {
    if (m === 'coaster') return '<svg viewBox="0 0 40 40" width="40" height="40"><path d="M4 30c6 0 7-16 14-16s6 10 10 10 5-8 8-8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M4 34h32" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".5"/><path d="M10 34v-8M18 34V16M28 34v-9" stroke="currentColor" stroke-width="1.6" opacity=".5"/><circle cx="31" cy="12" r="3.2" fill="var(--light)"/></svg>';
    if (m === 'harmonia') return '<svg viewBox="0 0 40 40" width="40" height="40"><circle cx="17" cy="22" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="17" cy="22" r="2.6" fill="currentColor"/><path d="M17 10.5v-3M17 36.5v-3M5.5 22h-3M31.5 22h-3M8.9 13.9l-2-2M27.1 32.1l-2-2M8.9 30.1l-2 2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M31 6v13" stroke="currentColor" stroke-width="2"/><ellipse cx="28.4" cy="19.5" rx="3.4" ry="2.6" fill="var(--light)"/></svg>';
    return '<svg viewBox="0 0 40 40" width="40" height="40"><circle cx="20" cy="18" r="12.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M20 5.5v25M7.5 18h25M11.2 9.2l17.6 17.6M28.8 9.2 11.2 26.8" stroke="currentColor" stroke-width="1.2" opacity=".55"/><circle cx="20" cy="18" r="2.6" fill="currentColor"/><path d="M14 36l6-12 6 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="5.5" r="2.6" fill="currentColor"/><circle cx="32.5" cy="18" r="2.6" fill="currentColor"/><circle cx="7.5" cy="18" r="2.6" fill="currentColor"/><circle cx="28.8" cy="26.8" r="3.2" fill="var(--light)"/></svg>';
  }

  DL.Repair = { open: open, close: close, isOpen: isOpen };
})();
