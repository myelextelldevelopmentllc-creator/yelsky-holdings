# Project and study metadata

YEL-INTEL-036 and YEL-INTEL-037 Projects uses a taxonomy edition and minimumProjects, with one record per public technology project ID. Supply theme, organizations, status, start, end or null, issuer and association evidence or two nulls. Screen by minimum count, rank themes by distinct project counts and filter results. Issuer links require a named organization and source. No forecast or contract value inference.

YEL-INTEL-038 Space studies searches public accessions or DOIs in id, organism, mission, theme, date, organization and association. Use nulls for absent organization links. Only permitted, descriptive public metadata belongs here.

## Input boundaries

In News open Public records. Use a local JSON file containing mode, publisher, permitted and publicOnly true, and rows. Use up to 3,000 public metadata rows within 5 MB. Each needs id, version (consecutive integers from 1), issued and known dates in YYYY-MM-DD, and a source reference. Use complete replacements. The cutoff includes eligible records known that day and is limited to the day before the report. Latest eligible versions drive calculations. The filter searches the resulting rows. Never include private details, clinical records, controlled information or article bodies. Source permission, provenance, mapping, independent coverage checks and all live services remain separate.

## Reproduce

Run `node tests/test_project_records.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_project_records.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/project-records.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
