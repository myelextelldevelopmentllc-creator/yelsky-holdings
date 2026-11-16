"""Cache official archives only while their upstream version metadata is unchanged."""
from __future__ import annotations
import hashlib
import json
import os
from datetime import datetime, timezone
from urllib.request import Request, urlopen

URLS = (
    'https://www.sec.gov/Archives/edgar/daily-index/bulkdata/submissions.zip',
    'https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip',
)


def archive_cache_key(contact: str, opener=urlopen, now=None) -> str:
    if not contact or '@' not in contact:
        raise ValueError('SEC_CONTACT must contain a real contact email')
    metadata = []
    try:
        for url in URLS:
            request = Request(url, method='HEAD', headers={'User-Agent': contact})
            with opener(request, timeout=20) as response:
                etag = response.headers.get('ETag')
                modified = response.headers.get('Last-Modified')
                if not etag and not modified:
                    raise ValueError('Archive has no version metadata')
                metadata.append((url, etag, modified, response.headers.get('Content-Length')))
    except (OSError, ValueError):
        # An hourly fallback avoids reusing yesterday's archives if HEAD is denied.
        now = now or datetime.now(timezone.utc)
        return 'hour-' + now.strftime('%Y%m%d%H')
    return hashlib.sha256(json.dumps(metadata, sort_keys=True).encode()).hexdigest()


if __name__ == '__main__':
    key = archive_cache_key(os.getenv('SEC_CONTACT', ''))
    output = os.getenv('GITHUB_OUTPUT')
    if output:
        with open(output, 'a', encoding='utf-8') as file:
            file.write(f'key={key}\n')
    else:
        print(key)
