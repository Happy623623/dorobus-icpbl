// make-video.mjs — record.mjs 가 찍은 프레임 · 소리 + script.mjs(장면 · 나레이션 줄 = 자막 줄) → 영상 · 소리 · 자막 · 장면표
//   node 발표/최종발표/영상/make-video.mjs [촬영폴더]
// 만드는 것(이 폴더에): 시연-원본.mp4(자막 없음) · 시연-자막.mp4(자막 구움) — 둘 다 확대 · 장 카드 · 흐름 바 · 소리(AAC) 포함
//   · 시연-소리.m4a(소리만, 나레이션과 섞을 때) · 시연.srt · 장면표.json · 나레이션.json(녹음할 줄 · 다시 녹음할 줄 표시) · 나레이션.md 와 README.md 의 표 칸(표시 사이만 다시 씀)
//   · (나레이션음성/<id>.mp3 가 있으면) 시연-나레이션.mp4 = 자막 구운 판 + 나레이션 + 게임 소리(나레이션 동안 게임 소리를 줄임)
// 이 ffmpeg 에는 subtitles · drawtext 필터가 없다(libass · freetype 없이 빌드) → 자막 줄 · 장 카드 · 흐름 바를 투명 PNG 로 크롬에서 그려 overlay 로 얹는다.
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
const FPS = 30, FADE_IN = 0.5, FADE_OUT = 1.0, END_HOLD = 1.2;   // END_HOLD = 마지막 화면(전경)을 더 머무는 초(끝 페이드가 마지막 자막 · 제목을 먹지 않게)
const MUSIC_VOL = 0.6, SFX_VOL = 1.0, JOIN_FADE = 0.05, LOUD = { I: -19, TP: -1.5, LRA: 11 };   // 배경음 조금 작게 · 이음매 페이드(초) · 목표 크기(LUFS)
// 촬영 폴더 여럿: rec8 = 본 촬영(확대 열쇠 · 싱크 기준) · recq = O · X 퀴즈 다시 찍음(12/12) · reci = 섬 높이서 → 내 캐릭터 · 미니게임 모음(12/14) · recm = 한 달 뒤 · 순위 · 겨울(12/14).
//   script.mjs 의 장면마다 segs 조각(촬영 · 장면 이름 · from ~ to 초)을 이어 붙여 영상 시간표를 만든다 — 같은 장면을 잘라 가운데 기다림을 빼거나, 다른 촬영 장면을 끼워도 된다(영균 12/14)
const VID = dirname(REC);
const RECS = { rec8: REC, recq: join(VID, 'recq'), reci: join(VID, 'reci'), recm: join(VID, 'recm'), recm2: join(VID, 'recm2'), recm3: join(VID, 'recm3') };   // recm3 = 섬에서 스킬 써 보기를 가리는 것 없는 광장에서 다시(영균 12/14 3차)   // recm2 = 섬에서 스킬 다시 · 한 달 뒤(시간 흐름 · 토벌 소식) · 이상 현상이 관람차로 옮겨 가며 겨울(영균 12/14 2차)
const TLS = {};
const tlOf = (r) => { if (!RECS[r]) throw new Error('모르는 촬영: ' + r); return TLS[r] || (TLS[r] = JSON.parse(readFileSync(join(RECS[r], 'timeline.json'), 'utf8'))); };
const T = tlOf('rec8');   // 확대 열쇠(zooms) · 화면 크기 기준
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ff = (args) => execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 30 });
const fmt = (t) => { const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + ',' + String(r).padStart(3, '0'); };
const mmss = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + '.' + Math.floor((t % 1) * 10);

/* 1. 나레이션 줄(먼저 — 장면 길이를 나레이션에 맞추려고). script.mjs 의 nar 한 줄 = 음성 파일 하나(나레이션음성/<id>.mp3) = 화면 자막 한 줄(글은 script.mjs 한 곳에만).
   줄 = 글 하나, 또는 { text: 화면 글, say: 소리 내어 읽을 글(없으면 text), pos: 'high' }. id = 장면 순서대로 01, 02, …
   나레이션음성/녹음한글.json = { id: 그 mp3 를 만들 때 읽은 글 }. 읽을 글(say)이 녹음한 글과 다르거나 mp3 가 없으면 '다시 녹음할 줄' — 그 mp3 는 길이 셈 · 섞기에 쓰지 않는다.
   길이 = 녹음 길이(있으면) · 없으면 1초 CPS 글자(띄어쓰기 뺌)로 어림 */
const CPS = 5.5;
const nlen = (x) => x.replace(/\s/g, '').length;
const NAR_DIR = process.env.NAR_DIR || join(HERE, '나레이션음성'), NARRATED = process.env.NAR_OUT || join(HERE, '시연-나레이션.mp4');
const RECORDED_F = join(NAR_DIR, '녹음한글.json');
const recorded = existsSync(RECORDED_F) ? JSON.parse(readFileSync(RECORDED_F, 'utf8')) : {};
const narLines = [];
SCENES.forEach((sc, si) => {
  if (!Array.isArray(sc.nar) || !sc.nar.length) throw new Error((si + 1) + '번 장면: nar 는 줄 목록이어야 한다');
  sc.nar.map((x) => (typeof x === 'string' ? { text: x } : x)).forEach((x) => {
    // text 안의 '\n' = 자막을 거기서 접는다(자동 접기 대신) · at = 장면 시작에서 몇 초 뒤에 말하기 시작(화면 사건에 맞출 때) — Codex 아스트라 검수 12/14
    const flat = x.text.replace(/\n/g, ' ');
    const l = { id: String(narLines.length + 1).padStart(2, '0'), scene: si + 1, text: flat, brk: x.text.includes('\n') ? x.text.split('\n') : null, say: x.say || flat, high: x.pos === 'high', at: x.at };
    const p = join(NAR_DIR, l.id + '.mp3');
    l.file = existsSync(p) ? p : null;
    l.rerecord = !l.file || recorded[l.id] !== l.say;
    if (l.file && !l.rerecord) l.dur = +(+execFileSync(FP, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p]).toString().trim()).toFixed(2);
    l.est = +(l.dur != null ? l.dur : nlen(l.say) / CPS).toFixed(2);
    narLines.push(l);
  });
});
const redo = narLines.filter((l) => l.rerecord);
console.log('다시 녹음할 줄: ' + (redo.length ? redo.map((l) => l.id).join(', ') : '없음'));
redo.forEach((l) => console.log('  ' + l.id + ' (' + (l.file ? '읽을 글이 녹음한 글과 다름' : 'mp3 없음') + ') 읽을 글: ' + l.say));
narLines.filter((l) => /[A-Za-z]/.test(l.say)).forEach((l) => console.log('  ! 읽을 글에 영어 글자가 있음 — 읽는 법을 say 에 한글로: ' + l.id + ' ' + l.say));
const LEAD = 0.35, GAP = 0.3, TAIL = 0.5, MIN_GAP = 0.2;   // MIN_GAP = 줄 사이 가장 짧은 숨(Codex 아스트라 검수 12/14: 0.25 미만이면 빠듯)   // 장면 시작 → 첫 줄 · 줄 사이 · 마지막 줄 → 장면 끝(초)
const needOf = (si) => { const ls = narLines.filter((l) => l.scene === si + 1); return LEAD + ls.reduce((a, l) => a + l.est, 0) + GAP * (ls.length - 1) + TAIL; };

/* 2. 장면(조각) 시간표. 조각 = 촬영 장면의 from ~ to(초) 프레임 · 소리. speed 배로 빠르게(프레임 길이 ÷ speed · 소리 atempo).
   멈춘 장면(still) · 나레이션보다 짧은 장면의 채움(pad) = 그 프레임 하나를 멈춤(소리 조용). 마지막 조각 뒤 END_HOLD 만큼 마지막 화면이 더 머문다 */
let segN = 0;
function pieceOf(ref, k) {
  const r = typeof ref === 'string' ? { rec: 'rec8', label: ref } : { rec: 'rec8', ...ref };
  const S = tlOf(r.rec).segs.find((x) => x.label === r.label); if (!S) throw new Error('촬영에 없는 장면: ' + r.rec + '/' + r.label);
  const a = r.from || 0, b = Math.min(r.to != null ? r.to : S.dur, S.dur);
  const frames = []; let t = 0;
  for (const [f, d] of S.frames) { const o = Math.min(t + d, b) - Math.max(t, a); if (o > 1e-4) frames.push([f, o / k]); t += d; if (t >= b) break; }
  return { label: r.label + '#' + (++segN), rec: r.rec, speed: S.speed * k, dur: (b - a) / k, t0: S.t0 + a * S.speed * 1000, t1: S.t0 + b * S.speed * 1000, frames };
}
const stillOf = (rec, frame, tw, d) => ({ label: 'still#' + (++segN), rec, still: true, speed: 1, dur: d, t0: tw, t1: tw, frames: [[frame, d]] });
const SEGS = [];
const scenes = SCENES.map((sc, si) => {
  const need = needOf(si), segs = [];
  if (sc.still) {
    const S = tlOf(sc.still.rec).segs.find((x) => x.label === sc.still.label); if (!S) throw new Error('멈춘 장면 촬영 없음: ' + sc.still.label);
    const at = sc.still.at === 'last' ? S.dur : sc.still.at === 'first' || sc.still.at == null ? 0 : +sc.still.at;   // at = 'first' · 'last' · 그 촬영 장면 안의 초
    let fr = S.frames[0][0], acc = 0; for (const [f, d] of S.frames) { fr = f; if (acc + d >= at) break; acc += d; }
    segs.push(stillOf(sc.still.rec, fr, Math.min(S.t1 - 60, S.t0 + at * S.speed * 1000), Math.max(sc.hold || 0, need)));
  } else {
    (sc.segs || []).forEach((ref) => segs.push(pieceOf(ref, sc.speed || 1)));
    const len = segs.reduce((a, s) => a + s.dur, 0), last = segs[segs.length - 1];
    if (need > len + 0.05) { const fill = stillOf(last.rec, last.frames[last.frames.length - 1][0], last.t1 - 60, need - len); fill.fill = true; segs.push(fill); console.log('  채움: ' + (si + 1) + '번 ' + sc.name + ' 마지막 화면 ' + (need - len).toFixed(2) + 's 멈춤(나레이션 ' + need.toFixed(1) + 's > 촬영 ' + len.toFixed(1) + 's)'); }
  }
  if (sc.mute) segs.forEach((s) => { s.mute = true; });
  if (sc.bed) segs.forEach((s) => { s.bed = true; });
  segs.forEach((s) => SEGS.push(s));
  return { ...sc, n: si + 1, segList: segs };
});
let t = 0;
SEGS.forEach((s, i) => { const d = s.dur + (i === SEGS.length - 1 ? END_HOLD : 0); s.outStart = t; s.outDur = d; t += d; });
const TOTAL = t;
scenes.forEach((sc) => { sc.start = sc.segList[0].outStart; const l = sc.segList[sc.segList.length - 1]; sc.end = l.outStart + l.outDur; });

/* 2-2. 줄 놓기: 장면 안에 고르게(빠듯하면 장면 시작 직후부터, 앞 장면 줄이 넘쳐 오면 그 뒤로).
   start = 말하기 시작하는(= 자막이 뜨는) 영상 시각 · max = 다음 줄 시작까지 쓸 수 있는 길이 */
let prevEnd = 0;
scenes.forEach((sc) => {
  const ls = narLines.filter((l) => l.scene === sc.n);
  sc.narText = ls.map((x) => x.text).join(' ');
  const tot = ls.reduce((a, l) => a + l.est, 0);
  const tight = tot + GAP * ls.length > sc.end - sc.start - 0.5;
  const s0 = Math.max(sc.start + (tight ? 0.05 : LEAD), prevEnd + MIN_GAP), win = sc.end - 0.15 - s0;
  const gap = ls.length > 1 ? Math.max(MIN_GAP, Math.min(1.0, (win - tot) / ls.length)) : 0;
  if (tot + gap * (ls.length - 1) > win + 0.05) console.log('  ! 나레이션이 장면보다 김(다음 장면으로 조금 넘침): ' + sc.n + '번 ' + tot.toFixed(1) + 's / ' + win.toFixed(1) + 's');
  let tt = s0;
  ls.forEach((l) => { if (l.at != null) tt = Math.max(tt, sc.start + l.at, prevEnd + MIN_GAP); l.start = +tt.toFixed(2); prevEnd = tt + l.est; tt += l.est + gap; });
});
narLines.forEach((l, i) => { const nx = narLines[i + 1]; l.max = +((nx ? nx.start : TOTAL - 0.3) - l.start).toFixed(2); });

/* 1-4. 자막 = 나레이션 줄마다 하나, 같은 글(text). start 에 뜨고 음성 길이 + SUB_TAIL(음성이 없으면 max)까지 — 다음 줄 시작 − 0.1 을 넘지 않게.
   FOLD 글자(띄어쓰기 포함, 46px 글꼴로 약 1,100px)보다 길면 두 줄로 접는다. 접는 자리 = 띄어쓰기 중에서
   (짧은 쪽이 전체의 1/4 이상인 것만) ① 쉼표 뒤 ② 이어 주는 말끝(-면 · -고 · -며 · -서) 뒤 ③ 그 밖 — 같은 순위면 가운데에 가까운 곳.
   한 글자 낱말 사이(예: Q W E R)에서는 접지 않는다 */
const SUB_TAIL = 0.3, SUB_MIN = 1.2, FOLD = 28;
function fold(s) {
  if (s.length <= FOLD) return [s];
  let best = -1, score = 1e9;
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== ' ' || Math.min(i, s.length - i - 1) < s.length / 4) continue;
    const prev = s.slice(0, i).split(' ').pop(), next = s.slice(i + 1).split(' ')[0];
    if (prev.length === 1 && next.length === 1) continue;
    const rank = prev.endsWith(',') ? 0 : /[면고며서]$/.test(prev) ? 1 : 2;
    const v = rank * 1000 + Math.abs(i - (s.length - i - 1)); if (v < score) { score = v; best = i; }
  }
  return best < 0 ? [s] : [s.slice(0, best), s.slice(best + 1)];
}
const cues = narLines.map((l, i) => {
  const nx = narLines[i + 1], lim = nx ? nx.start - 0.1 : TOTAL - 0.3;
  const want = l.dur != null ? l.dur + SUB_TAIL : l.max;
  return { id: l.id, a: l.start, z: Math.min(lim, l.start + Math.max(want, SUB_MIN)), text: l.text, lines: l.brk || fold(l.text), scene: l.scene, high: l.high };
});
cues.forEach((c) => { if (c.z - c.a < 1.0) console.log('  ! 짧은 자막 ' + (c.z - c.a).toFixed(2) + 's: ' + c.text); });

/* 2. 시연.srt */
writeFileSync(join(HERE, '시연.srt'), cues.map((c, i) => (i + 1) + '\n' + fmt(c.a) + ' --> ' + fmt(c.z) + '\n' + c.lines.join('\n') + '\n').join('\n'));

/* 3. 깨끗한 영상(소리 없음, 작업 폴더): 프레임마다 길이(가변) → 30fps 고정 → 확대(장면마다 1 배에서 시작) */
const list = [];
SEGS.forEach((s) => s.frames.forEach(([f, d]) => { list.push("file '" + f + "'"); list.push('duration ' + d.toFixed(5)); }));
const lastF = SEGS[SEGS.length - 1].frames.slice(-1)[0][0]; list.push("file '" + lastF + "'"); list.push('duration ' + END_HOLD.toFixed(3)); list.push("file '" + lastF + "'");
writeFileSync(join(WORK, 'frames.txt'), list.join('\n') + '\n');
const CLEAN = join(HERE, '시연-원본.mp4'), SUBBED = join(HERE, '시연-자막.mp4'), AUDIO = join(HERE, '시연-소리.m4a');
const V_CLEAN = join(WORK, 'clean-v.mp4'), V_SUB = join(WORK, 'sub-v.mp4');
const X264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-profile:v', 'high', '-pix_fmt', 'yuv420p'];
// 컴퓨터 시계(ms) → 영상 시각(초). 잘라 낸 틈이면 null
// 확대 열쇠는 본 촬영(rec8)에만 있다 — 그 촬영 조각(멈춤 아님) 안에 든 열쇠만 영상 시각으로 옮긴다(잘라 낸 구간 · 다른 촬영 조각에는 안 걸림)
const outT = (tw) => { const s = SEGS.find((x) => x.rec === 'rec8' && !x.still && tw >= x.t0 - 1 && tw <= x.t1 + 1); return s ? s.outStart + Math.max(0, tw - s.t0) / 1000 / s.speed : null; };
// 확대 열쇠 장면: 장면 시작마다 1 배(바로), 그다음 촬영 때 적은 zoomOn · zoomOff(부드럽게, ramp 초)
const PX = 1920 / ((T.css && T.css[0]) || 1280);   // CSS 좌표 → 영상 픽셀
const keys = [];
SEGS.forEach((s) => keys.push({ at: s.outStart, z: 1, cx: 960, cy: 540, ramp: 0 }));
(T.zooms || []).forEach((zm) => { const at = outT(zm.t); if (at == null) return; keys.push({ at, z: zm.z, cx: zm.cx != null ? zm.cx * PX : null, cy: zm.cy != null ? zm.cy * PX : null, ramp: zm.ramp || 0.7 }); });
// 장면 확대(zoom): 장면 시작에서 at 초 뒤에 z 배로 — 촬영 때 확대 열쇠를 안 적은 장면도 영상에서 당긴다(영균 12/14 '스킬이 잘 보이게 확대')
scenes.forEach((sc) => (sc.zoom || []).forEach((zm) => keys.push({ at: sc.start + zm.at, z: zm.z, cx: zm.cx, cy: zm.cy, ramp: zm.ramp || 0.7 })));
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
const zoomN = keys.filter((k) => k.z > 1.001).length;
const vfz = zoomN ? `scale=w='trunc(1920*(${ZE})/2)*2':h='trunc(1080*(${ZE})/2)*2':eval=frame:flags=bicubic,crop=1920:1080:x='clip((${XE})*iw/1920-960,0,iw-1920)':y='clip((${YE})*ih/1080-540,0,ih-1080)',` : '';
// 색 보정(장면 grade): winter = 밝게 · 채도 낮게 · 푸르게 — 게임의 겨울(눈 · 색)이 약해서 영상에서 더 하얗고 차갑게(영균 12/14 '겨울 맵으로 바뀌는 느낌')
const GRADE = { winter: 'eq=brightness=0.08:contrast=0.9:saturation=0.35:gamma=1.12,colorbalance=rs=-0.07:bs=0.12:rm=-0.05:bm=0.1:bh=0.06' };
const vfg = scenes.filter((sc) => sc.grade).map((sc) => GRADE[sc.grade.kind].split(',').map((f) => f + `:enable='between(t,${(sc.start + (sc.grade.from || 0)).toFixed(3)},${sc.end.toFixed(3)})'`).join(',') + ',').join('');
writeFileSync(join(WORK, 'video-filter.txt'), `[0:v]fps=${FPS},scale=1920:1080:flags=lanczos,${vfz}${vfg}fade=t=in:st=0:d=${FADE_IN},fade=t=out:st=${(TOTAL - FADE_OUT).toFixed(3)}:d=${FADE_OUT},format=yuv420p[v]`);
console.log('영상 만드는 중 … ' + TOTAL.toFixed(2) + 's · 확대 ' + zoomN + '번');
ff(['-f', 'concat', '-safe', '0', '-i', join(WORK, 'frames.txt'), '-/filter_complex', join(WORK, 'video-filter.txt'), '-map', '[v]', '-t', TOTAL.toFixed(3), ...X264, V_CLEAN]);

/* 4. 덧그림 PNG (크롬으로 그림) — 자막(아래 가운데 · 반투명 어두운 띠) · 장 카드(위 가운데, 덱의 장 이름 + 작은 순환 도식) · 끝 카드
   · 흐름 바(오른쪽 위, 영상 내내 — 시작 · ① 미니게임 · ② 스킬 · ③ 토벌 · ④ 보상, 지금 칸만 주황). 모두 확대한 뒤에 얹어서 확대와 상관없이 제자리 · 제 크기 */
const BAND_H = 360;   // 자막 그림 높이(1080 기준 맨 아래 360px 안에 띠 — 보통은 맨 아래, high 는 스킬 칸 위로)
const items = cues.map((c, i) => ({ kind: 'sub', a: c.a, z: c.z, y: 1080 - BAND_H, h: BAND_H, png: join(WORK, 'sub' + String(i).padStart(3, '0') + '.png'), c }));
const lineCue = (sc, i) => cues.filter((c) => c.scene === sc.n)[i];
const lineSpan = (sc, i) => { const cs = cues.filter((c) => c.scene === sc.n), c = cs[i], nx = cs[i + 1]; return { a: i === 0 ? sc.start + 0.1 : c.a - 0.05, z: nx ? nx.a - 0.05 : sc.end - 0.05 }; };
scenes.forEach((sc) => { if (sc.chapter) items.push({ kind: 'chapter', a: sc.start + 0.15, z: Math.min(sc.end - 0.1, sc.start + 2.9), y: 0, h: 1080, png: join(WORK, 'chap' + sc.n + '.png'), c: sc.chapter }); });
scenes.forEach((sc) => { if (sc.titleCard) items.push({ kind: 'title', a: sc.start + 0.1, z: sc.end - 0.2, y: 0, h: 1080, png: join(WORK, 'title' + sc.n + '.png'), c: sc.titleCard }); });   // 제목 카드(멈춘 장면 내내)
// 줄마다 밝힐 네모(marks): 그 줄 시작 ~ 다음 줄 시작. dim = 나머지 어둡게(화면 칸 설명) — 영균 12/14
scenes.forEach((sc) => (sc.marks || []).forEach((m, k) => { if (!lineCue(sc, m.line)) return; const sp = lineSpan(sc, m.line); items.push({ kind: 'mark', a: sp.a, z: sp.z, y: 0, h: 1080, png: join(WORK, 'mark' + sc.n + '-' + k + '.png'), c: m, fin: 0.2, fout: 0.15 }); }));
// 순환 정리 카드(endCard): 줄마다 순환 그림의 칸 하나씩 불(steps) — 첫 줄에만 서서히 나타나고 마지막 줄 끝에 사라진다(영균 12/14 '마지막에 구조 정리')
//   카드 넷(① 미니게임 · ② 스킬 · ③ 토벌 · ④ 보상)이 한 줄 — 줄마다 그 줄 길이를 나눠 차례로 불(steps[줄] = [칸 번호 · 'loop1' · 'loop2']), loop = ④에서 ①로 돌아가는 화살표(영균 12/14)
scenes.forEach((sc) => { if (!sc.endCard) return; const st = sc.endCard.steps || [[1]]; let k = 0;
  st.forEach((states, i) => { if (!lineCue(sc, i)) return; const sp = lineSpan(sc, i), lastI = i === st.length - 1, a0 = i === 0 ? sc.start + 0.1 : sp.a, z0 = lastI ? sc.end - 0.05 : sp.z;
    const c = lineCue(sc, i), talk = Math.max(0.6, Math.min(z0, c.z) - a0), step = talk / states.length;
    states.forEach((cur, j) => { const lastJ = lastI && j === states.length - 1;
      items.push({ kind: 'cards', a: a0 + j * step, z: lastJ ? z0 : a0 + (j + 1) * step, y: 0, h: 1080, png: join(WORK, 'end' + (k++) + '.png'), c: { ...sc.endCard, cur }, fin: i === 0 && j === 0 ? 0.35 : 0, fout: lastJ ? 0.4 : 0 }); });
    // 줄 끝 ~ 다음 줄 시작 사이도 마지막 불을 유지
    const last = items[items.length - 1]; if (!lastI) last.z = z0; }); });
// 마지막 전경 위 큰 제목(banner) · 눈송이(snow, 두 겹이 다른 빠르기로 떨어짐)
scenes.forEach((sc) => { if (sc.banner) items.push({ kind: 'banner', a: sc.start + 0.6, z: TOTAL - 0.05, y: 0, h: 1080, png: join(WORK, 'banner' + sc.n + '.png'), c: sc.banner, fin: 1.0, fout: 0 }); });
const snowSc = scenes.filter((sc) => sc.snow);
if (snowSc.length) { const a = snowSc[0].start + (snowSc[0].snow.from || 0), z = snowSc[snowSc.length - 1].end;
  [{ seed: 1, n: 90, r: [3, 7], v: 70 }, { seed: 2, n: 55, r: [6, 12], v: 130 }].forEach((L, k) => items.push({ kind: 'snow', a, z, y: 0, h: 2160, yExpr: `-1080+mod((t-${a.toFixed(3)})*${L.v},1080)`, png: join(WORK, 'snow' + k + '.png'), c: L, fin: 0.8, fout: 0.3 })); }
// 흐름 바: 장면의 chapter.n(없으면 앞 장면 값)이 같고 자리(navRight)가 같은 장면끼리 한 그림. nav: false 인 장면(인트로 · 순환 정리 · 전경)에선 숨김.
//   자리 = 위 가운데(오른쪽 위 보스 칸을 가리지 않게, 영균 12/14) · 토벌 화면만 오른쪽 위(위 가운데에 보스 체력 줄)
const NODES = ['미니게임', '스킬', '토벌', '보상'], NAV = ['시작', ...NODES.map((x, i) => '①②③④'[i] + ' ' + x)], NAV_H = 100;
const navSpans = []; let navN = 0;
scenes.forEach((sc) => { if (sc.chapter) navN = sc.chapter.n; if (sc.nav === false) { navSpans.push(null); return; } const right = !!sc.navRight, last = navSpans[navSpans.length - 1];
  if (last && last.n === navN && last.right === right) last.z = sc.end; else navSpans.push({ n: navN, right, a: sc.start, z: sc.end }); });
navSpans.forEach((s, i) => { if (!s) return; const first = !navSpans[i - 1], last = !navSpans[i + 1];
  items.push({ kind: 'nav', a: first ? Math.max(FADE_IN, s.a) : s.a, z: s.z, y: 0, h: NAV_H, png: join(WORK, 'nav' + i + '.png'), c: { n: s.n, right: s.right }, fin: first ? 0.4 : 0, fout: last ? 0.3 : 0 }); });
function loopSVG(cur, size, arrow) {   // 네 칸 순환 도식: ① 위 · ② 오른쪽 · ③ 아래 · ④ 왼쪽, 지금 칸만 불
  const R = size * 0.36, c = size / 2, nr = size * 0.15, pos = [[c, c - R], [c + R, c], [c, c + R], [c - R, c]];
  const nodes = pos.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${nr}" fill="${cur === i + 1 ? '#ff8a3d' : '#efeaf8'}" stroke="${cur === i + 1 ? '#ff8a3d' : '#cfc6e6'}" stroke-width="3"/><text x="${x}" y="${y + nr * 0.38}" text-anchor="middle" font-size="${nr * 1.05}" font-weight="800" fill="${cur === i + 1 ? '#fff' : '#8a80a8'}">${i + 1}</text>`).join('');
  const arc = arrow ? `<path d="M ${pos[3][0] + nr * 0.4} ${pos[3][1] - nr * 1.05} A ${R} ${R} 0 0 1 ${pos[0][0] - nr * 1.05} ${pos[0][1] + nr * 0.4}" fill="none" stroke="#ff8a3d" stroke-width="7" stroke-linecap="round" marker-end="url(#ah)"/>` : '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><defs><marker id="ah" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 Z" fill="#ff8a3d"/></marker></defs><circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="#d9d1ee" stroke-width="5" stroke-dasharray="10 9"/>${arc}${nodes}</svg>`;
}
// 순환 정리 카드 넷 — 덱 색(주황 #ff8a3d · 보라 남색 #211a38) · 지금 칸만 주황 테두리 · 빛, 지난 칸은 보통, 아직 안 온 칸은 흐리게(영균 12/14)
const CARD4 = [
  { t: '미니게임', s: '스킬 열기 · 스킬 레벨 ↑', svg: '<rect x="6" y="18" width="52" height="30" rx="15" fill="none" stroke="currentColor" stroke-width="5"/><path d="M19 27v12M13 33h12" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><circle cx="42" cy="29" r="3.5" fill="currentColor"/><circle cx="49" cy="36" r="3.5" fill="currentColor"/>' },
  { t: '스킬', s: '도감에서 4개 장착', svg: '<path d="M10 12h18a6 6 0 0 1 6 6v34a5 5 0 0 0-5-5H10z M54 12H36a6 6 0 0 0-6 6v34a5 5 0 0 1 5-5h19z" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>' },
  { t: '토벌', s: '친구 · 섬 모두와 월드 보스', svg: '<path d="M14 50 44 20M44 20l6-6 4 4-6 6M38 14l12 12M18 40l6 6M12 52l6-6" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>' },
  { t: '보상', s: '경험치 · 치장 → 더 강하게', svg: '<rect x="10" y="26" width="44" height="26" rx="4" fill="none" stroke="currentColor" stroke-width="5"/><rect x="7" y="18" width="50" height="10" rx="3" fill="none" stroke="currentColor" stroke-width="5"/><path d="M32 18v34M32 18c-4-10-16-10-12-2 2 3 8 2 12 2c4 0 10 1 12-2 4-8-8-8-12 2" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>' }];
function cardsHTML(c) {
  const lit = typeof c.cur === 'number' ? c.cur : 4, loop = c.cur === 'loop1' ? 1 : c.cur === 'loop2' ? 2 : 0;
  const W = 330, G = 70, X0 = (1920 - (4 * W + 3 * G)) / 2, cy = 470;
  const card = (d, i) => { const n = i + 1, on = n === lit || (loop === 2 && n === 1), past = n < lit && !on, fut = n > lit;
    return `<div style="position:absolute;left:${X0 + i * (W + G)}px;top:${cy - 170}px;width:${W}px;height:340px;box-sizing:border-box;border-radius:30px;background:#fff;border:${on ? 7 : 3}px solid ${on ? '#ff8a3d' : '#ddd5ef'};box-shadow:${on ? '0 0 40px 10px rgba(255,138,61,.55),' : ''}0 14px 40px rgba(20,12,50,.3);transform:scale(${on ? 1.08 : 1});opacity:${fut ? 0.5 : 1};display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:${FONT};text-align:center">` +
      `<div style="position:absolute;top:18px;left:20px;width:52px;height:52px;border-radius:50%;background:${on ? '#ff8a3d' : '#efeaf8'};color:${on ? '#fff' : '#8a80a8'};font:800 30px/52px ${FONT}">${n}</div>` +
      `<svg width="104" height="104" viewBox="0 0 64 64" style="color:${on ? '#ff7a2a' : past ? '#5f5680' : '#a49cc0'}">${d.svg}</svg>` +
      `<div style="font:800 46px/1.2 ${FONT};color:#211a38;margin-top:10px;letter-spacing:-1px">${esc(d.t)}</div><div style="font:700 25px/1.3 ${FONT};color:#6b6385;margin-top:8px;padding:0 16px;word-break:keep-all">${esc(d.s)}</div></div>`; };
  const arrows = [0, 1, 2].map((i) => { const x = X0 + (i + 1) * W + i * G + G / 2; return `<div style="position:absolute;left:${x - 24}px;top:${cy - 34}px;font:800 56px/1 ${FONT};color:${i + 1 < lit || loop ? '#ff8a3d' : '#cfc6e6'}">→</div>`; }).join('');
  // ④ 아래에서 ① 아래로 돌아오는 화살표 — loop1 = 반쯤 그려짐, loop2 = 끝까지 + ① 불
  const xa = X0 + 3 * (W + G) + W / 2, xb = X0 + W / 2, yb = cy + 190, len = 1600;
  const back = loop ? `<svg width="1920" height="1080" style="position:absolute;left:0;top:0"><defs><marker id="ah4" markerWidth="5" markerHeight="5" refX="2.5" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" fill="#ff8a3d"/></marker></defs><path d="M ${xa} ${yb} C ${xa} ${yb + 150}, ${xb} ${yb + 150}, ${xb} ${yb + 8}" fill="none" stroke="#ff8a3d" stroke-width="10" stroke-linecap="round" stroke-dasharray="${len}" stroke-dashoffset="${loop === 1 ? len * 0.55 : 0}" ${loop === 2 ? 'marker-end="url(#ah4)"' : ''}/></svg>` +
    `<div style="position:absolute;left:0;right:0;top:${yb + 136}px;text-align:center;font:800 34px/1.2 ${FONT};color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.6);opacity:${loop === 2 ? 1 : 0.0}">${esc(c.title || '')}</div>` : '';
  return `<div style="position:absolute;inset:0;background:rgba(14,10,30,.6)"><div style="position:absolute;left:0;right:0;top:232px;text-align:center;font:800 40px/1.2 ${FONT};color:#ffb27a;letter-spacing:-.5px;text-shadow:0 2px 8px rgba(0,0,0,.5)">${esc(c.eyebrow || '순환 구조')}</div>${CARD4.map(card).join('')}${arrows}${back}</div>`;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');
const FONT = "'Apple SD Gothic Neo','AppleSDGothicNeo-Bold',sans-serif";   // style="..." 안에 들어가니 작은따옴표로(큰따옴표면 속성이 끊긴다)
function itemHTML(it) {
  if (it.kind === 'sub') return `<div style="position:absolute;left:0;right:0;bottom:${it.c.high ? 200 : 30}px;display:flex;justify-content:center"><div style="max-width:1500px;padding:14px 38px 16px;border-radius:18px;background:rgba(22,18,38,.72);color:#fff;text-align:center;font:700 46px/1.32 ${FONT};letter-spacing:-.5px;word-break:keep-all;text-shadow:0 2px 3px rgba(0,0,0,.55);box-shadow:0 6px 22px rgba(0,0,0,.25)">${it.c.lines.map(esc).join('<br>')}</div></div>`;
  if (it.kind === 'nav') return `<div style="position:absolute;top:14px;${it.c.right ? 'right:18px' : 'left:50%;transform:translateX(-50%)'};display:flex;align-items:center;gap:2px;padding:5px;border-radius:999px;background:rgba(255,255,255,.92);box-shadow:0 4px 16px rgba(20,12,50,.25)">` +
    NAV.map((x, i) => (i ? `<span style="font:800 18px/1 ${FONT};color:#c6bddc;padding:0 1px">›</span>` : '') + `<span style="padding:6px 13px 7px;border-radius:999px;font:800 21px/1.1 ${FONT};letter-spacing:-.4px;white-space:nowrap;${i === it.c.n ? 'background:#ff8a3d;color:#fff' : 'color:#7d7499'}">${esc(x)}</span>`).join('') + '</div>';
  if (it.kind === 'mark') { const [x, y, w, h] = it.c.rect;
    return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:20px;border:6px solid #ff8a3d;box-sizing:border-box;box-shadow:${it.c.dim ? '0 0 0 4000px rgba(12,9,28,.58),' : ''}0 0 26px 6px rgba(255,138,61,.75),inset 0 0 18px rgba(255,138,61,.35)"></div>`; }
  if (it.kind === 'banner') return `<div style="position:absolute;left:0;right:0;top:300px;text-align:center;font-family:${FONT};color:#fff;text-shadow:0 4px 18px rgba(20,12,50,.75),0 2px 4px rgba(0,0,0,.6)"><div style="font:800 86px/1.15 ${FONT};letter-spacing:-2px">${esc(it.c.title)}</div><div style="font:700 42px/1.3 ${FONT};margin-top:18px;opacity:.95">${esc(it.c.sub || '')}</div></div>`;
  if (it.kind === 'snow') { let seed = it.c.seed * 9301, dots = ''; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < it.c.n; i++) { const x = rnd() * 1920, y = rnd() * 1080, r = it.c.r[0] + rnd() * (it.c.r[1] - it.c.r[0]), o = (0.55 + rnd() * 0.45).toFixed(2);
      for (const yy of [y, y + 1080]) dots += `<i style="position:absolute;left:${x.toFixed(0)}px;top:${yy.toFixed(0)}px;width:${r.toFixed(1)}px;height:${r.toFixed(1)}px;border-radius:50%;background:rgba(255,255,255,${o});box-shadow:0 0 ${(r * 0.8).toFixed(1)}px rgba(255,255,255,.8)"></i>`; }
    return `<div style="position:absolute;inset:0">${dots}</div>`; }
  if (it.kind === 'cards') return cardsHTML(it.c);
  if (it.kind === 'chapter') return `<div style="position:absolute;left:0;right:0;top:150px;display:flex;justify-content:center"><div style="display:flex;align-items:center;gap:30px;padding:22px 46px 22px 26px;border-radius:30px;background:rgba(255,255,255,.95);box-shadow:0 14px 44px rgba(20,12,50,.35);font-family:${FONT}">${loopSVG(it.c.n, 132, false)}<div><div style="font:800 28px/1.2 ${FONT};color:#ff7a2a;letter-spacing:-.3px">${esc(it.c.eyebrow)}</div><div style="font:800 56px/1.2 ${FONT};color:#211a38;letter-spacing:-1px;margin-top:6px">${esc(it.c.title)}</div></div></div></div>`;
  return `<div style="position:absolute;inset:0;background:rgba(14,10,30,.55);display:flex;align-items:center;justify-content:center"><div style="display:flex;align-items:center;gap:40px;padding:40px 60px 40px 40px;border-radius:36px;background:rgba(255,255,255,.96);box-shadow:0 18px 60px rgba(0,0,0,.4)">${loopSVG(it.kind === 'title' ? 0 : it.c.cur || 1, 220, it.kind === 'title' || !!it.c.arrow)}<div><div style="font:800 34px/1.2 ${FONT};color:#ff7a2a">${esc(it.c.eyebrow || '순환 구조')}</div><div style="font:800 64px/1.22 ${FONT};color:#211a38;letter-spacing:-1px;margin-top:8px">${esc(it.c.title)}</div><div style="font:700 36px/1.3 ${FONT};color:#5f5680;margin-top:14px">${esc(it.c.sub || '')}</div></div></div></div>`;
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
   장 카드 · 끝 카드 · 흐름 바는 자막 없는 판에도 넣는다(덱과 이어지는 장 구분이라) — 자막 없는 판 = 자막만 뺀 것.
   그림마다 페이드 길이: fin · fout 이 있으면 그것(0 = 페이드 없이 바로), 없으면 자막 FI · 카드 0.35 */
const FI = 0.18;
function overlayPass(input, list, out) {
  const args = ['-i', input];
  list.forEach((it) => args.push('-loop', '1', '-framerate', String(FPS), '-t', (it.z + 0.4).toFixed(3), '-i', it.png));
  const fd = (it, k) => (it[k] != null ? it[k] : it.kind === 'sub' ? FI : 0.35);
  const fades = (it) => [fd(it, 'fin') > 0 ? `,fade=t=in:st=${it.a.toFixed(3)}:d=${fd(it, 'fin')}:alpha=1` : '', fd(it, 'fout') > 0 ? `,fade=t=out:st=${(it.z - fd(it, 'fout')).toFixed(3)}:d=${fd(it, 'fout')}:alpha=1` : ''].join('');
  const fc = list.map((it, i) => `[${i + 1}:v]format=rgba${fades(it)}[s${i}]`)
    .concat(list.map((it, i) => `[${i === 0 ? '0:v' : 'v' + i}][s${i}]overlay=0:'${it.yExpr || it.y}':eof_action=pass:enable='between(t,${it.a.toFixed(3)},${it.z.toFixed(3)})'${i === list.length - 1 ? ',format=yuv420p[out]' : '[v' + (i + 1) + ']'}`)).join(';\n');
  writeFileSync(join(WORK, 'filter-' + list.length + '.txt'), fc);
  ff([...args, '-/filter_complex', join(WORK, 'filter-' + list.length + '.txt'), '-map', '[out]', '-t', TOTAL.toFixed(3), ...X264, out]);
}
const cards = items.filter((it) => it.kind !== 'sub');
console.log('장 카드 · 끝 카드 · 흐름 바 ' + cards.length + '장 · 자막 ' + cues.length + '줄 얹는 중 …');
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
  // 소리 원본 = 촬영 폴더마다(rec8 = 싱크 기준 main). 조각에 쓰인 촬영만 읽는다. 입력 번호는 [rec8 music, rec8 sfx, 다른 촬영 music, sfx, …]
  const srcs = { rec8: { dir: REC, A } };
  [...new Set(SEGS.map((x) => x.rec))].filter((r) => r !== 'rec8').forEach((r) => { const f = join(RECS[r], 'audio.json'); if (existsSync(f)) srcs[r] = { dir: RECS[r], A: JSON.parse(readFileSync(f, 'utf8')) }; else console.log('  ! ' + r + ' 촬영에 소리 없음 — 그 조각은 조용히'); });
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
  const wav = { music: inputs[srcs.rec8.idx.music], sfx: inputs[srcs.rec8.idx.sfx] };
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
  let bedAt = 0; const BED_VOL = 0.7;
  const pieces = (track, k) => SEGS.map((s, i) => {   // track = 녹음 줄 이름(music · sfx) · k = 필터 이름 머리(m · s) · 녹음 지연(OFF)은 같은 컴퓨터라 다른 촬영에도 같게
    // 멈춘 조각 · 소리 없는 촬영 · mute 장면 = 그 자리 소리를 아주 조금 잘라 0 크기로 → 길이만큼 조용히(같은 형식이라 concat 됨)
    // 채움(fill) = 촬영이 끝난 뒤 그 녹음의 배경음을 그대로 이어 깐다(게임 소리가 뚝 끊기지 않게 — Codex 아스트라 검수 12/14) · 효과음은 조용
    // bed 장면(순환 정리 · 전경) = 섬 배경음(rec8 'book' 부터)을 낮게 깐다 — 끝 무음 없게(같은 검수)
    if (s.bed && track === 'music') {
      const B = tlOf('rec8').segs.find((x) => x.label === 'book'), st = Math.max(0, (B.t0 - srcs.rec8.A.t0.music) / 1000 + OFF) + bedAt, fin = bedAt === 0 ? ',afade=t=in:d=0.6' : ''; bedAt += s.outDur;
      return `[${srcs.rec8.idx.music}:a]atrim=start=${st.toFixed(4)}:duration=${s.outDur.toFixed(4)},asetpts=PTS-STARTPTS,volume=${BED_VOL}${fin},apad=whole_dur=${s.outDur.toFixed(4)},atrim=duration=${s.outDur.toFixed(4)}[${k}${i}]`;
    }
    const S = srcs[s.rec] || srcs.rec8, quiet = (s.still && !(s.fill && track === 'music')) || s.mute || !srcs[s.rec], inIdx = S.idx[track];
    const tw = srcs[s.rec] ? s.t0 : A.t0[track] + 1000;
    const st = Math.max(0, (tw - S.A.t0[track]) / 1000 + OFF), len = quiet ? 0.02 : (s.outDur - (i === SEGS.length - 1 ? END_HOLD : 0)) * s.speed;
    const tempo = quiet ? ',volume=0' : Math.abs(s.speed - 1) > 1e-4 ? `,atempo=${s.speed.toFixed(5)}` : '';
    return `[${inIdx}:a]atrim=start=${st.toFixed(4)}:duration=${len.toFixed(4)},asetpts=PTS-STARTPTS${tempo},apad=whole_dur=${s.outDur.toFixed(4)},atrim=duration=${s.outDur.toFixed(4)},afade=t=in:d=${JOIN_FADE},afade=t=out:st=${Math.max(0, s.outDur - JOIN_FADE).toFixed(4)}:d=${JOIN_FADE}[${k}${i}]`;
  });
  const n = SEGS.length;
  const fc = [...pieces('music', 'm'), ...pieces('sfx', 's'),
    SEGS.map((_, i) => `[m${i}]`).join('') + `concat=n=${n}:v=0:a=1,volume=${MUSIC_VOL}[M]`,
    SEGS.map((_, i) => `[s${i}]`).join('') + `concat=n=${n}:v=0:a=1,volume=${SFX_VOL}[S]`,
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
    const s = SEGS.find((x) => x.rec === name && !x.still && e.t >= x.t0 && e.t < x.t1); soundReport.events++;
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
   결과 = 시연-나레이션.mp4(자막 구운 판 + 나레이션 + 게임 소리). 음성이 max 보다 길면 경고만(자르지 않는다). 파일이 없으면 건너뜀.
   다시 녹음할 줄(1)의 옛 mp3 는 섞지 않는다(글이 다름 — 영균 12/14) */
const NAR_VOL = 1.0;
const narHave = A ? narLines.filter((l) => l.file && !l.rerecord) : [];   // 지금 글로 녹음한 줄만(다른 글로 녹음한 옛 mp3 는 섞지 않는다 — 12/14)
const narWarn = [];
if (narHave.length) {
  console.log('나레이션 음성 ' + narHave.length + ' / ' + narLines.length + '줄 섞는 중 …');
  const args = ['-i', AUDIO];
  narHave.forEach((l) => { args.push('-i', l.file); if (l.dur > l.max + 0.01) narWarn.push(l.id + ' ' + l.dur.toFixed(2) + 's > ' + l.max + 's'); });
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
const table = scenes.map((sc) => ({ n: sc.n, name: sc.name, what: sc.what || '', start: +sc.start.toFixed(2), end: +sc.end.toFixed(2), len: +(sc.end - sc.start).toFixed(2), segs: sc.segs, nar: sc.narText,
  narSec: +narLines.filter((l) => l.scene === sc.n).reduce((a, l) => a + (l.dur != null ? l.dur : l.est), 0).toFixed(1),
  lines: cues.filter((c) => c.scene === sc.n).map((c) => ({ id: c.id, a: +c.a.toFixed(2), z: +c.z.toFixed(2), text: c.text })),   // 나레이션 줄 = 자막 줄(a = 뜨는 시각 · z = 지는 시각)
  sounds: soundEvents.filter((e) => e.t >= sc.start && e.t < sc.end).map((e) => e.t.toFixed(2) + ' ' + (e.k === 'play' ? '' : e.k + ':') + e.name + (e.ok === false ? '(합성음)' : '')) }));
writeFileSync(join(HERE, '장면표.json'), JSON.stringify({ total: +TOTAL.toFixed(2), sound: A ? { events: soundReport.events, inVideo: soundReport.inVideo, offsetMs: soundReport.offsetMs, checks: soundReport.checks.length, musicVol: MUSIC_VOL, lufs: LOUD.I } : null, scenes: table }, null, 1));
const sec = (s) => s.toFixed(1) + '초', tm = (s) => mmss(s);
function between(file, tag, body) {
  const p = join(HERE, file); if (!existsSync(p)) return;
  const s = readFileSync(p, 'utf8'), a = '<!-- ' + tag + ' 시작 · make-video.mjs 가 다시 씀 -->', z = '<!-- ' + tag + ' 끝 -->';
  const i = s.indexOf(a), j = s.indexOf(z); if (i < 0 || j < 0) { console.log('  ! ' + file + ' 에 ' + tag + ' 표시가 없음'); return; }
  writeFileSync(p, s.slice(0, i + a.length) + '\n' + body + '\n' + s.slice(j));
}
between('나레이션.md', '나레이션 표', '| # | 시간 | 길이 | 장면 | 나레이션 = 자막 (줄마다 말하기 시작하는 시각) |\n|---|---|---|---|---|\n' +
  table.map((s) => `| ${s.n} | ${tm(s.start)}–${tm(s.end)} | ${sec(s.len)} | ${s.name} | ${s.lines.map((c) => tm(c.a) + ' ' + c.text).join('<br>')} |`).join('\n'));
between('README.md', '장면표', `합계 ${tm(TOTAL)}\n\n| # | 시간 | 장면 | 나레이션 = 자막 |\n|---|---|---|---|\n` +
  table.map((s) => `| ${s.n} | ${tm(s.start)}–${tm(s.end)} | ${s.what || s.name} | ${s.lines.map((c) => c.text).join(' / ')} |`).join('\n'));
table.forEach((s) => console.log(String(s.n).padStart(2) + ' ' + mmss(s.start) + '–' + mmss(s.end) + ' (' + s.len.toFixed(1) + 's · 나레이션 ' + s.narSec + 's · 소리 ' + s.sounds.length + ') ' + s.name));

// 나레이션.json: text = 화면 자막 글 · say = 녹음할(소리 내어 읽을) 글 · rerecord = 다시 녹음해야 함(say ≠ 녹음한 글, 또는 mp3 없음)
writeFileSync(join(HERE, '나레이션.json'), JSON.stringify(narLines.map((l) => ({ id: l.id, start: l.start, max: l.max, text: l.text, say: l.say, scene: l.scene, ...(l.high ? { pos: 'high' } : {}), rerecord: l.rerecord })), null, 1) + '\n');
const cell = (s) => String(s).replace(/\|/g, '\\|');
between('나레이션.md', '나레이션 줄', '| id | 시작 | 쓸 수 있는 길이(max) | 예상 길이 | 음성 길이 | 장면 | 화면 글(자막) | 읽을 글 | 녹음 |\n|---|---|---|---|---|---|---|---|---|\n' +
  narLines.map((l) => `| ${l.id} | ${tm(l.start)} | ${l.max.toFixed(1)}초 | ${l.est.toFixed(1)}초 | ${l.dur != null ? l.dur.toFixed(1) + '초' : '—'} | ${l.scene} | ${cell(l.text)} | ${cell(l.say)} | ${l.rerecord ? '**다시 녹음**' : '됨'} |`).join('\n'));
for (const f of [CLEAN, SUBBED, AUDIO, NARRATED]) if (existsSync(f)) console.log('  ' + f.split('/').pop() + ' ' + (statSync(f).size / 1e6).toFixed(1) + 'MB');
console.log('합계 ' + mmss(TOTAL) + (A ? ' · 소리 부름 ' + soundReport.events + '번 중 영상 안 ' + soundReport.inVideo + '번' : ''));
if (redo.length) console.log("다시 녹음할 줄: " + redo.map((l) => l.id).join(", ") + " — 나레이션.md 의 녹음할 줄 표 · README 의 고쳐 녹음하는 순서");
