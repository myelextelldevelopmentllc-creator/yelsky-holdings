"""Report only routing and deployment state for the research Worker."""
import json
import os
import re
from urllib.error import HTTPError
from urllib.request import Request, build_opener

from site_health import NoRedirect

WORKER = "yelsky-holdings-research"


def main():
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
    token = os.environ.get("CLOUDFLARE_API_TOKEN")
    if not token or not re.fullmatch("[a-fA-F0-9]{32}", account):
        raise SystemExit("Cloudflare deployment credentials unavailable")
    root = f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/"
    opener = build_opener(NoRedirect())
    for path in ("subdomain", f"scripts/{WORKER}/subdomain", f"scripts/{WORKER}/deployments"):
        try:
            with opener.open(Request(root + path, headers={"Authorization": "Bearer " + token}), timeout=20) as response:
                result = json.load(response)["result"]
        except HTTPError as error:
            print(path, "HTTP", error.code)
            continue
        except (OSError, KeyError, ValueError):
            print(path, "unverified")
            continue
        if path == "subdomain":
            print("Account matches configured hostname:", result.get("subdomain") == "myel-extelldevelopmentllc")
        elif path.endswith("/subdomain"):
            print("workers.dev enabled:", result.get("enabled") is True,
                  "previews enabled:", result.get("previews_enabled") is True)
        else:
            print("Deployment present:", bool(result.get("deployments")))


if __name__ == "__main__":
    main()
