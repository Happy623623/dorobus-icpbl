-- 도로랜드 가상의 섬 — 개념 설계(ER)를 그대로 옮긴 PostgreSQL 스키마
-- 그림·설명: db/ER.md · 근거: 기획/17 10절 + 기획/20 5절 · 서버(server/store.mjs)가 실제로 이 표에 쓴다.
-- 이름 규칙: 표는 단수 영어, 사람이 읽는 값은 한국어. 시간은 timestamptz. 지울 때 따라 지워지는 것만 ON DELETE CASCADE.

-- ① 커리큘럼 (회사 커리큘럼 맵: 레벨 8개 × 핵심 배움)
CREATE TABLE IF NOT EXISTS level (
  level      smallint PRIMARY KEY CHECK (level BETWEEN 1 AND 8),
  track      text NOT NULL CHECK (track IN ('SPARK', 'AWAKE')),
  project    text NOT NULL,
  kit        text
);
CREATE TABLE IF NOT EXISTS concept (
  id         text PRIMARY KEY,
  level      smallint REFERENCES level(level),          -- NULL = 공작소 도전 같은 레벨 밖 개념
  name       text NOT NULL
);

-- ② 사람
CREATE TABLE IF NOT EXISTS student (
  id           text PRIMARY KEY,                         -- 도로버스 학생 계정 id (시안은 기기 토큰)
  display_name text NOT NULL,
  dls_level    smallint REFERENCES level(level),         -- 지금 듣는 레벨. 모르면 NULL → '배웠어요' 표시로 대신
  class_weekday smallint CHECK (class_weekday BETWEEN 0 AND 6), -- DLS 수업 요일(0=일). 도로버스 연동 전엔 NULL
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz
);
CREATE TABLE IF NOT EXISTS student_concept (              -- '이 개념 배웠어요' (레벨 섞기 짝 찾기에 쓴다)
  student_id text REFERENCES student(id) ON DELETE CASCADE,
  concept_id text REFERENCES concept(id),
  source     text NOT NULL CHECK (source IN ('self', 'dorobus', 'repair')),
  marked_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, concept_id)
);
CREATE TABLE IF NOT EXISTS channel (
  name     text PRIMARY KEY,
  capacity smallint NOT NULL DEFAULT 30 CHECK (capacity > 0)
);

-- ③ 섬 · 기계 · 시즌 · 단계 (장소 이름은 회사 섬 지도를 따른다)
CREATE TABLE IF NOT EXISTS place (
  id   text PRIMARY KEY,
  name text NOT NULL,
  area text
);
CREATE TABLE IF NOT EXISTS machine (
  id              text PRIMARY KEY,
  name            text NOT NULL,
  place_id        text REFERENCES place(id),
  next_machine_id text REFERENCES machine(id),          -- 3단계를 마치면 열리는 다음 기계 (위로 키우지 않고 옆으로)
  CHECK (next_machine_id IS NULL OR next_machine_id <> id)
);
CREATE TABLE IF NOT EXISTS season (
  id        serial PRIMARY KEY,
  name      text NOT NULL,
  starts_on date NOT NULL,
  ends_on   date NOT NULL,
  CHECK (ends_on > starts_on)
);
CREATE TABLE IF NOT EXISTS stage (
  machine_id   text REFERENCES machine(id),
  season_id    int REFERENCES season(id),
  stage_no     smallint CHECK (stage_no BETWEEN 1 AND 3),
  goal         smallint NOT NULL DEFAULT 120 CHECK (goal > 0),
  completed_at timestamptz,
  PRIMARY KEY (machine_id, season_id, stage_no)
);

-- ④ 고장 (운영자가 만들고 · 생성형 AI 가 초안을 쓰고 · 검사를 통과한 것만 approved)
CREATE TABLE IF NOT EXISTS fault_template (
  id          text PRIMARY KEY,
  kit         text NOT NULL CHECK (kit IN ('arduino', 'mood', 'sonar', 'ir')),
  machine_id  text NOT NULL REFERENCES machine(id),
  concept_id  text REFERENCES concept(id),
  star        smallint NOT NULL CHECK (star BETWEEN 1 AND 3),
  title       text NOT NULL,
  definition  jsonb NOT NULL,                           -- faults/<id>.json 그대로 (판 처음 값 · 고를 수 있는 값 · 정답)
  source      text NOT NULL DEFAULT 'hand',             -- 'hand' | 'template:…' | 'llm:…'
  approved    boolean NOT NULL DEFAULT false
);

-- ⑤ 함께 고치기
CREATE TABLE IF NOT EXISTS repair_session (               -- 판 하나 = 둘이 같은 고장을 고치는 자리
  id           text PRIMARY KEY,
  template_id  text NOT NULL REFERENCES fault_template(id),
  channel_name text REFERENCES channel(name),
  opened_at    timestamptz NOT NULL,
  closed_at    timestamptz,
  outcome      text CHECK (outcome IN ('solved', 'left', 'handoff')),
  mixed_levels boolean NOT NULL DEFAULT false            -- 배운 아이 + 안 배운 아이로 묶였나
);
CREATE TABLE IF NOT EXISTS session_seat (                 -- 판의 손 둘. 이어 하기면 앞사람도 같은 손으로 남는다
  session_id text REFERENCES repair_session(id) ON DELETE CASCADE,
  student_id text REFERENCES student(id),
  role       text NOT NULL CHECK (role IN ('circuit', 'code')),
  joined_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, student_id)
);
CREATE TABLE IF NOT EXISTS attempt (                      -- 가상 시험 한 회차 (틀린 회차도 남긴다)
  session_id text REFERENCES repair_session(id) ON DELETE CASCADE,
  round      smallint CHECK (round > 0),
  pass       boolean NOT NULL,
  stop_cell  text CHECK (stop_cell IN ('code', 'link', 'parts', 'output')),
  why        text,
  log_line   text NOT NULL,
  PRIMARY KEY (session_id, round)
);
CREATE TABLE IF NOT EXISTS repair_record (                -- 통과한 판 (판 하나에 기록 하나)
  id         text PRIMARY KEY,
  session_id text NOT NULL UNIQUE REFERENCES repair_session(id),
  solved_at  timestamptz NOT NULL,
  seconds    int NOT NULL CHECK (seconds > 0),
  attempts   smallint NOT NULL CHECK (attempts > 0)
);
CREATE TABLE IF NOT EXISTS light_point (                  -- 관람차 전구 하나 = 기록 하나 (12줄 × 10)
  machine_id text,
  season_id  int,
  stage_no   smallint,
  line       smallint CHECK (line BETWEEN 1 AND 12),
  bulb       smallint CHECK (bulb BETWEEN 1 AND 10),
  record_id  text NOT NULL UNIQUE REFERENCES repair_record(id),
  PRIMARY KEY (machine_id, season_id, stage_no, line, bulb),
  FOREIGN KEY (machine_id, season_id, stage_no) REFERENCES stage(machine_id, season_id, stage_no)
);

-- ⑥ 보상 (셀로 진행을 살 수 없다 — 셀은 꾸미기에만)
CREATE TABLE IF NOT EXISTS contribution (
  student_id  text REFERENCES student(id) ON DELETE CASCADE,
  season_id   int REFERENCES season(id),
  points      int NOT NULL DEFAULT 0 CHECK (points >= 0),
  PRIMARY KEY (student_id, season_id)
);
CREATE TABLE IF NOT EXISTS title (
  id   text PRIMARY KEY,
  name text NOT NULL,
  rule text NOT NULL
);
CREATE TABLE IF NOT EXISTS student_title (
  student_id text REFERENCES student(id) ON DELETE CASCADE,
  title_id   text REFERENCES title(id),
  earned_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, title_id)
);
CREATE TABLE IF NOT EXISTS cell_ledger (                  -- 셀 장부: 얻은 곳·쓴 곳을 한 줄씩 (잔액 = 합)
  id         bigserial PRIMARY KEY,
  student_id text NOT NULL REFERENCES student(id) ON DELETE CASCADE,
  delta      int NOT NULL CHECK (delta <> 0),
  reason     text NOT NULL,
  ref        text,
  at         timestamptz NOT NULL DEFAULT now()
);

-- ⑦ 짝 찾기 · 이어 하기 · 안전
CREATE TABLE IF NOT EXISTS match_ticket (                 -- 짝 찾기 한 번 (지표: 30초 안 짝 만남 비율)
  id            text PRIMARY KEY,
  student_id    text NOT NULL REFERENCES student(id) ON DELETE CASCADE,
  template_id   text NOT NULL REFERENCES fault_template(id),
  role_wanted   text CHECK (role_wanted IN ('circuit', 'code')),
  knows_concept boolean NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  session_id    text REFERENCES repair_session(id),     -- 묶였으면 그 판
  waited_ms     int CHECK (waited_ms >= 0),
  expired_at    timestamptz,                            -- 30초 안에 못 묶이면
  cancelled     boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS visit (                        -- 하루 접속 (지표: 수업 없는 날 접속 · 체류 시간)
  student_id text REFERENCES student(id) ON DELETE CASCADE,
  day        date NOT NULL,
  first_at   timestamptz NOT NULL,
  last_at    timestamptz NOT NULL,
  seconds    int NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  PRIMARY KEY (student_id, day)
);
CREATE TABLE IF NOT EXISTS handoff (                      -- 내 쪽만 고쳐 두고 일어난 판 (다음 아이가 이어 받음)
  id               text PRIMARY KEY,
  template_id      text NOT NULL REFERENCES fault_template(id),
  filled_role      text NOT NULL CHECK (filled_role IN ('circuit', 'code')),
  left_by          text NOT NULL REFERENCES student(id),
  board            jsonb NOT NULL,
  left_at          timestamptz NOT NULL,
  taken_session_id text REFERENCES repair_session(id)
);
CREATE TABLE IF NOT EXISTS chat_message (                 -- 가린 뒤의 글만 남긴다
  id           text PRIMARY KEY,
  channel_name text NOT NULL REFERENCES channel(name),
  student_id   text NOT NULL REFERENCES student(id) ON DELETE CASCADE,
  text_masked  text NOT NULL,
  masked       boolean NOT NULL,
  at           timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS report (
  id          text PRIMARY KEY,
  reporter_id text NOT NULL REFERENCES student(id),
  target_id   text,
  message_id  text REFERENCES chat_message(id),
  reason      text,
  at          timestamptz NOT NULL,
  handled_at  timestamptz
);

-- 서버가 다시 켜질 때 빨리 되살리는 섬 상태 (정규화된 표에서 다시 계산할 수 있는 캐시)
CREATE TABLE IF NOT EXISTS island_snapshot (
  id         smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  machines   jsonb NOT NULL,
  bulb_names jsonb NOT NULL,
  handoffs   jsonb NOT NULL,
  saved_at   timestamptz NOT NULL DEFAULT now()
);

-- 개념 도감: 따로 저장하지 않는다 — 고친 기록에서 바로 나온다 (같은 사실을 두 번 저장하지 않음 = 정규화)
CREATE OR REPLACE VIEW concept_book AS
  SELECT ss.student_id, ft.concept_id, c.name AS concept_name, c.level,
         count(*) AS times, min(rr.solved_at) AS first_at
  FROM repair_record rr
  JOIN repair_session rs ON rs.id = rr.session_id
  JOIN session_seat ss ON ss.session_id = rs.id
  JOIN fault_template ft ON ft.id = rs.template_id
  JOIN concept c ON c.id = ft.concept_id
  GROUP BY ss.student_id, ft.concept_id, c.name, c.level;

-- 셀 잔액도 장부의 합으로
CREATE OR REPLACE VIEW cell_balance AS
  SELECT student_id, sum(delta) AS cells FROM cell_ledger GROUP BY student_id;

CREATE INDEX IF NOT EXISTS repair_session_template_idx ON repair_session (template_id);
CREATE INDEX IF NOT EXISTS session_seat_student_idx ON session_seat (student_id);
CREATE INDEX IF NOT EXISTS chat_message_channel_at_idx ON chat_message (channel_name, at DESC);
