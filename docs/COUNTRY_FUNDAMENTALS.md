# Country fundamentals and emerging markets

Macro → Global Economy → Import permitted World Bank WDI data. Supply source 2 JSON pages from a consistent, authorized extract. Include all pages and verify upstream rights, valuation and comparability independently. The five additional indicators remain local. No change to the ten-series publication pipeline. The native comparison, chart and threshold screen use the imported series. The new panel under the profile uses its observation year and a user-supplied ISO3 cohort and date.

| ID | Series | Interpretation |
|---|---|---|
| YEL-MACRO-010 | GC.DOD.TOTL.GD.ZS | Central government debt, % of GDP. Does not cover every public obligation. |
| YEL-MACRO-011 | GC.BAL.CASH.GD.ZS | Cash surplus or deficit, % of GDP. Negative balances retained. |
| YEL-MACRO-014 | BX.KLT.DINV.WD.GD.ZS | Net inward FDI, % of GDP. Includes negative flows. |
| YEL-MACRO-016 | SL.GDP.PCAP.EM.KD | GDP per person employed, constant 2021 PPP dollars. Check source base before use. |
| YEL-MACRO-017 | FI.RES.TOTL.MO | Reserves measured in months of imports. |
| YEL-MACRO-026 | Analyst-defined emerging market universe | No vendor membership inferred. Use contemporaneous membership evidence. |
| YEL-MACRO-028 | Peer comparison | Composite conditions only. No forecasts, portfolio weights or recommendations. |

Set the cohort date after the selected year, on or after all WDI source updates and within the report date. Do not use source update dates as original release dates. Scores require a single update date and at least three complete peers. For each measure count peers worse plus half of ties, excluding self, divided by peer count minus one. Lower debt and higher values of other measures are favored. Average five percentiles and multiply by 100. Incomplete peers remain visible with no score.

[Chromium synthetic inputs](design/review/country-fundamentals.png) · tests/test_country_fundamentals.cjs · tests/browser_country_fundamentals.py. Live source validation and Global review pending.
