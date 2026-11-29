# Global Economy Intelligence — local comparison workbench

Scope: YEL-MACRO-001/002/004/005/006/012/015/018 (partial implementation only).
Open the Home / Research Desk and find Global Economy Intelligence below US macro charts.
Import rights-cleared World Development Indicators v2 JSON response files, source ID 2.
Use the official [API query documentation](https://datahelpdesk.worldbank.org/knowledgebase/articles/898599-indicator-api-queries) and [dataset terms](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets).
The project does not activate the existing blocked World Bank runtime or download these files automatically.

Supported indicator codes: NY.GDP.MKTP.CD (nominal GDP current US dollars),
NY.GDP.MKTP.KD.ZG (real GDP growth annual percent), NY.GDP.PCAP.CD (GDP per
capita current US dollars), FP.CPI.TOTL.ZG (annual consumer price inflation),
SL.UEM.TOTL.ZS (modeled ILO unemployment rate), SP.POP.TOTL (population),
NE.TRD.GNFS.ZS (trade as percent of GDP), BN.CAB.XOKA.GD.ZS (current account
as percent of GDP). Review indicator-specific rights before importing; the
browser attestation is not a legal review or verification of authenticity.

Example API URL pattern (manual only): https://api.worldbank.org/v2/country/all/indicator/NY.GDP.MKTP.KD.ZG?source=2&date=2020:2025&format=json&per_page=1000&page=1
Save each relevant page as JSON and select all desired files in one import.
Do not assume full coverage: the workbench accepts subsets and labels counts
as imported, not worldwide. It excludes non-ISO codes except XKX (World Bank
code), not a sovereignty determination. Missing values remain null, and rows
are compared only within one indicator and calendar year. Mixed source update
dates within a series or conflicting duplicates are rejected. Exact duplicate
rows collapse. Source update date is not an observation's original release
date; no point-in-time backtest, financial forecast or composite score is claimed.
All observations remain in memory; reload, clear or revoke attestation to remove.
A failed import preserves the previous valid batch. File size and count bounded.
No new provider calls, external data publication, paid use or credentials.

Browser test uses fictional WDI-shaped data with missing and negative values,
aggregate exclusion, year and search filtering, sort, conflicting duplicate
rejection, and clearing. Full CI is the gate.

## Country research extension

Choose a primary and optional comparison economy, profile year and historical
indicator. The same-year profile displays all eight supported indicators with
explicit Not imported / Not reported states and WDI source update dates.
Coverage counts refer only to imported observations. Historical charts use a
shared linear scale for the selected indicator, distinguish the two economies,
and break at missing calendar years. Exact values remain available in a table.
No cross-indicator or cross-unit arithmetic is performed.

The economic threshold screen uses the calendar year in the main comparison
controls. Choose up to two indicator thresholds (inclusive at least / at most).
All criteria must pass and all required observations must be numeric. Missing
data and failed thresholds are counted separately. Changing inputs invalidates
prior results. The universe consists of imported economies, not all countries.
This is an economic research screen, not a sovereign rating, composite risk
score or investment recommendation. Country comparisons do not infer corporate
exposure. Data remains in the existing local, in-memory workbench; the same
rights, provider and source revision restrictions apply.

The browser regression exercises same-year values, missing states, annual
history, threshold filtering, result invalidation and data clearing.
