"""Check the published map configuration and public Baltic AIS schemas only."""
import gzip
import json
import re
import time
from urllib.request import build_opener, Request
from scripts.source_refresh import NoRedirect


def read(url):
    req=Request(url,headers={"Accept-Encoding":"gzip","User-Agent":"YELSKY-Site-Health/1.0",
                             "Digitraffic-User":"Yelsky/Graphite 1.0"})
    with build_opener(NoRedirect()).open(req,timeout=30) as res:
        stream=gzip.GzipFile(fileobj=res) if res.headers.get("Content-Encoding")=="gzip" else res
        data=stream.read(12000001)
        if len(data)>12000000:
            raise ValueError("Feed too large")
        return data


if __name__=="__main__":
    for endpoint in ("vessels","locations"):
        try:
            since=int(time.time()*1000)-(86400000 if endpoint=="vessels" else 300000)
            data=json.loads(read("https://meri.digitraffic.fi/api/ais/v1/"+endpoint+"?from="+str(since)))
            rows=data if isinstance(data,list) else data["features"]
            print("Baltic",endpoint,len(rows),list(rows[0]),list(rows[0].get("properties",{})))
        except Exception as exc:
            print("Baltic",endpoint,type(exc).__name__,getattr(exc,"code",""))
    try:
        script=read("https://www.myshiptracking.com/js/widgetApi.js").decode()
        print("Widget options",sorted(set(re.findall(r'(?:data-|window\.|var |typeof )([a-zA-Z_-]{1,30})',script)))[:60])
        print("Widget parameters",sorted(set(re.findall(r'\b[A-Za-z_]{0,18}(?:lat|lon|zoom|width|height|center)[A-Za-z_]{0,14}\b',script,re.I)))[:40])
    except Exception as exc:
        print("Widget",type(exc).__name__,getattr(exc,"code",""))
