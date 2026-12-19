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
