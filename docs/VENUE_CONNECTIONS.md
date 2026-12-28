# Historical SEC venue comparison

In Desk, expand market activity and **Compare SEC venue, broker and OTC evidence**. Set the latest permitted evidence date and choose a population. Select a measure to inspect its source, unit and limitations. Export downloads the filtered table, including the report date, evidence cutoff, period or event, method, publication and original links. A blank or later cutoff clears the table and disables export. The comparison uses the same historical disclosures as the existing broker and SEC activity views. Loading or clearing a private aggregate leaves this comparison unchanged.

| Population | Interpretation and date rule |
|---|---|
| Broker populations | [SEC proposal 34-105655, pp. 154–156](https://www.sec.gov/files/rules/proposed/2026/34-105655.pdf#page=154) was [published June 17, 2026](https://www.govinfo.gov/content/pkg/FR-2026-06-17/pdf/2026-12163.pdf#page=46). Keep the Q4 2025 FOCUS registration estimate separate. The two January 2026 order counts can include the same firm. An originating order need never execute. See [broker methods](BROKER_INDUSTRY.md). |
| Listed off-exchange | [SEC DERA Table 1](https://www.sec.gov/dera/staff-papers/white-papers/otc-trading-white-paper-03-2014.pdf#page=7), March 20, 2014. For May 7–11, 2012 subtract both venue components from the printed total in hundredths of billions. 10.72 − 4.19 − 6.53 = 0 billion shares. 325.40 − 130.06 − 195.33 = 0.01 billion USD. Printed precision can explain the difference. It provides no evidence of a third category. |
| Overnight activity | [SEC staff memo](https://www.sec.gov/files/2026_TM_Overnight_Trading_Roundtable_Memo_090926.pdf#page=9), September 10, 2026. August daily averages cover all overnight venues. Figure 3 covers only the ATS portion of overnight activity. The two selected hours cannot supply an all-venue share or identify a dark pool. |
| OTC equities | [SEC release 33-10842, Table 2](https://www.sec.gov/files/rules/final/2020/33-10842.pdf#page=220), September 16, 2020. The 2019 quoted security categories overlap. Separate BTAIQ filings for CIK 0001720893 enter the next day, on October 31, November 18 and December 19, 2026. Notice values remain empty. Follow the filing to review the terms. |

These dated samples do not provide current listings, a market-wide census, a live quote or execution data. The comparison does not acquire new data or grant access. Broader source reconciliation, including 34-107265 and 34-105004, remains open.

Run `node --test tests/test_venue_connections.cjs tests/test_broker_industry.cjs tests/test_sec_market_activity.cjs`. Run `python3 tests/browser_venue_connections.py http://127.0.0.1:PORT/` on the combined shell with the December 25 historical archive.
