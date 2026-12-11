# 가상의 섬 서버 — 섬 채널 · 채팅 · 토벌 파티 중계

회사 스택 그대로: **Node · Express 5 · Socket.IO · PostgreSQL**. 화면 파일(`프로토타입/`)도 이 서버가 그대로 내준다.

서버가 하는 일은 여섯 가지다: hello(토큰 → 공개 id) · 섬 채널(정원 30) · 채널 채팅(가림) · 신고 · 접속 기록 · 지표, 그리고 월드 보스 토벌 파티 중계.

## 켜기 (처음 한 번 `npm install`)

```bash
cd ~/도로버스/server
npm install
npm start                       # → http://localhost:5173
```

켜면 이렇게 찍힌다:

```
가상의 섬 서버 · 저장: pglite(메모리)
  이 기기:      http://localhost:5173
  같은 와이파이: http://192.168.0.12:5173
```

- **같은 기기에서 둘:** 크롬 창 두 개(또는 일반 창 + 시크릿 창). 창마다 다른 아이로 들어간다.
- **기기 두 대:** 노트북과 휴대폰(또는 다른 노트북)을 **같은 와이파이**에 두고, 둘 다 `같은 와이파이` 주소로 연다. 학교 와이파이가 기기끼리 연결을 막으면 휴대폰 핫스팟으로.
- 이름을 정하려면 주소 뒤에 `?name=지안`.

## 저장

| 무엇 | 어떻게 | 끄면 |
|---|---|---|
| 기본 | PGlite (PostgreSQL 을 서버 안에서) · 메모리 | 사라짐 |
| `DB_DIR=.data/pg npm start` | PGlite · 파일 | 남음 |
| `DATABASE_URL=postgres://… npm start` | 진짜 PostgreSQL (`npm install pg` 필요) | 남음 |

표는 `db/schema.sql`(ER 그림: `db/ER.md`). 서버가 켜질 때 표를 만든다. 지금 쓰는 표는 `student` · `channel` · `chat_message`(가린 글만) · `report` · `visit` 다섯이고, 나머지 표는 비어 있다.

## 보는 주소

| 주소 | 무엇 |
|---|---|
| `/health` | `{ ok, online, store }` — 접속 인원 · 저장 종류 |
| `/api/metrics` | 지표 4개 (체류 · 주 2일 이상 접속 · 채팅(가린 글 수) · 신고 수) |

## 섬 채널 · 채팅 (server/game.mjs)

| 화면 → 서버 | 답 | 하는 일 |
|---|---|---|
| `hello {token, name, color}` | `{ok, token, me:{id, name, color}, channel, chat, online}` | 들어오기. token 이 없거나 모양이 틀리면 새로 준다(그 기기만 앎). `me.id` = 공개 id(토큰의 해시). `chat` = 그 채널 최근 30개. `online` = 섬 전체 접속 수 |
| `chat:send {text}` | `{ok, masked, text}` | 채널 채팅. 가린 글이 그 채널 모두에게 `chat:post` |
| `report {targetId, messageId, reason}` | `{ok, id}` | 신고. 대상 · 메시지 id 40자 · 사유 40자까지 |

| 서버 → 화면 | 언제 |
|---|---|
| `presence {channel, online, total, people}` | 그 채널에 누가 들어오거나 나갈 때 (online = 채널 인원 · total = 섬 전체 · people = `{id, name, color}`) |
| `chat:post {id, from, fromId, text, kind:'chat', masked, at}` | 같은 채널 누가 채팅할 때 |

1. **채널:** 한 채널 30명. 넘치면 다음 채널(`가상의 섬 2채널` …). 다시 들어온 아이는 앞 채널로. 채팅은 채널 밖으로 섞이지 않는다.
2. **신원:** 다른 아이에게 보이는 id 는 토큰의 해시(`publicId`). 한 연결 = 한 아이(다른 아이로 hello 하면 `identity`). 같은 토큰으로 새 연결이 hello 하면(새로고침) 같은 아이로 이어 받고 앞 연결을 끊는다.
3. **안전:** 처음 만난 아이끼리 음성 없음. 채팅은 서버(`safety.mjs`)가 전화번호 · 메일 · 링크 · 연락처 아이디 · 욕을 가린 뒤 보내고, 저장도 가린 글만. 화면에서 한 번 더 가리지 않는다. 1초 20개 넘게 보내면 거절(`too-fast`) · 바이너리 첨부 거절 · hello 전엔 아무것도 못 함(`hello-first`).
4. **접속 기록:** 연결이 끊기면 들어온 때 ~ 나간 때를 그날 체류 시간에 더한다(`visit`). 지표 '체류' · '주 2일 이상 접속'의 근거.

## 월드 보스 토벌 진짜 파티 (server/party.mjs · 화면 프로토타입/js/raid-net.js)

파티장 중계: **서버는 방 · 자리 · 파티장만 안다.** 토벌 규칙(raid-core.js)은 파티장 브라우저가 돌리고, 친구 명령을 받아 넣고, 1초 15번 상태를 보낸다. 친구 화면은 판을 돌리지 않고 받은 상태를 그린다. 빈자리 · 나간 친구 자리는 파티장 판의 봇.

| 화면 → 서버 | 답 | 하는 일 |
|---|---|---|
| `party:create {open, profile}` | `{ok, party, seat}` | 방 만들기 · 코드 4글자(헷갈리는 0 O 1 I 뺌). open = 빠른 매칭으로 아무나 |
| `party:join {code, profile}` | `{ok, party, seat}` · why: bad-code · none · full · started | 코드로 들어가기 (넷까지, 싸우는 중엔 못 들어감) |
| `party:quick {profile}` | `{ok, party, seat}` | 열린 방 중 사람 많은 곳, 없으면 열린 방을 새로 |
| `party:ready {on}` | `{ok}` | 파티 찾기 화면에 있나 — 시작할 때 파티장 + ready 인 친구만 사람 자리(나머지는 그 판만 봇) |
| `party:open {open}` · `party:leave` · `party:start {bots}` · `party:finish` | `{ok}` | 파티장만: 열기 · 시작(빈자리 = bots) · 판 끝(다시 시작 가능) |
| `raid:order {type, x, z, id, r}` | 없음 | 친구 → 파티장 (move · stop · basic · cast · dodge, 좌표 ±60 · 스킬 넷만, r = 지금 판 번호가 아니면 버림) |
| `raid:snap {r, n, t, ph, b, p, m, te, e}` | 없음 | 파티장 → 이번 판 친구. 서버가 다시 만들어 나른다(`cleanSnap`): 정해진 모양의 숫자 · 정해진 낱말만, 글은 하나도 안 지나감(봇 말풍선 = 번호 s) · 모양이 틀리면 버림 · 12KB 까지 |

| 서버 → 화면 | 언제 |
|---|---|
| `party:update` | 방이 바뀔 때 (자리 · 파티장 · 열림 · 싸우는 중) |
| `party:start {code, run, seed, leader, roster}` | 파티장이 시작 — 모두 같은 자리표(0 = 파티장, 빈자리 = 봇) |
| `raid:order {run, seat, o}` | 파티장에게만 |
| `raid:snap` | 파티장 빼고 모두 |
| `raid:left {seat, run}` | 싸우는 중 친구가 나감 → 파티장 판의 그 자리 = 봇 |
| `party:ended {why:'host-left'}` | 싸우는 중 파티장이 나감 → 판 끝 |

**안전(Codex 12/5 D 검수, `기획/검수/2026-12-05-codex-D-파티.md`):** 다른 아이에게 보이는 id 는 토큰의 해시(`publicId`) — 토큰은 그 기기만 안다. 한 연결 = 한 아이(다른 아이로 hello 하면 `identity`). 바이너리 첨부는 모든 이벤트에서 거절.

상태(`raid:snap`) 한 묶음 = 보스 `b[12]` · 사람마다 `p[22]`(자리 · 체력 · 쓰러짐 · 구르기 · 쿨타임) · 정령 `m` · 지금 범위 id `te` · 그 사이 사건 `e`(cast · hit · tele · slam …). 평균 약 0.5KB · 가장 커도 1KB 안팎(소켓 한도 16KB). 토벌 중계는 1초 40개 한도를 따로 센다(다른 이벤트 20개 한도를 안 먹음). 시험: `test/party.test.mjs` · 크롬 `프로토타입/tests/e2e/party.e2e.mjs` · 손으로 `http://localhost:5173/raid.html?net=1&name=지안` (창마다 다른 이름).

## 시험

```bash
node --test test/                     # 채널 · 채팅 규칙 7 · 소켓 통합 3 · 부하(30명 한 채널) 2 · 토벌 파티 12
node ../check.mjs                     # 저장소 전체 빠른 검사 (브라우저 시험 빼고)
```
