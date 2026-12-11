// 저장소가 BCNF 로 나눈 표(report_message · report_student · visit)에 제대로 쓰고, 지표가 그 표에서 나오는가
// 원래 시험: Happy623623 db/normalize-3nf-bcnf 58628d7 (옛 고치기 표용) → 지금 표에 맞춰 신고 · 접속만 옮김
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../store.mjs';

const A = { id: 'a', name: '지안' };

test('신고 · 접속이 나눈 표에 남고 지표가 맞다', async () => {
  const store = await openStore();
  if (store.kind === 'memory') return;   // PGlite 가 없으면 건너뜀
  const db = store.db;
  const t0 = Date.parse('2026-12-06T10:00:00Z');

  // 신고: 글 하나, 사람 하나, 없는 글(→ 사람으로)
  store.saveChat({ id: 'm1', fromId: 'b', from: '민서', text: '안녕', masked: false, at: t0 }, '도로랜드 섬 1채널');
  store.saveReport({ id: 'rep1', by: 'a', byName: '지안', target: 'b', messageId: 'm1', reason: '욕', at: t0 });
  store.saveReport({ id: 'rep2', by: 'a', byName: '지안', target: 'c', messageId: null, reason: '방해', at: t0 });
  store.saveReport({ id: 'rep3', by: 'a', byName: '지안', target: 'b', messageId: 'nope', reason: '?', at: t0 });

  // 접속: 같은 날 두 번 → 한 줄, 다음 날 한 번 → 또 한 줄
  store.visit(A, t0, t0 + 600000);
  store.visit(A, t0 + 3600000, t0 + 3900000);
  store.visit(A, t0 + 86400000, t0 + 86400000 + 120000);
  await store.flush();

  const rows = async (sql) => (await db.query(sql)).rows;
  assert.deepEqual(await rows('SELECT report_id, message_id FROM report_message'), [{ report_id: 'rep1', message_id: 'm1' }]);
  assert.deepEqual(await rows('SELECT report_id, student_id FROM report_student ORDER BY report_id'),
    [{ report_id: 'rep2', student_id: 'c' }, { report_id: 'rep3', student_id: 'b' }]);
  assert.deepEqual(await rows('SELECT day::text AS day, seconds FROM visit_day ORDER BY day'),
    [{ day: '2026-12-06', seconds: 900 }, { day: '2026-12-07', seconds: 120 }]);
  // 하루 한 줄은 식 인덱스가 지킨다: 같은 날(한국 12/6 23시) 다른 시각으로 직접 넣으면 거절
  await assert.rejects(db.query("INSERT INTO visit (student_id, first_at, last_at) VALUES ('a', '2026-12-06T14:00:00Z', '2026-12-06T14:10:00Z')"));
  // 날짜는 한국 시간: 12/7 15:30 UTC = 12/8 00:30 KST → 새 날 (UTC 로 셌다면 12/7 줄과 겹쳐 거절됐을 것)
  await db.query("INSERT INTO visit (student_id, first_at, last_at) VALUES ('a', '2026-12-07T15:30:00Z', '2026-12-07T15:40:00Z')");
  assert.deepEqual(await rows("SELECT day::text AS day FROM visit_day WHERE first_at = '2026-12-07T15:30:00Z'"), [{ day: '2026-12-08' }]);
  await db.query("DELETE FROM visit WHERE first_at = '2026-12-07T15:30:00Z'");
  // 신고 대상은 둘 중 하나에만 (글 신고가 사람 표에 새지 않음)
  assert.deepEqual(await rows('SELECT count(*)::int AS n FROM report_message rm JOIN report_student rs USING (report_id)'), [{ n: 0 }]);

  const m = await store.metrics();
  assert.equal(m['체류'].접속일, 2);
  assert.equal(m['주 2일 이상 접속'].분자, 1);
  assert.equal(m['신고'].값, 3);
  await store.close();
});
