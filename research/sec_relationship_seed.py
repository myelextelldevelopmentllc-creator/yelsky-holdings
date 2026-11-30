"""Reviewed, filing-cited corporate relationship seed for the graph pilot."""
from urllib.parse import urlsplit

from research.relationship_graph import add_edge

# SEC filing by Inseego Corp, CIK 0001022652, filed 2026-02-20 for FY ended 2025-12-31.
# Filing identifies Hon Hai Precision (Foxconn) and Inventec Appliance as
# primary contract manufacturers, but does not disclose their CIKs.
FILING_URL = 'https://www.sec.gov/Archives/edgar/data/1022652/000102265226000005/insg-20251231.htm'
ISSUER_CIK = '0001022652'
DISCLOSED_PARTIES = (
    {'name': 'Hon Hai Precision Industry Co., Ltd. (Foxconn)', 'kind': 'manufactures_for',
     'issuer_name_prefix': 'HON HAI PRECISION INDUSTRY'},
    {'name': 'Inventec Appliance Corporation (IAC)', 'kind': 'manufactures_for',
     'issuer_name_prefix': 'INVENTEC APPLIANCE'},
)


def seed_inseego_manufacturers(db, *, issuer_entity_id, counterparty_entities, identity_reviews=None):
    """Create edges only when exact issuer entities are independently resolved.

    counterparty_entities maps the exact disclosed legal name to an existing
    canonical issuer entity ID. Missing or ambiguous names are reported pending;
    no name-only entities or fabricated CIK mapping is created.
    identity_reviews maps each disclosed name to an independently reviewed CIK,
    identity evidence URL, reviewer and note. It is a trusted operator input,
    not proof that a submitted mapping has actually been verified.
    """
    focal = db.execute('SELECT cik FROM entity_issuer_links WHERE entity_id=?',
                       (issuer_entity_id,)).fetchone()
    if not focal or focal[0] != ISSUER_CIK:
        return [{'name': party['name'], 'status': 'pending_focal_identity'} for party in DISCLOSED_PARTIES]
    identity_reviews = identity_reviews or {}
    rows = []
    for party in DISCLOSED_PARTIES:
        entity_id = counterparty_entities.get(party['name'])
        if not entity_id:
            rows.append({'name': party['name'], 'status': 'pending_identity'})
            continue
        identity = db.execute(
            'SELECT i.name,i.cik FROM entity_issuer_links l JOIN issuers i USING(cik) WHERE l.entity_id=?',
            (entity_id,)).fetchone()
        if not identity or not identity[0].upper().startswith(party['issuer_name_prefix']):
            rows.append({'name': party['name'], 'status': 'pending_identity_mismatch'})
            continue
        review = identity_reviews.get(party['name'])
        if not isinstance(review, dict) or review.get('cik') != identity[1] or not all(
                isinstance(review.get(key), str) and review[key].strip()
                for key in ('identity_evidence_url', 'reviewer', 'note')):
            rows.append({'name': party['name'], 'status': 'pending_identity_review'})
            continue
        url = review['identity_evidence_url']
        try:
            parsed = urlsplit(url)
            valid_url = (parsed.scheme == 'https' and parsed.hostname and not parsed.username
                         and not parsed.password and url != FILING_URL
                         and not any(c.isspace() or ord(c) < 32 for c in url))
        except ValueError:
            valid_url = False
        if not valid_url:
            rows.append({'name': party['name'], 'status': 'pending_identity_review'})
            continue
        try:
            edge_id = add_edge(
                db, source_entity=entity_id, target_entity=issuer_entity_id,
                kind=party['kind'], evidence_url=FILING_URL,
                evidence_label='Inseego FY2025 Form 10-K identifies this entity as a primary contract manufacturer',
                observed_at='2026-02-20T00:00:00Z',
                valid_from=None, weight=None)
            rows.append({'name': party['name'], 'status': 'recorded',
                         'edge_id': edge_id, 'relationship': 'manufactures_for'})
        except (ValueError, KeyError):
            rows.append({'name': party['name'], 'status': 'pending_identity_or_schema'})
    return rows
