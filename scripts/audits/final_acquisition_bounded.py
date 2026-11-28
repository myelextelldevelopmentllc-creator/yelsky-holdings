"""Bounded acquisition audit; no payload, token, URL or exception text logged."""
import os, sys, json, urllib.request, urllib.error, urllib.parse
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
opener=urllib.request.build_opener(NoRedirect())
def main():
    name=sys.argv[1]
    key=os.environ.get("PROBE_KEY","")
    headers={"Accept":"application/json","User-Agent":"Yelsky-acquisition-audit/1.0"}
    params={}
    mode="json"
    if name=="cmc":
        url="https://pro-api.coinmarketcap.com/v1/key/info"; headers["X-CMC_PRO_API_KEY"]=key
        check=lambda d: isinstance(d.get("data"),dict) and d.get("status",{}).get("error_code")==0
    elif name=="cg":
        url="https://api.coingecko.com/api/v3/ping"; headers["x-cg-demo-api-key"]=key
        check=lambda d: isinstance(d.get("gecko_says"),str)
    elif name=="tiingo":
        url="https://api.tiingo.com/api/test/"; headers["Authorization"]="Token "+key
        check=lambda d: d.get("message")=="You successfully sent a request"
    elif name=="sam":
        url="https://api.sam.gov/opportunities/v2/search"; params={"api_key":key,"limit":1,"postedFrom":"11/01/2026","postedTo":"11/02/2026"}
        check=lambda d: isinstance(d.get("totalRecords"),int) and isinstance(d.get("opportunitiesData"),list)
    elif name=="fec":
        url="https://api.open.fec.gov/v1/elections/"; params={"api_key":key,"per_page":1,"cycle":2024,"office":"P"}
        check=lambda d: isinstance(d.get("results"),list) and isinstance(d.get("pagination"),dict)
    elif name=="spending":
        url="https://api.usaspending.gov/api/v2/references/award_types/"
        check=lambda d: isinstance(d,dict) and bool(d)
    elif name=="trials":
        url="https://clinicaltrials.gov/api/v2/studies"; params={"pageSize":1,"fields":"NCTId,BriefTitle,OverallStatus"}
        check=lambda d: isinstance(d.get("studies"),list) and len(d["studies"])==1 and "protocolSection" in d["studies"][0]
    elif name=="fema":
        url="https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries"; params={"$top":1,"$select":"disasterNumber,state,declarationType"}
        check=lambda d: isinstance(d.get("DisasterDeclarationsSummaries"),list) and len(d["DisasterDeclarationsSummaries"])<=1
    elif name=="epa":
        url="https://echo.epa.gov/tools/web-services"; mode="html"
        check=lambda d: b"Web Services" in d and b"ECHO" in d
    elif name=="nass":
        url="https://www.nass.usda.gov/datasets/"; mode="html"
        check=lambda d: b"Quick Stats" in d and b".gz" in d
    elif name=="ers":
        url="https://api.ers.usda.gov/data/arms/year"; params={"api_key":key}
        check=lambda d: isinstance(d,(dict,list)) and bool(d) and "error" not in d and "errors" not in d
    else: raise ValueError("unknown")
    if name in {"cmc","cg","tiingo","sam","fec","ers"} and not key:
        print("RESULT "+name+" MISSING_KEY"); return 1
    if params: url+="?"+urllib.parse.urlencode(params)
    try:
        with opener.open(urllib.request.Request(url,headers=headers),timeout=18) as response:
            raw=response.read(524289)
            if len(raw)>524288: print("RESULT "+name+" SIZE_LIMIT"); return 1
            data=json.loads(raw) if mode=="json" else raw
            if not check(data): print("RESULT "+name+" SCHEMA_MISMATCH"); return 1
            print("RESULT "+name+" HTTP_200_SCHEMA_PASS")
            if name=="cmc":
                plan=data["data"].get("plan",{})
                limit=plan.get("credit_limit_monthly")
                print("PLAN cmc "+("BASIC_LIMIT_SHAPE" if limit==15000 else "UNCONFIRMED"))
            return 0
    except urllib.error.HTTPError as e:
        print("RESULT "+name+" HTTP_"+str(e.code))
        return 1
    except Exception as e:
        print("RESULT "+name+" "+type(e).__name__)
        return 1
if __name__=="__main__": raise SystemExit(main())
