# v0.2 source access and licensing gates

Reviewed 2026-11-26; candidate access models, not legal clearance or live endpoint validation. Official links below support source discovery; specific licensing, account entitlements, retention, attribution, redistribution and derivative-output rights must be confirmed before enabling. Public data access is not unrestricted publishing permission. Existing source registry entries remain intact.

| Source / dataset | Official reference | Access and restrictions |
|---|---|---|
| New York Fed Markets API | https://markets.newyorkfed.org/static/docs/markets-api.html | Public API; reference-rate terms, disclaimers and permitted use require review. |
| OFR Short-term Funding Monitor | https://www.financialresearch.gov/short-term-funding-monitor/api/ | Public API; series-level third-party rights and redistribution review. |
| OFR Financial Stress Index | https://www.financialresearch.gov/financial-stress-index/ | Public dataset; underlying series rights and revision policy review. |
| Federal Reserve Stress Tests | https://www.federalreserve.gov/supervisionreg/dfa-stress-tests.htm | Public reports/data; check source-specific third-party rights, methodology and coverage. |
| Companies House | https://developer.company-information.service.gov.uk/ | Registered API; rate limits, Open Government Licence exceptions and personal-data rules require review. https://developer.company-information.service.gov.uk/developer-guidelines |
| OpenCorporates | https://api.opencorporates.com/documentation/API-Reference | Free accounts conditional on qualifying share-alike open-data use and attribution; commercial/private use may require license. Block public export until approved. |
| Wikidata | https://www.wikidata.org/wiki/Wikidata:Licensing | Structured data CC0; external linked content has separate rights; verify facts and service limits. |
| OpenSanctions | https://www.opensanctions.org/docs/api/ | Free noncommercial only; commercial use requires license; official OFAC fallback, no automatic clearance. |
| SEC Form 13F | https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets | Public bulk data; disclosure lag, amendment handling, limited instrument scope; fair access and data rights check. |
| BEA Input-Output Accounts | https://www.bea.gov/data/industries/input-output-accounts-data | Public datasets; existing BEA provider extension, not new credential. Dataset-specific terms and vintage review. |
| OECD ICIO | https://www.oecd.org/en/data/datasets/inter-country-input-output-tables.html | Public download; OECD terms, dataset-specific attribution and redistribution review; vintage lag. |
| OECD TiVA | https://www.oecd.org/en/data/datasets/global-value-chain-data-across-trade-multinationals-and-services.html | Existing OECD provider extension; check dataset license, version and coverage. |
| USITC DataWeb | https://dataweb.usitc.gov/api-key | Free registered account and API key; terms, attribution, rate limits and export rights review. |
| World Bank WITS | https://wits.worldbank.org/witsapiintro.aspx | Existing World Bank provider extension; underlying source terms differ, verify series rights. |
| USGS Mineral Commodity Summaries | https://www.usgs.gov/centers/national-minerals-information-center/mineral-commodity-summaries | Public reports; check third-party materials, units and vintage. |
| EIA Hourly Electric Grid Monitor | https://www.eia.gov/electricity/gridmonitor/ | Existing EIA provider extension; check dataset access and attribution, timezones and revisions. |
| NHTSA vPIC | https://vpic.nhtsa.dot.gov/api/ | Public API; rate and reuse terms review; identity data may be incomplete. |
| NHTSA Recalls and Investigations | https://www.nhtsa.gov/nhtsa-datasets-and-apis | Public API/data; terms, coverage and reporting revisions review. |
| Census LEHD | https://lehd.ces.census.gov/data/ | Existing Census provider extension; aggregate only, suppression and confidentiality rules. |
| BLS QCEW | https://www.bls.gov/cew/data.htm | Existing BLS provider extension; aggregate data, suppression and classification changes. |
| NASA FIRMS | https://firms.modaps.eosdis.nasa.gov/api/map_key | Free MAP_KEY; limits, attribution and product-specific rights review. |
| USGS Earthquake API | https://earthquake.usgs.gov/fdsnws/event/1/ | Public API; terms and attribution review; reported magnitudes can change. |
| GDACS | https://www.gdacs.org/ | Public data/API candidate; verify API terms and source attribution; no guarantee of complete coverage. |
| Open-Meteo | https://open-meteo.com/en/pricing | Hosted free API noncommercial only; paid license for commercial access; use NOAA alternative where appropriate. |
| ENTSO-E | https://transparency.entsoe.eu/ | Registered access candidate; confirm token process, data-specific rights, restrictions and attribution. |
| EPO OPS | https://www.epo.org/en/service-support/ordering/fair-use | Registered access; free weekly OPS allowance up to 4 GB per EPO fair-use page; verify reuse rights and actual account limits. |
| OpenAlex | https://help.openalex.org/access/pricing/ | CC0 data; free registered API allowance currently $1/day, paid beyond; disable paid overages. |
| CourtListener | https://wiki.free.law/c/courtlistener/help/api/rest/v4/api-usage | Authenticated limited API; check account quota and document rights, redact sensitive material; RECAP incomplete. |
| CoinGecko | https://www.coingecko.com/en/api/pricing | Demo free for testing; attribution required; commercial rights require paid plan per https://support.coingecko.com/articles/1043089972-what-are-the-differences-between-commercial-and-custom-licenses ; block commercial use. |
| DefiLlama | https://api-docs.defillama.com/ | Free endpoints and paid-only endpoints vary; free yield endpoints deprecated per docs; verify endpoint availability, license and commercial/export rights before use. |

## Operational controls
Use server-side secret references only; no credentials in logs or artifacts. Set hard zero-paid-overage budgets, validate per endpoint, track request rate and cache rules. Rights state defaults to unreviewed and blocks public distribution/export; research-only permissions are distinct from public and commercial rights. Record legal review date, terms URL, license text/version and attribution. Data from existing SEC, FRED, BIS, ECB, GLEIF, OpenFIGI, UN Comtrade, WTO, NOAA, FEMA, USPTO and other registry sources remains subject to its own existing gate. N-PORT and public chain data are candidate source families, not blanket licenses; verify exact chain, contract, data provider and terms. Do not treat public availability as complete or validated coverage. No paid plan or key creation authorized.
