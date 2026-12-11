"""키트 고장 생성기 — 판정은 judge.mjs(화면·서버와 같은 JS 엔진). node 가 없으면 건너뛴다."""

import json
import shutil
import tempfile
import unittest
from pathlib import Path

from forge import kitgen, story

HAS_NODE = shutil.which("node") is not None


@unittest.skipUnless(HAS_NODE, "node 없음 — 키트 판정은 judge.mjs")
class KitGen(unittest.TestCase):
    def test_every_kit_makes_passing_faults(self):
        for kit, star in [("mood", 2), ("mood", 3), ("sonar", 2), ("sonar", 3), ("ir", 3)]:
            res = kitgen.generate(kit, star, 2, seed=7)
            self.assertGreaterEqual(len(res["passed"]), 2, (kit, star, res["rejected"][:2]))
            for p in res["passed"]:
                v = p["verdict"]
                self.assertTrue(v["checks"]["answer"]["ok"])
                self.assertTrue(v["checks"]["two_people"]["ok"])
                self.assertFalse(v["checks"]["two_people"]["practice"])
                self.assertTrue(v["checks"]["consistency"]["ok"])
                self.assertTrue(story.check_fault({k: p["fault"][k] for k in ("title", "cause")})["ok"])
                self.assertTrue(p["fault"]["solutions"], "정답이 붙어야 함")
                # 바깥 학습 레벨 없음 · 자리 분야 · 힌트 3단계 (기획/24)
                self.assertNotIn("level", p["fault"])
                self.assertNotIn("hints", p["fault"])
                self.assertEqual(p["fault"]["fields"], {"circuit": "M", "code": "C"})
                steps = p["fault"]["hintSteps"]
                self.assertEqual(len(steps), 3)
                self.assertTrue(all(isinstance(h, str) and 0 < len(h) <= 120 for h in steps))

    def test_hint_steps_name_the_fix(self):
        steps = kitgen.hint_steps({"ledFlip": True, "op": ">"}, {"ledFlip": False, "op": "<"})
        self.assertIn("회로 쪽과 코드 쪽", steps[0])
        self.assertIn("거꾸로", steps[1])
        self.assertIn("'<'", steps[2])

    def test_star1_is_solo_practice_for_circuit(self):
        res = kitgen.generate("mood", 1, 1, seed=3)
        v = res["passed"][0]["verdict"]["checks"]["two_people"]
        self.assertTrue(v["practice"])
        self.assertTrue(v["circuit"]["passes"])
        self.assertFalse(v["code"]["passes"])

    def test_same_seed_same_result(self):
        a = kitgen.generate("sonar", 3, 2, seed=11)
        b = kitgen.generate("sonar", 3, 2, seed=11)
        self.assertEqual([p["fault"]["initial"] for p in a["passed"]], [p["fault"]["initial"] for p in b["passed"]])

    def test_judge_rejects_one_person_fault(self):
        base = kitgen.base_fault("mood")
        bad = dict(base, id="bad-1", initial=dict(base["initial"], ledFlip=False, op="<", limit=90))
        bad.pop("solutions")
        r = kitgen.judge([bad])[0]
        self.assertFalse(r["ok"])
        self.assertTrue(r["checks"]["two_people"]["code"]["passes"])   # 코드 손 혼자 풀린다 → 탈락

    def test_install_writes_one_file_per_fault(self):
        res = kitgen.generate("ir", 3, 1, seed=5)
        with tempfile.TemporaryDirectory() as d:
            paths = kitgen.install([p["fault"] for p in res["passed"]], Path(d))
            self.assertEqual(len(paths), 1)
            data = json.loads(paths[0].read_text(encoding="utf-8"))
            self.assertEqual(paths[0].name, data["id"] + ".json")
            self.assertEqual(data["kit"], "ir")


if __name__ == "__main__":
    unittest.main()
