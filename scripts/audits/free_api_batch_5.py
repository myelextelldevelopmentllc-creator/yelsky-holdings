"""Bounded, free, documented public metadata probes. No raw payload persistence."""
import json
import os
import re
import urllib.request as u
from urllib.error import HTTPError
from urllib.parse import urlencode

class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

opener = u.build_opener(NoRedirect())
provider = os.environ.get("PROVIDER", "")
cap = 262144
calls = 0

def check(ok, name):
    print(name + (": validated" if ok else ": unverified"))
    if not ok:
        raise SystemExit(1)

def fetch(url, headers=None, payload=None):
    global calls
    if calls >= 1 or not url.startswith("https://"):
        raise ValueError("request budget or scheme")
    calls += 1
    h = {"Accept": "application/json", "Accept-Encoding": "identity",
         "User-Agent": "Yelsky-Holdings-bounded-public-metadata-audit/1.0"}
    h.update(headers or {})
    if payload is not None:
        h["Content-Type"] = "application/json"
    with opener.open(u.Request(url, headers=h, data=payload), timeout=25) as r:
        check(r.status == 200, "HTTP 200")
        body = r.read(cap + 1)
        check(len(body) <= cap, "Response byte budget")
        return json.loads(body), r.headers

try:
    if provider == "OpenFIGI":
        key = os.environ.get("OPENFIGI_API_KEY", "").strip()
        if not key:
            print("RESULT: DEFERRED missing credential; zero requests")
            raise SystemExit(0)
        obj, headers = fetch("https://api.openfigi.com/v3/mapping",
            {"X-OPENFIGI-APIKEY": key},
            json.dumps([{"idType": "ID_ISIN", "idValue": "US0378331005", "exchCode": "US"}]).encode())
        check(isinstance(obj, list) and len(obj) == 1 and isinstance(obj[0], dict), "Mapping envelope")
        data = obj[0].get("data", [])
        check(isinstance(data, list) and any(isinstance(x, dict) and x.get("ticker") == "AAPL"
            and re.fullmatch(r"BBG[A-Z0-9]{9}", str(x.get("figi", ""))) for x in data), "Public identifier mapping")
        policy = headers.get("ratelimit-policy", "")
        limit = headers.get("ratelimit-limit", "")
        if re.match(r"^250;\s*w=60(?:$|;)", policy) or limit == "250":
            print("Authenticated mapping quota header: validated")
        else:
            print("Credential-specific quota header not confirmed; mapping only")
    elif provider == "CFTC":
        query = urlencode({"$limit": 1, "$select": "report_date_as_yyyy_mm_dd,market_and_exchange_names,open_interest_all", "$order": "report_date_as_yyyy_mm_dd DESC"})
        obj, _ = fetch("https://publicreporting.cftc.gov/resource/6dca-aqww.json?" + query)
        check(isinstance(obj, list) and len(obj) == 1 and isinstance(obj[0], dict)
            and all(k in obj[0] for k in ("report_date_as_yyyy_mm_dd", "market_and_exchange_names", "open_interest_all")), "Public aggregate COT schema")
    else:
        print("RESULT: unknown provider; zero requests")
        raise SystemExit(1)
    print("RESULT: bounded public sample passed; calls=" + str(calls) + "; no payload persisted")
except HTTPError as exc:
    print("HTTP " + str(exc.code) + "; stopped without retry")
    raise SystemExit(1)
except SystemExit:
    raise
except Exception as exc:
    print("RESULT: " + type(exc).__name__ + "; stopped without retry")
    raise SystemExit(1)
