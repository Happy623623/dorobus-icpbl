/* cosmetics.js — 치장 아이템을 아바타 머리에 씌우는 곳 하나 (기획/32 · 12/5).
   지금은 섬 봇이 쓰는 「롤롤이 헬멧」 자리 표시(분홍 코스터 차 모양 모자 + 큰 눈)만 있다 — 작업자 2(보스 상자 · 치장)가 진짜 헬멧으로 갈아 끼울 수 있다.
   이미 DL.Cosmetics.attach 가 있으면(다른 파일이 먼저 정의) 아무것도 하지 않는다.

   DL.Cosmetics.attach(scene, avatarRoot, id) → 붙인 노드 | null
     avatarRoot = 아바타 뿌리(TransformNode). KayKit 아이(js/models.js)면 'head' 뼈에 붙여 머리와 같이 움직이고 모자(_Hat · _Helmet)는 숨긴다,
     찰흙 아바타면 뿌리 위 머리 높이에 둔다. 같은 아바타에 같은 id 를 두 번 붙이면 처음 것을 돌려준다.
   DL.Cosmetics.detach(avatarRoot, id) · DL.Cosmetics.ITEMS = { 'rollol-helmet': { name } }
   생김새는 롤롤이(raid-3d.js 보스: 분홍 코스터 앞차 · 크림 띠 · 큰 눈 · 전조등 · 보라 바퀴)를 머리 크기로 줄인 것. 메시 하나(꼭짓점 색) = 그리는 횟수 1. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  if (DL.Cosmetics && DL.Cosmetics.attach) return;

  var ITEMS = { 'rollol-helmet': { name: '롤롤이 헬멧' } };
  var PAL = { shell: '#ff8fa3', trim: '#fff3e0', eye: '#ffffff', ink: '#3b3350', lamp: '#fff2a8', wheel: '#6a5a86', blush: '#ffb3c4', seat: '#7a5a96' };

  // 장면마다 원본 하나 · 재질 하나 — 씌울 때는 복제(꼴 공유)
  function proto(scene, id) {
    var store = scene.__dlCosm || (scene.__dlCosm = {});
    if (store[id]) return store[id];
    var B = window.BABYLON, MB = B.MeshBuilder, parts = [];
    function paint(m, hex) {
      var c = B.Color3.FromHexString(hex), n = m.getTotalVertices(), col = new Float32Array(n * 4);
      for (var i = 0; i < n; i++) { col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = 1; }
      m.setVerticesData(B.VertexBuffer.ColorKind, col); parts.push(m); return m;
    }
    function sph(d, hex, x, y, z, sx, sy, sz) { var m = MB.CreateSphere('cz', { diameter: d, segments: 10 }, scene); m.position.set(x, y, z); m.scaling.set(sx || 1, sy || 1, sz || 1); return paint(m, hex); }
    // 껍데기(위가 둥근 코스터 차 앞머리) · 크림 띠 · 의자 턱 · 눈 · 볼 · 전조등 · 바퀴 넷 — 단위 크기(폭 ≈ 1, 아래 가운데 = 0)
    sph(1, PAL.shell, 0, 0.12, 0, 1.04, 0.74, 1.16);
    var band = MB.CreateTorus('cz', { diameter: 1.02, thickness: 0.1, tessellation: 28 }, scene); band.position.y = 0.04; band.scaling.set(1, 1, 1.13); paint(band, PAL.trim);
    sph(0.5, PAL.seat, 0, 0.46, -0.2, 1, 0.34, 0.9);
    var bar = MB.CreateTorus('cz', { diameter: 0.46, thickness: 0.06, tessellation: 18 }, scene); bar.position.set(0, 0.5, 0.06); bar.rotation.x = Math.PI / 2; bar.scaling.set(1, 1, 0.7); paint(bar, '#ffd166');
    [-1, 1].forEach(function (sd) {
      sph(0.34, PAL.eye, sd * 0.2, 0.26, 0.46, 1, 1.12, 0.55);
      sph(0.19, PAL.ink, sd * 0.2, 0.25, 0.56, 1, 1.15, 0.5);
      sph(0.07, PAL.eye, sd * 0.2 - 0.035, 0.3, 0.6, 1, 1, 0.5);
      sph(0.14, PAL.blush, sd * 0.4, 0.12, 0.42, 1, 0.6, 0.4);
      sph(0.15, PAL.lamp, sd * 0.36, -0.02, 0.5, 1, 1, 0.7);
      [-1, 1].forEach(function (fb) {
        var w = MB.CreateCylinder('cz', { height: 0.1, diameter: 0.26, tessellation: 14 }, scene);
        w.rotation.z = Math.PI / 2; w.position.set(sd * 0.52, -0.02, fb * 0.3); paint(w, PAL.wheel);
      });
    });
    var mesh = B.Mesh.MergeMeshes(parts, true, true);
    mesh.name = 'cosm-' + id; mesh.isPickable = false; mesh.setEnabled(false);
    var m = new B.StandardMaterial('cosm-' + id, scene);
    m.diffuseColor = B.Color3.White(); m.specularColor = new B.Color3(0.12, 0.12, 0.12); m.emissiveColor = new B.Color3(0.16, 0.14, 0.16);
    mesh.material = m;
    store[id] = mesh;
    return mesh;
  }

  function attach(scene, root, id) {
    var B = window.BABYLON;
    if (!scene || !root || !ITEMS[id] || !B) return null;
    var md = root.metadata || (root.metadata = {}), worn = md.cosm || (md.cosm = {});
    if (worn[id] && !worn[id].isDisposed()) return worn[id];
    var head = null, headMesh = null;
    root.getDescendants(false).forEach(function (n) {
      if (n.name === 'head' && !head) head = n;
      if (/_Head$/.test(n.name) && n.getTotalVertices && !headMesh) headMesh = n;
      if (/_(Hat|Helmet)$/.test(n.name) && n.setEnabled && n.isEnabled(false)) { n.setEnabled(false); (md.cosmHid || (md.cosmHid = [])).push(n); }   // 헬멧이 모자 자리를 차지한다(벗으면 되돌린다)
    });
    var src = proto(scene, id), h = src.clone('cosm-' + id + '-' + (root.name || ''));
    h.setEnabled(true); h.isPickable = false;
    root.computeWorldMatrix(true);
    var yaw = 0, rq = new B.Quaternion(), sc = new B.Vector3(), tr = new B.Vector3();
    root.getWorldMatrix().decompose(sc, rq, tr); yaw = rq.toEulerAngles().y;
    if (head && headMesh) {
      // KayKit: 머리 메시의 테두리 상자로 크기 · 꼭대기를 재고, 그 자리 그대로 'head' 뼈에 단다(뼈의 축 · 크기가 무엇이든 보이는 자리는 같게)
      headMesh.computeWorldMatrix(true); head.computeWorldMatrix(true);
      var bb = headMesh.getBoundingInfo().boundingBox, mn = bb.minimumWorld, mx = bb.maximumWorld;
      var w = Math.max(mx.x - mn.x, mx.z - mn.z), top = mx.y, cx = (mn.x + mx.x) / 2, cz = (mn.z + mx.z) / 2, hh = mx.y - mn.y;
      h.scaling.setAll(w * 0.98);
      h.rotationQuaternion = null; h.rotation.set(0, yaw, 0);
      h.position.set(cx, top - hh * 0.36, cz);
      h.setParent(head);
    } else {
      // 찰흙 아바타(또는 모델을 못 읽음): 머리 꼭대기(≈ 1.62m) 쯤
      h.parent = root; h.position.set(0, 1.52, 0); h.scaling.setAll(0.78);
    }
    worn[id] = h;
    return h;
  }
  function detach(root, id) {
    var worn = root && root.metadata && root.metadata.cosm; if (!worn || !worn[id]) return false;
    try { worn[id].dispose(); } catch (e) { /* 이미 사라짐 */ }
    delete worn[id];
    if (!Object.keys(worn).length) { (root.metadata.cosmHid || []).forEach(function (n) { if (!n.isDisposed()) n.setEnabled(true); }); root.metadata.cosmHid = []; }
    return true;
  }

  DL.Cosmetics = { attach: attach, detach: detach, ITEMS: ITEMS };
})();
