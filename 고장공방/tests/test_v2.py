"""고장 JSON v2(doroland.fault/2, SPEC 13-1) — v1 올리기 · 예시 6개 · 새 틀 3개 · 판정기 연결 · 명령줄."""

import contextlib
import copy
import io
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from forge import checks, cli, judge, schema, templates  # noqa: E402

EX = ROOT / "examples"
OLD = ("wheel-3-10", "coaster-2", "harmonia-1")
NEW = ("wheel-night-light", "coaster-train-signal", "harmonia-first-note")
EASY = ("wheel-night-light-easy", "harmonia-first-note-easy")


def load(name):
    return schema.load(EX / f"{name}.json")


V1_WHEEL = {
    "schema": "doroland.fault/1", "id": "wheel-3-10", "machine": "wheel", "stage": 1, "kit": "led", "star": 2,
    "title": "관람차 3번 줄 마지막 전구", "cause": "바닷바람에 선 하나가 헐거워져 다시 꽂다가 잘못 연결된 곳",
    "concepts": ["디지털 출력", "LED 방향"], "concept_ids": ["digital", "led-direction"], "goal": {},
    "initial": {"circuit": {"wire": "D3", "gnd": "없음", "led": "거꾸로", "resistor": 220},
                "code": {"mode_pin": 3, "mode": "OUTPUT", "pin": 5, "level": "HIGH"}},
    "editable": {"circuit": {"gnd": ["GND", "없음"], "led": ["바로", "거꾸로"]}, "code": {"pin": [3, 5]}},
    "answer": {"circuit": {"gnd": "GND", "led": "바로"}, "code": {"pin": 3}},
    "native": [{"when": "stuck", "color": "초록", "toward": "circuit.led"}], "source": "prototype",
}


class UpgradeTest(unittest.TestCase):
    def test_v1_cells_become_camel_case(self):
        f = schema.upgrade_v1(copy.deepcopy(V1_WHEEL))
        self.assertEqual(f["schema"], "doroland.fault/2")
        c, d = f["initial"]["circuit"], f["initial"]["code"]
        self.assertEqual(c, {"wirePin": "D3", "gndWire": None, "partFlip": True, "resistor": 220})
        self.assertEqual((d["modePin"], d["writePin"], d["mode"], d["level"]), (3, 5, "OUTPUT", "HIGH"))
        self.assertEqual(f["editable"]["circuit"]["gndWire"], ["GND", None])
        self.assertEqual(f["answers"][0]["set"], {"circuit": {"gndWire": "GND", "partFlip": False},
                                                  "code": {"writePin": 3}})
        self.assertEqual(f["native"][0]["toward"], "circuit.partFlip")
        self.assertEqual((f["level"], f["concept"]["id"], f["legacy"]), (0, "digital-output", True))
        self.assertEqual(schema.validate(f), [])

    def test_round_trip_keeps_sim_view(self):
        for name in OLD:
            with self.subTest(name=name):
                f2 = load(name)
                again = schema.upgrade_v1(schema.to_v1(f2))
                for k in ("initial", "editable", "answers", "native", "kit", "star"):
                    self.assertEqual(again[k], f2[k], k)

    def test_motor_cannot_be_upgraded(self):
        f = templates.generate("wheel", 2, "pwm", 2, n=1, seed=3)["passed"][0]
        with self.assertRaises(schema.FaultError):
            schema.upgrade_v1(f)


class ExamplesTest(unittest.TestCase):
    def test_all_six_are_v2_and_valid(self):
        for name in OLD + NEW + EASY:
            with self.subTest(name=name):
                f = load(name)
                self.assertEqual(f["schema"], "doroland.fault/2")
                self.assertEqual(schema.validate(f), [])

    def test_new_ones_match_spec_13_1_4(self):
        w, c, h = (load(n) for n in NEW)
        self.assertEqual((w["kit"], w["level"], w["star"], w["concept"]["id"], w["place"]),
                         ("light", 3, 2, "light-sensor", "관람차 언덕"))
        self.assertEqual((w["initial"]["circuit"]["sensorPin"], w["initial"]["code"]["readPin"],
                          w["initial"]["code"]["cmp"]), ("A1", "A0", ">"))
        self.assertNotIn("readPin", w["editable"]["code"])  # 코드 담당이 읽는 핀으로 우회하지 못한다
        self.assertEqual((c["kit"], c["level"], c["star"], c["practice"]), ("ir", 5, 1, True))
        self.assertEqual(c["answers"][0]["set"]["code"], {"when": "감지됨"})
        self.assertEqual((h["kit"], h["level"], h["star"], h["scene"]["note"], h["scene"]["dist"]),
                         ("sonar", 1, 3, 262, 7))
        self.assertEqual({a["set"]["code"]["dist"] for a in h["answers"]}, {10, 20, 40})

    def test_old_ones_still_pass_without_judge(self):
        for name in OLD:
            with self.subTest(name=name):
                rep = checks.run_all(load(name), judge=False)
                self.assertTrue(rep.verified, [r.detail for r in rep.results])
                self.assertEqual(rep.backend, "sim")

    def test_new_kits_skip_without_judge(self):
        for name in NEW:
            with self.subTest(name=name):
                rep = checks.run_all(load(name), judge=False)
                self.assertTrue(rep.passed)
                self.assertFalse(rep.verified)
                self.assertEqual([r.skipped for r in rep.results], [True, True, False, True])

    def test_validate_catches_bool_vs_number(self):
        f = load("wheel-night-light")
        f["initial"]["circuit"]["partFlip"] = 0
        self.assertTrue(any("partFlip" in e for e in schema.validate(f)))


class TemplateV2Test(unittest.TestCase):
    def test_every_catalog_entry_and_star(self):
        for (m, s), ent in schema.CATALOG.items():
            if not ent["template"]:
                continue
            for star in (1, 2, 3):
                with self.subTest(machine=m, star=star):
                    res = templates.generate2(m, s, star, n=2, seed=5, date="20261022", judge=False)
                    self.assertEqual(len(res["passed"]), 2)
                    for f in res["passed"]:
                        self.assertEqual(schema.validate(f), [])
                        self.assertEqual((f["kit"], f["level"], f["place"], f["concept"]["id"]),
                                         (ent["kit"], ent["level"], ent["place"], ent["concept"]))
                        self.assertEqual(f["scene"], templates._SCENES[ent["kit"]])
                        ch = schema.changed_cells(f, f["answers"][0])
                        want = {1: (0, 1), 2: (1, 1), 3: (1, 2)}[star]
                        self.assertEqual((len(ch["circuit"]), len(ch["code"])), want)
                        self.assertEqual(f["practice"], star == 1)
                        for a, b in schema_pairs(ent["kit"]):  # 망가진 짝 칸의 반대쪽은 칩이 아니다
                            if a in ch["circuit"]:
                                self.assertNotIn(b, f["editable"]["code"])
                            if b in ch["code"]:
                                self.assertNotIn(a, f["editable"]["circuit"])

    def test_tree_has_no_template_yet(self):
        with self.assertRaises(templates.TemplateUnavailable) as cm:
            templates.generate2("tree", 1, 2, n=1)
        self.assertIn("아직 고장 틀이 없어요", str(cm.exception))

    def test_level_must_match(self):
        with self.assertRaises(templates.TemplateUnavailable):
            templates.generate2("wheel", 1, 2, n=1, level=5)

    def test_level_zero_makes_legacy_v2(self):
        res = templates.generate2("harmonia", 1, 3, n=1, seed=2, level=0, judge=False)
        f = res["passed"][0]
        self.assertEqual((f["schema"], f["kit"], f["level"], f["legacy"]), ("doroland.fault/2", "buzzer", 0, True))

    def test_seed_is_deterministic(self):
        a = templates.generate2("coaster", 1, 3, n=3, seed=9, judge=False)
        b = templates.generate2("coaster", 1, 3, n=3, seed=9, judge=False)
        self.assertEqual(a["passed"], b["passed"])


def schema_pairs(kit):
    return templates._PAIRS2[kit]


class JudgeWiringTest(unittest.TestCase):
    """judge.mjs 답 모양(SPEC 13-1-3)만 흉내 내서 검사 ①②④가 그 답을 읽는지 본다."""

    def fake(self, solo):
        f = load("wheel-night-light")
        good = [schema.state_after(f, a) for a in f["answers"]]

        def run(fault, state=None):
            ok = state in good
            return {"pass": ok, "checks": [ok] * 4, "stopCell": None if ok else "코드", "why": "", "target": ""}

        return mock.patch.multiple(checks.judge_mod, available=lambda: True,
                                   validate=lambda fault: {"ok": True, "errors": []},
                                   run=run, solo=lambda fault: solo)

    def test_judge_path_passes(self):
        with self.fake({"circuit": {"passes": False, "bestCells": 1}, "code": {"passes": False, "bestCells": 0}}):
            rep = checks.run_all(load("wheel-night-light"))
        self.assertEqual(rep.backend, "judge")
        self.assertTrue(rep.verified, [r.detail for r in rep.results])
        self.assertEqual(rep.solo_cell(), "회로만 1/4·코드만 0/4")
        self.assertEqual(next(r for r in rep.results if r.key == "difficulty").data["estimate"], 2)

    def test_judge_solo_fails_star2(self):
        with self.fake({"circuit": {"passes": False}, "code": {"passes": True}}):
            rep = checks.run_all(load("wheel-night-light"))
        self.assertFalse(rep.passed)
        self.assertIn("two_people", rep.failed_keys())

    def test_judge_validate_errors_become_schema_errors(self):
        with mock.patch.multiple(checks.judge_mod, available=lambda: True,
                                 validate=lambda fault: {"ok": False, "errors": ["칸 이름이 틀려요"]}):
            rep = checks.run_all(load("wheel-night-light"))
        self.assertEqual(rep.errors, ["judge: 칸 이름이 틀려요"])

    def test_missing_judge_path(self):
        with mock.patch.dict(os.environ, {"DORO_JUDGE": str(ROOT / "없는-판정기.mjs")}):
            self.assertFalse(judge.available())
            with self.assertRaises(judge.JudgeUnavailable):
                judge.solo(load("wheel-night-light"))


@unittest.skipUnless(judge.available(), "judge.mjs 없음")
class RealJudgeTest(unittest.TestCase):
    """프로토타입 판정기가 있을 때만 — 예시 6개를 같은 판정 코드로 본다."""

    def test_examples_pass_with_judge(self):
        for name in OLD + NEW + EASY:
            with self.subTest(name=name):
                self.assertTrue(judge.validate(load(name)).get("ok"), name)
                rep = checks.run_all(load(name), judge=True)
                self.assertTrue(rep.verified, [r.detail for r in rep.results] + rep.errors)

    def test_solo_rules(self):
        s = judge.solo(load("wheel-night-light"))
        self.assertFalse(s["circuit"]["passes"] or s["code"]["passes"])
        self.assertTrue(judge.solo(load("coaster-train-signal"))["code"]["passes"])

    def test_templates_pass_with_judge(self):
        for (m, s), ent in schema.CATALOG.items():
            if ent["template"]:
                with self.subTest(machine=m):
                    res = templates.generate2(m, s, 2, n=2, seed=1, judge=True)
                    self.assertEqual(len(res["passed"]), 2)


class CliV2Test(unittest.TestCase):
    def run_cli(self, *args):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = cli.main(list(args))
        return code, buf.getvalue()

    def test_offline_v2_writes_v2_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            code, out = self.run_cli("--machine", "wheel", "--stage", "1", "--count", "2", "--offline",
                                     "--date", "20261022", "--out", tmp)
            self.assertEqual(code, 0, out)
            data = schema.load(Path(tmp) / "faults-20261022.json")
            self.assertEqual(data["schema"], "doroland.faults/2")
            self.assertEqual({f["schema"] for f in data["faults"]}, {"doroland.fault/2"})
            self.assertEqual({f["level"] for f in data["faults"]}, {3})
            self.assertEqual(data["board"][0]["conceptName"], "조도센서 회로")
            report = (Path(tmp) / "report-20261022-wheel-s1-l3-light-star2.md").read_text(encoding="utf-8")
            self.assertIn("| 레벨 | 개념 |", report)
            self.assertIn("L3", report)

    def test_level_zero_cli(self):
        with tempfile.TemporaryDirectory() as tmp:
            code, out = self.run_cli("--machine", "harmonia", "--level", "0", "--star", "3", "--n", "1",
                                     "--offline", "--date", "20261022", "--out", tmp)
            self.assertEqual(code, 0, out)
            f = schema.load(Path(tmp) / "faults-20261022.json")["faults"][0]
            self.assertEqual((f["kit"], f["level"]), ("buzzer", 0))

    def test_wrong_level_and_missing_template(self):
        code, out = self.run_cli("--machine", "wheel", "--level", "5", "--offline")
        self.assertEqual(code, 2)
        self.assertIn("레벨 3", out)
        code, out = self.run_cli("--machine", "tree", "--offline")
        self.assertEqual(code, 2)
        self.assertIn("아직 고장 틀이 없어요", out)

    def test_check_all_examples(self):
        code, out = self.run_cli("--check", *[str(EX / f"{n}.json") for n in OLD + NEW + EASY])
        self.assertEqual(code, 0, out)
        self.assertEqual(out.count("통과  "), 8)


if __name__ == "__main__":
    unittest.main()
