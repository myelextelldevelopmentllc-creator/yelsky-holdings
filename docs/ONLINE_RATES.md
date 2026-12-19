# Daily observations and spreads

Macro → Rates and money → Treasury spreads and effective federal funds shows H.15 Treasury constant maturities and the effective funds rate from FRED. The three slope measures use the longer yield minus the shorter one in basis points. An inversion gives a negative value. These are observations, not intraday quotes or estimates of future rates.

Macro → Energy → Crude spreads and Henry Hub gas uses EIA observations via FRED. Brent minus WTI is in dollars per barrel. Gas remains in dollars per million Btu. No spread combines incompatible units.

The two tables use the existing public series request. They retain the union of observation dates and never substitute earlier values for gaps. Invalid dates, dates later than the receipt day, duplicate dates and non-finite values invalidate the affected series. A refresh clears prior comparisons. The figures are from the latest available snapshot and must stay outside historical investment screens.

Run tests/browser_online_rates.py with the loopback site URL. Optionally add the public series JSON from the December 19, 2026 refresh. In that receipt the December 17 ten-year and two-year yields are 4.99% and 4.81%, a spread of +18 bp. The December 15 Brent and WTI observations imply +5.60 USD per barrel. The browser tests also cover unavailable periods, negative and zero prices, inversion, invalid dates and refresh.
