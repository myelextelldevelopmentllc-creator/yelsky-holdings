# Derivatives in Identity

YEL-TERMINAL-053 · local directory and activity · provider review open

Expand **Derivatives** in Identity. Choose a permitted JSON extract up to 2 MiB. The file stays in memory. Clearing the directory or leaving Identity discards the loaded records. There is no external lookup, membership inference, feed activation or order action.

## Contract input

This example is synthetic. Only one side is present, so the ratio is withheld.

```json
{
  "contracts": [
    {"id":"C1","series":"Sample","venue":"TEST","underlying":"TEST1","kind":"Call",
     "exercise":"European","strike":100,"multiplier":100,"currency":"USD",
     "listed":"2025-01-02","expiry":"2025-06-20","known":"2025-01-01T00:00:00Z","source":"Synthetic"},
    {"id":"F1","series":"Other","venue":"TEST","underlying":"TEST2","kind":"Future",
     "month":"2025-07","multiplier":10,"currency":"USD","listed":"2025-01-02",
     "expiry":"2025-06-19","known":"2025-01-01T00:00:00Z","source":"Synthetic"}
  ],
  "observations": [
    {"id":"C1","metric":"Volume","count":3,"at":"2025-04-01T20:00:00Z","known":"2025-04-01T20:00:00Z","source":"Synthetic"},
    {"id":"C1","metric":"Quote","feed":"Indicative","currency":"USD","bid":1.15,"ask":1.25,
     "at":"2025-04-01T20:00:00Z","known":"2025-04-01T20:01:00Z","source":"Synthetic"}
  ]
}
```

Supply up to 2,000 immutable contracts with unique IDs. Identify a comparable product and adjustment class in series. Give each option a nonnegative strike and exercise style (European, American or Other). A future requires a delivery month. Use MIC and currency codes. Confirm these, expiry, multiplier and deliverables against dated published terms. The viewer checks format only. Supply ISO dates and whole UTC seconds. Listing and expiry are date labels. They do not establish an executable trading window.

**Known by UTC** excludes later identity evidence, later listing dates and observations not yet known. Expired contracts remain visible and labeled. Search is case insensitive. Date and strike filters include both ends. A strike constraint excludes futures. Pages hold up to 20 contracts, ordered by expiry, strike and ID.

## Observations

Optionally supply up to 6,000 records for options only. Each needs the exact contract ID, metric, source, observation time (at) and knowledge time (known). Volume and Interest use cumulative contract counts for a consistent reporting period. Interest means open interest. Supply zero only for a reported zero. Omit unavailable measures. A Quote requires matching currency, bid and ask and a supplied feed label (Indicative, OPRA or Other). A label never establishes feed entitlement or freshness.

Each metric selects its latest observed time through the cutoff and then its latest eligible revision. Ties at both times are rejected. Put / call ratios use the entire filtered selection and group by underlying, venue, series, expiry, multiplier, currency and exercise. Volume and interest are separate. Require both sides, complete counts, one observation instant, one source and nonzero calls. These are subset ratios. Confirm identical measurement windows before comparing files. No extrapolation to market totals or trading sentiment.

Run `node tests/test_derivative_contracts.cjs` and `python3 tests/browser_derivative_contracts.py http://127.0.0.1:8765/` on the local financials fixture. [Synthetic Chromium capture](design/review/derivative-contracts.png). Provider pagination, detailed term adjustments, feed history and rights, hosted and independent verification remain open.
