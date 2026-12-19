# Annual conditions across the 19 national G20 economies

In Desk → Macro, open Annual economic cycles and country scores. The observation year selects a completed calendar year within the published World Bank WDI snapshot. The source update dates must be no later than the report cutoff. This is a latest-revised comparison. The source update is not a historical release time. Never use this for vintage backtests.

| ID | Implementation and scope |
|---|---|
| YEL-MACRO-019 | Compare the sign of real GDP growth with the preceding calendar year. Annual contraction evidence only. Quarterly recession dating remains outstanding. |
| YEL-MACRO-020 | Count three pressures, GDP growth below zero, CPI inflation of at least 10%, current account at or below −5% of GDP. These are descriptive analyst thresholds. Bank, credit and liquidity stress and crisis validation remain outstanding. |
| YEL-MACRO-027 | Annual growth phase distinguishes acceleration, slowing, rebound, contraction, flat and missing prior observations. |
| YEL-MACRO-037 | Unweighted mean of percentile ranks for higher real growth and current account balance, lower unemployment and lower absolute deviation of inflation from 2%. Each rank is 100 times the number below plus half of other ties, divided by peer count minus one. No investment recommendation. |

The current national member list is fixed across years. Regional blocs and aggregates are excluded. Missing metrics disqualify an economy from ranking. Fewer than three complete peers suppresses scores. Different update dates or absent pages suppress both composites. Review the thresholds, universe, source interpretation and weights independently with Global.

## Developer checks

- `node tests/test_country_cycle.cjs` passed. An optional snapshot path and cutoff exercise the real annual panel. On the staged December 19 report, the December 16 source vintage had 19 real GDP growth observations in each year 2016–2025. Complete four-series records numbered 18, 18, 19, 19, 19, 19, 19, 19, 19 and 17 in those years.
- `python3 tests/browser_country_cycle.py http://127.0.0.1:9154/` on the synthetic financials fixture passed at 1280, 1440, 1920, 2560 and 3440 px. [Synthetic example](design/review/country-cycle.png).
- `python3 tests/browser_country_cycle.py http://127.0.0.1:9155/ capture.png stage` on an isolated copy of the existing SEC stage with only the connected script replaced passed all five widths. No network source, rights, deployment, or release setting changes.
