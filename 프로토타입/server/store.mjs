// store.mjs — 메모리 상태 + server/data/state.json 파일 저장(1초 디바운스). PostgreSQL은 다음 단계(기획/22).
import { mkdirSync, readFileSync, writeFileSync, renameSync, appendFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(here, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const REPORT_FILE = path.join(DATA_DIR, 'reports.jsonl');
const DEBOUNCE_MS = 1000;

// SPEC 4-1 처음 값 + 13-4-1 사파리(stage 0 = 잠김)
export function initialMachines() {
  return {
    wheel: { name: '관람차', stage: 1, progress: 87, goal: 120, lines: [10, 10, 9, 8, 7, 9, 6, 8, 7, 6, 4, 3] },
    coaster: { name: '롤러코스터', stage: 1, progress: 54, goal: 120, signals: [1, 1, 0, 1, 1, 0, 1, 0] },
    harmonia: { name: '하모니아', stage: 1, progress: 41, goal: 120 },
    safari: { name: '사파리 도로 카', stage: 0, progress: 0, goal: 120 }
  };
}

export function emptyState() {
  return {
    version: 1,
    savedAt: null,
    machines: initialMachines(),
    bulbNames: {},     // 'wheel:3:10' → ['지안','하준']
    boards: {},        // 판 id → 판(저장 가능한 부분만)
    handoffs: {},      // faultId → [판 id] 이어받기를 기다리는 판
    records: [],       // 고친 기록(둘 다, 이어 하기면 앞사람도)
    authored: [],      // 출제 고장(접수된 인자) — 켤 때 judge로 다시 올린다
    seq: 0
  };
}

let state = emptyState();
let timer = null;

export function load() {
  try {
    if (existsSync(STATE_FILE)) {
      const raw = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
      state = Object.assign(emptyState(), raw);
      state.machines = Object.assign(initialMachines(), raw.machines || {});
      return { restored: true, file: STATE_FILE };
    }
  } catch (e) {
    console.warn('[store] state.json을 읽지 못해 처음 값으로 시작해요', e.message);
  }
  state = emptyState();
  return { restored: false, file: STATE_FILE };
}

export function get() { return state; }

export function nextId(prefix) {
  state.seq = (state.seq || 0) + 1;
  return `${prefix}-${Date.now().toString(36)}-${state.seq}`;
}

function writeNow() {
  timer = null;
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    state.savedAt = new Date().toISOString();
    const tmp = STATE_FILE + '.tmp';
    writeFileSync(tmp, JSON.stringify(state, null, 1));
    renameSync(tmp, STATE_FILE);
  } catch (e) {
    console.error('[store] 저장 실패', e.message);
  }
}

// 바뀔 때마다 부른다 → 1초 동안 모아서 한 번 쓴다
export function save() {
  if (timer) return;
  timer = setTimeout(writeNow, DEBOUNCE_MS);
}

// 끌 때: 기다리던 저장을 바로 쓴다
export function flush() {
  if (timer) { clearTimeout(timer); writeNow(); }
}

export function report(entry) {
  mkdirSync(DATA_DIR, { recursive: true });
  appendFileSync(REPORT_FILE, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
}
