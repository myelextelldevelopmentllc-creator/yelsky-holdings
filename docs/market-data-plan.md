# Market data connection and next releases

## Verified documentation coverage

Based on the operator-provided Massive `llms.txt` documentation index, Massive lists stock, options, indices, futures, forex and crypto data using REST, WebSocket and S3 flat files. Relevant stock services include:

- [Full market snapshot](https://massive.com/docs/rest/stocks/snapshots/full-market-snapshot.md): a market-wide stock snapshot, potentially more suitable for the universe than thousands of individual requests.
- [Historical bars](https://massive.com/docs/rest/stocks/aggregates/custom-bars.md) and [previous day bars](https://massive.com/docs/rest/stocks/aggregates/previous-day-bar.md): price history and dated prices.
- [Ticker overview](https://massive.com/docs/rest/stocks/tickers/ticker-overview.md): company/security reference data. Confirm individual share-count and market-cap fields in the detailed schema before consuming them.
- [Income statements](https://massive.com/docs/rest/stocks/fundamentals/income-statements.md), [balance sheets](https://massive.com/docs/rest/stocks/fundamentals/balance-sheets.md), [cash flow statements](https://massive.com/docs/rest/stocks/fundamentals/cash-flow-statements.md), and [ratios](https://massive.com/docs/rest/stocks/fundamentals/ratios.md): standardized financial inputs for cross-checking the SEC-derived data.
- [Splits](https://massive.com/docs/rest/stocks/corporate-actions/splits.md), [dividends](https://massive.com/docs/rest/stocks/corporate-actions/dividends.md) and market calendars: essential context for historical prices and market-open timestamps.

The index is not a subscription contract or endpoint schema. It does not establish pricing, request limits, quote delays, financial-data entitlements, or public redistribution rights. No paid account, paid request, or market-data connection has been created by this update.

## Getting started with delayed prices

1. Create your own [Massive account](https://massive.com/dashboard/signup). Inspect the account's actual access to snapshots, historical bars and fundamentals, plus the permission to display data on a public website, before purchasing anything.
2. Obtain the key through [API keys](https://massive.com/dashboard/keys). Do not put it in chat, source files, generated HTML, CSV or Excel. A future Worker connector should read a Cloudflare secret named `MASSIVE_API_KEY`; a Python import job should read the same name from its environment.
3. Verify the detailed [REST quickstart](https://massive.com/docs/rest/quickstart.md), stock snapshot and fundamentals endpoint schemas against the enabled plan. Test AAPL, MSFT and PAY server-side first. Confirm timestamps and the actual delay; an hourly fetch does not turn delayed data into real-time data.
4. Cache market-wide delayed snapshots server-side and join to the classified research universe using verified ticker identifiers. Keep missing prices missing. Store source, quote timestamp, retrieval timestamp, currency and delay separately from SEC filing cutoff and period end.
5. Show current/delayed price next to per-share model values, without overwriting financial statement facts. Recompute value-screen market-cap inputs only with verified share counts, security coverage, timestamp policy and corporate-action handling.
6. Export quote snapshots with timestamps and provider attribution in Excel. A downloaded workbook is not a continuously connected live-price terminal. A refreshable Excel data connection is a separate feature with its own supported authentication and platform requirements.

An API key saved as a secret does not itself connect the dashboard. A connector and end-to-end entitlement tests are still required.

## Recommended next major update

First, build an integrated three-statement engine: historical statement normalization, working-capital schedules, PP&E and depreciation, debt and interest, tax assumptions, cash flow and a balance-sheet reconciliation. Use it as the shared foundation for DCF and LBO. Test cash continuity and the accounting equation for every forecast year. Preserve sources and show missing inputs rather than balance-plugging them.

Second, add delayed market data to the valuation workspace and value/GARP/deep-value screens with provider timestamps and quality checks. Third, introduce saved base/bull/bear scenarios, watchlists and scenario comparisons. Finally, add refresh failure alerts, price-staleness monitoring and a coverage page for import exceptions and unsupported accounting categories.
