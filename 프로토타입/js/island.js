/* island.js — 섬 배치와 섬 접속점 (기획/21 회사 섬과 합치기). 주인: A. 순수 함수만 — node 에서도 돈다.
   ① 배치: world.js 의 자리 표(L)를 장소 카드(faults/places.json → DL.ISLAND)에서 만든다. 회사 섬과 합치면 숫자만 바뀐다.
   ② 접속점: 게임 흐름(main · raid-flow) · 화면(ui · minimap · skillbook) · 서버 연결(net)이 3D 섬에 부탁하는 일의 목록.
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

  // 12/4 E단계(기획/29): 옛 점검대 부탁(전구 · 신호등 · 단계 연출 · 관람차 타기 · 탈것 · 앉기 · 가상 친구 앉히기)은 걷고 지금 쓰는 것만
  var HOST = [
    'init', 'show', 'setInput', 'sync', 'focus',
    'pause',                            // F 성능(12/5): 흰 대시보드가 3D 를 덮는 동안 그리지 않는다(main.js)
    'scene', 'camera', 'mapGeometry',   // 토벌 흐름(raid-flow.js): 섬 층 · 쿼터뷰 카메라 · 작은 지도
    'bots.pos', 'bots.say', 'bots.emote'
  ];

  DL.Island = { layout: layout, PLACE_KEYS: PLACE_KEYS, HOST: HOST };
})();
