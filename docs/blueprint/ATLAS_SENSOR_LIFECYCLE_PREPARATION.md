# Atlas sensor lifecycle preparation — offline only

Feature: YEL-ATLAS-058; related ATLAS-056, ATLAS-041 and ATLAS-044.
Baseline: Master Blueprint, Foundation-First 90-Day Plan Stage 4, NASA
capability extensions, Batch 4 approved capabilities, and coordination #132.

## Audit and scope

At pinned main b74dcc37766e3d66538d9a310126b0d157bc4349 the registry contains
82 Atlas rows. ATLAS-058 is P1 planned/unverified; the development status
does not establish a validated integrated Atlas runtime. The 90-day overlay
defers runtime until equity and macro acceptance plus rights, safety, cost
and retention review. No provider request or registry promotion in this branch.

NASA_CAPABILITY_EXTENSIONS.md records an owner-supplied FIRMS Terra cutoff
notice and requires independent verification of official notices and catalog
availability before operations change. The test dates and evidence labels
here are entirely invented fixtures, not assertions of mission status.
The existing bounded CMR metadata, DONKI and FIRMS checks do not establish
collection download entitlement, current availability or successor calibration.

Batch 4's AISStream and Global Fishing Watch remain rights-gated; OpenSky
remains deferred with no anonymous workaround. Historical coarse aggregates
only where allowed; no live tracking, individual identification, cargo
manifest inference, or access bypass. Prefer rights-cleared official
aggregate port/aviation statistics after applicable gates; no ingestion here.

## Offline contract

Immutable product keys include mission, platform, instrument, dataset family ID
and collection version. Dataset ID is an exact caller-attested identifier,
not an inferred sensor equivalence; old four-argument synthetic constructors
must supply it explicitly. No default or cross-family matching.
Each full replacement notice carries an explicit UTC public timestamp,
local first-known timestamp, revision number and opaque evidence reference.
Independent cutoffs govern notices and observations. Exact record types are
required at the collection boundary and their constructor invariants are
revalidated before selection, including rows outside the requested scope or
cutoffs. Malformed input raises ValueError instead of producing a projection. Distinguish announcement,
elapsed unconfirmed end, observed retirement and unknown state. Missing or
conflicting visible notice revisions, reused conflicting evidence IDs and
observations later than a confirmed end require review. History remains in
the returned eligible observations; coverage is always unknown. A withdrawal
or corrected observed end is represented by a complete later visible notice,
not by deleting history. An observation exactly at the confirmed end is
allowed; a later observation holds until a valid correction becomes visible.
Revision numbers are synthetic local contract inputs, not assumed NASA fields.

A replacement review is scoped to exact original/candidate versions and both
cutoffs. Availability, calibration and rights evidence references are
required even for a references-present status; that status is not approval.
Conflicting visible reviews hold rather than silently pick a winner. There is
no automatic fallback, network, credential, storage, map, or deployment path.

## Acceptance and remaining gates

Run python -m unittest discover -s tests -p 'test_atlas_sensor_lifecycle_prep.py'.
Thirteen test methods cover independent cutoffs, retention of history, version
isolation, conflicts and revision gaps, post-retirement observations,
withdrawal, malformed timestamps, replacement review abstention, dataset
family isolation, wrong-record rejection, revalidation, reversed chronology,
evidence collision and corrected observed-end boundary.
Independent reviewer: reproduce exact-head tests and full combined CI;
check no overlapping paths and current main before owner merge.

Limitations: caller-attested timestamps and evidence identifiers are not
authenticated provenance. No actual observation coverage measurement, notice
parser, cross-sensor calibration, persistent retention, revocation ledger,
or verified dataset rights. The pure fixture has no untrusted input size
budget and is not an ingestion endpoint. Before runtime, require verified
official product-level notices, permitted catalog evidence, version-specific
calibration and comparability, coverage and gaps, reviewed first-known
receipts, dataset rights, account-wide free budgets, retention and safety
approval. Preserve source history and never substitute sensors automatically.
