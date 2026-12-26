# Provider checks and public series

YEL-CORE-009, YEL-CORE-010, YEL-CORE-011, YEL-CORE-017 and YEL-UI-027

A check records the outcome of one approved operation. A sample, metadata response or public mapping cannot establish an account entitlement, a live feed or permission to redistribute the response. Authentication alone does not establish access to the data. No additional requests or credentials are required.

## Data boundary

The existing refresh job measures elapsed time around each bounded check using a monotonic clock. The number is total processing time in whole milliseconds. It includes validation and any audit subprocess. The clock does not measure a network round trip. A zero can represent sub-millisecond work. Absences and nonpolled sources have no measurement. The private vector follows ascending ASCII order of the exact source IDs. Each entry is an integer from 0 through 600,000 or null. The publisher rejects invalid lengths, status codes and source IDs. Optional HTTP evidence is limited to a gateway page or a credential rejection marker detected in the checked response. A generic denial, failed gateway or timeout does not establish a bad key. Neither exception bodies nor request headers are forwarded.

The 4,800-byte report budget prioritizes public observations. The existing public depth algorithm runs with timing omitted before dropping any optional history. The HTTP evidence is also discarded if necessary to keep the original observations. Total omission is valid for older reports. Recovery-only probes retain a subset and cannot replace a complete published report.

The Worker serves only the validated government fields and UTC batch time on the public route. It derives per-publisher counts from fields actually passing that same screen. A separate owner request requires the existing approved device, correct origin and unexpired authorization. Unknown names, issue strings, inconsistent vectors or invalid statuses fail closed there, independently of otherwise usable public series. Private records contain only the batch time, check codes, validated counts, supported timing and classified failure information. Client filters operate solely on that response. Closing the panel, replacing or forgetting the device, leaving the workspace or hiding the page clears the display. A failed owner request still allows the existing public path.

The display dates all results at the batch receipt. It marks receipts older than 36 hours overdue. A reported HTTP 429 identifies the last observed throttle. Remaining account credit, current quota reset, prior success during a failed batch and full historical availability cannot be inferred from this report. Public series have separate observation dates. The panel does not retry any upstream requests. Separate application and workflow budget controls still apply.

## Verification

Use the source audit tests, the Worker owner and public report tests, and the loopback browser sources suite. The browser check covers older receipts, malformed times and private fields, partial public coverage, client filters, invalidation across tabs and denied access. A real archived report can be replayed privately against the Worker using a test-only local device credential. Keep that record outside source control and generated public site assets. Never substitute a replay for fresh EIA, WTO or live entitlement evidence.
