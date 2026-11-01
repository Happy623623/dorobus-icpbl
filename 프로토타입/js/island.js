/* island.js — 섬 배치와 섬 접속점 (기획/21 회사 섬과 합치기). 주인: A. 순수 함수만 — node 에서도 돈다.
   ① 배치: world.js 의 자리 표(L)를 장소 카드(faults/places.json → DL.ISLAND)에서 만든다. 회사 섬과 합치면 숫자만 바뀐다.
   ② 접속점: 게임 흐름(main) · 가상 친구(sim) · 화면(ui) · 서버 연결(net)이 3D 섬에 부탁하는 일의 목록.
      회사 섬을 그리는 쪽도 이 목록만 들어주면 판 · 서버 · DB 는 그대로 얹힌다. tools/check-host.mjs 가 지킨다. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var DL = root.DL = root.DL || {};

  // world.js 자리 표 이름 → 장소 카드 id
  var PLACE_KEYS = { harm: 'harmonia', fountain: 'fountain', tree: 'tree', wheel: 'ferris-hill', carousel: 'carousel', coaster: 'coaster', safari: 'safari' };

  function layout(isl) {
    if (!isl || !isl.layout) throw new Error('섬 배치(DL.ISLAND)가 없어요 — faults/places.json 을 tools/pack-faults.mjs 로 묶었나요?');
    var out = {};
    Object.keys(isl.layout).forEach(function (k) { if (k !== '_') out[k] = Array.isArray(isl.layout[k]) ? isl.layout[k].slice() : isl.layout[k]; });
    Object.keys(PLACE_KEYS).forEach(function (k) {
      var p = (isl.places || []).filter(function (x) { return x.id === PLACE_KEYS[k]; })[0];
      if (!p || !p.at) throw new Error('장소 카드 ' + PLACE_KEYS[k] + ' 에 자리(at)가 없어요');
      out[k] = p.at.slice();
    });
    return out;
  }

  var HOST = [
    'init', 'quality', 'show', 'setInput', 'sync', 'focus', 'screenshot',
    'lightBulb', 'lightSignal', 'harmoniaNote', 'stageCinematic', 'ride', 'endRide',
    'upgradeBulb', 'fireworks', 'setVehicle', 'teleportTo', 'walkToPlace', 'mapGeometry', 'places', 'playerPos',   // 최종 흐름(기획/24): 등급 색 · 광장 쇼 · 탈것 · 섬 지도
    'player.sitAt', 'player.stand', 'player.goUse',
    'bots.spawn', 'bots.remove', 'bots.walkTo', 'bots.sit', 'bots.stand', 'bots.say', 'bots.emote', 'bots.setHelp'
  ];

  DL.Island = { layout: layout, PLACE_KEYS: PLACE_KEYS, HOST: HOST };
})();
