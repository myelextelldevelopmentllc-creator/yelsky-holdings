"""Review-gated, metadata-only filing passage benchmark preparation.

No passage acquisition, automated labels, or production certification.
"""
from hashlib import sha256
from math import sqrt
import json
from urllib.parse import urlsplit
from .relationship_evidence import edge_key, evaluate_candidates, instant, required

CATEGORIES={"supplier","customer","ownership","competition","unnamed",
            "prospective","negation","ambiguous","unrelated"}


def _keys(items):
    if not isinstance(items,list):
        raise ValueError("edge_list_required")
    return sorted({edge_key(*x) for x in items})


def validate_manifest(rows):
    if not isinstance(rows,list) or len(rows)>1000:
        raise ValueError("invalid_manifest")
    seen=set(); locations=set(); issuers={"dev":set(),"heldout":set()}
    for row in rows:
        if not isinstance(row,dict) or set(row)!={"passage_id","issuer","split","url",
            "locator","public_at","rights_reference","category","label_status","expected",
            "reviewer","second_reviewer","adjudication_note"}:
            raise ValueError("invalid_manifest_fields")
        required(row["passage_id"],row["issuer"],row["locator"],row["rights_reference"])
        if row["passage_id"] in seen or row["split"] not in issuers or row["category"] not in CATEGORIES:
            raise ValueError("invalid_partition")
        seen.add(row["passage_id"]); issuers[row["split"]].add(row["issuer"])
        parsed=urlsplit(row["url"])
        if parsed.scheme!="https" or not parsed.hostname or parsed.username or parsed.password:
            raise ValueError("invalid_source_url")
        instant(row["public_at"])
        loc=(row["url"],row["locator"])
        if loc in locations:
            raise ValueError("duplicate_passage_locator")
        locations.add(loc)
        status=row["label_status"]
        if status=="pending":
            if row["expected"] is not None or any(row[k] is not None for k in ("reviewer","second_reviewer","adjudication_note")):
                raise ValueError("pending_label_not_truth")
        elif status in ("adjudicated","ambiguous"):
            required(row["reviewer"],row["second_reviewer"],row["adjudication_note"])
            if row["reviewer"].strip().casefold()==row["second_reviewer"].strip().casefold():
                raise ValueError("independent_review_required")
            if status=="ambiguous":
                if row["expected"] is not None:
                    raise ValueError("ambiguous_not_negative")
            else:
                _keys(row["expected"])
        else:
            raise ValueError("invalid_label_status")
    if issuers["dev"] & issuers["heldout"]:
        raise ValueError("issuer_split_leakage")
    return sha256(json.dumps(rows,sort_keys=True,separators=(",",":"),ensure_ascii=True).encode()).hexdigest()


def wilson_interval(successes, total):
    """Approximate 95% binomial interval; no interval when denominator is zero."""
    if type(successes) is not int or type(total) is not int or not 0 <= successes <= total:
        raise ValueError("invalid_binomial_counts")
    if not total:
        return None
    z=1.959963984540054
    p=successes/total
    scale=1+z*z/total
    center=(p+z*z/(2*total))/scale
    half=z*sqrt(p*(1-p)/total+z*z/(4*total*total))/scale
    return [max(0.0,center-half),min(1.0,center+half)]


def evaluate_manifest(rows,predictions,*,frozen_sha256):
    """Evaluate only adjudicated examples; separately report ambiguous abstention.

    Every passage must have an explicit prediction (None means abstained).
    Pending labels block scoring. A numerical target is not certification.
    """
    if validate_manifest(rows)!=frozen_sha256:
        raise ValueError("manifest_digest_mismatch")
    if not isinstance(predictions,dict) or set(predictions)!={r["passage_id"] for r in rows}:
        raise ValueError("prediction_coverage_required")
    if any(r["label_status"]=="pending" for r in rows):
        raise ValueError("pending_labels")
    eval_rows=[]
    ambiguous={"dev":{"passages":0,"abstained":0},"heldout":{"passages":0,"abstained":0}}
    for r in rows:
        prediction=predictions[r["passage_id"]]
        if prediction is not None:
            prediction=_keys(prediction)
        if r["label_status"]=="ambiguous":
            a=ambiguous[r["split"]]
            a["passages"]+=1; a["abstained"]+=prediction is None
        else:
            eval_rows.append(dict(issuer=r["issuer"],passage_id=r["passage_id"],split=r["split"],
                                  expected=r["expected"],predicted=prediction))
    metrics=evaluate_candidates(eval_rows)
    for split in metrics.values():
        split["precision_wilson_95"]=wilson_interval(split["tp"],split["tp"]+split["fp"])
        split["recall_wilson_95"]=wilson_interval(split["tp"],split["tp"]+split["fn"])
    held=metrics["heldout"]
    return {"metrics":metrics,"ambiguous":ambiguous,"manifest_passages":len(rows),
            "heldout_precision_target":0.95,
            "heldout_point_estimate_meets_target":None if held["precision"] is None else held["precision"]>=0.95,
            "heldout_precision_lower_bound_meets_target":None if held["precision_wilson_95"] is None else held["precision_wilson_95"][0]>=0.95,
            "production_certified":False}


def evaluate_extraction_run(rows,results,*,frozen_sha256):
    """Bind exact prediction metadata and rule version to a frozen manifest.

    Not an authenticated execution attestation. Results must come from the
    independent local runner, not from gold labels or a fabricated prediction.
    """
    from .relationship_candidate_extraction import RULE_VERSION, prediction
    if validate_manifest(rows)!=frozen_sha256:
        raise ValueError("manifest_digest_mismatch")
    expected={r["passage_id"]:r for r in rows}
    supplied={}
    for result in results:
        pid=result["passage_id"]
        row=expected.get(pid)
        if not row or pid in supplied or result["rule_version"]!=RULE_VERSION:
            raise ValueError("invalid_extraction_run")
        if (result["issuer"]!=row["issuer"] or result["source_url"]!=row["url"] or
                result["source_locator"]!=row["locator"] or result["rights_reference"]!=row["rights_reference"]
                or instant(result["public_at"])!=instant(row["public_at"])):
            raise ValueError("extraction_manifest_mismatch")
        supplied[pid]=result
    if set(supplied)!=set(expected):
        raise ValueError("prediction_coverage_required")
    output=evaluate_manifest(rows,{pid:prediction(result) for pid,result in supplied.items()},
                             frozen_sha256=frozen_sha256)
    output["extraction_run_sha256"]=sha256(json.dumps(
        [frozen_sha256,RULE_VERSION,[supplied[k] for k in sorted(supplied)]],
        sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode()).hexdigest()
    output["rule_version"]=RULE_VERSION
    return output
