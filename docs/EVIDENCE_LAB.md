# Annual evidence in the shared inspector

In a published SEC report select an issuer, open Inspect and expand Annual evidence. Choose a question, two distinct annual USD measures, a comparison and a threshold in multiples. Group A or B links the inspector to research when both have the same group. An independent inspector follows its own selection.

- YEL-UI-012 supplies contextual evidence questions and filing links. This is a deterministic lookup. No model, prompt collection or inference.
- YEL-UI-016 runs a local two-input comparison through the read-only public SEC interface. The ratio uses a positive denominator and one annual period, accession and filing date. The displayed ratio has six significant digits at most. The comparison and JSON use the unrounded value. Missing or inconsistent inputs yield an unknown result.
- YEL-UI-015 provides the research data handoff. Download the JSON, then reproduce an eligible result in a separate Python environment. This is a data file. No Python interpreter, notebook, dependency installer or arbitrary code execution in the site.

```python
import json, pathlib, sys
record = json.loads(pathlib.Path(sys.argv[1]).read_text())
assert record["schema"] == "yelsky.annual-rule.v1"
if record["reason"]:
    print(record["reason"])
else:
    a, b = record["inputs"]
    assert a["filed"] == b["filed"] < record["cutoffExclusive"]
    assert a["period"] == b["period"] and a["accession"] == b["accession"]
    ratio = a["value"] / b["value"]
    match = ratio < record["threshold"] if record["comparison"] == "below" else ratio >= record["threshold"]
    assert match == record["match"]
    print(ratio, match)
```

All three remain partial under security review. No source rights or release decision is implied. The published metadata cannot establish first availability or validate filing contents independently.

Run `node tests/test_evidence_lab.cjs` and `python3 tests/browser_evidence_lab.py http://127.0.0.1:PORT/` on the browser_financials fixture. Optional second argument saves the [synthetic capture](design/review/evidence-lab.png). Test accession placeholders are replaced locally with synthetic valid-format receipts.
