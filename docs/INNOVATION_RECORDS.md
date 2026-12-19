# Innovation records

YEL-INTEL-019, YEL-INTEL-032, YEL-INTEL-044 and YEL-EQUITY-027 use Patents with publication ID, assignee, family, jurisdiction, priority date, scheme (CPC or IPC), classEdition, code and supplied theme. Unknown classifications require a null theme. The table counts unique publication jurisdictions per family. A jurisdiction map, prosecution records and enforceability decisions remain outside this view.

YEL-INTEL-033 and YEL-INTEL-034 use Research with a work ID, institutions and patents arrays. Supply distinct institutional identifiers and explicit patent references. Connections list work affiliations, patent references and unordered institutional pairs with a count of distinct published works. This supports evidence review without inferring partnerships or writing graph data.

## Input boundaries

In News open Public records. Use a local JSON file containing mode, publisher, permitted and publicOnly true, and rows. Use up to 3,000 public metadata rows within 5 MB. Each needs id, version (consecutive integers from 1), issued and known dates in YYYY-MM-DD, and a source reference. Use complete replacements. The cutoff includes eligible records known that day and is limited to the day before the report. Latest eligible versions drive calculations. The filter searches the resulting rows. Never include private details, clinical records, controlled information or article bodies. Source permission, provenance, mapping, independent coverage checks and all live services remain separate.

## Reproduce

Run `node tests/test_innovation_records.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_innovation_records.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/innovation-records.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
