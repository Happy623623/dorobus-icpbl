/* coop-lightpath.js — 협동 판 ② 관람차 빛길 (기획/26, 영균 11/28 "2번 4번 만들어봐").
   조각마다 주인이 있다. 내 색 조각만 내가 돌린다. 빛이 태양광 패널에서 관람차까지 가려면
   나와 짝이 번갈아 이어 줘야 한다. 짝(가상 친구)은 botChoose 로 움직인다. 화면은 coop.html. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var N = 1, E = 2, S = 4, W = 8;
  var STEPS = [[N, -1, 0], [E, 0, 1], [S, 1, 0], [W, 0, -1]];
  var OPP = { 1: S, 2: W, 4: N, 8: E };
  var BASE = { straight: N | S, corner: N | E, tee: N | E | S };

  // 별마다: 판 크기 · 관람차 수(갈림길) · 어두운 칸 비율 · 코덱스의 시험으로 돌아가는 조각 수 · 기준 시간(초)
  var LEVELS = {
    1: { w: 5, h: 4, targets: 1, dark: 0, codex: 0, par: 25 },
    2: { w: 6, h: 5, targets: 1, dark: 0.3, codex: 0, par: 40 },
    3: { w: 7, h: 5, targets: 2, dark: 0.25, codex: 3, par: 55 }
  };
  var GRADES = [['S', 1, 3], ['A', 1.5, 2], ['B', Infinity, 1]];   // 등급 · 기준 시간 배수 · 별 하나당 부품

  function turn(m) { return ((m << 1) | (m >> 3)) & 15; }
  function rotate(m, k) { for (var i = 0; i < (k & 3); i++) m = turn(m); return m; }
  function bits(m) { return (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1); }
  function maskOf(cell) { return rotate(BASE[cell.kind], cell.rot); }
  function isRight(cell) { return cell.sol == null || maskOf(cell) === cell.sol; }
  function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length)]; }
  function shuffle(arr, rnd) {
    for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }

  // 열린 방향 → 조각 종류 + 맞는 돌림
  function shapeFor(m) {
    var kind = bits(m) === 3 ? 'tee' : (m === (N | S) || m === (E | W)) ? 'straight' : 'corner';
    for (var k = 0; k < 4; k++) if (rotate(BASE[kind], k) === m) return { kind: kind, rot: k };
    throw new Error('조각으로 못 만드는 모양 ' + m);
  }

  function dirTo(a, b) {
    for (var i = 0; i < 4; i++) if (a[0] + STEPS[i][1] === b[0] && a[1] + STEPS[i][2] === b[1]) return STEPS[i][0];
    throw new Error('붙어 있지 않은 칸');
  }

  // 막힌 칸을 피해 from → goal 길 하나 (무작위 깊이 우선)
  function findPath(w, h, from, goal, blocked, rnd, minLen, maxLen) {
    var seen = {}, path = [], steps = 0;
    blocked.forEach(function (i) { seen[i] = true; });
    function dfs(r, c) {
      if (++steps > 4000) return false;
      path.push([r, c]); seen[r * w + c] = true;
      if (r === goal[0] && c === goal[1]) { if (path.length >= minLen) return true; }
      else if (path.length < maxLen) {
        var order = shuffle(STEPS.slice(), rnd);
        for (var i = 0; i < 4; i++) {
          var nr = r + order[i][1], nc = c + order[i][2];
          if (nr < 0 || nc < 0 || nr >= h || nc >= w || seen[nr * w + nc]) continue;
          if (dfs(nr, nc)) return true;
        }
      }
      path.pop(); delete seen[r * w + c];
      return false;
    }
    return dfs(from[0], from[1]) ? path : null;
  }

  function tryBuild(L, rnd) {
    var w = L.w, h = L.h;
    var id = function (p) { return p[0] * w + p[1]; };
    var rows = shuffle(Array.from({ length: h }, function (_, i) { return i; }), rnd);
    var start = [Math.floor(rnd() * h), 0];
    var goals = rows.slice(0, L.targets).map(function (r) { return [r, w - 1]; });
    var main = findPath(w, h, start, goals[0], [], rnd, w + 1, Math.floor(w * h * 0.6));
    if (!main) return null;

    var sol = {};
    function open(p, d) { sol[id(p)] = (sol[id(p)] || 0) | d; }
    function link(a, b) { var d = dirTo(a, b); open(a, d); open(b, OPP[d]); }
    open(main[0], W); open(main[main.length - 1], E);
    for (var i = 0; i + 1 < main.length; i++) link(main[i], main[i + 1]);

    var branch = [];
    if (L.targets > 1) {   // 갈림길: 본길 중간에서 두 번째 관람차로 갈래를 낸다
      var g = goals[1];
      if (sol[id(g)] != null) return null;
      var cands = shuffle(main.slice(1, -1), rnd);
      search: for (var a = 0; a < cands.length; a++) {
        var p = cands[a];
        if (bits(sol[id(p)]) !== 2) continue;
        var order = shuffle(STEPS.slice(), rnd);
        for (var k = 0; k < 4; k++) {
          var q = [p[0] + order[k][1], p[1] + order[k][2]];
          if (q[0] < 0 || q[1] < 0 || q[0] >= h || q[1] >= w || sol[id(q)] != null) continue;
          var rest = findPath(w, h, q, g, Object.keys(sol).map(Number), rnd, 1, w * h);
          if (!rest) continue;
          branch = rest;
          link(p, q);
          for (var j = 0; j + 1 < rest.length; j++) link(rest[j], rest[j + 1]);
          open(g, E);
          break search;
        }
      }
      if (!branch.length) return null;
    }

    // 길 조각 주인: 1~3칸씩 번갈아 — 첫 칸은 나(0), 그래서 내가 먼저 빛을 받는다
    var owner = {}, who = 0, left = 1 + Math.floor(rnd() * 2);
    main.concat(branch).forEach(function (p) {
      owner[id(p)] = who;
      if (--left === 0) { who ^= 1; left = 1 + Math.floor(rnd() * 3); }
    });
    var path = main.concat(branch).map(id);
    var partner = path.filter(function (i) { return owner[i] === 1; }).length;
    if (partner < path.length * 0.3 || partner > path.length * 0.7) return null;

    var cells = [];
    for (var c = 0; c < w * h; c++) {
      if (sol[c] != null) {
        var s = shapeFor(sol[c]);
        cells.push({ kind: s.kind, rot: s.rot, sol: sol[c], owner: owner[c], dark: false });
      } else {
        cells.push({ kind: pick(['corner', 'corner', 'straight', 'tee'], rnd), rot: 0, sol: null, owner: rnd() < 0.5 ? 0 : 1, dark: false });
      }
      if (c !== id(start) && rnd() < L.dark) cells[c].dark = true;
    }

    var board = { w: w, h: h, cells: cells, start: start, goals: goals, path: path, requests: [] };
    for (var t = 0; t < 50; t++) {
      cells.forEach(function (cell) { cell.rot = Math.floor(rnd() * 4); });
      var wrong = path.filter(function (i) { return !isRight(cells[i]); }).length;
      if (wrong >= Math.ceil(path.length * 0.6) && !solved(board)) return board;
    }
    return null;
  }

  function generate(stars, seed) {
    var L = LEVELS[stars];
    var rnd = DL.data.seeded(seed);
    for (var t = 0; t < 300; t++) {
      var b = tryBuild(L, rnd);
      if (b) { b.stars = stars; b.par = L.par; b.codex = L.codex; b.seed = seed; return b; }
    }
    throw new Error('판을 못 만듦 ★' + stars + ' 씨앗 ' + seed);
  }

  // 빛이 닿은 칸 (1 = 켜짐). 빛은 왼쪽 태양광 패널에서 출발 칸의 서쪽으로 들어온다
  function lit(b) {
    var on = new Uint8Array(b.w * b.h), q = [];
    var s = b.start[0] * b.w;
    if (maskOf(b.cells[s]) & W) { on[s] = 1; q.push(s); }
    while (q.length) {
      var i = q.pop(), r = Math.floor(i / b.w), c = i % b.w, m = maskOf(b.cells[i]);
      for (var k = 0; k < 4; k++) {
        if (!(m & STEPS[k][0])) continue;
        var nr = r + STEPS[k][1], nc = c + STEPS[k][2];
        if (nr < 0 || nc < 0 || nr >= b.h || nc >= b.w) continue;
        var n = nr * b.w + nc;
        if (!on[n] && (maskOf(b.cells[n]) & OPP[STEPS[k][0]])) { on[n] = 1; q.push(n); }
      }
    }
    return on;
  }

  function goalLit(b, on, g) { var i = g[0] * b.w + g[1]; return !!on[i] && !!(maskOf(b.cells[i]) & E); }
  function solved(b, on) { on = on || lit(b); return b.goals.every(function (g) { return goalLit(b, on, g); }); }

  // 어두운 칸은 빛이 닿거나 바로 옆까지 와야 모양이 보인다
  function visible(b, on, i) {
    if (!b.cells[i].dark || on[i]) return true;
    var r = Math.floor(i / b.w), c = i % b.w;
    return STEPS.some(function (st) {
      var nr = r + st[1], nc = c + st[2];
      return nr >= 0 && nc >= 0 && nr < b.h && nc < b.w && on[nr * b.w + nc];
    });
  }

  function tap(b, i, who) {
    if (b.cells[i].owner !== who) return false;
    b.cells[i].rot = (b.cells[i].rot + 1) & 3;
    return true;
  }

  // 지금 손봐야 할 길 조각: 빛이 들어왔는데 틀린 조각 → 빛이 다음에 들어갈 틀린 조각
  function frontier(b, on) {
    var cells = b.cells, out = [];
    var wrong = function (i) { return cells[i].sol != null && !isRight(cells[i]); };
    var s = b.start[0] * b.w;
    if (!on[s]) return wrong(s) ? [s] : [];
    b.path.forEach(function (i) { if (on[i] && wrong(i)) out.push(i); });
    b.path.forEach(function (i) {
      if (!on[i]) return;
      var r = Math.floor(i / b.w), c = i % b.w;
      STEPS.forEach(function (st) {
        if (!(cells[i].sol & st[0])) return;
        var nr = r + st[1], nc = c + st[2];
        if (nr < 0 || nc < 0 || nr >= b.h || nc >= b.w) return;
        var n = nr * b.w + nc;
        if (!on[n] && wrong(n) && out.indexOf(n) < 0) out.push(n);
      });
    });
    return out;
  }

  // 짝의 한 수: 부탁받은 조각 → 빛 끝의 내 조각 → (가끔) 내 쪽 미리 돌리기 → 네 조각 돌려 달라고 부탁
  function botChoose(b, rnd, me) {
    if (me == null) me = 1;
    var cells = b.cells;
    while (b.requests.length) {
      var i = b.requests.shift();
      if (cells[i].owner !== me) continue;
      if (cells[i].sol != null && !isRight(cells[i])) return { type: 'rotate', i: i, say: '부탁한 거 돌릴게!' };
      return { type: 'say', i: i, say: cells[i].sol == null ? '그건 길이 아니야!' : '그건 이미 맞아!' };
    }
    var on = lit(b), edge = frontier(b, on);
    var mine = edge.filter(function (i) { return cells[i].owner === me; })[0];
    if (mine != null) return { type: 'rotate', i: mine, say: on[mine] ? '어, 이거 틀렸다' : '받았다! 이어 갈게' };
    var far = b.path.filter(function (i) { return cells[i].owner === me && !isRight(cells[i]) && edge.indexOf(i) < 0; });
    if (far.length && rnd() < 0.3) return { type: 'rotate', i: pick(far, rnd), say: '내 쪽 미리 돌려 둘게' };
    var theirs = edge.filter(function (i) { return cells[i].owner !== me; })[0];
    if (theirs != null) return { type: 'ping', i: theirs, say: '반짝이는 네 조각 돌려 줘!' };
    return null;
  }

  // 코덱스의 시험: 맞춰 둔 길 조각 몇 개가 한 칸씩 돌아간다
  function codexStrike(b, rnd) {
    var on = lit(b);
    var right = b.path.filter(function (i) { return isRight(b.cells[i]) && i !== b.start[0] * b.w; });
    var litFirst = shuffle(right.filter(function (i) { return on[i]; }), rnd).concat(shuffle(right.filter(function (i) { return !on[i]; }), rnd));
    var hit = litFirst.slice(0, b.codex);
    hit.forEach(function (i) { b.cells[i].rot = (b.cells[i].rot + 1) & 3; });
    return hit;
  }

  function grade(sec, par, stars) {
    for (var i = 0; i < GRADES.length; i++) {
      if (sec <= par * GRADES[i][1]) return { grade: GRADES[i][0], parts: GRADES[i][2] * stars };
    }
  }

  DL.Lightpath = {
    N: N, E: E, S: S, W: W, LEVELS: LEVELS,
    generate: generate, lit: lit, solved: solved, goalLit: goalLit, visible: visible, tap: tap,
    frontier: frontier, botChoose: botChoose, codexStrike: codexStrike, grade: grade,
    maskOf: maskOf, isRight: isRight, shapeFor: shapeFor, BASE: BASE
  };
})();
