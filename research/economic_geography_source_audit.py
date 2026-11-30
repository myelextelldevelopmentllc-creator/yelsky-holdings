"""Offline geography evidence. No runtime requests or canonical identity updates."""
from dataclasses import dataclass
from datetime import date
import re
from .economic_vintage_prep import _utc

CENSUS_URL = "https://www.census.gov/foreign-trade/schedules/c/countrycodes.html"
CENSUS_RIGHTS = "https://www.govinfo.gov/content/pkg/USCODE-2024-title17/html/USCODE-2024-title17-chap1-sec105.htm"
M49_URL = "https://unstats.un.org/unsd/methodology/m49/"
M49_TERMS = "https://www.un.org/en/about-us/terms-of-use/"
UNDATA_TERMS = "https://data.un.org/Host.aspx?Content=UNdataUse"
REVIEW_DAY = date(2026, 11, 30)  # UTC calendar day; not a release/effective date
CENSUS_NAMESPACE = "census:schedule-c"


@dataclass(frozen=True)
class SnapshotCode:
    namespace: str
    code: str
    label: str
    observed_on: date
    source: str
    rights: str

    def __post_init__(self):
        if self.namespace != CENSUS_NAMESPACE or not re.fullmatch(r"[0-9]{4}", self.code):
            raise ValueError("invalid Schedule C namespace or code")
        if not isinstance(self.label, str) or not self.label.strip():
            raise ValueError("source label required")
        if type(self.observed_on) is not date:
            raise ValueError("observation date required")
        if self.source != CENSUS_URL or self.rights != CENSUS_RIGHTS:
            raise ValueError("unreviewed source or rights evidence")


# Manually selected facts from the agency's own statistical classification;
# no third-party ISO column, no historical interval, no canonical ID mapping.
CENSUS_SEED = tuple(
    SnapshotCode(CENSUS_NAMESPACE, code, label, REVIEW_DAY, CENSUS_URL, CENSUS_RIGHTS)
    for code, label in (
        ("1000", "United States of America"), ("1010", "Greenland"),
        ("1220", "Canada"), ("4120", "United Kingdom"),
        ("4280", "Germany"), ("5800", "South Korea"),
        ("5820", "Hong Kong"), ("5880", "Japan"),
    )
)


def observed_code(namespace, code, observed_on, *, as_of_public, as_of_known):
    """Retrieve evidence of a reviewed snapshot, not historical validity.

    The source has no verified original publication timestamp for this edition.
    Conservatively expose the snapshot only after the manual observation day
    on both clocks; never assert its presence at an earlier or later date.
    """
    public, known = _utc(as_of_public).date(), _utc(as_of_known).date()
    if type(observed_on) is not date:
        raise ValueError("snapshot date required")
    if namespace != CENSUS_NAMESPACE or not isinstance(code, str):
        return None
    return next((r for r in CENSUS_SEED if r.code == code
                 and r.observed_on == observed_on
                 and public > r.observed_on and known > r.observed_on), None)


@dataclass(frozen=True)
class SyntheticYearChange:
    """Schema probe for coarse historical change evidence, not a copied M49 record."""
    year: int
    evidence: str
    rights: str = "synthetic_only"

    def __post_init__(self):
        if type(self.year) is not int or not 1 <= self.year <= 9998:
            raise ValueError("valid year required")
        if self.rights != "synthetic_only" or not isinstance(self.evidence, str) or not self.evidence.strip():
            raise ValueError("synthetic evidence required")

    def relative_to_change(self, at):
        if type(at) is not date:
            raise ValueError("date required")
        if at.year < self.year:
            return "before_change_year"
        if at.year > self.year:
            return "after_change_year"
        return "unknown_within_change_year"


def m49_import_enabled():
    """No dataset-specific rights clearance; no runtime path or override."""
    return False
