// ── 배경음악 '섬의 오후' (자작곡) — 녹음 파일 없이 브라우저가 그 자리에서 연주한다 ──
// F장조 · 90bpm · 16마디 반복. 마림바 선율 + 우쿨렐레풍 코드 + 부드러운 베이스 + 셰이커.
const Music = (() => {
  const BPM = 90, BEAT = 60 / BPM, BAR = BEAT * 4, SW = .08;
  let ac = null, out = null, mix = null, mel = null, keys = null, noise = null, timer = 0, bar = 0, next = 0, playing = false;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const CH = {
    F: { n: [53, 57, 60, 64], r: 41, f: 48 }, Am: { n: [52, 55, 57, 60], r: 45, f: 52 }, Bb: { n: [53, 57, 58, 62], r: 46, f: 53 },
    Cs: { n: [53, 55, 58, 60], r: 48, f: 43 }, C: { n: [52, 55, 58, 60], r: 48, f: 43 }, Dm: { n: [53, 57, 60, 62], r: 50, f: 45 },
    Gm: { n: [53, 55, 58, 62], r: 43, f: 50 }, D7: { n: [54, 57, 60, 62], r: 50, f: 45 }
  };
  const PROG = [[['F', 0]], [['Am', 0]], [['Bb', 0]], [['Cs', 0], ['C', 2]], [['F', 0]], [['Dm', 0]], [['Gm', 0]], [['C', 0]],
    [['Bb', 0]], [['Am', 0]], [['Gm', 0]], [['F', 0]], [['Bb', 0]], [['Am', 0], ['D7', 2]], [['Gm', 0]], [['Cs', 0], ['C', 2]]];
  const MEL = [
    [[0, 69, 1], [1, 72, .5], [1.5, 74, .5], [2, 72, 1], [3, 69, 1]],
    [[0, 67, 1.5], [1.5, 64, .5], [2, 67, 1], [3, 69, 1]],
    [[0, 65, 1], [1, 74, .5], [1.5, 72, .5], [2, 69, 2]],
    [[0, 67, 1], [1, 65, .5], [1.5, 67, .5], [2, 70, 1], [3, 72, 1]],
    [[0, 69, 1], [1, 72, .5], [1.5, 77, .5], [2, 76, 1], [3, 72, 1]],
    [[0, 74, 1.5], [1.5, 72, .5], [2, 69, 1], [3, 65, 1]],
    [[0, 67, .5], [.5, 69, .5], [1, 70, 1], [2, 74, 1], [3, 72, 1]],
    [[0, 70, 1], [1, 69, .5], [1.5, 67, .5], [2, 64, 1.5]],
    [[0, 74, 1], [1, 77, 1], [2, 76, .5], [2.5, 74, .5], [3, 72, 1]],
    [[0, 72, 1.5], [1.5, 69, .5], [2, 67, 1], [3, 64, 1]],
    [[0, 65, 1], [1, 67, .5], [1.5, 69, .5], [2, 70, 1], [3, 74, 1]],
    [[0, 72, 2], [2, 69, 1.5]],
    [[0, 74, .5], [.5, 72, .5], [1, 74, 1], [2, 77, 1], [3, 81, 1]],
    [[0, 79, 1], [1, 76, 1], [2, 78, 1], [3, 74, 1]],
    [[0, 70, 1], [1, 74, .5], [1.5, 72, .5], [2, 70, 1], [3, 69, 1]],
    [[0, 67, 1.5], [1.5, 69, .5], [2, 70, 1], [3, 64, 1]]
  ];
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
  function tone(type, f, t, end, dest, g) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(g); g.connect(dest); o.start(t); o.stop(end); return o; }
  function build() {
    out = ac.createGain(); out.gain.value = .0001;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = .01; comp.release.value = .25;
    mix = ac.createBiquadFilter(); mix.type = 'lowpass'; mix.frequency.value = 7200;
    mix.connect(comp); comp.connect(out); out.connect(ac.destination);
    mel = ac.createGain(); mel.connect(mix);
    const dl = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain(), dlf = ac.createBiquadFilter();
    dl.delayTime.value = BEAT * .75; fb.gain.value = .26; wet.gain.value = .2; dlf.type = 'lowpass'; dlf.frequency.value = 2600;
    mel.connect(dl); dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(wet); wet.connect(mix);
    keys = ac.createBiquadFilter(); keys.type = 'lowpass'; keys.frequency.value = 1900; keys.Q.value = .4; keys.connect(mix);
  }
  function marimba(t, m, beats, v) {
    const f = mtof(m), d = Math.min(1.5, .45 + beats * BEAT * .8);
    const g1 = ac.createGain(); env(g1, t, .005, v, d); tone('sine', f, t, t + d + .1, mel, g1);
    const g2 = ac.createGain(); env(g2, t, .003, v * .32, .11); tone('sine', f * 3.98, t, t + .2, mel, g2);
    const g3 = ac.createGain(); env(g3, t, .004, v * .16, d * .6); tone('triangle', f * 2, t, t + d, mel, g3);
  }
  function strum(t, notes, v) { notes.forEach((m, i) => { const tt = t + i * .014, g = ac.createGain(); env(g, tt, .006, v, .55); tone('triangle', mtof(m), tt, tt + .7, keys, g); }); }
  function pad(t, notes, len) {
    notes.forEach(m => {
      const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.01, t + .35); g.gain.setValueAtTime(.01, t + Math.max(.4, len - .25)); g.gain.exponentialRampToValueAtTime(.0001, t + len + .3);
      const o = tone('sine', mtof(m + 12), t, t + len + .35, keys, g); o.detune.value = (Math.random() - .5) * 8;
    });
  }
  function bass(t, m, beats) {
    const d = beats * BEAT * .92, g = ac.createGain();
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.2, t + .012); g.gain.exponentialRampToValueAtTime(.06, t + d * .6); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    tone('sine', mtof(m), t, t + d + .05, mix, g);
    const g2 = ac.createGain(); env(g2, t, .01, .045, d * .5); tone('triangle', mtof(m + 12), t, t + d, mix, g2);
  }
  function kick(t, v) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(46, t + .14); env(g, t, .004, v, .24); o.connect(g); g.connect(mix); o.start(t); o.stop(t + .3); }
  function shaker(t, v) { const s = ac.createBufferSource(), hp = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 6500; env(g, t, .004, v, .05); s.connect(hp); hp.connect(g); g.connect(mix); s.start(t, Math.random() * .5, .08); }
  function block(t, v) { const g = ac.createGain(); env(g, t, .002, v, .07); tone('sine', 1180, t, t + .1, mix, g); }
  const at = (T, b) => T + (b + ((b % 1) === .5 ? SW : 0)) * BEAT;
  function scheduleBar(i, T) {
    const k = i % 16, loop = Math.floor(i / 16), segs = PROG[k], nextRoot = CH[PROG[(k + 1) % 16][0][0]].r;
    segs.forEach(([name, start], j) => {
      const end = j + 1 < segs.length ? segs[j + 1][1] : 4, c = CH[name];
      pad(at(T, start), c.n, (end - start) * BEAT);
      [0, 1.5, 3].forEach(b => { if (b >= start && b < end) strum(at(T, b), c.n, b === 0 ? .045 : .032); });
      if (end - start === 4) { bass(at(T, 0), c.r, 1.5); bass(at(T, 1.5), c.r, .5); bass(at(T, 2), c.f, 1.5); bass(at(T, 3.5), nextRoot - 1 === c.r ? c.r + 2 : nextRoot - 1, .5); }
      else { bass(at(T, start), c.r, 1.5); bass(at(T, start + 1.5), c.f, .5); }
    });
    MEL[k].forEach(([b, m, d]) => { marimba(at(T, b), m, d, .15); if (loop % 2 === 1 && k >= 8) marimba(at(T, b) + .002, m + 12, d, .045); });
    for (let s = 0; s < 8; s++) shaker(at(T, s / 2), s % 2 ? .05 : .028);
    kick(at(T, 0), .2); kick(at(T, 2.5), .12);
    block(at(T, 1), .045); block(at(T, 3), .045); if (k % 2) block(at(T, 3.5), .03);
    if (k % 4 === 3) { const n = CH[segs[segs.length - 1][0]].n; [1, 2, 3].forEach((x, j) => marimba(at(T, 3) + j * .12, n[x] + 24, .5, .03)); }
  }
  function tick() { while (next < ac.currentTime + 1.4) { scheduleBar(bar, next); next += BAR; bar++; } }
  function blip(f, t, v, d) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); env(g, t, .004, v, d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .05); }
  return {
    get playing() { return playing; },
    start() {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      if (!ac) { ac = new AC(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const ch = noise.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * .7; }
      if (ac.state === 'suspended') ac.resume();
      build(); bar = 0; next = ac.currentTime + .12;
      out.gain.setValueAtTime(.0001, ac.currentTime); out.gain.exponentialRampToValueAtTime(.75, ac.currentTime + 1.5);
      tick(); timer = setInterval(tick, 90); playing = true; return true;
    },
    stop() {
      if (!ac || !playing) return; playing = false; clearInterval(timer);
      const o = out, t = ac.currentTime; o.gain.cancelScheduledValues(t); o.gain.setValueAtTime(Math.max(o.gain.value, .0001), t); o.gain.exponentialRampToValueAtTime(.0001, t + .5);
      setTimeout(() => { try { o.disconnect(); } catch (e) { /* 이미 끊김 */ } }, 700);
    },
    sfx(kind) {
      if (!playing) return; const t = ac.currentTime + .01;
      if (kind === 'page') { blip(988, t, .045, .09); blip(1319, t + .06, .04, .12); }
      else if (kind === 'ding') { blip(1568, t, .08, .9); blip(2093, t + .1, .06, 1.1); blip(2637, t + .2, .04, 1.2); }
    }
  };
})();
