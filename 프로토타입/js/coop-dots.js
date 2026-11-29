/* coop-dots.js — 협동 판 전광판 도트 그림 되살리기 (기획/26 3-3, 영균 11/29 "아두이노 판 대신 · 무조건 2명").
   칸마다 주인이 있다(한 줄씩 번갈아). 보기 그림과 같게 내 색 칸만 내가 켜고 끈다. 그림은 둘이 함께 완성된다.
   ★2 보기 그림이 3초만 보임 · ★3 큰 판 + 코덱스의 시험(맞춘 칸 몇 개가 뒤집힘). */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var pick = DL.Coop.pick, shuffle = DL.Coop.shuffle;

  // 그림 — 원문 속 것들 (관람차 · 하모니아 톱니 · 네이티 불꽃 · 음표 · 하트 · 별)
  var PICS = {
    5: [
      { name: '하트', rows: ['.#.#.', '#####', '#####', '.###.', '..#..'] },
      { name: '음표', rows: ['..##.', '..#.#', '..#..', '###..', '##...'] },
      { name: '별', rows: ['..#..', '#####', '.###.', '.#.#.', '#...#'] }
    ],
    6: [
      { name: '네이티 불꽃', rows: ['..#...', '..##..', '.####.', '.#..#.', '######', '.####.'] },
      { name: '집', rows: ['..##..', '.####.', '######', '.#..#.', '.#..#.', '.####.'] },
      { name: '나무', rows: ['..##..', '.####.', '######', '.####.', '..##..', '..##..'] }
    ],
    7: [
      { name: '관람차', rows: ['..###..', '.#.#.#.', '#..#..#', '#######', '#..#..#', '.#.#.#.', '..###..'] },
      { name: '하모니아 톱니', rows: ['.#.#.#.', '#######', '.##.##.', '###.###', '.##.##.', '#######', '.#.#.#.'] },
      { name: '롤러코스터', rows: ['.......', '##.....', '#.#....', '#..#..#', '#...##.', '#######', '#.#.#.#'] }
    ]
  };
  // 별마다: 판 크기 · 보기 그림이 보이는 초(Infinity = 늘) · 코덱스의 시험으로 뒤집히는 칸 · 기준 시간(초)
  var LEVELS = {
    1: { n: 5, peek: Infinity, codex: 0, par: 30 },
    2: { n: 6, peek: 3, codex: 0, par: 40 },
    3: { n: 7, peek: 3, codex: 3, par: 55 }
  };

  function generate(stars, seed) {
    var L = LEVELS[stars], rnd = DL.data.seeded(seed), n = L.n;
    var pic = pick(PICS[n], rnd);
    var target = [], owner = [];
    pic.rows.forEach(function (row, r) { for (var c = 0; c < n; c++) { target.push(row[c] === '#' ? 1 : 0); owner.push(c % 2); } });
    for (var t = 0; t < 200; t++) {
      var on = target.map(function (v) { return rnd() < 0.55 ? 1 - v : v; });
      var b = { stars: stars, par: L.par, peek: L.peek, codex: L.codex, n: n, name: pic.name, target: target, owner: owner, on: on, requests: [] };
      var w = wrong(b);
      var mine = w.filter(function (i) { return owner[i] === 0; }).length;
      if (w.length >= n * n * 0.4 && mine >= 3 && w.length - mine >= 3) return b;
    }
    throw new Error('도트 판을 못 만듦 ★' + stars + ' 씨앗 ' + seed);
  }

  function wrong(b) { var out = []; for (var i = 0; i < b.on.length; i++) if (b.on[i] !== b.target[i]) out.push(i); return out; }
  function solved(b) { return wrong(b).length === 0; }
  function toggle(b, i, who) {
    if (b.owner[i] !== who) return false;
    b.on[i] ^= 1;
    return true;
  }

  // 짝의 한 수: 부탁받은 칸 → 내 쪽 틀린 칸(위에서부터) → 다 했으면 네 쪽 틀린 칸을 알려 줌
  function botChoose(b, rnd, me) {
    if (me == null) me = 1;
    while (b.requests.length) {
      var i = b.requests.shift();
      if (b.owner[i] !== me) continue;
      if (b.on[i] !== b.target[i]) return { type: 'toggle', i: i, say: '부탁한 칸 바꿀게!' };
      return { type: 'say', i: i, say: '그 칸은 이미 맞아!' };
    }
    var w = wrong(b);
    var mine = w.filter(function (i) { return b.owner[i] === me; });
    if (mine.length) {
      var i2 = rnd() < 0.7 ? mine[0] : pick(mine, rnd);
      return { type: 'toggle', i: i2, say: mine.length === 1 ? '내 쪽 끝!' : null };
    }
    var theirs = w.filter(function (i) { return b.owner[i] !== me; });
    if (theirs.length) return { type: 'ping', i: theirs[0], say: '반짝이는 칸 하나 남았어!' };
    return null;
  }

  // 코덱스의 시험: 맞춰 둔 칸 몇 개가 뒤집힌다 (둘 쪽 골고루)
  function codexStrike(b, rnd) {
    var right = [];
    for (var i = 0; i < b.on.length; i++) if (b.on[i] === b.target[i]) right.push(i);
    var hit = shuffle(right, rnd).slice(0, b.codex);
    hit.forEach(function (i) { b.on[i] ^= 1; });
    return hit;
  }

  DL.Dots = {
    PICS: PICS, LEVELS: LEVELS,
    generate: generate, wrong: wrong, solved: solved, toggle: toggle, botChoose: botChoose, codexStrike: codexStrike, grade: DL.Coop.grade
  };
})();
