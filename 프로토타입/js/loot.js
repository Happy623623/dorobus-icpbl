/* loot.js — 얻은 게 내 몸에 남는 순간 (기획/32 작업자 2 · 영균 12/5 "억지로 보여 주는 게 아니라 해당 화면만 가도 누구나 잘 보이게")
   설명 글 · 띠 · 화살표 대신 세상(3D)과 캐릭터가 보여 준다:
     ① 스킬 얻는 순간 — 섬에 돌아오면 내 캐릭터가 빛기둥 속에서 빛나고, 새 스킬 아이콘이 화면 가운데에서 스킬 칸으로 날아와 꽂힌다
     ② 보스 상자 — 토벌에서 이기면 경기장 가운데에 보물 상자가 쿵(먼지 · 빛) 떨어지고, 누르면 열려 치장이 내 머리로 날아가 씌워진다
   흐름(언제 부르나 · 상태를 어떻게 바꾸나)은 raid-flow.js 가 정하고, 여기는 그림 · 소리만. 상자 모양은 도형으로 빚는다(파스텔 놀이공원 결).

   DL.Loot.pillar(scene, root, { color, ms }) → Promise   root(아바타 맨 위 노드) 자리에 빛기둥 · 바닥 고리 · 떠오르는 반짝이 + 몸이 잠깐 빛남
   DL.Loot.fly(o) → Promise   o = { svg(아이콘 그림 HTML), color, to() → Element(꽂힐 칸 — 날아가는 사이 바뀌어도 그때 다시 찾는다), from?() → { x, y }(뜨는 자리, 기본 화면 가운데), delay?, onLand?() }
        화면 가운데에서 톡 커졌다가 칸으로 날아가 꽂힌다(칸이 통 튄다). 꽂힐 칸이 없으면 가운데에서 사라진다
   DL.Loot.chest(o) → handle { open(), finish(), cancel(), state() }
        o = { scene, at?: { x, z }(기본 경기장 가운데), me() → 내 아바타 맨 위 노드, cosmetic?(치장 정의 — 없으면 보상 상자 물건만 튐),
              onOpen?(cosmetic)(뚜껑이 열린 순간 — 상태 바꾸기), onWear?(cosmetic)(치장이 머리에 닿은 순간), onDone()(다 끝남 → 결과 화면),
              wait?(누르지 않으면 저절로 여는 밀리초, 기본 3500) }
        누르기 = 상자 근처를 클릭(아무 단추) · E · Space · Enter. 카메라는 그동안 나와 상자를 함께 담는다(토벌 카메라 위에 살짝 덮어씀)
   DL.Loot.active() → 지금 열린 상자 handle | null (시험 · 발표자 N) */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var B = globalThis.BABYLON;
  function snd(name, o) { try { return !!(DL.Sound && DL.Sound.play(name, o)); } catch (e) { return false; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOut(k) { return 1 - Math.pow(1 - k, 3); }
  function easeBack(k) { var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); }
  var RM = function () { return !!DL.reducedMotion; };

  /* ───────── 화면 층(날아가는 아이콘) — 덮개(#raid-root .d-ov)와 따로: 날아가는 동안에도 섬 조작은 그대로 ───────── */
  var layer = null;
  function lay() {
    if (layer && layer.parentNode) return layer;
    layer = document.createElement('div'); layer.className = 'lt-layer'; layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
    return layer;
  }

  /* ───────── 장면 안 작은 도구 ───────── */
  function flatMat(scene, name, hex, alpha, add) {
    var m = new B.StandardMaterial(name, scene); m.disableLighting = true; m.emissiveColor = B.Color3.FromHexString(hex);
    m.alpha = alpha == null ? 1 : alpha; m.backFaceCulling = false;
    if (add) m.alphaMode = B.Engine.ALPHA_ADD;
    return m;
  }
  // 아래가 진하고 위로 갈수록 사라지는 세로 띠 그림(빛기둥 · 상자 빛)
  function beamTex(scene) {
    if (scene.__ltBeam) return scene.__ltBeam;
    var t = new B.DynamicTexture('lt-beam', { width: 4, height: 128 }, scene, false), c = t.getContext(), g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = g; c.fillRect(0, 0, 4, 128); t.update(); t.hasAlpha = true;
    return (scene.__ltBeam = t);
  }
  function beam(scene, name, hex, d, h, blend) {
    var m = MBc(scene, name, d, h), mt = flatMat(scene, name + 'M', hex, 0.9, !blend);   // blend = 보통 섞기(밝은 섬 땅 위에서도 색이 보이게) · 기본 = 더하기 빛
    mt.opacityTexture = beamTex(scene); mt.diffuseTexture = null; m.material = mt; m.isPickable = false;
    return m;
  }
  function MBc(scene, name, d, h) {
    var m = B.MeshBuilder.CreateCylinder(name, { height: h, diameterTop: d * 1.15, diameterBottom: d, tessellation: 28, cap: B.Mesh.NO_CAP }, scene);
    m.bakeTransformIntoVertices(B.Matrix.Translation(0, h / 2, 0));   // 바닥을 축으로(키를 키우면 위로 자란다)
    return m;
  }
  // 장면 시계로 도는 짧은 애니메이션 하나(장면이 버려지면 저절로 끝)
  function tween(scene, ms, step) {
    return new Promise(function (res) {
      if (!scene || scene.isDisposed) { res(); return; }
      var t0 = performance.now(), gone = scene.onDisposeObservable.addOnce(function () { res(); });
      var ob = scene.onBeforeRenderObservable.add(function () {
        var k = clamp((performance.now() - t0) / ms, 0, 1);
        try { step(k); } catch (e) { /* 그림은 덤 */ }
        if (k >= 1) { scene.onBeforeRenderObservable.remove(ob); scene.onDisposeObservable.remove(gone); res(); }
      });
    });
  }
  // 빛 메시 치우기: 재질은 그 메시 것이라 같이 버리되, 같이 쓰는 띠 그림(beamTex)은 남긴다
  function drop(m) { if (!m || m.isDisposed()) return; var mt = m.material; m.dispose(false, false); if (mt) mt.dispose(false, false); }
  function rootPos(root) { root.computeWorldMatrix(true); return root.getAbsolutePosition().clone(); }
  // 몸이 빛남: 아바타 메시 재질의 스스로 빛 잠깐 올리기(재질은 그 아이 것 — 끝나면 원래대로)
  function glowBody(scene, root, hex, ms) {
    var col = B.Color3.FromHexString(hex), list = [];
    root.getChildMeshes(false).forEach(function (m) { var x = m.material; if (x && x.emissiveColor && !/^cos-/.test(m.name) && list.every(function (l) { return l.m !== x; })) list.push({ m: x, base: x.emissiveColor.clone() }); });
    return tween(scene, ms, function (k) {
      var g = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.75;
      list.forEach(function (l) { l.m.emissiveColor.copyFrom(l.base).addInPlace(col.scale(g)); });
      if (k >= 1) list.forEach(function (l) { l.m.emissiveColor.copyFrom(l.base); });
    });
  }

  /* ═════════ ① 빛기둥 ═════════ */
  function pillar(scene, root, o) {
    o = o || {};
    if (!B || !scene || !root) return Promise.resolve();
    var hex = o.color || '#ffd166', ms = o.ms || 1900, FX = DL.SkillFX, p = rootPos(root);
    var col = beam(scene, 'lt-pillar', hex, 2.4, 16, true), core = beam(scene, 'lt-pillar2', '#ffffff', 1.1, 18);
    col.position.copyFrom(p); core.position.copyFrom(p);
    var disc = B.MeshBuilder.CreateDisc('lt-disc', { radius: 2.2, tessellation: 36 }, scene); disc.rotation.x = Math.PI / 2; disc.position.set(p.x, p.y + 0.05, p.z);
    disc.material = flatMat(scene, 'lt-discM', hex, 0.55, true); disc.material.opacityTexture = null; disc.isPickable = false;
    snd('jLvl');
    if (FX) { FX.ring(scene, new B.Vector3(p.x, p.y, p.z), { size: 5, color: hex, dur: 0.7 }); FX.sparkle(scene, new B.Vector3(p.x, p.y + 1.2, p.z), { n: 26, color: hex, speed: 2.2, up: 5, grav: -1.5 }); }
    var sparkT = 0;
    glowBody(scene, root, hex, ms);
    return tween(scene, ms, function (k) {
      var q = rootPos(root);   // 걸어가도 따라간다(바로 써 볼 수 있게 조작은 막지 않는다)
      [col, core, disc].forEach(function (m) { m.position.x = q.x; m.position.z = q.z; });
      var grow = easeOut(Math.min(1, k * 4)), fade = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      col.scaling.set(grow * (1 + 0.06 * Math.sin(k * 40)), 0.4 + 0.6 * grow, grow); core.scaling.set(grow, grow, grow);
      col.material.alpha = 0.42 * fade; core.material.alpha = 0.55 * fade;   // 속이 비쳐 빛나는 캐릭터가 보이게 disc.material.alpha = 0.7 * fade; disc.scaling.setAll(0.6 + 0.5 * grow);
      if (FX && k - sparkT > 0.12 && k < 0.75) { sparkT = k; FX.sparkle(scene, new B.Vector3(q.x, q.y + 0.4, q.z), { n: 6, color: k * 10 % 2 < 1 ? hex : '#ffffff', speed: 1.1, up: 6, grav: -2.5, size: 0.35 }); }
      if (k >= 1) { drop(col); drop(core); drop(disc); }
    });
  }

  /* ═════════ 아이콘이 날아와 꽂힘 ═════════ */
  function fly(o) {
    o = o || {};
    return new Promise(function (res) {
      setTimeout(function () {
        var L = lay(), el = document.createElement('div');
        el.className = 'lt-fly'; el.style.setProperty('--sc', o.color || '#ff8f5a'); el.innerHTML = '<i>' + (o.svg || '') + '</i>';
        L.appendChild(el);
        var W = innerWidth, H = innerHeight, f = o.from && o.from(), sx = f ? clamp(f.x, 60, W - 60) : W / 2, sy = f ? clamp(f.y, 90, H - 200) : H * 0.42;   // 기본 = 화면 가운데(쿼터뷰 카메라가 나를 가운데에 둔다) · from = 내 머리 위
        el.style.transform = 'translate(' + sx + 'px,' + sy + 'px) translate(-50%,-50%) scale(0.2)';
        snd('pop', { rate: 1.15 });
        var a1 = el.animate([
          { transform: 'translate(' + sx + 'px,' + sy + 'px) translate(-50%,-50%) scale(0.2)', opacity: 0 },
          { transform: 'translate(' + sx + 'px,' + (sy - 18) + 'px) translate(-50%,-50%) scale(1.35)', opacity: 1, offset: 0.55 },
          { transform: 'translate(' + sx + 'px,' + sy + 'px) translate(-50%,-50%) scale(1.15)', opacity: 1 }
        ], { duration: RM() ? 120 : 420, easing: 'ease-out', fill: 'forwards' });
        a1.onfinish = function () {
          setTimeout(function () {
            var to = o.to && o.to(), r = to && to.getBoundingClientRect();
            if (!r || !r.width) { el.animate([{ opacity: 1 }, { opacity: 0, transform: 'translate(' + sx + 'px,' + sy + 'px) translate(-50%,-50%) scale(1.6)' }], { duration: 300, fill: 'forwards' }).onfinish = function () { el.remove(); res(); }; return; }
            var tx = r.left + r.width / 2, ty = r.top + Math.min(r.height / 2, 24), mx = (sx + tx) / 2 + (tx < sx ? 60 : -60), my = Math.min(sy, ty) - 120;
            var k = Math.min(1, 40 / 64);
            var a2 = el.animate([
              { transform: 'translate(' + sx + 'px,' + sy + 'px) translate(-50%,-50%) scale(1.15) rotate(0deg)' },
              { transform: 'translate(' + mx + 'px,' + my + 'px) translate(-50%,-50%) scale(0.95) rotate(-12deg)', offset: 0.45 },
              { transform: 'translate(' + tx + 'px,' + ty + 'px) translate(-50%,-50%) scale(' + k + ') rotate(0deg)' }
            ], { duration: RM() ? 150 : 620, easing: 'cubic-bezier(.5,0,.75,.2)', fill: 'forwards' });
            a2.onfinish = function () {
              el.remove();
              snd('tick'); snd('blip', { rate: 1.2 });
              try { if (o.onLand) o.onLand(); } catch (e) { console.warn('[Loot] 꽂힘', e); }
              var t2 = o.to && o.to();   // 꽂히며 칸이 다시 그려졌을 수 있다 — 그때 칸에 통 튀기
              if (t2) { t2.classList.remove('lt-land'); void t2.offsetWidth; t2.classList.add('lt-land'); setTimeout(function () { t2.classList.remove('lt-land'); }, 900); }
              res();
            };
          }, RM() ? 0 : 140);
        };
      }, o.delay || 0);
    });
  }

  /* ═════════ ② 보스 상자 ═════════ */
  var cur = null;
  function buildChest(scene) {
    var MB = B.MeshBuilder, C = B.Color3, root = new B.TransformNode('lt-chest', scene), body = new B.TransformNode('lt-chestB', scene); body.parent = root;
    var mats = {};
    function M(hex, glow) {
      var k = hex + glow; if (mats[k]) return mats[k];
      var m = new B.StandardMaterial('lt-' + k, scene), c = C.FromHexString(hex); m.diffuseColor = c; m.emissiveColor = c.scale(0.2 + (glow || 0)); m.specularColor = new C(0.25, 0.25, 0.25); m.specularPower = 48;
      return (mats[k] = m);
    }
    var parts = [];
    function put(m, p, hex, glow) { m.parent = p || body; m.material = M(hex, glow); m.isPickable = false; parts.push(m); return m; }
    // 몸통: 분홍(롤롤이 색) 상자 + 크림 테두리 + 금 띠 · 금 모서리
    var W = 1.7, D = 1.15, H = 0.9;
    put(MB.CreateBox('lt-base', { width: W, height: H, depth: D }, scene), body, '#ff8fa3', 0.08).position.y = H / 2;
    put(MB.CreateBox('lt-rim', { width: W + 0.08, height: 0.12, depth: D + 0.08 }, scene), body, '#fff3e0', 0.2).position.y = H - 0.04;
    put(MB.CreateBox('lt-foot', { width: W + 0.1, height: 0.12, depth: D + 0.1 }, scene), body, '#fff3e0', 0.2).position.y = 0.06;
    [-1, 1].forEach(function (sd) { var bd = put(MB.CreateBox('lt-strap', { width: 0.16, height: H + 0.02, depth: D + 0.06 }, scene), body, '#ffd166', 0.3); bd.position.set(sd * W * 0.3, H / 2, 0); });
    // 뚜껑: 반 원통(둥근 뚜껑) — 뒤쪽 위 모서리가 경첩
    var hinge = new B.TransformNode('lt-hinge', scene); hinge.parent = body; hinge.position.set(0, H, -D / 2);
    var lid = new B.TransformNode('lt-lid', scene); lid.parent = hinge; lid.position.set(0, 0, D / 2);
    var dome = put(MB.CreateCylinder('lt-dome', { height: W, diameter: D, tessellation: 24, arc: 0.5, enclose: true }, scene), lid, '#ff8fa3', 0.1);
    dome.rotation.set(Math.PI / 2, 0, Math.PI / 2);   // 원통 축 = 너비(x) · 둥근 쪽이 위
    [-1, 1].forEach(function (sd) { var s2 = put(MB.CreateCylinder('lt-lidband', { height: 0.17, diameter: D + 0.07, tessellation: 24, arc: 0.5, enclose: true }, scene), lid, '#ffd166', 0.3); s2.rotation.set(Math.PI / 2, 0, Math.PI / 2); s2.position.x = sd * W * 0.3; });   // 금 띠 = 뚜껑과 같은 반 원통(열어도 고리가 안 보이게)
    // 자물쇠 판 + 별
    var lock = put(MB.CreateBox('lt-lock', { width: 0.36, height: 0.42, depth: 0.1 }, scene), body, '#ffd166', 0.45); lock.position.set(0, H - 0.08, D / 2 + 0.05);
    var star = put(MB.CreateSphere('lt-gem', { diameter: 0.2, segments: 10 }, scene), body, '#7fd8ff', 0.6); star.position.set(0, H - 0.08, D / 2 + 0.12);
    // 안에서 새는 빛(뚜껑이 열리면 보인다)
    var glow = B.MeshBuilder.CreateBox('lt-inner', { width: W - 0.16, height: 0.05, depth: D - 0.16 }, scene); glow.parent = body; glow.position.y = H - 0.06;
    glow.material = flatMat(scene, 'lt-innerM', '#fff3b0', 1); glow.isPickable = false;
    return { root: root, body: body, hinge: hinge, lid: lid, parts: parts, mats: mats, glow: glow, W: W, D: D, H: H };
  }
  // 화면 자리(클릭 맞히기 · 아이콘): 장면 좌표 → 페이지 좌표
  function toClient(scene, v) {
    var eng = scene.getEngine(), cam = scene.activeCamera, cv = eng.getRenderingCanvas(); if (!cam || !cv) return null;
    var w = eng.getRenderWidth(), h = eng.getRenderHeight(), p = B.Vector3.Project(v, B.Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(w, h)), r = cv.getBoundingClientRect();
    return { x: r.left + p.x * r.width / w, y: r.top + p.y * r.height / h, ok: p.z > 0 && p.z < 1 };
  }
  function chest(o) {
    if (cur) cur.cancel();
    var scene = o.scene, FX = DL.SkillFX, at = o.at || { x: 0, z: 0 }, V3 = B.Vector3;
    var st = 'drop', C = buildChest(scene), alive = true, timers = [], camOb = null, keyH = null, clickH = null, cv = scene.getEngine().getRenderingCanvas(), junk = [], worn = false;
    var h = { state: function () { return st; }, cosmetic: o.cosmetic || null };
    C.root.position.set(at.x, 9, at.z); C.root.rotation.y = 0.35; C.root.scaling.setAll(1.35);   // 쿼터뷰로 내려다봐도 보이게 조금 크게
    C.lid.parent.rotation.x = 0;
    function later(fn, ms) { var t = setTimeout(function () { timers = timers.filter(function (x) { return x !== t; }); if (alive) fn(); }, ms); timers.push(t); }
    function meRoot() { try { return o.me && o.me(); } catch (e) { return null; } }
    // 카메라: 토벌 카메라가 자리 잡은 뒤(같은 장면) 나와 상자 사이를 보게 살짝 옮기고 조금 다가간다 · 쿵 할 때 흔들림
    var shake = 0, camK = 0, camT = null;
    camOb = scene.onBeforeRenderObservable.add(function () {
      var cam = scene.activeCamera; if (!cam || !cam.setTarget || !cam.getDirection) return;
      // 토벌 카메라가 이번 장면에 놓은 자리 · 보는 방향(setTarget 이 바로 돌려 둔다) → 보는 점 = 그 방향이 높이 0.8 땅에 닿는 곳
      var dir = cam.getDirection(V3.Forward()); if (dir.y > -0.05) return;
      var tgt = cam.position.add(dir.scale((0.8 - cam.position.y) / dir.y)), off = cam.position.subtract(tgt);
      var r = meRoot(), mp = r && !r.isDisposed() ? rootPos(r) : new V3(at.x, 0, at.z);
      var want = new V3((mp.x + at.x) / 2, 0.8, (mp.z + at.z) / 2);
      if (!camT) camT = tgt.clone();
      camK = Math.min(1, camK + 0.025); camT = V3.Lerp(camT, want, 0.1);
      var t = V3.Lerp(tgt, camT, easeOut(camK)), sc = 1 - 0.45 * easeOut(camK), sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      shake *= 0.86;
      cam.position.copyFrom(t.add(off.scale(sc))).addInPlaceFromFloats(sx, sy, -sx);
      cam.setTarget(t);
    });
    function wear() { if (worn) return; worn = true; var c = o.cosmetic; if (c && o.onWear) { try { o.onWear(c); } catch (e) { console.warn('[Loot] 씌우기', e); } } if (DL.Cosmetics) DL.Cosmetics.apply(); }
    function clearJunk() { junk.forEach(function (m) { try { if (m.getClassName() === 'TransformNode') { if (!m.isDisposed()) m.dispose(false, false); } else drop(m); } catch (e) { /* */ } }); junk = []; }
    function done() {
      if (!alive) return; st = 'done'; cleanupInput(); clearJunk();
      if (o.cosmetic) wear();   // 넘기기로 끝나도 치장은 씌워진다
      var cb = o.onDone; alive = false; timers.forEach(clearTimeout); timers = [];
      // 카메라 덮어쓰기는 그대로 둔다(결과 화면이 덮을 때까지 화면이 튀지 않게) — 토벌 장면이 버려지면 같이 사라진다
      if (cur === h) cur = null;
      if (cb) cb();
    }
    function cleanupInput() {
      if (keyH) { window.removeEventListener('keydown', keyH, true); keyH = null; }
      if (clickH && cv) { cv.removeEventListener('pointerdown', clickH, true); clickH = null; }
    }
    // 1) 떨어짐: 위에서 쿵 → 납작 → 통
    snd('whoosh', { rate: 0.8 });
    var vy = 0, y = 9, landed = false, squash = 0, idleT = 0;
    var dropOb = scene.onBeforeRenderObservable.add(function () {
      var dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000);
      if (!landed) {
        vy -= 34 * dt; y += vy * dt;
        if (y <= 0) {
          y = 0; landed = true; squash = 1; shake = 0.55;
          snd('thud', { rate: 0.8 }); snd('wood', { vol: 0.6 });
          if (FX) {
            FX.ring(scene, new V3(at.x, 0, at.z), { size: 7, color: '#fff3e0', dur: 0.6 });
            for (var i = 0; i < 8; i++) { var a = i / 8 * Math.PI * 2; FX.puff(scene, new V3(at.x + Math.cos(a) * 1.1, 0.2, at.z + Math.sin(a) * 0.9), { n: 2, size: 0.9, color: '#f6e7d2' }); }
            FX.sparkle(scene, new V3(at.x, 1.2, at.z), { n: 16, color: '#ffd166', speed: 3, up: 4 });
          }
          later(function () { if (st === 'drop') { st = 'wait'; arm(); } }, 380);
        }
      } else {
        squash = Math.max(0, squash - Math.min(0.05, scene.getEngine().getDeltaTime() / 1000) * 3.2);
        idleT += dt;
      }
      var s = squash > 0 ? Math.sin(squash * Math.PI * 2.2) * squash : 0;
      C.root.position.y = y;
      C.body.scaling.set(1 + s * 0.2, 1 - s * 0.28, 1 + s * 0.2);
      // 기다리는 동안: 들썩 · 뚜껑 틈으로 빛
      if (st === 'wait') {
        var w = (idleT % 1.3) < 0.36 ? Math.sin((idleT % 1.3) / 0.36 * Math.PI * 3) : 0;
        C.body.rotation.z = w * 0.06; C.hinge.rotation.x = -Math.abs(w) * 0.12;
        C.glow.material.alpha = 0.5 + 0.5 * Math.abs(w);
      }
      if (!alive || st === 'done') scene.onBeforeRenderObservable.remove(dropOb);
    });
    // 상자 위 빛 기둥(어디 있는지 멀리서도) · 바닥 빛
    // 빛 기둥은 상자 위에서 시작(상자 색을 하얗게 덮지 않게) — 열리면 안에서 솟는 빛으로 커진다
    var halo = beam(scene, 'lt-chestbeam', '#ffe27a', 1.6, 7); halo.position.set(at.x, 1.75, at.z); halo.material.alpha = 0;
    var haloOb = scene.onBeforeRenderObservable.add(function () { var top = st === 'open' || st === 'done' ? 0.42 : 0.26; if (landed && halo.material.alpha < top) halo.material.alpha += 0.015; halo.scaling.x = halo.scaling.z = (st === 'open' ? 1.25 : 1) + 0.06 * Math.sin(performance.now() / 220); });
    scene.onDisposeObservable.addOnce(function () { alive = false; cleanupInput(); timers.forEach(clearTimeout); });
    // 2) 누르기: 상자 근처 클릭 · E · Space · Enter, 안 누르면 저절로
    function arm() {
      clickH = function (e) {
        if (st !== 'wait') return;
        var c = toClient(scene, new V3(at.x, 0.6, at.z)); if (!c) return;
        if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < 130) { e.preventDefault(); e.stopPropagation(); open(); }
      };
      keyH = function (e) { if (st === 'wait' && (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); e.stopImmediatePropagation(); open(); } };
      if (cv) cv.addEventListener('pointerdown', clickH, true);
      window.addEventListener('keydown', keyH, true);
      later(open, o.wait == null ? 3500 : o.wait);
    }
    // 3) 열기: 뚜껑 확 · 빛 · 반짝 → 치장이 떠올라 내 머리로
    function open(fast) {
      if (st !== 'wait' && st !== 'drop') return;
      if (st === 'drop') { landed = true; y = 0; }
      st = 'open'; cleanupInput();
      var c = o.cosmetic || null;
      snd('jFan'); snd('pop');
      try { if (o.onOpen) o.onOpen(c); } catch (e) { console.warn('[Loot] 열기', e); }
      C.body.rotation.z = 0;
      if (FX) { FX.flash(scene, new V3(at.x, 1.4, at.z), { size: 3.2, color: '#fff6c2' }); FX.sparkle(scene, new V3(at.x, 1.3, at.z), { n: 40, color: '#ffd166', speed: 3.5, up: 7 }); }
      tween(scene, fast ? 1 : 420, function (k) { C.hinge.rotation.x = -1.75 * easeBack(k); C.glow.material.alpha = 1; halo.position.y = 1.75 - 1.0 * k; });
      if (!c) {   // 치장 없음(이미 받았거나 운영자가 '없음'): 보상 상자 물건이 통통 튄다
        var gems = ['#7fd8ff', '#ffd166', '#b8a4ff'].map(function (hex, i) {
          var g = B.MeshBuilder.CreateSphere('lt-item', { diameter: 0.42, segments: 10 }, scene); g.material = flatMat(scene, 'lt-itemM' + i, hex, 1); g.isPickable = false;
          g.position.set(at.x, 1, at.z); junk.push(g); return { g: g, a: i / 3 * Math.PI * 2 + 0.4 };
        });
        tween(scene, fast ? 1 : 1100, function (k) {
          gems.forEach(function (x) { var r = 1.6 * easeOut(k); x.g.position.set(at.x + Math.cos(x.a) * r, 1 + Math.sin(k * Math.PI) * 2.4, at.z + Math.sin(x.a) * r); x.g.scaling.setAll(1 - Math.max(0, k - 0.8) * 5); });
          if (k >= 1) gems.forEach(function (x) { drop(x.g); });
        }).then(function () { if (alive) later(done, fast ? 0 : 700); });
        return;
      }
      // 치장: 상자에서 솟아 빙글 → 내 머리로 포물선
      var hat = DL.Cosmetics && DL.Cosmetics.build(scene, c.id);
      if (!hat) { later(done, 600); return; }
      hat.position.set(at.x, 1, at.z); hat.scaling.setAll(0.01); junk.push(hat);
      var ring = beam(scene, 'lt-hatbeam', '#fff6c2', 1.2, 4); ring.position.set(at.x, 0.8, at.z); junk.push(ring);
      tween(scene, fast ? 1 : 700, function (k) {
        var e = easeBack(k); hat.position.y = 1 + 2.4 * easeOut(k); hat.rotation.y = k * Math.PI * 2.5; hat.scaling.setAll(Math.max(0.01, 0.9 * e));
        ring.material.alpha = 0.7 * (1 - k);
        if (k >= 1) drop(ring);
      }).then(function () {
        return new Promise(function (r) { later(r, fast ? 0 : 260); });
      }).then(function () {
        if (!alive) return null;
        var r = meRoot(), p0 = hat.position.clone(), s0 = hat.scaling.x;
        snd('whoosh', { rate: 1.3 });
        return tween(scene, fast ? 1 : 720, function (k) {
          var rr = meRoot(), head = rr && !rr.isDisposed() ? headPoint(rr) : p0, e = easeOut(k);
          var p = V3.Lerp(p0, head, e); p.y += Math.sin(k * Math.PI) * 2.2;
          hat.position.copyFrom(p); hat.rotation.y = Math.PI * 2.5 + k * Math.PI * 1.5; hat.scaling.setAll(s0 + (0.5 - s0) * e);
          if (k >= 1) { hat.dispose(false, false); }
        }).then(function () { return r; });
      }).then(function () {
        if (!alive) return;
        var rr = meRoot(), hp = rr && !rr.isDisposed() ? headPoint(rr) : new V3(at.x, 2, at.z);
        wear();
        snd('jLvl'); snd('pop', { rate: 0.9 });
        if (FX) { FX.sparkle(scene, hp, { n: 30, color: '#ff8fa3', speed: 2.6, up: 4 }); FX.ring(scene, new V3(hp.x, 0, hp.z), { size: 3.4, color: '#ffd166', dur: 0.6 }); }
        later(done, fast ? 0 : 1100);
      });
    }
    // 머리 위 자리(머리 뼈가 있으면 그 위, 없으면 아바타 위)
    function headPoint(root) {
      var hd = root.getDescendants(false, function (x) { return x.name === 'head' && !(x instanceof B.AbstractMesh); })[0];
      if (hd) { hd.computeWorldMatrix(true); var q = hd.getAbsolutePosition().clone(); q.y += 0.5; return q; }
      var p = rootPos(root); p.y += 2.2; return p;
    }
    h.open = function () { open(false); };
    h.finish = function () {   // 발표자 N · 넘기기: 바로 열고 바로 끝(상태는 똑같이 바뀐다 — 열기 · 씌우기 모두)
      if (st === 'done') return;
      if (st === 'drop' || st === 'wait') open(true);
      done();
    };
    h.cancel = function () { alive = false; cleanupInput(); timers.forEach(clearTimeout); if (!scene.isDisposed) { if (camOb) scene.onBeforeRenderObservable.remove(camOb); scene.onBeforeRenderObservable.remove(haloOb); clearJunk(); try { C.root.dispose(false, true); halo.dispose(); } catch (e) { /* */ } } if (cur === h) cur = null; };
    cur = h;
    return h;
  }

  DL.Loot = {
    pillar: pillar, fly: fly, chest: chest,
    active: function () { return cur; },
    toClient: toClient
  };
})();
