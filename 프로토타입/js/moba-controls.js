/* moba-controls.js — 섬(토벌 시연)과 토벌(레이드)이 같이 쓰는 조작 하나. 위에서 내려다보는 액션 게임 문법(장르 문법만, 다른 게임의 생김새 · 이름은 쓰지 않는다).
   우클릭 땅 = 그 자리로 걷기(누르고 있으면 커서 쪽으로 계속, 1초에 10번) · 우클릭 적 = 사거리까지 걸어가 기본 공격을 계속(다른 명령 전까지)
   Q W E R = 누르면 겨누기 표시(내 둘레 사거리 원 + 스킬 모양: 줄 · 원 · 넓은 물결)가 커서를 따라옴 → 왼쪽 클릭이나 같은 키를 한 번 더 = 쓰기
             우클릭 · Esc = 취소(우클릭은 그대로 걷기도 함). 잠겼거나 쿨타임이면 겨누기를 열지 않고 onDeny 만 부른다.
   D = 구르기 · 왼쪽 클릭 혼자 = 아무것도 안 함(겨누기 확인 · 화면 단추만). 방향키 · WASD 이동은 없다.
   카메라(영균 12/3): 화면을 클릭하면 마우스를 화면 안에 가둔다(Pointer Lock — 진짜 커서는 숨고 그린 커서가 화면 끝에서 멈춘다. Esc · 다른 창 = 풀림, 다시 클릭 = 또 가둠).
     커서가 화면 가장자리에 닿으면 카메라만 그쪽으로 민다 · Space 누르는 동안 = 카메라가 나를 가운데에 · Y = 나를 따라가기 고정 켜고 끄기.
     조작을 안 받는 동안(연출 · 덮개 · 쓰러짐)은 따라간다. 가둔 동안 화면의 단추(data-ui · button)는 그린 커서 아래 것을 대신 눌러 준다.
     가두기를 못 쓰는 곳(막힌 iframe 등)이면 진짜 커서가 가장자리 띠(14px)에 있을 때 민다.
   규칙(섬 · 토벌 같게, 숫자는 skills.js MOVE): 스킬 · 구르기 = 새 명령 → 걷기 · 공격 대상 · 쫓기를 모두 끊는다(스킬은 onStop 뒤 onCast).
     onCast 가 'busy'(구르는 중 등)를 돌려주면 그 스킬을 MOVE.castBuffer(0.4초) 동안 기억했다가 되는 순간 쓴다. 다른 명령이 오면 잊는다.
     onDodge 가 false 를 돌려주면(쿨타임 · 구르는 중) 아무 명령도 끊지 않는다.

   var c = DL.MobaControls.attach({
     canvas, scene, camera?() → 카메라(기본 scene.activeCamera),
     player() → { x, z, y?, face? },          // 내 자리(땅 높이 y 가 있으면 그 높이 평면으로 커서를 읽는다) · face = 바라보는 쪽(겨누기가 발밑일 때)
     enabled?() → bool,                       // false 면 입력을 받지 않는다(덮개 · 멈춤 · 쓰러짐)
     enemyAt?(x, z) → target | null,          // 우클릭한 땅 자리에 적이 있나 (반지름은 쓰는 쪽이 정함)
     enemyPos?(target) → { x, z } | null,     // null = 사라짐(쓰러짐) → 공격 명령 끝
     attackRange: 숫자 | () → 숫자,
     onMove(x, z, info{ click, hold, chase }), onStop?(), onAttack(target, x, z),   // onAttack 은 사거리 안에서 매 장면 불린다(쿨타임은 쓰는 쪽이 거름)
     skills: { KeyQ: 'dash', ... }, shape(id) → { kind: 'line' | 'circle' | 'wave', range, width?, radius?, color?, toCursor?(줄 길이 = 커서까지) },
     canCast(id) → 'ok' | 'locked' | 'cd' | ..., onCast(id, x, z) → 'ok' | 'busy' | ..., onDeny?(id, why), onDodge?(x, z) → false 면 못 구름,
     onKey?(code, ev) → true 면 그 키는 쓰는 쪽이 썼다(예: 섬에서 가까운 곳 E),
     view?: { follow(mode: 'free' | 'me' | 'auto'), pan(dx, dz), center() },   // 카메라: free = 가만히(밀기만) · me = 나를 가운데 · auto = 쓰는 쪽 기본 따라가기
     holdCursor?() → bool                     // 마우스를 가둬 둘 때(기본 enabled). 다른 판(미니게임 · 토벌)이 화면을 덮으면 false
   })
   c = { press(code) → 'aim' | 'cast' | 'locked' | 'cd' | 'off', cancel(), clear(), aiming() → id | null, target(), pending() → id | null, aimPoint() → { x, z, ang, d } | null,
         mouse() → { x, z }, screen() → { x, y, inside }, viewMode() → 'free' | 'me' | 'auto', camLock(), locked() → 마우스가 갇혔나, destroy() }
   화면에서 확인할 수 있게 canvas 에 data-aim="스킬 id"(겨누는 동안) · data-order="move | attack | cast | dodge"(마지막 명령)를 단다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var ALL = [];   // 붙어 있는 조작들(같은 캔버스를 누가 쥐고 있나 보려고)
  function attach(o) {
    var B = window.BABYLON, V3 = B.Vector3, MB = B.MeshBuilder, C3 = B.Color3;
    var canvas = o.canvas, scene = o.scene, offs = [], alive = true;
    var cam = function () { return (o.camera && o.camera()) || scene.activeCamera; };
    var en = function () { return alive && (!o.enabled || o.enabled()); };
    var range = function () { return typeof o.attackRange === 'function' ? o.attackRange() : (o.attackRange || 6); };
    function on(t, ev, fn, cap) { t.addEventListener(ev, fn, cap); offs.push(function () { t.removeEventListener(ev, fn, cap); }); }

    /* ───────── 커서 → 땅 ───────── */
    var mouse = { sx: -1, sy: -1, x: 0, z: 0, ok: false, inside: false };
    function groundAt(sx, sy) {
      var c = cam(); if (!c) return null;
      var p = o.player(), y0 = (p && p.y) || 0;
      var r = scene.createPickingRay(sx, sy, B.Matrix.Identity(), c), dy = r.direction.y;
      if (Math.abs(dy) < 1e-4) return null;
      var t = (y0 - r.origin.y) / dy; if (t < 0) return null;
      return { x: r.origin.x + r.direction.x * t, z: r.origin.z + r.direction.z * t };
    }
    function locked() { return document.pointerLockElement === canvas; }
    // 갇힌 동안은 움직인 양(movementX · Y)만 더해 그린 커서를 화면 안에 묶는다. 안 갇혔으면 진짜 커서 자리
    function readMouse(e) {
      var rc = canvas.getBoundingClientRect();
      if (locked()) {
        mouse.sx = Math.max(0, Math.min(rc.width - 1, mouse.sx + (e.movementX || 0)));
        mouse.sy = Math.max(0, Math.min(rc.height - 1, mouse.sy + (e.movementY || 0)));
        mouse.inside = true;
      } else {
        mouse.sx = e.clientX - rc.left; mouse.sy = e.clientY - rc.top;
        mouse.inside = mouse.sx >= 0 && mouse.sy >= 0 && mouse.sx < rc.width && mouse.sy < rc.height;
      }
      var g = groundAt(mouse.sx, mouse.sy); if (g) { mouse.x = g.x; mouse.z = g.z; mouse.ok = true; }
    }
    function refreshMouse() { if (mouse.sx < 0) return; var g = groundAt(mouse.sx, mouse.sy); if (g) { mouse.x = g.x; mouse.z = g.z; mouse.ok = true; } }

    /* ───────── 그림: 땅 클릭 표시 · 공격 대상 표시 · 겨누기 ───────── */
    var mats = {};
    function mat(hex, a) {
      var k = hex + a; if (mats[k]) return mats[k];
      var m = new B.StandardMaterial('moba-' + k, scene); m.disableLighting = true; m.emissiveColor = C3.FromHexString(hex); m.diffuseColor = C3.Black(); m.specularColor = C3.Black();
      m.alpha = a; m.backFaceCulling = false; m.zOffset = -2;
      return (mats[k] = m);
    }
    function flat(m) { m.isPickable = false; m.renderingGroupId = 1; m.alwaysSelectAsActiveMesh = true; return m; }
    var marks = [];
    function clickMark(x, z, hex) {
      var p = o.player(), y = ((p && p.y) || 0) + 0.08;
      var r = flat(MB.CreateTorus('moba-click', { diameter: 1.7, thickness: 0.18, tessellation: 32 }, scene)); r.material = mat(hex || '#5cff7a', 0.95).clone('moba-click-m'); r.position.set(x, y, z);
      var d = flat(MB.CreateDisc('moba-dot', { radius: 0.22, tessellation: 16 }, scene)); d.rotation.x = Math.PI / 2; d.material = r.material; d.position.set(x, y, z);
      marks.push({ r: r, d: d, t: 0 });
    }
    var tgtRing = flat(MB.CreateTorus('moba-target', { diameter: 1, thickness: 0.06, tessellation: 32 }, scene)); tgtRing.material = mat('#ff5a6e', 0.9); tgtRing.setEnabled(false);
    var aim = null;   // { id, code, shape, node, ring, body }
    function openAim(id, code) {
      closeAim();
      var sh = (o.shape && o.shape(id)) || { kind: 'circle', range: 6, radius: 2 }, tip = null;
      var col = sh.color || '#7fd8ff';
      var node = new B.TransformNode('moba-aim', scene);
      var ring = flat(MB.CreateTorus('moba-range', { diameter: sh.range * 2, thickness: 0.07, tessellation: 64 }, scene)); ring.material = mat('#ffffff', 0.55); ring.parent = node;
      var body;
      if (sh.kind === 'circle') {
        body = new B.TransformNode('moba-aim-c', scene);
        var disc = flat(MB.CreateDisc('moba-aim-disc', { radius: sh.radius || 2, tessellation: 40 }, scene)); disc.rotation.x = Math.PI / 2; disc.material = mat(col, 0.3); disc.parent = body;
        var edge = flat(MB.CreateTorus('moba-aim-edge', { diameter: (sh.radius || 2) * 2, thickness: 0.08, tessellation: 48 }, scene)); edge.material = mat(col, 0.9); edge.parent = body;
      } else {
        // 줄(물살 돌진) · 넓은 물결(해일): 내 자리에서 커서 쪽으로 사거리만큼. 물결은 끝이 둥근 부채꼴처럼 넓게
        body = new B.TransformNode('moba-aim-l', scene); body.parent = node;
        var w = sh.width || 1.4, L = sh.range;
        var rect = flat(MB.CreateGround('moba-aim-rect', { width: w, height: L }, scene)); rect.position.z = L / 2; rect.material = mat(col, sh.kind === 'wave' ? 0.26 : 0.32); rect.parent = body;
        [-1, 1].forEach(function (sd) { var e = flat(MB.CreateBox('moba-aim-side', { width: 0.07, height: 0.01, depth: L }, scene)); e.position.set(sd * w / 2, 0.01, L / 2); e.material = mat(col, 0.9); e.parent = body; });
        tip = flat(MB.CreateBox('moba-aim-tip', { width: w, height: 0.01, depth: 0.12 }, scene)); tip.position.set(0, 0.01, L); tip.material = mat(col, 0.95); tip.parent = body;
        if (sh.kind === 'wave') for (var k = 1; k <= 3; k++) { var cv = flat(MB.CreateBox('moba-aim-wave', { width: w * 0.86, height: 0.01, depth: 0.06 }, scene)); cv.position.set(0, 0.01, L * k / 4); cv.material = mat('#ffffff', 0.5); cv.parent = body; }
      }
      aim = { id: id, code: code, shape: sh, node: node, ring: ring, body: body, tip: tip || null };
      canvas.setAttribute('data-aim', id); canvas.style.cursor = 'crosshair';
      placeAim();
    }
    function closeAim() {
      if (!aim) return;
      aim.body.dispose(false, false); aim.node.dispose(false, false); aim = null;
      canvas.removeAttribute('data-aim'); canvas.style.cursor = '';
    }
    // 겨눈 자리 = 실제로 쓰는 자리: skills.js aimAt(사거리 안이면 커서, 밖이면 끝, 발밑이면 바라보는 쪽 1칸)을 그대로 쓴다 — 표시와 움직임이 어긋나지 않게
    function aimPoint() {
      var p = o.player(), S = DL.Skills;
      if (S && S.aimAt && S.get && S.get(aim.id)) return S.aimAt(aim.id, p.x, p.z, p.face || 0, mouse.x, mouse.z);
      var dx = mouse.x - p.x, dz = mouse.z - p.z, d = Math.hypot(dx, dz) || 1e-4, R = aim.shape.range, k = Math.min(d, R) / d;
      return { x: p.x + dx * k, z: p.z + dz * k, ang: Math.atan2(dx, dz), d: Math.min(d, R) };
    }
    function placeAim() {
      if (!aim) return;
      var p = o.player(), y = ((p && p.y) || 0) + 0.07, a = aimPoint();
      aim.node.position.set(p.x, y, p.z);
      if (aim.shape.kind === 'circle') { aim.body.position.set(a.x, y + 0.01, a.z); }
      else {
        aim.body.rotation.y = a.ang;
        // 커서까지 가는 스킬(물살 돌진): 줄 길이 = 실제로 갈 거리
        if (aim.shape.toCursor) { var kz = Math.max(0.06, a.d / aim.shape.range); aim.body.scaling.z = kz; if (aim.tip) aim.tip.scaling.z = 1 / kz; }
      }
    }

    /* ───────── 명령 ───────── */
    var order = { kind: null, target: null, holdMove: false, holdT: 0, chaseT: 0, inRange: false };
    function setOrder(kind) { order.kind = kind; if (kind) canvas.setAttribute('data-order', kind); else canvas.removeAttribute('data-order'); }
    function move(x, z, info) { order.target = null; order.inRange = false; tgtRing.setEnabled(false); setOrder('move'); o.onMove(x, z, info || {}); }
    // 새 명령(스킬 · 구르기): 걷기(누르고 있기 포함) · 공격 대상 · 쫓기 · 기억해 둔 스킬을 모두 끊는다
    function dropOrders() { order.target = null; order.inRange = false; order.holdMove = false; order.chaseT = 0; tgtRing.setEnabled(false); pend = null; }
    var pend = null;   // 'busy' 라 못 쓴 스킬 { id, x, z, until }
    function rightDown() {
      closeAim(); pend = null;
      var t = o.enemyAt ? o.enemyAt(mouse.x, mouse.z) : null;
      if (t) {
        order.target = t; order.inRange = false; order.holdMove = false; order.chaseT = 0; setOrder('attack');
        var tp = o.enemyPos(t); if (tp) clickMark(tp.x, tp.z, '#ff6b7d');
        return;
      }
      order.holdMove = true; order.holdT = 0.1;
      clickMark(mouse.x, mouse.z);
      move(mouse.x, mouse.z, { click: true });
    }
    function cast() {
      if (!aim) return 'off';
      var id = aim.id, a = aimPoint(), why = o.canCast ? o.canCast(id) : 'ok';
      closeAim();
      if (why !== 'ok') { if (o.onDeny) o.onDeny(id, why); return why; }
      // 스킬 = 새 명령: 걷기 · 공격 대상 · 쫓기를 끊고 그 자리에 서서 쓴다 (섬 · 토벌 같은 규칙)
      dropOrders(); setOrder('cast');
      if (o.onStop) o.onStop();
      var r = o.onCast(id, a.x, a.z);
      if (r === 'busy') pend = { id: id, x: a.x, z: a.z, until: performance.now() + bufMs() };
      return 'cast';
    }
    function bufMs() { var M = DL.Skills && DL.Skills.MOVE; return ((M && M.castBuffer) || 0.4) * 1000; }
    function dodge() {
      closeAim(); refreshMouse();
      if (!o.onDodge || o.onDodge(mouse.x, mouse.z) === false) return false;
      dropOrders(); setOrder('dodge');
      return true;
    }
    function press(code) {
      if (!en()) return 'off';
      var id = o.skills && o.skills[code];
      if (!id) return 'none';
      if (aim && aim.id === id) return cast();               // 같은 키 한 번 더 = 쓰기
      var why = o.canCast ? o.canCast(id) : 'ok';
      if (why !== 'ok') { closeAim(); if (o.onDeny) o.onDeny(id, why); return why; }
      refreshMouse(); openAim(id, code);
      return 'aim';
    }

    /* ───────── 마우스 가두기 · 그린 커서 · 화면 단추 대신 누르기 ───────── */
    var hold = function () { return alive && canvas.isConnected && canvas.getClientRects().length > 0 && (o.holdCursor ? o.holdCursor() : en()); };
    function grab() {
      if (locked() || !hold() || !canvas.requestPointerLock || DL.MobaControls.noLock) return;
      try { var pr = canvas.requestPointerLock(); if (pr && pr.catch) pr.catch(function () { /* Esc 직후 · 막힌 iframe — 가장자리 띠로 민다 */ }); } catch (er) { /* */ }
    }
    var cur = document.createElement('div'), curKind = '';
    cur.setAttribute('aria-hidden', 'true');
    cur.style.cssText = 'position:fixed;left:0;top:0;width:30px;height:30px;pointer-events:none;z-index:2147483647;display:none;will-change:transform';
    document.body.appendChild(cur);
    var CUR = {
      arrow: '<svg width="30" height="30" viewBox="0 0 30 30"><path d="M3 2 L3 23 L8.6 17.6 L12.4 26.4 L16.2 24.8 L12.5 16.2 L20 16.2 Z" fill="#fffaf2" stroke="#4a3f5c" stroke-width="2" stroke-linejoin="round"/></svg>',
      enemy: '<svg width="30" height="30" viewBox="0 0 30 30"><path d="M3 2 L3 23 L8.6 17.6 L12.4 26.4 L16.2 24.8 L12.5 16.2 L20 16.2 Z" fill="#ff8a9a" stroke="#6b1f2e" stroke-width="2" stroke-linejoin="round"/></svg>',
      aim: '<svg width="30" height="30" viewBox="0 0 30 30"><circle cx="15" cy="15" r="9" fill="none" stroke="#fffaf2" stroke-width="2.4"/><circle cx="15" cy="15" r="9" fill="none" stroke="#4a3f5c" stroke-width="1" stroke-dasharray="3 3"/><path d="M15 1 V8 M15 22 V29 M1 15 H8 M22 15 H29" stroke="#fffaf2" stroke-width="2.4"/><circle cx="15" cy="15" r="1.8" fill="#fffaf2"/></svg>'
    };
    // 그린 커서는 이 조작이 마우스를 쥐고 있을 때(hold)만 — 장면을 떠났거나 덮였으면 바로 숨는다(마이룸 → 섬에서 커서 둘이 되지 않게, 검수 12/5 #6)
    function drawCursor() {
      if (!locked() || !hold()) { if (cur.style.display !== 'none') cur.style.display = 'none'; return; }
      var k = aim ? 'aim' : (o.enemyAt && mouse.ok && o.enemyAt(mouse.x, mouse.z)) ? 'enemy' : 'arrow';
      if (k !== curKind) { cur.innerHTML = CUR[k]; curKind = k; }
      var rc = canvas.getBoundingClientRect(), ox = k === 'aim' ? 15 : 3, oy = k === 'aim' ? 15 : 2;
      cur.style.display = '';
      cur.style.transform = 'translate(' + (rc.left + mouse.sx - ox) + 'px,' + (rc.top + mouse.sy - oy) + 'px)';
    }
    // 갇힌 동안 그린 커서 아래가 화면 단추(button · a · data-ui)면 그걸 대신 누른다(좌표를 실은 진짜 같은 사건). 아니면 null = 게임이 받는다
    function uiUnder() {
      var rc = canvas.getBoundingClientRect(), x = rc.left + mouse.sx, y = rc.top + mouse.sy;
      var el = document.elementFromPoint(x, y);
      if (!el || el === canvas) return null;
      var t = el.closest && el.closest('button, a, input, select, label, [data-ui], [data-slot], [role="button"]');
      return t ? { el: el, x: x, y: y } : null;
    }
    function forward(u, button) {
      // 글자 칸(채팅 입력 등)이면 마우스를 풀고 그 칸에 바로 쓰게 한다(가짜 클릭으로는 글자 칸이 잡히지 않는다)
      if (/^(INPUT|TEXTAREA)$/.test(u.el.tagName)) { try { document.exitPointerLock(); } catch (er) { /* */ } u.el.focus(); return; }
      var init = { bubbles: true, cancelable: true, composed: true, clientX: u.x, clientY: u.y, button: button, buttons: button === 2 ? 2 : 1, pointerId: 1, pointerType: 'mouse', isPrimary: true, view: window };
      var PE = window.PointerEvent || MouseEvent;
      u.el.dispatchEvent(new PE('pointerdown', init)); u.el.dispatchEvent(new MouseEvent('mousedown', init));
      init.buttons = 0;
      u.el.dispatchEvent(new PE('pointerup', init)); u.el.dispatchEvent(new MouseEvent('mouseup', init));
      u.el.dispatchEvent(new MouseEvent(button === 2 ? 'contextmenu' : 'click', init));
    }

    /* ───────── 카메라: 가장자리 밀기 · Space 나에게 · Y 고정 ───────── */
    var camLock = false, spaceHeld = false, lastMode = null;
    function viewMode() { return !en() ? 'auto' : spaceHeld ? 'me' : camLock ? 'auto' : 'free'; }
    function edgePan(dt) {
      if (!o.view || viewMode() !== 'free' || mouse.sx < 0 || !mouse.inside) return;
      var w = canvas.clientWidth, h = canvas.clientHeight, m = locked() ? 3 : 14;
      var ex = mouse.sx <= m ? -1 : mouse.sx >= w - 1 - m ? 1 : 0, ey = mouse.sy <= m ? 1 : mouse.sy >= h - 1 - m ? -1 : 0;   // ey 1 = 화면 위 = 앞
      if (!ex && !ey) return;
      var u = uiUnder(); if (u && u.el.closest('[data-ui]')) return;   // 미니맵 같은 화면 판 위에서는 밀지 않는다(모서리에 앉은 판을 누르다 화면이 도망가지 않게)
      var c = cam(); if (!c) return;
      var f = c.getDirection(B.Axis.Z), r = c.getDirection(B.Axis.X), fl = Math.hypot(f.x, f.z) || 1, rl = Math.hypot(r.x, r.z) || 1;
      var dx = r.x / rl * ex + f.x / fl * ey, dz = r.z / rl * ex + f.z / fl * ey, l = Math.hypot(dx, dz) || 1;
      // 빠르기 = 화면 가운데 땅까지 거리만큼 초당(멀리서 볼수록 빨리) — 섬 · 토벌 모두 화면 너비를 1.5초쯤에 지나간다
      var g = groundAt(w / 2, h / 2), sp = g ? Math.hypot(c.position.x - g.x, c.position.z - g.z, c.position.y) : 20;
      o.view.pan(dx / l * sp * dt, dz / l * sp * dt);
    }

    on(window, 'pointermove', readMouse);
    on(window, 'pointerout', function (e) { if (!e.relatedTarget && !locked()) mouse.inside = false; });
    on(canvas, 'pointerdown', function (e) {
      if (!locked()) readMouse(e);
      if (!hold() && !en()) return;
      if (!locked()) grab();
      else { var u = uiUnder(); if (u) { e.preventDefault(); forward(u, e.button); return; } }
      if (!en()) return;
      if (e.button === 2) { e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* */ } rightDown(); }
      else if (e.button === 0 && aim) { e.preventDefault(); cast(); }
    });
    on(window, 'pointerup', function (e) { if (e.button === 2) order.holdMove = false; });
    on(canvas, 'contextmenu', function (e) { e.preventDefault(); });
    on(window, 'blur', function () { order.holdMove = false; spaceHeld = false; });
    on(window, 'keyup', function (e) { if (e.code === 'Space') spaceHeld = false; });
    on(window, 'keydown', function (e) {
      if (!en() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (o.onKey && o.onKey(e.code, e)) { e.preventDefault(); return; }
      if (e.code === 'Escape') { if (aim) { closeAim(); e.preventDefault(); } return; }
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && o.view) { spaceHeld = true; o.view.center(); } return; }
      if (e.code === 'KeyY') { e.preventDefault(); if (!e.repeat) { camLock = !camLock; if (camLock && o.view) o.view.center(); } return; }
      if (e.code === 'KeyD') { e.preventDefault(); if (!e.repeat) dodge(); return; }
      if (o.skills && o.skills[e.code]) { e.preventDefault(); if (!e.repeat) press(e.code); }
    });

    /* ───────── 장면과 따로 도는 지킴이: 마우스 풀기 · 그린 커서 ─────────
       장면이 멈추거나(미니게임 · 토벌이 섬을 덮음) 다른 장면이 그려지면(마이룸 ↔ 섬) 그 장면의 onBeforeRender 는 안 돈다.
       그래서 '못 쥐면 놓기'와 커서 그리기는 브라우저 장면(requestAnimationFrame)에서 따로 한다(검수 12/5 #1 · #6). */
    var watchRaf = 0, me = { canvas: canvas, hold: function () { return hold(); } };
    ALL.push(me);
    (function watch() {
      if (!alive) return;
      // 같은 캔버스를 쓰는 조작(섬 · 마이룸)이 여럿이라, 그중 누구도 쥐지 않을 때만 놓는다
      if (locked() && !ALL.some(function (x) { return x.canvas === canvas && x.hold(); })) { try { document.exitPointerLock(); } catch (er) { /* */ } }
      drawCursor();
      watchRaf = requestAnimationFrame(watch);
    })();

    /* ───────── 매 장면: 누르고 있는 걷기 · 공격 쫓기 · 표시 ───────── */
    var lastT = performance.now();
    var obs = scene.onBeforeRenderObservable.add(function () {
      var now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
      refreshMouse();
      if (!en()) { order.holdMove = false; pend = null; spaceHeld = false; if (aim) closeAim(); }
      var vm = viewMode(); if (o.view && vm !== lastMode) { lastMode = vm; o.view.follow(vm); }
      if (en()) edgePan(dt);
      // 기억해 둔 스킬: 되는 순간(구르기 · 돌진이 끝나면) 쓴다
      if (pend && en()) { if (now > pend.until) pend = null; else { var pr = o.onCast(pend.id, pend.x, pend.z); if (pr !== 'busy') pend = null; } }
      if (en() && order.holdMove) { order.holdT -= dt; if (order.holdT <= 0) { order.holdT = 0.1; move(mouse.x, mouse.z, { hold: true }); } }
      if (order.target) {
        var tp = o.enemyPos(order.target), p = o.player();
        if (!tp) { order.target = null; order.inRange = false; tgtRing.setEnabled(false); setOrder(null); if (o.onStop) o.onStop(); }
        else {
          tgtRing.setEnabled(true); tgtRing.position.set(tp.x, ((p && p.y) || 0) + 0.08, tp.z);
          var s = 1.5 + Math.sin(now / 120) * 0.08; tgtRing.scaling.set(s, 1, s);
          if (en()) {
            var d = Math.hypot(tp.x - p.x, tp.z - p.z);
            if (d > range()) { order.inRange = false; order.chaseT -= dt; if (order.chaseT <= 0) { order.chaseT = 0.15; o.onMove(tp.x, tp.z, { chase: true }); } }
            else { if (!order.inRange && o.onStop) o.onStop(); order.inRange = true; o.onAttack(order.target, tp.x, tp.z); }
          }
        }
      }
      placeAim();
      marks = marks.filter(function (m) {
        m.t += dt / 0.45; var k = Math.min(1, m.t), s = 1 - 0.65 * k;
        m.r.scaling.set(s, 1, s); m.r.material.alpha = 0.95 * (1 - k * k);
        if (k >= 1) { m.r.material.dispose(); m.r.dispose(); m.d.dispose(); return false; }
        return true;
      });
    });

    return {
      press: press,
      cancel: function () { closeAim(); },
      clear: function () { closeAim(); dropOrders(); setOrder(null); },
      aiming: function () { return aim ? aim.id : null; },
      pending: function () { return pend ? pend.id : null; },
      aimPoint: function () { return aim ? aimPoint() : null; },   // 시험용: 겨누기 표시가 가리키는 자리 { x, z, ang, d }
      target: function () { return order.target; },
      mouse: function () { return { x: mouse.x, z: mouse.z }; },
      screen: function () { return { x: mouse.sx, y: mouse.sy, inside: mouse.inside }; },   // 커서의 화면 자리(px, canvas 기준) — 갇혔으면 그린 커서 자리
      viewMode: viewMode,
      camLock: function () { return camLock; },
      locked: locked,
      destroy: function () {
        if (!alive) return; alive = false; cancelAnimationFrame(watchRaf); ALL.splice(ALL.indexOf(me), 1);
        if (locked()) { try { document.exitPointerLock(); } catch (er) { /* */ } }
        cur.remove();
        offs.forEach(function (f) { f(); }); scene.onBeforeRenderObservable.remove(obs);
        closeAim(); marks.forEach(function (m) { m.r.dispose(); m.d.dispose(); }); tgtRing.dispose();
        Object.keys(mats).forEach(function (k) { mats[k].dispose(); });
        canvas.removeAttribute('data-order');
      }
    };
  }

  // 섬과 토벌의 화면 안내 글은 이 한 줄로 같게 쓴다
  // noLock = true 면 마우스를 가두지 않는다(크롬 시험의 절대 좌표 클릭용 · 가장자리 띠로 민다)
  DL.MobaControls = { attach: attach, noLock: false, HINT: '우클릭 이동 · 우클릭으로 공격 · Q W E R 스킬(누르고 클릭) · D 구르기 · Space 카메라를 나에게 · Y 카메라 고정' };
})();
