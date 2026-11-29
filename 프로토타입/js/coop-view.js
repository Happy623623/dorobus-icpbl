/* coop-view.js — 협동 판 네 가지의 화면 (기획/26). 섬 점검대(main.js)와 시안 페이지(coop.html)가 같이 쓴다.
   DL.CoopView.mount(root, opts) → { destroy, state }
     opts = { kind, star, me: { name, color }, partner: { name, color }, seed?, onDone(res), onQuit?, onAgain?, doneLabel? }
     res  = { kind, star, grade, parts, seconds(실수 벌점 포함), raw, mistakes }
   늘 둘이(나 + 짝, 영균 11/29). 짝은 가상 친구 — 규칙은 coop-lightpath · coop-rail · coop-melody · coop-dots 가 갖고, 여기는 그리기만. */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});

  var KIND = { wheel: 'lightpath', coaster: 'rail', harmonia: 'melody', sign: 'dots' };
  var TITLE = { lightpath: '관람차 빛길', rail: '롤러코스터 레일', melody: '하모니아 소리 따라 치기', dots: '전광판 도트 그림' };
  var BOT_GAP = { 1: [1300, 2000], 2: [1100, 1800], 3: [1000, 1600] };   // 짝이 한 수 두는 간격(ms)

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function batchim(word) { var ch = String(word).charCodeAt(String(word).length - 1); return ch >= 0xAC00 && ch <= 0xD7A3 && (ch - 0xAC00) % 28 !== 0; }
  function wa(name) { return name + (batchim(name) ? '과' : '와'); }
  function ga(name) { return name + (batchim(name) ? '이' : '가'); }
  function between(r) { return r[0] + Math.random() * (r[1] - r[0]); }
  function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  // 한 판 동안의 타이머 · 이벤트 — destroy 때 한꺼번에 푼다
  function session() {
    var s = { alive: true, timers: [], raf: 0, offs: [] };
    s.after = function (ms, fn) { var id = setTimeout(function () { if (s.alive) fn(); }, ms); s.timers.push(id); return id; };
    s.frame = function (fn) { s.raf = requestAnimationFrame(function (t) { if (s.alive) fn(t); }); };
    s.on = function (target, ev, fn, cap) { target.addEventListener(ev, fn, cap); s.offs.push(function () { target.removeEventListener(ev, fn, cap); }); };
    s.end = function () {
      s.alive = false;
      s.timers.forEach(clearTimeout); cancelAnimationFrame(s.raf);
      s.offs.forEach(function (f) { f(); });
    };
    return s;
  }

  function legendMine(what) { return '<li><span class="coop-sw" style="border-color:var(--c-me)"></span><b>내 색</b> · ' + what + '</li>'; }
  function legendTheirs(o, what) { return '<li><span class="coop-sw" style="border-color:var(--c-friend)"></span><b>' + esc(o.partner.name) + ' 색</b> · ' + what + '</li>'; }
  function legendStar(o, n, text) { return '<li' + (o.star >= n ? '' : ' class="off"') + '><b>★' + n + '</b> ' + text + '</li>'; }

  // 공통 틀: 머리(일어나기 · 이름 · 시계) + 판 + 짝 말풍선
  function shell(root, o, opt) {
    root.innerHTML = '';
    root.classList.add('coop');
    root.style.setProperty('--c-me', o.me.color);
    root.style.setProperty('--c-friend', o.partner.color);
    root.innerHTML =
      '<div class="coop-bar">' + (o.onQuit ? '<button class="coop-btn" type="button" data-quit>' + (o.quitLabel || '일어나기') + '</button>' : '') +
      '<h2 class="coop-grow">' + TITLE[o.kind] + (o.kind === 'rail' ? '' : ' <span class="coop-tag">★' + o.star + '</span>') + '</h2>' +
      (opt.hud || '') + '<div class="coop-clock" data-clock>0.0</div></div>' +
      '<div class="coop-stage' + (opt.wide ? ' wide' : '') + '">' +
      '<div class="coop-box' + (opt.boxClass ? ' ' + opt.boxClass : '') + '" data-box><div data-board style="max-width:100%"></div>' +
      '<div class="coop-flash" data-flash hidden><div><span class="eye">◉</span>코덱스의 시험!<br><small data-flash-sub></small></div></div>' +
      '<div class="coop-result" data-result hidden></div></div>' +
      (opt.wide ? '' :
        '<aside class="coop-buddy"><div class="coop-face"><div class="coop-avatar">' + esc(o.partner.name.charAt(0)) + '</div><div><b>' + esc(o.partner.name) + '</b><small>같이 고치는 짝 · 가상 친구</small></div></div>' +
        '<div class="coop-bubble" data-say aria-live="polite"></div><ul class="coop-legend">' + (opt.legend || '') + '</ul>' +
        '<div class="coop-note" data-par></div></aside>') +
      '</div>' + (opt.after || '');
    var q = function (sel) { return root.querySelector(sel); };
    if (o.onQuit) q('[data-quit]').onclick = function () { o.onQuit(); };
    var ui = {
      q: q, board: q('[data-board]'), clock: q('[data-clock]'),
      say: function (t) { var b = q('[data-say]'); if (b && t) b.textContent = t; },
      par: function (t) { var p = q('[data-par]'); if (p) p.textContent = t; },
      flash: function (S, sub, ms) {
        q('[data-flash-sub]').textContent = sub || '';
        q('[data-flash]').hidden = false;
        S.after(ms || 1300, function () { q('[data-flash]').hidden = true; });
      },
      result: function (html, wire) { var r = q('[data-result]'); r.innerHTML = html; r.hidden = false; wire(r); },
      hideResult: function () { q('[data-result]').hidden = true; }
    };
    return ui;
  }

  // 결과 카드 (빛길 · 소리 · 도트): 등급 · 시간 · 부품
  function finishCard(ui, o, res, detail) {
    ui.result('<div class="coop-card"><div class="eyebrow">' + esc(wa(o.partner.name)) + ' 같이 고침 · ★' + o.star + '</div>' +
      '<div class="coop-grade">' + res.grade + '</div><div>' + detail + '</div>' +
      '<div class="coop-row">' + (o.onAgain ? '<button class="coop-btn" type="button" data-again>다시</button>' : '') +
      '<button class="coop-btn main" type="button" data-ok>' + (o.doneLabel || '확인') + '</button></div></div>', function (r) {
      r.querySelector('[data-ok]').onclick = function () { o.onDone && o.onDone(res); };
      var ag = r.querySelector('[data-again]'); if (ag) ag.onclick = function () { o.onAgain(); };
      r.querySelector('[data-ok]').focus();
    });
  }
  function timeDetail(res, par) {
    return res.raw.toFixed(1) + '초' + (res.mistakes ? ' + 실수 ' + res.mistakes + '번(' + (res.mistakes * DL.Coop.PENALTY) + '초)' : '') + ' · 기준 ' + par + '초 · 부품 +' + res.parts;
  }

  /* ───────── 관람차 빛길 ───────── */
  var ARMS = { 1: 'M50 50V-4', 2: 'M50 50H104', 4: 'M50 50V104', 8: 'M50 50H-4' };
  var SUN = '<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="44" cy="14" r="8" fill="#ffd257"/><g stroke="#8ec5ff" stroke-width="2"><rect x="6" y="26" width="40" height="26" rx="3" fill="#24407a"/><path d="M19 26v26M32 26v26M6 39h40"/></g><path d="M46 39h14" stroke="#ffd257" stroke-width="6" stroke-linecap="round"/></svg>';
  var WHEEL = '<svg viewBox="0 0 60 60" aria-hidden="true"><g class="ring" fill="none" stroke-width="3"><circle cx="30" cy="30" r="22"/><path d="M30 8v44M8 30h44M14 14l32 32M46 14L14 46"/></g><g fill="#ff9f43"><circle cx="30" cy="8" r="4"/><circle cx="52" cy="30" r="4"/><circle cx="30" cy="52" r="4"/><circle cx="8" cy="30" r="4"/></g></svg>';

  function mountLight(root, o, S) {
    var LP = DL.Lightpath;
    var ui = shell(root, o, { legend: legendMine('누르면 돌아가요') + legendTheirs(o, '누르면 "이거 돌려 줘" 부탁') +
      '<li><span class="coop-sw" style="border-color:var(--c-glow)"></span><b>반짝임</b> · 짝이 부탁한 내 조각</li>' +
      legendStar(o, 2, '어두운 칸 · 빛이 옆까지 와야 보여요') + legendStar(o, 3, '관람차 두 대 + 코덱스의 시험') });
    var b = LP.generate(o.star, o.seed), rnd = DL.data.seeded(o.seed ^ 0x5bd1);
    var g = { b: b, t0: performance.now(), done: false, deg: b.cells.map(function (c) { return c.rot * 90; }), pinged: -1, asked: {}, codexDone: !b.codex, painted: 0 };
    ui.par('기준 시간 ' + b.par + '초 · 안에 끝내면 S, 1.5배 안이면 A');
    var boxW = ui.q('[data-box]').getBoundingClientRect().width || 600;
    var size = Math.max(36, Math.min(64, Math.floor((boxW - 32) / (b.w + 2)) - 4));
    var el = ui.board;
    el.className = 'coop-board';
    el.style.setProperty('--t', size + 'px');
    el.style.gridTemplateColumns = 'repeat(' + (b.w + 2) + ', var(--t))';
    var html = '';
    for (var r = 0; r < b.h; r++) {
      html += '<div class="coop-side">' + (r === b.start[0] ? SUN : '') + '</div>';
      for (var c = 0; c < b.w; c++) {
        var i = r * b.w + c, cell = b.cells[i], d = '';
        [1, 2, 4, 8].forEach(function (k) { if (LP.BASE[cell.kind] & k) d += ARMS[k]; });
        html += '<button type="button" class="coop-tile ' + (cell.owner === 0 ? 'mine' : 'theirs') + '" data-i="' + i + '" aria-label="' + (cell.owner === 0 ? '내 조각' : esc(o.partner.name) + ' 조각') + '">' +
          '<svg viewBox="0 0 100 100" aria-hidden="true"><path class="arm" d="' + d + '" fill="none"/><circle cx="50" cy="50" r="9" fill="#121735"/></svg></button>';
      }
      var gi = b.goals.findIndex(function (gg) { return gg[0] === r; });
      html += '<div class="coop-side coop-wheel" data-goal="' + gi + '">' + (gi >= 0 ? WHEEL : '') + '</div>';
    }
    el.innerHTML = html;
    var tileAt = function (i) { return el.querySelector('.coop-tile[data-i="' + i + '"]'); };

    function paint() {
      var on = LP.lit(b), now = performance.now();
      el.querySelectorAll('.coop-tile').forEach(function (t) {
        var i = Number(t.dataset.i);
        t.classList.toggle('lit', !!on[i]);
        t.classList.toggle('fog', !LP.visible(b, on, i));
        t.classList.toggle('pinged', g.pinged === i);
        t.classList.toggle('asked', !!g.asked[i] && now - g.asked[i] < 2500);
        t.querySelector('svg').style.setProperty('--deg', g.deg[i] + 'deg');
      });
      el.querySelectorAll('.coop-wheel').forEach(function (w) {
        var k = Number(w.dataset.goal);
        w.classList.toggle('on', k >= 0 && LP.goalLit(b, on, b.goals[k]));
      });
    }
    function moved() { paint(); if (!g.done && LP.solved(b)) finish(); }
    el.onclick = function (e) {
      var t = e.target.closest('.coop-tile');
      if (!t || g.done) return;
      var i = Number(t.dataset.i);
      if (b.cells[i].owner === 0) { LP.tap(b, i, 0); g.deg[i] += 90; if (g.pinged === i) g.pinged = -1; moved(); }
      else { b.requests.push(i); g.asked[i] = performance.now(); ui.say('알았어, 그거 볼게!'); paint(); }
    };
    function bot() {
      S.after(between(BOT_GAP[o.star]), function () {
        if (g.done) return;
        var a = LP.botChoose(b, rnd, 1);
        if (a) {
          if (a.type === 'rotate') { LP.tap(b, a.i, 1); g.deg[a.i] += 90; delete g.asked[a.i]; restart(tileAt(a.i), 'bump'); }
          if (a.type === 'say') delete g.asked[a.i];
          if (a.type === 'ping') g.pinged = a.i;
          if (a.type !== 'ping' || ui.q('[data-say]').textContent !== a.say || Math.random() < 0.3) ui.say(a.say);
          moved();
        }
        if (!g.done) bot();
      });
    }
    function tick() {
      if (g.done) return;
      var sec = (performance.now() - g.t0) / 1000;
      ui.clock.textContent = sec.toFixed(1);
      if (!g.codexDone && sec >= b.par * 0.35) {
        g.codexDone = true;
        LP.codexStrike(b, rnd).forEach(function (i) { g.deg[i] += 90; restart(tileAt(i), 'hit'); });
        ui.flash(S, '조각 몇 개가 돌아갔어요');
        ui.say('으악, 코덱스의 시험이다! 보라색으로 번쩍인 조각 다시 맞추자.');
        paint();
      }
      if (performance.now() - g.painted > 500) { g.painted = performance.now(); paint(); }   // 부탁 표시 지우기
      S.frame(tick);
    }
    function finish() {
      g.done = true;
      var sec = (performance.now() - g.t0) / 1000, gr = LP.grade(sec, b.par, o.star);
      var res = { kind: o.kind, star: o.star, grade: gr.grade, parts: gr.parts, seconds: Math.round(sec), raw: sec, mistakes: 0 };
      ui.clock.textContent = sec.toFixed(1);
      g.pinged = -1; paint();
      ui.say({ S: '완벽해! 관람차에 금빛 불이 들어왔어!', A: '좋았어! 파란 불이 들어왔어.', B: '켜졌다! 다음엔 더 빨리 해 보자.' }[gr.grade]);
      S.after(900, function () { finishCard(ui, o, res, timeDetail(res, b.par)); });
    }
    ui.say(o.star === 3 ? '관람차가 두 대야! 빛을 둘 다에 보내야 해.' : '시작! 태양광 패널 쪽 내 색 조각부터 돌려 줘.');
    paint(); bot(); tick();
    return b;
  }

  /* ───────── 롤러코스터 레일 ───────── */
  function mountRail(root, o, S) {
    var Rail = DL.Rail, C = 30;
    var ui = shell(root, o, {
      wide: true, boxClass: 'rail',
      hud: '<div class="coop-hud"><div class="coop-meter">여유 <div class="track"><div class="fill" data-gap style="width:100%"></div></div></div>' +
        '<div class="coop-meter">물자칸 <span data-stock>3</span>/' + Rail.CFG.stockMax + '</div><div class="coop-meter">들고 있음 <span data-carry>0</span>/' + Rail.CFG.carryMax + '</div></div>',
      after: '<p class="coop-keys"><span><kbd>←↑↓→</kbd> <kbd>WASD</kbd> 걷기</span><span><kbd>Space</kbd> 물자칸 옆에서 레일 들기 · 빛나는 칸에 서서 깔기</span><span><kbd>Space</kbd> 꾹 = 바위 · 나무 치우기</span></p>' +
        '<div class="coop-pad"><span></span><button type="button" data-dir="0,-1" aria-label="위">▲</button><span></span>' +
        '<button type="button" data-dir="-1,0" aria-label="왼쪽">◀</button><button type="button" data-dir="0,1" aria-label="아래">▼</button><button type="button" data-dir="1,0" aria-label="오른쪽">▶</button>' +
        '<button type="button" class="act" data-act>들기·깔기<br>꾹 치우기</button></div>'
    });
    ui.board.innerHTML = '<canvas width="960" height="480" aria-label="레일 깔기 판"></canvas>';
    ui.board.style.width = '100%';
    var cv = ui.board.querySelector('canvas'), ctx = cv.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Rail.COLS * C * dpr; cv.height = Rail.ROWS * C * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var keys = {}, pressQueued = false, padDir = [0, 0], padHeld = false;
    var g = null;

    function fresh() {
      var seed = Math.floor(Math.random() * 1e9);
      g = { st: Rail.create(seed, [{ name: '나', color: o.me.color }, { name: o.partner.name, color: o.partner.color, bot: true, role: 'clear' }]), running: false, last: 0, flashT: 0, goT: 0 };
      draw(); hud();
      ui.result('<div class="coop-card"><div class="eyebrow">둘이 · ' + esc(wa(o.partner.name)) + ' 같이</div><h2>열차 앞에 레일을 이어 깔아요</h2>' +
        '<p class="coop-note">물자칸(노란 칸)에서 레일을 들고, 레일 끝 옆 <b style="color:var(--c-glow)">빛나는 칸</b>에 서서 Space.<br>' + esc(ga(o.partner.name)) + ' 길을 막은 바위 · 나무를 치워요. 나도 Space를 꾹 누르면 치울 수 있어요.<br>오른쪽 체크무늬 역까지 이으면 성공!</p>' +
        '<div class="coop-row"><button class="coop-btn main" type="button" data-go>출발 준비</button></div></div>', function (r) {
        var go = r.querySelector('[data-go]');
        go.onclick = function () { ui.hideResult(); g.running = true; g.last = performance.now(); loop(); };
        go.focus();
      });
    }
    function input() {
      var mx = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0) + padDir[0];
      var my = (keys.ArrowDown || keys.s ? 1 : 0) - (keys.ArrowUp || keys.w ? 1 : 0) + padDir[1];
      var inp = { mx: mx, my: my, press: pressQueued, held: !!keys[' '] || padHeld };
      pressQueued = false;
      return inp;
    }
    function loop() {
      if (!g.running) return;
      var now = performance.now(), dt = Math.min(0.05, (now - g.last) / 1000);
      g.last = now;
      var st = g.st;
      Rail.step(st, dt, input());
      if (st.events.indexOf('codex') >= 0) g.flashT = 1.6;
      if (st.events.indexOf('go') >= 0) g.goT = 0.8;
      if (g.flashT > 0) g.flashT -= dt;
      if (g.goT > 0) g.goT -= dt;
      draw(); hud();
      if (st.phase === 'win' || st.phase === 'lose') return end();
      S.frame(loop);
    }
    function hud() {
      var st = g.st, gp = Rail.gap(st);
      var fill = ui.q('[data-gap]');
      fill.style.width = (Math.max(0, Math.min(1, gp / 6)) * 100) + '%';
      fill.classList.toggle('low', gp < 2.5);
      ui.q('[data-stock]').textContent = st.stock;
      ui.q('[data-carry]').textContent = st.players[0].carry;
      ui.clock.textContent = st.phase === 'countdown' ? '-' + Math.ceil(st.countdown) : st.runT.toFixed(1);
    }
    function end() {
      var st = g.st, gr = Rail.grade(st);
      g.running = false;
      var tight = isFinite(st.minGap) ? st.minGap.toFixed(1) + '칸' : '-';
      if (st.phase === 'win') {
        var res = { kind: o.kind, star: o.star, grade: gr.grade, parts: gr.parts, seconds: Math.round(st.runT), raw: st.runT, mistakes: 0 };
        ui.result('<div class="coop-card"><div class="eyebrow">' + esc(wa(o.partner.name)) + ' 같이 · 역 도착</div><div class="coop-grade">' + gr.grade + '</div>' +
          '<div>' + st.runT.toFixed(1) + '초 · 가장 아슬아슬했던 순간 여유 ' + tight + ' · 부품 +' + gr.parts + '</div>' +
          '<p class="coop-note">등급은 여유로 매겨요: 4칸 이상 S · 2칸 이상 A · 그 아래 B</p>' +
          '<div class="coop-row">' + (o.onAgain ? '<button class="coop-btn" type="button" data-again>다시</button>' : '') + '<button class="coop-btn main" type="button" data-ok>' + (o.doneLabel || '확인') + '</button></div></div>', function (r) {
          r.querySelector('[data-ok]').onclick = function () { o.onDone && o.onDone(res); };
          var ag = r.querySelector('[data-again]'); if (ag) ag.onclick = function () { o.onAgain(); };
          r.querySelector('[data-ok]').focus();
        });
      } else {
        ui.result('<div class="coop-card"><div class="coop-grade lose">탈선!</div><div>레일이 끊겼어요. 역까지 ' + Math.max(0, Rail.plannedRoute(st).length - 1) + '칸 남았어요.</div>' +
          '<p class="coop-note">틀려도 깎이는 건 없어요. 새 판으로 다시 해요.</p>' +
          '<div class="coop-row"><button class="coop-btn main" type="button" data-again>다시 하기</button>' + (o.onQuit ? '<button class="coop-btn" type="button" data-quit2>' + (o.quitLabel || '일어나기') + '</button>' : '') + '</div></div>', function (r) {
          r.querySelector('[data-again]').onclick = fresh;
          var qt = r.querySelector('[data-quit2]'); if (qt) qt.onclick = function () { o.onQuit(); };
          r.querySelector('[data-again]').focus();
        });
      }
    }

    // 키: 판이 떠 있는 동안만, 섬의 단축키보다 먼저 받는다
    // e.code 로 받는다 — 한글 자판이면 e.key 가 'ㅈ' 같은 글자라서 (섬 걷기도 e.code)
    var CODE = { ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', Space: ' ', KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyE: 'e' };
    var MOVE = Object.keys(CODE).map(function (c) { return CODE[c]; });
    function keyName(e) { return CODE[e.code] || (e.key.length === 1 ? e.key.toLowerCase() : e.key); }
    S.on(window, 'keydown', function (e) {
      var k = keyName(e);
      if (MOVE.indexOf(k) < 0 || !g || !g.running) return;
      e.preventDefault(); e.stopPropagation();
      if ((k === ' ' || k === 'e') && !keys[' ']) pressQueued = true;
      keys[k === 'e' ? ' ' : k] = true;
    }, true);
    S.on(window, 'keyup', function (e) {
      var k = keyName(e);
      if (MOVE.indexOf(k) < 0) return;
      if (g && g.running) e.stopPropagation();
      keys[k === 'e' ? ' ' : k] = false;
    }, true);
    S.on(window, 'blur', function () { keys = {}; });
    root.querySelectorAll('.coop-pad [data-dir]').forEach(function (bt) {
      var d = bt.dataset.dir.split(',').map(Number);
      S.on(bt, 'pointerdown', function (e) { e.preventDefault(); padDir = d; });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { S.on(bt, ev, function () { padDir = [0, 0]; }); });
    });
    var act = root.querySelector('.coop-pad [data-act]');
    S.on(act, 'pointerdown', function (e) { e.preventDefault(); pressQueued = true; padHeld = true; });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { S.on(act, ev, function () { padHeld = false; }); });

    function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
    function draw() {
      var st = g.st, T = performance.now() / 1000, W = Rail.COLS * C, H = Rail.ROWS * C;
      for (var r = 0; r < Rail.ROWS; r++) for (var c = 0; c < Rail.COLS; c++) {
        var x = c * C, y = r * C;
        ctx.fillStyle = (c + r) % 2 ? '#2f5e3d' : '#336442'; ctx.fillRect(x, y, C, C);
        if (st.grid[Rail.idx(c, r)] === Rail.WATER) {
          ctx.fillStyle = '#2a6f9e'; ctx.fillRect(x, y, C, C);
          ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2; ctx.beginPath();
          var o2 = Math.sin(T * 2 + r) * 3; ctx.moveTo(x + 5, y + 12 + o2); ctx.quadraticCurveTo(x + 15, y + 7 + o2, x + 25, y + 12 + o2); ctx.stroke();
        }
      }
      var sx = st.station[0] * C, sy = st.station[1] * C;
      for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { ctx.fillStyle = (i + j) % 2 ? '#f2f0ff' : '#232c63'; ctx.fillRect(sx + i * C / 4, sy + j * C / 4, C / 4, C / 4); }
      ctx.fillStyle = '#f2f0ff'; ctx.font = '14px Jua, "Do Hyeon", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('역', sx + C / 2, sy - 6);
      var tr = st.track;
      ctx.fillStyle = '#8b5a2b';
      tr.forEach(function (p, n) {
        var q = n + 1 < tr.length ? tr[n + 1] : tr[n - 1];
        if (q[1] === p[1]) for (var k = 0; k < 3; k++) ctx.fillRect(p[0] * C + 3 + k * 10, p[1] * C + 6, 4, C - 12);
        else for (var k2 = 0; k2 < 3; k2++) ctx.fillRect(p[0] * C + 6, p[1] * C + 3 + k2 * 10, C - 12, 4);
      });
      ctx.strokeStyle = '#c9ced8'; ctx.lineWidth = 3;
      [-6, 6].forEach(function (off) {
        ctx.beginPath();
        tr.forEach(function (p, n) {
          var q = tr[Math.min(n + 1, tr.length - 1)], pv = tr[Math.max(n - 1, 0)];
          var dx = q[0] - pv[0], dy = q[1] - pv[1], len = Math.hypot(dx, dy) || 1;
          var x = p[0] * C + C / 2 - dy / len * off, y = p[1] * C + C / 2 + dx / len * off;
          if (n === 0) ctx.moveTo(p[0] * C + 2, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
      });
      var e = Rail.trackEnd(st), low = Rail.gap(st) < 2.5 && st.phase === 'run';
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var c = e[0] + d[0], r = e[1] + d[1];
        if (!Rail.canPlace(st, c, r)) return;
        ctx.strokeStyle = low ? 'rgba(255,107,107,' + (0.5 + 0.5 * Math.sin(T * 12)) + ')' : 'rgba(255,210,87,' + (0.45 + 0.35 * Math.sin(T * 5)) + ')';
        ctx.lineWidth = 3; ctx.setLineDash([6, 4]); rr(c * C + 3, r * C + 3, C - 6, C - 6, 6); ctx.stroke(); ctx.setLineDash([]);
      });
      for (var r2 = 0; r2 < Rail.ROWS; r2++) for (var c2 = 0; c2 < Rail.COLS; c2++) {
        var g2 = st.grid[Rail.idx(c2, r2)], cx = c2 * C + C / 2, cy = r2 * C + C / 2;
        if (g2 === Rail.ROCK) {
          ctx.fillStyle = '#7d8291'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 12, 10, 0, 0, 7); ctx.fill();
          ctx.fillStyle = '#a3a8b6'; ctx.beginPath(); ctx.ellipse(cx - 3, cy - 2, 6, 4, -0.4, 0, 7); ctx.fill();
        } else if (g2 === Rail.TREE) {
          ctx.fillStyle = '#5a3a1e'; ctx.fillRect(cx - 2, cy + 4, 4, 8);
          ctx.fillStyle = '#1f4d2c'; ctx.beginPath(); ctx.arc(cx, cy - 1, 12, 0, 7); ctx.fill();
          ctx.fillStyle = '#2f7a3f'; ctx.beginPath(); ctx.arc(cx - 3, cy - 4, 7, 0, 7); ctx.fill();
        }
        var pr = st.prog[Rail.idx(c2, r2)];
        if (pr > 0 && (g2 === Rail.ROCK || g2 === Rail.TREE)) {
          ctx.strokeStyle = '#ffd257'; ctx.lineWidth = 4; ctx.beginPath();
          ctx.arc(cx, cy, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pr / Rail.CFG.clearTime[g2]); ctx.stroke();
        }
      }
      if (g.flashT > 0 && st.codexHit) st.codexHit.forEach(function (q) {
        ctx.strokeStyle = 'rgba(180,140,255,' + Math.min(1, g.flashT) + ')'; ctx.lineWidth = 4; rr(q[0] * C + 1, q[1] * C + 1, C - 2, C - 2, 6); ctx.stroke();
      });
      var wp = Rail.wagonPos(st), ep = Rail.posAt(st, st.s), ang = Math.atan2(ep.y - wp.y, ep.x - wp.x) || 0;
      car(wp.x * C, wp.y * C, ang, '#d9a441', String(st.stock));
      car(ep.x * C, ep.y * C, ang, '#e2553f', '');
      st.players.forEach(function (p, n) {
        var x = p.x * C, y = p.y * C;
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + 9, 9, 4, 0, 0, 7); ctx.fill();
        ctx.fillStyle = p.color; ctx.strokeStyle = '#f2f0ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); ctx.stroke();
        for (var k = 0; k < p.carry; k++) { ctx.fillStyle = '#c9ced8'; ctx.fillRect(x - 8, y - 15 - k * 4, 16, 3); }
        ctx.fillStyle = '#f2f0ff'; ctx.font = '12px Jua, "Do Hyeon", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(n === 0 ? '▼ 나' : p.name, x, y - 18 - p.carry * 4);
        if (p.sayT > 0 && p.say) bubble(x, y - 32 - p.carry * 4, p.say);
      });
      if (st.phase === 'countdown' && g.running) big(String(Math.ceil(st.countdown)), '#f2f0ff');
      if (g.goT > 0) big('출발!', '#ffd257');
      if (g.flashT > 0) {
        ctx.fillStyle = 'rgba(60,20,110,' + Math.min(0.45, g.flashT * 0.4) + ')'; ctx.fillRect(0, 0, W, H);
        big('◉ 코덱스의 시험!', '#d9c4ff');
      }
    }
    function car(x, y, ang, color, label) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.fillStyle = color; rr(-13, -10, 26, 20, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-9, -7, 18, 4);
      ctx.restore();
      if (label) { ctx.fillStyle = '#2a1600'; ctx.font = '14px Jua, "Do Hyeon", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, x, y + 5); }
    }
    function bubble(x, y, text) {
      ctx.font = '13px Jua, "Do Hyeon", sans-serif';
      var w = ctx.measureText(text).width + 14;
      x = Math.max(w / 2 + 2, Math.min(Rail.COLS * C - w / 2 - 2, x));
      ctx.fillStyle = '#f2f0ff'; rr(x - w / 2, y - 18, w, 22, 8); ctx.fill();
      ctx.fillStyle = '#191d3d'; ctx.textAlign = 'center'; ctx.fillText(text, x, y - 2);
    }
    function big(text, color) {
      var W = Rail.COLS * C, H = Rail.ROWS * C;
      ctx.font = '56px Jua, "Do Hyeon", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(18,23,53,.8)';
      ctx.strokeText(text, W / 2, H / 2 + 18); ctx.fillStyle = color; ctx.fillText(text, W / 2, H / 2 + 18);
    }

    fresh();
    return { get st() { return g.st; } };
  }

  /* ───────── 하모니아 소리 따라 치기 ───────── */
  function mountMelody(root, o, S) {
    var ML = DL.Melody;
    var ui = shell(root, o, { legend: legendMine('내 차례에 눌러요') + legendTheirs(o, '짝이 눌러요 · 나는 못 눌러요') +
      '<li><b>틀리면</b> 그 소절 처음부터 · 실수 한 번 +3초</li>' + legendStar(o, 2, '점점 빨라져요') + legendStar(o, 3, '◉ 눈 문양 음은 누르지 말고 넘겨요 + 코덱스의 시험') });
    var m = ML.generate(o.star, o.seed), rnd = DL.data.seeded(o.seed ^ 0x2f17);
    var g = { t0: performance.now(), phase: 'wait', done: false, codexDone: !m.codex };
    ui.par('기준 시간 ' + m.par + '초 · 실수 한 번 +' + DL.Coop.PENALTY + '초');
    ui.board.innerHTML = '<div class="coop-harp"><div class="coop-turn" data-turn></div><div class="coop-gears">' +
      m.gears.map(function (gr, i) {
        return '<button type="button" class="coop-gear ' + (gr.owner === 0 ? 'mine' : 'theirs') + '" data-g="' + i + '" aria-label="' + gr.name + ' 톱니 · ' + (gr.owner === 0 ? '내 것' : esc(o.partner.name) + ' 것') + '">' + gr.name + '</button>';
      }).join('') + '</div><div class="coop-steps" data-steps></div><div class="coop-note" data-round></div></div>';
    ui.board.style.width = '100%';
    var gearEl = function (i) { return ui.board.querySelector('.coop-gear[data-g="' + i + '"]'); };

    var ac = null;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
    function tone(freq, dur, soft) {
      if (!ac) return;
      try {
        if (ac.state === 'suspended') ac.resume();
        var t = ac.currentTime, osc = ac.createOscillator(), gain = ac.createGain();
        osc.type = soft ? 'triangle' : 'sine'; osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(soft ? 0.08 : 0.22, t + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain); gain.connect(ac.destination); osc.start(t); osc.stop(t + dur + 0.05);
      } catch (e) { /* 소리가 막혀도 판은 돈다 */ }
    }
    S.offs.push(function () { if (ac && ac.close) try { ac.close(); } catch (e) { /* */ } });

    function light(i, eye, ms, changed) {
      var el = gearEl(i);
      el.classList.add('on'); el.classList.toggle('eye', !!eye);
      if (changed) restart(el, 'hit');
      S.after(ms, function () { el.classList.remove('on', 'eye'); });
    }
    function status() {
      var steps = '';
      for (var k = 0; k < m.round; k++) steps += '<i class="' + (k < m.pos ? 'done' : '') + '"></i>';
      ui.q('[data-steps]').innerHTML = steps;
      ui.q('[data-round]').textContent = '소절 ' + (m.round - ML.LEVELS[o.star].start + 1) + '/' + (m.goal - ML.LEVELS[o.star].start + 1) + ' · ' + m.round + '음' + (m.mistakes ? ' · 실수 ' + m.mistakes + '번' : '');
      var turn = ui.q('[data-turn]');
      if (g.phase === 'listen') { turn.textContent = '잘 들어 봐…'; turn.className = 'coop-turn'; }
      else if (g.phase === 'input') {
        var who = ML.whoseTurn(m);
        turn.textContent = who === 0 ? '내 차례!' : o.partner.name + ' 차례…';
        turn.className = 'coop-turn ' + (who === 0 ? 'me' : 'them');
      } else turn.textContent = '';
    }
    function play() {
      g.phase = 'listen'; status();
      var list = ML.showList(m), gap = m.tempo;
      var changed = g.changed; g.changed = -1;
      list.forEach(function (it, k) {
        S.after(300 + k * gap, function () { light(it.g, it.eye, gap * 0.7, m.items.indexOf(it) === changed); tone(ML.NOTES[it.g], gap / 1000 * 0.8, it.eye); });
      });
      S.after(300 + list.length * gap + 150, function () { g.phase = 'input'; status(); bot(); });
    }
    function bot() {
      if (g.phase !== 'input' || ML.whoseTurn(m) !== 1) return;
      S.after(between([450, 850]), function () {
        if (g.phase !== 'input') return;
        var a = ML.botChoose(m, 1);
        if (a && a.type === 'press') handle(ML.press(m, 1, a.g), a.g);
      });
    }
    function handle(r, gi) {
      if (r.type === 'ignore') return;
      if (r.type === 'notyours') { ui.say(o.partner.name + ' 톱니야! 내 색 톱니만 누를 수 있어.'); return; }
      light(gi, false, 220);
      if (r.type === 'miss') {
        restart(gearEl(gi), 'miss'); tone(150, 0.3, false);
        ui.say('앗, 틀렸다! 처음부터 다시 들려줄게.');
        g.phase = 'wait'; status();
        S.after(1000, play);
        return;
      }
      tone(ML.NOTES[gi], 0.28, false);
      if (r.type === 'ok') { status(); bot(); return; }
      if (r.type === 'round') {
        ui.say(['좋아! 한 음 늘었어.', '딱 맞았어! 다음 소절.', '하모니아가 조금 더 울린다!'][Math.floor(Math.random() * 3)]);
        g.phase = 'wait'; status();
        S.after(800, function () {
          if (!g.codexDone && m.round === m.goal) {
            g.codexDone = true;
            g.changed = ML.codexStrike(m, rnd);
            ui.flash(S, '외운 음 하나가 바뀌었어요 · 보라색으로 번쩍이는 음을 잘 들어요', 1500);
            ui.say('코덱스의 시험이다! 보라색으로 번쩍이는 음이 바뀐 거야.');
            S.after(1600, play);
          } else play();
        });
        return;
      }
      if (r.type === 'done') finish();
    }
    ui.board.addEventListener('click', function (e) {
      var t = e.target.closest('.coop-gear');
      if (!t || g.done) return;
      if (g.phase !== 'input') { ui.say('잠깐, 아직 듣는 중이야!'); return; }
      handle(ML.press(m, 0, Number(t.dataset.g)), Number(t.dataset.g));
    });
    function tick() {
      if (g.done) return;
      ui.clock.textContent = ((performance.now() - g.t0) / 1000).toFixed(1);
      S.frame(tick);
    }
    function finish() {
      g.done = true; g.phase = 'done'; status();
      var raw = (performance.now() - g.t0) / 1000, sec = raw + m.mistakes * DL.Coop.PENALTY, gr = ML.grade(sec, m.par, o.star);
      var res = { kind: o.kind, star: o.star, grade: gr.grade, parts: gr.parts, seconds: Math.round(sec), raw: raw, mistakes: m.mistakes };
      ui.clock.textContent = raw.toFixed(1);
      ui.say({ S: '완벽해! 하모니아가 힘차게 울려!', A: '좋았어! 하모니아가 다시 울려.', B: '울렸다! 다음엔 실수 없이 해 보자.' }[gr.grade]);
      ML.pressList(m).forEach(function (gi, k) { S.after(k * 140, function () { light(gi, false, 200); tone(ML.NOTES[gi], 0.2, true); }); });
      S.after(1200, function () { finishCard(ui, o, res, timeDetail(res, m.par)); });
    }
    ui.say('하모니아가 먼저 들려줄게. 내 색 톱니 음이 나오면 내가, ' + o.partner.name + ' 색이면 ' + ga(o.partner.name) + ' 눌러.');
    S.after(900, play); tick();
    return m;
  }

  /* ───────── 전광판 도트 그림 ───────── */
  function mountDots(root, o, S) {
    var DT = DL.Dots;
    var ui = shell(root, o, { legend: legendMine('누르면 켜지고 꺼져요') + legendTheirs(o, '누르면 "이 칸 바꿔 줘" 부탁') +
      '<li><span class="coop-sw" style="border-color:var(--c-glow)"></span><b>반짝임</b> · 짝이 알려 준 내 칸</li>' +
      legendStar(o, 2, '보기 그림이 3초만 보여요 · 다시 보기 +3초') + legendStar(o, 3, '큰 판 + 코덱스의 시험') });
    var b = DT.generate(o.star, o.seed), rnd = DL.data.seeded(o.seed ^ 0x77a1), n = b.n;
    var g = { t0: performance.now(), done: false, mistakes: 0, pinged: -1, asked: {}, codexDone: !b.codex, painted: 0 };
    ui.par('기준 시간 ' + b.par + '초 · 안에 끝내면 S, 1.5배 안이면 A');
    var boxW = ui.q('[data-box]').getBoundingClientRect().width || 600;
    var size = Math.max(28, Math.min(46, Math.floor((boxW - 200) / n) - 4));
    var mini = '';
    b.target.forEach(function (v) { mini += '<i class="' + (v ? 'on' : '') + '"></i>'; });
    var cells = '';
    b.on.forEach(function (v, i) { cells += '<button type="button" class="coop-dot ' + (b.owner[i] === 0 ? 'mine' : 'theirs') + '" data-i="' + i + '" aria-label="' + (b.owner[i] === 0 ? '내 칸' : esc(o.partner.name) + ' 칸') + '"></button>'; });
    ui.board.innerHTML = '<div class="coop-dots-wrap"><div class="coop-peek"><div class="coop-tag">보기 그림 · ' + esc(b.name) + '</div>' +
      '<div class="coop-mini" data-mini style="grid-template-columns:repeat(' + n + ',12px)">' + mini + '</div>' +
      (isFinite(b.peek) ? '<button type="button" class="coop-btn" data-repeek hidden>다시 보기 (+' + DL.Coop.PENALTY + '초)</button>' : '') + '</div>' +
      '<div class="coop-dots" data-dots style="--d:' + size + 'px;grid-template-columns:repeat(' + n + ',var(--d))">' + cells + '</div></div>';
    var dots = ui.q('[data-dots]'), miniEl = ui.q('[data-mini]'), repeek = ui.q('[data-repeek]');
    var dotAt = function (i) { return dots.querySelector('.coop-dot[data-i="' + i + '"]'); };

    function peek() {
      miniEl.classList.remove('hide');
      if (repeek) repeek.hidden = true;
      S.after(b.peek * 1000, function () { miniEl.classList.add('hide'); if (repeek && !g.done) repeek.hidden = false; });
    }
    if (repeek) repeek.onclick = function () { g.mistakes++; ui.say('다시 보여 줄게! (+' + DL.Coop.PENALTY + '초)'); peek(); };
    if (isFinite(b.peek)) peek();

    function paint() {
      var now = performance.now();
      dots.querySelectorAll('.coop-dot').forEach(function (d) {
        var i = Number(d.dataset.i);
        d.classList.toggle('on', !!b.on[i]);
        d.classList.toggle('pinged', g.pinged === i);
        d.classList.toggle('asked', !!g.asked[i] && now - g.asked[i] < 2500);
      });
    }
    function moved() { paint(); if (!g.done && DT.solved(b)) finish(); }
    dots.onclick = function (e) {
      var d = e.target.closest('.coop-dot');
      if (!d || g.done) return;
      var i = Number(d.dataset.i);
      if (b.owner[i] === 0) { DT.toggle(b, i, 0); if (g.pinged === i) g.pinged = -1; moved(); }
      else { b.requests.push(i); g.asked[i] = performance.now(); ui.say('알았어, 그 칸 볼게!'); paint(); }
    };
    function bot() {
      S.after(between({ 1: [900, 1400], 2: [800, 1300], 3: [700, 1200] }[o.star]), function () {
        if (g.done) return;
        var a = DT.botChoose(b, rnd, 1);
        if (a) {
          if (a.type === 'toggle') { DT.toggle(b, a.i, 1); delete g.asked[a.i]; restart(dotAt(a.i), 'bump'); }
          if (a.type === 'say') delete g.asked[a.i];
          if (a.type === 'ping') g.pinged = a.i;
          if (a.say && (a.type !== 'ping' || ui.q('[data-say]').textContent !== a.say)) ui.say(a.say);
          moved();
        }
        if (!g.done) bot();
      });
    }
    function tick() {
      if (g.done) return;
      var sec = (performance.now() - g.t0) / 1000;
      ui.clock.textContent = sec.toFixed(1);
      if (!g.codexDone && sec >= b.par * 0.35) {
        g.codexDone = true;
        DT.codexStrike(b, rnd).forEach(function (i) { restart(dotAt(i), 'hit'); });
        ui.flash(S, '맞춘 칸 몇 개가 뒤집혔어요');
        ui.say('코덱스의 시험이다! 보라색으로 번쩍인 칸을 다시 봐.');
        paint();
      }
      if (performance.now() - g.painted > 500) { g.painted = performance.now(); paint(); }
      S.frame(tick);
    }
    function finish() {
      g.done = true;
      miniEl.classList.remove('hide'); if (repeek) repeek.hidden = true;
      var raw = (performance.now() - g.t0) / 1000, sec = raw + g.mistakes * DL.Coop.PENALTY, gr = DT.grade(sec, b.par, o.star);
      var res = { kind: o.kind, star: o.star, grade: gr.grade, parts: gr.parts, seconds: Math.round(sec), raw: raw, mistakes: g.mistakes };
      ui.clock.textContent = raw.toFixed(1);
      g.pinged = -1; paint();
      ui.say({ S: '완벽해! 전광판에 ' + b.name + ' 그림이 떴어!', A: '좋았어! ' + b.name + ' 그림이 돌아왔어.', B: '떴다! 다음엔 더 빨리 해 보자.' }[gr.grade]);
      S.after(900, function () { finishCard(ui, o, res, timeDetail(res, b.par)); });
    }
    ui.say(isFinite(b.peek) ? '보기 그림 잘 봐 둬! 3초 뒤에 사라져.' : '보기 그림처럼 칸을 켜자. 내 색 칸은 네가, ' + o.partner.name + ' 색 칸은 내가!');
    paint(); bot(); tick();
    return b;
  }

  var MOUNT = { lightpath: mountLight, rail: mountRail, melody: mountMelody, dots: mountDots };

  function mount(root, opts) {
    var o = Object.assign({ star: 1, me: { name: '나', color: '#ff9f43' }, partner: { name: '하준', color: '#8ec5ff' } }, opts);
    o.star = Math.max(1, Math.min(3, o.star | 0));
    if (o.seed == null) o.seed = Math.floor(Math.random() * 1e9);
    if (!MOUNT[o.kind]) throw new Error('모르는 협동 판: ' + o.kind);
    var S = session();
    var state = MOUNT[o.kind](root, o, S);
    return {
      kind: o.kind,
      state: function () { return state && state.st ? state.st : state; },
      destroy: function () { S.end(); root.innerHTML = ''; }
    };
  }

  DL.CoopView = { KIND: KIND, TITLE: TITLE, kindFor: function (machine) { return KIND[machine] || null; }, mount: mount };
})();
