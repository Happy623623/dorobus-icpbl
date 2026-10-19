/* 자동 생성 — tools/pack-faults.mjs 가 faults/*.json 에서 만든다. 손으로 고치지 않는다.
   고장 6개 · 개념 표 레벨 8개 */
(function () {
  var root = typeof window !== 'undefined' ? window : globalThis;
  var DL = root.DL = root.DL || {};
  DL.FAULT_DATA = [
   {
    "order": 1,
    "id": "wheel-3-10",
    "kit": "mood",
    "machine": "wheel",
    "machineName": "관람차",
    "title": "관람차 3번 줄 곤돌라 조명",
    "star": 2,
    "line": 3,
    "bulb": 10,
    "level": 3,
    "conceptId": "light-sensor",
    "concept": "조도센서 회로",
    "concepts": [
     "조도센서",
     "만약 ~라면",
     "LED 방향"
    ],
    "card": {
     "title": "조도센서",
     "kitName": "스마트 무드등 (L3)",
     "lines": [
      "빛이 많으면 값이 커지고, 어두우면 작아져요 (0~100).",
      "그래서 '빛 값이 기준보다 작으면 켜기'가 어두워지면 켜지는 무드등이에요."
     ]
    },
    "cause": "바닷바람에 곤돌라 조명 선이 헐거워져, 다시 꽂다가 잘못 연결된 곳이 생겼어요.",
    "light": "#FFC24B",
    "lightDeep": "#E39B12",
    "initial": {
     "sensePin": "A0",
     "ledPin": "D5",
     "ledFlip": true,
     "sensorFace": "sky",
     "readPin": "A0",
     "op": ">",
     "limit": 90,
     "outPin": "D5"
    },
    "options": {
     "sensePin": [
      "A0",
      "A1"
     ],
     "ledPin": [
      "D3",
      "D5",
      "D6"
     ],
     "ledFlip": [
      false,
      true
     ],
     "sensorFace": [
      "sky",
      "led"
     ],
     "readPin": [
      "A0",
      "A1"
     ],
     "op": [
      "<",
      ">"
     ],
     "limit": [
      20,
      50,
      90
     ],
     "outPin": [
      "D3",
      "D5",
      "D6"
     ]
    },
    "solutions": [
     {
      "id": "fix",
      "label": "조건 < 50 + LED 바로",
      "set": {
       "op": "<",
       "limit": 50,
       "ledFlip": false
      }
     }
    ]
   },
   {
    "order": 2,
    "id": "coaster-2",
    "kit": "ir",
    "machine": "coaster",
    "machineName": "롤러코스터",
    "title": "롤러코스터 2번 신호등",
    "star": 1,
    "signal": 2,
    "practice": true,
    "level": 5,
    "conceptId": "ir-sensor",
    "concept": "적외선 센서 · 조건문",
    "concepts": [
     "적외선 센서"
    ],
    "card": {
     "title": "적외선 센서",
     "kitName": "IR 자동차 (L5)",
     "lines": [
      "보이지 않는 빛을 쏘고, 앞에 물건이 있으면 튕겨 온 빛을 받아요.",
      "그래서 레일을 보고 있어야 열차가 지나가는 걸 알아요."
     ]
    },
    "cause": "레일 옆 신호등 센서가 바닷바람에 흔들려 돌아갔어요.",
    "light": "#5FD38A",
    "lightDeep": "#2E9E5B",
    "initial": {
     "irAim": "sky",
     "irPin": "D2",
     "readPin": "D2",
     "thenColor": "red"
    },
    "options": {
     "irAim": [
      "rail",
      "sky"
     ],
     "irPin": [
      "D2",
      "D4"
     ],
     "readPin": [
      "D2",
      "D4"
     ],
     "thenColor": [
      "red",
      "green"
     ]
    },
    "solutions": [
     {
      "id": "aim",
      "label": "센서를 레일 쪽으로",
      "set": {
       "irAim": "rail"
      }
     }
    ]
   },
   {
    "order": 3,
    "id": "harmonia-1",
    "kit": "sonar",
    "machine": "harmonia",
    "machineName": "하모니아",
    "title": "하모니아 첫 소절",
    "star": 3,
    "level": 1,
    "conceptId": "ultrasonic",
    "concept": "초음파 센서",
    "concepts": [
     "초음파 센서",
     "만약 · 아니면 만약",
     "부저 방향"
    ],
    "card": {
     "title": "초음파 센서",
     "kitName": "초음파 피아노 (L1)",
     "lines": [
      "Trig가 소리를 쏘고 Echo가 돌아온 소리를 받아, 걸린 시간으로 거리를 재요.",
      "손이 가까우면 낮은 음, 멀면 높은 음 — 구간을 숫자로 나눠요."
     ]
    },
    "cause": "하모니아 건반 센서를 닦다가 선을 다시 꽂으면서 잘못 연결된 곳이 생겼어요.",
    "light": "#5FD0FF",
    "score": {
     "notes": [
      "도",
      "미",
      "솔"
     ],
     "title": "하모니아 첫 소절"
    },
    "initial": {
     "sonarSwap": true,
     "buzzPin": "D5",
     "buzzFlip": true,
     "cutA": 20,
     "cutB": 10,
     "outPin": "D5"
    },
    "options": {
     "sonarSwap": [
      false,
      true
     ],
     "buzzPin": [
      "D3",
      "D5",
      "D6"
     ],
     "buzzFlip": [
      false,
      true
     ],
     "cutA": [
      10,
      20,
      30
     ],
     "cutB": [
      10,
      20,
      30
     ],
     "outPin": [
      "D3",
      "D5",
      "D6"
     ]
    },
    "solutions": [
     {
      "id": "fix",
      "label": "구간 10·20 + Trig·Echo 바로 + 부저 바로",
      "set": {
       "cutA": 10,
       "cutB": 20,
       "sonarSwap": false,
       "buzzFlip": false
      }
     }
    ]
   },
   {
    "order": 21,
    "id": "wheel-3-10-ino",
    "kit": "arduino",
    "board": "공작소 도전",
    "machine": "wheel",
    "machineName": "관람차",
    "title": "관람차 3번 줄 마지막 전구 (공작소)",
    "star": 2,
    "line": 3,
    "bulb": 10,
    "conceptId": "arduino-digital",
    "cause": "바닷바람에 선 하나가 헐거워져, 다시 꽂다가 잘못 연결된 곳이 생겼어요.",
    "concepts": [
     "디지털 출력",
     "핀 번호 맞추기",
     "LED 방향"
    ],
    "part": "led",
    "light": "#FFC24B",
    "lightDeep": "#E39B12",
    "lens": "#FFE7A8",
    "file": "wheel_line3.ino",
    "comment": "관람차 3번 줄 · 마지막 전구",
    "initial": {
     "wirePin": "D3",
     "gndWire": "GND",
     "partFlip": true,
     "resistor": 220,
     "modePin": 3,
     "mode": "OUTPUT",
     "cmd": "digitalWrite",
     "writePin": 5,
     "level": "HIGH",
     "freq": 440
    },
    "options": {
     "wirePin": [
      "D2",
      "D3",
      "D4",
      "D5",
      "D6",
      "D7"
     ],
     "partFlip": [
      false,
      true
     ],
     "resistor": [
      100,
      220,
      10000
     ],
     "modePin": [
      2,
      3,
      4,
      5,
      6,
      7
     ],
     "writePin": [
      2,
      3,
      4,
      5,
      6,
      7
     ],
     "level": [
      "HIGH",
      "LOW"
     ]
    },
    "solutions": [
     {
      "id": "code-3",
      "label": "코드 둘 다 3 + 선 D3",
      "set": {
       "writePin": 3,
       "partFlip": false
      }
     },
     {
      "id": "code-5",
      "label": "코드 둘 다 5 + 선 D5",
      "set": {
       "modePin": 5,
       "wirePin": "D5",
       "partFlip": false
      }
     }
    ]
   },
   {
    "order": 22,
    "id": "coaster-2-ino",
    "kit": "arduino",
    "board": "공작소 도전",
    "machine": "coaster",
    "machineName": "롤러코스터",
    "title": "롤러코스터 2번 신호등 (공작소)",
    "star": 1,
    "signal": 2,
    "conceptId": "arduino-gnd",
    "cause": "레일 옆 신호등 선 하나가 바닷바람에 흔들려 헐거워졌어요.",
    "concepts": [
     "회로 닫기(GND)"
    ],
    "part": "led",
    "light": "#5FD38A",
    "lightDeep": "#2E9E5B",
    "lens": "#C9F2D6",
    "file": "coaster_signal2.ino",
    "comment": "롤러코스터 2번 신호등",
    "practice": true,
    "initial": {
     "wirePin": "D4",
     "gndWire": null,
     "partFlip": false,
     "resistor": 220,
     "modePin": 4,
     "mode": "OUTPUT",
     "cmd": "digitalWrite",
     "writePin": 4,
     "level": "HIGH",
     "freq": 440
    },
    "options": {
     "wirePin": [
      "D2",
      "D3",
      "D4",
      "D5",
      "D6",
      "D7"
     ],
     "gndWire": [
      null,
      "GND"
     ],
     "partFlip": [
      false,
      true
     ],
     "resistor": [
      100,
      220,
      10000
     ],
     "modePin": [
      2,
      3,
      4,
      5,
      6,
      7
     ],
     "writePin": [
      2,
      3,
      4,
      5,
      6,
      7
     ],
     "level": [
      "HIGH",
      "LOW"
     ]
    },
    "solutions": [
     {
      "id": "plug-gnd",
      "label": "빠진 검정 선을 GND에",
      "set": {
       "gndWire": "GND"
      }
     }
    ]
   },
   {
    "order": 23,
    "id": "harmonia-1-ino",
    "kit": "arduino",
    "board": "공작소 도전",
    "machine": "harmonia",
    "machineName": "하모니아",
    "title": "하모니아 첫 음 (공작소)",
    "star": 3,
    "conceptId": "arduino-tone",
    "cause": "부저를 다시 끼우다가 잘못 연결된 곳이 생겼어요.",
    "concepts": [
     "tone()",
     "주파수",
     "부저 방향"
    ],
    "part": "buzzer",
    "light": "#5FD0FF",
    "file": "harmonia_first_note.ino",
    "comment": "하모니아 첫 음",
    "score": {
     "note": "도",
     "hz": 262
    },
    "initial": {
     "wirePin": "D6",
     "gndWire": "GND",
     "partFlip": true,
     "resistor": 100,
     "modePin": 6,
     "mode": "OUTPUT",
     "cmd": "digitalWrite",
     "writePin": 6,
     "level": "HIGH",
     "freq": 440
    },
    "options": {
     "wirePin": [
      "D2",
      "D3",
      "D4",
      "D5",
      "D6",
      "D7"
     ],
     "partFlip": [
      false,
      true
     ],
     "resistor": [
      100,
      220,
      10000
     ],
     "modePin": [
      2,
      3,
      4,
      5,
      6,
      7
     ],
     "cmd": [
      "digitalWrite",
      "tone"
     ],
     "writePin": [
      2,
      3,
      4,
      5,
      6,
      7
     ],
     "level": [
      "HIGH",
      "LOW"
     ],
     "freq": [
      196,
      262,
      330,
      440
     ]
    },
    "solutions": [
     {
      "id": "tone-262",
      "label": "tone(6, 262) + 부저 바로",
      "set": {
       "partFlip": false,
       "cmd": "tone",
       "freq": 262
      }
     }
    ]
   }
  ];
  DL.CONCEPTS = {
   "source": "자료/DLS-커리큘럼-맵-2026-10-19.md (회사 커리큘럼 맵, 레벨마다 12주)",
   "levels": [
    {
     "level": 1,
     "track": "SPARK",
     "project": "AI K-POP 프로듀싱 작전",
     "kit": "초음파 피아노",
     "concepts": [
      {
       "id": "ultrasonic",
       "name": "초음파 센서"
      },
      {
       "id": "ai-music",
       "name": "생성형 AI 작곡"
      },
      {
       "id": "video-edit",
       "name": "영상 편집"
      }
     ]
    },
    {
     "level": 2,
     "track": "SPARK",
     "project": "메타버스 월드 아키텍처",
     "kit": null,
     "concepts": [
      {
       "id": "space-design",
       "name": "3D 공간 설계"
      },
      {
       "id": "physics-interaction",
       "name": "물리 인터랙션"
      },
      {
       "id": "world-deploy",
       "name": "월드 배포"
      }
     ]
    },
    {
     "level": 3,
     "track": "SPARK",
     "project": "지구 지킴이 비밀경찰",
     "kit": "스마트 무드등",
     "concepts": [
      {
       "id": "light-sensor",
       "name": "조도센서 회로"
      },
      {
       "id": "visual-design",
       "name": "시각 디자인"
      },
      {
       "id": "storytelling",
       "name": "스토리텔링"
      }
     ]
    },
    {
     "level": 4,
     "track": "SPARK",
     "project": "도로랜드 AI 로봇 연구소",
     "kit": "워킹로봇",
     "concepts": [
      {
       "id": "linkage",
       "name": "링크 기구학"
      },
      {
       "id": "ai-research",
       "name": "AI 리서치"
      },
      {
       "id": "proposal",
       "name": "제안서 설계"
      }
     ]
    },
    {
     "level": 5,
     "track": "AWAKE",
     "project": "도로랜드 스피드 팩토리",
     "kit": "IR 자동차",
     "concepts": [
      {
       "id": "supervised-ml",
       "name": "머신러닝 지도학습"
      },
      {
       "id": "ir-sensor",
       "name": "적외선 센서 · 조건문"
      }
     ]
    },
    {
     "level": 6,
     "track": "AWAKE",
     "project": "도로랜드 테크 스타트업",
     "kit": null,
     "concepts": [
      {
       "id": "prompt-eng",
       "name": "프롬프트 엔지니어링"
      },
      {
       "id": "version-control",
       "name": "버전 관리"
      },
      {
       "id": "ci-cd",
       "name": "CI/CD 배포"
      }
     ]
    },
    {
     "level": 7,
     "track": "AWAKE",
     "project": "공공데이터로 만드는 도로랜드",
     "kit": "LCD 교구",
     "concepts": [
      {
       "id": "api-json",
       "name": "API · JSON 구조"
      },
      {
       "id": "web-basics",
       "name": "HTML/CSS/JS"
      },
      {
       "id": "web-deploy",
       "name": "웹 배포"
      }
     ]
    },
    {
     "level": 8,
     "track": "AWAKE",
     "project": "3D 그래픽스 스튜디오 디렉터",
     "kit": null,
     "concepts": [
      {
       "id": "3d-modeling",
       "name": "3D 모델링"
      },
      {
       "id": "lighting",
       "name": "조명 공학"
      },
      {
       "id": "keyframe",
       "name": "키프레임 애니메이션"
      }
     ]
    }
   ],
   "extra": [
    {
     "id": "arduino-digital",
     "name": "디지털 출력 (공작소)",
     "level": null
    },
    {
     "id": "arduino-gnd",
     "name": "회로 닫기 (공작소)",
     "level": null
    },
    {
     "id": "arduino-tone",
     "name": "tone() · 주파수 (공작소)",
     "level": null
    }
   ]
  };
  DL.ISLAND = {
   "source": "자료/도로랜드-섬-지도-2026-10-19.md (회사 챕터5 섬 지도, 제작 중). 이름은 지도 그대로. at = 지금 임시 섬(world.js)의 자리 [x, z] — 회사 섬과 합치면 이 숫자만 바뀐다 (기획/21)",
   "places": [
    {
     "id": "ferris-hill",
     "name": "관람차",
     "area": "섬에서 가장 높은 언덕",
     "machine": "wheel",
     "at": [
      28,
      26
     ],
     "kind": "ride",
     "h": 35
    },
    {
     "id": "coaster",
     "name": "롤러코스터",
     "area": "숲을 도는 우든 코스터",
     "machine": "coaster",
     "at": [
      -27,
      22
     ],
     "kind": "ride",
     "h": 13
    },
    {
     "id": "harmonia",
     "name": "하모니아",
     "area": "중앙 광장",
     "machine": "harmonia",
     "at": [
      0,
      5
     ],
     "kind": "landmark",
     "h": 17
    },
    {
     "id": "carousel",
     "name": "회전목마",
     "area": "관람차 옆 · 큐브 이야기와 얽힘 (조명·음악만)",
     "machine": null,
     "at": [
      10,
      32
     ],
     "kind": "ride",
     "h": 8
    },
    {
     "id": "safari",
     "name": "사파리",
     "area": "관람차 3단계가 끝나면 열리는 곳",
     "machine": null,
     "at": [
      -35,
      -9
     ],
     "kind": "nature",
     "h": 5
    },
    {
     "id": "fountain",
     "name": "분수 광장",
     "area": "정문에서 들어오면 처음 만나는 분수",
     "machine": null,
     "at": [
      0,
      -10.5
     ],
     "kind": "landmark",
     "h": 4.5
    },
    {
     "id": "tree",
     "name": "홀로그램 고목",
     "area": "도로랜드 한가운데 · 섬 소식",
     "machine": null,
     "at": [
      -10,
      -17
     ],
     "kind": "landmark",
     "h": 12.5
    },
    {
     "id": "gate",
     "name": "도로랜드 정문",
     "area": "섬 남쪽 · 정문 광장",
     "machine": null,
     "at": [
      0,
      -102
     ],
     "kind": "landmark",
     "r": 0,
     "h": 10.5
    },
    {
     "id": "main-street",
     "name": "메인 스트리트",
     "area": "정문에서 분수 광장까지 이어지는 축제 거리",
     "machine": null,
     "kind": "shop",
     "at": [
      0,
      -70
     ],
     "r": 0,
     "h": 5.5
    },
    {
     "id": "parade",
     "name": "도로랜드 퍼레이드",
     "area": "정문과 분수 광장 사이를 오가는 꽃수레",
     "machine": null,
     "kind": "show",
     "at": [
      0,
      -56
     ],
     "r": 0,
     "h": 6
    },
    {
     "id": "seasons-garden",
     "name": "포시즌스 가든",
     "area": "정문 안쪽 양옆 줄무늬 꽃밭",
     "machine": null,
     "kind": "nature",
     "at": [
      -15,
      -93
     ],
     "r": 0,
     "h": 3.5
    },
    {
     "id": "kids-lagoon",
     "name": "키즈 라군",
     "area": "정문 광장 서쪽 어린이 물놀이장",
     "machine": null,
     "kind": "ride",
     "at": [
      -36,
      -104
     ],
     "r": 7,
     "h": 4.5
    },
    {
     "id": "bumper-arena",
     "name": "범퍼 아레나",
     "area": "정문 거리 서쪽 범퍼카",
     "machine": null,
     "kind": "ride",
     "at": [
      -27,
      -70
     ],
     "r": 8,
     "h": 6.5
    },
    {
     "id": "viking",
     "name": "바이킹",
     "area": "정문 거리 동쪽",
     "machine": null,
     "kind": "ride",
     "at": [
      25,
      -88
     ],
     "r": 7.5,
     "h": 15
    },
    {
     "id": "mystery-maze",
     "name": "미스터리 메이즈",
     "area": "정문 동쪽 미로 정원",
     "machine": null,
     "kind": "nature",
     "at": [
      42,
      -108
     ],
     "r": 10.5,
     "h": 4
    },
    {
     "id": "harbor",
     "name": "항구",
     "area": "남서쪽 만 · 부두와 정비 창고",
     "machine": null,
     "kind": "landmark",
     "at": [
      -84,
      -84
     ],
     "r": 6,
     "h": 7
    },
    {
     "id": "grand-stage",
     "name": "그랜드 스테이지",
     "area": "중앙 광장 서남쪽 야외 공연장",
     "machine": null,
     "kind": "show",
     "at": [
      -36,
      -40
     ],
     "r": 8.5,
     "h": 10.5
    },
    {
     "id": "driving-course",
     "name": "운전면허 시험장",
     "area": "사파리 옆 도로 카 코스",
     "machine": null,
     "kind": "ride",
     "at": [
      -76,
      -32
     ],
     "r": 0,
     "h": 4
    },
    {
     "id": "cinema-dome",
     "name": "4D 시네마 돔",
     "area": "사파리 서쪽 돔 영상관",
     "machine": null,
     "kind": "show",
     "at": [
      -66,
      6
     ],
     "r": 6.5,
     "h": 9
    },
    {
     "id": "cloud-tower",
     "name": "클라우드 타워",
     "area": "섬 서쪽 전망 타워",
     "machine": null,
     "kind": "ride",
     "at": [
      -94,
      24
     ],
     "r": 3.5,
     "h": 74
    },
    {
     "id": "maintenance",
     "name": "관리동 · 정비동",
     "area": "롤러코스터 차량 정비 구역",
     "machine": null,
     "kind": "service",
     "at": [
      -52,
      38
     ],
     "r": 7,
     "h": 8.5
    },
    {
     "id": "churros",
     "name": "츄러스 하우스",
     "area": "롤러코스터 가는 길 간식 가게",
     "machine": null,
     "kind": "shop",
     "at": [
      -35,
      44
     ],
     "r": 2.6,
     "h": 8.5
    },
    {
     "id": "canopy",
     "name": "캐노피 어드벤처",
     "area": "사파리 북동쪽 공중 로프 코스",
     "machine": null,
     "kind": "ride",
     "at": [
      -66,
      70
     ],
     "r": 0,
     "h": 13
    },
    {
     "id": "phantom-house",
     "name": "팬텀 하우스",
     "area": "북쪽 숲 입구 귀신의 집",
     "machine": null,
     "kind": "ride",
     "at": [
      -30,
      98
     ],
     "r": 7.5,
     "h": 15
    },
    {
     "id": "treehouse",
     "name": "트리하우스 빌리지",
     "area": "숲 속 나무 위 마을",
     "machine": null,
     "kind": "nature",
     "at": [
      -64,
      94
     ],
     "r": 0,
     "h": 11
    },
    {
     "id": "harmony-fountain",
     "name": "하모니 파운틴",
     "area": "하모니아 북쪽 3단 분수 정원",
     "machine": null,
     "kind": "landmark",
     "at": [
      0,
      50
     ],
     "r": 4.6,
     "h": 6.5
    },
    {
     "id": "auditorium",
     "name": "대강당",
     "area": "하모니아 북서쪽",
     "machine": null,
     "kind": "landmark",
     "at": [
      -18,
      64
     ],
     "r": 7.5,
     "h": 10
    },
    {
     "id": "sky-drop",
     "name": "스카이 드롭",
     "area": "초록 기둥 자이로드롭",
     "machine": null,
     "kind": "ride",
     "at": [
      24,
      66
     ],
     "r": 3,
     "h": 62
    },
    {
     "id": "sweet-scoop",
     "name": "스위트 스쿱",
     "area": "직원 숙소 서쪽 아이스크림 가게",
     "machine": null,
     "kind": "shop",
     "at": [
      36,
      88
     ],
     "r": 3,
     "h": 8
    },
    {
     "id": "staff-lodge",
     "name": "직원 숙소",
     "area": "북동쪽 숲 속 숙소 마을",
     "machine": null,
     "kind": "service",
     "at": [
      60,
      90
     ],
     "r": 0,
     "h": 9
    },
    {
     "id": "food-court",
     "name": "푸드코트",
     "area": "직원 숙소 남쪽",
     "machine": null,
     "kind": "shop",
     "at": [
      62,
      68
     ],
     "r": 0,
     "h": 4.5
    },
    {
     "id": "light-revolution",
     "name": "라이트 레볼루션",
     "area": "관람차 언덕 아래 회전그네",
     "machine": null,
     "kind": "ride",
     "at": [
      46,
      6
     ],
     "r": 4.2,
     "h": 11
    },
    {
     "id": "galaxy-swing",
     "name": "갤럭시 스윙",
     "area": "관람차 언덕 동쪽",
     "machine": null,
     "kind": "ride",
     "at": [
      56,
      32
     ],
     "r": 5,
     "h": 17
    },
    {
     "id": "magic-teacup",
     "name": "매직 티컵",
     "area": "중앙 광장 동쪽 회전 커피잔",
     "machine": null,
     "kind": "ride",
     "at": [
      33,
      -15
     ],
     "r": 6.4,
     "h": 4
    },
    {
     "id": "sky-flyer",
     "name": "스카이 플라이어",
     "area": "매직 티컵 동쪽 회전 비행기",
     "machine": null,
     "kind": "ride",
     "at": [
      52,
      -18
     ],
     "r": 6.4,
     "h": 8.5
    },
    {
     "id": "sky-cruise",
     "name": "스카이 크루즈",
     "area": "중앙 광장 쪽 정류장에서 관람차 언덕 너머까지 케이블카",
     "machine": null,
     "kind": "ride",
     "at": [
      22,
      -30
     ],
     "r": 3,
     "h": 29,
     "to": [
      82,
      58
     ]
    },
    {
     "id": "lighthouse",
     "name": "등대",
     "area": "동쪽 곶",
     "machine": null,
     "kind": "landmark",
     "at": [
      123,
      -8
     ],
     "r": 3,
     "h": 19
    },
    {
     "id": "mirror-lake",
     "name": "미러 레이크",
     "area": "호수 공원 · 정자 섬과 아치 다리",
     "machine": null,
     "kind": "nature",
     "at": [
      62,
      -48
     ],
     "r": 0,
     "h": 5.5
    },
    {
     "id": "splash-river",
     "name": "스플래시 리버",
     "area": "호수 공원 동쪽 후룸라이드",
     "machine": null,
     "kind": "ride",
     "at": [
      94,
      -36
     ],
     "r": 9,
     "h": 14
    },
    {
     "id": "forest-camp",
     "name": "포레스트 캠프",
     "area": "호수 공원 남쪽 글램핑장",
     "machine": null,
     "kind": "nature",
     "at": [
      64,
      -86
     ],
     "r": 0,
     "h": 4.5
    }
   ],
   "layout": {
    "_": "장소 카드가 아닌 우리 임시 섬의 자리 (마이룸 포털 · 오늘의 고장 전광판 · 장식)",
    "spawn": [
     0,
     -36
    ],
    "portal": [
     -6.8,
     -36.5
    ],
    "portalFace": [
     0.94,
     -0.34
    ],
    "plaza": [
     0,
     -1
    ],
    "plazaR": 20,
    "sign": [
     7.8,
     -19.4
    ],
    "tent": [
     -6,
     30
    ],
    "balloon": [
     6.6,
     -30.5
    ],
    "safariRx": 10.5,
    "safariRz": 12.5
   },
   "size": {
    "_": "섬 반지름(m). 회사 챕터5 섬 지도 크기에 맞춰 넓힘(10/19 준우). 장소 자리는 지도 설명을 보고 우리가 잡은 대략 자리 — 회사 좌표는 허락 뒤(기획/21)",
    "radius": 128
   }
  };
})();
