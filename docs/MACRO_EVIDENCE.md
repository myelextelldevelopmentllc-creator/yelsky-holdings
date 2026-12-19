# Dated Macro extracts

From Macro open **Leading indicators · Regional business patterns · Graduate outcomes**. Select an authorized normalized JSON file up to 5 MB and 20,000 aggregate observations. Data stays in the tab. Never load individual records. Use Vintage through to replay revisions. The first publication date is release. Set vintage to the first date this specific revision was knowable. Duplicate vintages are errors. Comparisons use the last eligible vintage per observation. The search field only filters displayed rows.

## YEL-MACRO-047

Use OECD CLI amplitude-adjusted levels with trend 100, monthly, or Dallas Fed WEI, US only, Saturday week endings, scaled to four-quarter real GDP growth. Never chain annual growth rates or interpolate over gaps. The changes are index points or percentage points, respectively. Specify adjustment. Supply region, period and value. Missing values use null. The comparison covers these two series families. Exchange aggregates and external feed research remain separate.

Synthetic example

```json
{"source":"OECD CLI","adjustment":"Seasonally adjusted","rows":[
{"region":"Canada","period":"2024-12","value":98,"release":"2025-02-10","vintage":"2025-02-10","citation":"Synthetic"}]}
```

## YEL-MACRO-067

Census CBP uses state or county FIPS. ZBP uses postal ZIP codes, never statistical ZCTAs. Include coverage, geographyVintage and naicsEdition as strings. Keep one consistent geography and industry edition. For each row provide area and naics as strings, year as integer, establishments (ESTAB), March employment (EMP) and annual payroll (PAYANN, thousands of USD). Employment per establishment requires both measures and a positive count. Avoid adding overlapping industries or areas.

## YEL-MACRO-068

Census PSEO uses dollarYear as an integer and coverage describing the published sample. Include institution, cohort (YYYY-YYYY), degree, cip, horizon (1, 5 or 10), median annual earnings in constant dollars and employed graduate count. Align the published dimensions of earnings and flows. Never pool medians or calculate a share across different universes.

For both Census sources translate disclosure flags into a required withheld array on each row. For example, ["employment","payroll"] masks both values even when a file encodes them as zero. Use [] for clear rows and null for unavailable amounts. Supply release, vintage and citation as above. Verify flags, basis, references and coverage against the original tables before use. The browser does not authenticate extracts or perform geographic crosswalks.

[Chromium, synthetic fixture](design/review/macro-evidence.png) · tests/test_macro_evidence.cjs · tests/browser_macro_evidence.py
