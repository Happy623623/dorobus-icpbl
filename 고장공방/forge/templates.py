"""템플릿 변형 생성기 — LLM 없이 고장을 찍어 낸다(기획/17 5절 '고장 틀').

1. 바른 상태 하나를 만든다(핀·목표 음·센서 핀을 무작위로).
2. 그 키트의 '고장 조각'(LED 거꾸로, GND 빠짐, pinMode 핀 어긋남 …)을 ★에 맞게 1~3개 고른다.
3. 고장 조각이 건드린 칸을 칩으로 내놓고(editable), 짝이 만질 칸이 없으면 헛칩을 하나 더한다.
4. 만든 고장도 LLM 초안과 똑같이 검사 4개를 통과해야 올라간다(checks.run_all).
   일부 조합(예: 한쪽 고장이 핀 어긋남이라 반대쪽에서도 고칠 수 있는 것)은 검사 ②에서 떨어진다 — 그게 정상이다.
"""

from __future__ import annotations

import json
import random
from dataclasses import dataclass
from typing import Callable

from . import checks, schema, sim
from .sim import PIN_NUMS, PINS_A, PWM_PINS, NOTE_KO


@dataclass(frozen=True)
class Piece:
    """고장 조각 하나."""

    name: str
    side: str            # circuit · code · both(양쪽 다 바꿔야) · either(어느 쪽에서도 고칠 수 있음)
    concept: str | None  # schema.CONCEPTS의 id
    tag: str             # 결과 카드 개념 태그
    value: bool          # 값 맞추기 조각인가
    keys: tuple          # 건드리는 칸 ('circuit.wire' …) — 겹치는 조각끼리 묶지 않으려고
    cause: str           # 원인 문장 조각(평범한 말)
    mutate: Callable     # (ctx, rng) → [(side, key, 틀린 값), ...]


def _other(rng, pool, avoid):
    return rng.choice([x for x in pool if x != avoid])


# ---------------------------------------------------------------- 키트별 조각

_CAUSE_WIRE = "바닷바람에 선 하나가 헐거워져 다시 꽂다가 잘못 연결된 곳"
_CAUSE_GND = "바닷바람에 흔들려 GND 선이 헐거워진 곳"

PIECES = {
    "led": [
        Piece("led-reversed", "circuit", "led-direction", "LED 방향", False, ("circuit.led",),
              "헐거워진 LED를 다시 꽂다가 잘못 연결된 곳",
              lambda c, r: [("circuit", "led", "거꾸로")]),
        Piece("gnd-missing", "circuit", "gnd", "회로 닫기(GND)", False, ("circuit.gnd",), _CAUSE_GND,
              lambda c, r: [("circuit", "gnd", "없음")]),
        Piece("wire-wrong-pin", "either", "digital", "핀 번호 맞추기", False, ("circuit.wire",), _CAUSE_WIRE,
              lambda c, r: [("circuit", "wire", f"D{c.setdefault('q', _other(r, PIN_NUMS, c['pin']))}")]),
        Piece("resistor-high", "circuit", "resistor", "저항", True, ("circuit.resistor",),
              "헐거워진 저항을 갈아 끼우다 잘못 연결된 곳",
              lambda c, r: [("circuit", "resistor", 10000)]),
        Piece("resistor-none", "circuit", "resistor", "저항", True, ("circuit.resistor",),
              "헐거워진 저항이 빠져 선으로 잘못 연결된 곳",
              lambda c, r: [("circuit", "resistor", 0)]),
        Piece("level-low", "code", "digital", "디지털 출력", False, ("code.level",), "",
              lambda c, r: [("code", "level", "LOW")]),
        Piece("mode-pin-mismatch", "code", "digital", "디지털 출력", False, ("code.mode_pin",), "",
              lambda c, r: [("code", "mode_pin", _other(r, PIN_NUMS, c["pin"]))]),
        Piece("mode-input", "code", "digital", "디지털 출력", False, ("code.mode",), "",
              lambda c, r: [("code", "mode", "INPUT")]),
    ],
    "motor": [
        Piece("motor-reversed", "circuit", "pwm", "모터 방향", False, ("circuit.motor",),
              "바닷바람에 흔들려 빠진 모터 선을 다시 꽂다가 잘못 연결된 곳",
              lambda c, r: [("circuit", "motor", "거꾸로")]),
        Piece("gnd-missing", "circuit", "gnd", "회로 닫기(GND)", False, ("circuit.gnd",), _CAUSE_GND,
              lambda c, r: [("circuit", "gnd", "없음")]),
        Piece("wire-wrong-pin", "either", "digital", "핀 번호 맞추기", False, ("circuit.wire",), _CAUSE_WIRE,
              lambda c, r: [("circuit", "wire", f"D{c.setdefault('q', _other(r, PWM_PINS, c['pin']))}")]),
        Piece("non-pwm-pin", "both", "pwm", "PWM 핀(~)", False, ("circuit.wire", "code.mode_pin", "code.pin"),
              "모터 선과 코드가 함께 ~ 표시 없는 핀으로 잘못 연결된 곳",
              lambda c, r: (lambda q: [("circuit", "wire", f"D{q}"), ("code", "mode_pin", q), ("code", "pin", q)])(
                  c.setdefault("q", r.choice([2, 4, 7])))),
        Piece("cmd-digital", "code", "pwm", "analogWrite", False, ("code.cmd",), "",
              lambda c, r: [("code", "cmd", "digitalWrite")]),
        Piece("mode-pin-mismatch", "code", "digital", "디지털 출력", False, ("code.mode_pin",), "",
              lambda c, r: [("code", "mode_pin", _other(r, PIN_NUMS, c["pin"]))]),
        Piece("speed-fast", "code", "pwm", "PWM 속도", True, ("code.speed",), "",
              lambda c, r: [("code", "speed", 255)]),
        Piece("speed-slow", "code", "pwm", "PWM 속도", True, ("code.speed",), "",
              lambda c, r: [("code", "speed", r.choice([0, 60]))]),
    ],
    "buzzer": [
        Piece("buzzer-reversed", "circuit", "tone", "부저 방향", False, ("circuit.buzzer",),
              "헐거워진 부저를 다시 꽂다가 잘못 연결된 곳",
              lambda c, r: [("circuit", "buzzer", "거꾸로")]),
        Piece("gnd-missing", "circuit", "gnd", "회로 닫기(GND)", False, ("circuit.gnd",), _CAUSE_GND,
              lambda c, r: [("circuit", "gnd", "없음")]),
        Piece("wire-wrong-pin", "either", "digital", "핀 번호 맞추기", False, ("circuit.wire",), _CAUSE_WIRE,
              lambda c, r: [("circuit", "wire", f"D{c.setdefault('q', _other(r, PIN_NUMS, c['pin']))}")]),
        Piece("resistor-series", "circuit", "tone", "부저 앞 저항", True, ("circuit.resistor",),
              "헐거워진 선 자리에 저항이 잘못 연결된 곳",
              lambda c, r: [("circuit", "resistor", 220)]),
        Piece("cmd-digital", "code", "tone", "tone()", False, ("code.cmd",), "",
              lambda c, r: [("code", "cmd", "digitalWrite")]),
        Piece("freq-wrong", "code", "tone", "주파수", True, ("code.freq",), "",
              lambda c, r: [("code", "freq", _other(r, (262, 294, 330, 392, 440), c["target"]))]),
    ],
    "light": [
        Piece("pump-reversed", "circuit", None, "펌프 방향", False, ("circuit.pump",),
              "바닷바람에 흔들려 빠진 펌프 선을 다시 꽂다가 잘못 연결된 곳",
              lambda c, r: [("circuit", "pump", "거꾸로")]),
        Piece("gnd-missing", "circuit", "gnd", "회로 닫기(GND)", False, ("circuit.gnd",), _CAUSE_GND,
              lambda c, r: [("circuit", "gnd", "없음")]),
        Piece("sensor-wrong-pin", "either", "light-sensor", "아날로그 핀", False, ("circuit.sensor",),
              "바닷바람에 흔들려 빛 센서 선이 헐거워져 다시 꽂다가 잘못 연결된 곳",
              lambda c, r: [("circuit", "sensor", c.setdefault("b", _other(r, PINS_A, c["a"])))]),
        Piece("divider-small", "circuit", "light-sensor", "센서 짝 저항", True, ("circuit.divider",),
              "헐거워진 저항을 갈아 끼우다 잘못 연결된 곳",
              lambda c, r: [("circuit", "divider", 220)]),
        Piece("read-digital", "code", "light-sensor", "analogRead", False, ("code.read_cmd",), "",
              lambda c, r: [("code", "read_cmd", "digitalRead")]),
        Piece("threshold-wrong", "code", "light-sensor", "밝기 기준값", True, ("code.threshold",), "",
              lambda c, r: [("code", "threshold", r.choice([100, 950]))]),
        Piece("op-flipped", "code", "light-sensor", "비교(> <)", False, ("code.op",), "",
              lambda c, r: [("code", "op", "<")]),
        Piece("mode-pin-mismatch", "code", "digital", "디지털 출력", False, ("code.mode_pin",), "",
              lambda c, r: [("code", "mode_pin", _other(r, PIN_NUMS, c["pin"]))]),
    ],
}


# ---------------------------------------------------------------- 바른 상태

def _base(kit: str, rng: random.Random) -> tuple:
    """(바른 상태, ctx, goal)."""
    if kit == "led":
        p = rng.choice(PIN_NUMS)
        st = {"circuit": {"wire": f"D{p}", "gnd": "GND", "led": "바로", "resistor": 220},
              "code": {"mode_pin": p, "mode": "OUTPUT", "pin": p, "level": "HIGH"}}
        return st, {"pin": p}, {}
    if kit == "motor":
        p = rng.choice(PWM_PINS)
        st = {"circuit": {"wire": f"D{p}", "gnd": "GND", "motor": "바로"},
              "code": {"mode_pin": p, "cmd": "analogWrite", "pin": p, "speed": 150}}
        return st, {"pin": p}, {"speed_min": 100, "speed_max": 200}
    if kit == "buzzer":
        p = rng.choice(PIN_NUMS)
        t = rng.choice((262, 294, 330, 392))
        st = {"circuit": {"wire": f"D{p}", "gnd": "GND", "buzzer": "바로", "resistor": 0},
              "code": {"cmd": "tone", "pin": p, "level": "HIGH", "freq": t}}
        return st, {"pin": p, "target": t}, {"target_freq": t}
    if kit == "light":
        a, p = rng.choice(PINS_A), rng.choice(PIN_NUMS)
        st = {"circuit": {"sensor": a, "divider": 10000, "wire": f"D{p}", "gnd": "GND", "pump": "바로"},
              "code": {"read_cmd": "analogRead", "read_pin": a, "threshold": 500, "op": ">",
                       "mode_pin": p, "pin": p}}
        return st, {"pin": p, "a": a}, {}
    raise KeyError(kit)


# ---------------------------------------------------------------- 조각 고르기

def _clash(pieces) -> bool:
    seen = set()
    for p in pieces:
        if seen & set(p.keys):
            return True
        seen |= set(p.keys)
    return False


def recipes(kit: str, concept: str, star: int) -> list:
    """★에 맞는 조각 묶음 후보(요청 개념이 적어도 하나 들어감)."""
    ps = PIECES[kit]
    has = lambda combo: any(p.concept == concept for p in combo)  # noqa: E731
    if star == 1:
        return [(p,) for p in ps if p.side != "both" and p.concept == concept]
    circ = [p for p in ps if p.side in ("circuit", "either") and not p.value]
    code = [p for p in ps if p.side in ("code", "either") and not p.value]
    both = [p for p in ps if p.side == "both" and not p.value]
    vals = [p for p in ps if p.value]
    two = [(b,) for b in both] + [(a, b) for a in circ for b in code if a is not b and not _clash((a, b))]
    if star == 2:
        return [r for r in two if has(r)]
    # ★3: 양쪽 고장 + 값 맞추기 하나, 또는 한쪽 고장 + 반대쪽 값 맞추기
    out = [r + (v,) for r in two for v in vals if not _clash(r + (v,)) and has(r + (v,))]
    singles = [p for p in ps if not p.value]
    out += [(a, v) for a in singles for v in vals
            if not _clash((a, v)) and has((a, v)) and (a.side in ("both", "either") or a.side != v.side)]
    return out


def available(machine: str, stage: int, concept: str) -> list:
    kit = schema.kit_for(machine, stage)
    return [s for s in (1, 2, 3) if recipes(kit, concept, s)]


# ---------------------------------------------------------------- 칩 내놓기

_SIZES = {"wire": 4, "mode_pin": 4, "pin": 4, "resistor": 3, "freq": 4, "speed": 4,
          "threshold": 3, "sensor": 3, "read_pin": 3}


def _options(kit: sim.Kit, side: str, key: str, must: set, rng: random.Random) -> list:
    dom = kit.slot(side, key).domain
    if key == "wire":
        dom = tuple(d for d in dom if d != "없음") + (("없음",) if "없음" in must else ())
    if key == "sensor":
        dom = tuple(d for d in dom if d != "없음") + (("없음",) if "없음" in must else ())
    size = max(len(must), min(_SIZES.get(key, len(dom)), len(dom)))
    rest = [d for d in dom if d not in must]
    rng.shuffle(rest)
    chosen = set(must) | set(rest[: max(0, size - len(must))])
    return [d for d in dom if d in chosen]


_DISTRACT = {
    "led": {"circuit": ["resistor", "led"], "code": ["level", "pin"]},
    "motor": {"circuit": ["motor", "gnd"], "code": ["speed", "cmd"]},
    "buzzer": {"circuit": ["buzzer", "wire"], "code": ["freq", "pin"]},
    "light": {"circuit": ["pump", "divider"], "code": ["threshold", "op"]},
}

_PIN_KEYS = {"circuit": ("wire",), "code": ("mode_pin", "pin")}


def _title(machine: str, stage: int, ctx: dict, rng: random.Random) -> str:
    if (machine, stage) == ("wheel", 1):
        line, bulb = rng.randint(1, 12), rng.randint(1, 10)
        return f"관람차 {line}번 줄 {'마지막' if bulb == 10 else f'{bulb}번째'} 전구"
    if (machine, stage) == ("wheel", 2):
        return f"관람차 {rng.randint(1, 4)}번 회전 모터"
    if (machine, stage) == ("wheel", 3):
        return f"관람차 {rng.randint(1, 6)}번 화단 물 주기"
    if (machine, stage) == ("coaster", 1):
        return f"롤러코스터 {rng.randint(1, 8)}번 신호등"
    if (machine, stage) == ("coaster", 2):
        return f"롤러코스터 점검 열차 {rng.randint(1, 3)}호"
    if (machine, stage) == ("harmonia", 1):
        return f"하모니아 {rng.randint(1, 8)}번째 음 '{NOTE_KO[ctx['target']]}'"
    raise KeyError((machine, stage))


def build(machine: str, stage: int, concept: str, star: int, recipe: tuple, rng: random.Random,
          fault_id: str) -> dict:
    """조각 묶음 하나로 고장 JSON 하나를 만든다(검사 전)."""
    kit_name = schema.kit_for(machine, stage)
    kit = sim.KITS[kit_name]
    good, ctx, goal = _base(kit_name, rng)
    initial = json.loads(json.dumps(good, ensure_ascii=False))
    touched: dict = {"circuit": {}, "code": {}}
    for piece in recipe:
        for side, key, wrong in piece.mutate(ctx, rng):
            initial[side][key] = wrong
            touched[side][key] = good[side][key]

    editable: dict = {"circuit": {}, "code": {}}

    def chip(side: str, key: str, extra=()) -> None:
        # 선택지에는 늘 처음 값과(바뀐 칸이면) 정답 값이 들어간다
        must = set(extra) | {initial[side][key]}
        if key in touched[side]:
            must.add(touched[side][key])
        editable[side][key] = _options(kit, side, key, must, rng)

    for side in ("circuit", "code"):
        for key in touched[side]:
            chip(side, key)
    # 어느 쪽에서도 고칠 수 있는 핀 어긋남: 반대쪽 핀 칩도 내놓는다(SPEC 7-4 '답이 둘')
    for piece in recipe:
        if piece.name == "wire-wrong-pin":
            for key in _PIN_KEYS["code"]:
                if key in kit.keys("code"):
                    chip("code", key, (ctx["pin"], ctx["q"]))
        if piece.name == "sensor-wrong-pin":
            chip("code", "read_pin", (ctx["a"], ctx["b"]))
        if piece.name == "non-pwm-pin":
            chip("circuit", "wire", (f"D{ctx['pin']}", f"D{ctx['q']}"))
            for key in _PIN_KEYS["code"]:
                chip("code", key, (ctx["pin"], ctx["q"]))
    # 짝이 만질 칸이 적으면 헛칩(이미 맞는 칸)을 더한다
    for side in ("circuit", "code"):
        want = 1 if star == 1 else 2
        for key in _DISTRACT[kit_name][side]:
            if len(editable[side]) >= want:
                break
            if key not in editable[side]:
                editable[side][key] = _options(kit, side, key, {initial[side][key]}, rng)

    answer = {side: dict(ch) for side, ch in touched.items() if ch}
    circ_pieces = [p for p in recipe if p.side != "code" and p.cause]
    has_code = any(p.side == "code" for p in recipe)
    if circ_pieces:
        cause = circ_pieces[0].cause + (", 코드에도 잘못 연결된 곳" if has_code else "")
    else:
        cause = "코드 한 줄이 잘못 연결된 곳"

    tags, cids = [], [concept]
    for p in recipe:
        if p.tag not in tags:
            tags.append(p.tag)
        if p.concept and p.concept not in cids:
            cids.append(p.concept)
    native = [{"when": "idle", "color": "하늘"}]
    for side in ("circuit", "code"):
        if touched[side]:
            native.append({"when": "stuck", "color": "초록", "toward": f"{side}.{next(iter(touched[side]))}"})
    native += [{"when": "test_wrong", "color": "노랑"}, {"when": "solved", "color": "흰색"}]

    fault = {
        "schema": schema.SCHEMA_ID,
        "id": fault_id,
        "machine": machine,
        "stage": stage,
        "kit": kit_name,
        "star": star,
        "title": _title(machine, stage, ctx, rng),
        "cause": cause,
        "concepts": tags,
        "concept_ids": cids,
        "goal": goal,
        "initial": initial,
        "editable": editable,
        "answer": answer,
        "native": native,
        "fields": dict(schema.DEFAULT_FIELDS),
        "source": "template:" + "+".join(p.name for p in recipe),
    }
    fault["hintSteps"] = schema.hint_steps(fault)
    return fault


def _signature(f: dict) -> str:
    return json.dumps([f["initial"], f["editable"], f.get("goal")], sort_keys=True, ensure_ascii=False)


class TemplateUnavailable(ValueError):
    pass


def generate(machine: str, stage: int, concept: str, star: int, n: int = 3, seed: int = 0,
             date: str = "00000000", max_tries: int | None = None) -> dict:
    """n개가 검사 4개를 통과할 때까지 찍어 낸다.

    돌려주는 값: {'passed': [고장...], 'rejected': [(고장, FaultReport)...], 'reports': {id: FaultReport}, 'tries': k}
    """
    kit = schema.kit_for(machine, stage)
    if concept not in schema.concepts_for(machine, stage):
        raise TemplateUnavailable(
            f"{schema.MACHINES[machine]} {stage}단계에서 다시 쓰는 개념은 "
            f"{', '.join(schema.concepts_for(machine, stage))} 이에요")
    pool = recipes(kit, concept, star)
    if not pool:
        raise TemplateUnavailable(
            f"'{schema.CONCEPTS[concept]}' 개념으로는 ★{star} 틀이 없어요 "
            f"(가능: {', '.join('★%d' % s for s in available(machine, stage, concept))})")
    rng = random.Random(seed)
    passed, rejected, reports, seen = [], [], {}, set()
    used = {r: 0 for r in pool}  # 틀을 고르게 돌아가며 쓴다(같은 틀만 연달아 나오지 않게)
    tries = 0
    limit = max_tries or 40 * n
    while len(passed) < n and tries < limit:
        tries += 1
        least = min(used.values())
        recipe = rng.choice([r for r in pool if used[r] == least])
        used[recipe] += 1
        fid = f"{machine}-s{stage}-{concept}-{date}-t{tries:02d}"
        fault = build(machine, stage, concept, star, recipe, rng, fid)
        sig = _signature(fault)
        if sig in seen:
            continue
        seen.add(sig)
        rep = checks.run_all(fault)
        reports[fid] = rep
        (passed if rep.passed else rejected).append(fault)
    return {"passed": passed, "rejected": rejected, "reports": reports, "tries": tries}


def example_for_prompt() -> dict:
    """LLM 프롬프트에 넣는 ★2 예시(PWM 모터) — 시드가 고정이라 늘 같다."""
    rng = random.Random(7)
    recipe = tuple(p for p in PIECES["motor"] if p.name in ("motor-reversed", "cmd-digital"))
    f = build("wheel", 2, "pwm", 2, recipe, rng, "wheel-s2-pwm-example")
    f["source"] = "example"
    return f
