#!/usr/bin/env node
/* check.mjs — 저장소 전체 빠른 검사 (브라우저 시험은 --e2e 를 붙일 때만: 크롬 · 인터넷 필요, 몇 분 걸림)
 *   node check.mjs          토벌 규칙 · 운영 숫자 · 섬 배치 · 장소 · ER · 서버 · 고장공방(판정 엔진 · 파이썬)
 *   node check.mjs --e2e    + 크롬 시험 (서버 셋 · 운영자 화면 · 토벌 앱 흐름 …)
 * 하나라도 실패하면 1 로 끝난다. 커밋 전에 돌린다. */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const R = dirname(fileURLToPath(import.meta.url));
const P = join(R, '프로토타입');
const steps = [
  // 고장공방(AI+X 기말)이 tools/judge.mjs 로 부르는 판정 엔진 · 고장 자료 — 앱은 더 안 쓰지만 고장공방을 지킨다 (기획/29)
  ['고장공방 판정 엔진 (공작소 · 공통)', 'node', [join(P, 'tests/faults.test.js')]],
  ['고장공방 판정 엔진 (키트)', 'node', [join(P, 'tests/kits.test.js')]],
  ['고장 JSON 검사 · 섬 배치 묶음 = places.json', 'node', [join(P, 'tools/pack-faults.mjs'), '--check']],
  ['수업 정보 0 (커리큘럼 분리)', 'node', [join(P, 'tools/check-no-curriculum.mjs')]],
  ['장소 이름 = 회사 지도', 'node', [join(P, 'tools/check-places.mjs')]],
  ['CC0 모델 묶음 = glb (cc0-models.js)', 'node', [join(P, 'tools/pack-models.mjs'), '--check']],
  ['롤러코스터 레일 나르기', 'node', [join(P, 'tests/coaster-run.test.js')]],
  ['월드 보스 토벌 (스킬 · 레이드 규칙)', 'node', [join(P, 'tests/raid-core.test.js')]],
  ['토벌 진짜 파티 어댑터 (가짜 소켓 · 서버 검사와 같은 모양)', 'node', [join(P, 'tests/raid-net.test.js')]],
  ['운영 숫자 한 곳 (보스 · 보상표 · 스킬 · 안전 — 운영자 화면)', 'node', [join(P, 'tests/ops.test.js')]],
  ['치장 상태 한 곳 (처음 토벌 성공 치장 · 쓰고 벗기 · 보상표 고르기)', 'node', [join(P, 'tests/cosmetics.test.js')]],
  ['자동 품질 규칙 (느리면 내리고 · 빠르면 되돌리고 · 깜빡임 막기)', 'node', [join(P, 'tests/gfx-quality.test.js')]],
  ['섬 자리 표 = 장소 카드 (합치기 준비)', 'node', [join(P, 'tests/island.test.js')]],
  ['섬 접속점 (합치기 준비)', 'node', [join(P, 'tools/check-host.mjs')]],
  ['ER 그림 = schema.sql', 'node', [join(R, 'db/er.mjs'), '--check']],
  ['서버 (채널 · 채팅 가림 · 이어 하기 · 부하 · 토벌 파티 · 저장 BCNF 표)', 'node', ['--test', join(R, 'server/test/game.test.mjs'), join(R, 'server/test/live.test.mjs'), join(R, 'server/test/load.test.mjs'), join(R, 'server/test/party.test.mjs'), join(R, 'server/test/store.test.mjs')]],
  ['고장공방 (파이썬)', 'python3', ['-c', "import os,sys,unittest; os.chdir(sys.argv[1]); sys.path.insert(0,sys.argv[1]); r=unittest.TextTestRunner(verbosity=0).run(unittest.defaultTestLoader.discover('tests')); sys.exit(0 if r.wasSuccessful() else 1)", join(R, '고장공방')]]
];
if (process.argv.includes('--e2e')) {
  steps.push(['크롬: 서버 + 셋 (접속 수 · 채팅 가림 · 신고 · 새로고침 이어 하기)', 'node', [join(P, 'tests/e2e/live.e2e.mjs')]]);
  steps.push(['크롬: 운영자 화면 (보스 HP · 보상 → 대시보드 · 전광판 · 결과)', 'node', [join(P, 'tests/e2e/operator.e2e.mjs')]]);
  steps.push(['크롬: 롤러코스터 레일 나르기', 'node', [join(P, 'tests/e2e/coaster.e2e.mjs')]]);
  steps.push(['크롬: 월드 보스 토벌', 'node', [join(P, 'tests/e2e/raid.e2e.mjs')]]);
  steps.push(['크롬: 보스 타격감 (맞은 자리 별 · 조각 · 밀려남 · 콤보 · HP 흰 띠, 기획/33)', 'node', [join(P, 'tests/e2e/raid-hit.e2e.mjs')]]);
  steps.push(['크롬: 서버 + 토벌 진짜 파티 (파티장 중계 · 빈자리 봇)', 'node', [join(P, 'tests/e2e/party.e2e.mjs')]]);
  steps.push(['크롬: 앱 토벌 흐름 (시작 → 마이룸 → 섬 → 점검대 → 토벌 → 셀 · 우편함 · 랭킹)', 'node', [join(P, 'tests/e2e/app.e2e.mjs')]]);
  steps.push(['크롬: 앱 보통 모드 · 마우스 가두기 · 진짜 토벌 끝 (검수 12/5)', 'node', [join(P, 'tests/e2e/app-normal.e2e.mjs')]]);
  steps.push(['크롬: 운영 숫자 × 토벌 흐름 경계 (검수 G)', 'node', [join(P, 'tests/e2e/app-ops.e2e.mjs')]]);
  steps.push(['크롬: 작은 지도 · 스킬북', 'node', [join(P, 'tests/e2e/hud.e2e.mjs')]]);
  steps.push(['크롬: 기본 스킬 · 다 했다 치고 넘어가기 · 다음에 갈 곳 (영균 12/6)', 'node', [join(P, 'tests/e2e/progression.e2e.mjs')]]);
  steps.push(['크롬: 섬이 보여 주는 흐름 (산성비 오락기 · 비 스킬 · 롤롤이 헬멧 봇 · 보스 하늘 · 큰 지도 M · 미니게임 탭, 기획/32)', 'node', [join(P, 'tests/e2e/island-flow.e2e.mjs')]]);
  steps.push(['크롬: 미니게임 모음 (G · 카드 여섯 · 바로 가기 = 그 기구 E, 기획/33)', 'node', [join(P, 'tests/e2e/portal.e2e.mjs')]]);
  steps.push(['크롬: 얻은 게 내 몸에 남음 (스킬 얻는 순간 · 보스 상자 · 롤롤이 헬멧 — 기획/32)', 'node', [join(P, 'tests/e2e/loot.e2e.mjs')]]);
  steps.push(['크롬: CC0 소리 (http 로 읽기 · 스킬 소리 · 배경음)', 'node', [join(P, 'tests/e2e/sound.e2e.mjs')]]);
  steps.push(['크롬: 그림(hi 기본 · toon · off)', 'node', [join(P, 'tests/e2e/gfx.e2e.mjs')]]);
  steps.push(['크롬: CC0 모델(토벌 파티 · 경기장 · 실패 시 예전 그림)', 'node', [join(P, 'tests/e2e/models.e2e.mjs')]]);
  steps.push(['크롬: 섬 그림(아이 · 소품 · 코스터 · 마이룸 CC0 모델, 실패 시 찰흙)', 'node', [join(P, 'tests/e2e/island-art.e2e.mjs')]]);
  steps.push(['크롬: 인터넷 없음 (CDN · 글꼴 막고 vendor/ 바빌론 → 섬 · 모델 · 오류 0)', 'node', [join(P, 'tests/e2e/offline.e2e.mjs')]]);
  steps.push(['크롬: 노트북 성능 (CPU 4배 느리게: 섬 준비 · 토벌 장면 시간 · 대시보드 멈춤)', 'node', [join(P, 'tests/e2e/perf.e2e.mjs')]]);
  steps.push(['크롬: three.js GLB → Babylon (합치기 기술 확인)', 'node', [join(P, 'tests/e2e/glb-bridge.e2e.mjs')]]);
}

let failed = 0;
for (const [name, cmd, args] of steps) {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1', SHOTS: process.env.SHOTS || join(P, 'tests/e2e/shots') } });
  const out = (r.stdout || '') + (r.stderr || '');
  const tally = (out.match(/결과: \d+개 통과, \d+개 실패/) || out.match(/ℹ pass \d+/) || out.match(/# pass \d+[\s\S]*?# fail \d+/) || out.match(/Ran \d+ tests?/) || out.match(/최신[^\n]*|어긋남 \d+개|수업 정보 0[^\n]*|수업 정보가 남아 있습니다[^\n]*/) || [''])[0].replace(/\n#/g, ' ·');
  const ok = r.status === 0;
  if (!ok) failed += 1;
  console.log((ok ? '  ok   ' : '  FAIL ') + name + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + '초) ' + tally);
  if (!ok) console.log(out.split('\n').filter((l) => /FAIL|not ok|Error|error/.test(l)).slice(0, 8).map((l) => '       ' + l).join('\n'));
}
console.log(failed ? '\n실패 ' + failed + '개' : '\n모두 통과');
process.exit(failed ? 1 : 0);
