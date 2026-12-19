# Shared disclosed organizations

YEL-EQUITY-032 Common owners produces an edge list for distinct issuer instruments reported on the same date by a common public party ID. Supply party, basis (Disclosed owner or Manager discretion), instrument ID, lot and shares. Identical lots must be resolved before loading. Sum only distinct positive positions within instrument and reporting basis. Each pair includes lot counts and the first source for each side. No inference about control or beneficial ownership. Cross-filing reconciliation, full graph navigation and historical instrument binding remain open.

## Local input

In Universe open Operating companies and load the authorized JSON in its file control. Use permitted and publicOrganizations true, view, through (before report date), and up to 3,000 rows, each with a stable id, issuer ID, effective date in date, filed, known and source. Use ISO dates and complete replacements. The latest eligible filing per id wins. Only public organization disclosures belong here. All approaches remain partial and depend on authorized source coverage and independent mapping checks.

## Reproduce

Run `node tests/test_owner_pairs.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_owner_pairs.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/owner-pairs.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
