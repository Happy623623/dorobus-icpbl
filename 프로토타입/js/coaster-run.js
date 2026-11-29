/* coaster-run.js — 롤러코스터 레일 질주 (영균 11/29 "좌우로 길 놓기 · 속도감 · 점점 빨라짐 · 둘 다 놓고 부수기, 눈치로 협동").
   코스터는 멈추지 않고 앞으로(줄 번호 z 가 커지는 쪽) 달린다. 판은 7칸 너비, 앞쪽으로 끝없이 생긴다.
   둘이 각자 커서를 움직여(←↑→↓) Space 로 그 칸에 — 레일 끝 바로 옆이면 레일을 놓고(재료 1), 바위 · 나무면 탁 두드린다(바위 3번 · 나무 2번).
   부수면 재료가 생긴다(바위 2 · 나무 1). Space 를 누른 채 커서를 옮기면 연달아. 레일이 끝나면 탈선.
   역(구간마다 한 칸)을 레일로 이어 코스터가 지나가면 신호등 하나. 손은 나누지 않는다 — 누가 뭘 할지는 눈치.
   순수 함수 — node 시험(tests/coaster-run.test.js)과 화면(coaster-3d.js)이 같이 쓴다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var COLS = 7, CHUNK = 18;
  var GRASS = 0, ROCK = 1, TREE = 2, WATER = 3;
  var CFG = {
    startRails: 4, countdown: 3, stock0: 4, regen: 4.0,        // 재료: 처음 4개, 4초마다 1개
    gain: { 1: 2, 2: 1 }, hits: { 1: 3, 2: 2 },              // 부수면 재료: 바위 2 · 나무 1 / 두드릴 횟수
    v0: 0.75, accel: 0.012, vMax: 2.6, stationBoost: 0.06,   // 코스터 속도(칸/초)
    hitGap: 0.12, holdHitGap: 0.2, moveRepeat: 0.11,
    view: 15                                                  // 커서가 갈 수 있는 앞쪽 줄 수
  };
  var DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1]];

  function key(x, z) { return z * COLS + x; }

  function create(seed, crew) {
    var st = {
      seed: seed, rnd: DL.data.seeded(seed), t: 0, runT: 0, phase: 'ready', countdown: CFG.countdown,
      rows: [], hp: {}, stations: [], track: [], trackSet: {}, s: 1, v: CFG.v0, stock: CFG.stock0, regenT: 0,
      signals: 0, minGap: Infinity, gridVer: 0, routeKey: '', route: [], events: []
    };
    ensure(st, CHUNK * 2);
    for (var z = 0; z < CFG.startRails; z++) { st.track.push([3, z]); st.trackSet[key(3, z)] = 1; }
    st.players = crew.map(function (m, i) {
      return { name: m.name, color: m.color, bot: !!m.bot, role: m.role || 'auto', x: i ? 4 : 3, z: CFG.startRails + (i ? 1 : 0), lastAct: -9, lastKind: '', moveT: 0, say: '', sayT: 0, goal: null };
    });
    return st;
  }

  // 구간: 바위 · 나무 무더기, (가끔) 옛 물길이 가로로 — 건널 틈 1~2곳, 끝 줄에 역
  function genChunk(st, k) {
    var rnd = st.rnd, z0 = k * CHUNK, x, z;
    for (z = 0; z < CHUNK; z++) st.rows.push(new Uint8Array(COLS));
    var sx = Math.floor(rnd() * COLS), sz = z0 + CHUNK - 1;
    var keep = function (xx, zz) { return (k === 0 && zz <= 7) || (Math.abs(xx - sx) <= 1 && Math.abs(zz - sz) <= 1); };
    if (k >= 1 && rnd() < 0.6) {
      var wz = z0 + 4 + Math.floor(rnd() * 8), gaps = [Math.floor(rnd() * COLS)];
      if (rnd() < 0.5) gaps.push((gaps[0] + 2 + Math.floor(rnd() * 3)) % COLS);
      for (x = 0; x < COLS; x++) if (gaps.indexOf(x) < 0) st.rows[wz][x] = WATER;
    }
    var density = Math.min(0.3, 0.13 + 0.03 * k);
    var clusters = Math.round(COLS * CHUNK * density / 3);
    for (var n = 0; n < clusters; n++) {
      var type = rnd() < 0.5 ? ROCK : TREE;
      x = Math.floor(rnd() * COLS); z = z0 + Math.floor(rnd() * CHUNK);
      var size = 2 + Math.floor(rnd() * 3);
      for (var m = 0; m < size; m++) {
        if (x >= 0 && x < COLS && z >= z0 && z < z0 + CHUNK && st.rows[z][x] === GRASS && !keep(x, z)) { st.rows[z][x] = type; st.hp[key(x, z)] = CFG.hits[type]; }
        if (rnd() < 0.5) x += rnd() < 0.5 ? 1 : -1; else z += rnd() < 0.5 ? 1 : -1;
      }
    }
    for (x = sx - 1; x <= sx + 1; x++) for (z = sz - 1; z <= sz + 1; z++) if (x >= 0 && x < COLS && z >= z0 && z < z0 + CHUNK) st.rows[z][x] = GRASS;
    st.stations.push({ x: sx, z: sz, n: k + 1, reached: false });
  }
  function ensure(st, z) { while (st.rows.length <= z) genChunk(st, st.rows.length / CHUNK); }

  function cell(st, x, z) { if (x < 0 || x >= COLS || z < 0) return WATER; ensure(st, z); return st.rows[z][x]; }
  function isObstacle(st, x, z) { var g = cell(st, x, z); return g === ROCK || g === TREE; }
  function onTrack(st, x, z) { return st.trackSet[key(x, z)] === 1; }
  function trackEnd(st) { return st.track[st.track.length - 1]; }
  function stationAt(st, x, z) { for (var i = 0; i < st.stations.length; i++) if (st.stations[i].x === x && st.stations[i].z === z) return st.stations[i]; return null; }
  function targetStation(st) {
    for (var i = 0; i < st.stations.length; i++) if (!onTrack(st, st.stations[i].x, st.stations[i].z)) return st.stations[i];
    ensure(st, st.rows.length + CHUNK); return targetStation(st);
  }
  function posAt(st, s) {
    s = Math.max(0, Math.min(s, st.track.length - 1));
    var i = Math.floor(s), f = s - i, a = st.track[i], b = st.track[Math.min(i + 1, st.track.length - 1)];
    return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f };
  }
  function gap(st) { return st.track.length - 1 - st.s; }

  // 레일을 놓을 수 있는 칸: 레일 끝의 앞 · 왼쪽 · 오른쪽(뒤로는 안 감) · 풀 · 레일 없음
  function canPlace(st, x, z) {
    if (cell(st, x, z) !== GRASS || onTrack(st, x, z)) return false;
    var e = trackEnd(st);
    return z >= e[1] && Math.abs(e[0] - x) + Math.abs(e[1] - z) === 1;
  }

  // 레일 끝에서 다음 역까지 놓을 길 (풀 1 · 바위/나무 3 · 물 · 레일은 못 감 · 뒤로는 안 감)
  function plannedRoute(st) {
    var k0 = st.track.length + ':' + st.gridVer;
    if (st.routeKey === k0) return st.route;
    var e = trackEnd(st), tgt = targetStation(st), lo = e[1], hi = tgt.z + 1, H = hi - lo + 1;
    var id = function (x, z) { return (z - lo) * COLS + x; };
    var cost = new Float64Array(H * COLS).fill(Infinity), prev = new Int32Array(H * COLS).fill(-1), open = [id(e[0], e[1])];
    cost[open[0]] = 0;
    var goal = id(tgt.x, tgt.z);
    while (open.length) {
      var bi = 0; for (var q = 1; q < open.length; q++) if (cost[open[q]] < cost[open[bi]]) bi = q;
      var cur = open.splice(bi, 1)[0]; if (cur === goal) break;
      var x = cur % COLS, z = lo + Math.floor(cur / COLS);
      for (var d = 0; d < 3; d++) {
        var nx = x + DIRS[d][0], nz = z + DIRS[d][1];
        if (nx < 0 || nx >= COLS || nz > hi) continue;
        var g = cell(st, nx, nz); if (g === WATER || onTrack(st, nx, nz)) continue;
        var ni = id(nx, nz), w = cost[cur] + (g === GRASS ? 1 : 3);
        if (w < cost[ni]) { if (cost[ni] === Infinity) open.push(ni); cost[ni] = w; prev[ni] = cur; }
      }
    }
    var route = [];
    if (cost[goal] < Infinity) for (var p = goal; p !== -1; p = prev[p]) route.unshift([p % COLS, lo + Math.floor(p / COLS)]);
    st.routeKey = k0; st.route = route;
    return route;
  }

  function say(p, text) { p.say = text; p.sayT = 1.5; }

  // Space 한 번(또는 누른 채 지나감): 그 칸에 놓기 · 두드리기
  function act(st, p, hold) {
    var x = p.x, z = p.z, g = cell(st, x, z);
    if (g === ROCK || g === TREE) {
      if (st.t - p.lastAct < (hold ? CFG.holdHitGap : CFG.hitGap)) return null;
      p.lastAct = st.t; p.lastKind = 'hit';
      var k = key(x, z); st.hp[k] = (st.hp[k] || CFG.hits[g]) - 1;
      st.events.push({ type: 'hit', x: x, z: z, kind: g, left: st.hp[k], who: p });
      if (st.hp[k] > 0) return 'hit';
      st.rows[z][x] = GRASS; delete st.hp[k]; st.gridVer++; st.stock += CFG.gain[g];
      st.events.push({ type: 'break', x: x, z: z, kind: g, gain: CFG.gain[g], who: p });
      return 'break';
    }
    if (canPlace(st, x, z)) {
      if (st.stock <= 0) { if (!hold) st.events.push({ type: 'nostock', who: p }); return null; }
      st.stock--; st.track.push([x, z]); st.trackSet[key(x, z)] = 1; p.lastAct = st.t; p.lastKind = 'lay';
      st.events.push({ type: 'place', x: x, z: z, who: p, station: !!stationAt(st, x, z) });
      return 'place';
    }
    return null;
  }

  function moveCursor(st, p, dx, dz) {
    var e = trackEnd(st), base = Math.floor(st.s);
    var nx = Math.max(0, Math.min(COLS - 1, p.x + dx));
    var nz = Math.max(st.track[Math.max(0, base)][1] - 1, Math.min(e[1] + CFG.view, p.z + dz));
    if (nx === p.x && nz === p.z) return false;
    p.x = nx; p.z = nz;
    return true;
  }

  // 짝(가상 친구) — 눈치: 내가 레일 끝에서 놓고 있으면 앞길을 부수고, 내가 부수고 있으면 놓는다. 급하면 무조건 놓는다
  function decide(st, p, me) {
    var route = plannedRoute(st), next = route[1];
    var ahead = route.slice(1, 9).filter(function (c) { return isObstacle(st, c[0], c[1]); });
    var e = trackEnd(st);
    var meLaying = me && !me.bot && (me.lastKind === 'lay' && st.t - me.lastAct < 1.2 || Math.abs(me.x - e[0]) + Math.abs(me.z - e[1]) <= 1);
    var meHitting = me && !me.bot && me.lastKind === 'hit' && st.t - me.lastAct < 1.2;
    var lay = next && !isObstacle(st, next[0], next[1]) && st.stock > 0 ? { type: 'lay', at: next } : null;
    var clear = next && isObstacle(st, next[0], next[1]) ? { type: 'hit', at: next } : ahead[0] ? { type: 'hit', at: ahead[0] } : nearestObstacle(st, p);
    if (p.role === 'lay') return lay || clear || { type: 'idle' };
    if (p.role === 'hit') return (st.stock <= 0 && lay) || clear || lay || { type: 'idle' };
    if (gap(st) < 1.6 && lay && !meLaying) return lay;
    if (meLaying) return clear || { type: 'idle' };
    if (meHitting) return lay || clear || { type: 'idle' };
    if (st.stock <= 1) return clear || { type: 'idle' };
    return lay || clear || { type: 'idle' };
  }
  function nearestObstacle(st, p) {
    var e = trackEnd(st), best = null, bd = Infinity;
    for (var z = e[1]; z <= e[1] + 6; z++) for (var x = 0; x < COLS; x++) {
      if (!isObstacle(st, x, z)) continue;
      var d = Math.abs(x - p.x) + Math.abs(z - p.z) + Math.abs(x - e[0]) * 0.5;
      if (d < bd) { bd = d; best = { type: 'hit', at: [x, z] }; }
    }
    return best;
  }
  function botStep(st, p, dt, me) {
    p.moveT -= dt;
    if (p.moveT > 0) return;
    var g = decide(st, p, me);
    p.goal = g;
    if (g.type === 'idle') { p.moveT = 0.15; return; }
    var dx = g.at[0] - p.x, dz = g.at[1] - p.z;
    if (dx || dz) {
      var horiz = Math.abs(dx) >= Math.abs(dz);
      moveCursor(st, p, horiz ? Math.sign(dx) : 0, horiz ? 0 : Math.sign(dz));
      p.moveT = CFG.moveRepeat * 1.25;
      return;
    }
    var r = act(st, p, false);
    p.moveT = r === 'hit' ? CFG.holdHitGap + 0.04 : 0.16;
    if (r === 'break' && st.rnd() < 0.4) say(p, '뚫었다!');
  }

  // 한 틱. input = { dx, dz (눌린 순간 한 칸), act (눌린 순간), hold (누르고 있음) } — 나 = players[0]
  function step(st, dt, input) {
    st.events.length = 0;
    if (st.phase === 'ready' || st.phase === 'over') return st;
    st.t += dt;
    st.regenT += dt;
    if (st.regenT >= CFG.regen) { st.regenT = 0; st.stock++; st.events.push({ type: 'regen' }); }
    if (st.phase === 'countdown') {
      st.countdown -= dt;
      if (st.countdown <= 0) { st.phase = 'run'; st.events.push({ type: 'go' }); }
    } else {
      st.runT += dt;
      st.v = Math.min(CFG.vMax, st.v + CFG.accel * dt);
      var before = Math.floor(st.s);
      st.s += st.v * dt;
      for (var i = before + 1; i <= Math.min(Math.floor(st.s), st.track.length - 1); i++) {
        var sta = stationAt(st, st.track[i][0], st.track[i][1]);
        if (sta && !sta.reached) {
          sta.reached = true; st.signals++; st.v = Math.min(CFG.vMax, st.v + CFG.stationBoost);
          st.events.push({ type: 'station', n: st.signals, x: sta.x, z: sta.z });
          st.players.forEach(function (p) { if (p.bot) say(p, ['역이다!', '신호등 켜졌어!', '좋아, 다음 역!'][st.signals % 3]); });
        }
      }
      if (st.s >= st.track.length - 1) { st.s = st.track.length - 1; st.phase = 'over'; st.events.push({ type: 'derail' }); return st; }
      st.minGap = Math.min(st.minGap, gap(st));
    }
    ensure(st, trackEnd(st)[1] + CHUNK);
    var me = st.players[0];
    st.players.forEach(function (p, n) {
      if (p.sayT > 0) p.sayT -= dt;
      var minZ = st.track[Math.max(0, Math.floor(st.s))][1] - 1;   // 코스터에 밀려 뒤처진 커서는 따라온다
      if (p.z < minZ) p.z = minZ;
      if (p.bot) return botStep(st, p, dt, me);
      if (n === 0 && input) {
        var moved = (input.dx || input.dz) ? moveCursor(st, p, input.dx || 0, input.dz || 0) : false;
        if (input.act || (input.hold && (moved || isObstacle(st, p.x, p.z)))) act(st, p, !input.act);
      }
    });
    return st;
  }

  function start(st) { if (st.phase === 'ready') st.phase = 'countdown'; }
  function score(st) { return { signals: st.signals, rows: trackEnd(st)[1], seconds: st.runT, topSpeed: st.v }; }

  DL.CoasterRun = {
    COLS: COLS, CHUNK: CHUNK, GRASS: GRASS, ROCK: ROCK, TREE: TREE, WATER: WATER, CFG: CFG,
    create: create, start: start, step: step, cell: cell, posAt: posAt, gap: gap, canPlace: canPlace, trackEnd: trackEnd,
    stationAt: stationAt, plannedRoute: plannedRoute, targetStation: targetStation, score: score, key: key, isObstacle: isObstacle
  };
})();
