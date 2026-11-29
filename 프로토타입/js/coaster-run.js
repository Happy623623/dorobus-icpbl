/* coaster-run.js — 롤러코스터 레일 질주 (영균 11/29 "둘 다 놓고 부수기, 눈치로" · 11/30 "좌우로만 · 스피디 · 리듬감 · 누가 더 오래 가나").
   코스터는 멈추지 않고 앞으로(줄 번호 z 가 커지는 쪽) 달린다. 판은 7칸 너비, 앞쪽으로 끝없이 생긴다.
   둘 다 커서가 레일 맨 앞줄(레일 끝 바로 앞 줄)에 붙어 있고 ←→ 로만 움직인다. Space 한 번 = 한 박자:
     커서 칸이 바위 · 나무면 탁(바위 3번 · 나무 2번) · 풀이고 레일 끝 바로 앞이나 비스듬히 옆이면 레일 한 칸.
   레일은 한 줄에 한 칸씩 앞으로 — 비스듬히 놓으면 길이 그쪽으로 꺾인다. 레일이 끝나면 탈선 = 끝, 점수는 간 거리.
   음악 박자가 속도를 따라 빨라진다. 박자에 맞춰 치면 '딱!' — 두 배로 세게 치고, 이어지면 콤보.
   역(구간마다 한 칸)을 지나면 신호등 하나(섬 롤러코스터 단계와 잇는다). 손은 나누지 않는다 — 누가 뭘 할지는 눈치.
   순수 함수 — node 시험(tests/coaster-run.test.js)과 화면(coaster-3d.js)이 같이 쓴다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var COLS = 7, CHUNK = 18;
  var GRASS = 0, ROCK = 1, TREE = 2, WATER = 3;
  var CFG = {
    startRails: 4, countdown: 3, hits: { 1: 3, 2: 2 },        // 두드릴 횟수: 바위 3 · 나무 2
    v0: 0.8, accel: 0.012, vMax: 3.6, stationBoost: 0.05,      // 코스터 속도(줄/초)
    bpm0: 92, bpm1: 168, beatWin: 0.1,                        // 박자: 속도 따라 92 → 168, 앞뒤 0.1초 안이면 '딱'
    actGap: 0.08, moveRepeat: 0.1, meters: 4,                  // 한 줄 = 4m
    maxAhead: 8, botLayGap: 2.5, turnCost: 0.2,                 // 코스터보다 8줄 넘게 앞서 못 놓음 · 짝은 여유가 2.5줄 아래일 때만 놓음 · 꺾을 때 덤 비용(지그재그 줄임)
    botAct: 0.34, botMove: 0.14,                                // 짝 손 빠르기(초)
    dens0: 0.22, densK: 0.04, densMax: 0.45                    // 바위 · 나무 빽빽함: 구간마다 늘어남
  };

  function key(x, z) { return z * COLS + x; }

  function create(seed, crew) {
    var st = {
      seed: seed, rnd: DL.data.seeded(seed), t: 0, runT: 0, phase: 'ready', countdown: CFG.countdown,
      rows: [], hp: {}, stations: [], track: [], trackSet: {}, s: 1, v: CFG.v0,
      beat: 0, beats: 0, combo: 0, bestCombo: 0, signals: 0, minGap: Infinity, events: []
    };
    ensure(st, CHUNK * 2);
    for (var z = 0; z < CFG.startRails; z++) { st.track.push([3, z]); st.trackSet[key(3, z)] = 1; }
    st.players = crew.map(function (m, i) {
      return { name: m.name, color: m.color, bot: !!m.bot, role: m.role || 'auto', x: i ? 4 : 3, z: CFG.startRails, lastAct: -9, lastKind: '', moveT: 0, say: '', sayT: 0 };
    });
    return st;
  }

  // 구간: 바위 · 나무 무더기, (가끔) 옛 물길이 가로로 — 건널 틈 1~2곳, 끝 줄에 역
  function genChunk(st, k) {
    var rnd = st.rnd, z0 = k * CHUNK, x, z;
    for (z = 0; z < CHUNK; z++) st.rows.push(new Uint8Array(COLS));
    var sx = 1 + Math.floor(rnd() * (COLS - 2)), sz = z0 + CHUNK - 1;
    var keep = function (xx, zz) { return (k === 0 && zz <= 6) || (Math.abs(xx - sx) <= 1 && zz >= sz - 2); };
    if (k >= 1 && rnd() < 0.65) {
      var wz = z0 + 5 + Math.floor(rnd() * 7), gaps = [Math.floor(rnd() * COLS)];
      if (rnd() < 0.5) gaps.push((gaps[0] + 2 + Math.floor(rnd() * 3)) % COLS);
      for (x = 0; x < COLS; x++) if (gaps.indexOf(x) < 0) st.rows[wz][x] = WATER;
    }
    var density = Math.min(CFG.densMax, CFG.dens0 + CFG.densK * k);
    var clusters = Math.round(COLS * CHUNK * density / 3);
    for (var n = 0; n < clusters; n++) {
      var type = rnd() < 0.5 ? ROCK : TREE;
      x = Math.floor(rnd() * COLS); z = z0 + Math.floor(rnd() * CHUNK);
      var size = 2 + Math.floor(rnd() * 3);
      for (var m = 0; m < size; m++) {
        if (x >= 0 && x < COLS && z >= z0 && z < z0 + CHUNK && st.rows[z][x] === GRASS && !keep(x, z)) { st.rows[z][x] = type; st.hp[key(x, z)] = CFG.hits[type]; }
        if (rnd() < 0.6) x += rnd() < 0.5 ? 1 : -1; else z += 1;
      }
    }
    st.stations.push({ x: sx, z: sz, n: k + 1, reached: false });
  }
  function ensure(st, z) { while (st.rows.length <= z) genChunk(st, st.rows.length / CHUNK); }

  function cell(st, x, z) { if (x < 0 || x >= COLS || z < 0) return WATER; ensure(st, z); return st.rows[z][x]; }
  function isObstacle(st, x, z) { var g = cell(st, x, z); return g === ROCK || g === TREE; }
  function onTrack(st, x, z) { return st.trackSet[key(x, z)] === 1; }
  function trackEnd(st) { return st.track[st.track.length - 1]; }
  function frontRow(st) { return trackEnd(st)[1] + 1; }
  function stationAt(st, x, z) { for (var i = 0; i < st.stations.length; i++) if (st.stations[i].x === x && st.stations[i].z === z) return st.stations[i]; return null; }
  function nextStation(st) { var e = trackEnd(st); for (var i = 0; i < st.stations.length; i++) if (st.stations[i].z > e[1]) return st.stations[i]; return null; }
  function posAt(st, s) {
    s = Math.max(0, Math.min(s, st.track.length - 1));
    var i = Math.floor(s), f = s - i, a = st.track[i], b = st.track[Math.min(i + 1, st.track.length - 1)];
    return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f };
  }
  function gap(st) { return st.track.length - 1 - st.s; }
  function meters(st) { return Math.max(0, Math.floor((st.s - 1) * CFG.meters)); }
  function speedK(st) { return (st.v - CFG.v0) / (CFG.vMax - CFG.v0); }
  function bpm(st) { return CFG.bpm0 + (CFG.bpm1 - CFG.bpm0) * speedK(st); }
  // 지금이 박자 앞뒤 beatWin 초 안인가
  function onBeat(st) { var f = st.beat - Math.round(st.beat); return Math.abs(f) * 60 / bpm(st) <= CFG.beatWin; }

  // 레일을 놓을 수 있는 칸: 맨 앞줄 · 레일 끝 바로 앞이나 비스듬히 옆 · 풀 · 코스터보다 maxAhead 줄 넘게 앞서지 않음
  function canPlace(st, x, z) {
    var e = trackEnd(st);
    return z === e[1] + 1 && Math.abs(x - e[0]) <= 1 && cell(st, x, z) === GRASS && gap(st) < CFG.maxAhead;
  }

  // 앞 몇 줄을 내다본 가장 좋은 길 (줄마다 한 칸, 옆으로는 한 칸씩 · 풀 1 · 바위/나무는 칠 횟수만큼 · 물은 못 감 · 역을 지나면 덤)
  function plannedRoute(st, rows) {
    var e = trackEnd(st), H = rows || 12, sta = nextStation(st);
    var cost = [], prev = [], z, x, d;
    for (z = 0; z <= H; z++) { cost.push(new Float64Array(COLS).fill(Infinity)); prev.push(new Int8Array(COLS).fill(-1)); }
    cost[0][e[0]] = 0;
    for (z = 1; z <= H; z++) for (x = 0; x < COLS; x++) {
      var g = cell(st, x, e[1] + z); if (g === WATER) continue;
      var w = g === GRASS ? 1 : 1 + (st.hp[key(x, e[1] + z)] || CFG.hits[g]) * 0.9;
      if (sta && sta.x === x && sta.z === e[1] + z) w -= 6;
      for (d = -1; d <= 1; d++) {
        var px = x - d; if (px < 0 || px >= COLS || cost[z - 1][px] === Infinity) continue;
        var wt = w + (d ? CFG.turnCost : 0);
        if (cost[z - 1][px] + wt < cost[z][x]) { cost[z][x] = cost[z - 1][px] + wt; prev[z][x] = px; }
      }
    }
    for (var h = H; h >= 1; h--) {          // 끝까지 못 가면 갈 수 있는 가장 먼 줄까지
      var bx = -1; for (x = 0; x < COLS; x++) if (cost[h][x] < Infinity && (bx < 0 || cost[h][x] < cost[h][bx])) bx = x;
      if (bx < 0) continue;
      var route = []; for (z = h, x = bx; z >= 1; x = prev[z][x], z--) route.unshift([x, e[1] + z]);
      return route;
    }
    return [];
  }

  function say(p, text) { p.say = text; p.sayT = 1.5; }

  // Space 한 번: 커서 칸에 탁 / 레일 한 칸
  function act(st, p) {
    if (st.t - p.lastAct < CFG.actGap) return null;
    var z = frontRow(st), x = p.x, g = cell(st, x, z), beat = onBeat(st);
    p.lastAct = st.t;
    var res = null;
    if (g === ROCK || g === TREE) {
      p.lastKind = 'hit';
      var k = key(x, z); st.hp[k] = (st.hp[k] || CFG.hits[g]) - (beat ? 2 : 1);
      st.events.push({ type: 'hit', x: x, z: z, kind: g, left: Math.max(0, st.hp[k]), who: p, beat: beat });
      res = 'hit';
      if (st.hp[k] <= 0) {
        st.rows[z][x] = GRASS; delete st.hp[k];
        st.events.push({ type: 'break', x: x, z: z, kind: g, who: p });
        res = 'break';
      }
    } else if (canPlace(st, x, z)) {
      st.track.push([x, z]); st.trackSet[key(x, z)] = 1; p.lastKind = 'lay';
      st.events.push({ type: 'place', x: x, z: z, who: p, beat: beat, station: !!stationAt(st, x, z) });
      res = 'place';
    } else {
      st.events.push({ type: g === WATER ? 'water' : g === GRASS && Math.abs(x - trackEnd(st)[0]) <= 1 ? 'ahead' : 'far', who: p });
      return null;
    }
    if (beat) { st.combo++; st.bestCombo = Math.max(st.bestCombo, st.combo); } else st.combo = 0;
    return res;
  }

  function moveCursor(st, p, dx) {
    var nx = Math.max(0, Math.min(COLS - 1, p.x + dx));
    if (nx === p.x) return false;
    p.x = nx; return true;
  }

  // 짝(가상 친구) — 돕는 쪽: 레일은 여유가 바닥날 때(또는 내가 부수느라 바쁠 때)만 놓고, 평소엔 길을 막을 다음 바위 · 나무 칸에 먼저 가서 기다렸다 부순다.
  // 혼자 앞서 깔아 버리면 내가 할 일이 없다(영균 11/30 "왜 지 혼자 앞으로 가는데")
  function decide(st, p, me) {
    var R = frontRow(st), route = plannedRoute(st), next = route[0];
    var meLaying = me && !me.bot && me.lastKind === 'lay' && st.t - me.lastAct < 1.0;
    var meHitting = me && !me.bot && me.lastKind === 'hit' && st.t - me.lastAct < 1.0;
    if (!next) return null;
    var go = { x: next[0], wait: false };                                      // 놓거나, 막혔으면 거기를 친다
    if (p.role === 'lay' || isObstacle(st, next[0], next[1])) return go;       // 길이 막혔으면 같이 두드린다(두 배)
    if (gap(st) < CFG.botLayGap && !meLaying) return go;                       // 급할 때만 놓는다
    if (meHitting && gap(st) < CFG.botLayGap + 1.5) return go;
    for (var i = 1; i < route.length && i < 5; i++) if (isObstacle(st, route[i][0], route[i][1])) return { x: route[i][0], wait: true };   // 다음에 막을 칸으로 미리 가서 기다림
    return null;
  }
  function botStep(st, p, dt, me) {
    p.moveT -= dt;
    if (p.moveT > 0) return;
    var tx = decide(st, p, me);
    if (tx == null) { p.moveT = 0.12; return; }
    if (tx.x !== p.x) { moveCursor(st, p, Math.sign(tx.x - p.x)); p.moveT = CFG.botMove; return; }
    if (tx.wait && !isObstacle(st, p.x, frontRow(st))) { p.moveT = 0.1; return; }   // 바위가 앞줄에 올 때까지 기다린다
    var r = act(st, p);
    p.moveT = CFG.botAct;
    if (r === 'break' && st.rnd() < 0.35) say(p, '뚫었다!');
  }

  // 한 틱. input = { dx (눌린 순간 -1 · 1), act (Space 눌린 순간) } — 나 = players[0]
  function step(st, dt, input) {
    st.events.length = 0;
    if (st.phase === 'ready' || st.phase === 'over') return st;
    st.t += dt;
    var b0 = Math.floor(st.beat);
    st.beat += dt * bpm(st) / 60;
    if (Math.floor(st.beat) > b0) { st.beats++; st.events.push({ type: 'beat', n: st.beats }); }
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
    ensure(st, frontRow(st) + CHUNK);
    var me = st.players[0], R = frontRow(st);
    st.players.forEach(function (p, n) {
      p.z = R;
      if (p.sayT > 0) p.sayT -= dt;
      if (p.bot) return botStep(st, p, dt, me);
      if (n === 0 && input) {
        if (input.dx) moveCursor(st, p, input.dx);
        if (input.act) act(st, p);
      }
    });
    return st;
  }

  function start(st) { if (st.phase === 'ready') st.phase = 'countdown'; }
  function score(st) { return { meters: meters(st), signals: st.signals, bestCombo: st.bestCombo, rows: trackEnd(st)[1], seconds: st.runT, topSpeed: st.v }; }

  DL.CoasterRun = {
    COLS: COLS, CHUNK: CHUNK, GRASS: GRASS, ROCK: ROCK, TREE: TREE, WATER: WATER, CFG: CFG,
    create: create, start: start, step: step, cell: cell, posAt: posAt, gap: gap, canPlace: canPlace, trackEnd: trackEnd, frontRow: frontRow,
    stationAt: stationAt, nextStation: nextStation, plannedRoute: plannedRoute, score: score, key: key, isObstacle: isObstacle,
    meters: meters, speedK: speedK, bpm: bpm, onBeat: onBeat
  };
})();
