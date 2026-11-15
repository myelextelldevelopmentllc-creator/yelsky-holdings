"""A conservative SEC EDGAR client with disk caching and polite retries."""
from __future__ import annotations

import hashlib
import json
import os
import random
import threading
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

ALLOWED_HOSTS = {"www.sec.gov", "data.sec.gov"}
TICKERS_URL = "https://www.sec.gov/files/company_tickers.json"


def cik10(cik: int | str) -> str:
    value = str(cik).strip()
    if not value.isdigit() or not 1 <= len(value) <= 10 or int(value) == 0:
        raise ValueError("CIK must be 1 to 10 digits and nonzero")
    return value.zfill(10)


class SECClient:
    def __init__(self, contact: str, cache_dir: Path, *, min_interval: float = 0.2,
                 timeout: float = 30, retries: int = 3):
        if not contact or "@" not in contact or "example." in contact.lower():
            raise ValueError("Provide a real contact email with --contact or SEC_CONTACT")
        if min_interval < 0.1:
            raise ValueError("Keep the SEC request interval at or above 0.1 seconds")
        self.contact = contact
        self.cache_dir = Path(cache_dir)
        self.min_interval = min_interval
        self.timeout = timeout
        self.retries = retries
        self._lock = threading.Lock()
        self._last_request = 0.0

    def _cache_path(self, url: str) -> Path:
        return self.cache_dir / (hashlib.sha256(url.encode()).hexdigest() + ".json")

    def get_json(self, url: str, *, max_age_seconds: float = 86400,
                 offline: bool = False) -> tuple[dict, dict]:
        parsed = urlparse(url)
        if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS or parsed.username or parsed.password:
            raise ValueError("Only official HTTPS SEC endpoints are allowed")
        path = self._cache_path(url)
        if path.exists() and (offline or time.time() - path.stat().st_mtime < max_age_seconds):
            raw = path.read_bytes()
            value = json.loads(raw)
            if not isinstance(value, dict):
                raise ValueError(f"Expected JSON object from cached {url}")
            return value, self._metadata(url, raw, path, "cache")
        if offline:
            raise FileNotFoundError(f"No cached SEC response for {url}")
        req = Request(url, headers={"User-Agent": f"EquityResearchLab/0.1 {self.contact}",
                                    "Accept": "application/json", "Accept-Encoding": "identity"})
        for attempt in range(self.retries + 1):
            try:
                with self._lock:
                    delay = self.min_interval - (time.monotonic() - self._last_request)
                    if delay > 0:
                        time.sleep(delay)
                    self._last_request = time.monotonic()
                with urlopen(req, timeout=self.timeout) as response:
                    raw = response.read()
                value = json.loads(raw)
                if not isinstance(value, dict):
                    raise ValueError(f"Expected JSON object from {url}")
                self.cache_dir.mkdir(parents=True, exist_ok=True)
                temporary = path.with_suffix(".tmp")
                temporary.write_bytes(raw)
                os.replace(temporary, path)
                return value, self._metadata(url, raw, path, "network")
            except (HTTPError, URLError, TimeoutError) as error:
                status = getattr(error, "code", None)
                if (status is not None and status not in {429, 500, 502, 503, 504}) or attempt == self.retries:
                    raise RuntimeError(f"SEC request failed for {url}: {error}") from error
                retry_after = getattr(error, "headers", {}).get("Retry-After") if status else None
                try:
                    wait = min(float(retry_after), 60) if retry_after is not None else 0
                except ValueError:
                    wait = 0
                time.sleep(max(wait, min(2 ** attempt + random.random(), 30)))
        raise AssertionError("unreachable")

    def _metadata(self, url: str, raw: bytes, path: Path, origin: str) -> dict:
        from datetime import datetime, timezone
        digest = hashlib.sha256(raw).hexdigest()
        archive = self.cache_dir / "objects" / (digest + ".json")
        archive.parent.mkdir(parents=True, exist_ok=True)
        if not archive.exists():
            temporary = archive.with_suffix(".tmp")
            temporary.write_bytes(raw)
            os.replace(temporary, archive)
        return {"url": url, "sha256": digest,
                "cache_path": str(archive), "origin": origin,
                "retrieved_at": datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat()}

    def tickers(self, *, offline: bool = False):
        return self.get_json(TICKERS_URL, offline=offline)

    def submissions(self, cik: int | str, *, offline: bool = False):
        return self.get_json(f"https://data.sec.gov/submissions/CIK{cik10(cik)}.json", offline=offline)

    def companyfacts(self, cik: int | str, *, offline: bool = False):
        return self.get_json(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik10(cik)}.json", offline=offline)
