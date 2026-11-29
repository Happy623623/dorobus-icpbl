/* flow.js — 최종 흐름(기획/24): 힌트 → 등급(S·A·B) → 능력치·빛 조각, 섬 지도(M), 능력치(K), 광장 인포메이션, 광장 쇼.
   규칙 숫자는 faults/rules.json(DL.RULES) 한 곳에서만 읽는다 — 서버도 같은 파일을 읽는다.
   수업 정보(레벨·회차)는 쓰지 않는다. 능력치는 섬에서 맡은 자리로만 오른다. */
(function () {
  'use strict';
  var DL = window.DL = window.DL || {};
  var U = DL.util, el = U.el;

  function S() { return DL.state; }
  function RU() { return DL.RULES; }
  function data() { return DL.data; }
  function UI() { return DL.UI; }
  function W() { return DL.World || null; }
  function safe(fn) { try { var r = fn(); if (r && r.catch) r.catch(function () {}); return r; } catch (e) { return null; } }
  function particle(word, a, b) {
    var ch = String(word).charCodeAt(String(word).length - 1);
    if (ch < 0xAC00 || ch > 0xD7A3) return b;
    return ((ch - 0xAC00) % 28) ? a : b;
  }

  /* ───────── 규칙 ───────── */
  var ORDER = ['M', 'C', 'I', 'D'];
  var ROLES = ['circuit', 'code'];
  function field(id) { return (RU().fields || []).filter(function (f) { return f.id === id; })[0] || { id: id, name: id, color: '#8A93AB' }; }
  function levelOf(xp) { return 1 + Math.floor((xp || 0) / RU().xpPerLevel); }
  function xpOf(f) { var st = S().player.stats || {}; return st[f] || 0; }
  function level(f) { return levelOf(xpOf(f)); }
  function progress(f) {
    var per = RU().xpPerLevel, xp = xpOf(f);
    return { lv: levelOf(xp), into: xp % per, per: per, left: per - (xp % per) };
  }
  function gradeOf(n) {
    var G = RU().grades;
    return n <= G.S.maxHint ? 'S' : n <= G.A.maxHint ? 'A' : 'B';
  }
  function rank(g) { return g ? RU().grades[g].rank : 0; }
  function better(a, b) { return rank(b) > rank(a) ? b : a; }
  function def(faultId) {
    if (DL.FAULTS && DL.FAULTS[faultId]) return DL.FAULTS[faultId];
    return (S().bigFaults || []).filter(function (f) { return f.id === faultId; })[0] || null;
  }
  function fieldsOf(fault) {
    var d = fault && (def(fault.id) || fault);
    return (d && d.fields) || (fault && fault.fields) || { circuit: 'M', code: 'C' };
  }
  function needFor(star) { return RU().starLevel[String(star)] || 1; }
  // 이 자리에 앉을 수 없으면 까닭을, 앉을 수 있으면 null
  function lockFor(fault, role) {
    var f = fieldsOf(fault)[role];
    var need = needFor(fault.star);
    var have = level(f);
    return have >= need ? null : { field: f, name: field(f).name, need: need, have: have };
  }
  function seatName(fault, role) { return field(fieldsOf(fault)[role]).name + ' 자리'; }
  function machineName(m) { var x = data().machines[m]; return x ? x.name : m; }

  /* ───────── 힌트 (판 오른쪽 위) ─────────
     등급은 그 사람이 연 힌트 수로만 정한다. 짝이 힌트를 봐도 내 등급은 그대로(기획/24 3절). */
  var H = { faultId: null, role: null, n: 0, node: null };
  var GLYPH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function hintsStart(faultId, role) {
    hintsStop();
    var d = def(faultId) || {};
    H = { faultId: faultId, role: role, n: 0, hints: Array.isArray(d.hintSteps) ? d.hintSteps.slice(0, 3) : [], node: null };
    var root = U.$('#repair-root');
    if (!root || !H.hints.length) return;
    var chip = el('span', { 'class': 'gr-chip' });
    var count = el('b', { 'class': 'num' });
    var btn = el('button', { type: 'button', 'class': 'hint-btn', 'aria-expanded': 'false', 'aria-label': '힌트 보기' },
      el('span', { 'class': 'hint-ico', html: GLYPH }), el('span', null, '힌트'), count, chip);
    var list = el('ol', { 'class': 'hint-list' });
    var next = el('button', { type: 'button', 'class': 'btn btn-line hint-next' });
    var pop = el('div', { 'class': 'hint-pop', role: 'dialog', 'aria-label': '힌트' },
      el('div', { 'class': 'hint-head' }, el('b', null, '네이티의 흔적'), el('span', null, '볼수록 등급이 한 칸씩 내려가요')),
      list, next,
      el('p', { 'class': 'hint-note' }, '힌트를 다 봐도 끝까지 고칠 수 있어요. 그때는 B 등급(흰빛)이에요.'));
    var dock = el('div', { 'class': 'hint-dock' }, btn, pop);
    function draw() {
      var g = gradeOf(H.n);
      count.textContent = H.n + '/' + H.hints.length;
      chip.className = 'gr-chip g-' + g;
      chip.textContent = g;
      if (H.n >= H.hints.length) { next.disabled = true; next.textContent = '힌트를 다 봤어요'; }
      else {
        var after = gradeOf(H.n + 1);
        next.disabled = false;
        next.innerHTML = '';
        next.appendChild(el('span', null, (H.n + 1) + '번째 힌트 보기'));
        if (after !== g) next.appendChild(el('span', { 'class': 'hint-cost' }, el('i', { 'class': 'gr-mini g-' + g }, g), '→', el('i', { 'class': 'gr-mini g-' + after }, after)));
      }
    }
    btn.addEventListener('click', function () {
      var open = !dock.classList.contains('open');
      dock.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    next.addEventListener('click', function () {
      if (H.n >= H.hints.length) return;
      var before = gradeOf(H.n);
      H.n += 1;
      list.appendChild(el('li', { 'class': 'enter' }, el('span', { 'class': 'num' }, String(H.n)), el('p', null, H.hints[H.n - 1])));
      draw();
      if (gradeOf(H.n) !== before) { chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump'); }
      if (DL.Net && DL.Net.hint) safe(function () { return DL.Net.hint(H.n); });
      DL.emit('flow:hint', { faultId: H.faultId, n: H.n, grade: gradeOf(H.n) });
    });
    draw();
    // 판 윗줄의 '일어나기' 옆에 앉힌다 (판 내용을 가리지 않게). 윗줄이 없으면 판 오른쪽 위에 띄운다
    var leave = root.querySelector('.rp-top .rp-leave');
    if (leave) { dock.classList.add('in-top'); leave.parentNode.insertBefore(dock, leave); }
    else root.appendChild(dock);
    H.node = dock;
  }
  function hintsStop() { if (H.node && H.node.parentNode) H.node.parentNode.removeChild(H.node); H.node = null; }
  function hintGrade() { return gradeOf(H.n || 0); }

  /* ───────── 보상 계산 (통과 한 번) ───────── */
  // o: {faultId, role, star, grade, firstClear}
  function award(o) {
    var R = RU();
    var fault = { id: o.faultId, star: o.star };
    var f = fieldsOf(fault)[o.role] || 'M';
    var g = o.grade || 'B';
    var gain = R.grades[g].xp * (o.star || 1);
    var shards = R.grades[g].shards;
    var out = { field: f, fieldName: field(f).name, color: field(f).color, grade: g, gain: gain, shards: shards,
      xpBefore: xpOf(f), lvBefore: level(f), vehicle: null, points: 0, improved: false, helper: false };
    DL.update(function (s) {
      var p = s.player;
      p.stats = p.stats || { M: 0, C: 0, I: 0, D: 0 };
      p.stats[f] = (p.stats[f] || 0) + gain;
      p.shards = (p.shards || 0) + shards;
      p.best = p.best || {};
      var old = p.best[o.faultId] || null;
      var now = better(old, g);
      out.improved = now !== old;
      // 이달 순위 점수 = 고장마다 최고 등급 × ★ × 10 — 같은 고장을 더 높게 다시 고치면 차이만큼 오른다
      out.points = Math.max(0, rank(now) - rank(old)) * (o.star || 1) * 10;
      p.contribution += out.points;
      p.best[o.faultId] = now;
      // 탈것: 분야 Lv.5
      var vs = data().vehicles || {};
      p.vehicles = p.vehicles || [];
      ORDER.forEach(function (k) {
        var v = vs[k];
        if (v && levelOf(p.stats[k]) >= 5 && p.vehicles.indexOf(v.id) < 0) { p.vehicles.push(v.id); if (k === f) out.vehicle = v; }
      });
    });
    out.xpAfter = xpOf(f);
    out.lvAfter = level(f);
    out.levelUp = out.lvAfter > out.lvBefore;
    out.helper = out.lvAfter >= R.helperLevel;
    out.per = R.xpPerLevel;
    return out;
  }

  // 전구 색: 등급은 오르기만 한다
  function setBulbGrade(key, g) {
    var old = (S().bulbGrades || {})[key] || null;
    var now = better(old, g);
    if (now !== old) DL.update(function (s) { s.bulbGrades = s.bulbGrades || {}; s.bulbGrades[key] = now; });
    return { old: old, now: now, raised: now !== old };
  }

  /* ───────── 이동 · 앉기 ───────── */
  function goTo(machine) {
    UI().closePanels();
    var w = W();
    if (S().screen !== 'island') { DL.emit('nav', { to: 'island', focus: machine }); return Promise.resolve(); }
    if (w && w.teleportTo) return Promise.resolve(safe(function () { return w.teleportTo(machine); }));
    DL.emit('nav', { to: 'island', focus: machine });
    return Promise.resolve();
  }
  function sit(fault, role) {
    var lock = lockFor(fault, role);
    if (lock) { lockToast(fault, lock); return; }
    goTo(fault.machine).then(function () {
      setTimeout(function () { DL.emit('flow:sit', { seatId: fault.machine + '-seat-' + role }); }, DL.reducedMotion ? 0 : 450);
    });
  }
  function lockToast(fault, lock) {
    UI().toast(lock.name + ' Lv.' + lock.need + '부터 앉을 수 있어요', {
      sub: fault.title + ' ★' + fault.star + ' · 지금 ' + lock.name + ' Lv.' + lock.have + ' · 쉬운 고장을 그 자리에서 고치면 올라요'
    });
  }

  /* ───────── 광장 쇼 (빛 조각) ───────── */
  function show() {
    var cost = RU().showCost, p = S().player;
    if ((p.shards || 0) < cost) {
      UI().toast('빛 조각이 ' + (cost - (p.shards || 0)) + '개 더 있어야 해요', { sub: '고칠 때마다 등급만큼 모여요 · S 3개 · A 2개 · B 1개' });
      return;
    }
    if (S().screen !== 'island') { UI().toast('광장 쇼는 가상의 섬에서 열 수 있어요'); return; }
    DL.update(function (s) { s.player.shards -= cost; });
    UI().closePanels();
    var me = p.name;
    DL.emit('chat:post', { from: 'sign', text: me + particle(me, '이', '가') + ' 광장에서 불꽃놀이를 쏘아 올렸어요', kind: 'system' });
    UI().caption('하모니아 위로 불꽃이 피어올랐다.', 3800);
    var w = W();
    if (w && w.fireworks) safe(function () { return w.fireworks({ by: me }); });
    var fr = data().friends;
    [['민서', '와 불꽃놀이다!!'], ['하준', '지안 최고 ✨'], ['예린', '나도 빛 조각 모아야지']].forEach(function (x, i) {
      setTimeout(function () { if (data().friendByName(x[0])) DL.emit('chat:post', { from: x[0], text: x[1], kind: 'chat' }); }, 1300 + i * 1100);
    });
    DL.audio.chime();
    return fr;
  }

  /* ───────── 탈것 ───────── */
  function ride(id) {
    var p = S().player;
    if (id && (p.vehicles || []).indexOf(id) < 0) return;
    DL.set('player.vehicle', id || null);
    var w = W();
    if (w && w.setVehicle) safe(function () { return w.setVehicle(id || null); });
    var v = id && vehicleById(id);
    UI().toast(v ? v.name + '에 탔어요' : '탈것에서 내렸어요', v ? { sub: '두 배로 빨리 다녀요 · 모두에게 보여요' } : null);
  }
  function vehicleById(id) {
    var vs = data().vehicles || {}, out = null;
    Object.keys(vs).forEach(function (k) { if (vs[k].id === id) out = Object.assign({ field: k }, vs[k]); });
    return out;
  }

  /* ───────── 작은 그림 부품 ───────── */
  function gradeBadge(g, big) {
    return el('span', { 'class': 'gr-badge g-' + g + (big ? ' big' : ''), 'aria-label': g + ' 등급 ' + RU().grades[g].light }, g);
  }
  function lvBar(f, opts) {
    opts = opts || {};
    var pr = progress(f);
    return el('div', { 'class': 'lv-bar', style: { '--fc': field(f).color } },
      el('i', { style: { width: Math.round(pr.into / pr.per * 100) + '%' } }));
  }
  function fieldChip(f, locked) {
    return el('span', { 'class': 'f-chip' + (locked ? ' locked' : ''), style: { '--fc': field(f).color } }, field(f).name);
  }
  function stars(n) { return el('span', { 'class': 'stars', 'aria-label': '별 ' + n + '개' }, new Array(n + 1).join('★')); }

  // 기계의 빛 비율: 관람차는 전구 등급, 나머지는 진행
  function lightMix(machine) {
    var m = S().machines[machine];
    if (!m) return null;
    if (machine === 'wheel' && m.stage === 1) {
      var c = { S: 0, A: 0, B: 0 }, total = 120, gr = S().bulbGrades || {};
      m.lines.forEach(function (n, i) { for (var b = 1; b <= n; b++) c[gr['wheel:' + (i + 1) + ':' + b] || 'B'] += 1; });
      return { S: c.S / total, A: c.A / total, B: c.B / total, text: (c.S + c.A + c.B) + '/120 · 금빛 ' + c.S };
    }
    var r = m.stage >= 4 ? 1 : m.progress / m.goal;
    return { S: r * 0.12, A: r * 0.3, B: r * 0.58, text: m.stage >= 4 ? '다 켜짐' : m.stage + '단계 ' + m.progress + '/' + m.goal };
  }
  function mixBar(mix) {
    if (!mix) return null;
    var G = RU().grades;
    return el('div', { 'class': 'mix-bar', 'aria-label': '빛 ' + mix.text },
      el('i', { style: { width: (mix.S * 100) + '%', background: G.S.color } }),
      el('i', { style: { width: (mix.A * 100) + '%', background: G.A.color } }),
      el('i', { style: { width: (mix.B * 100) + '%', background: G.B.color } }));
  }

  /* ───────── 섬 지도 (M) ───────── */
  var SIGN_AT = [-16, -34];   // 전광판: 회사 지도엔 없는 우리 장치 — 광장 앞, 포털에서 보이는 곳(SPEC 6-2). 3D 섬이 알려 주면 그 자리
  function placesForMap() {
    var w = W(), out = [];
    var live = w && w.places ? safe(function () { return w.places(); }) : null;
    var geo = w && w.mapGeometry ? safe(function () { return w.mapGeometry(); }) : null;
    if (geo && geo.signAt) SIGN_AT = [geo.signAt.x, geo.signAt.z];
    var isl = DL.ISLAND || { places: [] };
    (isl.places || []).forEach(function (p) { out.push({ id: p.id, name: p.name, x: p.at[0], z: p.at[1], machine: p.machine || null, kind: p.kind }); });
    if (!out.some(function (p) { return p.machine === 'sign'; })) out.push({ id: 'sign', name: '전광판', x: SIGN_AT[0], z: SIGN_AT[1], machine: 'sign', kind: 'landmark' });
    if (live && live.length) live.forEach(function (lp) {   // 3D 섬이 실제 자리를 알려 주면 그걸 쓴다
      var m = lp.seat || lp.machine;
      var hit = out.filter(function (p) { return (m && p.machine === m) || p.id === lp.id; })[0];
      if (hit && typeof lp.x === 'number') { hit.x = lp.x; hit.z = lp.z; }
      // 인포메이션 데스크는 'i' 표시로만 그린다(작은 점 목록에서 빼려고 kind 를 따로 둔다)
      if (!hit && lp.id === 'info-desk' && typeof lp.x === 'number') out.push({ id: 'info-desk', name: lp.name || '광장 인포메이션', x: lp.x, z: lp.z, machine: null, kind: 'desk' });
    });
    return out;
  }
  function machineFaults(machine) {
    return S().faultsToday.filter(function (f) { return f.machine === machine; })
      .concat((S().bigFaults || []).filter(function (f) { return f.machine === machine; }));
  }
  function faultCard(f, compact) {
    var big = (S().bigFaults || []).indexOf(f) >= 0;
    var done = f.status === 'done';
    var flds = fieldsOf(f);
    var seats = ROLES.map(function (r) {
      var lk = lockFor(f, r);
      var b = el('button', { type: 'button', 'class': 'seat-btn' + (lk ? ' locked' : ''), style: { '--fc': field(flds[r]).color },
        'aria-label': seatName(f, r) + (lk ? ' · Lv.' + lk.need + '부터' : ' 앉기') },
        el('span', { 'class': 'seat-dot' }), el('span', null, field(flds[r]).name),
        lk ? el('small', null, '🔒 Lv.' + lk.need) : el('small', null, big ? '' : '앉기'));
      b.addEventListener('click', function () {
        if (big) { UI().toast(f.title + ' · 아직 준비 중인 큰 고장이에요', { sub: '★4 · 두 자리 모두 Lv.' + needFor(4) + ' · 보상: ' + f.reward }); return; }
        sit(f, r);
      });
      return b;
    });
    var best = (S().player.best || {})[f.id];
    return el('div', { 'class': 'fcard' + (big ? ' big' : '') + (done ? ' done' : '') },
      el('div', { 'class': 'fcard-top' },
        el('b', null, f.title), stars(f.star),
        big ? el('span', { 'class': 'big-tag' }, '큰 고장') : null,
        best ? gradeBadge(best) : (done ? el('span', { 'class': 'done-tag' }, '고쳤어요') : null)),
      compact ? null : el('p', { 'class': 'fcard-sub' }, big ? '보상: ' + f.reward : done ? (best === 'S' ? '금빛으로 고쳤어요' : '더 높은 등급으로 다시 고치면 빛이 올라가요') : '서로 다른 두 자리 · 둘이 같이 고쳐요'),
      el('div', { 'class': 'seat-row' }, seats));
  }

  function mapPanel() {
    var places = placesForMap();
    var R = (DL.ISLAND && DL.ISLAND.size && DL.ISLAND.size.radius) || 128;
    var V = R + 14;
    var NS = 'http://www.w3.org/2000/svg';
    function sv(tag, attrs, parent) {
      var n = document.createElementNS(NS, tag);
      Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
      if (parent) parent.appendChild(n);
      return n;
    }
    var svg = sv('svg', { viewBox: (-V) + ' ' + (-V) + ' ' + (V * 2) + ' ' + (V * 2), 'class': 'map-svg', role: 'img', 'aria-label': '가상의 섬 전체 지도' });
    var defs = sv('defs', {}, svg);
    var rg = sv('radialGradient', { id: 'mapSea' }, defs);
    sv('stop', { offset: '0%', 'stop-color': '#2D4A7A' }, rg); sv('stop', { offset: '100%', 'stop-color': '#1A2A4F' }, rg);
    var lg = sv('radialGradient', { id: 'mapLand', cx: '50%', cy: '45%' }, defs);
    sv('stop', { offset: '0%', 'stop-color': '#9FD39A' }, lg); sv('stop', { offset: '75%', 'stop-color': '#7DBF7A' }, lg); sv('stop', { offset: '100%', 'stop-color': '#E9D9A8' }, lg);
    sv('rect', { x: -V, y: -V, width: V * 2, height: V * 2, rx: 18, fill: 'url(#mapSea)' }, svg);
    // 섬 모양 · 길: 3D 섬이 알려 주면 그 모양 그대로, 아니면 둥근 섬
    var geo = W() && W().mapGeometry ? safe(function () { return W().mapGeometry(); }) : null;
    var pts = [];
    if (geo && geo.outline && geo.outline.length) pts = geo.outline.map(function (q) { return q[0].toFixed(1) + ',' + (-q[1]).toFixed(1); });
    else for (var i = 0; i < 48; i++) {
      var a = i / 48 * Math.PI * 2;
      var r = R * (0.97 + 0.03 * Math.sin(a * 5) + 0.02 * Math.cos(a * 3));
      pts.push((Math.cos(a) * r).toFixed(1) + ',' + (Math.sin(a) * r).toFixed(1));
    }
    sv('polygon', { points: pts.join(' '), fill: 'url(#mapLand)', stroke: 'rgba(255,255,255,.55)', 'stroke-width': 1.4 }, svg);
    sv('circle', { r: R + 6, fill: 'none', stroke: 'rgba(127,200,255,.35)', 'stroke-width': 0.8, 'stroke-dasharray': '2 4' }, svg);
    if (geo && geo.paths && geo.paths.length) {
      geo.paths.forEach(function (line) {
        sv('polyline', { points: line.map(function (q) { return q[0].toFixed(1) + ',' + (-q[1]).toFixed(1); }).join(' '), fill: 'none', stroke: 'rgba(255,248,230,.75)', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
      });
      if (geo.plaza) sv('circle', { cx: geo.plaza.x, cy: -geo.plaza.z, r: geo.plaza.r, fill: 'rgba(255,248,230,.8)' }, svg);
    } else {
      places.filter(function (p) { return p.machine; }).forEach(function (p) {
        sv('line', { x1: 0, y1: -5, x2: p.x, y2: -p.z, stroke: 'rgba(255,255,255,.55)', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-dasharray': '0.1 5' }, svg);
      });
    }
    // 모든 장소: 작은 점 — 누르면 그쪽으로 걸어간다
    places.filter(function (p) { return !p.machine && p.kind !== 'desk'; }).forEach(function (p) {
      var g = sv('g', { 'class': 'map-pt', transform: 'translate(' + p.x + ',' + (-p.z) + ')', tabindex: 0, role: 'button', 'aria-label': p.name + '(으)로 걸어가기' }, svg);
      sv('circle', { r: 2.6, fill: '#FFFFFF', 'fill-opacity': 0.85 }, g);
      var t = sv('text', { y: -5, 'text-anchor': 'middle', 'class': 'map-label' }, g);
      t.textContent = p.name;
      function walk() {
        var w = W();
        if (!w || !w.walkToPlace || S().screen !== 'island') return;
        UI().closePanels();
        safe(function () { return w.walkToPlace(p.id); });
      }
      g.addEventListener('click', walk);
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); walk(); } });
    });
    // 인포메이션 (광장)
    var desk = places.filter(function (p) { return p.id === 'info-desk'; })[0] || { x: 0, z: -16.5 };
    var info = sv('g', { 'class': 'map-info', transform: 'translate(' + desk.x + ',' + (-desk.z) + ')' }, svg);
    sv('circle', { r: 6.5, fill: '#5B8DEF', stroke: '#fff', 'stroke-width': 1.6 }, info);
    var it = sv('text', { y: 3.2, 'text-anchor': 'middle', 'class': 'map-i' }, info); it.textContent = 'i';
    // 기계: 핀 + 오늘 고장
    var side = el('div', { 'class': 'map-side' });
    var pins = [];
    var mpins = places.filter(function (p) { return p.machine && S().machines[p.machine]; });
    // 나: 핀 밑에 그려 이름표를 가리지 않게
    var w = W();
    var me = w && w.playerPos ? safe(function () { return w.playerPos(); }) : null;
    if (me && typeof me.x === 'number' && S().screen === 'island') {
      var mg = sv('g', { 'class': 'map-me', transform: 'translate(' + me.x + ',' + (-me.z) + ')' }, svg);
      sv('circle', { r: 9, 'class': 'map-me-ring' }, mg);
      sv('circle', { r: 4.2, fill: S().player.color, stroke: '#fff', 'stroke-width': 1.6 }, mg);
    }
    // 이름표 자리: 아래 → 오른쪽 → 왼쪽 → 위 중에서 다른 핀 · 이름표와 안 겹치는 첫 자리 (가운데에 기계가 몰려 있다)
    var boxes = mpins.map(function (q) { return { x0: q.x - 10, x1: q.x + 10, y0: -q.z - 10, y1: -q.z + 10 }; });
    boxes.push({ x0: desk.x - 7, x1: desk.x + 7, y0: -desk.z - 7, y1: -desk.z + 7 });
    function hits(b) { return boxes.some(function (o) { return b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0; }); }
    function labelSpot(p) {
      var w2 = p.name.length * 7.4, x = p.x, y = -p.z;
      var c = [
        { a: { y: 19, 'text-anchor': 'middle' }, b: { x0: x - w2 / 2, x1: x + w2 / 2, y0: y + 12, y1: y + 21 } },
        { a: { x: 12, y: 2.5, 'text-anchor': 'start' }, b: { x0: x + 11, x1: x + 11 + w2, y0: y - 4, y1: y + 5 } },
        { a: { x: -12, y: 2.5, 'text-anchor': 'end' }, b: { x0: x - 11 - w2, x1: x - 11, y0: y - 4, y1: y + 5 } },
        { a: { y: -15, 'text-anchor': 'middle' }, b: { x0: x - w2 / 2, x1: x + w2 / 2, y0: y - 22, y1: y - 13 } }
      ];
      var pick = c.filter(function (k) { return !hits(k.b); })[0] || c[0];
      boxes.push(pick.b);
      return pick.a;
    }
    mpins.forEach(function (p) {
      var fs = machineFaults(p.machine);
      var open = fs.filter(function (f) { return f.status !== 'done' && (S().bigFaults || []).indexOf(f) < 0; }).length;
      var mix = lightMix(p.machine);
      var g = sv('g', { 'class': 'map-pin' + (open ? ' has-fault' : ''), transform: 'translate(' + p.x + ',' + (-p.z) + ')', tabindex: 0, role: 'button', 'aria-label': p.name + (open ? ' · 고장 ' + open + '개' : '') }, svg);
      if (open) sv('circle', { r: 13, 'class': 'map-ping' }, g);
      sv('circle', { r: 8.5, fill: '#fff', stroke: open ? '#FFC24B' : '#DCE3F0', 'stroke-width': 2.4 }, g);
      var lit = sv('circle', { r: 5, fill: mix && mix.S > 0.15 ? RU().grades.S.color : mix && (mix.S + mix.A + mix.B) > 0.6 ? RU().grades.A.color : '#C9D3E6' }, g);
      lit.setAttribute('class', 'map-core');
      if (open) { var bang = sv('text', { y: -12, 'text-anchor': 'middle', 'class': 'map-bang' }, g); bang.textContent = '!'; }
      var spot = labelSpot(p); spot['class'] = 'map-name';
      if (open && spot.y === -15) spot.y = -20;   // '!' 위로
      var lab = sv('text', spot, g); lab.textContent = p.name;
      var card = el('section', { 'class': 'map-card', 'data-m': p.machine },
        el('header', null, el('b', null, p.name), el('span', { 'class': 'sp' }),
          el('button', { type: 'button', 'class': 'btn btn-text map-go', onclick: function () { goTo(p.machine); } }, '여기로 가기 →')),
        mixBar(mix), el('small', { 'class': 'mix-text' }, '빛 ' + (mix ? mix.text : '')),
        fs.map(function (f) { return faultCard(f, true); }));
      side.appendChild(card);
      function pick() {
        pins.forEach(function (x) { x.g.classList.toggle('on', x.g === g); });
        U.$$('.map-card', side).forEach(function (c) { c.classList.toggle('on', c === card); });
        card.scrollIntoView({ block: 'nearest', behavior: DL.reducedMotion ? 'auto' : 'smooth' });
      }
      g.addEventListener('click', pick);
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      card.addEventListener('mouseenter', function () { pins.forEach(function (x) { x.g.classList.toggle('on', x.g === g); }); });
      pins.push({ g: g, card: card });
    });
    var legend = el('div', { 'class': 'map-legend' },
      el('span', null, el('i', { 'class': 'lg-bang' }, '!'), '오늘 고장'),
      el('span', null, el('i', { 'class': 'lg-i' }, 'i'), '광장 인포메이션'),
      el('span', null, el('i', { 'class': 'lg-sw', style: { background: RU().grades.S.color } }), '금빛'),
      el('span', null, el('i', { 'class': 'lg-sw', style: { background: RU().grades.A.color } }), '파란빛'),
      el('span', null, el('i', { 'class': 'lg-sw', style: { background: RU().grades.B.color } }), '흰빛'));
    var open = S().faultsToday.filter(function (f) { return f.status !== 'done'; }).length;
    return UI().panel('섬 지도', { count: S().dateLabel + ' · 고장 ' + open + '개', width: 1040 }, [
      el('div', { 'class': 'map-wrap' }, el('div', { 'class': 'map-art' }, svg, legend), side)
    ]);
  }

  /* ───────── 능력치 (K) ───────── */
  function statsPanel() {
    var p = S().player, R = RU();
    var vs = data().vehicles || {};
    var cards = ORDER.map(function (k) {
      var f = field(k), pr = progress(k), v = vs[k];
      var owned = v && (p.vehicles || []).indexOf(v.id) >= 0;
      var riding = owned && p.vehicle === v.id;
      var nextNeed = [2, 4, 6].filter(function (n) { return n > pr.lv; })[0];
      return el('article', { 'class': 'stat-card' + (pr.lv >= R.helperLevel ? ' helper' : ''), style: { '--fc': f.color } },
        el('header', null, el('span', { 'class': 'stat-name' }, f.name), el('span', { 'class': 'sp' }),
          pr.lv >= R.helperLevel ? el('span', { 'class': 'helper-tag' }, '도우미') : null),
        el('div', { 'class': 'stat-lv' }, el('small', null, 'Lv.'), el('b', { 'class': 'num' }, String(pr.lv))),
        lvBar(k),
        el('p', { 'class': 'stat-next' }, '다음 레벨까지 ' + pr.left),
        el('ul', { 'class': 'stat-gets' },
          el('li', { 'class': pr.lv >= 5 ? 'got' : '' }, 'Lv.5 · ', v ? v.name : '탈것', owned ? ' ✓' : ''),
          el('li', { 'class': pr.lv >= R.helperLevel ? 'got' : '' }, 'Lv.' + R.helperLevel + ' · 도우미 표시, [도와줘]가 먼저 와요'),
          nextNeed ? el('li', null, 'Lv.' + nextNeed + ' · ★' + starFor(nextNeed) + ' 고장 자리가 열려요') : el('li', { 'class': 'got' }, '★4 큰 고장 자리까지 열렸어요')),
        owned ? el('button', { type: 'button', 'class': 'btn ' + (riding ? 'btn-line' : 'btn-primary') + ' stat-ride', onclick: function () { UI().closePanels(); ride(riding ? null : v.id); } }, riding ? '내리기' : v.name + ' 타기') : null);
    });
    var five = ORDER.filter(function (k) { return level(k) >= 5; }).length;
    return UI().panel('능력치', { count: '메이킹 · 컴퓨팅 · AI · 디지털', width: 920 }, [
      el('p', { 'class': 'panel-note' }, '맡은 자리의 분야만큼 올라요. 힌트 없이(S) 고칠수록 많이 오르고, 레벨이 오르면 더 어려운 고장 자리가 열려요. 직업이 아니라서 어느 자리든 앉을 수 있어요.'),
      el('div', { 'class': 'stat-grid' }, cards),
      el('div', { 'class': 'stat-foot' },
        el('span', null, '두 분야 Lv.5 = ', el('b', null, '수석 정비사'), ' · 네 분야 Lv.5 = ', el('b', null, '만능 정비사')),
        el('span', { 'class': 'sp' }), el('span', null, 'Lv.5 분야 ' + five + '/4'))
    ]);
  }
  function starFor(lv) { var s = 1; Object.keys(RU().starLevel).forEach(function (k) { if (RU().starLevel[k] === lv) s = Number(k); }); return s; }

  /* ───────── 광장 인포메이션 (파티 찾기) ───────── */
  function infoPanel() {
    var p = S().player;
    var invited = {};
    var faults = S().faultsToday.filter(function (f) { return f.status !== 'done'; });
    var doneList = S().faultsToday.filter(function (f) { return f.status === 'done' && (p.best || {})[f.id] !== 'S'; });
    function quick() {
      // 랜덤 매칭: 앉을 수 있는 자리 중 내 레벨이 가장 낮은 분야부터(골고루 크게)
      var cands = [];
      faults.concat(doneList).forEach(function (f) { ROLES.forEach(function (r) { if (!lockFor(f, r)) cands.push({ f: f, r: r, lv: level(fieldsOf(f)[r]) }); }); });
      if (!cands.length) { UI().toast('지금 앉을 수 있는 자리가 없어요', { sub: '내일 아침 새 고장이 올라와요' }); return; }
      cands.sort(function (a, b) { return (a.f.status === 'done') - (b.f.status === 'done') || a.lv - b.lv; });
      var c = cands[0];
      UI().toast('랜덤 매칭 · ' + c.f.title, { sub: seatName(c.f, c.r) + '로 가요 · 같은 고장을 고른 친구와 묶여요' });
      sit(c.f, c.r);
    }
    var friendsBox = el('div', { 'class': 'pf-list' }, data().friends.map(function (fr, i) {
      var on = i !== 4;   // 한 명은 꺼져 있게(예시)
      var b = el('button', { type: 'button', 'class': 'btn btn-line pf-inv', disabled: !on }, on ? '초대' : '접속 안 함');
      b.addEventListener('click', function () {
        if (invited[fr.id]) return;
        invited[fr.id] = 1;
        b.textContent = '초대했어요'; b.disabled = true; b.classList.add('sent');
        setTimeout(function () { DL.emit('chat:post', { from: fr.name, text: U.pick(['갈게!', '좋아 지금 갈게~', '어디로 가면 돼?']), kind: 'chat' }); }, 900);
      });
      return el('div', { 'class': 'pf-row' }, el('i', { 'class': 'pf-dot' + (on ? ' on' : ''), style: { background: fr.color } }),
        el('b', null, fr.name), el('small', null, on ? '가상의 섬 3채널' : '오프라인'), el('span', { 'class': 'sp' }), b);
    }));
    var cost = RU().showCost;
    var body = [
      el('div', { 'class': 'info-hero' },
        el('div', null, el('h3', null, '오늘 누구랑 고칠까요?'),
          el('p', null, '같이 고칠 고장과 자리를 고르면 빈자리로 데려다줘요. 같은 고장을 고른 친구와 바로 짝이 돼요.')),
        el('button', { type: 'button', 'class': 'btn btn-primary info-quick', onclick: quick }, '⚡ 랜덤 매칭')),
      el('div', { 'class': 'info-cols' },
        el('section', { 'class': 'info-col' }, el('h4', null, '오늘의 고장 · 자리 고르기'),
          el('div', { 'class': 'info-faults' }, faults.concat(doneList).concat(S().bigFaults || []).map(function (f) { return faultCard(f, false); }))),
        el('section', { 'class': 'info-col' },
          el('h4', null, '친구 초대'), friendsBox,
          el('h4', null, '광장 쇼'),
          el('div', { 'class': 'show-box' },
            el('div', { 'class': 'show-shards' }, el('span', { 'class': 'shard-ico' }, '✦'), el('b', { 'class': 'num' }, String(p.shards || 0)), el('small', null, '빛 조각')),
            el('p', null, '고칠 때마다 등급만큼 모여요(S 3 · A 2 · B 1). 쓰면 없어지고, 섬의 모두가 함께 봐요.'),
            el('button', { type: 'button', 'class': 'btn btn-primary', disabled: (p.shards || 0) < cost, onclick: show }, '불꽃놀이 쏘기 · ✦' + cost)),
          el('p', { 'class': 'info-first' }, '처음이에요? ★1 롤러코스터부터 해 봐요. 힌트를 다 봐도 끝까지 고칠 수 있어요.')))
    ];
    return UI().panel('광장 인포메이션', { count: S().channel + ' · ' + S().online + '명', width: 980 }, body);
  }

  /* ───────── HUD 단추 (섬) ───────── */
  var ICON_MAP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/></svg>';
  var ICON_STAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 20v-6M10 20V9M15 20v-8M20 20V5"/><path d="m4 9 5-4 4 3 6-5"/></svg>';
  function hudChips() {
    var p = S().player;
    var shardsNum = el('b', { 'class': 'num' }, String(p.shards || 0));
    var box = el('div', { 'class': 'flow-chips' },
      el('button', { type: 'button', 'class': 'fchip', onclick: function () { UI().openPanel('map'); } }, el('span', { 'class': 'fchip-ico', html: ICON_MAP }), '지도', el('span', { 'class': 'k' }, 'M')),
      el('button', { type: 'button', 'class': 'fchip', onclick: function () { UI().openPanel('K'); } }, el('span', { 'class': 'fchip-ico', html: ICON_STAT }), '능력치', el('span', { 'class': 'k' }, 'K')),
      el('button', { type: 'button', 'class': 'fchip shard', 'aria-label': '빛 조각 · 광장 쇼', onclick: function () { UI().openPanel('info'); } }, el('span', { 'class': 'shard-ico' }, '✦'), shardsNum));
    box._draw = function () {
      var n = String(S().player.shards || 0);
      if (shardsNum.textContent !== n) { shardsNum.textContent = n; shardsNum.classList.remove('bump'); void shardsNum.offsetWidth; shardsNum.classList.add('bump'); }
    };
    return box;
  }

  /* ───────── 결과 카드에 붙는 줄 ───────── */
  function resultBlock(a) {
    if (!a) return null;
    var G = RU().grades[a.grade];
    var pctBefore = Math.round((a.xpBefore % a.per) / a.per * 100);
    var pctAfter = a.levelUp ? 100 : Math.round((a.xpAfter % a.per) / a.per * 100);
    var fill = el('i', { style: { width: pctBefore + '%' } });
    var gain = el('div', { 'class': 'flow-gain', style: { '--fc': a.color, '--gc': G.color } },
      el('div', { 'class': 'fg-grade' }, gradeBadge(a.grade, true), el('div', null, el('b', null, a.grade + ' 등급 · ' + G.light), el('small', null, a.hints == null ? (a.timeNote || '걸린 시간으로 매겨요') : a.hints === 0 ? '힌트 없이 고쳤어요' : '힌트 ' + a.hints + '개'))),
      el('div', { 'class': 'fg-xp' },
        el('div', { 'class': 'fg-row' }, el('span', null, a.fieldName + ' 자리'), el('b', { 'class': 'num' }, '+' + a.gain), el('small', null, 'Lv.' + a.lvBefore + (a.levelUp ? ' → Lv.' + a.lvAfter : ''))),
        el('div', { 'class': 'lv-bar' }, fill)),
      el('div', { 'class': 'fg-shard' }, el('span', { 'class': 'shard-ico' }, '✦'), el('b', { 'class': 'num' }, '+' + a.shards), el('small', null, '빛 조각')),
      a.levelUp ? el('div', { 'class': 'fg-up' }, el('b', null, a.fieldName + ' Lv.' + a.lvAfter + '!'),
        a.vehicle ? el('span', null, a.vehicle.name + '를 받았어요 · 능력치(K)에서 타요') : a.lvAfter >= RU().helperLevel ? el('span', null, '도우미가 됐어요') : el('span', null, '더 어려운 자리가 열려요')) : null);
    // 막대는 카드가 뜬 뒤 차오른다
    setTimeout(function () { fill.style.width = pctAfter + '%'; if (a.levelUp) gain.classList.add('leveled'); }, DL.reducedMotion ? 0 : 700);
    return gain;
  }

  /* ───────── 개념 도감 묶음 (분야별) ───────── */
  function conceptGroups() {
    var C = DL.CONCEPTS || {};
    var F = C.fields || {};
    return ORDER.filter(function (k) { return F[k] && F[k].length; }).map(function (k) { return { field: field(k), concepts: F[k] }; });
  }

  DL.Flow = {
    ORDER: ORDER,
    field: field, level: level, levelOf: levelOf, progress: progress,
    gradeOf: gradeOf, rank: rank, better: better,
    fieldsOf: fieldsOf, lockFor: lockFor, seatName: seatName, needFor: needFor,
    hints: { start: hintsStart, stop: hintsStop, grade: hintGrade, count: function () { return H.n || 0; } },
    award: award, setBulbGrade: setBulbGrade,
    goTo: goTo, sit: sit, show: show, ride: ride, vehicleById: vehicleById,
    gradeBadge: gradeBadge, hudChips: hudChips, resultBlock: resultBlock, conceptGroups: conceptGroups,
    panels: { map: mapPanel, K: statsPanel, info: infoPanel },
    machineName: machineName
  };
})();
