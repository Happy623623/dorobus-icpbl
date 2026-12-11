-- 도로랜드 가상의 섬 — 지금 게임(월드 보스 토벌)의 PostgreSQL 스키마
-- 그림 · 설계 판단: db/ER.md (node db/er.mjs 가 이 파일에서 그림을 만든다) · 고리: 기획/34 'DB 장'
-- 차례 = 게임 고리 차례: 미니게임 → 스킬 → QWER 장착 → 월드 보스 → 퀴즈 땅 → 보상 → (다음 달 = boss_month 새 줄)
--   맨 위 '바탕' 묶음은 서버(server/store.mjs)가 지금 실제로 쓰는 표다 — 칸 이름을 바꾸지 않는다.
-- 숫자 범위(CHECK)는 게임 코드와 같다: 프로토타입/js/skills.js · raid-core.js · ops.js(운영자 화면 검사) · server/party.mjs
-- 이름 규칙: 표는 단수 영어, 사람이 읽는 값은 한국어. 시간은 timestamptz. 지울 때 따라 지워지는 것만 ON DELETE CASCADE.

-- ═══════════ 바탕 · 다시 왔나 · 안전 (서버가 지금 쓰는 표 5개 + 칭호) ═══════════
CREATE TABLE IF NOT EXISTS student (
  id           text PRIMARY KEY,                         -- 도로버스 학생 계정 id (시안은 기기 토큰)
  display_name text NOT NULL,
  level        smallint NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 30),   -- 사람 레벨 = 체급(피해) · 체력 (party.mjs LEVEL_MAX)
  exp          real NOT NULL DEFAULT 0 CHECK (exp >= 0 AND exp < 1),        -- 다음 레벨까지 (0~1)
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz
);
CREATE TABLE IF NOT EXISTS channel (                      -- 섬 채널 하나 = 같이 걷고 채팅하는 방
  name     text PRIMARY KEY,
  capacity smallint NOT NULL DEFAULT 30 CHECK (capacity > 0)
);
CREATE TABLE IF NOT EXISTS chat_message (                 -- 가린 뒤의 글만 남긴다 (원래 글은 저장하지 않음)
  id           text PRIMARY KEY,
  channel_name text NOT NULL REFERENCES channel(name),
  student_id   text NOT NULL REFERENCES student(id) ON DELETE CASCADE,
  text_masked  text NOT NULL,
  masked       boolean NOT NULL,
  at           timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS report (                       -- 신고. 무엇을 신고했나는 아래 두 표 중 하나 (ER.md 판단 10)
  id          text PRIMARY KEY,
  reporter_id text NOT NULL REFERENCES student(id),
  reason      text,
  at          timestamptz NOT NULL,
  handled_at  timestamptz
);
CREATE TABLE IF NOT EXISTS report_message (               -- 글을 신고 (쓴 아이는 chat_message 에서 나온다 — 여기 다시 적지 않는다 = BCNF)
  report_id  text PRIMARY KEY REFERENCES report(id) ON DELETE CASCADE,
  message_id text NOT NULL REFERENCES chat_message(id)
);
CREATE TABLE IF NOT EXISTS report_student (               -- 사람을 신고 (글 없이)
  report_id  text PRIMARY KEY REFERENCES report(id) ON DELETE CASCADE,
  student_id text NOT NULL REFERENCES student(id)
);
CREATE TABLE IF NOT EXISTS visit (                        -- 하루 접속 (지표: 주 2일 이상 접속 · 체류 시간)
  student_id text REFERENCES student(id) ON DELETE CASCADE,
  first_at   timestamptz NOT NULL,                        -- 날짜(day)는 칸으로 두지 않는다 (first_at → day 라 BCNF 가 깨짐) — 뷰 visit_day 에서
  last_at    timestamptz NOT NULL,
  seconds    int NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  PRIMARY KEY (student_id, first_at)
);
-- 아이마다 하루 한 줄 (날짜는 한국 시간 — 보스 달 raid_month 와 같은 달력). 칸이 아니라 식 인덱스라 표는 BCNF 그대로
CREATE UNIQUE INDEX IF NOT EXISTS visit_student_day_idx ON visit (student_id, ((first_at AT TIME ZONE 'Asia/Seoul')::date));
CREATE TABLE IF NOT EXISTS title (                        -- 칭호 (칭호북 T) — 운영자 화면 '보상표'가 이름 · 조건 · 목표를 고친다
  id   text PRIMARY KEY,                                  -- 'first-raid' · 'rank-3' …
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 16),
  how  text NOT NULL,
  goal smallint NOT NULL DEFAULT 1 CHECK (goal BETWEEN 1 AND 99)
);
CREATE TABLE IF NOT EXISTS student_title (
  student_id text REFERENCES student(id) ON DELETE CASCADE,
  title_id   text REFERENCES title(id),
  earned_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, title_id)                      -- 같은 칭호는 한 번만
);

-- ═══════════ ① 미니게임 — 기구마다 하나, 깨면 그 기구 계열 스킬이 열리고 자란다 ═══════════
CREATE TABLE IF NOT EXISTS minigame (                     -- 스킬 도감의 한 줄 = 기구 하나 (skills.js FAMILIES)
  id         text PRIMARY KEY,                            -- 'coaster' · 'wheel' · 'harmonia' · 'board' · 'safari' · 'rain'
  ride       text NOT NULL,                               -- 기구 이름 (롤러코스터 · 관람차 … · 산성비) — 회사 섬 지도 이름
  skill_line text NOT NULL,                               -- 이 기구가 여는 스킬 계열 (물 · 햇빛 · 숲 · 소리 …) — 기구의 원문 기능
  opens_at   text NOT NULL,                               -- 여는 곳 ('롤러코스터 점검대' · '산성비 오락기')
  is_base    boolean NOT NULL DEFAULT false               -- 처음부터 열린 기본 계열 (롤러코스터 = 물)
);
CREATE TABLE IF NOT EXISTS minigame_run (                 -- 미니게임 한 판
  id          bigserial PRIMARY KEY,
  student_id  text NOT NULL REFERENCES student(id) ON DELETE CASCADE,
  minigame_id text NOT NULL REFERENCES minigame(id),
  played_at   timestamptz NOT NULL DEFAULT now(),
  seconds     smallint NOT NULL CHECK (seconds BETWEEN 0 AND 3600),
  score       int NOT NULL DEFAULT 0 CHECK (score >= 0),  -- 코스터 = 달린 m · 산성비 = 점수
  result      jsonb NOT NULL DEFAULT '{}',                -- 게임마다 모양이 다른 나머지 (코스터 신호등 수 · 깬 과제, 산성비 맞힘 · 놓침)
  xp_given    int NOT NULL DEFAULT 0 CHECK (xp_given >= 0), -- 이 판이 스킬에 준 경험치 합 (미니게임 = 크게, skills.js XP_MINIGAME)
  skipped     boolean NOT NULL DEFAULT false              -- 아직 미니게임이 없는 기구: '끝까지 했다 치고 넘어가기' (시연용)
);

-- ═══════════ ② 스킬 — 열림 · 레벨 ═══════════
CREATE TABLE IF NOT EXISTS skill (                        -- 스킬 도감 (skills.js LIST · KIN · BASIC)
  id            text PRIMARY KEY,                         -- 'dash' · 'wheel-dash' … · 'basic'(물총)
  minigame_id   text REFERENCES minigame(id),             -- 계열 = 이 스킬을 여는 미니게임 (물총은 NULL: 늘 있음)
  base_skill_id text REFERENCES skill(id),                -- 계열 스킬은 같은 모양 물 스킬의 숫자를 그대로 쓴다 (숫자를 베끼지 않음)
  name          text NOT NULL,
  damage_lv1    int CHECK (damage_lv1 BETWEEN 10 AND 100000),            -- 체급 1 피해 — 운영자 화면 '스킬 숫자'
  cooldown_s    numeric(5,2) CHECK (cooldown_s BETWEEN 0.1 AND 120),
  range_m       numeric(4,1) CHECK (range_m BETWEEN 1 AND 30),
  CHECK (base_skill_id IS NULL OR base_skill_id <> id),
  -- 숫자는 원본 스킬에만: 원본이면 셋 다 있고, 계열 스킬이면 셋 다 비고 계열이 있다
  CHECK ((base_skill_id IS NULL AND damage_lv1 IS NOT NULL AND cooldown_s IS NOT NULL AND range_m IS NOT NULL)
      OR (base_skill_id IS NOT NULL AND minigame_id IS NOT NULL AND damage_lv1 IS NULL AND cooldown_s IS NULL AND range_m IS NULL))
);
CREATE TABLE IF NOT EXISTS student_skill (                -- 아이가 연 스킬 (줄이 있으면 열림 · 없으면 잠김)
  student_id text REFERENCES student(id) ON DELETE CASCADE,
  skill_id   text REFERENCES skill(id),
  level      smallint NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 10),  -- skills.js MAX_LEVEL · 이펙트 단계 1(1~4) · 2(5~9) · 3(10)
  xp         int NOT NULL DEFAULT 0 CHECK (xp >= 0),      -- 다음 레벨까지 쌓인 경험치 (미니게임에서 크게, 쓰면 조금)
  opened_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (skill_id <> 'basic'),                            -- 물총은 늘 있으니 열 것이 없다
  PRIMARY KEY (student_id, skill_id)
);

-- ═══════════ ③ QWER 장착 — 도감에서 끌어 넣기 ═══════════
CREATE TABLE IF NOT EXISTS loadout (
  student_id text NOT NULL,
  slot       char(1) NOT NULL CHECK (slot IN ('Q', 'W', 'E', 'R')),
  skill_id   text NOT NULL,
  PRIMARY KEY (student_id, slot),                         -- 칸 하나에 스킬 하나
  UNIQUE (student_id, skill_id),                          -- 같은 스킬을 두 칸에 못 끼운다
  -- 연 스킬만 끼운다: (아이, 스킬)이 student_skill 에 있어야 한다 (잠긴 스킬 · 물총은 여기서 막힌다)
  FOREIGN KEY (student_id, skill_id) REFERENCES student_skill(student_id, skill_id) ON DELETE CASCADE
);

-- ═══════════ ④ 월드 보스 — 한 달에 한 마리, 섬 전체가 같이 깎는 HP ═══════════
CREATE TABLE IF NOT EXISTS boss_month (                   -- 한 달 = 한 줄 (= 시즌. 새 달은 새 줄, 표 모양은 그대로). 기간은 겹치지 않는다 → 날짜 하나 = 달 하나
  id         serial PRIMARY KEY,
  month      date NOT NULL UNIQUE CHECK (extract(day FROM month) = 1),       -- 그 달 1일
  boss_name  text NOT NULL CHECK (char_length(boss_name) BETWEEN 1 AND 12),  -- '롤롤이'
  max_hp     bigint NOT NULL CHECK (max_hp BETWEEN 1000 AND 10000000000),     -- 섬 전체 HP (ops.js setBoss 범위)
  hp_left    bigint NOT NULL CHECK (hp_left >= 0),        -- 일부러 둔 반정규화 칸: 판이 끝날 때 한 번 뺀다 (ER.md 판단 3)
  starts_on  date NOT NULL,
  ends_on    date NOT NULL,
  cleared_at timestamptz,                                 -- HP 0 이 된 때 = 이달 토벌 완료 → 순위 보상
  CHECK (hp_left <= max_hp),
  CHECK (ends_on >= starts_on),
  CHECK (cleared_at IS NULL OR hp_left = 0),              -- 운영자가 HP 를 다시 채우면 완료도 풀어야 한다
  CONSTRAINT boss_month_no_overlap EXCLUDE USING gist (daterange(starts_on, ends_on, '[]') WITH &&)   -- 두 달의 기간이 겹치지 않는다 (판이 어느 달인지 날짜로 하나만 나오게)
);
CREATE TABLE IF NOT EXISTS raid (                         -- 토벌 한 판 = 파티 하나가 들어가 3분 안에 싸운 것. 어느 달인지는 칸으로 두지 않는다 (started_at → 달 이라 BCNF 가 깨짐) — 뷰 raid_month 에서
  id            bigserial PRIMARY KEY,
  seed          bigint NOT NULL,                          -- 판 난수 (같은 seed = 같은 퀴즈 · 패턴, 다시 보기)
  started_at    timestamptz NOT NULL DEFAULT now(),
  ended_at      timestamptz,                              -- NULL = 아직 싸우는 중. 끝 표시 = 섬 HP 에 반영했다는 표시
  outcome       text CHECK (outcome IN ('won', 'timeup', 'skip', 'left')),   -- 이김 · 시간 끝 · 건너뜀 · 파티장이 나감
  seconds       smallint CHECK (seconds BETWEEN 0 AND 180),                   -- raid-core CFG.timeMax
  CHECK ((ended_at IS NULL) = (outcome IS NULL))
);
-- 판은 보스 달 기간 안에만 연다 (전엔 boss_month_id NOT NULL 외래 키가 지키던 것). 날짜는 한국 시간 — 아이들이 보는 달력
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
CREATE TABLE IF NOT EXISTS raid_member (                  -- 판의 자리 넷 (아이 × 판 = M:N 연결 표, 빈자리는 봇)
  raid_id    bigint REFERENCES raid(id) ON DELETE CASCADE,
  seat       smallint CHECK (seat BETWEEN 0 AND 3),       -- 0 = 파티장 (party.mjs PARTY_MAX 4)
  student_id text REFERENCES student(id) ON DELETE SET NULL,   -- NULL = 봇 자리, 또는 계정을 지운 아이 (딜은 남아 섬 HP 와 맞는다)
  is_bot     boolean NOT NULL DEFAULT false,              -- 봇이 몰았나 (아이가 나가면 그 자리를 봇이 이어 받는다)
  level      smallint NOT NULL CHECK (level BETWEEN 1 AND 30),   -- 그 판의 사람 레벨 (봇도)
  damage     bigint NOT NULL DEFAULT 0 CHECK (damage >= 0),      -- 이 자리가 넣은 딜
  PRIMARY KEY (raid_id, seat),
  UNIQUE (raid_id, student_id)                            -- 한 아이는 한 판에 한 자리
);

-- ═══════════ ⑤ 퀴즈 땅 — 보스 HP 75% 에 O · X, 35% 에 보기 넷. 정답 칸에 서 있어야 산다 ═══════════
CREATE TABLE IF NOT EXISTS quiz_question (                -- 문제 은행 (운영자 화면 '보스 퀴즈', 60개까지)
  id       serial PRIMARY KEY,
  field    text NOT NULL CHECK (field IN ('디지털', 'AI', '메이킹', '컴퓨팅')),   -- DIMC 4역량
  kind     text NOT NULL CHECK (kind IN ('ox', 'choice4')),                     -- O · X 는 보기 둘, 보기 넷은 넷 (운영자 화면이 넣을 때 확인)
  body     text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 40),           -- 5초 안에 읽히게
  active   boolean NOT NULL DEFAULT true                  -- 지우지 않고 내린다 (지난 판 답이 이 문제를 가리킨다)
);
CREATE TABLE IF NOT EXISTS quiz_choice (                  -- 보기 하나 = 한 줄 (한 칸에 보기 여럿을 몰지 않는다 = 제1정규형)
  question_id int REFERENCES quiz_question(id) ON DELETE CASCADE,
  no          smallint CHECK (no BETWEEN 0 AND 3),        -- 칸 번호 (O · X 는 0 · 1)
  body        text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 10),
  is_correct  boolean NOT NULL DEFAULT false,             -- 정답은 문제마다 하나 (아래 quiz_choice_one_correct)
  PRIMARY KEY (question_id, no)
);
CREATE TABLE IF NOT EXISTS quiz_answer (                  -- 자리 하나가 문제 하나에 선 칸
  raid_id     bigint NOT NULL,
  seat        smallint NOT NULL,
  question_id int NOT NULL REFERENCES quiz_question(id),
  chosen      smallint,                                   -- 서 있던 칸 (NULL = 어느 칸에도 없었음)
  is_correct  boolean NOT NULL,                           -- 그때의 정답으로 매긴 결과 (나중에 문제를 고쳐도 그대로)
  PRIMARY KEY (raid_id, seat, question_id),
  FOREIGN KEY (raid_id, seat) REFERENCES raid_member(raid_id, seat) ON DELETE CASCADE,
  FOREIGN KEY (question_id, chosen) REFERENCES quiz_choice(question_id, no)   -- 있는 보기에만 설 수 있다
);

-- ═══════════ ⑥ 보상 — 셀은 조금, 나머지는 스킬 성장 · 치장 · 순위 (셀로 진행을 살 수 없다) ═══════════
CREATE TABLE IF NOT EXISTS cosmetic (                     -- 치장 (머리에 쓰는 것, data.js cosmetics)
  id          text PRIMARY KEY,                           -- 'rollo-helmet' …
  name        text NOT NULL,
  slot        text NOT NULL DEFAULT 'head' CHECK (slot IN ('head')),
  description text,
  buyable     boolean NOT NULL DEFAULT false              -- 토벌 치장은 셀로 못 산다
);
CREATE TABLE IF NOT EXISTS reward_rule (                  -- 이달 보상표 (운영자 화면 '보상표'). 새 달 = 지난 달 줄을 복사해 고친다
  id            serial PRIMARY KEY,
  boss_month_id int NOT NULL REFERENCES boss_month(id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('raid', 'rank', 'first_clear')),  -- 판마다 · 완료 때 이달 딜 순위로 · 처음 토벌 성공
  rank_max      smallint CHECK (rank_max BETWEEN 1 AND 100),   -- rank 칸: 몇 위까지 (NULL = 모두에게)
  cells         int NOT NULL DEFAULT 0,
  item_name     text,
  item_count    smallint NOT NULL DEFAULT 0 CHECK (item_count BETWEEN 0 AND 99),
  title_id      text REFERENCES title(id),
  cosmetic_id   text REFERENCES cosmetic(id),
  CHECK (kind = 'rank' OR rank_max IS NULL),
  CHECK ((kind = 'raid' AND cells BETWEEN 0 AND 500) OR (kind = 'rank' AND cells BETWEEN 0 AND 5000) OR (kind = 'first_clear' AND cells = 0)),
  CHECK ((kind = 'first_clear') = (cosmetic_id IS NOT NULL)),
  CHECK (item_name IS NOT NULL OR item_count = 0)
);
CREATE TABLE IF NOT EXISTS cell_ledger (                  -- 셀 장부: 얻은 곳 · 쓴 곳을 한 줄씩 (잔액 = 합, 뷰 cell_balance)
  id         bigserial PRIMARY KEY,
  student_id text NOT NULL REFERENCES student(id) ON DELETE CASCADE,
  delta      int NOT NULL CHECK (delta <> 0),
  reason     text NOT NULL CHECK (reason IN ('start', 'raid', 'mail', 'shop')),   -- 처음 · 판 보상 · 편지 받기 · 상점
  ref        text NOT NULL,                               -- 무엇 때문인가 (판 id · 편지 id · 주문 id)
  at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, reason, ref),                       -- 같은 판 · 같은 편지로 두 번 받지 못한다
  CHECK ((reason = 'shop') = (delta < 0))                 -- 쓰는 곳은 상점뿐
);
CREATE TABLE IF NOT EXISTS mailbox (                      -- 우편함 (도로버스에 이미 있는 그릇) — 보상 편지
  id            bigserial PRIMARY KEY,
  student_id    text NOT NULL REFERENCES student(id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('notice', 'raid', 'rank', 'first_clear')),
  raid_id       bigint REFERENCES raid(id),               -- 판 보상 편지면 그 판
  boss_month_id int REFERENCES boss_month(id),            -- 달 보상 편지(순위 · 처음 토벌 성공)면 그 달
  sender        text NOT NULL DEFAULT '도로랜드 운영실',
  title         text NOT NULL,
  body          text,
  cells         int NOT NULL DEFAULT 0 CHECK (cells BETWEEN 0 AND 5000),
  cosmetic_id   text REFERENCES cosmetic(id),
  sent_at       timestamptz NOT NULL DEFAULT now(),       -- 꾸러미(도로버스 인벤토리로 넘기는 물건)는 mailbox_item 에 한 줄씩
  read_at       timestamptz,
  claimed_at    timestamptz,                              -- 받기를 누른 때 (셀은 이때 장부에 reason 'mail' 로)
  CHECK ((kind = 'raid') = (raid_id IS NOT NULL)),
  CHECK ((kind IN ('rank', 'first_clear')) = (boss_month_id IS NOT NULL)),
  UNIQUE (student_id, raid_id),                           -- 판 보상 편지는 판마다 하나
  UNIQUE (student_id, boss_month_id, kind)                -- 순위 편지는 달마다 하나 (NULL 끼리는 겹쳐도 막지 않는다) · 처음 토벌 편지는 아래 인덱스가 평생 하나로
);
CREATE TABLE IF NOT EXISTS mailbox_item (                 -- 편지 꾸러미의 물건 하나 = 한 줄 (jsonb 배열 한 칸에 몰지 않는다 = 제1정규형)
  mailbox_id bigint REFERENCES mailbox(id) ON DELETE CASCADE,
  name       text CHECK (char_length(name) BETWEEN 1 AND 40),   -- 물건 이름 (reward_rule.item_name 에서)
  n          smallint NOT NULL CHECK (n BETWEEN 1 AND 99),      -- 몇 개 (reward_rule.item_count 범위)
  PRIMARY KEY (mailbox_id, name)                          -- 같은 물건은 편지마다 한 줄 (개수는 n 에)
);
CREATE TABLE IF NOT EXISTS student_cosmetic (             -- 아이가 가진 치장
  student_id    text REFERENCES student(id) ON DELETE CASCADE,
  cosmetic_id   text REFERENCES cosmetic(id),
  boss_month_id int REFERENCES boss_month(id),            -- 처음 토벌 성공으로 받았으면 그 달
  got_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, cosmetic_id)                   -- 같은 치장은 한 번만 (처음 토벌 성공 치장은 아래 인덱스가 아이마다 평생 하나로)
);

-- ═══════════ 뷰 — 저장하지 않고 원본 표에서 계산한다 ═══════════
-- 접속한 날 = first_at 의 한국 날짜 (visit 에 날짜 칸을 두지 않아서)
CREATE OR REPLACE VIEW visit_day AS
  SELECT student_id, (first_at AT TIME ZONE 'Asia/Seoul')::date AS day, first_at, last_at, seconds FROM visit;

-- 셀 잔액 = 장부의 합
CREATE OR REPLACE VIEW cell_balance AS
  SELECT student_id, sum(delta)::int AS cells FROM cell_ledger GROUP BY student_id;

-- 판이 든 달 = started_at 의 한국 날짜가 들어가는 보스 달 (raid 에 달 칸을 두지 않아서. 기간이 겹치지 않아 판마다 한 줄)
CREATE OR REPLACE VIEW raid_month AS
  SELECT r.id AS raid_id, b.id AS boss_month_id
  FROM raid r
  JOIN boss_month b ON (r.started_at AT TIME ZONE 'Asia/Seoul')::date BETWEEN b.starts_on AND b.ends_on;

-- 이달 딜 순위 (전광판 · 랭킹 R · 순위 보상): 끝난 판의 아이 자리 딜을 달마다 더한다. 아이 id 가 없는 봇 자리는 섬 HP 에만 들어가고 순위에는 안 들어간다
CREATE OR REPLACE VIEW month_ranking AS
  SELECT rm.boss_month_id, m.student_id, sum(m.damage) AS damage, count(*) AS raids,
         rank() OVER (PARTITION BY rm.boss_month_id ORDER BY sum(m.damage) DESC) AS rank
  FROM raid_member m
  JOIN raid r ON r.id = m.raid_id
  JOIN raid_month rm ON rm.raid_id = r.id
  WHERE m.student_id IS NOT NULL AND r.ended_at IS NOT NULL
  GROUP BY rm.boss_month_id, m.student_id;

-- 스킬 카드: 계열 스킬은 원본(물) 스킬의 숫자를 자기 자신과 조인해 읽는다
CREATE OR REPLACE VIEW skill_card AS
  SELECT s.id, s.name, s.minigame_id,
         coalesce(b.damage_lv1, s.damage_lv1) AS damage_lv1,
         coalesce(b.cooldown_s, s.cooldown_s) AS cooldown_s,
         coalesce(b.range_m, s.range_m) AS range_m
  FROM skill s LEFT JOIN skill b ON b.id = s.base_skill_id;

-- 문제별 정답률 (운영자가 너무 어려운 문제를 고른다) — 아이 자리만, 봇 답은 뺀다
CREATE OR REPLACE VIEW quiz_stat AS
  SELECT q.id AS question_id, q.field, q.kind, count(a.question_id) AS answered,
         round(100.0 * count(*) FILTER (WHERE a.is_correct) / nullif(count(a.question_id), 0), 1) AS correct_pct
  FROM quiz_question q
  LEFT JOIN (quiz_answer a JOIN raid_member m ON m.raid_id = a.raid_id AND m.seat = a.seat AND NOT m.is_bot)
         ON a.question_id = q.id
  GROUP BY q.id, q.field, q.kind;

-- ═══════════ 인덱스 — 자주 도는 읽기마다 하나 (속도는 재지 않았다. 고른 까닭만 적는다) ═══════════
-- 이달 딜 순위(month_ranking) · 이달 판 수: 이달 기간의 판만 골라 raid_member 와 잇는다 (raid_member 는 PK 앞 칸 raid_id 로 바로 찾음) → 판 날짜(한국) 식 인덱스
CREATE INDEX IF NOT EXISTS raid_day_idx ON raid (((started_at AT TIME ZONE 'Asia/Seoul')::date));
-- 내 토벌 기록 · 칭호(토벌 판 수): 한 아이의 자리만
CREATE INDEX IF NOT EXISTS raid_member_student_idx ON raid_member (student_id);
-- 내 스킬 도감: student_skill PK (student_id, skill_id) 의 앞 칸이 student_id 라 따로 만들지 않는다
-- 우편함 최근 편지: 한 아이의 편지를 새것부터
CREATE INDEX IF NOT EXISTS mailbox_recent_idx ON mailbox (student_id, sent_at DESC);
-- 접속 지표(최근 7일 · 날마다): visit PK 는 아이가 앞 칸이라 날짜로 고를 때 못 쓴다 → 날짜 식 인덱스
CREATE INDEX IF NOT EXISTS visit_day_idx ON visit (((first_at AT TIME ZONE 'Asia/Seoul')::date));
-- 채널 채팅 최근 글
CREATE INDEX IF NOT EXISTS chat_message_channel_at_idx ON chat_message (channel_name, at DESC);
-- 오늘 한 미니게임 · 내 최고 기록: 한 아이의 판을 새것부터
CREATE INDEX IF NOT EXISTS minigame_run_student_idx ON minigame_run (student_id, played_at DESC);
-- 문제 은행은 60개까지라 인덱스를 두지 않는다 (통째로 읽는다)

-- ═══════════ 부분 UNIQUE — 조건이 맞는 줄끼리만 겹침을 막는다 ═══════════
-- 정답 보기는 문제마다 하나
CREATE UNIQUE INDEX IF NOT EXISTS quiz_choice_one_correct ON quiz_choice (question_id) WHERE is_correct;
-- 처음 토벌 성공 치장 · 그 편지는 아이마다 평생 한 번 (앱 cosmetics.js firstClear 와 같음)
CREATE UNIQUE INDEX IF NOT EXISTS student_cosmetic_first_clear_once ON student_cosmetic (student_id) WHERE boss_month_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS mailbox_first_clear_once ON mailbox (student_id) WHERE kind = 'first_clear';
