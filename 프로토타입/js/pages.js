/* pages.js — 최종 흐름 · 멘토님 질문별 답 · 운영자 화면(토벌 운영)   주인: D
 *
 * 계약 (SPEC 9절)
 *   DL.Pages.open('answers' | 'operator', { section })  #page-root 에 그리고 보이게 한다
 *   DL.Pages.close()                                    숨기고 비운다(타이머·리스너 정리)
 *   DL.Pages.isOpen()                                   boolean
 * section
 *   answers : flow · money · grow · boss · changes · split (최종 흐름 — 맨 위)
 *             problem · c1 · c2 · c3 · c4 · c5 · confirm (10/19 답) · q1 · q2 · q3 · q3b · q3c · q4 · q4b (10/12 답) · metrics
 *   operator: boss · rewards · skills · safety · stats   (옛 ai · faults · templates 는 boss 로)
 * 12/4 E단계(기획/29): 옛 점검대(고장 고치기 · 전구 · 능력치 · 등급 · 빛 조각)를 걷고, 답 페이지는 지금 구조(섬 → 미니게임 → 스킬 → 파티 토벌)로,
 *   운영자 화면은 토벌 운영 여섯 칸(보스 · 보상표 · 스킬 숫자 · 보스 퀴즈 · 안전 · 통계)으로 바꿨다. 운영 숫자는 DL.Ops(ops.js) 한 곳으로만 읽고 쓴다 — 저장하면 앱에 바로 반영된다.
 * 수업과 분리: 이 파일은 수업 레벨·회차를 읽지 않는다.
 * 이동: 버튼은 nav 이벤트만 보낸다({to:'island'} 등). 화면 전환은 main 이 한다.
 * 글: 합니다체(아이에게 보이는 알림만 해요체). 통계는 '예시'라고 밝힌다.
 * 멘토에게 보이는 글에는 팀 안 말(판·손)을 쓰지 않는다.
 */
(function () {
  'use strict';

  var DL = window.DL = window.DL || {};

  /* ───────────────────────── 작은 도구 ───────────────────────── */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function navAttr(o) { return esc(JSON.stringify(o)); }
  function fmt(n) { return Math.round(+n || 0).toLocaleString('ko-KR'); }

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
  function raid() { return (DL.data && DL.data.raid) || { cellsPerRaid: 60, monthCells: 200, items: [], tiers: [], titles: [], boss: {} }; }
  function SK() { return DL.Skills || null; }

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

  function cite(l) { return '<span class="pg-cite">[' + l + ']</span>'; }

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
  function idx(id, n, q, a) {
    return '<li><button type="button" class="ans-index__row" data-goto="' + id + '">' +
      '<span class="ans-index__n">' + n + '</span>' +
      '<span class="ans-index__q">' + q + '</span>' +
      '<span class="ans-index__a">' + a + '</span></button></li>';
  }

  /* ═════════════════════════ 1-0. 최종 흐름 (12월 토벌 구조) — 답 페이지 맨 위 ═════════════════════════ */

  // 한 바퀴 여섯 걸음. area = 격자 자리(위 줄 a b c, 아래 줄 f e d → 시계 방향으로 돈다), dir = 다음 걸음 쪽 화살표
  var LOOP = [
    { n: 1, area: 'a', dir: 'r', t: '들어온다', d: '대시보드의 ‘이번 달 토벌’ 카드에서 섬 전체 HP · 남은 날 · 내 순위를 봅니다. 마이룸 파란 포털 너머가 도로랜드 섬입니다.',
      go: { to: 'dashboard' }, goL: '대시보드' },
    { n: 2, area: 'b', dir: 'r', t: '섬에서 논다', d: '같은 채널 아이들과 걷고, 섬 곳곳의 작은 이상 현상을 물총 · 스킬로 치웁니다. 조작은 마이룸 · 섬 · 토벌이 같습니다.',
      go: { to: 'island' }, goL: '도로랜드 섬' },
    { n: 3, area: 'c', dir: 'd', t: '스킬을 얻는다', d: '롤러코스터 점검대 미니게임의 과제를 깨면 물 계열 스킬이 열립니다. 미니게임 한 판이면 스킬 레벨이 크게 올라 모양이 바뀝니다.',
      go: { to: 'island' }, goL: '롤러코스터 점검대' },
    { n: 4, area: 'd', dir: 'l', t: '함께 싸운다', d: '롤러코스터 나무 터널의 보스 포털에서 4명이 파티를 이룹니다(빈자리는 봇). 2분 동안 바닥 공격을 피하며 Q W E R 로 싸웁니다.' },
    { n: 5, area: 'e', dir: 'l', t: '남는다', d: '내 딜만큼 섬 전체 HP 가 줄고, 셀 · 우편함 보상 상자 · 칭호 · 이달 딜 순위가 남습니다.',
      go: { to: 'dashboard' }, goL: '우편함 · 순위' },
    { n: 6, area: 'f', dir: 'u', t: '다시 온다', d: '스킬 레벨 · 사람 레벨이 오르면 더 세고 멋지게 싸웁니다. 섬 전체 HP 가 0 이 되면 순위 보상, 다음 달엔 새 보스가 옵니다.' }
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
      '<p class="fl-again"><span class="pg-num" aria-hidden="true">6 → 1</span>다시 온 날엔 섬 전체 HP 와 내 순위가 바뀌어 있고, 아직 못 연 스킬이 기다립니다.</p>' +
    '</div>';
  }

  function moneyHTML() {
    var R = raid();
    var items = (R.items || []).map(function (it) { return esc(it.name) + ' ×' + it.n; }).join(' · ');
    var tiers = (R.tiers || []).map(function (t) { return esc(t.name) + ' ' + esc(t.item); }).join(' · ');
    return table(['무엇', '얻는 곳', '쓰는 곳', '사라지나'], [
      ['<span class="fl-coin is-cell">셀</span>',
        '토벌 한 판마다 ' + R.cellsPerRaid + '셀 · 섬 전체가 보스를 잡으면 순위 보상 편지에 ' + R.monthCells + '셀',
        '도로버스 상점(가구 · 스킨). 지금 있는 상점 그대로',
        '쓰면 줄어듭니다'],
      ['<span class="fl-coin is-shard">우편함 물건</span>',
        '토벌 한 판마다 보상 상자(' + items + ') · 이달 순위 보상(' + tiers + ')',
        '인벤토리 · 마이룸 가구',
        '가구는 마이룸에 남습니다'],
      ['<span class="fl-coin is-keep">안 사라지는 것</span>',
        '스킬(도감) · 스킬 레벨 · 사람 레벨 · 칭호',
        '다음 토벌을 더 세고 멋지게. 내 기록이자 섬에서 보이는 모습입니다',
        '매달 1일에는 <b>이달 순위만</b> 처음으로']
    ], 'is-money');
  }

  function growHTML() {
    var S = SK(), xpM = S ? S.XP_MINIGAME : 300, xpU = S ? S.XP_USE : 2;
    var tasks = S ? S.coasterTasks.map(function (t) { var s = S.get(t.skill); return esc(t.text) + ' → ' + esc(s ? s.name : t.skill); }).join('<br>') : '';
    return table(['무엇', '어떻게 오르나', '무엇이 바뀌나'], [
      ['<b>기본 스킬</b>', '처음부터 롤러코스터 물 스킬 넷(Lv1)', '바로 섬과 토벌에서 Q W E R 로 씁니다'],
      ['<b>스킬 열기</b>', '다른 놀이기구(관람차 · 하모니아 · 전광판 · 사파리) 점검대 미니게임. 시연은 미니게임 대신 “끝까지 했다 치고 넘어가기”', '그 기구 계열 스킬 넷이 도감에 들어오고, Q W E R 칸에 골라 끼웁니다'],
      ['<b>스킬 키우기</b>', '롤러코스터 과제마다 그 스킬이 크게:<br>' + tasks, '과제 하나에 +' + xpM + ' — Lv1 이 한 번에 Lv5(물결 모양)로'],
      ['<b>스킬 레벨</b>', '미니게임 한 판 +' + xpM + ' · 한 번 쓸 때 +' + xpU, '이펙트 모양이 바뀝니다(Lv1 물방울 → Lv5 물결 → Lv10 바다). 피해는 그대로'],
      ['<b>사람 레벨</b>', '토벌 한 판마다 경험치', '체급(피해)과 체력이 오릅니다. 그래서 다음 토벌이 더 셉니다']
    ], 'is-pairs') +
    '<div class="fl-rules">' +
      '<div class="fl-rule"><p class="fl-rule__h">놀이기구마다 스킬 계열</p>' +
        '<p>계열은 놀이기구의 원문 기능에서 옵니다. 롤러코스터는 “물을 순환시켜 맑은 물이 흐르도록” ' + cite('L79') + ' 하니 물, 관람차는 햇빛 · 숲, 하모니아는 소리, 전광판은 소식 · 신호, 사파리는 동물. 계열마다 넷 = 물 스킬 넷과 같은 모양 · 같은 숫자(이름 · 색만 다름).</p></div>' +
      '<div class="fl-rule"><p class="fl-rule__h">셀로 사지 못합니다</p>' +
        '<p>스킬은 미니게임으로만 열리고, 스킬 레벨은 하고 써야만 오릅니다. 보스 HP 도 싸워야만 줄어듭니다.</p></div>' +
    '</div>';
  }

  function bossHTML() {
    var w = get('worldBoss', {}) || {};
    var k = w.hpMax ? w.hpLeft / w.hpMax : 0;
    return '<div class="fl-rules">' +
        '<div class="fl-rule"><p class="fl-rule__h">' + esc(w.month) + ' 월드 보스 「' + esc(w.boss) + '」 <span class="pg-ex">예시</span></p>' +
          '<p>섬 전체 HP <b class="pg-num">' + fmt(w.hpMax) + '</b> · 남은 HP <b class="pg-num">' + fmt(w.hpLeft) + '</b> (' + (k * 100).toFixed(1) + '%) · 남은 날 ' + esc(w.days) + '일</p></div>' +
        '<div class="fl-rule"><p class="fl-rule__h">섬의 모두가 같은 HP 를</p>' +
          '<p>모든 채널 · 모든 파티의 딜이 한 보스 HP 에 모입니다. 0 이 되면 토벌 완료 — 순위 보상이 우편함으로 옵니다.</p></div>' +
        '<div class="fl-rule"><p class="fl-rule__h">섬 지도 그대로의 자리</p>' +
          '<p>보스 포털 = 섬 지도 ‘롤러코스터’ 동쪽 끝 나무 터널, 롤롤이 = ‘관리동 · 정비동’에서 폭주한 코스터 차량. 이야기의 큰 사건은 쓰지 않습니다.</p></div>' +
        '<div class="fl-rule"><p class="fl-rule__h">운영자가 바꿉니다</p>' +
          '<p>보스 이름 · 섬 전체 HP · 기간 · 보상 · 스킬 숫자를 <button type="button" class="pg-link" data-tab="operator">운영자 화면</button>에서 고치면 대시보드 · 섬 전광판 · 토벌에 바로 반영됩니다.</p></div>' +
      '</div>';
  }

  var CHANGES = [
    ['회사 3차 답', '게임을 수업 커리큘럼과 완전히 떼어 주세요', '그대로입니다. 수업 레벨 · 회차를 게임이 읽지 않습니다', 'split'],
    ['회사 3차 답', '시즌은 달력 기간(월 단위)으로', '매달 새 월드 보스. 이달 순위만 처음으로 돌리고 스킬 · 레벨 · 칭호는 남깁니다', 'c5'],
    ['회사 3차 답', '짜임새 있게, 재미가 확실히 드러나게', '여섯 걸음 한 바퀴: 섬 → 미니게임 → 스킬 → 파티 토벌 → 보상 → 다시', 'flow'],
    ['회사 (11월 25일)', '학습 요소는 없어도 된다, 재미만 있으면', '점검대의 고장 고치기(회로 · 블록)를 걷고, 누구나 하는 미니게임과 토벌로 바꿨습니다', 'q4b'],
    ['중간발표', '열린 섬에서 친구는 어떻게 모이나', '보스 포털 앞 파티 찾기(코드로 초대 · 빠른 매칭), 빈자리는 봇이 채웁니다', 'c2'],
    ['중간발표', '시즌마다 무엇을 하나', '매달 다른 보스, 놀이기구마다 다른 스킬 계열', 'c3'],
    ['중간발표', '같이 했는지 알 수 없다', '결과 화면에 파티 딜 순위와 내 몫(%)이 남고, 섬 전체 HP 가 모두의 화면에서 줄어듭니다', 'q3c'],
    ['중간발표', '처음 하는 아이는', '미니게임 과제가 차례로 안내하고, 조작은 섬 · 토벌이 같습니다. 혼자여도 봇 파티로 바로', 'c4']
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
        '<li><b>게임은 수업을 읽지 않습니다.</b> 수업 레벨 · 회차 · 진도를 어디에도 적지 않습니다. 수업을 들었든 안 들었든 모두 같은 섬, 같은 보스에서 시작합니다.</li>' +
        '<li><b>운영 숫자는 한 곳에.</b> 보스 · 보상 · 스킬 숫자는 운영자 화면 한 곳에서만 바꾸고, 거기에도 수업 정보는 없습니다.</li>' +
        '<li><b>자동 검사가 막습니다.</b> 누가 실수로 수업 정보를 넣으면 검사가 실패해 올라가지 않습니다.</li>' +
      '</ul>' +
    '</div>';
  }

  function flSec(id, kicker, title, body) {
    return '<section class="fl-sec" id="pg-' + id + '" aria-labelledby="pg-' + id + '-h">' +
      '<p class="fl-sec__k">' + kicker + '</p>' +
      '<h2 class="fl-sec__h" id="pg-' + id + '-h">' + title + '</h2>' + body + '</section>';
  }

  function flowHTML(h) {
    h.push(flSec('flow', '① 한 바퀴', '들어와서 다시 오기까지 여섯 걸음', loopHTML()));
    h.push(flSec('money', '② 재화 흐름', '셀은 상점으로, 물건은 우편함으로, 스킬과 레벨은 남습니다', moneyHTML()));
    h.push(flSec('grow', '③ 성장 셋', '스킬이 열리고, 모양이 바뀌고, 체급이 오릅니다', growHTML()));
    h.push(flSec('boss', '④ 이달의 월드 보스', '섬의 모두가 한 달 동안 같은 HP 를 깎습니다', bossHTML()));
    h.push(flSec('changes', '⑤ 받은 말 → 바꾼 것', '회사 답과 중간발표 지적을 이렇게 바꿨습니다', changesHTML()));
    h.push(flSec('split', '⑥ 수업과 분리', '수업은 수업대로, 게임은 게임대로 돕니다', splitHTML()));
  }

  function answersHTML() {
    var R = raid();
    var w = get('worldBoss', {}) || {};
    var h = [];

    /* 머리: 최종 흐름 */
    h.push(
      '<header class="ans-head">' +
        '<p class="ans-head__meta">㈜도로 콘텐츠 개발팀장님의 답(10월 · 11월)과 중간발표 지적, 12월 결정(월드 보스 토벌)을 반영한 최종안 · 아래 질문별 답도 지금 구조에 맞춰 고쳐 두었습니다</p>' +
        '<h1 class="ans-head__title" id="pg-top-h">최종 흐름</h1>' +
        '<p class="fl-pitch">섬에서 미니게임으로 스킬을 얻고, 그 스킬로 섬의 모두와 이달의 월드 보스를 토벌한다.</p>' +
        '<p class="ans-head__how"><b>직접 해 보기</b>를 누르면 그 장면으로 바로 갑니다. 대괄호 속 [L000]은 웹툰 이야기책 원문의 줄 번호입니다.</p>' +
        '<ol class="ans-index" aria-label="최종 흐름 차례">' +
          idx('flow', '①', '한 바퀴', '들어온다 → 섬에서 논다 → 스킬을 얻는다 → 함께 싸운다 → 남는다 → 다시 온다') +
          idx('money', '②', '재화 흐름', '셀은 상점, 보상 상자 · 순위 보상은 우편함, 스킬 · 레벨 · 칭호는 남습니다') +
          idx('grow', '③', '성장 셋', '미니게임으로 스킬 열기 · 스킬 레벨 = 모양 · 사람 레벨 = 체급') +
          idx('boss', '④', '이달의 월드 보스', '섬 전체가 같은 HP 를 한 달 동안. 운영자 화면에서 바꿉니다') +
          idx('changes', '⑤', '받은 말 → 바꾼 것', '회사 답 4가지와 중간발표 지적 4가지') +
          idx('split', '⑥', '수업과 분리', '커리큘럼이 바뀌어도 고칠 파일 0개 · 자동 검사가 막습니다') +
          idx('c1', '⑦', '멘토님 질문별 답', '10월 19일 · 10월 12일 질문에 드린 답을 지금 구조에 맞춰 고쳤습니다') +
        '</ol>' +
      '</header>'
    );

    flowHTML(h);

    h.push(
      '<div class="ans-era" role="separator"><span>질문별 답</span><b>10월 19일 질문</b><span>모두 위 최종 흐름에 맞춰 고친 답입니다</span></div>' +
      '<ol class="ans-index is-sub" aria-label="다섯 질문과 한 줄 답">' +
        idx('c1', '①', '챕터5 섬 컨셉 참고', '섬은 보내 주신 지도와 같게, 섬에서 하는 일은 캠프와 다르게 합니다') +
        idx('c2', '②', '매칭으로 팀을 이루나, 음성 채팅은', '네. 보스 포털 앞 파티 찾기(코드 · 빠른 매칭 · 봇). 음성은 켜지 않습니다') +
        idx('c3', '③', '업그레이드 재미와 보상 극대화', '놀이기구마다 스킬 계열, 스킬 레벨 = 모양, 사람 레벨 = 체급, 매달 새 보스') +
        idx('c4', '④', '수업을 아직 안 들은 아이', '미니게임 과제 안내 · 같은 조작 · 봇 파티 · 깎이는 것 없음') +
        idx('c5', '⑤', '2년 과정 운영', '게임은 수업 과정과 따로 돕니다. 매달 새 월드 보스') +
      '</ol>'
    );

    /* 문제 */
    h.push(sec('problem', ask('문제', '문제 정의', Q.problem, WHO),
      '<h2 id="pg-problem-h">수업 없는 날에도 아이가 스스로 다시 오게</h2>' +
      '<p>DLS 수업은 주 1회라 아이들이 도로버스에 들어오는 날이 많지 않습니다. IC-PBL 안내서는 마지막 장을 이 문장으로 끝냅니다.</p>' +
      '<p class="ans-pull">“수업이 끝난 뒤에도 불이 꺼지지 않는 도로버스를 만들어 주세요.”</p>' +
      '<p>우리는 이 문장을 장치로 옮겼습니다. 섬의 모두가 한 달 동안 같은 월드 보스를 깎고, 그 HP 가 섬 전광판과 대시보드에 함께 보입니다. 오늘 내가 깎은 만큼 모두의 HP 막대가 줄어 있습니다. 아래는 10월 19일 질문 다섯 개, 확인받을 것, 10월 12일 질문 순서입니다.</p>'
    ));

    newAnswers(h, R);

    h.push('<div class="ans-era" role="separator"><span>지난 답</span><b>10월 12일 질문</b><span>방향은 그대로입니다. 점검대의 고장 고치기는 위 최종 흐름대로 미니게임 · 토벌로 바꿨습니다</span></div>');

    /* ① 웹툰 */
    h.push(sec('q1', ask('①', '근거 · 세계관', Q.q1, WHO),
      '<h2 id="pg-q1-h">웹툰 5장에 나오는 ‘가상의 섬’을 그대로 씁니다</h2>' +
      '<p>웹툰 이야기책 원문(1~5장)을 처음부터 다시 읽었습니다. 5장의 가상의 섬은 진짜 섬을 그대로 옮긴 디지털 트윈이고, 그 자체가 메타버스입니다. 비밀은 이 장치를 만든 목적에 있지 장치 자체에 있지 않아서, 장치만 빌려 씁니다.</p>' +
      table(['원문 (5장)', '완성본에서'], [
        ['“지금의 섬을 그대로 옮겨놓은 가상의 섬” ' + cite('L1867'), '마이룸 포털 너머의 3D 공간'],
        ['“진짜 섬에서는 단 한 번도 해볼 수 없는 실패를, 가상의 섬에서는 몇 번이고” ' + cite('L1988'), '토벌에 져도 깎이는 것이 없습니다. 다시 들어가면 됩니다'],
        ['“이제 진짜 섬이 바뀌면 이쪽도 같이 바뀝니다” ' + cite('L1935'), '섬의 모두가 깎은 보스 HP 가 모두의 화면에서 같이 줄어듭니다']
      ], 'is-quotes is-pairs') +
      '<h3 class="ans-h3">위배되지 않는 선 6개</h3>' +
      '<ol class="ans-lines">' +
        '<li><b>비밀은 쓰지 않습니다.</b> 원문과 대조해 건드리면 안 되는 비밀·설정을 목록으로 만들어 두고 글을 그 목록으로 봅니다.</li>' +
        '<li><b>보스는 섬 지도의 자리에서.</b> 롤러코스터 동쪽 끝 나무 터널, ‘관리동 · 정비동’의 코스터 차량입니다. 날씨나 누구의 탓으로 만들지 않습니다.</li>' +
        '<li><b>스킬은 놀이기구의 원문 기능에서.</b> 롤러코스터는 “물을 순환시켜 맑은 물이 흐르도록” ' + cite('L79') + ' 하니 물 계열입니다. 관람차 “태양광을 만들어 나무와 식물에게 물을” ' + cite('L77') + '은 햇빛 · 숲 계열로 남겨 둡니다.</li>' +
        '<li><b>인물에게 새 대사를 주지 않습니다.</b> 섬에서 말하는 것은 전광판과 아이들, 정해진 말만 하는 파티 봇뿐입니다.</li>' +
        '<li><b>시점을 정하지 않습니다.</b> 이야기의 몇 장 뒤라고 말하지 않습니다.</li>' +
        '<li><b>아이는 이름 없는 사람입니다.</b> 직업이나 소속을 붙이지 않고 이름(예: 지안)으로만 부릅니다. 첫 문구도 받는 이가 ‘당신’인 원문 초대 카드 문장입니다. “당신만의 특별한 모험이 시작됩니다.” ' + cite('L30') + '</li>' +
      '</ol>' +
      '<p class="ans-note">5장의 장치를 공간 설정으로 쓰는 것에는 10월 19일에 챕터5 섬 지도를 참고하라는 답을 받았고, 그에 맞춘 내용은 <button type="button" class="pg-link" data-goto="c1">위 ①</button>에 있습니다.</p>' +
      seeRow([see('도로랜드 섬', { to: 'island' })])
    ));

    /* ② 어느 파트 */
    h.push(sec('q2', ask('②', '근거 · 들어갈 자리', Q.q2, WHO),
      '<h2 id="pg-q2-h">마이룸입니다. 파란 포털 너머가 가상의 섬입니다</h2>' +
      '<p>오래 머무는 콘텐츠라서 아이가 이미 들르는 곳에 둡니다. 마이룸은 이미 3D이고 채팅, 참가자 수, 랭킹(R), 칭호북(T), 인벤토리(I), 우편함이 있습니다. 새로 만드는 것은 포털 너머 공간 하나와 대시보드 카드 하나뿐입니다.</p>' +
      '<ol class="ans-path" aria-label="들어가는 길">' +
        '<li><b>대시보드</b><span>‘이번 달 토벌’ 카드 하나를 얹습니다. 섬 전체 HP · 남은 날 · 내 순위, 지금 ' + esc(get('online', 23)) + '명</span></li>' +
        '<li><b>마이룸</b><span>지금 있는 3D 방 그대로</span></li>' +
        '<li><b>파란 포털</b><span>걸어 들어갑니다</span></li>' +
        '<li><b>가상의 섬</b><span>같은 채널 아이들과 걷고 스킬을 씁니다</span></li>' +
        '<li><b>점검대 · 보스 포털</b><span>롤러코스터 점검대 = 미니게임, 나무 터널 = 월드 보스 토벌</span></li>' +
      '</ol>' +
      table(['도로버스에 이미 있는 것 (그대로 씁니다)', '새로 얹는 것'], [
        ['마이룸 3D 방, 채팅, 참가자 수', '포털 너머 가상의 섬(같은 채널이 함께 쓰는 3D 공간)'],
        ['랭킹 R, 칭호북 T, 인벤토리 I, 우편함', '그 안에 담기는 이달 딜 순위, 토벌 칭호, 보상 상자 · 마이룸 가구'],
        ['대시보드', '‘이번 달 토벌’ 카드 하나']
      ], 'is-pairs') +
      seeRow([see('대시보드 카드부터', { to: 'dashboard' }), see('마이룸 포털', { to: 'room' })])
    ));

    /* ③ 기여 */
    h.push(sec('q3', ask('③', '설계 · 기여', Q.q3, WHO),
      '<h2 id="pg-q3-h">토벌 한 판의 딜만큼 섬 전체 HP 가 줄어듭니다</h2>' +
      '<p class="ans-eq">' + fmt(w.hpMax) + '</p>' +
      '<p class="ans-eq__sub">' + esc(w.month) + ' 월드 보스 「' + esc(w.boss) + '」의 섬 전체 HP</p>' +
      '<p class="ans-eq__now">지금 남은 HP <b class="pg-num">' + fmt(w.hpLeft) + '</b> <span class="pg-ex">예시</span></p>' +
      '<p>파티 4명이 2분 동안 싸운 딜이 모두 섬 전체 HP 에서 빠지고, 결과 화면에서 HP 막대가 줄어드는 것을 봅니다. 내 딜은 이달 딜 순위에 쌓입니다.</p>' +
      '<p>진행은 전체 공동입니다. 모든 채널의 토벌이 한 보스 HP 에 모입니다. 실제 운영에서는 운영자 화면에서 섬 전체 HP 와 기간을 정해 한 달 안에 끝나게 맞춥니다(시범 뒤 조정).</p>' +
      seeRow([see('이번 달 토벌 카드', { to: 'dashboard' })])
    ));

    /* ③ 업그레이드 */
    h.push(sec('q3b', ask('③', '설계 · 업그레이드', Q.q3b, WHO),
      '<h2 id="pg-q3b-h">스킬이 열리고, 레벨이 오르면 모양이 바뀌고, 그 스킬로 더 세게 싸웁니다</h2>' +
      '<p>셀만 주지 않습니다. 셀은 판마다 조금이고, 업그레이드의 본체는 내 스킬과 레벨입니다(<button type="button" class="pg-link" data-goto="grow">성장 셋</button>).</p>' +
      growHTML() +
      '<p>매달 1일에는 이달 순위만 처음으로 돌리고, 스킬 · 레벨 · 칭호는 그대로 둡니다.</p>' +
      '<p class="ans-tip">완성본 오른쪽 아래 <b>시연 도구</b>의 ‘한 달 뒤’로 토벌 완료와 순위 보상을 볼 수 있습니다.</p>' +
      seeRow([see('롤러코스터 점검대', { to: 'island' })])
    ));

    /* ③ 여럿이 */
    h.push(sec('q3c', ask('③', '설계 · 여럿이', Q.q3c, WHO),
      '<h2 id="pg-q3c-h">예. 섬은 함께, 토벌은 파티 4명이, 보스 HP 는 섬의 모두가 깎습니다</h2>' +
      '<dl class="ans-scale">' +
        '<div><dt class="pg-num">최대 30명</dt><dd><b>섬</b> 같은 채널 아이들이 함께 걷고, 채팅하고, 감정표현을 합니다.</dd></div>' +
        '<div><dt class="pg-num">4명</dt><dd><b>토벌</b> 보스 포털 앞에서 파티를 이룹니다. 빈자리는 봇이 채우고, 친구가 접속해 있으면 진짜 사람입니다.</dd></div>' +
        '<div><dt class="pg-num">모두</dt><dd><b>진행</b> 모든 채널 · 모든 파티의 딜이 한 보스 HP 에 모입니다.</dd></div>' +
      '</dl>' +
      '<p><b>같이 했다는 증거.</b> 결과 화면에 파티 딜 순위와 내 몫(%)이 남고, 이달 딜 순위에 쌓입니다. 친구가 진짜 사람이면 파티장 화면이 토벌 규칙을 돌리고 친구는 명령만 보내, 서로 같은 장면을 봅니다.</p>' +
      '<p><b>혼자일 때.</b> 빈자리는 봇이 채워 바로 들어갑니다. 기다리지 않습니다.</p>' +
      seeRow([see('보스 포털', { to: 'island' })])
    ));

    /* ④ 재미·보상 */
    var items = (R.items || []).map(function (it) { return esc(it.name) + ' ×' + it.n; }).join(' · ');
    var tiers = (R.tiers || []).map(function (t) { return esc(t.name) + ' ' + esc(t.item); }).join(' · ');
    h.push(sec('q4', ask('④', '설계 · 재미와 보상', Q.q4 + '…', WHO),
      '<h2 id="pg-q4-h">핵심 재미는 함께 싸우는 협동과, 내 스킬이 자라는 성장입니다</h2>' +
      '<p>받쳐 주는 재미는 다섯 가지입니다. 즉시 결과(보스 HP 가 눈앞에서 줄어듦), 남이 봄(이달 딜 순위 · 섬 전광판), 다음 목표가 보임(남은 HP · 다음 스킬 레벨), 난이도와 보상의 비례(필살기 해일은 1,000m 과제), 멋있어짐(스킬 레벨마다 이펙트가 바뀜).</p>' +
      '<h3 class="ans-h3">보상은 언제, 어디에 남나</h3>' +
      table(['언제', '나', '함께', '섬에 남는 것'], [
        ['토벌 한 판', '셀 +' + R.cellsPerRaid + ' · 우편함 보상 상자(' + items + ') · 사람 경험치', '파티 딜 순위 · 내 몫', '섬 전체 HP 가 줄어듦'],
        ['미니게임 한 판', '새 스킬 · 스킬 경험치 +' + (SK() ? SK().XP_MINIGAME : 300), '', ''],
        ['이달 (토벌 완료)', '순위 보상(' + tiers + ') · 칭호 · 셀 +' + R.monthCells, '섬의 모두가 함께 잡음', '다음 달 새 보스']
      ], 'is-rewards') +
      '<h3 class="ans-h3">셀 흐름: 얻는 곳과 쓰는 곳</h3>' +
      '<div class="ans-ledger">' +
        '<div class="ans-ledger__col"><p class="ans-ledger__h">얻기</p>' +
          '<p class="ans-ledger__row"><span class="pg-num">+' + R.cellsPerRaid + '</span><span>토벌 한 판마다</span></p>' +
          '<p class="ans-ledger__row is-sum"><span class="pg-num">+' + R.monthCells + '</span><span>섬 전체가 보스를 잡은 달, 순위 보상 편지에</span></p>' +
        '</div>' +
        '<div class="ans-ledger__col"><p class="ans-ledger__h">쓰기</p>' +
          '<p class="ans-ledger__row"><span class="pg-num">상점</span><span>지금 있는 가구 · 스킨</span></p>' +
        '</div>' +
      '</div>' +
      '<p><b>셀로 진행을 사지 못합니다.</b> 스킬 레벨은 미니게임과 쓰기로만, 보스 HP 는 싸워야만 줄어듭니다(<button type="button" class="pg-link" data-goto="money">재화 흐름</button>).</p>' +
      '<p class="ans-cut"><span class="ans-cut__k">버린 것</span><s>뽑기</s><s>연속 출석 손실</s><s>먼저 온 사람만 보상</s><s>셀로 진행 사기</s><s>배신자 역할</s></p>' +
      '<p><b>과몰입과 안전.</b> 운영자가 정한 시간(기본 30분)마다 쉬어 가기를 안내합니다. 파티 안의 말은 정해진 말만, 섬 채팅은 전화번호 · 아이디 · 주소를 가리고, 신고하면 그 아이 글이 바로 가려집니다. 보호자 · 선생님 화면에 노는 시간과 토벌 판 수가 보입니다(<button type="button" class="pg-link" data-nav="' + navAttr({ to: 'operator', section: 'safety' }) + '">운영자 화면 · 안전</button>).</p>' +
      seeRow([see('칭호북·랭킹·인벤토리 (마이룸에서 T·R·I)', { to: 'room' })])
    ));

    /* ④ 강의 연결 */
    h.push(sec('q4b', ask('④', '설계 · 강의 연결', Q.q4b, WHO),
      '<h2 id="pg-q4b-h">뺍니다. 게임 중에 강의는 뜨지 않고, 수업 진도와도 묶지 않습니다</h2>' +
      '<p>점검대의 고장 고치기(회로 · 블록)는 걷었습니다. 11월 25일 “학습 요소는 필요 없다, 재미만 있으면 된다”는 말씀대로, 점검대는 누구나 하는 롤러코스터 미니게임이 되었습니다. 레일을 이어 코스터를 달리게 하고, 신호등을 켜고, 과제를 깨면 스킬이 열립니다. 져도 깎이는 것 없이 다시 하면 됩니다.</p>' +
      seeRow([see('롤러코스터 점검대', { to: 'island' })])
    ));

    /* 지표 */
    h.push(sec('metrics', ask('지표', '검증', '지표(재접속·체류 시간·셀 사용)를 정하고 검증', '평가 기준 ‘체계성’'),
      '<h2 id="pg-metrics-h">다시 오는지, 끝까지 싸우는지, 스킬과 셀이 도는지 잽니다</h2>' +
      table(['지표', '정의', '목표 (가설)'], [
        ['수업 없는 날 접속', '주 1회 수업 외 접속일', '주 2일 이상인 아이 40%'],
        ['토벌 참여', '이달 토벌을 한 판 이상 한 아이', '70%'],
        ['평균 딜', '한 판 내 딜 평균, 사람 레벨대별', '레벨대마다 고르게 (한쪽이 너무 크면 스킬 숫자를 고침)'],
        ['스킬 열기', '기본(물) 밖으로 연 기구 계열 수', '첫 주에 1개'],
        ['셀 순환', '얻은 셀 중 쓴 비율', '50%'],
        ['체류', '하루 접속 시간', '10~20분 (넘기면 쉬어 가기 안내)']
      ], 'is-metrics') +
      '<p>검증은 세 걸음입니다. 체험판 학생 계정 2개로 파티 토벌을 시연하고, 반 하나(5~10명)로 2주 시범을 한 뒤, 위 지표를 잽니다. 운영자 화면의 통계가 같은 지표를 보여 줍니다(예시 데이터).</p>' +
      '<div class="ans-see"><button type="button" class="pg-btn" data-nav="' + navAttr({ to: 'operator', section: 'stats' }) + '">운영자 화면에서 통계 보기</button></div>'
    ));

    /* 끝 */
    h.push(
      '<footer class="ans-foot">' +
        '<h2 class="ans-foot__h">완성본 안내</h2>' +
        '<p>섬의 다른 아이들 · 파티 친구는 컴퓨터가 움직입니다(서버에 친구가 접속해 있으면 진짜 사람). 화면 속 숫자는 예시입니다.</p>' +
        '<p>오른쪽 아래 시연 도구로 한 달 뒤로 넘길 수 있습니다.</p>' +
        '<div class="ans-see">' +
          '<button type="button" class="pg-btn" data-nav="' + navAttr({ to: 'dashboard' }) + '">대시보드부터 직접 해 보기</button>' +
          '<button type="button" class="pg-btn is-quiet" data-goto="flow">최종 흐름 다시 보기</button>' +
          '<button type="button" class="pg-btn is-quiet" data-tab="operator">운영자 화면 보기</button>' +
        '</div>' +
      '</footer>'
    );

    return '<div class="pg-scroll" data-scroll tabindex="-1"><article class="ans-sheet" aria-labelledby="pg-top-h">' + h.join('') + '</article></div>';
  }

  /* ── 10월 19일 질문 다섯 개 + 확인받을 것 ── */
  function newAnswers(h, R) {
    /* ① 섬 컨셉 */
    h.push(sec('c1', ask('①', '세계관 · 섬 컨셉', Q2.c1, WHO2),
      '<h2 id="pg-c1-h">섬은 보내 주신 지도와 같게, 섬에서 하는 일은 캠프와 다르게 합니다</h2>' +
      '<p>챕터5 페이지의 섬 지도를 보고 장소 이름과 자리를 맞췄습니다. 관람차는 섬에서 가장 높은 언덕, 하모니아는 중앙 광장, 롤러코스터 동쪽 끝에 나무 터널이 있습니다. 시안의 장소 이름이 지도와 어긋나지 않는지 자동으로 검사합니다(어긋남 0). 작은 지도에서 장소와 보스 구역을 봅니다.</p>' +
      table(['', '겨울 챕터5', '가상의 섬 (저희)'], [
        ['언제', '겨울 며칠', '1년 내내, 수업 없는 날'],
        ['어디서', '캠퍼스 · 오프라인', '도로버스 마이룸 · 온라인'],
        ['하는 일', '사물을 스캔해 기록 되살리기', '미니게임으로 스킬 얻기 · 파티로 월드 보스 토벌'],
        ['인원', '조', '파티 4명 · 섬 전체'],
        ['이야기', '섬의 큰 사건', '이달의 보스(섬 지도 자리 그대로)']
      ], 'is-pairs') +
      '<p>캠프에서 쓰는 장치(스캔, 기록 되살리기, 조 활동)와 이야기의 큰 사건은 쓰지 않습니다. 겨울 캠프에 온 아이에게는 그 섬에 계속 머무는 곳, 캠프 전 아이에게는 섬에 먼저 익숙해지는 곳이 되게 하려는 것입니다.</p>' +
      '<p><b>합칠 준비.</b> 지금 3D 섬은 임시입니다. 장소를 카드 한 장(이름 · 자리)으로 관리해 두어, 챕터5 섬 3D를 받으면 그 위에 점검대 미니게임과 보스 포털만 다시 붙이면 됩니다. 공개 전인 장소는 꺼 둡니다.</p>' +
      seeRow([see('도로랜드 섬', { to: 'island' })])
    ));

    /* ② 매칭 · 음성 */
    h.push(sec('c2', ask('②', '설계 · 매칭과 음성', Q2.c2, WHO2),
      '<h2 id="pg-c2-h">네. 파티는 보스 포털 앞 파티 찾기에서 만납니다. 음성은 켜지 않습니다</h2>' +
      '<p>열린 섬에서 아이들이 흩어지지 않게, 파티를 이루는 곳을 보스 포털 한 곳으로 모았습니다.</p>' +
      '<ol class="ans-path is-4" aria-label="파티를 이루는 길">' +
        '<li><b>보스 포털</b><span>롤러코스터 나무 터널. 다가가면 파티 찾기 창이 열립니다</span></li>' +
        '<li><b>코드로 초대</b><span>친구에게 4글자 코드를 알려 주면 같은 파티로</span></li>' +
        '<li><b>빠른 매칭</b><span>열린 파티 중 사람이 많은 곳에 자동으로</span></li>' +
        '<li><b>빈자리는 봇</b><span>혼자여도 바로 들어갑니다</span></li>' +
      '</ol>' +
      '<p><b>진짜로 함께 접속합니다.</b> 도로버스와 같은 스택(Node · Express · Socket.IO · PostgreSQL)으로 서버를 붙였습니다. 파티장 화면이 토벌 규칙을 돌리고 친구는 명령만 보냅니다. 서버는 정해진 숫자 모양만 나르고 글은 하나도 나르지 않습니다. 지금 보시는 링크는 서버 없이 열리는 시안이라 봇이 파티가 됩니다.</p>' +
      '<h3 class="ans-h3">음성</h3>' +
      table(['사이', '소통하는 법'], [
        ['처음 만난 아이', '파티 안에선 정해진 말만 · 섬 채팅은 가림(전화번호 · 아이디 모양) · 신고하면 바로 가림 · 음성 없음'],
        ['친구로 맺은 사이 + 보호자 동의', '2차로 음성을 켤 수 있게(도로버스의 화상 스택으로)']
      ], 'is-pairs') +
      '<p>도로버스 아이들은 11~15세입니다. 큰 게임들도 13세 미만은 음성을 막거나 보호자 동의 뒤에만 켭니다. 그래서 토벌을 음성 없이도 되게 짰습니다. 바닥 공격 범위가 미리 보이고, 봇이 ‘가운데로!’ 같은 정해진 말로 알려 줍니다.</p>' +
      seeRow([see('보스 포털 · 파티 찾기', { to: 'island' })])
    ));

    /* ③ 업그레이드 극대화 */
    h.push(sec('c3', ask('③', '설계 · 업그레이드', Q2.c3, WHO2),
      '<h2 id="pg-c3-h">놀이기구마다 스킬이 열리고, 그 스킬은 섬과 토벌에서 함께 씁니다</h2>' +
      '<p>중간발표에서 “가을 내내 관람차만 고치나”라는 질문을 받았습니다. 이제 놀이기구 미니게임마다 그 기구의 원문 기능 계열 스킬이 열리고, 매달 다른 보스가 옵니다. 단계가 차면 셀이 아니라 <b>새로 할 수 있는 것</b>이 생깁니다.</p>' +
      table(['갈래', '어떻게 오르나', '무엇이 열리나'], [
        ['스킬', '놀이기구 미니게임의 과제. 시연은 롤러코스터 = 물 계열 넷', '도감에 주르륵 모이고, Q W E R 에 골라 끼웁니다'],
        ['스킬 레벨', '미니게임 한 판 크게, 쓰면 조금', '이펙트가 물방울 → 물결 → 바다로 바뀝니다'],
        ['사람 레벨', '토벌 한 판마다', '체급(피해) · 체력'],
        ['이달', '섬 전체 HP 를 같이 깎음', '순위 보상 · 칭호 · 마이룸 가구, 다음 달 새 보스']
      ], 'is-pairs') +
      '<h3 class="ans-h3">나에게 남는 것</h3>' +
      '<ul class="ans-keep">' +
        '<li><b>스킬 도감</b><span>놀이기구마다 줄이 있고, 연 스킬이 모입니다. 매달 처음으로 돌아가지 않습니다</span></li>' +
        '<li><b>사람 레벨</b><span>체급이 올라 다음 토벌이 더 셉니다</span></li>' +
        '<li><b>칭호</b><span>한 일로만 부릅니다. 첫 토벌, 물살 타는 아이, 단골 토벌대</span></li>' +
        '<li><b>마이룸 가구</b><span>이달 순위 보상(롤롤이 인형). 참여한 아이 모두에게 부품 상자</span></li>' +
      '</ul>' +
      '<p>셀은 판마다 ' + R.cellsPerRaid + '셀로 조금이고, 셀로 스킬 레벨이나 보스 HP 를 사지 못합니다.</p>' +
      '<div class="ans-see"><button type="button" class="pg-btn is-quiet" data-goto="grow">성장 셋 보기</button>' +
        see('롤러코스터 점검대', { to: 'island' }) + '</div>'
    ));

    /* ④ 처음 배우는 아이 */
    h.push(sec('c4', ask('④', '설계 · 처음 하는 아이', Q2.c4, WHO2),
      '<h2 id="pg-c4-h">수업을 몰라도 됩니다. 미니게임 과제 안내, 같은 조작, 봇 파티</h2>' +
      '<ol class="ans-lines">' +
        '<li><b>미니게임은 키 몇 개.</b> 과제가 화면에 차례로 뜨고, 깨면 스킬이 열립니다.</li>' +
        '<li><b>조작은 어디서나 같습니다.</b> 우클릭 이동 · Q W E R 겨누고 클릭 · D 구르기. 마이룸에서 익힌 대로 섬과 토벌에서 씁니다.</li>' +
        '<li><b>처음 스킬 하나는 열린 채.</b> 물방울 폭탄으로 섬의 작은 이상 현상을 치우며 익힙니다.</li>' +
        '<li><b>혼자여도 바로.</b> 빈자리는 봇이 채운 파티로 토벌에 들어갑니다.</li>' +
        '<li><b>져도 깎이는 것 없음.</b> 2분이면 끝나고, 다시 들어가면 됩니다.</li>' +
      '</ol>' +
      '<p>게임은 수업 진도를 모릅니다. 수업을 들었든 안 들었든 모두 같은 섬, 같은 보스에서 시작합니다.</p>' +
      seeRow([see('롤러코스터 미니게임', { to: 'island' })])
    ));

    /* ⑤ 2년 과정 */
    h.push(sec('c5', ask('⑤', '설계 · 과정과 시즌', Q2.c5, WHO2),
      '<h2 id="pg-c5-h">게임은 2년 과정과 따로 돕니다. 매달 새 월드 보스입니다</h2>' +
      '<p>보내 주신 운영표를 보고 처음엔 수업 레벨과 시즌을 맞추려 했지만, 3차 답의 말씀대로 완전히 뗐습니다. 아이마다 진도가 달라도 섬은 모두 같은 달력으로 돕니다.</p>' +
      table(['매달 1일에', '무엇'], [
        ['처음으로', '이달 딜 순위 · 섬 전체 HP(새 보스)'],
        ['그대로', '스킬 · 스킬 레벨 · 사람 레벨 · 칭호 · 마이룸 가구']
      ], 'is-pairs') +
      '<p><b>왜 한 달인가.</b> 끝이 보이는 길이라 이달 안에 순위를 노릴 이유가 생기고, 다음 달엔 모두 같은 줄에서 새 보스와 다시 겨룹니다.</p>' +
      '<p><b>오래 할수록 쌓이는 것.</b> 스킬 도감과 레벨입니다. 오래 한 아이는 더 많은 스킬을 골라 끼우고 더 세게 싸웁니다. 학년이 아니라 섬에서 쌓은 것으로 정합니다.</p>' +
      '<div class="ans-see"><button type="button" class="pg-btn is-quiet" data-goto="flow">최종 흐름 다시 보기</button></div>'
    ));

    /* 확인받을 것 */
    h.push(sec('confirm', ask('확인', '회사에 여쭐 것', null, null),
      '<h2 id="pg-confirm-h">이번에 확인받고 싶은 것</h2>' +
      '<ol class="ans-confirm">' +
        '<li>챕터5 섬이 완성되면 저희 토벌 흐름(점검대 미니게임 · 나무 터널 보스 포털)을 그 섬 위에 얹어도 될까요? 롤러코스터 · 나무 터널 · 정비동 일부를 3D 파일로 받을 수 있을지 여쭙습니다.</li>' +
        '<li>보스(정비동에서 폭주한 코스터 차량)와 섬의 작은 이상 현상이 세계관에 맞는지, 피해야 할 장소나 장치가 있는지 여쭙습니다.</li>' +
        '<li>스킬 · 칭호 · 보상 가구의 이름과 모양을 세계관에 맞춰 함께 정해 주실 수 있을지 여쭙습니다. 펫은 도로버스에 있는 것을 그대로 쓰려 합니다.</li>' +
        '<li>매달 새 보스를 회사 이벤트 달력과 맞출 것이 있는지 여쭙습니다.</li>' +
        '<li>나이 차가 큰 아이들이 같은 파티에 섞여도 될까요? 차이가 크면 비슷한 나이끼리 채널을 나누려 합니다.</li>' +
      '</ol>'
    ));
  }

  /* ═════════════════════════ 2. 운영자 화면 — 토벌 운영 ═════════════════════════
     여섯 칸: 이번 달 월드 보스 · 보상표 · 스킬 숫자 · 보스 퀴즈(문제 은행, 기획/31) · 안전 · 통계. 숫자는 DL.Ops(ops.js)로만 읽고 쓴다.
     저장 = DL.Ops.setX(값) → 검사를 통과하면 앱 상태 · 보상표 · 스킬에 바로 쓰고 'ops' 이벤트 → 대시보드 · 섬 전광판 · 토벌이 새 값을 읽는다. */

  var VIEWS = [
    { id: 'boss', label: '이번 달 월드 보스' },
    { id: 'rewards', label: '보상표' },
    { id: 'skills', label: '스킬 숫자' },
    { id: 'quiz', label: '보스 퀴즈' },
    { id: 'safety', label: '안전' },
    { id: 'stats', label: '통계' }
  ];
  var VIEW_ALIAS = { ai: 'boss', make: 'boss', faults: 'boss', today: 'boss', tomorrow: 'boss', templates: 'boss', template: 'boss', reward: 'rewards' };
  function normView(v) { v = VIEW_ALIAS[v] || v; return VIEWS.some(function (x) { return x.id === v; }) ? v : 'boss'; }
  var opView = 'boss';
  var note = {};   // 칸마다 마지막 저장 결과 { ok, text, errors }

  function OPS() { return DL.Ops || null; }

  function operatorHTML() {
    return '<div class="op">' +
      '<nav class="op-nav" aria-label="운영자 화면 메뉴">' +
        '<p class="op-nav__title">토벌 운영</p>' +
        '<ul class="op-nav__list">' + VIEWS.map(function (v) {
          return '<li><button type="button" class="op-nav__item" data-view="' + v.id + '"' + (v.id === opView ? ' aria-current="page"' : '') + '><span>' + v.label + '</span></button></li>';
        }).join('') + '</ul>' +
        '<p class="op-nav__foot">저장하면 앱에 바로 반영됩니다(대시보드 · 섬 전광판 · 토벌 · 결과). 시연이라 새로고침하면 처음 값으로 돌아가고, 실제 서비스에서는 서버의 운영 표에 저장합니다.</p>' +
      '</nav>' +
      '<div class="op-main" data-scroll tabindex="-1"><div class="op-view" data-view-root>' + viewHTML(opView) + '</div></div>' +
    '</div>';
  }

  function viewHTML(v) {
    if (!OPS()) return viewHead('운영자 화면', '운영 숫자(ops.js)를 불러오지 못했습니다.');
    if (v === 'rewards') return rewardsHTML();
    if (v === 'skills') return skillsHTML();
    if (v === 'quiz') return quizHTML();
    if (v === 'safety') return safetyHTML();
    if (v === 'stats') return statsHTML();
    return bossHTML2();
  }

  function viewHead(title, desc, extra) {
    return '<header class="op-head"><h1 class="op-head__title">' + title + (extra || '') + '</h1>' +
      (desc ? '<p class="op-head__desc">' + desc + '</p>' : '') + '</header>';
  }

  /* 입력 한 줄: 이름 · 칸 · 단위. key 는 'hpMax' · 'items.0.n' · 'list.dash.cd' · 'parent.playTime' 같은 길 */
  function numRow(label, key, value, unit, o) {
    o = o || {};
    return '<label class="op-num"><span>' + label + (o.sub ? '<small class="op-sub">' + o.sub + '</small>' : '') + '</span><span class="op-num__in">' +
      '<input type="number" inputmode="decimal" data-k="' + key + '" value="' + esc(value) + '"' +
      (o.min != null ? ' min="' + o.min + '"' : '') + (o.max != null ? ' max="' + o.max + '"' : '') + ' step="' + (o.step || 1) + '"' + (o.disabled ? ' disabled' : '') + '>' +
      '<i aria-hidden="' + (unit ? 'false' : 'true') + '">' + (unit || '') + '</i></span></label>';
  }
  function textRow(label, key, value, o) {
    o = o || {};
    return '<label class="op-num"><span>' + label + (o.sub ? '<small class="op-sub">' + o.sub + '</small>' : '') + '</span><span class="op-num__in">' +
      '<input type="' + (o.type || 'text') + '" class="is-text' + (o.wide ? ' is-wide' : '') + '" data-k="' + key + '" value="' + esc(value) + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + '>' +
      '<i aria-hidden="true"></i></span></label>';
  }
  // 고르기 한 줄(치장처럼 정해진 목록에서): list = [{ id, name }] · '' = 없음
  function selectRow(label, key, value, list, o) {
    o = o || {};
    return '<label class="op-num"><span>' + label + (o.sub ? '<small class="op-sub">' + o.sub + '</small>' : '') + '</span><span class="op-num__in">' +
      '<select class="is-text is-wide" data-k="' + key + '">' + [{ id: '', name: o.none || '없음' }].concat(list).map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === value ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select>' +
      '<i aria-hidden="true"></i></span></label>';
  }
  function acts(part) {
    var n = note[part];
    return '<div class="op-editor__act"><button type="button" class="pg-btn" data-act="save" data-part="' + part + '">저장 · 바로 반영</button>' +
      '<button type="button" class="pg-btn is-quiet" data-act="reset" data-part="' + part + '">처음 값으로</button></div>' +
      '<div data-note="' + part + '">' + noteHTML(n) + '</div>';
  }
  function noteHTML(n) {
    if (!n) return '';
    if (n.ok) return '<p class="op-done" role="status">' + n.text + '</p>';
    return '<ul class="op-warn" role="alert">' + n.errors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>';
  }
  function form(part, fields, calc) {
    return '<div class="op-reward">' +
      '<form class="op-reward__form" data-form="' + part + '" onsubmit="return false">' + fields + acts(part) + '</form>' +
      '<aside class="op-reward__calc" aria-label="이 값이면" data-calc="' + part + '">' + calc + '</aside>' +
    '</div>';
  }
  function calcRow(k, v) { return '<div class="op-calc__row"><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }

  // 폼 → 값 묶음 (저장 전 미리 보기에도 쓴다). 'items.0.n' → { items: [{ n }] }, 'list.dash.cd' → { list: [{ id: 'dash', cd }] }
  function readForm(part) {
    var f = $('[data-form="' + part + '"]');
    var out = {};
    if (!f) return out;
    $$('[data-k]', f).forEach(function (inp) {
      if (inp.type === 'radio' && !inp.checked) return;   // 라디오는 고른 것 하나만(보스 퀴즈 정답)
      var path = inp.getAttribute('data-k').split('.');
      var v = inp.type === 'checkbox' ? inp.checked : inp.value;
      if (path[0] === 'list') {
        out.list = out.list || [];
        var row = out.list.filter(function (r) { return r.id === path[1]; })[0];
        if (!row) { row = { id: path[1] }; out.list.push(row); }
        row[path[2]] = v;
        return;
      }
      var cur = out;
      for (var i = 0; i < path.length - 1; i++) {
        var k = /^\d+$/.test(path[i]) ? +path[i] : path[i];
        if (cur[k] == null) cur[k] = /^\d+$/.test(path[i + 1]) ? [] : {};
        cur = cur[k];
      }
      cur[path[path.length - 1]] = v;
    });
    return out;
  }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[,\s]/g, '')); return isFinite(n) ? n : 0; }

  /* ── 이번 달 월드 보스 ── */
  function bossHTML2() {
    var b = OPS().boss();
    return viewHead('이번 달 월드 보스', '이달 보스 이름 · 섬 전체가 같이 깎는 HP · 기간을 정합니다. 저장하면 대시보드 ‘이번 달 토벌’ 카드, 섬 3D 전광판 · 보스 판, 이번 달 토벌 창, 토벌 화면과 결과가 새 값을 읽습니다.') +
      form('boss',
        '<fieldset class="op-fs"><legend>보스</legend>' +
          textRow('보스 이름', 'name', b.name, { max: 12, sub: '섬 지도 ‘관리동 · 정비동’에서 폭주한 코스터 차량' }) +
          textRow('달', 'month', b.month, { max: 6, sub: '“12월”처럼' }) +
        '</fieldset>' +
        '<fieldset class="op-fs"><legend>HP</legend>' +
          numRow('섬 전체 HP', 'hpMax', b.hpMax, 'HP', { min: 1000, step: 1000 }) +
          numRow('지금 남은 HP', 'hpLeft', b.hpLeft, 'HP', { min: 0, step: 1000, sub: '0 이면 토벌 완료' }) +
        '</fieldset>' +
        '<fieldset class="op-fs"><legend>기간</legend>' +
          textRow('시작', 'start', b.start, { type: 'date' }) +
          textRow('끝', 'end', b.end, { type: 'date' }) +
          numRow('남은 날', 'days', b.days, '일', { min: 0, max: 62 }) +
        '</fieldset>',
        bossCalc(b));
  }
  function bossCalc(b) {
    var hpMax = num(b.hpMax), hpLeft = num(b.hpLeft), days = num(b.days), k = hpMax > 0 ? Math.max(0, Math.min(1, hpLeft / hpMax)) : 0;
    var online = +get('online', 23) || 23, party = 712500;   // 파티 한 판 딜 예시(시연 판과 같은 크기)
    var perDay = days > 0 ? hpLeft / days : hpLeft;
    var line = hpLeft <= 0 ? '토벌 완료! ' + esc(b.month) + ' 월드 보스 ' + esc(b.name) + ' 모두 함께 잡았어요'
      : esc(b.month) + ' 월드 보스 ' + esc(b.name) + '  남은 HP ' + Math.round(k * 100) + '%  남은 날 ' + days + '일';
    var warn = [];
    if (days > 0 && perDay / online > 200000) warn.push('하루에 한 아이가 깎아야 할 HP 가 커요(파티 한 판의 4분의 1 이상). HP 를 줄이거나 기간을 늘려 보세요.');
    if (hpLeft > 0 && days === 0) warn.push('남은 날이 0 인데 HP 가 남아 있어요. 시연 도구 ‘한 달 뒤’로 토벌 완료를 보여 줄 수 있어요.');
    return '<p class="op-calc__h">미리 보기 · 저장하면 이렇게 보여요</p>' +
      '<div class="op-sign" style="margin-top:10px"><span class="op-sign__k">섬 전광판</span><span class="op-sign__t">' + line + '</span></div>' +
      '<div class="op-hpbar" role="img" aria-label="남은 HP ' + Math.round(k * 100) + '%"><i style="width:' + (k * 100).toFixed(1) + '%"></i><span>' + fmt(hpLeft) + ' / ' + fmt(hpMax) + '</span></div>' +
      '<dl class="op-calc">' +
        calcRow('하루에 깎아야 할 HP', '<b class="pg-num">' + fmt(perDay) + '</b>') +
        calcRow('섬 ' + online + '명이면 한 명당 하루', '<b class="pg-num">' + fmt(perDay / online) + '</b>') +
        calcRow('파티 한 판(약 ' + fmt(party) + ')으로', '<b class="pg-num">' + fmt(Math.ceil(hpLeft / party)) + '</b>판 <small>(예시)</small>') +
      '</dl>' +
      '<p class="op-calc__note">섬의 모두가 같은 HP 를 깎습니다. 셀로 HP 를 줄일 수는 없고, 싸워야만 줄어듭니다.</p>' +
      (warn.length ? '<ul class="op-warn">' + warn.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '');
  }

  /* ── 보상표 ── */
  function rewardsHTML() {
    var r = OPS().rewards();
    var cut = r.tiers.filter(function (t) { return t.max !== Infinity; });
    return viewHead('보상표', '토벌 한 판 · 이달 순위 보상 · 칭호를 정합니다. 저장하면 다음 결과 화면의 셀, 우편함 편지, 이번 달 토벌 창, 칭호북(T)이 새 값을 씁니다.') +
      form('rewards',
        '<fieldset class="op-fs"><legend>토벌 한 판</legend>' +
          numRow('판마다 셀', 'cellsPerRaid', r.cellsPerRaid, '셀', { min: 0, max: 500, sub: '단순 셀 획득이 되지 않게 조금만' }) +
          r.items.map(function (it, i) {
            return textRow('보상 상자 물건 ' + (i + 1), 'items.' + i + '.name', it.name, { max: 20 }) + numRow('　개수', 'items.' + i + '.n', it.n, '개', { min: 0, max: 99 });
          }).join('') +
        '</fieldset>' +
        '<fieldset class="op-fs"><legend>이달 딜 순위 보상 (토벌 완료 때 우편함)</legend>' +
          cut.map(function (t, i) {
            return numRow(esc(t.name) + ' — 몇 위까지', 'tiers.' + i + '.max', t.max, '위', { min: 1, max: 100 }) + textRow('　물건', 'tiers.' + i + '.item', t.item, { max: 30, wide: true });
          }).join('') +
          r.tiers.filter(function (t) { return t.max === Infinity; }).map(function (t) {
            var i = r.tiers.indexOf(t);
            return textRow('모두에게 — 물건', 'tiers.' + i + '.item', t.item, { max: 30, wide: true });
          }).join('') +
          numRow('토벌 완료 셀', 'monthCells', r.monthCells, '셀', { min: 0, max: 5000 }) +
        '</fieldset>' +
        '<fieldset class="op-fs"><legend>처음 토벌 성공 (보스 상자 · 우편함)</legend>' +
          selectRow('치장', 'firstClear', r.firstClear || '', r.cosmetics || [], { sub: '한 아이에 한 번 · 머리에 씌워지고 인벤토리(I)에서 쓰고 벗어요' }) +
        '</fieldset>' +
        '<fieldset class="op-fs"><legend>칭호 (칭호북 T)</legend>' +
          r.titles.map(function (t, i) {
            return textRow('칭호 이름', 'titles.' + i + '.name', t.name, { max: 16, sub: esc(t.how) }) +
              (t.id === 'dash-5' || t.id === 'raid-5' || t.id === 'first-raid' ? numRow('　목표', 'titles.' + i + '.goal', t.goal, t.id === 'dash-5' ? 'Lv' : '판', { min: 1, max: 99 }) : '');
          }).join('') +
        '</fieldset>',
        rewardsCalc(r));
  }
  function firstClearName(id) { var c = id && DL.data && DL.data.cosmetic ? DL.data.cosmetic(id) : null; return c ? c.name + ' — 보스 상자에서 나와 머리에 씌워져요' : '치장 없음 — 보스 상자에선 보상 상자 물건만'; }
  function rewardsCalc(r) {
    var per = num(r.cellsPerRaid), month = num(r.monthCells), runs = 20;
    var warn = [];
    if (per > 150) warn.push('판마다 셀이 많아요. 회사 답(10/12): “단순 셀 획득이면 안 된다” — 보상의 본체는 스킬 · 레벨 · 순위 보상이에요.');
    if (per === 0) warn.push('판마다 셀이 0 이면 상점까지 닿는 길이 순위 보상뿐이에요.');
    var from = 1, tiersTxt = (r.tiers || []).map(function (t) { var name = t.max === Infinity || t.max === 'Infinity' ? '모두에게' : from + '~' + t.max + '위'; if (!(t.max === Infinity || t.max === 'Infinity')) from = num(t.max) + 1; return '<li><b>' + name + '</b> ' + esc(t.item) + '</li>'; }).join('');
    return '<p class="op-calc__h">이 값이면</p><dl class="op-calc">' +
      calcRow('한 달 ' + runs + '판 하면 셀', '<b class="pg-num">' + fmt(per * runs + month) + '</b>셀 <small>(판마다 ' + per + ' × ' + runs + ' + 토벌 완료 ' + month + ')</small>') +
      calcRow('상점 가구 하나(예시 300셀)까지', per > 0 ? '<b class="pg-num">' + Math.ceil(300 / per) + '</b>판' : '닿지 않음') +
      '</dl>' +
      '<p class="op-calc__h" style="margin-top:16px">순위 보상</p><ul class="op-tierlist">' + tiersTxt + '</ul>' +
      '<p class="op-calc__h" style="margin-top:16px">처음 토벌 성공</p><ul class="op-tierlist"><li data-firstclear>' + esc(firstClearName(r.firstClear)) + '</li></ul>' +
      '<p class="op-calc__note">셀로 스킬 레벨이나 보스 HP 를 살 수 없어요. 칭호의 조건 글은 칭호북에 그대로 보입니다.</p>' +
      (warn.length ? '<ul class="op-warn">' + warn.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '');
  }

  /* ── 스킬 숫자 ── */
  function skillsHTML() {
    var s = OPS().skills();
    return viewHead('스킬 숫자', '스킬마다 체급 1(사람 Lv1)의 피해 · 쿨타임 · 사거리와, 스킬 경험치를 정합니다. 피해는 사람 레벨(체급)로 오르고, 스킬 레벨은 모양만 바꿔요 — 그래서 단계(물방울 · 물결 · 바다)마다 같은 숫자를 씁니다. 저장하면 섬 스킬 · 토벌 · 미니게임 보너스가 바로 새 값을 씁니다.') +
      form('skills',
        '<fieldset class="op-fs"><legend>스킬마다</legend>' +
          '<div class="op-tablewrap"><table class="op-table op-skilltable"><thead><tr><th>스킬</th><th>체급 1 피해</th><th>쿨타임(초)</th><th>사거리(m)</th></tr></thead><tbody>' +
          s.list.map(function (x) {
            return '<tr><td><b>' + esc(x.name) + '</b>' + (x.basic ? '<span class="op-sub">기본 공격(우클릭)</span>' : x.hits > 1 ? '<span class="op-sub">' + x.hits + '번 맞힘</span>' : '') + '</td>' +
              '<td><input type="number" class="op-cellin" data-k="list.' + x.id + '.dmg1" value="' + x.dmg1 + '" min="10" max="100000" step="10" aria-label="' + esc(x.name) + ' 피해"></td>' +
              '<td><input type="number" class="op-cellin" data-k="list.' + x.id + '.cd" value="' + x.cd + '" min="0.1" max="120" step="0.1" aria-label="' + esc(x.name) + ' 쿨타임"></td>' +
              '<td>' + (x.basic ? '<span class="op-sub" title="섬 조작이 붙을 때 정해져 시연 중엔 바꾸지 않아요">' + x.range + ' (고정)</span>' :
                '<input type="number" class="op-cellin" data-k="list.' + x.id + '.range" value="' + x.range + '" min="1" max="30" step="0.5" aria-label="' + esc(x.name) + ' 사거리">') + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
        '</fieldset>' +
        '<fieldset class="op-fs"><legend>스킬 경험치</legend>' +
          numRow('미니게임 한 판', 'xpMinigame', s.xpMinigame, 'XP', { min: 0, max: 10000, step: 10, sub: '크게 — 한 판이면 이펙트가 한 단계 바뀜' }) +
          numRow('한 번 쓸 때', 'xpUse', s.xpUse, 'XP', { min: 0, max: 1000, sub: '조금 — 섬 · 토벌에서 쓸 때마다' }) +
        '</fieldset>',
        skillsCalc(s));
  }
  function skillsCalc(s) {
    var S = SK(), lv = +get('player.level', 7) || 7, mul = S ? S.attack(lv) / S.attack(1) : 1;
    var xpM = num(s.xpMinigame), xpU = num(s.xpUse);
    var tide = (s.list || []).filter(function (x) { return x.id === 'tide'; })[0];
    var warn = [];
    if (tide && num(tide.cd) < 10) warn.push('필살기(해일)가 10초보다 자주 나가요. 1,000m 과제로 여는 스킬이라 드물게 쓰게 두는 게 좋아요.');
    if (xpU > 0 && xpM / xpU < 20) warn.push('쓰기 경험치가 커서 미니게임을 할 까닭이 줄어요(미니게임 한 판 = 쓰기 ' + Math.round(xpM / xpU) + '번).');
    return '<p class="op-calc__h">사람 Lv' + lv + '(시연 아이)일 때 한 번 맞히면</p><dl class="op-calc">' +
      (s.list || []).map(function (x) { return calcRow(esc(x.name || x.id), '<b class="pg-num">' + fmt(num(x.dmg1) * mul) + '</b>'); }).join('') +
      '</dl>' +
      '<p class="op-calc__h" style="margin-top:16px">스킬 레벨 → 모양</p><ul class="op-tierlist">' +
        (s.tiers || []).map(function (t) { return '<li><b>Lv' + t.from + '~</b> ' + esc(t.name) + '</li>'; }).join('') + '</ul>' +
      '<p class="op-calc__note">미니게임 한 판 = 쓰기 ' + (xpU > 0 ? fmt(xpM / xpU) + '번' : '∞') + '. 셀로 스킬 레벨을 살 수 없어요.</p>' +
      (warn.length ? '<ul class="op-warn">' + warn.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '');
  }


  /* ── 보스 퀴즈 (문제 은행, 기획/31) ──
     토벌 중 롤롤이가 두 번 낸다(HP 75% O · X · 2단계 변신 뒤 35% 보기 넷). 더하기 · 지우기는 이 화면의 고칠 목록(quizDraft)에서 하고, '저장'이 DL.Ops.setQuiz 로 통째로 쓴다. */
  var quizDraft = null;
  var QCOLS = ['#FFB31F', '#2FC47E', '#3F9DFF', '#A66BFF'];
  function quizList() { if (!quizDraft) quizDraft = OPS().quiz(); return quizDraft; }
  function readQuiz() {   // 폼 → 문제 목록(화면 차례 그대로)
    var v = readForm('quiz'), out = [];
    (v.q || []).forEach(function (x, i) { if (!x) return; out[i] = { f: x.f, q: x.q, a: (x.a || []).slice(), c: x.c == null ? '' : x.c }; });
    return out.filter(Boolean);
  }
  function quizSec(n) { var C = DL.RaidCore && DL.RaidCore.CFG; return C ? C.quizTime[n] : (n === 2 ? 5 : 6.5); }   // 퀴즈 시간은 토벌 규칙(raid-core CFG) 한 곳에서
  function quizRow(x, i) {
    var fields = OPS().QUIZ.fields, ox = x.a.length === 2, name = 'qc-' + i;
    return '<div class="op-q" data-qi="' + i + '">' +
      '<div class="op-q__top"><span class="op-q__no">' + (i + 1) + '</span>' +
        '<select class="op-q__f" data-k="q.' + i + '.f" aria-label="' + (i + 1) + '번 문제 분야">' + fields.map(function (f) { return '<option' + (f === x.f ? ' selected' : '') + '>' + esc(f) + '</option>'; }).join('') + '</select>' +
        '<input type="text" class="op-q__text" data-k="q.' + i + '.q" value="' + esc(x.q) + '" maxlength="' + OPS().QUIZ.textMax + '" placeholder="문제를 한 줄로(5초 안에 읽히게)" aria-label="' + (i + 1) + '번 문제 글">' +
        '<button type="button" class="op-q__del" data-act="qdel" data-i="' + i + '" aria-label="' + (i + 1) + '번 문제 지우기">지우기</button></div>' +
      (ox ? '<div class="op-q__ans is-ox">' +
          ['O', 'X'].map(function (t, j) { return '<label class="op-q__opt" style="--qc:' + (j ? '#FF4F74' : '#3F9DFF') + '"><input type="radio" name="' + name + '" data-k="q.' + i + '.c" value="' + j + '"' + (+x.c === j && x.c !== '' ? ' checked' : '') + '><b>' + t + '</b> 정답<input type="hidden" data-k="q.' + i + '.a.' + j + '" value="' + t + '"></label>'; }).join('') + '</div>'
        : '<div class="op-q__ans">' + [0, 1, 2, 3].map(function (j) {
          return '<label class="op-q__opt" style="--qc:' + QCOLS[j] + '"><input type="radio" name="' + name + '" data-k="q.' + i + '.c" value="' + j + '"' + (+x.c === j && x.c !== '' ? ' checked' : '') + ' aria-label="' + (j + 1) + '번 보기가 정답"><b>' + (j + 1) + '</b>' +
            '<input type="text" class="op-q__a" data-k="q.' + i + '.a.' + j + '" value="' + esc(x.a[j] || '') + '" maxlength="' + OPS().QUIZ.answerMax + '" aria-label="' + (i + 1) + '번 문제 ' + (j + 1) + '번 보기"></label>';
        }).join('') + '</div>') +
    '</div>';
  }
  function quizHTML() {
    var list = quizList(), Qc = OPS().QUIZ;
    var ox = [], four = [];
    list.forEach(function (x, i) { (x.a.length === 2 ? ox : four).push(quizRow(x, i)); });
    return viewHead('보스 퀴즈', '토벌 중 롤롤이가 두 번 문제를 내요 — HP 75% 에 O · X, 2단계 변신 뒤 35% 에 보기 넷. 바닥이 칸으로 나뉘고 아이들은 정답 칸으로 걸어가야 살아요(틀린 칸은 터져 쓰러지고 5초 뒤 일어나요, 맞히면 10초 동안 공격력 ×1.2). 판마다 문제 은행에서 하나씩 골라요.') +
      form('quiz',
        '<fieldset class="op-fs"><legend>O · X 문제 <span class="op-sub">' + ox.length + '개 · 첫 번째 퀴즈(' + quizSec(2) + '초)</span></legend>' + ox.join('') +
          '<button type="button" class="pg-btn is-quiet op-q__add" data-act="qadd" data-n="2">+ O · X 문제 더하기</button></fieldset>' +
        '<fieldset class="op-fs"><legend>보기 넷 문제 <span class="op-sub">' + four.length + '개 · 두 번째 퀴즈(' + quizSec(4) + '초)</span></legend>' + four.join('') +
          '<button type="button" class="pg-btn is-quiet op-q__add" data-act="qadd" data-n="4">+ 보기 넷 문제 더하기</button></fieldset>' +
        '<p class="op-calc__note">문제는 ' + Qc.textMax + '자 · 보기는 ' + Qc.answerMax + '자까지(바닥에 크게 써요). 정답 칸을 꼭 골라 주세요. 쉬운 상식 한 줄 — 분야는 DIMC 넷(디지털 · AI · 메이킹 · 컴퓨팅) 가운데 하나예요.</p>' +
        '<p class="op-calc__note" data-quizparty>진짜 파티 판은 처음 문제 은행으로 나와요(운영 서버에 저장하면 같이 바뀌어요).</p>',
        quizCalc(list));
  }
  function quizCalc(list) {
    list = list || [];
    var ox = list.filter(function (x) { return x && x.a && x.a.length === 2; }), four = list.filter(function (x) { return x && x.a && x.a.length === 4; });
    function card(x, n) {
      if (!x) return '<div class="op-qprev is-empty">' + (n === 2 ? 'O · X' : '보기 넷') + ' 문제가 없어요 — 하나는 있어야 해요</div>';
      var c = x.c === '' || x.c == null ? -1 : +x.c;
      return '<div class="op-qprev"><span class="op-qprev__tag">롤롤이의 문제 · ' + esc(x.f || '') + '</span><b class="op-qprev__q">' + esc(x.q || '(문제 글)') + '</b>' +
        '<div class="op-qprev__floor is-' + n + '">' + x.a.map(function (a, j) {
          var col = n === 2 ? (j ? '#FF4F74' : '#3F9DFF') : QCOLS[j];
          return '<span style="--qc:' + col + '" class="' + (j === c ? 'is-ok' : '') + '">' + (n === 4 ? '<i>' + (j + 1) + '</i>' : '') + esc(a || '') + '</span>';
        }).join('') + '</div></div>';
    }
    return '<p class="op-calc__h">미리 보기 · 토벌 화면(위 카드 + 바닥 칸)</p>' + card(ox[0], 2) + card(four[0], 4) +
      '<dl class="op-calc">' + calcRow('O · X 문제', '<b class="pg-num">' + ox.length + '</b>개') + calcRow('보기 넷 문제', '<b class="pg-num">' + four.length + '</b>개') + '</dl>' +
      '<p class="op-calc__note">초록 테두리 = 정답 칸. 진짜 파티에선 문제 글을 보내지 않고 번호만 오가요 — 친구 화면이 같은 문제 은행에서 글을 찾아요.</p>';
  }

  /* ── 안전 ── */
  var LOOK_NAME = { playTime: '노는 시간', raids: '토벌 판 수 · 딜', titles: '받은 칭호', reports: '신고한 것 · 받은 것' };
  function safetyHTML() {
    var s = OPS().safety();
    var look = (OPS().LOOK || Object.keys(LOOK_NAME));
    return viewHead('안전', '처음 만난 아이(11~15세)끼리 안전하게, 너무 오래 하지 않게 정합니다. 위 셋은 끌 수 없고, 쉬어 가기 안내와 보호자 · 선생님이 볼 것을 고릅니다.') +
      form('safety',
        '<fieldset class="op-fs"><legend>늘 켜짐</legend>' +
          '<div class="op-num"><span>파티 안의 말은 정해진 말만<small class="op-sub">서버가 글을 하나도 나르지 않아요(봇 말풍선도 번호로)</small></span><span class="op-pill is-ok">늘 켜짐</span></div>' +
          '<div class="op-num"><span>섬 채팅 가림<small class="op-sub">전화번호 · 메일 · 링크 · 연락처 아이디 · 욕을 서버가 가린 뒤 보냄</small></span><span class="op-pill is-ok">늘 켜짐</span></div>' +
          '<div class="op-num"><span>신고하면 바로 가림 · 차단<small class="op-sub">그 아이 글은 내 화면에서 사라지고, 신고는 서버에 남아 선생님이 봄</small></span><span class="op-pill is-ok">늘 켜짐</span></div>' +
        '</fieldset>' +
        '<fieldset class="op-fs"><legend>과몰입</legend>' +
          numRow('쉬어 가기 안내', 'nudgeMin', s.nudgeMin, '분', { min: 0, max: 180, sub: '이만큼 놀 때마다 알림 · 0 = 끔' }) +
        '</fieldset>' +
        '<fieldset class="op-fs"><legend>보호자 · 선생님이 보는 것</legend>' +
          '<div class="op-tablewrap"><table class="op-table"><thead><tr><th>무엇</th><th>보호자</th><th>선생님</th></tr></thead><tbody>' +
          look.map(function (k) {
            return '<tr><td>' + LOOK_NAME[k] + '</td>' +
              '<td><input type="checkbox" class="op-check" data-k="parent.' + k + '"' + (s.parent[k] ? ' checked' : '') + ' aria-label="보호자 ' + LOOK_NAME[k] + '"></td>' +
              '<td><input type="checkbox" class="op-check" data-k="teacher.' + k + '"' + (s.teacher[k] ? ' checked' : '') + ' aria-label="선생님 ' + LOOK_NAME[k] + '"></td></tr>';
          }).join('') + '</tbody></table></div>' +
        '</fieldset>',
        safetyCalc(s));
  }
  function safetyCalc(s) {
    var n = num(s.nudgeMin), p = get('player', {}) || {};
    var mins = Math.round((p.playSec || 0) / 60), runs = (p.raid && p.raid.runs) || 0, titles = (p.titles || []).length;
    var val = { playTime: '오늘 ' + mins + '분', raids: '이달 토벌 ' + runs + '판', titles: titles + '개', reports: '0건' };
    function card(who, set) {
      var ks = Object.keys(LOOK_NAME).filter(function (k) { return set && (set[k] === true || set[k] === 'true' || set[k] === 'on'); });
      return '<div class="op-look"><p class="op-calc__h">' + who + ' 화면</p><ul>' + (ks.length ? ks.map(function (k) { return '<li><span>' + LOOK_NAME[k] + '</span><b>' + val[k] + '</b></li>'; }).join('') : '<li><span>보는 것 없음</span></li>') + '</ul></div>';
    }
    return '<p class="op-calc__h">쉬어 가기 안내 미리 보기</p>' +
      '<div class="op-toast">' + (n > 0 ? '<b>오늘 ' + n + '분 놀았어요 · 잠깐 쉬어 가요</b><small>눈을 쉬고 물 한 잔! 보스는 기다려 줘요 — ' + n + '분마다 알려 줘요</small>' : '<b>쉬어 가기 안내 꺼짐</b>') + '</div>' +
      card('보호자', s.parent) + card('선생님', s.teacher) +
      '<p class="op-calc__note">보호자 · 선생님 화면은 도로버스 ‘학부모 월간 성장 리포트’(회사 개발 예정)에 붙습니다. 지금 숫자는 이 기기의 시연 아이 것입니다.</p>';
  }

  /* ── 통계 (예시 + 이 기기의 지금 숫자) ── */
  var EX = {
    kids: 186, joined: 141, runs: 1264, avgDmg: 118400, twice: 0.43,
    days: ['월', '화', '수', '목', '금', '토', '일', '월', '화', '수', '목', '금', '토', '일'],
    back: [41, 96, 52, 58, 47, 88, 79, 55, 102, 61, 66, 53, 94, 83],    // 그날 다시 온 아이 (수업은 화요일)
    band: [['Lv1~5', 61200], ['Lv6~10', 104800], ['Lv11~15', 152300], ['Lv16~20', 198700]]
  };
  function statsHTML() {
    var p = get('player', {}) || {}, w = get('worldBoss', {}) || {};
    var unlocked = p.skills ? Object.keys(p.skills).filter(function (k) { return p.skills[k] && p.skills[k].level > 0; }).length : 0;
    var tile = function (k, v, sub) { return '<div class="op-kpi"><span>' + k + '</span><b class="pg-num">' + v + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; };
    return viewHead('통계', '멘토님 답 페이지의 지표(다시 오는지 · 끝까지 싸우는지 · 스킬과 셀이 도는지)를 봅니다. 구역별 체류 통계 · 학부모 리포트는 회사가 개발 예정인 기능이라 같은 자리에 붙입니다.', ' <span class="op-badge">예시 데이터</span>') +
      '<div class="op-kpis">' +
        tile('이달 토벌 참여', Math.round(EX.joined / EX.kids * 100) + '%', EX.joined + ' / ' + EX.kids + '명') +
        tile('토벌 판 수', fmt(EX.runs), '한 명당 ' + (EX.runs / EX.joined).toFixed(1) + '판') +
        tile('한 판 평균 딜', fmt(EX.avgDmg), '내 딜만') +
        tile('주 2일 이상 다시 온 아이', Math.round(EX.twice * 100) + '%', '목표 40%') +
      '</div>' +
      '<section class="op-chart" style="margin-top:16px"><header class="op-chart__head"><div><h2 class="op-chart__t">수업 없는 날에도 다시 왔나</h2><p class="op-chart__s">14일 동안 그날 다시 들어온 아이 수. 수업은 화요일입니다. (예시)</p></div></header>' +
        '<div class="op-chart__plot">' + barsSVG(EX.back, EX.days, [1, 8]) + '</div></section>' +
      '<div class="op-chartrow">' +
        '<section class="op-chart"><header class="op-chart__head"><div><h2 class="op-chart__t">레벨대별 한 판 평균 딜</h2><p class="op-chart__s">한쪽이 너무 크면 스킬 숫자를 고칩니다. (예시)</p></div></header>' +
          '<table class="op-table is-compact"><thead><tr><th>사람 레벨</th><th>평균 딜</th></tr></thead><tbody>' + EX.band.map(function (b) { return '<tr><td>' + b[0] + '</td><td>' + fmt(b[1]) + '</td></tr>'; }).join('') + '</tbody></table></section>' +
        '<section class="op-chart"><header class="op-chart__head"><div><h2 class="op-chart__t">이 기기 · 지금</h2><p class="op-chart__s">시연 아이의 진짜 숫자입니다.</p></div></header>' +
          '<table class="op-table is-compact" data-live-stats><tbody>' +
            '<tr><td>이달 토벌</td><td>' + ((p.raid && p.raid.runs) || 0) + '판</td></tr>' +
            '<tr><td>이달 내 딜</td><td>' + fmt(p.raid && p.raid.myMonth) + '</td></tr>' +
            '<tr><td>연 스킬</td><td>' + unlocked + ' / ' + (SK() ? SK().LIST.length : 4) + '</td></tr>' +
            '<tr><td>오늘 논 시간</td><td>' + Math.round((p.playSec || 0) / 60) + '분</td></tr>' +
            '<tr><td>섬 전체 HP</td><td>' + fmt(w.hpLeft) + ' / ' + fmt(w.hpMax) + '</td></tr>' +
          '</tbody></table></section>' +
      '</div>';
  }
  // 막대 그림(글자 그대로 SVG — 크기는 viewBox 로 맞춘다). strong = 굵게 쓸 칸(수업 있는 날)
  function barsSVG(vals, labels, strong) {
    var W = 700, H = 220, m = { l: 36, r: 8, t: 14, b: 30 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
    var max = Math.max.apply(null, vals), top = Math.ceil(max / 20) * 20, n = vals.length, bw = pw / n;
    var out = ['<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="14일 동안 그날 다시 들어온 아이 수 막대 그림. 수업 있는 화요일이 가장 높고, 수업 없는 날은 41명에서 94명.">'];
    [0, 0.5, 1].forEach(function (k) { var y = m.t + ph * (1 - k); out.push('<line class="c-grid" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y + '" y2="' + y + '"/><text class="c-tick" x="' + (m.l - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + Math.round(top * k) + '</text>'); });
    vals.forEach(function (v, i) {
      var h = ph * v / top, x = m.l + i * bw + bw * 0.18, y = m.t + ph - h;
      out.push('<rect class="c-bar' + (strong.indexOf(i) >= 0 ? '' : ' is-soft') + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3"><title>' + labels[i] + ' ' + v + '명</title></rect>');
      out.push('<text class="c-tick' + (strong.indexOf(i) >= 0 ? ' is-strong' : '') + '" x="' + (m.l + i * bw + bw / 2).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle">' + labels[i] + '</text>');
    });
    out.push('</svg>');
    return out.join('');
  }

  /* 저장 · 되돌리기 */
  var SAVE = {
    boss: function (v) { return OPS().setBoss({ name: v.name, month: v.month, hpMax: v.hpMax, hpLeft: v.hpLeft, days: v.days, start: v.start, end: v.end }); },
    rewards: function (v) { return OPS().setRewards(v); },
    skills: function (v) { return OPS().setSkills(v); },
    quiz: function () { return OPS().setQuiz(readQuiz()); },
    safety: function (v) { return OPS().setSafety(v); }
  };
  var DONE = {
    boss: '저장했습니다 — 대시보드 · 섬 전광판 · 이번 달 토벌 창 · 토벌이 새 값을 씁니다.',
    rewards: '저장했습니다 — 다음 토벌 결과 · 우편함 편지 · 칭호북이 새 값을 씁니다.',
    skills: '저장했습니다 — 섬 스킬 · 토벌 · 미니게임 보너스가 새 값을 씁니다.',
    quiz: '저장했습니다 — 다음 토벌부터 새 문제 은행을 씁니다(판마다 O · X 하나 · 보기 넷 하나).',
    safety: '저장했습니다 — 쉬어 가기 안내가 새 시간으로 바뀝니다.'
  };
  var CALC = { boss: bossCalc, rewards: rewardsCalc, skills: skillsCalc, quiz: quizCalc, safety: safetyCalc };

  function save(part) {
    if (!OPS() || !SAVE[part]) return;
    if (part === 'quiz') quizDraft = readQuiz();   // 거절돼도 고친 글은 그대로
    var r = SAVE[part](readForm(part));
    if (r.ok && part === 'quiz') quizDraft = null;
    note[part] = r.ok ? { ok: true, text: DONE[part] } : { ok: false, errors: r.errors };
    sound(r.ok ? 'chime' : 'click');
    if (r.ok) renderView();
    else { var box = $('[data-note="' + part + '"]'); if (box) box.innerHTML = noteHTML(note[part]); }
  }
  function resetPart(part) {
    if (!OPS()) return;
    OPS().reset(part);
    if (part === 'quiz') quizDraft = null;
    note[part] = { ok: true, text: '처음 값으로 돌렸습니다.' };
    renderView();
  }
  // 입력하는 동안 오른쪽 '이 값이면'만 다시 그린다(저장 전 미리 보기)
  function preview(part) {
    var box = $('[data-calc="' + part + '"]');
    if (!box || !CALC[part]) return;
    if (part === 'quiz') { box.innerHTML = quizCalc(readQuiz()); var nq = $('[data-note="quiz"]'); if (nq) nq.innerHTML = ''; return; }
    var v = readForm(part), cur = part === 'boss' ? OPS().boss() : part === 'rewards' ? OPS().rewards() : part === 'skills' ? OPS().skills() : OPS().safety();
    if (part === 'skills') {
      cur.list = cur.list.map(function (x) { var y = (v.list || []).filter(function (z) { return z.id === x.id; })[0] || {}; return Object.assign({}, x, y); });
      if (v.xpMinigame != null) cur.xpMinigame = v.xpMinigame; if (v.xpUse != null) cur.xpUse = v.xpUse;
    } else if (part === 'rewards') {
      cur.cellsPerRaid = v.cellsPerRaid; cur.monthCells = v.monthCells;
      cur.tiers = cur.tiers.map(function (t, i) { var y = (v.tiers || [])[i] || {}; return Object.assign({}, t, y); });
    } else if (part === 'safety') {
      cur.nudgeMin = v.nudgeMin; cur.parent = v.parent || cur.parent; cur.teacher = v.teacher || cur.teacher;
    } else {
      Object.keys(v).forEach(function (k) { cur[k] = v[k]; });
    }
    box.innerHTML = CALC[part](cur);
    var n = $('[data-note="' + part + '"]'); if (n) n.innerHTML = '';
  }

  /* ═════════════════════════ 그리기 · 열기 · 닫기 ═════════════════════════ */

  var current = null;      // 'answers' | 'operator' | null
  var PAGE_LABEL = { answers: '최종 흐름과 멘토님 질문별 답', operator: '운영자 화면' };
  function isPage(n) { return n === 'answers' || n === 'operator'; }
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
  }

  function renderView() {
    if (current !== 'operator') return;
    var vr = $('[data-view-root]');
    if (!vr) { render(); return; }
    vr.innerHTML = viewHTML(opView);
    $$('.op-nav__item').forEach(function (b) {
      if (b.getAttribute('data-view') === opView) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  function setView(v) {
    opView = normView(v);
    if (opView === 'quiz') quizDraft = null;   // 들어올 때마다 지금 문제 은행에서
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
    var a = t.getAttribute('data-act'), part = t.getAttribute('data-part');
    if (a === 'close') navTo({ to: backTarget() });
    else if (a === 'save') save(part);
    else if (a === 'reset') resetPart(part);
    else if (a === 'qadd' || a === 'qdel') quizEdit(a, t);
  }

  // 보스 퀴즈: 더하기 · 지우기는 고칠 목록에서만(저장해야 토벌에 들어간다) — 지금 입력한 글을 먼저 옮겨 두고 다시 그린다
  function quizEdit(a, t) {
    sound('click');
    var list = quizDraft = readQuiz(), focus = -1;
    if (a === 'qdel') list.splice(+t.getAttribute('data-i'), 1);
    else { var n = +t.getAttribute('data-n') === 4 ? 4 : 2; list.push({ f: n === 2 ? '디지털' : 'AI', q: '', a: n === 2 ? ['O', 'X'] : ['', '', '', ''], c: '' }); focus = list.length - 1; }
    note.quiz = null;
    renderView();
    var inp = focus >= 0 ? $('[data-k="q.' + focus + '.q"]') : null;
    if (inp) { try { inp.focus({ preventScroll: false }); } catch (e2) { inp.focus(); } }
  }

  function onInput(e) {
    var f = e.target.closest && e.target.closest('[data-form]');
    if (f && current === 'operator') preview(f.getAttribute('data-form'));
  }

  function onKey(e) {
    // 페이지 안에서 친 키가 3D 이동·단축키로 새지 않게 한다
    e.stopPropagation();
    if (e.type !== 'keydown') return;
    var tag = (e.target.tagName || '').toLowerCase();
    if (e.key === 'Enter' && tag === 'input' && current === 'operator') {   // 입력 칸에서 Enter = 그 칸 저장
      var f = e.target.closest('[data-form]');
      if (f) { e.preventDefault(); save(f.getAttribute('data-form')); }
      return;
    }
    if (e.key !== 'Escape') return;
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    var modal = document.getElementById('modal-root');
    if (modal && modal.children.length) return;
    navTo({ to: backTarget() });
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
    name = isPage(name) ? name : 'answers';
    ensureRoot();
    if (current === name && !root.hidden) {
      if (section) goSection(section, true);
      return;
    }
    if (opts.from && opts.from !== 'page') prevScreen = opts.from;   // main 이 알려 준 돌아갈 화면
    else if (!current || root.hidden) {
      var s = get('screen', null);
      if (s && s !== 'page') prevScreen = s;
    }
    current = name;
    if (name === 'operator') { opView = normView(section || opView); note = {}; quizDraft = null; }
    root.hidden = false;
    render();
    var sc = scroller();
    if (sc) {
      sc.scrollTop = 0;
      try { sc.focus({ preventScroll: true }); } catch (e) { sc.focus(); }
    }
    if (name !== 'operator' && section) goSection(section, false);
  }

  function close() {
    if (!root) return;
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
