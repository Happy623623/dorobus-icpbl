-- 이미 만든 DB(DB_DIR · DATABASE_URL)를 BCNF 분해 스키마로 옮긴다. 한 번만 돌린다. 새 DB 는 schema.sql 만으로 된다.
-- 근거: db/ER.md 판단 10. 표를 나누고 데이터를 옮긴 뒤 옛 칸을 지운다.
BEGIN;

-- 앞선 시안(복합 외래키)의 제약이 있으면 먼저 걷어낸다
ALTER TABLE match_ticket DROP CONSTRAINT IF EXISTS match_ticket_session_id_template_id_fkey;
ALTER TABLE handoff DROP CONSTRAINT IF EXISTS handoff_taken_session_id_template_id_fkey;
ALTER TABLE repair_session DROP CONSTRAINT IF EXISTS repair_session_id_template_id_key;

-- ① match_ticket → match_ticket + match_result
CREATE TABLE IF NOT EXISTS match_result (
  ticket_id     text PRIMARY KEY REFERENCES match_ticket(id) ON DELETE CASCADE,
  session_id    text REFERENCES repair_session(id),
  waited_ms     int NOT NULL CHECK (waited_ms >= 0),
  expired_at    timestamptz,
  cancelled     boolean NOT NULL DEFAULT false
);
INSERT INTO match_result (ticket_id, session_id, waited_ms, expired_at, cancelled)
  SELECT id, session_id, COALESCE(waited_ms, 0), expired_at, cancelled FROM match_ticket
  WHERE session_id IS NOT NULL OR expired_at IS NOT NULL OR cancelled OR waited_ms IS NOT NULL
  ON CONFLICT DO NOTHING;
ALTER TABLE match_ticket DROP COLUMN session_id, DROP COLUMN waited_ms, DROP COLUMN expired_at, DROP COLUMN cancelled;

-- ② handoff → handoff + handoff_take
CREATE TABLE IF NOT EXISTS handoff_take (
  handoff_id text PRIMARY KEY REFERENCES handoff(id) ON DELETE CASCADE,
  session_id text NOT NULL UNIQUE REFERENCES repair_session(id)
);
INSERT INTO handoff_take (handoff_id, session_id)
  SELECT id, taken_session_id FROM handoff WHERE taken_session_id IS NOT NULL
  ON CONFLICT DO NOTHING;
ALTER TABLE handoff DROP COLUMN taken_session_id;

-- ③ report → report + report_message + report_student
CREATE TABLE IF NOT EXISTS report_message (
  report_id  text PRIMARY KEY REFERENCES report(id) ON DELETE CASCADE,
  message_id text NOT NULL REFERENCES chat_message(id)
);
CREATE TABLE IF NOT EXISTS report_student (
  report_id  text PRIMARY KEY REFERENCES report(id) ON DELETE CASCADE,
  student_id text NOT NULL REFERENCES student(id)
);
INSERT INTO report_message (report_id, message_id)
  SELECT id, message_id FROM report WHERE message_id IS NOT NULL ON CONFLICT DO NOTHING;
INSERT INTO student (id, display_name)
  SELECT DISTINCT target_id, '신고 대상' FROM report
  WHERE message_id IS NULL AND COALESCE(target_id, '') <> ''
  ON CONFLICT DO NOTHING;
INSERT INTO report_student (report_id, student_id)
  SELECT id, target_id FROM report WHERE message_id IS NULL AND COALESCE(target_id, '') <> '' ON CONFLICT DO NOTHING;
ALTER TABLE report DROP COLUMN message_id, DROP COLUMN target_id;

-- ④ visit: day 칸을 없애고 (student_id, first_at) 를 키로, 하루 한 줄은 식 인덱스로
ALTER TABLE visit DROP CONSTRAINT IF EXISTS visit_pkey;
ALTER TABLE visit DROP COLUMN day;
ALTER TABLE visit ADD PRIMARY KEY (student_id, first_at);
CREATE UNIQUE INDEX IF NOT EXISTS visit_student_day_idx ON visit (student_id, ((first_at AT TIME ZONE 'UTC')::date));
CREATE OR REPLACE VIEW visit_day AS
  SELECT student_id, (first_at AT TIME ZONE 'UTC')::date AS day, first_at, last_at, seconds FROM visit;

COMMIT;
