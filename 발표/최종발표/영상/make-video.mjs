// make-video.mjs — record.mjs 가 찍은 프레임 + script.mjs(장면 · 나레이션 · 자막) → 영상 셋 · 자막 · 장면표
//   node 발표/최종발표/영상/make-video.mjs [촬영폴더]
// 만드는 것(이 폴더에): 시연-원본.mp4(자막 없음) · 시연-자막.mp4(자막 구움) · 시연.srt · 장면표.json(README · 나레이션.md 의 시간 바탕)
// 이 ffmpeg 에는 subtitles · drawtext 필터가 없다(libass · freetype 없이 빌드) → 자막 줄마다 투명 PNG 를 크롬으로 그려 overlay 로 얹는다.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { SCENES } from './script.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REC = process.argv[2] || '/Users/dasuks/.claude/jobs/df619ec7/tmp/video/rec';
const WORK = join(REC, 'build'); rmSync(WORK, { recursive: true, force: true }); mkdirSync(WORK, { recursive: true });
const FF = '/opt/homebrew/bin/ffmpeg';
const FPS = 30, FADE_IN = 0.5, FADE_OUT = 1.0, END_HOLD = 1.5;   // END_HOLD = 마지막 화면을 더 머무는 초(끝 페이드가 마지막 자막을 먹지 않게)
const T = JSON.parse(readFileSync(join(REC, 'timeline.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (t) => { const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + ',' + String(r).padStart(3, '0'); };
const mmss = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + '.' + Math.floor((t % 1) * 10);

/* 1. 장면(seg) 시간표 */
let t = 0; const seg = {};
T.segs.forEach((s, i) => { const d = s.dur + (i === T.segs.length - 1 ? END_HOLD : 0); seg[s.label] = { start: t, end: t + d }; t += d; });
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
    cues.push({ a, z, text, scene: sc.n, high: pos === "high" });
  });
});
cues.forEach((c, i) => { if (c.z - c.a < 1.0) console.log('  ! 짧은 자막 ' + (c.z - c.a).toFixed(2) + 's: ' + c.text); });

/* 2. 시연.srt */
writeFileSync(join(HERE, '시연.srt'), cues.map((c, i) => (i + 1) + '\n' + fmt(c.a) + ' --> ' + fmt(c.z) + '\n' + c.text + '\n').join('\n'));

/* 3. 깨끗한 영상: 프레임마다 길이(가변) → 30fps 고정 */
const list = [];
T.segs.forEach((s) => s.frames.forEach(([f, d]) => { list.push("file '" + f + "'"); list.push('duration ' + d.toFixed(5)); }));
const lastF = T.segs[T.segs.length - 1].frames.slice(-1)[0][0]; list.push("file '" + lastF + "'"); list.push('duration ' + END_HOLD.toFixed(3)); list.push("file '" + lastF + "'");
writeFileSync(join(WORK, 'frames.txt'), list.join('\n') + '\n');
const CLEAN = join(HERE, '시연-원본.mp4'), SUBBED = join(HERE, '시연-자막.mp4');
const vf = `fps=${FPS},scale=1920:1080:flags=lanczos,fade=t=in:st=0:d=${FADE_IN},fade=t=out:st=${(TOTAL - FADE_OUT).toFixed(3)}:d=${FADE_OUT},format=yuv420p`;
console.log('깨끗한 영상 만드는 중 … ' + TOTAL.toFixed(2) + 's');
execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(WORK, 'frames.txt'), '-vf', vf, '-t', TOTAL.toFixed(3),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', CLEAN], { stdio: 'inherit' });

/* 4. 자막 PNG (크롬으로 그림: 아래 가운데 · 반투명 어두운 띠 · Apple SD Gothic Neo) */
const BAND_H = 360;   // 그림 높이(1080 기준 맨 아래 360px 안에 띠 — 보통은 맨 아래, high 는 스킬 칸 위로)
async function renderSubs() {
  const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const dir = mkdtempSync(join(tmpdir(), 'dl-sub-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--window-size=1920,' + BAND_H, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let port = 0; for (let i = 0; i < 100 && !port; i++) { try { port = +readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0] || 0; } catch (e) { /* */ } if (!port) await sleep(100); }
  let list = null; for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); } catch (e) { await sleep(100); } }
  const ws = new WebSocket(list.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const pend = new Map(); ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg.result); pend.delete(msg.id); } };
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: BAND_H, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  const html = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}body{width:1920px;height:' + BAND_H + 'px;display:flex;align-items:flex-end;justify-content:center}' +
    '.s{margin-bottom:30px;max-width:1500px;padding:14px 38px 16px;border-radius:18px;background:rgba(22,18,38,.72);color:#fff;text-align:center;font:700 46px/1.32 "Apple SD Gothic Neo","AppleSDGothicNeo-Bold",sans-serif;letter-spacing:-.5px;word-break:keep-all;' +
    'text-shadow:0 2px 3px rgba(0,0,0,.55);box-shadow:0 6px 22px rgba(0,0,0,.25)}</style><body><div class="s" id="s"></div>';
  await send('Page.navigate', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent(html) }); await sleep(500);
  for (let i = 0; i < cues.length; i++) {
    const txt = cues[i].text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');
    await send('Runtime.evaluate', { expression: 'var e = document.getElementById("s"); e.innerHTML = ' + JSON.stringify(txt) + '; e.style.marginBottom = "' + (cues[i].high ? 200 : 30) + 'px"; document.fonts.ready.then(function(){ return 1; })', awaitPromise: true });
    await sleep(60);
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(WORK, 'sub' + String(i).padStart(3, '0') + '.png'), Buffer.from(r.data, 'base64'));
  }
  ws.close(); proc.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true });
}
await renderSubs();

/* 5. 자막 구운 영상: 자막 PNG 마다 [그 줄이 끝날 때까지만 도는 그림] → 알파 페이드 → 제 시간에만 overlay */
console.log('자막 구운 영상 만드는 중 … 자막 ' + cues.length + '줄');
const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', CLEAN];
cues.forEach((c, i) => args.push('-loop', '1', '-framerate', String(FPS), '-t', (c.z + 0.4).toFixed(3), '-i', join(WORK, 'sub' + String(i).padStart(3, '0') + '.png')));
const FI = 0.18;   // 살짝 나타나고 사라지게
const fc = cues.map((c, i) => `[${i + 1}:v]format=rgba,fade=t=in:st=${c.a.toFixed(3)}:d=${FI}:alpha=1,fade=t=out:st=${(c.z - FI).toFixed(3)}:d=${FI}:alpha=1[s${i}]`)
  .concat(cues.map((c, i) => `[${i === 0 ? '0:v' : 'v' + i}][s${i}]overlay=0:${1080 - BAND_H}:eof_action=pass:enable='between(t,${c.a.toFixed(3)},${c.z.toFixed(3)})'${i === cues.length - 1 ? ',format=yuv420p[out]' : '[v' + (i + 1) + ']'}`)).join(';\n');
writeFileSync(join(WORK, 'filter.txt'), fc);
args.push('-/filter_complex', join(WORK, 'filter.txt'), '-map', '[out]', '-t', TOTAL.toFixed(3), '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', SUBBED);
execFileSync(FF, args, { stdio: 'inherit' });

/* 6. 장면표 (README · 나레이션.md 가 읽는다) */
const table = scenes.map((sc) => ({ n: sc.n, name: sc.name, start: +sc.start.toFixed(2), end: +sc.end.toFixed(2), len: +(sc.end - sc.start).toFixed(2), segs: sc.segs, nar: sc.nar, narChars: sc.nar.replace(/\s/g, '').length,
  subs: cues.filter((c) => c.scene === sc.n).map((c) => ({ a: +c.a.toFixed(2), z: +c.z.toFixed(2), text: c.text })) }));
writeFileSync(join(HERE, '장면표.json'), JSON.stringify({ total: +TOTAL.toFixed(2), scenes: table }, null, 1));
table.forEach((s) => console.log(String(s.n).padStart(2) + ' ' + mmss(s.start) + '–' + mmss(s.end) + ' (' + s.len.toFixed(1) + 's · 나레이션 ' + s.narChars + '자 = ' + (s.narChars / 5).toFixed(1) + 's) ' + s.name));
console.log('합계 ' + mmss(TOTAL) + ' → ' + CLEAN + ' · ' + SUBBED);
