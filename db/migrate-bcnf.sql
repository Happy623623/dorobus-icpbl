-- 이미 만든 DB(DB_DIR · DATABASE_URL)를 BCNF 로 나눈 신고 · 접속 표로 옮긴다. 한 번만 돌린다. 새 DB 는 schema.sql 만으로 된다.
-- 근거: db/ER.md 판단 10. 원본: Happy623623 db/normalize-3nf-bcnf 의 migrate-normalize.sql ③ · ④ (지금 표에 있는 부분만)
BEGIN;

-- ① report → report + report_message + report_student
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

-- ② visit: day 칸을 없애고 (student_id, first_at) 를 키로, 하루 한 줄은 식 인덱스로
DROP INDEX IF EXISTS visit_day_idx;
ALTER TABLE visit DROP CONSTRAINT IF EXISTS visit_pkey;
ALTER TABLE visit DROP COLUMN day;
ALTER TABLE visit ADD PRIMARY KEY (student_id, first_at);
CREATE UNIQUE INDEX IF NOT EXISTS visit_student_day_idx ON visit (student_id, ((first_at AT TIME ZONE 'UTC')::date));
CREATE INDEX IF NOT EXISTS visit_day_idx ON visit (((first_at AT TIME ZONE 'UTC')::date));
CREATE OR REPLACE VIEW visit_day AS
  SELECT student_id, (first_at AT TIME ZONE 'UTC')::date AS day, first_at, last_at, seconds FROM visit;

COMMIT;
