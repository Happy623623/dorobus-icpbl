/* coop-rail.js — 협동 판 ④ 롤러코스터 레일 깔기 (기획/26, 영균 11/28 "2번 4번 만들어봐").
   열차는 멈추지 않는다. 물자칸이 레일을 만들고, 둘이 나르고 · 깔고 · 길을 막은 바위와 나무를 치운다(영균 11/29 "무조건 2명").
   레일이 끝나면 탈선, 역까지 이으면 성공. 나 = players[0], 가상 친구 = bot. 화면은 coop.html. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var COLS = 32, ROWS = 16;
  var GRASS = 0, ROCK = 1, TREE = 2, WATER = 3;
  var CFG = {
    startRails: 4, countdown: 5,
    stock0: 3, stockMax: 5, craftEvery: 2.0,       // 물자칸: 처음 3개, 2초마다 1개, 5개까지
    carryMax: 3, botCarryMax: 2,                   // 한 번에 드는 레일 (가상 친구는 2개까지)
    v0: 0.28, vMax: 0.45, vRamp: 0.003,            // 열차 속도(칸/초)와 1초마다 느는 양 — 친구 혼자 21/60 · 둘이 60/60 (coop.test.js)
    playerSpeed: 4.6, botSpeed: 3.3, reach: 1.3,
    clearTime: { 1: 1.4, 2: 1.0 },                 // 바위 · 나무 치우는 시간(초)
    codexCol: 15, codexRocks: 3                    // 레일 끝이 섬 가운데를 넘으면 코덱스의 시험
  };

  function idx(c, r) { return r * COLS + c; }
  function inside(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS; }
  function isObstacle(st, c, r) { var g = st.grid[idx(c, r)]; return g === ROCK || g === TREE; }
  function blocked(st, c, r) { return !inside(c, r) || st.grid[idx(c, r)] !== GRASS; }
  function onTrack(st, c, r) { return st.trackSet[idx(c, r)] === 1; }
  function cellOf(p) { return [Math.floor(p.x), Math.floor(p.y)]; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function create(seed, crew) {
    var rnd = DL.data.seeded(seed);
    var st = {
      seed: seed, rnd: rnd, t: 0, runT: 0, phase: 'countdown', countdown: CFG.countdown,
      grid: new Uint8Array(COLS * ROWS), prog: new Float32Array(COLS * ROWS), trackSet: new Uint8Array(COLS * ROWS),
      track: [], s: 1, v: CFG.v0, stock: CFG.stock0, craftT: 0,
      minGap: Infinity, codexDone: false, gridVer: 0, events: [], warnT: 0, routeKey: '', route: []
    };
    var r0 = 4 + Math.floor(rnd() * 8);
    st.station = [COLS - 2, 3 + Math.floor(rnd() * 10)];

    // 강: 두 칸 너비, 건널 틈 두 곳 (틈 하나는 나무 · 바위가 막고 있다)
    var cx = 13 + Math.floor(rnd() * 4);
    var g1 = 1 + Math.floor(rnd() * 5), g2 = 9 + Math.floor(rnd() * 5);
    for (var r = 0; r < ROWS; r++) {
      if (r === g1 || r === g1 + 1 || r === g2 || r === g2 + 1) continue;
      st.grid[idx(cx, r)] = WATER; st.grid[idx(cx + 1, r)] = WATER;
    }
    var keep = function (c, r) {
      return (c <= 6 && Math.abs(r - r0) <= 1) || (Math.abs(c - st.station[0]) <= 1 && Math.abs(r - st.station[1]) <= 1);
    };
    // 바위 · 나무 무더기
    for (var k = 0; k < 13; k++) {
      var type = rnd() < 0.5 ? ROCK : TREE;
      var c = 5 + Math.floor(rnd() * (COLS - 6)), rr = Math.floor(rnd() * ROWS);
      var size = 2 + Math.floor(rnd() * 4);
      for (var n = 0; n < size; n++) {
        if (inside(c, rr) && st.grid[idx(c, rr)] === GRASS && !keep(c, rr)) st.grid[idx(c, rr)] = type;
        if (rnd() < 0.5) c += rnd() < 0.5 ? 1 : -1; else rr += rnd() < 0.5 ? 1 : -1;
      }
    }
    var gapCell = rnd() < 0.5 ? [cx, g1] : [cx + 1, g2 + 1];
    st.grid[idx(gapCell[0], gapCell[1])] = rnd() < 0.5 ? ROCK : TREE;

    for (var i = 1; i <= CFG.startRails; i++) { st.track.push([i, r0]); st.trackSet[idx(i, r0)] = 1; }

    var spots = [[2.5, r0 - 0.5], [3.5, r0 + 1.5]];
    st.players = crew.map(function (m, n) {
      return {
        name: m.name, color: m.color, bot: !!m.bot, role: m.role || 'carry',
        x: spots[n % 2][0], y: spots[n % 2][1], carry: 0, speed: m.bot ? CFG.botSpeed : CFG.playerSpeed,
        carryMax: m.bot ? CFG.botCarryMax : CFG.carryMax, say: '', sayT: 0, think: 0, wait: 0, goal: null, path: [], clearing: -1
      };
    });
    return st;
  }

  function trackEnd(st) { return st.track[st.track.length - 1]; }

  // 열차 위치: 레일 위 s 번째 칸 (칸 사이는 이어 그림)
  function posAt(st, s) {
    s = Math.max(0, Math.min(s, st.track.length - 1));
    var i = Math.floor(s), f = s - i;
    var a = st.track[i], b = st.track[Math.min(i + 1, st.track.length - 1)];
    return { x: a[0] + 0.5 + (b[0] - a[0]) * f, y: a[1] + 0.5 + (b[1] - a[1]) * f };
  }
  function wagonPos(st) { return posAt(st, st.s - 1.1); }
  function gap(st) { return st.track.length - 1 - st.s; }

  function canPlace(st, c, r) {
    if (!inside(c, r) || st.grid[idx(c, r)] !== GRASS || onTrack(st, c, r)) return false;
    var e = trackEnd(st);
    if (e[0] === st.station[0] && e[1] === st.station[1]) return false;
    return Math.abs(e[0] - c) + Math.abs(e[1] - r) === 1;
  }

  // 레일 끝에서 역까지 깔 길 (풀 1 · 바위/나무 5 · 물과 레일은 못 감)
  function plannedRoute(st) {
    var key = st.track.length + ':' + st.gridVer;
    if (st.routeKey === key) return st.route;
    var e = trackEnd(st), start = idx(e[0], e[1]), goal = idx(st.station[0], st.station[1]);
    var cost = new Float64Array(COLS * ROWS).fill(Infinity), prev = new Int32Array(COLS * ROWS).fill(-1);
    var open = [start]; cost[start] = 0;
    while (open.length) {
      var bi = 0;
      for (var k = 1; k < open.length; k++) if (cost[open[k]] < cost[open[bi]]) bi = k;
      var cur = open.splice(bi, 1)[0];
      if (cur === goal) break;
      var c = cur % COLS, r = Math.floor(cur / COLS);
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var nc = c + d[0], nr = r + d[1];
        if (!inside(nc, nr)) return;
        var g = st.grid[idx(nc, nr)];
        if (g === WATER || onTrack(st, nc, nr)) return;
        var nx = idx(nc, nr), w = cost[cur] + (g === GRASS ? 1 : 5);
        if (w < cost[nx]) { if (cost[nx] === Infinity) open.push(nx); cost[nx] = w; prev[nx] = cur; }
      });
    }
    var route = [];
    if (cost[goal] < Infinity) for (var x = goal; x !== -1; x = prev[x]) route.unshift([x % COLS, Math.floor(x / COLS)]);
    st.routeKey = key; st.route = route;
    return route;
  }

  // 걸어서 갈 길 (풀 · 레일 위만). done(c, r) 인 칸에 닿으면 끝
  function walkPath(st, from, done) {
    var start = idx(from[0], from[1]), prev = new Int32Array(COLS * ROWS).fill(-2), q = [start], head = 0;
    prev[start] = -1;
    while (head < q.length) {
      var cur = q[head++], c = cur % COLS, r = Math.floor(cur / COLS);
      if (done(c, r)) {
        var path = [];
        for (var x = cur; x !== -1; x = prev[x]) path.unshift([x % COLS, Math.floor(x / COLS)]);
        return path;
      }
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var nc = c + d[0], nr = r + d[1];
        if (blocked(st, nc, nr) || prev[idx(nc, nr)] !== -2) return;
        prev[idx(nc, nr)] = cur; q.push(idx(nc, nr));
      });
    }
    return null;
  }

  function say(st, p, text) { p.say = text; p.sayT = 1.8; }
  function speak(st, text) {   // 가상 친구 중 한 명이 외친다
    var bots = st.players.filter(function (p) { return p.bot; });
    if (bots.length) say(st, bots[Math.floor(st.rnd() * bots.length)], text);
  }

  function move(st, p, dx, dy, dt) {
    var len = Math.hypot(dx, dy);
    if (!len) return;
    var sp = p.speed * dt / Math.max(1, len), R = 0.28;
    var free = function (x, y) {
      return !blocked(st, Math.floor(x - R), Math.floor(y - R)) && !blocked(st, Math.floor(x + R), Math.floor(y - R)) &&
        !blocked(st, Math.floor(x - R), Math.floor(y + R)) && !blocked(st, Math.floor(x + R), Math.floor(y + R));
    };
    if (free(p.x + dx * sp, p.y)) p.x += dx * sp;
    if (free(p.x, p.y + dy * sp)) p.y += dy * sp;
  }

  function nearObstacle(st, p, only) {
    var pc = cellOf(p), best = -1, bd = 1.2;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      var c = pc[0] + d[0], r = pc[1] + d[1];
      if (!inside(c, r) || !isObstacle(st, c, r) || (only != null && idx(c, r) !== only)) return;
      var dd = Math.hypot(c + 0.5 - p.x, r + 0.5 - p.y);
      if (dd < bd) { bd = dd; best = idx(c, r); }
    });
    return best;
  }

  // 누르기: 물자칸 옆이면 레일 들기 → 레일 끝 옆 칸에 서 있으면 깔기. 누르고 있기: 옆 바위 · 나무 치우기
  function act(st, p, press, held, dt, only) {
    if (press) {
      if (dist(p, wagonPos(st)) <= CFG.reach && p.carry < p.carryMax && st.stock > 0) {
        var n = Math.min(st.stock, p.carryMax - p.carry);
        st.stock -= n; p.carry += n;
        return 'take';
      }
      var pc = cellOf(p);
      if (p.carry > 0 && canPlace(st, pc[0], pc[1])) {
        st.track.push(pc); st.trackSet[idx(pc[0], pc[1])] = 1; p.carry--;
        return 'place';
      }
    }
    if (held) {
      var ob = nearObstacle(st, p, only);
      if (ob < 0) { p.clearing = -1; return null; }
      p.clearing = ob;
      st.prog[ob] += dt;
      if (st.prog[ob] >= CFG.clearTime[st.grid[ob]]) {
        st.grid[ob] = GRASS; st.prog[ob] = 0; st.gridVer++; p.clearing = -1;
        return 'clear';
      }
      return 'clearing';
    }
    return null;
  }

  // 가상 친구의 할 일 고르기
  function decide(st, p) {
    var route = plannedRoute(st), next = route[1];
    var ahead = route.slice(1, 10).filter(function (q) { return isObstacle(st, q[0], q[1]); });
    var clearGoal = function (q) { return { type: 'clear', ob: idx(q[0], q[1]) }; };
    if (p.role === 'clear' && ahead.length) return clearGoal(ahead[0]);
    if (p.carry === 0) {
      if (st.stock > 0) return { type: 'take' };
      if (ahead.length) return clearGoal(ahead[0]);
      return { type: 'take' };
    }
    if (next && isObstacle(st, next[0], next[1])) return clearGoal(next);
    if (next) return { type: 'place', cell: next };
    return { type: 'idle' };
  }

  function botStep(st, p, dt) {
    if (p.wait > 0) { p.wait -= dt; return; }
    p.think -= dt;
    if (p.think <= 0 || !p.goal) {
      p.think = 0.3;
      var g = decide(st, p), from = cellOf(p);
      p.goal = g;
      if (g.type === 'take') { var w = cellOf(wagonPos(st)); p.path = walkPath(st, from, function (c, r) { return c === w[0] && r === w[1]; }); }
      else if (g.type === 'place') p.path = walkPath(st, from, function (c, r) { return c === g.cell[0] && r === g.cell[1]; });
      else if (g.type === 'clear') {
        var oc = g.ob % COLS, or = Math.floor(g.ob / COLS);
        p.path = walkPath(st, from, function (c, r) { return Math.abs(c - oc) + Math.abs(r - or) === 1; });
      } else p.path = [];
      if (!p.path) {   // 갇혔다: 옆 장애물부터 치운다
        var ob = nearObstacle(st, p);
        p.goal = ob >= 0 ? { type: 'clear', ob: ob } : { type: 'idle' };
        p.path = [];
      }
    }
    var g2 = p.goal;
    if (g2.type === 'take' && dist(p, wagonPos(st)) <= CFG.reach - 0.1) {
      if (act(st, p, true, false, dt) === 'take') { say(st, p, '레일 챙겼어!'); p.wait = 0.35; p.goal = null; return; }
    }
    if (g2.type === 'place') {
      var pc = cellOf(p);
      if (pc[0] === g2.cell[0] && pc[1] === g2.cell[1] && Math.hypot(pc[0] + 0.5 - p.x, pc[1] + 0.5 - p.y) < 0.35) {
        if (act(st, p, true, false, dt) === 'place') { if (st.rnd() < 0.35) say(st, p, '깔았다!'); p.wait = 0.25; }
        p.goal = null; return;
      }
    }
    if (g2.type === 'clear' && nearObstacle(st, p, g2.ob) === g2.ob) {
      if (p.clearing !== g2.ob) say(st, p, st.grid[g2.ob] === ROCK ? '바위 치울게' : '나무 베는 중');
      if (act(st, p, false, true, dt, g2.ob) === 'clear') p.goal = null;
      return;
    }
    p.clearing = -1;
    // 길 따라 걷기
    while (p.path && p.path.length && Math.hypot(p.path[0][0] + 0.5 - p.x, p.path[0][1] + 0.5 - p.y) < 0.12) p.path.shift();
    if (p.path && p.path.length) move(st, p, p.path[0][0] + 0.5 - p.x, p.path[0][1] + 0.5 - p.y, dt);
    else if (g2.type === 'take') { var wp = wagonPos(st); move(st, p, wp.x - p.x, wp.y - p.y, dt); }
  }

  // 한 틱. input = { mx, my, press, held } (나 = players[0])
  function step(st, dt, input) {
    st.events.length = 0;
    if (st.phase === 'win' || st.phase === 'lose') return st;
    st.t += dt;
    if (st.stock < CFG.stockMax) {
      st.craftT += dt;
      if (st.craftT >= CFG.craftEvery) { st.craftT = 0; st.stock++; }
    }
    if (st.phase === 'countdown') {
      st.countdown -= dt;
      if (st.countdown <= 0) { st.phase = 'run'; st.events.push('go'); }
    } else {
      st.runT += dt;
      st.v = Math.min(CFG.vMax, CFG.v0 + CFG.vRamp * st.runT);
      st.s += st.v * dt;
      var end = trackEnd(st);
      var atStation = end[0] === st.station[0] && end[1] === st.station[1];
      if (st.s >= st.track.length - 1) {
        st.s = st.track.length - 1;
        st.phase = atStation ? 'win' : 'lose';
        st.events.push(st.phase);
        return st;
      }
      if (!atStation) st.minGap = Math.min(st.minGap, gap(st));
      st.warnT -= dt;
      if (!atStation && gap(st) < 2.5 && st.warnT <= 0) { speak(st, '레일 급해!!'); st.warnT = 4; }
    }
    // 코덱스의 시험: 레일 끝이 섬 가운데를 넘으면 앞길에 바위가 솟는다
    if (!st.codexDone && trackEnd(st)[0] >= CFG.codexCol) {
      st.codexDone = true;
      var route = plannedRoute(st), hit = [];
      for (var i = 2; i < route.length - 1 && hit.length < CFG.codexRocks; i++) {
        var q = route[i], here = st.players.some(function (p) { var pc = cellOf(p); return pc[0] === q[0] && pc[1] === q[1]; });
        if (st.grid[idx(q[0], q[1])] === GRASS && !here) { st.grid[idx(q[0], q[1])] = ROCK; hit.push(q); }
      }
      st.gridVer++;
      st.codexHit = hit;
      st.events.push('codex');
      speak(st, '뭐야, 바위가 솟았어!?');
    }
    st.players.forEach(function (p, n) {
      if (p.sayT > 0) p.sayT -= dt;
      if (p.bot) return botStep(st, p, dt);
      if (n === 0 && input) {
        move(st, p, input.mx || 0, input.my || 0, dt);
        var did = act(st, p, input.press, input.held, dt);
        if (did) st.events.push('me-' + did);
      }
    });
    return st;
  }

  // 등급: 가장 아슬아슬했던 순간의 여유(칸)
  function grade(st) {
    if (st.phase !== 'win') return { grade: '-', parts: 0 };
    var g = st.minGap >= 4 ? 'S' : st.minGap >= 2 ? 'A' : 'B';
    return { grade: g, parts: { S: 12, A: 8, B: 4 }[g] };
  }

  DL.Rail = {
    COLS: COLS, ROWS: ROWS, GRASS: GRASS, ROCK: ROCK, TREE: TREE, WATER: WATER, CFG: CFG,
    create: create, step: step, posAt: posAt, wagonPos: wagonPos, gap: gap, canPlace: canPlace,
    plannedRoute: plannedRoute, trackEnd: trackEnd, grade: grade, idx: idx
  };
})();
