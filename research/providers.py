"""Bounded optional provider requests; never expose credential-bearing URLs."""
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def request_json(url, *, opener=urlopen, sleep=time.sleep, max_attempts=3):
    for attempt in range(max_attempts):
        try:
            with opener(Request(url, headers={'Accept':'application/json'}), timeout=30) as response:
                raw=response.read(4*1024*1024+1)
            if len(raw)>4*1024*1024:return None,'oversized'
            return json.loads(raw),'available'
        except HTTPError as error:
            if error.code in (429,500,502,503,504) and attempt<max_attempts-1:
                sleep(2**attempt);continue
            return None,'access_denied' if error.code in (401,403) else 'rate_limited' if error.code==429 else 'unavailable'
        except (ValueError,OSError,URLError,TimeoutError):
            return None,'unavailable'


def save_json(path, payload):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    temporary=path.with_suffix('.tmp');temporary.write_text(json.dumps(payload,ensure_ascii=True,separators=(',',':')));temporary.replace(path)


def read_snapshot(path, hours=3):
    try:
        path=Path(path)
        if path.stat().st_size>4*1024*1024:raise ValueError()
        data=json.loads(path.read_text());stamp=datetime.fromisoformat(data['retrieved_at_utc'])
        age=(datetime.now(timezone.utc)-stamp).total_seconds()/3600
        if not -.1<=age<=hours:return {'status':'stale'}
        return data
    except (OSError,KeyError,ValueError,TypeError):return {'status':'unconfigured'}
