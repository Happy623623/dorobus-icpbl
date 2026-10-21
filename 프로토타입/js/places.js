/* ─────────────────────────────────────────────────────────────────────────────
   도로랜드 가상의 섬 — 장소 카드 표 (js/places.js · 주인 A)
   계약: 프로토타입/SPEC.md 13-3-1
   이름·방향은 자료/도로랜드-섬-지도-2026-10-19.md(회사 챕터5 섬 지도) 그대로 맞춘다.
   좌표·3D 모양은 우리 것이다(회사 허락 전에는 회사 좌표를 쓰지 않는다 — 기획/19 8절).

   pos = [x, z] 미터. 섬 가운데가 [0, 0], +x = 동쪽, +z = 북쪽(포털·정문은 남쪽 -z).
   world.js는 이 표에서 새 장소와 관람차 자리를 읽는다. 하모니아·롤러코스터·사파리·
   회전목마·홀로그램 고목·분수 광장은 연출 좌표가 world.js 안에 묶여 있어서 여기 숫자는
   설명용이다(바꾸려면 world.js도 같이 고친다).
   area = 지도 설명의 구역, machine = 점검대가 있는 기계(DL.state.machines 열쇠).
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  var root = typeof window !== 'undefined' ? window : globalThis;
  root.DL = root.DL || {};
  root.DL.PLACES = [
    { id: 'gate', name: '도로랜드 정문', area: '정문 광장(섬 남쪽)', pos: [0, -48], note: '포털에서 내려 처음 보는 아치 문. 문 위에 DOROLAND 글자.' },
    { id: 'garden', name: '포시즌스 가든', area: '정문 안쪽 양옆', pos: [10, -46], note: '줄무늬 꽃밭. 가운데 토피어리 토끼.' },
    { id: 'main-street', name: '메인 스트리트', area: '정문 ↔ 분수 광장', pos: [0, -38], note: '정문에서 분수 광장까지 이어지는 축제 거리. 노점 몇 곳.' },
    { id: 'fountain-square', name: '분수 광장', area: '중앙 광장 남쪽', pos: [0, -10.5], note: '정문에서 들어오면 가장 먼저 만나는 분수. 모든 길이 여기서 갈라진다.' },
    { id: 'holo-tree', name: '홀로그램 고목', area: '중앙 광장', pos: [-10, -17], note: '분홍·파랑 홀로그램 잎을 두른 큰 나무.' },
    { id: 'harmonia', name: '하모니아', area: '중앙 광장 가운데', pos: [0, 5], machine: 'harmonia', note: '도로랜드 정중앙의 음악 에너지 장치. 점검대가 있다.' },
    { id: 'harmony-fountain', name: '하모니 파운틴', area: '하모니아 북쪽', pos: [2.2, 15.4], note: '3단 분수. 하모니아 2단계부터 물줄기 열두 개가 춤춘다.' },
    { id: 'grand-stage', name: '그랜드 스테이지', area: '중앙 광장 서쪽(남서)', pos: [-17, -29], note: 'LED 월이 있는 야외 원형 공연장. 객석이 무대를 감싼다.' },
    { id: 'wheel', name: '관람차', area: '관람차 언덕(섬에서 가장 높은 언덕)', pos: [34, 33], machine: 'wheel', note: '언덕 위 태양광 관람차. 점검대가 있다.' },
    { id: 'sky-cruise', name: '스카이 크루즈', area: '중앙 광장 → 관람차 언덕', pos: [15, 11], note: '중앙 광장 정류장에서 언덕 꼭대기까지 케이블로 오가는 곤돌라.' },
    { id: 'light-revolution', name: '라이트 레볼루션', area: '관람차 언덕 아래', pos: [14, 19], note: '파란 줄무늬 지붕 아래 그네 의자가 도는 회전그네.' },
    { id: 'coaster', name: '롤러코스터', area: '중앙 광장 북서쪽', pos: [-27, 22], machine: 'coaster', note: '레일이 물길 위를 지난다. 2단계부터 레일을 따라 LED, 3단계부터 열차 두 편성. 점검대가 있다.' },
    { id: 'maintenance', name: '관리동 · 정비동', area: '롤러코스터 옆', pos: [-46, 16], note: '롤러코스터 차량을 손보는 정비동.' },
    { id: 'safari', name: '사파리', area: '섬 서쪽', pos: [-35, -9], machine: 'safari', note: '사파리 1단계에 문이 열리고 2단계에 동물이 돌아온다. 점검대는 운전면허 시험장에 있다.' },
    { id: 'driving-test', name: '운전면허 시험장', area: '사파리 남쪽', pos: [-36, -29], note: '흙길 코스·동물 횡단 STOP·결승 깃발. 사파리 점검대(회로석·코드석)가 있다.' },
    { id: 'carousel', name: '회전목마', area: '중앙 광장 북쪽', pos: [5, 38], note: '노을빛 지붕 아래 목마들이 오르내린다. 장식으로만 돈다.' },
    { id: 'mirror-lake', name: '미러 레이크', area: '섬 동남쪽 호수 공원', pos: [34, -20], note: '아치 다리로 정자 섬에 건너가는 호수.' },
    { id: 'lighthouse', name: '등대', area: '동쪽 해안 곶', pos: [58.5, -2], note: '빨강·하양 등대. 해 질 녘이면 바다 위로 빛줄기를 돌린다.' },
    { id: 'harbor', name: '항구', area: '남서쪽 만', pos: [-34, -49], note: '부두와 배 한 척.' },
    { id: 'staff-housing', name: '직원 숙소', area: '섬 북동쪽 숲', pos: [16, 47], note: '숲 속 코티지 몇 채.' },
    { id: 'forest-camp', name: '포레스트 캠프', area: '호수 공원 남쪽', pos: [30, -40], note: '벨 텐트와 전구 줄이 있는 글램핑장.' },
    { id: 'phantom-house', name: '팬텀 하우스', area: '북쪽 숲 입구', pos: [-12, 51], note: '멀리 보이는 낡은 저택 실루엣. 들어가지 않는다.' },
    { id: 'eye-cave', name: '눈 문양 동굴', area: '섬 북쪽 끝 바닷가', pos: [-2, 57], note: '이름만 둔다. 그리지 않고 들어가지 않는다.' }
  ];
})();
