"""고장 JSON의 모양과 검증.

고장 하나(doroland.fault/1):

{
  "schema": "doroland.fault/1",
  "id": "wheel-3-10",
  "machine": "wheel" | "coaster" | "harmonia",
  "stage": 1~3,
  "kit": "led" | "buzzer" | "motor" | "light",      # 기계·단계가 정한다 (CATALOG)
  "star": 1~3,
  "title": "관람차 3번 줄 마지막 전구",
  "cause": "바닷바람에 선 하나가 헐거워져 다시 꽂다가 잘못 연결된 곳",
  "concepts": ["디지털 출력", "LED 방향"],             # 결과 카드에 나오는 개념 태그
  "concept_ids": ["digital", "led-direction"],
  "goal": {"target_freq": 262},                        # 키트마다 다름(없으면 {})
  "initial":  {"circuit": {칸: 값, ...}, "code": {칸: 값, ...}},   # 키트의 모든 칸
  "editable": {"circuit": {칸: [고를 수 있는 값...]}, "code": {...}},  # 판에 칩으로 나오는 칸만
  "answer":   {"circuit": {칸: 값}, "code": {칸: 값}},             # 정답 하나(바꾸는 칸만)
  "native": [{"when": "stuck", "color": "초록", "toward": "circuit.led"}, ...],
  "fields": {"circuit": "M", "code": "C"},             # 자리마다 오르는 능력치 분야 (M 메이킹 · C 컴퓨팅 · I AI · D 디지털)
  "hintSteps": ["어디를 볼지", "무엇이 틀렸는지", "답에 가까운 말"],   # 힌트 3단계 (연 수만큼 등급 S·A·B)
  "source": "prototype" | "template:..." | "llm:claude-opus-5-5",
  "notes": "선택"
}
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from . import sim

SCHEMA_ID = "doroland.fault/1"
FILE_SCHEMA_ID = "doroland.faults/1"

MACHINES = {"wheel": "관람차", "coaster": "롤러코스터", "harmonia": "하모니아"}

CONCEPTS = {
    "digital": "디지털 출력",
    "led-direction": "LED 방향",
    "resistor": "저항",
    "gnd": "회로 닫기(GND)",
    "tone": "tone()·주파수",
    "pwm": "PWM 모터",
    "light-sensor": "조도 센서(analogRead)",
}

# 능력치 분야 (프로토타입/faults/rules.json 과 같은 네 칸). 아두이노 판은 회로 자리 = 메이킹, 코드 자리 = 컴퓨팅
FIELD_IDS = ("M", "C", "I", "D")
DEFAULT_FIELDS = {"circuit": "M", "code": "C"}
HINT_MAX = 120  # 힌트 한 줄 길이 상한 (화면 묶음 검사와 같게)

# 기계 · 단계 → (키트, 이 단계에서 다시 쓰는 개념). 기획/17 5절 표에서 지금 판으로 만들 수 있는 것만.
CATALOG = {
    ("wheel", 1): ("led", ("digital", "led-direction", "resistor", "gnd")),
    ("wheel", 2): ("motor", ("pwm", "gnd")),
    ("wheel", 3): ("light", ("light-sensor",)),
    ("coaster", 1): ("led", ("digital", "led-direction", "resistor", "gnd")),
    ("coaster", 2): ("motor", ("pwm", "gnd")),
    ("harmonia", 1): ("buzzer", ("tone", "gnd")),
}
# 아직 틀이 없는 칸(기획/17 표에는 있음): 롤러코스터 3단계(여러 출력·반복), 하모니아 2단계(배열·반복)·3단계(여러 출력)

NATIVE_WHEN = ("idle", "stuck", "test_wrong", "solved")
NATIVE_COLORS = ("하늘", "초록", "노랑", "흰색")  # 평온·호기심·긴장·조화. 빨강·보라 금지(SPEC 7-2)

MAX_SPACE = 200_000  # 만질 수 있는 칩 조합 상한(이보다 크면 판이 너무 복잡하고 검사도 느려진다)

_ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,63}$")


class FaultError(ValueError):
    """고장 JSON 모양이 틀림. errors에 한 줄씩."""

    def __init__(self, errors: list):
        super().__init__("; ".join(errors))
        self.errors = errors


def kit_for(machine: str, stage: int) -> str:
    try:
        return CATALOG[(machine, stage)][0]
    except KeyError:
        raise FaultError([f"{MACHINES.get(machine, machine)} {stage}단계는 아직 고장 틀이 없어요"]) from None


def concepts_for(machine: str, stage: int) -> tuple:
    return CATALOG[(machine, stage)][1]


def _short(label: str) -> str:
    return label.split("(")[0].strip()


def _fit(text: str) -> str:
    return text if len(text) <= HINT_MAX else text[: HINT_MAX - 1] + "…"


def hint_steps(fault: dict) -> list:
    """정답(answer)에서 힌트 3단계를 만든다 (틀 힌트): ① 어디를 볼지 ② 무엇이 틀렸는지 ③ 답에 가까운 말."""
    kit = sim.KITS[fault["kit"]]
    changed = [(side, k, v) for side in ("circuit", "code") for k, v in fault.get("answer", {}).get(side, {}).items()
               if v != fault["initial"][side][k]]
    side_ko = {"circuit": "회로 쪽", "code": "코드 쪽"}
    sides = []
    for side, _, _ in changed:
        if side_ko[side] not in sides:
            sides.append(side_ko[side])
    first = _short(kit.slot(changed[0][0], changed[0][1]).label) if changed else "판"
    h1 = f"{'과 '.join(sides) or '판'}을 차례로 살펴봐요. '{first}' 칸부터 보면 좋아요."
    h2 = " ".join(f"'{_short(kit.slot(s, k).label)}' 칸 값({fault['initial'][s][k]})이 맞지 않아요." for s, k, _ in changed)
    h3 = " ".join(f"'{_short(kit.slot(s, k).label)}' 칸을 '{v}'에 맞춰 봐요." for s, k, v in changed)
    return [_fit(h1), _fit(h2 or "시험 기록에서 처음 멈춘 칸을 봐요."), _fit(h3 or "멈춘 칸의 값을 바꿔 봐요.")]


def validate(fault: dict) -> list:
    """틀린 곳 목록(비면 통과)."""
    e: list = []
    if not isinstance(fault, dict):
        return ["고장은 JSON 객체여야 해요"]
    if fault.get("schema") != SCHEMA_ID:
        e.append(f"schema는 '{SCHEMA_ID}'여야 해요")
    fid = fault.get("id")
    if not isinstance(fid, str) or not _ID_RE.match(fid):
        e.append("id는 영어 소문자·숫자·- 로 2~64자")
    machine, stage, star = fault.get("machine"), fault.get("stage"), fault.get("star")
    if machine not in MACHINES:
        e.append(f"machine은 {list(MACHINES)} 중 하나")
    if stage not in (1, 2, 3):
        e.append("stage는 1~3")
    if star not in (1, 2, 3):
        e.append("star는 1~3")
    kit_name = fault.get("kit")
    if machine in MACHINES and stage in (1, 2, 3):
        expected = CATALOG.get((machine, stage), (None,))[0]
        if expected is None:
            e.append(f"{MACHINES[machine]} {stage}단계는 아직 고장 틀이 없어요")
        elif kit_name != expected:
            e.append(f"{MACHINES[machine]} {stage}단계의 키트는 '{expected}'예요")
    for k, limit in (("title", 40), ("cause", 80)):
        v = fault.get(k)
        if not isinstance(v, str) or not v.strip():
            e.append(f"{k}가 비어 있어요")
        elif len(v) > limit:
            e.append(f"{k}는 {limit}자 이하")
    if not isinstance(fault.get("concepts"), list) or not all(isinstance(x, str) for x in fault.get("concepts", [])):
        e.append("concepts는 글자 목록")
    cids = fault.get("concept_ids", [])
    if not isinstance(cids, list) or any(c not in CONCEPTS for c in cids):
        e.append(f"concept_ids는 {list(CONCEPTS)} 중에서")
    # 바깥 학습 레벨은 고장에 담지 않는다 (기획/24). 능력치 분야 · 힌트 3단계는 꼭 있어야
    if "level" in fault:
        e.append("level은 쓰지 않아요 (고장은 바깥 학습 레벨과 떨어져 있어요)")
    fields = fault.get("fields")
    if not isinstance(fields, dict) or set(fields) != {"circuit", "code"} or any(v not in FIELD_IDS for v in fields.values()):
        e.append(f"fields는 {{'circuit': 분야, 'code': 분야}} (분야는 {FIELD_IDS} 중 하나)")
    steps = fault.get("hintSteps")
    if not (isinstance(steps, list) and len(steps) == 3
            and all(isinstance(h, str) and h.strip() and len(h) <= HINT_MAX for h in steps)):
        e.append(f"hintSteps는 글 3개 ({HINT_MAX}자 이하)")
    if isinstance(fault.get("hints"), list):
        e.append("힌트 3단계는 hints가 아니라 hintSteps")
    if e or kit_name not in sim.KITS:
        if kit_name not in sim.KITS:
            e.append(f"kit은 {list(sim.KITS)} 중 하나")
        return e

    kit = sim.KITS[kit_name]

    # goal
    goal = fault.get("goal", {})
    if not isinstance(goal, dict):
        e.append("goal은 객체")
    else:
        for k, v in goal.items():
            if k not in kit.goal_defaults:
                e.append(f"goal.{k}는 {kit_name} 키트에 없어요")
        g = {**kit.goal_defaults, **goal}
        if kit_name == "buzzer" and g.get("target_freq") not in kit.slot("code", "freq").domain:
            e.append("goal.target_freq는 tone 주파수 칸에 있는 값")
        if kit_name == "motor":
            lo, hi = g.get("speed_min"), g.get("speed_max")
            if not (isinstance(lo, int) and isinstance(hi, int) and 0 < lo < hi <= 255):
                e.append("goal.speed_min < speed_max (1~255 정수)")

    # initial: 키트의 모든 칸, 값은 그 칸의 범위 안
    initial = fault.get("initial")
    if not isinstance(initial, dict):
        return e + ["initial이 없어요"]
    for side in ("circuit", "code"):
        vals = initial.get(side)
        if not isinstance(vals, dict):
            e.append(f"initial.{side}가 없어요")
            continue
        want = set(kit.keys(side))
        if set(vals) != want:
            missing, extra = want - set(vals), set(vals) - want
            if missing:
                e.append(f"initial.{side}에 빠진 칸: {sorted(missing)}")
            if extra:
                e.append(f"initial.{side}에 없는 칸: {sorted(extra)}")
        for k, v in vals.items():
            if k in want and v not in kit.slot(side, k).domain:
                e.append(f"initial.{side}.{k} = {v!r}는 고를 수 없는 값")
    if e:
        return e

    # editable: 칸은 그쪽 키트 칸, 선택지는 2~8개·겹치지 않음·범위 안·처음 값 포함
    editable = fault.get("editable")
    if not isinstance(editable, dict):
        return e + ["editable이 없어요"]
    n_edit = 0
    for side in ("circuit", "code"):
        ed = editable.get(side, {})
        if not isinstance(ed, dict):
            e.append(f"editable.{side}는 객체")
            continue
        for k, opts in ed.items():
            n_edit += 1
            if k not in kit.keys(side):
                e.append(f"editable.{side}.{k}는 {side} 쪽 칸이 아니에요")
                continue
            dom = kit.slot(side, k).domain
            if not isinstance(opts, list) or not 2 <= len(opts) <= 8:
                e.append(f"editable.{side}.{k} 선택지는 2~8개")
                continue
            if len(set(map(repr, opts))) != len(opts):
                e.append(f"editable.{side}.{k} 선택지가 겹쳐요")
            bad = [o for o in opts if o not in dom]
            if bad:
                e.append(f"editable.{side}.{k}에 고를 수 없는 값 {bad}")
            if initial[side][k] not in opts:
                e.append(f"editable.{side}.{k} 선택지에 처음 값 {initial[side][k]!r}이 없어요")
    if n_edit == 0:
        e.append("만질 수 있는 칸이 하나도 없어요")
    if e:
        return e
    if sim.space_size(fault) > MAX_SPACE:
        e.append(f"칩 조합이 {sim.space_size(fault):,}개로 너무 많아요(상한 {MAX_SPACE:,})")

    # answer: 만질 수 있는 칸만, 선택지 안의 값, 적어도 하나는 바뀜
    answer = fault.get("answer")
    if not isinstance(answer, dict):
        return e + ["answer가 없어요"]
    changed = 0
    for side, ch in answer.items():
        if side not in ("circuit", "code") or not isinstance(ch, dict):
            e.append(f"answer.{side}는 circuit/code 객체")
            continue
        for k, v in ch.items():
            opts = editable.get(side, {}).get(k)
            if opts is None:
                e.append(f"answer.{side}.{k}는 만질 수 없는 칸")
            elif v not in opts:
                e.append(f"answer.{side}.{k} = {v!r}는 선택지에 없어요")
            elif v != initial[side][k]:
                changed += 1
    if changed == 0:
        e.append("answer가 처음 상태에서 아무것도 바꾸지 않아요")

    # native: 색으로만(말 없음)
    native = fault.get("native", [])
    if not isinstance(native, list):
        e.append("native는 목록")
    else:
        for i, n in enumerate(native):
            if not isinstance(n, dict):
                e.append(f"native[{i}]는 객체")
                continue
            extra = set(n) - {"when", "color", "toward"}
            if extra:
                e.append(f"native[{i}]에 쓸 수 없는 칸 {sorted(extra)} (네이티는 말하지 않아요)")
            if n.get("when") not in NATIVE_WHEN:
                e.append(f"native[{i}].when은 {NATIVE_WHEN} 중 하나")
            if n.get("color") not in NATIVE_COLORS:
                e.append(f"native[{i}].color는 {NATIVE_COLORS} 중 하나")
            t = n.get("toward")
            if t:
                side, _, key = str(t).partition(".")
                if side not in ("circuit", "code") or key not in kit.keys(side):
                    e.append(f"native[{i}].toward '{t}'는 'circuit.칸' 또는 'code.칸'")
    if not isinstance(fault.get("source", ""), str):
        e.append("source는 글자")
    return e


def check(fault: dict) -> dict:
    errs = validate(fault)
    if errs:
        raise FaultError(errs)
    return fault


def coerce(kit_name: str, side: str, key: str, raw):
    """글자로 온 값('5', 'D3', '220')을 그 칸의 진짜 값으로. 못 찾으면 ValueError."""
    dom = sim.KITS[kit_name].slot(side, key).domain
    if raw in dom:
        return raw
    s = str(raw).strip()
    for d in dom:
        if str(d) == s:
            return d
    raise ValueError(f"{side}.{key}에 '{raw}'는 고를 수 없는 값 (가능: {list(dom)})")


def load(path) -> dict:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def dump(obj, path) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
        f.write("\n")


def board_entry(fault: dict) -> dict:
    """전광판·대시보드용 짧은 줄(프로토타입 SPEC 4-1 faultsToday 모양)."""
    return {"id": fault["id"], "machine": fault["machine"], "title": fault["title"],
            "star": fault["star"], "status": "open", "seat": fault["machine"]}
