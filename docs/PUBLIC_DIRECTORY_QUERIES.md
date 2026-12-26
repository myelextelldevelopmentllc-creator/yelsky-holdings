# Public reference search

In a Graphite SEC report, open the function directory with **Ctrl K** or **Command K**. Use arrow keys to choose between matches and Enter to open a result. Use Alt with Page Up or Page Down to move through blocks of 40 results. Escape leaves the current workspace unchanged.

| Input | Opens | Coverage rule |
|---|---|---|
| `SEC 0001193125-26-436133` | The selected listing’s filing panel, with focus on the SEC index | Retained share-count and quarterly index receipts only. Apply the linked filing clock to restrict search results by filing day. |
| `FX EUR/USD` | FX source and pair with the selected release and direction | The most recent eligible edition per source at the current FX cutoff. Same-currency and unavailable pairs have no result. |
| `SERIES DGS10` | The 10-year Treasury card | The catalog identifies a series. Its card reports actual observation status and unit. Selecting a result can load the existing published feed. |
| `WDI JPN` | Japan in the primary country selector | Geography names are available before loading. After an official WDI load use its actual list. Private comparisons stay isolated. |
| `PORT Rotterdam` | Rotterdam as the reference distance origin | Natural Earth reference position only. |
| `AIRPORT JFK` | The airport as the distance origin | Reference infrastructure, independent of aircraft coverage. |

The terms after each prefix belong to public data search. Existing ticker commands such as `PORT US EQUITY` retain their security meaning. A listing, currency pair, country, port and airport each have different identities. Resource matches are never security-master joins.

Typing runs against the browser's existing public catalog. It does not search uploaded rows, transmit words to a provider, subscribe the user or change the selected security. A new navigation or manual edit takes precedence over a delayed lookup. A source validation failure leaves the source unavailable. Loading a publication uses the same date, coverage and quota controls as its workspace. The WDI code list after load can differ from the map names shown before loading.

## Checks

Run `node --test tests/test_public_directory_queries.cjs tests/test_directory_pagination.cjs tests/test_sec_api_receipts.cjs` from the repository root. Run `python3 tests/browser_public_directory_queries.py` with the local SEC report URL. For an archive replay, pass `--archive --published-series` followed by a public-only observations file. Use the original WDI table and the reviewed FX editions eligible at that report's cutoff. Browser network requests outside loopback are intercepted. Replay does not establish live provider access.

## SEC filing lookup

An exact 18-digit accession also works without hyphens or a prefix. The directory checks the issuer, dates and canonical SEC index of each retained receipt. It uses the share-count link when both records refer to the same index. A quarterly match alone identifies only the quarter. The two links remain separate in the filing panel. Opening a result leaves you in the terminal until you follow the SEC link.

The filing clock includes its selected day and applies when you confirm the link. For example, the October 22 Microsoft share count first became public on October 28, 2026. A linked cutoff of October 27 excludes that receipt. Earlier versions outside the current snapshot, other forms without a retained index and original documents are outside this directory. Choose an explicit listing when more than one matches.
