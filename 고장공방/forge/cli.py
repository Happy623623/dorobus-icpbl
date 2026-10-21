"""고장 공방 명령줄: 초안 생성 → 검사 4개 → 통과한 것만 저장 + 보고서.

  python3 run.py --machine wheel --stage 1 --star 2 --n 3 --offline          # v2 틀(레벨 3 조도센서)
  python3 run.py --machine harmonia --level 0 --star 3 --n 2 --offline       # 옛 키트(레벨 0 기본 회로)
  python3 run.py --machine wheel --stage 2 --concept pwm --star 2 --n 3 --offline   # 옛(v1) 개념 틀
  python3 run.py --machine harmonia --stage 1 --concept tone --star 3        # 키가 있으면 AI 초안(v1 틀)
  python3 run.py --check examples/wheel-3-10.json                            # 이미 있는 고장 검사만
  python3 run.py --list                                                      # 만들 수 있는 조합
"""

from __future__ import annotations

import argparse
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
    if r.skipped:
        return "– 판정기 없음"
    if key == "two_people":
        return f"{MARK[r.passed]} {rep.solo_cell()}"
    if key == "story":
        return f"{MARK[r.passed]} 금지어 {r.data.get('hits', 0)}"
    if key == "difficulty":
        est = r.data.get("estimate")
        return f"{MARK[r.passed]} 추정 ★{est}" if est else f"{MARK[r.passed]} 추정 없음"
    return MARK[r.passed]


def _level_cell(f: dict) -> str:
    if schema.is_v1(f):
        return "v1"
    return f"L{f['level']}" if f["level"] else "—"


def _concept_cell(f: dict) -> str:
    if schema.is_v1(f):
        return ", ".join(f.get("concepts", []))
    return f"{f['concept']['name']}({f['concept']['dimc']})"


def _v2_side(f: dict, side: str) -> str:
    return " · ".join(f"{schema.SLOT_KO.get(k, k)} {schema._fmt(v)}" for k, v in f["initial"][side].items())


def _v2_chips(f: dict) -> str:
    out = []
    for side, ko in (("circuit", "회로"), ("code", "코드")):
        items = [f"{schema.SLOT_KO.get(k, k)} [{', '.join(schema._fmt(o) for o in opts)}]"
                 for k, opts in f["editable"].get(side, {}).items()]
        out.append(f"{ko} — " + (" · ".join(items) if items else "(없음)"))
    return " / ".join(out)


def _detail_v1(rep: checks.FaultReport) -> list:
    f = rep.fault
    return [
        f"- 개념 태그: {', '.join(f['concepts'])} · v1(옛 키트 `{f['kit']}` — v2에 없는 키트면 v1 그대로 저장)",
        f"- 회로 쪽(처음): {sim.describe_side(f['kit'], 'circuit', f['initial']['circuit'])}",
        "- 코드 쪽(처음):", "", "```cpp", sim.render_code(f["kit"], f["initial"]["code"]), "```", "",
        f"- 판에 나오는 칩: {_chips(f)}",
        f"- 정답: {_answer(f)}",
        f"- 처음 상태로 가상 시험: {rep.analysis.initial.line()}",
        f"- 측정기(처음 상태): {_measure_line(f)}",
    ]


def _detail_v2(rep: checks.FaultReport) -> list:
    f = rep.fault
    c = f["concept"]
    L = [
        f"- 레벨 {f['level'] or '없음(옛 고장)'} · 개념 **{c['name']}**({c['dimc']}) · 키트 `{f['kit']}` · 장소 {f['place']}"
        + (" · 연습(★1)" if f.get("practice") else ""),
        f"- 가상 시험 환경: {f.get('scene', {}).get('label', '')}",
        f"- 회로 쪽(처음): {_v2_side(f, 'circuit')}",
        f"- 코드 쪽(처음): {_v2_side(f, 'code')}",
        f"- 판에 나오는 칩: {_v2_chips(f)}",
        "- 정답: " + " / ".join(a["label"] for a in f["answers"]),
        f"- 판정: {'judge.mjs' if rep.backend == 'judge' else ('파이썬 sim(옛 키트)' if rep.backend == 'sim' else '판정기 없음 — ①②④ 건너뜀')}",
    ]
    if c.get("card"):
        L.append(f"- 개념 카드: 「{c['card']['title']}」 {c['card']['line']}")
    return L


def render_report(req: dict, generator: str, passed: list, rejected: list, invalid: list,
                  meta: dict | None = None) -> str:
    """passed·rejected = [FaultReport], invalid = [(번호, 이유)] (AI 초안 중 모양부터 틀린 것)."""
    meta = meta or {}
    total = len(passed) + len(rejected) + len(invalid)
    why = Counter(k for rep in rejected for k in rep.failed_keys())
    why_txt = ", ".join(f"{checks.CHECK_NAMES.get(k, '형식')} {n}" for k, n in why.items())
    if invalid:
        why_txt = (why_txt + ", " if why_txt else "") + f"형식 {len(invalid)}"
    skipped = sum(1 for rep in passed if not rep.verified)
    L = [
        f"# 고장 공방 보고서 — {req['date_label']}",
        "",
        f"- 요청: {schema.MACHINES[req['machine']]} · {req['stage']}단계 · {req['what']} · ★{req['star']} · {req['n']}개",
        f"- 생성기: {generator}",
        f"- 결과: 초안 {total}개 → **통과 {len(passed)}개** · 탈락 {total - len(passed)}개"
        + (f" ({why_txt})" if why_txt else ""),
    ]
    if skipped:
        L.append(f"- 주의: 통과 {skipped}개는 판정기(judge.mjs)가 없어 ①②④를 건너뛰었다. 판정기를 붙이고 `--check`로 다시 본다.")
    if meta.get("usage"):
        L.append(f"- 토큰: {meta['usage']}")
    L += ["", "| 초안 | 제목 | 레벨 | 개념 | ① 정답 | ② 둘이서 | ③ 이야기 선 | ④ 난이도 | 결과 |",
          "|---|---|---|---|---|---|---|---|---|"]
    for rep in passed + rejected:
        f = rep.fault
        lv = _level_cell(f) if not rep.errors else ""
        cn = _concept_cell(f) if not rep.errors else ""
        if rep.errors:
            L.append(f"| {f.get('id')} | {f.get('title', '')} | {lv} | {cn} | 형식 ✗ | | | | 탈락 |")
            continue
        cells = [_check_cell(rep, k) for k in ("answer", "two_people", "story", "difficulty")]
        L.append(f"| {f['id']} | {f['title']} | {lv} | {cn} | " + " | ".join(cells)
                 + f" | {'올림' if rep.passed else '탈락'} |")
    for i, reason in invalid:
        L.append(f"| AI 초안 #{i} | — | | | 형식 ✗ | | | | 탈락 |")

    L += ["", "## 통과한 초안 (내일 전광판 후보)", ""]
    if not passed:
        L.append("(없음)")
    for i, rep in enumerate(passed, start=1):
        f = rep.fault
        L += [f"### {i}. {f['title']} ★{f['star']}", "",
              f"- id: `{f['id']}` · 틀: `{f['source']}`",
              f"- 원인 문장: \"{f['cause']}\""]
        L += _detail_v1(rep) if schema.is_v1(f) else _detail_v2(rep)
        L.append(f"- 네이티: {_native(f)}")
        if f.get("notes"):
            L.append(f"- 메모: {f['notes']}")
        L.append("- 검사:")
        L += [f"  - {'–' if r.skipped else MARK[r.passed]} {r.name} — {r.detail}" for r in rep.results]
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
          "①②④는 프로토타입과 같은 판정기(`프로토타입/tools/judge.mjs`)로 본다 — 판정 코드는 하나다. "
          "판정기가 없으면 옛 키트(led·buzzer)만 파이썬 sim으로 대신 본다.", ""]
    return "\n".join(L)


# ---------------------------------------------------------------- 저장

def _to_v2(fault: dict) -> dict:
    """저장은 v2로. 옛 키트 v1은 올리고, v2에 없는 v1 키트(motor·옛 light)는 v1 그대로 둔다."""
    if schema.is_v1(fault) and fault.get("kit") in schema.LEGACY_KITS:
        return schema.upgrade_v1(fault)
    return fault


def save_faults(path: Path, date_label: str, run_info: dict, reports: list) -> dict:
    data = {"schema": schema.FILE_SCHEMA_ID2, "date": date_label, "runs": [], "faults": [], "checks": {}, "board": []}
    if path.exists():
        old = schema.load(path)
        if old.get("schema") in (schema.FILE_SCHEMA_ID, schema.FILE_SCHEMA_ID2):
            data.update({k: old.get(k, data[k]) for k in ("runs", "faults", "checks")})
    by_id = {f["id"]: f for f in data["faults"]}
    for rep in reports:
        f = _to_v2(rep.fault)
        by_id[f["id"]] = f
        data["checks"][f["id"]] = [{"key": r.key, "name": r.name, "passed": r.passed, "skipped": r.skipped,
                                    "detail": r.detail} for r in rep.results]
    data["faults"] = list(by_id.values())
    data["runs"].append(run_info)
    data["board"] = [schema.board_entry(f) for f in data["faults"]]
    schema.dump(data, path)
    return data


# ---------------------------------------------------------------- 명령

def _list() -> int:
    print("만들 수 있는 고장 v2 (기계 · 단계 → 키트 · 레벨 · 개념, --offline 템플릿 ★1·★2·★3)")
    for (m, s), ent in schema.CATALOG.items():
        c = schema.CONCEPTS[ent["concept"]]
        tail = "" if ent["template"] else "  ← 아직 틀 없음"
        print(f"- {schema.MACHINES[m]}({m}) {s}단계 → {ent['kit']} · 레벨 {ent['level']} · {c['name']}({c['dimc']})"
              f" · {ent['place']}{tail}")
    print("- --level 0 → 옛 키트 '기본 회로': " + ", ".join(
        f"{schema.MACHINES[m]} {k}" for m, (k, _p) in schema.LEGACY_CATALOG.items()))
    print("\n옛(v1) 개념별 틀 — --concept 로 고르면 v1 틀로 만들고 옛 키트는 v2로 올려 저장")
    for (m, s), (kit, cs) in schema.CATALOG_V1.items():
        print(f"- {schema.MACHINES[m]}({m}) {s}단계 → {kit}")
        for c in cs:
            stars = templates.available(m, s, c)
            print(f"    --concept {c:<13} {schema.CONCEPTS_V1[c]:<18} ★{'·★'.join(map(str, stars))}")
    return 0


def _check_files(paths: list) -> int:
    ok_all = True
    for p in paths:
        data = schema.load(p)
        is_file = data.get("schema") in (schema.FILE_SCHEMA_ID, schema.FILE_SCHEMA_ID2)
        faults = data["faults"] if is_file else [data]
        for f in faults:
            rep = checks.run_all(f)
            ok_all &= rep.passed
            tag = "통과" if rep.passed else "탈락"
            lv = "" if rep.errors else f"  [{_level_cell(f)} · {_concept_cell(f)}]"
            print(f"{tag}  {f.get('id')}  {f.get('title', '')}{lv}")
            if rep.errors:
                for e in rep.errors:
                    print(f"    형식 ✗ {e}")
                continue
            if rep.analysis is not None:
                print(f"    처음 상태: {rep.analysis.initial.line()}")
            for r in rep.results:
                print(f"    {'–' if r.skipped else MARK[r.passed]} {r.name} — {r.detail}")
    return 0 if ok_all else 1


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="run.py", description="고장 공방 — AI 고장 생성기 + 자동 검사 4개 (고장 JSON v2)")
    ap.add_argument("--machine", choices=list(schema.MACHINES))
    ap.add_argument("--stage", type=int, choices=(1, 2, 3), default=None)
    ap.add_argument("--level", type=int, choices=range(0, 9), metavar="N",
                    help="DLS 레벨 0~8 (0 = 옛 키트 '기본 회로'). 비우면 기계·단계의 레벨")
    ap.add_argument("--concept", choices=list(schema.CONCEPTS_V1),
                    help="옛(v1) 개념 틀로 만들기(AI 초안도 이 길). 비우면 v2 틀")
    ap.add_argument("--star", type=int, choices=(1, 2, 3))
    ap.add_argument("--n", "--count", dest="n", type=int, default=3, help="통과시킬 초안 수(기본 3)")
    ap.add_argument("--offline", action="store_true", help="AI 없이 템플릿 생성기만(키 필요 없음)")
    ap.add_argument("--seed", type=int, help="템플릿 무작위 씨앗(기본: 날짜)")
    ap.add_argument("--date", help="YYYYMMDD (기본: 오늘)")
    ap.add_argument("--out", default=str(ROOT / "out"), help="결과 폴더(기본 out/)")
    ap.add_argument("--effort", default=llm.EFFORT, choices=("low", "medium", "high", "xhigh", "max"))
    ap.add_argument("--check", nargs="+", metavar="JSON", help="이미 있는 고장 JSON을 검사만(v1·v2 모두)")
    ap.add_argument("--list", action="store_true", help="만들 수 있는 조합 보기")
    a = ap.parse_args(argv)

    if a.list:
        return _list()
    if a.check:
        return _check_files(a.check)
    if a.machine is None:
        ap.error("--machine 이 필요해요")
    if a.stage is None:
        a.stage = 1
    if a.star is None:
        a.star = 2
    if a.n < 1 or a.n > 10:
        print("--n 은 1~10")
        return 2

    date = a.date or dt.date.today().strftime("%Y%m%d")
    date_label = f"{date[:4]}-{date[4:6]}-{date[6:]}"
    seed = a.seed if a.seed is not None else int(date)
    invalid, meta = [], {}

    if a.concept:  # ---- 옛(v1) 개념 틀 · AI 초안
        if (a.machine, a.stage) not in schema.CATALOG_V1:
            print(f"{schema.MACHINES[a.machine]} {a.stage}단계는 아직 고장 틀이 없어요. --list 로 확인하세요.")
            return 2
        if a.concept not in schema.concepts_for(a.machine, a.stage):
            print(f"{schema.MACHINES[a.machine]} {a.stage}단계 개념은 {', '.join(schema.concepts_for(a.machine, a.stage))} 이에요.")
            return 2
        what = f"{schema.CONCEPTS_V1[a.concept]}(v1 틀)"
        tag = a.concept
        print(f"고장 공방: {schema.MACHINES[a.machine]} {a.stage}단계 · {what} · ★{a.star} · {a.n}개")
        if a.offline:
            try:
                res = templates.generate(a.machine, a.stage, a.concept, a.star, a.n, seed=seed, date=date)
            except templates.TemplateUnavailable as e:
                print(str(e))
                return 2
            reports = [res["reports"][f["id"]] for f in res["passed"] + res["rejected"]]
            generator = f"템플릿 변형(오프라인, v1 틀, seed {seed}, 후보 {len(reports)}개)"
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
    else:  # ---- v2 틀(레벨 기준)
        try:
            ent = schema.catalog_entry(a.machine, a.stage, a.level)
        except schema.FaultError as e:
            print(f"{e} --list 로 확인하세요.")
            return 2
        c = schema.CONCEPTS[ent["concept"]]
        what = f"레벨 {ent['level']} {c['name']}({ent['kit']})"
        tag = f"l{ent['level']}-{ent['kit']}"
        print(f"고장 공방: {schema.MACHINES[a.machine]} {a.stage}단계 · {what} · ★{a.star} · {a.n}개")
        if not a.offline:
            print("AI 초안은 아직 옛(v1) 개념 틀(--concept)만 받아요. 새 키트는 --offline 템플릿으로 만드세요.")
            return 2
        try:
            res = templates.generate2(a.machine, a.stage, a.star, a.n, seed=seed, date=date, level=a.level)
        except templates.TemplateUnavailable as e:
            print(str(e))
            return 2
        reports = [res["reports"][f["id"]] for f in res["passed"] + res["rejected"]]
        backend = "judge.mjs" if checks.judge_mod.available() else "판정기 없음"
        generator = f"템플릿 변형(오프라인, v2 틀, seed {seed}, 후보 {len(reports)}개, 판정 {backend})"

    req = {"machine": a.machine, "stage": a.stage, "what": what, "star": a.star, "n": a.n,
           "date": date, "date_label": date_label}
    passed = [r for r in reports if r.passed][:a.n]
    rejected = [r for r in reports if not r.passed]
    for rep in passed + rejected:
        f = rep.fault
        tagx = "올림" if rep.passed else "탈락"
        cells = " ".join(f"{'–' if r.skipped else MARK[r.passed]}{r.key}" for r in rep.results) if not rep.errors else "형식✗"
        lv = "" if rep.errors else f" [{_level_cell(f)}]"
        print(f"  [{tagx}] {f['id']}{lv}  {f.get('title', '')}  {cells}")
    for i, why in invalid:
        print(f"  [탈락] AI 초안 #{i}  형식✗ {why}")

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    faults_path = out / f"faults-{date}.json"
    report_path = out / f"report-{date}-{a.machine}-s{a.stage}-{tag}-star{a.star}.md"
    run_info = {"request": {"machine": a.machine, "stage": a.stage, "level": a.level, "concept": a.concept,
                            "star": a.star, "n": a.n},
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
