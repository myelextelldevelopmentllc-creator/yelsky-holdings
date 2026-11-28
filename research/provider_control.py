"""Offline-first controls for future provider pilots; no network or secrets here.

Reservations must use a dedicated SQLite connection, commit before dispatch and
remain charged after failures. Existing legacy connectors do not use this yet.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
import sqlite3
from urllib.parse import urlsplit


class ProviderBlocked(ValueError):
    """A safe reason code, never the URL, key or upstream error."""


@dataclass(frozen=True)
class EndpointPolicy:
    policy_id: str
    source: str
    url: str
    purpose: str
    rights_evidence: str
    expires_at: datetime
    daily_requests: int
    enabled: bool = False
    free_access_verified: bool = False
    method: str = 'GET'


def _utc(value):
    if not isinstance(value, datetime) or value.tzinfo is None or value.utcoffset() is None:
        raise ProviderBlocked('timezone_required')
    return value.astimezone(timezone.utc)


def _url_allowed(url):
    try:
        parsed = urlsplit(url)
        return (parsed.scheme == 'https' and bool(parsed.hostname)
                and parsed.username is None and parsed.password is None
                and not parsed.fragment and not parsed.query
                and not any(c.isspace() or ord(c) < 32 for c in url))
    except (ValueError, TypeError):
        return False


def reserve_request(db, policy, *, url, purpose, method='GET', now=None):
    """Reserve one exact GET request or raise before any provider call.

    Endpoint URL includes no query or credentials. A future transport must build
    only reviewed query parameters, disable redirects, bound bytes/time, and
    reserve every retry. This function alone is not a transport or activation.
    The daily limit is per policy ID in this database, not account-wide metering.
    """
    now = _utc(now if now is not None else datetime.now(timezone.utc))
    if policy.enabled is not True:
        raise ProviderBlocked('disabled')
    if policy.free_access_verified is not True:
        raise ProviderBlocked('free_access_unverified')
    if not all(isinstance(x, str) and x.strip() for x in
               (policy.policy_id, policy.source, policy.purpose, policy.rights_evidence)):
        raise ProviderBlocked('incomplete_policy')
    if now >= _utc(policy.expires_at):
        raise ProviderBlocked('review_expired')
    if not _url_allowed(policy.url) or url != policy.url:
        raise ProviderBlocked('endpoint_not_allowed')
    if method != 'GET' or policy.method != 'GET':
        raise ProviderBlocked('method_not_allowed')
    if purpose != policy.purpose:
        raise ProviderBlocked('purpose_not_allowed')
    if type(policy.daily_requests) is not int or policy.daily_requests <= 0:
        raise ProviderBlocked('invalid_budget')
    if db.in_transaction:
        raise ProviderBlocked('dedicated_connection_required')
    # BEGIN IMMEDIATE serializes competing reservations across connections.
    db.execute('BEGIN IMMEDIATE')
    try:
        db.execute('CREATE TABLE IF NOT EXISTS provider_request_budget ('
                   'policy_id TEXT NOT NULL, day TEXT NOT NULL, used INTEGER NOT NULL, '
                   'PRIMARY KEY(policy_id, day))')
        day = now.date().isoformat()
        db.execute('INSERT OR IGNORE INTO provider_request_budget VALUES (?,?,0)',
                   (policy.policy_id, day))
        changed = db.execute('UPDATE provider_request_budget SET used=used+1 '
                             'WHERE policy_id=? AND day=? AND used<?',
                             (policy.policy_id, day, policy.daily_requests)).rowcount
        if changed != 1:
            raise ProviderBlocked('daily_budget_exhausted')
        used = db.execute('SELECT used FROM provider_request_budget WHERE policy_id=? AND day=?',
                          (policy.policy_id, day)).fetchone()[0]
        db.commit()
        return {'status': 'reserved', 'used': used, 'remaining': policy.daily_requests-used}
    except BaseException:
        db.rollback()
        raise
