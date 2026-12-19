"""Acquisition-only probes. No downloads, retries, paid endpoints, or raw logging."""
import base64
import json
import os
import time
import urllib.request as u
from urllib.error import HTTPError
from urllib.parse import urlencode
import xml.etree.ElementTree as ET

provider = os.environ.get("PROVIDER", "")
key = os.environ.get("API_CREDENTIAL", "").strip()
second = os.environ.get("API_SECONDARY", "").strip()
if provider not in {"EPO", "CourtListener", "GridStatus", "ENTSOE", "PJM"}:
    print("RESULT: unknown provider; no requests")
    raise SystemExit(1)
if not key or (provider == "EPO" and not second):
    print("RESULT: DEFERRED missing credential; zero requests; not verified")
    raise SystemExit(0)

class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

opener = u.build_opener(NoRedirect())
calls = 0
CAP = 1048576

def check(ok, label):
    if not ok:
        print(label + ": unverified response")
        raise SystemExit(1)
    print(label + ": validated")

def fetch(label, url, params=None, headers=None, form=None, kind="json"):
    global calls
    if calls >= 3:
        raise ValueError("call budget")
    if calls:
        time.sleep(15 if provider == "CourtListener" else 12 if provider == "PJM" else 2)
    calls += 1
    if params:
        url += "?" + urlencode(params)
    h = {"Accept": "application/xml" if kind == "xml" else "application/json",
         "Accept-Encoding": "identity", "User-Agent": "Yelsky-Holdings-bounded-acquisition-audit/1.0"}
    h.update(headers or {})
    data = None
    if form is not None:
        data = urlencode(form).encode()
        h["Content-Type"] = "application/x-www-form-urlencoded"
    try:
        with opener.open(u.Request(url, headers=h, data=data), timeout=25) as response:
            if response.status != 200:
                raise ValueError("unexpected status")
            raw = response.read(CAP + 1)
            if len(raw) > CAP:
                print(label + ": response cap exceeded; stopped")
                raise ValueError("response cap")
        print(label + ": HTTP 200")
        if kind == "xml":
            if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
                raise ValueError("XML declaration rejected")
            return ET.fromstring(raw)
        return json.loads(raw)
    except HTTPError as exc:
        print(label + ": HTTP " + str(exc.code) + "; stopped; access not verified")
        raise SystemExit(1)

def local(node):
    return node.tag.rsplit("}", 1)[-1]

def xml_contains(obj, name):
    return any(local(x) == name for x in obj.iter())

try:
    if provider == "EPO":
        basic = base64.b64encode((key + ":" + second).encode()).decode()
        obj = fetch("OAuth client credentials", "https://ops.epo.org/3.2/auth/accesstoken",
                    headers={"Authorization": "Basic " + basic}, form={"grant_type": "client_credentials"})
        token = obj.get("access_token")
        check(isinstance(token, str) and bool(token), "OAuth token issued")
        # Use one known publication from the OPS reference guide. A broad
        # applicant search can exceed our response cap or return changing hits.
        obj = fetch("Published patent bibliography",
                    "https://ops.epo.org/3.2/rest-services/published-data/publication/docdb/EP.1000000.A1/biblio",
                    headers={"Authorization": "Bearer " + token,"Accept": "application/exchange+xml"}, kind="xml")
        docs = [x for x in obj.iter() if local(x) == "exchange-document"]
        check(len(docs) == 1 and docs[0].get("country") == "EP"
              and docs[0].get("doc-number") == "1000000" and docs[0].get("kind") == "A1"
              and xml_contains(docs[0], "bibliographic-data")
              and xml_contains(docs[0], "publication-reference"), "Published patent metadata")
    elif provider == "CourtListener":
        root = "https://www.courtlistener.com/api/rest/v4/"
        h = {"Authorization": "Token " + key}
        obj = fetch("Authenticated usage", root + "api-usage/", headers=h)
        usage = obj.get("current_usage")
        check(isinstance(usage, list) and bool(usage), "Account quota envelope")
        if any(x.get("scope") == "user" and (x.get("blocked") or x.get("remaining", 0) < 1)
               for x in usage if isinstance(x, dict)):
            print("RESULT: DEFERRED quota exhausted; no data probe; auth only")
            raise SystemExit(0)
        obj = fetch("Public Supreme Court metadata", root + "courts/scotus/", headers=h)
        check(isinstance(obj, dict) and obj.get("id") == "scotus", "Court metadata")
    elif provider == "GridStatus":
        root = "https://api.gridstatus.io/v1/"
        h = {"x-api-key": key}
        obj = fetch("API usage", root + "api_usage", headers=h)
        limits = obj.get("limits", {})
        used = obj.get("current_period_usage", {})
        check(isinstance(obj.get("plan_name"), str) and isinstance(limits, dict)
              and isinstance(used, dict), "Documented usage envelope")
        if obj["plan_name"].strip().lower() not in {"free", "free plan", "free tier"}:
            print("RESULT: DEFERRED free plan not confirmed; no metadata request")
            raise SystemExit(0)
        req_cap = limits.get("api_requests_limit")
        row_cap = limits.get("api_rows_returned_limit")
        req_used = used.get("total_requests")
        row_used = used.get("total_api_rows_returned")
        if not all(type(v) is int and v >= 0 for v in (req_cap, row_cap, req_used, row_used)):
            print("RESULT: DEFERRED quota schema unavailable; no metadata request")
            raise SystemExit(0)
        if req_used + 2 > min(200, req_cap) or row_used >= min(400000, row_cap):
            print("RESULT: DEFERRED quota headroom insufficient; no metadata request")
            raise SystemExit(0)
        print("Free plan and local quota headroom: validated")
        dataset = "ercot_sced_system_lambda"
        obj = fetch("Single dataset metadata", root + "datasets/" + dataset,
                    {"download": "false"}, h)
        check(isinstance(obj, dict) and obj.get("id") == dataset
              and isinstance(obj.get("name"), str) and bool(obj["name"])
              and isinstance(obj.get("all_columns"), list) and bool(obj["all_columns"]),
              "Dataset identifier and schema metadata (no time-series query)")
    elif provider == "ENTSOE":
        root = "https://web-api.tp.entsoe.eu/api"
        zone = "10YBE----------2"
        dates = {"periodStart": "202401010000", "periodEnd": "202401020000",
                 "securityToken": key}
        obj = fetch("Belgium historical day-ahead prices", root,
                    dict(dates, documentType="A44", in_Domain=zone, out_Domain=zone), kind="xml")
        check(xml_contains(obj, "TimeSeries") and xml_contains(obj, "Point") and
              xml_contains(obj, "price.amount"), "Historical price series")
        obj = fetch("Belgium historical aggregate load", root,
                    dict(dates, documentType="A65", processType="A16", outBiddingZone_Domain=zone), kind="xml")
        check(xml_contains(obj, "TimeSeries") and xml_contains(obj, "quantity"), "Historical load series")
    elif provider == "PJM":
        obj = fetch("Historical aggregate load sample", "https://api.pjm.com/api/v1/hrl_load_estimated",
                    {"rowCount": "3", "startRow": "1", "datetime_beginning_ept": "01/01/2024 00:00 to 01/01/2024 01:00",
                     "format": "json"}, {"Ocp-Apim-Subscription-Key": key})
        rows = obj.get("items") if isinstance(obj, dict) else obj
        check(isinstance(rows, list) and 0 < len(rows) <= 3 and all(
              isinstance(r, dict) and ("datetime_beginning_ept" in r or "datetime_beginning_utc" in r)
              for r in rows), "Bounded historic load records")
    print("RESULT: bounded sample passed; calls=" + str(calls) + "; no payload persisted")
except SystemExit:
    raise
except Exception as exc:
    print("RESULT: " + type(exc).__name__ + "; stopped without retry")
    raise SystemExit(1)
