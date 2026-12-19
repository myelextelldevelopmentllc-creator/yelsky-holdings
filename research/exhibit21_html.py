"""Bounded offline Exhibit 21 HTML table intake; no network or file writes.

Only an explicitly reviewed table with exact supported headings is accepted.
Output is an ephemeral name/jurisdiction review queue, not resolved identities.
"""
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit
from html.parser import HTMLParser
from .relationship_evidence import required

MAX_BYTES=1_000_000
MAX_ROWS=1000
NAME_HEADERS={"name of subsidiary","subsidiary name","name of subsidiaries","subsidiary"}
JUR_HEADERS={"jurisdiction of incorporation","jurisdiction of organization","jurisdiction",
             "state or country of incorporation","jurisdiction of formation"}
FORBIDDEN={"script","style","iframe","object","embed","template","svg","math","form","input","textarea","noscript","details","head","dialog"}
INLINE={"a","span","div","p","b","strong","i","em","u","font","br","small","sup","sub"}
VOID={"area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"}


def _ambiguous(tag, attrs):
    attributes = dict(attrs)
    # No CSS interpreter: defer styled or presentation-dependent selected
    # markup to manual review, including inherited zero-font/clipping rules.
    presentation = {"style", "class", "size", "color", "bgcolor", "width", "height"}
    return (len(attributes) != len(attrs) or tag in FORBIDDEN or
            bool(presentation & attributes.keys()) or
            any(k in attributes for k in ("hidden", "aria-hidden", "inert")))


def row_fingerprint(binding):
    """Content identity, not an authenticated receipt."""
    return sha256(json.dumps(binding,sort_keys=True,separators=(",",":"),
                            ensure_ascii=True).encode()).hexdigest()


def _norm(text):
    return " ".join(text.split())


class _Table(HTMLParser):
    def __init__(self,index):
        super().__init__(convert_charrefs=True)
        self.index=index
        self.count=0
        self.active=False
        self.found=False
        self.closed=False
        self.row=None
        self.cell=None
        self.cell_tag=None
        self.rows=[]
        self.stack=[]

    def handle_starttag(self,tag,attrs):
        # Document-wide CSS or executable markup can affect the selected table
        # even when it occurs after the closing tag. Do not render or interpret it.
        attributes = dict(attrs)
        stylesheet = any(k == "rel" and "stylesheet" in (v or "").casefold().split()
                         for k, v in attrs)
        if (tag in ("style", "script") or
                (tag == "link" and stylesheet) or
                any(k.startswith("on") for k in attributes)):
            raise ValueError("document_visibility_requires_manual_review")
        if self.closed:
            return
        if tag=="table" and self.count+1==self.index:
            if any(t=="table" or _ambiguous(t,a) for t,a in self.stack):
                raise ValueError("ambiguous_table_ancestor")
        if self.active or (tag=="table" and self.count+1==self.index):
            if _ambiguous(tag,attrs):
                raise ValueError("unsupported_table_markup")
        if self.active:
            parent = self.stack[-1][0] if self.stack else None
            allowed = (tag in ("thead","tbody","tfoot","colgroup") and parent=="table" or
                       tag=="col" and parent=="colgroup" or
                       tag=="tr" and parent in ("table","thead","tbody","tfoot") or
                       tag in ("td","th") and parent=="tr" or
                       tag in INLINE and parent in ({"td","th"}|INLINE))
            if not allowed:
                raise ValueError("invalid_table_structure")
        if tag not in VOID:
            self.stack.append((tag,attrs))
        if tag=="table":
            if self.active:
                raise ValueError("nested_table")
            self.count+=1
            if self.count==self.index:
                self.active=True
                self.found=True
        if not self.active:
            return
        attributes=dict(attrs)
        if tag=="tr":
            if self.row is not None:
                raise ValueError("invalid_table_structure")
            self.row=[]
        elif tag in ("td","th"):
            if self.row is None or self.cell is not None or any(attributes.get(k,"1")!="1" for k in ("rowspan","colspan")):
                raise ValueError("unsupported_table_cell")
            self.cell=[]
            self.cell_tag=tag
        elif tag in INLINE:
            if self.cell is None:
                raise ValueError("invalid_inline_markup")
            if tag=="br":
                self.cell.append(" ")
        elif tag not in ("table","thead","tbody","tfoot","colgroup","col"):
            raise ValueError("unsupported_table_markup")

    def handle_pi(self, data):
        if data.lstrip().casefold().startswith("xml-stylesheet"):
            raise ValueError("document_visibility_requires_manual_review")

    def handle_startendtag(self,tag,attrs):
        self.handle_starttag(tag,attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self,tag):
        if self.closed:
            return
        if tag in VOID or not self.stack or self.stack[-1][0]!=tag:
            raise ValueError("invalid_table_structure")
        self.stack.pop()
        if not self.active:
            return
        if tag in ("td","th"):
            if self.cell is None or tag!=self.cell_tag:
                raise ValueError("invalid_table_structure")
            self.row.append(_norm("".join(self.cell)))
            self.cell=None
            self.cell_tag=None
            if len(self.row)>2:
                raise ValueError("unsupported_table_columns")
        elif tag=="tr":
            if self.row is None or self.cell is not None:
                raise ValueError("invalid_table_structure")
            if self.row:
                self.rows.append(self.row)
                if len(self.rows)>MAX_ROWS+1:
                    raise ValueError("table_row_limit")
            self.row=None
        elif tag=="table":
            if self.row is not None or self.cell is not None:
                raise ValueError("invalid_table_structure")
            self.active=False
            self.closed=True

    def handle_data(self,data):
        if self.active:
            if self.cell is not None:
                if sum(map(len,self.cell))+len(data)>500:
                    raise ValueError("table_cell_limit")
                self.cell.append(data)
            elif data.strip():
                raise ValueError("unexpected_table_text")


def archive_issuer(url):
    """Validate raw SEC URL before urlsplit can normalize whitespace/C0."""
    required(url)
    if any(c.isspace() or ord(c)<32 or ord(c)==127 for c in url):
        raise ValueError("invalid_sec_archive_url")
    p=urlsplit(url)
    m=re.fullmatch(r"/Archives/edgar/data/([0-9]{1,10})/[0-9]{18}/[A-Za-z0-9_.-]+\.(?:htm|html|txt)",p.path)
    if p.scheme!="https" or p.netloc!="www.sec.gov" or p.query or p.fragment or not m:
        raise ValueError("invalid_sec_archive_url")
    return m.group(1).zfill(10)


def parse(html,*,url,rights_reference,table_index,permission):
    """Exact-byte approval, 1-based table index, strict UTF-8 input.

    No claims about source completeness or visual rendering. Operator must
    verify document type, table scope and rights; do not persist raw HTML.
    """
    required(url,rights_reference)
    archive_issuer(url)
    if type(html) is not bytes or not 0<len(html)<=MAX_BYTES:
        raise ValueError("invalid_html_size")
    if type(table_index) is not int or not 1<=table_index<=100:
        raise ValueError("invalid_table_index")
    fingerprint=sha256(html).hexdigest()
    fields={"url","rights_reference","document_sha256","table_index",
            "local_analysis_permitted","derived_metadata_permitted","exhibit_scope_reviewed"}
    if (not isinstance(permission,dict) or set(permission)!=fields or
            permission["url"]!=url or permission["rights_reference"]!=rights_reference or
            permission["document_sha256"]!=fingerprint or type(permission["table_index"]) is not int or permission["table_index"]!=table_index or
            any(permission[k] is not True for k in ("local_analysis_permitted","derived_metadata_permitted","exhibit_scope_reviewed"))):
        raise ValueError("exact_document_permission_required")
    reader=_Table(table_index)
    reader.feed(html.decode("utf-8","strict"))
    reader.close()
    if not reader.found or not reader.closed or not reader.rows:
        raise ValueError("selected_table_not_complete")
    header=[s.casefold() for s in reader.rows[0]]
    if len(header)!=2 or sum(s in NAME_HEADERS for s in header)!=1 or sum(s in JUR_HEADERS for s in header)!=1:
        raise ValueError("unsupported_table_headings")
    ni=next(i for i,s in enumerate(header) if s in NAME_HEADERS)
    ji=1-ni
    rows=[]
    for i,row in enumerate(reader.rows[1:],start=2):
        if len(row)!=2 or not row[ni] or not row[ji]:
            raise ValueError("unsupported_table_row")
        rows.append(dict(locator=f"table {table_index}, row {i}",legal_name=row[ni],
                         jurisdiction=row[ji],node_id=None,identity_review_reference=None,
                         status="pending_identity"))
    return dict(document_sha256=fingerprint,source_url=url,table_index=table_index,
                rights_reference=rights_reference,rows=rows,complete_group=None)


def bind_rows(parsed,bindings):
    """Bind exact reviewed row locators, never infer identity from names.

    The operator verifies each binding against the original document and
    historical identity. Unmapped rows remain pending for prepare().
    """
    if not isinstance(bindings,dict):
        raise ValueError("invalid_identity_bindings")
    if not set(bindings)<={r["locator"] for r in parsed["rows"]}:
        raise ValueError("unknown_row_locator")
    result=[]
    for row in parsed["rows"]:
        b=bindings.get(row["locator"])
        if b is not None:
            expected=dict(legal_name=row["legal_name"],jurisdiction=row["jurisdiction"],
                          document_sha256=parsed["document_sha256"],source_url=parsed["source_url"],
                          rights_reference=parsed["rights_reference"],table_index=parsed["table_index"],
                          locator=row["locator"])
            if (not isinstance(b,dict) or set(b)!=set(expected)|{"node_id","identity_review_reference"}
                    or type(b["table_index"]) is not int or any(b[k]!=value for k,value in expected.items())):
                raise ValueError("identity_binding_mismatch")
            required(b["node_id"],b["identity_review_reference"])
        binding=dict(locator=row["locator"],jurisdiction=row["jurisdiction"],
                     legal_name=row["legal_name"],node_id=b["node_id"] if b else None,
                     identity_review_reference=b["identity_review_reference"] if b else None,
                     source_url=parsed["source_url"],rights_reference=parsed["rights_reference"],
                     document_sha256=parsed["document_sha256"],table_index=parsed["table_index"])
        result.append(dict(locator=binding["locator"],jurisdiction=binding["jurisdiction"],
                           node_id=binding["node_id"],
                           identity_review_reference=binding["identity_review_reference"],
                           exact_binding=binding,binding_sha256=row_fingerprint(binding)))
    return result
