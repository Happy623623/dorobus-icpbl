# 도로랜드 가상의 섬 — ER 다이어그램 (DB 수업 중간발표용 개념 설계)

> 근거: 기획/17 10절(처음 초안) + 기획/20 5절(회사 2차 답 반영: 짝 찾기 · 이어 하기 · 안전) + 기획/24(능력치 · 등급 S·A·B · 전구 빛 — 게임은 바깥 학습 정보를 읽지 않는다).
> 그림은 `db/schema.sql`(실제 PostgreSQL 표)에서 `node db/er.mjs` 가 만든다 — 발표 그림 = 서버가 실제로 쓰는 표. 손으로 고치지 않는다.
> 서버(`server/store.mjs`)가 이 표에 쓰고, 시험(`server/test/`)이 실제로 넣고 읽어 확인한다.

## 한 장으로 — 무엇을 담나

| 묶음 | 표 | 한 줄 |
|---|---|---|
| ① 개념 | concept | 개념을 분야 4칸(M 메이킹 · C 컴퓨팅 · I AI · D 디지털)으로 묶음 |
| ② 사람 · 능력치 | student · player_stat · channel | 아이(빛 조각), 분야별 경험치, 채널(정원 30) |
| ③ 섬 | place · machine · season · stage | 회사 섬 지도의 장소, 기계, 시즌별 3단계 |
| ④ 고장 | fault_template | 고장 정의(JSON) · 생성형 AI 초안 · 승인 |
| ⑤ 함께 고치기 | repair_session · session_seat · attempt · repair_record · light_point | 판, 손 둘(힌트 수 · 등급), 시험, 통과 기록, 전구(빛 등급) |
| ⑥ 보상 | contribution · title · student_title · cell_ledger | 기여도, 칭호, 셀 장부 |
| ⑦ 짝 찾기 · 안전 | match_ticket · match_result · handoff · handoff_take · chat_message · report · report_message · report_student · visit | 30초 짝 찾기(와 결과), 이어 하기(와 받은 판), 가린 채팅, 신고(메시지 · 사람), 접속 |

## 설계에서 내린 판단 (발표 때 설명할 것)

1. **판(repair_session)과 자리(session_seat)를 나눴다.** 판 하나에 손이 둘(회로 · 코드)이지만, '이어 하기'면 앞사람이 같은 손으로 남는다. 자리를 따로 두면 사람 수가 바뀌어도 판 표가 그대로다 (M:N 을 연결 표로).
2. **개념 도감 · 셀 잔액 · 고장별 최고 등급은 저장하지 않는다 — 뷰로 계산한다.** 도감 = 통과 기록 → 판 → 고장 → 개념 조인(`concept_book`), 잔액 = 셀 장부의 합(`cell_balance`), 최고 등급 = 자리 등급 중 가장 높은 것(`player_best`). 같은 사실을 두 곳에 두면 어긋난다 (정규화).
3. **셀은 장부(cell_ledger)로만 움직인다.** 잔액 칸을 고치지 않고 +30 · −50 같은 줄을 쌓는다 — 언제 어디서 얻고 썼는지가 남고(재화 흐름 발표 항목), 셀로 진행을 사는 길이 표에 없다.
4. **전구(light_point)는 통과 기록 하나에 하나(UNIQUE).** 12줄 × 10 자리가 기본키라 같은 전구를 두 번 켤 수 없다 — 14쌍 동시 시험에서 겹침 0.
5. **고장 정의는 JSON 한 칸(definition jsonb).** 판의 처음 값 · 고를 수 있는 값 · 정답은 키트마다 모양이 달라 표로 쪼개면 키트가 늘 때마다 표가 는다. 검색에 쓰는 칸(키트 · 기계 · 개념 · 별)만 밖으로 꺼냈다.
6. **섬 상태 캐시(island_snapshot)는 일부러 반정규화.** 서버를 다시 켤 때 빨리 되살리려고 둔다. 언제든 기록 표에서 다시 계산할 수 있다.
7. **아이 안전은 표에서부터.** 채팅은 가린 뒤의 글(text_masked)만 남기고, 신고는 메시지(report_message)나 사람(report_student)을 가리킨다. 음성 표는 없다(처음 만난 아이끼리 음성 없음).
8. **지표 5개를 표로 잴 수 있게.** 짝 만남(match_ticket · match_result) · 한 판 완료율(repair_session.outcome) · 셀 순환(cell_ledger) · 체류(visit) · 주 2일 이상 접속(visit). 계산은 `GET /api/metrics`.
9. **능력치는 분야마다 한 줄(player_stat).** 아이 × 분야(M·C·I·D)가 기본키라 분야가 늘어도 표 모양이 그대로다. 등급은 판의 자리(session_seat.grade)에, 전구 빛은 전구(light_point.grade)에 둔다 — 다시 고쳐 올릴 수만 있고 내려가지 않는다.
10. **모든 표가 BCNF (1NF → 2NF → 3NF → BCNF).** 표마다 무엇이 무엇을 정하는지(함수 종속)를 적고, 정하는 쪽이 늘 그 표의 키가 되게 나눴다.
    - `match_ticket` 에 묶인 판(session_id)을 두면 `session_id → template_id`(판이 고장을 정함)가 생긴다 → 결과를 `match_result(ticket_id, session_id, waited_ms, expired_at, cancelled)` 로 뺐다.
    - `handoff` 의 `taken_session_id` 도 같은 까닭 → `handoff_take(handoff_id, session_id)`.
    - `report` 에 메시지와 대상 학생을 같이 두면 `message_id → 작성자` 가 겹친다 → `report_message` · `report_student` 로 나눴다. 메시지 신고면 작성자는 `chat_message` 에서 나온다.
    - `visit` 에 `day` 칸을 두면 `first_at → day` 인데 `first_at` 이 키가 아니다(3NF 지만 BCNF 아님) → `day` 칸을 지우고 키를 `(student_id, first_at)` 로, '하루 한 줄'은 식 인덱스(`first_at` 의 UTC 날짜)로 지킨다. 날짜가 필요한 지표는 `visit_day` 뷰를 읽는다.
    - 이미 만든 DB 는 `db/migrate-normalize.sql` 을 한 번 돌린다 (표를 나누고 데이터를 옮긴 뒤 옛 칸을 지움).
11. **일부러 남긴 중복 (반정규화).** `repair_record.seconds` · `attempts`(판 연 시각 · 시험 줄 수로 다시 구할 수 있음), `repair_session.outcome = 'solved'`(기록이 있으면 통과), `student.shards`(잔액), `contribution.points`(누적), `light_point.machine_id`(기록 → 판 → 고장으로도 나옴)는 읽기를 빠르게 하려고 둔다. 한 표 안의 종속이 아니라 표 사이의 중복이라 BCNF 와는 별개이고, 어긋나면 기록 표가 맞다.

<!-- ER:START (db/er.mjs 가 만든다. 손으로 고치지 않는다) -->

## 발표용 나눠 보기

### ① 개념 · ② 사람 · 능력치 · ③ 섬 · ④ 고장

```mermaid
erDiagram
  concept {
    text id PK
    char field
    text name
  }
  student {
    text id PK
    text display_name
    int shards
    timestamptz created_at
    timestamptz last_seen_at
  }
  player_stat {
    text player_id PK, FK
    char field PK
    int xp
  }
  channel {
    text name PK
    smallint capacity
  }
  place {
    text id PK
    text name
    text area
  }
  machine {
    text id PK
    text name
    text place_id FK
    text next_machine_id FK
  }
  season {
    serial id PK
    text name
    date starts_on
    date ends_on
  }
  stage {
    text machine_id PK, FK
    int season_id PK, FK
    smallint stage_no PK
    smallint goal
    timestamptz completed_at
  }
  fault_template {
    text id PK
    text kit
    text machine_id FK
    text concept_id FK
    smallint star
    text title
    jsonb definition
    text source
    boolean approved
  }
  student ||--o{ player_stat : "player_id"
  place |o--o{ machine : "place_id"
  machine |o--o| machine : "next_machine_id"
  machine ||--o{ stage : "machine_id"
  season ||--o{ stage : "season_id"
  machine ||--o{ fault_template : "machine_id"
  concept |o--o{ fault_template : "concept_id"
  fault_template ||--o{ repair_session : "template_id"
  channel |o--o{ repair_session : "channel_name"
  student ||--o{ session_seat : "student_id"
  stage ||--o{ light_point : "machine_id, season_id, stage_no"
  student ||--o{ contribution : "student_id"
  season ||--o{ contribution : "season_id"
  student ||--o{ student_title : "student_id"
  student ||--o{ cell_ledger : "student_id"
  student ||--o{ match_ticket : "student_id"
  fault_template ||--o{ match_ticket : "template_id"
  student ||--o{ visit : "student_id"
  fault_template ||--o{ handoff : "template_id"
  student ||--o{ handoff : "left_by"
  channel ||--o{ chat_message : "channel_name"
  student ||--o{ chat_message : "student_id"
  student ||--o{ report : "reporter_id"
  student ||--o{ report_student : "student_id"
```

### ⑤ 함께 고치기 · ⑥ 보상

```mermaid
erDiagram
  repair_session {
    text id PK
    text template_id FK
    text channel_name FK
    timestamptz opened_at
    timestamptz closed_at
    text outcome
  }
  session_seat {
    text session_id PK, FK
    text student_id PK, FK
    text role
    timestamptz joined_at
    smallint hints
    char grade
  }
  attempt {
    text session_id PK, FK
    smallint round PK
    boolean pass
    text stop_cell
    text why
    text log_line
  }
  repair_record {
    text id PK
    text session_id FK
    timestamptz solved_at
    int seconds
    smallint attempts
  }
  light_point {
    text machine_id PK, FK
    int season_id PK, FK
    smallint stage_no PK, FK
    smallint line PK
    smallint bulb PK
    text record_id FK
    char grade
  }
  contribution {
    text student_id PK, FK
    int season_id PK, FK
    int points
  }
  title {
    text id PK
    text name
    text rule
  }
  student_title {
    text student_id PK, FK
    text title_id PK, FK
    timestamptz earned_at
  }
  cell_ledger {
    bigserial id PK
    text student_id FK
    int delta
    text reason
    text ref
    timestamptz at
  }
  fault_template ||--o{ repair_session : "template_id"
  channel |o--o{ repair_session : "channel_name"
  repair_session ||--o{ session_seat : "session_id"
  student ||--o{ session_seat : "student_id"
  repair_session ||--o{ attempt : "session_id"
  repair_session ||--o| repair_record : "session_id"
  repair_record ||--o| light_point : "record_id"
  stage ||--o{ light_point : "machine_id, season_id, stage_no"
  student ||--o{ contribution : "student_id"
  season ||--o{ contribution : "season_id"
  student ||--o{ student_title : "student_id"
  title ||--o{ student_title : "title_id"
  student ||--o{ cell_ledger : "student_id"
  repair_session |o--o{ match_result : "session_id"
  repair_session ||--o| handoff_take : "session_id"
```

### ⑦ 짝 찾기 · 이어 하기 · 안전 · 접속

```mermaid
erDiagram
  match_ticket {
    text id PK
    text student_id FK
    text template_id FK
    text role_wanted
    timestamptz created_at
  }
  match_result {
    text ticket_id PK, FK
    text session_id FK
    int waited_ms
    timestamptz expired_at
    boolean cancelled
  }
  visit {
    text student_id PK, FK
    timestamptz first_at PK
    timestamptz last_at
    int seconds
  }
  handoff {
    text id PK
    text template_id FK
    text filled_role
    text left_by FK
    jsonb board
    timestamptz left_at
  }
  handoff_take {
    text handoff_id PK, FK
    text session_id FK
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
  island_snapshot {
    smallint id PK
    jsonb machines
    jsonb bulb_names
    jsonb bulb_grades
    jsonb handoffs
    timestamptz saved_at
  }
  student ||--o{ match_ticket : "student_id"
  fault_template ||--o{ match_ticket : "template_id"
  match_ticket ||--o| match_result : "ticket_id"
  repair_session |o--o{ match_result : "session_id"
  student ||--o{ visit : "student_id"
  fault_template ||--o{ handoff : "template_id"
  student ||--o{ handoff : "left_by"
  handoff ||--o| handoff_take : "handoff_id"
  repair_session ||--o| handoff_take : "session_id"
  channel ||--o{ chat_message : "channel_name"
  student ||--o{ chat_message : "student_id"
  student ||--o{ report : "reporter_id"
  report ||--o| report_message : "report_id"
  chat_message ||--o{ report_message : "message_id"
  report ||--o| report_student : "report_id"
  student ||--o{ report_student : "student_id"
```

## 전체

```mermaid
erDiagram
  concept {
    text id PK
    char field
    text name
  }
  student {
    text id PK
    text display_name
    int shards
    timestamptz created_at
    timestamptz last_seen_at
  }
  player_stat {
    text player_id PK, FK
    char field PK
    int xp
  }
  channel {
    text name PK
    smallint capacity
  }
  place {
    text id PK
    text name
    text area
  }
  machine {
    text id PK
    text name
    text place_id FK
    text next_machine_id FK
  }
  season {
    serial id PK
    text name
    date starts_on
    date ends_on
  }
  stage {
    text machine_id PK, FK
    int season_id PK, FK
    smallint stage_no PK
    smallint goal
    timestamptz completed_at
  }
  fault_template {
    text id PK
    text kit
    text machine_id FK
    text concept_id FK
    smallint star
    text title
    jsonb definition
    text source
    boolean approved
  }
  repair_session {
    text id PK
    text template_id FK
    text channel_name FK
    timestamptz opened_at
    timestamptz closed_at
    text outcome
  }
  session_seat {
    text session_id PK, FK
    text student_id PK, FK
    text role
    timestamptz joined_at
    smallint hints
    char grade
  }
  attempt {
    text session_id PK, FK
    smallint round PK
    boolean pass
    text stop_cell
    text why
    text log_line
  }
  repair_record {
    text id PK
    text session_id FK
    timestamptz solved_at
    int seconds
    smallint attempts
  }
  light_point {
    text machine_id PK, FK
    int season_id PK, FK
    smallint stage_no PK, FK
    smallint line PK
    smallint bulb PK
    text record_id FK
    char grade
  }
  contribution {
    text student_id PK, FK
    int season_id PK, FK
    int points
  }
  title {
    text id PK
    text name
    text rule
  }
  student_title {
    text student_id PK, FK
    text title_id PK, FK
    timestamptz earned_at
  }
  cell_ledger {
    bigserial id PK
    text student_id FK
    int delta
    text reason
    text ref
    timestamptz at
  }
  match_ticket {
    text id PK
    text student_id FK
    text template_id FK
    text role_wanted
    timestamptz created_at
  }
  match_result {
    text ticket_id PK, FK
    text session_id FK
    int waited_ms
    timestamptz expired_at
    boolean cancelled
  }
  visit {
    text student_id PK, FK
    timestamptz first_at PK
    timestamptz last_at
    int seconds
  }
  handoff {
    text id PK
    text template_id FK
    text filled_role
    text left_by FK
    jsonb board
    timestamptz left_at
  }
  handoff_take {
    text handoff_id PK, FK
    text session_id FK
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
  island_snapshot {
    smallint id PK
    jsonb machines
    jsonb bulb_names
    jsonb bulb_grades
    jsonb handoffs
    timestamptz saved_at
  }
  student ||--o{ player_stat : "player_id"
  place |o--o{ machine : "place_id"
  machine |o--o| machine : "next_machine_id"
  machine ||--o{ stage : "machine_id"
  season ||--o{ stage : "season_id"
  machine ||--o{ fault_template : "machine_id"
  concept |o--o{ fault_template : "concept_id"
  fault_template ||--o{ repair_session : "template_id"
  channel |o--o{ repair_session : "channel_name"
  repair_session ||--o{ session_seat : "session_id"
  student ||--o{ session_seat : "student_id"
  repair_session ||--o{ attempt : "session_id"
  repair_session ||--o| repair_record : "session_id"
  repair_record ||--o| light_point : "record_id"
  stage ||--o{ light_point : "machine_id, season_id, stage_no"
  student ||--o{ contribution : "student_id"
  season ||--o{ contribution : "season_id"
  student ||--o{ student_title : "student_id"
  title ||--o{ student_title : "title_id"
  student ||--o{ cell_ledger : "student_id"
  student ||--o{ match_ticket : "student_id"
  fault_template ||--o{ match_ticket : "template_id"
  match_ticket ||--o| match_result : "ticket_id"
  repair_session |o--o{ match_result : "session_id"
  student ||--o{ visit : "student_id"
  fault_template ||--o{ handoff : "template_id"
  student ||--o{ handoff : "left_by"
  handoff ||--o| handoff_take : "handoff_id"
  repair_session ||--o| handoff_take : "session_id"
  channel ||--o{ chat_message : "channel_name"
  student ||--o{ chat_message : "student_id"
  student ||--o{ report : "reporter_id"
  report ||--o| report_message : "report_id"
  chat_message ||--o{ report_message : "message_id"
  report ||--o| report_student : "report_id"
  student ||--o{ report_student : "student_id"
```

표 28개 · 뷰 4개(concept_book, player_best, visit_day, cell_balance) · 관계 36개

<!-- ER:END -->

## 읽는 법

- `||--o{` 하나 ↔ 여럿 (왼쪽이 꼭 있어야 함) · `|o--o{` 왼쪽이 없어도 됨 · `--o|` 하나 ↔ 하나
- PK 기본키 · FK 외래키. 관계 위 글자는 외래키 칸 이름.
