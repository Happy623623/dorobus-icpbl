// node 프로토타입/tests/island.test.js — 섬 자리 표를 장소 카드로 옮겨도 섬이 그대로인가 (기획/21 합치기 준비 1번)
'use strict';
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..', '..');
require(path.join(REPO, '프로토타입/js/island-data.js'));
require(path.join(REPO, '프로토타입/js/island.js'));
const DL = globalThis.DL;

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } }

// 옮기기 전 world.js 에 박혀 있던 자리 표 (10/19, 커밋 26622c7) — 이것과 같아야 섬 모습이 그대로다
const BEFORE = {
  spawn: [0, -36], portal: [-6.8, -36.5], portalFace: [0.94, -0.34],
  plaza: [0, -1], plazaR: 20,
  harm: [0, 5], fountain: [0, -10.5], tree: [-10, -17], sign: [7.8, -19.4],
  wheel: [28, 26], carousel: [10, 32], tent: [-6, 30], coaster: [-27, 22],
  safari: [-35, -9], safariRx: 10.5, safariRz: 12.5, balloon: [6.6, -30.5]
};

t('장소 카드로 만든 자리 표 = 옮기기 전 자리 표 (섬 모습 그대로)', () => assert.deepStrictEqual(DL.Island.layout(DL.ISLAND), BEFORE));
t('기계 · 랜드마크 자리는 장소 카드에서 온다 (회사 이름)', () => {
  const byId = Object.fromEntries(DL.ISLAND.places.map((p) => [p.id, p]));
  assert.deepStrictEqual(byId['ferris-hill'].at, BEFORE.wheel);
  assert.strictEqual(byId['ferris-hill'].name, '관람차');
  assert.strictEqual(byId.harmonia.name, '하모니아');
});
t('장소 카드의 자리를 바꾸면 자리 표도 바뀐다 (회사 숫자로 갈아 끼우기)', () => {
  const copy = JSON.parse(JSON.stringify(DL.ISLAND));
  copy.places.find((p) => p.id === 'ferris-hill').at = [160, -180];
  assert.deepStrictEqual(DL.Island.layout(copy).wheel, [160, -180]);
});
t('자리가 빠진 장소 카드는 크게 알린다', () => {
  const copy = JSON.parse(JSON.stringify(DL.ISLAND));
  delete copy.places.find((p) => p.id === 'coaster').at;
  assert.throws(() => DL.Island.layout(copy), /coaster/);
});
t('섬 접속점 12가지 (12/4 E단계: 옛 점검대 부탁을 걷고 토벌 흐름이 쓰는 것만 · 12/5 F: 대시보드 동안 pause)', () => assert.deepStrictEqual(DL.Island.HOST, ['init', 'show', 'setInput', 'sync', 'focus', 'pause', 'scene', 'camera', 'mapGeometry', 'bots.pos', 'bots.say', 'bots.emote']));

console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
