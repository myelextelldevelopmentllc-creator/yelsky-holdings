"""Small, manually reviewed legal-reference seed; no runtime provider or data ingestion.

Date-only evidence is eligible only after its documented UTC calendar day.
This module deliberately does not relax the synthetic-only vintage contract.
"""
from dataclasses import dataclass, replace
from datetime import date
from .economic_vintage_prep import Alias, Indicator, _utc
import re


RIGHTS = "https://eur-lex.europa.eu/content/legal-notice/legal-notice.html?locale=en"
SOURCE = "eurlex:trade-nomenclature"
EDITION = "32012R1106"
REVIEWED_ON = date(2026, 11, 30)  # UTC date of this manual review, not a historical ingest
CODE_URL = "https://eur-lex.europa.eu/eli/reg/2012/1106/oj/eng"
REPEAL_URL = "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32020R1470"
BG_RO_URL = "https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:22007A1130(01)"
HR_URL = "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=uriserv:OJ.L_.2013.300.01.0005.01.ENG"


@dataclass(frozen=True)
class Evidence:
    url: str
    locator: str
    published_on: date
    reviewed_on: date = REVIEWED_ON
    rights_url: str = RIGHTS

    def eligible(self, as_of_public, as_of_known):
        return (_utc(as_of_public).date() > self.published_on
                and _utc(as_of_known).date() > self.reviewed_on)


@dataclass(frozen=True)
class CodeRecord:
    alias: Alias
    edition: str
    evidence: Evidence
    end_evidence: Evidence | None


CODES = tuple(
    CodeRecord(
        Alias(SOURCE, code, economy, "economy", date(2013, 1, 1), date(2021, 1, 1),
              CODE_URL),
        EDITION,
        Evidence(CODE_URL, "Annex, " + code + " row; Articles 1 and 3", date(2012, 11, 28)),
        Evidence(REPEAL_URL, "Repeal of 1106/2012 effective 1 January 2021", date(2020, 10, 13)),
    )
    for code, economy in (("BG", "bulgaria"), ("RO", "romania"), ("HR", "croatia"))
)


@dataclass(frozen=True)
class Accession:
    economy: str
    group: str
    effective_on: date
    evidence: Evidence


ACCESSIONS = (
    Accession("bulgaria", "eu", date(2007, 1, 1),
              Evidence(BG_RO_URL, "Preamble, accession treaty entry into force", date(2007, 11, 30))),
    Accession("romania", "eu", date(2007, 1, 1),
              Evidence(BG_RO_URL, "Preamble, accession treaty entry into force", date(2007, 11, 30))),
    Accession("croatia", "eu", date(2013, 7, 1),
              Evidence(HR_URL, "Notice of entry into force, OJ L 300 p. 5", date(2013, 11, 9))),
)


def code_at(source, edition, code, at, *, as_of_public, as_of_known):
    """Lookup original legal edition, not ISO assignments or consolidated amendments."""
    _utc(as_of_public)
    _utc(as_of_known)
    if type(at) is not date:
        raise ValueError("date required")
    if source != SOURCE or edition != EDITION:
        return None
    for record in CODES:
        a = record.alias
        # A later repeal cannot justify any assertion outside the reviewed interval.
        # Within it the original edition is usable when its own evidence is eligible.
        if a.code == code and a.start <= at < a.end and record.evidence.eligible(
                as_of_public, as_of_known):
            if at > _utc(as_of_public).date() or at > _utc(as_of_known).date():
                return None
            if not record.end_evidence.eligible(as_of_public, as_of_known):
                return replace(record, alias=replace(a, end=None), end_evidence=None)
            return record
    return None


def accession_event(economy, group, *, as_of_public, as_of_known):
    _utc(as_of_public)
    _utc(as_of_known)
    return next((a for a in ACCESSIONS if a.economy == economy and a.group == group
                 and a.evidence.eligible(as_of_public, as_of_known)), None)


def membership_at(economy, group, at, *, as_of_public, as_of_known):
    """Conservative confirmed interval ending on documentary confirmation date.

    Does not assume present membership, pre-accession nonmembership, or other blocs.
    """
    if type(at) is not date:
        raise ValueError("date required")
    a = accession_event(economy, group, as_of_public=as_of_public, as_of_known=as_of_known)
    if a is not None and a.effective_on <= at <= a.evidence.published_on:
        return "member", a
    return "unknown", None


def period_reference(indicator: Indicator, edition, code, period, *, as_of_public, as_of_known):
    """Reference-only adapter at the observation period end; no observation import."""
    if not isinstance(indicator, Indicator):
        raise ValueError("versioned indicator required")
    pattern = r"[0-9]{4}" if indicator.frequency == "annual" else r"[0-9]{4}-Q[1-4]"
    if not isinstance(period, str) or not re.fullmatch(pattern, period):
        raise ValueError("invalid period")
    year = int(period[:4])
    quarter = 4 if indicator.frequency == "annual" else int(period[-1])
    month, day = ((3, 31), (6, 30), (9, 30), (12, 31))[quarter - 1]
    return code_at(indicator.source, edition, code, date(year, month, day),
                   as_of_public=as_of_public, as_of_known=as_of_known)
