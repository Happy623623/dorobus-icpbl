/* raid-core.js — 월드 보스 「롤롤이」 토벌 규칙(그림 없음, node 에서도 돈다). 그리기 · 소리 · 입력은 raid-3d.js.
   기획/27: 귀여운 폭주 코스터 괴물 · 바닥 공격 범위를 보고 피하기 · QWER 물 스킬 · 2단계에 약점 → 기절 · 3분 안 · 게임 오버 없음.
   좌표: 바닥 x · z (아레나 가운데 0,0 · 반지름 CFG.arenaR). 각도 a 의 앞 = (sin a, cos a) — 바빌론 rotation.y 와 같다.
   DL.RaidCore = { CFG, PATTERNS, create(opts), start(st), step(st, dt), order(st, who, cmd), toBot(st, who), skip(st), result(st), runHp(members),
                   hitTest(tele, x, z, pad), inLine, inCircle, inCone, inDonut, weakPos(boss), estDps(member),
                   quizBank(st?), quizZone(n, x, z), quizSpot(n, i, d), quizBotSpot(n, zone, i), force(st, 'quiz' | 'transform', k),
                   lavaOn(st), lavaAt(x, z, pad), outOfLava(st, x, z, pad) }
                   create(opts): opts.realParty = 진짜 파티 판(문제 은행 = 처음 은행, ops.js quizBank)
   st.events 는 step 마다 새로 찬다: cast · hit · tele · slam · cancel · hurt · down · revive · dodge · stagger · recover · phase2 · enrage ·
   pattern · minion · minionHit · minionDie · say · end · skip · quiz · quizEnd · transform · shrink · burn(용암 웅덩이)
   보스 기믹(기획/31 · 33 · 영균 12/5): 퀴즈 땅 두 번(HP 75% O · X · 변신 뒤 35% 보기 넷 — 정답 칸에 서 있어야 산다) · 2단계 변신(4초 · 경기장 반지름 15 → 13.5 ·
     땅속 용암 굴로 떨어짐 · 내려앉으면 용암 웅덩이 넷 — 위에 서 있으면 데인다).
     싸울 수 있는 반지름은 st.arenaR 하나(줄면 모든 가두기 · 봇 자리 · 정령 자리가 이것을 읽는다). 문제 글은 quizBank(st)(운영자 화면 · 진짜 파티는 처음 은행) — 사건에는 번호(q)만. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var SK = DL.Skills;

  var MV = SK.MOVE;   // 걷기 · 구르기 숫자는 섬과 같은 곳(skills.js MOVE) 하나에서 — 여기서 따로 정하지 않는다
  var CFG = {
    arenaR: 15, playerR: 0.45, bossR: 2.1, speed: MV.speed, botSpeed: 5.7,
    dodgeDist: MV.dodge.dist, dodgeTime: MV.dodge.time, dodgeCd: MV.dodge.cd, dodgeInvuln: MV.dodge.invuln,
    downTime: 5, reviveTime: 1.3, reviveHp: 0.5, autoReviveHp: 0.6, reviveInvuln: 1.5,
    timeMax: 180, targetSeconds: 115, layers: 24,
    critChance: 0.2, critMul: 1.8, dizzyMul: 1.5, weakMul: 1.3, weakR: 1.5, weakBack: 1.75,
    dizzyTime: 5, staggerPer: 0.017, phase2: 0.5, enrage: 0.2, enrageAt: 150,
    minionMax: 6, minionSpeed: 3.0, minionDmg: 90, summonEvery: 15,
    startAng: -3 * Math.PI / 4,  // 파티가 서는 쪽(쿼터뷰 카메라가 비스듬히 45° 에서 보면 보스가 내 바로 위에 보인다)
    // 보스 퀴즈 (기획/31 1절): 나오는 HP · 칸 수마다 시간 · 버프 · 봇 정답률. 칸은 화면 기준 — quizAng = 화면 위쪽(raid-3d 쿼터뷰 카메라가 보는 쪽)
    //   O · X = 화면 왼쪽(O) · 오른쪽(X) 반쪽, 보기 넷 = 화면 네 귀퉁이(1 2 / 3 4). 칸 가운데(글씨 · 봇이 서는 곳)까지 quizSpot
    //   시간은 짧게(영균 12/5 "퀴즈가 너무 길다", 기획/33 3절): O · X 5초 · 보기 넷 6.5초 · 터진 뒤 0.8초 쉬고 다시 싸움
    quizAt: [0.75, 0.35], quizTime: { 2: 5, 4: 6.5 }, quizAfter: 0.8, quizBuff: 10, quizBuffMul: 1.2, quizBotOk: 0.85, quizAng: Math.PI / 4, quizSpot: 7.2,
    // 2단계 변신 (기획/31 2절 · 기획/33 4절): 멈춰서 4초 — 처음 1.2초 바깥 띠가 붉게 깜빡이고 · 반지름 15 → 13.5 로 0.4초 동안 줄며 바깥 사람을 안으로 민다(피해 없음) ·
    //   그 뒤 경기장째 땅속으로 떨어져 용암 굴에 내려앉는다(그림은 raid-3d transformTick)
    transformTime: 4, shrinkWarn: 1.2, shrinkTime: 0.4, arenaR2: 13.5,
    // 2단계 용암 웅덩이 (기획/33 4절): 내려앉은 뒤(변신 끝)부터 · 웅덩이 위에 서 있으면 lavaTick 초마다 lavaBurn × lavaTick 씩 데인다(0 이면 쓰러짐).
    //   자리는 화면 기준(quizAng 위 f · 오른쪽 r)으로 골라 x · z 로 적었다 — 위 가운데(롤롤이 뒤 f 8) · 오른쪽 · 왼쪽 끝(r ±12.6, 용암 바다로 이어짐) · 앞(f −4.8, 파티와 롤롤이 사이).
    //   퀴즈 칸 자리 · 바닥 글씨 · 봇 자리 · 들어오는 자리 · 롤롤이 시작 자리와 겹치지 않는다(tests/raid-core.test.js). 봇은 lavaPad 만큼 떨어져 걷고 선다
    lavaPools: [{ x: 5.7, z: 5.7, r: 2.0 }, { x: 8.9, z: -8.9, r: 2.2 }, { x: -8.9, z: 8.9, r: 2.2 }, { x: -3.4, z: -3.4, r: 1.3 }],
    lavaBurn: 320, lavaTick: 0.25, lavaPad: 0.6
  };
  // 롤롤이 공격 — 이름(화면에 뜨는 말) · 무게(고를 확률) · 피해
  var PATTERNS = {
    charge: { name: '돌진!', weight: 3, dmg: 520 },
    stomp: { name: '바퀴 쿵쿵!', weight: 3, dmg: 330 },
    sweep: { name: '레일 휘두르기!', weight: 3, dmg: 420 },
    loop: { name: '공중 돌기! 가운데로!', weight: 2, dmg: 560 },
    summon: { name: '고장 정령 소환!', weight: 0, dmg: 0 }
  };

  /* ───────── 작은 도구 ───────── */
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hyp(x, z) { return Math.sqrt(x * x + z * z); }
  function angTo(ax, az, bx, bz) { return Math.atan2(bx - ax, bz - az); }
  function angDiff(a, b) { var d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ───────── 바닥 공격 범위 맞음 판정 (pad > 0 이면 범위를 그만큼 넓혀 본다) ───────── */
  function inLine(t, x, z, pad) {
    pad = pad || 0;
    var dx = Math.sin(t.ang), dz = Math.cos(t.ang), rx = x - t.x, rz = z - t.z;
    var along = rx * dx + rz * dz, side = rx * dz - rz * dx;
    return along >= -pad && along <= t.len + pad && Math.abs(side) <= t.width / 2 + pad;
  }
  function inCircle(t, x, z, pad) { return hyp(x - t.x, z - t.z) <= t.r + (pad || 0); }
  function inCone(t, x, z, pad) {
    pad = pad || 0;
    var d = hyp(x - t.x, z - t.z);
    if (d > t.r + pad) return false;
    if (d <= 0.6 + pad) return true;
    return Math.abs(angDiff(angTo(t.x, t.z, x, z), t.ang)) <= t.spread / 2 + pad / d;
  }
  function inDonut(t, x, z, pad) { var d = hyp(x - t.x, z - t.z); return d >= t.r0 && d <= t.r1 + (pad || 0); }   // 가운데 구멍은 넓혀 보지 않는다(공정하게)
  function hitTest(t, x, z, pad) {
    return t.shape === 'line' ? inLine(t, x, z, pad) : t.shape === 'circle' ? inCircle(t, x, z, pad) : t.shape === 'cone' ? inCone(t, x, z, pad) : t.shape === 'donut' ? inDonut(t, x, z, pad) : false;
  }
  // 스킬 모양이 동그라미(적)에 닿나
  function shapeTouches(h, cx, cz, cr) {
    if (h.shape === 'circle') return hyp(cx - h.x, cz - h.z) <= h.r + cr;
    var dx = Math.sin(h.ang), dz = Math.cos(h.ang), rx = cx - h.x, rz = cz - h.z;
    var along = clamp(rx * dx + rz * dz, 0, h.len), px = h.x + dx * along, pz = h.z + dz * along;
    return hyp(cx - px, cz - pz) <= h.width / 2 + cr;
  }
  // 스킬이 보스 몸에 처음 닿는 점(약점 판정용)
  function impactPoint(h, b) {
    var R = CFG.bossR;
    if (h.shape === 'circle') {
      var d = hyp(h.x - b.x, h.z - b.z);
      if (d <= R) return { x: h.x, z: h.z };
      return { x: b.x + (h.x - b.x) / d * R, z: b.z + (h.z - b.z) / d * R };
    }
    var dx = Math.sin(h.ang), dz = Math.cos(h.ang), rx = b.x - h.x, rz = b.z - h.z;
    var along = rx * dx + rz * dz, side2 = rx * rx + rz * rz - along * along;
    if (side2 <= R * R) { var tt = Math.max(0, along - Math.sqrt(R * R - side2)); return { x: h.x + dx * tt, z: h.z + dz * tt }; }
    var cx = h.x + dx * along, cz = h.z + dz * along, cd = hyp(cx - b.x, cz - b.z) || 1;
    return { x: b.x + (cx - b.x) / cd * R, z: b.z + (cz - b.z) / cd * R };
  }
  function weakPos(b) { return { x: b.x - Math.sin(b.face) * CFG.weakBack, z: b.z - Math.cos(b.face) * CFG.weakBack }; }

  /* ───────── 체급 → 1초 피해 어림 · 한 판 보스 체력 ───────── */
  function skillLevels(m) {
    if (m.skills) return m.skills;
    var L = SK.botLevel(m.level), o = {};
    SK.LIST.forEach(function (s) { o[s.id] = { level: L }; });
    return o;
  }
  function lvOf(sk, id) { var v = sk && sk[id]; return v ? (typeof v === 'number' ? v : +v.level || 0) : 0; }
  function estDps(m) {
    var sk = skillLevels(m), per = SK.BASIC.power / SK.BASIC.cd;
    SK.ALL.forEach(function (s) { if (lvOf(sk, s.id) > 0) per += s.power * s.hits / s.cd; });   // 들고 온 스킬(단축키 칸 넷)만 — 계열 스킬은 같은 모양 물 스킬 숫자
    return SK.attack(m.level) * per * (1 + CFG.critChance * (CFG.critMul - 1));
  }
  var UPTIME = 0.9;   // 피하고 · 다가가고 · 빗나가는 시간을 뺀 몫 — 봇 넷이 돌려 본 값으로 맞춤(tests/raid-core.test.js)
  // 퀴즈 둘 · 변신 동안은 딜이 거의 없다(보스가 안 맞거나 멈춤) — 한 판 길이(targetSeconds)가 그대로 2분 안팎이게 그만큼 체력을 덜 둔다
  function gimmickSeconds() { return (quizBank().length ? CFG.quizTime[2] + CFG.quizTime[4] + 2 * CFG.quizAfter : 0) + CFG.transformTime; }   // 문제 은행이 비면 퀴즈는 안 나온다
  function runHp(members) {
    var sum = 0; members.forEach(function (m) { sum += estDps(m); });
    return Math.round(sum * UPTIME * (CFG.targetSeconds - gimmickSeconds()) / 1000) * 1000;
  }

  /* ───────── 판 만들기 ───────── */
  // 쿨타임 칸 차례 = 물총 + 가진 스킬(SK.ALL 차례). 파티장 · 친구 화면이 같은 자리표 스킬로 같은 차례를 만든다(raid-net 상태 묶음이 이 차례로 보낸다)
  function cdKeys(p) { return ['basic'].concat(SK.ALL.filter(function (s) { return p.skills[s.id] > 0; }).map(function (s) { return s.id; })); }
  function mkPlayer(st, m, i, me) {
    var sk = {}, src = skillLevels(m), cds = {};
    SK.ALL.forEach(function (s) { sk[s.id] = lvOf(src, s.id); });   // 0 = 안 가져옴(잠김 · 단축키 칸 밖)
    cdKeys({ skills: sk }).forEach(function (k) { cds[k] = 0; });
    var a = CFG.startAng + [0, -0.62, 0.62, 1.24][i % 4], hpMax = SK.hp(m.level);
    return {
      // human = 다른 브라우저의 진짜 친구(진짜 파티, raid-net.js) — 봇이 몰지 않고 그 아이의 명령(order)만 받는다
      i: i, name: m.name || (me ? '나' : '친구'), color: m.color || '#ff9f43', level: Math.max(1, +m.level || 1), me: !!me, human: !me && !!m.human, bot: me ? !!m.bot : !m.human,
      x: Math.sin(a) * 9, z: Math.cos(a) * 9, face: 0, hp: hpMax, hpMax: hpMax,
      down: false, downT: 0, invulnT: 0, lock: 0, moveTo: null, dodge: null, dodgeCd: 0, dash: null, revive: null,
      cds: cds, skills: sk, damage: 0, hits: 0, skillUse: {}, buffT: 0, burnT: 0,   // buffT = 퀴즈 정답 버프 남은 초(피해 ×quizBuffMul) · burnT = 다음 용암 데임까지
      say: '', sayT: 0, sayCd: 0,
      ai: { think: st.rnd() * 0.2, slot: i * Math.PI / 2 + st.rnd() * 0.4, pref: 5 + st.rnd() * 1.6, hold: 0, flee: false, aggro: 0.3 + st.rnd() * 0.25 }
    };
  }
  function create(opts) {
    var o = opts || {}, seed = o.seed != null ? o.seed : Math.floor(Math.random() * 1e9);
    var st = { t: 0, phase: 'ready', seed: seed, rnd: rng(seed), events: [], teles: [], hits: [], minions: [], queue: [], uid: 1, skipped: false, endT: 0,
      arenaR: CFG.arenaR, quiz: null, quizDone: [false, false], trans: null, forced: null,
      realParty: !!o.realParty };   // 진짜 파티 판(raid-net 어댑터가 연다) — 문제 은행이 처음 은행(quizBank)
    st.quizPlan = quizPlan(st, seed);
    var me = Object.assign({ name: '나', color: '#ff9f43', level: 7 }, o.player || {});
    var party = (o.party || []).slice(0, 3);
    st.players = [mkPlayer(st, me, 0, true)].concat(party.map(function (m, k) { return mkPlayer(st, m, k + 1, false); }));
    if (o.player && o.player.bot) st.players[0].bot = true;
    var hpMax = o.hpMax || runHp([me].concat(party));
    st.boss = {
      name: (o.world && o.world.bossName) || '롤롤이', x: 0, z: 0, face: CFG.startAng, hp: hpMax, hpMax: hpMax, layers: CFG.layers,
      phase: 1, enraged: false, dizzyT: 0, stagger: 0, weak: false, act: { kind: 'idle', until: 0 }, idleT: 2.2, target: 0,
      move: null, last: '', summonT: 0, hitT: 0
    };
    return st;
  }
  function start(st) { if (st.phase === 'ready') { st.phase = 'fight'; ev(st, 'go', {}); } }
  function ev(st, type, o) { o = o || {}; o.type = type; st.events.push(o); return o; }
  function alive(st) { return st.players.filter(function (p) { return !p.down; }); }
  // 봇 말풍선은 이 표의 말만 (진짜 파티에선 글 대신 번호 s 가 오간다 — 서버가 글을 하나도 나르지 않게, Codex 12/5 D #3). 새 말은 여기에 더한다
  var SAYS = ['약점!', '기절했다! 지금이야!', '등에 톱니 약점!', '폭주한다! 조심!', '내가 일으켜 줄게!', '아야!', '가운데로!', '피해!', '일어나!',
    'O 같아!', 'X 같아!', '1번 같아!', '2번 같아!', '3번 같아!', '4번 같아!', '정답이다!', '앗, 틀렸다!'];   // 뒤 여덟 = 보스 퀴즈(번호가 바뀌지 않게 늘 끝에 더한다)
  function say(st, p, text, force) {
    if (!force && (p.sayCd > 0 || p.me || p.human)) return;   // 사람(나 · 진짜 친구) 머리 위엔 봇 말을 띄우지 않는다
    var s = SAYS.indexOf(text); if (s < 0) return;
    p.say = text; p.sayT = 1.8; p.sayCd = 2.6 + st.rnd() * 1.5; ev(st, 'say', { who: p.i, text: text, s: s });
  }
  function someBot(st, fn) {
    var bots = st.players.filter(function (p) { return !p.me && !p.human && !p.down && p.sayCd <= 0; });
    if (bots.length) fn(bots[Math.floor(st.rnd() * bots.length)]);
  }
  function inArena(st, x, z, m) { var r = st.arenaR - (m || 0.6), d = hyp(x, z); return d <= r ? { x: x, z: z } : { x: x / d * r, z: z / d * r }; }   // 지금 반지름(변신 뒤 13.5)

  /* ───────── 2단계 용암 웅덩이 (기획/33 4절 · 영균 12/5 "맵 구조도 더 다르게") ─────────
     내려앉은 뒤(2단계 · 변신 끝 · 줄어든 경기장)부터 켜진다 — 친구 화면도 같은 세 값(boss.phase · trans · arenaR)을 받으니 같은 판단.
     웅덩이 자리는 CFG.lavaPools 고정(진짜 파티에 보낼 것 없음). 봇은 lavaPad 만큼 떨어져 걷고(botStep) · 서고(outOfLava) · 구르고 · 돌진한다(lavaLine). */
  function lavaOn(st) { return !!st && st.boss.phase === 2 && !st.trans && st.arenaR <= CFG.arenaR2 + 1e-6 && CFG.lavaPools.length > 0; }
  function lavaAt(x, z, pad) { for (var i = 0; i < CFG.lavaPools.length; i++) { var L = CFG.lavaPools[i]; if (hyp(x - L.x, z - L.z) < L.r + (pad || 0)) return i; } return -1; }
  function lavaLine(ax, az, bx, bz, pad) { var d = hyp(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.3)); for (var k = 0; k <= n; k++) if (lavaAt(ax + (bx - ax) * k / n, az + (bz - az) * k / n, pad) >= 0) return true; return false; }
  // 웅덩이(+pad) 안의 점 → 그 웅덩이 둘레 바깥에서 가장 가까운 자리(경기장 안 · 다른 웅덩이 밖). 끝 웅덩이(용암 바다로 이어짐)는 경기장 안쪽 옆으로
  function outOfLava(st, x, z, pad) {
    pad = pad || 0;
    var i = lavaAt(x, z, pad); if (i < 0) return { x: x, z: z };
    var L = CFG.lavaPools[i], R = L.r + pad + 0.05, rMax = (st ? st.arenaR : CFG.arenaR2) - 0.6, best = null, bd = 1e9;
    for (var k = 0; k < 48; k++) {
      var a = k / 48 * Math.PI * 2, px = L.x + Math.sin(a) * R, pz = L.z + Math.cos(a) * R, d = hyp(px - x, pz - z);
      if (d < bd && hyp(px, pz) <= rMax && lavaAt(px, pz, pad) < 0) { bd = d; best = { x: px, z: pz }; }
    }
    return best || { x: x, z: z };
  }
  // 내려앉을 때(변신 끝 · 넘기기): 웅덩이 자리에 있던 사람은 피해 없이 둘레 밖으로(경기장이 줄 때 밀리는 것과 같은 꼴)
  function landOnLava(st) { st.players.forEach(function (p) { var o = outOfLava(st, p.x, p.z, 0.3); p.x = o.x; p.z = o.z; if (p.moveTo) p.moveTo = outOfLava(st, p.moveTo.x, p.moveTo.z, CFG.lavaPad + 0.1); }); }
  // 데임: 웅덩이 위(구르기 · 돌진 · 일어난 뒤 무적이면 안 데임)에서 lavaTick 초마다 한 번. 맞는 소리 · 흔들림이 큰 hurt 와 따로(raid-3d 가 가볍게 그린다)
  function burn(st, p) {
    var amt = Math.round(CFG.lavaBurn * CFG.lavaTick);
    p.burnT = CFG.lavaTick; p.hp -= amt; p.hurtT = 0.3;
    ev(st, 'burn', { who: p.i, amount: amt, x: p.x, z: p.z });
    if (p.hp <= 0) knockDown(st, p);
  }

  /* ───────── 내 명령 (나 · 봇 같은 길) ───────── */
  // 겨눈 자리 = 섬과 같은 식(skills.js aimAt): 사거리 안이면 커서 자리, 밖이면 사거리 끝, 발밑이면 바라보는 쪽 1칸
  function aimFrom(p, x, z, id) { return SK.aimAt(id, p.x, p.z, p.face, x, z); }
  function busy(p) { return p.down || !!p.dodge || !!p.dash; }
  function order(st, who, cmd) {
    var p = typeof who === 'number' ? st.players[who] : who;
    if (!p || st.phase !== 'fight' || !cmd) return 'off';
    if (cmd.type === 'move') { if (p.down) return 'down'; p.moveTo = inArena(st, cmd.x, cmd.z); return 'ok'; }
    if (cmd.type === 'stop') { p.moveTo = null; return 'ok'; }
    if (cmd.type === 'dodge') {
      if (busy(p)) return 'busy'; if (p.dodgeCd > 0) return 'cd';
      var a = SK.aimAt('dodge', p.x, p.z, p.face, cmd.x == null ? p.x + Math.sin(p.face) : cmd.x, cmd.z == null ? p.z + Math.cos(p.face) : cmd.z);
      var to = inArena(st, p.x + Math.sin(a.ang) * CFG.dodgeDist, p.z + Math.cos(a.ang) * CFG.dodgeDist);
      p.dodge = { t: 0, dur: CFG.dodgeTime, fx: p.x, fz: p.z, tx: to.x, tz: to.z }; p.face = a.ang;
      p.invulnT = Math.max(p.invulnT, CFG.dodgeInvuln); p.dodgeCd = CFG.dodgeCd; p.moveTo = null; p.lock = 0;
      ev(st, 'dodge', { who: p.i, fx: p.x, fz: p.z, tx: to.x, tz: to.z });
      return 'ok';
    }
    if (cmd.type === 'basic' || cmd.type === 'cast') {
      var id = cmd.type === 'basic' ? 'basic' : cmd.id, S = SK.get(id);
      if (!S) return 'none';
      if (busy(p)) return 'busy';
      if (id !== 'basic' && !(p.skills[id] > 0)) return 'locked';
      if (p.cds[id] > 0) return 'cd';
      if (id !== 'basic' && p.lock > 0) return 'busy';
      cast(st, p, id, cmd.x, cmd.z);
      return 'ok';
    }
    return 'none';
  }
  function schedule(st, p, id, shape, at) { shape.owner = p.i; shape.id = id; shape.at = st.t + at; shape.uid = st.uid++; st.hits.push(shape); return shape; }
  // 규칙은 모양(kind)으로 고른다 — 계열 스킬(햇살 돌진 …)도 같은 모양 물 스킬과 똑같이 돈다. 사건 · 맞힘에는 진짜 id 를 남긴다(색 · 딜 기록)
  function cast(st, p, id, x, z) {
    var S = SK.get(id), b = st.boss, tierN = id === 'basic' ? 0 : SK.tier(p.skills[id]), K = SK.kind(id);
    var a = aimFrom(p, x, z, id);
    p.face = a.ang; p.cds[id] = S.cd; p.skillUse[id] = (p.skillUse[id] || 0) + 1;
    var e = ev(st, 'cast', { who: p.i, id: id, tier: tierN, fx: p.x, fz: p.z, tx: a.x, tz: a.z, ang: a.ang });
    if (id === 'basic') {
      // 물총: 앞으로 쭉 — 처음 닿는 적(정령 · 보스)에 맞는다
      var line = { shape: 'line', x: p.x, z: p.z, ang: a.ang, len: S.range, width: S.width }, best = null;
      st.minions.forEach(function (m) { if (shapeTouches(line, m.x, m.z, 0.6)) { var d = hyp(m.x - p.x, m.z - p.z); if (!best || d < best.d) best = { d: d, m: m }; } });
      if (b.hp > 0 && shapeTouches(line, b.x, b.z, CFG.bossR)) {
        var ip = impactPoint(line, b), d2 = hyp(ip.x - p.x, ip.z - p.z);
        if (!best || d2 < best.d) best = { d: d2, boss: true, x: ip.x, z: ip.z };
      }
      if (best) {
        var tx = best.boss ? best.x : best.m.x, tz = best.boss ? best.z : best.m.z;
        e.tx = tx; e.tz = tz;
        schedule(st, p, id, { shape: 'line', x: p.x, z: p.z, ang: a.ang, len: best.d + 0.5, width: S.width, only: best.boss ? 'boss' : best.m.uid }, 0.04 + best.d / 45);
      } else { e.tx = p.x + Math.sin(a.ang) * S.range; e.tz = p.z + Math.cos(a.ang) * S.range; }
      p.lock = Math.max(p.lock, S.lock);
      return;
    }
    if (K === 'dash') {
      var end = { x: a.x, z: a.z }, dline = { shape: 'line', x: p.x, z: p.z, ang: a.ang, len: a.d, width: 0.1 };
      if (shapeTouches(dline, b.x, b.z, CFG.bossR + CFG.playerR)) {   // 보스 몸 앞에서 멈춘다(뚫고 지나가지 않게)
        var ip2 = impactPoint({ shape: 'line', x: p.x, z: p.z, ang: a.ang, len: a.d, width: 0.1 }, { x: b.x, z: b.z });
        var back = Math.max(0, hyp(ip2.x - p.x, ip2.z - p.z) - CFG.playerR - 0.25);
        end = { x: p.x + Math.sin(a.ang) * back, z: p.z + Math.cos(a.ang) * back };
      }
      end = inArena(st, end.x, end.z);
      e.tx = end.x; e.tz = end.z;
      p.dash = { t: 0, dur: S.impact, fx: p.x, fz: p.z, tx: end.x, tz: end.z };
      p.invulnT = Math.max(p.invulnT, S.impact + 0.12); p.moveTo = null;
      schedule(st, p, id, { shape: 'line', x: p.x, z: p.z, ang: a.ang, len: hyp(end.x - p.x, end.z - p.z) + 0.6, width: S.width }, S.impact);
      return;
    }
    // 쓴 뒤 굳는 시간(lock)은 섬과 같은 곳(skills.js 각 스킬의 lock)에서
    if (K === 'bubble') { schedule(st, p, id, { shape: 'circle', x: a.x, z: a.z, r: S.radius }, S.impact); p.lock = S.lock; return; }
    if (K === 'whirl') { for (var k = 0; k < S.hits; k++) schedule(st, p, id, { shape: 'circle', x: a.x, z: a.z, r: S.radius, tick: k }, S.impact + k * S.interval); p.lock = S.lock; return; }
    if (K === 'tide') {
      e.tx = p.x + Math.sin(a.ang) * S.range; e.tz = p.z + Math.cos(a.ang) * S.range;
      schedule(st, p, id, { shape: 'line', x: p.x - Math.sin(a.ang) * 1, z: p.z - Math.cos(a.ang) * 1, ang: a.ang, len: S.range + 1, width: S.width }, S.impact);
      p.lock = S.lock; p.moveTo = null;
    }
  }

  /* ───────── 맞힘 처리 ───────── */
  function resolveHit(st, h) {
    var p = st.players[h.owner], S = SK.get(h.id), b = st.boss;
    st.minions.forEach(function (m) {
      if (m.hp <= 0) return;
      if (h.only != null && h.only !== m.uid) return;
      if (!shapeTouches(h, m.x, m.z, 0.6)) return;
      var amt = Math.round(SK.damage(h.id, p.level) * (0.9 + st.rnd() * 0.2) * (p.buffT > 0 ? CFG.quizBuffMul : 1));
      m.hp -= amt; m.hitT = 0.15;
      ev(st, 'minionHit', { who: p.i, uid: m.uid, amount: amt, x: m.x, z: m.z, id: h.id });
      if (m.hp <= 0) ev(st, 'minionDie', { uid: m.uid, x: m.x, z: m.z, who: p.i });
    });
    st.minions = st.minions.filter(function (m) { return m.hp > 0; });
    if (b.hp <= 0 || (h.only != null && h.only !== 'boss')) return;
    if (st.quiz) return;   // 퀴즈 동안 롤롤이는 가운데 떠서 안 맞는다(기획/31)
    if (!shapeTouches(h, b.x, b.z, CFG.bossR)) return;
    var ip = impactPoint(h, b), wp = weakPos(b);
    var weak = b.weak && b.dizzyT <= 0 && hyp(ip.x - wp.x, ip.z - wp.z) <= CFG.weakR;
    var crit = st.rnd() < CFG.critChance;
    var amt = SK.damage(h.id, p.level) * (0.92 + st.rnd() * 0.16) * (crit ? CFG.critMul : 1) * (weak ? CFG.weakMul : 1) * (b.dizzyT > 0 ? CFG.dizzyMul : 1) * (p.buffT > 0 ? CFG.quizBuffMul : 1);
    amt = Math.max(1, Math.round(amt));
    var dealt = Math.min(amt, b.hp);
    b.hp -= dealt; p.damage += dealt; p.hits += 1; b.hitT = 0.12;
    var hk = SK.kind(h.id), big = hk === 'tide' || (crit && hk !== 'basic' && hk !== 'whirl') || hk === 'dash';
    ev(st, 'hit', { who: p.i, id: h.id, amount: amt, crit: crit, weak: weak, dizzy: b.dizzyT > 0, x: ip.x, z: ip.z, big: big, me: p.me });
    if (weak) {
      b.stagger = Math.min(1, b.stagger + CFG.staggerPer * Math.min(3.5, S.power));
      if (!p.me && st.rnd() < 0.04) say(st, p, '약점!');
      if (b.stagger >= 1) stagger(st);
    }
    checkHp(st);
  }
  function stagger(st) {
    var b = st.boss;
    b.dizzyT = CFG.dizzyTime; b.stagger = 0; b.weak = false; b.move = null; b.act = { kind: 'dizzy', until: st.t + CFG.dizzyTime };
    cancelTeles(st);
    ev(st, 'stagger', { x: b.x, z: b.z });
    someBot(st, function (p) { say(st, p, '기절했다! 지금이야!'); });
  }
  function cancelTeles(st) {
    st.teles.forEach(function (t) { if (!t.done) { t.done = true; ev(st, 'cancel', { tele: t }); } });
    st.teles = []; st.queue = [];
  }
  function inGimmick(st) { return !!(st.quiz || st.trans || st.boss.act.kind === 'quizEnd'); }
  // 체력 눈금: 퀴즈 1(75%) → 2단계 변신(50%) → 퀴즈 2(35%, 2단계에서만) → 폭주(20%). 기믹 동안 넘은 눈금은 기믹이 끝날 때 다시 본다(한 번에 둘이 겹치지 않게)
  function checkHp(st) {
    var b = st.boss, k = b.hp / b.hpMax;
    if (b.hp <= 0) { finish(st, true); return; }
    if (inGimmick(st)) return;
    if (!st.quizDone[0] && k <= CFG.quizAt[0] && startQuiz(st, 0)) return;
    if (b.phase === 1 && k <= CFG.phase2) { b.phase = 2; ev(st, 'phase2', {}); startTransform(st); return; }
    if (b.phase === 2 && !st.quizDone[1] && k <= CFG.quizAt[1] && startQuiz(st, 1)) return;
    if (!b.enraged && k <= CFG.enrage) enrage(st);
  }
  function enrage(st) { st.boss.enraged = true; ev(st, 'enrage', {}); someBot(st, function (p) { say(st, p, '폭주한다! 조심!'); }); }
  function finish(st, cleared) {
    if (st.phase !== 'fight') return;
    st.phase = cleared ? 'won' : 'timeup'; st.endT = st.t;
    dropQuiz(st); st.trans = null;
    cancelTeles(st); st.hits = [];
    st.minions.forEach(function (m) { ev(st, 'minionDie', { uid: m.uid, x: m.x, z: m.z }); }); st.minions = [];
    ev(st, 'end', { cleared: cleared });
  }

  /* ───────── 보스 퀴즈 땅 (기획/31 1절) ─────────
     롤롤이가 가운데로 떠올라 문제를 낸다(안 맞음 · 바닥 공격 범위 모두 취소 · 정령도 멈춤). 바닥이 O · X 반쪽 또는 네 귀퉁이로 나뉘고,
     시간이 끝나면 정답이 아닌 칸이 터진다: 거기 선 사람은 쓰러지고(원래 규칙대로 5초 뒤 일어남), 정답 칸 사람은 10초 동안 피해 ×1.2.
     문제는 seed 로 판마다 미리 고른다(첫째 = O · X 중 · 둘째 = 보기 넷 중). 봇은 seed 난수로 85% 정답 칸으로 가고 정해진 말을 한다. */
  // 이 판의 문제 은행: 어느 은행인지는 ops.js quizBank 한 곳이 정한다(진짜 파티 st.realParty = 처음 은행). ops.js 가 없는 화면(raid.html)은 고칠 수도 없으니 data.js 표 그대로
  function quizBank(st) {
    if (DL.Ops && DL.Ops.quizBank) return DL.Ops.quizBank({ party: !!(st && st.realParty) });
    var d = DL.data && DL.data.raid && DL.data.raid.quiz; return Array.isArray(d) ? d : [];
  }
  function quizPlan(st, seed) {
    var bank = quizBank(st), r = rng(((seed >>> 0) ^ 0x51ED27) >>> 0), plan = [];
    [2, 4].forEach(function (n) {
      var list = []; bank.forEach(function (Q, i) { if (Q && Q.a && Q.a.length === n) list.push(i); });
      if (!list.length) bank.forEach(function (Q, i) { if (Q && Q.a && (Q.a.length === 2 || Q.a.length === 4)) list.push(i); });   // 그 꼴이 하나도 없으면 아무 문제나
      plan.push(list.length ? list[Math.floor(r() * list.length)] : -1);
    });
    return plan;
  }
  // 칸 판정: 화면 위쪽 f · 오른쪽 r 성분으로 — O · X: r < 0 = O(0) · 그 밖 X(1) / 보기 넷: 위(f ≥ 0) 0 1 · 아래 2 3, 왼쪽(r < 0) 짝수 · 오른쪽 홀수. 경계선 위는 오른쪽 · 위 칸
  function quizZone(n, x, z) {
    var a = CFG.quizAng, f = x * Math.sin(a) + z * Math.cos(a), r = x * Math.cos(a) - z * Math.sin(a);
    if (n === 2) return r < 0 ? 0 : 1;
    return (f >= 0 ? 0 : 2) + (r >= 0 ? 1 : 0);
  }
  // 칸 i 의 가운데 쪽 자리(가운데에서 d) — 바닥 글씨 · 봇이 서는 곳. off = 칸 안에서 옆으로 비켜 서기
  function quizSpot(n, i, d, off) {
    var a = CFG.quizAng, fx = Math.sin(a), fz = Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a), sf, sr;
    if (n === 2) { sf = 0; sr = i === 0 ? -1 : 1; } else { sf = (i < 2 ? 1 : -1) * Math.SQRT1_2; sr = (i % 2 ? 1 : -1) * Math.SQRT1_2; }
    d = d == null ? CFG.quizSpot : d; off = off || 0;
    var pf = -sr, pr = sf;   // 칸 가운데 줄에 수직(화면 기준)
    return { x: (fx * sf + rx * sr) * d + (fx * pf + rx * pr) * off, z: (fz * sf + rz * sr) * d + (fz * pf + rz * pr) * off };
  }
  var QSAY2 = ['O 같아!', 'X 같아!'], QSAY4 = ['1번 같아!', '2번 같아!', '3번 같아!', '4번 같아!'];
  function startQuiz(st, k) {
    var bank = quizBank(st), qi = st.quizPlan[k], Q = qi >= 0 ? bank[qi] : null;
    st.quizDone[k] = true;
    if (!Q || !Q.a || !(Q.a.length === 2 || Q.a.length === 4)) return false;   // 문제 은행이 비면 넘어간다
    var b = st.boss, n = Q.a.length, dur = CFG.quizTime[n];
    cancelTeles(st);
    b.dizzyT = 0; b.weak = false;
    b.move = hyp(b.x, b.z) > 0.05 ? { t: 0, dur: 0.6, fx: b.x, fz: b.z, tx: 0, tz: 0 } : null;   // 가운데로 떠간다
    b.act = { kind: 'quiz', until: st.t + dur };
    st.quiz = { k: k, q: qi, n: n, c: Q.c, t0: st.t, dur: dur, until: st.t + dur, bots: {} };
    st.players.forEach(function (p) { if (p.bot) quizBotPlan(st, p); });
    ev(st, 'quiz', { q: qi, n: n, dur: dur, k: k });
    return true;
  }
  // 봇 하나의 칸 고르기(seed 난수: quizBotOk 만큼 정답 칸 · 잠깐 고민한 뒤 걷기) — 퀴즈 시작 때 봇도, 퀴즈 도중 봇이 된 자리(toBot)도 이것 하나
  function quizBotPlan(st, p) {
    var Z = st.quiz, right = st.rnd() < CFG.quizBotOk, zone = right ? Z.c : (Z.c + 1 + Math.floor(st.rnd() * (Z.n - 1))) % Z.n;
    Z.bots[p.i] = { zone: zone, right: right, at: st.t + 0.7 + st.rnd() * 1.6, said: false };
    p.revive = null; p.moveTo = null; p.ai.think = 0;
  }
  function botQuiz(st, p) {
    var Z = st.quiz, m = Z.bots[p.i];
    p.revive = null;
    if (!m || st.t < m.at) { p.moveTo = null; return; }   // 잠깐 고민
    if (!m.said) { m.said = true; if (!p.me && !p.human) say(st, p, (Z.n === 2 ? QSAY2 : QSAY4)[m.zone], true); }
    var s = quizBotSpot(Z.n, m.zone, p.i), to = inArena(st, s.x, s.z, 1);
    if (lavaOn(st)) to = outOfLava(st, to.x, to.z, CFG.lavaPad + 0.1);   // 웅덩이는 칸 자리와 안 겹치게 놓았지만, 고친 표에서도 봇이 용암에 서지 않게
    p.moveTo = hyp(to.x - p.x, to.z - p.z) > 0.25 ? to : null;
  }
  // 칸 안에서 사람마다 다른 자리(바닥 글씨 위를 비켜서 · 겹치지 않게): O · X = 글씨 위 · 아래, 보기 넷 = 글씨보다 바깥쪽 대각선
  function quizBotSpot(n, zone, i) { return n === 2 ? quizSpot(2, zone, CFG.quizSpot - 1 + (i >> 1) * 1.6, (i % 2 ? 1 : -1) * 4) : quizSpot(4, zone, CFG.quizSpot + 2 + (i >> 1) * 0.9, ((i % 2) - 0.5) * 1.6); }
  function knockDown(st, p) {
    p.hp = 0; p.down = true; p.downT = CFG.downTime; p.moveTo = null; p.dodge = null; p.dash = null; p.revive = null;
    if (lavaOn(st) && lavaAt(p.x, p.z, 0) >= 0) { var o = outOfLava(st, p.x, p.z, 0.3); p.x = o.x; p.z = o.z; }   // 용암에서 쓰러지면 둘레 밖으로 밀려 나온다(일어나자마자 또 데지 않게 · 친구가 일으키러 올 수 있게)
    ev(st, 'down', { who: p.i });
    if (p.me || p.human) someBot(st, function (q) { say(st, q, '내가 일으켜 줄게!'); });
  }
  function endQuiz(st) {
    var Z = st.quiz, good = [], bad = [];
    st.quiz = null;
    st.players.forEach(function (p) {
      if (p.down) return;   // 이미 쓰러진 사람은 판정하지 않는다
      if (quizZone(Z.n, p.x, p.z) === Z.c) { p.buffT = CFG.quizBuff; good.push(p.i); } else bad.push(p.i);
    });
    ev(st, 'quizEnd', { q: Z.q, n: Z.n, c: Z.c, good: good, bad: bad });
    bad.forEach(function (i) { knockDown(st, st.players[i]); });   // 구르기 무적도 소용없다(바닥이 터진다) — 정답으로만 산다
    var gb = good.filter(function (i) { return st.players[i].bot && !st.players[i].me; }), bb = bad.filter(function (i) { return st.players[i].bot && !st.players[i].me; });
    if (bb.length) say(st, st.players[bb[0]], '앗, 틀렸다!', true);
    if (gb.length) say(st, st.players[gb[gb.length - 1]], '정답이다!', true);
    st.boss.act = { kind: 'quizEnd', until: st.t + CFG.quizAfter };
  }
  function dropQuiz(st) {   // 넘기기 · 끝: 판정 없이 지운다
    if (!st.quiz) return;
    var Z = st.quiz; st.quiz = null;
    ev(st, 'quizEnd', { q: Z.q, n: Z.n, c: Z.c, good: [], bad: [], skip: true });
  }

  /* ───────── 2단계 변신 (기획/31 2절) — 멈춰서 몸을 떨며 커지고 · 경기장이 어두워지고 · 바깥 띠가 떨어져 나간다 ───────── */
  function startTransform(st) {
    var b = st.boss;
    cancelTeles(st);
    b.move = null; b.weak = false;
    b.act = { kind: 'transform', until: st.t + CFG.transformTime };
    st.trans = { t0: st.t, until: st.t + CFG.transformTime, shrinkAt: st.t + CFG.shrinkWarn, shrunk: false };
    ev(st, 'transform', { dur: CFG.transformTime, rad: CFG.arenaR2, warn: CFG.shrinkWarn });
  }
  // 반지름은 여기서만 바꾼다 — 바꾸는 순간 쓰러진 사람 · 정령 · 롤롤이까지 모두 안으로(Codex 12/5: 쓰러진 채 14.4 에 남던 것 · 몸 끝 14.7)
  function setArenaR(st, r) {
    st.arenaR = r;
    st.players.forEach(function (p) { var ia = inArena(st, p.x, p.z); p.x = ia.x; p.z = ia.z; });
    st.minions.forEach(function (m) { var ia = inArena(st, m.x, m.z); m.x = ia.x; m.z = ia.z; });
    var b = st.boss, ib = inArena(st, b.x, b.z, CFG.bossR + 0.3); b.x = ib.x; b.z = ib.z;   // 롤롤이는 몸 반지름까지(걸을 때 가두기와 같은 값) — 몸이 줄어든 경기장 밖에 남지 않게(Codex 12/5)
  }
  function shrinkNow(st) { st.trans.shrunk = true; ev(st, 'shrink', { rad: CFG.arenaR2 }); }
  function endTransform(st) {
    var b = st.boss;
    if (!st.trans.shrunk) shrinkNow(st);
    st.trans = null; setArenaR(st, CFG.arenaR2); landOnLava(st);   // 용암 굴에 내려앉음 — 여기부터 웅덩이가 데인다
    b.act = { kind: 'idle', until: 0 }; b.idleT = 0.6; b.weak = b.dizzyT <= 0; b.summonT = 3;
    someBot(st, function (p) { say(st, p, '등에 톱니 약점!'); });
    checkHp(st);
  }
  // 기믹 동안의 롤롤이: 반지름 줄이기 · 시간이 되면 끝 (가운데로 떠가기는 step 의 b.move)
  function gimmickStep(st, dt) {
    var b = st.boss, T = st.trans;
    if (st.quiz || b.act.kind === 'quizEnd') b.face += clamp(angDiff(CFG.startAng, b.face), -dt * 4, dt * 4);   // 문제를 낼 땐 화면(파티) 쪽을 본다
    if (T) {
      if (!T.shrunk && st.t >= T.shrinkAt) shrinkNow(st);
      if (T.shrunk) setArenaR(st, CFG.arenaR - (CFG.arenaR - CFG.arenaR2) * Math.min(1, (st.t - T.shrinkAt) / CFG.shrinkTime));   // 0.4초 동안 줄며 바깥 사람을 민다
      if (st.t >= T.until) endTransform(st);
      return;
    }
    if (st.quiz) { if (st.t >= st.quiz.until) endQuiz(st); return; }
    if (b.act.kind === 'quizEnd' && st.t >= b.act.until) { b.act = { kind: 'idle', until: 0 }; b.idleT = 0.8; b.weak = b.phase === 2; checkHp(st); }
  }
  // 시험 · 사진 · 발표 도구: 다음 걸음에 퀴즈 k(0 = O · X, 1 = 보기 넷) · 변신을 바로 연다 (파티장 판이면 사건이 친구에게도 간다)
  function force(st, what, k) {
    if (!st || st.phase !== 'fight' || (what !== 'quiz' && what !== 'transform')) return false;
    st.forced = { what: what, k: k ? 1 : 0 };
    return true;
  }
  function doForce(st, f) {
    var b = st.boss;
    if (st.quiz || st.trans) return;
    if (f.what === 'transform') {
      if (b.phase !== 1) return;
      st.quizDone[0] = true; b.hp = Math.min(b.hp, Math.floor(b.hpMax * CFG.phase2));
      b.dizzyT = 0; b.phase = 2; ev(st, 'phase2', {}); startTransform(st);
      return;
    }
    for (var j = 0; j < f.k; j++) st.quizDone[j] = true;
    startQuiz(st, f.k);
  }

  /* ───────── 롤롤이: 고르기 → 바닥 공격 범위 → 쾅 ───────── */
  function F(st, sec) { var b = st.boss; return sec * (b.phase === 2 ? 0.85 : 1) * (b.enraged ? 0.85 : 1); }
  function addTele(st, o, delay) {
    var t = Object.assign({ id: st.uid++, t0: st.t + (delay || 0), done: false, react: {} }, o);
    st.players.forEach(function (p) {                               // 봇마다 알아채는 데 걸리는 시간(가끔 늦는다 = 가끔 맞는다)
      t.react[p.i] = 0.16 + st.rnd() * 0.28 + (st.rnd() < 0.16 ? 0.7 : 0);
    });
    if (delay) { st.queue.push({ at: t.t0, tele: t }); return t; }
    st.teles.push(t); ev(st, 'tele', { tele: t });
    return t;
  }
  function pickTarget(st) {
    var al = alive(st); if (!al.length) return st.players[0];
    var me = st.players[0];
    if (!me.down && st.rnd() < 0.4) return me;
    return al[Math.floor(st.rnd() * al.length)];
  }
  function rayToEdge(st, x, z, ang) {
    var dx = Math.sin(ang), dz = Math.cos(ang), bq = x * dx + z * dz, c = x * x + z * z - st.arenaR * st.arenaR;
    return -bq + Math.sqrt(Math.max(0, bq * bq - c));
  }
  function choose(st) {
    var b = st.boss;
    if (b.phase === 2 && b.summonT <= 0 && st.minions.length < CFG.minionMax - 2) return 'summon';
    var list = [], sum = 0;
    Object.keys(PATTERNS).forEach(function (k) { var w = PATTERNS[k].weight; if (!w || k === b.last) return; list.push([k, w]); sum += w; });
    var r = st.rnd() * sum;
    for (var i = 0; i < list.length; i++) { r -= list[i][1]; if (r <= 0) return list[i][0]; }
    return list[0][0];
  }
  function startPattern(st, kind) {
    var b = st.boss, tg = pickTarget(st), P = PATTERNS[kind], end = 0;
    b.last = kind; b.target = tg.i;
    ev(st, 'pattern', { kind: kind, name: P.name });
    if (kind === 'charge') {
      var ang = angTo(b.x, b.z, tg.x, tg.z), len = Math.min(17, rayToEdge(st, b.x, b.z, ang) - CFG.bossR - 0.6), fill = F(st, 1.15);
      b.face = ang;
      addTele(st, { kind: kind, shape: 'line', x: b.x, z: b.z, ang: ang, len: Math.max(4, len) + CFG.bossR, width: 3.6, fill: fill, dmg: P.dmg });
      end = fill + 0.35 + 0.55;
    } else if (kind === 'stomp') {
      var al = alive(st), k0 = Math.floor(st.rnd() * al.length);
      for (var i = 0; i < 3; i++) st.queue.push({ at: st.t + i * F(st, 0.42), stomp: i, who: al.length ? al[(k0 + i) % al.length].i : 0 });
      end = 2 * F(st, 0.42) + F(st, 0.95) + 0.45;
    } else if (kind === 'sweep') {
      var a2 = angTo(b.x, b.z, tg.x, tg.z), f2 = F(st, 1.0);
      b.face = a2;
      addTele(st, { kind: kind, shape: 'cone', x: b.x, z: b.z, ang: a2, spread: 1.95, r: 8.5, fill: f2, dmg: P.dmg });
      end = f2 + 0.5;
    } else if (kind === 'loop') {
      var f3 = F(st, 1.6);
      addTele(st, { kind: kind, shape: 'donut', x: b.x, z: b.z, r0: 4.2, r1: 12, fill: f3, dmg: P.dmg });
      end = f3 + 0.55;
    } else if (kind === 'summon') {
      b.summonT = CFG.summonEvery;
      var n = Math.min(3, CFG.minionMax - st.minions.length), base = st.rnd() * Math.PI * 2, avgLv = 0;
      st.players.forEach(function (p) { avgLv += p.level / st.players.length; });
      for (var j = 0; j < n; j++) {
        var aa = base + j * Math.PI * 2 / 3, mx = Math.sin(aa) * (st.arenaR - 1.5), mz = Math.cos(aa) * (st.arenaR - 1.5);
        var m = { uid: st.uid++, x: mx, z: mz, hp: Math.round(SK.attack(avgLv) * 3.2), hpMax: 0, target: st.players[(j + 1) % st.players.length].i, hitCd: 1, hitT: 0, t: 0 };
        m.hpMax = m.hp; st.minions.push(m); ev(st, 'minion', { m: m });
      }
      end = 1.1;
    }
    b.act = { kind: kind, until: st.t + end };
  }
  function resolveTele(st, t) {
    var b = st.boss;
    t.done = true;
    var hitList = [];
    st.players.forEach(function (p) {
      if (p.down || p.invulnT > 0) return;
      if (hitTest(t, p.x, p.z, 0.2)) hitList.push(p);
    });
    ev(st, 'slam', { tele: t, hit: hitList.map(function (p) { return p.i; }) });
    hitList.forEach(function (p) { hurt(st, p, t.dmg); });
    if (t.kind === 'charge') {
      var tx = t.x + Math.sin(t.ang) * (t.len - CFG.bossR), tz = t.z + Math.cos(t.ang) * (t.len - CFG.bossR), to = inArena(st, tx, tz, CFG.bossR + 0.3);
      b.move = { t: 0, dur: 0.35, fx: b.x, fz: b.z, tx: to.x, tz: to.z };
    }
  }
  function hurt(st, p, dmg) {
    if (p.down) return;
    p.hp -= dmg; p.hurtT = 0.3;
    ev(st, 'hurt', { who: p.i, amount: dmg, x: p.x, z: p.z });
    if (p.hp <= 0) knockDown(st, p);
    else if (dmg >= 400 && !p.me && st.rnd() < 0.4) say(st, p, '아야!');
  }
  function reviveP(st, p, by) {
    p.down = false; p.hp = Math.round(p.hpMax * (by ? CFG.reviveHp : CFG.autoReviveHp)); p.invulnT = CFG.reviveInvuln; p.downT = 0;
    ev(st, 'revive', { who: p.i, by: by ? by.i : null });
  }

  /* ───────── 봇: 범위 보면 피하고 · 둘러싸서 · 약점 노리고 · 일으켜 준다 ───────── */
  function threats(st, p, all) {
    return st.teles.filter(function (t) { return !t.done && (all || st.t >= t.t0 + (t.react[p.i] || 0.3)); });
  }
  function safeAt(st, list, x, z, pad) {
    if (hyp(x, z) > st.arenaR - 0.9) return false;
    if (hyp(x - st.boss.x, z - st.boss.z) < CFG.bossR + 0.6) return false;
    if (lavaOn(st) && lavaAt(x, z, CFG.lavaPad + 0.1) >= 0) return false;   // 용암 웅덩이도 위험한 자리
    for (var i = 0; i < list.length; i++) if (hitTest(list[i], x, z, list[i].shape === 'donut' ? 0.5 : pad)) return false;
    return true;
  }
  function safeSpot(st, p, list) {
    var b = st.boss, best = null, bestS = 1e9;
    function tryAt(x, z, extra) {
      if (!safeAt(st, list, x, z, 0.8)) return;
      var s = hyp(x - p.x, z - p.z) + 0.25 * Math.abs(hyp(x - b.x, z - b.z) - p.ai.pref) + (extra || 0);
      if (s < bestS) { bestS = s; best = { x: x, z: z }; }
    }
    [1.4, 2.6, 3.8, 5.2, 6.8, 8.5].forEach(function (r) { for (var k = 0; k < 16; k++) { var a = k * Math.PI / 8; tryAt(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r); } });
    for (var k2 = 0; k2 < 12; k2++) { var a2 = k2 * Math.PI / 6; tryAt(b.x + Math.sin(a2) * (CFG.bossR + 1.0), b.z + Math.cos(a2) * (CFG.bossR + 1.0), 0); }
    return best;
  }
  function botThink(st, p) {
    var b = st.boss;
    p.ai.think = 0.12 + st.rnd() * 0.1;
    if (st.quiz) { botQuiz(st, p); return; }   // 퀴즈: 고른 칸으로 걸어간다(공격 · 일으키기 쉼)
    // 0) 사람(나 · 진짜 친구)이 쓰러졌으면 가까운 봇 하나가 일으키러 간다 (나 먼저)
    var me = st.players.filter(function (q) { return q.down && (q.me || q.human); })[0] || st.players[0];
    if (!p.me && me.down && !p.down) {
      var rescuer = null, rd = 1e9;
      st.players.forEach(function (q) { if (!q.me && !q.human && !q.down) { var d = hyp(q.x - me.x, q.z - me.z); if (d < rd) { rd = d; rescuer = q; } } });
      if (rescuer === p && threats(st, p).every(function (t) { return !hitTest(t, me.x, me.z, 0.6); })) {
        if (hyp(p.x - me.x, p.z - me.z) > 1.1) { p.moveTo = lavaOn(st) ? outOfLava(st, me.x, me.z, CFG.lavaPad + 0.1) : { x: me.x, z: me.z }; p.revive = null; }
        else { p.moveTo = null; if (!p.revive) p.revive = { t: 0, of: me.i }; }
        return;
      }
    }
    p.revive = null;
    // 1) 바닥 공격 범위 안이면 빠져나간다 (끝나기 직전이면 구르기)
    var list = threats(st, p), danger = list.filter(function (t) { return hitTest(t, p.x, p.z, t.shape === 'donut' ? 0.5 : 0.7); });
    if (danger.length) {
      var spot = safeSpot(st, p, list);
      if (spot) {
        p.moveTo = spot; p.ai.flee = true;
        var soon = Math.min.apply(null, danger.map(function (t) { return t.t0 + t.fill - st.t; }));
        var reach = hyp(spot.x - p.x, spot.z - p.z) / CFG.botSpeed;
        if (soon < 0.35 && reach > soon && p.dodgeCd <= 0 && !(lavaOn(st) && rollLava(st, p, spot))) order(st, p, { type: 'dodge', x: spot.x, z: spot.z });
        if (st.rnd() < 0.05 && (danger[0].kind === 'charge' || danger[0].kind === 'loop')) say(st, p, danger[0].kind === 'loop' ? '가운데로!' : '피해!');
      }
    } else {
      p.ai.flee = false;
      // 2) 자리 잡기: 보스 둘레에 고르게. 약점이 열리면 등 뒤로
      var slot = p.ai.slot + st.t * 0.05;
      if (b.weak && p.i % 2 === 1) slot = b.face + Math.PI + (p.i === 1 ? -0.45 : 0.45);
      if (b.weak && p.me && p.bot) slot = b.face + Math.PI;
      var want = inArena(st, b.x + Math.sin(slot) * p.ai.pref, b.z + Math.cos(slot) * p.ai.pref, 1.2);
      if (lavaOn(st)) want = outOfLava(st, want.x, want.z, CFG.lavaPad + 0.1);
      if (safeAt(st, list, want.x, want.z, 0.8) && hyp(want.x - p.x, want.z - p.z) > 0.8) p.moveTo = want;
      else if (hyp(want.x - p.x, want.z - p.z) <= 0.8) p.moveTo = null;
    }
    // 3) 공격: 가까운 정령 먼저, 아니면 보스(등이 보이면 약점)
    var tgt = null, md = 4.5;
    st.minions.forEach(function (m) { var d = hyp(m.x - p.x, m.z - p.z); if (d < md) { md = d; tgt = { x: m.x, z: m.z }; } });
    var weakAim = null;
    if (b.weak) { var wp = weakPos(b), behind = Math.abs(angDiff(angTo(b.x, b.z, p.x, p.z), b.face + Math.PI)) < 1.1; if (behind) weakAim = wp; }
    var bossAim = weakAim || { x: b.x, z: b.z }, dB = hyp(b.x - p.x, b.z - p.z);
    if (p.cds.basic <= 0 && !p.lock) {
      if (tgt) order(st, p, { type: 'basic', x: tgt.x, z: tgt.z });
      else if (dB < SK.BASIC.range + CFG.bossR - 0.4) order(st, p, { type: 'basic', x: bossAim.x, z: bossAim.z });
    }
    if (p.lock > 0 || p.ai.flee) return;
    var spread = (st.rnd() - 0.5) * 0.8;
    for (var i = 0; i < SK.ALL.length; i++) {
      var S = SK.ALL[i], SKd = S.kind;
      if (!(p.skills[S.id] > 0) || p.cds[S.id] > 0 || st.rnd() > p.ai.aggro) continue;
      if (SKd === 'dash' && (dB < 3.4 || dB > 9)) continue;
      if (SKd === 'dash' && lavaOn(st) && lavaLine(p.x, p.z, bossAim.x, bossAim.z, 0.3)) continue;   // 용암을 건너는 돌진은 안 한다(끝이 웅덩이일 수 있다)
      if (SKd !== 'dash' && dB > S.range + CFG.bossR) continue;
      if (SKd === 'tide' && b.dizzyT <= 0 && b.hp / b.hpMax > 0.97) continue;
      order(st, p, { type: 'cast', id: S.id, x: bossAim.x + spread, z: bossAim.z + spread });
      break;
    }
  }

  /* ───────── 한 걸음 ───────── */
  function moveToward(p, tx, tz, sp, dt) {
    var dx = tx - p.x, dz = tz - p.z, d = hyp(dx, dz);
    if (d < 0.05) return true;
    var s = Math.min(d, sp * dt);
    p.x += dx / d * s; p.z += dz / d * s; p.face = Math.atan2(dx, dz);
    return d <= sp * dt;
  }
  // 봇 걸음 (기획/33 4절 · Codex 12/5 G6): 지금 자리 → 목적지 줄이 웅덩이(+lavaPad)를 정말 지날 때만 그 웅덩이를 돈다(멀리 · 줄 옆 웅덩이는 무시 — 전엔 멀리 있는 것까지 옆으로 돌다 못 닿았다).
  //   돌 때: 둘레(+RING) 접점으로 곧장 → 둘레를 따라 → 목적지가 트이면 곧장. 도는 쪽은 처음 정할 때 경기장 안에서 짧은 쪽, 같은 웅덩이 · 같은 목적지면 끝까지 그대로(p.ai.detour — 뒤집지 않는다).
  //   이미 띠 안이면 둘레 밖으로부터. 사람 걸음은 그대로(아이가 직접 피한다)
  var RING = 0.3;
  function segNear(L, ax, az, bx, bz) { var dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, k = l2 ? clamp(((L.x - ax) * dx + (L.z - az) * dz) / l2, 0, 1) : 0; return hyp(ax + dx * k - L.x, az + dz * k - L.z); }   // 선분에서 웅덩이 가운데까지 가장 가까운 거리
  function detourSide(st, L, R2, p, tx, tz) {   // +1 = 각이 느는 쪽. 둘레를 도는 길이 경기장 밖으로 나가는 쪽은 안 고른다(끝 웅덩이 = 안쪽으로)
    var od = hyp(p.x - L.x, p.z - L.z), gd = hyp(tx - L.x, tz - L.z), ap = Math.atan2(p.x - L.x, p.z - L.z), ag = Math.atan2(tx - L.x, tz - L.z);
    var bp = od > R2 ? Math.acos(R2 / od) : 0, bg = gd > R2 ? Math.acos(R2 / gd) : 0, best = 1, bc = 1e9, TAU = Math.PI * 2;
    [1, -1].forEach(function (s) {
      var a0 = ap + s * bp, arc = ((s * (ag - s * bg - a0)) % TAU + TAU) % TAU, out = 0;
      for (var k = 0; k <= 16; k++) { var a = a0 + s * arc * k / 16; out = Math.max(out, hyp(L.x + Math.sin(a) * R2, L.z + Math.cos(a) * R2) - (st.arenaR - 0.3)); }
      var c = arc * R2 + (out > 0 ? 1000 + out : 0);
      if (c < bc) { bc = c; best = s; }
    });
    return best;
  }
  function botStep(st, p, tx, tz, sp, dt) {
    if (!lavaOn(st)) { p.ai.detour = null; return moveToward(p, tx, tz, sp, dt); }
    var dx = tx - p.x, dz = tz - p.z, d = hyp(dx, dz), pad = CFG.lavaPad, P = CFG.lavaPools, s = sp * dt, i, L, R, od, wx, wz;
    if (d < 0.05) return true;
    var ux = dx / d, uz = dz / d;
    function go(x, z) { var ex = x - p.x, ez = z - p.z, ed = hyp(ex, ez) || 1e-6; p.x += ex / ed * s; p.z += ez / ed * s; p.face = Math.atan2(ex, ez); return false; }
    for (i = 0; i < P.length; i++) {   // 띠 안: 밖으로 나가는 중이거나 · 목적지가 같은 띠 안이고 곧장 가도 용암을 안 밟으면 그대로, 아니면 가장 가까운 둘레 밖으로
      L = P[i]; R = L.r + pad; od = hyp(p.x - L.x, p.z - L.z) || 1e-6;
      if (od >= R) continue;
      if ((ux * (p.x - L.x) + uz * (p.z - L.z)) / od >= 0 && od >= L.r) continue;
      if (hyp(tx - L.x, tz - L.z) < R && segNear(L, p.x, p.z, tx, tz) > L.r + 0.1) continue;
      var o = outOfLava(st, p.x, p.z, pad); if (hyp(o.x - p.x, o.z - p.z) > 1e-4) { s = Math.min(s, hyp(o.x - p.x, o.z - p.z)); return go(o.x, o.z); }
    }
    var bi = -1, ba = 1e9;   // 줄을 정말 막는 웅덩이 중 가장 앞의 것(목적지가 띠 안이면 용암만 안 밟으면 된다)
    for (i = 0; i < P.length; i++) {
      L = P[i]; R = L.r + pad;
      if (segNear(L, p.x, p.z, tx, tz) >= (hyp(tx - L.x, tz - L.z) < R ? L.r + 0.1 : R)) continue;
      var al = (L.x - p.x) * ux + (L.z - p.z) * uz; if (al < ba) { ba = al; bi = i; }
    }
    if (bi < 0) { var k = Math.min(d, s); p.x += ux * k; p.z += uz * k; p.face = Math.atan2(ux, uz); return d <= s; }
    L = P[bi]; var R2 = L.r + pad + RING, D = p.ai.detour;
    if (!D || D.i !== bi || hyp(D.gx - tx, D.gz - tz) > 1.5) D = p.ai.detour = { i: bi, s: detourSide(st, L, R2, p, tx, tz), gx: tx, gz: tz };
    od = hyp(p.x - L.x, p.z - L.z); var a = Math.atan2(p.x - L.x, p.z - L.z);
    a += od > R2 + 0.02 ? D.s * Math.acos(R2 / od) : D.s * s / R2;   // 멀면 둘레 접점으로 곧장 · 둘레 위면 둘레를 따라 한 걸음
    wx = L.x + Math.sin(a) * R2; wz = L.z + Math.cos(a) * R2;
    return go(wx, wz);
  }
  function rollLava(st, p, spot) {   // 봇 구르기가 용암을 지나거나 웅덩이에서 끝나나(구르기는 거리가 정해져 있다)
    var a = angTo(p.x, p.z, spot.x, spot.z), to = inArena(st, p.x + Math.sin(a) * CFG.dodgeDist, p.z + Math.cos(a) * CFG.dodgeDist);
    return lavaLine(p.x, p.z, to.x, to.z, 0.3);
  }
  function step(st, dt) {
    st.events = [];
    if (st.phase !== 'fight') return st;
    st.t += dt;
    var b = st.boss;
    if (st.forced) { var fo = st.forced; st.forced = null; doForce(st, fo); }
    // 맞힘 · 범위 · 늦게 생기는 범위
    var due = st.hits.filter(function (h) { return h.at <= st.t; });
    if (due.length) { st.hits = st.hits.filter(function (h) { return h.at > st.t; }); due.forEach(function (h) { if (st.phase === 'fight') resolveHit(st, h); }); }
    if (st.phase !== 'fight') return st;
    st.queue = st.queue.filter(function (q) {
      if (q.at > st.t) return true;
      if (q.tele) { st.teles.push(q.tele); ev(st, 'tele', { tele: q.tele }); }
      else if (q.stomp != null) {
        var w = st.players[q.who]; if (!w || w.down) w = alive(st)[0] || st.players[0];
        var at = inArena(st, w.x, w.z, 1);
        addTele(st, { kind: 'stomp', shape: 'circle', x: at.x, z: at.z, r: 2.7, fill: F(st, 0.95), dmg: PATTERNS.stomp.dmg, i: q.stomp });
      }
      return false;
    });
    st.teles = st.teles.filter(function (t) { if (!t.done && st.t >= t.t0 + t.fill) resolveTele(st, t); return !t.done; });
    // 보스
    b.hitT = Math.max(0, b.hitT - dt);
    if (inGimmick(st)) {
      if (b.move) { b.move.t += dt; var gk = Math.min(1, b.move.t / b.move.dur); b.x = b.move.fx + (b.move.tx - b.move.fx) * gk; b.z = b.move.fz + (b.move.tz - b.move.fz) * gk; if (gk >= 1) b.move = null; }
      gimmickStep(st, dt);
    } else if (b.dizzyT > 0) {
      b.dizzyT -= dt;
      if (b.dizzyT <= 0) { b.dizzyT = 0; b.weak = b.phase === 2; b.act = { kind: 'idle', until: 0 }; b.idleT = 0.8; ev(st, 'recover', {}); }
    } else {
      if (!b.enraged && st.t >= CFG.enrageAt) enrage(st);
      if (b.phase === 2) b.summonT -= dt;
      if (b.move) {
        b.move.t += dt; var k = Math.min(1, b.move.t / b.move.dur);
        b.x = b.move.fx + (b.move.tx - b.move.fx) * k; b.z = b.move.fz + (b.move.tz - b.move.fz) * k;
        if (k >= 1) b.move = null;
      } else if (b.act.kind === 'idle') {
        var tg = st.players[b.target]; if (!tg || tg.down) { tg = pickTarget(st); b.target = tg.i; }
        var want = angTo(b.x, b.z, tg.x, tg.z), turn = angDiff(want, b.face);
        b.face += clamp(turn, -dt * 2.6, dt * 2.6);
        var d = hyp(tg.x - b.x, tg.z - b.z), sp = b.enraged ? 3.4 : b.phase === 2 ? 3.0 : 2.4;
        if (d > 4.2) { b.x += Math.sin(b.face) * sp * dt; b.z += Math.cos(b.face) * sp * dt; var ia = inArena(st, b.x, b.z, CFG.bossR + 0.3); b.x = ia.x; b.z = ia.z; }
        b.idleT -= dt;
        if (b.idleT <= 0) startPattern(st, choose(st));
      } else if (st.t >= b.act.until && !st.teles.length && !st.queue.length) {
        b.act = { kind: 'idle', until: 0 };
        var base = b.enraged ? 0.55 : b.phase === 2 ? 0.95 : 1.35;
        b.idleT = base + st.rnd() * 0.7;
        if (b.enraged && st.rnd() < 0.5) b.idleT = 0.2;   // 폭주: 쉬지 않고 이어서
      }
    }
    // 사람들
    st.players.forEach(function (p) {
      p.invulnT = Math.max(0, p.invulnT - dt); p.lock = Math.max(0, p.lock - dt); p.dodgeCd = Math.max(0, p.dodgeCd - dt);
      p.sayT = Math.max(0, p.sayT - dt); p.sayCd = Math.max(0, p.sayCd - dt); p.hurtT = Math.max(0, (p.hurtT || 0) - dt); p.buffT = Math.max(0, (p.buffT || 0) - dt);
      Object.keys(p.cds).forEach(function (k) { p.cds[k] = Math.max(0, p.cds[k] - dt); });
      if (p.down) {
        p.downT -= dt;
        if (p.downT <= 0) reviveP(st, p, null);
        return;
      }
      if (p.bot) { p.ai.think -= dt; if (p.ai.think <= 0) botThink(st, p); }
      if (p.revive) {
        var tgt = st.players[p.revive.of];
        if (!tgt.down) p.revive = null;
        else { p.revive.t += dt; if (p.revive.t >= CFG.reviveTime) { reviveP(st, tgt, p); p.revive = null; say(st, p, '일어나!', true); } }
      }
      if (p.dash) {
        p.dash.t += dt; var kd = SK.moveEase('dash', Math.min(1, p.dash.t / p.dash.dur));
        p.x = p.dash.fx + (p.dash.tx - p.dash.fx) * kd; p.z = p.dash.fz + (p.dash.tz - p.dash.fz) * kd;
        if (kd >= 1) p.dash = null;
      } else if (p.dodge) {
        p.dodge.t += dt; var ko = Math.min(1, p.dodge.t / p.dodge.dur), e = SK.moveEase('dodge', ko);
        p.x = p.dodge.fx + (p.dodge.tx - p.dodge.fx) * e; p.z = p.dodge.fz + (p.dodge.tz - p.dodge.fz) * e;
        if (ko >= 1) p.dodge = null;
      } else if (p.moveTo && p.lock <= 0 && !p.revive) {
        if (p.bot ? botStep(st, p, p.moveTo.x, p.moveTo.z, p.me ? CFG.speed : CFG.botSpeed, dt) : moveToward(p, p.moveTo.x, p.moveTo.z, CFG.speed, dt)) p.moveTo = null;
      }
      // 보스 몸 · 아레나 밖으로 못 나감
      var dx = p.x - b.x, dz = p.z - b.z, dd = hyp(dx, dz), minD = CFG.bossR + CFG.playerR;
      if (dd < minD && !p.dash) { if (dd < 0.01) { dx = 1; dz = 0; dd = 1; } p.x = b.x + dx / dd * minD; p.z = b.z + dz / dd * minD; }
      var ia2 = inArena(st, p.x, p.z); p.x = ia2.x; p.z = ia2.z;   // 변신으로 반지름이 줄면 바깥 사람이 여기서 안으로 밀린다(피해 없음)
      // 용암 웅덩이: 봇은 (롤롤이 몸에 밀려서라도) 웅덩이에 서 있지 않는다 · 사람은 위에 있으면 데인다
      p.burnT = Math.max(0, (p.burnT || 0) - dt);
      if (lavaOn(st) && !p.dash && !p.dodge && lavaAt(p.x, p.z, 0) >= 0) {
        if (p.bot) { var lo = outOfLava(st, p.x, p.z, 0.02); p.x = lo.x; p.z = lo.z; }
        else if (p.invulnT <= 0 && p.burnT <= 0) burn(st, p);
      }
    });
    // 고장 정령 (퀴즈 동안은 멈춤 — 문제를 푸는 동안 물지 않게)
    if (!st.quiz) st.minions.forEach(function (m) {
      var im = inArena(st, m.x, m.z, 0.8); m.x = im.x; m.z = im.z;
      m.t += dt; m.hitCd = Math.max(0, m.hitCd - dt); m.hitT = Math.max(0, m.hitT - dt);
      var tg = st.players[m.target]; if (!tg || tg.down) { var al = alive(st); if (!al.length) return; tg = al[m.uid % al.length]; m.target = tg.i; }
      var dx = tg.x - m.x, dz = tg.z - m.z, d = hyp(dx, dz);
      if (d > 0.8) { m.x += dx / d * CFG.minionSpeed * dt; m.z += dz / d * CFG.minionSpeed * dt; }
      else if (m.hitCd <= 0 && tg.invulnT <= 0) { m.hitCd = 1.0; hurt(st, tg, CFG.minionDmg); ev(st, 'minionBite', { uid: m.uid, who: tg.i }); }
    });
    if (st.t >= CFG.timeMax) finish(st, false);
    return st;
  }

  /* ───────── 발표자용: 넘기기 — 남은 체력을 파티 체급만큼 나눠 깎고, 마지막 조금은 눈앞에서 ───────── */
  function skip(st) {
    var b = st.boss;
    st.events = [];   // 넘기기도 한 걸음처럼: 지난 걸음의 사건을 다시 보내지 않는다(그리는 쪽이 같은 맞힘 · 끝을 두 번 그리지 않게)
    if (st.phase === 'ready') start(st);
    if (st.phase !== 'fight') return false;
    dropQuiz(st); st.quizDone = [true, true]; st.forced = null;   // 퀴즈 · 변신은 마무리만 보여 줄 땐 건너뛴다(변신 모습은 바로)
    var keep = Math.round(b.hpMax * 0.02), remain = b.hp - keep;
    if (remain > 0) {
      var w = st.players.map(function (p) { return estDps(p); }), sum = w.reduce(function (a, c) { return a + c; }, 0);
      st.players.forEach(function (p, i) { var d = Math.round(remain * w[i] / sum); p.damage += d; });
      b.hp = keep;
      st.t = Math.min(CFG.timeMax - 12, Math.max(st.t, st.t + remain / (sum * UPTIME)));
    }
    cancelTeles(st); st.hits = [];
    if (b.phase === 1) { b.phase = 2; ev(st, 'phase2', {}); }
    if (st.arenaR > CFG.arenaR2 || st.trans) {   // 변신 모습 · 줄어든 경기장 · 용암 굴로 바로
      // 바로 내려앉음은 언제나 보낸다(규칙이 여기서 용암을 켜니 그림도 같이 굴로 — 이미 준 뒤 넘기면 빠져 안 보이는 용암에 데던 것, Codex 12/5 G6) · 줄이기는 아직 안 했을 때만(두 번 떼지 않게)
      ev(st, 'transform', { dur: 0, rad: CFG.arenaR2, warn: 0 });
      if (!st.trans || !st.trans.shrunk) ev(st, 'shrink', { rad: CFG.arenaR2 });
      st.trans = null; setArenaR(st, CFG.arenaR2);
    }
    landOnLava(st);
    if (!b.enraged) { b.enraged = true; ev(st, 'enrage', {}); }
    b.dizzyT = 4; b.stagger = 0; b.weak = false; b.move = null; b.act = { kind: 'dizzy', until: st.t + 4 };
    ev(st, 'stagger', { x: b.x, z: b.z });
    st.players.forEach(function (p) { if (p.down) reviveP(st, p, null); if (!p.me) Object.keys(p.cds).forEach(function (k) { if (SK.kind(k) === 'tide') p.cds[k] = 0; }); });
    st.skipped = true; ev(st, 'skip', {});
    return true;
  }

  /* ───────── 진짜 파티: 친구가 나가면 그 자리는 봇이 이어 받는다 (이름 · 체력 · 딜은 그대로) ───────── */
  function toBot(st, who) {
    var p = st.players[who];
    if (!p || p.me) return false;
    p.human = false; p.bot = true; p.moveTo = null; p.ai.think = 0;
    if (st.quiz && !st.quiz.bots[p.i]) quizBotPlan(st, p);   // 퀴즈 도중이면 칸 계획부터(없으면 제자리에 서 있다 쓰러진다 — Codex 12/5)
    return true;
  }
  function result(st) {
    var ranking = st.players.map(function (p) { return { name: p.name, color: p.color, level: p.level, damage: Math.round(p.damage), me: p.me }; })
      .sort(function (a, c) { return c.damage - a.damage; });
    var total = ranking.reduce(function (a, r) { return a + r.damage; }, 0), me = st.players[0];
    return {
      damage: Math.round(me.damage), partyDamage: total, seconds: Math.round(st.endT || st.t), cleared: st.phase === 'won',
      skillUse: Object.assign({}, me.skillUse), ranking: ranking, rank: ranking.findIndex(function (r) { return r.me; }) + 1, skipped: st.skipped
    };
  }

  DL.RaidCore = {
    CFG: CFG, PATTERNS: PATTERNS, SAYS: SAYS, cdKeys: cdKeys, create: create, start: start, step: step, order: order, toBot: toBot, skip: skip, result: result, runHp: runHp, estDps: estDps,
    hitTest: hitTest, inLine: inLine, inCircle: inCircle, inCone: inCone, inDonut: inDonut, weakPos: weakPos, shapeTouches: shapeTouches, impactPoint: impactPoint,
    quizBank: quizBank, quizZone: quizZone, quizSpot: quizSpot, quizBotSpot: quizBotSpot, force: force,
    lavaOn: lavaOn, lavaAt: lavaAt, outOfLava: outOfLava
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DL.RaidCore;
})();
