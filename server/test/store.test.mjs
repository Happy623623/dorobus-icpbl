// 저장소가 BCNF 로 나눈 표(match_result · handoff_take · report_message · report_student · visit)에 제대로 쓰고, 지표가 그 표에서 나오는가
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../store.mjs';

const FAULTS = { 'wheel-3-10': { id: 'wheel-3-10', kit: 'mood', machine: 'wheel', star: 2, title: '관람차 시험' } };
const A = { id: 'a', name: '지안' }, B = { id: 'b', name: '민서' };

test('짝 찾기 · 이어 하기 · 신고 · 접속이 나눈 표에 남고 지표가 맞다', async () => {
  const store = await openStore({ faults: FAULTS });
  if (store.kind === 'memory') return;   // PGlite 가 없으면 건너뜀
  const db = store.db;
  const t0 = Date.parse('2026-12-06T10:00:00Z');
  const s = { id: 's1', faultId: 'wheel-3-10', channel: '가상의 섬 1채널', openedAt: t0 };

  // 짝 찾기: 하나는 묶이고(1.2초), 하나는 시간 끝
  store.event('ticketOpen', { id: 't1', pid: 'a', name: '지안', faultId: 'wheel-3-10', role: 'code', at: t0 });
  store.event('ticketOpen', { id: 't2', pid: 'b', name: '민서', faultId: 'wheel-3-10', role: null, at: t0 });
  store.event('sessionOpen', { s, people: [{ ...A, role: 'code' }, { ...B, role: 'circuit' }] });
  store.event('ticketDone', { id: 't1', sessionId: 's1', waitedMs: 1200, at: t0 + 1200 });
  store.event('ticketDone', { id: 't2', sessionId: null, expired: true, waitedMs: 30000, at: t0 + 30000 });

  // 이어 하기: 남긴 판을 s1 이 받아 통과
  store.saveHandoff({ id: 'h1', faultId: 'wheel-3-10', role: 'circuit', by: B, st: {}, at: t0 });
  store.saveRecord({ id: 'r1', at: t0 + 60000, seconds: 60, attempts: 1, machine: 'wheel' },
    { ...s, handoffId: 'h1', rounds: [{ n: 1, pass: true, why: null, text: '통과' }] },
    [{ ...A, role: 'code', grade: 'A' }]);

  // 신고: 메시지 하나, 사람 하나, 없는 메시지(→ 사람으로)
  store.saveChat({ id: 'm1', fromId: 'b', from: '민서', text: '안녕', masked: false, at: t0 }, '가상의 섬 1채널');
  store.saveReport({ id: 'rep1', by: 'a', target: 'b', messageId: 'm1', reason: '욕', at: t0 });
  store.saveReport({ id: 'rep2', by: 'a', target: 'c', messageId: null, reason: '방해', at: t0 });
  store.saveReport({ id: 'rep3', by: 'a', target: 'b', messageId: 'nope', reason: '?', at: t0 });

  // 접속: 같은 날 두 번 → 한 줄, 다음 날 한 번 → 또 한 줄
  store.visit(A, t0, t0 + 600000);
  store.visit(A, t0 + 3600000, t0 + 3900000);
  store.visit(A, t0 + 86400000, t0 + 86400000 + 120000);
  await store.flush();

  const rows = async (sql) => (await db.query(sql)).rows;
  assert.deepEqual(await rows('SELECT ticket_id, session_id, waited_ms, expired_at IS NOT NULL AS expired FROM match_result ORDER BY ticket_id'),
    [{ ticket_id: 't1', session_id: 's1', waited_ms: 1200, expired: false }, { ticket_id: 't2', session_id: null, waited_ms: 30000, expired: true }]);
  assert.deepEqual(await rows('SELECT handoff_id, session_id FROM handoff_take'), [{ handoff_id: 'h1', session_id: 's1' }]);
  assert.deepEqual(await rows('SELECT report_id, message_id FROM report_message'), [{ report_id: 'rep1', message_id: 'm1' }]);
  assert.deepEqual(await rows('SELECT report_id, student_id FROM report_student ORDER BY report_id'),
    [{ report_id: 'rep2', student_id: 'c' }, { report_id: 'rep3', student_id: 'b' }]);
  assert.deepEqual(await rows("SELECT day::text AS day, seconds FROM visit_day ORDER BY day"),
    [{ day: '2026-12-06', seconds: 900 }, { day: '2026-12-07', seconds: 120 }]);

  const m = await store.metrics();
  assert.equal(m['짝 만남'].분자, 1);
  assert.equal(m['짝 만남'].분모, 2);
  assert.equal(m['짝 만남'].시간끝, 1);
  assert.equal(m['체류'].접속일, 2);
  assert.equal(m['주 2일 이상 접속'].분자, 1);
  await store.close();
});
