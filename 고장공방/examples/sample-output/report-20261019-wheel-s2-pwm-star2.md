# 고장 공방 보고서 — 2026-10-19

- 요청: 관람차 · 2단계 · PWM 모터 · ★2 · 3개
- 생성기: 템플릿 변형(오프라인, seed 20261019, 후보 3개)
- 결과: 초안 3개 → **통과 3개** · 탈락 0개

| 초안 | 제목 | ① 정답 | ② 둘이서 | ③ 이야기 선 | ④ 난이도 | 결과 |
|---|---|---|---|---|---|---|
| wheel-s2-pwm-20261019-t01 | 관람차 2번 회전 모터 | ✓ | ✓ 회로만 0/4·코드만 1/4 | ✓ 금지어 0 | ✓ 추정 ★2 | 올림 |
| wheel-s2-pwm-20261019-t02 | 관람차 1번 회전 모터 | ✓ | ✓ 회로만 0/4·코드만 2/4 | ✓ 금지어 0 | ✓ 추정 ★2 | 올림 |
| wheel-s2-pwm-20261019-t03 | 관람차 3번 회전 모터 | ✓ | ✓ 회로만 0/4·코드만 2/4 | ✓ 금지어 0 | ✓ 추정 ★2 | 올림 |

## 통과한 초안 (내일 전광판 후보)

### 1. 관람차 2번 회전 모터 ★2

- id: `wheel-s2-pwm-20261019-t01` · 틀: `template:gnd-missing+cmd-digital`
- 원인 문장: "바닷바람에 흔들려 GND 선이 헐거워진 곳, 코드에도 잘못 연결된 곳"
- 개념 태그: 회로 닫기(GND), analogWrite
- 회로 쪽(처음): 모터 신호 선 핀 D5 · GND 선 없음 · 모터 선 방향 바로
- 코드 쪽(처음):

```cpp
void setup() {
  pinMode(5, OUTPUT);
}

void loop() {
  digitalWrite(5, HIGH);
}
```

- 판에 나오는 칩: 회로 — GND 선 [GND, 없음] · 모터 선 방향 [바로, 거꾸로] / 코드 — 명령 [analogWrite, digitalWrite] · analogWrite 속도(0~255) [0, 60, 150, 255]
- 정답: 회로 GND 선 없음 → GND · 코드 명령 digitalWrite → analogWrite
- 처음 상태로 가상 시험: 코드 ✗ (digitalWrite로는 켜고 끄기만 돼요. 속도를 정하려면 analogWrite)
- 측정기(처음 상태): D5 = 5V (HIGH) · 부품+ = 5V · 부품- = 5V
- 네이티: idle 하늘 · stuck 초록→circuit.gnd · stuck 초록→code.cmd · test_wrong 노랑 · solved 흰색
- 목표값: {'speed_min': 100, 'speed_max': 200}
- 검사:
  - ✓ ① 정답이 있다 — 처음: 코드 ✗ (digitalWrite로는 켜고 끄기만 돼요. 속도를 정하려면 analogWrite) · 정답: 4칸 통과 · 통과하는 조합 1개/32개
  - ✓ ② 한 사람만으론 못 푼다 — 회로만 0/4 · 코드만 1/4
  - ✓ ③ 이야기 선 통과 — 금지어 0개 · 원인 문장 평범한 말
  - ✓ ④ 난이도 추정 — 추정 ★2 — 양쪽 모두 고쳐야 함(최소 2곳, 값 맞추기 없음)

### 2. 관람차 1번 회전 모터 ★2

- id: `wheel-s2-pwm-20261019-t02` · 틀: `template:motor-reversed+mode-pin-mismatch`
- 원인 문장: "바닷바람에 흔들려 빠진 모터 선을 다시 꽂다가 잘못 연결된 곳, 코드에도 잘못 연결된 곳"
- 개념 태그: 모터 방향, 디지털 출력
- 회로 쪽(처음): 모터 신호 선 핀 D6 · GND 선 GND · 모터 선 방향 거꾸로
- 코드 쪽(처음):

```cpp
void setup() {
  pinMode(4, OUTPUT);
}

void loop() {
  analogWrite(6, 150);
}
```

- 판에 나오는 칩: 회로 — 모터 선 방향 [바로, 거꾸로] · GND 선 [GND, 없음] / 코드 — pinMode 핀 [2, 3, 4, 6] · analogWrite 속도(0~255) [0, 60, 150, 255]
- 정답: 회로 모터 선 방향 거꾸로 → 바로 · 코드 pinMode 핀 4 → 6
- 처음 상태로 가상 시험: 코드 ✗ (pinMode(4)와 analogWrite(6)의 핀이 달라요)
- 측정기(처음 상태): D6 = 0V (pinMode(OUTPUT)이 없어 신호가 거의 없어요) · 부품+ = 0V · 부품- = 0V
- 네이티: idle 하늘 · stuck 초록→circuit.motor · stuck 초록→code.mode_pin · test_wrong 노랑 · solved 흰색
- 목표값: {'speed_min': 100, 'speed_max': 200}
- 검사:
  - ✓ ① 정답이 있다 — 처음: 코드 ✗ (pinMode(4)와 analogWrite(6)의 핀이 달라요) · 정답: 4칸 통과 · 통과하는 조합 1개/64개
  - ✓ ② 한 사람만으론 못 푼다 — 회로만 0/4 · 코드만 2/4
  - ✓ ③ 이야기 선 통과 — 금지어 0개 · 원인 문장 평범한 말
  - ✓ ④ 난이도 추정 — 추정 ★2 — 양쪽 모두 고쳐야 함(최소 2곳, 값 맞추기 없음)

### 3. 관람차 3번 회전 모터 ★2

- id: `wheel-s2-pwm-20261019-t03` · 틀: `template:motor-reversed+cmd-digital`
- 원인 문장: "바닷바람에 흔들려 빠진 모터 선을 다시 꽂다가 잘못 연결된 곳, 코드에도 잘못 연결된 곳"
- 개념 태그: 모터 방향, analogWrite
- 회로 쪽(처음): 모터 신호 선 핀 D5 · GND 선 GND · 모터 선 방향 거꾸로
- 코드 쪽(처음):

```cpp
void setup() {
  pinMode(5, OUTPUT);
}

void loop() {
  digitalWrite(5, HIGH);
}
```

- 판에 나오는 칩: 회로 — 모터 선 방향 [바로, 거꾸로] · GND 선 [GND, 없음] / 코드 — 명령 [analogWrite, digitalWrite] · analogWrite 속도(0~255) [0, 60, 150, 255]
- 정답: 회로 모터 선 방향 거꾸로 → 바로 · 코드 명령 digitalWrite → analogWrite
- 처음 상태로 가상 시험: 코드 ✗ (digitalWrite로는 켜고 끄기만 돼요. 속도를 정하려면 analogWrite)
- 측정기(처음 상태): D5 = 5V (HIGH) · 부품+ = 0V · 부품- = 5V
- 네이티: idle 하늘 · stuck 초록→circuit.motor · stuck 초록→code.cmd · test_wrong 노랑 · solved 흰색
- 목표값: {'speed_min': 100, 'speed_max': 200}
- 검사:
  - ✓ ① 정답이 있다 — 처음: 코드 ✗ (digitalWrite로는 켜고 끄기만 돼요. 속도를 정하려면 analogWrite) · 정답: 4칸 통과 · 통과하는 조합 1개/32개
  - ✓ ② 한 사람만으론 못 푼다 — 회로만 0/4 · 코드만 2/4
  - ✓ ③ 이야기 선 통과 — 금지어 0개 · 원인 문장 평범한 말
  - ✓ ④ 난이도 추정 — 추정 ★2 — 양쪽 모두 고쳐야 함(최소 2곳, 값 맞추기 없음)

---
검사는 모두 결정적이다: 같은 고장 JSON이면 언제나 같은 결과. ② 는 회로 쪽 칩만·코드 쪽 칩만 바꾼 모든 조합을 실제로 다 돌려 본 결과다.
