# Dated H.10 reference rates

In Economy open **FX reference history**. Choose an observation and a pair. A release cutoff includes that calendar day. The fixing date and release day have distinct meanings. The desk, historical studies, paired risk history and currency heatmap read the same weekly H.10 editions. The separate [January–February 2025 portfolio study](RETURN_ENTRY.md) retains its own sample and cutoff. These historical reference observations carry no executable price or claim of current availability.

## Original rates and calculated comparisons

The [Board of Governors of the Federal Reserve System](https://www.federalreserve.gov/releases/h10/) publishes the previous week's bilateral rates. Its [H.10 methodology](https://www.federalreserve.gov/releases/h10/about.htm) identifies New York noon buying rates for cable transfers certified by the Federal Reserve Bank of New York for customs purposes. The published schedule is 4:15 p.m. on Mondays, moving to the next business day on federal holidays. Individual weekly tables carry a release day. The reader does not assign an actual publication time from that schedule.

- The 14 original weekly releases from September 21 through December 21, 2026 contain 70 weekday columns covering September 14–December 18. For the source, append the eight-digit release date and a slash to the Board archive address, as in [December 21](https://www.federalreserve.gov/releases/h10/20261221/). The [October 13](https://www.federalreserve.gov/releases/h10/20261013/) publication was on a Tuesday.
- Each table includes 23 currency rows. The four starred rows quote USD per AUD, EUR, NZD or GBP. The other nineteen quote units of the named currency per USD. The legacy JSON field named inverted identifies starred rows. Reading that flag selects the original base and quote. It never calls for inversion of the stored number.
- Of 1,610 slots, 1,541 are observations. The October 12, November 11 and November 26 columns have 69 ND marks. No number fills any ND, missing business day or weekend. Dollar indexes do not enter bilateral rates.
- For December 18 the Board reports 1.0693 USD per EUR and 161.6700 JPY per USD in the December 21 issue. The separate [ECB reference](https://www.ecb.europa.eu/stats/exchange/eurofxref/shared/pdf/2026/12/20261218.pdf) reports 1.0704 USD per EUR on December 18. An ECB observation cannot release an H.10 observation early. Existing ECB comparisons remain separate. This extension adds no ECB history, conversion, export or connection.
- The comparison view labels a reciprocal or cross, shows its original inputs and uses at most ten significant digits for the result. Each leg must share one observation and publication. **Export H.10 history** includes both source legs, direction, release day, method, rounding convention, links and any ND rows through the selected observation. It excludes amount entries.

## Direct amounts

**Convert a … amount** appears only for an original H.10 direction with an observation. Enter a signed plain decimal, up to 100 characters including the optional minus sign and decimal point. The display multiplies integer coefficients using the printed four decimal places. There is no currency rounding. The selected release day bounds public evidence. **Known through UTC** independently bounds this tab's local read of the selected observation. An earlier instant suppresses both calculation and export. Re-selecting a rate starts a fresh read. This cannot reconstruct knowledge on a different device or a prior visit.

Amounts stay in the current view. Only **Export H.10 conversion** places the amount in a local download. It prefixes the original and resulting decimals with currency codes so a spreadsheet receives text even for long or negative amounts. Changing the pair, date or source clears the calculation.

## In-memory Decimal ledger

Use the existing `research.fx` query and conversion functions with an isolated SQLite database. This example returns the exact product `-13201234449090123444.909012334854` in USD.

```python
from research.fx import convert_amount
from research.fx_publications import h10_ledger

with h10_ledger("2026-12-25") as (db, known):
    proof = convert_amount(
        db, amount="-12345678901234567890.12345678",
        base_currency="EUR", quote_currency="USD",
        fixing_date="2026-12-18", rate_kind="reference_fixing",
        as_of_public="2026-12-21", as_of_known=known,
    )
    print(proof["converted_amount"])
```

Each ledger read creates a fresh database and records its actual local UTC read time. The handle closes on exit. An earlier known-through time yields no receipt. A public **date** includes that release day. A public **timestamp** during the release day excludes it because the release hour is unverified. The fixing records noon in America/New_York, including the historical offset. Every source observation carries its printed rate, unit direction, issue link, original release key, observation identifier and hash of the canonical reviewed issue. The hash covers the selected data fields, excluding the source website and unrelated releases. The ledger holds only printed H.10 directions. Requests for a reciprocal, cross, ECB observation, market quote, PPP rate or unreported fixing yield no conversion.

## Verification and reuse

On December 26, 2026, comparison against the Board's [23 individual historical currency tables](https://www.federalreserve.gov/releases/h10/hist/) matched all 1,610 slots, including ND. The Board preserves original releases separately from revisions to its historical tables. A future correction requires separate review and dating before use. For another review, match the dates and printed values in each weekly release against the corresponding currency table. Retain the original date labels and starred units, including trailing zeros. The selected observations are attributed to the Board under its [copyright and trademark notice](https://www.federalreserve.gov/disclaimer.htm). This selection excludes third-party material, graphics and seals.

The producer verifies the reviewed file's SHA-256 before applying the release cutoff. The browser checks the complete eligible inventory, currency directions, precision, dates and ND positions. A synchronous FNV-1a check detects accidental changes to the serialized fields in each edition. It provides no authentication. Any new edition requires review of the source, a new file digest, updated edition checks and tests of both sides of its release boundary.

Coverage is limited to this historical sample for YEL-CORE-006, YEL-CORE-008, YEL-CORE-009, YEL-CORE-012, YEL-MACRO-013 and YEL-MACRO-036. The workflow opens no provider connection.
