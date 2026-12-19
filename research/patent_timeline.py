"""YEL-INTEL-043. In-memory, synthetic-only prosecution history exercises.

No provider ingestion, event-code interpretation, identity matching or legal
opinion. A status is the latest explicit application label in the selected
evidence, never a determination of patent validity, ownership or enforceability.
"""

from dataclasses import dataclass
from datetime import date
import re


# Fixture vocabulary only. EP and WO are offices, not constituent countries.
_OFFICES = ("US", "EP", "WO", "DE", "FR", "GB", "JP", "CA")
_SOURCES = ("synthetic:USPTO", "synthetic:INPADOC")
_LABELS = ("pending", "granted", "withdrawn", "unknown")


def _day(value):
    if type(value) is not date:
        raise ValueError("calendar date required")


def _identifier(value):
    if type(value) is not str or not re.fullmatch(r"[A-Z0-9][A-Z0-9./-]{0,47}", value):
        raise ValueError("invalid fixture identifier")


@dataclass(frozen=True, slots=True)
class Application:
    """Keep the filing office and serial separate from the event jurisdiction."""

    office: str
    serial: str
    jurisdiction: str

    def __post_init__(self):
        if self.office not in _OFFICES or self.jurisdiction not in _OFFICES:
            raise ValueError("unsupported fixture office or jurisdiction")
        _identifier(self.serial)


@dataclass(frozen=True, slots=True, kw_only=True)
class Event:
    application: Application
    publication: str
    published_on: date
    source: str
    event_id: str
    code: str
    occurred_on: date
    released_on: date
    known_on: date
    receipt: str
    # A new receipt can replace one earlier receipt of this same source event.
    replaces: str | None = None
    # None means procedural only. Explicit unknown is a status observation.
    reported_status: str | None = None
    # A source retraction removes a record, not the application.
    retracted: bool = False
    rights: str = "synthetic_only"

    def __post_init__(self):
        if type(self.application) is not Application or self.rights != "synthetic_only":
            raise ValueError("synthetic application fixtures only")
        if self.source not in _SOURCES:
            raise ValueError("unsupported fixture source")
        if self.source == "synthetic:USPTO" and (
            self.application.office != "US" or self.application.jurisdiction != "US"
        ):
            raise ValueError("USPTO fixture requires US application and jurisdiction")
        for key in (self.publication, self.event_id, self.code, self.receipt):
            _identifier(key)
        for day in (self.published_on, self.occurred_on, self.released_on, self.known_on):
            _day(day)
        # An action can predate publication of the application. Its receipt
        # must not be available before both publication and the action.
        if not max(self.published_on, self.occurred_on) <= self.released_on <= self.known_on:
            raise ValueError("inconsistent publication, event, release or knowledge dates")
        if self.reported_status is not None and self.reported_status not in _LABELS:
            raise ValueError("unsupported application label")
        if self.replaces is not None:
            _identifier(self.replaces)
            if self.receipt == self.replaces:
                raise ValueError("self replacement")
        if type(self.retracted) is not bool or (
            self.retracted and (not self.replaces or self.reported_status is not None)
        ):
            raise ValueError("retraction requires a prior receipt and no status")

    @property
    def publication_lag_days(self):
        return (self.released_on - self.occurred_on).days

    @property
    def observation_lag_days(self):
        return (self.known_on - self.released_on).days


@dataclass(frozen=True, slots=True)
class Timeline:
    application: Application
    public_through: date
    known_through: date
    events: tuple[Event, ...]
    audit: tuple[Event, ...]
    reported_status: str
    reason: str
    basis: tuple[Event, ...]
    scope: str = "Synthetic evidence only. No legal-status opinion."


def _active(rows):
    """One connected, unbranched revision chain per source event."""
    receipts = {}
    replaced = set()
    for row in rows:
        key = row.source, row.receipt
        if key in receipts:
            raise ValueError("duplicate source receipt")
        receipts[key] = row
    for row in rows:
        if row.replaces is None:
            continue
        key = row.source, row.replaces
        prior = receipts.get(key)
        if not prior or prior.application != row.application or prior.event_id != row.event_id:
            raise ValueError("unknown or unrelated predecessor")
        if key in replaced:
            raise ValueError("forked receipt chain")
        if prior.released_on > row.released_on or prior.known_on > row.known_on:
            raise ValueError("revision predates predecessor")
        replaced.add(key)

    heads = {}
    visited = set()
    for key, row in receipts.items():
        if key in replaced:
            continue
        identity = row.source, row.application, row.event_id
        if identity in heads:
            raise ValueError("unlinked versions of one event")
        heads[identity] = row
        while row is not None:
            visited.add((row.source, row.receipt))
            row = receipts.get((row.source, row.replaces))
    if len(visited) != len(receipts):
        raise ValueError("cyclic receipt chain")
    return [row for row in heads.values() if not row.retracted]


def _summarize(events):
    if not events:
        return "unknown", "no visible event", ()
    if len({(e.publication, e.published_on) for e in events}) != 1:
        return "unknown", "ambiguous application publication", events
    claims = [e for e in events if e.reported_status is not None]
    if not claims:
        return "unknown", "no explicit status", ()
    latest = max(e.occurred_on for e in claims)
    basis = tuple(e for e in claims if e.occurred_on == latest)
    labels = {e.reported_status for e in basis}
    if len(labels) != 1:
        return "unknown", "conflicting same-day reports", basis
    return basis[0].reported_status, "latest explicit report", basis


def compare_applications(applications, events, *, public_through, known_through):
    """Return one history per requested scope, in request order.

    Both cutoffs are inclusive calendar days. Publication time answers what was
    public. Knowledge time answers what this observer could actually have seen.
    Only visible receipts participate in revision resolution. The audit includes
    replaced and retracted evidence in observation order, the timeline only
    surviving events in occurrence order. No cross-jurisdiction propagation.
    """
    _day(public_through)
    _day(known_through)
    if type(applications) not in (list, tuple) or not 1 <= len(applications) <= 100:
        raise ValueError("select 1 to 100 application scopes")
    if any(type(a) is not Application for a in applications) or len(set(applications)) != len(applications):
        raise ValueError("distinct application scopes required")
    if type(events) not in (list, tuple) or len(events) > 10_000 or any(type(e) is not Event for e in events):
        raise ValueError("expected up to 10000 synthetic events")
    visible = [e for e in events if e.released_on <= public_through and e.known_on <= known_through]
    active = _active(visible)
    audit = {a: [] for a in applications}
    timeline = {a: [] for a in applications}
    for e in visible:
        if e.application in audit:
            audit[e.application].append(e)
    for e in active:
        if e.application in timeline:
            timeline[e.application].append(e)
    result = []
    for app in applications:
        history = tuple(sorted(timeline[app], key=lambda e: (e.occurred_on, e.source, e.receipt)))
        log = tuple(sorted(audit[app], key=lambda e: (e.known_on, e.released_on, e.source, e.receipt)))
        status, reason, basis = _summarize(history)
        result.append(Timeline(app, public_through, known_through, history, log, status, reason, basis))
    return tuple(result)
