/* cosmetics.js — 치장(머리에 쓰는 것) 한 곳 (기획/32 작업자 2 · 영균 12/5 "보스 → 아이템으로 치장")
   치장 표 = DL.data.cosmetics(data.js) · 처음 토벌 성공 치장 = DL.data.raid.firstClear(운영자 화면 '보상표'가 고른다)
   상태 = DL.state.player.wear.head 한 곳(쓰고 있는 치장 id | null). 가진 것 = player.inventory(kind 'cosmetic').
   섬 · 마이룸 · 토벌 아바타는 모두 이 상태를 읽어 KayKit 머리 뼈('head')에 같은 모양을 붙인다 — 그래서 어디서 봐도 같은 모습.
   모양은 도형으로 빚는다(모델 파일 없음): 롤롤이 헬멧 = raid-3d.js 의 롤롤이(분홍 코스터 차 · 큰 눈 · 볼터치 · 전조등 · 좌석 · 안전바 · 바퀴)를 작게.
   다른 게임의 생김새는 쓰지 않는다.

   그림(바빌론이 있을 때):
     DL.Cosmetics.attach(scene, avatarRoot, id) → handle { id, node, root } | null
         avatarRoot(아바타 맨 위 노드) 아래에서 KayKit 머리 뼈('head')를 찾아 붙인다. 모델이 아직 안 떴거나(찰흙) 나중에 갈아입어도
         장면마다 도는 작은 지킴이가 머리 뼈를 다시 찾아 옮겨 붙인다(모델이 버려지며 같이 사라졌으면 다시 빚는다). 쓰는 동안 원래 모자(Mage_Hat 등)는 숨긴다.
     DL.Cosmetics.detach(scene, avatarRoot) → bool   벗기(숨긴 모자는 되돌린다)
     DL.Cosmetics.worn(avatarRoot) → id | null
     DL.Cosmetics.build(scene, id) → TransformNode   모양 한 벌만(보스 상자에서 날아가는 것 등). 앞 = +z, 아래 = 머리에 닿는 쪽
     DL.Cosmetics.track(name, fn)   fn() → { scene, root: 노드 | 노드 이름 } | null — 이 아바타는 '내 것'이라 상태(wear)를 따른다.
         섬 · 마이룸의 나('av-me')는 여기서 스스로 단다. 토벌은 raid-flow.js 가 단다(판마다 장면이 바뀐다).
     DL.Cosmetics.apply()   지금 상태를 내 아바타들에 바로 입힌다(상태 이벤트 · 0.5초마다 저절로도 부른다)
   상태(바빌론 없이 — node 시험 tests/cosmetics.test.js):
     get(id) · owns(player, id) · wearOf(player, slot?) · setWear(player, id | null) → bool(바뀜)
     firstClear(player) → 치장 정의 | null   아직 받지 않은 처음 토벌 성공 치장(운영자가 '' 로 두면 null)
     grantFirstClear(player, how) → 치장 정의 | null   how = 'chest'(상자에서 열림: 인벤토리에 바로 · 편지는 받은 것으로 — 머리에 씌우기는 날아가 닿을 때 setWear) | 'mail'(편지로만 · 받기 누르면 인벤토리)
         한 아이에 한 번(player.raid.firstClear). 바꾸기만 하고 알리기(DL.update)는 부르는 쪽이 한다 */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  /* ═════════ 상태 (바빌론 없이) ═════════ */
  function list() { return (DL.data && DL.data.cosmetics) || []; }
  function get(id) { return list().filter(function (c) { return c.id === id; })[0] || null; }
  function wearOf(p, slot) { return (p && p.wear && p.wear[slot || 'head']) || null; }
  function owns(p, id) { return !!(p && (p.inventory || []).some(function (it) { return it.id === id && it.kind === 'cosmetic'; })); }
  function setWear(p, id) {
    if (!p) return false;
    var c = id ? get(id) : null, slot = c ? c.slot : 'head';
    if (id && (!c || !owns(p, id))) return false;   // 없는 것 · 안 가진 것은 못 쓴다
    p.wear = p.wear || { head: null };
    if ((p.wear[slot] || null) === (id || null)) return false;
    p.wear[slot] = id || null;
    return true;
  }
  function firstClear(p) {
    var R = DL.data && DL.data.raid, id = R && R.firstClear, c = id ? get(id) : null;
    if (!c || !p || (p.raid && p.raid.firstClear)) return null;
    return c;
  }
  function grantFirstClear(p, how) {
    var c = firstClear(p); if (!c) return null;
    p.raid = p.raid || {}; p.raid.firstClear = c.id;
    p.inventory = p.inventory || []; p.mail = p.mail || [];
    var boss = (DL.state && DL.state.worldBoss && DL.state.worldBoss.boss) || '롤롤이';
    var chest = how === 'chest';
    if (chest && !owns(p, c.id)) p.inventory.push({ id: c.id, kind: 'cosmetic', name: c.name, n: 1, desc: c.desc || '' });
    p.mail.unshift({ id: 'm-first-' + c.id, from: '도로랜드 운영실', title: '「' + boss + '」 첫 토벌 성공! ' + c.name,
      body: (chest ? '보스 상자에서 나온 ' : '첫 토벌 성공 보상 ') + c.name + '이에요. 인벤토리(I)에서 쓰고 벗어요.',
      items: [{ id: c.id, kind: 'cosmetic', name: c.name, n: 1 }], cells: 0, read: false, claimed: chest, at: '' });
    return c;
  }

  var api = DL.Cosmetics = {
    list: list, get: get, owns: owns, wearOf: wearOf, setWear: setWear, firstClear: firstClear, grantFirstClear: grantFirstClear,
    attach: function () { return null; }, detach: function () { return false; }, worn: function () { return null; },
    build: function () { return null; }, track: function () {}, apply: function () {}
  };

  var B = globalThis.BABYLON;
  if (!B || typeof document === 'undefined') return;   // node 시험 · 3D 엔진 없음: 상태만
  var V3 = B.Vector3, C3 = B.Color3, MB = B.MeshBuilder;

  /* ═════════ 모양 ═════════
     머리 뼈 자리(KayKit 'head' 뼈 = 목, 모델 단위): Mage_Hat 이 +0.54 에 앉는다 → 헬멧은 그보다 조금 아래(이마)부터 머리 위를 덮게.
     단위 1 = 모델 1 단위(섬 · 토벌 아바타가 각자 키운 만큼 같이 커진다). 앞 = +z(KayKit 이 보는 쪽) */
  var HEAD_Y = 0.45, HEAD_S = 1.0;   // 머리 윗부분을 덮는 큰 모자(쿼터뷰로 내려다봐도 보이게) — 마이룸 앞모습 사진으로 맞춤
  function mats(scene) {
    var m = scene.__dlCosMats || (scene.__dlCosMats = {});
    return function (hex, glow, flat) {
      var k = hex + '|' + (glow || 0) + (flat ? 'f' : '');
      if (m[k]) return m[k];   // 장면마다 같은 색은 한 벌(장면이 버려지면 같이)
      var x = new B.StandardMaterial('cos-' + k, scene), c = C3.FromHexString(hex);
      x.diffuseColor = c; x.emissiveColor = c.scale(flat ? 1 : 0.22 + (glow || 0));
      x.specularColor = flat ? new C3(0, 0, 0) : new C3(0.22, 0.22, 0.22); x.specularPower = 40;
      if (flat) x.disableLighting = true;
      return (m[k] = x);
    };
  }
  // 롤롤이 헬멧: raid-3d.js bossBody 와 같은 짜임(껍데기 캡슐 · 흰 띠 · 보라 좌석 · 노란 안전바 · 눈 · 볼터치 · 전조등 · 바퀴)을 머리 크기로
  function buildRollo(scene, c) {
    var M = mats(scene), n = new B.TransformNode('cos-' + c.id, scene), parts = [];
    function put(m, p) { m.parent = p || n; m.isPickable = false; parts.push(m); return m; }
    function sph(name, d, hex, glow, seg, flat) { var s = MB.CreateSphere(name, { diameter: d, segments: seg || 14 }, scene); s.material = M(hex, glow, flat); return s; }
    var shell = put(MB.CreateCapsule('cos-shell', { height: 1.5, radius: 0.5, tessellation: 22, capSubdivisions: 8 }, scene));
    shell.rotation.x = Math.PI / 2; shell.scaling.set(1.2, 0.82, 1); shell.position.y = 0.38; shell.material = M(c.shell, 0.08);
    var band = put(MB.CreateTorus('cos-band', { diameter: 1.08, thickness: 0.12, tessellation: 32 }, scene));
    band.scaling.set(1.18, 1, 1.42); band.position.y = 0.2; band.material = M(c.trim, 0.2);
    var seat = put(sph('cos-seat', 0.86, '#7a5a96', 0.1, 14)); seat.scaling.set(0.92, 0.3, 0.84); seat.position.set(0, 0.76, -0.12);
    var bar = put(MB.CreateTorus('cos-bar', { diameter: 0.6, thickness: 0.07, tessellation: 22 }, scene));
    bar.rotation.x = Math.PI / 2; bar.scaling.set(1, 1, 0.75); bar.position.set(0, 0.86, 0.1); bar.material = M('#ffd166', 0.25);
    // 얼굴: 앞(+z)에 큰 눈 둘 · 볼터치 · 작은 입 — 위에서 내려다보는 카메라에 보이게 조금 들어 올린다
    var face = new B.TransformNode('cos-face', scene); face.parent = n; face.position.set(0, 0.4, 0); face.rotation.x = -0.28;
    [-1, 1].forEach(function (sd) {
      var w = put(sph('cos-eye', 0.4, '#ffffff', 0.5, 16), face); w.position.set(sd * 0.24, 0.14, 0.68); w.scaling.set(1, 1.15, 0.55);
      var pu = put(sph('cos-pupil', 0.24, '#3b3350', 0.05, 12), face); pu.position.set(sd * 0.24, 0.12, 0.79); pu.scaling.set(1, 1.15, 0.5);
      var sp = put(sph('cos-shine', 0.08, '#ffffff', 0, 6, true), face); sp.position.set(sd * 0.24 - 0.05, 0.19, 0.85);
      var bl = put(MB.CreateDisc('cos-blush', { radius: 0.11, tessellation: 18 }, scene), face); bl.position.set(sd * 0.47, -0.04, 0.6); bl.rotation.y = Math.PI + sd * 0.7; bl.material = M('#ffa3bb', 0.5);
      var lamp = put(sph('cos-lamp', 0.2, '#fff6c2', 0, 10, true)); lamp.position.set(sd * 0.46, 0.2, 0.66);
      var lr = put(MB.CreateTorus('cos-lr', { diameter: 0.22, thickness: 0.05, tessellation: 14 }, scene)); lr.position.set(sd * 0.46, 0.2, 0.67); lr.rotation.x = Math.PI / 2; lr.material = M(c.trim, 0.25);
    });
    var mouth = put(sph('cos-mouth', 0.2, '#5a3050', 0.1, 10), face); mouth.position.set(0, -0.12, 0.74); mouth.scaling.set(1.2, 0.45, 0.45);
    // 바퀴 넷(옆에 작게) — 코스터 차라는 표시
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (w) {
      var t = put(MB.CreateCylinder('cos-wheel', { height: 0.14, diameter: 0.34, tessellation: 16 }, scene)); t.rotation.z = Math.PI / 2; t.position.set(w[0] * 0.6, 0.1, w[1] * 0.42); t.material = M('#6a5a86', 0.12);
      var hb = put(sph('cos-hub', 0.14, c.trim, 0.3, 8)); hb.position.set(w[0] * 0.68, 0.1, w[1] * 0.42); hb.scaling.x = 0.45;
    });
    n.__cosParts = parts;
    return n;
  }
  function build(scene, id) {
    var c = get(id); if (!scene || !c) return null;
    return buildRollo(scene, c);   // 지금은 롤롤이 꼴 하나(look 'rollo') — 색만 치장마다
  }

  /* ═════════ 붙이기 · 지킴이 ═════════ */
  var HAT = /_(Hat|Helmet)$/;
  function isMesh(n) { return n instanceof B.AbstractMesh; }
  function findHead(root) {
    if (!root || root.isDisposed()) return null;
    var hs = root.getDescendants(false, function (x) { return x.name === 'head' && !isMesh(x) && !x.isDisposed(); });   // KayKit 머리 뼈(찰흙 머리 메시 'head' 는 빼고)
    return hs[0] || null;
  }
  function unhide(h) { h.hidden.forEach(function (x) { if (!x.isDisposed()) x.setEnabled(true); }); h.hidden = []; }
  // 찰흙(모델 없음)일 때: 몸 메시들의 맨 위 높이에 얹는다
  function clayTop(root) {
    var top = -Infinity;
    root.getChildMeshes(false).forEach(function (m) { if (m.isEnabled() && m.isVisible && !/^cos-/.test(m.name) && m.getTotalVertices() > 0) { m.computeWorldMatrix(true); top = Math.max(top, m.getBoundingInfo().boundingBox.maximumWorld.y); } });
    return isFinite(top) ? top : null;
  }
  function place(h) {
    if (!h.node || h.node.isDisposed()) h.node = build(h.scene, h.id);   // 모델을 갈아입으며 머리 뼈와 같이 버려졌으면 다시 빚는다
    if (!h.node) return;
    var head = findHead(h.root);
    if (head) {
      if (h.node.parent === head && h.head === head) return;
      unhide(h);
      h.node.parent = head; h.node.position.set(0, HEAD_Y, 0); h.node.rotationQuaternion = null; h.node.rotation.set(0, 0, 0); h.node.scaling.setAll(HEAD_S);
      head.getChildren(function (x) { return HAT.test(x.name) && x.isEnabled(); }, true).forEach(function (x) { x.setEnabled(false); h.hidden.push(x); });   // 원래 모자는 숨긴다
      h.head = head; h.clay = false;
      return;
    }
    // 아직 찰흙: 아바타 맨 위에 얹어 둔다(모델이 뜨면 위에서 머리 뼈로 옮긴다)
    if (h.clay && h.node.parent === h.root) return;
    var top = clayTop(h.root); if (top == null) return;
    h.root.computeWorldMatrix(true);
    var s = h.root.absoluteScaling.y || 1;
    h.node.parent = h.root; h.node.rotationQuaternion = null; h.node.rotation.set(0, 0, 0);
    h.node.position.set(0, (top - h.root.absolutePosition.y) / s - 0.12, 0); h.node.scaling.setAll(0.5 / s);
    h.head = null; h.clay = true;
  }
  // 장면마다 지킴이 하나: 붙인 것들을 20장면마다 살핀다(모델이 늦게 뜸 · 갈아입음 · 아바타가 버려짐)
  function keeper(scene) {
    if (scene.__dlCos) return scene.__dlCos;
    var K = scene.__dlCos = { list: [], n: 0 };
    var ob = scene.onBeforeRenderObservable.add(function () {
      if (++K.n % 20) return;
      K.list = K.list.filter(function (h) {
        if (h.dead || !h.root || h.root.isDisposed()) { if (h.node && !h.node.isDisposed()) h.node.dispose(false, false); return false; }
        try { place(h); } catch (e) { /* 그림은 덤 */ }
        return true;
      });
    });
    scene.onDisposeObservable.addOnce(function () { scene.onBeforeRenderObservable.remove(ob); K.list = []; });
    return K;
  }
  function attach(scene, root, id) {
    if (!scene || scene.isDisposed || !root || !get(id)) return null;
    var cur = root.__dlCos;
    if (cur && !cur.dead && cur.id === id) { place(cur); return cur; }
    if (cur) detach(scene, root);
    var h = { id: id, root: root, scene: scene, node: null, head: null, clay: false, hidden: [], dead: false };
    root.__dlCos = h;
    place(h);
    keeper(scene).list.push(h);
    return h;
  }
  function detach(scene, root) {
    var h = root && root.__dlCos; if (!h) return false;
    h.dead = true; root.__dlCos = null;
    unhide(h);
    if (h.node && !h.node.isDisposed()) h.node.dispose(false, false);
    return true;
  }

  /* ═════════ 내 아바타 = 상태(player.wear)를 따른다 ═════════ */
  var tracks = {};
  function track(name, fn) { if (fn) tracks[name] = fn; else delete tracks[name]; apply(); }
  function apply() {
    var p = DL.state && DL.state.player, want = wearOf(p, 'head');
    Object.keys(tracks).forEach(function (k) {
      var t = null; try { t = tracks[k](); } catch (e) { t = null; }
      if (!t || !t.scene || t.scene.isDisposed) return;
      var root = typeof t.root === 'string' ? t.scene.getTransformNodeByName(t.root) : t.root;
      if (!root) return;
      if (want) attach(t.scene, root, want); else detach(t.scene, root);
    });
  }
  // 섬 · 마이룸의 나 = world.js makeAvatar 가 이름 붙인 'av-me'(섬 장면 · 마이룸 장면에 하나씩)
  track('island', function () { var W = DL.World; return W && W.scene ? { scene: W.scene(), root: 'av-me' } : null; });
  track('room', function () { var W = DL.World; return W && W.roomScene ? { scene: W.roomScene(), root: 'av-me' } : null; });
  if (DL.on) DL.on('state', function (p) { if (!p || p.path === '*' || /^player/.test(p.path || '')) apply(); });
  setInterval(apply, 500);   // 장면이 새로 생김(마이룸 · 섬 처음 열기 · 다시 도전) — 이름으로 찾는 것이라 가볍다

  api.attach = attach; api.detach = detach; api.build = build; api.track = track; api.apply = apply;
  api.worn = function (root) { var h = root && root.__dlCos; return h && !h.dead ? h.id : null; };
  api.HEAD_Y = HEAD_Y; api.HEAD_S = HEAD_S;
})();
