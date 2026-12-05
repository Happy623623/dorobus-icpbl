/* ops.js — 운영 숫자 한 곳 (기획/29 E단계 · 평가 기준 '상용화 가능성: 운영자가 문제 · 보상 · 아이템을 추가 · 수정할 수 있는가').
   운영자 화면(pages.js)은 숫자를 여기서만 읽고 여기로만 쓴다. 여기가 쓰는 곳은 넷뿐이다:
     DL.data.raid   이번 달 월드 보스(raid.boss) · 보상표(판마다 셀 · 물건 · 순위 보상 · 칭호 · 처음 토벌 성공 치장 firstClear) · 보스 퀴즈 문제 은행(raid.quiz, 기획/31)
     DL.Skills      스킬마다 체급 1 피해(power) · 쿨타임 · 사거리, 미니게임 · 쓰기 경험치
     DL.data.safety 과몰입 안내 분 · 보호자 · 선생님이 보는 것
     DL.state.worldBoss  지금 이달 보스 상태(섬 전체 HP · 남은 날) — 앱 상태 하나
   바꾸면 'state'(path 'worldBoss') · 'ops' 이벤트를 낸다 → 대시보드(ui.js) · 섬 보스 판 · 3D 전광판(raid-flow.js)이 다시 그린다.
   토벌(raid-core · raid-3d) · 결과 · 우편함 · 칭호북은 쓸 때마다 위 값을 읽으므로 따로 알리지 않아도 새 값이다.
   DL.Ops = { boss(), setBoss(v), rewards(), setRewards(v), skills(), setSkills(v), safety(), setSafety(v), quiz(), setQuiz(list), quizBank({ party? }), reset(part?), BASE_ATTACK, QUIZ }
   set*(v) → { ok, errors: [쉬운 글], value } — 하나라도 틀리면 아무것도 바꾸지 않는다(반쯤 바뀐 상태가 생기지 않게).
   node 에서도 돈다(tests/ops.test.js). */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var DL = root.DL = root.DL || {};

  function SK() { return DL.Skills; }
  function R() { return DL.data.raid; }
  function SF() { return DL.data.safety; }
  function W() { return DL.state && DL.state.worldBoss; }
  function copy(v) { return JSON.parse(JSON.stringify(v, function (k, x) { return x === Infinity ? 'Infinity' : x; }), function (k, x) { return x === 'Infinity' ? Infinity : x; }); }
  function emit(part) {
    if (typeof DL.emit !== 'function') return;
    if (part === 'boss') DL.emit('state', { path: 'worldBoss', value: W() });
    DL.emit('ops', { part: part });
  }
  function int(v) { var n = typeof v === 'string' ? Number(v.replace(/[,\s]/g, '')) : Number(v); return isFinite(n) ? n : NaN; }
  function isInt(n, lo, hi) { return Number.isInteger(n) && n >= lo && n <= hi; }
  function num(n, lo, hi) { return typeof n === 'number' && isFinite(n) && n >= lo && n <= hi; }
  function text(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max); }
  function day(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) ? Date.parse(s + 'T00:00:00Z') : NaN; }
  var fmt = function (n) { return Math.round(n).toLocaleString('ko-KR'); };

  // 체급 1(사람 Lv1)의 기본 공격 = 피해 1배. 스킬 피해 = power × 이 값 (skills.js attack(1))
  var BASE_ATTACK = (SK() && SK().attack) ? SK().attack(1) : 150;

  /* 처음 값 — 되돌리기용. 불러온 그때의 값을 떠 둔다 */
  var BASE = {
    boss: copy(R().boss),
    rewards: copy({ cellsPerRaid: R().cellsPerRaid, monthCells: R().monthCells, items: R().items, tiers: R().tiers, titles: R().titles, firstClear: R().firstClear || '' }),
    skills: SK() ? copy({ list: SK().LIST.concat([SK().BASIC]).map(function (s) { return { id: s.id, power: s.power, cd: s.cd, range: s.range }; }), xpMinigame: SK().XP_MINIGAME, xpUse: SK().XP_USE }) : null,
    safety: copy(SF()),
    quiz: copy(R().quiz || [])
  };

  /* ───────── 이번 달 월드 보스 ───────── */
  function boss() {
    var b = R().boss, w = W() || {};
    return { name: w.boss || b.name, month: w.month || b.month, hpMax: w.hpMax || b.hpMax, hpLeft: w.hpLeft != null ? w.hpLeft : b.hpLeft,
      days: w.days != null ? w.days : b.days, start: w.start || b.start, end: w.end || b.end, done: !!w.done };
  }
  function setBoss(v) {
    v = v || {};
    var cur = boss(), e = [];
    var o = {
      name: v.name != null ? text(v.name, 12) : cur.name,
      month: v.month != null ? text(v.month, 6) : cur.month,
      hpMax: v.hpMax != null ? int(v.hpMax) : cur.hpMax,
      hpLeft: v.hpLeft != null ? int(v.hpLeft) : cur.hpLeft,
      days: v.days != null ? int(v.days) : cur.days,
      start: v.start != null ? text(v.start, 10) : cur.start,
      end: v.end != null ? text(v.end, 10) : cur.end
    };
    if (!o.name) e.push('보스 이름을 적어 주세요');
    if (!/^(1[0-2]|[1-9])월$/.test(o.month)) e.push('달은 “12월”처럼 적어 주세요');
    if (!isInt(o.hpMax, 1000, 1e10)) e.push('섬 전체 HP 는 1,000 ~ 100억 사이 정수예요');
    else if (!isInt(o.hpLeft, 0, o.hpMax)) e.push('남은 HP 는 0 ~ 섬 전체 HP(' + fmt(o.hpMax) + ') 사이예요');
    var s0 = day(o.start), s1 = day(o.end);
    if (isNaN(s0) || isNaN(s1)) e.push('시작 · 끝은 날짜로 골라 주세요');
    else if (s1 < s0) e.push('끝 날이 시작 날보다 앞이에요');
    var span = isNaN(s0) || isNaN(s1) ? 62 : Math.round((s1 - s0) / 864e5) + 1;
    if (!isInt(o.days, 0, span)) e.push('남은 날은 0 ~ ' + span + '일(시작부터 끝까지) 사이예요');
    if (e.length) return { ok: false, errors: e, value: cur };
    var b = R().boss;
    b.name = o.name; b.month = o.month; b.hpMax = o.hpMax; b.hpLeft = o.hpLeft; b.days = o.days; b.start = o.start; b.end = o.end;
    var w = W();
    if (w) {
      w.boss = o.name; w.month = o.month; w.hpMax = o.hpMax; w.hpLeft = o.hpLeft; w.days = o.days; w.start = o.start; w.end = o.end;
      w.done = o.hpLeft <= 0;   // 남은 HP 를 다시 채우면 이달 토벌이 다시 열린다
    }
    emit('boss');
    return { ok: true, errors: [], value: boss() };
  }

  /* ───────── 보상표 ───────── */
  function rewards() {
    var r = R();
    return copy({ cellsPerRaid: r.cellsPerRaid, monthCells: r.monthCells, items: r.items, tiers: r.tiers, titles: r.titles, firstClear: r.firstClear || '',
      cosmetics: (DL.data.cosmetics || []).map(function (c) { return { id: c.id, name: c.name }; }) });   // 처음 토벌 성공 치장을 고를 목록(보기만)
  }
  function setRewards(v) {
    v = v || {};
    var cur = rewards(), e = [];
    var o = {
      cellsPerRaid: v.cellsPerRaid != null ? int(v.cellsPerRaid) : cur.cellsPerRaid,
      monthCells: v.monthCells != null ? int(v.monthCells) : cur.monthCells,
      items: cur.items.map(function (it, i) { var x = (v.items || [])[i] || {}; return { id: it.id, name: x.name != null ? text(x.name, 20) : it.name, n: x.n != null ? int(x.n) : it.n }; }),
      tiers: cur.tiers.map(function (t, i) { var x = (v.tiers || [])[i] || {}; return { id: t.id, max: t.max === Infinity ? Infinity : (x.max != null ? int(x.max) : t.max), name: t.name, title: t.title, item: x.item != null ? text(x.item, 30) : t.item }; }),
      titles: cur.titles.map(function (t, i) { var x = (v.titles || [])[i] || {}; return { id: t.id, name: x.name != null ? text(x.name, 16) : t.name, how: x.how != null ? text(x.how, 60) : t.how, goal: x.goal != null ? int(x.goal) : t.goal }; }),
      firstClear: v.firstClear != null ? text(v.firstClear, 40) : cur.firstClear
    };
    // 셀은 조금만: 셀로 진행을 사지 못하게 · 단순 셀 획득이 되지 않게(회사 10/12 답)
    if (!isInt(o.cellsPerRaid, 0, 500)) e.push('판마다 셀은 0 ~ 500 사이 정수예요');
    if (!isInt(o.monthCells, 0, 5000)) e.push('토벌 완료 셀은 0 ~ 5,000 사이 정수예요');
    o.items.forEach(function (it) { if (!it.name) e.push('판마다 물건 이름이 비었어요'); if (!isInt(it.n, 0, 99)) e.push('「' + (it.name || '물건') + '」 개수는 0 ~ 99'); });
    var cut = o.tiers.filter(function (t) { return t.max !== Infinity; });
    cut.forEach(function (t) { if (!isInt(t.max, 1, 100)) e.push('순위 보상의 “몇 위까지”는 1 ~ 100 사이 정수예요'); if (!t.item) e.push('순위 보상 물건 이름이 비었어요'); });
    for (var i = 1; i < cut.length; i++) if (!(cut[i].max > cut[i - 1].max)) e.push('순위 보상은 위 칸이 아래 칸보다 앞 순위여야 해요(' + cut[i - 1].max + '위 < ' + cut[i].max + '위)');
    o.titles.forEach(function (t) { if (!t.name) e.push('칭호 이름이 비었어요'); if (!isInt(t.goal, 1, 99)) e.push('칭호 「' + (t.name || t.id) + '」 목표는 1 ~ 99'); });
    if (o.firstClear && !(DL.data.cosmetic && DL.data.cosmetic(o.firstClear))) e.push('처음 토벌 성공 치장은 목록에서 골라 주세요');   // 치장 표(DL.data.cosmetics)에 있는 것만 · '' = 없음
    if (e.length) return { ok: false, errors: e, value: cur };
    // 순위 칸 이름은 몇 위까지에서 만든다(1~3위 · 4~10위 · 모두에게)
    var from = 1;
    o.tiers.forEach(function (t) { if (t.max !== Infinity) { t.name = from + '~' + t.max + '위'; from = t.max + 1; } });
    var r = R();
    r.cellsPerRaid = o.cellsPerRaid; r.monthCells = o.monthCells;
    o.items.forEach(function (it, i) { r.items[i].name = it.name; r.items[i].n = it.n; });
    o.tiers.forEach(function (t, i) { r.tiers[i].max = t.max; r.tiers[i].name = t.name; r.tiers[i].item = t.item; });
    o.titles.forEach(function (t, i) { r.titles[i].name = t.name; r.titles[i].how = t.how; r.titles[i].goal = t.goal; });
    r.firstClear = o.firstClear;
    emit('rewards');
    return { ok: true, errors: [], value: rewards() };
  }

  /* ───────── 스킬 숫자 ─────────
     피해는 사람 레벨(체급)로만 오르고, 스킬 레벨(단계 1 물방울 · 2 물결 · 3 바다)은 모양만 바꾼다(기획/27, skills.js).
     그래서 운영자가 고치는 것은 스킬마다 '체급 1 피해 · 쿨타임 · 사거리' 한 벌 — 단계마다 같은 숫자로 쓰인다. 물총 사거리는 섬 조작이 붙을 때 정해져 바꾸지 않는다 */
  function skills() {
    var S = SK();
    return {
      list: S.LIST.concat([S.BASIC]).map(function (s) {
        return { id: s.id, name: s.name, basic: s.id === S.BASIC.id, dmg1: Math.round(s.power * BASE_ATTACK), cd: s.cd, range: s.range, hits: s.hits || 1 };
      }),
      xpMinigame: S.XP_MINIGAME, xpUse: S.XP_USE,
      tiers: S.TIERS.slice(1).map(function (t) { return { n: t.n, name: t.name, from: t.n === 1 ? 1 : t.n === 2 ? 5 : S.MAX_LEVEL }; })
    };
  }
  function setSkills(v) {
    v = v || {};
    var S = SK(), cur = skills(), e = [];
    var list = cur.list.map(function (s) {
      var x = (v.list || []).filter(function (y) { return y && y.id === s.id; })[0] || {};
      return { id: s.id, name: s.name, basic: s.basic, dmg1: x.dmg1 != null ? int(x.dmg1) : s.dmg1, cd: x.cd != null ? int(x.cd) : s.cd, range: s.basic ? s.range : (x.range != null ? int(x.range) : s.range) };
    });
    var xpM = v.xpMinigame != null ? int(v.xpMinigame) : cur.xpMinigame, xpU = v.xpUse != null ? int(v.xpUse) : cur.xpUse;
    list.forEach(function (s) {
      if (!isInt(s.dmg1, 10, 100000)) e.push(s.name + ' 피해는 10 ~ 100,000 사이 정수예요');
      if (!num(s.cd, 0.1, 120)) e.push(s.name + ' 쿨타임은 0.1 ~ 120초예요');
      if (!num(s.range, 1, 30)) e.push(s.name + ' 사거리는 1 ~ 30m 예요');
    });
    if (!isInt(xpM, 1, 10000)) e.push('미니게임 경험치는 1 ~ 10,000 사이 정수예요(0 이면 미니게임으로 스킬이 안 자라요)');   // 스킬 레벨은 미니게임에서 크게(기획/27) — 검수 G #2
    if (!isInt(xpU, 0, 1000)) e.push('한 번 쓸 때 경험치는 0 ~ 1,000 사이 정수예요');
    else if (isInt(xpM, 1, 10000) && xpU > xpM) e.push('쓰기 경험치가 미니게임보다 크면 미니게임을 할 까닭이 없어요');
    if (e.length) return { ok: false, errors: e, value: cur };
    list.forEach(function (s) {
      var d = S.get(s.id); if (!d) return;
      d.power = s.dmg1 / BASE_ATTACK; d.cd = s.cd; if (!s.basic) d.range = s.range;
    });
    S.XP_MINIGAME = xpM; S.XP_USE = xpU;
    emit('skills');
    return { ok: true, errors: [], value: skills() };
  }

  /* ───────── 안전 · 과몰입 ───────── */
  var LOOK = ['playTime', 'raids', 'titles', 'reports'];
  function safety() { return copy(SF()); }
  function setSafety(v) {
    v = v || {};
    var cur = safety(), e = [];
    var n = v.nudgeMin != null ? int(v.nudgeMin) : cur.nudgeMin;
    if (!isInt(n, 0, 180)) e.push('쉬어 가기 안내는 0(끔) ~ 180분 사이 정수예요');
    if (e.length) return { ok: false, errors: e, value: cur };
    var s = SF();
    s.nudgeMin = n;
    ['parent', 'teacher'].forEach(function (who) {
      var x = v[who] || {};
      LOOK.forEach(function (k) { if (x[k] != null) s[who][k] = !!x[k]; });
    });
    emit('safety');
    return { ok: true, errors: [], value: safety() };
  }

  /* ───────── 보스 퀴즈 문제 은행 (기획/31 1절) ─────────
     문제 하나 = { f: 분야, q: 문제 글, a: 보기(O · X 둘 또는 넷), c: 정답 칸 번호(0부터) }. 토벌(raid-core)이 판마다 seed 로 O · X 하나 · 보기 넷 하나를 고른다.
     통째로 바꾼다(더하기 · 고치기 · 지우기 = 고친 목록을 저장) — 하나라도 틀리면 아무것도 안 바뀐다. 진짜 파티 판은 처음 은행으로 나온다(quizBank). */
  var QUIZ = { textMax: 40, answerMax: 10, max: 60, fields: ['디지털', 'AI', '메이킹', '컴퓨팅'] };   // 학습 문제만 — DIMC 넷(영균 12/5 세계관 문제 뺌, 기획/33 3절)
  function quiz() { return copy(R().quiz || []); }
  // 토벌이 읽는 문제 은행은 여기 하나(raid-core quizBank → raid-3d 문제 카드). 진짜 파티(o.party)는 번호만 오가므로
  // 파티장 · 친구 모두 처음 은행(BASE, data.js 그대로)을 쓴다 — 이 브라우저에서만 고친 글 · 정답이 친구 화면과 갈리지 않게(Codex 12/5).
  // 혼자 · 봇 판은 운영자가 고친 은행. 읽기만 한다(고치면 안 됨).
  function quizBank(o) { return o && o.party ? BASE.quiz : (R().quiz || []); }
  function setQuiz(list) {
    var e = [];
    if (!Array.isArray(list)) return { ok: false, errors: ['문제 목록이 비었어요'], value: quiz() };
    var out = list.map(function (x, i) {
      x = x || {};
      var no = (i + 1) + '번 문제', a = Array.isArray(x.a) ? x.a.map(function (y) { return text(y, 40); }) : [];
      var o = { f: QUIZ.fields.indexOf(x.f) >= 0 ? x.f : '디지털', q: text(x.q, 200), a: a, c: x.c == null || x.c === '' ? NaN : int(x.c) };
      if (!o.q) e.push(no + ': 문제 글을 적어 주세요');
      else if (o.q.length > QUIZ.textMax) e.push(no + ': 문제는 ' + QUIZ.textMax + '자까지예요(지금 ' + o.q.length + '자) — 5초 안에 읽히게');
      if (a.length !== 2 && a.length !== 4) e.push(no + ': 보기는 O · X 둘이나 넷이에요');
      else {
        if (a.some(function (y) { return !y; })) e.push(no + ': 빈 보기가 있어요');
        if (a.some(function (y) { return y.length > QUIZ.answerMax; })) e.push(no + ': 보기는 ' + QUIZ.answerMax + '자까지예요(바닥에 크게 써요)');
        if (a.length === 4 && new Set(a).size !== 4) e.push(no + ': 보기 넷이 서로 달라야 해요');
        if (!isInt(o.c, 0, a.length - 1)) e.push(no + ': 정답을 골라 주세요');
      }
      return o;
    });
    if (out.length > QUIZ.max) e.push('문제는 ' + QUIZ.max + '개까지예요');
    if (!out.some(function (x) { return x.a.length === 2; })) e.push('O · X 문제가 하나는 있어야 해요(첫 번째 퀴즈)');
    if (!out.some(function (x) { return x.a.length === 4; })) e.push('보기 넷 문제가 하나는 있어야 해요(두 번째 퀴즈)');
    if (e.length) return { ok: false, errors: e, value: quiz() };
    var bank = R().quiz || (R().quiz = []);
    bank.length = 0;
    out.forEach(function (x) { bank.push(x); });   // 같은 배열을 고친다(토벌 · 친구 화면이 같은 표를 읽음)
    emit('quiz');
    return { ok: true, errors: [], value: quiz() };
  }

  /* ───────── 처음 값으로 ───────── */
  function reset(part) {
    var all = !part;
    if (all || part === 'boss') setBoss(BASE.boss);
    if (all || part === 'rewards') {
      var r = R(), b = BASE.rewards;
      r.cellsPerRaid = b.cellsPerRaid; r.monthCells = b.monthCells;
      b.items.forEach(function (it, i) { Object.assign(r.items[i], it); });
      b.tiers.forEach(function (t, i) { Object.assign(r.tiers[i], t); });
      b.titles.forEach(function (t, i) { Object.assign(r.titles[i], t); });
      r.firstClear = b.firstClear;
      emit('rewards');
    }
    if ((all || part === 'skills') && BASE.skills) {
      var S = SK();
      BASE.skills.list.forEach(function (s) { var d = S.get(s.id); if (d) { d.power = s.power; d.cd = s.cd; d.range = s.range; } });
      S.XP_MINIGAME = BASE.skills.xpMinigame; S.XP_USE = BASE.skills.xpUse;
      emit('skills');
    }
    if (all || part === 'safety') {
      var sf = SF(), c = copy(BASE.safety);
      sf.nudgeMin = c.nudgeMin; sf.parent = c.parent; sf.teacher = c.teacher;
      emit('safety');
    }
    if (all || part === 'quiz') {
      var bank = R().quiz || (R().quiz = []);
      bank.length = 0; copy(BASE.quiz).forEach(function (x) { bank.push(x); });
      emit('quiz');
    }
  }

  DL.Ops = {
    boss: boss, setBoss: setBoss, rewards: rewards, setRewards: setRewards,
    skills: skills, setSkills: setSkills, safety: safety, setSafety: setSafety, quiz: quiz, setQuiz: setQuiz, quizBank: quizBank,
    reset: reset, BASE_ATTACK: BASE_ATTACK, LOOK: LOOK, QUIZ: QUIZ
  };
})();
