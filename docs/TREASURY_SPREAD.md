# Dated USD bond spread scenario

YEL-DEALS-025 · Models → Fixed income → USD bond spread to Treasury.

Enter the price per 100 and the regular coupon terms of a USD bullet bond. Load Treasury dates and choose the observation matching the price and remaining term. The request is only to the site's existing public /series endpoint. The form sends no bond inputs, provider credentials or personal authorization. The benchmark uses the Federal Reserve H.15 Treasury constant maturity observations via FRED already displayed on the macro screen. The response check time and observation day serve different purposes.

The bond yield is annualized at the selected coupon frequency. With nominal yield y and frequency f, its semiannual equivalent in percent is 200 × ((1 + y/f)^(f/2) − 1). Remaining years equal (payments remaining − 1 + remaining coupon fraction) / f. The reference is the corresponding Treasury rate at 3 months, 2, 10 or 30 years, or the linear interpolation of the two immediately surrounding tenors from the same date. The spread is 100 times the difference in percentage points. A missing required tenor, out-of-range maturity or invalid input withholds the result. A refresh clears the price-date association.

This is an indicative yield comparison using a sparse published curve. It cannot establish an observed credit spread, issuer rating, default probability or option-adjusted spread. Historical observations are from the latest available vintage. No ICE index, subscriber quote, new upstream feed or trading recommendation is included. Credit data rights and broader market validation remain open.

Run node tests/test_treasury_spread.cjs and tests/browser_treasury_spread.py with the loopback URL. An optional public receipt adds the December 17 observations of 4.81% at 2 years and 4.99% at 10 years. The test uses a hypothetical five-year 5% semiannual par bond. Its 4.8775% interpolated benchmark gives +12.25 bp. The hypothetical bond is not website data.
