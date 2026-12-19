# Tariff and regional policy review

YEL-MACRO-024 and YEL-EXPOSURE-028 Tariffs uses six-digit hs, origin, destination, start, end (inclusive or null), ratePct and customsValue. Edit shockRatePct, passThroughPct and volumeChangePct in the reader. Passed change is the duty difference times pass-through after the assumed volume change. Rate schedules cannot overlap for one HS6 direction. No exemptions, incidence estimates or binding rates.

YEL-MACRO-021 and YEL-MACRO-049 Policy compares series Governance, Uncertainty or Geopolitical risk by area and month, value in index points. Supply methodology and the same scale. YEL-MACRO-023 Sanctions notices shows authority, program, jurisdiction, status and interval (start, end) as supplied. Program dates alone cannot establish legal status.

## Local input

In Identity open Trade requirements. Supply permitted true, mode, method, unit, edition and up to 2,000 rows. Each needs a stable id, published, known and source. Use ISO dates and distinct IDs for different observations. The latest eligible publication per ID wins, then the latest receipt. The cutoff includes the selected date. All functions are partial local review tools. No live data, legal interpretation or commercial relationship is implied.

## Reproduce

Run `node tests/test_policy_series.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_policy_series.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/policy-series.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
