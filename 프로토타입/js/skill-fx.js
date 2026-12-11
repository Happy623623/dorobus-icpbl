/* skill-fx.js — 스킬 모양 넷(+ 물총)의 그림(이펙트)만. 규칙 · 피해는 없다. 레이드 · 섬 어느 바빌론 장면에서도 쓴다.
   DL.SkillFX.cast(scene, { id, tier, from: Vector3, to: Vector3, color?, scale?, onHit?(point) }) → { duration }
     id = dash | bubble | whirl | tide | basic(물총) 또는 다른 기구 계열 스킬(wheel-dash …) — 그림은 모양(DL.Skills.kind)으로 고르고,
     계열 스킬은 물빛 대신 그 스킬 색으로 물들인다(영균 12/6: 관람차 · 하모니아 · 전광판 · 사파리 스킬). tier = 1 · 2 · 3 (스킬 레벨 1~4 · 5~9 · 10) — 단계마다 모양이 확 다르다.
     onHit 은 처음 맞는 순간 한 번(소용돌이도 첫 바퀴에 한 번). 맞는 시각 = DL.Skills 의 impact 와 같다.
   DL.SkillFX.splash(scene, point, { size, color }) · ring(scene, point, { size, color }) · sparkle(scene, point, { n, color }) ·
   puff(scene, point, { n, size }) — 레이드가 맞힘 · 김 · 반짝이에 같이 쓴다. DL.SkillFX.warm(scene, at) = 처음 쓸 때 멈칫하지 않게 미리 한 번 그림.
   장면마다 재료 · 입자 묶음(thin instance)을 한 번 만들고, 이펙트는 끝나면 스스로 지운다. 생김새는 도로랜드 것(파스텔 물 · 통통한 물고기 · 고래). */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var kits = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var WATER = '#5cc8f2', FOAM = '#ffffff', DEEP = '#2f8fd8', GOLD = '#ffd25a';
  var SKILL_COLOR = { dash: '#38c6f4', bubble: '#7fd8ff', whirl: '#4fb3e8', tide: '#2f8cff', basic: '#9fe3ff' };
  var IMPACT = { dash: 0.24, bubble: 0.55, whirl: 0.3, tide: 0.7, basic: 0.12 };
  function impactOf(id) { var s = DL.Skills && DL.Skills.get && DL.Skills.get(id); return s ? s.impact : IMPACT[id] || 0.2; }

  function hexRgb(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; }
  function mix(a, b, k) { var x = hexRgb(a), y = hexRgb(b); return '#' + [0, 1, 2].map(function (i) { var v = Math.round((x[i] + (y[i] - x[i]) * k) * 255); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function ease(k) { return 1 - (1 - k) * (1 - k); }
  function bell(k) { return Math.sin(Math.PI * Math.max(0, Math.min(1, k))); }
  function clamp01(k) { return k < 0 ? 0 : k > 1 ? 1 : k; }

  function kitOf(scene) {
    var k = kits ? kits.get(scene) : scene.__skillfx;
    if (k) return k;
    k = makeKit(scene);
    if (kits) kits.set(scene, k); else scene.__skillfx = k;
    scene.onDisposeObservable.addOnce(function () { if (kits) kits.delete(scene); });
    return k;
  }

  /* ───────── 장면마다 한 번: 재료 · 모양 원본 · 입자 묶음 ───────── */
  function makeKit(scene) {
    var B = window.BABYLON, V3 = B.Vector3, C3 = B.Color3, MB = B.MeshBuilder;
    var K = { scene: scene, effects: [], t: 0 };
    var mats = {};
    function flat(hex, alpha) {
      var key = 'f' + hex + (alpha || 1);
      if (mats[key]) return mats[key];
      var m = new B.StandardMaterial('fx' + key, scene); m.disableLighting = true; m.emissiveColor = C3.FromHexString(hex); m.diffuseColor = new C3(0, 0, 0); m.specularColor = new C3(0, 0, 0);
      if (alpha && alpha < 1) m.alpha = alpha;
      m.backFaceCulling = false;
      return (mats[key] = m);
    }
    function lit(hex, glow, alpha) {
      var key = 'l' + hex + (glow || 0) + (alpha || 1);
      if (mats[key]) return mats[key];
      var m = new B.StandardMaterial('fx' + key, scene); m.diffuseColor = C3.FromHexString(hex); m.emissiveColor = C3.FromHexString(hex).scale(glow == null ? 0.25 : glow);
      m.specularColor = new C3(0.5, 0.5, 0.5); m.specularPower = 40;
      if (alpha && alpha < 1) m.alpha = alpha;
      return (mats[key] = m);
    }
    function dtex(name, w, h, draw, alpha) {
      var t = new B.DynamicTexture('fxt' + name, { width: w, height: h }, scene, true), c = t.getContext();
      c.clearRect(0, 0, w, h); draw(c, w, h); t.update(); t.hasAlpha = !!alpha; return t;
    }
    // 물결 색: 아래 깊은 물 → 위 하얀 거품
    var waveTex = dtex('wave', 256, 8, function (c, w, h) {
      var g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#45b2ee'); g.addColorStop(0.35, '#6fd0f7'); g.addColorStop(0.62, '#b4ecff'); g.addColorStop(0.8, '#ffffff'); g.addColorStop(1, '#ffffff');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    waveTex.wrapU = B.Texture.CLAMP_ADDRESSMODE;
    function waveMat(hex) {
      var key = 'w' + hex; if (mats[key]) return mats[key];
      var m = new B.StandardMaterial('fx' + key, scene); m.diffuseTexture = waveTex; m.diffuseColor = C3.FromHexString(mix('#ffffff', hex, 0.25));
      m.emissiveTexture = waveTex; m.emissiveColor = C3.FromHexString(mix('#7fd8ff', hex, 0.3)).scale(0.25); m.specularColor = new C3(0.7, 0.7, 0.7); m.specularPower = 50;   // 그늘에서도 밝은 물빛
      m.alpha = 0.84; m.backFaceCulling = false;
      m.emissiveFresnelParameters = new B.FresnelParameters(); m.emissiveFresnelParameters.leftColor = new C3(0.85, 0.97, 1); m.emissiveFresnelParameters.rightColor = new C3(0, 0, 0); m.emissiveFresnelParameters.power = 2.5;
      return (mats[key] = m);
    }
    // 소용돌이 무늬(팔 셋) · 회오리 줄무늬 · 둥근 물웅덩이 · 렌즈 물방울
    var spiralTex = dtex('spiral', 256, 256, function (c, w) {
      var cx = w / 2; c.lineCap = 'round';
      for (var arm = 0; arm < 3; arm++) {
        for (var s = 0; s < 60; s++) {
          var k = s / 60, a = arm * Math.PI * 2 / 3 + k * Math.PI * 2.2, r = 12 + k * (cx - 16);
          c.strokeStyle = 'rgba(255,255,255,' + (0.15 + 0.85 * k).toFixed(2) + ')'; c.lineWidth = 3 + k * 14;
          c.beginPath(); c.arc(cx, cx, r, a, a + 0.12); c.stroke();
        }
      }
      var g = c.createRadialGradient(cx, cx, cx * 0.8, cx, cx, cx); g.addColorStop(0, 'rgba(255,255,255,0.0)'); g.addColorStop(0.6, 'rgba(255,255,255,0.65)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(cx, cx, cx, 0, Math.PI * 2); c.fill();
    }, true);
    var stripeTex = dtex('stripe', 128, 256, function (c, w, h) {
      for (var i = -4; i < 12; i++) {
        c.fillStyle = i % 2 ? 'rgba(255,255,255,0.85)' : 'rgba(190,240,255,0.45)';
        c.beginPath(); c.moveTo(i * 24, h); c.lineTo(i * 24 + 16, h); c.lineTo(i * 24 + 16 + 90, 0); c.lineTo(i * 24 + 90, 0); c.fill();
      }
    }, true);
    stripeTex.wrapU = stripeTex.wrapV = B.Texture.WRAP_ADDRESSMODE;
    var softTex = dtex('soft', 128, 128, function (c, w) {
      var g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.55, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, w);
    }, true);
    var lensTex = dtex('lens', 512, 512, function (c, w) {
      var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      for (var i = 0; i < 46; i++) {
        var x = rnd() * w, y = rnd() * w, r = 10 + rnd() * 46;
        var g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.35, 'rgba(180,235,255,0.55)'); g.addColorStop(0.9, 'rgba(90,190,240,0.35)'); g.addColorStop(1, 'rgba(90,190,240,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      }
    }, true);
    function texMat(key, tex, hex, alpha) {
      key = 't' + key + hex + (alpha || 1); if (mats[key]) return mats[key];
      var m = new B.StandardMaterial('fx' + key, scene); m.diffuseTexture = tex; m.useAlphaFromDiffuseTexture = true; m.disableLighting = true;
      m.diffuseColor = new C3(0, 0, 0); m.emissiveColor = C3.FromHexString(hex); m.specularColor = new C3(0, 0, 0); m.backFaceCulling = false;   // 빛을 끈 재료는 텍스처 × 발광색 — 발광색이 곧 물든 색
      if (alpha) m.alpha = alpha;
      return (mats[key] = m);
    }
    function glassMat(rainbow) {
      var key = rainbow ? 'glassR' : 'glass'; if (mats[key]) return mats[key];
      var m = new B.StandardMaterial('fx' + key, scene);
      m.diffuseColor = C3.FromHexString('#9fe3ff'); m.alpha = 0.42; m.specularColor = new C3(1, 1, 1); m.specularPower = 90; m.emissiveColor = new C3(0.25, 0.38, 0.45);
      m.emissiveFresnelParameters = new B.FresnelParameters(); m.emissiveFresnelParameters.bias = 0.2; m.emissiveFresnelParameters.power = 2.2;
      m.emissiveFresnelParameters.leftColor = rainbow ? new C3(1, 0.72, 0.96) : new C3(0.92, 1, 1); m.emissiveFresnelParameters.rightColor = rainbow ? new C3(0.45, 0.8, 1) : new C3(0.3, 0.68, 0.92);
      m.opacityFresnelParameters = new B.FresnelParameters(); m.opacityFresnelParameters.leftColor = new C3(1, 1, 1); m.opacityFresnelParameters.rightColor = new C3(0.25, 0.25, 0.25); m.opacityFresnelParameters.power = 2;
      if (rainbow) {
        m.diffuseTexture = dtex('rainbow', 256, 16, function (c, w, h) {
          var g = c.createLinearGradient(0, 0, w, 0); ['#ff9ad5', '#ffd36b', '#9cf0b4', '#7fd8ff', '#c8a4ff', '#ff9ad5'].forEach(function (col, i) { g.addColorStop(i / 5, col); });
          c.fillStyle = g; c.fillRect(0, 0, w, h);
        });
      }
      return (mats[key] = m);
    }

    /* 모양 원본 — 숨겨 두고 clone / instance 로 찍는다 */
    var src = {};
    function hide(m) { m.position.y = -200; m.isPickable = false; m.alwaysSelectAsActiveMesh = false; return m; }
    function wave() {
      var prof = [[-1.25, 0], [-0.95, 0.18], [-0.62, 0.45], [-0.3, 0.75], [0, 0.95], [0.25, 1.04], [0.46, 1.0], [0.62, 0.86], [0.68, 0.68], [0.6, 0.52], [0.46, 0.47]];
      var paths = [];
      for (var j = 0; j <= 18; j++) {
        var u = -1 + 2 * j / 18, h = Math.pow(Math.max(0, 1 - u * u), 0.55), lag = 0.4 * u * u, path = [];
        prof.forEach(function (p) { path.push(new V3(u * 0.5, p[1] * h, p[0] * (0.55 + 0.45 * h) - lag)); });
        paths.push(path);
      }
      var rib = MB.CreateRibbon('fxwave', { pathArray: paths, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      var lip = [];   // 물마루를 따라 하얀 거품 띠 — 위에서 내려다봐도 파도로 읽히게
      for (var k = 0; k <= 24; k++) { var u2 = -0.96 + 1.92 * k / 24, h2 = Math.pow(Math.max(0, 1 - u2 * u2), 0.55); lip.push(new V3(u2 * 0.5, 1.0 * h2, 0.4 * (0.55 + 0.45 * h2) - 0.4 * u2 * u2)); }
      var foam = MB.CreateTube('fxwavefoam', { path: lip, radius: 0.09, tessellation: 10, cap: B.Mesh.CAP_ALL }, scene);
      foam.material = lit('#ffffff', 0.75); foam.parent = rib; foam.isPickable = false;
      return rib;
    }
    src.wave = hide(wave());
    src.ring = hide(MB.CreateTorus('fxring', { diameter: 1, thickness: 0.07, tessellation: 40 }, scene));
    src.disc = MB.CreateDisc('fxdisc', { radius: 0.5, tessellation: 40, sideOrientation: B.Mesh.DOUBLESIDE }, scene); src.disc.rotation.x = Math.PI / 2; src.disc.bakeCurrentTransformIntoVertices(); hide(src.disc);   // 돌림을 굳힌 다음에 숨긴다(먼저 숨기면 꼭짓점이 땅 아래에 박힌다)
    src.bubble = hide(MB.CreateSphere('fxbub', { diameter: 1, segments: 20 }, scene));
    src.shine = hide(MB.CreateSphere('fxshine', { diameter: 1, segments: 8 }, scene)); src.shine.material = flat('#ffffff');
    src.tube = hide(MB.CreateCylinder('fxtube', { height: 1, diameterTop: 1, diameterBottom: 0.62, tessellation: 28, cap: B.Mesh.NO_CAP, sideOrientation: B.Mesh.DOUBLESIDE }, scene));
    src.plane = hide(MB.CreatePlane('fxplane', { size: 1, sideOrientation: B.Mesh.DOUBLESIDE }, scene));
    src.streak = hide(MB.CreateGround('fxstreak', { width: 1, height: 1 }, scene));
    function starGeo(name, sides) {
      var m = new B.Mesh(name, scene), pos = [0, 0, 0], idx = [], nrm = [0, 0, -1];
      for (var i = 0; i < sides * 2; i++) { var a = Math.PI / 2 + i * Math.PI / sides, r = i % 2 ? 0.2 : 0.5; pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); nrm.push(0, 0, -1); }
      for (var j = 0; j < sides * 2; j++) idx.push(0, 1 + j, 1 + (j + 1) % (sides * 2));
      var vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.applyToMesh(m);
      return m;
    }
    src.star = hide(starGeo('fxstar', 5)); src.star.material = flat(GOLD); src.star.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
    // 통통한 물고기 · 고래 (부분마다 원본 → 노드에 instance 로 조립)
    function part(name, mesh, m) { mesh.material = m; return hide(mesh); }
    var P = {
      fishBody: part('fb', MB.CreateSphere('fb', { diameter: 1, segments: 12 }, scene), lit('#ff9f7a', 0.35)),
      fishBody2: part('fb2', MB.CreateSphere('fb2', { diameter: 1, segments: 12 }, scene), lit('#ffd166', 0.35)),
      fishTail: part('ft', MB.CreateDisc('ft', { radius: 0.36, tessellation: 3, sideOrientation: B.Mesh.DOUBLESIDE }, scene), lit('#ffb36b', 0.35)),
      eye: part('fe', MB.CreateSphere('fe', { diameter: 1, segments: 8 }, scene), lit('#3b3350', 0.1)),
      whale: part('wb', MB.CreateSphere('wb', { diameter: 1, segments: 20 }, scene), lit('#6aa8fa', 0.4)),
      belly: part('wl', MB.CreateSphere('wl', { diameter: 1, segments: 16 }, scene), lit('#eaf7ff', 0.4)),
      fluke: part('wf', MB.CreateSphere('wf', { diameter: 1, segments: 12 }, scene), lit('#7ab4ff', 0.48)),
      blush: part('wbl', MB.CreateDisc('wbl', { radius: 0.5, tessellation: 16, sideOrientation: B.Mesh.DOUBLESIDE }, scene), flat('#ffb3c8'))
    };
    function put(name, x, y, z, sx, sy, sz, parent, rx, ry, rz) {
      var m = P[name].createInstance(name); m.parent = parent; m.position.set(x, y, z); m.scaling.set(sx, sy, sz); m.isPickable = false;
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      return m;
    }
    K.fish = function (yellow) {
      var n = new B.TransformNode('fish', scene);
      put(yellow ? 'fishBody2' : 'fishBody', 0, 0, 0, 0.42, 0.5, 1, n);
      put('fishTail', 0, 0, -0.62, 1, 1, 1, n, 0, -Math.PI / 2, 0);
      put('eye', 0.17, 0.1, 0.28, 0.1, 0.1, 0.1, n); put('eye', -0.17, 0.1, 0.28, 0.1, 0.1, 0.1, n);
      return n;
    };
    K.whale = function (tailOnly) {
      var n = new B.TransformNode('whale', scene);
      if (!tailOnly) {
        put('whale', 0, 0, 0, 1.15, 1.0, 2.3, n); put('belly', 0, -0.2, 0.15, 0.98, 0.72, 2.0, n);
        put('eye', 0.5, 0.08, 0.72, 0.13, 0.13, 0.13, n); put('eye', -0.5, 0.08, 0.72, 0.13, 0.13, 0.13, n);
        put('blush', 0.52, -0.1, 0.55, 0.2, 0.13, 0.2, n, 0, Math.PI / 2.4, 0); put('blush', -0.52, -0.1, 0.55, 0.2, 0.13, 0.2, n, 0, -Math.PI / 2.4, 0);
        put('fluke', 0.62, -0.25, 0.35, 0.55, 0.1, 0.32, n, 0, -0.5, -0.4); put('fluke', -0.62, -0.25, 0.35, 0.55, 0.1, 0.32, n, 0, 0.5, 0.4);
      }
      var tail = new B.TransformNode('tail', scene); tail.parent = n; tail.position.z = tailOnly ? 0 : -1.0;
      put('whale', 0, 0.05, -0.45, 0.5, 0.46, 1.1, tail);
      put('fluke', 0.48, 0.12, -1.0, 0.95, 0.12, 0.46, tail, 0, 0.45, 0); put('fluke', -0.48, 0.12, -1.0, 0.95, 0.12, 0.46, tail, 0, -0.45, 0);
      n.metadata = { tail: tail };
      return n;
    };

    /* 입자 묶음: thin instance 하나 = 그리기 한 번. 물방울(빛 받음) · 빛 알갱이(납작 · 밝음) · 비눗방울 · 별 */
    function Pool(mesh, cap, kind) {
      this.m = mesh; this.cap = cap; this.n = 0; this.kind = kind;
      this.mat = new Float32Array(cap * 16); this.col = new Float32Array(cap * 4);
      this.p = new Float32Array(cap * 3); this.v = new Float32Array(cap * 3);
      this.life = new Float32Array(cap); this.max = new Float32Array(cap); this.size = new Float32Array(cap); this.g = new Float32Array(cap); this.mode = new Uint8Array(cap); this.spin = new Float32Array(cap);
      mesh.position.y = 0; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true;
      mesh.thinInstanceSetBuffer('matrix', this.mat, 16, false);
      mesh.thinInstanceSetBuffer('color', this.col, 4, false);
      mesh.thinInstanceCount = 0;
    }
    Pool.prototype.add = function (x, y, z, vx, vy, vz, life, size, hex, grav, mode) {
      if (this.n >= this.cap) return;
      var i = this.n++, c = hexRgb(hex || '#ffffff');
      this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
      this.life[i] = this.max[i] = life; this.size[i] = size; this.g[i] = grav == null ? 12 : grav; this.mode[i] = mode || 0; this.spin[i] = Math.random() * 6;
      this.col[i * 4] = c[0]; this.col[i * 4 + 1] = c[1]; this.col[i * 4 + 2] = c[2]; this.col[i * 4 + 3] = 1;
    };
    Pool.prototype.kill = function (i) {
      var j = --this.n; if (i === j) return;
      for (var a = 0; a < 3; a++) { this.p[i * 3 + a] = this.p[j * 3 + a]; this.v[i * 3 + a] = this.v[j * 3 + a]; }
      for (var b = 0; b < 4; b++) this.col[i * 4 + b] = this.col[j * 4 + b];
      this.life[i] = this.life[j]; this.max[i] = this.max[j]; this.size[i] = this.size[j]; this.g[i] = this.g[j]; this.mode[i] = this.mode[j]; this.spin[i] = this.spin[j];
    };
    var camW = new B.Matrix();
    Pool.prototype.update = function (dt, cam) {
      var R = null;
      if (this.kind === 'star' && cam) { cam.getViewMatrix().invertToRef(camW); R = camW.m; }
      for (var i = 0; i < this.n; i++) {
        this.life[i] -= dt;
        if (this.life[i] <= 0) { this.kill(i); i--; continue; }
        var o = i * 3, md = this.mode[i];
        this.v[o + 1] -= this.g[i] * dt;
        if (md === 1 || md === 3) { var dr = Math.max(0, 1 - 2.2 * dt); this.v[o] *= dr; this.v[o + 1] *= dr; this.v[o + 2] *= dr; }
        this.p[o] += this.v[o] * dt; this.p[o + 1] += this.v[o + 1] * dt; this.p[o + 2] += this.v[o + 2] * dt;
        if (this.p[o + 1] < 0.03 && this.g[i] > 0) { this.p[o + 1] = 0.03; this.v[o + 1] = Math.abs(this.v[o + 1]) * 0.25; this.v[o] *= 0.55; this.v[o + 2] *= 0.55; }
        var k = this.life[i] / this.max[i], s;
        if (md === 1) s = this.size[i] * Math.pow(bell(1 - k * 0.98), 0.6) * (1 + (1 - k) * 0.7);          // 김 · 거품 구름: 부풀었다 사라짐
        else if (md === 2) s = this.size[i] * (0.65 + 0.35 * Math.sin(K.t * 22 + i)) * Math.min(1, k * 3);  // 반짝이
        else s = this.size[i] * Math.min(1, k * 2.4);                                                       // 물방울: 끝에 작아짐
        var M = this.mat, q = i * 16;
        if (R) {
          var sp = this.spin[i] + K.t * 3, c = Math.cos(sp) * s, sn = Math.sin(sp) * s;
          M[q] = c * R[0] + sn * R[4]; M[q + 1] = c * R[1] + sn * R[5]; M[q + 2] = c * R[2] + sn * R[6]; M[q + 3] = 0;
          M[q + 4] = -sn * R[0] + c * R[4]; M[q + 5] = -sn * R[1] + c * R[5]; M[q + 6] = -sn * R[2] + c * R[6]; M[q + 7] = 0;
          M[q + 8] = s * R[8]; M[q + 9] = s * R[9]; M[q + 10] = s * R[10]; M[q + 11] = 0;
        } else {
          M[q] = s; M[q + 1] = 0; M[q + 2] = 0; M[q + 3] = 0; M[q + 4] = 0; M[q + 5] = s; M[q + 6] = 0; M[q + 7] = 0; M[q + 8] = 0; M[q + 9] = 0; M[q + 10] = s; M[q + 11] = 0;
        }
        M[q + 12] = this.p[o]; M[q + 13] = this.p[o + 1]; M[q + 14] = this.p[o + 2]; M[q + 15] = 1;
      }
      this.m.thinInstanceCount = this.n;
      if (this.n) { this.m.thinInstanceBufferUpdated('matrix'); this.m.thinInstanceBufferUpdated('color'); }
    };
    var dropM = new B.StandardMaterial('fxdropM', scene); dropM.diffuseColor = new C3(1, 1, 1); dropM.emissiveColor = new C3(0.42, 0.45, 0.48); dropM.specularColor = new C3(0.9, 0.9, 0.9); dropM.specularPower = 60;
    var glowM = new B.StandardMaterial('fxglowM', scene); glowM.diffuseColor = new C3(1, 1, 1); glowM.emissiveColor = new C3(0.62, 0.64, 0.68); glowM.specularColor = new C3(0, 0, 0);   // 거품 구름: 말랑하게 음영
    var starM = new B.StandardMaterial('fxstarM', scene); starM.disableLighting = true; starM.emissiveColor = new C3(1, 1, 1); starM.diffuseColor = new C3(0, 0, 0); starM.backFaceCulling = false;
    var dm = MB.CreateIcoSphere('fxdrops', { radius: 0.5, subdivisions: 2 }, scene); dm.material = dropM;
    var gm = MB.CreateSphere('fxglows', { diameter: 1, segments: 10 }, scene); gm.material = glowM;
    var bm = MB.CreateSphere('fxbubs', { diameter: 1, segments: 10 }, scene); bm.material = glassMat(false);
    var sm = starGeo('fxstars', 5); sm.material = starM;
    K.drops = new Pool(dm, 1400, 'drop'); K.glows = new Pool(gm, 500, 'glow'); K.bubbles = new Pool(bm, 260, 'bubble'); K.stars = new Pool(sm, 320, 'star');
    K.pools = [K.drops, K.glows, K.bubbles, K.stars];

    /* 이펙트 한 개 = 시간표 + 노드 목록. 다 끝나면 지운다 */
    K.fx = function (dur, step) { var e = { t: 0, dur: dur, step: step, nodes: [], cues: [] }; K.effects.push(e); return e; };
    K.cue = function (e, at, fn) { e.cues.push({ at: at, fn: fn }); };
    K.own = function (e, n) { e.nodes.push(n); return n; };
    K.clone = function (e, name, m) { var c = src[name].clone('fx' + name); c.isPickable = false; c.position.y = 0; c.rotation.set(0, 0, 0); if (m) c.material = m; c.setEnabled(true); return K.own(e, c); };
    K.node = function (e, name) { return K.own(e, new B.TransformNode(name || 'fxn', scene)); };
    K.mats = { flat: flat, lit: lit, waveMat: waveMat, texMat: texMat, glassMat: glassMat, spiralTex: spiralTex, stripeTex: stripeTex, softTex: softTex, lensTex: lensTex };
    var obs = scene.onBeforeRenderObservable.add(function () {
      var dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000 || 0.016);
      K.t += dt;
      for (var i = 0; i < K.effects.length; i++) {
        var e = K.effects[i]; e.t += dt;
        for (var c = 0; c < e.cues.length; c++) { var q = e.cues[c]; if (!q.done && e.t >= q.at) { q.done = true; try { q.fn(); } catch (err) { /* 그림 하나가 틀려도 판은 돈다 */ } } }
        try { if (e.step) e.step(e.t, dt); } catch (err2) { e.t = e.dur; }
        if (e.t >= e.dur) { e.nodes.forEach(function (n) { if (!n.isDisposed()) n.dispose(); }); K.effects.splice(i, 1); i--; }
      }
      var cam = scene.activeCamera;
      K.pools.forEach(function (p) { p.update(dt, cam); });
    });
    scene.onDisposeObservable.addOnce(function () { scene.onBeforeRenderObservable.remove(obs); });
    return K;
  }

  /* ───────── 공통 조각: 물보라 왕관 · 고리 · 물웅덩이 · 반짝이 · 김 ───────── */
  function crown(K, x, y, z, o) {
    o = o || {}; var n = o.n || 20, sp = o.speed || 4, sz = o.size || 0.22, col = o.color || WATER;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, r = sp * (0.5 + Math.random() * 0.7);
      K.drops.add(x, y + 0.1, z, Math.cos(a) * r, (o.up || 4) * (0.6 + Math.random() * 0.8), Math.sin(a) * r, 0.5 + Math.random() * 0.5, sz * (0.6 + Math.random() * 0.8), i % 4 === 0 ? FOAM : col, 12, 0);
    }
  }
  function ring(K, x, y, z, o) {
    o = o || {};
    var e = K.fx(o.dur || 0.45), r = K.clone(e, 'ring', K.mats.flat(o.color || '#ffffff')), size = o.size || 3;
    r.position.set(x, (y || 0) + 0.08, z); r.scaling.set(0.3, 1, 0.3);
    if (o.thick) r.scaling.y = o.thick;
    e.step = function (t) { var k = t / e.dur, s = 0.3 + ease(k) * size; r.scaling.x = r.scaling.z = s; r.visibility = Math.max(0, 1 - k); };
    return e;
  }
  function puddle(K, x, z, o) {
    o = o || {};
    var e = K.fx(o.dur || 1.4), d = K.clone(e, 'disc', K.mats.texMat('soft', K.mats.softTex, o.color || WATER, 0.6)), size = o.size || 2.4;
    d.position.set(x, 0.035, z);
    e.step = function (t) { var k = t / e.dur, s = size * (0.6 + 0.4 * ease(Math.min(1, k * 4))); d.scaling.set(s, 1, s); d.visibility = Math.max(0, 1 - k * k) * 0.8; };
    return e;
  }
  function sparkle(K, x, y, z, o) {
    o = o || {}; var n = o.n || 10, col = o.color || GOLD, sp = o.speed || 3;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, r = sp * (0.4 + Math.random() * 0.8);
      K.stars.add(x, y, z, Math.cos(a) * r, (o.up || 3) * (0.5 + Math.random()), Math.sin(a) * r, 0.6 + Math.random() * 0.6, (o.size || 0.45) * (0.6 + Math.random() * 0.7), i % 3 ? col : '#ffffff', o.grav == null ? 3 : o.grav, 2);
    }
  }
  function steam(K, x, y, z, o) {
    o = o || {};
    for (var i = 0; i < (o.n || 3); i++) K.glows.add(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.6, 1.6 + Math.random(), (Math.random() - 0.5) * 0.6, 0.7 + Math.random() * 0.4, (o.size || 0.55) * (0.7 + Math.random() * 0.6), o.color || '#ffffff', -0.5, 1);
  }
  function flash(K, x, y, z, o) {
    o = o || {};
    var e = K.fx(o.dur || 0.22), b = K.clone(e, 'shine', K.mats.flat(o.color || '#ffffff', 0.85)), size = o.size || 2;
    b.position.set(x, y, z);
    e.step = function (t) { var k = t / e.dur, s = size * (0.4 + ease(k) * 0.9); b.scaling.set(s, s * 0.8, s); b.visibility = (1 - k) * 0.85; };
    return e;
  }
  // 화면을 덮는 물보라(해일 3단계): 카메라 앞에 붙은 판 둘 — 하얀 번쩍 · 렌즈에 맺힌 물방울
  function lensSplash(K) {
    var cam = K.scene.activeCamera; if (!cam) return;
    var e = K.fx(1.3), d = 1.2, h = 2 * d * Math.tan((cam.fov || 0.8) / 2) * 1.08, w = h * (K.scene.getEngine().getAspectRatio(cam) || 1.7);
    var white = K.clone(e, 'plane', K.mats.flat('#eaf9ff', 0.9)), drops = K.clone(e, 'plane', K.mats.texMat('lens', K.mats.lensTex, '#ffffff'));
    [white, drops].forEach(function (p, i) { p.parent = cam; p.position.set(0, 0, d - i * 0.05); p.scaling.set(w, h, 1); p.renderingGroupId = 1; });
    e.step = function (t) {
      white.visibility = Math.max(0, 0.85 - t * 4);
      drops.visibility = (t < 0.08 ? t / 0.08 : Math.max(0, 1 - (t - 0.2) / 0.8)) * 0.8;
      drops.position.y = -t * 0.12;
    };
  }

  /* ───────── 물살 돌진 Q: 1 물자국 · 2 거품 물마루 + 튀는 물고기 · 3 말려 오는 큰 파도 + 고래 꼬리 철썩 ───────── */
  function dash(K, o) {
    var B = window.BABYLON, imp = impactOf('dash'), f = o.from, t = o.to, sc = o.scale, col = o.color, T = o.tier;
    var dx = t.x - f.x, dz = t.z - f.z, len = Math.hypot(dx, dz) || 1, ang = Math.atan2(dx, dz), ux = dx / len, uz = dz / len, y0 = f.y || 0;
    var water = mix(o.base, col, 0.35), dur = imp + (T === 3 ? 1.25 : T === 2 ? 0.8 : 0.6);
    var e = K.fx(dur);
    var streak = K.clone(e, 'streak', K.mats.texMat('soft', K.mats.softTex, mix(water, '#2f9ee8', 0.35), 0.7));
    streak.rotation.y = ang;
    var crest = null, crestH = T === 3 ? 2.7 : 1.15, crestW = T === 3 ? 3.8 : 2.5;
    if (T >= 2) { crest = K.clone(e, 'wave', K.mats.waveMat(col)); crest.rotation.y = ang; }
    var fishes = [];
    if (T >= 2) for (var i = 0; i < (T === 3 ? 5 : 4); i++) fishes.push({ n: K.own(e, K.fish(i % 2)), at: imp * (0.1 + i * 0.22), side: i % 2 ? 1 : -1, live: false, s: (0.55 + Math.random() * 0.25) * sc });
    fishes.forEach(function (fi) { fi.n.setEnabled(false); });
    var tail = null;
    if (T === 3) { tail = K.own(e, K.whale(true)); tail.setEnabled(false); }
    e.step = function (tt, dt) {
      var k = clamp01(tt / imp), kk = ease(k), hx = f.x + dx * kk, hz = f.z + dz * kk;
      // 바닥 물자국: 지나간 길이만큼 늘어나고, 끝나면 옅어짐
      var sl = Math.max(0.3, len * kk);
      streak.scaling.set((T === 3 ? 2.6 : 1.6) * sc, 1, sl); streak.position.set(f.x + ux * sl / 2, y0 + 0.04, f.z + uz * sl / 2);
      streak.visibility = tt < imp ? 0.75 : Math.max(0, 0.75 - (tt - imp) * 1.2);
      if (tt < imp) {
        for (var q = 0; q < (T === 3 ? 6 : 3); q++) {
          var side = (Math.random() - 0.5) * (T === 3 ? 3 : 1.6) * sc;
          K.drops.add(hx - uz * side, y0 + 0.2, hz + ux * side, -ux * 2 + (Math.random() - 0.5) * 2, 2.5 + Math.random() * 3 * (T === 3 ? 1.6 : 1), -uz * 2 + (Math.random() - 0.5) * 2, 0.45 + Math.random() * 0.3, (0.14 + Math.random() * 0.14) * sc * (T === 3 ? 1.5 : 1), q % 3 ? water : FOAM, 12, 0);
        }
        if (Math.random() < 0.5) K.glows.add(hx, y0 + 0.25, hz, 0, 0.4, 0, 0.45, (T === 3 ? 0.9 : 0.55) * sc, FOAM, 0, 1);
      }
      if (crest) {
        var grow = tt < imp ? ease(Math.min(1, tt / (imp * 0.6))) : Math.max(0, 1 - (tt - imp) / 0.35);
        crest.scaling.set(crestW * sc, crestH * sc * grow, (T === 3 ? 2.0 : 1.2) * sc);
        crest.setEnabled(grow > 0.01);   // 납작(높이 0)하면 면 방향 계산이 0 으로 나눠져 까만 띠가 된다(12/4 섬 광장 검은 호) — 다 줄면 숨긴다
        crest.position.set(hx, y0, hz);
        crest.visibility = 0.95;
      }
      fishes.forEach(function (fi) {
        var lt = tt - fi.at;
        if (lt < 0 || lt > 0.75) { if (fi.live && lt > 0.75) { fi.n.setEnabled(false); fi.live = false; fi.done = true; var p = fi.n.position; crown(K, p.x, 0, p.z, { n: 6, speed: 1.5, up: 2.5, size: 0.14 * sc, color: water }); } return; }
        if (!fi.live && !fi.done) { fi.live = true; fi.n.setEnabled(true); fi.x0 = f.x + dx * ease(clamp01(fi.at / imp)); fi.z0 = f.z + dz * ease(clamp01(fi.at / imp)); }
        if (!fi.live) return;
        var u = lt / 0.75, side2 = fi.side * (1.2 + u * 1.6) * sc, up = 4.2 * u * (1 - u) * (T === 3 ? 1.5 : 1.1) * sc;
        fi.n.position.set(fi.x0 - uz * side2 + ux * u * 1.5, y0 + 0.3 + up, fi.z0 + ux * side2 + uz * u * 1.5);
        fi.n.rotation.set(-(1 - 2 * u) * 1.1, ang + fi.side * 0.8, fi.side * 0.3);
        fi.n.scaling.setAll(fi.s);
      });
      if (tail) {
        var tl = tt - imp - 0.02, TD = 1.15;
        if (tl > 0 && tl < TD) {
          tail.setEnabled(true);
          var tk = tl / TD, rise = tk < 0.32 ? ease(tk / 0.32) : 1, slap = tk < 0.55 ? 0 : clamp01((tk - 0.55) / 0.14);
          tail.position.set(t.x - uz * 1.2 * sc, y0 - 1.6 + 2.9 * rise * sc - slap * 1.2, t.z + ux * 1.2 * sc);
          tail.rotation.set(Math.PI / 2 - 0.25 - slap * 1.75, ang, 0);   // 꼬리지느러미가 하늘로 → 앞으로 철썩
          tail.scaling.setAll(2.1 * sc);
          if (rise >= 1 && slap <= 0 && Math.random() < 0.7) K.drops.add(tail.position.x + (Math.random() - 0.5) * 2, tail.position.y + 1.6 * sc, tail.position.z + (Math.random() - 0.5) * 2, 0, -1, 0, 0.6, 0.16 * sc, FOAM, 12, 0);   // 꼬리에서 떨어지는 물
          if (slap >= 1 && !tail.metadata.slapped) {
            tail.metadata.slapped = true;
            crown(K, t.x, 0, t.z, { n: 70, speed: 6 * sc, up: 7, size: 0.3 * sc, color: water });
            ring(K, t.x, 0, t.z, { size: 9 * sc, color: '#ffffff', dur: 0.55 }); ring(K, t.x, 0, t.z, { size: 6 * sc, color: col, dur: 0.7 });
            puddle(K, t.x, t.z, { size: 6 * sc, color: water }); sparkle(K, t.x, 1.2, t.z, { n: 16, color: GOLD, speed: 4 * sc, up: 5 });
            if (o.onShake) o.onShake(0.5);
          }
          if (tk > 0.75) tail.position.y -= (tk - 0.75) * 8;
        } else tail.setEnabled(false);
      }
    };
    K.cue(e, imp, function () {
      crown(K, t.x, y0, t.z, { n: T === 1 ? 18 : T === 2 ? 34 : 50, speed: (T === 1 ? 3.5 : 5) * sc, up: T === 1 ? 4 : 6, size: (T === 3 ? 0.28 : 0.2) * sc, color: water });
      ring(K, t.x, y0, t.z, { size: (T === 1 ? 3 : T === 2 ? 5 : 7) * sc, color: '#ffffff' });
      if (T >= 2) ring(K, t.x, y0, t.z, { size: (T === 2 ? 3.5 : 5) * sc, color: col, dur: 0.6 });
      puddle(K, t.x, t.z, { size: (T === 1 ? 2.4 : 4) * sc, color: water });
      if (T === 3) sparkle(K, t.x, 1, t.z, { n: 10, speed: 3 * sc });
      if (o.onHit) o.onHit(t.clone ? t.clone() : t);
    });
    return dur;
  }

  /* ───────── 물방울 폭탄 W: 1 퐁 · 2 무지개 큰 방울 + 꼬마 방울 · 3 거대한 방울이 잠깐 가두고 반짝이 비 ───────── */
  function bubble(K, o) {
    var imp = impactOf('bubble'), f = o.from, t = o.to, sc = o.scale, col = o.color, T = o.tier;
    var water = mix(o.base, col, 0.3), dist = Math.hypot(t.x - f.x, t.z - f.z), peak = 2.2 + dist * 0.18, y0 = t.y || 0;
    var R = (T === 1 ? 0.72 : T === 2 ? 1.0 : 1.4) * sc, trapR = 2.6 * sc, trap = T === 3 ? 0.8 : 0;
    var dur = imp + trap + (T === 3 ? 1.4 : 0.8);
    var e = K.fx(dur), bub = K.clone(e, 'bubble', K.mats.glassMat(T >= 2)), shine = K.clone(e, 'shine');
    shine.parent = bub; shine.position.set(-0.22, 0.25, -0.2); shine.scaling.setAll(0.18);
    var minis = [];
    if (T >= 2) for (var i = 0; i < 6; i++) { var mb = K.clone(e, 'bubble', K.mats.glassMat(false)); mb.parent = null; minis.push({ m: mb, a: i * Math.PI / 3, r: 0.12 + Math.random() * 0.1 }); }
    var popped = false;
    e.step = function (tt) {
      if (popped) return;
      if (tt < imp) {
        var k = tt / imp, x = f.x + (t.x - f.x) * k, z = f.z + (t.z - f.z) * k, y = (f.y || 0) + 1.2 + (y0 - (f.y || 0)) * k + peak * 4 * k * (1 - k);
        var wob = 1 + Math.sin(tt * 30) * 0.07;
        bub.position.set(x, y, z); bub.scaling.set(R * 2 * wob, R * 2 / wob, R * 2 * wob);
        if (bub.material.diffuseTexture) bub.material.diffuseTexture.uOffset = tt * 0.8;
        if (Math.random() < 0.6) K.bubbles.add(x, y, z, (Math.random() - 0.5), Math.random() * 0.5, (Math.random() - 0.5), 0.5, (0.12 + Math.random() * 0.15) * sc, '#ffffff', -0.4, 0);
        minis.forEach(function (mi, j) { var a = mi.a + tt * 9; mi.m.position.set(x + Math.cos(a) * R * 1.5, y + Math.sin(tt * 7 + j) * 0.3, z + Math.sin(a) * R * 1.5); mi.m.scaling.setAll(mi.r * 2 * sc * 1.6); });
      } else if (T === 3 && tt < imp + trap) {
        // 거대한 방울이 자리에 내려앉아 둘레를 가둔다 — 출렁출렁
        var lk = (tt - imp) / trap, rr = trapR * (1 + 0.15 * Math.sin(lk * Math.PI * 5) * (1 - lk));
        bub.position.set(t.x, y0 + rr * 0.85, t.z); bub.scaling.set(rr * 2.1, rr * 1.8 * (1 + 0.08 * Math.sin(tt * 18)), rr * 2.1);
        if (bub.material.diffuseTexture) bub.material.diffuseTexture.uOffset = tt * 1.4;
        if (Math.random() < 0.5) K.stars.add(t.x + (Math.random() - 0.5) * rr * 2, y0 + Math.random() * rr * 1.6, t.z + (Math.random() - 0.5) * rr * 2, 0, 0.3, 0, 0.4, 0.3 * sc, '#ffffff', 0, 2);
        minis.forEach(function (mi, j) { var a = mi.a + tt * 4; mi.m.position.set(t.x + Math.cos(a) * rr * 1.25, y0 + 0.6 + Math.sin(tt * 5 + j) * 0.6, t.z + Math.sin(a) * rr * 1.25); });
      } else pop();
    };
    function pop() {
      popped = true; bub.setEnabled(false); minis.forEach(function (mi) { mi.m.setEnabled(false); });
      var y = T === 3 ? y0 + trapR * 0.8 : y0 + 0.4, big = T === 3 ? 2.2 : T === 2 ? 1.4 : 1;
      crown(K, t.x, y0, t.z, { n: Math.round(22 * big), speed: 4 * big * sc, up: 4 + big * 1.5, size: 0.2 * sc * big, color: water });
      for (var i = 0; i < (T === 1 ? 6 : T === 2 ? 14 : 24); i++) { var a = Math.random() * Math.PI * 2, s = (2 + Math.random() * 3) * sc * big * 0.6; K.bubbles.add(t.x, y, t.z, Math.cos(a) * s, Math.random() * 3 * big, Math.sin(a) * s, 0.5 + Math.random() * 0.5, (0.15 + Math.random() * 0.25) * sc * big, '#ffffff', 1, 0); }
      ring(K, t.x, y0, t.z, { size: 3.2 * big * sc, color: '#ffffff' });
      flash(K, t.x, y, t.z, { size: 1.8 * big * sc });
      puddle(K, t.x, t.z, { size: 2.8 * big * sc, color: water });
      if (T >= 2) ['#ff9ad5', '#ffd36b', '#9cf0b4', '#7fd8ff', '#c8a4ff'].forEach(function (c, i) { ring(K, t.x, y0 + 0.05 * i, t.z, { size: (2 + i * 0.55) * big * sc, color: c, dur: 0.5 + i * 0.06 }); });
      if (T === 3) {
        // 반짝이 비: 위에서 별이 쏟아진다
        for (var s2 = 0; s2 < 44; s2++) K.stars.add(t.x + (Math.random() - 0.5) * 7 * sc, y0 + 4 + Math.random() * 3, t.z + (Math.random() - 0.5) * 7 * sc, 0, -1 - Math.random() * 2, 0, 1 + Math.random() * 0.6, (0.3 + Math.random() * 0.35) * sc, s2 % 3 ? GOLD : s2 % 2 ? '#ff9ad5' : '#ffffff', 2, 2);
        sparkle(K, t.x, y, t.z, { n: 18, speed: 5 * sc, up: 4 });
        if (o.onShake) o.onShake(0.35);
      }
    }
    K.cue(e, imp, function () { if (o.onHit) o.onHit(t.clone ? t.clone() : t); });
    return dur;
  }

  /* ───────── 소용돌이 E: 1 도는 물결 고리 · 2 겹 소용돌이 + 물보라 · 3 별이 도는 물 회오리 기둥 ───────── */
  function whirl(K, o) {
    var S = DL.Skills && DL.Skills.get && DL.Skills.get('whirl'), imp = impactOf('whirl'), ticks = S ? S.hits : 6, gap = S ? S.interval : 0.4;
    var t = o.to, sc = o.scale, col = o.color, T = o.tier, y0 = t.y || 0, R = 3.2 * sc;
    var water = mix(o.base, col, 0.35), life = imp + ticks * gap, dur = life + 0.5;
    var e = K.fx(dur);
    var d1 = K.clone(e, 'disc', K.mats.texMat('spiral', K.mats.spiralTex, mix(o.lite, col, 0.3), 0.95));
    var d2 = T >= 2 ? K.clone(e, 'disc', K.mats.texMat('spiral', K.mats.spiralTex, mix('#ffffff', col, 0.55), 0.85)) : null;
    var col1 = null, col2 = null, orbit = null, stars = [];
    if (T === 3) {
      col1 = K.clone(e, 'tube', K.mats.texMat('stripe', K.mats.stripeTex, mix(o.lite2, col, 0.35), 1));
      col2 = K.clone(e, 'tube', K.mats.texMat('stripe', K.mats.stripeTex, '#ffffff', 0.55));
      orbit = K.node(e, 'orbit'); orbit.position.set(t.x, y0, t.z);
      for (var i = 0; i < 6; i++) { var s = K.own(e, K.clone(e, 'star')); s.parent = orbit; s.material = K.mats.flat(i % 2 ? GOLD : '#ffffff'); stars.push({ m: s, a: i * Math.PI / 3, h: 1 + i * 0.75 }); }
    }
    e.step = function (tt, dt) {
      var inK = clamp01(tt / 0.25), outK = clamp01((dur - tt) / 0.45), k = Math.min(inK, outK), spin = tt * (T === 3 ? 9 : 6);
      d1.position.set(t.x, y0 + 0.06, t.z); d1.scaling.set(R * 2 * (0.4 + 0.6 * ease(inK)), 1, R * 2 * (0.4 + 0.6 * ease(inK))); d1.rotation.y = -spin; d1.visibility = k;
      if (d2) { d2.position.set(t.x, y0 + 0.1, t.z); d2.scaling.set(R * 1.3 * ease(inK), 1, R * 1.3 * ease(inK)); d2.rotation.y = spin * 1.6; d2.visibility = k * 0.95; }
      // 물방울이 바깥에서 안으로 빙글빙글 빨려 든다
      if (tt < life) for (var q = 0; q < (T === 1 ? 2 : 4); q++) {
        var a = Math.random() * Math.PI * 2, r = R * (0.7 + Math.random() * 0.4), tang = 5 * sc;
        K.drops.add(t.x + Math.cos(a) * r, y0 + 0.15, t.z + Math.sin(a) * r, -Math.sin(a) * tang - Math.cos(a) * 3, 0.8 + Math.random(), Math.cos(a) * tang - Math.sin(a) * 3, 0.45, (0.12 + Math.random() * 0.1) * sc, q % 2 ? water : FOAM, 2, 0);
      }
      if (T >= 2 && tt < life && Math.random() < 0.7) {   // 가장자리 물보라
        var a2 = Math.random() * Math.PI * 2;
        K.drops.add(t.x + Math.cos(a2) * R * 0.9, y0 + 0.2, t.z + Math.sin(a2) * R * 0.9, -Math.sin(a2) * 3, 4 + Math.random() * 3, Math.cos(a2) * 3, 0.6, 0.18 * sc, FOAM, 12, 0);
      }
      if (col1) {
        var rise = ease(clamp01(tt / 0.3)) * outK, H = 4.6 * sc * rise;
        col1.position.set(t.x, y0 + H / 2, t.z); col1.scaling.set(R * 1.45, Math.max(0.01, H), R * 1.45); col1.rotation.y = -tt * 7; col1.material.diffuseTexture.vOffset = -tt * 1.5; col1.visibility = 0.95 * k;
        col2.position.set(t.x, y0 + H * 0.45, t.z); col2.scaling.set(R * 1.05, Math.max(0.01, H * 0.9), R * 1.05); col2.rotation.y = tt * 11; col2.visibility = 0.8 * k;
        stars.forEach(function (s, j) { var a = s.a + tt * 4.5; s.m.position.set(Math.cos(a) * R * 0.75 * (0.6 + s.h / 7), s.h * 0.75 * sc * rise, Math.sin(a) * R * 0.75 * (0.6 + s.h / 7)); s.m.scaling.setAll(0.85 * sc * (0.8 + 0.2 * Math.sin(tt * 12 + j))); });
        if (tt < life && Math.random() < 0.35) K.glows.add(t.x + (Math.random() - 0.5) * R, y0 + H, t.z + (Math.random() - 0.5) * R, 0, 0.6, 0, 0.5, 0.7 * sc, FOAM, -0.4, 1);
        if (tt < life && Math.random() < 0.35) K.stars.add(t.x, y0 + Math.random() * H, t.z, (Math.random() - 0.5) * 8, 1, (Math.random() - 0.5) * 8, 0.6, 0.3 * sc, GOLD, 2, 2);
      }
    };
    for (var n = 0; n < ticks; n++) (function (n) {
      K.cue(e, imp + n * gap, function () {
        ring(K, t.x, y0, t.z, { size: R * (T === 1 ? 1.4 : 1.8), color: n % 2 ? '#ffffff' : col, dur: 0.35 });
        if (T >= 2) crown(K, t.x, y0, t.z, { n: 8, speed: 2 * sc, up: 5, size: 0.16 * sc, color: water });
        if (n === 0 && o.onHit) o.onHit(t.clone ? t.clone() : t);
      });
    })(n);
    K.cue(e, life, function () { crown(K, t.x, y0, t.z, { n: T === 3 ? 60 : 24, speed: (T === 3 ? 6 : 3.5) * sc, up: T === 3 ? 8 : 4, size: 0.22 * sc, color: water }); puddle(K, t.x, t.z, { size: R * 2, color: water }); if (T === 3) sparkle(K, t.x, 3, t.z, { n: 20, speed: 5 * sc, up: 4 }); });
    return dur;
  }

  /* ───────── 해일 R (필살기): 1 낮은 물벽 · 2 큰 파도 + 물고기 떼 · 3 하늘을 덮는 파도 + 솟구치는 고래 + 화면 가득 물보라 ───────── */
  function tide(K, o) {
    var imp = impactOf('tide'), f = o.from, t = o.to, sc = o.scale, col = o.color, T = o.tier;
    var S = DL.Skills && DL.Skills.get && DL.Skills.get('tide'), L = (S ? S.range : 15) * sc, W = (S ? S.width : 7) * sc;
    var dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, ang = Math.atan2(dx, dz), y0 = f.y || 0;
    var water = mix(o.base, col, 0.3), H = (T === 1 ? 1.4 : T === 2 ? 2.6 : 5) * sc, build = T === 3 ? 0.32 : 0.15, travel = 1.0;
    var dur = build + travel + (T === 3 ? 1.2 : 0.7);
    var e = K.fx(dur);
    var wave = K.clone(e, 'wave', K.mats.waveMat(col)); wave.rotation.y = ang;
    var back = T >= 2 ? K.clone(e, 'wave', K.mats.waveMat(mix(col, '#ffffff', 0.4))) : null; if (back) back.rotation.y = ang;
    var streak = K.clone(e, 'streak', K.mats.texMat('soft', K.mats.softTex, water, 0.55)); streak.rotation.y = ang;
    var fishes = [];
    if (T >= 2) for (var i = 0; i < (T === 3 ? 8 : 6); i++) { var fn = K.own(e, K.fish(i % 2)); fn.setEnabled(false); fishes.push({ n: fn, at: build + 0.15 + i * 0.09, side: (i / 5 - 0.5) * 2 * (W * 0.45), live: false }); }
    var whale = null;
    if (T === 3) { whale = K.own(e, K.whale(false)); whale.setEnabled(false); }
    function frontAt(tt) { return clamp01((tt - build) / travel); }
    e.step = function (tt) {
      var k = frontAt(tt), pos = -1.5 * sc + ease(k) * L;
      var hx = f.x + ux * pos, hz = f.z + uz * pos;
      var grow = tt < build ? ease(tt / build) * 0.45 : k < 1 ? 0.45 + 0.55 * ease(Math.min(1, k * 2.2)) : Math.max(0, 1 - (tt - build - travel) / 0.45);
      wave.position.set(hx, y0, hz); wave.scaling.set(W * (0.85 + 0.15 * grow), H * grow, H * 0.9);
      wave.setEnabled(grow > 0.01); if (back) back.setEnabled(grow > 0.01);   // 높이 0 으로 납작해진 파도 · 거품 띠는 까맣게 그려진다(면 방향 = 0 으로 나눔) — 다 줄면 숨긴다
      if (back) { back.position.set(hx - ux * 1.2 * sc, y0, hz - uz * 1.2 * sc); back.scaling.set(W * 1.08, H * 0.72 * grow, H * 0.8); }
      var sl = Math.max(0.5, pos + 1.5 * sc);
      streak.scaling.set(W * 1.05, 1, sl); streak.position.set(f.x + ux * (pos - sl / 2), y0 + 0.04, f.z + uz * (pos - sl / 2));
      streak.visibility = tt < build + travel ? 0.7 : Math.max(0, 0.7 - (tt - build - travel) * 0.8);
      if (tt < build) {
        // 모여드는 물: 둘레에서 시전자 쪽으로
        for (var q = 0; q < (T === 3 ? 7 : 3); q++) { var a = Math.random() * Math.PI * 2, r = 4 * sc; K.drops.add(f.x + Math.cos(a) * r, y0 + 0.2, f.z + Math.sin(a) * r, -Math.cos(a) * 10, 1.5, -Math.sin(a) * 10, 0.32, 0.18 * sc, water, 2, 0); }
      } else if (k < 1) {
        // 물마루 거품 · 물방울
        for (var q2 = 0; q2 < (T === 1 ? 4 : T === 2 ? 8 : 14); q2++) {
          var side = (Math.random() - 0.5) * W * 0.95;
          K.drops.add(hx - uz * side, y0 + H * grow * (0.7 + Math.random() * 0.4), hz + ux * side, ux * (4 + Math.random() * 4), 2 + Math.random() * 4, uz * (4 + Math.random() * 4), 0.6, (0.18 + Math.random() * 0.2) * sc * (T === 3 ? 1.5 : 1), q2 % 3 ? FOAM : water, 12, 0);
        }
        if (T >= 2 && Math.random() < 0.35) { var s2 = (Math.random() - 0.5) * W; K.glows.add(hx - uz * s2, y0 + H * grow * 0.95, hz + ux * s2, ux * 2, 0.8, uz * 2, 0.5, (T === 3 ? 0.95 : 0.6) * sc, FOAM, 0, 1); }
        if (T === 3 && Math.random() < 0.4) K.stars.add(hx + (Math.random() - 0.5) * W * 0.8, y0 + H * grow, hz + (Math.random() - 0.5) * W * 0.8, ux * 4, 3, uz * 4, 0.7, 0.4 * sc, GOLD, 4, 2);
      }
      fishes.forEach(function (fi) {
        var lt = tt - fi.at;
        if (lt < 0) return;
        if (lt > 0.8) { if (fi.live) { fi.live = false; fi.n.setEnabled(false); } return; }
        if (!fi.live && lt < 0.8 && !fi.went) { fi.went = true; fi.live = true; fi.n.setEnabled(true); }
        var u = lt / 0.8, p0 = -1.5 * sc + ease(frontAt(fi.at)) * L, along = p0 + u * 6 * sc;
        fi.n.position.set(f.x + ux * along - uz * fi.side, y0 + H * 0.6 + 4 * u * (1 - u) * 3 * sc, f.z + uz * along + ux * fi.side);
        fi.n.rotation.set(-(1 - 2 * u) * 1.2, ang, 0); fi.n.scaling.setAll(0.75 * sc);
      });
      if (whale) {
        var wt = (tt - build - 0.1) / 1.15;
        if (wt > 0 && wt < 1) {
          whale.setEnabled(true);
          var along2 = -1.5 * sc + ease(frontAt(build + 0.1)) * L + wt * L * 0.55, up = 9 * sc * wt * (1 - wt) * 1.2 - 1.5 * sc;
          whale.position.set(f.x + ux * along2, y0 + up + H * 0.3, f.z + uz * along2);
          whale.rotation.set(-(1 - 2 * wt) * 1.0, ang, Math.sin(wt * Math.PI) * 0.25);
          whale.scaling.setAll(2.1 * sc);
          if (whale.metadata.tail) whale.metadata.tail.rotation.x = Math.sin(tt * 14) * 0.35;
          if (Math.random() < 0.5) K.drops.add(whale.position.x, whale.position.y + 1.6 * sc, whale.position.z, (Math.random() - 0.5) * 2, 6, (Math.random() - 0.5) * 2, 0.6, 0.25 * sc, FOAM, 12, 0);   // 숨구멍 물줄기
        } else if (wt >= 1 && !whale.metadata.dived) {
          whale.metadata.dived = true; whale.setEnabled(false);
          var wp = whale.position; crown(K, wp.x, y0, wp.z, { n: 60, speed: 6 * sc, up: 8, size: 0.32 * sc, color: water }); ring(K, wp.x, y0, wp.z, { size: 9 * sc, dur: 0.6 }); puddle(K, wp.x, wp.z, { size: 7 * sc, color: water });
          if (o.onShake) o.onShake(0.45);
        }
      }
    };
    K.cue(e, imp, function () {
      var p = { x: f.x + ux * Math.min(d, L * 0.6), z: f.z + uz * Math.min(d, L * 0.6) };
      if (T === 3) { if (!o.noLens) lensSplash(K); sparkle(K, p.x, 2, p.z, { n: 30, speed: 6 * sc, up: 5, size: 0.55 }); ring(K, p.x, y0, p.z, { size: 14 * sc, dur: 0.7, color: '#ffffff' }); }
      ring(K, p.x, y0, p.z, { size: (T === 1 ? 5 : 9) * sc, color: col, dur: 0.6 });
      crown(K, p.x, y0, p.z, { n: T === 1 ? 20 : 45, speed: 6 * sc, up: 6, size: 0.25 * sc, color: water });
      if (o.onShake) o.onShake(T === 3 ? 1 : 0.5);
      if (o.onHit) { var B = window.BABYLON; o.onHit(new B.Vector3(p.x, y0, p.z)); }
    });
    K.cue(e, build + travel, function () {
      var ex = f.x + ux * (L - 1.5 * sc), ez = f.z + uz * (L - 1.5 * sc);
      for (var i = -2; i <= 2; i++) crown(K, ex - uz * i * W * 0.22, y0, ez + ux * i * W * 0.22, { n: T === 3 ? 22 : 10, speed: 3 * sc, up: T === 3 ? 9 : 5, size: 0.26 * sc, color: water });
      puddle(K, ex, ez, { size: W, color: water, dur: 1.2 });
    });
    return dur;
  }

  /* ───────── 물총(기본 공격): 찍 — 작고 가볍게 ───────── */
  function basic(K, o) {
    var f = o.from, t = o.to, sc = o.scale, col = o.color, d = Math.hypot(t.x - f.x, t.z - f.z), dur = Math.max(0.06, d / 45) + 0.04;
    var water = mix(o.base, col, 0.3), y = (f.y || 0) + 0.9;
    var e = K.fx(dur + 0.02), b = K.clone(e, 'shine', K.mats.flat(mix('#ffffff', col, 0.25)));
    var ang = Math.atan2(t.x - f.x, t.z - f.z); b.rotation.y = ang;
    e.step = function (tt) {
      var k = clamp01(tt / dur), x = f.x + (t.x - f.x) * k, z = f.z + (t.z - f.z) * k, yy = y + ((t.y || 0) + 0.9 - y) * k;
      b.position.set(x, yy, z); b.scaling.set(0.26 * sc, 0.26 * sc, 0.9 * sc); b.visibility = k < 1 ? 1 : 0;
      K.drops.add(x, yy, z, 0, 0.3, 0, 0.22, 0.12 * sc, water, 3, 0);
    };
    K.cue(e, dur, function () {
      crown(K, t.x, (t.y || 0) + 0.9, t.z, { n: 6, speed: 2.2 * sc, up: 2.5, size: 0.14 * sc, color: water });
      if (o.onHit) o.onHit(t.clone ? t.clone() : t);
    });
    return dur;
  }

  var FX = { dash: dash, bubble: bubble, whirl: whirl, tide: tide, basic: basic };
  function kindOf(id) { return DL.Skills && DL.Skills.kind ? DL.Skills.kind(id) : id; }
  function cast(scene, opts) {
    var o = Object.assign({}, opts || {}), k = kindOf(o.id), fn = FX[k];
    if (!scene || !fn || !window.BABYLON) return { duration: 0 };
    var B = window.BABYLON;
    o.tier = Math.max(1, Math.min(3, Math.round(+o.tier || 1)));
    o.scale = +o.scale || 1;
    var own = DL.Skills && DL.Skills.get && DL.Skills.get(o.id);
    o.color = o.color || (own && own.color) || SKILL_COLOR[k] || WATER;
    // 바탕 빛: 물 스킬은 물빛, 계열 스킬은 제 색(물빛을 섞지 않는다 — 햇살 돌진이 파랗게 보이지 않게)
    var water = k === o.id || k === 'basic';
    o.base = water ? WATER : o.color; o.lite = water ? '#bff0ff' : mix('#ffffff', o.color, 0.45); o.lite2 = water ? '#7fd8ff' : mix('#ffffff', o.color, 0.2);
    o.from = o.from || new B.Vector3(0, 0, 0); o.to = o.to || o.from.add(new B.Vector3(0, 0, 4));
    return { duration: fn(kitOf(scene), o) };
  }
  function at(p) { return { x: p.x, y: p.y || 0, z: p.z }; }
  DL.SkillFX = {
    cast: cast,
    splash: function (scene, p, o) { o = o || {}; var K = kitOf(scene), q = at(p), sz = o.size || 1; crown(K, q.x, q.y, q.z, { n: Math.round(10 * sz), speed: 2.6 * sz, up: 3.2, size: 0.16 * sz, color: o.color || WATER }); },
    ring: function (scene, p, o) { o = o || {}; var q = at(p); ring(kitOf(scene), q.x, q.y, q.z, o); },
    sparkle: function (scene, p, o) { var q = at(p); sparkle(kitOf(scene), q.x, q.y, q.z, o || {}); },
    puff: function (scene, p, o) { var q = at(p); steam(kitOf(scene), q.x, q.y, q.z, o || {}); },
    flash: function (scene, p, o) { var q = at(p); flash(kitOf(scene), q.x, q.y, q.z, o || {}); },
    puddle: function (scene, p, o) { var q = at(p); puddle(kitOf(scene), q.x, q.z, o || {}); },
    warm: function (scene, p) {
      var B = window.BABYLON, c = p || new B.Vector3(0, 0, 0);
      ['dash', 'bubble', 'whirl', 'tide', 'basic'].forEach(function (id) { for (var tr = 1; tr <= 3; tr++) cast(scene, { id: id, tier: tr, from: c, to: c.add(new B.Vector3(0.5, 0, 0.5)), scale: 0.05, noLens: true }); });
    },
    active: function (scene) { var K = kits ? kits.get(scene) : scene.__skillfx; return K ? K.effects.length : 0; },
    particles: function (scene) { var K = kits ? kits.get(scene) : scene.__skillfx; return K ? K.pools.reduce(function (a, p) { return a + p.n; }, 0) : 0; }
  };
})();
