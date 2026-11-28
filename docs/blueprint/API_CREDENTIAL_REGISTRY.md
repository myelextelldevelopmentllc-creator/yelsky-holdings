# API and source access registry — v0.3

All 219 source entries have a corresponding access record in [CSV](API_CREDENTIAL_REGISTRY.csv). 82 source rows have named credential or contact references, covering 55 distinct identifiers including shared credentials, alternatives, credential pairs and SEC contact headers. Credential names are registry references. Configuration and live verification evidence are recorded separately. Keep actual credential values in the configured secret store. Check each source's access record for public or bulk access, endpoint entitlement and publication status.

| Source | Credential reference | Access | Priority | Setup / documentation |
|---|---|---|---|---|
| SEC EDGAR | `SEC_CONTACT` | Contact header (not API key) | P0 | [Official portal](https://www.sec.gov/about/developer-resources) |
| SEC bulk | `SEC_CONTACT` | Public bulk; contact header for automated requests | P0 | [Official portal](https://www.sec.gov/data-research/sec-data-resources) |
| FINRA | `FINRA_CLIENT_ID`, `FINRA_CLIENT_SECRET` | OAuth credentials; entitlement/fees depend on access | Deferred | [Official portal](https://developer.finra.org/APICredentials) |
| CFTC | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://publicreporting.cftc.gov/) |
| FDIC | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://banks.data.fdic.gov/docs/) |
| FFIEC | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://cdr.ffiec.gov/public/) |
| EMMA | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://emma.msrb.org/) |
| OpenFIGI | `OPENFIGI_API_KEY` | Optional API key | P0 | [Official portal](https://www.openfigi.com/api/documentation) |
| GLEIF | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.gleif.org/) |
| ESMA | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://registers.esma.europa.eu/) |
| FCA | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://data.fca.org.uk/) |
| SEDAR+ | — | Account or manual access; API unverified | P3 | [Official portal](https://www.sedarplus.ca/) |
| EDINET | `EDINET_API_KEY` | API key | P1 | [Official portal](https://api.edinet-fsa.go.jp/api/auth/index.aspx) |
| Open DART | `DART_API_KEY` | API key | P1 | [Official portal](https://opendart.fss.or.kr/) |
| CNINFO | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://www.cninfo.com.cn/) |
| HKEXnews | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://www.hkexnews.hk/) |
| MOPS | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://mops.twse.com.tw/) |
| NSE | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://www.nseindia.com/) |
| BSE | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://www.bseindia.com/) |
| CVM | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://dados.cvm.gov.br/) |
| ASX | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://www.asx.com.au/) |
| WFE | — | Public/reference or bulk/manual access; API auth unverified | P2 | [Official portal](https://www.world-exchanges.org/) |
| FRED | `FRED_API_KEY` | API key | P0 | [Official portal](https://fred.stlouisfed.org/docs/api/api_key.html) |
| ALFRED | `FRED_API_KEY` | API key | P0 | [Official portal](https://fred.stlouisfed.org/docs/api/api_key.html) |
| BLS | `BLS_API_KEY` | Registered API v2; v1 limited | P1 | [Official portal](https://www.bls.gov/developers/) |
| BEA | `BEA_API_KEY` | API key | P1 | [Official portal](https://apps.bea.gov/API/) |
| Census | `CENSUS_API_KEY` | API key | P1 | [Official portal](https://api.census.gov/data/key_signup.html) |
| Treasury | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://fiscaldata.treasury.gov/) |
| EIA | `EIA_API_KEY` | API key; bulk keyless | P1 | [Official portal](https://www.eia.gov/opendata/v1/register.php) |
| World Bank | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://data.worldbank.org/) |
| IMF | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://data.imf.org/) |
| OECD | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://data-explorer.oecd.org/) |
| BIS | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://data.bis.org/) |
| ECB | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://data.ecb.europa.eu/) |
| Eurostat | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://ec.europa.eu/eurostat/) |
| ILOSTAT | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://ilostat.ilo.org/) |
| WTO | `WTO_API_KEY` | API credential candidate | P2 | [Official portal](https://stats.wto.org/) |
| UN Comtrade | `COMTRADE_API_KEY` | Optional for preview; required for subscribed endpoints | P1 | [Official portal](https://uncomtrade.org/docs/api-subscription-keys/) |
| UN Population | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://population.un.org/wpp/) |
| FAOSTAT | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.fao.org/faostat/) |
| AISStream | `AISSTREAM_API_KEY` | API key candidate | P2 | [Official portal](https://aisstream.io/) |
| AISHub | — | Contributor account / data-sharing conditional | P3 | [Official portal](https://www.aishub.net/) |
| Open Waters | — | Public/community or conditional access; auth unverified | P3 | [Official portal](https://openwaters.io/) |
| Open AIS | — | Contributor account / data-sharing conditional | P3 | [Official portal](https://open-ais.com/) |
| MarineCadastre | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://marinecadastre.gov/) |
| Global Fishing Watch | `GFW_API_TOKEN` | Access token | P2 | [Official portal](https://globalfishingwatch.org/our-apis/documentation/docs/authentication) |
| Equasis | — | Account or manual access; API unverified | P3 | [Official portal](https://www.equasis.org/) |
| IMO GISIS | — | Account or manual access; API unverified | P3 | [Official portal](https://gisis.imo.org/) |
| PortWatch | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://portwatch.imf.org/) |
| World Port Index | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://msi.nga.mil/Publications/WPI) |
| UNCTAD | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://unctadstat.unctad.org/) |
| BTS | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.bts.gov/) |
| USACE | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.iwr.usace.army.mil/) |
| OpenSky | `OPENSKY_CLIENT_ID`, `OPENSKY_CLIENT_SECRET` | OAuth2 client pair | P2 | [Official portal](https://opensky-network.org/about/faq) |
| ADSB.lol | — | Public/community or conditional access; auth unverified | P3 | [Official portal](https://api.adsb.lol/) |
| ADSB.fi | — | Public/community or conditional access; auth unverified | P3 | [Official portal](https://adsb.fi/) |
| Airplanes.live | — | Public/community or conditional access; auth unverified | P3 | [Official portal](https://airplanes.live/) |
| AvioADSB | — | Public/community or conditional access; auth unverified | P3 | [Official portal](https://avioadsb.org/) |
| Copernicus | `COPERNICUS_CLIENT_ID`, `COPERNICUS_CLIENT_SECRET` | OAuth2 client pair | P2 | [Official portal](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Overview/Authentication.html) |
| NASA Earthdata | `EARTHDATA_TOKEN` | Account/token for selected downloads | P2 | [Official portal](https://urs.earthdata.nasa.gov/) |
| NOAA | `NOAA_CDO_TOKEN` | Endpoint-specific token | P2 | [Official portal](https://www.ncdc.noaa.gov/cdo-web/token) |
| GDELT | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.gdeltproject.org/) |
| USAspending | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://api.usaspending.gov/) |
| SAM.gov | `DATA_GOV_API_KEY` | Shared gateway key, endpoint-dependent | P1 | [Official portal](https://api.data.gov/signup/) |
| FDA | `DATA_GOV_API_KEY` | Shared gateway key, endpoint-dependent | P1 | [Official portal](https://api.data.gov/signup/) |
| EPA | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://echo.epa.gov/tools/web-services) |
| USPTO | `USPTO_ODP_API_KEY` | Endpoint-specific API key candidate | P2 | [Official portal](https://data.uspto.gov/) |
| FEC | `DATA_GOV_API_KEY` | Shared gateway key, endpoint-dependent | P1 | [Official portal](https://api.data.gov/signup/) |
| ClinicalTrials | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://clinicaltrials.gov/data-api/about-api) |
| OFAC | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://ofac.treasury.gov/) |
| Alpha Vantage | `ALPHA_VANTAGE_API_KEY` | API key | P3 | [Official portal](https://www.alphavantage.co/support/#api-key) |
| Finnhub | `FINNHUB_API_KEY` | API key | P0 | [Official portal](https://finnhub.io/) |
| Twelve Data | `TWELVE_DATA_API_KEY` | API key | P3 | [Official portal](https://twelvedata.com/) |
| Tiingo | `TIINGO_API_TOKEN` | API token | P3 | [Official portal](https://www.tiingo.com/) |
| Massive | `MASSIVE_API_KEY` | API key | P0 | [Official portal](https://massive.com/dashboard/keys) |
| Stooq | — | Public-facing data; no supported free commercial API assumed | P3 | [Official portal](https://stooq.com/) |
| Yahoo Finance | — | Public-facing data; no supported free commercial API assumed | P3 | [Official portal](https://finance.yahoo.com/) |
| Kenneth French | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html) |
| Wikimedia | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://wikitech.wikimedia.org/wiki/Analytics/AQS/Pageviews) |
| OSHA | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.osha.gov/) |
| FEMA | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.fema.gov/) |
| USDA | `USDA_NASS_API_KEY` | Endpoint-specific API key candidate | P2 | [Official portal](https://quickstats.nass.usda.gov/api) |
| Senate LDA | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://lda.senate.gov/) |
| House disclosures | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://disclosures-clerk.house.gov/) |
| Senate disclosures | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://efdsearch.senate.gov/) |
| Nasdaq Trader | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.nasdaqtrader.com/) |
| Financial Modeling Prep | `FMP_API_KEY` | API key | P0 | [Official portal](https://financialmodelingprep.com/) |
| New York Fed Markets API | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://markets.newyorkfed.org/static/docs/markets-api.html) |
| OFR Short-term Funding Monitor | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.financialresearch.gov/short-term-funding-monitor/api/) |
| OFR Financial Stress Index | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.financialresearch.gov/financial-stress-index/) |
| Federal Reserve Stress Tests | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.federalreserve.gov/supervisionreg/dfa-stress-tests.htm) |
| Companies House | `COMPANIES_HOUSE_API_KEY` | API key | P1 | [Official portal](https://developer.company-information.service.gov.uk/get-started/) |
| OpenCorporates | `OPENCORPORATES_API_TOKEN` | Conditional token | Deferred | [Official portal](https://api.opencorporates.com/) |
| Wikidata | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.wikidata.org/wiki/Wikidata:Licensing) |
| OpenSanctions | `OPENSANCTIONS_API_KEY` | Conditional access | Deferred | [Official portal](https://www.opensanctions.org/docs/api/) |
| SEC Form 13F | `SEC_CONTACT` | Public bulk; contact header for automated requests | P0 | [Official portal](https://www.sec.gov/data-research/sec-data-resources) |
| BEA Input-Output Accounts | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.bea.gov/data/industries/input-output-accounts-data) |
| OECD ICIO | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.oecd.org/en/data/datasets/inter-country-input-output-tables.html) |
| OECD TiVA | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.oecd.org/en/data/datasets/global-value-chain-data-across-trade-multinationals-and-services.html) |
| USITC DataWeb | `USITC_API_KEY` | Account/API key | P1 | [Official portal](https://dataweb.usitc.gov/api-key) |
| World Bank WITS | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://wits.worldbank.org/witsapiintro.aspx) |
| USGS Mineral Commodity Summaries | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.usgs.gov/centers/national-minerals-information-center/mineral-commodity-summaries) |
| EIA Hourly Electric Grid Monitor | `EIA_API_KEY` | API key; bulk keyless | P1 | [Official portal](https://www.eia.gov/opendata/v1/register.php) |
| NHTSA vPIC | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://vpic.nhtsa.dot.gov/api/) |
| NHTSA Recalls and Investigations | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.nhtsa.gov/nhtsa-datasets-and-apis) |
| Census LEHD | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://lehd.ces.census.gov/data/) |
| BLS QCEW | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.bls.gov/cew/data.htm) |
| NASA FIRMS | `FIRMS_MAP_KEY` | API map key | P2 | [Official portal](https://firms.modaps.eosdis.nasa.gov/api/map_key/) |
| USGS Earthquake API | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://earthquake.usgs.gov/fdsnws/event/1/) |
| GDACS | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.gdacs.org/) |
| Open-Meteo | `OPEN_METEO_API_KEY` | Keyless noncommercial; commercial key deferred | P3 | [Official portal](https://open-meteo.com/en/pricing) |
| ENTSO-E | `ENTSOE_API_TOKEN` | Registered access token candidate | P2 | [Official portal](https://transparency.entsoe.eu/) |
| EPO OPS | `EPO_CLIENT_KEY`, `EPO_CLIENT_SECRET` | OAuth client pair | P2 | [Official portal](https://developers.epo.org/) |
| OpenAlex | `OPENALEX_API_KEY` | Optional for casual; needed for scale | P2 | [Official portal](https://openalex.org/settings/api) |
| CourtListener | `COURTLISTENER_API_TOKEN` | Authenticated API token candidate | P2 | [Official portal](https://wiki.free.law/c/courtlistener/help/api/rest/v4/api-usage) |
| CoinGecko | `COINGECKO_DEMO_API_KEY` | Demo key | P3 | [Official portal](https://www.coingecko.com/en/api/pricing) |
| DefiLlama | `DEFILLAMA_PRO_API_KEY` | Keyless free endpoints; Pro key deferred | P3 | [Official portal](https://api-docs.defillama.com/) |
| Alpaca Market Data | `ALPACA_API_KEY_ID`, `ALPACA_API_SECRET_KEY` | API key pair | P3 | [Official portal](https://docs.alpaca.markets/us/docs/about-market-data-api) |
| SEC Insider Transactions | `SEC_CONTACT` | Public bulk; contact header for automated requests | P0 | [Official portal](https://www.sec.gov/data-research/sec-data-resources) |
| SEC Form N-PORT | `SEC_CONTACT` | Public bulk; contact header for automated requests | P0 | [Official portal](https://www.sec.gov/data-research/sec-data-resources) |
| api.data.gov | `DATA_GOV_API_KEY` | Shared gateway key, endpoint-dependent | P1 | [Official portal](https://api.data.gov/signup/) |
| Worldwide Governance Indicators | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.worldbank.org/en/publication/worldwide-governance-indicators) |
| OpenAI API | `OPENAI_API_KEY` | API key; paid optional | Deferred | [Official portal](https://platform.openai.com/api-keys) |
| Daloopa | `DALOOPA_API_KEY` | Commercial API deferred | Deferred | [Official portal](https://www.daloopa.com/) |
| OpenStreetMap | — | Public data/bulk or keyless candidate | P1 | [Official portal](https://www.openstreetmap.org/copyright) |

## Acquisition waves
P0: verify existing SEC contact, FRED/Massive/Finnhub/FMP only via redacted low-cost tests; OpenFIGI optional. P1: BEA, EIA, Companies House, BLS, Census, EDINET, DART, Comtrade, USITC and participating api.data.gov services where needed. P2: transport, imagery, patents, research, court and other specialist access after pilot scope, eligibility and rights checks. P3/deferred: alternate market feeds and digital assets only if justified; no paid access by default. Keyless sources (World Bank, GLEIF, NY Fed, OFR, SEC bulk etc.) may be implemented before key acquisition. Never register ineligible accounts or circumvent restrictions.

## Infrastructure credentials (not data sources)
Existing workflow references CLOUDFLARE_API_TOKEN and GH_TOKEN. Keep deployment tokens scoped to deployment only; use built-in GitHub Actions token where feasible. OpenAI API usage is separate from ChatGPT; disable hosted calls unless a budget and explicit authorization exist. Local Ollama does not require API key; model license, hardware and local access controls still apply. Local data, UI, calculators and user-uploaded files need no external key. Use secret manager/GitHub Actions secrets for ingestion, Cloudflare Worker secrets for authorized server-side requests, and no secret-bearing artifacts. Use account eligibility and provider-specific terms. No secrets were read or created in this release.

## Newly recorded access paths

| Source | Credential reference | Access | Priority | Setup |
|---|---|---|---|---|
| USGS Landsat / M2M | `USGS_M2M_USERNAME`, `USGS_M2M_APPLICATION_TOKEN` | Registered account and application token; username is identifier not key | P2 | [Official portal](https://ers.cr.usgs.gov/register) |
| PatentsView / USPTO ODP | `USPTO_ODP_API_KEY` | Existing proposed ODP credential; endpoint-dependent | P2 | [Official portal](https://data.uspto.gov/) |
Landsat M2M username is an account identifier, not an additional API key. PatentsView uses the existing proposed ODP reference; live endpoint verification pending. No credentials obtained.

## Global monitoring credential additions

| Source | Credential reference | Access | Priority | Documentation |
|---|---|---|---|---|
| NOAA NWS API | — | Keyless contact User-Agent currently; future key may be required | P1 | [Provider](https://www.weather.gov/documentation/services-web-api) |
| ECMWF Open Data | — | Open download; no key for public subset | P1 | [Provider](https://www.ecmwf.int/en/forecasts/datasets/open-data) |
| Copernicus Climate Data Store (ERA5) | `CDS_API_TOKEN` | Personal access token; separate from Sentinel Hub OAuth | P1 | [Provider](https://cds.climate.copernicus.eu/en/how-to-api) |
| NASA POWER | — | Public REST API candidate | P1 | [Provider](https://power.larc.nasa.gov/docs/services/api/) |
| NASA GPM IMERG | `EARTHDATA_TOKEN` | Reuse Earthdata account/token where required | P2 | [Provider](https://gpm.nasa.gov/data/imerg) |
| Copernicus GloFAS | `CDS_API_TOKEN` | CDS/CEMS data access; endpoint dependent | P2 | [Provider](https://global-flood.emergency.copernicus.eu/general-information/about-glofas/) |
| US Drought Monitor / NIDIS | — | Public GIS and statistical downloads | P1 | [Provider](https://www.drought.gov/data-download) |
| NOAA CPC ENSO | — | Public reports/data | P1 | [Provider](https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml) |
| Ember electricity data | `EMBER_API_KEY` | Registered API key | P1 | [Provider](https://ember-energy.org/data/api/) |
| IEA Monthly Electricity Statistics | — | Free dataset download | P1 | [Provider](https://www.iea.org/data-and-statistics/data-product/monthly-electricity-statistics) |
| Global Energy Monitor | — | Public download; dataset/form dependent | P1 | [Provider](https://globalenergymonitor.org/download-data) |
| Elexon Insights | — | Public API, no key | P1 | [Provider](https://developer.data.elexon.co.uk/) |
| IESO Ontario | — | Public reports/downloads | P2 | [Provider](https://www.ieso.ca/power-data/data-directory) |
| AEMO NEMWeb | — | Public market data files; authentication dataset-dependent | P2 | [Provider](https://www.aemo.com.au/energy-systems/electricity/national-electricity-market-nem/data-nem) |
| PJM Data Miner | `PJM_API_KEY` | Registered API key; approval required | P3 | [Provider](https://www.pjm.com/markets-and-operations/etools/data-miner-2/) |
| Grid Status hosted API | `GRIDSTATUS_API_KEY` | Free account/limited tier candidate | P3 | [Provider](https://www.gridstatus.io/products/api) |
| Electricity Maps | `ELECTRICITY_MAPS_API_TOKEN` | Conditional research access; commercial paid | Deferred | [Provider](https://app.electricitymaps.com/api) |
| NY Fed Global Supply Chain Pressure Index | — | Public index download | P1 | [Provider](https://www.newyorkfed.org/research/policy/gscpi) |
| Kiel Trade Indicator | — | Public CSV download | P1 | [Provider](https://www.kielinstitut.de/research/topics/international-trade/kiel-trade-indicator/) |
| OECD Composite Leading Indicators | — | Existing OECD SDMX access | P1 | [Provider](https://www.oecd.org/en/data/datasets/oecd-composite-leading-indicators-clis.html) |
| Dallas Fed Weekly Economic Index | `FRED_API_KEY` | Public download or existing FRED key | P1 | [Provider](https://www.dallasfed.org/research/wei) |
| Chicago Fed NFCI / ANFCI | `FRED_API_KEY` | Public download or existing FRED key | P1 | [Provider](https://www.chicagofed.org/research/data/nfci/current-data) |
| Global EPU / WUI | — | Public research downloads; WUI https://www.policyuncertainty.com/wui_quarterly.html | P1 | [Provider](https://www.policyuncertainty.com/global_monthly.html) |
| Geopolitical Risk Index | — | Public research download | P1 | [Provider](https://policyuncertainty.com/gpr.html) |
| World Bank Pink Sheet | — | Public dataset; existing World Bank source | P1 | [Provider](https://www.worldbank.org/en/research/commodity-markets) |
| FAO Food Price Index | — | Public download | P1 | [Provider](https://www.fao.org/worldfoodsituation/foodpricesindex/en/) |
| Cboe VIX historical data | — | Public historical download; real-time licensed separately | P3 | [Provider](https://www.cboe.com/tradable-products/vix/vix-historical-data) |
Acquire CDS_API_TOKEN and EMBER_API_KEY first if eligible. PJM_API_KEY and GRIDSTATUS_API_KEY are optional/restricted; ELECTRICITY_MAPS_API_TOKEN deferred. Reuse Earthdata and FRED references. All new names are proposed, not actual values or proof of configured secrets.

## NASA access extension

| Source | Credential reference | Access | Priority |
|---|---|---|---|
| NASA Black Marble | `EARTHDATA_TOKEN` | Earthdata/LAADS account and token where required | P2 |
| NASA HLS | `EARTHDATA_TOKEN` | Earthdata login for open COG data | P2 |
| NASA MODIS vegetation indices | `EARTHDATA_TOKEN` | Earthdata archive access; exact collection required | P2 |
| NASA SMAP | `EARTHDATA_TOKEN` | Earthdata/NSIDC access as applicable | P2 |
| NASA GRACE / GRACE-FO | `EARTHDATA_TOKEN` | Earthdata/PO.DAAC as applicable | P2 |
| NASA TEMPO | `EARTHDATA_TOKEN` | Earthdata collection and application access to validate | P2 |
| NASA OCO-2 | `EARTHDATA_TOKEN` | Earthdata data access candidate | P2 |
| NASA OPERA | `EARTHDATA_TOKEN` | NASA archive/Earthdata access per product | P2 |
| NASA MERRA-2 | `EARTHDATA_TOKEN` | GES DISC/Earthdata access per collection | P2 |
| NASA GHRSST MUR | `EARTHDATA_TOKEN` | PO.DAAC/Earthdata access per endpoint | P2 |
| NASA MODIS snow cover | `EARTHDATA_TOKEN` | Earthdata/NSIDC collection access | P2 |
| NASA DONKI | `DATA_GOV_API_KEY` | NASA Open APIs shared key; check endpoint quota | P2 |
| NASA TechPort | — | Direct API documents session token obtained per session; gateway alternative listed; verify current supported auth before naming static secret | P2 |
| NASA TechTransfer | `DATA_GOV_API_KEY` | NASA Open APIs gateway candidate; verify route auth | P2 |
| NASA NTRS | — | Public API candidate; verify document access and limits | P2 |
| NASA EONET | — | Public API candidate | P2 |
| NASA CMR | `EARTHDATA_TOKEN` | Public search where allowed; authenticated access for protected results | P1 |
| NASA Harmony | `EARTHDATA_TOKEN` | Earthdata bearer token and supported collection | P2 |
| NASA GIBS | — | Public tile service candidate | P1 |
| NASA Open APIs | `DATA_GOV_API_KEY` | Existing api.data.gov credential; endpoint-specific | P1 |
Reuse EARTHDATA_TOKEN, DATA_GOV_API_KEY and existing FIRMS_MAP_KEY; no additional permanent secret names assumed. Earthdata tokens expire after 60 days: https://urs.earthdata.nasa.gov/documentation/for_users/user_token. TechPort direct session token is distinct; verify gateway/direct access before implementing. No account access tested.

## Additional NASA services

| Source | Credential | Access |
|---|---|---|
| NASA OSDR | No new permanent key | Public API candidate; controlled access excluded |
| NASA EPIC | No new permanent key | Direct public API candidate; optional gateway reuses DATA_GOV_API_KEY |
| NASA Image and Video Library | No new permanent key | Direct public API candidate |
| NASA Earthdata mission and product notices | No new permanent key | Public notices; manual review fallback; machine-readable access not assumed |
Credential health extends UI-027. Dated quotas and expiry are observations, not guarantees. No new secret names. FIRMS replacement must be confirmed before testing.

## Verified credential smoke check — November 26, 2026 EST
GitHub Actions [run 45925022494](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45925022494) passed on main at `1c2c7a94dc8399a6889f326b1c542b57c73f4297`. Earthdata CMR GraphQL metadata sample passed (bearer header supplied; public metadata may not require authentication, so no proof of protected collection download); NASA DONKI CME sample passed (rate headers 2500/hour, 2499 remaining); replacement FIRMS status passed (5000 transactions/10 minutes, 0 current transactions). Owner confirmed key replacement and supplied Earthdata expiration January 25, 2027 20:36 EST (January 26 01:36 UTC); recommend rotation January 18. No secret values or response payloads stored. See [structured evidence](NASA_VERIFIED_ACCESS.csv). All broader endpoints, dataset downloads, licensing and feature implementation remain unverified. Quotas are dated observations, not guarantees.

## EIA approved source access

| Source | Access |
|---|---|
| EIA bulk download facility | Keyless public HTTPS manifest and archives |
| EIA Residential Energy Consumption Survey (RECS) | Public published tables; public-use data separately review |
| EIA Commercial Buildings Energy Consumption Survey (CBECS) | Public published tables |
| EIA Manufacturing Energy Consumption Survey (MECS) | Public published tables |
| EIA outlook edition archives | Public archives; API subsets reuse EIA_API_KEY |
| EIA release schedule | Public schedule and report pages; machine-readable availability unverified |
Initial root sample passed (14 routes); WTI query failed and old manifest redirected. See [EIA approved capabilities](EIA_APPROVED_CAPABILITIES.md). No new secret names.

## Follow-up verification — November 26, 2026 EST
[Run 45926277599](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45926277599) on the corrected PR #35 branch: root route catalog passed (14 routes); WTI sample timed out (TimeoutError); canonical keyless bulk manifest passed (29 archive records). Overall workflow failed because WTI did not return. Root catalog access and manifest availability verified; actual price-series entitlement and archive downloads remain unverified. Do not rotate the key solely because a data request timed out. Next: test a bounded alternate documented v2 series endpoint and one additional leaf independently with backoff. No archive download, secret values or runtime changes in approval PR.

## Owner browser verification — 2026-11-26 EST
Owner supplied a successful JSON response for `GET /v2/seriesid/PET.RWTC.D?length=1&api_key=[REDACTED]` from an independent browser. Response API version 2.1.14, total 10,286 observations, daily frequency, series RWTC, period 2026-11-03, value 99.64 USD/barrel. This is owner-supplied sample evidence, not an independently executed runner test or a freshness claim. No credential value, URL containing an actual key, or full response stored. Previous GitHub Actions run 45926570342 timed out for both data endpoints while root catalog and manifest passed. The browser request omitted date and sort parameters; runner and request-shape effects are not yet isolated. One bounded follow-up workflow uses the same minimal WTI query (`length=1` and key), retains the independent electricity sample and the strict data-series gate; no repetitive retries or deployment. If it still times out, retain runner failure and investigate provider/network behavior before enabling API ingestion. Bulk manifest access verified separately; archive content not yet tested.

## Runner WTI sample success — November 26, 2026 EST
[Run 45933593412](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45933593412) at commit 66d00be65ee86206604fafe9b189e55cc67fa485: root catalog passed (14 routes); minimal WTI seriesid sample returned one valid finite observation; electricity retail sample timed out; actual data-series gate passed. Canonical keyless manifest returned HTTP 406 after addition of explicit Accept: application/json to all requests. Earlier manifest runs passed with 29 records without this explicit header. Header-specific negotiation is a plausible cause, not proven. Follow-up retains API Accept: application/json and restores the earlier header behavior for manifest only; manifest and actual data-series gates remain mandatory. Overall previous run failed. WTI runner access now demonstrated, electricity access, individual archive contents, other routes, production ingestion and series rights remain unverified. No secret values or raw response payloads stored.

## BEA and EIA public fallback checkpoint
See [initial audit](BEA_INITIAL_AUDIT_EIA_FALLBACK.md). EIA catalog/WTI/manifest passed in run 45933848699; direct electricity and seriesid timed out in 45934167699. BEA key owner-reported; live checks pending. No new secrets.

## Observed runner results — November 26, 2026 EST
[Run 45934513790](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45934513790): keyless EIA published-table job passed, validating Colorado residential September 2026 price 17.88 cents/kWh, release November 24, 2026. Direct electricity API remains unverified. BEA catalog and NIPA requests both returned HTTP 503; credential validity remains unverified. This is not proof of invalid key or provider-wide outage. Avoid immediate repeated retries. Overall workflow failed; no gate bypass or production ingestion.

## Successful main-branch verification — November 26, 2026 EST
[Run 45934899614](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45934899614) completed successfully on commit fca5833664cefdec557257057bb31845b45167a7 at 2026-11-27T03:34:03Z. BEA catalog returned 13 dataset names: APIDatasetMetaData, FixedAssets, GDPbyIndustry, IIP, ITA, InputOutput, IntlServSTA, IntlServTrade, MNE, NIPA, NIUnderlyingDetail, Regional, UnderlyingGDPbyIndustry. NIPA T10101 annual 2024 real GDP growth observation passed series, period, numeric and unit validation. Previous HTTP 503 remains historical evidence; current sample access passed. EIA published Table 5.6.A also passed (Colorado residential September 2026, 17.88 cents/kWh, release November 24, 2026); direct electricity API remains unverified. No key values, raw responses, actual GDP numerical value (not logged), or production deployment. Catalog success does not establish access to every dataset or table. Detailed BEA capability audit and owner approval of any extensions remain pending.

## BEA approved scope
22 approved capabilities: 8 new permanent IDs, 14 existing-ID extensions; 432 total features, 205 source records and 54 credential/contact references. [Implementation specifications](BEA_APPROVED_CAPABILITIES.md) and [approved map](BEA_APPROVED_PROPOSAL_MAP.csv). 13 catalog names and one NIPA sample passed; metadata discovery stopped on HTTP 503; leaf verification and runtime pending. No new keys, paid access or deployment.

| Source | Credential reference | Access | Priority | Documentation |
|---|---|---|---|---|
| BEA national accounts and archives | — | Public published data / archive candidate | P2 | https://www.bea.gov/itable/national-gdp-and-personal-income |
| BEA industry accounts | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/economic-accounts/industry |
| BEA KLEMS | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/special-topics/integrated-industry-level-production-account-klems |
| BEA fixed assets | — | Public published data / archive candidate | P2 | https://www.bea.gov/itable/fixed-assets |
| BEA regional accounts | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/economic-accounts/regional/ |
| BEA direct investment and MNE | — | Public published data / archive candidate | P2 | https://bea.gov/itable/direct-investment-multinational-enterprises |
| BEA international accounts | — | Public published data / archive candidate | P2 | https://bea.gov/data/economic-accounts/international |
| BEA integrated macroeconomic accounts | — | Public published data / archive candidate | P2 | https://bea.gov/data/special-topics/integrated-macroeconomic-accounts |
| BEA distribution of personal income | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/special-topics/distribution-of-personal-income |
| BEA arts and culture | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/special-topics/arts-and-culture/ |
| BEA outdoor recreation | — | Public published data / archive candidate | P2 | https://bea.gov/data/special-topics/outdoor-recreation |
| BEA travel and tourism | — | Public published data / archive candidate | P2 | https://bea.gov/data/special-topics/travel-and-tourism |
| BEA health care | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/special-topics |
| BEA digital economy | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/special-topics/digital-economy |
| BEA marine and coastal economy | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/special-topics/marine-economy |
| BEA space economy | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/special-topics |
| BEA small business | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/special-topics |
| BEA household production | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/special-topics/household-production |
| BEA research and innovation | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/special-topics |
| BEA releases and discontinuation notices | — | Public published data / archive candidate | P2 | https://www.bea.gov/data/discontinued-or-delayed-statistics |
| Federal Reserve Z.1 integrated macroeconomic accounts | — | Public published data / archive candidate | P2 | https://www.federalreserve.gov/releases/z1/ |

## OpenFIGI owner-approved scope
Existing `OPENFIGI_API_KEY` (P0) reported configured by owner; no new credential. Documented keyed limits 250 mapping requests/min, 100 jobs/request, 20 search/filter requests/min. Live authentication pending. [Approved scope](OPENFIGI_APPROVED_CAPABILITIES.md).

## Companies House owner-approved scope
Owner approved all 36 Companies House capabilities on 2026-11-26 ET: five new permanent IDs, 31 existing/new-ID scope extensions; 441 features, 210 source/access rows, 55 distinct credential/contact references. [Approved specifications](COMPANIES_HOUSE_APPROVED_CAPABILITIES.md) and [proposal map](COMPANIES_HOUSE_APPROVED_PROPOSAL_MAP.csv). REST run 45939207721: nine HTTP 200 responses incl document metadata; one PSC statements sample HTTP 404. Owner reports both keys configured; streaming companies connection authenticated; other feeds and event handling unverified. No substantial application coding, deployment or paid access. Existing COMPANIES_HOUSE_API_KEY reused for document metadata; new COMPANIES_HOUSE_STREAM_KEY recorded by name only; owner reports added; companies stream authenticated. Three bulk products keyless.

## Streaming credential evidence — 2026-11-26 ET
Streaming run [45939595228](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45939595228), job 140310601111, independently inspected: GET /companies returned HTTP 200; credential accepted. No event payload read, stored or logged. Other eight endpoints, event schema, catch-up and long-running behavior unverified. No production activation.

## EDINET owner-approved scope and evidence
Owner approved all 29 EDINET capabilities on 2026-11-27 ET: four new permanent IDs and 25 extensions, 445 features, 212 source/access records, 55 distinct credential/contact references. [Approved specifications](EDINET_APPROVED_CAPABILITIES.md) and [proposal map](EDINET_APPROVED_PROPOSAL_MAP.csv). Existing EDINET_API_KEY reused; two keyless reference source rows added. Independently inspected run 45942026150: six HTTP 200 responses; both list modes returned 333 records on 2026-11-25 JST; document types 1, 2, 3, 5 container checks passed; type 4 no eligible fixture, untested. No application coding, paid access or deployment.

## Open DART owner-approved scope and evidence
Owner approved all 45 Open DART capabilities on 2026-11-27 ET: four new permanent IDs and 41 extensions; 449 features, 214 source/access records, 55 distinct credential/contact references. [Approved specifications](OPEN_DART_APPROVED_CAPABILITIES.md) and [proposal map](OPEN_DART_APPROVED_PROPOSAL_MAP.csv). Existing DART_API_KEY reused; two bulk-download candidate source rows added. Independently inspected run 45944282686: eight HTTP 200 responses, seven JSON application status 000 and corporate-code ZIP container passed. Full leaf schemas, Korean-host parity, bulk access and contents unverified. No substantial application coding, paid access or deployment.

## FINRA owner-approved scope and evidence
Owner approved all 33 FINRA capabilities on 2026-11-27 ET: seven new permanent IDs and 26 extensions; 456 features, 214 source/access records, 55 distinct credential/contact references (counts subject to final registry validation). [Approved specifications](FINRA_APPROVED_CAPABILITIES.md) and [proposal map](FINRA_APPROVED_PROPOSAL_MAP.csv). Run 46003156214 attempt 2, job 140552773809: seven HTTP 200; OAuth, metadata and five bounded public datasets passed. Both existing FINRA credential references reused. Noncommercial authorized research only; no paid fallback or upgrade; proposed 1 GB/month project budget below 10 GB provider cap, runtime metering pending. Commercial/public distribution and competing product activation blocked pending rights review. No substantial application coding or deployment.

## Owner-approved conditional licensing — 2026-11-27
See [provider licensing decisions](PROVIDER_LICENSING_DECISIONS.md). OpenCorporates qualifying free share-alike application may be pursued; provider eligibility and database boundary pending. OpenSanctions keyless noncommercial bulk/Yente route approved for planning; hosted key deferred unless eligibility established. UN Comtrade free tier remains approved. No paid access, blanket relicensing, publication, production ingestion or new feature IDs authorized by this decision.


## UN Comtrade owner-approved scope
Owner approved all 36 UN Comtrade capabilities on 2026-11-27 ET: five new permanent IDs and 31 extensions; 461 features, 214 sources/access records, 55 distinct credential/contact references (subject to final registry validation). [Approved specifications](COMTRADE_APPROVED_CAPABILITIES.md) and [proposal map](COMTRADE_APPROVED_PROPOSAL_MAP.csv). Run 46017881854, job 140569590630: five HTTP 200; annual/monthly merchandise, availability and release updates nonempty; annual services empty, content unverified. Existing COMTRADE_API_KEY reused; authenticated-header access verified, key enforcement not independently tested. Free access only, provider 500 calls/day and 100,000 records/request; proposed local 400/day and 10,000/request, runtime metering pending. No paid fallback, premium/trial/bulk/async, external raw redistribution or commercial activation pending rights review. Historical AIS archive only. No substantial application code or deployment.

## Batch 1 owner-approved scope and verification
Owner approved all 63 Batch 1 capabilities on 2026-11-27 ET: ten new permanent IDs and 53 extensions; proposed registry 471 features, 214 sources/access records, 55 distinct credential/contact references. [Approved specifications](FREE_API_BATCH_1_APPROVED_CAPABILITIES.md) and [proposal map](FREE_API_BATCH_1_APPROVED_PROPOSAL_MAP.csv). Run 46026134435: six bounded verification jobs passed; USDA missing, deferred until last, no network request. WTO Timeseries sample passed after legacy Latin-1 fallback; textual fidelity and ePing/QR/TFAD remain unverified. USITC account only; trade report extraction pending. BLS, Census, NOAA, OpenAlex bounded samples passed, OpenAlex free budget and zero prepaid balance checked. No paid access, trials, cards, overages, production ingestion or substantial application coding. Full endpoint and field rights, quota enforcement, historical coverage and production runtime remain pending.

## Batch 2 owner-approved scope and verification
Owner approved all 46 Batch 2 capabilities on 2026-11-27 ET: 12 new permanent IDs and 34 extensions; proposed registry 483 features, 214 source/access records, 55 existing credential/contact references. [Approved specifications](FREE_API_BATCH_2_APPROVED_CAPABILITIES.md) and [proposal map](FREE_API_BATCH_2_APPROVED_PROPOSAL_MAP.csv). Run 46036343357: four providers passed bounded metadata/sample checks (13 HTTP 200); USPTO missing, zero requests, deferred at owner direction; six patent roadmap capabilities approved but not activated. USDA remains last. Zero paid access; no paid fallback, cards, trials, overages, paid storage/egress, imagery downloads, climate retrieval or production ingestion. Dataset-specific rights, endpoint entitlements, exact account quotas, runtime quota enforcement and full application tests remain gated.

## Batch 3 owner-approved scope and verification
Owner approved all 63 Batch 3 capabilities on 2026-11-27 ET: seven new permanent IDs and 56 extensions, including extensions of shared new IDs; proposed registry 490 features, 214 source/access records, 55 existing named credential/contact references. [Approved specifications](FREE_API_BATCH_3_APPROVED_CAPABILITIES.md) and [proposal map](FREE_API_BATCH_3_APPROVED_PROPOSAL_MAP.csv). Run 46066377708: EPO and CourtListener bounded probes passed; Grid Status authenticated usage passed but full catalog failed. Corrected run 46066615949: Grid Status free-plan usage, quota headroom and single-dataset metadata passed; full catalog and time-series entitlement remain unverified. ENTSO-E and PJM missing runner secrets, zero requests, deferred; PJM internal-only raw and derived data. No paid access, PACER purchases, premium endpoints, paid fallback, bulk downloads, production ingestion or deployment. Dataset rights, exact account quotas, full endpoint entitlement and runtime enforcement remain gated. Future Grid Status probe manual-only; USPTO deferred; USDA last.

## Batch 4 owner-approved scope
Owner approved all 63 Batch 4 capabilities and 13 alternative-source entries on 2026-11-27 ET. Fourteen new permanent feature IDs and 49 extensions; 504 feature and coverage rows, 217 source/access rows and 55 unchanged named credential references. Three distinct statistical dataset sources added; ten approved alternative entries consolidated under existing providers. [Approved specifications](FREE_API_BATCH_4_APPROVED_CAPABILITIES.md), [permanent ID map](FREE_API_BATCH_4_APPROVED_PROPOSAL_MAP.csv), [source reconciliation](FREE_API_BATCH_4_APPROVED_SOURCE_MAP.csv), [audit](FREE_API_BATCH_4_CAPABILITY_AUDIT.md). AISStream and Global Fishing Watch credentials owner-reported obtained, not read or tested; rights gated. OpenSky deferred, no anonymous workaround. No provider requests, bulk downloads, paid access or production activation. Public aggregate alternatives remain unverified candidates; historical research only with dataset-specific permission, free entitlement, quota enforcement and retention/redistribution controls. No live operational tracking or sensitive targeting. Earlier provider deferrals preserved; USDA last.

| New dataset source | Credential reference | Access |
|---|---|---|
| FAA Operations and Performance Data | — | Public statistical candidate; rights and live access unverified |
| NOAA Fisheries Commercial Landings | — | Public statistical candidate; rights and live access unverified |
| FAO Fishery and Aquaculture Statistics | — | Public statistical candidate; rights and live access unverified |

## Batch 5 owner-approved scope
Owner approved 67 Batch 5 capabilities and 16 alternative-source entries on 2026-11-27 ET. Sixteen new permanent IDs and 51 extensions; 520 features and matching coverage records, 219 source/access rows and 55 unchanged named credential references. SEC Form N-MFP and N-CEN added as distinct dataset families reusing SEC_CONTACT; fourteen alternative entries consolidated under existing providers. [Approved specifications](FREE_API_BATCH_5_APPROVED_CAPABILITIES.md), [permanent ID map](FREE_API_BATCH_5_APPROVED_PROPOSAL_MAP.csv), [source reconciliation](FREE_API_BATCH_5_APPROVED_SOURCE_MAP.csv), [audit](FREE_API_BATCH_5_CAPABILITY_AUDIT.md). Run 46094182971: one authenticated OpenFIGI mapping and one keyless CFTC aggregate COT row passed; prior FINRA verification retained. Five newly configured keys owner-reported, not read or tested; seven commercial-market vendors rights-gated. No paid access, brokerage operations, bulk downloads or production activation. Exact dataset rights, endpoint entitlement, account quota and runtime enforcement remain gated. Digital assets Batch 6; USDA last.

Both new SEC dataset entries reuse `SEC_CONTACT` (contact header, not a key). OpenFIGI bounded authenticated mapping verified; CFTC bounded keyless COT verified. Other endpoint families and publication rights unverified.


## Batch 6/7 and PDF reconciliation (owner approved; proposed merge)
See [final acquisition audit](FINAL_ACQUISITION_BATCHES_6_7.md): 520 unchanged feature rows, 223 source/access rows, 57 distinct data references; 44 present on run 46101096414, 13 absent; source-specific samples and gaps recorded. No production activation, all free-only. New feature ideas remain temporary pending explicit approval.


Final approved acquisition: 528 requirements, 223 source/access rows, 57 credential references. See [approved scope and follow-up diagnostics](FINAL_ACQUISITION_APPROVED.md). Tiingo auth-only and FEC bounded corrected sample passed; CoinGecko and USDA unresolved, all existing gates retained.
