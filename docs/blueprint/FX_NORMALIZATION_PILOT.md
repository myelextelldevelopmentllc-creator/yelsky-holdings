# FX normalization pilot

Feature: `YEL-CORE-006` — Currency and FX normalization.

## Scope in this increment

`research.fx` provides an additive SQLite observation ledger and explicit
conversion function. The pilot accepts fixture or reviewed observations; it
does not fetch rates, change an existing database automatically, populate a
production cache, or claim that a provider is enabled. The ECB remains a
candidate source while dataset rights, exact endpoint policy, retention, and
runtime controls remain unverified in the source and credential registries.

The ledger keeps the fixing date (and optional exact fixing timestamp), rate
kind, currency direction, normalized rate, source's original rate value,
source series and record identifiers, revision, public-availability precision,
first-known time, retrieval events, and HTTPS evidence reference. A normalized
rate always means **quote currency per one base currency**. Only direct source
pairs are accepted; source-pair inversion is rejected.

## Point-in-time rules

- Reads require an exact base/quote pair, exact fixing date, and explicit rate
  kind. Reference fixings, market quotes, executable quotes, and PPP values are
  kept separate.
- `as_of_public` and `as_of_known` are independent. Exact public timestamps are
  compared in UTC. Date-only publication evidence is included at date
  granularity, but for an intraday cutoff only after the publication date has
  ended. Unknown public availability is not treated as public.
- Revised observations append under a new revision key. The latest eligible
  revision is selected by actual first-known instant for each source series;
  earlier versions remain available at earlier cutoffs. Equal latest instants
  are ambiguous, never resolved by arbitrary revision-key sorting. A qualifying
  retrieval is required by the local cutoff. Replay cannot backdate first-known.
- A repeated observation can append a retrieval event without changing its
  first-known time or the immutable rate. A changed value under the same
  revision key is rejected.
- No forward fill, reciprocal inversion, cross-rate construction, rate-kind
  mixing, or hidden currency conversion is performed. Missing exact observations
  return no rate.
- Amount conversion uses `Decimal`, preserves the original amount/currency, and
  returns the selected observation ID, revision, source, dates, rate kind, and
  provenance. It does not round; any display or settlement rounding policy must
  be supplied by a later consumer.

## Validation and limits

`tests/test_fx.py` covers additive/idempotent migration, dual point-in-time
cutoffs, date-only availability, revision history, retrieval history, directed
pairs, rate-kind separation, exact-fixing behavior, Decimal conversion,
provenance, and input validation. No live provider request or external data
fixture is used.

Before adding an ECB adapter, review the source's current [SDMX web service
documentation](https://data.ecb.europa.eu/help/getting-data-web-services-sdmx-0)
and [data reuse policy](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/reuse.en.html)
for the exact dataset, attribution, revision, caching, and display use. Do not
infer a time-of-day fixing from a date-only observation. Provider activation
continues to require a reviewed endpoint policy, verified access and rights,
bounded request controls, and a separate integration test.

## Next scope

After this ledger is reviewed and integrated, implement a separately gated
source adapter and cache, then decide whether reciprocal conversion is needed.
If reciprocal conversion is added, require an explicit caller option and mark
the result as derived. Cross-rates and reporting-currency transformations need
their own source, timing, and rounding contracts.

## Stage 1 corrective audit

The original variable-width timestamp strings could misorder fractional seconds in SQL cutoff, revision ranking and retrieval extrema. The corrected query compares timezone-aware instants, preserving original stored timestamps and IDs. Decimal formatting no longer invokes context-dependent normalize(), which could round a rate or converted value. Tests cover exact microsecond boundaries, retrieval lag, equal-time ambiguity, high precision under a low ambient Decimal context, and impossible fixing/replay chronology. Exact scoped queries remain bounded by the existing pair/date/kind index; retrieval-query performance requires measurement before production activation. Historical rates previously rounded on write are not silently repaired; re-import from independently reviewed source evidence under a new revision if necessary. No provider activation or real-world acceptance is claimed.
