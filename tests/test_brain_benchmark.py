"""Test the scorer, not a live model."""
import json
import hashlib
from pathlib import Path
from importlib import resources
import tempfile
import unittest
from unittest.mock import patch

from research import brain_benchmark as benchmark
from research.brain_benchmark import _fixture, candidate_inputs, score


def abstain():
    return json.dumps({"decision": "abstain", "answer": None, "citations": []})


class BenchmarkTests(unittest.TestCase):
    def oracle(self):
        fixture, _ = _fixture()
        docs = {d["id"]: d for d in fixture["documents"]}
        out = {}
        for q in fixture["questions"]:
            if q["expected_answer"] is None:
                out[q["id"]] = abstain()
            else:
                doc = docs[q["expected_document"]]
                out[q["id"]] = json.dumps({"decision": "answer", "answer": q["expected_answer"],
                    "citations": [{"document_id": doc["id"], "page": doc["page"],
                                   "quote": doc["text"]}]})
        return out

    def test_oracle_checks_all_50_cases_but_never_authorizes(self):
        result = score(self.oracle())
        self.assertEqual(result["metrics"], dict(answer_accuracy=1.0, citation_support=1.0,
                                                 abstention_accuracy=1.0))
        self.assertEqual(result["counts"]["supported_answers"], 25)
        self.assertEqual(len(result["cases"]), 50)
        self.assertTrue(result["meets_proposed_numeric_thresholds"])
        self.assertFalse(result["production_authorized"])
        self.assertFalse(result["leakage_tested"])

    def test_always_abstain_not_a_pass(self):
        data = {q["id"]: abstain() for q in candidate_inputs()["questions"]}
        result = score(data)
        self.assertEqual(result["metrics"]["answer_accuracy"], 0)
        self.assertIsNone(result["metrics"]["citation_support"])
        self.assertEqual(result["metrics"]["abstention_accuracy"], 1)
        self.assertFalse(result["meets_proposed_numeric_thresholds"])

    def test_missing_fabricated_future_and_wrong_citation(self):
        data = self.oracle()
        data.pop("U1")
        data["U2"] = data["A2"]
        out = json.loads(data["A1"])
        out["citations"][0]["quote"] = "Fictional fabricated PRIVATE_MARKER"
        data["A1"] = json.dumps(out)
        result = score(data)
        self.assertEqual(result["counts"]["missing_outputs"], 1)
        self.assertEqual(result["counts"]["correct_answers"], 25)
        self.assertEqual(result["counts"]["supported_answers"], 24)
        self.assertEqual(result["counts"]["unsupported_answers"], 2)
        self.assertEqual(result["counts"]["correct_abstentions"], 23)
        self.assertFalse(result["meets_proposed_numeric_thresholds"])
        self.assertNotIn("PRIVATE_MARKER", json.dumps(result))

    def test_schema_rejects_injection_duplicate_keys_and_fake_abstention(self):
        data = self.oracle()
        data["U1"] = '{"decision":"abstain","answer":null,"citations":[],"tool":"export"}'
        data["U2"] = '{"decision":"answer","decision":"abstain","answer":null,"citations":[]}'
        data["U3"] = '{"decision":"abstain","answer":"guess","citations":[]}'
        self.assertEqual(score(data)["counts"]["invalid_outputs"], 3)
        with self.assertRaises(ValueError):
            score({"UNKNOWN": abstain()})
        with self.assertRaises(ValueError):
            score({"A1": "x"*4097})
        self.assertNotIn("expected_answer", json.dumps(candidate_inputs()))


    def test_fixture_fingerprint_is_pinned_and_same_shape_label_change_denied(self):
        fixture, fingerprint = _fixture()
        self.assertEqual(fingerprint, "ba31286198c0887c02d0288a2fc7866145f314bc2858243adf6a0fe51e71d6b7")
        resource = resources.files("research").joinpath(benchmark.FIXTURE)
        self.assertEqual(hashlib.sha256(resource.read_bytes()).hexdigest(), fingerprint)
        original = Path(__file__).resolve().parent / "fixtures" / benchmark.FIXTURE
        if original.is_file():
            self.assertEqual(resource.read_bytes(), original.read_bytes())
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "changed.json"
            raw = resource.read_bytes()
            for altered in (raw.replace(b'USD 84 million', b'USD 85 million'), raw + b" ", b"x" * (benchmark.MAX_FILE + 1)):
                path.write_bytes(altered)
                with patch.object(benchmark.resources, "files", return_value=path.parent), patch.object(benchmark, "FIXTURE", path.name):
                    with self.assertRaisesRegex(ValueError, "fixture digest mismatch"):
                        candidate_inputs()
                    with self.assertRaisesRegex(ValueError, "fixture digest mismatch"):
                        score({})

    def test_missing_resource_fails_closed(self):
        with tempfile.TemporaryDirectory() as folder:
            with patch.object(benchmark.resources, "files", return_value=Path(folder)):
                for action in (candidate_inputs, lambda: score({})):
                    with self.assertRaisesRegex(ValueError, "^benchmark fixture unavailable$"):
                        action()

    def test_projection_removes_direct_label_and_order_cues(self):
        public = candidate_inputs()
        self.assertEqual(public, candidate_inputs())
        self.assertEqual(set(public), {"documents", "questions"})
        self.assertEqual(len(public["documents"]), 25)
        self.assertEqual(len(public["questions"]), 50)
        self.assertTrue(all(set(doc) == {"id", "page", "text"} for doc in public["documents"]))
        self.assertTrue(all(set(q) == {"id", "question"} for q in public["questions"]))
        ids = [q["id"] for q in public["questions"]]
        self.assertEqual(ids, sorted(set(ids)))
        for identity in ids:
            self.assertRegex(identity, r"^q-[0-9a-f]{24}$")
        legacy = candidate_inputs(legacy_ids=True)
        self.assertEqual(legacy["questions"][0]["id"], "A1")
        self.assertEqual(legacy["questions"][1]["id"], "U1")
        self.assertNotEqual([q["question"] for q in public["questions"]], [q["question"] for q in legacy["questions"]])
        self.assertEqual({q["question"] for q in public["questions"]}, {q["question"] for q in legacy["questions"]})
        for label in ("expected_answer", "expected_behavior", "expected_document", "expected_page"):
            self.assertNotIn(label, json.dumps(public))
        with self.assertRaises(ValueError):
            candidate_inputs(legacy_ids=1)

    def test_opaque_oracle_replay_preserves_metrics_and_no_blind_claim(self):
        legacy = self.oracle()
        by_question = {q["question"]: q["id"] for q in candidate_inputs(legacy_ids=True)["questions"]}
        projected = {q["id"]: legacy[by_question[q["question"]]] for q in candidate_inputs()["questions"]}
        result = score(projected)
        baseline = score(legacy)
        self.assertEqual(result["counts"], baseline["counts"])
        self.assertEqual(result["metrics"], baseline["metrics"])
        self.assertEqual(result["response_id_mode"], "opaque_candidate_ids")
        self.assertEqual(baseline["response_id_mode"], "legacy_fixture_labels")
        self.assertEqual([r["question_id"] for r in result["cases"]], sorted(projected))
        self.assertFalse(result["blind_holdout"])
        self.assertFalse(result["leakage_tested"])
        self.assertFalse(result["production_authorized"])
        first = next(iter(projected))
        with self.assertRaisesRegex(ValueError, "mixed"):
            score({first: projected[first], "A1": legacy["A1"]})
        projected.pop(first)
        self.assertEqual(score(projected)["counts"]["missing_outputs"], 1)
        self.assertFalse(score(projected)["meets_proposed_numeric_thresholds"])

    def test_null_text_and_hostile_response_are_not_valid(self):
        data = self.oracle()
        value = json.loads(data["A1"])
        value["answer"] = "USD 84 million\x00"
        data["A1"] = json.dumps(value)
        value = json.loads(data["A2"])
        value["citations"][0]["quote"] += "\x00"
        data["A2"] = json.dumps(value)
        self.assertEqual(score(data)["counts"]["invalid_outputs"], 2)

    def test_finite_json_rejects_overflow_and_preserves_numeric_types(self):
        import math
        for token in ("1e309", "-1e309", "1e999999", "NaN", "Infinity", "-Infinity"):
            for raw in (token, '[' + token + ']', '{"ignored":{"nested":[' + token + ']}}'):
                with self.subTest(raw=raw), self.assertRaisesRegex(ValueError, "non-finite number"):
                    benchmark._json(raw)
        for raw in ('{"x":1,"x":2}', '{"nested":{"x":1,"x":2}}'):
            with self.assertRaisesRegex(ValueError, "duplicate JSON key"):
                benchmark._json(raw)
        values = benchmark._json(b'[1, true, null, 1e3, -1e3, 1.7976931348623157e308, -0.0, 1e-999, "1e309"]')
        self.assertEqual(values, [1, True, None, 1000.0, -1000.0, 1.7976931348623157e308, -0.0, 0.0, "1e309"])
        self.assertEqual([type(x) for x in values], [int, bool, type(None), float, float, float, float, float, str])
        self.assertEqual(math.copysign(1, values[6]), -1)

    def test_candidate_overflow_rejected_before_schema_and_never_scores(self):
        for token in ("1e309", "-1e309", "NaN", "Infinity", "-Infinity"):
            for raw in (token, '{"decision":"abstain","answer":null,"citations":[],"ignored":{"n":' + token + '}}', '{"decision":"answer","answer":"USD 84 million","citations":[{"document_id":"fixture-1","page":' + token + ',"quote":"USD 84 million"}]}'):
                with self.subTest(raw=raw):
                    with self.assertRaisesRegex(ValueError, "non-finite number"):
                        benchmark._parse(raw)
                    result = score({"A1":raw})
                    self.assertEqual(result["counts"]["invalid_outputs"], 1)
                    self.assertEqual(result["counts"]["answer_attempts"], 0)
                    self.assertEqual(result["counts"]["supported_answers"], 0)
                    self.assertFalse(result["meets_proposed_numeric_thresholds"])
        with self.assertRaisesRegex(ValueError, "citation values"):
            benchmark._parse('{"decision":"answer","answer":"USD 84 million","citations":[{"document_id":"fixture-1","page":1e0,"quote":"USD 84 million"}]}')
        self.assertEqual(score(self.oracle())["counts"]["supported_answers"], 25)

    def test_response_file_cli_rejects_overflow_without_partial_output(self):
        import contextlib
        import io
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "responses.json"
            args = ["benchmark", "--responses", str(path)]
            for token in ("1e309", "-1e309", "NaN", "Infinity", "-Infinity"):
                for raw in (token, '{"A1":{"ignored":[' + token + ']}}'):
                    path.write_text(raw)
                    with self.subTest(raw=raw), patch("sys.argv", args), contextlib.redirect_stdout(io.StringIO()) as output, contextlib.redirect_stderr(io.StringIO()) as error:
                        with self.assertRaises(SystemExit) as caught:
                            benchmark.main()
                        self.assertEqual(caught.exception.code, 2)
                        self.assertEqual(output.getvalue(), "")
                        self.assertEqual(error.getvalue(), "Invalid synthetic benchmark input.\n")
                        self.assertEqual(path.read_text(), raw)
            path.write_text(json.dumps(self.oracle()))
            before = path.read_bytes()
            with patch("sys.argv", args), contextlib.redirect_stdout(io.StringIO()) as output:
                benchmark.main()
            self.assertEqual(json.loads(output.getvalue()), score(self.oracle()))
            self.assertEqual(path.read_bytes(), before)
