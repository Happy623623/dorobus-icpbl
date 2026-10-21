// test/load.mjs — 손님 30개가 한 채널에서 채팅·전구 알림을 1초 안에 받는가 (기획/20 7단계 · MILESTONE ⑤)
// 8750에 서버가 없으면 시험용 서버를 켰다가 끈다(data/test-load).
import path from 'node:path';
import { SERVER_DIR, health, startServer, stopServer, cleanDir, client, waitFor, join, check, failures, killSpawned } from './lib.mjs';

const N = Number(process.env.CLIENTS || 30);
const CHATS = 5;
const sockets = [];

function stats(list) {
  const s = [...list].sort((a, b) => a - b);
  const avg = s.reduce((a, b) => a + b, 0) / s.length;
  return { n: s.length, avg: Math.round(avg * 10) / 10, p95: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))], max: s[s.length - 1] };
}

async function main() {
  let h = await health();
  let own = null;
  const testDir = path.join(SERVER_DIR, 'data', 'test-load');
  if (!h) {
    cleanDir(testDir);
    own = await startServer({ DATA_DIR: testDir, MATCH_WAIT_MS: '30000' });
    h = own.health;
  }
  console.log(`손님 ${N}개 · 서버 pid ${h.pid}`);

  const t0 = Date.now();
  for (let i = 0; i < N; i++) sockets.push(client(`손님${i + 1}`));
  await Promise.all(sockets.map((s) => join(s)));
  const joinMs = Date.now() - t0;
  check(true, `${N}명 채널 입장 ${joinMs}ms`);

  // 채팅: 한 명이 말하면 나머지 모두가 받는 시간
  const chatMs = [];
  for (let k = 0; k < CHATS; k++) {
    const speaker = sockets[k % N];
    const got = sockets.map((s) => waitFor(s, 'chat', (m) => m.t === `load-${k}`, 3000).then(() => Date.now()));
    const ts = Date.now();
    speaker.emit('chat', { text: `안녕 ${k}`, t: `load-${k}` });
    for (const t of await Promise.all(got)) chatMs.push(t - ts);
  }
  const cs = stats(chatMs);
  check(cs.max < 1000, `채팅 ${CHATS}번 × ${N}명 = ${cs.n}건 · 평균 ${cs.avg}ms · p95 ${cs.p95}ms · 최대 ${cs.max}ms (1초 안)`);

  // 전구: 둘이 연습 고장(coaster-2)을 고치면 30명 모두가 island:bulb를 받는 시간
  const [a, b] = sockets;
  const fa = waitFor(a, 'match:found'), fb = waitFor(b, 'match:found');
  const wa = waitFor(a, 'match:waiting');
  a.emit('match:find', { faultId: 'coaster-2', learned: [] });
  await wa;
  b.emit('match:find', { faultId: 'coaster-2', learned: [] });
  const [ma, mb] = await Promise.all([fa, fb]);
  const fixer = ma.role === 'circuit' ? a : b;
  const m = ma.role === 'circuit' ? ma : mb;
  const pt = waitFor(fixer, 'board:patch');
  fixer.emit('board:intent', { boardId: m.boardId, key: 'gndWire', value: 'GND', version: m.version });
  await pt;
  const got = sockets.map((s) => waitFor(s, 'island:bulb', (x) => x.boardId === m.boardId, 3000).then(() => Date.now()));
  const tb = Date.now();
  fixer.emit('board:ready', { boardId: m.boardId, ready: true });   // 연습 고장은 한 명 준비로 시험
  const bs = stats((await Promise.all(got)).map((t) => t - tb));
  check(bs.max < 1000, `전구 알림 ${bs.n}명 · 평균 ${bs.avg}ms · p95 ${bs.p95}ms · 최대 ${bs.max}ms (1초 안)`);

  console.log(JSON.stringify({ clients: N, joinMs, chat: cs, bulb: bs }));
  sockets.forEach((s) => s.close());
  if (own) { await stopServer(h.pid); cleanDir(testDir); }
}

main()
  .catch((e) => check(false, `부하 시험이 멈췄어요: ${e.message}`))
  .finally(() => {
    sockets.forEach((s) => s.close());
    killSpawned();
    const n = failures();
    console.log(n ? `\n실패 ${n}개` : `\n부하 시험 통과 (${N}명)`);
    if (n) process.exitCode = 1;
    setTimeout(() => process.exit(process.exitCode || 0), 200);
  });
