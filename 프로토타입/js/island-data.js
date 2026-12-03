/* 자동 생성 — tools/pack-faults.mjs 가 faults/places.json(장소 카드)에서 만든다. 손으로 고치지 않는다.
   섬 배치 DL.ISLAND — world.js · island.js 가 읽는다 (장소 40곳) */
(function () {
  var root = typeof window !== 'undefined' ? window : globalThis;
  var DL = root.DL = root.DL || {};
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
