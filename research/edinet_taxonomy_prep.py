"""Offline EDINET taxonomy evidence and synthetic XML structural inspection.

No taxonomy artifacts, provider calls, document contents, external resolution,
financial extraction or production authorization.
"""
from dataclasses import dataclass
from datetime import date, datetime, timezone
from hashlib import sha256
from xml.parsers import expat

from .economic_vintage_prep import _utc

NOTICE = "https://www.fsa.go.jp/search/20251111.html"
LEGAL = "https://www.fsa.go.jp/search/EDINET_Taxonomy_Legal_Statement.html"
INDEX = "https://disclosure2dl.edinet-fsa.go.jp/guide/static/disclosure/WEEK0060.html"
# Date-only publisher evidence: conservative next UTC day, not exact publication.
PUBLIC_BOUND = datetime(2025,11,12,tzinfo=timezone.utc)
REVIEW_BOUND = datetime(2026,12,1,tzinfo=timezone.utc)


@dataclass(frozen=True)
class Applicability:
    category: str
    date_basis: str
    starts_on: date
    edition: str = "2026"
    source: str = NOTICE
    locator: str = "Section 2, application timing"


# Facts from the final 2026 publication notice, not copied taxonomy definitions.
RULES = (
    Applicability("annual_report","period_end",date(2026,3,31)),
    Applicability("semiannual_report","period_start",date(2026,4,1)),
    Applicability("securities_registration","latest_financial_period_end",date(2026,3,31)),
    Applicability("tender_offer","public_announcement",date(2026,5,1)),
    Applicability("tender_opinion","public_announcement",date(2026,5,1)),
    Applicability("tender_withdrawal","public_announcement",date(2026,5,1)),
    Applicability("tender_result","public_announcement",date(2026,5,1)),
    Applicability("large_shareholding","filing_trigger",date(2026,5,1)),
    Applicability("issuance_registration","submission",date(2026,4,1)),
)


def applicability_evidence(category, date_basis, effective_date, *, as_of_public, as_of_known):
    """Returns evidence and boundary status, not selection of a valid taxonomy.

    A later release, exceptions, actual instance schema refs and amendments
    may change applicability. Never infer the latest version or prior edition.
    """
    public, known = _utc(as_of_public), _utc(as_of_known)
    if type(effective_date) is not date:
        raise ValueError("date required")
    if public < PUBLIC_BOUND or known < REVIEW_BOUND:
        return "unknown", None
    rule = next((r for r in RULES if r.category == category and r.date_basis == date_basis),None)
    if rule is None:
        return "unknown", None
    return ("on_or_after_reviewed_boundary" if effective_date >= rule.starts_on
            else "before_reviewed_boundary"), rule


def taxonomy_production_enabled():
    """No runtime taxonomy package, reuse entitlement or canonical integration."""
    return False


MAX_XML_BYTES = 2_000_000
MAX_DEPTH = 64
MAX_ELEMENTS = 50_000
MAX_ATTRIBUTES = 64
MAX_TEXT = 1_000_000
MAX_NAME = 512
MAX_ATTRIBUTE_VALUE = 8192
MAX_NAMESPACES = 256
ROOT = "http://www.xbrl.org/2003/instance|xbrl"
XINCLUDE = "http://www.w3.org/2001/XInclude|"


@dataclass(frozen=True)
class XmlInspection:
    sha256: str
    elements: int
    max_depth: int
    text_characters: int
    namespace_declarations: int
    rights: str = "synthetic_only"


def inspect_fixture_xbrl(raw, *, rights="synthetic_only"):
    """Structural preflight only: no XBRL validation, facts or reference resolution."""
    if rights != "synthetic_only" or type(raw) is not bytes or not 0 < len(raw) <= MAX_XML_BYTES:
        raise ValueError("bounded synthetic XML bytes required")
    try:
        raw.decode("utf-8",errors="strict")
    except UnicodeError as error:
        raise ValueError("UTF-8 XML required") from error
    if b"\x00" in raw:
        raise ValueError("NUL or non-UTF-8 XML")
    parser = expat.ParserCreate(namespace_separator="|")
    depth = elements = max_depth = text = namespaces = 0

    def reject(*args):
        raise ValueError("unsafe XML construct")

    def declaration(version, encoding, standalone):
        if version != "1.0" or (encoding is not None and encoding.lower() != "utf-8"):
            raise ValueError("unsupported XML declaration")

    def ns(prefix, uri):
        nonlocal namespaces
        namespaces += 1
        if (namespaces > MAX_NAMESPACES or len(prefix or "") > MAX_NAME
                or len(uri or "") > MAX_NAME):
            raise ValueError("namespace limit")

    def start(name, attrs):
        nonlocal depth, elements, max_depth
        depth += 1
        elements += 1
        max_depth = max(max_depth,depth)
        if (depth > MAX_DEPTH or elements > MAX_ELEMENTS or len(name) > MAX_NAME
                or len(attrs) > MAX_ATTRIBUTES or name.startswith(XINCLUDE)
                or any(len(k)>MAX_NAME or len(v)>MAX_ATTRIBUTE_VALUE for k,v in attrs.items())):
            raise ValueError("XML structure limit")
        if depth == 1 and name != ROOT:
            raise ValueError("expected XBRL instance root")

    def end(name):
        nonlocal depth
        depth -= 1

    def chars(value):
        nonlocal text
        text += len(value)
        if text > MAX_TEXT:
            raise ValueError("XML text limit")

    parser.XmlDeclHandler = declaration
    parser.StartNamespaceDeclHandler = ns
    parser.StartElementHandler = start
    parser.EndElementHandler = end
    parser.CharacterDataHandler = chars
    parser.StartDoctypeDeclHandler = reject
    parser.EntityDeclHandler = reject
    parser.ExternalEntityRefHandler = reject
    parser.SkippedEntityHandler = reject
    parser.ProcessingInstructionHandler = reject
    parser.SetParamEntityParsing(expat.XML_PARAM_ENTITY_PARSING_NEVER)
    try:
        parser.Parse(raw,True)
    except expat.ExpatError as error:
        raise ValueError("invalid XML") from error
    if not elements or depth:
        raise ValueError("incomplete XML")
    return XmlInspection(sha256(raw).hexdigest(),elements,max_depth,text,namespaces)
