/* coop-core.js — 협동 판(기획/26)이 같이 쓰는 것: 시간 등급 · 섞기 · 고르기.
   빛길 · 소리 · 도트는 걸린 시간(실수 한 번 = 3초)으로 S · A · B 를 매긴다. 레일은 여유 칸으로 매긴다(coop-rail.js). */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var PENALTY = 3;   // 실수 한 번에 더하는 초
  var GRADES = [['S', 1, 3], ['A', 1.5, 2], ['B', Infinity, 1]];   // 등급 · 기준 시간 배수 · 별 하나당 부품

  function grade(sec, par, stars) {
    for (var i = 0; i < GRADES.length; i++) {
      if (sec <= par * GRADES[i][1]) return { grade: GRADES[i][0], parts: GRADES[i][2] * stars };
    }
  }
  function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length)]; }
  function shuffle(arr, rnd) {
    for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }

  DL.Coop = { PENALTY: PENALTY, GRADES: GRADES, grade: grade, pick: pick, shuffle: shuffle };
})();
