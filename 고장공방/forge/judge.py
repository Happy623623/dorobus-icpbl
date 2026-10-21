"""판정기 연결 — 프로토타입 `tools/judge.mjs`를 subprocess로 부른다(판정 코드 하나, 기획/20 2-1 · SPEC 13-1-3).

  node 프로토타입/tools/judge.mjs run <fault.json> [state.json]  → {pass, checks, stopCell, why, target}
  node 프로토타입/tools/judge.mjs solo <fault.json>              → {circuit: {passes, …}, code: {passes, …}}
  node 프로토타입/tools/judge.mjs validate <fault.json>          → {ok, errors: []}

- 경로는 env `DORO_JUDGE`로 바꿀 수 있다(시험용 가짜 판정기). 기본은 이 저장소의 `프로토타입/tools/judge.mjs`.
  `.py`로 끝나면 지금 파이썬으로, 아니면 node로 돌린다.
- 판정기가 없거나 node가 없으면 `JudgeUnavailable`. 부르는 쪽(checks)은 옛 키트만 파이썬 sim으로 대신하고,
  새 키트(light·ir·sonar)는 "판정기 없음"으로 검사를 건너뛴다.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

DEFAULT = Path(__file__).resolve().parents[2] / "프로토타입" / "tools" / "judge.mjs"
TIMEOUT = 30


class JudgeUnavailable(RuntimeError):
    """판정기(judge.mjs)나 node가 없다."""


class JudgeError(RuntimeError):
    """판정기가 돌았지만 답이 JSON 한 줄이 아니다."""


def path() -> Path:
    return Path(os.environ.get("DORO_JUDGE") or DEFAULT)


def _command() -> list:
    p = path()
    if not p.exists():
        raise JudgeUnavailable(f"판정기 없음: {p}")
    if p.suffix == ".py":
        return [sys.executable, "-I", str(p)]
    node = shutil.which("node")
    if not node:
        raise JudgeUnavailable("node가 없어 judge.mjs를 못 돌려요")
    return [node, str(p)]


def available() -> bool:
    try:
        _command()
        return True
    except JudgeUnavailable:
        return False


def _call(cmd: str, fault: dict, state: dict | None = None) -> dict:
    base = _command()
    with tempfile.TemporaryDirectory(prefix="doro-judge-") as d:
        fp = Path(d) / "fault.json"
        fp.write_text(json.dumps(fault, ensure_ascii=False), encoding="utf-8")
        args = base + [cmd, str(fp)]
        if state is not None:
            sp = Path(d) / "state.json"
            sp.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
            args.append(str(sp))
        try:
            proc = subprocess.run(args, capture_output=True, text=True, timeout=TIMEOUT)
        except FileNotFoundError as e:
            raise JudgeUnavailable(str(e)) from None
        except subprocess.TimeoutExpired:
            raise JudgeError(f"판정기가 {TIMEOUT}초 안에 답하지 않았어요({cmd})") from None
    lines = [ln for ln in proc.stdout.splitlines() if ln.strip()]
    if not lines:
        raise JudgeError(f"판정기 답이 비었어요({cmd}, 끝 코드 {proc.returncode}): {proc.stderr.strip()[:200]}")
    try:
        out = json.loads(lines[-1])
    except json.JSONDecodeError:
        raise JudgeError(f"판정기 답이 JSON이 아니에요({cmd}): {lines[-1][:200]}") from None
    if not isinstance(out, dict):
        raise JudgeError(f"판정기 답이 객체가 아니에요({cmd})")
    return out


def flat_state(state: dict) -> dict:
    """{circuit, code} → 판정기에 넘기는 모양. 둘 다 넘긴다(납작한 모양도 같이 — faults.js는 칸 이름이 겹치지 않는다)."""
    flat = {**state.get("circuit", {}), **state.get("code", {})}
    return {"circuit": state.get("circuit", {}), "code": state.get("code", {}), **flat}


def run(fault: dict, state: dict | None = None) -> dict:
    """가상 시험 한 번. state = {circuit, code}(없으면 처음 상태)."""
    return _call("run", fault, flat_state(state) if state is not None else None)


def solo(fault: dict) -> dict:
    """한쪽만 바꾼 모든 조합. {circuit: {passes, bestCells?}, code: {…}}."""
    return _call("solo", fault)


def validate(fault: dict) -> dict:
    return _call("validate", fault)
