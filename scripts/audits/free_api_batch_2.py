"""Bounded free-tier acquisition probes. No downloads, jobs, raw output or retries."""
import json
import os
import time
import urllib.request as u
from urllib.parse import urlencode
from urllib.error import HTTPError

provider = os.environ.get("PROVIDER", "")
key = os.environ.get("API_CREDENTIAL", "").strip()
second = os.environ.get("API_SECONDARY", "").strip()
if not key or (provider in ("CDSE", "USGS") and not second):
    print("RESULT: missing credential; no network requests")
    raise SystemExit(1)

class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

opener = u.build_opener(NoRedirect())
calls = 0
def fetch(label, url, params=None, headers=None, body=None, form=None, empty_ok=False):
    global calls
    if calls >= 5:
        raise ValueError("call budget")
    if calls:
        time.sleep(2)
    calls += 1
    if params:
        url += "?" + urlencode(params)
    h = {"Accept": "application/json", "Accept-Encoding": "identity"}
    h.update(headers or {})
    data = None
    if body is not None:
        h["Content-Type"] = "application/json"
        data = json.dumps(body).encode()
    if form is not None:
        h["Content-Type"] = "application/x-www-form-urlencoded"
        data = urlencode(form).encode()
    try:
        with opener.open(u.Request(url, data=data, headers=h), timeout=25) as response:
            status = response.status
            raw = response.read(2097153)
            if len(raw)>2097152:
                raise ValueError("response cap")
        print(label + ": HTTP " + str(status))
        if empty_ok and not raw:
            return {}
        return json.loads(raw)
    except HTTPError as e:
        print(label + ": HTTP " + str(e.code) + "; stopped")
        raise SystemExit(1)

def check(ok, label):
    if not ok:
        print(label + ": shape or access unverified")
        raise SystemExit(1)
    print(label + ": validated")

def m2m(label, route, body, headers=None):
    obj=fetch(label, "https://m2m.cr.usgs.gov/api/api/json/stable/"+route, headers=headers, body=body)
    check(isinstance(obj,dict) and obj.get("errorCode") is None and "data" in obj,label+" response envelope")
    return obj["data"]

def rows(obj, label, field, limit):
    data=obj.get("data") if isinstance(obj,dict) else None
    check(isinstance(data,list) and 0<len(data)<=limit and all(isinstance(x,dict) and field in x for x in data),label)

try:
    if provider == "CDSE":
        obj=fetch("OAuth client credentials", "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token", form={"grant_type":"client_credentials","client_id":key,"client_secret":second})
        token=obj.get("access_token")
        check(isinstance(token,str) and bool(token),"OAuth token issued")
        h={"Authorization":"Bearer "+token}
        root="https://sh.dataspace.copernicus.eu/catalog/v1/"
        obj=fetch("Sentinel-2 L1C collection",root+"collections/sentinel-2-l1c",headers=h)
        check(obj.get("id")=="sentinel-2-l1c","collection metadata")
        obj=fetch("Sentinel-1 search",root+"search",headers={**h,"Accept":"application/geo+json"},body={"bbox":[13,45,14,46],"datetime":"2019-12-10T00:00:00Z/2019-12-11T00:00:00Z","collections":["sentinel-1-grd"],"limit":5})
        features=obj.get("features",[])
        check(isinstance(features,list) and 0<len(features)<=5 and all(x.get("id") and x.get("properties") for x in features),"bounded radar scene metadata")
    elif provider == "CDS":
        root="https://cds.climate.copernicus.eu/api/"
        h={"PRIVATE-TOKEN":key}
        obj=fetch("personal token verification",root+"profiles/v1/account/verification/pat",headers=h,body={},empty_ok=True)
        check(isinstance(obj,dict) and obj.get("valid") is not False and obj.get("verified") is not False,"profile verification response")
        obj=fetch("ERA5 dataset metadata",root+"catalogue/v1/collections/reanalysis-era5-single-levels",headers=h)
        check(obj.get("id")=="reanalysis-era5-single-levels","ERA5 collection metadata")
    elif provider == "USGS":
        session=m2m("application token login","login-token",{"username":key,"token":second})
        check(isinstance(session,str) and bool(session),"session key issued")
        h={"X-Auth-Token":session}
        try:
            obj=m2m("Landsat dataset discovery","dataset-search",{"datasetName":"landsat_ot_c2_l2"},h)
            check(isinstance(obj,list) and any(x.get("datasetAlias")=="landsat_ot_c2_l2" or x.get("datasetName")=="landsat_ot_c2_l2" for x in obj),"Landsat collection discovered")
            obj=m2m("Landsat scene search","scene-search",{"datasetName":"landsat_ot_c2_l2","maxResults":3,"startingNumber":1,"sceneFilter":{"spatialFilter":{"filterType":"mbr","lowerLeft":{"latitude":45,"longitude":13},"upperRight":{"latitude":46,"longitude":14}},"acquisitionFilter":{"start":"2024-06-01","end":"2024-06-30"}}},h)
            results=obj.get("results",[])
            check(isinstance(results,list) and 0<len(results)<=3 and all(x.get("entityId") for x in results),"bounded Landsat scene metadata")
        finally:
            m2m("session logout","logout",{},h)
    elif provider == "Ember":
        root="https://api.ember-energy.org/v1/"
        for route,field,period,extra in [
            ("electricity-generation/yearly","generation_twh","2023",{"series":"Solar"}),
            ("electricity-demand/monthly","demand_twh","2023-06",{}),
            ("carbon-intensity/yearly","emissions_intensity_gco2_per_kwh","2023",{}),
            ("power-sector-emissions/monthly","emissions_mtco2","2023-06",{"series":"Fossil"})]:
            params={"api_key":key,"entity_code":"BRA","start_date":period,"end_date":period}
            params.update(extra)
            obj=fetch(route,root+route,params)
            rows(obj,route,field,12)
    elif provider == "USPTO":
        obj=fetch("published patent application","https://api.uspto.gov/api/v1/patent/applications/14412875",headers={"X-API-KEY":key})
        check(isinstance(obj,dict) and isinstance(obj.get("patentFileWrapperDataBag"),list) and bool(obj["patentFileWrapperDataBag"]),"public application metadata")
    else:
        raise ValueError("unknown provider")
    print("RESULT: bounded sample passed; calls="+str(calls)+"; no data persisted")
except SystemExit:
    raise
except Exception as e:
    print("RESULT: "+type(e).__name__+"; stopped without retry")
    raise SystemExit(1)
