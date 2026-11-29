/* coaster-run.js — 롤러코스터 레일 나르기 규칙 (영균 11/30 "옆 시점 · 높이 5칸 · 레일은 정해진 개수 · 뒤에서 뜯어 앞에 놓기 · 일꾼 둘").
   옆에서 본다. 화면 가로 = 앞으로(z 가 커지는 쪽, 왼쪽 → 오른쪽), 세로 = 높이 h 0..4 (0 = 땅 바로 위). 레일은 늘 나무 기둥으로 땅에 선다.
   레일 = 칸 [z, h] 의 줄. 다음 칸은 z+1 에 h-1 · h · h+1 (내리막 · 평지 · 오르막). 코스터는 그 위를 v (칸/초) 로 달린다.
     기본 속도는 점점 오른다 vBase(t) = vMax - (vMax - v0)·e^(-t/tau). 내리막은 빨라지고 오르막은 느려진다(롤러코스터의 맛).
     레일 끝(맨 앞 칸)에 닿으면 탈선 = 끝. 점수 = 간 거리(한 칸 = 6m) + 신호등.
   레일 조각은 정해진 개수뿐(CFG.rails). 코스터가 다 지나간 맨 뒤 칸만 뜯을 수 있다 — 뒤에서 뜯어 들고 가서 앞에 놓는다(레일 줄은 앞뒤가 열린 줄).
   일꾼 둘(나 = players[0] · 민서 = players[1])은 레일 위를 ←→ 로 걷는다(뒤 끝 ~ 앞 끝). 하나가 레일 3개까지 머리에 인다.
     뒤 끝에서 Space = 뜯기 · 앞 끝에서 ↑ 오르막 · Space 평지 · ↓ 내리막. 둘이 같은 칸이나 옆 칸이면 앞(머리 쪽)에 있는 쪽으로 레일이 저절로 넘어간다(이어 나르기).
   장애물은 높이마다(땅 h0~1 나무 · 매표소 / 가운데 h2 깃발 줄 · 다른 놀이기구 / 위 h3~4 풍선 · 새). 늘 지나갈 길이 하나는 남는다(만들 때 길을 먼저 깔고 그 칸은 비움).
   역 = 구간마다 한 칸(z, h) 승강장. 코스터가 지나가면 신호등 하나.
   짝(민서) 눈치: 내가 앞 끝에 있으면 뒤에서 날라다 주고, 내가 뒤로 가거나 들고 오면 앞을 지키며 놓는다. 내가 손을 놓으면 혼자 다 한다.
   순수 함수 — node 시험(tests/coaster-run.test.js)과 화면(coaster-3d.js)이 같이 쓴다. 박자 판정 · 연속 콤보는 없다(영균이 뺌). */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var LEVELS = 5, CHUNK = 20, MAXC = 3;
  var CFG = {
    rails: 10, startH: 1, countdown: 3, meters: 6, clear: 5,     // 레일 10개 · 처음엔 h1 에 곧게 · 앞 5칸은 비움
    v0: 0.95, vMax: 2.1, tau: 160, down: 1.35, up: 0.7, inertia: 3, // 속도(칸/초) · 내리막 ×1.35 · 오르막 ×0.7 · 속도가 따라붙는 빠르기
    train: 1.3, carGap: 0.62,                                   // 차 3칸이 차지하는 길이 — 마지막 차까지 지나간 칸만 뜯는다
    walk: 6, carrySlow: 0.1, act: 0.06, handT: 0.09,            // 걷기 6칸/초 · 하나 들 때마다 10% 느려짐 · 이어 나르기 한 개에 0.09초
    botAct: 0.16, active: 6,                                    // 짝 손 빠르기 · 내가 6초 손을 놓으면 '없는 사람'으로 친다
    dens0: 0.42, densK: 0.05, densMax: 0.8,                     // 장애물: 구간 칸 수 × 빽빽함, 구간마다 늘어남
    stationBonus: 30, look: 14
  };
  var KINDS = {                                                 // 장애물 종류 = 차지하는 높이 · 폭
    tree: { h: [0, 1], w: 1 }, booth: { h: [0, 0], w: 2 },
    flags: { h: [2, 2], w: 3 }, ride: { h: [2, 2], w: 2 },
    balloons: { h: [3, 4], w: 1 }, bird: { h: [4, 4], w: 1 }, birdLow: { h: [3, 3], w: 1 }
  };

  function clampH(h) { return Math.max(0, Math.min(LEVELS - 1, h)); }

  function create(seed, crew) {
    var st = {
      seed: seed, rnd: DL.data.seeded(seed), t: 0, runT: 0, phase: 'ready', countdown: CFG.countdown,
      mask: [], pathH: [], obstacles: [], stations: [], track: [], cz: 1.5, v: 0, dist: 0,
      signals: 0, topV: 0, events: [], lastHand: -9, chunks: 0
    };
    ensure(st, CHUNK * 2);
    for (var z = 0; z < CFG.rails; z++) st.track.push([z, CFG.startH]);
    var head = CFG.rails - 1;
    st.players = crew.map(function (m, i) {
      return {
        name: m.name, color: m.color, bot: !!m.bot, role: m.role || 'auto', act: m.act || CFG.botAct, walk: m.walk || CFG.walk, think: m.think || 0,
        z: i === 0 ? head : 3, carry: 0, dir: 0, dirT: -9, lastAct: -9, lastInput: -99, cur: 'back', curT: 0, want: null, thinkT: 0, say: '', sayT: 0
      };
    });
    return st;
  }

  /* ───────── 구간 만들기: 길을 먼저 그어 놓고(그 칸은 비움) 장애물을 흩뿌린다 → 늘 지나갈 길이 있다 ───────── */
  function genChunk(st) {
    var k = st.chunks++, rnd = st.rnd, z0 = k * CHUNK, z, h;
    for (z = z0; z < z0 + CHUNK; z++) st.mask[z] = 0;
    h = z0 > 0 ? st.pathH[z0 - 1] : CFG.startH;
    var safe = CFG.rails + CFG.clear;
    for (z = z0; z < z0 + CHUNK; z++) {
      if (z >= safe) { var r = rnd(); if (r < 0.3) h -= 1; else if (r < 0.6) h += 1; h = clampH(h); }
      st.pathH[z] = h;
    }
    var zs = k === 0 ? z0 + CHUNK - 3 : z0 + 8 + Math.floor(rnd() * (CHUNK - 10));
    st.stations.push({ z: zs, h: st.pathH[zs], n: k + 1, reached: false });
    var dens = Math.min(CFG.densMax, CFG.dens0 + CFG.densK * k), count = Math.round(CHUNK * dens);
    var names = ['tree', 'tree', 'booth', 'flags', 'ride', 'balloons', 'bird', 'birdLow'];
    for (var n = 0, tries = 0; n < count && tries < count * 6; tries++) {
      var kind = names[Math.floor(rnd() * names.length)], K = KINDS[kind];
      var za = z0 + Math.floor(rnd() * CHUNK);
      if (za < safe || za + K.w > z0 + CHUNK) continue;
      var ok = true, bits = 0;
      for (h = K.h[0]; h <= K.h[1]; h++) bits |= 1 << h;
      for (z = za; z < za + K.w && ok; z++) {
        if (st.mask[z] & bits) ok = false;
        if (bits & (1 << st.pathH[z])) ok = false;                 // 길 칸은 비워 둔다
        if (z === zs) ok = false;                                  // 역 칸 둘레는 비워 둔다
      }
      if (!ok) continue;
      for (z = za; z < za + K.w; z++) st.mask[z] |= bits;
      st.obstacles.push({ kind: kind, z0: za, z1: za + K.w - 1, h0: K.h[0], h1: K.h[1], id: st.obstacles.length });
      n++;
    }
  }
  function ensure(st, z) { while (st.mask.length <= z) genChunk(st); }

  function blocked(st, z, h) { if (h < 0 || h >= LEVELS) return true; ensure(st, z); return !!(st.mask[z] & (1 << h)); }
  function tailZ(st) { return st.track[0][0]; }
  function head(st) { return st.track[st.track.length - 1]; }
  function headZ(st) { return head(st)[0]; }
  function nodeAt(st, z) { var i = z - tailZ(st); return i >= 0 && i < st.track.length ? st.track[i] : null; }
  function hAt(st, z) {                                            // 레일 높이(칸 사이는 이어서)
    var t0 = tailZ(st), n = st.track.length;
    var f = Math.max(0, Math.min(n - 1, z - t0)), i = Math.min(n - 2, Math.floor(f));
    if (n < 2) return st.track[0][1];
    return st.track[i][1] + (st.track[i + 1][1] - st.track[i][1]) * (f - i);
  }
  function slopeAt(st, z) { var a = nodeAt(st, Math.floor(z)), b = nodeAt(st, Math.floor(z) + 1); return a && b ? b[1] - a[1] : 0; }
  function stationAt(st, z, h) { for (var i = 0; i < st.stations.length; i++) if (st.stations[i].z === z && (h == null || st.stations[i].h === h)) return st.stations[i]; return null; }
  function nextStation(st) { var hz = headZ(st); for (var i = 0; i < st.stations.length; i++) if (st.stations[i].z > hz && !st.stations[i].reached) return st.stations[i]; return null; }
  function gap(st) { return headZ(st) - st.cz; }
  function meters(st) { return Math.max(0, Math.floor(st.dist * CFG.meters)); }
  function speedAt(t) { return CFG.vMax - (CFG.vMax - CFG.v0) * Math.exp(-t / CFG.tau); }
  function speedK(st) { return Math.max(0, Math.min(1, (st.v - CFG.v0) / (CFG.vMax - CFG.v0))); }
  function slopeK(d) { return d < 0 ? CFG.down : d > 0 ? CFG.up : 1; }
  function cellOf(p) { return Math.round(p.z); }
  function atTail(st, p) { return cellOf(p) === tailZ(st); }
  function atHead(st, p) { return cellOf(p) === headZ(st); }
  function canPick(st) { return st.track.length > 2 && st.cz - CFG.train >= tailZ(st) + 1; }
  function pickable(st) { return Math.max(0, Math.min(st.track.length - 2, Math.floor(st.cz - CFG.train - tailZ(st)))); }
  function railsTotal(st) { return st.track.length + st.players.reduce(function (s, p) { return s + p.carry; }, 0); }
  // 앞 끝에 d(-1 내리막 · 0 평지 · 1 오르막) 로 놓을 수 있나 → { ok, why }
  function placeCheck(st, d) {
    var e = head(st), h = e[1] + d;
    if (h < 0 || h >= LEVELS) return { ok: false, why: 'edge', z: e[0] + 1, h: h };
    if (blocked(st, e[0] + 1, h)) return { ok: false, why: 'blocked', z: e[0] + 1, h: h };
    return { ok: true, z: e[0] + 1, h: h };
  }
  function active(st, p) { return !p.bot ? st.t - p.lastInput < CFG.active : true; }

  /* ───────── 길 보기(높이 DP): 막다른 길을 피하고 · 역을 지나고 · 여유 있으면 내리막 · 모자라면 오르막(코스터를 늦춘다) ───────── */
  function plan(st, look) {
    var e = head(st), H = look || CFG.look, z0 = e[0], k, h, d;
    ensure(st, z0 + H + 1);
    var val = [];
    for (k = 0; k <= H; k++) val.push(new Float64Array(LEVELS).fill(-Infinity));
    for (h = 0; h < LEVELS; h++) if (!blocked(st, z0 + H, h)) val[H][h] = 0;
    for (k = H - 1; k >= 1; k--) for (h = 0; h < LEVELS; h++) {
      if (blocked(st, z0 + k, h)) continue;
      var best = -Infinity;
      for (d = -1; d <= 1; d++) if (h + d >= 0 && h + d < LEVELS && val[k + 1][h + d] > best) best = val[k + 1][h + d];
      if (best === -Infinity) continue;
      var s = stationAt(st, z0 + k, h);
      val[k][h] = best + (s && !s.reached ? CFG.stationBonus : 0) - 0.04 * Math.abs(h - 2);
    }
    var g = gap(st), pick = null, top = -Infinity;
    for (d = -1; d <= 1; d++) {
      var hh = e[1] + d; if (hh < 0 || hh >= LEVELS || val[1][hh] === -Infinity) continue;
      var pref = g > 4.5 ? -d * 0.6 : g < 3 ? d * 0.6 : 0;          // 여유 있으면 내리막(빨라져도 됨) · 모자라면 오르막(늦춘다)
      var sc = val[1][hh] + pref;
      if (sc > top) { top = sc; pick = d; }
    }
    if (pick == null) for (d = -1; d <= 1; d++) if (placeCheck(st, d).ok) { pick = d; break; }   // 다 막혀 보이면 놓을 수 있는 아무 칸
    return pick;
  }
  // 앞 칸들에서 지나갈 수 있는 높이(테스트 · 화면 경고용): reach[k] = 비트
  function reachable(st, fromZ, fromH, cols) {
    var out = [], cur = 1 << fromH;
    for (var k = 1; k <= cols; k++) {
      var nx = 0;
      for (var h = 0; h < LEVELS; h++) if (cur & (1 << h)) for (var d = -1; d <= 1; d++) { var hh = h + d; if (hh >= 0 && hh < LEVELS && !blocked(st, fromZ + k, hh)) nx |= 1 << hh; }
      out.push(nx); cur = nx;
    }
    return out;
  }

  function say(p, text) { p.say = text; p.sayT = 1.3; }

  /* ───────── 손: 뜯기 · 놓기 ───────── */
  function pick(st, p) {
    if (!atTail(st, p)) { st.events.push({ type: 'nope', why: 'middle', who: p }); return false; }
    if (p.carry >= MAXC) { st.events.push({ type: 'nope', why: 'full', who: p }); return false; }
    if (!canPick(st)) { st.events.push({ type: 'nope', why: 'notyet', who: p }); return false; }
    var t = st.track.shift();
    p.carry++; p.lastAct = st.t;
    st.players.forEach(function (q) { if (q.z < tailZ(st)) q.z = tailZ(st); });
    st.events.push({ type: 'pick', z: t[0], h: t[1], who: p, carry: p.carry });
    return true;
  }
  function place(st, p, d) {
    if (!atHead(st, p)) { st.events.push({ type: 'nope', why: 'middle', who: p }); return false; }
    if (p.carry <= 0) { st.events.push({ type: 'nope', why: 'empty', who: p }); return false; }
    var c = placeCheck(st, d);
    if (!c.ok) { st.events.push({ type: 'nope', why: c.why, who: p, z: c.z, h: c.h, d: d }); return false; }
    st.track.push([c.z, c.h]);
    p.carry--; p.lastAct = st.t; p.z = c.z;                          // 놓은 조각 위로 한 칸 폴짝
    st.events.push({ type: 'place', z: c.z, h: c.h, d: d, who: p, gap: gap(st), station: !!stationAt(st, c.z, c.h) });
    return true;
  }

  /* ───────── 짝 눈치: 지금 나는 뒤에서 나르는 사람(back)인가, 앞을 지키는 사람(front)인가 ───────── */
  function roleFor(st, p, other) {
    if (p.role !== 'auto') return p.role;
    if (!other || !active(st, other)) return 'back';                 // 내가 손을 놓으면 혼자 다 한다(뒤에서 뜯어 앞에 놓기)
    var hz = headZ(st), goingBack = other.dir < 0 && st.t - other.dirT < 0.7;
    var otherRole = other.bot ? (other.role === 'auto' ? other.cur : other.role) : null;
    if (otherRole) return otherRole === 'back' ? 'front' : 'back';
    if (other.z >= hz - 1.5) return 'back';                           // 내가 앞 끝 → 짝은 뒤에서 날라다 준다
    if (goingBack || other.carry > 0 || other.z <= tailZ(st) + 1.5) return 'front';   // 내가 뒤로 가거나 들고 오면 → 짝은 앞을 지킨다
    return 'back';
  }
  function gives(st, p) { return !p.bot || p.cur === 'back'; }
  function accepts(st, p) { return p.bot ? p.cur === 'front' || p.cur === 'lay' : active(st, p); }

  function botTarget(st, p, other) {
    var tz = tailZ(st), hz = headZ(st), g = gap(st);
    var spd = p.walk * (1 - CFG.carrySlow * p.carry);
    var recv = other && other.z > p.z + 0.05 && accepts(st, other) && other.carry < MAXC ? other : null;
    if (p.cur === 'front' || p.cur === 'lay') {
      if (p.carry > 0) return { z: hz, lay: true };
      var meet = p.cur === 'front' && other && gives(st, other) && other.z < p.z && other.carry > 0 && (other.bot ? other.task === 'deliver' : other.dir > 0 || other.carry >= MAXC);
      if (meet && g > 1.5) return { z: Math.max(other.z + 0.9, tz) };                                  // 들고 오는 사람을 마중 — 만나는 곳에서 받는다
      if (p.cur === 'front' && other && other.carry > 0 && g > 2.5) return { z: Math.min(hz, Math.max(tz, (tz + hz) / 2 + 1)) };   // 뒤에서 모으는 중이면 가운데에서 기다린다
      return { z: hz };
    }
    // back: 뒤 끝에서 뜯어(3개까지) 앞으로. 급하면(코스터가 먼저 앞 끝에 닿을 것 같으면) 들고 있는 만큼만 들고 간다
    if (!p.task) p.task = p.carry > 0 ? 'deliver' : 'fetch';
    if (p.task === 'deliver' && p.carry === 0) p.task = 'fetch';
    if (p.task === 'fetch' && p.carry > 0) {
      var urgent = g / Math.max(0.3, st.v) < (hz - p.z) / spd + 0.8;
      var waitNext = pickable(st) > 0 ? 0 : (tz + 1 + CFG.train - st.cz) / Math.max(0.3, st.v);   // 다음 조각을 뜯을 수 있을 때까지
      if (p.carry >= MAXC || urgent || (atTail(st, p) && waitNext > (p.carry >= 2 ? 0.6 : 1.6))) p.task = 'deliver';
    }
    if (p.task === 'fetch') return { z: tz, pick: true };
    if (recv && recv.z >= hz - 1.5 && g > 1) return { z: Math.max(Math.min(p.z, hz), recv.z - 1) };   // 앞 끝 사람에게 건넨다(옆 칸까지만 간다)
    if (recv && recv.cur === 'front') return { z: Math.min(hz, recv.z) };
    return { z: hz, lay: true };
  }
  function botStep(st, p, dt, other) {
    var r = roleFor(st, p, other);
    if (r !== p.cur) { p.curT += dt; if (p.curT > 0.4 || p.cur == null) { p.cur = r; p.curT = 0; p.task = null; } } else p.curT = 0;
    var T = botTarget(st, p, other);
    var spd = p.walk * (1 - CFG.carrySlow * p.carry), dz = T.z - p.z;
    if (Math.abs(dz) > 0.02) { var mv = Math.sign(dz) * Math.min(Math.abs(dz), spd * dt); p.z += mv; p.dir = Math.sign(mv); p.dirT = st.t; }
    if (st.t - p.lastAct < p.act) return;
    if (T.pick && atTail(st, p) && p.carry < MAXC && canPick(st)) { pick(st, p); if (p.carry >= MAXC) p.task = 'deliver'; return; }
    if (T.lay && atHead(st, p) && p.carry > 0) {
      var otherLays = other && accepts(st, other) && atHead(st, other);
      if (p.cur === 'back' && otherLays && gap(st) > 1.2) return;     // 내가 앞에서 놓고 있으면 짝은 혼자 앞서 놓지 않는다
      var d = plan(st);
      if (d != null && place(st, p, d)) { if (st.rnd() < 0.08) say(p, ['좋아!', '하나 더!', '놓았어!'][Math.floor(st.rnd() * 3)]); }
      else p.lastAct = st.t;
    }
  }

  // 이어 나르기: 같은 칸 · 옆 칸이면 앞(머리 쪽) 사람에게 하나씩
  function handoff(st) {
    if (st.t - st.lastHand < CFG.handT) return;
    var a = st.players[0], b = st.players[1]; if (!a || !b) return;
    if (Math.abs(cellOf(a) - cellOf(b)) > 1 || Math.abs(a.z - b.z) < 0.05) return;
    var giver = a.z < b.z ? a : b, recv = giver === a ? b : a;
    if (giver.carry <= 0 || recv.carry >= MAXC || !gives(st, giver) || !accepts(st, recv)) return;
    giver.carry--; recv.carry++; st.lastHand = st.t;
    st.events.push({ type: 'handoff', from: giver, to: recv });
  }

  /* ───────── 한 틱. input = { walk: -1 · 0 · 1 (누르고 있는 동안), up, down, space (눌린 순간) } — 나 = players[0] ───────── */
  function step(st, dt, input) {
    st.events.length = 0;
    if (st.phase === 'ready' || st.phase === 'over') return st;
    st.t += dt;
    if (st.phase === 'countdown') {
      st.countdown -= dt;
      if (st.countdown <= 0) { st.phase = 'run'; st.v = CFG.v0; st.events.push({ type: 'go' }); }
    } else {
      st.runT += dt;
      var d0 = slopeAt(st, st.cz), want = speedAt(st.runT) * slopeK(d0);
      st.v += (want - st.v) * Math.min(1, dt * CFG.inertia);
      st.topV = Math.max(st.topV, st.v);
      var before = Math.floor(st.cz);
      st.cz += st.v * dt; st.dist += st.v * dt;
      for (var z = before + 1; z <= Math.floor(st.cz); z++) {
        var nd = nodeAt(st, z); if (!nd) continue;
        var sta = stationAt(st, z, nd[1]);
        if (sta && !sta.reached) {
          sta.reached = true; st.signals++;
          st.events.push({ type: 'station', n: st.signals, z: z, h: nd[1] });
          st.players.forEach(function (p) { if (p.bot) say(p, ['역이다!', '신호등 켜졌어!', '좋아, 다음 역!'][st.signals % 3]); });
        }
        var d1 = slopeAt(st, z);
        if (d1 < 0 && st.v > 1.1) st.events.push({ type: 'whee', z: z });
      }
      if (st.cz >= headZ(st)) { st.cz = headZ(st); st.phase = 'over'; st.events.push({ type: 'derail', z: st.cz }); return st; }
    }
    ensure(st, headZ(st) + CHUNK);
    var me = st.players[0], tz = tailZ(st), hz = headZ(st);
    st.players.forEach(function (p, n) {
      if (p.sayT > 0) p.sayT -= dt;
      var other = st.players[1 - n];
      if (p.bot) botStep(st, p, dt, other);
      else if (n === 0 && input) {
        if (input.walk || input.up || input.down || input.space) p.lastInput = st.t;
        if (input.walk) {
          var spd = p.walk * (1 - CFG.carrySlow * p.carry), nz = Math.max(tailZ(st), Math.min(headZ(st), p.z + input.walk * spd * dt));
          if (nz !== p.z) { p.dir = input.walk; p.dirT = st.t; }
          p.z = nz;
        }
        if (st.t - p.lastAct >= CFG.act) {
          if (input.up) place(st, p, 1);
          else if (input.down) place(st, p, -1);
          else if (input.space) {
            if (atHead(st, p) && p.carry > 0) place(st, p, 0);
            else if (atTail(st, p)) pick(st, p);
            else if (atHead(st, p)) place(st, p, 0);
            else st.events.push({ type: 'nope', why: 'middle', who: p });
          }
        }
      }
      p.z = Math.max(tailZ(st), Math.min(headZ(st), p.z));
    });
    void me; void tz; void hz;
    handoff(st);
    return st;
  }

  function start(st) { if (st.phase === 'ready') st.phase = 'countdown'; }
  function score(st) { return { meters: meters(st), signals: st.signals, seconds: st.runT, topSpeed: st.topV }; }

  DL.CoasterRun = {
    LEVELS: LEVELS, CHUNK: CHUNK, MAXC: MAXC, CFG: CFG, KINDS: KINDS,
    create: create, start: start, step: step, ensure: ensure, blocked: blocked, plan: plan, reachable: reachable,
    tailZ: tailZ, headZ: headZ, head: head, nodeAt: nodeAt, hAt: hAt, slopeAt: slopeAt, gap: gap, meters: meters,
    speedAt: speedAt, speedK: speedK, slopeK: slopeK, canPick: canPick, pickable: pickable, placeCheck: placeCheck,
    atTail: atTail, atHead: atHead, cellOf: cellOf, stationAt: stationAt, nextStation: nextStation, railsTotal: railsTotal,
    pick: pick, place: place, active: active, score: score
  };
})();
