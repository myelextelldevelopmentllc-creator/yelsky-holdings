"""Deliver a compact report, leaving device approvals and provider keys untouched."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener
from scripts.source_refresh import KEYS, PUBLIC, NoRedirect

SITE = "https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev"
SERVICE = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev"


def validate(data):
    if set(data) != {"series","checked","sources"} or set(data["sources"]) != set(KEYS) | {"AISStream","GFW"}:
        raise ValueError("Incomplete provider report")
    age = datetime.now(timezone.utc) - datetime.fromisoformat(data["checked"])
    if not 0 <= age.total_seconds() <= 1200:
        raise ValueError("Stale provider report")
    expected = {metric for name, metrics in PUBLIC.items() if data["sources"][name]=="series" for metric in metrics}
    for name in ("BLS","FRED"):
        if data["sources"][name]=="check":
            expected.update(set(PUBLIC[name]) & data["series"].keys())
    if not {"CPI","payroll","unemployment"}.issubset(expected) or set(data["series"]) != expected:
        raise ValueError("Insufficient public coverage")
    for status in data["sources"].values():
        if not re.fullmatch(r"[345]\d\d|series|metadata|sample|limited|rights|retiring|mapping|auth|absent|check|network|schema",status):
            raise ValueError("Unknown status")
    for rows in data["series"].values():
        if not 1 <= len(rows) <= 6:
            raise ValueError("Invalid period count")
        for stamp, value in rows:
            if not re.fullmatch(r"20\d\d(?:Q[1-4]|-\d\d(?:-\d\d)?)?",stamp) or type(value) not in (int,float) or not abs(value)<=1e12:
                raise ValueError("Invalid public observation")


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
