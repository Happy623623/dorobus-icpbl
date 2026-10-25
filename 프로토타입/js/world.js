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

  /* 배치(미터). 앞(포털·카메라) = -z, 오른쪽 = +x. 원문 모형 배치 [L2102]: 사파리 왼쪽, 하모니아 광장 가운데, 회전목마·관람차 그 옆 */
  /* 회사 섬 지도 이름·방향(js/places.js의 DL.PLACES). 있으면 새 장소와 관람차 자리를 거기서 읽고, 없으면 아래 기본 자리 */
  const PLACE_POS = (() => {
    const out = {}, arr = (DL.PLACES && Array.isArray(DL.PLACES)) ? DL.PLACES : [];
    for (const p of arr) if (p && p.id && Array.isArray(p.pos) && isFinite(p.pos[0]) && isFinite(p.pos[1])) out[p.id] = [+p.pos[0], +p.pos[1]];
    return out;
  })();
  const at = (id, def) => (PLACE_POS[id] ? PLACE_POS[id].slice() : def);
  const L = {
    spawn: [0, -36], portal: [-6.8, -36.5], portalFace: [0.94, -0.34],
    plaza: [0, -1], plazaR: 20,
    harm: [0, 5], fountain: [0, -10.5], tree: [-10, -17], sign: [7.8, -19.4],
    wheel: at('wheel', [34, 33]), carousel: [5, 38], tent: [-6, 30], coaster: [-27, 22],
    safari: [-35, -9], safariRx: 10.5, safariRz: 12.5, balloon: [6.6, -30.5],
    // 회사 지도 장소 (13-3-2)
    gate: at('gate', [0, -48]), lake: at('mirror-lake', [34, -20]), lighthouse: at('lighthouse', [58.5, -2]),
    harbor: at('harbor', [-34, -49]), stage: at('grand-stage', [-17, -29]), drive: at('driving-test', [-36, -29]),
    cruise: at('sky-cruise', [15, 11]), hfount: at('harmony-fountain', [2.2, 15.4]), shop: at('maintenance', [-46, 16]),
    dorm: at('staff-housing', [16, 47]), phantom: at('phantom-house', [-12, 51]), camp: at('forest-camp', [30, -40]),
    swing: at('light-revolution', [14, 19])
  };
  const WHEEL = { R: 14, hubY: 18.2, z: 1.15, bulbR0: 2.35, bulbStep: 1.19 };
  const FOLLOW = { beta: 1.46, radius: 13.5, lift: 5.0, fov: 0.92 };     // 섬 카메라: 수평에 가깝게 → 관람차·노을이 보인다
  const WHEEL_FRONT = (() => { const x = -0.57, z = -0.82, l = Math.hypot(x, z); return [x / l, z / l]; })();
  const WHEEL_YAW = Math.atan2(-WHEEL_FRONT[0], -WHEEL_FRONT[1]);
  const wheelLocal = (lx, lz) => { const r = rotY(lx, lz, WHEEL_YAW); return [L.wheel[0] + r[0], L.wheel[1] + r[1]]; };
  const lineAngle = i => HALF - i * (TAU / 12);           // 1번 줄 = 꼭대기, 앞에서 보아 시계 방향

  /* 섬 모양 — 바다 셰이더와 같은 식을 쓴다(해안 거품·격자선) */
  function islandR(th) { return 58 + 3.2 * Math.sin(3 * th + 0.5) + 2.2 * Math.sin(5 * th + 1.3) + 1.3 * Math.sin(7 * th + 2.1); }
  function profile(d) {
    if (d < -7) return 0;
    if (d < 0) return -0.35 * Math.pow((d + 7) / 7, 1.7);
    return -0.35 - Math.min(d, 14) / 12 * 2.6;
  }
  /* 관람차 언덕 — 섬에서 가장 높은 곳(회사 지도). 관람차 앞쪽으로 조금 당긴 둥근 고원 + 완만한 비탈, 바닷가로 가면 낮아진다 */
  const HILL = (() => { const c = wheelLocal(0, -4); return { x: c[0], z: c[1], h: 4.2, r0: 12.6, r1: 20.5 }; })();
  function hillY(x, z) {
    const r = Math.hypot(x - HILL.x, z - HILL.z);
    if (r >= HILL.r1) return 0;
    const d = Math.hypot(x, z) - islandR(Math.atan2(z, x));
    return HILL.h * (1 - sstep(HILL.r0, HILL.r1, r)) * (1 - sstep(-4.5, 1.5, d));
  }
  function groundY(x, z) { return profile(Math.hypot(x, z) - islandR(Math.atan2(z, x))) + hillY(x, z); }
  const WB = () => hillY(L.wheel[0], L.wheel[1]);          // 관람차 받침 높이(언덕 꼭대기)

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
float islandR(float th){ return 58.0 + 3.2 * sin(3.0 * th + 0.5) + 2.2 * sin(5.0 * th + 1.3) + 1.3 * sin(7.0 * th + 2.1); }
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
    // 안쪽 고리를 촘촘하게(관람차 언덕 비탈이 각지지 않게)
    const S = [0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.39, 0.43, 0.47, 0.51, 0.55, 0.59, 0.63, 0.67, 0.71, 0.75, 0.78, 0.81, 0.84, 0.865, 0.885, 0.905, 0.925, 0.945, 0.96, 0.975, 0.99, 1.0, 1.015, 1.04, 1.08, 1.13, 1.2];
    const pos = [], col = [], uv = [], idx = [];
    const r = rng(5);
    const g1 = hex('#94AD5F'), g2 = hex('#AAB868'), g3 = hex('#83A25A'), sand = hex('#E6CB9A'), wet = hex('#C4A87E'), under = hex('#9C8B6C');
    const tmp = new C3();
    for (let k = 0; k < S.length; k++) {
      for (let j = 0; j <= SEG; j++) {
        const th = j / SEG * TAU, R = islandR(th), s = S[k];
        const rr = s <= 1 ? s * R : R + (s - 1) / 0.2 * 13;
        const x = rr * Math.cos(th), z = rr * Math.sin(th);
        const d = rr - R;
        const hy = hillY(x, z), y = profile(d) + hy;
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
      const ax = p.x + sx * width / 2, az = p.z + sz * width / 2, bx = p.x - sx * width / 2, bz = p.z - sz * width / 2;
      pos.push(ax, y + hillY(ax, az), az, bx, y + hillY(bx, bz), bz);
      nor.push(0, 1, 0, 0, 1, 0);
      uv.push(dist / tile, 0, dist / tile, width / tile);
      if (i > 0) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nor; vd.uvs = uv;
    const m = new B.Mesh(name || 'strip', scene); vd.applyToMesh(m);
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
      [[0, -51], [0, -33], [0, -19]],                                    // 정문 → 메인 스트리트 → 분수 광장
      [[13, -9], [18.5, -1], wheelLocal(-2, -13), wheelLocal(0, -7.8)],   // 광장 → 관람차
      [[-13, -6], [-15.5, 2], [-14.5, 7]],                               // 광장 → 롤러코스터 점검대
      [[-17, -8], [-21, -9], [-24.5, -9]],                               // 광장 → 사파리 문
      [[-2, 18], [-4, 22.5], [-5.5, 24.6]],                              // 광장 → 서커스 천막
      [[6.5, 17.8], [6.4, 25], [5.6, 31.6]],                             // 광장 → 회전목마
      // 회사 지도 장소로 가는 길 (13-3-2)
      [[14, -13.5], [21, -17.5], [L.lake[0] - 10.2, L.lake[1] - 1.5]],  // 광장 → 미러 레이크
      [[-12.5, -15.5], [-14, -20.5], [L.stage[0] + 2.2, L.stage[1] + 3.7]],   // 광장 → 그랜드 스테이지
      [[-3, -41.5], [-16, -43.5], [L.harbor[0] + 4, L.harbor[1] + 4.5]],   // 메인 스트리트 → 항구
      [[-17.5, -12.5], [-25, -18], [L.drive[0] + 9.6, L.drive[1] + 8.6]]     // 광장 → 운전면허 시험장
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
    pad.bakeCurrentTransformIntoVertices();
    const padUV = pad.getVerticesData(B.VertexBuffer.PositionKind).reduce((a, v, i, arr) => { if (i % 3 === 0) a.push(arr[i] / 2.4, arr[i + 2] / 2.4); return a; }, []);
    pad.setVerticesData(B.VertexBuffer.UVKind, padUV);
    strips.push(pad);
    const allPaths = merge(strips, 'paths', mPave);
    allPaths.receiveShadows = true; allPaths.metadata = { walk: true }; allPaths.freezeWorldMatrix();
    I.walkables.push(plaza, allPaths);
  }

  /* ═════════════════════════════ 3. 관람차 ═════════════════════════════
     "하늘을 가득 채울 만큼 거대한 관람차" [L38] · "알록달록" [L811] · 밤엔 "반짝이는 조명을 두르고" [L1254]
     지름 28m, 곤돌라 12개, 줄마다 전구 10개(thin instances) = 120개 = 1단계 */
  const pol = (r, a, z) => new V3(r * Math.cos(a), r * Math.sin(a), z);

  function buildWheel(I) {
    const scene = I.scene, W = {};
    const root = new B.TransformNode('wheel', scene);
    root.position.set(L.wheel[0], WB(), L.wheel[1]); root.rotation.y = WHEEL_YAW;   // 관람차 언덕 위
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
    const mDeck = mat(scene, 'w-deck', PAL.cream, { spec: 0.05 });
    const mCoral = mat(scene, 'w-coral', PAL.coral, { spec: 0.1 });
    const deckParts = [];
    const deck = MB.CreateBox('deck', { width: 7.4, height: 0.2, depth: 4.6 }, scene); deck.position.set(0, 0.85, -0.4); deckParts.push(deck);
    for (let i = 0; i < 4; i++) {
      const top = 0.95 - (i + 1) * 0.2375 + 0.2375;
      const st = MB.CreateBox('step', { width: 3.2, height: top, depth: 0.46 }, scene);
      st.position.set(0, top / 2, -2.93 - i * 0.46); deckParts.push(st);
    }
    const deckM = merge(deckParts, 'deck', mDeck, root); stat(deckM); deckM.receiveShadows = true;
    const skirt = MB.CreateBox('skirt', { width: 7.2, height: 0.75, depth: 4.4 }, scene); skirt.position.set(0, 0.38, -0.4);
    const railParts = [skirt];
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 5; k++) { const p = MB.CreateCylinder('rp', { diameter: 0.1, height: 0.95, tessellation: 6 }, scene); p.position.set(sx * 3.6, 1.42, -2.5 + k * 1.05); railParts.push(p); }
      railParts.push(beam(scene, new V3(sx * 3.6, 1.9, -2.55), new V3(sx * 3.6, 1.9, 1.8), 0.12));
    }
    const rails = merge(railParts, 'deck-rails', mCoral, root); stat(rails);
    const booth = [];
    const bb = MB.CreateBox('booth', { width: 1.7, height: 2.1, depth: 1.5 }, scene); bb.position.set(6.4, 1.05, -6.4); booth.push(bb);
    stat(merge(booth, 'booth', mDeck, root));
    const awn = MB.CreateBox('awn', { width: 2.1, height: 0.22, depth: 1.9 }, scene); awn.position.set(6.4, 2.25, -6.5); awn.parent = root;
    awn.material = mat(scene, 'awn', '#FFFFFF', { tex: stripeTex(scene, 'awn-st', '#F2A38C', '#FFF6EA', 8) }); stat(awn);
    const bwin = MB.CreatePlane('bwin', { width: 1.0, height: 0.7 }, scene); bwin.position.set(6.4, 1.35, -7.16); bwin.parent = root;
    bwin.material = mat(scene, 'bwin', '#2E4352', { spec: 0.6 }); stat(bwin);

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
    for (let k = 0; k < 120; k++) {
      if (W.special.has(k)) continue;
      const p = W.local[k];
      if (W.lit[k]) composeTo(W.bufOn, on++, 1, 1, 1, 0, 0, 0, p.x, p.y, p.z);
      else composeTo(W.bufOff, off++, 1, 1, 1, 0, 0, 0, p.x, p.y, p.z);
    }
    W.bulbOn.thinInstanceCount = on; W.bulbOff.thinInstanceCount = off;
    W.bulbOn.thinInstanceBufferUpdated('matrix'); W.bulbOff.thinInstanceBufferUpdated('matrix');
    W.bulbOn.setEnabled(on > 0); W.bulbOff.setEnabled(off > 0);
  }
  function gondolaGlow(g, k) {
    g.lit = k;
    const c = g.color, w = 0.25 + 0.75 * k;
    g.winMat.emissiveColor.set(lerp(0.07, c.r * 1.05 + 0.08, k) * 1, lerp(0.09, c.g * 1.0 + 0.06, k), lerp(0.11, c.b * 0.9 + 0.02, k));
    g.winMat.diffuseColor.set(lerp(0.18, c.r, k * w), lerp(0.26, c.g, k * w), lerp(0.32, c.b, k * w));
  }

  /* 점검대 — 작은 콘솔 + 의자 두 개 + 회로판 홀로그램. (fx,fz) = 콘솔에서 의자 쪽 */
  function buildConsole(I, machine, x, z, fx, fz) {
    const scene = I.scene;
    const yaw = yawOf(fx, fz);
    const root = new B.TransformNode('console-' + machine, scene);
    root.position.set(x, Math.max(0, groundY(x, z)), z); root.rotation.y = yaw;
    const mBody = I.mats.consoleBody || (I.mats.consoleBody = mat(scene, 'console-body', '#F3EEE6', { spec: 0.1 }));
    const mTop = I.mats.consoleTop || (I.mats.consoleTop = mat(scene, 'console-top', '#5B8DEF', { spec: 0.35, power: 64 }));
    const desk = MB.CreateBox('desk', { width: 2.6, height: 0.95, depth: 0.9 }, scene); desk.position.y = 0.475;
    const deskM = merge([desk], 'console-desk-' + machine, mBody, root); stat(deskM);
    I.sg.addShadowCaster(deskM);
    const top = MB.CreateBox('ctop', { width: 2.66, height: 0.1, depth: 1.0 }, scene); top.position.set(0, 1.0, 0.04); top.rotation.x = 0.32;
    top.parent = root; top.material = mTop; stat(top);
    const emitter = MB.CreateCylinder('holo-base', { diameter: 0.5, height: 0.12, tessellation: 16 }, scene);
    emitter.position.set(0, 1.08, -0.3); emitter.parent = root; emitter.material = mat(scene, 'holo-base', '#DDEBF5', { emissive: '#5FD0FF' }); stat(emitter);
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
    // 의자 두 개: 회로석(민트) · 코드석(노랑)
    const seats = {};
    const roles = [['circuit', -0.9, '#9FDCC6'], ['code', 0.9, '#FFD98C']];
    for (const [role, lx, col] of roles) {
      const cp = [];
      const seat = MB.CreateCylinder('seat', { diameter: 0.8, height: 0.14, tessellation: 20 }, scene); seat.position.set(lx, 0.52, 1.6); cp.push(seat);
      const leg = MB.CreateCylinder('sleg', { diameter: 0.12, height: 0.48, tessellation: 8 }, scene); leg.position.set(lx, 0.24, 1.6); cp.push(leg);
      const base = MB.CreateCylinder('sbase', { diameter: 0.55, height: 0.06, tessellation: 16 }, scene); base.position.set(lx, 0.03, 1.6); cp.push(base);
      const back = MB.CreateBox('sback', { width: 0.74, height: 0.5, depth: 0.1 }, scene); back.position.set(lx, 0.9, 1.98); cp.push(back);
      const chair = merge(cp, `${machine}-chair-${role}`, mat(scene, `chair-${machine}-${role}`, col, { spec: 0.15 }), root);
      stat(chair);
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
    const stp = [];
    const plat = MB.CreateBox('plat', { width: 2.0, height: 1.0, depth: 7 }, scene); plat.position.y = 0.5; stp.push(plat);
    for (const px of [sgn * 0.85, -sgn * 3.25]) for (const sz of [-1, 1]) {
      const p = MB.CreateCylinder('sp', { diameter: 0.18, height: 3.6, tessellation: 8 }, scene); p.position.set(px, 1.8, sz * 3.1); stp.push(p);
    }
    stat(merge(stp, 'station', mat(scene, 'station', PAL.cream, { spec: 0.05 }), st));
    const roof = MB.CreateBox('sroof', { width: 4.6, height: 0.2, depth: 7.6 }, scene); roof.position.set(-sgn * 1.2, 3.68, 0); roof.parent = st;
    roof.material = mat(scene, 'sroof', '#FFFFFF', { tex: stripeTex(scene, 'sroof-st', '#9FDCC6', '#FFF6EA', 10) }); stat(roof);
    I.sg.addShadowCaster(roof);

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
    const mTower = mat(scene, 'h-tower', '#DCEFEC', { spec: 0.12 });
    const mDome = mat(scene, 'h-dome', '#7FC4C2', { spec: 0.35, power: 64 });
    const mGold = mat(scene, 'h-gold', PAL.gold, { spec: 0.45, power: 64 });
    const base = [];
    const t1 = MB.CreateCylinder('t1', { diameter: 15, height: 0.8, tessellation: 56 }, scene); t1.position.y = 0.4; base.push(t1);
    const t2 = MB.CreateCylinder('t2', { diameter: 11.5, height: 0.8, tessellation: 56 }, scene); t2.position.y = 1.2; base.push(t2);
    for (let i = 0; i < 4; i++) { const h = 0.4 * (i + 1); const s = MB.CreateBox('hs', { width: 4.8, height: h, depth: 0.6 }, scene); s.position.set(0, h / 2, -7.9 + i * 0.6 + 0.3 * 0); base.push(s); }
    const baseM = merge(base, 'h-base', mStone, root); stat(baseM); baseM.receiveShadows = true; I.sg.addShadowCaster(baseM);
    const tower = MB.CreateCylinder('tower', { diameter: 5.4, height: 7.6, tessellation: 40 }, scene); tower.position.y = 5.4;
    const towerM = merge([tower], 'h-tower', mTower, root); stat(towerM); I.sg.addShadowCaster(towerM);
    const golds = [];
    for (const y of [2.1, 5.0, 8.9]) { const b = MB.CreateTorus('band', { diameter: 5.6, thickness: 0.24, tessellation: 40 }, scene); b.position.y = y; golds.push(b); }
    // 둥근 지붕 갈비
    for (let k = 0; k < 8; k++) {
      const a = k * TAU / 8, path = [];
      for (let j = 0; j <= 12; j++) { const t = j / 12 * HALF; path.push(new V3(Math.cos(a) * Math.cos(t) * 3.66, 9.2 + Math.sin(t) * 3.66 * 0.92, Math.sin(a) * Math.cos(t) * 3.66)); }
      golds.push(MB.CreateTube('rib', { path, radius: 0.07, tessellation: 6 }, scene));
    }
    const fin = MB.CreateCylinder('fin', { diameter: 0.32, height: 1.4, tessellation: 10 }, scene); fin.position.y = 13.3; golds.push(fin);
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
  function signStrip(text, color) {
    const ON = color || PAL.bulb;
    if (!_measure) _measure = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    _measure.font = `${SIGN_ROWS - 1}px ${FONT_DISPLAY}`;
    let cols = Math.max(8, Math.ceil(_measure.measureText(text).width * 1.04) + 2);
    if (DL.Dot && typeof DL.Dot.measure === 'function') { try { const m = DL.Dot.measure(text, SIGN_ROWS); if (m > 0) cols = m + 2; } catch (e) { /* 추정값 그대로 */ } }
    const cv = document.createElement('canvas'); cv.width = cols * SIGN_DOT; cv.height = SIGN_ROWS * SIGN_DOT;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    let drawn = false;
    if (DL.Dot && typeof DL.Dot.draw === 'function') {
      try {
        DL.Dot.draw(ctx, text, { x: 0, y: 0, w: cv.width, h: cv.height, cols, rows: SIGN_ROWS, on: ON, off: 'rgba(0,0,0,0)', offsetX: 0 });
        drawn = true;
      } catch (e) { drawn = false; }
    }
    if (!drawn) fallbackDots(ctx, text, cols, ON);
    return { cv, cols, text };
  }
  function fallbackDots(ctx, text, cols, color) {
    // DL.Dot 이 없을 때만 쓰는 대체 그리기: 작은 캔버스에 글자를 찍어 점으로 옮긴다
    const small = document.createElement('canvas'); small.width = cols; small.height = SIGN_ROWS;
    const s = small.getContext('2d', { willReadFrequently: true });
    s.fillStyle = '#fff'; s.font = `${SIGN_ROWS - 2}px ${FONT_DISPLAY}`; s.textBaseline = 'middle';
    s.fillText(text, 1, SIGN_ROWS / 2 + 1);
    const data = s.getImageData(0, 0, cols, SIGN_ROWS).data;
    ctx.fillStyle = color || PAL.bulb;
    for (let y = 0; y < SIGN_ROWS; y++) for (let x = 0; x < cols; x++) {
      if (data[(y * cols + x) * 4 + 3] > 100) { ctx.beginPath(); ctx.arc(x * SIGN_DOT + SIGN_DOT / 2, y * SIGN_DOT + SIGN_DOT / 2, SIGN_DOT * 0.36, 0, TAU); ctx.fill(); }
    }
  }
  function buildSign(I) {
    const scene = I.scene, S = {};
    const [x, z] = L.sign;
    const yaw = yawOf(L.spawn[0] - x, L.spawn[1] - z);
    const root = new B.TransformNode('sign', scene); root.position.set(x, 0, z); root.rotation.y = yaw;
    const mPost = mat(scene, 'sign-post', PAL.leg, { spec: 0.12 });
    const pp = [];
    // 광장 입구 오른쪽: 하모니아와 관람차 사이 빈 자리에 낮게 (둘 다 가리지 않게)
    const SY = 3.95;
    for (const sx of [-1, 1]) {
      const p = MB.CreateCylinder('spost', { diameter: 0.34, height: SY + 1.0, tessellation: 14 }, scene); p.position.set(sx * 3.3, (SY + 1.0) / 2, 0); pp.push(p);
      const foot = MB.CreateCylinder('sfoot', { diameter: 0.8, height: 0.4, tessellation: 14 }, scene); foot.position.set(sx * 3.3, 0.2, 0); pp.push(foot);
    }
    stat(merge(pp, 'sign-posts', mPost, root)).receiveShadows = true;
    const frame = MB.CreateBox('sign-frame', { width: 7.0, height: 2.05, depth: 0.38 }, scene);
    frame.position.set(0, SY, 0); frame.parent = root; frame.material = mat(scene, 'sign-frame', '#232B4A', { spec: 0.2 });
    stat(frame); frame.metadata = { hs: 'sign' };
    const capM = MB.CreateBox('sign-cap', { width: 7.4, height: 0.18, depth: 0.52 }, scene); capM.position.set(0, SY + 1.1, 0); capM.parent = root;
    capM.material = mat(scene, 'sign-cap', PAL.coral, { spec: 0.1 }); stat(capM);
    I.sg.addShadowCaster(frame);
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
    S.cur = signStrip(item.text, item.color);
    S.cur.isBase = isBase;
    S.pos = S.first ? 0 : SIGN_COLS - 6;          // 처음 글은 이미 들어와 있게
    S.first = true; S.flashT = item.flash ? 1300 : 0; S.dirty = true;
  }
  function signPush(S, text, flash, color) {
    if (!text) return;
    S.queue.push({ text: String(text), flash: flash !== false, color: color || null });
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
    SF.crown = MB.CreateIcoSphere('sf-crown', { radius: 1.75, subdivisions: 1, flat: true }, scene);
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
    const from = new V3(hubW[0], WHEEL.hubY + WB(), hubW[1]);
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

  function buildCarousel(I) {
    const scene = I.scene, K = {};
    const [x, z] = L.carousel;
    const root = new B.TransformNode('carousel', scene); root.position.set(x, 0, z);
    const base = [];
    const plat = MB.CreateCylinder('cbase', { diameter: 10, height: 0.5, tessellation: 40 }, scene); plat.position.y = 0.25; base.push(plat);
    stat(merge(base, 'car-base', mat(scene, 'car-base', PAL.cream, { spec: 0.05 }), root)).receiveShadows = true;
    const edge = MB.CreateTorus('cedge', { diameter: 10, thickness: 0.3, tessellation: 48 }, scene); edge.position.y = 0.45; edge.parent = root;
    edge.material = mat(scene, 'car-edge', PAL.coral, { spec: 0.1 }); stat(edge);
    const stripe = stripeTex(scene, 'car-st', '#F6B2C5', '#FFF6EA', 16);
    const stripeM = mat(scene, 'car-stripe', '#FFFFFF', { tex: stripe, spec: 0.05 });
    const colm = MB.CreateCylinder('ccol', { diameter: 1.7, height: 3.6, tessellation: 24 }, scene); colm.position.y = 2.3; colm.parent = root; colm.material = stripeM; stat(colm);
    const canopy = MB.CreateCylinder('ccan', { diameterTop: 0.4, diameterBottom: 11.2, height: 2.4, tessellation: 32 }, scene); canopy.position.y = 5.3; canopy.parent = root; canopy.material = stripeM; stat(canopy);
    const fringe = MB.CreateCylinder('cfr', { diameter: 11.2, height: 0.55, tessellation: 32 }, scene); fringe.position.y = 3.95; fringe.parent = root; fringe.material = stripeM; stat(fringe);
    const top = MB.CreateSphere('ctop', { diameter: 0.6, segments: 10 }, scene); top.position.y = 6.7; top.parent = root; top.material = mat(scene, 'car-gold', PAL.gold, { spec: 0.4 }); stat(top);
    I.sg.addShadowCaster(canopy); I.sg.addShadowCaster(fringe);
    K.spin = new B.TransformNode('car-spin', scene); K.spin.parent = root;
    const horseCols = ['#FFFFFF', '#F6B2C5', '#9FDCC6', '#FFD98C', '#9FD2F2', '#FFFFFF'];
    K.horses = [];
    const mPole = mat(scene, 'car-pole', PAL.gold, { spec: 0.5 });
    horseCols.forEach((col, k) => {
      const a = k * TAU / 6;
      const hn = new B.TransformNode('horse' + k, scene); hn.parent = K.spin; hn.position.set(Math.cos(a) * 3.5, 0, Math.sin(a) * 3.5); hn.rotation.y = -a;
      const pole = MB.CreateCylinder('hp', { diameter: 0.08, height: 3.4, tessellation: 6 }, scene); pole.position.y = 2.2; pole.parent = hn; pole.material = mPole; pole.isPickable = false;
      const hb = new B.TransformNode('hb' + k, scene); hb.parent = hn;
      const hp = [];
      const body = MB.CreateCapsule('hbd', { radius: 0.28, height: 1.25, tessellation: 10 }, scene); body.rotation.x = HALF; body.position.y = 1.5; hp.push(body);
      const neck = MB.CreateCylinder('hn', { diameterTop: 0.2, diameterBottom: 0.32, height: 0.7, tessellation: 8 }, scene); neck.position.set(0, 1.85, 0.5); neck.rotation.x = 0.5; hp.push(neck);
      const head = MB.CreateBox('hh', { width: 0.26, height: 0.28, depth: 0.55 }, scene); head.position.set(0, 2.2, 0.72); head.rotation.x = 0.3; hp.push(head);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = MB.CreateCylinder('hl', { diameter: 0.09, height: 0.65, tessellation: 5 }, scene); l.position.set(sx * 0.14, 1.12, sz * 0.4); l.rotation.x = sz * 0.35; hp.push(l); }
      const hm = merge(hp, 'horse' + k, mat(scene, 'horse' + k, col, { spec: 0.2 }), hb); hm.isPickable = false;
      K.horses.push({ hb, ph: k * 1.05 });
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
      if (Math.abs(x) < 17 && z < -14 && z > -62) return true;          // 포털에서 광장·관람차가 트여 보이게 + 정문 앞 바닷가까지
      return false;
    };
    let tries = 0;
    while (spots.length < 120 && tries < 4000) {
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
    spots.forEach(s => { s[5] = Math.max(0, groundY(s[0], s[1])) - 0.05; });
    spots.forEach((s, k) => composeTo(tb, k, s[2], s[2], s[2], 0, s[4], 0, s[0], 1.2 * s[2] + s[5], s[1]));
    round.forEach((s, k) => { composeTo(bb, k, s[2], s[2] * 0.95, s[2], 0, s[4], 0, s[0], 3.6 * s[2] + s[5], s[1]); const c = hex(PAL.leaf[k % PAL.leaf.length]); bc.set([c.r, c.g, c.b, 1], k * 4); });
    pine.forEach((s, k) => { composeTo(cb, k, s[2], s[2], s[2], 0, s[4], 0, s[0], 3.9 * s[2] + s[5], s[1]); const c = hex(PAL.leaf[(k + 2) % PAL.leaf.length]).scale(0.88); cc.set([c.r, c.g, c.b, 1], k * 4); });
    setThin(trunk, tb); setThin(ball, bb, bc); setThin(cone, cb, cc);
    for (const m of [trunk, ball, cone]) { m.freezeWorldMatrix(); I.sg.addShadowCaster(m); }
    spots.forEach(s => I.obstacles.push({ x: s[0], z: s[1], rx: 0.8, rz: 0.8, tree: true }));
    // 꽃 — 큰 나무 둘레·하모니아 둘레·길가
    const fl = [];
    const cluster = (cx, cz, n, spread) => { for (let k = 0; k < n; k++) { const a = r() * TAU, rr = Math.sqrt(r()) * spread; fl.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr]); } };
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + 0.3; cluster(L.tree[0] + Math.cos(a) * 2.5, L.tree[1] + Math.sin(a) * 2.5, 9, 0.55); }
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; if (Math.abs(angDiff(a, -HALF)) < 0.4) continue; cluster(L.harm[0] + Math.cos(a) * 7.95, L.harm[1] + Math.sin(a) * 7.95, 8, 0.5); }
    for (const zz of [-30.5, -25]) for (const sx of [-1, 1]) cluster(sx * 4.6, zz, 10, 0.7);
    const nClustered = fl.length;
    // 포시즌스 가든 — 정문 안쪽 양옆 줄무늬 꽃밭(줄마다 한 색)
    const gardenCols = ['#F6B2C5', '#FFD98C', '#FFFFFF', '#F7A58C', '#C9BAEE'];
    const gardenRow = [];
    for (const sx of [-1, 1]) for (let row = 0; row < 5; row++) for (let j = 0; j < 14; j++) {
      const x = L.gate[0] + sx * (6.6 + j * 0.42 + (row % 2) * 0.2), z = L.gate[1] + 2.4 + row * 0.62 + (r() - 0.5) * 0.12;
      fl.push([x, z]); gardenRow.push(row);
    }
    // 꽃 — 공 대신 납작한 다섯 잎 꽃(가운데는 노랑빛). 한 번에 그리는 thin instance 하나
    const flower = (() => {
      const pos = [0, 0.02, 0], col = [1, 0.86, 0.36, 1], idx = [], nor = [0, 1, 0], uv = [0.5, 0.5];
      const N = 30;                                            // 둥근 꽃잎 다섯 장(반지름이 cos(5a)로 부풀었다 줄었다)
      for (let k = 0; k <= N; k++) {
        const a = k / N * TAU, lobe = Math.cos(5 * a), rr = 0.135 + 0.06 * lobe;
        pos.push(Math.cos(a) * rr, 0.012 + 0.025 * lobe, Math.sin(a) * rr); col.push(1, 1, 1, 1); nor.push(0, 1, 0); uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
        if (k > 0) idx.push(0, k, k + 1 > N ? 1 : k + 1);
      }
      const vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nor; vd.colors = col; vd.uvs = uv;
      const m = new B.Mesh('flower', scene); vd.applyToMesh(m); return m;
    })();
    flower.material = mat(scene, 'flower', '#FFFFFF', { spec: 0.05, twoSided: true }); flower.isPickable = false;
    const fb = new Float32Array(fl.length * 16), fc = new Float32Array(fl.length * 4);
    const fcols = ['#F6B2C5', '#FFD98C', '#FFFFFF', '#F7A58C', '#C9BAEE', '#9FD2F2'];
    fl.forEach(([x, z], k) => {
      const garden = k >= nClustered;
      const s = garden ? 0.95 + r() * 0.3 : 0.8 + r() * 0.5;
      composeTo(fb, k, s, s, s, (r() - 0.5) * 0.5, r() * TAU, (r() - 0.5) * 0.5, x, (garden ? 0.3 : 0.36) + r() * 0.12, z);
      const c = hex(garden ? gardenCols[gardenRow[k - nClustered]] : fcols[Math.floor(k / 9) % fcols.length]); fc.set([c.r, c.g, c.b, 1], k * 4);
    });
    // 꽃 아래 낮은 풀더미
    const tuft = MB.CreateIcoSphere('tuft', { radius: 0.5, subdivisions: 1, flat: true }, scene);
    tuft.material = leafM; tuft.isPickable = false;
    const tufts = []; for (let k = 0; k < fl.length; k += 3) tufts.push(fl[k]);
    const tb2 = new Float32Array(tufts.length * 16), tc2 = new Float32Array(tufts.length * 4);
    tufts.forEach(([x, z], k) => { composeTo(tb2, k, 0.9, 0.42, 0.9, 0, r() * TAU, 0, x, 0.1, z); const c = hex(PAL.leaf[k % PAL.leaf.length]); tc2.set([c.r, c.g, c.b, 1], k * 4); });
    setThin(tuft, tb2, tc2); tuft.freezeWorldMatrix();
    setThin(flower, fb, fc); flower.freezeWorldMatrix();
    const bush = MB.CreateIcoSphere('bush', { radius: 0.7, subdivisions: 1, flat: true }, scene);
    bush.material = leafM; bush.isPickable = false;
    const bs = [];
    for (let k = 0; k < 40; k++) { const a = r() * TAU; if (Math.abs(angDiff(a, -HALF)) < 0.5) continue; const rr = L.plazaR + 2.4 + r() * 1.5; const x = L.plaza[0] + Math.cos(a) * rr, z = L.plaza[1] + Math.sin(a) * rr; if (blocked(x, z, 0.5)) continue; bs.push([x, z]); }
    const bsb = new Float32Array(bs.length * 16), bsc = new Float32Array(bs.length * 4);
    bs.forEach(([x, z], k) => { const s = 0.8 + r() * 0.6; composeTo(bsb, k, s, s * 0.75, s, 0, r() * TAU, 0, x, 0.35 * s, z); const c = hex(PAL.leaf[(k + 1) % PAL.leaf.length]); bsc.set([c.r, c.g, c.b, 1], k * 4); });
    setThin(bush, bsb, bsc); bush.freezeWorldMatrix();
    // 바닷가 바위
    const rocks = [];
    for (let k = 0; k < 26; k++) {
      const a = r() * TAU, R = islandR(a), d = R - 2.5 + r() * 4;
      if (Math.abs(angDiff(a, -HALF)) < 0.25) continue;
      const rk = MB.CreateIcoSphere('brk', { radius: 0.6 + r() * 1.3, subdivisions: 1, flat: true }, scene);
      rk.scaling.set(1, 0.55 + r() * 0.3, 1 + r() * 0.4); rk.rotation.y = r() * TAU;
      rk.position.set(Math.cos(a) * d, groundY(Math.cos(a) * d, Math.sin(a) * d) - 0.1, Math.sin(a) * d); rocks.push(rk);
    }
    stat(merge(rocks, 'beach-rocks', mat(scene, 'brock', '#B8AA95', { spec: 0.04 })));
  }

  function buildBalloons(I) {
    const scene = I.scene, BL = {};
    const [x, z] = L.balloon;
    const cart = [];
    const box = MB.CreateBox('cart', { width: 1.3, height: 0.8, depth: 0.8 }, scene); box.position.set(x, 0.75, z); cart.push(box);
    for (const sx of [-0.45, 0.45]) { const w = MB.CreateCylinder('cw', { diameter: 0.5, height: 0.12, tessellation: 12 }, scene); w.rotation.z = HALF; w.position.set(x + sx, 0.28, z + 0.45); cart.push(w); }
    stat(merge(cart, 'cart', mat(scene, 'cart', PAL.cream, { spec: 0.05 })));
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
  /* ═════════════════════════════ 8b. 회사 지도 장소 (SPEC 13-3) ═════════════════════════════
     이름·방향만 회사 챕터5 섬 지도에 맞추고 모양은 우리 도형(낮은 폴리·둥근 장난감).
     움직이지 않는 것은 꼭짓점 색으로 칠해 메시 하나로 합친다(그리기 한 번). 장식 전구도 thin instance 하나. */
  function paint(mesh, color) {
    const c = typeof color === 'string' ? hex(color) : color;
    const n = mesh.getTotalVertices(), a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a[i * 4] = c.r; a[i * 4 + 1] = c.g; a[i * 4 + 2] = c.b; a[i * 4 + 3] = 1; }
    mesh.setVerticesData(B.VertexBuffer.ColorKind, a);
    return mesh;
  }
  function buildPlaces(I) {
    const scene = I.scene, PL = {};
    const parts = [], bulbs = [];
    const gy = (x, z) => groundY(x, z);
    // 지역 좌표계: (cx, cz)에서 yaw만큼 돈 틀. lz+ = 앞
    const F = (cx, cz, yaw, y0) => ({
      x: (lx, lz) => cx + rotY(lx, lz, yaw)[0], z: (lx, lz) => cz + rotY(lx, lz, yaw)[1], y0: y0 == null ? gy(cx, cz) : y0, yaw
    });
    const put = (m, f, lx, ly, lz, ry, col) => { m.position.set(f.x(lx, lz), f.y0 + ly, f.z(lx, lz)); m.rotation.y = f.yaw + (ry || 0); parts.push(paint(m, col)); return m; };
    const box = (f, w, h, d, lx, ly, lz, col, ry) => put(MB.CreateBox('pb', { width: w, height: h, depth: d }, scene), f, lx, ly, lz, ry, col);
    const cyl = (f, o, lx, ly, lz, col, ry) => put(MB.CreateCylinder('pc', Object.assign({ tessellation: 12 }, o), scene), f, lx, ly, lz, ry, col);
    const ball = (f, d, lx, ly, lz, col, sy) => { const m = put(MB.CreateSphere('ps', { diameter: d, segments: 8 }, scene), f, lx, ly, lz, 0, col); if (sy) m.scaling.y = sy; return m; };
    // 지붕용 세모 기둥: 꼭짓점이 위, 용마루가 지역 z 방향. ly = 지붕 밑면 높이
    const prism = (f, w, h, d, lx, ly, lz, col) => {
      const m = MB.CreateCylinder('pp', { diameter: 1, height: d, tessellation: 3 }, scene);
      m.rotation.x = HALF; m.bakeCurrentTransformIntoVertices();
      m.rotation.z = HALF; m.bakeCurrentTransformIntoVertices();
      m.scaling.set(w / 0.866, h / 0.75, 1);
      return put(m, f, lx, ly + h / 3, lz, 0, col);
    };
    const bulb = (f, lx, ly, lz) => bulbs.push([f.x(lx, lz), f.y0 + ly, f.z(lx, lz)]);
    const obs = (x, z, r) => I.obstacles.push({ x, z, rx: r, rz: r });

    // ── 도로랜드 정문 · 포시즌스 가든 · 메인 스트리트 (섬 남쪽)
    {
      const f = F(L.gate[0], L.gate[1], 0);
      for (const sx of [-1, 1]) {
        cyl(f, { diameterTop: 0.86, diameterBottom: 1.05, height: 4.6, tessellation: 14 }, sx * 3.5, 2.3, 0, PAL.cream);
        for (const yy of [1.2, 2.6, 4.0]) cyl(f, { diameter: 1.1, height: 0.28, tessellation: 14 }, sx * 3.5, yy, 0, PAL.coral);
        ball(f, 1.2, sx * 3.5, 5.0, 0, PAL.gold);
        cyl(f, { diameter: 1.5, height: 0.4, tessellation: 14 }, sx * 3.5, 0.2, 0, PAL.stoneDark);
      }
      const arch = [];
      for (let k = 0; k <= 20; k++) { const a = Math.PI * k / 20; arch.push(new V3(f.x(-Math.cos(a) * 3.5, 0), f.y0 + 4.9 + Math.sin(a) * 1.6, f.z(-Math.cos(a) * 3.5, 0))); }
      parts.push(paint(MB.CreateTube('gate-arch', { path: arch, radius: 0.3, tessellation: 10 }, scene), PAL.hub));
      for (let k = 1; k < 20; k += 2) { const a = Math.PI * k / 20; bulb(f, -Math.cos(a) * 3.5, 4.9 + Math.sin(a) * 1.6 + 0.36, 0); }
      box(f, 5.4, 1.15, 0.3, 0, 5.15, 0, '#2B3156');
      // 글자판(앞뒤 두 장, 재질 하나 → 합쳐서 그리기 한 번)
      const tex = textTex(scene, 'gate-word', 512, 112, (c, w, h) => {
        c.fillStyle = '#2B3156'; c.fillRect(0, 0, w, h);
        c.font = `68px ${FONT_DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#FFC24B'; c.fillText('DOROLAND', w / 2, h / 2 + 4);
      });
      const wm = new B.StandardMaterial('gate-word', scene); wm.diffuseColor = C3.Black(); wm.specularColor = C3.Black(); wm.emissiveTexture = tex; wm.disableLighting = true;
      const faces = [-0.16, 0.16].map((lz, k) => { const p = MB.CreatePlane('gw', { width: 5.0, height: 1.0 }, scene); p.position.set(f.x(0, lz), f.y0 + 5.15, f.z(0, lz)); p.rotation.y = k ? Math.PI : 0; return p; });
      const word = merge(faces, 'gate-word', wm); stat(word); markGlow(word, 0.35);
      obs(f.x(-3.5, 0), f.z(-3.5, 0), 0.75); obs(f.x(3.5, 0), f.z(3.5, 0), 0.75);
      // 포시즌스 가든: 꽃밭 흙판 + 낮은 생울타리 + 토피어리 토끼
      for (const sx of [-1, 1]) {
        box(f, 6.6, 0.2, 3.5, sx * 9.5, 0.1, 3.65, '#8A6440');
        for (const lz of [1.75, 5.55]) box(f, 7.0, 0.45, 0.4, sx * 9.5, 0.22, lz, '#5F8F55');
        obs(f.x(sx * 9.5, 3.65), f.z(sx * 9.5, 3.65), 3.4);
      }
      const rb = F(L.gate[0] - 15, L.gate[1] + 3.6, 0.5);
      ball(rb, 1.5, 0, 0.75, 0, '#5F9659', 0.9); ball(rb, 0.95, 0, 1.75, 0.25, '#6FA35E');
      for (const sx of [-1, 1]) { const e = MB.CreateCapsule('ear', { radius: 0.13, height: 0.8, tessellation: 8 }, scene); put(e, rb, sx * 0.2, 2.45, 0.2, 0, '#6FA35E').rotation.z = sx * 0.18; }
      cyl(rb, { diameter: 1.3, height: 0.3 }, 0, 0.15, 0, '#B98A5C'); obs(rb.x(0, 0), rb.z(0, 0), 1.0);
      // 메인 스트리트 노점 — 츄러스·솜사탕·팝콘·도로치킨
      const stalls = [[5.9, -43.0, -HALF, '#F2A38C'], [5.9, -39.4, -HALF, '#9FDCC6'], [-5.9, -43.2, HALF, '#FFD98C'], [-5.5, -28.4, HALF, '#C9BAEE']];
      for (const [x, z, yaw, col] of stalls) {
        const s = F(x, z, yaw);
        box(s, 2.3, 1.0, 1.0, 0, 0.5, 0.15, '#F5EEE3');
        box(s, 2.4, 0.14, 1.1, 0, 1.03, 0.2, col);
        for (const sx of [-1, 1]) cyl(s, { diameter: 0.1, height: 1.6, tessellation: 6 }, sx * 1.08, 1.85, -0.25, '#FFFFFF');
        for (let k = 0; k < 4; k++) box(s, 0.62, 0.12, 1.5, -0.93 + k * 0.62, 2.62, 0.05, k % 2 ? '#FFF4E6' : col, 0);
        box(s, 2.5, 0.08, 1.55, 0, 2.55, 0.05, col);
        for (let k = 0; k < 4; k++) bulb(s, -0.9 + k * 0.6, 2.42, 0.78);
        obs(x, z, 1.35);
      }
    }

    // ── 관람차 언덕 아래: 라이트 레볼루션(회전그네) — 장식으로 돈다
    {
      const f = F(L.swing[0], L.swing[1], 0);
      cyl(f, { diameter: 0.5, height: 6.0 }, 0, 3.0, 0, PAL.leg);
      cyl(f, { diameter: 2.2, height: 0.4 }, 0, 0.2, 0, PAL.stoneDark);
      const node = new B.TransformNode('swing', scene); node.position.set(L.swing[0], f.y0 + 6.0, L.swing[1]);
      const sp = [];
      const canopy = MB.CreateCylinder('sw-canopy', { diameterTop: 0.4, diameterBottom: 7.2, height: 1.4, tessellation: 16 }, scene); canopy.position.y = 0.5; sp.push(paint(canopy, '#7FB2E6'));
      const rim = MB.CreateCylinder('sw-rim', { diameter: 7.3, height: 0.3, tessellation: 16 }, scene); rim.position.y = -0.25; sp.push(paint(rim, '#FFF4E6'));
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * TAU, cx = Math.cos(a) * 3.3, cz = Math.sin(a) * 3.3;
        const rope = MB.CreateCylinder('sw-rope', { diameter: 0.05, height: 3.0, tessellation: 4 }, scene); rope.position.set(cx * 1.08, -1.8, cz * 1.08); rope.rotation.z = 0; sp.push(paint(rope, '#EDE3D2'));
        const seat = MB.CreateBox('sw-seat', { width: 0.55, height: 0.12, depth: 0.5 }, scene); seat.position.set(cx * 1.16, -3.3, cz * 1.16); seat.rotation.y = -a; sp.push(paint(seat, PAL.gondola[k % PAL.gondola.length]));
      }
      const top = merge(sp, 'swing-top', I.mats.vc || (I.mats.vc = mat(scene, 'place-vc', '#FFFFFF', { spec: 0.05 })), node);
      top.isPickable = false; I.sg.addShadowCaster(top);
      node.rotation.x = 0.0;
      PL.swing = node; obs(L.swing[0], L.swing[1], 4.2);
    }

    // ── 스카이 크루즈: 중앙 광장 정류장 → 관람차 언덕 꼭대기 (곤돌라 두 대가 천천히 오간다)
    {
      const hs = wheelLocal(11, -5);
      const ends = [[L.cruise[0], L.cruise[1]], hs];
      const tops = [];
      ends.forEach(([x, z], k) => {
        const f = F(x, z, yawOf(ends[1 - k][0] - x, ends[1 - k][1] - z));
        cyl(f, { diameter: 3.4, height: 0.45, tessellation: 16 }, 0, 0.22, 0, PAL.stone);
        for (const sx of [-1, 1]) cyl(f, { diameterTop: 0.34, diameterBottom: 0.5, height: 8.6, tessellation: 8 }, sx * 1.1, 4.3, 0, PAL.leg);
        box(f, 3.0, 0.4, 1.2, 0, 8.6, 0, PAL.hub);
        cyl(f, { diameterTop: 0.2, diameterBottom: 3.6, height: 0.9, tessellation: 16 }, 0, 3.2, 0.8, '#7FB2E6');
        cyl(f, { diameter: 0.18, height: 2.8, tessellation: 6 }, 0, 1.6, 0.8, '#FFFFFF');
        bulb(f, -1.1, 8.95, 0); bulb(f, 1.1, 8.95, 0);
        tops.push(new V3(x, f.y0 + 8.4, z));
        obs(x, z, 1.9);
      });
      const A = tops[0], Bp = tops[1];
      const dir = Bp.subtract(A); const side = new V3(dir.z, 0, -dir.x).normalize();
      PL.cruise = { A, B: Bp, side, sag: 1.1, lines: [] };
      const cables = [];
      for (const s of [-0.75, 0.75]) {
        const path = [];
        for (let k = 0; k <= 24; k++) { const u = k / 24; const p = V3.Lerp(A, Bp, u).addInPlace(side.scale(s)); p.y -= 4 * u * (1 - u) * 1.1; path.push(p); }
        cables.push(MB.CreateTube('cable', { path, radius: 0.045, tessellation: 4 }, scene));
      }
      const cm = merge(cables, 'cruise-cables', mat(scene, 'cable', '#3A3F55', { spec: 0.2 })); stat(cm);
      // 곤돌라 두 대 = thin instance 두 개(그리기 한 번)
      const gp = [];
      const body = MB.CreateBox('cg', { width: 1.5, height: 1.15, depth: 1.5 }, scene); body.position.y = -1.75; gp.push(paint(body, '#FFFFFF'));
      const band = MB.CreateBox('cgw', { width: 1.54, height: 0.42, depth: 1.54 }, scene); band.position.y = -1.6; gp.push(paint(band, '#3B4466'));
      const roof = MB.CreateCylinder('cgr', { diameterTop: 0.5, diameterBottom: 1.9, height: 0.36, tessellation: 4 }, scene); roof.position.y = -1.02; roof.rotation.y = Math.PI / 4; gp.push(paint(roof, '#FFFFFF'));
      const rod = MB.CreateCylinder('cgh', { diameter: 0.09, height: 0.9, tessellation: 5 }, scene); rod.position.y = -0.45; gp.push(paint(rod, '#8E94A8'));
      const g = merge(gp, 'cruise-gondola', I.mats.vc || (I.mats.vc = mat(scene, 'place-vc', '#FFFFFF', { spec: 0.05 })));
      g.isPickable = false; g.alwaysSelectAsActiveMesh = true;
      PL.cruise.buf = new Float32Array(2 * 16);
      const gc = new Float32Array(8); [hex(PAL.gondola[1]), hex(PAL.gondola[2])].forEach((c, k) => gc.set([c.r, c.g, c.b, 1], k * 4));
      g.thinInstanceSetBuffer('matrix', PL.cruise.buf, 16, false); g.thinInstanceSetBuffer('color', gc, 4, true);
      PL.cruise.mesh = g;
      I.sg.addShadowCaster(g);
    }

    // ── 그랜드 스테이지 (중앙 광장 서쪽): 원형 객석 + LED 월 + 조명 트러스
    {
      const yaw = yawOf(L.plaza[0] - L.stage[0], L.plaza[1] - L.stage[1]);
      const f = F(L.stage[0], L.stage[1], yaw);
      box(f, 7.2, 0.7, 4.2, 0, 0.35, -1.5, '#3B3F6B');
      box(f, 7.4, 0.12, 4.4, 0, 0.72, -1.5, PAL.cream);
      box(f, 7.0, 4.0, 0.35, 0, 2.7, -3.6, '#6B7194');
      for (let k = 0; k < 4; k++) box(f, 6.6, 0.12, 0.05, 0, 1.2 + k * 0.95, -3.8, '#8E94B4');   // 뒷면 가로 줄(정문 쪽에서 보이는 면)
      for (const sx of [-1, 1]) {
        box(f, 0.32, 6.4, 0.32, sx * 3.95, 3.2, -3.0, '#9AA3BC');
        box(f, 1.0, 2.0, 0.9, sx * 4.6, 1.0, -2.2, '#2A2E45');
        cyl(f, { diameter: 0.6, height: 0.06, tessellation: 12 }, sx * 4.6, 1.4, -1.74, '#5B6280', 0).rotation.x = HALF;
      }
      box(f, 8.4, 0.32, 0.32, 0, 6.3, -3.0, '#9AA3BC');
      for (let k = 0; k < 7; k++) bulb(f, -3.0 + k, 6.05, -2.75);
      const ledTex = textTex(scene, 'stage-led', 512, 272, (c, w, h) => {
        const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2B2F7A'); gr.addColorStop(0.5, '#7A3E8E'); gr.addColorStop(1, '#E0745E');
        c.fillStyle = gr; c.fillRect(0, 0, w, h);
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3;
        for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(0, 150 + k * 16); c.bezierCurveTo(w * 0.3, 110 + k * 16, w * 0.6, 200 + k * 16, w, 140 + k * 16); c.stroke(); }
        c.font = `64px ${FONT_DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#FFF4E6';
        c.fillText('DOROLAND LIVE', w / 2, 86);
        c.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
      });
      const lm = new B.StandardMaterial('stage-led', scene); lm.diffuseColor = C3.Black(); lm.specularColor = C3.Black(); lm.emissiveTexture = ledTex; lm.disableLighting = true;
      const led = MB.CreatePlane('stage-led', { width: 6.4, height: 3.4 }, scene);
      led.position.set(f.x(0, -3.4), f.y0 + 2.75, f.z(0, -3.4)); led.rotation.y = yaw + Math.PI; led.material = lm; stat(led); markGlow(led, 0.45);
      // 객석 다섯 줄(계단식), 가운데 통로
      for (let row = 0; row < 5; row++) {
        const rr = 5.2 + row * 0.78, hh = 0.3 * (row + 1);
        const col = row % 2 ? '#E2D2B8' : '#D2BC98';
        for (let k = -6; k <= 6; k++) {
          if (k === 0) continue;
          const a = k * 0.155 + Math.sign(k) * 0.02, w = rr * 0.155 - 0.04;
          box(f, w, hh, 0.78, Math.sin(a) * rr, hh / 2, Math.cos(a) * rr, col, a);
        }
      }
      obs(f.x(0, -1.6), f.z(0, -1.6), 3.9);
      for (const k of [-1, 1]) for (const a of [0.45, 0.85]) obs(f.x(Math.sin(k * a) * 6.8, Math.cos(k * a) * 6.8), f.z(Math.sin(k * a) * 6.8, Math.cos(k * a) * 6.8), 2.2);
      PL.stageFront = [f.x(0, 3.4), f.z(0, 3.4)];
    }

    // ── 운전면허 시험장 (사파리 남쪽): 흙길 코스 · 동물 횡단 STOP · 결승 깃발 · 도로 카 · 사파리 점검대
    {
      const [cx, cz] = L.drive, RX = 6.8, RZ = 4.3;
      const loop = [];
      for (let k = 0; k <= 72; k++) { const a = k / 72 * TAU; loop.push(new V3(cx + Math.cos(a) * RX, 0, cz + Math.sin(a) * RZ)); }
      const dirt = ribbonStrip(scene, loop, 2.3, 0.05, 2.4, 'drive-course');
      parts.push(paint(dirt, '#C7A274'));
      const f = F(cx, cz, 0);
      // 동물 횡단 줄무늬(북쪽 곧은 길) + STOP 표지
      for (let k = 0; k < 5; k++) box(f, 0.36, 0.03, 2.1, -1.2 + k * 0.6, 0.075, RZ, '#F5EEE3');
      cyl(f, { diameter: 0.12, height: 2.0, tessellation: 6 }, -2.4, 1.0, RZ + 1.6, '#D8DCE6');
      cyl(f, { diameter: 1.08, height: 0.06, tessellation: 8 }, -2.4, 2.25, RZ + 1.6, '#FFFFFF').rotation.x = HALF;
      cyl(f, { diameter: 0.96, height: 0.1, tessellation: 8 }, -2.4, 2.25, RZ + 1.6, '#D9483B').rotation.x = HALF;
      // 결승선(체크무늬) + 깃발
      for (let k = 0; k < 6; k++) for (let j = 0; j < 2; j++) box(f, 0.38, 0.03, 0.38, RX - 0.95 + k * 0.38, 0.08, -0.19 + j * 0.38, (k + j) % 2 ? '#222838' : '#FFFFFF');
      cyl(f, { diameter: 0.1, height: 2.4, tessellation: 6 }, RX + 1.5, 1.2, 0, '#D8DCE6');
      for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) box(f, 0.02, 0.26, 0.26, RX + 1.5, 2.3 - j * 0.26, 0.15 + k * 0.26, (k + j) % 2 ? '#222838' : '#FFFFFF');
      // 주차 구역 선
      for (let k = 0; k < 3; k++) box(f, 0.08, 0.03, 1.8, -1.0 + k * 1.2, 0.07, 0, '#F5EEE3');
      I.obstacles.push({ x: cx, z: cz, rx: RX + 1.4, rz: RZ + 1.4 });      // 코스 안에 나무가 서지 않게(걷는 길은 둘레로)
      obs(f.x(-2.4, RZ + 1.6), f.z(-2.4, RZ + 1.6), 0.4);
      // 도로 카(호랑이 무늬, 위에 카메라) — 사파리 1단계부터 코스를 돈다
      const cp = [];
      const add = (m, col) => { cp.push(paint(m, col)); return m; };
      add(MB.CreateBox('dc', { width: 1.25, height: 0.5, depth: 2.0 }, scene), '#F2A33A').position.y = 0.55;
      const cab = add(MB.CreateBox('dcc', { width: 1.15, height: 0.45, depth: 0.95 }, scene), '#F7C26B'); cab.position.set(0, 1.02, -0.15);
      for (let k = 0; k < 3; k++) { const st = add(MB.CreateBox('dcs', { width: 1.28, height: 0.52, depth: 0.12 }, scene), '#2A2430'); st.position.set(0, 0.56, -0.6 + k * 0.5); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const wv = add(MB.CreateCylinder('dcw', { diameter: 0.52, height: 0.24, tessellation: 12 }, scene), '#2A2430'); wv.rotation.z = HALF; wv.position.set(sx * 0.62, 0.28, sz * 0.66); }
      const cam = add(MB.CreateBox('dcam', { width: 0.3, height: 0.24, depth: 0.34 }, scene), '#3B4466'); cam.position.set(0, 1.38, 0.05);
      const lens = add(MB.CreateCylinder('dcl', { diameter: 0.16, height: 0.12, tessellation: 10 }, scene), '#9FD2F2'); lens.rotation.x = HALF; lens.position.set(0, 1.38, 0.26);
      const carNode = new B.TransformNode('drive-car', scene);
      const car = merge(cp, 'drive-car', I.mats.vc || (I.mats.vc = mat(scene, 'place-vc', '#FFFFFF', { spec: 0.05 })), carNode);
      car.isPickable = false; I.sg.addShadowCaster(car);
      PL.car = { node: carNode, u: 0, cx, cz, RX, RZ, run: false };
      placeCar(PL.car);
      // 사파리 점검대 (회로석·코드석) — 5절 이름 규칙 그대로: safari-seat-circuit / safari-seat-code
      const dx = 0.55, dz = 0.835;
      PL.console = buildConsole(I, 'safari', cx + RX + 0.9, cz + RZ + 2.4, dx, dz);
    }

    // ── 항구 (남서쪽 만): 부두 + 배 한 척 + 정비 창고
    {
      const out = new V3(L.harbor[0], 0, L.harbor[1]).normalize();
      const yaw = yawOf(out.x, out.z);
      const base = [L.harbor[0] - out.x * 3.5, L.harbor[1] - out.z * 3.5];
      const f = F(base[0], base[1], yaw, 0);
      box(f, 2.8, 0.3, 15, 0, 0.2, 7.0, '#A27A52');
      for (let k = 0; k < 7; k++) for (const sx of [-1, 1]) cyl(f, { diameter: 0.3, height: 2.2, tessellation: 6 }, sx * 1.25, -0.6, 1.5 + k * 2.2, '#7A5A3C');
      for (let k = 0; k < 8; k++) box(f, 2.8, 0.04, 0.08, 0, 0.37, 0.6 + k * 1.8, '#8A6440');
      bulb(f, -1.25, 1.35, 14.2); cyl(f, { diameter: 0.12, height: 1.0, tessellation: 6 }, -1.25, 0.85, 14.2, '#3A3F55');
      const wf = F(f.x(-6.5, 1.5), f.z(-6.5, 1.5), yaw);
      box(wf, 5.0, 3.0, 4.0, 0, 1.5, 0, '#A9B8C9'); prism(wf, 5.4, 1.5, 4.3, 0, 3.0, 0, '#D9706A');
      box(wf, 2.0, 2.2, 0.08, 0, 1.1, 2.02, '#5D6B80');
      obs(wf.x(0, 0), wf.z(0, 0), 2.9);
      // 배(살짝 흔들린다)
      const bp = [];
      const hull = MB.CreateBox('bh', { width: 2.2, height: 0.9, depth: 4.6 }, scene); hull.position.y = 0.1; bp.push(paint(hull, '#F5EEE3'));
      const bow = MB.CreateCylinder('bb', { diameter: 2.2, height: 0.9, tessellation: 3 }, scene); bow.rotation.y = HALF; bow.scaling.set(1, 1, 1); bow.position.set(0, 0.1, 2.6); bp.push(paint(bow, '#F5EEE3'));
      const stripe = MB.CreateBox('bs', { width: 2.24, height: 0.2, depth: 4.64 }, scene); stripe.position.y = 0.25; bp.push(paint(stripe, '#E0574F'));
      const cabin = MB.CreateBox('bc', { width: 1.4, height: 0.9, depth: 1.5 }, scene); cabin.position.set(0, 1.0, -0.6); bp.push(paint(cabin, '#9FD2F2'));
      const mast = MB.CreateCylinder('bm', { diameter: 0.1, height: 2.6, tessellation: 5 }, scene); mast.position.set(0, 2.2, 0.6); bp.push(paint(mast, '#8A6440'));
      const flag = MB.CreateBox('bf', { width: 0.04, height: 0.4, depth: 0.7 }, scene); flag.position.set(0, 3.2, 0.95); bp.push(paint(flag, PAL.bulb));
      const boatNode = new B.TransformNode('boat', scene);
      boatNode.position.set(f.x(3.0, 9.5), -0.3, f.z(3.0, 9.5)); boatNode.rotation.y = yaw;
      const boat = merge(bp, 'boat', I.mats.vc || (I.mats.vc = mat(scene, 'place-vc', '#FFFFFF', { spec: 0.05 })), boatNode); boat.isPickable = false;
      PL.boat = boatNode;
      PL.harborWp = [f.x(0, -1.5), f.z(0, -1.5)];
    }

    // ── 등대 (동쪽 곶): 빨강·하양 탑 + 해 질 녘 빛줄기 회전
    {
      const [x, z] = L.lighthouse; const f = F(x, z, 0, Math.max(-0.25, gy(x, z)));
      cyl(f, { diameter: 5.2, height: 1.0, tessellation: 9 }, 0, 0.3, 0, '#B8AA95');
      const segs = 5, H = 11;
      for (let k = 0; k < segs; k++) {
        const d0 = 3.0 - k / segs * 1.1, d1 = 3.0 - (k + 1) / segs * 1.1;
        cyl(f, { diameterBottom: d0, diameterTop: d1, height: H / segs, tessellation: 16 }, 0, 0.8 + (k + 0.5) * H / segs, 0, k % 2 ? '#F5EEE3' : '#D9483B');
      }
      cyl(f, { diameter: 2.9, height: 0.25, tessellation: 16 }, 0, 0.8 + H, 0, '#3A3F55');
      cyl(f, { diameter: 2.0, height: 0.6, tessellation: 16 }, 0, 0.8 + H + 1.55, 0, '#3A3F55');
      cyl(f, { diameterTop: 0.1, diameterBottom: 2.3, height: 1.3, tessellation: 16 }, 0, 0.8 + H + 2.5, 0, '#D9483B');
      const lamp = MB.CreateCylinder('lh-lamp', { diameter: 1.5, height: 1.2, tessellation: 16 }, scene);
      lamp.position.set(x, f.y0 + 0.8 + H + 0.75, z); lamp.material = glowMat(scene, 'lh-lamp', '#FFE3A0', 1.1); stat(lamp); markGlow(lamp, 0.9);
      const beamNode = new B.TransformNode('lh-beam', scene); beamNode.position.set(x, f.y0 + 0.8 + H + 0.75, z);
      const bm = glowMat(scene, 'lh-beam', '#FFE6A8', 0.55); bm.alpha = 0.13; bm.alphaMode = B.Constants.ALPHA_ADD; bm.disableDepthWrite = true; bm.backFaceCulling = false;
      const cones = [1, -1].map(s => { const c = MB.CreateCylinder('lhb', { diameterTop: 7, diameterBottom: 0.5, height: 34, tessellation: 12, cap: B.Mesh.NO_CAP }, scene); c.rotation.z = -s * HALF; c.position.x = s * 17; return c; });
      const beam = merge(cones, 'lh-beam', bm, beamNode); beam.isPickable = false; beam.applyFog = false;
      I.glow.addExcludedMesh(beam);
      PL.lhBeam = beamNode;
      obs(x, z, 2.6);
    }

    // ── 미러 레이크 (호수 공원): 물 + 돌 테두리 + 아치 다리 + 정자 섬
    {
      const [x, z] = L.lake, RX = 8.4, RZ = 6.0;
      const water = MB.CreateDisc('lake', { radius: 1, tessellation: 48 }, scene);
      water.rotation.x = HALF; water.scaling.set(RX, RZ, 1); water.position.set(x, 0.07, z);
      const wm = waterMat(scene, 'lake', { deep: '#2E6E78', shallow: '#5FA7A2', haze: '#D9967F', scale: 0.5, sparkle: 0.6 });
      water.material = wm; stat(water); I.waterMats.push(wm); I.glow.addExcludedMesh(water);
      const rimPath = []; for (let k = 0; k <= 64; k++) { const a = k / 64 * TAU; rimPath.push(new V3(x + Math.cos(a) * (RX + 0.1), 0.1, z + Math.sin(a) * (RZ + 0.1))); }
      parts.push(paint(MB.CreateTube('lake-rim', { path: rimPath, radius: 0.22, tessellation: 6 }, scene), PAL.stone));
      // 정자 섬
      const ix = x + 3.0, iz = z + 1.3;
      const isl = MB.CreateCylinder('islet', { diameterTop: 3.6, diameterBottom: 4.0, height: 0.4, tessellation: 20 }, scene); isl.position.set(ix, 0.12, iz); parts.push(paint(isl, '#8FAE60'));
      const pf = F(ix, iz, 0, 0.32);
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; cyl(pf, { diameter: 0.14, height: 1.9, tessellation: 6 }, Math.cos(a) * 1.15, 0.95, Math.sin(a) * 1.15, PAL.cream); }
      cyl(pf, { diameterTop: 0.15, diameterBottom: 3.2, height: 1.1, tessellation: 6 }, 0, 2.4, 0, '#D9706A');
      cyl(pf, { diameter: 2.6, height: 0.12, tessellation: 6 }, 0, 0.06, 0, PAL.stone);
      // 아치 다리 (서쪽 물가 → 정자 섬)
      const sx0 = x - RX + 0.3, sz0 = z + 0.6, ex = ix - 1.7, ez = iz;
      const by = yawOf(ex - sx0, ez - sz0), bl = Math.hypot(ex - sx0, ez - sz0);
      const bf = F(sx0, sz0, by, 0);
      const N = 12;
      for (let k = 0; k < N; k++) {
        const u = (k + 0.5) / N, h = Math.sin(u * Math.PI) * 1.3;
        const plank = box(bf, 1.5, 0.16, bl / N + 0.03, 0, 0.12 + h, u * bl, '#C9935A');
        plank.rotation.x = -Math.cos(u * Math.PI) * 0.42;
      }
      for (const s of [-0.72, 0.72]) {
        const rail = [];
        for (let k = 0; k <= 16; k++) { const u = k / 16; rail.push(new V3(bf.x(s, u * bl), 0.95 + Math.sin(u * Math.PI) * 1.3, bf.z(s, u * bl))); }
        parts.push(paint(MB.CreateTube('lake-rail', { path: rail, radius: 0.06, tessellation: 5 }, scene), PAL.cream));
      }
      // 백조 보트
      const sw = F(x - 2.2, z - 2.6, 0.8, 0.05);
      ball(sw, 1.0, 0, 0.3, 0, '#FFFFFF', 0.55); const neck = cyl(sw, { diameterTop: 0.14, diameterBottom: 0.22, height: 0.8, tessellation: 6 }, 0, 0.7, 0.38, '#FFFFFF'); neck.rotation.x = -0.25;
      ball(sw, 0.28, 0, 1.08, 0.45, '#FFFFFF'); ball(sw, 0.12, 0, 1.06, 0.62, '#F2A33A');
      I.obstacles.push({ x, z, rx: RX + 0.6, rz: RZ + 0.6 });
      PL.lakeWp = [x - RX - 1.6, z - 1.2];
    }

    // ── 하모니 파운틴 (하모니아 북쪽): 3단 분수 + 황동 톱니. 물줄기 열둘은 하모니아 2단계부터
    {
      const [x, z] = L.hfount; const f = F(x, z, 0, 0);
      cyl(f, { diameter: 5.0, height: 0.55, tessellation: 24 }, 0, 0.27, 0, PAL.stone);
      cyl(f, { diameter: 0.7, height: 1.6, tessellation: 12 }, 0, 0.8, 0, PAL.stoneDark);
      cyl(f, { diameterTop: 2.7, diameterBottom: 2.0, height: 0.3, tessellation: 20 }, 0, 1.55, 0, PAL.stone);
      cyl(f, { diameter: 0.4, height: 0.9, tessellation: 10 }, 0, 2.0, 0, PAL.stoneDark);
      cyl(f, { diameterTop: 1.3, diameterBottom: 0.9, height: 0.22, tessellation: 16 }, 0, 2.5, 0, PAL.stone);
      const water = MB.CreateDisc('hf-water', { radius: 2.3, tessellation: 32 }, scene); water.rotation.x = HALF; water.position.set(x, 0.6, z);
      const wm = waterMat(scene, 'hf-water', { deep: '#3E8A8C', shallow: '#7FC7C0', scale: 1.4, sparkle: 0.5 });
      water.material = wm; stat(water); I.waterMats.push(wm); I.glow.addExcludedMesh(water);
      const gear = merge(makeGear(scene, 0.42, 10, 0.14), 'hf-gear', mat(scene, 'hf-gear', PAL.gold, { spec: 0.5, power: 60 })); gear.position.set(x, 2.85, z); gear.isPickable = false;
      PL.hfGear = gear;
      const jet = MB.CreateCylinder('hf-jet', { diameterTop: 0.05, diameterBottom: 0.16, height: 1.0, tessellation: 6 }, scene);
      jet.position.y = 0.5; jet.bakeCurrentTransformIntoVertices();          // 밑동이 0 — 위로만 늘어난다
      const jm = glowMat(scene, 'hf-jet', '#CFF4FF', 0.55); jm.alpha = 0.78; jet.material = jm; jet.isPickable = false; jet.alwaysSelectAsActiveMesh = true;
      markGlow(jet, 0.4);
      PL.jets = { mesh: jet, buf: new Float32Array(12 * 16), x, z, on: false };
      jet.thinInstanceSetBuffer('matrix', PL.jets.buf, 16, false);
      jet.setEnabled(false);
      obs(x, z, 2.7);
    }

    // ── 서커스 천막 전구 줄 (하모니아 3단계부터)
    {
      const [x, z] = L.tent; const pts = [];
      for (let s = 0; s < 10; s++) {
        const a = s / 10 * TAU;
        for (let k = 1; k <= 6; k++) { const u = k / 7; const r = lerp(0.3, 5.85, u); pts.push([x + Math.cos(a) * r, lerp(7.85, 3.22, u) + 0.08, z + Math.sin(a) * r]); }
      }
      for (let k = 0; k < 30; k++) { const a = k / 30 * TAU; pts.push([x + Math.cos(a) * 5.95, 3.12 - Math.abs(Math.sin(a * 5)) * 0.25, z + Math.sin(a) * 5.95]); }
      const tb = MB.CreateSphere('tent-garland', { diameter: 0.2, segments: 6 }, scene);
      tb.material = glowMat(scene, 'tent-garland', PAL.bulb, 1.2); tb.isPickable = false;
      const buf = new Float32Array(pts.length * 16); pts.forEach((p, k) => composeTo(buf, k, 1, 1, 1, 0, 0, 0, p[0], p[1], p[2]));
      setThin(tb, buf); tb.freezeWorldMatrix(); markGlow(tb); tb.setEnabled(false);
      PL.tentBulbs = tb;
    }

    // ── 관리동·정비동 (롤러코스터 옆)
    {
      const f = F(L.shop[0], L.shop[1], yawOf(L.coaster[0] - L.shop[0], L.coaster[1] - L.shop[1]));
      box(f, 6.0, 3.6, 5.0, 0, 1.8, 0, '#A9B8C9'); prism(f, 6.4, 1.6, 5.4, 0, 3.6, 0, '#5B8DEF');
      box(f, 3.0, 2.6, 0.08, 0, 1.3, 2.52, '#3B4466');
      for (let k = 0; k < 5; k++) box(f, 2.9, 0.06, 0.1, 0, 0.4 + k * 0.5, 2.58, '#5D6B80');
      box(f, 2.6, 0.5, 0.1, 0, 3.2, 2.55, PAL.cream);
      const g2 = F(f.x(4.2, 1.0), f.z(4.2, 1.0), f.yaw);
      box(g2, 2.4, 2.4, 2.6, 0, 1.2, 0, '#C9D3DF'); prism(g2, 2.6, 0.9, 2.8, 0, 2.4, 0, '#5B8DEF');
      for (let k = 0; k < 3; k++) cyl(f, { diameter: 0.7, height: 0.9, tessellation: 10 }, -3.6, 0.45, -1.4 + k * 0.85, k % 2 ? '#E0574F' : '#FFD98C');
      obs(L.shop[0], L.shop[1], 3.6); obs(g2.x(0, 0), g2.z(0, 0), 1.8);
    }

    // ── 직원 숙소 (북동쪽 숲)
    {
      const homes = [[L.dorm[0] - 3, L.dorm[1] - 1.2, 0.3], [L.dorm[0] + 2.6, L.dorm[1] + 1.8, -0.2], [L.dorm[0] + 5.2, L.dorm[1] - 3.2, 0.6]];
      for (const [x, z, a] of homes) {
        const f = F(x, z, yawOf(-x, -z) + a);
        box(f, 3.2, 2.6, 3.0, 0, 1.0, 0, '#F1E4CC'); prism(f, 3.8, 1.5, 3.5, 0, 2.3, 0, '#B8693F');
        box(f, 0.9, 1.5, 0.08, 0.6, 0.75, 1.52, '#8A6440');
        box(f, 0.7, 0.6, 0.08, -0.8, 1.4, 1.52, '#FFD98C');
        bulb(f, 0.6, 1.75, 1.75);
        obs(x, z, 2.3);
      }
    }

    // ── 팬텀 하우스 (북쪽 숲 입구): 멀리 보이는 낡은 저택 실루엣, 창이 가끔 깜빡
    {
      const f = F(L.phantom[0], L.phantom[1], yawOf(-L.phantom[0], -L.phantom[1]));
      const dark = '#43395A', roofC = '#2E2840';
      box(f, 6.4, 4.4, 4.6, 0, 2.0, 0, dark); prism(f, 6.8, 2.2, 5.0, 0, 4.2, 0, roofC);
      box(f, 2.0, 7.6, 2.0, 3.6, 3.6, 0.4, dark); cyl(f, { diameterTop: 0.05, diameterBottom: 2.6, height: 2.8, tessellation: 4 }, 3.6, 8.8, 0.4, roofC, Math.PI / 4);
      box(f, 1.5, 5.4, 1.5, -3.4, 2.6, -0.6, dark); cyl(f, { diameterTop: 0.05, diameterBottom: 2.0, height: 2.2, tessellation: 4 }, -3.4, 6.4, -0.6, roofC, Math.PI / 4);
      for (let k = 0; k < 5; k++) box(f, 0.12, 1.3, 0.12, -4.5 + k * 2.2, 0.65, 4.4, '#2E2840');
      box(f, 9.6, 0.1, 0.1, -0.1, 1.15, 4.4, '#2E2840');
      const wins = [];
      for (const [lx, ly, lz] of [[-1.5, 2.6, 2.33], [1.5, 2.6, 2.33], [0, 1.2, 2.33], [3.6, 5.6, 1.43]]) { const p = MB.CreatePlane('ph-win', { width: 0.7, height: 0.9 }, scene); p.position.set(f.x(lx, lz), f.y0 + ly, f.z(lx, lz)); p.rotation.y = f.yaw + Math.PI; wins.push(p); }
      const wm = glowMat(scene, 'ph-win', '#B8F0C8', 0.5);
      const w = merge(wins, 'phantom-windows', wm); stat(w); markGlow(w, 0.6);
      PL.phWin = wm;
      obs(L.phantom[0], L.phantom[1], 5.0);
    }

    // ── 포레스트 캠프 (호수 공원 남쪽): 벨 텐트 셋 + 화덕 + 전구 줄
    {
      const f = F(L.camp[0], L.camp[1], yawOf(-L.camp[0], -L.camp[1]));
      const tents = [[-3.2, 0.5], [0.4, 2.6], [3.4, 0.2]];
      for (const [lx, lz] of tents) {
        cyl(f, { diameterTop: 0.12, diameterBottom: 3.0, height: 2.6, tessellation: 10 }, lx, 1.3, lz, '#F3E6CF');
        cyl(f, { diameter: 0.08, height: 0.6, tessellation: 5 }, lx, 2.85, lz, '#8A6440');
        obs(f.x(lx, lz), f.z(lx, lz), 1.7);
      }
      cyl(f, { diameter: 1.2, height: 0.3, tessellation: 9 }, 0, 0.15, -1.6, '#9C8B6C');
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4; box(f, 0.9, 0.35, 0.35, Math.cos(a) * 1.7, 0.18, -1.6 + Math.sin(a) * 1.7, '#8A6440', -a); }
      for (const [lx, lz] of [[-4.6, -2.6], [4.6, -2.6]]) cyl(f, { diameter: 0.14, height: 2.6, tessellation: 6 }, lx, 1.3, lz, '#8A6440');
      for (let k = 0; k <= 10; k++) { const u = k / 10; bulb(f, lerp(-4.6, 4.6, u), 2.5 - Math.sin(u * Math.PI) * 0.5, -2.6); }
      const fire = MB.CreateSphere('camp-fire', { diameter: 0.5, segments: 6 }, scene); fire.position.set(f.x(0, -1.6), f.y0 + 0.4, f.z(0, -1.6)); fire.scaling.y = 1.4;
      fire.material = glowMat(scene, 'camp-fire', '#FF9A4A', 1.2); stat(fire); markGlow(fire, 0.8);
      obs(f.x(0, -1.6), f.z(0, -1.6), 1.2);
    }

    // 합치기: 움직이지 않는 것 = 메시 하나, 장식 전구 = thin instance 하나
    const vcMat = I.mats.vc || (I.mats.vc = mat(scene, 'place-vc', '#FFFFFF', { spec: 0.05 }));
    const all = merge(parts, 'places-static', vcMat);
    all.receiveShadows = true; stat(all); I.sg.addShadowCaster(all);
    const db = MB.CreateSphere('places-bulbs', { diameter: 0.24, segments: 6 }, scene);
    db.material = glowMat(scene, 'places-bulbs', PAL.bulb, 1.1); db.isPickable = false;
    const dbuf = new Float32Array(bulbs.length * 16); bulbs.forEach((p, k) => composeTo(dbuf, k, 1, 1, 1, 0, 0, 0, p[0], p[1], p[2]));
    setThin(db, dbuf); db.freezeWorldMatrix(); markGlow(db);
    PL.bulbs = db;
    I.PL = PL;
    return PL;
  }
  function placeCar(car) {
    const a = car.u * TAU;
    const x = car.cx + Math.cos(a) * car.RX, z = car.cz + Math.sin(a) * car.RZ;
    const tx = -Math.sin(a) * car.RX, tz = Math.cos(a) * car.RZ;
    car.node.position.set(x, 0.02, z); car.node.rotation.y = yawOf(tx, tz);
  }
  const _cg = new V3();
  function updatePlaces(ctl, dt, t) {
    const PL = ctl.PL; if (!PL) return;
    const k = dt / 1000;
    if (PL.lhBeam) PL.lhBeam.rotation.y += k * 0.55;
    if (PL.swing) PL.swing.rotation.y += k * 0.5;
    if (PL.boat) { PL.boat.rotation.z = Math.sin(t * 0.8) * 0.035; PL.boat.rotation.x = Math.sin(t * 0.6 + 1) * 0.02; PL.boat.position.y = -0.3 + Math.sin(t * 0.9) * 0.05; }
    if (PL.hfGear) PL.hfGear.rotation.y += k * 0.4;
    if (PL.phWin) { const f = (Math.sin(t * 2.3) + Math.sin(t * 5.1 + 1) > 1.5) ? 0.15 : 0.55; PL.phWin.emissiveColor.set(0.72 * f, 0.94 * f, 0.78 * f); }
    // 스카이 크루즈 곤돌라 — 한 대가 올라가면 한 대는 내려온다
    const C = PL.cruise;
    if (C) {
      for (let j = 0; j < 2; j++) {
        const u0 = 0.5 + 0.45 * Math.sin(t * 0.06 + (j ? Math.PI : 0));
        V3.LerpToRef(C.A, C.B, u0, _cg); _cg.addInPlace(C.side.scale(j ? 0.75 : -0.75)); _cg.y -= 4 * u0 * (1 - u0) * C.sag;
        composeTo(C.buf, j, 1, 1, 1, 0, yawOf(C.B.x - C.A.x, C.B.z - C.A.z), Math.sin(t * 0.9 + j) * 0.03, _cg.x, _cg.y, _cg.z);
      }
      C.mesh.thinInstanceBufferUpdated('matrix');
    }
    // 하모니 파운틴 물줄기
    const J = PL.jets;
    if (J && J.on) {
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU, h = 0.9 + 0.55 * Math.sin(t * 2.6 + i * 0.9) * (i % 2 ? 1 : -1);
        composeTo(J.buf, i, 1, h * 1.3, 1, -Math.sin(a) * 0.34, 0, Math.cos(a) * 0.34, J.x + Math.cos(a) * 2.0, 0.6, J.z + Math.sin(a) * 2.0);
      }
      J.mesh.thinInstanceBufferUpdated('matrix');
    }
    // 도로 카
    if (PL.car && PL.car.run) { PL.car.u = (PL.car.u + k * 0.045) % 1; placeCar(PL.car); }
    // 롤러코스터 LED 흐름 · 두 번째 열차
    const Co = ctl.C;
    if (Co && Co.led && Co.led.on) {
      const n = Co.led.count, buf = Co.led.buf;
      for (let j = 0; j < n; j++) {
        const u = ((j / n + t * 0.035) % 1);
        const i = Math.floor(u * Co.n) % Co.n, p = Co.P[i], S = Co.S[i], N = Co.N[i];
        const s = 0.7 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(t * 7 - j * 0.9), 4);
        composeTo(buf, j, s, s, s, 0, 0, 0, p.x + S.x * 0.6 + N.x * 0.08, p.y + S.y * 0.6 + N.y * 0.08, p.z + S.z * 0.6 + N.z * 0.08);
      }
      Co.led.mesh.thinInstanceBufferUpdated('matrix');
    }
    if (Co && Co.cars2 && Co.run) Co.cars2.forEach((node, kk) => coasterPlace(Co, Co.s + Co.total / 2 - kk * 1.75, node, 0.12));
  }
  // 롤러코스터: 2단계 LED 흐름, 3단계 열차 두 편성 (13-3-3)
  function buildCoasterExtras(I) {
    const C = I.C, scene = I.scene;
    const m = MB.CreateSphere('c-led', { diameter: 0.16, segments: 6 }, scene);
    m.material = glowMat(scene, 'c-led', '#9FE6FF', 1.3); m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
    const count = 90;
    C.led = { mesh: m, buf: new Float32Array(count * 16), count, on: false };
    m.thinInstanceSetBuffer('matrix', C.led.buf, 16, false);
    markGlow(m); m.setEnabled(false);
    C.cars2 = C.cars.map((node, k) => {
      const n2 = new B.TransformNode('car2-' + k, scene); n2.rotationQuaternion = new Qn();
      node.getChildMeshes().forEach(ch => { const c = ch.clone('car2-' + k, n2); c.isPickable = false; I.sg.addShadowCaster(c); });
      n2.setEnabled(false);
      return n2;
    });
  }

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
          const qx = p.x + tz * side * 2.25, qz = p.z - tx * side * 2.25;
          return new V3(qx, 0.16 + hillY(qx, qz), qz);
        });
        tubes.push(MB.CreateTube('pl', { path, radius: 0.045, tessellation: 4 }, scene));
      }
    });
    const mesh = merge(tubes, 'path-lights', m); mesh.isPickable = false; mesh.setEnabled(false);
    markGlow(mesh);
    I.pathLight = { mesh, mat: m };
  }

  /* ═════════════════════════════ 9. 아바타 · 오버레이 ═════════════════════════════
     도로버스 마이룸 아바타: 캡슐 몸 + 안테나 + 짧은 팔다리. 이름표·말풍선은 HTML(#world-overlay) */
  function makeAvatar(ctl, id, color) {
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
    return { root, body, arms, feet, mats: [mBody, mDark], phase: Math.random() * 6, walkK: 0, sitK: 0, hopY: 0, jumpY: 0, seed: Math.random() * 10 };
  }
  function disposeAvatar(av) {
    av.root.dispose(false, false);
    av.mats.forEach(m => m.dispose());
  }
  function animAvatar(av, dt, moving, time, rate) {
    const k = 1 - Math.exp(-dt * 0.012);
    av.walkK += ((moving ? 1 : 0) - av.walkK) * k;
    if (moving) av.phase += dt * 0.0115 * (rate || 1);   // rate: 달릴 때 발놀림을 빠르게
    const w = av.walkK, s = Math.sin(av.phase), sit = av.sitK;
    const idle = Math.sin(time * 0.0021 + av.seed) * 0.014 * (1 - w);
    av.body.position.y = (Math.abs(s) * 0.085 * w + idle) * (1 - sit) + sit * 0.46 + av.hopY + av.jumpY;
    av.body.rotation.x = 0.07 * w * (1 - sit);
    av.arms[0].rotation.x = s * 0.75 * w + sit * -0.5;
    av.arms[1].rotation.x = -s * 0.75 * w + sit * -0.5;
    for (let i = 0; i < 2; i++) {
      const f = av.feet[i], sg = i ? -1 : 1;
      f.position.z = 0.03 + sg * s * 0.16 * w + sit * 0.34;
      f.position.y = 0.065 + Math.max(0, sg * s) * 0.07 * w + sit * 0.3 + av.jumpY;   // 점프는 발까지 같이 뜬다(그림자 blob은 땅에)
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
    // 꼭대기 고장 표시 글
    for (const m of OV.marks) {
      const pr = project(ctl, m.pos);
      if (!pr.ok || OV.hideMarks) { m.el.style.display = 'none'; continue; }
      m.el.style.display = '';
      m.el.style.transform = `translate3d(${pr.x.toFixed(1)}px,${pr.y.toFixed(1)}px,0) translate(-50%,-100%)`;
    }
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
  const keys = { up: false, down: false, left: false, right: false, run: false };
  function clearKeys() { keys.up = keys.down = keys.left = keys.right = keys.run = false; }
  const WALK = 6.2, RUN = 1.8;              // 걷기 속도(m/s) · Shift 달리기 배수
  const JUMP = { ms: 520, h: 1.0 };          // Space 점프: 길이 · 최고 높이(보이는 것만 — 충돌·카메라는 그대로)
  function isTyping(e) {
    const t = e.target;
    if (!t || t === document.body) return false;
    const tag = t.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
  }
  function inputActive() {
    return G.ready && G.inputEnabled && (G.active === 'room' || G.active === 'island') && G.cineBusy === 0 && !G.riding;
  }
  // 패널·모달·고치기 판이 떠 있거나, 그 안(또는 시연 메뉴)에 초점이 있으면 Space는 원래대로(버튼 누르기) 둔다
  function uiLayerOpen(t) {
    const m = document.getElementById('modal-root'), s = document.getElementById('screen-root');
    if ((m && m.childElementCount) || (s && s.childElementCount)) return true;
    return !!(t && t.closest && t.closest('#demo-root, #modal-root, #screen-root'));
  }
  function spaceForWorld(e) { return e.code === 'Space' && inputActive() && !uiLayerOpen(e.target); }
  function playerJump() {
    const c = ctlActive(), P = c && c.me;
    if (!P || P.seat || P.jumpT != null) return;   // 앉아 있거나 공중이면 무시(이중 점프 없음)
    P.jumpT = 0;
  }
  function stopJump(P) { if (P) { P.jumpT = null; if (P.av) P.av.jumpY = 0; } }
  function onKeyDown(e) {
    if (!G.ready || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Shift') { keys.run = true; return; }
    if (spaceForWorld(e)) { e.preventDefault(); if (!e.repeat) playerJump(); return; }
    const dir = KEYMAP[e.code];
    if (dir) {
      if (!inputActive()) return;
      keys[dir] = true; keys.run = e.shiftKey;
      if (e.code.indexOf('Arrow') === 0) e.preventDefault();
      moveIntent();
      return;
    }
    if (e.code === 'KeyE' && !e.repeat && inputActive() && HOT.cur) { e.preventDefault(); useHot(HOT.cur); }
  }
  function onKeyUp(e) {
    if (e.key === 'Shift') { keys.run = false; return; }
    if (spaceForWorld(e) && !isTyping(e)) { e.preventDefault(); return; }   // 초점 있는 버튼이 keyup에 눌리는 것도 막는다
    const dir = KEYMAP[e.code]; if (dir) keys[dir] = false;
  }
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
    if (hillY(x, z) > 0.05 && y < groundY(x, z) + 0.9) return true;     // 관람차 언덕 속으로 들어가지 않게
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
    P.y = ctl.name === 'island' ? Math.max(groundY(P.x, P.z), -0.2) : 0;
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
    for (let gx = -46; gx <= 46; gx += 7) for (let gz = -46; gz <= 46; gz += 7) {
      const r = Math.hypot(gx, gz);
      if (r > islandR(Math.atan2(gz, gx)) - 7) continue;
      if (insideAny(obs, gx, gz, 1.0)) continue;
      nodes.push({ id: null, x: gx, z: gz });
    }
    nodes.forEach(n => { n.adj = []; });
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j], d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d > 16) continue;
      if (segClear(obs, a.x, a.z, b.x, b.z, 0.6)) { a.adj.push([j, d]); b.adj.push([i, d]); }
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
    for (let i = 0; i < n; i++) if (Math.hypot(N[i].x - tx, N[i].z - tz) < 22 && segClear(obs, N[i].x, N[i].z, tx, tz, 0.55)) endAdj[i] = Math.hypot(N[i].x - tx, N[i].z - tz);
    dist[S] = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < n + 2; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === T) break;
      done[u] = 1;
      if (u === S) {
        for (let i = 0; i < n; i++) {
          const d = Math.hypot(N[i].x - sx, N[i].z - sz);
          if (d < 22 && segClear(obs, sx, sz, N[i].x, N[i].z, 0.55) && d < dist[i]) { dist[i] = d; prev[i] = S; }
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
    emit('world:use', { id: h.id });
  }
  function hop(av, h) {
    tween(380, k => { av.hopY = Math.sin(k * Math.PI) * (h || 0.35); }, EASE.linear);
  }

  /* ═════════════════════════════ 전역 상태 · 트윈 ═════════════════════════════ */
  const G = { ready: false, active: null, inputEnabled: true, cineBusy: 0, riding: false, readyPromise: null, needSync: false, bots: new Map() };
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
      harmonia: { stage: h.stage || 1, progress: h.progress || 0, goal: h.goal || 120 },
      safari: { stage: m.safari ? (m.safari.stage | 0) : 0, progress: (m.safari && m.safari.progress) || 0, goal: (m.safari && m.safari.goal) || 120 }
    };
  }
  function harmoniaLevelNow() {
    if (typeof DL.harmoniaLevel === 'function') { const v = Number(DL.harmoniaLevel()); if (isFinite(v)) return clamp(v, 0, 1); }
    const m = machines();
    const one = x => (x.stage >= 4 ? 1 : clamp((x.stage - 1 + x.progress / (x.goal || 120)) / 3, 0, 1));
    return (one(m.wheel) + one(m.coaster) + one(m.harmonia)) / 3;
  }
  const OVR = { stage: {}, bulbs: new Map(), signals: new Map() };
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
      pos: () => { const b = bulbWorld(i * 10 + 6), g = gondolaWorld(i); const m = V3.Lerp(b, g, 0.4); m.y = Math.max(4 + WB(), m.y - 9); return m.addInPlace(FRONT.scale(11)).addInPlace(RIGHT.scale(-1.5)); },
      target: () => { const b = bulbWorld(i * 10 + 8), g = gondolaWorld(i); return V3.Lerp(b, g, 0.35); }
    };
  }
  const WIDE = { pos: new V3(-4, 14, -30), target: new V3(L.wheel[0] * 0.5, 17.5, L.wheel[1] * 0.5) };   // 관람차(언덕)와 하모니아가 한 화면에

  function lightBulbCine(o) {
    o = o || {};
    const line = clamp(Math.round(o.line || 3), 1, 12), bulb = clamp(Math.round(o.bulb || 10), 1, 10);
    const k = (line - 1) * 10 + (bulb - 1), i = line - 1;
    return cine(async () => {
      if (!I || !I.W) return;
      const W = I.W, rm = reduced();
      const prevActive = G.active;
      if (G.active !== 'island') return;
      LOCK.wheel = true;
      // 그 순간까지는 꺼진 채로
      W.lit[k] = false; W.special.add(k); W.fault.setEnabled(false);
      W.pop.position.copyFrom(W.local[k]); W.pop.scaling.setAll(0.88); W.pop.setEnabled(true); W.popMat.emissiveColor.set(0.2, 0.15, 0.05);
      wheelRefreshBulbs(W);
      gondolaGlow(W.gond[i], lineFull(i) ? 1 : 0);      // 상태가 먼저 바뀌었어도 곤돌라는 이 순간에 켜지게
      const view = lineCloseView(line);
      if (!rm) await flyTo(I, view.pos, view.target, 1000, { fov: 0.78 });
      // 1) 반짝 켜짐
      burst(bulbWorld(k), 46, new C4(1, 0.8, 0.35, 1));
      audio('tone', 880 + bulb * 22, 140, 'sine', 0.08);
      W.popRing.position.copyFrom(W.local[k]); W.popRing.position.z -= 0.05; W.popRing.setEnabled(true);
      await tween(rm ? 200 : 520, kk => {
        const s = 1 + Math.sin(Math.min(1, kk * 1.6) * Math.PI) * 1.7;
        W.pop.scaling.setAll(s);
        const e = lerp(3.2, 1.0, kk); W.popMat.emissiveColor.set(e, e * 0.84, e * 0.5);
        const r = lerp(0.4, 3.6, EASE.out(kk)); W.popRing.scaling.set(r, r, r); W.popRingMat.alpha = (1 - kk) * 0.95;
      }, EASE.linear);
      W.popRing.setEnabled(false);
      W.pop.setEnabled(false); W.special.delete(k); W.lit[k] = true; wheelRefreshBulbs(W);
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
    I.sun.intensity = lerp(2.7, 2.25, d);
    C3.LerpToRef(hex('#FFB37C'), hex('#FF9B6C'), d, I.sun.diffuse);
    I.hemi.intensity = lerp(0.95, 0.82, d);
    C3.LerpToRef(hex('#A9B0D2'), hex('#8890C2'), d, I.hemi.diffuse);
    C3.LerpToRef(hex('#D8977F'), hex('#A88089'), d, I.scene.fogColor);
    const hz = new C3(); C3.LerpToRef(hex('#D9967F'), hex('#9A7C8C'), d, hz);
    I.waterMats.forEach(m => m.setColor3('haze', hz));
    I.pipe.imageProcessing.exposure = lerp(1.25, 1.15, d);
  }

  // 단계 연출이 끝나도 카메라는 그 기계를 계속 본다(단계 배너가 뜨는 동안 아이 쪽으로 튀지 않게).
  // 아이가 움직이거나(키·클릭·드래그) focus('player')를 부르면 그때 아이 뒤로 돌아온다.
  function holdOnMachine(ctl) {
    if (G.active !== 'island' || !ctl) return;
    cineBegin(ctl); ctl.camMode = 'focus';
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
      holdOnMachine(I);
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
        if (C.led) { C.led.on = true; C.led.mesh.setEnabled(true); }
        audio('chime');
      } else if (n === 3) {
        C.run = true; if (C.cars2) C.cars2.forEach(nd => nd.setEnabled(true)); audio('chime');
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
      holdOnMachine(I);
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
      holdOnMachine(I);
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
      case 'wheel-ride': { const a = wheelLocal(0, -5.4); const p = new V3(a[0], WB(), a[1]); return { pos: p.add(FRONT.scale(13)).addInPlace(RIGHT.scale(3)).addInPlace(new V3(0, 3.2, 0)), target: p.add(new V3(0, 5.5, 0)), fov: 0.95 }; }
      case 'coaster': return { pos: new V3(-6, 15, -3), target: new V3(-27, 4.5, 21), fov: 0.9 };
      case 'harmonia': return { pos: new V3(9, 7.5, -19), target: new V3(0, 7.5, 5), fov: 0.86 };
      case 'sign': { const S = I.S; return { pos: new V3(S.x + S.front[0] * 8.5 + 2.6, 3.0, S.z + S.front[1] * 8.5 + 0.3), target: new V3(S.x, S.y, S.z), fov: 0.8 }; }
      case 'safari': case 'safari-gate': return { pos: new V3(-8, 25, -21), target: new V3(-34, 1, -8), fov: 0.9 };
      case 'tree': return { pos: new V3(-1, 5.5, -31), target: new V3(-10, 6, -17), fov: 0.85 };
      case 'portal': case 'island-portal': return { pos: new V3(L.portal[0] + L.portalFace[0] * 9, 3.5, L.portal[1] + L.portalFace[1] * 9), target: new V3(L.portal[0], 1.9, L.portal[1]), fov: 0.8 };
      case 'carousel': return { pos: new V3(14, 6, 18), target: new V3(L.carousel[0], 3, L.carousel[1]), fov: 0.85 };
      case 'plaza': return { pos: new V3(0, 22, -40), target: new V3(0, 3, 0), fov: 0.9 };
      // 회사 지도 장소 (13-3) — 길잡이·멘토 답의 '직접 보기'용
      case 'gate': case 'main-street': case 'garden': return { pos: new V3(L.gate[0] + 9, 9.5, L.gate[1] - 13), target: new V3(0, 3.5, L.gate[1] + 14), fov: 0.95 };
      case 'fountain-square': return { pos: new V3(8, 7, -27), target: new V3(0, 2.5, -8), fov: 0.9 };
      case 'hill': case 'sky-cruise': return { pos: new V3(L.cruise[0] - 14, 13, L.cruise[1] - 22), target: new V3(L.wheel[0] - 6, 9 + WB(), L.wheel[1] - 8), fov: 0.95 };
      case 'mirror-lake': case 'lake': return { pos: new V3(L.lake[0] - 16, 9, L.lake[1] - 14), target: new V3(L.lake[0] + 8, 2, L.lake[1] + 2), fov: 0.95 };
      case 'lighthouse': return { pos: new V3(L.lighthouse[0] - 22, 8, L.lighthouse[1] - 16), target: new V3(L.lighthouse[0], 7, L.lighthouse[1]), fov: 0.9 };
      case 'grand-stage': case 'stage': { const y = yawOf(L.plaza[0] - L.stage[0], L.plaza[1] - L.stage[1]), f = rotY(0, 1, y), r = rotY(1, 0, y); return { pos: new V3(L.stage[0] + f[0] * 13 + r[0] * 7, 9, L.stage[1] + f[1] * 13 + r[1] * 7), target: new V3(L.stage[0], 2.2, L.stage[1]), fov: 0.9 }; }
      case 'driving-test': case 'drive': return { pos: new V3(L.drive[0] + 13, 9, L.drive[1] + 9), target: new V3(L.drive[0] - 1, 0.8, L.drive[1] - 1), fov: 0.9 };
      case 'harbor': return { pos: new V3(L.harbor[0] + 14, 7, L.harbor[1] + 9), target: new V3(L.harbor[0] - 3, 0.5, L.harbor[1] - 4), fov: 0.9 };
      default: {
        const s = SEATS[t] || (t.indexOf('-') > 0 && SEATS[t.split('-')[0] + '-seat-circuit']);
        const cons = s ? (I[{ wheel: 'W', coaster: 'C', harmonia: 'H', safari: 'PL' }[s.machine]] || {}).console : null;
        if (cons) { const cy = Math.max(0, groundY(cons.x, cons.z)); return { pos: new V3(cons.x + cons.fx * 6, 3.4 + cy, cons.z + cons.fz * 6), target: new V3(cons.x, 1.4 + cy, cons.z), fov: 0.85 }; }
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
    const stool = MB.CreateCylinder('stool', { diameter: 0.7, height: 0.6, tessellation: 18 }, scene); stool.position.set(8.4, 0.3, 1.5); stool.material = mat(scene, 'stool', '#F6B2C5'); stat(stool); sg.addShadowCaster(stool);
    const plants = [[-10.4, 5.6], [10.4, 5.8], [10.6, -4.5]];
    plants.forEach(([x, z], k) => {
      const pot = MB.CreateCylinder('pot', { diameterTop: 0.9, diameterBottom: 0.65, height: 0.8, tessellation: 16 }, scene); pot.position.set(x, 0.4, z); pot.material = mat(scene, 'pot', '#E6A27C'); stat(pot); sg.addShadowCaster(pot);
      const lv = [];
      for (let j = 0; j < 4; j++) { const s = MB.CreateIcoSphere('pl', { radius: 0.45 - j * 0.04, subdivisions: 1, flat: true }, scene); s.position.set(x + Math.cos(j * 2.1) * 0.22, 1.05 + j * 0.28, z + Math.sin(j * 2.1) * 0.22); lv.push(s); }
      const lm = merge(lv, 'plant', mat(scene, 'plant' + k, PAL.leaf[k], { spec: 0.02 })); stat(lm); sg.addShadowCaster(lm);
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
    return { name, scene, mats: {}, hot: [], points: {}, obstacles: [], walkables: [], waterMats: [], holos: [], camMode: 'follow', cineTarget: new V3(), returning: null };
  }
  function buildIslandScene() {
    const scene = new B.Scene(engine);
    scene.clearColor = new C4(0.15, 0.2, 0.37, 1);
    scene.skipPointerMovePicking = true;
    scene.fogMode = B.Scene.FOGMODE_EXP2; scene.fogDensity = 0.0034; scene.fogColor = hex('#D8977F');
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
    // 세계
    buildSky(ctl); buildSea(ctl); buildGround(ctl); buildPlazaAndPaths(ctl);
    buildWheel(ctl); buildCoaster(ctl); buildCoasterExtras(ctl); buildHarmonia(ctl); buildSign(ctl); buildSafari(ctl);
    buildBigTree(ctl); buildCarousel(ctl); buildTent(ctl); buildLampsBenches(ctl); buildBalloons(ctl);
    buildBirds(ctl); buildIslets(ctl); buildPathLights(ctl);
    buildPlaces(ctl);                                     // 회사 지도 장소 (13-3)
    ctl.portal = buildPortal(ctl, L.portal[0], L.portal[1], yawOf(L.portalFace[0], L.portalFace[1]), 1.05);
    Object.assign(ctl.portal.disc.metadata = ctl.portal.disc.metadata || {}, { hs: 'island-portal' });
    Object.assign(ctl.portal.ring.metadata = ctl.portal.ring.metadata || {}, { hs: 'island-portal' });
    ctl.obstacles.push({ x: L.portal[0], z: L.portal[1], rx: 1.1, rz: 1.1 });
    buildFlora(ctl);
    // 오선지 빛줄기: 관람차 허브 → 하모니아, 롤러코스터 꼭대기 → 하모니아
    const hw = wheelLocal(0, -1.7);
    ctl.staffW = buildStaff(ctl, 'staff-w', new V3(hw[0], WHEEL.hubY + WB(), hw[1]), ctl.H.top, 24, 0.55);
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
    for (const [mname, cons] of [['wheel', ctl.W.console], ['coaster', ctl.C.console], ['harmonia', ctl.H.console]]) {
      const node = new B.TransformNode('marker-' + mname, scene); node.position.set(cons.x, Math.max(0, groundY(cons.x, cons.z)), cons.z);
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
      'wp-harmonia': [5.2, -5.2], 'wp-wheel': [wc.x + wc.fx * 4.4, wc.z + wc.fz * 4.4], 'wp-coaster': [cc.x + cc.fx * 4.4, cc.z + cc.fz * 4.4], 'wp-safari': [-20.5, -9],
      // 회사 지도 장소 앞 (13-3-3)
      'wp-gate': [L.gate[0], L.gate[1] + 2.6], 'wp-lake': ctl.PL.lakeWp.slice(), 'wp-stage': ctl.PL.stageFront.slice(), 'wp-harbor': ctl.PL.harborWp.slice()
    };
    for (const id in SEATS) ctl.points[id] = [SEATS[id].ax, SEATS[id].az];
    const ride = wheelLocal(0, -6.9);
    ctl.points['wheel-ride'] = ride;
    ctl.points['safari-gate'] = [ctl.SF.gateX + 2.3, ctl.SF.gateZ];
    ctl.points['island-portal'] = [L.portal[0] + L.portalFace[0] * 2.2, L.portal[1] + L.portalFace[1] * 2.2];
    ctl.points.sign = [ctl.S.x + ctl.S.front[0] * 4.6, ctl.S.z + ctl.S.front[1] * 4.6];
    // 장애물: 사파리 문이 열리면 울타리만
    ctl.obsClosed = ctl.obstacles.slice();
    ctl.obsOpen = ctl.obstacles.filter(o => o !== ctl.SF.closedObstacle).concat(ctl.SF.fenceObstacles,
      ctl.SF.trees.map(t => ({ x: t[0], z: t[1], rx: 0.7, rz: 0.7 })), ctl.SF.animals.map(a => ({ x: a.x, z: a.z, rx: 0.9, rz: 0.9 })));
    ctl.obstaclesLive = () => (ctl.SF.open > 0.5 ? ctl.obsOpen : ctl.obsClosed);
    buildNav(ctl);
    trimGlowOccluders(ctl);
    CAM_BLOCK.length = 0;
    CAM_BLOCK.push([L.harm[0], L.harm[1], 6.6, -1, 15.5], [L.tent[0], L.tent[1], 5.6, -1, 9.5], [L.carousel[0], L.carousel[1], 5.8, -1, 7.2],
      [L.lighthouse[0], L.lighthouse[1], 2.2, -1, 15], [L.shop[0], L.shop[1], 3.6, -1, 5.5], [L.phantom[0], L.phantom[1], 4.6, -1, 11],
      [L.cruise[0], L.cruise[1], 1.8, -1, 9], [L.swing[0], L.swing[1], 3.8, 1.5, 7.5],
      [L.tree[0], L.tree[1], 3.8, 4.6, 11.5], [L.coaster[0], L.coaster[1], 0.1, 0, 0]);
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) { const p = wheelLocal(sx * 8.6, sz * 3.7); CAM_BLOCK.push([p[0], p[1], 1.6, -1, 8 + WB()]); }
    // 핫스폿
    const vis = () => effStage('wheel', machines().wheel.stage);
    ctl.hot = [
      { id: 'island-portal', x: ctl.points['island-portal'][0], z: ctl.points['island-portal'][1], r: 3.0, y: 4.4, label: () => '마이룸으로', enabled: () => true },
      { id: 'sign', x: ctl.points.sign[0], z: ctl.points.sign[1], r: 4.2, y: 3.0, label: () => '오늘의 고장 보기', enabled: () => true },
      { id: 'wheel-ride', x: ride[0], z: ride[1], r: 2.9, y: 2.6, label: () => (vis() >= 3 ? '관람차 타기' : '2단계가 끝나면 탈 수 있어요'), enabled: () => vis() >= 3 },
      { id: 'safari-gate', x: ctl.points['safari-gate'][0], z: ctl.points['safari-gate'][1], r: 3.4, y: 3.2, label: () => (vis() >= 4 || safariOpen() ? '사파리 들어가기' : '관람차 3단계가 끝나면 열려요'), enabled: () => vis() >= 4 || safariOpen() }
    ];
    // 사파리 점검대(운전면허 시험장)는 machines.safari가 있고 stage 1 이상일 때만 (13-3-3)
    const safariOpen = () => machines().safari.stage >= 1;
    for (const id in SEATS) {
      const s = SEATS[id];
      const locked = () => s.machine === 'safari' && !safariOpen();
      ctl.hot.push({
        id, x: s.ax, z: s.az, r: 1.35, y: 2.2,
        label: () => { if (locked()) return '관람차 3단계가 끝나면 열려요'; if (s.occ && s.occ !== 'me') { const b = G.bots.get(s.occ); return `${josa(b ? b.name : '친구', '이', '가')} 앉아 있어요`; } return s.role === 'circuit' ? '회로석 앉기' : '코드석 앉기'; },
        enabled: () => !s.occ && !locked()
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
    const speed = keys.run ? WALK * RUN : WALK;   // 클릭 이동도 Shift를 누르고 있으면 같이 빨라진다
    if (!P.seat && inputActive()) {
      const f = (keys.up ? 1 : 0) - (keys.down ? 1 : 0), s = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (f || s) {
        P.target = null; P.path = null; P.pendingUse = null;
        const cam = ctl.scene.activeCamera;
        let fx, fz;
        if (cam === ctl.follow) { fx = -Math.cos(ctl.follow.alpha); fz = -Math.sin(ctl.follow.alpha); }
        else { fx = ctl.cineTarget.x - cam.position.x; fz = ctl.cineTarget.z - cam.position.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; }
        moving = stepWalker(ctl, P, dt, speed, fx * f + fz * s, fz * f - fx * s);
      } else if (P.target) {
        if (!P.path) P.path = ctl.nav ? findPath(ctl, P.x, P.z, P.target.x, P.target.z) : [[P.target.x, P.target.z]];
        const pt = P.path[0];
        const dx = pt[0] - P.x, dz = pt[1] - P.z, d = Math.hypot(dx, dz);
        if (d < 0.35) {
          P.path.shift();
          if (!P.path.length) {
            const use = P.pendingUse; P.target = null; P.path = null; P.pendingUse = null;
            if (use) { const h = ctl.hot.find(hh => hh.id === use); if (h && Math.hypot(P.x - h.x, P.z - h.z) < h.r + 0.3) useHot(h); }
          }
        } else {
          const bx = P.x, bz = P.z;
          moving = stepWalker(ctl, P, dt, speed, dx, dz);
          const prog = Math.hypot(P.x - bx, P.z - bz);
          P.stuck = prog < speed * dt / 1000 * 0.25 ? (P.stuck || 0) + dt : 0;
          if (P.stuck > 700) { P.target = null; P.path = null; P.pendingUse = null; P.stuck = 0; }
        }
      }
    }
    if (P.jumpT != null) {
      P.jumpT += dt;
      const k = P.jumpT / JUMP.ms;
      if (k >= 1 || P.seat) stopJump(P); else P.av.jumpY = 4 * JUMP.h * k * (1 - k);
    }
    placeAvatar(ctl, P);
    animAvatar(P.av, dt, moving, nowMs, moving && keys.run ? 1.5 : 1);
    // 카메라가 플레이어를 따라감
    if (ctl.scene.activeCamera === ctl.follow) {
      const t = ctl.follow.target, k = 1 - Math.exp(-dt * 0.009);
      let tx = P.x, tz = P.z;
      if (ctl === R) { tx = clamp(tx, -4.5, 4.5); tz = clamp(tz, -3.5, 1.5); }
      const lift = ctl === I ? FOLLOW.lift : 1.5;
      t.x += (tx - t.x) * k; t.y += (P.y + lift + P.av.sitK * 0.3 - t.y) * k; t.z += (tz - t.z) * k;
      if (ctl === I) camAvoid(ctl, dt);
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
      animAvatar(b.av, dt, moving, nowMs);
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
    updatePlaces(ctl, dt, t);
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

  const PERF = { acc: 0, n: 0, level: 0, eAcc: 0, eN: 0, early: false };
  function perfLevel1() {
    PERF.level = 1;
    I.pipe.samples = 1; I.pipe.fxaaEnabled = true;
    if (engine.getHardwareScalingLevel() < 1) engine.setHardwareScalingLevel(1);
  }
  function frame() {
    const dt = Math.min(engine.getDeltaTime() || 16.7, 50);
    const nowMs = performance.now();
    if (G.needSync) { G.needSync = false; sync(); }
    stepTweens(dt);
    const c = ctlActive();
    if (c === I) updateIsland(dt, nowMs); else if (c === R) updateRoom(dt, nowMs);
    if (c) { c.scene.render(); ovUpdate(c, nowMs); }
    // 섬이 처음 그려지고 3초 안에 재서 30fps 아래면 바로 한 단계 낮춘다 (13-3-4)
    if (!PERF.early && c === I && (DL.World.quality || 'auto') === 'auto') {
      PERF.eAcc += dt; PERF.eN++;
      if (PERF.eAcc > 3000) {
        PERF.early = true;
        PERF.firstFps = Math.round(1000 / (PERF.eAcc / PERF.eN));
        if (PERF.eAcc / PERF.eN > 33.4 && PERF.level === 0) perfLevel1();
      }
    }
    // 노트북에서 60fps가 안 나오면 두 번까지 품질을 낮춘다 (5초씩 재고)
    if (PERF.level < 2 && c === I && G.active !== 'title' && (DL.World.quality || 'auto') === 'auto') {
      PERF.acc += dt; PERF.n++;
      if (PERF.acc > 5000) {
        const avg = PERF.acc / PERF.n;
        PERF.acc = 0; PERF.n = 0;
        if (avg <= 22) PERF.level = 2;                                   // 충분히 빠르다
        else if (PERF.level === 0) perfLevel1();
        else {
          PERF.level = 2;
          I.pipe.bloomEnabled = false; I.glow.blurKernelSize = 24;
          I.sg.getShadowMap().refreshRate = 2;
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
    for (const key in OVR.stage) { const o = OVR.stage[key]; if (m[key === 'harmonia' ? 'harmonia' : key].stage >= o.stage || nowMs > o.until) delete OVR.stage[key]; }
    const sig = JSON.stringify([m, faults.map(f => [f.id, f.status, f.machine]), inv.map(it => [it.id || it.type || it.kind, !!it.placed, (it.src || it.dataURL || it.url || it.image || '').length]),
      [...OVR.bulbs.keys()], [...OVR.signals.keys()], OVR.stage, LOCK, s.player && s.player.name, s.player && s.player.color]);
    if (!force && sig === lastSig) return;
    lastSig = sig;
    const W = I.W, C = I.C;
    // 관람차
    if (!LOCK.wheel) {
      const st = effStage('wheel', m.wheel.stage);
      for (let i = 0; i < 12; i++) for (let b = 0; b < 10; b++) { const k = i * 10 + b; W.lit[k] = st >= 2 || b < (m.wheel.lines[i] | 0) || OVR.bulbs.has(k); }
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
      SF.open = (st >= 4 || m.safari.stage >= 1) ? 1 : 0;              // 사파리 1단계에도 문이 열린다 (13-3-3)
      SF.water = st >= 4 ? 1 : 0; SF.drop.setEnabled(st >= 4);
      SF.brookMat.setFloat('sparkle', st >= 4 ? 0.9 : 0);
      SF.animals.forEach(a => { a.node.setEnabled(st >= 4 || m.safari.stage >= 2); a.node.scaling.setAll(1); });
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
    // 옆으로 잇기 외관 (13-3-3): 롤러코스터 LED·두 번째 열차, 하모니 파운틴 물줄기·천막 전구, 도로 카
    {
      const Co = I.C, PL = I.PL;
      const cst = effStage('coaster', m.coaster.stage), hst = effStage('harmonia', m.harmonia.stage), sst = m.safari.stage;
      if (Co.led && !LOCK.coaster) { Co.led.on = cst >= 2; Co.led.mesh.setEnabled(cst >= 2); }
      if (Co.cars2 && !LOCK.coaster) Co.cars2.forEach(n => n.setEnabled(cst >= 3));
      if (PL) {
        PL.jets.on = hst >= 2; PL.jets.mesh.setEnabled(hst >= 2);
        PL.tentBulbs.setEnabled(hst >= 3);
        PL.car.run = sst >= 1;
      }
    }
    // 하모니아 밝기
    harmoniaSetLevel(I, harmoniaLevelNow());
    // 전광판 기본 문구
    const open = faults.filter(f => f && f.status !== 'done' && f.status !== 'solved');
    const base = open.map(f => `오늘의 고장  ${f.title || ''}`.trim());
    faults.filter(f => f && (f.status === 'done' || f.status === 'solved')).forEach(f => base.push(`${f.title || '고장'} 켜졌어요`));
    I.S.base = base.length ? base.concat(['도로랜드 가상의 섬']) : ['도로랜드 가상의 섬'];
    // 이름 · 색
    const pl = s.player || {};
    if (pl.name) { I.me.ov.tag.textContent = pl.name; R.me.ov.tag.textContent = pl.name; }
    if (pl.color) { const c = hex(pl.color); for (const P of [I.me, R.me]) { P.av.mats[0].diffuseColor.copyFrom(c); P.av.mats[0].emissiveColor.copyFrom(c.scale(0.12)); P.av.mats[1].diffuseColor.copyFrom(c.scale(0.8)); } }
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
    for (const c of [I, R]) if (c) stopJump(c.me);
    if (G.active) await fade(1, rm ? 1 : 240);
    const prev = G.active;
    G.active = name;
    OV.hideAll = name === 'title';
    I.follow.detachControl();
    if (name === 'title') {
      I.me.av.root.setEnabled(false); setBotsVisible(false);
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
      b.av = makeAvatar(I, d.id, b.color);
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
  function init(canvasEl, overlayEl) {
    if (G.readyPromise) return G.readyPromise;
    G.readyPromise = (async () => {
      canvas = canvasEl || document.getElementById('world-canvas');
      const overlay = overlayEl || document.getElementById('world-overlay');
      engine = new B.Engine(canvas, true, { stencil: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', premultipliedAlpha: false }, false);
      engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.25));
      registerShaders();
      ovInit(overlay);
      buildIslandScene();
      buildRoomScene();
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
        DL.on('chat:post', p => {
          if (!p || !I) return;
          if (p.from === 'sign' && p.kind === 'news') { signPush(I.S, p.text, false, '#FFFFFF'); return; }   // 밤사이 소식: 흰 도트로 한 번 (13-3-5)
          if (p.kind === 'system' || p.from === 'sign') signPush(I.S, p.text, true);
        });
        // 시연 도구 '처음부터': 연출용 덮어쓰기를 지우고 상태 그대로 다시 그린다
        DL.on('demo', p => { if (p && p.kind === 'reset') { OVR.stage = {}; OVR.bulbs.clear(); OVR.signals.clear(); I.S.first = false; I.S.queue = []; G.needSync = true; } });
      }
      sync(true);
      engine.runRenderLoop(frame);
      // 셰이더를 미리 준비한다. 느린 기기에서 영원히 기다리지 않게 8초에서 끊는다
      await Promise.race([Promise.all([I.scene.whenReadyAsync(), R.scene.whenReadyAsync()]), new Promise(r => setTimeout(r, 8000))]);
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
    lightBulb: o => lightBulbCine(o),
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
        if (!I || G.active !== 'island' || !inputActive()) return false;
        const h = I.hot.find(hh => hh.id === id), s = SEATS[id];
        if (!h || (s && s.occ)) return false;
        const P = I.me;
        if (I.camMode === 'focus') returnToFollow(I, 700);
        if (P.seat) playerStand(I);
        P.target = s ? { x: s.ax, z: s.az } : { x: h.x, z: h.z }; P.path = null; P.pendingUse = id;
        return true;
      },
      teleport: spawnId => {
        const pt = pointOf(spawnId); if (!pt) return;
        const P = pt.ctl.me;
        if (P.seat) { SEATS[P.seat].occ = null; P.seat = null; P.av.sitK = 0; }
        P.x = pt.p[0]; P.z = pt.p[1]; P.target = null; P.path = null; placeAvatar(pt.ctl, P);
        if (ctlActive() === pt.ctl) snapFollow(pt.ctl);
      }
    },
    bots: {
      spawn: botSpawn,
      remove: botRemove,
      walkTo: botWalkTo,
      sit: botSit,
      stand: id => botStand(id),
      say: (id, text, ms) => ovSay(entOf(id), text, ms),
      emote: (id, symbol) => { const e = entOf(id); ovEmote(e, symbol); const b = G.bots.get(id) || (id === 'me' && (ctlActive() || I).me); if (b && b.av) hop(b.av, 0.32); },
      setHelp: (id, on) => { const e = entOf(id); if (e) e.help.style.display = on ? '' : 'none'; }
    }
  };
})();
