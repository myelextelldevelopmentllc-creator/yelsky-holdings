# US customs district flows · YEL-ATLAS-059

In Atlas open **US customs districts** and select a local JSON extract from [USITC DataWeb](https://dataweb.usitc.gov/). Use only authorized aggregates. No account, token or file leaves the tab. Keep one valuation basis, flow and product classification edition. Choose two completed months, then narrow by two-digit district, six-digit product or partner ISO3. Use Atlas Through to replay the latest publication known on that day per cell. A district covers multiple entry points and cannot identify a port, company or vessel.

Synthetic format example only

```json
{"source":"USITC DataWeb","basis":"Customs","flow":"general imports","edition":"HS2022","unit":"USD","rows":[
{"month":"2025-01","district":"01","product":"010101","partner":"CAN","known":"2025-03-02","citation":"Synthetic v1","value":100},
{"month":"2025-02","district":"01","product":"010101","partner":"CAN","known":"2025-04-01","citation":"Synthetic v2","value":130}]}
```

Normalize to whole USD. Use null for withheld amounts. Do not convert absent observations to zero. Allowed flows are general imports, imports for consumption, domestic exports and total exports. Use a dated release reference for each observation and preserve revisions. The importer checks formats and duplicates. It cannot verify source authenticity or changes to district boundaries. Reconcile definitions before loading. Limit 5 MB and 20,000 rows. Totals use pairs observed in both months. Percentage change requires a positive starting amount.

Run node tests/test_customs_districts.cjs and python3 tests/browser_customs_districts.py against a local browser_financials fixture URL. [Chromium capture with synthetic values](design/review/customs-districts.png). Atlas visual review remains open.
