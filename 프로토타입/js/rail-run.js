/* rail-run.js — 롤러코스터 레일 깔기, 끝없이 (영균 11/29 "롤러코스터로 피벗 · 3D · 탁탁탁 치고 나가는 느낌").
   열차는 멈추지 않고 오른쪽으로 간다. 맵은 앞쪽에 구간(16칸)씩 새로 생기고, 구간 끝마다 역이 있다 — 역에 닿으면 신호등 하나.
   바위는 3번 · 나무는 2번 두드려 부순다. 부수면 그 재료가 물자칸으로 가서 레일 +1. 늘 둘이(나 + 짝 한 명).
   레일이 끝나면 탈선. 순수 함수 — node 시험(tests/rail-run.test.js)과 화면(rail-3d.js)이 같이 쓴다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var ROWS = 9, CHUNK = 16;
  var GRASS = 0, ROCK = 1, TREE = 2, WATER = 3;
  var CFG = {
    startRails: 6, countdown: 3,
    stock0: 3, stockMax: 6, craftEvery: 3.4,        // 물자칸: 처음 3개, 3.4초마다 1개, 6개까지 (부수면 +1, 꽉 차도 받음)
    carryMax: 3, botCarryMax: 2,
    v0: 0.4, vStep: 0.04, vMax: 0.85,               // 열차 속도(칸/초) — 역마다 빨라진다 (tests/rail-run.test.js 로 맞춤)
    playerSpeed: 5.2, botSpeed: 3.8, reach: 1.35,
    hits: { 1: 3, 2: 2 },                           // 바위 3번 · 나무 2번
    hitGap: 0.15, holdGap: 0.28, botHitGap: 0.36    // 두드리기 간격(초): 누를 때마다 · 꾹 누르고 있을 때 · 짝
  };
  var STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function key(c, r) { return c * ROWS + r; }

  function create(seed, crew) {
    var st = {
      seed: seed, rnd: DL.data.seeded(seed), t: 0, runT: 0, phase: 'countdown', countdown: CFG.countdown,
      cols: [], hp: {}, stations: [], track: [], trackSet: {}, s: 1, v: CFG.v0, stock: CFG.stock0, craftT: 0,
      signals: 0, minGap: Infinity, gridVer: 0, routeKey: '', route: [], events: [], warnT: 0
    };
    ensure(st, CHUNK * 2);
    var r0 = 4;
    for (var c = 0; c < CFG.startRails; c++) { st.track.push([c, r0]); st.trackSet[key(c, r0)] = 1; }
    var spots = [[2.5, 2.5], [3.5, 6.5]];
    st.players = crew.map(function (m, n) {
      return {
        name: m.name, color: m.color, bot: !!m.bot, role: m.role || 'auto', x: spots[n % 2][0], y: spots[n % 2][1], dir: 0,
        carry: 0, speed: m.bot ? CFG.botSpeed : CFG.playerSpeed, carryMax: m.bot ? CFG.botCarryMax : CFG.carryMax,
        say: '', sayT: 0, think: 0, wait: 0, goal: null, path: [], lastHit: -9, moving: false
      };
    });
    return st;
  }

  // 구간 하나: 바위 · 나무 무더기 · (가끔) 강과 건널 틈 · 끝 칸에 역
  function genChunk(st, k) {
    var rnd = st.rnd, start = k * CHUNK, c, r;
    for (c = 0; c < CHUNK; c++) st.cols.push(new Uint8Array(ROWS));
    var set = function (cc, rr, v) { if (cc >= start && cc < start + CHUNK && rr >= 0 && rr < ROWS) st.cols[cc][rr] = v; };
    var sr = 1 + Math.floor(rnd() * (ROWS - 2)), sc = start + CHUNK - 1;
    var keep = function (cc, rr) {
      return (k === 0 && cc <= 7) || (Math.abs(cc - sc) <= 1 && Math.abs(rr - sr) <= 1);
    };
    if (k >= 1 && rnd() < 0.65) {   // 옛 물길: 1~2칸 너비, 틈 두 곳
      var rc = start + 4 + Math.floor(rnd() * 7), w = rnd() < 0.5 ? 1 : 2;
      var g1 = Math.floor(rnd() * ROWS), g2 = (g1 + 3 + Math.floor(rnd() * (ROWS - 5))) % ROWS;
      for (r = 0; r < ROWS; r++) if (r !== g1 && r !== g2) for (var x = 0; x < w; x++) set(rc + x, r, WATER);
    }
    var density = Math.min(0.26, 0.1 + 0.035 * k);
    var clusters = Math.round(CHUNK * ROWS * density / 3.5);
    for (var n = 0; n < clusters; n++) {
      var type = rnd() < 0.5 ? ROCK : TREE;
      c = start + Math.floor(rnd() * CHUNK); r = Math.floor(rnd() * ROWS);
      var size = 2 + Math.floor(rnd() * 4);
      for (var m = 0; m < size; m++) {
        if (c >= start && c < start + CHUNK && r >= 0 && r < ROWS && st.cols[c][r] === GRASS && !keep(c, r)) {
          st.cols[c][r] = type; st.hp[key(c, r)] = CFG.hits[type];
        }
        if (rnd() < 0.55) c += rnd() < 0.5 ? 1 : -1; else r += rnd() < 0.5 ? 1 : -1;
      }
    }
    for (c = sc - 1; c <= sc + 1; c++) for (r = sr - 1; r <= sr + 1; r++) set(c, r, GRASS);
    st.stations.push({ c: sc, r: sr, n: k + 1, reached: false });
  }
  function ensure(st, c) { while (st.cols.length <= c) genChunk(st, st.cols.length / CHUNK); }

  function cell(st, c, r) {
    if (c < 0 || r < 0 || r >= ROWS) return WATER;
    ensure(st, c);
    return st.cols[c][r];
  }
  function isObstacle(st, c, r) { var g = cell(st, c, r); return g === ROCK || g === TREE; }
  function blocked(st, c, r) { return cell(st, c, r) !== GRASS; }
  function onTrack(st, c, r) { return st.trackSet[key(c, r)] === 1; }
  function stationAt(st, c, r) { for (var i = 0; i < st.stations.length; i++) if (st.stations[i].c === c && st.stations[i].r === r) return st.stations[i]; return null; }
  function trackEnd(st) { return st.track[st.track.length - 1]; }
  function cellOf(p) { return [Math.floor(p.x), Math.floor(p.y)]; }

  function posAt(st, s) {
    s = Math.max(0, Math.min(s, st.track.length - 1));
    var i = Math.floor(s), f = s - i, a = st.track[i], b = st.track[Math.min(i + 1, st.track.length - 1)];
    return { x: a[0] + 0.5 + (b[0] - a[0]) * f, y: a[1] + 0.5 + (b[1] - a[1]) * f };
  }
  function wagonPos(st) { return posAt(st, st.s - 1.15); }
  function gap(st) { return st.track.length - 1 - st.s; }
  // 다음 목표 역: 아직 레일이 닿지 않은 첫 역
  function targetStation(st) {
    for (var i = 0; i < st.stations.length; i++) if (!onTrack(st, st.stations[i].c, st.stations[i].r)) return st.stations[i];
    ensure(st, st.cols.length + CHUNK);
    return targetStation(st);
  }

  function canPlace(st, c, r) {
    if (c < 0 || r < 0 || r >= ROWS || blocked(st, c, r) || onTrack(st, c, r)) return false;
    var e = trackEnd(st);
    return Math.abs(e[0] - c) + Math.abs(e[1] - r) === 1;
  }

  // 레일 끝에서 다음 역까지 깔 길 (풀 1 · 바위/나무 4 · 물과 레일은 못 감). 레일 끝 ~ 역 사이 칸만 본다
  function plannedRoute(st) {
    var k0 = st.track.length + ':' + st.gridVer;
    if (st.routeKey === k0) return st.route;
    var e = trackEnd(st), tgt = targetStation(st);
    var lo = Math.max(0, e[0] - 4), hi = tgt.c + 2;
    var W = hi - lo + 1, N = W * ROWS;
    var idx = function (c, r) { return (c - lo) * ROWS + r; };
    var cost = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), open = [idx(e[0], e[1])];
    cost[open[0]] = 0;
    var goal = idx(tgt.c, tgt.r);
    while (open.length) {
      var bi = 0;
      for (var q = 1; q < open.length; q++) if (cost[open[q]] < cost[open[bi]]) bi = q;
      var cur = open.splice(bi, 1)[0];
      if (cur === goal) break;
      var c = lo + Math.floor(cur / ROWS), r = cur % ROWS;
      for (var d = 0; d < 4; d++) {
        var nc = c + STEPS[d][0], nr = r + STEPS[d][1];
        if (nc < lo || nc > hi || nr < 0 || nr >= ROWS) continue;
        var g = cell(st, nc, nr);
        if (g === WATER || onTrack(st, nc, nr)) continue;
        var ni = idx(nc, nr), w = cost[cur] + (g === GRASS ? 1 : 4);
        if (w < cost[ni]) { if (cost[ni] === Infinity) open.push(ni); cost[ni] = w; prev[ni] = cur; }
      }
    }
    var route = [];
    if (cost[goal] < Infinity) for (var x = goal; x !== -1; x = prev[x]) route.unshift([lo + Math.floor(x / ROWS), x % ROWS]);
    st.routeKey = k0; st.route = route;
    return route;
  }

  // 걸어서 갈 길 (풀 · 레일 위만)
  function walkPath(st, from, done) {
    var lo = Math.max(0, Math.min(from[0], trackEnd(st)[0]) - 10), hi = Math.max(from[0], targetStation(st).c) + 4;
    var idx = function (c, r) { return (c - lo) * ROWS + r; };
    var N = (hi - lo + 1) * ROWS, prev = new Int32Array(N).fill(-2), q = [idx(from[0], from[1])], head = 0;
    if (from[0] < lo || from[0] > hi) return null;
    prev[q[0]] = -1;
    while (head < q.length) {
      var cur = q[head++], c = lo + Math.floor(cur / ROWS), r = cur % ROWS;
      if (done(c, r)) {
        var path = [];
        for (var x = cur; x !== -1; x = prev[x]) path.unshift([lo + Math.floor(x / ROWS), x % ROWS]);
        return path;
      }
      for (var d = 0; d < 4; d++) {
        var nc = c + STEPS[d][0], nr = r + STEPS[d][1];
        if (nc < lo || nc > hi || blocked(st, nc, nr)) continue;
        var ni = idx(nc, nr);
        if (prev[ni] !== -2) continue;
        prev[ni] = cur; q.push(ni);
      }
    }
    return null;
  }

  function say(p, text) { p.say = text; p.sayT = 1.8; }
  function botSay(st, text) { st.players.forEach(function (p) { if (p.bot) say(p, text); }); }

  function move(st, p, dx, dy, dt) {
    var len = Math.hypot(dx, dy);
    p.moving = len > 0;
    if (!len) return;
    p.dir = Math.atan2(dy, dx);
    var sp = p.speed * dt / Math.max(1, len), R = 0.28;
    var free = function (x, y) {
      return !blocked(st, Math.floor(x - R), Math.floor(y - R)) && !blocked(st, Math.floor(x + R), Math.floor(y - R)) &&
        !blocked(st, Math.floor(x - R), Math.floor(y + R)) && !blocked(st, Math.floor(x + R), Math.floor(y + R));
    };
    if (free(p.x + dx * sp, p.y)) p.x += dx * sp;
    if (free(p.x, p.y + dy * sp)) p.y += dy * sp;
  }

  // 바로 옆(앞뒤좌우) 바위 · 나무 — 바라보는 쪽을 먼저
  function nearObstacle(st, p, only) {
    var pc = cellOf(p), best = null, bd = 1.25;
    for (var d = 0; d < 4; d++) {
      var c = pc[0] + STEPS[d][0], r = pc[1] + STEPS[d][1];
      if (!isObstacle(st, c, r) || (only && (only[0] !== c || only[1] !== r))) continue;
      var dd = Math.hypot(c + 0.5 - p.x, r + 0.5 - p.y) - 0.1 * Math.cos(Math.atan2(r + 0.5 - p.y, c + 0.5 - p.x) - p.dir);
      if (dd < bd) { bd = dd; best = [c, r]; }
    }
    return best;
  }

  function hit(st, p, ob) {
    var k = key(ob[0], ob[1]), kind = cell(st, ob[0], ob[1]);
    p.lastHit = st.t;
    p.dir = Math.atan2(ob[1] + 0.5 - p.y, ob[0] + 0.5 - p.x);
    st.hp[k] = (st.hp[k] || CFG.hits[kind]) - 1;
    st.events.push({ type: 'hit', c: ob[0], r: ob[1], kind: kind, left: st.hp[k], who: p });
    if (st.hp[k] > 0) return 'hit';
    st.cols[ob[0]][ob[1]] = GRASS; delete st.hp[k]; st.gridVer++;
    st.stock++;
    st.events.push({ type: 'break', c: ob[0], r: ob[1], kind: kind, who: p });
    return 'break';
  }

  // 누르기: 물자칸 옆이면 레일 들기 → 빛나는 칸이면 깔기 → 옆에 바위 · 나무면 한 번 두드리기. 꾹 누르면 천천히 계속 두드림
  function act(st, p, press, held, only) {
    if (press) {
      var wp = wagonPos(st);
      if (Math.hypot(wp.x - p.x, wp.y - p.y) <= CFG.reach && p.carry < p.carryMax && st.stock > 0) {
        var n = Math.min(st.stock, p.carryMax - p.carry);
        st.stock -= n; p.carry += n;
        st.events.push({ type: 'take', n: n, who: p });
        return 'take';
      }
      var pc = cellOf(p);
      if (p.carry > 0 && canPlace(st, pc[0], pc[1])) {
        st.track.push(pc); st.trackSet[key(pc[0], pc[1])] = 1; p.carry--;
        st.events.push({ type: 'place', c: pc[0], r: pc[1], who: p, station: !!stationAt(st, pc[0], pc[1]) });
        return 'place';
      }
    }
    var ob = (press || held) ? nearObstacle(st, p, only) : null;
    if (!ob) return null;
    var gapNeed = press ? CFG.hitGap : held ? (p.bot ? CFG.botHitGap : CFG.holdGap) : Infinity;
    if (st.t - p.lastHit < gapNeed) return null;
    return hit(st, p, ob);
  }

  // 짝의 할 일 — 나와 일을 나눈다: 내가 부수고 있으면 짝이 날라서 깔고, 내가 레일을 들고 있으면 짝은 레일 끝 근처를 부순다
  function decide(st, p, me) {
    var route = plannedRoute(st), next = route[1];
    var ahead = route.slice(1, 8).filter(function (q) { return isObstacle(st, q[0], q[1]); });
    var role = p.role;
    if (role === 'auto') role = me && me.lastHit > st.t - 2 ? 'lay' : me && me.carry > 0 ? 'gather' : 'lay';
    if (next && isObstacle(st, next[0], next[1]) && p.carry === 0) return { type: 'clear', ob: next };
    if (role === 'gather') {
      var ob = ahead[0] || nearestObstacle(st, p);
      if (ob && !(gap(st) < 2 && st.stock > 0 && p.carry === 0)) return { type: 'clear', ob: ob };
    }
    if (p.carry === 0) return st.stock > 0 || !ahead.length ? { type: 'take' } : { type: 'clear', ob: ahead[0] };
    if (next && !isObstacle(st, next[0], next[1])) return { type: 'place', cell: next };
    return ahead.length ? { type: 'clear', ob: ahead[0] } : { type: 'idle' };
  }
  // 레일 끝 근처(뒤 4칸 ~ 앞 5칸)에서 가장 가까운 바위 · 나무 — 부수면 레일 재료
  function nearestObstacle(st, p) {
    var e = trackEnd(st), best = null, bd = Infinity;
    for (var c = Math.max(0, e[0] - 4); c <= e[0] + 5; c++) for (var r = 0; r < ROWS; r++) {
      if (!isObstacle(st, c, r)) continue;
      var d = Math.hypot(c + 0.5 - p.x, r + 0.5 - p.y);
      if (d < bd) { bd = d; best = [c, r]; }
    }
    return best;
  }

  function botStep(st, p, dt) {
    if (p.wait > 0) { p.wait -= dt; p.moving = false; return; }
    p.think -= dt;
    if (p.think <= 0 || !p.goal) {
      p.think = 0.3;
      var g = decide(st, p, st.players[0]), from = cellOf(p);
      p.goal = g;
      if (g.type === 'take') { var w = cellOf(wagonPos(st)); p.path = walkPath(st, from, function (c, r) { return Math.abs(c - w[0]) + Math.abs(r - w[1]) <= 1; }); }
      else if (g.type === 'place') p.path = walkPath(st, from, function (c, r) { return c === g.cell[0] && r === g.cell[1]; });
      else if (g.type === 'clear') p.path = walkPath(st, from, function (c, r) { return Math.abs(c - g.ob[0]) + Math.abs(r - g.ob[1]) === 1; });
      else p.path = [];
      if (!p.path) { var ob = nearObstacle(st, p); p.goal = ob ? { type: 'clear', ob: ob } : { type: 'idle' }; p.path = []; }
      else if (p.path.length > 1) p.path.shift();   // 지금 선 칸은 빼고 다음 칸으로 (안 빼면 0.3초마다 칸 가운데로 되돌아가 제자리걸음)
    }
    var g2 = p.goal;
    if (g2.type === 'take') {
      var wp = wagonPos(st);
      if (Math.hypot(wp.x - p.x, wp.y - p.y) <= CFG.reach - 0.1) {
        if (act(st, p, true, false) === 'take') { if (st.rnd() < 0.5) say(p, '레일 챙겼어!'); p.wait = 0.3; p.goal = null; }
        p.moving = false;
        return;
      }
    }
    if (g2.type === 'place') {
      var pc = cellOf(p);
      if (pc[0] === g2.cell[0] && pc[1] === g2.cell[1] && Math.hypot(pc[0] + 0.5 - p.x, pc[1] + 0.5 - p.y) < 0.3) {
        act(st, p, true, false); p.wait = 0.2; p.goal = null; p.moving = false;
        return;
      }
    }
    if (g2.type === 'clear' && isObstacle(st, g2.ob[0], g2.ob[1])) {
      var ob2 = nearObstacle(st, p, g2.ob);
      if (ob2) {
        p.moving = false;
        if (act(st, p, false, true, g2.ob) === 'break') { p.goal = null; if (st.rnd() < 0.5) say(p, '뚫었다!'); }
        return;
      }
    } else if (g2.type === 'clear') p.goal = null;
    while (p.path && p.path.length && Math.hypot(p.path[0][0] + 0.5 - p.x, p.path[0][1] + 0.5 - p.y) < 0.12) p.path.shift();
    if (p.path && p.path.length) move(st, p, p.path[0][0] + 0.5 - p.x, p.path[0][1] + 0.5 - p.y, dt);
    else if (g2.type === 'take') { var w2 = wagonPos(st); move(st, p, w2.x - p.x, w2.y - p.y, dt); }
    else p.moving = false;
  }

  // 한 틱. input = { mx, my, press, held } (나 = players[0])
  function step(st, dt, input) {
    st.events.length = 0;
    if (st.phase === 'lose') return st;
    st.t += dt;
    st.craftT += dt;
    if (st.craftT >= CFG.craftEvery) { st.craftT = 0; if (st.stock < CFG.stockMax) { st.stock++; st.events.push({ type: 'craft' }); } }
    if (st.phase === 'countdown') {
      st.countdown -= dt;
      if (st.countdown <= 0) { st.phase = 'run'; st.events.push({ type: 'go' }); }
    } else {
      st.runT += dt;
      var before = Math.floor(st.s);
      st.s += st.v * dt;
      for (var i = before + 1; i <= Math.min(Math.floor(st.s), st.track.length - 1); i++) {
        var sta = stationAt(st, st.track[i][0], st.track[i][1]);
        if (sta && !sta.reached) {
          sta.reached = true; st.signals++;
          st.v = Math.min(CFG.vMax, st.v + CFG.vStep);
          st.events.push({ type: 'station', n: st.signals, c: sta.c, r: sta.r });
          botSay(st, ['역 도착!', '신호등 켜졌다!', '좋아, 다음 역!'][st.signals % 3]);
        }
      }
      if (st.s >= st.track.length - 1) {
        st.s = st.track.length - 1; st.phase = 'lose';
        st.events.push({ type: 'derail' });
        return st;
      }
      st.minGap = Math.min(st.minGap, gap(st));
      st.warnT -= dt;
      if (gap(st) < 2.5 && st.warnT <= 0) { botSay(st, '레일 급해!!'); st.warnT = 4; }
    }
    ensure(st, trackEnd(st)[0] + CHUNK + 4);
    st.players.forEach(function (p, n) {
      if (p.sayT > 0) p.sayT -= dt;
      if (p.bot) return botStep(st, p, dt);
      if (n === 0 && input) { move(st, p, input.mx || 0, input.my || 0, dt); act(st, p, input.press, input.held); }
    });
    return st;
  }

  function score(st) { return { signals: st.signals, distance: trackEnd(st)[0], seconds: st.runT }; }

  DL.RailRun = {
    ROWS: ROWS, CHUNK: CHUNK, GRASS: GRASS, ROCK: ROCK, TREE: TREE, WATER: WATER, CFG: CFG,
    create: create, step: step, cell: cell, posAt: posAt, wagonPos: wagonPos, gap: gap, canPlace: canPlace,
    plannedRoute: plannedRoute, targetStation: targetStation, trackEnd: trackEnd, stationAt: stationAt, score: score, key: key
  };
})();
