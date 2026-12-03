/* ─────────────────────────────────────────────────────────────────────────────
   도로랜드 가상의 섬 — 3D 세계 (js/world.js · 주인 A)
   계약: 프로토타입/SPEC.md 5절(DL.World API · 자리 이름) · 6절(3D 명세)
   이 파일은 DL.World 하나만 내보낸다. 외부 모델·텍스처·라이브러리 없이 Babylon 코어와
   절차적 도형만 쓴다. 이 화면의 대담함은 "불빛" 하나 — 나머지는 차분하게.

   차례: 1 공통·재질 / 2 하늘·바다·섬 / 3 관람차 / 4 롤러코스터 / 5 하모니아 / 6 전광판 /
         7 사파리 / 8 장식 / 9 아바타·오버레이 / 10 입력·카메라 / 11 연출 / 12 마이룸 / 13 API
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  const DL = window.DL = window.DL || {};
  const B = window.BABYLON;

  if (!B) {
    // 3D 엔진을 못 받았을 때도 다른 화면이 멈추지 않게 빈 계약만 둔다.
    const ok = () => Promise.resolve();
    const none = () => {};
    DL.World = {
      init: () => Promise.reject(new Error('3D 엔진(Babylon.js)을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.')),
      show: ok, setInput: none, sync: none, lightBulb: ok, lightSignal: ok, harmoniaNote: ok,
      stageCinematic: ok, ride: ok, endRide: ok, focus: ok, screenshot: () => Promise.resolve(''),
      upgradeBulb: ok, fireworks: ok, setVehicle: none, places: () => [], playerPos: () => ({ x: 0, z: 0 }), teleportTo: ok, mapGeometry: () => null, walkToPlace: () => false,
      player: { sitAt: none, stand: none, teleport: none },
      bots: { spawn: none, remove: none, walkTo: ok, sit: none, stand: none, say: none, emote: none, setHelp: none }
    };
    return;
  }

  /* ═════════════════════════════ 1. 공통 · 재질 ═════════════════════════════ */

  const V3 = B.Vector3, C3 = B.Color3, C4 = B.Color4, Mx = B.Matrix, Qn = B.Quaternion, MB = B.MeshBuilder;
  const TAU = Math.PI * 2, HALF = Math.PI / 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const EASE = {
    linear: k => k,
    inOut: k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
    out: k => 1 - Math.pow(1 - k, 3),
    in: k => k * k * k,
    sine: k => -(Math.cos(Math.PI * k) - 1) / 2,
    back: k => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); }
  };
  const hex = h => C3.FromHexString(h);
  const reduced = () => !!DL.reducedMotion;
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0; let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function emit(evt, payload) {
    if (typeof DL.emit !== 'function') return;
    try { DL.emit(evt, payload); } catch (err) { setTimeout(() => { throw err; }, 0); }
  }
  // Babylon rotation.y 와 같은 방향으로 (lx, lz)를 돌린다
  function rotY(lx, lz, yaw) { const c = Math.cos(yaw), s = Math.sin(yaw); return [lx * c + lz * s, -lx * s + lz * c]; }
  const yawOf = (dx, dz) => Math.atan2(dx, dz);           // +z 를 앞으로 보는 아바타 기준
  function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
  function hasBatchim(word) {
    const c = String(word || '').charCodeAt(String(word || '').length - 1);
    if (!(c >= 0xAC00 && c <= 0xD7A3)) return false;
    return (c - 0xAC00) % 28 !== 0;
  }
  const josa = (w, withB, without) => w + (hasBatchim(w) ? withB : without);

  /* 색 — 해 질 녘 하늘·바다는 차분하게, 놀이기구는 파스텔 장난감, 빛은 호박색 하나 */
  const PAL = {
    bulb: '#FFC24B', bulbDeep: '#E39B12', staff: '#5FD0FF', holo: '#FF8CC6', holoBlue: '#7FD0FF',
    cream: '#F5EEE3', stone: '#E8DAC3', stoneDark: '#C9B699', paving: '#E5D3B6',
    leg: '#A6C2E0', hub: '#F2A38C', coral: '#EE9C88', mint: '#9FDCC6', gold: '#E6BF72',
    navy: '#1B2340', night: '#141B33', wood: '#B98A5C', woodDark: '#8A6440',
    leaf: ['#5F9659', '#6FA35E', '#527F52', '#C98A4E', '#7EA862', '#D7A84E', '#5A8C5A', '#B8693F'],   // 초록 사이에 가을빛 조금 (2026 가을 시즌)
    gondola: ['#FFD98C', '#9FD2F2', '#F6B2C5', '#A7DDB2', '#FFBF8E', '#C9BAEE'],
    me: '#7CC79A'
  };

  /* 전구 등급 빛 (기획/24 3절) — 색은 규칙(DL.RULES.grades[g].color)에서, 없으면 아래 기본값.
     DL.state.bulbGrades 가 아예 없으면 예전처럼 모두 호박색, 있는데 그 전구 칸이 없으면 B(흰빛) */
  const GRADES = ['S', 'A', 'B'];
  const GRADE_RANK = { S: 3, A: 2, B: 1 };
  const GRADE_FALLBACK = { S: '#FFC24B', A: '#7FC8FF', B: '#FFF1CF' };
  function gradeHex(g) {
    const R = DL.RULES && DL.RULES.grades;
    const c = R && R[g] && R[g].color;
    return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : (GRADE_FALLBACK[g] || PAL.bulb);
  }
  const validGrade = g => (g === 'S' || g === 'A' || g === 'B' ? g : null);

  /* 배치(미터). 앞(포털·카메라) = -z, 오른쪽 = +x. 원문 모형 배치 [L2102]: 사파리 왼쪽, 하모니아 광장 가운데, 회전목마·관람차 그 옆 */
  // 섬 자리 표 — 장소 카드(faults/places.json → DL.ISLAND)에서 만든다. 회사 섬과 합치면 이 숫자만 바뀐다 (js/island.js · 기획/21)
  const L = DL.Island.layout(DL.ISLAND);
  const WHEEL = { R: 14, hubY: 18.2, z: 1.15, bulbR0: 2.35, bulbStep: 1.19 };
  const FOLLOW = { beta: 1.46, radius: 13.5, lift: 5.0, fov: 0.92 };     // 섬 카메라: 수평에 가깝게 → 관람차·노을이 보인다
  // 카메라 틀 (덧붙임, 토벌 시연 기획/27): DL.World.camera(이름) · init(.., { camera }) 로 FOLLOW 값을 바꾼다. 안 부르면 'level' 그대로
  //   level = 원래 섬(index.html) · quarter = 비스듬히 내려다보는 쿼터뷰 · close = 연출용으로 가까이
  const CAM_PRESETS = {
    level: { beta: 1.46, radius: 13.5, lift: 5.0, fov: 0.92, betaMin: 0.6, betaMax: 1.52 },
    quarter: { beta: 0.9, radius: 25, lift: 1.2, fov: 0.78, alpha: -HALF - 0.55, betaMin: 0.72, betaMax: 1.08 },
    close: { beta: 1.18, radius: 12.5, lift: 1.6, fov: 0.8, betaMin: 0.72, betaMax: 1.3 }
  };
  // 그림 비교판(?gfx=hi | toon, js/gfx.js) — 안 붙이면 null. &cam=low 면 쿼터뷰를 더 낮게 · 좁은 화각으로
  const GFX = DL.Gfx && DL.Gfx.mode ? DL.Gfx : null;
  if (GFX && GFX.camLow) Object.assign(CAM_PRESETS.quarter, GFX.CAM_LOW.island);
  const WHEEL_FRONT = (() => { const x = -0.57, z = -0.82, l = Math.hypot(x, z); return [x / l, z / l]; })();
  const WHEEL_YAW = Math.atan2(-WHEEL_FRONT[0], -WHEEL_FRONT[1]);
  const wheelLocal = (lx, lz) => { const r = rotY(lx, lz, WHEEL_YAW); return [L.wheel[0] + r[0], L.wheel[1] + r[1]]; };
  const lineAngle = i => HALF - i * (TAU / 12);           // 1번 줄 = 꼭대기, 앞에서 보아 시계 방향

  /* 섬 모양 — 바다 셰이더와 같은 식을 쓴다(해안 거품·격자선). 반지름은 장소 카드(size.radius)에서: 회사 섬 지도 크기 */
  // ?island=small 이면 넓히기 전 섬(반지름 58) 그대로 — 넓힌 섬은 원래 섬 위에 더한 것이라 끄면 예전 모습이다
  const ISL_SMALL = typeof location !== 'undefined' && /[?&]island=small\b/.test(location.search);
  const ISL_R0 = ISL_SMALL ? 58 : ((DL.ISLAND && DL.ISLAND.size && DL.ISLAND.size.radius) || 58);
  function islandR(th) { return ISL_R0 + 3.2 * Math.sin(3 * th + 0.5) + 2.2 * Math.sin(5 * th + 1.3) + 1.3 * Math.sin(7 * th + 2.1); }
  function profile(d) {
    if (d < -7) return 0;
    if (d < 0) return -0.35 * Math.pow((d + 7) / 7, 1.7);
    return -0.35 - Math.min(d, 14) / 12 * 2.6;
  }
  function groundY(x, z) { return profile(Math.hypot(x, z) - islandR(Math.atan2(z, x))); }

  /* 재질 — 거칠기 높은 단색 위주 */
  function mat(scene, name, color, o) {
    o = o || {};
    const m = new B.StandardMaterial(name, scene);
    m.diffuseColor = typeof color === 'string' ? hex(color) : color;
    const sp = o.spec != null ? o.spec : 0.05;
    m.specularColor = new C3(sp, sp, sp);
    m.specularPower = o.power || 32;
    if (o.emissive) m.emissiveColor = typeof o.emissive === 'string' ? hex(o.emissive) : o.emissive;
    if (o.alpha != null) m.alpha = o.alpha;
    if (o.unlit) m.disableLighting = true;
    if (o.twoSided) m.backFaceCulling = false;
    if (o.tex) m.diffuseTexture = o.tex;
    if (o.zOffset) m.zOffset = o.zOffset;
    if (o.add) m.alphaMode = B.Constants.ALPHA_ADD;
    return m;
  }
  function glowMat(scene, name, color, k) {
    const m = new B.StandardMaterial(name, scene);
    const c = typeof color === 'string' ? hex(color) : color;
    m.diffuseColor = c.clone(); m.emissiveColor = c.scale(k == null ? 1 : k);
    m.specularColor = C3.Black(); m.disableLighting = true;
    return m;
  }

  const _up = new V3(0, 1, 0);
  function beam(scene, a, b, d, tess) {
    const dir = b.subtract(a); const len = dir.length(); dir.scaleInPlace(1 / len);
    const m = MB.CreateCylinder('beam', { height: len, diameter: d, tessellation: tess || 8 }, scene);
    m.position = a.add(b).scaleInPlace(0.5);
    m.rotationQuaternion = new Qn();
    Qn.FromUnitVectorsToRef(_up, dir, m.rotationQuaternion);
    return m;
  }
  function merge(list, name, material, parent) {
    const m = B.Mesh.MergeMeshes(list.filter(Boolean), true, true);
    m.name = name;
    if (material) m.material = material;
    if (parent) m.parent = parent;
    return m;
  }
  const _ts = new V3(), _tp = new V3(), _tq = new Qn(), _tm = new Mx();
  function composeTo(arr, i, sx, sy, sz, rx, ry, rz, px, py, pz) {
    Qn.RotationYawPitchRollToRef(ry, rx, rz, _tq);
    _ts.set(sx, sy, sz); _tp.set(px, py, pz);
    Mx.ComposeToRef(_ts, _tq, _tp, _tm);
    _tm.copyToArray(arr, i * 16);
  }
  function setThin(mesh, matrices, colors) {
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, false);
    if (colors) mesh.thinInstanceSetBuffer('color', colors, 4, true);
    mesh.thinInstanceRefreshBoundingInfo(false);
  }
  function stat(mesh) { mesh.isPickable = false; mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true; return mesh; }

  /* 절차적 텍스처 (캔버스에 직접 그린다)
     캔버스는 CPU 캔버스(willReadFrequently)로 만든다: GPU 캔버스→WebGL 업로드 때 생기는 'GPU stall' 경고를 피한다 */
  const textRedraws = [];
  function makeDT(scene, name, w, h, mip) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    cv.getContext('2d', { willReadFrequently: true });
    return new B.DynamicTexture(name, cv, scene, mip !== false, B.Texture.TRILINEAR_SAMPLINGMODE);
  }
  function canvasTex(scene, name, w, h, draw, o) {
    o = o || {};
    const t = makeDT(scene, name, w, h, o.mip);
    const ctx = t.getContext();
    draw(ctx, w, h);
    t.update(true);
    if (o.alpha) t.hasAlpha = true;
    if (o.wrap) { t.wrapU = B.Texture.WRAP_ADDRESSMODE; t.wrapV = B.Texture.WRAP_ADDRESSMODE; }
    t.anisotropicFilteringLevel = 8;
    return t;
  }
  function dotTex(scene) {
    return canvasTex(scene, 'dot', 64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.clearRect(0, 0, 64, 64); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    }, { alpha: true });
  }
  function blobTex(scene) {
    return canvasTex(scene, 'blob', 64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
      g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.6, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.clearRect(0, 0, 64, 64); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    }, { alpha: true });
  }
  function pavingTex(scene) {
    // 보도블록 한 장 30cm [L1634] — 512px = 2.4m, 벽돌 64×32px
    const r = rng(7);
    return canvasTex(scene, 'paving', 512, 512, (c) => {
      const cols = ['#EADBC1', '#E3D0B1', '#EFE3CD', '#DCC7A6', '#E7D5B8', '#E0CBAA'];
      c.fillStyle = '#C8B392'; c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 16; y++) {
        const off = (y % 2) * 32;
        for (let x = -1; x < 9; x++) {
          c.fillStyle = cols[Math.floor(r() * cols.length)];
          c.fillRect(x * 64 + off + 2, y * 32 + 2, 60, 28);
          c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(x * 64 + off + 2, y * 32 + 2, 60, 3);
        }
      }
      for (let i = 0; i < 2200; i++) { c.fillStyle = r() < 0.5 ? 'rgba(90,70,40,.06)' : 'rgba(255,255,255,.07)'; c.fillRect(r() * 512, r() * 512, 2, 2); }
    }, { wrap: true });
  }
  function grassTex(scene) {
    const r = rng(11);
    return canvasTex(scene, 'grass', 256, 256, (c) => {
      c.fillStyle = '#EEEEEE'; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 5200; i++) {
        const v = 205 + Math.floor(r() * 50);
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(r() * 256, r() * 256, 1 + r() * 1.5, 2 + r() * 3);
      }
    }, { wrap: true });
  }
  function woodTex(scene, name, base, seam, vertical, seed) {
    const r = rng(seed || 3);
    return canvasTex(scene, name, 512, 512, (c) => {
      const b = hex(base);
      c.fillStyle = base; c.fillRect(0, 0, 512, 512);
      const n = vertical ? 10 : 8, size = 512 / n;
      for (let k = 0; k < n; k++) {
        let pos = 0;
        while (pos < 512) {
          const len = vertical ? 512 : 140 + r() * 260;
          const j = 0.9 + r() * 0.18;
          c.fillStyle = `rgb(${Math.round(b.r * 255 * j)},${Math.round(b.g * 255 * j)},${Math.round(b.b * 255 * j)})`;
          if (vertical) c.fillRect(k * size, 0, size, 512); else c.fillRect(pos, k * size, len, size);
          // 나뭇결
          c.strokeStyle = 'rgba(0,0,0,.05)'; c.lineWidth = 1;
          for (let g = 0; g < 4; g++) {
            c.beginPath();
            if (vertical) { const x = k * size + 4 + r() * (size - 8); c.moveTo(x, 0); c.bezierCurveTo(x + 3, 170, x - 3, 340, x + 2, 512); }
            else { const y = k * size + 4 + r() * (size - 8); c.moveTo(pos, y); c.bezierCurveTo(pos + len * 0.3, y + 2, pos + len * 0.6, y - 2, pos + len, y + 1); }
            c.stroke();
          }
          c.fillStyle = seam;
          if (vertical) { c.fillRect(k * size, 0, 2, 512); pos = 512; }
          else { c.fillRect(pos, k * size, 2, size); pos += len; }
        }
        c.fillStyle = seam;
        if (!vertical) c.fillRect(0, k * size, 512, 2);
      }
    }, { wrap: true });
  }
  function stripeTex(scene, name, a, b, n) {
    return canvasTex(scene, name, 256, 64, (c) => {
      for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? b : a; c.fillRect(i * 256 / n, 0, 256 / n + 1, 64); }
    }, { wrap: true });
  }
  function circuitTex(scene) {
    return canvasTex(scene, 'holo-circuit', 256, 160, (c) => {
      c.clearRect(0, 0, 256, 160);
      c.strokeStyle = 'rgba(140,225,255,.95)'; c.lineWidth = 3;
      c.strokeRect(10, 10, 236, 140);
      c.fillStyle = 'rgba(95,208,255,.16)'; c.fillRect(10, 10, 236, 140);
      c.lineWidth = 2;
      c.strokeRect(26, 30, 70, 46);                       // 보드
      for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(190,240,255,.95)'; c.fillRect(32 + i * 10, 68, 5, 5); }
      c.beginPath(); c.moveTo(96, 50); c.lineTo(140, 50); c.lineTo(140, 92); c.lineTo(176, 92); c.stroke();
      c.beginPath(); c.moveTo(96, 62); c.lineTo(122, 62); c.lineTo(122, 120); c.lineTo(200, 120); c.stroke();
      c.strokeRect(176, 80, 22, 24);                      // 저항
      c.beginPath(); c.arc(214, 92, 10, 0, TAU); c.stroke(); // LED
      c.fillStyle = 'rgba(255,194,75,.95)'; c.beginPath(); c.arc(214, 92, 5, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(224, 92); c.lineTo(236, 92); c.lineTo(236, 132); c.lineTo(60, 132); c.lineTo(60, 76); c.stroke();
    }, { alpha: true, mip: false });
  }
  function solarTex(scene) {
    return canvasTex(scene, 'solar', 128, 128, (c) => {
      c.fillStyle = '#22325C'; c.fillRect(0, 0, 128, 128);
      c.strokeStyle = '#6E8CC8'; c.lineWidth = 2;
      for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, 128); c.stroke(); c.beginPath(); c.moveTo(0, i * 32); c.lineTo(128, i * 32); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(0, 0, 128, 18);
    });
  }
  function textTex(scene, name, w, h, draw) {
    const t = canvasTex(scene, name, w, h, draw, { mip: true });
    textRedraws.push(() => { const ctx = t.getContext(); ctx.clearRect(0, 0, w, h); draw(ctx, w, h); t.update(true); });
    return t;
  }
  const FONT_DISPLAY = '"Do Hyeon", "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

  /* ═════════════════════════════ 2. 하늘 · 바다 · 섬 ═════════════════════════════ */

  const SKY_FN = `
uniform vec3 sunDir;
uniform float dusk;
vec3 skyColor(vec3 d){
  float hc = max(d.y, 0.0);
  float s = max(dot(d, sunDir), 0.0);
  vec3 TOP = vec3(0.153, 0.196, 0.369);
  vec3 LOW = vec3(0.953, 0.604, 0.420);
  vec3 ROSE = vec3(0.86, 0.53, 0.50);
  vec3 MID = vec3(0.36, 0.35, 0.54);
  vec3 c = mix(LOW, ROSE, smoothstep(0.0, 0.11, hc));
  c = mix(c, MID, smoothstep(0.07, 0.30, hc));
  c = mix(c, TOP, smoothstep(0.22, 0.72, hc));
  vec3 deep = mix(c * vec3(0.80, 0.74, 0.82), vec3(0.085, 0.11, 0.24), smoothstep(0.12, 0.75, hc));
  c = mix(c, deep, dusk);
  float side = pow(s, 2.4);
  c += vec3(0.32, 0.15, 0.04) * side * (1.0 - smoothstep(0.0, 0.5, hc)) * (1.0 - 0.35 * dusk);
  c += vec3(1.0, 0.55, 0.25) * pow(s, 16.0) * 0.55 * (1.0 - 0.3 * dusk);
  c += vec3(1.0, 0.80, 0.55) * pow(s, 200.0) * 1.0;
  return c;
}`;
  const NOISE_FN = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; } return v; }`;

  function registerShaders() {
    const S = B.Effect.ShadersStore;
    if (S.dlSkyVertexShader) return;
    S.dlSkyVertexShader = `precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main(void){ vDir = position; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
    S.dlSkyFragmentShader = `precision highp float;
varying vec3 vDir;
uniform float time;
uniform float stars;
${SKY_FN}
${NOISE_FN}
void main(void){
  vec3 d = normalize(vDir);
  float hc = max(d.y, 0.0);
  float s = max(dot(d, sunDir), 0.0);
  vec3 c = skyColor(d);
  // 해
  float disc = smoothstep(0.99950, 0.99975, s);
  c = mix(c, vec3(1.25, 0.98, 0.72), disc * (1.0 - 0.5 * dusk));
  // 노을 구름 띠 — 수평선 가까이에만
  vec2 uv = d.xz / (hc + 0.14);
  float n = fbm(uv * vec2(0.55, 1.9) + vec2(time * 0.006, 0.0));
  float band = smoothstep(0.52, 0.80, n) * smoothstep(0.015, 0.08, hc) * (1.0 - smoothstep(0.22, 0.48, hc));
  vec3 lit = mix(vec3(0.98, 0.64, 0.56), vec3(1.0, 0.80, 0.56), pow(s, 2.0));
  vec3 shade = mix(vec3(0.45, 0.38, 0.52), vec3(0.24, 0.24, 0.38), dusk);
  vec3 cc = mix(shade, lit, 0.25 + 0.75 * pow(s, 1.6)) * (1.0 - 0.35 * dusk);
  c = mix(c, cc, band * 0.78);
  // 별 — 하늘 위쪽에만, 해가 더 지면 조금 더
  vec2 sp = d.xz / (d.y + 1.0) * 170.0;
  vec2 cell = floor(sp);
  float h = hash(cell);
  float star = step(0.9965, h) * (1.0 - smoothstep(0.0, 0.32, length(fract(sp) - 0.5)));
  star *= smoothstep(0.30, 0.75, hc) * stars * (0.65 + 0.35 * sin(time * 1.7 + h * 40.0));
  c += vec3(star);
  if (d.y < 0.0) c = mix(c, vec3(0.18, 0.27, 0.33), smoothstep(0.0, -0.15, d.y));
  gl_FragColor = vec4(pow(max(c, vec3(0.0)), vec3(2.2)), 1.0);
}`;
    S.dlWaterVertexShader = `precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 worldViewProjection;
varying vec3 vW;
void main(void){ vec4 w = world * vec4(position, 1.0); vW = w.xyz; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
    S.dlWaterFragmentShader = `precision highp float;
varying vec3 vW;
uniform vec3 cam;
uniform float time;
uniform float shore;
uniform float grid;
uniform float scale;
uniform float sparkle;
uniform vec3 deepCol;
uniform vec3 shallowCol;
uniform vec3 haze;
${SKY_FN}
float islandR(float th){ return ${ISL_R0.toFixed(1)} + 3.2 * sin(3.0 * th + 0.5) + 2.2 * sin(5.0 * th + 1.3) + 1.3 * sin(7.0 * th + 2.1); }
void main(void){
  vec2 p = vW.xz * scale;
  float t = time;
  float dist = length(cam - vW);
  // 여러 방향·제각각 위상의 잔물결. 멀수록 잔잔하게 (규칙적인 줄무늬가 생기지 않게)
  float near = 1.0 - smoothstep(25.0, 110.0, dist), mid = 1.0 - smoothstep(60.0, 260.0, dist);
  vec2 g = vec2(0.0);
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float ang = fi * 2.399 + 0.7;
    vec2 dir = vec2(cos(ang), sin(ang));
    float freq = 0.22 * pow(1.38, fi);
    float amp = 0.05 / pow(1.32, fi) * (fi < 4.0 ? mid : near);
    float ph = fract(sin(fi * 12.9898) * 43758.5453) * 6.2831;
    g += dir * cos(dot(p, dir) * freq + t * (0.8 + fi * 0.28) + ph) * amp;
  }
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 v = normalize(cam - vW);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 r = reflect(-v, n);
  r.y = max(r.y, 0.02);
  vec3 sky = skyColor(normalize(r));
  vec3 col = mix(deepCol, sky, clamp(fres * 0.92, 0.0, 1.0));
  float sg = pow(max(dot(normalize(r), sunDir), 0.0), 240.0);
  col += vec3(1.0, 0.78, 0.52) * sg * 2.6 * (1.0 - 0.5 * dusk);
  // 반짝임(사파리 시냇물 · 분수)
  float sp = pow(max(sin(p.x * 3.1 + t * 2.0) * sin(p.y * 2.7 - t * 1.6), 0.0), 18.0);
  col += vec3(0.9, 1.0, 1.0) * sp * sparkle;
  // 해안: 얕은 물 · 거품 · 디지털 트윈 격자선
  if (shore > 0.0) {
    float rr = length(vW.xz); float th = atan(vW.z, vW.x);
    float d = rr - islandR(th);
    col = mix(col, shallowCol, (1.0 - smoothstep(0.0, 15.0, d)) * 0.55 * shore);
    float fw = 1.9 + 0.6 * sin(th * 9.0 + t * 0.6);
    float foam = (1.0 - smoothstep(0.0, fw, d)) * (0.55 + 0.45 * sin(d * 3.4 - t * 1.7));
    col = mix(col, vec3(1.0, 0.95, 0.90), clamp(foam, 0.0, 1.0) * 0.55 * shore);
    vec2 gp = abs(fract(vW.xz / 2.5) - 0.5);
    float w = 0.04 + dist * 0.0011;
    float line = 1.0 - smoothstep(w, w * 2.0, min(gp.x, gp.y) * 2.5);
    float gfade = (1.0 - smoothstep(0.5, 9.0, d)) * smoothstep(-0.5, 1.2, d) * grid;
    col += vec3(0.37, 0.82, 1.0) * line * gfade * 0.085;
  }
  col = mix(col, haze, smoothstep(90.0, 760.0, dist));
  gl_FragColor = vec4(pow(max(col, vec3(0.0)), vec3(2.2)), 1.0);
}`;
    S.dlPortalVertexShader = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUV;
void main(void){ vUV = uv; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
    S.dlPortalFragmentShader = `precision highp float;
varying vec2 vUV;
uniform float time;
uniform float boost;
${NOISE_FN}
void main(void){
  vec2 q = vUV * 2.0 - 1.0;
  float r = length(q);
  float a = atan(q.y, q.x);
  float sw = fbm(vec2(a * 1.6 + time * 0.6 + r * 3.0, r * 4.0 - time * 0.8));
  float edge = smoothstep(0.55, 1.0, r);
  vec3 blue = vec3(0.22, 0.45, 1.0);
  vec3 white = vec3(0.92, 0.96, 1.0);
  vec3 col = mix(vec3(0.55, 0.72, 1.0), blue, edge);
  col = mix(col, white, smoothstep(0.82, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r)) * 0.8);
  col += vec3(0.25, 0.45, 1.0) * sw * 0.2;
  float alpha = (0.03 + 0.5 * pow(edge, 2.2) + sw * 0.07 * edge) * (1.0 - smoothstep(0.97, 1.0, r));
  alpha = clamp(alpha * (1.0 + boost), 0.0, 0.9);
  gl_FragColor = vec4(pow(col * (0.75 + boost * 0.4), vec3(2.2)), alpha);
}`;
  }

  function sunDirFor(elevDeg) {
    const e = elevDeg * Math.PI / 180;
    const hx = -0.72, hz = 0.69, hl = Math.hypot(hx, hz);
    return new V3(Math.cos(e) * hx / hl, Math.sin(e), Math.cos(e) * hz / hl);
  }

  // 빛나는 메시 표시. 글로우 맵에는 모든 메시가 그려지고, 표시 안 된 메시는 검은 가림막이 된다(뒤 불빛이 앞 물체를 뚫고 번지지 않게)
  function markGlow(mesh, k) {
    mesh.metadata = Object.assign(mesh.metadata || {}, { glow: true });
    if (k != null) mesh.metadata.glowK = k;
    return mesh;
  }
  function trimGlowOccluders(ctl) {
    for (const m of ctl.scene.meshes) {
      if (m.metadata && m.metadata.glow) continue;
      m.computeWorldMatrix(true);
      const bb = m.getBoundingInfo().boundingBox;
      if (bb.maximumWorld.y < 1.3 && !m.hasThinInstances) ctl.glow.addExcludedMesh(m);
    }
  }
  function glowSelector(glow) {
    glow.customEmissiveColorSelector = (mesh, subMesh, material, result) => {
      const md = mesh.metadata;
      if (!md || !md.glow) { result.set(0, 0, 0, 1); return; }
      const k = md.glowK != null ? md.glowK : 1;
      const a = material.alpha == null ? 1 : material.alpha;
      const e = material.emissiveColor, ka = k * a;                       // 반투명 재질은 글로우도 그만큼 약하게
      if (e) result.set(e.r * ka, e.g * ka, e.b * ka, a); else result.set(ka, ka, ka, a);
    };
  }
  function buildSky(I) {
    const scene = I.scene;
    const sky = MB.CreateSphere('sky', { diameter: 3000, segments: 24, sideOrientation: B.Mesh.BACKSIDE }, scene);
    const m = new B.ShaderMaterial('sky', scene, { vertex: 'dlSky', fragment: 'dlSky' },
      { attributes: ['position'], uniforms: ['worldViewProjection', 'sunDir', 'dusk', 'time', 'stars'] });
    m.backFaceCulling = false; m.disableDepthWrite = true;
    sky.material = m; sky.infiniteDistance = true; sky.isPickable = false; sky.applyFog = false;
    I.skyMat = m; I.glow.addExcludedMesh(sky);
  }

  function waterMat(scene, name, o) {
    const m = new B.ShaderMaterial(name, scene, { vertex: 'dlWater', fragment: 'dlWater' }, {
      attributes: ['position'],
      uniforms: ['world', 'worldViewProjection', 'cam', 'time', 'shore', 'grid', 'scale', 'sparkle', 'deepCol', 'shallowCol', 'haze', 'sunDir', 'dusk']
    });
    m.setFloat('shore', o.shore || 0); m.setFloat('grid', o.grid || 0); m.setFloat('scale', o.scale || 1); m.setFloat('sparkle', o.sparkle || 0);
    m.setColor3('deepCol', hex(o.deep)); m.setColor3('shallowCol', hex(o.shallow || o.deep)); m.setColor3('haze', hex(o.haze || '#D9967F'));
    if (o.zOffset) m.zOffset = o.zOffset;
    return m;
  }

  function buildSea(I) {
    const scene = I.scene;
    const sea = MB.CreateGround('sea', { width: 3000, height: 3000, subdivisions: 1 }, scene);
    sea.position.y = -0.35;
    const m = waterMat(scene, 'sea', { shore: 1, grid: 1, deep: '#1E4A58', shallow: '#3E8A8C', haze: '#D9967F' });
    sea.material = m; stat(sea); I.glow.addExcludedMesh(sea);
    I.waterMats.push(m);
  }

  function buildGround(I) {
    const scene = I.scene;
    const SEG = 160;
    const S = [0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.42, 0.49, 0.56, 0.62, 0.68, 0.73, 0.78, 0.82, 0.85, 0.875, 0.895, 0.915, 0.935, 0.955, 0.975, 0.99, 1.0, 1.015, 1.04, 1.08, 1.13, 1.2];
    const pos = [], col = [], uv = [], idx = [];
    const r = rng(5);
    // 잔디: 도로버스 화면(자료/화면 06~09)의 밝고 깨끗한 결 — 맑은 연두 셋을 낮은 주파수 얼룩으로 섞는다(기획/28 B, 예전 #94AD5F · #AAB868 · #83A25A)
    const g1 = hex('#9CC266'), g2 = hex('#B3CC6E'), g3 = hex('#86B25E'), sand = hex('#EED3A2'), wet = hex('#C9AE84'), under = hex('#9C8B6C');
    const tmp = new C3();
    for (let k = 0; k < S.length; k++) {
      for (let j = 0; j <= SEG; j++) {
        const th = j / SEG * TAU, R = islandR(th), s = S[k];
        const rr = s <= 1 ? s * R : R + (s - 1) / 0.2 * 13;
        const x = rr * Math.cos(th), z = rr * Math.sin(th);
        const d = rr - R;
        const y = profile(d);
        pos.push(x, y, z); uv.push(x / 7, z / 7);
        // 잔디 얼룩 (낮은 주파수)
        const n = 0.5 + 0.25 * Math.sin(x * 0.13 + z * 0.07) + 0.25 * Math.sin(x * 0.05 - z * 0.17 + 1.3);
        C3.LerpToRef(g3, g2, clamp(n + (r() - 0.5) * 0.2, 0, 1), tmp);
        C3.LerpToRef(tmp, g1, 0.35, tmp);
        if (d > -6.5) C3.LerpToRef(tmp, sand, sstep(-6.5, -4.2, d), tmp);
        if (d > -1.6) C3.LerpToRef(tmp, wet, sstep(-1.6, 0.2, d), tmp);
        if (d > 0.5) C3.LerpToRef(tmp, under, sstep(0.5, 6, d), tmp);
        col.push(tmp.r, tmp.g, tmp.b, 1);
      }
    }
    const row = SEG + 1;
    for (let k = 0; k < S.length - 1; k++) for (let j = 0; j < SEG; j++) {
      const a = k * row + j, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const normals = [];
    B.VertexData.ComputeNormals(pos, idx, normals);
    const vd = new B.VertexData();
    vd.positions = pos; vd.indices = idx; vd.normals = normals; vd.colors = col; vd.uvs = uv;
    const ground = new B.Mesh('ground', scene);
    vd.applyToMesh(ground);
    const m = mat(scene, 'ground', '#FFFFFF', { spec: 0.0, tex: grassTex(scene) });
    m.diffuseTexture.uScale = 1; m.diffuseTexture.vScale = 1;
    ground.material = m; ground.receiveShadows = true;
    ground.freezeWorldMatrix();
    ground.metadata = { walk: true };
    I.ground = ground; I.glow.addExcludedMesh(ground);
  }

  /* 길 — 보도블록 리본(길이 따라 타일) */
  // 꺾은선을 같은 간격(step m)으로 다시 뽑는다
  function resample(points, step) {
    const out = [points[0].clone()];
    let carry = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], segLen = V3.Distance(a, b);
      let d = step - carry;
      while (d <= segLen) { out.push(V3.Lerp(a, b, d / segLen)); d += step; }
      carry = segLen - (d - step);
    }
    const last = points[points.length - 1];
    if (V3.Distance(out[out.length - 1], last) > step * 0.3) out.push(last.clone());
    return out;
  }
  function smoothPath(pts2, step) {
    const ctrl = pts2.map(p => new V3(p[0], 0, p[1]));
    const curve = ctrl.length > 2 ? B.Curve3.CreateCatmullRomSpline(ctrl, 12, false).getPoints() : ctrl;
    return resample(curve, step);
  }
  function ribbonStrip(scene, pts, width, y, tile, name) {
    const pos = [], uv = [], idx = [], nor = [];
    let dist = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const sx = tz, sz = -tx;
      if (i > 0) dist += V3.Distance(pts[i - 1], p);
      pos.push(p.x + sx * width / 2, y, p.z + sz * width / 2, p.x - sx * width / 2, y, p.z - sz * width / 2);
      nor.push(0, 1, 0, 0, 1, 0);
      uv.push(dist / tile, 0, dist / tile, width / tile);
      if (i > 0) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nor; vd.uvs = uv;
    const m = new B.Mesh(name || 'strip', scene); vd.applyToMesh(m);
    return m;
  }

  // 길 가장자리 돌 테두리(기획/28 B): 리본 양옆에 얇은 크림색 띠 — 잔디와 보도블록 사이가 또렷해진다
  function offsetLine(pts, d) {
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      return new V3(p.x + tz * d, 0, p.z - tx * d);
    });
  }
  // 갈림길 · 광장 · 둥근 판 안으로 들어간 테두리는 끊는다(다른 길을 가로지르는 줄이 안 생기게)
  function pathEdges(I, lines, name) {
    const parts = [], all = (I.edgeAll = (I.edgeAll || []).concat(lines.map(([pts, w]) => ({ pts, w }))));
    const covered = (p, own) => {
      if (Math.hypot(p.x - L.plaza[0], p.z - L.plaza[1]) < L.plazaR + 0.2) return true;
      for (const c of I.edgeDiscs || []) if (Math.hypot(p.x - c[0], p.z - c[1]) < c[2]) return true;
      for (const o of all) {
        if (o.pts === own) continue;
        const hw = o.w / 2 - 0.02;
        for (let i = 0; i < o.pts.length; i++) { const q = o.pts[i]; if (Math.abs(q.x - p.x) < hw && Math.abs(q.z - p.z) < hw && Math.hypot(q.x - p.x, q.z - p.z) < hw) return true; }
      }
      return false;
    };
    lines.forEach(([pts, w]) => {
      for (const sd of [-1, 1]) {
        const off = offsetLine(pts, sd * (w / 2 - 0.05));
        let run = [];
        const flush = () => { if (run.length > 2) parts.push(ribbonStrip(I.scene, run, 0.34, 0.05, 2.4, 'edge')); run = []; };
        off.forEach(p => { if (covered(p, pts)) flush(); else run.push(p); });
        flush();
      }
    });
    if (!parts.length) return null;
    I.edgeMat = I.edgeMat || mat(I.scene, 'path-edge', '#F1E6D2', { spec: 0.03, zOffset: -3 });
    const m = merge(parts, name, I.edgeMat); m.receiveShadows = true; m.freezeWorldMatrix(); m.isPickable = false;
    I.glow.addExcludedMesh(m);
    return m;
  }

  function buildPlazaAndPaths(I) {
    const scene = I.scene;
    const tex = pavingTex(scene);
    const mPave = mat(scene, 'paving', '#FFFFFF', { spec: 0.02, tex, zOffset: -2 });
    const plaza = MB.CreateDisc('plaza', { radius: L.plazaR, tessellation: 96 }, scene);
    plaza.rotation.x = HALF; plaza.position.set(L.plaza[0], 0.04, L.plaza[1]);
    const t2 = pavingTex(scene); t2.uScale = t2.vScale = L.plazaR * 2 / 2.4;
    plaza.material = mat(scene, 'plaza', '#FFFFFF', { spec: 0.02, tex: t2, zOffset: -3 });
    plaza.receiveShadows = true; plaza.metadata = { walk: true }; plaza.freezeWorldMatrix();
    // 광장 테두리와 안쪽 띠
    const curb = MB.CreateTorus('curb', { diameter: L.plazaR * 2, thickness: 0.5, tessellation: 96 }, scene);
    curb.scaling.y = 0.35; curb.position.set(L.plaza[0], 0.04, L.plaza[1]);
    curb.material = mat(scene, 'curb', '#F2E8D8', { spec: 0.05 }); curb.receiveShadows = true; stat(curb);
    const inlay = MB.CreateTorus('inlay', { diameter: 25, thickness: 1.0, tessellation: 96 }, scene);
    inlay.scaling.y = 0.02; inlay.position.set(L.plaza[0], 0.06, L.plaza[1]);
    inlay.material = mat(scene, 'inlay', '#D7B593', { spec: 0.02, zOffset: -4 }); inlay.receiveShadows = true; stat(inlay);

    const paths = [
      [[0, -46], [0, -33], [0, -19]],                                    // 포털 → 광장
      [[13, -9], [18.5, -1], wheelLocal(-2, -13), wheelLocal(0, -7.8)],   // 광장 → 관람차
      [[-13, -6], [-15.5, 2], [-14.5, 7]],                               // 광장 → 롤러코스터 점검대
      [[-17, -8], [-21, -9], [-24.5, -9]],                               // 광장 → 사파리 문
      [[-2, 18], [-4, 22.5], [-5.5, 24.6]],                              // 광장 → 서커스 천막
      [[7, 17.5], [9, 22], [9.6, 26]]                                    // 광장 → 회전목마
    ];
    I.pathLines = [];
    const strips = paths.map((p, i) => {
      const pts = smoothPath(p, 0.8);
      I.pathLines.push(pts);
      return ribbonStrip(scene, pts, i === 0 ? 5.2 : 4.0, 0.035, 2.4, 'path' + i);
    });
    // 포털 앞 둥근 판
    const pad = MB.CreateDisc('portal-pad', { radius: 3.1, tessellation: 48 }, scene); pad.rotation.x = HALF;
    pad.position.set(L.portal[0] + L.portalFace[0] * 1.2, 0.03, L.portal[1] + L.portalFace[1] * 1.2);
    I.edgeDiscs = [[pad.position.x, pad.position.z, 3.1]];
    pad.bakeCurrentTransformIntoVertices();
    const padUV = pad.getVerticesData(B.VertexBuffer.PositionKind).reduce((a, v, i, arr) => { if (i % 3 === 0) a.push(arr[i] / 2.4, arr[i + 2] / 2.4); return a; }, []);
    pad.setVerticesData(B.VertexBuffer.UVKind, padUV);
    strips.push(pad);
    const allPaths = merge(strips, 'paths', mPave);
    allPaths.receiveShadows = true; allPaths.metadata = { walk: true }; allPaths.freezeWorldMatrix();
    pathEdges(I, I.pathLines.map((pts, i) => [pts, i === 0 ? 5.2 : 4.0]), 'path-edges');
    I.walkables.push(plaza, allPaths);
  }

  /* ═════════════════════════════ 3. 관람차 ═════════════════════════════
     "하늘을 가득 채울 만큼 거대한 관람차" [L38] · "알록달록" [L811] · 밤엔 "반짝이는 조명을 두르고" [L1254]
     지름 28m, 곤돌라 12개, 줄마다 전구 10개(thin instances) = 120개 = 1단계 */
  const pol = (r, a, z) => new V3(r * Math.cos(a), r * Math.sin(a), z);

  function buildWheel(I) {
    const scene = I.scene, W = {};
    const root = new B.TransformNode('wheel', scene);
    root.position.set(L.wheel[0], 0, L.wheel[1]); root.rotation.y = WHEEL_YAW;
    const spin = new B.TransformNode('wheel-spin', scene);
    spin.parent = root; spin.position.y = WHEEL.hubY;
    W.root = root; W.spin = spin; W.angle = 0; W.speed = 0; W.baseSpeed = TAU / 110; W.manual = false;

    const mFrame = mat(scene, 'w-frame', PAL.cream, { spec: 0.14, power: 40 });
    const parts = [];
    for (const z of [-WHEEL.z, WHEEL.z]) {
      const rim = MB.CreateTorus('rim', { diameter: WHEEL.R * 2, thickness: 0.44, tessellation: 96 }, scene);
      rim.rotation.x = HALF; rim.position.z = z; parts.push(rim);
      const inner = MB.CreateTorus('rin', { diameter: 24.6, thickness: 0.2, tessellation: 80 }, scene);
      inner.rotation.x = HALF; inner.position.z = z; parts.push(inner);
      for (let i = 0; i < 12; i++) {
        const a = lineAngle(i);
        parts.push(beam(scene, pol(1.85, a, z), pol(WHEEL.R, a, z), 0.17));
        parts.push(beam(scene, pol(1.8, a + 0.3, z), pol(12.3, a - 0.1, z), 0.075, 6));
        parts.push(beam(scene, pol(12.3, a, z), pol(WHEEL.R, a + Math.PI / 12, z), 0.09, 6));
        parts.push(beam(scene, pol(WHEEL.R, a + Math.PI / 12, z), pol(12.3, a + Math.PI / 6, z), 0.09, 6));
      }
    }
    for (let i = 0; i < 12; i++) { const a = lineAngle(i); parts.push(beam(scene, pol(WHEEL.R, a, -WHEEL.z - 0.15), pol(WHEEL.R, a, WHEEL.z + 0.15), 0.16)); }
    W.frame = merge(parts, 'wheel-frame', mFrame, spin);
    W.frame.isPickable = false;
    I.sg.addShadowCaster(W.frame);

    // 허브 — 산호색 통 + 크림 뚜껑 + 가운데 등
    const hubC = MB.CreateCylinder('hub', { diameter: 3.8, height: 2.6, tessellation: 36 }, scene); hubC.rotation.x = HALF;
    W.hub = merge([hubC], 'hub', mat(scene, 'w-hub', PAL.hub, { spec: 0.18, power: 48 }), spin);
    const cap = MB.CreateCylinder('cap', { diameter: 3.1, height: 0.28, tessellation: 36 }, scene); cap.rotation.x = HALF; cap.position.z = -1.42;
    const capB = MB.CreateCylinder('capb', { diameter: 3.1, height: 0.28, tessellation: 36 }, scene); capB.rotation.x = HALF; capB.position.z = 1.42;
    const axle = MB.CreateCylinder('axle', { diameter: 0.7, height: 5.2, tessellation: 16 }, scene); axle.rotation.x = HALF;
    W.cap = merge([cap, capB, axle], 'hub-cap', mFrame, spin);
    I.sg.addShadowCaster(W.hub);
    W.lampMat = glowMat(scene, 'w-lamp', PAL.bulb, 0.3);
    W.lamp = MB.CreateSphere('hub-lamp', { diameter: 1.15, segments: 16 }, scene);
    W.lamp.position.z = -1.62; W.lamp.parent = spin; W.lamp.material = W.lampMat; W.lamp.isPickable = false;
    markGlow(W.lamp);
    const dots = MB.CreateSphere('hub-dots', { diameter: 0.3, segments: 6 }, scene);
    dots.parent = spin; dots.isPickable = false;
    dots.material = mat(scene, 'hub-dots', '#FFFFFF', { spec: 0.2 });
    const dm = new Float32Array(12 * 16), dc = new Float32Array(12 * 4);
    for (let i = 0; i < 12; i++) {
      const a = lineAngle(i) + Math.PI / 12; composeTo(dm, i, 1, 1, 1, 0, 0, 0, 1.16 * Math.cos(a), 1.16 * Math.sin(a), -1.58);
      const c = hex(PAL.gondola[i % 6]); dc.set([c.r, c.g, c.b, 1], i * 4);
    }
    setThin(dots, dm, dc);

    // 전구 120개 — 켜짐(호박색 발광) / 꺼짐(어두운 유리) 두 묶음
    W.mOn = glowMat(scene, 'bulb-on', PAL.bulb, 1.0);
    W.mOff = mat(scene, 'bulb-off', '#4A4D5C', { spec: 0.75, power: 96 }); W.mOff.emissiveColor = hex('#121318');
    W.bulbOn = MB.CreateSphere('bulb-on', { diameter: 0.58, segments: 8 }, scene);
    W.bulbOff = MB.CreateSphere('bulb-off', { diameter: 0.44, segments: 8 }, scene);
    for (const m of [W.bulbOn, W.bulbOff]) { m.parent = spin; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; }
    W.bulbOn.material = W.mOn; W.bulbOff.material = W.mOff;
    markGlow(W.bulbOn);
    W.local = [];
    for (let i = 0; i < 12; i++) for (let b = 0; b < 10; b++) W.local.push(pol(WHEEL.bulbR0 + b * WHEEL.bulbStep, lineAngle(i), -WHEEL.z - 0.24));
    W.bufOn = new Float32Array(120 * 16); W.bufOff = new Float32Array(120 * 16);
    W.bulbOn.thinInstanceSetBuffer('matrix', W.bufOn, 16, false);
    W.bulbOff.thinInstanceSetBuffer('matrix', W.bufOff, 16, false);
    // 등급 빛 세 묶음(S 금 · A 파랑 · B 흰). 글로우는 재질 발광색을 읽으므로 묶음마다 재질 하나 (인스턴스 색은 글로우에 안 실린다)
    W.gradeOf = new Array(120).fill(null);          // null = 등급 기록 없음(예전 호박색)
    W.bulbG = {}; W.mG = {}; W.bufG = {};
    for (const g of GRADES) {
      W.mG[g] = glowMat(scene, 'bulb-' + g, gradeHex(g), 1.0);
      const m = W.bulbG[g] = MB.CreateSphere('bulb-' + g, { diameter: 0.58, segments: 8 }, scene);
      m.parent = spin; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.material = W.mG[g];
      markGlow(m);
      W.bufG[g] = new Float32Array(120 * 16);
      m.thinInstanceSetBuffer('matrix', W.bufG[g], 16, false);
      m.thinInstanceCount = 0; m.setEnabled(false);
    }
    W.lit = new Array(120).fill(false);
    W.special = new Set();
    // 고장 전구(천천히 깜빡임)와 막 켜지는 전구
    W.faultMat = mat(scene, 'bulb-fault', '#4A4D5C', { spec: 0.75, power: 96 });
    W.fault = MB.CreateSphere('bulb-fault', { diameter: 0.5, segments: 10 }, scene);
    W.fault.parent = spin; W.fault.material = W.faultMat; W.fault.setEnabled(false); W.fault.isPickable = false;
    W.faultK = -1;
    markGlow(W.fault);
    W.popMat = glowMat(scene, 'bulb-pop', '#FFE4A8', 1.6);
    W.pop = MB.CreateSphere('bulb-pop', { diameter: 0.5, segments: 10 }, scene);
    W.pop.parent = spin; W.pop.material = W.popMat; W.pop.setEnabled(false); W.pop.isPickable = false;
    markGlow(W.pop);
    // 켜지는 순간 퍼지는 빛 고리
    W.popRingMat = glowMat(scene, 'pop-ring', '#FFE2A0', 1.4); W.popRingMat.alpha = 0; W.popRingMat.alphaMode = B.Constants.ALPHA_ADD;
    W.popRing = MB.CreateTorus('pop-ring', { diameter: 1, thickness: 0.06, tessellation: 40 }, scene);
    W.popRing.rotation.x = HALF; W.popRing.parent = spin; W.popRing.material = W.popRingMat; W.popRing.setEnabled(false); W.popRing.isPickable = false;
    markGlow(W.popRing);

    // 곤돌라 12개 — 알록달록, 창은 줄이 다 켜지면 곤돌라 색으로 빛난다
    const bodyMats = PAL.gondola.map((c, k) => mat(scene, 'g-body' + k, c, { spec: 0.2, power: 48 }));
    const mSolar = mat(scene, 'solar', '#FFFFFF', { spec: 0.7, power: 110, tex: solarTex(scene) });
    W.gond = [];
    for (let i = 0; i < 12; i++) {
      const a = lineAngle(i);
      const pivot = new B.TransformNode('gp' + i, scene);
      pivot.parent = spin; pivot.position.set(WHEEL.R * Math.cos(a), WHEEL.R * Math.sin(a), 0);
      const pp = [];
      const hanger = MB.CreateCylinder('h', { diameter: 0.12, height: 0.8, tessellation: 6 }, scene); hanger.position.y = -0.4; pp.push(hanger);
      const roof = MB.CreateSphere('rf', { diameter: 2.25, segments: 14, slice: 0.5 }, scene); roof.scaling.y = 0.48; roof.position.y = -1.2; pp.push(roof);
      const knob = MB.CreateSphere('kn', { diameter: 0.3, segments: 8 }, scene); knob.position.y = -0.62; pp.push(knob);
      const rimTop = MB.CreateTorus('rt', { diameter: 2.18, thickness: 0.16, tessellation: 28 }, scene); rimTop.position.y = -1.22; pp.push(rimTop);
      for (let k = 0; k < 6; k++) {
        const b = MB.CreateBox('mu', { width: 0.16, height: 0.92, depth: 0.12 }, scene);
        const ba = k * TAU / 6 + Math.PI / 6; b.position.set(1.0 * Math.cos(ba), -1.7, 1.0 * Math.sin(ba)); b.rotation.y = -ba; pp.push(b);
      }
      const lower = MB.CreateCylinder('lo', { diameter: 2.12, height: 0.6, tessellation: 24 }, scene); lower.position.y = -2.45; pp.push(lower);
      const bottom = MB.CreateSphere('bt', { diameter: 2.12, segments: 14, slice: 0.5 }, scene); bottom.rotation.x = Math.PI; bottom.scaling.y = 0.34; bottom.position.y = -2.74; pp.push(bottom);
      const body = merge(pp, 'gbody' + i, bodyMats[i % 6], pivot); body.isPickable = false;
      const winMat = mat(scene, 'gwin' + i, '#2E4352', { spec: 0.65, power: 90 });
      const win = MB.CreateCylinder('gwin' + i, { diameter: 1.98, height: 0.94, tessellation: 24 }, scene);
      win.position.y = -1.7; win.parent = pivot; win.material = winMat; win.isPickable = false;
      markGlow(win);
      const solar = MB.CreateBox('gsolar' + i, { width: 1.25, height: 0.07, depth: 1.25 }, scene);
      solar.position.y = -0.6; solar.parent = pivot; solar.material = mSolar; solar.scaling.setAll(0.001); solar.setEnabled(false); solar.isPickable = false;
      I.sg.addShadowCaster(body);
      W.gond.push({ pivot, body, win, winMat, solar, color: hex(PAL.gondola[i % 6]), lit: 0, flash: 0 });
    }

    // 2단계: 관람차 전체 발광 링
    W.ringMat = glowMat(scene, 'w-ring', '#FFD27A', 0.85); W.ringMat.alpha = 0;
    const r1 = MB.CreateTorus('ring1', { diameter: WHEEL.R * 2 + 0.1, thickness: 0.16, tessellation: 128 }, scene); r1.rotation.x = HALF; r1.position.z = -WHEEL.z - 0.34;
    const r2 = MB.CreateTorus('ring2', { diameter: WHEEL.R * 2 + 0.1, thickness: 0.16, tessellation: 128 }, scene); r2.rotation.x = HALF; r2.position.z = WHEEL.z + 0.34;
    const r3 = MB.CreateTorus('ring3', { diameter: 24.6, thickness: 0.1, tessellation: 96 }, scene); r3.rotation.x = HALF; r3.position.z = -WHEEL.z - 0.3;
    W.ring = merge([r1, r2, r3], 'w-ring', W.ringMat, spin); W.ring.setEnabled(false); W.ring.isPickable = false;
    markGlow(W.ring);

    // 3단계: 허브 태양광 꽃잎 12장 (살 사이)
    W.petals = [];
    for (let k = 0; k < 12; k++) {
      const a = lineAngle(k) + Math.PI / 12;
      const pv = new B.TransformNode('petal' + k, scene); pv.parent = spin;
      pv.position.set(1.85 * Math.cos(a), 1.85 * Math.sin(a), -1.66); pv.rotation.z = a - HALF;
      const pl = MB.CreateBox('pl', { width: 0.78, height: 2.3, depth: 0.06 }, scene); pl.position.y = 1.15; pl.parent = pv; pl.material = mSolar; pl.isPickable = false;
      pv.scaling.setAll(0.001); pv.setEnabled(false);
      W.petals.push(pv);
    }

    // 다리·받침 (돌지 않음)
    const mLeg = mat(scene, 'w-leg', PAL.leg, { spec: 0.12, power: 40 });
    const legParts = [];
    const hy = WHEEL.hubY;
    for (const sz of [-1, 1]) {
      const top = new V3(0, hy, sz * 2.1);
      for (const sx of [-1, 1]) {
        const foot = new V3(sx * 8.6, 0, sz * 3.7);
        legParts.push(beam(scene, foot, top, 0.78, 12));
        const pad = MB.CreateCylinder('pad', { diameter: 1.5, height: 0.3, tessellation: 16 }, scene); pad.position.set(foot.x, 0.15, foot.z); legParts.push(pad);
      }
      for (const h of [5.5, 11]) {
        const k = h / hy;
        legParts.push(beam(scene, V3.Lerp(new V3(-8.6, 0, sz * 3.7), top, k), V3.Lerp(new V3(8.6, 0, sz * 3.7), top, k), 0.32));
      }
    }
    for (const sx of [-1, 1]) for (const h of [4, 9.5]) {
      const k = h / hy;
      legParts.push(beam(scene, V3.Lerp(new V3(sx * 8.6, 0, -3.7), new V3(0, hy, -2.1), k), V3.Lerp(new V3(sx * 8.6, 0, 3.7), new V3(0, hy, 2.1), k), 0.26));
    }
    const legs = merge(legParts, 'wheel-legs', mLeg, root); stat(legs);
    I.sg.addShadowCaster(legs);

    // 받침돌 · 탑승 데크 · 계단 · 난간 · 매표소
    const mStone = mat(scene, 'w-stone', PAL.stone, { spec: 0.03 });
    const plinth = MB.CreateCylinder('plinth', { diameter: 24, height: 0.1, tessellation: 64 }, scene);
    plinth.position.y = 0.05; plinth.parent = root; plinth.material = mStone; plinth.receiveShadows = true; plinth.metadata = { walk: true };
    I.walkables.push(plinth);
    // 탑승 데크 · 계단 · 난간 · 매표소(기획/28 B 2차: 둥근 모서리 · 널 무늬 · 금빛 난간 머리 · 줄무늬 차양 매표소, 섬 지도 '관람차 언덕')
    const mCoral = mat(scene, 'w-coral', PAL.coral, { spec: 0.1 });
    const D = shapeKit(I, 'deck'), Dl = shapeKit(I, 'deck-lit');
    D.box(7.4, 0.2, 4.6, 0, 0.85, -0.4, PAL.cream, { r: 0.08 });
    for (let k = 0; k < 8; k++) D.box(0.86, 0.05, 4.5, -3.1 + k * 0.89, 0.97, -0.4, k % 2 ? '#F3E6D2' : '#EADBC4', { r: 0.02 });
    D.box(7.2, 0.75, 4.4, 0, 0.38, -0.4, PAL.coral, { r: 0.1 });
    for (let k = 0; k < 7; k++) D.box(0.08, 0.5, 0.04, -3.0 + k * 1.0, 0.4, -2.62, '#FFF1E6', { r: 0.02 });
    for (let i = 0; i < 4; i++) { const top = 0.95 - i * 0.2375; D.box(3.2, top, 0.46, 0, top / 2, -2.93 - i * 0.46, i % 2 ? '#EADBC4' : PAL.cream, { r: 0.05 }); }
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 5; k++) { D.cyl(0.11, 0.11, 0.95, sx * 3.6, 1.42, -2.5 + k * 1.05, PAL.coral, { tess: 10 }); D.sph(0.2, sx * 3.6, 1.94, -2.5 + k * 1.05, PAL.gold); }
      D.box(0.14, 0.12, 4.4, sx * 3.6, 1.9, -0.35, PAL.coral, { r: 0.05 });
      Dl.sph(0.16, sx * 3.6, 2.12, -2.5, '#FFE3A8');   // 계단 쪽 난간 머리 작은 등
    }
    // 매표소: 둥근 상자 · 창틀 · 줄무늬 차양 · 지붕 꼭지
    D.box(1.8, 2.1, 1.6, 6.4, 1.05, -6.4, PAL.cream, { r: 0.12 });
    D.box(1.86, 0.18, 1.66, 6.4, 0.12, -6.4, PAL.coral, { r: 0.06 });
    D.box(1.18, 0.86, 0.08, 6.4, 1.35, -7.2, PAL.gold, { r: 0.04 });
    D.box(1.3, 0.1, 0.36, 6.4, 0.86, -7.3, PAL.wood, { r: 0.03 });
    for (let k = 0; k < 6; k++) D.box(0.36, 0.14, 2.0, 6.4 - 0.9 + k * 0.36, 2.3, -6.5, k % 2 ? '#FFF6EA' : PAL.coral, { r: 0.04, rx: -0.12 });
    D.sph(0.3, 6.4, 2.55, -6.4, PAL.gold);
    toyDone(I, D, Dl, root, true).body.name = 'deck';
    const bwin = MB.CreatePlane('bwin', { width: 1.0, height: 0.7 }, scene); bwin.position.set(6.4, 1.35, -7.25); bwin.parent = root;
    bwin.material = mat(scene, 'bwin', '#2E4352', { spec: 0.6 }); stat(bwin);
    // 다리 받침 넷: 둥근 받침돌 · 금빛 볼트
    const F = shapeKit(I, 'wheel-feet');
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) { F.cyl(1.7, 1.9, 0.4, sx * 8.6, 0.2, sz * 3.7, PAL.stone, { tess: 18 }); around(6, 0.7, (dx, dz) => F.dots([[sx * 8.6 + dx, 0.42, sz * 3.7 + dz]], 0.12, PAL.gold)); }
    toyDone(I, F, null, root, false);

    // 탑승 문(아치) — 3단계부터 글자가 켜지고 줄이 걷힌다
    const archParts = [];
    for (const sx of [-1, 1]) { const p = MB.CreateCylinder('ap', { diameter: 0.28, height: 3.3, tessellation: 12 }, scene); p.position.set(sx * 2.05, 1.65, -5.4); archParts.push(p); }
    const plate = MB.CreateBox('aplate', { width: 4.5, height: 0.95, depth: 0.22 }, scene); plate.position.set(0, 3.5, -5.4); archParts.push(plate);
    W.arch = merge(archParts, 'arch', mat(scene, 'arch', PAL.navy, { spec: 0.15 }), root); stat(W.arch);
    W.arch.metadata = { hs: 'wheel-ride' };
    W.archTex = textTex(scene, 'arch-text', 512, 108, (c, w, h) => {
      c.fillStyle = PAL.night; c.fillRect(0, 0, w, h);
      c.fillStyle = PAL.bulb; c.font = `64px ${FONT_DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('관람차 타기', w / 2, h / 2 + 4);
    });
    const face = MB.CreatePlane('arch-face', { width: 4.3, height: 0.86 }, scene); face.position.set(0, 3.5, -5.52); face.parent = root;
    const mFace = new B.StandardMaterial('arch-face', scene); mFace.diffuseColor = C3.Black(); mFace.specularColor = C3.Black();
    mFace.emissiveTexture = W.archTex; mFace.disableLighting = true; face.material = mFace; W.archTex.level = 0.22; stat(face);
    face.metadata = { hs: 'wheel-ride' };
    W.archFace = face;
    const rope = [];
    for (let k = 0; k <= 16; k++) { const t = k / 16; rope.push(new V3(-1.92 + t * 3.84, 1.05 - Math.sin(t * Math.PI) * 0.28, -5.4)); }
    W.rope = MB.CreateTube('rope', { path: rope, radius: 0.05, tessellation: 6 }, scene); W.rope.parent = root;
    W.rope.material = mCoral; W.rope.isPickable = false;

    // 점검대 (받침 앞 왼쪽, 의자는 광장 쪽)
    const cp = wheelLocal(-6.6, -10.4);
    W.console = buildConsole(I, 'wheel', cp[0], cp[1], WHEEL_FRONT[0], WHEEL_FRONT[1]);

    // 충돌: 다리 넷 · 데크 · 매표소
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) { const p = wheelLocal(sx * 8.6, sz * 3.7); I.obstacles.push({ x: p[0], z: p[1], rx: 1.0, rz: 1.0 }); }
    const dk = wheelLocal(0, -1.6); I.obstacles.push({ x: dk[0], z: dk[1], rx: 4.4, rz: 4.4 });
    const bt = wheelLocal(6.4, -6.4); I.obstacles.push({ x: bt[0], z: bt[1], rx: 1.4, rz: 1.4 });
    I.W = W;
    return W;
  }

  function wheelHubWorld(W, out) {
    W.spin.computeWorldMatrix(true);
    return V3.TransformCoordinatesToRef(new V3(0, 0, -1.7), W.spin.getWorldMatrix(), out || new V3());
  }
  function wheelPointWorld(W, local, out) {
    return V3.TransformCoordinatesToRef(local, W.spin.getWorldMatrix(), out || new V3());
  }
  function wheelRefreshBulbs(W) {
    let on = 0, off = 0;
    const n = { S: 0, A: 0, B: 0 };
    for (let k = 0; k < 120; k++) {
      if (W.special.has(k)) continue;
      const p = W.local[k];
      if (W.lit[k]) {
        const g = W.gradeOf[k];
        if (g) composeTo(W.bufG[g], n[g]++, 1, 1, 1, 0, 0, 0, p.x, p.y, p.z);
        else composeTo(W.bufOn, on++, 1, 1, 1, 0, 0, 0, p.x, p.y, p.z);
      } else composeTo(W.bufOff, off++, 1, 1, 1, 0, 0, 0, p.x, p.y, p.z);
    }
    W.bulbOn.thinInstanceCount = on; W.bulbOff.thinInstanceCount = off;
    W.bulbOn.thinInstanceBufferUpdated('matrix'); W.bulbOff.thinInstanceBufferUpdated('matrix');
    W.bulbOn.setEnabled(on > 0); W.bulbOff.setEnabled(off > 0);
    for (const g of GRADES) {
      const m = W.bulbG[g];
      m.thinInstanceCount = n[g]; m.thinInstanceBufferUpdated('matrix'); m.setEnabled(n[g] > 0);
    }
  }
  // 규칙(DL.RULES)이 늦게 와도 색이 맞게 — sync 때마다 재질 색을 다시 읽는다
  function wheelGradeColors(W) {
    for (const g of GRADES) { const c = hex(gradeHex(g)); W.mG[g].diffuseColor.copyFrom(c); W.mG[g].emissiveColor.copyFrom(c); }
  }
  function gondolaGlow(g, k) {
    g.lit = k;
    const c = g.color, w = 0.25 + 0.75 * k;
    g.winMat.emissiveColor.set(lerp(0.07, c.r * 1.05 + 0.08, k) * 1, lerp(0.09, c.g * 1.0 + 0.06, k), lerp(0.11, c.b * 0.9 + 0.02, k));
    g.winMat.diffuseColor.set(lerp(0.18, c.r, k * w), lerp(0.26, c.g, k * w), lerp(0.32, c.b, k * w));
  }

  /* 다시 빚은 우리 기구(기획/28 B 2차): 둥근 도형을 정점 색으로 칠해 한 메시로 합친다(기구 하나 = 그리기 몇 번).
     toyMat = 해 · 그림자를 받는 장난감 플라스틱(살짝 윤) · toyLit = 빛 안 받는 전구 · 버튼(정점 색 그대로 밝게, 블룸이 번지게) */
  function toyMat(I) { return I.mats.toyVC || (I.mats.toyVC = mat(I.scene, 'toy-vc', '#FFFFFF', { spec: 0.16, power: 44 })); }
  function toyLitMat(I) {
    if (!I.mats.toyLit) { const m = new B.StandardMaterial('toy-lit', I.scene); m.diffuseColor = C3.Black(); m.emissiveColor = C3.White(); m.specularColor = C3.Black(); m.disableLighting = true; I.mats.toyLit = m; }   // 빛을 끄면 발광색 × 정점 색만 남는다
    return I.mats.toyLit;
  }
  // K(몸) · Lk(전구) 를 root 아래 한 메시씩으로. shadow = 그림자 드리우기
  function toyDone(I, K, Lk, root, shadow) {
    const m = K && K.done(root, toyMat(I));
    if (m) { freezeUnder(m); m.receiveShadows = true; if (shadow) I.sg.addShadowCaster(m, false); }
    const l = Lk && Lk.done(root, toyLitMat(I));
    if (l) freezeUnder(l);
    return { body: m, lights: l };
  }
  // 둥글게 늘어놓기: n 개를 반지름 r · 높이 y 원 위에 (fn(x, z, a, k))
  function around(n, r, fn, a0) { for (let k = 0; k < n; k++) { const a = (a0 || 0) + k / n * TAU; fn(Math.cos(a) * r, Math.sin(a) * r, a, k); } }

  /* 점검대 — 조종 콘솔 + 의자 두 개 + 회로판 홀로그램. (fx,fz) = 콘솔에서 의자 쪽 (local +z)
     기구마다 띠 색이 다르다(롤러코스터 민트 · 하모니아 하늘 · 관람차 산호 · 전광판 호박). 받침 · 몸통 · 둥근 옆판 · 기운 조종판(버튼 · 다이얼 · 레버 · 작은 화면) · 경광등 */
  const CONSOLE_ACCENT = { coaster: '#6FC7B0', harmonia: '#7FB8E8', wheel: '#F29A84', sign: '#F2B85A' };
  const SEAT_TOP = 0.5;                                     // 의자 방석 윗면 높이 — KayKit 앉기(Sit_Chair_Idle) 엉덩이가 방석 위에 얹히게(AV_SIT_Y 와 짝, 12/4 재어 봄: 엉덩이 뼈 ≈ 방석 + 0.1)
  const AV_SIT_Y = 0.18;                                    // 모델 아이가 앉을 때 몸을 들어 올리는 높이(예전 0.12 → 엉덩이가 방석에 묻혔음)
  function buildConsole(I, machine, x, z, fx, fz) {
    const scene = I.scene;
    const yaw = yawOf(fx, fz);
    const root = new B.TransformNode('console-' + machine, scene);
    root.position.set(x, 0, z); root.rotation.y = yaw;
    const acc = CONSOLE_ACCENT[machine] || PAL.mint, accD = C3.FromHexString(acc).scale(0.78).toHexString();
    const K = shapeKit(I, 'console-' + machine), Lk = shapeKit(I, 'console-lit-' + machine);
    // 받침 · 몸통 · 띠 · 앞(기구 쪽) 통풍구
    K.box(3.1, 0.16, 1.5, 0, 0.08, 0.05, PAL.stone, { r: 0.06 });
    K.box(2.5, 0.84, 0.84, 0, 0.58, 0, PAL.cream, { r: 0.12 });
    K.box(2.56, 0.13, 0.9, 0, 0.78, 0, acc, { r: 0.05 });
    K.box(2.56, 0.06, 0.9, 0, 0.24, 0, accD, { r: 0.025 });
    for (let k = 0; k < 4; k++) K.box(0.42, 0.05, 0.04, -0.75 + k * 0.5, 0.5, -0.43, '#5A6380', { r: 0.02 });
    // 둥근 옆판(귀) 둘 + 볼트
    for (const sx of [-1, 1]) {
      K.box(0.16, 1.12, 1.02, sx * 1.33, 0.66, 0.02, acc, { r: 0.07 });
      K.dots([[sx * 1.42, 1.02, 0.3], [sx * 1.42, 1.02, -0.26], [sx * 1.42, 0.35, 0.3], [sx * 1.42, 0.35, -0.26]], 0.07, PAL.gold);
    }
    // 기운 조종판(의자 쪽으로 기울어짐) — 판 · 테두리 · 버튼 · 다이얼 · 레버 · 화면
    const panel = new B.TransformNode('console-panel-' + machine, scene); panel.parent = root; panel.position.set(0, 1.06, 0.06); panel.rotation.x = 0.32;
    const P = shapeKit(I, 'console-panel-' + machine), Pl = shapeKit(I, 'console-panel-lit-' + machine);
    P.box(2.5, 0.1, 0.96, 0, 0, 0, '#3C4766', { r: 0.045 });
    P.box(2.56, 0.06, 1.02, 0, -0.05, 0, PAL.cream, { r: 0.03 });
    const btn = ['#FF7A6B', '#FFD25E', '#7EE0A8', '#7FC8FF', '#FF9FD0'];
    btn.forEach((c, k) => { Pl.cyl(0.15, 0.17, 0.07, -0.95 + k * 0.24, 0.07, 0.24, c, { tess: 12 }); P.cyl(0.21, 0.21, 0.04, -0.95 + k * 0.24, 0.05, 0.24, '#2A3250', { tess: 12 }); });
    for (const dx of [0.25, 0.62]) { P.cyl(0.28, 0.3, 0.06, dx, 0.07, 0.22, PAL.gold, { tess: 16 }); Pl.cyl(0.22, 0.22, 0.02, dx, 0.11, 0.22, '#FFF3D6', { tess: 16 }); P.box(0.03, 0.02, 0.1, dx, 0.13, 0.26, '#E5534B', { r: 0 }); }
    P.cyl(0.22, 0.26, 0.08, 0.98, 0.08, 0.2, '#2A3250', { tess: 12 }); P.cyl(0.05, 0.05, 0.42, 0.98, 0.3, 0.2, '#C9CFDD', { tess: 8, rx: -0.25 }); Pl.sph(0.16, 0.98, 0.5, 0.15, '#FF6B6B');
    P.box(1.05, 0.04, 0.34, -0.42, 0.06, -0.2, '#20283F', { r: 0.02 });
    Pl.box(0.95, 0.02, 0.26, -0.42, 0.085, -0.2, acc, { r: 0.01 });
    for (let k = 0; k < 6; k++) Pl.box(0.1, 0.012, 0.03, -0.82 + k * 0.16, 0.098, -0.2 + Math.sin(k * 1.3) * 0.06, '#FFFFFF', { r: 0 });   // 화면 속 작은 레일 그림
    toyDone(I, P, Pl, panel, false);
    // 홀로그램 받침(빛 고리) · 옆 경광등 기둥
    K.cyl(0.62, 0.66, 0.1, 0, 1.2, -0.3, '#DDEBF5', { tess: 20 });
    Lk.cyl(0.46, 0.46, 0.03, 0, 1.26, -0.3, '#7FE6FF', { tess: 20 });
    K.cyl(0.09, 0.11, 1.15, 1.2, 1.55, -0.32, '#5A6380', { tess: 10 }); K.cyl(0.24, 0.24, 0.08, 1.2, 2.15, -0.32, PAL.gold, { tess: 12 });
    toyDone(I, K, Lk, root, true);
    const beacon = MB.CreateSphere('console-beacon-' + machine, { diameter: 0.3, segments: 10 }, scene);
    beacon.parent = root; beacon.position.set(1.2, 2.3, -0.32); beacon.scaling.y = 1.25; beacon.isPickable = false;
    beacon.material = glowMat(scene, 'beacon-' + machine, acc, 0.9); markGlow(beacon, 0.9);
    const bm = beacon.material, bc = C3.FromHexString(acc), ph = I.toyAnim.length * 0.9;
    I.toyAnim.push(t => { const k = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + ph), 3); bm.emissiveColor.set(bc.r * k, bc.g * k, bc.b * k); });   // 경광등이 천천히 숨쉰다
    // 홀로그램 회로판
    if (!I.mats.holo) {
      const m = new B.StandardMaterial('holo', scene);
      const t = circuitTex(scene);
      m.diffuseColor = C3.Black(); m.specularColor = C3.Black(); m.emissiveTexture = t; m.opacityTexture = t;
      m.disableLighting = true; m.backFaceCulling = false; m.alpha = 0.95; t.level = 1.7;
      I.mats.holo = m;
    }
    const holo = MB.CreatePlane('holo-' + machine, { width: 2.0, height: 1.25 }, scene);
    holo.position.set(0, 2.15, -0.25); holo.rotation.y = Math.PI; holo.parent = root; holo.material = I.mats.holo; holo.isPickable = false;
    // 의자 두 개: 회로석(민트) · 코드석(노랑) — 둥근 받침 · 기둥 · 방석 · 등받이(테두리) · 발걸이 고리
    const seats = {};
    const roles = [['circuit', -0.9, '#9FDCC6'], ['code', 0.9, '#FFD98C']];
    for (const [role, lx, col] of roles) {
      const ck = shapeKit(I, `${machine}-chair-${role}`), sz = 1.6, top = SEAT_TOP;
      ck.cyl(0.62, 0.7, 0.08, lx, 0.04, sz, '#5A6380', { tess: 20 });
      ck.cyl(0.1, 0.13, top - 0.16, lx, (top - 0.16) / 2 + 0.06, sz, '#C9CFDD', { tess: 10 });
      ck.tor(0.5, 0.045, lx, 0.3, sz, '#C9CFDD', { tess: 20 });
      ck.cyl(0.84, 0.8, 0.14, lx, top - 0.07, sz, col, { tess: 22, bevel: 0.06 });
      ck.cyl(0.78, 0.78, 0.05, lx, top - 0.15, sz, '#FFFFFF', { tess: 22 });
      ck.box(0.78, 0.5, 0.1, lx, top + 0.33, sz + 0.38, col, { r: 0.05, rx: -0.12 });
      ck.box(0.86, 0.08, 0.14, lx, top + 0.6, sz + 0.41, '#FFFFFF', { r: 0.035, rx: -0.12 });
      for (const ex of [-0.3, 0.3]) ck.cyl(0.05, 0.05, 0.36, lx + ex, top + 0.08, sz + 0.36, '#C9CFDD', { tess: 8, rx: -0.12 });
      const chair = ck.done(root, toyMat(I)); chair.name = `${machine}-chair-${role}`;
      freezeUnder(chair); chair.receiveShadows = true; I.sg.addShadowCaster(chair, false);
      const id = `${machine}-seat-${role}`;
      chair.metadata = { hs: id };
      const sp = rotY(lx, 1.6, yaw), ap = rotY(lx, 2.75, yaw);
      seats[role] = SEATS[id] = {
        id, machine, role, x: x + sp[0], z: z + sp[1], ax: x + ap[0], az: z + ap[1],
        yaw: yaw + Math.PI, occ: null, chair
      };
    }
    I.obstacles.push({ x, z, rx: 1.45, rz: 1.45 });
    I.holos.push({ mesh: holo, y: 2.15, ph: I.holos.length * 1.3 });
    return { root, holo, seats, x, z, fx, fz };
  }

  /* ═════════════════════════════ 4. 롤러코스터 ═════════════════════════════
     "레일이 물 위를 가로지르는", "레일 아래 물이 찰랑" [L78] · 재개장 뒤 "긴 조명" [L2307] */
  function buildCoaster(I) {
    const scene = I.scene, C = {};
    const c0 = L.coaster;
    const ctrl = [[-10, 1.15, -8], [-2, 1.15, -9.6], [6, 2.4, -9], [11, 6.5, -6], [13.5, 10.5, -1], [11, 8.2, 5], [5, 3.6, 8.5],
      [-2, 6.2, 8.8], [-8.5, 9.4, 6], [-12.5, 6.2, 1], [-13, 3, -4.6]].map(p => new V3(c0[0] + p[0], p[1], c0[1] + p[2]));
    const raw = B.Curve3.CreateCatmullRomSpline(ctrl, 30, true).getPoints();
    raw.push(raw[0].clone());
    const P = resample(raw, 0.5);
    if (V3.Distance(P[P.length - 1], P[0]) < 0.25) P.pop();
    const n = P.length;
    const T = [], S = [], N = [];
    const center = new V3(c0[0], 0, c0[1]);
    for (let i = 0; i < n; i++) {
      const t = P[(i + 1) % n].subtract(P[(i - 1 + n) % n]).normalize();
      let s = V3.Cross(t, _up).normalize();
      const out = P[i].subtract(center); out.y = 0;
      if (V3.Dot(s, out) < 0) s.scaleInPlace(-1);           // S = 바깥쪽
      let nn = V3.Cross(s, t).normalize(); if (nn.y < 0) nn.scaleInPlace(-1);
      T.push(t); S.push(s); N.push(nn);
    }
    C.P = P; C.T = T; C.S = S; C.N = N; C.n = n; C.step = 0.5; C.total = n * 0.5;

    const loop = arr => { const a = arr.slice(); a.push(arr[0].clone()); return a; };
    const left = loop(P.map((p, i) => p.add(S[i].scale(0.55)).addInPlace(N[i].scale(0.06))));
    const right = loop(P.map((p, i) => p.subtract(S[i].scale(0.55)).addInPlace(N[i].scale(0.06))));
    const spine = loop(P.map((p, i) => p.subtract(N[i].scale(0.36))));
    const mRail = mat(scene, 'c-rail', PAL.mint, { spec: 0.3, power: 60 });
    const mSpine = mat(scene, 'c-spine', PAL.cream, { spec: 0.15 });
    const rails = merge([
      MB.CreateTube('rl', { path: left, radius: 0.09, tessellation: 8 }, scene),
      MB.CreateTube('rr', { path: right, radius: 0.09, tessellation: 8 }, scene)
    ], 'c-rails', mRail);
    stat(rails); I.sg.addShadowCaster(rails);
    const sp = MB.CreateTube('c-spine', { path: spine, radius: 0.17, tessellation: 10 }, scene); sp.material = mSpine; stat(sp);
    I.sg.addShadowCaster(sp);
    // 침목 (thin instances)
    const tie = MB.CreateBox('c-tie', { width: 1.45, height: 0.08, depth: 0.22 }, scene);
    tie.material = mSpine; tie.isPickable = false;
    const ties = Math.floor(n / 2), tm = new Float32Array(ties * 16), q = new Qn(), m = new Mx(), one = new V3(1, 1, 1);
    for (let k = 0; k < ties; k++) {
      const i = k * 2; Qn.RotationQuaternionFromAxisToRef(S[i], N[i], T[i], q);
      Mx.ComposeToRef(one, q, P[i].subtract(N[i].scale(0.05)), m); m.copyToArray(tm, k * 16);
    }
    setThin(tie, tm); tie.freezeWorldMatrix();
    // 기둥
    const sup = MB.CreateCylinder('c-sup', { diameter: 0.32, height: 1, tessellation: 10 }, scene);
    sup.material = mSpine; sup.isPickable = false;
    const supIdx = []; for (let i = 0; i < n; i += 7) if (P[i].y > 1.4) supIdx.push(i);
    const sm = new Float32Array(supIdx.length * 16);
    supIdx.forEach((i, k) => { const h = P[i].y - 0.36; composeTo(sm, k, 1, h, 1, 0, 0, 0, P[i].x, h / 2, P[i].z); });
    setThin(sup, sm); sup.freezeWorldMatrix(); I.sg.addShadowCaster(sup);
    C.clay = [rails, sp, tie, sup];   // island-dress.js 가 Kenney 나무 레일 · 기둥으로 바꾼다(토벌 경기장과 같은 결)

    // 레일 아래 물길 + 돌 테두리
    const flat = P.map(p => new V3(p.x, 0, p.z));
    flat.push(flat[0].clone());
    const water = ribbonStrip(scene, flat, 4.6, 0.07, 3, 'c-water');
    water.material = waterMat(scene, 'c-water', { deep: '#2C6E78', shallow: '#4A9A98', scale: 1.6, sparkle: 0.25, zOffset: -5 });
    I.waterMats.push(water.material); stat(water);
    const curbL = [], curbR = [];
    for (let i = 0; i <= n; i++) { const k = i % n; curbL.push(new V3(P[k].x + S[k].x * 2.4, 0.08, P[k].z + S[k].z * 2.4)); curbR.push(new V3(P[k].x - S[k].x * 2.4, 0.08, P[k].z - S[k].z * 2.4)); }
    const curbs = merge([
      MB.CreateTube('cl', { path: curbL, radius: 0.22, tessellation: 6 }, scene),
      MB.CreateTube('cr', { path: curbR, radius: 0.22, tessellation: 6 }, scene)
    ], 'c-curbs', mat(scene, 'c-curb', PAL.stone, { spec: 0.03 }));
    stat(curbs); curbs.receiveShadows = true;

    // 승강장
    let si = 0, best = 1e9;
    const want = new V3(c0[0] - 6, 1, c0[1] - 8.8);
    for (let i = 0; i < n; i++) { const d = V3.DistanceSquared(P[i], want); if (d < best) { best = d; si = i; } }
    C.stationIdx = si;
    const sYaw = yawOf(T[si].x, T[si].z);
    const st = new B.TransformNode('station', scene);
    st.position.set(P[si].x + S[si].x * 2.2, 0, P[si].z + S[si].z * 2.2); st.rotation.y = sYaw;
    // 레일이 승강장 기준 어느 쪽(local x)에 있는지: 승강장 = P + S*2.2 이므로 레일은 -S 쪽
    const rightX = T[si].z, rightZ = -T[si].x;
    const sgn = (S[si].x * rightX + S[si].z * rightZ) > 0 ? 1 : -1;   // +1 이면 바깥 = local +x
    // 승강장(섬 지도 '롤러코스터' · 웹툰 CH.3 재개장 줄 서기): 나무 널 데크 · 노란 안전선 · 난간 · 계단 · 둥근 기둥 · 줄무늬 박공지붕 · 물결 처마 · 처마 꼬마전구 · 양쪽 끝 '롤러코스터' 간판
    {
      const K = shapeKit(I, 'station'), Lk = shapeKit(I, 'station-lit'), ox = sgn;   // ox = 바깥(데크 뒤) 쪽 부호
      K.box(2.3, 0.86, 7.3, 0, 0.43, 0, PAL.cream, { r: 0.1 });
      K.box(2.36, 0.12, 7.36, 0, 0.12, 0, PAL.stoneDark, { r: 0.05 });
      for (let k = 0; k < 10; k++) K.box(2.24, 0.07, 0.7, 0, 0.895, -3.24 + k * 0.72, k % 2 ? '#C99A6A' : '#B98A5C', { r: 0.03 });
      K.box(0.2, 0.04, 7.2, -ox * 1.0, 0.94, 0, '#FFD25E', { r: 0.015 });
      for (let k = 0; k < 7; k++) K.cyl(0.08, 0.08, 0.95, ox * 1.05, 1.38, -3.0 + k * 1.0, PAL.coral, { tess: 10 });
      K.box(0.12, 0.1, 6.3, ox * 1.05, 1.86, 0, PAL.coral, { r: 0.04 });
      for (let k = 0; k < 3; k++) K.box(1.4, 0.28 * (3 - k), 0.42, ox * 0.2, 0.14 * (3 - k), 3.86 + k * 0.42, PAL.stone, { r: 0.05 });
      // 기둥 넷: 받침 · 몸 · 금빛 머리
      for (const px of [ox * 0.95, -ox * 3.3]) for (const sz of [-1, 1]) {
        K.cyl(0.42, 0.46, 0.22, px, (px === ox * 0.95 ? 0.93 : 0) + 0.11, sz * 3.15, PAL.stone, { tess: 14 });
        K.cyl(0.24, 0.26, 3.7, px, 1.85, sz * 3.15, PAL.cream, { tess: 14 });
        K.cyl(0.36, 0.3, 0.16, px, 3.62, sz * 3.15, PAL.gold, { tess: 14 });
      }
      // 박공지붕: 등마루를 따라 줄무늬 판 8칸씩 양쪽, 등마루 덮개 · 물결 처마 · 처마 전구
      const x0 = -ox * 1.18, yR = 4.42, hw = 2.6, pa = 0.3, ca = Math.cos(pa), sa = Math.sin(pa);
      for (const side of [-1, 1]) {
        for (let k = 0; k < 8; k++) K.box(hw, 0.13, 0.97, x0 + side * hw / 2 * ca, yR - hw / 2 * sa, -3.4 + k * 0.97, k % 2 ? '#FFF6EA' : '#8ED6C0', { r: 0.05, rz: -side * pa });
        const ex = x0 + side * (hw * ca + 0.02), ey = yR - hw * sa - 0.13;
        for (let k = 0; k < 11; k++) K.sph(0.56, ex, ey + 0.04, -3.5 + k * 0.7, k % 2 ? '#FFF6EA' : '#F29A84', 0.22, 0.5, 1.12);
        for (let k = 0; k < 10; k++) Lk.sph(0.15, ex, ey - 0.25, -3.15 + k * 0.7, ['#FFE3A3', '#FFB8C8', '#BDEBFF'][k % 3]);
      }
      K.cyl(0.26, 0.26, 7.9, x0, yR + 0.03, 0, PAL.gold, { tess: 12, rx: HALF });
      for (const sz of [-1, 1]) { K.sph(0.38, x0, yR + 0.25, sz * 3.95, PAL.gold); K.cyl(0.04, 0.04, 0.8, x0, yR + 0.6, sz * 3.95, '#5A6380', { tess: 6 }); }
      const tm = toyDone(I, K, Lk, st, true);
      tm.body.name = 'station';
      // 간판: 지붕 양 끝 박공 아래 '롤러코스터'
      const tx = textTex(scene, 'station-sign', 512, 112, (c, w, h) => {
        c.fillStyle = '#232B4A'; c.beginPath(); c.roundRect ? c.roundRect(4, 4, w - 8, h - 8, 30) : c.rect(4, 4, w - 8, h - 8); c.fill();
        c.strokeStyle = '#E6BF72'; c.lineWidth = 6; c.beginPath(); c.roundRect ? c.roundRect(12, 12, w - 24, h - 24, 24) : c.rect(12, 12, w - 24, h - 24); c.stroke();
        c.fillStyle = '#FFD98C'; c.font = `60px ${FONT_DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('롤러코스터', w / 2, h / 2 + 3);
      });
      const sm = new B.StandardMaterial('station-sign', scene); sm.diffuseColor = C3.Black(); sm.specularColor = C3.Black(); sm.emissiveTexture = tx; sm.disableLighting = true;
      for (const sz of [-1, 1]) {
        const pl = MB.CreatePlane('station-sign', { width: 2.6, height: 0.57 }, scene); pl.parent = st; pl.position.set(x0, 3.85, sz * 3.92); pl.rotation.y = sz > 0 ? Math.PI : 0; pl.material = sm; freezeUnder(stat(pl));
      }
      // 지붕 끝 작은 깃발(바람에 흔들림)
      const fm = mat(scene, 'station-flag', PAL.coral, { twoSided: true });
      for (const sz of [-1, 1]) {
        const fl = MB.CreatePlane('station-flag', { width: 0.6, height: 0.36, sideOrientation: B.Mesh.DOUBLESIDE }, scene); fl.parent = st; fl.position.set(x0 + 0.3, yR + 0.82, sz * 3.95); fl.material = fm; fl.isPickable = false;
        I.toyAnim.push(t => { fl.rotation.y = Math.sin(t * 2.1 + sz) * 0.35; fl.scaling.x = 0.92 + Math.sin(t * 4.3 + sz) * 0.08; });
      }
    }

    // 신호등 8개 — 켜짐은 호박색 전구
    C.sigOn = glowMat(scene, 'sig-on', PAL.bulb, 1.0);
    C.sigOff = mat(scene, 'sig-off', '#3E4252', { spec: 0.7, power: 90 });
    C.sigFault = mat(scene, 'sig-fault', '#3E4252', { spec: 0.7, power: 90 });
    const mPost = mat(scene, 'sig-post', '#5A6380', { spec: 0.2 });
    const postParts = [];
    C.signals = [];
    for (let k = 0; k < 8; k++) {
      const i = Math.floor(((k + 0.5) / 8) * n) % n;
      const px = P[i].x + S[i].x * 2.95, pz = P[i].z + S[i].z * 2.95;
      const post = MB.CreateCylinder('spost', { diameter: 0.16, height: 2.6, tessellation: 8 }, scene); post.position.set(px, 1.3, pz); postParts.push(post);
      const head = MB.CreateBox('shead', { width: 0.5, height: 0.66, depth: 0.5 }, scene); head.position.set(px, 2.85, pz); head.rotation.y = yawOf(S[i].x, S[i].z); postParts.push(head);
      const lamp = MB.CreateSphere('sig' + k, { diameter: 0.36, segments: 10 }, scene);
      lamp.position.set(px + S[i].x * 0.22, 2.9, pz + S[i].z * 0.22); lamp.material = C.sigOff; lamp.isPickable = false;
      markGlow(lamp);
      C.signals.push({ lamp, lit: false, x: px, z: pz });
      I.obstacles.push({ x: px, z: pz, rx: 0.4, rz: 0.4 });
    }
    const posts = merge(postParts, 'sig-posts', mPost); stat(posts); I.sg.addShadowCaster(posts);

    // 점검 열차 (3단계부터 달린다)
    const carCols = ['#FFD27A', '#F7A58C', '#9FDCC6'];
    C.cars = carCols.map((col, k) => {
      const node = new B.TransformNode('car' + k, scene);
      const cp = [];
      const body = MB.CreateBox('cb', { width: 1.2, height: 0.55, depth: 1.5 }, scene); body.position.y = 0.42; cp.push(body);
      const back = MB.CreateBox('cbk', { width: 1.2, height: 0.5, depth: 0.16 }, scene); back.position.set(0, 0.85, -0.62); cp.push(back);
      if (k === 0) { const nose = MB.CreateSphere('nose', { diameterX: 1.2, diameterY: 0.55, diameterZ: 0.9, segments: 10 }, scene); nose.position.set(0, 0.42, 0.75); cp.push(nose); }
      const car = merge(cp, 'car' + k, mat(scene, 'car' + k, col, { spec: 0.3, power: 60 }), node); car.isPickable = false;
      I.sg.addShadowCaster(car);
      node.rotationQuaternion = new Qn();
      return node;
    });
    C.s = C.stationIdx * C.step; C.v = 0; C.run = false;

    // 4단계: 레일을 따라 긴 조명
    const lightPath = loop(P.map((p, i) => p.add(S[i].scale(0.82)).addInPlace(N[i].scale(-0.12))));
    C.longMat = glowMat(scene, 'c-long', '#FFD58A', 0.95); C.longMat.alpha = 0;
    C.long = MB.CreateTube('c-long', { path: lightPath, radius: 0.07, tessellation: 6 }, scene);
    C.long.material = C.longMat; C.long.setEnabled(false); C.long.isPickable = false;
    markGlow(C.long);

    // 꼭대기 지점(오선지 빛줄기 출발점)
    let top = 0; for (let i = 0; i < n; i++) if (P[i].y > P[top].y) top = i;
    C.topPoint = P[top].clone().addInPlace(new V3(0, 0.8, 0));

    // 점검대
    C.console = buildConsole(I, 'coaster', -15.2, 8.2, 0.8, -0.6);
    I.obstacles.push({ x: c0[0], z: c0[1] + 0.3, rx: 15.6, rz: 11.6 });
    I.C = C;
    return C;
  }
  function coasterPlace(C, s, node, lift) {
    const total = C.total;
    s = ((s % total) + total) % total;
    const f = s / C.step, i = Math.floor(f) % C.n, j = (i + 1) % C.n, t = f - Math.floor(f);
    const p = node.position;
    V3.LerpToRef(C.P[i], C.P[j], t, p);
    const l = lift || 0.12, n = C.N[i];
    p.addInPlaceFromFloats(n.x * l, n.y * l, n.z * l);
    Qn.RotationQuaternionFromAxisToRef(C.S[i], C.N[i], C.T[i], node.rotationQuaternion);
  }

  /* ═════════════════════════════ 5. 하모니아 ═════════════════════════════
     "거대한 톱니바퀴와 소용돌이 모양 레일이 얽힌 기계" [L388] · "나선형 레일 위로 반짝이는 빛 알갱이" [L564]
     "둥근 지붕" [L2095] · 앞에 계단 [L569]과 분수 [L817] · "밤하늘에 오선지 같은 빛줄기" [L432] */
  function makeGear(scene, r, teeth, thick) {
    const parts = [];
    const ring = MB.CreateTorus('gr', { diameter: r * 1.7, thickness: r * 0.28, tessellation: 40 }, scene); ring.scaling.y = thick / (r * 0.28); parts.push(ring);
    const hubG = MB.CreateCylinder('gh', { diameter: r * 0.5, height: thick * 1.3, tessellation: 20 }, scene); parts.push(hubG);
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5; const sp = MB.CreateBox('gs', { width: r * 0.16, height: thick * 0.8, depth: r * 0.62 }, scene); sp.position.set(Math.sin(a) * r * 0.42, 0, Math.cos(a) * r * 0.42); sp.rotation.y = a; parts.push(sp); }
    for (let k = 0; k < teeth; k++) { const a = k * TAU / teeth; const tt = MB.CreateBox('gt', { width: r * 0.17, height: thick, depth: r * 0.26 }, scene); tt.position.set(Math.sin(a) * r * 1.0, 0, Math.cos(a) * r * 1.0); tt.rotation.y = a; parts.push(tt); }
    return parts;
  }

  function buildHarmonia(I) {
    const scene = I.scene, H = {};
    const root = new B.TransformNode('harmonia', scene); root.position.set(L.harm[0], 0, L.harm[1]);
    H.root = root;
    const mStone = mat(scene, 'h-stone', '#EDE2CF', { spec: 0.04 });
    const mDome = mat(scene, 'h-dome', '#7FC4C2', { spec: 0.35, power: 64 });
    const mGold = mat(scene, 'h-gold', PAL.gold, { spec: 0.45, power: 64 });
    // 받침 · 탑 몸통(기획/28 B 2차, 섬 지도 '하모니아' 줄: "도로랜드 정중앙 … 거대한 톱니바퀴 · 소용돌이 레일 위 구슬") — 둥근 2단 받침 · 금테 · 받침 둘레 꼬마전구 ·
    //   양옆 난간 달린 계단 · 탑 아래 넓은 치마 · 세로 판 이음 · 창틀 · 리벳 띠 · 둥근 지붕 아래 처마 고리
    const K = shapeKit(I, 'h-toy'), Lk = shapeKit(I, 'h-toy-lit');
    K.cyl(15, 15.3, 0.8, 0, 0.4, 0, '#EDE2CF', { tess: 64, bevel: 0.14 });
    K.tor(15.05, 0.14, 0, 0.78, 0, PAL.gold, { tess: 72 });
    K.cyl(11.5, 11.7, 0.8, 0, 1.2, 0, '#F3EBDD', { tess: 56, bevel: 0.12 });
    K.tor(11.55, 0.12, 0, 1.58, 0, PAL.gold, { tess: 64 });
    K.cyl(11.75, 11.75, 0.16, 0, 0.9, 0, PAL.coral, { tess: 56, bevel: 0.05 });
    around(28, 7.42, (dx, dz) => { if (dz < -6.2 && Math.abs(dx) < 3) return; Lk.sph(0.2, dx, 0.82, dz, '#FFE3A8'); });
    for (let i = 0; i < 4; i++) { const hh = 0.4 * (i + 1); K.box(4.8, hh, 0.6, 0, hh / 2, -7.9 + i * 0.6, i % 2 ? '#EDE2CF' : '#E6D8C2', { r: 0.06 }); }
    for (const sx of [-2.65, 2.65]) {
      K.box(0.5, 1.9, 2.6, sx, 0.95, -7.0, '#E6D8C2', { r: 0.12 });
      for (let k = 0; k < 4; k++) K.cyl(0.12, 0.12, 0.7, sx, 2.2 - (3 - k) * 0.12, -8.0 + k * 0.62, PAL.cream, { tess: 10 });
      K.box(0.18, 0.12, 2.6, sx, 2.62, -7.0, PAL.gold, { r: 0.05 });
      K.sph(0.36, sx, 2.85, -8.25, PAL.gold); K.sph(0.36, sx, 2.85, -5.75, PAL.gold);
    }
    const baseM = toyDone(I, K, null, root, true).body; baseM.name = 'h-base';
    const baseL = Lk.done(root, glowMat(scene, 'h-baselights', '#FFE3A8', 0.8)); freezeUnder(baseL); markGlow(baseL, 0.5);
    const T = shapeKit(I, 'h-tower');
    T.cyl(6.3, 7.0, 0.9, 0, 2.05, 0, '#CFE6E2', { tess: 48, bevel: 0.16 });
    T.cyl(5.4, 5.4, 7.6, 0, 5.4, 0, '#DCEFEC', { tess: 48, bevel: 0.05 });
    T.cyl(6.0, 5.5, 0.5, 0, 9.05, 0, '#CFE6E2', { tess: 48, bevel: 0.1 });
    around(10, 2.74, (dx, dz, a) => T.box(0.14, 6.6, 0.1, dx, 5.6, dz, '#BFD9D4', { r: 0.04, ry: -a + HALF }), TAU / 20);   // 창 사이 판 이음
    around(10, 2.76, (dx, dz, a) => {   // 창틀(창을 가리지 않게 테두리만) · 창 머리 금빛 반구
      const tx = -Math.sin(a), tz = Math.cos(a), o = { r: 0.04, ry: -a + HALF };
      for (const sd of [-1, 1]) T.box(0.09, 2.5, 0.12, dx + tx * sd * 0.24, 6.6, dz + tz * sd * 0.24, PAL.gold, o);
      T.box(0.56, 0.09, 0.12, dx, 7.84, dz, PAL.gold, o); T.box(0.56, 0.09, 0.12, dx, 5.36, dz, PAL.gold, o);
      T.sph(0.3, dx * 1.01, 8.0, dz * 1.01, PAL.gold, 1, 0.6, 1);
    });
    for (const y of [3.2, 4.4, 8.4]) around(20, 2.73, (dx, dz) => T.dots([[dx, y, dz]], 0.1, '#BFAE8A'));   // 리벳 띠
    const towerM = toyDone(I, T, null, root, true).body; towerM.name = 'h-tower';
    const golds = [];
    for (const y of [2.1, 5.0, 8.9]) { const b = MB.CreateTorus('band', { diameter: 5.6, thickness: 0.24, tessellation: 40 }, scene); b.position.y = y; golds.push(b); }
    // 둥근 지붕 갈비
    for (let k = 0; k < 8; k++) {
      const a = k * TAU / 8, path = [];
      for (let j = 0; j <= 12; j++) { const t = j / 12 * HALF; path.push(new V3(Math.cos(a) * Math.cos(t) * 3.66, 9.2 + Math.sin(t) * 3.66 * 0.92, Math.sin(a) * Math.cos(t) * 3.66)); }
      golds.push(MB.CreateTube('rib', { path, radius: 0.07, tessellation: 6 }, scene));
    }
    const fin = MB.CreateCylinder('fin', { diameter: 0.32, height: 1.4, tessellation: 10 }, scene); fin.position.y = 13.3; golds.push(fin);
    // 꼭대기 작은 등탑(구슬 받침): 금빛 고리 둘
    const lan = MB.CreateTorus('lan', { diameter: 1.2, thickness: 0.12, tessellation: 24 }, scene); lan.position.y = 13.95; golds.push(lan);
    const lan2 = MB.CreateTorus('lan2', { diameter: 0.9, thickness: 0.1, tessellation: 24 }, scene); lan2.position.y = 13.2; golds.push(lan2);
    // 하모니아가 숨쉰다: 받침 꼬마전구 · 창 · 꼭대기 구슬이 천천히 밝아졌다 어두워짐(밝기는 매 장면 updateIsland 가 정하고, 여기서 곱한다)
    const ble = baseL.material.emissiveColor;
    I.toyAnim.push(t => {
      const br = 1 + 0.16 * Math.sin(t * 1.25), sh = I.H ? I.H.shown : 0, k = (0.35 + 0.65 * sh) * (0.7 + 0.3 * Math.sin(t * 1.25 + 0.6));
      ble.set(1.0 * k, 0.89 * k, 0.66 * k);
      if (I.H) { I.H.orbMat.emissiveColor.scaleInPlace(br); I.H.winMat.emissiveColor.scaleInPlace(br); }
    });
    const goldM = merge(golds, 'h-gold', mGold, root); stat(goldM);
    const dome = MB.CreateSphere('dome', { diameter: 7.2, segments: 28, slice: 0.5 }, scene); dome.scaling.y = 0.92; dome.position.y = 9.2;
    const domeM = merge([dome], 'h-dome', mDome, root); stat(domeM); I.sg.addShadowCaster(domeM);
    // 세로 창(밝기에 따라 하모니아 빛)
    H.winMat = mat(scene, 'h-win', '#9FB8C8', { spec: 0.5 });
    const wins = [];
    for (let k = 0; k < 10; k++) { const a = k * TAU / 10; const w = MB.CreateBox('hw', { width: 0.36, height: 2.3, depth: 0.12 }, scene); w.position.set(Math.cos(a) * 2.72, 6.6, Math.sin(a) * 2.72); w.rotation.y = -a + HALF; wins.push(w); }
    H.wins = merge(wins, 'h-wins', H.winMat, root); stat(H.wins);
    markGlow(H.wins);
    H.orbMat = glowMat(scene, 'h-orb', PAL.staff, 0.6);
    H.orb = MB.CreateSphere('h-orb', { diameter: 1.05, segments: 16 }, scene); H.orb.position.y = 14.4; H.orb.parent = root; H.orb.material = H.orbMat; H.orb.isPickable = false;
    markGlow(H.orb);
    // 톱니바퀴 셋 — 밝기에 따라 빨리
    H.gears = [];
    const gearDefs = [[-4.9, 6.2, 0, 'x', 1], [4.9, 6.6, 0, 'x', -1], [0, 4.6, 4.9, 'z', 1]];
    gearDefs.forEach(([gx, gy, gz, ax, dir], k) => {
      const node = new B.TransformNode('gear' + k, scene); node.parent = root; node.position.set(gx, gy, gz);
      const inner = new B.TransformNode('gi' + k, scene); inner.parent = node;
      if (ax === 'x') node.rotation.z = HALF; else node.rotation.x = HALF;
      const g = merge(makeGear(scene, k === 2 ? 1.7 : 2.25, k === 2 ? 12 : 16, 0.45), 'gear' + k, mGold, inner); g.isPickable = false;
      I.sg.addShadowCaster(g);
      H.gears.push({ node: inner, dir: dir * (k === 2 ? 1.3 : 1) });
    });
    // 소용돌이 레일 두 줄
    H.helix = [];
    const mRail = mat(scene, 'h-rail', '#F7F2EA', { spec: 0.35, power: 60 });
    const helixParts = [];
    for (let h = 0; h < 2; h++) {
      const path = [];
      for (let j = 0; j <= 120; j++) { const t = j / 120; const a = t * 2.4 * TAU + h * Math.PI; path.push(new V3(Math.cos(a) * 4.05, 1.9 + t * 7.4, Math.sin(a) * 4.05)); }
      H.helix.push(path);
      helixParts.push(MB.CreateTube('hx', { path, radius: 0.09, tessellation: 6 }, scene));
      for (let j = 0; j <= 120; j += 20) { const p = path[j]; helixParts.push(beam(scene, new V3(p.x * 0.66, p.y, p.z * 0.66), p, 0.07, 5)); }
    }
    const hx = merge(helixParts, 'h-helix', mRail, root); stat(hx);
    // 빛 알갱이
    H.grainMat = glowMat(scene, 'h-grain', '#BFEFFF', 1.0);
    H.grain = MB.CreateSphere('h-grain', { diameter: 0.3, segments: 6 }, scene);
    H.grain.parent = root; H.grain.material = H.grainMat; H.grain.isPickable = false; H.grain.alwaysSelectAsActiveMesh = true;
    H.grainMax = 96; H.grainBuf = new Float32Array(H.grainMax * 16);
    H.grain.thinInstanceSetBuffer('matrix', H.grainBuf, 16, false);
    markGlow(H.grain);
    H.level = 0; H.shown = 0; H.pulse = 0; H.speedBoost = 0; H.phase = 0;
    // 물결 고리(첫 음·밝아짐)
    H.waveMat = glowMat(scene, 'h-wave', PAL.staff, 0.9); H.waveMat.alpha = 0;
    H.wave = MB.CreateTorus('h-wave', { diameter: 8, thickness: 0.12, tessellation: 64 }, scene);
    H.wave.position.y = 9.4; H.wave.parent = root; H.wave.material = H.waveMat; H.wave.setEnabled(false); H.wave.isPickable = false;
    markGlow(H.wave);

    // 분수 — 하모니아 계단 앞
    const f = L.fountain;
    const fp = [];
    const basin = MB.CreateTorus('basin', { diameter: 6.8, thickness: 0.55, tessellation: 48 }, scene); basin.position.set(f[0], 0.3, f[1]); fp.push(basin);
    const floor = MB.CreateCylinder('bfl', { diameter: 6.7, height: 0.25, tessellation: 48 }, scene); floor.position.set(f[0], 0.12, f[1]); fp.push(floor);
    const col = MB.CreateCylinder('fcol', { diameter: 0.7, height: 1.5, tessellation: 16 }, scene); col.position.set(f[0], 0.75, f[1]); fp.push(col);
    const bowl = MB.CreateCylinder('fbowl', { diameterTop: 2.4, diameterBottom: 0.8, height: 0.42, tessellation: 24 }, scene); bowl.position.set(f[0], 1.55, f[1]); fp.push(bowl);
    const col2 = MB.CreateCylinder('fcol2', { diameter: 0.34, height: 0.8, tessellation: 12 }, scene); col2.position.set(f[0], 2.1, f[1]); fp.push(col2);
    const ftop = MB.CreateSphere('ftop', { diameter: 0.5, segments: 10 }, scene); ftop.position.set(f[0], 2.5, f[1]); fp.push(ftop);
    const fM = merge(fp, 'fountain', mStone); stat(fM); fM.receiveShadows = true; I.sg.addShadowCaster(fM);
    const fw = MB.CreateCylinder('fwater', { diameter: 6.3, height: 0.04, tessellation: 48 }, scene); fw.position.set(f[0], 0.44, f[1]);
    fw.material = waterMat(scene, 'f-water', { deep: '#3F8D97', shallow: '#3F8D97', scale: 3, sparkle: 0.5 }); I.waterMats.push(fw.material); stat(fw);
    const fw2 = MB.CreateCylinder('fwater2', { diameter: 2.15, height: 0.04, tessellation: 24 }, scene); fw2.position.set(f[0], 1.74, f[1]);
    fw2.material = mat(scene, 'f-water2', '#5FAFB5', { spec: 0.8, power: 90 }); stat(fw2);
    const ps = new B.ParticleSystem('fountain', 420, scene);
    ps.particleTexture = I.dotTex; ps.emitter = new V3(f[0], 2.55, f[1]);
    ps.minEmitBox = new V3(-0.05, 0, -0.05); ps.maxEmitBox = new V3(0.05, 0, 0.05);
    ps.direction1 = new V3(-0.9, 4.2, -0.9); ps.direction2 = new V3(0.9, 5.2, 0.9);
    ps.minEmitPower = 0.85; ps.maxEmitPower = 1.05; ps.gravity = new V3(0, -9.8, 0);
    ps.minLifeTime = 0.9; ps.maxLifeTime = 1.15; ps.minSize = 0.09; ps.maxSize = 0.2; ps.emitRate = 260;
    ps.color1 = new C4(0.85, 0.96, 1.0, 0.75); ps.color2 = new C4(0.70, 0.90, 1.0, 0.55); ps.colorDead = new C4(0.7, 0.9, 1.0, 0);
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; ps.updateSpeed = 0.016;
    ps.start();
    H.fountainPS = ps;

    // 점검대 (하모니아 동쪽, 의자는 바깥쪽)
    H.console = buildConsole(I, 'harmonia', 10.4, 3.4, 0.98, -0.2);
    I.obstacles.push({ x: L.harm[0], z: L.harm[1], rx: 7.7, rz: 7.7 });
    I.obstacles.push({ x: 0, z: -2.6, rx: 2.8, rz: 1.6 });
    I.obstacles.push({ x: f[0], z: f[1], rx: 3.75, rz: 3.75 });
    H.top = new V3(L.harm[0], 14.4, L.harm[1]);
    I.H = H;
    return H;
  }
  function harmoniaSetLevel(I, level) {
    const H = I.H;
    H.level = clamp(level, 0, 1);
  }

  /* 오선지 빛줄기 — 평행한 빛줄 5개 [L432]. 기계에서 하모니아로 */
  function cubic(p0, p1, p2, p3, t, out) {
    const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    out.set(p0.x * a + p1.x * b + p2.x * c + p3.x * d, p0.y * a + p1.y * b + p2.y * c + p3.y * d, p0.z * a + p1.z * b + p2.z * c + p3.z * d);
    return out;
  }
  function buildStaff(I, name, from, to, lift, spacing) {
    const scene = I.scene;
    const dir = to.subtract(from); dir.y = 0;
    const p1 = from.add(new V3(0, lift, 0)).addInPlace(dir.scale(0.18));
    const p2 = to.add(new V3(0, lift * 0.9, 0)).subtractInPlace(dir.scale(0.12));
    const ctrl = [from.clone(), p1, p2, to.clone()];
    const samples = 72, center = [];
    for (let j = 0; j <= samples; j++) center.push(cubic(ctrl[0], ctrl[1], ctrl[2], ctrl[3], j / samples, new V3()));
    const side = V3.Cross(dir.normalize(), _up).normalize();
    const lines = [];
    const tubes = [];
    for (let k = 0; k < 5; k++) {
      const off = (k - 2) * spacing, path = [];
      for (let j = 0; j <= samples; j++) {
        const a = center[Math.max(0, j - 1)], b = center[Math.min(samples, j + 1)];
        const t = b.subtract(a).normalize();
        const nrm = V3.Cross(side, t).normalize(); if (nrm.y < 0) nrm.scaleInPlace(-1);
        const fade = Math.sin(j / samples * Math.PI);
        path.push(center[j].add(nrm.scale(off * (0.35 + 0.65 * fade))));
      }
      lines.push(path);
      tubes.push(MB.CreateTube('st', { path, radius: 0.045, tessellation: 5 }, scene));
    }
    const m = new B.StandardMaterial(name, scene);
    m.diffuseColor = C3.Black(); m.specularColor = C3.Black(); m.emissiveColor = hex(PAL.staff);
    m.disableLighting = true; m.alpha = 0.3; m.alphaMode = B.Constants.ALPHA_ADD; m.backFaceCulling = false;
    const mesh = merge(tubes, name, m); mesh.isPickable = false;
    markGlow(mesh, 0.22);
    return { mesh, mat: m, ctrl, center, lines };
  }

  /* ═════════════════════════════ 6. 전광판 ═════════════════════════════
     "도트 매트릭스라는 작은 LED 조명들" [L171]. DL.Dot.draw 로 글자를 찍고 한 칸씩 왼쪽으로 흐른다. */
  const SIGN_COLS = 64, SIGN_ROWS = 16, SIGN_DOT = 16;
  let _measure = null;
  function signStrip(text) {
    if (!_measure) _measure = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    _measure.font = `${SIGN_ROWS - 1}px ${FONT_DISPLAY}`;
    let cols = Math.max(8, Math.ceil(_measure.measureText(text).width * 1.04) + 2);
    if (DL.Dot && typeof DL.Dot.measure === 'function') { try { const m = DL.Dot.measure(text, SIGN_ROWS); if (m > 0) cols = m + 2; } catch (e) { /* 추정값 그대로 */ } }
    const cv = document.createElement('canvas'); cv.width = cols * SIGN_DOT; cv.height = SIGN_ROWS * SIGN_DOT;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    let drawn = false;
    if (DL.Dot && typeof DL.Dot.draw === 'function') {
      try {
        DL.Dot.draw(ctx, text, { x: 0, y: 0, w: cv.width, h: cv.height, cols, rows: SIGN_ROWS, on: PAL.bulb, off: 'rgba(0,0,0,0)', offsetX: 0 });
        drawn = true;
      } catch (e) { drawn = false; }
    }
    if (!drawn) fallbackDots(ctx, text, cols);
    return { cv, cols, text };
  }
  function fallbackDots(ctx, text, cols) {
    // DL.Dot 이 없을 때만 쓰는 대체 그리기: 작은 캔버스에 글자를 찍어 점으로 옮긴다
    const small = document.createElement('canvas'); small.width = cols; small.height = SIGN_ROWS;
    const s = small.getContext('2d', { willReadFrequently: true });
    s.fillStyle = '#fff'; s.font = `${SIGN_ROWS - 2}px ${FONT_DISPLAY}`; s.textBaseline = 'middle';
    s.fillText(text, 1, SIGN_ROWS / 2 + 1);
    const data = s.getImageData(0, 0, cols, SIGN_ROWS).data;
    ctx.fillStyle = PAL.bulb;
    for (let y = 0; y < SIGN_ROWS; y++) for (let x = 0; x < cols; x++) {
      if (data[(y * cols + x) * 4 + 3] > 100) { ctx.beginPath(); ctx.arc(x * SIGN_DOT + SIGN_DOT / 2, y * SIGN_DOT + SIGN_DOT / 2, SIGN_DOT * 0.36, 0, TAU); ctx.fill(); }
    }
  }
  function buildSign(I) {
    const scene = I.scene, S = {};
    const [x, z] = L.sign;
    const yaw = yawOf(L.spawn[0] - x, L.spawn[1] - z);
    const root = new B.TransformNode('sign', scene); root.position.set(x, 0, z); root.rotation.y = yaw;
    // 웹툰 원문 '전광판에 도트 알람' · 영상 15:31 '모든 구역 소식' — 도트 판은 그대로, 틀 · 기둥만 다시 빚음(기획/28 B 2차):
    //   둥근 남색 틀 + 금빛 안쪽 테 · 모서리 볼트 · 위 아치 머리(산호) 위 흐르는 꼬마전구 · 줄무늬 감은 기둥 · 둥근 받침 · 금빛 꼭지
    const SY = 3.95;
    const K = shapeKit(I, 'sign-stand'), Lk = shapeKit(I, 'sign-lit'), Lk2 = shapeKit(I, 'sign-lit2');
    for (const sx of [-1, 1]) {
      const px = sx * 3.3;
      K.cyl(1.0, 1.1, 0.28, px, 0.14, 0, PAL.stone, { tess: 18 });
      K.cyl(0.74, 0.84, 0.24, px, 0.4, 0, PAL.navy, { tess: 18 });
      K.cyl(0.36, 0.4, SY + 0.6, px, (SY + 0.6) / 2 + 0.4, 0, PAL.leg, { tess: 16 });
      for (let k = 0; k < 6; k++) K.cyl(0.43, 0.43, 0.16, px, 0.9 + k * 0.42, 0, k % 2 ? '#FFF6EA' : PAL.coral, { tess: 16, bevel: 0.03 });
      K.sph(0.5, px, SY + 1.62, 0, PAL.gold); K.cyl(0.26, 0.34, 0.14, px, SY + 1.38, 0, PAL.gold, { tess: 14 });
      around(6, 0.43, (dx, dz) => K.dots([[px + dx, 0.3, dz]], 0.08, PAL.gold));
    }
    // 틀 · 안쪽 금테 · 볼트
    const frame = MB.CreateBox('sign-frame', { width: 7.0, height: 2.05, depth: 0.38 }, scene);   // 고르기(클릭)용 · 그리지 않음
    frame.position.set(0, SY, 0); frame.parent = root; frame.isVisible = false; frame.isPickable = true;
    stat(frame); frame.metadata = { hs: 'sign' };
    K.box(7.1, 2.15, 0.36, 0, SY, 0, '#232B4A', { r: 0.12 });   // 앞뒤 도트 판(z = ±0.2)보다 조금 얇게(겹쳐 깜빡이지 않게)
    for (const zz of [0.2, -0.2]) {
      K.box(6.84, 0.07, 0.05, 0, SY + 0.9, zz, PAL.gold, { r: 0.02 }); K.box(6.84, 0.07, 0.05, 0, SY - 0.9, zz, PAL.gold, { r: 0.02 });
      K.box(0.07, 1.86, 0.05, 3.4, SY, zz, PAL.gold, { r: 0.02 }); K.box(0.07, 1.86, 0.05, -3.4, SY, zz, PAL.gold, { r: 0.02 });
      K.dots([[3.32, SY + 0.82, zz * 1.1], [-3.32, SY + 0.82, zz * 1.1], [3.32, SY - 0.82, zz * 1.1], [-3.32, SY - 0.82, zz * 1.1]], 0.1, PAL.gold);
    }
    // 위 아치 머리 + 흐르는 꼬마전구(두 묶음이 번갈아 밝아짐)
    const archP = [];
    for (let k = 0; k <= 24; k++) { const u = k / 24 * 2 - 1; archP.push([u * 3.55, SY + 1.12 + (1 - u * u) * 0.55, 0]); }
    K.tube(archP, 0.2, PAL.coral, 12);
    K.box(7.3, 0.2, 0.5, 0, SY + 1.12, 0, PAL.coral, { r: 0.08 });
    for (let k = 0; k <= 16; k++) { const u = k / 16 * 2 - 1, y = SY + 1.12 + (1 - u * u) * 0.55; for (const zz of [0.2, -0.2]) (k % 2 ? Lk2 : Lk).sph(0.17, u * 3.55, y + 0.02, zz, '#FFE9B8'); }
    for (let k = 0; k <= 14; k++) { const u = k / 14 * 2 - 1; for (const zz of [0.22, -0.22]) (k % 2 ? Lk : Lk2).sph(0.12, u * 3.38, SY - 1.17, zz, '#FFD58A'); }
    toyDone(I, K, null, root, true).body.name = 'sign-frame-art';
    const bulbA = Lk.done(root, glowMat(scene, 'sign-bulb-a', '#FFE2A0', 0.9)), bulbB = Lk2.done(root, glowMat(scene, 'sign-bulb-b', '#FFE2A0', 0.9));
    for (const bm of [bulbA, bulbB]) { freezeUnder(bm); markGlow(bm, 0.55); }
    const ea = bulbA.material.emissiveColor, eb = bulbB.material.emissiveColor;
    I.toyAnim.push(t => { const k = 0.5 + 0.5 * Math.sin(t * 3.2); ea.set(1.0 * (0.25 + 0.75 * k), 0.85 * (0.25 + 0.75 * k), 0.55 * (0.25 + 0.75 * k)); eb.set(1.0 * (1 - 0.75 * k), 0.85 * (1 - 0.75 * k), 0.55 * (1 - 0.75 * k)); });   // 극장 간판처럼 전구가 번갈아 흐른다
    // 판 앞면 (local +z = 스폰 쪽)
    S.tex = makeDT(scene, 'sign-tex', SIGN_COLS * SIGN_DOT, SIGN_ROWS * SIGN_DOT, true);
    S.tex.anisotropicFilteringLevel = 8;
    S.ctx = S.tex.getContext();
    const fm = new B.StandardMaterial('sign-face', scene);
    fm.diffuseColor = C3.Black(); fm.specularColor = C3.Black(); fm.emissiveTexture = S.tex; fm.disableLighting = true;
    for (const [z, ry] of [[0.2, Math.PI], [-0.2, 0]]) {
      const face = MB.CreatePlane('sign-face', { width: 6.6, height: 1.65 }, scene);
      face.position.set(0, SY, z); face.rotation.y = ry; face.parent = root;
      face.material = fm; stat(face); face.metadata = { hs: 'sign' };
    }
    // 꺼진 LED 바탕(한 번만 그림)
    S.bg = document.createElement('canvas'); S.bg.width = SIGN_COLS * SIGN_DOT; S.bg.height = SIGN_ROWS * SIGN_DOT;
    const b = S.bg.getContext('2d', { willReadFrequently: true });
    b.fillStyle = PAL.night; b.fillRect(0, 0, S.bg.width, S.bg.height);
    b.fillStyle = 'rgba(255,194,75,.10)';
    for (let yy = 0; yy < SIGN_ROWS; yy++) for (let xx = 0; xx < SIGN_COLS; xx++) { b.beginPath(); b.arc(xx * SIGN_DOT + 8, yy * SIGN_DOT + 8, 5.6, 0, TAU); b.fill(); }
    S.ctx.drawImage(S.bg, 0, 0); S.tex.update(true);
    S.queue = []; S.base = ['도로랜드 가상의 섬']; S.baseIdx = 0; S.cur = null; S.pos = 0; S.acc = 0; S.flashT = 0; S.dirty = true;
    for (const sx of [-1, 1]) { const p = rotY(sx * 3.3, 0, yaw); I.obstacles.push({ x: x + p[0], z: z + p[1], rx: 0.55, rz: 0.55 }); }
    S.y = SY;
    S.front = rotY(0, 1, yaw);
    S.x = x; S.z = z;
    I.S = S;
    return S;
  }
  function signNext(S) {
    let item = S.queue.shift(), isBase = false;
    if (!item) { item = { text: S.base[S.baseIdx % S.base.length], flash: false }; S.baseIdx++; isBase = true; }
    S.cur = signStrip(item.text);
    S.cur.isBase = isBase;
    S.pos = S.first ? 0 : SIGN_COLS - 6;          // 처음 글은 이미 들어와 있게
    S.first = true; S.flashT = item.flash ? 1300 : 0; S.dirty = true;
  }
  function signPush(S, text, flash) {
    if (!text) return;
    S.queue.push({ text: String(text), flash: flash !== false });
    if (S.queue.length > 6) S.queue.shift();
    if (flash !== false && S.cur && S.cur.isBase) signNext(S);
  }
  function signTick(S, dt) {
    if (!S.cur) signNext(S);
    S.acc += dt;
    let moved = false;
    const stepMs = 62;
    while (S.acc >= stepMs) { S.acc -= stepMs; S.pos++; moved = true; }
    if (S.pos > SIGN_COLS + S.cur.cols + 6) { signNext(S); moved = true; }
    let alpha = 1;
    if (S.flashT > 0) { S.flashT -= dt; alpha = (Math.floor(S.flashT / 160) % 2) ? 0.25 : 1; moved = true; }
    if (!moved && !S.dirty) return;
    S.dirty = false;
    const c = S.ctx;
    c.globalAlpha = 1; c.drawImage(S.bg, 0, 0);
    c.globalAlpha = alpha;
    c.drawImage(S.cur.cv, (SIGN_COLS - S.pos) * SIGN_DOT, 0);
    c.globalAlpha = 1;
    S.tex.update(true);
  }

  /* ═════════════════════════════ 7. 사파리 ═════════════════════════════
     "키 큰 나무들", "맑은 시냇물" [L64] — 관람차 3단계가 끝나면 나무가 자라고 문이 열린다 */
  function buildSafari(I) {
    const scene = I.scene, SF = {};
    const [cx, cz] = L.safari, rx = L.safariRx, rz = L.safariRz, gap = 0.2;
    SF.cx = cx; SF.cz = cz;
    const floor = MB.CreateDisc('sf-floor', { radius: 1, tessellation: 72 }, scene);
    floor.rotation.x = HALF; floor.scaling.set(rx - 0.2, rz - 0.2, 1); floor.position.set(cx, 0.03, cz);
    SF.floorMat = mat(scene, 'sf-floor', '#BDB27B', { spec: 0, zOffset: -1, tex: I.grassTex });
    floor.material = SF.floorMat; floor.receiveShadows = true; floor.isPickable = true; floor.metadata = { walk: true };
    I.walkables.push(floor);
    // 울타리
    const mWood = mat(scene, 'sf-wood', PAL.wood, { spec: 0.05 });
    const post = MB.CreateCylinder('sf-post', { diameter: 0.2, height: 1.3, tessellation: 6 }, scene);
    post.material = mWood; post.isPickable = false;
    const nPosts = 60, pm = new Float32Array(nPosts * 16);
    SF.posts = [];
    for (let k = 0; k < nPosts; k++) {
      const a = gap + (TAU - 2 * gap) * k / (nPosts - 1);
      const px = cx + rx * Math.cos(a), pz = cz + rz * Math.sin(a);
      composeTo(pm, k, 1, 1, 1, 0, 0, 0, px, 0.65, pz); SF.posts.push([px, pz]);
    }
    setThin(post, pm); post.freezeWorldMatrix(); I.sg.addShadowCaster(post);
    const railParts = [];
    for (const y of [0.55, 1.05]) {
      const path = [];
      for (let k = 0; k <= 90; k++) { const a = gap + (TAU - 2 * gap) * k / 90; path.push(new V3(cx + rx * Math.cos(a), y, cz + rz * Math.sin(a))); }
      railParts.push(MB.CreateTube('sf-rail', { path, radius: 0.06, tessellation: 5 }, scene));
    }
    stat(merge(railParts, 'sf-rails', mWood));
    // 문 기둥 · 아치 · 문짝
    const gx = cx + rx * Math.cos(gap), gzA = cz - rz * Math.sin(gap), gzB = cz + rz * Math.sin(gap);
    const gp = [];
    for (const gz of [gzA, gzB]) { const p = MB.CreateCylinder('gpost', { diameter: 0.42, height: 3.6, tessellation: 10 }, scene); p.position.set(gx, 1.8, gz); gp.push(p); }
    const board = MB.CreateBox('gboard', { width: 0.26, height: 0.95, depth: gzB - gzA + 0.9 }, scene); board.position.set(gx, 3.45, cz); gp.push(board);
    const gate = merge(gp, 'sf-gate', mat(scene, 'sf-gate', PAL.woodDark, { spec: 0.05 })); stat(gate); I.sg.addShadowCaster(gate);
    gate.metadata = { hs: 'safari-gate' };
    const gtex = textTex(scene, 'sf-text', 512, 128, (c, w, h) => {
      c.fillStyle = '#F5EEE3'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#5E7F3E'; c.font = `78px ${FONT_DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('사파리', w / 2, h / 2 + 4);
    });
    const gface = MB.CreatePlane('sf-gface', { width: (gzB - gzA) + 0.6, height: 0.8 }, scene);
    gface.position.set(gx + 0.14, 3.45, cz); gface.rotation.y = -HALF;
    gface.material = mat(scene, 'sf-gface', '#FFFFFF', { tex: gtex, spec: 0 }); stat(gface);
    gface.metadata = { hs: 'safari-gate' };
    SF.doors = [];
    const half = (gzB - gzA) / 2;
    for (const [gz, dir] of [[gzA, 1], [gzB, -1]]) {
      const pv = new B.TransformNode('door', scene); pv.position.set(gx, 0, gz);
      const dp = [];
      for (const y of [0.45, 1.25]) { const r = MB.CreateBox('dr', { width: 0.1, height: 0.16, depth: half - 0.1 }, scene); r.position.set(0, y, dir * half / 2); dp.push(r); }
      for (let k = 0; k < 4; k++) { const s = MB.CreateBox('ds', { width: 0.08, height: 1.15, depth: 0.12 }, scene); s.position.set(0, 0.85, dir * (0.25 + k * (half - 0.4) / 3)); dp.push(s); }
      const d = merge(dp, 'door', mWood, pv); d.metadata = { hs: 'safari-gate' };
      SF.doors.push({ pv, dir });
    }
    SF.gateX = gx; SF.gateZ = cz; SF.open = 0;
    // 나무 (자라기 전엔 작고 마른 색)
    const r = rng(41);
    SF.trees = [];
    while (SF.trees.length < 10) {
      const a = r() * TAU, d = Math.sqrt(r()) * 0.78;
      const tx = cx + Math.cos(a) * rx * d, tz = cz + Math.sin(a) * rz * d;
      if (Math.abs(tx - (cx + 1)) < 2.4) continue;                 // 시냇물 비켜서
      if (SF.trees.some(t => Math.hypot(t[0] - tx, t[1] - tz) < 3.3)) continue;
      SF.trees.push([tx, tz, 0.85 + r() * 0.45, r() * TAU]);
    }
    SF.trunk = MB.CreateCylinder('sf-trunk', { diameterTop: 0.32, diameterBottom: 0.5, height: 2.8, tessellation: 7 }, scene);
    SF.trunk.material = mat(scene, 'sf-trunk', '#8A6A4E', { spec: 0 });
    // 나무 머리: 공 하나 → 납작한 잎 덩어리 넷(사바나 나무처럼 넓게 퍼짐, 기획/28 B 2차). 말랐다 → 초록은 safariGrow 가 재질 색으로
    const lobes = [[0, 0.1, 0, 1.45], [1.15, -0.15, 0.35, 1.0], [-1.05, -0.1, 0.5, 1.05], [0.1, -0.2, -1.1, 0.95]].map(([lx, ly, lz, r]) => {
      const m = MB.CreateIcoSphere('k', { radius: r, subdivisions: 1, flat: true }, scene); m.scaling.y = 0.62; m.position.set(lx, ly, lz); return m;
    });
    SF.crown = B.Mesh.MergeMeshes(lobes, true, true); SF.crown.name = 'sf-crown';
    SF.crownMat = mat(scene, 'sf-crown', '#B3A764', { spec: 0.02 });
    SF.crown.material = SF.crownMat;
    for (const m of [SF.trunk, SF.crown]) { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; I.sg.addShadowCaster(m); }
    SF.trunkBuf = new Float32Array(10 * 16); SF.crownBuf = new Float32Array(10 * 16);
    SF.trunk.thinInstanceSetBuffer('matrix', SF.trunkBuf, 16, false);
    SF.crown.thinInstanceSetBuffer('matrix', SF.crownBuf, 16, false);
    SF.grow = -1;
    safariGrow(SF, 0);
    // 시냇물
    const brook = [];
    for (let k = 0; k <= 30; k++) { const t = k / 30; brook.push([cx + 1 + Math.sin(t * 5.2) * 1.4, cz + rz * 0.86 - t * rz * 1.72]); }
    const bpts = smoothPath(brook, 0.6);
    const water = ribbonStrip(scene, bpts, 1.7, 0.06, 2, 'sf-brook');
    SF.brookMat = waterMat(scene, 'sf-brook', { deep: '#6D8F8A', shallow: '#6D8F8A', scale: 2.4, sparkle: 0.0, zOffset: -3 });
    water.material = SF.brookMat; I.waterMats.push(SF.brookMat); stat(water);
    // 바위 몇 개
    const rocks = [];
    for (let k = 0; k < 7; k++) { const a = r() * TAU, d = 0.4 + r() * 0.45; const rk = MB.CreateIcoSphere('rk', { radius: 0.35 + r() * 0.45, subdivisions: 1, flat: true }, scene); rk.scaling.y = 0.6; rk.position.set(cx + Math.cos(a) * rx * d, 0.12, cz + Math.sin(a) * rz * d); rocks.push(rk); }
    stat(merge(rocks, 'sf-rocks', mat(scene, 'rock', '#B9AE9C', { spec: 0.03 })));
    // 동물 (4단계에서만): 사슴 · 토끼 · 판다 — 원문 사파리 동물 [L80~148]
    SF.animals = buildAnimals(I, cx, cz);
    SF.animals.forEach(a => a.node.setEnabled(false));
    // 관람차 → 나무로 가는 물방울 줄기
    SF.dropMat = glowMat(scene, 'drop', '#CFF6FF', 1.0);
    SF.drop = MB.CreateSphere('drop', { diameter: 0.2, segments: 6 }, scene);
    SF.drop.material = SF.dropMat; SF.drop.isPickable = false; SF.drop.alwaysSelectAsActiveMesh = true;
    SF.dropN = 3 * 44; SF.dropBuf = new Float32Array(SF.dropN * 16);
    SF.drop.thinInstanceSetBuffer('matrix', SF.dropBuf, 16, false);
    SF.drop.setEnabled(false);
    markGlow(SF.drop);
    const hubW = wheelLocal(0, -1.7);
    const from = new V3(hubW[0], WHEEL.hubY, hubW[1]);
    SF.streams = [0, 3, 7].map(k => {
      const t = SF.trees[k]; const to = new V3(t[0], 4.2, t[1]);
      const mid = from.add(to).scale(0.5);
      return [from, from.add(new V3(0, 12, 0)).addInPlace(to.subtract(from).scale(0.15)), mid.add(new V3(0, 16, 0)), to];
    });
    SF.water = 0; SF.t = 0;
    SF.jetMat = glowMat(scene, 'jet', '#BFEFFF', 0.7); SF.jetMat.alpha = 0; SF.jetMat.alphaMode = B.Constants.ALPHA_ADD;
    const jets = SF.streams.map(c => { const path = []; for (let j = 0; j <= 48; j++) path.push(cubic(c[0], c[1], c[2], c[3], j / 48, new V3())); return MB.CreateTube('jet', { path, radius: 0.07, tessellation: 5 }, scene); });
    SF.jet = merge(jets, 'jets', SF.jetMat); SF.jet.isPickable = false; SF.jet.setEnabled(false);
    markGlow(SF.jet, 0.5);
    // 문이 닫혀 있을 땐 사파리 전체가 막힘
    SF.closedObstacle = { x: cx, z: cz, rx: rx + 0.6, rz: rz + 0.6 };
    I.obstacles.push(SF.closedObstacle);
    SF.fenceObstacles = SF.posts.map(p => ({ x: p[0], z: p[1], rx: 0.45, rz: 0.45, fence: true }));
    I.SF = SF;
    return SF;
  }
  function safariGrow(SF, g) {
    if (Math.abs(g - SF.grow) < 1e-4) return;
    SF.grow = g;
    SF.trees.forEach((t, k) => {
      const s = lerp(0.42, 1.0, g) * t[2];
      const hs = lerp(0.7, 1.15, g) * t[2];
      composeTo(SF.trunkBuf, k, s, hs, s, 0, t[3], 0, t[0], 1.4 * hs, t[1]);
      composeTo(SF.crownBuf, k, s * 1.05, s * lerp(0.8, 1.15, g), s * 1.05, 0, t[3], 0, t[0], 2.8 * hs + 1.2 * s, t[1]);
    });
    SF.trunk.thinInstanceBufferUpdated('matrix'); SF.crown.thinInstanceBufferUpdated('matrix');
    const dry = hex('#B3A764'), green = hex('#5FA756');
    C3.LerpToRef(dry, green, g, SF.crownMat.diffuseColor);
    SF.crownMat.emissiveColor.set(0.04 * g, 0.1 * g, 0.03 * g);
    C3.LerpToRef(hex('#BDB27B'), hex('#86B862'), g, SF.floorMat.diffuseColor);
  }
  function buildAnimals(I, cx, cz) {
    const scene = I.scene;
    const out = [];
    const mk = (name, x, z, yaw, build) => { const node = new B.TransformNode(name, scene); node.position.set(x, 0, z); node.rotation.y = yaw; build(node); out.push({ node, name, x, z, ph: out.length * 1.7 }); };
    mk('deer', cx - 4, cz + 4, 0.8, node => {
      const tan = [], cream = [];
      const body = MB.CreateCapsule('db', { radius: 0.36, height: 1.45, tessellation: 12 }, scene); body.rotation.x = HALF; body.position.y = 1.05; tan.push(body);
      const neck = MB.CreateCylinder('dn', { diameterTop: 0.2, diameterBottom: 0.3, height: 0.8, tessellation: 8 }, scene); neck.position.set(0, 1.45, 0.55); neck.rotation.x = 0.45; tan.push(neck);
      const head = MB.CreateSphere('dh', { diameterX: 0.36, diameterY: 0.34, diameterZ: 0.55, segments: 10 }, scene); head.position.set(0, 1.85, 0.78); tan.push(head);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = MB.CreateCylinder('dl', { diameter: 0.11, height: 0.85, tessellation: 6 }, scene); l.position.set(sx * 0.2, 0.43, sz * 0.48); tan.push(l); }
      for (const sx of [-1, 1]) { const ear = MB.CreateSphere('de', { diameterX: 0.1, diameterY: 0.24, diameterZ: 0.06, segments: 6 }, scene); ear.position.set(sx * 0.17, 2.02, 0.68); tan.push(ear);
        const an = MB.CreateCylinder('da', { diameter: 0.05, height: 0.36, tessellation: 5 }, scene); an.position.set(sx * 0.1, 2.12, 0.74); an.rotation.z = -sx * 0.4; cream.push(an); }
      const tail = MB.CreateSphere('dt', { diameter: 0.18, segments: 6 }, scene); tail.position.set(0, 1.15, -0.78); cream.push(tail);
      const m1 = merge(tan, 'deer', mat(scene, 'deer', '#C99B6B', { spec: 0.05 }), node); I.sg.addShadowCaster(m1); m1.isPickable = false;
      merge(cream, 'deer2', mat(scene, 'deer2', '#F4ECDD', { spec: 0.05 }), node).isPickable = false;
    });
    mk('rabbit', cx + 4.2, cz - 5, -0.6, node => {
      const w = [];
      const body = MB.CreateSphere('rb', { diameterX: 0.55, diameterY: 0.5, diameterZ: 0.7, segments: 10 }, scene); body.position.y = 0.3; w.push(body);
      const head = MB.CreateSphere('rh', { diameter: 0.38, segments: 10 }, scene); head.position.set(0, 0.6, 0.28); w.push(head);
      for (const sx of [-1, 1]) { const e = MB.CreateCapsule('re', { radius: 0.06, height: 0.42, tessellation: 6 }, scene); e.position.set(sx * 0.08, 0.92, 0.24); e.rotation.z = sx * 0.15; w.push(e); }
      const m1 = merge(w, 'rabbit', mat(scene, 'rabbit', '#F6F1EA', { spec: 0.05 }), node); I.sg.addShadowCaster(m1); m1.isPickable = false;
    });
    mk('panda', cx - 3.5, cz - 6.5, 2.4, node => {
      const w = [], k = [];
      const body = MB.CreateSphere('pb', { diameterX: 1.05, diameterY: 0.95, diameterZ: 1.2, segments: 12 }, scene); body.position.y = 0.62; w.push(body);
      const head = MB.CreateSphere('ph', { diameter: 0.72, segments: 12 }, scene); head.position.set(0, 1.25, 0.42); w.push(head);
      for (const sx of [-1, 1]) {
        const ear = MB.CreateSphere('pe', { diameter: 0.22, segments: 8 }, scene); ear.position.set(sx * 0.25, 1.56, 0.38); k.push(ear);
        const eye = MB.CreateSphere('py', { diameterX: 0.14, diameterY: 0.18, diameterZ: 0.08, segments: 6 }, scene); eye.position.set(sx * 0.13, 1.3, 0.76); k.push(eye);
        for (const sz of [-1, 1]) { const leg = MB.CreateCapsule('pl', { radius: 0.16, height: 0.55, tessellation: 8 }, scene); leg.position.set(sx * 0.3, 0.26, sz * 0.32); k.push(leg); }
      }
      const m1 = merge(w, 'panda', mat(scene, 'panda', '#F7F4EE', { spec: 0.05 }), node); I.sg.addShadowCaster(m1); m1.isPickable = false;
      merge(k, 'panda2', mat(scene, 'panda2', '#2C2C33', { spec: 0.05 }), node).isPickable = false;
    });
    return out;
  }

  /* ═════════════════════════════ 8. 장식 ═════════════════════════════ */
  function buildBigTree(I) {
    const scene = I.scene, T = {};
    const [x, z] = L.tree;
    const root = new B.TransformNode('bigtree', scene); root.position.set(x, 0, z);
    const bark = [];
    const trunk = MB.CreateCylinder('tt', { diameterTop: 0.75, diameterBottom: 1.3, height: 5.4, tessellation: 10 }, scene); trunk.position.y = 2.7; bark.push(trunk);
    bark.push(beam(scene, new V3(0, 3.9, 0), new V3(1.8, 6.4, 0.6), 0.45, 7));
    bark.push(beam(scene, new V3(0, 4.2, 0), new V3(-1.6, 6.6, -0.8), 0.42, 7));
    bark.push(beam(scene, new V3(0, 4.6, 0), new V3(-0.3, 7.0, 1.6), 0.38, 7));
    const barkM = merge(bark, 'bt-bark', mat(scene, 'bark', '#86654A', { spec: 0 }), root); stat(barkM); I.sg.addShadowCaster(barkM);
    const crowns = [], r = rng(17);
    const blobs = [[0, 7.9, 0, 3.3], [2.2, 7.0, 0.8, 2.6], [-2.1, 7.2, -0.9, 2.7], [0.2, 9.4, 0.4, 2.4], [-0.4, 7.3, 2.0, 2.4], [0.9, 7.6, -1.9, 2.3]];
    blobs.forEach(([bx, by, bz, br]) => { const c = MB.CreateIcoSphere('tc', { radius: br, subdivisions: 2, flat: true }, scene); c.position.set(bx, by, bz); c.rotation.y = r() * TAU; crowns.push(c); });
    const crownM = merge(crowns, 'bt-crown', mat(scene, 'bt-crown', '#6EAA5C', { spec: 0.02 }), root); stat(crownM); I.sg.addShadowCaster(crownM);
    I.dress.bigTree = { x, z, blobs, clay: [crownM] };   // 잎 덩어리 [x, y, z, 반지름] (뿌리 기준) — 줄기 · 홀로그램 잎 · 화분은 우리 것 그대로
    const pl = [];
    const ring = MB.CreateTorus('planter', { diameter: 4.2, thickness: 0.6, tessellation: 40 }, scene); ring.scaling.y = 0.9; ring.position.y = 0.3; pl.push(ring);
    const soil = MB.CreateCylinder('soil', { diameter: 3.8, height: 0.42, tessellation: 32 }, scene); soil.position.y = 0.2; pl.push(soil);
    stat(merge(pl, 'planter', mat(scene, 'planter', PAL.stone, { spec: 0.03 }), root)).receiveShadows = true;
    // 홀로그램 잎 — 분홍·파랑 [L34]. 아주 조금
    T.holo = [];
    [[PAL.holo, 1], [PAL.holoBlue, -1]].forEach(([col, dir], k) => {
      const node = new B.TransformNode('holo' + k, scene); node.parent = root;
      const leaf = MB.CreateDisc('leaf' + k, { radius: 0.17, tessellation: 4, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      leaf.parent = node; leaf.isPickable = false;
      const m = new B.StandardMaterial('leaf' + k, scene);
      m.diffuseColor = C3.Black(); m.specularColor = C3.Black(); m.emissiveColor = hex(col).scale(0.55);
      m.disableLighting = true; m.alpha = 0.6; m.alphaMode = B.Constants.ALPHA_ADD; m.backFaceCulling = false;
      leaf.material = m;
      markGlow(leaf, 0.2);
      const cnt = 13, buf = new Float32Array(cnt * 16);
      for (let i = 0; i < cnt; i++) {
        const a = i / cnt * TAU + k * 0.24, rr = 3.3 + r() * 0.8, y = 6.4 + r() * 3.2;
        composeTo(buf, i, 1, 1.5, 1, r() * 1.2, a + HALF, r() * 0.8, Math.cos(a) * rr, y, Math.sin(a) * rr);
      }
      setThin(leaf, buf);
      T.holo.push({ node, dir });
    });
    I.obstacles.push({ x, z, rx: 2.4, rz: 2.4 });
    I.T = T;
  }

  /* 회전목마 — 섬 지도 '회전목마' 줄: "노을빛 지붕 아래 목마들이 오르내리는 회전목마. 그 위에 숲을 품은 파란 큐브 세 개가 떠 있고" (챕터 3)
     기획/28 B 2차: 둥근 받침 · 금테 · 도는 마루(가장자리 꼬마전구) · 노을빛 줄무늬 지붕 · 물결 처마 · 처마 전구 · 금빛 기둥 · 갈기 · 안장 달린 목마 · 위에 떠 도는 파란 큐브 셋(속에 작은 숲) */
  function buildCarousel(I) {
    const scene = I.scene, K = {};
    const [x, z] = L.carousel;
    const root = new B.TransformNode('carousel', scene); root.position.set(x, 0, z);
    const S = shapeKit(I, 'car-toy'), Sl = shapeKit(I, 'car-toy-lit');
    S.cyl(10.2, 10.5, 0.5, 0, 0.25, 0, PAL.cream, { tess: 56, bevel: 0.12 });
    S.tor(10.2, 0.24, 0, 0.47, 0, PAL.coral, { tess: 64 });
    S.cyl(10.9, 11.1, 0.18, 0, 0.09, 0, PAL.stone, { tess: 56, bevel: 0.06 });
    // 노을빛 지붕: 줄무늬 원뿔 + 물결 처마 + 처마 전구 + 금빛 꼭지 · 깃발
    S.cyl(11.0, 11.2, 0.3, 0, 4.1, 0, '#E9876F', { tess: 48, bevel: 0.1 });
    around(32, 5.5, (dx, dz, a, k) => S.sph(0.92, dx, 3.86, dz, k % 2 ? '#FFE2B8' : '#F29A84', 1, 0.5, 1));
    around(32, 5.62, (dx, dz) => Sl.sph(0.2, dx, 4.3, dz, '#FFE3A8'), TAU / 64);
    S.cyl(0.6, 0.7, 0.5, 0, 6.75, 0, PAL.gold, { tess: 16 }); S.sph(0.6, 0, 7.15, 0, PAL.gold); S.cyl(0.06, 0.06, 1.1, 0, 7.8, 0, '#5A6380', { tess: 6 });
    toyDone(I, S, Sl, root, true).body.name = 'car-base';
    const stripe = stripeTex(scene, 'car-st', '#F6A58C', '#FFE6C4', 16);
    const stripeM = mat(scene, 'car-stripe', '#FFFFFF', { tex: stripe, spec: 0.12, power: 40 });
    const colm = MB.CreateCylinder('ccol', { diameter: 1.7, height: 3.6, tessellation: 32 }, scene); colm.position.y = 2.3; colm.parent = root; colm.material = stripeM; stat(colm);
    const canopy = MB.CreateCylinder('ccan', { diameterTop: 0.5, diameterBottom: 11.0, height: 2.4, tessellation: 48 }, scene); canopy.position.y = 5.45; canopy.parent = root; canopy.material = stripeM; stat(canopy);
    I.sg.addShadowCaster(canopy);
    const flag = MB.CreatePlane('car-flag', { width: 0.7, height: 0.42, sideOrientation: B.Mesh.DOUBLESIDE }, scene); flag.parent = root; flag.position.set(0.36, 8.15, 0);
    flag.material = mat(scene, 'car-flag', PAL.mint, { twoSided: true }); flag.isPickable = false;
    K.spin = new B.TransformNode('car-spin', scene); K.spin.parent = root;
    // 도는 마루: 둥근 판 · 가장자리 전구 · 기둥 머리 금빛 고리 · 금빛 봉 여섯(목마) — 한 메시
    const D = shapeKit(I, 'car-deck'), Dl = shapeKit(I, 'car-deck-lit');
    D.cyl(9.0, 9.0, 0.22, 0, 0.62, 0, '#FFF4E6', { tess: 48, bevel: 0.08 });
    D.cyl(9.2, 9.2, 0.1, 0, 0.52, 0, PAL.gold, { tess: 48, bevel: 0.04 });
    around(30, 4.5, (dx, dz) => Dl.sph(0.16, dx, 0.66, dz, '#FFE9C0'));
    D.cyl(2.1, 2.1, 0.3, 0, 0.88, 0, PAL.gold, { tess: 24 }); D.cyl(2.1, 2.1, 0.3, 0, 3.95, 0, PAL.gold, { tess: 24 });
    around(6, 3.5, (dx, dz) => { D.cyl(0.09, 0.09, 3.3, dx, 2.25, dz, PAL.gold, { tess: 10 }); for (const y of [1.0, 3.7]) D.tor(0.22, 0.05, dx, y, dz, '#FFF1CF', { tess: 12 }); });
    toyDone(I, D, Dl, K.spin, false);
    // 목마 여섯: 몸 · 목 · 머리(주둥이) · 귀 · 갈기 · 꼬리 · 안장 · 굽힌 다리 · 금빛 굽
    const horseCols = ['#FFFFFF', '#F6B2C5', '#9FDCC6', '#FFD98C', '#9FD2F2', '#C9BAEE'], mane = ['#F6B2C5', '#FFD98C', '#9FD2F2', '#F29A84', '#FFFFFF', '#FFD98C'];
    K.horses = [];
    horseCols.forEach((col, k) => {
      const a = k * TAU / 6;
      const hn = new B.TransformNode('horse' + k, scene); hn.parent = K.spin; hn.position.set(Math.cos(a) * 3.5, 0, Math.sin(a) * 3.5); hn.rotation.y = -a;
      const hb = new B.TransformNode('hb' + k, scene); hb.parent = hn;
      const h = shapeKit(I, 'horse' + k);
      const body = MB.CreateCapsule('k', { radius: 0.3, height: 1.3, tessellation: 14, subdivisions: 2 }, scene); body.rotation.x = HALF; body.position.y = 1.5;
      h.add(body, col);
      h.cyl(0.24, 0.34, 0.72, 0, 1.86, 0.52, col, { rx: 0.55, tess: 12 });
      h.box(0.3, 0.32, 0.5, 0, 2.2, 0.76, col, { r: 0.12, rx: 0.35 });
      h.box(0.24, 0.22, 0.26, 0, 2.08, 1.0, col, { r: 0.1, rx: 0.35 });
      h.dots([[0.11, 2.27, 0.92], [-0.11, 2.27, 0.92]], 0.07, '#2B2019');
      for (const ex of [-0.09, 0.09]) h.cyl(0, 0.1, 0.18, ex, 2.44, 0.66, col, { tess: 8 });
      for (let m = 0; m < 5; m++) h.sph(0.16, 0, 2.3 - m * 0.13, 0.56 - m * 0.11, mane[k]);
      h.cyl(0.04, 0.16, 0.6, 0, 1.45, -0.86, mane[k], { rx: -0.6, tess: 8 });
      h.box(0.62, 0.1, 0.56, 0, 1.84, -0.05, PAL.coral, { r: 0.05 }); h.box(0.66, 0.24, 0.06, 0, 1.68, -0.05, PAL.gold, { r: 0.02 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { h.cyl(0.11, 0.09, 0.62, sx * 0.14, 1.12, sz * 0.42, col, { rx: sz * 0.45, tess: 8 }); h.cyl(0.13, 0.13, 0.08, sx * 0.14, 0.84, sz * 0.55, PAL.gold, { tess: 8 }); }
      h.done(hb, toyMat(I));
      K.horses.push({ hb, ph: k * 1.05 });
    });
    // 숲을 품은 파란 큐브 셋 — 지붕 위에 떠서 천천히 돈다(섬 지도 '파란 큐브 3개')
    const cubeM = mat(scene, 'car-cube', '#7FB8FF', { spec: 0.6, power: 80, alpha: 0.42, emissive: '#2E5FA8' });
    const cubes = [];
    for (let c = 0; c < 3; c++) {
      const node = new B.TransformNode('car-cube' + c, scene); node.parent = root;
      const a = c * TAU / 3 + 0.4; node.position.set(Math.cos(a) * 2.6, 9.2 + c * 0.35, Math.sin(a) * 2.6);
      const f = shapeKit(I, 'car-cube-forest' + c);
      f.cyl(0.62, 0.66, 0.1, 0, -0.32, 0, '#7FB069', { tess: 12 });
      f.cyl(0, 0.36, 0.5, -0.12, -0.02, 0.06, '#4F8A4A', { tess: 8 }); f.cyl(0, 0.28, 0.4, 0.16, -0.07, -0.08, '#5F9659', { tess: 8 }); f.sph(0.26, 0.05, -0.12, 0.2, '#6FA35E');
      toyDone(I, f, null, node, false);
      const box = MB.CreateBox('car-cube', { size: 0.95 }, scene); box.parent = node; box.material = cubeM; box.isPickable = false;
      markGlow(box, 0.25);
      cubes.push({ node, ph: c * 2.1, y: node.position.y });
    }
    I.toyAnim.push((t, dt) => {
      for (const q of cubes) { q.node.rotation.y += dt / 1000 * 0.4; q.node.rotation.x = Math.sin(t * 0.7 + q.ph) * 0.18; q.node.position.y = q.y + Math.sin(t * 1.1 + q.ph) * 0.25; }
      for (const h of K.horses) h.hb.rotation.x = Math.cos(t * 2.2 + h.ph) * 0.07;   // 오르내리며 앞뒤로 살짝 끄덕인다(오르내림은 updateIsland)
      flag.rotation.y = Math.sin(t * 2.3) * 0.4;
    });
    I.obstacles.push({ x, z, rx: 5.7, rz: 5.7 });
    I.K = K;
  }

  function buildTent(I) {
    const scene = I.scene, TN = {};
    const [x, z] = L.tent;
    const root = new B.TransformNode('tent', scene); root.position.set(x, 0, z);
    root.rotation.y = yawOf(L.plaza[0] - x, L.plaza[1] - z);
    const stripe = stripeTex(scene, 'tent-st', '#F2A38C', '#FFF4E6', 20);
    const sm = mat(scene, 'tent', '#FFFFFF', { tex: stripe, spec: 0.04 });
    const wall = MB.CreateCylinder('twall', { diameter: 10, height: 3.2, tessellation: 20 }, scene); wall.position.y = 1.6; wall.parent = root; wall.material = sm; stat(wall);
    const roof = MB.CreateCylinder('troof', { diameterTop: 0.3, diameterBottom: 11.4, height: 4.6, tessellation: 20 }, scene); roof.position.y = 5.5; roof.parent = root; roof.material = sm; stat(roof);
    I.sg.addShadowCaster(wall); I.sg.addShadowCaster(roof);
    const door = MB.CreatePlane('tdoor', { width: 2.2, height: 2.6 }, scene); door.position.set(0, 1.3, 5.02); door.rotation.y = Math.PI; door.parent = root;
    door.material = mat(scene, 'tdoor', '#3A2E3A', { spec: 0 }); stat(door);
    const pole = MB.CreateCylinder('tpole', { diameter: 0.12, height: 1.6, tessellation: 6 }, scene); pole.position.y = 8.5; pole.parent = root; pole.material = mat(scene, 'tpole', PAL.gold); stat(pole);
    // 꼭대기 전구 [L431] — 하모니아가 밝아질수록 또렷
    TN.bulbMat = glowMat(scene, 'tent-bulb', PAL.bulb, 0.4);
    TN.bulb = MB.CreateSphere('tbulb', { diameter: 0.55, segments: 12 }, scene); TN.bulb.position.y = 9.4; TN.bulb.parent = root; TN.bulb.material = TN.bulbMat; TN.bulb.isPickable = false;
    markGlow(TN.bulb);
    const flag = MB.CreatePlane('tflag', { width: 0.9, height: 0.5, sideOrientation: B.Mesh.DOUBLESIDE }, scene); flag.position.set(0.5, 9.0, 0); flag.parent = root;
    flag.material = mat(scene, 'tflag', PAL.mint, { twoSided: true }); stat(flag);
    I.obstacles.push({ x, z, rx: 5.8, rz: 5.8 });
    I.TN = TN;
  }

  function buildLampsBenches(I) {
    const scene = I.scene;
    const lamps = [];
    for (const zz of [-33, -27.5]) for (const sx of [-1, 1]) lamps.push([sx * 3.6, zz]);
    for (let k = 0; k < 12; k++) {
      const a = k * TAU / 12 + 0.13;
      const lx = L.plaza[0] + Math.cos(a) * (L.plazaR + 1.2), lz = L.plaza[1] + Math.sin(a) * (L.plazaR + 1.2);
      if (Math.abs(lx) < 4 && lz < 0) continue;
      lamps.push([lx, lz]);
    }
    const post = MB.CreateCylinder('lpost', { diameterTop: 0.1, diameterBottom: 0.18, height: 3.4, tessellation: 8 }, scene);
    post.material = mat(scene, 'lpost', '#47506E', { spec: 0.3 }); post.isPickable = false;
    const head = MB.CreateSphere('lhead', { diameter: 0.3, segments: 10 }, scene);
    head.material = glowMat(scene, 'lhead', '#FFE3B8', 0.42); head.isPickable = false;
    const pm = new Float32Array(lamps.length * 16), hm = new Float32Array(lamps.length * 16);
    lamps.forEach(([x, z], k) => { composeTo(pm, k, 1, 1, 1, 0, 0, 0, x, 1.7, z); composeTo(hm, k, 1, 1, 1, 0, 0, 0, x, 3.55, z); I.obstacles.push({ x, z, rx: 0.3, rz: 0.3 }); });
    setThin(post, pm); setThin(head, hm); post.freezeWorldMatrix(); head.freezeWorldMatrix();
    I.sg.addShadowCaster(post);
    I.dress.lamps = { list: lamps, clay: [post, head] };
    // 벤치
    const bp = [];
    const benches = [[-15.5, -12, 0.95], [15.5, -11, -0.95], [-17.5, 4, 1.45], [16.5, 6, -1.55], [-6.2, -24, 0.2], [7.4, -36, 0]];
    for (const [x, z, a] of benches) {
      const seat = MB.CreateBox('bs', { width: 2.2, height: 0.12, depth: 0.6 }, scene); seat.position.set(x, 0.5, z); seat.rotation.y = a; bp.push(seat);
      const back = MB.CreateBox('bb', { width: 2.2, height: 0.5, depth: 0.1 }, scene);
      const bo = rotY(0, 0.3, a); back.position.set(x + bo[0], 0.85, z + bo[1]); back.rotation.y = a; bp.push(back);
      for (const sx of [-0.9, 0.9]) { const lo = rotY(sx, 0, a); const leg = MB.CreateBox('bl', { width: 0.1, height: 0.5, depth: 0.5 }, scene); leg.position.set(x + lo[0], 0.25, z + lo[1]); leg.rotation.y = a; bp.push(leg); }
      I.obstacles.push({ x, z, rx: 1.1, rz: 1.1 });
    }
    const benchM = merge(bp, 'benches', mat(scene, 'bench', PAL.wood, { spec: 0.05 })); stat(benchM); I.sg.addShadowCaster(benchM);
    I.dress.benches = { list: benches, clay: [benchM] };   // [x, z, 돌림] — 등받이가 +z(앞 = -z)
  }

  /* 전광판 점검대 — 전광판 도트 고장(디지털+컴퓨팅, 기획/24 7절)용. 다른 세 점검대와 같은 모양,
     전광판 옆 큰길 반대쪽(동쪽)에 두어 포털→광장 길과 전광판 글씨를 가리지 않는다 */
  function buildSignConsole(I) {
    const S = I.S, f = S.front;
    const side = rotY(1, 0, yawOf(f[0], f[1]));
    const sx = side[0] >= 0 ? 1 : -1;                                   // 섬 동쪽(+x) 으로
    const x = S.x + side[0] * sx * 5.9 - f[0] * 0.6, z = S.z + side[1] * sx * 5.9 - f[1] * 0.6;
    S.console = buildConsole(I, 'sign', x, z, f[0], f[1]);
    return S.console;
  }

  /* 광장 인포메이션 (기획/24 6절: 파티 찾기) — 하모니아 광장 서쪽, 롤러코스터 길과 하모니아 꽃밭 사이 빈 자리.
     낮은 원판 + 계산대 + 차양 + "인포메이션" 간판 + 위에 떠서 천천히 도는 i 표시(멀리서도 보이게) */
  const INFO = { x: -10, z: -0.5 };
  function buildInfoDesk(I) {
    const scene = I.scene, D = {};
    const face = [2 - INFO.x, -14 - INFO.z];                           // 광장 입구(포털 쪽)를 본다
    const yaw = yawOf(face[0], face[1]);
    const root = new B.TransformNode('info-desk', scene); root.position.set(INFO.x, 0, INFO.z); root.rotation.y = yaw;
    const K = shapeKit(I, 'info-desk'), Gk = shapeKit(I, 'info-desk-glow');
    // 받침 · 계산대(local +z = 앞) · 상판 · 앞판 띠
    K.cyl(4.4, 4.4, 0.14, 0, 0.07, 0, PAL.stone, { tess: 40 });
    K.box(3.0, 1.0, 0.85, 0, 0.6, 0.35, PAL.cream);
    K.box(3.2, 0.1, 1.05, 0, 1.15, 0.38, PAL.mint);
    K.box(3.0, 0.22, 0.04, 0, 0.75, 0.79, '#5B8DEF');
    // 뒤 기둥 둘 · 차양 · 간판 받침
    for (const px of [-1.35, 1.35]) K.cyl(0.14, 0.14, 2.75, px, 1.47, -0.35, PAL.leg, { tess: 10 });
    // 줄무늬 차양 · 물결 처마 · 기둥 금빛 머리 · 계산대 앞 안내 책자 꽂이(기획/28 B 2차)
    for (let k = 0; k < 7; k++) K.box(0.5, 0.14, 1.95, -1.5 + k * 0.5, 2.85, 0.25, k % 2 ? '#FFF6EA' : PAL.coral, { r: 0.05, rx: 0.08 });
    for (let k = 0; k < 8; k++) K.sph(0.5, -1.58 + k * 0.45, 2.7, 1.22, k % 2 ? '#FFF6EA' : PAL.coral, 1, 0.5, 0.35);
    for (const px of [-1.35, 1.35]) K.sph(0.3, px, 2.98, -0.35, PAL.gold);
    K.box(0.9, 0.5, 0.18, 1.0, 0.78, 0.86, PAL.wood, { r: 0.04 });
    for (let k = 0; k < 3; k++) K.box(0.24, 0.32, 0.04, 0.72 + k * 0.28, 1.02, 0.86, ['#9FD2F2', '#FFD98C', '#F6B2C5'][k], { r: 0.015, rx: -0.15 });
    // 계산대 위 작은 화면(파티 목록) — 은은한 하늘빛
    Gk.box(0.9, 0.55, 0.05, -0.6, 1.5, 0.2, '#7FD0FF');
    Gk.box(3.0, 0.05, 0.05, 0, 1.21, 0.9, '#FFE2A8');
    const body = freezeUnder(K.done(root, mat(scene, 'info-vc', '#FFFFFF', { spec: 0.05 })));
    body.receiveShadows = true; I.sg.addShadowCaster(body);
    const gm = Gk.done(root, glowMat(scene, 'info-glow', '#BFE6FF', 0.55)); if (gm) { freezeUnder(gm); markGlow(gm, 0.7); }
    // 클릭 · 길 막기: 계산대를 감싸는 보이지 않는 상자
    const hit = MB.CreateBox('info-hit', { width: 3.4, height: 3.4, depth: 2.2 }, scene);
    hit.parent = root; hit.position.set(0, 1.7, 0.2); hit.isVisible = false; hit.isPickable = true; hit.metadata = { hs: 'info-desk' };   // 그리지 않고 고르기만 (scene.pick 의 조건 함수는 isVisible 을 안 본다)
    freezeUnder(hit);
    // 간판 (앞뒤 두 장, 글자는 DynamicTexture)
    const tex = textTex(scene, 'info-sign', 512, 128, (c, w, h) => {
      c.fillStyle = '#232B4A'; c.beginPath(); c.roundRect ? c.roundRect(4, 4, w - 8, h - 8, 26) : c.rect(4, 4, w - 8, h - 8); c.fill();
      c.fillStyle = '#7FD0FF'; c.beginPath(); c.arc(70, h / 2, 40, 0, TAU); c.fill();
      c.fillStyle = '#232B4A'; c.font = `bold 62px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('i', 70, h / 2 + 3);
      c.fillStyle = '#FFF1CF'; c.font = `58px ${FONT_DISPLAY}`; c.textAlign = 'left'; c.fillText('인포메이션', 130, h / 2 + 3);
    });
    const sm = new B.StandardMaterial('info-sign', scene);
    sm.diffuseColor = C3.Black(); sm.specularColor = C3.Black(); sm.emissiveTexture = tex; sm.disableLighting = true;
    for (const [zz, ry] of [[0.07, Math.PI], [-0.07, 0]]) {
      const p = MB.CreatePlane('info-sign', { width: 3.2, height: 0.8 }, scene);
      p.parent = root; p.position.set(0, 3.42, 0.25 + zz); p.rotation.y = ry; p.material = sm; p.isPickable = true; p.metadata = { hs: 'info-desk' };
      freezeUnder(p); markGlow(p, 0.35);
    }
    const board = MB.CreateBox('info-board', { width: 3.35, height: 0.95, depth: 0.12 }, scene);
    board.parent = root; board.position.set(0, 3.42, 0.25); board.material = mat(scene, 'info-board', '#232B4A', { spec: 0.2 }); stat(board);
    // 떠 있는 i 표시 — 멀리서도 보인다
    const iconTex = canvasTex(scene, 'info-icon', 128, 128, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#7FD0FF'; c.beginPath(); c.arc(64, 64, 58, 0, TAU); c.fill();
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(64, 64, 48, 0, TAU); c.fill();
      c.fillStyle = '#2E64C8'; c.font = 'bold 84px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('i', 64, 70);
    }, { alpha: true });
    const im = new B.StandardMaterial('info-icon', scene);
    im.diffuseColor = C3.Black(); im.specularColor = C3.Black(); im.emissiveTexture = iconTex; im.opacityTexture = iconTex; im.disableLighting = true; im.backFaceCulling = false;
    const icon = MB.CreatePlane('info-icon', { size: 1.25 }, scene);
    icon.position.set(INFO.x, 5.0, INFO.z); icon.billboardMode = B.Mesh.BILLBOARDMODE_Y; icon.material = im; icon.isPickable = false;
    markGlow(icon, 0.45);
    D.icon = icon; D.root = root; D.x = INFO.x; D.z = INFO.z;
    D.front = rotY(0, 1, yaw);
    I.obstacles.push({ x: INFO.x + D.front[0] * 0.3, z: INFO.z + D.front[1] * 0.3, rx: 1.9, rz: 1.9 });
    I.holos.push({ mesh: icon, y: 5.0, ph: 0.7 });
    I.INFO = D;
    return D;
  }

  function buildFlora(I) {
    const scene = I.scene, r = rng(23);
    // 섬 둘레 나무 — 둥근 나무와 뾰족 나무
    const spots = [];
    const blocked = (x, z, pad) => {
      for (const o of I.obstacles) { const dx = (x - o.x) / (o.rx + pad), dz = (z - o.z) / (o.rz + pad); if (dx * dx + dz * dz < 1) return true; }
      if (Math.hypot(x - L.plaza[0], z - L.plaza[1]) < L.plazaR + 3) return true;
      for (const pts of I.pathLines) for (let i = 0; i < pts.length; i += 2) if (Math.hypot(x - pts[i].x, z - pts[i].z) < 4) return true;
      if (Math.hypot(x - L.portal[0], z - L.portal[1]) < 6) return true;
      if (Math.hypot(x - L.spawn[0], z - (L.spawn[1] - 6)) < 9) return true;
      if (Math.abs(x) < 17 && z < -14 && z > -52) return true;          // 포털에서 광장·관람차가 트여 보이게
      if (Math.abs(x) < 14 && z <= -52 && z > -124) return true;        // 메인 스트리트 · 정문 광장
      for (const c of I.clearZones || []) if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return true;   // 넓힌 섬의 장소 자리
      return false;
    };
    let tries = 0;
    const want = Math.round(120 * Math.pow(ISL_R0 / 58, 2) * 0.62);           // 넓힌 섬엔 숲을 더 (바깥 띠 위주)
    while (spots.length < want && tries < want * 40) {
      tries++;
      const a = r() * TAU, R = islandR(a), d = 0.42 + r() * 0.47;
      const x = Math.cos(a) * R * d, z = Math.sin(a) * R * d;
      if (blocked(x, z, 2.2)) continue;
      if (spots.some(s => Math.hypot(s[0] - x, s[1] - z) < 3.4)) continue;
      spots.push([x, z, 0.75 + r() * 0.55, r() < 0.45 ? 1 : 0, r() * TAU]);
    }
    const round = spots.filter(s => s[3] === 0), pine = spots.filter(s => s[3] === 1);
    const trunk = MB.CreateCylinder('ft', { diameterTop: 0.28, diameterBottom: 0.42, height: 2.4, tessellation: 6 }, scene);
    trunk.material = mat(scene, 'ft', '#80624A', { spec: 0 }); trunk.isPickable = false;
    const ball = MB.CreateIcoSphere('fb', { radius: 1.9, subdivisions: 1, flat: true }, scene);
    const cone = MB.CreateCylinder('fc', { diameterTop: 0, diameterBottom: 3.0, height: 4.6, tessellation: 7 }, scene);
    const leafM = mat(scene, 'leafv', '#FFFFFF', { spec: 0.02 });
    ball.material = leafM; cone.material = leafM; ball.isPickable = false; cone.isPickable = false;
    const tb = new Float32Array(spots.length * 16), bb = new Float32Array(round.length * 16), cb = new Float32Array(pine.length * 16);
    const bc = new Float32Array(round.length * 4), cc = new Float32Array(pine.length * 4);
    spots.forEach((s, k) => composeTo(tb, k, s[2], s[2], s[2], 0, s[4], 0, s[0], 1.2 * s[2], s[1]));
    round.forEach((s, k) => { composeTo(bb, k, s[2], s[2] * 0.95, s[2], 0, s[4], 0, s[0], 3.6 * s[2], s[1]); const c = hex(PAL.leaf[k % PAL.leaf.length]); bc.set([c.r, c.g, c.b, 1], k * 4); });
    pine.forEach((s, k) => { composeTo(cb, k, s[2], s[2], s[2], 0, s[4], 0, s[0], 3.9 * s[2], s[1]); const c = hex(PAL.leaf[(k + 2) % PAL.leaf.length]).scale(0.88); cc.set([c.r, c.g, c.b, 1], k * 4); });
    setThin(trunk, tb); setThin(ball, bb, bc); setThin(cone, cb, cc);
    for (const m of [trunk, ball, cone]) { m.freezeWorldMatrix(); I.sg.addShadowCaster(m); }
    spots.forEach(s => I.obstacles.push({ x: s[0], z: s[1], rx: 0.8, rz: 0.8, tree: true }));
    I.dress.trees = { list: spots, clay: [trunk, ball, cone] };   // [x, z, 크기, 0 둥근 | 1 뾰족, 돌림]
    // 꽃 — 큰 나무 둘레·하모니아 둘레·길가
    const fl = [];
    const beds = [];
    const cluster = (cx, cz, n, spread) => { beds.push([cx, cz, spread]); for (let k = 0; k < n; k++) { const a = r() * TAU, rr = Math.sqrt(r()) * spread; fl.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr]); } };
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + 0.3; cluster(L.tree[0] + Math.cos(a) * 2.5, L.tree[1] + Math.sin(a) * 2.5, 9, 0.55); }
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; if (Math.abs(angDiff(a, -HALF)) < 0.4) continue; cluster(L.harm[0] + Math.cos(a) * 7.95, L.harm[1] + Math.sin(a) * 7.95, 8, 0.5); }
    for (const zz of [-30.5, -25]) for (const sx of [-1, 1]) cluster(sx * 4.6, zz, 10, 0.7);
    const flower = MB.CreateSphere('flower', { diameter: 0.2, segments: 5 }, scene);
    flower.material = mat(scene, 'flower', '#FFFFFF', { spec: 0.05 }); flower.isPickable = false;
    const fb = new Float32Array(fl.length * 16), fc = new Float32Array(fl.length * 4);
    const fcols = ['#F6B2C5', '#FFD98C', '#FFFFFF', '#F7A58C', '#C9BAEE', '#9FD2F2'];
    fl.forEach(([x, z], k) => { const s = 0.7 + r() * 0.5; composeTo(fb, k, s, s * 0.8, s, 0, 0, 0, x, 0.24 + r() * 0.1, z); const c = hex(fcols[Math.floor(k / 9) % fcols.length]); fc.set([c.r, c.g, c.b, 1], k * 4); });
    // 꽃 아래 낮은 풀더미
    const tuft = MB.CreateIcoSphere('tuft', { radius: 0.5, subdivisions: 1, flat: true }, scene);
    tuft.material = leafM; tuft.isPickable = false;
    const tufts = []; for (let k = 0; k < fl.length; k += 3) tufts.push(fl[k]);
    const tb2 = new Float32Array(tufts.length * 16), tc2 = new Float32Array(tufts.length * 4);
    tufts.forEach(([x, z], k) => { composeTo(tb2, k, 0.9, 0.42, 0.9, 0, r() * TAU, 0, x, 0.1, z); const c = hex(PAL.leaf[k % PAL.leaf.length]); tc2.set([c.r, c.g, c.b, 1], k * 4); });
    setThin(tuft, tb2, tc2); tuft.freezeWorldMatrix();
    setThin(flower, fb, fc); flower.freezeWorldMatrix();
    I.dress.flowers = { beds, clay: [flower, tuft] };   // 꽃밭 가운데 [x, z, 퍼짐]
    const bush = MB.CreateIcoSphere('bush', { radius: 0.7, subdivisions: 1, flat: true }, scene);
    bush.material = leafM; bush.isPickable = false;
    const bs = [];
    for (let k = 0; k < 40; k++) { const a = r() * TAU; if (Math.abs(angDiff(a, -HALF)) < 0.5) continue; const rr = L.plazaR + 2.4 + r() * 1.5; const x = L.plaza[0] + Math.cos(a) * rr, z = L.plaza[1] + Math.sin(a) * rr; if (blocked(x, z, 0.5)) continue; bs.push([x, z]); }
    const bsb = new Float32Array(bs.length * 16), bsc = new Float32Array(bs.length * 4);
    bs.forEach(([x, z], k) => { const s = 0.8 + r() * 0.6; composeTo(bsb, k, s, s * 0.75, s, 0, r() * TAU, 0, x, 0.35 * s, z); const c = hex(PAL.leaf[(k + 1) % PAL.leaf.length]); bsc.set([c.r, c.g, c.b, 1], k * 4); });
    setThin(bush, bsb, bsc); bush.freezeWorldMatrix();
    I.dress.bushes = { list: bs, clay: [bush] };
    // 바닷가 바위
    const rocks = [], rockAt = [];
    for (let k = 0; k < Math.round(26 * ISL_R0 / 58); k++) {
      const a = r() * TAU, R = islandR(a), d = R - 2.5 + r() * 4;
      if (Math.abs(angDiff(a, -HALF)) < 0.25) continue;
      const rad = 0.6 + r() * 1.3, rk = MB.CreateIcoSphere('brk', { radius: rad, subdivisions: 1, flat: true }, scene);
      rk.scaling.set(1, 0.55 + r() * 0.3, 1 + r() * 0.4); rk.rotation.y = r() * TAU;
      rk.position.set(Math.cos(a) * d, groundY(Math.cos(a) * d, Math.sin(a) * d) - 0.1, Math.sin(a) * d); rocks.push(rk);
      rockAt.push([rk.position.x, rk.position.y, rk.position.z, rad, rk.scaling.y, rk.scaling.z, rk.rotation.y]);
    }
    I.dress.rocks = { list: rockAt, clay: [stat(merge(rocks, 'beach-rocks', mat(scene, 'brock', '#B8AA95', { spec: 0.04 })))] };   // [x, y, z, 반지름, 높이 배, 깊이 배, 돌림]
  }

  function buildBalloons(I) {
    const scene = I.scene, BL = {};
    const [x, z] = L.balloon;
    const cart = [];
    const box = MB.CreateBox('cart', { width: 1.3, height: 0.8, depth: 0.8 }, scene); box.position.set(x, 0.75, z); cart.push(box);
    for (const sx of [-0.45, 0.45]) { const w = MB.CreateCylinder('cw', { diameter: 0.5, height: 0.12, tessellation: 12 }, scene); w.rotation.z = HALF; w.position.set(x + sx, 0.28, z + 0.45); cart.push(w); }
    I.dress.cart = { x, z, clay: [stat(merge(cart, 'cart', mat(scene, 'cart', PAL.cream, { spec: 0.05 })))] };
    BL.node = new B.TransformNode('balloons', scene); BL.node.position.set(x, 1.2, z);
    const cols = ['#F6B2C5', '#FFD98C', '#9FD2F2', '#A7DDB2', '#FFBF8E', '#C9BAEE', '#F7A58C'];
    const r = rng(9);
    const strings = [];
    cols.forEach((c, k) => {
      const a = k / cols.length * TAU, rr = 0.35 + r() * 0.35, y = 2.1 + r() * 0.9;
      const b = MB.CreateSphere('bal', { diameterX: 0.62, diameterY: 0.74, diameterZ: 0.62, segments: 12 }, scene);
      b.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); b.parent = BL.node; b.isPickable = false;
      b.material = mat(scene, 'bal' + k, c, { spec: 0.5, power: 64 });
      strings.push([new V3(0, 0, 0), new V3(Math.cos(a) * rr, y - 0.37, Math.sin(a) * rr)]);
    });
    const ls = MB.CreateLineSystem('strings', { lines: strings }, scene); ls.color = hex('#F3EEE6'); ls.parent = BL.node; ls.isPickable = false;
    I.obstacles.push({ x, z, rx: 1.0, rz: 1.0 });
    I.BL = BL;
  }

  function buildBirds(I) {
    const scene = I.scene, BD = [];
    const m = mat(scene, 'bird', '#F7F3EC', { spec: 0.1, twoSided: true });
    for (let k = 0; k < 5; k++) {
      const node = new B.TransformNode('bird' + k, scene);
      const wings = [];
      for (const sx of [-1, 1]) {
        const pv = new B.TransformNode('wing', scene); pv.parent = node;
        const w = MB.CreateBox('w', { width: 0.9, height: 0.04, depth: 0.32 }, scene); w.position.x = sx * 0.45; w.parent = pv; w.material = m; w.isPickable = false;
        wings.push({ pv, sx });
      }
      const body = MB.CreateSphere('bb', { diameterX: 0.2, diameterY: 0.2, diameterZ: 0.5, segments: 6 }, scene); body.parent = node; body.material = m; body.isPickable = false;
      BD.push({ node, wings, r: 22 + k * 4, h: 30 + k * 2.2, sp: 0.16 + k * 0.025, ph: k * 1.3, cx: 8 + k, cz: 12 - k });
    }
    I.birds = BD;
  }

  function buildIslets(I) {
    const scene = I.scene;
    const m = mat(scene, 'islet', '#55607A', { spec: 0 });
    const parts = [];
    [[-380, 520, 70, 16], [460, 610, 95, 22], [-640, 120, 60, 12], [700, -140, 55, 10]].forEach(([x, z, r, h]) => {
      const s = MB.CreateIcoSphere('islet', { radius: 1, subdivisions: 2, flat: true }, scene);
      s.scaling.set(r, h, r * 0.7); s.position.set(x, -h * 0.25, z); parts.push(s);
    });
    stat(merge(parts, 'islets', m));
  }

  /* 파란 포털 — 마이룸과 섬에서 같은 모양 */
  function buildPortal(ctl, x, z, yaw, scale, y0) {
    const scene = ctl.scene, P = {};
    const root = new B.TransformNode('portal', scene); root.position.set(x, y0 || 0, z); root.rotation.y = yaw;
    const w = 2.3 * scale, h = 3.3 * scale, cy = h / 2 + 0.12;
    const disc = MB.CreateDisc('pdisc', { radius: 0.5, tessellation: 64, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
    disc.scaling.set(w, h, 1); disc.position.y = cy; disc.parent = root;
    const sm = new B.ShaderMaterial('portal', scene, { vertex: 'dlPortal', fragment: 'dlPortal' },
      { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'time', 'boost'], needAlphaBlending: true });
    sm.backFaceCulling = false; sm.setFloat('boost', 0); sm.setFloat('time', 0);
    disc.material = sm;
    const ring = MB.CreateTorus('pring', { diameter: 1, thickness: 0.07, tessellation: 64 }, scene);
    ring.rotation.x = HALF; ring.scaling.set(w, 1, h); ring.position.y = cy; ring.parent = root;
    P.ringMat = glowMat(scene, 'pring', '#4C8DFF', 1.25); ring.material = P.ringMat;
    const ring2 = MB.CreateTorus('pring2', { diameter: 0.97, thickness: 0.03, tessellation: 64 }, scene);
    ring2.rotation.x = HALF; ring2.scaling.set(w, 1, h); ring2.position.y = cy; ring2.parent = root;
    ring2.material = glowMat(scene, 'pring2', '#DDEBFF', 1.0);
    const pad = MB.CreateTorus('ppad', { diameter: w * 1.25, thickness: 0.1, tessellation: 48 }, scene);
    pad.scaling.y = 0.25; pad.position.y = 0.06; pad.parent = root; pad.material = glowMat(scene, 'ppad', '#5FA0FF', 0.55);
    for (const mm of [ring, ring2, pad]) { markGlow(mm); mm.isPickable = true; }
    disc.isPickable = true;
    if (ctl.name === 'island') {
      // 섬의 마이룸 포털(기획/28 B 2차): 옆에서 보면 선 하나로만 보이던 것 → 두께 있는 남색 틀 · 금테 · 볼트 · 꼭대기 보석 · 둥근 2단 받침 · 받침 둘레 빛 점
      const Fk = shapeKit(ctl, 'portal-frame'), Fl = shapeKit(ctl, 'portal-frame-lit'), ring3 = (sx, sy) => { const pts = []; for (let k = 0; k <= 48; k++) { const t = k / 48 * TAU; pts.push([Math.sin(t) * w / 2 * sx, cy + Math.cos(t) * h / 2 * sy, 0]); } return pts; };
      Fk.cyl(w * 1.75, w * 1.85, 0.12, 0, 0.06, 0, PAL.stone, { tess: 40 });   // 낮게 — 아이가 그 위를 걸어도 발이 묻히지 않게
      Fk.cyl(w * 1.4, w * 1.48, 0.08, 0, 0.15, 0, '#9DB8EE', { tess: 40 });
      Fk.tube(ring3(1.1, 1.07), 0.17, '#3C4E8A', 10);
      Fk.tube(ring3(1.2, 1.14), 0.06, PAL.gold, 8);
      around(10, 1, (sx, sz, a) => Fk.dots([[Math.sin(a) * w / 2 * 1.1, cy + Math.cos(a) * h / 2 * 1.07, -0.17], [Math.sin(a) * w / 2 * 1.1, cy + Math.cos(a) * h / 2 * 1.07, 0.17]], 0.1, PAL.gold));
      Fk.sph(0.46, 0, cy + h / 2 * 1.14 + 0.32, 0, '#FFD98C', 1, 1.2, 0.7);
      for (const sx of [-1, 1]) Fk.box(0.56, 0.7, 0.62, sx * w * 0.5, 0.65, 0, '#3C4E8A', { r: 0.12 });
      around(16, w * 0.82, (dx, dz) => Fl.sph(0.14, dx, 0.2, dz, '#BFDBFF'));
      toyDone(ctl, Fk, Fl, root, true);
    }
    const ps = new B.ParticleSystem('portal-ps', 90, scene);
    ps.particleTexture = ctl.dotTex; ps.emitter = disc;
    ps.minEmitBox = new V3(-0.42, -0.45, 0); ps.maxEmitBox = new V3(0.42, 0.45, 0);
    ps.direction1 = new V3(-0.1, 0.3, -0.25); ps.direction2 = new V3(0.1, 0.6, 0.25);
    ps.minEmitPower = 0.4; ps.maxEmitPower = 0.9; ps.gravity = new V3(0, 0.35, 0);
    ps.minLifeTime = 1.0; ps.maxLifeTime = 1.8; ps.minSize = 0.05; ps.maxSize = 0.13; ps.emitRate = 22;
    ps.color1 = new C4(0.6, 0.78, 1, 0.9); ps.color2 = new C4(0.9, 0.95, 1, 0.8); ps.colorDead = new C4(0.4, 0.6, 1, 0);
    ps.blendMode = B.ParticleSystem.BLENDMODE_ADD; ps.start();
    P.root = root; P.disc = disc; P.mat = sm; P.ring = ring; P.ps = ps; P.boost = 0;
    P.front = rotY(0, 1, yaw);
    return P;
  }

  /* 4단계 롤러코스터: 긴 조명이 사파리와 하모니아, 광장과 길을 잇는다 [L2307] */
  function buildPathLights(I) {
    const scene = I.scene;
    const m = glowMat(scene, 'path-light', '#FFD58A', 0.75); m.alpha = 0;
    const tubes = [];
    const ring = [];
    for (let k = 0; k <= 120; k++) { const a = k / 120 * TAU; ring.push(new V3(L.plaza[0] + Math.cos(a) * (L.plazaR + 0.45), 0.18, L.plaza[1] + Math.sin(a) * (L.plazaR + 0.45))); }
    tubes.push(MB.CreateTube('pl-ring', { path: ring, radius: 0.05, tessellation: 4 }, scene));
    [I.pathLines[1], I.pathLines[2], I.pathLines[3]].forEach(pts => {
      for (const side of [-1, 1]) {
        const path = pts.map((p, i) => {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
          let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
          return new V3(p.x + tz * side * 2.25, 0.16, p.z - tx * side * 2.25);
        });
        tubes.push(MB.CreateTube('pl', { path, radius: 0.045, tessellation: 4 }, scene));
      }
    });
    const mesh = merge(tubes, 'path-lights', m); mesh.isPickable = false; mesh.setEnabled(false);
    markGlow(mesh);
    I.pathLight = { mesh, mat: m };
  }

  /* ═════════════════════════════ 8-2. 넓힌 섬 — 회사 챕터5 지도의 공개 장소 ═════════════════════════════
     이름 · 대략 자리 = 장소 카드(faults/places.json). 모양은 지도 설명 글을 읽고 우리가 다시 그렸다(회사 3D · 좌표는 허락 뒤, 기획/21).
     이야기 장소(지하 연구실 · 동굴 · 옛 물길 · 범죄수사과 등)는 카드에 없다. 장소마다 도형을 정점 색으로 칠해 한 메시로 합친다
     → 장소 하나가 그리기 몇 번. 그림자는 드리우지 않는다(가벼움). 앞(+z) = 광장 쪽. */

  /* 둥근 모서리 도형 (기획/28 B 2차 · 영균 12/4 "찰흙 그 자체") — 모서리가 칼같이 각진 상자 · 원기둥이 찰흙처럼 보이는 가장 큰 까닭.
     상자 모서리 · 원기둥 테두리를 둥글게 깎아(면 방향을 부드럽게) 테두리 선 · 셀 셰이딩에서 장난감 모형처럼 보이게 한다.
     같은 크기는 꼭짓점 묶음을 한 번만 만든다(캐시). 둥글기가 아주 작으면 그냥 상자 · 원기둥(꼭짓점 아낌) */
  const _vdCache = new Map();
  // 만든 면이 바깥을 보게: 첫 삼각형의 면 방향과 원하는 방향을 견줘 거꾸로면 감는 순서를 뒤집는다
  function windOut(pos, ind, from, out) {
    const a = ind[from] * 3, b = ind[from + 1] * 3, c = ind[from + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * out[0] + ny * out[1] + nz * out[2] > 0) for (let i = from; i < ind.length; i += 3) { const t = ind[i + 1]; ind[i + 1] = ind[i + 2]; ind[i + 2] = t; }   // Babylon 앞면 = 시계 방향
  }
  // 둥근 상자: 면마다 격자를 깔고, 안쪽 상자 위 가장 가까운 점에서 반지름 r 만큼 밀어낸다(모서리 띠는 0~45° 를 seg 칸으로)
  function roundBoxVD(w, h, d, r, seg) {
    const key = `b${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)},${seg}`;
    if (_vdCache.has(key)) return _vdCache.get(key);
    const H = [w / 2, h / 2, d / 2], In = H.map(v => v - r);
    const samp = ax => { const a = []; for (let k = seg; k >= 1; k--) a.push(-(In[ax] + r * Math.tan(k / seg * Math.PI / 4))); a.push(-In[ax], In[ax]); for (let k = 1; k <= seg; k++) a.push(In[ax] + r * Math.tan(k / seg * Math.PI / 4)); return a; };
    const S = [samp(0), samp(1), samp(2)], pos = [], nor = [], uv = [], ind = [], p = [0, 0, 0];
    for (const ax of [0, 1, 2]) for (const sg of [-1, 1]) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, base = pos.length / 3, nu = S[u].length, nv = S[v].length;
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        p[ax] = sg * H[ax]; p[u] = S[u][i]; p[v] = S[v][j];
        const q = [clamp(p[0], -In[0], In[0]), clamp(p[1], -In[1], In[1]), clamp(p[2], -In[2], In[2])];
        let nx = p[0] - q[0], ny = p[1] - q[1], nz = p[2] - q[2]; const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        pos.push(q[0] + nx * r, q[1] + ny * r, q[2] + nz * r); nor.push(nx, ny, nz);
        uv.push(i / (nu - 1), j / (nv - 1));   // 합치기(MergeMeshes)는 다른 도형과 같은 칸(uv)이 있어야 한다
      }
      const from = ind.length;
      for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = base + i * nv + j; ind.push(a, a + nv, a + 1, a + 1, a + nv, a + nv + 1); }
      const out = [0, 0, 0]; out[ax] = sg;
      windOut(pos, ind, from, out);
    }
    const vd = new B.VertexData(); vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = ind;
    _vdCache.set(key, vd);
    return vd;
  }
  // 둥근 원기둥(위 · 아래 지름이 달라도 됨): 단면 선(바닥 가운데 → 아래 테두리 둥글기 → 옆면 → 위 테두리 둥글기 → 위 가운데)을 돌려 만든다
  function roundCylVD(dt, db, h, b, tess) {
    const key = `c${dt.toFixed(3)},${db.toFixed(3)},${h.toFixed(3)},${b.toFixed(3)},${tess}`;
    if (_vdCache.has(key)) return _vdCache.get(key);
    const rt = dt / 2, rb = db / 2, y0 = -h / 2, y1 = h / 2, al = Math.atan2(rb - rt, h), prof = [];   // [반지름, 높이, 면 방향 x, 면 방향 y]
    const arc = (cx, cy, a0, a1, n) => { for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; prof.push([cx + Math.cos(a) * b, cy + Math.sin(a) * b, Math.cos(a), Math.sin(a)]); } };
    prof.push([0, y0, 0, -1]);
    if (rb > b * 1.1) arc(rb - b, y0 + b, -HALF, al, 3); else prof.push([rb, y0, Math.cos(al), Math.sin(al)]);
    if (rt > b * 1.1) arc(rt - b, y1 - b, al, HALF, 3); else prof.push([rt, y1, Math.cos(al), Math.sin(al)]);
    prof.push([0, y1, 0, 1]);
    const pos = [], nor = [], uv = [], n = tess + 1;
    prof.forEach(([r, y, nx, ny], i) => { for (let j = 0; j <= tess; j++) { const a = j / tess * TAU, c = Math.cos(a), s = Math.sin(a); pos.push(r * c, y, r * s); nor.push(nx * c, ny, nx * s); uv.push(j / tess, i / (prof.length - 1)); } });
    // 감는 방향: 맨 앞에 옆면 삼각형 하나(바깥 = +x)를 두고 맞춘 뒤 떼어 낸다
    const all = [n, 2 * n, n + 1];
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < tess; j++) { const a = i * n + j; all.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    windOut(pos, all, 0, [1, 0, 0]);
    const vd = new B.VertexData(); vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = all.slice(3);
    _vdCache.set(key, vd);
    return vd;
  }
  // 캐시 원본은 그대로 두고 메시마다 사본(합치기 · 굽기가 꼭짓점을 고쳐 쓴다)
  function vdCopy(v) { const o = new B.VertexData(); o.positions = v.positions.slice(); o.normals = v.normals.slice(); o.uvs = v.uvs.slice(); o.indices = v.indices.slice(); return o; }
  // 상자: 둥글기 r(기본 = 짧은 변의 20%, 최대 0.09). 아주 얇으면 그냥 상자
  function roundBox(scene, w, h, d, r) {
    const rr = Math.min(r == null ? 0.09 : r, Math.min(w, h, d) * 0.22);
    if (rr < 0.012) return MB.CreateBox('k', { width: w, height: h, depth: d }, scene);
    const m = new B.Mesh('k', scene); vdCopy(roundBoxVD(w, h, d, rr, Math.max(w, h, d) > 2.2 ? 2 : 1)).applyToMesh(m); return m;
  }
  // 원기둥: 테두리 둥글기 b(기본 0.07, 높이 · 반지름의 18% 까지). 지름이 큰 것은 더 매끈하게(면 수 ↑) · 굵은 6 · 8각 기둥은 일부러 각진 것이라 그대로
  function roundCyl(scene, dt, db, h, tess, b) {
    const dmax = Math.max(dt, db), bb = Math.min(b == null ? 0.07 : b, h * 0.18, (Math.min(dt, db) > 0.05 ? Math.min(dt, db) : dmax) * 0.18);
    let t = tess || 14;
    if (t <= 8 && dmax < 1) t = 10; else if (t > 8) t = Math.max(t, dmax > 6 ? 40 : dmax > 2.5 ? 28 : t);
    if (bb < 0.012 || t <= 8) return MB.CreateCylinder('k', { diameterTop: dt, diameterBottom: db, height: h, tessellation: t }, scene);
    const m = new B.Mesh('k', scene); vdCopy(roundCylVD(dt, db, h, bb, t)).applyToMesh(m); return m;
  }

  function shapeKit(I, name) {
    const scene = I.scene, parts = [];
    function paint(m, c) {
      const cc = typeof c === 'string' ? hex(c) : c, n = m.getTotalVertices(), a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { a[i * 4] = cc.r; a[i * 4 + 1] = cc.g; a[i * 4 + 2] = cc.b; a[i * 4 + 3] = 1; }
      m.setVerticesData(B.VertexBuffer.ColorKind, a, false);
      parts.push(m); return m;
    }
    const put = (m, x, y, z, o) => { m.position.set(x, y, z); if (o) m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); return m; };
    return {
      // 상자 · 원기둥은 모서리를 둥글게(o.r · o.bevel 로 둥글기, 0 이면 각진 그대로)
      box: (w, h, d, x, y, z, c, o) => paint(put(roundBox(scene, w, h, d, o && o.r), x, y, z, o), c),
      cyl: (dt, db, h, x, y, z, c, o) => { o = o || {}; return paint(put(roundCyl(scene, dt, db, h, o.tess || 14, o.bevel), x, y, z, o), c); },
      sph: (d, x, y, z, c, sx, sy, sz) => { const m = put(MB.CreateSphere('k', { diameter: d, segments: d > 1.2 ? 14 : 10 }, scene), x, y, z); m.scaling.set(sx || 1, sy || 1, sz || 1); return paint(m, c); },
      // 다른 도형(캡슐 등)을 칠해 같이 합치기
      add: (m, c) => paint(m, c),
      // 볼트 · 리벳 · 꼬마전구 줄: 점 여럿(pts = [[x, y, z], …]) 한 번에
      dots: (pts, d, c) => { pts.forEach(p => paint(put(MB.CreateSphere('k', { diameter: d, segments: 6 }, scene), p[0], p[1], p[2]), c)); },
      ico: (r, x, y, z, c, sx, sy, sz, ry) => { const m = put(MB.CreateIcoSphere('k', { radius: r, subdivisions: 1, flat: true }, scene), x, y, z, { ry }); m.scaling.set(sx || 1, sy || 1, sz || 1); return paint(m, c); },
      tor: (dia, th, x, y, z, c, o) => { o = o || {}; return paint(put(MB.CreateTorus('k', { diameter: dia, thickness: th, tessellation: o.tess || 24 }, scene), x, y, z, o), c); },
      bar: (a, b, d, c) => paint(beam(scene, new V3(a[0], a[1], a[2]), new V3(b[0], b[1], b[2]), d, 6), c),
      tube: (pts, r, c, tess) => paint(MB.CreateTube('k', { path: pts.map(p => new V3(p[0], p[1], p[2])), radius: r, tessellation: tess || 6 }, scene), c),
      // 네모 지붕(사각뿔): 상자 위에 딱 맞게
      hip: (w, d, h, x, y, z, c) => { const m = put(MB.CreateCylinder('k', { diameterTop: 0, diameterBottom: Math.SQRT2, height: h, tessellation: 4 }, scene), x, y + h / 2, z, { ry: Math.PI / 4 }); m.scaling.set(w, 1, d); m.bakeCurrentTransformIntoVertices(); m.position.set(0, 0, 0); return paint(m, c); },
      size: () => parts.length,
      done(parent, material) {
        if (!parts.length) return null;
        const m = B.Mesh.MergeMeshes(parts, true, true);
        m.name = name; m.material = material || I.vcMat; m.isPickable = false;
        if (parent) m.parent = parent;
        return m;
      }
    };
  }
  function freezeUnder(m) { if (!m) return m; if (m.parent) m.parent.computeWorldMatrix(true); m.computeWorldMatrix(true); m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; return m; }
  // 장소 뿌리: (x, z)에 놓고 앞(+z)이 광장(또는 faceTo)을 보게. outward 면 섬 바깥을 본다(항구 · 등대)
  function placeRoot(I, c, o) {
    o = o || {};
    const [x, z] = c.at, root = new B.TransformNode('pl-' + c.id, I.scene);
    root.position.set(x, 0, z);
    const f = o.faceTo || L.plaza;
    root.rotation.y = o.yaw != null ? o.yaw : (o.outward ? yawOf(x, z) : yawOf(f[0] - x, f[1] - z));
    return root;
  }
  // 뿌리 기준 (lx, lz) → 세계 (x, z)
  function toWorld(root, lx, lz) { const p = rotY(lx, lz, root.rotation.y); return [root.position.x + p[0], root.position.z + p[1]]; }
  function blockAt(I, root, lx, lz, r) { const [x, z] = toWorld(root, lx, lz); I.obstacles.push({ x, z, rx: r, rz: r }); }

  const PLACE_BUILD = {
    'main-street'(I, c, K, G) {
      const foods = [['#F4A04A', '#D9A15A'], ['#F6B2C5', '#FFD0E0'], ['#FFD98C', '#FFF3C4'], ['#C9784A', '#E7A15E']];   // 츄러스 · 솜사탕 · 팝콘 · 도로치킨
      // 노점 열 채: 찰흙 노점은 따로 한 메시(pl-main-street-stalls) — island-dress.js 가 같은 자리에 Kenney 노점(코스터 키트 먹거리 · 음료, 판타지 마을 빨강 · 초록 차양)을 놓고 숨긴다
      const St = shapeKit(I, 'pl-main-street-stalls'), stalls = [];
      for (let i = 0; i < 10; i++) {
        const side = i % 2 ? 1 : -1, z = -48 - Math.floor(i / 2) * 9.2 - (side > 0 ? 4.6 : 0), x = side * 9.2, ry = side > 0 ? -HALF : HALF;
        const w = (lx, lz) => { const p = rotY(lx, lz, ry); return [x + p[0], z + p[1]]; };
        const col = PAL.gondola[i % PAL.gondola.length], fd = foods[i % 4];
        let p = w(0, 0.4); St.box(3.2, 1.0, 1.4, p[0], 0.5, p[1], PAL.cream, { ry });
        p = w(0, -0.6); St.box(3.2, 2.5, 0.3, p[0], 1.25, p[1], col, { ry });
        for (let s = 0; s < 4; s++) { p = w(-1.2 + s * 0.8, 0.3); St.box(0.82, 0.12, 2.3, p[0], 2.75, p[1], s % 2 ? '#FFF6EA' : col, { ry, rx: -0.22 }); }
        for (const sx of [-1.5, 1.5]) { p = w(sx, 1.15); St.cyl(0.12, 0.12, 2.6, p[0], 1.3, p[1], PAL.woodDark, { tess: 6 }); }
        p = w(0, -0.65); St.box(2.2, 0.5, 0.1, p[0], 3.25, p[1], PAL.gold, { ry });
        for (let f = 0; f < 3; f++) { p = w(-0.8 + f * 0.8, 0.5); St.sph(0.45, p[0], 1.25, p[1], f % 2 ? fd[1] : fd[0], 1, i % 4 === 0 ? 1.8 : 1, 1); }
        I.obstacles.push({ x: w(0, 0)[0], z: w(0, 0)[1], rx: 1.9, rz: 1.9 });
        stalls.push([x, z, ry, i]);   // 자리 · 돌림(앞 = 길 쪽 local +z) · 번호
      }
      const stM = freezeUnder(St.done(null, I.vcMat));
      I.dress.stalls = { list: stalls, clay: [stM] };
      // 거리 등과 꼬마전구 줄
      for (let k = 0; k < 6; k++) {
        const z = -50 - k * 9;
        for (const sx of [-1, 1]) { K.cyl(0.12, 0.18, 4.4, sx * 12, 2.2, z, '#47506E', { tess: 6 }); G.sph(0.32, sx * 12, 4.5, z, '#FFE3B8'); I.obstacles.push({ x: sx * 12, z, rx: 0.3, rz: 0.3 }); }
        for (let j = 1; j < 14; j++) { const u = j / 14; G.sph(0.16, -12 + u * 24, 4.3 - Math.sin(u * Math.PI) * 0.9, z, '#FFE3B8'); }
      }
    },
    parade(I, c, K, G, A) {
      const floats = [
        f => { f.sph(2.6, 0, 3.0, 0, '#FFD98C', 1, 1, 0.3); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; f.box(0.3, 1.0, 0.2, Math.cos(a) * 1.9, 3.0 + Math.sin(a) * 1.9, 0, '#F4A04A', { rz: a + HALF }); } },
        f => { f.tor(2.4, 0.5, 0, 3.0, 0, PAL.gold, { rx: HALF }); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; f.box(0.45, 0.45, 0.4, Math.cos(a) * 1.45, 3.0 + Math.sin(a) * 1.45, 0, PAL.gold, { rz: a }); } f.cyl(0.6, 0.6, 0.5, 0, 3.0, 0, '#C9A24E', { rx: HALF }); },
        f => { f.cyl(0, 1.6, 2.6, 0, 3.0, 0, '#9FD2F2'); f.sph(1.5, 0, 2.2, 0, '#E6F8FF'); },
        f => { for (const [x, h] of [[-0.9, 2.2], [0, 3.0], [0.9, 2.2]]) { f.cyl(0.8, 0.8, h, x, 1.4 + h / 2, 0, '#C9BAEE'); f.cyl(0, 1.0, 0.9, x, 1.4 + h + 0.45, 0, '#8E7CC3'); } }
      ];
      floats.forEach((top, k) => {
        const node = new B.TransformNode('float' + k, I.scene); node.position.set(0, 0, -60);
        const f = shapeKit(I, 'float' + k);
        f.box(2.6, 0.9, 4.2, 0, 0.85, 0, ['#FFF6EA', '#FFF6EA', '#E6F8FF', '#F3EEFF'][k]);
        f.box(2.8, 0.3, 4.4, 0, 0.35, 0, ['#F4A04A', '#C9A24E', '#5FA0D8', '#8E7CC3'][k]);
        for (const sx of [-1.2, 1.2]) for (const sz of [-1.5, 1.5]) f.cyl(0.6, 0.6, 0.25, sx, 0.3, sz, '#3A3F4D', { rz: HALF, tess: 10 });
        top(f);
        f.done(node);
        const ph = k * 0.33;
        A.push(t => {
          const u = (t * 0.012 + ph) % 2, s = u < 1 ? u : 2 - u;              // 정문 ↔ 분수 광장을 천천히 왕복
          node.position.z = -54 - EASE.sine(s) * 40;
          node.rotation.y = u < 1 ? Math.PI : 0;
        });
      });
    },
    gate(I, c, K, G) {
      const root = placeRoot(I, c, { yaw: 0 });
      for (const sx of [-7, 7]) { K.box(1.7, 8.4, 1.7, sx, 4.2, 0, PAL.coral); K.box(2.2, 0.6, 2.2, sx, 8.6, 0, PAL.cream); K.sph(1.0, sx, 9.4, 0, PAL.gold); blockAt(I, root, sx, 0, 1.3); }
      K.box(16, 1.2, 1.5, 0, 8.2, 0, PAL.cream);
      K.box(10.5, 2.2, 0.5, 0, 9.9, 0, PAL.navy);
      for (const sx of [-12, 12]) { K.box(2.4, 2.6, 2.4, sx, 1.3, -5, '#F6B2C5'); K.hip(2.8, 2.8, 1.4, sx, 2.6, -5, PAL.coral); }
      const sign = MB.CreatePlane('gate-sign', { width: 9.6, height: 1.8, sideOrientation: B.Mesh.DOUBLESIDE }, I.scene);
      const tx = textTex(I.scene, 'gate-sign', 512, 96, (g, w, h) => { g.fillStyle = '#1B2340'; g.fillRect(0, 0, w, h); g.fillStyle = '#FFD98C'; g.font = `64px ${FONT_DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DOROLAND', w / 2, h / 2 + 4); });
      const sm = mat(I.scene, 'gate-sign', '#FFFFFF', { tex: tx, emissive: '#3A3A44', twoSided: true }); sign.material = sm;
      sign.parent = root; sign.position.set(0, 9.9, -0.27); sign.isPickable = false;
      const sign2 = sign.clone('gate-sign2'); sign2.position.z = 0.27; sign2.rotation.y = Math.PI;
      for (const sx of [-6, -2, 2, 6]) G.sph(0.35, sx, 8.2, -0.8, '#FFE3B8');
      return root;
    },
    'seasons-garden'(I, c, K, G, A, F) {
      for (const sx of [-1, 1]) {
        const cx = sx * 15, cz = -93;
        K.box(9.4, 0.4, 6.4, cx, 0.2, cz, PAL.woodDark);
        K.box(9.0, 0.3, 6.0, cx, 0.3, cz, '#7A5A3E');
        const rows = ['#F6B2C5', '#FFD98C', '#FFFFFF', '#F7A58C', '#C9BAEE', '#9FD2F2'];
        rows.forEach((col, r) => { for (let k = 0; k < 15; k++) F.push([cx - 4 + k * 0.57, 0.55, cz - 2.5 + r * 1.0, col]); });
        I.obstacles.push({ x: cx, z: cz, rx: 4.8, rz: 3.3 });
      }
      // 가운데 토피어리 토끼
      const g = '#4F8A4A';
      K.box(1.6, 0.6, 1.6, -15, 0.7, -93, PAL.stone);
      K.sph(1.6, -15, 1.9, -93, g, 1, 1.05, 1.2); K.sph(1.0, -15, 3.0, -92.3, g); K.sph(0.45, -14.75, 3.85, -92.3, g, 0.6, 2, 0.6); K.sph(0.45, -15.25, 3.85, -92.3, g, 0.6, 2, 0.6); K.sph(0.5, -15, 1.7, -94.1, '#6FA35E');
    },
    'kids-lagoon'(I, c, K, G, A) {
      const root = placeRoot(I, c);
      K.tor(12.6, 0.6, 0, 0.2, 0, '#F2F6FA', { tess: 40 });
      waterDisc(I, root, 0, 0, 6.1, 6.1, 0.08);
      K.box(2.2, 0.3, 2.2, 5.6, 2.7, -3, '#FFD98C'); for (const sx of [4.6, 6.6]) for (const sz of [-4, -2]) K.cyl(0.16, 0.16, 2.7, sx, 1.35, sz, '#9FD2F2', { tess: 6 });
      K.box(1.2, 0.18, 5.0, 4.0, 1.4, -0.4, '#F4A04A', { rx: -0.55, ry: -0.5 });
      const spin = new B.TransformNode('lagoon-spin', I.scene); spin.parent = root; spin.position.y = 0.25;
      const b = shapeKit(I, 'lagoon-boats');
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; b.tor(1.5, 0.55, Math.cos(a) * 3, 0.25, Math.sin(a) * 3, PAL.gondola[k], { tess: 16 }); b.cyl(0.5, 0.6, 0.5, Math.cos(a) * 3, 0.45, Math.sin(a) * 3, '#FFFFFF', { tess: 10 }); }
      b.done(spin);
      A.push((t, dt) => { spin.rotation.y += dt / 1000 * 0.25; });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 6.6, rz: 6.6 });
      return root;
    },
    'bumper-arena'(I, c, K, G, A) {
      const root = placeRoot(I, c, { yaw: 0 });
      K.box(15, 0.2, 10, 0, 0.1, 0, '#4A5068');
      for (const [w, d, x, z] of [[15, 0.4, 0, 5], [15, 0.4, 0, -5], [0.4, 10, 7.5, 0], [0.4, 10, -7.5, 0]]) K.box(w, 0.7, d, x, 0.45, z, '#FFD24B');
      for (const sx of [-7.2, 7.2]) for (const sz of [-4.7, 4.7]) K.cyl(0.3, 0.3, 5.2, sx, 2.6, sz, '#C9CFDD', { tess: 8 });
      for (let k = 0; k < 8; k++) K.box(2.0, 0.4, 11, -7 + k * 2, 5.4, 0, k % 2 ? '#FFF4E6' : '#E5534B');
      const spin = new B.TransformNode('arena-spin', I.scene); spin.parent = root; spin.position.y = 0.2;
      const b = shapeKit(I, 'arena-cars');
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, x = Math.cos(a) * 4.2, z = Math.sin(a) * 2.6; b.box(1.3, 0.55, 1.8, x, 0.45, z, PAL.gondola[k], { ry: a }); b.tor(2.0, 0.3, x, 0.25, z, '#2B2F3A', { tess: 16 }); b.cyl(0.06, 0.06, 4.6, x, 2.7, z, '#8A93AB', { tess: 4 }); }
      b.done(spin);
      A.push((t, dt) => { spin.rotation.y -= dt / 1000 * 0.35; });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 7.9, rz: 5.4 });
      return root;
    },
    viking(I, c, K, G, A) {
      const root = placeRoot(I, c);
      for (const sx of [-3.4, 3.4]) { K.bar([sx, 0, -4.4], [sx, 11.2, 0], 0.55, '#8A93AB'); K.bar([sx, 0, 4.4], [sx, 11.2, 0], 0.55, '#8A93AB'); }
      K.bar([-3.8, 11.2, 0], [3.8, 11.2, 0], 0.7, '#5B6378');
      K.box(9, 0.3, 11, 0, 0.15, 0, PAL.stone);
      const pivot = new B.TransformNode('viking-pivot', I.scene); pivot.parent = root; pivot.position.y = 11.2;
      const s = shapeKit(I, 'viking-ship');
      for (const sx of [-1.1, 1.1]) for (const sz of [-3.2, 3.2]) s.bar([sx * 2.6, 0, 0], [sx, -7.4, sz], 0.3, '#5B6378');
      s.sph(3.0, 0, -8.2, 0, '#B9733F', 1, 0.55, 3.3);
      s.box(2.5, 0.25, 8.2, 0, -7.55, 0, PAL.wood);
      for (let k = 0; k < 6; k++) for (const sx of [-1, 1]) s.cyl(0.75, 0.75, 0.12, sx * 1.42, -7.9, -3 + k * 1.2, k % 2 ? '#E5534B' : '#FFD98C', { rz: HALF, tess: 12 });
      s.bar([0, -7.6, 4.6], [0, -5.4, 5.6], 0.5, '#4F8A4A'); s.sph(0.9, 0, -5.1, 5.85, '#4F8A4A', 1, 0.8, 1.4); s.sph(0.2, 0.25, -4.9, 6.3, '#FFD98C'); s.sph(0.2, -0.25, -4.9, 6.3, '#FFD98C');
      s.tor(1.2, 0.3, 0, -6.4, -4.9, '#4F8A4A', { ry: HALF });
      s.done(pivot);
      A.push(t => { pivot.rotation.x = Math.sin(t * 0.95) * 0.95; });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 7, rz: 7 });
      return root;
    },
    'mystery-maze'(I, c, K, G) {
      const root = placeRoot(I, c, { yaw: 0 });
      const hedge = '#3F7A45', wall = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0); K.box(len + 0.9, 1.9, 0.9, (x0 + x1) / 2, 0.95, (z0 + z1) / 2, hedge, { ry: Math.atan2(-(z1 - z0), x1 - x0) }); };
      // 바깥 · 가운데 · 안쪽 고리 (문은 어긋나게) + 몇 개의 칸막이
      [[-10, -10, -1.2, -10], [1.2, -10, 10, -10], [10, -10, 10, 10], [10, 10, -10, 10], [-10, 10, -10, -10],
        [-6.5, -6.5, 6.5, -6.5], [6.5, -6.5, 6.5, 6.5], [6.5, 6.5, -1.2, 6.5], [-3.6, 6.5, -6.5, 6.5], [-6.5, 6.5, -6.5, -6.5],
        [-3, -3, 3, -3], [3, -3, 3, 3], [3, 3, -3, 3], [-3, 3, -3, 0.8],
        [-10, 0, -6.5, 0], [6.5, 2, 10, 2], [0, 6.5, 0, 10], [-2, -10, -2, -6.5], [4, -3, 4, -6.5]].forEach(w => wall(w[0], w[1], w[2], w[3]));
      K.cyl(1.2, 1.5, 0.9, 0, 0.45, 0, PAL.stone); K.sph(1.0, 0, 1.45, 0, PAL.gold);
      G.sph(0.35, 0, 2.3, 0, '#FFE3B8');
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 10.6, rz: 10.6 });
      return root;
    },
    harbor(I, c, K, G, A) {
      const root = placeRoot(I, c, { outward: true });
      K.box(4, 0.3, 24, 0, 0.6, 12, PAL.wood);
      for (let k = 0; k < 9; k++) for (const sx of [-1.8, 1.8]) K.cyl(0.32, 0.32, 3.4, sx, -1.0, 1 + k * 2.9, PAL.woodDark, { tess: 6 });
      for (const sz of [6, 14, 22]) K.cyl(0.4, 0.5, 0.6, 1.7, 1.0, sz, '#3A3F4D', { tess: 8 });
      K.box(10, 4.8, 7, 0, 2.4, -9, '#C9B699'); K.hip(10.6, 7.6, 2.2, 0, 4.8, -9, '#8A6440'); K.box(3.4, 3.0, 0.2, 0, 1.5, -5.4, '#5E4632');
      for (const [x, z, s] of [[-3, -3.6, 1.1], [-1.6, -3.4, 0.8], [3.5, -3.6, 1.0]]) K.box(s, s, s, x, s / 2, z, '#B98A5C');
      const boatN = new B.TransformNode('harbor-boat', I.scene); boatN.parent = root; boatN.position.set(5.2, 0, 15);
      const b = shapeKit(I, 'harbor-boat');
      b.sph(1.7, 0, 0.2, 0, '#F5F1EA', 1, 0.6, 3.2); b.box(1.2, 0.9, 1.6, 0, 1.0, -0.6, '#5FA0D8'); b.cyl(0.12, 0.12, 4.8, 0, 2.8, 0.6, PAL.woodDark, { tess: 6 }); b.box(0.06, 3.0, 1.9, 0, 3.0, 1.5, '#FFF6EA');
      b.done(boatN);
      A.push(t => { boatN.position.y = Math.sin(t * 1.1) * 0.12; boatN.rotation.z = Math.sin(t * 0.8) * 0.04; });
      blockAt(I, root, 0, -9, 6);
      return root;
    },
    'grand-stage'(I, c, K, G) {
      const root = placeRoot(I, c);
      K.box(12, 1.2, 6.5, 0, 0.6, -3.5, '#3A3F4D');
      K.box(11, 5.2, 0.3, 0, 3.8, -6.6, '#2B2F3A');
      for (const sx of [-6.3, 6.3]) { K.bar([sx, 0, -6.5], [sx, 9.4, -6.5], 0.35, '#8A93AB'); K.bar([sx, 0, -0.6], [sx, 9.4, -0.6], 0.35, '#8A93AB'); K.box(1.3, 2.6, 1.1, sx * 1.12, 1.3, -1.2, '#1E2230'); }
      K.bar([-6.3, 9.4, -6.5], [6.3, 9.4, -6.5], 0.35, '#8A93AB'); K.bar([-6.3, 9.4, -0.6], [6.3, 9.4, -0.6], 0.35, '#8A93AB');
      for (let i = 0; i < 9; i++) {
        const rr = 9.5 + i * 1.35, h = 0.35 + i * 0.22;
        for (let k = 0; k < 11; k++) { const a = -0.95 + k * 0.19; K.box(rr * 0.19, h, 0.9, Math.sin(a) * rr, h / 2, -3.5 + Math.cos(a) * rr, i % 2 ? '#F2A38C' : '#EE9C88', { ry: a }); }
      }
      // LED 월 · 조명
      const led = shapeKit(I, 'stage-led'); led.box(10.6, 4.8, 0.1, 0, 3.8, -6.42, '#FFFFFF'); led.done(root, I.ledMat);
      for (let k = 0; k < 7; k++) G.sph(0.4, -5.4 + k * 1.8, 9.0, -0.6, '#FFE3B8');
      blockAt(I, root, 0, -3.5, 7);
      return root;
    },
    'driving-course'(I, c, K, G, A) {
      const root = placeRoot(I, c, { yaw: 0 });
      const loop = []; for (let k = 0; k <= 64; k++) { const a = k / 64 * TAU; loop.push([Math.cos(a) * 13, 0, Math.sin(a) * 8]); }
      const dirt = ribbonStrip(I.scene, loop.map(p => new V3(c.at[0] + p[0], 0, c.at[1] + p[2])), 3.4, 0.04, 2.4, 'drive-track');
      dirt.material = I.dirtMat; freezeUnder(dirt); dirt.isPickable = false; dirt.receiveShadows = true;
      for (let k = 0; k < 6; k++) for (let j = 0; j < 2; j++) K.box(0.56, 0.06, 0.56, 13 + (k - 2.5) * 0.56, 0.08, (j - 0.5) * 0.56, (k + j) % 2 ? '#1E2230' : '#FFFFFF');
      for (let k = 0; k < 5; k++) K.box(0.5, 0.05, 3, -13, 0.08, -1.4 + k * 0.7, '#FFFFFF', { ry: HALF });
      K.cyl(0.1, 0.1, 2.4, -10.5, 1.2, 4.5, '#C9CFDD', { tess: 6 }); K.cyl(1.0, 1.0, 0.1, -10.5, 2.6, 4.5, '#E5534B', { rx: HALF, tess: 8 });
      for (let k = 0; k < 5; k++) { const x = -4 + k * 2; K.bar([x, 0, -9.5], [x, 3.6, -8], 0.25, PAL.woodDark); K.bar([x, 0, -6.5], [x, 3.6, -8], 0.25, PAL.woodDark); K.ico(1.3, x, 3.9, -8, PAL.leaf[k % 3], 1, 0.6, 1.4); }
      for (let k = 0; k < 4; k++) K.box(0.12, 0.05, 3, -4 + k * 2.6, 0.06, 0, '#FFFFFF');
      const car = new B.TransformNode('drive-car', I.scene); car.parent = root;
      const b = shapeKit(I, 'drive-car');
      b.box(1.4, 0.6, 2.2, 0, 0.6, 0, '#F4A04A'); for (const z of [-0.6, 0, 0.6]) b.box(1.42, 0.62, 0.16, 0, 0.6, z, '#2B2019');
      b.box(0.3, 0.3, 0.4, 0, 1.05, 0.5, '#1E2230'); for (const sx of [-0.7, 0.7]) for (const sz of [-0.7, 0.7]) b.cyl(0.5, 0.5, 0.2, sx, 0.3, sz, '#1E2230', { rz: HALF, tess: 10 });
      b.done(car);
      A.push(t => { const a = t * 0.32; car.position.set(Math.cos(a) * 13, 0, Math.sin(a) * 8); car.rotation.y = yawOf(-Math.sin(a) * 13, Math.cos(a) * 8); });
      I.clearZones.push({ x: c.at[0], z: c.at[1], r: 15 });
      return root;
    },
    'cinema-dome'(I, c, K, G) {
      const root = placeRoot(I, c);
      K.sph(13, 0, 0, 0, '#C9C4E6', 1, 0.82, 1); K.tor(13, 0.5, 0, 0.3, 0, '#8E7CC3', { tess: 40 });
      K.box(4.6, 0.3, 2.6, 0, 3.1, 6.6, PAL.cream); K.box(2.6, 2.9, 0.4, 0, 1.45, 6.2, '#2B2F3A'); K.box(4.2, 0.9, 0.2, 0, 3.75, 7.8, PAL.gold);
      for (const sx of [-2, 2]) K.cyl(0.18, 0.18, 3.0, sx, 1.5, 7.7, PAL.cream, { tess: 6 });
      for (let k = 0; k < 5; k++) G.sph(0.25, -1.6 + k * 0.8, 4.3, 7.85, '#FFE3B8');
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 6.9, rz: 6.9 });
      return root;
    },
    'cloud-tower'(I, c, K, G, A) {
      const root = placeRoot(I, c);
      K.cyl(7, 7.6, 4, 0, 2, 0, PAL.cream, { tess: 24 }); K.cyl(2.4, 2.6, 72, 0, 38, 0, '#F2F4F8', { tess: 16 });
      for (let k = 1; k < 9; k++) K.tor(2.7, 0.3, 0, 4 + k * 8, 0, k % 2 ? '#9FD2F2' : '#C9BAEE', { tess: 16 });
      K.cyl(0, 3.6, 4, 0, 76, 0, '#9FD2F2', { tess: 16 }); G.sph(0.6, 0, 78.4, 0, '#FF8CC6');
      const cab = new B.TransformNode('tower-cabin', I.scene); cab.parent = root;
      const b = shapeKit(I, 'tower-cabin'); b.cyl(6.4, 6.4, 2.4, 0, 0, 0, '#BFE6F5', { tess: 24 }); b.tor(6.6, 0.35, 0, 1.25, 0, PAL.cream, { tess: 24 }); b.tor(6.6, 0.35, 0, -1.25, 0, PAL.cream, { tess: 24 }); b.done(cab);
      A.push(t => { const u = (t * 0.016) % 2, s = u < 1 ? u : 2 - u; cab.position.y = 5.5 + EASE.sine(s) * 60; cab.rotation.y = t * 0.08; });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 3.9, rz: 3.9 });
      return root;
    },
    maintenance(I, c, K) {
      const root = placeRoot(I, c);
      K.box(8, 5, 6, -5.2, 2.5, 0, '#D9DCE3'); K.box(8.4, 0.4, 6.4, -5.2, 5.2, 0, '#8A93AB'); K.box(2.6, 0.6, 0.2, -5.2, 4, 3.1, PAL.gold);
      for (let k = 0; k < 3; k++) K.box(1.2, 1, 0.12, -7.6 + k * 2.4, 2.8, 3.05, '#9FD2F2');
      K.box(9, 6, 8, 5.4, 3, -1, '#B8C4D6'); K.hip(9.6, 8.6, 2.4, 5.4, 6, -1, '#5B6378'); K.box(4.6, 4.2, 0.2, 5.4, 2.1, 3.05, '#5E6A80');
      for (const sx of [3.6, 7.2]) K.bar([sx, 0.3, 4], [sx, 0.3, 10], 0.14, PAL.mint);
      K.box(1.6, 0.9, 2.2, 5.4, 0.85, 7, PAL.mint); K.box(1.4, 0.3, 1.8, 5.4, 1.45, 7, PAL.cream);
      blockAt(I, root, -5.2, 0, 4.4); blockAt(I, root, 5.4, -1, 5.6);
      return root;
    },
    churros(I, c, K) {
      const root = placeRoot(I, c);
      K.box(3, 2.6, 3, 0, 1.3, 0, '#FFF4E6'); K.box(3.6, 0.3, 3.6, 0, 2.75, 0, '#E5534B'); K.box(2.4, 0.9, 0.2, 0, 1.6, 1.55, '#5E4632');
      K.cyl(0.95, 0.95, 5.4, 0.3, 5.2, 0, '#D9A15A', { tess: 8, rz: 0.42 });
      for (let k = 0; k < 6; k++) K.tor(1.0, 0.12, 0.3 - Math.sin(0.42) * (-2 + k * 0.8), 5.2 + Math.cos(0.42) * (-2 + k * 0.8), 0, '#B97C3A', { rz: 0.42, tess: 8 });
      blockAt(I, root, 0, 0, 2.6);
      return root;
    },
    canopy(I, c, K, G) {
      const root = placeRoot(I, c, { yaw: 0 });
      const pts = []; for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + 0.3; pts.push([Math.cos(a) * 9, 7.5 + (k % 3) * 1.6, Math.sin(a) * 9]); }
      pts.forEach(([x, y, z], k) => {
        K.cyl(1.1, 1.5, y + 4, x, (y + 4) / 2, z, '#80624A', { tess: 8 }); K.ico(3.2, x, y + 5.4, z, PAL.leaf[k % PAL.leaf.length], 1, 0.8, 1);
        K.cyl(3.4, 3.4, 0.3, x, y, z, PAL.wood, { tess: 16 }); K.tor(3.4, 0.12, x, y + 1.0, z, '#C9A77A', { tess: 16 });
        blockAt(I, root, x, z, 1.0);
        const [nx, ny, nz] = pts[(k + 1) % 7];
        for (const off of [-0.6, 0.6]) K.bar([x, y + 1.0 + off * 0, z + off], [nx, ny + 1.0, nz + off], 0.08, '#C9A77A');
        K.bar([x, y + 0.1, z], [nx, ny + 0.1, nz], 0.9, k === 2 ? '#4F8A4A' : PAL.wood);
      });
      K.bar([pts[0][0], pts[0][1] + 2.4, pts[0][2]], [16, 2.0, 6], 0.06, '#3A3F4D'); K.box(4, 0.4, 3, 16, 0.4, 6, PAL.wood);
      I.clearZones.push({ x: c.at[0], z: c.at[1], r: 13 });
      return root;
    },
    'phantom-house'(I, c, K, G) {
      const root = placeRoot(I, c);
      K.box(10, 7, 7.5, 0, 3.5, 0, '#5E5470'); K.box(8, 3, 6, 0, 8.5, -0.4, '#6B6080'); K.hip(9, 7, 3.6, 0, 10, -0.4, '#3A3448');
      K.cyl(3.2, 3.2, 13, 4.6, 6.5, 2.4, '#544A66', { tess: 10 }); K.cyl(0, 4.2, 4.2, 4.6, 15.1, 2.4, '#3A3448', { tess: 10 });
      K.box(3, 0.3, 2.2, -1.6, 3.2, 4.3, '#3A3448'); K.box(1.6, 2.6, 0.2, -1.6, 1.3, 3.8, '#2B2019');
      for (const [x, y] of [[-3.8, 2.4], [1.4, 2.4], [-3.8, 5.4], [-1.2, 5.4], [1.4, 5.4], [-2, 9], [2, 9], [4.6, 11.2]]) G.box(0.9, 1.2, 0.1, x, y, x > 4 ? 4.05 : 3.82, '#E8F59A');
      for (let k = 0; k <= 16; k++) { const x = -8 + k; K.bar([x, 0, 7.5], [x, 1.7, 7.5], 0.08, '#2B2F3A'); }
      K.bar([-8, 1.5, 7.5], [8, 1.5, 7.5], 0.1, '#2B2F3A');
      for (let k = 0; k < 6; k++) K.box(0.8, 1.0 + (k % 2) * 0.3, 0.25, -6 + k * 2.4, 0.5, 5.6 + (k % 3) * 0.4, '#9AA0AE', { ry: (k - 3) * 0.08 });
      for (const [x, z] of [[-9, 2], [9.5, -1], [-8, -5]]) { K.bar([x, 0, z], [x, 6, z], 0.5, '#4A3C30'); K.bar([x, 4, z], [x + 1.6, 6.2, z + 0.6], 0.25, '#4A3C30'); K.bar([x, 4.6, z], [x - 1.4, 6.4, z - 0.4], 0.22, '#4A3C30'); }
      blockAt(I, root, 0, 0, 7.2);
      return root;
    },
    treehouse(I, c, K, G) {
      const root = placeRoot(I, c, { yaw: 0 });
      const trees = [[0, 0], [8, 3], [3, 9], [-6, 6]];
      trees.forEach(([x, z], k) => {
        K.cyl(1.4, 1.9, 10, x, 5, z, '#7A5A3E', { tess: 8 }); K.ico(4.2, x, 11.5, z, PAL.leaf[(k + 4) % PAL.leaf.length], 1, 0.75, 1);
        K.cyl(4.6, 4.6, 0.35, x, 4.8, z, PAL.wood, { tess: 14 }); K.box(3, 2.4, 3, x, 6.2, z, PAL.gondola[k], { ry: k * 0.4 }); K.hip(3.6, 3.6, 1.6, x, 7.4, z, PAL.woodDark);
        blockAt(I, root, x, z, 1.4);
      });
      for (let k = 0; k < trees.length; k++) { const a = trees[k], b = trees[(k + 1) % trees.length]; K.bar([a[0], 5.1, a[1]], [b[0], 5.1, b[1]], 0.7, '#C9A77A'); }
      const r = rng(77); for (let k = 0; k < 14; k++) { const a = r() * TAU, rr = 3 + r() * 9; G.sph(0.3 + r() * 0.2, Math.cos(a) * rr + 1, 0.25, Math.sin(a) * rr + 4, '#7FE3D2'); }
      I.clearZones.push({ x: c.at[0] + 1, z: c.at[1] + 4, r: 11 });
      return root;
    },
    'harmony-fountain'(I, c, K, G, A) {
      const root = placeRoot(I, c);
      K.cyl(9.2, 9.6, 0.7, 0, 0.35, 0, PAL.stone, { tess: 32 }); waterDisc(I, root, 0, 0, 4.2, 4.2, 0.72);
      K.cyl(1.0, 1.2, 2.5, 0, 1.6, 0, PAL.stone, { tess: 12 }); K.cyl(5.0, 2.4, 0.8, 0, 2.4, 0, PAL.stone, { tess: 24 }); waterDisc(I, root, 0, 0, 2.3, 2.3, 2.82);
      K.cyl(0.6, 0.7, 1.6, 0, 3.6, 0, PAL.stone, { tess: 10 }); K.cyl(2.8, 1.2, 0.5, 0, 4.3, 0, PAL.stone, { tess: 18 }); waterDisc(I, root, 0, 0, 1.25, 1.25, 4.56);
      const gear = new B.TransformNode('fountain-gear', I.scene); gear.parent = root; gear.position.y = 5.3;
      const g = shapeKit(I, 'fountain-gear'); g.tor(1.4, 0.3, 0, 0, 0, PAL.gold, { tess: 16 }); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; g.box(0.3, 0.3, 0.28, Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85, PAL.gold, { ry: -a }); } g.done(gear);
      // 물줄기 열두 개가 노래에 맞춰
      const jet = MB.CreateCylinder('fountain-jet', { diameterTop: 0.08, diameterBottom: 0.18, height: 1, tessellation: 6 }, I.scene);
      jet.material = I.jetMat; jet.isPickable = false; jet.parent = root; jet.alwaysSelectAsActiveMesh = true;
      const buf = new Float32Array(12 * 16); jet.thinInstanceSetBuffer('matrix', buf, 16, false);
      A.push(t => {
        gear.rotation.y = t * 0.35;
        for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, h = 1.2 + 1.6 * (0.5 + 0.5 * Math.sin(t * 2.2 + k * 0.9)); composeTo(buf, k, 1, h, 1, 0, 0, 0, Math.cos(a) * 3.6, 0.7 + h / 2, Math.sin(a) * 3.6); }
        jet.thinInstanceBufferUpdated('matrix');
      });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 4.8, rz: 4.8 });
      return root;
    },
    auditorium(I, c, K) {
      const root = placeRoot(I, c);
      K.box(14, 7, 10, 0, 3.5, 0, '#E8DAC3'); K.box(15, 0.7, 11, 0, 7.3, 0, '#C9B699'); K.hip(13, 9, 2.0, 0, 7.6, 0, '#B8693F');
      for (let k = 0; k < 6; k++) K.cyl(0.8, 0.9, 6, -5 + k * 2, 3.3, 5.8, PAL.cream, { tess: 10 });
      K.box(13, 0.7, 2.2, 0, 6.6, 5.8, PAL.cream);
      for (let k = 0; k < 3; k++) K.box(12 - k, 0.25, 1.0, 0, 0.12 + k * 0.25, 7.4 - k * 0.6, PAL.stone);
      K.box(2.4, 3.6, 0.2, 0, 1.8, 5.05, '#7A5A3E');
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 7.6, rz: 7.0 });
      return root;
    },
    'sky-drop'(I, c, K, G, A) {
      const root = placeRoot(I, c);
      K.cyl(6, 6.6, 1.2, 0, 0.6, 0, PAL.cream, { tess: 20 }); K.cyl(2.6, 2.8, 60, 0, 30.6, 0, '#5FB86A', { tess: 14 });
      for (let k = 1; k < 6; k++) K.tor(2.9, 0.3, 0, k * 10, 0, '#F2F4F8', { tess: 14 });
      K.cyl(4.2, 4.2, 2, 0, 61.6, 0, '#4F8A4A', { tess: 14 }); K.cyl(0, 3.6, 2.6, 0, 63.9, 0, '#F2F4F8', { tess: 14 }); G.sph(0.6, 0, 65.4, 0, '#FFE3B8');
      const ring = new B.TransformNode('drop-ring', I.scene); ring.parent = root;
      const b = shapeKit(I, 'drop-ring'); b.tor(5.2, 0.8, 0, 0, 0, '#F4A04A', { tess: 24 }); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; b.box(0.7, 0.9, 0.6, Math.cos(a) * 2.9, -0.2, Math.sin(a) * 2.9, PAL.gondola[k % 6], { ry: -a }); } b.done(ring);
      A.push(t => {
        const T = 17, u = (t % T) / T;
        let y;
        if (u < 0.62) y = 2 + EASE.sine(u / 0.62) * 54; else if (u < 0.7) y = 56; else if (u < 0.75) y = 56 - EASE.in((u - 0.7) / 0.05) * 52; else y = 4 - EASE.out((u - 0.75) / 0.25) * 2;
        ring.position.y = y;
      });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 3.4, rz: 3.4 });
      return root;
    },
    'sweet-scoop'(I, c, K) {
      const root = placeRoot(I, c);
      K.box(6, 3.2, 5, 0, 1.6, 0, '#B98A5C'); for (let k = 0; k < 6; k++) K.box(6.05, 0.12, 5.05, 0, 0.3 + k * 0.5, 0, '#8A6440');
      K.hip(6.8, 5.8, 1.8, 0, 3.2, 0, '#8A6440'); K.box(2.6, 1.2, 0.2, 0, 1.6, 2.55, '#FFF6EA');
      K.cyl(1.8, 0.2, 2.6, 0, 6.1, 0, '#D9A15A', { tess: 10 }); K.sph(1.9, 0, 7.6, 0, '#F6B2C5'); K.sph(1.5, 0, 8.6, 0, '#9FDCC6'); K.sph(1.1, 0, 9.4, 0, '#FFF6EA');
      for (const sx of [-2.2, 2.2]) { K.cyl(1.2, 1.2, 0.1, sx, 0.75, 4.2, PAL.cream, { tess: 12 }); K.cyl(0.12, 0.12, 0.75, sx, 0.37, 4.2, '#8A93AB', { tess: 6 }); }
      blockAt(I, root, 0, 0, 3.4);
      return root;
    },
    'staff-lodge'(I, c, K) {
      const root = placeRoot(I, c);
      K.box(11, 6, 7, 0, 3, 0, '#E9E2D6'); K.hip(11.8, 7.8, 2.6, 0, 6, 0, '#B8693F'); K.box(2, 2.6, 0.2, 0, 1.3, 3.55, '#7A5A3E');
      for (const [x, y] of [[-3.5, 2], [3.5, 2], [-3.5, 4.4], [0, 4.4], [3.5, 4.4]]) K.box(1.2, 1.0, 0.1, x, y, 3.56, '#9FD2F2');
      blockAt(I, root, 0, 0, 6.2);
      [[-11, 2, '#F6B2C5'], [11, 3, '#9FDCC6'], [-10, -8, '#FFD98C'], [9, -8, '#C9BAEE']].forEach(([x, z, col]) => { K.box(4, 3, 4, x, 1.5, z, col); K.hip(4.6, 4.6, 1.8, x, 3, z, PAL.woodDark); K.box(1.1, 1.8, 0.1, x, 0.9, z + 2.02, '#7A5A3E'); blockAt(I, root, x, z, 2.9); });
      I.clearZones.push({ x: c.at[0], z: c.at[1], r: 15 });
      return root;
    },
    'food-court'(I, c, K) {
      const root = placeRoot(I, c);
      paveDisc(I, c.at[0], c.at[1], 8.5);
      K.box(6, 3, 2.6, 0, 1.5, -7, '#FFF4E6'); K.box(6.6, 0.3, 3.2, 0, 3.15, -7, '#F4A04A'); K.box(4.4, 0.7, 0.15, 0, 3.7, -5.7, PAL.gold);
      blockAt(I, root, 0, -7, 3.2);
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * TAU + 0.3, x = Math.cos(a) * 4.6, z = Math.sin(a) * 4.6 + 0.6;
        K.cyl(1.4, 1.4, 0.1, x, 0.8, z, PAL.cream, { tess: 12 }); K.cyl(0.1, 0.1, 2.8, x, 1.4, z, '#C9CFDD', { tess: 6 }); K.cyl(0, 3.6, 0.9, x, 2.9, z, PAL.gondola[k], { tess: 8 });
        for (const s of [-1, 1]) K.cyl(0.6, 0.6, 0.5, x + s * 1.1, 0.25, z, '#C9A77A', { tess: 8 });
        I.obstacles.push({ x: c.at[0] + rotY(x, z, root.rotation.y)[0], z: c.at[1] + rotY(x, z, root.rotation.y)[1], rx: 0.9, rz: 0.9 });
      }
      return root;
    },
    'light-revolution'(I, c, K, G, A) {
      const root = placeRoot(I, c);
      K.cyl(8.4, 8.8, 0.5, 0, 0.25, 0, PAL.cream, { tess: 24 }); K.cyl(0.9, 1.1, 9, 0, 4.7, 0, '#7FB5E8', { tess: 12 });
      const spin = new B.TransformNode('lr-spin', I.scene); spin.parent = root; spin.position.y = 9.2;
      const s = shapeKit(I, 'lr-spin');
      s.cyl(0.4, 7.6, 1.8, 0, 0.9, 0, '#6C9EE0', { tess: 24 }); s.tor(7.6, 0.25, 0, 0, 0, '#FFF6EA', { tess: 24 });
      for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, ca = Math.cos(a), sa = Math.sin(a); s.bar([ca * 3.4, -0.1, sa * 3.4], [ca * 4.6, -5.4, sa * 4.6], 0.05, '#C9CFDD'); s.box(0.6, 0.12, 0.6, ca * 4.7, -5.6, sa * 4.7, PAL.gondola[k % 6], { ry: -a }); }
      s.done(spin);
      for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; G.sph(0.24, Math.cos(a) * 3.8, 9.3, Math.sin(a) * 3.8, '#FFE3B8'); }
      A.push((t, dt) => { spin.rotation.y += dt / 1000 * 0.75; });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 4.4, rz: 4.4 });
      return root;
    },
    'galaxy-swing'(I, c, K, G, A) {
      const root = placeRoot(I, c);
      for (const sx of [-3.2, 3.2]) { K.bar([sx, 0, -3.8], [sx, 14.2, 0], 0.6, '#5B6378'); K.bar([sx, 0, 3.8], [sx, 14.2, 0], 0.6, '#5B6378'); }
      K.bar([-3.6, 14.2, 0], [3.6, 14.2, 0], 0.9, '#3A3F4D'); K.box(8, 0.3, 10, 0, 0.15, 0, PAL.stone);
      const arm = new B.TransformNode('gs-arm', I.scene); arm.parent = root; arm.position.y = 14.2;
      const disc = new B.TransformNode('gs-disc', I.scene); disc.parent = arm; disc.position.y = -10.8;
      const a1 = shapeKit(I, 'gs-arm'); a1.bar([0, 0, 0], [0, -10.4, 0], 0.9, '#8E7CC3'); a1.done(arm);
      const d1 = shapeKit(I, 'gs-disc'); d1.cyl(5, 5, 0.4, 0, 0, 0, '#C9BAEE', { tess: 24 }); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; d1.box(0.7, 0.8, 0.6, Math.cos(a) * 2.2, 0.55, Math.sin(a) * 2.2, PAL.gondola[k % 6], { ry: -a }); } d1.done(disc);
      A.push((t, dt) => { arm.rotation.x = Math.sin(t * 0.62) * 1.05; disc.rotation.y += dt / 1000 * 1.1; });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 5.2, rz: 5.2 });
      return root;
    },
    'magic-teacup'(I, c, K, G, A) {
      const root = placeRoot(I, c);
      K.cyl(12.6, 12.8, 0.4, 0, 0.2, 0, '#F6E7F0', { tess: 32 }); K.tor(12.6, 0.35, 0, 0.4, 0, PAL.coral, { tess: 40 });
      const disc = new B.TransformNode('tc-disc', I.scene); disc.parent = root; disc.position.y = 0.4;
      const pot = shapeKit(I, 'tc-pot'); pot.sph(2.4, 0, 1.3, 0, '#9FD2F2'); pot.sph(0.9, 0, 2.6, 0, '#FFF6EA'); pot.bar([0.9, 1.2, 0], [1.9, 2.0, 0], 0.35, '#9FD2F2'); pot.done(disc);
      const cups = [];
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * TAU, cup = new B.TransformNode('tc-cup' + k, I.scene); cup.parent = disc; cup.position.set(Math.cos(a) * 3.9, 0, Math.sin(a) * 3.9);
        const s = shapeKit(I, 'tc-cup' + k);
        s.cyl(2.4, 2.4, 0.12, 0, 0.06, 0, '#FFF6EA', { tess: 18 }); s.cyl(2.1, 1.3, 1.2, 0, 0.75, 0, PAL.gondola[k], { tess: 18 }); s.tor(2.1, 0.14, 0, 1.35, 0, '#FFF6EA', { tess: 18 }); s.tor(0.7, 0.14, 1.15, 0.8, 0, PAL.gondola[k], { rx: HALF, tess: 10 });
        s.done(cup); cups.push({ cup, d: k % 2 ? 1 : -1 });
      }
      A.push((t, dt) => { disc.rotation.y += dt / 1000 * 0.22; for (const q of cups) q.cup.rotation.y += q.d * dt / 1000 * 1.1; });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 6.6, rz: 6.6 });
      return root;
    },
    'sky-flyer'(I, c, K, G, A) {
      const root = placeRoot(I, c);
      K.cyl(3.2, 3.6, 0.6, 0, 0.3, 0, PAL.cream, { tess: 16 }); K.cyl(0.9, 1.1, 6.6, 0, 3.6, 0, PAL.gold, { tess: 12 }); K.sph(1.4, 0, 7.1, 0, '#E5534B');
      const spin = new B.TransformNode('sf-spin', I.scene); spin.parent = root; spin.position.y = 6.3;
      const s = shapeKit(I, 'sf-spin');
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * TAU, ca = Math.cos(a), sa = Math.sin(a), px = ca * 5.6, pz = sa * 5.6, ry = -a;
        s.bar([0, 0, 0], [px, -2.8, pz], 0.12, '#C9CFDD');
        s.box(0.7, 0.6, 1.8, px, -3.2, pz, PAL.gondola[k % 6], { ry: ry + HALF }); s.box(2.3, 0.08, 0.6, px, -3.0, pz, '#FFF6EA', { ry: ry + HALF });
      }
      s.done(spin);
      A.push((t, dt) => { spin.rotation.y += dt / 1000 * 0.8; spin.position.y = 6.3 + Math.sin(t * 0.9) * 0.6; });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 6.6, rz: 6.6 });
      return root;
    },
    'sky-cruise'(I, c, K, G, A) {
      const a = c.at, b = c.to || [a[0] + 40, a[1] + 40], H = 28;
      const dir = [b[0] - a[0], b[1] - a[1]], len = Math.hypot(dir[0], dir[1]), ux = dir[0] / len, uz = dir[1] / len, px = -uz, pz = ux;
      for (const [sx, sz] of [a, b]) {
        K.box(5, 3.2, 4, sx - ux * 2.4, 1.6, sz - uz * 2.4, PAL.cream, { ry: yawOf(ux, uz) }); K.box(5.6, 0.35, 4.6, sx - ux * 2.4, 3.3, sz - uz * 2.4, PAL.mint, { ry: yawOf(ux, uz) });
        for (const [ox, oz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) K.bar([sx + ox * 1.3, 0, sz + oz * 1.3], [sx + ox * 0.5, H, sz + oz * 0.5], 0.62, '#C3CADB');   // 철탑 다리: 가늘면 테두리 선 둘이 붙어 검은 줄 → 굵고 밝게(기획/28 B 2차)
        K.box(1.6, 0.4, 1.6, sx, H, sz, '#5B6378'); K.tor(2.2, 0.2, sx, H + 0.6, sz, '#6B7390', { rx: HALF, ry: yawOf(ux, uz) });
        I.obstacles.push({ x: sx - ux * 1.2, z: sz - uz * 1.2, rx: 3.4, rz: 3.4 });
      }
      const cableAt = (u, side) => { const sag = Math.sin(u * Math.PI) * 4; return [a[0] + dir[0] * u + px * side * 0.9, H + 0.4 - sag, a[1] + dir[1] * u + pz * side * 0.9]; };
      // 케이블: 가는 관에 테두리 선(toon)이 양쪽으로 붙어 두꺼운 검은 줄로 보이던 것 → 빛을 안 받는 쇠빛 한 메시(테두리 선 대상에서 빠짐, 기획/28 B 2차)
      const cab = shapeKit(I, 'sky-cable');
      for (const side of [-1, 1]) { const pts = []; for (let k = 0; k <= 24; k++) pts.push(cableAt(k / 24, side)); cab.tube(pts, 0.07, '#FFFFFF', 6); }
      const cm = new B.StandardMaterial('sky-cable', I.scene); cm.disableLighting = true; cm.diffuseColor = C3.Black(); cm.specularColor = C3.Black(); cm.emissiveColor = hex('#9AA3BA');
      freezeUnder(cab.done(null, cm));
      const cabs = [];
      for (let k = 0; k < 6; k++) {
        const node = new B.TransformNode('cruise-cab' + k, I.scene), s = shapeKit(I, 'cruise-cab' + k);
        s.box(1.7, 1.5, 1.7, 0, -2.6, 0, PAL.gondola[k % 6]); s.box(1.9, 0.25, 1.9, 0, -1.75, 0, '#FFF6EA'); s.box(1.72, 0.6, 1.2, 0, -2.4, 0, '#BFE6F5'); s.bar([0, -1.6, 0], [0, 0, 0], 0.1, '#5B6378');
        s.done(node); cabs.push({ node, side: k % 2 ? 1 : -1, ph: Math.floor(k / 2) / 3 });
      }
      A.push(t => {
        for (const q of cabs) {
          let u = (t * 0.008 + q.ph) % 1; if (q.side < 0) u = 1 - u;
          const p = cableAt(u, q.side); q.node.position.set(p[0], p[1], p[2]); q.node.rotation.y = yawOf(ux, uz);
        }
      });
      return null;
    },
    lighthouse(I, c, K, G, A) {
      const root = placeRoot(I, c, { outward: true }), gy = Math.max(groundY(c.at[0], c.at[1]), -0.3);
      root.position.y = gy;
      for (const [x, z, r] of [[0, 0, 3.4], [2.6, 1.6, 1.8], [-2.2, 2.2, 1.6], [1.2, -2.6, 1.5]]) K.ico(r, x, 0.2, z, '#9A9284', 1, 0.6, 1);
      for (let k = 0; k < 8; k++) { const d0 = 3.8 - k * 0.16; K.cyl(d0 - 0.16, d0, 2, 0, 1.6 + k * 2, 0, k % 2 ? '#F5F1EA' : '#D8574A', { tess: 16 }); }
      K.tor(3.4, 0.25, 0, 17.6, 0, '#3A3F4D', { tess: 20 }); K.cyl(3.2, 3.2, 0.3, 0, 17.6, 0, '#3A3F4D', { tess: 20 });
      G.cyl(2.0, 2.0, 1.6, 0, 18.6, 0, '#FFE8B0'); K.cyl(0, 2.8, 1.6, 0, 20.2, 0, '#D8574A', { tess: 16 });
      const beamN = new B.TransformNode('lh-beam', I.scene); beamN.parent = root; beamN.position.y = 18.6;
      const bm = MB.CreateCylinder('lh-beam', { diameterTop: 0.6, diameterBottom: 5, height: 30, tessellation: 12 }, I.scene);
      bm.rotation.x = HALF; bm.position.z = 15.5; bm.parent = beamN; bm.material = I.beamMat; bm.isPickable = false;
      A.push(t => { beamN.rotation.y = t * 0.55; });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 3.6, rz: 3.6 });
      return root;
    },
    'mirror-lake'(I, c, K, G, A, F) {
      const root = placeRoot(I, c, { yaw: 0 }), RX = 15, RZ = 11;
      waterDisc(I, root, 0, 0, RX, RZ, 0.05);
      const rim = []; for (let k = 0; k <= 64; k++) { const a = k / 64 * TAU; rim.push([Math.cos(a) * RX, 0.15, Math.sin(a) * RZ]); } K.tube(rim, 0.4, PAL.stone, 6);
      const ix = 5, iz = 2;
      K.ico(3.4, ix, -0.6, iz, '#7EA862', 1, 0.3, 1);
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; K.cyl(0.25, 0.25, 2.6, ix + Math.cos(a) * 1.7, 1.6, iz + Math.sin(a) * 1.7, '#B8693F', { tess: 6 }); }
      K.cyl(3.8, 3.8, 0.3, ix, 0.35, iz, PAL.wood, { tess: 6 }); K.cyl(0.3, 4.8, 1.5, ix, 3.6, iz, '#B8693F', { tess: 6 });
      for (let k = 0; k <= 8; k++) { const u = k / 8, x = lerp(1, ix - 0.6, u), z = lerp(-RZ + 0.2, iz - 3.0, u), y = 0.3 + Math.sin(u * Math.PI) * 1.4; K.box(2.2, 0.2, 1.4, x, y, z, PAL.cream, { rx: -Math.cos(u * Math.PI) * 0.45 }); }
      for (const off of [-1.1, 1.1]) { const pts = []; for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push([lerp(1, ix - 0.6, u) + off, 1.2 + Math.sin(u * Math.PI) * 1.4, lerp(-RZ + 0.2, iz - 3.0, u)]); } K.tube(pts, 0.08, '#E6BF72', 4); }
      K.box(4, 0.3, 3, -7, 0.35, -RZ + 0.6, PAL.wood);
      K.cyl(0.9, 1.2, 4, -RX + 1, 2, -6, '#80624A', { tess: 8 }); K.ico(3.0, -RX + 1, 4.8, -6, '#9DBF63', 1, 1.3, 1);
      const swans = [];
      for (let k = 0; k < 2; k++) {
        const node = new B.TransformNode('swan' + k, I.scene); node.parent = root;
        const s = shapeKit(I, 'swan' + k); s.sph(1.4, 0, 0.45, 0, '#FFFFFF', 1, 0.7, 1.5); s.bar([0, 0.6, 0.5], [0, 1.7, 0.9], 0.3, '#FFFFFF'); s.sph(0.45, 0, 1.85, 1.05, '#FFFFFF'); s.box(0.15, 0.12, 0.35, 0, 1.8, 1.4, '#F4A04A'); s.done(node);
        swans.push({ node, ph: k * Math.PI });
      }
      A.push(t => { for (const q of swans) { const a = t * 0.09 + q.ph; q.node.position.set(-5 + Math.cos(a) * 5, 0.05, -1 + Math.sin(a) * 4.5); q.node.rotation.y = yawOf(-Math.sin(a), Math.cos(a)); } });
      for (let k = 0; k < 30; k++) { const a = k / 30 * TAU; if (Math.abs(angDiff(a, -HALF)) < 0.35) continue; F.push([c.at[0] + Math.cos(a) * (RX + 1.4), 0.3, c.at[1] + Math.sin(a) * (RZ + 1.4), ['#F6B2C5', '#FFFFFF', '#C9BAEE'][k % 3]]); }
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: RX + 0.2, rz: RZ + 0.2, fence: false });
      return root;
    },
    'splash-river'(I, c, K, G, A) {
      const root = placeRoot(I, c);
      K.ico(6, 0, 1.5, -1, '#9C8B6C', 1, 0.75, 1); K.ico(4.4, 0.6, 6, -1.4, '#A89A82', 1, 0.8, 1); K.ico(2.8, 0.2, 10, -1.2, '#B4A890', 1, 0.9, 1);
      for (const [x, z] of [[-3, 2], [3.5, 1.2], [-1, -4]]) K.ico(1.6, x, 6.8, z, PAL.leaf[0], 1, 0.7, 1);
      const loopPts = []; for (let k = 0; k <= 72; k++) { const a = k / 72 * TAU; loopPts.push([Math.cos(a) * 11, 0, Math.sin(a) * 7.5]); }
      const wpts = loopPts.map(p => { const w = toWorld(root, p[0], p[2]); return new V3(w[0], 0, w[1]); });
      const water = ribbonStrip(I.scene, wpts, 2.2, 0.32, 2, 'splash-water'); water.material = I.wideWater; freezeUnder(water); water.isPickable = false;
      for (const off of [-1.3, 1.3]) K.tube(loopPts.map(p => { const l = Math.hypot(p[0], p[2]) || 1; return [p[0] + p[0] / l * off, 0.4, p[2] + p[2] / l * off]; }), 0.22, '#B8AA95', 4);
      K.box(2.0, 0.25, 9, 0, 4.6, 6.2, '#7FC6D9', { rx: 0.95 }); for (const sx of [-1.1, 1.1]) K.box(0.25, 0.8, 9, sx, 4.9, 6.2, '#9C8B6C', { rx: 0.95 });
      const logs = [];
      for (let k = 0; k < 3; k++) { const node = new B.TransformNode('log' + k, I.scene); node.parent = root; const s = shapeKit(I, 'log' + k); s.cyl(1.1, 1.1, 2.6, 0, 0.55, 0, '#8A6440', { rx: HALF, tess: 8 }); s.box(0.8, 0.3, 1.8, 0, 1.0, 0, '#B98A5C'); s.done(node); logs.push({ node, ph: k / 3 }); }
      A.push(t => { for (const q of logs) { const a = (t * 0.05 + q.ph) * TAU; q.node.position.set(Math.cos(a) * 11, 0.1, Math.sin(a) * 7.5); q.node.rotation.y = yawOf(-Math.sin(a) * 11, Math.cos(a) * 7.5); } });
      I.obstacles.push({ x: c.at[0], z: c.at[1], rx: 12.4, rz: 12.4 });
      return root;
    },
    'forest-camp'(I, c, K, G) {
      const root = placeRoot(I, c);
      for (let k = 0; k < 4; k++) {
        const a = k / 4 * TAU + 0.6, x = Math.cos(a) * 6.4, z = Math.sin(a) * 6.4;
        K.cyl(4.2, 4.4, 0.9, x, 0.45, z, PAL.cream, { tess: 16 }); K.cyl(0.3, 4.4, 3.4, x, 2.6, z, '#F5EEE3', { tess: 16 }); K.cyl(0.1, 0.1, 1.0, x, 4.6, z, PAL.woodDark, { tess: 6 });
        blockAt(I, root, x, z, 2.3);
      }
      for (const [x, z] of [[-10, -6], [10, -6]]) { K.box(4, 2.8, 3.4, x, 1.4, z, '#B98A5C'); K.hip(4.6, 4.0, 1.6, x, 2.8, z, '#7A5A3E'); blockAt(I, root, x, z, 2.6); }
      K.tor(2.2, 0.5, 0, 0.2, 0, '#8E8579', { tess: 16 }); G.sph(0.9, 0, 0.35, 0, '#FF9A4A');
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; K.cyl(0.5, 0.5, 1.8, Math.cos(a) * 2.6, 0.25, Math.sin(a) * 2.6, '#C9A77A', { rx: HALF, ry: -a, tess: 8 }); }
      const poles = []; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; poles.push([Math.cos(a) * 9, Math.sin(a) * 9]); K.cyl(0.14, 0.14, 3.2, poles[k][0], 1.6, poles[k][1], PAL.woodDark, { tess: 6 }); }
      for (let k = 0; k < 6; k++) { const p = poles[k], q = poles[(k + 1) % 6]; for (let j = 1; j < 8; j++) { const u = j / 8; G.sph(0.16, lerp(p[0], q[0], u), 3.1 - Math.sin(u * Math.PI) * 0.6, lerp(p[1], q[1], u), '#FFE3B8'); } }
      for (let k = 0; k < 28; k++) { const a = k / 28 * TAU; if (Math.abs(angDiff(a, HALF)) < 0.25) continue; K.cyl(0.18, 0.18, 1.0, Math.cos(a) * 11.5, 0.5, Math.sin(a) * 11.5, '#8A6440', { tess: 5 }); }
      I.clearZones.push({ x: c.at[0], z: c.at[1], r: 12.5 });
      return root;
    }
  };

  function waterDisc(I, parent, x, z, rx, rz, y) {
    const d = MB.CreateDisc('wdisc', { radius: 1, tessellation: 48 }, I.scene);
    d.rotation.x = HALF; d.scaling.set(rx, rz, 1); d.position.set(x, y, z); d.parent = parent;
    d.material = I.wideWater; d.isPickable = false;
    I.wideWaterMeshes.push(d);
    return d;
  }
  function paveDisc(I, x, z, r) {
    const pad = MB.CreateDisc('wpave', { radius: r, tessellation: 48 }, I.scene); pad.rotation.x = HALF; pad.position.set(x, 0.03, z);
    (I.edgeDiscs = I.edgeDiscs || []).push([x, z, r]);
    pad.bakeCurrentTransformIntoVertices();
    const uv = pad.getVerticesData(B.VertexBuffer.PositionKind).reduce((a, v, i, arr) => { if (i % 3 === 0) a.push(arr[i] / 2.4, arr[i + 2] / 2.4); return a; }, []);
    pad.setVerticesData(B.VertexBuffer.UVKind, uv);
    I.widePaves.push(pad);
    return pad;
  }

  // 넓힌 섬의 길 — 광장 · 기존 길에서 장소들로 (회사 지도 방향대로)
  const WIDE_PATHS = [
    [[[0, -44], [0, -70], [0, -97]], 7],
    [[[0, -64], [-10, -65], [-17, -66]], 3.2], [[[0, -90], [-14, -97], [-27, -102]], 3.2], [[[-27, -102], [-46, -98], [-62, -90], [-70, -76]], 3.2],
    [[[0, -84], [10, -87], [16, -88]], 3.2], [[[0, -100], [16, -104], [30, -108]], 3.2],
    [[[6, -44], [24, -46], [44, -48]], 3.4], [[[44, -48], [46, -62], [60, -64], [76, -58], [84, -46]], 3.2], [[[60, -64], [64, -77]], 3.0],
    [[[20, -4], [30, -4], [44, -6], [60, -8], [80, -8], [104, -8], [118, -8]], 3.6], [[[12, -21], [18, -26]], 3.0],
    [[[44, -6], [60, 8], [66, 30], [68, 58]], 3.2], [[[68, 58], [66, 80], [56, 84], [42, 86]], 3.0],
    [[[2, 19], [2, 44]], 3.6], [[[4, 55], [14, 62], [20, 64]], 3.0], [[[-4, 55], [-10, 59]], 3.0],
    [[[2, 40], [-14, 42], [-30, 46]], 3.2], [[[-30, 46], [-44, 45], [-46, 44]], 3.0], [[[-30, 46], [-34, 66], [-31, 88]], 3.0], [[[-34, 66], [-50, 80], [-57, 87]], 3.0], [[[-44, 48], [-56, 60], [-61, 65]], 3.0],
    [[[-14, -14], [-24, -28], [-28, -33]], 3.2], [[[-24, -28], [-44, -26], [-60, -28], [-63, -30]], 3.2],
    [[[-60, -28], [-58, -6], [-60, 0]], 3.0], [[[-58, -6], [-74, -14], [-90, 0], [-94, 18]], 3.0]
  ];

  function buildWideIsland(I) {
    const scene = I.scene, cards = ((DL.ISLAND && DL.ISLAND.places) || []).filter(c => c.kind && c.at);
    I.vcMat = mat(scene, 'wide-vc', '#FFFFFF', { spec: 0.03 });
    I.wideGlowMat = glowMat(scene, 'wide-glow', '#FFE2A8', 0.85);
    I.ledMat = glowMat(scene, 'stage-led', PAL.holo, 0.55);
    I.dirtMat = mat(scene, 'dirt', '#C9A77A', { spec: 0, zOffset: -2 });
    I.jetMat = mat(scene, 'jet', '#CDEFFF', { spec: 0.4, alpha: 0.55, emissive: '#3A6E80' });
    I.beamMat = glowMat(scene, 'lh-beam', '#FFE8B0', 0.5); I.beamMat.alpha = 0.16; I.beamMat.alphaMode = B.Constants.ALPHA_ADD; I.beamMat.backFaceCulling = false;
    I.wideWater = waterMat(scene, 'wide-water', { deep: '#2E6E78', shallow: '#4FA3A3', sparkle: 0.7, scale: 1.6, zOffset: -3 });
    I.waterMats.push(I.wideWater);
    I.wideWaterMeshes = []; I.widePaves = []; I.clearZones = []; I.wideAnim = [];
    const F = [];
    const built = new Set(['ferris-hill', 'coaster', 'harmonia', 'carousel', 'safari', 'fountain', 'tree']);   // 원래 있던 섬 (자리 그대로)
    I.placeLabels = [];
    for (const c of cards) {
      I.placeLabels.push({ id: c.id, name: c.name, x: c.at[0], z: c.at[1], y: c.h || 6 });
      if (c.id === 'sky-cruise' && c.to) I.placeLabels.push({ id: c.id + '-to', name: c.name, x: c.to[0], z: c.to[1], y: c.h || 6 });
      if (built.has(c.id) || !PLACE_BUILD[c.id]) continue;
      // 장소마다 한 덩어리: 정적 도형은 장소 뿌리에 붙여 합치고, 움직이는 것은 따로
      const k = shapeKit(I, 'pl-' + c.id), g = shapeKit(I, 'plg-' + c.id);
      const root = PLACE_BUILD[c.id](I, c, k, g, I.wideAnim, F);
      freezeUnder(k.done(root));
      const gm = g.done(root, I.wideGlowMat); if (gm) { freezeUnder(gm); markGlow(gm, 0.6); }
      if (c.r) I.clearZones.push({ x: c.at[0], z: c.at[1], r: c.r + 1.5 });
      if (root) root.getChildMeshes().forEach(m => { if (!m.isWorldMatrixFrozen && !(m.parent && m.parent !== root)) freezeUnder(m); });
    }
    // 꽃 (정점 색 대신 thin instance 색)
    if (F.length) {
      const flower = MB.CreateSphere('wide-flower', { diameter: 0.34, segments: 4 }, scene);
      flower.material = mat(scene, 'wide-flower', '#FFFFFF', { spec: 0.05 }); flower.isPickable = false;
      const fb = new Float32Array(F.length * 16), fc = new Float32Array(F.length * 4);
      F.forEach(([x, y, z, col], k) => { composeTo(fb, k, 1, 0.8, 1, 0, 0, 0, x, y, z); const cc = hex(col); fc.set([cc.r, cc.g, cc.b, 1], k * 4); });
      setThin(flower, fb, fc); flower.freezeWorldMatrix();
      I.dress.wideFlowers = { list: F, clay: [flower] };   // [x, y, z, 색] — island-dress.js 가 꽃 키트(보라 · 빨강 · 노랑)로 바꾼다
    }
    // 길 · 정문 광장
    const edgeLines = [];
    const strips = WIDE_PATHS.map(([pts, w], i) => { const p = smoothPath(pts, 0.8); I.pathLines.push(p); edgeLines.push([p, w]); return ribbonStrip(scene, p, w, 0.034, 2.4, 'wpath' + i); });
    pathEdges(I, edgeLines, 'wide-path-edges');
    paveDisc(I, 0, -110, 11);
    const paths = merge(strips.concat(I.widePaves), 'wide-paths', I.pathMat || mat(scene, 'wide-pave', '#FFFFFF', { spec: 0.02, tex: pavingTex(scene), zOffset: -2 }));
    paths.receiveShadows = true; paths.metadata = { walk: true }; paths.freezeWorldMatrix();
    I.walkables.push(paths);
    I.wideWaterMeshes.forEach(m => { m.computeWorldMatrix(true); m.freezeWorldMatrix(); I.glow.addExcludedMesh(m); });
    // 넓힌 섬의 걷는 지점 (지도에서 고르면 여기로 걸어간다) — buildIslandScene 이 ctl.points 에 합친다
    I.placePoints = {};
    for (const c of cards) {
      const [x, z] = c.at, d = Math.hypot(x - L.plaza[0], z - L.plaza[1]) || 1, back = (c.r || 0) + 2.6;
      I.placePoints['place:' + c.id] = [x - (x - L.plaza[0]) / d * back, z - (z - L.plaza[1]) / d * back];
    }
  }

  /* ═════════════════════════════ 9. 아바타 · 오버레이 ═════════════════════════════
     도로버스 마이룸 아바타: 캡슐 몸 + 안테나 + 짧은 팔다리. 이름표·말풍선은 HTML(#world-overlay) */
  function makeAvatar(ctl, id, color, castIdx) {
    const scene = ctl.scene;
    const root = new B.TransformNode('av-' + id, scene);
    const body = new B.TransformNode('avb-' + id, scene); body.parent = root;
    const c = hex(color || PAL.me);
    const mBody = new B.StandardMaterial('avm-' + id, scene);
    mBody.diffuseColor = c; mBody.specularColor = new C3(0.2, 0.2, 0.2); mBody.specularPower = 26; mBody.emissiveColor = c.scale(0.12);
    const mDark = new B.StandardMaterial('avd-' + id, scene);
    mDark.diffuseColor = c.scale(0.8); mDark.specularColor = new C3(0.1, 0.1, 0.1); mDark.emissiveColor = c.scale(0.08);
    const up = MB.CreateCapsule('u', { radius: 0.4, height: 1.02, tessellation: 18, capSubdivisions: 6 }, scene); up.position.y = 1.07;
    const low = MB.CreateCapsule('l', { radius: 0.355, height: 0.66, tessellation: 18, capSubdivisions: 5 }, scene); low.position.y = 0.46;
    const cap = MB.CreateCylinder('c', { diameter: 0.22, height: 0.07, tessellation: 12 }, scene); cap.position.y = 1.585;
    const stem = MB.CreateCylinder('s', { diameter: 0.045, height: 0.36, tessellation: 6 }, scene); stem.position.y = 1.77;
    const ball = MB.CreateSphere('b', { diameter: 0.13, segments: 8 }, scene); ball.position.y = 1.97;
    const bodyMesh = merge([up, low, cap, stem, ball], 'avbody-' + id, mBody, body);
    const seam = MB.CreateTorus('seam', { diameter: 0.73, thickness: 0.07, tessellation: 24 }, scene); seam.position.y = 0.73;
    const seamMesh = merge([seam], 'avseam-' + id, mDark, body);
    const visor = MB.CreateSphere('v', { diameterX: 0.58, diameterY: 0.36, diameterZ: 0.22, segments: 12 }, scene);
    visor.position.set(0, 1.2, 0.32); visor.parent = body; visor.material = ctl.mats.visor;
    const eL = MB.CreateSphere('e', { diameter: 0.085, segments: 6 }, scene); eL.position.set(-0.11, 1.22, 0.425);
    const eR = MB.CreateSphere('e', { diameter: 0.085, segments: 6 }, scene); eR.position.set(0.11, 1.22, 0.425);
    const eyes = merge([eL, eR], 'aveyes-' + id, ctl.mats.eye, body);
    const arms = [-1, 1].map(sx => {
      const pv = new B.TransformNode('arm', scene); pv.parent = body; pv.position.set(sx * 0.42, 1.0, 0); pv.rotation.z = sx * 0.14;
      const a = MB.CreateCylinder('a', { diameter: 0.06, height: 0.42, tessellation: 6 }, scene); a.position.y = -0.21;
      const hnd = MB.CreateSphere('h', { diameter: 0.12, segments: 6 }, scene); hnd.position.y = -0.44;
      const m = merge([a, hnd], 'avarm', mDark, pv); m.isPickable = false;
      return pv;
    });
    const feet = [-1, 1].map(sx => {
      const f = MB.CreateSphere('f', { diameterX: 0.2, diameterY: 0.13, diameterZ: 0.27, segments: 8 }, scene);
      f.position.set(sx * 0.16, 0.065, 0.03); f.parent = root; f.material = mDark; f.isPickable = false;
      return f;
    });
    const blob = MB.CreateGround('blob', { width: 1.25, height: 1.25 }, scene);
    blob.position.y = 0.035; blob.parent = root; blob.material = ctl.mats.blob; blob.isPickable = false;
    [bodyMesh, seamMesh, visor, eyes].forEach(m => { m.isPickable = false; });
    ctl.sg.addShadowCaster(bodyMesh);
    const av = { root, body, arms, feet, mats: [mBody, mDark], phase: Math.random() * 6, walkK: 0, sitK: 0, hopY: 0, seed: Math.random() * 10,
      clay: [bodyMesh, seamMesh, visor, eyes].concat(arms, feet), M: null, anim: '', act: null, actT: 0 };
    wearModel(ctl, av, castIdx || 0, color || PAL.me);
    return av;
  }
  /* KayKit 아이로 갈아입기 (기획/28 B · js/models.js · 출처 assets/cc0/CREDITS.md) — 토벌 파티와 같은 몸 표(DL.Models.CAST: 0 = 나 마법사 ·
     1 도적 · 2 기사 · 3 모자 벗은 마법사)와 같은 옷 물들이기라, 섬에서 본 아이가 토벌에서도 같은 모습이다. 찰흙 몸은 모델이 뜨면 숨긴다
     (못 읽으면 그대로 · 오류 없이). 키 ≈ 2.4 × 0.88 ≈ 2.1 = 찰흙 머리 끝 → 이름표 · 말풍선 자리(2.32) 그대로. 그림자 원판(blob)은 둔다.
     ?models=off 면 찰흙 그대로(전후 비교 · 느린 컴퓨터) */
  const AV_MODEL_S = 0.72 * 1.22;
  const MODELS_OFF = typeof location !== 'undefined' && /[?&]models=off\b/.test(location.search);
  function wearModel(ctl, av, castIdx, color) {
    av.castIdx = castIdx; av.color = color;
    if (MODELS_OFF || !DL.Models || !DL.Models.ok()) return;
    const C = DL.Models.CAST, cast = C[castIdx % C.length], gen = av.wearGen = (av.wearGen || 0) + 1;
    av.modelP = DL.Models.character(ctl.scene, cast.model, { color, hide: cast.hide }).then(M => {
      if (av.gone || av.wearGen !== gen) { M.dispose(); return; }   // 그 사이 버려졌거나 다른 색으로 또 갈아입는 중
      if (av.M) { try { av.M.dispose(); } catch (e) { /* */ } av.hold.dispose(); ctl.modelAvatars--; }
      const hold = new B.TransformNode('avk', ctl.scene); hold.parent = av.body; hold.scaling.setAll(AV_MODEL_S);
      M.root.parent = hold;
      M.meshes.forEach(m => { m.receiveShadows = true; ctl.sg.addShadowCaster(m, false); });
      av.clay.forEach(m => m.setEnabled(false));
      av.M = M; av.hold = hold; av.anim = ''; av.animG = null;
      DL.Models.play(av, 'Idle', true, 1);
      ctl.modelAvatars = (ctl.modelAvatars || 0) + 1;
    }).catch(() => { /* 이 아이는 찰흙 그대로 */ });
  }
  // 내 색이 바뀌면(로그인 · 시연 시작) 모델 옷도 다시 물들인다 — 같은 색이면 아무것도 안 함
  function recolorModel(ctl, av, color) {
    if (!av || av.color === color) return;
    wearModel(ctl, av, av.castIdx || 0, color);
  }
  // 동작 한 번: kind = DL.Models.ACT 의 열쇠(basic · bubble · whirl · tide · hurt · dash · cheer · use)
  function actAvatar(av, kind) {
    const a = av && DL.Models && DL.Models.ACT[kind];
    if (!a || !av.M) return false;
    av.act = a; av.actKind = kind; av.actT = a[1]; av.restart = true;
    return true;
  }
  // 모델 아이의 동작: 앉기 > 구르기 > 스킬 · 감정표현 > 달리기 > 쉬기 (토벌 raid-3d.js modelAnim 과 같은 순서)
  function animModel(av, dt, moving, speedK) {
    const s = dt / 1000;
    av.actT = Math.max(0, av.actT - s); av.dodgeT = Math.max(0, (av.dodgeT || 0) - s);
    let want = 'Idle', loop = true, speed = 1;
    const act = av.actT > 0 ? av.act : null;
    if (av.sitK > 0.5) want = 'Sit_Chair_Idle';
    else if (av.dodgeT > 0) { want = 'Dodge_Forward'; loop = false; const g = av.M.anims.Dodge_Forward; speed = g ? (g.to - g.from) / 60 / Math.max(0.15, av.dodgeDur || 0.28) : 1; }
    else if (act && !(av.actKind === 'basic' && moving) && !(av.actKind === 'dash' && !moving)) { want = act[0]; loop = av.actKind === 'dash'; speed = act[2]; }
    else if (moving) { want = 'Running_A'; speed = clamp(0.8 + (speedK || 1) * 0.35, 0.8, 2.2); }
    if (want !== av.anim || av.restart) DL.Models.play(av, want, loop, speed, av.restart && act && want === act[0]);
    else if (av.animG) av.animG.speedRatio = speed;
    av.restart = false;
  }
  function disposeAvatar(av) {
    av.gone = true;
    if (av.M) { try { av.M.dispose(); } catch (e) { /* 장면과 같이 사라짐 */ } av.M = null; }
    av.root.dispose(false, false);
    av.mats.forEach(m => m.dispose());
  }
  function animAvatar(av, dt, moving, time, speedK) {
    if (av.M) {
      // 모델: 걷기 · 앉기 · 손짓은 동작(애니메이션)이 맡고, 몸은 뛰기(hop) · 의자 높이만
      av.walkK += ((moving ? 1 : 0) - av.walkK) * (1 - Math.exp(-dt * 0.012));
      av.body.position.y = av.hopY + av.sitK * AV_SIT_Y;
      av.body.rotation.x = 0;
      animModel(av, dt, moving, speedK);
      return;
    }
    const k = 1 - Math.exp(-dt * 0.012);
    av.walkK += ((moving ? 1 : 0) - av.walkK) * k;
    if (moving) av.phase += dt * 0.0115;
    const w = av.walkK, s = Math.sin(av.phase), sit = av.sitK;
    const idle = Math.sin(time * 0.0021 + av.seed) * 0.014 * (1 - w);
    av.body.position.y = (Math.abs(s) * 0.085 * w + idle) * (1 - sit) + sit * 0.46 + av.hopY;
    av.body.rotation.x = 0.07 * w * (1 - sit);
    av.arms[0].rotation.x = s * 0.75 * w + sit * -0.5;
    av.arms[1].rotation.x = -s * 0.75 * w + sit * -0.5;
    for (let i = 0; i < 2; i++) {
      const f = av.feet[i], sg = i ? -1 : 1;
      f.position.z = 0.03 + sg * s * 0.16 * w + sit * 0.34;
      f.position.y = 0.065 + Math.max(0, sg * s) * 0.07 * w + sit * 0.3;
    }
  }

  /* HTML 오버레이 — 이름표(진한 갈색 알약) · 말풍선(흰 둥근 상자) · 감정표현 · [도와줘](노란 알약) · 전구 툴팁 */
  const OV_CSS = `
.dlw-av{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;transform-origin:50% 100%;will-change:transform;font-family:var(--font-ui,"IBM Plex Sans KR",-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif)}
.dlw-name{background:#2B2019;color:#fff;font-weight:700;font-size:14px;line-height:1;padding:6px 14px 7px;border-radius:999px;white-space:nowrap;letter-spacing:-.01em;box-shadow:0 2px 8px rgba(20,27,51,.28)}
.dlw-bubble{position:relative;background:#fff;color:#1C2440;font-weight:500;font-size:14px;line-height:1.4;padding:8px 12px;border-radius:14px;max-width:230px;text-align:center;box-shadow:0 8px 22px rgba(20,27,51,.2);animation:dlw-pop .22s ease-out;word-break:keep-all}
.dlw-bubble::after{content:"";position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-top-color:#fff;border-bottom:0}
.dlw-help{pointer-events:auto;cursor:pointer;border:0;background:#FFC24B;color:#1C2440;font:inherit;font-weight:700;font-size:13px;line-height:1;padding:7px 12px 8px;border-radius:999px;box-shadow:0 4px 14px rgba(227,155,18,.4);animation:dlw-bob 1.4s ease-in-out infinite}
.dlw-help:focus-visible{outline:2px solid var(--dorobus,#5B8DEF);outline-offset:2px}
.dlw-emote{font-size:30px;line-height:1;animation:dlw-float 1.9s ease-out forwards}
.dlw-tip{position:absolute;left:0;top:0;pointer-events:none;background:#141B33;color:#fff;font-family:var(--font-ui,"IBM Plex Sans KR",sans-serif);font-weight:500;font-size:13px;line-height:1.35;padding:8px 12px;border-radius:12px;white-space:nowrap;box-shadow:0 8px 22px rgba(20,27,51,.3);transform-origin:50% 100%}
.dlw-tip b{display:block;color:#FFC24B;font-weight:700;font-size:12px}
.dlw-key{position:absolute;left:0;top:0;width:28px;height:28px;border-radius:8px;background:#fff;color:#1C2440;font-family:var(--font-ui,"IBM Plex Sans KR",sans-serif);font-weight:700;font-size:14px;line-height:28px;text-align:center;box-shadow:0 3px 0 #C9D2E3,0 8px 16px rgba(20,27,51,.22);pointer-events:none}
.dlw-key.off{background:#E8ECF4;color:#8A93AB}
.dlw-mark{position:absolute;left:0;top:0;background:#FFC24B;color:#1C2440;font-family:var(--font-ui,"IBM Plex Sans KR",sans-serif);font-weight:700;font-size:13px;line-height:1;padding:7px 11px 8px;border-radius:999px;white-space:nowrap;box-shadow:0 6px 16px rgba(227,155,18,.35);pointer-events:none}
.dlw-fade{position:absolute;left:0;top:0;right:0;bottom:0;background:#141B33;opacity:1;pointer-events:none}
.dlw-place{position:absolute;left:0;top:0;display:flex;align-items:center;gap:6px;pointer-events:none;background:rgba(20,27,51,.6);color:#fff;font-family:var(--font-ui,"IBM Plex Sans KR",sans-serif);font-weight:700;font-size:12px;line-height:1;padding:5px 10px 6px;border-radius:999px;white-space:nowrap;letter-spacing:-.01em}
.dlw-place i{flex:none;width:6px;height:6px;border-radius:50%;background:#FFC24B}
@keyframes dlw-pop{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes dlw-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes dlw-float{0%{transform:translateY(8px) scale(.6);opacity:0}15%{transform:translateY(0) scale(1.12);opacity:1}70%{opacity:1}100%{transform:translateY(-28px) scale(1);opacity:0}}
@media (prefers-reduced-motion: reduce){.dlw-help,.dlw-bubble,.dlw-emote{animation:none}}`;

  const OV = { root: null, ents: new Map(), fade: null, key: null, tip: null, tipUntil: 0, tipPos: new V3(), marks: [], hideAll: true };
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function ovInit(root) {
    OV.root = root;
    if (!document.getElementById('dlw-style')) { const s = el('style'); s.id = 'dlw-style'; s.textContent = OV_CSS; document.head.appendChild(s); }
    OV.key = el('div', 'dlw-key', 'E'); OV.key.style.display = 'none'; root.appendChild(OV.key);
    OV.tip = el('div', 'dlw-tip'); OV.tip.style.display = 'none'; root.appendChild(OV.tip);
    OV.fade = el('div', 'dlw-fade'); root.appendChild(OV.fade);
  }
  function ovEntity(key, scene, name, getPos, onHelp) {
    const wrap = el('div', 'dlw-av');
    const emote = el('div', 'dlw-emote'); emote.style.display = 'none';
    const bubble = el('div', 'dlw-bubble'); bubble.style.display = 'none';
    const help = el('button', 'dlw-help', '도와줘'); help.type = 'button'; help.style.display = 'none';
    help.addEventListener('click', ev => { ev.stopPropagation(); if (onHelp) onHelp(); });
    const tag = el('div', 'dlw-name', name);
    wrap.append(emote, bubble, help, tag);
    wrap.style.display = 'none';
    OV.root.insertBefore(wrap, OV.fade);
    const e = { key, scene, wrap, emote, bubble, help, tag, getPos, bubbleUntil: 0, emoteUntil: 0, shown: false, lastT: '' };
    OV.ents.set(key, e);
    return e;
  }
  function ovRemove(key) { const e = OV.ents.get(key); if (!e) return; e.wrap.remove(); OV.ents.delete(key); }
  function ovSay(e, text, ms) {
    if (!e) return;
    e.bubble.textContent = String(text == null ? '' : text);
    e.bubble.style.display = text ? '' : 'none';
    // 애니메이션 다시 시작
    e.bubble.style.animation = 'none'; void e.bubble.offsetWidth; e.bubble.style.animation = '';
    e.bubbleUntil = performance.now() + (ms == null ? 3500 : ms);
  }
  function ovEmote(e, symbol) {
    if (!e) return;
    e.emote.textContent = String(symbol || '');
    e.emote.style.display = '';
    e.emote.style.animation = 'none'; void e.emote.offsetWidth; e.emote.style.animation = '';
    e.emoteUntil = performance.now() + 1900;
  }
  const _vp = new B.Viewport(0, 0, 1, 1), _pp = new V3(), _ap = new V3();
  function project(ctl, pos) {
    const cam = ctl.scene.activeCamera;
    V3.ProjectToRef(pos, Mx.IdentityReadOnly, ctl.scene.getTransformMatrix(), _vp, _pp);
    const d = V3.Distance(cam.globalPosition, pos);
    return { ok: _pp.z > 0 && _pp.z < 1, x: _pp.x * OV.ratio, y: _pp.y * OV.ratio, d };
  }
  function ovUpdate(ctl, nowMs) {
    if (!OV.root || !ctl || !ctl.scene.activeCamera) return;
    const w = engine.getRenderWidth(), h = engine.getRenderHeight();
    ctl.scene.activeCamera.viewport.toGlobalToRef(w, h, _vp);
    OV.ratio = (engine.getRenderingCanvas().clientWidth || w) / w;
    for (const e of OV.ents.values()) {
      let show = !OV.hideAll && e.scene === ctl.name;
      if (show && e.visible === false) show = false;
      let pr = null;
      if (show) { e.getPos(_ap); pr = project(ctl, _ap); show = pr.ok && pr.d < 72; }
      if (show !== e.shown) { e.wrap.style.display = show ? '' : 'none'; e.shown = show; }
      if (e.bubbleUntil && nowMs > e.bubbleUntil) { e.bubble.style.display = 'none'; e.bubbleUntil = 0; }
      if (e.emoteUntil && nowMs > e.emoteUntil) { e.emote.style.display = 'none'; e.emoteUntil = 0; }
      if (!show) continue;
      const sc = clamp(15 / Math.max(pr.d, 0.1), 0.6, 1);
      const op = 1 - sstep(50, 72, pr.d);
      const t = `translate3d(${pr.x.toFixed(1)}px,${pr.y.toFixed(1)}px,0) translate(-50%,-100%) scale(${sc.toFixed(3)})`;
      if (t !== e.lastT) { e.wrap.style.transform = t; e.lastT = t; }
      e.wrap.style.opacity = op.toFixed(2);
      e.wrap.style.zIndex = String(2000 - Math.round(pr.d * 10));
    }
    // 핫스폿 E 표시
    const hs = HOT.cur;
    let keyShow = false;
    if (hs && !OV.hideAll && inputActive()) {
      _ap.set(hs.x, hs.y || 2.4, hs.z);
      const pr = project(ctl, _ap);
      if (pr.ok) {
        keyShow = true;
        OV.key.style.transform = `translate3d(${pr.x.toFixed(1)}px,${pr.y.toFixed(1)}px,0) translate(-50%,-100%)`;
        OV.key.classList.toggle('off', !HOT.curEnabled);
      }
    }
    if (OV.keyShown !== keyShow) { OV.key.style.display = keyShow ? '' : 'none'; OV.keyShown = keyShow; }
    // 전구 툴팁
    if (OV.tipUntil) {
      if (nowMs > OV.tipUntil || ctl.name !== 'island') { OV.tip.style.display = 'none'; OV.tipUntil = 0; }
      else {
        if (OV.tipK != null && I && I.W) wheelPointWorld(I.W, I.W.local[OV.tipK], OV.tipPos);
        const pr = project(ctl, OV.tipPos);
        if (pr.ok) { OV.tip.style.display = ''; OV.tip.style.transform = `translate3d(${pr.x.toFixed(1)}px,${(pr.y - 14).toFixed(1)}px,0) translate(-50%,-100%)`; }
        else OV.tip.style.display = 'none';
      }
    }
    placeLabelsUpdate(ctl);
    // 꼭대기 고장 표시 글
    for (const m of OV.marks) {
      const pr = project(ctl, m.pos);
      if (!pr.ok || OV.hideMarks) { m.el.style.display = 'none'; continue; }
      m.el.style.display = '';
      m.el.style.transform = `translate3d(${pr.x.toFixed(1)}px,${pr.y.toFixed(1)}px,0) translate(-50%,-100%)`;
    }
  }
  /* 장소 이름표 — 가까운 곳 몇 개만. 관람차에 타면 멀리까지 */
  function placeLabelsUpdate(ctl) {
    const L2 = ctl && ctl.placeLabels;
    if (!L2) return;
    if (!OV.places) {
      OV.places = L2.map(p => { const e = el('div', 'dlw-place'); e.append(el('i'), document.createTextNode(p.name)); e.style.display = 'none'; OV.root.insertBefore(e, OV.fade); return { p, e, on: false }; });
    }
    const on = ctl.name === 'island' && !OV.hideAll && G.active === 'island' && (G.riding || G.cineBusy === 0);
    const cam = ctl.scene.activeCamera, cp = cam.globalPosition, maxD = G.riding ? 170 : 60, limit = G.riding ? 14 : 8;
    const cand = [];
    if (on) for (const q of OV.places) { const d = Math.hypot(q.p.x - cp.x, q.p.z - cp.z); if (d < maxD && d > 5) cand.push([d, q]); }
    cand.sort((a, b) => a[0] - b[0]);
    const shown = new Set();
    for (const [d, q] of cand) {
      if (shown.size >= limit) break;
      _ap.set(q.p.x, q.p.y, q.p.z);
      const pr = project(ctl, _ap);
      if (!pr.ok) continue;
      shown.add(q);
      q.e.style.transform = `translate3d(${pr.x.toFixed(1)}px,${pr.y.toFixed(1)}px,0) translate(-50%,-100%)`;
      q.e.style.opacity = (1 - sstep(maxD * 0.7, maxD, d)).toFixed(2);
    }
    for (const q of OV.places) { const s = shown.has(q); if (s !== q.on) { q.e.style.display = s ? '' : 'none'; q.on = s; } }
  }

  /* 섬 지도 재료 — 지도 화면은 화면 쪽(ui · flow.js, M 키)이 그린다. 여기서는 3D 섬과 같은 좌표의 모양·길·장소만 내준다
     (x 오른쪽, z 앞→뒤. SVG 로 그릴 때는 y = -z) */
  function mapGeometry() {
    if (!I) return null;
    const outline = [];
    for (let k = 0; k < 96; k++) { const th = k / 96 * TAU, r = islandR(th); outline.push([Math.round(Math.cos(th) * r * 10) / 10, Math.round(Math.sin(th) * r * 10) / 10]); }
    const paths = (I.pathLines || []).map(p => p.map(q => [Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10]));
    const cards = (DL.ISLAND && DL.ISLAND.places) || [];
    const seen = new Set(), places = [];
    for (const p of I.placeLabels || []) {
      if (seen.has(p.id)) continue; seen.add(p.id);
      const c = cards.find(cc => cc.id === p.id) || {};
      places.push({ id: p.id, name: p.name, x: p.x, z: p.z, kind: c.kind || null, machine: c.machine || null });
    }
    // ?island=small(넓히기 전 섬)엔 장소 이름표가 없으니 places() 로 채운다
    if (!places.length) placesList().forEach(p => places.push({ id: p.id, name: p.name, x: p.x, z: p.z, kind: p.kind, machine: p.seat }));
    return { radius: ISL_R0, outline, paths, plaza: { x: L.plaza[0], z: L.plaza[1], r: L.plazaR }, places, signAt: { x: I.S.x, z: I.S.z } };
  }
  // 지도에서 장소를 고르면 그쪽으로 걸어간다 (앉아 있으면 일어나고, 카메라는 따라가기로)
  function walkToPlace(id) {
    const pt = I && (I.points['place:' + id] || teleportPoint(String(id || '')));
    if (!pt || G.active !== 'island' || !inputActive()) return false;
    const P = I.me;
    if (I.camMode === 'focus') returnToFollow(I, 700);
    if (P.seat) playerStand(I);
    P.target = { x: pt[0], z: pt[1] }; P.path = null; P.pendingUse = null;
    return true;
  }

  function showTip(k, line, bulb, names, lit) {
    OV.tipK = k;
    OV.tip.innerHTML = '';
    const head = el('b', null, `${line}번 줄 ${bulb}번 전구`);
    const body = names && names.length ? names.join(' · ') : (lit ? '함께 켠 불이에요' : '아직 꺼져 있어요');
    OV.tip.append(head, document.createTextNode(body));
    OV.tipUntil = performance.now() + 3200;
  }

  /* ═════════════════════════════ 10. 입력 · 카메라 ═════════════════════════════ */
  const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  const keys = { up: false, down: false, left: false, right: false };
  function clearKeys() { keys.up = keys.down = keys.left = keys.right = false; }
  function isTyping(e) {
    const t = e.target;
    if (!t || t === document.body) return false;
    const tag = t.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
  }
  function inputActive() {
    return G.ready && G.inputEnabled && !G.paused && (G.active === 'room' || G.active === 'island') && G.cineBusy === 0 && !G.riding;
  }
  function onKeyDown(e) {
    if (!G.ready || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (G.moba) return;                   // controls:'moba' — 키보드 이동 · E 는 끈다. 조작은 쓰는 쪽(moba-controls.js)이 맡는다
    const dir = KEYMAP[e.code];
    if (dir) {
      if (!inputActive()) return;
      keys[dir] = true;
      if (e.code.indexOf('Arrow') === 0) e.preventDefault();
      moveIntent();
      return;
    }
    if (e.code === 'KeyE' && !e.repeat && inputActive() && HOT.cur) { e.preventDefault(); useHot(HOT.cur); }
  }
  function onKeyUp(e) { const dir = KEYMAP[e.code]; if (dir) keys[dir] = false; }
  function moveIntent() {
    const c = ctlActive();
    if (c && c.camMode === 'focus') returnToFollow(c, 700);
    const P = c && c.me;
    if (P && P.seat) playerStand(c);
  }

  const PTR = { down: false, x: 0, y: 0, t: 0, moved: false, lastHover: 0, lx: 0, ly: 0 };
  function onPointerDown(e) {
    PTR.down = true; PTR.x = PTR.lx = e.offsetX; PTR.y = PTR.ly = e.offsetY; PTR.t = performance.now(); PTR.moved = false;
  }
  function onPointerMove(e) {
    if (PTR.down) {
      if (Math.hypot(e.offsetX - PTR.x, e.offsetY - PTR.y) > 6) PTR.moved = true;
      if (G.riding && I.ride) { I.ride.yaw -= (e.offsetX - PTR.lx) * 0.004; I.ride.pitch = clamp(I.ride.pitch + (e.offsetY - PTR.ly) * 0.003, -0.6, 0.5); }
      if (PTR.moved) { const c = ctlActive(); if (c && c.camMode === 'focus' && inputActive()) returnToFollow(c, 600); }
      PTR.lx = e.offsetX; PTR.ly = e.offsetY;
      return;
    }
    if (G.moba) return;                   // controls:'moba' — 커서 모양은 moba-controls.js 가 정한다
    const n = performance.now();
    if (n - PTR.lastHover < 90) return;
    PTR.lastHover = n;
    let pointer = false;
    if (G.active === 'island' && (inputActive() || G.riding)) {
      if (pickBulb(e.offsetX, e.offsetY)) pointer = true;
    }
    if (!pointer && inputActive()) {
      const c = ctlActive();
      const p = c.scene.pick(e.offsetX, e.offsetY, m => !!(m.metadata && m.metadata.hs) && m.isEnabled() && hotVisible(c, m.metadata.hs));
      if (p && p.hit) pointer = true;
    }
    canvas.style.cursor = pointer ? 'pointer' : '';
  }
  function onPointerUp(e) {
    if (!PTR.down) return;
    PTR.down = false;
    if (G.moba) return;                   // controls:'moba' — 왼쪽 클릭으로 걷지 않는다(오른쪽 클릭 이동은 moba-controls.js)
    if (PTR.moved || performance.now() - PTR.t > 500) return;
    onClick(e.offsetX, e.offsetY);
  }
  function onClick(x, y) {
    if (!G.ready) return;
    const c = ctlActive(); if (!c) return;
    if (G.active === 'island' && (inputActive() || G.riding)) {
      const b = pickBulb(x, y);
      if (b) {
        const names = bulbNames(b.line, b.bulb);
        const lit = I.W.lit[b.k];
        showTip(b.k, b.line, b.bulb, names, lit);
        emit('world:bulb', { machine: 'wheel', line: b.line, bulb: b.bulb, names });
        return;
      }
    }
    if (!inputActive()) return;
    if (c.camMode === 'focus') returnToFollow(c, 600);
    const p = c.scene.pick(x, y, m => m.isEnabled() && !!(m.metadata && (m.metadata.hs || m.metadata.walk || m.metadata.block)));
    if (!p || !p.hit) return;
    const md = p.pickedMesh.metadata;
    const P = c.me;
    if (md.hs && hotVisible(c, md.hs)) {
      const h = c.hot.find(hh => hh.id === md.hs);
      if (h) {
        if (Math.hypot(P.x - h.x, P.z - h.z) < h.r) useHot(h);
        else { if (P.seat) playerStand(c); P.target = { x: h.x, z: h.z }; P.pendingUse = h.id; }
        return;
      }
    }
    if (P.seat) playerStand(c);
    P.target = { x: p.pickedPoint.x, z: p.pickedPoint.z }; P.pendingUse = null;
  }
  const _rd = new V3(), _bp = new V3();
  function pickBulb(x, y) {
    if (!I || !I.W) return null;
    const W = I.W, cam = I.scene.activeCamera;
    const ray = I.scene.createPickingRay(x, y, Mx.IdentityReadOnly, cam);
    W.spin.computeWorldMatrix(true);
    const wm = W.spin.getWorldMatrix();
    let best = -1, bt = 1e9;
    for (let k = 0; k < 120; k++) {
      V3.TransformCoordinatesToRef(W.local[k], wm, _bp);
      _bp.subtractToRef(ray.origin, _rd);
      const t = V3.Dot(_rd, ray.direction);
      if (t <= 0) continue;
      const perp2 = _rd.lengthSquared() - t * t, thr = Math.max(0.42, t * 0.0105);
      if (perp2 < thr * thr && t < bt) { bt = t; best = k; }
    }
    if (best < 0) return null;
    return { k: best, line: Math.floor(best / 10) + 1, bulb: (best % 10) + 1 };
  }
  function bulbNames(line, bulb) {
    const s = DL.state || {}, bn = s.bulbNames || {};
    const v = bn[`wheel:${line}:${bulb}`];
    return Array.isArray(v) ? v.slice() : [];
  }

  /* 카메라 — 따라가는 ArcRotate 하나 + 연출용 TargetCamera 하나 (씬마다) */
  const _fp = new V3();
  function followPos(ctl, out) {
    const c = ctl.follow, t = c.target;
    return (out || _fp).set(t.x + c.radius * Math.cos(c.alpha) * Math.sin(c.beta), t.y + c.radius * Math.cos(c.beta), t.z + c.radius * Math.sin(c.alpha) * Math.sin(c.beta));
  }
  function cineBegin(ctl) {
    const sc = ctl.scene;
    if (sc.activeCamera !== ctl.cine) {
      const from = sc.activeCamera || ctl.follow;
      ctl.cine.position.copyFrom(from === ctl.follow ? followPos(ctl, new V3()) : from.position);
      ctl.cineTarget.copyFrom(from === ctl.follow ? ctl.follow.target : ctl.cineTarget);
      ctl.cine.fov = from.fov;
      ctl.cine.setTarget(ctl.cineTarget);
      sc.activeCamera = ctl.cine;
    }
  }
  const valOf = v => (typeof v === 'function' ? v() : v);
  function flyTo(ctl, pos, target, ms, o) {
    o = o || {};
    cineBegin(ctl);
    if (o.mode) ctl.camMode = o.mode;
    const p0 = ctl.cine.position.clone(), t0 = ctl.cineTarget.clone(), f0 = ctl.cine.fov;
    const f1 = o.fov || f0;
    const lift = o.lift || 0;
    const tp = new V3(), tt = new V3();
    if (reduced() && !o.force) ms = Math.min(ms, 1);
    return tween(ms, k => {
      tp.copyFrom(valOf(pos)); tt.copyFrom(valOf(target));
      V3.LerpToRef(p0, tp, k, ctl.cine.position);
      ctl.cine.position.y += Math.sin(k * Math.PI) * lift;
      V3.LerpToRef(t0, tt, k, ctl.cineTarget);
      ctl.cine.fov = lerp(f0, f1, k);
      ctl.cine.setTarget(ctl.cineTarget);
    }, o.ease || EASE.inOut);
  }
  function returnToFollow(ctl, ms) {
    if (ctl.returning) return ctl.returning;
    if (ctl.scene.activeCamera === ctl.follow) { ctl.camMode = 'follow'; return Promise.resolve(); }
    ctl.camMode = 'returning';
    const P = ctl.me;
    ctl.follow.target.set(P.x, P.y + (ctl === I ? FOLLOW.lift : 1.5), P.z);
    const pr = flyTo(ctl, () => followPos(ctl), () => ctl.follow.target, ms == null ? 900 : ms, { fov: ctl.follow.fov }).then(() => {
      ctl.scene.activeCamera = ctl.follow; ctl.camMode = 'follow'; ctl.returning = null;
    });
    ctl.returning = pr;
    return pr;
  }
  function snapFollow(ctl, alpha, beta, radius) {
    const P = ctl.me;
    ctl.follow.target.set(P.x, P.y + (ctl === I ? FOLLOW.lift : 1.5), P.z);
    if (alpha != null) ctl.follow.alpha = alpha;
    if (beta != null) ctl.follow.beta = beta;
    if (radius != null) ctl.follow.radius = radius;
    ctl.scene.activeCamera = ctl.follow; ctl.camMode = 'follow'; ctl.returning = null;
  }

  /* 카메라가 큰 건물 속으로 들어가지 않게: 원기둥 가림막 [x, z, r, y0, y1] */
  const CAM_BLOCK = [];
  function camBlocked(x, y, z) {
    for (const b of CAM_BLOCK) { if (y > b[3] && y < b[4] && (x - b[0]) * (x - b[0]) + (z - b[1]) * (z - b[1]) < b[2] * b[2]) return true; }
    return false;
  }
  function camAvoid(ctl, dt) {
    const c = ctl.follow;
    if (ctl.camFree == null) ctl.camFree = c.radius;
    if (!ctl.camPushed) ctl.camFree = c.radius;            // 막히지 않았을 땐 사용자가 정한 거리를 기억
    const t = c.target, sb = Math.sin(c.beta), cb = Math.cos(c.beta), ca = Math.cos(c.alpha), sa = Math.sin(c.alpha);
    let r = ctl.camFree;
    while (r > 4 && camBlocked(t.x + r * ca * sb, t.y + r * cb, t.z + r * sa * sb)) r -= 0.5;
    if (r < ctl.camFree - 0.01) { c.radius += (r - c.radius) * (1 - Math.exp(-dt * 0.02)); ctl.camPushed = true; }
    else if (ctl.camPushed) { c.radius += (ctl.camFree - c.radius) * (1 - Math.exp(-dt * 0.006)); if (Math.abs(c.radius - ctl.camFree) < 0.05) { c.radius = ctl.camFree; ctl.camPushed = false; } }
  }

  /* 걷기 · 충돌 */
  function collide(ctl, x, z, rad, out) {
    const obs = ctl.obstaclesLive();
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        const rx = o.rx + rad, rz = o.rz + rad;
        const dx = (x - o.x) / rx, dz = (z - o.z) / rz;
        const d2 = dx * dx + dz * dz;
        if (d2 < 1) {
          const d = Math.sqrt(d2) || 1e-4;
          x = o.x + dx / d * rx * 1.001; z = o.z + dz / d * rz * 1.001;
        }
      }
    }
    if (ctl.name === 'island') {
      const r = Math.hypot(x, z), th = Math.atan2(z, x), max = islandR(th) - 4.6;
      if (r > max) { x *= max / r; z *= max / r; }
    } else {
      x = clamp(x, -8.4, 8.4); z = clamp(z, -6.2, 5.4);
    }
    out[0] = x; out[1] = z;
    return out;
  }
  const _cxz = [0, 0];
  function stepWalker(ctl, P, dt, speed, dirX, dirZ) {
    const len = Math.hypot(dirX, dirZ);
    if (len < 1e-4) return false;
    const s = speed * dt / 1000;
    collide(ctl, P.x + dirX / len * s, P.z + dirZ / len * s, 0.45, _cxz);
    P.x = _cxz[0]; P.z = _cxz[1];
    const want = yawOf(dirX, dirZ);
    P.yaw += angDiff(P.yaw, want) * (1 - Math.exp(-dt * 0.014));
    return true;
  }
  function placeAvatar(ctl, P) {
    P.y = ctl.name === 'island' ? Math.max(groundY(P.x, P.z), -0.2) + (P.lift || 0) : 0;   // lift: 탈것 위에 올라선 높이
    P.av.root.position.set(P.x, P.y, P.z);
    P.av.root.rotation.y = P.yaw;
  }

  /* 길찾기 — 장애물(타원) 사이 보이는 점끼리 잇는 그래프 */
  function segHits(ax, az, bx, bz, o, pad) {
    const rx = o.rx + pad, rz = o.rz + pad;
    const x1 = (ax - o.x) / rx, z1 = (az - o.z) / rz, x2 = (bx - o.x) / rx, z2 = (bz - o.z) / rz;
    if (x1 * x1 + z1 * z1 < 1 || x2 * x2 + z2 * z2 < 1) return false;   // 끝점이 안에 있으면 그 장애물은 무시
    const dx = x2 - x1, dz = z2 - z1, a = dx * dx + dz * dz;
    if (a < 1e-9) return false;
    const b = 2 * (x1 * dx + z1 * dz), c = x1 * x1 + z1 * z1 - 1, disc = b * b - 4 * a * c;
    if (disc < 0) return false;
    const s = Math.sqrt(disc), t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a);
    return (t1 > 0 && t1 < 1) || (t2 > 0 && t2 < 1);
  }
  function segClear(obs, ax, az, bx, bz, pad) { for (let i = 0; i < obs.length; i++) if (segHits(ax, az, bx, bz, obs[i], pad)) return false; return true; }
  function insideAny(obs, x, z, pad) { for (const o of obs) { const dx = (x - o.x) / (o.rx + pad), dz = (z - o.z) / (o.rz + pad); if (dx * dx + dz * dz < 1) return true; } return false; }
  function buildNav(ctl) {
    const obs = ctl.obstacles.filter(o => !o.fence);
    const nodes = [];
    for (const id in ctl.points) nodes.push({ id, x: ctl.points[id][0], z: ctl.points[id][1] });
    // 섬이 넓어도 빨리: 격자 칸마다 점을 넣고, 이웃 칸끼리만 잇는다 (모든 쌍을 보지 않는다)
    const step = 7, span = Math.ceil((ISL_R0 + 6) / step) * step, cells = new Map();
    const cellKey = (x, z) => Math.floor(x / 16) + ':' + Math.floor(z / 16);
    for (let gx = -span; gx <= span; gx += step) for (let gz = -span; gz <= span; gz += step) {
      const r = Math.hypot(gx, gz);
      if (r > islandR(Math.atan2(gz, gx)) - 7) continue;
      if (insideAny(obs, gx, gz, 1.0)) continue;
      nodes.push({ id: null, x: gx, z: gz });
    }
    nodes.forEach((n, i) => { n.adj = []; const k = cellKey(n.x, n.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
    // 선분 근처 장애물만 본다
    const near = (ax, az, bx, bz) => {
      const x0 = Math.min(ax, bx) - 1, x1 = Math.max(ax, bx) + 1, z0 = Math.min(az, bz) - 1, z1 = Math.max(az, bz) + 1;
      return obs.filter(o => o.x + o.rx >= x0 && o.x - o.rx <= x1 && o.z + o.rz >= z0 && o.z - o.rz <= z1);
    };
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i], cx = Math.floor(a.x / 16), cz = Math.floor(a.z / 16);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const list = cells.get((cx + ox) + ':' + (cz + oz)); if (!list) continue;
        for (const j of list) {
          if (j <= i) continue;
          const b = nodes[j], d = Math.hypot(a.x - b.x, a.z - b.z);
          if (d > 16) continue;
          if (segClear(near(a.x, a.z, b.x, b.z), a.x, a.z, b.x, b.z, 0.6)) { a.adj.push([j, d]); b.adj.push([i, d]); }
        }
      }
    }
    ctl.nav = { nodes, obs };
  }
  function findPath(ctl, sx, sz, tx, tz) {
    const nav = ctl.nav; if (!nav) return [[tx, tz]];
    const obs = nav.obs;
    if (segClear(obs, sx, sz, tx, tz, 0.55)) return [[tx, tz]];
    const N = nav.nodes, n = N.length;
    const dist = new Float64Array(n + 2).fill(Infinity), prev = new Int32Array(n + 2).fill(-1), done = new Uint8Array(n + 2);
    const S = n, T = n + 1;
    const endAdj = [];
    for (let i = 0; i < n; i++) if (!N[i].dead && Math.hypot(N[i].x - tx, N[i].z - tz) < 22 && segClear(obs, N[i].x, N[i].z, tx, tz, 0.55)) endAdj[i] = Math.hypot(N[i].x - tx, N[i].z - tz);
    dist[S] = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < n + 2; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === T) break;
      done[u] = 1;
      if (u === S) {
        for (let i = 0; i < n; i++) {
          const d = Math.hypot(N[i].x - sx, N[i].z - sz);
          if (!N[i].dead && d < 22 && segClear(obs, sx, sz, N[i].x, N[i].z, 0.55) && d < dist[i]) { dist[i] = d; prev[i] = S; }
        }
        continue;
      }
      for (const [v, w] of N[u].adj) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
      if (endAdj[u] != null && dist[u] + endAdj[u] < dist[T]) { dist[T] = dist[u] + endAdj[u]; prev[T] = u; }
    }
    if (!isFinite(dist[T])) return [[tx, tz]];
    const out = [[tx, tz]];
    let u = prev[T];
    while (u >= 0 && u !== S) { out.unshift([N[u].x, N[u].z]); u = prev[u]; }
    return out;
  }

  /* 핫스폿 — 다가가면 'world:hotspot' {near:true}, 멀어지면 {near:false}, E·클릭이면 'world:use' */
  const HOT = { cur: null, curSig: '', curLabel: '', curEnabled: false };
  function hotVisible(ctl, id) { const h = ctl.hot.find(hh => hh.id === id); return !!h && (!h.visible || h.visible()); }
  function hotEmitOff() {
    if (HOT.cur) emit('world:hotspot', { id: HOT.cur.id, label: HOT.curLabel, near: false, enabled: HOT.curEnabled });
    HOT.cur = null; HOT.curSig = '';
  }
  function updateHotspots(ctl) {
    let best = null;
    if (ctl && G.inputEnabled && G.cineBusy === 0 && !G.riding && !ctl.me.seat && (G.active === 'room' || G.active === 'island')) {
      let bd = 1e9;
      const P = ctl.me;
      for (const h of ctl.hot) {
        if (h.visible && !h.visible()) continue;
        const d = Math.hypot(P.x - h.x, P.z - h.z);
        if (d < h.r && d < bd) { bd = d; best = h; }
      }
    }
    if (best !== HOT.cur) { hotEmitOff(); HOT.cur = best; }
    if (best) {
      const label = best.label(), en = !!best.enabled();
      const sig = label + '|' + en;
      if (sig !== HOT.curSig) { HOT.curSig = sig; HOT.curLabel = label; HOT.curEnabled = en; emit('world:hotspot', { id: best.id, label, near: true, enabled: en }); }
    }
  }
  function useHot(h) {
    if (!h || !inputActive()) return;
    if (h.visible && !h.visible()) return;
    if (!h.enabled()) { const c = ctlActive(); if (c) { c.me.av.hopY = 0; hop(c.me.av, 0.12); } return; }
    { const c = ctlActive(); if (c && !SEATS[h.id]) actAvatar(c.me.av, 'use'); }   // 모델 아이: 손 뻗어 쓰는 동작(의자는 앉는 동작이 따로)
    emit('world:use', { id: h.id });
  }
  function hop(av, h) {
    tween(380, k => { av.hopY = Math.sin(k * Math.PI) * (h || 0.35); }, EASE.linear);
  }

  /* ═════════════════════════════ 전역 상태 · 트윈 ═════════════════════════════ */
  const G = { ready: false, active: null, inputEnabled: true, cineBusy: 0, riding: false, readyPromise: null, needSync: false, bots: new Map(),
    paused: false, moba: false, signLines: null };   // 덧붙임(토벌 시연): pause() · init 의 controls:'moba' · setSign()
  const SEATS = {};
  let engine = null, canvas = null, I = null, R = null;
  const ctlActive = () => (G.active === 'room' ? R : (G.active === 'island' || G.active === 'title') ? I : null);

  const TW = [];
  function tween(ms, fn, ease) {
    return new Promise(res => {
      if (!(ms > 1)) { fn(1, 1); res(); return; }
      TW.push({ t: 0, ms, fn, ease: ease || EASE.inOut, res });
    });
  }
  function stepTweens(dt) {
    for (let i = 0; i < TW.length; i++) {
      const w = TW[i];
      w.t += dt;
      const k = Math.min(1, w.t / w.ms);
      try { w.fn(w.ease(k), k); } catch (err) { k < 1 && (w.t = w.ms); setTimeout(() => { throw err; }, 0); }
      if (w.t >= w.ms) { TW.splice(i--, 1); w.res(); }
    }
  }
  const wait = ms => tween(ms, () => {}, EASE.linear);
  let cineChain = Promise.resolve();
  function cine(fn) {
    const run = async () => {
      G.cineBusy++; clearKeys(); hotEmitOff();
      try { return await fn(); } finally { G.cineBusy--; }
    };
    const p = cineChain.then(run, run);
    cineChain = p.catch(() => {});
    return p;
  }
  const audio = (name, ...a) => { try { if (DL.audio && typeof DL.audio[name] === 'function') DL.audio[name](...a); } catch (e) { /* 소리는 없어도 된다 */ } };

  /* ═════════════════════════════ 상태 읽기 (DL.state) ═════════════════════════════ */
  const DEFAULT_LINES = [10, 10, 9, 8, 7, 9, 6, 8, 7, 6, 4, 3];
  function machines() {
    const m = (DL.state && DL.state.machines) || {};
    const w = m.wheel || {}, c = m.coaster || {}, h = m.harmonia || {};
    return {
      wheel: { stage: w.stage || 1, progress: w.progress || 0, goal: w.goal || 120, lines: Array.isArray(w.lines) ? w.lines : DEFAULT_LINES },
      coaster: { stage: c.stage || 1, progress: c.progress || 0, goal: c.goal || 120, signals: Array.isArray(c.signals) ? c.signals : [1, 1, 0, 1, 1, 0, 1, 0] },
      harmonia: { stage: h.stage || 1, progress: h.progress || 0, goal: h.goal || 120 }
    };
  }
  function harmoniaLevelNow() {
    if (typeof DL.harmoniaLevel === 'function') { const v = Number(DL.harmoniaLevel()); if (isFinite(v)) return clamp(v, 0, 1); }
    const m = machines();
    const one = x => (x.stage >= 4 ? 1 : clamp((x.stage - 1 + x.progress / (x.goal || 120)) / 3, 0, 1));
    return (one(m.wheel) + one(m.coaster) + one(m.harmonia)) / 3;
  }
  const OVR = { stage: {}, bulbs: new Map(), signals: new Map(), grades: new Map() };   // grades: k → {g, until} (상태가 따라올 때까지 연출한 등급을 지킨다)
  // 전구 k 의 등급: 상태(bulbGrades)와 연출 덮어쓰기 중 높은 쪽. bulbGrades 자체가 없으면 null(예전 호박색)
  function bulbGradeNow(k) {
    const bg = DL.state && DL.state.bulbGrades;
    const o = OVR.grades.get(k);
    let g = null;
    if (bg && typeof bg === 'object') g = validGrade(bg[`wheel:${Math.floor(k / 10) + 1}:${(k % 10) + 1}`]) || 'B';
    if (o && (!g || GRADE_RANK[o.g] > GRADE_RANK[g])) g = o.g;
    return g;
  }
  const LOCK = { wheel: false, coaster: false, harmonia: false };
  function effStage(machine, s) {
    const o = OVR.stage[machine];
    if (o && performance.now() < o.until && o.stage > s) return o.stage;
    return s;
  }

  /* ═════════════════════════════ 11. 연출 ═════════════════════════════ */
  const FRONT = new V3(WHEEL_FRONT[0], 0, WHEEL_FRONT[1]);
  const RIGHT = (() => { const r = rotY(1, 0, WHEEL_YAW); return new V3(r[0], 0, r[1]); })();
  function hubWorld() { return wheelHubWorld(I.W, new V3()); }
  function gondolaWorld(i, out, dy) {
    const W = I.W; W.spin.computeWorldMatrix(true); W.gond[i].pivot.computeWorldMatrix(true);
    return V3.TransformCoordinatesToRef(new V3(0, dy == null ? -1.7 : dy, 0), W.gond[i].pivot.getWorldMatrix(), out || new V3());
  }
  function bulbWorld(k, out) { I.W.spin.computeWorldMatrix(true); return wheelPointWorld(I.W, I.W.local[k], out || new V3()); }
  function lineFull(i) { for (let b = 0; b < 10; b++) if (!I.W.lit[i * 10 + b]) return false; return true; }
  function burst(pos, n, col) {
    const ps = I.spark;
    ps.emitter = pos.clone();
    if (col) { ps.color1.copyFrom(col); ps.color2.copyFrom(col); }
    ps.manualEmitCount = n;
  }
  function runAlong(R0, fn, ms) {
    R0.mesh.setEnabled(true); R0.ps.emitRate = 140;
    fn(0, R0.mesh.position);
    return tween(ms, k => fn(k, R0.mesh.position), EASE.inOut).then(() => { R0.mesh.setEnabled(false); R0.ps.emitRate = 0; });
  }
  function alongPolyline(pts, k, out) {
    const f = clamp(k, 0, 1) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f));
    return V3.LerpToRef(pts[i], pts[i + 1], f - i, out);
  }
  function harmoniaPulse(strength) {
    const H = I.H;
    H.pulse = Math.max(H.pulse, strength || 1);
    H.wave.setEnabled(true);
    tween(reduced() ? 400 : 1300, k => { const s = 1 + k * 1.8; H.wave.scaling.set(s, 1, s); H.waveMat.alpha = (1 - k) * 0.9; }, EASE.out).then(() => H.wave.setEnabled(false));
  }
  function lineCloseView(line) {
    const i = line - 1;
    return {
      // 줄 아래 앞쪽에서 올려다본다 → 노을 하늘이 배경
      pos: () => { const b = bulbWorld(i * 10 + 6), g = gondolaWorld(i); const m = V3.Lerp(b, g, 0.4); m.y = Math.max(4, m.y - 9); return m.addInPlace(FRONT.scale(11)).addInPlace(RIGHT.scale(-1.5)); },
      target: () => { const b = bulbWorld(i * 10 + 8), g = gondolaWorld(i); return V3.Lerp(b, g, 0.35); }
    };
  }
  const WIDE = { pos: new V3(-1, 12.5, -27), target: new V3(13, 16.5, 12) };

  function lightBulbCine(o) {
    o = o || {};
    const line = clamp(Math.round(o.line || 3), 1, 12), bulb = clamp(Math.round(o.bulb || 10), 1, 10);
    const k = (line - 1) * 10 + (bulb - 1), i = line - 1;
    const grade = validGrade(o.grade);
    // 연출이 못 도는 때(마이룸 등)에도 등급은 지켜 둔다 — 상태가 따라오면 sync 가 지운다
    if (grade) OVR.grades.set(k, { g: grade, until: performance.now() + 15000 });
    return cine(async () => {
      if (!I || !I.W) return;
      const W = I.W, rm = reduced();
      const prevActive = G.active;
      if (G.active !== 'island') return;
      LOCK.wheel = true;
      const bg = bulbGradeNow(k);                              // null = 예전 호박색
      const gc = hex(bg ? gradeHex(bg) : PAL.bulb);
      // 그 순간까지는 꺼진 채로
      W.lit[k] = false; W.special.add(k); W.fault.setEnabled(false);
      W.pop.position.copyFrom(W.local[k]); W.pop.scaling.setAll(0.88); W.pop.setEnabled(true); W.popMat.emissiveColor.set(0.2, 0.15, 0.05);
      wheelRefreshBulbs(W);
      gondolaGlow(W.gond[i], lineFull(i) ? 1 : 0);      // 상태가 먼저 바뀌었어도 곤돌라는 이 순간에 켜지게
      const view = lineCloseView(line);
      if (!rm) await flyTo(I, view.pos, view.target, 1000, { fov: 0.78 });
      // 1) 반짝 켜짐 (등급 빛으로). S 는 금빛 반짝이가 더 흩날린다
      burst(bulbWorld(k), 46, new C4(Math.min(1, gc.r + 0.1), Math.min(1, gc.g + 0.1), Math.min(1, gc.b + 0.1), 1));
      if (bg === 'S') sparkleAt(bulbWorld(k), rm ? 24 : 70);
      audio('tone', 880 + bulb * 22, 140, 'sine', 0.08);
      W.popRing.position.copyFrom(W.local[k]); W.popRing.position.z -= 0.05; W.popRing.setEnabled(true);
      await tween(rm ? 200 : 520, kk => {
        const s = 1 + Math.sin(Math.min(1, kk * 1.6) * Math.PI) * 1.7;
        W.pop.scaling.setAll(s);
        const e = lerp(3.2, 1.0, kk);
        if (bg) W.popMat.emissiveColor.set(gc.r * e, gc.g * e, gc.b * e); else W.popMat.emissiveColor.set(e, e * 0.84, e * 0.5);
        const r = lerp(0.4, 3.6, EASE.out(kk)); W.popRing.scaling.set(r, r, r); W.popRingMat.alpha = (1 - kk) * 0.95;
      }, EASE.linear);
      W.popRing.setEnabled(false);
      W.pop.setEnabled(false); W.special.delete(k); W.lit[k] = true; W.gradeOf[k] = bg; wheelRefreshBulbs(W);
      OVR.bulbs.set(k, performance.now() + 15000);
      // 2) 빛 한 점이 살을 타고 곤돌라까지
      const a = lineAngle(i);
      const pathLocal = [W.local[k].clone(), pol(WHEEL.R - 0.2, a, -WHEEL.z - 0.24), pol(WHEEL.R, a, 0)];
      const tmp = new V3();
      if (!rm) {
        await runAlong(I.runner, (kk, out) => {
          if (kk < 0.7) { const t = kk / 0.7; V3.LerpToRef(pathLocal[0], pathLocal[1], t, tmp); wheelPointWorld(W, tmp, out); }
          else if (kk < 0.85) { const t = (kk - 0.7) / 0.15; V3.LerpToRef(pathLocal[1], pathLocal[2], t, tmp); wheelPointWorld(W, tmp, out); }
          else { const t = (kk - 0.85) / 0.15; const top = gondolaWorld(i, new V3(), 0), win = gondolaWorld(i); V3.LerpToRef(top, win, t, out); }
        }, 760);
      }
      // 3) 줄이 10개가 되면 곤돌라 창에 불 + 차임
      const full = lineFull(i);
      const g = W.gond[i];
      if (full) {
        audio('chime');
        burst(gondolaWorld(i), 36, new C4(g.color.r, g.color.g, g.color.b, 1));
        await tween(rm ? 200 : 520, kk => { gondolaGlow(g, kk); g.winMat.emissiveColor.scaleInPlace(1 + (1 - kk) * 0.9); }, EASE.out);
        gondolaGlow(g, 1);
      }
      // 4) 빛 알갱이가 허브에서 오선지를 따라 하모니아로
      const staff = I.staffW.center;
      if (!rm) {
        const cam = flyTo(I, WIDE.pos, WIDE.target, 1100, { fov: 0.92 });
        await runAlong(I.runner, (kk, out) => alongPolyline(staff, kk, out), 1500);
        await cam;
      }
      harmoniaPulse(1);
      I.H.bump = 0.04;
      if (!rm) await wait(650); else await wait(300);
      LOCK.wheel = false;
      G.needSync = true;
      // 5) 플레이어 뒤로
      if (G.active === prevActive) await returnToFollow(I, rm ? 1 : 1000);
    });
  }

  function lightSignalFx(o) {
    const idx = clamp(Math.round((o && o.index) || 0), 0, 7);
    if (!I || !I.C) return Promise.resolve();
    const C = I.C, s = C.signals[idx];
    OVR.signals.set(idx, performance.now() + 15000);
    s.lit = true; s.lamp.material = C.sigOn;
    const p = s.lamp.position.clone();
    if (G.active === 'island') burst(p, 30, new C4(1, 0.8, 0.35, 1));
    const lamp = s.lamp;
    const run = tween(reduced() ? 1 : 420, kk => { lamp.scaling.setAll(1 + Math.sin(kk * Math.PI) * 0.9); }, EASE.out);
    const staff = I.staffC.center;
    const fly = reduced() ? Promise.resolve() : runAlong(I.runner2, (kk, out) => {
      if (kk < 0.2) V3.LerpToRef(p, staff[0], kk / 0.2, out); else alongPolyline(staff, (kk - 0.2) / 0.8, out);
    }, 1500).then(() => harmoniaPulse(0.6));
    G.needSync = true;
    return Promise.all([run, fly]).then(() => {});
  }

  /* 금빛(S) 반짝이 — 위로 살짝 떠오르며 흩어지는 별가루. 한 벌만 만들어 두고 다시 쓴다 */
  function sparkleAt(pos, n) {
    if (!I) return;
    if (!I.sparkle) {
      const ps = new B.ParticleSystem('sparkle', 200, I.scene);
      ps.particleTexture = I.dotTex; ps.emitter = new V3(0, -50, 0); ps.createSphereEmitter(0.35);
      ps.minEmitPower = 0.6; ps.maxEmitPower = 2.4; ps.gravity = new V3(0, 1.2, 0);
      ps.minLifeTime = 0.6; ps.maxLifeTime = 1.4; ps.minSize = 0.08; ps.maxSize = 0.22; ps.emitRate = 0; ps.updateSpeed = 0.016;
      ps.color1 = new C4(1, 0.86, 0.36, 1); ps.color2 = new C4(1, 0.97, 0.75, 1); ps.colorDead = new C4(1, 0.7, 0.2, 0);
      ps.blendMode = B.ParticleSystem.BLENDMODE_ADD; ps.start();
      I.sparkle = ps;
    }
    I.sparkle.emitter = pos.clone();
    I.sparkle.manualEmitCount = n || 60;
  }

  /* 다시 고쳐 등급을 올린 전구 — 카메라는 그대로, 그 전구만 부풀었다가 새 색으로 (내려가지는 않는다) */
  function upgradeBulbFx(o) {
    o = o || {};
    const grade = validGrade(o.grade);
    if (!grade || !I || !I.W) return Promise.resolve();
    const line = clamp(Math.round(o.line || 1), 1, 12), bulb = clamp(Math.round(o.bulb || 1), 1, 10);
    const k = (line - 1) * 10 + (bulb - 1), W = I.W;
    const before = W.gradeOf[k];
    const prev = OVR.grades.get(k);
    if (!prev || GRADE_RANK[grade] >= GRADE_RANK[prev.g]) OVR.grades.set(k, { g: grade, until: performance.now() + 15000 });
    const g = bulbGradeNow(k);
    if (G.active !== 'island' || LOCK.wheel || !W.lit[k] || W.special.has(k) || before === g) { G.needSync = true; return Promise.resolve(); }
    const rm = reduced();
    const from = hex(before ? gradeHex(before) : PAL.bulb), to = hex(gradeHex(g));
    const m = MB.CreateSphere('bulb-up', { diameter: 0.58, segments: 10 }, I.scene);
    const mm = glowMat(I.scene, 'bulb-up', from, 1.0);
    m.parent = W.spin; m.position.copyFrom(W.local[k]); m.material = mm; m.isPickable = false; markGlow(m);
    W.special.add(k); wheelRefreshBulbs(W);
    const c = new C3();
    burst(bulbWorld(k), 26, new C4(to.r, to.g, to.b, 1));
    if (g === 'S') sparkleAt(bulbWorld(k), rm ? 20 : 54);
    audio('tone', g === 'S' ? 1320 : 1046, 160, 'sine', 0.07);
    return tween(rm ? 220 : 900, kk => {
      const p = Math.sin(kk * Math.PI);
      m.scaling.setAll(1 + p * (rm ? 0.3 : 1.1));
      C3.LerpToRef(from, to, EASE.out(Math.min(1, kk * 1.6)), c);
      mm.diffuseColor.copyFrom(c); mm.emissiveColor.copyFrom(c.scale(1 + p * 1.8));
    }, EASE.linear).then(() => {
      W.special.delete(k); W.gradeOf[k] = g; wheelRefreshBulbs(W);
      m.dispose(); mm.dispose();
      G.needSync = true;
    });
  }

  /* 광장 쇼 — 빛 조각으로 쏘아 올리는 불꽃놀이 (기획/24 6절). 하모니아 위 높이 15~24m 에서 터져 섬 어디서나 보인다.
     폭죽마다 입자 묶음을 만들고 끝나면 지운다(공용 점 텍스처는 남긴다). 움직임 줄이기면 한 번만 터진다 */
  function fireworksFx(o) {
    o = o || {};
    if (!I) return Promise.resolve();
    const rm = reduced(), scene = I.scene, r = rng((Date.now() & 0xffff) + 7);
    const cols = ['#FFC24B', '#FF8CC6', '#7FC8FF', '#A7F0C2', '#C9BAEE', '#FFE3B8'];
    if (typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color)) cols.unshift(o.color, o.color);
    const cx = L.harm[0], cz = L.harm[1];
    const plan = rm ? [{ t: 0, big: true }]
      : [{ t: 0 }, { t: 400 }, { t: 850 }, { t: 1250 }, { t: 1700 }, { t: 2150 }, { t: 2550 }, { t: 3000, big: true }, { t: 3080, big: true }];   // 마지막 터짐까지 약 5.8초
    plan.forEach((p, n) => {
      p.x = cx + (r() - 0.5) * (p.big ? 14 : 30); p.z = cz + (r() - 0.5) * (p.big ? 14 : 30);
      p.h = (p.big ? 19 : 15) + r() * 5;            // 따라가기 카메라는 거의 수평이고 화면 위쪽은 HUD 가 덮는다 → 하모니아 꼭대기(14m) 바로 위에서 터져야 포털 앞에서도 보인다
      p.col = cols[n % cols.length];
    });
    const live = [];
    const mk = (name, cap) => { const ps = new B.ParticleSystem(name, cap, scene); ps.particleTexture = I.dotTex; ps.blendMode = B.ParticleSystem.BLENDMODE_ADD; ps.updateSpeed = 0.016; live.push(ps); return ps; };
    const drop = ps => { const i = live.indexOf(ps); if (i >= 0) live.splice(i, 1); try { ps.stop(); ps.dispose(false); } catch (e) { /* 이미 지움 */ } };
    async function shell(p) {
      await wait(p.t);
      const top = new V3(p.x, p.h, p.z), c = hex(p.col);
      // 오르는 꼬리
      if (!rm) {
        const em = new V3(p.x + (r() - 0.5) * 4, 3, p.z + (r() - 0.5) * 4), from = em.clone();
        const tr = mk('fw-trail', 160);
        tr.emitter = em; tr.minEmitBox = new V3(-0.05, 0, -0.05); tr.maxEmitBox = new V3(0.05, 0, 0.05);
        tr.direction1 = new V3(-0.2, -1, -0.2); tr.direction2 = new V3(0.2, -0.4, 0.2); tr.minEmitPower = 0.4; tr.maxEmitPower = 1.2;
        tr.minLifeTime = 0.3; tr.maxLifeTime = 0.6; tr.minSize = 0.35; tr.maxSize = 0.7; tr.emitRate = 220;
        tr.color1 = new C4(1, 0.92, 0.75, 1); tr.color2 = new C4(c.r, c.g, c.b, 0.9); tr.colorDead = new C4(c.r, c.g, c.b, 0);
        tr.start();
        audio('tone', 260 + r() * 120, 420, 'triangle', 0.025);
        await tween(820, kk => { V3.LerpToRef(from, top, kk, em); }, EASE.out);
        tr.emitRate = 0;
        wait(700).then(() => drop(tr));
      }
      // 터짐: 색 공 + 흰 반짝임
      const big = !!p.big;
      const bs = mk('fw-burst', big ? 520 : 340);
      bs.emitter = top.clone(); bs.createSphereEmitter(0.6);
      bs.minEmitPower = big ? 11 : 8; bs.maxEmitPower = big ? 15 : 11.5; bs.gravity = new V3(0, -5.5, 0);
      bs.minLifeTime = 1.0; bs.maxLifeTime = 1.7; bs.minSize = big ? 0.9 : 0.7; bs.maxSize = big ? 1.7 : 1.3; bs.emitRate = 0;
      // 노을 하늘이 밝아서 더하기 섞임이면 빛이 하늘에 묻힌다 → 색 공은 보통 섞임 + 1 넘는 밝기(블룸이 받는다)
      bs.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
      bs.color1 = new C4(c.r * 1.7, c.g * 1.7, c.b * 1.7, 1); bs.color2 = new C4(c.r * 1.25, c.g * 1.25, c.b * 1.25, 1);
      bs.colorDead = new C4(c.r * 0.6, c.g * 0.6, c.b * 0.6, 0);
      bs.addDragGradient(0, 0.0); bs.addDragGradient(1, 0.85);
      bs.manualEmitCount = big ? 480 : 300; bs.start();
      const gl = mk('fw-glitter', 160);
      gl.emitter = top.clone(); gl.createSphereEmitter(1.2);
      gl.minEmitPower = 2; gl.maxEmitPower = 5; gl.gravity = new V3(0, -2.5, 0);
      gl.minLifeTime = 0.8; gl.maxLifeTime = 1.9; gl.minSize = 0.3; gl.maxSize = 0.6; gl.emitRate = 0;
      gl.color1 = new C4(1.6, 1.5, 1.2, 1); gl.color2 = new C4(1.4, 1.2, 0.8, 1); gl.colorDead = new C4(1, 0.9, 0.7, 0);
      gl.manualEmitCount = 120; gl.start();
      audio('tone', 140 + r() * 60, 380, 'sine', 0.09);
      if (big || p.t === 0) harmoniaPulse(0.7);
      await wait(1900);
      drop(bs); drop(gl);
    }
    return Promise.all(plan.map(shell)).then(() => { live.slice().forEach(drop); });
  }

  function harmoniaNoteCine() {
    return cine(async () => {
      if (!I || G.active !== 'island') return;
      const rm = reduced(), H = I.H;
      await flyTo(I, new V3(8.5, 7.5, -17), new V3(0, 8.5, 5), rm ? 1 : 1000, { fov: 0.86 });
      audio('tone', 262, 700, 'sine', 0.14);
      H.burst = 1; H.speedBoost = 1.4;
      harmoniaPulse(1.2);
      burst(H.top.clone(), 60, new C4(0.55, 0.85, 1, 1));
      // 오선지 한 번: 다섯 줄을 따라 빛이 올라간다
      const lines = I.staffW.lines;
      const flash = tween(rm ? 300 : 1700, kk => { I.staffFlash = Math.sin(kk * Math.PI); }, EASE.linear);
      if (!rm) {
        const runs = lines.map((ln, j) => runAlong(I.noteRunners[j], (kk, out) => alongPolyline(ln, 1 - kk, out), 1500 + j * 60));
        await Promise.all(runs);
      }
      await flash;
      I.staffFlash = 0; H.speedBoost = 0; H.burst = 0;
      if (!rm) await wait(400);
      G.needSync = true;
      await returnToFollow(I, rm ? 1 : 1000);
    });
  }

  function setDusk(d) {
    d = clamp(d, 0, 1);
    if (I.dusk === d && I.sunDir) return;
    I.dusk = d;
    I.sunDir = sunDirFor(lerp(21, 11, d));
    I.sun.direction.copyFrom(I.sunDir).scaleInPlace(-1);
    I.sun.position.copyFrom(I.sunDir).scaleInPlace(170);
    I.sun.intensity = lerp(2.7, 2.25, d) * (I.gfx ? I.gfx.sunK : 1);    // 그림 비교판(js/gfx.js)이면 해를 조금 더
    C3.LerpToRef(hex('#FFB37C'), hex('#FF9B6C'), d, I.sun.diffuse);
    I.hemi.intensity = lerp(0.95, 0.82, d) * (I.gfx ? I.gfx.hemiK : 1);
    C3.LerpToRef(hex('#A9B0D2'), hex('#8890C2'), d, I.hemi.diffuse);
    C3.LerpToRef(hex('#D8977F'), hex('#A88089'), d, I.scene.fogColor);
    const hz = new C3(); C3.LerpToRef(hex('#D9967F'), hex('#9A7C8C'), d, hz);
    I.waterMats.forEach(m => m.setColor3('haze', hz));
    I.pipe.imageProcessing.exposure = lerp(1.25, 1.15, d);
  }

  function wheelStageCine(n) {
    return cine(async () => {
      const W = I.W, rm = reduced();
      LOCK.wheel = true;
      OVR.stage.wheel = { stage: n, until: performance.now() + 120000 };
      const hub = hubWorld();
      const wide = hub.add(FRONT.scale(44)).addInPlace(RIGHT.scale(10)).addInPlace(new V3(0, -8, 0));
      if (G.active === 'island') await flyTo(I, wide, hub.add(new V3(0, -1.5, 0)), rm ? 1 : 1300, { fov: 0.9 });
      if (n === 2) {
        const d0 = I.dusk;
        const sunDown = tween(rm ? 1 : 2600, k => setDusk(lerp(d0, 1, k)), EASE.sine);
        W.spin.computeWorldMatrix(true);
        const order = [];
        for (let k = 0; k < 120; k++) if (!W.lit[k]) order.push([k, bulbWorld(k).y]);
        order.sort((a, b) => a[1] - b[1]);
        W.special.clear(); W.fault.setEnabled(false);
        let done = 0;
        await tween(rm ? 1 : 2400, kk => {
          const want = Math.floor(kk * order.length);
          while (done < want) {
            const k = order[done++][0]; W.lit[k] = true;
            if (done % 9 === 0) burst(bulbWorld(k), 8, new C4(1, 0.8, 0.35, 1));
            const li = Math.floor(k / 10);
            if (lineFull(li) && W.gond[li].lit < 1) { gondolaGlow(W.gond[li], 1); }
          }
          wheelRefreshBulbs(W);
        }, EASE.linear);
        W.gond.forEach(g => gondolaGlow(g, 1));
        W.ring.setEnabled(true);
        audio('chime');
        await tween(rm ? 1 : 900, kk => { W.ringMat.alpha = kk; W.lampMat.emissiveColor.copyFrom(hex(PAL.bulb).scale(lerp(0.3, 1.2, kk))); }, EASE.out);
        await sunDown;
      } else if (n === 3) {
        audio('chime');
        W.speedTarget = W.baseSpeed;
        await Promise.all([
          tween(rm ? 1 : 3200, kk => { W.speed = W.baseSpeed * kk; }, EASE.in),
          tween(rm ? 1 : 900, kk => { W.archTex.level = lerp(0.22, 1.0, kk); W.rope.scaling.y = 1 - kk; W.rope.scaling.x = 1 - kk * 0.98; }, EASE.out).then(() => W.rope.setEnabled(false))
        ]);
        if (G.active === 'island') {
          const ap = wheelLocal(0, -5.6);
          burst(new V3(ap[0], 3.5, ap[1]), 30, new C4(1, 0.8, 0.35, 1));
          await wait(rm ? 1 : 900);
        }
      } else if (n === 4) {
        const SF = I.SF;
        W.petals.forEach(p => p.setEnabled(true));
        W.gond.forEach(g => g.solar.setEnabled(true));
        await tween(rm ? 1 : 1400, kk => {
          W.petals.forEach((p, j) => { const t = clamp(kk * 1.6 - j * 0.05, 0, 1); p.scaling.setAll(Math.max(0.001, EASE.back(t))); });
          W.gond.forEach((g, j) => { const t = clamp(kk * 1.6 - j * 0.05, 0, 1); g.solar.scaling.setAll(Math.max(0.001, EASE.back(t))); });
        }, EASE.linear);
        audio('chime');
        SF.drop.setEnabled(true);
        const flowIn = tween(rm ? 1 : 1500, kk => { SF.water = kk; }, EASE.out);
        if (G.active === 'island') await flyTo(I, new V3(-6, 26, -22), new V3(-30, 4, -4), rm ? 1 : 2000, { fov: 0.95, lift: 6 });
        await flowIn;
        await tween(rm ? 1 : 1700, kk => { safariGrow(SF, kk); SF.brookMat.setFloat('sparkle', kk * 0.9); }, EASE.inOut);
        await tween(rm ? 1 : 900, kk => { SF.open = kk; }, EASE.inOut);
        SF.animals.forEach(a => { a.node.setEnabled(true); });
        await tween(rm ? 1 : 500, kk => { SF.animals.forEach(a => a.node.scaling.setAll(Math.max(0.001, EASE.back(kk)))); }, EASE.linear);
        await wait(rm ? 1 : 900);
      }
      LOCK.wheel = false;
      if (OVR.stage.wheel) OVR.stage.wheel.until = performance.now() + 5000;
      G.needSync = true;
      if (G.active === 'island') await returnToFollow(I, rm ? 1 : 1100);
    });
  }
  function coasterStageCine(n) {
    return cine(async () => {
      const C = I.C, rm = reduced();
      LOCK.coaster = true;
      OVR.stage.coaster = { stage: n, until: performance.now() + 120000 };
      if (G.active === 'island') await flyTo(I, new V3(-7, 15, -4), new V3(-27, 4.5, 21), rm ? 1 : 1200, { fov: 0.9 });
      if (n === 2) {
        for (let k = 0; k < 8; k++) {
          const s = C.signals[k];
          if (!s.lit) { s.lit = true; s.lamp.material = C.sigOn; burst(s.lamp.position, 14, new C4(1, 0.8, 0.35, 1)); }
          await wait(rm ? 1 : 140);
        }
        audio('chime');
      } else if (n === 3) {
        C.run = true; audio('chime');
        await wait(rm ? 1 : 2400);
      } else if (n === 4) {
        C.long.setEnabled(true); I.pathLight.mesh.setEnabled(true);
        audio('chime');
        await tween(rm ? 1 : 1600, kk => { C.longMat.alpha = kk; I.pathLight.mat.alpha = kk; }, EASE.inOut);
        await wait(rm ? 1 : 600);
      }
      LOCK.coaster = false;
      if (OVR.stage.coaster) OVR.stage.coaster.until = performance.now() + 5000;
      G.needSync = true;
      if (G.active === 'island') await returnToFollow(I, rm ? 1 : 1100);
    });
  }
  function harmoniaStageCine() {
    return cine(async () => {
      const rm = reduced(), H = I.H;
      if (G.active === 'island') await flyTo(I, new V3(10, 9, -18), new V3(0, 8.5, 5), rm ? 1 : 1100, { fov: 0.88 });
      audio('chime');
      H.speedBoost = 1.2; H.burst = 1; harmoniaPulse(1.4); I.staffFlash = 0;
      await tween(rm ? 1 : 1400, kk => { I.staffFlash = Math.sin(kk * Math.PI) * 0.8; }, EASE.linear);
      I.staffFlash = 0; H.speedBoost = 0; H.burst = 0;
      G.needSync = true;
      if (G.active === 'island') await returnToFollow(I, rm ? 1 : 1100);
    });
  }

  /* 관람차 타기 — 곤돌라 하나에 카메라가 탄다. 꼭대기에서 오늘의 고장 위치에 노란 표시 */
  function topAngle(gi, a0, target) {
    const base = target - lineAngle(gi);
    let n = Math.ceil((a0 + 0.25 - base) / TAU);
    return base + n * TAU;
  }
  // 눈 위치: 곤돌라 창 높이에서 바퀴 앞면(살·전구) 바깥으로 조금 → 눈앞을 전구가 가리지 않게
  function gondolaEye(gi, out) { const o = gondolaWorld(gi, out, -1.6); o.x += FRONT.x * 2.1; o.z += FRONT.z * 2.1; return o; }
  function setGondolaHidden(gi, hide) { const g = I.W.gond[gi]; g.body.setEnabled(!hide); g.win.setEnabled(!hide); g.solar.setEnabled(!hide && effStage('wheel', machines().wheel.stage) >= 4); }
  function rideCine() {
    return cine(async () => {
      if (!I || G.active !== 'island' || G.riding) return false;
      if (effStage('wheel', machines().wheel.stage) < 3) return false;
      const W = I.W, rm = reduced();
      G.riding = true;
      let gi = 0, minY = 1e9;
      for (let i = 0; i < 12; i++) { const y = gondolaWorld(i).y; if (y < minY) { minY = y; gi = i; } }
      I.ride = { gi, yaw: 0, pitch: 0, phase: 'board' };
      W.manual = true;
      const gw = gondolaWorld(gi);
      await flyTo(I, gw.add(FRONT.scale(7.5)).addInPlace(new V3(0, 1.4, 0)), gw, rm ? 1 : 1100, { mode: 'ride', fov: 0.86 });
      await flyTo(I, () => gondolaEye(gi), () => rideLook(gi), rm ? 1 : 700, { fov: 1.02 });
      setGondolaHidden(gi, true);
      I.rideFrameMat.diffuseColor.copyFrom(W.gond[gi].color);
      I.rideFrame.setEnabled(true);
      I.cine.minZ = 0.05;
      I.me.av.root.setEnabled(false); I.me.ov.visible = false;
      I.camMode = 'ride';
      emit('world:ride', { phase: 'start' });
      const a0 = W.angle, a1 = topAngle(gi, a0, HALF);
      await tween(rm ? 1500 : 8500, kk => { W.angle = lerp(a0, a1, kk); }, EASE.sine);
      I.ride.phase = 'top';
      showRideMarkers(true);
      emit('world:ride', { phase: 'top' });
      return true;
    });
  }
  function endRideCine() {
    return cine(async () => {
      if (!G.riding || !I.ride) return;
      const W = I.W, rm = reduced(), gi = I.ride.gi;
      showRideMarkers(false);
      I.ride.phase = 'down';
      const a0 = W.angle, a1 = topAngle(gi, a0, -HALF);
      await tween(rm ? 1200 : 7000, kk => { W.angle = lerp(a0, a1, kk); }, EASE.sine);
      I.rideFrame.setEnabled(false); setGondolaHidden(gi, false); I.cine.minZ = 0.1;
      I.camMode = 'cine';
      const h = I.hot.find(x => x.id === 'wheel-ride');
      const P = I.me;
      if (P.seat) { SEATS[P.seat].occ = null; P.seat = null; P.av.sitK = 0; }
      P.x = h.x; P.z = h.z; P.yaw = yawOf(FRONT.x, FRONT.z); P.target = null; P.path = null;
      placeAvatar(I, P);
      P.av.root.setEnabled(true); P.ov.visible = true;
      I.follow.alpha = Math.atan2(-FRONT.z, -FRONT.x) + Math.PI; I.follow.beta = FOLLOW.beta; I.follow.radius = FOLLOW.radius;
      await returnToFollow(I, rm ? 1 : 1200);
      W.manual = false; G.riding = false; I.ride = null;
      emit('world:ride', { phase: 'end' });
    });
  }
  const _look = new V3();
  function rideLook(gi) {
    const eye = gondolaEye(gi, new V3());
    const toC = new V3(2 - eye.x, 0, 2 - eye.z);
    const hk = clamp((eye.y - 2) / 28, 0, 1);
    const yaw = Math.atan2(toC.x, toC.z) + (I.ride ? I.ride.yaw : 0);
    const pitch = lerp(-0.12, -0.72, hk) + (I.ride ? -I.ride.pitch : 0);
    _look.set(eye.x + Math.sin(yaw) * Math.cos(pitch) * 20, eye.y + Math.sin(pitch) * 20, eye.z + Math.cos(yaw) * Math.cos(pitch) * 20);
    return _look;
  }
  function showRideMarkers(on) {
    const faults = (DL.state && DL.state.faultsToday) || [];
    OV.marks.forEach(m => m.el.remove()); OV.marks = [];
    for (const key in I.markers) I.markers[key].node.setEnabled(false);
    if (!on) return;
    const open = faults.filter(f => f && f.status !== 'done' && f.status !== 'solved' && f.status !== 'closed');
    const seen = new Set();
    for (const f of open) {
      const mk = I.markers[f.machine];
      if (!mk || seen.has(f.machine)) continue;
      seen.add(f.machine);
      mk.node.setEnabled(true);
      const lab = el('div', 'dlw-mark', f.title || '오늘의 고장');
      OV.root.insertBefore(lab, OV.fade);
      OV.marks.push({ el: lab, pos: mk.node.position.add(new V3(0, 8.2, 0)) });
    }
  }

  /* 카메라를 대상으로 (길잡이 · 멘토 답의 '직접 보기') */
  function viewFor(ctl, target) {
    const t = String(target || '');
    if (ctl === R) {
      if (t === 'window' || t === 'room-window') return { pos: new V3(4.4, 2.3, 1.8), target: new V3(5.8, 2.25, 7), fov: 0.8 };
      if (t === 'portal' || t === 'room-portal') return { pos: new V3(0, 3.6, -1.5), target: new V3(0, 1.8, 6.3), fov: 0.8 };
      if (t === 'shelf' || t === 'room-shelf') return { pos: new V3(-4.6, 2.3, 3.6), target: new V3(-5.6, 2.0, 6.8), fov: 0.8 };
      return null;
    }
    const hub = hubWorld();
    switch (t) {
      case 'wheel': return { pos: hub.add(FRONT.scale(40)).addInPlace(RIGHT.scale(10)).addInPlace(new V3(0, -8.5, 0)), target: hub.add(new V3(0, -2, 0)), fov: 0.9 };
      case 'wheel-ride': { const a = wheelLocal(0, -5.4); const p = new V3(a[0], 0, a[1]); return { pos: p.add(FRONT.scale(13)).addInPlace(RIGHT.scale(3)).addInPlace(new V3(0, 3.2, 0)), target: p.add(new V3(0, 5.5, 0)), fov: 0.95 }; }
      case 'coaster': return { pos: new V3(-6, 15, -3), target: new V3(-27, 4.5, 21), fov: 0.9 };
      case 'harmonia': return { pos: new V3(9, 7.5, -19), target: new V3(0, 7.5, 5), fov: 0.86 };
      case 'sign': { const S = I.S; return { pos: new V3(S.x + S.front[0] * 8.5 + 2.6, 3.0, S.z + S.front[1] * 8.5 + 0.3), target: new V3(S.x, S.y, S.z), fov: 0.8 }; }
      case 'safari': case 'safari-gate': return { pos: new V3(-8, 25, -21), target: new V3(-34, 1, -8), fov: 0.9 };
      case 'tree': return { pos: new V3(-1, 5.5, -31), target: new V3(-10, 6, -17), fov: 0.85 };
      case 'portal': case 'island-portal': return { pos: new V3(L.portal[0] + L.portalFace[0] * 9, 3.5, L.portal[1] + L.portalFace[1] * 9), target: new V3(L.portal[0], 1.9, L.portal[1]), fov: 0.8 };
      case 'carousel': return { pos: new V3(14, 6, 18), target: new V3(L.carousel[0], 3, L.carousel[1]), fov: 0.85 };
      case 'plaza': return { pos: new V3(0, 22, -40), target: new V3(0, 3, 0), fov: 0.9 };
      case 'info': case 'info-desk': { const D = I.INFO; return { pos: new V3(D.x + D.front[0] * 9 + 2, 4.2, D.z + D.front[1] * 9), target: new V3(D.x, 2.2, D.z), fov: 0.8 }; }
      default: {
        // 넓힌 섬의 장소: place:<장소 카드 id>
        const pc = t.indexOf('place:') === 0 && ((DL.ISLAND && DL.ISLAND.places) || []).find(c => c.id === t.slice(6) && c.at);
        if (pc) {
          const [x, z] = pc.at, d = Math.hypot(x - L.plaza[0], z - L.plaza[1]) || 1, back = Math.max(pc.r || 6, 6) * 2.2 + 9, h = pc.h || 6;
          return { pos: new V3(x - (x - L.plaza[0]) / d * back, Math.max(6, Math.min(h * 0.6, 24)), z - (z - L.plaza[1]) / d * back), target: new V3(x, Math.min(h * 0.4, 18), z), fov: 0.9 };
        }
        const s = SEATS[t] || (t.indexOf('-') > 0 && SEATS[t.split('-')[0] + '-seat-circuit']);
        const owner = s && I[{ wheel: 'W', coaster: 'C', harmonia: 'H', sign: 'S' }[s.machine]];
        const cons = owner ? owner.console : null;
        if (cons) return { pos: new V3(cons.x + cons.fx * 6, 3.4, cons.z + cons.fz * 6), target: new V3(cons.x, 1.4, cons.z), fov: 0.85 };
        return null;
      }
    }
  }
  function focusCine(target, ms) {
    return cine(async () => {
      const c = ctlActive();
      if (!c || G.active === 'title') return;
      if (target === 'player' || target === 'me' || !target) { await returnToFollow(c, ms == null ? 900 : ms); return; }
      const v = viewFor(c, target);
      if (!v) return;
      await flyTo(c, v.pos, v.target, reduced() ? 1 : (ms == null ? 1600 : ms), { mode: 'focus', fov: v.fov });
      c.camMode = 'focus';
    });
  }

  /* ═════════════════════════════ 12. 마이룸 ═════════════════════════════
     도로버스 마이룸 그대로: 따뜻한 나무 바닥, 진한 나무 뒷벽, 파란 포털. 창밖엔 밤바다 위 가상의 섬과 관람차 불빛 */
  function drawWindowView(c, w, h, info) {
    const sky = c.createLinearGradient(0, 0, 0, h * 0.64);
    sky.addColorStop(0, '#0E1428'); sky.addColorStop(0.7, '#202B57'); sky.addColorStop(1, '#3A3F6E');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    const r = rng(3);
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.5})`; c.fillRect(r() * w, r() * h * 0.55, 1.4, 1.4); }
    const sea = c.createLinearGradient(0, h * 0.64, 0, h);
    sea.addColorStop(0, '#1A3550'); sea.addColorStop(1, '#0B1526');
    c.fillStyle = sea; c.fillRect(0, h * 0.64, w, h * 0.36);
    // 섬 실루엣
    c.fillStyle = '#0A1120';
    c.beginPath(); c.moveTo(w * 0.1, h * 0.655); c.bezierCurveTo(w * 0.25, h * 0.6, w * 0.75, h * 0.58, w * 0.92, h * 0.655); c.closePath(); c.fill();
    c.beginPath(); c.arc(w * 0.42, h * 0.6, h * 0.05, Math.PI, 0); c.fill();
    c.fillStyle = 'rgba(95,208,255,.85)'; c.beginPath(); c.arc(w * 0.42, h * 0.535, 2.6, 0, TAU); c.fill();
    // 관람차
    const cx = w * 0.64, cy = h * 0.36, rr = h * 0.25;
    c.strokeStyle = 'rgba(200,210,255,.18)'; c.lineWidth = 1.4;
    c.beginPath(); c.arc(cx, cy, rr, 0, TAU); c.stroke();
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx - rr * 0.55, h * 0.62); c.moveTo(cx, cy); c.lineTo(cx + rr * 0.55, h * 0.62); c.stroke();
    let litTotal = 0;
    for (let i = 0; i < 12; i++) {
      const a = lineAngle(i);
      const n = info.stage >= 2 ? 10 : clamp(info.lines[i] | 0, 0, 10);
      litTotal += n;
      for (let b = 0; b < 10; b++) {
        const rad = rr * (0.17 + b * 0.083);
        const x = cx + Math.cos(a) * rad, y = cy - Math.sin(a) * rad;
        if (b < n) { c.fillStyle = '#FFC24B'; c.shadowColor = '#FFB020'; c.shadowBlur = 6; }
        else { c.fillStyle = 'rgba(255,255,255,.10)'; c.shadowBlur = 0; }
        c.beginPath(); c.arc(x, y, 2.1, 0, TAU); c.fill();
      }
      c.shadowBlur = 0;
      const gx = cx + Math.cos(a) * rr, gy = cy - Math.sin(a) * rr + 5;
      c.fillStyle = n >= 10 ? PAL.gondola[i % 6] : 'rgba(255,255,255,.12)';
      if (n >= 10) { c.shadowColor = PAL.gondola[i % 6]; c.shadowBlur = 8; }
      c.beginPath(); c.arc(gx, gy, 4.2, 0, TAU); c.fill(); c.shadowBlur = 0;
    }
    // 바다에 비친 불빛
    const refl = clamp(litTotal / 120, 0, 1);
    for (let k = 0; k < 14; k++) {
      c.fillStyle = `rgba(255,194,75,${(0.05 + 0.25 * refl) * (1 - k / 14)})`;
      c.fillRect(cx - 14 + Math.sin(k * 1.7) * 8, h * 0.67 + k * 7, 28 - k, 2);
    }
  }
  function buildRoomScene() {
    const scene = new B.Scene(engine);
    scene.clearColor = new C4(0.16, 0.11, 0.08, 1);
    scene.skipPointerMovePicking = true;
    const ctl = newCtl('room', scene); R = ctl;
    ctl.dotTex = dotTex(scene);
    ctl.mats.visor = mat(scene, 'visor', '#26304A', { spec: 0.6, power: 80 });
    ctl.mats.eye = glowMat(scene, 'eye', '#E8FBFF', 0.9);
    ctl.mats.blob = blobMaterial(scene);
    const follow = new B.ArcRotateCamera('room-follow', -HALF, 0.84, 13.5, new V3(0, 1.2, -1), scene);
    follow.minZ = 0.2; follow.maxZ = 200; follow.fov = 0.8;
    follow.lowerRadiusLimit = 9; follow.upperRadiusLimit = 17;
    follow.inputs.clear();
    const cineCam = new B.TargetCamera('room-cine', new V3(0, 8, -10), scene); cineCam.minZ = 0.1; cineCam.maxZ = 200; cineCam.fov = 0.8;
    ctl.follow = follow; ctl.cine = cineCam; scene.activeCamera = follow;
    const hemi = new B.HemisphericLight('rhemi', new V3(0.1, 1, -0.2), scene);
    hemi.diffuse = hex('#FFF2E2'); hemi.groundColor = hex('#9C7456'); hemi.specular = C3.Black(); hemi.intensity = 0.82;
    const dir = new B.DirectionalLight('rdir', new V3(-0.42, -1, -0.5), scene);
    dir.diffuse = hex('#FFE6C8'); dir.intensity = 0.62; dir.position = new V3(8, 16, 10);
    const sg = new B.ShadowGenerator(1024, dir);
    sg.usePercentageCloserFiltering = true; sg.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM; sg.darkness = 0.35; sg.bias = 0.002;
    ctl.sg = sg;
    const glow = new B.GlowLayer('rglow', scene, { mainTextureRatio: 0.5, blurKernelSize: 40 }); glow.intensity = 0.85; ctl.glow = glow;
    glowSelector(glow);
    const ip = scene.imageProcessingConfiguration;
    ip.contrast = 1.06; ip.exposure = 1.0; ip.vignetteEnabled = true; ip.vignetteWeight = 1.3; ip.vignetteColor = new C4(0.15, 0.08, 0.05, 0);
    // 바닥 · 벽
    const floorTex = woodTex(scene, 'floor', '#C9935A', '#A87543', false, 5); floorTex.uScale = 5; floorTex.vScale = 3.75;
    const floor = MB.CreateGround('rfloor', { width: 24, height: 18 }, scene);
    floor.material = mat(scene, 'rfloor', '#FFFFFF', { tex: floorTex, spec: 0.04 }); floor.receiveShadows = true; floor.metadata = { walk: true };
    const wallTex = woodTex(scene, 'wall', '#3B2A1E', '#22170F', true, 8); wallTex.uScale = 6; wallTex.vScale = 1.4;
    const wallM = mat(scene, 'rwall', '#FFFFFF', { tex: wallTex, spec: 0.03 });
    const back = MB.CreateBox('rback', { width: 24, height: 5.6, depth: 0.4 }, scene); back.position.set(0, 2.8, 7.2); back.material = wallM; back.receiveShadows = true; stat(back);
    for (const sx of [-1, 1]) { const side = MB.CreateBox('rside', { width: 0.4, height: 5.6, depth: 18 }, scene); side.position.set(sx * 12, 2.8, 0); side.material = wallM; stat(side); }
    const base = MB.CreateBox('rbase', { width: 24, height: 0.18, depth: 0.12 }, scene); base.position.set(0, 0.09, 6.96); base.material = mat(scene, 'rbase', '#5A3F2B'); stat(base);
    // 파란 포털
    ctl.portal = buildPortal(ctl, 0, 6.4, Math.PI, 1.0);
    Object.assign(ctl.portal.disc.metadata = ctl.portal.disc.metadata || {}, { hs: 'room-portal' });
    Object.assign(ctl.portal.ring.metadata = ctl.portal.ring.metadata || {}, { hs: 'room-portal' });
    // 창문 — 밤바다 위 가상의 섬
    const wx = 5.8, wy = 2.25, wz = 6.95;
    const frameParts = [];
    const fb = (wdt, hgt, x, y) => { const b = MB.CreateBox('wf', { width: wdt, height: hgt, depth: 0.22 }, scene); b.position.set(x, y, wz - 0.05); frameParts.push(b); };
    fb(3.5, 0.18, wx, wy + 1.15); fb(3.5, 0.18, wx, wy - 1.15); fb(0.18, 2.46, wx - 1.66, wy); fb(0.18, 2.46, wx + 1.66, wy); fb(0.08, 2.2, wx, wy); fb(3.3, 0.08, wx, wy + 0.25);
    const sill = MB.CreateBox('sill', { width: 3.9, height: 0.12, depth: 0.5 }, scene); sill.position.set(wx, wy - 1.28, wz - 0.25); frameParts.push(sill);
    const wfm = merge(frameParts, 'wframe', mat(scene, 'wframe', '#F2EADC', { spec: 0.08 })); stat(wfm); wfm.metadata = { hs: 'room-window' };
    ctl.viewTex = makeDT(scene, 'view', 512, 352, true);
    const view = MB.CreatePlane('view', { width: 3.2, height: 2.2 }, scene); view.position.set(wx, wy, wz + 0.04);
    const vm = new B.StandardMaterial('view', scene); vm.diffuseColor = C3.Black(); vm.specularColor = C3.Black(); vm.emissiveTexture = ctl.viewTex; vm.disableLighting = true;
    view.material = vm; stat(view); view.metadata = { hs: 'room-window' };
    const curtainM = mat(scene, 'curtain', '#9FC4E8', { spec: 0.02 });
    const cur = [];
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { const cb = MB.CreateCylinder('cur', { diameter: 0.32, height: 2.7, tessellation: 8 }, scene); cb.position.set(wx + sx * (2.0 + k * 0.22), wy - 0.05, wz - 0.32); cur.push(cb); }
    stat(merge(cur, 'curtains', curtainM));
    // 선반 · 책 · 기념물 자리
    const sh = [];
    const plank = MB.CreateBox('plank', { width: 3.4, height: 0.12, depth: 0.62 }, scene); plank.position.set(-5.8, 1.8, 6.7); sh.push(plank);
    for (const sx of [-1.4, 1.4]) { const br = MB.CreateBox('br', { width: 0.1, height: 0.4, depth: 0.5 }, scene); br.position.set(-5.8 + sx, 1.58, 6.75); sh.push(br); }
    const shelfM = merge(sh, 'shelf', mat(scene, 'shelf', '#A97A4D', { spec: 0.05 })); stat(shelfM); shelfM.metadata = { hs: 'room-shelf' };
    const bookCols = ['#F7A58C', '#9FD2F2', '#FFD98C', '#A7DDB2'];
    bookCols.forEach((col, k) => { const bk = MB.CreateBox('book', { width: 0.16, height: 0.62 - k * 0.05, depth: 0.46 }, scene); bk.position.set(-7.25 + k * 0.19, 1.86 + (0.62 - k * 0.05) / 2, 6.68); bk.material = mat(scene, 'book' + k, col, { spec: 0.05 }); stat(bk); });
    ctl.memento = buildMemento(ctl, -5.5, 1.87, 6.66);
    ctl.memento.setEnabled(false);
    // 액자 (꼭대기 사진)
    const pf = MB.CreateBox('pframe', { width: 1.9, height: 1.22, depth: 0.08 }, scene); pf.position.set(-2.6, 2.75, 6.98); pf.material = mat(scene, 'pframe', '#F2EADC', { spec: 0.1 });
    ctl.photoTex = makeDT(scene, 'photo', 512, 288, true);
    { const pc = ctl.photoTex.getContext(); pc.fillStyle = '#27325E'; pc.fillRect(0, 0, 512, 288); ctl.photoTex.update(true); }
    const pic = MB.CreatePlane('pic', { width: 1.7, height: 1.02 }, scene); pic.position.set(-2.6, 2.75, 6.93);
    const pm = new B.StandardMaterial('pic', scene); pm.diffuseColor = C3.Black(); pm.specularColor = C3.Black(); pm.emissiveTexture = ctl.photoTex; pm.disableLighting = true; pic.material = pm;
    ctl.photo = new B.TransformNode('photo-node', scene); pf.parent = ctl.photo; pic.parent = ctl.photo; ctl.photo.setEnabled(false); ctl.photoSrc = '';
    // 침대 · 책상 · 화분 · 러그
    const bed = new B.TransformNode('bed', scene); bed.position.set(-8.6, 0, 2.2);
    const bedF = MB.CreateBox('bedf', { width: 2.4, height: 0.5, depth: 3.9 }, scene); bedF.position.y = 0.25; bedF.parent = bed; bedF.material = mat(scene, 'bedf', '#A97A4D', { spec: 0.05 });
    const head = MB.CreateBox('bedh', { width: 2.4, height: 1.2, depth: 0.2 }, scene); head.position.set(0, 0.6, 1.95); head.parent = bed; head.material = bedF.material;
    const matt = MB.CreateBox('matt', { width: 2.2, height: 0.3, depth: 3.6 }, scene); matt.position.y = 0.62; matt.parent = bed; matt.material = mat(scene, 'matt', '#FBF6EE', { spec: 0.02 });
    const blanket = MB.CreateBox('blk', { width: 2.28, height: 0.16, depth: 2.3 }, scene); blanket.position.set(0, 0.78, -0.62); blanket.parent = bed; blanket.material = mat(scene, 'blk', '#9FC4E8', { spec: 0.02 });
    const pillow = MB.CreateBox('pil', { width: 1.5, height: 0.22, depth: 0.7 }, scene); pillow.position.set(0, 0.86, 1.3); pillow.parent = bed; pillow.material = matt.material;
    [bedF, head, matt, blanket, pillow].forEach(m => { stat(m); sg.addShadowCaster(m); m.receiveShadows = true; });
    ctl.dress.bed = { x: -8.6, z: 2.2, clay: [bedF, head, matt, blanket, pillow] };   // 머리 = +z
    const desk = new B.TransformNode('desk', scene); desk.position.set(8.6, 0, 2.8);
    const dtop = MB.CreateBox('dtop', { width: 2.2, height: 0.12, depth: 1.3 }, scene); dtop.position.y = 1.1; dtop.parent = desk;
    const dl = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = MB.CreateBox('dl', { width: 0.1, height: 1.05, depth: 0.1 }, scene); l.position.set(sx * 0.98, 0.52, sz * 0.55); dl.push(l); }
    const dlegs = merge(dl, 'dlegs', mat(scene, 'dleg', '#8A6440'), desk);
    dtop.material = mat(scene, 'dtop', '#B98A5C', { spec: 0.06 });
    const lampStem = MB.CreateCylinder('lst', { diameter: 0.06, height: 0.7, tessellation: 6 }, scene); lampStem.position.set(0.7, 1.5, 0.3); lampStem.parent = desk; lampStem.material = mat(scene, 'lst', '#3A4466');
    const shade = MB.CreateCylinder('lsh', { diameterTop: 0.24, diameterBottom: 0.5, height: 0.34, tessellation: 16 }, scene); shade.position.set(0.7, 1.9, 0.3); shade.parent = desk; shade.material = mat(scene, 'lsh', '#FFD98C', { emissive: '#6E5420' });
    const lb = MB.CreateSphere('lb', { diameter: 0.18, segments: 8 }, scene); lb.position.set(0.7, 1.76, 0.3); lb.parent = desk; lb.material = glowMat(scene, 'lb', '#FFE2A8', 1.0); markGlow(lb);
    const book = MB.CreateBox('dbook', { width: 0.7, height: 0.08, depth: 0.5 }, scene); book.position.set(-0.4, 1.2, 0); book.parent = desk; book.material = mat(scene, 'dbook', '#5B8DEF');
    [dtop, dlegs, lampStem, shade, book].forEach(m => { stat(m); sg.addShadowCaster(m); });
    ctl.dress.desk = { x: 8.6, z: 2.8, top: 1.16, clay: [dtop, dlegs, lampStem, shade, book], bulb: lb };
    const stool = MB.CreateCylinder('stool', { diameter: 0.7, height: 0.6, tessellation: 18 }, scene); stool.position.set(8.4, 0.3, 1.5); stool.material = mat(scene, 'stool', '#F6B2C5'); stat(stool); sg.addShadowCaster(stool);
    ctl.dress.stool = { x: 8.4, z: 1.5, clay: [stool] };
    ctl.dress.plants = { list: [], clay: [] };
    const plants = [[-10.4, 5.6], [10.4, 5.8], [10.6, -4.5]];
    plants.forEach(([x, z], k) => {
      const pot = MB.CreateCylinder('pot', { diameterTop: 0.9, diameterBottom: 0.65, height: 0.8, tessellation: 16 }, scene); pot.position.set(x, 0.4, z); pot.material = mat(scene, 'pot', '#E6A27C'); stat(pot); sg.addShadowCaster(pot);
      ctl.dress.plants.list.push([x, z]); ctl.dress.plants.clay.push(pot);
      const lv = [];
      for (let j = 0; j < 4; j++) { const s = MB.CreateIcoSphere('pl', { radius: 0.45 - j * 0.04, subdivisions: 1, flat: true }, scene); s.position.set(x + Math.cos(j * 2.1) * 0.22, 1.05 + j * 0.28, z + Math.sin(j * 2.1) * 0.22); lv.push(s); }
      const lm = merge(lv, 'plant', mat(scene, 'plant' + k, PAL.leaf[k], { spec: 0.02 })); stat(lm); sg.addShadowCaster(lm);
      ctl.dress.plants.clay.push(lm);
      ctl.obstacles.push({ x, z, rx: 0.7, rz: 0.7 });
    });
    const rugTex = canvasTex(scene, 'rug', 256, 256, (c) => {
      c.clearRect(0, 0, 256, 256);
      const cols = ['#F6E1C8', '#F2C9A8', '#F6E1C8', '#E9B48F'];
      cols.forEach((col, k) => { c.fillStyle = col; c.beginPath(); c.arc(128, 128, 126 - k * 24, 0, TAU); c.fill(); });
    }, { alpha: true });
    const rug = MB.CreateDisc('rug', { radius: 2.6, tessellation: 48 }, scene); rug.rotation.x = HALF; rug.position.set(0, 0.02, 0.6);
    const rm = mat(scene, 'rug', '#FFFFFF', { tex: rugTex, spec: 0, zOffset: -1 }); rm.useAlphaFromDiffuseTexture = true; rugTex.hasAlpha = true; rug.material = rm; rug.receiveShadows = true; stat(rug);
    ctl.obstacles.push({ x: -8.6, z: 2.2, rx: 1.55, rz: 2.2 }, { x: 8.6, z: 2.8, rx: 1.4, rz: 0.95 }, { x: 0, z: 6.6, rx: 1.4, rz: 0.6 });
    // 플레이어
    const s = DL.state || {}, pl = s.player || {};
    ctl.points = { 'room-spawn': [0, -1.6] };
    ctl.me = { id: 'me', x: 0, z: -1.6, y: 0, yaw: 0, av: makeAvatar(ctl, 'me', pl.color || PAL.me), target: null, path: null, pendingUse: null, seat: null };
    const P = ctl.me;
    P.ov = ovEntity('room:me', 'room', pl.name || '지안', out => out.set(P.x, P.y + 2.32 + P.av.body.position.y, P.z));
    ctl.hot = [
      { id: 'room-portal', x: 0, z: 4.9, r: 2.3, y: 4.0, label: () => '가상의 섬으로', enabled: () => true },
      { id: 'room-window', x: 5.8, z: 5.3, r: 1.9, y: 4.3, label: () => '창밖 보기', enabled: () => true },
      { id: 'room-shelf', x: -5.6, z: 5.3, r: 1.9, y: 3.4, label: () => '기념물 선반', enabled: () => true, visible: () => ctl.memento.isEnabled() }
    ];
    ctl.obstaclesLive = () => ctl.obstacles;
    return ctl;
  }
  function buildMemento(ctl, x, y, z) {
    const scene = ctl.scene;
    const root = new B.TransformNode('memento', scene); root.position.set(x, y, z);
    const base = MB.CreateCylinder('mbase', { diameter: 0.7, height: 0.08, tessellation: 20 }, scene); base.position.y = 0.04; base.parent = root;
    base.material = mat(scene, 'mbase', '#5A3F2B'); base.isPickable = false;
    const fr = [];
    const ring = MB.CreateTorus('mring', { diameter: 0.78, thickness: 0.035, tessellation: 40 }, scene); ring.rotation.x = HALF; ring.position.y = 0.55; fr.push(ring);
    for (const sx of [-1, 1]) fr.push(beam(scene, new V3(sx * 0.28, 0.06, 0), new V3(0, 0.55, 0), 0.03, 5));
    for (let i = 0; i < 12; i++) { const a = lineAngle(i); fr.push(beam(scene, new V3(0, 0.55, 0), new V3(Math.cos(a) * 0.39, 0.55 + Math.sin(a) * 0.39, 0), 0.012, 4)); }
    const frm = merge(fr, 'mframe', mat(scene, 'mframe', '#F5EEE3', { spec: 0.2 }), root); frm.isPickable = false;
    const dots = [];
    for (let i = 0; i < 12; i++) { const a = lineAngle(i); const d = MB.CreateSphere('md', { diameter: 0.055, segments: 6 }, scene); d.position.set(Math.cos(a) * 0.39, 0.55 + Math.sin(a) * 0.39, -0.02); dots.push(d); }
    const dm = merge(dots, 'mdots', glowMat(scene, 'mdots', PAL.bulb, 1.0), root); dm.isPickable = false;
    markGlow(dm);
    return root;
  }
  function blobMaterial(scene) {
    const m = new B.StandardMaterial('blob', scene);
    m.diffuseColor = C3.Black(); m.specularColor = C3.Black(); m.disableLighting = true;
    m.opacityTexture = blobTex(scene); m.zOffset = -6;
    return m;
  }

  /* ═════════════════════════════ 섬 장면 조립 ═════════════════════════════ */
  function newCtl(name, scene) {
    // dress = 찰흙 소품의 자리 · 원본 메시(기획/28 B): js/island-dress.js 가 같은 자리에 CC0 모델을 놓고 찰흙을 숨긴다(못 읽으면 찰흙 그대로)
    return { name, scene, mats: {}, hot: [], points: {}, obstacles: [], walkables: [], waterMats: [], holos: [], toyAnim: [], camMode: 'follow', cineTarget: new V3(), returning: null, dress: {} };
  }
  function buildIslandScene() {
    const scene = new B.Scene(engine);
    scene.clearColor = new C4(0.15, 0.2, 0.37, 1);
    scene.skipPointerMovePicking = true;
    scene.fogMode = B.Scene.FOGMODE_EXP2; scene.fogDensity = ISL_R0 > 80 ? 0.0024 : 0.0034; scene.fogColor = hex('#D8977F');
    const ctl = newCtl('island', scene); I = ctl;
    ctl.dotTex = dotTex(scene); ctl.grassTex = grassTex(scene); ctl.grassTex.uScale = ctl.grassTex.vScale = 6;
    ctl.mats.visor = mat(scene, 'visor', '#26304A', { spec: 0.6, power: 80 });
    ctl.mats.eye = glowMat(scene, 'eye', '#E8FBFF', 0.9);
    ctl.mats.blob = blobMaterial(scene);
    // 카메라
    const follow = new B.ArcRotateCamera('follow', -HALF, FOLLOW.beta, FOLLOW.radius, new V3(L.spawn[0], FOLLOW.lift, L.spawn[1]), scene);
    follow.lowerBetaLimit = 0.6; follow.upperBetaLimit = 1.52; follow.lowerRadiusLimit = 6; follow.upperRadiusLimit = 34;
    follow.wheelDeltaPercentage = 0.012; follow.panningSensibility = 0; follow.angularSensibilityX = 1400; follow.angularSensibilityY = 1600;
    follow.inertia = 0.85; follow.minZ = 0.3; follow.maxZ = 3200; follow.fov = FOLLOW.fov;
    follow.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');
    const cineCam = new B.TargetCamera('cine', new V3(0, 30, -120), scene); cineCam.minZ = 0.1; cineCam.maxZ = 3200; cineCam.fov = 0.82;
    ctl.follow = follow; ctl.cine = cineCam; scene.activeCamera = cineCam;
    // 빛 — 낮은 해(따뜻한 직사광) + 차가운 하늘빛 반구광
    const hemi = new B.HemisphericLight('hemi', new V3(0, 1, 0), scene); hemi.specular = C3.Black(); hemi.groundColor = hex('#8A6A52');
    const sun = new B.DirectionalLight('sun', new V3(0.5, -0.3, -0.5), scene); sun.specular = hex('#FFCFA6');
    sun.autoCalcShadowZBounds = true;
    ctl.hemi = hemi; ctl.sun = sun;
    const sg = new B.ShadowGenerator(1024, sun);
    sg.usePercentageCloserFiltering = true; sg.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM;
    sg.bias = 0.0016; sg.normalBias = 0.035; sg.darkness = 0.12;
    ctl.sg = sg;
    const glow = new B.GlowLayer('glow', scene, { mainTextureRatio: 0.5, blurKernelSize: 48 }); glow.intensity = 0.8;
    glowSelector(glow);
    ctl.glow = glow;
    const pipe = new B.DefaultRenderingPipeline('dl-pipe', true, scene, [follow, cineCam]);
    pipe.samples = engine.webGLVersion >= 2 ? 4 : 1;
    pipe.fxaaEnabled = engine.webGLVersion < 2;
    pipe.bloomEnabled = true; pipe.bloomThreshold = 0.8; pipe.bloomWeight = 0.22; pipe.bloomKernel = 48; pipe.bloomScale = 0.5;
    pipe.imageProcessingEnabled = true;
    const ip = pipe.imageProcessing;
    ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.12; ip.contrast = 1.1;
    ip.vignetteEnabled = true; ip.vignetteWeight = 0.7; ip.vignetteStretch = 0.2; ip.vignetteColor = new C4(0.1, 0.07, 0.14, 0);
    ctl.pipe = pipe;
    // 그림 비교판(?gfx=hi | toon, js/gfx.js): 붙였을 때만 빛 · 그림자 · 림 · 셀 셰이딩 · 테두리를 바꾼다. 안 붙이면 아무것도 안 함
    if (GFX) { const gx = DL.Gfx.apply(scene, { kind: 'island', sun, hemi, sg, cameras: [follow, cineCam] }); if (gx && gx.sg) ctl.sg = gx.sg; ctl.gfx = gx; }
    // 세계
    buildSky(ctl); buildSea(ctl); buildGround(ctl); buildPlazaAndPaths(ctl);
    buildWheel(ctl); buildCoaster(ctl); buildHarmonia(ctl); buildSign(ctl); buildSafari(ctl);
    buildBigTree(ctl); buildCarousel(ctl); buildTent(ctl); buildLampsBenches(ctl); buildBalloons(ctl);
    buildSignConsole(ctl); buildInfoDesk(ctl);
    buildBirds(ctl); buildIslets(ctl); buildPathLights(ctl);
    ctl.portal = buildPortal(ctl, L.portal[0], L.portal[1], yawOf(L.portalFace[0], L.portalFace[1]), 1.05);
    Object.assign(ctl.portal.disc.metadata = ctl.portal.disc.metadata || {}, { hs: 'island-portal' });
    Object.assign(ctl.portal.ring.metadata = ctl.portal.ring.metadata || {}, { hs: 'island-portal' });
    ctl.obstacles.push({ x: L.portal[0], z: L.portal[1], rx: 1.1, rz: 1.1 });
    if (ISL_R0 > 80) buildWideIsland(ctl);
    buildFlora(ctl);
    // 오선지 빛줄기: 관람차 허브 → 하모니아, 롤러코스터 꼭대기 → 하모니아
    const hw = wheelLocal(0, -1.7);
    ctl.staffW = buildStaff(ctl, 'staff-w', new V3(hw[0], WHEEL.hubY, hw[1]), ctl.H.top, 24, 0.55);
    ctl.staffC = buildStaff(ctl, 'staff-c', ctl.C.topPoint, ctl.H.top, 13, 0.42);
    ctl.staffFlash = 0;
    const sdot = MB.CreateSphere('staff-dot', { diameter: 0.3, segments: 6 }, scene);
    sdot.material = glowMat(scene, 'staff-dot', '#CDEFFF', 1.0); sdot.isPickable = false; sdot.alwaysSelectAsActiveMesh = true;
    ctl.staffDots = { mesh: sdot, buf: new Float32Array(16 * 16) };
    sdot.thinInstanceSetBuffer('matrix', ctl.staffDots.buf, 16, false);
    markGlow(sdot);
    // 연출용: 불꽃 · 달리는 빛
    const sp = new B.ParticleSystem('spark', 260, scene);
    sp.particleTexture = ctl.dotTex; sp.emitter = new V3(0, -50, 0); sp.createSphereEmitter(0.15);
    sp.minEmitPower = 1.5; sp.maxEmitPower = 4.2; sp.gravity = new V3(0, -3.5, 0);
    sp.minLifeTime = 0.35; sp.maxLifeTime = 0.9; sp.minSize = 0.1; sp.maxSize = 0.28; sp.emitRate = 0;
    sp.color1 = new C4(1, 0.8, 0.35, 1); sp.color2 = new C4(1, 0.9, 0.6, 1); sp.colorDead = new C4(1, 0.6, 0.2, 0);
    sp.blendMode = B.ParticleSystem.BLENDMODE_ADD; sp.start();
    ctl.spark = sp;
    const mkRunner = (name, col, trailCol, d) => {
      const m = MB.CreateSphere(name, { diameter: d || 0.55, segments: 12 }, scene);
      m.material = glowMat(scene, name, col, 1.6); m.isPickable = false; m.setEnabled(false);
      markGlow(m);
      const ps = new B.ParticleSystem(name + '-trail', 220, scene);
      ps.particleTexture = ctl.dotTex; ps.emitter = m; ps.minEmitBox = new V3(-0.05, -0.05, -0.05); ps.maxEmitBox = new V3(0.05, 0.05, 0.05);
      ps.direction1 = new V3(-0.2, -0.2, -0.2); ps.direction2 = new V3(0.2, 0.2, 0.2); ps.minEmitPower = 0.05; ps.maxEmitPower = 0.25;
      ps.minLifeTime = 0.3; ps.maxLifeTime = 0.7; ps.minSize = 0.12; ps.maxSize = 0.34; ps.emitRate = 0;
      ps.color1 = trailCol.clone(); ps.color2 = trailCol.clone(); ps.colorDead = new C4(trailCol.r, trailCol.g, trailCol.b, 0);
      ps.blendMode = B.ParticleSystem.BLENDMODE_ADD; ps.start();
      return { mesh: m, ps };
    };
    ctl.runner = mkRunner('runner', '#FFF2CC', new C4(1, 0.82, 0.45, 0.9));
    ctl.runner2 = mkRunner('runner2', '#E6F8FF', new C4(0.55, 0.85, 1, 0.8), 0.4);
    ctl.noteRunners = [0, 1, 2, 3, 4].map(j => mkRunner('note' + j, '#E6F8FF', new C4(0.45, 0.82, 1, 0.8), 0.34));
    // 꼭대기에서 보이는 고장 표시
    ctl.markers = {};
    const mkMat = glowMat(scene, 'marker', PAL.bulb, 1.0);
    const beamMat = glowMat(scene, 'marker-beam', PAL.bulb, 0.8); beamMat.alpha = 0.32; beamMat.alphaMode = B.Constants.ALPHA_ADD;
    for (const [mname, cons] of [['wheel', ctl.W.console], ['coaster', ctl.C.console], ['harmonia', ctl.H.console], ['sign', ctl.S.console]]) {
      const node = new B.TransformNode('marker-' + mname, scene); node.position.set(cons.x, 0, cons.z);
      const gem = MB.CreatePolyhedron('gem', { type: 1, size: 0.9 }, scene); gem.position.y = 6.5; gem.parent = node; gem.material = mkMat; gem.isPickable = false;
      const bm = MB.CreateCylinder('mbeam', { diameterTop: 0.15, diameterBottom: 0.9, height: 6, tessellation: 12 }, scene); bm.position.y = 3; bm.parent = node; bm.material = beamMat; bm.isPickable = false;
      const ring = MB.CreateTorus('mring', { diameter: 3.2, thickness: 0.14, tessellation: 40 }, scene); ring.position.y = 0.1; ring.parent = node; ring.material = mkMat; ring.isPickable = false;
      markGlow(gem); markGlow(ring);
      node.setEnabled(false);
      ctl.markers[mname] = { node, gem };
    }
    // 곤돌라 창틀 (탈 때 카메라에 붙음)
    ctl.rideFrameMat = mat(scene, 'ride-frame', '#FFD98C', { spec: 0.2 });
    ctl.rideFrameMat.emissiveColor = new C3(0.12, 0.1, 0.08);
    const rf = new B.TransformNode('ride-frame', scene); rf.parent = cineCam;
    const fpart = (w, h, d, x, y, z) => { const b = MB.CreateBox('rfp', { width: w, height: h, depth: d }, scene); b.position.set(x, y, z); return b; };
    const rfm = merge([fpart(0.07, 1.3, 0.05, -0.66, 0, 0.62), fpart(0.07, 1.3, 0.05, 0.66, 0, 0.62), fpart(1.6, 0.06, 0.05, 0, 0.385, 0.62), fpart(1.6, 0.09, 0.2, 0, -0.37, 0.6)], 'ride-frame', ctl.rideFrameMat, rf);
    rfm.isPickable = false; rfm.renderingGroupId = 1;
    ctl.rideFrame = rf; rf.setEnabled(false);
    // 자리 · 걷는 지점
    const wc = ctl.W.console, cc = ctl.C.console;
    ctl.points = {
      'island-spawn': L.spawn.slice(), 'wp-portal': [-2.5, -33], 'wp-plaza': [-7, -9], 'wp-sign': [5.2, -25.4], 'wp-tree': [-6, -23],
      'wp-harmonia': [5.2, -5.2], 'wp-wheel': [wc.x + wc.fx * 4.4, wc.z + wc.fz * 4.4], 'wp-coaster': [cc.x + cc.fx * 4.4, cc.z + cc.fz * 4.4], 'wp-safari': [-20.5, -9]
    };
    for (const id in SEATS) ctl.points[id] = [SEATS[id].ax, SEATS[id].az];
    Object.assign(ctl.points, ctl.placePoints || {});
    const ride = wheelLocal(0, -6.9);
    ctl.points['wheel-ride'] = ride;
    ctl.points['safari-gate'] = [ctl.SF.gateX + 2.3, ctl.SF.gateZ];
    ctl.points['island-portal'] = [L.portal[0] + L.portalFace[0] * 2.2, L.portal[1] + L.portalFace[1] * 2.2];
    ctl.points.sign = [ctl.S.x + ctl.S.front[0] * 4.6, ctl.S.z + ctl.S.front[1] * 4.6];
    ctl.points['info-desk'] = [ctl.INFO.x + ctl.INFO.front[0] * 2.7, ctl.INFO.z + ctl.INFO.front[1] * 2.7];
    ctl.points['wp-info'] = ctl.points['info-desk'].slice();
    // 장애물: 사파리 문이 열리면 울타리만
    ctl.obsClosed = ctl.obstacles.slice();
    ctl.obsOpen = ctl.obstacles.filter(o => o !== ctl.SF.closedObstacle).concat(ctl.SF.fenceObstacles,
      ctl.SF.trees.map(t => ({ x: t[0], z: t[1], rx: 0.7, rz: 0.7 })), ctl.SF.animals.map(a => ({ x: a.x, z: a.z, rx: 0.9, rz: 0.9 })));
    ctl.obstaclesLive = () => (ctl.SF.open > 0.5 ? ctl.obsOpen : ctl.obsClosed);
    buildNav(ctl);
    trimGlowOccluders(ctl);
    CAM_BLOCK.length = 0;
    CAM_BLOCK.push([L.harm[0], L.harm[1], 6.6, -1, 15.5], [L.tent[0], L.tent[1], 5.6, -1, 9.5], [L.carousel[0], L.carousel[1], 5.8, -1, 7.2],
      [L.tree[0], L.tree[1], 3.8, 4.6, 11.5], [L.coaster[0], L.coaster[1], 0.1, 0, 0]);
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) { const p = wheelLocal(sx * 8.6, sz * 3.7); CAM_BLOCK.push([p[0], p[1], 1.6, -1, 8]); }
    // 핫스폿
    const vis = () => effStage('wheel', machines().wheel.stage);
    ctl.hot = [
      { id: 'island-portal', x: ctl.points['island-portal'][0], z: ctl.points['island-portal'][1], r: 3.0, y: 4.4, label: () => '마이룸으로', enabled: () => true },
      { id: 'sign', x: ctl.points.sign[0], z: ctl.points.sign[1], r: 4.2, y: 3.0, label: () => '오늘의 고장 보기', enabled: () => true },
      { id: 'info-desk', x: ctl.points['info-desk'][0], z: ctl.points['info-desk'][1], r: 2.9, y: 3.0, label: () => '광장 인포메이션 · 파티 찾기', enabled: () => true },
      { id: 'wheel-ride', x: ride[0], z: ride[1], r: 2.9, y: 2.6, label: () => (vis() >= 3 ? '관람차 타기' : '2단계가 끝나면 탈 수 있어요'), enabled: () => vis() >= 3 },
      { id: 'safari-gate', x: ctl.points['safari-gate'][0], z: ctl.points['safari-gate'][1], r: 3.4, y: 3.2, label: () => (vis() >= 4 ? '사파리 들어가기' : '관람차 3단계가 끝나면 열려요'), enabled: () => vis() >= 4 }
    ];
    for (const id in SEATS) {
      const s = SEATS[id];
      ctl.hot.push({
        id, x: s.ax, z: s.az, r: 1.35, y: 2.2,
        label: () => { if (s.occ && s.occ !== 'me') { const b = G.bots.get(s.occ); return `${josa(b ? b.name : '친구', '이', '가')} 앉아 있어요`; } return s.role === 'circuit' ? (s.machine === 'sign' ? '도트석 앉기' : '회로석 앉기') : '코드석 앉기'; },
        enabled: () => !s.occ
      });
    }
    // 플레이어
    const st = DL.state || {}, pl = st.player || {};
    ctl.me = { id: 'me', x: L.spawn[0], z: L.spawn[1], y: 0, yaw: 0, av: makeAvatar(ctl, 'me', pl.color || PAL.me), target: null, path: null, pendingUse: null, seat: null };
    const P = ctl.me;
    P.ov = ovEntity('island:me', 'island', pl.name || '지안', out => out.set(P.x, P.y + 2.32 + P.av.body.position.y, P.z));
    ctl.time = 0; ctl.dusk = -1; ctl.duskTarget = 0;
    setDusk(0);
    return ctl;
  }

  /* ═════════════════════════════ 매 프레임 ═════════════════════════════ */
  const _m4 = new Mx(), _v = new V3(), _v2 = new V3();
  function updatePlayer(ctl, dt, nowMs) {
    const P = ctl.me;
    let moving = false;
    const SPD = (G.moba && DL.Skills && DL.Skills.MOVE ? DL.Skills.MOVE.speed : 6.2) * (ctl === I && VEH.kind ? 2 : 1);      // 탈것이 있으면 두 배 (섬에서만) · 덧붙임: moba 조작이면 토벌과 같은 빠르기(skills.js MOVE.speed)
    const px0 = P.x, pz0 = P.z;
    if (!P.seat && inputActive()) {
      const f = (keys.up ? 1 : 0) - (keys.down ? 1 : 0), s = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (f || s) {
        P.target = null; P.path = null; P.pendingUse = null;
        const cam = ctl.scene.activeCamera;
        let fx, fz;
        if (cam === ctl.follow) { fx = -Math.cos(ctl.follow.alpha); fz = -Math.sin(ctl.follow.alpha); }
        else { fx = ctl.cineTarget.x - cam.position.x; fz = ctl.cineTarget.z - cam.position.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; }
        moving = stepWalker(ctl, P, dt, SPD, fx * f + fz * s, fz * f - fx * s);
      } else if (P.target && !P.dashing) {          // dashing: 덧붙임(playerDash) — 구르는 동안엔 걷지 않고, 끝나면 남은 걷기 명령을 이어 간다
        if (!P.path) P.path = ctl.nav ? findPath(ctl, P.x, P.z, P.target.x, P.target.z) : [[P.target.x, P.target.z]];
        const pt = P.path[0];
        const dx = pt[0] - P.x, dz = pt[1] - P.z, d = Math.hypot(dx, dz);
        let arrived = d < 0.35;
        // controls:'moba' — 마지막 점은 0.35 앞에서 서지 않고, 이번 걸음에 닿으면 그 점에 딱 선다(미끄러짐 · 넘침 없음)
        if (G.moba && P.path.length === 1) {
          arrived = d <= SPD * dt / 1000;
          if (arrived && d > 1e-4) { collide(ctl, pt[0], pt[1], 0.45, _cxz); P.x = _cxz[0]; P.z = _cxz[1]; P.yaw += angDiff(P.yaw, yawOf(dx, dz)) * (1 - Math.exp(-dt * 0.014)); moving = true; }
        }
        if (arrived) {
          P.path.shift();
          if (!P.path.length) {
            const use = P.pendingUse; P.target = null; P.path = null; P.pendingUse = null;
            if (use) { const h = ctl.hot.find(hh => hh.id === use); if (h && Math.hypot(P.x - h.x, P.z - h.z) < h.r + 0.3) useHot(h); }
          }
        } else {
          const bx = P.x, bz = P.z;
          moving = stepWalker(ctl, P, dt, SPD, dx, dz);
          const prog = Math.hypot(P.x - bx, P.z - bz);
          P.stuck = prog < SPD * dt / 1000 * 0.25 ? (P.stuck || 0) + dt : 0;
          if (P.stuck > 700) { P.target = null; P.path = null; P.pendingUse = null; P.stuck = 0; }
        }
      }
    }
    if (ctl === I) vehicleUpdate(P, dt, moving, nowMs);
    placeAvatar(ctl, P);
    animAvatar(P.av, dt, moving || !!P.dashing, nowMs, SPD / 6.2);
    // 카메라가 플레이어를 따라감 (덧붙임: controls:'moba' 에서 view.follow('free') 면 따라가지 않고 화면 밀기만 — moba-controls.js)
    if (ctl.scene.activeCamera === ctl.follow && !ctl.viewFree) {
      const t = ctl.follow.target, k = 1 - Math.exp(-dt * 0.009);
      let tx = P.x, tz = P.z;
      if (ctl === R) { tx = clamp(tx, -4.5, 4.5); tz = clamp(tz, -3.5, 1.5); }
      const lift = ctl === I ? FOLLOW.lift : 1.5;
      if (G.moba && ctl === I) {
        // controls:'moba' — 걷는 쪽으로 살짝 앞서 본다(흔들림 · 자동 회전 없음). 거리는 고정이라 가림 피하기(camAvoid)도 안 한다
        const vk = 1 - Math.exp(-dt * 0.006), sec = Math.max(dt, 1) / 1000;
        P.leadX = (P.leadX || 0) + (((P.x - px0) / sec) * 0.28 - (P.leadX || 0)) * vk;
        P.leadZ = (P.leadZ || 0) + (((P.z - pz0) / sec) * 0.28 - (P.leadZ || 0)) * vk;
        tx += P.leadX; tz += P.leadZ;
      }
      t.x += (tx - t.x) * k; t.y += (P.y + lift + P.av.sitK * 0.3 - t.y) * k; t.z += (tz - t.z) * k;
      if (ctl === I && !G.moba) camAvoid(ctl, dt);
    }
  }
  function updateBots(dt, nowMs) {
    for (const b of G.bots.values()) {
      let moving = false;
      if (b.path && b.path.length && !b.seat) {
        const pt = b.path[0];
        const dx = pt[0] - b.x, dz = pt[1] - b.z, d = Math.hypot(dx, dz);
        if (d < 0.3) {
          b.path.shift();
          if (!b.path.length) { b.path = null; const r = b.resolve; b.resolve = null; if (r) r(true); }
        } else {
          const bx = b.x, bz = b.z;
          moving = stepWalker(I, b, dt, 3.4, dx, dz);
          const prog = Math.hypot(b.x - bx, b.z - bz);
          b.stuck = prog < 3.4 * dt / 1000 * 0.2 ? (b.stuck || 0) + dt : 0;
          if (b.stuck > 1500) { b.x = pt[0]; b.z = pt[1]; b.stuck = 0; }
        }
      }
      placeAvatar(I, b);
      animAvatar(b.av, dt, moving, nowMs, 3.4 / 6.2);
    }
  }
  function updateIsland(dt, nowMs) {
    const ctl = I, W = ctl.W, H = ctl.H, C = ctl.C, SF = ctl.SF;
    ctl.time += dt / 1000;
    const t = ctl.time;
    const cam = ctl.scene.activeCamera;
    // 셰이더
    ctl.skyMat.setVector3('sunDir', ctl.sunDir); ctl.skyMat.setFloat('dusk', ctl.dusk); ctl.skyMat.setFloat('time', t); ctl.skyMat.setFloat('stars', 0.3 + 0.7 * ctl.dusk);
    for (const m of ctl.waterMats) { m.setVector3('cam', cam.globalPosition); m.setFloat('time', t); m.setVector3('sunDir', ctl.sunDir); m.setFloat('dusk', ctl.dusk); }
    ctl.portal.mat.setFloat('time', t); ctl.portal.mat.setFloat('boost', ctl.portal.boost);
    // 관람차
    if (!W.manual) {
      const target = effStage('wheel', machines().wheel.stage) >= 3 && !LOCK.wheel ? W.baseSpeed : (LOCK.wheel ? W.speed : 0);
      W.speed += (target - W.speed) * (1 - Math.exp(-dt * 0.0015));
      W.angle += W.speed * dt / 1000;
    }
    W.spin.rotation.z = W.angle;
    const swingAmp = W.manual ? 0 : (W.speed > 0.001 ? 0.025 : 0.008);
    for (let i = 0; i < 12; i++) W.gond[i].pivot.rotation.z = -W.angle + Math.sin(t * 0.9 + i * 1.7) * swingAmp;
    if (W.fault.isEnabled()) {
      const p = Math.pow(0.5 + 0.5 * Math.sin(t * 3.4), 3);
      W.faultMat.emissiveColor.set(1.0 * p * 0.85, 0.76 * p * 0.85, 0.29 * p * 0.85);
    }
    // 하모니아 — 밝기에 따라 빛 알갱이 수·속도·발광
    H.bump = Math.max(0, (H.bump || 0) - dt * 0.00002);
    const lvl = clamp(H.level + (H.bump || 0), 0, 1);
    H.shown += (lvl - H.shown) * (1 - Math.exp(-dt * 0.002));
    H.pulse = Math.max(0, H.pulse - dt * 0.0011);
    const sh = H.shown, pulse = H.pulse;
    const gearSpd = 0.12 + sh * 0.9 + (H.speedBoost || 0);
    for (const g of H.gears) g.node.rotation.y += g.dir * gearSpd * dt / 1000;
    const glowK = 0.25 + 0.75 * Math.pow(sh, 0.7) + pulse * 0.8;
    H.orbMat.emissiveColor.set(0.37 * glowK * 1.4, 0.82 * glowK * 1.2, 1.0 * glowK * 1.1);
    H.winMat.emissiveColor.set(0.37 * glowK * 0.6, 0.82 * glowK * 0.6, 1.0 * glowK * 0.62);
    H.phase += dt / 1000 * (0.03 + 0.08 * sh + (H.speedBoost || 0) * 0.12);
    const count = Math.min(H.grainMax, Math.round(12 + sh * 70 + (H.burst || 0) * 24));
    for (let j = 0; j < count; j++) {
      const path = H.helix[j % 2];
      const u = ((j / count + H.phase * (j % 2 ? 1.0 : 0.93)) % 1 + 1) % 1;
      const f = u * (path.length - 1), a = Math.floor(f), b = Math.min(path.length - 1, a + 1);
      V3.LerpToRef(path[a], path[b], f - a, _v);
      const s = 0.65 + 0.35 * Math.sin(t * 6 + j * 1.3);
      composeTo(H.grainBuf, j, s, s, s, 0, 0, 0, _v.x, _v.y + 0.12, _v.z);
    }
    H.grain.thinInstanceCount = count; H.grain.thinInstanceBufferUpdated('matrix');
    H.grainMat.emissiveColor.set(0.75 * (0.6 + sh * 0.6), 0.93 * (0.6 + sh * 0.6), 1.0 * (0.65 + sh * 0.55));
    // 오선지 빛줄기 — 밝기가 오를수록 뚜렷
    const staffA = clamp(0.04 + sh * 0.5 + pulse * 0.25 + (ctl.staffFlash || 0) * 0.6, 0, 1);
    ctl.staffW.mat.alpha = staffA; ctl.staffC.mat.alpha = staffA * 0.85;
    // 곤돌라 안에선 관람차→하모니아 빛줄기가 눈앞을 가르므로 숨긴다
    if (ctl.staffW.mesh.isEnabled() === G.riding) ctl.staffW.mesh.setEnabled(!G.riding);
    const nDots = Math.round(2 + sh * 10);
    const sd = ctl.staffDots;
    for (let j = 0; j < nDots; j++) {
      const st = (j % 3 === 2 || G.riding) ? ctl.staffC : ctl.staffW;
      const ln = st.lines[(j * 2) % 5];
      const u = ((t * 0.045 + j * 0.37) % 1);
      alongPolyline(ln, u, _v);
      const s = Math.sin(u * Math.PI) * 0.9 + 0.1;
      composeTo(sd.buf, j, s, s, s, 0, 0, 0, _v.x, _v.y, _v.z);
    }
    sd.mesh.thinInstanceCount = nDots; sd.mesh.thinInstanceBufferUpdated('matrix');
    // 서커스 천막 꼭대기 전구
    const tb = 0.35 + sh * 0.9 + pulse * 0.4;
    ctl.TN.bulbMat.emissiveColor.set(1.0 * tb, 0.76 * tb, 0.29 * tb);
    // 롤러코스터
    if (C.sigFault && C.faultIdx != null) {
      const p = Math.pow(0.5 + 0.5 * Math.sin(t * 3.0), 3) * 0.85;
      C.sigFault.emissiveColor.set(p, 0.76 * p, 0.29 * p);
    }
    if (C.run) {
      const i = Math.floor(((C.s % C.total) + C.total) % C.total / C.step) % C.n;
      C.v = clamp(C.v - 9.8 * C.T[i].y * dt / 1000 * 0.9, 4.5, 13);
      C.s += C.v * dt / 1000;
    }
    C.cars.forEach((node, k) => coasterPlace(C, C.s - k * 1.75, node, 0.12));
    // 회전목마 · 홀로그램 잎 · 새 · 풍선
    ctl.K.spin.rotation.y += dt / 1000 * 0.35;
    ctl.K.horses.forEach(h => { h.hb.position.y = Math.sin(t * 2.2 + h.ph) * 0.22; });
    ctl.T.holo.forEach(h => { h.node.rotation.y += h.dir * dt / 1000 * 0.12; h.node.position.y = Math.sin(t * 0.8 + h.dir) * 0.15; });
    ctl.BL.node.rotation.z = Math.sin(t * 0.9) * 0.04; ctl.BL.node.rotation.x = Math.sin(t * 0.7 + 1) * 0.03;
    for (const b of ctl.birds) {
      const a = t * b.sp + b.ph;
      b.node.position.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(a * 2.1) * 1.2, b.cz + Math.sin(a) * b.r);
      b.node.rotation.y = -a + Math.PI;
      const fl = Math.sin(t * 7 + b.ph * 3) * 0.5;
      b.wings[0].pv.rotation.z = fl; b.wings[1].pv.rotation.z = -fl;
    }
    for (const h of ctl.holos) h.mesh.position.y = h.y + Math.sin(t * 1.6 + h.ph) * 0.06;
    // 사파리: 물방울 줄기 · 동물 · 문
    if (SF.water > 0.001) {
      const per = SF.dropN / SF.streams.length;
      let n = 0;
      SF.streams.forEach((ctrlPts, si) => {
        for (let j = 0; j < per; j++) {
          const u = (t * 0.16 + j / per + si * 0.13) % 1;
          if (u > SF.water) continue;
          cubic(ctrlPts[0], ctrlPts[1], ctrlPts[2], ctrlPts[3], u, _v);
          const s = 0.6 + 0.4 * Math.sin(t * 9 + j * 1.7);
          composeTo(SF.dropBuf, n++, s, s, s, 0, 0, 0, _v.x, _v.y, _v.z);
        }
      });
      SF.drop.thinInstanceCount = n; SF.drop.thinInstanceBufferUpdated('matrix');
      SF.drop.setEnabled(n > 0);
      SF.jet.setEnabled(true); SF.jetMat.alpha = 0.32 * SF.water;
    } else if (SF.jet.isEnabled()) SF.jet.setEnabled(false);
    SF.doors.forEach(d => { d.pv.rotation.y = -d.dir * SF.open * 1.75; });
    SF.animals.forEach((a, k) => {
      if (!a.node.isEnabled()) return;
      if (a.name === 'rabbit') a.node.position.y = Math.max(0, Math.sin(t * 4 + a.ph)) * 0.25;
      else a.node.rotation.y += Math.sin(t * 0.5 + a.ph) * 0.002;
    });
    // 넓힌 섬의 놀이기구들
    if (ctl.wideAnim) for (const fn of ctl.wideAnim) fn(t, dt);
    // 다시 빚은 우리 기구들의 잔잔한 움직임(전광판 전구 흐름 · 점검대 등 · 하모니아 숨쉬기 …)
    for (const fn of ctl.toyAnim) fn(t, dt);
    // 전광판
    signTick(ctl.S, dt);
    // 포털 숨쉬기
    ctl.portal.boost = Math.max(0, ctl.portal.boost - dt * 0.0012);
    // 사람
    if (G.active === 'island') { updatePlayer(ctl, dt, nowMs); updateBots(dt, nowMs); }
    // 카메라 모드
    if (ctl.camMode === 'orbit' && ctl.orbit) {
      const o = ctl.orbit;
      o.a += dt / 1000 * (reduced() ? 0.012 : 0.042);
      const rr = 76 + Math.sin(o.a * 1.3) * 7, hh = 15 + Math.sin(o.a * 0.9 + 1) * 4;
      ctl.cine.position.set(6 + Math.cos(o.a) * rr, hh, 8 + Math.sin(o.a) * rr);
      ctl.cineTarget.set(8, 13, 10); ctl.cine.setTarget(ctl.cineTarget); ctl.cine.fov = 0.86;
    } else if (ctl.camMode === 'ride' && I.ride && I.rideFrame.isEnabled()) {
      gondolaEye(I.ride.gi, ctl.cine.position);
      ctl.cineTarget.copyFrom(rideLook(I.ride.gi)); ctl.cine.setTarget(ctl.cineTarget);
    }
    updateHotspots(G.active === 'island' ? ctl : null);
  }
  function updateRoom(dt, nowMs) {
    const ctl = R;
    ctl.time = (ctl.time || 0) + dt / 1000;
    ctl.portal.mat.setFloat('time', ctl.time); ctl.portal.mat.setFloat('boost', ctl.portal.boost || 0);
    ctl.portal.boost = Math.max(0, (ctl.portal.boost || 0) - dt * 0.0012);
    if (ctl.memento.isEnabled()) ctl.memento.rotation.y = Math.sin(ctl.time * 0.5) * 0.35;
    updatePlayer(ctl, dt, nowMs);
    updateHotspots(ctl);
  }

  const PERF = { acc: 0, n: 0, level: 0 };
  function frame() {
    if (G.paused) return;                 // pause(true): 전체 화면 덮개(다른 엔진의 미니게임 · 레이드)가 떠 있는 동안 섬을 그리지 않는다
    const dt = Math.min(engine.getDeltaTime() || 16.7, 50);
    const nowMs = performance.now();
    if (G.needSync) { G.needSync = false; sync(); }
    stepTweens(dt);
    const c = ctlActive();
    if (c === I) updateIsland(dt, nowMs); else if (c === R) updateRoom(dt, nowMs);
    if (c) { c.scene.render(); ovUpdate(c, nowMs); }
    // 노트북에서 60fps가 안 나오면 두 번까지 품질을 낮춘다 (5초씩 재고)
    if (PERF.level < 2 && c === I && G.active !== 'title' && (DL.World.quality || 'auto') === 'auto') {
      PERF.acc += dt; PERF.n++;
      if (PERF.acc > 5000) {
        const avg = PERF.acc / PERF.n;
        PERF.acc = 0; PERF.n = 0;
        if (avg <= 22) PERF.level = 2;                                   // 충분히 빠르다
        else if (PERF.level === 0) {
          PERF.level = 1;
          I.pipe.samples = 1; I.pipe.fxaaEnabled = true;
          if (engine.getHardwareScalingLevel() < 1) engine.setHardwareScalingLevel(1);
        } else {
          PERF.level = 2;
          I.pipe.bloomEnabled = false; I.glow.blurKernelSize = 24;
          I.sg.getShadowMap().refreshRate = 2;
          if (I.gfx) I.gfx.degrade();                                    // 그림 비교판이면 테두리 선부터 끈다
          engine.setHardwareScalingLevel(1.25);
        }
      }
    }
  }

  /* ═════════════════════════════ 동기화 (DL.state → 외관) ═════════════════════════════ */
  let lastSig = '';
  let lastWindow = '';
  function parseWheelFault(f) { const m = /^wheel-(\d+)-(\d+)$/.exec(f.id || ''); return m ? { line: +m[1], bulb: +m[2] } : (f.line ? { line: f.line, bulb: f.bulb || 10 } : null); }
  function sync(force) {
    if (!I || !R) return;
    const s = DL.state || {}, m = machines();
    const inv = (s.player && Array.isArray(s.player.inventory)) ? s.player.inventory : [];
    const faults = Array.isArray(s.faultsToday) ? s.faultsToday : [];
    const nowMs = performance.now();
    // 확인된(또는 오래된) 덮어쓰기 지우기
    for (const [k, until] of OVR.bulbs) { const i = Math.floor(k / 10), b = k % 10; if ((m.wheel.lines[i] | 0) > b || nowMs > until) OVR.bulbs.delete(k); }
    for (const [k, until] of OVR.signals) { if (m.coaster.signals[k] || nowMs > until) OVR.signals.delete(k); }
    for (const key in OVR.stage) { const o = OVR.stage[key]; if (!m[key] || m[key].stage >= o.stage || nowMs > o.until) delete OVR.stage[key]; }
    const bg = s.bulbGrades && typeof s.bulbGrades === 'object' ? s.bulbGrades : null;
    for (const [k, o] of OVR.grades) {
      const sg = bg && validGrade(bg[`wheel:${Math.floor(k / 10) + 1}:${(k % 10) + 1}`]);
      if ((sg && GRADE_RANK[sg] >= GRADE_RANK[o.g]) || nowMs > o.until) OVR.grades.delete(k);
    }
    const sig = JSON.stringify([m, faults.map(f => [f.id, f.status, f.machine]), inv.map(it => [it.id || it.type || it.kind, !!it.placed, (it.src || it.dataURL || it.url || it.image || '').length]),
      [...OVR.bulbs.keys()], [...OVR.signals.keys()], OVR.stage, LOCK, s.player && s.player.name, s.player && s.player.tag, s.player && s.player.color,
      bg, [...OVR.grades].map(([k, o]) => k + o.g), DL.RULES && DL.RULES.grades]);
    if (!force && sig === lastSig) return;
    lastSig = sig;
    const W = I.W, C = I.C;
    // 관람차
    if (!LOCK.wheel) {
      const st = effStage('wheel', m.wheel.stage);
      for (let i = 0; i < 12; i++) for (let b = 0; b < 10; b++) { const k = i * 10 + b; W.lit[k] = st >= 2 || b < (m.wheel.lines[i] | 0) || OVR.bulbs.has(k); W.gradeOf[k] = W.lit[k] ? bulbGradeNow(k) : null; }
      wheelGradeColors(W);
      W.special.clear();
      let fk = -1;
      if (st < 2) for (const f of faults) {
        if (!f || (f.machine && f.machine !== 'wheel') || f.status === 'done' || f.status === 'solved') continue;
        const p = parseWheelFault(f); if (!p) continue;
        const k = (clamp(p.line, 1, 12) - 1) * 10 + clamp(p.bulb, 1, 10) - 1;
        if (!W.lit[k]) { fk = k; break; }
      }
      if (fk >= 0) { W.special.add(fk); W.fault.position.copyFrom(W.local[fk]); W.fault.setEnabled(true); } else W.fault.setEnabled(false);
      W.pop.setEnabled(false);
      wheelRefreshBulbs(W);
      for (let i = 0; i < 12; i++) gondolaGlow(W.gond[i], lineFull(i) ? 1 : 0);
      W.ring.setEnabled(st >= 2); W.ringMat.alpha = st >= 2 ? 1 : 0;
      W.lampMat.emissiveColor.copyFrom(hex(PAL.bulb).scale(st >= 2 ? 1.2 : 0.3));
      if (st >= 2 !== (I.duskTarget === 1)) { I.duskTarget = st >= 2 ? 1 : 0; }
      if (!LOCK.wheel && Math.abs(I.dusk - I.duskTarget) > 0.001) setDusk(I.duskTarget);
      W.archTex.level = st >= 3 ? 1 : 0.22;
      W.rope.setEnabled(st < 3); W.rope.scaling.set(1, 1, 1);
      if (st < 3 && !W.manual) { W.speed = 0; }
      W.petals.forEach(p => { p.setEnabled(st >= 4); p.scaling.setAll(st >= 4 ? 1 : 0.001); });
      W.gond.forEach((g, i) => { const hidden = G.riding && I.ride && I.ride.gi === i; g.solar.setEnabled(st >= 4 && !hidden); g.solar.scaling.setAll(st >= 4 ? 1 : 0.001); });
      const SF = I.SF;
      safariGrow(SF, st >= 4 ? 1 : 0);
      SF.open = st >= 4 ? 1 : 0;
      SF.water = st >= 4 ? 1 : 0; SF.drop.setEnabled(st >= 4);
      SF.brookMat.setFloat('sparkle', st >= 4 ? 0.9 : 0);
      SF.animals.forEach(a => { a.node.setEnabled(st >= 4); a.node.scaling.setAll(1); });
    }
    // 롤러코스터
    if (!LOCK.coaster) {
      const st = effStage('coaster', m.coaster.stage);
      let fIdx = null;
      for (const f of faults) {
        if (!f || f.machine !== 'coaster' || f.status === 'done' || f.status === 'solved') continue;
        if (f.signal != null) { fIdx = f.signal | 0; break; }
        const mm = /(\d+)/.exec(f.id || ''); if (!mm) continue;
        const n = +mm[1];
        fIdx = !m.coaster.signals[n - 1] ? n - 1 : (!m.coaster.signals[n] ? n : n - 1);
        break;
      }
      C.faultIdx = null;
      C.signals.forEach((sg, k) => {
        const lit = st >= 2 || !!m.coaster.signals[k] || OVR.signals.has(k);
        sg.lit = lit;
        if (!lit && fIdx === k) { sg.lamp.material = C.sigFault; C.faultIdx = k; }
        else sg.lamp.material = lit ? C.sigOn : C.sigOff;
        sg.lamp.scaling.setAll(1);
      });
      if (st >= 3 && !C.run) { C.run = true; C.v = 6; }
      if (st < 3) { C.run = false; C.s = C.stationIdx * C.step; }
      C.long.setEnabled(st >= 4); C.longMat.alpha = st >= 4 ? 1 : 0;
      I.pathLight.mesh.setEnabled(st >= 4); I.pathLight.mat.alpha = st >= 4 ? 1 : 0;
    }
    // 하모니아 밝기
    harmoniaSetLevel(I, harmoniaLevelNow());
    // 전광판 기본 문구
    const open = faults.filter(f => f && f.status !== 'done' && f.status !== 'solved');
    const base = open.map(f => `오늘의 고장  ${f.title || ''}`.trim());
    faults.filter(f => f && (f.status === 'done' || f.status === 'solved')).forEach(f => base.push(`${f.title || '고장'} 켜졌어요`));
    I.S.base = base.length ? base.concat(['도로랜드 가상의 섬']) : ['도로랜드 가상의 섬'];
    if (G.signLines && G.signLines.length) I.S.base = G.signLines.slice();   // setSign(): 쓰는 쪽이 정한 전광판 기본 문구
    // 이름 · 색
    const pl = s.player || {};
    // 이름표: tag(앱 토벌 흐름이 '지안 Lv7' 처럼 붙임)가 있으면 그것, 없으면 이름
    if (pl.tag || pl.name) { I.me.ov.tag.textContent = pl.tag || pl.name; R.me.ov.tag.textContent = pl.tag || pl.name; }
    if (pl.color) { const c = hex(pl.color); for (const P of [I.me, R.me]) { P.av.mats[0].diffuseColor.copyFrom(c); P.av.mats[0].emissiveColor.copyFrom(c.scale(0.12)); P.av.mats[1].diffuseColor.copyFrom(c.scale(0.8)); recolorModel(P === I.me ? I : R, P.av, pl.color); } }
    // 마이룸: 창밖 · 기념물 · 사진
    const wkey = JSON.stringify([m.wheel.stage, m.wheel.lines]);
    if (wkey !== lastWindow) {
      lastWindow = wkey;
      const ctx = R.viewTex.getContext();
      drawWindowView(ctx, 512, 352, { stage: effStage('wheel', m.wheel.stage), lines: m.wheel.lines });
      R.viewTex.update(true);
    }
    const memento = inv.find(it => it && (it.id === 'memento-wheel' || it.type === 'memento-wheel' || it.kind === 'memento-wheel'));
    R.memento.setEnabled(!!(memento && memento.placed));
    const photo = inv.slice().reverse().find(it => it && /photo/.test(String(it.id || it.type || it.kind || '')) && (it.src || it.dataURL || it.url || it.image));
    const src = photo ? (photo.src || photo.dataURL || photo.url || photo.image) : '';
    if (src && src !== R.photoSrc) {
      R.photoSrc = src;
      const img = new Image();
      img.onload = () => {
        const ctx = R.photoTex.getContext();
        const sw = img.width, shh = img.height, tw = 512, th = 288;
        const sc = Math.max(tw / sw, th / shh), dw = sw * sc, dh = shh * sc;
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, tw, th);
        ctx.drawImage(img, (tw - dw) / 2, (th - dh) / 2, dw, dh);
        R.photoTex.update(true);
        R.photo.setEnabled(true);
      };
      img.src = src;
    }
    if (!src) { R.photo.setEnabled(false); R.photoSrc = ''; }
    // 꼭대기에 있으면 표시 갱신
    if (G.riding && I.ride && I.ride.phase === 'top') showRideMarkers(true);
  }

  /* ═════════════════════════════ 13. API ═════════════════════════════ */
  function fade(to, ms) {
    const f = OV.fade; if (!f) return Promise.resolve();
    const from = parseFloat(f.style.opacity === '' ? '1' : f.style.opacity);
    return tween(ms, k => { f.style.opacity = String(lerp(from, to, k)); }, EASE.sine);
  }
  function setBotsVisible(on) { for (const b of G.bots.values()) { b.av.root.setEnabled(on); } }
  async function show(name, opts) {
    opts = opts || {};
    if (!G.readyPromise) throw new Error('DL.World.init 을 먼저 불러 주세요');
    await G.readyPromise;
    if (!['title', 'room', 'island'].includes(name)) return;
    const rm = reduced();
    if (G.riding) { G.riding = false; I.ride = null; I.rideFrame.setEnabled(false); I.W.manual = false; I.W.gond.forEach((g, i) => setGondolaHidden(i, false)); showRideMarkers(false); }
    if (G.active === name && !opts.spawn) { sync(true); if (name === 'island' && G.inputEnabled) I.follow.attachControl(true); return; }
    hotEmitOff(); clearKeys();
    if (G.active) await fade(1, rm ? 1 : 240);
    const prev = G.active;
    G.active = name;
    OV.hideAll = name === 'title';
    I.follow.detachControl();
    if (name === 'title') {
      I.me.av.root.setEnabled(false); setBotsVisible(false);
      if (VEH.follow) VEH.follow.setEnabled(false);
      I.camMode = 'orbit'; I.scene.activeCamera = I.cine;
      I.orbit = { a: -1.95 };
    } else if (name === 'island') {
      I.me.av.root.setEnabled(true); I.me.ov.visible = true; setBotsVisible(true);
      const P = I.me;
      if (P.seat) { SEATS[P.seat].occ = null; P.seat = null; P.av.sitK = 0; }
      const sp = I.points[opts.spawn || 'island-spawn'] || L.spawn;
      if (prev !== 'island' || opts.spawn) { P.x = sp[0]; P.z = sp[1]; P.yaw = 0; P.target = null; P.path = null; }
      placeAvatar(I, P);
      snapFollow(I, -HALF, FOLLOW.beta, FOLLOW.radius);
      if (G.inputEnabled) I.follow.attachControl(true);
      I.portal.boost = 1;
    } else if (name === 'room') {
      const P = R.me;
      if (prev !== 'room' || opts.spawn) { const sp = R.points['room-spawn']; P.x = sp[0]; P.z = sp[1]; P.yaw = 0; P.target = null; P.path = null; }
      placeAvatar(R, P);
      snapFollow(R, -HALF, 0.84, 13.5);
      R.follow.target.set(clamp(P.x, -4.5, 4.5), 1.5, clamp(P.z, -3.5, 1.5));
      R.portal.boost = 0.6;
    }
    sync(true);
    await wait(34);
    await fade(0, rm ? 1 : 420);
    // 섬에 처음 들어올 때 짧게 내려앉는 카메라
    if (name === 'island' && prev !== 'island' && !rm && !opts.noIntro) {
      I.follow.radius = 24; I.follow.beta = 1.12;
      tween(1500, k => { I.follow.radius = lerp(24, FOLLOW.radius, k); I.follow.beta = lerp(1.12, FOLLOW.beta, k); }, EASE.out);
    }
  }
  function setInput(on) {
    G.inputEnabled = !!on;
    clearKeys();
    if (!on) {
      for (const c of [I, R]) if (c && c.me) { c.me.target = null; c.me.path = null; c.me.pendingUse = null; }
      if (I) I.follow.detachControl();
    } else if (I && G.active === 'island') I.follow.attachControl(true);
    if (!on) hotEmitOff();
  }
  function playerSit(ctl, seatId) {
    const s = SEATS[seatId];
    if (!s || !ctl) return;
    const P = ctl.me;
    if (P.seat && P.seat !== seatId) SEATS[P.seat].occ = null;
    P.seat = seatId; s.occ = 'me'; P.target = null; P.path = null; P.pendingUse = null;
    hotEmitOff(); clearKeys();
    const x0 = P.x, z0 = P.z, y0 = P.yaw, far = Math.hypot(x0 - s.x, z0 - s.z) > 4;
    tween(far || reduced() ? 1 : 380, k => {
      P.x = lerp(far ? s.x : x0, s.x, k); P.z = lerp(far ? s.z : z0, s.z, k);
      P.yaw = y0 + angDiff(y0, s.yaw) * k; P.av.sitK = k;
    }, EASE.out);
    G.needSync = true;
  }
  function playerStand(ctl) {
    const P = ctl && ctl.me;
    if (!P || !P.seat) return;
    const s = SEATS[P.seat];
    s.occ = null; P.seat = null;
    const x0 = P.x, z0 = P.z;
    tween(reduced() ? 1 : 320, k => { P.x = lerp(x0, s.ax, k); P.z = lerp(z0, s.az, k); P.av.sitK = 1 - k; }, EASE.out);
  }
  function pointOf(id) {
    if (I && I.points[id]) return { ctl: I, p: I.points[id] };
    if (R && R.points[id]) return { ctl: R, p: R.points[id] };
    if (SEATS[id]) return { ctl: I, p: [SEATS[id].ax, SEATS[id].az], seat: SEATS[id] };
    return null;
  }
  function entOf(id) {
    if (id === 'me' || id === (DL.state && DL.state.player && DL.state.player.id)) { const c = ctlActive() || I; return c && c.me && c.me.ov; }
    const b = G.bots.get(id); return b && b.ov;
  }
  /* 탈것 (기획/24 2절: 능력치 레벨 보상, 그림으로만) — 섬의 내 아바타에만 붙는다. 저장하지 않는다.
     cart·board = 아바타가 올라탄다(lift) · drone = 옆에 떠서 따라온다 · bot = 뒤에서 졸졸 따라오는 작은 로봇.
     어느 것이든 걷는 속도 ×2. 섬 장면은 다시 만들지 않으므로 show('island') 뒤에도 그대로 남는다 */
  const VEH = { kind: null, node: null, follow: null, bob: null, rotor: null, lift: 0, mats: [], meshes: [], t: 0 };
  const VEH_LIFT = { cart: 0.34, board: 0.46, drone: 0, bot: 0 };
  function vehicleDispose() {
    for (const m of VEH.meshes) { try { I.sg.removeShadowCaster(m); } catch (e) { /* 없으면 그만 */ } }
    if (VEH.node) VEH.node.dispose(false, false);
    if (VEH.follow) VEH.follow.dispose(false, false);
    VEH.mats.forEach(m => m.dispose());
    Object.assign(VEH, { node: null, follow: null, bob: null, rotor: null, mats: [], meshes: [] });
  }
  function vehicleBuild(kind) {
    const scene = I.scene, P = I.me;
    const vc = mat(scene, 'veh-vc', '#FFFFFF', { spec: 0.18, power: 48 });
    const gl = glowMat(scene, 'veh-glow', '#FFFFFF', 0.9);
    VEH.mats.push(vc, gl);
    const K = shapeKit(I, 'veh-' + kind), Gk = shapeKit(I, 'veh-glow-' + kind);
    const node = new B.TransformNode('veh-' + kind, scene);
    const bob = new B.TransformNode('veh-bob', scene); bob.parent = node;
    const lift = VEH_LIFT[kind] || 0;
    if (kind === 'cart') {
      // 작은 바퀴 로봇 수레: 아바타가 짐칸에 서 있다
      node.parent = P.av.root; node.position.y = -lift;
      K.box(1.2, 0.34, 1.35, 0, 0.36, 0, '#9FDCC6');
      K.box(1.3, 0.08, 1.45, 0, 0.56, 0, PAL.cream);
      K.box(0.95, 0.22, 0.06, 0, 0.36, 0.7, PAL.navy);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.cyl(0.38, 0.38, 0.14, sx * 0.64, 0.19, sz * 0.44, '#3A4160', { tess: 12, rz: HALF });
      K.cyl(0.03, 0.03, 0.9, -0.5, 1.0, -0.6, PAL.leg, { tess: 6 });
      K.box(0.3, 0.18, 0.02, -0.35, 1.32, -0.6, PAL.coral);
      for (const sx of [-0.28, 0.28]) Gk.sph(0.13, sx, 0.38, 0.74, '#FFF1CF');
    } else if (kind === 'board') {
      // 빛나는 도트 호버보드: 판 가장자리에 색 칸이 줄지어 빛난다
      node.parent = P.av.root; node.position.y = -lift;
      K.box(0.82, 0.1, 1.6, 0, 0.4, 0, '#2B3150');
      K.box(0.7, 0.03, 1.45, 0, 0.465, 0, '#454E78');
      const px = ['#FF8CC6', '#7FD0FF', '#FFC24B', '#A7F0C2'];
      for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) Gk.box(0.1, 0.1, 0.18, sx * 0.43, 0.4, -0.65 + i * 0.26, px[(i + (sx > 0 ? 2 : 0)) % 4]);
      Gk.cyl(0.9, 0.9, 0.02, 0, 0.3, 0, '#7FD0FF', { tess: 20 });
    } else if (kind === 'drone') {
      // 옆에 떠 있는 작은 쿼드 드론
      node.parent = P.av.root; node.position.set(0.95, 2.05, -0.25);
      K.box(0.36, 0.12, 0.36, 0, 0, 0, PAL.cream);
      K.sph(0.2, 0, -0.08, 0, '#5B8DEF', 1, 0.7, 1);
      for (const a of [0.785, 2.356, 3.927, 5.498]) K.bar([0, 0, 0], [Math.cos(a) * 0.36, 0.04, Math.sin(a) * 0.36], 0.05, PAL.leg);
      const rotor = new B.TransformNode('veh-rotor', scene); rotor.parent = bob;
      const R = shapeKit(I, 'veh-rotor');
      for (const a of [0.785, 2.356, 3.927, 5.498]) R.box(0.34, 0.012, 0.05, Math.cos(a) * 0.36, 0.09, Math.sin(a) * 0.36, '#E8F4FF');
      const rm = R.done(rotor, vc); if (rm) VEH.meshes.push(rm);
      VEH.rotor = rotor;
      Gk.sph(0.07, 0, -0.02, 0.19, '#7FD0FF');
    } else if (kind === 'bot') {
      // 뒤를 따라오는 작은 도우미 로봇 (아바타와 같은 캡슐 결)
      K.box(0.5, 0.42, 0.38, 0, 0.42, 0, PAL.cream);
      K.sph(0.46, 0, 0.86, 0, '#C9BAEE');
      K.box(0.36, 0.14, 0.05, 0, 0.88, 0.2, PAL.navy);
      K.cyl(0.03, 0.03, 0.26, 0, 1.18, 0, PAL.leg, { tess: 6 });
      for (const sx of [-1, 1]) K.cyl(0.24, 0.24, 0.1, sx * 0.27, 0.14, 0, '#3A4160', { tess: 12, rz: HALF });
      Gk.sph(0.1, 0, 1.33, 0, '#FFC24B');
      for (const sx of [-0.08, 0.08]) Gk.sph(0.06, sx, 0.89, 0.23, '#7FD0FF');
      const b = rotY(-0.9, -1.1, P.yaw);
      node.position.set(P.x + b[0], Math.max(groundY(P.x + b[0], P.z + b[1]), -0.2), P.z + b[1]); node.rotation.y = P.yaw;
      VEH.follow = node;
    }
    const body = K.done(bob, vc); if (body) { body.isPickable = false; I.sg.addShadowCaster(body); VEH.meshes.push(body); }
    const glow = Gk.done(bob, gl); if (glow) { glow.isPickable = false; markGlow(glow, 0.8); VEH.meshes.push(glow); }
    if (VEH.follow) { VEH.node = null; } else VEH.node = node;
    VEH.bob = bob; VEH.lift = lift; VEH.t = 0;
  }
  function setVehicle(kind) {
    kind = ['cart', 'drone', 'bot', 'board'].includes(kind) ? kind : null;
    if (kind === VEH.kind && (VEH.node || VEH.follow || !kind)) return;
    VEH.kind = kind;
    if (!I || !I.me) return;                       // 섬이 아직 없으면 기억만 해 두고 init 에서 붙인다
    vehicleDispose();
    if (kind) vehicleBuild(kind); else { VEH.lift = 0; }
  }
  function vehicleUpdate(P, dt, moving, nowMs) {
    const on = !!VEH.kind && (!!VEH.node || !!VEH.follow);
    // 앉으면 수레·보드에서 내려온다
    const want = on && !P.seat ? VEH.lift : 0;
    P.lift = (P.lift || 0) + (want - (P.lift || 0)) * (1 - Math.exp(-dt * 0.012));
    if (Math.abs(P.lift - want) < 0.002) P.lift = want;
    if (!on) return;
    VEH.t += dt / 1000;
    const t = VEH.t;
    if (VEH.kind === 'board') { const h = Math.sin(t * 2.4) * 0.05; VEH.bob.position.y = h; if (!P.seat && Math.abs(P.lift - VEH.lift) < 0.08) P.lift = VEH.lift + h; }
    if (VEH.node) {
      const riding = VEH.kind === 'cart' || VEH.kind === 'board';
      VEH.node.setEnabled(!(riding && P.seat));
      if (riding) VEH.node.position.y = -P.lift;               // 아바타가 lift 만큼 떠도 탈것은 땅에
    }
    if (VEH.kind === 'cart') { VEH.bob.position.y = moving ? Math.abs(Math.sin(t * 14)) * 0.025 : 0; }
    else if (VEH.kind === 'drone') {
      VEH.bob.position.y = Math.sin(t * 2.1) * 0.12;
      VEH.bob.rotation.x = moving ? 0.22 : VEH.bob.rotation.x * 0.9;
      if (VEH.rotor) VEH.rotor.rotation.y += dt * 0.04;
    } else if (VEH.kind === 'bot' && VEH.follow) {
      const F = VEH.follow;
      F.setEnabled(G.active === 'island' && P.av.root.isEnabled());
      const b = rotY(-0.9, -1.1, P.yaw), tx = P.x + b[0], tz = P.z + b[1];
      const dx = tx - F.position.x, dz = tz - F.position.z, d = Math.hypot(dx, dz);
      if (d > 12) { F.position.x = tx; F.position.z = tz; }                // 순간이동 뒤엔 바로 옆으로
      else if (d > 0.05) {
        const k = 1 - Math.exp(-dt * 0.006);
        F.position.x += dx * k; F.position.z += dz * k;
        if (d > 0.3) F.rotation.y += angDiff(F.rotation.y, yawOf(dx, dz)) * (1 - Math.exp(-dt * 0.01));
      }
      F.position.y = Math.max(groundY(F.position.x, F.position.z), -0.2);
      VEH.bob.position.y = d > 0.3 ? Math.abs(Math.sin(t * 12)) * 0.05 : Math.sin(t * 2) * 0.015;
    }
  }

  /* 섬 지도용 장소 목록 · 내 위치 · 순간 이동 (기획/24 6절 섬 지도). 좌표는 3D 섬과 같은 미터(x 오른쪽, z 앞→뒤) */
  function placesList() {
    if (!I) return [];
    const out = [], seen = new Set();
    const cards = (DL.ISLAND && DL.ISLAND.places) || [];
    const card = id => cards.find(c => c.id === id) || {};
    const add = (id, name, x, z, seat, kind) => {
      if (seen.has(id) || !isFinite(x) || !isFinite(z)) return;
      seen.add(id); out.push({ id, name, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, seat: seat || null, kind: kind || null });
    };
    add('wheel', card('ferris-hill').name || '관람차', L.wheel[0], L.wheel[1], 'wheel', 'ride');
    add('coaster', card('coaster').name || '롤러코스터', L.coaster[0], L.coaster[1], 'coaster', 'ride');
    add('harmonia', card('harmonia').name || '하모니아', L.harm[0], L.harm[1], 'harmonia', 'landmark');
    add('sign', '전광판', I.S.x, I.S.z, 'sign', 'landmark');
    add('info-desk', '광장 인포메이션', I.INFO.x, I.INFO.z, null, 'service');
    add('plaza', '하모니아 광장', L.plaza[0], L.plaza[1], null, 'landmark');
    add('safari', card('safari').name || '사파리', L.safari[0], L.safari[1], null, 'nature');
    add('portal', '마이룸 포털', L.portal[0], L.portal[1], null, 'service');
    const same = { 'ferris-hill': 1, coaster: 1, harmonia: 1, safari: 1 };
    for (const c of cards) if (c && c.at && !same[c.id]) add(c.id, c.name || c.id, c.at[0], c.at[1], null, c.kind);
    if (!seen.has('tent')) add('tent', '서커스 천막', L.tent[0], L.tent[1], null, 'show');
    return out;
  }
  // 지도의 장소 → 걸어 들어갈 지점 (점검대가 있으면 그 앞)
  const TELE = { wheel: 'wp-wheel', 'ferris-hill': 'wp-wheel', coaster: 'wp-coaster', harmonia: 'wp-harmonia', sign: 'wp-sign', safari: 'wp-safari',
    plaza: 'wp-plaza', fountain: 'wp-plaza', 'info-desk': 'info-desk', info: 'info-desk', portal: 'island-spawn', tree: 'wp-tree' };
  function teleportPoint(id) {
    if (!I) return null;
    const key = TELE[id] || id;
    if (key === 'wp-sign' && I.S.console) { const s = SEATS['sign-seat-code']; if (s) return [s.ax + 1.2, s.az]; }
    if (I.points[key]) return I.points[key];
    if (I.points['place:' + id]) return I.points['place:' + id];
    if (SEATS[key]) return [SEATS[key].ax, SEATS[key].az];
    const p = placesList().find(q => q.id === id);
    return p ? [p.x, p.z - 4] : null;
  }
  // 순간 이동 뒤 카메라 각도: 등 뒤가 나무·큰 건물에 가리면 조금씩 옆으로 돌려 트인 쪽을 고른다
  function clearAlpha(P, a0) {
    const sb = Math.sin(FOLLOW.beta), cb = Math.cos(FOLLOW.beta), ty = P.y + FOLLOW.lift;
    const trees = I.obstacles.filter(o => o.tree);
    const hit = (x, y, z) => camBlocked(x, y, z) || (y < 7.5 && trees.some(o => (x - o.x) * (x - o.x) + (z - o.z) * (z - o.z) < 2.9 * 2.9));
    for (const d of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0, Math.PI]) {
      const a = a0 + d;
      let ok = true;
      for (let s = 0.25; s <= 1.001 && ok; s += 0.125) { const r = FOLLOW.radius * s; if (hit(P.x + r * Math.cos(a) * sb, ty + r * cb, P.z + r * Math.sin(a) * sb)) ok = false; }
      if (ok) return a;
    }
    return a0;
  }
  function teleportTo(id) {
    const pt = teleportPoint(String(id || ''));
    if (!pt) return Promise.resolve(false);
    return cine(async () => {
      if (G.active !== 'island' || G.riding) return false;
      const rm = reduced();
      if (!rm) await fade(1, 180);
      const P = I.me;
      if (P.seat) { SEATS[P.seat].occ = null; P.seat = null; P.av.sitK = 0; }
      collide(I, pt[0], pt[1], 0.45, _cxz);
      P.x = _cxz[0]; P.z = _cxz[1]; P.target = null; P.path = null; P.pendingUse = null; P.stuck = 0;
      // 장소 쪽을 보고, 카메라는 등 뒤
      // 포털로 오면 포털에서 막 나온 것처럼 광장 쪽을 본다
      const pl = id === 'portal' ? { x: L.plaza[0], z: L.plaza[1] } : (placesList().find(q => q.id === id) || placesList().find(q => TELE[q.id] && TELE[q.id] === TELE[id]));
      if (pl && Math.hypot(pl.x - P.x, pl.z - P.z) > 0.5) P.yaw = yawOf(pl.x - P.x, pl.z - P.z);
      placeAvatar(I, P);
      if (I.camMode === 'focus' || I.scene.activeCamera !== I.follow) I.returning = null;
      snapFollow(I, clearAlpha(P, Math.atan2(-Math.cos(P.yaw), -Math.sin(P.yaw))), FOLLOW.beta, FOLLOW.radius);
      if (VEH.follow) { const b = rotY(-0.9, -1.1, P.yaw); VEH.follow.position.set(P.x + b[0], P.y, P.z + b[1]); VEH.follow.rotation.y = P.yaw; }
      HOT.curSig = '';
      if (!rm) { await wait(60); await fade(0, 260); }
      return true;
    }).then(r => { if (G.active === 'island') setInput(true); return r; });
  }

  const BOT_SPOTS = [[-9, -14], [8, -14], [-13, 1], [12, -2], [3, 15], [-9, 13], [14, 12], [-4, -27]];
  function botSpawn(list) {
    if (!I) return;
    (Array.isArray(list) ? list : [list]).forEach((d, n) => {
      if (!d || !d.id || G.bots.has(d.id)) return;
      let x, z;
      const at = d.at || d.spawn || d.waypoint;
      const pt = at ? pointOf(at) : null;
      if (pt) { x = pt.p[0]; z = pt.p[1]; }
      else if (isFinite(d.x) && isFinite(d.z)) { x = d.x; z = d.z; }
      else { const s = BOT_SPOTS[(G.bots.size + n) % BOT_SPOTS.length]; x = s[0]; z = s[1]; }
      // 같은 자리에 여럿이 생기면 둘레로 조금씩 벌려 세운다
      let crowd = 0;
      for (const o of G.bots.values()) if (Math.hypot(o.x - x, o.z - z) < 1.2) crowd++;
      if (crowd) { const a = crowd * 2.4; x += Math.cos(a) * (1.1 + crowd * 0.25); z += Math.sin(a) * (1.1 + crowd * 0.25); }
      collide(I, x, z, 0.45, _cxz);
      const b = { id: d.id, name: d.name || d.id, color: d.color || '#F7A8B8', x: _cxz[0], z: _cxz[1], y: 0, yaw: Math.random() * TAU, path: null, resolve: null, seat: null };
      // 몸: d.cast(0~3, DL.Models.CAST) 가 있으면 그것, 없으면 생긴 차례로 도적 · 기사 · 마법사를 돌아가며(0 = 나 마법사와 겹치지 않게)
      const ci = Number.isInteger(d.cast) ? d.cast : (G.botN = (G.botN || 0) + 1) % 3 + 1;
      b.av = makeAvatar(I, d.id, b.color, ci);
      b.av.root.setEnabled(G.active !== 'title');
      b.ov = ovEntity('island:' + d.id, 'island', b.name, out => out.set(b.x, b.y + 2.32 + b.av.body.position.y, b.z), () => helpBot(b));
      placeAvatar(I, b);
      G.bots.set(d.id, b);
    });
  }
  function helpBot(b) {
    if (!inputActive() || G.active !== 'island') return;
    const P = I.me;
    if (P.seat) playerStand(I);
    if (b.seat) {
      const s = SEATS[b.seat];
      const other = SEATS[`${s.machine}-seat-${s.role === 'circuit' ? 'code' : 'circuit'}`];
      if (other && !other.occ) { P.target = { x: other.ax, z: other.az }; P.path = null; P.pendingUse = other.id; return; }
    }
    P.target = { x: b.x + 1.5, z: b.z - 1.5 }; P.path = null; P.pendingUse = null;
  }
  function botRemove(id) {
    const b = G.bots.get(id); if (!b) return;
    if (b.seat && SEATS[b.seat]) SEATS[b.seat].occ = null;
    if (b.resolve) { b.resolve(false); b.resolve = null; }
    disposeAvatar(b.av); ovRemove('island:' + id); G.bots.delete(id);
  }
  function botStand(id, instant) {
    const b = G.bots.get(id); if (!b || !b.seat) return;
    const s = SEATS[b.seat]; s.occ = null; b.seat = null;
    const x0 = b.x, z0 = b.z;
    tween(instant || reduced() ? 1 : 320, k => { b.x = lerp(x0, s.ax, k); b.z = lerp(z0, s.az, k); b.av.sitK = 1 - k; }, EASE.out);
  }
  function botWalkTo(id, target) {
    const b = G.bots.get(id);
    if (!b) return Promise.resolve(false);
    const pt = typeof target === 'string' ? pointOf(target) : (target && isFinite(target.x) ? { p: [target.x, target.z] } : null);
    if (!pt) return Promise.resolve(false);
    if (b.seat) botStand(id, true);
    if (b.resolve) { b.resolve(false); b.resolve = null; }
    b.path = findPath(I, b.x, b.z, pt.p[0], pt.p[1]);
    return new Promise(res => { b.resolve = res; });
  }
  function botSit(id, seatId) {
    const b = G.bots.get(id), s = SEATS[seatId];
    if (!b || !s) return;
    if (b.seat && b.seat !== seatId) SEATS[b.seat].occ = null;
    if (b.resolve) { b.resolve(false); b.resolve = null; }
    b.path = null; b.seat = seatId; s.occ = id;
    const far = Math.hypot(b.x - s.ax, b.z - s.az) > 2.5;
    const x0 = far ? s.ax : b.x, z0 = far ? s.az : b.z, y0 = b.yaw;
    tween(reduced() ? 1 : 380, k => { b.x = lerp(x0, s.x, k); b.z = lerp(z0, s.z, k); b.yaw = y0 + angDiff(y0, s.yaw) * k; b.av.sitK = k; }, EASE.out);
    HOT.curSig = '';
  }

  /* 시작: 엔진 · 두 장면 · 입력 */
  /* ── 덧붙임(토벌 시연 기획/27 → 12/4 앱 index.html 이 씀: 롤 조작 · 쿼터뷰 · 토벌 흐름) ── */
  // 카메라 틀 바꾸기: 'level'(원래) · 'quarter'(쿼터뷰) · 'close'(연출). ms 동안 부드럽게
  function setCamera(name, ms) {
    const p = CAM_PRESETS[name]; if (!p) return Promise.resolve(false);
    FOLLOW.beta = p.beta; FOLLOW.radius = p.radius; FOLLOW.lift = p.lift; FOLLOW.fov = p.fov;
    if (!I) return Promise.resolve(true);
    const c = I.follow, b0 = c.beta, r0 = c.radius, f0 = c.fov, a0 = c.alpha, a1 = p.alpha == null ? a0 : a0 + angDiff(a0, p.alpha);
    c.lowerBetaLimit = Math.min(p.betaMin, b0, p.beta); c.upperBetaLimit = Math.max(p.betaMax, b0, p.beta);
    c.lowerRadiusLimit = Math.min(p.rMin || 6, r0, p.radius); c.upperRadiusLimit = Math.max(p.rMax || 34, r0, p.radius);
    I.camFree = null; I.camPushed = false;
    return tween(ms == null ? 600 : ms, k => { c.beta = lerp(b0, p.beta, k); c.radius = lerp(r0, p.radius, k); c.fov = lerp(f0, p.fov, k); c.alpha = lerp(a0, a1, k); }, EASE.inOut).then(() => {
      c.lowerBetaLimit = p.betaMin; c.upperBetaLimit = p.betaMax; c.lowerRadiusLimit = p.rMin || 6; c.upperRadiusLimit = p.rMax || 34;
      return true;
    });
  }
  // 걷기 명령 (moba 조작의 우클릭): 길찾기 · 충돌은 클릭으로 걷는 것과 같은 길
  // 덧붙임(12/4 앱 이식): 섬뿐 아니라 마이룸에서도 — 지금 보이는 장면(ctlActive)에서 걷는다
  function playerWalkTo(x, z) {
    const c = ctlActive();
    if (!c || (G.active !== 'island' && G.active !== 'room') || !inputActive()) return false;
    const P = c.me;
    if (c.camMode === 'focus') returnToFollow(c, 400);
    if (P.seat) playerStand(c);
    const t = collide(c, x, z, 0.45, [0, 0]);
    // 같은 곳을 계속 누르고 있으면(1초 10번) 길을 다시 찾지 않는다 — 걷던 걸음이 끊기지 않게
    if (P.target && P.path && Math.hypot(P.target.x - t[0], P.target.z - t[1]) < 0.05) return true;
    P.target = { x: t[0], z: t[1] }; P.path = null; P.pendingUse = null; P.stuck = 0;
    return true;
  }
  // 물살 돌진 · 구르기: (dx, dz) 쪽으로 dist 만큼 ms 동안 빠르게(ease = 빠르기 곡선, 없으면 EASE.out).
  // 0.2m 씩 잘라 움직이고, 한 조각이라도 막히면(장애물 · 섬 끝) 막히기 직전 자리에 서고 돌진을 끝낸다 — 밀린 거리가 다음 장면에 쌓여 뚫고 지나가지 않게.
  // 구르는 중이면 또 못 구른다(null) — 토벌(raid-core)과 같은 규칙.
  function playerDash(dx, dz, dist, ms, ease) {
    const C = ctlActive() === R ? R : I;   // 덧붙임(12/4): 마이룸에서도 구른다
    if (!C || !C.me || C.me.dashing) return Promise.resolve(null);
    const P = C.me, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    if (P.seat) playerStand(C);
    P.target = null; P.path = null; P.pendingUse = null; P.yaw = yawOf(ux, uz); P.dashing = true;
    // 모델 동작: 물살 돌진(스킬 동작 'dash' 를 막 틀었으면)은 숙여 달리기, 아니면 구르기 — 구르기 시간에 딱 맞춰 돈다
    if (P.av && !(P.av.actKind === 'dash' && P.av.actT > 0)) { P.av.dodgeT = (ms || 260) / 1000; P.av.dodgeDur = P.av.dodgeT; P.av.restart = true; }
    const x0 = P.x, z0 = P.z, gen = P.dashGen = (P.dashGen || 0) + 1;   // 바로 세우기(place)가 끼면 남은 돌진은 버린다
    let done = 0, blocked = false;
    return tween(ms || 260, k => {
      if (blocked || P.dashGen !== gen) return;
      let step = Math.min(dist, dist * k) - done;
      while (step > 1e-6) {
        const s = Math.min(step, 0.2), ix = P.x + ux * s, iz = P.z + uz * s;
        collide(C, ix, iz, 0.45, _cxz);
        if (Math.hypot(_cxz[0] - ix, _cxz[1] - iz) > 1e-3) { blocked = true; break; }
        P.x = ix; P.z = iz; done += s; step -= s;
      }
    }, ease || EASE.out).then(() => { if (P.dashGen === gen) P.dashing = false; return { x: P.x, z: P.z, moved: Math.hypot(P.x - x0, P.z - z0), blocked }; });
  }
  // 이 자리에 바로 세우기(페이드 없음 · 카메라 각도 그대로)
  function viewSet(x, z) {
    if (!I) return;
    if (ctlActive() === R) { R.follow.target.set(clamp(x, -4.5, 4.5), 1.5, clamp(z, -3.5, 1.5)); return; }   // 덧붙임(12/5): 마이룸은 방 안쪽으로만(따라가기와 같은 틀)
    const r = Math.hypot(x, z), max = islandR(Math.atan2(z, x)) - 3;
    if (r > max) { x *= max / r; z *= max / r; }
    I.follow.target.set(x, Math.max(0, groundY(x, z)) + FOLLOW.lift, z);
  }
  function playerPlace(x, z, yaw) {
    if (!I || !I.me) return;
    const P = I.me;
    if (P.seat) { SEATS[P.seat].occ = null; P.seat = null; P.av.sitK = 0; }
    collide(I, x, z, 0.45, _cxz);
    P.x = _cxz[0]; P.z = _cxz[1]; P.target = null; P.path = null; P.pendingUse = null; P.stuck = 0; P.leadX = P.leadZ = 0;
    P.dashGen = (P.dashGen || 0) + 1; P.dashing = false;   // 구르는 중에 세우면 그 구르기는 거기서 끝(새 자리에서 마저 미끄러지지 않게)
    if (yaw != null) P.yaw = yaw;
    placeAvatar(I, P);
    if (G.active === 'island' && I.scene.activeCamera === I.follow) I.follow.target.set(P.x, P.y + FOLLOW.lift, P.z);
    HOT.curSig = '';
  }
  // 쓰는 쪽이 더하는 핫스폿(다가가면 world:hotspot · E/클릭이면 world:use) · 장애물
  function addHotspot(h) {
    if (!I || !h || !h.id) return;
    removeHotspot(h.id);
    const lab = h.label, en = h.enabled;
    I.hot.push({ id: h.id, x: h.x, z: h.z, r: h.r || 3, y: h.y || 2.6, label: typeof lab === 'function' ? lab : () => lab || '', enabled: typeof en === 'function' ? en : () => en !== false, extra: true });
  }
  function removeHotspot(id) { if (!I) return; const i = I.hot.findIndex(h => h.id === id && h.extra); if (i >= 0) I.hot.splice(i, 1); if (HOT.cur && HOT.cur.id === id) hotEmitOff(); }
  function addObstacle(o) {
    if (!I || !o) return;
    const ob = { x: o.x, z: o.z, rx: o.rx || o.r || 1, rz: o.rz || o.r || 1 };
    for (const list of [I.obstacles, I.obsClosed, I.obsOpen, I.nav && I.nav.obs]) if (list && list.indexOf(ob) < 0) list.push(ob);
    navBlock(I, ob);
  }
  // 길 그래프 고치기: 새 장애물 안에 든 점은 버리고(dead), 그 장애물을 지나는 잇기는 끊는다 — buildNav 와 같은 여유(점 1.0 · 잇기 0.6)
  function navBlock(ctl, ob) {
    const nav = ctl.nav; if (!nav) return;
    const N = nav.nodes;
    for (const n of N) if (!n.dead && insideAny([ob], n.x, n.z, 1.0)) { n.dead = true; n.adj = []; }
    for (const n of N) if (!n.dead && n.adj.length) n.adj = n.adj.filter(([j]) => !N[j].dead && !segHits(n.x, n.z, N[j].x, N[j].z, ob, 0.6));
  }

  /* island-dress.js 에 넘기는 world 도우미: 땅 높이 · 빛 재질 · 글로우 표시 · 광장 · 섬 크기 · 잔디밭인가(풀 포기 흩기) · 봇 자리 */
  function dressHelpers(ctl) {
    // 잔디밭 판정 격자(1m): 길 · 광장 · 물 · 장애물 · 넓힌 섬 장소 · 바닷가는 막는다 — 한 번 찍어 두고 읽기만
    const N = Math.ceil(ISL_R0 * 2 + 4), half = N / 2, grid = new Uint8Array(N * N);
    const stamp = (x, z, r) => { const r2 = r * r; for (let gz = Math.floor(z - r); gz <= z + r; gz++) for (let gx = Math.floor(x - r); gx <= x + r; gx++) { const i = gx + half, j = gz + half; if (i < 0 || j < 0 || i >= N || j >= N) continue; if ((gx + 0.5 - x) ** 2 + (gz + 0.5 - z) ** 2 <= r2) grid[j * N + i] = 1; } };
    (ctl.pathLines || []).forEach(pts => { for (let i = 0; i < pts.length; i += 2) stamp(pts[i].x, pts[i].z, 3.6); });
    stamp(L.plaza[0], L.plaza[1], L.plazaR + 1.5);
    ctl.obstacles.forEach(o => stamp(o.x, o.z, Math.max(o.rx, o.rz) + 0.6));
    (ctl.clearZones || []).forEach(c => stamp(c.x, c.z, c.r));
    if (ISL_R0 > 80) stamp(0, -110, 12.5);                              // 넓힌 섬 정문 광장(buildWideIsland paveDisc)
    const lawn = (x, z) => {
      if (Math.hypot(x, z) > islandR(Math.atan2(z, x)) - 7.5) return false;   // 모래밭 · 바닷가
      const i = Math.floor(x) + half, j = Math.floor(z) + half;
      return i >= 0 && j >= 0 && i < N && j < N && !grid[j * N + i];
    };
    ctl.dressBots = () => [...G.bots.values()].map(b => ({ id: b.id, x: b.x, z: b.z }));
    return { groundY, glowMat, markGlow, plaza: L.plaza, plazaR: L.plazaR, radius: ISL_R0, lawn };
  }
  function init(canvasEl, overlayEl, opts) {
    if (G.readyPromise) return G.readyPromise;
    opts = opts || {};
    G.moba = opts.controls === 'moba';           // 덧붙임: 키보드 이동 · E · 왼쪽 클릭 걷기 · 끌어서 카메라 돌리기를 끈다
    if (CAM_PRESETS[opts.camera]) setCamera(opts.camera, 0);
    G.readyPromise = (async () => {
      canvas = canvasEl || document.getElementById('world-canvas');
      const overlay = overlayEl || document.getElementById('world-overlay');
      engine = new B.Engine(canvas, true, { stencil: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', premultipliedAlpha: false }, false);
      engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.25));
      registerShaders();
      ovInit(overlay);
      buildIslandScene();
      buildRoomScene();
      // 소품 · 롤러코스터를 CC0 모델로(js/island-dress.js, 기획/28 B). 섬을 보이기 전에 끝내 찰흙이 잠깐도 안 보이게 — 늦으면 6초에서 끊고 뒤에서 마저
      const dressP = DL.IslandDress && !MODELS_OFF ? Promise.all([DL.IslandDress.dress(I, dressHelpers(I)), DL.IslandDress.room ? DL.IslandDress.room(R, { glowMat, markGlow }) : null]).catch(e => { console.warn('[World] 소품 모델', e); return null; }) : null;
      if (CAM_PRESETS[opts.camera]) { const p = CAM_PRESETS[opts.camera]; I.follow.beta = p.beta; I.follow.radius = p.radius; I.follow.fov = p.fov; I.follow.lowerBetaLimit = p.betaMin; I.follow.upperBetaLimit = p.betaMax; I.follow.lowerRadiusLimit = p.rMin || 6; I.follow.upperRadiusLimit = p.rMax || 34; }
      if (G.moba) I.follow.inputs.removeByType('ArcRotateCameraPointersInput');   // 고정 쿼터뷰: 끌어서 돌리지 않는다(휠 확대만)
      if (VEH.kind) vehicleBuild(VEH.kind);            // init 전에 setVehicle 을 불렀으면 여기서 붙인다
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', clearKeys);
      window.addEventListener('resize', () => engine.resize());
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('contextmenu', e => e.preventDefault());
      if (typeof DL.on === 'function') {
        DL.on('state', () => { G.needSync = true; });
        DL.on('chat:post', p => { if (p && I && (p.kind === 'system' || p.from === 'sign')) signPush(I.S, p.text, true); });
        // 시연 도구 '처음부터': 연출용 덮어쓰기를 지우고 상태 그대로 다시 그린다
        DL.on('demo', p => { if (p && p.kind === 'reset') { OVR.stage = {}; OVR.bulbs.clear(); OVR.signals.clear(); OVR.grades.clear(); I.S.first = false; I.S.queue = []; G.needSync = true; } });
      }
      sync(true);
      engine.runRenderLoop(frame);
      // 셰이더를 미리 준비한다. 느린 기기에서 영원히 기다리지 않게 8초에서 끊는다
      await Promise.race([Promise.all([I.scene.whenReadyAsync(), R.scene.whenReadyAsync(), dressP]), new Promise(r => setTimeout(r, 8000))]);
      G.ready = true;
      if (document.fonts && document.fonts.load) {
        document.fonts.load(`64px ${FONT_DISPLAY}`).then(() => { textRedraws.forEach(f => f()); if (I.S.cur) I.S.cur = signStrip(I.S.cur.text); I.S.dirty = true; }).catch(() => {});
      }
      emit('world:ready');
    })();
    return G.readyPromise;
  }

  DL.World = {
    quality: 'auto',
    init,
    show,
    setInput,
    sync: () => { G.needSync = false; sync(true); },
    lightBulb: o => lightBulbCine(o),                 // {machine, line, bulb, names, grade?:'S'|'A'|'B'}
    upgradeBulb: o => upgradeBulbFx(o),               // {line, bulb, grade} 이미 켜진 전구를 더 높은 등급 빛으로
    fireworks: o => fireworksFx(o),                   // {by?, color?} 광장 쇼 (약 6초, 움직임 줄이기면 한 번)
    setVehicle: kind => setVehicle(kind),             // null | 'cart' | 'drone' | 'bot' | 'board'
    places: () => placesList(),                       // [{id, name, x, z, seat, kind}] 섬 지도용
    playerPos: () => (I && I.me ? { x: I.me.x, z: I.me.z, y: I.me.y, yaw: I.me.yaw, moving: !!(I.me.target || I.me.path), dashing: !!I.me.dashing } : { x: L.spawn[0], z: L.spawn[1], y: 0, yaw: 0, moving: false, dashing: false }),   // y · yaw · moving · dashing 은 덧붙임
    // ── 덧붙임(토벌 기획/27 → 12/4 앱 index.html 섬 · 마이룸): 카메라 틀 · 멈춤 · 장면 · 전광판 문구 · 핫스폿 · 장애물 · 땅 높이 ──
    camera: (name, ms) => setCamera(name, ms),        // 'level' | 'quarter' | 'close'
    // 덧붙임(controls:'moba' 카메라): follow(mode) 'free' = 나를 안 따라감(화면 밀기만) · 그 밖 = 따라감 / pan = 섬 끝 안쪽으로만 밀기 / center = 나에게 바로 / look = 지금 보는 땅 / lookAt = 그 자리로 바로
    // 12/5: 모두 '지금 보이는 장면'(섬 · 마이룸) 기준 — 마이룸에서도 Space · Y · 가장자리 밀기가 섬과 같다
    view: {
      follow: mode => { const c = ctlActive(); if (c) c.viewFree = mode === 'free'; },
      pan: (dx, dz) => { const c = ctlActive(); if (c) viewSet(c.follow.target.x + dx, c.follow.target.z + dz); },
      center: () => {
        const c = ctlActive(); if (!c || !c.me) return; const P = c.me; P.leadX = P.leadZ = 0;
        if (c === R) R.follow.target.set(clamp(P.x, -4.5, 4.5), 1.5, clamp(P.z, -3.5, 1.5)); else c.follow.target.set(P.x, P.y + FOLLOW.lift, P.z);
      },
      look: () => { const c = ctlActive() || I; return c ? { x: c.follow.target.x, z: c.follow.target.z } : null; },
      lookAt: (x, z) => viewSet(x, z)
    },
    pause: on => { G.paused = !!on; if (on) { clearKeys(); hotEmitOff(); } return G.paused; },   // 다른 엔진의 전체 화면(미니게임 · 레이드) 동안 섬을 안 그림
    scene: () => (I ? I.scene : null),                 // 스킬 이펙트(DL.SkillFX) · 시연 물건을 섬 장면에 그리려고
    // 덧붙임(기획/28 B 섬 그림): 모델 아이 · 소품 갈아입기 상태(시험 · 진단용) — clay = 아직 찰흙인 아이 수
    art: () => {
      const avs = I ? [I.me.av].concat([...G.bots.values()].map(b => b.av)) : [];
      return { models: avs.filter(a => a.M).length, clay: avs.filter(a => !a.M).length, bots: G.bots.size, room: !!(R && R.me && R.me.av.M),
        anims: avs.map(a => (a.M ? a.anim : '')), dress: I && I.dressed ? Object.assign({}, I.dressed) : null, toyAnim: I ? I.toyAnim.length : 0 };
    },
    setSign: lines => { G.signLines = Array.isArray(lines) && lines.length ? lines.map(String) : null; G.needSync = true; lastSig = ''; },   // 전광판 기본 문구 바꾸기(null = 원래대로)
    signLines: () => (G.signLines ? G.signLines.slice() : null),   // 지금 전광판 기본 문구(시험용)
    findPath: (ax, az, bx, bz) => (I ? findPath(I, ax, az, bx, bz).map(p => [p[0], p[1]]) : []),   // 길찾기 결과(시험용): 걷기가 밟을 점들
    hotspot: () => (HOT.cur ? HOT.cur.id : null),     // 지금 가까운 핫스폿 id
    hotspots: which => { const c = which === 'room' ? R : I; return c ? c.hot.map(h => ({ id: h.id, x: h.x, z: h.z, r: h.r })) : []; },   // which = 'room' 이면 마이룸(12/4)
    active: () => G.active,                           // 덧붙임(12/4): 지금 보이는 장면 'title' | 'room' | 'island'
    roomPos: () => (R && R.me ? { x: R.me.x, z: R.me.z, y: R.me.y || 0, yaw: R.me.yaw, moving: !!(R.me.target || R.me.path) } : null),   // 덧붙임(12/4): 마이룸 내 자리
    roomScene: () => (R ? R.scene : null),
    addHotspot: h => addHotspot(h),                   // { id, x, z, r?, y?, label, enabled? }
    removeHotspot: id => removeHotspot(id),
    addObstacle: o => addObstacle(o),                 // { x, z, r | rx, rz } 걷기 · 길찾기가 피한다
    groundY: (x, z) => groundY(x, z),
    walkable: (x, z) => { if (!I) return { x, z }; collide(I, x, z, 0.45, _cxz); return { x: _cxz[0], z: _cxz[1] }; },
    teleportTo: id => teleportTo(id),                 // 장소 id → 그 앞으로 순간 이동, Promise<boolean>
    mapGeometry: () => mapGeometry(),                 // {radius, outline, paths, plaza, places, signAt} 섬 지도 그리기용
    walkToPlace: id => walkToPlace(id),               // 지도에서 고른 장소로 걸어가기 (예전 지도의 mapGo)
    lightSignal: o => lightSignalFx(o),
    harmoniaNote: () => harmoniaNoteCine(),
    stageCinematic: (machine, newStage) => {
      const n = clamp(Math.round(newStage || 2), 2, 4);
      if (!I) return Promise.resolve();
      if (machine === 'wheel') return wheelStageCine(n);
      if (machine === 'coaster') return coasterStageCine(n);
      if (machine === 'harmonia') return harmoniaStageCine(n);
      return Promise.resolve();
    },
    ride: () => rideCine(),
    endRide: () => endRideCine(),
    focus: (target, ms) => focusCine(target, ms),
    screenshot: () => {
      const c = ctlActive();
      if (!c || !engine) return Promise.resolve('');
      const cam = c.scene.activeCamera;
      const w = 1280, h = Math.round(1280 / engine.getAspectRatio(cam));
      return B.Tools.CreateScreenshotAsync(engine, cam, { width: w, height: h }, 'image/jpeg', 0.92);
    },
    player: {
      sitAt: seatId => playerSit(I, seatId),
      stand: () => { playerStand(I); playerStand(R); },
      // 핫스폿(의자 포함)까지 걸어가서 쓴다. 클릭으로 걸어가 쓰는 것과 같은 길
      goUse: id => {
        const c = ctlActive();   // 덧붙임(12/4): 마이룸에서도(포털 · 창문 · 선반)
        if (!c || (G.active !== 'island' && G.active !== 'room') || !inputActive()) return false;
        const h = c.hot.find(hh => hh.id === id), s = SEATS[id];
        if (!h || (s && s.occ)) return false;
        const P = c.me;
        if (c.camMode === 'focus') returnToFollow(c, 700);
        if (P.seat) playerStand(c);
        P.target = s ? { x: s.ax, z: s.az } : { x: h.x, z: h.z }; P.path = null; P.pendingUse = id;
        return true;
      },
      teleport: spawnId => {
        const pt = pointOf(spawnId); if (!pt) return;
        const P = pt.ctl.me;
        if (P.seat) { SEATS[P.seat].occ = null; P.seat = null; P.av.sitK = 0; }
        P.x = pt.p[0]; P.z = pt.p[1]; P.target = null; P.path = null; placeAvatar(pt.ctl, P);
        if (ctlActive() === pt.ctl) snapFollow(pt.ctl);
      },
      walkTo: (x, z) => playerWalkTo(x, z),            // 덧붙임: 아무 자리로 걷기(moba 우클릭)
      stop: () => { const c = ctlActive() || I; if (c && c.me) { c.me.target = null; c.me.path = null; c.me.pendingUse = null; } },   // 덧붙임 (12/4: 지금 장면 — 마이룸도)
      place: (x, z, yaw) => playerPlace(x, z, yaw),     // 덧붙임: 바로 세우기
      face: yaw => { const c = ctlActive() || I; if (c && c.me) c.me.yaw = yaw; },  // 덧붙임 (12/4: 지금 장면)
      dash: (dx, dz, dist, ms, ease) => playerDash(dx, dz, dist, ms, ease),   // 덧붙임: 물살 돌진 · 구르기 → Promise<{ x, z, moved, blocked } | null(구르는 중)>
      act: kind => { const c = ctlActive() || I; return !!(c && c.me && actAvatar(c.me.av, kind)); },   // 덧붙임(기획/28 B): 모델 동작 한 번(basic · bubble · whirl · tide · hurt · dash · cheer · use)
      anim: () => { const c = ctlActive() || I; return c && c.me && c.me.av.M ? c.me.av.anim : null; }   // 덧붙임: 지금 동작 이름(시험용) — 찰흙이면 null
    },
    bots: {
      spawn: botSpawn,
      remove: botRemove,
      walkTo: botWalkTo,
      sit: botSit,
      stand: id => botStand(id),
      say: (id, text, ms) => ovSay(entOf(id), text, ms),
      emote: (id, symbol) => { const e = entOf(id); ovEmote(e, symbol); const b = G.bots.get(id) || (id === 'me' && (ctlActive() || I).me); if (b && b.av) { hop(b.av, 0.32); actAvatar(b.av, 'cheer'); } },
      act: (id, kind) => { const b = G.bots.get(id); return !!(b && actAvatar(b.av, kind)); },   // 덧붙임(기획/28 B): 모델 동작 한 번 — kind = DL.Models.ACT 열쇠
      setHelp: (id, on) => { const e = entOf(id); if (e) e.help.style.display = on ? '' : 'none'; },
      pos: id => { const b = G.bots.get(id); return b ? { x: b.x, z: b.z, y: b.y, yaw: b.yaw, moving: !!(b.path && b.path.length) } : null; }   // 덧붙임
    }
  };
})();
