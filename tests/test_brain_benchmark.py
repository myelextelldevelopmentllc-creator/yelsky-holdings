"""Test the scorer, not a live model."""
import json
import unittest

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
