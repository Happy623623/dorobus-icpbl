# 완성본 프로토타입 — 만드는 사람용 계약서 (SPEC)

> 기획 근거: `기획/17-완성본-멘토-답에-답하기.md` (무엇을·왜). 세계관 근거: `자료/웹툰-브리프-2026-10-19.md`.
> 이 문서는 **어떻게**: 파일 나눔, 전역 계약(이벤트·상태·API), 화면별 명세, 디자인 토큰. 4명이 동시에 만든다 — **자기 파일만 고치고, 남의 파일은 이 계약대로 있다고 믿고 부른다.**

## 0. 목표 한 줄
멘토가 이 파일 하나를 열어 **10분 안에** "어디에 들어가고(마이룸), 미니게임으로 어떤 스킬을 얻고, 그 스킬로 섬의 모두와 이달의 월드 보스를 어떻게 토벌하고, 무엇이 남는지, 운영자는 무엇을 바꿀 수 있는지"를 **직접 해 보고** 납득하게 만든다. 품질 기준은 "완성작품": 1280×720 노트북 크롬에서 끊김 없이 돌고, 화면이 예쁘고, 막히는 곳·깨진 곳·빈 곳이 없다.

## 1. 기술
- 브라우저 하나, 빌드 없이 `index.html` 더블클릭(file://)으로 열린다 → **ES 모듈 금지, 클래식 `<script src>`만.** 모든 코드는 전역 `window.DL` 아래에 붙인다.
- 3D: **Babylon.js 9.29.0** UMD — `https://cdn.jsdelivr.net/npm/babylonjs@9.29.0/babylon.js` (전역 `BABYLON`). GUI·머티리얼 라이브러리는 쓰지 않는다(GlowLayer, DefaultRenderingPipeline, ShadowGenerator, DynamicTexture, ParticleSystem, thin instances는 코어에 있다). **12/4 바뀜(기획/28)**: CC0 모델(GLB)을 읽는 로더는 `babylonjs-loaders` 같은 판(9.29.0)을 쓴다. **12/5 F**: 인터넷이 없는 발표장 대비 — CDN 태그 바로 뒤에 `vendor/`(같은 9.29.0 사본: `babylon.js` 8.6MB · `babylon.glTF2FileLoader.min.js` 0.4MB)를 읽는 대체 태그(`window.BABYLON || document.write(...)`). 글꼴은 웹 글꼴이 안 오면 시스템 한글 글꼴(Apple SD Gothic Neo · Malgun Gothic)로. 모델 묶음 `cc0-models.js` 는 `<script>` 로 처음부터 읽지 않는다 — http 면 glb 를 바로, file:// 면 처음 모델이 필요할 때 `js/models.js` 가 붙인다. 자동 품질(느리면 내리고 빨라지면 되돌림)은 `js/gfx.js` `autoQuality` 하나를 섬 · 토벌 · 코스터가 같이 쓴다(`?quality=fixed` 로 끔).
- 글꼴(Google Fonts 하나의 link): `Do Hyeon`(표시용), `IBM Plex Sans KR` 400·500·700(화면 글자), `IBM Plex Mono` 500(코드만).
- **12/4 바뀜(기획/28 · 영균 "CC0 팩 OK")**: GLB 모델 · 소리 파일을 쓴다(`assets/cc0/` — 팔지 않는 시연, 출처는 그 폴더에). file:// 로는 GLB 를 못 읽으니 **시연은 로컬 서버(`server/`)로 연다**. 파일이 없거나 못 읽으면 지금처럼 코드로 만든 모양 · WebAudio 합성음으로 돌아간다(사용자 클릭 뒤에만).
- 소리(기획/28 C): CC0 효과음 · 배경음(`assets/cc0/audio/`)을 `js/sound.js`(`DL.Sound`)가 읽는다 — http 로 열 때만(file:// 이면 읽지 않고 합성음). 첫 클릭 · 키 뒤에만 소리, M = 끄기(앱 index.html 은 M 이 지도라 비켜 줌). 효과음 파일은 첫 화면이 다 그려지고 손이 빌 때(또는 첫 클릭) 받는다(12/5 F).
- 기준 화면 1280×720. 폭 700px 아래에선 줄여 보이되 깨지지 않게(채팅 접기, 판 세로 쌓기). 가로 스크롤 금지.
- `prefers-reduced-motion`이면 카메라 비행·큰 애니메이션을 짧게 자르거나 바로 넘긴다(`DL.reducedMotion`).
- localStorage는 쓰지 않아도 된다. 쓰면 반드시 try/catch.
- 콘솔 에러 0개가 완료 조건.

## 2. 파일과 주인

| 파일 | 주인 | 내용 |
|---|---|---|
| `index.html` | C | 뼈대 DOM, 글꼴·바빌론·스크립트 로드 순서 |
| `css/base.css` | C | 토큰·글자·공통 부품·대시보드·HUD·채팅·패널(창 열림 움직임 포함)·시연 도구 |
| `js/core.js` | C | `DL` 이름공간, 이벤트 버스, 상태, 유틸, 도트 전광판 그리기(`DL.Dot`), 하모니아 밝기(= 이달 보스를 깎은 만큼) |
| `js/data.js` | C | 글·숫자 내용: 가상 친구 이름, 처음 상태, 토벌 보상(`raid`) · 이번 달 보스(`raid.boss`), 안전(`safety`), 전광판 문구, 감정표현 |
| `js/ops.js` | C | **운영 숫자 한 곳 `DL.Ops`**(12/4 E단계): 이번 달 보스 · 보상표 · 스킬 숫자 · 안전을 읽고 쓰는 유일한 곳. 아래 9절 |
| `js/island-data.js` | (만들어짐) | 섬 배치 `DL.ISLAND` — `faults/places.json` 을 `tools/pack-faults.mjs` 가 묶음. 손으로 고치지 않는다 |
| `js/island.js` | A | 섬 배치(자리 표) · 섬 접속점 `HOST`(3D 섬 밖 화면 코드가 3D 섬에 부탁하는 것, `tools/check-host.mjs` 가 지킴) |
| `js/ui.js` | C | 화면 전환, 시작·대시보드·마이룸·섬 HUD, 채팅(신고 · 가림), 패널(R·T·I·우편함·이번 달 토벌·메뉴·도움말), 알림, 시연 도구 |
| `js/main.js` | C | 부팅과 흐름 연결(이벤트를 받아 World·RaidFlow·Pages·UI를 부름) · 3D 를 롤 조작(`controls:'moba'`) · 쿼터뷰로 연다 · 과몰입 안내 |
| `js/net.js` | C | 서버 붙기(hello · 토큰 = 새로고침 이어 하기) · 채널 · 접속 수 · 채팅 · 신고. 토벌 파티는 `raid-net.js` 가 이 연결을 같이 쓴다 |
| `js/raid-flow.js` · `css/raid-flow.css` | C | **섬 = 토벌 흐름**(12/4 demo-flow.js 를 앱으로): 섬 HUD(내 판 · 보스 판 · 스킬 칸 · 작은 지도 · 안내), 점검대 → 미니게임 → 스킬, 보스 포털 → 파티 → 토벌 → 결과, 한 달 뒤, 발표 모드(`?present=1` 단계 막대 · N). 아래 8-4 |
| `js/island-raid.js` | C | 섬 층(12/4 demo-island.js 를 앱 모듈로): 같은 조작 · 스킬 그림 · 작은 이상 현상 · 봇 · 나무 터널 보스 구역 · 전광판 문구 · 마이룸 조작(`roomControls`) |
| `js/skills.js` · `skill-fx.js` · `moba-controls.js` · `minimap.js` · `skillbook.js` · `coaster-run.js` · `coaster-3d.js` · `raid-core.js` · `raid-3d.js` · `raid-net.js` | 토벌 | 기획/27 3절 계약 그대로(섬 · 토벌이 같이 쓴다) |
| `js/world.js` · `island-dress.js` · `models.js` · `gfx.js` · `sound.js` | A | 3D 전부: 마이룸 방, 가상의 섬, 아바타·이름표·말풍선, 놀이기구, CC0 모델 · 그림 · 소리 |
| `js/pages.js` · `css/pages.css` | D | 최종 흐름 · 멘토 질문별 답 페이지, 운영자 화면(토벌 운영 여섯 칸) |
| `tools/judge.mjs` · `tools/judge/faults.js` · `kits.js` · `faults/*.json` | (고장공방) | 옛 아두이노 고장 판정 엔진과 자료. 앱은 안 쓰고, 고장공방(AI+X 기말, `고장공방/`)이 부른다 — 지우지 않는다 |
| `tools/build.mjs` | D | 한 파일로 묶기(아래 9절) |
| `README.md` | D | 여는 법·시연 순서·파일 지도 |

스크립트 로드 순서(index.html): babylon → gfx → loaders → cc0-models → models → island-dress → core → sound → skills → data → island-data → ops → island → world → (토벌 모듈) → ui → pages → net → raid-net → island-raid → raid-flow → main. 각 파일은 `(function(){ ... })();`로 감싸고 `DL.X = ...`로만 내보낸다. **다른 파일의 함수는 실행 시점(이벤트·부팅 뒤)에 부른다**(로드 시점에 부르지 않는다).
12/4 E단계(기획/29)에 옛 점검대 내용(협동 판 `coop-*` · 아두이노 판 `repair` · `kitboard` · 가상 친구 `sim` · 능력치 · 힌트 등급 `flow` · 그 CSS · `coop.html` · 한 파일본 `dist/`)을 지웠다.

## 3. DOM 뼈대 (C가 index.html에 만든다, 다른 사람은 id로 찾는다)

```html
<div id="app">
  <canvas id="world-canvas"></canvas>          <!-- A가 엔진을 붙임. 화면 꽉 채움 -->
  <div id="world-overlay"></div>               <!-- A: 이름표·말풍선·[도와줘]·전구 툴팁 (pointer-events: none, 자식만 auto) -->
  <div id="hud"></div>                         <!-- C: 마이룸·섬 HUD, 채팅 -->
  <div id="raid-root"></div>                   <!-- C: 섬의 토벌 HUD · 덮개(미니게임 · 파티 · 토벌 · 결과) — raid-flow.js (z 25) -->
  <div id="screen-root"></div>                 <!-- C: 시작·대시보드·결과·시즌 같은 전체 화면 -->
  <div id="page-root" hidden></div>            <!-- D: 멘토 답·운영자 화면 -->
  <div id="modal-root"></div>                  <!-- C: R·T·I·우편함·이번 달 토벌 패널, 사진 카드 등 -->
  <div id="present-root"></div>                <!-- C: 발표 모드 단계 막대(?present=1) (z 66) -->
  <div id="toast-root"></div>                  <!-- C: 알림 -->
  <div id="demo-root"></div>                   <!-- C: 시연 도구 -->
</div>
```
z 순서: canvas 0 < world-overlay 10 < hud 20 < raid-root 25 < screen-root 40 < page-root 50 < modal-root 60 < present-root 66 < toast-root 70 < demo-root 80.

**채팅 자리**: 섬·마이룸에서 채팅은 왼쪽 아래 고정 폭 340px(`--chat-w`) — 큰 채팅 하나(10/5 결정).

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

### 4-1 상태 모양 (`DL.state`, 처음 값 = `DL.data.initialState()`)
```js
{
  screen: 'title',            // title | dashboard | room | island | page
  player: { id:'me', name:'지안', color:'#7CC79A', cells:1000, level:7, exp:0.62, titles:[], inventory:[], playSec:0,
            skills:{ dash:{level,xp}, bubble, whirl, tide }, loadout:{ KeyQ, KeyW, KeyE, KeyR }, raidTasks:{},
            raid:{ myMonth, runs, last, applied, monthDone }, mail:[...], tag },
  worldBoss: { month:'12월', boss:'롤롤이', hpMax, hpLeft, days, start, end, done, scale },   // 값의 원본 = DL.data.raid.boss (운영자 화면)
  online: 23, channel: '가상의 섬 3채널'
}
```
- 옛 칸(machines · faultsToday · bulbNames · bulbGrades · season · stats · shards · records …)은 12/4 E단계에 지웠다. world.js 는 없으면 기본값으로 그린다.
- 하모니아 밝기는 따로 저장하지 않는다: `DL.harmoniaLevel()` = 0.5 × (이달 보스를 섬 전체가 깎은 비율), 토벌 완료면 0.5.

### 4-2 이벤트 이름 (이것만 쓴다)
| 이벤트 | 누가 보냄 | payload |
|---|---|---|
| `state` | core | `{path, value}` |
| `nav` | 누구나 | `{to:'title'|'dashboard'|'room'|'island'|'answers'|'operator', focus?:'wheel'|'coaster'|'harmonia'|'sign'|'safari', section?:string}` |
| `world:ready` | A | — |
| `world:hotspot` | A | `{id, label, near:boolean, enabled:boolean}` 플레이어가 다가가거나 멀어질 때 |
| `world:use` | A | `{id}` E 키·클릭으로 쓰기 |
| `chat:post` | 누구나 | `{from:'민서'|'me'|'system'|'sign', text, kind?:'chat'|'system'|'emote', fromId?, id?}` → C가 채팅에 그린다 |
| `chat:send` | C | `{text}` 아이가 채팅에 친 글(C가 자기 말풍선을 그린 뒤 보냄) |
| `ops` | ops.js | `{part:'boss'|'rewards'|'skills'|'safety'}` 운영자 화면이 숫자를 바꿈 → 섬 보스 판 · 3D 전광판 · 스킬 칸 다시 그림(보스면 `state` `{path:'worldBoss'}` 도) |
| `demo` | C | `{kind:'month'|'reset'}` |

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

## 7. 점검대 (12/4 E단계: 옛 함께 고치기 판을 지움)

섬의 점검대는 **코스터 미니게임**(롤러코스터, `coaster-run.js` · `coaster-3d.js`)과 **월드 보스 토벌**(나무 터널, `raid-core.js` · `raid-3d.js`)로 바뀌었다(영균 12/4). 옛 함께 고치기 판(아두이노 회로 · 코드 · 측정기 · 확인 신호 · 가상 시험 · 짝 봇)과 협동 판 넷은 지웠다 — 근거 · 목록은 `기획/29-옛-내용-걷어내기.md`.
판정 엔진(`tools/judge/faults.js` · `kits.js`)과 고장 자료(`faults/*.json`)는 고장공방(AI+X 기말)이 `tools/judge.mjs` 로 부르므로 남긴다. 앱은 읽지 않는다.

## 8. 화면 흐름과 HUD (C)

### 8-1 시작 (`screen:'title'`, World.show('title') 위)
- 큰 이름 "도로랜드 가상의 섬"(Do Hyeon), 그 아래 원문 문장 "당신만의 특별한 모험이 시작됩니다." 작게(출처 표시는 멘토 답 페이지에서).
- 버튼: **직접 해 보기**(→ dashboard) · 멘토님 질문별 답(→ answers) · 최종 흐름(→ answers flow) · 운영자 화면(→ operator).
- 아래 한 줄: "가상 친구 6명은 컴퓨터가 움직여요 · 숫자는 예시예요 · 오른쪽 아래 시연 도구로 시간을 넘길 수 있어요".

### 8-2 도로버스 대시보드
- `자료/화면/02-대시보드.jpeg`를 그대로 따른다: 흰 상단(DOROBUS 로고 = 파란 글자, 셀 1,000 알약·Lv.1·우편함·프로필 "지안"), 탭(대시보드·내 수업·공작소·실제 계정 전환·미니게임), 노랑→연두→하늘 그라데이션 인사 카드 "안녕하세요, 지안님", 수강 1개·과제 0개.
- **새로 얹는 카드 하나**(“월드 보스” 표시): 이번 달 월드 보스 이름 · 도트 전광판 · 섬 전체 HP 막대 · 딜 순위 1~3위, 오른쪽에 남은 날 · 이달 내 순위 · 내 토벌 판 수 · 지금 섬에 N명, **이번 달 토벌 보기** · **마이룸에서 들어가기**. 값은 `state.worldBoss`(운영자 화면이 바꾸면 바로).
- 아래 '이번 주 학습 현황' 같은 기존 칸은 흐리게 자리만.

### 8-3 마이룸 HUD (World.show('room'))
- 도로버스 마이룸 그대로: 왼쪽 흰 세로 바(프로필 · 집 · 메뉴 · **우편함(새 편지 수)** · 채팅 · 도움말 · 소리 · 나가기), 오른쪽 위 참가자 알약, 왼쪽 아래 채팅, 가운데 아래 안내 "우클릭으로 걸어요 · 파란 포털로 가면 도로랜드 섬이에요".
- **조작 = 롤 방식(영균 12/4 "앱 전체")**: 우클릭 = 그 자리로 걷기 · 포털 · 창문 · 선반을 우클릭하면 걸어가 쓴다 · D 구르기 · E 가까운 곳 · 마우스 가두기. WASD · 왼쪽 클릭 걷기는 없다(`IslandRaid.roomControls`).
- 단축키: I 인벤토리 · T 칭호북 · R 랭킹. 패널은 modal-root.

### 8-4 섬 = 토벌 흐름 (raid-flow.js · island-raid.js — 기획/27 대본, 기획/28 A)
- 섬은 쿼터뷰 · 롤 조작(우클릭 이동 · 우클릭 공격 · Q W E R 겨누고 클릭 · D 구르기 · Space 카메라 나에게 · Y 고정 · 가장자리 밀기 · 마우스 가두기). 스킬은 섬에서도 쓴다(작은 이상 현상 · 보여 주기, 남에게 피해 없음).
- HUD(게임 결로 하나): 왼쪽 위 **내 판**(도로버스 아바타 · Lv · 체력 · 경험치) · 그 아래 **안내** · 오른쪽 위 **보스 판**(이달 월드 보스 HP · 남은 날 · 내 순위, 누르면 이번 달 토벌) · 그 아래 **메뉴 줄**(마이룸 · 메뉴 · 우편함 · 도움말 · 소리 — 앱 왼쪽 바를 섬에서는 줄로) · 아래 가운데 **스킬 칸**(물총 + Q W E R = 도감에서 고른 것 + 책 단추 K) · 오른쪽 아래 **작은 지도** · 왼쪽 아래 **채팅**(봇 말도 가끔 들어온다). 옛 관람차 미터 · 능력치 칩 · 고장 띠 · 길잡이는 섬에 없다.
- 점검대: **롤러코스터 점검대 = 미니게임(Coaster3D, 짝 민서 봇)** → 과제 → 스킬 해금(물 계열) · 스킬 경험치 크게(이펙트 Lv1 · 5 · 10). 다시 해도 경험치. 관람차 · 하모니아 점검대 = "곧 열려요 — ○○ 미니게임 · ○○ 계열 스킬 (도감에서 보기)". 옛 협동 판 · 아두이노 판으로 가지 않는다.
- 전광판 · 광장 인포메이션 · 보스 판 = **이번 달 토벌 패널**('raid'): 섬 전체 HP · 남은 날 · 딜 순위 · 순위 보상.
- 롤러코스터 동쪽 끝 **나무 터널 보스 포털**(섬 지도 32행) → 파티 찾기(4명, 기본 봇 — `DL.RaidNet.lobby(slots, { me, bots, boss, onParty(list), onReady(list) })` 가 있으면 진짜 사람 판을 거기 붙인다, D단계) → **토벌**(`DL.Raid.mount`, 섬에서 고른 단축키 그대로) → **결과**.
- 결과 → 앱 그릇: 셀 +60(`data.raid.cellsPerRaid`) · **우편함** 보상 상자(받기 → 인벤토리) · 사람 경험치(레벨 업 = 스킬 체급 · 체력) · 이달 내 딜(랭킹 R) · 섬 전체 HP(보스 판 · 3D 전광판 · 대시보드) · 칭호북 T(첫 토벌 · 물살 타는 아이 · 단골 토벌대 · 순위 칭호).
- 한 달 뒤(발표 모드 · 시연 도구): 토벌 완료 → 딜 순위 보상 편지(우편함) · 순위 칭호 → 다음 달 예고 → 한 바퀴 정리.

### 8-5 흐름 (main)
- 대시보드(이번 달 토벌 카드) → room → `room-portal` → island(첫 진입 때 전광판 환영 한 줄) → `RaidFlow.enter()`. 섬을 떠나면 `RaidFlow.leave()`(덮개 · 미니게임 · 토벌 정리).
- 섬의 `world:use` 는 섬 층(island-raid.js)이 받는다. main 은 마이룸 장소(포털 · 창문 · 선반)만.
- 과몰입 안내: 마이룸 · 섬에서 화면이 보이는 동안 `player.playSec` 를 세고, `DL.data.safety.nudgeMin` 분마다 쉬어 가기 알림(막지는 않는다). `DL.Main.tickPlay(초)` = 시험용.
- 바로 가는 주소: `?screen=title|dashboard|room|island|answers|operator&section=…` · `&panel=` · `&demo=month` · `&tools=open` · `&present=1`.

### 8-6 발표 모드 (`index.html?present=1`, demo.html 도 여기로 넘긴다)
- 위 가운데 단계 막대 1~8 + "다음 ▶" · N = 다음 · 건너뛰기. 1 마이룸(시작 → 대시보드 → 마이룸 → 섬, 진짜 앱 화면) · 2 섬 · 3 미니게임 → 새 스킬 · 4 써 보기 · 5 파티 · 6 토벌 · 7 결과 · 8 한 달 뒤. 단계 번호를 누르면 그 단계로.
- 크롬 시험용 `DL.appDebug` = { hub · model() · step() · phase() · done() · next · go(n) · raid() · rank() · minimap() · loadout() · resetCooldowns() }.

### 8-7 시연 도구 (demo-root, 오른쪽 아래, "시연 도구")
- 한 달 뒤(토벌 완료 · 순위 보상 · 예고) · 처음부터(상태 초기화 + 시작 화면) · 발표 모드 링크. 섬 · 발표 모드에서는 숨긴다(지도 자리 · 단계 막대가 대신).

### 8-8 상태 (DL.state — 저장은 앱 상태 하나, 따로 두지 않는다)
- `player.level`(사람 Lv, 처음 7) · `exp`(0~1) · `skills{ dash · bubble · whirl · tide: { level, xp } }` · `loadout{ KeyQ.. }` · `raidTasks` · `raid{ myMonth, runs, last, applied, monthDone }` · `mail[{ id, from, title, body, items, cells, read, claimed, at }]` · `titles`(토벌 칭호 id) · `tag`(섬 이름표 '지안 Lv7').
- `worldBoss{ month, boss, hpMax, hpLeft, days, done, scale }` — 섬 전체가 같이 깎는 HP(서버 없이 꾸민 숫자).
- 옛 결과 카드 · 단계 배너 · 시즌 화면 · 가상 친구(sim)는 12/4 E단계에 지웠다.

## 9. 멘토 답·운영자 페이지 (D)

- `DL.Pages.open('answers'|'operator', {section})`, `DL.Pages.close()`. `nav` 이벤트로 열린다(main이 부름).
- **최종 흐름 · 멘토님 질문별 답**: 밝은 종이 페이지, 합니다체. 맨 위 최종 흐름(① 한 바퀴 ② 재화 흐름 ③ 성장 셋 ④ 이달의 월드 보스 ⑤ 받은 말 → 바꾼 것 ⑥ 수업과 분리), 그 아래 10/19 · 10/12 질문별 답을 지금 구조(섬 → 미니게임 → 스킬 → 파티 토벌)로. 숫자(셀 · 보상 · 경험치 · 보스 HP)는 `DL.data.raid` · `DL.Skills` · `state.worldBoss` 에서 읽는다.
- **운영자 화면 — 토벌 운영**(12/4 E단계, 평가 기준 '운영자가 문제 · 보상 · 아이템을 추가 · 수정 · 안전 · 과몰입'): 왼쪽 메뉴 여섯 칸. 숫자는 **`DL.Ops`(ops.js) 한 곳으로만** 읽고 쓴다.
  - 이번 달 월드 보스: 이름 · 달 · 섬 전체 HP · 남은 HP · 시작 · 끝 · 남은 날 → `DL.data.raid.boss` + `state.worldBoss`. 미리 보기 = 섬 전광판 문구 · HP 막대 · 하루에 깎을 HP.
  - 보상표: 판마다 셀 · 보상 상자 물건 · 순위 칸(몇 위까지 · 물건) · 토벌 완료 셀 · 칭호 이름 · 목표 → `DL.data.raid`.
  - 스킬 숫자: 스킬마다 체급 1 피해(`power × attack(1)`) · 쿨타임 · 사거리(물총 사거리는 고정), 미니게임 · 쓰기 경험치 → `DL.Skills`. 스킬 레벨(단계)은 모양만이라 단계마다 같은 숫자.
  - 보스 퀴즈(기획/31): 문제 은행 — 문제마다 분야(DIMC 넷 · 세계관) · 문제 글(40자) · 보기(O · X 둘 또는 넷, 10자) · 정답 칸. 더하기 · 지우기는 화면의 고칠 목록에서, 저장 = `DL.Ops.setQuiz(목록)` → `DL.data.raid.quiz`(토벌이 판마다 seed 로 O · X 하나 · 보기 넷 하나를 고른다). 미리 보기 = 토벌 화면의 문제 카드 + 바닥 칸.
  - 안전: 늘 켜짐 셋(파티 말 = 정해진 말만 · 섬 채팅 가림 · 신고 = 바로 가림), 쉬어 가기 안내 분, 보호자 · 선생님이 보는 것 → `DL.data.safety`.
  - 통계: 참여 · 토벌 판 수 · 평균 딜 · 다시 온 아이(예시) + 이 기기의 지금 숫자.
  - **바로 반영 계약**: `DL.Ops.setX(값)` → 검사(하나라도 틀리면 아무것도 안 바꿈, `{ok, errors}`) → 쓰기 → `state`(보스) · `ops` 이벤트 → 대시보드(ui.js 다시 그림) · 섬 보스 판 · 3D 전광판 · 스킬 칸(raid-flow.js). 토벌 · 결과 · 우편함 · 칭호북은 쓸 때마다 위 값을 읽는다. 새로고침하면 처음 값(시연 — 실제 서비스는 서버 운영 표). 시험: `tests/ops.test.js` · `tests/e2e/operator.e2e.mjs`.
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
