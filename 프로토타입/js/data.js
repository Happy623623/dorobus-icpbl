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

  /* 날짜: 1일차 = 2026-10-19(월) */
  var WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
  function dateLabel(day) {
    var d = new Date(2026, 9, 19 + (day - 1));
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WEEKDAY[d.getDay()] + ')';
  }
  function shortDate(day) {
    var d = new Date(2026, 9, 19 + (day - 1));
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }

  // 처음 값(오늘의 고장 뽑기가 부팅 때 다시 채운다 — SPEC 13-4-2). mark: 복습 | 미리 보기 | 친구 출제 | 공방
  var FAULTS_TODAY = [
    { id: 'wheel-3-10', machine: 'wheel', title: '관람차 3번 줄 마지막 전구', star: 2, status: 'open', seat: 'wheel',
      level: 0, conceptId: 'digital-out', conceptName: '디지털 출력', mark: '복습', author: null },
    { id: 'coaster-2', machine: 'coaster', title: '롤러코스터 2번 신호등', star: 1, status: 'open', seat: 'coaster',
      level: 0, conceptId: 'digital-out', conceptName: '디지털 출력', mark: '미리 보기', author: null },
    { id: 'harmonia-1', machine: 'harmonia', title: '하모니아 첫 음', star: 3, status: 'open', seat: 'harmonia',
      level: 0, conceptId: 'tone', conceptName: '소리 내기', mark: '공방', author: null }
  ];

  /* 처음 상태 (SPEC 4-1)
     ※ 롤러코스터 signals는 SPEC 예시 [1,1,0,1,1,0,1,0]과 합(5)은 같게 두고 순서만 바꿨다:
        오늘의 고장 '2번 신호등'(index 1)이 꺼져 있어야 제목과 맞는다. */
  function initialState() {
    return {
      screen: 'title',
      day: 1, dateLabel: dateLabel(1),
      player: { id: 'me', name: '지안', color: '#7CC79A', cells: 1000, level: 3, contribution: 0,
        playsToday: 0, playsCap: 3, records: [], titles: [], inventory: [], seat: null,
        learned: ['light-sensor'],   // '이 개념 배웠어요' (대시보드 카드에서 바꿈)
        codex: {},                   // 개념 도감 { id: {count, first, mark, name, dimc, level, pic, line} }
        authored: [],                // 내가 낸 고장 id
        seenCards: [] },             // 판에서 본 개념 카드(repair:card-seen) — 조용히 기록만
      machines: {
        wheel: { name: '관람차', stage: 1, progress: 87, goal: 120, lines: WHEEL_LINES.slice() },
        coaster: { name: '롤러코스터', stage: 1, progress: 54, goal: 120, signals: [1, 0, 1, 1, 1, 0, 1, 0] },
        harmonia: { name: '하모니아', stage: 1, progress: 41, goal: 120 },
        safari: { name: '사파리 도로 카', stage: 0, progress: 0, goal: 120 }   // stage 0 = 잠김. 관람차가 다 살면 1
      },
      online: 23, channel: '가상의 섬 3채널',
      season: { name: '2026 가을 시즌', week: 3, weeks: 12 },
      faultsToday: FAULTS_TODAY.map(function (f) { return Object.assign({}, f); }),
      bulbNames: makeBulbNames(WHEEL_LINES),
      pool: [],            // 오늘의 고장 후보(출제·새로 열린 기계 고장). DL.FAULTS.today()에 넘긴다
      news: [],            // 밤사이 소식 — 다음 날 첫 섬 진입 때 전광판에 흐른다
      flags: { authoring: true, net: true },
      net: { connected: false }
    };
  }

  /* 기계 이름·점검대 */
  var machines = {
    wheel: { name: '관람차', short: '관람차', focus: 'wheel' },
    coaster: { name: '롤러코스터', short: '롤러코스터', focus: 'coaster' },
    harmonia: { name: '하모니아', short: '하모니아', focus: 'harmonia' },
    safari: { name: '사파리 도로 카', short: '도로 카', focus: 'safari', place: '운전면허 시험장' }
  };
  // 옆으로 잇기 순서 (기획/21 3절) — '일주일 뒤'가 이 순서로 지금 단계를 채운다
  var machineOrder = ['wheel', 'coaster', 'harmonia', 'safari'];

  /* 단계 — 다 차면 모두에게 생기는 것 · 아이가 새로 할 수 있는 것 (기획 17 · 6절) */
  var stages = {
    wheel: [
      { n: 1, name: '불', title: '관람차 1단계', headline: '밤에 빛나요',
        unlock: ['섬 어디서나 관람차 불빛이 보여요', '마이룸 창밖에서도 보여요', '2단계 고장(모터·회전)이 열려요'],
        quote: '관람차와 빌딩에 하나둘 불이 들어왔다.', quoteRef: 'L432' },
      { n: 2, name: '돌기', title: '관람차 2단계', headline: '이제 돌아요',
        unlock: ['직접 타기', '꼭대기에서 오늘의 고장 위치 보기', '꼭대기 사진 (50셀) · 마이룸 액자'],
        quote: null },
      { n: 3, name: '잇기', title: '관람차 3단계', headline: '나무와 식물에 물이 가요',
        unlock: ['사파리 도로 카가 열려요', '운전면허 시험장에 도로 카 고장이 생겨요', '살린 관람차는 그대로 남아요'],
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
    ],
    safari: [
      { n: 1, name: '달리기', title: '사파리 도로 카 1단계', headline: '도로 카가 코스를 달려요' },
      { n: 2, name: '동물', title: '사파리 도로 카 2단계', headline: '동물들이 돌아와요' },
      { n: 3, name: '한 바퀴', title: '사파리 도로 카 3단계', headline: '사파리 한 바퀴가 이어져요' }
    ]
  };
  // 새 기계가 열릴 때의 배너 (13-4-5)
  var unlocks = {
    safari: { title: '사파리 도로 카가 열렸어요', headline: '운전면허 시험장에서 고쳐요',
      unlock: ['동물 횡단 STOP 앞에서 멈추게 고쳐요 (적외선 센서 · 조건문)', '도로 카 고장이 오늘의 고장에 올라와요', '고치면 도로 카가 코스를 달려요'] }
  };

  /* 칭호북 (7절 · 한 주) */
  var titles = [
    { id: 'first-light', name: '첫 불을 켠 사람', how: '고장 하나를 고쳐 불을 켜요', goal: 1 },
    { id: 'five-partners', name: '함께 고친 사람 5명', how: '서로 다른 친구 5명과 고쳐요', goal: 5 },
    { id: 'keep-testing', name: '끝까지 시험한 사람', how: '가상 시험 5회차를 넘겨 통과해요', goal: 1 },
    { id: 'star-three', name: '★3을 푼 사람', how: '★3 고장을 풀어요', goal: 1 }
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
      { when: '한 판', me: '시험 기록 1장 · 기여도 +10/20/30(★) · 셀 +30', together: '짝의 이름이 내 기록에, 내 이름이 짝 기록에', island: '전구 하나 + 내 이름' },
      { when: '하루', me: '그날의 고장 3개 (아침 전광판)', together: '[도와줘]에 응해 준 횟수', island: '줄이 다 켜지면 곤돌라에 불' },
      { when: '한 주', me: '칭호북 칭호', together: '단계가 열린 날 모두에게 알림', island: '관람차 단계' },
      { when: '시즌', me: '이름 새긴 기념물', together: '랭킹 순위별 이름표', island: '다음 시즌에도 그대로인 모습' }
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
    yerin: ['하모니아 앞 분수 반짝인다', '하모니아 첫 음은 언제 울릴까'],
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
    lit: function (a, b, what) { return a + '·' + b + '가 ' + what + '을 켰어요'; },
    morning: '새 아침이에요. 오늘의 고장 3개가 올라왔어요',
    newsBulbs: function (n, k) { return '어젯밤 ' + n + '명이 전구 ' + k + '개를 켰어요'; },
    newsSolvedMine: function (a, b, me) { return a + '·' + b + '가 ' + me + '가 낸 고장을 풀었어요'; },
    newsWeek: function (name, next, left) { return '이번 주 ' + name + ' ' + next + '단계까지 ' + left + '개 남았어요'; },
    newsFriendAuthored: function (who) { return who + '가 고장을 하나 냈어요. 오늘의 고장에 올라왔어요'; },
    stageOpen: function (st) { return st.title + ' 완성 · ' + st.headline; },
    online: function (n) { return '지금 가상의 섬에 ' + n + '명'; }
  };

  function stars(n) { return new Array((n || 0) + 1).join('★'); }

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
    'wheel-3-10': ['디지털 출력', '핀 번호 맞추기', 'LED 방향'],
    'coaster-2': ['회로 닫기(GND)'],
    'harmonia-1': ['tone()', '주파수', '부저 방향'],
    'wheel-night-light': ['조도센서 회로', '센서 핀 맞추기', '보다 작으면'],
    'wheel-night-light-easy': ['조도센서 회로', '보다 작으면'],
    'coaster-train-signal': ['적외선 센서와 조건문', '만약 ~이면'],
    'harmonia-first-note': ['초음파로 거리 재기', '부저 방향', '음 높이'],
    'harmonia-first-note-easy': ['초음파로 거리 재기', '음 높이'],
    'safari-stop': ['적외선 센서와 조건문', '만약 ~이면']
  };

  /* 개념 도감 표 (13-4-4) — 고장이 f.concept를 주면 그걸, 아니면 이 표. 레벨은 DLS 커리큘럼 레벨, 0 = 옛 고장 */
  var conceptBook = [
    { id: 'ultrasonic', name: '초음파로 거리 재기', dimc: '메이킹', level: 1, pic: 'sonar', line: '소리를 보내고 돌아오는 시간으로 거리를 재요. 가까우면 숫자가 작아요.' },
    { id: 'light-sensor', name: '조도센서 회로', dimc: '메이킹', level: 3, pic: 'light', line: '조도센서는 밝을수록 큰 숫자를 줘요. 숫자가 작아지면 밤이에요.' },
    { id: 'ir-condition', name: '적외선 센서와 조건문', dimc: '컴퓨팅', level: 5, pic: 'ir', line: '앞에 무언가 지나가면 감지됨. 만약 감지되면 켜고, 아니면 꺼요.' },
    { id: 'api-json', name: 'API · JSON', dimc: '디지털', level: 7, pic: 'led', line: '섬 소식을 받아 와 나뭇잎 화면에 띄워요.', locked: true },
    { id: 'keyframe', name: '조명 · 키프레임', dimc: '디지털', level: 8, pic: 'led', line: '조명 큐를 시간에 맞춰 바꿔요.', locked: true },
    { id: 'digital-out', name: '디지털 출력', dimc: '메이킹', level: 0, pic: 'led', line: '핀에 HIGH를 보내면 LED에 불이 들어와요.' },
    { id: 'tone', name: '소리 내기', dimc: '메이킹', level: 0, pic: 'buzzer', line: 'tone(핀, 주파수)로 부저가 떨리며 음이 나요.' }
  ];
  // 고장 → 개념 (faults.js가 concept를 주지 않을 때)
  var faultConcept = {
    'wheel-3-10': 'digital-out', 'coaster-2': 'digital-out', 'harmonia-1': 'tone',
    'wheel-night-light': 'light-sensor', 'wheel-night-light-easy': 'light-sensor',
    'coaster-train-signal': 'ir-condition', 'safari-stop': 'ir-condition',
    'harmonia-first-note': 'ultrasonic', 'harmonia-first-note-easy': 'ultrasonic'
  };
  // 대시보드 '배운 개념' 체크 목록
  var learnable = ['light-sensor', 'ultrasonic', 'ir-condition', 'digital-out'];
  var DIMC = ['디지털', 'AI', '메이킹', '컴퓨팅'];

  /* 고장 내기(출제) 단서 7개 (13-4-6) — 고장 원인은 평범한 말(SPEC 11절) */
  var clues = ['선 하나가 헐거워졌어요', '다시 꽂다가 잘못 연결된 곳이 있어요', '값 하나가 바뀌었어요',
    '바닷바람에 흔들렸어요', '부품을 다시 끼웠어요', '누가 만진 것 같아요', '밤에 안 켜져요'];
  // 아이 글에서 막는 낱말 (SPEC 11절 이야기 선 + 고장 원인 금지)
  var blockedWords = ['일루아', '원류민', '노아', '루나', '렌', '환원', '응축', '큐브', '이상 현상', '이상현상', '범죄수사과',
    '가라앉', '옛 물길', '초대장', '핏줄', '폭풍', '지진', '번개', '신입사원', '코덱스'];

  DL.data = {
    friends: friends,
    friendByName: function (name) { return friends.filter(function (f) { return f.name === name; })[0] || null; },
    friendById: function (id) { return friends.filter(function (f) { return f.id === id; })[0] || null; },
    initialState: initialState,
    dateLabel: dateLabel,
    shortDate: shortDate,
    machines: machines,
    stages: stages,
    titles: titles,
    rewards: rewards,
    rankingPool: rankingPool,
    chat: chat,
    sign: sign,
    emotes: emotes,
    concepts: concepts,
    conceptBook: conceptBook,
    conceptById: function (id) { return conceptBook.filter(function (c) { return c.id === id; })[0] || null; },
    faultConcept: faultConcept,
    learnable: learnable,
    DIMC: DIMC,
    clues: clues,
    blockedWords: blockedWords,
    machineOrder: machineOrder,
    unlocks: unlocks,
    stars: stars,
    seeded: seeded
  };
})();
