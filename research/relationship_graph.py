"""Additive, evidence-backed company relationship graph foundation.

Edges join issuer entities already present in the identity pilot. No relationship
is inferred from industry, ticker co-occurrence, AI output or missing evidence.
"""
from datetime import datetime, timezone
import sqlite3
from uuid import NAMESPACE_URL, uuid5

KINDS = ('supplies', 'manufactures_for', 'owns', 'competes_with')


def _time(value):
    parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if parsed.tzinfo is None:
        raise ValueError('timezone_required')
    return parsed.astimezone(timezone.utc).isoformat()


def migrate(db: sqlite3.Connection):
    db.execute('SAVEPOINT graph_migration')
    try:
        db.execute('CREATE TABLE IF NOT EXISTS relationship_edges ('
                   'edge_id TEXT PRIMARY KEY, source_entity TEXT NOT NULL REFERENCES entity_registry(entity_id), '
                   'target_entity TEXT NOT NULL REFERENCES entity_registry(entity_id), '
                   'kind TEXT NOT NULL CHECK(kind IN (\'supplies\',\'manufactures_for\',\'owns\',\'competes_with\')), '
                   'evidence_url TEXT NOT NULL, evidence_label TEXT NOT NULL, '
                   'observed_at TEXT NOT NULL, valid_from TEXT, valid_until TEXT, '
                   'weight REAL CHECK(weight IS NULL OR (weight>=0 AND weight<=1)), '
                   'CHECK(source_entity<>target_entity))')
        db.execute('CREATE INDEX IF NOT EXISTS idx_relationship_subject ON '
                   'relationship_edges(source_entity,kind,observed_at)')
        db.execute('RELEASE graph_migration')
    except BaseException:
        db.execute('ROLLBACK TO graph_migration')
        db.execute('RELEASE graph_migration')
        raise


def add_edge(db, *, source_entity, target_entity, kind, evidence_url,
             evidence_label, observed_at, valid_from=None, valid_until=None,
             weight=None):
    if kind not in KINDS or not source_entity or not target_entity or source_entity == target_entity:
        raise ValueError('invalid_edge')
    if (not evidence_url.startswith('https://') or not evidence_label.strip()
            or any(c.isspace() or ord(c) < 32 for c in evidence_url)):
        raise ValueError('missing_evidence')
    observed_at = _time(observed_at)
    valid_from = _time(valid_from) if valid_from else None
    valid_until = _time(valid_until) if valid_until else None
    if valid_from and valid_until and valid_from >= valid_until:
        raise ValueError('invalid_interval')
    if weight is not None and (type(weight) not in (float, int) or not 0 <= weight <= 1):
        raise ValueError('invalid_weight')
    participants = db.execute('SELECT entity_id,kind FROM entity_registry WHERE entity_id IN (?,?)',
                              (source_entity, target_entity)).fetchall()
    if len(participants) != 2 or any(row[1] != 'issuer' for row in participants):
        raise ValueError('issuer_entities_required')
    identity = '\x1f'.join(str(x or '') for x in (source_entity, target_entity, kind,
                           evidence_url, observed_at, valid_from, valid_until))
    edge_id = str(uuid5(NAMESPACE_URL, 'https://yelsky.local/graph/' + identity))
    db.execute('INSERT OR IGNORE INTO relationship_edges VALUES (?,?,?,?,?,?,?,?,?,?)',
               (edge_id, source_entity, target_entity, kind, evidence_url,
                evidence_label, observed_at, valid_from, valid_until, weight))
    return edge_id


def neighbors(db, entity_id, *, as_of, direction='out', kind=None):
    """Return cited records visible by observation and effective date cutoff."""
    if direction not in ('in', 'out') or (kind is not None and kind not in KINDS):
        raise ValueError('invalid_filter')
    cutoff = _time(as_of)
    column = 'source_entity' if direction == 'out' else 'target_entity'
    query = ('SELECT edge_id,source_entity,target_entity,kind,evidence_url,evidence_label,'
             'observed_at,valid_from,valid_until,weight FROM relationship_edges '
             f'WHERE {column}=? AND observed_at<=? '
             'AND (valid_from IS NULL OR valid_from<=?) '
             'AND (valid_until IS NULL OR valid_until>?)')
    params = [entity_id, cutoff, cutoff, cutoff]
    if kind:
        query += ' AND kind=?'
        params.append(kind)
    return [dict(zip(('edge_id','source_entity','target_entity','kind','evidence_url',
                      'evidence_label','observed_at','valid_from','valid_until','weight'), row))
            for row in db.execute(query + ' ORDER BY edge_id', params)]


def has_edges(db):
    """Whether the reversible relationship table has any recorded rows."""
    try:
        return db.execute('SELECT EXISTS(SELECT 1 FROM relationship_edges)').fetchone()[0] == 1
    except sqlite3.OperationalError:
        return False


def rollback(db):
    db.execute('SAVEPOINT graph_rollback')
    try:
        db.execute('DROP TABLE IF EXISTS relationship_edges')
        db.execute('RELEASE graph_rollback')
    except BaseException:
        db.execute('ROLLBACK TO graph_rollback')
        db.execute('RELEASE graph_rollback')
        raise
