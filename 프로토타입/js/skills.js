/* skills.js — 롤러코스터 계열 물 스킬 넷 · 성장 식 (기획/27 3절). 그림 없이 숫자만 — node 에서도 읽힌다.
   원문: 롤러코스터는 "물을 순환시켜 맑은 물이 흐르도록" 한다 → 이 기구에서 얻는 스킬은 물이다.
   성장 셋: ① 스킬 해금 = 롤러코스터 미니게임 과제(coasterTasks) ② 스킬 레벨 = 이펙트 모양(tier 1 · 2 · 3, 피해는 그대로)
            ③ 사람 레벨 = 체급(피해 damage) · 체력(hp).
   DL.Skills = { LIST, BASIC, MAX_LEVEL, get(id), tier(level), TIERS, damage(id, personLv), attack(personLv), hp(personLv),
                 xpFor(level), addXp(state, amount), XP_MINIGAME, XP_USE, coasterTasks, tasksDone(score), botLevel(personLv),
                 MOVE, aimAt(id, px, pz, face, cx, cz), moveEase(kind, k) }
                 FAMILIES, familyOf(id), TOTAL, SLOTS, DEFAULT_LOADOUT, keyName(code), keyOf(loadout, id), equip(loadout, code, id) }
   MOVE · aimAt · moveEase = 섬과 토벌이 같이 쓰는 움직임 숫자 · 규칙(영균 11/30 "이동 · 조작은 어디서나 똑같이"). 여기 한 곳에만 둔다.
   FAMILIES = 도감 줄(놀이기구마다 그 기구 원문 기능 계열, 영균 12/4) · SLOTS · DEFAULT_LOADOUT · equip = Q W E R 에 골라 끼우기(영균 12/4).
   스킬 키는 스킬에 붙어 있지 않다 — 어느 키에 무엇을 끼웠나(loadout)가 정한다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var MAX_LEVEL = 10;
  // cd = 쿨타임(초) · range = 닿는 거리 · shape = 맞는 모양 · power = 체급 1 기본 공격 대비 배수 · hits = 몇 번 맞나 · impact = 쓰고 나서 맞기까지(초)
  var LIST = [
    { id: 'dash', name: '물살 돌진', desc: '물살을 타고 커서 쪽으로 쭉! 지나가는 길에 부딪혀요', color: '#38c6f4',
      cd: 6, range: 8, shape: 'line', width: 2.4, power: 3.2, hits: 1, impact: 0.24, lock: 0, toCursor: true },   // toCursor: 커서 자리까지(사거리 안) 달려간다 · impact = 달리는 시간(그동안 'busy')
    { id: 'bubble', name: '물방울 폭탄', desc: '커다란 물방울을 던져 펑! 둘레가 다 젖어요', color: '#7fd8ff',
      cd: 4.5, range: 11, shape: 'circle', radius: 2.8, power: 2.6, hits: 1, impact: 0.55, lock: 0.18 },
    { id: 'whirl', name: '소용돌이', desc: '커서 자리에 소용돌이를 만들어 여러 번 맞혀요', color: '#4fb3e8',
      cd: 9, range: 10, shape: 'circle', radius: 3.2, power: 1.0, hits: 6, interval: 0.4, impact: 0.3, lock: 0.2 },
    { id: 'tide', name: '해일', desc: '바다를 불러 앞을 통째로 쓸어요. 필살기!', color: '#2f8cff',
      cd: 24, range: 15, shape: 'line', width: 7, power: 14, hits: 1, impact: 0.7, lock: 0.45 }
  ];
  var BASIC = { id: 'basic', key: 'A', name: '물총', desc: '찍 — 기본 공격', color: '#9fe3ff', cd: 0.42, range: 9, shape: 'line', width: 0.9, power: 1, hits: 1, impact: 0.12, lock: 0.05 };
  // lock = 쓰고 나서 잠깐 굳는 시간(초): 그동안 걷지 않고(누른 걷기는 끝나면 이어 감) 다른 스킬은 'busy'. 구르기 · 물총은 굳어도 된다.
  var BY = {}; LIST.concat([BASIC]).forEach(function (s) { BY[s.id] = s; });

  // 움직임: 걷는 빠르기(초당 m) · 구르기(거리 m · 시간 초 · 쿨타임 초 · 무적 초). 물살 돌진은 위 dash 의 range · impact.
  // 규칙(moba-controls.js 가 지킨다): 스킬 · 구르기는 새 명령 — 걷기 · 공격 대상 · 쫓기를 모두 끊고 그 자리에서 쓴다.
  //   구르기 · 돌진 중 · 스킬을 쓴 뒤 굳는 동안(각 스킬의 lock)에는 다른 스킬을 못 쓴다('busy') — 누른 스킬은 0.4초 동안 기억했다가 끝나면 나간다.
  //   걷는 빠르기 speed 는 섬(world.js, controls:'moba')과 토벌(raid-core.js)이 같이 읽는다.
  var MOVE = { speed: 6.2, dodge: { dist: 4.2, time: 0.28, cd: 1.1, invuln: 0.42 }, castBuffer: 0.4 };
  // 겨눈 자리: 커서 쪽으로, 사거리 안이면 커서 자리 · 밖이면 사거리 끝. 커서가 발밑(0.3 안)이면 바라보는 쪽으로 1칸.
  // full = 그 쪽으로 사거리 끝(해일 · 물총처럼 늘 끝까지 가는 스킬)
  function aimAt(id, px, pz, face, cx, cz) {
    var S = BY[id], R = S ? S.range : 6, dx = cx - px, dz = cz - pz, d = Math.sqrt(dx * dx + dz * dz);
    if (!(d >= 0.3)) { dx = Math.sin(face || 0); dz = Math.cos(face || 0); d = 1; }
    var k = Math.min(d, R) / d;
    return { x: px + dx * k, z: pz + dz * k, ang: Math.atan2(dx, dz), d: Math.min(d, R), dx: dx / d, dz: dz / d, full: { x: px + dx / d * R, z: pz + dz / d * R } };
  }
  // 빠르기 곡선: 물살 돌진 = 고르게, 구르기 = 처음 빠르고 끝에 느리게
  function moveEase(kind, k) { k = k < 0 ? 0 : k > 1 ? 1 : k; return kind === 'dodge' ? 1 - (1 - k) * (1 - k) : k; }

  // 스킬 레벨 → 이펙트 단계. 0 = 잠김
  var TIERS = [
    { n: 0, name: '잠김', color: '#c9c3d6' },
    { n: 1, name: '물방울', color: '#5fb8f0' },
    { n: 2, name: '물결', color: '#a58bff' },
    { n: 3, name: '바다', color: '#ffb627' }
  ];
  function tier(level) { level = +level || 0; return level <= 0 ? 0 : level < 5 ? 1 : level < MAX_LEVEL ? 2 : 3; }

  // 사람 레벨 → 체급 · 체력. 스킬 레벨은 피해에 안 들어간다(모양만 바뀐다)
  function lv(n) { return Math.max(1, Math.floor(+n || 1)); }
  function attack(personLv) { return 150 * (1 + 0.15 * (lv(personLv) - 1)); }
  function damage(id, personLv) { var s = BY[id]; return s ? Math.round(s.power * attack(personLv)) : 0; }
  function hp(personLv) { return Math.round(1000 + 150 * (lv(personLv) - 1)); }

  // 스킬 경험치: 미니게임 한 판이면 크게(1 → 5, 이펙트가 한 단계 바뀜), 쓰면 조금
  var XP_MINIGAME = 300, XP_USE = 2;
  function xpFor(level) { level = +level || 0; return level >= MAX_LEVEL ? Infinity : 30 + 15 * Math.max(1, level); }
  // state = { level, xp } 를 바꾸고 결과를 돌려준다. 잠긴 스킬(level 0)은 오르지 않는다 — 해금은 과제로
  function addXp(state, amount) {
    var s = state || {}, from = +s.level || 0;
    s.level = from; s.xp = +s.xp || 0;
    if (from <= 0) return { level: 0, xp: 0, from: 0, leveledUp: false, tierUp: false };
    s.xp += Math.max(0, +amount || 0);
    while (s.level < MAX_LEVEL && s.xp >= xpFor(s.level)) { s.xp -= xpFor(s.level); s.level += 1; }
    if (s.level >= MAX_LEVEL) { s.level = MAX_LEVEL; s.xp = 0; }
    return { level: s.level, xp: s.xp, from: from, leveledUp: s.level > from, tierUp: tier(s.level) > tier(from) };
  }

  // 롤러코스터 미니게임 과제 — 코스터 onEnd 점수 { meters, signals, seconds } 로 판정
  var coasterTasks = [
    { id: 'm300', text: '롤러코스터 300m 달리기', test: function (s) { return (s && s.meters) >= 300; }, unlock: 'dash' },
    { id: 'sig3', text: '신호등 3개 켜기', test: function (s) { return (s && s.signals) >= 3; }, unlock: 'bubble' },
    { id: 't60', text: '60초 동안 탈선하지 않기', test: function (s) { return (s && s.seconds) >= 60; }, unlock: 'whirl' },
    { id: 'm1000', text: '롤러코스터 1,000m 달리기', test: function (s) { return (s && s.meters) >= 1000; }, unlock: 'tide' }
  ];
  function tasksDone(score) { return coasterTasks.filter(function (t) { return t.test(score || {}); }); }

  /* ───────── 도감 줄: 놀이기구마다 그 기구의 원문 기능 계열 (영균 12/4 "놀이기구 미니게임마다 스킬이 열린다 → 도감에 주르륵") ─────────
     계열 이름 · 한 줄은 원문에서만(9/28 규칙 "고장의 결과는 그 놀이기구의 원문 기능으로"):
       롤러코스터 = 물    — "롤러코스터는 물을 순환시켜 맑은 물이 흐르도록" (자료/도로랜드-이야기책-웹툰-원문-2026-10-12.md 79행 · 자료/도로랜드-스토리-소개-자막.txt 영상 10:38)
       관람차 = 햇빛 · 숲 — "관람차는 태양광을 만들어 나무와 식물에게 물을 주고"(웹툰 77행) · "태양광을 모아 … 나무와 식물에게 빛과 물을"(영상 10:38) · 섬 지도 31행 '태양광 관람차'
       하모니아 = 소리   — "음악을 에너지로 바꿔 시스템 전체를 작동시키는 장치"(웹툰 345행 · 영상 26:32 · 섬 지도 29행)
       전광판 = 소식 · 신호 — "도로랜드의 모든 구역에 중요한 정보를 전달하던 대형 전광판"(웹툰 171행 · 영상 19:40)
       사파리 = 동물     — "기린 · 코끼리 · 얼룩말 · 사자 · 플라밍고가 사는 사파리"(자료/도로랜드-섬-지도-2026-10-19.md 28행)
     시연은 롤러코스터 줄만 스킬이 있다. 나머지 줄은 size 칸만 있고 이름은 만들지 않는다(그 기구 미니게임이 생길 때 정한다). */
  var FAMILIES = [
    { id: 'coaster', ride: '롤러코스터', name: '물', color: '#38c6f4', line: '물을 순환시켜 맑은 물이 흐르게 해요', size: 4, skills: ['dash', 'bubble', 'whirl', 'tide'] },
    { id: 'wheel', ride: '관람차', name: '햇빛 · 숲', color: '#f2b53a', line: '햇빛을 모아 나무와 식물에게 빛과 물을 줘요', size: 4, skills: [] },
    { id: 'harmonia', ride: '하모니아', name: '소리', color: '#a58bff', line: '음악을 에너지로 바꿔 도로랜드 전체를 움직여요', size: 4, skills: [] },
    { id: 'board', ride: '전광판', name: '소식 · 신호', color: '#ff8f5a', line: '도로랜드 모든 구역에 중요한 소식을 전해요', size: 4, skills: [] },
    { id: 'safari', ride: '사파리', name: '동물', color: '#5fbf7f', line: '기린 · 코끼리 · 얼룩말 · 사자 · 플라밍고가 살아요', size: 4, skills: [] }
  ];
  var TOTAL = FAMILIES.reduce(function (n, f) { return n + f.size; }, 0);
  function familyOf(id) { return FAMILIES.filter(function (f) { return f.skills.indexOf(id) >= 0; })[0] || null; }

  /* ───────── 단축키 칸 (영균 12/4 "Q W E R 에 골라 끼는 거, 끌어 넣는 거") ─────────
     loadout = { KeyQ: 스킬 id, KeyW, KeyE, KeyR } — 키(e.code) → 스킬. 물총(우클릭) · 구르기(D)는 고정이라 칸에 안 들어간다.
     칸은 늘 차 있다: 끼우면 그 스킬이 있던 칸과 자리를 바꾸고(다른 칸에 있었으면), 아니면 원래 칸에 있던 스킬은 도감으로 돌아간다.
     잠긴 스킬을 끼울지는 쓰는 쪽(도감)이 막는다 — 여기는 자리 규칙만. */
  var SLOTS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR'];
  var DEFAULT_LOADOUT = { KeyQ: 'dash', KeyW: 'bubble', KeyE: 'whirl', KeyR: 'tide' };
  function keyName(code) { return code ? String(code).replace(/^Key/, '') : ''; }
  function keyOf(loadout, id) { for (var i = 0; i < SLOTS.length; i++) if (loadout && loadout[SLOTS[i]] === id) return SLOTS[i]; return null; }
  // loadout 을 그 자리에서 바꾼다(같은 물체를 섬 조작이 매번 읽는다). 바뀌었으면 true
  function equip(loadout, code, id) {
    if (!loadout || SLOTS.indexOf(code) < 0 || !BY[id] || id === BASIC.id) return false;
    var from = keyOf(loadout, id); if (from === code) return false;
    if (from) loadout[from] = loadout[code] || null;
    loadout[code] = id;
    return true;
  }

  // 파티 봇은 스킬 레벨이 따로 없다 → 사람 레벨을 그대로 스킬 레벨로(10 에서 멈춤)
  function botLevel(personLv) { return Math.min(MAX_LEVEL, lv(personLv)); }

  DL.Skills = {
    LIST: LIST, BASIC: BASIC, MAX_LEVEL: MAX_LEVEL, TIERS: TIERS,
    get: function (id) { return BY[id] || null; },
    tier: tier, attack: attack, damage: damage, hp: hp,
    xpFor: xpFor, addXp: addXp, XP_MINIGAME: XP_MINIGAME, XP_USE: XP_USE,
    coasterTasks: coasterTasks, tasksDone: tasksDone, botLevel: botLevel,
    MOVE: MOVE, aimAt: aimAt, moveEase: moveEase,
    FAMILIES: FAMILIES, familyOf: familyOf, TOTAL: TOTAL,
    SLOTS: SLOTS, DEFAULT_LOADOUT: DEFAULT_LOADOUT, keyName: keyName, keyOf: keyOf, equip: equip
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DL.Skills;
})();
