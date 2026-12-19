# Desktop price rules · YEL-UI-019

Open **Portfolio → Price rules** in the Terminal. The check uses the current report when you open the panel or change a saved rule. It requires one security with the same CIK, venue and ticker. Only positive, attributed, unadjusted USD closes one to seven calendar days before the report cutoff qualify, consistent with the daily cache reader. Rules use strict above or below comparisons. The displayed date is the session date. Published closes can be absent. No live quote, data subscription, background check or external delivery is enabled.

**Enable notices for this tab** requests browser permission only on a user click if needed. The tab must opt in even if this site already has permission. Turn the feature off with the same control or reload the page. Browser site permission has a separate lifetime. Denial or missing platform support leaves rules readable in the panel. A generic notice requests attention without including the ticker, threshold, price, date or source. The OS can still reveal that YELSKY reported a match.

## Duplicate handling

Each check groups new hits into one notice. The tab hashes the exact security, direction, threshold, observation day, close and source using SHA-256 and retains up to 500 recent digests under `yelsky.terminal.noticeReceipts` in this browser. These fingerprints support matching and do not encrypt the saved rules. Clearing site data or evicting older digests allows repeats. A changed price or source creates a new observation.

Web Locks serialize same-origin checks across tabs. A missing lock API, unavailable storage or corrupt receipt list blocks delivery. A synchronous construction failure rolls back the receipt. A successfully requested notice is recorded even if the operating system later silences it. The status describes the request only. Rule removals check for intervening edits in other tabs.

## Local verification

Run `node tests/test_price_notifications.cjs`. Generate the local fixture using `python3 tests/browser_financials.py --fixture SITE`, serve SITE over loopback, then run `python3 tests/browser_price_notifications.py http://127.0.0.1:8765/`. The test replaces the Notification API before loading the page and supplies explicitly synthetic closes. It covers permission, denial, delivery failure, retry, shared receipts, opt-out, stale tabs, damaged receipts and unsupported browsers. Native OS behavior, production price availability and independent QA remain open.
