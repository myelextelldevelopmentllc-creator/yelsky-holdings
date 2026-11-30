"""Offline EDINET v2 metadata fixture parser; never a document authorization."""
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import json
import re

from .economic_vintage_prep import _utc

JST = timezone(timedelta(hours=9))
SPEC = "https://disclosure2dl.edinet-fsa.go.jp/guide/static/disclosure/download/ESE140206.pdf"
MAX_BYTES = 2_000_000
MAX_ROWS = 10_000
FORMATS = ("xbrlFlag", "pdfFlag", "attachDocFlag", "englishDocFlag", "csvFlag")


def _unique(pairs):
    out = {}
    for k, v in pairs:
        if k in out:
            raise ValueError("duplicate JSON key")
        out[k] = v
    return out


def _bad_constant(value):
    raise ValueError("invalid JSON constant")


def _code(row, key, pattern):
    if key not in row:
        raise ValueError("missing identifier field")
    value = row[key]
    if value is not None and (not isinstance(value, str) or not re.fullmatch(pattern, value)):
        raise ValueError("invalid identifier")
    return value


def _day(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError("invalid date")
    return date.fromisoformat(value)


def _minute(value):
    if value is None:
        return None
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}", value):
        raise ValueError("invalid JST minute")
    # Timestamp precision is a minute, not an exact public availability time.
    return datetime.strptime(value, "%Y-%m-%d %H:%M").replace(tzinfo=JST)


def _flag(row, key, choices):
    value = row.get(key)
    if not isinstance(value, str) or value not in choices:
        raise ValueError("unknown status or format flag")
    return value


@dataclass(frozen=True)
class Filing:
    sequence: int
    document_id: str
    parent_id: str | None
    filer_code: str | None
    security_code: str | None
    corporate_number: str | None
    fund_code: str | None
    issuer_code: str | None
    subject_code: str | None
    ordinance_code: str | None
    form_code: str | None
    document_type: str | None
    period_start: date | None
    period_end: date | None
    submitted_minute: datetime | None
    operated_minute: datetime | None
    withdrawal: str
    edit: str
    disclosure: str
    legal: str
    formats: tuple[bool, ...]
    file_date: date
    known_at: datetime
    page_digest: str

    @property
    def row_kind(self):
        if self.withdrawal == "1" or self.edit == "1" or self.disclosure in ("1", "3"):
            return "event"
        return "document_state"

    @property
    def classification(self):
        # Only the example verified in official spec section 3-1-6.
        return "annual_report" if self.document_type == "120" else "unclassified"

    @property
    def state(self):
        if self.withdrawal != "0":
            return "withdrawal"
        if self.disclosure in ("1", "2"):
            return "nonpublic"
        if self.legal == "0":
            return "unavailable_or_expired"
        if self.row_kind == "event":
            return "event_requires_refresh"
        if self.submitted_minute is None:
            return "unknown"
        return "listed_eligible"


@dataclass(frozen=True)
class DailySnapshot:
    file_date: date
    retrieved_at: datetime
    rows: tuple[Filing, ...]
    digest: str
    rights: str = "synthetic_only"


def parse_fixture(raw, *, file_date, retrieved_at, rights="synthetic_only"):
    """Read type-2 list envelope; do not read names, descriptions or content."""
    known = _utc(retrieved_at)
    if rights != "synthetic_only" or type(file_date) is not date:
        raise ValueError("synthetic fixture and explicit list date required")
    if file_date > known.astimezone(JST).date():
        raise ValueError("future list date")
    if type(raw) is not bytes or not 0 < len(raw) <= MAX_BYTES:
        raise ValueError("bounded bytes required")
    try:
        payload = json.loads(raw.decode("utf-8"), object_pairs_hook=_unique,
                             parse_constant=_bad_constant)
    except (UnicodeError, RecursionError, ValueError) as error:
        raise ValueError("invalid fixture JSON") from error
    if not isinstance(payload, dict) or not isinstance(payload.get("metadata"), dict):
        raise ValueError("invalid envelope")
    meta = payload["metadata"]
    if (meta.get("status") != "200" or not isinstance(meta.get("parameter"), dict)
            or meta["parameter"].get("type") != "2"
            or meta["parameter"].get("date") != file_date.isoformat()
            or not isinstance(meta.get("resultset"), dict)):
        raise ValueError("unexpected list request or provider status")
    rows = payload.get("results")
    count = meta["resultset"].get("count")
    if (type(count) is not int or not 0 <= count <= MAX_ROWS
            or not isinstance(rows, list) or len(rows) != count):
        raise ValueError("incomplete or oversized result set")
    digest = sha256(raw).hexdigest()
    seen, parsed = set(), []
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("invalid row")
        seq = row.get("seqNumber")
        doc = _code(row, "docID", r"S[A-Z0-9]{7}")
        parent = _code(row, "parentDocID", r"S[A-Z0-9]{7}")
        if type(seq) is not int or seq < 1 or seq in seen or doc is None or parent == doc:
            raise ValueError("invalid sequence or document reference")
        seen.add(seq)
        submitted = _minute(row["submitDateTime"]) if "submitDateTime" in row else None
        operated = _minute(row["opeDateTime"]) if "opeDateTime" in row else None
        if any(t is not None and t.astimezone(timezone.utc) > known for t in (submitted, operated)):
            raise ValueError("event after retrieval")
        start = _day(row["periodStart"]) if row.get("periodStart") is not None else None
        end = _day(row["periodEnd"]) if row.get("periodEnd") is not None else None
        if start is not None and end is not None and start > end:
            raise ValueError("inverted reporting period")
        parsed.append(Filing(seq, doc, parent,
            _code(row,"edinetCode",r"E[0-9]{5}"),
            _code(row,"secCode",r"[A-Z0-9]{5}"),
            _code(row,"JCN",r"[0-9]{13}"),
            _code(row,"fundCode",r"G[0-9]{5}"),
            _code(row,"issuerEdinetCode",r"E[0-9]{5}"),
            _code(row,"subjectEdinetCode",r"E[0-9]{5}"),
            _code(row,"ordinanceCode",r"[0-9]{3}"),
            _code(row,"formCode",r"[A-Z0-9]{6}"),
            _code(row,"docTypeCode",r"[0-9]{3}"),
            start,end,submitted,operated,
            _flag(row,"withdrawalStatus",("0","1","2")),
            _flag(row,"docInfoEditStatus",("0","1","2")),
            _flag(row,"disclosureStatus",("0","1","2","3")),
            _flag(row,"legalStatus",("0","1","2")),
            tuple(_flag(row,f,("0","1")) == "1" for f in FORMATS),
            file_date,known,digest))
    return DailySnapshot(file_date,known,tuple(sorted(parsed,key=lambda r:r.sequence)),digest)


def fixture_format_eligible(snapshot, document_id, mode, *, as_of_public, as_of_known):
    """Conservative snapshot-only candidate check; never permission to fetch or serve.

    Refuse event rows, duplicates for the same document, future snapshots, stale
    snapshots, and known parent blocks. Absence of parent evidence is not clearance.
    """
    public, known = _utc(as_of_public), _utc(as_of_known)
    if not isinstance(snapshot, DailySnapshot) or snapshot.rights != "synthetic_only":
        raise ValueError("synthetic snapshot required")
    if type(mode) is not int or not 1 <= mode <= 5:
        raise ValueError("unknown document mode")
    if not snapshot.retrieved_at <= min(public, known) <= max(public, known):
        return False
    if max(public, known) - snapshot.retrieved_at > timedelta(hours=24):
        return False
    def check(doc, visited):
        if doc in visited:
            return False
        matches = [r for r in snapshot.rows if r.document_id == doc]
        if len(matches) != 1:
            return False
        r = matches[0]
        if (r.state != "listed_eligible" or r.row_kind != "document_state"
                or r.submitted_minute + timedelta(minutes=1) > min(public,known)):
            return False
        if any(e.withdrawal == "1" and e.parent_id == doc for e in snapshot.rows):
            return False
        if r.parent_id is not None and not check(r.parent_id, visited | {doc}):
            return False
        return True
    if not check(document_id,set()):
        return False
    r = next(r for r in snapshot.rows if r.document_id == document_id)
    return r.formats[mode-1]
