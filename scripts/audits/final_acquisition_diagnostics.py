"""Bounded, no-secret diagnostic; no response payload retained."""
import os,sys,json,urllib.request,urllib.error,urllib.parse
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def main():
    name=sys.argv[1]; key=os.environ.get("PROBE_KEY","")
    h={"Accept":"application/json","Content-Type":"application/json","User-Agent":"Yelsky-acquisition-audit/1.0"}
    params={}; html=False
    if name=="cg":
        url="https://api.coingecko.com/api/v3/ping"; h["x-cg-demo-api-key"]=key
        check=lambda d:isinstance(d,dict) and isinstance(d.get("gecko_says"),str)
    elif name=="tiingo":
        url="https://api.tiingo.com/api/test/"; h["Authorization"]="Token "+key
        check=lambda d:isinstance(d,dict) and d.get("message")=="You successfully sent a request"
    elif name=="fec":
        url="https://api.open.fec.gov/v1/elections/"; params={"api_key":key,"cycle":2024,"office":"president","per_page":1}
        check=lambda d:isinstance(d,dict) and isinstance(d.get("results"),list) and isinstance(d.get("pagination"),dict)
    elif name=="nass":
        url="https://data.nass.usda.gov/datasets/"; html=True
        check=lambda d:b"Quick Stats" in d and b".gz" in d
    elif name=="ers":
        url="https://api.ers.usda.gov/data/arms/year"; params={"api_key":key}
        check=lambda d:isinstance(d,dict) and isinstance(d.get("data"),list) and bool(d["data"]) and all(isinstance(x,dict) and any(k in x for k in ("year","id","name")) for x in d["data"])
    else: raise ValueError("unknown probe")
    if name!="nass" and not key: print("RESULT",name,"MISSING_KEY"); return
    if params: url+="?"+urllib.parse.urlencode(params)
    try:
        req=urllib.request.Request(url,headers=h)
        with urllib.request.build_opener(NoRedirect()).open(req,timeout=18) as response:
            raw=response.read(524289)
            if len(raw)>524288: print("RESULT",name,"SIZE_LIMIT");return
            print("STATUS",name,response.status)
            if html: d=raw
            else:
                try:d=json.loads(raw)
                except (ValueError,UnicodeError): print("RESULT",name,"NON_JSON");return
                # Only hardcoded allowlisted schema labels, never arbitrary keys or values.
                if isinstance(d,dict):
                    print("SHAPE",name,"object",",".join(k for k in ("data","results","pagination","message","error","errors","status","info","gecko_says","year") if k in d))
                    if isinstance(d.get("data"),list) and d["data"] and isinstance(d["data"][0],dict):
                        print("DATA_FIELDS",name,",".join(k for k in ("year","id","name","value","label") if k in d["data"][0]))
                elif isinstance(d,list): print("SHAPE",name,"array")
                else: print("SHAPE",name,"scalar")
            print("RESULT",name,"SCHEMA_PASS" if check(d) else "SCHEMA_MISMATCH")
    except urllib.error.HTTPError as e: print("RESULT",name,"HTTP_"+str(e.code))
    except Exception as e: print("RESULT",name,type(e).__name__)
if __name__=="__main__":main()
