/* raid-net.js — 월드 보스 토벌 '진짜 파티' (기획/28 D · 영균 12/4 "파티는 진짜 사람도 되게, 기본은 봇").
   방 규칙은 server/party.mjs. 여기는 화면 쪽: 서버에 붙기 · 파티 방(만들기 · 코드로 들어가기 · 빠른 매칭) · 토벌 중계 어댑터 · 작은 방 화면.

   파티장 중계(host-relay):
     파티장 화면 = 토벌 규칙(raid-core)의 주인. 자기 판을 돌리고, 친구 명령(raid:order)을 R.order(st, 자리, 명령)로 넣고,
                   1초에 15번 짧은 상태(raid:snap)를 보낸다. 빈자리 · 나간 친구 자리는 그 판의 봇.
     친구 화면   = 판을 돌리지 않는다. 받은 상태를 '거울 판'(같은 모양의 st)에 덮어 그리고(0.1초 늦게 사이를 메워 부드럽게),
                   내 명령은 파티장에게 보낸다. 거울 판에서 나 = 0번 자리(그리는 쪽 raid-3d 는 늘 0번을 '나'로 본다) — 자리 번호를 바꿔 낀다.
   raid-3d 는 거의 그대로: DL.Raid.mount(box, { …, net }) 이면 규칙 R 을 net.core(R) 로 감싼 것을 쓴다(파티장 = 진짜 규칙 + 보내기,
   친구 = 거울 판). net 이 없으면(혼자 · 봇 파티) 지금과 똑같다.

   DL.RaidNet = {
     connect() → Promise<{ ok, me }>   서버에 붙기 (앱의 net.js 가 이미 붙었으면 그 소켓)
     create(open?) · join(code) · quick() · leave() · start() · finish() · setOpen(open) → Promise<서버 답>
     state = { party, me, seat } · seats() · isLeader() · on(ev, fn) → off   ev = update · start · ended · left · offline
     profile(fn)             파티에 보낼 내 정보 { level, skills } (기본 = DL.Raid.DEMO.player)
     adapter(startMsg, hooks) → net   DL.Raid.mount 의 opts.net
     play(box, startMsg, mountOpts) → { game(), net(), destroy() }   파티 판 하나 띄우기(다시 도전 = 파티장이 다시 시작하면 모두 새 판)
     lobby(el, opts) → { destroy, refresh, enter() }   방 화면 두 가지:
       opts.me 없음 = 혼자 선 방 화면(raid.html?net=1) — el 을 통째로 그린다. opts = { title, onStart(startMsg), onSolo() }
       opts.me 있음 = 앱 파티 찾기(raid-flow.js stepParty) — el(네 칸)은 앱이 그리고, 아래에 '친구랑 하기' 줄만 붙인다.
         opts = { me:{ name, color, level, skills }, bots:[{ name, color, level }], boss,
                  onParty(list), onReady(list), onWait?(글), onStart?(startMsg) }   list = 나 빼고 셋(자리 순서, 사람은 bot:false · 빈자리는 봇)
         기본은 봇: 서버가 없거나 · 파티에 안 들었으면 봇 셋으로 바로 onReady. 파티장 = onReady(사람 + 봇) · 친구 = onWait(파티장 기다림).
         enter() — 앱의 '입장!' 단추: 진짜 파티의 파티장이면 시작을 보내고 true(모두 onStart 로 들어감) · 아니면 false(앱이 봇 파티로 들어감)
   }
   사건(서버 → 화면): party:update(방) · party:start({ code, run, seed, leader, roster }) · party:ended({ why:'host-left' }) · raid:left({ seat, run })
                      raid:order({ run, seat, o }) → 파티장 · raid:snap(상태) → 친구
   보내는 것(화면 → 서버): party:create · join · quick · open · leave · start · finish(답 있음) · raid:order · raid:snap(답 없음, 따로 센 한도 1초 40) */
(function () {
  'use strict';
  var DL = (globalThis.DL = globalThis.DL || {});
  var HZ = 15, SNAP_DT = 1 / HZ;
  var DELAY = 0.1;           // 친구 · 롤롤이 · 정령을 이만큼 늦게 그린다(받은 두 상태 사이를 메움) — 1초 15번이면 한 칸 반
  var DELAY_ME = 0.05;       // 나는 덜 늦게 (내 명령의 반응이 빨리 보이게)
  var PEND = 0.6;            // 보낸 스킬 · 구르기는 이 동안 파티장 답이 늦어도 쿨타임을 0 으로 되돌리지 않는다(같은 명령을 두 번 안 보내게)
  var NAMES = ['지안', '민서', '하준', '서윤', '도윤', '예린', '지호', '유나', '시우', '하린'];
  var COSMETIC = { cast: 1, hit: 1, hurt: 1, say: 1, dodge: 1, pattern: 1, minionHit: 1, minionBite: 1, burn: 1 };   // 많이 밀렸을 때 건너뛰는 그림용 사건

  var RN = DL.RaidNet = { state: { party: null, me: null, seat: -1, online: false } };
  var subs = [];
  RN.on = function (ev, fn) { var o = { ev: ev, fn: fn }; subs.push(o); return function () { var i = subs.indexOf(o); if (i >= 0) subs.splice(i, 1); }; };
  function fire(ev, p) { subs.slice().forEach(function (o) { if (o.ev === ev) { try { o.fn(p); } catch (e) { console.error('[RaidNet] ' + ev, e); } } }); }

  function q(k) { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } }
  function store(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { /* 개인정보 보호 창 */ } return v; }
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
  function r2(v) { return Math.round(v * 100) / 100; }
  // 상태 묶음의 쿨타임 다섯 칸 차례: raid-core cdKeys(물총 + 가진 스킬)를 다섯 칸에 맞춘다(모자라면 빈 칸, 넘치면 앞 다섯 — 단축키 칸이 넷이라 넘치지 않는다)
  function cdOrder(p) { var k = (DL.RaidCore && DL.RaidCore.cdKeys ? DL.RaidCore.cdKeys(p) : ['basic']).slice(0, 5); while (k.length < 5) k.push(null); return k; }
  function rnum(v) { return typeof v === 'number' ? r2(v) : Array.isArray(v) ? v.map(rnum) : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function lerpAng(a, b, k) { var d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * k; }
  function now() { if (DL.RaidNet && DL.RaidNet._clock) return DL.RaidNet._clock(); return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000; }   // _clock = 시험용 시계

  /* ───────── 서버에 붙기 ───────── */
  var sock = null, conn = null;
  var profileFn = function () { var p = DL.Raid && DL.Raid.DEMO && DL.Raid.DEMO.player; return p ? { level: p.level, skills: p.skills } : { level: 1, skills: {} }; };
  RN.profile = function (fn) { if (typeof fn === 'function') profileFn = fn; return profileFn(); };
  function bind(s) {
    sock = RN.sock = s;
    s.on('party:update', function (p) {
      var me = RN.state.me;
      RN.state.party = p; RN.state.seat = p && me ? p.seats.map(function (x) { return x && x.id; }).indexOf(me.id) : -1;
      if (RN.state.seat < 0) RN.state.party = null;   // 내가 없는 방 소식(나간 뒤 늦게 온 것)은 버린다
      fire('update', RN.state.party);
    });
    s.on('party:start', function (m) { fire('start', m); });
    s.on('party:ended', function (m) { RN.state.party = null; RN.state.seat = -1; fire('ended', m); fire('update', null); });
    s.on('raid:left', function (m) { fire('left', m); });
    s.on('disconnect', function () { RN.state.online = false; RN.state.party = null; RN.state.seat = -1; fire('offline', {}); fire('update', null); });
  }
  function ownSocket() {
    return loadScript('/socket.io/socket.io.js').then(function () {
      return new Promise(function (res) {
        var token = store('dl-token') || store('dl-token', 'k' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36));
        var name = q('name') || store('dl-name') || store('dl-name', NAMES[Math.floor(Math.random() * NAMES.length)]);
        if (q('name')) store('dl-name', q('name'));
        var s = window.io({ transports: ['websocket', 'polling'] }), done = false;
        bind(s);
        s.on('connect', function () {
          s.emit('hello', { token: token, name: name, color: q('color') ? '#' + q('color') : undefined }, function (r) {
            if (!r || !r.ok) { if (!done) { done = true; res({ ok: false }); } return; }
            store('dl-token', r.token);
            RN.state.me = r.me; RN.state.online = true;
            if (!done) { done = true; res({ ok: true, me: r.me }); }
          });
        });
        setTimeout(function () { if (!done) { done = true; res({ ok: false }); } }, 6000);
      });
    }).catch(function () { return { ok: false }; });
  }
  // 우리 서버로 열렸을 때만 (file:// 시안 · 다른 곳에 올린 한 파일은 혼자 = 봇 파티)
  function reachable() { return typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && q('online') !== '0'; }
  RN.connect = function () {
    if (conn) return conn;
    if (!reachable()) return (conn = Promise.resolve({ ok: false }));
    var viaApp = DL.Net && DL.Net.ready ? DL.Net.ready.then(function (ok) { return ok && DL.Net.sock && DL.Net.me ? DL.Net : null; }) : Promise.resolve(null);
    conn = viaApp.then(function (N) {
      if (!N) return ownSocket();
      bind(N.sock); RN.state.me = N.me; RN.state.online = true;
      // 앱 소켓이 끊겼다 다시 붙으면(net.js 가 다시 hello) 파티 쪽도 다시 온라인 — 전엔 처음 한 번만 켜서 다시 붙어도 '서버에 안 붙었어요'였다 (#9)
      if (DL.on) DL.on('net:online', function (m) { RN.state.me = (m && m.me) || DL.Net.me; RN.state.online = true; fire('update', RN.state.party); });
      return { ok: true, me: N.me };
    });
    return conn;
  };
  function call(ev, payload) {
    return new Promise(function (res) {
      if (!sock || !RN.state.online) { res({ ok: false, why: 'offline' }); return; }
      var done = false, t = setTimeout(function () { if (!done) { done = true; res({ ok: false, why: 'timeout' }); } }, 8000);
      sock.emit(ev, payload || {}, function (r) { if (done) return; done = true; clearTimeout(t); res(r || { ok: true }); });
    });
  }
  function took(r) { if (r && r.ok && r.party) { RN.state.party = r.party; RN.state.seat = r.seat; lastProfile = JSON.stringify(profileFn()); fire('update', r.party); } return r; }
  RN.create = function (open) { return call('party:create', { open: !!open, profile: profileFn() }).then(took); };
  RN.join = function (code) { return call('party:join', { code: String(code || '').trim().toUpperCase(), profile: profileFn() }).then(took); };
  RN.quick = function () { return call('party:quick', { profile: profileFn() }).then(took); };
  RN.setOpen = function (open) { return call('party:open', { open: !!open }); };
  // 파티 찾기 화면에 있나 — 서버는 시작할 때 이 사람들만 사람 자리로 넣는다(화면 밖 친구 자리는 그 판만 봇, #10)
  // 준비할 때 지금 프로필(레벨 · 스킬)도 — 같은 파티로 다시 할 때 처음 들어올 때 값이 남지 않게 (G #7). 바뀐 게 없으면 보내지 않는다
  var lastProfile = '';
  RN.setReady = function (on) {
    var p = RN.state.party, me = RN.state.me, x = p && me && p.seats.filter(function (q) { return q && q.id === me.id; })[0];
    var prof = on ? profileFn() : null, pj = prof ? JSON.stringify(prof) : '';
    if (!x || (!!x.ready === !!on && (!on || pj === lastProfile))) return Promise.resolve({ ok: true });
    x.ready = !!on; if (on) lastProfile = pj;
    return call('party:ready', on ? { on: true, profile: prof } : { on: false });
  };
  RN.leave = function () { return call('party:leave', {}).then(function (r) { RN.state.party = null; RN.state.seat = -1; fire('update', null); return r; }); };
  RN.start = function (bots) { return call('party:start', { bots: bots || defaultBots(), profile: profileFn() }); };   // 파티장 지금 프로필도 (G #7)
  RN.finish = function () { return call('party:finish', {}); };
  RN.seats = function () { return RN.state.party ? RN.state.party.seats.slice() : []; };
  RN.isLeader = function () { return !!(RN.state.party && RN.state.me && RN.state.party.leader === RN.state.me.id); };
  // 빈자리 봇: 시연 기본 친구들(DL.Raid.DEMO.party) — 파티에 같은 이름의 진짜 친구가 있으면 그 봇은 건너뛴다
  var SPARE = [{ name: '서윤', color: '#ffb547', level: 8 }, { name: '예린', color: '#b48cff', level: 7 }, { name: '시우', color: '#4fc3c8', level: 10 }];
  function defaultBots() {
    var taken = RN.seats().filter(Boolean).map(function (x) { return x.name; });
    return ((DL.Raid && DL.Raid.DEMO && DL.Raid.DEMO.party) || []).concat(SPARE)
      .filter(function (b) { return taken.indexOf(b.name) < 0; })
      .map(function (b) { return { name: b.name, color: b.color, level: b.level }; });
  }

  /* ───────── 토벌 어댑터: DL.Raid.mount(box, { net }) ─────────
     startMsg.roster = 자리 순서(0 = 파티장) [{ id?, name, color, level, skills?, bot }] — 모든 화면이 같은 것을 받는다. */
  function profileOfSeat(r) {
    var o = { name: r.name, color: r.color, level: r.level };
    if (!r.bot) { o.skills = r.skills; o.human = true; }
    return o;
  }
  RN.adapter = function (msg, hooks) {
    hooks = hooks || {};
    var meId = RN.state.me && RN.state.me.id;
    var seat = -1;
    msg.roster.forEach(function (r, i) { if (r.id && r.id === meId) seat = i; });
    if (seat < 0) seat = 0;
    var role = seat === 0 ? 'host' : 'member';
    var offs = [], keep = [];   // offs = 판(core) 하나가 거는 듣개 · keep = 어댑터가 사는 동안 듣개
    function listen(ev, fn, list) { if (!sock) return; sock.on(ev, fn); (list || offs).push(function () { sock.off(ev, fn); }); }
    function detach() { offs.forEach(function (f) { f(); }); offs.length = 0; }
    var stats = { snaps: 0, bytes: 0, orders: 0, maxBytes: 0, events: 0 };
    var net = {
      role: role, seat: seat, run: msg.run, roster: msg.roster, stats: stats,
      core: function (R) { detach(); return role === 'host' ? hostCore(R) : memberCore(R); },
      again: function () { if (role !== 'host') return; RN.finish().then(function () { return RN.start(msg.roster.filter(function (r) { return r.bot; }).map(function (r) { return { name: r.name, color: r.color, level: r.level }; })); }); },
      destroy: function () { detach(); keep.forEach(function (f) { f(); }); keep.length = 0; },
      state: null
    };
    // 친구가 나감 → 파티장: 그 자리를 봇으로 · 친구들: 거울 판 자리에 봇 표시
    function leftName(s) { var r = msg.roster[s]; return r ? r.name : '친구'; }
    // 판이 끝나는 둘: 파티장이 나감(party:ended) · 내 연결이 끊김(disconnect). 둘 다 판을 멈추고(명령도 안 보냄) 돌아가기 덮개 (#8)
    function stopRun(m) {
      var st = net.state;
      if (!st || st.phase === 'over' || st.phase === 'won' || st.phase === 'timeup') return;
      st.phase = 'over'; detach();
      if (hooks.onEnded) hooks.onEnded(m);
    }
    listen('party:ended', stopRun, keep);
    listen('disconnect', function () { stopRun({ why: 'offline' }); }, keep);

    /* 파티장: 진짜 규칙 + 친구 명령 넣기 + 상태 보내기 */
    function hostCore(R) {
      var W = Object.create(R), st = null, out = [], lastSend = -1, seq = 0;
      W.create = function (o) {
        var opts = Object.assign({}, o, {
          seed: msg.seed, realParty: true,   // 문제 은행 = 처음 은행(친구 화면과 같은 번호 → 같은 글 · 정답, ops.js quizBank)
          player: Object.assign({}, o.player || {}, { name: msg.roster[0].name, color: msg.roster[0].color, level: msg.roster[0].level, skills: msg.roster[0].skills || (o.player && o.player.skills) }),
          party: msg.roster.slice(1).map(profileOfSeat)
        });
        st = net.state = R.create(opts);
        listen('raid:order', function (m) {
          if (!m || m.run !== msg.run || !st) return;
          var p = st.players[m.seat];
          if (!p || !p.human || !m.o) return;
          stats.orders += 1;
          W.order(st, m.seat, m.o);
        });
        listen('raid:left', function (m) {
          if (!m || m.run !== msg.run || !st) return;
          R.toBot(st, m.seat);
          out.push({ type: 'left', who: m.seat });
          if (hooks.onLeft) hooks.onLeft(leftName(m.seat));
        });
        return st;
      };
      function send(force) {
        var t = now();
        if (!force && lastSend >= 0 && t - lastSend < SNAP_DT - 0.004) return;
        lastSend = t;
        if (out.length > 150) out = out.filter(function (e) { return !COSMETIC[e.type]; }).slice(-150);   // 서버 한도(160) 안으로: 그림용 사건부터 버림
        var s = encode(st, out);
        out = [];
        var json = JSON.stringify(s);
        stats.snaps += 1; stats.bytes += json.length; stats.maxBytes = Math.max(stats.maxBytes, json.length); stats.events += s.e.length;
        if (sock) sock.emit('raid:snap', s);
      }
      function encode(st, evs) {
        var b = st.boss;
        seq += 1;
        return {
          r: msg.run, n: seq, t: Math.round(st.t * 1000) / 1000, ph: st.phase,
          b: [r2(b.x), r2(b.z), r2(b.face), Math.round(b.hp), b.hpMax, b.phase, b.enraged ? 1 : 0, r2(b.dizzyT), r2(b.stagger), b.weak ? 1 : 0, b.move ? 1 : 0, b.target],
          p: st.players.map(function (p) {
            var c = p.cds, ck = cdOrder(p);   // 쿨타임 다섯 칸 = 물총 + 들고 온 스킬(단축키 넷) — 계열 스킬도 같은 자리(서버 상태 묶음 길이 22 그대로)
            return [r2(p.x), r2(p.z), r2(p.face), Math.round(p.hp), p.hpMax, p.down ? 1 : 0, r2(p.invulnT), r2(p.downT), Math.round(p.damage),
              p.dodge ? r2(p.dodge.t) : -1, p.dodge ? r2(p.dodge.dur) : 0, p.dash ? 1 : 0, p.revive ? p.revive.of : -1, p.revive ? r2(p.revive.t) : 0, p.bot ? 1 : 0,
              r2(c[ck[0]] || 0), r2(c[ck[1]] || 0), r2(c[ck[2]] || 0), r2(c[ck[3]] || 0), r2(c[ck[4]] || 0), r2(p.dodgeCd), r2(p.lock)];
          }),
          m: st.minions.map(function (m) { return [m.uid, r2(m.x), r2(m.z), m.target, Math.round(m.hp), Math.round(m.hpMax)]; }),
          te: st.teles.map(function (t) { return t.id; }),
          qz: qzOf(st),
          e: evs
        };
      }
      function grab(st) { st.events.forEach(function (e) { out.push(wire(e)); }); }
      W.force = function (st2, what, k) { return R.force(st2, what, k); };   // 시험 · 발표 도구: 다음 걸음에 열리므로 사건은 W.step 이 보낸다
      // 걸음 밖에서 들어온 명령(내 조작 · 친구 명령)이 낸 사건(cast · dodge)도 친구들에게 — raid-3d 는 그것을 그 자리에서 그리고 비운다
      W.order = function (st2, who, cmd) {
        var n0 = st2.events.length, r = R.order(st2, who, cmd);
        for (var i = n0; i < st2.events.length; i++) out.push(wire(st2.events[i]));
        return r;
      };
      W.step = function (st2, dt) {
        R.step(st2, dt);
        grab(st2);
        send(st2.events.some(function (e) { return e.type === 'end'; }));
        return st2;
      };
      W.start = function (st2) { R.start(st2); send(true); };
      W.skip = function (st2) { var r = R.skip(st2); if (r) { grab(st2); send(true); } return r; };
      return W;
    }

    /* 친구: 거울 판 */
    function memberCore(R) {
      var W = Object.create(R), SK = DL.Skills, st = null, buf = [], rt = null, teleById = {}, pend = {}, lastMove = null;
      // 파티장 자리 h → 내 화면 자리 (나 = 0, 나머지는 순서 그대로)
      function L(h) { return h == null || h < 0 ? h : h === seat ? 0 : h < seat ? h + 1 : h; }
      var order = msg.roster.map(function (r, h) { return h; }).sort(function (a, b) { return L(a) - L(b); });   // 내 자리 k → 파티장 자리
      W.create = function (o) {
        var mine = msg.roster[seat];
        st = net.state = R.create({
          seed: msg.seed, world: o.world, realParty: true,
          player: Object.assign({}, o.player || {}, { name: mine.name, color: mine.color, level: mine.level, skills: mine.skills || (o.player && o.player.skills) }),
          party: order.slice(1).map(function (h) { return profileOfSeat(msg.roster[h]); })
        });
        // 처음 선 자리 · 바라보는 쪽은 파티장 판과 같게(자리 번호가 달라 R.create 가 다른 자리에 세운다) — 카메라가 처음부터 나를 본다
        var ref = R.create({ seed: msg.seed, world: o.world, player: profileOfSeat(msg.roster[0]), party: msg.roster.slice(1).map(profileOfSeat) });
        st.players.forEach(function (p) { var h = order[p.i], q = ref.players[h]; p.bot = !!msg.roster[h].bot; p.x = q.x; p.z = q.z; p.face = q.face; });
        listen('raid:snap', function (s) {
          if (!okSnap(s) || s.r !== msg.run) { stats.bad = (stats.bad || 0) + 1; return; }   // 모양이 틀린 묶음은 버린다(서버도 거르지만 한 번 더, #6)
          var json = stats.snaps < 400 ? JSON.stringify(s).length : 0;   // 크기는 처음 400개만 잰다(시험 · 보고용)
          stats.snaps += 1; if (json) { stats.bytes += json; stats.maxBytes = Math.max(stats.maxBytes, json); }
          stats.lastAt = now();
          buf.push({ t: s.t, s: s, done: false });
          // 오래 밀렸으면(오프닝을 길게 보는 중 등) 앞 것을 버리되, 아직 안 쓴 사건(정령 생김 · 끝 …)은 다음 묶음으로 넘긴다
          while (buf.length > 120) { var d = buf.shift(); if (!d.done) buf[0].s.e = d.s.e.concat(buf[0].s.e); }
        });
        listen('raid:left', function (m) {
          if (!m || m.run !== msg.run || !st) return;
          var p = st.players[L(m.seat)]; if (p) { p.bot = true; p.human = false; }
          if (hooks.onLeft) hooks.onLeft(leftName(m.seat));
        });
        return st;
      };
      W.start = function (st2) { if (st2.phase === 'ready') st2.phase = 'fight'; };
      W.skip = function () { return false; };   // 넘기기는 파티장만
      W.force = function () { return false; };  // 퀴즈 · 변신 열기도 파티장만
      W.toBot = function () { return false; };
      function sendOrder(o) { if (st && st.phase === 'over') return; o.r = msg.run; stats.orders += 1; if (sock) sock.emit('raid:order', o); }   // 판 번호를 붙여 보낸다(#7)
      W.order = function (st2, who, cmd) {
        if (st2.phase !== 'fight' || !cmd) return 'off';
        var me = st2.players[0], o = { type: cmd.type };
        if (cmd.x != null) o.x = r2(cmd.x); if (cmd.z != null) o.z = r2(cmd.z);
        var t = now();
        if (cmd.type === 'move') {
          if (me.down) return 'down';
          if (lastMove && lastMove.x === o.x && lastMove.z === o.z && t - lastMove.t < 0.05) return 'ok';
          lastMove = { x: o.x, z: o.z, t: t };
          sendOrder(o); return 'ok';
        }
        if (cmd.type === 'stop') { lastMove = null; sendOrder(o); return 'ok'; }
        if (me.down || me.dodge || me.dash) return 'busy';
        if (cmd.type === 'dodge') {
          if (me.dodgeCd > 0) return 'cd';
          me.dodgeCd = R.CFG.dodgeCd; pend.dodge = t + PEND; lastMove = null;
          sendOrder(o); return 'ok';
        }
        if (cmd.type === 'basic' || cmd.type === 'cast') {
          var id = cmd.type === 'basic' ? 'basic' : cmd.id, S = SK.get(id);
          if (!S) return 'none';
          if (id !== 'basic' && !(me.skills[id] > 0)) return 'locked';
          if (me.cds[id] > 0) return 'cd';
          if (id !== 'basic' && me.lock > 0) return 'busy';
          if (id !== 'basic') o.id = id;
          me.cds[id] = S.cd; pend[id] = t + PEND; if (id !== 'basic') lastMove = null;
          sendOrder(o); return 'ok';
        }
        return 'none';
      };
      // 받은 사건 → 내 화면 자리로 바꿔 끼우고, 범위(tele)는 거울 판의 같은 물건으로
      function localEvent(e) {
        var o = {}; for (var k in e) o[k] = e[k];
        if (o.type === 'say') { o.text = R.SAYS[o.s]; if (!o.text) return null; }                     // 말풍선 = 번호 → 내 표의 말 (#3)
        if (o.type === 'pattern') { var P = R.PATTERNS[o.kind]; if (!P) return null; o.name = P.name; }   // 공격 이름도 내 표에서
        if (o.who != null) o.who = L(o.who);
        if (o.by != null) o.by = L(o.by);
        if (o.hit != null) { if (!Array.isArray(o.hit)) return null; o.hit = o.hit.map(L); }   // 서버가 거르지만 한 번 더(G #5)
        if (o.good != null) { if (!Array.isArray(o.good)) return null; o.good = o.good.map(L); }   // 퀴즈 맞힌 · 쓰러진 자리도 내 화면 자리로
        if (o.bad != null) { if (!Array.isArray(o.bad)) return null; o.bad = o.bad.map(L); }
        if (o.m != null) { if (typeof o.m !== 'object') return null; o.m = Object.assign({}, o.m); o.m.target = L(o.m.target); }
        if (o.tele != null && (typeof o.tele !== 'object' || o.tele.id == null)) return null;
        if (o.who != null && !st.players[o.who]) return null;
        if (o.tele) {
          var tt = teleById[o.tele.id];
          if (!tt) { tt = teleById[o.tele.id] = Object.assign({ react: {} }, o.tele); }
          if (o.type === 'slam' || o.type === 'cancel') tt.done = true;
          o.tele = tt;
        }
        return o;
      }
      // 상태 한 묶음의 '바로 바뀌는 것'(체력 · 쓰러짐 · 쿨타임 · 단계 · 범위 목록 · 정령 목록)
      function applyDiscrete(s, t) {
        var b = st.boss, B = s.b;
        b.hp = B[3]; b.hpMax = B[4]; b.phase = B[5]; b.enraged = !!B[6]; b.dizzyT = B[7]; b.stagger = B[8]; b.weak = !!B[9]; b.move = B[10] ? {} : null; b.target = L(B[11]);
        s.p.forEach(function (P, h) {
          var p = st.players[L(h)]; if (!p) return;
          p.hp = P[3]; p.hpMax = P[4]; p.down = !!P[5]; p.invulnT = P[6]; p.downT = P[7]; p.damage = P[8];
          p.dodge = P[9] >= 0 ? { t: P[9], dur: P[10] } : null; p.dash = P[11] ? {} : null;
          p.revive = P[12] >= 0 ? { of: L(P[12]), t: P[13] } : null;
          if (!p.me) p.bot = !!P[14];
          var cd = {}; cdOrder(p).forEach(function (k, j) { if (k) cd[k] = P[15 + j]; });   // 파티장과 같은 차례(자리표 스킬로 만든 raid-core cdKeys)
          Object.keys(cd).forEach(function (k) { if (!(p.me && pend[k] > t && cd[k] < p.cds[k])) p.cds[k] = cd[k]; });
          if (!(p.me && pend.dodge > t && P[20] < p.dodgeCd)) p.dodgeCd = P[20];
          p.lock = P[21];
        });
        var seen = {};
        st.minions = s.m.map(function (M) {
          seen[M[0]] = 1;
          var m = st.minions.filter(function (x) { return x.uid === M[0]; })[0] || { uid: M[0], x: M[1], z: M[2], hitCd: 0, hitT: 0, t: 0 };
          m.target = L(M[3]); m.hp = M[4]; m.hpMax = M[5];
          m.nx = M[1]; m.nz = M[2];
          return m;
        });
        if (s.qz) applyQz(s.qz, s.t);
        st.teles = s.te.map(function (id) { return teleById[id]; }).filter(Boolean);
        Object.keys(teleById).forEach(function (id) { if (s.te.indexOf(+id) < 0) { teleById[id].done = true; delete teleById[id]; } });
        if (st.phase !== 'ready' && st.phase !== 'over') {
          if ((s.ph === 'won' || s.ph === 'timeup') && st.phase === 'fight') st.endT = s.t;
          st.phase = s.ph;
        }
      }
      // 퀴즈 · 경기장(qz): 문제 번호 · 칸 수 · 남은 초(파티장 시계) · 반지름 · 변신 · 자리마다 정답 버프 — 정답 칸(c)은 quizEnd 사건이 알려 준다
      function applyQz(Q, t) {
        st.quiz = Q[0] >= 0 ? Object.assign(st.quiz && st.quiz.q === Q[0] ? st.quiz : {}, { q: Q[0], n: Q[1], dur: Q[3], until: t + Q[2] }) : null;
        st.arenaR = Q[4];
        st.trans = Q[5] > 0 ? { until: t + Q[5] } : null;
        for (var h = 0; h < msg.roster.length && h < 4; h++) { var p = st.players[L(h)]; if (p) p.buffT = Q[6 + h]; }
      }
      // 두 상태 사이를 메워 움직이는 것(자리 · 바라보는 쪽)
      function pose(a, bq, k, rtMe) {
        a.s.p.forEach(function (P, h) {
          var p = st.players[L(h)]; if (!p) return;
          var A = P, Bp = bq ? bq.s.p[h] : P, kk = k;
          if (p.me && rtMe != null) { var w = bracket(rtMe); A = w.a.s.p[h]; Bp = w.b ? w.b.s.p[h] : A; kk = w.k; }
          p.x = lerp(A[0], Bp[0], kk); p.z = lerp(A[1], Bp[1], kk); p.face = lerpAng(A[2], Bp[2], kk);
        });
        var A2 = a.s.b, B2 = bq ? bq.s.b : A2;
        st.boss.x = lerp(A2[0], B2[0], k); st.boss.z = lerp(A2[1], B2[1], k); st.boss.face = lerpAng(A2[2], B2[2], k);
        var from = {}, to = {};
        a.s.m.forEach(function (M) { from[M[0]] = M; });
        (bq ? bq.s.m : a.s.m).forEach(function (M) { to[M[0]] = M; });
        st.minions.forEach(function (m) {
          var F = from[m.uid] || to[m.uid], T = to[m.uid] || F;
          if (F) { m.x = lerp(F[1], T[1], k); m.z = lerp(F[2], T[2], k); }
        });
      }
      function bracket(t) {
        var a = buf[0], b = null;
        for (var i = 0; i < buf.length; i++) { if (buf[i].t <= t) a = buf[i]; else { b = buf[i]; break; } }
        var k = b && b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0;
        if (a.t > t) k = 0;
        return { a: a, b: b, k: k };
      }
      W.step = function (st2, dt) {
        st2.events = [];
        if (!buf.length || st2.phase === 'over') return st2;
        var newest = buf[buf.length - 1], target = newest.t - DELAY;
        if (rt == null) rt = target;
        rt += dt;
        if (target - rt > 0.3) rt = target;                                   // 많이 밀렸으면 따라잡는다
        else if (rt > target) rt -= Math.min(rt - target, dt * 0.25);         // 앞서 가면 살짝 늦춘다
        if (rt > newest.t) rt = newest.t;
        // 차례가 된 상태 묶음: 바로 바뀌는 것 + 사건 (많이 밀렸으면 그림용 사건은 건너뜀)
        var t = now();
        for (var i = 0; i < buf.length; i++) {
          var x = buf[i];
          if (x.done) continue;
          if (x.t > rt + SNAP_DT) break;
          x.done = true;
          var late = rt - x.t > 0.5;
          x.s.e.forEach(function (e) {
            if (late && COSMETIC[e.type]) return;
            if (e.type === 'left') return;
            var le = localEvent(e);
            if (!le) return;
            if (le.type === 'cast' && le.who === 0) { var me = st2.players[0]; me.skillUse[le.id] = (me.skillUse[le.id] || 0) + 1; }
            st2.events.push(le);
          });
          applyDiscrete(x.s, t);
        }
        var w = bracket(rt);
        pose(w.a, w.b, w.k, Math.min(newest.t, rt + (DELAY - DELAY_ME)));
        st2.t = Math.max(st2.t, rt);
        // 받은 사이엔 시계로 흘러가는 것(구르기 · 쓰러짐 · 쿨타임 · 기절)을 여기서 흘린다 — 1초 15번 계단이 안 보이게
        st2.players.forEach(function (p) {
          if (p.dodge) p.dodge.t = Math.min(p.dodge.dur, p.dodge.t + dt);
          if (p.revive) p.revive.t += dt;
          p.invulnT = Math.max(0, p.invulnT - dt); p.downT = Math.max(0, p.downT - dt); p.dodgeCd = Math.max(0, p.dodgeCd - dt); p.lock = Math.max(0, p.lock - dt); p.buffT = Math.max(0, (p.buffT || 0) - dt);
          Object.keys(p.cds).forEach(function (k) { p.cds[k] = Math.max(0, p.cds[k] - dt); });
        });
        if (st2.boss.dizzyT > 0) st2.boss.dizzyT = Math.max(0, st2.boss.dizzyT - dt);
        // 지난 것은 버린다(사이를 메울 앞 한 개는 남김)
        while (buf.length > 2 && buf[1].t <= rt - 0.2 && buf[0].done && buf[1].done) buf.shift();
        return st2;
      };
      return W;
    }
    return net;
  };

  // 사건을 보낼 모양으로: 범위 · 정령은 필요한 것만(봇 반응 시간 react 는 빼고), 숫자는 소수 둘째 자리
  function wire(e) {
    var o = {};
    for (var k in e) {
      if (k === 'me' || k === 'text' || k === 'name') continue;   // 글은 보내지 않는다 — 말풍선은 번호(s), 공격 이름은 kind 로 (서버도 글을 버린다)
      var v = e[k];
      if ((k === 'tele' || k === 'm') && v && typeof v === 'object') { var c = {}; for (var j in v) if (j !== 'react') c[j] = rnum(v[j]); v = c; }
      else v = rnum(v);
      o[k] = v;
    }
    return o;
  }
  RN._wire = wire;
  // 퀴즈 · 경기장 칸 (서버 party.mjs okQz 와 같은 차례): [문제 번호(-1 = 없음), 칸 수, 남은 초, 전체 초, 반지름, 변신 남은 초, 자리 0~3 정답 버프]
  function qzOf(st) {
    var Q = st.quiz, T = st.trans, out = [Q ? Q.q : -1, Q ? Q.n : 0, Q ? r2(Math.max(0, Q.until - st.t)) : 0, Q ? Q.dur : 0, r2(st.arenaR), T ? r2(Math.max(0, T.until - st.t)) : 0];
    for (var i = 0; i < 4; i++) out.push(st.players[i] ? r2(Math.min(30, st.players[i].buffT || 0)) : 0);
    return out;
  }
  RN._qzOf = qzOf;
  // 친구 화면이 받는 상태 묶음의 모양 (서버 party.mjs cleanSnap 과 같은 수)
  function isNums(a, n) { if (!Array.isArray(a) || a.length !== n) return false; for (var i = 0; i < n; i++) if (typeof a[i] !== 'number' || !isFinite(a[i])) return false; return true; }
  function okSnap(s) {
    return !!s && typeof s === 'object' && typeof s.t === 'number' && isFinite(s.t) && typeof s.ph === 'string' && isNums(s.b, 12) &&
      Array.isArray(s.p) && s.p.length >= 1 && s.p.length <= 4 && s.p.every(function (x) { return isNums(x, 22); }) &&
      Array.isArray(s.m) && s.m.every(function (x) { return isNums(x, 6); }) && Array.isArray(s.te) && Array.isArray(s.e) && (s.qz === undefined || isNums(s.qz, 10)) &&
      s.e.every(function (e) { return e && typeof e.type === 'string'; });
  }
  RN._okSnap = okSnap;
  // 시험용(node tests/raid-net.test.js): 가짜 소켓을 붙인다
  RN._useSocket = function (s, me) { bind(s); RN.state.me = me; RN.state.online = true; };

  /* ───────── 파티 판 하나 띄우기 ─────────
     mountOpts = DL.Raid.mount 의 opts(player · party · world · intro · onEnd(result, net) · onQuit() …). 파티장이 '다시 도전'하면 모두 새 판. */
  RN.play = function (box, msg, mountOpts) {
    var mo = mountOpts || {}, cur = null, net = null, stopped = false;
    function toast(text) { RN.toast(box, text); }
    function ended(m) { RN.endedCard(box, quit, m); }
    function mountRun(m) {
      if (cur) cur.destroy(); if (net) net.destroy();
      net = RN.adapter(m, { onEnded: ended, onLeft: function (name) { toast(name + ' 나갔어요 — 그 자리는 봇이 이어 싸워요'); } });
      cur = DL.Raid.mount(box, Object.assign({}, mo, {
        net: net, autostart: true, seed: m.seed, quitLabel: mo.quitLabel || '파티로', onQuit: quit,
        onEnd: function (r) { if (net && net.role === 'host') RN.finish(); RN.setReady(true); if (mo.onEnd) mo.onEnd(r, net); }   // 결과 화면은 다음 판을 받는다(play 가 다시 띄움)
      }));
      DL.raidDebug = { game: function () { return cur; }, net: function () { return net; }, quiz: function (k) { return cur.force('quiz', k); }, transform: function () { return cur.force('transform'); } };   // 크롬 시험용(퀴즈 · 변신은 파티장만)
    }
    var off = RN.on('start', function (m) { if (!stopped && m.code === msg.code) mountRun(m); });
    function stop() { if (stopped) return; stopped = true; off(); if (cur) cur.destroy(); if (net) net.destroy(); cur = net = null; }
    // 싸우는 중에 나가면 파티에서도 나간다(친구 자리 → 파티장 판의 봇 · 파티장 → 모두 끝). 결과 화면에서 나가면 파티에 남는다(다시 할 수 있게)
    function quit() {
      var ph = cur && net && net.state ? net.state.phase : 'over';
      stop();
      if (ph === 'fight' || ph === 'ready') RN.leave();
      if (mo.onQuit) mo.onQuit();
    }
    mountRun(msg);
    return { game: function () { return cur; }, net: function () { return net; }, destroy: stop };
  };

  /* ───────── 작은 방 화면 ─────────
     opts = { onStart(startMsg) — 판을 띄우는 쪽(없으면 아무것도 안 함), onSolo() — 서버가 없을 때 · '혼자(봇 셋)로' 단추, title } */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var WHY = { 'bad-code': '코드는 글자 4개예요', none: '그런 파티가 없어요', full: '파티가 꽉 찼어요(4명)', started: '그 파티는 지금 싸우는 중이에요', 'not-leader': '파티장만 시작할 수 있어요', offline: '서버에 안 붙었어요', timeout: '서버가 답이 없어요', busy: '지금은 파티를 못 만들어요', 'too-fast': '조금 천천히 눌러 주세요' };
  RN.lobby = function (el, opts) {
    opts = opts || {};
    if (opts.me) return slotsLobby(el, opts);
    var offs = [], msg = '';
    el.classList.add('rn');
    function say(t) { msg = t || ''; var m = el.querySelector('[data-msg]'); if (m) m.textContent = msg; }
    function render() {
      var S = RN.state, p = S.party, me = S.me, lead = RN.isLeader();
      var head = '<div class="rn-head"><b>' + esc(opts.title || '토벌 파티') + '</b>' + (p ? '<span class="rn-code" title="친구에게 이 코드를 알려 주세요">코드 <kbd data-code>' + esc(p.code) + '</kbd></span>' : '') + '</div>';
      if (!S.online) {
        el.innerHTML = head + '<p class="rn-note">' + (conn ? '서버에 안 붙었어요 — 이 화면은 혼자 할 수 있어요. 빈자리는 봇 친구가 채워요.' : '서버에 붙는 중…') + '</p>' +
          (opts.onSolo ? '<div class="rn-row"><button type="button" class="rn-btn main" data-solo>혼자(봇 셋)로 시작</button></div>' : '') + '<p class="rn-msg" role="status" data-msg>' + esc(msg) + '</p>';
      } else if (!p) {
        el.innerHTML = head + '<p class="rn-note">친구랑 같이 해요. 빈자리는 봇 친구가 채워요.</p>' +
          '<div class="rn-row"><button type="button" class="rn-btn main" data-create>파티 만들기</button><button type="button" class="rn-btn" data-quick>빠른 매칭</button></div>' +
          '<form class="rn-join" data-joinf><input data-codein maxlength="4" autocomplete="off" spellcheck="false" placeholder="코드 4글자" aria-label="파티 코드"><button type="submit" class="rn-btn">들어가기</button></form>' +
          (opts.onSolo ? '<div class="rn-row"><button type="button" class="rn-btn ghost" data-solo>혼자(봇 셋)로 시작</button></div>' : '') +
          '<p class="rn-msg" role="status" data-msg>' + esc(msg) + '</p>';
      } else {
        var seats = p.seats.map(function (x, i) {
          if (!x) return '<li class="rn-seat empty"><span class="av"></span><span class="nm">빈자리 <small>봇이 채워요</small></span></li>';
          return '<li class="rn-seat' + (me && x.id === me.id ? ' me' : '') + '" style="--pc:' + esc(x.color) + '"><span class="av"></span><span class="nm">' + esc(x.name) + (me && x.id === me.id ? ' <small>(나)</small>' : '') + ' <small>Lv' + esc(x.level) + '</small></span>' + (i === 0 ? '<em>파티장</em>' : '') + '</li>';
        }).join('');
        el.innerHTML = head + '<ol class="rn-seats" data-seats>' + seats + '</ol>' +
          (p.started ? '<p class="rn-note">싸우는 중이에요…</p>' : lead
            ? '<label class="rn-open"><input type="checkbox" data-open' + (p.open ? ' checked' : '') + '> 빠른 매칭으로 아무나 들어와도 돼요</label><div class="rn-row"><button type="button" class="rn-btn main" data-start>토벌 시작!</button><button type="button" class="rn-btn ghost" data-leave>나가기</button></div>'
            : '<p class="rn-note">파티장이 시작하길 기다려요.</p><div class="rn-row"><button type="button" class="rn-btn ghost" data-leave>나가기</button></div>') +
          '<p class="rn-msg" role="status" data-msg>' + esc(msg) + '</p>';
      }
      wire1('[data-solo]', function () { if (opts.onSolo) opts.onSolo(); });
      wire1('[data-create]', function () { act(RN.create(false)); });
      wire1('[data-quick]', function () { act(RN.quick()); });
      wire1('[data-leave]', function () { act(RN.leave()); });
      wire1('[data-start]', function () { act(RN.start()); });
      var f = el.querySelector('[data-joinf]'); if (f) f.onsubmit = function (e) { e.preventDefault(); act(RN.join(el.querySelector('[data-codein]').value)); };
      var ci = el.querySelector('[data-codein]'); if (ci) ci.oninput = function () { ci.value = ci.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
      var op = el.querySelector('[data-open]'); if (op) op.onchange = function () { act(RN.setOpen(op.checked)); };
    }
    function wire1(sel, fn) { var b = el.querySelector(sel); if (b) b.onclick = fn; }
    function act(pr) {
      el.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      return pr.then(function (r) { if (r && !r.ok) say(WHY[r.why] || '안 됐어요'); else say(''); render(); return r; });
    }
    // 이 화면이 보이는 동안 = 다음 판에 사람으로 들어갈 준비 (raid.html 은 판이 뜨면 이 화면을 hidden 으로 숨긴다)
    function readyNow() { var p = RN.state.party; if (p && !p.started && !el.hidden) RN.setReady(true); }
    offs.push(RN.on('update', function () { render(); readyNow(); }));
    offs.push(RN.on('offline', function () { say('서버와 끊겼어요'); render(); }));
    offs.push(RN.on('ended', function (m) { say(m && m.why === 'host-left' ? '파티장이 나갔어요' : '파티가 끝났어요'); render(); }));
    offs.push(RN.on('start', function (m) { if (opts.onStart) opts.onStart(m); }));
    render();
    RN.connect().then(function () { render(); });
    return {
      refresh: function () { render(); readyNow(); },
      enter: function () { return false; },
      destroy: function () { offs.forEach(function (f) { f(); }); offs = []; el.innerHTML = ''; el.classList.remove('rn'); }
    };
  };

  /* 앱 파티 찾기: 네 칸은 앱(raid-flow)이 그리고, 여기는 칸 아래 '친구랑 하기' 줄과 칸에 들어갈 목록만 */
  function slotsLobby(slotsEl, opts) {
    var me = opts.me, bots = (opts.bots || []).slice(), offs = [], msg = '', starting = false, alive = true, botTimer = null;
    RN.profile(function () { return { name: me.name, color: me.color, level: me.level, skills: me.skills || {} }; });
    var bar = document.createElement('div');
    bar.className = 'rn-bar';
    slotsEl.insertAdjacentElement('afterend', bar);
    function botsFor(n, taken) { return bots.filter(function (b) { return taken.indexOf(b.name) < 0; }).slice(0, n).map(function (b) { return Object.assign({}, b, { bot: true }); }); }
    // 지금 상태 → 네 칸 목록(나 빼고 셋)
    function list() {
      var p = RN.state.party, myId = RN.state.me && RN.state.me.id;
      if (!p) return botsFor(3, []);
      var humans = p.seats.filter(Boolean), taken = humans.map(function (x) { return x.name; }), fill = botsFor(4, taken), k = 0;
      return p.seats.filter(function (x) { return !x || x.id !== myId; }).slice(0, 3).map(function (x) {
        // 파티장 · 이 화면에 있는 친구만 사람 자리. 결과 · 섬에 있는 친구는 이번 판엔 봇이 대신한다(서버 start 와 같은 규칙)
        var inNext = x && (x.id === p.leader || x.ready);
        return inNext ? { name: x.name, color: x.color, level: x.level, bot: false } : fill[k++] || { name: '친구', color: '#7fd6a7', level: me.level, bot: true };
      });
    }
    var shown = false;
    function soloBots() {   // 기본: 봇이 한 칸씩 들어온다(처음 한 번만 천천히)
      var L = list();
      if (shown) { opts.onParty(L); opts.onReady(L); return; }
      var i = 0;
      (function step() {
        if (!alive || RN.state.party) return;
        i += 1; opts.onParty(L.slice(0, i));
        if (i < L.length) botTimer = setTimeout(step, 450); else { shown = true; opts.onReady(L); }
      })();
    }
    function sync() {
      if (!alive) return;
      var p = RN.state.party;
      if (!p) { soloBots(); }
      else {
        clearTimeout(botTimer); shown = true;
        if (!p.started) RN.setReady(true);
        var L = list();
        opts.onParty(L);
        if (RN.isLeader()) opts.onReady(L);
        else if (opts.onWait) opts.onWait('파티장이 입장하길 기다려요');
      }
      render();
    }
    function render() {
      var S = RN.state, p = S.party;
      if (!S.online) { bar.innerHTML = ''; bar.hidden = true; return; }
      bar.hidden = false;
      bar.innerHTML = !p
        ? '<span class="rn-bt">친구랑 하기</span><button type="button" class="rn-btn" data-rn-create>파티 만들기</button><button type="button" class="rn-btn" data-rn-quick>빠른 매칭</button>' +
          '<form class="rn-join" data-rn-joinf><input data-rn-code maxlength="4" autocomplete="off" spellcheck="false" placeholder="코드" aria-label="친구 파티 코드"><button type="submit" class="rn-btn">들어가기</button></form>' +
          '<span class="rn-msg" role="status">' + esc(msg) + '</span>'
        : '<span class="rn-bt">' + (RN.isLeader() ? '내 파티' : '친구 파티') + '</span><span class="rn-code" title="친구에게 이 코드를 알려 주세요">코드 <kbd data-code>' + esc(p.code) + '</kbd></span>' +
          '<span class="rn-note">' + (RN.isLeader() ? '빈자리는 봇이 채워요 · 입장하면 모두 함께 시작' : '파티장이 입장하면 함께 시작해요') + '</span>' +
          '<button type="button" class="rn-btn ghost" data-rn-leave>파티 나가기</button><span class="rn-msg" role="status">' + esc(msg) + '</span>';
      var b;
      if ((b = bar.querySelector('[data-rn-create]'))) b.onclick = function () { act(RN.create(false)); };
      if ((b = bar.querySelector('[data-rn-quick]'))) b.onclick = function () { act(RN.quick()); };
      if ((b = bar.querySelector('[data-rn-leave]'))) b.onclick = function () { act(RN.leave()); };
      var f = bar.querySelector('[data-rn-joinf]'), ci = bar.querySelector('[data-rn-code]');
      if (f) f.onsubmit = function (e) { e.preventDefault(); act(RN.join(ci.value)); };
      if (ci) ci.oninput = function () { ci.value = ci.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
    }
    function act(pr) {
      bar.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
      return pr.then(function (r) {
        // 답이 오기 전에 화면을 떠났으면(섬으로 등) 방금 든 파티에서 바로 나간다 — 화면 밖 사람이 ready 로 남지 않게 (G #4)
        if (!alive) { if (r && r.ok && RN.state.party && !starting) RN.leave(); return r; }
        msg = r && !r.ok ? (WHY[r.why] || '안 됐어요') : ''; sync(); return r;
      });
    }
    offs.push(RN.on('update', sync));
    offs.push(RN.on('offline', function () { msg = '서버와 끊겼어요 — 봇 친구와 해요'; sync(); }));
    offs.push(RN.on('ended', function (m) { msg = m && m.why === 'host-left' ? '파티장이 나갔어요 — 봇 친구와 해요' : ''; sync(); }));
    offs.push(RN.on('start', function (m) { if (!alive || !RN.state.party || m.code !== RN.state.party.code) return; starting = true; if (opts.onStart) opts.onStart(m); }));
    sync();
    RN.connect().then(function () { if (alive) render(); });
    return {
      refresh: sync,
      create: function () { return act(RN.create(false)); }, join: function (code) { return act(RN.join(code)); }, quick: function () { return act(RN.quick()); },   // 단추와 같은 길(시험 · 앱용)
      // '입장!': 진짜 파티의 파티장이면 시작을 보내고(모두 onStart 로 들어감) true, 아니면 false = 앱이 봇 파티로 바로 들어감
      enter: function () {
        if (!RN.state.party) return false;
        if (!RN.isLeader()) return true;   // 친구는 파티장을 기다린다
        var taken = RN.state.party.seats.filter(Boolean).map(function (x) { return x.name; });
        RN.start(botsFor(3, taken).map(function (b) { return { name: b.name, color: b.color, level: b.level }; })).then(function (r) { if (r && !r.ok) { msg = WHY[r.why] || '시작을 못 했어요'; render(); } });
        return true;
      },
      destroy: function () {
        alive = false; clearTimeout(botTimer);
        offs.forEach(function (f) { f(); }); offs = [];
        bar.remove();
        // 파티 찾기 화면을 떠났는데 판이 시작된 게 아니면 파티에서도 나간다(남의 판에 빈 사람 자리가 남지 않게)
        if (RN.state.party && !starting) RN.leave();
      }
    };
  }

  /* 앱(raid-flow)이 토벌을 띄울 때: 파티장이 나가면 판 위에 덮개 · 친구가 나가면 알림 */
  RN.endedCard = function (box, onBack, m) {
    var el = document.createElement('div'), off = !!(m && m.why === 'offline'); el.className = 'rn-over';
    el.innerHTML = '<div class="rn-card"><b>' + (off ? '연결이 끊겼어요' : '파티장이 나갔어요') + '</b><p>이번 토벌은 여기까지예요.</p><button type="button" class="rn-btn main" data-back>돌아가기</button></div>';
    box.appendChild(el);
    el.querySelector('[data-back]').onclick = function () { el.remove(); if (onBack) onBack(); };
    return el;
  };
  RN.toast = function (box, text) {
    var el = document.createElement('div'); el.className = 'rn-toast'; el.textContent = text;
    box.appendChild(el); setTimeout(function () { el.remove(); }, 2600);
  };
})();
