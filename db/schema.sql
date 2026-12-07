-- 도로랜드 가상의 섬 — 개념 설계(ER)를 그대로 옮긴 PostgreSQL 스키마
-- 그림·설명: db/ER.md · 근거: 기획/17 10절 + 기획/20 5절 + 기획/24(능력치 · 등급) · 서버(server/store.mjs)가 실제로 이 표에 쓴다.
-- 이름 규칙: 표는 단수 영어, 사람이 읽는 값은 한국어. 시간은 timestamptz. 지울 때 따라 지워지는 것만 ON DELETE CASCADE.

-- ① 개념 (분야 4칸 묶음: M 메이킹 · C 컴퓨팅 · I AI · D 디지털 — 프로토타입/faults/concepts.json)
CREATE TABLE IF NOT EXISTS concept (
  id         text PRIMARY KEY,
  field      char(1) NOT NULL CHECK (field IN ('M', 'C', 'I', 'D')),
  name       text NOT NULL
);

-- ② 사람 · 능력치
CREATE TABLE IF NOT EXISTS student (
  id           text PRIMARY KEY,                         -- 도로버스 학생 계정 id (시안은 기기 토큰)
  display_name text NOT NULL,
  shards       int NOT NULL DEFAULT 0 CHECK (shards >= 0), -- 빛 조각 (등급마다 받고, 광장 쇼에 쓰면 없어진다)
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz
);
CREATE TABLE IF NOT EXISTS player_stat (                  -- 분야별 경험치. 레벨 = 1 + xp / 100 (rules.json)
  player_id  text REFERENCES student(id) ON DELETE CASCADE,
  field      char(1) CHECK (field IN ('M', 'C', 'I', 'D')),
  xp         int NOT NULL DEFAULT 0 CHECK (xp >= 0),
  PRIMARY KEY (player_id, field)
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
  kit         text NOT NULL CHECK (kit IN ('arduino', 'mood', 'sonar', 'ir', 'dots')),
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
  outcome      text CHECK (outcome IN ('solved', 'left', 'handoff'))
);
CREATE TABLE IF NOT EXISTS session_seat (                 -- 판의 손 둘. 이어 하기면 앞사람도 같은 손으로 남는다
  session_id text REFERENCES repair_session(id) ON DELETE CASCADE,
  student_id text REFERENCES student(id),
  role       text NOT NULL CHECK (role IN ('circuit', 'code')),
  joined_at  timestamptz NOT NULL DEFAULT now(),
  hints      smallint NOT NULL DEFAULT 0 CHECK (hints BETWEEN 0 AND 3),  -- 이 사람이 연 힌트 수
  grade      char(1) CHECK (grade IN ('S', 'A', 'B')),    -- 통과했을 때 이 사람의 등급 (사람마다 따로)
  PRIMARY KEY (session_id, student_id)
);
CREATE TABLE IF NOT EXISTS attempt (                      -- 가상 시험 한 번 (틀린 시험도 남긴다)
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
  grade      char(1) NOT NULL DEFAULT 'B' CHECK (grade IN ('S', 'A', 'B')),  -- 전구 빛: B 흰 · A 파랑 · S 금 (다시 고쳐 올릴 수만 있다)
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
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS match_result (                 -- 짝 찾기가 끝난 결과 (BCNF: 판이 정하는 고장을 티켓 표에 두지 않으려고 나눴다)
  ticket_id     text PRIMARY KEY REFERENCES match_ticket(id) ON DELETE CASCADE,
  session_id    text REFERENCES repair_session(id),     -- 묶였으면 그 판
  waited_ms     int NOT NULL CHECK (waited_ms >= 0),
  expired_at    timestamptz,                            -- 30초 안에 못 묶이면
  cancelled     boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS visit (                        -- 하루 접속 (지표: 주 2일 이상 접속 · 체류 시간)
  student_id text REFERENCES student(id) ON DELETE CASCADE,
  first_at   timestamptz NOT NULL,                       -- 날짜(day)는 칸으로 두지 않는다 (BCNF: first_at → day) — visit_day 뷰에서
  last_at    timestamptz NOT NULL,
  seconds    int NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  PRIMARY KEY (student_id, first_at)
);
-- 아이마다 하루 한 줄 (날짜는 서버와 같은 UTC 기준). 칸이 아니라 식 인덱스라 표는 BCNF 그대로
CREATE UNIQUE INDEX IF NOT EXISTS visit_student_day_idx ON visit (student_id, ((first_at AT TIME ZONE 'UTC')::date));
CREATE TABLE IF NOT EXISTS handoff (                      -- 내 쪽만 고쳐 두고 일어난 판 (다음 아이가 이어 받음)
  id               text PRIMARY KEY,
  template_id      text NOT NULL REFERENCES fault_template(id),
  filled_role      text NOT NULL CHECK (filled_role IN ('circuit', 'code')),
  left_by          text NOT NULL REFERENCES student(id),
  board            jsonb NOT NULL,
  left_at          timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS handoff_take (                 -- 남긴 판을 누가 이어 받았나 (BCNF: 판이 정하는 고장을 handoff 에 두지 않으려고 나눴다)
  handoff_id text PRIMARY KEY REFERENCES handoff(id) ON DELETE CASCADE,
  session_id text NOT NULL UNIQUE REFERENCES repair_session(id)
);
CREATE TABLE IF NOT EXISTS chat_message (                 -- 가린 뒤의 글만 남긴다
  id           text PRIMARY KEY,
  channel_name text NOT NULL REFERENCES channel(name),
  student_id   text NOT NULL REFERENCES student(id) ON DELETE CASCADE,
  text_masked  text NOT NULL,
  masked       boolean NOT NULL,
  at           timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS report (                       -- 신고 한 건. 대상은 아래 두 표 중 하나에 (메시지 신고면 작성자는 chat_message 에서)
  id          text PRIMARY KEY,
  reporter_id text NOT NULL REFERENCES student(id),
  reason      text,
  at          timestamptz NOT NULL,
  handled_at  timestamptz
);
CREATE TABLE IF NOT EXISTS report_message (               -- 메시지를 신고
  report_id  text PRIMARY KEY REFERENCES report(id) ON DELETE CASCADE,
  message_id text NOT NULL REFERENCES chat_message(id)
);
CREATE TABLE IF NOT EXISTS report_student (               -- 사람을 신고 (메시지 없이)
  report_id  text PRIMARY KEY REFERENCES report(id) ON DELETE CASCADE,
  student_id text NOT NULL REFERENCES student(id)
);

-- 서버가 다시 켜질 때 빨리 되살리는 섬 상태 (정규화된 표에서 다시 계산할 수 있는 캐시)
CREATE TABLE IF NOT EXISTS island_snapshot (
  id         smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  machines   jsonb NOT NULL,
  bulb_names jsonb NOT NULL,
  bulb_grades jsonb NOT NULL DEFAULT '{}',
  handoffs   jsonb NOT NULL,
  saved_at   timestamptz NOT NULL DEFAULT now()
);

-- 개념 도감: 따로 저장하지 않는다 — 고친 기록에서 바로 나온다 (같은 사실을 두 번 저장하지 않음 = 정규화)
CREATE OR REPLACE VIEW concept_book AS
  SELECT ss.student_id, ft.concept_id, c.name AS concept_name, c.field,
         count(*) AS times, min(rr.solved_at) AS first_at
  FROM repair_record rr
  JOIN repair_session rs ON rs.id = rr.session_id
  JOIN session_seat ss ON ss.session_id = rs.id
  JOIN fault_template ft ON ft.id = rs.template_id
  JOIN concept c ON c.id = ft.concept_id
  GROUP BY ss.student_id, ft.concept_id, c.name, c.field;

-- 고장별 최고 등급도 기록에서 (이달 순위 = Σ rank × 별)
CREATE OR REPLACE VIEW player_best AS
  SELECT ss.student_id, rs.template_id,
         (array_agg(ss.grade ORDER BY CASE ss.grade WHEN 'S' THEN 3 WHEN 'A' THEN 2 ELSE 1 END DESC))[1] AS grade
  FROM session_seat ss
  JOIN repair_session rs ON rs.id = ss.session_id
  WHERE ss.grade IS NOT NULL
  GROUP BY ss.student_id, rs.template_id;

-- 하루 접속을 날짜와 함께 (지표 계산용)
CREATE OR REPLACE VIEW visit_day AS
  SELECT student_id, (first_at AT TIME ZONE 'UTC')::date AS day, first_at, last_at, seconds FROM visit;

-- 셀 잔액도 장부의 합으로
CREATE OR REPLACE VIEW cell_balance AS
  SELECT student_id, sum(delta) AS cells FROM cell_ledger GROUP BY student_id;

CREATE INDEX IF NOT EXISTS repair_session_template_idx ON repair_session (template_id);
CREATE INDEX IF NOT EXISTS session_seat_student_idx ON session_seat (student_id);
CREATE INDEX IF NOT EXISTS chat_message_channel_at_idx ON chat_message (channel_name, at DESC);
