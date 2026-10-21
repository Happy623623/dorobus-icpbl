/* pages.js — 멘토님 질문별 답 · 운영자 화면(고장 공방)   주인: D
 *
 * 계약 (SPEC 9절)
 *   DL.Pages.open('answers' | 'operator', { section })  #page-root 에 그리고 보이게 한다
 *   DL.Pages.close()                                    숨기고 비운다(타이머·리스너 정리)
 *   DL.Pages.isOpen()                                   boolean
 * section
 *   answers : c1019 · problem · q1 · q2 · q3 · q3b · q3c · q4 · q4b · metrics · confirm
 *   operator: ai · faults · kids · templates · stats · rewards
 * 고장 목록(SPEC 13-6): DL.FAULTS.list() 가 있으면 그것, 없으면 DL.FAULTS 의 고장 객체 + DL.state.pool(id 또는 객체).
 * 이동: 버튼은 nav 이벤트만 보낸다({to:'island', focus:'wheel'} 등). 화면 전환은 main 이 한다.
 * 글: 합니다체(아이에게 보이는 고장 문장만 해요체). 이야기 선(SPEC 11절)을 지킨다 —
 *     금지 낱말은 아래 검사기 목록(STORY)에만 있고 화면에 목록으로 내보내지 않는다.
 * 숫자: 기획/17 의 숫자만 쓴다. 통계는 '예시 데이터'라고 밝힌다.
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
  var CONCEPT = { // 기획/17 5절 표
    wheel: ['LED·저항·디지털 출력', '모터·PWM', '조도 센서'],
    coaster: ['스위치·LED', '모터·근접 센서', '여러 출력·반복'],
    harmonia: ['부저·tone', '배열·반복', '여러 출력']
  };
  var STAR_HINT = { 1: '한쪽에 하나, 연습용(혼자도 풂)', 2: '양쪽에 하나씩', 3: '양쪽에 하나씩 + 값 맞추기' };
  function stars(n) { return '★' + n; }

  /* 옆으로 잇기 6기계 — 커리큘럼 레벨·개념 (기획/21 3절 · SPEC 13-1). kit 이 없으면 아직 판 틀이 없다(장소·설계만). */
  var MACHINE_ALL = { wheel: '관람차', coaster: '롤러코스터', harmonia: '하모니아', safari: '사파리 도로 카', tree: '홀로그램 고목', stage: '그랜드 스테이지' };
  var LEVELED = {
    wheel:    { kit: 'light', level: 3, concept: '조도센서 회로',       dimc: '메이킹', place: '관람차 언덕' },
    coaster:  { kit: 'ir',    level: 5, concept: '적외선 센서와 조건문', dimc: '컴퓨팅', place: '정비동' },
    harmonia: { kit: 'sonar', level: 1, concept: '초음파로 거리 재기',  dimc: '메이킹', place: '중앙 광장' },
    safari:   { kit: 'ir',    level: 5, concept: '적외선 센서와 조건문', dimc: '컴퓨팅', place: '운전면허 시험장' },
    tree:     { kit: null,    level: 7, concept: 'API · JSON',          dimc: '디지털', place: '중앙 광장' },
    stage:    { kit: null,    level: 8, concept: '조명 · 키프레임',      dimc: '디지털', place: '그랜드 스테이지' }
  };
  var SRC_NAME = { company: '회사', ai: 'AI', kid: '아이' };

  /* 고장 목록 — DL.FAULTS(B1) 와 DL.state.pool(C) 을 방어적으로 합친다. pool 은 id 목록이거나 객체 목록일 수 있다. */
  function faultById(id) {
    var F = DL.FAULTS || {};
    try { if (typeof F.get === 'function') { var g = F.get(id); if (g) return g; } } catch (e) { /* 없으면 아래 */ }
    var v = F[id];
    return v && typeof v === 'object' ? v : null;
  }
  function allFaults() {
    var F = DL.FAULTS || {};
    var arr = [];
    try {
      arr = typeof F.list === 'function' ? (F.list() || []) :
        Object.keys(F).map(function (k) { return F[k]; }).filter(function (f) { return f && typeof f === 'object' && f.id; });
    } catch (e) { arr = []; }
    var pool = get('pool', []);
    if (!Array.isArray(pool)) pool = [];
    var seen = {}, out = [];
    function add(f) { if (f && typeof f === 'object' && f.id && !seen[f.id]) { seen[f.id] = 1; out.push(f); } }
    arr.forEach(add);
    pool.forEach(function (p) { add(typeof p === 'string' ? faultById(p) : p); });
    return out;
  }
  function inPool(id) {
    var pool = get('pool', []);
    return Array.isArray(pool) && pool.some(function (p) { return p === id || (p && p.id === id); });
  }
  function levelText(f) { return f && +f.level ? 'L' + (+f.level) : '—'; }
  function conceptText(f) {
    if (f && f.concept && f.concept.name) return f.concept.name;
    if (f && Array.isArray(f.concepts) && f.concepts.length) return f.concepts.join(' · ');
    return '—';
  }
  function srcKind(f) {
    var k = f && f.author && f.author.kind;
    if (SRC_NAME[k]) return k;
    if (f && typeof f.source === 'string' && /^(llm|ai)/i.test(f.source)) return 'ai';
    return 'company';
  }
  function srcHTML(f) {
    var k = srcKind(f);
    var who = k === 'kid' && f.author && f.author.name ? ' · ' + esc(f.author.name) : '';
    return '<span class="op-src is-' + k + '">' + SRC_NAME[k] + '</span>' + (who ? '<span class="op-sub">' + who.slice(3) + '</span>' : '');
  }
  function machineAny(m) { return MACHINE_ALL[m] || MACHINE[m] || m || '—'; }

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
    q4b: '만약 미니게임에 들어가는 컨텐츠라면 강의에 연결되는 부분은 없어져야하겠죠.',
    c1019: '방향 잘 잡으신 것 같습니다. 지금 주신 예시 외적으로도 계속해서 업그레이드하면서 얻는 재미와 보상이 극대화 되도록 설계 부탁드릴게요!'
  };
  var WHO = '멘토님 답장, 10월 12일';

  function cite(l) { return '<span class="pg-cite">[' + l + ']</span>'; }
  function ours() { return '<span class="pg-cite">우리 설정</span>'; }

  function see(label, payload, toastText) {
    return '<button type="button" class="pg-see" data-nav="' + navAttr(payload) + '"' + (toastText ? ' data-toast="' + esc(toastText) + '"' : '') + '>' +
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

  function answersHTML() {
    var ws = wheelState();
    var wheel = wheelSVG(ws);
    var online = get('online', 23);
    var h = [];

    /* 머리 */
    h.push(
      '<header class="ans-head">' +
        '<p class="ans-head__meta">㈜도로 콘텐츠 개발팀장님의 10월 12일 답장에 데베이야 팀이 드리는 답 (10월 19일)</p>' +
        '<h1 class="ans-head__title" id="pg-top-h">멘토님 질문별 답</h1>' +
        '<p class="ans-head__lede">마이룸 포털 너머 ‘가상의 섬’에서, 처음 만난 두 아이가 손(회로)과 코드로 나눠 고장 하나를 함께 고치면, 그 불이 접속한 모두의 화면에서 동시에 켜지고, 모두의 불이 모이면 관람차가 단계마다 새로 할 수 있는 것을 엽니다.</p>' +
        '<p class="ans-head__how">‘머릿속에 그려지지 않는다’는 말씀에 글 대신 직접 눌러 보는 완성본으로 답합니다. 답마다 있는 <b>직접 보기</b>를 누르면 그 장면으로 바로 갑니다. 대괄호 속 [L000]은 웹툰 이야기책 원문의 줄 번호입니다.</p>' +
        '<ol class="ans-index" aria-label="네 질문과 한 줄 답">' +
          idx('q1', '①', '웹툰에 위배되지 않게', '웹툰 5장의 ‘가상의 섬’을 그대로 쓰고, 비밀은 건드리지 않습니다') +
          idx('q2', '②', '도로버스 어느 파트에', '마이룸입니다. 파란 포털 너머가 가상의 섬입니다') +
          idx('q3', '③', '관람차에 어떻게 기여하나, 올리면 뭐가 좋나, 여럿이 하나', '고장 하나가 전구 하나입니다. 단계마다 탈 것과 갈 곳이 열리고, 둘이 고쳐 모두가 함께 올립니다') +
          idx('q4', '④', '재미와 보상, 강의 연결', '핵심 재미는 협동입니다. 보상은 한 판부터 시즌까지 나눠 남기고, 게임 중에 강의는 띄우지 않습니다') +
        '</ol>' +
        '<p class="ans-head__how">10월 19일 회사 답의 숙제 네 개(섬 컨셉 · 매칭과 음성 · 업그레이드 보상 · 처음 배우는 아이)에 대한 답은 <button type="button" class="pg-link" data-goto="c1019">바로 아래 ‘회사 10/19 답에 답하기’</button>에 있습니다.</p>' +
      '</header>'
    );

    /* 회사 10/19 답에 답하기 (자료/회사-답변-2026-10-19.md · 기획/19 · 기획/21) */
    h.push(sec('c1019', ask('10/19', '회사 2차 답', Q.c1019, '회사 답, 10월 19일'),
      '<h2 id="pg-c1019-h">회사 10/19 답에 답하기</h2>' +
      '<p>“방향 잘 잡으신 것 같습니다”, “열어서 해봤는데 재밌네요”라는 답과 함께 숙제 네 개를 받았습니다. 넓히기보다 이 네 곳을 메웠습니다. 고장은 이제 DLS 커리큘럼 레벨의 핵심 배움에 붙고, 말씀대로 “수업에서 배운 개념 활용 정도로” 씁니다. 개념 시험이 되지 않게, 모르는 채로도 풀리게 짰습니다.</p>' +
      table(['회사 숙제', '우리 답', '어디서 보나'], [
        ['① 섬 컨셉 참고<span class="ans-q">“도로랜드 섬 컨셉을 보실 수 있습니다”</span>',
          '회사 섬 지도의 이름과 방향을 그대로 씁니다. 관람차는 가장 높은 관람차 언덕 위, 롤러코스터 점검대는 정비동, 하모니아는 중앙 광장에 둡니다. 섬은 같게 두고, 아이가 하는 일(함께 고치기)만 다르게 했습니다.',
          see('관람차 언덕', { to: 'island', focus: 'wheel' })],
        ['② 매칭 · 음성<span class="ans-q">“매칭시스템으로 팀을 이루나요?”</span>',
          '[짝 찾기]를 누르면 같은 고장을 기다리는 아이와 묶습니다. 이 개념을 배운 아이와 아직 안 배운 아이를 먼저 묶고, 30초 안에 짝이 없으면 내 쪽만 고쳐 두는 ‘이어 하기’로 넘깁니다. 처음 만난 아이끼리는 음성을 켜지 않고 가리키기 · 빠른 말 · 채팅으로 풀리게 고장을 짭니다.',
          see('같은 판 함께 고치기', { to: 'island', focus: 'coaster' })],
        ['③ 업그레이드 재미 · 보상 극대화<span class="ans-q">“업그레이드하면서 얻는 재미와 보상이 극대화 되도록”</span>',
          '위로 키우지 않고 옆으로 잇습니다. 관람차 → 롤러코스터 → 하모니아 → 사파리 도로 카 → 홀로그램 고목 → 그랜드 스테이지. 6기계 × 3단계 = 주간 목표 18개라 12주 시즌 안에 바닥나지 않습니다. 매일은 오늘의 고장 3개(복습 · 미리 보기 · 친구가 낸 고장)와 밤사이 소식이 바뀝니다.',
          see('사파리 도로 카', { to: 'island', focus: 'safari' })],
        ['④ 처음 배우는 아이<span class="ans-q">“수업을 아직 진행하지 않아 … 무지한 아이들을 위한 부분”</span>',
          '판이 열릴 때 개념 카드 한 장(그림 + 한 문장 + 수업에서 배우는 레벨, 30초)이 뜨고, ★1은 혼자 하는 연습입니다. 짝은 배운 아이와 안 배운 아이를 먼저 묶습니다. 풀고 나면 그 개념 카드가 도감에 남고, DIMC 4역량 막대가 오릅니다.',
          see('개념 도감', { to: 'island' }, 'G를 누르면 도감이 열려요')]
      ], 'is-1019') +
      '<ul class="ans-lv" aria-label="이번에 판으로 만든 레벨 세 개">' +
        '<li><b class="pg-num">L3</b><span>관람차 · 조도센서 회로</span><em>메이킹</em></li>' +
        '<li><b class="pg-num">L5</b><span>롤러코스터 · 적외선 센서와 조건문</span><em>컴퓨팅</em></li>' +
        '<li><b class="pg-num">L1</b><span>하모니아 · 초음파로 거리 재기</span><em>메이킹</em></li>' +
      '</ul>' +
      '<p class="ans-note">지난 회신 4번에 ‘핀 · LED · 저항 · 부저’라고 쓴 것은 커리큘럼 맵을 보고 바로잡습니다. 키트는 초음파 피아노(L1) · 스마트 무드등(L3) · IR 자동차(L5)에 맞췄고, 코드 손은 엔트리 모양 블록입니다. 레벨 안 12주의 주차 순서와 도로버스가 아이의 지금 레벨을 아는지는 회사에 여쭙니다.</p>'
    ));

    /* 문제 */
    h.push(sec('problem', ask('문제', '문제 정의', Q.problem, WHO),
      '<h2 id="pg-problem-h">수업 없는 날에도 아이가 스스로 다시 오게</h2>' +
      '<p>DLS 수업은 주 1회라 아이들이 도로버스에 들어오는 날이 많지 않습니다. IC-PBL 안내서는 마지막 장을 이 문장으로 끝냅니다.</p>' +
      '<p class="ans-pull">“수업이 끝난 뒤에도 불이 꺼지지 않는 도로버스를 만들어 주세요.”</p>' +
      '<p>우리는 이 문장을 장치로 옮겼습니다. 아이들이 둘씩 고장을 고칠 때마다 관람차에 전구가 하나씩 켜지고, 그 불은 접속한 모두의 화면에 함께 켜집니다. 아래 답은 멘토님 질문 순서대로 근거(①②)에서 설계(③④)로, 그다음 지표와 확인받을 것으로 이어집니다.</p>'
    ));

    /* ① 웹툰 */
    h.push(sec('q1', ask('①', '근거 · 세계관', Q.q1, WHO),
      '<h2 id="pg-q1-h">웹툰 5장에 나오는 ‘가상의 섬’을 그대로 씁니다</h2>' +
      '<p>웹툰 이야기책 원문(1~5장)을 처음부터 다시 읽었습니다. 5장의 가상의 섬은 진짜 섬을 그대로 옮긴 디지털 트윈이고, 그 자체가 메타버스입니다. 비밀은 이 장치를 만든 목적에 있지 장치 자체에 있지 않아서, 장치만 빌려 씁니다.</p>' +
      table(['원문 (5장)', '완성본에서'], [
        ['“지금의 섬을 그대로 옮겨놓은 가상의 섬” ' + cite('L1867'), '마이룸 포털 너머의 3D 공간'],
        ['“진짜 섬에서는 단 한 번도 해볼 수 없는 실패를, 가상의 섬에서는 몇 번이고” ' + cite('L1988'), '틀려도 깎이는 것이 없습니다. 아이가 고쳐 봐도 되는 이유입니다'],
        ['“두 명씩 짝을 지어” ' + cite('L1883') + ', ‘가상 시험’ 버튼과 “가상 시험 12회차” ' + cite('L1939·L1990'), '2인 1조, [가상 시험] 버튼과 회차'],
        ['“이제 진짜 섬이 바뀌면 이쪽도 같이 바뀝니다” ' + cite('L1935'), '한 아이가 켠 불이 모두의 화면에 켜집니다']
      ], 'is-quotes is-pairs') +
      '<h3 class="ans-h3">위배되지 않는 선 6개</h3>' +
      '<ol class="ans-lines">' +
        '<li><b>비밀은 쓰지 않습니다.</b> 원문과 대조해 건드리면 안 되는 비밀·설정 19개를 목록으로 만들었고, 모든 글과 고장 초안을 그 목록으로 검사합니다.</li>' +
        '<li><b>고장 원인은 원문의 평범한 말로만 씁니다.</b> “잘못 연결된 곳” ' + cite('L174') + ', “헐거워진” ' + cite('L414') + ' 정도입니다. 날씨나 누구의 탓으로 만들지 않습니다.</li>' +
        '<li><b>업그레이드는 키우기가 아니라 잇기입니다.</b> “태양광을 만들어 나무와 식물에게 물을” ' + cite('L77') + ', “빛은 사파리와 하모니아, 광장과 길 사이를 부드럽게 이었다” ' + cite('L2307') + '. 더 크게, 더 강하게는 만들지 않습니다.</li>' +
        '<li><b>인물에게 새 대사를 주지 않습니다.</b> 섬에서 말하는 것은 전광판과 아이들뿐입니다. 네이티는 고치기 판 옆에서 말 대신 색으로 감정만 드러냅니다(하늘 평온, 초록 호기심, 노랑 긴장, 흰색 조화) ' + cite('L11') + '.</li>' +
        '<li><b>시점을 정하지 않습니다.</b> 이야기의 몇 장 뒤라고 말하지 않습니다.</li>' +
        '<li><b>아이는 이름 없는 사람입니다.</b> 직업이나 소속을 붙이지 않고 이름(예: 지안)으로만 부릅니다. 첫 문구도 받는 이가 ‘당신’인 원문 초대 카드 문장입니다. “당신만의 특별한 모험이 시작됩니다.” ' + cite('L30') + '</li>' +
      '</ol>' +
      '<p class="ans-note">5장의 장치를 메타버스 공간 설정으로 써도 되는지는 <button type="button" class="pg-link" data-goto="confirm">회사에 확인받을 것</button> 1번으로 남겼습니다.</p>' +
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
        '<li><b>가상의 섬</b><span>해 질 녘 광장, 같은 채널 아이들</span></li>' +
        '<li><b>점검대</b><span>빈자리에 앉으면 고치기 판이 열립니다</span></li>' +
      '</ol>' +
      table(['도로버스에 이미 있는 것 (그대로 씁니다)', '새로 얹는 것'], [
        ['마이룸 3D 방, 채팅, 참가자 수', '포털 너머 가상의 섬(같은 채널이 함께 쓰는 3D 공간)'],
        ['랭킹 R, 칭호북 T, 인벤토리 I', '그 안에 담기는 칭호 4개, 시즌 기념물, 순위별 이름표'],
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
      '<p>둘이 고쳐 ‘가상 시험’을 통과하면 그 전구가 켜지고 두 사람의 이름이 새겨집니다. 눌러 보면 “지안 · 민서 · 10월 19일”처럼 보입니다. 한 줄 10개가 다 켜지면 그 줄 끝 곤돌라에 불이 들어오고, 채팅과 전광판에 알림이 뜹니다.</p>' +
      '<p>진행은 전체 공동입니다. 모든 채널의 기록이 한 관람차에 모입니다. 실제 운영에서는 목표 수를 <b>주간 접속 인원 × 1.5</b>로 자동 조정해 한 단계가 1~2주에 끝나게 합니다(시범 뒤 조정).</p>' +
      seeRow([see('관람차 3번 줄 고치기', { to: 'island', focus: 'wheel' })])
    ));

    /* ③ 업그레이드 */
    h.push(sec('q3b', ask('③', '설계 · 업그레이드', Q.q3b, WHO),
      '<h2 id="pg-q3b-h">단계마다 새로 할 수 있는 것이 생깁니다</h2>' +
      '<p>셀만 주지 않습니다. 단계가 차면 섬이 바뀌고, 바뀐 섬에서 아이가 새로 할 수 있는 일이 생깁니다.</p>' +
      table(['단계', '다 차면 모두에게', '아이가 새로 할 수 있는 것'], [
        ['<span class="ans-stage"><b class="pg-num">1</b> 불</span>', '밤에 관람차가 빛납니다. “관람차와 빌딩에 하나둘 불이 들어왔다.” ' + cite('L432'), '마이룸 창밖으로도 보입니다'],
        ['<span class="ans-stage"><b class="pg-num">2</b> 돌기</span>', '관람차가 천천히 돕니다 ' + cite('L811'), '<b>직접 탑니다.</b> 꼭대기에서 섬 전체와 오늘의 고장 위치가 보이고, 꼭대기 사진을 마이룸 액자로 겁니다'],
        ['<span class="ans-stage"><b class="pg-num">3</b> 잇기</span>', '태양광 판이 펴지고 나무와 식물에 물이 갑니다 ' + cite('L77'), '<b>사파리 길이 열립니다.</b> 새 구역과 새 고장이 생깁니다 ' + ours()],
        ['<span class="ans-stage">그다음</span>', '위로 키우지 않습니다', '옆으로 넓힙니다. 다른 기계, 다음 시즌']
      ], 'is-stages') +
      '<p>시즌이 끝나면 기여도와 순위는 초기화하고, 살린 외관은 그대로 둡니다. 다음 시즌엔 다른 기계의 다음 단계가 열리고, 다 살린 기계에도 점검 고장(★1·★2)은 매일 생깁니다.</p>' +
      '<p class="ans-tip">완성본 오른쪽 아래 <b>시연 도구</b>의 ‘일주일 뒤’를 누르면 단계가 하나씩 넘어갑니다.</p>' +
      seeRow([see('관람차 단계', { to: 'island', focus: 'wheel' }), see('잠긴 사파리 문', { to: 'island', focus: 'safari' })])
    ));

    /* ③ 여럿이 */
    h.push(sec('q3c', ask('③', '설계 · 여럿이', Q.q3c, WHO),
      '<h2 id="pg-q3c-h">예. 공간은 함께, 고장은 둘이, 진행은 모두가 합니다</h2>' +
      '<dl class="ans-scale">' +
        '<div><dt class="pg-num">최대 30명</dt><dd><b>공간</b> 같은 채널 아이들이 함께 걷고, 채팅하고, 감정표현을 합니다.</dd></div>' +
        '<div><dt class="pg-num">2명</dt><dd><b>고장</b> 회로 담당과 코드 담당이 같은 판을 보고 각자 자기 쪽만 만집니다. 측정기는 하나라 건네줘야 합니다.</dd></div>' +
        '<div><dt class="pg-num">모두</dt><dd><b>진행</b> 누가 켜도 모두의 화면에 켜지고, 모든 채널의 불이 한 관람차에 모입니다.</dd></div>' +
      '</dl>' +
      '<p><b>말해야 풀립니다.</b> 고장은 회로 쪽과 코드 쪽에 걸쳐 숨습니다. 코드는 5번 핀인데 선은 3번 핀에 꽂혀 있고 LED는 거꾸로인 식입니다. 답이 둘일 때도 있어서(선을 5번으로 옮기거나, 코드를 3번으로 바꾸거나) 둘이 정해야 합니다. 새 고장이 한 사람만으로 풀리지 않는지는 <button type="button" class="pg-link" data-nav="' + navAttr({ to: 'operator', section: 'ai' }) + '">운영자 화면의 자동 검사</button>가 확인합니다. 소통은 가리키기, 빠른 말, 마이룸 큰 채팅으로 하고 음성은 쓰지 않습니다.</p>' +
      '<p><b>혼자일 때.</b> [도와줘]를 띄우면 같은 채널 아이들에게 보입니다. 30초 안에 짝이 없으면 ‘이어 하기’로 내 쪽만 고쳐 두고 일어납니다. 다음에 앉은 아이가 나머지를 고치면 둘 다 기록을 받습니다. 원문의 “교대로 화면을 지켰다” ' + cite('L2092') + '와 같은 방식입니다.</p>' +
      seeRow([see('민서의 [도와줘]', { to: 'island', focus: 'wheel' }), see('롤러코스터를 고치는 다른 짝', { to: 'island', focus: 'coaster' })])
    ));

    /* ④ 재미·보상 */
    h.push(sec('q4', ask('④', '설계 · 재미와 보상', Q.q4 + '…', WHO),
      '<h2 id="pg-q4-h">핵심 재미는 협동입니다. 말해야 풀리고, 고치면 모두 앞에서 켜집니다</h2>' +
      '<p>협동을 받쳐 주는 재미는 다섯 가지입니다. 즉시 결과(모두 앞에서 불이 켜짐), 남이 봄(이름 새긴 전구와 전광판), 다음 목표가 보임(88/120, 곤돌라 9/10), 난이도와 보상의 비례(★), 탈 것과 갈 곳이 열림.</p>' +
      '<h3 class="ans-h3">보상은 언제, 어디에 남나</h3>' +
      table(['언제', '나', '함께', '섬에 남는 것'], [
        ['한 판', '시험 기록 1장, 기여도 +10/20/30(★), 셀 +30', '짝의 이름이 내 기록에, 내 이름이 짝 기록에', '전구 하나와 내 이름'],
        ['하루', '그날의 고장(매일 아침 전광판)', '[도와줘]에 응해 준 횟수', '줄이 다 켜지면 곤돌라'],
        ['한 주', '칭호북 칭호: 첫 불을 켠 사람, 함께 고친 사람 5명, 끝까지 시험한 사람, ★3을 푼 사람', '단계가 열린 날 모두에게 알림', '관람차 단계'],
        ['시즌 (12주)', '이름 새긴 기념물 “관람차 미니어처 · 2026 가을 · 지안이 켠 3번 줄”, 내 방 선반에', '랭킹 순위별 이름표(상위 10% 금빛, 30% 은빛, 참여 전원 기념물)', '다음 시즌에도 그대로인 외관']
      ], 'is-rewards') +
      '<h3 class="ans-h3">셀 흐름: 새로 얻는 곳과 새로 쓰는 곳</h3>' +
      '<div class="ans-ledger">' +
        '<div class="ans-ledger__col"><p class="ans-ledger__h">얻기</p>' +
          '<p class="ans-ledger__row"><span class="pg-num">+30</span><span>한 판 통과마다, 하루 3판까지</span></p>' +
          '<p class="ans-ledger__row is-sum"><span class="pg-num">90</span><span>하루 최대. 그 뒤엔 보상 없는 연습 시험(도와주면 상대가 보상을 받음)</span></p>' +
        '</div>' +
        '<div class="ans-ledger__col"><p class="ans-ledger__h">쓰기 ' + ours() + '</p>' +
          '<p class="ans-ledger__row"><span class="pg-num">30</span><span>내 전구 색 바꾸기(모두가 봄)</span></p>' +
          '<p class="ans-ledger__row"><span class="pg-num">50</span><span>꼭대기 사진 인화(2단계부터, 마이룸 액자)</span></p>' +
          '<p class="ans-ledger__row"><span class="pg-num">200</span><span>‘도로랜드 창문’ 가구(마이룸 창밖에 섬의 실제 불빛)</span></p>' +
        '</div>' +
      '</div>' +
      '<p><b>셀로 진행을 사지 못합니다.</b> 전구는 고쳐야만 켜집니다.</p>' +
      '<p class="ans-cut"><span class="ans-cut__k">버린 것</span><s>뽑기</s><s>연속 출석 손실</s><s>먼저 온 사람만 보상</s><s>셀로 진행 사기</s><s>배신자 역할</s></p>' +
      '<p><b>과몰입과 안전.</b> 보상은 하루 3판까지이고, 30분이 지나면 ‘오늘 켠 불’ 요약과 함께 쉬기를 안내합니다. 채팅은 마이룸 규칙 그대로에 전화번호, 아이디, 주소를 가립니다. 비슷한 나이끼리 채널을 묶고 신고할 수 있습니다.</p>' +
      seeRow([see('칭호북·랭킹·인벤토리 (마이룸에서 T·R·I)', { to: 'room' })])
    ));

    /* ④ 강의 연결 */
    h.push(sec('q4b', ask('④', '설계 · 강의 연결', Q.q4b, WHO),
      '<h2 id="pg-q4b-h">뺍니다. 게임 중에 강의는 뜨지 않습니다</h2>' +
      '<p>배운 것(핀, LED, 저항, 부저, 모터, 센서)은 고장 안에서 다시 씁니다. 막히면 짝과 네이티가 돕습니다. 네이티는 말하지 않고 색으로만 반응합니다. 시험에 떨어져도 깎이는 것 없이 회차만 오르고, 확인 신호 줄(코드, 연결, 부품, 출력)에서 어디서 멈췄는지 보입니다.</p>' +
      '<h3 class="ans-h3">완성본에서 직접 풀 수 있는 고장 3개</h3>' +
      table(['고장', '난이도', '회로 쪽', '코드 쪽'], [
        ['관람차 3번 줄 마지막 전구', '★2', 'LED가 거꾸로, 선은 D3', '<code>pinMode</code>·<code>digitalWrite</code>가 5번 핀'],
        ['롤러코스터 2번 신호등', '★1', 'GND 선이 빠짐', '고칠 것 없음(혼자 푸는 연습)'],
        ['하모니아 첫 음', '★3', '부저가 거꾸로', '<code>digitalWrite</code>를 <code>tone(6, 262)</code>로, 명령과 주파수 둘']
      ], 'is-faults') +
      '<p class="ans-legend">★1 한쪽에 하나(연습, 혼자도 풂) · ★2 양쪽에 하나씩 · ★3 양쪽에 하나씩 + 값 맞추기</p>' +
      '<p>세 기계 × 3단계마다 다시 쓰는 수업 개념을 정해 두었습니다. 관람차는 LED·저항·디지털 출력에서 모터·PWM, 조도 센서로 갑니다. 회차별 수업 개념 목록을 받으면 고장 틀을 그 순서에 맞춥니다(확인받을 것 3번).</p>' +
      seeRow([see('하모니아 첫 음 고치기', { to: 'island', focus: 'harmonia' })])
    ));

    /* 지표 */
    h.push(sec('metrics', ask('지표', '검증', '지표(재접속·체류 시간·셀 사용)를 정하고 검증', '평가 기준 ‘체계성’'),
      '<h2 id="pg-metrics-h">다시 오는지, 끝까지 하는지, 셀이 도는지 잽니다</h2>' +
      table(['지표', '정의', '목표 (가설)'], [
        ['수업 없는 날 접속', '주 1회 수업 외 접속일', '주 2일 이상인 아이 40%'],
        ['한 판 완료율', '앉은 판 중 통과', '70%'],
        ['짝 만남', '30초 안에 짝이 생긴 비율', '60% (모자라면 이어 하기)'],
        ['셀 순환', '이번 주 얻은 셀 중 쓴 비율', '50%'],
        ['체류', '하루 접속 시간', '10~20분 (넘기면 과몰입 안내)']
      ], 'is-metrics') +
      '<p>검증은 세 걸음입니다. 체험판 학생 계정 2개로 짝 고치기를 시연하고, 반 하나(5~10명)로 2주 시범을 한 뒤, 위 지표를 잽니다. 운영자 화면의 통계가 같은 지표를 보여 줍니다(예시 데이터).</p>' +
      '<div class="ans-see"><button type="button" class="pg-btn" data-nav="' + navAttr({ to: 'operator', section: 'stats' }) + '">운영자 화면에서 통계 보기</button></div>'
    ));

    /* 확인받을 것 */
    h.push(sec('confirm', ask('확인', '회사에 여쭐 것', null, null),
      '<h2 id="pg-confirm-h">회사에 확인받고 싶은 판단 세 가지</h2>' +
      '<ol class="ans-confirm">' +
        '<li>5장 소설의 ‘가상의 섬’을 메타버스 공간 설정으로 써도 될까요? 목적과 비밀은 쓰지 않습니다.</li>' +
        '<li>아이는 직업 없는 ‘도로랜드에 있는 이름 없는 사람’으로 두려 합니다. 안내서의 ‘신입사원’과 나눠도 될까요?</li>' +
        '<li>회차별 수업 개념 목록을 받을 수 있을까요? 고장 틀을 그 순서에 맞추겠습니다.</li>' +
      '</ol>'
    ));

    /* 끝 */
    h.push(
      '<footer class="ans-foot">' +
        '<h2 class="ans-foot__h">완성본 안내</h2>' +
        '<p>가상 친구 6명(민서, 하준, 서윤, 도윤, 예린, 지호)은 컴퓨터가 움직입니다. 실제 서비스에서는 진짜 아이들입니다. 화면 속 숫자는 예시입니다.</p>' +
        '<p>오른쪽 아래 시연 도구로 시간을 넘길 수 있습니다. 다음 날, 일주일 뒤(단계 완성), 시즌 끝, 처음부터.</p>' +
        '<div class="ans-see">' +
          '<button type="button" class="pg-btn" data-nav="' + navAttr({ to: 'dashboard' }) + '">대시보드부터 직접 해 보기</button>' +
          '<button type="button" class="pg-btn is-quiet" data-tab="operator">운영자 화면 보기</button>' +
        '</div>' +
      '</footer>'
    );

    return '<div class="pg-scroll" data-scroll tabindex="-1"><article class="ans-sheet" aria-labelledby="pg-top-h">' + h.join('') + '</article></div>';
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
    { id: 'kids', label: '아이가 낸 고장' },
    { id: 'templates', label: '고장 틀' },
    { id: 'stats', label: '통계' },
    { id: 'rewards', label: '보상 설정' }
  ];
  var VIEW_ALIAS = { tomorrow: 'faults', today: 'faults', list: 'faults', template: 'templates', reward: 'rewards', make: 'ai', kid: 'kids', authored: 'kids' };
  function normView(v) { v = VIEW_ALIAS[v] || v; return VIEWS.some(function (x) { return x.id === v; }) ? v : 'ai'; }
  var opView = 'ai';

  /* ── 미리 만들어 둔 AI 초안 3개 — 키트 light(L3) · ir(L5) · sonar(L1), 기획/21 3절 ──
     실제 생성은 파이썬 고장공방(AI+X 기말)이 고장 JSON v2(SPEC 13-1)로 쓰고, 판정은 node tools/judge.mjs 하나로 한다.
     이 화면은 그 결과를 운영자가 받아 검사하고 올리는 자리를 보여 준다.
     자동 검사 '한 사람만으로는 못 푼다' = 한쪽 담당이 자기 쪽만 다 고쳤을 때 가상 시험 4칸(코드 → 연결 → 부품 → 출력) 중
     앞에서부터 몇 칸까지 초록이 되는가. 4칸 다 가면 혼자 풀리는 고장이라 ★2 이상으로 못 올린다.
     셋째 초안의 원인 문장은 일부러 날씨 낱말을 넣어 둔 것이다(검사 ③이 잡고 고쳐 쓰는 장면). */
  var DRAFTS = [
    {
      machine: 'wheel', kit: 'light', stage: 1, star: 2,
      title: '관람차 언덕 조명이 밤이 돼도 안 켜져요',
      cause: '바닷바람에 흔들려 헐거워진 조명을 다시 끼우다가 잘못 연결된 곳이 생겼어요.',
      circuit: '조명 LED가 거꾸로 꽂혀 있어요(긴 다리가 GND 쪽). 조도센서 선은 A0에 맞게 꽂혀 있어요.',
      code: '빛 값 ← 빛 읽기 (A0)\n만약 빛 값 (보다 크면) (300) 이면\n    (켜기) (D3)\n아니면\n    (끄기) (D3)',
      codeNote: '‘보다 크면’이라 낮에 켜지고 밤에 꺼져요.',
      answer: 'LED를 바로 꽂고, 조건을 ‘보다 작으면’으로 바꿔요',
      native: '조명 근처를 오래 보면 초록, ‘보다 크면’인 채로 시험하면 노랑, 다 맞으면 흰색',
      sim: '밤(빛 값 120)엔 켜지고 낮(빛 값 800)엔 꺼지면 4칸 모두 통과',
      solo: '회로만 고치면 0/4칸, 코드만 고치면 2/4칸',
      level: '양쪽에 하나씩 → ★2'
    },
    {
      machine: 'coaster', kit: 'ir', stage: 1, star: 2,
      title: '롤러코스터 신호등이 열차를 못 봐요',
      cause: '레일 옆 적외선 센서 선이 헐거워져 다시 꽂다가 한 칸 옆 핀에 잘못 연결된 곳이 생겼어요.',
      circuit: '센서 신호선이 D5에 꽂혀 있어요. 코드는 4번 핀을 읽어요.',
      code: '감지 ← 적외선 읽기 4\n만약 감지가 (안 됨) 이면\n    (켜기) (D6)\n아니면\n    (끄기) (D6)',
      codeNote: '조건이 거꾸로라 열차가 없을 때 신호가 켜져요.',
      answer: '센서 선을 D4로 옮기고, 조건을 ‘감지됨’으로 바꿔요',
      native: '센서 선 근처를 오래 보면 초록, ‘안 됨’인 채로 시험하면 노랑, 다 맞으면 흰색',
      sim: '열차가 지나갈 때 켜지고 없을 때 꺼지면 4칸 모두 통과',
      solo: '회로만 고치면 0/4칸, 코드만 고치면 1/4칸',
      level: '양쪽에 하나씩 → ★2',
      // 사파리 도로 카도 같은 ir 키트를 쓴다(기획/21 3절 4번). 기계만 바꿔 같은 틀로 찍는다.
      safari: {
        title: '사파리 도로 카가 STOP 앞에서 안 멈춰요',
        cause: '도로 카 앞 적외선 센서 선이 헐거워져 다시 꽂다가 한 칸 옆 핀에 잘못 연결된 곳이 생겼어요.',
        native: '도로 카 센서 쪽을 오래 보면 초록, ‘안 됨’인 채로 시험하면 노랑, 다 맞으면 흰색',
        sim: 'STOP 표지 앞에서 감지되면 멈춤 등이 켜지고, 없으면 꺼지면 4칸 모두 통과'
      }
    },
    {
      machine: 'harmonia', kit: 'sonar', stage: 1, star: 3,
      title: '하모니아 건반에 손을 대도 첫 음이 안 나요',
      cause: '번개가 친 뒤 부저 선이 헐거워진 곳이 있어요.',
      causeFix: '바닷바람에 흔들려 부저가 헐거워져, 다시 끼우다가 잘못 연결된 곳이 생겼어요.',
      circuit: '부저가 거꾸로 꽂혀 있어요. 초음파 센서 선은 D5에 맞게 꽂혀 있어요.',
      code: '거리 ← 초음파 읽기 5\n만약 거리 (보다 작으면) (5) 이면\n    소리 (D6) (라(440))',
      codeNote: '손을 7cm에 대면 5보다 커서 소리가 안 나요. 첫 음도 도가 아니라 라예요.',
      answer: '부저를 바로 꽂고, 거리 기준을 10으로, 음을 도(262)로 바꿔요',
      native: '부저 쪽을 보면 초록, 기준 5인 채로 시험하면 노랑, 다 맞으면 흰색',
      sim: '손을 7cm에 대면 도(262) 소리가 나면 4칸 모두 통과',
      solo: '회로만 고치면 0/4칸, 코드만 고치면 2/4칸',
      level: '양쪽에 하나씩 + 값 맞추기(거리 기준·음) → ★3'
    }
  ];
  var FIELDS = ['title', 'cause', 'circuit', 'code', 'codeNote', 'answer', 'native'];
  var CHECK_NAMES = ['정답이 있다', '한 사람만으로는 못 푼다', '이야기 선 통과', '난이도 추정'];

  var ai = { phase: 'idle', sel: { machine: 'wheel', stage: 1, star: 2 }, drafts: [], note: '', run: 0 };

  // 고른 기계의 초안을 맨 앞에. 사파리는 ir 초안을 사파리 글로 바꿔 쓴다.
  function draftSources(machine) {
    var lv = LEVELED[machine] || LEVELED.wheel;
    var list = DRAFTS.map(function (d) {
      if (machine === 'safari' && d.kit === 'ir' && d.safari) {
        var o = Object.assign({}, d, d.safari, { machine: 'safari' });
        delete o.safari;
        return o;
      }
      return d;
    });
    var first = list.filter(function (d) { return lv.kit && d.kit === lv.kit; });
    return first.concat(list.filter(function (d) { return first.indexOf(d) < 0; }));
  }

  function newDraft(src, i) {
    var out = {};
    FIELDS.forEach(function (f) { out[f] = ''; });
    return { i: i, src: src, out: out, checks: ['wait', 'wait', 'wait', 'wait'], hits: [], shown: false,
      uploaded: false, discarded: false, fixed: false, fixing: false };
  }
  function draftText(d) { return FIELDS.map(function (f) { return d.out[f]; }).join(' '); }

  /* ── 내일 고장 · 고장 틀 · 보상 (이 화면 안에서만 바뀐다) ── */
  var tomorrow = [
    { id: 't1', title: '롤러코스터 5번 신호등이 열차를 못 봐요', machine: 'coaster', stage: 1, star: 1, source: '틀에서 찍음', cause: '헐거워진 센서 선',
      level: 5, concept: { name: '적외선 센서와 조건문' }, author: { kind: 'company' } },
    { id: 't2', title: '하모니아 둘째 음 (레 294Hz)', machine: 'harmonia', stage: 1, star: 3, source: '틀에서 찍음', cause: '잘못 연결된 곳',
      level: 1, concept: { name: '초음파로 거리 재기' }, author: { kind: 'company' } },
    { id: 't3', title: '관람차 언덕 12번 줄 조명', machine: 'wheel', stage: 1, star: 2, source: '틀에서 찍음', cause: '바닷바람에 선 하나가 헐거워져 다시 꽂다가 잘못 연결된 곳',
      level: 3, concept: { name: '조도센서 회로' }, author: { kind: 'company' } }
  ];
  var editing = null; // 수정 중인 내일 고장 id
  var tomorrowN = 3;

  var PINS = ['D2', 'D3', 'D4', 'D5', 'D6', 'D7'];
  var NOTES = [['도', 262], ['레', 294], ['미', 330], ['파', 349], ['솔', 392], ['라', 440], ['시', 494]];
  var TEMPLATES = [
    { id: 'wheel-1', machine: 'wheel', stage: 1, star: 2, concept: CONCEPT.wheel[0],
      circuit: 'LED가 거꾸로 꽂히고, 선이 코드와 다른 핀에 꽂힘', code: 'pinMode·digitalWrite의 핀 번호가 선과 다름',
      cause: '바닷바람에 선 하나가 헐거워져 다시 꽂다가 잘못 연결된 곳',
      vars: '선 핀 D2~D7 × 코드 핀 D2~D7 (서로 다르게)',
      variants: function () {
        var v = [];
        PINS.forEach(function (a) { PINS.forEach(function (b) { if (a !== b) v.push({ chip: '선 ' + a + ' · 코드 ' + b, title: '관람차 전구 (선 ' + a + ', 코드 ' + b + ')' }); }); });
        return v;
      } },
    { id: 'coaster-1', machine: 'coaster', stage: 1, star: 1, concept: CONCEPT.coaster[0],
      circuit: '선 하나가 빠짐 (GND, 5V, 신호선 중 하나)', code: '없음 (혼자 푸는 연습)',
      cause: '헐거워진 선',
      vars: '빠진 선 3가지 × 신호등 1~8번',
      variants: function () {
        var v = [];
        for (var n = 1; n <= 8; n++) ['GND', '5V', '신호선'].forEach(function (w) { v.push({ chip: n + '번 신호등 · ' + w, title: '롤러코스터 ' + n + '번 신호등 (' + w + ')' }); });
        return v;
      } },
    { id: 'harmonia-1', machine: 'harmonia', stage: 1, star: 3, concept: CONCEPT.harmonia[0],
      circuit: '부저가 거꾸로 꽂힘', code: 'digitalWrite로 소리를 내려 함, tone(핀, 주파수)로 바꿔야 함',
      cause: '잘못 연결된 곳',
      vars: '핀 D2~D7 × 음 7개 (도 262Hz ~ 시 494Hz)',
      variants: function () {
        var v = [];
        PINS.forEach(function (p) { NOTES.forEach(function (nt) { v.push({ chip: p + ' · ' + nt[0] + ' ' + nt[1] + 'Hz', title: '하모니아 ' + nt[0] + ' 음 (' + p + ', ' + nt[1] + 'Hz)' }); }); });
        return v;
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
          var kp = v.id === 'kids' ? kidPending() : 0;
          var badge = v.id === 'faults' ? '<span class="op-nav__badge" data-badge>' + tomorrow.length + '</span>' :
            v.id === 'kids' ? '<span class="op-nav__badge" data-badge-kids' + (kp ? '' : ' hidden') + '>' + kp + '</span>' : '';
          return '<li><button type="button" class="op-nav__item" data-view="' + v.id + '"' + (v.id === opView ? ' aria-current="page"' : '') + '><span>' + v.label + '</span>' + badge + '</button></li>';
        }).join('') + '</ul>' +
        '<p class="op-nav__foot">시연용 운영자 화면입니다. 바꾼 값은 이 화면에서만 반영됩니다.</p>' +
      '</nav>' +
      '<div class="op-main" data-scroll tabindex="-1"><div class="op-view" data-view-root>' + viewHTML(opView) + '</div></div>' +
    '</div>';
  }

  function viewHTML(v) {
    if (v === 'faults') return faultsHTML();
    if (v === 'kids') return kidsHTML();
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

  function leveledLine(m) {
    var lv = LEVELED[m] || LEVELED.wheel;
    return '<b>L' + lv.level + '</b> ' + esc(lv.concept) + ' <span class="op-sub is-inline">' + esc(lv.dimc) + ' · ' + esc(lv.place) +
      (lv.kit ? ' · 키트 ' + lv.kit : ' · 판 키트 아직 없음') + '</span>';
  }
  function draftChips(src) {
    var lv = LEVELED[src.machine] || {};
    return ['<span>' + esc(machineAny(src.machine)) + '</span>', '<span>' + esc(lv.place || '') + '</span>',
      '<span class="is-lv">L' + lv.level + ' ' + esc(lv.concept) + '</span>', '<span>' + esc(lv.dimc) + '</span>',
      '<span>키트 ' + esc(src.kit) + '</span>', '<span>★' + src.star + '</span>'].join('');
  }

  function aiHTML() {
    var s = ai.sel;
    var steps = ['고르기', '초안 3개', '자동 검사 4개', '내일 전광판에 올리기'];
    var cur = aiStep();
    var busy = ai.phase === 'stream' || ai.phase === 'check';
    var uploaded = ai.drafts.filter(function (d) { return d.uploaded; }).length;
    return viewHead('AI로 고장 만들기',
        '기계와 단계, 개념, 난이도를 고르면 생성형 AI가 고장 초안 3개를 씁니다. 자동 검사 4개를 모두 통과한 초안만 운영자가 승인해 다음 날 아침 전광판에 올립니다. 강사가 매번 손대지 않아도 매일 새 고장이 생깁니다.') +
      '<ol class="op-steps" aria-label="진행 단계">' + steps.map(function (t, i) {
        var st = i < cur ? 'is-done' : (i === cur ? 'is-now' : '');
        return '<li class="' + st + '"' + (i === cur ? ' aria-current="step"' : '') + '><span class="op-steps__n">' + (i + 1) + '</span>' + t + '</li>';
      }).join('') + '</ol>' +
      '<div class="op-make">' +
        '<div class="op-field"><span class="op-label">기계</span>' + seg('machine', Object.keys(MACHINE_ALL).map(function (m) { return [m, MACHINE_ALL[m]]; }), s.machine) + '</div>' +
        '<div class="op-field"><span class="op-label">단계</span>' + seg('stage', [[1, '1 불'], [2, '2 움직임'], [3, '3 잇기']], s.stage) + '</div>' +
        '<div class="op-field"><span class="op-label">개념</span><p class="op-concept">' + leveledLine(s.machine) + '</p></div>' +
        '<div class="op-field"><span class="op-label">난이도</span>' + seg('star', [[1, '★1'], [2, '★2'], [3, '★3']], s.star) +
          '<p class="op-hint">' + STAR_HINT[s.star] + '</p></div>' +
        '<div class="op-make__go">' +
          '<button type="button" class="pg-btn" data-act="ai-go"' + (busy ? ' disabled' : '') + '>' + (ai.drafts.length ? '초안 다시 만들기' : '초안 만들기') + '</button>' +
          (busy ? '<button type="button" class="pg-btn is-quiet" data-act="ai-skip">바로 보기</button>' : '') +
        '</div>' +
      '</div>' +
      '<p class="op-ex">미리 만들어 둔 예시 결과입니다 · 실제 생성은 파이썬 고장공방(판정은 judge.mjs)</p>' +
      '<p class="op-ex2">고장공방은 고장 JSON v2(레벨 · 개념 · 키트 light/ir/sonar)를 쓰고, 판정은 시안과 서버가 같이 쓰는 <code>node tools/judge.mjs</code> 하나로 합니다. AI+X 기말(생성형 AI를 이용한 IC-PBL, 12월 2일)의 파이썬 소스이고, 이 화면은 그 결과를 운영자가 받아 검사하고 올리는 자리입니다.</p>' +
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
        '<p class="op-chips">' + draftChips(d.src) + '</p>' +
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
        '<span class="op-check__name">' + name + (k === 3 ? ' ★' + d.src.star : '') + (word ? ' <em>' + word + '</em>' : '') + '</span>' +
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
    var lv = LEVELED[s.machine] || LEVELED.wheel;
    ai.note = lv.kit ?
      '이 시연에는 레벨이 다른 예시 초안 3개(관람차 L3 조도센서 · 롤러코스터 L5 적외선 · 하모니아 L1 초음파)가 미리 들어 있습니다. 고른 ' + esc(machineAny(s.machine)) + '의 키트 초안이 맨 앞에 옵니다.' :
      esc(machineAny(s.machine)) + '(L' + lv.level + ' ' + esc(lv.concept) + ')은 아직 판 키트가 없어 고장 틀이 없습니다. 장소와 설계만 있습니다(기획/21 3절). 대신 판이 있는 세 키트의 예시 초안을 보여 드립니다.';
    clearTimers();
    ai.run += 1;
    ai.phase = 'stream';
    ai.drafts = draftSources(s.machine).map(newDraft);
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
    var lvU = LEVELED[d.src.machine] || {};
    tomorrow.push({ id: 't' + tomorrowN, title: d.out.title, machine: d.src.machine, stage: d.src.stage, star: d.src.star, source: 'AI 초안 · 검사 4/4', cause: d.out.cause,
      level: lvU.level, concept: { name: lvU.concept }, author: { kind: 'ai', name: '' } });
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
    var kb = $('[data-badge-kids]');
    if (kb) { var kp = kidPending(); kb.textContent = String(kp); kb.hidden = !kp; }
  }

  /* ── 오늘·내일 고장 + 등록된 고장 전체(레벨 · 개념 · 출처) ── */
  var MARK_CLS = { '복습': 'is-review', '미리 보기': 'is-preview', '친구 출제': 'is-kid', '공방': 'is-forge' };
  function markHTML(m) { return m ? '<span class="op-mark ' + (MARK_CLS[m] || '') + '">' + esc(m) + '</span>' : ''; }

  function faultsHTML() {
    var today = get('faultsToday', []) || [];
    var todayRows = today.map(function (f) {
      var solved = f.status && f.status !== 'open';
      var full = faultById(f.id) || {};
      var lv = f.level != null ? { level: f.level } : full;
      var cn = f.conceptName ? f.conceptName : conceptText(full);
      return '<tr><td data-label="고장"><b>' + esc(f.title) + '</b> ' + markHTML(f.mark) + '</td><td data-label="기계">' + esc(machineAny(f.machine)) + '</td>' +
        '<td data-label="레벨" class="op-lv">' + levelText(lv) + '</td>' +
        '<td data-label="개념">' + esc(cn) + '</td>' +
        '<td data-label="난이도">' + stars(f.star) + '</td>' +
        '<td data-label="출처">' + srcHTML(f.author ? f : full) + '</td>' +
        '<td data-label="상태"><span class="op-pill ' + (solved ? 'is-ok' : '') + '">' + (solved ? '고침' : '열림') + '</span></td></tr>';
    }).join('');
    var tmRows = tomorrow.map(function (f) {
      if (editing === f.id) return '<tr class="is-editing"><td colspan="7">' + editorHTML(f) + '</td></tr>';
      return '<tr><td data-label="고장"><b>' + esc(f.title) + '</b><span class="op-sub">' + esc(f.cause) + '</span></td>' +
        '<td data-label="기계">' + esc(machineAny(f.machine)) + ' ' + f.stage + '단계</td>' +
        '<td data-label="레벨" class="op-lv">' + levelText(f) + '</td>' +
        '<td data-label="개념">' + esc(conceptText(f)) + '</td>' +
        '<td data-label="난이도">' + stars(f.star) + '</td>' +
        '<td data-label="출처">' + srcHTML(f) + '<span class="op-sub">' + esc(f.source) + '</span></td>' +
        '<td data-label="동작" class="op-rowact"><button type="button" class="pg-link" data-act="f-edit" data-id="' + f.id + '">수정</button>' +
        '<button type="button" class="pg-link is-muted" data-act="f-drop" data-id="' + f.id + '">내리기</button></td></tr>';
    }).join('');
    var all = allFaults();
    var allRows = all.map(function (f) {
      return '<tr><td data-label="고장"><b>' + esc(f.title || f.id) + '</b><span class="op-sub">' + esc(f.id) + (f.legacy ? ' · 옛 고장' : '') + (f.practice ? ' · 연습' : '') + '</span></td>' +
        '<td data-label="기계">' + esc(machineAny(f.machine)) + (f.place ? '<span class="op-sub">' + esc(f.place) + '</span>' : '') + '</td>' +
        '<td data-label="레벨" class="op-lv">' + levelText(f) + '</td>' +
        '<td data-label="개념">' + esc(conceptText(f)) + (f.concept && f.concept.dimc ? '<span class="op-sub">' + esc(f.concept.dimc) + '</span>' : '') + '</td>' +
        '<td data-label="난이도">' + (f.star ? stars(f.star) : '—') + '</td>' +
        '<td data-label="출처">' + srcHTML(f) + '</td>' +
        '<td data-label="후보">' + (inPool(f.id) ? '<span class="op-pill is-ok">오늘 후보</span>' : '') + '</td></tr>';
    }).join('');
    return viewHead('오늘·내일 고장', '매일 아침 오늘의 고장 3개(복습 · 미리 보기 · 친구가 낸 고장)를 아이 레벨에 맞춰 뽑습니다. 내일 목록은 틀에서 찍은 것과 AI 초안 중 검사를 통과한 것으로 채웁니다. 레벨과 개념은 DLS 커리큘럼의 핵심 배움입니다.') +
      '<h2 class="op-h2">오늘 <span>' + esc(get('dateLabel', '10월 19일 (월)')) + '</span></h2>' +
      '<div class="op-tablewrap"><table class="op-table"><thead><tr><th>고장</th><th>기계</th><th>레벨</th><th>개념</th><th>난이도</th><th>출처</th><th>상태</th></tr></thead><tbody>' +
        (todayRows || '<tr><td colspan="7">오늘의 고장이 없습니다.</td></tr>') + '</tbody></table></div>' +
      '<h2 class="op-h2">등록된 고장 <span>' + all.length + '개 · 회사 · AI · 아이</span></h2>' +
      '<div class="op-tablewrap"><table class="op-table"><thead><tr><th>고장</th><th>기계 · 장소</th><th>레벨</th><th>개념</th><th>난이도</th><th>출처</th><th><span class="pg-sr">후보</span></th></tr></thead><tbody>' +
        (allRows || '<tr><td colspan="7">불러온 고장이 없습니다.</td></tr>') + '</tbody></table></div>' +
      '<h2 class="op-h2">내일 <span>' + tomorrowLabel() + '</span></h2>' +
      '<div class="op-sign" aria-label="내일 아침 전광판 미리 보기"><span class="op-sign__k">내일 아침 전광판</span><p class="op-sign__t">' +
        (tomorrow.length ? tomorrow.map(function (f) { return esc(f.title); }).join('<i aria-hidden="true"></i>') : '아직 올린 고장이 없습니다') + '</p></div>' +
      '<div class="op-tablewrap"><table class="op-table"><thead><tr><th>고장 · 원인 문장</th><th>기계</th><th>레벨</th><th>개념</th><th>난이도</th><th>출처</th><th><span class="pg-sr">동작</span></th></tr></thead><tbody>' +
        (tmRows || '<tr><td colspan="7">내일 고장이 비었습니다. <button type="button" class="pg-link" data-view="ai">AI로 고장 만들기</button>나 <button type="button" class="pg-link" data-view="templates">고장 틀</button>에서 채우세요.</td></tr>') +
      '</tbody></table></div>';
  }

  /* ── 아이가 낸 고장 (SPEC 13-4-6 · 13-6) — pool 중 author.kind === 'kid'. 운영자는 올리기/내리기만, 상태는 이 화면 안에서만. ── */
  var kidState = {};     // 고장 id → 'up' | 'down'
  var kidExamples = false;
  var soloCache = {};
  var KID_EXAMPLES = [
    { id: 'ex-kid-wheel', example: true, machine: 'wheel', place: '관람차 언덕', star: 2, level: 3,
      concept: { name: '조도센서 회로', dimc: '메이킹' }, author: { kind: 'kid', name: '지안' },
      title: '관람차 언덕 조명이 또 꺼졌어요', clue: '밤인데 조명이 꺼져 있어요. 센서 선부터 봐요.',
      soloEx: { ok: true, circuit: 0, code: 1 } },
    { id: 'ex-kid-harmonia', example: true, machine: 'harmonia', place: '중앙 광장', star: 2, level: 1,
      concept: { name: '초음파로 거리 재기', dimc: '메이킹' }, author: { kind: 'kid', name: '하준' },
      title: '하모니아 첫 음이 낮게 나요', clue: '손을 대면 소리는 나는데 악보 첫 음이 아니에요.',
      soloEx: { ok: true, circuit: 0, code: 2 } }
  ];

  function kidFaults() {
    var real = allFaults().filter(function (f) { return f.author && f.author.kind === 'kid'; });
    return real.length ? real : (kidExamples ? KID_EXAMPLES : []);
  }
  function soloResult(f) {
    if (f.soloEx) return f.soloEx;
    if (soloCache[f.id]) return soloCache[f.id];
    if (typeof f.solo !== 'function') return null;
    try {
      var c = f.solo('circuit'), k = f.solo('code');
      var r = { ok: !(c && c.passes) && !(k && k.passes), circuit: c ? c.bestCells : '?', code: k ? k.bestCells : '?', practice: !!f.practice };
      soloCache[f.id] = r;
      return r;
    } catch (e) { return null; }
  }
  function kidCheckHTML(f) {
    var r = soloResult(f);
    var clue = f.clue || f.notes || f.cause || '';
    var hits = storyHits((f.title || '') + ' ' + clue);
    var story = hits.length ? '<span class="op-pill">이야기 선 걸림</span><span class="op-sub">' + esc(hitsText(hits)) + '</span>' : '';
    if (!r) return '<span class="op-pill is-wait">검사 대기</span>' + story;
    var cells = '<span class="op-sub">회로만 ' + r.circuit + '/4 · 코드만 ' + r.code + '/4</span>';
    if (r.ok) return '<span class="op-pill is-ok">둘이 풀어야 함</span>' + cells + story;
    if (r.practice) return '<span class="op-pill is-ok">연습(혼자 풂)</span>' + cells + story;
    return '<span class="op-pill">혼자 풀림</span>' + cells + story;
  }
  function kidOk(f) {
    var r = soloResult(f);
    var clue = f.clue || f.notes || f.cause || '';
    return !(r && !r.ok && !r.practice) && !storyHits((f.title || '') + ' ' + clue).length;
  }
  function kidPending() {
    return kidFaults().filter(function (f) { return !f.example && !kidState[f.id]; }).length;
  }

  function kidsHTML() {
    var list = kidFaults();
    var rows = list.map(function (f) {
      var st = kidState[f.id];
      var stHTML = st === 'up' ? '<span class="op-pill is-ok">올림</span>' : st === 'down' ? '<span class="op-pill is-down">내림</span>' : '<span class="op-pill is-wait">검토 대기</span>';
      var ok = kidOk(f);
      return '<tr' + (st === 'down' ? ' class="is-down"' : '') + '><td data-label="고장 · 단서"><b>' + esc(f.title || f.id) + '</b>' + (f.example ? ' <span class="op-mark is-forge">예시</span>' : '') +
          '<span class="op-clue">단서 · ' + esc(f.clue || f.notes || f.cause || '—') + '</span></td>' +
        '<td data-label="기계">' + esc(machineAny(f.machine)) + (f.place ? '<span class="op-sub">' + esc(f.place) + '</span>' : '') + '</td>' +
        '<td data-label="레벨 · 개념"><span class="op-lv">' + levelText(f) + '</span> ' + esc(conceptText(f)) + '</td>' +
        '<td data-label="낸 아이">' + srcHTML(f) + '</td>' +
        '<td data-label="검사">' + kidCheckHTML(f) + '</td>' +
        '<td data-label="상태">' + stHTML + '</td>' +
        '<td data-label="동작" class="op-rowact">' +
          '<button type="button" class="pg-link" data-act="kid-up" data-id="' + esc(f.id) + '"' + (ok && st !== 'up' ? '' : ' disabled') + '>올리기</button>' +
          '<button type="button" class="pg-link is-muted" data-act="kid-down" data-id="' + esc(f.id) + '"' + (st === 'down' ? ' disabled' : '') + '>내리기</button></td></tr>';
    }).join('');
    var head = viewHead('아이가 낸 고장',
      '섬에서 ★2 이상을 함께 고친 아이가 결과 카드의 [이 판으로 고장 내기]로 정답 상태의 칸 하나를 망가뜨려 냅니다. 접수할 때 혼자 풀리는지(검사 ②)와 단서 글(이야기 선 · 채팅 가림 규칙)을 자동으로 거치고, 운영자는 올리거나 내리기만 합니다. 올린 고장은 다음 날 다른 아이의 오늘의 고장에 ‘친구 출제’로 뜹니다.');
    if (!list.length) {
      return head + '<p class="op-empty">아직 아이가 낸 고장이 없습니다. 시연 도구의 ‘출제 하나 넣기’를 누르면 하나 생깁니다.</p>' +
        '<div class="op-editor__act"><button type="button" class="pg-btn is-quiet" data-act="kid-ex">미리 만든 예시 2건 보기</button></div>';
    }
    return head +
      (list[0].example ? '<p class="op-ex">미리 만들어 둔 예시 2건입니다 · 실제로는 아이가 섬에서 낸 고장이 여기에 쌓입니다</p>' : '') +
      '<div class="op-tablewrap"><table class="op-table is-kids"><thead><tr><th>고장 · 단서</th><th>기계</th><th>레벨 · 개념</th><th>낸 아이</th><th>검사</th><th>상태</th><th><span class="pg-sr">동작</span></th></tr></thead><tbody>' +
        rows + '</tbody></table></div>' +
      '<p class="op-note">‘둘이 풀어야 함’ = 회로 쪽만, 코드 쪽만 고친 모든 조합을 돌려도 4칸이 다 통과하지 않습니다(판정 코드는 시안 · 서버 · 공방이 같이 쓰는 faults.js 하나).</p>';
  }

  function toast(text) {
    try { if (DL.UI && typeof DL.UI.toast === 'function') DL.UI.toast(text); } catch (e) { /* 토스트는 없어도 된다 */ }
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
    return viewHead('고장 틀', '고장 틀은 운영자가 늘리는 단위입니다. 기계 · 단계 · 개념 · 난이도 · 회로 쪽 고장 · 코드 쪽 고장 · 원인 문장을 정해 두면, 핀 번호와 부품 값을 바꿔 한 틀에서 수십 개를 찍어 냅니다.') +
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
    { g: '한 판', k: 'cellPerPlay', label: '통과하면 주는 셀', unit: '셀', min: 0, max: 500, step: 5 },
    { g: '한 판', k: 'star1', label: '기여도 ★1', unit: '', min: 0, max: 100, step: 5 },
    { g: '한 판', k: 'star2', label: '기여도 ★2', unit: '', min: 0, max: 100, step: 5 },
    { g: '한 판', k: 'star3', label: '기여도 ★3', unit: '', min: 0, max: 100, step: 5 },
    { g: '하루', k: 'playsPerDay', label: '보상 받는 판 수', unit: '판', min: 1, max: 10, step: 1 },
    { g: '단계 목표', k: 'weekly', label: '주간 접속 인원 (예시)', unit: '명', min: 1, max: 5000, step: 1 },
    { g: '단계 목표', k: 'factor', label: '곱하는 수', unit: '배', min: 0.5, max: 5, step: 0.1 },
    { g: '셀 쓰는 곳', k: 'costColor', label: '내 전구 색 바꾸기', unit: '셀', min: 0, max: 2000, step: 5 },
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
    return viewHead('보상 설정', '한 판, 하루, 단계 목표, 셀 쓰는 곳의 숫자를 정합니다. 바꾸면 오른쪽 계산이 바로 바뀝니다.') +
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
    if (r.playsPerDay > 3) warn.push('과몰입: 하루 보상은 3판을 권합니다. 그 뒤엔 보상 없는 연습 시험입니다.');
    if (!(r.star1 < r.star2 && r.star2 < r.star3)) warn.push('난이도와 보상이 비례하지 않습니다. ★1 < ★2 < ★3이 되게 해 주세요.');
    if (r.cellPerPlay <= 0) warn.push('한 판 셀이 0이면 셀 쓰는 곳에 닿을 수 없습니다.');
    var row = function (k, v) { return '<div class="op-calc__row"><dt>' + k + '</dt><dd>' + v + '</dd></div>'; };
    return '<p class="op-calc__h">이 값이면</p><dl class="op-calc">' +
      row('하루 최대 셀', '<b class="pg-num">' + day + '</b>셀') +
      row('한 단계 목표', '<b class="pg-num">' + goal + '</b>장 <small>(주간 ' + r.weekly + '명 × ' + r.factor + ')</small>') +
      row('전구 색까지', plays(r.costColor) == null ? '닿지 않음' : '<b class="pg-num">' + plays(r.costColor) + '</b>판') +
      row('꼭대기 사진까지', plays(r.costPhoto) == null ? '닿지 않음' : '<b class="pg-num">' + plays(r.costPhoto) + '</b>판') +
      row('창문 가구까지', days(r.costWindow) == null ? '닿지 않음' : '하루 최대로 <b class="pg-num">' + days(r.costWindow) + '</b>일') +
      '</dl>' +
      '<p class="op-calc__note">관람차 1단계는 12줄 × 전구 10개 = 120장입니다. 실제 운영에서는 목표를 주간 접속 인원 × 1.5로 맞춰 한 단계가 1~2주에 끝나게 합니다. 셀로 진행은 사지 못합니다.</p>' +
      (warn.length ? '<ul class="op-warn">' + warn.map(function (w) { return '<li>' + w + '</li>'; }).join('') + '</ul>' : '');
  }

  /* ═════════════════════════ 그리기 · 열기 · 닫기 ═════════════════════════ */

  var current = null;      // 'answers' | 'operator' | null
  var prevScreen = null;   // 페이지를 열기 전 화면 (닫기 때 돌아갈 곳)
  var bound = false;

  function barHTML() {
    function tab(n, long, short) {
      return '<button type="button" class="pg-tab" data-tab="' + n + '" aria-label="' + long + '"' + (n === current ? ' aria-current="page"' : '') + '>' +
        '<span class="pg-long" aria-hidden="true">' + long + '</span><span class="pg-short" aria-hidden="true">' + short + '</span></button>';
    }
    return '<header class="pg-bar">' +
      '<p class="pg-bar__brand"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/></svg>도로랜드 가상의 섬</p>' +
      '<nav class="pg-bar__tabs" aria-label="페이지 바꾸기">' + tab('answers', '멘토님 질문별 답', '질문별 답') + tab('operator', '운영자 화면', '운영자') + '</nav>' +
      '<button type="button" class="pg-bar__close" data-act="close">닫기</button>' +
    '</header>';
  }

  function render() {
    root.innerHTML = '<div class="pg pg--' + current + '">' + barHTML() + (current === 'operator' ? operatorHTML() : answersHTML()) + '</div>';
    root.setAttribute('aria-label', current === 'operator' ? '운영자 화면' : '멘토님 질문별 답');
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
    if (payload.to === 'answers' || payload.to === 'operator') {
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
      var tt = t.getAttribute('data-toast');
      if (p) navTo(p);
      // 페이지가 닫힌 뒤(섬으로 간 뒤) 한 줄 안내. close() 가 타이머를 지우므로 later 를 쓰지 않는다.
      if (p && tt) setTimeout(function () { toast(tt); }, 1400);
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
      case 'kid-ex':
        kidExamples = true;
        sound('click');
        renderView();
        break;
      case 'kid-up':
      case 'kid-down': {
        var kf = kidFaults().filter(function (x) { return x.id === id; })[0];
        if (!kf) return;
        if (a === 'kid-up' && !kidOk(kf)) return;
        kidState[id] = a === 'kid-up' ? 'up' : 'down';
        sound(a === 'kid-up' ? 'chime' : 'click');
        renderView();
        toast(a === 'kid-up' ?
          '‘' + (kf.title || id) + '’을 올렸습니다. 내일 오늘의 고장에 ‘친구 출제’로 뜹니다.' :
          '‘' + (kf.title || id) + '’을 내렸습니다. 오늘의 고장 후보에서 빠집니다.');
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
    name = name === 'operator' ? 'operator' : 'answers';
    ensureRoot();
    var section = opts.section ? String(opts.section) : '';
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
    if (name === 'answers' && section) goSection(section, false);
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
      if (!p || (p.to !== 'answers' && p.to !== 'operator') || isOpen()) return;
      var s = get('screen', null);
      if (s && s !== 'page') prevScreen = s;
    });
  }

  DL.Pages = { open: open, close: close, isOpen: isOpen };
})();
