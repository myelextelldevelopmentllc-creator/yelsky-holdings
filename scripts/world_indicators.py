"""Build a bounded, attributed subset of World Bank WDI including WTO trade."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from decimal import Decimal, InvalidOperation
import csv
import io
import json
import math
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
import time
from urllib.error import HTTPError
from urllib.request import build_opener
from zipfile import ZipFile
from scripts.source_refresh import TODAY, NoRedirect, fetch

INDICATORS = ("TX.VAL.MRCH.CD.WT", "TM.VAL.MRCH.CD.WT", "NY.GDP.MKTP.CD",
              "NY.GDP.MKTP.KD.ZG", "NY.GDP.PCAP.CD", "FP.CPI.TOTL.ZG",
              "SL.UEM.TOTL.ZS", "SP.POP.TOTL", "NE.TRD.GNFS.ZS", "BN.CAB.XOKA.GD.ZS")
NONNEGATIVE = {"TX.VAL.MRCH.CD.WT", "TM.VAL.MRCH.CD.WT", "NY.GDP.MKTP.CD",
               "NY.GDP.PCAP.CD", "SP.POP.TOTL", "NE.TRD.GNFS.ZS"}
# Match the domains of the four rates used in the public country-cycle comparison.
CYCLE = {"NY.GDP.MKTP.KD.ZG", "FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS", "BN.CAB.XOKA.GD.ZS"}
MAX_BYTES = 10_000_000
# Population is a count in the browser. Monetary series have different units.
MAX_SAFE_PERSONS = 2**53 - 1


def _count(value):
    if isinstance(value, str) and re.fullmatch(r"[1-9][0-9]{0,3}", value):
        value = int(value)
    if type(value) is not int or not 1 <= value <= 5000:
        raise ValueError("Invalid WDI count")
    return value


def _check_value(code, value):
    if value is None:
        return
    limit = 1_000_000 if code in CYCLE else 10**17
    if type(value) not in (int, float) or not -limit <= value <= limit:
        raise ValueError("Invalid WDI number")
    if ((code in NONNEGATIVE and value < 0) or
            (code == "SL.UEM.TOTL.ZS" and not 0 <= value <= 100) or
            (code == "SP.POP.TOTL" and (value > MAX_SAFE_PERSONS or value != int(value)))):
        raise ValueError("Invalid WDI domain")


def normalize(payload, code, *, recovery=False):
    if (code not in INDICATORS or not isinstance(payload, list) or len(payload) != 2
            or not isinstance(payload[0], dict) or not isinstance(payload[1], list)):
        raise ValueError("Unexpected WDI response")
    meta, rows = payload
    if (_count(meta.get("sourceid")) != 2 or _count(meta.get("page")) != 1
            or _count(meta.get("pages")) != 1 or _count(meta.get("total")) != len(rows)
            or _count(meta.get("per_page", len(rows))) < len(rows)):
        raise ValueError("Unexpected WDI metadata")
    updated = meta.get("lastupdated")
    if not isinstance(updated, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", updated):
        raise ValueError("Invalid WDI edition date")
    edition = date.fromisoformat(updated)
    if edition > TODAY:
        raise ValueError("Future WDI edition")
    # A valid December backup still contains the year that rolled out on Jan 1.
    # Validate the original window before trimming, never accept it from the live API.
    first_year = (edition.year if recovery else TODAY.year) - 10
    unique = {}
    for raw in rows:
        if (not isinstance(raw, dict) or not isinstance(raw.get("country"), dict)
                or not isinstance(raw.get("indicator"), dict) or raw["indicator"].get("id") != code
                or "value" not in raw):
            raise ValueError("Unexpected WDI observation")
        name, iso = raw["country"].get("value"), raw.get("countryiso3code")
        period, value = raw.get("date"), raw["value"]
        # An unreported cell still has a year. A source update cannot supply
        # any part of the calendar year in which it was published.
        if (not isinstance(period, str) or not re.fullmatch("20[0-9]{2}", period)
                or not first_year <= int(period) < edition.year):
            raise ValueError("Invalid annual WDI period")
        # Retain aggregate codes for the existing geography filter in Macro.
        if (not isinstance(iso, str) or not re.fullmatch("[A-Z]{3}", iso)
                or not isinstance(name, str) or not 0 < len(name.strip()) <= 200 or (iso, period) in unique):
            raise ValueError("Invalid economy or duplicate")
        if isinstance(value, Decimal):
            if code == "SP.POP.TOTL":
                value = _people(value)
            else:
                # Return ordinary JSON numbers for rates and amounts in a
                # recovered multi-indicator cache, as for a fresh API call.
                value = float(value)
        _check_value(code, value)
        unique[iso,period] = {"indicator":{"id":code},"country":{"value":name.strip()},
                              "countryiso3code":iso,"date":period,"value":value}
    if recovery:
        unique = {k: v for k, v in unique.items() if int(k[1]) >= TODAY.year - 10}
    if not any(r["value"] is not None for r in unique.values()):
        raise ValueError("Empty series")
    return [{"page":1,"pages":1,"total":len(unique),"sourceid":"2","lastupdated":updated},list(unique.values())]


def _people(exact):
    if not exact.is_finite() or not 0 <= exact <= MAX_SAFE_PERSONS or exact != exact.to_integral_value():
        raise ValueError("Invalid WDI population")
    return int(exact)


def _csv_number(text, code=None):
    if not text:
        return None
    if not re.fullmatch(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?", text):
        raise ValueError("Invalid WDI CSV number")
    value = float(text)
    if not math.isfinite(value) or (value == 0 and re.search(r"[1-9]", text.lower().split("e")[0])):
        raise ValueError("WDI CSV number outside supported precision")
    if code == "SP.POP.TOTL":
        # Inspect the original token before binary rounding can hide a fraction.
        try:
            exact = Decimal(text)
        except InvalidOperation as exc:
            raise ValueError("Invalid WDI population") from exc
        return _people(exact)
    return value


def from_csv(raw, code):
    # The single-indicator archive is also published when an API query is unavailable.
    with ZipFile(io.BytesIO(raw)) as archive:
        files = [f for f in archive.infolist() if f.filename.startswith("API_"+code+"_") and f.filename.endswith(".csv")]
        if len(files)!=1 or files[0].file_size>4000000:
            raise ValueError("Unexpected archive")
        with archive.open(files[0]) as f:
            table = list(csv.reader(io.StringIO(f.read(4000001).decode("utf-8-sig")), strict=True))
    if (len(table) < 6 or table[0][:2] != ["Data Source", "World Development Indicators"]
            or len(table[2]) < 2 or table[2][0] != "Last Updated Date"):
        raise ValueError("Unexpected CSV source")
    titles = table[4]
    if titles[:4]!=["Country Name","Country Code","Indicator Name","Indicator Code"]:
        raise ValueError("Unexpected CSV columns")
    years = [str(year) for year in range(TODAY.year - 10, TODAY.year)]
    if any(titles.count(year) != 1 for year in years):
        raise ValueError("Missing or duplicate WDI CSV year")
    columns = [(titles.index(year), year) for year in years]
    last = max(index for index, _ in columns)
    if sum(bool(row) for row in table[5:]) * len(columns) > 5000:
        raise ValueError("WDI CSV observation limit exceeded")
    if any(row and len(row) <= last for row in table[5:]):
        raise ValueError("Truncated WDI CSV row")
    rows = [{"country":{"value":r[0]},"countryiso3code":r[1],"indicator":{"id":r[3]},
             "date":year,"value":_csv_number(r[i], code)}
            for r in table[5:] if r for i,year in columns]
    return normalize([dict(sourceid="2",page=1,pages=1,total=len(rows),lastupdated=table[2][1]),rows],code)


def archive(code):
    client = build_opener(NoRedirect())
    client.addheaders = [("User-Agent","YelskyResearch/1.0")]
    with client.open("https://api.worldbank.org/v2/en/indicator/"+code+"?downloadformat=csv",timeout=45) as response:
        raw = response.read(1000001)
    if len(raw)>1000000:
        raise ValueError("Oversized archive")
    return from_csv(raw,code)


def query(code):
    options = {"decode_json": _decode_observations} if code == "SP.POP.TOTL" else {}
    data = fetch("https://api.worldbank.org/v2/country/all/indicator/"+code,
                 {"format":"json","date":f"{TODAY.year-10}:{TODAY.year-1}","per_page":5000}, **options)
    return normalize(data,code)


def collect(code):
    # The official archive is typically smaller and more reliable than an
    # all-country JSON request. Retry only timeouts and transient failures.
    for index, request in enumerate((archive,query,archive)):
        if index==2:
            time.sleep(4)
        try:
            page = request(code)
        except Exception as exc:
            status = exc.code if isinstance(exc,HTTPError) else None
            print("WDI",code,("CSV","JSON","CSV")[index],"unavailable",status or type(exc).__name__,flush=True)
            if status in (401,403,429):
                break
            if index==1 and status is not None and status<500:
                break
            continue
        print("WDI",code,page[0]["lastupdated"],sum(r["value"] is not None for r in page[1]),
              "values including aggregates",flush=True)
        return page
    return None


def _unique_fields(items):
    record = {}
    for key, value in items:
        if key in record:
            raise ValueError("Duplicate field in WDI cache")
        record[key] = value
    return record


def _decode_observations(raw):
    # Preserve wire precision until the indicator and its unit are known.
    try:
        return json.loads(raw, object_pairs_hook=_unique_fields, parse_float=Decimal)
    except InvalidOperation as exc:
        raise ValueError("Invalid WDI decimal") from exc


def _recoverable(page):
    meta, rows = page
    return ((TODAY - date.fromisoformat(meta["lastupdated"])).days <= 90
            and len({r["countryiso3code"] for r in rows if r["value"] is not None}) >= 100)


def previous(path):
    # Treat cache entries as untrusted, including their indicator identities,
    # source dates and observation window. Never change a retained vintage.
    try:
        if path is None or not path.is_file() or path.stat().st_size > MAX_BYTES:
            return {}
        pages = _decode_observations(path.read_text(encoding="utf-8"))
        if not isinstance(pages,list) or len(pages)!=len(INDICATORS):
            return {}
        result={}
        for page in pages:
            code=page[1][0]["indicator"]["id"]
            checked = normalize(page, code, recovery=True)
            if code in result or not _recoverable(checked):
                return {}
            result[code] = checked
        return result
    except (OSError, TypeError, ValueError, LookupError, OverflowError, RecursionError):
        return {}


def _replace_snapshot(path, data):
    # A failed write must leave the previous recovery copy intact.
    stream = NamedTemporaryFile("w", dir=path.parent, encoding="utf-8", delete=False)
    temp = Path(stream.name)
    try:
        with stream:
            stream.write(data)
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def build(path,backup=None):
    cached=previous(backup)
    pages=[]
    with ThreadPoolExecutor(2) as pool:
        for code,page in zip(INDICATORS,pool.map(collect,INDICATORS)):
            if page is not None:
                try:
                    page = normalize(page, code)
                except ValueError:
                    page = None
                    print("WDI rejected", code, "invalid edition")
            if code in cached and (not page or not _recoverable(page)
                                   or page[0]["lastupdated"] <= cached[code][0]["lastupdated"]):
                if page and page[0]["lastupdated"] == cached[code][0]["lastupdated"] and page != cached[code]:
                    print("WDI changed without a new edition", code, "retaining reviewed observations")
                page=cached[code]
                print("WDI retained",code,page[0]["lastupdated"])
            if page:
                pages.append(page)
    data = json.dumps(pages,allow_nan=False,separators=(",",":"))
    if len(data) > MAX_BYTES:
        raise ValueError("WDI snapshot too large")
    _replace_snapshot(path, data)
    print("WDI indicators",len(pages),"of",len(INDICATORS))
    if (backup and len(pages) == len(INDICATORS) and all(map(_recoverable, pages))
            and pages != [cached.get(code) for code in INDICATORS]):
        backup.parent.mkdir(parents=True,exist_ok=True)
        _replace_snapshot(backup, data)


if __name__ == "__main__":
    from research.refresh import seal_publication, validate_site_assets
    from scripts.site_health import validate_manifest

    site = Path("data/site")
    build(site / "world-indicators.json", Path("data/wdi-backup/world-indicators.json"))
    if (site / "refresh.json").is_file():
        manifest = json.loads((site / "refresh.json").read_text())
        if manifest.get("release_policy") == "sec_issuers_v1":
            validate_manifest(manifest)
            seal_publication(site)
            validate_site_assets(site)
