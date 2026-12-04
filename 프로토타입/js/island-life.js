/* island-life.js — 섬이 한 바퀴를 '보여 주는' 것들 (기획/32 작업자 1 · 영균 12/5 "띠 · 설명 글 말고 세상이 보여 줌").
   island-raid.js 가 섬 층을 얹을 때 build(ctx) 로 부르고, 매 장면 tick(dt) 을 부른다. 글자 띠 · 화살표 · 설명 판은 하나도 없다 — 3D 와 사람들만.
     ① 산성비 오락기: 광장 들목(마이룸 포털에서 걸어 나오면 바로 보이는 풀밭)에 한 대. 화면에서 낱말이 비처럼 떨어지고(동적 그림), 위에 작은 비구름이 비를 뿌린다.
        봇 한 명이 그 앞에서 하고 있다. 가까이 가 E(또는 우클릭) = 산성비 판(raid-flow.js stepRain · acid-rain.js).
     ② 섬 사람들: 돌아다니는 봇 몇 명이 롤롤이 헬멧(DL.Cosmetics)을 쓰고 있다 · 한 명은 롤러코스터 점검대 앞에서 손을 놀린다.
        (걸으며 스킬을 뽐내는 건 island-raid.js botCast — 물 · 비 스킬)
     ③ 보스가 멀리서도: 롤러코스터 나무 터널(자료/도로랜드-섬-지도-2026-10-19.md 32행 롤러코스터 줄 "… 나무 터널을 지나 역사로") 위로
        보랏빛 소용돌이 구름 기둥 · 기둥 머리의 먹구름 고리 · 뒤를 물들이는 보랏빛 · 가끔 커다란 롤롤이가 터널 너머로 고개를 쑥 내밀었다 들어간다.
        롤롤이 = 정비동(섬 지도 63행 '관리동 · 정비동')에서 이상 현상으로 폭주한 롤러코스터 차(CLAUDE.md 11/30 · 기획/27).
   그리는 횟수를 아끼려고 여러 조각은 꼭짓점 색으로 칠해 메시 하나로 합친다(오락기 몸 · 롤롤이 · 헬멧 · 구름 고리 각각 1).

   DL.IslandLife.build(ctx) → life
     ctx  = { scene, W(DL.World), gy(x, z), zone: { x, z, r, face }, cast(id, tier, { by, to, noHit }) }
     life = { tick(dt), place: { x, z, nx, nz, r, label }(오락기 핫스폿), ARCADE_HOT: 'arcade', state() → 시험용 }
   DL.IslandLife.ARCADE = { x, z } 오락기 자리 · DL.IslandLife.WEAR = 헬멧 쓴 봇 id */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rnd(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var FONT = "'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

  // 오락기 자리: 마이룸 포털(0, -36)에서 광장(분수 광장, 섬 지도 '분수 광장')으로 가는 길 오른쪽 풀밭 — 1280×720 첫 화면 가운데 오른쪽에 보인다.
  // 앞(화면)은 포털 쪽 길을 본다(쿼터뷰 카메라가 남서쪽에서 보니 화면이 카메라를 향한다)
  var ARCADE = { x: 11.5, z: -30.5, look: [1.5, -33.5], scale: 1.55 };   // scale: 쿼터뷰(44m 뒤)에서도 오락기로 읽히게 사람보다 크게(장난감 섬 비율)
  var WEAR = ['isl-bot-0', 'isl-bot-2', 'isl-bot-4', 'isl-npc-coaster'];   // 롤롤이 헬멧을 쓴 아이들(돌아다니는 다섯 중 셋 + 점검대 앞 하나)

  function build(c) {
    var B = window.BABYLON, V3 = B.Vector3, MB = B.MeshBuilder, C3 = B.Color3, scene = c.scene, W = c.W, R = rnd(321);
    var st = { helmets: 0, peeks: 0, screenFrames: 0, npcs: [] };

    /* ───────── 칠하기 · 합치기 도우미 ───────── */
    function paint(m, hex, alpha) {
      var col = C3.FromHexString(hex), n = m.getTotalVertices(), a = new Float32Array(n * 4);
      for (var i = 0; i < n; i++) { a[i * 4] = col.r; a[i * 4 + 1] = col.g; a[i * 4 + 2] = col.b; a[i * 4 + 3] = alpha == null ? 1 : alpha; }
      m.setVerticesData(B.VertexBuffer.ColorKind, a); return m;
    }
    function merged(parts, name, mat) { var m = B.Mesh.MergeMeshes(parts, true, true); m.name = name; m.material = mat; m.isPickable = false; return m; }
    function vcMat(name, emis) { var m = new B.StandardMaterial(name, scene); m.diffuseColor = C3.White(); m.specularColor = new C3(0.06, 0.06, 0.06); m.emissiveColor = new C3(emis, emis, emis); return m; }
    function glowOf(m, k) { m.metadata = Object.assign({}, m.metadata || {}, { glow: true, glowK: k == null ? 1 : k }); return m; }

    /* ═════════ ① 산성비 오락기 ═════════ */
    var arc = (function buildArcade() {
      var x = ARCADE.x, z = ARCADE.z, y = c.gy(x, z), yaw = Math.atan2(ARCADE.look[0] - x, ARCADE.look[1] - z);
      var SC = ARCADE.scale, root = new B.TransformNode('arcade', scene); root.position.set(x, y, z); root.rotation.y = yaw; root.scaling.setAll(SC);
      var P = [];
      function box(w, h, d, px, py, pz, hex, rx) { var m = MB.CreateBox('ab', { width: w, height: h, depth: d }, scene); m.position.set(px, py, pz); if (rx) m.rotation.x = rx; P.push(paint(m, hex)); return m; }
      function sph(d, px, py, pz, hex, sx, sy, sz) { var m = MB.CreateSphere('as', { diameter: d, segments: 8 }, scene); m.position.set(px, py, pz); m.scaling.set(sx || 1, sy || 1, sz || 1); P.push(paint(m, hex)); return m; }
      // 받침 · 몸(물빛 보라) · 옆판(하늘 크림 줄) · 화면 테두리(기운) · 조작판(기운) · 자판 · 지붕 턱
      box(1.9, 0.16, 1.5, 0, 0.08, 0, '#5d6bb8');
      box(1.6, 2.5, 1.15, 0, 1.33, -0.05, '#7f8fd6');
      [-1, 1].forEach(function (sd) {
        box(0.12, 3.05, 1.4, sd * 0.86, 1.6, 0, '#b9c6f4');
        box(0.13, 0.22, 1.42, sd * 0.865, 0.55, 0, '#ffd166');
        sph(0.32, sd * 0.87, 2.35, 0.42, '#ffffff', 0.5, 1, 1);   // 옆판의 빗방울 무늬
      });
      box(1.5, 1.2, 0.16, 0, 2.05, 0.56, '#2f2a48', -0.18);
      box(1.62, 0.2, 0.72, 0, 1.18, 0.72, '#5d6bb8', 0.32);
      box(1.1, 0.07, 0.34, 0, 1.31, 0.74, '#f4f1ff', 0.32);
      for (var kx = 0; kx < 6; kx++) for (var kz = 0; kz < 2; kz++) box(0.13, 0.05, 0.1, -0.42 + kx * 0.168, 1.36 + kz * 0.04, 0.66 + kz * 0.12, kz ? '#c9d4ff' : '#ffb3c4', 0.32);
      box(1.72, 0.14, 1.5, 0, 3.12, 0.02, '#5d6bb8');
      var body = merged(P, 'arcade-body', vcMat('arcade-m', 0.1)); body.parent = root;
      // 화면: 낱말이 비처럼 떨어지는 그림(아래 screenDraw 가 1초에 ~8번 다시 그림) — 스스로 빛남
      var sdt = new B.DynamicTexture('arcade-screen', { width: 256, height: 200 }, scene, true);
      var sm = new B.StandardMaterial('arcade-screen-m', scene); sm.diffuseColor = C3.Black(); sm.specularColor = C3.Black(); sm.emissiveTexture = sdt; sm.disableLighting = true;
      glowOf(sm, 0.35);
      var scr = MB.CreatePlane('arcade-screen', { width: 1.28, height: 1.0 }, scene); scr.parent = root; scr.position.set(0, 2.06, 0.65); scr.rotation.x = -0.18; scr.rotation.y = Math.PI; scr.material = sm; scr.isPickable = false;
      // 머리 간판: '산성비' (도로버스 미니게임 이름 그대로)
      var mdt = new B.DynamicTexture('arcade-marquee', { width: 512, height: 160 }, scene, true);
      var mm = new B.StandardMaterial('arcade-marquee-m', scene); mm.diffuseColor = C3.Black(); mm.specularColor = C3.Black(); mm.emissiveTexture = mdt; mm.disableLighting = true;
      glowOf(mm, 0.45);
      var marq = MB.CreatePlane('arcade-marquee', { width: 1.6, height: 0.5 }, scene); marq.parent = root; marq.position.set(0, 2.86, 0.73); marq.rotation.y = Math.PI; marq.material = mm; marq.isPickable = false;
      function drawMarquee() {
        var g = mdt.getContext(), gr = g.createLinearGradient(0, 0, 0, 160);
        gr.addColorStop(0, '#9fb4ff'); gr.addColorStop(1, '#6f7fd0'); g.fillStyle = gr; g.fillRect(0, 0, 512, 160);
        g.fillStyle = 'rgba(255,255,255,.85)';
        for (var i = 0; i < 18; i++) { var dx = (i * 61) % 512, dy = 18 + (i * 37) % 120; g.beginPath(); g.ellipse(dx, dy, 4, 7, 0, 0, Math.PI * 2); g.fill(); }
        g.font = '104px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 14; g.strokeStyle = '#3f3a78'; g.strokeText('산성비', 256, 86); g.fillStyle = '#ffffff'; g.fillText('산성비', 256, 86);
        mdt.update();
      }
      drawMarquee();
      if (document.fonts && document.fonts.load) document.fonts.load('64px Jua').then(drawMarquee).catch(function () {});
      // 비구름: 오락기 위에 떠서 빗방울을 뿌린다(멀리서도 '비 오는 오락기')
      var cloud = new B.TransformNode('arcade-cloud', scene); cloud.parent = root; cloud.position.set(0, 4.6, 0.1);
      var CP = [];
      [[0, 0, 0, 1.5], [-0.8, -0.1, 0.1, 1.1], [0.85, -0.12, -0.05, 1.15], [0.3, 0.32, 0, 1.0], [-0.35, 0.25, -0.2, 0.9]].forEach(function (q) { var m = MB.CreateSphere('ac', { diameter: q[3], segments: 8 }, scene); m.position.set(q[0], q[1], q[2]); m.scaling.y = 0.78; CP.push(paint(m, '#a9b4d8')); });
      var cm = merged(CP, 'arcade-cloud-m', vcMat('arcade-cloud-mat', 0.22)); cm.parent = cloud;
      var dtx = new B.DynamicTexture('arcade-drop', { width: 16, height: 32 }, scene, false), dg = dtx.getContext();
      dg.clearRect(0, 0, 16, 32); var dgr = dg.createLinearGradient(0, 0, 0, 32); dgr.addColorStop(0, 'rgba(200,225,255,0)'); dgr.addColorStop(1, 'rgba(220,240,255,1)'); dg.fillStyle = dgr; dg.fillRect(6, 0, 4, 32); dtx.hasAlpha = true; dtx.update();
      var ps = new B.ParticleSystem('arcade-rain', 90, scene);
      ps.particleTexture = dtx; ps.minEmitBox = new V3(-0.9, 0, -0.5); ps.maxEmitBox = new V3(0.9, 0, 0.5);
      ps.emitter = cm; ps.isLocal = false;
      ps.direction1 = new V3(0, -1, 0); ps.direction2 = new V3(0.05, -1, 0.05); ps.minEmitPower = 8; ps.maxEmitPower = 10; ps.updateSpeed = 0.016;
      ps.minLifeTime = 0.28; ps.maxLifeTime = 0.36; ps.minSize = 0.12; ps.maxSize = 0.18; ps.minScaleX = 0.5; ps.maxScaleX = 0.5; ps.minScaleY = 2.2; ps.maxScaleY = 2.6; ps.emitRate = 70;
      ps.billboardMode = B.ParticleSystem.BILLBOARDMODE_Y; ps.color1 = new B.Color4(0.8, 0.9, 1, 0.9); ps.color2 = new B.Color4(0.7, 0.82, 1, 0.8); ps.colorDead = new B.Color4(0.7, 0.8, 1, 0);
      ps.start();
      W.addObstacle({ x: x, z: z, r: 1.05 * SC });
      // 핫스폿: 화면 앞 2.2m (다가가면 E · 우클릭 = 산성비)
      var fx = Math.sin(yaw), fz = Math.cos(yaw), hx = x + fx * (1.3 + 1.2 * SC), hz = z + fz * (1.3 + 1.2 * SC);
      W.addHotspot({ id: 'arcade', x: hx, z: hz, r: 2.4, y: 3.6, label: '산성비 오락기' });
      return { root: root, scr: scr, sdt: sdt, cloud: cloud, ps: ps, x: x, z: z, yaw: yaw, fx: fx, fz: fz, hx: hx, hz: hz, t: 0, words: [], spawnT: 0, score: 120, drawT: 0 };
    })();
    // 화면 그림: 작은 오락기 화면 안에서 낱말이 내리고, 가끔 '퐁' 하고 사라진다(누군가 치고 있다)
    var WORDS = (DL.AcidRain && DL.AcidRain.WORDS) || ['우산', '소나기', '구름', '무지개', '관람차', '롤러코스터', '빗방울'];
    function screenDraw(dt) {
      arc.t += dt; arc.spawnT -= dt;
      if (arc.spawnT <= 0) { arc.spawnT = 0.7 + R() * 0.5; arc.words.push({ w: WORDS[Math.floor(R() * WORDS.length)], x: 20 + R() * 160, y: 10, v: 26 + R() * 22, pop: 0 }); }
      arc.words.forEach(function (w) { if (w.pop) w.pop += dt; else { w.y += w.v * dt; if (w.y > 70 && R() < dt * 0.9) { w.pop = 0.001; arc.score += w.w.length * 10; } } });
      arc.words = arc.words.filter(function (w) { return w.pop < 0.35 && w.y < 172; });
      arc.drawT -= dt; if (arc.drawT > 0) return;
      arc.drawT = 0.12; st.screenFrames++;
      var g = arc.sdt.getContext(), gr = g.createLinearGradient(0, 0, 0, 200);
      gr.addColorStop(0, '#5a66b0'); gr.addColorStop(1, '#9fb2ea'); g.fillStyle = gr; g.fillRect(0, 0, 256, 200);
      g.fillStyle = '#5a6296'; g.beginPath(); g.ellipse(60, 0, 80, 22, 0, 0, Math.PI * 2); g.ellipse(190, 2, 90, 24, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5;
      for (var i = 0; i < 14; i++) { var sx = ((i * 41 + arc.t * 120) % 280) - 12, sy = (i * 29 + arc.t * 260) % 200; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - 4, sy + 12); g.stroke(); }
      g.fillStyle = '#8fd29b'; g.fillRect(0, 178, 256, 22);
      g.font = '20px ' + FONT; g.textBaseline = 'middle'; g.textAlign = 'left';
      arc.words.forEach(function (w) {
        var tw = g.measureText(w.w).width + 16, a = w.pop ? 1 - w.pop / 0.35 : 1, s = w.pop ? 1 + w.pop * 2 : 1;
        g.save(); g.globalAlpha = a; g.translate(w.x + tw / 2, w.y); g.scale(s, s);
        g.fillStyle = w.y > 130 ? '#ffd9dd' : '#e9fbf2'; g.beginPath(); g.roundRect(-tw / 2, -12, tw, 24, 12); g.fill();
        g.lineWidth = 2.5; g.strokeStyle = w.y > 130 ? '#ff7a8a' : '#7ed9b0'; g.stroke();
        g.fillStyle = '#3f3a58'; g.fillText(w.w, -tw / 2 + 8, 1);
        g.restore();
      });
      g.font = '15px ' + FONT; g.fillStyle = '#ffffff'; g.fillText('점수 ' + arc.score, 8, 192);
      arc.sdt.update();
    }

    /* ═════════ ② 섬 사람들: 오락기 앞 · 점검대 앞 · 롤롤이 헬멧 ═════════ */
    function npc(id, name, color, x, z, faceX, faceZ, cast) {
      W.bots.spawn({ id: id, name: name, color: color, x: x, z: z, cast: cast });
      var p = W.bots.pos(id); if (!p) return null;
      var n = { id: id, fx: faceX, fz: faceZ, t: R() * 2, chat: 4 + R() * 6 };
      if (W.bots.face) W.bots.face(id, Math.atan2(faceX - p.x, faceZ - p.z));
      st.npcs.push(id);
      return n;
    }
    var npcs = [];
    var ap = npc('isl-npc-arcade', '서아 Lv14', '#7fd6ff', arc.x + arc.fx * (0.5 + 0.95 * ARCADE.scale), arc.z + arc.fz * (0.5 + 0.95 * ARCADE.scale), arc.x, arc.z, 1);
    if (ap) { ap.lines = ['빗방울 폭탄 땄다!', '와 320점!', '장대비 멋지다~', '소나기 돌진 써 봐야지']; npcs.push(ap); }
    var cs = W.hotspots().filter(function (h) { return h.id === 'coaster-seat-circuit'; })[0], cc = W.hotspots().filter(function (h) { return h.id === 'coaster-seat-code'; })[0];
    if (cs && cc) {
      // 의자에 앉히지 않고 점검대 옆에 세운다(내가 앉을 의자 둘을 비워 둔다)
      var ox = cs.x - cc.x, oz = cs.z - cc.z, ol = Math.hypot(ox, oz) || 1;
      var cp = npc('isl-npc-coaster', '도하 Lv12', '#ffb36b', cs.x + ox / ol * 1.5, cs.z + oz / ol * 1.5, (cs.x + cc.x) / 2, (cs.z + cc.z) / 2, 2);
      if (cp) { cp.lines = ['신호등 3개 켰다!', '롤러코스터 1,000m 가자', '물 스킬 Lv5 됐어!']; npcs.push(cp); }
    }
    // 헬멧: 모델 아이가 뜬 뒤 머리 뼈에(못 뜨면 찰흙 머리에)
    function wear(id, tries) {
      var av = W.bots.avatar && W.bots.avatar(id);
      if (!av || !DL.Cosmetics) { if ((tries || 0) < 40) setTimeout(function () { wear(id, (tries || 0) + 1); }, 250); return; }
      (av.modelP || Promise.resolve()).catch(function () {}).then(function () {
        if (!av.gone && DL.Cosmetics.attach(scene, av.root, 'rollol-helmet')) st.helmets++;
      });
    }
    WEAR.forEach(function (id) { wear(id, 0); });
    function npcTick(dt) {
      npcs.forEach(function (n) {
        n.t -= dt; n.chat -= dt;
        if (n.t <= 0) { n.t = 1.1 + R() * 0.7; if (W.bots.act) W.bots.act(n.id, 'use'); var p = W.bots.pos(n.id); if (p && W.bots.face) W.bots.face(n.id, Math.atan2(n.fx - p.x, n.fz - p.z)); }
        if (n.chat <= 0) { n.chat = 7 + R() * 6; W.bots.say(n.id, n.lines[Math.floor(R() * n.lines.length)], 2600); if (R() < 0.5) W.bots.emote(n.id, '✨'); }
      });
    }

    /* ═════════ ③ 보스가 멀리서도: 소용돌이 구름 기둥 · 먹구름 고리 · 보랏빛 · 고개 내미는 롤롤이 ═════════ */
    var Z = c.zone, y0 = c.gy(Z.x, Z.z), fyaw = Math.atan2(Z.face[0], Z.face[1]);
    var sky = (function buildSky() {
      var root = new B.TransformNode('boss-sky', scene); root.position.set(Z.x, y0, Z.z);
      // 기둥 그림: 비스듬한 보라 · 분홍 · 하늘 줄무늬(가로로 흘리면 돌고, 세로로 흘리면 빨려 올라간다)
      var vt = new B.DynamicTexture('boss-vortex', { width: 256, height: 256 }, scene, true), g = vt.getContext();
      g.clearRect(0, 0, 256, 256);
      var cols = ['rgba(150,110,220,', 'rgba(255,143,200,', 'rgba(127,200,255,', 'rgba(110,80,170,'];
      for (var i = 0; i < 22; i++) {
        var cx0 = (i * 53) % 256, w = 10 + (i * 7) % 18, a = 0.35 + ((i * 13) % 10) / 22;
        g.strokeStyle = cols[i % 4] + a.toFixed(2) + ')'; g.lineWidth = w; g.lineCap = 'round';
        for (var k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(cx0 + k * 256 - 60, 256); g.lineTo(cx0 + k * 256 + 60, 0); g.stroke(); }
      }
      vt.hasAlpha = true; vt.wrapU = vt.wrapV = B.Texture.WRAP_ADDRESSMODE; vt.update();
      var vm = new B.StandardMaterial('boss-vortex-m', scene); vm.diffuseTexture = vt; vm.useAlphaFromDiffuseTexture = true; vm.emissiveTexture = vt; vm.disableLighting = true; vm.backFaceCulling = false; vm.alpha = 0.78;
      vm.disableDepthWrite = true;
      // 깔때기 셋(아래 좁고 위 넓게), 안쪽 · 바깥쪽이 서로 반대로 돈다
      var funnels = [[6, 12, 5, 16], [12, 26, 17, 24], [22, 40, 23, 30]].map(function (q, n) {
        var f = MB.CreateCylinder('boss-vortex', { diameterBottom: q[0], diameterTop: q[1], height: q[3], tessellation: 40, cap: B.Mesh.NO_CAP }, scene);
        f.position.y = q[2] + q[3] / 2; f.material = vm; f.isPickable = false; f.parent = root;
        return f;
      });
      // 머리 먹구름 고리: 납작한 구름 덩어리들을 하나로 합쳐 천천히 돈다
      var CP = [];
      for (var ci = 0; ci < 16; ci++) {
        var a2 = ci / 16 * Math.PI * 2, rr = 15 + (ci % 3) * 3.5, s = 9 + (ci * 7) % 5;
        var m = MB.CreateSphere('bc', { diameter: 1, segments: 8 }, scene); m.scaling.set(s * 1.4, s * 0.42, s); m.position.set(Math.cos(a2) * rr, (ci % 2) * 1.6, Math.sin(a2) * rr); m.rotation.y = -a2;
        CP.push(paint(m, ci % 3 ? '#6a5a92' : '#7e6aa8'));
      }
      var ring = merged(CP, 'boss-cloud-ring', vcMat('boss-cloud-m', 0.2)); ring.parent = root; ring.position.y = 43;
      // 뒤를 물들이는 보랏빛(늘 카메라를 보는 세로 판, 가운데 진하고 가장자리 투명)
      var gt = new B.DynamicTexture('boss-glow', { width: 128, height: 256 }, scene, false), gg = gt.getContext(), rg = gg.createRadialGradient(64, 150, 6, 64, 150, 120);
      rg.addColorStop(0, 'rgba(190,140,255,0.55)'); rg.addColorStop(0.5, 'rgba(150,100,220,0.25)'); rg.addColorStop(1, 'rgba(120,80,190,0)');
      gg.clearRect(0, 0, 128, 256); gg.fillStyle = rg; gg.fillRect(0, 0, 128, 256); gt.hasAlpha = true; gt.update();
      var gm = new B.StandardMaterial('boss-glow-m', scene); gm.diffuseTexture = gt; gm.useAlphaFromDiffuseTexture = true; gm.emissiveColor = C3.FromHexString('#c9a7ff'); gm.disableLighting = true; gm.backFaceCulling = false; gm.disableDepthWrite = true;
      var glowP = MB.CreatePlane('boss-glow', { width: 70, height: 90 }, scene); glowP.parent = root; glowP.position.y = 30; glowP.material = gm; glowP.billboardMode = B.Mesh.BILLBOARDMODE_Y; glowP.isPickable = false;
      [glowP].concat(funnels, [ring]).forEach(function (m) { m.alwaysSelectAsActiveMesh = false; });
      return { root: root, vt: vt, vm: vm, funnels: funnels, ring: ring, glow: glowP, t: 0 };
    })();
    // 커다란 롤롤이(얼굴 · 등 · 전조등 · 볼) — 메시 하나. 터널 뒤(롤러코스터 반대쪽) 땅속에서 올라와 지붕 너머로 본다
    var big = (function buildBig() {
      var P = [];
      function sph(d, hex, x, y, z, sx, sy, sz) { var m = MB.CreateSphere('rb', { diameter: d, segments: 14 }, scene); m.position.set(x, y, z); m.scaling.set(sx || 1, sy || 1, sz || 1); P.push(paint(m, hex)); return m; }
      var shell = MB.CreateCapsule('rb', { height: 3.4, radius: 1.28, tessellation: 22, capSubdivisions: 8 }, scene); shell.rotation.x = Math.PI / 2; shell.scaling.set(1.12, 0.9, 1); shell.position.y = 1.4; P.push(paint(shell, '#ff8fa3'));
      var band = MB.CreateTorus('rb', { diameter: 2.5, thickness: 0.28, tessellation: 32 }, scene); band.scaling.set(1.15, 1, 1.42); band.position.y = 1.05; P.push(paint(band, '#fff3e0'));
      sph(1.9, '#7a5a96', 0, 2.42, -0.35, 0.95, 0.28, 0.85);
      [-1, 1].forEach(function (sd) {
        sph(0.92, '#ffffff', sd * 0.52, 1.74, 1.36, 1, 1.12, 0.55);
        sph(0.55, '#3b3350', sd * 0.52, 1.7, 1.58, 1, 1.15, 0.5);
        sph(0.18, '#ffffff', sd * 0.52 - 0.1, 1.82, 1.72, 1, 1, 0.5);
        var brow = MB.CreateCapsule('rb', { height: 0.8, radius: 0.1, tessellation: 8 }, scene); brow.position.set(sd * 0.52, 2.26, 1.3); brow.rotation.set(0.35, 0, Math.PI / 2 + sd * 0.42); P.push(paint(brow, '#5a3f5c'));
        sph(0.5, '#ffa3bb', sd * 0.98, 1.34, 1.2, 1, 0.7, 0.3);
        sph(0.46, '#fff6c2', sd * 0.98, 0.82, 1.32);
      });
      sph(0.62, '#5a3050', 0, 1.1, 1.55, 1, 0.42, 0.45);
      var chim = MB.CreateCylinder('rb', { height: 0.55, diameterTop: 0.55, diameterBottom: 0.42, tessellation: 14 }, scene); chim.position.set(0, 2.6, -1.25); P.push(paint(chim, '#fff3e0'));
      var m = merged(P, 'boss-peek', vcMat('boss-peek-m', 0.22));
      var root = new B.TransformNode('boss-peek-root', scene), BACK = 4.5;
      root.position.set(Z.x - Z.face[0] * BACK, y0 - 12, Z.z - Z.face[1] * BACK); root.rotation.y = fyaw; root.scaling.setAll(3.2);
      m.parent = root; root.setEnabled(false);
      return { root: root, mesh: m, phase: 'wait', t: 3 + R() * 3, up: y0 + 1.2, down: y0 - 12, look: 0 };
    })();
    function bigTick(dt) {
      var b = big; b.t -= dt;
      if (b.phase === 'wait') { if (b.t <= 0) { b.phase = 'rise'; b.t = 0.9; b.root.setEnabled(true); st.peeks++; if (c.onPeek) c.onPeek(); } return; }
      var y = b.root.position.y;
      if (b.phase === 'rise') { var k = 1 - clamp(b.t / 0.9, 0, 1), e = 1 - Math.pow(1 - k, 3); b.root.position.y = b.down + (b.up - b.down) * e; if (b.t <= 0) { b.phase = 'hold'; b.t = 2.6; } }
      else if (b.phase === 'hold') { b.look += dt; b.root.rotation.y = fyaw + Math.sin(b.look * 2.2) * 0.35; b.root.position.y = b.up + Math.sin(b.look * 6) * 0.12; if (b.t <= 0) { b.phase = 'sink'; b.t = 0.8; } }
      else if (b.phase === 'sink') { var k2 = 1 - clamp(b.t / 0.8, 0, 1); b.root.position.y = b.up + (b.down - b.up) * k2 * k2; if (b.t <= 0) { b.phase = 'wait'; b.t = 6 + R() * 4; b.root.setEnabled(false); } }
      return y;
    }
    function skyTick(dt) {
      sky.t += dt;
      sky.vt.uOffset = (sky.vt.uOffset + dt * 0.07) % 1; sky.vt.vOffset = (sky.vt.vOffset - dt * 0.12) % 1;
      sky.funnels.forEach(function (f, i) { f.rotation.y += dt * (i % 2 ? -0.25 : 0.35); });
      sky.ring.rotation.y += dt * 0.06;
      var fl = c.flash ? c.flash() : 0; sky.vm.alpha = 0.72 + fl * 0.25;
    }

    /* ───────── 매 장면 ───────── */
    var place = { x: arc.hx, z: arc.hz, nx: arc.hx, nz: arc.hz, r: 2.4, label: '산성비 오락기' };
    function tick(dt) {
      var cam = scene.activeCamera, tg = cam && cam.target ? cam.target : null;
      // 오락기 화면은 가까이(카메라가 보는 땅에서 70m 안)일 때만 다시 그린다
      if (!tg || Math.hypot(tg.x - arc.x, tg.z - arc.z) < 70) screenDraw(dt);
      npcTick(dt); skyTick(dt); bigTick(dt);
    }
    var life = {
      tick: tick, place: place,
      peekNow: function () { if (big.phase !== 'rise' && big.phase !== 'hold') { big.phase = 'wait'; big.t = 0; } return true; },   // 시험 · 사진용: 롤롤이를 지금 내밀게
      state: function () { return { arcade: { x: arc.x, z: arc.z, hx: arc.hx, hz: arc.hz }, helmets: st.helmets, peeks: st.peeks, peek: big.phase, screenFrames: st.screenFrames, npcs: st.npcs.slice(), sky: !!sky.root && sky.funnels.length }; }
    };
    DL.IslandLife.current = life;
    return life;
  }

  DL.IslandLife = { build: build, ARCADE: ARCADE, WEAR: WEAR };
})();
