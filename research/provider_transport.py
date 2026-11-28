"""Bounded, fail-closed transport for reviewed free GET endpoints.

No policies are enabled by this module. Callers supply a dedicated budget DB and
an explicit policy for each endpoint; existing connectors do not use this yet.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
import csv
import hashlib
import json
from pathlib import Path
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from research.provider_control import ProviderBlocked, reserve_request


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        return None


class TransportFailure(ValueError):
    """Safe diagnostic code without upstream URL, payload or credentials."""


@dataclass(frozen=True)
class RequestReview:
    policy_id: str
    source: str
    version: str
    query_keys: tuple[str, ...] = ()
    max_bytes: int = 65536
    timeout_seconds: float = 5
    max_attempts: int = 1
    body_fields: tuple[str, ...] = ()
    body_id_types: tuple[str, ...] = ()
    max_body_bytes: int = 16_384


def registered_sources(path=None):
    """Load canonical source names; missing or malformed registry fails closed."""
    path = path or Path(__file__).resolve().parents[1] / 'docs/blueprint/DATA_SOURCE_REGISTRY.csv'
    with open(path, newline='', encoding='utf-8') as stream:
        reader = csv.DictReader(stream)
        if not reader.fieldnames or 'Source' not in reader.fieldnames:
            raise ProviderBlocked('invalid_source_registry')
        names = [row['Source'] for row in reader]
    if not names or any(not name or not name.strip() for name in names) or len(names) != len(set(names)):
        raise ProviderBlocked('invalid_source_registry')
    return frozenset(names)


def fetch_json(db, policy, review, *, query=None, json_body=None, method='GET', purpose=None, source_names=None,
               opener=None, clock=None, pause=None):
    """Fetch small JSON over a reviewed GET or POST; return data and provenance.

    source_names defaults to the canonical on-disk registry. Redirects are
    disabled in the default opener. Injected openers are
    for isolated tests and must implement the same no-redirect contract.
    """
    source_names = registered_sources() if source_names is None else source_names
    if (review.policy_id != policy.policy_id or review.source != policy.source
            or not review.version.strip() or policy.source not in source_names):
        raise ProviderBlocked('unreviewed_source')
    if (type(review.max_bytes) is not int or not 0 < review.max_bytes <= 2_000_000
            or not 0 < review.timeout_seconds <= 15
            or type(review.max_attempts) is not int or not 1 <= review.max_attempts <= 3):
        raise ProviderBlocked('invalid_transport_limits')
    method = method.upper() if isinstance(method, str) else ''
    if method not in ('GET', 'POST') or method != policy.method:
        raise ProviderBlocked('method_not_allowed')
    query = {} if query is None else query
    if (not isinstance(query, dict) or any(k not in review.query_keys or
            not isinstance(k, str) or not isinstance(v, str) or
            len(v) > 256 or any(ord(c) < 32 for c in v)
            for k, v in query.items()) or len(query) > 12):
        raise ProviderBlocked('query_not_reviewed')
    if any(not isinstance(k, str) or not k or any(ord(c) < 32 for c in k)
           for k in review.query_keys):
        raise ProviderBlocked('invalid_review')
    body_bytes = None
    body_hash = None
    if method == 'GET':
        if json_body is not None:
            raise ProviderBlocked('body_not_allowed')
    else:
        if query:
            raise ProviderBlocked('query_not_reviewed')
        if (not isinstance(json_body, list) or not json_body
                or len(json_body) > min(policy.max_page_size, 10)
                or type(review.max_body_bytes) is not int
                or not 0 < review.max_body_bytes <= 65_536
                or not review.body_fields or not review.body_id_types):
            raise ProviderBlocked('body_not_reviewed')
        for job in json_body:
            if (not isinstance(job, dict) or not {'idType', 'idValue'} <= set(job)
                    or not set(job) <= set(review.body_fields)
                    or job.get('idType') not in review.body_id_types
                    or any(not isinstance(value, str) or not value or len(value) > 256
                           or any(ord(char) < 32 for char in value)
                           for value in job.values())):
                raise ProviderBlocked('body_not_reviewed')
            if job['idType'] == 'TICKER' and (('exchCode' in job) == ('micCode' in job)):
                raise ProviderBlocked('body_not_reviewed')
            if job['idType'] != 'TICKER' and ({'exchCode', 'micCode'} & set(job)):
                raise ProviderBlocked('body_not_reviewed')
        body_bytes = json.dumps(json_body, sort_keys=True, separators=(',', ':')).encode('utf-8')
        if len(body_bytes) > review.max_body_bytes:
            raise ProviderBlocked('body_too_large')
        body_hash = hashlib.sha256(body_bytes).hexdigest()
    url = policy.url + ('?' + urlencode(sorted(query.items())) if query else '')
    opener = opener or build_opener(_NoRedirect()).open
    clock = clock or (lambda: datetime.now(timezone.utc))
    pause = pause or time.sleep
    for attempt in range(review.max_attempts):
        observed = clock()
        reserve_request(db, policy, url=policy.url, purpose=purpose or policy.purpose,
                        method=method, request_hash=body_hash, now=observed)
        try:
            headers = {'Accept': 'application/json'}
            if body_bytes is not None:
                headers['Content-Type'] = 'application/json'
            with opener(Request(url, data=body_bytes, headers=headers, method=method),
                        timeout=review.timeout_seconds) as response:
                status = response.getcode()
                if status != 200:
                    raise TransportFailure('http_status')
                body = response.read(review.max_bytes + 1)
                if len(body) > review.max_bytes:
                    raise TransportFailure('response_too_large')
                if response.headers.get('Content-Type', '').split(';')[0].strip().lower() != 'application/json':
                    raise TransportFailure('content_type')
                data = json.loads(body.decode('utf-8'))
                return {'data': data, 'source': policy.source, 'policy_id': policy.policy_id,
                        'review_version': review.version, 'retrieved_at': observed.isoformat(),
                        'bytes': len(body)}
        except HTTPError as error:
            reason = 'rate_limited' if error.code == 429 else (
                'payload_too_large' if error.code == 413 else 'http_status')
            raise TransportFailure(reason) from None
        except (URLError, TimeoutError, OSError, UnicodeError,
                json.JSONDecodeError, TransportFailure) as error:
            reason = error.args[0] if isinstance(error, TransportFailure) else 'request_failed'
            if attempt + 1 == review.max_attempts or reason != 'request_failed':
                raise TransportFailure(reason) from None
            pause(min(2 ** attempt, 2))
    raise AssertionError('unreachable')
