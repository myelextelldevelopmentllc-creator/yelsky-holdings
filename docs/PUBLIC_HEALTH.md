# Public registry and report counts

YEL-INTEL-023 Trials and YEL-INTEL-024 Approvals show public registry or regulatory metadata. Supply organization, product, authority, status, date and phase or pathway respectively. Compare publication versions of one record. Keep study and approval status distinct.

YEL-INTEL-050 Signals uses aggregate true, month, kind (Device or Drug), product group, eventClass, submitted, duplicates and suppressed. Revised totals replace earlier reports. Distinct counts subtract declared duplicates. Suppression requires null for both counts. No case-level deduplication, denominator, safety ranking or causal interpretation.

## Input boundaries

In News open Public records. Use a local JSON file containing mode, publisher, permitted and publicOnly true, and rows. Use up to 3,000 public metadata rows within 5 MB. Each needs id, version (consecutive integers from 1), issued and known dates in YYYY-MM-DD, and a source reference. Use complete replacements. The cutoff includes eligible records known that day and is limited to the day before the report. Latest eligible versions drive calculations. The filter searches the resulting rows. Never include private details, clinical records, controlled information or article bodies. Source permission, provenance, mapping, independent coverage checks and all live services remain separate.

## Reproduce

Run `node tests/test_public_health.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_public_health.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/public-health.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
