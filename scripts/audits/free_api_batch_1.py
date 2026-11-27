"""Acquisition-only, no persisted payloads, no automatic retries or redirects."""
import os
import json
import time
import gzip
import io
import urllib.request as u
from urllib.parse import urlencode
from urllib.error import HTTPError
from decimal import Decimal
provider = os.environ.get("PROVIDER", "")
key = os.environ.get("API_CREDENTIAL", "").strip()
if not key:
    print("RESULT: missing credential; no network requests")
    raise SystemExit(1)
class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
opener = u.build_opener(NoRedirect())
calls = 0
def fetch(label, url, params=None, headers=None, body=None):
    global calls
    if calls >= 4:
        raise ValueError("call budget")
    if calls:
        time.sleep(2)
    calls += 1
    if params:
        url += "?" + urlencode(params)
    h = {"Accept": "application/json", "Accept-Encoding": "identity"}
    h.update(headers or {})
    if body is not None:
        h["Content-Type"] = "application/json"
        body = json.dumps(body).encode()
    req = u.Request(url, headers=h, data=body)
    try:
        with opener.open(req, timeout=25) as response:
            if response.status != 200:
                raise ValueError("status")
            encoding = response.headers.get("Content-Encoding", "").lower().strip()
            raw = response.read(1048577)
            if len(raw) > 1048576:
                raise ValueError("response cap")
        print(label + ": HTTP 200")
        if encoding == "gzip" or raw.startswith(b"\x1f\x8b"):
            with gzip.GzipFile(fileobj=io.BytesIO(raw)) as stream:
                raw = stream.read(1048577)
            if len(raw)>1048576:
                raise ValueError("decompressed response cap")
        elif encoding not in ("", "identity"):
            raise ValueError("unsupported encoding")
        # json.loads(bytes) safely recognizes UTF-8/16/32 and BOMs.
        try:
            return json.loads(raw)
        except UnicodeDecodeError:
            if provider != "WTO":
                raise
            # WTO legacy response encoding: only accept structurally valid JSON.
            result = json.loads(raw.decode("latin-1"))
            print("WTO: legacy text decoding used; textual fidelity requires further review")
            return result
    except HTTPError as e:
        print(label + ": HTTP " + str(e.code) + "; stopping")
        raise SystemExit(1)
def check(ok, label):
    if not ok:
        print(label + ": shape or access unverified")
        raise SystemExit(1)
    print(label + ": validated")
def listcheck(obj, label, limit=None):
    check(isinstance(obj, list) and bool(obj) and all(isinstance(x, dict) for x in obj) and (limit is None or len(obj)<=limit), label)
try:
    if provider == "USITC":
        root = "https://datawebws.usitc.gov/dataweb/api/v2/"
        obj = fetch("saved query account access", root+"savedQuery/getAllSavedQueries", headers={"Authorization":"Bearer "+key})
        check(isinstance(obj, dict) and isinstance(obj.get("list"), list), "account response (empty list allowed; no query content retained)")
    elif provider == "BLS":
        obj = fetch("registered series data", "https://api.bls.gov/publicAPI/v2/timeseries/data/", body={"seriesid":["CUUR0000SA0","CES0000000001","LNS14000000"],"startyear":"2024","endyear":"2024","catalog":True,"calculations":True,"annualaverage":True,"registrationkey":key})
        check(obj.get("status")=="REQUEST_SUCCEEDED" and not obj.get("message"), "registered response without warnings")
        series=obj.get("Results",{}).get("series",[])
        check(len(series)==3 and all(x.get("data") for x in series), "CPI payroll unemployment samples")
        check(any(x.get("catalog") or any(d.get("calculations") for d in x["data"]) for x in series), "registered optional fields")
    elif provider == "Census":
        obj=fetch("ACS 2024", "https://api.census.gov/data/2024/acs/acs5", {"get":"NAME,B01003_001E,B19013_001E","for":"state:12","key":key})
        check(isinstance(obj,list) and len(obj)==2 and "B01003_001E" in obj[0] and obj[1][-1]=="12","Florida aggregate population and household income")
    elif provider == "WTO":
        root="https://api.wto.org/timeseries/v1/"
        obj=fetch("merchandise exports",root+"data",{"i":"ITS_MTV_AX","r":"000","ps":"2023","fmt":"json","mode":"full","lang":"1","meta":"false","pc":"TO","max":"5"},{"Ocp-Apim-Subscription-Key":key})
        rows=obj.get("Dataset") if isinstance(obj,dict) else obj
        listcheck(rows,"world annual trade sample",5)
    elif provider == "USDA":
        root="https://quickstats.nass.usda.gov/api/"
        obj=fetch("sector vocabulary",root+"get_param_values/",{"key":key,"param":"sector_desc"})
        check(isinstance(obj,dict) and "CROPS" in obj.get("sector_desc",[]),"sector vocabulary")
        params={"key":key,"commodity_desc":"CORN","year":"2023","state_alpha":"IA","agg_level_desc":"STATE","statisticcat_desc":"YIELD","source_desc":"SURVEY","format":"JSON"}
        count=fetch("bounded query count",root+"get_counts/",params)
        n=int(count.get("count",-1))
        check(0<n<=100,"count within sample budget")
        obj=fetch("corn yield",root+"api_GET/",params)
        listcheck(obj.get("data"),"state corn yield sample",100)
    elif provider == "NOAA":
        root="https://www.ncei.noaa.gov/cdo-web/api/v2/"
        h={"token":key}
        obj=fetch("dataset catalog",root+"datasets",{"limit":"10"},h)
        listcheck(obj.get("results"),"dataset catalog sample",10)
        obj=fetch("monthly station data",root+"data",{"datasetid":"GSOM","stationid":"GHCND:USC00010008","startdate":"2010-05-01","enddate":"2010-05-31","units":"standard","limit":"10"},h)
        listcheck(obj.get("results"),"monthly climate sample",10)
    elif provider == "OpenAlex":
        root="https://api.openalex.org/"
        obj=fetch("quota status",root+"rate-limit",{"api_key":key})
        q=obj.get("rate_limit",{})
        # Do not access paid balance or subscription tiers. Unknown quota fails closed.
        check(Decimal(str(q.get("daily_budget_usd","-1")))==Decimal("1") and Decimal(str(q.get("prepaid_balance_usd","-1")))==0 and Decimal(str(q.get("daily_remaining_usd","-1")))>=Decimal("0.10"),"free daily budget with zero prepaid balance")
        obj=fetch("works metadata",root+"works",{"api_key":key,"filter":"publication_year:2024,is_oa:true","per_page":"1","select":"id,publication_year,cited_by_count"})
        listcheck(obj.get("results"),"open access work metadata",1)
    else:
        raise ValueError("unknown provider")
    print("RESULT: bounded sample passed; calls="+str(calls)+"; no data persisted")
except SystemExit:
    raise
except Exception as e:
    print("RESULT: "+type(e).__name__+"; stopped without retry")
    raise SystemExit(1)
