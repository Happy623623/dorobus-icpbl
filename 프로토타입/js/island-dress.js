/* island-dress.js — 섬 소품을 무료(CC0) 모델로 갈아입히기 (기획/28 B · 영균 12/4 밤 "전체 맵 퀄리티도 도로버스 기존 그거 잘 살려서" · "지금 그냥 찰흙 그 자체잖아")
   world.js 가 찰흙 소품을 만들며 자리와 원본 메시를 ctl.dress 에 적어 두면, 여기서 같은 자리에 Kenney 키트 모델(thin instance)을 놓고 찰흙을 숨긴다.
   못 읽으면(로더 없음 · 묶음 없음 · 오류) 찰흙 그대로 — 오류 없이. 자리 · 장애물 · 길찾기는 world.js 그대로(그림만 바꾼다).
   팩 = Kenney Coaster · Fantasy Town · Graveyard · Holiday Kit (모두 CC0, 같은 Kenney 새 키트 계열 = 한 그림체) + Nature Kit(꽃 — 옛 키트, 꼭짓점 색). 출처 · 사용 허락 = assets/cc0/CREDITS.md
   도로랜드에만 있는 것(하모니아 · 전광판 · 관람차 · 회전목마 · 인포메이션 · 점검대 · 승강장 · 포털 · 나무 터널 아치 · 롤롤이)은 팩 모델로 바꾸지 않는다 —
   world.js 가 둥근 도형으로 다시 빚는다(기획/28 B 2차). 여기서는 흔한 소품(나무 · 꽃 · 바위 · 등 · 의자 · 노점 · 코스터 레일)만.
   3차: 넓힌 섬 장소(world.js PLACE_BUILD)가 prop() 으로 적은 소품 자리(I.dress.places — 묘비 · 쇠 울타리 · 연잎 · 통나무 · 등불 · 생울타리 · 줄 울타리 · 정비동 차량)도 여기서 놓는다(placeProps).

   장소 · 이름 근거: 자료/도로랜드-섬-지도-2026-10-19.md
     · 롤러코스터 줄: "동쪽 끝 나무 터널" → 나무 터널 구역(이상 현상, 보스 포털)의 시든 나무 · 부서진 레일 (영균 11/30 보스 구역 = 롤러코스터 동쪽 끝 나무 터널)
     · 관리동 · 정비동 줄: "롤러코스터 차량 정비" → 롤러코스터 차량은 Kenney 코스터 키트 차량(토벌 경기장과 같은 모습)
   이야기 근거: 자료/도로랜드-이야기책-웹툰-원문-2026-10-12.md — 도로랜드 = 기술과 자연이 어우러진 놀이공원 → 나무 · 꽃 · 물길이 많은 놀이공원,
     이상 현상 구역은 같은 나무 · 레일이 보랏빛으로 시들고 부서진 모습(새 물건을 들이지 않고 같은 것이 망가진 것으로).

   DL.IslandDress.dress(ctl, h) → Promise<{ trees, props, coaster, ... }>   world.js 가 섬을 만든 뒤 한 번 부른다(h = world 도우미)
   DL.IslandDress.status()       → 마지막 결과(시험용) */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var B = globalThis.BABYLON;
  if (!B) return;
  var V3 = B.Vector3, C3 = B.Color3, TAU = Math.PI * 2;
  var KITS = { coaster: 'kenney-coaster/coaster-kit.glb', town: 'kenney-town/town-kit.glb', grave: 'kenney-graveyard/graveyard-kit.glb', holiday: 'kenney-holiday/holiday-kit.glb', nature: 'kenney-nature/nature-kit.glb' };
  var last = null;

  function rng(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* 같은 모델 여럿 = thin instance 하나(그리기 한 번). list = [{ x, y, z, yaw, pitch, roll, s | sx sy sz, c: [r, g, b] }] */
  function thin(I, K, name, list, opt) {
    opt = opt || {};
    if (!list.length) return null;
    var m = K.make(name, 'dz-' + name); if (!m) return null;
    var n = list.length, buf = new Float32Array(n * 16), col = opt.tint ? new Float32Array(n * 4) : null;
    var q = new B.Quaternion(), mx = new B.Matrix(), sc = new V3(), p = new V3();
    list.forEach(function (t, i) {
      if (t.q) q.copyFrom(t.q); else B.Quaternion.RotationYawPitchRollToRef(t.yaw || 0, t.pitch || 0, t.roll || 0, q);
      sc.set(t.sx || t.s || 1, t.sy || t.s || 1, t.sz || t.s || 1); p.set(t.x, t.y || 0, t.z);
      B.Matrix.ComposeToRef(sc, q, p, mx); mx.copyToArray(buf, i * 16);
      if (col) { var c = t.c || [1, 1, 1]; col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = 1; }
    });
    m.thinInstanceSetBuffer('matrix', buf, 16, true);
    if (col) m.thinInstanceSetBuffer('color', col, 4, true);
    m.thinInstanceRefreshBoundingInfo(false);
    m.isPickable = false; m.receiveShadows = true;
    if (opt.cast) I.sg.addShadowCaster(m, false);
    if (opt.low && I.glow) I.glow.addExcludedMesh(m);   // 낮은 소품은 빛 번짐(글로우)을 가리지 않는다 — 그리기 한 번 아낌
    m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true;
    I.dressMeshes.push(m);
    return m;
  }
  // 꽃 키트(Nature Kit) 꽃 여섯 가지 · 파스텔 쪽으로 살짝 밝힘(인스턴스 색 > 1 = 밝게)
  var FLOWERS = ['flower_purpleA', 'flower_redA', 'flower_yellowA', 'flower_purpleC', 'flower_redC', 'flower_yellowC'], PASTEL = [1.18, 1.14, 1.16];
  function hide(list) { (list || []).forEach(function (m) { if (m && !m.isDisposed()) m.setEnabled(false); }); }
  // 색 살짝 흔들기(같은 나무가 줄지어 똑같아 보이지 않게) — 1 근처 곱
  function jit(r, k, base) { var b = base || [1, 1, 1], d = (r() - 0.5) * k; return [b[0] * (1 + d), b[1] * (1 + d * 0.6), b[2] * (1 + d * 0.4)]; }

  /* ───────── 나무 · 덤불 · 꽃 · 바위 · 풀 ───────── */
  function nature(I, h, K) {
    var D = I.dress, r = rng(41), out = {};
    if (D.trees) {
      var round = [], tall = [], pine = [], fall = [];
      D.trees.list.forEach(function (s, k) {
        var x = s[0], z = s[1], sz = s[2], y = h.groundY(x, z);
        if (s[3] === 0) {
          // 둥근 나무: 코스터 키트 나무(토벌 경기장과 같은 나무). 찰흙 키 ≈ 5.5 × 크기
          if (k % 3 === 2) tall.push({ x: x, y: y, z: z, yaw: s[4], s: sz * 3.0, c: jit(r, 0.16) });
          else round.push({ x: x, y: y, z: z, yaw: s[4], s: sz * 4.4, c: jit(r, 0.16) });
        } else {
          // 뾰족 나무: 층층 소나무, 넷 중 하나는 가을빛(2026 가을 시즌 — world.js PAL.leaf 의 가을빛 자리)
          var t = { x: x, y: y + 0.1 * sz * 2.4, z: z, yaw: s[4], s: sz * 2.45, c: jit(r, 0.12) };
          (k % 4 === 1 ? fall : pine).push(t);
        }
      });
      thin(I, K.coaster, 'tree', round, { cast: true, tint: true });
      thin(I, K.coaster, 'tree-large', tall, { cast: true, tint: true });
      thin(I, K.grave, 'pine', pine, { cast: true, tint: true });
      thin(I, K.grave, 'pine-fall', fall, { cast: true, tint: true });
      hide(D.trees.clay);
      out.trees = D.trees.list.length;
    }
    if (D.bushes) {
      // 덤불: 풀 포기 둘을 크게 — 광장 둘레 생울타리 자리
      var bush = D.bushes.list.map(function (b) { return { x: b[0], y: h.groundY(b[0], b[1]), z: b[1], yaw: r() * TAU, s: 2.0 + r() * 0.9, c: jit(r, 0.2) }; });
      thin(I, K.coaster, 'grass', bush, { tint: true, low: true });
      hide(D.bushes.clay);
      out.bushes = bush.length;
    }
    if (D.flowers) {
      // 꽃밭(기획/28 B 2차 — 모두 같은 파란 꽃이던 것): 꽃밭마다 꽃 두 종(보라 · 빨강 · 노랑 × 두 모양, Nature Kit) 여러 포기 + 가운데 덤불 · 가끔 버섯.
      //   꽃 키트를 못 읽으면 예전처럼 코스터 키트 꽃 한 포기
      var fl = [];
      if (K.nature) {
        var byName = {};
        D.flowers.beds.forEach(function (b, bi) {
          var y = h.groundY(b[0], b[1]), sp = [FLOWERS[bi % FLOWERS.length], FLOWERS[(bi * 3 + 2) % FLOWERS.length]], n = 6 + Math.round(b[2] * 3);
          (byName.plant_bush = byName.plant_bush || []).push({ x: b[0], y: y, z: b[1], yaw: r() * TAU, s: 3.0 + b[2] * 0.8, c: jit(r, 0.12, [1.08, 1.12, 1.04]) });
          for (var j = 0; j < n; j++) {
            var a = r() * TAU, d = 0.5 + Math.sqrt(r()) * (b[2] + 0.5), nm = sp[j % 2];
            (byName[nm] = byName[nm] || []).push({ x: b[0] + Math.cos(a) * d, y: y, z: b[1] + Math.sin(a) * d, yaw: r() * TAU, s: 3.0 + r() * 1.1, c: PASTEL });
          }
          if (bi % 4 === 1) (byName.mushroom_tanGroup = byName.mushroom_tanGroup || []).push({ x: b[0] + b[2] + 0.6, y: y, z: b[1] - 0.4, yaw: r() * TAU, s: 2.4, c: PASTEL });
        });
        Object.keys(byName).forEach(function (nm) { thin(I, K.nature, nm, byName[nm], { low: true, tint: true }); fl = fl.concat(byName[nm]); });
        out.flowerKinds = Object.keys(byName).length;
      } else {
        D.flowers.beds.forEach(function (b) {
          var y = h.groundY(b[0], b[1]);
          fl.push({ x: b[0], y: y, z: b[1], yaw: r() * TAU, s: 2.1 + b[2] * 0.8 });
          for (var j = 0; j < 2; j++) { var a = r() * TAU, d = b[2] + 0.4; fl.push({ x: b[0] + Math.cos(a) * d, y: y, z: b[1] + Math.sin(a) * d, yaw: r() * TAU, s: 1.2 + r() * 0.4 }); }
        });
        thin(I, K.coaster, 'flowers', fl, { low: true });
      }
      hide(D.flowers.clay);
      out.flowers = fl.length;
    }
    if (D.wideFlowers && K.nature) {
      // 넓힌 섬의 꽃(사계절 정원 · 키즈 라군 둘레): 찰흙 공 꽃의 색에 가까운 꽃 종류로(분홍 · 빨강 → 빨강, 노랑 · 주황 → 노랑, 그 밖 → 보라)
      var wf = {};
      D.wideFlowers.list.forEach(function (f, k) {
        var c = C3.FromHexString(f[3]), hsv = c.toHSV(), hue = hsv.r, kind = hsv.g < 0.12 ? 'purple' : (hue < 20 || hue > 320) ? 'red' : hue < 70 ? 'yellow' : 'purple';
        var nm = 'flower_' + kind + (k % 2 ? 'A' : 'C');
        (wf[nm] = wf[nm] || []).push({ x: f[0], y: f[1] - 0.18, z: f[2], yaw: r() * TAU, s: 2.7 + r() * 0.7, c: PASTEL });
      });
      Object.keys(wf).forEach(function (nm) { thin(I, K.nature, nm, wf[nm], { low: true, tint: true }); });
      hide(D.wideFlowers.clay);
      out.wideFlowers = D.wideFlowers.list.length;
    }
    if (D.rocks) {
      // 바닷가 바위: 판타지 마을 키트 바위(보랏빛 회색 — 키트 공통 돌 색)
      var big = [], small = [], wide = [];
      D.rocks.list.forEach(function (q, k) {
        var t = { x: q[0], y: q[1] - 0.15, z: q[2], yaw: q[6], sx: q[3] * 1.25, sy: q[3] * 1.25 * Math.max(0.6, q[4] * 1.3), sz: q[3] * 1.25 * q[5] };
        (k % 3 === 0 ? big : k % 3 === 1 ? small : wide).push(t);
      });
      thin(I, K.town, 'rock-large', big, { cast: true, low: true }); thin(I, K.town, 'rock-small', small, { cast: true, low: true }); thin(I, K.town, 'rock-wide', wide, { low: true });
      hide(D.rocks.clay);
      out.rocks = D.rocks.list.length;
    }
    // 홀로그램 고목(섬 지도 '홀로그램 고목'): 줄기 · 홀로그램 잎 · 화분은 우리 것, 찰흙 잎 덩어리만 키트 나무 머리로(덩어리마다 하나, 줄기는 잎 속에 묻힘)
    if (D.bigTree) {
      var bt = D.bigTree, crowns = [];
      bt.blobs.forEach(function (b, k) {
        var sc = b[3] * 2 / 0.86 * 0.98;   // 키트 나무 머리 지름 0.86, 머리 가운데 높이 ≈ 0.78
        crowns.push({ x: bt.x + b[0], y: b[1] - 0.78 * sc, z: bt.z + b[2], yaw: k * 1.7, s: sc, c: jit(r, 0.12, [1.02, 1.06, 1]) });
      });
      thin(I, K.coaster, 'tree', crowns, { cast: true, tint: true });
      hide(bt.clay);
      out.bigTree = crowns.length;
    }
    // 풀 포기: 잔디밭에 흩어 놓는다(길 · 광장 · 물 · 장애물 밖) — 평평한 초록 위에 결이 생긴다
    if (h.lawn) {
      var grass = [], tries = 0, want = 520;
      while (grass.length < want && tries < want * 12) {
        tries++;
        var a = r() * TAU, rr = Math.sqrt(r()) * h.radius * 0.93, gx = Math.cos(a) * rr, gz = Math.sin(a) * rr;
        if (!h.lawn(gx, gz)) continue;
        grass.push({ x: gx, y: h.groundY(gx, gz), z: gz, yaw: r() * TAU, s: 0.9 + r() * 0.8, c: jit(r, 0.25) });
      }
      thin(I, K.coaster, 'grass', grass, { tint: true, low: true });
      out.grass = grass.length;
    }
    return out;
  }

  /* ───────── 가로등 · 의자 · 휴지통 · 수레 · 꼬마전구 ───────── */
  function props(I, h, K) {
    var D = I.dress, r = rng(57), out = {};
    if (D.lamps) {
      // 가로등: 길가 = 등 하나, 광장 둘레 = 등 둘(옆으로 팔). 찰흙 키 3.6m = 키트 1.27 × 2.8
      var S = 2.8, one = [], two = [], glows = [];
      D.lamps.list.forEach(function (l, k) {
        var x = l[0], z = l[1], y = h.groundY(x, z), onPlaza = Math.hypot(x - h.plaza[0], z - h.plaza[1]) < h.plazaR + 3;
        var yaw = onPlaza ? Math.atan2(x - h.plaza[0], z - h.plaza[1]) + Math.PI / 2 : (x > 0 ? -Math.PI / 2 : Math.PI / 2);   // 광장: 팔이 둘레 방향 · 길: 등이 길 쪽
        (onPlaza ? two : one).push({ x: x, y: y, z: z, yaw: yaw, s: S });
        // 등불 빛: 키트 등 유리 자리(로컬 z ±0.25, y 1.07)
        (onPlaza ? [0.25, -0.25] : [0.25]).forEach(function (lz) { glows.push({ x: x + Math.sin(yaw) * lz * S, y: y + 1.07 * S, z: z + Math.cos(yaw) * lz * S, s: 1 }); });
      });
      thin(I, K.grave, 'lightpost-single', one, { cast: true }); thin(I, K.grave, 'lightpost-double', two, { cast: true });
      var g = B.MeshBuilder.CreateSphere('dz-lampglow', { diameter: 0.42, segments: 8 }, I.scene);
      g.material = h.glowMat(I.scene, 'dz-lampglow', '#FFE3B8', 0.55); g.setEnabled(false);
      var gk = { make: function () { var c = g.clone('dz-lampglow'); c.setEnabled(true); return c; } };
      var gm = thin(I, gk, 'lampglow', glows, {}); if (gm) h.markGlow(gm, 0.8);
      g.dispose();
      hide(D.lamps.clay);
      out.lamps = D.lamps.list.length;
      // 꼬마전구 줄: 광장 둘레 이웃한 등 사이에 걸친다(축제 놀이공원) — 등 머리 높이
      var ring = two.slice().sort(function (a, b) { return Math.atan2(a.z - h.plaza[1], a.x - h.plaza[0]) - Math.atan2(b.z - h.plaza[1], b.x - h.plaza[0]); }), lights = [];
      for (var i = 0; i < ring.length; i++) {
        var p = ring[i], q = ring[(i + 1) % ring.length], d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d > 16 || d < 2) continue;
        lights.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 + 3.05, z: (p.z + q.z) / 2, sx: d, sy: 2.6, sz: 2.6, q: lineQ(p, q) });
      }
      var lm = thin(I, K.holiday, 'lights-colored', lights, {}); out.lights = lights.length;
      if (lm) h.markGlow(lm, 0.25);
    }
    if (D.benches) {
      // 의자: 코스터 키트 의자(토벌 경기장과 같은 것). 찰흙 등받이 = +z → 키트 의자 앞(+z)을 반대로
      var bl = [], bins = [];
      D.benches.list.forEach(function (b, k) {
        var y = h.groundY(b[0], b[1]);
        bl.push({ x: b[0], y: y, z: b[1], yaw: b[2] + Math.PI, s: 2.7 });
        if (k % 2 === 0) { var side = [Math.cos(b[2]) * 1.9, -Math.sin(b[2]) * 1.9]; bins.push({ x: b[0] + side[0], y: y, z: b[1] + side[1], yaw: b[2], s: 2.1 }); }
      });
      thin(I, K.coaster, 'bench', bl, { cast: true, low: true }); thin(I, K.coaster, 'trash', bins, { cast: true, low: true });
      hide(D.benches.clay);
      out.benches = bl.length;
    }
    if (D.cart) {
      var c = K.town.make('cart', 'dz-cart');
      if (c) { c.position.set(D.cart.x, h.groundY(D.cart.x, D.cart.z), D.cart.z); c.rotation.y = 0.6; c.scaling.setAll(2.1); c.receiveShadows = true; I.sg.addShadowCaster(c, false); c.freezeWorldMatrix(); I.dressMeshes.push(c); hide(D.cart.clay); out.cart = 1; }
    }
    if (D.stalls) {
      // 정문 거리 먹거리 노점(섬 지도 '메인 스트리트' — 츄러스 · 솜사탕 · 팝콘): 코스터 키트 먹거리 · 음료 노점 + 판타지 마을 빨강 · 초록 차양 노점을 번갈아.
      //   찰흙 노점 폭 3.2m 에 맞춰 크기를 맞추고, 모델 원점이 가운데가 아니면 경계 상자 가운데를 자리에 맞춘다. 찰흙 노점 앞(local +z) = 길 쪽
      var kinds = [[K.coaster, 'stall-food'], [K.town, 'stall-red'], [K.coaster, 'stall-drinks'], [K.town, 'stall-green']], lists = kinds.map(function () { return []; });
      D.stalls.list.forEach(function (st) {
        var k = st[3] % 4, kk = kinds[k], sz = kk[0] && kk[0].size(kk[1]); if (!sz) return;
        var w = sz.max.x - sz.min.x, sc = 3.3 / w, cx = (sz.min.x + sz.max.x) / 2 * sc, cz = (sz.min.z + sz.max.z) / 2 * sc, yaw = st[2] + Math.PI, c = Math.cos(yaw), sn = Math.sin(yaw);   // 키트 노점 앞 = -z → 뒤로 돌려 길을 보게
        lists[k].push({ x: st[0] - (cx * c + cz * sn), y: h.groundY(st[0], st[1]) - sz.min.y * sc, z: st[1] - (-cx * sn + cz * c), yaw: yaw, s: sc });
      });
      var n = 0;
      kinds.forEach(function (kk, k) { if (kk[0] && lists[k].length && thin(I, kk[0], kk[1], lists[k], { cast: true })) n += lists[k].length; });
      if (n === D.stalls.list.length) hide(D.stalls.clay);
      out.stalls = n;
    }
    return out;
  }
  // 두 등 사이 줄: 키트 꼬마전구(로컬 x 로 늘어짐)의 x 축이 p → q 를 향하게
  function lineQ(p, q) { var yaw = Math.atan2(q.x - p.x, q.z - p.z) - Math.PI / 2; return B.Quaternion.RotationYawPitchRoll(yaw, 0, 0); }

  /* ───────── 롤러코스터: 나무 레일 · 기둥 · 차량 (토벌 경기장과 같은 코스터 키트) ───────── */
  function coaster(I, h, K) {
    var C = I.C; if (!C || !C.P) return null;
    var P = C.P, S = C.S, N = C.N, T = C.T, n = C.n, segs = [], sups = [];
    var x = new V3(), q = new B.Quaternion(), rot = new B.Matrix();
    for (var i = 0; i < n; i += 2) {
      var j = (i + 2) % n, a = P[i], b = P[j], mid = a.add(b).scale(0.5), len = V3.Distance(a, b);
      // 레일 방향(T) · 위(N) 로 돌림: x = N × T (왼손 좌표)
      var t = b.subtract(a).normalize(), up = N[i].add(N[j]).normalize();
      V3.CrossToRef(up, t, x); x.normalize(); V3.CrossToRef(t, x, up);
      B.Matrix.FromXYZAxesToRef(x, up, t, rot); B.Quaternion.FromRotationMatrixToRef(rot, q);
      var o = mid.subtract(up.scale(0.32));
      segs.push({ x: o.x, y: o.y, z: o.z, q: q.clone(), sx: 1.35, sy: 1.35, sz: len * 1.03 });
    }
    for (var k = 0; k < n; k += 7) {
      if (P[k].y < 1.4) continue;
      var hgt = P[k].y - 0.42;
      sups.push({ x: P[k].x, y: 0, z: P[k].z, yaw: Math.atan2(T[k].x, T[k].z), sx: 1.3, sy: hgt, sz: 1.3 });
    }
    thin(I, K.coaster, 'coaster-wood-track', segs, { cast: true });
    thin(I, K.coaster, 'support-small-bottom', sups, { cast: true });
    hide(C.clay);
    // 차량: 앞차 + 객차 둘(키트 열차는 앞이 -z → 뒤로 돌려 단다), 우리 찰흙 차는 숨김
    (C.cars || []).forEach(function (node, ci) {
      var car = K.coaster.make(ci === 0 ? 'coaster-train-front' : 'coaster-train', 'dz-car' + ci); if (!car) return;
      node.getChildMeshes(true).forEach(function (m) { m.setEnabled(false); });
      car.parent = node; car.rotation.y = Math.PI; car.scaling.setAll(1.35); car.position.y = -0.05; car.receiveShadows = true; I.sg.addShadowCaster(car, false);
      I.dressMeshes.push(car);
    });
    return { segs: segs.length, sups: sups.length };
  }

  /* ───────── 넓힌 섬 장소 소품 (기획/28 B 3차) ─────────
     world.js PLACE_BUILD 가 prop() 으로 적어 둔 자리(I.dress.places = [{ kit, name, x, y, z, yaw, s, c, cast }])에 키트 모델을 thin instance 로.
     모델은 경계 상자 가운데(x, z)를 그 자리에 맞추고 바닥(최소 y)을 땅에 붙인다(자연 키트는 바닥이 -0.2). 같은 모델은 섬 전체에서 그리기 한 번 */
  function placeProps(I, h, K) {
    var list = I.dress.places || [], by = {}, out = {};
    list.forEach(function (p) { var k = p.kit + '|' + p.name; (by[k] = by[k] || []).push(p); });
    Object.keys(by).forEach(function (key) {
      var a = by[key], kit = K[a[0].kit], name = a[0].name, sz = kit && kit.size(name); if (!sz) return;
      var cx = (sz.min.x + sz.max.x) / 2, cz = (sz.min.z + sz.max.z) / 2, lift = -sz.min.y, tint = a.some(function (p) { return !!p.c; });
      var L = a.map(function (p) {
        var sx = p.sx || p.s, sy = p.sy || p.s, sz2 = p.sz || p.s, c = Math.cos(p.yaw), sn = Math.sin(p.yaw), ox = cx * sx, oz = cz * sz2;
        return { x: p.x - (ox * c + oz * sn), y: p.y + lift * sy, z: p.z - (-ox * sn + oz * c), yaw: p.yaw, sx: sx, sy: sy, sz: sz2, c: tint ? (p.c || [1, 1, 1]) : null };
      });
      // 그림자 · 빛 번짐 가림 대상에서 뺀다: 작은 소품이라 티가 안 나고, 모델마다 그리기 두 번씩 늘던 것(정비동 근처 자리에서 그리는 시간 1.5배 넘음 → 줄임)
      if (thin(I, kit, name, L, { tint: tint, low: true })) out[name] = (out[name] || 0) + L.length;
    });
    return out;
  }

  /* ───────── 나무 터널 이상 현상 구역 (demo-island.js 가 만든 'boss-zone') ─────────
     시든 나무 = 같은 층층 소나무가 잿빛 보라로 시들고 기울어짐 · 부서진 레일 = 같은 코스터 나무 레일 토막 · 쓰러진 울타리 · 그루터기 · 잔해.
     구역은 섬이 준비된 뒤 생기므로 장면을 지켜보다가 생기면 한 번 입힌다(이름: boss-zone · zone-tree · zone-rail). 없으면 아무것도 안 함 */
  var DEAD = [0.62, 0.56, 0.72], DEAD2 = [0.5, 0.46, 0.6], WILT = [0.86, 0.72, 0.98], WILT2 = [0.74, 0.62, 0.9];   // 시든 나무 = 가을빛 소나무 × 연보라(잿빛 분홍)
  function zone(I, h, K, root) {
    var r = rng(91), dead = [], fallen = [], rails = [], stumps = [], debris = [], fence = [], rocks = [], out = { trees: 0, rails: 0 };
    root.getChildTransformNodes(false).forEach(function (tn) {
      if (tn.name === 'zone-tree') {
        tn.computeWorldMatrix(true);
        var p = tn.getAbsolutePosition();
        tn.getChildMeshes(false).forEach(function (m) { m.setEnabled(false); });
        dead.push({ x: p.x, y: p.y + 0.15, z: p.z, yaw: tn.rotation.y, pitch: tn.rotation.x, roll: tn.rotation.z, s: 2.3 + r() * 0.5, c: r() < 0.5 ? WILT : WILT2 });
        stumps.push({ x: p.x + 1.3, y: p.y, z: p.z - 0.8, yaw: r() * TAU, s: 1.8 + r() * 0.6, c: DEAD2 });
        out.trees++;
      } else if (tn.name === 'zone-rail') {
        tn.computeWorldMatrix(true);
        var rp = tn.getAbsolutePosition();
        tn.getChildMeshes(false).forEach(function (m) { m.setEnabled(false); });
        rails.push({ x: rp.x, y: rp.y - 0.1, z: rp.z, yaw: tn.rotation.y, pitch: tn.rotation.x, roll: tn.rotation.z, sx: 1.25, sy: 1.25, sz: 1.6 });
        debris.push({ x: rp.x + (r() - 0.5) * 2.4, y: rp.y - 0.12, z: rp.z + (r() - 0.5) * 2.4, yaw: r() * TAU, s: 2.4 });
        out.rails++;
      }
    });
    // 구역 자리 · 크기: 나무 터널 아치(wood-tunnel)와 갈라진 땅(zone-ground, 지름 = 반지름 × 2.6)에서 읽는다
    var tun = root.getChildTransformNodes(false).filter(function (n) { return n.name === 'wood-tunnel'; })[0];
    var gm = root.getChildMeshes(false).filter(function (m) { return m.name === 'zone-ground'; })[0];
    var Z = null;
    if (tun) {
      var ry = tun.rotation.y, gr0 = gm ? gm.getBoundingInfo().boundingBox.extendSize.x * 2 / 2.6 : 10;
      Z = { x: tun.position.x, z: tun.position.z, r: gr0, face: [Math.sin(ry), Math.cos(ry)] };
    }
    if (Z) {
      // 둘레: 부서진 울타리 · 쓰러진 시든 나무 · 바위(터널 앞길은 비운다)
      var fy = Math.atan2(Z.face[0], Z.face[1]);
      for (var k = 0; k < 18; k++) {
        var a = k / 18 * TAU + 0.1, dd = Math.abs(Math.atan2(Math.sin(a - fy), Math.cos(a - fy)));
        var ax = Math.sin(a), az = Math.cos(a);
        if (dd < 0.55) continue;
        var rr = Z.r * 1.08, fx = Z.x + ax * rr, fz = Z.z + az * rr;
        if (k % 3 !== 1) fence.push({ x: fx, y: h.groundY(fx, fz), z: fz, yaw: a + Math.PI / 2, roll: (r() - 0.5) * 0.3, s: 2.3, c: DEAD });
        if (k % 4 === 0) { var ox = Z.x + ax * (Z.r * 0.85), oz = Z.z + az * (Z.r * 0.85); rocks.push({ x: ox, y: h.groundY(ox, oz), z: oz, yaw: r() * TAU, s: 2.2 + r() * 1.2, c: DEAD }); }
        if (k % 5 === 2) { var lx = Z.x + ax * (Z.r * 0.7), lz = Z.z + az * (Z.r * 0.7); fallen.push({ x: lx, y: h.groundY(lx, lz) + 0.6, z: lz, yaw: a, roll: Math.PI / 2 - 0.15, s: 2.0, c: WILT2 }); }
      }
    }
    var gr = K.grave;
    thin(I, gr, 'pine-fall-crooked', dead, { cast: true, tint: true });
    thin(I, gr, 'pine-fall-crooked', fallen, { cast: true, tint: true });
    thin(I, gr, 'trunk', stumps, { cast: true, tint: true, low: true });
    thin(I, gr, 'fence-damaged', fence, { cast: true, tint: true, low: true });
    thin(I, gr, 'rocks-tall', rocks, { cast: true, tint: true, low: true });
    thin(I, gr, 'debris-wood', debris, { low: true });
    thin(I, K.coaster, 'coaster-wood-straight', rails, { cast: true });
    return out;
  }
  function watchZone(I, h, K, res) {
    var tries = 0;
    function look() {
      var root = I.scene.getTransformNodeByName('boss-zone');
      if (root && !root.isDisposed()) { res.zone = zone(I, h, K, root); I.dressed.zone = res.zone; return true; }
      return false;
    }
    if (look()) return;
    var ob = I.scene.onAfterRenderObservable.add(function () {
      if (++tries % 20) return;                               // 스무 장면마다 한 번만 찾아본다
      if (look() || tries > 20 * 60 * 5) I.scene.onAfterRenderObservable.remove(ob);   // 5분 넘게 안 생기면 그만
    });
  }

  /* ───────── 스킬 → 아이 동작 (임시 다리) ─────────
     섬의 스킬 이펙트는 시연 층(demo-island.js)이 DL.SkillFX.cast 로 그린다. 그때 시전자 자리(from)에 있는 아이(나 · 봇)에게 같은 동작을 틀어 준다.
     시연 층이 DL.World.player.act(id) · bots.act(id, kind) 를 직접 부르게 되면 이 다리는 지운다(기획/28 A 이식 뒤). */
  function bridgeSkillAnims(I) {
    var FX = DL.SkillFX; if (!FX || FX.__dlActBridge || typeof FX.cast !== 'function') return false;
    var orig = FX.cast;
    FX.cast = function (scene, o) {
      try {
        var ak = o && DL.Skills && DL.Skills.kind ? DL.Skills.kind(o.id) : o && o.id;   // 계열 스킬(햇살 돌진 …)은 같은 모양 물 스킬 동작
        if (scene === I.scene && o && o.from && DL.World && DL.Models && DL.Models.ACT[ak]) {
          var me = DL.World.playerPos(), best = null, bd = 0.9;
          if (Math.hypot(me.x - o.from.x, me.z - o.from.z) < bd) best = 'me';
          else (I.dressBots ? I.dressBots() : []).forEach(function (b) { var d = Math.hypot(b.x - o.from.x, b.z - o.from.z); if (d < bd) { bd = d; best = b.id; } });
          if (best === 'me') DL.World.player.act(ak); else if (best) DL.World.bots.act(best, ak);
        }
      } catch (e) { /* 동작은 덤 — 이펙트는 그대로 */ }
      return orig.apply(this, arguments);
    };
    FX.__dlActBridge = true;
    return true;
  }

  function dress(I, h) {
    if (!DL.Models || !DL.Models.ok()) return Promise.resolve(null);
    I.dressMeshes = I.dressMeshes || [];
    I.dressed = { loading: true };
    var names = Object.keys(KITS);
    return Promise.all(names.map(function (k) { return DL.Models.kit(I.scene, KITS[k], { pastel: k === 'grave' ? 0.12 : 0.22 }).catch(function () { return null; }); })).then(function (list) {
      var K = {}; names.forEach(function (k, i) { K[k] = list[i]; });
      var res = { kits: names.filter(function (k) { return K[k]; }) };
      if (K.coaster && K.grave && K.town) Object.assign(res, nature(I, h, K));
      if (K.coaster && K.grave && K.town && K.holiday) Object.assign(res, props(I, h, K));
      if (K.coaster) res.coaster = coaster(I, h, K);
      if (I.dress.places) { res.placeProps = placeProps(I, h, K); res.placePropCount = Object.keys(res.placeProps).reduce(function (n, k) { return n + res.placeProps[k]; }, 0); }
      if (K.coaster && K.grave) watchZone(I, h, K, res);
      res.bridge = bridgeSkillAnims(I);
      res.meshes = I.dressMeshes.length;
      I.dressed = res; last = res;
      return res;
    });
  }

  /* ───────── 마이룸: 침대 · 책상 · 의자 · 등 · 화분 (Kenney Furniture Kit, 재질 색을 꼭짓점 색으로 구운 것) ─────────
     도로버스 마이룸(자료/화면 06~09 · 회사 Babylon 3D 방)처럼 나무 바닥 위 둥근 가구. 선반 · 기념물 · 창문 · 액자 · 포털은 우리 것 그대로(핫스폿) */
  var roomLast = null;
  // 키트 가구 하나를 (x, z)에 바닥 기준으로: 모델 원점이 모서리라 경계 상자 가운데를 맞춘다
  function fit(R, K, name, x, z, yaw, s, y0) {
    var m = K.make(name, 'rm-' + name); if (!m) return null;
    var bb = m.getBoundingInfo().boundingBox, cx = (bb.minimum.x + bb.maximum.x) / 2 * s, cz = (bb.minimum.z + bb.maximum.z) / 2 * s, c = Math.cos(yaw), sn = Math.sin(yaw);
    m.scaling.setAll(s); m.rotation.y = yaw;
    m.position.set(x - (cx * c + cz * sn), (y0 || 0) - bb.minimum.y * s, z - (-cx * sn + cz * c));
    m.receiveShadows = true; R.sg.addShadowCaster(m, false); m.freezeWorldMatrix();
    return m;
  }
  function room(R, h) {
    if (!DL.Models || !DL.Models.ok() || !R || !R.dress) return Promise.resolve(null);
    return DL.Models.kit(R.scene, 'kenney-furniture/furniture-kit.glb', {}).then(function (K) {
      var D = R.dress, out = { pieces: 0 }, add = function (m) { if (m) out.pieces++; return m; };
      if (D.bed) { add(fit(R, K, 'bedSingle', D.bed.x, D.bed.z, Math.PI, 2.3)); add(fit(R, K, 'bear', D.bed.x + 0.35, D.bed.z + 1.2, Math.PI + 0.3, 1.7, 0.78)); hide(D.bed.clay); }
      if (D.desk) {
        add(fit(R, K, 'desk', D.desk.x, D.desk.z, Math.PI, 2.9));
        var top = 0.384 * 2.9;
        add(fit(R, K, 'lampRoundTable', D.desk.x - 0.7, D.desk.z + 0.25, Math.PI, 2.6, top));
        add(fit(R, K, 'books', D.desk.x + 0.45, D.desk.z + 0.1, Math.PI + 0.2, 2.6, top));
        hide(D.desk.clay);
        if (D.desk.bulb) { var b = D.desk.bulb; b.setParent(null); b.position.set(D.desk.x - 0.7, top + 0.5, D.desk.z + 0.25); b.scaling.setAll(1.5); }
      }
      if (D.stool) { add(fit(R, K, 'chair', D.stool.x, D.stool.z - 0.1, 0, 2.6)); hide(D.stool.clay); }
      if (D.plants) {
        D.plants.list.forEach(function (p, k) { add(fit(R, K, k === 2 ? 'plantSmall2' : 'pottedPlant', p[0], p[1], k * 1.3, k === 2 ? 5.2 : 3.0)); });
        hide(D.plants.clay);
      }
      roomLast = out; R.dressed = out;
      return out;
    }).catch(function () { return null; });
  }

  DL.IslandDress = { dress: dress, room: room, status: function () { return last; }, roomStatus: function () { return roomLast; }, KITS: KITS };
})();
