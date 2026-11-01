"""프로토타입 고장 3개(SPEC 7-3)를 시뮬레이터가 똑같이 판정하는가."""

import copy
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from forge import checks, schema, sim  # noqa: E402

EX = ROOT / "examples"


def load(name):
    return schema.load(EX / f"{name}.json")


class SchemaTest(unittest.TestCase):
    def test_examples_are_valid(self):
        for name in ("wheel-3-10", "coaster-2", "harmonia-1"):
            with self.subTest(name=name):
                self.assertEqual(schema.validate(load(name)), [])

    def test_level_rejected_fields_and_hint_steps_required(self):
        f = copy.deepcopy(load("coaster-2"))
        f["level"] = 3
        del f["fields"]
        f["hintSteps"] = ["하나"]
        errs = "\n".join(schema.validate(f))
        self.assertIn("level", errs)
        self.assertIn("fields", errs)
        self.assertIn("hintSteps", errs)


class WheelTest(unittest.TestCase):
    """wheel-3-10 ★2 (나안, 10/19): 선 D3, pinMode(3, OUTPUT) + digitalWrite(5, HIGH), LED 거꾸로, 220Ω.

    정답 = (코드 둘 다 3 + 선 D3) 또는 (코드 둘 다 5 + 선 D5) + LED 바로.
    """

    CODE3 = {"circuit": {"led": "바로"}, "code": {"pin": 3}}
    CODE5 = {"circuit": {"wire": "D5", "led": "바로"}, "code": {"mode_pin": 5}}

    def setUp(self):
        self.f = load("wheel-3-10")

    def with_resistor(self, route, ohm):
        return {"circuit": {**route["circuit"], "resistor": ohm}, "code": route["code"]}

    def test_initial_stops_at_code(self):
        # pinMode와 digitalWrite의 핀이 다르면 '코드' 칸에서 멈춘다(둘 다 맞춰야 함을 배움)
        v = sim.evaluate(self.f)
        self.assertEqual(v.first_fail, "code")
        self.assertIn("pinMode(3)", v.why["code"])
        self.assertIn("digitalWrite(5)", v.why["code"])

    def test_code_matched_to_5_stops_at_link(self):
        v = sim.evaluate(self.f, {"code": {"mode_pin": 5}})
        self.assertEqual(v.first_fail, "link")
        self.assertIn("D3", v.why["link"])

    def test_after_pin_fix_stops_at_parts(self):
        # 핀을 3으로 맞춘 뒤 시험 → '부품'에서 노랑(LED 거꾸로)
        v = sim.evaluate(self.f, {"code": {"pin": 3}})
        self.assertEqual(v.first_fail, "parts")

    def test_both_answers_pass(self):
        self.assertTrue(sim.evaluate(self.f, self.CODE3).passed)
        self.assertTrue(sim.evaluate(self.f, self.CODE5).passed)
        self.assertTrue(sim.evaluate_state(self.f, sim.answer_state(self.f)).passed)

    def test_circuit_alone_cannot_finish(self):
        # 예전 SPEC의 '선 D5 + LED 바로'는 이제 코드 칸에서 막힌다
        v = sim.evaluate(self.f, {"circuit": {"wire": "D5", "led": "바로"}})
        self.assertEqual(v.first_fail, "code")

    def test_resistor_10k_too_dark(self):
        v = sim.evaluate(self.f, self.with_resistor(self.CODE3, 10000))
        self.assertEqual(v.first_fail, "output")
        self.assertIn("너무 어두워요", v.why["output"])

    def test_resistor_100_passes_with_note(self):
        v = sim.evaluate(self.f, self.with_resistor(self.CODE3, 100))
        self.assertTrue(v.passed)
        self.assertTrue(any("밝지만 오래 못 가요" in n for n in v.notes))

    def test_meter_initial_both_pins_0v(self):
        st = sim.merge(self.f)
        self.assertEqual(sim.measure(self.f, st, "D3")["volts"], 0.0)
        self.assertEqual(sim.measure(self.f, st, "D5")["volts"], 0.0)

    def test_meter_matched_pin_reads_5v(self):
        s3 = sim.merge(self.f, {"code": {"pin": 3}})
        self.assertEqual(sim.measure(self.f, s3, "D3")["volts"], 5.0)
        self.assertEqual(sim.measure(self.f, s3, "D5")["volts"], 0.0)
        s5 = sim.merge(self.f, {"code": {"mode_pin": 5}})
        self.assertEqual(sim.measure(self.f, s5, "D5")["volts"], 5.0)
        self.assertEqual(sim.measure(self.f, s5, "D3")["volts"], 0.0)

    def test_reversed_led_shows_on_short_leg(self):
        st = sim.merge(self.f, {"code": {"pin": 3}})
        self.assertEqual(sim.measure(self.f, st, "부품-")["volts"], 5.0)  # 짧은 다리에 5V → 거꾸로
        self.assertEqual(sim.measure(self.f, st, "부품+")["volts"], 0.0)

    def test_all_checks_pass_two_people_star2(self):
        rep = checks.run_all(self.f)
        res = {r.key: r for r in rep.results}
        self.assertTrue(rep.passed, [r.detail for r in rep.results])
        self.assertEqual(res["two_people"].detail, "회로만 0/4 · 코드만 2/4")
        self.assertFalse(rep.analysis.solo["circuit"]["solves"])
        self.assertFalse(rep.analysis.solo["code"]["solves"])
        self.assertEqual(res["difficulty"].data["estimate"], 2)
        self.assertEqual(res["difficulty"].data["min_edits"], 2)
        self.assertFalse(res["difficulty"].data["value_needed"])

    def test_old_spec_version_was_solo(self):
        """고치기 전(pinMode·digitalWrite 둘 다 5)은 회로 담당 혼자 풀려 ②·④에서 걸렸다 — 회귀 확인."""
        old = copy.deepcopy(self.f)
        old["initial"]["code"]["mode_pin"] = 5
        old["answer"] = {"circuit": {"led": "바로"}, "code": {"mode_pin": 3, "pin": 3}}
        rep = checks.run_all(old)
        res = {r.key: r for r in rep.results}
        self.assertFalse(res["two_people"].passed)
        self.assertIn("회로 담당 혼자", res["two_people"].detail)
        self.assertEqual(res["difficulty"].data["estimate"], 1)


class CoasterTest(unittest.TestCase):
    """coaster-2 ★1: GND 선 빠짐(회로 쪽만), 코드는 맞음."""

    def setUp(self):
        self.f = load("coaster-2")

    def test_initial_stops_at_link_gnd(self):
        v = sim.evaluate(self.f)
        self.assertEqual(v.first_fail, "link")
        self.assertIn("GND", v.why["link"])
        self.assertTrue(v.cols["code"])

    def test_answer_and_all_checks_pass(self):
        rep = checks.run_all(self.f)
        self.assertTrue(rep.passed, [r.detail for r in rep.results])
        self.assertTrue(rep.analysis.solo["circuit"]["solves"])   # 혼자도 풀 수 있는 연습 고장
        self.assertFalse(rep.analysis.solo["code"]["solves"])


class HarmoniaTest(unittest.TestCase):
    """harmonia-1 ★3: 선 D6, 부저 거꾸로, digitalWrite(6, HIGH) → tone(6, 262)."""

    def setUp(self):
        self.f = load("harmonia-1")

    def test_initial_stops_at_code(self):
        v = sim.evaluate(self.f)
        self.assertEqual(v.first_fail, "code")
        self.assertIn("tone", v.why["code"])

    def test_command_alone_is_not_enough(self):
        v = sim.evaluate(self.f, {"circuit": {"buzzer": "바로"}, "code": {"cmd": "tone"}})
        self.assertEqual(v.first_fail, "output")
        self.assertIn("440Hz", v.why["output"])

    def test_answer_plays_do(self):
        v = sim.evaluate_state(self.f, sim.answer_state(self.f))
        self.assertTrue(v.passed)
        self.assertIn("도(262Hz)", v.why["output"])

    def test_all_checks_pass(self):
        rep = checks.run_all(self.f)
        self.assertTrue(rep.passed, [r.detail for r in rep.results])
        diff = next(r for r in rep.results if r.key == "difficulty")
        self.assertEqual(diff.data["estimate"], 3)
        self.assertTrue(diff.data["value_needed"])


if __name__ == "__main__":
    unittest.main()
