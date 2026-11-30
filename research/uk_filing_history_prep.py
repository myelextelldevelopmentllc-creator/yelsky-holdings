"""Synthetic Companies House filing-history integrity contract; no network or persistence."""
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import json
import re

from .economic_vintage_prep import _utc

MAX_PAGES = 30
MAX_PAGE_BYTES = 1_000_000
MAX_BATCH_BYTES = 8_000_000
MAX_ITEMS = 3000
MAX_PAGE_ITEMS = 100  # engineering fixture cap, not provider entitlement
CATEGORIES = frozenset({"accounts","address","annual-return","capital","change-of-name",
                        "incorporation","liquidation","miscellaneous","mortgage","officers","resolution"})
DOC_PREFIX = "https://document-api.company-information.service.gov.uk/document/"


def _unique(pairs):
    out = {}
    for k,v in pairs:
        if k in out:
            raise ValueError("duplicate JSON key")
        out[k] = v
    return out


def _bad(value):
    raise ValueError("nonfinite JSON constant")


def _int(value, lo, hi):
    if type(value) is not int or not lo <= value <= hi:
        raise ValueError("invalid bounded integer")
    return value


def _token(value, pattern):
    if not isinstance(value,str) or not re.fullmatch(pattern,value):
        raise ValueError("invalid source identifier")
    return value


def _day(value):
    return date.fromisoformat(_token(value,r"[0-9]{4}-[0-9]{2}-[0-9]{2}"))


@dataclass(frozen=True)
class FilingRequest:
    company_number: str
    retrieved_at: datetime
    rights: str = "synthetic_only"

    def __post_init__(self):
        _token(self.company_number,r"[A-Z0-9]{8}")
        object.__setattr__(self,"retrieved_at",_utc(self.retrieved_at))
        if self.rights != "synthetic_only":
            raise ValueError("synthetic fixture only")


@dataclass(frozen=True)
class FilingMetadata:
    transaction_id: str
    category: str
    type_code: str
    processed_on: date
    document_id: str | None
    page_digest: str
    has_annotations: bool
    has_associated_filings: bool
    known_at: datetime

    @property
    def public_at(self):
        # Processing date alone does not establish public availability.
        return None


@dataclass(frozen=True)
class FilingSnapshot:
    request: FilingRequest
    reported_total: int
    rows: tuple[FilingMetadata,...]
    page_digests: tuple[str,...]

    @property
    def returned_count(self):
        return len(self.rows)


def validate_fixture(request, pages):
    """Full returned-page count, not an atomic or complete historical register.

    Source self links bind every nonempty page to the requested company.
    Free text, description values, annotations and associated filing contents
    are not retained. ETags are per-resource and not cross-page vintage IDs.
    """
    if not isinstance(request,FilingRequest):
        raise ValueError("typed synthetic request required")
    if (type(pages) not in (tuple,list) or not 1 <= len(pages) <= MAX_PAGES
            or any(type(p) is not bytes or not 0 < len(p) <= MAX_PAGE_BYTES for p in pages)
            or sum(map(len,pages)) > MAX_BATCH_BYTES):
        raise ValueError("bounded fixture bytes required")
    common = None
    offsets, records = {}, {}
    for raw in pages:
        digest = sha256(raw).hexdigest()
        try:
            payload = json.loads(raw.decode("utf-8"),object_pairs_hook=_unique,parse_constant=_bad)
        except (UnicodeError,RecursionError,ValueError) as error:
            raise ValueError("invalid fixture JSON") from error
        if not isinstance(payload,dict) or payload.get("kind") != "filing-history":
            raise ValueError("unexpected filing-history resource")
        if payload.get("filing_history_status","filing-history-available") != "filing-history-available":
            raise ValueError("unavailable filing history")
        total = _int(payload.get("total_count"),0,MAX_ITEMS)
        limit = _int(payload.get("items_per_page"),1,MAX_PAGE_ITEMS)
        offset = _int(payload.get("start_index"),0,MAX_ITEMS)
        if (offset % limit or (total and offset >= total) or (not total and offset != 0)
                or (total+limit-1)//limit > MAX_PAGES):
            raise ValueError("invalid page offset or size")
        state = (total,limit)
        if common is None:
            common = state
        if common != state or offset in offsets:
            raise ValueError("mixed totals or repeated page")
        items = payload.get("items")
        if not isinstance(items,list) or len(items) != min(limit,total-offset):
            raise ValueError("missing or truncated items")
        offsets[offset] = digest
        for item in items:
            if not isinstance(item,dict):
                raise ValueError("invalid filing")
            tx = _token(item.get("transaction_id"),r"[A-Za-z0-9_-]{1,128}")
            if tx in records:
                raise ValueError("duplicate transaction")
            links = item.get("links")
            expected = f"/company/{request.company_number}/filing-history/{tx}"
            if not isinstance(links,dict) or links.get("self") != expected:
                raise ValueError("missing or mismatched filing self link")
            doc = links.get("document_metadata")
            if doc is not None:
                if not isinstance(doc,str) or not doc.startswith(DOC_PREFIX):
                    raise ValueError("unexpected document host")
                doc = _token(doc[len(DOC_PREFIX):],r"[A-Za-z0-9_-]{1,128}")
            day = _day(item.get("date"))
            if day > request.retrieved_at.date():
                raise ValueError("processing date beyond conservative UTC retrieval day")
            category = _token(item.get("category"),r"[a-z][a-z-]{0,63}")
            category = category if category in CATEGORIES else "unclassified"
            form = _token(item.get("type"),r"[A-Z0-9-]{1,32}")
            flags = []
            for field in ("annotations","associated_filings"):
                value = item.get(field,[])
                if not isinstance(value,list):
                    raise ValueError("invalid associated metadata shape")
                flags.append(bool(value))
            records[tx] = FilingMetadata(tx,category,form,day,doc,digest,*flags,request.retrieved_at)
    total,limit = common
    expected_offsets = set(range(0,total,limit)) if total else {0}
    if set(offsets) != expected_offsets or len(records) != total:
        raise ValueError("incomplete returned page set")
    return FilingSnapshot(request,total,tuple(records[k] for k in sorted(records)),
                          tuple(offsets[k] for k in sorted(offsets)))


def known_metadata(snapshot, *, as_of_known):
    """Local snapshot replay only; no public-as-of or content authorization."""
    known = _utc(as_of_known)
    if not isinstance(snapshot,FilingSnapshot) or snapshot.request.rights != "synthetic_only":
        raise ValueError("synthetic snapshot required")
    return snapshot.rows if known >= snapshot.request.retrieved_at else ()


def production_enabled():
    return False
