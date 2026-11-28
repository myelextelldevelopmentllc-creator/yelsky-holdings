"""One-request public agency metadata checks, no payload or credential logging."""
import os, json, urllib.request as u
from urllib.parse import urlencode
from urllib.error import HTTPError
class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
provider=os.environ["PROVIDER"]
key=os.environ.get("AUDIT_KEY","").strip()
if not key:
    print("RESULT: DEFERRED missing credential; zero requests")
    raise SystemExit(0)
if provider=="FRED":
    url="https://api.stlouisfed.org/fred/series?"+urlencode({"series_id":"DGS10","api_key":key,"file_type":"json"})
    def valid(o):
        return isinstance(o.get("seriess"),list) and any(x.get("id")=="DGS10" for x in o["seriess"])
elif provider=="openFDA":
    url="https://api.fda.gov/drug/label.json?"+urlencode({"api_key":key,"limit":1})
    def valid(o):
        return isinstance(o.get("meta"),dict) and isinstance(o.get("results"),list) and len(o["results"])==1
else:
    raise SystemExit(2)
try:
    with u.build_opener(NoRedirect()).open(u.Request(url,headers={"Accept":"application/json","Accept-Encoding":"identity","User-Agent":"Yelsky-bounded-public-audit/1.0"}),timeout=25) as r:
        body=r.read(262145)
        if r.status!=200 or len(body)>262144: raise ValueError("status or cap")
        obj=json.loads(body)
        if not valid(obj): raise ValueError("schema")
        print("RESULT: HTTP 200; bounded public schema passed; no payload retained")
except HTTPError as e:
    print("RESULT: HTTP "+str(e.code)+"; stopped without retry")
    raise SystemExit(1)
except Exception as e:
    print("RESULT: "+type(e).__name__+"; stopped without retry")
    raise SystemExit(1)
