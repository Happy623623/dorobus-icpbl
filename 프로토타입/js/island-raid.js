/* island-raid.js — 앱(index.html) 섬의 토벌 층 (12/4 demo-island.js 를 앱 모듈로 옮김 · 섬 층은 이 파일 하나).
   섬 자체는 진짜 섬 DL.World(world.js · 회사 지도 섬)를 그대로 쓰고, main.js 가 init({ controls: 'moba', camera: 'quarter' }) 한 같은 캔버스(#world-canvas) 위에
   토벌 흐름(raid-flow.js)에 필요한 것만 얹는다: 같은 조작(moba-controls.js) · 물 스킬 그림(DL.SkillFX) · 작은 이상 현상 · 다른 아이들(봇) 움직임 ·
   글자 튀기 · 롤러코스터 나무 터널의 이상 현상 구역과 보스 포털. 마이룸 장면에도 같은 조작(우클릭 걷기 · D 구르기 · E)을 붙인다(roomControls).
   자리는 모두 섬의 진짜 자리: 마이룸 포털 받침(island-spawn) · 분수 광장 · 전광판 · 롤러코스터 점검대 의자(coaster-seat-*) · 나무 터널.

   DL.IslandRaid.mount(box, opts) → api   (box = 글자 튀기 층을 붙일 곳. 캔버스는 opts.canvas 또는 #world-canvas)
     opts = { canvas?, me: { name, color, level }, bots: [{ name, color, level }], chat: [문장], fx: DL.SkillFX, skillColor?(id),
              enabled() → bool, holdCursor?() → bool, canCast(id) → 'ok'|'locked'|'cd', onSkill(id, { x, z }), onDeny(id, why), onBasic() → bool(쿨타임 지남),
              onKey(code) → bool, onNear(id | null), onUse(id), onMobPop({ x, z, by }), onBotChat?(name, text),
              loadout?() → { KeyQ: 스킬 id, KeyW, KeyE, KeyR }(단축키 칸 — 매번 읽어 도감에서 바꾸면 바로 따른다. 없으면 skills.js 처음 칸) }
     id(가까운 곳) = 'sign' | 'coaster' | 'gate'(보스 포털) | 'portal'(마이룸) | 'info'(광장 인포메이션)
                   | 'ride-wheel' · 'ride-harmonia' · 'ride-board' · 'ride-safari'(다른 기구 점검대 — 미니게임 대신 '끝까지 했다 치고', 영균 12/6)
                   | 'arcade'(광장 산성비 오락기 — 진짜 30초 타자 판, 기획/32. 오락기 · 섬 사람들 · 보스 하늘은 island-life.js)
     api  = { ready() → bool, whenReady: Promise, places, near(), me(), mobs(), cast(id, tier, o?), attack(target?), aim(id), setInput(on), pause(on),
              setLevel(lv), setBoard(d), setTarget({ x, z, label, color? } | null)(다음에 갈 곳 표시 — 떠 있는 핀 · 빛기둥 · 이름표), teleport(x, z, yaw?), faceTo(x, z), faceScreen(sx), clearAim(), cinematic(on), say(i | 'me', text, ms),
              pop(text, cls), fireworks(), screen(x, z) → { x, y }(화면 자리, 시험용), life() → 오락기 · 헬멧 · 보스 하늘 상태(시험용), controls }
   DL.IslandRaid.roomControls({ enabled(), holdCursor?(), onUse(id) }) → 조작 — 마이룸: 우클릭 걷기(포털 · 창문 · 선반 위를 누르면 걸어가 씀) · D 구르기 · E 가까운 곳 · Space · Y · 가장자리 밀기(섬과 같다) */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rnd(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // 롤러코스터 나무 터널 — 회사 섬 지도: "동쪽 끝을 크게 돌아 토끼뜀 언덕과 나무 터널을 지나 역사로 돌아옵니다"
  // (자료/도로랜드-섬-지도-2026-10-19.md 32행). 우리 섬에서 롤러코스터(-27, 22) 의 동북쪽 끝, 츄러스 하우스 길("롤러코스터 가는 길", 55행) 아래 빈 풀밭.
  // 터널 입구는 롤러코스터 쪽(남서)을 본다 — 코스터 레일이 터널로 들어가는 자리. 롤롤이 = 멈추지 않고 달려 나간 롤러코스터 차(기획/27).
  var ZONE = { x: -17, z: 39, r: 10, face: [-0.53, -0.85] };
  var W = function () { return DL.World; };

  function mount(box, opts) {
    var B = window.BABYLON, V3 = B.Vector3, MB = B.MeshBuilder, C3 = B.Color3;
    var o = Object.assign({ me: { name: '나', color: '#ff9f43', level: 7 }, bots: [], chat: [] }, opts || {});
    box.innerHTML = '<div class="di-pops"></div>';
    var canvas = o.canvas || document.getElementById('world-canvas'), wov = document.getElementById('world-overlay'), popLayer = box.querySelector('.di-pops');
    var isReady = false, inputOn = true, paused = false, scene = null, ctl = null, aim = null, lastNear = null, level = o.me.level || 7;
    var api = { places: {} };

    // 섬의 이름표 = DL.state.player.tag (world.js 가 sync 때 읽는다 — 이름은 앱 이름 그대로 두고 레벨만 붙인다)
    DL.state = DL.state || {};
    DL.state.player = DL.state.player || {};
    DL.state.player.tag = o.me.name + ' Lv' + level;

    // 섬은 main.js 가 이미 init(같은 옵션) 했다 — init 은 두 번째부터 처음 준비를 그대로 돌려준다. 섬을 보여 주는 일(show)은 main.js 몫
    api.whenReady = W().init(canvas, wov, { camera: 'quarter', controls: 'moba' })
      .then(build)
      .catch(function (e) { console.warn('[IslandRaid] 섬 층을 못 얹었어요', e); });

    /* ───────── 진짜 자리 ───────── */
    // 점검대 의자: 롤러코스터 = 진짜 미니게임(영균 12/4 — 옛 협동 · 아두이노 판은 새 코스터로 완전히).
    // 다른 기구(관람차 · 하모니아 · 전광판 점검대 의자, 사파리 문 앞 점검대) = 미니게임은 준비 중 — '끝까지 했다 치고 넘어가기' 카드(영균 12/6)
    var HOT_MAP = { sign: 'sign', 'coaster-seat-circuit': 'coaster', 'coaster-seat-code': 'coaster', 'boss-portal': 'gate', 'island-portal': 'portal', 'info-desk': 'info',
      'wheel-seat-circuit': 'ride-wheel', 'wheel-seat-code': 'ride-wheel', 'harmonia-seat-circuit': 'ride-harmonia', 'harmonia-seat-code': 'ride-harmonia',
      'sign-seat-circuit': 'ride-board', 'sign-seat-code': 'ride-board', 'safari-stand': 'ride-safari', arcade: 'arcade' };
    function hotList() { return W().hotspots(); }
    function hot(id) { return hotList().filter(function (h) { return h.id === id; })[0]; }

    /* ───────── 재질 ───────── */
    var mats = {};
    function mat(hex, glowK, alpha, opt) {
      var k = hex + '|' + glowK + '|' + alpha + '|' + (opt || '');
      if (mats[k]) return mats[k];
      var m = new B.StandardMaterial('di' + k, scene);
      m.diffuseColor = C3.FromHexString(hex); m.specularColor = new C3(0.05, 0.05, 0.05);
      m.emissiveColor = C3.FromHexString(hex).scale(glowK || 0.06);
      if (alpha != null && alpha < 1) m.alpha = alpha;
      if (opt === 'flat') { m.disableLighting = true; m.emissiveColor = C3.FromHexString(hex); m.backFaceCulling = false; }
      return (mats[k] = m);
    }
    function glow(m, k) { m.metadata = Object.assign({}, m.metadata || {}, { glow: true, glowK: k == null ? 1 : k }); return m; }
    function gy(x, z) { return Math.max(W().groundY(x, z), -0.2); }

    /* ───────── 이상 현상 구역 + 보스 포털 ───────── */
    var zone = null;
    function buildZone() {
      var Z = ZONE, root = new B.TransformNode('boss-zone', scene), y0 = gy(Z.x, Z.z), R = rnd(77), fyaw = Math.atan2(Z.face[0], Z.face[1]);
      // 갈라진 땅: 보랏빛 회색 원판 + 금 간 줄 (가장자리는 풀밭으로 흐려짐)
      var dt = new B.DynamicTexture('zone-ground', { width: 512, height: 512 }, scene, true), c = dt.getContext();
      var g = c.createRadialGradient(256, 256, 30, 256, 256, 256);
      g.addColorStop(0, 'rgba(58,48,78,0.96)'); g.addColorStop(0.62, 'rgba(78,66,96,0.88)'); g.addColorStop(0.86, 'rgba(96,86,110,0.45)'); g.addColorStop(1, 'rgba(96,86,110,0)');
      c.fillStyle = g; c.fillRect(0, 0, 512, 512);
      c.lineCap = 'round';
      for (var i = 0; i < 26; i++) {
        var a = R() * Math.PI * 2, r0 = 20 + R() * 60, x = 256 + Math.cos(a) * r0, yy = 256 + Math.sin(a) * r0;
        c.strokeStyle = i % 3 ? 'rgba(20,14,32,0.85)' : 'rgba(190,140,255,0.75)'; c.lineWidth = i % 3 ? 3 + R() * 3 : 2;
        c.beginPath(); c.moveTo(x, yy);
        for (var s = 0; s < 6; s++) { a += (R() - 0.5) * 0.9; var st = 14 + R() * 22; x += Math.cos(a) * st; yy += Math.sin(a) * st; c.lineTo(x, yy); }
        c.stroke();
      }
      dt.hasAlpha = true; dt.update();
      var gm = new B.StandardMaterial('zone-ground-m', scene); gm.diffuseTexture = dt; gm.useAlphaFromDiffuseTexture = true; gm.specularColor = C3.Black(); gm.emissiveColor = new C3(0.12, 0.08, 0.2); gm.zOffset = -3;
      var ground = MB.CreateGround('zone-ground', { width: Z.r * 2.6, height: Z.r * 2.6, subdivisions: 24 }, scene);
      var pos = ground.getVerticesData(B.VertexBuffer.PositionKind);
      for (var k = 0; k < pos.length; k += 3) pos[k + 1] = gy(Z.x + pos[k], Z.z + pos[k + 2]) - y0 + 0.05;
      ground.updateVerticesData(B.VertexBuffer.PositionKind, pos);
      ground.position.set(Z.x, y0, Z.z); ground.material = gm; ground.isPickable = false; ground.parent = root;
      // 안개 벽: 아래는 짙고 위로 갈수록 옅은 보랏빛 회색 원통 — 밝은 섬에서 봐도 '여기부터 우중충'이 읽힌다
      var ht = new B.DynamicTexture('zone-haze', { width: 8, height: 128 }, scene, false), hc = ht.getContext(), hg = hc.createLinearGradient(0, 0, 0, 128);
      hg.addColorStop(0, 'rgba(120,104,150,0)'); hg.addColorStop(0.55, 'rgba(112,96,140,0.22)'); hg.addColorStop(1, 'rgba(84,70,112,0.55)');
      hc.fillStyle = hg; hc.fillRect(0, 0, 8, 128); ht.hasAlpha = true; ht.update();
      var hm = new B.StandardMaterial('zone-haze-m', scene); hm.diffuseTexture = ht; hm.useAlphaFromDiffuseTexture = true; hm.emissiveColor = new C3(0.42, 0.36, 0.55); hm.disableLighting = true; hm.backFaceCulling = false;
      var hazes = [0, 1, 2].map(function (n) {
        var h = MB.CreateCylinder('zone-haze', { diameter: Z.r * 2 * (1.02 - n * 0.18), height: 7 + n, tessellation: 48, cap: B.Mesh.NO_CAP }, scene);
        h.position.set(Z.x, y0 + (7 + n) / 2 - 0.2, Z.z); h.material = hm; h.isPickable = false; h.parent = root; return h;
      });
      // 먹구름: 납작한 회보라 덩어리들이 머리 위에서 천천히 돈다
      var cloudN = new B.TransformNode('zone-clouds', scene); cloudN.position.set(Z.x, y0 + 15, Z.z); cloudN.parent = root;
      for (var ci = 0; ci < 14; ci++) {
        var ca = ci / 14 * Math.PI * 2 + R(), cr = 2 + R() * (Z.r - 2), cs = 4 + R() * 4;
        var cl = MB.CreateSphere('zone-cloud', { diameter: 1, segments: 8 }, scene);
        cl.scaling.set(cs * 1.5, cs * 0.45, cs); cl.position.set(Math.cos(ca) * cr, R() * 2.2, Math.sin(ca) * cr);
        cl.material = mat(ci % 3 ? '#5a5070' : '#6d6286', 0.18, 0.9); cl.isPickable = false; cl.parent = cloudN;
      }
      // 시든 나무: 기울어진 잿빛 줄기 + 축 처진 회보라 잎
      var trees = [];
      for (var ti = 0; ti < 7; ti++) {
        var ta = ti / 7 * Math.PI * 2 + 0.4, tr = Z.r * (0.62 + R() * 0.3), tx = Z.x + Math.cos(ta) * tr, tz = Z.z + Math.sin(ta) * tr;
        if (Math.abs(Math.atan2(Math.cos(ta), Math.sin(ta)) - fyaw) < 0.7) continue;        // 터널 앞길은 비운다
        var tn = new B.TransformNode('zone-tree', scene); tn.position.set(tx, gy(tx, tz), tz); tn.rotation.set((R() - 0.5) * 0.35, R() * 6, (R() - 0.5) * 0.35); tn.parent = root;
        var trunk = MB.CreateCylinder('zt', { diameterTop: 0.25, diameterBottom: 0.55, height: 3.2, tessellation: 7 }, scene); trunk.position.y = 1.6; trunk.material = mat('#5e5560', 0.05); trunk.parent = tn;
        var br = MB.CreateCylinder('ztb', { diameterTop: 0.08, diameterBottom: 0.2, height: 1.6, tessellation: 5 }, scene); br.position.set(0.5, 2.6, 0); br.rotation.z = -0.9; br.material = trunk.material; br.parent = tn;
        for (var lf = 0; lf < 3; lf++) { var leaf = MB.CreateSphere('ztl', { diameter: 1.3 + R() * 0.6, segments: 6 }, scene); leaf.scaling.y = 0.55; leaf.position.set((R() - 0.5) * 1.4, 3.1 - lf * 0.25, (R() - 0.5) * 1.4); leaf.material = mat(lf % 2 ? '#7a6f8a' : '#8b8296', 0.05); leaf.parent = tn; }
        tn.getChildMeshes().forEach(function (m) { m.isPickable = false; });
        W().addObstacle({ x: tx, z: tz, r: 0.6 });
        trees.push(tn);
      }
      // 끊긴 레일: 롤러코스터 쪽에서 터널로 들어오던 나무 레일이 부서져 흩어졌다(빨간 레일 두 줄 + 나무 침목)
      var railN = new B.TransformNode('zone-rails', scene); railN.parent = root;
      for (var ri = 0; ri < 6; ri++) {
        var dd = 4 + ri * 2.2, side = (ri % 2 ? 1 : -1) * (0.4 + R() * 1.6);
        var rx = Z.x + Z.face[0] * dd + -Z.face[1] * side * 0.4, rz = Z.z + Z.face[1] * dd + Z.face[0] * side * 0.4;
        var seg = new B.TransformNode('zone-rail', scene); seg.position.set(rx, gy(rx, rz) + 0.15, rz); seg.rotation.set((R() - 0.5) * 0.5, fyaw + (R() - 0.5) * 0.9, (R() - 0.5) * 0.6); seg.parent = railN;
        [-0.55, 0.55].forEach(function (lx, li) { if (ri > 3 && li && R() < 0.6) return; var rl = MB.CreateBox('zrl', { width: 0.16, height: 0.18, depth: 2.2 }, scene); rl.position.x = lx; rl.material = mat('#c45a66', 0.08); rl.parent = seg; });
        for (var tie = -1; tie <= 1; tie++) { var t = MB.CreateBox('zrt', { width: 1.6, height: 0.12, depth: 0.28 }, scene); t.position.set((R() - 0.5) * 0.2, -0.12, tie * 0.7); t.rotation.y = (R() - 0.5) * 0.4; t.material = mat('#7a5a44', 0.04); t.parent = seg; }
        seg.getChildMeshes().forEach(function (m) { m.isPickable = false; });
      }
      // 나무 터널 입구 = 보스 포털. 나무 트러스 아치(우든 코스터와 같은 결) 안에서 소용돌이가 돈다
      var tun = new B.TransformNode('wood-tunnel', scene); tun.position.set(Z.x, y0, Z.z); tun.rotation.y = fyaw; tun.parent = root;
      var wood = mat('#8a6a52', 0.05), woodD = mat('#5e4636', 0.04);
      for (var ai = 0; ai < 4; ai++) {
        // 세운 고리의 아래쪽은 땅에 묻혀 아치가 된다
        var arch = MB.CreateTorus('zarch', { diameter: 6.6, thickness: 0.55, tessellation: 32 }, scene);
        arch.rotation.x = Math.PI / 2; arch.position.set(0, 1.2, -ai * 1.5); arch.material = ai ? woodD : wood; arch.parent = tun;
      }
      [-1, 1].forEach(function (sd) {
        var wall = MB.CreateBox('zwall', { width: 0.3, height: 2.6, depth: 4.8 }, scene); wall.position.set(sd * 3.15, 1.3, -2.3); wall.material = woodD; wall.parent = tun;
        for (var sl = 0; sl < 3; sl++) { var brace = MB.CreateBox('zbr', { width: 0.18, height: 3.4, depth: 0.18 }, scene); brace.position.set(sd * 3.25, 1.5, -sl * 1.5); brace.rotation.x = 0.55 * (sl % 2 ? 1 : -1); brace.material = wood; brace.parent = tun; }
      });
      for (var pa = 0.35; pa < Math.PI - 0.3; pa += 0.32) {   // 지붕 널: 아치 위를 길게 덮는 나무판
        var plank = MB.CreateBox('zplank', { width: 0.7, height: 0.16, depth: 5.0 }, scene); plank.position.set(Math.cos(pa) * 3.35, 1.2 + Math.sin(pa) * 3.35, -2.3); plank.rotation.z = pa - Math.PI / 2; plank.material = pa > 1.2 && pa < 1.9 ? woodD : wood; plank.parent = tun;
      }
      var dark = MB.CreateDisc('zdark', { radius: 3.1, tessellation: 40 }, scene); dark.position.set(0, 1.2, -4.4); dark.material = mat('#1a1226', 0, 1, 'flat'); dark.parent = tun;
      // 소용돌이 (파스텔인데 으스스하게: 분홍 · 보라 · 하늘 팔이 검은 가운데로 빨려 든다)
      var sw = new B.DynamicTexture('zone-swirl', { width: 512, height: 512 }, scene, true), sc = sw.getContext();
      sc.fillStyle = '#140d22'; sc.fillRect(0, 0, 512, 512);
      var cols = ['#ff8fc8', '#a98bff', '#7fd8ff', '#c9a7ff'];
      for (var arm = 0; arm < 8; arm++) {
        sc.strokeStyle = cols[arm % 4]; sc.globalAlpha = 0.85; sc.lineWidth = 16;
        sc.beginPath();
        for (var u = 0; u <= 1.0001; u += 0.02) { var ang = arm / 8 * Math.PI * 2 + u * 5.2, rr = 18 + u * 236; var px = 256 + Math.cos(ang) * rr, py = 256 + Math.sin(ang) * rr; if (u === 0) sc.moveTo(px, py); else sc.lineTo(px, py); }
        sc.stroke();
      }
      sc.globalAlpha = 1; var core = sc.createRadialGradient(256, 256, 0, 256, 256, 120); core.addColorStop(0, 'rgba(10,4,18,1)'); core.addColorStop(1, 'rgba(10,4,18,0)'); sc.fillStyle = core; sc.fillRect(0, 0, 512, 512);
      sw.update();
      var swm = new B.StandardMaterial('zone-swirl-m', scene); swm.emissiveTexture = sw; swm.diffuseColor = C3.Black(); swm.specularColor = C3.Black(); swm.disableLighting = true; swm.backFaceCulling = false;
      glow(swm, 0.55);
      var swirl = MB.CreateDisc('zone-swirl', { radius: 2.9, tessellation: 48 }, scene); swirl.position.set(0, 1.2, -0.6); swirl.material = swm; swirl.parent = tun;
      // 소용돌이 속에 흐릿하게 보이는 롤롤이 실루엣 (둥근 코스터 차 몸 · 바퀴 · 빛나는 두 눈)
      var st2 = new B.DynamicTexture('zone-sil', { width: 256, height: 256 }, scene, true), s2 = st2.getContext();
      s2.clearRect(0, 0, 256, 256); s2.fillStyle = 'rgba(8,2,14,0.85)';
      s2.beginPath(); s2.ellipse(128, 132, 92, 62, 0, 0, Math.PI * 2); s2.fill();
      s2.fillRect(52, 150, 152, 36); [70, 128, 186].forEach(function (wx) { s2.beginPath(); s2.arc(wx, 192, 20, 0, Math.PI * 2); s2.fill(); });
      s2.beginPath(); s2.moveTo(96, 74); s2.quadraticCurveTo(128, 18, 168, 70); s2.lineWidth = 9; s2.strokeStyle = 'rgba(8,2,14,0.85)'; s2.stroke();
      s2.fillStyle = '#ff6fa8'; [[100, 122], [156, 122]].forEach(function (e) { s2.beginPath(); s2.ellipse(e[0], e[1], 13, 17, 0, 0, Math.PI * 2); s2.fill(); });
      st2.hasAlpha = true; st2.update();
      var silm = new B.StandardMaterial('zone-sil-m', scene); silm.diffuseTexture = st2; silm.useAlphaFromDiffuseTexture = true; silm.emissiveTexture = st2; silm.disableLighting = true; silm.backFaceCulling = false; silm.alpha = 0.55;
      var sil = MB.CreatePlane('zone-sil', { size: 3.0 }, scene); sil.position.set(0, 1.75, -0.55); sil.rotation.y = Math.PI; sil.material = silm; sil.parent = tun;
      var swirlFront = swirl.clone('zone-swirl-front'); swirlFront.parent = tun; swirlFront.position.z = -0.5; swirlFront.material = swm.clone('zone-swirl-front-m'); swirlFront.material.alpha = 0.35; glow(swirlFront.material, 0.3);
      tun.getChildMeshes().forEach(function (m) { m.isPickable = false; });
      // 떠도는 깨진 조각(작은 이상 현상과 같은 결) · 반짝이는 고장 입자
      var shards = [];
      for (var si = 0; si < 10; si++) { var sh = MB.CreateBox('zshard', { size: 0.35 + R() * 0.3 }, scene); sh.material = glow(mat(cols[si % 4], 0.8, 1, 'flat'), 0.6); sh.isPickable = false; sh.parent = root; shards.push({ m: sh, a: R() * 6.28, r: 2 + R() * 6, h: 1 + R() * 4, sp: 0.2 + R() * 0.4 }); }
      var ptex = new B.DynamicTexture('zone-pt', { width: 16, height: 16 }, scene, false), pc = ptex.getContext(); pc.fillStyle = '#fff'; pc.fillRect(3, 3, 10, 10); ptex.hasAlpha = true; ptex.update();
      var ps = new B.ParticleSystem('zone-glitch', 400, scene);
      ps.particleTexture = ptex; ps.emitter = new V3(Z.x, y0 + 0.5, Z.z); ps.minEmitBox = new V3(-Z.r, 0, -Z.r); ps.maxEmitBox = new V3(Z.r, 2, Z.r);
      ps.direction1 = new V3(-0.3, 0.6, -0.3); ps.direction2 = new V3(0.3, 1.4, 0.3); ps.minEmitPower = 0.4; ps.maxEmitPower = 1.2;
      ps.minLifeTime = 1.2; ps.maxLifeTime = 3; ps.minSize = 0.08; ps.maxSize = 0.24; ps.emitRate = 70;
      ps.color1 = new B.Color4(0.75, 0.55, 1, 0.9); ps.color2 = new B.Color4(0.5, 0.85, 1, 0.8); ps.colorDead = new B.Color4(0.3, 0.2, 0.5, 0);
      ps.blendMode = B.ParticleSystem.BLENDMODE_ADD; ps.start();
      // 보랏빛 등 (구역 안만 물들게 닿는 거리를 짧게)
      var lamp = new B.PointLight('zone-light', new V3(Z.x + Z.face[0] * 2, y0 + 5, Z.z + Z.face[1] * 2), scene); lamp.diffuse = C3.FromHexString('#b48cff'); lamp.specular = C3.Black(); lamp.intensity = 0.9; lamp.range = Z.r * 1.6;
      // 핫스폿(터널 입구 앞) · 장애물(터널 몸)
      var hx = Z.x + Z.face[0] * 4.2, hz = Z.z + Z.face[1] * 4.2;
      W().addHotspot({ id: 'boss-portal', x: hx, z: hz, r: 3.6, y: 4.6, label: '보스 포털 · 토벌 입장' });
      W().addObstacle({ x: Z.x - Z.face[0] * 1.6, z: Z.z - Z.face[1] * 1.6, r: 3.3 });
      zone = { root: root, swirl: swirl, swirlFront: swirlFront, sil: sil, cloudN: cloudN, shards: shards, lamp: lamp, hazes: hazes, y0: y0, t: 0, flash: 0, hx: hx, hz: hz };
    }
    // 구역에 들어가면 섬 전체 안개 · 하늘빛도 보랏빛 회색으로 (나오면 원래대로)
    var base = null;
    function zoneMood(dt) {
      if (!zone) return;
      var hemi = scene.getLightByName('hemi'), sun = scene.getLightByName('sun');
      if (!base) base = { fog: scene.fogColor.clone(), dens: scene.fogDensity, hemi: hemi ? hemi.intensity : 1, sun: sun ? sun.intensity : 1 };
      var c = scene.activeCamera && scene.activeCamera.target ? scene.activeCamera.target : W().playerPos();
      var d = Math.hypot(c.x - ZONE.x, c.z - ZONE.z), k = clamp((ZONE.r + 14 - d) / 16, 0, 1);
      k = k * k * (3 - 2 * k);
      C3.LerpToRef(base.fog, C3.FromHexString('#6a5d80'), k * 0.85, scene.fogColor);
      scene.fogDensity = base.dens + k * 0.011;
      if (hemi) hemi.intensity = base.hemi * (1 - 0.32 * k);
      if (sun) sun.intensity = base.sun * (1 - 0.45 * k);
      zone.t += dt;
      zone.swirl.rotation.z -= dt * 1.6; zone.swirlFront.rotation.z -= dt * 2.4;
      zone.sil.material.alpha = 0.5 + 0.3 * (0.5 + 0.5 * Math.sin(zone.t * 1.3));
      zone.cloudN.rotation.y += dt * 0.05;
      zone.shards.forEach(function (s) { s.a += dt * s.sp; s.m.position.set(ZONE.x + Math.cos(s.a) * s.r, zone.y0 + s.h + Math.sin(zone.t * 2 + s.r) * 0.4, ZONE.z + Math.sin(s.a) * s.r); s.m.rotation.x += dt; s.m.rotation.y += dt * 1.3; s.m.isVisible = Math.sin(zone.t * 7 + s.r * 3) > -0.7; });
      zone.flash = Math.max(0, zone.flash - dt * 2.5); if (Math.random() < dt * 0.25) zone.flash = 1;   // 가끔 먹구름 속 보랏빛 번쩍
      zone.lamp.intensity = 0.9 + zone.flash * 1.4;
    }

    /* ───────── 작은 이상 현상 (깨진 빛 덩어리) — 분수 광장 둘레 ───────── */
    var MOBC = ['#b48cff', '#7fe0ff', '#ff9fd0'], mobs = [], mobR = rnd(9);
    function mobSpot() {
      for (var i = 0; i < 60; i++) {
        var a = mobR() * Math.PI * 2, d = 7 + mobR() * 11, x = Math.cos(a) * d, z = -6 + Math.sin(a) * d;
        var w = W().walkable(x, z); if (Math.hypot(w.x - x, w.z - z) > 0.05) continue;
        return { x: x, z: z };
      }
      return { x: 8, z: -8 };
    }
    function makeMob(i) {
      var c = MOBC[i % MOBC.length], root = new B.TransformNode('mob', scene);
      var body = MB.CreateSphere('mb', { diameter: 0.95, segments: 14 }, scene); body.parent = root; body.material = mat(c, 0.55, 0.92);
      var core = MB.CreateSphere('mcore', { diameter: 0.5, segments: 10 }, scene); core.parent = root; core.material = mat('#ffffff', 0.9, 0.8, 'flat');
      [-0.16, 0.16].forEach(function (sx) { var e = MB.CreateSphere('me', { diameter: 0.15, segments: 6 }, scene); e.parent = root; e.position.set(sx, 0.08, 0.42); e.scaling.y = 1.4; e.material = mat('#2f2340', 0, 1, 'flat'); });
      var bits = [0, 1, 2].map(function (k) { var bb = MB.CreateBox('mbit', { size: 0.18 }, scene); bb.parent = root; bb.material = mat(MOBC[(i + k + 1) % MOBC.length], 0.8, 1, 'flat'); return bb; });
      root.getChildMeshes().forEach(function (m) { m.isPickable = false; });
      root.scaling.setAll(1.35);
      var sp = mobSpot();
      return { root: root, body: body, bits: bits, x: sp.x, z: sp.z, hp: 2, maxHp: 2, dead: 0, t: mobR() * 10, vx: 0, vz: 0, flash: 0, glitch: 0, color: c, uid: i };
    }

    /* ───────── 파편 · 글자 튀기 ───────── */
    var parts = [], pops = [];
    function burst(x, y, z, hex, n, power) {
      var m = mat(hex, 0.6, 1, 'flat');
      for (var i = 0; i < n; i++) {
        var b = MB.CreateSphere('pt', { diameter: 0.12 + Math.random() * 0.16, segments: 4 }, scene); b.material = m; b.position.set(x, y, z); b.isPickable = false;
        var a = Math.random() * Math.PI * 2, sp = (0.6 + Math.random()) * (power || 1);
        parts.push({ m: b, v: new V3(Math.cos(a) * sp * 3, (1.5 + Math.random() * 3) * (power || 1), Math.sin(a) * sp * 3), life: 0.6 + Math.random() * 0.5, y0: y - 0.8 });
      }
    }
    /* ───────── 사파리 점검대 (사파리 문 앞 작은 안내대) ─────────
       섬의 사파리에는 점검대 의자가 없다(문 = 'safari-gate', 관람차 3단계 뒤에 열림) → 문 앞 광장 쪽에 작은 안내대 하나를 세운다.
       사파리 = 섬 지도 28행 "기린 · 코끼리 · 얼룩말 · 사자 · 플라밍고가 사는 사파리" */
    function buildSafariStand() {
      var g = hot('safari-gate'); if (!g) return;
      var px = -7, pz = -9, dx = px - g.x, dz = pz - g.z, dl = Math.hypot(dx, dz) || 1;   // 광장(wp-plaza) 쪽으로 3m
      var x = g.x + dx / dl * 3, z = g.z + dz / dl * 3, y = gy(x, z), yaw = Math.atan2(dx, dz);
      var root = new B.TransformNode('safari-stand', scene); root.position.set(x, y, z); root.rotation.y = yaw;
      var post = MB.CreateCylinder('ss-post', { diameter: 0.22, height: 1.5, tessellation: 10 }, scene); post.position.y = 0.75; post.material = mat('#c9a77a', 0.05); post.parent = root;
      var top = MB.CreateBox('ss-top', { width: 1.5, height: 0.9, depth: 0.22 }, scene); top.position.y = 1.75; top.rotation.x = 0.18; top.material = mat('#5fbf7f', 0.12); top.parent = root;
      var rim = MB.CreateBox('ss-rim', { width: 1.62, height: 1.02, depth: 0.16 }, scene); rim.position.set(0, 1.75, -0.04); rim.rotation.x = 0.18; rim.material = mat('#ffffff', 0.2); rim.parent = root;
      [-0.32, 0.32].forEach(function (sx) { var paw = MB.CreateSphere('ss-paw', { diameter: 0.26, segments: 8 }, scene); paw.position.set(sx, 1.82, 0.14); paw.scaling.z = 0.3; paw.material = mat('#fff4dc', 0.4); paw.parent = root; });
      root.getChildMeshes().forEach(function (m) { m.isPickable = false; });
      W().addObstacle({ x: x, z: z, r: 0.5 });
      W().addHotspot({ id: 'safari-stand', x: x - Math.sin(yaw) * -1.4, z: z - Math.cos(yaw) * -1.4, r: 2.2, y: 2.6, label: '사파리 점검대' });
    }

    /* ───────── 다음에 갈 곳 표시 (영균 12/6 "열렸으면 맵에 크게 좀 표시를") ─────────
       떠 있는 핀(통통 튀며 돎) + 빛기둥 + 바닥 고리 + 이름표(글자는 화면 글자 — 멀리서도 또렷하게). 쿼터뷰 카메라가 44m 뒤라 핀 · 기둥을 크게 둔다 */
    var beacon = null, target = null;
    function buildBeacon() {
      var root = new B.TransformNode('goal-beacon', scene);
      var gold = glow(mat('#ffcf4a', 0.9, 1, 'flat'), 1.2), white = mat('#ffffff', 1, 1, 'flat');
      var pin = new B.TransformNode('goal-pin', scene); pin.parent = root;
      var up = MB.CreateCylinder('goal-pin-a', { diameterTop: 2.6, diameterBottom: 0, height: 2.4, tessellation: 4 }, scene); up.parent = pin; up.position.y = 1.2; up.material = gold;
      var cap = MB.CreateCylinder('goal-pin-b', { diameterTop: 0, diameterBottom: 2.6, height: 1.1, tessellation: 4 }, scene); cap.parent = pin; cap.position.y = 2.95; cap.material = gold;
      var dot = MB.CreateSphere('goal-pin-c', { diameter: 0.9, segments: 10 }, scene); dot.parent = pin; dot.position.y = 2.5; dot.material = white;
      var beam = MB.CreateCylinder('goal-beam', { diameterTop: 1.2, diameterBottom: 2.2, height: 14, tessellation: 24, cap: B.Mesh.NO_CAP }, scene);
      beam.parent = root; beam.position.y = 7; var bm = mat('#ffe38a', 1, 0.28, 'flat'); bm.disableDepthWrite = true; beam.material = bm;
      var ring = MB.CreateTorus('goal-ring', { diameter: 4.2, thickness: 0.28, tessellation: 40 }, scene); ring.parent = root; ring.position.y = 0.12; ring.material = gold;
      root.getChildMeshes().forEach(function (m) { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; });
      var tag = document.createElement('div'); tag.className = 'di-goal'; tag.setAttribute('data-goal-tag', ''); tag.hidden = true; popLayer.appendChild(tag);
      root.setEnabled(false);
      beacon = { root: root, pin: pin, ring: ring, beam: beam, tag: tag, t: 0 };
    }
    function beaconTick(dt) {
      if (!beacon) return;
      var on = !!target && isReady; beacon.root.setEnabled(on); beacon.tag.hidden = !on;
      if (!on) return;
      beacon.t += dt; var y0 = gy(target.x, target.z), bob = Math.sin(beacon.t * 3) * 0.45;
      beacon.root.position.set(target.x, y0, target.z);
      beacon.pin.position.y = 6.2 + bob; beacon.pin.rotation.y += dt * 1.6;
      var k = (beacon.t * 0.8) % 1; beacon.ring.scaling.setAll(1 + k * 1.2); beacon.ring.visibility = 1 - k;
      var s = project(new V3(target.x, y0 + 11.2 + bob, target.z));   // 이름표는 핀(6.2 ~ 9.7m) 위로 — 핀이 가려지지 않게
      beacon.tag.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px) translate(-50%, -100%)';
      beacon.tag.style.visibility = s.ok ? '' : 'hidden';
    }
    function setTarget(t) {
      target = t && isFinite(t.x) && isFinite(t.z) ? { x: t.x, z: t.z, label: t.label || '', color: t.color || '#ffb627' } : null;
      if (beacon) { beacon.tag.textContent = target ? target.label : ''; beacon.tag.style.setProperty('--gc', target ? target.color : '#ffb627'); }
    }

    function project(v) {
      var eng = scene.getEngine(), cam = scene.activeCamera, w = eng.getRenderWidth(), h = eng.getRenderHeight();
      var p = V3.Project(v, B.Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(w, h)), k = canvas.clientWidth / w;
      return { x: p.x * k, y: p.y * k, ok: p.z > 0 && p.z < 1 };
    }
    function popAt(v, text, cls) { var d = document.createElement('div'); d.className = 'hub-pop ' + (cls || ''); d.textContent = text; popLayer.appendChild(d); pops.push({ el: d, p: v.clone(), t: 0 }); }

    /* ───────── 맞히기 ───────── */
    function hitMobs(test, dmg, by, kx, kz) {
      var n = 0;
      mobs.forEach(function (mb) {
        if (mb.dead || !test(mb.x, mb.z)) return;
        mb.hp -= dmg; mb.flash = 0.12; n++;
        var dx = mb.x - kx, dz = mb.z - kz, dl = Math.hypot(dx, dz) || 1; mb.vx += dx / dl * 5; mb.vz += dz / dl * 5;
        var yy = gy(mb.x, mb.z);
        popAt(new V3(mb.x, yy + 1.8, mb.z), mb.hp <= 0 ? '퐁!' : '탁!', mb.hp <= 0 ? 'gold' : '');
        if (mb.hp <= 0) {
          mb.dead = 4; mb.root.setEnabled(false);
          burst(mb.x, yy + 0.9, mb.z, mb.color, 16, 1.1); burst(mb.x, yy + 0.9, mb.z, '#ffffff', 8, 0.8);
          if (o.fx && o.fx.ring) try { o.fx.ring(scene, new V3(mb.x, yy + 0.2, mb.z), { size: 3, color: mb.color, dur: 0.4 }); } catch (e) { /* */ }
          if (o.onMobPop) o.onMobPop({ x: mb.x, z: mb.z, by: by });
        }
      });
      return n;
    }
    function segDist(px, pz, ax, az, bx, bz) { var vx = bx - ax, vz = bz - az, L = vx * vx + vz * vz || 1, t = clamp(((px - ax) * vx + (pz - az) * vz) / L, 0, 1); return Math.hypot(px - (ax + vx * t), pz - (az + vz * t)); }
    // 사거리 · 겨눈 자리 · 돌진 · 구르기 숫자는 토벌과 같은 곳(skills.js: LIST · BASIC · MOVE · aimAt) 하나에서 읽는다
    var SK = DL.Skills, MV = SK.MOVE;
    function skillInfo(id) { return SK.get(id); }
    // 단축키 칸: 쓰는 쪽(시연 모델)이 주는 것을 매번 읽는다. 조작에는 키마다 읽어 오는 물체 하나를 준다(모델이 새로 바뀌어도 따라가게)
    var ownLoad = Object.assign({}, SK.DEFAULT_LOADOUT);
    function loadout() { return (o.loadout && o.loadout()) || ownLoad; }
    var keys = {};
    SK.SLOTS.forEach(function (code) { Object.defineProperty(keys, code, { enumerable: true, get: function () { return loadout()[code]; } }); });
    function aimFor(ent, id, to) {
      var tgt = to || (ent.me ? aim : null), face = ent.yaw || 0;
      var a = tgt ? SK.aimAt(id, ent.x, ent.z, face, tgt.x, tgt.z) : SK.aimAt(id, ent.x, ent.z, face, ent.x + Math.sin(face) * 99, ent.z + Math.cos(face) * 99);
      var tide = SK.kind(id) === 'tide', end = tide ? a.full : a;   // 해일(같은 모양 계열 스킬도)은 늘 사거리 끝까지(토벌과 같다)
      return { x: end.x, z: end.z, dx: a.dx, dz: a.dz, d: tide ? (SK.get(id) || {}).range : a.d };
    }
    function cast(id, tier, co) {
      co = co || {};
      var ent = co.by || meEnt(), t = aimFor(ent, id, co.to), hitDone = false, y = gy(ent.x, ent.z);
      var from = new V3(ent.x, y + 0.9, ent.z), to = new V3(t.x, gy(t.x, t.z) + 0.9, t.z);
      if (ent.me) W().player.face(Math.atan2(t.dx, t.dz));
      var tierK = 1 + (tier - 1) * 0.3, S = skillInfo(id), K = SK.kind(id);   // 맞는 모양은 kind 로(계열 스킬 = 같은 모양 물 스킬)
      function doHit() {
        if (hitDone || co.noHit) return; hitDone = true;
        var dmg = K === 'tide' || K === 'bubble' || K === 'whirl' ? 2 : 1, test;
        if (K === 'dash') test = function (x, z) { return segDist(x, z, from.x, from.z, to.x, to.z) < ((S && S.width) || 2.4) * 0.7 * tierK; };
        else if (K === 'bubble' || K === 'whirl') test = function (x, z) { return Math.hypot(x - to.x, z - to.z) < ((S && S.radius) || 2.8) * tierK; };
        else test = function (x, z) { return segDist(x, z, from.x, from.z, to.x, to.z) < ((S && S.width) || 7) * 0.5; };
        hitMobs(test, dmg, ent.me ? 'me' : 'bot', K === 'whirl' ? to.x : ent.x, K === 'whirl' ? to.z : ent.z);
      }
      var res = { duration: 0.5 };
      try { res = (o.fx && o.fx.cast(scene, { id: id, tier: tier, from: from, to: to, color: o.skillColor ? o.skillColor(id) : undefined, scale: ent.me ? 1 : 0.8, noLens: !ent.me, onHit: function () { doHit(); } })) || res; }
      catch (e) { console.warn('[IslandRaid] 스킬 이펙트', e); }
      var dur = Math.max(0.2, +res.duration || 0.5);
      setTimeout(doHit, Math.min(dur, 1.2) * 1000 + 60);               // 이펙트가 onHit 을 안 불러도 맞는다
      if (K === 'dash' && ent.me && !co.noMove) W().player.dash(t.dx, t.dz, t.d, S.impact * 1000, function (k) { return SK.moveEase('dash', k); });
      return dur;
    }
    // 기본 공격(물총): 섬도 토벌과 같은 물총 — 대상(또는 겨눈 쪽)으로 쏜다
    function attack(target) {
      var me = meEnt(), to = target || aim, tp = to ? { x: to.x, z: to.z } : { x: me.x + Math.sin(me.yaw) * 6, z: me.z + Math.cos(me.yaw) * 6 };
      var dx = tp.x - me.x, dz = tp.z - me.z, d = Math.hypot(dx, dz) || 1, y = gy(me.x, me.z);
      W().player.face(Math.atan2(dx, dz));
      var from = new V3(me.x, y + 0.9, me.z), end = new V3(me.x + dx / d * Math.min(d, SK.BASIC.range), gy(tp.x, tp.z) + 0.9, me.z + dz / d * Math.min(d, SK.BASIC.range));
      try { if (o.fx) o.fx.cast(scene, { id: 'basic', tier: 1, from: from, to: end, color: o.skillColor ? o.skillColor('basic') : '#9fe3ff', scale: 1, noLens: true }); } catch (e) { /* */ }
      var n = 0;
      setTimeout(function () { n = hitMobs(function (x, z) { return segDist(x, z, from.x, from.z, end.x, end.z) < 1.1; }, 1, 'me', me.x, me.z); }, 120);
      return true;
    }

    /* ───────── 나 · 봇 ───────── */
    function meEnt() { var p = W().playerPos(); return { me: true, x: p.x, z: p.z, yaw: p.yaw || 0 }; }
    var bots = [], botR = rnd(5);
    function botSpot() { for (var i = 0; i < 40; i++) { var a = botR() * Math.PI * 2, d = 5 + botR() * 15, x = Math.cos(a) * d, z = -4 + Math.sin(a) * d, w = W().walkable(x, z); if (Math.hypot(w.x - x, w.z - z) < 0.05) return { x: x, z: z }; } return { x: 4, z: -12 }; }
    function botCast() {
      if (!bots.length) return;
      var b = bots[Math.floor(Math.random() * bots.length)], p = W().bots.pos(b.id); if (!p) return;
      var me = meEnt(); if (Math.hypot(p.x - me.x, p.z - me.z) > 30) return;
      // 물 넷 + 비 넷(산성비 오락기에서 여는 스킬 — 남이 쓰는 걸 보고 '저건 어디서?' 하게, 기획/32)
      var ids = ['dash', 'bubble', 'whirl', 'tide', 'rain-dash', 'rain-bubble', 'rain-whirl', 'rain-tide'], k = Math.floor(Math.random() * ids.length), id = ids[k];
      var a = p.yaw || 0, to = { x: p.x + Math.sin(a) * 6, z: p.z + Math.cos(a) * 6 };
      cast(id, 3, { by: { x: p.x, z: p.z, yaw: a }, to: to, noHit: true });
      if (Math.random() < 0.6) W().bots.say(b.id, ['물살 돌진 최고 단계~', '물방울 폭탄 크기 봐!', '만렙 소용돌이 봐 봐!', '해일 Lv10 찍었다!', '소나기 돌진~', '빗방울 폭탄 봐!', '비구름 회오리!', '장대비 쏟아진다!'][k], 2400);
    }

    /* ───────── 장면이 준비된 뒤 ───────── */
    function build() {
      scene = W().scene();
      buildZone();
      for (var i = 0; i < 7; i++) mobs.push(makeMob(i));
      (o.bots || []).forEach(function (b, i) {
        var sp = botSpot(), id = 'isl-bot-' + i;
        W().bots.spawn({ id: id, name: b.name + ' Lv' + b.level, color: b.color, x: sp.x, z: sp.z });
        bots.push({ id: id, wait: 1 + botR() * 3, b: b });
      });
      buildSafariStand();
      // 오락기 · 점검대 앞 사람들 · 롤롤이 헬멧 · 보스 하늘(island-life.js) — 터널 롤롤이가 고개를 내밀면 먹구름이 번쩍
      life = DL.IslandLife ? DL.IslandLife.build({ scene: scene, W: W(), gy: gy, zone: ZONE, flash: function () { return zone ? zone.flash : 0; }, onPeek: function () { if (zone) zone.flash = 1; } }) : null;
      var sp = hot('sign'), cs = hot('coaster-seat-code') || hot('coaster-seat-circuit'), gt = hot('boss-portal'), pt = hot('island-portal');
      function stand(id, label) { var h = hot(id); return h && { x: h.x, z: h.z, nx: h.x, nz: h.z, r: h.r, label: label }; }
      api.places = {
        spawn: { x: W().playerPos().x, z: W().playerPos().z },
        sign: sp && { x: sp.x, z: sp.z, nx: sp.x, nz: sp.z, r: sp.r, label: '전광판' },
        coaster: cs && { x: cs.x, z: cs.z, nx: cs.x, nz: cs.z, r: cs.r, label: '롤러코스터 점검대' },
        gate: gt && { x: gt.x, z: gt.z, nx: gt.x, nz: gt.z, r: gt.r, label: '보스 포털' },
        portal: pt && { x: pt.x, z: pt.z, nx: pt.x, nz: pt.z, r: pt.r, label: '마이룸 포털' },
        zone: { x: ZONE.x, z: ZONE.z, r: ZONE.r },
        arcade: life ? life.place : null,   // 광장 산성비 오락기(앞 핫스폿 자리)
        // 다른 기구 점검대(계열 스킬을 여는 곳) — 이름은 회사 섬 지도 이름 + '점검대'(자료/도로랜드-섬-지도-2026-10-19.md 28 · 29 · 31행, 전광판 = 웹툰 171행)
        rides: {
          wheel: stand('wheel-seat-code', '관람차 점검대'), harmonia: stand('harmonia-seat-code', '하모니아 점검대'),
          board: stand('sign-seat-code', '전광판 점검대'), safari: stand('safari-stand', '사파리 점검대')
        }
      };
      buildBeacon();
      DL.on('world:use', function (p) { var id = p && HOT_MAP[p.id]; if (id && o.onUse) o.onUse(id); });
      ctl = DL.MobaControls.attach({
        canvas: canvas, scene: scene,
        player: function () { var p = W().playerPos(); return { x: p.x, z: p.z, y: p.y, face: p.yaw }; },
        enabled: function () { return isReady && inputOn && !paused && (!o.enabled || o.enabled()) && !bigMapOpen(); },
        enemyAt: function (x, z) { var best = null, bd = 1.5; mobs.forEach(function (m) { if (m.dead) return; var d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; best = m; } }); return best; },
        enemyPos: function (m) { return m.dead ? null : { x: m.x, z: m.z }; },
        attackRange: SK.BASIC.range - 1.2,               // 토벌의 정령과 같은 사거리(raid-3d.js attackRange)
        onMove: function (x, z, info) {
          aim = null;
          if (castLocked()) { pendMove = { x: x, z: z, info: info }; return; }   // 스킬을 쓴 뒤 굳는 동안(토벌과 같다): 끝나면 걷는다
          doMove(x, z, info);
        },
        onStop: function () { pendMove = null; W().player.stop(); },
        onAttack: function (m) { if (o.onBasic && !o.onBasic()) return; aim = { x: m.x, z: m.z }; attack(m); lockFor(SK.BASIC.lock); },
        skills: keys,   // 단축키 칸: 조작이 키를 누를 때마다 읽는다 → 도감에서 바꾸면 바로 따른다
        shape: function (id) { var S = skillInfo(id) || {}; return { kind: S.shape === 'circle' ? 'circle' : (S.width || 0) >= 4 ? 'wave' : 'line', range: S.range, width: S.width || 2, radius: S.radius || 2.8, color: S.color, toCursor: !!S.toCursor }; },
        canCast: function (id) { return o.canCast ? o.canCast(id) : 'ok'; },
        // 걷기를 멈추는 건 조작(moba-controls)이 onStop 으로 한다 — 토벌과 같은 규칙. 구르는 · 돌진하는 중이면 'busy' (조작이 잠깐 기억했다가 쓴다)
        onCast: function (id, x, z) {
          if (W().playerPos().dashing || castLocked()) return 'busy';
          aim = { x: x, z: z }; if (o.onSkill && o.onSkill(id, { x: x, z: z }) === false) return 'no';
          lockFor((SK.get(id) || {}).lock); return 'ok';
        },
        onDeny: function (id, why) { if (o.onDeny) o.onDeny(id, why); },
        onDodge: function (x, z) {
          var me = meEnt(), now = performance.now();
          if (now < (api._dodgeT || 0) || W().playerPos().dashing) return false;      // 쿨타임 · 구르는 중 = 못 구름(토벌과 같다)
          var a = SK.aimAt('dodge', me.x, me.z, me.yaw, x, z);
          api._dodgeT = now + MV.dodge.cd * 1000; lockUntil = 0; pendMove = null;   // 구르기는 굳음을 풀고 걷기 명령을 끊는다(토벌과 같다)
          W().player.dash(a.dx, a.dz, MV.dodge.dist, MV.dodge.time * 1000, function (k) { return SK.moveEase('dodge', k); }); if (o.onDodge) o.onDodge();
          return true;
        },
        onKey: function (code, e) { return !!(o.onKey && o.onKey(code, e)); },
        // 카메라(롤 방식): 가장자리 밀기 · Space 나에게 · Y 고정 — 섬 카메라는 world.js view
        view: { follow: function (m) { W().view.follow(m); }, pan: function (dx, dz) { W().view.pan(dx, dz); }, center: function () { W().view.center(); } },
        // 전광판 판 · 안내 카드 동안에도 가둬 둔다(단추는 그린 커서로 누름). 미니게임 · 토벌이 덮으면 풂 · 스킬 도감이 열리면 풂(진짜 마우스로 카드를 끌어야 해서)
        holdCursor: function () { return isReady && !paused && (!o.holdCursor || o.holdCursor()) && !(DL.SkillBook && DL.SkillBook.isOpen()) && !bigMapOpen(); }
      });
      api.controls = ctl;
      scene.onBeforeRenderObservable.add(tick);
      isReady = true;
      W().pause(paused); W().setInput(inputOn);
      if (o.board) api.setBoard(o.board);   // 준비되기 전에 받은 전광판 문구를 이제 그린다
    }

    // 쓴 뒤 굳는 시간(skills.js 각 스킬의 lock) — 토벌(raid-core)과 같은 규칙: 그동안 다른 스킬은 'busy', 누른 걷기는 끝나면 이어 감
    var lockUntil = 0, pendMove = null;
    function castLocked() { return performance.now() < lockUntil; }
    function lockFor(sec) { if (sec > 0) lockUntil = Math.max(lockUntil, performance.now() + sec * 1000); }
    function doMove(x, z, info) {
      // 장소(전광판 · 점검대 의자 · 보스 포털) 위를 우클릭하면 거기까지 걸어가 쓴다
      if (info && info.click) { var h = hotList().filter(function (hh) { return HOT_MAP[hh.id] && Math.hypot(hh.x - x, hh.z - z) < Math.max(1.6, hh.r * 0.75); })[0]; if (h && W().player.goUse(h.id)) return; }
      W().player.walkTo(x, z);
    }
    var chatT = 2.5, castT = 4, life = null;
    function bigMapOpen() { return !!(DL.BigMap && DL.BigMap.isOpen()); }   // 큰 지도(M)가 떠 있는 동안 섬 조작 · 마우스 가두기를 쉰다(지도를 진짜 마우스로)
    function tick() {
      var dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000);
      if (pendMove && !castLocked()) { var pm = pendMove; pendMove = null; doMove(pm.x, pm.z, pm.info); }
      zoneMood(dt); beaconTick(dt);
      if (life) life.tick(dt);
      // 봇: 광장 둘레를 걷다 서고, 말하고, 가끔 만렙 스킬을 뽐낸다
      bots.forEach(function (bt) { bt.wait -= dt; if (bt.wait <= 0) { var p = W().bots.pos(bt.id); if (p && !p.moving) { W().bots.walkTo(bt.id, botSpot()); bt.wait = 3 + botR() * 4; } else bt.wait = 0.5; } });
      chatT -= dt; if (chatT <= 0 && bots.length && o.chat.length) {
        chatT = 3 + Math.random() * 3;
        var cb = bots[Math.floor(Math.random() * bots.length)], line = o.chat[Math.floor(Math.random() * o.chat.length)];
        W().bots.say(cb.id, line, 3200);
        if (o.onBotChat && !paused && inputOn) o.onBotChat(cb.b.name, line);   // 앱 채팅 창에도 (말풍선과 같은 말)
      }
      castT -= dt; if (castT <= 0) { castT = 3.5 + Math.random() * 3.5; botCast(); }
      // 작은 이상 현상
      var cam = scene.activeCamera;
      mobs.forEach(function (mb) {
        if (mb.dead) { mb.dead -= dt; if (mb.dead <= 0) { mb.dead = 0; var sp = mobSpot(); mb.x = sp.x; mb.z = sp.z; mb.hp = mb.maxHp; mb.root.setEnabled(true); mb.spawn = 0; } return; }
        mb.t += dt; mb.x += mb.vx * dt; mb.z += mb.vz * dt; mb.vx *= Math.pow(0.02, dt); mb.vz *= Math.pow(0.02, dt);
        mb.x += Math.sin(mb.t * 0.7 + mb.uid) * dt * 0.8; mb.z += Math.cos(mb.t * 0.55 + mb.uid) * dt * 0.8;
        var w = W().walkable(mb.x, mb.z); mb.x = w.x; mb.z = w.z;
        mb.glitch -= dt; if (mb.glitch <= 0) mb.glitch = 0.8 + Math.random() * 1.8;
        var jit = mb.glitch < 0.12 ? (Math.random() - 0.5) * 0.35 : 0;
        if (mb.spawn != null) { mb.spawn += dt * 3; mb.root.scaling.setAll(clamp(mb.spawn, 0.01, 1) * 1.35); if (mb.spawn >= 1) mb.spawn = null; }
        mb.root.position.set(mb.x + jit, gy(mb.x, mb.z) + 0.95 + Math.sin(mb.t * 3) * 0.18, mb.z);
        if (cam) mb.root.rotation.y = Math.atan2(cam.position.x - mb.x, cam.position.z - mb.z);
        mb.bits.forEach(function (bb, i) { var a = mb.t * 2.4 + i * 2.1; bb.position.set(Math.cos(a) * 0.72, Math.sin(mb.t * 4 + i) * 0.25, Math.sin(a) * 0.72); bb.rotation.set(mb.t * 3, mb.t * 2, 0); bb.isVisible = mb.glitch > 0.08 || i % 2 === 0; });
        if (mb.flash > 0) { mb.flash -= dt; mb.body.scaling.setAll(1.25); mb.body.material = mat('#ffffff', 1, 1, 'flat'); }
        else { mb.body.scaling.set(1 + Math.sin(mb.t * 6) * 0.05, 1 - Math.sin(mb.t * 6) * 0.05, 1); mb.body.material = mat(mb.color, 0.55, 0.92); }
      });
      parts = parts.filter(function (p) { p.life -= dt; p.v.y -= 9 * dt; p.m.position.addInPlace(p.v.scale(dt)); if (p.m.position.y < p.y0) { p.m.position.y = p.y0; p.v.y *= -0.4; p.v.x *= 0.7; p.v.z *= 0.7; } p.m.scaling.setAll(clamp(p.life * 2, 0.01, 1)); if (p.life <= 0) { p.m.dispose(); return false; } return true; });
      pops = pops.filter(function (pp) {
        pp.t += dt; var s = project(pp.p.add(new V3(0, pp.t * 1.6, 0)));
        pp.el.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px) scale(' + (1 + Math.max(0, 0.3 - pp.t) * 1.8).toFixed(2) + ')'; pp.el.style.opacity = String(Math.max(0, 1 - pp.t / 0.8));
        if (pp.t > 0.8) { pp.el.remove(); return false; } return true;
      });
      // 가까운 곳
      var h = W().hotspot(), id = (h && HOT_MAP[h]) || null;
      if (id !== lastNear) { lastNear = id; if (o.onNear) o.onNear(id); }
    }

    /* ───────── 밖으로 내주는 것 ───────── */
    var boardSig = '';
    Object.assign(api, {
      ready: function () { return isReady; },
      near: function () { return lastNear; },
      me: function () { var p = W().playerPos(); return { x: p.x, z: p.z, y: p.y, face: p.yaw, moving: p.moving, level: level }; },
      mobs: function () { return mobs.map(function (m) { return { x: m.x, z: m.z, dead: !!m.dead, hp: m.hp }; }); },
      cast: function (id, tier, co) { if (!isReady) return 0; return cast(id, tier, Object.assign({}, co || {}, co && co.to ? {} : { to: aim })); },
      board: function () { return boardSig; },   // 시험용: 전광판에 실제로 그린 문구
      attack: function (t) { return isReady ? attack(t) : false; },
      aim: function (id) { var code = SK.keyOf(loadout(), id); return ctl && code ? ctl.press(code) : 'off'; },
      setInput: function (v) { inputOn = !!v; if (isReady) W().setInput(!!v); if (!v && ctl) ctl.clear(); },
      pause: function (v) { paused = !!v; if (isReady) W().pause(!!v); if (v && ctl) ctl.clear(); },   // 준비 전엔 기억만(섬이 첫 장면을 그려야 init · show 가 끝난다)
      setTarget: function (t) { setTarget(t); },
      target: function () { return target && { x: target.x, z: target.z, label: target.label }; },   // 시험용
      setLevel: function (lv) { level = lv; DL.state.player.tag = (DL.state.player.name || o.me.name) + ' Lv' + lv; if (isReady) W().sync(); },
      setBoard: function (d) {
        if (!d) return;
        var pct = Math.round(d.hpLeft / d.hpMax * 100), lines = d.done
          ? ['토벌 완료! ' + d.month + ' 월드 보스 ' + d.boss + ' 모두 함께 잡았어요']
          : [d.month + ' 월드 보스 ' + d.boss + '  남은 HP ' + pct + '%  남은 날 ' + d.days + '일', '롤러코스터 나무 터널 보스 포털로', '딜 순위 1위 ' + d.top[0].name + '  나 ' + d.me.rank + '위'];
        // 준비 전엔 기억만 하고(서명도 안 남김), 준비된 뒤 실제로 그린 문구만 서명으로 남긴다 — 첫 문구가 빠지지 않게
        if (!isReady) { o.board = d; return; }
        var sig = lines.join('|'); if (sig === boardSig) return;
        W().setSign(lines); boardSig = sig;
      },
      teleport: function (x, z, yaw) { if (isReady) W().player.place(x, z, yaw); },
      // 카메라 · 미니맵: 지금 보는 땅 { x, z, mode } · 그 자리로 카메라 옮기기 · 그 자리로 걷기(우클릭과 같은 길)
      view: function () { if (!isReady) return null; var l = W().view.look(); return l && { x: l.x, z: l.z, mode: ctl ? ctl.viewMode() : 'auto' }; },
      look: function (x, z) { if (isReady && ctl && ctl.viewMode() === 'free') W().view.lookAt(x, z); },
      walkTo: function (x, z) { if (!isReady || !inputOn || paused) return false; W().player.walkTo(x, z); return true; },
      faceTo: function (x, z) { var p = W().playerPos(); W().player.face(Math.atan2(x - p.x, z - p.z)); aim = { x: x, z: z }; },
      clearAim: function () { aim = null; if (ctl) ctl.cancel(); },
      faceScreen: function (sx) {
        var c = scene && scene.activeCamera; if (!c || c.alpha == null) return;
        var fx = -Math.cos(c.alpha), fz = -Math.sin(c.alpha), rx = fz * sx, rz = -fx * sx, p = W().playerPos();
        W().player.face(Math.atan2(rx, rz)); aim = { x: p.x + rx * 6, z: p.z + rz * 6 };
      },
      cinematic: function (v) { if (isReady) W().camera(v ? 'close' : 'quarter', 700); },
      say: function (i, text, ms) { if (!isReady) return; if (i === 'me') W().bots.say('me', text, ms); else if (bots[i]) W().bots.say(bots[i].id, text, ms); },
      pop: function (text, cls) { if (!isReady) return; var p = W().playerPos(); popAt(new V3(p.x, (p.y || 0) + 2.6, p.z), text, cls); },
      fireworks: function () { if (isReady) W().fireworks({}); },
      life: function () { return life ? life.state() : null; },   // 시험용
      screen: function (x, z, h) { var r = canvas.getBoundingClientRect(), s = project(new V3(x, gy(x, z) + (h || 0), z)); return { x: r.left + s.x, y: r.top + s.y, ok: s.ok }; }
    });
    return api;
  }

  /* ───────── 마이룸: 같은 조작(우클릭 걷기 · D 구르기 · E) ───────── */
  function roomControls(o) {
    var MV = DL.Skills && DL.Skills.MOVE, dodgeT = 0;
    var canvas = document.getElementById('world-canvas'), scene = W().roomScene && W().roomScene();
    if (!canvas || !scene || !DL.MobaControls) return null;
    function me() { var p = W().roomPos() || { x: 0, z: 0, y: 0, yaw: 0 }; return { x: p.x, z: p.z, y: p.y, face: p.yaw }; }
    return DL.MobaControls.attach({
      canvas: canvas, scene: scene, player: me,
      enabled: function () { return W().active() === 'room' && (!o.enabled || o.enabled()); },
      holdCursor: function () { return o.holdCursor ? o.holdCursor() : W().active() === 'room'; },   // 언제 쥘지는 쓰는 쪽(main)이 정한다(섬으로 넘어가는 동안 포함)
      attackRange: 1,
      // 포털 · 창문 · 선반 위를 우클릭하면 거기까지 걸어가 쓴다(섬과 같은 규칙)
      onMove: function (x, z, info) {
        if (info && info.click) {
          var h = W().hotspots('room').filter(function (hh) { return Math.hypot(hh.x - x, hh.z - z) < Math.max(1.4, hh.r * 0.75); })[0];
          if (h && W().player.goUse(h.id)) return;
        }
        W().player.walkTo(x, z);
      },
      onStop: function () { W().player.stop(); },
      onAttack: function () { /* 마이룸엔 싸울 것이 없다 */ },
      skills: {}, shape: function () { return { kind: 'line', range: 1 }; }, canCast: function () { return 'no'; }, onCast: function () { return 'no'; },
      onDodge: function (x, z) {
        var now = performance.now(), p = me(); if (!MV || now < dodgeT) return false;
        var a = DL.Skills.aimAt('dodge', p.x, p.z, p.face, x, z); dodgeT = now + MV.dodge.cd * 1000;
        W().player.dash(a.dx, a.dz, MV.dodge.dist * 0.6, MV.dodge.time * 1000, function (k) { return DL.Skills.moveEase('dodge', k); });   // 방이 좁아 조금만
        return true;
      },
      onKey: function (code) { if (code === 'KeyE') { var h = W().hotspot(); if (h && o.onUse) { o.onUse(h); return true; } } return false; },
      // 카메라도 섬과 같은 규칙(가장자리 밀기 · Space 나에게 · Y 고정) — world.js view 는 지금 보이는 장면(마이룸)을 움직인다 (검수 12/5 #7)
      view: { follow: function (m) { W().view.follow(m); }, pan: function (dx, dz) { W().view.pan(dx, dz); }, center: function () { W().view.center(); } }
    });
  }

  DL.IslandRaid = { mount: mount, roomControls: roomControls, ZONE: ZONE };
})();
