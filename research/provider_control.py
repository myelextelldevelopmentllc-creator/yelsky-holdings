"""Offline-first controls for future provider pilots; no network or secrets here.

Reservations must use a dedicated SQLite connection, commit before dispatch and
remain charged after failures. Existing legacy connectors do not use this yet.
"""
from contextlib import contextmanager
from dataclasses import dataclass
import csv
from datetime import datetime, timezone
from pathlib import Path
import re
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
    max_bytes: int = 2_000_000
    timeout_seconds: int = 8
    max_cache_age_hours: int = 168
    allowed_query_parameters: tuple[str, ...] = ()
    max_page_size: int = 1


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


def load_endpoint_policy(policy_id, *, root=None):
    """Load an explicitly reviewed endpoint policy tied to YELSKY source/access registries."""
    root = Path(root) if root else Path(__file__).resolve().parent.parent / 'docs' / 'blueprint'
    try:
        with (root / 'PROVIDER_ENDPOINT_REGISTRY.csv').open(encoding='utf-8-sig', newline='') as stream:
            rows = [row for row in csv.DictReader(stream) if row.get('Policy ID') == policy_id]
        if len(rows) != 1:
            raise ProviderBlocked('policy_not_registered')
        row = rows[0]
        required = ('Source', 'Endpoint URL', 'Purpose', 'Rights evidence',
                    'Review expires UTC', 'Daily requests', 'Enabled',
                    'Free access verified', 'Method', 'Max response bytes',
                    'Timeout seconds', 'Max cache age hours', 'Allowed query parameters',
                    'Max page size', 'Review status')
        if any(not isinstance(row.get(name), str) for name in required):
            raise ProviderBlocked('invalid_policy_registry')
        source = row['Source']
        with (root / 'DATA_SOURCE_REGISTRY.csv').open(encoding='utf-8-sig', newline='') as stream:
            sources = [r for r in csv.DictReader(stream) if r.get('Source') == source]
        with (root / 'API_CREDENTIAL_REGISTRY.csv').open(encoding='utf-8-sig', newline='') as stream:
            access = [r for r in csv.DictReader(stream) if r.get('Source') == source]
        if len(sources) != 1 or len(access) != 1:
            raise ProviderBlocked('source_not_registered')
        if row.get('Review status') != 'approved':
            raise ProviderBlocked('review_not_approved')
        expires = datetime.fromisoformat(row['Review expires UTC'].replace('Z', '+00:00'))
        if expires.tzinfo is None or expires.utcoffset() is None:
            raise ProviderBlocked('invalid_policy_expiry')
        enabled = row['Enabled'].lower() == 'true'
        free_verified = row['Free access verified'].lower() == 'true'
        daily_requests = int(row['Daily requests'])
        max_bytes = int(row['Max response bytes'])
        timeout_seconds = int(row['Timeout seconds'])
        max_cache_age_hours = int(row['Max cache age hours'])
        query_parameters = tuple(x.strip() for x in row['Allowed query parameters'].split(';') if x.strip())
        max_page_size = int(row['Max page size'])
        method = row['Method'].upper()
        url = row['Endpoint URL']
        rights = row['Rights evidence'].strip()
        purpose = row['Purpose'].strip()
        if not _url_allowed(url) or not rights or not purpose:
            raise ProviderBlocked('incomplete_policy')
        if not 1 <= daily_requests <= 100 or not 1024 <= max_bytes <= 10_000_000:
            raise ProviderBlocked('invalid_policy_limits')
        if not 1 <= timeout_seconds <= 30 or method not in ('GET', 'POST'):
            raise ProviderBlocked('invalid_policy_limits')
        if method == 'POST' and query_parameters:
            raise ProviderBlocked('invalid_policy_limits')
        if not 1 <= max_cache_age_hours <= 8760:
            raise ProviderBlocked('invalid_policy_limits')
        if (len(set(query_parameters)) != len(query_parameters)
                or any(not re.fullmatch(r'[A-Za-z][A-Za-z0-9_.\[\]-]*', x)
                       for x in query_parameters)
                or not 1 <= max_page_size <= 100):
            raise ProviderBlocked('invalid_policy_limits')
        return EndpointPolicy(policy_id, source, url, purpose, rights, expires,
                              daily_requests, enabled, free_verified, method,
                              max_bytes, timeout_seconds, max_cache_age_hours,
                              query_parameters, max_page_size)
    except ProviderBlocked:
        raise
    except (OSError, csv.Error, KeyError, TypeError, ValueError):
        raise ProviderBlocked('invalid_policy_registry') from None


@dataclass(frozen=True)
class SharedBudget:
    """Private, persistent meter shared by every client of a quota group.

    The service supplies a stable non-secret account alias and a dedicated
    SQLite connection to the same ledger in all processes. The alias is
    independent of the endpoint and never comes from a browser request.
    """
    connection: sqlite3.Connection
    account_id: str
    daily_requests: int


def _require_transaction_control(db):
    # Python 3.12 autocommit=True makes DB-API commit()/rollback() no-ops
    # even after an explicit BEGIN IMMEDIATE. Never dispatch on that basis.
    if db.in_transaction or getattr(db, 'autocommit', None) is True:
        raise ProviderBlocked('dedicated_connection_required')


@contextmanager
def _account_transaction(shared, local=None):
    if (not isinstance(shared, SharedBudget)
            or not isinstance(shared.connection, sqlite3.Connection)
            or not isinstance(shared.account_id, str)
            or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,63}', shared.account_id)
            or type(shared.daily_requests) is not int
            or not 0 < shared.daily_requests <= 2**63-1):
        raise ProviderBlocked('invalid_shared_budget')
    meter = shared.connection
    try:
        _require_transaction_control(meter)
        if meter is local:
            raise ProviderBlocked('dedicated_connection_required')
        path = meter.execute('PRAGMA database_list').fetchone()[2]
        if not path or (local is not None and path == local.execute('PRAGMA database_list').fetchone()[2]):
            raise ProviderBlocked('invalid_shared_budget')
        journal = meter.execute('PRAGMA main.journal_mode').fetchone()[0]
        sync = meter.execute('PRAGMA main.synchronous').fetchone()[0]
        if journal not in ('delete', 'truncate', 'persist', 'wal') or sync < 2:
            raise ProviderBlocked('invalid_shared_budget')
        meter.execute('BEGIN IMMEDIATE')
        try:
            meter.execute('CREATE TABLE IF NOT EXISTS provider_account_gate ('
                          'account TEXT PRIMARY KEY, until_utc TEXT, last_utc TEXT)')
            meter.execute('CREATE TABLE IF NOT EXISTS provider_account_usage ('
                          'account TEXT NOT NULL, day TEXT NOT NULL, policy TEXT NOT NULL, '
                          'ceiling INTEGER NOT NULL, used INTEGER NOT NULL, '
                          'PRIMARY KEY(account,day,policy))')
            meter.execute('CREATE TABLE IF NOT EXISTS provider_account_pending ('
                          'account TEXT PRIMARY KEY, request_id TEXT NOT NULL, started_utc TEXT NOT NULL)')
            yield meter
            meter.commit()
        except BaseException:
            meter.rollback()
            raise
    except sqlite3.Error:
        raise ProviderBlocked('shared_budget_unavailable') from None


def _reserve_shared(shared, local, policy, now, request_id):
    stamp, day = now.isoformat(timespec='microseconds'), now.date().isoformat()
    with _account_transaction(shared, local) as meter:
        key = shared.account_id
        if meter.execute('SELECT 1 FROM provider_account_pending WHERE account=?', (key,)).fetchone():
            raise ProviderBlocked('request_pending')
        gate = meter.execute('SELECT until_utc,last_utc FROM provider_account_gate '
                             'WHERE account=?', (key,)).fetchone()
        if gate:
            if gate[0] is not None and stamp < gate[0]:
                raise ProviderBlocked('retry_after')
            if gate[1] is not None and stamp < gate[1]:
                raise ProviderBlocked('clock_regression')
        # The empty policy ID is the account total. Policy IDs have already
        # passed validation and cannot collide with this sentinel.
        for code, ceiling in (('', shared.daily_requests), (policy.policy_id, policy.daily_requests)):
            meter.execute('INSERT OR IGNORE INTO provider_account_usage VALUES (?,?,?,?,0)',
                          (key, day, code, ceiling))
            recorded, used = meter.execute(
                'SELECT ceiling,used FROM provider_account_usage WHERE account=? AND day=? AND policy=?',
                (key, day, code)).fetchone()
            if recorded != ceiling:
                raise ProviderBlocked('budget_limit_changed')
            if used >= ceiling:
                raise ProviderBlocked('daily_budget_exhausted')
            meter.execute('UPDATE provider_account_usage SET used=used+1 '
                          'WHERE account=? AND day=? AND policy=?', (key, day, code))
        meter.execute('INSERT INTO provider_account_gate(account,last_utc) VALUES (?,?) '
                      'ON CONFLICT(account) DO UPDATE SET last_utc=excluded.last_utc', (key, stamp))
        if request_id is not None:
            meter.execute('INSERT INTO provider_account_pending VALUES (?,?,?)', (key, request_id, stamp))


def finish_shared_request(shared, request_id, until):
    """Atomically publish a hold and release exactly this reservation.

    A crash, missing response or failed commit leaves the guard in place.
    Do not expire it automatically, including at midnight. A custodian must
    reconcile the actual reset window before any manual recovery.
    """
    with _account_transaction(shared) as meter:
        released = meter.execute('DELETE FROM provider_account_pending WHERE account=? AND request_id=?',
                                 (shared.account_id, request_id)).rowcount
        if released != 1:
            raise ProviderBlocked('reservation_mismatch')
        if until is not None:
            deadline = _utc(until).isoformat(timespec='microseconds')
            meter.execute("UPDATE provider_account_gate SET until_utc=max(coalesce(until_utc,''),?) "
                          "WHERE account=?", (deadline, shared.account_id))


def _cooldown_table(db):
    db.execute('CREATE TABLE IF NOT EXISTS provider_retry_after ('
               'policy_id TEXT PRIMARY KEY, until_utc TEXT NOT NULL)')


def defer_requests(db, policy_id, until):
    """Share the longest known cooldown with all callers on this budget DB."""
    _require_transaction_control(db)
    deadline = _utc(until).isoformat(timespec='microseconds')
    db.execute('BEGIN IMMEDIATE')
    try:
        _cooldown_table(db)
        db.execute('INSERT INTO provider_retry_after (policy_id, until_utc) VALUES (?, ?) '
                   'ON CONFLICT(policy_id) DO UPDATE SET until_utc=max(until_utc,excluded.until_utc)',
                   (policy_id, deadline))
        db.commit()
    except BaseException:
        db.rollback()
        raise


def reserve_request(db, policy, *, url, purpose, method='GET', request_hash=None, now=None,
                    shared_budget=None, request_id=None):
    """Reserve one exact GET or reviewed POST request before any provider call.

    Endpoint URL includes no query or credentials. A future transport must build
    only reviewed query parameters, disable redirects, bound bytes/time, and
    reserve every retry. This function alone is not a transport or activation.
    The optional shared ledger adds account and policy caps across client databases.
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
    if method not in ('GET', 'POST') or method != policy.method:
        raise ProviderBlocked('method_not_allowed')
    if method == 'POST':
        if not isinstance(request_hash, str) or not re.fullmatch(r'[0-9a-f]{64}', request_hash):
            raise ProviderBlocked('request_hash_required')
    elif request_hash is not None:
        raise ProviderBlocked('request_hash_not_allowed')
    if purpose != policy.purpose:
        raise ProviderBlocked('purpose_not_allowed')
    if type(policy.daily_requests) is not int or not 0 < policy.daily_requests <= 2**63-1:
        raise ProviderBlocked('invalid_budget')
    _require_transaction_control(db)
    # BEGIN IMMEDIATE serializes competing reservations across connections.
    db.execute('BEGIN IMMEDIATE')
    try:
        db.execute('CREATE TABLE IF NOT EXISTS provider_request_budget ('
                   'policy_id TEXT NOT NULL, day TEXT NOT NULL, used INTEGER NOT NULL, '
                   'PRIMARY KEY(policy_id, day))')
        db.execute('CREATE TABLE IF NOT EXISTS provider_request_audit ('
                   'id INTEGER PRIMARY KEY, policy_id TEXT NOT NULL, day TEXT NOT NULL, '
                   'method TEXT NOT NULL, request_hash TEXT, reserved_at_utc TEXT NOT NULL)')
        _cooldown_table(db)
        hold = db.execute('SELECT until_utc FROM provider_retry_after WHERE policy_id=?',
                          (policy.policy_id,)).fetchone()
        if hold and now.isoformat(timespec='microseconds') < hold[0]:
            raise ProviderBlocked('retry_after')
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
        db.execute('INSERT INTO provider_request_audit '
                   '(policy_id, day, method, request_hash, reserved_at_utc) VALUES (?,?,?,?,?)',
                   (policy.policy_id, day, method, request_hash, now.isoformat()))
        # Denials undo the provisional local charge. Commit the shared meter
        # first so a subsequent local disk failure cannot refund quota.
        if shared_budget is not None:
            _reserve_shared(shared_budget, db, policy, now, request_id)
        db.commit()
        return {'status': 'reserved', 'used': used, 'remaining': policy.daily_requests-used}
    except BaseException:
        db.rollback()
        raise
