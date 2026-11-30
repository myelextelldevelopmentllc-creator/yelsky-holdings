"""Compare two independently validated synthetic Companies House batches.

Never establishes atomicity, historical public availability, withdrawal or rights.
"""
from dataclasses import dataclass
from datetime import timedelta, datetime

from .economic_vintage_prep import _utc
from .uk_filing_history_prep import FilingRequest, validate_fixture

MAX_INTERVAL = timedelta(hours=1)


@dataclass(frozen=True)
class SnapshotComparison:
    company_number: str
    first_known_at: datetime
    second_known_at: datetime
    status: str
    added_ids: tuple[str,...]
    absent_ids: tuple[str,...]
    changed_ids: tuple[str,...]
    first_page_digests: tuple[str,...]
    second_page_digests: tuple[str,...]

    @property
    def atomicity_verified(self):
        return False

    @property
    def public_availability_verified(self):
        return False


def _metadata(row):
    return (row.category,row.type_code,row.processed_on,row.document_id,
            row.has_annotations,row.has_associated_filings)


def compare_fixtures(first_request, first_pages, second_request, second_pages,
                     *, as_of_known):
    """Compare retained fields and original page fingerprints, not full documents.

    An absent transaction is merely absent in this later response; it is not
    evidence of legal withdrawal. Equal bytes are not proof the service was
    unchanged between observations. Empty responses cannot bind company scope.
    """
    known = _utc(as_of_known)
    if not isinstance(first_request,FilingRequest) or not isinstance(second_request,FilingRequest):
        raise ValueError("typed fixture requests required")
    first_time,second_time=first_request.retrieved_at,second_request.retrieved_at
    if first_request.company_number != second_request.company_number:
        raise ValueError("different company scopes")
    if not first_time < second_time <= known or second_time-first_time > MAX_INTERVAL:
        raise ValueError("invalid comparison interval or knowledge cutoff")
    first=validate_fixture(first_request,first_pages)
    second=validate_fixture(second_request,second_pages)
    a={r.transaction_id:r for r in first.rows}
    b={r.transaction_id:r for r in second.rows}
    added=tuple(sorted(b.keys()-a.keys()))
    absent=tuple(sorted(a.keys()-b.keys()))
    changed=tuple(sorted(k for k in a.keys()&b.keys() if _metadata(a[k])!=_metadata(b[k])))
    if not a or not b:
        status="unbound_empty_response"
    elif added or absent or changed:
        status="retained_metadata_changed"
    elif first.page_digests!=second.page_digests:
        status="response_bytes_changed"
    else:
        status="observed_identical_bytes"
    return SnapshotComparison(first_request.company_number,first_time,second_time,status,
                              added,absent,changed,first.page_digests,second.page_digests)
