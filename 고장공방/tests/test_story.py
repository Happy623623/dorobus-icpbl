"""검사 ③ — 이야기 선."""

import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from forge import checks, schema, story  # noqa: E402


def load(name):
    return schema.load(ROOT / "examples" / f"{name}.json")


class ScanTest(unittest.TestCase):
    def words(self, text):
        return [h["word"] for h in story.scan_text(text)]

    def test_secret_words_are_caught(self):
        self.assertIn("일루아", self.words("일루아의 빛이 약해졌다"))
        self.assertIn("이상 현상", self.words("관람차에 이상 현상"))
        self.assertIn("이상 현상", self.words("이상현상이 생겼다"))
        self.assertIn("옛 물길", self.words("옛물길로 들어온 배"))
        self.assertIn("코덱스", self.words("코덱스가 끊었다"))
        self.assertIn("폭풍", self.words("폭풍 때문에"))
        self.assertIn("신입사원", self.words("신입사원 지안"))

    def test_short_names_need_word_boundary(self):
        self.assertIn("렌", self.words("렌이 남긴 기록"))
        self.assertIn("제로", self.words("제로가 말했다"))
        self.assertIn("루나", self.words("루나의 일기"))
        self.assertEqual(self.words("렌즈를 닦았다"), [])
        self.assertEqual(self.words("리코더 소리"), [])
        self.assertEqual(self.words("부품 자루나 상자"), [])

    def test_plain_cause_has_no_hits(self):
        self.assertEqual(self.words("바닷바람에 흔들려 헐거워진 선을 다시 꽂다가 잘못 연결된 곳"), [])


class FaultStoryTest(unittest.TestCase):
    def story_result(self, **changes):
        f = copy.deepcopy(load("harmonia-1"))
        f.update(changes)
        return checks.check_story(f)

    def test_forbidden_word_in_title_fails(self):
        r = self.story_result(title="하모니아 첫 음과 큐브")
        self.assertFalse(r.passed)
        self.assertIn("큐브", r.detail)

    def test_disaster_cause_fails(self):
        r = self.story_result(cause="번개를 맞아 끊어진 선")
        self.assertFalse(r.passed)
        self.assertIn("번개", r.detail)
        self.assertIn("평범한 말", r.detail)

    def test_blame_cause_fails(self):
        r = self.story_result(cause="누군가 일부러 잘못 연결된 곳")
        self.assertFalse(r.passed)
        self.assertIn("탓", r.detail)

    def test_native_red_fails(self):
        f = copy.deepcopy(load("harmonia-1"))
        f["native"].append({"when": "stuck", "color": "빨강"})
        self.assertTrue(any("native" in e for e in schema.validate(f)))
        self.assertFalse(story.check_fault(f)["ok"])

    def test_native_cannot_talk(self):
        f = copy.deepcopy(load("harmonia-1"))
        f["native"][0]["say"] = "여기야"
        self.assertTrue(any("말하지" in e for e in schema.validate(f)))

    def test_shipped_files_are_clean(self):
        files = list((ROOT / "examples").glob("*.json")) + list((ROOT / "examples" / "sample-output").glob("*.json"))
        self.assertGreaterEqual(len(files), 3)
        for p in files:
            with self.subTest(file=p.name):
                self.assertEqual(story.scan_text(p.read_text(encoding="utf-8")), [])
        for p in (ROOT / "examples" / "sample-output").glob("*.md"):
            with self.subTest(file=p.name):
                self.assertEqual(story.scan_text(p.read_text(encoding="utf-8")), [])

    def test_prompt_does_not_carry_forbidden_words(self):
        from forge import llm
        self.assertEqual(story.scan_text(llm.system_prompt()), [])
        self.assertEqual(story.scan_text(json.dumps(llm.draft_schema("motor"), ensure_ascii=False)), [])


if __name__ == "__main__":
    unittest.main()
