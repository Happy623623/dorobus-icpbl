"""생성형 AI(Claude)로 고장 초안 만들기.

- 모델: claude-opus-5-5 (2026-10-19 claude-api 스킬로 확인한 현재 기본 모델).
- 생각(thinking)은 이 모델에서 늘 켜져 있다 → thinking 칸은 보내지 않고 output_config.effort로 깊이를 정한다.
- 구조화 출력: output_config.format = json_schema → 첫 text 블록이 스키마에 맞는 JSON.
- 안전 거절 대비: fallbacks="default" + 베타 헤더 server-side-fallback-2026-07-01.
- 형식이 틀리면(JSON·스키마·거절·잘림) 틀린 이유를 붙여 한 번 더 묻는다(재시도 1회).
- anthropic 패키지는 여기서만, 부를 때 import 한다 → 패키지가 없어도 오프라인 모드·테스트는 돈다.
- 초안은 옛(v1) 칸 목록으로 받고, 통과한 것은 cli가 고장 JSON v2(doroland.fault/2)로 올려 저장한다.
  새 키트(light·ir·sonar) AI 초안은 아직 없다 — 지금은 `--offline` 템플릿(templates.generate2)으로 만든다.

키를 넣으면: export ANTHROPIC_API_KEY=sk-ant-... 뒤 `python3 run.py ...` (README 참고).
"""

from __future__ import annotations

import json
import os
from pathlib import Path

from . import schema, sim, templates

MODEL = "claude-opus-5-5"
EFFORT = "high"
MAX_TOKENS = 32000
FALLBACK_BETA = "server-side-fallback-2026-07-01"
EXAMPLES_DIR = Path(__file__).resolve().parent.parent / "examples"

NO_PACKAGE_MSG = (
    "anthropic 패키지가 없어 AI 초안을 만들 수 없어요.\n"
    "  - 설치: python3 -m pip install -r requirements.txt\n"
    "  - 키 없이 돌리려면: --offline (템플릿 생성기)"
)
NO_KEY_MSG = (
    "ANTHROPIC_API_KEY가 없어 AI 초안을 만들 수 없어요.\n"
    "  - 키를 넣으려면: export ANTHROPIC_API_KEY=sk-ant-...  (또는 `ant auth login`)\n"
    "  - 키 없이 돌리려면: --offline (템플릿 생성기)"
)


class LLMUnavailable(RuntimeError):
    """키·패키지가 없음 — 사람이 고칠 일(친절한 안내)."""


class LLMError(RuntimeError):
    """두 번 물어도 쓸 수 있는 초안이 안 나옴, 또는 API 오류."""


class _FormatProblem(Exception):
    pass


def _anthropic():
    try:
        import anthropic  # noqa: PLC0415 — 지연 import(오프라인·테스트에서 패키지 없이 돌게)
        return anthropic
    except ImportError:
        return None


def has_credentials(env=None, home=None) -> bool:
    """SDK가 찾는 자격 증명: 환경 변수 키·토큰, 또는 `ant auth login` 프로필."""
    env = os.environ if env is None else env
    if any(env.get(k) for k in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE")):
        return True
    home = Path(home) if home else Path.home()
    return (home / ".config" / "anthropic").is_dir()


def make_client(env=None, home=None):
    an = _anthropic()
    if an is None:
        raise LLMUnavailable(NO_PACKAGE_MSG)
    if not has_credentials(env, home):
        raise LLMUnavailable(NO_KEY_MSG)
    return an.Anthropic()


# ---------------------------------------------------------------- 초안 모양(LLM이 내는 JSON)
# 칸 이름이 키트마다 달라 '칸 → 값' 객체 대신 [{slot, value}] 목록으로 받는다(구조화 출력은 고정된 칸만 허용).

def _slots(kit_name: str) -> list:
    kit = sim.KITS[kit_name]
    return [f"{side}.{k}" for side in ("circuit", "code") for k in kit.keys(side)]


def draft_schema(kit_name: str) -> dict:
    kit = sim.KITS[kit_name]
    slots = _slots(kit_name)
    obj = lambda props: {"type": "object", "properties": props,  # noqa: E731
                         "required": list(props), "additionalProperties": False}
    s = {"type": "string"}
    slot_value = obj({"slot": {"type": "string", "enum": slots}, "value": s})
    slot_opts = obj({"slot": {"type": "string", "enum": slots}, "options": {"type": "array", "items": s}})
    native = obj({"when": {"type": "string", "enum": list(schema.NATIVE_WHEN)},
                  "color": {"type": "string", "enum": list(schema.NATIVE_COLORS)},
                  "toward": s})
    props = {
        "title": s,
        "cause": s,
        "concepts": {"type": "array", "items": s},
        "initial": {"type": "array", "items": slot_value},
        "editable": {"type": "array", "items": slot_opts},
        "answer": {"type": "array", "items": slot_value},
        "native": {"type": "array", "items": native},
        "why_two_people": s,
    }
    if kit.goal_defaults:
        props["goal"] = {"type": "array", "items": obj({"key": {"type": "string", "enum": list(kit.goal_defaults)},
                                                       "value": s})}
    return obj({"drafts": {"type": "array", "items": obj(props)}})


def to_draft(fault: dict, why: str) -> dict:
    """표준 고장 JSON → LLM 초안 모양(프롬프트 예시용)."""
    kit = sim.KITS[fault["kit"]]
    d = {
        "title": fault["title"],
        "cause": fault["cause"],
        "concepts": fault["concepts"],
        "initial": [{"slot": f"{side}.{k}", "value": str(fault["initial"][side][k])}
                    for side in ("circuit", "code") for k in kit.keys(side)],
        "editable": [{"slot": f"{side}.{k}", "options": [str(o) for o in opts]}
                     for side in ("circuit", "code") for k, opts in fault["editable"].get(side, {}).items()],
        "answer": [{"slot": f"{side}.{k}", "value": str(v)}
                   for side in ("circuit", "code") for k, v in fault["answer"].get(side, {}).items()],
        "native": [{"when": n["when"], "color": n["color"], "toward": n.get("toward", "")} for n in fault["native"]],
        "why_two_people": why,
    }
    if kit.goal_defaults:
        g = {**kit.goal_defaults, **fault.get("goal", {})}
        d["goal"] = [{"key": k, "value": str(v)} for k, v in g.items()]
    return d


def from_draft(d: dict, machine: str, stage: int, concept: str, star: int, fault_id: str,
               model: str = MODEL) -> dict:
    """LLM 초안 → 표준 고장 JSON. 값이 칸에 맞지 않으면 ValueError."""
    kit_name = schema.kit_for(machine, stage)
    kit = sim.KITS[kit_name]

    def split(slot: str):
        side, _, key = slot.partition(".")
        if side not in ("circuit", "code") or key not in kit.keys(side):
            raise ValueError(f"'{slot}'는 {kit_name} 키트의 칸이 아니에요")
        return side, key

    initial: dict = {"circuit": {}, "code": {}}
    for it in d.get("initial", []):
        side, key = split(it["slot"])
        initial[side][key] = schema.coerce(kit_name, side, key, it["value"])
    editable: dict = {"circuit": {}, "code": {}}
    for it in d.get("editable", []):
        side, key = split(it["slot"])
        editable[side][key] = [schema.coerce(kit_name, side, key, o) for o in it["options"]]
    answer: dict = {}
    for it in d.get("answer", []):
        side, key = split(it["slot"])
        answer.setdefault(side, {})[key] = schema.coerce(kit_name, side, key, it["value"])
    goal = {}
    for it in d.get("goal", []):
        try:
            goal[it["key"]] = int(str(it["value"]).strip())
        except ValueError:
            raise ValueError(f"goal.{it['key']} = '{it['value']}'는 정수가 아니에요") from None
    native = []
    for n in d.get("native", []):
        item = {"when": n["when"], "color": n["color"]}
        if n.get("toward"):
            item["toward"] = n["toward"]
        native.append(item)
    return {
        "schema": schema.SCHEMA_V1,
        "id": fault_id,
        "machine": machine,
        "stage": stage,
        "kit": kit_name,
        "star": star,
        "title": d.get("title", ""),
        "cause": d.get("cause", ""),
        "concepts": list(d.get("concepts", [])),
        "concept_ids": [concept],
        "goal": goal,
        "initial": initial,
        "editable": editable,
        "answer": answer,
        "native": native,
        "source": f"llm:{model}",
        "notes": d.get("why_two_people", ""),
    }


# ---------------------------------------------------------------- 프롬프트

def _kit_text(kit: sim.Kit) -> str:
    lines = [f"### 키트 `{kit.name}` — {kit.ko}"]
    for side, ko in (("circuit", "회로 쪽(회로 담당만 만짐)"), ("code", "코드 쪽(코드 담당만 만짐)")):
        lines.append(f"- {ko}:")
        for s in kit.slots(side):
            kind = " · 값 맞추기 칸" if s.kind == "value" else ""
            lines.append(f"  - `{side}.{s.key}` {s.label}: {', '.join(map(str, s.domain))}{kind}")
    if kit.goal_defaults:
        lines.append(f"- goal(목표값, 기본): {json.dumps(kit.goal_defaults, ensure_ascii=False)}")
    lines.append("- 판정 4칸(시뮬레이터가 이대로 본다):")
    lines += [f"  {i + 1}. {r}" for i, r in enumerate(kit.rules)]
    return "\n".join(lines)


def _examples() -> list:
    coaster = schema.to_v1(schema.load(EXAMPLES_DIR / "coaster-2.json"))
    harmonia = schema.to_v1(schema.load(EXAMPLES_DIR / "harmonia-1.json"))
    motor = templates.example_for_prompt()
    return [
        ("롤러코스터 1단계 · 키트 led · ★1 · 개념 gnd", coaster,
         "★1 연습 고장이라 회로 담당이 GND 선만 꽂으면 풀려요. 코드 담당은 응원해요."),
        ("관람차 2단계 · 키트 motor · ★2 · 개념 pwm", motor,
         "회로 담당은 모터 선 방향을, 코드 담당은 digitalWrite를 analogWrite로 고쳐야 해요. 한쪽만으론 못 풀어요."),
        ("하모니아 1단계 · 키트 buzzer · ★3 · 개념 tone", harmonia,
         "회로 담당은 부저 방향을, 코드 담당은 tone과 도(262Hz)를 맞춰야 해요. 주파수는 값 맞추기예요."),
    ]


def system_prompt() -> str:
    """세계관 규칙 · 스키마 · 예시 3개. 요청마다 바뀌지 않는다(프롬프트 캐시가 먹게)."""
    kits = "\n\n".join(_kit_text(k) for k in sim.KITS.values())
    catalog = "\n".join(
        f"- {schema.MACHINES[m]}({m}) {s}단계 → 키트 `{kit}` · 개념 {', '.join(cs)}"
        for (m, s), (kit, cs) in schema.CATALOG_V1.items())
    ex = "\n\n".join(
        f"### 예시 {i + 1}: {head}\n```json\n{json.dumps(to_draft(f, why), ensure_ascii=False, indent=1)}\n```"
        for i, (head, f, why) in enumerate(_examples()))
    return f"""너는 '도로랜드 가상의 섬'의 고장 공방에서 아두이노 회로·코드 고장 초안을 만드는 설계 도우미다.

## 무엇을 만드나
초등 고학년~중학생 아이 둘이 한 판을 함께 본다. 한 명은 회로 담당(회로 칸만 만짐), 한 명은 코드 담당(코드 칸만 만짐).
판은 '반쯤 돌아가는 것'이고 아이들이 고장 난 곳을 찾아 고친다. 수업에서 배운 개념을 다시 쓰게 하는 것이 목적이다.
고장은 놀이공원 섬의 기계(관람차·롤러코스터·하모니아)에 있다.

## 판정 — 시뮬레이터가 확인 신호 4칸 '코드 → 연결 → 부품 → 출력'을 본다
네가 낸 초안은 사람이 보기 전에 기계 검사 4개를 거친다. 하나라도 떨어지면 버린다.
1. 정답이 있다: answer를 적용한 상태가 4칸 모두 통과하고, 처음 상태(initial)는 통과하지 않는다.
2. 한 사람만으로는 못 푼다(★2·★3): 회로 쪽 칩만 바꾼 모든 조합, 코드 쪽 칩만 바꾼 모든 조합이 다 통과하지 못해야 한다.
   - 조심: 선 핀과 코드 핀이 어긋난 고장은 어느 쪽에서도 맞출 수 있다. 그것만으로는 '양쪽 고장'이 되지 않는다.
   - 회로에만 있는 고장(부품 방향·GND·저항)과 코드에만 있는 고장(명령·pinMode·값)을 하나씩 두거나,
     양쪽이 같이 바꿔야 하는 고장(예: 모터가 ~ 없는 핀에 있음 → 선과 코드 핀을 함께 ~ 핀으로)을 쓴다.
3. 이야기 선: 아래 '이야기 선'을 지킨다.
4. 난이도: ★1 = 한쪽에 고장 하나(혼자도 풀 수 있는 연습용) · ★2 = 양쪽에 하나씩(값 맞추기 없음) · ★3 = 양쪽 + 값 맞추기(저항·주파수·속도·기준값 칸을 바꿔야만 풀림).

## 기계·단계 → 키트
{catalog}

{kits}

## 이야기 선
- 고장 원인(cause)은 평범한 말로만 쓴다: "잘못 연결된 곳", "헐거워진", "바닷바람에 흔들려". 고장은 누구의 탓도 아니다.
- 이야기 속 인물 이름, 이야기 속 사건·비밀, 날씨 재난, 아이에게 붙는 직업·소속을 쓰지 않는다. 기계 이름과 부품 이름만으로 쓴다.
- 네이티(판 옆의 작은 빛)는 말하지 않는다. native에는 색만: 하늘(평온)·초록(호기심, toward로 고장 칸을 가리킴)·노랑(틀린 채 시험)·흰색(다 맞음).
- 제목은 기계 이름 + 자리(예: "관람차 3번 줄 마지막 전구", "롤러코스터 점검 열차 2호", "하모니아 첫 음"), 40자 이하. 원인은 80자 이하.

## 칸 쓰는 법
- initial: 키트의 모든 칸(회로·코드 둘 다)을 빠짐없이. 값은 글자로("D3", "5", "HIGH", "220").
- editable: 판에 칩으로 나오는 칸만. 선택지 2~8개, 처음 값을 꼭 넣는다. 양쪽 모두 만질 칸이 적어도 하나씩 있게.
  선택지가 많을수록 다른 정답 길이 생기니, 고장과 상관있는 칸 + 헛칩 한두 개 정도로.
- answer: 정답 하나 — 바꾸는 칸만. 값은 editable 선택지 안에서.
- why_two_people: 회로 담당과 코드 담당이 각각 무엇을 고쳐야 하는지 한 문장(운영자가 읽는다).
- 초안끼리 핀·고장 조합·제목이 겹치지 않게 한다.

## 저장되는 모양 — 고장 JSON v2 (doroland.fault/2)
네 초안은 칸 목록([{{slot, value}}])으로 받고, 공방이 검사를 통과한 것만 고장 JSON v2로 바꿔 저장한다. 그래서 너는 칸 목록만 맞게 쓰면 된다.
- v2 칸 이름(camelCase): 선 wirePin · GND 선 gndWire(빠짐 = null) · 부품 거꾸로 partFlip(true/false) · resistor ·
  modePin · mode · cmd · writePin · level · freq. 새 키트는 light(sensorPin·ledPin·readPin·cmp·threshold·outPin·onAct·offAct) ·
  ir(sensorPin·ledPin·readPin·when·outPin·onAct·offAct) · sonar(sensorPin·buzzerPin·readPin·cmp·dist·outPin·note).
- v2에 더 붙는 칸: level(수업 레벨 0~8, 옛 키트는 0) · concept{{id, name, dimc, card}} · scene(가상 시험 환경) ·
  answers[{{label, set}}](정답 여러 개) · author{{kind: ai}}.
- 값 범위는 v2를 따른다: 저항 100·220·10000, 주파수 196·262·330·440. 이 밖의 값을 쓰면 v2로 못 올려 버린다.

## 예시 3개 (모두 검사 4개를 통과한 것)

{ex}
"""


def user_prompt(machine: str, stage: int, concept: str, star: int, n: int, feedback: str | None = None) -> str:
    kit = schema.kit_for(machine, stage)
    txt = (f"초안 {n}개를 만들어 줘.\n"
           f"- 기계: {schema.MACHINES[machine]}({machine}) · {stage}단계 · 키트 `{kit}`\n"
           f"- 다시 쓰는 수업 개념: {schema.CONCEPTS_V1[concept]} ({concept}) — 고장 하나는 꼭 이 개념이어야 해\n"
           f"- 난이도: ★{star}")
    if feedback:
        txt += f"\n\n지난 답은 쓸 수 없었어. 이유: {feedback}\n같은 실수를 하지 말고 처음부터 다시 만들어 줘."
    return txt


def request_kwargs(machine: str, stage: int, concept: str, star: int, n: int,
                   feedback: str | None = None, effort: str = EFFORT) -> dict:
    kit = schema.kit_for(machine, stage)
    return {
        "model": MODEL,
        "max_tokens": MAX_TOKENS,
        "betas": [FALLBACK_BETA],
        "fallbacks": "default",
        "system": [{"type": "text", "text": system_prompt(), "cache_control": {"type": "ephemeral"}}],
        "messages": [{"role": "user", "content": user_prompt(machine, stage, concept, star, n, feedback)}],
        "output_config": {"effort": effort, "format": {"type": "json_schema", "schema": draft_schema(kit)}},
    }


# ---------------------------------------------------------------- 부르기

def _call(client, kwargs: dict):
    an = _anthropic()
    try:
        # 긴 출력(생각 포함)이라 스트리밍으로 받고 마지막 메시지만 쓴다
        with client.beta.messages.stream(**kwargs) as stream:
            return stream.get_final_message()
    except Exception as e:  # noqa: BLE001 — SDK 오류만 골라 사람 말로 바꾼다
        if an is not None:
            if isinstance(e, (an.AuthenticationError, an.PermissionDeniedError)):
                raise LLMUnavailable(f"키가 맞지 않아요({e.__class__.__name__}). ANTHROPIC_API_KEY를 확인해 주세요.") from e
            if isinstance(e, an.APIError):
                raise LLMError(f"API 오류({e.__class__.__name__}): {e}") from e
        raise


def _parse(msg) -> list:
    reason = getattr(msg, "stop_reason", None)
    if reason == "refusal":
        raise _FormatProblem("모델이 답을 거절했어요")
    if reason == "max_tokens":
        raise _FormatProblem("답이 길어 중간에 잘렸어요 — 초안을 더 짧게")
    text = next((b.text for b in getattr(msg, "content", []) if getattr(b, "type", "") == "text"), None)
    if not text:
        raise _FormatProblem("글 답이 없어요")
    try:
        data = json.loads(text)
    except json.JSONDecodeError as e:
        raise _FormatProblem(f"JSON이 아니에요({e.msg})") from None
    drafts = data.get("drafts") if isinstance(data, dict) else None
    if not isinstance(drafts, list) or not drafts:
        raise _FormatProblem("drafts 목록이 비어 있어요")
    return drafts


def _usage(msg) -> dict:
    u = getattr(msg, "usage", None)
    keys = ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens")
    return {k: getattr(u, k, None) for k in keys if u is not None and getattr(u, k, None) is not None}


def generate(machine: str, stage: int, concept: str, star: int, n: int = 3, *, client=None,
             date: str = "00000000", effort: str = EFFORT) -> dict:
    """AI 초안 n개 → 표준 고장 JSON 목록(검사는 부른 쪽이 checks.run_all로).

    돌려주는 값: {'faults': [...], 'invalid': [(초안 번호, 이유)], 'attempts': 1|2, 'model': ..., 'usage': [...]}
    """
    if concept not in schema.concepts_for(machine, stage):
        raise ValueError(f"{schema.MACHINES[machine]} {stage}단계 개념은 {schema.concepts_for(machine, stage)}")
    client = client or make_client()
    feedback, last = None, None
    usages = []
    for attempt in (1, 2):
        msg = _call(client, request_kwargs(machine, stage, concept, star, n, feedback, effort))
        usages.append(_usage(msg))
        try:
            drafts = _parse(msg)
        except _FormatProblem as e:
            feedback = last = str(e)
            continue
        model = getattr(msg, "model", None) or MODEL
        faults, invalid = [], []
        for i, d in enumerate(drafts[:n], start=1):
            fid = f"{machine}-s{stage}-{concept}-{date}-ai{i:02d}"
            try:
                f = from_draft(d, machine, stage, concept, star, fid, model)
            except (ValueError, KeyError, TypeError, AttributeError) as e:
                invalid.append((i, f"칸 값이 맞지 않아요: {e}"))
                continue
            errs = schema.validate(f)
            if errs:
                invalid.append((i, "; ".join(errs[:3])))
                continue
            faults.append(f)
        if faults:
            return {"faults": faults, "invalid": invalid, "attempts": attempt, "model": model, "usage": usages}
        feedback = last = "쓸 수 있는 초안이 없었어: " + " / ".join(f"#{i} {why}" for i, why in invalid)
    raise LLMError(f"두 번 물었지만 쓸 수 있는 초안이 안 나왔어요 — {last}")
