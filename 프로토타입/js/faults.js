/* faults.js — 함께 고치기 고장 정의 3개 + 판정 (주인: B)
   SPEC 7-3. 순수 함수만 둔다: 브라우저에선 window.DL.FAULTS, node에선 globalThis.DL.FAULTS.

   판 상태(state) 한 벌의 모양 — 회로 담당이 만지는 값 / 코드 담당이 만지는 값
     wirePin  'D2'~'D7'          신호선(주황)이 꽂힌 도로 보드 핀              (회로)
     gndWire  'GND' | null       돌아오는 선(검정)이 GND에 꽂혔나               (회로)
     partFlip true | false       LED·부저가 거꾸로 꽂혔나                        (회로)
     resistor 100 | 220 | 10000  저항 값(Ω)                                     (회로)
     modePin  2~7, mode 'INPUT'|'OUTPUT'        pinMode(modePin, mode);          (코드)
     cmd 'digitalWrite'|'tone', writePin 2~7,   digitalWrite(writePin, level);   (코드)
     level 'HIGH'|'LOW', freq 196|262|330|440   tone(writePin, freq);            (코드)

   확인 신호 4칸 = [코드, 연결, 부품, 출력]. 가상 시험은 앞 칸부터 차례로 보고 처음 false인 칸에서 멈춘다. */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;
  var DL = root.DL = root.DL || {};

  var CELLS = ['code', 'link', 'parts', 'output'];
  var CELL_NAMES = { code: '코드', link: '연결', parts: '부품', output: '출력' };
  var NOTE_NAMES = { 196: '솔', 262: '도', 330: '미', 440: '라' };

  var PIN_OPTS = ['D2', 'D3', 'D4', 'D5', 'D6', 'D7'];
  var NUM_OPTS = [2, 3, 4, 5, 6, 7];
  var RES_OPTS = [100, 220, 10000];
  var FREQ_OPTS = [196, 262, 330, 440];

  var OWNERS = {
    wirePin: 'circuit', gndWire: 'circuit', partFlip: 'circuit', resistor: 'circuit',
    modePin: 'code', mode: 'code', cmd: 'code', writePin: 'code', level: 'code', freq: 'code'
  };

  var BASE = {
    wirePin: 'D5', gndWire: 'GND', partFlip: false, resistor: 220,
    modePin: 5, mode: 'OUTPUT', cmd: 'digitalWrite', writePin: 5, level: 'HIGH', freq: 440
  };

  // 저항 색띠 (넷째 띠 금색 = ±5%)
  var RES_BANDS = {
    100: ['#7A4A2A', '#1E1E22', '#7A4A2A'],     // 갈 검 갈
    220: ['#D8423A', '#D8423A', '#7A4A2A'],     // 빨 빨 갈
    10000: ['#7A4A2A', '#1E1E22', '#F08A24']    // 갈 검 주
  };
  var RES_WORDS = { 100: '갈색-검정-갈색', 220: '빨강-빨강-갈색', 10000: '갈색-검정-주황' };

  function resLabel(v) { return v >= 1000 ? (v / 1000) + 'kΩ' : v + 'Ω'; }

  function merge(a, b) {
    var out = {};
    Object.keys(a).forEach(function (k) { out[k] = a[k]; });
    if (b) Object.keys(b).forEach(function (k) { out[k] = b[k]; });
    return out;
  }

  /* ───────────── 전기 (아이 눈높이 근사) ───────────── */

  // 보드 핀이 내보내는 전압.
  // digitalWrite는 pinMode로 OUTPUT을 정한 핀에서만 5V가 나온다(SPEC 7-3: 처음엔 D3·D5 모두 0V).
  function drive(s, pin) {
    if (pin === '5V') return { v: 5 };
    if (!pin || pin === 'GND') return { v: 0 };
    var n = +String(pin).slice(1);
    if (s.writePin !== n) return { v: 0 };
    if (s.cmd === 'tone') return { v: 2.5, wave: true };          // 빠르게 켜졌다 꺼짐 → 측정기엔 평균 ≈2.5V
    if (s.level !== 'HIGH') return { v: 0 };
    var out = s.modePin === n && s.mode === 'OUTPUT';
    return { v: out ? 5 : 0 };
  }

  // 회로 한 바퀴: 핀 → 신호선 → 저항(a·b) → 부품(b·c) → 검정 선 → GND
  function circuit(f, s) {
    var d = drive(s, s.wirePin);
    var closed = s.gndWire === 'GND';
    var forward = !s.partFlip;
    var flows = d.v > 0 && closed && forward;
    var a = d.v, b, c = closed ? 0 : null;
    var level = 0;   // 부품이 얼마나 일하나: LED 밝기 / 부저 소리 (0~1.3)
    if (flows) {
      if (f.part === 'led') {
        b = s.resistor >= 10000 ? 1.8 : 2.1;
        level = s.resistor >= 10000 ? 0.16 : s.resistor <= 100 ? 1.3 : 1;
      } else {
        b = d.v;
        level = d.wave ? (s.resistor >= 10000 ? 0.15 : 1) : 0;   // 부저는 떨려야(tone) 소리가 난다
      }
    } else {
      b = a;
    }
    return { a: a, b: b, c: c, flows: flows, closed: closed, wave: !!d.wave, level: level };
  }

  function round1(v) { return v == null ? null : Math.round(v * 10) / 10; }

  // 측정기: point = 'pin:D5' | 'pin:5V' | 'pin:GND' | 'wire-sig' | 'wire-gnd' | 'leg:r1' | 'leg:r2' | 'leg:p1' | 'leg:p2'
  // 돌려줌 {v: 숫자|null(어디에도 안 이어짐), wave, label, point}
  function measure(f, s, point) {
    var c = circuit(f, s);
    var v = null, wave = false;
    var label = pointLabel(f, s, point);
    if (point.indexOf('pin:') === 0) {
      var pin = point.slice(4);
      if (pin === s.wirePin) { v = c.a; wave = c.wave; }
      else { var d = drive(s, pin); v = d.v; wave = !!d.wave; }
    } else if (point === 'wire-sig' || point === 'leg:r1') { v = c.a; wave = c.wave; }
    else if (point === 'leg:r2' || point === 'leg:p1') { v = c.b; wave = c.wave; }
    else if (point === 'leg:p2' || point === 'wire-gnd') { v = c.c; }
    return { v: round1(v), wave: wave && v != null && v > 0, label: label, point: point };
  }

  function pointLabel(f, s, point) {
    if (point.indexOf('pin:') === 0) return point.slice(4) + ' 핀';
    var part = f.part === 'led' ? 'LED' : '부저';
    var plusFirst = !s.partFlip;   // p1(저항 쪽 다리)이 +(긴 다리)인가
    switch (point) {
      case 'wire-sig': return '주황 선 끝';
      case 'wire-gnd': return '검정 선 끝';
      case 'leg:r1': return '저항 왼쪽 다리';
      case 'leg:r2': return '저항 오른쪽 다리';
      case 'leg:p1': return part + (plusFirst ? ' 긴 다리(+)' : ' 짧은 다리(−)');
      case 'leg:p2': return part + (plusFirst ? ' 짧은 다리(−)' : ' 긴 다리(+)');
    }
    return point;
  }

  /* ───────────── 판정 ───────────── */

  // 칸마다 {ok, why, target}. why = 멈춘 까닭 id, target = 그 까닭이 있는 판 위 자리(data-k)
  function explain(f, s) {
    var out = [];
    // 코드: 핀 번호가 같고, 내보내기(OUTPUT)이고, 부품에 맞는 명령인가
    var code = { ok: true };
    if (s.modePin !== s.writePin) code = { ok: false, why: 'pins-differ', target: 'chip:writePin' };
    else if (f.part === 'buzzer' && s.cmd !== 'tone') code = { ok: false, why: 'need-tone', target: 'chip:cmd' };
    else if (f.part === 'led' && s.cmd !== 'digitalWrite') code = { ok: false, why: 'need-write', target: 'chip:cmd' };
    else if (s.mode !== 'OUTPUT') code = { ok: false, why: 'mode-input', target: 'chip:mode' };
    else if (s.cmd === 'digitalWrite' && s.level !== 'HIGH') code = { ok: false, why: 'level-low', target: 'chip:level' };
    out.push(code);
    // 연결: 코드가 보내는 핀에 선이 꽂혔고, 돌아오는 길(GND)이 닫혔나
    var link = { ok: true };
    if (s.gndWire !== 'GND') link = { ok: false, why: 'gnd-off', target: 'wire-gnd' };
    else if (s.wirePin !== 'D' + s.writePin) link = { ok: false, why: 'wire-pin', target: 'wire-sig' };
    out.push(link);
    // 부품: 방향
    out.push(s.partFlip ? { ok: false, why: 'flipped', target: 'part' } : { ok: true });
    // 출력: 밝기·소리·음
    var output = { ok: true };
    if (s.resistor >= 10000) output = { ok: false, why: f.part === 'led' ? 'too-dim' : 'too-quiet', target: 'res' };
    else if (f.part === 'buzzer' && f.score && s.freq !== f.score.hz) output = { ok: false, why: 'wrong-note', target: 'chip:freq' };
    out.push(output);
    return out;
  }

  function checks(f, s) { return explain(f, s).map(function (c) { return c.ok; }); }

  // 지금 틀린 곳 전부 (한 칸에 여럿일 수 있다). side = 누가 고칠 수 있나: 'circuit' | 'code' | 'either'
  function issues(f, s) {
    var list = [];
    function add(id, cell, side, target) { list.push({ id: id, cell: cell, side: side, target: target }); }
    if (s.modePin !== s.writePin) add('pins-differ', 'code', 'code', 'chip:writePin');
    if (f.part === 'buzzer' && s.cmd !== 'tone') add('need-tone', 'code', 'code', 'chip:cmd');
    if (f.part === 'led' && s.cmd !== 'digitalWrite') add('need-write', 'code', 'code', 'chip:cmd');
    if (s.mode !== 'OUTPUT') add('mode-input', 'code', 'code', 'chip:mode');
    if (s.cmd === 'digitalWrite' && s.level !== 'HIGH') add('level-low', 'code', 'code', 'chip:level');
    if (s.gndWire !== 'GND') add('gnd-off', 'link', 'circuit', 'wire-gnd');
    if (s.wirePin !== 'D' + s.writePin) add('wire-pin', 'link', 'either', 'wire-sig');
    if (s.partFlip) add('flipped', 'parts', 'circuit', 'part');
    if (s.resistor >= 10000) add(f.part === 'led' ? 'too-dim' : 'too-quiet', 'output', 'circuit', 'res');
    if (f.part === 'buzzer' && f.score && s.freq !== f.score.hz) add('wrong-note', 'output', 'code', 'chip:freq');
    return list;
  }

  // 가상 시험 한 번: 몇 칸까지 초록이 되고 어디서 멈췄나
  function run(f, s) {
    var ex = explain(f, s);
    var stop = -1;
    for (var i = 0; i < ex.length; i++) if (!ex[i].ok) { stop = i; break; }
    var c = circuit(f, s);
    return {
      pass: stop < 0,
      checks: ex.map(function (x) { return x.ok; }),
      stopIndex: stop,
      stopCell: stop < 0 ? null : CELLS[stop],
      why: stop < 0 ? null : ex[stop].why,
      target: stop < 0 ? null : ex[stop].target,
      level: c.level,
      freq: s.cmd === 'tone' ? s.freq : null,
      notes: notes(f, s)
    };
  }

  // 통과해도 기록에 남길 한 줄
  function notes(f, s) {
    var out = [];
    if (f.part === 'led' && s.resistor <= 100 && checks(f, s).every(Boolean)) out.push('밝지만 오래 못 가요 (저항 100Ω)');
    return out;
  }

  // 시험 기록 한 줄 (SPEC 7-2: "1회차 — 연결에서 확인 신호가 멈췄어요")
  var WHY_TAIL = {
    'too-dim': '너무 어두워요', 'too-quiet': '소리가 너무 작아요'
  };
  function logLine(f, s, round, result) {
    if (result.pass) return round + '회차 — 네 칸 모두 확인 신호가 왔어요. 통과';
    var line = round + '회차 — ' + CELL_NAMES[result.stopCell] + '에서 확인 신호가 멈췄어요';
    var tail = WHY_TAIL[result.why];
    if (result.why === 'wrong-note') tail = (NOTE_NAMES[s.freq] || s.freq + 'Hz') + ' 소리가 났어요. 악보 첫 음은 ' + f.score.note;
    return tail ? line + ' (' + tail + ')' : line;
  }

  // 한 사람이 자기 쪽만 만져서 갈 수 있는 모든 상태를 훑는다 (운영자 자동 검사 ②와 같은 일)
  function solo(f, role) {
    var keys = Object.keys(f.options).filter(function (k) { return OWNERS[k] === role; });
    var best = 0, passes = false, count = 0;
    (function walk(i, s) {
      if (i === keys.length) {
        count++;
        var ch = checks(f, s);
        var n = ch.filter(Boolean).length;
        if (n > best) best = n;
        if (n === 4) passes = true;
        return;
      }
      f.options[keys[i]].forEach(function (v) {
        var next = merge(s, {}); next[keys[i]] = v; walk(i + 1, next);
      });
    })(0, merge(f.initial, {}));
    return { role: role, passes: passes, bestCells: best, states: count };
  }

  /* ───────────── 고장 3개 (17 5절 + SPEC 7-3) ───────────── */

  var defs = [
    {
      id: 'wheel-3-10', machine: 'wheel', machineName: '관람차',
      title: '관람차 3번 줄 마지막 전구', star: 2, line: 3, bulb: 10,
      cause: '바닷바람에 선 하나가 헐거워져, 다시 꽂다가 잘못 연결된 곳이 생겼어요.',
      concepts: ['디지털 출력', '핀 번호 맞추기', 'LED 방향'],
      part: 'led', light: '#FFC24B', lightDeep: '#E39B12', lens: '#FFE7A8',
      file: 'wheel_line3.ino', comment: '관람차 3번 줄 · 마지막 전구',
      // SPEC 7-3 (10/19 갱신): 선 D3 · LED 거꾸로 / 코드 pinMode(3, OUTPUT) · digitalWrite(5, HIGH)
      // 한 사람만으론 못 푼다: 코드 핀은 코드 담당만, LED는 회로 담당만 고친다. 3으로 맞추면 선 그대로, 5로 맞추면 선을 D5로.
      initial: { wirePin: 'D3', gndWire: 'GND', partFlip: true, resistor: 220,
        modePin: 3, mode: 'OUTPUT', cmd: 'digitalWrite', writePin: 5, level: 'HIGH', freq: 440 },
      options: { wirePin: PIN_OPTS, partFlip: [false, true], resistor: RES_OPTS,
        modePin: NUM_OPTS, writePin: NUM_OPTS, level: ['HIGH', 'LOW'] },
      solutions: [
        { id: 'code-3', label: '코드 둘 다 3 + 선 D3', set: { writePin: 3, partFlip: false } },
        { id: 'code-5', label: '코드 둘 다 5 + 선 D5', set: { modePin: 5, wirePin: 'D5', partFlip: false } }
      ]
    },
    {
      id: 'coaster-2', machine: 'coaster', machineName: '롤러코스터',
      title: '롤러코스터 2번 신호등', star: 1, signal: 2,
      cause: '레일 옆 신호등 선 하나가 바닷바람에 흔들려 헐거워졌어요.',
      concepts: ['회로 닫기(GND)'],
      part: 'led', light: '#5FD38A', lightDeep: '#2E9E5B', lens: '#C9F2D6',
      file: 'coaster_signal2.ino', comment: '롤러코스터 2번 신호등',
      practice: true,   // ★1 연습 고장: 회로 담당 혼자 풀 수 있다. 짝은 응원만.
      initial: { wirePin: 'D4', gndWire: null, partFlip: false, resistor: 220,
        modePin: 4, mode: 'OUTPUT', cmd: 'digitalWrite', writePin: 4, level: 'HIGH', freq: 440 },
      options: { wirePin: PIN_OPTS, gndWire: [null, 'GND'], partFlip: [false, true], resistor: RES_OPTS,
        modePin: NUM_OPTS, writePin: NUM_OPTS, level: ['HIGH', 'LOW'] },
      solutions: [
        { id: 'plug-gnd', label: '빠진 검정 선을 GND에', set: { gndWire: 'GND' } }
      ]
    },
    {
      id: 'harmonia-1', machine: 'harmonia', machineName: '하모니아',
      title: '하모니아 첫 음', star: 3,
      cause: '부저를 다시 끼우다가 잘못 연결된 곳이 생겼어요.',
      concepts: ['tone()', '주파수', '부저 방향'],
      part: 'buzzer', light: '#5FD0FF',
      file: 'harmonia_first_note.ino', comment: '하모니아 첫 음',
      score: { note: '도', hz: 262 },
      // 회로: 부저 거꾸로 / 코드: digitalWrite로는 떨리지 않는다 → tone(6, 262) (명령 + 주파수)
      initial: { wirePin: 'D6', gndWire: 'GND', partFlip: true, resistor: 100,
        modePin: 6, mode: 'OUTPUT', cmd: 'digitalWrite', writePin: 6, level: 'HIGH', freq: 440 },
      options: { wirePin: PIN_OPTS, partFlip: [false, true], resistor: RES_OPTS,
        modePin: NUM_OPTS, cmd: ['digitalWrite', 'tone'], writePin: NUM_OPTS, level: ['HIGH', 'LOW'], freq: FREQ_OPTS },
      solutions: [
        { id: 'tone-262', label: 'tone(6, 262) + 부저 바로', set: { partFlip: false, cmd: 'tone', freq: 262 } }
      ]
    }
  ];

  function build(def) {
    var f = def;
    f.initial = merge(BASE, def.initial);
    f.owners = {};
    Object.keys(f.options).forEach(function (k) { f.owners[k] = OWNERS[k]; });
    f.fresh = function () { return merge(f.initial, {}); };
    f.checks = function (s) { return checks(f, s); };
    f.explain = function (s) { return explain(f, s); };
    f.issues = function (s) { return issues(f, s); };
    f.run = function (s) { return run(f, s); };
    f.measure = function (s, point) { return measure(f, s, point); };
    f.circuit = function (s) { return circuit(f, s); };
    f.notes = function (s) { return notes(f, s); };
    f.logLine = function (s, round, result) { return logLine(f, s, round, result); };
    f.solo = function (role) { return solo(f, role); };
    f.solve = function (i) { return merge(f.initial, (f.solutions[i || 0] || {}).set); };
    return f;
  }

  var FAULTS = {};
  defs.forEach(function (d) { FAULTS[d.id] = build(d); });

  // 고장 id만 열거되게, 도움 값은 숨겨 붙인다
  function hide(name, value) { Object.defineProperty(FAULTS, name, { value: value, enumerable: false }); }
  hide('CELLS', CELLS);
  hide('CELL_NAMES', CELL_NAMES);
  hide('NOTE_NAMES', NOTE_NAMES);
  hide('OWNERS', OWNERS);
  hide('RES_BANDS', RES_BANDS);
  hide('RES_WORDS', RES_WORDS);
  hide('resLabel', resLabel);
  hide('get', function (id) { return FAULTS[id] || null; });

  DL.FAULTS = FAULTS;
})();
