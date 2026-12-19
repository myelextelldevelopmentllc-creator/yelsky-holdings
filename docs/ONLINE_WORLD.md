# Economic screening without a file

Open Macro or bring the published World Bank control into view. The first visit requests the site's world-indicators.json once. The search, profile, comparison and threshold screens share the same snapshot. A recognized three-letter economy code takes precedence over name fragments. Read the source date, annual observation period and coverage together. These are annual WDI observations with current revisions, unsuitable for reconstructing what was known on a historical trade date.

Use Load world indicators for an explicit refresh. A failed refresh retains valid results. Future source dates, incomplete years and incomplete pages cannot supply published observations. Clearing the screen prevents automatic reopening during the visit.

A permitted private import is optional. Selecting private mode supersedes a pending automatic request. No imported rows are sent online or joined to public rows. Explicitly loading a new snapshot replaces the current collection.

Run tests/browser_online_world.py with a loopback fixture URL. Use --archive with the 19 December 2026 site archive for the 216 economies, 10 indicators and 21,600 observations check. Both runs exercise 1280, 1440, 1920, 2560 and 3440 pixels. This verifies the reader against saved responses, without establishing new upstream freshness or historical revisions.
