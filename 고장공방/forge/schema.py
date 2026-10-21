"""고장 JSON의 모양과 검증 — v2(doroland.fault/2)가 기본, v1은 읽어서 올린다.

v2 = 프로토타입 SPEC 13-1 그대로. 프로토타입(faults.js)·서버·공방이 **같은 JSON**을 읽는다.

{
  "schema": "doroland.fault/2",
  "id": "wheel-night-light",
  "machine": "wheel" | "coaster" | "harmonia" | "safari" | "tree" | "stage",
  "place": "관람차 언덕",
  "stage": 1~3, "star": 1~3,
  "kit": "led" | "buzzer" | "light" | "ir" | "sonar",
  "level": 0~8,                       # DLS 레벨. 0 = 레벨 없음(옛 고장)
  "concept": {"id", "name", "dimc", "card": {"title", "line", "pic"}},
  "title", "cause",
  "scene": {"label": "지금은 밤이에요 · 빛 값 120", "light": 120},   # 가상 시험 환경
  "initial":  {"circuit": {칸: 값}, "code": {칸: 값}},              # 키트의 모든 칸(camelCase, SPEC 13-1-1)
  "editable": {"circuit": {칸: [값…]}, "code": {칸: [값…]}},        # 칩으로 나오는 칸만, 2~8개, 처음 값 포함
  "answers":  [{"label": "…", "set": {"circuit": {…}, "code": {…}}}],
  "native":   [{"when", "color", "toward": "circuit.칸|code.칸"}],
  "author":   {"kind": "company" | "ai" | "kid", "name": ""},
  "source": "prototype" | "template:…" | "llm:claude-opus-5-5",
  "practice": false, "legacy": false,
  "line", "bulb", "signal": 선택(섬에서 켜지는 자리), "notes": 선택
}

v1(doroland.fault/1, snake_case 칸 wire/gnd/led/mode_pin/pin, answer 하나)은 `upgrade_v1()`로 읽는다.
옛 키트(led·buzzer)는 판정기(judge.mjs)가 없을 때 `to_v1()`로 내려 파이썬 sim으로 판정한다.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from . import sim

SCHEMA_V1 = "doroland.fault/1"
FILE_SCHEMA_ID = "doroland.faults/1"

MACHINES_V1 = {"wheel": "관람차", "coaster": "롤러코스터", "harmonia": "하모니아"}

CONCEPTS_V1 = {
    "digital": "디지털 출력",
    "led-direction": "LED 방향",
    "resistor": "저항",
    "gnd": "회로 닫기(GND)",
    "tone": "tone()·주파수",
    "pwm": "PWM 모터",
    "light-sensor": "조도 센서(analogRead)",
}

# 기계 · 단계 → (키트, 이 단계에서 다시 쓰는 수업 개념). 기획/17 5절 표에서 지금 판으로 만들 수 있는 것만.
CATALOG_V1 = {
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
        return CATALOG_V1[(machine, stage)][0]
    except KeyError:
        raise FaultError([f"{MACHINES.get(machine, machine)} {stage}단계는 아직 옛(v1) 고장 틀이 없어요"]) from None


def concepts_for(machine: str, stage: int) -> tuple:
    return CATALOG_V1[(machine, stage)][1]


def validate_v1(fault: dict) -> list:
    """v1 고장의 틀린 곳 목록(비면 통과). 옛 템플릿·AI 초안이 안에서 쓴다."""
    e: list = []
    if not isinstance(fault, dict):
        return ["고장은 JSON 객체여야 해요"]
    if fault.get("schema") != SCHEMA_V1:
        e.append(f"schema는 '{SCHEMA_V1}'여야 해요")
    fid = fault.get("id")
    if not isinstance(fid, str) or not _ID_RE.match(fid):
        e.append("id는 영어 소문자·숫자·- 로 2~64자")
    machine, stage, star = fault.get("machine"), fault.get("stage"), fault.get("star")
    if machine not in MACHINES_V1:
        e.append(f"machine은 {list(MACHINES_V1)} 중 하나")
    if stage not in (1, 2, 3):
        e.append("stage는 1~3")
    if star not in (1, 2, 3):
        e.append("star는 1~3")
    kit_name = fault.get("kit")
    if machine in MACHINES_V1 and stage in (1, 2, 3):
        expected = CATALOG_V1.get((machine, stage), (None,))[0]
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
    if not isinstance(cids, list) or any(c not in CONCEPTS_V1 for c in cids):
        e.append(f"concept_ids는 {list(CONCEPTS_V1)} 중에서")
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


# ================================================================ v2 (doroland.fault/2, SPEC 13-1)

SCHEMA_ID = "doroland.fault/2"
FILE_SCHEMA_ID2 = "doroland.faults/2"

MACHINES = {"wheel": "관람차", "coaster": "롤러코스터", "harmonia": "하모니아",
            "safari": "사파리 도로 카", "tree": "홀로그램 고목", "stage": "그랜드 스테이지"}

KITS2 = ("led", "buzzer", "light", "ir", "sonar")
LEGACY_KITS = ("led", "buzzer")
AUTHOR_KINDS = ("company", "ai", "kid")
AUTHOR_KO = {"company": "회사", "ai": "AI", "kid": "아이"}

_PD = ("D2", "D3", "D4", "D5", "D6", "D7")
_PN = (2, 3, 4, 5, 6, 7)
_GNDW = (None, "GND")
_FLIP = (False, True)
_ACT = ("켜기", "끄기")

# 키트 → 쪽 → 칸 → 고를 수 있는 값 (SPEC 13-1-1, 이 이름이 유일한 이름이다)
SLOTS2 = {
    "led": {
        "circuit": {"wirePin": _PD, "gndWire": _GNDW, "partFlip": _FLIP, "resistor": (100, 220, 10000)},
        "code": {"modePin": _PN, "mode": ("OUTPUT", "INPUT"), "cmd": ("digitalWrite", "tone"), "writePin": _PN,
                 "level": ("HIGH", "LOW")},
    },
    "light": {
        "circuit": {"sensorPin": ("A0", "A1"), "ledPin": _PD, "gndWire": _GNDW, "partFlip": _FLIP,
                    "resistor": (100, 220, 10000)},
        "code": {"readPin": ("A0", "A1"), "cmp": ("<", ">"), "threshold": (100, 300, 600, 900), "outPin": _PN,
                 "onAct": _ACT, "offAct": _ACT},
    },
    "ir": {
        "circuit": {"sensorPin": _PD, "ledPin": _PD, "gndWire": _GNDW, "partFlip": _FLIP, "resistor": (100, 220, 10000)},
        "code": {"readPin": _PN, "when": ("감지됨", "안 됨"), "outPin": _PN, "onAct": _ACT, "offAct": _ACT},
    },
    "sonar": {
        "circuit": {"sensorPin": _PD, "buzzerPin": _PD, "gndWire": _GNDW, "partFlip": _FLIP},
        "code": {"readPin": _PN, "cmp": ("<", ">"), "dist": (5, 10, 20, 40), "outPin": _PN, "note": (196, 262, 330, 440)},
    },
}
SLOTS2["buzzer"] = {"circuit": SLOTS2["led"]["circuit"],  # 옛 키트 둘은 회로 칸이 같고, 부저만 주파수 칸이 더 있다
                    "code": {**SLOTS2["led"]["code"], "freq": (196, 262, 330, 440)}}

# 값 맞추기 칸(★3 추정에 쓴다)
VALUE_KEYS = {"resistor", "freq", "threshold", "dist", "note"}

SLOT_KO = {
    "wirePin": "선 핀", "gndWire": "GND 선", "partFlip": "부품 거꾸로", "resistor": "저항",
    "modePin": "pinMode 핀", "mode": "pinMode 방향", "cmd": "명령", "writePin": "쓰는 핀", "level": "값",
    "freq": "주파수", "sensorPin": "센서 선", "ledPin": "LED 선", "buzzerPin": "부저 선", "readPin": "읽는 핀",
    "cmp": "비교", "threshold": "기준값", "outPin": "켜는 핀", "onAct": "그러면", "offAct": "아니면",
    "when": "감지", "dist": "거리(cm)", "note": "음",
}

# 개념 표 — 수업에서 배우는 개념 하나 = 도감 카드 하나 (기획/21 · SPEC 13-1). 카드 글은 해요체.
CONCEPTS = {
    "digital-output": {"name": "디지털 출력", "dimc": "메이킹", "level": 0,
                       "card": {"title": "핀으로 켜고 끄기", "line": "pinMode로 핀을 정하고 digitalWrite로 HIGH를 보내면 불이 켜져요.", "pic": "led"}},
    "circuit-close": {"name": "회로 닫기(GND)", "dimc": "메이킹", "level": 0,
                      "card": {"title": "전기가 도는 길", "line": "선이 핀에서 나가 GND로 돌아와야 불이 켜져요.", "pic": "led"}},
    "tone-frequency": {"name": "tone()과 주파수", "dimc": "메이킹", "level": 0,
                       "card": {"title": "떨림이 소리가 돼요", "line": "tone(핀, 262)은 1초에 262번 떨어서 도 소리를 내요.", "pic": "buzzer"}},
    "ultrasonic": {"name": "초음파로 거리 재기", "dimc": "메이킹", "level": 1,
              "card": {"title": "소리로 재는 거리",
                       "line": "초음파 센서는 소리가 되돌아오는 시간으로 거리를 재요. 가까울수록 숫자가 작아요.", "pic": "sonar"}},
    "light-sensor": {"name": "조도센서 회로", "dimc": "메이킹", "level": 3,
                     "card": {"title": "빛을 재는 눈",
                              "line": "조도센서는 밝을수록 큰 숫자를 줘요. 숫자가 작아지면 밤이에요.", "pic": "light"}},
    "ir-condition": {"name": "적외선 센서와 조건문", "dimc": "컴퓨팅", "level": 5,
                  "card": {"title": "보이지 않는 빛",
                           "line": "적외선 센서는 앞에 무언가 있으면 '감지됨'을 알려요. 감지되면 켜고, 아니면 꺼요.", "pic": "ir"}},
}

# 기계 · 단계 → 틀 (레벨 기준). template=False면 아직 만들 수 있는 틀이 없다.
CATALOG = {
    ("wheel", 1): {"kit": "light", "level": 3, "concept": "light-sensor", "place": "관람차 언덕", "template": True},
    ("coaster", 1): {"kit": "ir", "level": 5, "concept": "ir-condition", "place": "정비동", "template": True},
    ("harmonia", 1): {"kit": "sonar", "level": 1, "concept": "ultrasonic", "place": "중앙 광장", "template": True},
    ("safari", 1): {"kit": "ir", "level": 5, "concept": "ir-condition", "place": "운전면허 시험장", "template": True},
    ("tree", 1): {"kit": "light", "level": 7, "concept": "light-sensor", "place": "홀로그램 고목", "template": False},
}
# 옛 키트(level 0 '기본 회로') — v1 템플릿·AI 초안으로 만들고 v2로 올린다
LEGACY_CATALOG = {"wheel": ("led", "관람차 언덕"), "coaster": ("led", "정비동"), "harmonia": ("buzzer", "중앙 광장")}


def concept_obj(cid: str) -> dict:
    c = CONCEPTS[cid]
    return {"id": cid, "name": c["name"], "dimc": c["dimc"], "card": dict(c["card"])}


def catalog_entry(machine: str, stage: int, level: int | None = None) -> dict:
    """요청 → 틀 하나. level 0 = 옛 키트. 없으면 FaultError(사람 말 한 줄)."""
    name = MACHINES.get(machine, machine)
    if level == 0:
        if machine not in LEGACY_CATALOG:
            raise FaultError([f"{name}에는 옛(레벨 0) 기본 회로 틀이 없어요"])
        kit, place = LEGACY_CATALOG[machine]
        concept = "tone-frequency" if kit == "buzzer" else "digital-output"
        return {"kit": kit, "level": 0, "concept": concept, "place": place, "template": True, "legacy": True}
    ent = CATALOG.get((machine, stage))
    if ent is None:
        raise FaultError([f"{name} {stage}단계는 아직 고장 틀이 없어요"])
    if level is not None and level != ent["level"]:
        raise FaultError([f"{name} {stage}단계는 레벨 {ent['level']} 개념({CONCEPTS[ent['concept']]['name']})이에요"])
    if not ent["template"]:
        raise FaultError([f"{name} {stage}단계(레벨 {ent['level']} {CONCEPTS[ent['concept']]['name']})는 아직 고장 틀이 없어요"])
    return dict(ent)


def _is(v, dom) -> bool:
    """값이 고를 수 있는 값인가(True와 1, False와 0을 구분한다)."""
    return any(type(v) is type(d) and v == d for d in dom)


def is_v1(fault) -> bool:
    return isinstance(fault, dict) and fault.get("schema") == SCHEMA_V1


def validate(fault: dict) -> list:
    """틀린 곳 목록(비면 통과). v2가 기본, v1 파일은 v1 규칙으로 본다."""
    if is_v1(fault):
        return validate_v1(fault)
    return validate_v2(fault)


def validate_v2(fault: dict) -> list:
    e: list = []
    if not isinstance(fault, dict):
        return ["고장은 JSON 객체여야 해요"]
    if fault.get("schema") != SCHEMA_ID:
        e.append(f"schema는 '{SCHEMA_ID}'여야 해요")
    fid = fault.get("id")
    if not isinstance(fid, str) or not _ID_RE.match(fid):
        e.append("id는 영어 소문자·숫자·- 로 2~64자")
    if fault.get("machine") not in MACHINES:
        e.append(f"machine은 {list(MACHINES)} 중 하나")
    if fault.get("stage") not in (1, 2, 3):
        e.append("stage는 1~3")
    if fault.get("star") not in (1, 2, 3):
        e.append("star는 1~3")
    kit = fault.get("kit")
    if kit not in KITS2:
        e.append(f"kit은 {list(KITS2)} 중 하나")
    lv = fault.get("level")
    if not isinstance(lv, int) or isinstance(lv, bool) or not 0 <= lv <= 8:
        e.append("level은 0~8 (0 = 레벨 없음)")
    c = fault.get("concept")
    if not isinstance(c, dict) or not all(isinstance(c.get(k), str) and c.get(k) for k in ("id", "name", "dimc")):
        e.append("concept는 {id, name, dimc, card}")
    elif c.get("dimc") not in ("디지털", "AI", "메이킹", "컴퓨팅"):
        e.append("concept.dimc는 디지털·AI·메이킹·컴퓨팅 중 하나")
    elif "card" in c and not (isinstance(c["card"], dict)
                              and all(isinstance(c["card"].get(k), str) for k in ("title", "line", "pic"))):
        e.append("concept.card는 {title, line, pic}")
    for k, limit in (("title", 40), ("cause", 80), ("place", 20)):
        v = fault.get(k)
        if not isinstance(v, str) or not v.strip():
            e.append(f"{k}가 비어 있어요")
        elif len(v) > limit:
            e.append(f"{k}는 {limit}자 이하")
    if not isinstance(fault.get("scene", {}), dict):
        e.append("scene은 객체")
    a = fault.get("author")
    if not isinstance(a, dict) or a.get("kind") not in AUTHOR_KINDS or not isinstance(a.get("name", ""), str):
        e.append(f"author는 {{kind: {'|'.join(AUTHOR_KINDS)}, name}}")
    for k in ("practice", "legacy"):
        if not isinstance(fault.get(k, False), bool):
            e.append(f"{k}는 true/false")
    if e:
        return e

    slots = SLOTS2[kit]
    initial = fault.get("initial")
    if not isinstance(initial, dict):
        return ["initial이 없어요"]
    for side in ("circuit", "code"):
        vals = initial.get(side)
        if not isinstance(vals, dict):
            e.append(f"initial.{side}가 없어요")
            continue
        want = set(slots[side])
        if set(vals) != want:
            if want - set(vals):
                e.append(f"initial.{side}에 빠진 칸: {sorted(want - set(vals))}")
            if set(vals) - want:
                e.append(f"initial.{side}에 없는 칸: {sorted(set(vals) - want)}")
        for k, v in vals.items():
            if k in want and not _is(v, slots[side][k]):
                e.append(f"initial.{side}.{k} = {v!r}는 고를 수 없는 값")
    if e:
        return e

    editable = fault.get("editable")
    if not isinstance(editable, dict):
        return ["editable이 없어요"]
    n_edit = 0
    for side in ("circuit", "code"):
        ed = editable.get(side, {})
        if not isinstance(ed, dict):
            e.append(f"editable.{side}는 객체")
            continue
        for k, opts in ed.items():
            n_edit += 1
            if k not in slots[side]:
                e.append(f"editable.{side}.{k}는 {side} 쪽 칸이 아니에요")
                continue
            if not isinstance(opts, list) or not 2 <= len(opts) <= 8:
                e.append(f"editable.{side}.{k} 선택지는 2~8개")
                continue
            if len(set(map(repr, opts))) != len(opts):
                e.append(f"editable.{side}.{k} 선택지가 겹쳐요")
            bad = [o for o in opts if not _is(o, slots[side][k])]
            if bad:
                e.append(f"editable.{side}.{k}에 고를 수 없는 값 {bad}")
            if not _is(initial[side][k], opts):
                e.append(f"editable.{side}.{k} 선택지에 처음 값 {initial[side][k]!r}이 없어요")
    if not 1 <= n_edit <= 8:
        e.append(f"칩으로 나오는 칸은 1~8개여야 해요(지금 {n_edit}개)")
    if e:
        return e

    answers = fault.get("answers")
    if not isinstance(answers, list) or not answers:
        return ["answers가 비어 있어요(정답 하나 이상)"]
    for i, ans in enumerate(answers):
        if not isinstance(ans, dict) or not isinstance(ans.get("label"), str) or not isinstance(ans.get("set"), dict):
            e.append(f"answers[{i}]는 {{label, set}}")
            continue
        changed = 0
        for side, ch in ans["set"].items():
            if side not in ("circuit", "code") or not isinstance(ch, dict):
                e.append(f"answers[{i}].set.{side}는 circuit/code 객체")
                continue
            for k, v in ch.items():
                opts = editable.get(side, {}).get(k)
                if opts is None:
                    e.append(f"answers[{i}].set.{side}.{k}는 만질 수 없는 칸")
                elif not _is(v, opts):
                    e.append(f"answers[{i}].set.{side}.{k} = {v!r}는 선택지에 없어요")
                elif not _is(v, (initial[side][k],)):
                    changed += 1
        if changed == 0:
            e.append(f"answers[{i}]가 처음 상태에서 아무것도 바꾸지 않아요")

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
                if side not in ("circuit", "code") or key not in slots.get(side, {}):
                    e.append(f"native[{i}].toward '{t}'는 'circuit.칸' 또는 'code.칸'")
    if not isinstance(fault.get("source", ""), str):
        e.append("source는 글자")
    return e


def state_after(fault: dict, answer: dict | None = None) -> dict:
    """처음 상태에 정답 하나(answers[i])를 얹은 전체 상태 {circuit, code}."""
    st = {s: dict(fault["initial"][s]) for s in ("circuit", "code")}
    for side, ch in ((answer or {}).get("set") or {}).items():
        st[side].update(ch)
    return st


def changed_cells(fault: dict, answer: dict) -> dict:
    """정답이 처음 상태에서 실제로 바꾸는 칸 {side: [key…]}."""
    out = {"circuit": [], "code": []}
    for side, ch in (answer.get("set") or {}).items():
        for k, v in ch.items():
            if not _is(v, (fault["initial"][side][k],)):
                out[side].append(k)
    return out


# ---------------------------------------------------------------- v1 ↔ v2

# 옛 개념 id → v2 개념 id (프로토타입 faults.js의 옛 고장 셋과 같은 이름)
_V1_CONCEPT = {"digital": "digital-output", "led-direction": "digital-output", "resistor": "digital-output",
               "gnd": "circuit-close", "tone": "tone-frequency", "pwm": "digital-output",
               "light-sensor": "light-sensor"}

_V1_CIRCUIT = {"wire": "wirePin", "gnd": "gndWire", "led": "partFlip", "buzzer": "partFlip", "resistor": "resistor"}
_V1_CODE = {"mode_pin": "modePin", "mode": "mode", "cmd": "cmd", "pin": "writePin", "level": "level", "freq": "freq"}
_V1_KEEP = {"led": {"circuit": ("wire", "gnd", "led", "resistor"), "code": ("mode_pin", "mode", "pin", "level")},
            "buzzer": {"circuit": ("wire", "gnd", "buzzer", "resistor"), "code": ("cmd", "pin", "level", "freq")}}


def _v1_to_v2_value(side: str, key: str, v):
    if side == "circuit" and key == "resistor" and v == 0:
        return 100  # 옛 부저 판의 '선(저항 없음)' — v2(judge.mjs)엔 0이 없어 가장 작은 100Ω으로
    if side == "circuit" and key == "gnd":
        return "GND" if v == "GND" else None
    if side == "circuit" and key in ("led", "buzzer"):
        return v == "거꾸로"
    return v


def _v2_to_v1_value(side: str, key: str, v, kit: str = "led"):
    if side == "circuit" and key == "resistor" and kit == "buzzer" and v == 100:
        return 0
    if side == "circuit" and key == "gndWire":
        return "GND" if v == "GND" else "없음"
    if side == "circuit" and key == "partFlip":
        return "거꾸로" if v else "바로"
    return v


def _up_side(side: str, vals: dict, opts: bool = False) -> dict:
    table = _V1_CIRCUIT if side == "circuit" else _V1_CODE
    out = {}
    for k, v in vals.items():
        if k not in table:
            raise FaultError([f"v1 칸 {side}.{k}는 v2에 없어요"])
        out[table[k]] = [_v1_to_v2_value(side, k, x) for x in v] if opts else _v1_to_v2_value(side, k, v)
    return out


def _down_side(kit: str, side: str, vals: dict, opts: bool = False) -> dict:
    table = _V1_CIRCUIT if side == "circuit" else _V1_CODE
    out = {}
    for k1 in _V1_KEEP[kit][side]:
        k2 = table[k1]
        if k2 in vals:
            v = vals[k2]
            out[k1] = ([_v2_to_v1_value(side, k2, x, kit) for x in v] if opts
                       else _v2_to_v1_value(side, k2, v, kit))
    return out


def _fmt(v) -> str:
    if v is True:
        return "거꾸로"
    if v is False:
        return "바로"
    if v is None:
        return "빠짐"
    return str(v)


def answer_label(answer_set: dict) -> str:
    return " + ".join(f"{SLOT_KO.get(k, k)} {_fmt(v)}" for side in ("circuit", "code")
                      for k, v in (answer_set.get(side) or {}).items())


def upgrade_v1(f1: dict) -> dict:
    """doroland.fault/1 → doroland.fault/2. 옛 키트(led·buzzer)만 올릴 수 있다(motor·옛 light는 v2에 없음).

    wire→wirePin · gnd→gndWire(없음→null) · led/buzzer '거꾸로'→partFlip true · mode_pin→modePin · pin→writePin
    · answer→answers[0] · concept_ids[0]→concept(레벨 0 '기본 회로', 이름에 옛 태그).
    """
    if not is_v1(f1):
        return f1
    kit = f1.get("kit")
    if kit not in LEGACY_KITS:
        raise FaultError([f"v1 키트 '{kit}'는 v2에 없어요(올릴 수 있는 건 led·buzzer)"])
    init = {s: _up_side(s, f1["initial"][s]) for s in ("circuit", "code")}
    code = init["code"]
    code.setdefault("modePin", code.get("writePin", 2))
    code.setdefault("mode", "OUTPUT")
    code.setdefault("cmd", "digitalWrite")
    code.setdefault("level", "HIGH")
    if kit == "buzzer":
        code.setdefault("freq", 440)
    init["code"] = {k: code[k] for k in SLOTS2[kit]["code"]}
    editable = {s: _up_side(s, f1["editable"].get(s, {}), opts=True) for s in ("circuit", "code")}
    ans_set = {s: _up_side(s, ch) for s, ch in (f1.get("answer") or {}).items()}
    # v2 범위(SPEC 13-1-1)에 맞추기: 처음 값·정답이 범위 밖이면 못 올리고, 선택지에서 범위 밖 값만 버린다
    for side in ("circuit", "code"):
        for k, v in init[side].items():
            if not _is(v, SLOTS2[kit][side][k]):
                raise FaultError([f"v1 처음 값 {side}.{k}={v!r}는 v2 범위 밖이에요"])
        for k, opts in list(editable[side].items()):
            keep = [o for o in opts if _is(o, SLOTS2[kit][side][k])]
            if len(keep) >= 2:
                editable[side][k] = keep
            else:
                del editable[side][k]
        for k, v in ans_set.get(side, {}).items():
            if k not in editable[side] or not _is(v, editable[side][k]):
                raise FaultError([f"v1 정답 {side}.{k}={v!r}는 v2 범위 밖이에요"])
    native = []
    for n in f1.get("native", []):
        n2 = {k: v for k, v in n.items() if k != "toward"}
        if n.get("toward"):
            side, _, key = n["toward"].partition(".")
            table = _V1_CIRCUIT if side == "circuit" else _V1_CODE
            n2["toward"] = f"{side}.{table.get(key, key)}"
        native.append(n2)
    place = LEGACY_CATALOG.get(f1["machine"], (kit, "중앙 광장"))[1]
    if kit == "buzzer":
        tf = (f1.get("goal") or {}).get("target_freq", 262)
        scene = {"label": f"목표 음 {tf}Hz", "note": tf}
    else:
        scene = {"label": "가상 시험 · 보드 5V"}
    ids = f1.get("concept_ids") or []
    first = ids[0] if ids else ("tone" if kit == "buzzer" else "digital")
    concept = concept_obj(_V1_CONCEPT.get(first, "digital-output"))
    tags = list(f1.get("concepts") or [])
    src = str(f1.get("source", "prototype"))
    out = {
        "schema": SCHEMA_ID, "id": f1["id"], "machine": f1["machine"], "place": place,
        "stage": f1["stage"], "star": f1["star"], "kit": kit, "level": 0, "concept": concept,
        "title": f1["title"], "cause": f1["cause"], "scene": scene,
        "initial": init, "editable": editable,
        "answers": [{"label": answer_label(ans_set) or "정답", "set": ans_set}],
        "native": native,
        "concepts": tags, "conceptIds": list(ids),  # 옛 개념 태그(결과 카드) — 프로토타입 옛 고장 파일도 concepts를 둔다
        "author": {"kind": "ai" if src.startswith("llm:") else "company", "name": ""},
        "source": src, "practice": f1["star"] == 1, "legacy": True,
    }
    if f1.get("notes"):
        out["notes"] = f1["notes"]
    return out


def to_v1(f2: dict) -> dict:
    """옛 키트 v2 → v1 (판정기가 없을 때 파이썬 sim으로 판정하려고). v1이면 그대로."""
    if is_v1(f2):
        return f2
    kit = f2["kit"]
    if kit not in LEGACY_KITS:
        raise FaultError([f"'{kit}' 키트는 파이썬 sim이 없어요 — judge.mjs로 판정해요"])
    rev = {side: {(_V1_CIRCUIT if side == "circuit" else _V1_CODE)[k]: k for k in _V1_KEEP[kit][side]}
           for side in ("circuit", "code")}
    native = []
    for n in f2.get("native", []):
        n1 = {k: v for k, v in n.items() if k != "toward"}
        if n.get("toward"):
            side, _, key = n["toward"].partition(".")
            n1["toward"] = f"{side}.{rev.get(side, {}).get(key, key)}"
        native.append(n1)
    ans = f2["answers"][0]["set"]
    answer = {s: _down_side(kit, s, ans.get(s, {})) for s in ("circuit", "code")}
    # 옛 개념 태그: upgrade_v1이 남긴 concepts·conceptIds에서 되찾고, 없으면 키트 기본값
    tags = list(f2.get("concepts") or [])
    ids = [i for i in (f2.get("conceptIds") or []) if i in CONCEPTS_V1] or [{"led": "digital", "buzzer": "tone"}[kit]]
    return {
        "schema": SCHEMA_V1, "id": f2["id"], "machine": f2["machine"], "stage": f2["stage"], "kit": kit,
        "star": f2["star"], "title": f2["title"], "cause": f2["cause"],
        "concepts": tags or [f2["concept"]["name"]], "concept_ids": ids,
        "goal": {"target_freq": f2.get("scene", {}).get("note", 262)} if kit == "buzzer" else {},
        "initial": {s: _down_side(kit, s, f2["initial"][s]) for s in ("circuit", "code")},
        "editable": {s: _down_side(kit, s, f2["editable"].get(s, {}), opts=True) for s in ("circuit", "code")},
        "answer": {s: ch for s, ch in answer.items() if ch},
        "native": native, "source": f2.get("source", ""), "notes": f2.get("notes", ""),
    }


def ensure_v2(fault: dict) -> dict:
    return upgrade_v1(fault) if is_v1(fault) else fault


def board_entry(fault: dict) -> dict:
    """전광판·대시보드용 짧은 줄(프로토타입 SPEC 4-1·13-4-1 faultsToday 모양)."""
    out = {"id": fault["id"], "machine": fault["machine"], "title": fault["title"],
           "star": fault["star"], "status": "open", "seat": fault["machine"]}
    if not is_v1(fault):
        out.update({"level": fault["level"], "conceptId": fault["concept"]["id"],
                    "conceptName": fault["concept"]["name"], "author": fault["author"], "place": fault["place"]})
    return out
