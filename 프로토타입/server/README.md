# 가상의 섬 서버 (S)

서로 다른 기기의 아이 둘이 같은 판을 실시간으로 고치고, 같은 채널의 셋째 화면에 1초 안에 전구가 켜지는 것을 회사 스택(Node · Express 5 · Socket.IO)으로 보인다. 계약: `SPEC.md` 13-5 · `기획/20` 2-1·2-2·3절 2·3단계.

## 켜는 법

```
cd 프로토타입/server && npm install
node index.mjs                 # http://127.0.0.1:8750 — 프로토타입 폴더(index.html)를 그대로 내준다
kill $(lsof -t -iTCP:8750 -sTCP:LISTEN)   # 끄기
```

환경 변수: `PORT`(8750) · `MATCH_WAIT_MS`(짝 대기 30000) · `LOCK_MS`(잠금 자동 풀림 10000) · `DATA_DIR`(`server/data`) · `FAULTS_DIR`(판정 파일 위치, 기본 `../js`).
화면은 `js/net.js`(`DL.Net`)로 붙는다. `file://`로 열면 붙지 않고 지금처럼 가상 친구로 돈다.

## 서버가 주인인 것

판 상태(`f.fresh()`에서 시작) · 누가 어느 손(회로/코드) · 잠금(집으면 잠금, 놓거나 10초 지나면 풀림) · 판 버전(늦게 온 바꿈 거절) · 회차 · 판정(`judge.mjs`가 `../js/faults.data.js`(있으면) + `../js/faults.js`를 그대로 require — 브라우저와 같은 코드) · 전구와 단계(`machines`, SPEC 4-1 처음 값 + 사파리 stage 0) · 채널 접속자 · 짝 대기열.
저장: 메모리 + `data/state.json`(1초 모아 쓰기, 켤 때 복원 — 판 · 기록 · machines · 켜진 전구 이름 · 출제 고장). 신고는 `data/reports.jsonl`. `/server/*`는 웹으로 내주지 않는다.

## 이벤트

| 이벤트 | 보내는 쪽 | 내용 |
|---|---|---|
| `channel:join {name, color, learned:[], channel?}` | 화면 | 채널 들어감 → `channel:state {online, machines, bulbNames, boards:[요약], me:{id}, label}` · 다른 아이에게 `channel:presence {online, joined|left}` |
| `help:ask {faultId?}` | 화면 | 채널 전체에 `help:ask {from, faultId, boardId}` |
| `match:find {faultId, learned}` | 화면 | 저장된 판이 있으면 이어받기, 기다리는 아이가 있으면 묶기(배운 아이 + 안 배운 아이 먼저, 없으면 선착순), 없으면 `match:waiting` |
| `match:found {boardId, role, partner:{id,name,color}, state, version, practice, resumed?, previous?:{name}}` | 서버 | 판 번호 · 내 손. 손은 서버가 정한다(안 배운 아이 = 회로 손, 같으면 번갈아) |
| `match:handoff {boardId, role, state, version}` | 서버 | 30초 안에 짝이 없음 → 혼자 자기 손만 고친다 |
| `board:save {boardId}` → `board:handoff-saved {boardId, role, state, version}` | 화면 → 서버 | 이어 하기 저장(끊겨도 저절로 저장). 다음 아이가 같은 고장으로 `match:find` 하면 `resumed:true` |
| `match:cancel` · `board:leave` | 화면 | 대기 취소 · 판에서 나감(짝에게 `board:partner-left`) |
| `board:intent {boardId, key, value, version}` | 화면 | 부품 바꾸기 → 둘에게 `board:patch {key, value, by, role, version}` 또는 나에게 `board:reject {reason}` (`not-your-hand` · `stale` · `locked` · `bad-value` · `not-editable` · `no-board`) |
| `board:lock {boardId, key, on}` | 화면 ↔ 서버 | 집기/놓기 → 둘에게 `board:lock {key, on, by, auto?}` |
| `board:ready {boardId, ready}` | 화면 | 둘 다(연습 고장은 하나) 준비면 `board:result {pass, checks, stopCell, why, target, round}` |
| `island:bulb {machine, line, bulb, signal, names, stage, progress, goal, faultId, boardId}` | 서버 | 통과하면 채널 전체 |
| `stage:up {machine, stage}` | 서버 | 목표를 채우면(관람차 4단계 → 사파리 1) |
| `say:quick {boardId, text}` · `point {boardId, target}` | 화면 | 판의 둘에게 중계(연락처 가림) |
| `chat {text}` | 화면 | 채널 전체에 `chat {from, text, masked}`(전화번호 · @아이디 · 주소 → `****`). 5초에 8번을 넘으면 `chat:slow` |
| `fault:author {fault}` | 화면 | 출제 `{baseId, breaks:[{side,key,value}] 또는 breakSide·breakKey·breakValue, clue}` → `fault:accepted {id}` / `fault:rejected {reason:'solo'|'story'|…}` · 채널에 `fault:new` |
| `report {targetId, reason}` | 화면 | `data/reports.jsonl`에 적고 `report:ok` |
| `net:ping {t}` | 화면 | `net:pong {t, server}` |

화면에서는 모두 `net:` 을 붙여 받는다(`DL.on('net:match:found', …)`). 음성은 없다(기획/19 2절).

## 시험

```
node test/three-clients.mjs   # 손님 3개(+이어 하기 2개): 짝 · 남의 손 거절 · stale · 잠금 · 가림 · 전구 1초 · 출제 · 신고 · 30초→이어 하기 · 껐다 켜도 복원
node test/load.mjs            # 손님 30개: 채팅 · 전구 알림 1초 안
```

8750이 비어 있으면 시험이 서버를 직접 켜고 끈다(`data/test-*`, 대기 500ms). 이미 켜져 있으면 그 서버로 시험하고(대기 30초를 그대로 기다림), 껐다 켜기 시험 뒤 같은 설정으로 다시 켜 둔다.

## 다음 단계

PostgreSQL은 다음 단계(스키마는 `기획/22`). 지금 `store.mjs`의 `state.json` 모양(판 · 기록 · machines · 출제)이 그 표의 출발점이다. Redis는 서버가 여러 대일 때만.
