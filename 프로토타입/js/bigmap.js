/* bigmap.js — 큰 섬 지도 (M · 작은 지도 누르기, 기획/32 작업자 1 · 영균 12/5 "시연하면서 맵 크게 보고").
   섬 전체를 한 판에: 장소 그림 · 이름(회사 섬 지도 이름 그대로, 자료/도로랜드-섬-지도-2026-10-19.md — world.js mapGeometry 가 준다) · 내 자리 ·
   보스 구역(나무 터널, 보랏빛 소용돌이 + 롤롤이 얼굴) · 산성비 오락기 · 놀이기구 점검대(열렸으면 초록 표) · 마이룸 포털.
   설명하는 글은 없다(이름과 그림만). M · Esc · × = 닫기. 우클릭 = 그 자리로 걷기(닫힘). 뿌리에 data-ui(마우스를 가둔 동안에도 화면 판으로 본다).
   작은 지도(minimap.js)와 같은 쪽이 위(카메라가 보는 쪽 = 지도 위) — 지도에서 오른쪽은 화면에서도 오른쪽.

   DL.BigMap.bind(src)   src = { enabled() → 열어도 되나, geometry() → mapGeometry, points() → [{ kind, x, z, label?, color?, open?, yaw? }], up?() → 각도, onWalk?(x, z) }
     kind = 'me' | 'zone' | 'arcade' | 'ride' | 'portal' | 'place' | 'goal' | 'ally' (작은 지도와 같은 이름)
   DL.BigMap.open() · close() · toggle() · isOpen() · drawn() → 시험용 { names, me, zone, arcade } */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var FONT = "'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
  var COL = { sea: '#bfe4f7', sea2: '#a9d8f2', land: '#c4ecae', land2: '#b3e29c', edge: '#ffffff', sand: '#f6e7c4', path: '#fff4dc', plaza: '#ffe7c4', ink: '#4a3f5c',
    me: '#ff9f43', zone: '#8a6cc8', boss: '#ff8fa3', arcade: '#6f8fce', portal: '#5fb8f0', place: '#ffb627', open: '#4cc970', ally: '#5fb8f0' };
  // 장소 그림 색(카드 kind) — 회사 지도 장소 종류
  var KIND = { ride: '#ff8fa3', landmark: '#ffb627', nature: '#5fbf7f', show: '#b48cff', service: '#5fb8f0', food: '#ff9f43', shop: '#ff9f43', stay: '#c9a77a' };
  var src = null, root = null, cv = null, cx = null, raf = 0, info = null, S = 0, dpr = 1, lastFocus = null;
  var W = 0, H = 0, k = 1, cxw = 0, czw = 0, up = 0, f = { x: 0, z: 1 }, r = { x: 1, z: 0 };

  function isOpen() { return !!root; }
  function setFrame(geo) {
    up = src && src.up ? +src.up() || 0 : 0; f.x = Math.sin(up); f.z = Math.cos(up); r.x = f.z; r.z = -f.x;
    // 섬 테두리를 돌린 상자에 맞춘다
    var a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    (geo.outline || []).forEach(function (p) { var a = p[0] * r.x + p[1] * r.z, b = p[0] * f.x + p[1] * f.z; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); });
    var pad = 34; k = Math.min((W - pad * 2) / (a1 - a0 || 1), (H - pad * 2 - 20) / (b1 - b0 || 1));
    var am = (a0 + a1) / 2, bm = (b0 + b1) / 2; cxw = am * r.x + bm * f.x; czw = am * r.z + bm * f.z;
  }
  function toMap(x, z) { var dx = x - cxw, dz = z - czw; return { x: W / 2 + k * (dx * r.x + dz * r.z), y: H / 2 + 10 - k * (dx * f.x + dz * f.z) }; }
  function toWorld(px, py) { var a = (px - W / 2) / k, b = -(py - H / 2 - 10) / k; return { x: cxw + a * r.x + b * f.x, z: czw + a * r.z + b * f.z }; }
  function dirOnMap(yaw) { var dx = Math.sin(yaw), dz = Math.cos(yaw); return Math.atan2(dx * r.x + dz * r.z, -(dx * f.x + dz * f.z)); }
  function poly(pts, close) { pts.forEach(function (p, i) { var m = toMap(p[0], p[1]); if (i) cx.lineTo(m.x, m.y); else cx.moveTo(m.x, m.y); }); if (close) cx.closePath(); }
  function rr(x, y, w, h, rad) { cx.beginPath(); cx.roundRect(x, y, w, h, rad); }
  function dot(m, rad, fill, ring) { cx.beginPath(); cx.arc(m.x, m.y, rad, 0, Math.PI * 2); cx.fillStyle = fill; cx.fill(); if (ring) { cx.lineWidth = ring; cx.strokeStyle = '#fff'; cx.stroke(); } }

  /* ───── 장소 그림: 큰 기구는 생김새를 줄인 그림, 나머지는 종류 색 동그라미 ───── */
  function icon(id, m, col) {
    cx.save(); cx.translate(m.x, m.y); cx.lineCap = 'round'; cx.lineJoin = 'round';
    dot({ x: 0, y: 0 }, 13, '#fff', 0); dot({ x: 0, y: 0 }, 11, col, 0);
    cx.strokeStyle = '#fff'; cx.fillStyle = '#fff'; cx.lineWidth = 2;
    if (id === 'ferris-hill' || id === 'wheel') { cx.beginPath(); cx.arc(0, -1, 6.5, 0, Math.PI * 2); cx.stroke(); for (var i = 0; i < 4; i++) { var a = i * Math.PI / 4; cx.beginPath(); cx.moveTo(Math.cos(a) * 6.5, -1 + Math.sin(a) * 6.5); cx.lineTo(-Math.cos(a) * 6.5, -1 - Math.sin(a) * 6.5); cx.stroke(); } cx.beginPath(); cx.moveTo(-4, 8); cx.lineTo(0, -1); cx.lineTo(4, 8); cx.stroke(); }
    else if (id === 'coaster') { cx.beginPath(); cx.moveTo(-8, 5); cx.quadraticCurveTo(-4, -10, 0, 2); cx.quadraticCurveTo(4, 10, 8, -4); cx.stroke(); }
    else if (id === 'harmonia') { cx.beginPath(); cx.ellipse(-3, 4, 3, 2.4, -0.4, 0, Math.PI * 2); cx.fill(); cx.beginPath(); cx.moveTo(0, 4); cx.lineTo(0, -7); cx.lineTo(5, -4); cx.stroke(); }
    else if (id === 'carousel') { cx.beginPath(); cx.moveTo(-8, -1); cx.lineTo(0, -8); cx.lineTo(8, -1); cx.closePath(); cx.fill(); cx.fillRect(-6, 0, 2, 7); cx.fillRect(4, 0, 2, 7); cx.fillRect(-1, 0, 2, 7); }
    else if (id === 'safari') { dot({ x: 0, y: 2 }, 3.6, '#fff', 0); [[-5, -3], [-1.8, -6], [1.8, -6], [5, -3]].forEach(function (q) { dot({ x: q[0], y: q[1] }, 1.8, '#fff', 0); }); }
    else if (id === 'fountain' || id === 'plaza') { cx.beginPath(); cx.moveTo(0, -8); cx.quadraticCurveTo(6, 0, 0, 6); cx.quadraticCurveTo(-6, 0, 0, -8); cx.fill(); }
    else if (id === 'tree' || /고목|나무/.test(id)) { dot({ x: 0, y: -2 }, 5.5, '#fff', 0); cx.fillRect(-1, 2, 2, 6); }
    else dot({ x: 0, y: 0 }, 3.2, '#fff', 0);
    cx.restore();
  }
  // 롤롤이 얼굴(보스 구역 표): 분홍 코스터 앞차 + 큰 눈 + 화난 눈썹
  function rollol(m, s) {
    cx.save(); cx.translate(m.x, m.y); cx.scale(s, s);
    rr(-15, -11, 30, 22, 10); cx.fillStyle = COL.boss; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#fff'; cx.stroke();
    cx.fillStyle = '#fff3e0'; cx.fillRect(-15, 4, 30, 3);
    [-6, 6].forEach(function (ex) { dot({ x: ex, y: -2 }, 4.6, '#fff', 0); dot({ x: ex, y: -1.5 }, 2.6, '#3b3350', 0); });
    cx.strokeStyle = '#5a3f5c'; cx.lineWidth = 1.8; cx.beginPath(); cx.moveTo(-10, -9); cx.lineTo(-3, -7); cx.moveTo(10, -9); cx.lineTo(3, -7); cx.stroke();
    dot({ x: -11, y: 14 }, 3.4, '#6a5a86', 1.5); dot({ x: 11, y: 14 }, 3.4, '#6a5a86', 1.5);
    cx.restore();
  }
  // 산성비 오락기 표: 보라 오락기 + 화면 + 빗방울
  function cabinet(m) {
    cx.save(); cx.translate(m.x, m.y);
    rr(-10, -14, 20, 26, 5); cx.fillStyle = COL.arcade; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#fff'; cx.stroke();
    rr(-7, -10, 14, 10, 2); cx.fillStyle = '#3d4680'; cx.fill();
    cx.fillStyle = '#bfe9ff'; [[-3, -7], [2, -4], [4, -8]].forEach(function (q) { cx.beginPath(); cx.ellipse(q[0], q[1], 1.2, 2, 0, 0, Math.PI * 2); cx.fill(); });
    cx.fillStyle = '#ffd166'; cx.fillRect(-7, 3, 14, 3);
    cx.restore();
  }

  function draw() {
    if (!root || !src) return;
    var rc = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    if (rc.width !== W || rc.height !== H || d !== dpr) { W = rc.width; H = rc.height; dpr = d; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var geo = src.geometry && src.geometry(); if (!geo || !W) return;
    setFrame(geo);
    var now = performance.now(), pts = []; try { pts = (src.points && src.points()) || []; } catch (e) { pts = []; }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 바다 · 물결 줄
    var sg = cx.createLinearGradient(0, 0, 0, H); sg.addColorStop(0, COL.sea2); sg.addColorStop(1, COL.sea); cx.fillStyle = sg; cx.fillRect(0, 0, W, H);
    cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 2;
    for (var wy = 30; wy < H; wy += 46) for (var wx = ((wy / 46) % 2) * 40; wx < W; wx += 90) { cx.beginPath(); cx.moveTo(wx, wy); cx.quadraticCurveTo(wx + 8, wy - 5, wx + 16, wy); cx.quadraticCurveTo(wx + 24, wy + 5, wx + 32, wy); cx.stroke(); }
    // 섬: 모래 테두리 · 풀 · 흰 선
    cx.beginPath(); poly(geo.outline, true); cx.fillStyle = COL.sand; cx.fill(); cx.lineWidth = 5; cx.strokeStyle = COL.edge; cx.stroke();
    cx.save(); cx.beginPath(); poly(geo.outline.map(function (p) { return [p[0] * 0.95, p[1] * 0.95]; }), true); cx.fillStyle = COL.land; cx.fill(); cx.restore();
    cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.strokeStyle = COL.path; cx.lineWidth = Math.max(2.5, 2.6 * k);
    (geo.paths || []).forEach(function (p) { if (p.length < 2) return; cx.beginPath(); poly(p, false); cx.stroke(); });
    if (geo.plaza) { var pm = toMap(geo.plaza.x, geo.plaza.z); cx.beginPath(); cx.arc(pm.x, pm.y, geo.plaza.r * k, 0, Math.PI * 2); cx.fillStyle = COL.plaza; cx.fill(); }
    var labels = [], out = { names: [], me: null, zone: null, arcade: null };
    // 보스 구역: 보랏빛 땅 + 도는 소용돌이 + 롤롤이 얼굴
    pts.filter(function (p) { return p.kind === 'zone'; }).forEach(function (p) {
      var m = toMap(p.x, p.z), R = Math.max(18, (p.r || 10) * k * 1.4), t = now / 900;
      var g = cx.createRadialGradient(m.x, m.y, 2, m.x, m.y, R * 1.6); g.addColorStop(0, 'rgba(120,80,190,.75)'); g.addColorStop(0.6, 'rgba(150,110,220,.35)'); g.addColorStop(1, 'rgba(150,110,220,0)');
      cx.fillStyle = g; cx.beginPath(); cx.arc(m.x, m.y, R * 1.6, 0, Math.PI * 2); cx.fill();
      cx.lineWidth = 3; ['#ff8fc8', '#a98bff', '#7fd8ff'].forEach(function (c, i) { cx.strokeStyle = c; cx.beginPath(); for (var u = 0; u <= 1.001; u += 0.05) { var a = t + i * 2.1 + u * 4.2, rad = 4 + u * R; var x = m.x + Math.cos(a) * rad, y = m.y + Math.sin(a) * rad; if (u === 0) cx.moveTo(x, y); else cx.lineTo(x, y); } cx.stroke(); });
      rollol({ x: m.x, y: m.y - 2 + Math.sin(now / 300) * 2 }, 1.15);
      labels.push({ text: p.label || '나무 터널', x: m.x, y: m.y + 26, pri: 0, big: true, color: COL.zone });
      out.zone = { x: m.x, y: m.y };
    });
    // 회사 지도 장소(이름 그대로) — 큰 기구는 그림, 나머지는 작은 점
    var BIG = { 'ferris-hill': 1, coaster: 1, harmonia: 1, carousel: 2, safari: 2, fountain: 3, plaza: 3 };   // 값 = 이름표 차례(작을수록 먼저 — 큰 기구 이름이 먼저 자리를 잡는다)
    (geo.places || []).forEach(function (p) {
      var m = toMap(p.x, p.z), col = KIND[p.kind] || '#ffb627', big = !!BIG[p.id];
      if (big) icon(p.id, m, col); else { dot(m, 5.5, '#fff', 0); dot(m, 3.8, col, 0); }
      labels.push({ text: p.name, x: m.x, y: m.y + (big ? 15 : 7), up: m.y - (big ? 15 : 7), pri: big ? 1 + BIG[p.id] : 6, big: !!big });
    });
    // 점검대 · 오락기 · 포털 · 전광판 · 다음 · 다른 아이들 · 나
    pts.forEach(function (p) {
      var m = toMap(p.x, p.z), col = p.color || COL[p.kind] || COL.ink;
      if (p.kind === 'ride') {
        dot(m, 8, '#fff', 0); dot(m, 6, col, 0);
        cx.save(); cx.translate(m.x, m.y); cx.rotate(-0.7); cx.fillStyle = '#fff'; cx.fillRect(-1.2, -4, 2.4, 8); cx.beginPath(); cx.arc(0, -4, 2.6, 0, Math.PI * 2); cx.fill(); cx.restore();
        if (p.open) { rr(m.x + 6, m.y - 16, 12, 12, 6); cx.fillStyle = COL.open; cx.fill(); cx.lineWidth = 1.5; cx.strokeStyle = '#fff'; cx.stroke(); cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(m.x + 9, m.y - 10); cx.lineTo(m.x + 11.5, m.y - 7.5); cx.lineTo(m.x + 15, m.y - 12.5); cx.stroke(); }
      } else if (p.kind === 'arcade') {
        cabinet(m); labels.push({ text: p.label || '산성비 오락기', x: m.x, y: m.y + 15, up: m.y - 16, pri: 1.5, big: true, color: COL.arcade }); out.arcade = { x: m.x, y: m.y };
      } else if (p.kind === 'portal') {
        dot(m, 9, '#fff', 0); cx.beginPath(); cx.arc(m.x, m.y, 6, 0, Math.PI * 2); cx.lineWidth = 3.5; cx.strokeStyle = col; cx.stroke(); dot(m, 2.2, col, 0);
        if (p.label) labels.push({ text: p.label, x: m.x, y: m.y + 11, pri: 1, big: false });
      } else if (p.kind === 'place') {
        rr(m.x - 8, m.y - 8, 16, 16, 4); cx.fillStyle = '#fff'; cx.fill(); rr(m.x - 6, m.y - 6, 12, 12, 3); cx.fillStyle = col; cx.fill();
        if (p.label) labels.push({ text: p.label, x: m.x, y: m.y + 10, pri: 3, big: false });
      } else if (p.kind === 'goal') {
        var pl = 0.5 + 0.5 * Math.sin(now / 220);
        cx.beginPath(); cx.arc(m.x, m.y, 12 + 7 * pl, 0, Math.PI * 2); cx.fillStyle = 'rgba(255,207,74,' + (0.45 - 0.3 * pl).toFixed(2) + ')'; cx.fill();
        cx.save(); cx.translate(m.x, m.y - 6); cx.beginPath(); cx.moveTo(0, 12); cx.bezierCurveTo(-11, -1, -10, -16, 0, -16); cx.bezierCurveTo(10, -16, 11, -1, 0, 12); cx.closePath(); cx.fillStyle = col; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#fff'; cx.stroke(); cx.beginPath(); cx.arc(0, -6, 3.8, 0, Math.PI * 2); cx.fillStyle = '#fff'; cx.fill(); cx.restore();
      } else if (p.kind === 'ally') dot(m, 4, col, 1.5);
    });
    // 이름표: 중요한 것부터 놓고, 앞 글자와 겹치면 뺀다
    var used = [], me0 = pts.filter(function (p) { return p.kind === 'me'; })[0];
    if (me0) { var mq = toMap(me0.x, me0.z); used.push({ x: mq.x - 15, y: mq.y - 15, w: 30, h: 30 }); }   // 내 화살표 자리는 비운다(이름표가 나를 덮지 않게)
    labels.sort(function (a, b) { return a.pri - b.pri; }).forEach(function (L) {
      cx.font = (L.big ? '15px ' : '11.5px ') + FONT;
      var w = cx.measureText(L.text).width + (L.big ? 14 : 7), h = L.big ? 22 : 15, lx = Math.max(4, Math.min(W - w - 4, L.x - w / 2)), ly = -1;
      function free(y) { for (var i = 0; i < used.length; i++) { var u = used[i]; if (lx < u.x + u.w && u.x < lx + w && y < u.y + u.h && u.y < y + h) return false; } return true; }
      // 아래가 막히면 위(그림 위쪽)에 — 둘 다 막히면 뺀다
      [L.y, L.up != null ? L.up - h : null].some(function (y) { if (y == null) return false; y = Math.max(4, Math.min(H - h - 4, y)); if (free(y)) { ly = y; return true; } return false; });
      if (ly < 0) return;
      used.push({ x: lx, y: ly, w: w, h: h });
      rr(lx, ly, w, h, h / 2); cx.fillStyle = L.color ? L.color : L.big ? 'rgba(255,252,245,.97)' : 'rgba(255,252,245,.85)'; cx.fill();
      cx.fillStyle = L.color ? '#fff' : COL.ink; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(L.text, lx + w / 2, ly + h / 2 + 0.5);
      out.names.push(L.text);
    });
    // 나: 숨쉬는 고리 + 화살표(맨 위)
    var me = pts.filter(function (p) { return p.kind === 'me'; })[0];
    if (me) {
      var mm = toMap(me.x, me.z), pl2 = 0.5 + 0.5 * Math.sin(now / 260);
      cx.beginPath(); cx.arc(mm.x, mm.y, 14 + 8 * pl2, 0, Math.PI * 2); cx.fillStyle = 'rgba(255,159,67,' + (0.4 - 0.28 * pl2).toFixed(2) + ')'; cx.fill();
      cx.save(); cx.translate(mm.x, mm.y); cx.rotate(dirOnMap(me.yaw || 0));
      var L2 = 12; cx.beginPath(); cx.moveTo(0, -L2); cx.lineTo(L2 * 0.72, L2 * 0.72); cx.lineTo(0, L2 * 0.3); cx.lineTo(-L2 * 0.72, L2 * 0.72); cx.closePath();
      cx.lineWidth = 3.5; cx.strokeStyle = '#fff'; cx.stroke(); cx.fillStyle = COL.me; cx.fill(); cx.restore();
      out.me = { x: mm.x, y: mm.y };
    }
    info = out;
  }
  function loop() { if (!root) return; draw(); raf = requestAnimationFrame(loop); }

  function open() {
    if (root || !src) return false;
    root = document.createElement('div');
    lastFocus = document.activeElement;
    root.className = 'bm'; root.setAttribute('data-ui', ''); root.setAttribute('data-bigmap', ''); root.tabIndex = -1;
    root.innerHTML = '<div class="bm-box"><canvas class="bm-cv" aria-label="도로랜드 섬 큰 지도"></canvas><span class="bm-t">도로랜드</span>' +
      '<button type="button" class="bm-x" data-bmclose aria-label="지도 닫기">×<kbd>M</kbd></button></div>';
    document.body.appendChild(root);
    cv = root.querySelector('canvas'); cx = cv.getContext('2d'); W = H = 0;
    root.querySelector('[data-bmclose]').addEventListener('click', function (e) { e.stopPropagation(); close(); });
    root.addEventListener('pointerdown', function (e) { if (e.target === root) close(); });   // 바깥(어두운 곳) 누르면 닫힘
    cv.addEventListener('contextmenu', function (e) {
      e.preventDefault(); if (!src.onWalk) return;
      var rc = cv.getBoundingClientRect(), w = toWorld(e.clientX - rc.left, e.clientY - rc.top); close(); src.onWalk(w.x, w.z);
    });
    raf = requestAnimationFrame(loop);
    try { root.focus({ preventScroll: true }); } catch (e) { /* */ }   // 포커스를 지도 안으로(Space · Enter 가 닫기 단추를 누르지 않게 판 자체에)
    if (src.onOpen) src.onOpen(true);
    return true;
  }
  function close() {
    if (!root) return false;
    cancelAnimationFrame(raf); root.remove(); root = null; cv = cx = null;
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* */ }
    lastFocus = null;
    if (src && src.onOpen) src.onOpen(false);
    return true;
  }
  function toggle() { return isOpen() ? (close(), false) : (src && src.enabled && !src.enabled() ? false : open()); }

  // 열린 동안 Esc · Tab 은 글 칸(채팅)보다 먼저: Esc 는 어디에 있든 닫고, Tab 은 지도 안에서만 돈다(미니게임 모음과 같은 규칙, Codex 12/5 G6). M 은 글 칸이면 글자로
  window.addEventListener('keydown', function (e) {
    if (!src || e.ctrlKey || e.metaKey || e.altKey) return;
    if (root && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) close(); return; }
    if (root && DL.util.trapTab(root, e)) { e.stopImmediatePropagation(); return; }
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (root && e.code === 'KeyM') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) close(); return; }
    if (e.code === 'KeyM' && !e.repeat && (!src.enabled || src.enabled())) { e.preventDefault(); e.stopImmediatePropagation(); open(); }
  }, true);

  DL.BigMap = {
    bind: function (s) { src = s; }, open: function () { return src && (!src.enabled || src.enabled()) ? open() : false; }, close: close, toggle: toggle, isOpen: isOpen,
    drawn: function () { return info; }
  };
})();
