/* faults.data.js — 생성물. 고치지 말고 data/faults/*.json을 고친 뒤 `node tools/faults-build.mjs` (SPEC 13-1) */
(function () {
  var root = typeof window !== 'undefined' ? window : globalThis;
  root.DL = root.DL || {};
  root.DL.FAULT_DATA = {
    "faults": [
      {
        "schema": "doroland.fault/2",
        "id": "wheel-3-10",
        "machine": "wheel",
        "machineName": "관람차",
        "place": "관람차 언덕",
        "stage": 1,
        "star": 2,
        "kit": "led",
        "level": 0,
        "concept": {
          "id": "digital-output",
          "name": "디지털 출력",
          "dimc": "메이킹"
        },
        "concepts": [
          "디지털 출력",
          "핀 번호 맞추기",
          "LED 방향"
        ],
        "title": "관람차 3번 줄 마지막 전구",
        "cause": "바닷바람에 선 하나가 헐거워져, 다시 꽂다가 잘못 연결된 곳이 생겼어요.",
        "scene": {},
        "initial": {
          "circuit": {
            "wirePin": "D3",
            "gndWire": "GND",
            "partFlip": true,
            "resistor": 220
          },
          "code": {
            "modePin": 3,
            "mode": "OUTPUT",
            "cmd": "digitalWrite",
            "writePin": 5,
            "level": "HIGH"
          }
        },
        "editable": {
          "circuit": {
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
            ]
          },
          "code": {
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
          }
        },
        "answers": [
          {
            "id": "code-3",
            "label": "코드 둘 다 3 + 선 D3",
            "set": {
              "circuit": {
                "partFlip": false
              },
              "code": {
                "writePin": 3
              }
            }
          },
          {
            "id": "code-5",
            "label": "코드 둘 다 5 + 선 D5",
            "set": {
              "circuit": {
                "wirePin": "D5",
                "partFlip": false
              },
              "code": {
                "modePin": 5
              }
            }
          }
        ],
        "native": [],
        "author": {
          "kind": "company",
          "name": "도로랜드 프로토타입"
        },
        "source": "prototype",
        "practice": false,
        "legacy": true,
        "line": 3,
        "bulb": 10,
        "part": "led",
        "light": "#FFC24B",
        "lightDeep": "#E39B12",
        "lens": "#FFE7A8",
        "file": "wheel_line3.ino",
        "comment": "관람차 3번 줄 · 마지막 전구",
        "notes": "SPEC 7-3 (10/19): 선 D3 · LED 거꾸로 / 코드 pinMode(3, OUTPUT) · digitalWrite(5, HIGH). 코드 핀은 코드 담당만, LED는 회로 담당만 고친다."
      },
      {
        "schema": "doroland.fault/2",
        "id": "coaster-2",
        "machine": "coaster",
        "machineName": "롤러코스터",
        "place": "정비동",
        "stage": 1,
        "star": 1,
        "kit": "led",
        "level": 0,
        "concept": {
          "id": "circuit-close",
          "name": "회로 닫기(GND)",
          "dimc": "메이킹"
        },
        "concepts": [
          "회로 닫기(GND)"
        ],
        "title": "롤러코스터 2번 신호등",
        "cause": "레일 옆 신호등 선 하나가 바닷바람에 흔들려 헐거워졌어요.",
        "scene": {},
        "initial": {
          "circuit": {
            "wirePin": "D4",
            "gndWire": null,
            "partFlip": false,
            "resistor": 220
          },
          "code": {
            "modePin": 4,
            "mode": "OUTPUT",
            "cmd": "digitalWrite",
            "writePin": 4,
            "level": "HIGH"
          }
        },
        "editable": {
          "circuit": {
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
            ]
          },
          "code": {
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
          }
        },
        "answers": [
          {
            "id": "plug-gnd",
            "label": "빠진 검정 선을 GND에",
            "set": {
              "circuit": {
                "gndWire": "GND"
              },
              "code": {}
            }
          }
        ],
        "native": [],
        "author": {
          "kind": "company",
          "name": "도로랜드 프로토타입"
        },
        "source": "prototype",
        "practice": true,
        "legacy": true,
        "signal": 2,
        "part": "led",
        "light": "#5FD38A",
        "lightDeep": "#2E9E5B",
        "lens": "#C9F2D6",
        "file": "coaster_signal2.ino",
        "comment": "롤러코스터 2번 신호등",
        "notes": "★1 연습 고장: 회로 담당 혼자 풀 수 있다. 짝은 응원만."
      },
      {
        "schema": "doroland.fault/2",
        "id": "harmonia-1",
        "machine": "harmonia",
        "machineName": "하모니아",
        "place": "중앙 광장",
        "stage": 1,
        "star": 3,
        "kit": "buzzer",
        "level": 0,
        "concept": {
          "id": "tone-frequency",
          "name": "tone()과 주파수",
          "dimc": "메이킹"
        },
        "concepts": [
          "tone()",
          "주파수",
          "부저 방향"
        ],
        "title": "하모니아 첫 음",
        "cause": "부저를 다시 끼우다가 잘못 연결된 곳이 생겼어요.",
        "scene": {},
        "initial": {
          "circuit": {
            "wirePin": "D6",
            "gndWire": "GND",
            "partFlip": true,
            "resistor": 100
          },
          "code": {
            "modePin": 6,
            "mode": "OUTPUT",
            "cmd": "digitalWrite",
            "writePin": 6,
            "level": "HIGH",
            "freq": 440
          }
        },
        "editable": {
          "circuit": {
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
            ]
          },
          "code": {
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
          }
        },
        "answers": [
          {
            "id": "tone-262",
            "label": "tone(6, 262) + 부저 바로",
            "set": {
              "circuit": {
                "partFlip": false
              },
              "code": {
                "cmd": "tone",
                "freq": 262
              }
            }
          }
        ],
        "native": [],
        "author": {
          "kind": "company",
          "name": "도로랜드 프로토타입"
        },
        "source": "prototype",
        "practice": false,
        "legacy": true,
        "part": "buzzer",
        "light": "#5FD0FF",
        "file": "harmonia_first_note.ino",
        "comment": "하모니아 첫 음",
        "score": {
          "note": "도",
          "hz": 262
        },
        "notes": "회로: 부저 거꾸로 / 코드: digitalWrite로는 떨리지 않는다 → tone(6, 262) (명령 + 주파수)"
      },
      {
        "schema": "doroland.fault/2",
        "id": "wheel-night-light",
        "machine": "wheel",
        "place": "관람차 언덕",
        "stage": 1,
        "star": 2,
        "kit": "light",
        "level": 3,
        "concept": {
          "id": "light-sensor",
          "name": "조도센서 회로",
          "dimc": "메이킹",
          "card": {
            "title": "빛을 재는 눈",
            "line": "조도센서는 밝을수록 큰 숫자를 줘요. 숫자가 작아지면 밤이에요.",
            "pic": "light"
          }
        },
        "title": "관람차 조명이 어두워져도 안 켜져요",
        "cause": "조도센서 선을 다시 꽂다가 잘못 연결된 곳이 생겼어요.",
        "scene": {
          "label": "지금은 밤이에요 · 빛 값 120",
          "light": 120,
          "day": 800
        },
        "initial": {
          "circuit": {
            "sensorPin": "A1",
            "ledPin": "D3",
            "gndWire": "GND",
            "partFlip": false,
            "resistor": 220
          },
          "code": {
            "readPin": "A0",
            "cmp": ">",
            "threshold": 300,
            "outPin": 3,
            "onAct": "켜기",
            "offAct": "끄기"
          }
        },
        "editable": {
          "circuit": {
            "sensorPin": [
              "A0",
              "A1"
            ],
            "ledPin": [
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
            ]
          },
          "code": {
            "cmp": [
              "<",
              ">"
            ],
            "threshold": [
              100,
              300,
              600,
              900
            ],
            "onAct": [
              "켜기",
              "끄기"
            ],
            "offAct": [
              "켜기",
              "끄기"
            ]
          }
        },
        "answers": [
          {
            "id": "a0-less",
            "label": "센서 선 A0 + 보다 작으면",
            "set": {
              "circuit": {
                "sensorPin": "A0"
              },
              "code": {
                "cmp": "<"
              }
            }
          },
          {
            "id": "a0-less-600",
            "label": "센서 선 A0 + 600보다 작으면",
            "set": {
              "circuit": {
                "sensorPin": "A0"
              },
              "code": {
                "cmp": "<",
                "threshold": 600
              }
            }
          }
        ],
        "native": [
          {
            "when": "idle",
            "color": "하늘",
            "toward": "circuit.sensorPin"
          },
          {
            "when": "stuck",
            "color": "노랑",
            "toward": "code.cmp"
          },
          {
            "when": "test_wrong",
            "color": "노랑",
            "toward": "circuit.sensorPin"
          },
          {
            "when": "solved",
            "color": "초록",
            "toward": "code.cmp"
          }
        ],
        "author": {
          "kind": "company",
          "name": "도로랜드 프로토타입"
        },
        "source": "prototype",
        "practice": false,
        "legacy": false,
        "line": 4,
        "bulb": 1,
        "notes": "회로: 센서 선이 A1, 코드는 A0을 읽는다(readPin은 칩이 아니라 고정 — 코드 혼자 A1로 맞추면 혼자 풀려서). 코드: 밤(120)인데 '보다 크면'이라 꺼진다."
      },
      {
        "schema": "doroland.fault/2",
        "id": "wheel-night-light-easy",
        "machine": "wheel",
        "place": "관람차 언덕",
        "stage": 1,
        "star": 1,
        "kit": "light",
        "level": 3,
        "concept": {
          "id": "light-sensor",
          "name": "조도센서 회로",
          "dimc": "메이킹",
          "card": {
            "title": "빛을 재는 눈",
            "line": "조도센서는 밝을수록 큰 숫자를 줘요. 숫자가 작아지면 밤이에요.",
            "pic": "light"
          }
        },
        "title": "관람차 조명이 낮에만 켜져요",
        "cause": "조명 코드를 다시 넣다가 조건 하나가 거꾸로 들어갔어요.",
        "scene": {
          "label": "지금은 밤이에요 · 빛 값 120",
          "light": 120,
          "day": 800
        },
        "initial": {
          "circuit": {
            "sensorPin": "A0",
            "ledPin": "D3",
            "gndWire": "GND",
            "partFlip": false,
            "resistor": 220
          },
          "code": {
            "readPin": "A0",
            "cmp": ">",
            "threshold": 300,
            "outPin": 3,
            "onAct": "켜기",
            "offAct": "끄기"
          }
        },
        "editable": {
          "circuit": {
            "partFlip": [
              false,
              true
            ]
          },
          "code": {
            "cmp": [
              "<",
              ">"
            ],
            "threshold": [
              100,
              300,
              600,
              900
            ]
          }
        },
        "answers": [
          {
            "id": "less",
            "label": "300보다 작으면",
            "set": {
              "circuit": {},
              "code": {
                "cmp": "<"
              }
            }
          }
        ],
        "native": [
          {
            "when": "idle",
            "color": "하늘",
            "toward": "code.cmp"
          },
          {
            "when": "solved",
            "color": "초록",
            "toward": "code.cmp"
          }
        ],
        "author": {
          "kind": "company",
          "name": "도로랜드 프로토타입"
        },
        "source": "prototype",
        "practice": true,
        "legacy": false,
        "line": 5,
        "bulb": 1,
        "notes": "미리 보기용 ★1: cmp 하나만 거꾸로. 코드 담당 혼자 풀린다."
      },
      {
        "schema": "doroland.fault/2",
        "id": "coaster-train-signal",
        "machine": "coaster",
        "place": "정비동",
        "stage": 1,
        "star": 1,
        "kit": "ir",
        "level": 5,
        "concept": {
          "id": "ir-condition",
          "name": "적외선 센서와 조건문",
          "dimc": "컴퓨팅",
          "card": {
            "title": "보이면 켜고, 아니면 꺼요",
            "line": "적외선 센서는 앞에 무언가 있으면 '감지됨'을 알려 줘요. '만약 ~이면'으로 할 일을 나눠요.",
            "pic": "ir"
          }
        },
        "title": "롤러코스터 신호등이 열차를 못 봐요",
        "cause": "신호등 코드를 다시 넣다가 조건 하나가 잘못 들어갔어요.",
        "scene": {
          "label": "지금 열차가 지나가요",
          "train": true
        },
        "initial": {
          "circuit": {
            "sensorPin": "D2",
            "ledPin": "D4",
            "gndWire": "GND",
            "partFlip": false,
            "resistor": 220
          },
          "code": {
            "readPin": 2,
            "when": "안 됨",
            "outPin": 4,
            "onAct": "켜기",
            "offAct": "끄기"
          }
        },
        "editable": {
          "circuit": {
            "partFlip": [
              false,
              true
            ]
          },
          "code": {
            "when": [
              "감지됨",
              "안 됨"
            ],
            "onAct": [
              "켜기",
              "끄기"
            ]
          }
        },
        "answers": [
          {
            "id": "when-detected",
            "label": "감지됨이면 켜기",
            "set": {
              "circuit": {},
              "code": {
                "when": "감지됨"
              }
            }
          }
        ],
        "native": [
          {
            "when": "idle",
            "color": "하늘",
            "toward": "code.when"
          },
          {
            "when": "solved",
            "color": "초록",
            "toward": "code.when"
          }
        ],
        "author": {
          "kind": "company",
          "name": "도로랜드 프로토타입"
        },
        "source": "prototype",
        "practice": true,
        "legacy": false,
        "signal": 3,
        "notes": "★1 연습: 코드 담당 혼자 값 하나(감지됨)로 풀린다. 짝은 응원만."
      },
      {
        "schema": "doroland.fault/2",
        "id": "harmonia-first-note",
        "machine": "harmonia",
        "place": "중앙 광장",
        "stage": 1,
        "star": 3,
        "kit": "sonar",
        "level": 1,
        "concept": {
          "id": "ultrasonic",
          "name": "초음파로 거리 재기",
          "dimc": "메이킹",
          "card": {
            "title": "소리로 재는 거리",
            "line": "초음파 센서는 소리를 보내고 돌아오는 시간으로 거리를 재요. 가까울수록 숫자가 작아요.",
            "pic": "sonar"
          }
        },
        "title": "하모니아 첫 음이 어긋나요",
        "cause": "부저를 다시 끼우다가 잘못 연결된 곳이 생겼어요.",
        "scene": {
          "label": "손을 7cm에 대 봐요 · 악보 첫 음 도",
          "dist": 7,
          "note": 262
        },
        "initial": {
          "circuit": {
            "sensorPin": "D7",
            "buzzerPin": "D6",
            "gndWire": "GND",
            "partFlip": true
          },
          "code": {
            "readPin": 7,
            "cmp": "<",
            "dist": 5,
            "outPin": 6,
            "note": 440
          }
        },
        "editable": {
          "circuit": {
            "sensorPin": [
              "D2",
              "D3",
              "D4",
              "D5",
              "D6",
              "D7"
            ],
            "buzzerPin": [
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
            ]
          },
          "code": {
            "cmp": [
              "<",
              ">"
            ],
            "dist": [
              5,
              10,
              20,
              40
            ],
            "note": [
              196,
              262,
              330,
              440
            ]
          }
        },
        "answers": [
          {
            "id": "dist-10",
            "label": "부저 바로 + 10cm보다 작으면 + 도",
            "set": {
              "circuit": {
                "partFlip": false
              },
              "code": {
                "dist": 10,
                "note": 262
              }
            }
          },
          {
            "id": "dist-20",
            "label": "부저 바로 + 20cm보다 작으면 + 도",
            "set": {
              "circuit": {
                "partFlip": false
              },
              "code": {
                "dist": 20,
                "note": 262
              }
            }
          },
          {
            "id": "dist-40",
            "label": "부저 바로 + 40cm보다 작으면 + 도",
            "set": {
              "circuit": {
                "partFlip": false
              },
              "code": {
                "dist": 40,
                "note": 262
              }
            }
          }
        ],
        "native": [
          {
            "when": "idle",
            "color": "하늘",
            "toward": "circuit.partFlip"
          },
          {
            "when": "stuck",
            "color": "노랑",
            "toward": "code.dist"
          },
          {
            "when": "test_wrong",
            "color": "노랑",
            "toward": "code.note"
          },
          {
            "when": "solved",
            "color": "초록",
            "toward": "code.note"
          }
        ],
        "author": {
          "kind": "company",
          "name": "도로랜드 프로토타입"
        },
        "source": "prototype",
        "practice": false,
        "legacy": false,
        "notes": "회로: 부저 거꾸로 / 코드: 손이 7cm인데 '5cm보다 작으면'이라 안 울림 + 음이 라(440). 손이 없을 때(100cm)는 조용해야 한다."
      },
      {
        "schema": "doroland.fault/2",
        "id": "harmonia-first-note-easy",
        "machine": "harmonia",
        "place": "중앙 광장",
        "stage": 1,
        "star": 1,
        "kit": "sonar",
        "level": 1,
        "concept": {
          "id": "ultrasonic",
          "name": "초음파로 거리 재기",
          "dimc": "메이킹",
          "card": {
            "title": "소리로 재는 거리",
            "line": "초음파 센서는 소리를 보내고 돌아오는 시간으로 거리를 재요. 가까울수록 숫자가 작아요.",
            "pic": "sonar"
          }
        },
        "title": "하모니아 첫 음이 라로 나요",
        "cause": "악보 코드를 다시 넣다가 음 하나가 잘못 들어갔어요.",
        "scene": {
          "label": "손을 7cm에 대 봐요 · 악보 첫 음 도",
          "dist": 7,
          "note": 262
        },
        "initial": {
          "circuit": {
            "sensorPin": "D7",
            "buzzerPin": "D6",
            "gndWire": "GND",
            "partFlip": false
          },
          "code": {
            "readPin": 7,
            "cmp": "<",
            "dist": 10,
            "outPin": 6,
            "note": 440
          }
        },
        "editable": {
          "circuit": {
            "partFlip": [
              false,
              true
            ]
          },
          "code": {
            "dist": [
              5,
              10,
              20,
              40
            ],
            "note": [
              196,
              262,
              330,
              440
            ]
          }
        },
        "answers": [
          {
            "id": "note-do",
            "label": "음을 도(262)로",
            "set": {
              "circuit": {},
              "code": {
                "note": 262
              }
            }
          }
        ],
        "native": [
          {
            "when": "idle",
            "color": "하늘",
            "toward": "code.note"
          },
          {
            "when": "solved",
            "color": "초록",
            "toward": "code.note"
          }
        ],
        "author": {
          "kind": "company",
          "name": "도로랜드 프로토타입"
        },
        "source": "prototype",
        "practice": true,
        "legacy": false,
        "notes": "미리 보기용 ★1: note만 440. 코드 담당 혼자 풀린다."
      }
    ]
  };
})();
