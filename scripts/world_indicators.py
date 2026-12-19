"""Build a bounded, attributed subset of World Bank WDI including WTO trade."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import csv
import io
import json
import math
from pathlib import Path
import re
from urllib.error import HTTPError
from urllib.request import build_opener
from zipfile import ZipFile
from scripts.source_refresh import TODAY, NoRedirect, fetch

INDICATORS = ("TX.VAL.MRCH.CD.WT", "TM.VAL.MRCH.CD.WT", "NY.GDP.MKTP.CD",
              "NY.GDP.MKTP.KD.ZG", "NY.GDP.PCAP.CD", "FP.CPI.TOTL.ZG",
              "SL.UEM.TOTL.ZS", "SP.POP.TOTL", "NE.TRD.GNFS.ZS", "BN.CAB.XOKA.GD.ZS")


def normalize(payload, code):
    meta, rows = payload
    if (code not in INDICATORS or str(meta["sourceid"]) != "2" or
            int(meta["page"]) != 1 or int(meta["pages"]) != 1 or
            int(meta["total"]) != len(rows) or not 1 <= len(rows) <= 5000 or
            date.fromisoformat(meta["lastupdated"]) > TODAY):
        raise ValueError("Unexpected WDI metadata")
    unique = {}
    for raw in rows:
        name, iso, period, value = raw["country"]["value"], raw["countryiso3code"], raw["date"], raw["value"]
        if raw["indicator"]["id"] != code or not re.fullmatch("20[0-9]{2}",period) or not TODAY.year-10 <= int(period) < TODAY.year:
            raise ValueError("Incorrect observation")
        if not re.fullmatch("[A-Z]{3}", iso):
            continue
        if not isinstance(name,str) or not 0 < len(name.strip()) <= 200 or (iso,period) in unique:
            raise ValueError("Invalid economy or duplicate")
        if value is not None:
            if type(value) not in (int,float) or not math.isfinite(value) or abs(value)>1e17:
                raise ValueError("Invalid numeric data")
            if (code in (*INDICATORS[:3], "NY.GDP.PCAP.CD", "SP.POP.TOTL") and value < 0 or
                    code=="SL.UEM.TOTL.ZS" and not 0 <= value <= 100):
                raise ValueError("Invalid domain")
        unique[iso,period] = {"indicator":{"id":code},"country":{"value":name.strip()},
                              "countryiso3code":iso,"date":period,"value":value}
    if not any(r["value"] is not None for r in unique.values()):
        raise ValueError("Empty series")
    return [{"page":1,"pages":1,"total":len(unique),"sourceid":"2","lastupdated":meta["lastupdated"]},list(unique.values())]


def from_csv(raw, code):
    # The single-indicator archive is also published when an API query is unavailable.
    with ZipFile(io.BytesIO(raw)) as archive:
        files = [f for f in archive.infolist() if f.filename.startswith("API_"+code+"_") and f.filename.endswith(".csv")]
        if len(files)!=1 or files[0].file_size>4000000:
            raise ValueError("Unexpected archive")
        with archive.open(files[0]) as f:
            table = list(csv.reader(io.StringIO(f.read(4000001).decode("utf-8-sig"))))
    if table[0][:2]!=["Data Source","World Development Indicators"] or table[2][0]!="Last Updated Date":
        raise ValueError("Unexpected CSV source")
    titles = table[4]
    if titles[:4]!=["Country Name","Country Code","Indicator Name","Indicator Code"]:
        raise ValueError("Unexpected CSV columns")
    columns = [(titles.index(str(year)),str(year)) for year in range(TODAY.year-10,TODAY.year)]
    rows = [{"country":{"value":r[0]},"countryiso3code":r[1],"indicator":{"id":r[3]},
             "date":year,"value":float(r[i]) if r[i] else None}
            for r in table[5:] if r for i,year in columns]
    return normalize([dict(sourceid="2",page=1,pages=1,total=len(rows),lastupdated=table[2][1]),rows],code)


def collect(code):
    try:
        data = fetch("https://api.worldbank.org/v2/country/all/indicator/"+code,
                     {"format":"json","date":f"{TODAY.year-10}:{TODAY.year-1}","per_page":5000})
        page = normalize(data,code)
    except Exception as exc:
        print("WDI",code,"JSON unavailable",exc.code if isinstance(exc,HTTPError) else type(exc).__name__)
        try:
            client = build_opener(NoRedirect())
            client.addheaders = [("User-Agent","YelskyResearch/1.0")]
            with client.open("https://api.worldbank.org/v2/en/indicator/"+code+"?downloadformat=csv",timeout=25) as response:
                raw = response.read(1000001)
            if len(raw)>1000000:
                raise ValueError("Oversized archive")
            page = from_csv(raw,code)
        except Exception as err:
            print("WDI",code,"CSV unavailable",err.code if isinstance(err,HTTPError) else type(err).__name__)
            return None
    print("WDI",code,page[0]["lastupdated"],sum(r["value"] is not None for r in page[1]),"values including aggregates")
    return page


def build(path):
    with ThreadPoolExecutor(2) as pool:
        pages = [p for p in pool.map(collect,INDICATORS) if p]
    data = json.dumps(pages,allow_nan=False,separators=(",",":"))
    if len(data)>10000000:
        raise ValueError("WDI snapshot too large")
    path.write_text(data)
    print("WDI indicators",len(pages),"of",len(INDICATORS))


if __name__ == "__main__":
    build(Path("data/site/world-indicators.json"))
