"""Private, human-reviewed graph for relationships disclosed in source documents."""
from datetime import datetime, timezone
import json
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from .entities import migrate as migrate_entities
from .relationship_graph import KINDS, migrate as migrate_legacy_graph


def _time(value):
    parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if parsed.tzinfo is None:
        raise ValueError('timezone_required')
    return parsed.astimezone(timezone.utc).isoformat()


def _https(value):
    return isinstance(value, str) and value.startswith('https://') and not any(
        char.isspace() or ord(char) < 32 for char in value)


def migrate(db):
    """Add a separate legal-party layer without changing issuer/listing identity rows."""
    migrate_entities(db)
    migrate_legacy_graph(db)
    db.execute('SAVEPOINT disclosed_graph_migration')
    try:
        db.execute('CREATE TABLE IF NOT EXISTS disclosed_legal_parties ('
            'party_id TEXT PRIMARY KEY,legal_name TEXT NOT NULL,jurisdiction TEXT,created_at TEXT NOT NULL,'
            'reviewer TEXT NOT NULL,identity_note TEXT NOT NULL,identity_evidence_url TEXT NOT NULL,'
            'UNIQUE(legal_name,jurisdiction,identity_evidence_url))')
        db.execute('CREATE TABLE IF NOT EXISTS disclosed_graph_nodes ('
            'node_id TEXT PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN (\'issuer\',\'legal_entity\')),'
            'entity_id TEXT REFERENCES entity_registry(entity_id),party_id TEXT REFERENCES disclosed_legal_parties(party_id),'
            'name TEXT NOT NULL,jurisdiction TEXT,'
            'CHECK((kind=\'issuer\' AND entity_id IS NOT NULL AND party_id IS NULL) OR '
            '(kind=\'legal_entity\' AND party_id IS NOT NULL AND entity_id IS NULL)))')
        db.execute("INSERT OR IGNORE INTO disclosed_graph_nodes "
                   "SELECT r.entity_id,'issuer',r.entity_id,NULL,i.name,NULL FROM entity_registry r "
                   "JOIN entity_issuer_links l ON l.entity_id=r.entity_id "
                   "JOIN issuers i ON i.cik=l.cik WHERE r.kind='issuer'")
        db.execute('CREATE TABLE IF NOT EXISTS disclosed_relationship_edges ('
            'edge_id TEXT PRIMARY KEY,source_node TEXT NOT NULL REFERENCES disclosed_graph_nodes(node_id),'
            'target_node TEXT NOT NULL REFERENCES disclosed_graph_nodes(node_id),'
            'kind TEXT NOT NULL CHECK(kind IN (\'supplies\',\'manufactures_for\',\'owns\',\'competes_with\')),'
            'evidence_url TEXT NOT NULL,evidence_label TEXT NOT NULL,observed_at TEXT NOT NULL,valid_from TEXT,'
            'valid_until TEXT,weight REAL CHECK(weight IS NULL OR (weight>=0 AND weight<=1)),'
            'reviewer TEXT NOT NULL,review_note TEXT NOT NULL,CHECK(source_node<>target_node))')
        columns = {row[1] for row in db.execute('PRAGMA table_info(disclosed_relationship_edges)')}
        if 'reviewed_at' not in columns:
            db.execute('ALTER TABLE disclosed_relationship_edges ADD COLUMN reviewed_at TEXT')
        db.execute('CREATE INDEX IF NOT EXISTS idx_disclosed_graph_source ON '
                   'disclosed_relationship_edges(source_node,kind,observed_at)')
        db.execute('CREATE INDEX IF NOT EXISTS idx_disclosed_graph_target ON '
                   'disclosed_relationship_edges(target_node,kind,observed_at)')
        db.execute('RELEASE disclosed_graph_migration')
    except BaseException:
        db.execute('ROLLBACK TO disclosed_graph_migration')
        db.execute('RELEASE disclosed_graph_migration')
        raise


def _register_party(db, node, *, evidence_url, observed_at, reviewer, note):
    name = node.get('legal_name')
    jurisdiction = (node.get('jurisdiction') or '').strip().upper() or None
    if not isinstance(name, str) or not name.strip() or not _https(evidence_url):
        raise ValueError('legal_party_evidence_required')
    name = ' '.join(name.split())
    identity = json.dumps([name.casefold(), jurisdiction, evidence_url], separators=(',', ':'))
    party_id = str(uuid5(NAMESPACE_URL, 'https://yelsky.local/disclosed-party/' + identity))
    db.execute('INSERT OR IGNORE INTO disclosed_legal_parties VALUES (?,?,?,?,?,?,?)',
        (party_id, name, jurisdiction, _time(observed_at), reviewer.strip(), note.strip(), evidence_url))
    db.execute('INSERT OR IGNORE INTO disclosed_graph_nodes VALUES (?,?,?,?,?,?)',
        (party_id, 'legal_entity', None, party_id, name, jurisdiction))
    return party_id


def import_review_ledger(db, ledger):
    """Import explicit analyst confirmations; candidate records never create graph edges."""
    if not isinstance(ledger, dict) or ledger.get('format') != 'yelsky-disclosed-relationships-v1':
        raise ValueError('invalid_relationship_ledger')
    decisions = ledger.get('decisions')
    if not isinstance(decisions, list) or not decisions or len(decisions) > 1000:
        raise ValueError('invalid_relationship_decisions')
    if any(not isinstance(item, dict) or item.get('decision') != 'confirmed' for item in decisions):
        raise ValueError('ledger_must_contain_only_confirmations')
    if any(isinstance(item.get('candidate_id'),str) and item['candidate_id'].startswith('extracted-v2:') for item in decisions):
        raise ValueError('extracted_candidate_requires_private_adapter')
    migrate(db)
    db.execute('SAVEPOINT disclosed_relationship_import')
    results = []
    try:
      for item in decisions:
        reviewer, note = item.get('reviewer'), item.get('note')
        observed = item.get('observed_at') or item.get('reviewed_at')
        reviewed = item.get('reviewed_at')
        if not all(isinstance(value, str) and value.strip() for value in (reviewer, note, observed, reviewed)):
            raise ValueError('review_metadata_required')
        reviewed_at = _time(reviewed)
        evidence_url, evidence_label = item.get('evidence_url'), item.get('evidence_label')
        if not _https(evidence_url) or not isinstance(evidence_label, str) or not evidence_label.strip():
            raise ValueError('edge_evidence_required')
        nodes = []
        for side in ('source', 'target'):
            node = item.get(side)
            if not isinstance(node, dict):
                raise ValueError('invalid_graph_node')
            if node.get('kind') == 'issuer':
                cik = node.get('cik')
                if not isinstance(cik, str) or len(cik) != 10 or not cik.isdigit():
                    raise ValueError('issuer_cik_required')
                row = db.execute('SELECT entity_id FROM entity_issuer_links WHERE cik=?', (cik,)).fetchone()
                if not row:
                    raise ValueError('issuer_not_in_database')
                node_id = row['entity_id']
                issuer_name = db.execute('SELECT name FROM issuers WHERE cik=?', (cik,)).fetchone()[0]
                db.execute('INSERT OR IGNORE INTO disclosed_graph_nodes VALUES (?,?,?,?,?,?)',
                    (node_id, 'issuer', node_id, None, issuer_name, None))
            elif node.get('kind') == 'legal_entity':
                identity_url = node.get('identity_evidence_url') or evidence_url
                node_id = _register_party(db, node, evidence_url=identity_url,
                    observed_at=observed, reviewer=reviewer, note=note)
            else:
                raise ValueError('invalid_graph_node_kind')
            nodes.append(node_id)
        if item.get('kind') not in KINDS or nodes[0] == nodes[1]:
            raise ValueError('invalid_edge')
        valid_from = _time(item['valid_from']) if item.get('valid_from') else None
        valid_until = _time(item['valid_until']) if item.get('valid_until') else None
        if valid_from and valid_until and valid_from >= valid_until:
            raise ValueError('invalid_interval')
        weight = item.get('weight')
        if weight is not None and (type(weight) not in (float, int) or not 0 <= weight <= 1):
            raise ValueError('invalid_weight')
        observed_at = _time(observed)
        identity = '\x1f'.join(str(value or '') for value in
            (nodes[0], nodes[1], item['kind'], evidence_url, observed_at, valid_from, valid_until))
        edge_id = str(uuid5(NAMESPACE_URL, 'https://yelsky.local/disclosed-relationship/' + identity))
        db.execute('INSERT OR IGNORE INTO disclosed_relationship_edges '
            '(edge_id,source_node,target_node,kind,evidence_url,evidence_label,observed_at,valid_from,valid_until,weight,reviewer,review_note,reviewed_at) '
            'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
            (edge_id, nodes[0], nodes[1], item['kind'], evidence_url, evidence_label.strip(),
             observed_at, valid_from, valid_until, weight, reviewer.strip(), note.strip(), reviewed_at))
        results.append({'edge_id': edge_id, 'status': 'human_confirmed'})
      db.execute('RELEASE disclosed_relationship_import')
    except BaseException:
      db.execute('ROLLBACK TO disclosed_relationship_import')
      db.execute('RELEASE disclosed_relationship_import')
      raise
    return {'confirmed': len(results), 'results': results}


def neighbors(db, node_id, *, as_of, direction='out', kind=None):
    if direction not in ('in', 'out') or (kind is not None and kind not in KINDS):
        raise ValueError('invalid_filter')
    cutoff = _time(as_of)
    col = 'source_node' if direction == 'out' else 'target_node'
    query = ('SELECT e.edge_id,e.source_node,e.target_node,e.kind,e.evidence_url,e.evidence_label,'
        'e.observed_at,e.valid_from,e.valid_until,e.weight,e.reviewer,e.review_note,e.reviewed_at,'
        's.kind AS source_kind,s.name AS source_name,s.jurisdiction AS source_jurisdiction,'
        't.kind AS target_kind,t.name AS target_name,t.jurisdiction AS target_jurisdiction '
        'FROM disclosed_relationship_edges e JOIN disclosed_graph_nodes s ON s.node_id=e.source_node '
        'JOIN disclosed_graph_nodes t ON t.node_id=e.target_node '
        f'WHERE e.{col}=? AND e.observed_at<=? AND (e.valid_from IS NULL OR e.valid_from<=?) '
        'AND (e.valid_until IS NULL OR e.valid_until>?)')
    params = [node_id, cutoff, cutoff, cutoff]
    if kind:
        query += ' AND e.kind=?'; params.append(kind)
    return [dict(row) for row in db.execute(query + ' ORDER BY e.edge_id', params)]


def export_ledger(db, output: Path):
    rows = db.execute('SELECT e.*,s.kind AS source_kind,s.name AS source_name,s.jurisdiction AS source_jurisdiction,'
        's.entity_id AS source_entity,s.party_id AS source_party,t.kind AS target_kind,t.name AS target_name,'
        't.jurisdiction AS target_jurisdiction,t.entity_id AS target_entity,t.party_id AS target_party '
        'FROM disclosed_relationship_edges e JOIN disclosed_graph_nodes s ON s.node_id=e.source_node '
        'JOIN disclosed_graph_nodes t ON t.node_id=e.target_node ORDER BY e.observed_at,e.edge_id').fetchall()
    decisions = []
    for row in rows:
        item = dict(row)
        source = {'kind': item['source_kind'], 'name': item['source_name']}
        target = {'kind': item['target_kind'], 'name': item['target_name']}
        if item['source_kind'] == 'issuer':
            source['cik'] = db.execute('SELECT cik FROM entity_issuer_links WHERE entity_id=?', (item['source_entity'],)).fetchone()[0]
        else:
            identity_url = db.execute('SELECT identity_evidence_url FROM disclosed_legal_parties WHERE party_id=?',
                                      (item['source_party'],)).fetchone()[0]
            source.update({'legal_name': item['source_name'], 'jurisdiction': item['source_jurisdiction'],
                           'identity_evidence_url': identity_url})
        if item['target_kind'] == 'issuer':
            target['cik'] = db.execute('SELECT cik FROM entity_issuer_links WHERE entity_id=?', (item['target_entity'],)).fetchone()[0]
        else:
            identity_url = db.execute('SELECT identity_evidence_url FROM disclosed_legal_parties WHERE party_id=?',
                                      (item['target_party'],)).fetchone()[0]
            target.update({'legal_name': item['target_name'], 'jurisdiction': item['target_jurisdiction'],
                           'identity_evidence_url': identity_url})
        decisions.append({'candidate_id': item['edge_id'], 'source': source, 'target': target, 'kind': item['kind'],
            'evidence_url': item['evidence_url'], 'evidence_label': item['evidence_label'],
            'observed_at': item['observed_at'], 'valid_from': item['valid_from'],
            'valid_until': item['valid_until'], 'weight': item['weight'],
            'reviewer': item['reviewer'], 'note': item['review_note'],
            'reviewed_at': item['reviewed_at'], 'decision': 'confirmed'})
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps({'format':'yelsky-disclosed-relationships-v1','decisions':decisions},
                                 ensure_ascii=True, indent=2), encoding='utf-8')
    return {'edges': len(decisions), 'output': str(output)}
