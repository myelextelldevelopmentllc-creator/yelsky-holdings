# Release lineage and attention

YEL-INTEL-003 uses Releases with issuer, topic, original release ID, distributor and kind Issuer or Syndicated. Original IDs are supplied by the analyst. Syndication alone cannot establish an issuer release. Up to three distribution references are shown.

YEL-INTEL-030 Web attention and YEL-INTEL-031 News trends require a daily population, region, language, topic, date, total and hits or null. Share equals hits over positive total. Change uses the same corpus exactly seven days earlier. Supply deduplicated counts with a stable population definition. Results are sample shares only.

## Input boundaries

In News open Public records. Use a local JSON file containing mode, publisher, permitted and publicOnly true, and rows. Use up to 3,000 public metadata rows within 5 MB. Each needs id, version (consecutive integers from 1), issued and known dates in YYYY-MM-DD, and a source reference. Use complete replacements. The cutoff includes eligible records known that day and is limited to the day before the report. Latest eligible versions drive calculations. The filter searches the resulting rows. Never include private details, clinical records, controlled information or article bodies. Source permission, provenance, mapping, independent coverage checks and all live services remain separate.

## Reproduce

Run `node tests/test_publication_trends.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_publication_trends.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/publication-trends.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
