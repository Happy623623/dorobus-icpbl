// node tools/judge.mjs — 판정 CLI (SPEC 13-1-3). 화면·공방(파이썬)·서버가 같은 판정 엔진(js/faults.js) 하나를 쓴다.
//   node tools/judge.mjs run <fault.json> [state.json]  → {"pass","checks","stopCell","why","target","say"}
//   node tools/judge.mjs solo <fault.json>              → {"circuit":{passes,bestCells,states},"code":{...}}
//   node tools/judge.mjs validate <fault.json>          → {"ok","errors":[],"warnings":[]}
// state.json은 펼친 모양({"wirePin":"D5",...}) 또는 {"circuit":{...},"code":{...}} 둘 다 받는다. 처음 상태 위에 덮는다.
// 결과는 stdout에 한 줄 JSON. 잘못 부르면 {"error": "..."} + 종료 코드 2. window 없이 돈다.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
globalThis.DL = globalThis.DL || {};
globalThis.DL.FAULT_DATA = globalThis.DL.FAULT_DATA || { faults: [] };   // 목록은 필요 없다: 넘겨받은 JSON 하나만 판정
require(join(HERE, '..', 'js', 'faults.js'));
const F = globalThis.DL.FAULTS;

function out(obj, code) { process.stdout.write(JSON.stringify(obj) + '\n'); process.exit(code || 0); }
function readJson(p) {
  try { return JSON.parse(readFileSync(p, 'utf8')); }
  catch (e) { out({ error: 'JSON을 읽지 못했어요: ' + p + ' — ' + e.message }, 2); }
}

const [cmd, faultPath, statePath] = process.argv.slice(2);
if (!cmd || !faultPath || !['run', 'solo', 'validate'].includes(cmd)) {
  out({ error: '쓰는 법: node tools/judge.mjs run|solo|validate <fault.json> [state.json]' }, 2);
}
const json = readJson(faultPath);

if (cmd === 'validate') out(F.validate(json));

let f;
try { f = F.make(json); } catch (e) { out({ error: '고장을 만들지 못했어요: ' + e.message }, 2); }

if (cmd === 'solo') out({ circuit: f.solo('circuit'), code: f.solo('code') });

// run
let s = f.fresh();
if (statePath) {
  const st = readJson(statePath);
  const patch = st && (st.circuit || st.code) ? Object.assign({}, st.circuit || {}, st.code || {}) : st;
  s = Object.assign(s, patch);
}
const r = f.run(s);
out({ pass: r.pass, checks: r.checks, stopCell: r.stopCell, why: r.why, target: r.target, say: r.say || null });
