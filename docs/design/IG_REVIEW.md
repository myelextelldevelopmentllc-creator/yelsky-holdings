# Imperial Graphite · IG-01 review

[Coordination ledger](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7863064414) · [Baseline from PR 103](DESIGN_BASELINE.md) · [Combined directive and 53 rejection standards](INSTITUTIONAL_DIRECTIVE.md) · [Full Chromium gallery](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/tree/ee76bd9c8d05379388bc9bec6d4b88649f6b5f81/docs/design/review)

**Owner approved extending the Equity and expanded-price visual direction on 19 December 2026.** The [follow-up Chromium captures](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/tree/astra/ig-01-evidence/docs/design/review/wave2) cover additional modules. Final Atlas, Exposure, typography, brand, release and independent acceptance decisions remain open.

## Observations and assignment

The baseline in 5083ad8 agrees with the supplied semantic colors. On main fdac21e, the 224 px navigation column, 76 px header, large violet inputs, equal-width buttons and repeated search and connection controls place the price plot below the fold at 1440 × 900. The inherited CSS mixes light and dark layouts and uses monospace for both prose and figures. The existing SEC report, directory, linked research and inspector, analyst notes, charts and local workspaces supply the functional foundation.

Astra's first assignment is to retain those workflows, centralize controls in the shipped stylesheet, fold navigation into the route directory and show an issuer chart with linked evidence. Compare the same issuer at the top of the page in both builds. The representative workspace uses the equity and price images for composition. It does not import their data.

| Surface | Implementation and reservation | Registry scope |
|---|---|---|
| Public and private provider choices | research/connected.js, research/indicators.js, scripts/marine_ui.py, tests/browser_connected.py, tests/browser_sources.py | YEL-UI-018, YEL-UI-027, YEL-UI-028, YEL-UI-031, YEL-CORE-016 |
| Shared typography, controls, shell and context | research/design.css, research/dashboard.html, research/desk.js, research/terminal_shell.js | YEL-UI-001, YEL-UI-002, YEL-UI-003, YEL-UI-005, YEL-UI-006, YEL-UI-007, YEL-UI-008, YEL-UI-017, YEL-UI-020, YEL-UI-023, YEL-UI-024, YEL-CORE-014 |
| Price, company summary, fiscal history and splitter | research/graphite_plots.js | YEL-UI-004, YEL-UI-009 |
| Review and user guidance | tests/browser_institutional.py, docs/design/IG_REVIEW.md, docs/design/INSTITUTIONAL_DIRECTIVE.md, docs/AI_USER_GUIDE.md and docs/design/review/ on the separate evidence branch | YEL-UI-021 |
| Desk, scan, watchlist, valuation, news, Treasury curve | research/desk.js, research/design.css, research/indicators.js | YEL-UI-001, YEL-UI-008, YEL-UI-009, YEL-UI-020, YEL-UI-021, YEL-TERMINAL-049, YEL-MACRO-004, YEL-MACRO-005, YEL-MACRO-006, YEL-MACRO-008, YEL-MACRO-009, YEL-MACRO-012 |
| Portfolio stress, daily return analysis and review | research/graphite.js, research/graphite_plots.js, tests/test_portfolio_risk.cjs, tests/browser_risk.py | YEL-RISK-001, YEL-RISK-003, YEL-RISK-004, YEL-RISK-005, YEL-RISK-007, YEL-RISK-008, YEL-RISK-009, YEL-RISK-011, YEL-RISK-013, YEL-RISK-018 |

See the [additional reservations](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7863249826). This is scope mapping only. Existing entries retain their status. No provider entitlement, workflow, registry, Worker or EDGAR pipeline changes are included.

## Candidate behavior

* The global header measures 37 px on desktop. The directory collapses, and the original geography, function, issuer and route handlers remain in use. Ctrl K accepts a company plus GP. The context strip contains the security picker and related actions. Density remains adjustable. Interface text uses a proportional stack and numbers use tabular figures. Browser fonts depend on installation.
* GP combines a resizable company panel, filing dates, fiscal summary and volume with keyboard and pointer inspection. The chart can expand. Each average uses a full trailing window of displayed resampled closes. Price dates describe session observations from a local import. Equally spaced marks omit calendar gaps. The signed change is measured against the prior visible close. Component tests cover shifting windows and returning to the latest observation.
* TradingView supplies an opt-in third-party display with attribution and possible delays. External content retains provider styling. Public searches link to Companies House and OpenFIGI. A public coverage check only reads allowlisted published series. Optional private setup is in Storage. A missing or rejected grant no longer opens a device enrollment flow. The server still restricts private subscriptions, in-app register and identifier API responses and operational diagnostics.
* The desk groups coverage, watchlists, benchmarks and filing events. Macro places domestic releases and international comparisons side by side on desktop. The Treasury curve uses a linear maturity axis in months and the latest date present at all four tenors. Changes compare reported observations only.
* Paper stress distinguishes marked value from cost, shows SIC concentration and holds cash fixed. Separate session returns from an explicit local CSV drive drawdown, volatility, ratios, benchmark comparison, historical VaR and expected shortfall. The screen explains conventions and the uncertainty of a small tail sample. This series has no implied relationship to the paper ledger.
* The five desktop captures use a synthetic SEC fixture with a local price file. The gallery includes actual inherited Atlas, Risk, Exposure and Brain views to identify remaining work. The exposure fixture has no accepted supplier network. Atlas continues to use the existing geometry. Neither is final. Further portfolio work, large-screen panel composition, full font and contrast review, real feed availability and end-to-end acceptance across the registry remain separate.

## Independent acceptance

Requested reviewers are the existing QA lane for independent browser and negative checks and Management for scope and architecture reconciliation. No independent acceptance is asserted. The product owner decides visual acceptance and any subsequent release. Compare the original and candidate at 1280 × 800, 1440 × 900, 1920 × 1080, 2560 × 1440 and 3440 × 1440. Verify all routes, readable axes, density, keyboard operation, missing-data states, denial without disclosing a credential, historical cutoff and issuer switching. Test a supported browser with native zoom and assistive technology separately.

Replay from the repository root on a local checkout with the existing test dependencies. In a second shell, run the browser commands below while the fixture server is active. The review script restricts captures to loopback and blocks external HTTPS requests.

```sh
python tests/browser_financials.py --fixture data/issuer-fixture
python -m http.server 8765 --bind 127.0.0.1 --directory data/issuer-fixture
```

```sh
node tests/test_portfolio_risk.cjs
python tests/browser_institutional.py http://127.0.0.1:8765/ data/ig-review
python tests/browser_risk.py http://127.0.0.1:8765/ data/ig-risk
python tests/browser_financials.py http://127.0.0.1:8765/
python tests/browser_connected.py http://127.0.0.1:8765/
python tests/browser_sources.py http://127.0.0.1:8765/
python tests/browser_world.py http://127.0.0.1:8765/
```

For the original captures, point the candidate review script to a separate HTTP fixture generated on fdac21e and add --before. The expanded chart is a new function and has no corresponding baseline view.
