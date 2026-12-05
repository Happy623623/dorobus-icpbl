/* minimap.js — 오른쪽 아래 작은 지도. 섬(demo-flow.js → world.js 섬)과 토벌(raid-3d.js 경기장)이 같이 쓴다. 그리기는 <canvas> 2D 하나, 초당 12번.
   지도는 화면과 같은 쪽을 위로 돌려 그린다(카메라가 보는 쪽 = 지도 위) — 지도에서 오른쪽을 누르면 화면에서도 오른쪽으로 간다.
   조작: 왼쪽 클릭 · 끌기 = 카메라를 거기로(onLook) · 우클릭 = 거기로 걷기(onMove). 뿌리에 data-ui 를 단다(마우스를 가둔 동안 조작이 화면 단추로 넘겨주는 표시).
         onOpen 을 주면(섬, 기획/32): 왼쪽 클릭(끌지 않고 뗌) = 큰 지도 열기(onOpen) · 왼쪽 끌기 = 카메라를 거기로.

   DL.Minimap.mount(box, opts) → { el, update(), destroy(), toClient(x, z) → { x, y }, toWorld(cx, cy) → { x, z }, drawn() }
     opts = { title?,
              shape() → { outline?: [[x, z]…], paths?: [[[x, z]…]…], plaza?: { x, z, r }, circle?: { x, z, r } } | null(아직 준비 안 됨 — 다음에 다시 부른다),
              points() → [{ x, z, kind: 'me' | 'ally' | 'enemy' | 'boss' | 'place' | 'portal' | 'zone' | 'landmark' | 'ride' | 'goal' | 'arcade', label?, yaw?, r?, color?, open?, boss? }],
                arcade = 산성비 오락기(보라 오락기 그림) · zone 에 boss 면 가운데 롤롤이 얼굴,
                ride = 놀이기구 점검대(open 이면 '열림' 표) · goal = 다음에 갈 곳(크게 숨쉬는 핀 + 이름표, 지도 밖이면 가장자리에 붙어 쪽을 가리킴),
              view?() → { x, z, quad? } | null(카메라가 보는 땅 자리 — 없으면 카메라 틀을 안 그림. quad = 화면 네 귀퉁이 땅 자리 [[x, z]×4], groundQuad 로 만든다),
              viewSize?: { w, h } | () → { w, h }(quad 가 없을 때 대강 네모, m),
              up?() → 각도(땅에서 지도 위쪽 = (sin a, cos a), 기본 0 = +z),
              span: 지도 한 변이 덮는 m, home?: { x, z }(처음 가운데), follow?: bool(내가 가장자리 가까이 가면 지도가 따라 밀린다),
              onLook?(x, z), onMove?(x, z), onOpen?(), fps?(기본 12) }
   DL.Minimap.groundQuad(camera, y?, maxD?) → [[x, z]×4] — 카메라 화면 네 귀퉁이가 닿는 땅(view().quad 에 넣는다)
     좌표는 섬 · 토벌 모두 x 오른쪽 · z 앞(world.js mapGeometry 와 같다). yaw 는 (sin, cos) 쪽을 본다(바빌론 rotation.y). */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var COL = {
    sea: '#bfe4f7', land: '#c4ecae', landEdge: '#ffffff', path: '#fff4dc', plaza: '#ffe7c4',
    arena: '#fff4e2', arenaEdge: '#ffb6c8', grass: '#a8e6a0', lavaSea: '#c2412e', basalt: '#4a3346', lava: '#ff8a3d',
    me: '#ff9f43', ally: '#5fb8f0', enemy: '#ff5f6d', boss: '#ff6f86', place: '#ffb627', portal: '#9a7bff', zone: '#8a6cc8', ride: '#38c6f4', goal: '#ffb627', open: '#4cc970',
    ink: '#4a3f5c', view: 'rgba(255,255,255,.95)'
  };
  var FONT = "'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

  function mount(box, opts) {
    var o = Object.assign({ span: 100, fps: 12 }, opts || {});
    var el = document.createElement('div');
    el.className = 'mm'; el.setAttribute('data-ui', ''); el.setAttribute('data-minimap', '');
    el.innerHTML = '<canvas class="mm-cv" aria-label="작은 지도 — 왼쪽 클릭 카메라 이동 · 우클릭 걷기"></canvas>' + (o.title ? '<span class="mm-t">' + String(o.title).replace(/[&<>"]/g, '') + '</span>' : '');
    box.appendChild(el);
    var cv = el.querySelector('canvas'), cx = cv.getContext('2d');
    var S = 0, dpr = 1, shape = null, center = o.home ? { x: o.home.x, z: o.home.z } : null, alive = true, raf = 0, lastDraw = 0, pings = [], info = { me: null, view: null, points: 0 };
    var up = 0, f = { x: 0, z: 1 }, r = { x: 1, z: 0 }, k = 1;

    /* ───── 땅 ↔ 지도 ───── */
    function setFrame() {
      up = o.up ? +o.up() || 0 : 0; f.x = Math.sin(up); f.z = Math.cos(up); r.x = f.z; r.z = -f.x;   // 오른쪽 = (fz, -fx) — 바빌론 왼손 좌표
      k = S / o.span;
    }
    function toMap(x, z) { var dx = x - center.x, dz = z - center.z; return { x: S / 2 + k * (dx * r.x + dz * r.z), y: S / 2 - k * (dx * f.x + dz * f.z) }; }
    function toWorld(px, py) { var a = (px - S / 2) / k, b = -(py - S / 2) / k; return { x: center.x + a * r.x + b * f.x, z: center.z + a * r.z + b * f.z }; }
    function dirOnMap(yaw) { var dx = Math.sin(yaw), dz = Math.cos(yaw); return Math.atan2(dx * r.x + dz * r.z, -(dx * f.x + dz * f.z)); }   // 지도 위 각도(위 = 0, 시계 방향)

    /* ───── 그리기 ───── */
    function resize() {
      var w = el.clientWidth; if (!w) return false;
      var d = Math.min(2, window.devicePixelRatio || 1);
      if (w !== S || d !== dpr) { S = w; dpr = d; cv.width = Math.round(S * dpr); cv.height = Math.round(S * dpr); }
      return true;
    }
    function poly(pts, close) { pts.forEach(function (p, i) { var m = toMap(p[0], p[1]); if (i) cx.lineTo(m.x, m.y); else cx.moveTo(m.x, m.y); }); if (close) cx.closePath(); }
    function circle(x, z, rr) { var m = toMap(x, z); cx.beginPath(); cx.arc(m.x, m.y, Math.max(1, rr * k), 0, Math.PI * 2); return m; }
    function drawGround() {
      if (shape && shape.outline) {
        cx.fillStyle = COL.sea; cx.fillRect(0, 0, S, S);
        cx.beginPath(); poly(shape.outline, true); cx.fillStyle = COL.land; cx.fill(); cx.lineWidth = 2; cx.strokeStyle = COL.landEdge; cx.stroke();
        if (shape.plaza) { circle(shape.plaza.x, shape.plaza.z, shape.plaza.r); cx.fillStyle = COL.plaza; cx.fill(); }
        cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.strokeStyle = COL.path; cx.lineWidth = Math.max(1.4, 1.5 * k);
        (shape.paths || []).forEach(function (p) { if (p.length < 2) return; cx.beginPath(); poly(p, false); cx.stroke(); });
      } else if (shape && shape.circle) {
        var c = shape.circle;
        cx.fillStyle = c.lava ? COL.lavaSea : COL.grass; cx.fillRect(0, 0, S, S);   // 2단계 용암 굴: 둘레 = 용암 바다 · 바닥 = 현무암 · 웅덩이(기획/33)
        circle(c.x, c.z, c.r); cx.fillStyle = c.lava ? COL.basalt : COL.arena; cx.fill(); cx.lineWidth = 3; cx.strokeStyle = c.lava ? COL.lava : COL.arenaEdge; cx.stroke();
        info.pools = c.lava ? c.lava.length : 0; info.r = c.r;
        if (c.lava) c.lava.forEach(function (L) { circle(L.x, L.z, L.r); cx.fillStyle = COL.lava; cx.fill(); });
        else { circle(c.x, c.z, c.r * 0.5); cx.lineWidth = 1; cx.strokeStyle = 'rgba(255,182,200,.45)'; cx.stroke(); }
      } else { cx.fillStyle = COL.sea; cx.fillRect(0, 0, S, S); }
    }
    // 글자: 그림을 다 그린 뒤 중요한 것부터(장소 → 보스 → 구역 → 땅 이름) 놓고, 앞의 글자와 겹치면 뺀다
    function drawLabels(list) {
      var used = [], t = el.querySelector('.mm-t');
      if (t && t.offsetWidth) used.push({ x: 0, y: 0, w: t.offsetLeft + t.offsetWidth + 4, h: t.offsetTop + t.offsetHeight + 3 });   // 지도 이름표 자리는 비운다
      list.sort(function (a, b) { return a.pri - b.pri; }).forEach(function (L) {
        var faint = L.pri >= 9, goal = !!L.goal;
        cx.font = (goal ? '13px ' : faint ? '11px ' : '12px ') + FONT;
        var w = cx.measureText(L.text).width + (faint ? 4 : goal ? 14 : 10), h = goal ? 20 : faint ? 14 : 17, lx = Math.max(2, Math.min(S - w - 2, L.x - w / 2)), ly = Math.max(2, Math.min(S - h - 2, L.y));
        for (var i = 0; i < used.length; i++) { var u = used[i]; if (lx < u.x + u.w && u.x < lx + w && ly < u.y + u.h && u.y < ly + h) return; }
        used.push({ x: lx, y: ly, w: w, h: h });
        cx.textAlign = 'left'; cx.textBaseline = 'middle';
        if (faint) { cx.fillStyle = 'rgba(74,63,92,.55)'; cx.fillText(L.text, lx + 2, ly + h / 2 + 0.5); return; }
        if (goal) { cx.fillStyle = L.color || COL.goal; cx.beginPath(); cx.roundRect(lx, ly, w, h, 10); cx.fill(); cx.lineWidth = 2; cx.strokeStyle = '#fff'; cx.stroke(); cx.fillStyle = '#fff'; cx.fillText(L.text, lx + 7, ly + h / 2 + 0.5); return; }
        cx.fillStyle = 'rgba(255,252,245,.92)'; cx.beginPath(); cx.roundRect(lx, ly, w, h, 8); cx.fill();
        cx.fillStyle = COL.ink; cx.fillText(L.text, lx + 5, ly + h / 2 + 0.5);
      });
      return used.length;
    }
    function inside(m, pad) { return m.x >= pad && m.y >= pad && m.x <= S - pad && m.y <= S - pad; }
    function clampEdge(m, pad) { var c = S / 2, dx = m.x - c, dy = m.y - c, s = Math.max(Math.abs(dx), Math.abs(dy)) / (c - pad); return s > 1 ? { x: c + dx / s, y: c + dy / s, out: true } : { x: m.x, y: m.y, out: false }; }
    function dot(m, rad, fill, ring) { cx.beginPath(); cx.arc(m.x, m.y, rad, 0, Math.PI * 2); cx.fillStyle = fill; cx.fill(); if (ring) { cx.lineWidth = ring; cx.strokeStyle = '#fff'; cx.stroke(); } }
    function draw() {
      if (!resize()) return;
      if (!shape || shape.circle) { shape = o.shape ? o.shape() : null; }   // 섬 모양은 한 번만 · 경기장 원은 매번(변신으로 줄고 용암 굴이 된다)
      var pts = []; try { pts = (o.points && o.points()) || []; } catch (e) { pts = []; }
      var me = pts.filter(function (p) { return p.kind === 'me'; })[0];
      setFrame();
      if (!center) center = shape && shape.circle ? { x: shape.circle.x, z: shape.circle.z } : me ? { x: me.x, z: me.z } : { x: 0, z: 0 };
      if (o.follow && me) {   // 내가 지도 안쪽 65% 를 벗어나면 그만큼 지도를 민다
        var lim = o.span * 0.325, dx = me.x - center.x, dz = me.z - center.z, a = dx * r.x + dz * r.z, b = dx * f.x + dz * f.z;
        var ea = Math.abs(a) > lim ? a - Math.sign(a) * lim : 0, eb = Math.abs(b) > lim ? b - Math.sign(b) * lim : 0;
        center.x += ea * r.x + eb * f.x; center.z += ea * r.z + eb * f.z;
      }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, S, S);
      drawGround();
      var labels = [], order = { zone: 0, landmark: 1, place: 2, portal: 2, ride: 2, arcade: 2, enemy: 3, ally: 4, boss: 5, goal: 6, me: 7 };
      // 땅 이름(흐린 글자)은 장소 표 가까이(지도에서 26px 안)면 뺀다 — 광장 둘레가 글자로 덮이지 않게
      var marks = pts.filter(function (p) { return p.kind === 'place' || p.kind === 'portal' || p.kind === 'ride' || p.kind === 'goal' || p.kind === 'arcade'; }).map(function (p) { return toMap(p.x, p.z); });
      function crowded(m) { for (var i = 0; i < marks.length; i++) if (Math.hypot(marks[i].x - m.x, marks[i].y - m.y) < 26) return true; return false; }
      pts.slice().sort(function (p, q) { return (order[p.kind] || 0) - (order[q.kind] || 0); }).forEach(function (p) {
        var m = toMap(p.x, p.z), col = p.color || COL[p.kind] || COL.ink;
        if (p.kind === 'zone') {   // 이상 현상 구역: 보랏빛으로 물든 둥근 땅
          circle(p.x, p.z, p.r || 8); cx.fillStyle = 'rgba(110,80,160,.42)'; cx.fill(); cx.setLineDash([3, 3]); cx.lineWidth = 1.5; cx.strokeStyle = '#b48cff'; cx.stroke(); cx.setLineDash([]);
          if (p.boss) {   // 롤롤이 얼굴(분홍 코스터 앞차 · 큰 눈) — 가장자리 밖이면 가장자리에 붙어 쪽을 가리킨다
            var eb = clampEdge(m, 12);
            cx.save(); cx.translate(eb.x, eb.y); cx.globalAlpha = eb.out ? 0.75 : 1;
            cx.beginPath(); cx.roundRect(-10, -7.5, 20, 15, 7); cx.fillStyle = '#ff8fa3'; cx.fill(); cx.lineWidth = 2; cx.strokeStyle = '#fff'; cx.stroke();
            [-4, 4].forEach(function (ex) { cx.beginPath(); cx.arc(ex, -1, 3, 0, Math.PI * 2); cx.fillStyle = '#fff'; cx.fill(); cx.beginPath(); cx.arc(ex, -0.6, 1.7, 0, Math.PI * 2); cx.fillStyle = '#3b3350'; cx.fill(); });
            cx.restore();
          }
          if (p.label && inside(m, 6)) labels.push({ text: p.label, x: m.x, y: m.y - (p.r || 8) * k - 16, pri: 3 });
        } else if (p.kind === 'landmark') {   // 땅 이름(흐린 글자)은 지도가 작으면(좁은 창) 뺀다
          if (p.label && S >= 160 && inside(m, 4) && !crowded(m)) labels.push({ text: p.label, x: m.x, y: m.y - 7, pri: 9 });
        } else if (p.kind === 'place' || p.kind === 'portal') {   // 장소: 가장자리 밖이면 가장자리에 붙여 흐리게(어느 쪽인지는 보이게)
          var e = clampEdge(m, 8);
          cx.globalAlpha = e.out ? 0.6 : 1;
          if (p.kind === 'portal') { dot(e, 6, '#fff', 0); cx.beginPath(); cx.arc(e.x, e.y, 4.2, 0, Math.PI * 2); cx.lineWidth = 2.6; cx.strokeStyle = col; cx.stroke(); dot(e, 1.6, col, 0); }
          else { cx.fillStyle = '#fff'; cx.beginPath(); cx.roundRect(e.x - 6, e.y - 6, 12, 12, 3); cx.fill(); cx.fillStyle = col; cx.beginPath(); cx.roundRect(e.x - 4, e.y - 4, 8, 8, 2); cx.fill(); }
          cx.globalAlpha = 1;
          if (p.label && !e.out) labels.push({ text: p.label, x: e.x, y: e.y + 8, pri: 1 });
        } else if (p.kind === 'arcade') {   // 산성비 오락기: 보라 오락기 + 화면
          var ea = clampEdge(m, 8);
          cx.globalAlpha = ea.out ? 0.6 : 1;
          cx.fillStyle = '#fff'; cx.beginPath(); cx.roundRect(ea.x - 6.5, ea.y - 8, 13, 16, 3); cx.fill();
          cx.fillStyle = p.color || '#6f8fce'; cx.beginPath(); cx.roundRect(ea.x - 5, ea.y - 6.5, 10, 13, 2); cx.fill();
          cx.fillStyle = '#3d4680'; cx.fillRect(ea.x - 3.5, ea.y - 5, 7, 5);
          cx.globalAlpha = 1;
          if (p.label && !ea.out && S >= 160) labels.push({ text: p.label, x: ea.x, y: ea.y + 9, pri: 2 });
        } else if (p.kind === 'ride') {   // 놀이기구 점검대: 계열 색 동그라미 · 열렸으면 초록 '열림' 표
          var er = clampEdge(m, 8);
          cx.globalAlpha = er.out ? 0.55 : 1;
          dot(er, 6.5, '#fff', 0); dot(er, 4.6, col, 0);
          if (p.open && !er.out) {
            cx.font = '10px ' + FONT; var bw = cx.measureText('열림').width + 8;
            cx.fillStyle = COL.open; cx.beginPath(); cx.roundRect(er.x + 5, er.y - 15, bw, 13, 6); cx.fill(); cx.lineWidth = 1.5; cx.strokeStyle = '#fff'; cx.stroke();
            cx.fillStyle = '#fff'; cx.textAlign = 'left'; cx.textBaseline = 'middle'; cx.fillText('열림', er.x + 9, er.y - 8.2);
          }
          cx.globalAlpha = 1;
          if (p.label && !er.out && S >= 160) labels.push({ text: p.label, x: er.x, y: er.y + 8, pri: 4 });
        } else if (p.kind === 'goal') {   // 다음에 갈 곳: 크게 숨쉬는 핀 · 지도 밖이면 가장자리에 붙는다
          var eg = clampEdge(m, 14), pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
          cx.beginPath(); cx.arc(eg.x, eg.y, 11 + 7 * pulse, 0, Math.PI * 2); cx.fillStyle = 'rgba(255,207,74,' + (0.45 - 0.3 * pulse).toFixed(2) + ')'; cx.fill();
          cx.save(); cx.translate(eg.x, eg.y - 4);
          cx.beginPath(); cx.moveTo(0, 12); cx.bezierCurveTo(-11, -1, -10, -16, 0, -16); cx.bezierCurveTo(10, -16, 11, -1, 0, 12); cx.closePath();
          cx.fillStyle = col; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#fff'; cx.stroke();
          cx.beginPath(); cx.arc(0, -6, 3.8, 0, Math.PI * 2); cx.fillStyle = '#fff'; cx.fill();
          cx.restore();
          info.goal = { x: eg.x, y: eg.y, out: eg.out };
          if (p.label) labels.push({ text: p.label, x: eg.x, y: eg.out ? eg.y - 38 : eg.y + 11, pri: 0, goal: true, color: col });
        } else if (p.kind === 'enemy') { if (inside(m, 2)) dot(m, 3.4, col, 1.2); }
        else if (p.kind === 'ally') { if (inside(m, 2)) dot(m, 4.2, col, 1.6); }
        else if (p.kind === 'boss') {
          var br = Math.max(6, (p.r || 2) * k), pulse = 1 + 0.08 * Math.sin(performance.now() / 160);
          dot(m, br * pulse + 2.5, 'rgba(255,111,134,.28)', 0); dot(m, br, col, 2.2);
          if (p.yaw != null) { var ba = dirOnMap(p.yaw); cx.beginPath(); cx.moveTo(m.x + Math.sin(ba) * (br + 5), m.y - Math.cos(ba) * (br + 5)); cx.lineTo(m.x + Math.sin(ba + 0.5) * br, m.y - Math.cos(ba + 0.5) * br); cx.lineTo(m.x + Math.sin(ba - 0.5) * br, m.y - Math.cos(ba - 0.5) * br); cx.closePath(); cx.fillStyle = '#fff'; cx.fill(); }
          if (p.label) labels.push({ text: p.label, x: m.x, y: m.y + br + 3, pri: 2 });
        }
      });
      if (!pts.some(function (p) { return p.kind === 'goal'; })) info.goal = null;
      info.labels = drawLabels(labels);
      // 나: 화살표(바라보는 쪽) — 글자 위에 그린다
      info.me = null;
      if (me) {
        var mm = clampEdge(toMap(me.x, me.z), 6), ang = dirOnMap(me.yaw || 0), L = 8;
        cx.save(); cx.translate(mm.x, mm.y); cx.rotate(ang);
        cx.beginPath(); cx.moveTo(0, -L); cx.lineTo(L * 0.72, L * 0.72); cx.lineTo(0, L * 0.3); cx.lineTo(-L * 0.72, L * 0.72); cx.closePath();
        cx.lineJoin = 'round'; cx.lineWidth = 3; cx.strokeStyle = '#fff'; cx.stroke(); cx.fillStyle = me.color || COL.me; cx.fill();
        cx.restore();
        info.me = { x: mm.x, y: mm.y, ang: ang };
      }
      // 카메라 틀: 지금 화면이 보는 땅(대강)
      var v = null; try { v = o.view ? o.view() : null; } catch (er) { v = null; }
      if (v) {
        var vs = typeof o.viewSize === 'function' ? o.viewSize() : (o.viewSize || { w: 36, h: 26 }), vm = toMap(v.x, v.z), w2 = vs.w * k, h2 = vs.h * k;
        cx.lineWidth = 1.6; cx.strokeStyle = COL.view; cx.fillStyle = 'rgba(255,255,255,.12)'; cx.lineJoin = 'round';
        cx.beginPath();
        if (v.quad && v.quad.length === 4) poly(v.quad, true); else cx.roundRect(vm.x - w2 / 2, vm.y - h2 / 2, w2, h2, 3);   // 화면 네 귀퉁이가 있으면 사다리꼴, 없으면 대강 네모
        cx.fill(); cx.stroke();
        info.view = { x: vm.x, y: vm.y, w: w2, h: h2 };
      } else info.view = null;
      // 우클릭한 자리 표시(작은 고리가 줄며 사라짐)
      var now = performance.now();
      pings = pings.filter(function (pg) { var t = (now - pg.t) / 600; if (t >= 1) return false; var m = toMap(pg.x, pg.z); cx.beginPath(); cx.arc(m.x, m.y, 9 - 6 * t, 0, Math.PI * 2); cx.lineWidth = 2; cx.strokeStyle = 'rgba(126,232,140,' + (1 - t) + ')'; cx.stroke(); return true; });
      info.points = pts.length;
    }
    function loop(now) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (now - lastDraw < 1000 / o.fps || document.hidden || !el.offsetParent) return;
      lastDraw = now; draw();
    }
    raf = requestAnimationFrame(loop);

    /* ───── 클릭 ───── */
    function at(e) { var rc = cv.getBoundingClientRect(); return toWorld((e.clientX - rc.left) * (S / (rc.width || S)), (e.clientY - rc.top) * (S / (rc.height || S))); }
    var dragging = false, lastRight = 0, press = null;   // press = 큰 지도를 여는 누름(끌면 카메라 옮기기로 바뀜)
    function move(e) { if (!o.onMove || !center) return; var w = at(e); pings.push({ x: w.x, z: w.z, t: performance.now() }); o.onMove(w.x, w.z); draw(); }
    function look(e) { if (!o.onLook || !center) return; var w = at(e); o.onLook(w.x, w.z); }
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      if (e.button === 2) { lastRight = performance.now(); move(e); }
      else if (e.button === 0) {
        dragging = true; try { el.setPointerCapture(e.pointerId); } catch (er) { /* 가짜 이벤트면 못 잡는다 */ }
        if (o.onOpen) press = { x: e.clientX, y: e.clientY, moved: false }; else look(e);
      }
    });
    el.addEventListener('pointermove', function (e) {
      if (!dragging || !(e.buttons & 1)) return;
      if (press && !press.moved) { if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) return; press.moved = true; }
      look(e);
    });
    el.addEventListener('pointerup', function (e) { var p = press; press = null; dragging = false; if (p && !p.moved && e.button === 0 && o.onOpen) o.onOpen(); });
    el.addEventListener('pointercancel', function () { dragging = false; press = null; });
    // 우클릭은 pointerdown 에서 이미 걸었다. contextmenu 만 오는 경우(가짜 이벤트)에만 여기서 건다
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); if (performance.now() - lastRight > 300) move(e); });

    return {
      el: el,
      update: function () { draw(); },
      toClient: function (x, z) { if (!S || !center) draw(); var rc = cv.getBoundingClientRect(), m = toMap(x, z); return { x: rc.left + m.x * (rc.width / S), y: rc.top + m.y * (rc.height / S) }; },
      toWorld: function (clientX, clientY) { return at({ clientX: clientX, clientY: clientY }); },
      drawn: function () { return { me: info.me, view: info.view, points: info.points, goal: info.goal, labels: info.labels, center: center && { x: center.x, z: center.z }, span: o.span, up: up, size: S, pools: info.pools || 0, r: info.r }; },   // 시험용 (pools · r = 경기장 원일 때 용암 웅덩이 수 · 반지름)
      destroy: function () { alive = false; cancelAnimationFrame(raf); el.remove(); }
    };
  }

  // 카메라가 보는 땅(화면 네 귀퉁이를 땅 높이 y 평면에 비춘 네 점) → view().quad 로 넘기면 지도에 사다리꼴로 그린다.
  // 쿼터뷰는 앞쪽이 훨씬 멀리 보이니 가운데 둔 네모보다 맞다. 지평선 위로 가는 귀퉁이는 maxD(m)에서 끊는다.
  function groundQuad(cam, y, maxD) {
    var B = window.BABYLON, sc = cam && cam.getScene(), cv = sc && sc.getEngine().getRenderingCanvas(); if (!cv || !cv.clientWidth) return null;
    var w = cv.clientWidth, h = cv.clientHeight, y0 = y || 0, M = maxD || 80;
    return [[0, 0], [w, 0], [w, h], [0, h]].map(function (c) {
      var r = sc.createPickingRay(c[0], c[1], B.Matrix.Identity(), cam), o = r.origin, d = r.direction;
      var t = d.y < -1e-3 ? (y0 - o.y) / d.y : 1e9, hd = Math.hypot(d.x, d.z) || 1;
      t = Math.min(t, M / hd);
      return [o.x + d.x * t, o.z + d.z * t];
    });
  }

  DL.Minimap = { mount: mount, groundQuad: groundQuad };
})();
