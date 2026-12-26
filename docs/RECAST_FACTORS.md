# 3M screening cutoffs

YEL-CORE-007, YEL-CORE-008, YEL-CORE-012, YEL-TERMINAL-018 through 020, YEL-TERMINAL-030, YEL-QUANT-001, YEL-QUANT-002 and YEL-QUANT-004.

3M’s [2024 Note 2](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm) identifies the separation. The [2024 report](https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/mmm-20241231.htm) filed February 5, 2025 recasts 2022 and 2023. Its earliest continuing sales column is 2022. The [2025 report](https://www.sec.gov/Archives/edgar/data/66740/000006674026000014/mmm-20251231.htm) filed February 3, 2026 supplies the 2025 end point. Use only filings before the report day. Older reports must not reveal a later note.

For example, enter **EQS**, select Growth and search **MMM 3M** on the December 25 report. A three-year annualized sales comparison uses USD 24,948 million and USD 26,161 million across 1,096 days. The five-year window crosses into the original scope. The historical fraction of positive growth years and five-period operating margin stability also cross that boundary. A threshold on either missing growth signal excludes the row. The original Quality and Quantitative scores use the disputed stability input. Hide both scores and ranks, including the Quality fields in another strategy’s export. Keep unrelated eligible observations. Never use the old peer percentile in fresh custom weights.

The archive remains unchanged. Display counts concern eligible signals in this view. A fresh publisher must still recompute peers and ranks on a consistent basis. This compatibility check does not recover an unobserved comparison or authorize a general treatment for other issuers. In Annual Accounts, an unrecognized amendment cannot establish that the original basis applied by supplying an earlier date alone.

Use `node --test tests/test_screen_recast.cjs` and `python3 tests/browser_screen_recast.py http://127.0.0.1:8765/` with a current UI on the December 25 SEC archive. The browser check reads seven exports at each width.
