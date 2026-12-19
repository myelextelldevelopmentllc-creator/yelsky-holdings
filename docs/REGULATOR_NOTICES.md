# Regulatory notices and legal references

Use Notices with organization, region, authority, reference, date, status and kind Environment (YEL-INTEL-020), Workplace (YEL-INTEL-021), Recall (YEL-INTEL-022), Permit (YEL-INTEL-025) or Litigation (YEL-EQUITY-028). Use stable authority record IDs. The latest status and changed fields appear with a prior receipt. Use official status language. No violation or adverse outcome is inferred.

YEL-INTEL-045 Citations uses opinion, court, decided date, cites (other opinion), pinpoint, context label and treatment or null. Each directed edge requires a distinct pinpoint. Treatment remains unresolved absent evidence. No automated legal interpretation.

## Input boundaries

In News open Public records. Use a local JSON file containing mode, publisher, permitted and publicOnly true, and rows. Use up to 3,000 public metadata rows within 5 MB. Each needs id, version (consecutive integers from 1), issued and known dates in YYYY-MM-DD, and a source reference. Use complete replacements. The cutoff includes eligible records known that day and is limited to the day before the report. Latest eligible versions drive calculations. The filter searches the resulting rows. Never include private details, clinical records, controlled information or article bodies. Source permission, provenance, mapping, independent coverage checks and all live services remain separate.

## Reproduce

Run `node tests/test_regulator_notices.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_regulator_notices.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/regulator-notices.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
