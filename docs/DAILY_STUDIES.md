# Daily price studies

Open Charts → Local market data. Choose a ticker or the shared reference and paste daily USD values. Enter six tab-separated or comma-separated columns in date, open, high, low, close and volume order. Use YYYY-MM-DD dates, plain decimals and whole share volumes. The optional header is `date,open,high,low,close,volume`. File input remains available. Use only data authorized for your use on the same price basis. Entries stay in memory. Clear bars removes the selected series. Invalid replacements leave the prior series labeled and intact.

The daily studies panel uses observations through the last date in the displayed chart. Panning back excludes later bars. Earlier bars still contribute to warm-up. Changing chart interval does not change the daily input frequency.

- Moving averages use 20 observations. The EMA starts with the simple mean. RSI uses Wilder smoothing over 14 price changes and returns 50 on a flat window with no prior movements.
- MACD uses EMA(12) less EMA(26). The signal is EMA(9) of defined MACD observations and first qualifies on bar 34. The histogram is the difference. Bands use two population standard deviations around SMA(20).
- Annualized volatility uses the sample standard deviation of 20 log returns times √252. Daily volatility, ATR and comparisons are withheld on clearly sparse inputs. The cadence check rejects an interval over seven calendar days or mean spacing over two days. This is a conservative screen, not exchange calendar certification. Each volatility window is assessed independently.
- Beta uses simple returns and correlation uses log returns on matching consecutive date intervals, with at least 30 pairs and sufficient variation. Correlation requires both sets of paired log returns to vary. Differences within 16 times machine epsilon scaled by the larger of one and the absolute first log return are treated as roundoff. A steady rate of change has undefined correlation, even with itself. The 52-week window excludes the day exactly 364 days before the latest observed bar, so there are at most 364 calendar dates. Observed extremes and counts cannot establish complete market coverage.
- No adjustment, interpolation, fabricated volume or provider redistribution occurs. The synthetic desktop vector is for reproducibility only. Price rights, source coverage and full live verification remain separate.

Scope covers YEL-TERMINAL-032, 037–044, 046 and 047. See `tests/test_daily_desk.cjs`, `tests/test_price_window.cjs` and `tests/test_daily_studies_desktop.py`.

## Price indices in points

In Charts → Local market data choose Index points. Enter the index name, publisher credit, public HTTPS catalog URL and source edition date. Paste daily `date,open,high,low,close` rows, with or without this header. Values must be positive index points. The edition must cover the last observation and be no later than the report cutoff. Use only authorized observations and their required credit. The browser checks the supplied fields locally and never requests the URL. The citation is user supplied and does not verify publication history.

Apply bars opens the independent index chart. The Series control switches between index and ticker on Candles, OHLC, Area, Line and Drawdown. Changing issuers restores ticker mode. The index has no linked company, benchmark or share volume. OBV and MFI stay blank. Index exports include edition, credit, source and interval. In Drawdown the value is a percentage and OHLC remains in points. Clear bars while targeting Index points to remove that input.

YEL-TERMINAL-041 uses the first high minus low, then each day's maximum of high and previous close less the minimum of low and previous close. Wilder ATR starts at the mean of 14 true ranges. Later values use (13 × prior ATR + current true range) / 14. The cursor uses only daily history through its date, including warm-up before the visible window. A sparse prefix or fewer than 14 observations displays a dash. The main daily table stays at the visible end. No volume is inferred for YEL-TERMINAL-037 studies.
