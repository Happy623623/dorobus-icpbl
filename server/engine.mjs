// engine.mjs — 화면과 같은 판정 엔진을 서버에서 불러온다. 판정 코드는 한 벌뿐이다 (프로토타입/js/faults.js · kits.js).
// 고장 정의는 프로토타입/faults/*.json 을 그대로 읽는다 (화면은 같은 JSON 을 묶은 faults-data.js 를 읽는다).
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadFaults, loadConcepts, loadRules, validate, validateRules } from '../프로토타입/tools/pack-faults.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const PROTO_DIR = resolve(HERE, '..', '프로토타입');
export const FAULT_DIR = join(PROTO_DIR, 'faults');

export function loadEngine(dir = FAULT_DIR) {
  const list = loadFaults(dir);
  const concepts = loadConcepts(dir);
  const rules = loadRules(dir);
  const errs = validateRules(rules).concat(validate(list, concepts, rules));
  if (errs.length) throw new Error('고장 JSON 검사 실패: ' + errs.join(' / '));
  const require = createRequire(import.meta.url);
  // 엔진은 globalThis.DL 에 붙는다. 서버는 한 프로세스에 한 엔진만 둔다.
  globalThis.DL = { FAULT_DATA: list.map(({ _file, ...d }) => d), CONCEPTS: concepts, RULES: rules };
  for (const f of ['faults.js', 'kits.js']) {
    const p = join(PROTO_DIR, 'js', f);
    delete require.cache[p];
    require(p);
  }
  return { faults: globalThis.DL.FAULTS, concepts, rules };
}
