# Forecast vintages · YEL-MACRO-022 and YEL-MACRO-052

Macro → Economic and environmental indicators → Energy and economic forecasts. Open a local monthly forecast history. Keep the original JSON as the durable record. No server upload or browser persistence. One series definition, geography, source organization, unit and scenario per file. Use the date the forecast or actual first became public, including each revision separately. Aggregate to month only with a reviewed methodology before loading.

Synthetic example only

```json
{"series":"WTI monthly average","region":"US","origin":"Synthetic","unit":"USD/bbl","scenario":"Base","forecasts":[
{"target":"2025-02","issued":"2025-01-10","value":100,"edition":"January","source":"Synthetic forecast"}],
"actuals":[{"target":"2025-02","issued":"2025-03-02","value":90,"source":"Synthetic realization"}]}
```

Lead is the target month minus issue month. Require positive lead and actual release after target month end. One observation per target and issue date. The last edition in an issue month enters lead-specific accuracy. Revision compares consecutive available forecasts for that target. Select first supplied or latest known realization. Incomplete histories can change both. Use the known-through date to replay the file. Error is forecast minus actual. Bias is mean signed error, MAE is mean absolute error and RMSE is root mean squared error. Each is in the series units and excludes unavailable actuals. No probabilities inferred.

[Chromium fixture](design/review/forecast-review.png) · tests/test_forecast_review.cjs · tests/browser_forecast_review.py
