"""Public endpoint checks. Never print positions, headlines, prices or vault data."""
import gzip
import json
import secrets
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect
import re

HOST = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/"
ORIGIN = "https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev"
errors = []


def api(path, method="GET", auth="", rev=0, expected=200):
    headers = {"Origin": ORIGIN,"User-Agent":"YELSKY-Site-Health/1.0","Accept":"application/json", "If-Match": f'"{rev}"'}
    if auth:
        headers["Authorization"] = "Bearer " + auth
    body = secrets.token_urlsafe(64).encode() if method == "PUT" else None
    try:
        res = urlopen(Request(HOST+path, method=method, data=body, headers=headers), timeout=25)
    except HTTPError as exc:
        res = exc
    print(path, method, res.status, res.headers.get("X-Feed-Status",""), flush=True)
    assert res.status == expected
    if expected == 200:
        assert res.headers["Access-Control-Allow-Origin"] == ORIGIN
        return json.load(res)


def check_vault():
    token = secrets.token_urlsafe(32)
    api("vault", expected=401)
    api("vault", auth=token, expected=404)
    assert api("vault", "PUT", token)["revision"] == 1
    try:
        api("vault", auth=secrets.token_urlsafe(32), expected=404)
        api("vault", "PUT", token, expected=409)
        assert api("vault", auth=token)["revision"] == 1
    finally:
        api("vault", "DELETE", token, 1, 204)
    api("vault", auth=token, expected=404)


def diagnose(kind):
    urls = {"flights":"https://api.adsb.lol/v2/lat/60/lon/25/dist/100",
            "vessels":"https://meri.digitraffic.fi/api/ais/v1/locations?from="+str(int(time.time()*1000)-300000),
            "trains":"https://rata.digitraffic.fi/api/v1/train-locations/latest/"}
    with urlopen(Request(urls[kind],headers={"Accept-Encoding":"gzip","Digitraffic-User":"Yelsky/Graphite 1.0","User-Agent":"YELSKY-Site-Health/1.0","Accept":"application/json"}), timeout=20) as res:
        data = json.loads(gzip.decompress(res.read())) if res.headers.get("Content-Encoding")=="gzip" else json.load(res)
        print(kind,"server date",res.headers.get("Date"))
        if kind=="flights":
            print(kind,"timestamp",data.get("now"),"clock",time.time(),"attributes",list(data)[:12])
        if kind=="vessels" and data.get("features"):
            print(kind,"timestamp",data["features"][0].get("properties",{}).get("timestampExternal"))
        if kind=="trains" and data:
            print(kind,"timestamp",data[0].get("timestamp"))
    rows = data if isinstance(data,list) else data.get("features",data.get("ac",[]))
    if rows:
        print(kind,"time fields (digits)",[(k,len(str(v))) for k,v in rows[0].get("properties",{}).items() if "time" in k])
    print(kind,"count",len(rows),"fields",list(rows[0])[:12] if rows else [],
          list(rows[0].get("properties",{})) if rows else [],flush=True)


for kind in ("vessels","flights","trains"):
    try:
        payload = api(kind)
        assert payload["rows"] and payload["kind"] == kind
        if kind=="vessels":
            ships=[r["ship"] for r in payload["rows"] if "ship" in r]
            print("Joined vessel particulars",len(ships),"destinations",sum(bool(r.get("destination")) for r in ships),
                  "draught",sum("draught" in r for r in ships),"ETA",sum("eta" in r for r in ships))
        print(kind,"observations",len(payload["rows"]),"age seconds",int(time.time()-payload["rows"][0]["time"]/1000))
    except Exception as exc:
        errors.append(kind)
        try:
            diagnose(kind)
        except Exception as problem:
            print(kind, type(problem).__name__,getattr(problem,"code",""))
for lat,lon in [(40.6,-73.8),(35.5,139.8),(-33.9,151.2)]:
    try:
        area=api(f"flights?lat={lat}&lon={lon}")
        assert area["region"]==dict(lat=lat,lon=lon,range=150) and area["rows"]
        print("Flight region",lat,lon,"positions",len(area["rows"]))
    except Exception:
        errors.append(f"flight region {lat} {lon}")
try:
    check_vault()
except Exception as exc:
    errors.append("vault")
    print("vault check",type(exc).__name__)
with sync_playwright() as p:
    browser=p.chromium.launch()
    for query in ("view=quote&symbol=NASDAQ:MSFT","view=news&symbol=NASDAQ:MSFT","view=news"):
        page=browser.new_page(viewport={"width":850,"height":520})
        page.on("console",lambda msg: print("Browser",msg.text[:140]) if "Content Security Policy" in msg.text else None)
        try:
            page.goto(HOST+"market?"+query,wait_until="domcontentloaded")
            page.wait_for_selector("iframe",timeout=12000)
            frame=page.frame_locator("iframe").first
            expect(frame.locator("body")).to_contain_text(re.compile(".{80,}",re.S),timeout=25000)
            print(query,"rendered",len(frame.locator("body").inner_text()),"characters",flush=True)
            if "quote" in query:
                expect(frame.locator("body")).to_contain_text("Market cap",ignore_case=True,timeout=15000)
        except Exception as exc:
            print(query,type(exc).__name__,str(exc).splitlines()[0][:100],[f.url.split("?")[0][:90] for f in page.frames])
            errors.append(query)
        page.close()
    for view in ("stocks","sectors","crypto","fx","calendar","chart"):
        page=browser.new_page(viewport={"width":1000,"height":660})
        try:
            page.goto(HOST+"board?view="+view,wait_until="domcontentloaded")
            widget=page.frame_locator("iframe").first
            if view in ("chart","sectors"):
                expect(widget.locator("canvas, svg, [class*=heatmap]").first).to_be_attached(timeout=20000)
            else:
                expect(widget.locator("body")).to_contain_text(re.compile(".{65,}",re.S),timeout=20000)
            print("Market board",view,"loaded",flush=True)
        except Exception as exc:
            print("Market board",view,type(exc).__name__,[f.url.split("?")[0][:95] for f in page.frames])
            errors.append(view)
        page.close()
    browser.close()
if errors:
    raise SystemExit("Unavailable: "+", ".join(errors))
