/* coop-melody.js — 협동 판 하모니아 소리 따라 치기 (기획/26 3-2, 영균 11/29 "아두이노 판 대신 · 무조건 2명").
   톱니 6개 중 3개는 내 것, 3개는 짝 것. 하모니아가 들려준 순서대로 누르되, 그 음은 그 톱니 주인만 누를 수 있다
   — 차례를 주고받는다. 틀리면 그 소절을 처음부터. ★3 은 눈 문양 음(누르지 말고 넘김) + 코덱스의 시험(음 하나가 바뀜). */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var shuffle = DL.Coop.shuffle;

  var NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];   // 도 레 미 솔 라 높은도
  var NAMES = ['도', '레', '미', '솔', '라', '도'];
  // 별마다: 첫 소절 길이 · 마지막 소절 길이 · 한 음 간격(ms) · 눈 문양 음 수 · 코덱스의 시험 · 기준 시간(초)
  var LEVELS = {
    1: { start: 3, goal: 5, tempo: 620, eyes: 0, codex: false, par: 40 },
    2: { start: 3, goal: 6, tempo: 470, eyes: 0, codex: false, par: 50 },
    3: { start: 4, goal: 7, tempo: 430, eyes: 2, codex: true, par: 65 }
  };

  function generate(stars, seed) {
    var L = LEVELS[stars], rnd = DL.data.seeded(seed);
    var owners = shuffle([0, 0, 0, 1, 1, 1], rnd);
    var gears = NOTES.map(function (f, i) { return { note: f, name: NAMES[i], owner: owners[i] }; });
    for (var t = 0; t < 200; t++) {
      var items = [], last = -1;
      for (var k = 0; k < L.goal; k++) {
        var g;
        do { g = Math.floor(rnd() * 6); } while (g === last);
        items.push({ g: g, eye: false });
        last = g;
      }
      // 첫 소절에도 둘 다 누를 음이 있어야 차례를 주고받는다
      var first = items.slice(0, L.start).map(function (it) { return gears[it.g].owner; });
      if (first.indexOf(0) < 0 || first.indexOf(1) < 0) continue;
      // 눈 문양 음: 누를 음 사이에 끼워 넣는다 (들리지만 누르면 안 됨)
      for (var e = 0; e < L.eyes; e++) {
        var at = 1 + Math.floor(rnd() * (items.length - 1));
        items.splice(at, 0, { g: Math.floor(rnd() * 6), eye: true });
      }
      return { stars: stars, par: L.par, tempo: L.tempo, codex: L.codex, gears: gears, items: items, round: L.start, goal: L.goal, pos: 0, mistakes: 0, done: false, requests: [] };
    }
    throw new Error('소리 판을 못 만듦 ★' + stars + ' 씨앗 ' + seed);
  }

  // 이번 소절에 들려줄 음(눈 문양 포함) — 누를 음이 round 개가 될 때까지
  function showList(m) {
    var out = [], n = 0;
    for (var i = 0; i < m.items.length && n < m.round; i++) {
      out.push(m.items[i]);
      if (!m.items[i].eye) n++;
    }
    return out;
  }
  function pressList(m) { return showList(m).filter(function (it) { return !it.eye; }).map(function (it) { return it.g; }); }
  function expected(m) { return m.done ? -1 : pressList(m)[m.pos]; }
  function whoseTurn(m) { var g = expected(m); return g < 0 ? -1 : m.gears[g].owner; }

  // 누르기 → ok(맞음) · round(소절 끝, 다음 소절) · done(다 끝) · miss(틀림, 소절 처음부터) · notyours(남의 톱니)
  function press(m, who, g) {
    if (m.done) return { type: 'ignore' };
    if (m.gears[g].owner !== who) return { type: 'notyours' };
    if (g !== expected(m)) { m.mistakes++; m.pos = 0; return { type: 'miss' }; }
    m.pos++;
    if (m.pos < m.round) return { type: 'ok' };
    m.pos = 0;
    if (m.round >= m.goal) { m.done = true; return { type: 'done' }; }
    m.round++;
    return { type: 'round' };
  }

  // 짝: 자기 차례면 맞는 톱니. 부탁받은 건 "그건 내 차례 아니야" 로만 답한다
  function botChoose(m, me) {
    if (me == null) me = 1;
    if (m.requests.length) { m.requests.length = 0; if (whoseTurn(m) !== me) return { type: 'say', say: whoseTurn(m) === 0 ? '지금은 네 차례야!' : '잠깐, 들어 봐!' }; }
    if (whoseTurn(m) === me) return { type: 'press', g: expected(m) };
    return null;
  }

  // 코덱스의 시험: 이미 외운 음 하나가 다른 음으로 바뀐다 (마지막 소절 직전에 한 번, 화면이 바뀐 음을 보라색으로 다시 들려준다)
  function codexStrike(m, rnd) {
    var idxs = [], n = 0;
    for (var i = 0; i < m.items.length && n < m.round; i++) {
      if (m.items[i].eye) continue;
      n++;
      if (n > 1) idxs.push(i);
    }
    var idx = idxs[Math.floor(rnd() * idxs.length)];
    var it = m.items[idx], prev = m.items[idx - 1].g, next = idx + 1 < m.items.length ? m.items[idx + 1].g : -1, g;
    do { g = Math.floor(rnd() * 6); } while (g === it.g || g === prev || g === next);
    it.g = g;
    m.pos = 0;
    return idx;
  }

  DL.Melody = {
    NOTES: NOTES, NAMES: NAMES, LEVELS: LEVELS,
    generate: generate, showList: showList, pressList: pressList, expected: expected, whoseTurn: whoseTurn,
    press: press, botChoose: botChoose, codexStrike: codexStrike, grade: DL.Coop.grade
  };
})();
