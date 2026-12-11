/* gfx.js — 그림 비교판 (영균 12/4 "더 3D 틱하게, 엔진 바꿔야 하나" · "찰흙 같다" → 엔진은 그대로(Babylon = 회사 스택), 빛 · 그림자 · 재질 · 카메라만 바꿔 전후를 본다)
   기본 = hi (영균 12/5 '검정 테두리 왜 있냐' → 비교 사진 셋 중 3번: 선 · 단계 명암 없이 부드러운 3D. 토벌에서 의자 · 난간 · 이펙트마다 선이 겹쳐 지저분했다).
   12/4 밤엔 toon 이 기본이었다(찰흙 느낌을 지우려고) — 모델 · 레티나 해상도가 들어온 뒤로는 선 없이도 찰흙 같지 않다. toon 은 ?gfx=toon 으로 남긴다.
     ?gfx=off   = 예전 그대로(DL.Gfx.mode = '' · apply 를 부르지 않는다)
     ?gfx=hi    = 입체감: 해(한쪽 빛)를 키우고 하늘빛(사방 빛)을 줄여 밝은 면 · 어두운 면 차이 · 아래쪽 그늘 · 가장자리 빛(림) · 촘촘하고 진한 그림자(건물 · 나무도 자기 그림자를 받음)
                  · 토벌은 재질이 스스로 빛나던 기운(emissive)을 줄여 빛이 모양을 그리게
     ?gfx=toon  = hi + 만화 그림: 빛을 3단으로 끊고(셀 셰이딩 — 그림자 경계도 한 번에 떨어짐) · 물체 테두리에 진한 보라 선(깊이 · 면 방향 테두리 찾기)
     &cam=low   = 카메라를 더 낮게 · 좁은 화각으로(원근이 더 보이게). gfx 와 함께일 때만
     &gfxoff=a,b = 한 가지씩 빼 보기(무엇이 얼마나 보태는지 전후 사진으로 가르려고): light · shadow · rim · glow · toon · ink
   쓰는 곳: world.js buildIslandScene · raid-3d.js 장면 만들기 → DL.Gfx.apply(scene, { kind, sun, hemi, sg, cameras })
   해 본 뒤 뺀 것: 틈새 그늘(SSAO2) — 이 거리의 쿼터뷰에선 거의 안 보이는데 그리는 시간이 두 배(섬 4 → 7.4ms), 스스로 빛나는 것(보스 포털 소용돌이)을 까맣게 덮었다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var B = globalThis.BABYLON;
  var q = (typeof location !== 'undefined' && location.search) || '';
  var mm = /[?&]gfx=(hi|toon|off)\b/.exec(q);
  var mode = mm ? (mm[1] === 'off' ? '' : mm[1]) : 'hi';
  var C3 = B && B.Color3;

  // 장면마다 다른 숫자 (섬 = 노을 섬 · 해가 낮다 / 토벌 = 한낮 파스텔 경기장)
  var TUNE = {
    island: {
      hemiGround: '#4E3E4C',          // 땅에서 올라오는 빛을 어둡게 → 물체 아래쪽이 그늘져 둥글게 보인다(원래 #8A6A52)
      hemiK: 0.62, sunK: 1.18,        // 사방 빛을 줄이고 해를 키워 밝은 면 · 어두운 면 차이를 키운다
      shadowDark: 0.3, shadowMaxZ: 90, shadowSize: 2048,
      rim: [1.0, 0.86, 0.78, 0.55, 2.6],                 // 가장자리 빛: 색 rgb · 세기 · 좁기(클수록 가장자리에만)
      toon: [0.85, 1.9, 0.08, 0.58, 1.3, 2.2, 1.0],     // 빛 합 밝기의 경계1 · 경계2 · 경계 너비 · 어두운 단 · 가운데 단 · 밝은 단 · 섞기(1 = 다 끊음). 그늘 ≈ 0.4 · 해 받는 땅 ≈ 1.4 · 해를 마주한 벽 ≈ 2.8
      ink: [0.22, 0.14, 0.30, 0.9], inkFade: 42           // 선 색(곱하기) · 진하기 · 이 거리(m)부터 흐려짐
    },
    raid: {
      hemiGround: '#5E4E80', hemiK: 0.7, sunK: 1.6, glowK: 0.3,   // glowK: 재질이 스스로 빛나던 기운(emissive)을 이만큼만 → 빛과 그림자가 모양을 그린다
      shadowDark: 0.25,
      rim: [1.0, 0.95, 0.9, 0.45, 2.4],
      toon: [0.62, 1.15, 0.05, 0.45, 0.9, 1.35, 1.0],      // 그늘 ≈ 0.45 · 해 받는 바닥 ≈ 1.4
      ink: [0.30, 0.20, 0.40, 0.85], inkFade: 40
    }
  };
  var OFF = {};
  ((/[?&]gfxoff=([a-z,]+)/.exec(q) || [])[1] || '').split(',').forEach(function (k) { if (k) OFF[k] = true; });
  if (OFF.glow) TUNE.raid.glowK = 1;
  var CAM_LOW = {                      // &cam=low — 내려다보는 각을 낮추고 화각을 좁혀 원근 · 높이가 보이게
    island: { beta: 1.08, radius: 31, fov: 0.6, betaMin: 0.95, betaMax: 1.2 },
    raid: { pitch: 0.68, dist: 25, fov: 0.6 }
  };

  /* ───────── 재질 플러그인: StandardMaterial 의 빛 합(diffuseBase)에 가장자리 빛(림)을 더하고 · toon 이면 밝기 3단으로 끊는다 ─────────
     그림자 · 반구광 · 해가 다 더해진 뒤라 그림자 경계도 만화처럼 한 번에 떨어진다. 빛을 안 받는 재질(disableLighting = 빛 합 0)은 건드리지 않는다.
     위를 보는 면(땅 · 바닥)에는 림을 안 준다 — 멀리 땅이 허옇게 뜨지 않게. */
  var Shade = null;
  function shadeClass() {
    if (Shade || !B || !B.MaterialPluginBase) return Shade;
    Shade = class extends B.MaterialPluginBase {
      constructor(material) { super(material, 'DLShade', 210, { DLSHADE: false, DLTOON: false, DLRIM: false }); this._enable(true); }
      prepareDefines(defines) { var s = this._material.getScene()._dlShade || {}; defines.DLSHADE = true; defines.DLTOON = !!s.toon; defines.DLRIM = !!s.rim; }
      getClassName() { return 'DLShadePlugin'; }
      isCompatible(lang) { return lang === B.ShaderLanguage.GLSL; }
      getUniforms() {
        return { ubo: [{ name: 'dlToonA', size: 4, type: 'vec4' }, { name: 'dlToonB', size: 4, type: 'vec4' }, { name: 'dlRim', size: 4, type: 'vec4' }, { name: 'dlRimP', size: 4, type: 'vec4' }],
          fragment: '#ifdef DLSHADE\nuniform vec4 dlToonA;\nuniform vec4 dlToonB;\nuniform vec4 dlRim;\nuniform vec4 dlRimP;\n#endif\n' };
      }
      bindForSubMesh(ubo) {
        var s = this._material.getScene()._dlShade || {}, t = s.toon || [0, 0, 0, 1, 1, 1, 0], r = s.rim || [0, 0, 0, 0, 1];
        ubo.updateFloat4('dlToonA', t[0], t[1], t[2], 0);
        ubo.updateFloat4('dlToonB', t[3], t[4], t[5], t[6]);
        ubo.updateFloat4('dlRim', r[0] * r[3], r[1] * r[3], r[2] * r[3], 0);
        ubo.updateFloat4('dlRimP', r[4], 0, 0, 0);
      }
      getCustomCode(type) {
        if (type !== 'fragment') return null;
        return {
          CUSTOM_FRAGMENT_DEFINITIONS: '#ifdef DLSHADE\n' +
            'vec3 dlToon(vec3 d) { float l = dot(d, vec3(0.299, 0.587, 0.114)); if (l < 1e-4) return d; float w = dlToonA.z;\n' +
            ' float r = mix(dlToonB.x, dlToonB.y, smoothstep(dlToonA.x - w, dlToonA.x + w, l)); r = mix(r, dlToonB.z, smoothstep(dlToonA.y - w, dlToonA.y + w, l));\n' +
            ' return mix(d, d * (r / l), dlToonB.w); }\n' +
            'vec3 dlShade(vec3 d, vec3 n, vec3 v) {\n' +
            '#ifdef DLTOON\n d = dlToon(d);\n#endif\n' +
            '#ifdef DLRIM\n if (dot(d, d) > 1e-6) { float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), dlRimP.x) * (1.0 - smoothstep(0.55, 0.9, n.y));\n' +
            '#ifdef DLTOON\n f = smoothstep(0.32, 0.4, f);\n#endif\n' +
            '  d += dlRim.rgb * f; }\n#endif\n' +
            ' return d; }\n#endif\n',
          // 표준 재질 셰이더의 "vec3 finalDiffuse=clamp(diffuseBase*diffuseColor..." 바로 앞(빛을 다 더한 뒤)에서 바꾼다
          '!vec3 finalDiffuse=clamp\\(diffuseBase\\*diffuseColor': '\n#ifdef DLSHADE\ndiffuseBase=dlShade(diffuseBase, normalW, viewDirectionW);\n#endif\nvec3 finalDiffuse=clamp(diffuseBase*diffuseColor'
        };
      }
    };
    return Shade;
  }

  /* ───────── 테두리 선(toon): 깊이(앞뒤 거리)가 튀거나 면 방향이 꺾이는 곳에 진한 보라 선 ─────────
     깊이 · 면 방향 한 장(geometry buffer)을 더 그리고, 화면에 한 번 더 지나간다. 선 색은 검정이 아니라 그 자리 색을 어둡게(곱하기) — 파스텔이 탁해지지 않게 */
  var INK_FS = [
    'precision highp float;',
    'varying vec2 vUV;',
    'uniform sampler2D textureSampler; uniform sampler2D depthSampler; uniform sampler2D normalSampler;',
    'uniform vec2 texel; uniform vec4 ink; uniform vec4 edgeP;',
    'float dz(vec2 uv) { float d = texture2D(depthSampler, uv).r; return d <= 0.0 ? 1e4 : d; }',   // 빈 곳(하늘 · 반투명) = 아주 멀리
    'vec3 nm(vec2 uv) { vec3 n = texture2D(normalSampler, uv).xyz;',
    '#ifdef NORMAL_UNSIGNED',
    ' n = n * 2.0 - 1.0;',
    '#endif',
    ' return n; }',
    'void main(void) {',
    ' vec4 c = texture2D(textureSampler, vUV);',
    ' float d = dz(vUV);',
    ' vec2 o = texel * edgeP.w;',
    ' float l = dz(vUV - vec2(o.x, 0.0)), r = dz(vUV + vec2(o.x, 0.0)), u = dz(vUV + vec2(0.0, o.y)), b = dz(vUV - vec2(0.0, o.y));',
    ' float near = min(d, min(min(l, r), min(u, b)));',
    ' float lap = abs(l + r + u + b - 4.0 * d) / max(near, 0.5);',            // 앞 물체와 뒤 물체 사이 · 꺾인 모서리
    ' float de = smoothstep(edgeP.x, edgeP.x * 2.5, lap);',
    ' vec3 n = nm(vUV);',
    ' float nd = min(min(dot(n, nm(vUV - vec2(o.x, 0.0))), dot(n, nm(vUV + vec2(o.x, 0.0)))), min(dot(n, nm(vUV + vec2(0.0, o.y))), dot(n, nm(vUV - vec2(0.0, o.y)))));',
    ' float ne = smoothstep(edgeP.y, edgeP.y - 0.25, nd) * step(near, 9e3);',
    ' float e = max(de, ne) * (1.0 - smoothstep(edgeP.z, edgeP.z * 2.4, near));',  // 멀리 있는 것은 선이 흐려진다(안개처럼)
    ' gl_FragColor = vec4(mix(c.rgb, c.rgb * ink.rgb, e * ink.a), c.a);',
    '}'
  ].join('\n');
  // 테두리를 찾을 물체: 반투명(이상 현상 · 물방울 · 스킬 그림) · 스스로 빛나는 것(빛줄기 · 전구 · 화면) · 하늘은 뺀다 — 선을 두르면 빛이 끈처럼 보인다
  function solid(mesh) {
    var mt = mesh.material;
    if (!mt || !mesh.isEnabled() || !mesh.isVisible || mesh.visibility < 1 || mesh.infiniteDistance) return false;
    if (mt.alpha < 1 || mt.disableLighting || (mt.needAlphaBlendingForMesh && mt.needAlphaBlendingForMesh(mesh))) return false;
    return mesh.name !== 'sky';                       // 섬 하늘 공(world.js buildSky)
  }

  function apply(scene, o) {
    if (!mode || !scene || !B) return null;
    var kind = o.kind || 'island', T = TUNE[kind], engine = scene.getEngine(), webgl2 = engine.webGLVersion >= 2;
    var out = { kind: kind, mode: mode, ink: [], csm: false, hemiK: 1, sunK: 1, sg: null };
    // ① 빛: 사방 빛(반구광)을 줄이고 해를 키워 한쪽이 밝고 반대쪽 · 아래쪽이 그늘지게
    if (!OFF.light) {
      if (o.hemi) { o.hemi.groundColor = C3.FromHexString(T.hemiGround); o.hemi.intensity *= T.hemiK; out.hemiK = T.hemiK; }
      if (o.sun) { o.sun.intensity *= T.sunK; out.sunK = T.sunK; }
    }
    // ② 그림자: 더 진하게 · 더 촘촘하게(섬은 카메라 가까이에 해상도를 몰아 주는 3겹 그림자), 그림자를 던지는 것은 받기도 한다(자기 그림자)
    var sg = o.sg;
    if (sg && !OFF.shadow) {
      if (kind === 'island' && webgl2 && B.CascadedShadowGenerator && o.sun) {
        var list = sg.getShadowMap().renderList.slice();
        sg.dispose();
        var csm = new B.CascadedShadowGenerator(T.shadowSize, o.sun);
        csm.numCascades = 3; csm.lambda = 0.8; csm.shadowMaxZ = T.shadowMaxZ; csm.stabilizeCascades = true;
        csm.usePercentageCloserFiltering = true; csm.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM;
        csm.bias = 0.004; csm.normalBias = 0.03; csm.darkness = T.shadowDark;
        list.forEach(function (x) { csm.addShadowCaster(x, false); });
        sg = csm; out.csm = true;
      } else {
        sg.darkness = T.shadowDark;
      }
      out.sg = sg;
    }
    // ③ 재질: 가장자리 빛 · 셀 셰이딩 — 나중에 생기는 재질(아바타 · 스킬)도 그때그때
    scene._dlShade = { rim: OFF.rim ? null : T.rim, toon: mode === 'toon' && !OFF.toon ? T.toon : null };
    var Plug = scene._dlShade.rim || scene._dlShade.toon ? shadeClass() : null;
    var seenMats = -1, seenCast = -1;
    function pass() {
      var mats = scene.materials;
      if (Plug && mats.length !== seenMats) {
        seenMats = mats.length;
        for (var i = 0; i < mats.length; i++) {
          var mt = mats[i];
          if (mt._dlGfx || mt.getClassName() !== 'StandardMaterial') continue;
          mt._dlGfx = true;
          if (!mt.disableLighting) new Plug(mt);
        }
      }
      var rl = out.sg && out.sg.getShadowMap() && out.sg.getShadowMap().renderList;
      if (rl && rl.length !== seenCast) {
        seenCast = rl.length;
        for (var j = 0; j < rl.length; j++) if (!rl[j].receiveShadows) rl[j].receiveShadows = true;
      }
    }
    pass();
    scene.onBeforeRenderObservable.add(pass);
    // ④ 테두리 선(toon)
    if (mode === 'toon' && !OFF.ink && webgl2) {
      try {
        var gbr = scene.enableGeometryBufferRenderer(1);
        var gb = gbr.getGBuffer(), dT = gb.textures[gbr.getTextureIndex(B.GeometryBufferRenderer.DEPTH_TEXTURE_TYPE)], nT = gb.textures[gbr.getTextureIndex(B.GeometryBufferRenderer.NORMAL_TEXTURE_TYPE)];
        gb.renderListPredicate = solid;
        B.Effect.ShadersStore.dlInkFragmentShader = INK_FS;
        (o.cameras || []).forEach(function (cam) {
          var pp = new B.PostProcess('dl-ink', 'dlInk', ['texel', 'ink', 'edgeP'], ['depthSampler', 'normalSampler'], 1.0, cam, B.Texture.BILINEAR_SAMPLINGMODE, engine, false, gbr.normalsAreUnsigned ? '#define NORMAL_UNSIGNED' : null);
          pp.onApply = function (eff) {
            eff.setTexture('depthSampler', dT); eff.setTexture('normalSampler', nT);
            eff.setFloat2('texel', 1 / pp.width, 1 / pp.height);
            eff.setFloat4('ink', T.ink[0], T.ink[1], T.ink[2], T.ink[3] * (out.inkOn === false ? 0 : 1));   // 자동 품질이 끄면 진하기 0(그냥 지나감)
            eff.setFloat4('edgeP', 0.12, 0.8, T.inkFade, Math.max(1, pp.height / 720));   // 깊이 문턱 · 면 문턱 · 흐려지는 거리 · 선 굵기(720 줄 기준 1px)
          };
          out.ink.push(pp);
        });
      } catch (e) { out.ink = []; /* 안 되는 컴퓨터면 선 없이 */ }
    }
    // 노트북이 느리면(아래 자동 품질) 테두리 선을 끈다 — 가장 비싼 것: 깊이 · 면 방향 한 장을 더 그림(섬 330 · 토벌 270 그리기 호출)
    // 되돌릴 수 있게: 깊이 · 면 방향 그리기만 멈추고(refreshRate 0) 선 덧칠은 진하기 0 으로 그냥 지나간다(후처리 차례가 바뀌지 않게)
    out.inkOn = out.ink.length > 0;
    out.setInk = function (on) {
      on = !!on && out.ink.length > 0;
      if (on === out.inkOn) return;
      out.inkOn = on;
      var gbr = scene.geometryBufferRenderer; if (gbr) gbr.getGBuffer().refreshRate = on ? 1 : 0;
    };
    out.inkK = function () { return out.inkOn ? 1 : 0; };
    out.degrade = function () { out.setInk(false); };   // 예전 이름(한 단계로 끄기)
    DL.Gfx.last[kind] = out;
    return out;
  }

  /* ───────── 화면 밝기 번쩍(exposure)을 재질과 떼기 ─────────
     기본 후처리(DefaultRenderingPipeline)의 밝기 · 대비 · 비네트는 장면 공용 설정(scene.imageProcessingConfiguration)을 같이 쓴다.
     그 값을 장면마다 바꾸면(토벌 · 코스터의 맞을 때 번쩍) 장면의 모든 재질이 '다시 준비'로 표시돼 매 장면 다시 검사한다
     — 12/5 잼: 토벌 싸움 CPU 의 약 45%(_markAllSubMeshesAsImageProcessingDirty · isReadyForSubMesh). 후처리에만 따로 설정을 주면 재질은 모른다.
     후처리를 다시 지을 때(블룸 끄기 등)마다 새 후처리가 공용 설정을 다시 잡으므로 그때마다 다시 뗀다. 값은 그대로 옮겨 보이는 것은 같다. */
  var IPC_KEYS = ['isEnabled', 'exposure', 'contrast', 'toneMappingEnabled', 'toneMappingType', 'vignetteEnabled', 'vignetteWeight', 'vignetteStretch', 'vignetteCentreX', 'vignetteCentreY',
    'vignetteCameraFov', 'vignetteBlendMode', 'colorCurvesEnabled', 'colorCurves', 'colorGradingEnabled', 'colorGradingTexture', 'colorGradingWithGreenDepth', 'colorGradingBGR', 'ditheringEnabled', 'ditheringIntensity', 'skipFinalColorClamp'];
  function soloImageProcessing(pipe, scene) {
    if (!pipe || !scene || !B || !B.ImageProcessingConfiguration) return;
    function own() {
      var ip = pipe.imageProcessing, shared = scene.imageProcessingConfiguration;
      if (!ip || ip.imageProcessingConfiguration !== shared) return;
      var c = new B.ImageProcessingConfiguration();
      IPC_KEYS.forEach(function (k) { if (k in shared) { var v = shared[k]; c[k] = v && v.clone ? v.clone() : v; } });
      ip.imageProcessingConfiguration = c;    // 이 줄부터 ip.exposure = … 는 c 만 바꾼다
      shared.applyByPostProcess = true;       // 재질은 계속 '후처리가 한다'로 안다(두 번 칠하지 않게)
    }
    own();
    if (pipe.onBuildObservable) pipe.onBuildObservable.add(own);
  }

  /* ───────── 자동 품질 (섬 · 토벌 · 코스터 같은 규칙 하나) ─────────
     2초씩 잰다. 장면 사이 시간(dt) 가운데값이 21ms 를 넘거나 평균이 20ms 를 넘으면(초당 50 아래 — 가운데값은 화면 주사율 16.7 에 붙어
     가끔 빠지는 장면을 못 본다) 한 칸 내린다 — 칸 = steps 차례(위 칸이 덜 티 나는 것).
     다시 올리기: 세 번 잇달아 장면 사이가 18ms 안(화면 주사율에 붙음)이고 우리 일 시간(work)이 7ms 안이면 한 칸 올린다.
     올렸는데 바로 느려지면 내리고, 다음 올리기는 30초 → 60초 → 120초 뒤(왔다 갔다 깜빡이지 않게).
     칸을 바꾼 뒤 첫 2초는 버린다(셰이더를 다시 짓는 동안 재지 않게). 시험 · 사진은 ?quality=fixed 로 끈다.
     o.key 가 있으면 고른 칸을 기억해 다음 판(다시 도전 · 다음 토벌)은 그 칸에서 시작한다 — 판마다 처음 몇 초를 느리게 다시 재지 않게.
     steps = [{ name, down(), up() }] · 돌려줌 = { tick(dtMs, workMs), level(), names(), stats() } */
  var MEM = {};
  var QFIXED = /[?&]quality=fixed\b/.test(q);
  var Q = { WIN: 2000, SLOW: 21, SLOW_MEAN: 20, FAST_DT: 18, FAST_WORK: 7, UP_WINS: 3, COOL: 30000 };
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); return s[s.length >> 1]; }
  function autoQuality(o) {
    var steps = o.steps || [], level = 0, dts = [], works = [], acc = 0, skip = true, fastWins = 0, cool = Q.COOL, coolUntil = 0, justUp = false, log = [];
    function change(d, why) {
      if (d > 0) { steps[level].down(); level++; } else { level--; steps[level].up(); }
      log.push({ t: Math.round(performance.now()), level: level, why: why });
      skip = true; fastWins = 0;
      if (o.key) MEM[o.key] = level;
      if (o.onChange) try { o.onChange(level); } catch (e) { /* */ }
    }
    if (o.key && MEM[o.key] && !QFIXED) { var start = Math.min(MEM[o.key], steps.length); while (level < start) change(1, 'remembered'); }
    function tick(dt, work) {
      if (QFIXED || !steps.length || (o.enabled && !o.enabled())) { dts.length = 0; works.length = 0; acc = 0; return; }
      if (!(dt > 0) || dt > 250) return;   // 탭을 떠났다 돌아옴 · 멈춤 = 재지 않음
      dts.push(dt); works.push(work || 0); acc += dt;
      if (acc < Q.WIN) return;
      var mDt = median(dts), mWork = median(works), mean = acc / dts.length;
      dts.length = 0; works.length = 0; acc = 0;
      if (skip) { skip = false; return; }
      if (mDt > Q.SLOW || mean > Q.SLOW_MEAN) {
        if (justUp) { coolUntil = performance.now() + cool; cool = Math.min(cool * 2, 120000); }
        justUp = false;
        if (level < steps.length) change(1, 'slow ' + mDt.toFixed(1) + '/' + mean.toFixed(1) + 'ms');
        return;
      }
      justUp = false;
      if (level > 0 && mDt <= Q.FAST_DT && mean <= Q.FAST_DT && mWork <= Q.FAST_WORK && performance.now() >= coolUntil) {
        if (++fastWins >= Q.UP_WINS) { change(-1, 'fast ' + mWork.toFixed(1) + 'ms'); justUp = true; }
      } else fastWins = 0;
    }
    return {
      tick: tick,
      level: function () { return level; },
      names: function () { return steps.slice(0, level).map(function (s) { return s.name; }); },
      stats: function () { return { level: level, of: steps.length, down: steps.slice(0, level).map(function (s) { return s.name; }), log: log.slice(-8), fixed: QFIXED }; },
      set: function (n) { n = Math.max(0, Math.min(steps.length, n | 0)); while (level < n) change(1, 'set'); while (level > n) change(-1, 'set'); return level; }   // 시험용
    };
  }
  /* 섬 · 토벌 · 코스터가 같이 쓰는 칸 넷(차례 = 덜 티 나는 것부터):
     ① msaa: 계단 펴기 4 → 1 + FXAA · 레티나면 픽셀 수를 1배로 ② ink: 테두리 선 끄기 ③ fx: 블룸 끄기 · 글로우 흐림 줄이기 · 그림자를 두 장면에 한 번 · 해상도 1.25
        (①~③ = 12/4 까지 섬의 옛 2단과 같은 묶음)
     ④ res(아주 느린 컴퓨터): 화면을 조금 낮은 해상도로(1.5) · 그림자 지도 절반 */
  function qualitySteps(o) {
    var engine = o.engine, pipe = o.pipe, g = o.gfx, glow = o.glow, keep = {};
    function sg() { return typeof o.sg === 'function' ? o.sg() : o.sg; }
    var S = [
      { name: 'msaa', down: function () { keep.hw = engine.getHardwareScalingLevel(); if (pipe) { keep.samples = pipe.samples; keep.fxaa = pipe.fxaaEnabled; pipe.samples = 1; pipe.fxaaEnabled = true; } if (keep.hw < 1) engine.setHardwareScalingLevel(1); },
        up: function () { if (pipe) { pipe.samples = keep.samples; pipe.fxaaEnabled = keep.fxaa; } engine.setHardwareScalingLevel(keep.hw); } }
    ];
    if (g && g.ink && g.ink.length) S.push({ name: 'ink', down: function () { g.setInk(false); }, up: function () { g.setInk(true); } });
    S.push({ name: 'fx',
      down: function () { if (pipe) { keep.bloom = pipe.bloomEnabled; pipe.bloomEnabled = false; } if (glow) { keep.blur = glow.blurKernelSize; glow.blurKernelSize = Math.min(24, keep.blur); } var s = sg(); if (s) s.getShadowMap().refreshRate = 2; keep.hw1 = engine.getHardwareScalingLevel(); engine.setHardwareScalingLevel(Math.max(keep.hw1, 1.25)); },
      up: function () { if (pipe) pipe.bloomEnabled = keep.bloom; if (glow) glow.blurKernelSize = keep.blur; var s = sg(); if (s) s.getShadowMap().refreshRate = 1; engine.setHardwareScalingLevel(keep.hw1); } });
    S.push({ name: 'res',
      down: function () { keep.hw2 = engine.getHardwareScalingLevel(); engine.setHardwareScalingLevel(Math.max(keep.hw2, 1.5)); var s = sg(); if (s && s.mapSize) { keep.map = s.mapSize; s.mapSize = Math.max(512, keep.map / 2); s.getShadowMap().refreshRate = 2; } },
      up: function () { engine.setHardwareScalingLevel(keep.hw2); var s = sg(); if (s && keep.map) { s.mapSize = keep.map; s.getShadowMap().refreshRate = 2; } } });
    return S;
  }

  DL.Gfx = { mode: mode, camLow: !!mode && /[?&]cam=low\b/.test(q), CAM_LOW: CAM_LOW, TUNE: TUNE, off: OFF, apply: apply, last: {},
    soloImageProcessing: soloImageProcessing, autoQuality: autoQuality, qualitySteps: qualitySteps, Q: Q };
})();
