# Economic screening without a file

Open Macro or bring the published World Bank control into view. The first visit requests the site's world-indicators.json once. The search, profile, comparison and threshold screens share the same snapshot. A recognized three-letter economy code takes precedence over name fragments. Read the source date, annual observation period and coverage together. These are annual WDI observations with current revisions, unsuitable for reconstructing what was known on a historical trade date.

Use Load world indicators for an explicit refresh. A failed refresh retains valid results. Future source dates, incomplete years and incomplete pages cannot supply published observations. Clearing the screen prevents automatic reopening during the visit.

A permitted private import is optional. Selecting private mode supersedes a pending automatic request. No imported rows are sent online or joined to public rows. Explicitly loading a new snapshot replaces the current collection.

Run tests/browser_online_world.py with a loopback fixture URL. Use --archive with the 19 December 2026 site archive for the 216 economies, 10 indicators and 21,600 observations check. Both runs exercise 1280, 1440, 1920, 2560 and 3440 pixels. This verifies the reader against saved responses, without establishing new upstream freshness or historical revisions.

## Merchandise trade in country profiles

YEL-MACRO-001, YEL-MACRO-002 and YEL-MACRO-012 use the published WDI snapshot. Choose a primary economy, optional comparison and profile year. Each row compares one economy with the world. The two countries are never treated as bilateral partners. Merchandise balance is exports less imports in current USD. The change compares balances in adjacent calendar years, including sign changes. The table keeps the observation year and WDI update dates separate.

A missing value stays missing, while reported zero is valid. Differently dated export and import editions withhold the balance. Changes also require a common update across both years. These figures are separate from services, current-account percentages, partner weights and mirror statistics.

Trade dependencies offers a shortcut to this table. A private selection is preserved. Private files never populate the published comparison. Use the optional partner reader for authorized bilateral data.

Run node tests/test_trade_balance.cjs and tests/browser_trade_balance.py against a loopback fixture. With --archive the December 19 site shows Canada in 2025 with exports of USD 554,636,000,000, imports of USD 577,634,000,000 and a balance of −22,998,000,000, down USD 17,644,000,000 from 2024.

## Changes since the previous public load

YEL-MACRO-036 and YEL-MACRO-003 use only the same-site WDI response. Choose a series, year and optional economy. Reload world indicators compares two consecutive accepted public loads in this tab. It revalidates the same URL and keeps the selected comparison when available. The table distinguishes a changed number, a difference under the same source date, an unreported value and an absent row. A source-date rollback for any overlapping indicator rejects the reload. A failed request leaves the last valid comparison intact.

Run the economic threshold screen after a reload. The same year and thresholds apply to both loads. A change in membership includes the prior and current values with WDI update dates in criterion order. A missing observation stays separate from a failed threshold. Changes to criteria invalidate the results. No comparison survives a clear, a successful private import or a page reload.

The tab keeps one earlier public batch in memory. The source update date cannot establish when any specific observation first became public. This comparison cannot reconstruct historical vintages for a backtest. An approved archive with actual publication timestamps and appropriate rights remains outstanding.

Run node tests/test_world_updates.cjs and python3 tests/browser_world_updates.py with a loopback report URL. The optional --archive mode reloads the same December 19 copy twice and checks for zero differences. Only fixtures simulate changes and a rollback.

## Direct Atlas and Economics visits

YEL-MACRO-001 and YEL-MACRO-002 share a single accepted WDI collection. Open Atlas or select Economics in GP before visiting Macro. The first visit starts a single same-site request if there is no active collection, pending request or private selection. Reopening views reuses the collection. Clear prevents automatic reopening for the rest of this page session. An explicit Load world indicators in Macro can retry a failed load.

Choose a region during a pending load to keep that geography when available. Reported zero remains distinct from an unreported value or a missing country. The source labels and GP export include the WDI edition date in the companion chart and map changes. Local asset cutoffs do not turn the country series into historical releases.

Use tests/browser_world_views.py with a loopback report URL or add --archive for the December 19 public inputs. Start from Terminal to exercise each entry point without first opening the Macro panel.

## Annual trade baseline

YEL-MACRO-048 and YEL-MACRO-012. Open Annual trade baseline and errors beneath merchandise balances. For each selected country, compare exports plus imports with the previous calendar year's total. Up to nine paired years end at the selected profile year. Missing or differently dated inputs withhold that pair. A positive error means the reported value exceeded the prior-year baseline. Both error summaries use the displayed sample only.

These nominal USD observations are current revisions. They cannot establish real volume, monthly supply pressure, shipping activity or a contemporaneous nowcast. Independent pressure and transport feeds, review of use rights and timestamped historical vintages remain open.

Run tests/test_trade_baseline.cjs and tests/browser_trade_baseline.py with a loopback URL. Use --archive for the 2016–25 WDI snapshot.

## Published multi-economy changes

In Macro, open **Annual economy comparison**. Use the profile economies, enter any set of supported three-letter economy codes, or choose **Compare all eligible economies**. No file or index subscription is required. The comparison year initially follows the profile year. Changes use adjacent years in the same WDI edition and preserve missing observations. The universe cutoff limits source update dates. Earlier editions cannot be recovered from the current snapshot. See [economy selection and CSV coverage](ECONOMY_COHORT.md).

YEL-MACRO-002, YEL-MACRO-004, YEL-MACRO-005, YEL-MACRO-006, YEL-MACRO-015, YEL-MACRO-018 and YEL-MACRO-026 cover this comparison of real GDP growth, consumer inflation, modeled unemployment, population and the current account share of GDP. Coverage excludes PPI, payrolls, the full balance of payments and proprietary emerging market membership. The separate investment score still uses an optional permitted file for five different measures.
