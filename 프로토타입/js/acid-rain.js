/* acid-rain.js — 산성비: 하늘에서 비처럼 떨어지는 낱말을 쳐서(Enter) 땅에 닿기 전에 없애는 30초 타자 판 (기획/32 작업자 1 · 영균 12/5 "산성비도 연동").
   산성비는 도로버스에 이미 있는 타자 미니게임이다(자료/IC-PBL-안내서-2026-2-원문.txt 417행 '타자연습 · 산성비 타자') — 섬 광장 오락기 · 대시보드 미니게임 탭이 같은 판을 연다.
   그림은 DOM 하나(낱말 = 빗방울 알약, 아래 = 도로랜드 지붕 그림자). 3D 없음 · 바빌론 없이 돈다.

   DL.AcidRain.mount(box, opts) → api
     opts = { seconds?(30), words?([낱말]), seed?, autoStart?(true), onEnd?({ score, cleared, missed, best, seconds }), onClear?(word), onMiss?(word) }
     api  = { el, start(), finish()(지금 끝), destroy(), state() → { running, done, left, score, cleared, missed, words: [{ text, x, y }] }, type(text)(시험용: 친 것처럼) }
   규칙: 낱말이 땅에 닿으면 놓침(물 튐). 맞히면 글자 수 × 10점 + 이어 맞히기(콤보) 덤. 시간이 갈수록 빨리 · 자주 떨어진다.
   Enter 는 keyup 에서 받는다 — 한글 조합 중 Enter(keydown isComposing)는 글자를 확정할 뿐이라, 확정된 뒤의 keyup 에서 맞춘다. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // 낱말: 도로랜드 섬 이름(자료/도로랜드-섬-지도-2026-10-19.md) · 비 · 놀이공원 낱말 — 초등 고학년이 바로 칠 수 있는 2~5글자
  var WORDS = ['롤러코스터', '관람차', '하모니아', '회전목마', '사파리', '전광판', '분수', '풍선', '츄러스', '기린', '코끼리', '얼룩말', '플라밍고',
    '사자', '레일', '신호등', '우산', '무지개', '소나기', '구름', '햇살', '물방울', '바람', '나무', '꽃잎', '음표', '톱니', '별빛', '친구', '등대',
    '바이킹', '티컵', '정비동', '빗방울', '장대비', '비구름', '웅덩이', '장화', '개구리', '달팽이', '번개', '우비', '오락기', '광장', '정령', '마이룸'];
  function rnd(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function snd(name, o) { try { return !!(DL.Sound && DL.Sound.play(name, o)); } catch (e) { return false; } }
  var best = 0;

  function mount(box, opts) {
    var o = Object.assign({ seconds: 30, autoStart: true }, opts || {});
    var R = rnd(o.seed || (Date.now() & 0xffff)), pool = (o.words && o.words.length ? o.words : WORDS).slice();
    var el = document.createElement('div');
    el.className = 'ar'; el.setAttribute('data-acidrain', '');
    el.innerHTML =
      '<div class="ar-sky" data-arsky>' +
      '  <div class="ar-clouds" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
      '  <div class="ar-streaks" aria-hidden="true"></div>' +
      '  <div class="ar-words" data-arwords></div>' +
      '  <div class="ar-town" aria-hidden="true">' + townSVG() + '</div>' +
      '  <div class="ar-ground" aria-hidden="true"></div>' +
      '  <div class="ar-count" data-arcount hidden></div>' +
      '  <div class="ar-end" data-arend hidden></div>' +
      '</div>' +
      '<div class="ar-bar">' +
      '  <div class="ar-stat"><small>점수</small><b data-arscore>0</b></div>' +
      '  <div class="ar-time"><i data-artime></i><span data-artimet>' + o.seconds + '초</span></div>' +
      '  <div class="ar-stat"><small>맞힘</small><b data-arhit>0</b></div>' +
      '  <div class="ar-stat miss"><small>놓침</small><b data-armiss>0</b></div>' +
      '</div>' +
      '<form class="ar-in" data-arform autocomplete="off"><input type="text" data-arinput spellcheck="false" autocomplete="off" aria-label="떨어지는 낱말 치기" placeholder="낱말을 치고 Enter"><button type="submit" tabindex="-1">Enter</button></form>';
    box.appendChild(el);
    var $ = function (s) { return el.querySelector(s); };
    var sky = $('[data-arsky]'), wl = $('[data-arwords]'), input = $('[data-arinput]'), form = $('[data-arform]');
    var S = { running: false, done: false, t: 0, score: 0, cleared: 0, missed: 0, combo: 0, words: [], spawnT: 0.4, last: '' };
    var raf = 0, prev = 0, alive = true, timers = [];
    function later(fn, ms) { var t = setTimeout(function () { timers = timers.filter(function (x) { return x !== t; }); if (alive) fn(); }, ms); timers.push(t); }

    // 낱말 하나: 하늘 위에서 빗방울 알약으로 내려온다. 같은 낱말이 동시에 둘 나오지 않게
    function spawn() {
      var on = S.words.map(function (w) { return w.text; }), cand = pool.filter(function (w) { return on.indexOf(w) < 0 && w !== S.last; });
      if (!cand.length) return;
      var text = cand[Math.floor(R() * cand.length)], d = document.createElement('span');
      d.className = 'ar-w'; d.textContent = text; wl.appendChild(d);
      var W = sky.clientWidth || 800, ww = d.offsetWidth || 80, x = 12 + R() * Math.max(10, W - ww - 24);
      var k = Math.min(1, S.t / o.seconds), speed = (34 + 46 * k) * (0.85 + R() * 0.3) * ((sky.clientHeight || 440) / 440);
      S.words.push({ text: text, el: d, x: x, y: -34, v: speed, w: ww });
      S.last = text;
    }
    function groundY() { return (sky.clientHeight || 440) - 52; }
    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      var dt = Math.min(0.05, (now - (prev || now)) / 1000); prev = now;
      if (!S.running) return;
      S.t += dt;
      var k = Math.min(1, S.t / o.seconds);
      S.spawnT -= dt; if (S.spawnT <= 0) { spawn(); S.spawnT = 1.35 - 0.6 * k + R() * 0.35; }
      var gy = groundY();
      S.words = S.words.filter(function (w) {
        w.y += w.v * dt;
        w.el.style.transform = 'translate(' + w.x.toFixed(1) + 'px,' + w.y.toFixed(1) + 'px)';
        w.el.classList.toggle('low', w.y > gy - 90);
        if (w.y < gy - 20) return true;
        miss(w); return false;
      });
      var left = Math.max(0, o.seconds - S.t);
      $('[data-artime]').style.width = (left / o.seconds * 100).toFixed(1) + '%';
      $('[data-artimet]').textContent = Math.ceil(left) + '초';
      if (left <= 0) finish();
    }
    function splash(x, y, cls) {
      var s = document.createElement('i'); s.className = 'ar-splash ' + (cls || ''); s.style.transform = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px)';
      wl.appendChild(s); later(function () { s.remove(); }, 600);
    }
    function miss(w) {
      S.missed++; S.combo = 0; w.el.remove(); splash(w.x + w.w / 2, groundY() - 6, 'miss');
      snd('splash', { vol: 0.35 }); render();
      if (o.onMiss) o.onMiss(w.text);
    }
    function clear(w) {
      S.words.splice(S.words.indexOf(w), 1);
      S.cleared++; S.combo++;
      var pts = w.text.replace(/\s/g, '').length * 10 + Math.min(5, S.combo - 1) * 5;
      S.score += pts;
      w.el.classList.add('pop'); w.el.setAttribute('data-pts', '+' + pts);
      later(function () { w.el.remove(); }, 420);
      splash(w.x + w.w / 2, w.y + 14, 'hit');
      snd('pop'); render();
      if (o.onClear) o.onClear(w.text);
    }
    // 친 낱말 맞추기: 같은 낱말 중 가장 아래(땅에 가까운) 것부터
    function type(text) {
      var t = String(text || '').trim(); if (!t || !S.running) return false;
      var hit = S.words.filter(function (w) { return w.text === t; }).sort(function (a, b) { return b.y - a.y; })[0];
      if (hit) { clear(hit); return true; }
      S.combo = 0; form.classList.remove('bad'); void form.offsetWidth; form.classList.add('bad'); snd('nope', { vol: 0.5 });
      return false;
    }
    function render() {
      $('[data-arscore]').textContent = S.score.toLocaleString('ko-KR');
      $('[data-arhit]').textContent = S.cleared; $('[data-armiss]').textContent = S.missed;
    }
    input.addEventListener('keyup', function (e) {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault(); type(input.value); input.value = '';
    });
    input.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') e.preventDefault(); });   // 섬 단축키(Q W E R · D · K …)로 새지 않게
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    // 판 어디를 눌러도 입력 칸으로(마우스로 오락기 화면을 눌러도 바로 칠 수 있게)
    sky.addEventListener('pointerdown', function () { if (S.running) later(function () { input.focus(); }, 0); });

    function start() {
      if (S.running || S.done) return;
      var n = 3, c = $('[data-arcount]');
      c.hidden = false; c.textContent = n;
      (function tick() {
        if (!alive) return;
        if (n > 0) { c.textContent = n; c.classList.remove('beat'); void c.offsetWidth; c.classList.add('beat'); snd('tick'); n--; later(tick, 600); return; }
        c.textContent = '시작!'; later(function () { c.hidden = true; }, 500);
        S.running = true; prev = 0; input.disabled = false; input.focus();
      })();
    }
    function finish() {
      if (S.done) return;
      S.running = false; S.done = true;
      S.words.forEach(function (w) { w.el.classList.add('fade'); }); S.words = [];
      input.blur(); input.disabled = true;
      best = Math.max(best, S.score);
      var e = $('[data-arend]'); e.hidden = false;
      e.innerHTML = '<div class="ar-endc"><small>끝!</small><b>' + S.score.toLocaleString('ko-KR') + '<em>점</em></b><span>맞힘 ' + S.cleared + ' · 놓침 ' + S.missed + '</span></div>';
      snd('jFan');
      var res = { score: S.score, cleared: S.cleared, missed: S.missed, best: best, seconds: o.seconds };
      if (o.onEnd) later(function () { o.onEnd(res); }, 50);
      return res;
    }
    input.disabled = true;
    raf = requestAnimationFrame(frame);
    if (o.autoStart) later(start, 250);
    return {
      el: el, start: start, finish: finish, type: type,
      state: function () { return { running: S.running, done: S.done, left: Math.max(0, o.seconds - S.t), score: S.score, cleared: S.cleared, missed: S.missed, words: S.words.map(function (w) { return { text: w.text, x: w.x, y: w.y }; }) }; },
      destroy: function () { alive = false; cancelAnimationFrame(raf); timers.forEach(clearTimeout); timers = []; el.remove(); }
    };
  }
  // 아래 그림자: 도로랜드 지붕선(관람차 · 롤러코스터 레일 · 천막) — 비가 떨어지는 곳
  function townSVG() {
    return '<svg viewBox="0 0 1000 90" preserveAspectRatio="none"><g fill="currentColor">' +
      '<rect x="0" y="62" width="1000" height="28"/>' +
      '<circle cx="170" cy="38" r="34" fill="none" stroke="currentColor" stroke-width="5"/><rect x="166" y="38" width="8" height="30"/>' +
      [0, 1, 2, 3, 4, 5].map(function (i) { var a = i / 6 * Math.PI * 2; return '<circle cx="' + (170 + Math.cos(a) * 34).toFixed(1) + '" cy="' + (38 + Math.sin(a) * 34).toFixed(1) + '" r="6"/>'; }).join('') +
      '<path d="M330 66 Q410 6 490 50 T650 30 T800 60" fill="none" stroke="currentColor" stroke-width="6"/>' +
      [370, 440, 510, 580, 650, 720, 770].map(function (x) { return '<rect x="' + x + '" y="40" width="5" height="30"/>'; }).join('') +
      '<path d="M820 62 L860 26 L900 62 Z"/><path d="M40 62 L70 40 L100 62 Z"/><path d="M920 62 L945 44 L970 62 Z"/></g></svg>';
  }

  DL.AcidRain = { mount: mount, WORDS: WORDS, best: function () { return best; } };
})();
