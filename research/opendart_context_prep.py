"""Offline Open DART source-identity and major-account fixture validation.

No ZIP extraction, live access, canonical identity assignment, or financial normalization.
"""
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from hashlib import sha256
import json
import re
from xml.etree import ElementTree as ET

KST = timezone(timedelta(hours=9))
MAX_BYTES = 2_000_000
MAX_ROWS = 10_000
CODES = frozenset(("11011", "11012", "11013", "11014"))
MASTER_GUIDE = "https://engopendart.fss.or.kr/guide/detail.do?apiGrpCd=DE001&apiId=AE00004"
ACCOUNT_GUIDE = "https://engopendart.fss.or.kr/guide/detail.do?apiGrpCd=DE003&apiId=AE00034"


def _clock(value):
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise ValueError("aware timestamp required")
    return value.astimezone(timezone.utc)


def _match(value, pattern):
    return isinstance(value, str) and re.fullmatch(pattern, value) is not None


def _date(value, pattern, fmt):
    if not _match(value, pattern):
        raise ValueError("invalid date field")
    return datetime.strptime(value, fmt).date()


def _raw(raw, rights):
    if rights != "synthetic_only" or type(raw) is not bytes or not 0 < len(raw) <= MAX_BYTES:
        raise ValueError("bounded synthetic fixture required")
    return sha256(raw).hexdigest()


@dataclass(frozen=True)
class Corporation:
    corp_code: str
    stock_code: str | None
    modified_day: date


@dataclass(frozen=True)
class MasterSnapshot:
    rows: tuple[Corporation, ...]
    retrieved_at: datetime
    digest: str

    def lookup(self, stock_code, *, as_of_public, as_of_known):
        """Return only an unambiguous snapshot association, never historical listing."""
        if not _match(stock_code, r"[0-9]{6}"):
            raise ValueError("invalid stock code")
        if self.retrieved_at > min(_clock(as_of_public), _clock(as_of_known)):
            return None
        matches = [row for row in self.rows if row.stock_code == stock_code]
        return matches[0] if len(matches) == 1 else None


def parse_master_fixture(raw, *, retrieved_at, rights="synthetic_only"):
    """Accept bounded *already unpacked* synthetic XML, not downloaded archives."""
    digest = _raw(raw, rights)
    known = _clock(retrieved_at)
    try:
        text = raw.decode("utf-8-sig")
        if re.search(r"<!\s*(?:DOCTYPE|ENTITY)|\x00", text, re.I):
            raise ValueError("unsafe XML")
        root = ET.fromstring(text)
    except (UnicodeError, ET.ParseError) as error:
        raise ValueError("invalid master XML") from error
    if root.tag != "result" or root.attrib or not 1 <= len(root) <= MAX_ROWS:
        raise ValueError("invalid master envelope")
    rows = {}
    for node in root:
        if node.tag != "list" or node.attrib or len(node) not in (4,5):
            raise ValueError("invalid master row")
        fields = {}
        for child in node:
            if child.tag in fields or child.attrib or len(child):
                raise ValueError("invalid master field")
            fields[child.tag] = (child.text or "").strip()
        if set(fields) not in ({"corp_code","corp_name","stock_code","modify_date"},
                               {"corp_code","corp_name","corp_eng_name","stock_code","modify_date"}):
            raise ValueError("unknown master fields")
        corp, stock = fields["corp_code"], fields["stock_code"]
        day = _date(fields["modify_date"],r"[0-9]{8}","%Y%m%d")
        if (not _match(corp,r"[0-9]{8}") or corp in rows
                or not fields["corp_name"] or (stock and not _match(stock,r"[0-9]{6}"))
                or day > known.astimezone(KST).date()):
            raise ValueError("invalid or duplicate corporation")
        rows[corp] = Corporation(corp, stock or None, day)
    return MasterSnapshot(tuple(rows[k] for k in sorted(rows)),known,digest)


def _unique(pairs):
    out = {}
    for key,value in pairs:
        if key in out:
            raise ValueError("duplicate JSON key")
        out[key] = value
    return out


def _constant(value):
    raise ValueError("nonfinite JSON constant")


def _amount(value):
    if value in ("", "-"):
        return None
    if not _match(value,r"-?(?:[0-9]{1,30}|[0-9]{1,3}(?:,[0-9]{3}){1,9})(?:\.[0-9]{1,12})?"):
        raise ValueError("invalid source amount")
    return Decimal(value.replace(",",""))


@dataclass(frozen=True)
class Account:
    receipt: str
    stock_code: str
    snapshot_corporation: str
    year: str
    report: str
    scope: str
    statement: str
    source_account: str
    period_text: str
    currency: str
    current_amount: Decimal | None
    cumulative_amount: Decimal | None
    retrieved_at: datetime
    digest: str
    receipt_prefix_day: date
    master_digest: str
    master_retrieved_at: datetime
    request_scope: tuple[tuple[str, str], ...]

    @property
    def corporation(self):
        """Verified receipt-time filer is unknown; never promote the snapshot candidate."""
        return None

    @property
    def binding_status(self):
        return "snapshot_candidate_unverified"

    @property
    def source_key(self):
        return (self.stock_code,self.receipt,self.year,self.report,self.scope,
                self.statement,self.source_account,self.period_text,self.currency)


def parse_accounts_fixture(raw, master, *, year, report, stocks, corporations, retrieved_at,
                           rights="synthetic_only"):
    """Validate a bounded major-accounts response against an explicit snapshot scope.

    The returned rows have no canonical concepts, historical publication times,
    unit-scale conversion or quarter derivation. Raw period labels are not parsed
    as fiscal dates; no cross-row arithmetic is authorized. Corporations are
    the explicit request codes paired with expected stock codes, not proof of
    historical identity. Require at least one row for every requested pair;
    this is response-scope coverage, not financial-statement completeness.
    """
    digest = _raw(raw,rights)
    known = _clock(retrieved_at)
    if (not isinstance(master,MasterSnapshot) or master.retrieved_at > known
            or known-master.retrieved_at > timedelta(hours=24)
            or not _match(year,r"[0-9]{4}") or not 2015<=int(year)<=known.astimezone(KST).year
            or not isinstance(report,str) or report not in CODES
            or type(stocks) is not tuple or not 1<=len(stocks)<=100
            or any(not _match(s,r"[0-9]{6}") for s in stocks) or len(set(stocks))!=len(stocks)
            or type(corporations) is not tuple or len(corporations)!=len(stocks)
            or any(not _match(c,r"[0-9]{8}") for c in corporations)
            or len(set(corporations))!=len(corporations)):
        raise ValueError("invalid fixture scope")
    associations = {s:master.lookup(s,as_of_public=known,as_of_known=known) for s in stocks}
    request_scope = tuple(sorted(zip(stocks, corporations)))
    if any(associations[stock] is None or associations[stock].corp_code != corp
           for stock,corp in request_scope):
        raise ValueError("ambiguous, absent or mismatched request association")
    try:
        obj=json.loads(raw.decode("utf-8"),object_pairs_hook=_unique,parse_constant=_constant)
    except (UnicodeError,RecursionError,ValueError) as error:
        raise ValueError("invalid response JSON") from error
    if not isinstance(obj,dict) or obj.get("status")!="000":
        raise ValueError("provider response not successful")
    batch=obj.get("list")
    if type(batch) is not list or not 1<=len(batch)<=MAX_ROWS:
        raise ValueError("invalid result size")
    out={}
    receipt_stocks={}
    observed_stocks=set()
    for row in batch:
        if not isinstance(row,dict):
            raise ValueError("invalid account row")
        receipt,stock,scope,statement,label,period,currency=(row.get(k) for k in (
            "rcept_no","stock_code","fs_div","sj_div","account_nm","thstrm_dt","currency"))
        if (not _match(receipt,r"[0-9]{14}") or not _match(stock,r"[0-9]{6}")
                or stock not in associations or row.get("bsns_year")!=year
                or row.get("reprt_code")!=report or scope not in ("CFS","OFS")
                or statement not in ("BS","IS") or not _match(currency,r"[A-Z]{3}")
                or not isinstance(label,str) or not label.strip() or len(label)>256
                or not isinstance(period,str) or not period.strip() or len(period)>128
                or "thstrm_amount" not in row):
            raise ValueError("invalid source context")
        candidate=associations[stock].corp_code
        if "corp_code" in row and row["corp_code"] != candidate:
            raise ValueError("response corporation contradicts request scope")
        if receipt_stocks.setdefault(receipt,stock)!=stock:
            raise ValueError("receipt attributed to multiple stock codes")
        observed_stocks.add(stock)
        receipt_day=_date(receipt[:8],r"[0-9]{8}","%Y%m%d")
        if receipt_day>known.astimezone(KST).date():
            raise ValueError("future receipt")
        current=_amount(row["thstrm_amount"])
        cumulative=_amount(row.get("thstrm_add_amount",""))
        if statement=="BS" and cumulative is not None:
            raise ValueError("cumulative balance-sheet amount")
        fact=Account(receipt,stock,candidate,year,report,scope,
                     statement,label,period,currency,current,cumulative,known,digest,
                     receipt_day,master.digest,master.retrieved_at,request_scope)
        if fact.source_key in out:
            raise ValueError("ambiguous duplicate source account")
        out[fact.source_key]=fact
    if observed_stocks != set(stocks):
        raise ValueError("incomplete requested corporation coverage")
    return tuple(out[k] for k in sorted(out))


def production_enabled():
    return False
