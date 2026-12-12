// make-video.mjs — record.mjs 가 찍은 프레임 · 소리 + script.mjs(장면 · 나레이션 · 자막) → 영상 · 소리 · 자막 · 장면표
//   node 발표/최종발표/영상/make-video.mjs [촬영폴더]
// 만드는 것(이 폴더에): 시연-원본.mp4(자막 없음 · 장 카드 있음) · 시연-자막.mp4(자막 구움) — 둘 다 확대 · 장 카드 · 소리(AAC) 포함
//   · 시연-소리.m4a(소리만, 나레이션과 섞을 때) · 시연.srt · 장면표.json · 나레이션.json(녹음할 줄) · 나레이션.md 와 README.md 의 표 칸(표시 사이만 다시 씀)
//   · (나레이션음성/<id>.mp3 가 있으면) 시연-나레이션.mp4 = 자막 구운 판 + 나레이션 + 게임 소리(나레이션 동안 게임 소리를 줄임)
// 이 ffmpeg 에는 subtitles · drawtext 필터가 없다(libass · freetype 없이 빌드) → 자막 줄마다 투명 PNG 를 크롬으로 그려 overlay 로 얹는다.
// 소리: record.mjs 가 받은 배경음 줄(music.webm) · 효과음 줄(sfx.webm)을 영상과 똑같이 자른다(장면 시각 t0 · t1 · 빠르기).
//   배경음은 나레이션 자리를 비워 두려고 조금 작게(MUSIC_VOL), 이어 붙인 곳은 짧게 페이드, 끝에서 전체 크기를 맞춘다(loudnorm 두 번).
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync } from 'node:fs';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { SCENES } from './script.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REC = process.argv[2] || '/Users/dasuks/.claude/jobs/df619ec7/tmp/video/rec8';   // 지금 영상의 촬영 원본(프레임 · 소리) — 나레이션 음성만 더할 때는 다시 찍지 않고 이것으로
const WORK = join(REC, 'build'); rmSync(WORK, { recursive: true, force: true }); mkdirSync(WORK, { recursive: true });
const FF = '/opt/homebrew/bin/ffmpeg', FP = '/opt/homebrew/bin/ffprobe';
const FPS = 30, FADE_IN = 0.5, FADE_OUT = 1.0, END_HOLD = 3.4;   // END_HOLD = 마지막 화면을 더 머무는 초(끝 카드 · 끝 페이드가 마지막 자막을 먹지 않게)
const MUSIC_VOL = 0.6, SFX_VOL = 1.0, JOIN_FADE = 0.05, LOUD = { I: -19, TP: -1.5, LRA: 11 };   // 배경음 조금 작게 · 이음매 페이드(초) · 목표 크기(LUFS)
const T = JSON.parse(readFileSync(join(REC, 'timeline.json'), 'utf8'));
// SPLICE=라벨=촬영폴더[,…]: 그 장면만 다른 촬영(record.mjs ONLY=…)의 같은 이름 장면으로 바꿔 끼운다.
//   길이는 원래 장면과 똑같이(프레임 길이를 같은 비율로 늘이거나 줄이고, 소리도 같은 비율로 atempo) → 뒤 장면 시각 · 나레이션.json 이 그대로다.
//   그 장면의 소리는 새 촬영의 소리(music · sfx)에서 자른다. 이음매는 다른 장면처럼 JOIN_FADE 로 짧게 페이드
const SPLICE_DEF = 'quiz=/Users/dasuks/.claude/jobs/df619ec7/tmp/video/recq';   // 지금 영상 = rec8 + O · X 퀴즈 장면만 recq(12/12 라벨 겹침 고침). SPLICE='' 를 주면 끔
const SPL = {};
(process.env.SPLICE != null ? process.env.SPLICE : SPLICE_DEF).split(',').filter(Boolean).forEach((p) => {
  const [label, dir] = p.split('=');
  const T2 = JSON.parse(readFileSync(join(dir, 'timeline.json'), 'utf8')), ns = T2.segs.find((x) => x.label === label), i = T.segs.findIndex((x) => x.label === label);
  if (!ns || i < 0) throw new Error('SPLICE: 장면 없음 ' + label);
  const old = T.segs[i], k = old.dur / ns.dur;
  ns.frames = ns.frames.map(([fr, d]) => [fr, d * k]); ns.speed = ns.speed / k; ns.dur = old.dur; ns.src = label;
  T.segs[i] = ns; SPL[label] = { dir, A: existsSync(join(dir, 'audio.json')) ? JSON.parse(readFileSync(join(dir, 'audio.json'), 'utf8')) : null };
  console.log('  바꿔 끼움: ' + label + ' ← ' + dir.split('/').pop() + ' (' + (old.dur).toFixed(3) + 's 그대로 · 빠르기 ×' + ns.speed.toFixed(4) + ')');
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ff = (args) => execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 30 });
const fmt = (t) => { const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + ',' + String(r).padStart(3, '0'); };
const mmss = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + '.' + Math.floor((t % 1) * 10);

/* 1. 장면(seg) 시간표 */
let t = 0; const seg = {};
T.segs.forEach((s, i) => { const d = s.dur + (i === T.segs.length - 1 ? END_HOLD : 0); seg[s.label] = { start: t, end: t + d }; s.outStart = t; s.outDur = d; t += d; });
const TOTAL = t;
const scenes = SCENES.map((sc, i) => {
  const miss = sc.segs.filter((l) => !seg[l]); if (miss.length) throw new Error('촬영에 없는 장면: ' + miss.join(', '));
  return { ...sc, n: i + 1, start: seg[sc.segs[0]].start, end: seg[sc.segs[sc.segs.length - 1]].end };
});
// 자막 줄: at = 장면 시작에서 몇 초(음수면 장면 끝에서) · 끝 = 다음 줄 시작 − 0.15 또는 장면 끝(마지막 장면은 영상 끝 − 0.3)
const cues = [];
scenes.forEach((sc, si) => {
  sc.subs.forEach(([at, text, len, pos], k) => {
    const a = sc.start + (at < 0 ? sc.end - sc.start + at : at);
    const nextA = k + 1 < sc.subs.length ? sc.start + (sc.subs[k + 1][0] < 0 ? sc.end - sc.start + sc.subs[k + 1][0] : sc.subs[k + 1][0]) - 0.15 : (si + 1 < scenes.length ? sc.end - 0.05 : TOTAL - 0.3);
    const z = len ? Math.min(a + len, nextA) : nextA;
    cues.push({ a, z, text, scene: sc.n, high: pos === 'high' });
  });
});
cues.forEach((c) => { if (c.z - c.a < 1.0) console.log('  ! 짧은 자막 ' + (c.z - c.a).toFixed(2) + 's: ' + c.text); });

/* 1-2. 나레이션 줄: 장면 글(nar)을 문장으로 나눠 한 줄 = 한 음성 파일(5초 안팎 = 25글자 안팎). 장면 안에 고르게 놓는다.
   start = 그 줄을 말하기 시작할 영상 시각 · max = 다음 줄 시작까지 쓸 수 있는 길이 */
const CPS = 5, LINE_MAX = 25;   // 1초에 약 5글자 · 한 줄 최대 글자(문장부호 포함, 띄어쓰기 뺌)
const nlen = (x) => x.replace(/\s/g, '').length;
function splitNar(text) {
  const sent = (text.match(/[^.!?…]+[.!?…]*/g) || []).map((x) => x.trim()).filter(Boolean);
  const out = [];
  sent.forEach((x) => {
    if (nlen(x) <= LINE_MAX) { out.push(x); return; }
    const parts = x.split(/(?<=,)\s+/); let cur = '';   // 쉼표에서 나눔
    parts.forEach((p) => { if (cur && nlen(cur + p) > LINE_MAX) { out.push(cur.trim()); cur = p; } else cur = (cur ? cur + ' ' : '') + p; });
    if (cur) out.push(cur.trim());
  });
  return out;
}
const narLines = [];
let prevEnd = 0;   // 앞줄이 끝나는 시각 — 빠듯한 장면은 장면 시작 직후부터, 앞 장면 줄이 넘쳐 오면 그 뒤로 잇는다
scenes.forEach((sc) => {
  const ls = splitNar(sc.nar), est = ls.map((x) => nlen(x) / CPS), tot = est.reduce((a, b) => a + b, 0);
  const tight = tot + 0.3 * ls.length > sc.end - sc.start - 0.5;
  const s0 = Math.max(sc.start + (tight ? 0.05 : 0.3), prevEnd + 0.15), win = sc.end - 0.15 - s0;
  const gap = ls.length > 1 ? Math.max(0.15, Math.min(1.0, (win - tot) / ls.length)) : 0;
  if (tot + gap * (ls.length - 1) > win + 0.05) console.log('  ! 나레이션이 장면보다 김(다음 장면으로 조금 넘침): ' + sc.n + '번 ' + tot.toFixed(1) + 's / ' + win.toFixed(1) + 's');
  let t = s0;
  ls.forEach((x, i) => { narLines.push({ id: String(narLines.length + 1).padStart(2, '0'), scene: sc.n, start: +t.toFixed(2), est: +est[i].toFixed(2), text: x }); prevEnd = t + est[i]; t += est[i] + gap; });
});
narLines.forEach((l, i) => { const nx = narLines[i + 1]; l.max = +((nx ? nx.start : TOTAL - 0.3) - l.start).toFixed(2); });


/* 2. 시연.srt */
writeFileSync(join(HERE, '시연.srt'), cues.map((c, i) => (i + 1) + '\n' + fmt(c.a) + ' --> ' + fmt(c.z) + '\n' + c.text + '\n').join('\n'));

/* 3. 깨끗한 영상(소리 없음, 작업 폴더): 프레임마다 길이(가변) → 30fps 고정 → 확대(장면마다 1 배에서 시작) */
const list = [];
T.segs.forEach((s) => s.frames.forEach(([f, d]) => { list.push("file '" + f + "'"); list.push('duration ' + d.toFixed(5)); }));
const lastF = T.segs[T.segs.length - 1].frames.slice(-1)[0][0]; list.push("file '" + lastF + "'"); list.push('duration ' + END_HOLD.toFixed(3)); list.push("file '" + lastF + "'");
writeFileSync(join(WORK, 'frames.txt'), list.join('\n') + '\n');
const CLEAN = join(HERE, '시연-원본.mp4'), SUBBED = join(HERE, '시연-자막.mp4'), AUDIO = join(HERE, '시연-소리.m4a');
const V_CLEAN = join(WORK, 'clean-v.mp4'), V_SUB = join(WORK, 'sub-v.mp4');
const X264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-profile:v', 'high', '-pix_fmt', 'yuv420p'];
// 컴퓨터 시계(ms) → 영상 시각(초). 잘라 낸 틈이면 null
const outT = (tw) => { const s = T.segs.find((x) => tw >= x.t0 - 1 && tw <= x.t1 + 1); return s ? s.outStart + Math.max(0, tw - s.t0) / 1000 / s.speed : null; };
// 확대 열쇠 장면: 장면 시작마다 1 배(바로), 그다음 촬영 때 적은 zoomOn · zoomOff(부드럽게, ramp 초)
const PX = 1920 / ((T.css && T.css[0]) || 1280);   // CSS 좌표 → 영상 픽셀
const keys = [];
T.segs.forEach((s) => keys.push({ at: s.outStart, z: 1, cx: 960, cy: 540, ramp: 0 }));
(T.zooms || []).forEach((zm) => { const at = outT(zm.t); if (at == null) return; keys.push({ at, z: zm.z, cx: zm.cx != null ? zm.cx * PX : null, cy: zm.cy != null ? zm.cy * PX : null, ramp: zm.ramp || 0.7 }); });
keys.sort((a, b) => a.at - b.at || (a.ramp === 0 ? -1 : 1));
let pz = 1, pcx = 960, pcy = 540;
const ks = keys.map((k) => {
  const cx = k.cx == null ? pcx : k.cx, cy = k.cy == null ? pcy : k.cy;
  const fromCx = pz <= 1.001 ? cx : pcx, fromCy = pz <= 1.001 ? cy : pcy;   // 1 배에서 당길 때는 가운데를 처음부터 목표로(1 배면 자리가 상관없다)
  const r = { at: k.at, ramp: k.ramp, z0: pz, z1: k.z, x0: fromCx, x1: k.z <= 1.001 ? fromCx : cx, y0: fromCy, y1: k.z <= 1.001 ? fromCy : cy };
  pz = k.z; pcx = r.x1; pcy = r.y1; return r;
});
const f4 = (v) => (+v).toFixed(4);
const ease = (k) => k.ramp > 0 ? `(pow(clip((t-${f4(k.at)})/${f4(k.ramp)},0,1),2)*(3-2*clip((t-${f4(k.at)})/${f4(k.ramp)},0,1)))` : '1';
const piece = (k, a, b) => (Math.abs(a - b) < 1e-4 ? f4(b) : `(${f4(a)}+(${f4(b - a)})*${ease(k)})`);
function nest(get) { let e = piece(ks[ks.length - 1], ...get(ks[ks.length - 1])); for (let i = ks.length - 2; i >= 0; i--) e = `if(lt(t,${f4(ks[i + 1].at)}),${piece(ks[i], ...get(ks[i]))},${e})`; return e; }
const ZE = nest((k) => [k.z0, k.z1]), XE = nest((k) => [k.x0, k.x1]), YE = nest((k) => [k.y0, k.y1]);
const zoomN = (T.zooms || []).filter((z) => z.z > 1.001).length;
const vfz = zoomN ? `scale=w='trunc(1920*(${ZE})/2)*2':h='trunc(1080*(${ZE})/2)*2':eval=frame:flags=bicubic,crop=1920:1080:x='clip((${XE})*iw/1920-960,0,iw-1920)':y='clip((${YE})*ih/1080-540,0,ih-1080)',` : '';
writeFileSync(join(WORK, 'video-filter.txt'), `[0:v]fps=${FPS},scale=1920:1080:flags=lanczos,${vfz}fade=t=in:st=0:d=${FADE_IN},fade=t=out:st=${(TOTAL - FADE_OUT).toFixed(3)}:d=${FADE_OUT},format=yuv420p[v]`);
console.log('영상 만드는 중 … ' + TOTAL.toFixed(2) + 's · 확대 ' + zoomN + '번');
ff(['-f', 'concat', '-safe', '0', '-i', join(WORK, 'frames.txt'), '-/filter_complex', join(WORK, 'video-filter.txt'), '-map', '[v]', '-t', TOTAL.toFixed(3), ...X264, V_CLEAN]);

/* 4. 덧그림 PNG (크롬으로 그림) — 자막(아래 가운데 · 반투명 어두운 띠) · 장 카드(위 가운데, 덱의 장 이름 + 작은 순환 도식) · 끝 카드 */
const BAND_H = 360;   // 자막 그림 높이(1080 기준 맨 아래 360px 안에 띠 — 보통은 맨 아래, high 는 스킬 칸 위로)
const items = cues.map((c, i) => ({ kind: 'sub', a: c.a, z: c.z, y: 1080 - BAND_H, h: BAND_H, png: join(WORK, 'sub' + String(i).padStart(3, '0') + '.png'), c }));
scenes.forEach((sc) => { if (sc.chapter) items.push({ kind: 'chapter', a: sc.start + 0.15, z: Math.min(sc.end - 0.1, sc.start + 2.9), y: 0, h: 1080, png: join(WORK, 'chap' + sc.n + '.png'), c: sc.chapter }); });
const endSc = scenes.find((sc) => sc.endCard);
if (endSc) items.push({ kind: 'end', a: TOTAL - END_HOLD - 0.4, z: TOTAL - 0.05, y: 0, h: 1080, png: join(WORK, 'end.png'), c: endSc.endCard });
const NODES = ['미니게임', '스킬', '토벌', '보상'];
function loopSVG(cur, size, arrow) {   // 네 칸 순환 도식: ① 위 · ② 오른쪽 · ③ 아래 · ④ 왼쪽, 지금 칸만 불
  const R = size * 0.36, c = size / 2, nr = size * 0.15, pos = [[c, c - R], [c + R, c], [c, c + R], [c - R, c]];
  const nodes = pos.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${nr}" fill="${cur === i + 1 ? '#ff8a3d' : '#efeaf8'}" stroke="${cur === i + 1 ? '#ff8a3d' : '#cfc6e6'}" stroke-width="3"/><text x="${x}" y="${y + nr * 0.38}" text-anchor="middle" font-size="${nr * 1.05}" font-weight="800" fill="${cur === i + 1 ? '#fff' : '#8a80a8'}">${i + 1}</text>`).join('');
  const arc = arrow ? `<path d="M ${pos[3][0] + nr * 0.4} ${pos[3][1] - nr * 1.05} A ${R} ${R} 0 0 1 ${pos[0][0] - nr * 1.05} ${pos[0][1] + nr * 0.4}" fill="none" stroke="#ff8a3d" stroke-width="7" stroke-linecap="round" marker-end="url(#ah)"/>` : '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><defs><marker id="ah" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 Z" fill="#ff8a3d"/></marker></defs><circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="#d9d1ee" stroke-width="5" stroke-dasharray="10 9"/>${arc}${nodes}</svg>`;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');
const FONT = "'Apple SD Gothic Neo','AppleSDGothicNeo-Bold',sans-serif";   // style="..." 안에 들어가니 작은따옴표로(큰따옴표면 속성이 끊긴다)
function itemHTML(it) {
  if (it.kind === 'sub') return `<div style="position:absolute;left:0;right:0;bottom:${it.c.high ? 200 : 30}px;display:flex;justify-content:center"><div style="max-width:1500px;padding:14px 38px 16px;border-radius:18px;background:rgba(22,18,38,.72);color:#fff;text-align:center;font:700 46px/1.32 ${FONT};letter-spacing:-.5px;word-break:keep-all;text-shadow:0 2px 3px rgba(0,0,0,.55);box-shadow:0 6px 22px rgba(0,0,0,.25)">${esc(it.c.text)}</div></div>`;
  if (it.kind === 'chapter') return `<div style="position:absolute;left:0;right:0;top:150px;display:flex;justify-content:center"><div style="display:flex;align-items:center;gap:30px;padding:22px 46px 22px 26px;border-radius:30px;background:rgba(255,255,255,.95);box-shadow:0 14px 44px rgba(20,12,50,.35);font-family:${FONT}">${loopSVG(it.c.n, 132, false)}<div><div style="font:800 28px/1.2 ${FONT};color:#ff7a2a;letter-spacing:-.3px">${esc(it.c.eyebrow)}</div><div style="font:800 56px/1.2 ${FONT};color:#211a38;letter-spacing:-1px;margin-top:6px">${esc(it.c.title)}</div></div></div></div>`;
  return `<div style="position:absolute;inset:0;background:rgba(14,10,30,.55);display:flex;align-items:center;justify-content:center"><div style="display:flex;align-items:center;gap:40px;padding:40px 60px 40px 40px;border-radius:36px;background:rgba(255,255,255,.96);box-shadow:0 18px 60px rgba(0,0,0,.4)">${loopSVG(1, 220, true)}<div><div style="font:800 34px/1.2 ${FONT};color:#ff7a2a">${esc(it.c.eyebrow || '순환 구조')}</div><div style="font:800 64px/1.22 ${FONT};color:#211a38;letter-spacing:-1px;margin-top:8px">${esc(it.c.title)}</div><div style="font:700 36px/1.3 ${FONT};color:#5f5680;margin-top:14px">${esc(it.c.sub || '')}</div></div></div></div>`;
}
async function renderItems() {
  const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const dir = mkdtempSync(join(tmpdir(), 'dl-sub-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--window-size=1920,1080', '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let port = 0; for (let i = 0; i < 100 && !port; i++) { try { port = +readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0] || 0; } catch (e) { /* */ } if (!port) await sleep(100); }
  let tl = null; for (let i = 0; i < 50 && !tl; i++) { try { tl = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); } catch (e) { await sleep(100); } }
  const ws = new WebSocket(tl.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const pend = new Map(); ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg.result); pend.delete(msg.id); } };
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await send('Page.navigate', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent;overflow:hidden}#r{position:relative;width:1920px}</style><body><div id="r"></div>') }); await sleep(500);
  for (const it of items) {
    await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: it.h, deviceScaleFactor: 1, mobile: false });
    await send('Runtime.evaluate', { expression: 'var e = document.getElementById("r"); e.style.height = "' + it.h + 'px"; e.innerHTML = ' + JSON.stringify(itemHTML(it)) + '; document.fonts.ready.then(function(){ return 1; })', awaitPromise: true });
    await sleep(70);
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(it.png, Buffer.from(r.data, 'base64'));
  }
  ws.close(); proc.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true });
}
await renderItems();

/* 5. 덧그림 얹은 영상(소리 없음, 작업 폴더): 그림마다 [끝날 때까지만 도는 그림] → 알파 페이드 → 제 시간에만 overlay.
   장 카드 · 끝 카드는 자막 없는 판에도 넣는다(덱과 이어지는 장 구분이라) — 자막 없는 판 = 장 카드만 */
const FI = 0.18;
function overlayPass(input, list, out) {
  const args = ['-i', input];
  list.forEach((it) => args.push('-loop', '1', '-framerate', String(FPS), '-t', (it.z + 0.4).toFixed(3), '-i', it.png));
  const fi = (it) => (it.kind === 'sub' ? FI : 0.35);
  const fc = list.map((it, i) => `[${i + 1}:v]format=rgba,fade=t=in:st=${it.a.toFixed(3)}:d=${fi(it)}:alpha=1,fade=t=out:st=${(it.z - fi(it)).toFixed(3)}:d=${fi(it)}:alpha=1[s${i}]`)
    .concat(list.map((it, i) => `[${i === 0 ? '0:v' : 'v' + i}][s${i}]overlay=0:${it.y}:eof_action=pass:enable='between(t,${it.a.toFixed(3)},${it.z.toFixed(3)})'${i === list.length - 1 ? ',format=yuv420p[out]' : '[v' + (i + 1) + ']'}`)).join(';\n');
  writeFileSync(join(WORK, 'filter-' + list.length + '.txt'), fc);
  ff([...args, '-/filter_complex', join(WORK, 'filter-' + list.length + '.txt'), '-map', '[out]', '-t', TOTAL.toFixed(3), ...X264, out]);
}
const cards = items.filter((it) => it.kind !== 'sub');
console.log('장 카드 ' + cards.length + '장 · 자막 ' + cues.length + '줄 얹는 중 …');
const V_RAW = V_CLEAN, V_CARDS = join(WORK, 'cards-v.mp4');
if (cards.length) overlayPass(V_RAW, cards, V_CARDS);
overlayPass(cards.length ? V_CARDS : V_RAW, items.filter((it) => it.kind === 'sub'), V_SUB);
const V_CLEAN_OUT = cards.length ? V_CARDS : V_RAW;

/* 6. 소리 트랙 */
const A = existsSync(join(REC, 'audio.json')) ? JSON.parse(readFileSync(join(REC, 'audio.json'), 'utf8')) : null;
const soundReport = { events: 0, inVideo: 0, offsetMs: null, checks: [], key: [] };
const soundEvents = [];   // 영상 시각으로 옮긴 소리 부름
if (A) {
  // 6-1. webm → wav(48kHz 스테레오, 빈틈은 메움). 녹음 길이 = 컴퓨터 시계로 잰 길이인지(어긋남)
  // 소리 원본: main = 이 촬영 · 나머지 = SPLICE 로 바꿔 끼운 장면의 촬영. 입력 번호는 [main music, main sfx, 끼운 것 music, sfx, …]
  const srcs = { main: { dir: REC, A } };
  Object.keys(SPL).forEach((l) => { if (SPL[l].A) srcs[l] = SPL[l]; else console.log('  ! ' + l + ' 끼운 촬영에 소리 없음 — 원래 소리 대신 조용히'); });
  const inputs = [];
  Object.keys(srcs).forEach((name) => {
    const S = srcs[name]; S.idx = {};
    for (const k of ['music', 'sfx']) {
      const w = join(WORK, name + '-' + k + '.wav');
      ff(['-i', join(S.dir, k + '.webm'), '-af', 'aresample=48000:async=1:first_pts=0', '-ac', '2', '-c:a', 'pcm_s16le', w]);
      const d = +execFileSync(FP, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', w]).toString().trim();
      console.log('  소리 ' + name + ' ' + k + ' ' + d.toFixed(2) + 's (시계 ' + ((S.A.t1[k] - S.A.t0[k]) / 1000).toFixed(2) + 's)');
      S.idx[k] = inputs.length; inputs.push(w);
    }
  });
  const wav = { music: inputs[srcs.main.idx.music], sfx: inputs[srcs.main.idx.sfx] };
  // 6-2. 싱크 재기: 조용한 데서 난 효과음(앞 0.3초가 조용)의 부름 시각 ↔ 녹음에서 소리가 시작된 곳
  const mono = execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-i', wav.sfx, '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const X = new Float32Array(mono.buffer, mono.byteOffset, mono.byteLength / 4), SR = 8000;
  const evs = A.events.filter((e) => e.k === 'play' && e.ok === true);
  const offs = [];
  for (const e of evs) {
    const p = (e.t - A.t0.sfx) / 1000 + ((e.o && e.o.at) || 0);
    const i0 = Math.floor((p - 0.3) * SR), i1 = Math.floor((p + 0.25) * SR); if (i0 < 0 || i1 >= X.length) continue;
    if (evs.some((o) => o !== e && Math.abs(o.t - e.t) < 600)) continue;                      // 가까이 다른 효과음이 있으면 건너뜀
    let pre = 0; for (let i = i0; i < Math.floor((p - 0.08) * SR); i++) pre = Math.max(pre, Math.abs(X[i]));
    if (pre > 0.004) continue;                                                                   // 앞이 조용하지 않음(합성음 · 다른 소리)
    let on = -1; for (let i = Math.floor((p - 0.08) * SR); i < i1; i++) if (Math.abs(X[i]) > 0.02) { on = i; break; }
    if (on < 0) continue;
    offs.push({ name: e.name, ms: Math.round((on / SR - p) * 1000) });
  }
  const sorted = offs.map((o) => o.ms).sort((a, b) => a - b), med = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  soundReport.offsetMs = med; soundReport.checks = offs;
  console.log('  싱크: 조용한 데서 난 효과음 ' + offs.length + '개 · 부름 → 녹음 시작 차이 가운데 ' + med + 'ms (' + offs.map((o) => o.name + ' ' + o.ms).join(', ') + ')');
  const OFF = Math.abs(med) > 20 ? med / 1000 : 0;   // 녹음이 늦게 들리면 그만큼 당겨서 자른다
  // 6-3. 장면마다 같은 구간을 잘라 빠르기 맞춰 이어 붙인다
  const pieces = (track, k) => T.segs.map((s, i) => {   // track = 녹음 줄 이름(music · sfx) · k = 필터 이름 머리(m · s) · 녹음 지연(OFF)은 같은 컴퓨터라 끼운 촬영에도 같게
    const S = (s.src && srcs[s.src]) || srcs.main, inIdx = S.idx[track];
    const st = (s.t0 - S.A.t0[track]) / 1000 + OFF, len = s.outDur * s.speed;
    const tempo = s.speed !== 1 ? `,atempo=${s.speed}` : '';
    return `[${inIdx}:a]atrim=start=${st.toFixed(4)}:duration=${len.toFixed(4)},asetpts=PTS-STARTPTS${tempo},apad=whole_dur=${s.outDur.toFixed(4)},atrim=duration=${s.outDur.toFixed(4)},afade=t=in:d=${JOIN_FADE},afade=t=out:st=${Math.max(0, s.outDur - JOIN_FADE).toFixed(4)}:d=${JOIN_FADE}[${k}${i}]`;
  });
  const n = T.segs.length;
  const fc = [...pieces('music', 'm'), ...pieces('sfx', 's'),
    T.segs.map((_, i) => `[m${i}]`).join('') + `concat=n=${n}:v=0:a=1,volume=${MUSIC_VOL}[M]`,
    T.segs.map((_, i) => `[s${i}]`).join('') + `concat=n=${n}:v=0:a=1,volume=${SFX_VOL}[S]`,
    `[M][S]amix=inputs=2:normalize=0:duration=longest,atrim=duration=${TOTAL.toFixed(4)},afade=t=in:d=${FADE_IN},afade=t=out:st=${(TOTAL - FADE_OUT).toFixed(4)}:d=${FADE_OUT},alimiter=limit=0.89:level=false[mix]`].join(';\n');
  writeFileSync(join(WORK, 'audio-filter.txt'), fc);
  const MIX = join(WORK, 'mix.wav');
  console.log('소리 섞는 중 …');
  ff([...inputs.flatMap((w) => ['-i', w]), '-/filter_complex', join(WORK, 'audio-filter.txt'), '-map', '[mix]', '-ar', '48000', '-c:a', 'pcm_s16le', MIX]);
  // 6-4. 크기 맞추기(loudnorm 두 번: 재고 → 그 값으로 고르게)
  const meas = spawnSync(FF, ['-hide_banner', '-i', MIX, '-af', `loudnorm=I=${LOUD.I}:TP=${LOUD.TP}:LRA=${LOUD.LRA}:print_format=json`, '-f', 'null', '-'], { encoding: 'utf8' });
  const L2 = JSON.parse(meas.stderr.match(/\{[\s\S]*\}/)[0]);   // 잰 값은 stderr 끝에 JSON 으로 나온다
  const norm = `loudnorm=I=${LOUD.I}:TP=${LOUD.TP}:LRA=${LOUD.LRA}:measured_I=${L2.input_i}:measured_TP=${L2.input_tp}:measured_LRA=${L2.input_lra}:measured_thresh=${L2.input_thresh}:offset=${L2.target_offset}:linear=true,aresample=48000`;
  ff(['-i', MIX, '-af', norm, '-t', TOTAL.toFixed(4), '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', AUDIO]);
  console.log('  크기: 섞은 소리 ' + L2.input_i + ' LUFS → 목표 ' + LOUD.I + ' LUFS');
  // 6-5. 부름 기록을 영상 시각으로(장면 안에 든 것만)
  for (const [name, S] of Object.entries(srcs)) for (const e of S.A.events) {
    const s = T.segs.find((x) => (x.src || 'main') === name && e.t >= x.t0 && e.t < x.t0 + x.outDur * x.speed * 1000); soundReport.events++;
    if (!s) continue;
    soundReport.inVideo++;
    soundEvents.push({ t: +(s.outStart + (e.t - s.t0) / 1000 / s.speed).toFixed(2), seg: s.label, k: e.k, name: e.name, ok: e.ok });
  }
} else console.log('  (audio.json 없음 — 소리 없이 만든다)');

/* 7. 영상 + 소리 합치기 (영상은 다시 누르지 않고 그대로) */
for (const [v, out] of [[V_CLEAN_OUT, CLEAN], [V_SUB, SUBBED]]) {
  if (A) ff(['-i', v, '-i', AUDIO, '-map', '0:v', '-map', '1:a', '-c', 'copy', '-t', TOTAL.toFixed(3), '-movflags', '+faststart', out]);
  else ff(['-i', v, '-c', 'copy', '-movflags', '+faststart', out]);
}


/* 7-2. (있으면) 나레이션 음성 섞기: 나레이션음성/<id>.mp3 를 그 줄 start 에 얹고, 나레이션이 나오는 동안 게임 소리를 자동으로 줄인다(덕킹).
   결과 = 시연-나레이션.mp4(자막 구운 판 + 나레이션 + 게임 소리). 음성이 max 보다 길면 경고만(자르지 않는다). 파일이 없으면 건너뜀 */
const NAR_DIR = process.env.NAR_DIR || join(HERE, '나레이션음성'), NARRATED = process.env.NAR_OUT || join(HERE, '시연-나레이션.mp4');
const NAR_VOL = 1.0;
const narHave = A && existsSync(NAR_DIR) ? narLines.filter((l) => existsSync(join(NAR_DIR, l.id + '.mp3'))) : [];
const narWarn = [];
if (narHave.length) {
  console.log('나레이션 음성 ' + narHave.length + ' / ' + narLines.length + '줄 섞는 중 …');
  const args = ['-i', AUDIO];
  narHave.forEach((l) => {
    const p = join(NAR_DIR, l.id + '.mp3'); args.push('-i', p);
    const d = +execFileSync(FP, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p]).toString().trim();
    l.dur = +d.toFixed(2); if (d > l.max + 0.01) narWarn.push(l.id + ' ' + d.toFixed(2) + 's > ' + l.max + 's');
  });
  const ms = (l) => Math.round(l.start * 1000);
  const fc = narHave.map((l, i) => `[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${NAR_VOL},adelay=${ms(l)}|${ms(l)}[n${i}]`)
    .concat([(narHave.length > 1 ? narHave.map((_, i) => `[n${i}]`).join('') + `amix=inputs=${narHave.length}:normalize=0:duration=longest` : '[n0]anull') + `,apad=whole_dur=${TOTAL.toFixed(3)},atrim=duration=${TOTAL.toFixed(3)},asplit=2[nar][key]`,
      '[0:a]aresample=48000[game]',
      '[game][key]sidechaincompress=threshold=0.012:ratio=6:attack=15:release=450[duck]',
      '[duck][nar]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.94:level=false[out]']).join(';\n');
  writeFileSync(join(WORK, 'nar-filter.txt'), fc);
  ff([...args, '-/filter_complex', join(WORK, 'nar-filter.txt'), '-map', '[out]', '-t', TOTAL.toFixed(3), '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', join(WORK, 'nar-mix.m4a')]);
  ff(['-i', V_SUB, '-i', join(WORK, 'nar-mix.m4a'), '-map', '0:v', '-map', '1:a', '-c', 'copy', '-t', TOTAL.toFixed(3), '-movflags', '+faststart', NARRATED]);
  narWarn.forEach((w) => console.log('  ! 음성이 쓸 수 있는 길이(max)보다 김(자르지 않음): ' + w));
} else console.log('  (나레이션 음성 없음 — ' + NAR_DIR.split('/').pop() + '/<id>.mp3 를 넣으면 시연-나레이션.mp4 도 만든다)');

/* 8. 장면표 · 나레이션.md · 나레이션.json · README 장면표 칸 */
const table = scenes.map((sc) => ({ n: sc.n, name: sc.name, what: sc.what || '', start: +sc.start.toFixed(2), end: +sc.end.toFixed(2), len: +(sc.end - sc.start).toFixed(2), segs: sc.segs, nar: sc.nar, narChars: sc.nar.replace(/\s/g, '').length,
  subs: cues.filter((c) => c.scene === sc.n).map((c) => ({ a: +c.a.toFixed(2), z: +c.z.toFixed(2), text: c.text })),
  sounds: soundEvents.filter((e) => e.t >= sc.start && e.t < sc.end).map((e) => e.t.toFixed(2) + ' ' + (e.k === 'play' ? '' : e.k + ':') + e.name + (e.ok === false ? '(합성음)' : '')) }));
writeFileSync(join(HERE, '장면표.json'), JSON.stringify({ total: +TOTAL.toFixed(2), sound: A ? { events: soundReport.events, inVideo: soundReport.inVideo, offsetMs: soundReport.offsetMs, checks: soundReport.checks.length, musicVol: MUSIC_VOL, lufs: LOUD.I } : null, scenes: table }, null, 1));
const sec = (s) => s.toFixed(1) + '초', tm = (s) => mmss(s);
function between(file, tag, body) {
  const p = join(HERE, file); if (!existsSync(p)) return;
  const s = readFileSync(p, 'utf8'), a = '<!-- ' + tag + ' 시작 · make-video.mjs 가 다시 씀 -->', z = '<!-- ' + tag + ' 끝 -->';
  const i = s.indexOf(a), j = s.indexOf(z); if (i < 0 || j < 0) { console.log('  ! ' + file + ' 에 ' + tag + ' 표시가 없음'); return; }
  writeFileSync(p, s.slice(0, i + a.length) + '\n' + body + '\n' + s.slice(j));
}
between('나레이션.md', '나레이션 표', '| # | 시간 | 길이 | 장면 | 나레이션 (읽을 글) | 같은 시간의 자막 |\n|---|---|---|---|---|---|\n' +
  table.map((s) => `| ${s.n} | ${tm(s.start)}–${tm(s.end)} | ${sec(s.len)} | ${s.name} | ${s.nar} | ${s.subs.map((c) => tm(c.a) + ' ' + c.text).join('<br>')} |`).join('\n'));
between('README.md', '장면표', `합계 ${tm(TOTAL)}\n\n| # | 시간 | 장면 | 자막 |\n|---|---|---|---|\n` +
  table.map((s) => `| ${s.n} | ${tm(s.start)}–${tm(s.end)} | ${s.what || s.name} | ${s.subs.map((c) => c.text).join(' / ')} |`).join('\n'));
table.forEach((s) => console.log(String(s.n).padStart(2) + ' ' + mmss(s.start) + '–' + mmss(s.end) + ' (' + s.len.toFixed(1) + 's · 나레이션 ' + s.narChars + '자 = ' + (s.narChars / 5).toFixed(1) + 's · 소리 ' + s.sounds.length + ') ' + s.name));

writeFileSync(join(HERE, '나레이션.json'), JSON.stringify(narLines.map((l) => ({ id: l.id, start: l.start, max: l.max, text: l.text, scene: l.scene })), null, 1) + '\n');
between('나레이션.md', '나레이션 줄', '| id | 시작 | 쓸 수 있는 길이(max) | 예상 길이 | 장면 | 읽을 글 |\n|---|---|---|---|---|---|\n' +
  narLines.map((l) => `| ${l.id} | ${tm(l.start)} | ${l.max.toFixed(1)}초 | ${l.est.toFixed(1)}초 | ${l.scene} | ${l.text} |`).join('\n'));
for (const f of [CLEAN, SUBBED, AUDIO, NARRATED]) if (existsSync(f)) console.log('  ' + f.split('/').pop() + ' ' + (statSync(f).size / 1e6).toFixed(1) + 'MB');
console.log('합계 ' + mmss(TOTAL) + (A ? ' · 소리 부름 ' + soundReport.events + '번 중 영상 안 ' + soundReport.inVideo + '번' : ''));
