// ── 화면 · 넘기기 · 대본 ──
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const stage = $('#stage'), slides = $$('.slide'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = {};
  // 글 바로 고치기(아래 맨 끝)용: 원본에 있던 요소 — 그림 코드가 나중에 채운 것과 구별한다
  const SRC = new WeakSet($$('.slide *')), ED = { ok: false, on: false, blocks: null, q: Promise.resolve() };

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
    if (ED.on) edNotes(sl);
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
    if (e.target && e.target.isContentEditable) return;   // 글을 고치는 중엔 장을 넘기지 않는다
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
    else if (ED.ok && (k === 'e' || k === 'E' || k === 'ㄷ')) edToggle();
    else if (k === 'Escape' && !notesEl.hidden) toggleNotes(false);
  });
  // data-open(4장 관람차 줄): 더블클릭 = 그 주소를 새 탭으로. 한 번 클릭은 그대로 장 넘기기 — 두 번째 클릭이 오는지 잠깐 기다렸다가 넘긴다.
  // ?edit 화면에선 열지 않는다(더블클릭 = 글 고르기).
  const OPEN_OK = !new URLSearchParams(location.search).has('edit');
  document.body.classList.toggle('can-open', OPEN_OK);
  let openT;
  stage.addEventListener('click', e => {
    if (e.target.closest('[data-q-back]')) { go(MAIN); return; }
    if (ED.on) { if (e.target.closest('a')) e.preventDefault(); return; }   // 고치기 모드: 눌러도 장이 넘어가지 않는다
    if (e.target.closest('a,button,li[data-go]') || performance.now() - (W.swipe || 0) < 500) return;
    if (OPEN_OK && e.target.closest('[data-open]')) {
      clearTimeout(openT);
      if (e.detail < 2) openT = setTimeout(() => go(cur + 1), 320);
      return;
    }
    go(cur + 1);
  });
  stage.addEventListener('dblclick', e => {
    const el = OPEN_OK && !ED.on && e.target.closest('[data-open]');
    if (!el) return;
    clearTimeout(openT); e.preventDefault();
    // 아티팩트 안에선 window.open 이 막힐 때가 있다 — 그땐 새 탭 링크를 눌러 연다
    if (!window.open(el.dataset.open, '_blank', 'noopener')) Object.assign(document.createElement('a'), { href: el.dataset.open, target: '_blank', rel: 'noopener' }).click();
  });
  let tx = null;
  stage.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (tx == null || ED.on) return; const dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 50) { W.swipe = performance.now(); go(cur + (dx < 0 ? 1 : -1)); }
  }, { passive: true });

  // 가만히 있으면 도구를 숨긴다 (음악 켜기 안내는 누를 때까지 둔다)
  let idleT;
  const wake = () => {
    hud.classList.remove('idle'); nav.classList.remove('idle'); clearTimeout(idleT);
    idleT = setTimeout(() => { if ($('#musicBtn').classList.contains('hint')) return; hud.classList.add('idle'); nav.classList.add('idle'); }, 2600);
  };
  addEventListener('mousemove', wake); addEventListener('keydown', wake); addEventListener('touchstart', wake, { passive: true }); wake();

  // ── 글 바로 고치기 — `sh 발표/중간발표/edit.sh` 로 연 ?edit 화면에서만 켜진다 (공개본 · 파일로 연 화면엔 아무것도 안 생긴다)
  // 글 덩어리 = 자식이 글과 아래 인라인 태그뿐인 가장 바깥 요소. 그림 코드가 만드는 글(NO_EDIT)은 고치지 않는다.
  // Enter = 저장(서버가 src 원본에 쓰고 build.sh) · Shift+Enter = 줄바꿈 · Esc = 취소
  const INLINE = 'br,mark,b,strong,em,i,small,span.num', INLINE_NOTE = INLINE + ',time,span.tab';   // 대본은 시연 순서의 시각 · 탭 이름까지
  const NO_EDIT = 'svg,button,aside,script,style,.bg,[data-build],[data-mascot],.mascot,.ic,.count,.type,#er,#qgrid,.foot,[aria-hidden="true"]';
  const KEEP = ['br', 'mark', 'b', 'strong', 'em', 'i', 'small'];
  const ST = new WeakMap();   // 고칠 수 있는 요소 → { kind: slide|note|qa, slide, src(숨은 원본 쪽 요소), orig(저장된 값) }
  const inlineOK = (el, inl, src) => (!src || SRC.has(el)) && el.matches(inl) && !el.matches(NO_EDIT) && [...el.children].every(c => inlineOK(c, inl, src));
  function isBlock(el, inl, src) {
    if ((src && !SRC.has(el)) || !el.textContent.trim()) return false;
    let direct = false;
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { if (n.data.trim()) direct = true; }
      else if (n.nodeType !== 1 || !inlineOK(n, inl, src)) return false;
    }
    return direct || el.children.length < 2;   // 글 없이 인라인만 둘 이상(.from 의 em · b)이면 각각을 덩어리로
  }
  function blocksIn(root, inl, src) {
    const out = [];
    (function walk(el) { for (const c of el.children) if (!c.matches(NO_EDIT)) { if (isBlock(c, inl, src)) out.push(c); else walk(c); } })(root);
    return out;
  }
  // 저장 전 정리: 위 인라인 태그만 남기고(속성은 span 의 num · tab 만), 나머지 태그는 벗기고 글만
  function clean(html, note) {
    const t = document.createElement('template'), out = document.createElement('div');
    t.innerHTML = html;
    (function copy(from, to) {
      for (const n of from.childNodes) {
        if (n.nodeType === 3) { to.append(n.data.replace(/ /g, ' ')); continue; }
        if (n.nodeType !== 1) continue;
        const tag = n.localName, cls = tag === 'span' && (n.classList.contains('num') ? 'num' : note && n.classList.contains('tab') ? 'tab' : '');
        if (tag === 'br') to.append(document.createElement('br'));
        else if (KEEP.includes(tag) || cls || (note && tag === 'time')) {
          const e = document.createElement(tag); if (cls) e.className = cls; copy(n, e);
          if (e.textContent) to.append(e); else to.append(...e.childNodes);
        } else {
          if (/^(div|p|li)$/.test(tag) && to.childNodes.length) to.append(document.createElement('br'));   // 줄을 나눈 흔적은 <br> 로
          copy(n, to);
        }
      }
    })(t.content, out);
    while (out.lastChild && out.lastChild.nodeName === 'BR') out.lastChild.remove();
    return out.innerHTML;
  }
  // 장(과 그 글이 든 카드) 밖으로 삐져나온 정도 — 고치기 전보다 커지면 '넘쳐요'
  function spill(el, sl) {
    const e = el.getBoundingClientRect(), out = o => Math.max(0, o.left - e.left, e.right - o.right, o.top - e.top, e.bottom - o.bottom);
    let top = el; while (top.parentElement && top.parentElement !== sl) top = top.parentElement;
    return Math.max(out(sl.getBoundingClientRect()), top === el ? 0 : out(top.getBoundingClientRect()));
  }
  let toastT;
  function toast(msg, tone, ms) {
    let t = $('#edToast');
    if (!t) { t = document.createElement('div'); t.id = 'edToast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    t.textContent = msg; t.className = tone || ''; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || (tone === 'bad' ? 8000 : 3500));
  }
  const arm = el => { el.contentEditable = 'true'; el.spellcheck = false; el.dataset.ed = ST.get(el).kind; };
  const disarm = el => { el.removeAttribute('contenteditable'); el.removeAttribute('spellcheck'); el.removeAttribute('data-ed'); };
  function commit(el) {
    const st = ST.get(el), after = clean(el.innerHTML, st.kind === 'note');
    if (el.innerHTML !== after) el.innerHTML = after;
    ED.q = ED.q.then(async () => {
      if (after === st.orig) { el.classList.remove('ed-fail'); return; }
      if (!after.replace(/<br>/g, '').trim()) { el.innerHTML = st.orig; el.classList.remove('ed-fail'); toast('빈 글은 저장하지 않아요 — 원래대로 돌렸어요', 'bad'); return; }
      toast('저장하는 중…', '', 20000);
      let r;
      try {
        const res = await fetch('/__edit/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: st.slide.id, kind: st.kind, before: st.orig, after }) });
        r = await res.json();
      } catch (err) { r = { ok: false, reason: '고치기 서버가 꺼져 있어요 — edit.sh 를 다시 켜 주세요' }; }
      if (!r.ok) {
        el.classList.add('ed-fail');
        toast(/^(not-found|many)$/.test(r.code) ? `이 글은 여기서 못 고쳐요 — Claude에게 부탁해 주세요 (${r.reason})` : `저장 못 했어요 — ${r.reason}`, 'bad');
        return;
      }
      st.orig = after; if (st.src !== el) st.src.innerHTML = after;   // 대본 · 15초 답은 숨은 aside 에도 넣어 다시 그려도 남게
      el.classList.remove('ed-fail');
      const over = st.kind === 'slide' && spill(el, st.slide) > (st.base || 0) + 2;
      toast(over ? '저장했어요 · 글이 길어서 넘쳐요' : '저장했어요', over ? 'warn' : 'ok');
    });
  }
  // 대본 칸: 숨은 aside 의 글 덩어리와 차례대로 짝지어 고칠 수 있게 (15초 답은 태그째 다시 그린다)
  function edNotes(sl) {
    const nb = $('.nb', notesEl), qa = $('aside.qa', sl), note = $('aside.note', sl);
    const link = (v, src, kind) => { ST.set(v, { kind, slide: sl, src, orig: src.innerHTML }); arm(v); };
    if (qa) {
      const src = blocksIn(qa, INLINE), p = $('.qa-a', nb);
      p.innerHTML = '<b>15초 답</b>' + src.map(b => `<span>${b.innerHTML}</span>`).join(' ');
      $$(':scope > span', p).forEach((v, i) => link(v, src[i], 'qa'));
    }
    if (note) {
      const src = blocksIn(note, INLINE_NOTE), view = blocksIn(nb, INLINE_NOTE).filter(v => !v.closest('.qa-a'));
      if (view.length === src.length) view.forEach((v, i) => { if (v.innerHTML === src[i].innerHTML) link(v, src[i], 'note'); });
    }
  }
  function edToggle(on) {
    on = typeof on === 'boolean' ? on : !ED.on;
    const a = document.activeElement; if (a && a.isContentEditable) a.blur();
    if (!ED.blocks) ED.blocks = slides.flatMap(sl => blocksIn(sl, INLINE, true).map(el => { ST.set(el, { kind: 'slide', slide: sl, src: el, orig: el.innerHTML }); return el; }));
    ED.on = on; document.body.classList.toggle('editing', on);
    ED.blocks.forEach(el => (on ? arm : disarm)(el));
    if (!on) $$('[data-ed]', notesEl).forEach(disarm);   // 닫혀 있는 대본 칸에 남은 것까지
    $('#editBtn').setAttribute('aria-pressed', String(on));
    renderNotes();
    toast(on ? '고치기 모드 — 글을 눌러 고치고 Enter 저장 · Shift+Enter 줄바꿈 · Esc 취소 · E 끄기' : '고치기 모드를 껐어요', 'ok');
  }
  function edReady() {
    ED.ok = true;
    hud.insertAdjacentHTML('afterbegin', '<button type="button" id="editBtn" aria-pressed="false" title="E 키">✎ 글 고치기</button>');
    $('#editBtn').addEventListener('click', () => edToggle());
    const host = n => { const t = n && (n.nodeType === 1 ? n : n.parentElement); const h = t && t.closest('[contenteditable="true"]'); return ED.on && h && ST.has(h) ? h : null; };
    document.addEventListener('keydown', e => {   // document 에서 먼저 받아 장 넘기기(window)까지 가지 않게
      const el = host(e.target); if (!el || e.isComposing || e.keyCode === 229) return;   // 한글 조합 중의 Enter 는 글자 확정
      const st = ST.get(el);
      if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); document.execCommand('insertLineBreak'); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); el.blur(); }
      else if (e.key === 'Escape') {   // 취소: 고치기 전으로 (저장 못 한 글이면 저장된 원래 글로)
        e.preventDefault(); e.stopPropagation(); st.cancel = true;
        el.innerHTML = el.classList.contains('ed-fail') ? st.orig : st.start; el.classList.remove('ed-fail'); el.blur();
      }
    });
    document.addEventListener('focusin', e => {
      const el = host(e.target); if (!el || el !== e.target) return; const st = ST.get(el);
      st.start = el.innerHTML; st.cancel = false; st.base = st.kind === 'slide' ? spill(el, st.slide) : 0;
    });
    document.addEventListener('focusout', e => {
      const st = ST.get(e.target); if (!st || !e.target.isContentEditable) return;
      if (st.cancel) { st.cancel = false; return; }
      commit(e.target);
    });
    document.addEventListener('paste', e => {   // 붙여넣기는 글자만
      if (!host(e.target)) return; e.preventDefault();
      document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s*\n\s*/g, ' '));
    });
    document.addEventListener('drop', e => { if (host(e.target)) e.preventDefault(); });
  }
  if (/^https?:$/.test(location.protocol) && new URLSearchParams(location.search).has('edit')) {
    const ac = new AbortController(); setTimeout(() => ac.abort(), 3000);
    fetch('/__edit/ping', { cache: 'no-store', signal: ac.signal })
      .then(r => r.ok ? r.json() : null).then(j => { if (j && j.app === 'midterm-edit') edReady(); }).catch(() => {});
  }

  addEventListener('resize', fit); fit();
  const m = /^#s(\d+)$/.exec(location.hash);
  go(m ? +m[1] - 1 : 0, true);
})();
