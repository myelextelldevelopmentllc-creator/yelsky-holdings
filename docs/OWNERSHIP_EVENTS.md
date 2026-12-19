# Reported interests and trade windows

YEL-EQUITY-003, YEL-EQUITY-006, YEL-EQUITY-007 and YEL-EQUITY-012 use analysis `Interests`. Supply partyId (stable public identifier), instrument, mapped date, transaction or observation date in date, basis and action (Buy, Sell, Position or Other). Use a distinct id for each transaction with replacement versions for amendments.

- Insider requires openMarket boolean, quantity and after in shares. Only positive open-market buys or sells enter directional windows. Each window ends on a qualifying trade date and includes the preceding 29 days. Two or more distinct public IDs must occur in the same instrument and direction. Repeated windows may overlap. These are descriptive counts.
- Major holder uses Position, percent from 0 through 100 and intent from a public filing. No activism inference.
- Congress uses chamber (House or Senate), currency, low and high. Null high retains an unknown upper bound. No midpoint or portfolio estimate.

## Evidence and limits

In the Investment journal select the matching issuer and open Issuer disclosures. Use the [base extract](ISSUER_DISCLOSURES.md) with permitted and publicOnly both true. Use public disclosures with permission for local analysis. Exclude private data. Use YYYY-MM-DD dates, explicit nulls, stable record IDs and complete version chains. The declared entity link must already be known on each receipt date. The cutoff includes that day. Sources, public status, mapping and processing rights require independent verification. The app does not retrieve these feeds or submit transactions.

Run `node tests/test_ownership_events.cjs` and `python3 tests/browser_ownership_events.py http://127.0.0.1:PORT/` against the browser_financials loopback fixture. The optional second argument saves the [synthetic desktop capture](design/review/ownership-events.png). All IDs remain partial pending source review, coverage, QA and owner release.
