"""Refresh the two fixed agency queries from the Graphite service."""
import json
import os
from pathlib import Path
import re
import secrets
import time
from urllib.error import HTTPError
from urllib.request import Request, build_opener
from scripts.source_refresh import NoRedirect, sample

URL="https://yelsky-agencies.myel-extelldevelopmentllc.workers.dev/refresh"


def run():
    client=build_opener(NoRedirect())
    client.addheaders=[("User-Agent","YELSKY-Site-Health/1.0")]
    account=os.environ["ACCOUNT"]
    if not re.fullmatch("[a-fA-F0-9]{32}",account):
        raise ValueError("Account unavailable")
    endpoint=f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/yelsky-agencies/secrets"
    def configure(value):
        body=json.dumps({"name":"AGENCY_JOB","type":"secret_text","text":json.dumps(value)}).encode()
        req=Request(endpoint,data=body,method="PUT",headers={"Content-Type":"application/json",
                    "Authorization":"Bearer "+os.environ["CF_TOKEN"]})
        with client.open(req,timeout=25) as response:
            if not json.load(response)["success"]:
                raise ValueError("Unable to update agency job")
    token=secrets.token_hex(32)
    try:
        configure({"token":token,"expires":int(time.time()+180)*1000,
                   "eia":os.getenv("EIA_API_KEY","").strip(),"wto":os.getenv("WTO_API_KEY","").strip()})
        req=Request(URL,method="POST",data=b"",headers={"Authorization":"Bearer "+token})
        for pause in (6,10,20):
            time.sleep(pause)
            try:
                with client.open(req,timeout=45) as response:
                    report=json.loads(response.read(2048))
                    print("Kystverket",response.headers.get("X-Kystverket"))
                break
            except HTTPError as exc:
                if exc.code!=403:
                    raise
                print("Authorization pending" if exc.headers.get("X-Agency-Service")=="denied" else "Service gateway denied",flush=True)
        else:
            raise ValueError("Job authorization did not propagate")
    finally:
        configure({})
    clean={}
    for name in ("EIA","WTO"):
        status=report[name]["status"]
        if not re.fullmatch(r"[345]\d\d|network|sample|series|schema|absent|check",status):
            raise ValueError("Unknown status")
        clean[name]={"status":status}
        if name=="EIA" and status=="series":
            clean[name]["power"]=sample(report[name]["power"])
        print("Agency",name,status)
    Path("agency-result.json").write_text(json.dumps(clean))
    try:
        with client.open(Request(URL,method="POST",data=b""),timeout=12):
            raise ValueError("Unexpected anonymous access")
    except HTTPError as exc:
        if exc.code!=403 or exc.headers.get("X-Agency-Service")!="denied":
            raise
    print("Anonymous agency request denied")


if __name__=="__main__":
    run()
