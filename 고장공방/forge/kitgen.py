"""커리큘럼 키트 고장 생성기 (기획/20 1단계 — 회사 커리큘럼 맵에 맞춘 고장).

키트: mood(L3 조도센서 · 관람차) · sonar(L1 초음파 · 하모니아) · ir(L5 적외선 · 롤러코스터).

판정은 한 벌뿐이다. 이 모듈은 초안만 만들고, 정답 찾기·두 사람 검사·4칸 판정과 실제 동작의 일치는
화면·서버와 같은 JS 엔진(프로토타입/tools/judge.mjs)에 맡긴다. 이야기 선은 story.py 가 본다.
그래서 키트 규칙을 파이썬에 다시 쓰지 않는다 — 키트를 고치면 화면·서버·고장공방이 함께 바뀐다.

초안 = 기본 고장(프로토타입/faults/<기본>.json)의 칸 범위·개념 카드를 그대로 두고, '틀린 값' 몇 개를 고른다.
  ★1 회로 손 혼자 고치는 연습(회로 쪽 하나) · ★2 회로 하나 + 코드 하나 · ★3 회로 하나 + 코드 하나 + 하나 더(어긋난 선 · 값 맞추기)
"""

from __future__ import annotations

import json
import random
import shutil
import subprocess
from pathlib import Path

from . import story

REPO = Path(__file__).resolve().parents[2]
PROTO = REPO / "프로토타입"
JUDGE = PROTO / "tools" / "judge.mjs"
PACK = PROTO / "tools" / "pack-faults.mjs"

KITS = {
    # kit: (기본 고장 id, 기계)
    "mood": ("wheel-3-10", "wheel"),
    "sonar": ("harmonia-1", "harmonia"),
    "ir": ("coaster-2", "coaster"),
}

# 틀린 값 후보 (초안 재료). 맞는지 틀린지는 judge.mjs 가 정한다
WRONG = {
    "mood": {
        "circuit": [{"ledFlip": True}, {"sensorFace": "led"}],
        "code": [{"op": ">"}, {"limit": 90}, {"limit": 20}],
        "pairs": [("sensePin", "readPin"), ("ledPin", "outPin")],   # 회로 쪽 선과 코드 쪽 핀 — 어긋나게 만들 수 있는 짝
    },
    "sonar": {
        "circuit": [{"sonarSwap": True}, {"buzzFlip": True}],
        "code": [{"cutA": 20, "cutB": 10}, {"cutA": 10, "cutB": 30}, {"cutA": 20, "cutB": 30}],
        "pairs": [("buzzPin", "outPin")],
    },
    "ir": {
        "circuit": [{"irAim": "sky"}],
        "code": [{"thenColor": "green"}],
        "pairs": [("irPin", "readPin")],
    },
}

# 원인 문장: 원문의 평범한 말만 ('잘못 연결된 곳' · '헐거워진' · '바닷바람')
CAUSES = {
    "wheel": ["바닷바람에 곤돌라 조명 선이 헐거워졌어요.",
              "곤돌라를 닦다가 선을 다시 꽂으면서 잘못 연결된 곳이 생겼어요.",
              "밤사이 바닷바람에 흔들려 조명 부품 하나가 헐거워졌어요."],
    "harmonia": ["하모니아 건반 센서를 닦다가 선을 다시 꽂으면서 잘못 연결된 곳이 생겼어요.",
                 "바닷바람에 센서 선이 헐거워졌어요."],
    "coaster": ["레일 옆 신호등 센서가 바닷바람에 흔들려 돌아갔어요.",
                "신호등 선을 다시 꽂다가 잘못 연결된 곳이 생겼어요."],
}
TITLES = {
    "wheel": "관람차 {n}번 줄 곤돌라 조명",
    "harmonia": "하모니아 {n}번째 소절",
    "coaster": "롤러코스터 {n}번 신호등",
}


class JudgeUnavailable(RuntimeError):
    pass


def judge(defs: list[dict]) -> list[dict]:
    """프로토타입/tools/judge.mjs 를 부른다 (node 필요)."""
    if not shutil.which("node"):
        raise JudgeUnavailable("node 가 없어요 — 키트 고장 판정은 화면·서버와 같은 JS 엔진(judge.mjs)으로 합니다")
    p = subprocess.run(["node", str(JUDGE)], input=json.dumps(defs, ensure_ascii=False), capture_output=True, text=True, timeout=120)
    if not p.stdout.strip():
        raise JudgeUnavailable("judge.mjs 응답 없음: " + p.stderr[-400:])
    return json.loads(p.stdout)


def base_fault(kit: str) -> dict:
    fid, _ = KITS[kit]
    return json.loads((PROTO / "faults" / f"{fid}.json").read_text(encoding="utf-8"))


def _draft(kit: str, star: int, rng: random.Random, idx: int, tag: str) -> dict:
    base = base_fault(kit)
    machine = KITS[kit][1]
    w = WRONG[kit]
    opts = base["options"]
    # 맞는 상태에서 출발: 기본 고장의 정답을 적용하고, 어긋날 수 있는 짝은 같은 값으로 섞는다
    init = dict(base["initial"])
    for s in base.get("solutions", [])[:1]:
        init.update(s.get("set", {}))
    for a, b in w["pairs"]:
        v = rng.choice([x for x in opts[a] if x in opts[b]])
        init[a] = v
        init[b] = v
    picks: list[dict] = [rng.choice(w["circuit"])]
    if star >= 2:
        picks.append(rng.choice(w["code"]))
    if star == 3:
        extra = rng.choice(["pair", "circuit", "code"])
        if extra == "pair" or (extra == "circuit" and len(w["circuit"]) < 2):
            a, b = rng.choice(w["pairs"])
            init[a] = rng.choice([x for x in opts[a] if x != init[b]])
        elif extra == "circuit":
            picks.append(rng.choice([c for c in w["circuit"] if c != picks[0]]))
        else:
            more = [c for c in w["code"] if not set(c) & set(picks[-1])]
            picks.append(rng.choice(more) if more else rng.choice(w["code"]))
    for p in picks:
        init.update(p)
    n = rng.randint(1, 12 if machine == "wheel" else 8)
    d = {k: v for k, v in base.items() if k not in ("solutions", "line", "bulb", "signal", "order")}
    d.update({
        "id": f"{machine}-k{star}-{tag}-{idx}",
        "title": TITLES[machine].format(n=n),
        "star": star,
        "practice": star == 1,
        "cause": rng.choice(CAUSES[machine]),
        "initial": init,
        "source": f"template:kitgen seed {tag}",
        "order": 100 + idx,
    })
    if star != 1:
        d.pop("practice", None)
    return d


def generate(kit: str, star: int, n: int, seed: int, tries: int = 40) -> dict:
    """초안을 만들고 → judge.mjs(정답 · 두 사람 · 4칸=실제 동작) → story.py(이야기 선) → 통과만."""
    if kit not in KITS:
        raise ValueError("kit 는 " + ", ".join(KITS))
    rng = random.Random(seed)
    drafts, seen = [], set()
    for i in range(tries):
        d = _draft(kit, star, rng, i, str(seed))
        key = json.dumps(d["initial"], sort_keys=True)
        if key in seen:
            continue
        seen.add(key)
        drafts.append(d)
    verdicts = {r["id"]: r for r in judge(drafts)}
    passed, rejected = [], []
    for d in drafts:
        v = verdicts.get(d["id"], {"ok": False, "error": "판정 없음"})
        st = story.check_fault({k: d[k] for k in ("title", "cause", "card") if k in d})
        why = []
        if not v.get("ok"):
            c = v.get("checks", {})
            if not c.get("answer", {}).get("ok", False): why.append("① 정답")
            if not c.get("two_people", {}).get("ok", False): why.append("② 두 사람")
            if not c.get("consistency", {}).get("ok", True): why.append("4칸≠실제 동작")
            if v.get("error"): why.append(v["error"])
        if not st["ok"]:
            why.append("③ 이야기 선: " + "; ".join(st["problems"]))
        if why:
            rejected.append({"fault": d, "why": why})
        elif len(passed) < n:
            d["solutions"] = v["solutions"]
            passed.append({"fault": d, "verdict": v})
    return {"passed": passed, "rejected": rejected, "drafts": len(drafts)}


def install(faults: list[dict], target: Path | None = None) -> list[Path]:
    """통과한 고장을 프로토타입/faults/ 에 JSON 하나씩 쓰고 화면 묶음을 다시 만든다 (운영자가 '올리기'를 누른 것)."""
    target = target or (PROTO / "faults")
    target.mkdir(parents=True, exist_ok=True)
    paths = []
    for f in faults:
        p = target / f"{f['id']}.json"
        p.write_text(json.dumps(f, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        paths.append(p)
    if target == PROTO / "faults":
        subprocess.run(["node", str(PACK)], check=True, capture_output=True, text=True)
    return paths
