# Annual sales scope

The SEC issuer report and new percentile screens use the same annual review. A company can report one amount under `Revenues` and another under `RevenueFromContractWithCustomerExcludingAssessedTax`. Either line can be useful in its own context. Tag order and amount size cannot establish the scope of the income statement.

## How a comparison qualifies

* Only US GAAP sales in USD from a 10-K or 10-K/A filed **before** the report date qualify. The review uses one indexed query per issuer with sales and the annual periods already retained by the report. It collapses identical repeated frames.
* An unambiguous current `Revenues` line can establish the basis for earlier columns. It must match operating income and net income by issuer, fiscal interval, form, filing date and accession. The interval must contain 350–380 days.
* A competing earlier amount can be replaced only by an eligible `Revenues` column from the latest statement for that period. It must match both income lines, the retained fiscal start and the adjacent year. The newer year must start on the day after the older year ends. To move to an earlier filing, that filing must reproduce the adjacent year's proved sales amount, tag and dates. A gap ends this chain.
* Conflicting amounts or intervals for the total, conflicting duplicates, and an unresolved choice among competing scopes leave the published amount blank. If a proved statement supplies both income lines but its comparative total is absent, an older, differently tagged sales amount cannot stand in for it. A tag change alone leaves independent observations available and blocks growth across the change.
* This is a narrow check on overlapping statements. A lone tag can still describe a segment. The retained facts lack a full statement presentation tree. Review the linked filing before inferring consolidated scope for other issuers.

## Reading the evidence

For affected years, `history[i].revenue_review` contains a status of `aligned` or `withheld`, a reason of `comparative_edition` or `unresolved_scope`, and `observations` with the original eligible amounts, tags, dates, form, issuer, unit, taxonomy and accession. Use the issuer CIK and accession for the SEC filing link. The current year also carries this field on the issuer row. The selected amount, receipt and date use the usual `values`, `evidence` and `period_starts` fields.

The review leaves the stored observations and previous rankings intact. When a saved component conflicts with a freshly supported sales comparison, the report omits that component from scenario inputs while retaining the saved score, rank and run ID. A new screen builds its peer set from eligible inputs. Existing static reports, the legacy common-share model and quarterly source selection have separate publication paths.

## Chemed example

The [2024 10-K segment table](https://www.sec.gov/Archives/edgar/data/19584/000156276225000038/che-20241231x10k.htm) reports $1,530,978 thousand for VITAS and $900,309 thousand for Roto-Rooter. The sum equals the consolidated $2,431,287 thousand. These statements repeat the comparative columns under `Revenues`.

| Filed statement | Consolidated service revenue and sales, USD thousands |
| --- | --- |
| [2025 10-K](https://www.sec.gov/Archives/edgar/data/19584/000156276226000020/R2.htm) | 2025 $2,529,978 · 2024 $2,431,287 · 2023 $2,264,417 |
| [2024 10-K](https://www.sec.gov/Archives/edgar/data/19584/000156276225000038/R2.htm) | 2024 $2,431,287 · 2023 $2,264,417 · 2022 $2,134,963 |
| [2023 10-K](https://www.sec.gov/Archives/edgar/data/19584/000156276224000045/R2.htm) | 2023 $2,264,417 · 2022 $2,134,963 · 2021 $2,139,261 |
| [2022 10-K](https://www.sec.gov/Archives/edgar/data/19584/000156276223000057/R2.htm) | 2022 $2,134,963 · 2021 $2,139,261 · 2020 $2,079,583 |

The 2025 filing became eligible on February 28, 2026. The resulting year-over-year sales growth is **4.06%**. Using the VITAS base alone would imply 65.25%. The [September 2026 10-Q income statement](https://www.sec.gov/Archives/edgar/data/19584/000001958426000024/R4.htm) provides a separate check on the interim bridge. In thousands, $2,529,978 + $2,021,704 − $1,890,641 equals **$2,661,041** for the twelve months through September. Both nine-month amounts must be available on the same basis before using that result.

Run `PYTHONPATH=tests:. python3 -m unittest test_sales_scope` for the filing-based example, deliberate mutations, ranking checks and synthetic peers. The fixture combines published statement totals and archived segment observations. It exercises the selection rules without a live SEC request or a complete companyfacts feed.
