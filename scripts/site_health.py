"""Check public snapshot freshness without redirects or authentication bypass.

Private Access-protected sites must use a separately approved authenticated
monitor. A denial is never evidence of freshness. No credentials are accepted.
"""
import json
import math
import os
import sys
from datetime import datetime, timezone, timedelta
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

MAX_MANIFEST = 1024 * 1024


class StaleSnapshot(ValueError):
    """The manifest has a valid timestamp older than the configured limit."""


def validate_manifest(data, now=None, max_hours=3):
    now = now or datetime.now(timezone.utc)
    if (not isinstance(now, datetime) or now.utcoffset() is None
            or type(max_hours) not in (int, float) or not math.isfinite(max_hours)
            or max_hours <= 0):
        raise ValueError("Invalid health-check clock or freshness limit")
    if not isinstance(data, dict) or not isinstance(data.get("generated_at_utc"), str):
        raise ValueError("Published snapshot timestamp is missing")
    stamp = datetime.fromisoformat(data["generated_at_utc"])
    if stamp.utcoffset() is None:
        raise ValueError("Published snapshot timestamp has no timezone")
    age = now - stamp
    if age >= timedelta(hours=max_hours):
        raise StaleSnapshot(f"Published snapshot is stale: generated {stamp.astimezone(timezone.utc).isoformat()}")
    if age <= timedelta(minutes=-5):
        raise ValueError(f"Published snapshot is future dated: generated {stamp.isoformat()}")
    snapshot = data.get("snapshot_id")
    runs = data.get("screen_runs")
    count = data.get("candidate_common")
    if (not isinstance(snapshot, str) or not snapshot.strip()
            or not isinstance(runs, dict) or not runs
            or any(not isinstance(k, str) or not k.strip() or not isinstance(v, str)
                   or not v.strip() for k, v in runs.items())
            or type(count) is not int or count < 1):
        raise ValueError("Published snapshot is incomplete")
    return {"status": "healthy", "generated_at_utc": stamp.isoformat(),
            "candidate_common": count}


def manifest_url(site):
    if (not isinstance(site, str) or not site or any(ord(c) <= 32 or ord(c) == 127 for c in site)
            or chr(92) in site):
        raise ValueError("Configure a credential-free HTTPS site URL")
    parts = urlsplit(site)
    if (parts.scheme != "https" or not parts.hostname or parts.username is not None
            or parts.password is not None or parts.port not in (None, 443)
            or parts.query or parts.fragment or "?" in site or "#" in site):
        raise ValueError("Configure a credential-free HTTPS site URL")
    return urlunsplit((parts.scheme, parts.netloc, parts.path.rstrip("/") + "/refresh.json", "", ""))


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # urllib will raise HTTPError instead of following a login/other redirect.
        return None


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate manifest field")
        result[key] = value
    return result


def reject_constant(value):
    raise ValueError("Nonfinite manifest number")


def fetch_manifest(site, *, opener=None):
    url = manifest_url(site)
    opener = opener if opener is not None else build_opener(NoRedirect())
    with opener.open(Request(url, headers={"User-Agent": "YELSKY-Site-Health/1.0 (+https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings)", "Cache-Control": "no-cache",
                                          "Accept": "application/json"}), timeout=30) as response:
        if (response.getcode() != 200 or response.geturl() != url
                or response.headers.get_content_type() != "application/json"):
            raise ValueError("Unexpected manifest response")
        raw = response.read(MAX_MANIFEST + 1)
    if len(raw) > MAX_MANIFEST:
        raise ValueError("Oversized manifest")
    return json.loads(raw, object_pairs_hook=unique_object, parse_constant=reject_constant)


def main():
    try:
        result = validate_manifest(fetch_manifest(os.environ["RESEARCH_SITE_URL"]))
        print(json.dumps(result))
        return 0
    except StaleSnapshot as error:
        reason = f"{error} (not verified)"
    except HTTPError as error:
        reason = f"HTTP {error.code} requesting refresh.json (not verified)"
    except (URLError, OSError):
        reason = "Cannot reach published site (not verified)"
    except (KeyError, TypeError, ValueError, OverflowError, RecursionError):
        # Do not echo URLs, response bodies, credentials or untrusted values.
        reason = "Invalid published manifest (not verified)"
    print(f"Published research health check failed: {reason}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
