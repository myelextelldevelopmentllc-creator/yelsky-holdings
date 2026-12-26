# Fixed income · published bond activity

Open **Desk → Delayed market activity → Fixed income**. Choose the publication cutoff, market and activity view. Select the credit quality or trade year where available. The opening view tracks registered investment-grade securities. **Export bond activity** includes the displayed rows, units, report date, publication cutoff, sample, calculation notes and source links. Dashes become empty CSV cells. Percentages have a common 0–100 bar scale.

This is the historical public component of **YEL-DEALS-035**. It uses selected findings from SEC staff research and public rulemaking. No import, login or additional request is needed. The monitor provides no executable prices, current trading feed, individual TRACE records, full agency universe or sentiment series. Provider permissions and the noncommercial research limit remain unchanged. **Optional private aggregates** stays separate. Local inputs do not enter these tables or exports.

## Which publication was available?

The selected day is inclusive and cannot exceed the report date. The observation window and document date alone do not unlock a result.

| Document | Dated | First shown | Scope |
| --- | --- | --- | --- |
| [SEC notice 34-83882](https://www.sec.gov/files/rules/sro/finra/2018/34-83882.pdf#page=5) | Aug 17, 2018 | [Aug 23, 2018](https://www.govinfo.gov/content/pkg/FR-2018-08-23/pdf/2018-18167.pdf) | Calendar 2017 agency credit risk transfer securities (CRTs). Class counts and outstanding balances are at Dec 31. |
| [SEC order 34-84374](https://www.sec.gov/files/rules/sro/finra/2018/34-84374.pdf) | Oct 5, 2018 | [Oct 12, 2018](https://www.sec.gov/rules-regulations/self-regulatory-organization-rulemaking/sr-finra-2018-032) | Approval of a uniform $5m agency cap. This supplies later context only. The original 2017 rates and classification do not change. |
| [SEC DERA, Trade Size Caps in Corporate Bond Trades](https://www.sec.gov/files/dera-trade-size-caps-corp-bonds-2609.pdf) | Sep 23, 2026 | [Sep 24, 2026](https://www.sec.gov/about/divisions-offices/division-economic-risk-analysis/staff-papers-analyses/trade-size-caps-corporate-bond-trades) | January 2018 to December 2024, except for the 2018–2023 issue-size analysis. |

The SEC staff paper uses the date on its publication page. The two agency items use their Federal Register publication dates (83 FR 42732 and 83 FR 51722). This convention does not establish the earliest intraday availability or the effective date of a rule.

## Corporate securities

[DERA pp. 3–7](https://www.sec.gov/files/dera-trade-size-caps-corp-bonds-2609.pdf#page=3) describe the products, methodology and reporting caps. Registered offerings and Rule 144A securities have distinct panels. The latter comprise securities sold in reliance on the Rule 144A exemption. Staff used regulatory TRACE data for US secondary-market transactions and excluded ATS trades and records with missing data. The [cleaning appendix, note 50](https://www.sec.gov/files/dera-trade-size-caps-corp-bonds-2609.pdf#page=47) records 87,558,768 qualifying registered trade reports and 9,162,022 Rule 144A trade reports. The application receives only the published aggregate findings.

**Annual activity** and **Trade size mix** use [Table 4, pp. 35–40](https://www.sec.gov/files/dera-trade-size-caps-corp-bonds-2609.pdf#page=35). A.1 and A.2 cover both grades, B.1 and B.2 investment grade, and C.1 and C.2 non-investment grade. Suffix .1 means registered and .2 means Rule 144A.

* Breadth counts unique CUSIPs with at least one trade. A security can appear in more than one credit group, size band or year. Use the published total directly. Each size band's CUSIP percentage divides its count by the panel's annual count. This percentage can overlap with the other bands.
* Par volume measures bond face value in USD billions. The annual changes subtract the prior calendar year in the same panel. There is no prior observation for 2018. The report supplies exact full-period trade totals in Table 1. Annual count totals in Table 4 lack an explicit scale, so the application shows annual trade percentages without converting its rounded counts to executions.
* The study applies a cap strictly above $5 million for investment grade and strictly above $1 million for non-investment grade. A capped report signals that size exceeded the threshold. For each year, sum the top three investment-grade or top four non-investment-grade percentages in Table 4. The par column weights trades by face value. The count column gives each trade equal weight. Calculations sum integer tenths of a percentage point because the inputs were rounded. Totals across all bands can differ slightly from 100%. Combined-grade cap shares are withheld because the $1m–$5m band straddles two policies. No actual amount is inferred for an individual capped trade.
* In [2024 registered investment grade](https://www.sec.gov/files/dera-trade-size-caps-corp-bonds-2609.pdf#page=37), 20.3 + 18.7 + 8.8 gives 47.8% of par while 0.9 + 0.4 + 0.1 gives 1.4% of trades. The corresponding [Rule 144A](https://www.sec.gov/files/dera-trade-size-caps-corp-bonds-2609.pdf#page=38) figures are 54.8% and 8.0%.

**Customer and dealer activity** uses only the first row of each [Table 1 panel, pp. 26–28](https://www.sec.gov/files/dera-trade-size-caps-corp-bonds-2609.pdf#page=26). Each side's trade share is its report count divided by the sum of the three counts in that panel. Customer buy and sell describe the customer side. No investor sentiment is inferred. The registered total is 20,904,650 + 39,602,829 + 27,051,289 and the Rule 144A total is 1,486,233 + 3,729,104 + 3,946,685. Both agree with note 50.

**Capping by issue size** uses [Table 3, pp. 32–34](https://www.sec.gov/files/dera-trade-size-caps-corp-bonds-2609.pdf#page=32). Here size refers to the original offering. Each security has its own capped shares of par and trading activity. Staff reported the mean and median of these percentages across CUSIPs. For registered investment grade the full sample has 36,939 CUSIPs, with a 22.1% mean and 6.9% median capped par share. All sizes includes securities without a matched issue size. Specific size rows exclude these unmatched records. Staff excluded 2024 due to incomplete issuance data.

### Reading the source discrepancies

1. In 2018 the registered investment-grade and non-investment-grade panels report $3,345.8bn and $1,485.7bn of par respectively. Their sum exceeds the published combined $4,830.5bn by $1bn. The monitor preserves each published panel, flags the difference and computes changes within each series. It does not substitute a recalculated combined total.
2. Table 1 B.2 gives 6.4%, 26.4% and 0.5% of Rule 144A investment-grade customer buy counts in its three bands above $5m. These alone imply more capped trades than the annual proportions in Table 4 B.2 could accommodate across all sides. The monitor uses Table 1 only for published side totals. Cap proportions for annual activity use Table 4 and the methodology on [page 16](https://www.sec.gov/files/dera-trade-size-caps-corp-bonds-2609.pdf#page=16). No combined estimate blends conflicting distributions.

## Agency CRTs

The scope is limited to Fannie Mae and Freddie Mac CRTs in the [2017 economic baseline, pp. 5–7](https://www.sec.gov/files/rules/sro/finra/2018/34-83882.pdf#page=5). The baseline reports CRT classes as of year-end. A class can have multiple CUSIPs. The year-end outstanding USD millions and annual nominal trade values in USD millions are distinct measures.

* **Activity by rating** uses two reports per interdealer trade and one per dealer–customer trade. The then-applicable limits were $5m for investment grade and unrated, and $1m for non-investment grade. Table 2 gives capped counts of 464 out of 1,988 investment-grade reports and 1,988 out of 10,423 unrated reports. Table 3 gives 1,728 out of 1,950 non-investment-grade reports, or 88.6%, representing 98.4% of nominal value.
* Both the SEC notice and [Federal Register page 42734](https://www.govinfo.gov/content/pkg/FR-2018-08-23/pdf/2018-18167.pdf#page=3) show value percentages of 29.2 and 28.2 for the two investment-grade bands and 47.6 and 46.6 for unrated. Neither pair sums to 100. The capped value percentages for both groups stay blank. The total nominal values come directly from Table 1.
* **One report per trade** uses notes 11 and 12. These eliminate the second interdealer report. The notice combines investment grade with unrated here (11,341 trades, 20.8% capped) and separately reports non-investment grade (1,712 trades, 88.3% capped). No precise capped counts are inferred from these rounded percentages.

## Verification

Run `node --test tests/test_filed_bond_activity.cjs` and `python -B tests/browser_filed_bond_activity.py`. The browser test can also take a loopback report URL for a December 25, 2026 archive replay. It tests 320, 390, 1280, 1440, 1920, 2560 and 3440 pixels. It blocks external requests and checks year, grade, document availability, per-cell export parity, isolated private debt inputs and narrow-screen keyboard scrolling.
