/* kits.js — 키트 고장 엔진 (주인: B). 기획/20 1단계 · 기획/24(수업과 분리).
   도로 키트 모양을 쓴다: 스마트 무드등(조도센서) · 초음파 피아노 · 적외선 신호 · 도트 전광판(도트 매트릭스).
   수업 레벨·회차는 읽지 않는다 — 자리마다 분야(fields)만 고장 JSON 이 정한다.
   코드 손은 글자 코드가 아니라 블록(엔트리 모양) — 블록 안의 값만 고른다.

   힌트 두 갈래 (이름이 다르다):
     f.hintSteps  고장 JSON 의 3단계 힌트 배열 (기획/24 §4, 💡 단추 · 등급 S·A·B) — 엔진은 그대로 옮기기만 한다
     f.hints      문제(issue) id 마다 짝이 주는 말 두 단계 (짝 봇 · 아래 KITS 의 hints)

   faults.js(아두이노 공작소 고장)와 같은 모양의 고장 객체를 만든다:
     fresh() · checks(s) · explain(s) · issues(s) · run(s) · measure(s, point) · logLine(s, round, result) · solo(role) · solve(i)
     + fix(issueId, role, s) — 그 고장을 그 손이 고치는 값 (짝 봇·서버 봇이 쓴다)
     + sim(s) — 시험 상황마다 실제로 무슨 일이 일어나나 (화면 재생용)
   순수 함수만 둔다. 브라우저 window.DL, node globalThis.DL — 서버 판정도 이 파일을 그대로 쓴다.

   확인 신호 4칸 = [코드, 연결, 부품, 출력]. 칸마다 '그 칸의 첫 문제'가 판정이고, 가상 시험은 앞 칸부터 보다가 처음 막힌 칸에서 멈춘다.
   '출력' 칸은 값만 보고 정하지만, 시험 상황 흉내(sim)와 늘 같은 답을 내야 한다 — tests/kits.test.js 가 모든 상태를 훑어 확인한다. */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;
  var DL = root.DL = root.DL || {};

  var CELLS = ['code', 'link', 'parts', 'output'];
  var CELL_NAMES = { code: '코드', link: '연결', parts: '부품', output: '출력' };
  var NOTE_HZ = { '도': 262, '레': 294, '미': 330, '파': 349, '솔': 392, '라': 440 };
  var COLOR_NAMES = { red: '빨강', green: '초록' };

  function merge(a, b) {
    var out = {};
    Object.keys(a).forEach(function (k) { out[k] = a[k]; });
    if (b) Object.keys(b).forEach(function (k) { out[k] = b[k]; });
    return out;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ───────────────────────── 키트 ─────────────────────────
     owners     칸 → 누가 만지나 ('circuit' 회로 손 | 'code' 코드 손)
     base       정상 상태 (JSON 의 initial 이 여기 덮인다)
     scenarios  가상 시험이 차례로 돌려 보는 상황과 기대하는 결과
     now        측정기가 재는 '지금' 상황
     issues     지금 틀린 곳 전부 — {id, cell, side('circuit'|'code'|'either'), target(판 위 자리 data-k)}
     sim        한 상황에서 실제로 일어나는 일 {got, ...}
     fix        고장 하나를 한 손이 고치는 값
     measure    측정기 읽기 {v, lcd, unit, text, label}
     tails      기록 한 줄 뒤에 붙는 '눈에 보인 것' (답이 아니라 관찰)
     hints      막힌 아이에게 짝이 주는 말 두 단계 (어디를 볼까 → 무엇을 할까). 객체 또는 function(f) → 객체
     asks       짝 쪽에서 막혔을 때 짝이 하는 말 · 아이가 알려 줄 수 있는 짧은 말. 객체 또는 function(f) → 객체
     baseFor    (있으면) 고장 JSON 에서 정상 상태 일부를 만든다 — 도트 전광판의 그림 줄                   */
  var KITS = {};

  /* 스마트 무드등 (조도센서) — 관람차 곤돌라 조명: 어두워지면 켜진다 */
  KITS.mood = {
    name: '스마트 무드등', part: 'led',
    owners: { sensePin: 'circuit', ledPin: 'circuit', ledFlip: 'circuit', sensorFace: 'circuit',
      readPin: 'code', op: 'code', limit: 'code', outPin: 'code' },
    base: { sensePin: 'A0', ledPin: 'D5', ledFlip: false, sensorFace: 'sky', readPin: 'A0', op: '<', limit: 50, outPin: 'D5' },
    scenarios: [
      { id: 'day', name: '낮', light: 80, want: 'off' },
      { id: 'dusk', name: '해 질 녘', light: 30, want: 'on' },
      { id: 'night', name: '밤', light: 10, want: 'on' }
    ],
    now: 'night',
    issues: function (f, s, add) {
      if (s.op !== '<') add('op-reversed', 'code', 'code', 'blk:op');
      if (s.sensePin !== s.readPin) add('sense-pin', 'link', 'either', 'wire-sense');
      if (s.ledPin !== s.outPin) add('led-pin', 'link', 'either', 'wire-led');
      if (s.ledFlip) add('led-flipped', 'parts', 'circuit', 'part');
      if (s.sensorFace !== 'sky') add('sensor-face', 'parts', 'circuit', 'sensor');
      if (s.limit > 50) add('limit-high', 'output', 'code', 'blk:limit');
      if (s.limit < 50) add('limit-low', 'output', 'code', 'blk:limit');
    },
    sim: function (f, s, sc) {
      var reading = s.sensePin === s.readPin ? sc.light : null;           // null = 아무것도 안 이어진 핀(값이 들쭉날쭉)
      var cond = reading == null ? null : (s.op === '<' ? reading < s.limit : reading > s.limit);
      var pin = cond === true;
      var lit = pin && s.outPin === s.ledPin && !s.ledFlip;
      var got = reading == null ? 'flicker' : (lit && s.sensorFace === 'led' ? 'flicker' : (lit ? 'on' : 'off'));
      return { reading: reading, cond: cond, pin: pin, lit: lit, got: got };
    },
    fix: function (id, role, s) {
      switch (id) {
        case 'op-reversed': return { op: '<' };
        case 'limit-high': case 'limit-low': return { limit: 50 };
        case 'sense-pin': return role === 'circuit' ? { sensePin: s.readPin } : { readPin: s.sensePin };
        case 'led-pin': return role === 'circuit' ? { ledPin: s.outPin } : { outPin: s.ledPin };
        case 'led-flipped': return { ledFlip: false };
        case 'sensor-face': return { sensorFace: 'sky' };
      }
      return null;
    },
    measure: function (f, s, point, sc) {
      var r = this.sim(f, s, sc);
      if (point === 'sensor') return { v: sc.light, lcd: String(sc.light), unit: '빛', label: '조도센서', text: '받는 빛 ' + sc.light + ' (' + sc.name + ')' };
      if (point === 'pin:A0' || point === 'pin:A1') {
        var pin = point.slice(4);
        if (pin === s.sensePin) return { v: sc.light, lcd: String(sc.light), unit: '빛', label: pin + ' 핀', text: '빛 값 ' + sc.light + ' (' + sc.name + ')' };
        return { v: null, lcd: '?', unit: '빛', label: pin + ' 핀', text: '아무것도 안 이어짐 · 값이 들쭉날쭉' };
      }
      if (/^pin:D\d$/.test(point)) {
        var d = point.slice(4);
        var on = r.pin && s.outPin === d;
        return { v: on ? 5 : 0, lcd: on ? '5.0' : '0.0', unit: 'V', label: d + ' 핀', text: (on ? '5V' : '0V') + ' (' + sc.name + ')' };
      }
      return { v: null, lcd: '-.-', unit: '', label: point, text: '' };
    },
    tails: function (f, s, why, sims) {
      if (why === 'limit-high') return '낮에도 켜져요';
      if (why === 'limit-low') return '해 질 녘엔 안 켜져요';
      return '';
    },
    hints: {
      'op-reversed': ['조건 블록을 소리 내어 읽어 봐. "빛 값이 기준보다 크면 켜기"면 언제 켜질까?', '밤엔 빛 값이 작아. 작을 때 켜려면 < 쪽이야'],
      'limit-high': ['낮(빛 80)에도 켜졌어. 기준 숫자가 너무 큰가 봐', '낮 80보다 작고 해 질 녘 30보다 큰 숫자를 골라 봐'],
      'limit-low': ['해 질 녘(빛 30)엔 안 켜졌어. 기준이 너무 작은가 봐', '30보다 크고 80보다 작은 숫자면 해 질 녘에도 켜져'],
      'sense-pin': ['센서 선이 꽂힌 핀이랑, 코드가 빛을 읽는 핀이 같은지 봐', '선을 코드 핀으로 옮기거나, 코드를 선 핀으로 바꾸면 돼'],
      'led-pin': ['LED 선이 꽂힌 핀이랑, 코드가 켜는 핀이 같은지 봐', '둘 중 한쪽을 다른 쪽에 맞추면 돼'],
      'led-flipped': ['LED 다리 길이를 봐. 긴 다리가 어느 쪽이지?', '긴 다리(+)가 신호선 쪽으로 가게 뒤집어 줘'],
      'sensor-face': ['센서가 어디를 보고 있는지 봐. LED 불빛이 센서로 들어가면 어떻게 될까?', '센서를 하늘 쪽으로 돌려 줘. 제 불빛을 보면 꺼졌다 켜졌다 해']
    },
    asks: {
      'op-reversed': { say: '코드에서 멈췄네. 조건 블록 다시 볼게', chip: '작을 때 켜야 해 (<)' },
      'limit-high': { say: '낮에도 켜졌대. 기준 숫자를 봐야겠다', chip: '기준을 50으로 해 줘' },
      'limit-low': { say: '해 질 녘엔 안 켜졌대. 기준 숫자가 이상한가', chip: '기준을 50으로 해 줘' },
      'led-flipped': { say: '부품에서 멈췄어. LED 다리를 봐야겠다', chip: '긴 다리가 +야. 뒤집어 줘' },
      'sensor-face': { say: '부품에서 멈췄네. 센서 쪽을 볼게', chip: '센서를 하늘로 돌려 줘' }
    },
    say: { pass: '됐다!! 해 지니까 곤돌라에 불 켜졌어!' }
  };

  /* 초음파 피아노 (초음파 센서) — 하모니아 첫 소절: 손이 가까우면 도, 가운데면 미, 멀면 솔 */
  KITS.sonar = {
    name: '초음파 피아노', part: 'buzzer',
    owners: { sonarSwap: 'circuit', buzzPin: 'circuit', buzzFlip: 'circuit', cutA: 'code', cutB: 'code', outPin: 'code' },
    base: { sonarSwap: false, buzzPin: 'D5', buzzFlip: false, cutA: 10, cutB: 20, outPin: 'D5' },
    scenarios: [
      { id: 'near', name: '손 5cm', cm: 5, want: '도' },
      { id: 'mid', name: '손 15cm', cm: 15, want: '미' },
      { id: 'far', name: '손 25cm', cm: 25, want: '솔' }
    ],
    now: 'mid',
    issues: function (f, s, add) {
      if (s.cutA >= s.cutB) add('cut-order', 'code', 'code', 'blk:cutA');
      if (s.sonarSwap) add('sonar-swap', 'link', 'circuit', 'wire-trig');
      if (s.buzzPin !== s.outPin) add('buzz-pin', 'link', 'either', 'wire-buzz');
      if (s.buzzFlip) add('buzz-flipped', 'parts', 'circuit', 'part');
      if (!(s.cutA === 10 && s.cutB === 20)) add('wrong-notes', 'output', 'code', s.cutA !== 10 ? 'blk:cutA' : 'blk:cutB');
    },
    sim: function (f, s, sc) {
      var cm = s.sonarSwap ? 0 : sc.cm;                                      // Trig·Echo 가 바뀌면 거리를 못 재 0cm
      var note = cm < s.cutA ? '도' : (cm < s.cutB ? '미' : '솔');
      var sound = s.outPin === s.buzzPin && !s.buzzFlip;
      return { cm: cm, note: note, got: sound ? note : '없음', hz: sound ? NOTE_HZ[note] : null };
    },
    fix: function (id, role, s) {
      switch (id) {
        case 'cut-order': case 'wrong-notes': return { cutA: 10, cutB: 20 };
        case 'sonar-swap': return { sonarSwap: false };
        case 'buzz-pin': return role === 'circuit' ? { buzzPin: s.outPin } : { outPin: s.buzzPin };
        case 'buzz-flipped': return { buzzFlip: false };
      }
      return null;
    },
    measure: function (f, s, point, sc) {
      var r = this.sim(f, s, sc);
      if (point === 'sensor') return { v: r.cm, lcd: String(r.cm), unit: 'cm', label: '초음파 센서', text: '거리 ' + r.cm + 'cm (' + sc.name + ')' + (s.sonarSwap ? ' · 못 잼' : '') };
      if (point === 'pin:D7' || point === 'pin:D8') {
        var trig = point === 'pin:D7';
        var ok = !s.sonarSwap;
        return { v: ok ? 2.5 : 0, wave: ok, lcd: ok ? '~2.5' : '0.0', unit: 'V', label: point.slice(4) + (trig ? ' (Trig)' : ' (Echo)'),
          text: ok ? (trig ? '떨림 · 소리를 쏘는 중' : '떨림 · 돌아온 소리를 받는 중') : '0V · 아무 일 없음' };
      }
      if (/^pin:D\d$/.test(point)) {
        var d = point.slice(4);
        var on = s.outPin === d;
        return { v: on ? 2.5 : 0, wave: on, lcd: on ? '~2.5' : '0.0', unit: 'V', label: d + ' 핀', text: on ? '떨림 · ' + r.note + ' 소리 신호' : '0V' };
      }
      return { v: null, lcd: '-.-', unit: '', label: point, text: '' };
    },
    tails: function (f, s, why, sims) {
      if (why === 'wrong-notes') return sims.map(function (x) { return x.got; }).join('·') + ' 소리가 났어요. 악보는 도·미·솔';
      return '';
    },
    hints: {
      'cut-order': ['만약 블록은 위에서부터 차례로 봐. 위 조건이 더 넓으면 아래 조건까지 갈 수 있을까?', '위 칸 숫자가 아래 칸 숫자보다 작아야 해'],
      'wrong-notes': ['손 5cm는 도, 15cm는 미, 25cm는 솔이야. 숫자 두 개로 구간을 나눠 봐', '10보다 가까우면 도, 20보다 가까우면 미, 나머지는 솔'],
      'sonar-swap': ['거리가 늘 0cm래. 초음파 센서 선 두 개를 봐', 'Trig는 소리를 쏘는 쪽, Echo는 받는 쪽이야. 두 선을 서로 바꿔 꽂아 줘'],
      'buzz-pin': ['부저 선이 꽂힌 핀이랑, 코드가 소리 내는 핀이 같은지 봐', '한쪽을 다른 쪽에 맞추면 돼'],
      'buzz-flipped': ['부저 위 + 표시가 어느 다리 쪽이지?', '+ 다리가 신호선 쪽으로 가게 뒤집어 줘']
    },
    asks: {
      'cut-order': { say: '코드에서 멈췄어. 만약 블록 순서를 볼게', chip: '위 칸이 더 작아야 해' },
      'wrong-notes': { say: '소리가 악보랑 달라. 구간 숫자를 봐야겠다', chip: '10이랑 20으로 나눠 줘' },
      'sonar-swap': { say: '연결에서 멈췄네. 센서 선을 볼게', chip: 'Trig·Echo 선을 바꿔 꽂아 줘' },
      'buzz-flipped': { say: '부품에서 멈췄어. 부저를 볼게', chip: '+ 다리를 신호선 쪽으로 해 줘' }
    },
    say: { pass: '됐다!! 도·미·솔 났어!' }
  };

  /* IR 신호 (적외선 센서 · 조건문) — 롤러코스터 신호등: 열차가 지나가면 빨강, 비면 초록 */
  KITS.ir = {
    name: '적외선 신호', part: 'signal',
    owners: { irAim: 'circuit', irPin: 'circuit', readPin: 'code', thenColor: 'code' },
    base: { irAim: 'rail', irPin: 'D2', readPin: 'D2', thenColor: 'red' },
    scenarios: [
      { id: 'train', name: '열차가 지나갈 때', train: true, want: 'red' },
      { id: 'empty', name: '빈 레일', train: false, want: 'green' }
    ],
    now: 'train',
    issues: function (f, s, add) {
      if (s.thenColor !== 'red') add('then-green', 'code', 'code', 'blk:then');
      if (s.irPin !== s.readPin) add('ir-pin', 'link', 'either', 'wire-ir');
      if (s.irAim !== 'rail') add('ir-aim', 'parts', 'circuit', 'sensor');
    },
    sim: function (f, s, sc) {
      var seen = s.irAim === 'rail' && s.irPin === s.readPin && sc.train;
      var other = s.thenColor === 'red' ? 'green' : 'red';
      return { seen: seen, got: seen ? s.thenColor : other };
    },
    fix: function (id, role, s) {
      switch (id) {
        case 'then-green': return { thenColor: 'red' };
        case 'ir-pin': return role === 'circuit' ? { irPin: s.readPin } : { readPin: s.irPin };
        case 'ir-aim': return { irAim: 'rail' };
      }
      return null;
    },
    measure: function (f, s, point, sc) {
      var r = this.sim(f, s, sc);
      if (point === 'sensor') {
        var sees = s.irAim === 'rail' ? (sc.train ? '열차 3cm' : '레일 바닥') : '하늘 · 아무것도 없음';
        return { v: s.irAim === 'rail' && sc.train ? 1 : 0, lcd: s.irAim === 'rail' && sc.train ? '1' : '0', unit: '감지', label: '적외선 센서', text: '보는 곳: ' + sees };
      }
      if (point === 'pin:D2' || point === 'pin:D4') {
        var p = point.slice(4);
        var wired = p === s.irPin;
        var v = wired && r.seen ? 1 : 0;
        return { v: wired ? v : null, lcd: wired ? String(v) : '?', unit: '감지', label: p + ' 핀', text: wired ? (v ? '감지됨 (1)' : '안 감지됨 (0)') + ' · ' + sc.name : '아무것도 안 이어짐' };
      }
      return { v: null, lcd: '-.-', unit: '', label: point, text: '' };
    },
    tails: function (f, s, why, sims) {
      if (why === 'ir-aim' || why === 'ir-pin') return '열차가 와도 ' + COLOR_NAMES[sims[0].got] + ' 그대로예요';
      if (why === 'then-green') return '열차가 오는데 초록이 켜져요';
      return '';
    },
    hints: {
      'ir-aim': ['적외선 센서 눈이 어디를 보고 있는지 봐', '센서 눈이 레일을 보게 돌려 줘'],
      'ir-pin': ['센서 선이 꽂힌 핀이랑, 코드가 읽는 핀이 같은지 봐', '한쪽을 다른 쪽에 맞추면 돼'],
      'then-green': ['열차가 올 때 신호가 무슨 색이어야 안전할까?', '감지됐을 땐 빨강으로 바꿔 줘']
    },
    asks: {
      'then-green': { say: '코드에서 멈췄어. 신호 색을 볼게', chip: '감지되면 빨강이야' },
      'ir-aim': { say: '부품에서 멈췄네. 센서를 볼게', chip: '센서를 레일 쪽으로 돌려 줘' }
    },
    say: { pass: '됐다!! 열차 오니까 빨강, 지나가니까 초록!' }
  };

  /* 도트 전광판 (도트 매트릭스) — 섬 전광판: "도트 매트릭스라는 작은 LED 조명들"(웹툰 원문)이 DOROLAND 의 D 를 그린다.
     도트 자리(circuit · 디지털): 모듈을 끼우는 방향 · 신호 선. 목표 그림은 이 자리에서만 보인다(kitboard).
     코드 자리(code · 컴퓨팅): 그림 줄(●○) · 몇 줄까지 반복하나 · 내보내는 핀.
     한 줄 = 글자 8개 '0'/'1' (왼쪽 칸부터). 모듈을 거꾸로 끼우면 모든 줄이 좌우로 뒤집혀 보인다. */
  var DOT_DEFAULT = ['01111000', '01000100', '01000010', '01000010', '01000010', '01000010', '01000100', '01111000'];
  function dotsOf(bits) { return String(bits).replace(/1/g, '●').replace(/0/g, '○'); }
  function mirror(bits) { return String(bits).split('').reverse().join(''); }
  function blankRow(f) { return f.picture[0].replace(/./g, '0'); }
  // 고장 JSON 이 고칠 수 있게 연 줄(r0~r7 중 options 에 있는 것)
  function openRows(f) {
    return Object.keys(f.options || {}).filter(function (k) { return /^r\d+$/.test(k); }).map(function (k) { return +k.slice(1); }).sort(function (a, b) { return a - b; });
  }
  // 고친 뒤에도 남는 '틀린 줄'을 짝이 말할 때 쓰는 줄 (처음 상태에서 틀린 첫 줄, 없으면 연 줄 첫째)
  function sayRow(f) {
    var open = openRows(f);
    var bad = open.filter(function (i) { return f.initial['r' + i] !== f.picture[i]; });
    return bad.length ? bad[0] : (open.length ? open[0] : 0);
  }
  KITS.dots = {
    name: '도트 전광판', part: 'dots', picture: DOT_DEFAULT,
    owners: { panelFlip: 'circuit', dataPin: 'circuit', outPin: 'code', rows: 'code',
      r0: 'code', r1: 'code', r2: 'code', r3: 'code', r4: 'code', r5: 'code', r6: 'code', r7: 'code' },
    base: { panelFlip: false, dataPin: 'D6', outPin: 'D6', rows: 8 },
    baseFor: function (f) {
      var b = {};
      f.picture.forEach(function (row, i) { b['r' + i] = row; });
      b.rows = f.picture.length;
      return b;
    },
    scenarios: [
      { id: 'show', name: '전광판에 띄우기', want: 'match' }
    ],
    now: 'show',
    issues: function (f, s, add) {
      var H = f.picture.length;
      if (s.rows < H) add('loop-short', 'code', 'code', 'blk:rows');
      if (s.dataPin !== s.outPin) add('data-pin', 'link', 'either', 'wire-data');
      if (s.panelFlip) add('panel-flipped', 'parts', 'circuit', 'part');
      for (var i = 0; i < H; i++) {
        if (s['r' + i] !== f.picture[i]) { add('row-wrong', 'output', 'code', 'blk:r' + i); break; }
      }
    },
    sim: function (f, s, sc) {
      var H = f.picture.length, blank = blankRow(f), grid = [];
      var wired = s.dataPin === s.outPin;
      for (var i = 0; i < H; i++) {
        var row = wired && i < s.rows ? s['r' + i] : blank;
        grid.push(s.panelFlip ? mirror(row) : row);
      }
      var got = !wired ? 'blank' : (grid.join('') === f.picture.join('') ? 'match' : 'broken');
      var lit = grid.join('').split('').filter(function (x) { return x === '1'; }).length;
      return { grid: grid, lit: lit, got: got };
    },
    fix: function (id, role, s, f) {
      switch (id) {
        case 'loop-short': return { rows: f.picture.length };
        case 'data-pin': return role === 'circuit' ? { dataPin: s.outPin } : { outPin: s.dataPin };
        case 'panel-flipped': return { panelFlip: false };
        case 'row-wrong': {
          var out = {};
          f.picture.forEach(function (row, i) { out['r' + i] = row; });
          return out;
        }
      }
      return null;
    },
    measure: function (f, s, point, sc) {
      var r = this.sim(f, s, sc);
      var shown = Math.min(s.rows, f.picture.length);
      if (point === 'part') {
        return { v: r.lit, lcd: String(r.lit), unit: '칸', label: '도트 모듈', text: '켜진 칸 ' + r.lit + '개' + (s.panelFlip ? ' · IN 표시가 오른쪽' : ' · IN 표시가 왼쪽') };
      }
      if (point === 'wire-data') point = 'pin:' + s.dataPin;
      if (/^pin:D\d+$/.test(point)) {
        var d = point.slice(4);
        var on = s.outPin === d;
        return { v: on ? 2.5 : 0, wave: on, lcd: on ? '~2.5' : '0.0', unit: 'V', label: d + ' 핀',
          text: on ? '떨림 · 그림 신호 ' + shown + '줄' : '0V · 신호 없음' };
      }
      return { v: null, lcd: '-.-', unit: '', label: point, text: '' };
    },
    tails: function (f, s, why, sims) {
      if (why === 'loop-short') {
        var n = f.picture.length - s.rows;
        return n === 1 ? '맨 아래 줄이 안 켜져요' : '아래 ' + n + '줄이 안 켜져요';
      }
      if (why === 'data-pin') return '전광판이 깜깜해요';
      if (why === 'panel-flipped') return '글자가 좌우로 뒤집혀 보여요';
      if (why === 'row-wrong') return '한 줄이 목표 그림과 달라요';
      return '';
    },
    hints: function (f) {
      var i = sayRow(f), n = i + 1, H = f.picture.length;
      return {
        'loop-short': ['그림은 ' + H + '줄인데, 반복이 몇 줄까지 도는지 봐', '반복을 ' + H + '줄까지로 바꿔 줘'],
        'data-pin': ['전광판 선이 꽂힌 핀이랑, 코드가 그림을 보내는 핀이 같은지 봐', '한쪽을 다른 쪽에 맞추면 돼'],
        'panel-flipped': ['모듈 가장자리의 IN 표시가 어느 쪽에 있지? 목표 그림이랑 좌우가 같아?', '모듈을 뒤집어서 IN이 왼쪽에 오게 바로 끼워 줘'],
        'row-wrong': ['목표 그림이랑 한 줄씩 비교해 보니 ' + n + '번째 줄이 달라', n + '번째 줄은 ' + dotsOf(f.picture[i]) + ' 이어야 해']
      };
    },
    asks: function (f) {
      var i = sayRow(f), n = i + 1, H = f.picture.length;
      return {
        'loop-short': { say: '코드에서 멈췄어. 반복 횟수를 볼게', chip: '반복을 ' + H + '줄까지 해 줘' },
        'panel-flipped': { say: '부품에서 멈췄네. 모듈 방향을 볼게', chip: '모듈을 바로 끼워 줘' },
        'row-wrong': { say: '한 줄이 다르대. 목표 그림은 네 쪽에만 보여. 어느 줄이야?', chip: n + '번째 줄은 ' + dotsOf(f.picture[i]) + ' 모양이야' }
      };
    },
    say: { pass: '됐다!! 전광판에 D가 또렷하게 떴어!' }
  };

  /* ───────────────────────── 고장 객체 만들기 ───────────────────────── */
  function issues(kit, f, s) {
    var list = [];
    kit.issues(f, s, function (id, cell, side, target) { list.push({ id: id, cell: cell, side: side, target: target }); });
    return list;
  }

  function explain(kit, f, s) {
    var list = issues(kit, f, s);
    return CELLS.map(function (c) {
      var it = list.filter(function (i) { return i.cell === c; })[0];
      return it ? { ok: false, why: it.id, target: it.target } : { ok: true };
    });
  }

  function sims(kit, f, s) {
    return kit.scenarios.map(function (sc) {
      var r = kit.sim(f, s, sc);
      r.id = sc.id; r.name = sc.name; r.want = sc.want; r.ok = r.got === sc.want;
      return r;
    });
  }

  function run(kit, f, s) {
    var ex = explain(kit, f, s);
    var stop = -1;
    for (var i = 0; i < ex.length; i++) if (!ex[i].ok) { stop = i; break; }
    var sc = sims(kit, f, s);
    var firstSound = sc.filter(function (x) { return x.hz; })[0];
    return {
      pass: stop < 0,
      checks: ex.map(function (x) { return x.ok; }),
      stopIndex: stop,
      stopCell: stop < 0 ? null : CELLS[stop],
      why: stop < 0 ? null : ex[stop].why,
      target: stop < 0 ? null : ex[stop].target,
      level: sc.every(function (x) { return x.ok; }) ? 1 : 0,           // 출력 세기(밝기) — 수업 레벨 아님. repair.js partReact 가 읽는다
      freq: firstSound ? firstSound.hz : null,
      notes: [],
      scenarios: sc
    };
  }

  function logLine(kit, f, s, round, result) {
    if (result.pass) return round + '회차 — 네 칸 모두 확인 신호가 왔어요. 통과';
    var line = round + '회차 — ' + CELL_NAMES[result.stopCell] + '에서 확인 신호가 멈췄어요';
    var tail = kit.tails(f, s, result.why, result.scenarios || sims(kit, f, s));
    return tail ? line + ' (' + tail + ')' : line;
  }

  function solo(f, role) {
    var keys = Object.keys(f.options).filter(function (k) { return f.owners[k] === role; });
    var best = 0, passes = false, count = 0;
    (function walk(i, s) {
      if (i === keys.length) {
        count++;
        var n = f.checks(s).filter(Boolean).length;
        if (n > best) best = n;
        if (n === 4) passes = true;
        return;
      }
      f.options[keys[i]].forEach(function (v) { var next = merge(s, {}); next[keys[i]] = v; walk(i + 1, next); });
    })(0, f.fresh());
    return { role: role, passes: passes, bestCells: best, states: count };
  }

  function build(def) {
    var kit = KITS[def.kit];
    if (!kit) throw new Error('모르는 키트: ' + def.kit);
    var f = clone(def);
    f.part = f.part || kit.part;
    f.kitName = kit.name;
    if (kit.picture) f.picture = (def.picture || kit.picture).slice();
    f.initial = merge(merge(kit.base, kit.baseFor ? kit.baseFor(f) : null), def.initial);
    f.owners = {};
    Object.keys(f.options).forEach(function (k) { f.owners[k] = kit.owners[k]; });
    f.scenarios = kit.scenarios;
    // 짝 봇 말(문제 id 마다). 고장 JSON 의 3단계 힌트는 f.hintSteps 로 clone 이 이미 옮겼다
    f.hints = merge(typeof kit.hints === 'function' ? kit.hints(f) : kit.hints, def.hints);
    f.asks = merge(typeof kit.asks === 'function' ? kit.asks(f) : kit.asks, def.asks);
    f.passLine = (def.say && def.say.pass) || kit.say.pass;
    var nowSc = kit.scenarios.filter(function (x) { return x.id === kit.now; })[0] || kit.scenarios[0];
    f.fresh = function () { return merge(f.initial, {}); };
    f.issues = function (s) { return issues(kit, f, s); };
    f.explain = function (s) { return explain(kit, f, s); };
    f.checks = function (s) { return explain(kit, f, s).map(function (c) { return c.ok; }); };
    f.sim = function (s) { return sims(kit, f, s); };
    f.run = function (s) { return run(kit, f, s); };
    f.measure = function (s, point) { var m = kit.measure(f, s, point, nowSc); m.point = point; m.wave = !!m.wave; return m; };
    f.notes = function () { return []; };
    f.logLine = function (s, round, result) { return logLine(kit, f, s, round, result); };
    f.solo = function (role) { return solo(f, role); };
    f.solve = function (i) { return merge(f.initial, (f.solutions[i || 0] || {}).set); };
    f.fix = function (id, role, s) {
      var p = kit.fix(id, role, s || f.initial, f);
      if (!p) return null;
      var out = {};
      Object.keys(p).forEach(function (k) { if (f.owners[k] === role) out[k] = p[k]; });
      return Object.keys(out).length ? out : null;
    };
    return f;
  }

  /* DL.FAULT_DATA(묶음) 중 키트 고장을 DL.FAULTS 에 더한다 */
  var F = DL.FAULTS = DL.FAULTS || {};
  (DL.FAULT_DATA || []).forEach(function (d) {
    if (!d.kit || d.kit === 'arduino') return;
    F[d.id] = build(d);
  });

  DL.KITS = KITS;
  DL.Kits = { build: build, CELLS: CELLS, CELL_NAMES: CELL_NAMES, NOTE_HZ: NOTE_HZ, COLOR_NAMES: COLOR_NAMES, dotsOf: dotsOf, mirror: mirror };
})();
