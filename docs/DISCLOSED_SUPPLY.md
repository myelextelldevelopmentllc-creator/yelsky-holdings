# USDC supply in Circle filings

Open Desk → USDC supply. Historical information for Circle Internet Group, Inc. (CIK 0001876042) is available without credentials or a file. Select a period for its opening balance check, original filing and index. Export the visible periods with sources and dates. This addresses a portion of YEL-DIGITAL-002.

## Sources and units

The observations below come from the management discussion of USDC circulation, on-platform balances and Circle Mint flows. Both current and comparative periods use the date of the filing that supplied them. The report excludes filings on or after its snapshot cutoff. The reader's earlier filing date is inclusive. SEC acceptance timestamps are shown in New York time with the offset then in effect.

| Period | Filed | Original filing | SEC index |
| --- | --- | --- | --- |
| 2025 and 2024 | 2026-03-09 | [10-K](https://www.sec.gov/Archives/edgar/data/1876042/000187604226000062/crcl-20251231.htm) | [0001876042-26-000062](https://www.sec.gov/Archives/edgar/data/1876042/000187604226000062/0001876042-26-000062-index.htm) |
| Q1 2026 and Q1 2025 | 2026-05-11 | [10-Q](https://www.sec.gov/Archives/edgar/data/1876042/000187604226000150/crcl-20260331.htm) | [0001876042-26-000150](https://www.sec.gov/Archives/edgar/data/1876042/000187604226000150/0001876042-26-000150-index.htm) |
| Q2 2026 and Q2 2025 | 2026-08-05 | [10-Q](https://www.sec.gov/Archives/edgar/data/1876042/000187604226000248/crcl-20260630.htm) | [0001876042-26-000248](https://www.sec.gov/Archives/edgar/data/1876042/000187604226000248/0001876042-26-000248-index.htm) |
| Q3 2026 and Q3 2025 | 2026-11-04 | [10-Q](https://www.sec.gov/Archives/edgar/data/1876042/000187604226000311/crcl-20260930.htm) | [0001876042-26-000311](https://www.sec.gov/Archives/edgar/data/1876042/000187604226000311/0001876042-26-000311-index.htm) |

Figures are rounded USD millions. Circle's circulation measure includes corporate-held USDC. It excludes tokens allowed but unissued, access-denied tokens and pending burns. For example, the September 2026 10-Q, Key Indicators footnote 1, excludes USD 131.2 million of access-denied tokens even though the associated reserves are segregated. The daily mean averages end-of-day circulation. On-platform USDC is a subset. Minted and redeemed amounts cover customer fiat activity over Circle Mint. The quarterly figures exclude year-to-date columns. The year and quarter series overlap and must never be added.

For Q3 2026, minted 104,304 less redeemed 103,694 yields net issuance of 610. Closing 73,879 less opening 73,269 also gives 610. The change versus Q3 2025 is 130. A bridge needs an eligible opening stock on the previous day. Missing openings and unsupported year-over-year comparisons stay blank. No conversion to a token price, network allocation, backing ratio or bridged-supply estimate is attempted.

## Limits and review

These are selected reported observations. Per-chain reconciliation, comprehensive supply, live venue coverage, and bridge classification still need separate authorized data. Local aggregate reviews keep the original user-defined universe and methodology. A changed asset, interval, chain, provider or pool needs a distinct record identity. Coverage disagreement withholds adjusted venue shares and concentration.

Run `node --test tests/test_disclosed_supply.cjs tests/test_digital_supply.cjs tests/test_digital_liquidity.cjs`. Run `tests/browser_disclosed_supply.py` with the loopback URL of a generated SEC report after the latest filing. The optional `--capture` directory receives two screenshots.
