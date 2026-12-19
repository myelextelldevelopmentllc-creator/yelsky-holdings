# YEL-ATLAS-058 · Satellite mission notices

In MACRO · Economy, expand Satellite mission notices. The cutoff includes the full UTC day and cannot exceed the report date. This manual review view requires no local extract or provider request.

## Terra lifecycle record

The panel keeps these states separate:

- Current/observed end: confirmed as December 1, 2026 only when the report cutoff reaches December 8, 2026. The December 7 view remains planned with an unknown observed end. NASA MCST reports safe mode around 15:50 UTC; the last product remains unknown.
- NASA announcement: November 17, 2026, from the official [NASA Terra mission announcement](https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/).
- Repository record: November 27, 2026 UTC. An earlier cutoff hides the announcement and its links.
- Planned cutoff: December 1, 2026, from an owner-supplied FIRMS notice. This is explicitly planned, not official observed-end evidence.
- Successor candidates: NOAA-20 and NOAA-21 VIIRS. Availability and cross-sensor calibration are unverified; no automatic substitution is permitted and Terra history is retained.
- NASA MCST's [Terra MODIS End of Science](https://mcst.gsfc.nasa.gov/news/terra-modis-end-science), submitted December 8, 2026, confirms science collection ended December 1, 2026. It is the only source that unlocks the observed-end field; the earlier NASA announcement remains announcement evidence.

The record also retains product identity (EOS Terra / MODIS), source URL, evidence dates, confirmed/unknown observation status by cutoff, safe-mode timing, and archive uncertainty. It does not splice sensor histories or claim current coverage. Atlas runtime and source review remain gated.

Run node tests/test_sensor_notice.cjs, python3 tests/browser_sensor_notice.py, and the loopback tests/browser_dashboard.py lifecycle pass at 1280, 1440, 1920, 2560, and 3440 pixels. Add --archive for the saved December 19 site.
