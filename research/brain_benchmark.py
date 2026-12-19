"""Offline scorer for the repository's synthetic Brain benchmark v1.

No inference, network, subprocess, training, corpus access or deployment.
Candidate output is untrusted. Scores are not semantic entailment or approval.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
from importlib import resources

FIXTURE = "brain_research_benchmark_v1.json"
# Freeze the exact existing public seed bytes, including labels and ordering.
# Any intentional fixture revision requires an independent review and new pin.
FIXTURE_SHA256 = "ba31286198c0887c02d0288a2fc7866145f314bc2858243adf6a0fe51e71d6b7"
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

    def finite_float(token):
        value = float(token)
        if not math.isfinite(value):
            raise ValueError("non-finite number")
        return value

    return json.loads(raw, object_pairs_hook=pairs, parse_constant=constant,
                      parse_float=finite_float)


def _fixture():
    try:
        with resources.files("research").joinpath(FIXTURE).open("rb") as stream:
            raw = stream.read(MAX_FILE + 1)
    except OSError:
        raise ValueError("benchmark fixture unavailable") from None
    if len(raw) > MAX_FILE or hashlib.sha256(raw).hexdigest() != FIXTURE_SHA256:
        raise ValueError("benchmark fixture digest mismatch")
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
    return obj, FIXTURE_SHA256


def _candidate_ids(questions, fingerprint):
    # The public seed's A/U IDs and alternating order reveal its labels.
    # Opaque IDs remove those direct cues, but are reproducible, not secret.
    result = {q["id"]: "q-" + hashlib.sha256(
        ("yelsky-brain-v1-candidate:" + fingerprint + ":" + q["id"]).encode("utf-8")
    ).hexdigest()[:24] for q in questions}
    if len(set(result.values())) != len(questions):
        raise ValueError("candidate question identity collision")
    return result


def candidate_inputs(*, legacy_ids=False):
    """Return an explicit allowlisted projection of public synthetic inputs.

    Opaque IDs and sorted order remove direct A/U identity/order cues. The
    public source data and question patterns are not a blind holdout. The
    legacy ID mode is retained for reproducibility, not candidate evaluation.
    """
    if type(legacy_ids) is not bool:
        raise ValueError("invalid identity mode")
    obj, fingerprint = _fixture()
    ids = _candidate_ids(obj["questions"], fingerprint)
    questions = [{"id": q["id"] if legacy_ids else ids[q["id"]], "question": q["question"]}
                 for q in obj["questions"]]
    if not legacy_ids:
        questions.sort(key=lambda q: q["id"])
    return {"documents": [{key: d[key] for key in ("id", "page", "text")}
                          for d in obj["documents"]], "questions": questions}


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
    if not isinstance(answer, str) or not answer.strip() or "\x00" in answer or len(answer) > MAX_ANSWER:
        raise ValueError("answer schema")
    ref = refs[0]
    if type(ref) is not dict or set(ref) != {"document_id", "page", "quote"}:
        raise ValueError("citation schema")
    if (not isinstance(ref["document_id"], str) or not ref["document_id"].strip()
            or "\x00" in ref["document_id"] or len(ref["document_id"]) > 128
            or type(ref["page"]) is not int or ref["page"] < 1
            or not isinstance(ref["quote"], str) or not ref["quote"].strip()
            or "\x00" in ref["quote"] or len(ref["quote"]) > MAX_QUOTE):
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
    if type(responses) is not dict:
        raise ValueError("unexpected benchmark response identity")
    ids = _candidate_ids(questions, fingerprint)
    supplied = set(responses)
    if not supplied or supplied <= set(ids):
        response_id_mode = "legacy_fixture_labels"
        response_id = {key: key for key in ids}
    elif supplied <= set(ids.values()):
        response_id_mode = "opaque_candidate_ids"
        response_id = ids
        questions = sorted(questions, key=lambda q: ids[q["id"]])
    else:
        raise ValueError("unexpected or mixed benchmark response identity")
    if any(type(v) is not str or len(v) > MAX_OUTPUT for v in responses.values()):
        raise ValueError("response budget")
    counts = dict(answerable=25, unanswerable=25, correct_answers=0,
                  answer_attempts=0, supported_answers=0, correct_abstentions=0,
                  invalid_outputs=0, missing_outputs=0, unsupported_answers=0)
    cases = []
    for q in questions:
        qid = response_id[q["id"]]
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
            "evaluation_kind": "offline_exact_match", "response_id_mode": response_id_mode,
            "blind_holdout": False, "counts": counts, "metrics": metrics,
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
