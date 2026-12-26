# UK trade in goods and services by partner

YEL-EXPOSURE-032 · YEL-EXPOSURE-021 · YEL-MACRO-012 · YEL-MACRO-063 · YEL-CORE-008 · YEL-CORE-009

In an issuer report, open **MACRO · Economy → Trade dependencies → UK trade**. The first chart shows the leading published category for each route. Choose a route for that partner's ranked list. Choose a category to compare its share across partners. Switch the UK direction to compare exports and imports. The table and **Export UK trade CSV** keep every matching row and identify gaps, including partners missing a selected category.

The UK reports all nine pairs. In the German factsheet, UK imports of cars from Germany were **£18.6 billion**, 24.3% of UK goods imports from Germany. UK exports of cars to Germany were **£2.1 billion**, 5.7% of UK goods exports to Germany. The two percentages have separate denominators. Neither measures Germany's share of all UK car trade. One country's reports in both directions cannot establish a partner's mirror value or an individual firm's exposures.

## Publication and coverage

The UK Department for Business, Innovation, Science and Trade issued these [Trade and investment factsheets](https://www.gov.uk/government/collections/trade-and-investment-factsheets) on **21 December 2026**. Each PDF gives the release date on its cover and the contents on page 2. The Office for National Statistics (ONS) is the source for the two selected tables. This historical selection covers the four quarters from 1 July 2025 through 30 June 2026. Each change compares with the four quarters from 1 July 2024 through 30 June 2025.

The factsheets specify a release day. The report includes them starting on 22 December 2026. The earliest eligible time in the Eastern cutoff selector is 22 December at 00:00. Data and direct document URLs remain outside earlier report packets. The historical comparison is part of this edition. It does not establish what was public in June 2025 or June 2026.

| 21 December factsheet | ISO3 | Goods rows on p7 | Services rows on p8 |
| --- | --- | ---: | ---: |
| [Germany](https://assets.publishing.service.gov.uk/media/6b1a8d599155be4b7811ed51/germany-trade-and-investment-factsheet-2026-12-21.pdf) | DEU | 10 | 6 |
| [Ireland](https://assets.publishing.service.gov.uk/media/6b1a908632c9f5eec411ed31/ireland-trade-and-investment-factsheet-2026-12-21.pdf) | IRL | 10 | 6 |
| [Canada](https://assets.publishing.service.gov.uk/media/6b1a8238aa474bcabefc4546/canada-trade-and-investment-factsheet-2026-12-21.pdf) | CAN | 10 | 6 |
| [China](https://assets.publishing.service.gov.uk/media/6b1a845a32c9f5eec411ed16/china-trade-and-investment-factsheet-2026-12-21.pdf) | CHN | 10 | 6 |
| [Spain](https://assets.publishing.service.gov.uk/media/6b1a977503ce23c9c0f8b365/spain-trade-and-investment-factsheet-2026-12-21.pdf) | ESP | 10 | 6 |
| [South Africa](https://assets.publishing.service.gov.uk/media/6b1a973132c9f5eec411ed48/south-africa-trade-and-investment-factsheet-2026-12-21.pdf) | ZAF | 10 | 6 |
| [South Korea](https://assets.publishing.service.gov.uk/media/6b1a975532c9f5eec411ed4a/south-korea-trade-and-investment-factsheet-2026-12-21.pdf) | KOR | 10 | 6 |
| [Brazil](https://assets.publishing.service.gov.uk/media/6b1a867725203e1d16fc453b/brazil-trade-and-investment-factsheet-2026-12-21.pdf) | BRA | 10 | 6 |
| [United Arab Emirates](https://assets.publishing.service.gov.uk/media/6b1ab283aa474bcabefc45c0/uae-trade-and-investment-factsheet-2026-12-21.pdf) | ARE | 10 | Unavailable in UK sources |

For each country, read page 7 from the first ONS export table through the import table. On page 8 use the first two ONS service-type tables or the availability notice. Stop before the separate mode-of-supply breakdown. The resulting 90 goods rows and 48 service rows are rounded values at current prices in GBP. Both sources are non-seasonally adjusted. Seasonally adjusted headline totals are unsuitable denominators for these shares.

* Goods are the five leading ONS categories in each direction, derived from the Standard International Trade Classification. Codes such as `1` (beverages and tobacco) and `01` (meat and meat preparations) remain distinct. Depths differ. The published order is preserved even when rounded amounts tie.
* Services are the three leading types by direction under EBOPS 2010. The UAE release explicitly states that service types are unavailable from UK sources for this period. Missing list entries carry no amount. A category may have traded outside the displayed ranks.
* Nine service changes show `*` because of suppression in one or both years. Four service categories also carry `**` because at least one of the four quarters was suppressed. Amounts and shares for these four may be understated. The chart identifies them, and the export retains the printed label and coverage note.
* Seven increases exceed 100%. The change in UK iron and steel imports from South Korea was below 0.05% in magnitude. Exact rates and a sign for the latter cannot be recovered from these descriptions. The numeric change field stays blank for suppressed and bounded changes.

The bar length is the printed percentage of UK bilateral goods or services trade for that direction. Each bar spans a scale from 0 to 100%. The display never sums these shares across countries or reconstructs a total from a rounded amount and share. The country selection is limited to these reviewed documents. No live service, ranking of world suppliers, national concentration estimate or firm-level link is provided.

## Reuse and verification

© Crown copyright 2026. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The final page of **each** linked factsheet states that this licence applies except where otherwise stated and that separately identified third-party rights require permission. Only the ONS trade facts, headings and necessary marks are used. Photographs, logos, branding, third-party data and unrelated sections are excluded. The selection, interface and numeric conversion of exact growth rates were prepared here. No endorsement is implied.

The producer checks the reviewed JSON bytes. The client checks the canonical issue including source URLs, terms and ordering before displaying it. The CSV includes both observation windows, source page, rank, original scale, share, direction, marks and reuse information. The private comparison panel remains independent. No file, account or new data connection is needed.

Run `python -B -m unittest tests.test_uk_trade` and `node --test tests/test_uk_trade.cjs`. The Python checks test whether one denominator could explain all printed values in each of 34 separate tables, allowing half a displayed unit of rounding in each amount and percentage. This internal consistency check supplies no additional observations. The client tests cover all 800 combinations of partner, direction, series and category. For an eligible local issuer report, run `python -B tests/browser_uk_trade.py http://127.0.0.1:PORT/` to exercise all seven widths, date cutoffs, keyboard controls, exports and private-file isolation.
