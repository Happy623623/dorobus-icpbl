/* data.js — 글·숫자 내용 (주인: C). 가상 친구 이름, 처음 상태, 토벌 보상 · 이번 달 보스, 안전 설정, 전광판 문구, 감정표현.
   이야기 선(SPEC 11절): 인물 대사 없음, 아이는 이름으로만.
   12/4 E단계(기획/29): 옛 점검대(오늘의 고장 · 전구 · 기계 단계 · 시즌 · 능력치 · 탈것 · 옛 칭호 · 채팅 대사)는 걷었다.
   운영자 화면이 바꾸는 숫자(raid · raid.boss · safety)는 ops.js(DL.Ops) 한 곳으로만 쓴다. */
(function () {
  'use strict';
  var DL = window.DL = window.DL || {};

  /* 가상 친구 (채팅 이름 색) — 섬 · 파티의 다른 아이들은 컴퓨터가 움직인다 */
  var friends = [
    { id: 'minseo', name: '민서', color: '#F7A8B8' },
    { id: 'hajun', name: '하준', color: '#8EC5FF' },
    { id: 'seoyun', name: '서윤', color: '#FFD27A' },
    { id: 'doyun', name: '도윤', color: '#B9A6F2' },
    { id: 'yerin', name: '예린', color: '#9AE0C8' },
    { id: 'jiho', name: '지호', color: '#FFB38A' }
  ];

  // 같은 결과가 나오도록 씨앗 있는 난수 (코스터 미니게임이 쓴다)
  function seeded(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 토벌 보상 (12/4) — 셀은 판마다 조금(단순 셀 획득만으로 끝나지 않게, 회사 10/12 답), 물건은 우편함 편지로 */
  var raid = {
    /* 이번 달 월드 보스 — 운영자 화면 '이번 달 월드 보스'가 바꾼다. 처음 상태의 worldBoss 가 여기서 나온다(섬 전체가 같이 깎는 HP, 기획/27 3절)
       보스 · 자리 = 섬 지도 '롤러코스터' 동쪽 끝 나무 터널, 롤롤이 = 정비동(섬 지도 '관리동 · 정비동')에서 이상 현상으로 폭주한 차량 */
    boss: { name: '롤롤이', month: '12월', hpMax: 10000000, hpLeft: 6200000, days: 18, start: '2026-12-01', end: '2026-12-31' },
    cellsPerRaid: 60,
    monthCells: 200,      // 토벌 완료 때 순위 보상 편지에 함께 오는 셀
    items: [{ id: 'drop', name: '물방울 결정', n: 12 }, { id: 'bolt', name: '코스터 나사', n: 3 }],
    // 처음 보스를 깨면(토벌 성공) 받는 치장 — 경기장 가운데 보스 상자에서 나와 머리에 씌워진다 · 우편함에도 편지(기획/32 작업자 2).
    // 운영자 화면 '보상표'가 아래 cosmetics 중에서 고른다('' = 없음). 한 아이가 한 번만(player.raid.firstClear)
    firstClear: 'rollo-helmet',
    // 칭호(칭호북 T) — 토벌로만 받는다
    titles: [
      { id: 'first-raid', name: '첫 토벌', how: '월드 보스 토벌에 처음 들어가 끝까지 싸우기', goal: 1 },
      { id: 'dash-5', name: '물살 타는 아이', how: '물살 돌진 Lv5 (이펙트 2단계)', goal: 5 },
      { id: 'rank-10', name: '물살 수호대', how: '이달 딜 순위 4~10위로 토벌 완료', goal: 1 },
      { id: 'rank-3', name: '롤롤이 사냥꾼', how: '이달 딜 순위 1~3위로 토벌 완료', goal: 1 },
      { id: 'raid-5', name: '단골 토벌대', how: '한 달에 토벌 5판', goal: 5 }
    ],
    // 이달 딜 순위 보상 (토벌 완료 때 우편함으로)
    tiers: [
      { id: 'gold', max: 3, name: '1~3위', title: 'rank-3', item: '황금 롤롤이 인형(마이룸 가구)' },
      { id: 'silver', max: 10, name: '4~10위', title: 'rank-10', item: '롤롤이 인형(마이룸 가구)' },
      { id: 'all', max: Infinity, name: '모두에게', title: null, item: '코스터 부품 상자' }
    ]
  };

  /* 치장(머리에 쓰는 것) — 그림은 cosmetics.js 가 도형으로 빚는다(KayKit 머리 뼈에 붙여 섬 · 마이룸 · 토벌에서 같은 모습).
     롤롤이 헬멧 = 이달 보스 「롤롤이」(정비동에서 폭주한 롤러코스터 차량, 기획/27) 생김새를 작게 — 분홍 코스터 차 · 큰 눈 · 볼터치 · 전조등.
     화난 눈썹은 뺀다(보스를 잡고 받는 '내 것'이라 순한 얼굴). 셀로 살 수 없다(토벌로만) */
  var cosmetics = [
    { id: 'rollo-helmet', name: '롤롤이 헬멧', slot: 'head', look: 'rollo', shell: '#ff8fa3', trim: '#fff3e0', desc: '롤롤이를 처음 잡으면 보스 상자에서 나와요' },
    { id: 'rollo-helmet-gold', name: '황금 롤롤이 헬멧', slot: 'head', look: 'rollo', shell: '#ffcf5a', trim: '#fff8e6', desc: '반짝이는 황금 롤롤이 — 운영자가 고른 달에만' }
  ];

  /* 안전 · 과몰입 — 운영자 화면 '안전'이 바꾼다 (ops.js)
     파티 말은 늘 정해진 말만(서버가 글을 나르지 않음) · 섬 채팅은 서버가 가린 뒤 · 신고하면 그 아이 글은 내 화면에서 바로 가림 — 셋은 끌 수 없다 */
  var safety = {
    nudgeMin: 30,         // 이만큼 놀면 쉬어 가기 안내 (분, 0 = 끔)
    parent: { playTime: true, raids: true, titles: true, reports: false },
    teacher: { playTime: true, raids: true, titles: false, reports: true }
  };

  /* 처음 상태 (SPEC 4-1) — 토벌 흐름(12/4 앱 이식, 기획/27 · 28) */
  function initialState() {
    var b = raid.boss;
    return {
      screen: 'title',
      player: { id: 'me', name: '지안', color: '#7CC79A', cells: 1000, level: 7,
        titles: [], inventory: [], playSec: 0,
        wear: { head: null },   // 지금 쓰고 있는 치장(머리) — 인벤토리(I)에서 쓰고 벗는다. 섬 · 마이룸 · 토벌 아바타가 모두 여기를 읽는다(cosmetics.js)
        /* 사람 레벨 · 스킬 · 단축키 · 이번 달 내 딜 · 우편함
           시연 아이: Lv7(경험치 62%) · 기본 스킬 = 롤러코스터 물 넷이 처음부터 Lv1(영균 12/6) → 롤러코스터 미니게임이 크게 키운다 · 다른 기구 계열은 그 점검대에서 연다 */
        tag: null,            // 섬 이름표 '지안 Lv7' (raid-flow.js 가 붙인다)
        exp: 0.62,            // 다음 레벨까지 (0~1)
        skills: skills0(),    // 모든 스킬 칸 { id: { level, xp } } — 규칙은 skills.js normalize 한 곳
        loadout: loadout0(),  // Q W E R 칸 (도감에서 끌어 넣기)
        raidTasks: {},        // 롤러코스터 과제 깬 것 { m300: true, … }
        raid: { myMonth: 212500, runs: 0, last: null, applied: true },   // 이달 내 딜 · 토벌 판 수 · 마지막 판 결과(결과 화면이 쓴다)
        mail: [               // 우편함 (도로버스에 이미 있는 그릇 — 보상 편지)
          { id: 'm-welcome', from: '도로랜드 운영실', title: b.month + ' 월드 보스 「' + b.name + '」가 나타났어요', body: '롤러코스터 나무 터널에 이상 현상이 생겼어요. 섬의 모두가 함께 한 달 동안 토벌해요. 물 스킬은 처음부터 있어요 — 롤러코스터 점검대에서 크게 키워 가요!', items: [], cells: 0, read: false, claimed: true, at: b.month + ' 1일' }
        ]
      },
      // 이달 월드 보스 — 섬 전체가 같이 깎는 HP (서버 없이 꾸민 숫자, 기획/27 3절). 값의 원본은 raid.boss(운영자 화면)
      worldBoss: { month: b.month, boss: b.name, hpMax: b.hpMax, hpLeft: Math.min(b.hpLeft, b.hpMax), days: b.days, start: b.start, end: b.end, done: Math.min(b.hpLeft, b.hpMax) <= 0, scale: 1 },   // 완료 = 남은 HP 0 (운영자가 0 으로 둔 채 처음부터 해도 같다 — 검수 G #8)
      online: 23, channel: '가상의 섬 3채널'
    };
  }

  function skills0() {
    if (DL.Skills && DL.Skills.normalize) return DL.Skills.normalize({});
    return { dash: { level: 1, xp: 0 }, bubble: { level: 1, xp: 0 }, whirl: { level: 1, xp: 0 }, tide: { level: 1, xp: 0 } };   // skills.js 없이 읽힐 때(예비)
  }
  function loadout0() {
    var d = (DL.Skills && DL.Skills.DEFAULT_LOADOUT) || { KeyQ: 'dash', KeyW: 'bubble', KeyE: 'whirl', KeyR: 'tide' };
    return { KeyQ: d.KeyQ, KeyW: d.KeyW, KeyE: d.KeyE, KeyR: d.KeyR };
  }

  /* 전광판 · 채팅 알림 문구 */
  var sign = {
    welcome: '도로랜드에 오신 것을 환영합니다.',   // [L2298]
    online: function (n) { return '지금 가상의 섬에 ' + n + '명'; }
  };

  /* 감정표현 (V) */
  var emotes = [
    { id: 'clap', symbol: '👏', label: '박수' },
    { id: 'heart', symbol: '❤️', label: '하트' },
    { id: 'smile', symbol: '😄', label: '웃음' },
    { id: 'wow', symbol: '😮', label: '놀람' },
    { id: 'wave', symbol: '👋', label: '손 흔들기' }
  ];

  DL.data = {
    friends: friends,
    friendByName: function (name) { return friends.filter(function (f) { return f.name === name; })[0] || null; },
    initialState: initialState,
    raid: raid,
    cosmetics: cosmetics,
    cosmetic: function (id) { return cosmetics.filter(function (c) { return c.id === id; })[0] || null; },
    safety: safety,
    sign: sign,
    emotes: emotes,
    seeded: seeded
  };
})();
