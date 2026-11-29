/* coaster-run.js — 롤러코스터 질주 (영균 11/29 "순간순간 목표물을 피하는 느낌 · 속도감 · 점점 빨라지게").
   한 차에 둘이 탄다. 레일은 3갈래. 쓰러진 나무 = 옆 레일로 · 끊긴 레일 = 점프 · 낮은 들보 = 숙이기 · 부품 = 줍기.
   손을 나눈다: 핸들(←→) 한 명 · 점프 · 숙이기(↑↓) 한 명, 역마다 자리를 바꾼다. 역에서 부품 12개면 신호등 하나를 고친다.
   계속 빨라지고, 부딪히면 하트 하나. 하트 0 = 끝. 순수 함수 — node 시험(tests/coaster-run.test.js)과 화면(coaster-3d.js)이 같이 쓴다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var LANES = 3, LANE_X = [-1.7, 0, 1.7];
  var CFG = {
    v0: 11, vMax: 32, accel: 0.22,            // 속도(m/초)와 1초마다 느는 양 — 역을 지날 때도 조금 더
    hearts: 3, invuln: 1.3, crashSlow: 0.8,
    jumpT: 0.6, jumpH: 1.7, duckT: 0.62,      // 점프 · 숙이기 길이(초)
    laneT: 0.14,                              // 옆 레일로 옮기는 시간(초)
    stationEvery: 300, partsNeed: 12, stationBoost: 1.2,
    lookAhead: 150, reaction: 0.3              // 판을 앞쪽 150m 까지 만든다 · 짝이 알아채는 데 걸리는 초
  };
  var ROLES = ['steer', 'hop'];   // 핸들 · 점프와 숙이기

  function create(seed, crew) {
    var st = {
      seed: seed, rnd: DL.data.seeded(seed), t: 0, phase: 'ready', z: 0, v: CFG.v0, dist: 0,
      lane: 1, x: LANE_X[1], jump: 0, duck: 0, hearts: CFG.hearts, invuln: 0, parts: 0, signals: 0,
      nextStation: CFG.stationEvery, rows: [], genZ: 40, events: [],
      players: crew.map(function (m) { return { name: m.name, color: m.color, bot: !!m.bot, sayT: 0, say: '' }; }),
      roles: { steer: 0, hop: 1 },          // 처음엔 내가 핸들, 짝이 점프 · 숙이기
      botSeen: {}
    };
    gen(st);
    return st;
  }

  // 줄 하나 = 같은 z 에 놓인 것들. 언제나 피할 길이 하나는 있다
  function gen(st) {
    var rnd = st.rnd;
    while (st.genZ < st.z + CFG.lookAhead) {
      var v = Math.min(CFG.vMax, st.v + CFG.accel * ((st.genZ - st.z) / Math.max(st.v, 1)));
      var level = Math.min(1, st.dist / 2500 + (st.genZ - st.z) / 20000);
      var roll = rnd(), items = [];
      var lanes = [0, 1, 2];
      if (roll < 0.42) {                                  // 쓰러진 나무 1~2갈래
        var n = rnd() < 0.35 + level * 0.4 ? 2 : 1;
        DL.Coop.shuffle(lanes, rnd).slice(0, n).forEach(function (l) { items.push({ lane: l, kind: 'log' }); });
      } else if (roll < 0.64) {                           // 끊긴 레일: 1~3갈래 (3갈래면 점프 말고 길 없음)
        var g = rnd() < 0.4 ? 3 : rnd() < 0.5 ? 2 : 1;
        DL.Coop.shuffle(lanes, rnd).slice(0, g).forEach(function (l) { items.push({ lane: l, kind: 'gap' }); });
      } else if (roll < 0.82) {                           // 낮은 들보: 세 갈래 모두 — 숙이기
        [0, 1, 2].forEach(function (l) { items.push({ lane: l, kind: 'bar' }); });
      } else {                                            // 나무 하나 + 다른 갈래에 끊긴 레일 (옮기거나 점프)
        DL.Coop.shuffle(lanes, rnd);
        items.push({ lane: lanes[0], kind: 'log' }, { lane: lanes[1], kind: 'gap' });
      }
      st.rows.push({ z: st.genZ, items: items, done: false, id: st.genZ });
      // 다음 줄까지: 빠를수록 멀리 (사람이 알아채고 움직일 시간)
      var space = Math.max(16, v * (1.05 - level * 0.35)) + rnd() * 8;
      // 줄 사이에 부품 한 줄 (한 갈래에 4개)
      if (rnd() < 0.45) {
        var pl = Math.floor(rnd() * LANES);
        for (var k = 1; k <= 4; k++) st.rows.push({ z: st.genZ + space * k / 5, items: [{ lane: pl, kind: 'part' }], done: false, id: st.genZ + k / 10, parts: true });
      }
      st.genZ += space;
    }
    st.rows.sort(function (a, b) { return a.z - b.z; });
  }

  function height(st) { return st.jump > 0 ? CFG.jumpH * Math.sin(Math.PI * (1 - st.jump / CFG.jumpT)) : 0; }
  function laneAt(st) { var best = 0; for (var i = 1; i < LANES; i++) if (Math.abs(LANE_X[i] - st.x) < Math.abs(LANE_X[best] - st.x)) best = i; return best; }
  function say(st, who, text) { var p = st.players[who]; if (p) { p.say = text; p.sayT = 1.4; } }

  // 손 하나 움직이기. who = 그 손을 맡은 사람이어야 한다
  function control(st, who, what) {
    if (st.phase !== 'run') return false;
    var role = what === 'left' || what === 'right' ? 'steer' : 'hop';
    if (st.roles[role] !== who) { st.events.push({ type: 'notmine', who: who, role: role }); return false; }
    if (what === 'left' && st.lane > 0) { st.lane--; st.events.push({ type: 'lane', dir: -1, who: who }); }
    else if (what === 'right' && st.lane < LANES - 1) { st.lane++; st.events.push({ type: 'lane', dir: 1, who: who }); }
    else if (what === 'jump' && st.jump <= 0) { st.jump = CFG.jumpT; st.duck = 0; st.events.push({ type: 'jump', who: who }); }
    else if (what === 'duck' && st.jump <= 0) { st.duck = CFG.duckT; st.events.push({ type: 'duck', who: who }); }
    else return false;
    return true;
  }

  // 갈래 l 이 앞으로 dist m 안에 나무 · 끊긴 레일 없이 비어 있나
  function laneClear(st, l, dist) {
    return !st.rows.some(function (row) {
      var d = row.z - st.z;
      return d > 0 && d < dist && !row.done && row.items.some(function (it) { return it.lane === l && (it.kind === 'log' || it.kind === 'gap'); });
    });
  }

  // 짝(가상 친구): 자기 손만, 알아채는 데 reaction 초. 내 손 차례인 위험은 외쳐 준다
  function bot(st, who) {
    var mine = st.roles.steer === who ? 'steer' : 'hop';
    if (mine === 'steer' && !st.botMoveT) st.botMoveT = 0;
    if (mine === 'steer' && st.t > (st.botMoveT || 0) && laneClear(st, st.lane, st.v * 0.6)) {
      // 위험이 없으면 부품 줄 쪽으로 한 칸 (그 갈래가 비어 있을 때만)
      var part = st.rows.filter(function (row) { return row.parts && !row.done && row.z - st.z > st.v * 0.4 && row.z - st.z < st.v * 1.6; })[0];
      if (part) {
        var pl = part.items[0].lane, nl = st.lane + (pl > st.lane ? 1 : pl < st.lane ? -1 : 0);
        if (nl !== st.lane && laneClear(st, nl, st.v * 0.9)) { st.botMoveT = st.t + 0.35; control(st, who, nl < st.lane ? 'left' : 'right'); }
      }
    }
    var see = st.v * (CFG.reaction + 0.75), act = st.v * (CFG.reaction + 0.18);
    for (var i = 0; i < st.rows.length; i++) {
      var row = st.rows[i], d = row.z - st.z;
      if (d < 0 || row.done || row.parts) continue;
      if (d > see) break;
      var here = row.items.filter(function (it) { return it.lane === st.lane; })[0];
      var key = row.id + ':' + mine;
      if (mine === 'steer') {
        // 핸들: 내 갈래에 나무가 있거나(또는 끊긴 레일인데 다른 길이 있으면) 비어 있는 갈래로
        var blocked = function (l) { return row.items.some(function (it) { return it.lane === l && (it.kind === 'log' || it.kind === 'gap'); }); };
        if (here && here.kind === 'log' && d < st.v * (CFG.reaction + 0.45) && !st.botSeen[key]) {
          var free = [st.lane - 1, st.lane + 1].filter(function (l) { return l >= 0 && l < LANES && !blocked(l); })[0];
          if (free == null) free = [st.lane - 1, st.lane + 1].filter(function (l) { return l >= 0 && l < LANES && !row.items.some(function (it) { return it.lane === l && it.kind === 'log'; }); })[0];
          if (free != null) { st.botSeen[key] = 1; control(st, who, free < st.lane ? 'left' : 'right'); }
        }
        // 짝 손(점프 · 숙이기) 차례인 위험을 외쳐 준다
        if (here && (here.kind === 'gap' || here.kind === 'bar') && !st.botSeen[key + 'call']) { st.botSeen[key + 'call'] = 1; say(st, who, here.kind === 'gap' ? '점프!' : '숙여!'); }
      } else {
        if (here && (here.kind === 'gap' || here.kind === 'bar') && d < act && !st.botSeen[key]) {
          st.botSeen[key] = 1; control(st, who, here.kind === 'gap' ? 'jump' : 'duck');
        }
        if (here && here.kind === 'log' && !st.botSeen[key + 'call']) {
          st.botSeen[key + 'call'] = 1;
          var left = st.lane > 0 && !row.items.some(function (it) { return it.lane === st.lane - 1 && it.kind === 'log'; });
          say(st, who, left ? '왼쪽으로!' : '오른쪽으로!');
        }
      }
    }
  }

  // 한 틱. input = { left, right, jump, duck } (눌린 순간만 true) — 나 = players[0]
  function step(st, dt, input) {
    st.events.length = 0;
    if (st.phase !== 'run') return st;
    st.t += dt;
    st.v = Math.min(CFG.vMax, st.v + CFG.accel * dt);
    var z0 = st.z;
    st.z += st.v * dt; st.dist = st.z;
    if (input) ['left', 'right', 'jump', 'duck'].forEach(function (k) { if (input[k]) control(st, 0, k); });
    st.players.forEach(function (p, i) { if (p.sayT > 0) p.sayT -= dt; if (p.bot) bot(st, i); });
    var target = LANE_X[st.lane];
    st.x += (target - st.x) * Math.min(1, dt / CFG.laneT * 2.2);
    if (st.jump > 0) st.jump = Math.max(0, st.jump - dt);
    if (st.duck > 0) st.duck = Math.max(0, st.duck - dt);
    if (st.invuln > 0) st.invuln -= dt;

    // 지나간 줄 판정
    var lane = laneAt(st), h = height(st);
    st.rows.forEach(function (row) {
      if (row.done || row.z > st.z || row.z <= z0 - 0.001) return;
      row.done = true;
      row.items.forEach(function (it) {
        if (it.lane !== lane) return;
        if (it.kind === 'part') { if (h < 1.2) { st.parts++; st.events.push({ type: 'part', n: st.parts }); } return; }
        var safe = it.kind === 'log' ? false : it.kind === 'gap' ? h > 0.25 : st.duck > 0;
        if (safe) { st.events.push({ type: 'dodge', kind: it.kind }); return; }
        if (st.invuln > 0) return;
        st.hearts--; st.invuln = CFG.invuln; st.v = Math.max(CFG.v0, st.v * CFG.crashSlow);
        st.events.push({ type: 'crash', kind: it.kind, hearts: st.hearts });
        if (st.hearts <= 0) { st.phase = 'over'; st.events.push({ type: 'over' }); }
      });
    });
    st.rows = st.rows.filter(function (row) { return row.z > st.z - 30; });

    // 역: 부품 8개면 신호등 하나 고침. 그리고 자리 바꾸기
    if (st.z >= st.nextStation) {
      var fixed = st.parts >= CFG.partsNeed;
      if (fixed) { st.parts -= CFG.partsNeed; st.signals++; }
      st.v = Math.min(CFG.vMax, st.v + CFG.stationBoost);
      st.roles = { steer: st.roles.hop, hop: st.roles.steer };
      st.events.push({ type: 'station', fixed: fixed, n: st.signals, z: st.nextStation, roles: st.roles });
      st.nextStation += CFG.stationEvery;
    }
    gen(st);
    return st;
  }

  function start(st) { if (st.phase === 'ready') { st.phase = 'run'; st.events.push({ type: 'go' }); } }
  function score(st) { return { distance: Math.floor(st.dist), signals: st.signals, parts: st.parts, seconds: st.t, topSpeed: st.v }; }

  DL.CoasterRun = {
    LANES: LANES, LANE_X: LANE_X, CFG: CFG, ROLES: ROLES,
    create: create, start: start, step: step, control: control, height: height, laneAt: laneAt, score: score
  };
})();
