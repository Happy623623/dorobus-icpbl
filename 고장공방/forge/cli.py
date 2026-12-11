"""고장 공방 명령줄: 초안 생성 → 검사 4개 → 통과한 것만 저장 + 보고서.

  python3 run.py --machine wheel --stage 2 --concept pwm --star 2 --n 3 --offline
  python3 run.py --machine harmonia --stage 1 --concept tone --star 3        # 키가 있으면 AI 초안
  python3 run.py --check examples/wheel-3-10.json                            # 이미 있는 고장 검사만
  python3 run.py --list                                                      # 만들 수 있는 조합
"""

from __future__ import annotations

import argparse
import json
import datetime as dt
import sys
from collections import Counter
from pathlib import Path

from . import checks, llm, schema, sim, templates

ROOT = Path(__file__).resolve().parent.parent
MARK = {True: "✓", False: "✗"}


# ---------------------------------------------------------------- 보고서

def _fmt_value(v) -> str:
    return "선(저항 없음)" if v == 0 else str(v)


def _chips(fault: dict) -> str:
    kit = sim.KITS[fault["kit"]]
    out = []
    for side, ko in (("circuit", "회로"), ("code", "코드")):
        items = [f"{kit.slot(side, k).label} [{', '.join(map(str, opts))}]"
                 for k, opts in fault["editable"].get(side, {}).items()]
        out.append(f"{ko} — " + (" · ".join(items) if items else "(없음)"))
    return " / ".join(out)


def _answer(fault: dict) -> str:
    kit = sim.KITS[fault["kit"]]
    out = []
    for side, ko in (("circuit", "회로"), ("code", "코드")):
        for k, v in fault["answer"].get(side, {}).items():
            out.append(f"{ko} {kit.slot(side, k).label} {_fmt_value(fault['initial'][side][k])} → {_fmt_value(v)}")
    return " · ".join(out)


def _measure_line(fault: dict) -> str:
    st = sim.merge(fault)
    pts = []
    for p in (f"D{st['code']['pin']}", st["circuit"]["wire"], "부품+", "부품-"):
        if p == "없음" or any(p == x.split(" =")[0] for x in pts):
            continue
        m = sim.measure(fault, st, p)
        pts.append(f"{p} = {m['volts']:g}V" + (f" ({m['note']})" if m["note"] else ""))
    return " · ".join(pts)


def _native(fault: dict) -> str:
    return " · ".join(f"{n['when']} {n['color']}" + (f"→{n['toward']}" if n.get("toward") else "")
                      for n in fault["native"])


def _check_cell(rep: checks.FaultReport, key: str) -> str:
    r = next(x for x in rep.results if x.key == key)
    if key == "two_people":
        a = rep.analysis
        return f"{MARK[r.passed]} 회로만 {a.solo['circuit']['best']}/4·코드만 {a.solo['code']['best']}/4"
    if key == "story":
        return f"{MARK[r.passed]} 금지어 {r.data.get('hits', 0)}"
    if key == "difficulty":
        est = r.data.get("estimate")
        return f"{MARK[r.passed]} 추정 ★{est}" if est else f"{MARK[r.passed]} 추정 없음"
    return MARK[r.passed]


def render_report(req: dict, generator: str, passed: list, rejected: list, invalid: list,
                  meta: dict | None = None) -> str:
    """passed·rejected = [FaultReport], invalid = [(번호, 이유)] (AI 초안 중 모양부터 틀린 것)."""
    meta = meta or {}
    total = len(passed) + len(rejected) + len(invalid)
    why = Counter(k for rep in rejected for k in rep.failed_keys())
    why_txt = ", ".join(f"{checks.CHECK_NAMES.get(k, '형식')} {n}" for k, n in why.items())
    if invalid:
        why_txt = (why_txt + ", " if why_txt else "") + f"형식 {len(invalid)}"
    L = [
        f"# 고장 공방 보고서 — {req['date_label']}",
        "",
        f"- 요청: {schema.MACHINES[req['machine']]} · {req['stage']}단계 · {schema.CONCEPTS[req['concept']]} · "
        f"★{req['star']} · {req['n']}개",
        f"- 생성기: {generator}",
        f"- 결과: 초안 {total}개 → **통과 {len(passed)}개** · 탈락 {total - len(passed)}개"
        + (f" ({why_txt})" if why_txt else ""),
    ]
    if meta.get("usage"):
        L.append(f"- 토큰: {meta['usage']}")
    L += ["", "| 초안 | 제목 | ① 정답 | ② 둘이서 | ③ 이야기 선 | ④ 난이도 | 결과 |",
          "|---|---|---|---|---|---|---|"]
    for rep in passed + rejected:
        f = rep.fault
        if rep.errors:
            L.append(f"| {f['id']} | {f.get('title', '')} | 형식 ✗ | | | | 탈락 |")
            continue
        cells = [_check_cell(rep, k) for k in ("answer", "two_people", "story", "difficulty")]
        L.append(f"| {f['id']} | {f['title']} | " + " | ".join(cells) + f" | {'올림' if rep.passed else '탈락'} |")
    for i, reason in invalid:
        L.append(f"| AI 초안 #{i} | — | 형식 ✗ | | | | 탈락 |")

    L += ["", "## 통과한 초안 (내일 전광판 후보)", ""]
    if not passed:
        L.append("(없음)")
    for i, rep in enumerate(passed, start=1):
        f = rep.fault
        L += [
            f"### {i}. {f['title']} ★{f['star']}",
            "",
            f"- id: `{f['id']}` · 틀: `{f['source']}`",
            f"- 원인 문장: \"{f['cause']}\"",
            f"- 개념 태그: {', '.join(f['concepts'])}",
            f"- 회로 쪽(처음): {sim.describe_side(f['kit'], 'circuit', f['initial']['circuit'])}",
            "- 코드 쪽(처음):",
            "",
            "```cpp",
            sim.render_code(f["kit"], f["initial"]["code"]),
            "```",
            "",
            f"- 판에 나오는 칩: {_chips(f)}",
            f"- 정답: {_answer(f)}",
            f"- 처음 상태로 가상 시험: {rep.analysis.initial.line()}",
            f"- 측정기(처음 상태): {_measure_line(f)}",
            f"- 네이티: {_native(f)}",
        ]
        if f.get("goal"):
            L.append(f"- 목표값: {f['goal']}")
        if f.get("notes"):
            L.append(f"- 메모: {f['notes']}")
        L.append("- 검사:")
        L += [f"  - {MARK[r.passed]} {r.name} — {r.detail}" for r in rep.results]
        L.append("")

    if rejected or invalid:
        L += ["## 탈락한 초안 (왜 떨어졌나)", ""]
        for rep in rejected:
            f = rep.fault
            if rep.errors:
                L.append(f"- `{f.get('id')}` 형식: {'; '.join(rep.errors[:3])}")
                continue
            bad = [r for r in rep.results if not r.passed]
            L.append(f"- `{f['id']}` {f['title']} (틀 `{f['source']}`): "
                     + " / ".join(f"{r.name}: {r.detail}" for r in bad))
        for i, reason in invalid:
            L.append(f"- AI 초안 #{i} 형식: {reason}")
        L.append("")
    L += ["---", "검사는 모두 결정적이다: 같은 고장 JSON이면 언제나 같은 결과. "
          "② 는 회로 쪽 칩만·코드 쪽 칩만 바꾼 모든 조합을 실제로 다 돌려 본 결과다.", ""]
    return "\n".join(L)


# ---------------------------------------------------------------- 저장

def save_faults(path: Path, date_label: str, run_info: dict, reports: list) -> dict:
    data = {"schema": schema.FILE_SCHEMA_ID, "date": date_label, "runs": [], "faults": [], "checks": {}, "board": []}
    if path.exists():
        old = schema.load(path)
        if old.get("schema") == schema.FILE_SCHEMA_ID:
            data.update({k: old.get(k, data[k]) for k in ("runs", "faults", "checks")})
    by_id = {f["id"]: f for f in data["faults"]}
    for rep in reports:
        by_id[rep.fault["id"]] = rep.fault
        data["checks"][rep.fault["id"]] = [{"key": r.key, "name": r.name, "passed": r.passed, "detail": r.detail}
                                           for r in rep.results]
    data["faults"] = list(by_id.values())
    data["runs"].append(run_info)
    data["board"] = [schema.board_entry(f) for f in data["faults"]]
    schema.dump(data, path)
    return data


# ---------------------------------------------------------------- 명령

def _list() -> int:
    print("만들 수 있는 고장 (기계 · 단계 → 키트 · 개념별 ★)")
    for (m, s), (kit, cs) in schema.CATALOG.items():
        print(f"- {schema.MACHINES[m]}({m}) {s}단계 → {kit}")
        for c in cs:
            stars = templates.available(m, s, c)
            print(f"    --concept {c:<13} {schema.CONCEPTS[c]:<18} ★{'·★'.join(map(str, stars))}")
    return 0


def _check_files(paths: list) -> int:
    ok_all = True
    for p in paths:
        data = schema.load(p)
        faults = data["faults"] if data.get("schema") == schema.FILE_SCHEMA_ID else [data]
        for f in faults:
            rep = checks.run_all(f)
            ok_all &= rep.passed
            print(f"{'통과' if rep.passed else '탈락'}  {f.get('id')}  {f.get('title', '')}")
            if rep.errors:
                for e in rep.errors:
                    print(f"    형식 ✗ {e}")
                continue
            print(f"    처음 상태: {rep.analysis.initial.line()}")
            for r in rep.results:
                print(f"    {MARK[r.passed]} {r.name} — {r.detail}")
    return 0 if ok_all else 1


def _kits(a) -> int:
    """키트 고장(무드등 · 초음파 피아노 · 적외선 신호): 초안 → judge.mjs(화면·서버와 같은 엔진) → 이야기 선 → 통과만 저장(--install 이면 시안에 올림)."""
    from . import kitgen
    if a.star is None:
        print("--star 1~3 이 필요해요")
        return 2
    date = a.date or dt.date.today().strftime("%Y%m%d")
    seed = a.seed if a.seed is not None else int(date)
    try:
        res = kitgen.generate(a.kit, a.star, a.n, seed=seed)
    except kitgen.JudgeUnavailable as e:
        print(str(e))
        return 2
    print(f"고장 공방 · 키트 {a.kit} · ★{a.star} · 초안 {res['drafts']}개 (seed {seed})")
    for p in res["passed"]:
        f, v = p["fault"], p["verdict"]
        c = v["checks"]["consistency"]
        print(f"  [올림] {f['id']}  {f['title']}  ✓정답 ✓두사람 ✓4칸=실제({c.get('states')}상태) ✓이야기  · 처음: {v['firstLog']}")
    for r in res["rejected"][:5]:
        print(f"  [탈락] {r['fault']['id']}  {' · '.join(r['why'])}")
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    path = out / f"kit-faults-{date}-{a.kit}-star{a.star}.json"
    path.write_text(json.dumps([p["fault"] for p in res["passed"]], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"통과 {len(res['passed'])}개 / 탈락 {len(res['rejected'])}개 · 저장: {path}")
    if a.install and res["passed"]:
        paths = kitgen.install([p["fault"] for p in res["passed"]])
        print("  시안에 올림: " + ", ".join(x.name for x in paths) + " (js/faults-data.js 다시 묶음)")
    return 0 if len(res["passed"]) >= a.n else 1


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="run.py", description="고장 공방 — AI 고장 생성기 + 자동 검사 4개")
    ap.add_argument("--machine", choices=list(schema.MACHINES))
    ap.add_argument("--stage", type=int, choices=(1, 2, 3))
    ap.add_argument("--concept", choices=list(schema.CONCEPTS))
    ap.add_argument("--star", type=int, choices=(1, 2, 3))
    ap.add_argument("--n", type=int, default=3, help="통과시킬 초안 수(기본 3)")
    ap.add_argument("--offline", action="store_true", help="AI 없이 템플릿 생성기만(키 필요 없음)")
    ap.add_argument("--seed", type=int, help="템플릿 무작위 씨앗(기본: 날짜)")
    ap.add_argument("--date", help="YYYYMMDD (기본: 오늘)")
    ap.add_argument("--out", default=str(ROOT / "out"), help="결과 폴더(기본 out/)")
    ap.add_argument("--effort", default=llm.EFFORT, choices=("low", "medium", "high", "xhigh", "max"))
    ap.add_argument("--check", nargs="+", metavar="JSON", help="이미 있는 고장 JSON을 검사만")
    ap.add_argument("--list", action="store_true", help="만들 수 있는 조합 보기")
    ap.add_argument("--kit", choices=("mood", "sonar", "ir"), help="키트 고장 (mood 조도센서 · sonar 초음파 · ir 적외선) — 판정은 judge.mjs")
    ap.add_argument("--install", action="store_true", help="--kit: 통과한 고장을 프로토타입/faults/ 에 올리고 화면 묶음을 다시 만든다")
    a = ap.parse_args(argv)

    if a.list:
        return _list()
    if a.kit:
        return _kits(a)
    if a.check:
        return _check_files(a.check)
    missing = [k for k in ("machine", "stage", "concept", "star") if getattr(a, k) is None]
    if missing:
        ap.error("다음 값이 필요해요: " + ", ".join("--" + k for k in missing))
    if (a.machine, a.stage) not in schema.CATALOG:
        print(f"{schema.MACHINES[a.machine]} {a.stage}단계는 아직 고장 틀이 없어요. --list 로 확인하세요.")
        return 2
    if a.concept not in schema.concepts_for(a.machine, a.stage):
        print(f"{schema.MACHINES[a.machine]} {a.stage}단계 개념은 {', '.join(schema.concepts_for(a.machine, a.stage))} 이에요.")
        return 2
    if a.n < 1 or a.n > 10:
        print("--n 은 1~10")
        return 2

    date = a.date or dt.date.today().strftime("%Y%m%d")
    date_label = f"{date[:4]}-{date[4:6]}-{date[6:]}"
    req = {"machine": a.machine, "stage": a.stage, "concept": a.concept, "star": a.star, "n": a.n,
           "date": date, "date_label": date_label}
    print(f"고장 공방: {schema.MACHINES[a.machine]} {a.stage}단계 · {schema.CONCEPTS[a.concept]} · ★{a.star} · {a.n}개")

    invalid, meta = [], {}
    if a.offline:
        seed = a.seed if a.seed is not None else int(date)
        try:
            res = templates.generate(a.machine, a.stage, a.concept, a.star, a.n, seed=seed, date=date)
        except templates.TemplateUnavailable as e:
            print(str(e))
            return 2
        reports = [res["reports"][f["id"]] for f in res["passed"] + res["rejected"]]
        generator = f"템플릿 변형(오프라인, seed {seed}, 후보 {len(reports)}개)"
    else:
        try:
            res = llm.generate(a.machine, a.stage, a.concept, a.star, a.n, date=date, effort=a.effort)
        except llm.LLMUnavailable as e:
            print(str(e))
            return 2
        except llm.LLMError as e:
            print(f"AI 초안 실패: {e}")
            return 1
        reports = [checks.run_all(f) for f in res["faults"]]
        invalid = res["invalid"]
        meta = {"usage": res["usage"]}
        generator = f"생성형 AI({res['model']}, effort {a.effort}, 시도 {res['attempts']}회)"

    passed = [r for r in reports if r.passed]
    rejected = [r for r in reports if not r.passed]
    for rep in reports:
        f = rep.fault
        tag = "올림" if rep.passed else "탈락"
        cells = " ".join(f"{MARK[r.passed]}{r.key}" for r in rep.results) if not rep.errors else "형식✗"
        print(f"  [{tag}] {f['id']}  {f.get('title', '')}  {cells}")
    for i, why in invalid:
        print(f"  [탈락] AI 초안 #{i}  형식✗ {why}")

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    faults_path = out / f"faults-{date}.json"
    report_path = out / f"report-{date}-{a.machine}-s{a.stage}-{a.concept}-star{a.star}.md"
    run_info = {"request": {k: req[k] for k in ("machine", "stage", "concept", "star", "n")},
                "generator": generator, "passed": [r.fault["id"] for r in passed],
                "rejected": len(rejected) + len(invalid),
                "at": dt.datetime.now().isoformat(timespec="seconds")}
    save_faults(faults_path, date_label, run_info, passed)
    report_path.write_text(render_report(req, generator, passed, rejected, invalid, meta), encoding="utf-8")
    print(f"통과 {len(passed)}개 / 탈락 {len(rejected) + len(invalid)}개")
    print(f"  저장: {faults_path}")
    print(f"  보고서: {report_path}")
    return 0 if len(passed) >= a.n else 1


if __name__ == "__main__":
    sys.exit(main())
