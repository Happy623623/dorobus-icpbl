"""자동 검사 4개 — 전부 결정적·기계적이다(같은 고장이면 언제나 같은 결과).

① 정답이 있다      : 정답 상태가 4칸 모두 통과, 처음 상태는 통과하지 않음.
② 한 사람만으론 못 푼다 : 회로 쪽 칩만 바꾼 모든 조합, 코드 쪽 칩만 바꾼 모든 조합이 다 통과 못 함.
                       (★1은 예외 — 한쪽만 고장인 연습용, 혼자도 가능. 기획/17 5절)
③ 이야기 선 통과    : 금지어 0개, 원인 문장은 평범한 말(story.py).
④ 난이도 추정       : 고장 수(최소로 바꿔야 하는 칩 수)·양쪽 분포·값 맞추기 여부로 ★를 추정해 요청과 맞는지.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from . import judge as judge_mod
from . import schema, sim, story

CHECK_NAMES = {
    "answer": "① 정답이 있다",
    "two_people": "② 한 사람만으론 못 푼다",
    "story": "③ 이야기 선 통과",
    "difficulty": "④ 난이도 추정",
}


@dataclass
class CheckResult:
    key: str
    passed: bool
    detail: str
    data: dict = field(default_factory=dict)
    skipped: bool = False        # 판정기가 없어 건너뜀(통과로 치지만 확인은 안 됨)

    @property
    def name(self) -> str:
        return CHECK_NAMES[self.key]


@dataclass
class Analysis:
    """만질 수 있는 칩의 모든 조합을 한 번 돌린 결과."""

    space: int
    initial: sim.Verdict
    answer: sim.Verdict
    n_solutions: int
    min_edits: int | None                  # 통과까지 최소로 바꿔야 하는 칩 수
    min_solutions: list                    # 최소 수로 통과하는 바꿈들(앞 5개)
    value_needed: bool                     # 값 칩(저항·주파수·속도·기준값)을 안 바꾸고는 통과 불가
    solo: dict                             # side → {'solves', 'best', 'example', 'min_edits'}


def _value_keys(kit: sim.Kit, side: str) -> set:
    return {s.key for s in kit.slots(side) if s.kind == "value"}


def analyze(fault: dict) -> Analysis:
    kit = sim.KITS[fault["kit"]]
    init = fault["initial"]
    vkeys = {side: _value_keys(kit, side) for side in ("circuit", "code")}
    n_sol, min_edits, min_sols, value_free = 0, None, [], False
    solo = {s: {"solves": False, "best": 0, "example": None, "min_edits": None} for s in ("circuit", "code")}

    for st in sim.joint_states(fault):
        v = sim.evaluate_state(fault, st)
        c_same = st["circuit"] == init["circuit"]
        d_same = st["code"] == init["code"]
        # 한쪽만 바꾼 상태(다른 쪽은 처음 그대로) → ②
        for side, other_same in (("circuit", d_same), ("code", c_same)):
            if other_same:
                info = solo[side]
                if v.progress > info["best"]:
                    info["best"] = v.progress
                if v.passed:
                    edits = sum(1 for k, x in st[side].items() if init[side][k] != x)
                    if not info["solves"] or edits < info["min_edits"]:
                        info["solves"], info["min_edits"] = True, edits
                        info["example"] = sim.diff(fault, st)
        if not v.passed:
            continue
        n_sol += 1
        changes = sim.diff(fault, st)
        edits = sum(len(x) for x in changes.values())
        if min_edits is None or edits < min_edits:
            min_edits, min_sols = edits, [changes]
        elif edits == min_edits and len(min_sols) < 5:
            min_sols.append(changes)
        if not any(k in vkeys[side] for side, ch in changes.items() for k in ch):
            value_free = True

    return Analysis(
        space=sim.space_size(fault),
        initial=sim.evaluate(fault),
        answer=sim.evaluate_state(fault, sim.answer_state(fault)),
        n_solutions=n_sol,
        min_edits=min_edits,
        min_solutions=min_sols,
        value_needed=n_sol > 0 and not value_free,
        solo=solo,
    )


def _fmt_changes(fault: dict, changes: dict) -> str:
    out = []
    for side in ("circuit", "code"):
        for k, v in (changes or {}).get(side, {}).items():
            side_ko = "회로" if side == "circuit" else "코드"
            out.append(f"{side_ko} {k} {fault['initial'][side][k]}→{v}")
    return ", ".join(out) or "(바꿈 없음)"


# ---------------------------------------------------------------- 검사 4개

def check_answer(fault: dict, a: Analysis) -> CheckResult:
    if a.initial.passed:
        return CheckResult("answer", False, "처음 상태가 이미 4칸을 통과해요 — 고장이 아니에요",
                           {"initial": a.initial.as_list()})
    if not a.answer.passed:
        return CheckResult("answer", False, f"정답 상태가 통과하지 못해요: {a.answer.line()}",
                           {"answer": a.answer.as_list()})
    note = f" · 시험 기록: {'; '.join(a.answer.notes)}" if a.answer.notes else ""
    return CheckResult(
        "answer", True,
        f"처음: {a.initial.line()} · 정답: 4칸 통과 · 통과하는 조합 {a.n_solutions}개/{a.space}개{note}",
        {"initial_stop": a.initial.first_fail, "n_solutions": a.n_solutions, "space": a.space},
    )


def check_two_people(fault: dict, a: Analysis) -> CheckResult:
    c, d = a.solo["circuit"], a.solo["code"]
    summary = f"회로만 {c['best']}/4 · 코드만 {d['best']}/4"
    data = {"circuit_alone": c["best"], "code_alone": d["best"],
            "circuit_solves": c["solves"], "code_solves": d["solves"]}
    if fault["star"] == 1:
        who = [n for n, x in (("회로 담당", c), ("코드 담당", d)) if x["solves"]]
        tail = f"{'·'.join(who)} 혼자 풀 수 있음(허용)" if who else "혼자서는 못 풂"
        return CheckResult("two_people", True, f"★1 연습 고장이라 검사 제외 — {summary}, {tail}", data)
    for name, info in (("회로 담당", c), ("코드 담당", d)):
        if info["solves"]:
            return CheckResult("two_people", False,
                               f"{name} 혼자 풀려요: {_fmt_changes(fault, info['example'])} ({summary})", data)
    return CheckResult("two_people", True, summary, data)


def check_story(fault: dict) -> CheckResult:
    r = story.check_fault(fault)
    if r["ok"]:
        return CheckResult("story", True, "금지어 0개 · 원인 문장 평범한 말", {"hits": 0})
    return CheckResult("story", False, " / ".join(r["problems"]), {"hits": len(r["hits"]), "problems": r["problems"]})


def estimate_star(a: Analysis) -> tuple:
    """(추정 ★, 이유). 기획/17 5절: ★1 한쪽에 하나 · ★2 양쪽에 하나씩 · ★3 양쪽 + 값 맞추기."""
    if a.min_edits is None:
        return None, "통과하는 조합이 없어요"
    solo_sides = [s for s in ("circuit", "code") if a.solo[s]["solves"]]
    if solo_sides:
        e = min(a.solo[s]["min_edits"] for s in solo_sides)
        who = "회로" if solo_sides[0] == "circuit" else "코드"
        if e <= 2:
            return 1, f"{who} 혼자 {e}곳 고치면 풀림"
        return 2, f"{who} 혼자 풀리지만 {e}곳을 고쳐야 함"
    if a.value_needed:
        return 3, f"양쪽 모두 고쳐야 하고 값 맞추기가 필요함(최소 {a.min_edits}곳)"
    if a.min_edits >= 5:
        return 3, f"양쪽 모두 고쳐야 하고 고칠 곳이 많음(최소 {a.min_edits}곳)"
    return 2, f"양쪽 모두 고쳐야 함(최소 {a.min_edits}곳, 값 맞추기 없음)"


def check_difficulty(fault: dict, a: Analysis) -> CheckResult:
    est, why = estimate_star(a)
    data = {"estimate": est, "min_edits": a.min_edits, "value_needed": a.value_needed}
    if est == fault["star"]:
        return CheckResult("difficulty", True, f"추정 ★{est} — {why}", data)
    shown = f"★{est}" if est else "없음"
    return CheckResult("difficulty", False, f"요청 ★{fault['star']}인데 추정 {shown} — {why}", data)


# ---------------------------------------------------------------- v2: judge.mjs로 ①②④ (판정 코드 하나)

def _side_best(info: dict):
    for k in ("bestCells", "best", "progress"):
        if isinstance(info.get(k), int) and not isinstance(info.get(k), bool):
            return info[k]
    return None


def _solo_summary(c: dict, d: dict) -> str:
    def one(ko, x):
        b = _side_best(x)
        if b is not None:
            return f"{ko}만 {b}/4"
        return f"{ko}만 {'풀림' if x.get('passes') else '못 풂'}"
    return f"{one('회로', c)} · {one('코드', d)}"


def judge_answer(fault: dict) -> CheckResult:
    first = judge_mod.run(fault, schema.state_after(fault))
    if first.get("pass"):
        return CheckResult("answer", False, "처음 상태가 이미 4칸을 통과해요 — 고장이 아니에요", {"initial": first})
    bad = []
    for ans in fault["answers"]:
        r = judge_mod.run(fault, schema.state_after(fault, ans))
        if not r.get("pass"):
            bad.append(f"정답 '{ans['label']}'이 통과하지 못해요: {r.get('stopCell')} {r.get('why', '')}".strip())
    if bad:
        return CheckResult("answer", False, " / ".join(bad), {"initial_stop": first.get("stopCell")})
    return CheckResult(
        "answer", True,
        f"처음: {first.get('stopCell', '?')} 칸에서 멈춤({first.get('why', '')}) · 정답 {len(fault['answers'])}개 모두 4칸 통과",
        {"initial_stop": first.get("stopCell"), "n_answers": len(fault["answers"])},
    )


def judge_two_people(fault: dict, solo: dict) -> CheckResult:
    c, d = solo.get("circuit", {}), solo.get("code", {})
    summary = _solo_summary(c, d)
    data = {"circuit_alone": _side_best(c), "code_alone": _side_best(d),
            "circuit_solves": bool(c.get("passes")), "code_solves": bool(d.get("passes"))}
    if fault["star"] == 1 or fault.get("practice"):
        who = [n for n, x in (("회로 담당", c), ("코드 담당", d)) if x.get("passes")]
        tail = f"{'·'.join(who)} 혼자 풀 수 있음(허용)" if who else "혼자서는 못 풂"
        return CheckResult("two_people", True, f"★1 연습 고장이라 검사 제외 — {summary}, {tail}", data)
    for name, info in (("회로 담당", c), ("코드 담당", d)):
        if info.get("passes"):
            return CheckResult("two_people", False, f"{name} 혼자 풀려요 ({summary})", data)
    return CheckResult("two_people", True, summary, data)


def estimate_star_v2(fault: dict, solo: dict) -> tuple:
    """정답이 바꾸는 칸 수 + 혼자 풀림으로 ★ 추정(기획/17 5절, 템플릿 규칙과 같은 뜻).

    한쪽 혼자 풀림 → ★1 · 양쪽, 합 2곳 → ★2 · 양쪽, 3곳 이상이거나 값 맞추기가 꼭 필요 → ★3.
    """
    edits = [schema.changed_cells(fault, a) for a in fault["answers"]]
    best = min(edits, key=lambda e: len(e["circuit"]) + len(e["code"]))
    n = len(best["circuit"]) + len(best["code"])
    if any(solo.get(s, {}).get("passes") for s in ("circuit", "code")):
        return (1, f"한쪽 혼자 {n}곳 고치면 풀림") if n <= 2 else (2, f"한쪽 혼자 풀리지만 {n}곳을 고쳐야 함")
    value_needed = all(any(k in schema.VALUE_KEYS for k in e["circuit"] + e["code"]) for e in edits)
    if n >= 3:
        return 3, f"양쪽 모두 고쳐야 하고 고칠 곳이 {n}곳"
    if value_needed:
        return 3, f"양쪽 모두 고쳐야 하고 값 맞추기가 필요함({n}곳)"
    return 2, f"양쪽 모두 고쳐야 함({n}곳, 값 맞추기 없음)"


def judge_difficulty(fault: dict, solo: dict) -> CheckResult:
    est, why = estimate_star_v2(fault, solo)
    data = {"estimate": est}
    if est == fault["star"]:
        return CheckResult("difficulty", True, f"추정 ★{est} — {why}", data)
    return CheckResult("difficulty", False, f"요청 ★{fault['star']}인데 추정 ★{est} — {why}", data)


def _skip(key: str) -> CheckResult:
    return CheckResult(key, True, "판정기 없음(judge.mjs) — 건너뜀", {}, skipped=True)


# ---------------------------------------------------------------- 묶음

@dataclass
class FaultReport:
    fault: dict
    errors: list                 # 스키마 오류(있으면 검사 못 함)
    results: list                # CheckResult 4개
    analysis: Analysis | None    # 파이썬 sim으로 판정했을 때만
    backend: str = "sim"         # "judge" | "sim" | "none"(판정기 없음)

    @property
    def passed(self) -> bool:
        return not self.errors and all(r.passed for r in self.results)

    @property
    def verified(self) -> bool:
        """건너뛴 검사 없이 통과."""
        return self.passed and not any(r.skipped for r in self.results)

    def failed_keys(self) -> list:
        if self.errors:
            return ["schema"]
        return [r.key for r in self.results if not r.passed]

    def solo_cell(self) -> str:
        r = next((x for x in self.results if x.key == "two_people"), None)
        if r is None or r.skipped:
            return "건너뜀"
        c, d = r.data.get("circuit_alone"), r.data.get("code_alone")
        if c is None or d is None:
            cs = "풀림" if r.data.get("circuit_solves") else "못 풂"
            ds = "풀림" if r.data.get("code_solves") else "못 풂"
            return f"회로만 {cs}·코드만 {ds}"
        return f"회로만 {c}/4·코드만 {d}/4"


def _run_v1(fault: dict) -> FaultReport:
    errors = schema.validate_v1(fault)
    if errors:
        return FaultReport(fault, errors, [], None, "sim")
    a = analyze(fault)
    results = [check_answer(fault, a), check_two_people(fault, a), check_story(fault), check_difficulty(fault, a)]
    return FaultReport(fault, [], results, a, "sim")


def run_all(fault: dict, judge="auto") -> FaultReport:
    """검사 4개. v2가 기본: ①②④는 judge.mjs(있으면) → 없으면 옛 키트만 파이썬 sim → 새 키트는 건너뜀.

    judge: "auto"(있으면 씀) · False(파이썬 sim만 — 옛 키트 시험용) · True(꼭 써야 함, 없으면 JudgeUnavailable).
    v1 고장(옛 템플릿·AI 초안의 안쪽 모양)은 v1 규칙 + 파이썬 sim으로 본다.
    """
    if schema.is_v1(fault):
        return _run_v1(fault)
    errors = schema.validate_v2(fault)
    if errors:
        return FaultReport(fault, errors, [], None, "none")
    use_judge = judge is True or (judge == "auto" and judge_mod.available())
    if use_judge:
        jv = judge_mod.validate(fault)
        if not jv.get("ok", False):
            errs = [f"judge: {x}" for x in jv.get("errors", [])] or ["judge: 검증 실패"]
            return FaultReport(fault, errs, [], None, "judge")
        solo = judge_mod.solo(fault)
        results = [judge_answer(fault), judge_two_people(fault, solo), check_story(fault),
                   judge_difficulty(fault, solo)]
        return FaultReport(fault, [], results, None, "judge")
    if fault["kit"] in schema.LEGACY_KITS:
        f1 = schema.to_v1(fault)
        a = analyze(f1)
        results = [check_answer(f1, a), check_two_people(f1, a), check_story(fault), check_difficulty(f1, a)]
        return FaultReport(fault, [], results, a, "sim")
    return FaultReport(fault, [], [_skip("answer"), _skip("two_people"), check_story(fault), _skip("difficulty")],
                       None, "none")
