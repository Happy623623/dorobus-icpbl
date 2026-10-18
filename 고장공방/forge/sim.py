"""회로·코드 시뮬레이터.

고장 하나 = 회로 쪽 값(회로 담당이 만짐) + 코드 쪽 값(코드 담당이 만짐).
시뮬레이터는 두 쪽 값을 받아 함께 고치기 판의 확인 신호 4칸
`코드 → 연결 → 부품 → 출력`(프로토타입 SPEC 7-3)을 판정한다.

- 각 칸은 자기 몫만 본다(코드 칸은 코드만, 부품 칸은 부품만).
- 가상 시험은 앞에서부터 보다가 처음 false인 칸에서 멈춘다 → `Verdict.progress`.
- 키트(kit) = 판에 올라가는 부품 묶음. 기계·단계마다 키트가 정해진다(schema.CATALOG).

전기 모형은 아이 판 수준의 간이 모형이다(LED 순방향 2.0V, 보드 5V, 조도 센서 분압).
"""

from __future__ import annotations

import itertools
from dataclasses import dataclass, field
from typing import Callable, Iterator

PINS_D = ("D2", "D3", "D4", "D5", "D6", "D7")
PIN_NUMS = (2, 3, 4, 5, 6, 7)
PWM_PINS = (3, 5, 6)  # 도로 보드(아두이노 우노 배치)에서 ~ 표시가 있는 핀
PINS_A = ("A0", "A1", "A2")
COLUMNS = ("code", "link", "parts", "output")
COLUMN_KO = {"code": "코드", "link": "연결", "parts": "부품", "output": "출력"}
NOTE_KO = {220: "낮은 라", 262: "도", 294: "레", 330: "미", 349: "파", 392: "솔", 440: "라", 494: "시"}

LED_DROP = 2.0        # LED 순방향 전압(V)
BOARD_V = 5.0
LDR_DAY = 1_000       # 조도 센서 저항: 해가 날 때(Ω)
LDR_NIGHT = 50_000    # 조도 센서 저항: 해가 진 뒤(Ω)


# ---------------------------------------------------------------- 키트 정의

@dataclass(frozen=True)
class Slot:
    key: str
    label: str
    domain: tuple
    kind: str = "choice"  # "choice" = 고르기 / "value" = 값 맞추기(저항·주파수·속도·기준값)


@dataclass(frozen=True)
class Kit:
    name: str
    ko: str
    device: str
    circuit: tuple
    code: tuple
    goal_defaults: dict
    evaluate: Callable
    rules: tuple  # 4칸 규칙을 사람 말로 (README·LLM 프롬프트에 그대로 들어간다)

    def slots(self, side: str) -> tuple:
        return self.circuit if side == "circuit" else self.code

    def slot(self, side: str, key: str) -> Slot:
        for s in self.slots(side):
            if s.key == key:
                return s
        raise KeyError(f"{self.name} 키트에 {side}.{key} 칸이 없어요")

    def keys(self, side: str) -> tuple:
        return tuple(s.key for s in self.slots(side))


@dataclass
class Verdict:
    """4칸 판정 결과."""

    cols: dict = field(default_factory=dict)   # 칸 → True/False
    why: dict = field(default_factory=dict)    # 칸 → 이유 한 줄
    notes: list = field(default_factory=list)  # 통과해도 시험 기록에 남길 말(예: "밝지만 오래 못 가요")

    def ok(self, col: str, msg: str) -> None:
        self.cols[col], self.why[col] = True, msg

    def fail(self, col: str, msg: str) -> None:
        self.cols[col], self.why[col] = False, msg

    @property
    def passed(self) -> bool:
        return all(self.cols[c] for c in COLUMNS)

    @property
    def progress(self) -> int:
        """가상 시험에서 초록이 되는 칸 수(처음 false에서 멈춤)."""
        n = 0
        for c in COLUMNS:
            if not self.cols[c]:
                break
            n += 1
        return n

    @property
    def first_fail(self):
        for c in COLUMNS:
            if not self.cols[c]:
                return c
        return None

    def as_list(self) -> list:
        return [self.cols[c] for c in COLUMNS]

    def line(self) -> str:
        """시험 기록 한 줄: '코드 ✓ → 연결 ✗ (이유)'."""
        parts = []
        for c in COLUMNS:
            if self.cols[c]:
                parts.append(f"{COLUMN_KO[c]} ✓")
            else:
                parts.append(f"{COLUMN_KO[c]} ✗ ({self.why[c]})")
                break
        return " → ".join(parts)


def _pin_num(wire: str):
    if isinstance(wire, str) and wire.startswith("D") and wire[1:].isdigit():
        return int(wire[1:])
    return None


def _link_signal(v: Verdict, wire: str, pin: int, gnd: str, name: str, pwm: bool = False) -> None:
    if wire == "없음":
        v.fail("link", f"{name} 선이 빠져 있어요")
    elif _pin_num(wire) != pin:
        v.fail("link", f"코드는 D{pin}인데 {name} 선은 {wire}에 꽂혀 있어요")
    elif gnd != "GND":
        v.fail("link", "GND 선이 빠져 회로가 닫히지 않아요")
    elif pwm and pin not in PWM_PINS:
        v.fail("link", f"D{pin}에는 ~ 표시가 없어 속도를 바꿀 수 없어요 (~ 핀: D3·D5·D6)")
    else:
        v.ok("link", f"D{pin} → {name} → GND로 이어져요")


# --- LED 하나 (관람차 1단계 조명 · 롤러코스터 1단계 신호등)

def _eval_led(c: dict, d: dict, goal: dict) -> Verdict:
    v = Verdict()
    if d["mode"] != "OUTPUT":
        v.fail("code", f"pinMode({d['mode_pin']}, INPUT)이라 핀이 신호를 내보내지 못해요")
    elif d["mode_pin"] != d["pin"]:
        v.fail("code", f"pinMode({d['mode_pin']})와 digitalWrite({d['pin']})의 핀이 달라요")
    elif d["level"] != "HIGH":
        v.fail("code", f"digitalWrite({d['pin']}, LOW)라 켜는 신호가 안 나가요")
    else:
        v.ok("code", f"D{d['pin']}에서 켜는 신호가 나가요")

    _link_signal(v, c["wire"], d["pin"], c["gnd"], "LED")

    if c["led"] != "바로":
        v.fail("parts", "LED가 거꾸로 꽂혀 있어요 (긴 다리가 + 쪽)")
    elif c["resistor"] == 0:
        v.fail("parts", "저항 없이 꽂혀 있어 LED가 상할 수 있어요")
    else:
        v.ok("parts", "LED 방향과 저항 자리가 맞아요")

    r = c["resistor"]
    if r == 0:
        v.fail("output", "저항이 없어 불빛이 번쩍하고 꺼질 수 있어요")
    else:
        ma = (BOARD_V - LED_DROP) / r * 1000
        if ma < 2:
            v.fail("output", f"너무 어두워요 (저항 {r}Ω)")
        else:
            v.ok("output", f"불이 켜져요 (약 {ma:.0f}mA)")
            if ma > 25:
                v.notes.append(f"밝지만 오래 못 가요 (저항 {r}Ω)")
            elif ma < 5:
                v.notes.append(f"조금 어두워요 (저항 {r}Ω)")
    return v


# --- 부저 (하모니아 1단계 한 음)

def _eval_buzzer(c: dict, d: dict, goal: dict) -> Verdict:
    v = Verdict()
    target = goal["target_freq"]
    if d["cmd"] != "tone":
        v.fail("code", f"digitalWrite({d['pin']}, {d['level']})로는 '딸깍' 소리만 나요. 음을 내려면 tone")
    else:
        v.ok("code", f"tone({d['pin']}, {d['freq']})으로 소리 신호가 나가요")

    _link_signal(v, c["wire"], d["pin"], c["gnd"], "부저")

    if c["buzzer"] != "바로":
        v.fail("parts", "부저가 거꾸로 꽂혀 있어요 (+ 표시가 핀 쪽)")
    else:
        v.ok("parts", "부저 방향이 맞아요")

    f = d["freq"]
    if c["resistor"] != 0:
        v.fail("output", f"부저 앞 저항({c['resistor']}Ω) 때문에 소리가 너무 작아요")
    elif f != target:
        v.fail("output", f"{NOTE_KO.get(f, '')}({f}Hz)가 나요. 악보는 {NOTE_KO.get(target, '')}({target}Hz)")
    else:
        v.ok("output", f"{NOTE_KO.get(f, '')}({f}Hz)가 나요")
    return v


# --- 모터 (관람차 2단계 회전 · 롤러코스터 2단계 점검 열차)

def _eval_motor(c: dict, d: dict, goal: dict) -> Verdict:
    v = Verdict()
    lo, hi = goal["speed_min"], goal["speed_max"]
    if d["mode_pin"] != d["pin"]:
        v.fail("code", f"pinMode({d['mode_pin']})와 analogWrite({d['pin']})의 핀이 달라요")
    elif d["cmd"] != "analogWrite":
        v.fail("code", "digitalWrite로는 켜고 끄기만 돼요. 속도를 정하려면 analogWrite")
    else:
        v.ok("code", f"analogWrite({d['pin']}, {d['speed']})로 속도 신호가 나가요")

    _link_signal(v, c["wire"], d["pin"], c["gnd"], "모터", pwm=True)

    if c["motor"] != "바로":
        v.fail("parts", "모터 선이 거꾸로라 반대로 돌아요")
    else:
        v.ok("parts", "모터 선 방향이 맞아요")

    s = d["speed"]
    if s == 0:
        v.fail("output", "속도가 0이라 멈춰 있어요")
    elif s < lo:
        v.fail("output", f"너무 느려요 (속도 {s}, {lo}~{hi} 사이여야 해요)")
    elif s > hi:
        v.fail("output", f"너무 빨라요 (속도 {s}, {lo}~{hi} 사이여야 해요)")
    else:
        v.ok("output", f"알맞은 빠르기로 돌아요 (속도 {s})")
    return v


# --- 조도 센서 + 물 펌프 (관람차 3단계: 햇빛이 있을 때 나무와 식물에 물)

def light_reading(divider: int, ldr: int) -> int:
    """분압 회로에서 analogRead가 읽는 숫자(0~1023). 센서는 5V 쪽, 짝 저항은 GND 쪽."""
    return round(1023 * divider / (divider + ldr))


def _cmp(value: int, op: str, th: int) -> bool:
    return value > th if op == ">" else value < th


def _eval_light(c: dict, d: dict, goal: dict) -> Verdict:
    v = Verdict()
    if d["read_cmd"] != "analogRead":
        v.fail("code", "digitalRead는 0과 1만 읽어요. 밝기 숫자는 analogRead")
    elif d["mode_pin"] != d["pin"]:
        v.fail("code", f"pinMode({d['mode_pin']})와 digitalWrite({d['pin']})의 핀이 달라요")
    else:
        v.ok("code", f"{d['read_pin']}의 밝기를 읽고 D{d['pin']}로 펌프를 켜요")

    if c["sensor"] == "없음":
        v.fail("link", "빛 센서 선이 빠져 있어요")
    elif c["sensor"] != d["read_pin"]:
        v.fail("link", f"코드는 {d['read_pin']}을 읽는데 센서 선은 {c['sensor']}에 꽂혀 있어요")
    else:
        _link_signal(v, c["wire"], d["pin"], c["gnd"], "펌프")
        if v.cols["link"]:
            v.ok("link", f"센서 → {c['sensor']}, D{d['pin']} → 펌프 → GND로 이어져요")

    if c["pump"] != "바로":
        v.fail("parts", "펌프 선이 거꾸로라 물을 거꾸로 빨아들여요")
    else:
        v.ok("parts", "펌프 선 방향이 맞아요")

    day = light_reading(c["divider"], LDR_DAY)
    night = light_reading(c["divider"], LDR_NIGHT)
    th, op = d["threshold"], d["op"]
    on_day, on_night = _cmp(day, op, th), _cmp(night, op, th)
    if on_day and not on_night:
        v.ok("output", f"낮(밝기 {day})엔 물을 주고 밤(밝기 {night})엔 쉬어요")
    elif not on_day and not on_night:
        v.fail("output", f"낮에도 물이 안 나와요 (낮 밝기 {day}, 기준 {op} {th})")
    elif on_day and on_night:
        v.fail("output", f"밤에도 물이 나와요 (밤 밝기 {night}, 기준 {op} {th})")
    else:
        v.fail("output", f"밤에만 물이 나와요 (기준 {op} {th})")
    return v


_WIRES = PINS_D + ("없음",)
_GND = ("GND", "없음")
_DIR = ("바로", "거꾸로")

KITS: dict = {
    "led": Kit(
        name="led", ko="LED 하나", device="LED",
        circuit=(
            Slot("wire", "LED 선(+ 쪽) 핀", _WIRES),
            Slot("gnd", "GND 선", _GND),
            Slot("led", "LED 방향(긴 다리 = +)", _DIR),
            Slot("resistor", "저항(Ω, 0 = 저항 없이 선)", (0, 100, 220, 330, 1000, 10000), "value"),
        ),
        code=(
            Slot("mode_pin", "pinMode 핀", PIN_NUMS),
            Slot("mode", "pinMode 방향", ("OUTPUT", "INPUT")),
            Slot("pin", "digitalWrite 핀", PIN_NUMS),
            Slot("level", "digitalWrite 값", ("HIGH", "LOW")),
        ),
        goal_defaults={},
        evaluate=_eval_led,
        rules=(
            "코드: pinMode가 OUTPUT이고, pinMode 핀 = digitalWrite 핀이고, 값이 HIGH",
            "연결: LED 선이 D(digitalWrite 핀)에 꽂혀 있고 GND 선이 꽂혀 있음",
            "부품: LED 바로(긴 다리가 +), 저항이 0(없음)이 아님",
            "출력: 전류 = 3V ÷ 저항. 2mA 미만이면 '너무 어두움'(10kΩ). 25mA 넘으면 통과하지만 '밝지만 오래 못 가요'(100Ω)",
        ),
    ),
    "buzzer": Kit(
        name="buzzer", ko="부저 하나", device="부저",
        circuit=(
            Slot("wire", "부저 선(+ 쪽) 핀", _WIRES),
            Slot("gnd", "GND 선", _GND),
            Slot("buzzer", "부저 방향(+ 표시)", _DIR),
            Slot("resistor", "부저 앞 저항(Ω, 0 = 선)", (0, 220), "value"),
        ),
        code=(
            Slot("cmd", "명령", ("digitalWrite", "tone")),
            Slot("pin", "핀", PIN_NUMS),
            Slot("level", "digitalWrite 값", ("HIGH", "LOW")),
            Slot("freq", "tone 주파수(Hz)", (220, 262, 294, 330, 349, 392, 440, 494), "value"),
        ),
        goal_defaults={"target_freq": 262},
        evaluate=_eval_buzzer,
        rules=(
            "코드: 명령이 tone (digitalWrite면 '딸깍'만 남)",
            "연결: 부저 선이 D(핀)에 꽂혀 있고 GND 선이 꽂혀 있음",
            "부품: 부저 바로(+ 표시가 핀 쪽)",
            "출력: 부저 앞 저항이 0(선)이고, tone 주파수 = 목표 음(goal.target_freq, 도=262)",
        ),
    ),
    "motor": Kit(
        name="motor", ko="모터 하나(PWM)", device="모터",
        circuit=(
            Slot("wire", "모터 신호 선 핀", _WIRES),
            Slot("gnd", "GND 선", _GND),
            Slot("motor", "모터 선 방향", _DIR),
        ),
        code=(
            Slot("mode_pin", "pinMode 핀", PIN_NUMS),
            Slot("cmd", "명령", ("analogWrite", "digitalWrite")),
            Slot("pin", "analogWrite 핀", PIN_NUMS),
            Slot("speed", "analogWrite 속도(0~255)", (0, 60, 150, 255), "value"),
        ),
        goal_defaults={"speed_min": 100, "speed_max": 200},
        evaluate=_eval_motor,
        rules=(
            "코드: pinMode 핀 = analogWrite 핀이고, 명령이 analogWrite",
            "연결: 모터 선이 D(핀)에 꽂혀 있고, GND 선이 꽂혀 있고, 그 핀이 ~ 핀(D3·D5·D6)",
            "부품: 모터 선 방향 바로(거꾸로면 반대로 돈다)",
            "출력: 속도가 goal.speed_min~speed_max 사이(관람차 기본 100~200)",
        ),
    ),
    "light": Kit(
        name="light", ko="조도 센서 + 물 펌프", device="펌프",
        circuit=(
            Slot("sensor", "빛 센서 선", PINS_A + ("없음",)),
            Slot("divider", "센서 짝 저항(Ω)", (220, 10000), "value"),
            Slot("wire", "펌프 선 핀", _WIRES),
            Slot("gnd", "GND 선", _GND),
            Slot("pump", "펌프 선 방향", _DIR),
        ),
        code=(
            Slot("read_cmd", "읽기 명령", ("analogRead", "digitalRead")),
            Slot("read_pin", "읽는 핀", PINS_A),
            Slot("threshold", "기준값", (100, 500, 950), "value"),
            Slot("op", "비교", (">", "<")),
            Slot("mode_pin", "pinMode 핀", PIN_NUMS),
            Slot("pin", "펌프 핀", PIN_NUMS),
        ),
        goal_defaults={},
        evaluate=_eval_light,
        rules=(
            "코드: 읽기 명령이 analogRead이고, pinMode 핀 = 펌프 핀",
            "연결: 빛 센서 선 = 읽는 핀, 펌프 선이 D(펌프 핀)에 꽂혀 있고 GND 선이 꽂혀 있음",
            "부품: 펌프 선 방향 바로",
            "출력: 밝기 숫자 = 1023×짝저항÷(짝저항+센서). 센서는 낮 1kΩ·밤 50kΩ "
            "(짝저항 10kΩ → 낮 930·밤 171, 220Ω → 낮 184·밤 4). '밝기 비교 기준값'이 참이면 펌프가 켜진다. 낮엔 켜지고 밤엔 꺼져야 통과",
        ),
    ),
}


# ---------------------------------------------------------------- 고장 하나를 돌리기

def goal_of(fault: dict) -> dict:
    kit = KITS[fault["kit"]]
    return {**kit.goal_defaults, **(fault.get("goal") or {})}


def merge(fault: dict, changes: dict | None = None) -> dict:
    """처음 상태에 바꾼 값(changes = {'circuit': {...}, 'code': {...}})을 덮어쓴 전체 상태."""
    changes = changes or {}
    return {
        side: {**fault["initial"][side], **(changes.get(side) or {})}
        for side in ("circuit", "code")
    }


def evaluate_state(fault: dict, state: dict) -> Verdict:
    kit = KITS[fault["kit"]]
    return kit.evaluate(state["circuit"], state["code"], goal_of(fault))


def evaluate(fault: dict, changes: dict | None = None) -> Verdict:
    return evaluate_state(fault, merge(fault, changes))


def answer_state(fault: dict) -> dict:
    return merge(fault, fault.get("answer"))


# --- 모든 조합 돌리기 (검사 ②·④가 쓴다)

def side_variants(fault: dict, side: str) -> list:
    """한쪽의 만질 수 있는 칸을 가능한 모든 값으로 바꾼 상태들(다른 칸은 처음 값)."""
    base = dict(fault["initial"][side])
    editable = (fault.get("editable") or {}).get(side) or {}
    keys = list(editable)
    out = []
    for combo in itertools.product(*(editable[k] for k in keys)):
        s = dict(base)
        s.update(zip(keys, combo))
        out.append(s)
    return out


def space_size(fault: dict) -> int:
    n = 1
    for side in ("circuit", "code"):
        for opts in ((fault.get("editable") or {}).get(side) or {}).values():
            n *= len(opts)
    return n


def joint_states(fault: dict) -> Iterator[dict]:
    circ, code = side_variants(fault, "circuit"), side_variants(fault, "code")
    for c in circ:
        for d in code:
            yield {"circuit": c, "code": d}


def diff(fault: dict, state: dict) -> dict:
    """처음 상태와 다른 칸만: {'circuit': {...}, 'code': {...}}."""
    out = {}
    for side in ("circuit", "code"):
        ch = {k: v for k, v in state[side].items() if fault["initial"][side][k] != v}
        if ch:
            out[side] = ch
    return out


# ---------------------------------------------------------------- 보여 주기

def render_code(kit_name: str, d: dict) -> str:
    """코드 쪽 값을 아두이노 스케치로."""
    if kit_name == "led":
        return (f"void setup() {{\n  pinMode({d['mode_pin']}, {d['mode']});\n}}\n\n"
                f"void loop() {{\n  digitalWrite({d['pin']}, {d['level']});\n}}")
    if kit_name == "buzzer":
        body = (f"tone({d['pin']}, {d['freq']});  // {NOTE_KO.get(d['freq'], '')}"
                if d["cmd"] == "tone" else f"digitalWrite({d['pin']}, {d['level']});")
        return f"void setup() {{\n}}\n\nvoid loop() {{\n  {body}\n}}"
    if kit_name == "motor":
        body = (f"analogWrite({d['pin']}, {d['speed']});"
                if d["cmd"] == "analogWrite" else f"digitalWrite({d['pin']}, HIGH);")
        return (f"void setup() {{\n  pinMode({d['mode_pin']}, OUTPUT);\n}}\n\n"
                f"void loop() {{\n  {body}\n}}")
    if kit_name == "light":
        return (f"void setup() {{\n  pinMode({d['mode_pin']}, OUTPUT);\n}}\n\n"
                f"void loop() {{\n  int light = {d['read_cmd']}({d['read_pin']});\n"
                f"  if (light {d['op']} {d['threshold']}) digitalWrite({d['pin']}, HIGH);\n"
                f"  else digitalWrite({d['pin']}, LOW);\n}}")
    raise KeyError(kit_name)


def describe_side(kit_name: str, side: str, values: dict) -> str:
    kit = KITS[kit_name]
    parts = []
    for s in kit.slots(side):
        v = values[s.key]
        if s.key in ("resistor", "divider"):
            v = "선(저항 없음)" if v == 0 else f"{v}Ω"
        parts.append(f"{s.label} {v}")
    return " · ".join(parts)


# ---------------------------------------------------------------- 측정기

def _pin_volts(kit_name: str, d: dict, pin: int, light: str = "낮") -> tuple:
    if kit_name == "led":
        if d["pin"] == pin and d["level"] == "HIGH":
            if d["mode"] == "OUTPUT" and d["mode_pin"] == pin:
                return BOARD_V, "HIGH"
            return 0.0, "pinMode(OUTPUT)이 없어 신호가 거의 없어요"
        return 0.0, ""
    if kit_name == "buzzer":
        if d["pin"] != pin:
            return 0.0, ""
        if d["cmd"] == "tone":
            return BOARD_V / 2, f"떨리는 소리 신호({d['freq']}Hz) 평균"
        return (BOARD_V, "HIGH") if d["level"] == "HIGH" else (0.0, "LOW")
    if kit_name == "motor":
        if d["pin"] != pin:
            return 0.0, ""
        if d["mode_pin"] != pin:
            return 0.0, "pinMode(OUTPUT)이 없어 신호가 거의 없어요"
        if d["cmd"] == "digitalWrite":
            return BOARD_V, "HIGH"
        if pin in PWM_PINS:
            return round(BOARD_V * d["speed"] / 255, 2), f"PWM 평균 (속도 {d['speed']})"
        return (BOARD_V if d["speed"] >= 128 else 0.0), "~ 핀이 아니라 켜기·끄기만 돼요"
    if kit_name == "light":
        return 0.0, ""  # 펌프 핀은 측정 시점 상태에 따라 다르다 → measure()에서 처리
    raise KeyError(kit_name)


def measure(fault: dict, state: dict, point: str, light: str = "낮") -> dict:
    """측정기를 한 점에 댄다. point: 'D2'~'D7' · 'A0'~'A2' · '5V' · 'GND' · '부품+' · '부품-'.

    돌려주는 값: {'point', 'volts', 'note'}. 판 위의 측정기 숫자와 짝 봇 대사("D5에 대 보니 5V야")에 쓴다.
    """
    kit_name = fault["kit"]
    c, d = state["circuit"], state["code"]
    if point == "5V":
        return {"point": point, "volts": BOARD_V, "note": ""}
    if point == "GND":
        return {"point": point, "volts": 0.0, "note": ""}

    def pin_v(pin: int):
        if kit_name == "light":
            v = evaluate_state(fault, state)
            ok_code = v.cols["code"]
            reading = light_reading(c["divider"], LDR_DAY if light == "낮" else LDR_NIGHT)
            on = ok_code and _cmp(reading, d["op"], d["threshold"]) and d["pin"] == pin
            return (BOARD_V, f"{light}: 펌프 켜짐") if on else (0.0, f"{light}: 펌프 꺼짐")
        return _pin_volts(kit_name, d, pin, light)

    if point in PINS_D:
        volts, note = pin_v(int(point[1:]))
        return {"point": point, "volts": volts, "note": note}
    if point in PINS_A:
        if kit_name == "light" and c["sensor"] == point:
            ldr = LDR_DAY if light == "낮" else LDR_NIGHT
            volts = round(BOARD_V * c["divider"] / (c["divider"] + ldr), 2)
            return {"point": point, "volts": volts, "note": f"{light} 밝기 {light_reading(c['divider'], ldr)}"}
        return {"point": point, "volts": 0.0, "note": "센서가 꽂혀 있지 않아요"}

    if point in ("부품+", "부품-"):
        orient_key = {"led": "led", "buzzer": "buzzer", "motor": "motor", "light": "pump"}[kit_name]
        wire = c["wire"]
        src = 0.0 if wire == "없음" else pin_v(_pin_num(wire))[0]
        closed = c["gnd"] == "GND"
        forward = c[orient_key] == "바로"
        drop = LED_DROP if kit_name == "led" else 0.0
        if kit_name == "led" and c["resistor"] == 0:
            drop = min(drop, src)
        if src == 0.0:
            plus = minus = 0.0
        elif forward and closed:
            plus, minus = (min(src, drop) if kit_name == "led" else src), 0.0
        elif forward:  # GND 빠짐: 전류가 안 흐르니 아래쪽 다리도 0V가 아니다
            plus, minus = src, max(src - drop, 0.0)
        elif closed:   # 거꾸로: + 자리에 와야 할 전압이 - 다리에 와 있다
            plus, minus = 0.0, src
        else:
            plus, minus = (0.0 if kit_name == "led" else src), src
        volts = plus if point == "부품+" else minus
        note = "" if wire != "없음" else "선이 빠져 있어요"
        return {"point": point, "volts": round(volts, 2), "note": note}
    raise ValueError(f"측정할 수 없는 곳: {point}")
