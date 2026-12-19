"""Probe public data downloads only, without credentials or redirects."""
from concurrent.futures import ThreadPoolExecutor
import urllib.request
from scripts.source_refresh import NoRedirect

def inspect(url):
    try:
        client=urllib.request.build_opener(NoRedirect())
        client.addheaders=[("User-Agent","YelskyResearch/1.0")]
        with client.open(url,timeout=55) as f:
            data=f.read(500)
            shape="zip" if data.startswith(b"PK") else "json" if data.lstrip().startswith(b"[") else "other"
            print(url,f.status,f.headers.get_content_type(),shape,f.headers.get("Content-Length","?"),flush=True)
    except Exception as ex:
        print(url,type(ex).__name__,getattr(ex,'code',None),flush=True)

if __name__=="__main__":
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(inspect,[
            "https://api.worldbank.org/v2/en/indicator/TX.VAL.MRCH.CD.WT?downloadformat=csv",
            "https://api.worldbank.org/v2/country/all/indicator/TX.VAL.MRCH.CD.WT?format=json&per_page=20000",
            "https://api.worldbank.org/v2/country/all/indicator/NY.GDP.MKTP.CD?format=json&date=2016:2025&per_page=5000",
            "https://databankfiles.worldbank.org/public/ddpext_download/WDI_CSV.zip",
            "https://api.worldbank.org/v2/country/all/indicator/TX.VAL.MRCH.CD.WT?source=2&date=2016:2025&format=json&per_page=5000",
            "https://databank.worldbank.org/data/download/WDI_csv.zip",
            "https://api.worldbank.org/v2/country/USA/indicator/TX.VAL.MRCH.CD.WT?format=json"]))
