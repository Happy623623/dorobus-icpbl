/* data.js — 글·숫자 내용 (주인: C). 가상 친구, 처음 상태, 채팅 대사, 칭호, 보상표, 전광판 문구.
   이야기 선(SPEC 11절): 인물 대사 없음, 고장 원인은 평범한 말, 아이는 이름으로만. */
(function () {
  'use strict';
  var DL = window.DL = window.DL || {};

  /* 가상 친구 6명 (SPEC 8-9) — 컴퓨터가 움직인다 */
  var friends = [
    { id: 'minseo', name: '민서', color: '#F7A8B8' },
    { id: 'hajun', name: '하준', color: '#8EC5FF' },
    { id: 'seoyun', name: '서윤', color: '#FFD27A' },
    { id: 'doyun', name: '도윤', color: '#B9A6F2' },
    { id: 'yerin', name: '예린', color: '#9AE0C8' },
    { id: 'jiho', name: '지호', color: '#FFB38A' }
  ];

  /* 전구에 새겨진 이름 — 다른 채널 아이들까지 (예시) */
  var NAME_POOL = ['하준', '서윤', '도윤', '예린', '지호', '민서', '시우', '하린', '주원', '유나', '건우', '채원',
    '은우', '소율', '이준', '다은', '현우', '수아', '로운', '아린', '태오', '나은', '준서', '윤슬'];

  // 같은 결과가 나오도록 씨앗 있는 난수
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

  var WHEEL_LINES = [10, 10, 9, 8, 7, 9, 6, 8, 7, 6, 4, 3];

  function makeBulbNames(lines) {
    var rnd = seeded(20261019);
    var out = {};
    lines.forEach(function (count, i) {
      for (var b = 1; b <= count; b++) {
        var a = NAME_POOL[Math.floor(rnd() * NAME_POOL.length)];
        var c = NAME_POOL[Math.floor(rnd() * NAME_POOL.length)];
        if (c === a) c = NAME_POOL[(NAME_POOL.indexOf(a) + 5) % NAME_POOL.length];
        out['wheel:' + (i + 1) + ':' + b] = [a, c];
      }
    });
    out['wheel:1:1'] = ['하준', '서윤'];
    out['wheel:3:9'] = ['도윤', '예린'];
    return out;
  }

  /* 날짜: 1일차 = 2026-11-02(월). 시즌은 달력의 한 달(회사 3차 답 5번) — 수업 시작일과 상관없다 */
  var WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
  function dateLabel(day) {
    var d = new Date(2026, 10, 2 + (day - 1));
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WEEKDAY[d.getDay()] + ')';
  }
  function shortDate(day) {
    var d = new Date(2026, 10, 2 + (day - 1));
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }

  var FAULTS_TODAY = [
    { id: 'wheel-3-10', machine: 'wheel', title: '관람차 3번 줄 마지막 전구', star: 2, status: 'open', seat: 'wheel' },
    { id: 'coaster-2', machine: 'coaster', title: '롤러코스터 2번 신호등', star: 1, status: 'open', seat: 'coaster' },
    { id: 'harmonia-1', machine: 'harmonia', title: '하모니아 첫 소절', star: 3, status: 'open', seat: 'harmonia' },
    { id: 'sign-dots', machine: 'sign', title: '전광판 도트 한 줄', star: 2, status: 'open', seat: 'sign' }
  ];

  /* 큰 고장 — 지도·인포메이션에 잠긴 채 보여 "레벨 올려서 저거 깨야지"를 만든다. 아직 판은 없다(기획/24 7절) */
  var BIG_FAULTS = [
    { id: 'wheel-motor', machine: 'wheel', title: '관람차 메인 모터', star: 4, fields: { circuit: 'M', code: 'C' }, reward: '탈것 부품 · 칭호 · 섬에 이름 기념물' },
    { id: 'harmonia-core', machine: 'harmonia', title: '하모니아 심장 톱니', star: 4, fields: { circuit: 'M', code: 'I' }, reward: '탈것 부품 · 칭호 · 섬에 이름 기념물' }
  ];

  /* 전구 등급 — 이미 켜진 전구에 흰·파·금을 섞어 둔다 (남이 켠 전구도 더 높게 다시 고칠 수 있다) */
  function makeBulbGrades(lines) {
    var rnd = seeded(20261102);
    var out = {};
    lines.forEach(function (count, i) {
      for (var b = 1; b <= count; b++) {
        var r = rnd();
        out['wheel:' + (i + 1) + ':' + b] = r < 0.14 ? 'S' : r < 0.42 ? 'A' : 'B';
      }
    });
    return out;
  }

  /* 처음 상태 (SPEC 4-1)
     ※ 롤러코스터 signals는 SPEC 예시 [1,1,0,1,1,0,1,0]과 합(5)은 같게 두고 순서만 바꿨다:
        오늘의 고장 '2번 신호등'(index 1)이 꺼져 있어야 제목과 맞는다. */
  function initialState() {
    return {
      screen: 'title',
      day: 1, dateLabel: dateLabel(1),
      player: { id: 'me', name: '지안', color: '#7CC79A', cells: 1000, level: 7, contribution: 0,
        playsToday: 0, playsCap: 3, records: [], titles: [], inventory: [], seat: null, seenCards: [],
        /* 능력치 = 분야별 경험치(기획/24 3절). 수업과 상관없이 맡은 자리에서 고쳐야만 오른다.
           시연 아이: 컴퓨팅 Lv.4(민서 옆 코드석에서 한 번 고치면 Lv.5 → 미니 드론) · 메이킹 Lv.2 · AI Lv.1 · 디지털 Lv.1 */
        stats: { M: 150, C: 370, I: 0, D: 40 },
        shards: 4,            // 빛 조각 — 광장 쇼에 쓰면 없어진다
        best: {},             // 고장별 최고 등급 { faultId: 'S'|'A'|'B' }
        vehicle: null,        // 타고 있는 탈것
        vehicles: [],         // 받은 탈것
        /* ── 토벌 흐름(12/4 앱 이식, 기획/27 · 28) — 사람 레벨 · 스킬 · 단축키 · 이번 달 내 딜 · 우편함 ──
           시연 아이: Lv7(경험치 62%) · 물방울 폭탄 Lv3 하나만 열림 → 롤러코스터 과제로 물살 돌진을 연다 */
        tag: null,            // 섬 이름표 '지안 Lv7' (raid-flow.js 가 붙인다)
        exp: 0.62,            // 다음 레벨까지 (0~1)
        skills: { dash: { level: 0, xp: 0 }, bubble: { level: 3, xp: 0 }, whirl: { level: 0, xp: 0 }, tide: { level: 0, xp: 0 } },
        loadout: loadout0(),  // Q W E R 칸 (도감에서 끌어 넣기)
        raidTasks: {},        // 롤러코스터 과제 깬 것 { m300: true, … }
        raid: { myMonth: 212500, runs: 0, last: null, applied: true },   // 이달 내 딜 · 토벌 판 수 · 마지막 판 결과(결과 화면이 쓴다)
        mail: [               // 우편함 (도로버스에 이미 있는 그릇 — 보상 편지)
          { id: 'm-welcome', from: '도로랜드 운영실', title: '12월 월드 보스 「롤롤이」가 나타났어요', body: '롤러코스터 나무 터널에 이상 현상이 생겼어요. 섬의 모두가 함께 한 달 동안 토벌해요. 롤러코스터 점검대에서 스킬을 먼저 얻어 가요!', items: [], cells: 0, read: false, claimed: true, at: '12월 1일' }
        ]
      },
      // 이달 월드 보스 — 섬 전체가 같이 깎는 HP (서버 없이 꾸민 숫자, 기획/27 3절)
      worldBoss: { month: '12월', boss: '롤롤이', hpMax: 10000000, hpLeft: 6200000, days: 18, done: false, scale: 1 },
      machines: {
        wheel: { name: '관람차', stage: 1, progress: 87, goal: 120, lines: WHEEL_LINES.slice() },
        coaster: { name: '롤러코스터', stage: 1, progress: 54, goal: 120, signals: [1, 0, 1, 1, 1, 0, 1, 0] },
        harmonia: { name: '하모니아', stage: 1, progress: 41, goal: 120 },
        sign: { name: '전광판', stage: 1, progress: 63, goal: 120 }
      },
      online: 23, channel: '가상의 섬 3채널',
      season: { name: '2026년 11월 시즌', week: 1, weeks: 4 },
      faultsToday: FAULTS_TODAY.map(function (f) { return Object.assign({}, f); }),
      bigFaults: BIG_FAULTS.map(function (f) { return Object.assign({}, f); }),
      bulbNames: makeBulbNames(WHEEL_LINES),
      bulbGrades: makeBulbGrades(WHEEL_LINES)
    };
  }

  function loadout0() {
    var d = (DL.Skills && DL.Skills.DEFAULT_LOADOUT) || { KeyQ: 'dash', KeyW: 'bubble', KeyE: 'whirl', KeyR: 'tide' };
    return { KeyQ: d.KeyQ, KeyW: d.KeyW, KeyE: d.KeyE, KeyR: d.KeyR };
  }

  /* 토벌 보상 (12/4) — 셀은 판마다 조금(단순 셀 획득만으로 끝나지 않게, 회사 10/12 답), 물건은 우편함 편지로 */
  var raid = {
    cellsPerRaid: 60,
    items: [{ id: 'drop', name: '물방울 결정', n: 12 }, { id: 'bolt', name: '코스터 나사', n: 3 }],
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

  /* 기계 이름·점검대 */
  var machines = {
    wheel: { name: '관람차', short: '관람차', focus: 'wheel' },
    coaster: { name: '롤러코스터', short: '롤러코스터', focus: 'coaster' },
    harmonia: { name: '하모니아', short: '하모니아', focus: 'harmonia' },
    sign: { name: '전광판', short: '전광판', focus: 'sign' }
  };

  /* 능력치로 받는 것 (기획/24 2절) — 분야 Lv.5에 그 분야 탈것. 탈것은 빨라진다 */
  var vehicles = {
    M: { id: 'cart', name: '로봇 카트', how: '메이킹 Lv.5' },
    C: { id: 'drone', name: '미니 드론', how: '컴퓨팅 Lv.5' },
    I: { id: 'bot', name: '도우미 로봇', how: 'AI Lv.5' },
    D: { id: 'board', name: '픽셀 호버보드', how: '디지털 Lv.5' }
  };

  /* 단계 — 다 차면 모두에게 생기는 것 · 아이가 새로 할 수 있는 것 (기획 17 · 6절) */
  var stages = {
    wheel: [
      { n: 1, name: '불', title: '관람차 1단계', headline: '밤에 빛나요',
        unlock: ['섬 어디서나 관람차 불빛이 보여요', '마이룸 창밖에서도 보여요', '2단계 고장(곤돌라 돌리기)이 열려요'],
        quote: '관람차와 빌딩에 하나둘 불이 들어왔다.', quoteRef: 'L432' },
      { n: 2, name: '돌기', title: '관람차 2단계', headline: '이제 돌아요',
        unlock: ['직접 타기', '꼭대기에서 오늘의 고장 위치 보기', '꼭대기 사진 (50셀) · 마이룸 액자'],
        quote: null },
      { n: 3, name: '잇기', title: '관람차 3단계', headline: '나무와 식물에 물이 가요',
        unlock: ['사파리 길이 열려요', '다음 목표는 옆으로: 롤러코스터가 모두의 목표가 돼요', '개념 도감(B)에 모은 카드는 시즌이 바뀌어도 그대로예요'],
        quote: '태양광을 만들어 나무와 식물에게 물을', quoteRef: 'L77' }
    ],
    coaster: [
      { n: 1, name: '신호등', title: '롤러코스터 1단계', headline: '레일 신호등이 켜져요' },
      { n: 2, name: '점검 열차', title: '롤러코스터 2단계', headline: '점검 열차가 달려요' },
      { n: 3, name: '긴 조명', title: '롤러코스터 3단계', headline: '긴 조명이 구역을 이어요' }
    ],
    harmonia: [
      { n: 1, name: '한 음', title: '하모니아 1단계', headline: '첫 음이 울려요' },
      { n: 2, name: '멜로디', title: '하모니아 2단계', headline: '멜로디가 흘러요' },
      { n: 3, name: '오선지', title: '하모니아 3단계', headline: '오선지 빛줄기가 떠요' }
    ]
  };

  /* 칭호북 (7절 · 한 주) */
  var titles = [
    { id: 'first-light', name: '첫 불을 켠 사람', how: '고장 하나를 고쳐 불을 켜요', goal: 1 },
    { id: 'five-partners', name: '함께 고친 사람 5명', how: '서로 다른 친구 5명과 고쳐요', goal: 5 },
    { id: 'keep-testing', name: '끝까지 시험한 사람', how: '가상 시험 5회차를 넘겨 통과해요', goal: 1 },
    { id: 'star-three', name: '★3을 푼 사람', how: '★3 고장을 풀어요', goal: 1 },
    { id: 'helper', name: '도우미', how: '내 자리 분야 Lv.5가 되어, 그 분야가 아직 낮은 짝을 도와 고쳐요', goal: 1 },
    { id: 'relay', name: '이어 달리기', how: '누군가 남겨 둔 판을 이어 받아 고쳐요', goal: 1 },
    { id: 'gold-light', name: '금빛을 켠 사람', how: '힌트 없이 고쳐 S 등급 금빛 전구를 켜요', goal: 1 },
    { id: 'two-fields', name: '수석 정비사', how: '두 분야 능력치를 Lv.5로 올려요', goal: 2 },
    { id: 'all-fields', name: '만능 정비사', how: '네 분야 능력치를 모두 Lv.5로 올려요', goal: 4 }
  ];

  /* 보상 숫자 */
  var rewards = {
    cellsPerPlay: 30,
    playsCap: 3,
    contributionPerStar: 10,
    photoCost: 50,
    bulbColorCost: 30,
    windowCost: 200,
    // 보상표 (언제 × 어디에 남나)
    table: [
      { when: '한 판', me: '시험 기록 1장 · 등급(S·A·B) · 내 자리 분야 경험치 · 빛 조각 · 셀 +30(하루 3판)', together: '짝의 이름이 내 기록에, 내 이름이 짝 기록에', island: '전구 하나 + 내 이름 · 등급만큼 빛(흰·파·금)' },
      { when: '하루', me: '섬 곳곳에 새 고장 (아침 전광판 · 섬 지도)', together: '[도와줘]에 응해 준 횟수 · 광장 쇼', island: '줄이 다 켜지면 곤돌라에 불' },
      { when: '레벨', me: '능력치 Lv.5 탈것 · 칭호 · 상위 고장 열림', together: '도우미 표시 · [도와줘]가 먼저 옴', island: '내가 켠 금빛 전구' },
      { when: '시즌 (매달 1일)', me: '이름 새긴 기념물', together: '랭킹 순위별 이름표 (순위만 처음부터)', island: '장소 · 전구 · 능력치 · 칭호는 그대로' }
    ]
  };

  /* 랭킹에 함께 오르는 아이들 (예시) — 주마다 쌓는 기여도 */
  var rankingPool = (function () {
    var rnd = seeded(7123);
    var extra = ['시우', '하린', '주원', '유나', '건우', '채원', '은우', '소율', '이준', '다은', '현우', '수아', '로운', '아린',
      '태오', '나은', '준서', '윤슬', '서아', '도하', '라온', '하율', '예준', '지유', '선우', '가온', '리아', '시아', '연우',
      '하람', '단비', '우주', '보민', '새봄', '다온', '이안', '온유', '해솔', '나래', '마루', '그린', '봄이', '여름', '세아',
      '루하', '규리', '찬', '이든', '로아', '시온', '한결', '유주', '도아', '해인', '은재', '예솔', '정우'];
    var list = friends.map(function (f) { return { name: f.name, color: f.color }; })
      .concat(extra.map(function (n) { return { name: n }; }));
    return list.map(function (p, i) {
      // 주당 12~84 사이로 고르게 퍼뜨린다
      var rate = Math.round(12 + Math.pow(rnd(), 1.4) * 72);
      if (p.name === '민서') rate = 78;
      if (p.name === '하준') rate = 66;
      return { name: p.name, color: p.color || null, rate: rate, id: 'r' + i };
    });
  })();

  /* 채팅 대사 — 짧게, 아이 말투, 안전하게 */
  var chat = {
    idle: [
      '관람차 불 진짜 예쁘다',
      '누구 롤러코스터 같이 할 사람?',
      '하모니아 소리 조금 들려',
      '오늘 고장 몇 개 남았어?',
      '나 방금 측정기 처음 써 봤어',
      '3번 줄만 켜지면 곤돌라에 불 들어온대',
      '여기 바다 소리 좋다',
      '전광판에 내 이름 나왔었어 ㅎㅎ',
      'LED 긴 다리가 + 맞지?',
      '나무 옆에서 노을 보는 중',
      '다들 몇 판 했어?',
      '회전목마 계속 돈다 ㅋㅋ'
    ],
    minseoHelp: '관람차 3번 줄 같이 고칠 사람~ 마지막 하나야',
    minseoHelpAgain: '관람차 쪽 짝 구해요~',
    jihoArrive: ['왔다~ 다들 뭐 해?', '포털 타고 왔어!'],
    coasterWork: ['선 하나가 헐거워졌나 봐', '측정기 줘 볼래?', 'GND 다시 꽂아 볼게'],
    coasterDone: ['됐다! 신호등 켜졌어', '오 초록불!'],
    yerin: ['하모니아 앞 분수 반짝인다', '하모니아 첫 소절은 언제 울릴까'],
    doyunEmote: ['👋', '😄', '✨'],
    reactLight: ['오 3번 줄 다 켜졌다!', '곤돌라에 불 들어왔어!', '와 예쁘다', '축하해!!'],
    reactSignal: ['신호등 하나 더 켜졌다', '좋아!'],
    reactNote: ['방금 하모니아 소리 났지?', '도 소리다!'],
    reactStage: ['관람차 돈다!!', '나도 타 볼래', '와 다 같이 했다'],
    reactStageFirst: ['밤인데 관람차가 엄청 밝아', '창밖에서도 보이겠다'],
    reactStageLast: ['사파리 문 열렸대!', '나무가 자랐어'],
    newDay: ['좋은 아침~', '오늘 고장 새로 올라왔다'],
    // 아이가 친 말에 쉬운 낱말로 반응
    replies: [
      { re: /안녕|하이|ㅎㅇ|반가/, say: ['안녕~ 반가워', '안녕!'] },
      { re: /같이|도와|짝/, say: ['관람차 쪽에 짝 찾는 친구 있었어', '나 지금 하모니아 앞이야'] },
      { re: /고마워|땡큐|감사/, say: ['나도 고마워!', 'ㅎㅎ 좋아'] },
      { re: /\?|뭐|어떻게|어디/, say: ['음 나도 잘 모르겠어', '전광판 보면 나와!'] },
      { re: /예쁘|멋지|좋다|최고/, say: ['그치!!', '나도 그렇게 생각해'] }
    ],
    fallbackReply: ['ㅎㅎ 좋아', '오 그렇구나', '나도!']
  };

  /* 전광판 문구 */
  var sign = {
    welcome: '도로랜드에 오신 것을 환영합니다.',   // [L2298]
    lightCaption: '관람차와 빌딩에 하나둘 불이 들어왔다.',  // [L432]
    faultLine: function (f) { return '오늘의 고장 · ' + f.title + ' ' + stars(f.star); },
    lit: function (a, b, what) { return a + '·' + b + particle(b, '이', '가') + ' ' + what + particle(what, '을', '를') + ' 켰어요'; },
    morning: '새 아침이에요. 오늘의 고장 3개가 올라왔어요',
    stageOpen: function (st) { return st.title + ' 완성 · ' + st.headline; },
    online: function (n) { return '지금 가상의 섬에 ' + n + '명'; }
  };

  function stars(n) { return new Array((n || 0) + 1).join('★'); }
  function particle(word, withBatchim, without) {   // 받침에 맞는 조사 (ui.js 와 같은 규칙)
    var ch = String(word).charCodeAt(String(word).length - 1);
    if (ch < 0xAC00 || ch > 0xD7A3) return without;
    return ((ch - 0xAC00) % 28) ? withBatchim : without;
  }

  /* 감정표현 (V) */
  var emotes = [
    { id: 'clap', symbol: '👏', label: '박수' },
    { id: 'heart', symbol: '❤️', label: '하트' },
    { id: 'smile', symbol: '😄', label: '웃음' },
    { id: 'wow', symbol: '😮', label: '놀람' },
    { id: 'wave', symbol: '👋', label: '손 흔들기' }
  ];

  /* 다시 쓰는 개념 (B가 payload로 보내지 않을 때의 예비) */
  var concepts = {
    'wheel-3-10': ['조도센서', '만약 ~라면', 'LED 방향'],
    'coaster-2': ['적외선 센서'],
    'harmonia-1': ['초음파 센서', '만약 · 아니면 만약', '부저 방향'],
    'sign-dots': ['픽셀 · 도트', '반복', '좌우 뒤집기']
  };

  DL.data = {
    friends: friends,
    friendByName: function (name) { return friends.filter(function (f) { return f.name === name; })[0] || null; },
    friendById: function (id) { return friends.filter(function (f) { return f.id === id; })[0] || null; },
    initialState: initialState,
    raid: raid,
    dateLabel: dateLabel,
    shortDate: shortDate,
    machines: machines,
    stages: stages,
    titles: titles,
    rewards: rewards,
    rankingPool: rankingPool,
    vehicles: vehicles,
    chat: chat,
    sign: sign,
    emotes: emotes,
    concepts: concepts,
    stars: stars,
    seeded: seeded
  };
})();
