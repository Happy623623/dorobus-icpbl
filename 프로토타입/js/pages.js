/* pages.js — 최종 흐름 · 멘토님 질문별 답 · 운영자 화면(고장 공방)   주인: D
 *
 * 계약 (SPEC 9절)
 *   DL.Pages.open('answers' | 'operator', { section })  #page-root 에 그리고 보이게 한다
 *   DL.Pages.close()                                    숨기고 비운다(타이머·리스너 정리)
 *   DL.Pages.isOpen()                                   boolean
 * section
 *   answers : flow · money · fields · grades · changes · split (최종 흐름, 기획/24 — 맨 위)
 *             problem · c1 · c2 · c3 · c4 · c5 · confirm (10/19 답) · q1 · q2 · q3 · q3b · q3c · q4 · q4b (10/12 답) · metrics
 *   operator: ai · faults · templates · stats · rewards
 *   'journey'(옛 2년 여정)는 없앴다. 옛 단추가 부르면 answers 의 flow 로 연다.
 * 수업과 분리: 이 파일은 수업 레벨·회차를 읽지 않는다. 규칙 숫자는 DL.RULES(faults/rules.json)에서만 읽는다.
 * 이동: 버튼은 nav 이벤트만 보낸다({to:'island', focus:'wheel'} 등). 화면 전환은 main 이 한다.
 * 글: 합니다체(아이에게 보이는 고장 문장만 해요체). 이야기 선(SPEC 11절)을 지킨다 —
 *     금지 낱말은 아래 검사기 목록(STORY)에만 있고 화면에 목록으로 내보내지 않는다.
 * 숫자: 기획/24 3절(규칙)·기획/17 의 숫자만 쓴다. 통계는 '예시 데이터'라고 밝힌다.
 * 멘토에게 보이는 글에는 팀 안 말(판·손)을 쓰지 않는다 — '고장 수리 화면', '두 자리', '한 번 고치면'.
 */
(function () {
  'use strict';

  var DL = window.DL = window.DL || {};

  /* ───────────────────────── 작은 도구 ───────────────────────── */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function navAttr(o) { return esc(JSON.stringify(o)); }

  var root = null;
  function $(sel, r) { return (r || root).querySelector(sel); }
  function $$(sel, r) { return Array.prototype.slice.call((r || root).querySelectorAll(sel)); }

  function get(path, fb) {
    try {
      var v = typeof DL.get === 'function' ? DL.get(path) : undefined;
      return v === undefined || v === null ? fb : v;
    } catch (e) { return fb; }
  }
  function reduced() {
    if (DL.reducedMotion) return true;
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  function sound(kind) {
    try { if (DL.audio && typeof DL.audio[kind] === 'function') DL.audio[kind](); } catch (e) { /* 소리는 없어도 된다 */ }
  }

  var timers = [];
  function later(fn, ms) {
    var id = setTimeout(function () {
      timers = timers.filter(function (x) { return x !== id; });
      fn();
    }, ms);
    timers.push(id);
    return id;
  }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  function tomorrowLabel() {
    var lab = String(get('dateLabel', '10월 19일 (월)'));
    var m = lab.match(/(\d+)월\s*(\d+)일/);
    var d = m ? new Date(2026, +m[1] - 1, +m[2] + 1) : new Date(2026, 9, 20);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WD[d.getDay()] + ')';
  }

  var MACHINE = { wheel: '관람차', coaster: '롤러코스터', harmonia: '하모니아' };
  var STAGE = { 1: '불', 2: '움직임', 3: '잇기' };
  var CONCEPT = { // 기계 · 단계마다 두 자리 분야와 다루는 것 (수업 레벨과 묶지 않는다, 기획/24)
    wheel: ['메이킹 + 컴퓨팅 · 조도센서 회로', '메이킹 + 컴퓨팅 · 링크 (곤돌라 돌리기)', '메이킹 + 컴퓨팅 · 조도센서 + 조건문'],
    coaster: ['메이킹 · 적외선 센서 (혼자 연습)', 'AI + 컴퓨팅 · 지도학습 (열차 속도)', '디지털 + 컴퓨팅 · 데이터 (운행 전광판)'],
    harmonia: ['메이킹 + 컴퓨팅 · 초음파 센서', '메이킹 + 컴퓨팅 · 초음파 센서 · 구간 나누기', '디지털 + 컴퓨팅 · 데이터 (곳곳 가로등)']
  };
  var STAR_HINT = { 1: '한쪽에 하나, 연습용(혼자도 풂)', 2: '양쪽에 하나씩', 3: '양쪽에 하나씩 + 값 맞추기' };
  function stars(n) { return '★' + n; }

  /* ───────────────────────── 이야기 선 검사기 ─────────────────────────
     SPEC 11절 · 자료/웹툰-브리프 6-2. 화면에는 '걸린 낱말'만 보인다. */
  var STORY = [
    ['일루아', '비밀'], ['원류민', '비밀'], ['노아', '비밀'], ['루나', '비밀'], ['렌', '비밀'], ['환원', '비밀'],
    ['응축', '비밀'], ['큐브', '비밀'], ['이상 현상', '비밀'], ['이상현상', '비밀'], ['범죄수사과', '비밀'],
    ['가라앉', '비밀'], ['옛 물길', '비밀'], ['초대장', '비밀'], ['핏줄', '비밀'],
    ['폭풍', '날씨'], ['번개', '날씨'], ['벼락', '날씨'], ['지진', '날씨'], ['태풍', '날씨'], ['토네이도', '날씨'],
    ['자일로', '인물'], ['제로', '인물'], ['리코', '인물'], ['코덱스', '인물'],
    ['신입사원', '소속']
  ];
  var SHORT_NAMES = { '노아': 1, '루나': 1, '렌': 1, '제로': 1, '리코': 1 }; // 다른 낱말 속 글자와 헷갈리지 않게
  var WHY = {
    '비밀': '이야기의 비밀·설정은 쓰지 않습니다',
    '날씨': '날씨는 고장 원인으로 쓰지 않습니다',
    '인물': '인물에게 새 대사나 역할을 주지 않습니다',
    '소속': '아이에게 소속을 붙이지 않습니다'
  };
  function wordRe(w) {
    var body = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return SHORT_NAMES[w] ? new RegExp('(^|[^가-힣])' + body, 'g') : new RegExp(body, 'g');
  }
  function storyHits(text) {
    var t = String(text || '');
    var hits = [];
    STORY.forEach(function (pair) {
      var n = (t.match(wordRe(pair[0])) || []).length;
      if (n) hits.push({ word: pair[0], kind: pair[1], n: n });
    });
    return hits;
  }
  function hitsText(hits) {
    return hits.map(function (h) { return '‘' + h.word + '’ ' + h.n + '개'; }).join(', ') + ' 걸림 · ' + WHY[hits[0].kind];
  }
  function markHits(text, hits) {
    var out = esc(text);
    hits.forEach(function (h) {
      var w = esc(h.word);
      out = out.split(w).join('<mark>' + w + '</mark>');
    });
    return out;
  }

  /* ═════════════════════════ 1. 멘토님 질문별 답 ═════════════════════════ */

  // 멘토 원문(자료/회사-답변-2026-10-12.md)에서 그대로 자른 짧은 인용
  var Q = {
    problem: '지금 생각하시는 컨텐츠가 제 머릿속에 그려지지 않아서 피드백 드리기가 어렵습니다.',
    q1: '저희 스토리 보시고, 위배되지 않는 선에서 세계관 구축해주시면 될 것 같습니다.',
    q2: '이 컨텐츠를 저희 도로버스 내 어떤 부분에 삽입을 할 것인지? 를 먼저 생각하셔야 피드백 가능해보입니다.',
    q3: '관람차 수리에 어떻게 기여하는지..?',
    q3b: '업그레이드하면 뭐가 좋은지? 그냥 단순 셀 획득이면 안된다고 생각합니다.',
    q3c: '여러명이 함께하는 게임인지?',
    q4: '어떤 재밌는 컨텐츠를 짜임새있게 가져갈 것이고, 어떤 보상과 재미요소를 삽입할 지',
    q4b: '만약 미니게임에 들어가는 컨텐츠라면 강의에 연결되는 부분은 없어져야하겠죠.'
  };
  var WHO = '멘토님 답장, 10월 12일';

  // 멘토 2차 답(자료/회사-답변-2026-10-19.md)에서 그대로 자른 인용
  var Q2 = {
    c1: '가상의 섬 배경으로 잡으신거 … 챕터5 보이드의 기록 … 들어가시면 도로랜드 섬 컨셉을 보실 수 있습니다. 참고하시면 좋을 것 같아 전달드립니다.',
    c2: '협동은 매칭시스템으로 팀을 이루나요? 그리고 2명이서 진행하면 음성 채팅기능도 구현을 하실 생각이신지 궁금하네요',
    c3: '지금 주신 예시 외적으로도 계속해서 업그레이드하면서 얻는 재미와 보상이 극대화 되도록 설계 부탁드릴게요!',
    c4: '수업을 아직 진행하지 않아 내용에 대해 아예 무지한 아이들을 위한 부분도 함께 고려해주시면 좋아보입니다.',
    c5: '2년 과정같은 경우는 요렇게 운영할 예정입니다'
  };
  var WHO2 = '멘토님 답장, 10월 19일';

  /* ── 규칙 숫자 (기획/24 3절) ──
     진짜 값은 faults/rules.json → DL.RULES 하나에서 읽는다. 없을 때만 아래 같은 값을 쓴다(시안이 혼자 열려도 돌게).
     게임은 수업 레벨·회차를 읽지 않는다. 여기에도 수업 정보는 두지 않는다. */
  var RULES_FALLBACK = {
    fields: [
      { id: 'M', name: '메이킹', color: '#F2994A' },
      { id: 'C', name: '컴퓨팅', color: '#56CCF2' },
      { id: 'I', name: 'AI', color: '#BB6BD9' },
      { id: 'D', name: '디지털', color: '#6FCF97' }
    ],
    grades: {
      S: { maxHint: 0, xp: 40, shards: 3, rank: 3, color: '#FFC24B', light: '금빛' },
      A: { maxHint: 1, xp: 25, shards: 2, rank: 2, color: '#7FC8FF', light: '파란빛' },
      B: { maxHint: 3, xp: 15, shards: 1, rank: 1, color: '#FFF1CF', light: '흰빛' }
    },
    xpPerLevel: 100,
    starLevel: { 1: 1, 2: 2, 3: 4, 4: 6 },
    helperLevel: 5,
    cellsPerPlay: 30,
    playsCap: 3,
    showCost: 5
  };
  function rules() {
    var r = DL.RULES;
    if (!r || typeof r !== 'object') return RULES_FALLBACK;
    var out = {};
    Object.keys(RULES_FALLBACK).forEach(function (k) { out[k] = r[k] != null ? r[k] : RULES_FALLBACK[k]; });
    if (!Array.isArray(out.fields) || !out.fields.length) out.fields = RULES_FALLBACK.fields;
    if (!out.grades || !out.grades.S || !out.grades.A || !out.grades.B) out.grades = RULES_FALLBACK.grades;
    return out;
  }
  // 분야마다 어떤 자리에서 오르나 (보기 글, 예시)
  var FIELD_SEAT = {
    M: '회로 자리 · 선 잇기와 부품',
    C: '코드 자리 · 블록 순서와 값',
    I: '데이터 자리 · 예시 고르기와 판단',
    D: '화면 자리 · 전광판 도트와 소식'
  };
  function levelOf(xp, r) { return 1 + Math.floor((+xp || 0) / (r.xpPerLevel || 100)); }

  function cite(l) { return '<span class="pg-cite">[' + l + ']</span>'; }
  function ours() { return '<span class="pg-cite">우리 설정</span>'; }

  function see(label, payload) {
    return '<button type="button" class="pg-see" data-nav="' + navAttr(payload) + '">' +
      '<svg class="pg-see__icon" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.8 10 6 3 10.2z"/></svg>' +
      '<span class="pg-see__k">직접 보기</span><span class="pg-see__to">' + label + '</span></button>';
  }
  function seeRow(btns) { return '<div class="ans-see">' + btns.join('') + '</div>'; }

  function table(head, rows, cls) {
    var plain = head.map(function (h) { return h.replace(/<[^>]+>/g, ''); });
    return '<div class="ans-tablewrap"><table class="ans-table' + (cls ? ' ' + cls : '') + '"><thead><tr>' +
      head.map(function (h) { return '<th scope="col">' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr>' + r.map(function (c, i) {
          return '<td data-label="' + esc(plain[i]) + '">' + c + '</td>';
        }).join('') + '</tr>';
      }).join('') +
      '</tbody></table></div>';
  }

  function ask(num, role, quote, who) {
    var word = num.length > 1;
    return '<p class="ans-ask__num' + (word ? ' is-word' : '') + '">' + num + '</p>' +
      '<p class="ans-ask__role">' + role + '</p>' +
      (quote ? '<blockquote class="ans-ask__quote"><p>' + esc(quote) + '</p></blockquote>' : '') +
      (who ? '<p class="ans-ask__who">' + who + '</p>' : '');
  }
  function sec(id, askHTML, bodyHTML) {
    return '<section class="ans-sec" id="pg-' + id + '" aria-labelledby="pg-' + id + '-h">' +
      '<div class="ans-ask">' + askHTML + '</div>' +
      '<div class="ans-body">' + bodyHTML + '</div></section>';
  }

  var DEF_LINES = [10, 10, 9, 8, 7, 9, 6, 8, 7, 6, 4, 3];
  var GONDOLA = ['#FFD27A', '#8EC5FF', '#F7A8B8', '#9AE0C8', '#FFB38A', '#B9A6F2']; // 알록달록 [L811], 채도 낮게

  function wheelState() {
    var w = get('machines.wheel', null) || {};
    var stage = +w.stage || 1;
    var lines = Array.isArray(w.lines) && w.lines.length === 12 ? w.lines.slice() : DEF_LINES.slice();
    if (stage > 1) lines = lines.map(function () { return 10; }); // 1단계는 다 찼다
    return { stage: stage, progress: w.progress != null ? +w.progress : 87, goal: +w.goal || 120, lines: lines };
  }

  /* 관람차 1단계 그림: 12줄 × 전구 10개, 줄 끝에 곤돌라. 상태(lines)를 그대로 그린다. */
  function wheelSVG(ws) {
    var cx = 180, cy = 180, R = 136, G = 158;
    var lit = ws.lines.reduce(function (a, b) { return a + b; }, 0);
    var o = [];
    o.push('<svg class="ans-wheel__svg" viewBox="0 0 360 360" role="img" aria-label="관람차 1단계 그림. 12줄, 줄마다 전구 10개. 켜진 전구 ' + lit + '개.">');
    o.push('<circle class="w-rim" cx="' + cx + '" cy="' + cy + '" r="' + R + '"/>');
    var target = null;
    for (var i = 0; i < 12; i++) {
      var a = (-90 + i * 30) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      o.push('<line class="w-spoke" x1="' + (cx + ca * 18).toFixed(1) + '" y1="' + (cy + sa * 18).toFixed(1) +
        '" x2="' + (cx + ca * R).toFixed(1) + '" y2="' + (cy + sa * R).toFixed(1) + '"/>');
      for (var b = 1; b <= 10; b++) {
        var r = 28 + (b - 1) * ((R - 40) / 9);
        var x = (cx + ca * r).toFixed(1), y = (cy + sa * r).toFixed(1);
        var on = b <= ws.lines[i];
        if (on) o.push('<circle class="w-halo" cx="' + x + '" cy="' + y + '" r="7"/>');
        o.push('<circle class="w-b' + (on ? ' on' : '') + '" cx="' + x + '" cy="' + y + '" r="4.2"/>');
        if (ws.stage === 1 && i === 2 && b === ws.lines[2] + 1) target = { x: x, y: y };
      }
      var gx = cx + ca * G, gy = cy + sa * G;
      var full = ws.lines[i] >= 10;
      o.push('<rect class="w-g' + (full ? ' on' : '') + '" x="' + (gx - 12).toFixed(1) + '" y="' + (gy - 9).toFixed(1) +
        '" width="24" height="18" rx="6"' + (full ? ' style="fill:' + GONDOLA[i % 6] + '"' : '') + '/>');
      o.push('<text class="w-n" x="' + gx.toFixed(1) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="middle">' + (i + 1) + '</text>');
    }
    o.push('<circle class="w-hub" cx="' + cx + '" cy="' + cy + '" r="15"/>');
    if (target) {
      o.push('<circle class="w-target" cx="' + target.x + '" cy="' + target.y + '" r="9"/>');
    }
    o.push('</svg>');
    return { svg: o.join(''), lit: lit, target: !!target };
  }

  function wheelNow(ws, lit) {
    if (ws.stage >= 4) return '세 단계를 모두 살렸습니다';
    if (ws.stage === 1) return '지금 <b class="pg-num">' + lit + '</b>개 켜짐';
    return '1단계 완성, 지금 ' + ws.stage + '단계 <b class="pg-num">' + ws.progress + '</b> / ' + ws.goal;
  }

  /* ═════════════════════════ 1-0. 최종 흐름 (기획/24) — 답 페이지 맨 위 ═════════════════════════ */

  // 한 바퀴 여섯 걸음. area = 격자 자리(위 줄 a b c, 아래 줄 f e d → 시계 방향으로 돈다), dir = 다음 걸음 쪽 화살표
  var LOOP = [
    { n: 1, area: 'a', dir: 'r', t: '들어온다', d: '섬 지도에서 오늘 고장을 봅니다. 아직 잠긴 상위 고장도 함께 보여 다음 목표가 됩니다.',
      go: { to: 'island', focus: 'sign' }, goL: '오늘 고장' },
    { n: 2, area: 'b', dir: 'r', t: '짝 찾기', d: '중앙 광장 인포메이션에서 친구 초대 · 랜덤 매칭 · 도움 요청 중 하나로 짝을 만납니다.',
      go: { to: 'island', focus: 'harmonia' }, goL: '광장 인포메이션' },
    { n: 3, area: 'c', dir: 'd', t: '같이 고친다', d: '두 자리에 한 명씩 앉습니다. 자리마다 분야가 다르고, 힌트를 본 만큼 등급이 S · A · B로 정해집니다.',
      go: { to: 'island', focus: 'wheel' }, goL: '관람차 고치기' },
    { n: 4, area: 'd', dir: 'l', t: '남는다', d: '섬에는 등급 색 전구 빛, 나에게는 그 자리 분야 능력치, 가방에는 셀과 빛 조각이 남습니다.' },
    { n: 5, area: 'e', dir: 'l', t: '쓴다', d: '셀은 상점에서, 빛 조각은 모두가 보는 광장 쇼로, 능력치 레벨은 탈것과 칭호로 돌아옵니다.',
      go: { to: 'island', focus: 'harmonia' }, goL: '광장 쇼 자리' },
    { n: 6, area: 'f', dir: 'u', t: '다시 온다', d: '레벨을 올려 상위 고장을 열고, 남이 켠 전구를 금빛으로 다시 고치고, 이달 순위를 노립니다.' }
  ];
  var ARROW = '<svg viewBox="0 0 24 24"><path d="M3 12h16M13 6l6 6-6 6"/></svg>';

  function loopHTML() {
    return '<div class="fl-loopwrap">' +
      '<ol class="fl-loop" aria-label="한 바퀴 여섯 걸음. 여섯째 다음은 다시 첫째입니다">' + LOOP.map(function (s) {
        return '<li class="fl-step is-' + s.area + '">' +
          '<span class="fl-step__n pg-num" aria-hidden="true">' + s.n + '</span>' +
          '<h3 class="fl-step__t">' + s.t + '</h3>' +
          '<p class="fl-step__d">' + s.d + '</p>' +
          (s.go ? '<button type="button" class="pg-see is-small" data-nav="' + navAttr(s.go) + '">' +
            '<svg class="pg-see__icon" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.8 10 6 3 10.2z"/></svg>' +
            '<span class="pg-see__k">직접 해 보기</span><span class="pg-see__to">' + s.goL + '</span></button>' : '') +
          '<span class="fl-arrow is-' + s.dir + '" aria-hidden="true">' + ARROW + (s.dir === 'u' ? '<b>다시</b>' : '') + '</span>' +
        '</li>';
      }).join('') + '</ol>' +
      '<p class="fl-again"><span class="pg-num" aria-hidden="true">6 → 1</span>다시 온 날엔 지도에서 새 고장과 막 열린 상위 고장이 기다립니다.</p>' +
    '</div>';
  }

  function moneyHTML(r) {
    var g = r.grades;
    return table(['무엇', '얻는 곳', '쓰는 곳', '사라지나'], [
      ['<span class="fl-coin is-cell">셀</span>',
        '고장을 고치면 ' + r.cellsPerPlay + '셀. 하루 ' + r.playsCap + '번까지',
        '도로버스 상점(가구 · 스킨). 지금 있는 상점 그대로',
        '쓰면 줄어듭니다'],
      ['<span class="fl-coin is-shard">빛 조각</span>',
        '고칠 때마다. 등급별로 S ' + g.S.shards + '개 · A ' + g.A.shards + '개 · B ' + g.B.shards + '개',
        '광장 쇼 한 번에 ' + r.showCost + '개. 모두의 하늘에 불꽃이 오르고 채팅 · 전광판에 이름이 뜹니다',
        '<b>쓰면 없어집니다</b>'],
      ['<span class="fl-coin is-keep">안 사라지는 것</span>',
        '전구 빛(흰 · 파 · 금) · 능력치 · 탈것 · 칭호',
        '모아 두는 것. 내 기록이자 섬의 모습입니다',
        '매달 1일에는 <b>이달 순위만</b> 처음으로']
    ], 'is-money');
  }

  function fieldsHTML(r) {
    var me = get('player.stats', null);
    var who = String(get('player.name', '지안'));
    var cards = r.fields.map(function (f) {
      var xp = me && me[f.id] != null ? +me[f.id] : null;
      var lv = xp == null || isNaN(xp) ? null : levelOf(xp, r);
      var pct = lv == null ? 0 : Math.round(((xp % r.xpPerLevel) / r.xpPerLevel) * 100);
      return '<li class="fl-field" style="--fc:' + esc(f.color) + '">' +
        '<p class="fl-field__top"><b class="fl-field__name">' + esc(f.name) + '</b><span class="fl-field__id">' + esc(f.id) + '</span></p>' +
        '<p class="fl-field__seat">' + esc(FIELD_SEAT[f.id] || '') + '</p>' +
        (lv != null
          ? '<p class="fl-field__lv">' + esc(who) + ' <b class="pg-num">Lv.' + lv + '</b></p>' +
            '<span class="fl-field__bar" role="img" aria-label="다음 레벨까지 ' + pct + '%"><i style="width:' + pct + '%"></i></span>'
          : '') +
      '</li>';
    }).join('');
    var sl = r.starLevel || {};
    var gate = [1, 2, 3, 4].map(function (n) {
      var need = +sl[n] || 1;
      return '<li><b class="pg-num">★' + n + '</b><span>' + (n === 1 || need <= 1 ? '누구나' : '그 자리 분야 Lv.' + need) + '</span></li>';
    }).join('');
    var g = r.grades;
    return '<ul class="fl-fields">' + cards + '</ul>' +
      (me ? '<p class="fl-small">시연 아이 ' + esc(who) + '의 지금 능력치입니다 <span class="pg-ex">예시</span></p>' : '') +
      '<div class="fl-rules">' +
        '<div class="fl-rule"><p class="fl-rule__h">어떻게 오르나</p>' +
          '<p>맡은 <b>자리의 분야</b>만 오릅니다. 한 번 고치면 등급 점수(S ' + g.S.xp + ' · A ' + g.A.xp + ' · B ' + g.B.xp + ') × ★만큼, ' + r.xpPerLevel + '점마다 레벨 하나.</p></div>' +
        '<div class="fl-rule"><p class="fl-rule__h">상위 고장은 레벨이 있어야 앉습니다</p><ol class="fl-gate">' + gate + '</ol></div>' +
        '<div class="fl-rule"><p class="fl-rule__h">레벨 보상</p>' +
          '<p><b>탈것 · 칭호</b>입니다. Lv.' + r.helperLevel + '부터는 짝보다 레벨이 높을 때 그 고장의 <b>도우미</b>가 됩니다. 펫은 도로버스에 이미 있어 새로 만들지 않습니다.</p></div>' +
        '<div class="fl-rule"><p class="fl-rule__h">직업이 아닙니다</p>' +
          '<p>아이는 이름 없는 사람 그대로입니다. 한 아이가 네 칸을 다 키우고, 그날 어느 자리에 앉을지만 고릅니다.</p></div>' +
      '</div>';
  }

  function gradesHTML(r) {
    var g = r.grades;
    function card(k, hint, say) {
      return '<li class="fl-grade" style="--gc:' + esc(g[k].color) + '">' +
        '<svg class="fl-bulb" viewBox="0 0 48 48" aria-hidden="true"><circle class="fl-bulb__halo" cx="24" cy="24" r="22"/><circle class="fl-bulb__core" cx="24" cy="24" r="11"/></svg>' +
        '<p class="fl-grade__k"><b class="pg-num">' + k + '</b><span>' + esc(g[k].light) + '</span></p>' +
        '<p class="fl-grade__hint">' + hint + '</p>' +
        '<p class="fl-grade__say">' + say + '</p></li>';
    }
    var aMax = +g.A.maxHint || 1, bMax = +g.B.maxHint || 3;
    return '<ol class="fl-grades" aria-label="등급 세 가지">' +
      card('S', '힌트 0개', '상위권이 노리는 빛. 이달 순위에 가장 크게 셉니다') +
      card('A', '힌트 ' + aMax + '개', '작은 힌트 하나만 보고 고쳤을 때') +
      card('B', '힌트 ' + (aMax + 1) + '~' + bMax + '개', '힌트를 다 봐도 끝까지. 누구나 여기까지 갑니다') +
    '</ol>' +
    '<div class="fl-rules is-2">' +
      '<div class="fl-rule"><p class="fl-rule__h">남이 켠 전구도 다시</p>' +
        '<p>이미 흰빛인 전구도 더 높은 등급으로 다시 고쳐 파랑, 금빛으로 올릴 수 있습니다. 색은 올라가기만 하고 내려가지 않습니다. 같은 고장을 여러 번 할 이유가 됩니다.</p></div>' +
      '<div class="fl-rule"><p class="fl-rule__h">등급은 사람마다 따로</p>' +
        '<p>짝이 힌트를 봐도 내 등급은 그대로입니다. 힌트를 누를 때마다 “지금 등급 S → A”가 바로 보여, 볼지 말지 스스로 고릅니다.</p></div>' +
    '</div>';
  }

  var CHANGES = [
    ['회사 3차 답', '게임을 수업 커리큘럼과 완전히 떼어 주세요', '수업 레벨 · 회차를 게임이 읽지 않습니다. 성장은 게임 안의 능력치 네 칸으로 봅니다', 'split'],
    ['회사 3차 답', '시즌은 달력 기간(월 단위)으로', '매달 1일에 새 시즌. 이달 순위만 처음으로 돌리고 전구 빛 · 능력치 · 탈것 · 칭호는 남깁니다', 'c5'],
    ['회사 3차 답', '힌트로 등급을. 힌트 없이 S, 작은 힌트 A, 다 보면 최대 B', '그대로 넣었습니다. 등급은 사람마다 따로 매기고, 다 봐도 B로 끝까지 갑니다', 'grades'],
    ['회사 3차 답', '짜임새 있게, 재미가 확실히 드러나게', '여섯 걸음 한 바퀴와 재화 세 갈래(셀 · 빛 조각 · 안 사라지는 것)로 정리했습니다', 'flow'],
    ['중간발표', '열린 섬에서 친구는 어떻게 모이나', '중앙 광장 인포메이션 한 곳에서 친구 초대 · 랜덤 매칭 · 도움 요청', 'c2'],
    ['중간발표', '시즌은 왜 돌고, 시즌마다 무엇을 고치나(가을 내내 관람차만?)', '섬 전체 지도에 곳곳의 고장이 매일 바뀌어 뜹니다. 레벨이 오르면 상위 고장이 열리고, 남이 켠 전구도 더 높은 등급으로 다시 고칩니다. 달이 바뀌면 순위를 새로 겨룹니다', 'c3'],
    ['중간발표', '둘이 정말 같이 했는지 알 수 없다', '★2부터는 두 자리가 모두 필요합니다. 한 사람만으로 풀리는 고장은 자동 검사가 올리지 않고, 자리별로 누가 무엇을 했는지 기록합니다', 'q3c'],
    ['중간발표', '배선을 못 하는 아이는', '힌트 3단계(어디를 볼지 → 무엇이 틀렸는지 → 답에 가까운 힌트). 다 보면 B로라도 끝까지 고칩니다', 'c4'],
    ['중간발표', '튜토리얼이 필요하다', '첫 고장은 안내가 붙은 ★1입니다. 혼자 차례대로 따라 하며 익힙니다', 'c4']
  ];
  function changesHTML() {
    return table(['받은 말', '바꾼 것', '<span class="pg-sr">자세히</span>'], CHANGES.map(function (c) {
      return ['<span class="fl-from">' + c[0] + '</span>' + esc(c[1]), c[2],
        '<button type="button" class="pg-link" data-goto="' + c[3] + '">자세히</button>'];
    }), 'is-changes');
  }

  function splitHTML() {
    return '<div class="fl-split">' +
      '<p class="fl-split__big"><span>커리큘럼이 바뀌어도 고칠 파일</span><b class="pg-num">0개</b></p>' +
      '<ul class="fl-split__list">' +
        '<li><b>게임은 수업을 읽지 않습니다.</b> 수업 레벨 · 회차 · 진도를 어디에도 적지 않습니다. 수업을 들었든 안 들었든 모두 ★1에서 똑같이 시작합니다.</li>' +
        '<li><b>고장 파일엔 분야와 힌트만.</b> 자리마다 분야(메이킹 · 컴퓨팅 · AI · 디지털)와 힌트 세 개를 적고, 규칙 숫자는 규칙 파일 한 곳에 둡니다.</li>' +
        '<li><b>자동 검사가 막습니다.</b> 누가 실수로 수업 정보를 넣으면 검사가 실패해 섬에 올라가지 않습니다.</li>' +
      '</ul>' +
    '</div>';
  }

  function flSec(id, kicker, title, body) {
    return '<section class="fl-sec" id="pg-' + id + '" aria-labelledby="pg-' + id + '-h">' +
      '<p class="fl-sec__k">' + kicker + '</p>' +
      '<h2 class="fl-sec__h" id="pg-' + id + '-h">' + title + '</h2>' + body + '</section>';
  }

  function flowHTML(h) {
    var r = rules();
    h.push(flSec('flow', '① 한 바퀴', '들어와서 다시 오기까지 여섯 걸음', loopHTML()));
    h.push(flSec('money', '② 재화 흐름', '셀은 상점으로, 빛 조각은 모두에게, 나머지는 남습니다', moneyHTML(r)));
    h.push(flSec('fields', '③ 능력치 네 칸', '맡은 자리 분야만큼 자랍니다', fieldsHTML(r)));
    h.push(flSec('grades', '④ 등급', '힌트를 본 만큼 S · A · B. 누구나 끝까지, 상위권은 S', gradesHTML(r)));
    h.push(flSec('changes', '⑤ 받은 말 → 바꾼 것', '회사 3차 답과 중간발표 지적을 이렇게 바꿨습니다', changesHTML()));
    h.push(flSec('split', '⑥ 수업과 분리', '수업은 수업대로, 게임은 게임대로 돕니다', splitHTML()));
  }

  /* ═════════════════════════ 1. 멘토님 질문별 답 ═════════════════════════ */

  function answersHTML() {
    var ws = wheelState();
    var wheel = wheelSVG(ws);
    var online = get('online', 23);
    var r = rules();
    var h = [];

    /* 머리: 최종 흐름 */
    h.push(
      '<header class="ans-head">' +
        '<p class="ans-head__meta">㈜도로 콘텐츠 개발팀장님의 3차 답(11월)과 중간발표 지적을 반영한 최종안 · 아래에 질문별 답도 새 흐름에 맞춰 고쳐 두었습니다</p>' +
        '<h1 class="ans-head__title" id="pg-top-h">최종 흐름</h1>' +
        '<p class="fl-pitch">둘이 같이 고치면 섬이 빛나고, 나는 자라고, 그 빛을 모두와 나눈다.</p>' +
        '<p class="ans-head__how"><b>직접 해 보기</b>를 누르면 그 장면으로 바로 갑니다. 대괄호 속 [L000]은 웹툰 이야기책 원문의 줄 번호입니다.</p>' +
        '<ol class="ans-index" aria-label="최종 흐름 차례">' +
          idx('flow', '①', '한 바퀴', '들어온다 → 짝 찾기 → 같이 고친다 → 남는다 → 쓴다 → 다시 온다') +
          idx('money', '②', '재화 흐름', '셀은 상점, 빛 조각은 광장 쇼, 전구 빛 · 능력치 · 탈것 · 칭호는 남습니다') +
          idx('fields', '③', '능력치 네 칸', '메이킹 · 컴퓨팅 · AI · 디지털. 오르면 상위 고장 · 탈것 · 칭호가 열립니다') +
          idx('grades', '④', '등급 S · A · B', '힌트 본 만큼. 남이 켠 전구도 더 높은 등급으로 다시 고칩니다') +
          idx('changes', '⑤', '받은 말 → 바꾼 것', '회사 3차 답 4가지와 중간발표 지적 5가지') +
          idx('split', '⑥', '수업과 분리', '커리큘럼이 바뀌어도 고칠 파일 0개 · 자동 검사가 막습니다') +
          idx('c1', '⑦', '멘토님 질문별 답', '10월 19일 · 10월 12일 질문에 드린 답을 새 흐름에 맞춰 고쳤습니다') +
        '</ol>' +
      '</header>'
    );

    flowHTML(h);

    h.push(
      '<div class="ans-era" role="separator"><span>질문별 답</span><b>10월 19일 질문</b><span>모두 위 최종 흐름에 맞춰 고친 답입니다</span></div>' +
      '<ol class="ans-index is-sub" aria-label="다섯 질문과 한 줄 답">' +
        idx('c1', '①', '챕터5 섬 컨셉 참고', '섬은 보내 주신 지도와 같게, 섬에서 하는 일은 캠프와 다르게 합니다') +
        idx('c2', '②', '매칭으로 팀을 이루나, 음성 채팅은', '네. 중앙 광장 인포메이션에서 친구 초대 · 랜덤 매칭 · 도움 요청. 음성은 처음 만난 아이끼리 켜지 않습니다') +
        idx('c3', '③', '업그레이드 재미와 보상 극대화', '섬의 빛 · 나의 능력치 · 모두의 쇼, 세 갈래로 오릅니다') +
        idx('c4', '④', '수업을 아직 안 들은 아이', '첫 고장 안내 ★1 · 힌트 3단계 · 다 보면 B로라도 끝까지') +
        idx('c5', '⑤', '2년 과정 운영', '게임은 수업 과정과 따로 돕니다. 시즌은 매달 1일') +
      '</ol>'
    );

    /* 문제 */
    h.push(sec('problem', ask('문제', '문제 정의', Q.problem, WHO),
      '<h2 id="pg-problem-h">수업 없는 날에도 아이가 스스로 다시 오게</h2>' +
      '<p>DLS 수업은 주 1회라 아이들이 도로버스에 들어오는 날이 많지 않습니다. IC-PBL 안내서는 마지막 장을 이 문장으로 끝냅니다.</p>' +
      '<p class="ans-pull">“수업이 끝난 뒤에도 불이 꺼지지 않는 도로버스를 만들어 주세요.”</p>' +
      '<p>우리는 이 문장을 장치로 옮겼습니다. 아이들이 둘씩 고장을 고칠 때마다 섬에 전구가 하나씩 켜지고, 그 불은 접속한 모두의 화면에 함께 켜집니다. 아래는 10월 19일 질문 다섯 개, 확인받을 것, 10월 12일 질문 순서입니다.</p>'
    ));

    newAnswers(h, r);

    h.push('<div class="ans-era" role="separator"><span>지난 답</span><b>10월 12일 질문</b><span>방향은 그대로입니다. 수업과 엮었던 부분은 위 최종 흐름대로 뗐습니다</span></div>');

    /* ① 웹툰 */
    h.push(sec('q1', ask('①', '근거 · 세계관', Q.q1, WHO),
      '<h2 id="pg-q1-h">웹툰 5장에 나오는 ‘가상의 섬’을 그대로 씁니다</h2>' +
      '<p>웹툰 이야기책 원문(1~5장)을 처음부터 다시 읽었습니다. 5장의 가상의 섬은 진짜 섬을 그대로 옮긴 디지털 트윈이고, 그 자체가 메타버스입니다. 비밀은 이 장치를 만든 목적에 있지 장치 자체에 있지 않아서, 장치만 빌려 씁니다.</p>' +
      table(['원문 (5장)', '완성본에서'], [
        ['“지금의 섬을 그대로 옮겨놓은 가상의 섬” ' + cite('L1867'), '마이룸 포털 너머의 3D 공간'],
        ['“진짜 섬에서는 단 한 번도 해볼 수 없는 실패를, 가상의 섬에서는 몇 번이고” ' + cite('L1988'), '틀려도 깎이는 것이 없습니다. 아이가 고쳐 봐도 되는 이유입니다'],
        ['“두 명씩 짝을 지어” ' + cite('L1883') + ', ‘가상 시험’ 버튼과 “가상 시험 12회차” ' + cite('L1939·L1990'), '두 자리에 한 명씩, [가상 시험] 버튼과 시도 횟수'],
        ['“이제 진짜 섬이 바뀌면 이쪽도 같이 바뀝니다” ' + cite('L1935'), '한 아이가 켠 불이 모두의 화면에 켜집니다']
      ], 'is-quotes is-pairs') +
      '<h3 class="ans-h3">위배되지 않는 선 6개</h3>' +
      '<ol class="ans-lines">' +
        '<li><b>비밀은 쓰지 않습니다.</b> 원문과 대조해 건드리면 안 되는 비밀·설정 19개를 목록으로 만들었고, 모든 글과 고장 초안을 그 목록으로 검사합니다.</li>' +
        '<li><b>고장 원인은 원문의 평범한 말로만 씁니다.</b> “잘못 연결된 곳” ' + cite('L174') + ', “헐거워진” ' + cite('L414') + ' 정도입니다. 날씨나 누구의 탓으로 만들지 않습니다.</li>' +
        '<li><b>업그레이드는 키우기가 아니라 잇기입니다.</b> “태양광을 만들어 나무와 식물에게 물을” ' + cite('L77') + ', “빛은 사파리와 하모니아, 광장과 길 사이를 부드럽게 이었다” ' + cite('L2307') + '. 더 크게, 더 강하게는 만들지 않습니다.</li>' +
        '<li><b>인물에게 새 대사를 주지 않습니다.</b> 섬에서 말하는 것은 전광판과 아이들뿐입니다. 네이티는 고장 수리 화면 옆에서 말 대신 색으로 감정만 드러냅니다(하늘 평온, 초록 호기심, 노랑 긴장, 흰색 조화) ' + cite('L11') + '.</li>' +
        '<li><b>시점을 정하지 않습니다.</b> 이야기의 몇 장 뒤라고 말하지 않습니다.</li>' +
        '<li><b>아이는 이름 없는 사람입니다.</b> 직업이나 소속을 붙이지 않고 이름(예: 지안)으로만 부릅니다. 능력치 네 칸도 직업이 아닙니다. 첫 문구도 받는 이가 ‘당신’인 원문 초대 카드 문장입니다. “당신만의 특별한 모험이 시작됩니다.” ' + cite('L30') + '</li>' +
      '</ol>' +
      '<p class="ans-note">5장의 장치를 공간 설정으로 쓰는 것에는 10월 19일에 챕터5 섬 지도를 참고하라는 답을 받았고, 그에 맞춘 내용은 <button type="button" class="pg-link" data-goto="c1">위 ①</button>에 있습니다.</p>' +
      seeRow([see('가상의 섬 광장', { to: 'island', focus: 'sign' })])
    ));

    /* ② 어느 파트 */
    h.push(sec('q2', ask('②', '근거 · 들어갈 자리', Q.q2, WHO),
      '<h2 id="pg-q2-h">마이룸입니다. 파란 포털 너머가 가상의 섬입니다</h2>' +
      '<p>오래 머무는 콘텐츠라서 아이가 이미 들르는 곳에 둡니다. 마이룸은 이미 3D이고 채팅, 참가자 수, 랭킹(R), 칭호북(T), 인벤토리(I)가 있습니다. 새로 만드는 것은 포털 너머 공간 하나와 대시보드 카드 하나뿐입니다.</p>' +
      '<ol class="ans-path" aria-label="들어가는 길">' +
        '<li><b>대시보드</b><span>‘오늘의 고장’ 카드 하나를 얹습니다. “관람차 3번 줄, 지금 ' + esc(online) + '명”</span></li>' +
        '<li><b>마이룸</b><span>지금 있는 3D 방 그대로</span></li>' +
        '<li><b>파란 포털</b><span>걸어 들어갑니다</span></li>' +
        '<li><b>가상의 섬</b><span>해 질 녘 광장, 같은 채널 아이들. 중앙 광장 인포메이션에서 짝을 찾습니다</span></li>' +
        '<li><b>점검대</b><span>빈자리에 앉으면 고장 수리 화면이 열립니다</span></li>' +
      '</ol>' +
      table(['도로버스에 이미 있는 것 (그대로 씁니다)', '새로 얹는 것'], [
        ['마이룸 3D 방, 채팅, 참가자 수', '포털 너머 가상의 섬(같은 채널이 함께 쓰는 3D 공간)'],
        ['랭킹 R, 칭호북 T, 인벤토리 I', '그 안에 담기는 칭호, 이달 기념물, 순위별 이름표, 탈것'],
        ['대시보드', '‘오늘의 고장’ 카드 하나']
      ], 'is-pairs') +
      seeRow([see('대시보드 카드부터', { to: 'dashboard' }), see('마이룸 포털', { to: 'room' })])
    ));

    /* ③ 기여 */
    h.push(sec('q3', ask('③', '설계 · 기여', Q.q3, WHO),
      '<h2 id="pg-q3-h">고장 하나를 고치면 관람차 전구 하나가 켜집니다</h2>' +
      '<figure class="ans-wheel">' + wheel.svg +
        '<figcaption class="ans-wheel__cap">' +
          '<p class="ans-eq">12줄 × 10개 = 120개</p>' +
          '<p class="ans-eq__sub">관람차 1단계 한 바퀴입니다</p>' +
          '<p class="ans-eq__now">' + wheelNow(ws, wheel.lit) + ' <span class="pg-ex">예시</span></p>' +
          (wheel.target ? '<p class="ans-eq__note"><span class="ans-dot" aria-hidden="true"></span>깜빡이는 점이 3번 줄 마지막 전구입니다. 이것이 켜지면 3번 곤돌라에 불이 들어옵니다.</p>' : '') +
        '</figcaption>' +
      '</figure>' +
      '<p>둘이 고쳐 ‘가상 시험’을 통과하면 그 전구가 <b>등급 색</b>(B 흰빛 · A 파란빛 · S 금빛)으로 켜지고 두 사람의 이름이 새겨집니다. 눌러 보면 “지안 · 민서 · 11월 2일”처럼 보입니다. 한 줄 10개가 다 켜지면 그 줄 끝 곤돌라에 불이 들어오고, 채팅과 전광판에 알림이 뜹니다.</p>' +
      '<p>진행은 전체 공동입니다. 모든 채널의 기록이 한 관람차에 모입니다. 실제 운영에서는 목표 수를 <b>주간 접속 인원 × 1.5</b>로 자동 조정해 한 단계가 1~2주에 끝나게 합니다(시범 뒤 조정).</p>' +
      seeRow([see('관람차 3번 줄 고치기', { to: 'island', focus: 'wheel' })])
    ));

    /* ③ 업그레이드 */
    h.push(sec('q3b', ask('③', '설계 · 업그레이드', Q.q3b, WHO),
      '<h2 id="pg-q3b-h">단계마다 새로 할 수 있는 것이 생깁니다</h2>' +
      '<p>셀만 주지 않습니다. 단계가 차면 섬이 바뀌고, 바뀐 섬에서 아이가 새로 할 수 있는 일이 생깁니다. 나에게는 능력치 레벨이 따로 오릅니다(<button type="button" class="pg-link" data-goto="fields">능력치 네 칸</button>).</p>' +
      table(['단계', '다 차면 모두에게', '아이가 새로 할 수 있는 것'], [
        ['<span class="ans-stage"><b class="pg-num">1</b> 불</span>', '밤에 관람차가 빛납니다. “관람차와 빌딩에 하나둘 불이 들어왔다.” ' + cite('L432'), '마이룸 창밖으로도 보입니다'],
        ['<span class="ans-stage"><b class="pg-num">2</b> 돌기</span>', '관람차가 천천히 돕니다 ' + cite('L811'), '<b>직접 탑니다.</b> 꼭대기에서 섬 전체와 오늘의 고장 위치가 보이고, 꼭대기 사진을 마이룸 액자로 겁니다'],
        ['<span class="ans-stage"><b class="pg-num">3</b> 잇기</span>', '태양광 판이 펴지고 나무와 식물에 물이 갑니다 ' + cite('L77'), '<b>사파리 길이 열립니다.</b> 새 구역과 새 고장이 생깁니다 ' + ours()],
        ['<span class="ans-stage">그다음</span>', '위로 키우지 않습니다', '옆으로 넓힙니다. 섬 곳곳의 다른 기계']
      ], 'is-stages') +
      '<p>매달 1일에는 이달 순위만 처음으로 돌리고, 살린 외관과 전구 빛은 그대로 둡니다. 다 살린 기계에도 점검 고장(★1·★2)은 매일 생기고, 흰빛 전구를 금빛으로 다시 고칠 수 있습니다.</p>' +
      '<p class="ans-tip">완성본 오른쪽 아래 <b>시연 도구</b>로 시간을 넘기면 단계가 하나씩 넘어갑니다.</p>' +
      seeRow([see('관람차 단계', { to: 'island', focus: 'wheel' }), see('잠긴 사파리 문', { to: 'island', focus: 'safari' })])
    ));

    /* ③ 여럿이 */
    h.push(sec('q3c', ask('③', '설계 · 여럿이', Q.q3c, WHO),
      '<h2 id="pg-q3c-h">예. 공간은 함께, 고장은 둘이, 진행은 모두가 합니다</h2>' +
      '<dl class="ans-scale">' +
        '<div><dt class="pg-num">최대 30명</dt><dd><b>공간</b> 같은 채널 아이들이 함께 걷고, 채팅하고, 감정표현을 합니다.</dd></div>' +
        '<div><dt class="pg-num">2명</dt><dd><b>고장</b> 두 자리(예: 회로 자리 · 코드 자리)에 한 명씩. 같은 고장 수리 화면을 보고 각자 자기 자리 쪽만 만집니다. 측정기는 하나라 건네줘야 합니다.</dd></div>' +
        '<div><dt class="pg-num">모두</dt><dd><b>진행</b> 누가 켜도 모두의 화면에 켜지고, 모든 채널의 불이 한 관람차에 모입니다.</dd></div>' +
      '</dl>' +
      '<p><b>말해야 풀립니다.</b> 고장은 회로 쪽과 코드 쪽에 걸쳐 숨습니다. 코드는 5번 핀인데 선은 3번 핀에 꽂혀 있고 LED는 거꾸로인 식입니다. 답이 둘일 때도 있어서(선을 5번으로 옮기거나, 코드를 3번으로 바꾸거나) 둘이 정해야 합니다. 소통은 가리키기, 빠른 말, 마이룸 큰 채팅으로 하고 음성은 쓰지 않습니다.</p>' +
      '<p><b>둘이 같이 했다는 증거.</b> ★2부터는 두 자리가 모두 필요합니다. 새 고장이 한 사람만으로 풀리지 않는지는 <button type="button" class="pg-link" data-nav="' + navAttr({ to: 'operator', section: 'ai' }) + '">운영자 화면의 자동 검사</button>가 확인하고, 통과 못 한 고장은 섬에 올라가지 않습니다. 끝나면 자리별로 누가 무엇을 바꿨는지 기록이 남습니다.</p>' +
      '<p><b>혼자일 때.</b> 도움 요청을 띄우면 같은 채널 아이들과 인포메이션 목록에 보입니다. 30초 안에 짝이 없으면 ‘이어 하기’로 내 자리 쪽만 고쳐 두고 일어납니다. 다음에 앉은 아이가 나머지를 고치면 둘 다 기록을 받습니다. 원문의 “교대로 화면을 지켰다” ' + cite('L2092') + '와 같은 방식입니다.</p>' +
      seeRow([see('민서의 도움 요청', { to: 'island', focus: 'wheel' }), see('롤러코스터를 고치는 다른 짝', { to: 'island', focus: 'coaster' })])
    ));

    /* ④ 재미·보상 */
    var g = r.grades;
    h.push(sec('q4', ask('④', '설계 · 재미와 보상', Q.q4 + '…', WHO),
      '<h2 id="pg-q4-h">핵심 재미는 협동입니다. 말해야 풀리고, 고치면 모두 앞에서 켜집니다</h2>' +
      '<p>협동을 받쳐 주는 재미는 다섯 가지입니다. 즉시 결과(모두 앞에서 불이 켜짐), 남이 봄(이름 새긴 전구 · 광장 쇼 · 전광판), 다음 목표가 보임(88/120, 다음 레벨까지 남은 칸), 난이도와 보상의 비례(★ × 등급), 더 높은 빛(흰빛 전구를 금빛으로 다시).</p>' +
      '<h3 class="ans-h3">보상은 언제, 어디에 남나</h3>' +
      table(['언제', '나', '함께', '섬에 남는 것'], [
        ['한 번 고치면', '셀 +' + r.cellsPerPlay + ' (하루 ' + r.playsCap + '번까지) · 빛 조각 S ' + g.S.shards + ' · A ' + g.A.shards + ' · B ' + g.B.shards + ' · 내 자리 분야 능력치', '짝의 이름이 내 기록에, 내 이름이 짝 기록에', '등급 색 전구 하나와 내 이름'],
        ['하루', '그날의 고장(매일 아침 전광판)', '도움 요청에 응해 준 횟수', '줄이 다 켜지면 곤돌라'],
        ['레벨이 오르면', '상위 고장이 열림 · 탈것 · 칭호', 'Lv.' + r.helperLevel + '부터 도우미', '내가 탈것으로 섬을 다님'],
        ['이달 (매달 1일)', '이름 새긴 기념물 “관람차 미니어처 · 2026년 11월 · 지안이 켠 3번 줄”, 내 방 선반에', '순위별 이름표(상위 10% 금빛, 30% 은빛, 참여 전원 기념물) · 빛 조각 광장 쇼', '다음 달에도 그대로인 외관과 전구 빛']
      ], 'is-rewards') +
      '<h3 class="ans-h3">셀 흐름: 새로 얻는 곳과 새로 쓰는 곳</h3>' +
      '<div class="ans-ledger">' +
        '<div class="ans-ledger__col"><p class="ans-ledger__h">얻기</p>' +
          '<p class="ans-ledger__row"><span class="pg-num">+' + r.cellsPerPlay + '</span><span>고칠 때마다, 하루 ' + r.playsCap + '번까지</span></p>' +
          '<p class="ans-ledger__row is-sum"><span class="pg-num">' + (r.cellsPerPlay * r.playsCap) + '</span><span>하루 최대. 그 뒤엔 셀 없이 빛 조각 · 능력치만(도와주면 상대가 셀을 받음)</span></p>' +
        '</div>' +
        '<div class="ans-ledger__col"><p class="ans-ledger__h">쓰기 ' + ours() + '</p>' +
          '<p class="ans-ledger__row"><span class="pg-num">50</span><span>꼭대기 사진 인화(2단계부터, 마이룸 액자)</span></p>' +
          '<p class="ans-ledger__row"><span class="pg-num">200</span><span>‘도로랜드 창문’ 가구(마이룸 창밖에 섬의 실제 불빛)</span></p>' +
          '<p class="ans-ledger__row"><span class="pg-num">상점</span><span>지금 있는 가구 · 스킨</span></p>' +
        '</div>' +
      '</div>' +
      '<p><b>셀로 진행을 사지 못합니다.</b> 전구는 고쳐야만 켜지고, 전구 색은 등급으로만 오릅니다. 빛 조각은 광장 쇼에 쓰면 없어집니다(<button type="button" class="pg-link" data-goto="money">재화 흐름</button>).</p>' +
      '<p class="ans-cut"><span class="ans-cut__k">버린 것</span><s>뽑기</s><s>연속 출석 손실</s><s>먼저 온 사람만 보상</s><s>셀로 진행 사기</s><s>배신자 역할</s></p>' +
      '<p><b>과몰입과 안전.</b> 셀은 하루 ' + r.playsCap + '번까지이고, 30분이 지나면 ‘오늘 켠 불’ 요약과 함께 쉬기를 안내합니다. 채팅은 마이룸 규칙 그대로에 전화번호, 아이디, 주소를 가립니다. 비슷한 나이끼리 채널을 묶고 신고할 수 있습니다.</p>' +
      seeRow([see('칭호북·랭킹·인벤토리 (마이룸에서 T·R·I)', { to: 'room' })])
    ));

    /* ④ 강의 연결 */
    h.push(sec('q4b', ask('④', '설계 · 강의 연결', Q.q4b, WHO),
      '<h2 id="pg-q4b-h">뺍니다. 게임 중에 강의는 뜨지 않고, 수업 진도와도 묶지 않습니다</h2>' +
      '<p>고장은 센서 · LED · 부저 같은 부품과 블록으로 짜지만, 수업 레벨이나 진도에 묶지 않습니다. 코드 쪽은 글자 코드가 아니라 엔트리 모양 블록이고, 블록 안의 값만 고릅니다. 막히면 짝, 힌트, 네이티가 돕습니다. 네이티는 말하지 않고 색으로만 반응합니다. 시험에 떨어져도 깎이는 것 없이 시도 횟수만 오르고, 확인 신호 줄(코드, 연결, 부품, 출력)에서 어디서 멈췄는지, 시험 상황(낮·해 질 녘·밤처럼)마다 무엇이 틀렸는지 보입니다.</p>' +
      '<h3 class="ans-h3">완성본에서 직접 풀 수 있는 고장 3개</h3>' +
      table(['고장', '두 자리 분야', '회로 자리', '코드 자리'], [
        ['관람차 곤돌라 조명 ★2', seatFields('wheel-3-10', ['M', 'C'], r), 'LED가 거꾸로', '조건이 거꾸로(>) · 기준 값'],
        ['롤러코스터 2번 신호등 ★1', seatFields('coaster-2', ['M', 'C'], r) + ' · 혼자 연습', '센서가 하늘을 봄', '고칠 것 없음(첫 고장 안내)'],
        ['하모니아 첫 소절 ★3', seatFields('harmonia-1', ['M', 'C'], r), 'Trig·Echo 선이 바뀜 · 부저 거꾸로', '만약 블록의 구간 순서와 값']
      ], 'is-faults') +
      '<p class="ans-legend">★1 한쪽에 하나(연습, 혼자도 풂) · ★2 양쪽에 하나씩, 두 자리 필수 · ★3 양쪽에 하나씩 + 값 맞추기 · ★이 높으면 그 자리 분야 레벨이 있어야 앉습니다</p>' +
      '<p><b>배선을 몰라도.</b> 힌트 3단계를 다 보면 B로라도 끝까지 고칩니다(<button type="button" class="pg-link" data-goto="c4">위 ④</button>). 처음 만든 아두이노 글자 코드 고장 셋은 ‘공작소 도전’(★3 심화)으로 남겼습니다.</p>' +
      seeRow([see('하모니아 첫 소절 고치기', { to: 'island', focus: 'harmonia' })])
    ));

    /* 지표 */
    h.push(sec('metrics', ask('지표', '검증', '지표(재접속·체류 시간·셀 사용)를 정하고 검증', '평가 기준 ‘체계성’'),
      '<h2 id="pg-metrics-h">다시 오는지, 끝까지 하는지, 셀과 빛 조각이 도는지 잽니다</h2>' +
      table(['지표', '정의', '목표 (가설)'], [
        ['수업 없는 날 접속', '주 1회 수업 외 접속일', '주 2일 이상인 아이 40%'],
        ['끝까지 고친 비율', '시작한 고장 중 끝낸 비율 (B 포함)', '85%'],
        ['S 비율', '끝낸 고장 중 힌트 없이 고친 비율', '★마다 30% 안팎 (너무 높으면 어렵게)'],
        ['짝 만남', '도움 요청 · 랜덤 매칭 뒤 30초 안에 짝이 생긴 비율', '60% (모자라면 이어 하기)'],
        ['재화 순환', '이번 주 얻은 것 중 쓴 비율', '셀 50% · 빛 조각 60%'],
        ['체류', '하루 접속 시간', '10~20분 (넘기면 과몰입 안내)']
      ], 'is-metrics') +
      '<p>검증은 세 걸음입니다. 체험판 학생 계정 2개로 둘이 고치기를 시연하고, 반 하나(5~10명)로 2주 시범을 한 뒤, 위 지표를 잽니다. 운영자 화면의 통계가 같은 지표를 보여 줍니다(예시 데이터).</p>' +
      '<div class="ans-see"><button type="button" class="pg-btn" data-nav="' + navAttr({ to: 'operator', section: 'stats' }) + '">운영자 화면에서 통계 보기</button></div>'
    ));

    /* 끝 */
    h.push(
      '<footer class="ans-foot">' +
        '<h2 class="ans-foot__h">완성본 안내</h2>' +
        '<p>가상 친구 6명(민서, 하준, 서윤, 도윤, 예린, 지호)은 컴퓨터가 움직입니다. 실제 서비스에서는 진짜 아이들입니다. 화면 속 숫자는 예시입니다.</p>' +
        '<p>오른쪽 아래 시연 도구로 시간을 넘길 수 있습니다.</p>' +
        '<div class="ans-see">' +
          '<button type="button" class="pg-btn" data-nav="' + navAttr({ to: 'dashboard' }) + '">대시보드부터 직접 해 보기</button>' +
          '<button type="button" class="pg-btn is-quiet" data-goto="flow">최종 흐름 다시 보기</button>' +
          '<button type="button" class="pg-btn is-quiet" data-tab="operator">운영자 화면 보기</button>' +
        '</div>' +
      '</footer>'
    );

    return '<div class="pg-scroll" data-scroll tabindex="-1"><article class="ans-sheet" aria-labelledby="pg-top-h">' + h.join('') + '</article></div>';
  }

  // 고장 파일의 두 자리 분야(fields: {circuit, code})를 이름으로. 없으면 fb.
  function seatFields(id, fb, r) {
    var f = DL.FAULTS && DL.FAULTS[id];
    var ids = f && f.fields && typeof f.fields === 'object' ? [f.fields.circuit, f.fields.code].filter(Boolean) : fb;
    if (!ids.length) ids = fb;
    var names = ids.map(function (k) {
      var hit = r.fields.filter(function (x) { return x.id === k; })[0];
      return hit ? hit.name : k;
    });
    return esc(names.join(' + '));
  }

  /* ── 10월 19일 질문 다섯 개 + 확인받을 것 ── */
  function newAnswers(h, r) {
    var sl = r.starLevel || {};

    /* ① 섬 컨셉 */
    h.push(sec('c1', ask('①', '세계관 · 섬 컨셉', Q2.c1, WHO2),
      '<h2 id="pg-c1-h">섬은 보내 주신 지도와 같게, 섬에서 하는 일은 캠프와 다르게 합니다</h2>' +
      '<p>챕터5 페이지의 섬 지도를 보고 장소 이름과 자리를 맞췄습니다. 관람차는 섬에서 가장 높은 언덕, 하모니아는 중앙 광장, 그 둘레에 분수 광장과 홀로그램 고목이 있습니다. 시안의 장소 이름이 지도와 어긋나지 않는지 자동으로 검사합니다(어긋남 0). 섬 전체 지도(M 키)에서 곳곳의 오늘 고장을 한눈에 봅니다.</p>' +
      table(['', '겨울 챕터5', '가상의 섬 (저희)'], [
        ['언제', '겨울 며칠', '1년 내내, 수업 없는 날'],
        ['어디서', '캠퍼스 · 오프라인', '도로버스 마이룸 · 온라인'],
        ['하는 일', '사물을 스캔해 기록 되살리기', '회로와 블록으로 고장 고치기'],
        ['인원', '조', '둘'],
        ['이야기', '섬의 큰 사건', '평소의 정비']
      ], 'is-pairs') +
      '<p>캠프에서 쓰는 장치(스캔, 기록 되살리기, 조 활동)와 이야기의 큰 사건은 쓰지 않습니다. 겨울 캠프에 온 아이에게는 그 섬에 계속 머무는 곳, 캠프 전 아이에게는 섬에 먼저 익숙해지는 곳이 되게 하려는 것입니다.</p>' +
      '<p><b>합칠 준비.</b> 지금 3D 섬은 임시입니다. 장소를 카드 한 장(이름 · 자리 · 놓인 기계)으로 관리하게 바꿔 두어, 챕터5 섬 3D를 받으면 그 위에 고장 수리 화면과 전구만 다시 붙이면 됩니다. 공개 전인 장소는 꺼 둡니다.</p>' +
      seeRow([see('가상의 섬 광장', { to: 'island', focus: 'sign' })])
    ));

    /* ② 매칭 · 음성 */
    h.push(sec('c2', ask('②', '설계 · 매칭과 음성', Q2.c2, WHO2),
      '<h2 id="pg-c2-h">네. 짝은 중앙 광장 인포메이션에서 만납니다. 음성은 처음 만난 아이끼리는 켜지 않습니다</h2>' +
      '<p>열린 섬에서 아이들이 흩어지지 않게, 짝을 만나는 곳을 섬 한가운데 한 곳으로 모았습니다. 섬 지도에서도 바로 갈 수 있습니다.</p>' +
      '<ol class="ans-path is-4" aria-label="짝을 만나는 길">' +
        '<li><b>인포메이션 데스크</b><span>중앙 광장 하모니아 앞. 말을 걸면 짝 찾기 창이 열립니다</span></li>' +
        '<li><b>친구 초대</b><span>같은 반 · 친구를 불러 바로 같이 고칩니다</span></li>' +
        '<li><b>랜덤 매칭</b><span>같은 고장을 기다리는 아이와 자동으로 묶습니다</span></li>' +
        '<li><b>도움 요청</b><span>막힌 아이들의 목록. 누르면 그 자리로 갑니다</span></li>' +
      '</ol>' +
      '<p><b>도우미.</b> 내 자리 분야 레벨이 ' + r.helperLevel + ' 이상이고 짝이 그보다 낮으면, 그 고장에서 나는 도우미가 됩니다. 도와준 횟수로 칭호를 받습니다. 수업 진도가 아니라 섬에서 쌓은 레벨로만 정합니다.</p>' +
      '<p><b>진짜로 둘이 접속합니다.</b> 시안 뒤에 도로버스와 같은 스택(Node · Express · Socket.IO · PostgreSQL)으로 서버를 붙였습니다. 서로 다른 화면 둘이 같은 고장을 고치면 셋째 화면에도 전구가 켜지고, 30명이 한 채널에 있어도 알림이 0.05초 안에 갑니다(부하 시험). 판정은 서버가 해서 화면을 조작해 불을 켤 수 없습니다. 지금 보시는 링크는 서버 없이 열리는 시안이라 가상 친구가 짝이 됩니다.</p>' +
      '<h3 class="ans-h3">음성</h3>' +
      table(['사이', '소통하는 법'], [
        ['처음 만난 아이', '가리키기 · 빠른 말 · 채팅(전화번호 · 아이디 모양은 가림) · 신고. 음성 없음'],
        ['친구로 맺은 사이 + 보호자 동의', '2차로 음성을 켤 수 있게(도로버스의 화상 스택으로)']
      ], 'is-pairs') +
      '<p>도로버스 아이들은 11~15세입니다. 큰 게임들도 13세 미만은 음성을 막거나 보호자 동의 뒤에만 켭니다. 그래서 고장을 음성 없이도 풀리게 짜는 쪽을 먼저 택했습니다. 고장은 회로 쪽과 블록 쪽에 하나씩 숨어 있어서 가리키기와 짧은 말만으로도 맞출 수 있습니다.</p>' +
      seeRow([see('광장 인포메이션', { to: 'island', focus: 'harmonia' }), see('민서의 도움 요청', { to: 'island', focus: 'wheel' })])
    ));

    /* ③ 업그레이드 극대화 */
    h.push(sec('c3', ask('③', '설계 · 업그레이드', Q2.c3, WHO2),
      '<h2 id="pg-c3-h">관람차 하나만이 아닙니다. 섬의 빛, 나의 능력치, 모두의 쇼, 세 갈래로 오릅니다</h2>' +
      '<p>중간발표에서 “가을 내내 관람차만 고치나”라는 질문을 받았습니다. 이제 섬 전체 지도에 곳곳의 고장이 매일 바뀌어 뜨고, 오르는 것이 세 갈래로 나뉩니다. 단계가 차면 셀이 아니라 <b>새로 할 수 있는 것</b>이 생깁니다.</p>' +
      table(['갈래', '어떻게 오르나', '무엇이 열리나'], [
        ['섬', '고칠 때마다 전구가 등급 색으로 켜집니다(흰 · 파 · 금). 남이 켠 전구도 더 높은 등급으로 다시 고쳐 색을 올립니다', '기계마다 세 단계(불 → 움직임 → 잇기). 관람차 3단계는 사파리 길로 이어지듯 옆 곳과 이어집니다'],
        ['나', '맡은 자리 분야 능력치가 오릅니다. 등급이 높을수록 더 많이', '상위 고장(★2 Lv.' + (sl[2] || 2) + ' · ★3 Lv.' + (sl[3] || 4) + ' · ★4 Lv.' + (sl[4] || 6) + '), 탈것, 칭호, 도우미'],
        ['모두', '고칠 때마다 빛 조각을 모읍니다', '광장 쇼. 모두의 하늘에 불꽃이 오르고 채팅 · 전광판에 이름이 뜹니다. 쓰면 없어져 또 모읍니다']
      ], 'is-pairs') +
      '<h3 class="ans-h3">나에게 남는 것</h3>' +
      '<ul class="ans-keep">' +
        '<li><b>능력치 네 칸</b><span>메이킹 · 컴퓨팅 · AI · 디지털. 매달 처음으로 돌아가지 않습니다</span></li>' +
        '<li><b>이름 새긴 전구</b><span>내가 켠 전구가 등급 색으로 마이룸 ‘도로랜드 창문’ 밖에 보입니다</span></li>' +
        '<li><b>탈것</b><span>레벨 보상. 섬을 더 빨리 다닙니다</span></li>' +
        '<li><b>칭호</b><span>한 일로만 부릅니다. 도우미, 이어 달리기, 첫 금빛을 켠 사람</span></li>' +
        '<li><b>이달 기념물</b><span>그달 순위와 상관없이 참여한 아이 모두에게</span></li>' +
      '</ul>' +
      '<p>셀은 그대로입니다. 한 번 고치면 ' + r.cellsPerPlay + '셀, 하루 ' + r.playsCap + '번까지, 셀로 진행을 사지 못합니다.</p>' +
      '<div class="ans-see"><button type="button" class="pg-btn is-quiet" data-goto="fields">능력치 네 칸 보기</button>' +
        see('관람차 단계', { to: 'island', focus: 'wheel' }) + see('잠긴 사파리 문', { to: 'island', focus: 'safari' }) + '</div>'
    ));

    /* ④ 처음 배우는 아이 */
    h.push(sec('c4', ask('④', '설계 · 처음 배우는 아이', Q2.c4, WHO2),
      '<h2 id="pg-c4-h">배선을 몰라도 끝까지 갑니다. 첫 고장 안내, 힌트 3단계, 그리고 B</h2>' +
      '<ol class="ans-lines">' +
        '<li><b>첫 고장은 안내가 붙은 ★1.</b> 혼자 하는 연습입니다. 화면이 다음에 할 일을 차례로 짚어 주고, 끝나면 첫 전구가 켜집니다.</li>' +
        '<li><b>힌트 3단계.</b> 어디를 볼지 → 무엇이 틀렸는지 → 답에 가까운 힌트. 누를 때마다 “지금 등급 S → A”가 바로 보여 스스로 고릅니다.</li>' +
        '<li><b>다 봐도 B로 끝까지.</b> 힌트를 다 열어도 고치면 전구가 흰빛으로 켜지고 셀 · 빛 조각 · 능력치를 받습니다. 깎이는 것은 없습니다.</li>' +
        '<li><b>도우미와 짝.</b> 레벨 ' + r.helperLevel + ' 이상인 아이가 짝이 되면 도우미로 함께 짚어 줍니다(②).</li>' +
        '<li><b>네이티 색.</b> 가까워지면 초록, 다른 곳을 보면 노랑. 말 없이 방향만 알려 줍니다.</li>' +
      '</ol>' +
      '<p>게임은 수업 진도를 모릅니다. 그래서 수업을 들었든 안 들었든 모두 ★1에서 똑같이 시작하고, 앞서가는 아이는 힌트 없이 S를 노립니다.</p>' +
      seeRow([see('★1 롤러코스터 신호등', { to: 'island', focus: 'coaster' }), see('★2 관람차 조명', { to: 'island', focus: 'wheel' })])
    ));

    /* ⑤ 2년 과정 */
    h.push(sec('c5', ask('⑤', '설계 · 과정과 시즌', Q2.c5, WHO2),
      '<h2 id="pg-c5-h">게임은 2년 과정과 따로 돕니다. 시즌은 달력대로, 매달 1일입니다</h2>' +
      '<p>보내 주신 운영표를 보고 처음엔 수업 레벨과 시즌을 맞추려 했지만, 3차 답의 말씀대로 완전히 뗐습니다. 아이마다 진도가 달라도 섬은 모두 같은 달력으로 돕니다.</p>' +
      table(['매달 1일에', '무엇'], [
        ['처음으로', '이달 순위 · 이달 기록'],
        ['그대로', '전구 빛 · 능력치 레벨 · 탈것 · 칭호 · 기계 단계']
      ], 'is-pairs') +
      '<p><b>왜 한 달인가.</b> 끝이 보이는 길이라 이달 안에 금빛을 노릴 이유가 생기고, 다음 달엔 모두 같은 줄에서 다시 겨룹니다. 시즌 이름도 “2026년 11월 시즌”처럼 달로 부릅니다.</p>' +
      '<p><b>오래 할수록 쌓이는 것.</b> 능력치 네 칸과 내가 켠 전구 빛입니다. 오래 한 아이는 레벨이 높아 상위 고장과 도우미 자리가 열립니다. 학년이 아니라 섬에서 쌓은 레벨로 정합니다.</p>' +
      '<div class="ans-see"><button type="button" class="pg-btn is-quiet" data-goto="flow">최종 흐름 다시 보기</button></div>'
    ));

    /* 확인받을 것 */
    h.push(sec('confirm', ask('확인', '회사에 여쭐 것', null, null),
      '<h2 id="pg-confirm-h">이번에 확인받고 싶은 것</h2>' +
      '<ol class="ans-confirm">' +
        '<li>챕터5 섬이 완성되면 저희 ‘함께 고치기’를 그 섬 위에 얹어도 될까요? 섬 일부(관람차 · 하모니아 · 롤러코스터 · 분수 광장)를 3D 파일로 받을 수 있을지, 움직이는 기계는 따로 떼어 받을 수 있을지 여쭙습니다.</li>' +
        '<li>캠프와 겹치지 않게 ‘평소의 정비’로 가려 합니다. 피해야 할 장소나 장치가 있을까요?</li>' +
        '<li>탈것과 칭호의 이름 · 모양을 세계관에 맞춰 함께 정해 주실 수 있을지 여쭙습니다. 펫은 도로버스에 있는 것을 그대로 쓰려 합니다.</li>' +
        '<li>시즌을 “2026년 11월 시즌”처럼 달로 불러도 될지, 회사 이벤트 달력과 맞출 것이 있는지 여쭙습니다.</li>' +
        '<li>나이 차가 큰 아이들이 같은 공간에 섞여도 될까요? 차이가 크면 비슷한 나이끼리 채널을 나누려 합니다.</li>' +
      '</ol>'
    ));
  }

  function idx(id, n, q, a) {
    return '<li><button type="button" class="ans-index__row" data-goto="' + id + '">' +
      '<span class="ans-index__n">' + n + '</span>' +
      '<span class="ans-index__q">' + q + '</span>' +
      '<span class="ans-index__a">' + a + '</span></button></li>';
  }

  /* ═════════════════════════ 2. 운영자 화면 — 고장 공방 ═════════════════════════ */

  var VIEWS = [
    { id: 'ai', label: 'AI로 고장 만들기' },
    { id: 'faults', label: '오늘·내일 고장' },
    { id: 'templates', label: '고장 틀' },
    { id: 'stats', label: '통계' },
    { id: 'rewards', label: '보상 설정' }
  ];
  var VIEW_ALIAS = { tomorrow: 'faults', today: 'faults', template: 'templates', reward: 'rewards', make: 'ai' };
  function normView(v) { v = VIEW_ALIAS[v] || v; return VIEWS.some(function (x) { return x.id === v; }) ? v : 'ai'; }
  var opView = 'ai';

  /* ── 미리 만들어 둔 AI 초안 (관람차 · 1단계 · 조도센서 · ★2) ──
     실제 생성은 고장공방(파이썬, AI+X 기말): run.py --kit mood --star 2. 판정은 화면·서버와 같은 엔진(tools/judge.mjs).
     자동 검사 '한 사람만으로는 못 푼다' = 한쪽 담당이 자기 쪽만 다 고쳤을 때 가상 시험 4칸(코드 → 연결 → 부품 → 출력) 중
     앞에서부터 몇 칸까지 초록이 되는가. 4칸 다 가면 혼자 풀리는 고장이라 ★2로 못 올린다.
     아래 '회로만 3/4칸 · 코드만 3/4칸'은 judge.mjs 로 잰 값이다 (10/19). */
  var EXAMPLE = { machine: 'wheel', stage: 1, star: 2 };
  var DRAFTS = [
    {
      title: '관람차 4번 줄 조명이 낮에만 켜져요',
      cause: '곤돌라를 닦다가 선을 다시 꽂으면서 잘못 연결된 곳이 생겼어요.',
      circuit: 'LED가 거꾸로 꽂혀 있어요(긴 다리가 오른쪽).',
      code: '만약 [A0 빛 값] > 50 이라면\n  D5 LED 켜기\n아니면\n  D5 LED 끄기',
      codeNote: '비교가 거꾸로라 밝을 때 켜지려고 해요.',
      answer: 'LED를 바로 꽂고, 비교를 < 로 (빛 값이 50보다 작으면 켜기)',
      native: 'LED 다리를 오래 보면 초록, 거꾸로인 채 시험하려 하면 노랑, 다 맞으면 흰색',
      sim: 'LED 바로 + < 50이면 4칸 모두 통과 · 낮 꺼짐 · 해 질 녘 켜짐 · 밤 켜짐',
      solo: '회로만 고치면 3/4칸, 코드만 고치면 3/4칸',
      level: '양쪽에 하나씩. 고른 난이도와 같음'
    },
    {
      title: '관람차 5번 줄 조명이 밤에 깜빡여요',
      cause: '바닷바람에 곤돌라 조명 선이 헐거워져 다시 꽂다가, 센서가 돌아갔어요.',
      circuit: '조도센서가 LED 쪽을 보고 있어요. 켜지면 제 불빛을 보고 다시 꺼져요.',
      code: '만약 [A0 빛 값] < 90 이라면\n  D5 LED 켜기\n아니면\n  D5 LED 끄기',
      codeNote: '기준 90이 너무 커서 낮(빛 80)에도 켜져요.',
      answer: '센서를 하늘 쪽으로 돌리고, 기준을 50으로',
      native: '센서 쪽을 보면 초록, 기준 90인 채 시험하면 노랑, 다 맞으면 흰색',
      sim: '센서 하늘 + 기준 50이면 4칸 모두 통과',
      solo: '회로만 고치면 3/4칸, 코드만 고치면 3/4칸',
      level: '양쪽에 하나씩. 고른 난이도와 같음'
    },
    {
      title: '관람차 11번 줄 조명이 해 질 녘엔 안 켜져요',
      cause: '폭풍이 지나간 뒤 조명 선이 헐거워진 곳이 있어요.',
      causeFix: '바닷바람에 흔들려 조명 선이 헐거워진 곳이 있어요.',
      circuit: 'LED가 거꾸로 꽂혀 있어요.',
      code: '만약 [A0 빛 값] < 20 이라면\n  D5 LED 켜기\n아니면\n  D5 LED 끄기',
      codeNote: '기준 20이 너무 작아 해 질 녘(빛 30)엔 안 켜져요.',
      answer: 'LED를 바로 꽂고, 기준을 50으로',
      native: 'LED 쪽을 보면 초록, 기준 20인 채 시험하면 노랑, 다 맞으면 흰색',
      sim: 'LED 바로 + 기준 50이면 4칸 모두 통과',
      solo: '회로만 고치면 3/4칸, 코드만 고치면 3/4칸',
      level: '양쪽에 하나씩. 고른 난이도와 같음'
    }
  ];
  var FIELDS = ['title', 'cause', 'circuit', 'code', 'codeNote', 'answer', 'native'];
  var CHECK_NAMES = ['정답이 있다', '한 사람만으로는 못 푼다', '이야기 선 통과', '난이도 추정 ★2'];

  var ai = { phase: 'idle', sel: { machine: 'wheel', stage: 1, star: 2 }, drafts: [], note: '', run: 0 };

  function newDraft(src, i) {
    var out = {};
    FIELDS.forEach(function (f) { out[f] = ''; });
    return { i: i, src: src, out: out, checks: ['wait', 'wait', 'wait', 'wait'], hits: [], shown: false,
      uploaded: false, discarded: false, fixed: false, fixing: false };
  }
  function draftText(d) { return FIELDS.map(function (f) { return d.out[f]; }).join(' '); }

  /* ── 내일 고장 · 고장 틀 · 보상 (이 화면 안에서만 바뀐다) ── */
  var tomorrow = [
    { id: 't1', title: '롤러코스터 5번 신호등', machine: 'coaster', stage: 1, star: 1, source: '틀에서 찍음', cause: '헐거워진 선' },
    { id: 't2', title: '하모니아 2번째 소절', machine: 'harmonia', stage: 1, star: 3, source: '틀에서 찍음', cause: '잘못 연결된 곳' },
    { id: 't3', title: '관람차 12번 줄 곤돌라 조명', machine: 'wheel', stage: 1, star: 2, source: '틀에서 찍음', cause: '바닷바람에 선 하나가 헐거워져 다시 꽂다가 잘못 연결된 곳' }
  ];
  var editing = null; // 수정 중인 내일 고장 id
  var tomorrowN = 3;

  // 고장 틀 = 부품 묶음 (고장공방 run.py --kit 과 같은 재료, 수업 레벨과 묶지 않음). 변형은 틀린 값 조합 × 선 자리
  function combos(lists, fmt) {
    var out = [[]];
    lists.forEach(function (l) { var next = []; out.forEach(function (o) { l.forEach(function (v) { next.push(o.concat([v])); }); }); out = next; });
    return out.map(fmt);
  }
  var TEMPLATES = [
    { id: 'wheel-1', machine: 'wheel', stage: 1, star: 2, concept: CONCEPT.wheel[0],
      circuit: 'LED 거꾸로 · 센서가 LED 쪽을 봄 (둘 중 하나)', code: '비교가 거꾸로(>) · 기준 값이 너무 큼(90) · 너무 작음(20) (셋 중 하나)',
      cause: '바닷바람에 선이 헐거워짐 · 다시 꽂다가 잘못 연결된 곳',
      vars: '회로 2가지 × 블록 3가지 × LED 핀 D3·D5·D6',
      variants: function () {
        return combos([['LED 거꾸로', '센서가 LED를 봄'], ['비교 >', '기준 90', '기준 20'], ['D3', 'D5', 'D6']], function (c) {
          return { chip: c.join(' · '), title: '관람차 곤돌라 조명 (' + c[0] + ', ' + c[1] + ')' };
        });
      } },
    { id: 'coaster-1', machine: 'coaster', stage: 1, star: 1, concept: CONCEPT.coaster[0],
      circuit: '적외선 센서가 하늘을 봄', code: '없음 (혼자 푸는 연습)',
      cause: '바닷바람에 흔들려 센서가 돌아감',
      vars: '센서 선 D2·D4 × 신호등 1~8번',
      variants: function () {
        return combos([['D2', 'D4'], [1, 2, 3, 4, 5, 6, 7, 8]], function (c) { return { chip: c[1] + '번 신호등 · ' + c[0], title: '롤러코스터 ' + c[1] + '번 신호등' }; });
      } },
    { id: 'harmonia-1', machine: 'harmonia', stage: 1, star: 3, concept: CONCEPT.harmonia[0],
      circuit: 'Trig·Echo 선이 바뀜 · 부저 거꾸로', code: '만약 블록의 구간 순서·값 (20·10 · 10·30 · 20·30)',
      cause: '잘못 연결된 곳',
      vars: '회로 2가지 × 구간 3가지 × 부저 핀 D3·D5·D6',
      variants: function () {
        return combos([['Trig·Echo 바뀜', '부저 거꾸로'], ['20·10', '10·30', '20·30'], ['D3', 'D5', 'D6']], function (c) {
          return { chip: c.join(' · '), title: '하모니아 소절 (' + c[0] + ', 구간 ' + c[1] + ')' };
        });
      } }
  ];
  var tplSel = { machine: 'wheel', stage: 1 };
  var tplStamp = {}; // 틀 id → 다음에 찍을 변형 번호
  var tplMsg = '';

  var REWARD_DEF = { cellPerPlay: 30, playsPerDay: 3, star1: 10, star2: 20, star3: 30, weekly: 80, factor: 1.5, costColor: 30, costPhoto: 50, costWindow: 200 };
  var reward = Object.assign({}, REWARD_DEF);
  var rewardMsg = '';

  function machineOf(m) { return MACHINE[m] || m; }

  /* ── 운영자 화면 틀 ── */
  function operatorHTML() {
    return '<div class="op">' +
      '<nav class="op-nav" aria-label="고장 공방 메뉴">' +
        '<p class="op-nav__title">고장 공방</p>' +
        '<ul class="op-nav__list">' + VIEWS.map(function (v) {
          var badge = v.id === 'faults' ? '<span class="op-nav__badge" data-badge>' + tomorrow.length + '</span>' : '';
          return '<li><button type="button" class="op-nav__item" data-view="' + v.id + '"' + (v.id === opView ? ' aria-current="page"' : '') + '><span>' + v.label + '</span>' + badge + '</button></li>';
        }).join('') + '</ul>' +
        '<p class="op-nav__foot">시연용 운영자 화면입니다. 바꾼 값은 이 화면에서만 반영됩니다.</p>' +
      '</nav>' +
      '<div class="op-main" data-scroll tabindex="-1"><div class="op-view" data-view-root>' + viewHTML(opView) + '</div></div>' +
    '</div>';
  }

  function viewHTML(v) {
    if (v === 'faults') return faultsHTML();
    if (v === 'templates') return templatesHTML();
    if (v === 'stats') return statsHTML();
    if (v === 'rewards') return rewardsHTML();
    return aiHTML();
  }

  function viewHead(title, desc, extra) {
    return '<header class="op-head"><h1 class="op-head__title">' + title + (extra || '') + '</h1>' +
      (desc ? '<p class="op-head__desc">' + desc + '</p>' : '') + '</header>';
  }

  /* ── AI로 고장 만들기 ── */
  function seg(name, options, cur) {
    return '<div class="op-seg" role="group" aria-label="' + name + '">' + options.map(function (o) {
      return '<button type="button" class="op-seg__b" data-act="pick" data-k="' + name + '" data-v="' + o[0] + '" aria-pressed="' + (String(o[0]) === String(cur)) + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }

  function aiStep() { return { idle: 0, stream: 1, check: 2, done: 3 }[ai.phase] || 0; }

  function aiHTML() {
    var s = ai.sel;
    var steps = ['고르기', '초안 3개', '자동 검사 4개', '내일 전광판에 올리기'];
    var cur = aiStep();
    var busy = ai.phase === 'stream' || ai.phase === 'check';
    var uploaded = ai.drafts.filter(function (d) { return d.uploaded; }).length;
    return viewHead('AI로 고장 만들기',
        '기계와 단계, 분야, 난이도를 고르면 생성형 AI가 고장 초안 3개를 씁니다. 자동 검사 4개를 모두 통과한 초안만 운영자가 승인해 다음 날 아침 전광판에 올립니다. 강사가 매번 손대지 않아도 매일 새 고장이 생깁니다.') +
      '<ol class="op-steps" aria-label="진행 단계">' + steps.map(function (t, i) {
        var st = i < cur ? 'is-done' : (i === cur ? 'is-now' : '');
        return '<li class="' + st + '"' + (i === cur ? ' aria-current="step"' : '') + '><span class="op-steps__n">' + (i + 1) + '</span>' + t + '</li>';
      }).join('') + '</ol>' +
      '<div class="op-make">' +
        '<div class="op-field"><span class="op-label">기계</span>' + seg('machine', [['wheel', '관람차'], ['coaster', '롤러코스터'], ['harmonia', '하모니아']], s.machine) + '</div>' +
        '<div class="op-field"><span class="op-label">단계</span>' + seg('stage', [[1, '1 불'], [2, '2 움직임'], [3, '3 잇기']], s.stage) + '</div>' +
        '<div class="op-field"><span class="op-label">분야 · 다루는 것</span><p class="op-concept">' + CONCEPT[s.machine][s.stage - 1] + '</p></div>' +
        '<div class="op-field"><span class="op-label">난이도</span>' + seg('star', [[1, '★1'], [2, '★2'], [3, '★3']], s.star) +
          '<p class="op-hint">' + STAR_HINT[s.star] + '</p></div>' +
        '<div class="op-make__go">' +
          '<button type="button" class="pg-btn" data-act="ai-go"' + (busy ? ' disabled' : '') + '>' + (ai.drafts.length ? '초안 다시 만들기' : '초안 만들기') + '</button>' +
          (busy ? '<button type="button" class="pg-btn is-quiet" data-act="ai-skip">바로 보기</button>' : '') +
        '</div>' +
      '</div>' +
      '<p class="op-ex">예시 결과입니다 · 실제 생성은 파이썬 고장 생성기(고장공방/)</p>' +
      '<p class="op-ex2">AI+X 기말(생성형 AI를 이용한 IC-PBL, 12월 2일)에서 이 생성기를 파이썬으로 구현합니다. 이 화면은 그 결과를 운영자가 받아 검사하고 올리는 자리입니다.</p>' +
      (ai.note ? '<p class="op-notice" role="status">' + ai.note + '</p>' : '') +
      (ai.drafts.length ?
        '<p class="op-checklegend"><b>자동 검사 4개</b> 정답이 있다(회로 시뮬레이션), 한 사람만으로는 못 푼다(한쪽 담당이 자기 쪽만 다 고쳤을 때 가상 시험 4칸 중 몇 칸까지 가나), 이야기 선 통과(금지어 0개), 난이도 추정. 넷 다 통과해야 올릴 수 있습니다.</p>' : '') +
      '<div class="op-drafts" aria-live="polite">' + ai.drafts.map(draftHTML).join('') +
        (ai.drafts.length && ai.drafts.every(function (d) { return d.discarded; }) ? '<p class="op-empty">초안을 모두 버렸습니다. 위에서 <b>초안 다시 만들기</b>를 누르면 새로 씁니다.</p>' : '') +
      '</div>' +
      (uploaded ? '<p class="op-after">올린 고장 ' + uploaded + '개가 내일(' + tomorrowLabel() + ') 아침 전광판에 뜹니다. <button type="button" class="pg-link" data-view="faults">오늘·내일 고장 보기</button></p>' : '');
  }

  function draftStatus(d) {
    if (d.uploaded) return ['is-up', '내일 전광판에 올림'];
    if (!d.shown || ai.phase === 'stream') return ['is-busy', '쓰는 중'];
    if (d.fixing) return ['is-busy', '고쳐 쓰는 중'];
    if (d.checks.indexOf('wait') >= 0 || d.checks.indexOf('run') >= 0) return ['is-busy', '검사 중'];
    var fails = d.checks.filter(function (c) { return c === 'fail'; }).length;
    return fails ? ['is-warn', '걸림 ' + fails + '개'] : ['is-ok', '올릴 수 있음'];
  }

  function draftHTML(d) {
    if (d.discarded) return '';
    var st = draftStatus(d);
    return '<article class="op-draft' + (d.shown ? ' is-on' : '') + '" data-draft="' + d.i + '" aria-label="초안 ' + (d.i + 1) + '">' +
      '<header class="op-draft__head">' +
        '<h2 class="op-draft__n">초안 ' + (d.i + 1) + '</h2>' +
        '<p class="op-chips"><span>' + machineOf(EXAMPLE.machine) + '</span><span>' + EXAMPLE.stage + '단계 ' + STAGE[EXAMPLE.stage] + '</span><span>' + CONCEPT.wheel[0] + '</span><span>★' + EXAMPLE.star + '</span></p>' +
        '<p class="op-status ' + st[0] + '" data-status>' + st[1] + '</p>' +
      '</header>' +
      '<div class="op-draft__body">' +
        '<div class="op-form">' +
          cell(d, '제목', 'title', 'is-wide is-title') +
          cell(d, '원인 문장', 'cause', 'is-wide') +
          cell(d, '회로 쪽', 'circuit') +
          '<div class="op-cell"><p class="op-cell__k">코드 쪽</p><pre class="op-code" data-f="code">' + esc(d.out.code) + '</pre><p class="op-cell__v is-note" data-f="codeNote">' + esc(d.out.codeNote) + '</p></div>' +
          cell(d, '정답', 'answer') +
          cell(d, '네이티 반응', 'native') +
        '</div>' +
        '<div class="op-side" data-side>' + sideHTML(d) + '</div>' +
      '</div>' +
    '</article>';
  }

  function cell(d, label, f, cls) {
    var v = d.out[f];
    var body = (f === 'cause' && d.hits.length && !d.fixing) ? markHits(v, d.hits) : esc(v);
    return '<div class="op-cell ' + (cls || '') + '"><p class="op-cell__k">' + label + '</p><p class="op-cell__v" data-f="' + f + '">' + body + '</p></div>';
  }

  function checkDetail(d, k) {
    var c = d.checks[k];
    if (c === 'wait') return '대기';
    if (c === 'run') return '검사 중';
    if (k === 0) return '회로 시뮬레이션: ' + d.src.sim;
    if (k === 1) return d.src.solo;
    if (k === 2) return c === 'pass' ? '금지어 0개' : hitsText(d.hits);
    return d.src.level;
  }

  function sideHTML(d) {
    var rows = CHECK_NAMES.map(function (name, k) {
      var c = d.checks[k];
      var word = { wait: '', run: '', pass: '통과', fail: '걸림' }[c];
      return '<li class="op-check is-' + c + '">' +
        '<span class="op-check__icon" aria-hidden="true"></span>' +
        '<span class="op-check__name">' + name + (word ? ' <em>' + word + '</em>' : '') + '</span>' +
        '<span class="op-check__d">' + esc(checkDetail(d, k)) + '</span></li>';
    }).join('');
    var act = '';
    var settled = d.shown && ai.phase !== 'stream' && d.checks.every(function (c) { return c === 'pass' || c === 'fail'; }) && !d.fixing;
    if (d.uploaded) {
      act = '<p class="op-done">내일 아침 전광판에 올렸습니다.</p>' +
        '<button type="button" class="pg-link" data-view="faults">오늘·내일 고장 보기</button>';
    } else if (settled) {
      var ok = d.checks.every(function (c) { return c === 'pass'; });
      act = '<button type="button" class="pg-btn" data-act="ai-up" data-i="' + d.i + '"' + (ok ? '' : ' disabled aria-disabled="true"') + '>내일 전광판에 올리기</button>' +
        (d.checks[2] === 'fail' ? '<button type="button" class="pg-btn is-quiet" data-act="ai-fix" data-i="' + d.i + '">원인 문장 고쳐 쓰기</button>' : '') +
        '<button type="button" class="pg-link is-muted" data-act="ai-drop" data-i="' + d.i + '">버리기</button>' +
        (ok ? '' : '<p class="op-why">걸린 검사가 있으면 올릴 수 없습니다.</p>');
    }
    return '<p class="op-side__h">자동 검사</p><ol class="op-checks">' + rows + '</ol><div class="op-actions">' + act + '</div>';
  }

  /* 초안이 글자처럼 흘러나온다. 사람이 읽는 속도보다 조금 빠르게. */
  function aiGo() {
    var s = ai.sel;
    ai.note = '';
    if (s.machine !== EXAMPLE.machine || +s.stage !== EXAMPLE.stage || +s.star !== EXAMPLE.star) {
      ai.note = '이 시연에는 ‘' + machineOf(EXAMPLE.machine) + ' · ' + EXAMPLE.stage + '단계 ' + STAGE[EXAMPLE.stage] + ' · ' + CONCEPT.wheel[0] + ' · ★' + EXAMPLE.star + '’ 예시만 들어 있어 그 조합으로 바꿔 보여 드립니다.';
      ai.sel = { machine: EXAMPLE.machine, stage: EXAMPLE.stage, star: EXAMPLE.star };
    }
    clearTimers();
    ai.run += 1;
    ai.phase = 'stream';
    ai.drafts = DRAFTS.map(newDraft);
    renderView();
    sound('click');
    if (reduced()) { aiFinish(); return; }
    var run = ai.run;
    var queue = [];
    ai.drafts.forEach(function (d) { FIELDS.forEach(function (f) { queue.push([d, f]); }); });
    var q = 0;
    function tick() {
      if (run !== ai.run || ai.phase !== 'stream') return;
      if (q >= queue.length) { startChecks(); return; }
      var d = queue[q][0], f = queue[q][1];
      if (!d.shown) {
        d.shown = true;
        var card = $('[data-draft="' + d.i + '"]');
        if (card) { card.classList.add('is-on'); }
      }
      var full = d.src[f];
      d.out[f] = full.slice(0, d.out[f].length + 4);
      paintField(d, f, true);
      if (d.out[f].length >= full.length) {
        paintField(d, f, false);
        q += 1;
        var nextNewDraft = q < queue.length && queue[q][0] !== d;
        later(tick, nextNewDraft ? 200 : 40);
      } else {
        later(tick, 18);
      }
    }
    later(tick, 260);
  }

  function paintField(d, f, caret) {
    var n = $('[data-draft="' + d.i + '"] [data-f="' + f + '"]');
    if (!n) return;
    n.textContent = d.out[f];
    if (caret) {
      var c = document.createElement('span');
      c.className = 'op-caret';
      c.setAttribute('aria-hidden', 'true');
      n.appendChild(c);
    }
  }
  function paintDraft(d) {
    var card = $('[data-draft="' + d.i + '"]');
    if (!card) return;
    var side = $('[data-side]', card);
    if (side) side.innerHTML = sideHTML(d);
    var st = draftStatus(d);
    var sn = $('[data-status]', card);
    if (sn) { sn.className = 'op-status ' + st[0]; sn.textContent = st[1]; }
    var cause = $('[data-f="cause"]', card);
    if (cause && !d.fixing) cause.innerHTML = d.hits.length ? markHits(d.out.cause, d.hits) : esc(d.out.cause);
  }

  function checkResult(d, k) {
    if (k === 2) {
      d.hits = storyHits(draftText(d));
      return d.hits.length ? 'fail' : 'pass';
    }
    return 'pass';
  }

  function startChecks() {
    ai.phase = 'check';
    refreshAIChrome();
    var run = ai.run;
    ai.drafts.forEach(function (d, di) {
      [0, 1, 2, 3].forEach(function (k) {
        later(function () {
          if (run !== ai.run) return;
          d.checks[k] = 'run';
          paintDraft(d);
        }, 200 + di * 140 + k * 460);
        later(function () {
          if (run !== ai.run) return;
          d.checks[k] = checkResult(d, k);
          if (d.checks[k] === 'fail') sound('fail');
          paintDraft(d);
          if (di === ai.drafts.length - 1 && k === 3) { ai.phase = 'done'; refreshAIChrome(); }
        }, 200 + di * 140 + k * 460 + 340);
      });
    });
  }

  function aiFinish() {
    var fixing = ai.drafts.some(function (d) { return d.fixing; });
    if (ai.phase !== 'stream' && ai.phase !== 'check' && !fixing) return;
    clearTimers();
    ai.drafts.forEach(function (d) {
      d.shown = true;
      FIELDS.forEach(function (f) { d.out[f] = d.src[f]; });
      if (d.fixed) d.out.cause = d.src.causeFix;
      d.fixing = false;
      d.checks = [0, 1, 2, 3].map(function (k) { return checkResult(d, k); });
    });
    ai.phase = 'done';
    if (current === 'operator' && opView === 'ai') renderView();
  }

  // 단계 표시줄·버튼처럼 흐름에 따라 바뀌는 부분만 다시 그린다(초안 글자는 그대로)
  function refreshAIChrome() {
    if (current !== 'operator' || opView !== 'ai') return;
    var vr = $('[data-view-root]');
    if (!vr) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = aiHTML();
    ['.op-steps', '.op-make__go'].forEach(function (sel) {
      var a = $(sel, vr), b = tmp.querySelector(sel);
      if (a && b) a.replaceWith(b);
    });
    ai.drafts.forEach(paintDraft);
  }

  function aiFix(i) {
    var d = ai.drafts[i];
    if (!d || d.fixing || !d.src.causeFix) return;
    d.fixing = true;
    d.fixed = true;
    d.hits = [];
    d.checks[2] = 'wait';
    paintDraft(d);
    var full = d.src.causeFix;
    d.out.cause = '';
    var run = ai.run;
    var step = reduced() ? full.length : 3;
    function tick() {
      if (run !== ai.run) return;
      d.out.cause = full.slice(0, d.out.cause.length + step);
      var done = d.out.cause.length >= full.length;
      paintField(d, 'cause', !done);
      if (!done) { later(tick, 26); return; }
      d.fixing = false;
      d.checks[2] = 'run';
      paintDraft(d);
      later(function () {
        if (run !== ai.run) return;
        d.checks[2] = checkResult(d, 2);
        paintDraft(d);
      }, reduced() ? 0 : 420);
    }
    later(tick, 120);
  }

  function aiUpload(i) {
    var d = ai.drafts[i];
    if (!d || d.uploaded || d.checks.some(function (c) { return c !== 'pass'; })) return;
    d.uploaded = true;
    tomorrowN += 1;
    tomorrow.push({ id: 't' + tomorrowN, title: d.out.title, machine: EXAMPLE.machine, stage: EXAMPLE.stage, star: EXAMPLE.star, source: 'AI 초안 · 검사 4/4', cause: d.out.cause });
    sound('chime');
    paintDraft(d);
    updateBadge();
    var vr = $('[data-view-root]');
    var old = vr && $('.op-after', vr);
    var tmp = document.createElement('div');
    tmp.innerHTML = aiHTML();
    var fresh = tmp.querySelector('.op-after');
    if (old && fresh) old.replaceWith(fresh); else if (vr && fresh) vr.appendChild(fresh);
  }

  function aiDrop(i) {
    var d = ai.drafts[i];
    if (!d) return;
    d.discarded = true;
    renderView();
  }

  function updateBadge() {
    var b = $('[data-badge]');
    if (b) b.textContent = String(tomorrow.length);
  }

  /* ── 오늘·내일 고장 ── */
  function faultsHTML() {
    var today = get('faultsToday', []) || [];
    var todayRows = today.map(function (f) {
      var solved = f.status && f.status !== 'open';
      return '<tr><td data-label="고장"><b>' + esc(f.title) + '</b></td><td data-label="기계">' + esc(machineOf(f.machine)) + '</td>' +
        '<td data-label="난이도">' + stars(f.star) + '</td>' +
        '<td data-label="상태"><span class="op-pill ' + (solved ? 'is-ok' : '') + '">' + (solved ? '고침' : '열림') + '</span></td></tr>';
    }).join('');
    var tmRows = tomorrow.map(function (f) {
      if (editing === f.id) return '<tr class="is-editing"><td colspan="5">' + editorHTML(f) + '</td></tr>';
      return '<tr><td data-label="고장"><b>' + esc(f.title) + '</b><span class="op-sub">' + esc(f.cause) + '</span></td>' +
        '<td data-label="기계">' + esc(machineOf(f.machine)) + ' ' + f.stage + '단계</td>' +
        '<td data-label="난이도">' + stars(f.star) + '</td>' +
        '<td data-label="출처">' + esc(f.source) + '</td>' +
        '<td data-label="동작" class="op-rowact"><button type="button" class="pg-link" data-act="f-edit" data-id="' + f.id + '">수정</button>' +
        '<button type="button" class="pg-link is-muted" data-act="f-drop" data-id="' + f.id + '">내리기</button></td></tr>';
    }).join('');
    return viewHead('오늘·내일 고장', '매일 아침 기계마다 새 고장이 전광판에 뜹니다. 내일 목록은 틀에서 찍은 것과 AI 초안 중 검사를 통과한 것으로 채웁니다.') +
      '<h2 class="op-h2">오늘 <span>' + esc(get('dateLabel', '10월 19일 (월)')) + '</span></h2>' +
      '<div class="op-tablewrap"><table class="op-table"><thead><tr><th>고장</th><th>기계</th><th>난이도</th><th>상태</th></tr></thead><tbody>' +
        (todayRows || '<tr><td colspan="4">오늘의 고장이 없습니다.</td></tr>') + '</tbody></table></div>' +
      '<h2 class="op-h2">내일 <span>' + tomorrowLabel() + '</span></h2>' +
      '<div class="op-sign" aria-label="내일 아침 전광판 미리 보기"><span class="op-sign__k">내일 아침 전광판</span><p class="op-sign__t">' +
        (tomorrow.length ? tomorrow.map(function (f) { return esc(f.title); }).join('<i aria-hidden="true"></i>') : '아직 올린 고장이 없습니다') + '</p></div>' +
      '<div class="op-tablewrap"><table class="op-table"><thead><tr><th>고장 · 원인 문장</th><th>기계</th><th>난이도</th><th>출처</th><th><span class="pg-sr">동작</span></th></tr></thead><tbody>' +
        (tmRows || '<tr><td colspan="5">내일 고장이 비었습니다. <button type="button" class="pg-link" data-view="ai">AI로 고장 만들기</button>나 <button type="button" class="pg-link" data-view="templates">고장 틀</button>에서 채우세요.</td></tr>') +
      '</tbody></table></div>';
  }

  function editorHTML(f) {
    var hits = storyHits(f.title + ' ' + f.cause);
    return '<div class="op-editor" data-editor="' + f.id + '">' +
      '<label class="op-in"><span>제목</span><input type="text" data-ed="title" value="' + esc(f.title) + '"></label>' +
      '<label class="op-in is-short"><span>난이도</span><select data-ed="star">' + [1, 2, 3].map(function (n) {
        return '<option value="' + n + '"' + (n === f.star ? ' selected' : '') + '>★' + n + ' ' + STAR_HINT[n] + '</option>';
      }).join('') + '</select></label>' +
      '<label class="op-in is-wide"><span>원인 문장</span><textarea rows="2" data-ed="cause">' + esc(f.cause) + '</textarea></label>' +
      '<p class="op-live ' + (hits.length ? 'is-warn' : 'is-ok') + '" data-live>' + (hits.length ? '이야기 선: ' + esc(hitsText(hits)) : '이야기 선 통과 · 금지어 0개') + '</p>' +
      '<div class="op-editor__act"><button type="button" class="pg-btn" data-act="f-save" data-id="' + f.id + '"' + (hits.length ? ' disabled' : '') + '>저장</button>' +
      '<button type="button" class="pg-btn is-quiet" data-act="f-cancel">취소</button></div>' +
    '</div>';
  }

  /* ── 고장 틀 ── */
  function tplFind(m, st) { return TEMPLATES.filter(function (t) { return t.machine === m && t.stage === st; })[0] || null; }

  function templatesHTML() {
    var head = '<tr><th scope="col"><span class="pg-sr">기계</span></th>' + [1, 2, 3].map(function (n) { return '<th scope="col">' + n + '단계 ' + STAGE[n] + '</th>'; }).join('') + '</tr>';
    var body = Object.keys(MACHINE).map(function (m) {
      return '<tr><th scope="row">' + MACHINE[m] + '</th>' + [1, 2, 3].map(function (n) {
        var t = tplFind(m, n);
        var sel = tplSel.machine === m && tplSel.stage === n;
        return '<td><button type="button" class="op-mx' + (t ? ' has' : '') + '" data-act="tpl-pick" data-m="' + m + '" data-s="' + n + '" aria-pressed="' + sel + '">' +
          '<span class="op-mx__c">' + CONCEPT[m][n - 1] + '</span><span class="op-mx__n">' + (t ? '틀 1개 · 변형 ' + t.variants().length + '개' : '틀 없음') + '</span></button></td>';
      }).join('') + '</tr>';
    }).join('');
    return viewHead('고장 틀', '고장 틀은 운영자가 늘리는 단위입니다. 기계 · 단계 · 분야 · 난이도 · 회로 쪽 고장 · 코드 쪽 고장 · 원인 문장을 정해 두면, 핀 번호와 부품 값을 바꿔 한 틀에서 수십 개를 찍어 냅니다.') +
      '<div class="op-tablewrap"><table class="op-matrix"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      '<div class="op-tpl" data-tpl>' + tplDetailHTML() + '</div>';
  }

  function tplDetailHTML() {
    var m = tplSel.machine, st = tplSel.stage;
    var t = tplFind(m, st);
    if (!t) {
      return '<h2 class="op-h2">' + MACHINE[m] + ' ' + st + '단계 ' + STAGE[st] + ' <span>' + CONCEPT[m][st - 1] + '</span></h2>' +
        '<p class="op-empty">이 칸에는 아직 틀이 없습니다. AI 초안을 받아 검사한 뒤 틀로 굳히거나, 직접 씁니다.</p>' +
        '<button type="button" class="pg-btn" data-act="tpl-ai" data-m="' + m + '" data-s="' + st + '">이 칸으로 AI 초안 만들기</button>';
    }
    var vs = t.variants();
    var start = tplStamp[t.id] || 0;
    var show = [];
    for (var k = 0; k < 6; k++) show.push(vs[(start + k * 5) % vs.length]);
    var hits = storyHits(t.cause + ' ' + t.circuit + ' ' + t.code);
    return '<h2 class="op-h2">' + MACHINE[m] + ' ' + st + '단계 ' + STAGE[st] + ' <span>' + t.concept + ' · ★' + t.star + '</span></h2>' +
      '<div class="op-tplgrid" data-tpled="' + t.id + '">' +
        '<label class="op-in"><span>회로 쪽 고장</span><textarea rows="2" data-tf="circuit">' + esc(t.circuit) + '</textarea></label>' +
        '<label class="op-in"><span>코드 쪽 고장</span><textarea rows="2" data-tf="code">' + esc(t.code) + '</textarea></label>' +
        '<label class="op-in is-wide"><span>원인 문장</span><textarea rows="2" data-tf="cause">' + esc(t.cause) + '</textarea></label>' +
        '<label class="op-in is-short"><span>난이도</span><select data-tf="star">' + [1, 2, 3].map(function (n) {
          return '<option value="' + n + '"' + (n === t.star ? ' selected' : '') + '>★' + n + ' ' + STAR_HINT[n] + '</option>';
        }).join('') + '</select></label>' +
        '<p class="op-live ' + (hits.length ? 'is-warn' : 'is-ok') + '" data-live>' + (hits.length ? '이야기 선: ' + esc(hitsText(hits)) : '이야기 선 통과 · 금지어 0개') + '</p>' +
        '<div class="op-editor__act"><button type="button" class="pg-btn is-quiet" data-act="tpl-save" data-id="' + t.id + '"' + (hits.length ? ' disabled' : '') + '>틀 저장</button></div>' +
      '</div>' +
      '<div class="op-vary">' +
        '<p class="op-vary__h">바꿀 수 있는 값</p><p>' + t.vars + '</p>' +
        '<p class="op-vary__count">이 틀로 찍을 수 있는 고장 <b class="pg-num">' + vs.length + '</b>개</p>' +
        '<p class="op-vary__chips">' + show.map(function (v) { return '<span>' + esc(v.chip) + '</span>'; }).join('') + '</p>' +
        '<div class="op-editor__act"><button type="button" class="pg-btn" data-act="tpl-stamp" data-id="' + t.id + '">내일 고장에 하나 찍어 넣기</button>' +
        '<button type="button" class="pg-btn is-quiet" data-act="tpl-more" data-id="' + t.id + '">다른 변형 보기</button></div>' +
        (tplMsg ? '<p class="op-done" role="status">' + tplMsg + '</p>' : '') +
      '</div>';
  }

  /* ── 통계 (SVG 직접, 예시 데이터) ── */
  var STATS = {
    // 시범 반 10명, 14일. 수업은 화요일. (예시)
    access: [3, 10, 4, 5, 3, 6, 5, 4, 10, 5, 6, 4, 7, 6],
    accessDays: ['월', '화', '수', '목', '금', '토', '일', '월', '화', '수', '목', '금', '토', '일'],
    classDay: [false, true, false, false, false, false, false, false, true, false, false, false, false, false],
    // 하루 평균 머문 시간(분), 아이 한 명 (예시)
    zones: [['광장', 5.4], ['관람차 점검대', 4.6], ['롤러코스터 점검대', 2.8], ['하모니아', 2.2], ['마이룸', 1.5], ['사파리', 0, '잠김']],
    // 시즌 주별, 아이 한 명 평균 셀 (예시)
    cells: [['1주', 150, 60], ['2주', 210, 100], ['3주', 240, 130]]
  };
  var tableMode = {};

  function chartBox(id, title, sub, legend) {
    var tbl = !!tableMode[id];
    return '<section class="op-chart" data-chart="' + id + '" aria-labelledby="ch-' + id + '">' +
      '<header class="op-chart__head"><div><h2 class="op-chart__t" id="ch-' + id + '">' + title + '</h2><p class="op-chart__s">' + sub + '</p></div>' +
      '<button type="button" class="pg-link" data-act="ch-table" data-id="' + id + '" aria-pressed="' + tbl + '">' + (tbl ? '차트로 보기' : '표로 보기') + '</button></header>' +
      (legend || '') +
      '<div class="op-chart__plot" data-plot="' + id + '"' + (tbl ? ' hidden' : '') + '></div>' +
      '<div class="op-chart__table"' + (tbl ? '' : ' hidden') + '>' + statTable(id) + '</div>' +
      '<div class="op-tip" role="status" hidden></div>' +
    '</section>';
  }

  function statTable(id) {
    var rows, head;
    if (id === 'access') {
      head = ['날짜', '수업', '접속한 아이 (10명 중)'];
      rows = STATS.access.map(function (v, i) { return [(i < 7 ? '1주 ' : '2주 ') + STATS.accessDays[i] + '요일', STATS.classDay[i] ? '있음' : '', v + '명']; });
    } else if (id === 'zones') {
      head = ['구역', '하루 평균 (분)'];
      rows = STATS.zones.map(function (z) { return [z[0], z[2] ? '0 (' + z[2] + ')' : z[1].toFixed(1)]; });
    } else {
      head = ['주', '얻은 셀', '쓴 셀', '쓴 비율'];
      rows = STATS.cells.map(function (c) { return [c[0], c[1], c[2], Math.round(c[2] / c[1] * 100) + '%']; });
    }
    return '<table class="op-table is-compact"><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }

  function statsHTML() {
    var zoneSum = STATS.zones.reduce(function (a, z) { return a + z[1]; }, 0);
    return viewHead('통계', '멘토님 답 페이지의 지표와 같은 것을 봅니다. 구역별 체류 통계는 회사가 개발 예정인 기능이라, 같은 자리에 붙입니다.', ' <span class="op-badge">예시 데이터</span>') +
      chartBox('access', '수업 없는 날에도 들어왔나', '시범 반 10명, 14일 동안 하루에 접속한 아이 수. 수업은 화요일입니다. (예시)') +
      '<div class="op-chartrow">' +
        chartBox('zones', '구역별 체류 시간', '아이 한 명의 하루 평균(분). 합계 ' + zoneSum.toFixed(1) + '분, 목표 10~20분 안. (예시)') +
        chartBox('cells', '셀을 얻고 쓰기', '시즌 주별, 아이 한 명 평균. 목표는 얻은 셀의 50%를 쓰는 것. (예시)',
          '<p class="op-legend"><span><i class="is-earn"></i>얻은 셀</span><span><i class="is-spend"></i>쓴 셀</span></p>') +
      '</div>';
  }

  var NS = 'http://www.w3.org/2000/svg';
  function S(tag, attrs, text) {
    var n = document.createElementNS(NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function vbar(x, yTop, w, yBase, r) {
    var h = yBase - yTop; r = Math.max(0, Math.min(r, w / 2, h));
    return 'M' + x + ',' + yBase + 'V' + (yTop + r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x + r) + ',' + yTop +
      'H' + (x + w - r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x + w) + ',' + (yTop + r) + 'V' + yBase + 'Z';
  }
  function hbar(x0, y, w, h, r) {
    r = Math.max(0, Math.min(r, h / 2, w));
    return 'M' + x0 + ',' + y + 'H' + (x0 + w - r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x0 + w) + ',' + (y + r) +
      'V' + (y + h - r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x0 + w - r) + ',' + (y + h) + 'H' + x0 + 'Z';
  }

  function tipShow(box, x, y, value, label) {
    var tip = $('.op-tip', box);
    if (!tip) return;
    tip.textContent = '';
    var b = document.createElement('b'); b.textContent = value;
    var s = document.createElement('span'); s.textContent = label;
    tip.appendChild(b); tip.appendChild(s);
    tip.hidden = false;
    var bw = box.clientWidth, tw = tip.offsetWidth;
    var left = Math.max(4, Math.min(bw - tw - 4, x - tw / 2));
    tip.style.left = left + 'px';
    tip.style.top = Math.max(0, y - tip.offsetHeight - 10) + 'px';
  }
  function tipHide(box) { var t = $('.op-tip', box); if (t) t.hidden = true; }

  function drawAll() {
    if (current !== 'operator' || opView !== 'stats') return;
    ['access', 'zones', 'cells'].forEach(function (id) {
      var plot = $('[data-plot="' + id + '"]');
      if (!plot || plot.hidden) return;
      plot.textContent = '';
      var box = plot.closest('.op-chart');
      if (id === 'access') drawAccess(plot, box);
      else if (id === 'zones') drawZones(plot, box);
      else drawCells(plot, box);
    });
  }
  function plotOffset(plot, box) {
    var a = plot.getBoundingClientRect(), b = box.getBoundingClientRect();
    return { x: a.left - b.left, y: a.top - b.top };
  }

  function drawAccess(plot, box) {
    var data = STATS.access, n = data.length;
    var W = Math.max(320, plot.clientWidth), H = 250;
    var m = { l: 44, r: 158, t: 26, b: 50 };
    var pw = W - m.l - m.r, ph = H - m.t - m.b, step = pw / (n - 1);
    var X = function (i) { return m.l + i * step; };
    var Y = function (v) { return m.t + ph - (v / 10) * ph; };
    var svg = S('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img',
      'aria-label': '14일 동안 하루에 접속한 아이 수 선 그래프. 수업 있는 화요일은 10명, 수업 없는 날은 3명에서 7명.' });
    data.forEach(function (v, i) {
      if (!STATS.classDay[i]) return;
      svg.appendChild(S('rect', { x: X(i) - step / 2, y: m.t, width: step, height: ph, class: 'c-band' }));
      svg.appendChild(S('text', { x: X(i), y: m.t - 8, 'text-anchor': 'middle', class: 'c-muted' }, '수업'));
    });
    [0, 2, 4, 6, 8, 10].forEach(function (v) {
      svg.appendChild(S('line', { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v), class: v === 0 ? 'c-base' : 'c-grid' }));
      svg.appendChild(S('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'c-tick' }, v === 10 ? '10명' : String(v)));
    });
    var non = data.filter(function (v, i) { return !STATS.classDay[i]; });
    var avg = non.reduce(function (a, b) { return a + b; }, 0) / non.length;
    svg.appendChild(S('line', { x1: m.l, x2: m.l + pw, y1: Y(avg), y2: Y(avg), class: 'c-ref' }));
    svg.appendChild(S('text', { x: m.l + pw + 10, y: Y(avg) - 2, class: 'c-label' }, '수업 없는 날 평균'));
    svg.appendChild(S('text', { x: m.l + pw + 10, y: Y(avg) + 14, class: 'c-val' }, avg.toFixed(1) + '명'));
    var d = data.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join('');
    svg.appendChild(S('path', { d: d, class: 'c-line' }));
    data.forEach(function (v, i) { svg.appendChild(S('circle', { cx: X(i), cy: Y(v), r: 4, class: 'c-dot' })); });
    svg.appendChild(S('text', { x: X(n - 1), y: Y(data[n - 1]) - 12, 'text-anchor': 'middle', class: 'c-val' }, data[n - 1] + '명'));
    STATS.accessDays.forEach(function (dname, i) {
      svg.appendChild(S('text', { x: X(i), y: m.t + ph + 18, 'text-anchor': 'middle', class: 'c-tick' + (STATS.classDay[i] ? ' is-strong' : '') }, dname));
    });
    [0, 1].forEach(function (w) {
      var a = X(w * 7), b = X(w * 7 + 6);
      svg.appendChild(S('line', { x1: a, x2: b, y1: m.t + ph + 30, y2: m.t + ph + 30, class: 'c-grid' }));
      svg.appendChild(S('text', { x: (a + b) / 2, y: m.t + ph + 44, 'text-anchor': 'middle', class: 'c-muted' }, (w + 1) + '주'));
    });
    var cross = S('line', { x1: 0, x2: 0, y1: m.t, y2: m.t + ph, class: 'c-cross', visibility: 'hidden' });
    var focusDot = S('circle', { cx: 0, cy: 0, r: 6, class: 'c-dot is-focus', visibility: 'hidden' });
    svg.appendChild(cross); svg.appendChild(focusDot);
    var hit = S('rect', { x: m.l - step / 2, y: m.t, width: pw + step, height: ph, class: 'c-hit' });
    svg.appendChild(hit);
    svg.setAttribute('tabindex', '0');
    var curI = -1;
    function show(i) {
      curI = i;
      var x = X(i), y = Y(data[i]);
      cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
      focusDot.setAttribute('cx', x); focusDot.setAttribute('cy', y); focusDot.setAttribute('visibility', 'visible');
      var off = plotOffset(plot, box);
      tipShow(box, off.x + x, off.y + y, data[i] + '명', (i < 7 ? '1주 ' : '2주 ') + STATS.accessDays[i] + '요일' + (STATS.classDay[i] ? ', 수업 있는 날' : ''));
    }
    function hide() { curI = -1; cross.setAttribute('visibility', 'hidden'); focusDot.setAttribute('visibility', 'hidden'); tipHide(box); }
    hit.addEventListener('pointermove', function (e) {
      var r = svg.getBoundingClientRect();
      var i = Math.round((e.clientX - r.left - m.l) / step);
      show(Math.max(0, Math.min(n - 1, i)));
    });
    hit.addEventListener('pointerleave', hide);
    svg.addEventListener('focus', function () { show(curI < 0 ? n - 1 : curI); });
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        show(Math.max(0, Math.min(n - 1, (curI < 0 ? n - 1 : curI) + (e.key === 'ArrowLeft' ? -1 : 1))));
      }
    });
    plot.appendChild(svg);
  }

  function drawZones(plot, box) {
    var data = STATS.zones;
    var W = Math.max(300, plot.clientWidth);
    var rowH = 34, bh = 16;
    var m = { l: 118, r: 64, t: 6, b: 34 };
    var H = m.t + data.length * rowH + m.b;
    var pw = W - m.l - m.r, max = 6;
    var X = function (v) { return m.l + (v / max) * pw; };
    var svg = S('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img',
      'aria-label': '구역별 하루 평균 체류 시간 막대 그래프. 광장이 가장 길고 사파리는 잠겨 있음.' });
    [0, 2, 4, 6].forEach(function (v) {
      svg.appendChild(S('line', { x1: X(v), x2: X(v), y1: m.t, y2: m.t + data.length * rowH, class: v === 0 ? 'c-base' : 'c-grid' }));
      svg.appendChild(S('text', { x: X(v), y: H - m.b + 18, 'text-anchor': 'middle', class: 'c-tick' }, v + '분'));
    });
    data.forEach(function (z, i) {
      var y = m.t + i * rowH + (rowH - bh) / 2;
      var g = S('g', { class: 'c-row', tabindex: '0' });
      g.appendChild(S('rect', { x: 0, y: m.t + i * rowH, width: W, height: rowH, class: 'c-hit' }));
      g.appendChild(S('text', { x: m.l - 10, y: y + bh / 2 + 4, 'text-anchor': 'end', class: 'c-label' }, z[0]));
      if (z[1] > 0) {
        g.appendChild(S('path', { d: hbar(X(0), y, X(z[1]) - X(0), bh, 4), class: 'c-bar' }));
        g.appendChild(S('text', { x: X(z[1]) + 6, y: y + bh / 2 + 4, class: 'c-val' }, z[1].toFixed(1) + '분'));
      } else {
        g.appendChild(S('text', { x: X(0) + 6, y: y + bh / 2 + 4, class: 'c-muted' }, '0분 · ' + (z[2] || '')));
      }
      var on = function () {
        var off = plotOffset(plot, box);
        tipShow(box, off.x + X(Math.max(z[1], 0.3)), off.y + y, z[2] ? '0분' : z[1].toFixed(1) + '분', z[0] + (z[2] ? ' (' + z[2] + ')' : '') + ', 하루 평균');
        g.classList.add('is-hover');
      };
      var off = function () { tipHide(box); g.classList.remove('is-hover'); };
      g.addEventListener('pointerenter', on); g.addEventListener('pointerleave', off);
      g.addEventListener('focus', on); g.addEventListener('blur', off);
      svg.appendChild(g);
    });
    plot.appendChild(svg);
  }

  function drawCells(plot, box) {
    var data = STATS.cells;
    var W = Math.max(300, plot.clientWidth), H = 236;
    var m = { l: 50, r: 8, t: 22, b: 50 };
    var pw = W - m.l - m.r, ph = H - m.t - m.b, max = 250;
    var Y = function (v) { return m.t + ph - (v / max) * ph; };
    var band = pw / data.length, bw = 24;
    var svg = S('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img',
      'aria-label': '주별로 얻은 셀과 쓴 셀 막대 그래프. 쓴 비율이 40%에서 54%로 오름.' });
    [0, 50, 100, 150, 200, 250].forEach(function (v) {
      svg.appendChild(S('line', { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v), class: v === 0 ? 'c-base' : 'c-grid' }));
      svg.appendChild(S('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'c-tick' }, v === 250 ? '250셀' : String(v)));
    });
    data.forEach(function (c, i) {
      var cx = m.l + band * i + band / 2;
      [[c[1], 'c-bar', cx - bw - 1, '얻은 셀'], [c[2], 'c-bar is-spend', cx + 1, '쓴 셀']].forEach(function (b) {
        var g = S('g', { class: 'c-row', tabindex: '0' });
        g.appendChild(S('rect', { x: b[2] - 1, y: m.t, width: bw + 2, height: ph, class: 'c-hit' }));
        g.appendChild(S('path', { d: vbar(b[2], Y(b[0]), bw, Y(0), 4), class: b[1] }));
        g.appendChild(S('text', { x: b[2] + bw / 2, y: Y(b[0]) - 6, 'text-anchor': 'middle', class: 'c-val' }, String(b[0])));
        var on = function () {
          var off = plotOffset(plot, box);
          tipShow(box, off.x + b[2] + bw / 2, off.y + Y(b[0]) - 14, b[0] + '셀', c[0] + ' ' + b[3]);
          g.classList.add('is-hover');
        };
        var offF = function () { tipHide(box); g.classList.remove('is-hover'); };
        g.addEventListener('pointerenter', on); g.addEventListener('pointerleave', offF);
        g.addEventListener('focus', on); g.addEventListener('blur', offF);
        svg.appendChild(g);
      });
      svg.appendChild(S('text', { x: cx, y: m.t + ph + 18, 'text-anchor': 'middle', class: 'c-label' }, c[0]));
      svg.appendChild(S('text', { x: cx, y: m.t + ph + 36, 'text-anchor': 'middle', class: 'c-muted' }, Math.round(c[2] / c[1] * 100) + '% 씀'));
    });
    plot.appendChild(svg);
  }

  /* ── 보상 설정 ── */
  var REWARD_FIELDS = [
    { g: '한 번 고치면', k: 'cellPerPlay', label: '통과하면 주는 셀', unit: '셀', min: 0, max: 500, step: 5 },
    { g: '한 번 고치면', k: 'star1', label: '기여도 ★1', unit: '', min: 0, max: 100, step: 5 },
    { g: '한 번 고치면', k: 'star2', label: '기여도 ★2', unit: '', min: 0, max: 100, step: 5 },
    { g: '한 번 고치면', k: 'star3', label: '기여도 ★3', unit: '', min: 0, max: 100, step: 5 },
    { g: '하루', k: 'playsPerDay', label: '셀 받는 횟수', unit: '번', min: 1, max: 10, step: 1 },
    { g: '단계 목표', k: 'weekly', label: '주간 접속 인원 (예시)', unit: '명', min: 1, max: 5000, step: 1 },
    { g: '단계 목표', k: 'factor', label: '곱하는 수', unit: '배', min: 0.5, max: 5, step: 0.1 },
    { g: '셀 쓰는 곳', k: 'costColor', label: '상점 가구 하나 (예시)', unit: '셀', min: 0, max: 2000, step: 5 },
    { g: '셀 쓰는 곳', k: 'costPhoto', label: '꼭대기 사진 인화', unit: '셀', min: 0, max: 2000, step: 5 },
    { g: '셀 쓰는 곳', k: 'costWindow', label: '‘도로랜드 창문’ 가구', unit: '셀', min: 0, max: 5000, step: 10 }
  ];

  function rewardsHTML() {
    var groups = [];
    REWARD_FIELDS.forEach(function (f) {
      var g = groups.filter(function (x) { return x.g === f.g; })[0];
      if (!g) { g = { g: f.g, items: [] }; groups.push(g); }
      g.items.push(f);
    });
    return viewHead('보상 설정', '한 번 고칠 때, 하루, 단계 목표, 셀 쓰는 곳의 숫자를 정합니다. 바꾸면 오른쪽 계산이 바로 바뀝니다.') +
      '<div class="op-reward">' +
        '<form class="op-reward__form" data-reward onsubmit="return false">' + groups.map(function (g) {
          return '<fieldset class="op-fs"><legend>' + g.g + '</legend>' + g.items.map(function (f) {
            return '<label class="op-num"><span>' + f.label + '</span><span class="op-num__in"><input type="number" inputmode="decimal" data-rw="' + f.k + '" value="' + reward[f.k] + '" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '">' +
              '<i aria-hidden="' + (f.unit ? 'false' : 'true') + '">' + f.unit + '</i></span></label>';
          }).join('') + '</fieldset>';
        }).join('') +
          '<div class="op-editor__act"><button type="button" class="pg-btn" data-act="rw-save">저장</button>' +
          '<button type="button" class="pg-btn is-quiet" data-act="rw-reset">처음 값으로</button></div>' +
          '<p class="op-done" data-rwmsg role="status">' + esc(rewardMsg) + '</p>' +
        '</form>' +
        '<aside class="op-reward__calc" aria-label="이 값이면" data-rwcalc>' + rewardCalcHTML() + '</aside>' +
      '</div>';
  }

  function rewardCalcHTML() {
    var r = reward;
    var day = r.cellPerPlay * r.playsPerDay;
    var goal = Math.ceil(r.weekly * r.factor);
    function plays(cost) { return r.cellPerPlay > 0 ? Math.ceil(cost / r.cellPerPlay) : null; }
    function days(cost) { return day > 0 ? Math.ceil(cost / day) : null; }
    var warn = [];
    if (r.playsPerDay > 3) warn.push('과몰입: 셀은 하루 3번을 권합니다. 그 뒤엔 셀 없이 빛 조각 · 능력치만 받습니다.');
    if (!(r.star1 < r.star2 && r.star2 < r.star3)) warn.push('난이도와 보상이 비례하지 않습니다. ★1 < ★2 < ★3이 되게 해 주세요.');
    if (r.cellPerPlay <= 0) warn.push('한 번 고칠 때 셀이 0이면 셀 쓰는 곳에 닿을 수 없습니다.');
    var row = function (k, v) { return '<div class="op-calc__row"><dt>' + k + '</dt><dd>' + v + '</dd></div>'; };
    return '<p class="op-calc__h">이 값이면</p><dl class="op-calc">' +
      row('하루 최대 셀', '<b class="pg-num">' + day + '</b>셀') +
      row('한 단계 목표', '<b class="pg-num">' + goal + '</b>장 <small>(주간 ' + r.weekly + '명 × ' + r.factor + ')</small>') +
      row('가구 하나까지', plays(r.costColor) == null ? '닿지 않음' : '<b class="pg-num">' + plays(r.costColor) + '</b>번') +
      row('꼭대기 사진까지', plays(r.costPhoto) == null ? '닿지 않음' : '<b class="pg-num">' + plays(r.costPhoto) + '</b>번') +
      row('창문 가구까지', days(r.costWindow) == null ? '닿지 않음' : '하루 최대로 <b class="pg-num">' + days(r.costWindow) + '</b>일') +
      '</dl>' +
      '<p class="op-calc__note">관람차 1단계는 12줄 × 전구 10개 = 120장입니다. 실제 운영에서는 목표를 주간 접속 인원 × 1.5로 맞춰 한 단계가 1~2주에 끝나게 합니다. 셀로 진행은 사지 못합니다.</p>' +
      (warn.length ? '<ul class="op-warn">' + warn.map(function (w) { return '<li>' + w + '</li>'; }).join('') + '</ul>' : '');
  }

  /* ═════════════════════════ 그리기 · 열기 · 닫기 ═════════════════════════ */

  var current = null;      // 'answers' | 'operator' | null
  var PAGE_LABEL = { answers: '최종 흐름과 멘토님 질문별 답', operator: '운영자 화면' };
  // 'journey' 는 옛 이름(2년 여정). 아직 부르는 단추가 있으면 answers 의 최종 흐름으로 받는다.
  function isPage(n) { return n === 'answers' || n === 'journey' || n === 'operator'; }
  var prevScreen = null;   // 페이지를 열기 전 화면 (닫기 때 돌아갈 곳)
  var bound = false;

  function barHTML() {
    function tab(n, long, short) {
      return '<button type="button" class="pg-tab" data-tab="' + n + '" aria-label="' + long + '"' + (n === current ? ' aria-current="page"' : '') + '>' +
        '<span class="pg-long" aria-hidden="true">' + long + '</span><span class="pg-short" aria-hidden="true">' + short + '</span></button>';
    }
    return '<header class="pg-bar">' +
      '<p class="pg-bar__brand"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/></svg>도로랜드 가상의 섬</p>' +
      '<nav class="pg-bar__tabs" aria-label="페이지 바꾸기">' + tab('answers', '최종 흐름 · 질문별 답', '최종 흐름') + tab('operator', '운영자 화면', '운영자') + '</nav>' +
      '<button type="button" class="pg-bar__close" data-act="close">닫기</button>' +
    '</header>';
  }

  function render() {
    var body = current === 'operator' ? operatorHTML() : answersHTML();
    root.innerHTML = '<div class="pg pg--' + current + '">' + barHTML() + body + '</div>';
    root.setAttribute('aria-label', PAGE_LABEL[current]);
    if (current === 'operator') afterView();
  }

  function renderView() {
    if (current !== 'operator') return;
    var vr = $('[data-view-root]');
    if (!vr) { render(); return; }
    vr.innerHTML = viewHTML(opView);
    $$('.op-nav__item').forEach(function (b) {
      if (b.getAttribute('data-view') === opView) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    updateBadge();
    afterView();
  }
  function afterView() {
    if (opView === 'stats') drawAll();
  }

  function setView(v) {
    v = normView(v);
    if (opView === 'ai' && v !== 'ai') aiFinish();
    opView = v;
    editing = null;
    renderView();
    var sc = $('.op-main');
    if (sc) sc.scrollTop = 0;
  }

  function scroller() { return root && root.querySelector('[data-scroll]'); }

  function goSection(secId, smooth) {
    if (!secId) return;
    if (current === 'operator') { setView(secId); return; }
    var el = root.querySelector('#pg-' + secId);
    var sc = scroller();
    if (!el || !sc) return;
    var top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 8;
    if (smooth && !reduced()) glide(sc, top);
    else sc.scrollTop = top;
  }

  // 짧게 미끄러지듯 스크롤 (0.4초, 끝에서 느려짐). 새로 부르면 앞의 것은 멈춘다.
  var glideId = 0;
  function glide(sc, to) {
    var from = sc.scrollTop, dist = to - from, t0 = null, id = ++glideId, dur = 420;
    if (Math.abs(dist) < 2) { sc.scrollTop = to; return; }
    function step(t) {
      if (id !== glideId) return;
      if (t0 === null) t0 = t;
      var k = Math.min(1, (t - t0) / dur);
      sc.scrollTop = from + dist * (1 - Math.pow(1 - k, 3));
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
    // 프레임이 멈춘 환경(백그라운드 탭 등)에서도 반드시 도착하게
    setTimeout(function () { if (id === glideId) { glideId++; sc.scrollTop = to; } }, dur + 80);
  }

  function backTarget() {
    var p = prevScreen;
    if (p === 'title' || p === 'dashboard' || p === 'room' || p === 'island') return p;
    if (p === 'repair' || p === 'result' || p === 'season') return 'island';
    return 'title';
  }

  function navTo(payload) {
    sound('click');
    try { if (typeof DL.emit === 'function') DL.emit('nav', payload); } catch (e) { /* main 이 없어도 페이지는 돈다 */ }
    if (isPage(payload.to)) {
      // main 이 이미 열었으면 open 은 섹션만 옮긴다
      open(payload.to, { section: payload.section });
    } else {
      close();
    }
  }

  function onClick(e) {
    var t = e.target.closest('[data-nav],[data-tab],[data-goto],[data-view],[data-act]');
    if (!t || !root.contains(t) || t.disabled) return;
    if (t.hasAttribute('data-nav')) {
      var p = null;
      try { p = JSON.parse(t.getAttribute('data-nav')); } catch (err) { p = null; }
      if (p) navTo(p);
      return;
    }
    if (t.hasAttribute('data-tab')) {
      var to = t.getAttribute('data-tab');
      if (to !== current) navTo({ to: to });
      return;
    }
    if (t.hasAttribute('data-goto')) { goSection(t.getAttribute('data-goto'), true); return; }
    if (t.hasAttribute('data-view')) { sound('click'); setView(t.getAttribute('data-view')); return; }
    act(t.getAttribute('data-act'), t);
  }

  function act(a, t) {
    var i = +t.getAttribute('data-i');
    var id = t.getAttribute('data-id');
    switch (a) {
      case 'close': navTo({ to: backTarget() }); break;
      case 'pick': {
        if (ai.phase === 'stream' || ai.phase === 'check') return;
        var k = t.getAttribute('data-k'), v = t.getAttribute('data-v');
        ai.sel[k] = k === 'machine' ? v : +v;
        sound('click');
        var vr = $('[data-view-root]');
        var tmp = document.createElement('div');
        tmp.innerHTML = aiHTML();
        var a1 = vr && $('.op-make', vr), b1 = tmp.querySelector('.op-make');
        if (a1 && b1) a1.replaceWith(b1); else renderView();
        var focusBack = $('.op-seg__b[data-k="' + k + '"][data-v="' + v + '"]');
        if (focusBack) focusBack.focus();
        break;
      }
      case 'ai-go': aiGo(); break;
      case 'ai-skip': aiFinish(); break;
      case 'ai-fix': aiFix(i); break;
      case 'ai-up': aiUpload(i); break;
      case 'ai-drop': aiDrop(i); break;
      case 'f-edit': editing = id; renderView(); { var inp = $('[data-editor] input'); if (inp) inp.focus(); } break;
      case 'f-cancel': editing = null; renderView(); break;
      case 'f-drop':
        tomorrow = tomorrow.filter(function (f) { return f.id !== id; });
        if (editing === id) editing = null;
        renderView();
        break;
      case 'f-save': {
        var ed = $('[data-editor="' + id + '"]');
        var f = tomorrow.filter(function (x) { return x.id === id; })[0];
        if (!ed || !f) return;
        var title = $('[data-ed="title"]', ed).value.trim();
        var cause = $('[data-ed="cause"]', ed).value.trim();
        if (!title || storyHits(title + ' ' + cause).length) return;
        f.title = title; f.cause = cause; f.star = +$('[data-ed="star"]', ed).value || f.star;
        editing = null;
        sound('click');
        renderView();
        break;
      }
      case 'tpl-pick':
        tplSel = { machine: t.getAttribute('data-m'), stage: +t.getAttribute('data-s') };
        tplMsg = '';
        sound('click');
        renderView();
        break;
      case 'tpl-ai':
        ai.sel = { machine: t.getAttribute('data-m'), stage: +t.getAttribute('data-s'), star: 2 };
        setView('ai');
        break;
      case 'tpl-save': {
        var tp = TEMPLATES.filter(function (x) { return x.id === id; })[0];
        var box = $('[data-tpled="' + id + '"]');
        if (!tp || !box) return;
        var next = {};
        ['circuit', 'code', 'cause'].forEach(function (k2) { next[k2] = $('[data-tf="' + k2 + '"]', box).value.trim(); });
        if (storyHits(next.cause + ' ' + next.circuit + ' ' + next.code).length) return;
        tp.circuit = next.circuit || tp.circuit; tp.code = next.code || tp.code; tp.cause = next.cause || tp.cause;
        tp.star = +$('[data-tf="star"]', box).value || tp.star;
        tplMsg = '틀을 저장했습니다. 이 틀로 찍는 고장부터 바뀝니다.';
        renderView();
        break;
      }
      case 'tpl-more': {
        var tm = TEMPLATES.filter(function (x) { return x.id === id; })[0];
        if (!tm) return;
        tplStamp[id] = ((tplStamp[id] || 0) + 1) % tm.variants().length;
        tplMsg = '';
        renderView();
        break;
      }
      case 'tpl-stamp': {
        var ts = TEMPLATES.filter(function (x) { return x.id === id; })[0];
        if (!ts) return;
        var vs = ts.variants();
        var pickV = vs[(tplStamp[id] || 0) % vs.length];
        tplStamp[id] = ((tplStamp[id] || 0) + 1) % vs.length;
        tomorrowN += 1;
        tomorrow.push({ id: 't' + tomorrowN, title: pickV.title, machine: ts.machine, stage: ts.stage, star: ts.star, source: '틀에서 찍음', cause: ts.cause });
        tplMsg = '‘' + pickV.title + '’을 내일 고장에 넣었습니다.';
        sound('chime');
        renderView();
        break;
      }
      case 'ch-table': {
        tableMode[id] = !tableMode[id];
        renderView();
        break;
      }
      case 'rw-save':
        readRewards();
        rewardMsg = '저장했습니다. 시연이라 이 화면에서만 반영됩니다.';
        { var m1 = $('[data-rwmsg]'); if (m1) m1.textContent = rewardMsg; }
        sound('click');
        break;
      case 'rw-reset':
        reward = Object.assign({}, REWARD_DEF);
        rewardMsg = '처음 값으로 돌렸습니다.';
        renderView();
        break;
      default: break;
    }
  }

  function readRewards() {
    $$('[data-rw]').forEach(function (inp) {
      var k = inp.getAttribute('data-rw');
      var v = parseFloat(inp.value);
      var f = REWARD_FIELDS.filter(function (x) { return x.k === k; })[0];
      if (isNaN(v)) return;
      if (f) v = Math.max(f.min, Math.min(f.max, v));
      reward[k] = k === 'factor' ? Math.round(v * 10) / 10 : Math.round(v);
    });
  }

  function onInput(e) {
    var t = e.target;
    if (t.hasAttribute('data-rw')) {
      readRewards();
      var calc = $('[data-rwcalc]');
      if (calc) calc.innerHTML = rewardCalcHTML();
      var msg = $('[data-rwmsg]');
      if (msg) msg.textContent = '';
      return;
    }
    var box = t.closest('[data-editor],[data-tpled]');
    if (!box) return;
    var text = $$('input[type="text"],textarea', box).map(function (x) { return x.value; }).join(' ');
    var hits = storyHits(text);
    var live = $('[data-live]', box);
    if (live) {
      live.className = 'op-live ' + (hits.length ? 'is-warn' : 'is-ok');
      live.textContent = hits.length ? '이야기 선: ' + hitsText(hits) : '이야기 선 통과 · 금지어 0개';
    }
    var save = $('[data-act="f-save"],[data-act="tpl-save"]', box);
    if (save) save.disabled = !!hits.length;
  }

  function onKey(e) {
    // 페이지 안에서 친 키가 3D 이동·단축키로 새지 않게 한다
    e.stopPropagation();
    if (e.type !== 'keydown' || e.key !== 'Escape') return;
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    var modal = document.getElementById('modal-root');
    if (modal && modal.children.length) return;
    navTo({ to: backTarget() });
  }

  var resizeTimer = null;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(drawAll, 150);
  }

  function ensureRoot() {
    root = document.getElementById('page-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'page-root';
      root.hidden = true;
      (document.getElementById('app') || document.body).appendChild(root);
    }
    if (!bound) {
      root.addEventListener('click', onClick);
      root.addEventListener('input', onInput);
      root.addEventListener('change', onInput);
      root.addEventListener('keydown', onKey);
      root.addEventListener('keyup', function (e) { e.stopPropagation(); });
      bound = true;
    }
  }

  function open(name, opts) {
    opts = opts || {};
    var section = opts.section ? String(opts.section) : '';
    if (name === 'journey') { name = 'answers'; section = section && section !== 'map' ? section : 'flow'; }
    name = isPage(name) ? name : 'answers';
    ensureRoot();
    if (current === name && !root.hidden) {
      if (section) goSection(section, true);
      return;
    }
    if (!current || root.hidden) {
      var s = get('screen', null);
      if (s && s !== 'page') prevScreen = s;
    }
    aiFinish();
    clearTimers();
    current = name;
    if (name === 'operator' && section) { opView = normView(section); editing = null; }
    root.hidden = false; // 먼저 보이게 해야 차트가 실제 폭을 잰다
    render();
    window.addEventListener('resize', onResize);
    var sc = scroller();
    if (sc) {
      sc.scrollTop = 0;
      try { sc.focus({ preventScroll: true }); } catch (e) { sc.focus(); }
    }
    if (name !== 'operator' && section) goSection(section, false);
  }

  function close() {
    if (!root) return;
    aiFinish();
    clearTimers();
    window.removeEventListener('resize', onResize);
    if (!root.hidden) root.hidden = true; // main 이 먼저 숨겼으면 다시 건드리지 않는다(관찰자에게 두 번 알리지 않게)
    root.innerHTML = '';
    current = null;
  }

  function isOpen() { return !!(root && !root.hidden && current); }

  // 페이지를 여는 nav 를 main 보다 먼저 들어 '돌아갈 화면'을 기억한다(core 는 pages 보다 먼저 로드된다)
  if (typeof DL.on === 'function') {
    DL.on('nav', function (p) {
      if (!p || !isPage(p.to) || isOpen()) return;
      var s = get('screen', null);
      if (s && s !== 'page') prevScreen = s;
    });
  }

  DL.Pages = { open: open, close: close, isOpen: isOpen };
})();
