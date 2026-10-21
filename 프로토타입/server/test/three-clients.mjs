// test/three-clients.mjs — 소켓 손님 3개(+이어 하기 2개): 둘이 같은 판을 고쳐 전구 → 셋째가 1초 안에 받는가
// 8750에 서버가 없으면 시험용 서버를 직접 켠다(data/test-three, MATCH_WAIT_MS=500).
// 이미 켜져 있으면 그 서버로 시험하고, 껐다 켜기 시험 뒤 같은 설정으로 다시 켜 둔다.
import path from 'node:path';
import * as judge from '../judge.mjs';
import { SERVER_DIR, health, startServer, stopServer, cleanDir, client, waitFor, join, check, failures, killSpawned, sleep } from './lib.mjs';

const FAULT = 'wheel-3-10';
const HANDOFF_FAULT = 'harmonia-1';
const sockets = [];
const mk = (name) => { const s = client(name); sockets.push(s); return s; };

async function main() {
  let h = await health();
  let own = null;
  const testDir = path.join(SERVER_DIR, 'data', 'test-three');
  if (!h) {
    cleanDir(testDir);
    own = await startServer({ DATA_DIR: testDir, MATCH_WAIT_MS: '500', LOCK_MS: '400' });
    h = own.health;
    console.log(`시험용 서버를 켰어요 (pid ${h.pid}, 대기 ${h.matchWaitMs}ms)`);
  } else {
    console.log(`이미 켜진 서버로 시험해요 (pid ${h.pid}, 대기 ${h.matchWaitMs}ms, 데이터 ${h.dataDir})`);
  }
  const wheelConcept = judge.conceptId(judge.get(FAULT));

  // 1) 셋이 같은 채널에
  const A = mk('가온'), B = mk('바다'), C = mk('채아');
  const [, , stC] = await Promise.all([join(A, { learned: [wheelConcept] }), join(B), join(C)]);
  check(stC.machines && stC.machines.wheel && Array.isArray(stC.machines.wheel.lines), 'channel:state에 machines(관람차 줄)가 온다');
  check(typeof stC.online === 'number' && stC.online >= 3, `channel:state online = ${stC.online}`);

  // 2) 짝 찾기: 배운 아이(A) + 안 배운 아이(B) → A 코드 손, B 회로 손
  const wA = waitFor(A, 'match:found'), wB = waitFor(B, 'match:found');
  const waiting = waitFor(A, 'match:waiting');
  A.emit('match:find', { faultId: FAULT, learned: [wheelConcept] });
  await waiting;
  B.emit('match:find', { faultId: FAULT, learned: [] });
  const [mA, mB] = await Promise.all([wA, wB]);
  check(mA.boardId === mB.boardId, `같은 판 ${mA.boardId}`);
  check(mA.role === 'code' && mB.role === 'circuit', `손은 서버가 정함: 배운 가온=${mA.role}, 안 배운 바다=${mB.role}`);
  check(mA.partner && mA.partner.name === '바다' && mB.partner.name === '가온', '서로 짝 이름이 온다');
  const boardId = mA.boardId;

  // 3) 남의 손 바꾸기 거절
  let rej = waitFor(B, 'board:reject');
  B.emit('board:intent', { boardId, key: 'writePin', value: 3, version: 0 });
  rej = await rej;
  check(rej.reason === 'not-your-hand', `회로 손이 코드 칸을 바꾸면 거절: ${rej.reason}`);

  // 4) 코드 손 바꿈 → 둘 다 patch
  let pA = waitFor(A, 'board:patch'), pB = waitFor(B, 'board:patch');
  A.emit('board:intent', { boardId, key: 'writePin', value: 3, version: 0 });
  const [, patchB] = await Promise.all([pA, pB]);
  check(patchB.key === 'writePin' && patchB.value === 3 && patchB.version === 1, `짝에게 board:patch (version ${patchB.version})`);

  // 5) 낮은 버전 거절
  rej = waitFor(B, 'board:reject');
  B.emit('board:intent', { boardId, key: 'partFlip', value: false, version: 0 });
  rej = await rej;
  check(rej.reason === 'stale' && rej.version === 1, `늦게 온 바꿈 거절: ${rej.reason} (지금 ${rej.version})`);

  // 6) 잠금: 집으면 둘 다에게 알림
  const lk = waitFor(A, 'board:lock', (m) => m.on);
  B.emit('board:lock', { boardId, key: 'partFlip', on: true });
  check((await lk).key === 'partFlip', '부품을 집으면 짝에게 board:lock on');
  if (own) {
    const un = await waitFor(A, 'board:lock', (m) => !m.on, 2000);
    check(un.auto === true, '잠금은 시간이 지나면 저절로 풀림');
  } else {
    const un = waitFor(A, 'board:lock', (m) => !m.on);
    B.emit('board:lock', { boardId, key: 'partFlip', on: false });
    check(!!(await un), '놓으면 잠금이 풀림');
  }

  pA = waitFor(A, 'board:patch', (m) => m.version === 2);
  A.emit('board:intent', { boardId, key: 'modePin', value: 3, version: 1 });
  await pA;
  pA = waitFor(A, 'board:patch', (m) => m.version === 3);
  B.emit('board:intent', { boardId, key: 'partFlip', value: false, version: 2 });
  await pA;

  // 7) 안전 가림: 빠른 말 · 채팅
  const qs = waitFor(B, 'say:quick');
  A.emit('say:quick', { boardId, text: '내 번호 010-1234-5678' });
  const q = await qs;
  check(!/\d{4}/.test(q.text) && q.text.includes('****'), `빠른 말 연락처 가림: "${q.text}"`);
  const ch = waitFor(C, 'chat', (m) => m.from.name === '가온');
  A.emit('chat', { text: '여기로 와 www.example.com @gaon_99 01012345678 https://x.y' });
  const cm = await ch;
  check(!/example|gaon_99|0101234|https/.test(cm.text) && cm.masked === 4, `채팅 가림: "${cm.text}"`);

  // 8) 둘 다 준비 → 판정 → 셋째(C)가 전구를 1초 안에
  const bulbC = waitFor(C, 'island:bulb', (m) => m.boardId === boardId, 3000);
  const resA = waitFor(A, 'board:result');
  const rdy = waitFor(A, 'board:ready', (m) => m.role === 'code');
  A.emit('board:ready', { boardId, ready: true });
  await rdy;
  const t0 = Date.now();
  B.emit('board:ready', { boardId, ready: true });
  const [bulb, result] = await Promise.all([bulbC, resA]);
  const ms = Date.now() - t0;
  check(result.pass === true && result.checks.every(Boolean) && result.round === 1, `board:result pass (회차 ${result.round})`);
  check(bulb.machine === 'wheel' && bulb.names.includes('가온') && bulb.names.includes('바다'), `island:bulb ${bulb.machine} ${bulb.line}줄 ${bulb.bulb}번 · ${bulb.names.join('·')}`);
  check(ms < 1000, `셋째 화면에 전구 알림 ${ms}ms (1초 안)`);

  // 9) 출제: 이야기 선 낱말 거절 · 한쪽만 망가뜨리면 solo 거절
  let fr = waitFor(A, 'fault:rejected');
  A.emit('fault:author', { fault: { baseId: FAULT, breakSide: 'circuit', breakKey: 'partFlip', breakValue: true, clue: '노아가 그랬대요' } });
  fr = await fr;
  check(fr.reason === 'story', `단서에 이야기 선 낱말 → 거절 ${fr.reason}`);
  fr = waitFor(A, 'fault:rejected');
  A.emit('fault:author', { fault: { baseId: FAULT, breakSide: 'circuit', breakKey: 'partFlip', breakValue: true, clue: 'LED 다리를 봐요' } });
  fr = await fr;
  check(fr.reason === 'solo', `한쪽만 망가뜨린 고장 → 거절 ${fr.reason}`);
  // 양쪽을 하나씩 망가뜨리면 접수 (faults.js에 fromAuthor가 있으면 그 규칙을 따른다 → 참고만)
  const acc = Promise.race([waitFor(A, 'fault:accepted'), waitFor(A, 'fault:rejected')]
    .map((p, i) => p.then((m) => ({ ok: i === 0, m }))));
  A.emit('fault:author', { fault: { baseId: FAULT, breaks: [{ side: 'circuit', key: 'partFlip', value: true }, { side: 'code', key: 'writePin', value: 4 }], clue: '불이 안 들어와요 www.x.com' } });
  const accR = await acc;
  if (accR.ok) check(!!accR.m.id, `양쪽을 망가뜨린 고장 → 접수 ${accR.m.id}`);
  else console.log(`  참고  두 칸 출제는 faults.js 규칙으로 거절: ${accR.m.reason}`);

  // 10) 신고 · 핑
  const rp = waitFor(A, 'report:ok');
  A.emit('report', { targetId: B.id_, reason: '나쁜 말 010-9999-8888' });
  check(!!(await rp), '신고 접수(report:ok) → data/reports.jsonl');
  const pg = waitFor(A, 'net:pong');
  const tp = Date.now();
  A.emit('net:ping', { t: tp });
  const pong = await pg;
  check(pong.t === tp, `net:pong ${Date.now() - tp}ms`);

  // 11) 30초 대기 → 이어 하기 → 다음 아이가 이어받아 둘 다 기록
  const D = mk('다온'), E = mk('은솔');
  await Promise.all([join(D), join(E)]);
  const ho = waitFor(D, 'match:handoff', () => true, h.matchWaitMs + 3000);
  const tw = Date.now();
  D.emit('match:find', { faultId: HANDOFF_FAULT, learned: [] });
  const hand = await ho;
  check(hand.role === 'circuit' && hand.boardId, `짝이 없으면 ${Date.now() - tw}ms 뒤 match:handoff (혼자 ${hand.role} 손)`);
  const pd = waitFor(D, 'board:patch');
  D.emit('board:intent', { boardId: hand.boardId, key: 'partFlip', value: false, version: hand.version });
  await pd;
  const saved = waitFor(D, 'board:handoff-saved');
  D.emit('board:save', { boardId: hand.boardId });
  check((await saved).boardId === hand.boardId, 'board:handoff-saved (내 쪽만 고쳐 저장)');
  const fe = waitFor(E, 'match:found');
  E.emit('match:find', { faultId: HANDOFF_FAULT, learned: [] });
  const res = await fe;
  check(res.resumed === true && res.previous && res.previous.name === '다온' && res.boardId === hand.boardId, `이어받기: resumed · 앞사람 ${res.previous && res.previous.name}`);
  check(res.role === 'code' && res.state.partFlip === false, `빈 손(${res.role})을 맡고, 앞사람이 고친 부품이 남아 있음`);
  let v = res.version;
  for (const [key, value] of [['cmd', 'tone'], ['freq', 262]]) {
    const pe = waitFor(E, 'board:patch', (m) => m.key === key);
    E.emit('board:intent', { boardId: res.boardId, key, value, version: v });
    v = (await pe).version;
  }
  const bulb2 = waitFor(C, 'island:bulb', (m) => m.boardId === res.boardId);
  const t1 = Date.now();
  E.emit('board:ready', { boardId: res.boardId, ready: true });
  const b2 = await bulb2;
  check(b2.machine === 'harmonia' && b2.names.join('·') === '다온·은솔', `이어 하기 전구: ${b2.machine} · ${b2.names.join('·')} (${Date.now() - t1}ms)`);

  // 12) 서버를 껐다 켜도 전구가 남는다
  const before = await new Promise((r) => { const s = mk('확인1'); join(s).then(r); });
  await sleep(1300);   // 1초 디바운스 저장을 기다린다
  sockets.forEach((s) => s.close());
  await stopServer(h.pid);
  let again;
  if (own) again = await startServer({ DATA_DIR: testDir, MATCH_WAIT_MS: '500' });
  else again = await startServer({ DATA_DIR: h.dataDir, MATCH_WAIT_MS: String(h.matchWaitMs) }, { detached: true });
  const F = mk('확인2');
  const after = await join(F);
  check(JSON.stringify(after.machines) === JSON.stringify(before.machines), `껐다 켠 뒤 machines 그대로 (관람차 ${after.machines.wheel.progress}/${after.machines.wheel.goal}, 줄 ${after.machines.wheel.lines.join(',')}, 하모니아 ${after.machines.harmonia.progress})`);
  check(after.bulbNames && Object.values(after.bulbNames).some((n) => n.join('·') === '가온·바다'), '켜진 전구의 이름도 복원');
  F.close();

  if (own) { await stopServer(again.health.pid); cleanDir(testDir); }
  else console.log(`  (이미 켜져 있던 서버는 같은 설정으로 다시 켜 두었어요: pid ${again.health.pid})`);
}

main()
  .catch((e) => check(false, `시험이 멈췄어요: ${e.message}`))
  .finally(() => {
    sockets.forEach((s) => s.close());
    killSpawned();
    const n = failures();
    console.log(n ? `\n실패 ${n}개` : '\n세 손님 시험 모두 통과');
    if (n) process.exitCode = 1;
    setTimeout(() => process.exit(process.exitCode || 0), 200);
  });
