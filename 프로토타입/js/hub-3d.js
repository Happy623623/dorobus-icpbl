/* hub-3d.js — 토벌 시연용 가벼운 섬(쿼터뷰). 위에서 비스듬히 내려다보는 시점 · 클릭으로 걷기 · 스킬 물보라 · 작은 이상 현상 · 다른 아이들(봇) · 광장 전광판.
   큰 섬(world.js)은 DL.state · 창 전체 키 입력 · 수평에 가까운 카메라에 묶여 있어서, 시연 한 흐름에는 이 작은 섬을 따로 쓴다(기획/27).
   생김새는 coaster-3d.js 와 같은 파스텔 낮 섬(동글동글한 나무 · 꽃 · 크림빛 길). 다른 게임의 생김새 · 이름은 쓰지 않는다.
   DL.Hub3D.mount(box, opts) → api
     opts = { me: { name, color, level }, bots: [{ name, color, level, line? }], fx: { cast(scene, o) → { duration } }, skillColor?(id),
              onNear?(placeId | null), onMobPop?({ x, z, by }), board?: 전광판 자료 }
     api  = { scene, setInput(on), pause(on), cast(id, tier, o?) → 초, attack(), setLevel(lv), setBoard(d), near(),
              teleport(x, z), walkTo(x, z), cinematic(on), botCast(), say(i, text), fireworks(n), me(), places, mobs(), destroy() } */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var PAL = {
    skyTop: '#6cc0ff', fog: '#dff3ff', sea: '#7fd8f2', seaDeep: '#5fc3ea', sand: '#f6dfae',
    grass: '#86d466', grass2: '#79c95b', path: '#f6e4bf', plaza: '#fbeed3', plazaRing: '#f2d9a8',
    trunk: '#a86b42', leafA: '#5fcf6b', leafB: '#86e27a', leafC: '#ffb3c7', skin: '#ffe0c2', hair: '#6a4a3a',
    white: '#fffaf2', pink: '#ff8fb1', gold: '#ffc94d', lav: '#c9b5ff', portal: '#9a7bff', teal: '#6fe3d6',
    rail: '#ff6f7d', support: '#ffffff', board: '#4a3f5c',
    flowers: ['#ff8fb1', '#ffffff', '#ffd25a', '#b8a4ff'], gond: ['#ff8a8a', '#ffd166', '#7fd6a7', '#8ec5ff', '#c9a7ff', '#ffb38a']
  };
  var PLACES = {
    spawn: { x: 0, z: -7 },
    sign: { x: 0, z: 8.6, nx: 0, nz: 5.4, r: 3.6, label: '월드 보스 전광판' },
    gate: { x: -14, z: 1, nx: -11.4, nz: 0.6, r: 3.4, label: '토벌 입구' },
    coaster: { x: 17, z: -2.5, nx: 15.2, nz: -3.2, r: 3.2, label: '롤러코스터 점검대' }
  };
  var ISLAND_R = 42;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function rnd(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function mount(box, opts) {
    var B = window.BABYLON, V3 = B.Vector3, MB = B.MeshBuilder, C3 = B.Color3;
    var o = Object.assign({ me: { name: '나', color: '#ff9f43', level: 7 }, bots: [] }, opts || {});
    box.classList.add('hub');
    box.innerHTML = '<canvas class="hub-canvas" aria-label="도로랜드 섬"></canvas><div class="hub-labels" data-labels></div>';
    var canvas = box.querySelector('canvas'), layer = box.querySelector('[data-labels]');
    var alive = true, offs = [], inputOn = true, paused = false;
    function on(t, ev, fn, cap) { t.addEventListener(ev, fn, cap); offs.push(function () { t.removeEventListener(ev, fn, cap); }); }

    /* ───────── 장면 · 빛 · 카메라(쿼터뷰) ───────── */
    var engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    var scene = new B.Scene(engine);
    var fogC = C3.FromHexString(PAL.fog);
    scene.clearColor = new B.Color4(fogC.r, fogC.g, fogC.b, 1);
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = fogC; scene.fogStart = 60; scene.fogEnd = 150;
    var CAM = { alpha: -Math.PI / 4 - 0.12, beta: 0.86, radius: 36, fov: 0.72 };
    var cam = new B.ArcRotateCamera('cam', CAM.alpha, CAM.beta, CAM.radius, new V3(PLACES.spawn.x, 0.8, PLACES.spawn.z), scene);
    cam.fov = CAM.fov; cam.minZ = 0.5; cam.maxZ = 500;
    var camGoal = { radius: CAM.radius, beta: CAM.beta, lift: 0.8 };
    var hemi = new B.HemisphericLight('h', new V3(0.1, 1, -0.2), scene); hemi.intensity = 0.66; hemi.diffuse = C3.FromHexString('#fff8ee'); hemi.groundColor = C3.FromHexString('#8fc57a').scale(0.6);
    var sun = new B.DirectionalLight('sun', new V3(-0.5, -1, 0.55), scene); sun.intensity = 0.72; sun.diffuse = C3.FromHexString('#fff1d8'); sun.position = new V3(30, 60, -30);
    var shadows = new B.ShadowGenerator(2048, sun); shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM; shadows.bias = 0.003; shadows.darkness = 0.4;
    sun.shadowMinZ = 1; sun.shadowMaxZ = 160;
    try {
      var pipe = new B.DefaultRenderingPipeline('fx', true, scene, [cam]);
      pipe.samples = 4; pipe.fxaaEnabled = true;
      pipe.bloomEnabled = true; pipe.bloomThreshold = 0.9; pipe.bloomWeight = 0.18; pipe.bloomKernel = 48; pipe.bloomScale = 0.5;
      pipe.imageProcessingEnabled = true; pipe.imageProcessing.contrast = 1.1; pipe.imageProcessing.exposure = 0.98;
      pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = 0.9; pipe.imageProcessing.vignetteColor = new B.Color4(0.35, 0.25, 0.3, 0);
    } catch (e) { /* 효과가 안 되는 컴퓨터면 그냥 그린다 */ }

    var mats = {};
    function mat(hex, glowK, alpha, opt) {
      var k = hex + '|' + (glowK || 0) + '|' + (alpha || 1) + '|' + (opt || '');
      if (mats[k]) return mats[k];
      var m = new B.StandardMaterial('m' + k, scene);
      m.diffuseColor = C3.FromHexString(hex); m.specularColor = new C3(0.05, 0.05, 0.05);
      m.emissiveColor = C3.FromHexString(hex).scale(glowK || 0.07);
      if (alpha && alpha < 1) m.alpha = alpha;
      if (opt === 'soft') {
        m.emissiveFresnelParameters = new B.FresnelParameters(); m.emissiveFresnelParameters.leftColor = new C3(0.35, 0.33, 0.3);
        m.emissiveFresnelParameters.rightColor = C3.FromHexString(hex).scale(0.1); m.emissiveFresnelParameters.power = 2.2; m.emissiveFresnelParameters.bias = 0.1;
      }
      if (opt === 'flat') { m.disableLighting = true; m.emissiveColor = C3.FromHexString(hex); }
      return (mats[k] = m);
    }
    function caster(m) { shadows.addShadowCaster(m); return m; }
    function stat(m, cast) { m.isPickable = false; m.receiveShadows = true; if (cast) caster(m); m.freezeWorldMatrix && setTimeout(function () { if (alive && !m.isDisposed()) m.freezeWorldMatrix(); }, 0); return m; }

    /* ───────── 바다 · 섬 · 길 · 광장 ───────── */
    var sea = MB.CreateGround('sea', { width: 600, height: 600 }, scene); sea.position.y = -1.1; sea.material = mat(PAL.sea, 0.25); sea.isPickable = false;
    var shelf = MB.CreateCylinder('shelf', { height: 0.4, diameter: (ISLAND_R + 9) * 2, tessellation: 72 }, scene); shelf.position.y = -1.05; shelf.material = mat('#a8e8f5', 0.3); stat(shelf);
    var sand = MB.CreateCylinder('sand', { height: 1.2, diameter: (ISLAND_R + 4) * 2, tessellation: 72 }, scene); sand.position.y = -0.75; sand.material = mat(PAL.sand, 0.12); stat(sand);
    var ground = MB.CreateCylinder('ground', { height: 1.4, diameter: ISLAND_R * 2 + 2, tessellation: 72 }, scene); ground.position.y = -0.7; ground.receiveShadows = true;
    (function () {
      var t = new B.DynamicTexture('grassT', { width: 512, height: 512 }, scene, true), c = t.getContext(), r = rnd(7);
      c.fillStyle = PAL.grass; c.fillRect(0, 0, 512, 512);
      for (var i = 0; i < 260; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(60,140,50,.08)'; c.beginPath(); c.arc(r() * 512, r() * 512, 6 + r() * 22, 0, Math.PI * 2); c.fill(); }
      t.update(); t.wrapU = t.wrapV = 1; t.uScale = t.vScale = 3;
      var m = new B.StandardMaterial('grassM', scene); m.diffuseTexture = t; m.specularColor = new C3(0, 0, 0); m.emissiveColor = C3.FromHexString(PAL.grass).scale(0.1);
      ground.material = m;
    })();
    function flat(name, w, d, x, z, hex, y, rot) { var p = MB.CreateBox(name, { width: w, height: 0.06, depth: d }, scene); p.position.set(x, (y || 0.02), z); if (rot) p.rotation.y = rot; p.material = mat(hex, 0.12); return stat(p); }
    function disc(name, r, x, z, hex, y) { var d = MB.CreateCylinder(name, { height: 0.06, diameter: r * 2, tessellation: 48 }, scene); d.position.set(x, y || 0.03, z); d.material = mat(hex, 0.12); return stat(d); }
    flat('pathE', 12, 3.4, 15, -1.5, PAL.path);
    flat('pathW', 8, 3, -11, 0.5, PAL.path);
    flat('pathN', 3.2, 22, 0, 21, PAL.path);
    flat('pathNE', 3, 18, 9, 22, PAL.path, 0.021, -0.62);
    disc('plaza', 9.6, 0, 0.5, PAL.plazaRing, 0.035);
    disc('plaza2', 8.8, 0, 0.5, PAL.plaza, 0.045);
    disc('plaza3', 5.2, 0, 0.5, PAL.plazaRing, 0.055);
    disc('plaza4', 4.6, 0, 0.5, PAL.plaza, 0.065);
    disc('deskPad', 4.2, 17, -2.4, PAL.plaza, 0.04);
    disc('gatePad', 4.4, -14, 1, '#ece2ff', 0.04);

    // 분수 (광장 가운데)
    (function () {
      var bs = MB.CreateCylinder('basin', { height: 0.7, diameter: 4.4, tessellation: 40 }, scene); bs.position.set(0, 0.35, 0.5); bs.material = mat(PAL.white, 0.2, 1, 'soft'); stat(bs, true);
      var wt = MB.CreateCylinder('water', { height: 0.1, diameter: 3.8, tessellation: 40 }, scene); wt.position.set(0, 0.68, 0.5); wt.material = mat('#8fe3ff', 0.45); stat(wt);
      var col = MB.CreateCylinder('col', { height: 1.6, diameterTop: 0.5, diameterBottom: 0.8, tessellation: 20 }, scene); col.position.set(0, 1.1, 0.5); col.material = mat(PAL.white, 0.2, 1, 'soft'); stat(col, true);
      var top = MB.CreateSphere('ftop', { diameter: 0.9, segments: 14 }, scene); top.position.set(0, 2.0, 0.5); top.material = mat('#9fe8ff', 0.5); stat(top);
    })();

    /* ───────── 장애물(걷기에서 밀어냄) ───────── */
    var blocks = [{ x: 0, z: 0.5, r: 2.5 }];
    function block(x, z, r) { blocks.push({ x: x, z: z, r: r }); }

    /* ───────── 나무 · 꽃 · 덤불 (인스턴스) ───────── */
    function proto(name, mesh, m, cast) { mesh.material = m; mesh.position.y = -50; mesh.isPickable = false; mesh.receiveShadows = true; if (cast) caster(mesh); return mesh; }
    var P = {
      trunk: proto('trunk', MB.CreateCylinder('t', { height: 1.4, diameterTop: 0.28, diameterBottom: 0.4, tessellation: 8 }, scene), mat(PAL.trunk, 0.1), true),
      leafA: proto('leafA', MB.CreateSphere('la', { diameter: 2.2, segments: 10 }, scene), mat(PAL.leafA, 0.12, 1, 'soft'), true),
      leafB: proto('leafB', MB.CreateSphere('lb', { diameter: 1.6, segments: 10 }, scene), mat(PAL.leafB, 0.12, 1, 'soft'), true),
      leafC: proto('leafC', MB.CreateSphere('lc', { diameter: 2.0, segments: 10 }, scene), mat(PAL.leafC, 0.14, 1, 'soft'), true),
      bush: proto('bush', MB.CreateSphere('bu', { diameter: 1.2, segments: 8 }, scene), mat(PAL.leafB, 0.12, 1, 'soft'), true)
    };
    PAL.flowers.forEach(function (c, i) { P['fl' + i] = proto('fl' + i, MB.CreateSphere('fl', { diameter: 0.22, segments: 6 }, scene), mat(c, 0.35)); });
    function inst(name, x, y, z, s) { var m = P[name].createInstance(name); m.position.set(x, y, z); if (s) m.scaling.setAll(s); m.isPickable = false; m.freezeWorldMatrix(); return m; }
    function tree(x, z, s, pink) {
      s = s || 1;
      inst('trunk', x, 0.7 * s, z, s);
      inst(pink ? 'leafC' : 'leafA', x, 2.1 * s, z, s);
      inst('leafB', x + 0.5 * s, 2.8 * s, z - 0.3 * s, s);
      block(x, z, 0.7 * s);
    }
    function clearOf(x, z) {
      var d0 = Math.hypot(x, z - 0.5); if (d0 < 11.5) return false;                            // 광장
      if (Math.abs(z + 1.5) < 5.5 && x > 8 && x < 22) return false;                             // 동쪽 길
      if (Math.abs(z - 0.5) < 3 && x < -6 && x > -18) return false;                             // 서쪽 길
      if (Math.abs(x) < 3 && z > 9 && z < 34) return false;                                     // 북쪽 길
      if (Math.hypot(x - 27, z + 2) < 12) return false;                                         // 코스터
      if (Math.hypot(x + 14, z - 1) < 5.5) return false;                                        // 토벌 입구
      if (Math.hypot(x + 15, z - 32) < 9 || Math.hypot(x - 16, z - 31) < 7) return false;      // 관람차 · 하모니아
      var dl = Math.abs((x - 9) * Math.cos(-0.62) - (z - 22) * Math.sin(-0.62)); if (dl < 2.6 && z > 12 && z < 31) return false;
      return Math.hypot(x, z) < ISLAND_R - 2;
    }
    (function () {
      var r = rnd(42), n = 0;
      for (var i = 0; i < 400 && n < 70; i++) {
        var a = r() * Math.PI * 2, d = 10 + r() * (ISLAND_R - 11), x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (!clearOf(x, z)) continue;
        tree(x, z, 0.8 + r() * 0.55, r() < 0.18); n++;
      }
      for (var j = 0; j < 260; j++) {
        var a2 = r() * Math.PI * 2, d2 = 4 + r() * (ISLAND_R - 5), fx = Math.cos(a2) * d2, fz = Math.sin(a2) * d2;
        if (Math.hypot(fx, fz - 0.5) < 10 || !clearOf(fx, fz) && Math.hypot(fx, fz - 0.5) < 12) continue;
        if (Math.hypot(fx, fz) > ISLAND_R - 1) continue;
        inst('fl' + (j % PAL.flowers.length), fx, 0.12, fz);
      }
      for (var k = 0; k < 40; k++) {                                                            // 광장 둘레 덤불
        var a3 = (k / 40) * Math.PI * 2, bx = Math.cos(a3) * 10.6, bz = 0.5 + Math.sin(a3) * 10.6;
        if (Math.abs(bz + 1.5) < 2.4 && bx > 0) continue; if (Math.abs(bz - 0.5) < 2.2 && bx < 0) continue; if (Math.abs(bx) < 2.4 && bz > 0) continue; if (bz < -8) continue;
        inst('bush', bx, 0.4, bz, 0.9 + (k % 3) * 0.12);
      }
    })();

    /* ───────── 광장 전광판 (월드 보스) ───────── */
    var boardTex, boardData = o.board || null;
    (function () {
      var S = PLACES.sign, root = new B.TransformNode('sign', scene); root.position.set(S.x, 0, S.z); root.rotation.y = Math.atan2(-Math.cos(CAM.alpha), -Math.sin(CAM.alpha));          // 판이 카메라를 마주 보게
      [-4.3, 4.3].forEach(function (sx) {
        var post = MB.CreateCylinder('post', { height: 4.2, diameter: 0.5, tessellation: 12 }, scene); post.parent = root; post.position.set(sx, 2.1, 0.3); post.material = mat(PAL.white, 0.2, 1, 'soft'); stat(post, true);
        var cap = MB.CreateSphere('cap', { diameter: 0.7, segments: 10 }, scene); cap.parent = root; cap.position.set(sx, 7.9, 0.3); cap.material = mat(PAL.gold, 0.5); stat(cap);
      });
      var frame = MB.CreateBox('frame', { width: 9.6, height: 5.6, depth: 0.6 }, scene); frame.parent = root; frame.position.set(0, 5.0, 0.3); frame.material = mat(PAL.pink, 0.2, 1, 'soft'); stat(frame, true);
      var face = MB.CreatePlane('face', { width: 9.0, height: 5.0 }, scene); face.parent = root; face.position.set(0, 5.0, -0.02);
      boardTex = new B.DynamicTexture('boardT', { width: 1152, height: 640 }, scene, true);
      var fm = new B.StandardMaterial('boardM', scene); fm.diffuseTexture = boardTex; fm.emissiveTexture = boardTex; fm.disableLighting = true; fm.specularColor = new C3(0, 0, 0);
      face.material = fm; face.isPickable = false;
      for (var i = 0; i < 9; i++) { var bulb = MB.CreateSphere('bl', { diameter: 0.26, segments: 6 }, scene); bulb.parent = root; bulb.position.set(-4 + i, 7.95, 0.3); bulb.material = mat(i % 2 ? PAL.gold : '#ffffff', 1, 1, 'flat'); stat(bulb); }
      [-4.3, -2, 0, 2, 4.3].forEach(function (sx) { var th = root.rotation.y; block(S.x + sx * Math.cos(th) + 0.3 * Math.sin(th), S.z - sx * Math.sin(th) + 0.3 * Math.cos(th), 0.7); });
    })();
    var FONT = "'Jua', 'Apple SD Gothic Neo', sans-serif";
    function drawBoard() {
      var d = boardData; if (!d || !boardTex) return;
      var c = boardTex.getContext(), W = 1152, H = 640;
      c.clearRect(0, 0, W, H);
      var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#4c3f72'); g.addColorStop(1, '#2f2a4e'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = 'rgba(255,255,255,.05)'; for (var y = 0; y < H; y += 8) c.fillRect(0, y, W, 3);
      c.textBaseline = 'middle';
      c.fillStyle = '#ffd36b'; c.font = '44px ' + FONT; c.fillText(d.month + ' 월드 보스', 50, 62);
      c.fillStyle = '#ffffff'; c.font = '76px ' + FONT; c.fillText('「' + d.boss + '」', 40, 140);
      c.textAlign = 'right'; c.fillStyle = d.done ? '#7dffa8' : '#ffb0c8'; c.font = '44px ' + FONT; c.fillText(d.done ? '토벌 완료!' : '남은 날 ' + d.days + '일', W - 50, 62); c.textAlign = 'left';
      // 섬 전체 HP
      var bx = 50, by = 210, bw = W - 100, bh = 58, k = clamp(d.hpLeft / d.hpMax, 0, 1);
      c.fillStyle = 'rgba(255,255,255,.14)'; rr(c, bx, by, bw, bh, 29); c.fill();
      if (k > 0) { var hg = c.createLinearGradient(bx, 0, bx + bw, 0); hg.addColorStop(0, '#ff6f8f'); hg.addColorStop(1, '#ffb36b'); c.fillStyle = hg; rr(c, bx, by, Math.max(bh, bw * k), bh, 29); c.fill(); }
      c.fillStyle = '#fff'; c.font = '34px ' + FONT; c.fillText('섬 전체 HP  ' + fmt(d.hpLeft) + ' / ' + fmt(d.hpMax), bx + 26, by + bh / 2 + 2);
      // 딜 순위
      c.fillStyle = '#ffd36b'; c.font = '36px ' + FONT; c.fillText('이달 딜 순위', 50, 318);
      var rows = (d.top || []).slice(0, 5);
      rows.forEach(function (r, i) {
        var yy = 372 + i * 50, col = i < 3 ? ['#ffd36b', '#e6ecff', '#ffbe8c'][i] : '#cfc6ef';
        c.fillStyle = col; c.font = '34px ' + FONT; c.fillText(r.rank + '위', 60, yy);
        c.fillStyle = '#fff'; c.fillText(r.name, 160, yy);
        c.textAlign = 'right'; c.fillStyle = '#cfc6ef'; c.fillText(fmt(r.dmg), 600, yy); c.textAlign = 'left';
      });
      if (d.me) {
        c.fillStyle = 'rgba(255,159,67,.25)'; rr(c, 650, 344, 452, 120, 26); c.fill();
        c.fillStyle = '#ffb36b'; c.font = '32px ' + FONT; c.fillText('나의 순위', 680, 378);
        c.fillStyle = '#fff'; c.font = '60px ' + FONT; c.fillText(d.me.rank + '위', 680, 432);
        c.textAlign = 'right'; c.fillStyle = '#ffe4c8'; c.font = '34px ' + FONT; c.fillText(fmt(d.me.dmg), 1080, 432); c.textAlign = 'left';
        c.fillStyle = '#cfc6ef'; c.font = '28px ' + FONT; c.fillText('가까이 가서 E 로 크게 보기', 660, 520);
      }
      boardTex.update();
    }
    function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    if (document.fonts && document.fonts.load) document.fonts.load('40px Jua').then(function () { if (alive) drawBoard(); }).catch(function () {});

    /* ───────── 토벌 입구 (광장 서쪽) ───────── */
    var portal;
    (function () {
      var G = PLACES.gate, root = new B.TransformNode('gate', scene); root.position.set(G.x, 0, G.z); root.rotation.y = Math.PI / 2 - 0.25;
      [-2.2, 2.2].forEach(function (sx) {
        var pl = MB.CreateCylinder('pil', { height: 4.4, diameter: 1.0, tessellation: 14 }, scene); pl.parent = root; pl.position.set(sx, 2.2, 0); pl.material = mat(PAL.lav, 0.18, 1, 'soft'); stat(pl, true);
        var cap = MB.CreateSphere('pc', { diameter: 1.2, segments: 10 }, scene); cap.parent = root; cap.position.set(sx, 4.6, 0); cap.material = mat(PAL.white, 0.25, 1, 'soft'); stat(cap, true);
        block(G.x + sx * Math.cos(root.rotation.y), G.z - sx * Math.sin(root.rotation.y), 0.75);
      });
      var arch = MB.CreateTorus('arch', { diameter: 4.4, thickness: 0.7, tessellation: 36 }, scene); arch.parent = root; arch.rotation.x = Math.PI / 2; arch.position.y = 4.4; arch.scaling.z = 0.6; arch.material = mat(PAL.lav, 0.2, 1, 'soft'); stat(arch, true);
      var t = new B.DynamicTexture('portalT', { width: 256, height: 256 }, scene, true), c = t.getContext();
      var g = c.createRadialGradient(128, 128, 10, 128, 128, 128); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#d6c6ff'); g.addColorStop(0.75, '#8f6bff'); g.addColorStop(1, 'rgba(120,80,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 6; for (var i = 0; i < 5; i++) { c.beginPath(); c.arc(128, 128, 20 + i * 20, i, i + 2.4); c.stroke(); }
      t.update(); t.hasAlpha = true;
      var pm = new B.StandardMaterial('portalM', scene); pm.diffuseTexture = t; pm.emissiveTexture = t; pm.opacityTexture = t; pm.disableLighting = true; pm.backFaceCulling = false;
      portal = MB.CreateDisc('portal', { radius: 2.0, tessellation: 40 }, scene); portal.parent = root; portal.position.y = 2.6; portal.material = pm; portal.isPickable = false;
      var sign = MB.CreateBox('gsign', { width: 2.4, height: 0.7, depth: 0.12 }, scene); sign.parent = root; sign.position.set(0, 5.6, 0); sign.material = mat(PAL.portal, 0.3); stat(sign);
    })();

    /* ───────── 롤러코스터 구역 + 점검대 ───────── */
    var coasterCar, coasterPath = [];
    (function () {
      var cx = 28, cz = -2, n = 120;
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2;
        coasterPath.push(new V3(cx + Math.cos(a) * 9.5, 2.2 + Math.sin(a * 2) * 1.4 + Math.sin(a * 3 + 1) * 0.9 + 0.6, cz + Math.sin(a) * 6.5));
      }
      coasterPath.push(coasterPath[0].clone());
      [-0.32, 0.32].forEach(function (off) {
        var pts = coasterPath.map(function (p, i) { var q = coasterPath[(i + 1) % n], d = q.subtract(p).normalize(), side = new V3(-d.z, 0, d.x); return p.add(side.scale(off)); });
        var tube = MB.CreateTube('rail', { path: pts, radius: 0.1, tessellation: 8 }, scene); tube.material = mat(PAL.rail, 0.25); stat(tube, true);
      });
      for (var s = 0; s < n; s += 6) {
        var p = coasterPath[s], sp = MB.CreateCylinder('sup', { height: p.y, diameter: 0.22, tessellation: 8 }, scene); sp.position.set(p.x, p.y / 2, p.z); sp.material = mat(PAL.support, 0.25); stat(sp, true);
        var tie = MB.CreateBox('tie', { width: 0.9, height: 0.08, depth: 0.22 }, scene); tie.position.copyFrom(p); tie.position.y -= 0.1;
        var q2 = coasterPath[s + 1]; tie.rotation.y = Math.atan2(q2.x - p.x, q2.z - p.z); tie.material = mat('#c98a56', 0.1); stat(tie, true);
      }
      coasterCar = new B.TransformNode('car', scene);
      var body = MB.CreateCapsule('cb', { height: 1.8, radius: 0.46, tessellation: 16 }, scene); body.parent = coasterCar; body.rotation.x = Math.PI / 2; body.scaling.set(1.05, 1, 0.66); body.position.y = 0.4; body.material = mat('#ff8f6b', 0.15, 1, 'soft'); caster(body); body.isPickable = false;
      var band = MB.CreateTorus('cbd', { diameter: 1.0, thickness: 0.12, tessellation: 20 }, scene); band.parent = coasterCar; band.scaling.set(1.02, 1, 1.8); band.position.y = 0.52; band.material = mat('#fff3e0', 0.25); band.isPickable = false;
      block(cx, cz, 10.5);
      // 점검대: 작은 판매대 + 화면 + 차양
      var D = PLACES.coaster, desk = new B.TransformNode('desk', scene); desk.position.set(D.x, 0, D.z); desk.rotation.y = -Math.PI / 2 - 0.5;
      var ctr = MB.CreateBox('ctr', { width: 2.8, height: 1.1, depth: 1.1 }, scene); ctr.parent = desk; ctr.position.y = 0.55; ctr.material = mat(PAL.white, 0.2, 1, 'soft'); stat(ctr, true);
      var stripe = MB.CreateBox('str', { width: 2.84, height: 0.22, depth: 1.14 }, scene); stripe.parent = desk; stripe.position.y = 0.85; stripe.material = mat(PAL.rail, 0.25); stat(stripe);
      var scr = MB.CreateBox('scr', { width: 1.1, height: 0.7, depth: 0.08 }, scene); scr.parent = desk; scr.position.set(0, 1.55, 0.2); scr.rotation.x = -0.25; scr.material = mat('#9ff0ff', 0.8); stat(scr);
      [-1.25, 1.25].forEach(function (sx) { var pole = MB.CreateCylinder('pole', { height: 2.6, diameter: 0.12 }, scene); pole.parent = desk; pole.position.set(sx, 1.3, 0.45); pole.material = mat(PAL.white, 0.2); stat(pole, true); });
      var awn = MB.CreateBox('awn', { width: 3.0, height: 0.14, depth: 1.6 }, scene); awn.parent = desk; awn.position.set(0, 2.62, 0.2); awn.rotation.x = 0.14; awn.material = mat('#ffd166', 0.25, 1, 'soft'); stat(awn, true);
      block(D.x + 0.6, D.z - 0.5, 1.2);
    })();

    /* ───────── 풍경: 먼 관람차 · 하모니아 ───────── */
    var wheel, rings = [];
    (function () {
      var root = new B.TransformNode('wheelRoot', scene); root.position.set(-15, 0, 32); root.rotation.y = -Math.PI / 4;
      [-1, 1].forEach(function (sd) { [-1, 1].forEach(function (sx) { var l = MB.CreateCylinder('leg', { height: 12.5, diameter: 0.45 }, scene); l.parent = root; l.position.set(sx * 2.6, 5.8, sd * 1.0); l.rotation.z = -sx * 0.4; l.material = mat(PAL.white, 0.3); stat(l, true); }); });
      wheel = new B.TransformNode('wheel', scene); wheel.parent = root; wheel.position.y = 11.5;
      var rim = MB.CreateTorus('rim', { diameter: 15, thickness: 0.36, tessellation: 64 }, scene); rim.parent = wheel; rim.rotation.x = Math.PI / 2; rim.material = mat(PAL.pink, 0.3); rim.isPickable = false; caster(rim);
      for (var i = 0; i < 12; i++) {
        var a = (i / 12) * Math.PI * 2;
        var sp = MB.CreateCylinder('sp', { height: 7.5, diameter: 0.12 }, scene); sp.parent = wheel; sp.rotation.z = a; sp.position.set(-Math.sin(a) * 3.75, Math.cos(a) * 3.75, 0); sp.material = mat(PAL.white, 0.3); sp.isPickable = false;
        var gd = MB.CreateSphere('gd', { diameter: 1.4, segments: 10 }, scene); gd.parent = wheel; gd.position.set(-Math.sin(a) * 7.5, Math.cos(a) * 7.5, 0); gd.material = mat(PAL.gond[i % PAL.gond.length], 0.25, 1, 'soft'); gd.isPickable = false; caster(gd);
      }
      var hub = MB.CreateSphere('hb', { diameter: 1.3 }, scene); hub.parent = wheel; hub.material = mat(PAL.gold, 0.4); hub.isPickable = false;
      block(-15, 32, 5);

      var h = new B.TransformNode('harmonia', scene); h.position.set(16, 0, 31);
      [[4.2, 3.4, 2.2], [3.2, 2.4, 3.4], [2.2, 1.6, 3.2], [1.4, 0.8, 3.0]].reduce(function (y, s) {
        var c = MB.CreateCylinder('ht', { height: s[2], diameterBottom: s[0], diameterTop: s[1], tessellation: 24 }, scene); c.parent = h; c.position.y = y + s[2] / 2; c.material = mat(PAL.white, 0.25, 1, 'soft'); stat(c, true);
        return y + s[2];
      }, 0);
      var cry = MB.CreatePolyhedron('cry', { type: 1, size: 1.0 }, scene); cry.parent = h; cry.position.y = 13.4; cry.scaling.y = 1.6; cry.material = mat(PAL.teal, 0.9); cry.isPickable = false;
      for (var r = 0; r < 3; r++) { var rg = MB.CreateTorus('hr', { diameter: 4.4 + r * 1.6, thickness: 0.16, tessellation: 40 }, scene); rg.parent = h; rg.position.y = 5 + r * 2.6; rg.material = mat(PAL.teal, 0.85); rg.isPickable = false; rings.push(rg); }
      rings.push(cry);
      block(16, 31, 3.2);
    })();

    /* ───────── 이름표 · 말풍선 · 튀는 글자 (DOM) ───────── */
    function project(v) {
      var w = engine.getRenderWidth(), h = engine.getRenderHeight();
      var p = V3.Project(v, B.Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(w, h));
      var k = canvas.clientWidth / w;
      return { x: p.x * k, y: p.y * k, ok: p.z > 0 && p.z < 1 };
    }
    var tags = [];
    function tag(html, cls, get) { var d = document.createElement('div'); d.className = 'hub-tag ' + (cls || ''); d.innerHTML = html; layer.appendChild(d); var t = { el: d, get: get }; tags.push(t); return t; }
    Object.keys(PLACES).forEach(function (k) {
      var p = PLACES[k]; if (!p.label) return;
      var y = k === 'sign' ? 8.9 : k === 'gate' ? 6.6 : 3.6;
      var v = new V3(p.x, y, p.z); tag('<span class="hub-place">' + esc(p.label) + '</span>', 'place', function () { return v; });
    });
    [['관람차', new V3(-15, 21, 32)], ['하모니아', new V3(16, 16, 31)]].forEach(function (x) { tag('<span class="hub-place far">' + x[0] + '</span>', 'place', function () { return x[1]; }); });
    var pops = [];
    function pop(v, text, cls) { var d = document.createElement('div'); d.className = 'hub-pop ' + (cls || ''); d.textContent = text; layer.appendChild(d); pops.push({ el: d, p: v.clone(), t: 0 }); }

    /* ───────── 아이(캐릭터): 큰 머리 · 동글 몸 ───────── */
    var HAIRS = ['#6a4a3a', '#3f3550', '#a8673f', '#2f2a3a', '#d8995a'];
    function chibi(color, hair, scale) {
      var root = new B.TransformNode('kid', scene), bodyN = new B.TransformNode('kb', scene); bodyN.parent = root;
      var body = MB.CreateCapsule('kbody', { height: 1.05, radius: 0.38, tessellation: 14 }, scene); body.parent = bodyN; body.position.y = 0.62; body.material = mat(color, 0.18, 1, 'soft');
      var head = MB.CreateSphere('khead', { diameter: 1.05, segments: 16 }, scene); head.parent = bodyN; head.position.y = 1.5; head.material = mat(PAL.skin, 0.2);
      var hr = MB.CreateSphere('khair', { diameter: 1.12, segments: 16, slice: 0.55 }, scene); hr.parent = bodyN; hr.position.set(0, 1.56, -0.04); hr.rotation.x = -0.35; hr.material = mat(hair, 0.12);
      [-0.19, 0.19].forEach(function (sx) {
        var e = MB.CreateSphere('keye', { diameter: 0.13, segments: 8 }, scene); e.parent = bodyN; e.position.set(sx, 1.48, 0.47); e.scaling.y = 1.35; e.material = mat('#3a2f48', 0, 1, 'flat');
        var ck = MB.CreateSphere('kck', { diameter: 0.14, segments: 6 }, scene); ck.parent = bodyN; ck.position.set(sx * 1.55, 1.34, 0.42); ck.scaling.z = 0.4; ck.material = mat('#ffa3b5', 0.5);
      });
      var feet = [-0.17, 0.17].map(function (sx) { var f = MB.CreateSphere('kft', { diameter: 0.3, segments: 8 }, scene); f.parent = root; f.position.set(sx, 0.12, 0.05); f.scaling.z = 1.3; f.material = mat('#5d4f75', 0.1); return f; });
      var blob = MB.CreateDisc('kshadow', { radius: 0.55, tessellation: 20 }, scene); blob.parent = root; blob.rotation.x = Math.PI / 2; blob.position.y = 0.05; blob.material = mat('#3a5a30', 0, 0.22, 'flat'); blob.isPickable = false;
      root.getChildMeshes().forEach(function (m) { m.isPickable = false; if (m !== blob) caster(m); });
      if (scale) root.scaling.setAll(scale);
      return { root: root, body: bodyN, feet: feet, t: Math.random() * 10 };
    }

    /* ───────── 나 · 봇 ───────── */
    var me = { name: o.me.name, level: o.me.level || 7, x: PLACES.spawn.x, z: PLACES.spawn.z, face: Math.PI * 0.8, target: null, speed: 7.5, dash: null, av: chibi(o.me.color, HAIRS[0], 1.05), moving: false };
    me.tag = tag('', 'me', function () { return new V3(me.x, 2.75, me.z); });
    function meTag() { me.tag.el.innerHTML = '<span class="hub-nm" style="--pc:' + o.me.color + '">' + esc(me.name) + ' <b>Lv' + me.level + '</b></span><span class="hub-say"></span>'; }
    meTag();
    var bots = (o.bots || []).map(function (b, i) {
      var r = rnd(100 + i), a = r() * Math.PI * 2, d = 6 + r() * 14;
      var bot = { name: b.name, level: b.level, color: b.color, x: Math.cos(a) * d, z: Math.sin(a) * d, face: r() * 6, target: null, wait: r() * 2, speed: 3.6 + r(), av: chibi(b.color, HAIRS[(i + 1) % HAIRS.length], 1), r: r, line: b.line, moving: false };
      if (!clearOf(bot.x, bot.z) && Math.hypot(bot.x, bot.z - 0.5) < 3) { bot.x = 6; bot.z = -6; }
      bot.tag = tag('<span class="hub-nm" style="--pc:' + b.color + '">' + esc(b.name) + ' <b>Lv' + b.level + '</b></span><span class="hub-say"></span>', 'bot', function () { return new V3(bot.x, 2.6, bot.z); });
      return bot;
    });
    function say(ent, text, ms) {
      var el = ent.tag.el.querySelector('.hub-say'); if (!el) return;
      el.textContent = text; el.classList.add('on'); clearTimeout(ent.sayT); ent.sayT = setTimeout(function () { el.classList.remove('on'); }, ms || 3200);
    }

    /* ───────── 작은 이상 현상 (반짝 깨진 빛 덩어리) ───────── */
    var MOBC = ['#b48cff', '#7fe0ff', '#ff9fd0'];
    function mobSpot(r) {
      for (var i = 0; i < 40; i++) {
        var a = r() * Math.PI * 2, d = 5 + r() * 18, x = Math.cos(a) * d, z = Math.sin(a) * d - 2;
        if (Math.hypot(x, z - 0.5) < 3.5 || Math.hypot(x - 27, z + 2) < 11.5 || Math.hypot(x + 14, z - 1) < 3.5) continue;
        if (blocks.some(function (b) { return Math.hypot(x - b.x, z - b.z) < b.r + 0.6; })) continue;
        return { x: x, z: z };
      }
      return { x: 6, z: -8 };
    }
    var mobR = rnd(9);
    function makeMob(i) {
      var c = MOBC[i % MOBC.length], root = new B.TransformNode('mob', scene);
      root.scaling.setAll(1.35); var body = MB.CreateSphere('mb', { diameter: 0.95, segments: 14 }, scene); body.parent = root; body.material = mat(c, 0.55, 0.92, 'soft');
      var core = MB.CreateSphere('mcore', { diameter: 0.5, segments: 10 }, scene); core.parent = root; core.material = mat('#ffffff', 0.9, 0.8, 'flat');
      [-0.16, 0.16].forEach(function (sx) { var e = MB.CreateSphere('me', { diameter: 0.15, segments: 6 }, scene); e.parent = root; e.position.set(sx, 0.08, 0.42); e.scaling.y = 1.4; e.material = mat('#2f2340', 0, 1, 'flat'); });
      var bits = [0, 1, 2].map(function (k) { var bb = MB.CreateBox('mbit', { size: 0.18 }, scene); bb.parent = root; bb.material = mat(MOBC[(i + k + 1) % MOBC.length], 0.8, 1, 'flat'); return bb; });
      var sh = MB.CreateDisc('msh', { radius: 0.4, tessellation: 16 }, scene); sh.rotation.x = Math.PI / 2; sh.material = mat('#3a5a30', 0, 0.2, 'flat'); sh.isPickable = false;
      root.getChildMeshes().forEach(function (m) { m.isPickable = false; });
      var sp = mobSpot(mobR);
      return { root: root, body: body, bits: bits, sh: sh, x: sp.x, z: sp.z, hp: 2, maxHp: 2, dead: 0, t: mobR() * 10, vx: 0, vz: 0, flash: 0, glitch: 0, color: c };
    }
    var mobs = []; for (var mi = 0; mi < 7; mi++) mobs.push(makeMob(mi));

    /* ───────── 파편 · 고리 · 폭죽 ───────── */
    var parts = [], rippl = [], shake = 0;
    function burst(x, y, z, hex, n, power, grav) {
      var m = mat(hex, 0.6, 1, 'flat');
      for (var i = 0; i < n; i++) {
        var b = MB.CreateSphere('pt', { diameter: 0.12 + Math.random() * 0.16, segments: 4 }, scene); b.material = m; b.position.set(x, y, z); b.isPickable = false;
        var a = Math.random() * Math.PI * 2, el = Math.random() * Math.PI - Math.PI / 2, sp = (0.6 + Math.random()) * (power || 1);
        parts.push({ m: b, v: new V3(Math.cos(a) * Math.cos(el) * sp * 3, (1.5 + Math.random() * 3) * (power || 1), Math.sin(a) * Math.cos(el) * sp * 3), life: 0.6 + Math.random() * 0.5, g: grav == null ? 9 : grav });
      }
    }
    function ripple(x, z, hex, size) { var r = MB.CreateTorus('rp', { diameter: 1, thickness: 0.08, tessellation: 28 }, scene); r.position.set(x, 0.2, z); r.material = mat(hex, 0, 1, 'flat'); r.isPickable = false; rippl.push({ m: r, t: 0, size: size || 2.5 }); }

    /* ───────── 맞히기: 스킬 · 기본 공격이 작은 이상 현상에만 닿는다 ───────── */
    function hitMobs(test, dmg, by, kx, kz) {
      var n = 0;
      mobs.forEach(function (mb) {
        if (mb.dead || !test(mb.x, mb.z)) return;
        mb.hp -= dmg; mb.flash = 0.12; n++;
        var dx = mb.x - kx, dz = mb.z - kz, dl = Math.hypot(dx, dz) || 1; mb.vx += dx / dl * 7; mb.vz += dz / dl * 7;
        pop(new V3(mb.x, 1.6, mb.z), mb.hp <= 0 ? '퐁!' : '탁!', mb.hp <= 0 ? 'gold' : '');
        if (mb.hp <= 0) {
          mb.dead = 4; mb.root.setEnabled(false); mb.sh.setEnabled(false);
          burst(mb.x, 0.9, mb.z, mb.color, 16, 1.1); burst(mb.x, 0.9, mb.z, '#ffffff', 8, 0.8); ripple(mb.x, mb.z, mb.color, 3);
          shake = Math.max(shake, 0.12);
          if (o.onMobPop) o.onMobPop({ x: mb.x, z: mb.z, by: by });
        }
      });
      return n;
    }
    function segDist(px, pz, ax, az, bx, bz) { var vx = bx - ax, vz = bz - az, L = vx * vx + vz * vz || 1, t = clamp(((px - ax) * vx + (pz - az) * vz) / L, 0, 1); return Math.hypot(px - (ax + vx * t), pz - (az + vz * t)); }

    var RANGE = { dash: 7, bubble: 9, whirl: 0, tide: 11 };
    function aimFor(ent, id) {
      var dx = Math.sin(ent.face), dz = Math.cos(ent.face), r = RANGE[id] || 6;
      if (ent === me && aim && id !== 'whirl') { var ax = aim.x - me.x, az = aim.z - me.z, d = Math.hypot(ax, az); if (d > 0.8) { dx = ax / d; dz = az / d; me.face = Math.atan2(dx, dz); if (id === 'bubble') r = clamp(d, 3, RANGE.bubble); } }
      return { x: ent.x + dx * r, z: ent.z + dz * r, dx: dx, dz: dz };
    }
    function cast(id, tier, co) {
      co = co || {}; var ent = co.by || me, t = aimFor(ent, id), hitDone = false;
      var from = new V3(ent.x, 1.0, ent.z), to = new V3(t.x, 1.0, t.z);
      if (id === 'whirl') to = from.clone();
      var tierK = 1 + (tier - 1) * 0.35;
      function doHit() {
        if (hitDone || co.noHit) return; hitDone = true;
        var dmg = id === 'tide' || id === 'bubble' ? 2 : 1, test;
        if (id === 'dash') test = function (x, z) { return segDist(x, z, from.x, from.z, to.x, to.z) < 1.7 * tierK; };
        else if (id === 'bubble') test = function (x, z) { return Math.hypot(x - to.x, z - to.z) < 2.6 * tierK; };
        else if (id === 'whirl') { dmg = 2; test = function (x, z) { return Math.hypot(x - from.x, z - from.z) < 3.4 * tierK; }; }
        else test = function (x, z) { return segDist(x, z, from.x, from.z, to.x, to.z) < 2.2 * tierK; };
        var n = hitMobs(test, dmg, ent === me ? 'me' : 'bot', id === 'whirl' ? from.x : ent.x, id === 'whirl' ? from.z : ent.z);
        if (n && ent === me) shake = Math.max(shake, 0.18);
      }
      var res = { duration: 0.5 };
      try { res = (o.fx && o.fx.cast(scene, { id: id, tier: tier, from: from, to: to, color: o.skillColor ? o.skillColor(id) : undefined, scale: 1, onHit: function () { doHit(); } })) || res; }
      catch (e) { console.warn('[Hub] 스킬 이펙트', e); }
      var dur = Math.max(0.2, +res.duration || 0.5);
      setTimeout(doHit, Math.min(dur, 1.2) * 1000 + 60);               // 이펙트가 onHit 을 안 불러도 맞는다
      if (id === 'dash' && !co.noMove) { var dd = clampToIsland(t.x, t.z); ent.dash = { fx: ent.x, fz: ent.z, tx: dd.x, tz: dd.z, t: 0, d: 0.32 }; ent.target = null; }
      if (ent === me) shake = Math.max(shake, 0.06 + tier * 0.03);
      return dur;
    }
    function attack() {
      var t = aimFor(me, 'basic'), x = me.x + t.dx * 1.6, z = me.z + t.dz * 1.6;
      burst(x, 1.0, z, '#9fe8ff', 7, 0.6); burst(x, 1.0, z, '#ffffff', 4, 0.5); ripple(x, z, '#9fe8ff', 1.6);
      me.av.body.scaling.set(1.15, 0.88, 1.15); me.punch = 0.12;
      var n = hitMobs(function (mx, mz) { return Math.hypot(mx - x, mz - z) < 1.7; }, 1, 'me', me.x, me.z);
      if (n) shake = Math.max(shake, 0.1);
      return n;
    }
    function clampToIsland(x, z) {
      var d = Math.hypot(x, z), R = ISLAND_R - 1.5; if (d > R) { x *= R / d; z *= R / d; }
      return { x: x, z: z };
    }

    /* ───────── 입력: 왼쪽 클릭(누르고 있으면 계속) 걷기 · 방향키 · 오른쪽 클릭 = 기본 공격 ───────── */
    var aim = null, holding = false, keys = {};
    function groundAt(px, py) {
      var r = scene.createPickingRay(px, py, B.Matrix.Identity(), cam), dy = r.direction.y; if (Math.abs(dy) < 1e-4) return null;
      var t = (0 - r.origin.y) / dy; if (t < 0) return null;
      return { x: r.origin.x + r.direction.x * t, z: r.origin.z + r.direction.z * t };
    }
    function ptr(e) { var rc = canvas.getBoundingClientRect(), k = engine.getRenderWidth() / rc.width; return groundAt((e.clientX - rc.left) * k, (e.clientY - rc.top) * k); }
    var marker = MB.CreateTorus('mark', { diameter: 0.9, thickness: 0.1, tessellation: 24 }, scene); marker.material = mat('#ffffff', 0, 0.85, 'flat'); marker.isPickable = false; marker.setEnabled(false);
    var markT = 0;
    on(canvas, 'pointerdown', function (e) {
      if (!inputOn) return;
      var g = ptr(e); if (!g) return; aim = g;
      if (e.button === 2) { if (o.onAttack) o.onAttack(); else attack(); return; }
      if (e.button !== 0) return;
      holding = true; setTarget(g, true);
      try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* */ }
    });
    on(canvas, 'pointermove', function (e) { var g = ptr(e); if (g) aim = g; if (holding && inputOn && g) setTarget(g, false); });
    on(canvas, 'pointerup', function () { holding = false; });
    on(canvas, 'contextmenu', function (e) { e.preventDefault(); });
    function setTarget(g, mark) {
      var c = clampToIsland(g.x, g.z); me.target = c;
      if (mark) { marker.position.set(c.x, 0.12, c.z); marker.setEnabled(true); markT = 0.5; }
    }
    var KEYS = { ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };
    on(window, 'keydown', function (e) { if (KEYS[e.code] && inputOn) { keys[e.code] = true; e.preventDefault(); } });
    on(window, 'keyup', function (e) { if (KEYS[e.code]) keys[e.code] = false; });
    on(window, 'blur', function () { keys = {}; holding = false; });

    /* ───────── 걷기 · 장애물 밀어내기 ───────── */
    function pushOut(ent) {
      blocks.forEach(function (b) { var dx = ent.x - b.x, dz = ent.z - b.z, d = Math.hypot(dx, dz), R = b.r + 0.45; if (d < R && d > 1e-4) { ent.x = b.x + dx / d * R; ent.z = b.z + dz / d * R; } });
      var c = clampToIsland(ent.x, ent.z); ent.x = c.x; ent.z = c.z;
    }
    function stepToward(ent, tx, tz, sp, dt) {
      var dx = tx - ent.x, dz = tz - ent.z, d = Math.hypot(dx, dz);
      if (d < 0.15) return true;
      var s = Math.min(d, sp * dt); ent.x += dx / d * s; ent.z += dz / d * s;
      var want = Math.atan2(dx, dz), df = Math.atan2(Math.sin(want - ent.face), Math.cos(want - ent.face)); ent.face += df * Math.min(1, dt * 14);
      return false;
    }
    function animKid(ent, dt) {
      var a = ent.av; a.t += dt * (ent.moving ? 11 : 2.2);
      a.root.position.set(ent.x, 0, ent.z); a.root.rotation.y = ent.face;
      var bob = ent.moving ? Math.abs(Math.sin(a.t)) * 0.14 : Math.sin(a.t) * 0.03;
      a.body.position.y = bob;
      a.feet[0].position.z = 0.05 + (ent.moving ? Math.sin(a.t) * 0.22 : 0); a.feet[1].position.z = 0.05 - (ent.moving ? Math.sin(a.t) * 0.22 : 0);
      if (ent.punch > 0) { ent.punch -= dt; if (ent.punch <= 0) a.body.scaling.set(1, 1, 1); }
    }

    /* ───────── 매 장면 ───────── */
    var last = performance.now(), botCastT = 4, chatT = 2.5, carT = 0, nearId = null;
    function nearest() {
      var best = null, bd = 1e9;
      Object.keys(PLACES).forEach(function (k) { var p = PLACES[k]; if (!p.r) return; var d = Math.hypot(me.x - p.nx, me.z - p.nz); if (d < p.r && d < bd) { bd = d; best = k; } });
      return best;
    }
    function frame() {
      var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (paused) return;
      // 나
      me.moving = false;
      if (me.dash) {
        me.dash.t += dt / me.dash.d; var k = clamp(me.dash.t, 0, 1), e = 1 - Math.pow(1 - k, 3);
        me.x = me.dash.fx + (me.dash.tx - me.dash.fx) * e; me.z = me.dash.fz + (me.dash.tz - me.dash.fz) * e; me.moving = true;
        if (k >= 1) me.dash = null;
      } else if (inputOn) {
        var kx = 0, kz = 0, fx = -Math.cos(cam.alpha), fz = -Math.sin(cam.alpha);
        if (keys.ArrowUp) { kx += fx; kz += fz; } if (keys.ArrowDown) { kx -= fx; kz -= fz; }
        if (keys.ArrowRight) { kx += fz; kz -= fx; } if (keys.ArrowLeft) { kx -= fz; kz += fx; }
        if (kx || kz) { var kl = Math.hypot(kx, kz); me.target = null; stepToward(me, me.x + kx / kl * 2, me.z + kz / kl * 2, me.speed, dt); me.moving = true; }
        else if (me.target) { if (stepToward(me, me.target.x, me.target.z, me.speed, dt)) me.target = null; else me.moving = true; }
      }
      pushOut(me); animKid(me, dt);
      // 봇
      bots.forEach(function (b) {
        b.moving = false;
        if (b.dash) { b.dash.t += dt / b.dash.d; var kk = clamp(b.dash.t, 0, 1); b.x = b.dash.fx + (b.dash.tx - b.dash.fx) * kk; b.z = b.dash.fz + (b.dash.tz - b.dash.fz) * kk; b.moving = true; if (kk >= 1) b.dash = null; }
        else if (b.wait > 0) b.wait -= dt;
        else if (!b.target) { var a = b.r() * Math.PI * 2, d = 4 + b.r() * 22, tx = Math.cos(a) * d, tz = Math.sin(a) * d - 2; if (Math.hypot(tx - 27, tz + 2) > 11 && Math.hypot(tx, tz) < ISLAND_R - 6) b.target = { x: tx, z: tz }; }
        else if (stepToward(b, b.target.x, b.target.z, b.speed, dt)) { b.target = null; b.wait = 1 + b.r() * 3; }
        else b.moving = true;
        pushOut(b); animKid(b, dt);
      });
      botCastT -= dt;
      if (botCastT <= 0 && bots.length) { botCastT = 3.5 + Math.random() * 3.5; botCast(); }
      chatT -= dt;
      if (chatT <= 0 && bots.length) { chatT = 3 + Math.random() * 3; var cb = bots[Math.floor(Math.random() * bots.length)]; if (o.chat) say(cb, o.chat[Math.floor(Math.random() * o.chat.length)]); }
      // 작은 이상 현상
      mobs.forEach(function (mb) {
        if (mb.dead) { mb.dead -= dt; if (mb.dead <= 0) { mb.dead = 0; var sp = mobSpot(mobR); mb.x = sp.x; mb.z = sp.z; mb.hp = mb.maxHp; mb.root.setEnabled(true); mb.sh.setEnabled(true); mb.root.scaling.setAll(0.01); mb.spawn = 0; } return; }
        mb.t += dt; mb.x += mb.vx * dt; mb.z += mb.vz * dt; mb.vx *= Math.pow(0.02, dt); mb.vz *= Math.pow(0.02, dt);
        mb.x += Math.sin(mb.t * 0.7 + mb.color.length) * dt * 0.9; mb.z += Math.cos(mb.t * 0.55) * dt * 0.9;
        var c = clampToIsland(mb.x, mb.z); mb.x = c.x; mb.z = c.z;
        mb.glitch -= dt; if (mb.glitch <= 0) mb.glitch = 0.8 + Math.random() * 1.8;
        var jit = mb.glitch < 0.12 ? (Math.random() - 0.5) * 0.35 : 0;
        if (mb.spawn != null) { mb.spawn += dt * 3; mb.root.scaling.setAll(clamp(mb.spawn, 0.01, 1) * 1.35); if (mb.spawn >= 1) mb.spawn = null; }
        mb.root.position.set(mb.x + jit, 0.9 + Math.sin(mb.t * 3) * 0.18, mb.z);
        mb.root.rotation.y = Math.atan2(cam.position.x - mb.x, cam.position.z - mb.z);
        mb.bits.forEach(function (bb, i) { var a = mb.t * 2.4 + i * 2.1; bb.position.set(Math.cos(a) * 0.72, Math.sin(mb.t * 4 + i) * 0.25, Math.sin(a) * 0.72); bb.rotation.set(mb.t * 3, mb.t * 2, 0); bb.isVisible = mb.glitch > 0.08 || i % 2 === 0; });
        mb.sh.position.set(mb.x, 0.06, mb.z);
        if (mb.flash > 0) { mb.flash -= dt; mb.body.scaling.setAll(1.25); mb.body.material = mat('#ffffff', 1, 1, 'flat'); }
        else { mb.body.scaling.set(1 + Math.sin(mb.t * 6) * 0.05, 1 - Math.sin(mb.t * 6) * 0.05, 1); mb.body.material = mat(mb.color, 0.55, 0.92, 'soft'); }
      });
      // 풍경
      wheel.rotation.z += dt * 0.12; rings.forEach(function (r, i) { r.rotation.y += dt * (0.4 + i * 0.25); }); portal.rotation.z += dt * 0.8;
      carT = (carT + dt * 0.09) % 1; var ci = carT * (coasterPath.length - 1), i0 = Math.floor(ci), p0 = coasterPath[i0], p1 = coasterPath[i0 + 1];
      coasterCar.position.copyFrom(V3.Lerp(p0, p1, ci - i0)); coasterCar.position.y += 0.1; coasterCar.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      if (markT > 0) { markT -= dt; marker.scaling.setAll(1 + (0.5 - markT) * 1.2); marker.visibility = markT * 2; if (markT <= 0) marker.setEnabled(false); }
      // 파편 · 고리
      parts = parts.filter(function (p) { p.life -= dt; p.v.y -= p.g * dt; p.m.position.addInPlace(p.v.scale(dt)); if (p.m.position.y < 0.1 && p.g > 0) { p.m.position.y = 0.1; p.v.y *= -0.4; p.v.x *= 0.7; p.v.z *= 0.7; } p.m.scaling.setAll(clamp(p.life * 2, 0.01, 1)); if (p.life <= 0) { p.m.dispose(); return false; } return true; });
      rippl = rippl.filter(function (r) { r.t += dt / 0.4; var s = 0.4 + r.t * r.size; r.m.scaling.set(s, 1, s); r.m.visibility = Math.max(0, 1 - r.t); if (r.t >= 1) { r.m.dispose(); return false; } return true; });
      // 카메라: 나를 부드럽게 따라감 + 흔들림
      cam.radius += (camGoal.radius - cam.radius) * Math.min(1, dt * 3);
      cam.beta += (camGoal.beta - cam.beta) * Math.min(1, dt * 3);
      var tg = cam.target, gx = me.x, gz = me.z;
      tg.x += (gx - tg.x) * Math.min(1, dt * 5); tg.z += (gz - tg.z) * Math.min(1, dt * 5); tg.y += (camGoal.lift - tg.y) * Math.min(1, dt * 3);
      if (shake > 0) { shake = Math.max(0, shake - dt); var sk = shake * 0.9; cam.alpha = CAM.alpha + (Math.random() - 0.5) * sk * 0.05; tg.y += (Math.random() - 0.5) * sk; } else cam.alpha = CAM.alpha;
      // 가까운 곳
      var nn = nearest(); if (nn !== nearId) { nearId = nn; if (o.onNear) o.onNear(nn); }
      scene.render();
      // 글자
      tags.forEach(function (t) { var s = project(t.get()); t.el.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px)'; t.el.style.visibility = s.ok ? '' : 'hidden'; });
      pops = pops.filter(function (pp) {
        pp.t += dt; var s = project(pp.p.add(new V3(0, pp.t * 1.6, 0)));
        pp.el.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px) scale(' + (1 + Math.max(0, 0.3 - pp.t) * 1.8) + ')'; pp.el.style.opacity = String(Math.max(0, 1 - pp.t / 0.8));
        if (pp.t > 0.8) { pp.el.remove(); return false; } return true;
      });
    }
    function botCast() {
      if (!bots.length) return;
      var b = bots[Math.floor(Math.random() * bots.length)], ids = ['dash', 'bubble', 'whirl', 'tide'], id = ids[Math.floor(Math.random() * ids.length)];
      if (Math.hypot(b.x - me.x, b.z - me.z) > 26) return;
      cast(id, 3, { by: b, noHit: true });
      if (Math.random() < 0.5) say(b, ['만렙 소용돌이 봐 봐!', '해일 Lv10 찍었다!', '물살 돌진 최고 단계~', '물방울 폭탄 크기 봐!'][['whirl', 'tide', 'dash', 'bubble'].indexOf(id)], 2400);
    }
    drawBoard();
    engine.runRenderLoop(frame);
    var ro = window.ResizeObserver ? new ResizeObserver(function () { engine.resize(); }) : null;
    if (ro) ro.observe(box); else on(window, 'resize', function () { engine.resize(); });

    /* ───────── 폭죽 (토벌 완료) ───────── */
    function fireworks(n) {
      var cols = ['#ff8fb1', '#ffd25a', '#7fe0ff', '#b8a4ff', '#7dffa8', '#ffffff'];
      for (var i = 0; i < (n || 6); i++) (function (i) {
        setTimeout(function () { if (!alive) return; var x = me.x + (Math.random() - 0.5) * 18, z = me.z + 2 + Math.random() * 8, y = 5 + Math.random() * 4; burst(x, y, z, cols[i % cols.length], 34, 1.6, 2.5); burst(x, y, z, '#ffffff', 10, 1.0, 2.5); }, i * 320);
      })(i);
    }

    var api = {
      scene: scene, engine: engine, places: PLACES,
      setInput: function (v) { inputOn = !!v; if (!v) { keys = {}; holding = false; me.target = null; } },
      pause: function (v) { paused = !!v; if (!v) last = performance.now(); },
      cast: cast, attack: attack, botCast: botCast, fireworks: fireworks,
      setLevel: function (lv) { me.level = lv; meTag(); },
      setBoard: function (d) { boardData = d; drawBoard(); },
      near: function () { return nearId; },
      me: function () { return { x: me.x, z: me.z, face: me.face, moving: me.moving, level: me.level }; },
      mobs: function () { return mobs.map(function (m) { return { x: m.x, z: m.z, dead: !!m.dead, hp: m.hp }; }); },
      teleport: function (x, z, face) { me.x = x; me.z = z; me.target = null; me.dash = null; if (face != null) me.face = face; cam.target.x = x; cam.target.z = z; },
      walkTo: function (x, z) { me.target = clampToIsland(x, z); },
      faceTo: function (x, z) { me.face = Math.atan2(x - me.x, z - me.z); aim = { x: x, z: z }; },
      clearAim: function () { aim = null; },
      faceScreen: function (sx) { var fx = -Math.cos(cam.alpha), fz = -Math.sin(cam.alpha), rx = fz * sx, rz = -fx * sx; me.face = Math.atan2(rx, rz); aim = { x: me.x + rx * 6, z: me.z + rz * 6 }; },
      cinematic: function (v) { camGoal.radius = v ? 15 : CAM.radius; camGoal.beta = v ? 1.08 : CAM.beta; camGoal.lift = v ? 1.4 : 0.8; },
      say: function (i, text, ms) { if (i === 'me') say(me, text, ms); else if (bots[i]) say(bots[i], text, ms); },
      pop: function (text, cls) { pop(new V3(me.x, 2.4, me.z), text, cls); },
      destroy: function () {
        if (!alive) return; alive = false;
        offs.forEach(function (f) { f(); }); if (ro) ro.disconnect();
        engine.stopRenderLoop(); scene.dispose(); engine.dispose(); box.innerHTML = '';
      }
    };
    return api;
  }

  DL.Hub3D = { mount: mount, PLACES: PLACES };
})();
