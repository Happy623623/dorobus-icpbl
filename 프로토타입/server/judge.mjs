// judge.mjs — 판정 코드는 하나(기획/20 2-1). 브라우저가 쓰는 ../js/faults.data.js(있으면) + ../js/faults.js를
// 그대로 require해서 globalThis.DL.FAULTS를 쓴다. faults.js는 window 없이 돈다.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
// FAULTS_DIR: 다른 판정 파일 묶음으로 시험할 때만(기본은 ../js)
const jsDir = process.env.FAULTS_DIR ? path.resolve(process.env.FAULTS_DIR) : path.resolve(here, '..', 'js');
const require = createRequire(import.meta.url);

globalThis.DL = globalThis.DL || {};
const loaded = [];
for (const name of ['faults.data.js', 'faults.js']) {
  const file = path.join(jsDir, name);
  if (!existsSync(file)) continue;          // B1이 faults.data.js를 아직 안 만들었으면 건너뛴다
  require(file);
  loaded.push(name);
}
const F = globalThis.DL.FAULTS;
if (!F) throw new Error('judge: ../js/faults.js를 읽지 못했어요');

export const loadedFiles = loaded;
export const CELLS = F.CELLS || ['code', 'link', 'parts', 'output'];

// 서버(출제)로 들어온 고장. faults.js에 register가 없으면 여기에 둔다.
const extra = new Map();

export function get(id) {
  if (!id) return null;
  if (extra.has(id)) return extra.get(id);
  if (typeof F.get === 'function') return F.get(id);
  return F[id] || null;
}

export function list() {
  if (typeof F.list === 'function') return F.list();
  return Object.keys(F).map((k) => F[k]).concat([...extra.values()]);
}

// 고장의 핵심 개념 id. v2는 f.concept.id, 옛 고장은 없음 → 고장 id로 대신한다.
export function conceptId(f) {
  if (!f) return null;
  if (f.concept && f.concept.id) return f.concept.id;
  if (f.conceptId) return f.conceptId;
  return f.id;
}

export function ownerOf(f, key) {
  if (f.owners && f.owners[key]) return f.owners[key];
  if (F.OWNERS && F.OWNERS[key]) return F.OWNERS[key];
  return null;
}

// 판 상태 + 바꿀 칸 + 값. v2는 {circuit:{}, code:{}}처럼 나뉠 수 있어 둘 다 받는다.
export function applyKey(f, state, key, value) {
  const next = JSON.parse(JSON.stringify(state));
  if (next && typeof next.circuit === 'object' && typeof next.code === 'object' && !(key in next)) {
    const side = ownerOf(f, key);
    if (side && next[side]) { next[side][key] = value; return next; }
  }
  next[key] = value;
  return next;
}

// 값이 그 칸의 고를 수 있는 값인가(options가 있으면)
export function allowedValue(f, key, value) {
  const opts = f.options && f.options[key];
  if (!opts) return true;
  return opts.some((v) => v === value);
}

export function run(f, state) {
  const r = f.run(state);
  return { pass: !!r.pass, checks: r.checks, stopCell: r.stopCell ?? null, why: r.why ?? null, target: r.target ?? null };
}

// 한 사람이 자기 손만으로 풀 수 있나
function soloOf(f) {
  if (typeof f.solo === 'function') return { circuit: f.solo('circuit'), code: f.solo('code') };
  return null;
}

// faults.js에 register·fromAuthor가 없을 때(옛 파일) 쓰는 예비 길: 정답 상태에서 칸을 망가뜨린 새 고장.
function fallbackFromAuthor(spec) {
  const base = get(spec.baseId);
  if (!base) return { error: 'no-base' };
  const breaks = Array.isArray(spec.breaks) && spec.breaks.length
    ? spec.breaks
    : [{ key: spec.breakKey, value: spec.breakValue }];
  let initial = base.solve ? base.solve(0) : JSON.parse(JSON.stringify(base.initial));
  for (const b of breaks) {
    if (!b || !b.key || !(b.key in base.options || ownerOf(base, b.key))) return { error: 'bad-key' };
    if (!allowedValue(base, b.key, b.value)) return { error: 'bad-value' };
    initial = applyKey(base, initial, b.key, b.value);
  }
  if (base.run(initial).pass) return { error: 'not-broken' };
  const id = spec.id || `${base.id}-kid-${Date.now().toString(36)}`;
  const f = Object.create(base);
  Object.assign(f, {
    id, initial, practice: false,
    title: spec.title || `${base.machineName || base.machine} — 친구가 낸 고장`,
    author: spec.author || { kind: 'kid', name: '' },
    clue: spec.clue || '',
    baseId: base.id,
    fresh: () => JSON.parse(JSON.stringify(initial)),
    solo: (role) => {
      const keys = Object.keys(base.options).filter((k) => ownerOf(base, k) === role);
      let passes = false, best = 0, states = 0;
      (function walk(i, s) {
        if (i === keys.length) {
          states++;
          const n = base.checks(s).filter(Boolean).length;
          if (n > best) best = n;
          if (n === 4) passes = true;
          return;
        }
        for (const v of base.options[keys[i]]) walk(i + 1, applyKey(base, s, keys[i], v));
      })(0, initial);
      return { role, passes, bestCells: best, states };
    }
  });
  const solo = { circuit: f.solo('circuit'), code: f.solo('code') };
  if (solo.circuit.passes || solo.code.passes) return { error: 'solo' };
  return f;
}

// 출제 접수: {fault} = fromAuthor 인자({baseId, breakSide, breakKey, breakValue, clue, author}) 또는 v2 고장 JSON
export function author(spec) {
  if (!spec || typeof spec !== 'object') return { error: 'bad-fault' };
  let f;
  if (spec.baseId && typeof F.fromAuthor === 'function') {
    f = F.fromAuthor(spec);
  } else if (spec.baseId) {
    f = fallbackFromAuthor(spec);
  } else if (spec.id && typeof F.register === 'function') {
    // 완성된 고장 JSON: 먼저 등록해 판정 함수를 붙이고 solo로 검사
    try { F.register(spec); } catch (e) { return { error: 'bad-fault' }; }
    f = get(spec.id);
    const so = f && soloOf(f);
    if (so && !f.practice && (so.circuit.passes || so.code.passes)) return { error: 'solo' };
    return f ? f : { error: 'bad-fault' };
  } else {
    return { error: 'bad-fault' };
  }
  if (!f || f.error) return { error: (f && f.error) || 'bad-fault' };
  // fromAuthor(v2)는 JSON만 돌려준다 → register로 판정 함수를 붙인다
  if (typeof f.run !== 'function') {
    if (typeof F.register !== 'function') return { error: 'bad-fault' };
    try { F.register(f); } catch { return { error: 'bad-fault' }; }
    f = get(f.id);
    if (!f) return { error: 'bad-fault' };
  }
  const so = soloOf(f);
  if (so && !f.practice && (so.circuit.passes || so.code.passes)) return { error: 'solo' };
  if (!get(f.id)) extra.set(f.id, f);
  return f;
}

// 저장된 출제 고장을 켤 때 다시 올린다(저장 파일엔 인자만 남긴다)
export function restoreAuthored(specs) {
  for (const s of specs || []) {
    const f = author(s);
    if (f && f.error) console.warn('[judge] 저장된 출제 고장을 다시 못 올림', s.id || s.baseId, f.error);
  }
}
