// node 프로토타입/tests/e2e/glb-bridge.e2e.mjs — 합치기 기술 확인 (기획/21 준비 3번). 회사 것은 쓰지 않는다.
// three.js(회사 섬과 같은 0.160.1)로 우리가 만든 작은 샘플 섬 → GLB 로 내보내기 → Babylon(우리 시안 9.29)으로 열기.
// 확인: ① 내보내기 ② 장소 이름 묶음이 살아 있어 기계만 숨기거나 옮길 수 있다 ③ 같은 물체 여러 개(인스턴스)가 그대로
//       ④ 줄인 크기(0.35배)가 맞다 ⑤ 우리 섬과 같은 단위로 놓을 수 있다.
// api.eval 은 CDP Runtime.evaluate 로 우리 시험 페이지 안에서 우리가 쓴 식만 돌린다 (시험 전용).
import { launch } from './cdp.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? '\n       ' + extra : '')); } };

const dir = mkdtempSync(join(tmpdir(), 'dl-glb-'));
writeFileSync(join(dir, 'index.html'), `<!doctype html><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/"}}</script>
<script src="https://cdn.jsdelivr.net/npm/babylonjs@9.29.0/babylon.js"></script>
<script src="https://cdn.jsdelivr.net/npm/babylonjs-loaders@9.29.0/babylonjs.loaders.min.js"></script>
<canvas id="c" width="320" height="240"></canvas>
<script type="module">
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
try {
  // 샘플 섬: 땅(돌출) · 관람차(고리 + 원기둥) · 하모니아(원기둥 + 상자) · 나무 20그루(인스턴스) — 회사 섬이 쓰는 도형 종류와 같게
  const root = new THREE.Group();
  const std = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const shape = new THREE.Shape(); shape.absarc(0, 0, 300, 0, Math.PI * 2);
  const ground = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 10, bevelEnabled: false }), std('#6B9E5A'));
  ground.rotation.x = -Math.PI / 2; ground.name = 'ground'; root.add(ground);
  const ferris = new THREE.Group(); ferris.name = 'place:관람차'; ferris.position.set(216, 30, -243);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(40, 2, 8, 48), std('#E8E1D3')); ring.position.y = 56; ring.name = 'wheel-ring'; ferris.add(ring);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 56, 12), std('#8A93AB')); post.position.y = 28; ferris.add(post);
  root.add(ferris);
  const harm = new THREE.Group(); harm.name = 'place:하모니아'; harm.position.set(0, 0, 0);
  harm.add(new THREE.Mesh(new THREE.CylinderGeometry(30, 34, 20, 24), std('#5FD0FF')));
  const roof = new THREE.Mesh(new THREE.BoxGeometry(40, 6, 40), std('#2D5BC2')); roof.position.y = 14; harm.add(roof);
  root.add(harm);
  const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(6, 18, 8), std('#2E7F45'), 20); trees.name = 'trees';
  const m = new THREE.Matrix4();
  for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; m.makeTranslation(Math.cos(a) * 200, 9, Math.sin(a) * 200); trees.setMatrixAt(i, m); }
  root.add(trees);
  const glb = await new GLTFExporter().parseAsync(root, { binary: true });
  window.__exported = glb.byteLength;
  // Babylon 으로 열기
  const engine = new BABYLON.Engine(document.getElementById('c'), false);
  const scene = new BABYLON.Scene(engine);
  new BABYLON.ArcRotateCamera('cam', 0, 1, 900, BABYLON.Vector3.Zero(), scene);
  const res = await BABYLON.SceneLoader.ImportMeshAsync('', '', new File([glb], 'island.glb'), scene);
  const top = res.meshes[0];                       // __root__
  top.scaling.scaleInPlace(0.35);                  // 회사 단위 → 우리 단위 (관람차 반지름 40 → 14 = 우리 WHEEL.R)
  const nodes = scene.transformNodes.map((n) => n.name).concat(scene.meshes.map((x) => x.name));
  const ferrisNode = scene.getNodeByName('place:관람차');
  const before = ferrisNode ? ferrisNode.getChildMeshes().filter((x) => x.isEnabled()).length : -1;
  if (ferrisNode) ferrisNode.setEnabled(false);    // 회사 관람차를 숨기고 우리 관람차(전구 · 점검대)를 그 자리에
  const after = ferrisNode ? ferrisNode.getChildMeshes().filter((x) => x.isEnabled()).length : -1;
  scene.computeWorldMatrices = scene.computeWorldMatrices || (() => {});
  top.computeWorldMatrix(true); if (ferrisNode) ferrisNode.computeWorldMatrix(true);
  const fp = ferrisNode ? ferrisNode.getAbsolutePosition() : null;
  const treeMesh = scene.meshes.find((x) => x.name === 'trees' || (x.thinInstanceCount || 0) > 1 || (x.instances || []).length > 0);
  const ringMesh = scene.getMeshByName('wheel-ring');
  if (ringMesh) ringMesh.computeWorldMatrix(true);
  const rb = ringMesh ? ringMesh.getBoundingInfo().boundingBox : null;
  const ringR = rb ? (rb.maximumWorld.x - rb.minimumWorld.x) / 2 : null;
  window.__result = {
    names: nodes.filter((n) => /place:|trees|ground|wheel-ring/.test(n)),
    meshes: res.meshes.length,
    ferrisHidden: { before, after },
    ferrisAt: fp ? [Math.round(fp.x * 10) / 10, Math.round(fp.y * 10) / 10, Math.round(fp.z * 10) / 10] : null,
    trees: treeMesh ? { name: treeMesh.name, thin: treeMesh.thinInstanceCount || 0, inst: (treeMesh.instances || []).length } : null,
    ringRadius: ringR != null ? Math.round(ringR * 10) / 10 : null
  };
} catch (e) { window.__err = String(e && e.stack || e); }
</script>`);

const b = await launch({ port: 9395 });
try {
  await b.goto('file://' + join(dir, 'index.html'));
  const done = await b.waitFor('!!(window.__result || window.__err)', 60000, 200);
  const err = await b.eval('window.__err || null');
  ok('페이지가 끝까지 돎', done && !err, err);
  if (done && !err) {
    const r = await b.eval('window.__result');
    const size = await b.eval('window.__exported');
    console.log('       ' + JSON.stringify({ glbBytes: size, ...r }));
    ok('① three.js 0.160.1 로 GLB 내보내기', size > 1000, String(size));
    ok('② 장소 이름 묶음이 Babylon 에 그대로 (place:관람차 · place:하모니아)', r.names.includes('place:관람차') && r.names.includes('place:하모니아'), JSON.stringify(r.names));
    ok('② 관람차 묶음만 숨기기 (그 자리에 우리 관람차를 놓는다)', r.ferrisHidden.before > 0 && r.ferrisHidden.after === 0, JSON.stringify(r.ferrisHidden));
    ok('③ 나무 20그루(인스턴스)가 그대로', r.trees && (r.trees.thin === 20 || r.trees.inst >= 19), JSON.stringify(r.trees));
    ok('④ 0.35배로 줄이면 관람차 반지름 ≈ 14 (우리 관람차와 같은 크기)', r.ringRadius != null && Math.abs(r.ringRadius - 14.7) < 1.5, String(r.ringRadius));
    ok('⑤ 관람차 자리도 같이 줄어 우리 단위가 됨 (216, -243 → 75.6, -85)', r.ferrisAt && Math.abs(Math.abs(r.ferrisAt[0]) - 75.6) < 1 && Math.abs(Math.abs(r.ferrisAt[2]) - 85.1) < 1, JSON.stringify(r.ferrisAt));
  }
  const errs = b.errors.filter((e) => !/favicon/.test(e));
  ok('콘솔 오류 0', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally { b.close(); }
console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
