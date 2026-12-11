/* models.js — 무료(CC0) 3D 모델 팩(KayKit · Kenney)을 장면에 꺼내 쓰는 곳. 출처 · 사용 허락 = assets/cc0/CREDITS.md
   모델 파일 = assets/cc0/**.glb (tools/pack-models.mjs 가 고르고 줄임). file:// 로 열면 fetch 가 막혀서
   assets/cc0/cc0-models.js(같은 glb 를 base64 로 담은 묶음, DL.ModelData)를 처음 모델이 필요할 때 읽는다. http 로 열면 묶음 없이 glb 를 받는다.
   필요: babylon.js + babylon.glTF2FileLoader.js (같은 판 9.29.0).

   DL.Models.load(scene, path)            → Promise<{ root, anims, meshes, dispose }>   glb 하나를 장면에 한 벌 꺼낸다(동작이 있으면 anims[이름])
   DL.Models.character(scene, model, opt) → Promise<{ root, anims, meshes, node(name), dispose }>
        KayKit 캐릭터(Knight · Mage · Rogue) 한 벌 + 같이 쓰는 동작(anims.glb)을 뼈 이름으로 옮겨 단다.
        opt.color = '#rrggbb' 면 옷 색(캐릭터마다 정해 둔 칸)을 그 색 쪽으로 바꾼다. opt.hide = ['Knight_Helmet', …]
   DL.Models.kit(scene, path)             → Promise<{ make(name), names }>   Kenney 키트(한 glb 에 여럿): make('tree') = 새 메시(같은 꼴 공유) — 반복은 thin instance 로
   DL.Models.CAST[i]                      → { model, hide }   파티 i 번째 몸(0 = 나). 토벌 · 섬이 같은 표를 써서 같은 아이가 같은 모습
   DL.Models.ACT[id]                      → [동작 이름, 보여 줄 초, 빠르기]   스킬 · 맞음 · 환호 · 쓰기 → 동작 (토벌 · 섬 공용)
   DL.Models.play(c, name, loop, speed, restart)   c = { M, animG, anim, animLeft } 에 동작 하나를 튼다(섞어 바꿈). 토벌 · 섬 공용
   DL.Models.ok()                         → bool   glb 로더가 있어 모델을 읽을 수 있나(없으면 부르는 쪽이 찰흙 그대로)
   DL.Models.status()                     → { loaded: [...], failed: [...] }   시험 · 진단용
   장면마다 한 번 읽어(AssetContainer) 그 장면이 버려질 때 같이 버린다. 바이트(디코드한 glb)는 장면이 바뀌어도 그대로 둔다(다시 도전이 빠르게). */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var BASE = 'assets/cc0/';
  var bytesCache = {}, stat = { loaded: [], failed: [] }, prog = { want: 0, got: 0 };

  /* 묶음(cc0-models.js, 3.5MB)은 화면 시작을 막지 않게 필요할 때 읽는다(F 12/5 — 예전엔 index.html · raid.html 이 처음부터 <script> 로 읽었다).
     http(시연 = 로컬 서버)면 묶음을 아예 안 읽고 glb 를 그대로 받는다(base64 풀기 없음). file:// 면 처음 모델이 필요할 때 묶음 스크립트를 붙인다.
     페이지가 이미 묶음을 읽어 두었으면(DL.ModelData) 그것을 쓴다. */
  var CAN_FETCH = typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
  var bundleP = null;
  // force = http 인데 glb 를 못 받았을 때(.glb 를 안 내주는 곳 — 예: claude.ai 공유 페이지) 묶음으로 갈아탄다
  function bundle(force) {
    if ((CAN_FETCH && !force) || (DL.ModelData && Object.keys(DL.ModelData).length)) return Promise.resolve();
    if (!bundleP) bundleP = new Promise(function (res) {
      var sc = document.createElement('script'); sc.src = BASE + 'cc0-models.js'; sc.async = true;
      sc.onload = sc.onerror = function () { res(); };   // 못 읽으면 아래 fetch 로(그것도 안 되면 찰흙)
      (document.head || document.documentElement).appendChild(sc);
    });
    return bundleP;
  }
  function bytes(path) {
    if (bytesCache[path]) return bytesCache[path];
    var p = bundle().then(function () {
      var b64 = DL.ModelData && DL.ModelData[path];
      if (b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
      return fetch(BASE + path).then(function (r) { if (!r.ok) throw new Error(path + ' ' + r.status); return r.arrayBuffer(); }).then(function (ab) { return new Uint8Array(ab); })
        .catch(function (e) {   // glb 를 못 받으면 묶음에서 한 번 더(그것도 없으면 찰흙)
          return bundle(true).then(function () { var b2 = DL.ModelData && DL.ModelData[path]; if (!b2) throw e; var s2 = atob(b2), u2 = new Uint8Array(s2.length); for (var j = 0; j < s2.length; j++) u2[j] = s2.charCodeAt(j); return u2; });
        });
    });
    bytesCache[path] = p;
    prog.want++; p.then(function () { prog.got++; }, function () { prog.got++; });   // 불러오는 중 화면의 진행 막대(ui.js)
    p.catch(function () { delete bytesCache[path]; });
    return p;
  }
  // 토벌 · 섬이 쓰기 전에 미리 받아 둔다(파티 찾기 동안 등) — 실패해도 조용히(쓸 때 다시 시도)
  function prefetch(paths) { (paths || []).forEach(function (p) { bytes(p).catch(function () {}); }); }

  function gone(scene) { return !scene || scene.isDisposed; }
  function container(scene, path) {
    var per = scene.__dlModels || (scene.__dlModels = {});
    if (per[path]) return per[path];
    var B = window.BABYLON;
    per[path] = bytes(path).then(function (u) {
      if (gone(scene)) throw new Error('장면이 이미 버려짐');
      if (B.LoadAssetContainerAsync) return B.LoadAssetContainerAsync(u, scene, { pluginExtension: '.glb', name: path });
      return B.SceneLoader.LoadAssetContainerAsync('', new File([u], path.split('/').pop()), scene);
    }).then(function (c) {
      if (gone(scene)) { try { c.dispose(); } catch (e) { /* */ } throw new Error('장면이 이미 버려짐'); }
      c.animationGroups.forEach(function (g) { g.stop(); });   // 읽기가 첫 동작을 틀어 두는 것을 멈춘다(원본은 장면 밖)
      scene.onDisposeObservable.addOnce(function () { try { c.dispose(); } catch (e) { /* 장면과 같이 사라짐 */ } });
      if (stat.loaded.indexOf(path) < 0) stat.loaded.push(path);
      return c;
    });
    per[path].catch(function (e) { stat.failed.push({ path: path, err: String(e && e.message || e) }); });
    return per[path];
  }

  // 한 벌 꺼내기: 이름은 그대로(뼈 이름으로 동작을 찾는다) · 재질은 복제(옷 색을 사람마다 바꾸게)
  function spawn(c, cloneMats) {
    var inst = c.instantiateModelsToScene(function (n) { return n; }, !!cloneMats, { doNotInstantiate: true });
    var root = inst.rootNodes[0], meshes = root.getChildMeshes(false), byName = {};
    root.getDescendants(false).forEach(function (n) { if (!byName[n.name]) byName[n.name] = n; });
    meshes.forEach(function (m) { m.isPickable = false; });
    var anims = {}; inst.animationGroups.forEach(function (g) { g.stop(); anims[g.name] = g; });
    return { root: root, meshes: meshes, anims: anims, byName: byName, inst: inst };
  }
  function load(scene, path) {
    return container(scene, path).then(function (c) {
      var s = spawn(c, false);
      return { root: s.root, anims: s.anims, meshes: s.meshes, dispose: function () { Object.keys(s.anims).forEach(function (k) { s.anims[k].dispose(); }); s.root.dispose(false, true); } };
    });
  }

  /* ───────── KayKit 캐릭터 ───────── */
  var KAY = 'kaykit-adventurers/';
  // 옷 색을 바꿀 칸(그림 = 8 × 4 칸 색띠 아틀라스, [열, 행]). 캐릭터마다 대표 색 칸 — 피부 · 머리 · 쇠붙이 칸은 그대로
  var CLOTH = {
    Knight: [[0, 1], [2, 2]],                    // 빨강
    Mage: [[0, 1], [1, 1], [2, 1], [1, 2]],      // 보라 · 자홍
    Rogue: [[0, 1], [1, 1], [1, 2]]              // 초록
  };
  function hsl(r, g, b) {
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d > 1e-6) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return [h, s, l];
  }
  function rgb(h, s, l) {
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [r + m, g + m, b + m];
  }
  // glb 안 첫 그림(png) 바이트 — 우리가 묶은 파일이라 구조를 안다
  function pngOf(u) {
    var dv = new DataView(u.buffer, u.byteOffset, u.byteLength), jlen = dv.getUint32(12, true);
    var json = JSON.parse(new TextDecoder().decode(u.subarray(20, 20 + jlen))), im = (json.images || [])[0];
    if (!im || im.bufferView == null) return null;
    var bv = json.bufferViews[im.bufferView], off = 28 + jlen + (bv.byteOffset || 0);
    return u.subarray(off, off + bv.byteLength);
  }
  var tintCache = {};   // 모델|색 → Promise<canvas> (장면이 바뀌어도 그대로)
  function tintCanvas(model, hex) {
    var k = model + '|' + hex;
    if (tintCache[k]) return tintCache[k];
    tintCache[k] = bytes(KAY + model + '.glb').then(function (u) {
      var png = pngOf(u); if (!png) throw new Error('그림 없음');
      return createImageBitmap(new Blob([png], { type: 'image/png' }));
    }).then(function (img) {
      var N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;   // 색띠 아틀라스라 256 이면 충분
      var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, N, N);
      var t = window.BABYLON.Color3.FromHexString(hex), th = hsl(t.r, t.g, t.b), cw = N / 8, chh = N / 4;
      (CLOTH[model] || []).forEach(function (cell) {
        var x0 = cell[0] * cw, y0 = cell[1] * chh, d = cx.getImageData(x0, y0, cw, chh), px = d.data, sum = 0, n = px.length / 4;
        for (var i = 0; i < px.length; i += 4) sum += hsl(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255)[2];
        var mean = sum / n;
        for (var j = 0; j < px.length; j += 4) {
          var p = hsl(px[j] / 255, px[j + 1] / 255, px[j + 2] / 255);
          // 밝기 차(색띠의 위아래 그러데이션)는 살리고, 색상 · 채도는 그 사람 색으로 — 파스텔이 탁해지지 않게 조금 밝게
          var l = Math.max(0.08, Math.min(0.94, th[2] + 0.04 + (p[2] - mean) * 0.85)), c = rgb(th[0], Math.min(1, th[1] * 0.92), l);
          px[j] = c[0] * 255; px[j + 1] = c[1] * 255; px[j + 2] = c[2] * 255;
        }
        cx.putImageData(d, x0, y0);
      });
      return cv;
    });
    tintCache[k].catch(function () { delete tintCache[k]; });
    return tintCache[k];
  }
  // 몸 재질을 장면 조명(Hemispheric + Directional, 환경 맵 없음)과 어울리는 StandardMaterial 로 — 경기장 물건과 같은 결
  function toonMat(scene, name, tex) {
    var B = window.BABYLON, m = new B.StandardMaterial(name, scene);
    m.diffuseTexture = tex; m.specularColor = new B.Color3(0.12, 0.12, 0.12); m.specularPower = 24;
    m.emissiveColor = new B.Color3(0.16, 0.15, 0.17);   // 그늘이 너무 어두워지지 않게(파스텔)
    return m;
  }
  function character(scene, model, opt) {
    opt = opt || {};
    var B = window.BABYLON;
    return Promise.all([container(scene, KAY + model + '.glb'), container(scene, KAY + 'anims.glb'), opt.color ? tintCanvas(model, opt.color).catch(function () { return null; }) : null]).then(function (r) {
      if (gone(scene)) throw new Error('장면이 이미 버려짐');
      var body = spawn(r[0], true), an = r[1], cv = r[2];
      // 동작: anims.glb 의 줄을 이 몸의 같은 이름 뼈로 옮겨 단 새 묶음
      var anims = {};
      an.animationGroups.forEach(function (g) {
        var ng = new B.AnimationGroup(g.name, scene);
        g.targetedAnimations.forEach(function (ta) {
          var t = body.byName[ta.target.name]; if (!t) return;
          ta.animation.enableBlending = true; ta.animation.blendingSpeed = 0.14;   // 동작이 바뀔 때 툭 끊기지 않게 몇 장면 섞는다(원본 동작은 같이 씀)
          ng.addTargetedAnimation(ta.animation, t);
        });
        ng.normalize(g.from, g.to);
        anims[g.name] = ng;
      });
      // 재질: 그림 하나를 쓰는 재질 → StandardMaterial(색을 바꿨으면 바꾼 그림)
      var src = body.meshes[0] && body.meshes[0].material, srcTex = src && (src.albedoTexture || src.diffuseTexture), tex = srcTex;
      if (cv) { tex = new B.DynamicTexture('kk-' + model + opt.color, cv, scene, true, B.Texture.TRILINEAR_SAMPLINGMODE); tex.update(false); tex.wrapU = tex.wrapV = B.Texture.CLAMP_ADDRESSMODE; }
      var m = toonMat(scene, 'kk-' + model + (opt.color || ''), tex);
      var olds = [];
      body.meshes.forEach(function (x) { if (x.material && olds.indexOf(x.material) < 0) olds.push(x.material); x.material = m; });
      olds.forEach(function (o) { o.dispose(false, cv ? true : false); });   // 바꾼 그림을 썼으면 원래 그림도 버린다
      (opt.hide || []).forEach(function (n) { var x = body.byName[n]; if (x) x.setEnabled(false); });
      return {
        root: body.root, anims: anims, meshes: body.meshes, material: m,
        node: function (n) { return body.byName[n] || null; },
        dispose: function () { Object.keys(anims).forEach(function (k) { anims[k].dispose(); }); body.root.dispose(false, true); m.dispose(true, !!cv); }
      };
    });
  }

  /* ───────── Kenney 키트: 한 glb 안 'kit:이름' 묶음마다 메시 하나를 땅 기준 · 오른손 좌표를 구워 둔 원본으로 ───────── */
  // 그림을 파스텔 쪽으로: 흰색과 k 만큼 섞는다(키트의 진한 빨강 · 남색이 파스텔 경기장에서 무겁지 않게)
  var pastelCache = {};
  function pastelCanvas(path, k) {
    var key = path + '|' + k;
    if (pastelCache[key]) return pastelCache[key];
    pastelCache[key] = bytes(path).then(function (u) {
      var png = pngOf(u); if (!png) throw new Error('그림 없음');
      return createImageBitmap(new Blob([png], { type: 'image/png' }));
    }).then(function (img) {
      var cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
      var d = cx.getImageData(0, 0, cv.width, cv.height), px = d.data;
      for (var i = 0; i < px.length; i += 4) { px[i] += (255 - px[i]) * k; px[i + 1] += (255 - px[i + 1]) * k; px[i + 2] += (255 - px[i + 2]) * k; }
      cx.putImageData(d, 0, 0);
      return cv;
    });
    pastelCache[key].catch(function () { delete pastelCache[key]; });
    return pastelCache[key];
  }
  function kit(scene, path, opt) {
    var B = window.BABYLON;
    opt = opt || {};
    return Promise.all([container(scene, path), opt.pastel ? pastelCanvas(path, opt.pastel).catch(function () { return null; }) : null]).then(function (r) {
      var c = r[0], cv = r[1];
      if (gone(scene)) throw new Error('장면이 이미 버려짐');
      var s = spawn(c, false), src = {}, names = [];
      var tex = null;
      s.meshes.forEach(function (x) { var t = x.material && (x.material.albedoTexture || x.material.diffuseTexture); if (t) tex = t; });
      if (cv) { var pt = new B.DynamicTexture('kit-pastel', cv, scene, true, B.Texture.TRILINEAR_SAMPLINGMODE); pt.update(false); pt.wrapU = pt.wrapV = B.Texture.CLAMP_ADDRESSMODE; if (tex) tex.dispose(); tex = pt; }
      var m = toonMat(scene, 'kenney-' + path, tex); m.backFaceCulling = false; m.emissiveColor = new B.Color3(0.13, 0.12, 0.14);
      m.specularColor = new B.Color3(0, 0, 0);   // 소품은 반짝임 없이 — 만화 명암 계단 때문에 평평한 면마다 흰 타원 얼룩이 생겼다(영균 12/6, 크게 키운 홀로그램 고목 잎에서 가장 크게)
      Object.keys(s.byName).forEach(function (k) {
        if (k.indexOf('kit:') !== 0) return;
        var name = k.slice(4), node = s.byName[k], parts = node.getChildMeshes(false);
        if (!parts.length) return;
        parts.forEach(function (p) { p.setParent(null); p.bakeCurrentTransformIntoVertices(); });
        var one = parts.length > 1 ? B.Mesh.MergeMeshes(parts, true, true) : parts[0];
        one.name = 'kit-' + name; one.material = m; one.setEnabled(false); one.isPickable = false;
        src[name] = one; names.push(name);
      });
      var olds = []; s.meshes.forEach(function (x) { if (x.material && x.material !== m && olds.indexOf(x.material) < 0) olds.push(x.material); });
      olds.forEach(function (o) { o.dispose(false, false); });
      Object.keys(s.anims).forEach(function (k) { s.anims[k].dispose(); });
      s.root.dispose(false, false);   // 빈 묶음 노드만 남았다(메시는 위에서 떼어 냄)
      return {
        names: names, material: m,
        // 새 메시 한 벌(꼴은 원본과 공유 — 가벼움). 여러 개를 놓을 땐 받은 메시에 thinInstanceAdd
        make: function (name, id) { var o = src[name]; if (!o) return null; var x = o.clone(id || name); x.setEnabled(true); x.isPickable = false; return x; },
        // 원본 크기(땅 기준으로 구운 꼭짓점의 경계 상자) — 자리 맞추기 · 크기 맞추기용
        size: function (name) { var o = src[name]; if (!o) return null; var bb = o.getBoundingInfo().boundingBox; return { min: bb.minimum.clone(), max: bb.maximum.clone() }; }
      };
    });
  }

  /* ───────── 공용: 파티 몸 표 · 동작 틀기 ─────────
     나 = 마법사(모자 · 옷이 내 색 — 쿼터뷰로 내려다봐도 큰 모자 원판이 나) · 1 = 도적 · 2 = 기사(투구 벗음, 망토가 그 사람 색) · 3 = 마법사(모자 벗음)
     위에서 봐도 실루엣이 다르게. 바바리안은 수염 난 어른이라 안 씀(우리 파티는 아이들) */
  var CAST = [{ model: 'Mage' }, { model: 'Rogue' }, { model: 'Knight', hide: ['Knight_Helmet'] }, { model: 'Mage', hide: ['Mage_Hat'] }];
  // 스킬 → 동작 [이름, 보여 줄 초, 빠르기]. 물살 돌진은 달리기(몸을 숙여) · cheer = 감정표현 · use = 핫스폿 · 점검대 쓰기
  var ACT = { basic: ['1H_Ranged_Shoot', 0.42, 1.6], bubble: ['Throw', 0.55, 1.4], whirl: ['2H_Melee_Attack_Spin', 0.8, 1.15], tide: ['Spellcast_Raise', 1.1, 1], hurt: ['Hit_A', 0.4, 1.4],
    dash: ['Running_A', 0.3, 2.2], cheer: ['Cheer', 1.5, 1.1], use: ['Interact', 0.9, 1.3] };
  function play(c, name, loop, speed, restart) {
    var g = c.M && c.M.anims[name]; if (!g) return false;
    if (c.animG === g && g.isStarted && !restart) { g.speedRatio = speed || 1; return true; }
    if (c.animG && c.animG !== g) c.animG.stop();
    c.animG = g; c.anim = name;
    if (g.isStarted) g.goToFrame(g.from); else g.start(loop, speed || 1, g.from, g.to, false);
    g.loopAnimation = loop; g.speedRatio = speed || 1;
    c.animLeft = loop ? 1e9 : (g.to - g.from) / 60 / (speed || 1);
    return true;
  }
  function ok() {
    var B = window.BABYLON;
    return !!(B && B.SceneLoader && (B.SceneLoader.IsPluginForExtensionAvailable ? B.SceneLoader.IsPluginForExtensionAvailable('.glb') : true));
  }

  DL.Models = {
    BASE: BASE, CLOTH: CLOTH, CAST: CAST, ACT: ACT, play: play, ok: ok,
    bytes: bytes, prefetch: prefetch, load: load, character: character, kit: kit,
    tint: tintCanvas,
    progress: function () { return { done: prog.got, total: prog.want }; },   // 받기 시작한 모델 파일 중 끝난 수(F 12/5 불러오는 중 막대)
    status: function () { return { loaded: stat.loaded.slice(), failed: stat.failed.slice(), embedded: Object.keys(DL.ModelData || {}).length }; }
  };
})();
