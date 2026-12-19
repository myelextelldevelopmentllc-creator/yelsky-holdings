"""Export only the fictional dashboard fixture, without provider data or private APIs."""
import copy
import csv
import json
import shutil
from pathlib import Path


def export_preview(root, output, html, report):
    data = copy.deepcopy(report)
    output.mkdir(parents=True, exist_ok=False)
    history = output / "index-financials"
    history.mkdir()
    if not data["rows"] or set(data["run_ids"].values()) != {"demonstration-only"}:
        raise ValueError("Expected fictional scan results")
    with (output / "index.csv").open("w", newline="", encoding="utf8") as file:
        writer = csv.writer(file)
        writer.writerow(["dataset", "ticker", "company", "exchange", "market_cap_usd"])
        for i, row in enumerate(data["rows"]):
            if row["cik"] != str(9000000000 + i):
                raise ValueError("Only generated preview identifiers are allowed")
            filename = row["cik"] + ".json"
            shutil.copyfile(root / "index-financials" / filename, history / filename)
            writer.writerow(["Fictional", row["ticker"], row["name"], row["exchange"], row["market_cap_usd"]])
            row["event_evidence"] = []
            row["quarterly_filing"].pop("source_url", None)
            if row["market_cap_provenance"]:
                row["market_cap_provenance"].pop("filing_url", None)
                row["market_cap_provenance"]["source"] = "Fictional shares × sample close"
            for item in row["evidence"].values():
                if isinstance(item, dict):
                    item.pop("accession", None)
    data["price_refresh"] = {"status": "unconfigured"}
    data["snapshot_id"] = report["snapshot_id"]
    start = html.index("const report=") + len("const report=")
    end = html.index(";\nconst $", start)
    html = html[:start] + json.dumps(data).replace("<", "\\u003c") + html[end:]
    banner = """<div role="note" style="background:#382d48;color:#fff;padding:7px 12px;text-align:center;font:13px/1.4 monospace">
    YELSKY · GRAPHITE PREVIEW &nbsp; / &nbsp; Fictional data · Local browser only · No live feeds or account sync</div>"""
    html = html.replace("<body>", "<body>" + banner, 1).replace("SEC FILING SNAPSHOT", "FICTIONAL DATA")
    html = html.replace("../docs/blueprint/examples/lucid-relationship-candidates.json", "relationship-candidates.json")
    (output / "index.html").write_text(html, encoding="utf8")
    (output / "refresh.json").write_text(json.dumps({
        "demo": True, "snapshot_id": data["snapshot_id"], "as_of": data["as_of"],
        "screen_runs": data["run_ids"], "build_commit": data["build_commit"],
    }))
    for name in ("PROJECT_OVERVIEW", "SAMPLE_RESEARCH_CASE", "PASSION_PROJECT_PLAYBOOK", "AI_USER_GUIDE"):
        shutil.copyfile(Path("docs") / (name + ".md"), output / (name + ".md"))
    for name in ("openfigi-review.html", "openfigi-review.js", "design.css"):
        shutil.copyfile(Path("research") / name, output / name)
    shutil.copyfile(root / "relationship-candidates.json", output / "relationship-candidates.json")
    (output / "_headers").write_text("""/*
  X-Robots-Tag: noindex, nofollow
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'
""")
