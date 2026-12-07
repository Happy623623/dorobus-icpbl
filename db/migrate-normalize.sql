-- 이미 만든 DB(DB_DIR · DATABASE_URL)에 정규화 제약을 더한다. 한 번만 돌린다. 새 DB 는 schema.sql 만으로 된다.
-- 근거: db/ER.md 판단 10 (3NF: match_ticket · handoff · report, BCNF: visit)
BEGIN;

-- 3NF: 티켓 · 이어 하기의 고장 = 판의 고장
ALTER TABLE repair_session ADD UNIQUE (id, template_id);
ALTER TABLE match_ticket ADD FOREIGN KEY (session_id, template_id) REFERENCES repair_session(id, template_id);
ALTER TABLE handoff ADD FOREIGN KEY (taken_session_id, template_id) REFERENCES repair_session(id, template_id);

-- 3NF: 신고 대상은 메시지 또는 사람 중 하나만 (메시지 신고면 작성자는 chat_message 에서)
UPDATE report SET target_id = NULL WHERE message_id IS NOT NULL OR target_id = '';
INSERT INTO student (id, display_name)
  SELECT DISTINCT target_id, '신고 대상' FROM report WHERE target_id IS NOT NULL
  ON CONFLICT DO NOTHING;
ALTER TABLE report ADD FOREIGN KEY (target_id) REFERENCES student(id);
ALTER TABLE report ADD CHECK (message_id IS NULL OR target_id IS NULL);

-- BCNF: visit.day 는 first_at 의 UTC 날짜 (서버 store.mjs visit 과 같은 기준)
ALTER TABLE visit ADD CHECK (day = (first_at AT TIME ZONE 'UTC')::date);

COMMIT;
