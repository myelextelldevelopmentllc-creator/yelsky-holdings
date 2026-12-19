# Operating company screens · YEL-QUANT-015 and YEL-QUANT-018

In Universe open **Operating companies** and load a local normalized JSON extract. See the panel's fields and the synthetic examples in tests/test_operating_screens.cjs. Use a reviewed membership list dated asOf, unit USD and one ten-digit CIK per issuer. No pricing requests, guessed substitutes or order generation. Each annual record needs fiscal end, filing date strictly before asOf and a source citation. Use the last available annual statement (within 550 days) and the prior comparable annual period, 350–380 days apart. Check period duration, consolidation, industry assignment, amendments and availability independently. Match the treatment of leases, unusual items and currencies across peers. Exclude financial and utility SIC codes and non-operating issuers. Both screens can be filtered without reranking.

## Magic Formula

Positive EBIT divided by enterprise value on the same observation date gives earnings yield. EBIT divided by operating net working capital plus net PP&E (both inside the denominator) gives return on capital. Use operating current assets less operating current liabilities excluding financing and excess cash. Require positive capital and enterprise value. Rank each yield descending with ties sharing competition rank. Sort by ascending sum then CIK. The synthetic pair has EBIT 10, capital 50, enterprise values 100 and 200. Their returns tie at 20%, yields are 10% and 5%, and rank sums are 2 and 3.

## Beneish eight-variable variant

Compute current divided by prior receivables/sales (DSRI), asset quality measured as 1 − (current assets + net PP&E)/assets (AQI), sales (SGI), SG&A/sales (SGAI) and (current liabilities + long-term debt)/assets (LVGI). Use prior divided by current for gross margin (GMI) and depreciation/(depreciation + net PP&E) (DEPI). TATA is current continuing income less operating cash flow, divided by current total assets. Require positive ratio bases and gross margins. Missing or incompatible evidence excludes the affected model. Do not assume a missing value is zero.

M = −4.84 + 0.920 DSRI + 0.528 GMI + 0.404 AQI + 0.892 SGI + 0.115 DEPI − 0.172 SGAI − 0.327 LVGI + 4.679 TATA.

Unchanged ratios and zero accruals give −2.480. Increasing accruals by 10% of assets gives −2.0121. This statistic does not establish wrongdoing.

[Chromium fixture](design/review/operating-screens.png) · tests/test_operating_screens.cjs · tests/browser_operating_screens.py. Independent Quant review pending.
