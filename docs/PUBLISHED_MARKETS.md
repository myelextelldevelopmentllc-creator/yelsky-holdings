# Published market aggregates

## SEC studies and issuer notices

Open **Monitor → Delayed market activity → SEC studies and issuer notices**. Choose **Evidence through**, **Market topic** and **Evidence table**. No file or account is needed. The December 25, 2026 edition offers 17 tables with 69 rows from the public sources below. Earlier cutoffs show only eligible studies and filings. The report date is the upper limit.

**Export SEC table** saves the selected rows with their original references, coverage, units, issue or filing date, first eligible date and calculation notes. The screen rounds calculated percentages to two decimals. The CSV retains the computed value. The panel makes no provider requests. Source links open originals on the SEC website when selected.

### ATS and listed stocks · YEL-EQUITY-040

* [SEC staff memorandum 4-913](https://www.sec.gov/files/2026_TM_Overnight_Trading_Roundtable_Memo_090926.pdf#page=9), September 10, 2026, pp. 3–6, 9, 14, 17 and 21. The August 2026 overnight session runs from 8 pm the preceding evening to 4 am Eastern, by execution time. Volume covers all venues. The two hourly percentages use only alternative trading system (ATS) activity. The top 100 stocks are selected separately for each session. The panel uses the staff's written findings and makes no estimate of an individual venue's volume.
* [SEC DERA non-ATS study](https://www.sec.gov/dera/staff-papers/white-papers/otc-trading-white-paper-03-2014.pdf#page=7), [March 20, 2014](https://www.sec.gov/about/divisions-offices/division-economic-risk-analysis/staff-papers-analyses/20mar14_tuttle_otc-trading-description), Tables 1 and 3. For May 7–11, 2012, ATS volume represented 12.04% of all listed share volume. Dividing the rounded ATS estimate of 4.19 billion by the off-exchange total of 10.72 billion gives about 39.09% of off-exchange shares. Published dollar amounts round independently. The participant groups overlap and cannot establish a firm-level Herfindahl index.
* [SEC DERA ATS study](https://www.sec.gov/divisions/riskfin/whitepapers/alternative-trading-systems-10-2013.pdf#page=8), October 2013, pp. 7–8. This month-dated issue enters November 1. The same week covers 26 identified venues in this study. Table 3 reports 48.16% of shares for the top five and 76.27% of dollars for the top ten. The text says 47.07% and 76.72% respectively. The panel retains both readings. Orders and aggregate fills use the paper's own sample and definitions.

### Block trading · YEL-EQUITY-042

In **Block trading → Trade frequency by minimum size**, the default threshold is 10,000 shares, the block definition in these studies. The comparison covers May 7–11, 2012. Each percentage divides the number of qualifying trades by the total number of trades in the **same venue group** after excluding odd lots. These figures cannot establish a venue's share of all blocks or the number of shares traded in blocks.

| Minimum shares per trade | Exchanges | Dark ATS | Non-ATS OTC |
| --- | ---: | ---: | ---: |
| 10,000 | 0.07% | 0.10% | 2.53% |
| 5,000 | 0.21% | 0.26% | 4.80% |
| 1,000 | 2.41% | 2.84% | 18.93% |
| 500 | 6.89% | 7.97% | 30.93% |

The lower thresholds give context. Each result sums complete size bands from [SEC DERA, March 20, 2014, Appendix B, Table 7](https://www.sec.gov/dera/staff-papers/white-papers/otc-trading-white-paper-03-2014.pdf#page=16). For 500 or more non-ATS shares, the four rounded percentages add to 30.93% while [page 11](https://www.sec.gov/dera/staff-papers/white-papers/otc-trading-white-paper-03-2014.pdf#page=11) says 30.92%. Both values appear on screen and in the CSV. A blank text comparison means the panel has only the table calculation for that cell. See **Trades by size band** to check the inputs.

The 2014 paper studies 6,684 NMS stocks. It separates individual fills for the trade-size comparison and excludes electronic communication networks where possible. Some large customer trades could combine many smaller broker executions. Table 6 uses a separate sample of non-ATS orders with at least one fill. It groups fills by order and includes odd lots. An order for 10,000 shares can receive fewer shares in aggregate.

The [October 2013 ATS paper](https://www.sec.gov/divisions/riskfin/whitepapers/alternative-trading-systems-10-2013.pdf#page=9), first eligible November 1, covers 6,680 NMS stocks and 26 identified venues. Figure 1 compares shares of the order and aggregate fill counts, including odd lots. [Table 4](https://www.sec.gov/divisions/riskfin/whitepapers/alternative-trading-systems-10-2013.pdf#page=11) compares 14 dark venues that each accounted for more than 1% of ATS dollar volume. For the largest size band the median venue has 0.08% of its trades in blocks and the maximum is 20.60%. The table describes trade sizes, while the surrounding prose also refers to orders. Preserve this distinction when comparing sources.

These are selected historical staff findings. The panel neither retrieves FINRA data nor estimates absolute block counts, volume or individual executions from rounded percentages. The optional private tool below remains separate for permitted matched counts.

### OTC equities · YEL-EQUITY-041

[SEC release 33-10842](https://www.sec.gov/files/rules/final/2020/33-10842.pdf#page=220), September 16, 2020, Table 2 and notes 642–645, describes quoted OTC securities in 2019. The daily categories overlap. Closing quotes can omit intraday quotes. Reported dollar volume can omit activity outside the reporting system. Off-exchange trades in listed stocks appear separately under ATS and listed stocks.

The BTAIQ example follows common stock under CIK 0001720893 across a reported name change. Each issuer notice appears the day after filing. An earlier event date never moves that cutoff forward.

| Filing | Eligible from | What the issuer reported |
| --- | --- | --- |
| [October 30, 2026 8-K](https://www.sec.gov/Archives/edgar/data/1720893/000110465926120737/tm2624733d2_8k.htm) | October 31 | Nasdaq suspension and start of OTC Pink trading on September 8. Form 25 was still unfiled. |
| [November 17, 2026 NT 10-Q](https://www.sec.gov/Archives/edgar/data/1720893/000110465926129119/tm2630073d1_nt10q.htm) | November 18 | Change from BioXcel Therapeutics to BX Liquidation on November 13, with BTAIQ still quoted. |
| [December 18, 2026 8-K](https://www.sec.gov/Archives/edgar/data/1720893/000110465926139112/tm2632303d1_8k.htm) · [submission header](https://www.sec.gov/Archives/edgar/data/1720893/000110465926139112/0001104659-26-139112.txt) | December 19 | December 17 plan effectiveness and cancellation subject to the distribution evidence exception. The issuer says OTC Pink quotation ends. |

These notices cannot establish an executable price, the exact last trade, a delisting date or a distribution value.

### Short interest and liquidity · YEL-QUANT-027

* [SEC proposal 34-107135](https://www.sec.gov/files/rules/proposed/2026/34-107135.pdf#page=70), footnote 127, issued December 11, 2026. Eligibility follows the [December 17 Federal Register version](https://www.sec.gov/rules-regulations/2026/12/s7-2026-43). The bona fide market making flag for February 2–6, 2026 appears in short-sale activity measured three ways. Shares, trades and dollar value each have their own denominator.
* [SEC Office of Economic Analysis, Regulation SHO pilot](https://www.sec.gov/files/news/studies/2007/regshopilot020607.pdf#page=62), Table 3, Panel A. The report cover says February 6, 2007. The panel waits for the February 12 page date. Four cohorts compare the four months before May 2, 2005 with the following six months. Days to cover divides monthly short interest in shares by average daily share volume for that month. Short interest as a percentage uses shares outstanding. Short-sale volume uses shares traded.

The panel subtracts the displayed averages and preserves the SEC's published changes alongside the result. For example, listed control short interest rose from 3.75% to 4.25%. That gives 0.50 percentage points from rounded levels, while the paper reports 0.49. Cohort averages provide no current position, borrow fee, liquidation time or squeeze prediction.

Run `node --test tests/test_sec_market_activity.cjs` and `python3 -B tests/browser_sec_market_activity.py`. The latter builds local test reports for November 17 and December 25, 2026, blocks outside requests and checks Chromium at seven widths. A synthetic private aggregate checks separation between the tools.

## Optional private aggregates

Use **Optional private aggregates** for a local JSON array of 1–250 permitted aggregate rows (1 MiB). These views add no FINRA requests, entitlement or license assumptions. Do not include individual trades, restricted firm records or personal details.

For these three kinds, provide a stable id for each source cell, source, universe, period start and end, published, known, version, definition and citation. All dates use YYYY-MM-DD. Use the provider's threshold, unit and coverage definitions. Each eligible revision stays visible. Latest means newest publication and then newest known date for that source, cell, universe and period. Give changed observations distinct knowledge dates and version labels. Do not assign a new cell ID to a correction.

* **block** · YEL-EQUITY-042. Supply atsTrades, otherTrades, atsShares and otherShares. Other must mean the matching non-ATS aggregate. For each measure the ATS share divides ATS by the sum of the two supplied counts. Missing or suppressed counts, unsafe sums and zero denominators leave the percentage blank. No attempt to identify counterparties or individual executions.
* **registrations** · YEL-MACRO-062. Supply registration, firms and coverage. Registration categories may overlap and are never totaled. A null count is distinct from zero.
* **structured** · YEL-DEALS-036. Supply product (TBA, Specified pool, ARM, Hybrid ARM, CMO, CMBS, ABS, CBO, CDO or CLO), issuerClass, vintage, rating, term, couponPct, price, priceBasis, volume, volumeUnit, volumeStatus and frequency (Daily, Weekly or Monthly). Use text for term, issuer class, rating and vintage. Give unknown characteristics, price and coupon a null value. Suppressed volume requires null. Reported and Capped require a published numeric value. Do not uncap, sum across conventions, extrapolate individual pools or infer executable quotes.

[Desktop fixture](design/review/published-markets.png) · `node tests/test_published_markets.cjs` · `python3 tests/browser_published_markets.py http://127.0.0.1:8765/`. Remaining work includes actual source mappings, historical coverage, revision reconciliation with published data and independent QA.

### Local short-interest worksheet · YEL-EQUITY-008 and YEL-QUANT-027

Open Desk → Off-exchange activity → Optional private aggregates. Existing local records still show the submitted interest, dates, calendar and share basis. A comparable flag alone cannot establish the denominator. Blank ADV and days to cover carry a reason. No lookup, transmission or change to the historical SEC tables occurs.

Use one listed instrument per id and universe. Supply interest in end-date shares, an inclusive start and end, expected sessions, calendar, basis, comparable and daily volumes with date and shares. Two further records must independently describe the same id, universe, start and end. Each needs a source label, complete set to true, publication date in published and availability date in known. Both must be available by the selected cutoff. The local check validates consistency of supplied evidence. It cannot authenticate the source or prove complete coverage.

* sessionEvidence supplies the same calendar and its ordered dates. Volumes must match every date exactly, including observed zeroes. A missing day, null observation or zero denominator withholds both statistics.
* splitEvidence supplies events in effective-date order. Use an empty array only for a checked interval with no events. Each event requires date, numerator and denominator in new shares per old shares. The event applies before trading on its date.
* With raw basis every observation must already be on the end share scale. With end-date shares basis provide rawShares as well as shares per volume. Each reported count times all later split factors must exactly match the adjusted count. The check uses integer products and rejects rounding, invalid factors and out-of-window events.

The arithmetic mean of daily share counts is ADV. Days to cover divides reported short interest by ADV. Both ratios use unrounded integer inputs and round half up to four decimal places. A positive ratio below 0.0001 days uses five significant digits in scientific notation. No borrow availability, future price, executable liquidity or alert is inferred. Dated FINRA settlement feeds, provider rights, calendar authentication and revision-aware alerts remain open.

The cutoff filters availability before comparison. For the same source, instrument, universe and window, publication date orders the supplied editions. A late arrival cannot replace a later publication. Repeated publication dates with distinct known dates have no intraday order, so both ratios stay blank on those rows.
