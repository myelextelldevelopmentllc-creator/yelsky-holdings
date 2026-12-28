"""Check public snapshot freshness without redirects or authentication bypass.

Private Access-protected sites must use a separately approved authenticated
monitor. A denial is never evidence of freshness. No credentials are accepted.
"""
import json
import math
import re
import os
import sys
from datetime import date, datetime, timezone, timedelta
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

MAX_MANIFEST = 1024 * 1024


def _validate_issuer_receipts(data, generated):
    """Check provenance independently of the age of the rendered HTML."""
    for key in ("snapshot_id", "ticker_map_sha256", "submissions_zip_sha256",
                "companyfacts_zip_sha256", "source_commit", "build_commit"):
        length = 40 if key.endswith("_commit") else 64
        value = data.get(key)
        if not isinstance(value, str) or not re.fullmatch(r"[0-9a-f]{%d}" % length, value):
            raise ValueError("Invalid SEC input or revision identity")
    try:
        cutoff = date.fromisoformat(data["as_of"])
        retrieved = datetime.fromisoformat(data["retrieved_at"])
        latest = data["latest"]
        days = [date.fromisoformat(latest[k]) for k in ("filings", "financial_facts")]
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError("Missing SEC source dates") from exc
    if (cutoff.isoformat() != data["as_of"] or retrieved.utcoffset() is None
            or retrieved.astimezone(timezone.utc).date() != cutoff or retrieved > generated
            or generated.astimezone(timezone.utc).date() != cutoff
            or any(not 1 <= (cutoff - day).days <= 5 for day in days)):
        raise ValueError("Invalid SEC receipt chronology")
    symbols, counts = data.get("symbols"), data.get("screened_counts")
    if (type(symbols) is not int or not 3000 <= data["sec_issuers"] <= symbols
            or not isinstance(counts, dict) or counts.keys() != data["screen_runs"].keys()
            or any(type(n) is not int or not 0 <= n <= symbols for n in counts.values())
            or min(counts.get("growth", 0), counts.get("quality", 0)) < 100
            or counts.get("value") != 0 or data.get("market_prices", False) is not None
            or data.get("news_status") != "unavailable"):
        raise ValueError("Invalid SEC-only publication coverage")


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
        raise ValueError(f"Published snapshot is stale: generated {stamp.isoformat()}, age {age}")
    if age <= timedelta(minutes=-5):
        raise ValueError(f"Published snapshot is future dated: generated {stamp.isoformat()}")
    snapshot = data.get("snapshot_id")
    runs = data.get("screen_runs")
    key = "sec_issuers" if data.get("release_policy") == "sec_issuers_v1" else "candidate_common"
    count = data.get(key)
    if (not isinstance(snapshot, str) or not snapshot.strip()
            or not isinstance(runs, dict) or not runs
            or any(not isinstance(k, str) or not k.strip() or not isinstance(v, str)
                   or not v.strip() for k, v in runs.items())
            or type(count) is not int or count < 1):
        raise ValueError("Published snapshot is incomplete")
    if key == "sec_issuers":
        _validate_issuer_receipts(data, stamp)
    return {"status": "healthy", "generated_at_utc": stamp.isoformat(),
            key: count}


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
    except HTTPError as error:
        reason = f"HTTP {error.code} requesting refresh.json (not verified)"
    except (URLError, OSError):
        reason = "Cannot reach published site (not verified)"
    except (KeyError, TypeError, ValueError, OverflowError, RecursionError):
        # Do not echo URLs, response bodies, credentials or untrusted values.
        reason = "Invalid or stale published manifest (not verified)"
    print(f"Published research health check failed: {reason}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
