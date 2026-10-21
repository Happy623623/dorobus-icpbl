# 완성본 프로토타입 — 만드는 사람용 계약서 (SPEC)

> 기획 근거: `기획/17-완성본-멘토-답에-답하기.md` (무엇을·왜). 세계관 근거: `자료/웹툰-브리프-2026-10-19.md`.
> 이 문서는 **어떻게**: 파일 나눔, 전역 계약(이벤트·상태·API), 화면별 명세, 디자인 토큰. 4명이 동시에 만든다 — **자기 파일만 고치고, 남의 파일은 이 계약대로 있다고 믿고 부른다.**

## 0. 목표 한 줄
멘토가 이 파일 하나를 열어 **10분 안에** "어디에 들어가고(마이룸), 둘이 어떻게 고치고, 그게 관람차에 어떻게 쌓이고, 단계가 오르면 뭘 할 수 있고, 여럿이 하는 게임인지"를 **직접 해 보고** 납득하게 만든다. 품질 기준은 "완성작품": 1280×720 노트북 크롬에서 끊김 없이 돌고, 화면이 예쁘고, 막히는 곳·깨진 곳·빈 곳이 없다.

## 1. 기술
- 브라우저 하나, 빌드 없이 `index.html` 더블클릭(file://)으로 열린다 → **ES 모듈 금지, 클래식 `<script src>`만.** 모든 코드는 전역 `window.DL` 아래에 붙인다.
- 3D: **Babylon.js 9.29.0** UMD — `https://cdn.jsdelivr.net/npm/babylonjs@9.29.0/babylon.js` (전역 `BABYLON`). 다른 라이브러리 없음(로더·GUI·머티리얼 라이브러리도 쓰지 않는다. 필요한 건 코어로 만든다: GlowLayer, DefaultRenderingPipeline, ShadowGenerator, DynamicTexture, ParticleSystem, thin instances는 코어에 있다).
- 글꼴(Google Fonts 하나의 link): `Do Hyeon`(표시용), `IBM Plex Sans KR` 400·500·700(화면 글자), `IBM Plex Mono` 500(코드만).
- 외부 이미지·소리 파일 없음. 그림은 SVG·캔버스·3D로 직접 만들고, 소리는 WebAudio로 합성(사용자 클릭 뒤에만).
- 기준 화면 1280×720. 폭 700px 아래에선 줄여 보이되 깨지지 않게(채팅 접기, 판 세로 쌓기). 가로 스크롤 금지.
- `prefers-reduced-motion`이면 카메라 비행·큰 애니메이션을 짧게 자르거나 바로 넘긴다(`DL.reducedMotion`).
- localStorage는 쓰지 않아도 된다. 쓰면 반드시 try/catch.
- 콘솔 에러 0개가 완료 조건.

## 2. 파일과 주인

| 파일 | 주인 | 내용 |
|---|---|---|
| `index.html` | C | 뼈대 DOM, 글꼴·바빌론·스크립트 로드 순서 |
| `css/base.css` | C | 토큰·글자·공통 부품·대시보드·HUD·채팅·패널·결과·시연 도구 |
| `js/core.js` | C | `DL` 이름공간, 이벤트 버스, 상태, 유틸, 도트 전광판 그리기(`DL.Dot`) |
| `js/data.js` | C | 글·숫자 내용(가상 친구, 채팅 대사, 칭호, 보상표, 오늘의 고장 목록 등) |
| `js/sim.js` | C | 가상 친구 연출(걷기·앉기·채팅·감정표현·다른 고장 해결) |
| `js/ui.js` | C | 화면 전환, 시작·대시보드·마이룸·섬 HUD, 채팅, 패널(R·T·I), 결과 카드, 단계 배너, 시즌 화면, 시연 도구, 길잡이 |
| `js/main.js` | C | 부팅과 흐름 연결(이벤트를 받아 World·Repair·UI를 부름) |
| `js/world.js` | A | 3D 전부: 마이룸 방, 가상의 섬, 아바타·이름표·말풍선, 관람차·롤러코스터·하모니아·전광판·사파리, 연출 |
| `js/faults.js` | B | 고장 정의 3개 + 판정 함수 |
| `js/repair.js` | B | 함께 고치기 판(회로·코드·측정기·확인 신호·가상 시험·네이티·짝 봇) |
| `css/repair.css` | B | 판 스타일 |
| `js/pages.js` | D | 멘토 질문별 답 페이지, 운영자 화면(고장 공방·AI 만들기·통계·보상 설정) |
| `css/pages.css` | D | 위 두 페이지 스타일 |
| `tools/build.mjs` | D | 한 파일로 묶기(아래 9절) |
| `README.md` | D | 여는 법·시연 순서·파일 지도 |

스크립트 로드 순서(index.html): babylon → core → data → faults → world → repair → sim → ui → pages → main. 각 파일은 `(function(){ ... })();`로 감싸고 `DL.X = ...`로만 내보낸다. **다른 파일의 함수는 실행 시점(이벤트·부팅 뒤)에 부른다**(로드 시점에 부르지 않는다).

## 3. DOM 뼈대 (C가 index.html에 만든다, 다른 사람은 id로 찾는다)

```html
<div id="app">
  <canvas id="world-canvas"></canvas>          <!-- A가 엔진을 붙임. 화면 꽉 채움 -->
  <div id="world-overlay"></div>               <!-- A: 이름표·말풍선·[도와줘]·전구 툴팁 (pointer-events: none, 자식만 auto) -->
  <div id="hud"></div>                         <!-- C: 마이룸·섬 HUD, 채팅 -->
  <div id="screen-root"></div>                 <!-- C: 시작·대시보드·결과·시즌 같은 전체 화면 -->
  <div id="repair-root" hidden></div>          <!-- B: 함께 고치기 판 (채팅 오른쪽 영역) -->
  <div id="page-root" hidden></div>            <!-- D: 멘토 답·운영자 화면 -->
  <div id="modal-root"></div>                  <!-- C: R·T·I 패널, 사진 카드 등 -->
  <div id="toast-root"></div>                  <!-- C: 알림 -->
  <div id="demo-root"></div>                   <!-- C: 시연 도구 -->
</div>
```
z 순서: canvas 0 < world-overlay 10 < hud 20 < repair-root 30 < screen-root 40 < page-root 50 < modal-root 60 < toast-root 70 < demo-root 80.

**채팅 자리**: 섬·마이룸에서 채팅은 왼쪽 아래 고정 폭 340px(`--chat-w`). 판(repair-root)은 `left: calc(var(--chat-w) + 24px)` 부터 오른쪽 끝까지 — **채팅은 판이 열려도 그대로 보인다**(10/5 결정: 큰 채팅 하나, 판이 비켜 앉는다).

## 4. 전역 계약 — `js/core.js` (C가 만들고 모두가 쓴다)

```js
DL.on(evt, fn) -> off()      // 구독. 돌려준 함수를 부르면 해제
DL.off(evt, fn)
DL.emit(evt, payload)
DL.state                     // 아래 모양. 읽기는 자유, 쓰기는 DL.set/DL.update로만
DL.get('machines.wheel.progress')
DL.set('machines.wheel.progress', 88)   // 'state' 이벤트 {path, value}
DL.update(fn)                // fn(state) 안에서 여러 값을 고치고 'state' {path:'*'} 한 번
DL.reducedMotion             // boolean
DL.util = { clamp, lerp, sleep(ms)->Promise, el(tag, attrs, ...children), $(sel, root), $$(sel, root), fmt(n) /* 1,000 */, pick(arr), uid() }
DL.audio = { tone(freq, ms, type='sine', gain=0.15), chime() /* 불 켜짐 */, click(), fail() }   // WebAudio, 첫 사용자 클릭 전엔 조용히 무시
DL.Dot.draw(ctx, text, opts)  // 글자를 도트 매트릭스로. opts: {x,y,w,h, cols?, rows=12, on='#FFC24B', off='rgba(255,194,75,.10)', offsetX=0 /*스크롤*/, font='"Do Hyeon"'}
DL.Dot.ticker(canvas, opts) -> { setMessages(arr), push(msg, {flash:true}), destroy() }  // 왼쪽으로 흐르는 전광판
```
`DL.Dot`은 A도 3D 전광판 텍스처(DynamicTexture의 context)에 그대로 쓴다.

### 4-1 상태 모양 (`DL.state`, 처음 값)
```js
{
  screen: 'title',            // title | dashboard | room | island | repair | result | season | page
  day: 1, dateLabel: '10월 19일 (월)',
  player: { id:'me', name:'지안', color:'#7CC79A', cells:1000, level:1, contribution:0,
            playsToday:0, playsCap:3, records:[], titles:[], inventory:[], seat:null },
  machines: {
    wheel:    { name:'관람차',     stage:1, progress:87, goal:120, lines:[10,10,9,8,7,9,6,8,7,6,4,3] },
    coaster:  { name:'롤러코스터', stage:1, progress:54, goal:120, signals:[1,1,0,1,1,0,1,0] },
    harmonia: { name:'하모니아',   stage:1, progress:41, goal:120 }
  },
  online: 23, channel: '가상의 섬 3채널',
  season: { name:'2026 가을 시즌', week:3, weeks:12 },
  faultsToday: [  // 전광판·대시보드에 뜨는 오늘의 고장
    { id:'wheel-3-10',  machine:'wheel',    title:'관람차 3번 줄 마지막 전구', star:2, status:'open', seat:'wheel' },
    { id:'coaster-2',   machine:'coaster',  title:'롤러코스터 2번 신호등',     star:1, status:'open', seat:'coaster' },
    { id:'harmonia-1',  machine:'harmonia', title:'하모니아 첫 음',            star:3, status:'open', seat:'harmonia' }
  ],
  bulbNames: { 'wheel:1:1':['하준','서윤'], ... }   // 켜진 전구 몇 개에 이름(C가 data에서 채움)
}
```
- `machines.X.stage` = **지금 채우는 단계**(1~3). 3단계까지 다 차면 `stage: 4`(= 다 살림).
- 관람차 `lines[i]` = i+1번 줄에 켜진 전구 수(0~10). 합 = progress(1단계일 때). **3번 줄(index 2)이 9 → 지안이 고치면 10이 되어 3번 곤돌라에 불.**
- 하모니아 밝기는 따로 저장하지 않는다: `DL.harmoniaLevel()` = 세 기계 `(stage-1 + progress/goal)/3` 평균(0~1, stage 4면 1).

### 4-2 이벤트 이름 (이것만 쓴다)
| 이벤트 | 누가 보냄 | payload |
|---|---|---|
| `state` | core | `{path, value}` |
| `nav` | 누구나 | `{to:'title'|'dashboard'|'room'|'island'|'answers'|'operator', focus?:'wheel'|'coaster'|'harmonia'|'sign'|'safari', section?:string}` |
| `world:ready` | A | — |
| `world:hotspot` | A | `{id, label, near:boolean, enabled:boolean}` 플레이어가 다가가거나 멀어질 때 |
| `world:use` | A | `{id}` E 키·클릭으로 쓰기 |
| `world:bulb` | A | `{machine:'wheel', line, bulb, names:[...]}` 전구 클릭 |
| `world:ride` | A | `{phase:'start'|'top'|'end'}` |
| `chat:post` | 누구나 | `{from:'민서'|'me'|'system'|'sign', text, kind?:'chat'|'system'|'quick'|'emote'|'help'}` → C가 채팅에 그린다 |
| `chat:send` | C | `{text}` 아이가 채팅에 친 글(C가 자기 말풍선을 그린 뒤 보냄) |
| `repair:solved` | B | `{faultId, machine, line?, bulb?, partner:{id,name}, role, seconds, attempts, concepts:[...], star}` |
| `repair:closed` | B | `{faultId, solved:boolean}` |
| `demo` | C | `{kind:'day'|'stage'|'season'|'reset'}` |

## 5. World API — `js/world.js` (A)

```js
DL.World = {
  init(canvas, overlayEl) -> Promise,     // 엔진·두 장면 준비(무거운 건 미리). 끝나면 'world:ready'
  show(name: 'title'|'room'|'island', opts?) -> Promise,  // title = 사람 없이 섬을 천천히 도는 해 질 녘 비행
  setInput(enabled:boolean),               // 판·화면이 열리면 false
  sync(),                                  // DL.state를 읽어 전구·신호등·단계 외관·인벤토리(기념물) 반영
  lightBulb({machine:'wheel', line, bulb, names}) -> Promise,  // 그 순간 연출 (6-4)
  lightSignal({index}) -> Promise,         // 롤러코스터 신호등 하나 (작은 연출)
  harmoniaNote() -> Promise,               // 하모니아 첫 음 연출 (빛 알갱이 + 오선지 한 번)
  stageCinematic(machine, newStage) -> Promise,  // 단계 완성 연출 (6-5)
  ride() -> Promise,                       // 관람차 타기 (stage>=3일 때만). 꼭대기에서 'world:ride' {phase:'top'}
  endRide() -> Promise,
  focus(target, ms=1600) -> Promise,       // 카메라를 그 대상으로 (길잡이·멘토 답의 '직접 보기')
  screenshot() -> Promise<dataURL>,        // 꼭대기 사진용 (BABYLON.Tools.CreateScreenshotUsingRenderTarget 등)
  player: { sitAt(seatId), stand(), teleport(spawnId) },
  bots: {
    spawn([{id, name, color}]), remove(id),
    walkTo(id, waypointOrSeatId) -> Promise, sit(id, seatId), stand(id),
    say(id, text, ms=3500), emote(id, symbol), setHelp(id, on:boolean)  // [도와줘] 표시
  }
}
```
**자리·지점 이름**(A가 3D에 두고 C·sim이 이 이름으로 부른다):
- 마이룸: `room-spawn`, 핫스폿 `room-portal`(라벨 "가상의 섬으로"), `room-window`("창밖 보기"), `room-shelf`("기념물 선반", 기념물 있을 때만)
- 섬: `island-spawn`(포털 앞), 핫스폿 `island-portal`("마이룸으로"), `sign`("오늘의 고장 보기"), `wheel-ride`("관람차 타기" / stage<3이면 enabled:false, 라벨 "2단계가 끝나면 탈 수 있어요"), `safari-gate`(wheel.stage<4이면 잠김, 라벨 "관람차 3단계가 끝나면 열려요")
- 점검대 세 곳, 각 두 자리: `wheel-seat-circuit`, `wheel-seat-code`, `coaster-seat-circuit`, `coaster-seat-code`, `harmonia-seat-circuit`, `harmonia-seat-code` (라벨 "회로석 앉기"/"코드석 앉기", 다른 아바타가 앉아 있으면 enabled:false 라벨 "민서가 앉아 있어요")
- 걷는 지점: `wp-plaza`, `wp-wheel`, `wp-coaster`, `wp-harmonia`, `wp-sign`, `wp-portal`, `wp-safari`, `wp-tree`

## 6. 3D 명세 (A)

### 6-1 분위기
- **해 질 녘**(원문: "노을이 도로랜드를 붉게", "관람차의 그림자가 길게" [L552]). 하늘 그라데이션: 위 남색 `#27325E` → 수평선 살구 `#F39A6B`. 해는 낮게, 따뜻한 직사광 + 차가운 하늘빛 반구광. 바다가 섬을 둘러싼다(잔잔한 물결, 노을 반사 느낌). 안개 약간.
- 놀이공원 불빛이 주인공: 전구·곤돌라·하모니아 빛은 emissive + GlowLayer. 점광원을 많이 쓰지 않는다.
- DefaultRenderingPipeline: ACES 톤매핑, 약한 bloom, FXAA, 약한 비네트. 그림자 1개(방향광, 1024, blur).
- 가상의 섬(디지털 트윈) 느낌을 아주 조금: 섬 가장자리 땅·바다 경계에 얇은 하늘색 격자선이 희미하게 사라진다("사진을 겹쳐 만든 3D 지도" [L1876]). 과하지 않게.
- 낮은 폴리, 장난감 같은 둥근 형태(도로버스 로그인 화면의 파스텔 3D 느낌). 재질은 거칠기 높은 단색 위주.

### 6-2 배치 (원문 모형 배치 [L2102]: 사파리 왼쪽, 하모니아 광장 가운데, 회전목마·관람차 그 옆)
- 섬 지름 약 120m. 포털·스폰은 앞(카메라 쪽), 광장 가운데 하모니아, 광장 입구 쪽에 큰 나무 한 그루(둘레에 분홍·파랑 홀로그램 잎 [L34]).
- **관람차**: 광장 오른쪽 뒤. 지름 약 28m, 곤돌라 **12개**는 알록달록(원문 "알록달록" [L811]): 노랑·하늘·분홍·초록·주황·보라 계열을 돌려 쓰되 채도는 부드럽게. 바퀴에서 각 곤돌라로 가는 살(줄)마다 **전구 10개**(thin instances, 꺼짐=어두운 유리, 켜짐=`#FFC24B` 발광). 가운데 허브. 아래에 계단·기둥, 그리고 **점검대**(작은 콘솔 + 의자 두 개, 콘솔 위에 작은 회로판 홀로그램). 3번 줄 마지막 전구는 꺼진 채 천천히 깜빡이는 표시(고장).
- **롤러코스터**: 광장 왼쪽 뒤. 레일이 물길 위를 지나간다("레일 아래 물이 찰랑" [L78]). 레일 옆 신호등 8개(`signals`). 점검대 하나.
- **하모니아**: 광장 가운데. "거대한 톱니바퀴와 소용돌이 모양 레일이 얽힌 기계" [L388], "나선형 레일 위로 반짝이는 빛 알갱이" [L564], 둥근 지붕, 앞에 계단과 분수. 밝기(`DL.harmoniaLevel()`)에 따라 빛 알갱이 수·속도·발광이 오른다. 하늘로 **오선지 빛줄기**(평행한 빛줄 5개, [L432])가 희미하게 — 밝기가 오를수록 뚜렷. 점검대 하나.
- **전광판**: 광장 앞쪽, 포털에서 보이는 곳. 도트 매트릭스("도트 매트릭스라는 작은 LED 조명들" [L171]). `DL.Dot`으로 DynamicTexture에 그려 오늘의 고장·소식이 흐른다. 메시지는 `DL.on('chat:post')` 중 `kind:'system'` 또는 `from:'sign'`을 받아 띄운다.
- **사파리**: 왼쪽. 나무 울타리·문(`safari-gate`), 안쪽에 나무 여럿(관람차 stage<4면 작고 마른 색, stage 4면 자라서 초록 + 시냇물 반짝임 + 작은 동물 2~3마리 낮은 폴리).
- 회전목마: 관람차 옆에 작게, 장식으로만 천천히 돈다(상호작용 없음).
- 서커스 천막: 하모니아 뒤에 작게(꼭대기 전구 [L431]).
- 길: 광장에서 각 기계로 보도블록 길.

### 6-3 아바타·이름표
- 도로버스 마이룸 아바타처럼: **캡슐 몸 + 안테나 + 짧은 팔다리**. 아이 = 연초록 `#7CC79A`, 가상 친구마다 다른 파스텔 색. 걸을 때 몸이 살짝 통통 튄다.
- 이름표·말풍선·감정표현·[도와줘]는 **HTML**로 `#world-overlay`에 그리고 매 프레임 3D 좌표를 화면에 투영한다. 이름표 = 진한 갈색 알약에 흰 굵은 글자(도로버스 그대로). 말풍선 = 흰 둥근 상자. [도와줘] = 노란 알약, 살짝 위아래로.
- 조작: WASD·방향키(카메라 기준), 땅 클릭하면 그 자리로 걸어감, 핫스폿 근처에서 E 또는 핫스폿 클릭. 카메라 = 플레이어를 따라가는 ArcRotate(마우스 드래그 회전, 휠 줌, 위아래 각도 제한).
- 가상 친구 이동은 간단한 길찾기(직선 + 장애물 피하는 지점 경유)면 충분.

### 6-4 불 켜지는 순간 (`lightBulb`) — 이 프로토타입의 심장
1. 카메라가 관람차 3번 줄로 부드럽게 붙는다(1s).
2. 그 전구가 반짝 터지듯 켜지고(작은 입자), 빛 한 점이 살을 타고 곤돌라까지 올라간다.
3. 그 줄이 10개가 되면 **곤돌라 창에 불**(곤돌라 색으로 발광) + 짧은 차임(`DL.audio.chime()`).
4. 빛 알갱이 하나가 관람차 허브에서 출발해 하모니아 오선지 빛줄기를 따라 날아가 하모니아에 닿고, 하모니아가 조금 밝아진다.
5. 화면 위 원문 문장 자막: "관람차와 빌딩에 하나둘 불이 들어왔다." (C의 토스트가 띄움, A는 Promise만 돌려줌)
6. 카메라가 플레이어 뒤로 돌아온다. 전체 4~5초. reduced motion이면 1초.

### 6-5 단계 연출 (`stageCinematic`)
- 관람차 1→2: 해가 조금 더 지고, 전구 120개가 바닥에서 위로 한 줄씩 차르르 켜진다. 곤돌라 12개 모두 불. 관람차 전체 발광 링.
- 2→3: 관람차가 천천히 돌기 시작(이후 계속 돎). 계단 옆 탑승 표시 등장(`wheel-ride` enabled).
- 3→4: 허브·곤돌라 지붕에 태양광 판이 펼쳐지고, 반짝이는 물방울 줄기가 관람차에서 사파리 쪽 나무와 식물로 흐른다("태양광을 만들어 나무와 식물에게 물을" [L77]). 사파리 나무가 자라고 문이 열린다.
- 롤러코스터·하모니아는 진행만 `sync()`로 보이면 된다(롤러코스터 stage 4면 레일을 따라 긴 조명 [L2307]).

### 6-6 타기 (`ride`)
- 곤돌라 하나에 카메라가 탄다(1인칭 가까이, 창틀 보임). 천천히 올라가 꼭대기에서 멈추고 'world:ride' {phase:'top'}. 꼭대기에서는 섬 전체가 내려다보이고 **오늘의 고장 위치에 노란 표시**(롤러코스터·하모니아 점검대 위)가 뜬다. `endRide()`로 내려와 원래 자리.

### 6-7 마이룸
- 도로버스 마이룸 그대로: 따뜻한 나무 바닥(`#C9935A` 계열), 진한 나무 뒷벽, **파란 포털**(타원, 가장자리 빛). 위에서 비스듬히 보는 카메라.
- 비지 않게: 작은 침대·책상·화분 정도(낮은 폴리). 벽에 **창문**: 창밖으로 밤바다 위 가상의 섬 실루엣과 관람차 불빛이 보인다(상태 반영: 켜진 전구 수만큼). 이게 "1단계: 마이룸 창밖에도 보인다"의 증거.
- 인벤토리에 `memento-wheel`이 `placed:true`면 선반에 관람차 미니어처(밤처럼 불 켜짐).
- 꼭대기 사진을 찍었으면 벽에 액자(사진 텍스처).

### 6-8 시작 화면용 비행 (`show('title')`)
- 사람 없이 섬 둘레를 천천히 도는 카메라(관람차·하모니아·바다가 보이게). 아래 UI는 C가 그린다.

## 7. 함께 고치기 판 (B)

### 7-1 여는 법
```js
DL.Repair.open({ faultId, role:'circuit'|'code', partner:{id, name} })  // main이 부름
DL.Repair.close()
DL.Repair.isOpen()
```
열리면 `#repair-root`를 보이게 하고 채팅 오른쪽 영역을 채운다. 닫히면 숨긴다. 결과는 4-2의 `repair:solved` / `repair:closed`로만 알린다.

### 7-2 화면
- **위 띠**: 기계 아이콘 + 고장 이름 + ★ + 원인 문장(원문 말: "잘못 연결된 곳" [L174], "헐거워진" [L414]) · `가상 시험 N회차` · 나(코드 담당) · 짝 칩(민서 · 회로 담당, 짝 커서 색) · [일어나기].
- **가운데 판(한 화면, 둘이 같이 봄)**:
  - 왼쪽 **회로판**(SVG, 직접 그림): 도로 보드(도로버스 파랑 기판, 핀 D2~D7·5V·GND 표시), 흰 브레드보드, 부품(LED는 긴 다리 + / 짧은 다리 −가 보이게, 저항은 색띠로 값, 부저, 선). 회로 담당만 만진다: 선 끝 핀 바꾸기(핀을 누르면 그쪽으로 선이 옮겨감), 부품 뒤집기, 저항 값 바꾸기, 빠진 선 꽂기.
  - 오른쪽 **코드**(아두이노 공작소처럼 줄 번호 있는 밝은 편집기, IBM Plex Mono): 바꿀 수 있는 값만 칩(눌러서 고르기): 핀 번호, `digitalWrite`/`tone`, `HIGH`/`LOW`, 주파수. 코드 담당만 만진다.
  - 상대 쪽은 살짝 흐리고 자물쇠 + "민서 담당". 누르면 그 자리를 **가리키기**(양쪽 화면에 빛나는 고리 + 채팅에 "여기!").
  - **측정기**: 판 옆의 작은 멀티미터. 든 사람만 핀·부품 다리에 대 볼 수 있고 화면에 V 숫자. [측정기 넘기기]. 짝이 들고 있으면 짝 커서가 대는 모습이 보인다.
  - **네이티**: 판 오른쪽 위 작은 불꽃 모양 정령(청록 `#2AA7A0` 바탕). 평소 하늘색(평온). 아이가 고장 근처를 오래 보거나 막히면 초록(호기심)으로 그쪽을 향해 기운다, 틀린 채로 시험하려 하면 노랑(긴장), 다 맞으면 흰색(조화). **말은 하지 않는다.** 빨강·보라 금지.
- **아래 띠**: 확인 신호 4칸 `코드 → 연결 → 부품 → 출력` (회색 = 아직 연결 안 됨, 노랑 = 확인 신호가 아직 안 옴, 초록 = 확인됨 — 원문 [L2033·L2040]). 빠른 말 버튼(여기! · 내가 할게 · 이거 맞아? · 잠깐 · 좋아! + 상황 문장). [준비] (나) · 짝 준비 표시 · [가상 시험](둘 다 준비해야 눌림).
- 판 아래 작은 **시험 기록**: "1회차 — 연결에서 확인 신호가 멈췄어요" 처럼 틀린 회차도 남는다(원문 "실패도 적어 둬" 취지 [L1993]).

### 7-3 판정
- 고장 정의(`faults.js`)마다 `initial` 상태, 누가 무엇을 만지는지(`owners`), 고를 수 있는 값(`options`), 4칸 판정 함수(`checks(state) -> [code, link, parts, output]` 각 true/false)를 둔다.
- [가상 시험]: 4칸이 0.4초 간격으로 차례로 초록이 되다가 처음 false인 칸에서 노랑으로 멈춘다. 다 초록이면 LED가 켜지거나(관람차·롤러코스터) 부저가 '도'(262Hz)를 낸다(하모니아). "가상 시험 통과 · 진짜 섬에 적용해요" → 1.2초 뒤 `repair:solved` 보내고 닫힘.
- 고장 3개 (17 5절 표 그대로):
  - `wheel-3-10` ★2 LED: 선이 D3, 코드는 `pinMode(3, OUTPUT)`·`digitalWrite(5, HIGH)`(핀이 서로 어긋남), LED 거꾸로. 답 = (코드 둘 다 3 + 선 D3) 또는 (코드 둘 다 5 + 선 D5) + LED 바로. `pinMode`와 `digitalWrite`의 핀이 다르면 '코드' 칸, 코드 핀 ≠ 선 핀이면 '연결' 칸에서 멈춘다. 측정: 처음엔 D3·D5 모두 0V, 코드 핀이 맞춰지면 그 핀 5V. **회로 담당 혼자도, 코드 담당 혼자도 못 푼다**(10/19 고장공방 검사기가 옛 설계 '코드 둘 다 5'의 혼자 풀림을 잡아서 바꿈). 저항 220Ω 그대로(바꾸면: 10kΩ = 출력 칸에서 "너무 어두워요"로 멈춤, 100Ω = 통과하지만 기록에 "밝지만 오래 못 가요" 한 줄).
  - `coaster-2` ★1 LED 신호등: GND 선이 빠짐(회로 쪽만). 코드는 맞음. 혼자도 풀 수 있는 연습 고장 — 짝은 응원만 한다.
  - `harmonia-1` ★3 부저: 선 D6, 부저 거꾸로(회로), 코드는 `digitalWrite(6, HIGH)` → `tone(6, 262)`로 바꿔야(명령 + 주파수 둘). 화면에 "악보 첫 음: 도 (262Hz)".
- 개념 태그: `['디지털 출력','핀 번호 맞추기','LED 방향']`, `['회로 닫기(GND)']`, `['tone()','주파수','부저 방향']`.

### 7-4 짝 봇 (가상 친구가 짝일 때)
- 사람처럼: 1~2초 생각 뒤 말하고, 커서가 움직여 자기 쪽을 만지고, 가끔 측정기를 대 본다. 말은 `chat:post {from: 짝이름, text, kind:'chat'}`로 큰 채팅에 나온다(판 안에 따로 채팅 없음).
- 아이가 할 일을 빼앗지 않는다: 자기 쪽 고장은 아이가 알려 주거나(빠른 말·가리키기·채팅) 25초 넘게 아무 일이 없을 때만 스스로 고친다. 상대 쪽 정보는 측정해서 알려 준다("D3도 D5도 0V야").
- 아이가 친 채팅(`chat:send`)에 쉬운 낱말로 반응(숫자·뒤집·선·옮겨·바꿔·준비·고마워·?).
- 답이 둘일 때 고르게 한다: "3으로 맞출래, 5로 맞출래? 5면 내가 선을 D5로 옮길게" + 빠른 말 두 개.
- 대본(관람차, 아이=코드 담당 기준) 예:
  1. 민서: "왔다! 난 회로 볼게. 코드 쪽 부탁해"
  2. (측정) 민서: "D3도 D5도 0V야. 선은 D3에 꽂혀 있는데… 코드에서 핀이 서로 다른 거 아냐?"
  3. 아이가 pinMode·digitalWrite를 같은 핀으로 맞춘다. 민서: "3으로 맞출 거면 선은 그대로 둘게 / 5로 맞추면 내가 선을 D5로 옮길게" (빠른 말 두 개로 고르기)
  4. 시험 → '부품'에서 노랑 → 네이티 초록이 LED 쪽으로 → 민서: "어? LED 다리 긴 쪽이 어디였지?" → 아이 가리키기·"뒤집어 줘" → 민서 뒤집음
  5. 둘 다 준비 → 통과 → 민서: "됐다!!" + 감정표현
- 아이가 회로 담당이면 역할을 바꿔 같은 흐름(민서가 코드·측정기).

## 8. 화면 흐름과 HUD (C)

### 8-1 시작 (`screen:'title'`, World.show('title') 위)
- 큰 이름 "도로랜드 가상의 섬"(Do Hyeon), 그 아래 원문 문장 "당신만의 특별한 모험이 시작됩니다." 작게(출처 표시는 멘토 답 페이지에서).
- 버튼: **직접 해 보기**(→ dashboard) · 멘토님 질문별 답(→ answers) · 운영자 화면(→ operator).
- 아래 한 줄: "가상 친구 6명은 컴퓨터가 움직여요 · 숫자는 예시예요 · 오른쪽 아래 시연 도구로 시간을 넘길 수 있어요".

### 8-2 도로버스 대시보드
- `자료/화면/02-대시보드.jpeg`를 그대로 따른다: 흰 상단(DOROBUS 로고 = 파란 글자, 셀 1,000 알약·Lv.1·우편함·프로필 "지안"), 탭(대시보드·내 수업·공작소·실제 계정 전환·미니게임), 노랑→연두→하늘 그라데이션 인사 카드 "안녕하세요, 지안님", 수강 1개·과제 0개.
- **새로 얹는 카드 하나**(작은 "새 카드" 표시): 왼쪽에 도트 전광판(오늘의 고장 흐름), 고장 3개 목록(★, 기계), 오른쪽에 "지금 가상의 섬에 23명", 관람차 1단계 87/120 막대, 버튼 **마이룸에서 들어가기**.
- 아래 '이번 주 학습 현황' 같은 기존 칸은 흐리게 자리만.

### 8-3 마이룸 HUD (World.show('room'))
- 도로버스 마이룸 그대로: 왼쪽 흰 세로 바(프로필 동그라미·집·격자·…·채팅·도움말·설정·나가기 아이콘 — SVG 직접), 오른쪽 위 참가자 알약(사람 아이콘 1), 왼쪽 아래 채팅 입력, 가운데 아래 안내 토스트 "파란 포털로 걸어가면 가상의 섬이에요 (WASD·방향키·클릭)".
- 메뉴 단축키도 산다: I 인벤토리 · T 칭호북 · R 랭킹 (V 감정표현은 섬에서). 패널은 modal-root.

### 8-4 섬 HUD (World.show('island'))
- 왼쪽 세로 바(마이룸과 같음, 맨 아래 '마이룸으로').
- **위 가운데 전광판 띠**: `DL.Dot.ticker` 캔버스, 밤색 바탕 `#141B33`에 호박색 도트. 오늘의 고장과 소식("하준·서윤이 롤러코스터 2번 신호등을 켰어요")이 흐른다. **이 화면의 주인공 장식은 이것 하나.**
- 오른쪽 위: 참가자 알약(23) · **관람차 미터**: 작은 바퀴 그림(12칸 호, 줄마다 채움 = `lines`) + "1단계 87/120" (Do Hyeon 숫자) · 하모니아 밝기 가는 막대 · 롤러코스터·하모니아 진행 작게.
- 왼쪽 아래 **큰 채팅 하나**(폭 340px): 메시지 목록(이름 색 점 + 이름 + 말), 시스템 줄(전광판 소식은 호박색 줄), 입력칸 + 감정표현 버튼(V). 전화번호·@아이디 같은 글은 가려 보인다(예: "010-****").
- 가운데 아래: 핫스폿 안내 "E · 코드석 앉기".
- 길잡이(왼쪽 위 작게): 도로버스 › 마이룸 › 가상의 섬 › 함께 고치기 › 기록 › 단계 — 지금 단계 강조. 멘토가 어디까지 봤는지 안다.

### 8-5 흐름 (main)
- 대시보드 버튼 → room → `room-portal` 쓰기 → island(첫 진입 때 전광판에 "도로랜드에 오신 것을 환영합니다." [L2298] 한 번).
- 섬 첫 진입 3초 뒤 민서가 `wheel-seat-circuit`에 앉아 [도와줘], 채팅 "관람차 3번 줄 같이 고칠 사람~ 마지막 하나야".
- 아이가 빈 자리에 앉으면 → `Repair.open`. 짝이 없는 점검대에 앉으면 채팅에 [도와줘] 띄우고 4~6초 뒤 가까운 가상 친구가 걸어와 앉는다(그때 open).
- `repair:solved` → 판 닫힘 → `World.lightBulb` → 상태 갱신(진행+1, lines, 셀+30, 기여도+10×★, playsToday+1, 기록 추가, 칭호 진행) → 결과 카드.
- 결과 카드 → [다른 고장 (오늘 N판 남음)] / [관람차 단계 보기] / [섬으로].
- 하루 3판을 넘기면 결과에 "오늘 보상은 다 받았어요. 연습 시험은 계속할 수 있어요".

### 8-6 결과 카드 (시험 기록)
- 종이 점검표 같은 카드: 날짜·고장·★·짝(이름 둘)·회차("가상 시험 3회차 통과")·걸린 시간·다시 쓴 개념 태그·틀린 회차 한 줄씩. 오른쪽에 "통과" 도장(호박색 원형, 살짝 기울어짐).
- 보상 줄: 기여도 +20 · 셀 +30 (오늘 1/3) · 관람차 88/120 · 칭호 진행 "첫 불을 켠 사람 1/1 → 받음!".
- 짝의 이름이 내 기록에, 내 이름이 짝 기록에 남는다는 한 줄.

### 8-7 단계 배너·시즌
- 단계가 열리면 화면 가운데 큰 Do Hyeon 글자 배너: "관람차 2단계 — 이제 돌아요" 같은 것 + 아래 "새로 할 수 있는 것: 직접 타기 · 꼭대기에서 오늘의 고장 위치 보기 · 사진".
- 꼭대기(`world:ride` top): 사진 버튼(50셀) → `World.screenshot()` → 사진 카드 → 인벤토리에 액자.
- 시즌 끝: 랭킹 R(기여도 순, 아이 순위 표시), 순위별 보상(상위 10% 금빛 이름표 · 30% 은빛 · 참여 전원 기념물), 기념물 카드 "관람차 미니어처 · 2026 가을 · 지안이 켠 3번 줄" → [내 방에 놓기] → 마이룸으로 가서 선반에 놓임. "기여도·순위는 초기화, 살린 관람차는 그대로".

### 8-8 시연 도구 (demo-root, 오른쪽 아래, 접을 수 있음, "시연 도구" 제목)
- 다음 날: playsToday 0, 오늘의 고장 새로(같은 3개 다시 열림), 날짜 +1, 가상 친구가 밤사이 몇 개 고쳐 진행이 조금 오름.
- 일주일 뒤: 관람차 현재 단계를 꽉 채우고 `stageCinematic` → 다음 단계(1→2→3→4). 다 끝나면 비활성 + "시즌 끝을 눌러 보세요".
- 시즌 끝: 시즌 화면.
- 처음부터: 상태 초기화 + 시작 화면.

### 8-9 가상 친구 (sim)
- 민서 `#F7A8B8`, 하준 `#8EC5FF`, 서윤 `#FFD27A`, 도윤 `#B9A6F2`(연보라는 작게만), 예린 `#9AE0C8`, 지호 `#FFB38A`.
- 하준·서윤은 롤러코스터 점검대에서 고치는 중 → 70초쯤 뒤 통과(`World.lightSignal` + 전광판 소식 + 진행 +1). 도윤은 걸어 다니며 감정표현, 예린은 하모니아 앞, 지호는 늦게 포털로 들어온다.
- 채팅 대사는 짧고 아이 말투, 안전한 말만. 20~40초마다 하나. 참가자 수는 21~26 사이에서 천천히 오르내린다.
- 아이가 불을 켜면 근처 친구들이 감정표현(박수·하트)과 "오 3번 줄 다 켜졌다!"

## 9. 멘토 답·운영자 페이지 (D)

- `DL.Pages.open('answers'|'operator', {section})`, `DL.Pages.close()`. `nav` 이벤트로 열린다(main이 부름).
- **멘토님 질문별 답**: 밝은 종이 페이지, 합니다체. 내용은 `기획/17` 1·4·6·7·12절을 페이지로(옮겨 적되 페이지답게 다시 짠다). 멘토의 원래 질문을 짧게 인용 → 우리 답 → 핵심 숫자 → **[직접 보기]** 버튼(`nav` {to:'island', focus:'wheel'} 같은 것). 위배되지 않는 선 6개, 보상표, 셀 흐름, 회사에 확인받을 것 3개도.
- **운영자 화면 — 고장 공방**: 왼쪽 메뉴(AI로 고장 만들기 · 오늘·내일 고장 · 고장 틀 · 통계 · 보상 설정).
  - AI로 고장 만들기: 기계·단계·개념·난이도 고르기 → [초안 만들기] → 글자가 흘러나오듯 초안 3개(제목·원인 문장·회로 쪽·코드 쪽·정답·네이티 반응) → 자동 검사 4개가 차례로 표시(정답 있음 / 한 사람만으론 못 풂(회로만 2/4·코드만 1/4) / 이야기 선 통과(금지어 0) / 난이도 추정 ★2) → [내일 전광판에 올리기]. **미리 만들어 둔 예시 결과**임을 한 줄로 밝힌다(실제 연결은 파이썬 생성기, AI+X 기말).
  - 통계: 구역별 체류 시간(막대), 수업 없는 날 접속(선), 셀 얻음·씀(막대 둘). "예시 데이터". `dataviz` 스킬 원칙으로 그린다(SVG 직접, 라이브러리 없음).
  - 보상 설정: 한 판 셀 30, 하루 3판, ★별 기여도 10/20/30, 단계 목표 = 주간 접속 × 1.5 — 숫자 칸(바꾸면 화면에서만 반영).
- `tools/build.mjs`(node, 의존성 없음): index.html의 `<link rel=stylesheet href=css/..>`와 `<script src=js/..>`를 내용으로 바꿔 넣어 `dist/도로랜드-가상의-섬.html`(완전한 문서) 하나와, `<!doctype>`·`<html>`·`<head>`·`<body>` 껍데기를 벗기고 `<title>`·`<meta name="claude:viewport-fit-sides" ...>`가 맨 앞에 오는 `dist/artifact.html`을 만든다. CDN(바빌론·구글 글꼴)은 그대로 둔다.

## 10. 디자인 토큰 (`css/base.css`의 :root — 모두 이 이름을 쓴다)

```css
/* 가상의 섬: 해 질 녘 놀이공원 섬 + 도로버스 화면. 빛이 진행이다 — 켜진 것 = 호박색 전구 */
:root{
  --ink:#1C2440; --ink-2:#4A5372; --ink-3:#8A93AB;
  --paper:#FFFFFF; --mist:#F2F5FB; --line:#DCE3F0;
  --dorobus:#5B8DEF; --dorobus-deep:#3F6FD8;   /* 도로버스 탭·버튼 */
  --bulb:#FFC24B; --bulb-deep:#E39B12;          /* 전구·불·진행·통과 도장 */
  --staff:#5FD0FF;                              /* 하모니아 오선지 빛줄기 */
  --native:#2AA7A0;                             /* 네이티 */
  --leaf:#4FB46B;                               /* 확인됨·자연 */
  --wait:#F2C230; --off:#A7B0C2;                /* 확인 신호: 노랑=아직, 회색=연결 안 됨 */
  --holo:#FF8CC6;                               /* 광장 홀로그램 분홍(아주 조금) */
  --night:#141B33;                              /* 전광판 바탕 */
  --dusk-top:#27325E; --dusk-low:#F39A6B;
  --chat-w:340px;
  --r-panel:18px; --r-chip:10px; --r-pill:999px;
  --shadow-float:0 10px 30px rgba(20,27,51,.18);
  --font-display:"Do Hyeon","IBM Plex Sans KR",sans-serif;
  --font-ui:"IBM Plex Sans KR",-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;
  --font-code:"IBM Plex Mono",ui-monospace,Menlo,monospace;
}
```
- 글자 크기 단계: 12 · 14 · 16 · 20 · 28 · 40 · 64 px. 화면 글자는 IBM Plex Sans KR, 큰 숫자·제목·배너만 Do Hyeon. 코드만 Plex Mono. 대문자 라벨·이모지 장식·"01/02" 번호 장식 금지(진짜 순서일 때만 번호).
- 단일 테마(밝은 도로버스 화면 + 해 질 녘 3D)를 의도적으로 고정한다. body 배경을 직접 지정.
- 카드마다 같은 둥근 모서리·그림자를 붙이지 않는다. 떠 있는 HUD 조각만 `--shadow-float`.
- 버튼 글은 하는 일 그대로("코드석 앉기", "가상 시험", "내 방에 놓기"). 끝에 화살표 붙이지 않는다.
- 아이에게 보이는 말은 해요체, 멘토 페이지는 합니다체.
- 키보드 포커스 보이기(`:focus-visible` 2px `--dorobus` 링).

## 11. 이야기 선 (모든 글에 적용)
- 쓰지 않는 낱말: 일루아, 원류민, 노아, 루나, 렌, 환원, 응축, 큐브, 이상 현상, 범죄수사과, 가라앉, 옛 물길, 코덱스의 탓·정체, 초대장이 날아옴, 핏줄.
- 자일로·제로·리코·코덱스에게 새 대사를 주지 않는다(섬에 인물 모델도 두지 않는다). 네이티는 판 옆에서 색으로만.
- 고장 원인은 "잘못 연결된 곳", "헐거워진", "바닷바람에 흔들려" 정도. 폭풍·지진·번개 금지.
- 아이에게 직업·소속을 붙이지 않는다('신입사원' 금지).

## 12. 각자 확인하고 넘기기
- 테스트용 임시 HTML·스크린샷은 자기 scratch 폴더에만 둔다(저장소에 두지 않는다).
- 헤드리스 크롬으로 확인: `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader --window-size=1280,720 --virtual-time-budget=8000 --user-data-dir=<자기 scratch>/chrome --screenshot=<경로>.png "file://<경로>"` 그리고 콘솔은 `--enable-logging=stderr --v=0` 출력에서 `CONSOLE` 줄을 본다.
- 브라우저 확장 도구(claude-in-chrome)는 쓰지 않는다(메인이 쓴다).
- git 커밋·푸시는 하지 않는다(메인이 한다).

---

## 13. 확장 계약 (2026-10-22 새벽 — 기획/21) — 6명이 동시에, 자기 파일만

> 왜·무엇은 `기획/21-진짜-게임으로.md`. 여기는 **어떻게**. 1~12절은 그대로 유효하고, 어긋나면 이 절이 이긴다.
> 공통: ES 모듈 금지(file://), `(function(){})();` + `DL.X`, 라이브러리 없음, 콘솔 에러 0, 이야기 선 11절, 해요체. 시험용 파일은 scratch에만.

### 13-0 파일 주인 (이 밖은 건드리지 않는다)

| 덩어리 | 주인 | 파일 |
|---|---|---|
| 판정 | B1 | `js/faults.js` · `data/faults/*.json` · `js/faults.data.js`(생성) · `tools/faults-build.mjs` · `tools/judge.mjs` · `tests/faults.test.js` |
| 판 | B2 | `js/repair.js` · `css/repair.css` |
| 섬 | A | `js/world.js` · `js/places.js` |
| 흐름·화면 | C | `js/core.js` · `js/data.js` · `js/sim.js` · `js/ui.js` · `js/main.js` · `css/base.css` · `index.html` |
| 서버·통신 | S | `server/**` · `js/net.js` |
| 운영자·공방·문서 | D | `js/pages.js` · `css/pages.css` · `README.md` · `tools/build.mjs` · `../고장공방/**` · `../기획/22-ER-다이어그램.md` |

index.html 스크립트 순서(C가 넣는다): babylon → core → data → **places** → **faults.data** → faults → world → repair → sim → ui → pages → **net** → main. 다른 사람은 이 순서가 있다고 믿고 짠다.

### 13-1 고장 JSON v2 — `doroland.fault/2` (B1이 읽고, D의 공방이 쓰고, S의 서버가 같이 쓴다)

파일: `프로토타입/data/faults/<id>.json` 하나에 고장 하나. `node tools/faults-build.mjs`가 전부 모아 `js/faults.data.js`(`DL.FAULT_DATA = { faults: [...] }`)를 만든다. **둘 다 커밋**(file://에선 fetch가 안 된다). `faults.js`는 `DL.FAULT_DATA.faults`를 읽어 판정 객체를 만든다(node에선 `require`로 같은 두 파일).

```json
{
  "schema": "doroland.fault/2",
  "id": "wheel-night-light",
  "machine": "wheel",                     // wheel | coaster | harmonia | safari | tree | stage
  "place": "관람차 언덕",                  // places.js의 이름
  "stage": 1, "star": 2,
  "kit": "light",                         // led | buzzer | light | ir | sonar
  "level": 3,                             // DLS 레벨 1~8. 0 = 레벨 없음(옛 고장)
  "concept": { "id": "light-sensor", "name": "조도센서 회로", "dimc": "메이킹",
               "card": { "title": "빛을 재는 눈", "line": "조도센서는 밝을수록 큰 숫자를 줘요. 숫자가 작아지면 밤이에요.", "pic": "light" } },
  "title": "관람차 조명이 어두워져도 안 켜져요",
  "cause": "조도센서 선을 다시 꽂다가 잘못 연결된 곳이 생겼어요.",
  "scene": { "label": "지금은 밤이에요 · 빛 값 120", "light": 120 },   // 가상 시험 환경(키트마다 칸이 다름, 13-1-2)
  "initial":  { "circuit": { }, "code": { } },      // 키트의 모든 칸
  "editable": { "circuit": { "칸": [값…] }, "code": { "칸": [값…] } },   // 칩으로 나오는 칸만, 2~8개, 처음 값 포함
  "answers":  [ { "label": "선 A0 + 보다 작으면", "set": { "circuit": { }, "code": { } } } ],   // 하나 이상
  "native":   [ { "when": "idle|stuck|test_wrong|solved", "color": "하늘|초록|노랑|흰색", "toward": "circuit.칸|code.칸" } ],
  "author":   { "kind": "company|ai|kid", "name": "" },
  "source": "prototype", "practice": false, "legacy": false,
  "line": 3, "bulb": 10, "signal": 2,     // 선택: 섬에서 켜지는 자리(관람차 줄·전구 / 롤러코스터 신호등)
  "notes": ""
}
```

**13-1-1 키트와 칸** (칸 이름은 camelCase, 이것이 유일한 이름이다. 공방 파이썬도 이 이름을 쓴다)

| 키트 | 회로(circuit) 칸 → 값 | 코드(code) 칸 → 값 |
|---|---|---|
| `led` (옛) | wirePin D2~D7 · gndWire null/GND · partFlip bool · resistor 100/220/10000 | modePin 2~7 · mode INPUT/OUTPUT · cmd digitalWrite · writePin 2~7 · level HIGH/LOW |
| `buzzer` (옛) | 위와 같음 | 위 + cmd digitalWrite/tone · freq 196/262/330/440 |
| `light` L3 | sensorPin A0/A1 · ledPin D2~D7 · gndWire · partFlip · resistor | readPin A0/A1 · cmp `<`/`>` · threshold 100/300/600/900 · outPin 2~7 · onAct 켜기/끄기 · offAct 켜기/끄기 |
| `ir` L5 | sensorPin D2~D7 · ledPin D2~D7 · gndWire · partFlip · resistor | readPin 2~7 · when 감지됨/안 됨 · outPin 2~7 · onAct · offAct |
| `sonar` L1 | sensorPin D2~D7 · buzzerPin D2~D7 · gndWire · partFlip | readPin 2~7 · cmp · dist 5/10/20/40 · outPin 2~7 · note 196/262/330/440 |

**13-1-2 가상 시험 환경(scene)과 4칸 판정** — 칸은 [코드, 연결, 부품, 출력], 앞에서부터 처음 false에서 멈춘다.

- `light`: scene `{light:120}`(밤). 낮 800도 같이 본다. **코드** = 블록만 보고 "밤→켜기, 낮→끄기"가 되나(`cmp`·`threshold`·`onAct`/`offAct`). 틀리면 target `chip:cmp` / `chip:threshold`(100 → "밤인데 안 켜져요", 900 → "낮에도 켜져 있어요") / `chip:onAct`. **연결** = gndWire(`gnd-off`, target `wire-gnd`) → sensorPin==readPin(`sensor-pin`, target `wire-sensor`) → ledPin=='D'+outPin(`wire-pin`, target `wire-sig`). **부품** = partFlip(`flipped`, `part`). **출력** = resistor≥10000(`too-dim`, `res`).
- `ir`: scene `{train:true}`(열차가 지나감) + 없음도 본다. 코드 = `when`과 onAct/offAct로 "감지됨→켜기, 아니면→끄기". 나머지는 light와 같다(sensorPin은 D핀, readPin 숫자).
- `sonar`: scene `{dist:7}`(손을 7cm에) + goal note는 `answers`가 아니라 **`scene.note`**(262 = 도). 코드 = `cmp`/`dist`로 7cm에서 소리가 나나(`dist` 5 → "소리가 안 나요") 그리고 `note`==scene.note(`wrong-note`, `chip:note`). 연결 = gnd → sensorPin==D+readPin → buzzerPin==D+outPin. 부품 = partFlip. 출력 = 항상 ok(저항 없음).
- `led`/`buzzer`: 지금 faults.js 그대로(시험 47개가 지켜야 한다).

**13-1-3 faults.js API** — 지금 것(`fresh checks explain issues run measure circuit notes logLine solo solve`)에 더해:

```js
f.kit            // 'light' …
f.level, f.concept, f.scene, f.place, f.author, f.answers (solutions와 같은 뜻, solutions도 남긴다)
f.blocks(s)      // 코드 손을 블록으로 (13-2-1 모양)
f.chipText(key, value)   // 칩에 보이는 글: outPin 3 → 'D3', cmp '<' → '보다 작으면', note 262 → '도(262)', onAct → 그대로
f.circuitParts() // 회로판에 그릴 부품 목록 (13-2-2)
f.measure(s, point)  // point에 'wire-sensor' · 'pin:A0' · 'pin:A1' · 'leg:s1' · 'leg:s2'(센서 다리) 추가. 돌려줌 {v, wave, label, point, text?}  text = "거리 7cm"·"감지됨"처럼 V 대신 보일 글
DL.FAULTS.list()        // 전체 배열 (legacy 포함)
DL.FAULTS.today(opts)   // {level, learned:[ids], pool:[ids]} → 오늘의 고장 3개 id [복습, 미리 보기, 친구 출제|공방] (C가 부른다)
DL.FAULTS.fromAuthor({ baseId, breakSide:'circuit'|'code', breakKey, breakValue, clue, author:{kind:'kid', name} })
                        // 정답 상태에서 칸 하나를 망가뜨린 새 고장 JSON(v2)을 돌려준다. solo 검사로 혼자 풀리면 {error:'solo'}
DL.FAULTS.register(json) // 런타임에 고장 추가(출제·서버에서 온 것). id 겹치면 덮어씀
```
`tools/judge.mjs`(node CLI): `node tools/judge.mjs run <fault.json> [state.json]` → `{pass, checks, stopCell, why, target}` / `solo <fault.json>` → `{circuit:{passes,...}, code:{...}}` / `validate <fault.json>` → `{ok, errors:[]}`. 공방(D)과 서버(S)가 이걸 부른다. window 없이 돌아야 한다.

**13-1-4 이번 밤의 고장 파일** (B1이 만든다): 옛 3개(`wheel-3-10` `coaster-2` `harmonia-1`, `legacy:true`, level 0, 지금 값 그대로) + 새 3개:
- `wheel-night-light` ★2 light L3 관람차 언덕 — 처음: sensorPin A1, readPin A0(연결 어긋남), cmp `>`(코드 틀림), threshold 300, onAct 켜기, offAct 끄기, ledPin D3, outPin 3, partFlip false. 정답: readPin A0 + sensorPin A0 (또는 둘 다 A1) + cmp `<`. 회로만·코드만으론 못 푼다.
- `coaster-train-signal` ★1 ir L5 정비동 — practice. 처음: when '안 됨'(코드만 틀림). 정답: when '감지됨'. 코드 담당 혼자 풀 수 있다(연습).
- `harmonia-first-note` ★3 sonar L1 중앙 광장 — 처음: partFlip true(회로), dist 5(코드), note 440(코드). scene {dist:7, note:262}. 정답: partFlip false + dist 10(또는 20·40) + note 262.
- 미리 보기용 ★1 변형 둘: `wheel-night-light-easy`(light, 처음 cmp만 `>`), `harmonia-first-note-easy`(sonar, note만 440). practice.

### 13-2 판 (B2) — 블록 코드 손 · 센서 부품 · 개념 카드

**13-2-1 블록 모양** — `f.blocks(s)`가 돌려주는 배열. B2는 이것만 보고 그린다(키트를 몰라도 된다).
```js
[ { kind:'set',  parts:['빛 값', '←', '빛 읽기', {chip:'readPin'}] },
  { kind:'if',   parts:['만약', '빛 값', {chip:'cmp'}, {chip:'threshold'}, '이면'] },
  { kind:'do',   indent:1, parts:[{chip:'onAct'}, {chip:'outPin'}] },
  { kind:'else', parts:['아니면'] },
  { kind:'do',   indent:1, parts:[{chip:'offAct'}, {chip:'outPin'}] } ]
```
- `{chip:key}`: key가 `f.options`에 있으면 누르는 칩(지금 `chip()`과 같은 동작, `data-k="chip:key"`), 없으면 고정 값 글. 글은 `f.chipText(key, s[key])`.
- 엔트리 느낌의 둥근 블록: set 파랑 `#5B8DEF`, if/else 주황 `#F0A04B`, do 초록 `#4FB46B`(토큰 쓰기), 흰 글자, indent는 왼쪽 들여쓰기 + 세로 팔. 모노스페이스 아님(IBM Plex Sans KR 500). 옛 키트(led/buzzer)도 블록으로 그린다(`[핀 모드 (modePin) (mode)]` `[(cmd) (writePin) (level|freq)]`) — 줄 번호 편집기는 지운다.
- 코드 담당만 누른다. 짝 쪽은 흐림 + 자물쇠, 누르면 가리키기(지금 그대로).

**13-2-2 회로 부품** — `f.circuitParts()` → `['board','breadboard','resistor','led','sensor:light']`처럼. 센서 그림 3개를 SVG로 직접: `sensor:light`(조도센서: 둥근 머리 + 다리 2, "빛"), `sensor:ir`(적외선: 검은 네모 눈 2개), `sensor:sonar`(초음파: 둥근 눈 2개). 센서 신호선 `wire-sensor`(파랑)는 `sensorPin` 핀으로 간다(A0·A1 핀을 보드 왼쪽에 추가). 측정기는 센서 다리(`leg:s1`·`leg:s2`)와 A핀에도 댈 수 있고, `measure().text`가 있으면 V 대신 그 글.
**13-2-3 환경 띠** — 판 위 띠에 `f.scene.label`("지금은 밤이에요 · 빛 값 120")을 작은 알약으로. 가상 시험 때 "밤 → 낮" 두 번 도는 느낌은 칸 애니메이션만.
**13-2-4 개념 카드** — `open()` 때 `f.concept.card`가 있고 `DL.state.player.learned`에 `f.concept.id`가 **없으면** 판 위에 카드(그림 `pic` SVG · 제목 · 한 문장 · "수업에서 배우는 날: 레벨 N" · [알겠어요]). 30초 뒤 자동으로 닫힌다. 있으면 띠에 '복습' 표시. 카드를 본 건 `repair:card-seen {conceptId}`로 알린다.
**13-2-5 ★ 깊이** — practice면 [가상 시험]이 혼자 눌린다(짝 준비 불필요). 짝 봇 대본은 키트별로 짧게 하나씩(light: "센서 선이 A1에 꽂혀 있는데 코드는 A0 읽어… 하나로 맞출래?" / ir: 응원만 / sonar: "부저 다리가 거꾸로 같아", "7cm인데 5보다 작아야 울리면 안 울리잖아").

### 13-3 섬 (A) — 회사 지도 이름 · 다음 기계 외관 · 품질

**13-3-1 `js/places.js`** — `DL.PLACES = [{ id, name, area, pos:[x,z], machine?, note }]`. 이름은 `자료/도로랜드-섬-지도-2026-10-19.md` 그대로: 도로랜드 정문 · 포시즌스 가든 · 메인 스트리트 · 분수 광장 · 홀로그램 고목 · 하모니아 · 하모니 파운틴 · 그랜드 스테이지 · 관람차(관람차 언덕) · 스카이 크루즈 · 라이트 레볼루션 · 롤러코스터 · 관리동·정비동 · 사파리 · 운전면허 시험장 · 회전목마 · 미러 레이크 · 등대 · 항구 · 직원 숙소 · 포레스트 캠프 · 팬텀 하우스 · 눈 문양 동굴(이름만, 들어가지 않음). 배치는 지도 설명의 방향(정문 남쪽, 항구 남서, 등대 동쪽 곶, 관람차 = 가장 높은 언덕, 중앙 광장 가운데, 숙소 북동 숲, 팬텀 북쪽 숲, 동굴 북쪽 끝)만 맞춘다. 좌표·3D는 회사 허락 뒤(기획/19 8절) — 우리 도형으로 그린다.
**13-3-2 그릴 것(낮은 폴리, 지금 스타일)**: 관람차를 **언덕 위로**(지형 솟음) · 스카이 크루즈(중앙 광장→언덕 케이블 + 천천히 오가는 곤돌라 1~2) · 등대(빨강·하양, 해 질 녘 빛줄기 회전) · 항구(부두 + 배 1) · 정문 아치 + 메인 스트리트 노점 몇 · 분수 광장 분수 · 미러 레이크(물 + 아치 다리) · 그랜드 스테이지(원형 객석 + LED 월) · 운전면허 시험장(흙길 코스 + 도로 카 1, STOP 표지) · 정비동 상자. 기존 하모니아·전광판·큰 나무(= 홀로그램 고목)·회전목마·사파리는 자리만 옮긴다. 핫스폿·자리·지점 이름(5절)은 **그대로** 유지한다(C·sim이 부른다).
**13-3-3 옆으로 잇기 외관** — `sync()`에서: `coaster.stage>=2`면 레일 따라 LED 흐름(지도 "밤이면 LED가 레일을 따라"), `stage>=3` 열차 2편성 달림. `harmonia.stage>=2` 하모니 파운틴 물줄기, `>=3` 서커스 천막 전구. `machines.safari.stage>=1`이면 사파리 문 열림 + 도로 카가 코스를 돌고, `>=2` 동물 2~3마리. (C가 machines.safari를 둔다. 없으면 잠김으로.) 새 핫스폿 `safari-seat-circuit`·`safari-seat-code`(운전면허 시험장 점검대) + 걷는 지점 `wp-gate`·`wp-lake`·`wp-stage`·`wp-harbor`.
**13-3-4 품질 3건(인계 노트)** — ① 단계 배너 때 카메라가 아이 대신 그 기계를 본다(`stageCinematic`가 끝날 때까지 대상 고정) ② 꽃무더기가 색 공처럼 보이지 않게(작은 꽃잎 thin instance나 납작한 십자 빌보드) ③ 프레임: 헤드리스 `--virtual-time-budget` 기준 draw call을 지금보다 늘리지 않게 thin instance·merge 사용, 첫 3초 안에 fps 측정해 30 아래면 품질 한 단계 내림(이미 있는 자동 낮춤 유지).
**13-3-5 전광판** — `chat:post {from:'sign'}`에 `kind:'news'`가 오면 호박색 대신 **흰색 도트**로 한 번 흐른다(밤사이 소식).

### 13-4 흐름·화면 (C)

**13-4-1 상태 추가**
```js
player.level: 3                 // 자기 표시 레벨(대시보드 카드에서 바꿈)
player.learned: ['light-sensor'] // '이 개념 배웠어요'
player.codex: { 'light-sensor': { count:1, first:'10월 19일', mark:'복습' } }   // 도감
player.authored: []             // 내가 낸 고장 id
machines.safari: { name:'사파리 도로 카', stage:0, progress:0, goal:120 }   // stage 0 = 잠김. wheel.stage===4가 되면 1
faultsToday[i] += { level, conceptId, conceptName, mark:'복습'|'미리 보기'|'친구 출제'|'공방', author }
pool: [ids]                     // 오늘의 고장 후보(출제 포함). DL.FAULTS.today()에 넘긴다
news: ['어젯밤 23명이 전구 9개를 켰어요', …]   // 다음 날 아침 전광판 kind:'news'
flags: { authoring:true, net:true }
```
**13-4-2 오늘의 고장** — 부팅과 '다음 날'마다 `DL.FAULTS.today({level, learned, pool})`로 3개를 뽑아 `faultsToday`를 채운다(복습 1 · 미리 보기 1 · 친구 출제 1 — 없으면 공방). 대시보드 카드와 섬 전광판에 `mark`를 작은 알약으로("복습" 초록 · "미리 보기" 파랑 · "친구 출제" 분홍). 대시보드 카드에 **"내 레벨: 3 · 배운 개념"** 줄 — 누르면 레벨(1~8)과 개념 체크(learned)를 바꾸는 작은 패널. 바꾸면 오늘의 고장을 다시 뽑는다.
**13-4-3 밤사이 소식** — '다음 날'에 `news`를 만든다(가상 친구가 밤새 고친 수 · 내 출제가 풀렸으면 그 줄 · 이번 주 목표까지 남은 수). 섬 첫 진입 때 전광판에 `kind:'news'`로 차례로.
**13-4-4 도감** — 왼쪽 세로 바에 아이콘 + 단축키 **G**. 패널(modal-root): 위에 DIMC 막대 4개(디지털·AI·메이킹·컴퓨팅 — 다시 쓴 횟수 합), 아래 카드 격자(그림 `pic` SVG · 이름 · 레벨 · 한 문장 · 처음 쓴 날 · 다시 쓴 횟수 · 복습/미리 보기). 아직 없는 개념은 회색 빈 칸 "? · 레벨 N에서". `repair:solved`마다 `codex[conceptId]` 갱신. 결과 카드에 "도감에 '조도센서 회로' 카드가 들어왔어요" 한 줄.
**13-4-5 옆으로 잇기** — 관람차가 stage 4가 되면 `machines.safari.stage=1` + 단계 배너 "사파리 도로 카가 열렸어요" + 사파리 고장이 pool에 들어온다(지금은 ir 키트 고장을 `machine:'safari'`로 복제해 `DL.FAULTS.register`). 시연 도구 '일주일 뒤'가 관람차 다음엔 롤러코스터 → 하모니아 → 사파리 순으로 단계를 채운다.
**13-4-6 고장 내기(출제)** — `flags.authoring`일 때만. 결과 카드(★2 이상 통과)에 [이 판으로 고장 내기] → 패널: 정답 상태의 칸 목록(회로 칸 · 코드 칩, 이름은 `f.chipText`) 중 **하나** 고르고 값 고르기 → 단서 7개 중 하나 + 자유 글(채팅 가림 규칙 적용, 11절 금지어 막기) → [내일 전광판에 내기]. `DL.FAULTS.fromAuthor`가 `{error:'solo'}`면 안내 "한쪽만 망가뜨리면 혼자 풀려요. 다른 쪽도 하나 골라요"(두 번째 칸 고르기 허용). 접수 → `register` + `pool`에 추가 + `player.authored` + 토스트. '다음 날'에 그 고장이 `mark:'친구 출제'`로 뜨고, sim의 하준·서윤이 70초쯤 뒤 푼다 → 전광판 "하준·서윤이 지안이 낸 고장을 풀었어요" + 기여도 +10 + news.
**13-4-7 서버 연결** — `DL.Net`이 있고 `flags.net`이면 부팅 때 `DL.Net.connect()`. `net:status {connected:true, online}`이면 `online`을 서버 값으로, 짝은 서버가 준 사람(`match:found`)으로, sim의 짝 봇은 쓰지 않는다(걷는 친구들은 그대로). 연결이 없으면 지금 그대로(가상 친구). HUD 참가자 알약 옆에 작은 점(초록 = 서버, 회색 = 혼자 연습).
**13-4-8 시연 도구** — '다음 날' 버튼이 13-4-2·3·6을 다 돌린다. 새 버튼 '출제 하나 넣기'(지안이 낸 고장을 자동으로 하나 만들어 내일 풀리게 — 시연용).

### 13-5 서버·통신 (S) — 기획/20 2-1·2-2 그대로

- `프로토타입/server/`: `package.json`(express 5 · socket.io 4, 그 밖 없음), `index.mjs`, `rooms.mjs`(채널·판·잠금·버전), `match.mjs`(대기열 30초 → 이어 하기), `store.mjs`(메모리 + `server/data/state.json` 파일 저장, 1초 디바운스), `judge.mjs`(`../js/faults.data.js` + `../js/faults.js`를 require해서 같은 판정), `test/three-clients.mjs`(소켓 손님 3개: 둘이 고쳐 전구 → 셋째가 1초 안에 받는지), `test/load.mjs`(손님 30개), `.gitignore`(node_modules · data/). `node server/index.mjs` → http://127.0.0.1:8750 에서 `../` 정적 파일(index.html)을 내준다. 포트 8750.
- 이벤트는 기획/20 2-2 표 그대로 + `channel:state`(들어올 때 전체 상태) + `fault:author`(출제 접수, judge로 solo 검사) + `net:ping`. 화면은 의도만 보내고 서버가 손을 확인한다(회로 손이 코드 칸을 바꾸면 거절 `board:reject {reason:'not-your-hand'}`).
- 매칭: `match:find {faultId, learned:[…]}` → 같은 고장 대기열. 배운 아이 + 안 배운 아이를 먼저 묶는다. 30초 안에 없으면 `match:handoff {boardId}`(이어 하기: 내 쪽만 고쳐 저장, 다음 아이가 이어받으면 둘 다 기록).
- 안전: 채팅·단서는 서버에서 전화번호(`01\d-?\d{3,4}-?\d{4}`)·@아이디·URL을 `****`로 가린다. 신고 `report {targetId, reason}`은 파일에 적는다.
- `js/net.js`: `DL.Net = { connect(url?), connected, send(evt, payload), on(evt, fn) }`. socket.io 클라이언트는 서버가 내주는 `/socket.io/socket.io.js`를 **연결 시도 때만** 동적으로 `<script>`로 넣는다(없으면 2초 뒤 포기 → `net:status {connected:false}`). file://로 열면 시도도 하지 않는다. 서버 이벤트를 `DL.emit('net:'+evt, payload)`로 그대로 올리고, C가 그걸 듣는다.
- 끝: `node server/test/three-clients.mjs` 통과(전구 알림 1초 안), `load.mjs` 30명에서도 1초 안, 서버 껐다 켜도 state.json에서 복원.

### 13-6 운영자·공방·문서 (D)

- `pages.js` 운영자 화면: 고장 목록에 **레벨 · 개념 · 출처(회사/AI/아이)** 열, 새 메뉴 **'아이가 낸 고장'**(`DL.state.pool` 중 author.kind==='kid' — 단서·검사 결과·[올리기]/[내리기]), 'AI로 고장 만들기'의 기계 고르기에 사파리·홀로그램 고목·그랜드 스테이지 추가(초안 예시는 light/ir/sonar 키트로). 멘토 답 페이지에 "회사 10/19 답에 답하기" 절(숙제 4개 ↔ 어디서 보나 [직접 보기]).
- `고장공방/`: `schema.py`를 v2(13-1)로 — 키트 5개, camelCase 칸, `level`·`concept`·`scene`·`answers`·`author`. v1 파일은 읽어서 v2로 올린다. **판정은 파이썬 sim 대신 `node 프로토타입/tools/judge.mjs`를 subprocess로 부른다**(판정 코드 하나 — 기획/20 2-1). 템플릿 변형기에 light·ir·sonar 틀. `examples/`를 v2로. 시험은 `python3 -m unittest discover 고장공방/tests` 통과(node 없으면 그 시험만 skip).
- `기획/22-ER-다이어그램.md`: 기획/20 5절 + 17 10절 + 이번(LEVEL·CONCEPT·STUDENT_CONCEPT·MATCH_TICKET·HANDOFF·AUTHORED_FAULT·PLACE·MACHINE) 한 장 mermaid + 표(테이블 · 키 · 왜). DB 수업 중간발표 최소 산출물.
- `README.md`: 여는 법에 서버 모드(`node server/index.mjs` → 8750) · 시연 순서에 도감(G)·출제·다음 날 추가. `tools/build.mjs`에 places.js·faults.data.js·net.js 포함.

### 13-7 끝난 기준 (각자)

B1 `node tests/faults.test.js` 전부 통과(옛 47 + 새 키트 3 × (처음 실패 · 정답 통과 · 혼자 못 풂/연습은 됨) + today() 규칙 + fromAuthor solo 거절) · `node tools/judge.mjs` 3명령. B2 헤드리스로 세 고장 판이 열리고 블록·센서·카드가 보임(스크린샷). A 헤드리스 섬 스크린샷 3장(정문 쪽·언덕·호수)에서 깨짐 없음, 핫스폿 이름 변화 0. C 부팅→대시보드(mark·레벨 줄)→섬→도감 G→결과 카드 [고장 내기]→다음 날에 뜸, 콘솔 에러 0. S 13-5 끝. D 공방 시험 통과 + 운영자 화면 스크린샷. 모두: **`git add`·커밋은 자기 가지에서, 메시지 한국어, 푸시는 하지 않는다.**
