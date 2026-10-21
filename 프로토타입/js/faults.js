/* faults.js — 함께 고치기 판정 (주인: B1). SPEC 7-3 + 13-1.
   고장 정의는 data/faults/<id>.json (doroland.fault/2) → node tools/faults-build.mjs → js/faults.data.js(DL.FAULT_DATA.faults).
   이 파일은 그 목록을 읽어 판정 객체를 만든다. 순수 함수만 둔다: 브라우저에선 window.DL.FAULTS, node에선 globalThis.DL.FAULTS.

   판 상태(state) 한 벌 = 회로 칸 + 코드 칸을 한 객체에 펼친 것. 칸 이름은 SPEC 13-1-1 표가 유일한 이름이다.
   옛 키트(led·buzzer)
     wirePin  'D2'~'D7'          신호선(주황)이 꽂힌 도로 보드 핀              (회로)
     gndWire  'GND' | null       돌아오는 선(검정)이 GND에 꽂혔나               (회로)
     partFlip true | false       LED·부저가 거꾸로 꽂혔나                        (회로)
     resistor 100 | 220 | 10000  저항 값(Ω)                                     (회로)
     modePin  2~7, mode 'INPUT'|'OUTPUT'        pinMode(modePin, mode);          (코드)
     cmd 'digitalWrite'|'tone', writePin 2~7,   digitalWrite(writePin, level);   (코드)
     level 'HIGH'|'LOW', freq 196|262|330|440   tone(writePin, freq);            (코드)
   새 키트(light L3 · ir L5 · sonar L1)는 KITS 표 참고. 판정 규칙은 SPEC 13-1-2.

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
    if (a) Object.keys(a).forEach(function (k) { out[k] = a[k]; });
    if (b) Object.keys(b).forEach(function (k) { out[k] = b[k]; });
    return out;
  }

  /* ───────────── 전기 (아이 눈높이 근사) — 옛 키트 led·buzzer ───────────── */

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

  /* ───────────── 판정 — 옛 키트 led·buzzer (SPEC 7-3, 바꾸지 않는다) ───────────── */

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

  // 한 사람이 자기 쪽만 만져서 갈 수 있는 모든 상태를 훑는다 (운영자 자동 검사 ②와 같은 일). 모든 키트 공통.
  function solo(f, role) {
    var keys = Object.keys(f.options).filter(function (k) { return f.owners[k] === role; });
    var best = 0, passes = false, count = 0;
    (function walk(i, s) {
      if (i === keys.length) {
        count++;
        var ch = f.checks(s);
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

  /* ───────────── 키트 표 (SPEC 13-1-1) ───────────── */

  var ACTS = ['켜기', '끄기'];
  var KITS = {
    led: {
      circuit: { wirePin: PIN_OPTS, gndWire: [null, 'GND'], partFlip: [false, true], resistor: RES_OPTS },
      code: { modePin: NUM_OPTS, mode: ['INPUT', 'OUTPUT'], cmd: ['digitalWrite'], writePin: NUM_OPTS, level: ['HIGH', 'LOW'] }
    },
    buzzer: {
      circuit: { wirePin: PIN_OPTS, gndWire: [null, 'GND'], partFlip: [false, true], resistor: RES_OPTS },
      code: { modePin: NUM_OPTS, mode: ['INPUT', 'OUTPUT'], cmd: ['digitalWrite', 'tone'], writePin: NUM_OPTS, level: ['HIGH', 'LOW'], freq: FREQ_OPTS }
    },
    light: {
      circuit: { sensorPin: ['A0', 'A1'], ledPin: PIN_OPTS, gndWire: [null, 'GND'], partFlip: [false, true], resistor: RES_OPTS },
      code: { readPin: ['A0', 'A1'], cmp: ['<', '>'], threshold: [100, 300, 600, 900], outPin: NUM_OPTS, onAct: ACTS, offAct: ACTS }
    },
    ir: {
      circuit: { sensorPin: PIN_OPTS, ledPin: PIN_OPTS, gndWire: [null, 'GND'], partFlip: [false, true], resistor: RES_OPTS },
      code: { readPin: NUM_OPTS, when: ['감지됨', '안 됨'], outPin: NUM_OPTS, onAct: ACTS, offAct: ACTS }
    },
    sonar: {
      circuit: { sensorPin: PIN_OPTS, buzzerPin: PIN_OPTS, gndWire: [null, 'GND'], partFlip: [false, true] },
      code: { readPin: NUM_OPTS, cmp: ['<', '>'], dist: [5, 10, 20, 40], outPin: NUM_OPTS, note: FREQ_OPTS }
    }
  };
  var MACHINES = ['wheel', 'coaster', 'harmonia', 'safari', 'tree', 'stage'];
  var MACHINE_NAMES = { wheel: '관람차', coaster: '롤러코스터', harmonia: '하모니아', safari: '사파리 도로 카', tree: '홀로그램 고목', stage: '그랜드 스테이지' };
  var MACHINE_COLORS = {
    wheel: ['#FFC24B', '#E39B12', '#FFE7A8'], coaster: ['#5FD38A', '#2E9E5B', '#C9F2D6'],
    harmonia: ['#5FD0FF', '#2A9FD6', '#CDEFFF'], safari: ['#F08A24', '#C2661A', '#FFD9B0'],
    tree: ['#7CC79A', '#3E9A63', '#D6F2E1'], stage: ['#C38BFF', '#8E55D6', '#EBDCFF']
  };
  var SENSOR_NAMES = { light: '조도센서', ir: '적외선 센서', sonar: '초음파 센서' };
  function isLegacyKit(kit) { return kit === 'led' || kit === 'buzzer'; }

  /* ───────────── 판정 — 새 키트 light·ir·sonar (SPEC 13-1-2) ───────────── */

  // 가상 시험 환경 둘: on = 켜져야(울려야) 하는 때, off = 꺼져야 하는 때
  function envs(f) {
    var sc = f.scene || {};
    if (f.kit === 'light') return { on: { light: sc.light != null ? sc.light : 120 }, off: { light: sc.day != null ? sc.day : 800 } };
    if (f.kit === 'ir') return { on: { train: true }, off: { train: false } };
    return { on: { dist: sc.dist != null ? sc.dist : 7 }, off: { dist: sc.far != null ? sc.far : 100 } };
  }
  // 지금 장면 하나(측정기·불빛이 보여 주는 것): 밤 · 열차 옴 · 손 7cm. scene으로 바꿀 수 있다
  function current(f) {
    var sc = f.scene || {};
    if (f.kit === 'light') return { light: sc.light != null ? sc.light : 120 };
    if (f.kit === 'ir') return { train: sc.train !== false };
    return { dist: sc.dist != null ? sc.dist : 7 };
  }
  function cond2(s, value) { return s.cmp === '<' ? value < s.threshold : value > s.threshold; }
  // 코드만 보고: 이 환경에서 LED가 켜지나(부저가 울리나)
  function wantsOn(f, s, env) {
    if (f.kit === 'light') return (cond2(s, env.light) ? s.onAct : s.offAct) === '켜기';
    if (f.kit === 'ir') {
      var c = s.when === '감지됨' ? !!env.train : !env.train;
      return (c ? s.onAct : s.offAct) === '켜기';
    }
    return s.cmp === '<' ? env.dist < s.dist : env.dist > s.dist;
  }
  function outWire(f) { return f.kit === 'sonar' ? 'buzzerPin' : 'ledPin'; }
  function sensorMatches(f, s) { return f.kit === 'light' ? s.sensorPin === s.readPin : s.sensorPin === 'D' + s.readPin; }
  function noteWord(hz) { return NOTE_NAMES[hz] ? NOTE_NAMES[hz] + '(' + hz + ')' : hz + 'Hz'; }

  // 코드 칸에서 틀린 것 전부 (앞의 것이 멈춘 까닭). {why, target, say}
  function codeProblems(f, s) {
    var out = [];
    var E = envs(f), on = wantsOn(f, s, E.on), off = wantsOn(f, s, E.off);
    if (f.kit !== 'light' && s.readPin === s.outPin) out.push({ why: 'pin-clash', target: 'chip:outPin', say: '읽는 핀과 내보내는 핀이 같아요' });
    if (f.kit === 'light' || f.kit === 'ir') {
      if (!(on && !off)) {
        var night = f.kit === 'light';
        var say = !on ? (night ? '밤인데 안 켜져요' : '열차가 와도 안 켜져요') : (night ? '낮에도 켜져 있어요' : '열차가 없어도 켜져 있어요');
        if (s.onAct === s.offAct) out.push({ why: 'same-act', target: 'chip:onAct', say: night ? '밤에도 낮에도 똑같아요' : '열차가 와도 안 와도 똑같아요' });
        else if (night && cond2(s, E.on.light) === cond2(s, E.off.light)) out.push({ why: s.threshold <= E.on.light ? 'threshold-low' : 'threshold-high', target: 'chip:threshold', say: say });
        else if (s.onAct === '켜기') {
          // 할 일은 바른데 조건이 거꾸로
          out.push(night ? { why: 'cmp-flip', target: 'chip:cmp', say: say } : { why: 'when-flip', target: 'chip:when', say: say });
        } else out.push({ why: 'act-flip', target: 'chip:onAct', say: say });
      }
    } else {
      if (!on) {
        out.push(s.cmp === '<' ? { why: 'dist-short', target: 'chip:dist', say: '소리가 안 나요' } : { why: 'cmp-flip', target: 'chip:cmp', say: '소리가 안 나요' });
      } else if (off) out.push({ why: 'always-on', target: 'chip:cmp', say: '손이 없어도 울려요' });
      var goal = (f.scene || {}).note;
      if (goal && s.note !== goal) out.push({ why: 'wrong-note', target: 'chip:note', say: noteWord(s.note) + ' 소리가 나요. 악보 첫 음은 ' + (NOTE_NAMES[goal] || goal) });
    }
    return out;
  }

  function linkProblems(f, s) {
    var out = [];
    if (s.gndWire !== 'GND') out.push({ why: 'gnd-off', target: 'wire-gnd' });
    if (!sensorMatches(f, s)) out.push({ why: 'sensor-pin', target: 'wire-sensor', pair: ['sensorPin', 'readPin'] });
    if (s[outWire(f)] !== 'D' + s.outPin) out.push({ why: 'wire-pin', target: 'wire-sig', pair: [outWire(f), 'outPin'] });
    return out;
  }

  function explainV2(f, s) {
    var code = codeProblems(f, s), link = linkProblems(f, s);
    function cell(list) { return list.length ? { ok: false, why: list[0].why, target: list[0].target, say: list[0].say } : { ok: true }; }
    var out = [cell(code), cell(link)];
    out.push(s.partFlip ? { ok: false, why: 'flipped', target: 'part' } : { ok: true });
    if (f.kit !== 'sonar' && s.resistor >= 10000) out.push({ ok: false, why: 'too-dim', target: 'res', say: '너무 어두워요' });
    else out.push({ ok: true });
    return out;
  }

  // 짝지은 두 칸(회로 칸, 코드 칸)을 누가 고칠 수 있나 — editable 기준
  function pairSide(f, pair) {
    var c = f.options.hasOwnProperty(pair[0]), k = f.options.hasOwnProperty(pair[1]);
    return c && !k ? 'circuit' : k && !c ? 'code' : 'either';
  }

  function issuesV2(f, s) {
    var list = [];
    codeProblems(f, s).forEach(function (p) { list.push({ id: p.why, cell: 'code', side: 'code', target: p.target }); });
    linkProblems(f, s).forEach(function (p) { list.push({ id: p.why, cell: 'link', side: p.pair ? pairSide(f, p.pair) : 'circuit', target: p.target }); });
    if (s.partFlip) list.push({ id: 'flipped', cell: 'parts', side: 'circuit', target: 'part' });
    if (f.kit !== 'sonar' && s.resistor >= 10000) list.push({ id: 'too-dim', cell: 'output', side: 'circuit', target: 'res' });
    return list;
  }

  // 핀이 내보내는 전압 — 지금 장면(밤 · 열차 옴 · 손 7cm)에서
  function driveV2(f, s, pin) {
    if (pin === '5V') return { v: 5 };
    if (!pin || pin === 'GND') return { v: 0 };
    var sens = sensorOut(f);
    if (pin === s.sensorPin) return sens;
    if (pin.charAt(0) === 'A') return { v: 0 };
    var n = +pin.slice(1);
    if (n !== s.outPin) return { v: 0 };
    if (!wantsOn(f, s, current(f))) return { v: 0 };
    return f.kit === 'sonar' ? { v: 2.5, wave: true } : { v: 5 };
  }
  // 센서 신호선에 흐르는 값
  function sensorOut(f) {
    var e = current(f);
    if (f.kit === 'light') return { v: round1(e.light / 1023 * 5) };              // 밤 120 → 0.6V, 낮 800 → 3.9V
    if (f.kit === 'ir') return e.train ? { v: 5, text: '감지됨' } : { v: 0, text: '안 됨' };
    return { v: 2.5, wave: true, text: '거리 ' + e.dist + 'cm' };
  }

  function circuitV2(f, s) {
    var d = driveV2(f, s, s[outWire(f)]);
    if (s[outWire(f)] === s.sensorPin) d = { v: 0 };
    var closed = s.gndWire === 'GND';
    var flows = d.v > 0 && closed && !s.partFlip;
    var a = d.v, b, c = closed ? 0 : null, level = 0;
    var res = f.kit === 'sonar' ? 220 : s.resistor;
    if (flows) {
      if (f.part === 'led') {
        b = res >= 10000 ? 1.8 : 2.1;
        level = res >= 10000 ? 0.16 : res <= 100 ? 1.3 : 1;
      } else { b = d.v; level = d.wave ? 1 : 0; }
    } else b = a;
    return { a: a, b: b, c: c, flows: flows, closed: closed, wave: !!d.wave, level: level };
  }

  function measureV2(f, s, point) {
    var c = circuitV2(f, s), sens = sensorOut(f);
    var r = { v: null, wave: false };
    if (point.indexOf('pin:') === 0) {
      var pin = point.slice(4);
      r = pin === s[outWire(f)] ? { v: c.a, wave: c.wave } : driveV2(f, s, pin);
    } else if (point === 'wire-sensor' || point === 'leg:s2') r = sens;
    else if (point === 'leg:s1') r = { v: 5 };
    else if (point === 'wire-sig' || point === 'leg:r1') r = { v: c.a, wave: c.wave };
    else if (point === 'leg:r2' || point === 'leg:p1') r = { v: f.kit === 'sonar' && point === 'leg:r2' ? c.a : c.b, wave: c.wave };
    else if (point === 'leg:p2' || point === 'wire-gnd') r = { v: c.c };
    var out = { v: round1(r.v), wave: !!r.wave && r.v != null && r.v > 0, label: pointLabelV2(f, s, point), point: point };
    if (r.text) out.text = r.text;
    return out;
  }

  function pointLabelV2(f, s, point) {
    var sn = SENSOR_NAMES[f.kit] || '센서';
    if (point === 'wire-sensor') return '파랑 선 끝';
    if (point === 'leg:s1') return sn + ' + 다리';
    if (point === 'leg:s2') return sn + ' 신호 다리';
    return pointLabel(f, s, point);
  }

  function runV2(f, s) {
    var ex = explainV2(f, s);
    var stop = -1;
    for (var i = 0; i < ex.length; i++) if (!ex[i].ok) { stop = i; break; }
    var c = circuitV2(f, s);
    return {
      pass: stop < 0,
      checks: ex.map(function (x) { return x.ok; }),
      stopIndex: stop,
      stopCell: stop < 0 ? null : CELLS[stop],
      why: stop < 0 ? null : ex[stop].why,
      target: stop < 0 ? null : ex[stop].target,
      say: stop < 0 ? null : (ex[stop].say || null),
      level: c.level,
      freq: f.kit === 'sonar' && wantsOn(f, s, current(f)) ? s.note : null,
      notes: notesV2(f, s, ex)
    };
  }

  function notesV2(f, s, ex) {
    var out = [];
    if (f.kit !== 'sonar' && s.resistor <= 100 && (ex || explainV2(f, s)).every(function (x) { return x.ok; })) out.push('밝지만 오래 못 가요 (저항 100Ω)');
    return out;
  }

  function logLineV2(f, s, round, result) {
    if (result.pass) return round + '회차 — 네 칸 모두 확인 신호가 왔어요. 통과';
    var line = round + '회차 — ' + CELL_NAMES[result.stopCell] + '에서 확인 신호가 멈췄어요';
    return result.say ? line + ' (' + result.say + ')' : line;
  }

  /* ───────────── 블록·칩 글·부품 (SPEC 13-2) ───────────── */

  var CMP_TEXT = { '<': '보다 작으면', '>': '보다 크면' };
  function chipText(key, value) {
    if (key === 'outPin' || key === 'writePin' || key === 'modePin' || key === 'readPin') {
      return typeof value === 'number' ? 'D' + value : String(value);
    }
    if (key === 'cmp') return CMP_TEXT[value] || String(value);
    if (key === 'note' || key === 'freq') return NOTE_NAMES[value] ? NOTE_NAMES[value] + '(' + value + ')' : String(value);
    if (key === 'dist') return value + 'cm';
    if (key === 'threshold') return String(value);
    return String(value);
  }

  function blocks(f, s) {
    s = s || f.initial;
    function ch(k) { return { chip: k }; }
    if (f.kit === 'led' || f.kit === 'buzzer') {
      return [
        { kind: 'set', parts: ['핀 모드', ch('modePin'), ch('mode')] },
        { kind: 'do', parts: [ch('cmd'), ch('writePin'), ch(s.cmd === 'tone' ? 'freq' : 'level')] }
      ];
    }
    if (f.kit === 'light') {
      return [
        { kind: 'set', parts: ['빛 값', '←', '빛 읽기', ch('readPin')] },
        { kind: 'if', parts: ['만약', '빛 값이', ch('threshold'), ch('cmp')] },
        { kind: 'do', indent: 1, parts: [ch('onAct'), ch('outPin')] },
        { kind: 'else', parts: ['아니면'] },
        { kind: 'do', indent: 1, parts: [ch('offAct'), ch('outPin')] }
      ];
    }
    if (f.kit === 'ir') {
      return [
        { kind: 'set', parts: ['센서', '←', '적외선 읽기', ch('readPin')] },
        { kind: 'if', parts: ['만약', '센서가', ch('when'), '이면'] },
        { kind: 'do', indent: 1, parts: [ch('onAct'), ch('outPin')] },
        { kind: 'else', parts: ['아니면'] },
        { kind: 'do', indent: 1, parts: [ch('offAct'), ch('outPin')] }
      ];
    }
    return [
      { kind: 'set', parts: ['거리', '←', '초음파 읽기', ch('readPin')] },
      { kind: 'if', parts: ['만약', '거리가', ch('dist'), ch('cmp')] },
      { kind: 'do', indent: 1, parts: ['소리 내기', ch('outPin'), ch('note')] },
      { kind: 'else', parts: ['아니면'] },
      { kind: 'do', indent: 1, parts: ['소리 끄기', ch('outPin')] }
    ];
  }

  function circuitParts(f) {
    var parts = ['board', 'breadboard'];
    if (f.kit !== 'sonar') parts.push('resistor');
    parts.push(f.part === 'buzzer' ? 'buzzer' : 'led');
    if (!isLegacyKit(f.kit)) parts.push('sensor:' + f.kit);
    return parts;
  }

  /* ───────────── JSON v2 → 판정 객체 ───────────── */

  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function flat(sides) { return merge((sides || {}).circuit, (sides || {}).code); }
  // 펼친 상태 → {circuit, code} (키트 표 기준)
  function split(kit, s) {
    var out = { circuit: {}, code: {} };
    Object.keys(s).forEach(function (k) {
      if (KITS[kit].circuit.hasOwnProperty(k)) out.circuit[k] = s[k];
      else if (KITS[kit].code.hasOwnProperty(k)) out.code[k] = s[k];
    });
    return out;
  }

  function make(json) {
    var kit = KITS[json.kit] ? json.kit : 'led';
    var legacy = isLegacyKit(kit);
    var f = {};
    Object.keys(json).forEach(function (k) {
      if (k !== 'initial' && k !== 'editable' && k !== 'answers') f[k] = json[k];
    });
    f.json = json;
    f.kit = kit;
    f.part = json.part || (kit === 'buzzer' || kit === 'sonar' ? 'buzzer' : 'led');
    f.machineName = json.machineName || MACHINE_NAMES[json.machine] || json.machine;
    var col = MACHINE_COLORS[json.machine] || MACHINE_COLORS.wheel;
    if (!json.light) { f.light = col[0]; f.lightDeep = col[1]; f.lens = col[2]; }
    f.concepts = json.concepts || (json.concept && json.concept.name ? [json.concept.name] : []);
    f.file = json.file || String(json.id).replace(/-/g, '_') + '.ino';
    f.comment = json.comment || json.title;
    f.scene = json.scene || {};
    if (!f.score && kit === 'sonar' && f.scene.note) f.score = { note: NOTE_NAMES[f.scene.note] || String(f.scene.note), hz: f.scene.note };
    var init = flat(json.initial);
    f.initial = legacy ? merge(BASE, init) : init;
    f.editable = json.editable || { circuit: {}, code: {} };
    f.options = flat(f.editable);
    // owners = 아이가 바꿀 수 있는 칸(options)만 (repair.js change()가 이걸로 손을 막는다). kitOwners = 키트의 모든 칸
    f.kitOwners = {};
    ['circuit', 'code'].forEach(function (side) {
      Object.keys(KITS[kit][side]).forEach(function (k) { f.kitOwners[k] = side; });
    });
    f.owners = {};
    Object.keys(f.options).forEach(function (k) { f.owners[k] = f.kitOwners[k]; });
    f.answers = json.answers || [];
    f.solutions = f.answers.map(function (a, i) { return { id: a.id || 'answer-' + (i + 1), label: a.label, set: flat(a.set) }; });

    f.fresh = function () { return merge(f.initial, {}); };
    if (legacy) {
      f.checks = function (s) { return checks(f, s); };
      f.explain = function (s) { return explain(f, s); };
      f.issues = function (s) { return issues(f, s); };
      f.run = function (s) { return run(f, s); };
      f.measure = function (s, point) { return measure(f, s, point); };
      f.circuit = function (s) { return circuit(f, s); };
      f.notes = function (s) { return notes(f, s); };
      f.logLine = function (s, round, result) { return logLine(f, s, round, result); };
    } else {
      f.checks = function (s) { return explainV2(f, s).map(function (c) { return c.ok; }); };
      f.explain = function (s) { return explainV2(f, s); };
      f.issues = function (s) { return issuesV2(f, s); };
      f.run = function (s) { return runV2(f, s); };
      f.measure = function (s, point) { return measureV2(f, s, point); };
      f.circuit = function (s) { return circuitV2(f, s); };
      f.notes = function (s) { return notesV2(f, s); };
      f.logLine = function (s, round, result) { return logLineV2(f, s, round, result); };
    }
    f.solo = function (role) { return solo(f, role); };
    f.solve = function (i) { return merge(f.initial, (f.solutions[i || 0] || {}).set); };
    f.blocks = function (s) { return blocks(f, s); };
    f.chipText = chipText;
    f.circuitParts = function () { return circuitParts(f); };
    f.split = function (s) { return split(kit, s); };
    return f;
  }

  /* ───────────── 검사 (judge.mjs validate · 공방 · 서버) ───────────── */

  function inList(list, v) { for (var i = 0; i < list.length; i++) if (list[i] === v) return true; return false; }

  function validate(json) {
    var errors = [], warnings = [];
    function err(m) { errors.push(m); }
    if (!json || typeof json !== 'object') return { ok: false, errors: ['JSON 객체가 아니에요'], warnings: [] };
    if (json.schema !== 'doroland.fault/2') err('schema는 "doroland.fault/2"여야 해요');
    if (typeof json.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(json.id)) err('id는 영문 소문자·숫자·-만 써요');
    if (!inList(MACHINES, json.machine)) err('machine은 ' + MACHINES.join('|') + ' 중 하나: ' + json.machine);
    if (!KITS[json.kit]) { err('kit는 led|buzzer|light|ir|sonar 중 하나: ' + json.kit); return { ok: false, errors: errors, warnings: warnings }; }
    var kit = json.kit, K = KITS[kit];
    if (!(json.star >= 1 && json.star <= 3)) err('star는 1~3');
    if (!(json.level >= 0 && json.level <= 8 && json.level === Math.floor(json.level))) err('level은 0~8 정수');
    if (!json.concept || !json.concept.id || !json.concept.name) err('concept.id·concept.name이 필요해요');
    if (!json.title) err('title이 필요해요');
    var sc = json.scene || {};
    if (kit === 'light' && typeof sc.light !== 'number') err('light 키트는 scene.light(빛 값)가 필요해요');
    if (kit === 'sonar' && (typeof sc.dist !== 'number' || !inList(FREQ_OPTS, sc.note))) err('sonar 키트는 scene.dist와 scene.note(196|262|330|440)가 필요해요');
    if (json.author && !inList(['company', 'ai', 'kid'], json.author.kind)) err('author.kind는 company|ai|kid');
    // initial: 키트의 모든 칸, 값은 표 안
    var init = json.initial || {};
    ['circuit', 'code'].forEach(function (side) {
      var got = init[side] || {};
      Object.keys(got).forEach(function (k) {
        if (!K[side].hasOwnProperty(k)) err('initial.' + side + '.' + k + ': ' + kit + ' 키트에 없는 칸이에요');
        else if (!inList(K[side][k], got[k])) err('initial.' + side + '.' + k + '=' + JSON.stringify(got[k]) + ': 쓸 수 없는 값');
      });
      Object.keys(K[side]).forEach(function (k) { if (!got.hasOwnProperty(k)) err('initial.' + side + '.' + k + ' 칸이 빠졌어요'); });
    });
    // editable: 2~8칸, 값은 표 안, 처음 값 포함
    var ed = json.editable || {}, n = 0;
    ['circuit', 'code'].forEach(function (side) {
      var got = ed[side] || {};
      Object.keys(got).forEach(function (k) {
        n++;
        if (!K[side].hasOwnProperty(k)) { err('editable.' + side + '.' + k + ': ' + side + ' 쪽 칸이 아니에요'); return; }
        if (!Array.isArray(got[k]) || got[k].length < 2) { err('editable.' + side + '.' + k + ': 값 둘 이상의 배열이어야 해요'); return; }
        got[k].forEach(function (v) { if (!inList(K[side][k], v)) err('editable.' + side + '.' + k + '에 쓸 수 없는 값 ' + JSON.stringify(v)); });
        if (init[side] && init[side].hasOwnProperty(k) && !inList(got[k], init[side][k])) err('editable.' + side + '.' + k + '에 처음 값 ' + JSON.stringify(init[side][k]) + '이 없어요');
      });
    });
    if (n < 2 || n > 8) err('editable은 2~8칸이어야 해요 (지금 ' + n + ')');
    if (!Array.isArray(json.answers) || !json.answers.length) err('answers가 하나 이상 있어야 해요');
    if (errors.length) return { ok: false, errors: errors, warnings: warnings };
    // 판정: 처음은 실패, 정답은 통과
    var f = make(json);
    if (f.run(f.fresh()).pass) err('처음 상태가 이미 통과해요');
    f.answers.forEach(function (a, i) {
      var set = flat(a.set);
      Object.keys(set).forEach(function (k) {
        if (!f.options.hasOwnProperty(k)) err('answers[' + i + ']의 ' + k + '는 아이가 바꿀 수 없는 칸이에요');
      });
      var r = f.run(f.solve(i));
      if (!r.pass) err('answers[' + i + '] "' + a.label + '"가 통과하지 못해요 (' + r.stopCell + ': ' + r.why + ')');
    });
    var sc2 = f.solo('circuit').passes, sk = f.solo('code').passes;
    if (json.practice && !sc2 && !sk) warnings.push('연습(practice) 고장인데 한 사람 혼자로는 못 풀어요');
    if (!json.practice && (sc2 || sk)) warnings.push('★' + json.star + ' 고장인데 ' + (sc2 ? '회로' : '코드') + ' 혼자 풀려요');
    return { ok: errors.length === 0, errors: errors, warnings: warnings };
  }

  /* ───────────── 목록 · 오늘의 고장 · 출제 (SPEC 13-1-3) ───────────── */

  var FAULTS = {};
  var data = (DL.FAULT_DATA && DL.FAULT_DATA.faults) || [];
  if (!DL.FAULT_DATA && typeof console !== 'undefined') console.warn('[FAULTS] DL.FAULT_DATA 없음 — js/faults.data.js를 faults.js 앞에 넣어 주세요');
  data.forEach(function (j) { FAULTS[j.id] = make(j); });

  function list() { return Object.keys(FAULTS).map(function (id) { return FAULTS[id]; }); }

  function register(json) {
    var f = make(json);
    FAULTS[f.id] = f;
    return f;
  }

  // 오늘의 고장 3개: [복습, 미리 보기, 친구 출제|공방]. 돌려줌 = id 배열(+ .items 에 표시 정보)
  function today(opts) {
    opts = opts || {};
    var level = opts.level || 1;
    var learned = opts.learned || [];
    var pool = opts.pool || [];
    var all = list();
    var picked = [], items = [];
    function cid(f) { return f.concept && f.concept.id; }
    function isKid(f) { return !!(f.author && f.author.kind === 'kid'); }
    function used(f) { return picked.indexOf(f.id) >= 0; }
    function machineUsed(f) { return items.some(function (x) { return FAULTS[x.id].machine === f.machine; }); }
    function choose(cands) {
      cands = cands.filter(function (f) { return !used(f); });
      var fresh = cands.filter(function (f) { return !machineUsed(f); });
      return (fresh.length ? fresh : cands)[0] || null;
    }
    function put(f, mark) {
      picked.push(f.id);
      items.push({ id: f.id, mark: mark, level: f.level || 0, conceptId: cid(f) || null,
        conceptName: (f.concept && f.concept.name) || null, author: f.author || null });
    }
    function byStarDesc(a, b) { return (b.star || 0) - (a.star || 0); }
    function easyFirst(a, b) {
      var ea = /-easy$/.test(a.id) ? 0 : 1, eb = /-easy$/.test(b.id) ? 0 : 1;
      return ea - eb || (a.star || 0) - (b.star || 0) || (b.level || 0) - (a.level || 0);
    }
    var nonLegacy = all.filter(function (f) { return !f.legacy && !isKid(f); });
    // ① 복습: 배운 개념의 고장(legacy 아님)
    var review = choose(nonLegacy.filter(function (f) { return learned.indexOf(cid(f)) >= 0; }).sort(byStarDesc));
    if (review) put(review, '복습');
    // ② 미리 보기: 레벨+1 이하, 안 배운 개념의 연습 고장(easy 먼저)
    var preview = choose(nonLegacy.filter(function (f) {
      return f.practice && f.level > 0 && f.level <= level + 1 && learned.indexOf(cid(f)) < 0;
    }).sort(easyFirst));
    if (preview) put(preview, '미리 보기');
    // ③ 친구 출제 — 없으면 공방(pool 먼저, 다음 전체)
    var kid = choose(pool.map(function (id) { return FAULTS[id]; }).filter(function (f) { return f && isKid(f); }));
    if (kid) put(kid, '친구 출제');
    else {
      var shop = choose(pool.map(function (id) { return FAULTS[id]; }).filter(function (f) { return f && !f.legacy && !isKid(f); }))
        || choose(nonLegacy);
      if (shop) put(shop, '공방');
    }
    // 항상 3개: 모자라면 legacy 아닌 것으로 채움
    while (picked.length < 3) {
      var more = choose(nonLegacy);
      if (!more) more = choose(all.filter(function (f) { return !f.legacy; })) || choose(all);
      if (!more) break;
      put(more, learned.indexOf(cid(more)) >= 0 ? '복습' : '미리 보기');
    }
    var ids = picked.slice(0, 3);
    ids.items = items.slice(0, 3);
    return ids;
  }

  var authorSeq = 0;
  // 아이 출제: 정답 상태에서 칸을 망가뜨린 새 고장(v2 JSON). 혼자 풀리면 {error:'solo'}
  function fromAuthor(o) {
    o = o || {};
    var base = FAULTS[o.baseId];
    if (!base) return { error: 'no-base' };
    var breaks = Array.isArray(o.breaks) && o.breaks.length ? o.breaks
      : [{ side: o.breakSide, key: o.breakKey, value: o.breakValue }];
    var solved = base.solve(0);
    var s = merge(solved, {});
    for (var i = 0; i < breaks.length; i++) {
      var b = breaks[i];
      var opts = (base.editable[b.side] || {})[b.key];
      if (!opts) return { error: 'bad-key', key: b.key };
      if (!inList(opts, b.value)) return { error: 'bad-value', key: b.key };
      if (solved[b.key] === b.value) return { error: 'same', key: b.key };
      s[b.key] = b.value;
    }
    var author = o.author || { kind: 'kid', name: '' };
    var j = clone(base.json);
    j.id = o.id || (base.id + '-kid-' + Date.now().toString(36) + (++authorSeq));
    j.initial = split(base.kit, s);   // 키트 표에 있는 칸만 (옛 led 키트의 BASE freq는 빠진다)
    j.editable = clone(base.json.editable);
    var fix = { circuit: {}, code: {} };
    breaks.forEach(function (b) { fix[b.side][b.key] = solved[b.key]; });
    j.answers = [{ label: '망가진 칸을 처음 정답대로', set: fix }];
    j.author = { kind: author.kind || 'kid', name: author.name || '' };
    j.source = 'kid';
    j.practice = false;
    j.legacy = false;
    j.star = breaks.length >= 3 ? 3 : 2;
    j.cause = o.clue ? String(o.clue) : '친구가 일부러 잘못 연결한 곳이 있어요.';
    j.notes = o.clue ? String(o.clue) : '';
    j.baseId = base.id;
    delete j.line; delete j.bulb; delete j.signal;
    var f = make(j);
    if (f.run(f.fresh()).pass) return { error: 'not-broken' };
    if (f.solo('circuit').passes || f.solo('code').passes) return { error: 'solo' };
    return j;
  }

  // 고장 id만 열거되게, 도움 값은 숨겨 붙인다
  function hide(name, value) { Object.defineProperty(FAULTS, name, { value: value, enumerable: false }); }
  hide('CELLS', CELLS);
  hide('CELL_NAMES', CELL_NAMES);
  hide('NOTE_NAMES', NOTE_NAMES);
  hide('OWNERS', OWNERS);
  hide('KITS', KITS);
  hide('MACHINES', MACHINES);
  hide('RES_BANDS', RES_BANDS);
  hide('RES_WORDS', RES_WORDS);
  hide('resLabel', resLabel);
  hide('chipText', chipText);
  hide('get', function (id) { return FAULTS[id] || null; });
  hide('list', list);
  hide('today', today);
  hide('fromAuthor', fromAuthor);
  hide('register', register);
  hide('make', make);
  hide('validate', validate);

  DL.FAULTS = FAULTS;
})();
