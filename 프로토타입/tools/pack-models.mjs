#!/usr/bin/env node
/* tools/pack-models.mjs — 무료(CC0) 3D 모델 팩에서 쓰는 것만 골라 작게 줄이고, 화면이 읽는 한 파일로 묶는다. 의존성 없음.
 *
 *   node 프로토타입/tools/pack-models.mjs --from <받은 폴더>   받은 팩 → assets/cc0/<팩>/*.glb (고른 것만 · 줄임) + 묶음
 *   node 프로토타입/tools/pack-models.mjs                       assets/cc0/**.glb → assets/cc0/cc0-models.js (묶음만 다시)
 *   node 프로토타입/tools/pack-models.mjs --check               묶음이 glb 와 같은지만 본다 (다르면 1로 끝남)
 *
 * 왜 묶나: 화면은 file:// 로 열려서 glb 를 fetch 할 수 없다(pack-faults.mjs 와 같은 까닭). 그래서 glb 를 base64 로 js 한 파일에 담고,
 *          js/models.js 가 그걸 먼저 읽는다(없으면 http 로 glb 를 받는다). glb 는 그대로 두어 다른 도구로도 열어 볼 수 있게.
 * 받은 폴더 모양(--from):  <폴더>/kaykit-adventurers/{Knight,Mage,Rogue}.glb + LICENSE.txt (GitHub KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0)
 *                          <폴더>/kenney-<팩>/x/Models/GLB format/*.glb + Textures/colormap.png, x/License.txt   (KEN_PACKS 의 팩마다 · 없는 팩은 건너뜀)
 * 출처 · 사용 허락(CC0)은 assets/cc0/CREDITS.md. 받은 파일은 데이터로만 읽는다(실행하지 않음).
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTDIR = join(ROOT, 'assets', 'cc0');
const BUNDLE = join(OUTDIR, 'cc0-models.js');

// ── KayKit Adventurers: 캐릭터 셋 · 몸 조각만(무기 · 방패는 뺌 — 우리 아이들은 물총) · 쓰는 동작만 ──
const KAY_CHARS = ['Knight', 'Mage', 'Rogue'];   // Barbarian 은 수염 난 어른이라 뺌(우리 파티는 아이들)
const KAY_KEEP_MESH = /_(ArmLeft|ArmRight|Body|Head|LegLeft|LegRight|Cape|Hat|Helmet)$/;
export const KAY_ANIMS = ['Idle', 'Running_A', 'Walking_A', '1H_Ranged_Shoot', 'Spellcast_Shoot', 'Spellcast_Raise', 'Spellcast_Long', 'Throw',
  '2H_Melee_Attack_Spin', 'Dodge_Forward', 'Hit_A', 'Death_A', 'Death_A_Pose', 'Lie_StandUp', 'Cheer', 'Jump_Full_Short',
  'Sit_Chair_Idle', 'Interact'];   // 섬(기획/28 B): 의자에 앉기 · 점검대 · 핫스폿 쓰기
// ── Kenney 키트: 팩마다 쓰는 모델만 한 glb 로 합치고 그 팩의 그림(colormap) 하나를 같이 쓴다. 팩끼리 그림이 달라 팩마다 한 파일 ──
//    coaster = 토벌 경기장 + 섬 롤러코스터 · 나무 · 꽃 · 의자 / town · graveyard · holiday = 섬 소품(기획/28 B — 같은 Kenney 새 키트 계열이라 한 그림체)
export const KEN_MODELS = ['coaster-wood-track', 'coaster-wood-straight', 'coaster-wood-segment', 'coaster-wood-looping', 'support-small', 'support-small-bottom',
  'coaster-train-front', 'coaster-train', 'station-fence', 'tree', 'tree-large', 'flowers', 'grass', 'bench', 'trash',
  'stall-food', 'stall-drinks', 'stall-information',
  'queue-straight', 'ride-entrance'];   // 섬 3차(기획/28 B): 넓힌 섬 놀이기구 앞 줄 서는 울타리 · 입구 문
export const KEN_PACKS = {
  'kenney-coaster': { file: 'coaster-kit.glb', name: 'Kenney Coaster Kit', models: KEN_MODELS },
  // Fantasy Town Kit: 바닷가 바위 · 풍선 수레 · 정문 거리 먹거리 노점(빨강 · 초록 차양, 기획/28 B 2차)
  //   + 섬 3차(넓힌 섬 장소 소품): 등불 · 깃발 · 생울타리 · 나무 울타리 · 노점 의자 · 짐수레 · 돌기둥
  'kenney-town': { file: 'town-kit.glb', name: 'Kenney Fantasy Town Kit', models: ['rock-large', 'rock-small', 'rock-wide', 'cart', 'stall-red', 'stall-green',
    'lantern', 'banner-red', 'banner-green', 'hedge', 'hedge-large', 'fence', 'stall-bench', 'stall-stool', 'cart-high', 'pillar-stone'] },
  // Graveyard Kit: 층층 소나무(가을빛 포함) · 가로등 · 나무 그루터기 · 부서진 울타리 · 쇠 울타리 · 바위 — 나무 터널(이상 현상) 구역의 쓰러진 나무 · 부서진 것들
  //   + 섬 3차: 팬텀 하우스(섬 지도 '팬텀 하우스' — 철문 · 묘비 · 앙상한 나무)의 묘비 · 쇠 울타리 · 호박 · 촛불 등
  'kenney-graveyard': { file: 'graveyard-kit.glb', name: 'Kenney Graveyard Kit', models: ['pine', 'pine-fall', 'pine-fall-crooked', 'lightpost-single', 'lightpost-double', 'trunk', 'debris-wood', 'fence-damaged', 'rocks-tall',
    'gravestone-round', 'gravestone-cross', 'gravestone-bevel', 'iron-fence', 'iron-fence-border-gate', 'pumpkin-carved', 'lantern-candle', 'pine-crooked'] },
  // Holiday Kit: 광장 둘레 꼬마전구 줄
  'kenney-holiday': { file: 'holiday-kit.glb', name: 'Kenney Holiday Kit', models: ['lights-colored'] },
  // Nature Kit(기획/28 B 2차 — 꽃밭이 모두 같은 파란 꽃이던 것): 보라 · 빨강 · 노랑 꽃 두 종씩 · 덤불 · 버섯 무더기. Furniture 처럼 재질 색만 쓰는 옛 키트라 꼭짓점 색으로 굽는다
  //   + 섬 3차: 연잎(미러 레이크) · 통나무 · 장작더미 · 모닥불 돌(포레스트 캠프) · 카누 · 빨간 버섯(트리하우스 빛 버섯) · 큰 바위(등대 · 스플래시 리버) · 그루터기
  'kenney-nature': { file: 'nature-kit.glb', name: 'Kenney Nature Kit', colors: true, dir: 'GLTF format', models: ['flower_purpleA', 'flower_purpleC', 'flower_redA', 'flower_redC', 'flower_yellowA', 'flower_yellowC', 'plant_bush', 'mushroom_tanGroup',
    'lily_large', 'lily_small', 'log', 'log_stack', 'campfire_stones', 'canoe', 'mushroom_red', 'mushroom_redGroup', 'rock_largeA', 'rock_largeC', 'rock_tallA', 'stump_round', 'plant_bushLarge'] },
  // Furniture Kit(마이룸): 그림 없이 재질 색만 쓰는 옛 키트 → 재질 색을 꼭짓점 색(COLOR_0)으로 구워 재질 하나로. 받은 폴더는 'GLTF format'(안은 glb)
  'kenney-furniture': { file: 'furniture-kit.glb', name: 'Kenney Furniture Kit', colors: true, dir: 'GLTF format', models: ['bedSingle', 'desk', 'chair', 'lampRoundTable', 'pottedPlant', 'plantSmall2', 'books', 'bear'] }
};

/* ───────── glb 읽기 · 쓰기 ───────── */
export function readGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('glb 가 아님');
  const jlen = buf.readUInt32LE(12), json = JSON.parse(buf.slice(20, 20 + jlen).toString('utf8'));
  let bin = Buffer.alloc(0);
  if (buf.length > 20 + jlen) { const blen = buf.readUInt32LE(20 + jlen); bin = buf.slice(28 + jlen, 28 + jlen + blen); }
  return { json, bin };
}
function pad4(b, fill) { const r = b.length % 4; return r ? Buffer.concat([b, Buffer.alloc(4 - r, fill)]) : b; }
export function writeGlb(json, bin) {
  json.buffers = [{ byteLength: bin.length }];
  const j = pad4(Buffer.from(JSON.stringify(json), 'utf8'), 0x20), b = pad4(bin, 0);
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(b.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, j, bh, b]);
}

/* 쓰이는 것만 남긴다: 노드가 가리키는 메시 · 스킨 · 동작이 쓰는 접근자(accessor) · 그림 → 버퍼를 새로 짠다 */
function compact(json, bin) {
  // 메시: 노드가 가리키는 것만
  const meshUse = new Map(); (json.nodes || []).forEach((n) => { if (n.mesh != null && !meshUse.has(n.mesh)) meshUse.set(n.mesh, meshUse.size); });
  const meshes = []; meshUse.forEach((ni, oi) => { meshes[ni] = json.meshes[oi]; });
  json.nodes.forEach((n) => { if (n.mesh != null) n.mesh = meshUse.get(n.mesh); });
  json.meshes = meshes;
  // 접근자
  const accUse = new Map(), useAcc = (i) => { if (i == null) return i; if (!accUse.has(i)) accUse.set(i, accUse.size); return accUse.get(i); };
  json.meshes.forEach((m) => m.primitives.forEach((p) => {
    delete p.attributes.TANGENT;   // 노멀 맵이 없어 안 쓴다(크기만 큼)
    Object.keys(p.attributes).forEach((k) => { p.attributes[k] = useAcc(p.attributes[k]); });
    if (p.indices != null) p.indices = useAcc(p.indices);
    if (p.targets) p.targets = p.targets.map((t) => { const o = {}; Object.keys(t).forEach((k) => { o[k] = useAcc(t[k]); }); return o; });
  }));
  (json.skins || []).forEach((s) => { if (s.inverseBindMatrices != null) s.inverseBindMatrices = useAcc(s.inverseBindMatrices); });
  (json.animations || []).forEach((a) => a.samplers.forEach((s) => { s.input = useAcc(s.input); s.output = useAcc(s.output); }));
  const oldAcc = json.accessors, accs = []; accUse.forEach((ni, oi) => { accs[ni] = oldAcc[oi]; });
  // 버퍼 조각(bufferView): 접근자 · 그림이 쓰는 것만, 4바이트 맞춤으로 이어 붙인다
  const parts = [], bvUse = new Map(); let off = 0;
  function useBv(i) {
    if (bvUse.has(i)) return bvUse.get(i);
    const bv = json.bufferViews[i], src = bin.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const nb = Object.assign({}, bv, { buffer: 0, byteOffset: off }); if (!nb.byteOffset) delete nb.byteOffset;
    parts.push(pad4(src, 0)); off += pad4(src, 0).length;
    const ni = bvUse.size; bvUse.set(i, ni); nbvs[ni] = nb; return ni;
  }
  const nbvs = [];
  accs.forEach((a) => { if (a.bufferView != null) a.bufferView = useBv(a.bufferView); });
  (json.images || []).forEach((im) => { if (im.bufferView != null) im.bufferView = useBv(im.bufferView); });
  json.accessors = accs; json.bufferViews = nbvs;
  return { json, bin: Buffer.concat(parts) };
}

/* KayKit 캐릭터 하나 줄이기. 팩 캐릭터들은 뼈대(41개 뼈 · 자리)와 동작이 같다 → 동작은 한 파일(anims.glb, 메시 없음)에만 두고
   캐릭터 파일엔 몸만 둔다. 화면(js/models.js)이 뼈 이름으로 동작을 옮겨 단다. 크기 약 4MB → 2MB.
   mode = 'body'(몸 · 그림 · 뼈, 동작 없음) | 'anims'(뼈 노드 + 동작만) */
export function slimKayKit(buf, mode) {
  const { json, bin } = readGlb(buf);
  json.nodes.forEach((n) => { if (n.mesh != null && (mode === 'anims' || !KAY_KEEP_MESH.test(n.name))) delete n.mesh; });
  const joints = new Set((json.skins || []).flatMap((s) => s.joints));
  if (mode === 'anims') { delete json.skins; json.nodes.forEach((n) => { delete n.skin; }); delete json.images; delete json.textures; delete json.samplers; delete json.materials; }
  json.animations = mode === 'body' ? [] : KAY_ANIMS.map((name) => {
    const a = json.animations.find((x) => x.name === name); if (!a) throw new Error('동작 없음: ' + name);
    // 뼈(joint)에 걸린 줄만 — IK · 조종 노드는 메시를 안 움직인다
    const ch = a.channels.filter((c) => joints.has(c.target.node)), sUse = new Map(), samplers = [];
    ch.forEach((c) => { if (!sUse.has(c.sampler)) { sUse.set(c.sampler, samplers.length); samplers.push(a.samplers[c.sampler]); } c.sampler = sUse.get(c.sampler); });
    return { name, channels: ch, samplers };
  });
  delete json.extras;
  const c = compact(json, bin);
  return writeGlb(c.json, c.bin);
}

/* Kenney 모델 여럿 → 한 glb (모델마다 맨 위 노드 이름 = 모델 이름 · 재질 · 그림 하나) */
export function mergeKenney(dir, names, pngBuf, label) {
  const out = { asset: { version: '2.0', generator: 'pack-models.mjs (' + (label || 'Kenney Coaster Kit') + ', CC0)' }, scene: 0, scenes: [{ nodes: [] }],
    nodes: [], meshes: [], accessors: [], bufferViews: [], materials: [], textures: [{ sampler: 0, source: 0 }], samplers: [{ magFilter: 9729, minFilter: 9987 }], images: [{ name: 'colormap', mimeType: 'image/png', bufferView: 0 }] };
  const bins = [pad4(pngBuf, 0)]; let off = bins[0].length;
  out.bufferViews.push({ buffer: 0, byteLength: pngBuf.length });
  out.materials.push({ name: 'colormap', doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 } });
  names.forEach((name) => {
    const { json, bin } = readGlb(readFileSync(join(dir, name + '.glb')));
    const c = compact(json, bin), j = c.json;
    const bvBase = out.bufferViews.length, accBase = out.accessors.length, meshBase = out.meshes.length, nodeBase = out.nodes.length;
    j.bufferViews.forEach((bv) => { out.bufferViews.push(Object.assign({}, bv, { buffer: 0, byteOffset: off + (bv.byteOffset || 0) })); });
    bins.push(pad4(c.bin, 0)); off += pad4(c.bin, 0).length;
    j.accessors.forEach((a) => { out.accessors.push(Object.assign({}, a, { bufferView: a.bufferView + bvBase })); });
    j.meshes.forEach((m) => { m.primitives.forEach((p) => { Object.keys(p.attributes).forEach((k) => { p.attributes[k] += accBase; }); if (p.indices != null) p.indices += accBase; p.material = 0; }); out.meshes.push(m); });
    j.nodes.forEach((n) => { const nn = Object.assign({}, n); if (nn.mesh != null) nn.mesh += meshBase; if (nn.children) nn.children = nn.children.map((x) => x + nodeBase); out.nodes.push(nn); });
    const roots = j.scenes[j.scene || 0].nodes.map((x) => x + nodeBase);
    // 모델마다 이름 붙은 묶음 노드 하나 — 화면이 이름으로 찾는다
    out.nodes.push({ name: 'kit:' + name, children: roots }); out.scenes[0].nodes.push(out.nodes.length - 1);
  });
  return writeGlb(out, Buffer.concat(bins));
}

/* 그림 없는 Kenney 모델 여럿 → 한 glb: 프리미티브마다 재질 기본색(baseColorFactor, 선형)을 감마로 바꿔 꼭짓점 색(COLOR_0)으로 굽고 재질 하나를 같이 쓴다 */
export function mergeKenneyColors(dir, names, label) {
  const out = { asset: { version: '2.0', generator: 'pack-models.mjs (' + label + ', CC0)' }, scene: 0, scenes: [{ nodes: [] }],
    nodes: [], meshes: [], accessors: [], bufferViews: [], materials: [{ name: 'vertexcolor', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 } }] };
  const bins = []; let off = 0;
  const push = (buf) => { const b = pad4(buf, 0), at = off; bins.push(b); off += b.length; return at; };
  names.forEach((name) => {
    const { json, bin } = readGlb(readFileSync(join(dir, name + '.glb')));
    const mats = json.materials || [];
    const c = compact(json, bin), j = c.json;
    const bvBase = out.bufferViews.length, accBase = out.accessors.length, meshBase = out.meshes.length, nodeBase = out.nodes.length;
    const at = push(c.bin);
    j.bufferViews.forEach((bv) => { out.bufferViews.push(Object.assign({}, bv, { buffer: 0, byteOffset: at + (bv.byteOffset || 0) })); });
    j.accessors.forEach((a) => { out.accessors.push(Object.assign({}, a, { bufferView: a.bufferView + bvBase })); });
    j.meshes.forEach((m) => {
      m.primitives.forEach((p) => {
        const mt = mats[p.material] || {}, f = (mt.pbrMetallicRoughness && mt.pbrMetallicRoughness.baseColorFactor) || [1, 1, 1, 1];
        const g = f.slice(0, 3).map((v) => Math.pow(Math.max(0, v), 1 / 2.2)), n = j.accessors[p.attributes.POSITION].count;
        const cb = Buffer.alloc(n * 12); for (let i = 0; i < n; i++) { cb.writeFloatLE(g[0], i * 12); cb.writeFloatLE(g[1], i * 12 + 4); cb.writeFloatLE(g[2], i * 12 + 8); }
        out.bufferViews.push({ buffer: 0, byteOffset: push(cb), byteLength: cb.length });
        out.accessors.push({ bufferView: out.bufferViews.length - 1, componentType: 5126, count: n, type: 'VEC3' });
        Object.keys(p.attributes).forEach((k) => { p.attributes[k] += accBase; }); if (p.indices != null) p.indices += accBase;
        p.attributes.COLOR_0 = out.accessors.length - 1; p.material = 0;
      });
      out.meshes.push(m);
    });
    j.nodes.forEach((n) => { const nn = Object.assign({}, n); if (nn.mesh != null) nn.mesh += meshBase; if (nn.children) nn.children = nn.children.map((x) => x + nodeBase); out.nodes.push(nn); });
    const roots = j.scenes[j.scene || 0].nodes.map((x) => x + nodeBase);
    out.nodes.push({ name: 'kit:' + name, children: roots }); out.scenes[0].nodes.push(out.nodes.length - 1);
  });
  return writeGlb(out, Buffer.concat(bins));
}

/* ───────── 묶음 js ───────── */
function listGlb(dir) {
  const out = [];
  readdirSync(dir).sort().forEach((f) => { const p = join(dir, f); if (statSync(p).isDirectory()) out.push(...listGlb(p)); else if (f.endsWith('.glb')) out.push(p); });
  return out;
}
export function bundleText() {
  const files = listGlb(OUTDIR);
  const body = files.map((p) => '  ' + JSON.stringify(relative(OUTDIR, p).split('\\').join('/')) + ': ' + JSON.stringify(readFileSync(p).toString('base64'))).join(',\n');
  return '/* cc0-models.js — tools/pack-models.mjs 가 만든 파일. 고치지 말고 다시 만든다(node 프로토타입/tools/pack-models.mjs).\n' +
    '   assets/cc0/**.glb 를 base64 로 담는다: 화면이 file:// 로 열려도 모델을 읽게(js/models.js). 출처 · 사용 허락 = assets/cc0/CREDITS.md (모두 CC0). */\n' +
    '(function () { var DL = (globalThis.DL = globalThis.DL || {}); DL.ModelData = Object.assign(DL.ModelData || {}, {\n' + body + '\n}); })();\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), fi = args.indexOf('--from');
  if (fi >= 0) {
    const from = resolve(args[fi + 1]);
    const kd = join(OUTDIR, 'kaykit-adventurers');
    mkdirSync(kd, { recursive: true });
    KAY_CHARS.forEach((n) => { const o = slimKayKit(readFileSync(join(from, 'kaykit-adventurers', n + '.glb')), 'body'); writeFileSync(join(kd, n + '.glb'), o); console.log('  ' + n + '.glb ' + (o.length / 1024).toFixed(0) + 'KB'); });
    const an = slimKayKit(readFileSync(join(from, 'kaykit-adventurers', 'Knight.glb')), 'anims');
    writeFileSync(join(kd, 'anims.glb'), an); console.log('  anims.glb ' + (an.length / 1024).toFixed(0) + 'KB');
    copyFileSync(join(from, 'kaykit-adventurers', 'LICENSE.txt'), join(kd, 'LICENSE.txt'));
    for (const [pack, P] of Object.entries(KEN_PACKS)) {
      const kx = join(from, pack, 'x');
      if (!existsSync(kx)) { console.log('  (' + pack + ' 없음 — 건너뜀)'); continue; }
      const nd = join(OUTDIR, pack); mkdirSync(nd, { recursive: true });
      const md = join(kx, 'Models', P.dir || 'GLB format');
      const kit = P.colors ? mergeKenneyColors(md, P.models, P.name) : mergeKenney(md, P.models, readFileSync(join(md, 'Textures', 'colormap.png')), P.name);
      writeFileSync(join(nd, P.file), kit); console.log('  ' + pack + '/' + P.file + ' ' + (kit.length / 1024).toFixed(0) + 'KB');
      copyFileSync(join(kx, 'License.txt'), join(nd, 'License.txt'));
    }
  }
  const text = bundleText();
  if (args.includes('--check')) {
    let cur = ''; try { cur = readFileSync(BUNDLE, 'utf8'); } catch (e) { /* 없음 */ }
    // 윈도 줄바꿈(autocrlf) 사본에서도 같게 본다
    if (cur.replace(/\r\n/g, '\n') !== text) { console.log('cc0-models.js 가 glb 와 다릅니다 — node 프로토타입/tools/pack-models.mjs 로 다시 만드세요'); process.exit(1); }
    console.log('cc0-models.js 최신 (' + (text.length / 1048576).toFixed(2) + 'MB)');
  } else { writeFileSync(BUNDLE, text); console.log('cc0-models.js ' + (text.length / 1048576).toFixed(2) + 'MB'); }
}
