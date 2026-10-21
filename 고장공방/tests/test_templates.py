"""템플릿 생성물도 검사 4개를 통과해야 한다 + 명령줄 오프라인 실행."""

import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from forge import checks, cli, schema, templates  # noqa: E402


class TemplateTest(unittest.TestCase):
    def test_every_supported_combo_passes_all_checks(self):
        n_combos = 0
        for (machine, stage), (_kit, concepts) in schema.CATALOG_V1.items():
            for concept in concepts:
                for star in templates.available(machine, stage, concept):
                    n_combos += 1
                    with self.subTest(machine=machine, stage=stage, concept=concept, star=star):
                        res = templates.generate(machine, stage, concept, star, n=2, seed=11, date="20261019")
                        self.assertEqual(len(res["passed"]), 2)
                        for f in res["rejected"]:  # 떨어져도 모양(스키마)은 늘 맞아야 한다
                            self.assertEqual(res["reports"][f["id"]].errors, [])
                        for f in res["passed"]:
                            self.assertEqual(schema.validate(f), [])
                            rep = checks.run_all(f)
                            self.assertTrue(rep.passed, [r.detail for r in rep.results])
                            self.assertEqual(f["star"], star)
                            self.assertIn(concept, f["concept_ids"])
        self.assertGreaterEqual(n_combos, 40)

    def test_gate_rejects_some_template_drafts(self):
        # 핀 어긋남 + 반대쪽 고장 조합은 한 사람이 다 고칠 수 있어 ②에서 떨어진다
        res = templates.generate("wheel", 2, "pwm", 2, n=8, seed=3)
        self.assertTrue(res["rejected"])
        for f in res["rejected"]:
            self.assertIn("two_people", res["reports"][f["id"]].failed_keys())

    def test_seed_is_deterministic(self):
        a = templates.generate("harmonia", 1, "tone", 3, n=3, seed=42)
        b = templates.generate("harmonia", 1, "tone", 3, n=3, seed=42)
        self.assertEqual([f["initial"] for f in a["passed"]], [f["initial"] for f in b["passed"]])

    def test_resistor_star2_has_no_template(self):
        with self.assertRaises(templates.TemplateUnavailable):
            templates.generate("wheel", 1, "resistor", 2, n=1)

    def test_prompt_example_passes(self):
        rep = checks.run_all(templates.example_for_prompt())
        self.assertTrue(rep.passed)


class CliOfflineTest(unittest.TestCase):
    def run_cli(self, *args):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = cli.main(list(args))
        return code, buf.getvalue()

    def test_offline_run_writes_faults_and_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            code, out = self.run_cli("--machine", "wheel", "--stage", "2", "--concept", "pwm", "--star", "2",
                                     "--n", "3", "--offline", "--date", "20261019", "--out", tmp)
            self.assertEqual(code, 0, out)
            faults = Path(tmp) / "faults-20261019.json"
            report = Path(tmp) / "report-20261019-wheel-s2-pwm-star2.md"
            self.assertTrue(faults.exists() and report.exists())
            data = schema.load(faults)
            self.assertEqual(len(data["faults"]), 3)
            self.assertEqual(len(data["board"]), 3)
            self.assertIn("통과 3개", report.read_text(encoding="utf-8"))
            code, out = self.run_cli("--check", str(faults))
            self.assertEqual(code, 0, out)

    def test_check_command_passes_examples(self):
        paths = [str(ROOT / "examples" / f"{n}.json") for n in ("wheel-3-10", "coaster-2", "harmonia-1")]
        code, out = self.run_cli("--check", *paths)
        self.assertEqual(code, 0, out)
        self.assertEqual(out.count("통과  "), 3)

    def test_unsupported_stage(self):
        code, out = self.run_cli("--machine", "harmonia", "--stage", "2", "--concept", "tone", "--star", "1",
                                 "--offline")
        self.assertEqual(code, 2)
        self.assertIn("아직 고장 틀이 없어요", out)


if __name__ == "__main__":
    unittest.main()
