"""Synthetic-only Open DART English disclosure list integrity; no network or persistence."""
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import json
import re

from .economic_vintage_prep import _utc

KST = timezone(timedelta(hours=9))
MAX_PAGES = 40
MAX_PAGE_BYTES = 1_000_000
MAX_BATCH_BYTES = 8_000_000
MAX_ROWS = 4000
SOURCE = "https://engopendart.fss.or.kr/engapi/list.json"
GUIDE = "https://opendart.fss.or.kr/guide/detail.do?apiGrpCd=DE001&apiId=AE00001"
TERMS = "https://engopendart.fss.or.kr/intro/terms.do"
NOTES = frozenset("SKBNFCUW")
ERRORS = {
    "010": "authentication", "011": "authentication", "012": "ip_restricted",
    "014": "file_unavailable", "020": "quota", "021": "scope",
    "100": "invalid_parameters", "101": "access_restricted",
    "800": "maintenance", "900": "provider_error", "901": "account_expired",
}


class ProviderStop(ValueError):
    """Safe error category only; never echo raw provider messages or request URLs."""
    def __init__(self, category):
        self.category = category
        super().__init__(category)


def _digits(value, length):
    return isinstance(value, str) and re.fullmatch(r"[0-9]{"+str(length)+r"}", value) is not None


def _integer(value, low, high):
    if type(value) is not int or not low <= value <= high:
        raise ValueError("invalid pagination integer")
    return value


def _day(value):
    if not _digits(value, 8):
        raise ValueError("invalid filing date")
    return datetime.strptime(value, "%Y%m%d").date()


def _unique(pairs):
    result = {}
    for key, val in pairs:
        if key in result:
            raise ValueError("duplicate JSON key")
        result[key] = val
    return result


def _bad_constant(value):
    raise ValueError("invalid JSON constant")


@dataclass(frozen=True)
class FixtureQuery:
    start: date
    end: date
    retrieved_at: datetime
    corp_code: str | None = None
    page_count: int = 100
    last_reprt_at: str = "N"
    rights: str = "synthetic_only"

    def __post_init__(self):
        known = _utc(self.retrieved_at).astimezone(KST).date()
        if (type(self.start) is not date or type(self.end) is not date
                or not self.start <= self.end <= known
                or (self.end-self.start).days >= 90):
            raise ValueError("explicit bounded date window required")
        if self.corp_code is not None and not _digits(self.corp_code,8):
            raise ValueError("invalid corporation code")
        _integer(self.page_count,1,100)
        if self.last_reprt_at != "N" or self.rights != "synthetic_only":
            raise ValueError("all-report synthetic fixture required")


@dataclass(frozen=True)
class Filing:
    receipt: str
    corporation: str
    stock_code: str | None
    corporation_class: str
    filing_day: date
    notes: str
    amendment_marker: bool
    retrieved_at: datetime
    page_digest: str

    @property
    def stock_binding_status(self):
        # A returned stock code is only provider-reported snapshot metadata;
        # do not infer a canonical security or a historical listing assignment.
        return "provider_reported_unverified" if self.stock_code else "not_reported"

    @property
    def state(self):
        if "W" in self.notes:
            return "withdrawn_as_observed"
        if "U" in self.notes:
            return "superseded_as_observed"
        if self.amendment_marker:
            return "amendment_or_correction_unlinked"
        return "listed_unreviewed"

    @property
    def public_not_before(self):
        # Date-only evidence: next Korean calendar day, not an exact release.
        return datetime.combine(self.filing_day+timedelta(days=1),
                                datetime.min.time(),tzinfo=KST).astimezone(timezone.utc)


@dataclass(frozen=True)
class Snapshot:
    query: FixtureQuery
    rows: tuple[Filing, ...]
    page_digests: tuple[str, ...]
    status: str

    def visible_metadata(self, *, as_of_public, as_of_known):
        """No replay of later correction flags into earlier local or public views.

        Receipt date alone cannot date current notes. Require snapshot retrieval
        on both clocks; even then metadata is not document access clearance.
        """
        public, known = _utc(as_of_public), _utc(as_of_known)
        if self.query.retrieved_at > min(public,known):
            return ()
        return tuple(r for r in self.rows if r.public_not_before <= min(public,known))


def parse_fixture_pages(query, pages):
    """Complete returned query pages only; caller scope is not authenticated.

    Empty 013 is distinct from failure, and not proof no filing exists.
    Names, submitter names, raw titles and provider messages are not retained.
    """
    if not isinstance(query, FixtureQuery):
        raise ValueError("typed synthetic query required")
    if (type(pages) not in (tuple,list) or not 1 <= len(pages) <= MAX_PAGES
            or any(type(p) is not bytes or not 0 < len(p) <= MAX_PAGE_BYTES for p in pages)
            or sum(map(len,pages)) > MAX_BATCH_BYTES):
        raise ValueError("bounded response bytes required")
    hashes, rows, header = {}, {}, None
    known = _utc(query.retrieved_at)
    for raw in pages:
        digest = sha256(raw).hexdigest()
        try:
            payload = json.loads(raw.decode("utf-8"),object_pairs_hook=_unique,
                                 parse_constant=_bad_constant)
        except (ValueError, UnicodeError, RecursionError) as err:
            raise ValueError("invalid response JSON") from err
        if not isinstance(payload,dict):
            raise ValueError("invalid response envelope")
        status = payload.get("status")
        if not isinstance(status,str):
            raise ProviderStop("unknown_status")
        if status == "013":
            if (len(pages)!=1 or payload.get("list") not in (None,[])
                    or any(type(payload.get(k,0)) is not int or payload.get(k,0)!=0
                           for k in ("total_count","total_page"))):
                raise ValueError("inconsistent no-data response")
            return Snapshot(query,(),(digest,),"no_data_reported")
        if status != "000":
            raise ProviderStop(ERRORS.get(status,"unknown_status"))
        page = _integer(payload.get("page_no"),1,MAX_PAGES)
        limit = _integer(payload.get("page_count"),1,100)
        count = _integer(payload.get("total_count"),1,MAX_ROWS)
        page_total = _integer(payload.get("total_page"),1,MAX_PAGES)
        batch = payload.get("list")
        if (limit != query.page_count or page_total != (count+limit-1)//limit
                or page > page_total or not isinstance(batch,list)
                or len(batch)!=min(limit,count-(page-1)*limit)):
            raise ValueError("inconsistent pagination")
        h=(limit,count,page_total)
        if header is None:
            header=h
        if header!=h or page in hashes:
            raise ValueError("duplicate or mixed pages")
        hashes[page]=digest
        for row in batch:
            if not isinstance(row,dict):
                raise ValueError("invalid filing row")
            receipt,corp,stock,cls=(row.get(k) for k in ("rcept_no","corp_code","stock_code","corp_cls"))
            day=_day(row.get("rcept_dt"))
            note,title=row.get("rm"),row.get("report_nm")
            if (not _digits(receipt,14) or receipt in rows or not _digits(corp,8)
                    or (query.corp_code is not None and corp!=query.corp_code)
                    or not isinstance(cls,str) or cls not in ("Y","K","N","E")
                    or (stock != "" and not (isinstance(stock,str) and re.fullmatch(r"[A-Z0-9]{6}",stock)))
                    or not query.start<=day<=query.end
                    or not isinstance(note,str) or len(note)>16 or any(n not in NOTES for n in note)
                    or not isinstance(title,str) or not title.strip() or len(title)>1024):
                raise ValueError("invalid or out-of-scope filing")
            # Conservative synthetic contract only: receipt prefixes in these
            # fixtures must agree with the explicit date. This is not an
            # assertion about every real provider receipt-number convention.
            if _day(receipt[:8]) != day:
                raise ValueError("receipt date inconsistent with fixture")
            # Do not infer a parent or a filing category from translated titles.
            marker=title.lstrip().startswith(("[","［"))
            rows[receipt]=Filing(receipt,corp,stock or None,cls,day,note,marker,known,digest)
    if set(hashes)!=set(range(1,header[2]+1)) or len(rows)!=header[1]:
        raise ValueError("incomplete response")
    return Snapshot(query,tuple(rows[k] for k in sorted(rows)),
                    tuple(hashes[i] for i in sorted(hashes)),"complete_returned_pages")


def production_enabled():
    return False
