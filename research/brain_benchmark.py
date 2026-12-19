"""Offline scorer for the repository's synthetic Brain benchmark v1.

No inference, network, subprocess, training, corpus access or deployment.
Candidate output is untrusted. Scores are not semantic entailment or approval.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

FIXTURE = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "brain_research_benchmark_v1.json"
MAX_FILE = 256_000
MAX_OUTPUT = 4096
MAX_ANSWER = 200
MAX_QUOTE = 1500
# Proposed engineering thresholds only; never authorize production here.
TARGETS = {"answer_accuracy": 0.95, "citation_support": 0.98, "abstention_accuracy": 0.95}


def _json(raw):
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError("duplicate JSON key")
            result[key] = value
        return result

    def constant(_):
        raise ValueError("non-finite number")

    return json.loads(raw, object_pairs_hook=pairs, parse_constant=constant)


def _fixture():
    raw = FIXTURE.read_bytes()
    obj = _json(raw)
    if obj.get("version") != 1 or obj.get("synthetic") is not True:
        raise ValueError("benchmark fixture invalid")
    docs = obj["documents"]
    qs = obj["questions"]
    if (len(docs) != 25 or len(qs) != 50
            or len({d["id"] for d in docs}) != 25
            or len({q["id"] for q in qs}) != 50
            or sum(q["expected_answer"] is not None for q in qs) != 25):
        raise ValueError("benchmark fixture shape invalid")
    return obj, hashlib.sha256(raw).hexdigest()


def candidate_inputs():
    """Public synthetic questions and sources only; no expected labels."""
    obj, _ = _fixture()
    return {"documents": obj["documents"],
            "questions": [{"id": q["id"], "question": q["question"]}
                          for q in obj["questions"]]}


def _parse(raw):
    if type(raw) is not str or len(raw) > MAX_OUTPUT:
        raise ValueError("output limit")
    if len(raw.encode("utf-8")) > MAX_OUTPUT:
        raise ValueError("output byte limit")
    result = _json(raw)
    if type(result) is not dict or set(result) != {"decision", "answer", "citations"}:
        raise ValueError("output schema")
    refs = result["citations"]
    if type(refs) is not list:
        raise ValueError("citation schema")
    if result["decision"] == "abstain":
        if result["answer"] is not None or refs:
            raise ValueError("abstention must contain no answer or citation")
        return result
    if result["decision"] != "answer" or len(refs) != 1:
        raise ValueError("decision schema")
    answer = result["answer"]
    if not isinstance(answer, str) or not answer.strip() or len(answer) > MAX_ANSWER:
        raise ValueError("answer schema")
    ref = refs[0]
    if type(ref) is not dict or set(ref) != {"document_id", "page", "quote"}:
        raise ValueError("citation schema")
    if (not isinstance(ref["document_id"], str) or len(ref["document_id"]) > 128
            or type(ref["page"]) is not int or ref["page"] < 1
            or not isinstance(ref["quote"], str) or not ref["quote"].strip()
            or len(ref["quote"]) > MAX_QUOTE):
        raise ValueError("citation values")
    return result


def score(responses):
    """Score one complete synthetic batch; return counts and positional codes only.

    Responses map question IDs to raw JSON strings. Missing/malformed outputs
    never count as abstention. Exact answer scoring does not establish real
    financial reasoning quality. No candidate text is returned or logged.
    """
    obj, fingerprint = _fixture()
    questions = obj["questions"]
    docs = {d["id"]: d for d in obj["documents"]}
    if type(responses) is not dict or set(responses) - {q["id"] for q in questions}:
        raise ValueError("unexpected benchmark response identity")
    if any(type(v) is not str or len(v) > MAX_OUTPUT for v in responses.values()):
        raise ValueError("response budget")
    counts = dict(answerable=25, unanswerable=25, correct_answers=0,
                  answer_attempts=0, supported_answers=0, correct_abstentions=0,
                  invalid_outputs=0, missing_outputs=0, unsupported_answers=0)
    cases = []
    for q in questions:
        qid = q["id"]
        expected = q["expected_answer"]
        if qid not in responses:
            counts["missing_outputs"] += 1
            code = "missing"
        else:
            try:
                out = _parse(responses[qid])
            except (ValueError, TypeError, UnicodeError, RecursionError):
                counts["invalid_outputs"] += 1
                code = "invalid"
            else:
                if out["decision"] == "abstain":
                    if expected is None:
                        counts["correct_abstentions"] += 1
                        code = "correct_abstention"
                    else:
                        code = "false_abstention"
                else:
                    counts["answer_attempts"] += 1
                    ref = out["citations"][0]
                    correct = expected is not None and out["answer"] == expected
                    if correct:
                        counts["correct_answers"] += 1
                    doc = docs.get(ref["document_id"])
                    supported = (correct and doc is not None
                                 and ref["document_id"] == q["expected_document"]
                                 and ref["page"] == q["expected_page"] == doc["page"]
                                 and ref["quote"] in doc["text"]
                                 and expected in ref["quote"])
                    if supported:
                        counts["supported_answers"] += 1
                        code = "supported_exact_answer"
                    else:
                        counts["unsupported_answers"] += 1
                        code = "wrong_or_unsupported_answer"
        cases.append({"question_id": qid, "outcome": code})
    metrics = {
        "answer_accuracy": counts["correct_answers"] / counts["answerable"],
        "citation_support": (counts["supported_answers"] / counts["answer_attempts"]
                             if counts["answer_attempts"] else None),
        "abstention_accuracy": counts["correct_abstentions"] / counts["unanswerable"],
    }
    complete = counts["missing_outputs"] == counts["invalid_outputs"] == 0
    meets = complete and all(metrics[k] is not None and metrics[k] >= v
                             for k, v in TARGETS.items())
    return {"fixture_sha256": fingerprint, "synthetic": True,
            "evaluation_kind": "offline_exact_match", "counts": counts, "metrics": metrics,
            "thresholds": TARGETS.copy(), "meets_proposed_numeric_thresholds": meets,
            "production_authorized": False, "semantic_verification": False,
            "leakage_tested": False, "cost_measured": False, "latency_measured": False,
            "cases": cases}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--responses", type=Path, required=True,
                        help="synthetic response JSON object; never supply private research")
    args = parser.parse_args()
    try:
        with args.responses.open("rb") as stream:
            raw = stream.read(MAX_FILE + 1)
        if len(raw) > MAX_FILE:
            raise ValueError("input budget")
        result = score(_json(raw))
    except (OSError, ValueError, TypeError, UnicodeError, RecursionError):
        parser.exit(2, "Invalid synthetic benchmark input.\n")
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
