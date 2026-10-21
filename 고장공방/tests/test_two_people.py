"""검사 ② — 한쪽만 고치기는 실패해야 한다."""

import copy
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from forge import checks, schema, sim  # noqa: E402


def load(name):
    return schema.to_v1(schema.load(ROOT / "examples" / f"{name}.json"))


class OneSideOnlyTest(unittest.TestCase):
    def test_harmonia_every_one_side_combo_fails(self):
        f = load("harmonia-1")
        code0 = f["initial"]["code"]
        circ0 = f["initial"]["circuit"]
        circ_only = [sim.evaluate_state(f, {"circuit": c, "code": code0}) for c in sim.side_variants(f, "circuit")]
        code_only = [sim.evaluate_state(f, {"circuit": circ0, "code": d}) for d in sim.side_variants(f, "code")]
        self.assertEqual(len(circ_only), 6)    # 선 3 × 부저 2
        self.assertEqual(len(code_only), 18)   # 명령 2 × 핀 3 × 주파수 3 (v2 범위 196·262·330·440 안의 것만)
        self.assertFalse(any(v.passed for v in circ_only))
        self.assertFalse(any(v.passed for v in code_only))
        self.assertEqual(max(v.progress for v in circ_only), 0)  # 회로만 0/4
        self.assertEqual(max(v.progress for v in code_only), 2)  # 코드만 2/4

    def test_check_reports_progress(self):
        rep = checks.run_all(load("harmonia-1"))
        two = next(r for r in rep.results if r.key == "two_people")
        self.assertTrue(two.passed)
        self.assertEqual(two.detail, "회로만 0/4 · 코드만 2/4")

    def test_circuit_only_fault_marked_star2_is_rejected(self):
        f = copy.deepcopy(load("coaster-2"))
        f["star"] = 2  # GND만 빠진 고장을 ★2라고 우기면
        rep = checks.run_all(f)
        keys = rep.failed_keys()
        self.assertIn("two_people", keys)
        self.assertIn("difficulty", keys)

    def test_initial_already_passing_is_not_a_fault(self):
        f = copy.deepcopy(load("coaster-2"))
        f["initial"]["circuit"]["gnd"] = "GND"
        f["answer"] = {"circuit": {"wire": "D3"}}  # 모양은 맞지만 처음 상태가 이미 통과
        res = {r.key: r for r in checks.run_all(f).results}
        self.assertFalse(res["answer"].passed)
        self.assertIn("이미", res["answer"].detail)

    def test_wrong_answer_fails_check_one(self):
        f = copy.deepcopy(load("harmonia-1"))
        f["answer"] = {"circuit": {"buzzer": "바로"}, "code": {"cmd": "tone", "freq": 330}}
        res = {r.key: r for r in checks.run_all(f).results}
        self.assertFalse(res["answer"].passed)


if __name__ == "__main__":
    unittest.main()
