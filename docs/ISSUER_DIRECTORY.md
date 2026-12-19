# Issuer disclosure directory

YEL-EQUITY-014, YEL-EQUITY-019, YEL-EQUITY-029 and YEL-EQUITY-036 use Issuer roles with role (Competitor, Acquisition, Physical asset, Brand owner, Manufacturer or Distributor), subject, jurisdiction, scope, status and end or null. An effective period does not establish deal completion. The table supports relationship review, with graph integration still open.

YEL-EQUITY-023 and YEL-EQUITY-024 Bonds uses instrument, currency, principal, couponPct or null, maturity, rating or null and if rated, agency, action and ratingDate. Use only licensed observations. YEL-EQUITY-030 Sustainability compares the previous supplied period only within matching metric, unit, scope and method. Supply value or null.

## Local input

In Universe open Operating companies and load the authorized JSON in its file control. Use permitted and publicOrganizations true, view, through (before report date), and up to 3,000 rows, each with a stable id, issuer ID, effective date in date, filed, known and source. Use ISO dates and complete replacements. The latest eligible filing per id wins. Only public organization disclosures belong here. All approaches remain partial and depend on authorized source coverage and independent mapping checks.

## Reproduce

Run `node tests/test_issuer_directory.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_issuer_directory.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/issuer-directory.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
