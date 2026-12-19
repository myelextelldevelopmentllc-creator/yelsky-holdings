"""Check public web reachability without cookies, redirects or response body logging."""
import re
from urllib.request import Request, build_opener
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit

from site_health import NoRedirect

SITE = "https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev"


def check(site=SITE):
    opener = build_opener(NoRedirect())
    for path in ("/", "/refresh.json"):
        try:
            response = opener.open(Request(site + path, headers={"User-Agent": "YELSKY-Site-Health/1.0 (+https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings)", "Cache-Control": "no-cache"}), timeout=20)
        except HTTPError as error:
            response = error
        except (URLError, OSError):
            print(path, "unreachable")
            continue
        with response:
            headers = response.headers
            location = urlsplit(headers.get("Location", ""))
            body = response.read(65536).lower()
            access = (location.hostname or "").endswith(".cloudflareaccess.com") or b"cloudflare access" in body
            error_code = re.search(rb"error code: (1[0-9]{3})", body)
            print(path, "edge_error", error_code[1].decode() if error_code else "none", "HTTP", response.getcode(), "type", headers.get_content_type(),
                  "cloudflare", bool(headers.get("CF-Ray")), "access", access,
                  "challenge", headers.get("cf-mitigated") == "challenge",
                  "yelsky", b"yelsky" in body, "graphite", b"imperial graphite" in body)


if __name__ == "__main__":
    check()
