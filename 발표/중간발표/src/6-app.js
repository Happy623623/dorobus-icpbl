// ── 화면 · 넘기기 · 대본 ──
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const stage = $('#stage'), slides = $$('.slide'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = {};

  // 그림 채우기
  stage.insertAdjacentHTML('afterbegin', DEFS);
  slides.forEach(s => { const f = BG[s.dataset.bg]; if (f) s.insertAdjacentHTML('afterbegin', f(s)); });
  $$('[data-build]').forEach(el => { if (BUILD[el.dataset.build]) BUILD[el.dataset.build](el); });
  $$('[data-mascot]').forEach(el => { el.innerHTML = mascotSVG(); });
  $$('i.ic[data-i]').forEach(el => { el.innerHTML = icon(el.dataset.i); });
  if ($('#mapSvg')) buildMap($('#mapSvg'));
  if ($('#wheelSvg')) buildWheel($('#wheelSvg'));
  if ($('#er')) buildER($('#er'));
  $$('.type').forEach(el => {
    const t = el.textContent; el.setAttribute('aria-label', t); el.textContent = '';
    [...t].forEach((ch, i) => { const sp = document.createElement('span'); sp.textContent = ch; sp.style.setProperty('--i', i); sp.setAttribute('aria-hidden', 'true'); el.appendChild(sp); });
  });

  // 본편(시연 앞뒤) · 부록(질의응답) — 부록은 '질문이 나오면' 장부터
  const MAIN = (i => i < 0 ? slides.length : i)(slides.findIndex(s => s.id === 's-qindex'));
  const apx = slides.filter(s => s.hasAttribute('data-apx'));
  const qgrid = $('#qgrid');
  if (qgrid) apx.forEach((s, i) => {
    const li = document.createElement('li'), at = slides.indexOf(s);
    li.className = 'rise'; li.style.setProperty('--d', (.25 + i * .04).toFixed(2)); li.tabIndex = 0; li.dataset.go = at;
    li.innerHTML = `<span class="nt">${i + 1}</span><div><b>${s.dataset.q}</b><small>부록 ${i + 1} · ${s.dataset.name}</small></div>`;
    li.addEventListener('click', e => { e.stopPropagation(); go(at); });
    li.addEventListener('keydown', e => { if (e.key === 'Enter') { e.stopPropagation(); e.preventDefault(); go(at); } });
    qgrid.appendChild(li);
  });
  apx.forEach(s => s.insertAdjacentHTML('beforeend', '<button type="button" class="qback" data-q-back>↩ 질문 목록</button>'));

  // 시간: 8분 = 슬라이드 + 시연, 장마다 '여기까지' 시각
  let acc = 0;
  const endAt = slides.map((s, i) => i < MAIN ? (acc += (+s.dataset.time || 0) + (+s.dataset.demo || 0)) : 0);
  const sum = k => slides.slice(0, MAIN).reduce((a, s) => a + (+s.dataset[k] || 0), 0);
  const talk = sum('time'), demo = sum('demo');
  const mmss = t => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

  // 무대 위 표시 · 무대 밖 도구
  const foot = document.createElement('nav'); foot.className = 'foot'; foot.setAttribute('aria-label', '장 위치');
  foot.innerHTML = slides.slice(0, MAIN).map(() => '<i></i>').join('') + '<b></b>'; stage.appendChild(foot);
  const wipeEl = document.createElement('div'); wipeEl.id = 'wipe'; wipeEl.setAttribute('aria-hidden', 'true'); stage.appendChild(wipeEl);
  document.body.insertAdjacentHTML('beforeend', `
<div id="hud"><span id="nowPlaying" hidden>♪ 섬의 오후 · 자작곡</span><button type="button" id="musicBtn" class="hint" aria-pressed="false">♪ 음악 켜기</button><button type="button" id="notesBtn" aria-pressed="false">대본</button><button type="button" id="allBtn">전체 대본</button><button type="button" id="fsBtn">전체 화면</button></div>
<div id="nav"><button type="button" id="prevBtn" aria-label="이전 장">◀</button><button type="button" id="nextBtn" aria-label="다음 장">▶</button></div>
<aside id="notes" hidden aria-label="이 장의 대본"><div class="nh"></div><div class="nb"></div></aside>
<div id="all" hidden role="dialog" aria-label="전체 대본"><div class="sheet"></div></div>`);
  const hud = $('#hud'), nav = $('#nav'), notesEl = $('#notes'), allEl = $('#all');
  const noteHTML = sl => { const a = $('aside.note', sl); return a ? a.innerHTML : ''; };
  const qaText = sl => { const a = $('aside.qa', sl); return a ? a.textContent.trim() : ''; };

  // 넘기기
  let cur = -1;
  function fit() {
    const nh = notesEl.hidden ? 0 : notesEl.offsetHeight, h = Math.max(120, innerHeight - nh);
    stage.style.setProperty('--s', Math.min(innerWidth / 1920, h / 1080)); stage.style.top = (h / 2) + 'px';
  }
  function go(n, quiet) {
    n = Math.max(0, Math.min(slides.length - 1, n)); if (n === cur) return;
    const dir = n > cur ? 1 : -1, prev = slides[cur], nx = slides[n];
    if (prev) { prev.classList.remove('on'); prev.classList.toggle('back', dir > 0); leave(prev); }
    nx.classList.toggle('back', dir < 0); void nx.offsetWidth; nx.classList.remove('back'); nx.classList.add('on');
    cur = n; enter(nx);
    $$('i', foot).forEach((d, i) => d.classList.toggle('on', i === n)); foot.classList.toggle('apx', n >= MAIN);
    $('b', foot).textContent = n < MAIN ? `${n + 1} / ${MAIN}` : n === MAIN ? '질문 목록' : `부록 ${n - MAIN} / ${apx.length}`;
    if (!quiet) { leaves(dir); Music.sfx('page'); }
    try { history.replaceState(null, '', '#s' + (n + 1)); } catch (e) { /* 주소를 못 바꿔도 넘기기는 된다 */ }
    renderNotes();
  }
  function enter(sl) {
    if (sl.id === 's-wheel') wheelRun(sl);
    $$('.count', sl).forEach(countUp);
  }
  function leave(sl) { if (sl.id === 's-wheel') { cancelAnimationFrame(W.raf); clearTimeout(W.t); } }
  function countUp(el) {
    const to = +el.dataset.to, fmt = v => v.toLocaleString('ko-KR');
    if (reduce) { el.textContent = fmt(to); return; }
    const t0 = performance.now() + 900;
    const step = now => { const p = Math.max(0, Math.min(1, (now - t0) / 1200)); el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function leaves(dir) {
    if (reduce) return; wipeEl.innerHTML = '';
    for (let i = 0; i < 8; i++) {
      const d = document.createElement('i'); if (dir < 0) d.className = 'bwd';
      d.style.top = (Math.random() * 92) + '%'; d.style.setProperty('--dl', (Math.random() * .2).toFixed(2) + 's');
      d.style.setProperty('--rot', ((Math.random() * 360) | 0) + 'deg'); d.style.setProperty('--sc', (.7 + Math.random() * .8).toFixed(2));
      wipeEl.appendChild(d);
    }
    clearTimeout(W.w); W.w = setTimeout(() => { wipeEl.innerHTML = ''; }, 1500);
  }

  // 관람차: 87개가 켜지고, 3번 줄 마지막 전구가 깜빡이다 켜진다 → 88 / 120
  function wheelRun(sl) {
    const bulbs = $$('.bulb', sl), gons = $$('.gon', sl), cnt = $('#wheelCnt', sl), burst = $('#wheelBurst', sl);
    bulbs.forEach(b => b.classList.remove('lit', 'blink')); gons.forEach(g => g.classList.remove('on')); burst.classList.remove('go');
    const target = bulbs.find(b => b.dataset.l === '2' && b.dataset.k === '9'), r = rng(42);
    const pick = shuffle(bulbs.filter(b => b.dataset.l === '2' && b !== target).concat(shuffle(bulbs.filter(b => b.dataset.l !== '2'), r).slice(0, 78)), r);
    const gonUpd = () => gons.forEach(g => { const L = g.dataset.l; g.classList.toggle('on', bulbs.every(b => b.dataset.l !== L || b.classList.contains('lit'))); });
    const finish = () => { target.classList.remove('blink'); target.classList.add('lit'); cnt.textContent = 88; gonUpd(); burst.classList.remove('go'); void burst.getBoundingClientRect(); burst.classList.add('go'); Music.sfx('ding'); };
    if (reduce) { pick.forEach(b => b.classList.add('lit')); finish(); return; }
    cnt.textContent = 0; let n = 0; const t0 = performance.now() + 500;
    const step = now => {
      const want = Math.max(0, Math.min(pick.length, Math.floor((now - t0) / 16)));
      while (n < want) pick[n++].classList.add('lit');
      cnt.textContent = n; gonUpd();
      if (n < pick.length) W.raf = requestAnimationFrame(step); else { target.classList.add('blink'); W.t = setTimeout(finish, 1500); }
    };
    W.raf = requestAnimationFrame(step);
  }

  // 대본
  function renderNotes() {
    if (notesEl.hidden || cur < 0) return;
    const sl = slides[cur], main = cur < MAIN, qa = qaText(sl);
    const label = main ? `${cur + 1}. ${sl.dataset.name}` : cur === MAIN ? '질문이 나오면' : `부록 ${cur - MAIN}. ${sl.dataset.name}`;
    const tm = main ? `약 ${sl.dataset.time}초${sl.dataset.demo ? ` + 시연 ${sl.dataset.demo / 60}분` : ''}` : '질의응답';
    const nx = cur < MAIN - 1 ? '다음 — ' + slides[cur + 1].dataset.name : main ? '다음 — 질문 목록' : 'Q — 질문 목록으로';
    $('.nh', notesEl).innerHTML = `<span>${label}</span><span class="tm">${tm}</span>${main ? `<span class="clk">여기까지 ${mmss(endAt[cur])} / 8:00</span>` : ''}<span class="nx">${nx}</span><button type="button" data-close>닫기</button>`;
    $('.nb', notesEl).innerHTML = (qa ? `<p class="qa-a"><b>15초 답</b>${qa}</p>` : '') + noteHTML(sl);
  }
  function toggleNotes(on) {
    notesEl.hidden = typeof on === 'boolean' ? !on : !notesEl.hidden;
    $('#notesBtn').setAttribute('aria-pressed', String(!notesEl.hidden)); renderNotes(); fit();
  }
  function toggleAll(on) {
    allEl.hidden = !on; if (!on) return;
    const from = i => endAt[i] - (+slides[i].dataset.time || 0) - (+slides[i].dataset.demo || 0);
    $('.sheet', allEl).innerHTML = `<button class="close" type="button" data-close>닫기</button><h2>발표 대본</h2>
<p class="meta">본편 ${MAIN}장 — 슬라이드 약 ${mmss(talk)} + 시연 ${mmss(demo)} = ${mmss(talk + demo)} (8분 안) · 질의응답 2분은 부록 ${apx.length}장으로<br>단축키 — → 다음 · ← 이전 · N 이 장의 대본 · Q 질문 목록 · M 음악 · F 전체 화면 · S 전체 대본</p>`
      + slides.slice(0, MAIN).map((s, i) => `<div class="row"><h3>${i + 1}. ${s.dataset.name}<small>${mmss(from(i))} – ${mmss(endAt[i])}${s.dataset.demo ? ` · 시연 ${s.dataset.demo / 60}분 포함` : ''}</small></h3>${noteHTML(s)}</div>`).join('')
      + `<h2 class="qa-h">예상 질문 — 15초 안쪽으로 답하고, 필요하면 그 장을 띄웁니다</h2>`
      + apx.map((s, i) => `<div class="row"><h3>Q${i + 1}. ${s.dataset.q}<small>부록 ${i + 1} · ${s.dataset.name}</small></h3><p>${qaText(s)}</p></div>`).join('');
    $('.close', allEl).focus();
  }
  notesEl.addEventListener('click', e => { if (e.target.closest('[data-close]')) toggleNotes(false); });
  allEl.addEventListener('click', e => { if (e.target === allEl || e.target.closest('[data-close]')) toggleAll(false); });

  // 음악 · 전체 화면
  function toggleMusic() {
    const b = $('#musicBtn'); b.classList.remove('hint');
    if (Music.playing) Music.stop(); else if (!Music.start()) { b.textContent = '♪ 이 브라우저에선 음악을 못 틀어요'; return; }
    b.setAttribute('aria-pressed', String(Music.playing)); b.textContent = Music.playing ? '♪ 음악 끄기' : '♪ 음악 켜기'; $('#nowPlaying').hidden = !Music.playing;
  }
  function toggleFS() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { /* 전체 화면을 못 쓰는 곳도 있다 */ }
  }
  // 시연 탭으로 넘어가면 음악을 쉬고, 돌아오면 다시 튼다 (시연 소리와 겹치지 않게)
  let resume = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (Music.playing) { resume = true; Music.stop(); } }
    else if (resume) { resume = false; Music.start(); }
  });
  $('#musicBtn').addEventListener('click', toggleMusic);
  $('#notesBtn').addEventListener('click', () => toggleNotes());
  $('#allBtn').addEventListener('click', () => toggleAll(true));
  $('#fsBtn').addEventListener('click', toggleFS);
  $('#prevBtn').addEventListener('click', () => go(cur - 1));
  $('#nextBtn').addEventListener('click', () => go(cur + 1));

  // 키 · 클릭 · 밀기
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if (!allEl.hidden) { if (k === 'Escape' || k === 's' || k === 'S' || k === 'ㄴ') { e.preventDefault(); toggleAll(false); } return; }
    const onControl = e.target && e.target.closest && e.target.closest('a,button,li[data-go]');
    if (k === 'ArrowRight' || k === 'PageDown' || ((k === ' ' || k === 'Enter') && !onControl)) { e.preventDefault(); go(cur + 1); }
    else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace') { e.preventDefault(); go(cur - 1); }
    else if (k === 'Home') go(0);
    else if (k === 'End') go(MAIN - 1);
    else if (k === 'q' || k === 'Q' || k === 'ㅂ') go(MAIN);
    else if (k === 'n' || k === 'N' || k === 'ㅜ') toggleNotes();
    else if (k === 'm' || k === 'M' || k === 'ㅡ') toggleMusic();
    else if (k === 'f' || k === 'F' || k === 'ㄹ') toggleFS();
    else if (k === 's' || k === 'S' || k === 'ㄴ') toggleAll(true);
    else if (k === 'Escape' && !notesEl.hidden) toggleNotes(false);
  });
  stage.addEventListener('click', e => {
    if (e.target.closest('[data-q-back]')) { go(MAIN); return; }
    if (e.target.closest('a,button,li[data-go]') || performance.now() - (W.swipe || 0) < 500) return;
    go(cur + 1);
  });
  let tx = null;
  stage.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 50) { W.swipe = performance.now(); go(cur + (dx < 0 ? 1 : -1)); }
  }, { passive: true });

  // 가만히 있으면 도구를 숨긴다 (음악 켜기 안내는 누를 때까지 둔다)
  let idleT;
  const wake = () => {
    hud.classList.remove('idle'); nav.classList.remove('idle'); clearTimeout(idleT);
    idleT = setTimeout(() => { if ($('#musicBtn').classList.contains('hint')) return; hud.classList.add('idle'); nav.classList.add('idle'); }, 2600);
  };
  addEventListener('mousemove', wake); addEventListener('keydown', wake); addEventListener('touchstart', wake, { passive: true }); wake();

  addEventListener('resize', fit); fit();
  const m = /^#s(\d+)$/.exec(location.hash);
  go(m ? +m[1] - 1 : 0, true);
})();
