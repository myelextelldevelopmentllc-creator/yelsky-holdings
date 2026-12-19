"""YEL-ATLAS-075. Synthetic, internal-only capacity auction comparisons.

The fixture contract covers annual delivery beginning June 1 in Eastern time.
It is not a PJM feed schema. No provider, storage, rendering or export path.
Each vintage is a full snapshot, never a patch on the previous release.
"""
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from decimal import Context, Decimal
import re
from zoneinfo import ZoneInfo


def _identifier(*values):
    for value in values:
        if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,95}", value):
            raise ValueError("explicit fixture identifier required")


def _utc(instant):
    if not isinstance(instant, datetime) or instant.utcoffset() is None:
        raise ValueError("timezone-aware timestamp required")
    try:
        utc = instant.astimezone(timezone.utc)
        if utc.astimezone(instant.tzinfo).replace(tzinfo=None) != instant.replace(tzinfo=None):
            raise ValueError("nonexistent local time")
        return utc
    except OverflowError as exc:
        raise ValueError("timestamp out of range") from exc


@dataclass(frozen=True)
class AuctionVintage:
    auction_id: str
    auction_kind: str
    delivery_year: int
    closed_at: datetime
    vintage_id: str
    released_at: datetime
    known_at: datetime
    evidence_id: str
    digest: str
    source: str = "synthetic"
    rights: str = "synthetic_internal_only"

    def __post_init__(self):
        _identifier(self.auction_id, self.auction_kind, self.vintage_id, self.evidence_id)
        if self.source != "synthetic" or self.rights != "synthetic_internal_only":
            raise ValueError("internal synthetic fixtures only")
        if not isinstance(self.digest, str) or not re.fullmatch("[0-9a-f]{64}", self.digest):
            raise ValueError("fixture evidence digest required")
        if type(self.delivery_year) is not int or not 1 <= self.delivery_year < 9999:
            raise ValueError("invalid delivery year")
        for field in ("closed_at", "released_at", "known_at"):
            object.__setattr__(self, field, _utc(getattr(self, field)))
        if not self.closed_at <= self.released_at <= self.known_at:
            raise ValueError("inconsistent auction or vintage dates")
        opens = datetime(self.delivery_year, 6, 1, tzinfo=ZoneInfo("America/New_York"))
        if self.closed_at >= opens:
            raise ValueError("fixture auction must close before delivery")

    @property
    def delivery(self):
        """Eastern calendar dates, end exclusive. No assumed 365-day conversion."""
        return date(self.delivery_year, 6, 1), date(self.delivery_year + 1, 6, 1)


@dataclass(frozen=True)
class Market:
    zone: str
    zone_version: str
    product: str
    capacity_basis: str
    measure: str
    unit: str

    def __post_init__(self):
        _identifier(self.zone, self.zone_version, self.product, self.capacity_basis, self.measure)
        if self.capacity_basis not in ("UCAP", "ICAP"):
            raise ValueError("explicit capacity basis required")
        if (self.measure, self.unit) not in (("clearing_price", "USD/MW-day"), ("cleared_capacity", "MW")):
            raise ValueError("invalid clearing measure or unit")


@dataclass(frozen=True, repr=False)
class Clearing:
    vintage: AuctionVintage
    market: Market
    record_id: str
    value: Decimal | None
    missing_reason: str | None = None

    def __post_init__(self):
        if not isinstance(self.vintage, AuctionVintage) or not isinstance(self.market, Market):
            raise ValueError("vintage and market required")
        _identifier(self.record_id)
        if self.value is None:
            _identifier(self.missing_reason)
            return
        if (not isinstance(self.value, Decimal) or not self.value.is_finite()
                or self.value < 0 or self.missing_reason is not None):
            raise ValueError("nonnegative Decimal or explicit missingness required")
        # Bound fixture scale so subtraction is exact even with a low caller precision.
        if not -12 <= self.value.as_tuple().exponent <= 18 or self.value.adjusted() >= 18:
            raise ValueError("fixture amount outside supported precision")


@dataclass(frozen=True, repr=False)
class Comparison:
    earlier: Clearing
    later: Clearing
    axis: str
    delta: Decimal | None
    public_cutoff: datetime
    knowledge_cutoff: datetime
    rights: str = field(default="synthetic_internal_only", init=False)


class AuctionBook:
    """An immutable set of complete editions, with scoped source record IDs."""

    def __init__(self, rows):
        self._editions = {}
        self._cells = {}
        auctions, releases, documents, records = {}, {}, {}, set()
        for row in rows:
            if not isinstance(row, Clearing):
                raise ValueError("clearing required")
            v = row.vintage
            edition = v.auction_id, v.vintage_id
            identity = v.auction_kind, v.delivery_year, v.closed_at
            if auctions.setdefault(v.auction_id, identity) != identity:
                raise ValueError("conflicting auction identity")
            if self._editions.setdefault(edition, v) != v:
                raise ValueError("conflicting vintage metadata")
            if releases.setdefault((v.auction_id, v.released_at), edition) != edition:
                raise ValueError("ambiguous release instant")
            if documents.setdefault(v.evidence_id, v.digest) != v.digest:
                raise ValueError("conflicting evidence digest")
            key = edition, row.market
            record = edition, row.record_id
            if key in self._cells or record in records:
                raise ValueError("duplicate or conflicting clearing")
            self._cells[key] = row
            records.add(record)

    def select(self, auction_id, market, *, public_cutoff, knowledge_cutoff, vintage_id=None):
        """Inclusive, independent cutoffs. A missing cell never inherits an older value."""
        _identifier(auction_id)
        if not isinstance(market, Market):
            raise ValueError("market required")
        if vintage_id is not None:
            _identifier(vintage_id)
        public, known = _utc(public_cutoff), _utc(knowledge_cutoff)
        available = (v for v in self._editions.values() if v.auction_id == auction_id
                     and (vintage_id is None or v.vintage_id == vintage_id)
                     and v.released_at <= public and v.known_at <= known)
        v = max(available, key=lambda r: r.released_at, default=None)
        if v is None:
            return None
        return self._cells.get(((auction_id, v.vintage_id), market))

    def compare(self, earlier, later, *, public_cutoff, knowledge_cutoff):
        """Compare two pinned records. Vary delivery year OR vintage, never the market."""
        public, known = _utc(public_cutoff), _utc(knowledge_cutoff)
        for row in (earlier, later):
            if not isinstance(row, Clearing) or row != self.select(
                    row.vintage.auction_id, row.market, vintage_id=row.vintage.vintage_id,
                    public_cutoff=public, knowledge_cutoff=known):
                raise ValueError("record absent or unavailable at cutoff")
        a, b = earlier.vintage, later.vintage
        if earlier.market != later.market or a.auction_kind != b.auction_kind:
            raise ValueError("market or auction kind mismatch")
        if a.auction_id == b.auction_id:
            if b.released_at <= a.released_at:
                raise ValueError("expected a later vintage")
            axis = "vintage"
        else:
            if b.delivery_year <= a.delivery_year:
                raise ValueError("expected a later delivery year")
            axis = "delivery_year"
        delta = None
        if earlier.value is not None and later.value is not None:
            delta = Context(prec=32).subtract(later.value, earlier.value)
        return Comparison(earlier, later, axis, delta, public, known)
