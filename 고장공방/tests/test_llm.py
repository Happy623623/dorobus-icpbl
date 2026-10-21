"""llm 모듈 — 진짜 API를 부르지 않고 가짜 클라이언트로."""

import contextlib
import copy
import io
import json
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from forge import checks, cli, llm, schema, templates  # noqa: E402


def message(text, stop_reason="end_turn"):
    return types.SimpleNamespace(
        content=[types.SimpleNamespace(type="thinking", thinking=""), types.SimpleNamespace(type="text", text=text)],
        stop_reason=stop_reason,
        model=llm.MODEL,
        usage=types.SimpleNamespace(input_tokens=9000, output_tokens=2500, cache_read_input_tokens=0),
    )


class FakeClient:
    """client.beta.messages.stream(**kw) 를 흉내 낸다. 답은 미리 넣어 둔 차례대로."""

    def __init__(self, *replies):
        self.replies = list(replies)
        self.calls = []
        self.beta = types.SimpleNamespace(messages=types.SimpleNamespace(stream=self._stream))

    def _stream(self, **kwargs):
        self.calls.append(kwargs)
        msg = self.replies.pop(0)

        class _Stream:
            def __enter__(self_inner):
                return self_inner

            def __exit__(self_inner, *a):
                return False

            def get_final_message(self_inner):
                return msg

        return _Stream()


def pwm_drafts(n=3):
    res = templates.generate("wheel", 2, "pwm", 2, n=n, seed=3)
    return [llm.to_draft(f, "회로 담당과 코드 담당이 하나씩 고쳐요") for f in res["passed"]]


class DraftShapeTest(unittest.TestCase):
    def test_round_trip_examples(self):
        for name in ("wheel-3-10", "coaster-2", "harmonia-1"):
            with self.subTest(name=name):
                f = schema.to_v1(schema.load(ROOT / "examples" / f"{name}.json"))
                back = llm.from_draft(llm.to_draft(f, "x"), f["machine"], f["stage"], f["concept_ids"][0],
                                      f["star"], f["id"])
                for k in ("initial", "editable", "answer", "native", "title", "cause", "goal"):
                    self.assertEqual(back[k], f[k], k)

    def test_schema_is_strict_everywhere(self):
        def walk(node):
            if isinstance(node, dict):
                if node.get("type") == "object":
                    self.assertIs(node["additionalProperties"], False)
                    self.assertEqual(sorted(node["required"]), sorted(node["properties"]))
                for v in node.values():
                    walk(v)
            elif isinstance(node, list):
                for v in node:
                    walk(v)
        for kit in ("led", "buzzer", "motor", "light"):
            walk(llm.draft_schema(kit))

    def test_bad_slot_value_raises(self):
        d = llm.to_draft(schema.to_v1(schema.load(ROOT / "examples" / "harmonia-1.json")), "x")
        d["initial"][0]["value"] = "D9"
        with self.assertRaises(ValueError):
            llm.from_draft(d, "harmonia", 1, "tone", 3, "harmonia-x")


class RequestTest(unittest.TestCase):
    def test_request_shape(self):
        kw = llm.request_kwargs("wheel", 2, "pwm", 2, 3)
        self.assertEqual(kw["model"], "claude-opus-5-5")
        self.assertNotIn("thinking", kw)                      # Opus 5.5: 생각은 늘 켜짐, effort로 조절
        self.assertEqual(kw["output_config"]["effort"], "high")
        self.assertEqual(kw["output_config"]["format"]["type"], "json_schema")
        self.assertEqual(kw["fallbacks"], "default")
        self.assertIn("server-side-fallback-2026-07-01", kw["betas"])
        system = kw["system"][0]["text"]
        self.assertEqual(system.count("### 예시 "), 3)
        self.assertIn("★2", kw["messages"][0]["content"])
        self.assertEqual(llm.system_prompt(), system)         # 요청마다 같은 시스템 프롬프트(캐시)


class GenerateTest(unittest.TestCase):
    def test_good_reply_passes_checks(self):
        client = FakeClient(message(json.dumps({"drafts": pwm_drafts()}, ensure_ascii=False)))
        res = llm.generate("wheel", 2, "pwm", 2, 3, client=client, date="20261019")
        self.assertEqual(res["attempts"], 1)
        self.assertEqual(len(res["faults"]), 3)
        for f in res["faults"]:
            self.assertTrue(f["id"].startswith("wheel-s2-pwm-20261019-ai"))
            self.assertEqual(f["source"], "llm:claude-opus-5-5")
            self.assertTrue(checks.run_all(f).passed)

    def test_retry_once_after_bad_json(self):
        good = message(json.dumps({"drafts": pwm_drafts()}, ensure_ascii=False))
        client = FakeClient(message("{이건 JSON이 아님"), good)
        res = llm.generate("wheel", 2, "pwm", 2, 3, client=client)
        self.assertEqual(res["attempts"], 2)
        self.assertIn("지난 답은 쓸 수 없었어", client.calls[1]["messages"][0]["content"])

    def test_retry_after_refusal(self):
        good = message(json.dumps({"drafts": pwm_drafts(1)}, ensure_ascii=False))
        client = FakeClient(message("", stop_reason="refusal"), good)
        res = llm.generate("wheel", 2, "pwm", 2, 1, client=client)
        self.assertEqual(res["attempts"], 2)

    def test_two_failures_raise(self):
        client = FakeClient(message("아님"), message(json.dumps({"drafts": []})))
        with self.assertRaises(llm.LLMError):
            llm.generate("wheel", 2, "pwm", 2, 3, client=client)
        self.assertEqual(len(client.calls), 2)

    def test_invalid_draft_is_dropped_others_kept(self):
        drafts = pwm_drafts()
        broken = copy.deepcopy(drafts[0])
        broken["answer"] = [{"slot": "code.speed", "value": "999"}]
        client = FakeClient(message(json.dumps({"drafts": [broken] + drafts[1:]}, ensure_ascii=False)))
        res = llm.generate("wheel", 2, "pwm", 2, 3, client=client)
        self.assertEqual(len(res["faults"]), 2)
        self.assertEqual(res["invalid"][0][0], 1)


class NoKeyTest(unittest.TestCase):
    def test_no_package_message(self):
        with mock.patch.object(llm, "_anthropic", return_value=None):
            with self.assertRaises(llm.LLMUnavailable) as cm:
                llm.make_client(env={}, home=tempfile.gettempdir())
        self.assertIn("--offline", str(cm.exception))

    def test_no_key_message(self):
        fake_module = types.SimpleNamespace(Anthropic=lambda: self.fail("키 없이 클라이언트를 만들면 안 돼요"))
        with tempfile.TemporaryDirectory() as home, mock.patch.object(llm, "_anthropic", return_value=fake_module):
            with self.assertRaises(llm.LLMUnavailable) as cm:
                llm.make_client(env={}, home=home)
        self.assertIn("ANTHROPIC_API_KEY", str(cm.exception))
        self.assertIn("--offline", str(cm.exception))

    def test_key_present_builds_client(self):
        made = []
        fake_module = types.SimpleNamespace(Anthropic=lambda: made.append(1) or "client")
        with mock.patch.object(llm, "_anthropic", return_value=fake_module):
            self.assertEqual(llm.make_client(env={"ANTHROPIC_API_KEY": "sk-test"}), "client")


class CliWithFakeAITest(unittest.TestCase):
    def test_cli_ai_path_writes_report(self):
        drafts = pwm_drafts()
        # 회로 담당 혼자 풀리는 초안 하나를 섞는다 → 검사가 떨어뜨려야 한다
        solo = templates.build("wheel", 2, "pwm", 2,
                               tuple(p for p in templates.PIECES["motor"] if p.name == "motor-reversed"),
                               __import__("random").Random(1), "x")
        drafts.append(llm.to_draft(solo, "회로만 고치면 돼요"))
        client = FakeClient(message(json.dumps({"drafts": drafts}, ensure_ascii=False)))
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(llm, "make_client", return_value=client):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                code = cli.main(["--machine", "wheel", "--stage", "2", "--concept", "pwm", "--star", "2",
                                 "--n", "4", "--date", "20261019", "--out", tmp])
            report = (Path(tmp) / "report-20261019-wheel-s2-pwm-star2.md").read_text(encoding="utf-8")
        self.assertEqual(code, 1, buf.getvalue())  # 4개 중 3개만 통과
        self.assertIn("생성형 AI(claude-opus-5-5", report)
        self.assertIn("통과 3개", report)
        self.assertIn("회로 담당 혼자 풀려요", report)


if __name__ == "__main__":
    unittest.main()
