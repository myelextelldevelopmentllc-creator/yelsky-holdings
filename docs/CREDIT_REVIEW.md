# Annual credit and downside review

Open Scan → Credit and downside review. The panel uses dated annual SEC facts for operating issuers. Fiscal years ending more than 550 calendar days before the exclusive report cutoff are excluded as a screening convention. Click an issuer to inspect the checks, reported values, SEC tags and filing links. Changes stay local and leave other screen rankings unchanged.

| Feature | Implemented scope | Remaining validation or coverage |
|---|---|---|
| YEL-QUANT-006 | Positive operating and net income with negative cash flow from operations | Investigate timing, industry context and borrow constraints separately. No recommendation. |
| YEL-QUANT-007 | Two or more observed adverse checks | Evaluate selection bias and validate threshold sensitivity. |
| YEL-DEALS-022 | Equal-weight count of five adverse checks where all inputs are available | Internal rule count only. No validated rating, external score or probability. |
| YEL-DEALS-024 | Positive gap between reported current portion of long-term debt and cash | Maturities, revolvers, other cash needs and refinancing options remain outside scope. |
| YEL-DEALS-029 | Separate earnings, cash, equity, liquidity and interest stress checks | No assertion of default or covenant breach. Validate against dated disclosures. |
| YEL-INTEL-009 | Filterable, source-linked annual warning indicators | Extend to interim updates and review false positives. |

The score adds one point each for negative operating cash, negative book equity, current liabilities above current assets, operating income below positive reported interest expense and current long-term debt above cash. An unknown check suppresses the composite. Two observed flags can still trigger the distress filter. Current tickers sharing an issuer appear together.

Developer review against the retained SEC-only stage 50466089378 on the 2026-12-19 cutoff found 2,795 eligible issuers and 1,676 outside the sector or date filter. Only 146 had all five checks. There were 507 with at least two flags, 38 with positive operating and net income but negative operating cash flow, and 139 with a positive debt gap. These subsets can overlap. Coverage differences preclude population-wide conclusions.

Developer checks passed `node tests/test_credit_review.cjs`, `node tests/test_scan_js.cjs` and `python3 tests/browser_credit_review.py http://127.0.0.1:9146/` on a local browser_financials fixture at five desktop widths. The [Chromium capture](design/review/credit-review.png) is synthetic. Independent QA remains open.

## Statement and listing consistency

Each amount must have the corresponding annual statement tag, issuer and period. Class tickers of one CIK must agree. The setup rejects contradictory values and unsupported aliases and continues to show independent lines. Balance checks need the same filing edition and date. A flow also needs a retained annual start. The ratio, downside and composite checks require the same statement and matching starts for all relevant flows. The composite uses the inputs to its five checks only. An unused net income receipt affects the separate downside test only. Interest coverage (YEL-DEALS-023) is operating income divided by positive interest expense. Absent interest leaves coverage and the composite unscored. Missing receipts, mixed dates and conflicts are described in the inspector.

For a historical control, the [2026 Microsoft balance sheet](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/R4.htm) reports current assets of USD 207,710 million and current liabilities of USD 168,825 million. That gives 1.2303 times before display rounding. Cash of USD 20,935 million covers USD 9,227 million current long-term debt, leaving no gap under this rule. These fields do not establish available liquidity under a stress event. Use the saved Dec 25 report data with this revision's interface and `python3 tests/browser_credit_review.py http://127.0.0.1:PORT/ --archive-dec25`. The original archive lacks the fiscal start map. The browser must withhold unsupported flow comparisons on that snapshot.
