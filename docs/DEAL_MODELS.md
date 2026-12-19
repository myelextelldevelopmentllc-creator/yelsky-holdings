# Operating-company deal models

In Models, open an operating company and select Three-statement model → Deal models. These manual scenarios are local to the active view. Switching modes resets inputs. Use amounts in USD millions and enter percentages as percentages. Label the source and date or identify the scenario. The analyst is responsible for checking input dates against the displayed cutoff. No provider calls, automatic DCF writes or linked-model exports are made.

| ID | Method and limits |
|---|---|
| YEL-DEALS-003 | Purchase EV plus fees funded with two debt tranches and positive sponsor equity. Pay cash interest on opening principal. Sweep year-end cash to senior then junior, distributing surplus immediately. Fail on interest deficits. Subtract unpaid principal from terminal EV, floor sponsor proceeds at zero and disclose shortfalls. Low and high cases vary the exit multiple by 10%. No refinancing, PIK, tax-shield optimization or new capital. |
| YEL-DEALS-004 | Apply EV/EBITDA and ownership to 2–30 distinct segments. Subtract present value of shared costs once, add attributable cash and subtract attributable debt. Use nonnegative EBITDA. The bridge can be negative. |
| YEL-DEALS-005 | Weight CAPM equity return and after-tax debt cost by market values. Confirm leverage assumptions, currency, dates and tax benefit before using the result. |
| YEL-DEALS-013 | Solve the annual NPV equation by bisection with one upfront outflow and nonnegative annual receipts for up to 30 years. No finite IRR on total loss. No irregular periods or follow-on capital. |
| YEL-DEALS-014 | Total undiscounted sponsor distributions including final proceeds divided by invested equity. |

These workflows cover four missing IDs at the #249 snapshot and extend the existing partial WACC entry. The separate template shortcut in valuation.js remains inactive pending coordination with #242. Keep independent QA and owner release decisions separate.

## Developer checks

- `node tests/test_deal_models.cjs`, `node tests/test_model_suite_js.cjs` and `node tests/test_valuation_js.cjs` passed.
- Build the synthetic report with `python3 tests/browser_financials.py --fixture data/issuer-fixture`, serve that directory over loopback, then run `python3 tests/browser_deal_models.py http://127.0.0.1:9151/`. Passed at 1280, 1440, 1920, 2560 and 3440 px including invalidation, uncovered interest, malformed series and all four modes.
- [Rendered scenario at 1440 px](design/review/deal-models.png). The amounts are synthetic.
