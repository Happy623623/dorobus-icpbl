# 도로랜드 가상의 섬 — ER 다이어그램 (DB 수업 최종 발표용)

> 지금 게임(미니게임 → 스킬 → QWER → 월드 보스 → 보상) 기준으로 다시 짰다. 중간발표 때의 '고치기' 표 24개는 지웠다(git 기록에 남아 있다).
> 그림은 `db/schema.sql`(실제 PostgreSQL 표)에서 `node db/er.mjs` 가 만든다. 손으로 고치지 않는다. `check.mjs` 의 'ER 그림 = schema.sql' 검사가 지킨다.
> 서버(`server/store.mjs`)는 지금 바탕 표 7개(student · channel · chat_message · report · report_message · report_student · visit)에 쓴다. 나머지 표는 게임 상태를 서버로 옮길 때 쓸 자리다.
> 숫자 범위는 게임 코드와 같다: `프로토타입/js/skills.js` · `raid-core.js` · `ops.js`(운영자 화면 검사) · `server/party.mjs`.

## 고리 칸 → 표 (기획/34 'DB 장')

발표 5장의 고리 그림 위에 칸마다 이 표 이름을 얹는다. 아래 ER 그림도 같은 묶음으로 나눠 그린다.

| 고리 칸 | 표 | 한 줄 |
|---|---|---|
| ① 미니게임 | `minigame` · `minigame_run` | 기구마다 미니게임 하나(롤러코스터 · 관람차 … · 산성비 오락기), 한 판 기록 |
| ② 스킬 열림 · 레벨 | `skill` · `student_skill` | 스킬 도감(계열 = 여는 미니게임), 아이가 연 스킬의 레벨(1~10) · 경험치 |
| ③ QWER 장착 | `loadout` | 칸 넷(Q · W · E · R)에 연 스킬만 하나씩 |
| ④ 월드 보스 | `boss_month` · `raid` · `raid_member` | 한 달 한 마리 · 섬 전체 HP, 파티 한 판, 판의 자리 넷(아이 또는 봇) · 딜 |
| ⑤ 퀴즈 땅 | `quiz_question` · `quiz_choice` · `quiz_answer` | 문제 은행(DIMC 4분야 · O · X / 보기 넷), 보기 한 줄씩, 자리마다 선 칸 |
| ⑥ 보상 | `reward_rule` · `cell_ledger` · `mailbox` · `mailbox_item` · `cosmetic` · `student_cosmetic` | 이달 보상표, 셀 장부, 우편함 편지 · 편지 꾸러미(물건 한 줄씩), 치장(처음 토벌 성공 헬멧) |
| ⑦ 다음 달 | `boss_month` 에 새 줄 | 표 모양은 그대로. 보상표도 새 달 줄로 복사해 고친다 |
| 다시 왔나 | `visit` | 하루 접속 · 체류 시간 (지표: 주 2일 이상 접속) |
| 이어서 쓰는 것 | `student` · `channel` · `chat_message` · `report` · `report_message` · `report_student` · `title` · `student_title` | 아이 · 채널 · 가린 채팅 · 신고(글 또는 사람) · 칭호 |

뷰 6개: `cell_balance`(셀 잔액) · `raid_month`(판이 든 달) · `month_ranking`(이달 딜 순위) · `skill_card`(계열 스킬 숫자) · `quiz_stat`(문제별 정답률) · `visit_day`(접속한 날).

운영자 화면이 고치는 곳: 보스 → `boss_month` · 보상표 → `reward_rule` · `title` · 스킬 숫자 → `skill` · 보스 퀴즈 → `quiz_question`.

## 설계에서 내린 판단 (발표 11장)

1. **아이 × 판은 연결 표로 (M:N).** 아이 하나는 한 달에 여러 판을 하고, 한 판에는 자리가 넷이다. 그래서 `raid_member`(판, 자리)를 따로 둔다. 빈자리는 봇이라 아이 id 가 비어 있다. 아이가 나가면 그 자리를 봇이 이어 받는다(`is_bot`). 퀴즈 답도 이 자리를 가리킨다.
2. **셀은 장부로만 움직인다.** 잔액 칸을 고치지 않고 +60 · −50 같은 줄을 쌓는다(`cell_ledger`). 잔액은 장부의 합(뷰 `cell_balance`)이다. 언제 어디서 얻고 썼는지가 남아 재화 흐름을 그대로 보여 줄 수 있다. 늘어나는 곳은 처음 · 판 보상 · 편지뿐이고, 줄어드는 곳은 상점뿐이다(CHECK). 셀로 진행을 사는 길이 표에 없다.
3. **보스 HP 는 일부러 한 칸에 둔다 (반정규화).** 섬 전체 HP 는 원래 '최대 HP − 이달 모든 판의 딜 합'으로 셀 수 있다. 하지만 전광판 · 대시보드가 볼 때마다 이달 `raid_member` 를 전부 더하면, 판이 쌓일수록 그 계산이 길어진다. 그래서 `boss_month.hp_left` 칸을 두고, 판이 끝날 때 **한 번만** 한 트랜잭션 안에서 뺀다(아래 SQL). 빼기를 한 문장(`hp_left = hp_left − 딜`)으로 하므로, 여러 파티가 같은 줄을 동시에 고쳐도 앞 값을 덮어쓰지 않는다. 같은 판을 두 번 끝내면 ①에서 0줄이 바뀌어 멈춘다. 셀 잔액은 아이마다 줄이 적고 그 아이만 쓰므로 반정규화하지 않았다.
4. **두 번 받기는 UNIQUE 가 막는다.** 같은 판 셀 = 장부 `(아이, 까닭, 판 id)` 하나 · 같은 판 편지 = 우편함 `(아이, 판)` 하나 · 이달 순위 편지 = `(아이, 달, 종류)` 하나 · 처음 토벌 성공 치장과 그 편지 = 아이마다 평생 하나(부분 UNIQUE 인덱스, 앱과 같음) · 같은 치장은 `(아이, 치장)` 하나. 앱이 실수로 두 번 불러도 DB 가 두 번째 줄을 거절한다.
5. **묶음 키로 규칙을 표에 새긴다.** `student_skill` 의 키는 (아이, 스킬)이다. 줄이 있으면 열린 스킬이다. `loadout` 의 키는 (아이, 칸)이고, (아이, 스킬)은 UNIQUE 이며, (아이, 스킬)이 `student_skill` 을 가리킨다(묶음 외래 키). 그래서 칸 하나에 스킬 하나, 같은 스킬 두 칸 금지, **잠긴 스킬은 끼울 수 없음**이 앱 코드가 아니라 표에서 지켜진다.
6. **인덱스는 자주 도는 읽기마다 하나.** 이달 순위 → `raid` 의 판 날짜(한국) 식 인덱스 · 내 토벌 기록 → `raid_member(student_id)` · 최근 우편함 → `mailbox(student_id, sent_at DESC)` · 날짜별 접속 지표 → `visit` 의 날짜 식 인덱스 · 채널 최근 채팅 · 오늘 한 미니게임. 내 스킬 도감은 `student_skill` 기본 키의 앞 칸이 아이라 따로 만들지 않았다. 문제 은행은 60개까지라 인덱스를 두지 않았다. 속도는 재지 않았다 — 고른 까닭만 적는다.
7. **한 달 = 한 줄 = 시즌.** 새 달이 오면 `boss_month` 에 줄을 하나 더하고, 보상표(`reward_rule`)를 그 달 줄로 복사해 고친다. 표를 새로 만들거나 칸을 바꾸지 않는다. 지난달 기록(판 · 순위 · 보상)은 그대로 남아 달끼리 견줄 수 있다.
8. **보기는 한 줄씩 (제1정규형).** 퀴즈 보기를 배열 한 칸에 몰지 않고 `quiz_choice`(문제, 칸 번호)로 한 줄씩 둔다. 그래서 아이가 선 칸(`quiz_answer`)이 **있는 보기**를 외래 키로 가리키고, '정답은 문제마다 하나'를 부분 UNIQUE 인덱스로 지킨다. 편지 꾸러미도 같다: 물건을 `jsonb` 배열 한 칸에 몰지 않고 `mailbox_item`(편지, 물건 이름)으로 한 줄씩 둔다. 그래서 개수 범위(1~99) · 같은 물건 두 줄 금지를 표가 지키고, '이달 물풍선을 몇 개 줬나'를 SQL 로 바로 센다. 반대로 미니게임 결과(`minigame_run.result`)는 `jsonb` 한 칸에 둔다 — 게임마다 모양이 다르고, 그 안을 골라 찾지 않으며(찾는 칸은 밖으로 꺼냄), 통째로 읽고 쓴다.
9. **아이 안전은 표에서부터.** 채팅은 가린 뒤의 글(`text_masked`)만 남긴다. 원래 글은 저장하지 않는다. 신고는 그 글(`report_message`)이나 그 아이(`report_student`)를 가리킨다. 파티 말은 정해진 말 번호만 오가서 글 표가 없다. 계정을 지우면 판 기록의 아이 id 만 비고(`ON DELETE SET NULL`) 딜은 남아, 섬 HP 와 어긋나지 않는다.
10. **모든 표를 BCNF 까지 (1NF → 2NF → 3NF → BCNF).** 표마다 '무엇이 무엇을 정하나'(함수 종속)를 적고, 정하는 쪽이 늘 그 표의 키가 되게 했다. 점검에서 걸린 두 표를 나눴다(팀원의 정규화 점검 `db/normalize-3nf-bcnf` 를 지금 표에 옮김).
    - `report` 에 글(`message_id`)과 대상 아이(`target_id`)를 같이 두면 `id → message_id → 쓴 아이` 로 키 아닌 칸이 키 아닌 칸을 정한다(이행 종속, 3NF 위반) → `report_message` · `report_student` 로 나눴다. 글 신고면 쓴 아이는 `chat_message` 에서 나온다.
    - `visit` 에 `day` 칸을 두면 `first_at → day` 인데 `first_at` 이 키가 아니다. `day` 가 키 (아이, `day`)의 일부라 3NF 는 지키지만 BCNF 는 아니다 → `day` 칸을 지우고 키를 (아이, `first_at`)으로. '하루 한 줄'은 날짜(한국 시간) 식 UNIQUE 인덱스가 지키고, 날짜가 필요한 지표는 뷰 `visit_day` 를 읽는다.
    - `raid` 에 `boss_month_id` 칸을 두면 `started_at → boss_month_id`(판 날짜가 달 기간에 들어가면 그 달)인데 `started_at` 이 키가 아니다 → `visit.day` 와 같은 모양이라 칸을 지웠다. 판이 든 달은 뷰 `raid_month` 가 날짜로 찾는다(날짜는 접속 기록 `visit` 과 같은 한국 시간). 이 종속이 성립하려면 달 기간이 겹치면 안 되므로 `boss_month` 에 겹침 금지(`EXCLUDE`)를 두고, 달 기간 밖의 판은 트리거가 막는다(전엔 `NOT NULL` 외래 키가 막던 것).
    - `mailbox.items` 는 물건 여럿을 `jsonb` 배열 한 칸에 담아 1NF 부터 어긋났다 → `mailbox_item` 으로 나눴다(판단 8).
    - 후보 키가 둘인 표도 BCNF 다: `loadout` 은 (아이, 칸)과 (아이, 스킬)이 모두 키라, 어느 쪽이 정해도 키가 정한다.
    - 이미 만든 DB(`DB_DIR` · `DATABASE_URL`)는 `db/migrate-bcnf.sql` 다음에 `db/migrate-raid-mailbox.sql` 을 한 번 돌린다.
11. **일부러 남긴 중복.** `boss_month.hp_left`(판단 3) · `quiz_answer.is_correct`(그때의 정답으로 매긴 결과 — 운영자가 문제를 고쳐도 지난 판 채점이 바뀌지 않게) · `cell_ledger` 의 'mail' 줄(편지를 받을 때 그 편지의 `cells` 를 장부에 다시 적는다 — 셀 잔액의 원본은 장부라서). 한 표 안의 종속이 아니라 표 사이 · 시간에 걸친 중복이라 BCNF 와는 별개다. 어긋나면 원본이 맞다(`hp_left` 는 `raid_member` 딜 합).

### 판이 끝날 때 — 한 트랜잭션 (판단 3 · 4)

```sql
BEGIN;
-- ① 판을 '끝남'으로. 이미 끝난 판이면 0줄 → 앱이 ROLLBACK (두 번 빼지 않는다)
UPDATE raid SET ended_at = now(), outcome = 'won', seconds = 124
 WHERE id = $1 AND ended_at IS NULL;
-- ② 섬 전체 HP 를 한 문장으로 뺀다 (같은 줄을 고치는 다른 파티는 잠깐 줄을 선다). 판이 든 달은 뷰 raid_month 가 날짜로 찾는다
UPDATE boss_month
   SET hp_left = greatest(0, hp_left - (SELECT coalesce(sum(damage), 0) FROM raid_member WHERE raid_id = $1))
 WHERE id = (SELECT boss_month_id FROM raid_month WHERE raid_id = $1);
-- ③ 판 보상: 아이 자리마다 셀 장부 한 줄 + 우편함 편지 하나 (UNIQUE 가 두 번째를 막는다)
INSERT INTO cell_ledger (student_id, delta, reason, ref) SELECT student_id, 60, 'raid', $1::text FROM raid_member WHERE raid_id = $1 AND student_id IS NOT NULL AND NOT is_bot;
INSERT INTO mailbox (student_id, kind, raid_id, title) SELECT student_id, 'raid', $1, '토벌 보상 상자' FROM raid_member WHERE raid_id = $1 AND student_id IS NOT NULL AND NOT is_bot;
COMMIT;
```

<!-- ER:START (db/er.mjs 가 만든다. 손으로 고치지 않는다) -->

## 발표용 나눠 보기

### ① 미니게임 → ② 스킬 → ③ QWER 장착

```mermaid
erDiagram
  minigame {
    text id PK
    text ride
    text skill_line
    text opens_at
    boolean is_base
  }
  minigame_run {
    bigserial id PK
    text student_id FK
    text minigame_id FK
    timestamptz played_at
    smallint seconds
    int score
    jsonb result
    int xp_given
    boolean skipped
  }
  skill {
    text id PK
    text minigame_id FK
    text base_skill_id FK
    text name
    int damage_lv1
    numeric cooldown_s
    numeric range_m
  }
  student_skill {
    text student_id PK, FK
    text skill_id PK, FK
    smallint level
    int xp
    timestamptz opened_at
  }
  loadout {
    text student_id PK, FK
    char slot PK
    text skill_id FK
  }
  student ||--o{ minigame_run : "student_id"
  minigame ||--o{ minigame_run : "minigame_id"
  minigame |o--o{ skill : "minigame_id"
  skill |o--o| skill : "base_skill_id"
  student ||--o{ student_skill : "student_id"
  skill ||--o{ student_skill : "skill_id"
  student_skill ||--o| loadout : "student_id, skill_id"
```

### ④ 월드 보스 · ⑤ 퀴즈 땅

```mermaid
erDiagram
  boss_month {
    serial id PK
    date month
    text boss_name
    bigint max_hp
    bigint hp_left
    date starts_on
    date ends_on
    timestamptz cleared_at
  }
  raid {
    bigserial id PK
    bigint seed
    timestamptz started_at
    timestamptz ended_at
    text outcome
    smallint seconds
  }
  raid_member {
    bigint raid_id PK, FK
    smallint seat PK
    text student_id FK
    boolean is_bot
    smallint level
    bigint damage
  }
  quiz_question {
    serial id PK
    text field
    text kind
    text body
    boolean active
  }
  quiz_choice {
    int question_id PK, FK
    smallint no PK
    text body
    boolean is_correct
  }
  quiz_answer {
    bigint raid_id PK, FK
    smallint seat PK, FK
    int question_id PK, FK
    smallint chosen FK
    boolean is_correct
  }
  raid ||--o{ raid_member : "raid_id"
  student |o--o{ raid_member : "student_id"
  quiz_question ||--o{ quiz_choice : "question_id"
  quiz_question ||--o{ quiz_answer : "question_id"
  raid_member ||--o{ quiz_answer : "raid_id, seat"
  quiz_choice |o--o{ quiz_answer : "question_id, chosen"
  boss_month ||--o{ reward_rule : "boss_month_id"
  raid |o--o{ mailbox : "raid_id"
  boss_month |o--o{ mailbox : "boss_month_id"
  boss_month |o--o{ student_cosmetic : "boss_month_id"
```

### ⑥ 보상

```mermaid
erDiagram
  cosmetic {
    text id PK
    text name
    text slot
    text description
    boolean buyable
  }
  reward_rule {
    serial id PK
    int boss_month_id FK
    text kind
    smallint rank_max
    int cells
    text item_name
    smallint item_count
    text title_id FK
    text cosmetic_id FK
  }
  cell_ledger {
    bigserial id PK
    text student_id FK
    int delta
    text reason
    text ref
    timestamptz at
  }
  mailbox {
    bigserial id PK
    text student_id FK
    text kind
    bigint raid_id FK
    int boss_month_id FK
    text sender
    text title
    text body
    int cells
    text cosmetic_id FK
    timestamptz sent_at
    timestamptz read_at
    timestamptz claimed_at
  }
  mailbox_item {
    bigint mailbox_id PK, FK
    text name PK
    smallint n
  }
  student_cosmetic {
    text student_id PK, FK
    text cosmetic_id PK, FK
    int boss_month_id FK
    timestamptz got_at
  }
  boss_month ||--o{ reward_rule : "boss_month_id"
  title |o--o{ reward_rule : "title_id"
  cosmetic |o--o{ reward_rule : "cosmetic_id"
  student ||--o{ cell_ledger : "student_id"
  student ||--o{ mailbox : "student_id"
  raid |o--o{ mailbox : "raid_id"
  boss_month |o--o{ mailbox : "boss_month_id"
  cosmetic |o--o{ mailbox : "cosmetic_id"
  mailbox ||--o{ mailbox_item : "mailbox_id"
  student ||--o{ student_cosmetic : "student_id"
  cosmetic ||--o{ student_cosmetic : "cosmetic_id"
  boss_month |o--o{ student_cosmetic : "boss_month_id"
```

### 바탕 · 다시 왔나 · 안전 · 칭호 (이어서 쓰는 표)

```mermaid
erDiagram
  student {
    text id PK
    text display_name
    smallint level
    real exp
    timestamptz created_at
    timestamptz last_seen_at
  }
  channel {
    text name PK
    smallint capacity
  }
  chat_message {
    text id PK
    text channel_name FK
    text student_id FK
    text text_masked
    boolean masked
    timestamptz at
  }
  report {
    text id PK
    text reporter_id FK
    text reason
    timestamptz at
    timestamptz handled_at
  }
  report_message {
    text report_id PK, FK
    text message_id FK
  }
  report_student {
    text report_id PK, FK
    text student_id FK
  }
  visit {
    text student_id PK, FK
    timestamptz first_at PK
    timestamptz last_at
    int seconds
  }
  title {
    text id PK
    text name
    text how
    smallint goal
  }
  student_title {
    text student_id PK, FK
    text title_id PK, FK
    timestamptz earned_at
  }
  channel ||--o{ chat_message : "channel_name"
  student ||--o{ chat_message : "student_id"
  student ||--o{ report : "reporter_id"
  report ||--o| report_message : "report_id"
  chat_message ||--o{ report_message : "message_id"
  report ||--o| report_student : "report_id"
  student ||--o{ report_student : "student_id"
  student ||--o{ visit : "student_id"
  student ||--o{ student_title : "student_id"
  title ||--o{ student_title : "title_id"
  student ||--o{ minigame_run : "student_id"
  student ||--o{ student_skill : "student_id"
  student |o--o{ raid_member : "student_id"
  title |o--o{ reward_rule : "title_id"
  student ||--o{ cell_ledger : "student_id"
  student ||--o{ mailbox : "student_id"
  student ||--o{ student_cosmetic : "student_id"
```

## 전체

```mermaid
erDiagram
  student {
    text id PK
    text display_name
    smallint level
    real exp
    timestamptz created_at
    timestamptz last_seen_at
  }
  channel {
    text name PK
    smallint capacity
  }
  chat_message {
    text id PK
    text channel_name FK
    text student_id FK
    text text_masked
    boolean masked
    timestamptz at
  }
  report {
    text id PK
    text reporter_id FK
    text reason
    timestamptz at
    timestamptz handled_at
  }
  report_message {
    text report_id PK, FK
    text message_id FK
  }
  report_student {
    text report_id PK, FK
    text student_id FK
  }
  visit {
    text student_id PK, FK
    timestamptz first_at PK
    timestamptz last_at
    int seconds
  }
  title {
    text id PK
    text name
    text how
    smallint goal
  }
  student_title {
    text student_id PK, FK
    text title_id PK, FK
    timestamptz earned_at
  }
  minigame {
    text id PK
    text ride
    text skill_line
    text opens_at
    boolean is_base
  }
  minigame_run {
    bigserial id PK
    text student_id FK
    text minigame_id FK
    timestamptz played_at
    smallint seconds
    int score
    jsonb result
    int xp_given
    boolean skipped
  }
  skill {
    text id PK
    text minigame_id FK
    text base_skill_id FK
    text name
    int damage_lv1
    numeric cooldown_s
    numeric range_m
  }
  student_skill {
    text student_id PK, FK
    text skill_id PK, FK
    smallint level
    int xp
    timestamptz opened_at
  }
  loadout {
    text student_id PK, FK
    char slot PK
    text skill_id FK
  }
  boss_month {
    serial id PK
    date month
    text boss_name
    bigint max_hp
    bigint hp_left
    date starts_on
    date ends_on
    timestamptz cleared_at
  }
  raid {
    bigserial id PK
    bigint seed
    timestamptz started_at
    timestamptz ended_at
    text outcome
    smallint seconds
  }
  raid_member {
    bigint raid_id PK, FK
    smallint seat PK
    text student_id FK
    boolean is_bot
    smallint level
    bigint damage
  }
  quiz_question {
    serial id PK
    text field
    text kind
    text body
    boolean active
  }
  quiz_choice {
    int question_id PK, FK
    smallint no PK
    text body
    boolean is_correct
  }
  quiz_answer {
    bigint raid_id PK, FK
    smallint seat PK, FK
    int question_id PK, FK
    smallint chosen FK
    boolean is_correct
  }
  cosmetic {
    text id PK
    text name
    text slot
    text description
    boolean buyable
  }
  reward_rule {
    serial id PK
    int boss_month_id FK
    text kind
    smallint rank_max
    int cells
    text item_name
    smallint item_count
    text title_id FK
    text cosmetic_id FK
  }
  cell_ledger {
    bigserial id PK
    text student_id FK
    int delta
    text reason
    text ref
    timestamptz at
  }
  mailbox {
    bigserial id PK
    text student_id FK
    text kind
    bigint raid_id FK
    int boss_month_id FK
    text sender
    text title
    text body
    int cells
    text cosmetic_id FK
    timestamptz sent_at
    timestamptz read_at
    timestamptz claimed_at
  }
  mailbox_item {
    bigint mailbox_id PK, FK
    text name PK
    smallint n
  }
  student_cosmetic {
    text student_id PK, FK
    text cosmetic_id PK, FK
    int boss_month_id FK
    timestamptz got_at
  }
  channel ||--o{ chat_message : "channel_name"
  student ||--o{ chat_message : "student_id"
  student ||--o{ report : "reporter_id"
  report ||--o| report_message : "report_id"
  chat_message ||--o{ report_message : "message_id"
  report ||--o| report_student : "report_id"
  student ||--o{ report_student : "student_id"
  student ||--o{ visit : "student_id"
  student ||--o{ student_title : "student_id"
  title ||--o{ student_title : "title_id"
  student ||--o{ minigame_run : "student_id"
  minigame ||--o{ minigame_run : "minigame_id"
  minigame |o--o{ skill : "minigame_id"
  skill |o--o| skill : "base_skill_id"
  student ||--o{ student_skill : "student_id"
  skill ||--o{ student_skill : "skill_id"
  student_skill ||--o| loadout : "student_id, skill_id"
  raid ||--o{ raid_member : "raid_id"
  student |o--o{ raid_member : "student_id"
  quiz_question ||--o{ quiz_choice : "question_id"
  quiz_question ||--o{ quiz_answer : "question_id"
  raid_member ||--o{ quiz_answer : "raid_id, seat"
  quiz_choice |o--o{ quiz_answer : "question_id, chosen"
  boss_month ||--o{ reward_rule : "boss_month_id"
  title |o--o{ reward_rule : "title_id"
  cosmetic |o--o{ reward_rule : "cosmetic_id"
  student ||--o{ cell_ledger : "student_id"
  student ||--o{ mailbox : "student_id"
  raid |o--o{ mailbox : "raid_id"
  boss_month |o--o{ mailbox : "boss_month_id"
  cosmetic |o--o{ mailbox : "cosmetic_id"
  mailbox ||--o{ mailbox_item : "mailbox_id"
  student ||--o{ student_cosmetic : "student_id"
  cosmetic ||--o{ student_cosmetic : "cosmetic_id"
  boss_month |o--o{ student_cosmetic : "boss_month_id"
```

표 26개 · 뷰 6개(visit_day, cell_balance, raid_month, month_ranking, skill_card, quiz_stat) · 관계 35개

<!-- ER:END -->

## 읽는 법

- `||--o{` 하나 ↔ 여럿 (왼쪽이 꼭 있어야 함) · `|o--o{` 왼쪽이 없어도 됨 · `--o|` 하나 ↔ 하나
- PK 기본키 · FK 외래키. 관계 위 글자는 외래키 칸 이름.
