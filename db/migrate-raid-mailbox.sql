-- 이미 만든 DB(DB_DIR · DATABASE_URL)를 판 달 칸 없는 raid · 한 줄씩 꾸러미(mailbox_item)로 옮긴다. 한 번만 돌린다. 새 DB 는 schema.sql 만으로 된다.
-- 근거: db/ER.md 판단 8 · 10. migrate-bcnf.sql 다음에 돌린다.
BEGIN;

-- ① boss_month: 두 달의 기간이 겹치지 않게 (겹친 줄이 있으면 여기서 멈춘다 — 운영자 화면에서 기간을 먼저 고친다)
ALTER TABLE boss_month ADD CONSTRAINT boss_month_no_overlap EXCLUDE USING gist (daterange(starts_on, ends_on, '[]') WITH &&);

-- ② raid: boss_month_id 칸을 지우기 전에, 칸 값과 날짜로 찾은 달이 같은지 본다 (다르면 멈춘다)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM raid r JOIN boss_month b ON b.id = r.boss_month_id
             WHERE NOT ((r.started_at AT TIME ZONE 'Asia/Seoul')::date BETWEEN b.starts_on AND b.ends_on)) THEN
    RAISE EXCEPTION 'started_at 날짜가 boss_month_id 달 기간 밖인 판이 있습니다 — 먼저 확인하세요';
  END IF;
END $$;
DROP VIEW IF EXISTS month_ranking;
DROP INDEX IF EXISTS raid_month_idx;
ALTER TABLE raid DROP COLUMN boss_month_id;
CREATE OR REPLACE FUNCTION raid_in_boss_month() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM boss_month b
                 WHERE (NEW.started_at AT TIME ZONE 'Asia/Seoul')::date BETWEEN b.starts_on AND b.ends_on) THEN
    RAISE EXCEPTION '보스 달 기간 밖의 판입니다 (started_at %)', NEW.started_at;
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER raid_in_boss_month BEFORE INSERT OR UPDATE OF started_at ON raid
  FOR EACH ROW EXECUTE FUNCTION raid_in_boss_month();
CREATE INDEX IF NOT EXISTS raid_day_idx ON raid (((started_at AT TIME ZONE 'Asia/Seoul')::date));
CREATE OR REPLACE VIEW raid_month AS
  SELECT r.id AS raid_id, b.id AS boss_month_id
  FROM raid r
  JOIN boss_month b ON (r.started_at AT TIME ZONE 'Asia/Seoul')::date BETWEEN b.starts_on AND b.ends_on;
CREATE OR REPLACE VIEW month_ranking AS
  SELECT rm.boss_month_id, m.student_id, sum(m.damage) AS damage, count(*) AS raids,
         rank() OVER (PARTITION BY rm.boss_month_id ORDER BY sum(m.damage) DESC) AS rank
  FROM raid_member m
  JOIN raid r ON r.id = m.raid_id
  JOIN raid_month rm ON rm.raid_id = r.id
  WHERE m.student_id IS NOT NULL AND r.ended_at IS NOT NULL
  GROUP BY rm.boss_month_id, m.student_id;

-- ③ mailbox.items(jsonb 배열) → mailbox_item 한 줄씩. 같은 편지에 같은 이름이 두 번 있으면 개수를 더한다
CREATE TABLE IF NOT EXISTS mailbox_item (
  mailbox_id bigint REFERENCES mailbox(id) ON DELETE CASCADE,
  name       text CHECK (char_length(name) BETWEEN 1 AND 40),
  n          smallint NOT NULL CHECK (n BETWEEN 1 AND 99),
  PRIMARY KEY (mailbox_id, name)
);
INSERT INTO mailbox_item (mailbox_id, name, n)
  SELECT mb.id, e->>'name', sum((e->>'n')::int)
  FROM mailbox mb, jsonb_array_elements(mb.items) e
  GROUP BY mb.id, e->>'name'
  ON CONFLICT DO NOTHING;
ALTER TABLE mailbox DROP COLUMN items;

COMMIT;
