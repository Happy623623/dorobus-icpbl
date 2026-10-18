"""자동 검사 4개 — 전부 결정적·기계적이다(같은 고장이면 언제나 같은 결과).

① 정답이 있다      : 정답 상태가 4칸 모두 통과, 처음 상태는 통과하지 않음.
② 한 사람만으론 못 푼다 : 회로 쪽 칩만 바꾼 모든 조합, 코드 쪽 칩만 바꾼 모든 조합이 다 통과 못 함.
                       (★1은 예외 — 한쪽만 고장인 연습용, 혼자도 가능. 기획/17 5절)
③ 이야기 선 통과    : 금지어 0개, 원인 문장은 평범한 말(story.py).
④ 난이도 추정       : 고장 수(최소로 바꿔야 하는 칩 수)·양쪽 분포·값 맞추기 여부로 ★를 추정해 요청과 맞는지.
"""

from __future__ import annotations

from dataclasses import dataclass, field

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


@dataclass
class FaultReport:
    fault: dict
    errors: list                 # 스키마 오류(있으면 검사 못 함)
    results: list                # CheckResult 4개
    analysis: Analysis | None

    @property
    def passed(self) -> bool:
        return not self.errors and all(r.passed for r in self.results)

    def failed_keys(self) -> list:
        if self.errors:
            return ["schema"]
        return [r.key for r in self.results if not r.passed]


def run_all(fault: dict) -> FaultReport:
    errors = schema.validate(fault)
    if errors:
        return FaultReport(fault, errors, [], None)
    a = analyze(fault)
    results = [check_answer(fault, a), check_two_people(fault, a), check_story(fault), check_difficulty(fault, a)]
    return FaultReport(fault, [], results, a)
