/* kitboard.js — 키트 판 화면 (주인: B). 기획/20 1단계 · 기획/24(수업과 분리: 레벨 대신 자리 분야).
   repair.js 의 판 껍데기(위 띠 · 확인 신호 · 준비 · 가상 시험 · 말하기 · 기록 · 짝 커서)는 그대로 쓰고,
   키트 고장일 때만 회로판 그림 · 블록 코드 · 시험 상황 재생 · 개념 카드 · 짝 봇을 이 파일이 맡는다.
   repair.js 가 open 때 ctx(판 도구 묶음)를 만들어 넘긴다 — ctx.S 는 늘 지금 판.

   회로판: SVG viewBox 0 0 560 346 (repair.js 와 같은 자리 규칙). 코드: 엔트리 모양 블록, 바꿀 수 있는 값만 칩.
   판 위 자리 이름(data-k): 'pin:A0' · 'sensor' · 'part' · 'wire-*' · 'blk:<칸>' — 고장 정의의 target 과 같다.
   도트 전광판: 'row:<i>'(모듈의 한 줄) · 'line:<i>'(코드의 한 줄). 목표 그림은 도트 자리(circuit)에서만 그린다. */
(function () {
  'use strict';

  var DL = window.DL = window.DL || {};
  var COL = function (i) { return 258 + i * 22; };
  var ROW = { a: 136, b: 154, c: 172, d: 190, e: 208, f: 240, g: 258, h: 276, i: 294, j: 312 };
  var SLOT_X = 188;

  var COLOR_KO = { red: '빨강', green: '초록' };
  var OP_KO = { '<': '< 작으면', '>': '> 크면' };

  /* 키트마다: 보드 핀 묶음 · 고칠 수 있는 선 · 그림 · 블록 · 목표 문장 · 측정 지점 */
  var LAYOUT = {
    mood: {
      groups: [{ t: '아날로그', pins: ['A0', 'A1'] }, { t: '디지털', pins: ['D3', 'D5', 'D6'] }, { t: '전원', pins: ['5V', 'GND'] }],
      file: '곤돌라_조명 · 블록',
      goal: '해 질 녘이랑 밤엔 켜지고, 낮엔 꺼져야 한대. 아래 시험 상황 보면서 해 보자',
      probes: function (s) { return ['sensor', 'pin:' + s.sensePin, 'pin:' + s.outPin]; },
      want: { on: '켜짐', off: '꺼짐', flicker: '깜빡임' }
    },
    sonar: {
      groups: [{ t: '디지털', pins: ['D3', 'D5', 'D6', 'D7', 'D8'] }, { t: '전원', pins: ['5V', 'GND'] }],
      file: '하모니아_첫소절 · 블록',
      goal: '손이 5cm면 도, 15cm면 미, 25cm면 솔이래. 악보대로 나는지 시험해 보자',
      probes: function (s) { return ['sensor', 'pin:D7', 'pin:' + s.outPin]; },
      want: {}
    },
    ir: {
      groups: [{ t: '디지털', pins: ['D2', 'D4', 'D10', 'D11'] }, { t: '전원', pins: ['5V', 'GND'] }],
      file: '신호등_2번 · 블록',
      goal: '열차가 지나가면 빨강, 레일이 비면 초록이어야 해',
      probes: function (s) { return ['sensor', 'pin:' + s.irPin]; },
      want: { red: '빨강', green: '초록' }
    },
    dots: {
      groups: [{ t: '디지털', pins: ['D6', 'D7'] }, { t: '전원', pins: ['5V', 'GND'] }],
      noBreadboard: true,
      file: '전광판_도트 · 블록',
      goal: '전광판에 DOROLAND의 D가 또렷하게 떠야 해. 목표 그림은 도트 자리에서만 보여',
      probes: function (s) { return ['part', 'pin:' + s.outPin]; },
      want: { match: '그림 그대로', broken: '엉뚱한 그림', blank: '깜깜' }
    }
  };

  /* 칸 → 판 위 자리 (바꿨어요 표시 · 짝 커서) */
  var TARGET = {
    sensePin: 'wire-sense', ledPin: 'wire-led', ledFlip: 'part', sensorFace: 'sensor',
    sonarSwap: 'wire-trig', buzzPin: 'wire-buzz', buzzFlip: 'part',
    irAim: 'sensor', irPin: 'wire-ir',
    panelFlip: 'part', dataPin: 'wire-data'
  };
  var CHIP_LABEL = {
    readPin: '읽는 핀', op: '비교', limit: '기준 값', outPin: '내보내는 핀',
    cutA: '첫째 구간', cutB: '둘째 구간', thenColor: '감지됐을 때 색', rows: '몇 줄까지'
  };
  var FIELD_NAMES = { M: '메이킹', C: '컴퓨팅', I: 'AI', D: '디지털' };   // rules.json 이 아직 없을 때만 쓰는 이름
  var SEAT_NAMES = { dots: { circuit: '도트 자리', code: '코드 자리' } };

  function supports(f) { return !!(f && f.kit && f.kit !== 'arduino' && LAYOUT[f.kit]); }
  function L(c) { return LAYOUT[c.S.fault.kit]; }
  function targetOf(key) { return TARGET[key] || 'blk:' + key; }
  function isRowKey(key) { return /^r\d+$/.test(key); }
  function dots(bits) { return DL.Kits && DL.Kits.dotsOf ? DL.Kits.dotsOf(bits) : String(bits); }
  function chipLabel(key) { return isRowKey(key) ? (+key.slice(1) + 1) + '번째 줄' : (CHIP_LABEL[key] || key); }
  function valueLabel(key, v) {
    if (key === 'op') return OP_KO[v] || v;
    if (key === 'thenColor') return COLOR_KO[v] || v;
    if (key === 'cutA' || key === 'cutB') return v + 'cm';
    if (key === 'rows') return v + '줄까지';
    if (isRowKey(key)) return dots(v);
    return String(v);
  }
  function chipText(key, v) {
    if (key === 'thenColor') return COLOR_KO[v] || v;
    if (isRowKey(key)) return dots(v);
    return String(v);
  }

  /* 분야 이름 · 개념 이름 — 규칙표(DL.RULES)와 개념 표(DL.CONCEPTS.fields)에서 읽고, 없으면 조용히 물러선다 */
  function fieldName(id) {
    var list = DL.RULES && DL.RULES.fields;
    var hit = Array.isArray(list) ? list.filter(function (x) { return x.id === id; })[0] : null;
    return (hit && hit.name) || FIELD_NAMES[id] || '';
  }
  function conceptName(f) {
    var fields = DL.CONCEPTS && DL.CONCEPTS.fields;
    if (fields && typeof fields === 'object') {
      var all = [];
      Object.keys(fields).forEach(function (k) { if (Array.isArray(fields[k])) all = all.concat(fields[k]); });
      var hit = all.filter(function (c) { return c && c.id === f.conceptId; })[0];
      if (hit && hit.name) return hit.name;
    }
    return f.concept || (f.card && f.card.title) || '';
  }
  function seatName(f, role) {
    var named = SEAT_NAMES[f.kit] && SEAT_NAMES[f.kit][role];
    return named || (role === 'circuit' ? '회로' : '블록 코드');
  }

  // 짝 봇이 선을 옮길 때 커서가 들르는 곳 (선 → 새 핀)
  function moveTo(key, value, s) {
    if (key === 'sensePin' || key === 'ledPin' || key === 'buzzPin' || key === 'irPin') return 'pin:' + value;
    if (key === 'dataPin') return 'pin:' + value;
    if (key === 'sonarSwap') return 'wire-echo';
    return null;
  }

  /* ───────────────────────── 회로판 ───────────────────────── */
  function buildCircuit(c) {
    var S = c.S, f = S.fault, h = c.h, sv = c.sv, el = S.el;
    var pane = h('section', { class: 'rp-pane rp-circuit kb-circuit' + (S.role === 'circuit' ? ' is-mine' : ' is-theirs'), 'data-owner': 'circuit', 'data-kit': f.kit,
      'aria-label': '회로판 · ' + (S.role === 'circuit' ? '내 담당' : S.partner.name + ' 담당') });
    pane.appendChild(c.lockBadge('circuit'));
    var svg = el.svg = sv('svg', { class: 'rp-svg', viewBox: '0 0 560 346', role: 'img', 'aria-label': f.kitName + ' 회로' });
    sv('defs', null, svg).innerHTML =
      '<linearGradient id="rpPcb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4277E0"/><stop offset="1" stop-color="#2D5BC2"/></linearGradient>' +
      '<filter id="rpShadow" x="-10%" y="-10%" width="130%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="3.2" flood-color="#1C2440" flood-opacity=".22"/></filter>' +
      '<filter id="rpSoft" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.4" flood-color="#1C2440" flood-opacity=".28"/></filter>' +
      '<filter id="rpGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<radialGradient id="rpHalo"><stop offset="0" style="stop-color:var(--light);stop-opacity:.95"/><stop offset=".35" style="stop-color:var(--light);stop-opacity:.42"/><stop offset="1" style="stop-color:var(--light);stop-opacity:0"/></radialGradient>' +
      '<linearGradient id="rpLens" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>' +
      '<linearGradient id="rpBuzz" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3A3F4D"/><stop offset=".45" stop-color="#22262F"/><stop offset="1" stop-color="#15181F"/></linearGradient>' +
      '<linearGradient id="kbCan" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4F6FA"/><stop offset=".55" stop-color="#BCC5D3"/><stop offset="1" stop-color="#8F9AAC"/></linearGradient>' +
      '<radialGradient id="kbCds" cx=".4" cy=".35"><stop offset="0" stop-color="#F6E2A8"/><stop offset="1" stop-color="#C98F3A"/></radialGradient>';

    el.pinY = drawBoard(c, svg, L(c).groups);
    if (!L(c).noBreadboard) drawBreadboard(c, svg);
    el.gStatic = sv('g', { class: 'kb-static' }, svg);
    el.gWires = sv('g', { class: 'rp-wires' }, svg);
    el.wires = {};
    DRAW[f.kit](c, svg);

    // 측정 지점 (측정기를 들었을 때만)
    var probes = sv('g', { class: 'rp-probes' }, svg);
    var sp = el.sensorProbe;
    if (sp) {
      var g = sv('g', { class: 'rp-probe', 'data-probe': 'sensor', 'data-k': 'sensor', tabindex: '-1', role: 'button', 'aria-label': '센서 재기' }, probes);
      sv('circle', { cx: sp.x, cy: sp.y, r: 9, class: 'rp-probe-hit' }, g);
      sv('circle', { cx: sp.x, cy: sp.y, r: 4.5, class: 'rp-probe-dot' }, g);
    }
    pane.appendChild(h('div', { class: 'rp-svgwrap' }, svg));
    return pane;
  }

  function drawBoard(c, svg, groups) {
    var sv = c.sv, S = c.S;
    var g = sv('g', { class: 'rp-board' }, svg);
    sv('rect', { x: 26, y: 20, width: 46, height: 30, rx: 3, fill: '#C9D0DA', stroke: '#98A2B2', 'stroke-width': 1 }, g);
    sv('rect', { x: 33, y: 26, width: 32, height: 12, rx: 2, fill: '#8C96A7' }, g);
    sv('rect', { x: 106, y: 22, width: 40, height: 30, rx: 4, fill: '#1E2230' }, g);
    sv('circle', { cx: 126, cy: 37, r: 7, fill: '#0E1018' }, g);
    sv('rect', { x: 14, y: 34, width: 192, height: 296, rx: 14, fill: 'url(#rpPcb)', filter: 'url(#rpShadow)' }, g);
    sv('rect', { x: 20, y: 40, width: 180, height: 284, rx: 10, fill: 'none', stroke: 'rgba(255,255,255,.22)', 'stroke-width': 1 }, g);
    var tr = sv('g', { fill: 'none', stroke: '#7FA6F2', 'stroke-opacity': '.38', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    [[96, 186, 66], [96, 200, 92], [96, 214, 118], [96, 228, 144], [96, 242, 170]].forEach(function (t, i) {
      sv('path', { d: 'M' + t[0] + ' ' + t[1] + ' H' + (120 + i * 6) + ' L150 ' + t[2] + ' H176' }, tr);
    });
    sv('rect', { x: 58, y: 176, width: 38, height: 118, rx: 3, fill: '#1D2230' }, g);
    sv('circle', { cx: 77, cy: 184, r: 3, fill: '#2C3344' }, g);
    for (var i = 0; i < 9; i++) {
      sv('rect', { x: 52, y: 182 + i * 12.4, width: 6, height: 4, fill: '#C3CAD6' }, g);
      sv('rect', { x: 96, y: 182 + i * 12.4, width: 6, height: 4, fill: '#C3CAD6' }, g);
    }
    sv('rect', { x: 118, y: 300, width: 9, height: 5, rx: 1, fill: '#7CE38E' }, g);
    sv('text', { x: 130, y: 305, class: 'rp-silk-s', text: 'ON' }, g);
    [[30, 316], [30, 120], [154, 316]].forEach(function (p) {
      sv('circle', { cx: p[0], cy: p[1], r: 6, fill: '#E3E9F1', stroke: '#C8D0DC', 'stroke-width': 2 }, g);
    });
    sv('text', { x: 36, y: 96, class: 'rp-silk-logo', text: 'DORO' }, g);
    sv('text', { x: 37, y: 113, class: 'rp-silk-s', text: '도로 보드' }, g);

    var pinY = {}, y = 62;
    var pinsG = sv('g', { class: 'rp-pins' }, g);
    groups.forEach(function (grp, gi) {
      if (gi) y += 26;
      var top = y;
      grp.pins.forEach(function (name, i) { pinY[name] = y + i * 26; });
      var bottom = y + (grp.pins.length - 1) * 26;
      sv('rect', { x: 176, y: top - 14, width: 24, height: bottom - top + 28, rx: 3, fill: '#191D27' }, g);
      sv('text', { x: 188, y: top - 19, class: 'rp-silk-s', 'text-anchor': 'middle', text: grp.t }, g);
      y = bottom + 26;
    });
    // 핀은 헤더 위에 그린다
    pinsG.parentNode.appendChild(pinsG);
    Object.keys(pinY).forEach(function (name) {
      var py = pinY[name];
      var pg = sv('g', { class: 'rp-pin', 'data-k': 'pin:' + name, 'data-probe': 'pin:' + name, tabindex: '0', role: 'button', 'aria-label': name + ' 핀' }, pinsG);
      sv('rect', { x: 128, y: py - 12, width: 76, height: 24, rx: 6, class: 'rp-pin-hit' }, pg);
      sv('rect', { x: SLOT_X - 5, y: py - 5, width: 10, height: 10, rx: 1.5, class: 'rp-pin-slot' }, pg);
      sv('text', { x: 168, y: py + 4, 'text-anchor': 'end', class: 'rp-pin-label', text: name }, pg);
      sv('circle', { cx: SLOT_X, cy: py, r: 1, class: 'rp-anchor', 'data-a': 'pin:' + name }, pg);
    });
    return pinY;
  }

  function drawBreadboard(c, svg) {
    var sv = c.sv;
    var g = sv('g', { class: 'rp-bb' }, svg);
    sv('rect', { x: 238, y: 112, width: 304, height: 222, rx: 9, fill: '#FBFCFE', stroke: '#D5DCE7', 'stroke-width': 1, filter: 'url(#rpShadow)' }, g);
    sv('rect', { x: 240, y: 218, width: 300, height: 12, fill: '#EDF1F7' }, g);
    var holes = sv('g', { fill: '#C4CCD9' }, g);
    for (var col = 0; col < 13; col++) {
      Object.keys(ROW).forEach(function (r) { sv('rect', { x: COL(col) - 2.6, y: ROW[r] - 2.6, width: 5.2, height: 5.2, rx: 1 }, holes); });
    }
  }

  /* 선: 보드 핀 → 브레드보드 구멍. 바꿀 수 있는 선만 data-k 를 단다 */
  function wirePath(a, b) {
    return 'M' + a.x + ' ' + a.y + ' C' + (a.x + 52) + ' ' + a.y + ' ' + (b.x - 46) + ' ' + b.y + ' ' + b.x + ' ' + b.y;
  }
  function makeWire(c, k, color, dark, label, hole, parent) {
    var sv = c.sv;
    var attrs = k ? { class: 'rp-wire', 'data-k': k, 'data-probe': k, tabindex: '0', role: 'button', 'aria-label': label } : { class: 'rp-wire kb-fixed', 'aria-hidden': 'true' };
    var w = sv('g', attrs, parent || c.S.el.gWires);
    var o = {
      g: w, hole: hole,
      shade: sv('path', { class: 'rp-wire-shade' }, w),
      body: sv('path', { class: 'rp-wire-body', stroke: color }, w),
      shine: sv('path', { class: 'rp-wire-shine' }, w),
      hit: sv('path', { class: 'rp-wire-hit' }, w),
      headA: sv('rect', { width: 12, height: 8, rx: 2, fill: dark }, w),
      headB: sv('rect', { width: 9, height: 9, rx: 2, fill: dark }, w),
      anchor: sv('circle', { r: 1, class: 'rp-anchor', 'data-a': k || '' }, w)
    };
    return o;
  }
  function placeWire(w, a) {
    var b = w.hole, d = wirePath(a, b);
    ['shade', 'body', 'shine', 'hit'].forEach(function (p) { w[p].setAttribute('d', d); });
    w.headA.setAttribute('x', a.x + 3); w.headA.setAttribute('y', a.y - 4);
    w.headB.setAttribute('x', b.x - 4.5); w.headB.setAttribute('y', b.y - 4.5);
    w.anchor.setAttribute('cx', (a.x + b.x) / 2); w.anchor.setAttribute('cy', (a.y + b.y) / 2);
  }
  function pinAt(c, pin) { return { x: SLOT_X, y: c.S.el.pinY[pin] }; }
  function wireTo(c, w, pin) {
    var to = pinAt(c, pin);
    var from = w.at || to;
    w.at = to;
    if (c.rm() || (from.x === to.x && from.y === to.y)) { placeWire(w, to); return; }
    var t0 = c.clock(), dur = 420, sess = c.S;
    (function step() {
      if (c.S !== sess) return;
      var t = Math.min(1, (c.clock() - t0) / dur);
      var e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      var lift = Math.sin(t * Math.PI) * 18;
      placeWire(w, { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e - lift });
      if (t < 1) requestAnimationFrame(step); else placeWire(w, to);
    })();
  }
  function fixedWire(c, color, dark, pin, hole) {
    var w = makeWire(c, null, color, dark, '', hole, c.S.el.gStatic);
    placeWire(w, pinAt(c, pin));
    return w;
  }

  /* 작은 정적 저항 (만질 수 없음) */
  function staticRes(c, x1, x2, y, bands) {
    var sv = c.sv, g = sv('g', { class: 'kb-res', 'aria-hidden': 'true' }, c.S.el.gStatic);
    var mid = (x1 + x2) / 2;
    sv('path', { d: 'M' + x1 + ' ' + y + ' H' + x2, stroke: '#A8B0BD', 'stroke-width': 2, 'stroke-linecap': 'round', fill: 'none' }, g);
    sv('rect', { x: mid - 15, y: y - 5.5, width: 30, height: 11, rx: 5.5, fill: '#E9D4A4' }, g);
    bands.forEach(function (b, i) { sv('rect', { x: mid - 9 + i * 5, y: y - 5.8, width: 3, height: 11.6, fill: b }, g); });
  }

  /* LED · 부저 (repair.js 그림을 가운데 x 만 옮겨 그린다) */
  function drawLed(c, cx, k, label) {
    var sv = c.sv, el = c.S.el;
    var g = sv('g', { class: 'rp-part rp-led', 'data-k': k, tabindex: '0', role: 'button', 'aria-label': label }, el.svg);
    var inner = sv('g', { class: 'rp-flip', style: 'transform-origin:' + cx + 'px 0' }, g);
    sv('path', { d: 'M' + (cx - 6) + ' 103 V113 L' + (cx - 12.5) + ' 120 L' + (cx - 11) + ' 136', class: 'rp-leg' }, inner);
    sv('path', { d: 'M' + (cx + 6) + ' 103 L' + (cx + 11) + ' 114 V136', class: 'rp-leg' }, inner);
    sv('text', { x: cx - 26, y: 119, class: 'rp-polar', text: '+' }, inner);
    var lensD = 'M' + (cx - 14) + ' 98 V67 A14 14 0 0 1 ' + (cx + 14) + ' 67 V98 Z';
    var lens = sv('path', { d: lensD, class: 'rp-led-lens' }, inner);
    sv('path', { d: lensD, fill: 'url(#rpLens)' }, inner);
    sv('path', { d: 'M' + (cx - 17) + ' 96 H' + (cx + 17) + ' V103 H' + (cx - 17) + ' Q' + (cx - 19) + ' 99.5 ' + (cx - 17) + ' 96 Z', class: 'rp-led-rim' }, inner);
    sv('ellipse', { cx: cx - 8, cy: 70, rx: 3, ry: 7.5, fill: '#fff', opacity: .72 }, inner);
    var core = sv('circle', { cx: cx, cy: 74, r: 9, class: 'rp-led-core' }, inner);
    sv('rect', { x: cx - 29, y: 46, width: 56, height: 94, class: 'rp-hit' }, g);
    sv('circle', { cx: cx, cy: 76, r: 1, class: 'rp-anchor', 'data-a': k }, g);
    return { g: g, lens: lens, core: core };
  }
  function drawBuzzer(c, cx) {
    var sv = c.sv, el = c.S.el;
    var g = el.part = sv('g', { class: 'rp-part rp-buzzer', 'data-k': 'part', tabindex: '0', role: 'button', 'aria-label': '부저' }, el.svg);
    var inner = sv('g', { class: 'rp-flip', style: 'transform-origin:' + cx + 'px 0' }, g);
    sv('path', { d: 'M' + (cx - 12) + ' 100 V112 L' + (cx - 22) + ' 120 V136', class: 'rp-leg' }, inner);
    sv('path', { d: 'M' + (cx + 12) + ' 100 L' + (cx + 22) + ' 114 V136', class: 'rp-leg' }, inner);
    sv('rect', { x: cx - 24, y: 68, width: 48, height: 33, rx: 4, fill: 'url(#rpBuzz)' }, inner);
    sv('ellipse', { cx: cx, cy: 68, rx: 24, ry: 7, fill: '#3B4150' }, inner);
    sv('ellipse', { cx: cx, cy: 68, rx: 4, ry: 1.6, fill: '#0C0E13' }, inner);
    sv('text', { x: cx - 19, y: 92, class: 'rp-polar rp-polar-buzz', text: '+' }, inner);
    sv('path', { d: 'M' + (cx - 22) + ' 101 H' + (cx + 22), stroke: '#0E1015', 'stroke-width': 1.4 }, inner);
    el.waves = sv('g', { class: 'rp-waves', fill: 'none' }, g);
    [0, 1, 2].forEach(function (i) {
      sv('path', { d: 'M' + (cx + 30 + i * 9) + ' ' + (58 - i * 6) + ' q' + (8 + i * 3) + ' ' + (16 + i * 6) + ' 0 ' + (34 + i * 12), style: '--i:' + i }, el.waves);
    });
    sv('rect', { x: cx - 32, y: 54, width: 64, height: 86, class: 'rp-hit' }, g);
    sv('circle', { cx: cx, cy: 84, r: 1, class: 'rp-anchor', 'data-a': 'part' }, g);
    return g;
  }

  /* 지금 상황 칩 (오른쪽 위): 하늘 · 손 · 레일 */
  function drawNowChip(c) {
    var sv = c.sv, el = c.S.el;
    var g = el.nowChip = sv('g', { class: 'kb-now', 'aria-hidden': 'true' }, el.svg);
    sv('rect', { x: 440, y: 4, width: 112, height: 34, rx: 10, class: 'kb-now-bg' }, g);
    el.nowIcon = sv('g', { class: 'kb-now-icon' }, g);
    el.nowText = sv('text', { x: 476, y: 26, class: 'kb-now-t' }, g);
  }
  function setNow(c, sc) {
    var el = c.S.el, f = c.S.fault;
    if (!el.nowChip || !sc) return;
    el.nowText.textContent = f.kit === 'mood' ? sc.name + ' · 빛 ' + sc.light : sc.name;
    var icon = '';
    if (f.kit === 'mood') {
      if (sc.id === 'day') icon = '<circle cx="458" cy="21" r="6" class="kb-sun"/><path d="M458 9v3M458 30v3M446 21h3M467 21h3M449.5 12.5l2 2M464.5 27.5l2 2M449.5 29.5l2-2M464.5 14.5l2-2" class="kb-ray"/>';
      else if (sc.id === 'dusk') icon = '<path d="M447 26h22" class="kb-ray"/><path d="M451 26a7 7 0 0 1 14 0" class="kb-sun"/>';
      else icon = '<path d="M462 12a9 9 0 1 0 4 13a7 7 0 1 1-4-13z" class="kb-moon"/>';
      c.S.el.panel.setAttribute('data-sky', sc.id);
    } else if (f.kit === 'sonar') {
      icon = '<path d="M452 30v-9a2 2 0 0 1 4 0v-4a2 2 0 0 1 4 0v3a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v6c0 4-3 6-7 6h-3c-3 0-6-2-6-4z" class="kb-hand"/>';
    } else {
      icon = '<rect x="447" y="15" width="22" height="11" rx="3" class="kb-car"/><circle cx="452" cy="28" r="2" class="kb-ray"/><circle cx="464" cy="28" r="2" class="kb-ray"/>';
    }
    el.nowIcon.innerHTML = icon;
  }

  var DRAW = {};

  /* 스마트 무드등: 조도센서(A핀) + LED(D핀) */
  DRAW.mood = function (c, svg) {
    var S = c.S, sv = c.sv, el = S.el;
    // 정적: 5V(빨강) → 센서 다리 · 10kΩ · GND(검정)
    fixedWire(c, '#D8423A', '#9E2B25', '5V', { x: COL(1), y: ROW.e });
    fixedWire(c, '#30364A', '#151821', 'GND', { x: COL(11), y: ROW.j });
    staticRes(c, COL(2), COL(4), ROW.c, ['#7A4A2A', '#1E1E22', '#F08A24']);
    staticRes(c, COL(9), COL(11), ROW.c, ['#D8423A', '#D8423A', '#7A4A2A']);
    // 센서 (보는 쪽을 돌릴 수 있다)
    var cx = 291;
    var sg = el.sensor = sv('g', { class: 'kb-sensor', 'data-k': 'sensor', tabindex: '0', role: 'button', 'aria-label': '조도센서' }, svg);
    sv('path', { d: 'M' + (cx - 5) + ' 96 L' + COL(1) + ' 136', class: 'rp-leg' }, sg);
    sv('path', { d: 'M' + (cx + 5) + ' 96 L' + COL(2) + ' 136', class: 'rp-leg' }, sg);
    var head = el.sensorHead = sv('g', { class: 'kb-aim', style: 'transform-origin:' + cx + 'px 96px' }, sg);
    el.beam = sv('path', { d: 'M' + cx + ' 58 L' + (cx - 12) + ' 22 M' + cx + ' 58 L' + (cx + 12) + ' 22', class: 'kb-beam' }, head);
    sv('circle', { cx: cx, cy: 74, r: 16, fill: 'url(#kbCds)', stroke: '#9C6A23', 'stroke-width': 1 }, head);
    sv('path', { d: 'M' + (cx - 9) + ' 68 h18 M' + (cx - 9) + ' 74 h18 M' + (cx - 9) + ' 80 h18 M' + (cx + 9) + ' 68 v6 M' + (cx - 9) + ' 74 v6', stroke: '#7A3F14', 'stroke-width': 1.6, fill: 'none' }, head);
    sv('circle', { cx: cx, cy: 74, r: 16, fill: 'url(#rpLens)' }, head);
    sv('path', { d: 'M' + (cx - 16) + ' 88 h32 v8 h-32 z', fill: '#D9DEE7' }, head);
    sv('rect', { x: cx - 26, y: 44, width: 52, height: 60, class: 'rp-hit' }, sg);
    sv('circle', { cx: cx, cy: 74, r: 1, class: 'rp-anchor', 'data-a': 'sensor' }, sg);
    el.sensorProbe = { x: cx + 20, y: 92 };
    el.sensorTag = sv('text', { x: cx, y: 118, 'text-anchor': 'middle', class: 'rp-tag-text kb-under' }, svg);
    // LED + 빛이 센서로 새는 길(센서가 LED 를 볼 때만 보임)
    el.halo = sv('circle', { class: 'rp-halo', cx: 445, cy: 74, r: 74, fill: 'url(#rpHalo)' }, svg);
    var led = drawLed(c, 445, 'part', 'LED');
    el.part = led.g;
    el.leak = sv('path', { d: 'M428 72 C392 52 340 56 306 70', class: 'kb-leak' }, svg);
    // 바꿀 수 있는 선
    el.wires.sense = makeWire(c, 'wire-sense', '#E8B51E', '#A57D0B', '노랑 센서 선', { x: COL(2), y: ROW.d });
    el.wires.led = makeWire(c, 'wire-led', '#F4893B', '#B9581D', '주황 LED 선', { x: COL(8), y: ROW.d });
    drawNowChip(c);
  };

  /* 초음파 피아노: 초음파 센서(Trig D7 · Echo D8) + 부저 */
  DRAW.sonar = function (c, svg) {
    var S = c.S, sv = c.sv, el = S.el;
    fixedWire(c, '#D8423A', '#9E2B25', '5V', { x: COL(0), y: ROW.e });
    fixedWire(c, '#30364A', '#151821', 'GND', { x: COL(11), y: ROW.j });
    var sg = el.sensor = sv('g', { class: 'kb-sensor kb-sonar', 'data-k': 'sensor', tabindex: '0', role: 'button', 'aria-label': '초음파 센서' }, svg);
    [0, 1, 2, 3].forEach(function (i) { sv('path', { d: 'M' + COL(i) + ' 92 V136', class: 'rp-leg' }, sg); });
    sv('rect', { x: 240, y: 44, width: 102, height: 50, rx: 5, fill: '#2F6FB2', filter: 'url(#rpSoft)' }, sg);
    [270, 312].forEach(function (x, i) {
      sv('circle', { cx: x, cy: 66, r: 17, fill: 'url(#kbCan)', stroke: '#7D889B', 'stroke-width': 1 }, sg);
      sv('circle', { cx: x, cy: 66, r: 11, fill: '#2B2F3A' }, sg);
      sv('circle', { cx: x, cy: 66, r: 11, fill: 'none', stroke: '#4A5160', 'stroke-dasharray': '1.5 2' }, sg);
      sv('text', { x: x, y: 98 - 2, 'text-anchor': 'middle', class: 'kb-silk', text: i ? 'R' : 'T' }, sg);
    });
    ['VCC', 'Trig', 'Echo', 'GND'].forEach(function (t, i) { sv('text', { x: COL(i), y: 126, 'text-anchor': 'middle', class: 'kb-legname', text: t }, sg); });
    sv('rect', { x: 236, y: 38, width: 110, height: 66, class: 'rp-hit' }, sg);
    sv('circle', { cx: 291, cy: 66, r: 1, class: 'rp-anchor', 'data-a': 'sensor' }, sg);
    el.sensorProbe = { x: 352, y: 60 };
    el.hand = sv('g', { class: 'kb-handmark', 'aria-hidden': 'true' }, svg);
    el.hand.innerHTML = '<path d="M283 30v-9a2 2 0 0 1 4 0v-4a2 2 0 0 1 4 0v3a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v6c0 4-3 6-7 6h-3c-3 0-6-2-6-4z"/><text x="306" y="28" class="kb-hand-t"></text>';
    el.handText = el.hand.querySelector('text');
    el.halo = sv('circle', { class: 'rp-halo', cx: 456, cy: 80, r: 74, fill: 'url(#rpHalo)' }, svg);
    drawBuzzer(c, 456);
    el.noteBubble = sv('g', { class: 'kb-note', 'aria-hidden': 'true' }, svg);
    sv('rect', { x: 488, y: 40, width: 34, height: 26, rx: 13, class: 'kb-note-bg' }, el.noteBubble);
    el.noteText = sv('text', { x: 505, y: 58, 'text-anchor': 'middle', class: 'kb-note-t' }, el.noteBubble);
    el.wires.trig = makeWire(c, 'wire-trig', '#4FB46B', '#2E7F45', '초록 Trig 선', { x: COL(1), y: ROW.d });
    el.wires.echo = makeWire(c, 'wire-echo', '#8A6FE0', '#5A44A8', '보라 Echo 선', { x: COL(2), y: ROW.e });
    el.wires.buzz = makeWire(c, 'wire-buzz', '#F4893B', '#B9581D', '주황 부저 선', { x: COL(9), y: ROW.d });
    drawNowChip(c);
  };

  /* 적외선 신호: 적외선 센서(D2/D4) + 빨강·초록 신호등(D10·D11 고정) */
  DRAW.ir = function (c, svg) {
    var S = c.S, sv = c.sv, el = S.el;
    fixedWire(c, '#D8423A', '#9E2B25', '5V', { x: COL(0), y: ROW.e });
    fixedWire(c, '#30364A', '#151821', 'GND', { x: COL(12), y: ROW.j });
    fixedWire(c, '#D8423A', '#9E2B25', 'D10', { x: COL(8), y: ROW.d });
    fixedWire(c, '#4FB46B', '#2E7F45', 'D11', { x: COL(10), y: ROW.e });
    // 레일 + 열차
    var rail = sv('g', { class: 'kb-rail', 'aria-hidden': 'true' }, svg);
    for (var x = 382; x < 548; x += 12) sv('rect', { x: x, y: 30, width: 4, height: 12, rx: 1, fill: '#B9A58C' }, rail);
    sv('path', { d: 'M376 32 H552 M376 40 H552', stroke: '#8F99A8', 'stroke-width': 2 }, rail);
    el.train = sv('g', { class: 'kb-train' }, rail);
    sv('rect', { x: 0, y: 14, width: 46, height: 16, rx: 5, class: 'kb-car' }, el.train);
    sv('rect', { x: 6, y: 17, width: 9, height: 6, rx: 1.5, fill: '#DCEBFF' }, el.train);
    sv('rect', { x: 20, y: 17, width: 9, height: 6, rx: 1.5, fill: '#DCEBFF' }, el.train);
    // 센서
    var cx = 291;
    var sg = el.sensor = sv('g', { class: 'kb-sensor', 'data-k': 'sensor', tabindex: '0', role: 'button', 'aria-label': '적외선 센서' }, svg);
    sv('path', { d: 'M' + (cx - 11) + ' 100 L' + COL(1) + ' 136', class: 'rp-leg' }, sg);
    sv('path', { d: 'M' + cx + ' 100 V136', class: 'rp-leg' }, sg);
    sv('path', { d: 'M' + (cx + 11) + ' 100 L' + COL(2) + ' 136', class: 'rp-leg' }, sg);
    var head = el.sensorHead = sv('g', { class: 'kb-aim', style: 'transform-origin:' + cx + 'px 100px' }, sg);
    el.beam = sv('path', { d: 'M' + cx + ' 56 L' + cx + ' 14', class: 'kb-beam kb-beam-ir' }, head);
    sv('rect', { x: cx - 20, y: 56, width: 40, height: 44, rx: 5, fill: '#1F2430', filter: 'url(#rpSoft)' }, head);
    sv('circle', { cx: cx - 8, cy: 66, r: 6, fill: '#DCE6F2', stroke: '#9AA6B8' }, head);
    sv('circle', { cx: cx + 8, cy: 66, r: 6, fill: '#3A2F45', stroke: '#6B5C7B' }, head);
    sv('rect', { x: cx - 12, y: 80, width: 24, height: 10, rx: 2, fill: '#2C3240' }, head);
    sv('rect', { x: cx - 28, y: 44, width: 56, height: 62, class: 'rp-hit' }, sg);
    sv('circle', { cx: cx, cy: 70, r: 1, class: 'rp-anchor', 'data-a': 'sensor' }, sg);
    el.sensorProbe = { x: cx + 26, y: 94 };
    el.sensorTag = sv('text', { x: cx, y: 118, 'text-anchor': 'middle', class: 'rp-tag-text kb-under' }, svg);
    // 신호등 (만질 수 없는 부품이지만 짝·아이가 가리킬 수 있다)
    var pg = el.part = sv('g', { class: 'rp-part kb-signal', 'data-k': 'part', tabindex: '0', role: 'button', 'aria-label': '신호등' }, svg);
    sv('path', { d: 'M' + COL(8) + ' 112 V136 M' + COL(10) + ' 112 V136', class: 'rp-leg' }, pg);
    sv('rect', { x: 436, y: 52, width: 44, height: 62, rx: 10, fill: '#232835', filter: 'url(#rpSoft)' }, pg);
    el.sigRed = sv('circle', { cx: 458, cy: 70, r: 10, class: 'kb-lamp kb-lamp-red' }, pg);
    el.sigGreen = sv('circle', { cx: 458, cy: 96, r: 10, class: 'kb-lamp kb-lamp-green' }, pg);
    sv('rect', { x: 430, y: 46, width: 56, height: 74, class: 'rp-hit' }, pg);
    sv('circle', { cx: 458, cy: 83, r: 1, class: 'rp-anchor', 'data-a': 'part' }, pg);
    el.wires.ir = makeWire(c, 'wire-ir', '#E8B51E', '#A57D0B', '노랑 센서 선', { x: COL(1), y: ROW.d });
    drawNowChip(c);
  };

  /* 도트 전광판: 8×8 도트 모듈(D6/D7 신호) + 목표 그림 카드(도트 자리에서만 그림이 보인다) */
  var DOT = { x: 324, y: 136, cell: 24, r: 8.5 };
  DRAW.dots = function (c, svg) {
    var S = c.S, sv = c.sv, el = S.el, f = S.fault;
    var H = f.picture.length, W = f.picture[0].length;
    var mine = S.role === 'circuit';
    // 모듈 (누르면 돌려 끼우기). 줄마다 'row:i' — 도트 자리는 목표와 비교, 코드 자리는 짝에게 가리키기
    var pg = el.part = sv('g', { class: 'rp-part kb-dotmod', 'data-k': 'part', 'data-probe': 'part', tabindex: '0', role: 'button', 'aria-label': '도트 모듈' }, svg);
    sv('rect', { x: 292, y: 110, width: 248, height: 228, rx: 10, class: 'kb-dotmod-pcb', filter: 'url(#rpShadow)' }, pg);
    sv('text', { x: 304, y: 127, class: 'kb-silk', text: 'DOT 8×8' }, pg);
    var handle = sv('g', { class: 'kb-dot-turn', 'aria-hidden': 'true' }, pg);
    sv('rect', { x: 452, y: 115, width: 80, height: 17, rx: 8.5 }, handle);
    sv('text', { x: 492, y: 127.5, 'text-anchor': 'middle', text: '⇋ 돌려 끼우기' }, handle);
    // 꽂는 곳(왼쪽 고정) · IN 표시(모듈 방향에 따라 왼쪽/오른쪽)
    [['VCC', 202], ['DIN', 226], ['GND', 250]].forEach(function (p) {
      sv('rect', { x: 292, y: p[1] - 4, width: 9, height: 8, rx: 1.5, fill: '#C3CAD6' }, pg);
    });
    el.inL = sv('text', { x: 306, y: 330, class: 'kb-dot-in', text: '◀ IN' }, pg);
    el.inR = sv('text', { x: 526, y: 330, 'text-anchor': 'end', class: 'kb-dot-in', text: 'IN ▶' }, pg);
    el.dots = [];
    for (var i = 0; i < H; i++) {
      var y = DOT.y + i * DOT.cell;
      var rg = sv('g', { class: 'kb-dotrow', 'data-k': 'row:' + i, tabindex: mine ? '0' : '-1', role: 'button', 'aria-label': (i + 1) + '번째 줄' }, pg);
      sv('rect', { x: DOT.x - 14, y: y - 12, width: W * DOT.cell + 4, height: DOT.cell, rx: 6, class: 'kb-dotrow-hit' }, rg);
      sv('text', { x: DOT.x - 18, y: y + 3.5, 'text-anchor': 'end', class: 'kb-dot-n', text: String(i + 1) }, rg);
      var row = [];
      for (var j = 0; j < W; j++) row.push(sv('circle', { cx: DOT.x + j * DOT.cell, cy: y, r: DOT.r, class: 'kb-dot' }, rg));
      el.dots.push(row);
    }
    sv('circle', { cx: DOT.x + (W - 1) * DOT.cell / 2, cy: DOT.y + (H - 1) * DOT.cell / 2, r: 1, class: 'rp-anchor', 'data-a': 'part' }, pg);
    // 고정 선: 5V · GND. 바꿀 수 있는 선: 초록 신호 선
    fixedWire(c, '#D8423A', '#9E2B25', '5V', { x: 292, y: 202 });
    fixedWire(c, '#30364A', '#151821', 'GND', { x: 292, y: 250 });
    el.wires.data = makeWire(c, 'wire-data', '#4FB46B', '#2E7F45', '초록 신호 선', { x: 292, y: 226 });
    // 목표 그림 카드
    var tg = el.target = sv('g', { class: 'kb-target' + (mine ? '' : ' is-hidden'), 'data-k': 'target', 'aria-label': mine ? '목표 그림 · ' + (f.pictureName || '') : '목표 그림 · 도트 자리에서만 보여요' }, svg);
    sv('rect', { x: 292, y: 4, width: 248, height: 100, rx: 10, class: 'kb-target-bg' }, tg);
    sv('text', { x: 306, y: 30, class: 'kb-target-t', text: '목표 그림' }, tg);
    sv('text', { x: 306, y: 50, class: 'kb-target-s', text: mine ? (f.pictureName || '') : '도트 자리에서만' }, tg);
    sv('text', { x: 306, y: 66, class: 'kb-target-s', text: mine ? '이대로 떠야 해요' : '보여요' }, tg);
    var tc = 10.5, tx = 446, ty = 12;
    if (mine) {
      f.picture.forEach(function (bits, i) {
        bits.split('').forEach(function (b, j) {
          sv('circle', { cx: tx + j * tc + tc / 2, cy: ty + i * tc + tc / 2, r: 4, class: 'kb-tdot' + (b === '1' ? ' is-on' : '') }, tg);
        });
      });
    } else {
      sv('rect', { x: tx, y: ty, width: W * tc, height: H * tc, rx: 6, class: 'kb-target-cover' }, tg);
      sv('text', { x: tx + W * tc / 2, y: ty + H * tc / 2 + 11, 'text-anchor': 'middle', class: 'kb-target-q', text: '?' }, tg);
    }
  };

  /* 도트 모듈에 그림 칠하기 (grid = '0'/'1' 줄 배열, 없으면 모두 끔) */
  function paintDots(c, grid) {
    var el = c.S.el;
    if (!el.dots) return;
    el.dots.forEach(function (row, i) {
      var bits = grid ? grid[i] || '' : '';
      row.forEach(function (d, j) { d.classList.toggle('is-on', bits.charAt(j) === '1'); });
    });
  }
  function liveGrid(c) { var r = c.S.fault.sim(c.S.st)[0]; return r && r.grid; }

  /* 그리기 갱신 */
  function renderCircuit(c) {
    var S = c.S, s = S.st, f = S.fault, el = S.el;
    var pinsOn = {};
    if (f.kit === 'mood') {
      wireTo(c, el.wires.sense, s.sensePin);
      wireTo(c, el.wires.led, s.ledPin);
      pinsOn[s.sensePin] = 'is-sig'; pinsOn[s.ledPin] = 'is-sig';
      el.part.classList.toggle('is-flipped', !!s.ledFlip);
      el.part.setAttribute('aria-label', 'LED' + (s.ledFlip ? ' · 긴 다리가 오른쪽' : ' · 긴 다리가 왼쪽') + (S.role === 'circuit' ? ' · 눌러서 뒤집기' : ''));
      el.sensorHead.style.transform = s.sensorFace === 'led' ? 'rotate(62deg)' : 'rotate(0deg)';
      el.sensor.classList.toggle('is-facing-led', s.sensorFace === 'led');
      el.sensorTag.textContent = s.sensorFace === 'led' ? '보는 곳: LED 쪽' : '보는 곳: 하늘';
      el.sensor.setAttribute('aria-label', '조도센서 · ' + el.sensorTag.textContent + (S.role === 'circuit' ? ' · 눌러서 돌리기' : ''));
    } else if (f.kit === 'sonar') {
      wireTo(c, el.wires.trig, s.sonarSwap ? 'D8' : 'D7');
      wireTo(c, el.wires.echo, s.sonarSwap ? 'D7' : 'D8');
      wireTo(c, el.wires.buzz, s.buzzPin);
      pinsOn.D7 = 'is-sig'; pinsOn.D8 = 'is-sig'; pinsOn[s.buzzPin] = 'is-sig';
      el.part.classList.toggle('is-flipped', !!s.buzzFlip);
      el.part.setAttribute('aria-label', '부저' + (s.buzzFlip ? ' · + 다리가 오른쪽' : ' · + 다리가 왼쪽') + (S.role === 'circuit' ? ' · 눌러서 뒤집기' : ''));
      el.sensor.classList.toggle('is-swapped', !!s.sonarSwap);
    } else if (f.kit === 'ir') {
      wireTo(c, el.wires.ir, s.irPin);
      pinsOn[s.irPin] = 'is-sig'; pinsOn.D10 = 'is-sig'; pinsOn.D11 = 'is-sig';
      el.sensorHead.style.transform = s.irAim === 'rail' ? 'rotate(58deg)' : 'rotate(0deg)';
      el.sensorTag.textContent = s.irAim === 'rail' ? '보는 곳: 레일' : '보는 곳: 하늘';
      el.sensor.setAttribute('aria-label', '적외선 센서 · ' + el.sensorTag.textContent + (S.role === 'circuit' ? ' · 눌러서 돌리기' : ''));
    } else if (f.kit === 'dots') {
      wireTo(c, el.wires.data, s.dataPin);
      pinsOn[s.dataPin] = 'is-sig';
      el.part.classList.toggle('is-turned', !!s.panelFlip);
      el.inL.style.display = s.panelFlip ? 'none' : '';
      el.inR.style.display = s.panelFlip ? '' : 'none';
      el.part.setAttribute('aria-label', '도트 모듈 · IN 표시가 ' + (s.panelFlip ? '오른쪽' : '왼쪽') + (S.role === 'circuit' ? ' · 눌러서 돌려 끼우기' : ''));
      // 지금 코드가 그리는 그림이 늘 보인다 (가상 시험 땐 react 가 더 밝게)
      if (!S.playing) paintDots(c, liveGrid(c));
    }
    c.$$('.rp-pin', el.svg).forEach(function (p) {
      var k = p.getAttribute('data-k').slice(4);
      p.classList.toggle('is-sig', pinsOn[k] === 'is-sig');
      p.classList.toggle('is-gnd', k === 'GND');
    });
    if (!S.playing) setNow(c, nowScenario(f));
  }

  function nowScenario(f) {
    var kit = DL.KITS[f.kit];
    return f.scenarios.filter(function (x) { return x.id === kit.now; })[0] || f.scenarios[0];
  }

  /* ───────────────────────── 블록 코드 ───────────────────────── */
  function buildCode(c) {
    var S = c.S, f = S.fault, h = c.h;
    var pane = h('section', { class: 'rp-pane rp-code kb-code' + (S.role === 'code' ? ' is-mine' : ' is-theirs'), 'data-owner': 'code',
      'aria-label': '블록 코드 · ' + (S.role === 'code' ? '내 담당' : S.partner.name + ' 담당') });
    pane.appendChild(c.lockBadge('code'));
    S.el.lines = h('div', { class: 'kb-blocks', role: 'group', 'aria-label': '블록' });
    var card = h('div', { class: 'rp-codecard kb-codecard' },
      h('div', { class: 'rp-tabbar' },
        h('span', { class: 'rp-file', text: L(c).file }),
        h('span', { class: 'rp-upload', text: '도로 보드에 올라가요' })),
      S.el.lines);
    pane.appendChild(card);
    pane.appendChild(buildScenarios(c));
    return pane;
  }

  function chip(c, key) {
    var S = c.S, f = S.fault, v = S.st[key];
    if (!f.options[key]) return c.h('span', { class: 'kb-val', text: chipText(key, v) });
    return c.h('button', { class: 'rp-chip kb-chip', type: 'button', 'data-k': 'blk:' + key, 'data-key': key, 'data-pop-owner': '1',
      'aria-haspopup': 'listbox', 'aria-label': chipLabel(key) + ' ' + valueLabel(key, v), tabindex: S.role === 'code' ? '0' : '-1' },
      c.h('span', { class: 'rp-chip-v', text: chipText(key, v) }));
  }
  function add(node, kids) {
    kids.forEach(function (k) { if (k == null) return; node.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });
    return node;
  }
  // 블록 하나: cat = start | flow | judge | hw
  function blk(c, cat, kids, inner) {
    var b = c.h('div', { class: 'kb-blk kb-' + cat });
    add(b, [add(c.h('div', { class: 'kb-row' }), kids)]);
    if (inner) b.appendChild(add(c.h('div', { class: 'kb-mouth' }), inner));
    return b;
  }
  function elseRow(c, kids, inner) {
    var b = c.h('div', { class: 'kb-else' });
    add(b, [add(c.h('div', { class: 'kb-row' }), kids)]);
    if (inner) b.appendChild(add(c.h('div', { class: 'kb-mouth' }), inner));
    return b;
  }
  function word(c, t) { return c.h('span', { class: 'kb-w', text: t }); }
  function slot(c, kids) { return add(c.h('span', { class: 'kb-slot' }), kids); }

  var BLOCKS = {
    mood: function (c) {
      var s = c.S.st;
      var cond = blk(c, 'flow', [word(c, '만약'), slot(c, [chip(c, 'readPin'), word(c, '빛 값')]), chip(c, 'op'), chip(c, 'limit'), word(c, '이라면')],
        [blk(c, 'hw', [chip(c, 'outPin'), word(c, 'LED 켜기')])]);
      cond.appendChild(elseRow(c, [word(c, '아니면')], [blk(c, 'hw', [chip(c, 'outPin'), word(c, 'LED 끄기')])]));
      return [blk(c, 'start', [word(c, '시작하기를 눌렀을 때')]), blk(c, 'flow', [word(c, '계속 반복하기')], [cond])];
    },
    sonar: function (c) {
      var cond = blk(c, 'flow', [word(c, '만약'), slot(c, [word(c, '초음파 거리')]), word(c, '<'), chip(c, 'cutA'), word(c, 'cm 이라면')],
        [blk(c, 'hw', [chip(c, 'outPin'), word(c, '부저'), c.h('b', { class: 'kb-note-w', text: '도' }), word(c, '소리')])]);
      cond.appendChild(elseRow(c, [word(c, '아니면 만약'), slot(c, [word(c, '초음파 거리')]), word(c, '<'), chip(c, 'cutB'), word(c, 'cm 이라면')],
        [blk(c, 'hw', [chip(c, 'outPin'), word(c, '부저'), c.h('b', { class: 'kb-note-w', text: '미' }), word(c, '소리')])]));
      cond.appendChild(elseRow(c, [word(c, '아니면')], [blk(c, 'hw', [chip(c, 'outPin'), word(c, '부저'), c.h('b', { class: 'kb-note-w', text: '솔' }), word(c, '소리')])]));
      return [blk(c, 'start', [word(c, '시작하기를 눌렀을 때')]),
        blk(c, 'flow', [word(c, '계속 반복하기')], [cond])];
    },
    ir: function (c) {
      var s = c.S.st;
      var other = s.thenColor === 'red' ? 'green' : 'red';
      var cond = blk(c, 'flow', [word(c, '만약'), slot(c, [chip(c, 'readPin'), word(c, '적외선 감지됨')]), word(c, '이라면')],
        [blk(c, 'hw', [word(c, '신호'), chip(c, 'thenColor'), word(c, '켜기')])]);
      cond.appendChild(elseRow(c, [word(c, '아니면')], [blk(c, 'hw', [word(c, '신호'), c.h('span', { class: 'kb-val', text: COLOR_KO[other] }), word(c, '켜기')])]));
      return [blk(c, 'start', [word(c, '시작하기를 눌렀을 때')]), blk(c, 'flow', [word(c, '계속 반복하기')], [cond])];
    },
    // 그림 줄 8개(●켜기 ○끄기) → 1줄부터 N줄까지 차례로 켠다. 고칠 수 있는 줄만 칩
    dots: function (c) {
      var f = c.S.fault;
      var lines = c.h('div', { class: 'kb-dotlines', role: 'group', 'aria-label': '그림 줄' });
      f.picture.forEach(function (_, i) {
        lines.appendChild(c.h('span', { class: 'kb-dotline', 'data-k': 'line:' + i },
          c.h('i', { class: 'kb-dotline-n', text: (i + 1) + '줄' }), chip(c, 'r' + i)));
      });
      return [blk(c, 'start', [word(c, '시작하기를 눌렀을 때')]),
        blk(c, 'hw', [word(c, '그림 줄 ' + f.picture.length + '개 만들기'), word(c, '(● 켜기 ○ 끄기)')], [lines]),
        blk(c, 'flow', [word(c, '줄을 1부터'), chip(c, 'rows'), word(c, '까지 반복하기')],
          [blk(c, 'hw', [chip(c, 'outPin'), word(c, '전광판에 그 줄 켜기')])])];
    }
  };

  function renderCode(c) {
    var S = c.S, box = S.el.lines;
    var flash = box.dataset.flash || '';
    box.innerHTML = '';
    BLOCKS[S.fault.kit](c).forEach(function (b) { box.appendChild(b); });
    if (flash) {
      var key = flash.split('|')[0], by = flash.split('|')[1];
      c.$$('[data-key="' + key + '"]', box).forEach(function (ch) { ch.classList.add('is-changed'); if (by === 'them') ch.classList.add('by-mate'); });
    }
  }

  /* 시험 상황 카드: 무엇을 해야 통과인지 늘 보인다 (처음 아이에게 목표) */
  function buildScenarios(c) {
    var S = c.S, f = S.fault, h = c.h;
    var want = wantWords(c);
    var list = h('ol', { class: 'kb-scen-list' });
    S.el.scen = f.scenarios.map(function (sc) {
      var li = h('li', { class: 'kb-scen-item', 'data-scen': sc.id, 'aria-label': sc.name + '에는 ' + (want[sc.want] || sc.want) },
        h('span', { class: 'kb-scen-name', text: sc.name }),
        h('b', { class: 'kb-scen-want', text: want[sc.want] || sc.want }),
        h('span', { class: 'kb-scen-got', 'aria-live': 'polite' }),
        h('i', { class: 'kb-scen-mark', 'aria-hidden': 'true', html: '<svg viewBox="0 0 12 12" width="11" height="11"><path d="M2.2 6.4l2.4 2.4 5.2-5.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>' }));
      list.appendChild(li);
      return li;
    });
    var title = f.kit === 'sonar' ? '악보' : f.kit === 'dots' ? '전광판' : '시험 상황';
    return h('div', { class: 'kb-scen', 'data-k': 'scen' }, h('span', { class: 'kb-scen-title', text: title }), list);
  }

  // 시험 상황 기대 · 결과 낱말. 도트는 목표 이름(예: D 글자)을 쓴다 — 그림 자체는 도트 자리에만
  function wantWords(c) {
    var f = c.S.fault, w = L(c).want, out = {};
    Object.keys(w).forEach(function (k) { out[k] = w[k]; });
    if (f.kit === 'dots' && f.pictureName) out.match = f.pictureName;
    return out;
  }
  function gotWord(c, sc, r) {
    var f = c.S.fault;
    if (f.kit === 'mood') return { on: '켜짐', off: '꺼짐', flicker: '깜빡임' }[r.got];
    if (f.kit === 'sonar') return r.got === '없음' ? '소리 없음' : r.got;
    if (f.kit === 'dots') return wantWords(c)[r.got] || r.got;
    return COLOR_KO[r.got];
  }

  /* 가상 시험 재생: 상황마다 판이 실제로 어떻게 움직이는지 보여 준다 */
  function react(c, result) {
    var S = c.S, f = S.fault, el = S.el;
    var sims = result.scenarios || f.sim(S.st);
    var step = c.rm() ? 260 : 560;
    S.playing = true;
    el.scen.forEach(function (li) { li.className = 'kb-scen-item'; c.$('.kb-scen-got', li).textContent = ''; });
    sims.forEach(function (r, i) {
      c.later(i * step, function () {
        var sc = f.scenarios[i];
        var li = el.scen[i];
        el.scen.forEach(function (x) { x.classList.remove('is-run'); });
        li.classList.add('is-run', r.ok ? 'is-ok' : 'is-bad');
        c.$('.kb-scen-got', li).textContent = gotWord(c, sc, r);
        setNow(c, sc);
        showOutput(c, r, sc);
      });
    });
    c.later(sims.length * step + 200, function () {
      el.scen.forEach(function (x) { x.classList.remove('is-run'); });
      S.playing = false;
      if (!result.pass) { clearOutput(c); setNow(c, nowScenario(f)); if (f.kit === 'dots') paintDots(c, liveGrid(c)); }
      else { var last = sims[sims.length - 1]; setNow(c, f.scenarios[sims.length - 1]); showOutput(c, last, f.scenarios[sims.length - 1], true); }
    });
  }

  function clearOutput(c) {
    var el = c.S.el;
    el.panel.classList.remove('is-lit', 'is-lit-dim', 'is-sounding', 'kb-flicker', 'kb-red', 'kb-green', 'kb-dots-show');
    if (el.train) el.train.classList.remove('is-in');
    if (el.noteBubble) el.noteBubble.classList.remove('is-on');
  }

  function showOutput(c, r, sc, keep) {
    var S = c.S, f = S.fault, el = S.el;
    clearOutput(c);
    if (f.kit === 'mood') {
      if (r.got === 'on') el.panel.classList.add('is-lit');
      else if (r.got === 'flicker') el.panel.classList.add('kb-flicker');
      el.leak.classList.toggle('is-on', S.st.sensorFace === 'led' && r.got === 'flicker' && r.lit);
    } else if (f.kit === 'sonar') {
      el.hand.setAttribute('transform', 'translate(0 ' + (sc.cm === 5 ? 20 : sc.cm === 15 ? 6 : -8) + ')');
      el.handText.textContent = sc.cm + 'cm';
      el.hand.classList.add('is-on');
      if (r.hz) {
        el.panel.classList.add('is-sounding');
        el.noteText.textContent = r.got;
        el.noteBubble.classList.add('is-on');
        c.sound('tone', r.hz, keep ? 900 : 420, 'triangle', 0.1);
      }
    } else if (f.kit === 'ir') {
      if (sc.train) el.train.classList.add('is-in');
      el.panel.classList.add(r.got === 'red' ? 'kb-red' : 'kb-green');
    } else if (f.kit === 'dots') {
      paintDots(c, r.grid);
      el.panel.classList.add('kb-dots-show');
    }
  }

  /* ───────────────────────── 아이 쪽 조작 ───────────────────────── */
  function ownAction(c, k) {
    var S = c.S, s = S.st, f = S.fault;
    c.closePop();
    if (S.role === 'code') {
      if (k.indexOf('blk:') === 0) c.openChipPop(k.slice(4));
      return;
    }
    var can = function (key) { return !!f.options[key]; };
    var hint = c.circuitHint;
    if (k.indexOf('pin:') === 0) {
      var pin = k.slice(4);
      if (pin === '5V' || pin === 'GND') { hint(pin + ' 선은 그대로 둬도 돼요'); return; }
      if (f.kit === 'mood') {
        if (pin.charAt(0) === 'A') {
          if (!can('sensePin')) { hint('센서 선은 그대로 둬도 돼요'); return; }
          if (pin === s.sensePin) { hint('노랑 센서 선이 이미 ' + pin + '에 꽂혀 있어요'); return; }
          c.change('sensePin', pin, 'me'); hint('노랑 센서 선을 ' + c.ro(pin) + ' 옮겼어요'); return;
        }
        if (!can('ledPin')) { hint('LED 선은 그대로 둬도 돼요'); return; }
        if (pin === s.ledPin) { hint('주황 LED 선이 이미 ' + pin + '에 꽂혀 있어요'); return; }
        c.change('ledPin', pin, 'me'); hint('주황 LED 선을 ' + c.ro(pin) + ' 옮겼어요'); return;
      }
      if (f.kit === 'sonar') {
        if (pin === 'D7' || pin === 'D8') {
          if (!can('sonarSwap')) { hint('센서 선은 그대로 둬도 돼요'); return; }
          c.change('sonarSwap', !s.sonarSwap, 'me'); hint('Trig·Echo 선을 서로 바꿔 꽂았어요'); return;
        }
        if (!can('buzzPin')) { hint('부저 선은 그대로 둬도 돼요'); return; }
        if (pin === s.buzzPin) { hint('주황 부저 선이 이미 ' + pin + '에 꽂혀 있어요'); return; }
        c.change('buzzPin', pin, 'me'); hint('주황 부저 선을 ' + c.ro(pin) + ' 옮겼어요'); return;
      }
      if (f.kit === 'ir') {
        if (pin === 'D10' || pin === 'D11') { hint('신호등 선은 그대로 둬도 돼요'); return; }
        if (!can('irPin')) { hint('센서 선은 그대로 둬도 돼요'); return; }
        if (pin === s.irPin) { hint('노랑 센서 선이 이미 ' + pin + '에 꽂혀 있어요'); return; }
        c.change('irPin', pin, 'me'); hint('노랑 센서 선을 ' + c.ro(pin) + ' 옮겼어요'); return;
      }
      if (f.kit === 'dots') {
        if (!can('dataPin')) { hint('신호 선은 그대로 둬도 돼요'); return; }
        if (pin === s.dataPin) { hint('초록 신호 선이 이미 ' + pin + '에 꽂혀 있어요'); return; }
        c.change('dataPin', pin, 'me'); hint('초록 신호 선을 ' + c.ro(pin) + ' 옮겼어요'); return;
      }
    }
    if (k.indexOf('row:') === 0 && f.picture) {
      // 도트 자리만 목표 그림을 본다: 한 줄을 눌러 목표와 지금을 나란히 (짝에게 말로 알려 줄 거리)
      var ri = +k.slice(4), want = f.picture[ri] || '', now = (liveGrid(c) || [])[ri] || '';
      hint((ri + 1) + '번째 줄 · 목표 ' + dots(want) + ' · 지금 ' + dots(now) + (want === now ? ' · 같아요' : ' · 달라요'));
      var lc = c.centerOf('line:' + ri);
      if (lc) c.ring(lc, 'me');
      return;
    }
    if (k === 'target') { hint('목표 그림은 내 자리에서만 보여요. 다른 줄은 짝에게 말로 알려 줘요'); return; }
    if (k === 'wire-trig' || k === 'wire-echo') {
      if (!can('sonarSwap')) { hint('센서 선은 그대로 둬도 돼요'); return; }
      c.change('sonarSwap', !s.sonarSwap, 'me'); hint('Trig·Echo 선을 서로 바꿔 꽂았어요'); return;
    }
    if (k.indexOf('wire-') === 0) { hint('옮길 핀을 누르면 선이 그쪽으로 가요'); return; }
    if (k === 'part') {
      if (f.kit === 'mood' && can('ledFlip')) { c.change('ledFlip', !s.ledFlip, 'me'); hint('LED를 뒤집었어요'); return; }
      if (f.kit === 'sonar' && can('buzzFlip')) { c.change('buzzFlip', !s.buzzFlip, 'me'); hint('부저를 뒤집었어요'); return; }
      if (f.kit === 'dots' && can('panelFlip')) {
        var turned = !s.panelFlip;
        c.change('panelFlip', turned, 'me');
        hint(turned ? '모듈을 돌려 끼웠어요 · IN 표시가 오른쪽' : '모듈을 돌려 끼웠어요 · IN 표시가 왼쪽');
        return;
      }
      if (f.kit === 'dots') { hint('모듈은 그대로 둬도 돼요'); return; }
      hint('신호등은 그대로 둬도 돼요'); return;
    }
    if (k === 'sensor') {
      if (f.kit === 'mood' && can('sensorFace')) { c.change('sensorFace', s.sensorFace === 'sky' ? 'led' : 'sky', 'me'); hint(S.st.sensorFace === 'sky' ? '센서를 하늘 쪽으로 돌렸어요' : '센서를 LED 쪽으로 돌렸어요'); return; }
      if (f.kit === 'ir' && can('irAim')) { c.change('irAim', s.irAim === 'rail' ? 'sky' : 'rail', 'me'); hint(S.st.irAim === 'rail' ? '센서 눈을 레일 쪽으로 돌렸어요' : '센서 눈을 하늘 쪽으로 돌렸어요'); return; }
      if (f.kit === 'sonar') { hint('Trig·Echo 선을 누르면 두 선을 서로 바꿔 꽂아요'); return; }
      hint('센서는 그대로 둬도 돼요');
    }
  }

  /* ───────────────────────── 개념 카드 (처음 아이 길) ─────────────────────────
     제목 옆 칩 = 내 자리 분야(능력치가 오르는 칸) + 개념 이름. 수업 레벨은 보지 않는다 (기획/24) */
  function decorate(c) {
    var S = c.S, f = S.fault, h = c.h, el = S.el;
    var field = f.fields && f.fields[S.role];
    var fname = field ? fieldName(field) : '';
    var cname = conceptName(f);
    var btn = h('button', { class: 'kb-lv', type: 'button', 'aria-haspopup': 'dialog',
      'aria-label': '개념 카드 · ' + cname + (fname ? ' · 내 자리 ' + seatName(f, S.role) + ' · ' + fname : ''),
      onclick: function () { openCard(c); } },
      fname ? h('b', { class: 'kb-lv-field', 'data-field': field, text: fname }) : null,
      h('span', { text: cname }));
    var title = c.$('.rp-title', el.panel);
    if (title) title.appendChild(btn);
    el.lvBtn = btn;
    var seen = (DL.state && DL.state.player && DL.state.player.seenCards) || [];
    if (seen.indexOf(f.conceptId) < 0) c.later(c.rm() ? 50 : 420, function () { openCard(c, true); });
  }

  function openCard(c, first) {
    var S = c.S, f = S.fault, h = c.h, el = S.el;
    if (!f.card || el.card) return;
    var close = function () {
      if (!el.card) return;
      el.card.remove(); el.card = null;
      var p = DL.state && DL.state.player;
      if (p) { p.seenCards = p.seenCards || []; if (p.seenCards.indexOf(f.conceptId) < 0) p.seenCards.push(f.conceptId); }
      if (el.lvBtn) el.lvBtn.focus();
    };
    var lines = h('ul', { class: 'kb-card-lines' });
    f.card.lines.forEach(function (t) { lines.appendChild(h('li', { text: t })); });
    var ok = h('button', { class: 'kb-card-ok', type: 'button', onclick: close }, first ? '알겠어요, 고치러 가요' : '닫기');
    el.card = h('div', { class: 'kb-card', role: 'dialog', 'aria-modal': 'false', 'aria-label': '개념 카드 · ' + f.card.title },
      h('div', { class: 'kb-card-head' },
        h('small', { text: '개념 카드 · ' + f.card.kitName }),
        h('b', { text: f.card.title })),
      lines,
      h('p', { class: 'kb-card-foot', text: first ? '처음 봐도 괜찮아요. 막히면 짝과 네이티가 도와줘요.' : '' }),
      h('div', { class: 'kb-card-acts' }, ok));
    el.stage.appendChild(el.card);
    c.later(30, function () { if (el.card) ok.focus(); });
  }

  /* ───────────────────────── 말하기 칩 ───────────────────────── */
  function contextChips(c) {
    var S = c.S, f = S.fault, B = S.bot, out = [];
    if (S.solved || S.testing) return out;
    var issues = f.issues(S.st);
    var has = function (id) { return issues.some(function (i) { return i.id === id; }); };
    if (S.net) {
      // 진짜 짝: 짝 쪽에서 멈췄으면 무엇을 부탁할지 짧은 말로 (말은 빠른 말로 짝에게 간다)
      var st = S.lastStop;
      var it = st && !st.pass && issues.filter(function (i) { return i.id === st.why; })[0];
      if (it && it.side !== S.role && f.asks[it.id]) out.push({ text: f.asks[it.id].chip, intent: 'tell' });
    } else {
      if (B.offer && has(B.offer.id)) out.push(B.offer.chip);
      if (B.asked && has(B.asked) && f.asks[B.asked]) out.push({ text: f.asks[B.asked].chip, intent: 'fix:' + B.asked });
    }
    if (S.meter.last && S.meter.lastBy === 'me' && !S.meter.told && S.meter.last.text) {
      out.push({ text: S.meter.last.label + ' ' + S.meter.last.text.split(' · ')[0], intent: 'tell-reading' });
    }
    var stop = S.lastStop;
    var side = stop && issues.filter(function (i) { return i.id === stop.why; })[0];
    if (stop && !stop.pass && side && side.side === S.role && out.length < 3) out.push({ text: '어디가 이상해?', intent: 'ask-hint' });
    var seen = {};
    return out.filter(function (x) { if (!x || seen[x.text]) return false; seen[x.text] = 1; return true; });
  }

  /* ───────────────────────── 짝 봇 (키트) ─────────────────────────
     repair.js 의 봇과 같은 약속: 자기 쪽만 고친다 · 아이가 알려 주거나 25초 넘게 조용할 때만 · 아이 쪽은 힌트 두 단계 */
  var bot = {};

  bot.intro = function (c) {
    var S = c.S, f = S.fault, B = S.bot;
    c.botRun(function () {
      var mine = seatName(f, S.botRole), yours = seatName(f, S.role);
      var first = f.practice
        ? (S.botRole === 'code' ? '왔다! 이건 연습 판이래. 센서 쪽만 고치면 돼, 응원할게!' : '왔다! 이건 연습 판이래. 센서는 내가 볼게')
        : '왔다! 난 ' + mine + ' 볼게. ' + yours + ' 쪽 부탁해';
      return c.wait(c.rand(700, 1100)).then(function () { return c.botSay(first, 200); })
        .then(function () { return c.botSay(L(c).goal, 700); })
        .then(function () { B.introDone = true; B.lastSelf = c.clock(); c.cursorHome(); });
    });
  };

  function hint(c, asked, id, prefix) {
    var S = c.S, f = S.fault, B = S.bot;
    id = id || (S.lastStop && S.lastStop.why);
    if (!id) { if (asked) c.botReply('아직 시험 전이라 잘 모르겠어. 가상 시험 한번 돌려 볼까?'); return; }
    var list = f.hints[id] || [];
    var n = B.hint[id] || 0;
    if (n >= list.length) { if (asked) c.botReply('나도 더는 모르겠어… 측정기로 같이 재 볼까?'); return; }
    B.hint[id] = n + 1;
    B.lastHintAt = c.clock();
    var it = f.issues(S.st).filter(function (i) { return i.id === id; })[0];
    var cc = n >= 1 && it ? c.centerOf(it.target) : null;
    c.botRun(function () { return c.botSay((prefix || '') + list[n]).then(function () { if (cc) c.ring(cc, 'them'); }); });
  }

  function fixChain(c, id) {
    var S = c.S, f = S.fault;
    var p = f.fix(id, S.botRole, S.st);
    if (!p) return Promise.resolve(false);
    var keys = Object.keys(p);
    var chain = Promise.resolve();
    keys.forEach(function (k) { chain = chain.then(function () { if (c.S) return c.botChange(k, p[k]); }); });
    return chain.then(function () { return true; });
  }

  function doFix(c, id, announce) {
    var S = c.S, f = S.fault, B = S.bot;
    var it = f.issues(S.st).filter(function (i) { return i.id === id; })[0];
    if (!it) { c.botReply('어, 그건 이미 괜찮아 보여'); return; }
    if (it.side !== S.botRole && it.side !== 'either') { c.botReply('그건 네 쪽이야. ' + ((f.hints[id] || [])[1] || '')); return; }
    B.lastSelf = c.clock();
    c.botRun(function () {
      return (announce ? c.botSay(c.pick(['알았어!', '오케이, 해 볼게', '응, 바꿔 볼게']), 200) : Promise.resolve())
        .then(function () { return fixChain(c, id); })
        .then(function (done) { return done ? c.botSay(c.pick(['바꿨어!', '됐다, 바꿨어', '이제 어때?']), 200) : null; });
    });
  }

  bot.onTest = function (c, result) {
    var S = c.S, f = S.fault, B = S.bot;
    var it = f.issues(S.st).filter(function (i) { return i.id === result.why; })[0];
    if (!it) return;
    B.lastSelf = c.clock();
    B.noticed[it.id] = true;
    var cell = c.CELL_NAMES[result.stopCell];
    if (it.side === 'either') {
      c.botRun(function () {
        return c.botSay(cell + '에서 멈췄어. ' + f.hints[it.id][0] + '. 내 쪽에서 맞출까?', 400).then(function () {
          B.offer = { id: it.id, chip: { text: '응, 네가 맞춰 줘', intent: 'fix:' + it.id } };
          c.renderContext();
        });
      });
      return;
    }
    if (it.side === S.botRole) {
      c.botRun(function () {
        return c.wait(300).then(function () {
          var cc = c.centerOf(result.target); if (cc) c.ring(cc, 'them');
          return c.botSay((f.asks[it.id] && f.asks[it.id].say) || '어, 내 쪽인가? 잠깐 볼게', 400);
        }).then(function () { B.asked = it.id; c.renderContext(); });
      });
      return;
    }
    B.hint[it.id] = 0;
    c.later(900, function () { hint(c, false, it.id, cell + '에서 멈췄어. '); });
  };

  bot.hear = function (c, intent, data) {
    var S = c.S, f = S.fault, B = S.bot;
    if (!S || S.solved) return;
    if (intent && intent.indexOf('fix:') === 0) {
      var id = intent.slice(4);
      B.asked = null; B.offer = null;
      c.renderContext();
      doFix(c, id, true);
      return;
    }
    switch (intent) {
      case 'ask-hint': hint(c, true); return;
      case 'quick-mine': B.pausedUntil = c.clock() + 20000; c.botReply(c.pick(['좋아, 네가 해!', '오케이, 맡길게'])); return;
      case 'quick-wait': B.pausedUntil = c.clock() + 12000; c.botReply('응, 기다릴게'); return;
      case 'quick-good': c.botReply(c.pick(['좋아!', '오케이!', '가 보자!'])); return;
      case 'quick-check': {
        var mineIssues = f.issues(S.st).filter(function (i) { return i.side === S.role; });
        if (!mineIssues.length) c.botReply('응, 네 쪽은 괜찮아 보여. 준비 눌러 볼까?');
        else hint(c, true, mineIssues[0].id, '');
        return;
      }
      case 'ask-meter':
        c.botRun(function () { return c.botSay('여기, 측정기!', 300).then(function () { S.meter.holder = 'me'; S.meter.asked = false; c.renderMeter(); }); });
        return;
      case 'tell-reading':
        S.meter.told = true;
        c.botReply(c.pick(['아 그렇구나, 고마워', '오, 그거 단서다']));
        c.renderContext();
        return;
      case 'point': {
        var k = data && data.k;
        // 도트: 모듈의 줄('row:6')이나 코드의 줄('line:6')을 가리키면 그 줄 칸('blk:r6')을 가리킨 것
        if (k && /^(row|line):\d+$/.test(k)) k = 'blk:r' + k.split(':')[1];
        var it = f.issues(S.st).filter(function (i) { return (i.side === S.botRole || i.side === 'either') && (i.target === k || (k === 'pin:' + S.st[keyOfTarget(i.target)])); })[0];
        if (it) {
          c.botRun(function () { return c.botSay('아 거기? 볼게', 300); });
          doFix(c, it.id, false);
        } else if (k && k.indexOf('area:') !== 0) {
          c.botReply(c.pick(['거기? 음… 거긴 괜찮아 보여', '오 거기 봐 볼게… 괜찮은 것 같은데?']));
        }
        return;
      }
    }
  };
  function keyOfTarget(t) {
    for (var k in TARGET) if (TARGET[k] === t) return k;
    return null;
  }

  bot.hearText = function (c, text) {
    var S = c.S, f = S.fault;
    var x = String(text);
    if (/고마/.test(x)) { c.botReply(c.pick(['나도 고마워!', '헤헤, 같이 하니까 좋다'])); return; }
    if (/준비/.test(x)) {
      if (!S.ready.them) c.botRun(function () { return c.botSay('좋아, 준비!', 200).then(function () { if (c.S && !c.S.testing) { S.ready.them = true; c.renderReady(); } }); });
      return;
    }
    var own = f.issues(S.st).filter(function (i) { return i.side === S.botRole || i.side === 'either'; });
    own.sort(function (a, b) { return (S.bot.noticed[b.id] ? 1 : 0) - (S.bot.noticed[a.id] ? 1 : 0); });
    if (/뒤집|돌려|바꿔|옮겨|맞춰|고쳐|꽂아|해 ?줘/.test(x) && own.length) { doFix(c, own[0].id, true); return; }
    if (/\?|어디|모르|힌트/.test(x)) { hint(c, true); return; }
    c.botReply(c.pick(['응!', '오케이', '좋아']));
  };

  bot.sawKidChange = function (c, key) {
    var S = c.S, f = S.fault, B = S.bot;
    if (B.offer && !f.issues(S.st).some(function (i) { return i.id === B.offer.id; })) { B.offer = null; c.botReply('오, 네가 맞췄구나!'); return; }
    var stop = S.lastStop;
    if (stop && stop.why && !f.issues(S.st).some(function (i) { return i.id === stop.why; }) && B.cheeredFor !== stop.why) {
      B.cheeredFor = stop.why;
      if (Math.random() < 0.75) c.botReply(c.pick(['오 그거다!', '좋아 좋아', '오, 이번엔 될 것 같아']));
    }
  };

  bot.tick = function (c) {
    var S = c.S, f = S.fault, B = S.bot;
    var t = c.clock();
    if (!B.introDone || B.busy || S.testing || S.solved || S.el.card) return;
    var idle = t - S.lastKid;
    if (t - B.lastDrift > 3600) { B.lastDrift = t; c.cursorDrift(); }
    if (t < B.pausedUntil) return;
    var issues = f.issues(S.st);
    var known = function (i) { return B.noticed[i.id] || (S.lastStop && S.lastStop.why === i.id); };
    if (idle > c.IDLE_SELF_MS && t - B.lastSelf > c.IDLE_SELF_MS) {
      B.lastSelf = t;
      var own = issues.filter(function (i) { return (i.side === S.botRole || i.side === 'either') && known(i); })[0];
      if (own) {
        B.asked = null; B.offer = null; c.renderContext();
        c.botRun(function () { return c.botSay('한참 조용하네… 내 쪽 다시 볼게').then(function () { return fixChain(c, own.id); }).then(function () { return c.botSay('바꿨어! 다시 돌려 보자', 200); }); });
        return;
      }
      var kid = issues.filter(function (i) { return i.side === S.role && known(i); })[0];
      if (kid && (B.hint[kid.id] || 0) < (f.hints[kid.id] || []).length) { hint(c, false, kid.id); return; }
      if (!S.ready.them) {
        c.botRun(function () {
          return c.botSay(S.attempts ? '한 번 더 돌려 볼까? 난 준비할게' : '준비 누르고 가상 시험 한번 돌려 볼까? 어디서 멈추는지 보자').then(function () {
            if (c.S && !c.S.testing) { S.ready.them = true; c.renderReady(); }
          });
        });
        return;
      }
    }
    var stop = S.lastStop;
    var stopIt = stop && issues.filter(function (i) { return i.id === stop.why; })[0];
    if (stop && !stop.pass && stopIt && stopIt.side === S.role && idle > c.HINT_GAP_MS && t - B.lastHintAt > c.HINT_GAP_MS) { hint(c, false); return; }
    if (S.meter.holder === 'them' && idle > 7000 && t - B.lastProbe > 16000) {
      B.lastProbe = t;
      c.botRun(function () { return bot.probeSomething(c, true).then(function () { c.cursorHome(); }); });
    }
  };

  bot.probeSomething = function (c, silent) {
    var S = c.S;
    if (!S || S.meter.holder !== 'them') return Promise.resolve();
    return c.botProbe(c.pick(L(c).probes(S.st)), silent);
  };

  DL.KitBoard = {
    supports: supports,
    buildCircuit: buildCircuit, buildCode: buildCode, decorate: decorate,
    renderCircuit: renderCircuit, renderCode: renderCode,
    ownAction: ownAction, contextChips: contextChips, react: react,
    targetOf: targetOf, moveTo: moveTo, chipLabel: chipLabel, valueLabel: valueLabel,
    openCard: openCard,
    bot: bot
  };
})();
