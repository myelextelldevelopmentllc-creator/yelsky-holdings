"""Manage one authorized owner browser, with no raw device key in workflow inputs."""
import hashlib
import json
import os
import re
import secrets
import time
from urllib.error import HTTPError
from urllib.request import Request, build_opener, HTTPRedirectHandler


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


client = build_opener(NoRedirect())
account = os.environ["ACCOUNT"]
assert re.fullmatch("[a-fA-F0-9]{32}",account)
endpoint = f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/yelsky-quotes/secrets"
origin = "https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev"


def configure(name, value):
    headers = {"Authorization":"Bearer "+os.environ["CF_TOKEN"], "Content-Type":"application/json"}
    body = json.dumps({"name":name,"type":"secret_text","text":value}).encode()
    with client.open(Request(endpoint, data=body, headers=headers, method="PUT"), timeout=20) as res:
        assert json.load(res)["success"]


def check(device):
    headers = {"Origin":origin,"Authorization":"Bearer "+device, "User-Agent":"YELSKY-Site-Health/1.0"}
    url = "https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/quote/MSFT"
    try:
        with client.open(Request(url,headers=headers),timeout=18) as res:
            data = json.load(res)
            assert set(data)=={"price","symbol","checked","observed"}
            assert data["price"]>0 and data["symbol"]=="MSFT" and data["observed"]<=data["checked"]+5000
            assert "no-store" in res.headers["Cache-Control"]
            return res.status
    except HTTPError as exc:
        return exc.code


def wait(device, expected):
    for delay in (4,8,15,25):
        time.sleep(delay)
        status=check(device)
        print("Private quote check HTTP",status,flush=True)
        if status==expected:
            return
    raise SystemExit("Expected response unavailable")


mode=os.environ["MODE"]
if mode=="approve":
    fingerprint=os.environ["DEVICE"].strip()
    assert re.fullmatch("[a-f0-9]{64}",fingerprint)
    configure("OWNER_APPROVAL",fingerprint+"/"+str(int(time.time()+30*86400)*1000))
    print("Replaced the approved device for 30 days")
elif mode=="revoke":
    configure("OWNER_APPROVAL","revoked")
    print("Device access revoked")
elif mode=="register":
    register=os.environ["REGISTER"].strip()
    assert register
    configure("COMPANIES_HOUSE_API_KEY",register)
    req=Request("https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/uk-register",
                data=b'{"action":"search","value":"Tesco"}',
                headers={"Origin":origin,"Content-Type":"application/json","User-Agent":"YELSKY-Site-Health/1.0"})
    for delay in (5,10,20):
        time.sleep(delay)
        try:
            with client.open(req,timeout=15):
                raise SystemExit("Unexpected anonymous access")
        except HTTPError as exc:
            if exc.code==401:
                print("Companies House anonymous request denied")
                break
    else:
        raise SystemExit("Register authorization check unavailable")
elif mode=="deploy":
    provider=os.environ["PROVIDER"]
    assert provider
    configure("QUOTE_PROVIDER",provider)
    identifiers = os.environ.get("IDENTIFIERS")
    if identifiers:
        configure("OPENFIGI_API_KEY",identifiers)
    with client.open(Request(endpoint,headers={"Authorization":"Bearer "+os.environ["CF_TOKEN"]}),timeout=20) as res:
        first="OWNER_APPROVAL" not in [entry["name"] for entry in json.load(res)["result"]]
    if first:
        device=secrets.token_hex(32)
        code=hashlib.sha256(("yelsky-market-v1/"+device).encode()).hexdigest()
        try:
            configure("OWNER_APPROVAL",code+"/"+str(int(time.time()+180)*1000))
            wait(device,200)
            assert check(code)==403
        finally:
            configure("OWNER_APPROVAL","revoked")
        wait(device,403)
    else:
        wait(secrets.token_hex(32),403)
    print("Private deployment checked. No customer values recorded.")
