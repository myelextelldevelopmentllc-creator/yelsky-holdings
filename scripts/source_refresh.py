"""Read-only provider checks. Only a fixed set of public observations leaves the runner."""
import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request

# Each credential goes only to its own fixed destination. No dynamic user URLs.
KEYS = {
    "SEC": "SEC_CONTACT", "BLS": "BLS_API_KEY", "EIA": "EIA_API_KEY",
    "BEA": "BEA_API_KEY", "Census": "CENSUS_API_KEY", "NOAA": "NOAA_CDO_TOKEN",
    "Earthdata": "EARTHDATA_TOKEN", "FIRMS": "FIRMS_MAP_KEY", "DONKI": "DATA_GOV_API_KEY",
    "EDINET": "EDINET_API_KEY", "DART": "DART_API_KEY", "Comtrade": "COMTRADE_API_KEY",
    "UK": "COMPANIES_HOUSE_API_KEY", "UKstream": "COMPANIES_HOUSE_STREAM_KEY",
    "FINRA": "FINRA_CLIENT_ID FINRA_CLIENT_SECRET", "FRED": "FRED_API_KEY",
    "Finnhub": "FINNHUB_API_KEY", "FMP": "FMP_API_KEY", "Massive": "MASSIVE_API_KEY",
    "Alpaca": "ALPACA_API_KEY_ID ALPACA_API_SECRET_KEY", "Alpha": "ALPHA_VANTAGE_API_KEY",
    "Twelve": "TWELVE_DATA_API_KEY", "OpenAI": "OPENAI_API_KEY",
    "USITC": "USITC_API_KEY", "WTO": "WTO_API_KEY", "OpenAlex": "OPENALEX_API_KEY",
    "CDSE": "COPERNICUS_CLIENT_ID COPERNICUS_CLIENT_SECRET", "CDS": "CDS_API_TOKEN",
    "USGS": "USGS_M2M_USERNAME USGS_M2M_APPLICATION_TOKEN", "Ember": "EMBER_API_KEY",
    "EPO": "EPO_CLIENT_KEY EPO_CLIENT_SECRET", "CourtListener": "COURTLISTENER_API_TOKEN",
    "GridStatus": "GRIDSTATUS_API_KEY", "OpenFIGI": "OPENFIGI_API_KEY",
    "cmc": "COINMARKETCAP_API_KEY", "cg": "COINGECKO_DEMO_API_KEY",
    "tiingo": "TIINGO_API_TOKEN", "sam": "SAM_GOV_API_KEY",
}
BATCHES = {1: ("USITC", "OpenAlex"), 2: ("CDSE", "CDS", "USGS", "Ember"),
           3: ("EPO", "CourtListener", "GridStatus"), 5: ("OpenFIGI",),
           6: ("cmc", "cg", "sam")}
META = {"UKstream", "FIRMS", "WTO", "NOAA", "EDINET", "Earthdata", "OpenAI", "Twelve", "USITC", "GridStatus",
        "CourtListener", "CDS", "cmc", "cg", "tiingo"}
TODAY = datetime.now(timezone.utc).date()
# Total nonfarm, United States, seasonally adjusted. The final L or R
# distinguishes reported levels (thousands) from published rates (%).
JOLTS = {
    "JTS000000000000000TSL": "separations", "JTS000000000000000OSL": "otherSeparations",
    "JTS000000000000000JOR": "openingsRate", "JTS000000000000000HIR": "hiresRate",
    "JTS000000000000000TSR": "separationsRate", "JTS000000000000000QUR": "quitsRate",
    "JTS000000000000000LDR": "layoffsRate", "JTS000000000000000OSR": "otherSeparationsRate",
}
LABOR = {"CUUR0000SA0":"CPI", "CES0000000001":"payroll", "LNS14000000":"unemployment",
         "JTS000000000000000JOL":"openings", "JTS000000000000000HIL":"hires",
         "JTS000000000000000QUL":"quits", "JTS000000000000000LDL":"layoffs",
         **JOLTS, "CES0500000003":"earnings", "APU000072610":"cityPower", "WPU00000000":"PPI"}
HOUSEHOLDS = {"B01003_001E":"population", "B19013_001E":"income", "B25077_001E":"home",
              "B25064_001E":"rent", "B25001_001E":"units"}
# Public-domain EIA spot assessments and Federal Reserve H.15 / H.6 releases.
FRED = {"DCOILWTICO":"wti", "DCOILBRENTEU":"brent", "DHHNGSP":"gas",
        "DGS3MO":"t3m", "DGS2":"t2y", "DGS10":"t10y", "DGS30":"t30y",
        "DFF":"fedFunds", "M2SL":"m2"}
PUBLIC = {"FRED": tuple(FRED.values()), "BLS": tuple(LABOR.values()), "BEA": ("gdp",),
          "EIA": ("power",), "Census": tuple(HOUSEHOLDS.values()), "DONKI": ("cme",)}
MONTH = r"20\d\d-(?:0[1-9]|1[012])"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch(url, params=None, headers=None, body=None, stream=False):
    if params:
        url += "?" + urlencode(params)
    h = {"User-Agent": "YelskyResearch/1.0", "Accept": "application/json", **(headers or {})}
    if body is not None and not isinstance(body, bytes):
        h["Content-Type"] = "application/json"
        body = json.dumps(body).encode()
    req = Request(url, data=body, headers=h)
    with build_opener(NoRedirect()).open(req, timeout=45 if stream else 25) as response:
        if response.status != 200:
            raise ValueError()
        if stream:
            return response.status == 200
        raw = response.read(2097153)
        if len(raw) > 2097152:
            raise ValueError()
        return json.loads(raw)


def sample(points, pattern=MONTH):
    series = {}
    for period, raw in points:
        if not re.fullmatch(pattern, period) or period > (f"{TODAY.year}Q{(TODAY.month+2)//3}" if "Q" in period else TODAY.isoformat()[:len(period)]):
            raise ValueError()
        if isinstance(raw, bool) or period in series:
            raise ValueError()
        value = float(str(raw).replace(",", ""))
        if not math.isfinite(value) or abs(value) > 1e12:
            raise ValueError()
        series[period] = value
    if not series:
        raise ValueError()
    return sorted(series.items())[-6:]


def residential_power(rows):
    """Use the same US residential price and freshness bounds as the agency Worker."""
    points = []
    for row in rows:
        if row["stateid"] != "US" or row["sectorid"] != "RES" or row["price"] in (None, ""):
            continue
        price = str(row["price"])
        if (row.get("price-units") != "cents per kilowatthour"
                or not re.fullmatch(r"[0-9]{1,3}(?:\.[0-9]+)?", price) or float(price) <= 0):
            raise ValueError("Unexpected EIA residential price")
        points.append((row["period"], price))
    result = sample(points)
    latest = datetime.strptime(result[-1][0], "%Y-%m").date()
    if TODAY - latest > timedelta(days=370):
        raise ValueError("Stale EIA residential series")
    return result


def public(name, key):
    year = TODAY.year
    if name == "BLS":
        d = fetch("https://api.bls.gov/publicAPI/v2/timeseries/data/",
                  body={"seriesid":list(LABOR), "registrationkey":key,
                        "startyear":str(year if TODAY.month > 7 else year-1), "endyear":str(year)})
        if d["status"] != "REQUEST_SUCCEEDED":
            raise ValueError()
        for message in d.get("message") or []:
            # A warning about a single series need not discard unrelated rows.
            # Reject registration, quota and general errors without exposing messages.
            if (not isinstance(message,str) or not any(code in message for code in LABOR)
                    or re.search(r"key|registration|quota|limit|access",message,re.I)):
                raise ValueError()
        values = {}
        seen = set()
        for item in d["Results"]["series"]:
            key_id = LABOR.get(item.get("seriesID"))
            if key_id is None or key_id in seen:
                raise ValueError()
            seen.add(key_id)
            try:
                points = sample((r["year"]+"-"+r["period"][1:],r["value"])
                    for r in item["data"] if re.fullmatch(r"M(0[1-9]|1[012])",r["period"])
                    and r["value"] not in ("-", "", None))
                if item["seriesID"].startswith("JTS") and any(
                    month >= TODAY.isoformat()[:7] or value < 0 or
                    (key_id == "openingsRate" and value > 100)
                    for month, value in points
                ):
                    continue
                values[key_id] = points
            except (ValueError,TypeError,LookupError):
                continue
        missing = sorted(set(LABOR.values()) - values.keys())
        if missing:
            print("Unavailable BLS metrics", *missing, flush=True)
        return values
    if name == "FRED":
        values = {}
        failures = []
        for code, metric in FRED.items():
            try:
                rows = fetch("https://api.stlouisfed.org/fred/series/observations",
                             {"series_id":code, "file_type":"json", "api_key":key,
                              "sort_order":"desc", "limit":12})["observations"]
                points = []
                for r in rows:
                    if r["value"] == ".":
                        continue
                    date = datetime.strptime(r["date"],"%Y-%m-%d").date()
                    if date.isoformat()!=r["date"] or date>TODAY:
                        raise ValueError()
                    if metric=="m2" and date.day!=1:
                        raise ValueError()
                    points.append((date.isoformat()[:7 if metric=="m2" else 10],r["value"]))
                values[metric] = sample(points, MONTH if metric=="m2" else MONTH+r"-[0-3]\d")
            except Exception as err:
                print("Unavailable FRED metric",metric,err.code if isinstance(err,HTTPError) else type(err).__name__)
                if isinstance(err,HTTPError) and err.code in (401,403,429):
                    if not values:
                        raise
                    break
                failures.append(err)
        if not values:
            raise failures[0]
        return values
    if name == "BEA":
        d = fetch("https://apps.bea.gov/api/data/", {"UserID": key, "method": "GetData",
                  "datasetname": "NIPA", "TableName": "T10101", "Frequency": "Q",
                  "Year": f"{year-1},{year}", "ResultFormat": "JSON"})
        rows = d["BEAAPI"]["Results"]["Data"]
        return {"gdp": sample(((r["TimePeriod"], r["DataValue"]) for r in rows
                               if str(r["LineNumber"]) == "1"), r"20\d\dQ[1-4]")}
    if name == "EIA":
        rows = fetch("https://api.eia.gov/v2/electricity/retail-sales/data/", {
            "api_key": key, "frequency": "monthly", "data[0]": "price", "facets[sectorid][]": "RES",
            "facets[stateid][]": "US", "sort[0][column]": "period", "sort[0][direction]": "desc",
            "length": 8})["response"]["data"]
        return {"power": residential_power(rows)}
    if name == "Census":
        columns, row = fetch("https://api.census.gov/data/2024/acs/acs5",
                             {"key": key, "get": ",".join(HOUSEHOLDS), "for": "us:1"})
        if (columns != [*HOUSEHOLDS,"us"] or len(columns) != len(row)
                or row[-1] != "1" or min(map(int,row[:-1])) <= 0):
            raise ValueError()
        return {k: sample([("2024", v)], "2024") for k,v in zip(HOUSEHOLDS.values(),row[:-1])}
    if name == "DONKI":
        end = TODAY-timedelta(days=1)
        events = fetch("https://api.nasa.gov/DONKI/CME", {"api_key": key,
                       "startDate": str(end-timedelta(days=6)), "endDate": str(end)})
        if not isinstance(events, list) or not all(r.get("activityID") for r in events):
            raise ValueError()
        return {"cme": sample([(str(end),len(events))], MONTH+r"-\d\d")}
    raise ValueError()


def basic(key, secret=""):
    return {"Authorization": "Basic "+base64.b64encode((key+":"+secret).encode()).decode()}


def provider(name, key, other=""):
    bearer = {"Authorization": "Bearer "+key}
    if name == "SEC":
        d = fetch("https://data.sec.gov/submissions/CIK0000789019.json", headers={"User-Agent":key})
        return "MSFT" in d["tickers"] and d["filings"]["recent"]["accessionNumber"]
    if name == "tiingo":
        # Ticker metadata has a stable identifier. No prices or provider content retained.
        d = fetch("https://api.tiingo.com/tiingo/daily/aapl",
                  headers={"Authorization":"Token "+key})
        return d.get("ticker") == "AAPL"
    if name == "WTO":
        d = fetch("https://api.wto.org/timeseries/v1/indicators",
                  {"i":"ITS_MTV_AX","lang":"en"}, {"Ocp-Apim-Subscription-Key":key})
        return isinstance(d,list) and any(r.get("code")=="ITS_MTV_AX" for r in d)
    if name == "NOAA":
        return fetch("https://www.ncei.noaa.gov/cdo-web/api/v2/datasets", {"limit":1},
                     {"token":key})["results"][0]["id"]
    if name == "Earthdata":
        d = fetch("https://graphql.earthdata.nasa.gov/api", headers=bearer, body={
            "query":'query { collections(params: {shortName: "HLSL30", limit: 1}) { items { conceptId } } }'})
        return not d.get("errors") and d["data"]["collections"]["items"][0]["conceptId"]
    if name == "FIRMS":
        d = fetch("https://firms.modaps.eosdis.nasa.gov/mapserver/mapkey_status/", {"MAP_KEY":key})
        return 0 <= d["current_transactions"] < d["transaction_limit"]
    if name == "EDINET":
        d = fetch("https://api.edinet-fsa.go.jp/api/v2/documents.json",
                  {"date":"2026-11-25", "type":1, "Subscription-Key":key})["metadata"]
        return str(d["status"]) == "200" and int(d["resultset"]["count"]) > 0
    if name == "DART":
        d = fetch("https://engopendart.fss.or.kr/engapi/list.json", {"crtfc_key":key,
                  "corp_code":"00126380", "bgn_de":"20260301", "end_de":"20260331", "page_count":10})
        return d["status"] == "000" and d["list"][0]["rcept_no"]
    if name == "Comtrade":
        d = fetch("https://comtradeapi.un.org/data/v1/get/C/M/HS", {"period":"202205",
                  "reporterCode":36, "partnerCode":0, "flowCode":"M", "cmdCode":"90",
                  "maxrecords":3}, {"Ocp-Apim-Subscription-Key":key})
        return d["data"] if isinstance(d,dict) else d
    if name == "UK":
        return fetch("https://api.company-information.service.gov.uk/company/00445790",
                     headers=basic(key))["company_number"] == "00445790"
    if name == "UKstream":
        return fetch("https://stream.companieshouse.gov.uk/companies", headers=basic(key), stream=True)
    if name == "FINRA":
        d = fetch("https://ews.fip.finra.org/fip/rest/ews/oauth2/access_token",
                  {"grant_type":"client_credentials"}, basic(key,other), b"")
        return fetch("https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest",
                     {"limit":1}, {"Authorization":"Bearer "+d["access_token"]})
    if name == "Finnhub":
        d = fetch("https://finnhub.io/api/v1/quote", {"symbol":"MSFT"}, {"X-Finnhub-Token":key})
        return d["c"] > 0 and d["t"] > 0
    if name == "FMP":
        d = fetch("https://financialmodelingprep.com/stable/quote", {"symbol":"AAPL","apikey":key})
        return d[0]["symbol"] == "AAPL" and d[0]["price"] > 0
    if name == "Massive":
        d = fetch("https://api.massive.com/v2/aggs/ticker/MSFT/prev", {"adjusted":"true"}, bearer)
        return d["results"][0]["c"] > 0
    if name == "Alpaca":
        return fetch("https://data.alpaca.markets/v2/stocks/MSFT/trades/latest", {"feed":"iex"},
                     {"APCA-API-KEY-ID":key,"APCA-API-SECRET-KEY":other})["trade"]["p"] > 0
    if name == "Alpha":
        d = fetch("https://www.alphavantage.co/query", {"function":"MARKET_STATUS", "apikey":key})
        return d["markets"][0]["market_type"]
    if name == "Twelve":
        d = fetch("https://api.twelvedata.com/api_usage", headers={"Authorization":"apikey "+key})
        return d["current_usage"] >= 0
    if name == "OpenAI":
        return fetch("https://api.openai.com/v1/models", headers=bearer)["data"][0]["id"]
    raise ValueError()


def audit(batch, name, key, other):
    # Existing probes enforce their own request, free-plan and response limits.
    path = Path(__file__).parent / "audits"
    cmd = [sys.executable, str(path / f"free_api_batch_{batch}.py")]
    env = {"PROVIDER":name, "API_CREDENTIAL":key, "API_SECONDARY":other}
    if batch == 5:
        env = {"PROVIDER":name,"OPENFIGI_API_KEY":key}
    if batch == 6:
        cmd = [sys.executable, str(path / "final_acquisition_bounded.py"), name]
        env = {"PROBE_KEY":key}
    result = subprocess.run(cmd, cwd=Path.cwd(), env=env, capture_output=True, timeout=120)
    if b"DEFERRED" in result.stdout:
        return "limited"
    if result.returncode:
        if name == "EPO" and b"OAuth token issued: validated" in result.stdout:
            status = re.search(rb"Published patent bibliography: HTTP (\d{3})",result.stdout)
            print("EPO bibliography unverified",status[1].decode() if status else "no status",flush=True)
            return "auth"
        code = re.search(rb"HTTP[ _]([345]\d{2})", result.stdout)
        return code[1].decode() if code else "check"
    if b"not confirmed" in result.stdout:
        return "mapping"
    return "metadata" if name in META else "sample"


def run(name):
    keys = [os.environ.get(k,"").strip() for k in KEYS[name].split()]
    if not all(keys):
        return "absent", {}
    try:
        if name in PUBLIC:
            data = public(name, *keys)
            if name in ("BLS","FRED") and 0 < len(data) < len(PUBLIC[name]):
                return "check", data
            if set(data) != set(PUBLIC[name]):
                raise ValueError()
            return "series", data
        for batch, names in BATCHES.items():
            if name in names:
                return audit(batch, name, keys[0], keys[-1]), {}
        if provider(name, *keys):
            return "metadata" if name in META else "sample", {}
        return "check", {}
    except HTTPError as err:
        # Never expose error payloads, URLs or headers. Distinguish a gateway
        # page from a documented API key rejection when handling an outage.
        raw = err.read(16384).lower()
        kind = ("key rejected" if any(v in raw for v in
                (b"api_key_invalid", b"api_key_disabled", b"invalid subscription key"))
                else "gateway page" if b"<html" in raw or b"<!doctype html" in raw
                else "rate limited" if err.code == 429 else "unspecified")
        print("HTTP diagnostic",name,err.code,kind,flush=True)
        return str(err.code), {}
    except (ValueError, TypeError, LookupError, AttributeError) as err:
        print("Unexpected schema", name, type(err).__name__, flush=True)
        return "schema", {}
    except Exception:
        return "network", {}


def refresh(recovery=False):
    sources = {"AISStream":"retiring", "GFW":"rights"}
    series = {}
    names = ("BLS","EIA","EPO","tiingo","WTO","UKstream","Census") if recovery else KEYS
    with ThreadPoolExecutor(max_workers=5) as pool:
        for name, (status, values) in zip(names, pool.map(run, names)):
            print("Source", name, status, flush=True)
            sources[name] = status
            series.update(values)
    stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return {"checked":stamp, "sources":sources, "series":series}


def encode_report(data):
    # Preserve all existing public series and the most recent additional
    # observations. Never drop a field silently to fit the Worker binding.
    for depth in range(6, 0, -1):
        series = {k: v[-depth:] if k in JOLTS.values() else v for k, v in data["series"].items()}
        output = json.dumps({**data, "series": series}, separators=(",", ":"), allow_nan=False)
        if len(output) <= 4800:
            return output
    raise ValueError("Report size exceeded")


if __name__=="__main__":
    output = encode_report(refresh(os.getenv("RECOVERY") == "true"))
    Path("source-check.json").write_text(output)
