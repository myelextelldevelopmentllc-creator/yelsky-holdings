"""Deliver a compact report, leaving device approvals and provider keys untouched."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener
from scripts.source_refresh import KEYS, MAX_PROBE_MS, MAX_REPORT_SIZE, PUBLIC, NoRedirect, validate_series

SITE = "https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev"
SERVICE = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev"


def validate(data):
    if (not isinstance(data, dict) or set(data) - {"elapsed_ms", "issues"} != {"series", "checked", "sources"}
            or not isinstance(data["sources"], dict) or not isinstance(data["series"], dict)
            or set(data["sources"]) != set(KEYS) | {"AISStream", "GFW"}):
        raise ValueError("Incomplete provider report")
    if not isinstance(data["checked"], str) or not re.fullmatch(
            r"20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)", data["checked"], re.ASCII):
        raise ValueError("Invalid UTC receipt time")
    checked = datetime.fromisoformat(data["checked"])
    age = datetime.now(timezone.utc) - checked
    if not 0 <= age.total_seconds() <= 1200:
        raise ValueError("Stale provider report")
    expected = {metric for name, metrics in PUBLIC.items() if data["sources"][name] == "series"
                for metric in metrics}
    for name in ("BLS", "FRED"):
        if data["sources"][name] == "check":
            expected.update(set(PUBLIC[name]) & data["series"].keys())
    if not {"CPI", "payroll", "unemployment"}.issubset(expected) or set(data["series"]) != expected:
        raise ValueError("Insufficient public coverage")
    for name, status in data["sources"].items():
        if (not isinstance(status, str) or (status == "series" and name not in PUBLIC)
                or not re.fullmatch(r"[345][0-9]{2}|series|metadata|sample|limited|rights|retiring|mapping|"
                                    r"auth|absent|check|network|schema", status)):
            raise ValueError("Unknown status")
    if "elapsed_ms" in data:
        elapsed = data["elapsed_ms"]
        if not isinstance(elapsed, list) or len(elapsed) != len(data["sources"]):
            raise ValueError("Invalid check timing vector")
        for name, duration in zip(sorted(data["sources"]), elapsed):
            if duration is None:
                continue
            if (type(duration) is not int or not 0 <= duration <= MAX_PROBE_MS
                    or name in {"AISStream", "GFW"} or data["sources"][name] in {"absent", "rights", "retiring"}):
                raise ValueError("Invalid check duration")
    issues = data.get("issues", {})
    if not isinstance(issues, dict) or any(
            key not in KEYS or not re.fullmatch(r"[345][0-9]{2}", data["sources"][key])
            or value not in ("gateway", "rejected") for key, value in issues.items()):
        raise ValueError("Invalid HTTP evidence")
    for metric, rows in data["series"].items():
        if not isinstance(rows, (list, tuple)) or len(rows) > 6:
            raise ValueError("Invalid period count")
        validate_series(metric, rows, checked.date())
    if len(json.dumps(data, separators=(",", ":"), allow_nan=False)) > MAX_REPORT_SIZE:
        raise ValueError("Report size exceeded")


def publish():
    data = json.loads(Path("source-check.json").read_text())
    validate(data)
    account = os.environ["ACCOUNT"]
    if not re.fullmatch("[a-fA-F0-9]{32}",account):
        raise ValueError("Account unavailable")
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/yelsky-quotes/secrets"
    body = {"name":"SOURCE_REPORT", "type":"secret_text", "text":json.dumps(data,separators=(",",":"))}
    req = Request(url, method="PUT", data=json.dumps(body).encode(), headers={
        "Authorization":"Bearer "+os.environ["CF_TOKEN"], "Content-Type":"application/json"})
    client = build_opener(NoRedirect())
    with client.open(req, timeout=20) as res:
        if not json.load(res)["success"]:
            raise SystemExit("Report upload failed")
    headers = {"Origin":SITE,"User-Agent":"YELSKY-Site-Health/1.0"}
    for delay in (5, 12, 20):
        time.sleep(delay)
        try:
            with client.open(Request(SERVICE+"/series",headers=headers),timeout=15) as res:
                actual = json.load(res)
            if (set(actual)=={"series","checked"} and actual["series"] == data["series"] and
                    datetime.fromisoformat(actual["checked"].replace("Z","+00:00")) == datetime.fromisoformat(data["checked"])):
                break
        except (URLError, ValueError, KeyError):
            continue
    else:
        raise SystemExit("Published indicators did not match")
    try:
        with client.open(Request(SERVICE+"/availability",headers=headers),timeout=15):
            raise SystemExit("Owner report accessible anonymously")
    except HTTPError as err:
        if err.code != 401:
            raise SystemExit("Unexpected access response")
    print("Matched public series",len(actual["series"]),"and confirmed owner report denied anonymously")


if __name__=="__main__":
    publish()
