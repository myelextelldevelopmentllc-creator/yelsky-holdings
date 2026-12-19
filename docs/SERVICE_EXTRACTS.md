# Physical energy and trade notices

Open Markets, banking, sector exposure and physical activity in Macro. Follow the [dated release format](RELEASE_ANALYSIS.md). These six analyses use authorized local aggregates. No EIA or WTO endpoint, credential, license or production configuration changes. Use one definition per file. Preserve official revisions as separate known dates. Without a verified live connection, all six remain partial.

| ID | Analysis | Scope |
|---|---|---|
| YEL-MACRO-025 | Energy dependence | Annual imports less exports divided by positive total energy supply in TJ. Can be negative. |
| YEL-MACRO-034 | Oil inventories | Weekly commercial crude excluding strategic stocks and separately reported strategic stocks in thousand barrels. Changes require seven-day matches. |
| YEL-MACRO-051 | Residential energy burden | Annual electricity price and total household energy spending divided by income for the same households. No distributional inference. |
| YEL-MACRO-053 | Energy intensity | Use TJ, population in persons, GDP and sector output in millions. Set file basis to price concept, currency, reference year and conversion method, and weighting to the survey methodology. GJ per person multiplies TJ by 1,000 before dividing. |
| YEL-INTEL-040 | SPS and TBT notices | Daily notification date and ID, products, reported status and supplied comment deadline. Compare with cutoff. No delivery service or enacted-law inference. |
| YEL-INTEL-041 | Quantitative restrictions | Reported measures by notification date and tariff line. Keep the tariff edition in definition and leading zeroes in tariffLine. The interval uses inclusive notified dates. No legal compliance verdict. |

[Chromium fixture](design/review/service-extracts.png) · tests/test_service_extracts.cjs · tests/browser_service_extracts.py. Review service authorization, field meanings, timeliness, quota and licensed use separately.
