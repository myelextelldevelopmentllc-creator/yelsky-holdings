# Price sources · differences and gaps

YEL-UI-031. Open Charts and expand **Price sources**. Input is a private JSON file up to 8 MB for one instrument, independent of the main plot. The comparison stays in memory until cleared, replaced or the document closes. No vendor is contacted. Use only sources that permit this use. The file declaration cannot establish entitlement.

Supply two distinct source names in `sources` in A, B order, `permitted` true, and a common `instrument`, `venue`, `currency` (three uppercase letters), `unit`, `closeType` and `adjustment` (raw, split or total_return). Adjusted prices require the same named `factorSet`. Supply 1–2,500 expected sessions in `sessions` as objects with unique id and close. Include days where neither source reported. Check session boundaries with the exchange separately.

The `rows` array takes up to 20,000 observations. Each repeats the basis fields and exact close and supplies session ID in `session`, source name, positive price, withdrawn boolean, published, known and consecutive version starting at 1. Use YYYY-MM-DDTHH:mm:ssZ timestamps. The known cutoff includes the selected second and cannot exceed the report day. Only completed sessions enter the comparison. Each replacement supersedes the previous observation when known. Late measures the time between the specified close and the version becoming known, including correction delay. Set a tolerance of 0–1,440 minutes. A withdrawn or late correction withholds the comparison.

The table reports B minus A and that difference divided by A times 10,000 in basis points. Eligible zero differences stay visible. Missing and incompatible records never contribute a price difference. Use Gaps only and open each source state to inspect the observation clocks. No filled prices, source preference, trading signals, or claim of live coverage.

Run `node tests/test_source_spread.cjs` and `python3 tests/browser_source_spread.py http://127.0.0.1:9334/` against the synthetic SEC fixture. [Synthetic desktop review](design/review/source-spread.png). Real provider coverage, source permissions and independent QA remain open.
