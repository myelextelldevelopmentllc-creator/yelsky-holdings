# Offline quantitative reliability pilot — 29 November 2026

Scope: existing YEL-QUANT-019–024, Stage 2 of the Foundation-First 90-Day Plan.
Audited main: 316de45966a79a4ad4036e28b963add9f4285529 (PR #110).
Open #109 (accounting) and #111 (raw price vintages) concern separate core files;
neither is a dependency of this offline increment. Do not merge or edit them
from the quant branch. This is preparation, not Stage 2 production acceptance.

## Independent audit

* research/screening.py selects the latest listing snapshot without a historical
  cutoff; the date parameter limits financial observations but does not make
  the universe point-in-time. Current issuer SIC and security associations may
  also leak future classification or identity. Do not represent past screen
  results as unbiased backtests.
* Existing normalization uses midranks, inverts adverse factors, and
  renormalizes observed weights after coverage. SIC two-digit peer populations
  fall back by candidate count, not per-factor valid count; no dated country
  cohort, explicit country fallback, or factor-specific missing reason.
* Existing operating-screen eligibility checks the period age, but the
  individual exclusion branch only labels missing and stale (>540 days);
  verify a future period is impossible upstream or explicitly exclude it in
  a separately versioned migration. Scope "all" currently requires recent
  filings, rather than being a general all-category factor strategy.
* Existing calculation uses annual US-GAAP values, estimated ROIC with
  current-capital fallback, and prior-positive denominator growth. History
  consistency/volatility accepts the first 3–5 available observations without
  a contiguous-year test. Valuation yields depend on dated market-cap input,
  not verified security-level currency/identity/price coverage.
* Existing run stores a strategy/version label, raw factor values and
  component percentiles, but not complete immutable input revisions, universe
  membership and dated classification evidence sufficient for independent
  reconstruction. No historical backtest acceptance established.
* Existing saved configs, score calculation, CLI, exports, data infrastructure
  and interfaces are intentionally unchanged. These findings are code-review
  observations, not assertions that existing test suites fail.

## Isolated method reviewed-issuer-midrank-v1

research/quant_reliability.py is a standard-library-only pure calculation;
not imported by any existing runtime path. Inputs are a caller-reviewed,
complete decision-date issuer snapshot (not listing rows), category/sector/
country, half-open membership dates, evidence identifiers, independent public
and locally known timestamps, and dated factor revisions. Open-ended membership
must mean reviewed continuing eligibility, not unknown dates. Duplicate issuer
IDs fail closed rather than treating multiple listings as separate peers.
Only operating companies are eligible: bank/broker and insurer-specific
methodologies, and other categories, are not invented here.

The universe attestation is an assertion, not proof of source completeness.
UTC calendar date bounds both offset-aware cutoffs in this conservative
pilot; exact exchange-local session selection remains upstream. For each
factor, select the latest eligible period and public revision within the
declared factor method; equally timed candidates are ambiguous. An explicit
null latest observation is missing, not zero or a fallback to an older value.
Maximum age is factor-specific. Public AND known cutoff must pass. Different
method versions never share a population. Input numbers must be exact integers
or finite decimal strings; no float NaN, infinity or boolean.

Strategy has immutable version label, research side (long/short), positive
weights summing exactly to one, explicit factor direction, minimum coverage,
minimum valid peers (at least five), and explicit ordered cohort scopes:
sector_country, sector, country, category. Every cohort is category-specific.
Unknown geography never joins a geographic group. Wider fallback occurs only
if configured, independently for each factor. Scores remain relative to the
selected cohort, not calibrated expected returns; mixed cohorts or missing
weights should not be interpreted as economically identical scores. Short-side
direction is explicitly configured, never automatically inverted twice; no
borrow, execution, liquidity, or short feasibility claim.

Midrank = 100 * (number below + 0.5 * number equal) / valid peer count,
including self. Reverse as 100 minus midrank for lower-is-preferred.
Compute exact fractions, normalize covered weights only after meeting coverage,
and retain component values, revision, cohort scope/key, count, clipping bounds,
missing reason, coverage and exact score. Equal exact scores share competition
rank; display rounding cannot change rank. Fraction strings are lossless
(e.g. "3/5"); future adapters must format explicitly. Optional 1st/99th
linear-interpolated winsorization is experimental and explicit, not a change
to saved strategies. It can change tail ties; test compares raw and clipped
results. Peer populations are prepared once for efficient rank lookup.

A content-addressed manifest includes exact caller-supplied inputs, method
and strategy; input issuer and revision order are canonicalized. Replay checks
manifest digest and complete recalculated results. This is a reproducible
in-memory artifact, not a tamper-proof archive or a signature, and the manifest
may contain supplied but cutoff-ineligible records for audit. Do not give
those to a decision engine. No storage or external ingestion is activated.

## Synthetic acceptance

tests/test_quant_reliability.py is discoverable by the existing comprehensive
interface-check workflow (Python unittest discovery, registry validation,
Node checks, Playwright desktop/mobile). Covers exact midrank and adverse
direction, shared ties and input order, half-open membership including a later
delisted issuer, future IPO, cutoff-late membership and specialized exclusions,
independent public/known/period cutoff, restatement, method mismatch, explicit
factor-specific fallback, zero versus missing, stale and ambiguous revisions,
minimum coverage, clipping/tail ties, invalid inputs, and replay tampering.
Run python3 -m unittest discover -s tests -p test_quant_reliability.py -v.
CI must be checked on the exact current-base candidate before approval.

## Deferred release gates / backtesting

No production factor formula, live screen, country ranking, short list or
historical simulation is activated. Before connecting the pilot, require
reviewed canonical identity and historic listing/lifecycle coverage; immutable
accounting fact versions, fiscal period/units/currency compatibility, exact FX
conversion lineage; dated sector/country classifications and documented
classification levels; source rights; and historical price/adjustment
acceptance. Confirm factor formulas per business type, gap-aware annual
history, dated valuation inputs and rounding policy with independent fixtures.
Compare existing and proposed scores on held-out permitted data before changing
any strategy version. Benchmark representative cohort sizes and latency.

YEL-RISK-016 remains gated: require point-in-time universe with delistings,
ticker reuse and cross-listings, historical factor and signal decision timestamp
separate from execution timestamp, raw/adjusted prices with corporate-action
and cash handling, exchange sessions, fees, slippage, turnover, missing
execution data and explicit exclusions, documented FX and borrow/short
constraints. Acceptance must include hand-calculated split/dividend and
delisting outcomes, no-trade and all-cash cases, future filing/IPO negative
controls, unchanged past decisions after later revisions, and a non-surviving
issuer in the historical denominator. Do not silently drop failed listings,
impute delisting returns, assume short availability or report performance as
verified before these gates. Core agents own price and accounting mechanisms.

No new feature IDs, paid APIs, provider access, core changes, registry status
promotion, production migration, visual redesign or automatic merge.
