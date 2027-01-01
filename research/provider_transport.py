"""Bounded, fail-closed transport for reviewed free GET endpoints.

No policies are enabled by this module. Callers supply a dedicated budget DB and
an explicit policy for each endpoint; existing connectors do not use this yet.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import csv
import hashlib
import json
import math
from pathlib import Path
import time
import sqlite3
from uuid import uuid4
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from research.provider_control import ProviderBlocked, _utc, defer_requests, finish_shared_request, reserve_request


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


def _retry_deadline(headers, observed):
    """Honor delta seconds or HTTP date. Use one minute if no usable hint."""
    now = observed.astimezone(timezone.utc)
    value = (headers or {}).get('Retry-After', '')
    value = value.strip() if isinstance(value, str) else ''
    if value.isascii() and value.isdigit():
        digits = value.lstrip('0') or '0'
        try:
            if len(digits) <= 12:
                return now + timedelta(seconds=int(digits))
        except OverflowError:
            pass
        # Do not shorten an explicit hold beyond the datetime range.
        return datetime.max.replace(tzinfo=timezone.utc)
    try:
        deadline = parsedate_to_datetime(value)
        if deadline.tzinfo is not None and deadline > now:
            return deadline
    except (OverflowError, TypeError, ValueError):
        pass
    return now + timedelta(minutes=1)


def _record_headers(db, policy, shared, request_id, status, headers, clock, started):
    # HTTPMessage.items() preserves duplicate fields. Never shorten the
    # longest explicit hold. RateLimit-Reset is a delay in seconds here.
    fields = [(k.lower(), v) for k, v in (headers or {}).items() if isinstance(k, str)]
    exhausted = any(k == 'ratelimit-remaining' and str(v).strip() == '0' for k, v in fields)
    busy = status == 503 and any(k == 'retry-after' for k, v in fields)
    deadline = None
    if status == 429 or busy or exhausted:
        try:
            observed = _utc(clock())
        except (OSError, OverflowError, ValueError):
            raise ProviderBlocked('response_clock_unavailable') from None
        if observed < _utc(started):
            raise ProviderBlocked('clock_regression')
        hints = [v for k, v in fields if k in ('retry-after', 'ratelimit-reset')]
        deadline = max(_retry_deadline({'Retry-After': v}, observed) for v in hints or [''])
    # The client store may have closed since dispatch. Always record the
    # response at the authority first, independent of local availability.
    if shared is not None:
        finish_shared_request(shared, request_id, deadline)
    if deadline is not None:
        try:
            defer_requests(db, policy.policy_id, deadline)
        except sqlite3.Error:
            raise ProviderBlocked('local_budget_unavailable') from None


def _unique_fields(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise TransportFailure('invalid_json')
    return result


def _finite_number(text):
    value = float(text)
    if not math.isfinite(value):
        raise TransportFailure('invalid_json')
    return value


def fetch_json(db, policy, review, *, query=None, json_body=None, method='GET', purpose=None, source_names=None,
               opener=None, clock=None, pause=None, shared_budget=None):
    """Fetch small JSON over a reviewed GET or POST; return data and provenance.

    source_names defaults to the canonical on-disk registry. Redirects are
    disabled in the default opener. Injected openers are
    for isolated tests and must implement the same no-redirect contract.
    Default transport requires a shared quota meter. Passing an opener with
    no shared meter is the original synthetic test harness only.
    """
    source_names = registered_sources() if source_names is None else source_names
    if (review.policy_id != policy.policy_id or review.source != policy.source
            or not review.version.strip() or policy.source not in source_names):
        raise ProviderBlocked('unreviewed_source')
    if (type(review.max_bytes) is not int or not 0 < review.max_bytes <= 2_000_000
            or type(review.timeout_seconds) not in (int, float) or not 0 < review.timeout_seconds <= 15
            or type(policy.max_bytes) is not int or policy.max_bytes <= 0
            or type(policy.max_page_size) is not int or not 1 <= policy.max_page_size <= 100
            or type(policy.timeout_seconds) is not int or policy.timeout_seconds <= 0
            or type(review.max_attempts) is not int or not 1 <= review.max_attempts <= 3):
        raise ProviderBlocked('invalid_transport_limits')
    method = method.upper() if isinstance(method, str) else ''
    if method not in ('GET', 'POST') or method != policy.method:
        raise ProviderBlocked('method_not_allowed')
    max_bytes = min(review.max_bytes, policy.max_bytes)
    timeout = min(review.timeout_seconds, policy.timeout_seconds)
    for keys in (policy.allowed_query_parameters, review.query_keys):
        if (not isinstance(keys, tuple) or any(not isinstance(k, str) or not k
                                               or any(ord(c) < 32 for c in k) for k in keys)):
            raise ProviderBlocked('invalid_review')
    query = {} if query is None else query
    if (not isinstance(query, dict) or any(k not in review.query_keys or
            k not in policy.allowed_query_parameters or
            not isinstance(k, str) or not isinstance(v, str) or
            len(v) > 256 or any(ord(c) < 32 for c in v)
            for k, v in query.items()) or len(query) > 12):
        raise ProviderBlocked('query_not_reviewed')
    # WDI and GLEIF spell the requested page size differently.
    for name in ('per_page', 'page[size]'):
        if name in query:
            size = query[name]
            if (not size.isascii() or not size.isdigit() or size.startswith('0')
                    or int(size) > policy.max_page_size):
                raise ProviderBlocked('invalid_page_size')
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
    if opener is None:
        if shared_budget is None:
            raise ProviderBlocked('shared_budget_required')
        opener = build_opener(_NoRedirect()).open
    clock = clock or (lambda: datetime.now(timezone.utc))
    pause = pause or time.sleep
    for attempt in range(review.max_attempts):
        observed = clock()
        request_id = uuid4().hex if shared_budget is not None else None
        try:
            reserve_request(db, policy, url=policy.url, purpose=purpose or policy.purpose,
                            method=method, request_hash=body_hash, now=observed,
                            shared_budget=shared_budget, request_id=request_id)
        except sqlite3.Error:
            raise ProviderBlocked('local_budget_unavailable') from None
        received = False
        processed = False
        try:
            headers = {'Accept': 'application/json'}
            if body_bytes is not None:
                headers['Content-Type'] = 'application/json'
            handle = opener(Request(url, data=body_bytes, headers=headers, method=method),
                            timeout=timeout)
            # Once a response exists, even a failed __enter__ or header
            # read might conceal a hold. Never clear the guard on that path.
            received = True
            with handle as response:
                status = response.getcode()
                _record_headers(db, policy, shared_budget, request_id, status, response.headers, clock, observed)
                processed = True
                if status == 429:
                    raise TransportFailure('rate_limited')
                if status != 200:
                    raise TransportFailure('http_status')
                body = response.read(max_bytes + 1)
                if len(body) > max_bytes:
                    raise TransportFailure('response_too_large')
                if response.headers.get('Content-Type', '').split(';')[0].strip().lower() != 'application/json':
                    raise TransportFailure('content_type')
                try:
                    data = json.loads(body.decode('utf-8'), object_pairs_hook=_unique_fields,
                                      parse_constant=_finite_number, parse_float=_finite_number)
                except (TransportFailure, json.JSONDecodeError, UnicodeError):
                    raise
                except (RecursionError, ValueError):
                    raise TransportFailure('invalid_json') from None
                return {'data': data, 'source': policy.source, 'policy_id': policy.policy_id,
                        'review_version': review.version, 'retrieved_at': observed.isoformat(),
                        'bytes': len(body)}
        except HTTPError as error:
            try:
                if not received:
                    _record_headers(db, policy, shared_budget, request_id, error.code, error.headers, clock, observed)
                if error.code == 429:
                    raise TransportFailure('rate_limited') from None
                reason = 'payload_too_large' if error.code == 413 else 'http_status'
                raise TransportFailure(reason) from None
            except (OSError, UnicodeError):
                raise ProviderBlocked('response_incomplete') from None
            finally:
                error.close()
        except (URLError, TimeoutError, OSError, UnicodeError,
                json.JSONDecodeError, TransportFailure) as error:
            if shared_budget is not None and received and not processed:
                raise ProviderBlocked('response_incomplete') from None
            if shared_budget is not None and not received:
                finish_shared_request(shared_budget, request_id, None)
            reason = error.args[0] if isinstance(error, TransportFailure) else 'request_failed'
            if attempt + 1 == review.max_attempts or reason != 'request_failed':
                raise TransportFailure(reason) from None
            pause(min(2 ** attempt, 2))
    raise AssertionError('unreachable')
