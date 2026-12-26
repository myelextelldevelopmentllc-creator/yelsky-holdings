# Review SEC split and dividend evidence

YEL-CORE-013 and YEL-DEALS-033

Open **Models → Open model → Three-statement model → Corporate actions → Splits and dividends**. The selection contains 16 actions across five issuers and 11 SEC filings. It is a manually checked historical selection. It does not provide market-wide coverage or an automatic feed. The restructuring queue retains its separate 90-day window.

1. Set **Action filings before**. A filing is eligible only from the next calendar day. The report date is the latest allowed cutoff. The Inspector’s **SEC filings through** date includes that day and advances the same boundary by one day.
2. Enter an exact historical ticker to select one security, or a CIK to include every selected class of that issuer. **Model issuer** uses the current model’s CIK. No match means there is no eligible record in this selection.
3. Filter by action type. Each row shows the latest eligible filing for one action. **Show earlier filings** adds the prior versions for comparison. These versions describe the same action and should never be summed.
4. Open the SEC index, filing or exhibit for verification. **Export action receipts** saves the visible versions, their dates, terms and source links in the same order. Keep CIKs and per-share amounts as text when importing CSV to preserve leading and trailing zeros.

For a correction example, search CIK **19612** and set the cutoff to **2020-10-28**. The two securities show the original November 16 record date. Change the cutoff to **2020-10-29** to see November 13. Show earlier filings to compare both versions for each security.

## Reading the terms

- Split ratios use new shares for old shares. The effective date, distribution date and expected adjusted trading date describe different events. Blank fields indicate dates absent from the selected evidence. An ex-dividend date is reported only when supplied.
- A scheduled date passing does not confirm payment or delivery. Each confirmation requires separate evidence. The latest eligible filing can confirm an earlier event while leaving a scheduled date unchanged.
- Alternate amounts show another basis for the same dividend or a holder’s currency election. They are mutually exclusive. The TCFCP amount applies to a depositary share representing one thousandth of a preferred share.
- These receipts supply public evidence only. They leave prices, valuations, model inputs, holdings and approval gates unchanged. The report holds the selected facts and source paths locally. Only opening a source link requests a document.

## Primary sources

The SEC index establishes filing date and document identity. Each issuer report or exhibit supplies the terms. The same index and document links are available in the report. The original and previous filings are linked only after a later record becomes eligible.

| Issuer and SEC filing date | Evidence | SEC documents |
| --- | --- | --- |
| NVDA · 2024-05-22 | The announced 10-for-1 split had a June 6 record date. The dividend was USD 0.10 per old share or USD 0.01 per new share. | [0001045810-24-000113](https://www.sec.gov/Archives/edgar/data/1045810/000104581024000113/0001045810-24-000113-index.htm) · [8-K](https://www.sec.gov/Archives/edgar/data/1045810/000104581024000113/nvda-20240522.htm) · [Exhibit 99.1](https://www.sec.gov/Archives/edgar/data/1045810/000104581024000113/q1fy25pr.htm) |
| NVDA · 2024-06-07 | Item 5.03 confirms legal effectiveness on June 7. June 10 was still the expected start of adjusted trading. | [0001045810-24-000144](https://www.sec.gov/Archives/edgar/data/1045810/000104581024000144/0001045810-24-000144-index.htm) · [8-K](https://www.sec.gov/Archives/edgar/data/1045810/000104581024000144/nvda-20240607.htm) |
| NVDA · 2024-08-28 | Note 1 confirms distribution of nine additional shares after the June 7 close. | [0001045810-24-000264](https://www.sec.gov/Archives/edgar/data/1045810/000104581024000264/0001045810-24-000264-index.htm) · [10-Q](https://www.sec.gov/Archives/edgar/data/1045810/000104581024000264/nvda-20240728.htm) |
| GE · 2021-06-21 | The May 4 vote approved a 1-for-8 reverse split. The June 18 announcement is eligible after the June 21 filing. | [0000040545-21-000040](https://www.sec.gov/Archives/edgar/data/40545/000004054521000040/0000040545-21-000040-index.htm) · [8-K](https://www.sec.gov/Archives/edgar/data/40545/000004054521000040/ge-20210618.htm) · [Exhibit 99.1](https://www.sec.gov/Archives/edgar/data/40545/000004054521000040/ge-pressreleaseannouncingr.htm) |
| GE · 2021-07-30 | The amendment took effect on July 30. Adjusted trading was expected August 2. | [0001206774-21-001925](https://www.sec.gov/Archives/edgar/data/40545/000120677421001925/0001206774-21-001925-index.htm) · [8-K](https://www.sec.gov/Archives/edgar/data/40545/000120677421001925/ge3936671-8k.htm) |
| TCF · 2020-10-26 | The original record date was November 16. TCF declared USD 0.35 per common share and USD 0.35625 per TCFCP depositary share. | [0000019612-20-000191](https://www.sec.gov/Archives/edgar/data/19612/000001961220000191/0000019612-20-000191-index.htm) · [8-K](https://www.sec.gov/Archives/edgar/data/19612/000001961220000191/tcf093020form8kearning.htm) · [Exhibit 99.1](https://www.sec.gov/Archives/edgar/data/19612/000001961220000191/tcf093020form8kexhibit.htm) |
| TCF · 2020-10-28 | The October 27 release and October 28 amendment correct both record dates to November 13. The scheduled December 1 payment is unchanged. | [0000019612-20-000193](https://www.sec.gov/Archives/edgar/data/19612/000001961220000193/0000019612-20-000193-index.htm) · [8-K/A](https://www.sec.gov/Archives/edgar/data/19612/000001961220000193/tcf0930ormaearningsrel.htm) · [Exhibit 99.1](https://www.sec.gov/Archives/edgar/data/19612/000001961220000193/tcf0930ormex991release.htm) |
| MAIN · 2026-08-04 | The release lists the September supplemental dividend and three monthly dividends, including ex-dividend dates. | [0001396440-26-000088](https://www.sec.gov/Archives/edgar/data/1396440/000139644026000088/0001396440-26-000088-index.htm) · [8-K](https://www.sec.gov/Archives/edgar/data/1396440/000139644026000088/main-20260804.htm) · [Exhibit 99.1](https://www.sec.gov/Archives/edgar/data/1396440/000139644026000088/main-q22026xdividendprxexx.htm) |
| MAIN · 2026-11-03 | The release lists the December supplemental dividend and monthly payments scheduled for January through March 2027. | [0001396440-26-000142](https://www.sec.gov/Archives/edgar/data/1396440/000139644026000142/0001396440-26-000142-index.htm) · [8-K](https://www.sec.gov/Archives/edgar/data/1396440/000139644026000142/main-20261103.htm) · [Exhibit 99.1](https://www.sec.gov/Archives/edgar/data/1396440/000139644026000142/main-q32026xdividendprxexx.htm) |
| MAIN · 2026-11-05 | The third-quarter results confirm payment of the September supplemental dividend during Q3. They do not independently establish the exact payment day. | [0001396440-26-000156](https://www.sec.gov/Archives/edgar/data/1396440/000139644026000156/0001396440-26-000156-index.htm) · [8-K](https://www.sec.gov/Archives/edgar/data/1396440/000139644026000156/main-20261105.htm) · [Exhibit 99.1](https://www.sec.gov/Archives/edgar/data/1396440/000139644026000156/main-q32026xearningsreleas.htm) |
| AQN · 2026-11-06 | Exhibit 99.6 states the USD common dividend, the optional CAD amount and separate CAD dividends for Series A and D. | [0001174169-26-000055](https://www.sec.gov/Archives/edgar/data/1174169/000117416926000055/0001174169-26-000055-index.htm) · [6-K](https://www.sec.gov/Archives/edgar/data/1174169/000117416926000055/a2026q36k-earningsfilingco.htm) · [Exhibit 99.6](https://www.sec.gov/Archives/edgar/data/1174169/000117416926000055/a2026q4-ex996xcommonandpre.htm) |

## Verification

Run the Node checks from the repository root. Pass a loopback report with a filing cutoff on or after November 7, 2026 to the browser check. The local November 17 test report and December 25 archive both cover the selection.

```sh
node --test tests/test_event_receipts.cjs tests/test_action_review.cjs tests/test_filing_clock.cjs tests/test_model_suite_js.cjs
python -B tests/browser_event_receipts.py http://127.0.0.1:8000/
```

The Chromium check uses 390, 768, 1280, 1440, 1920, 2560 and 3440 pixel widths. It verifies filtering, source and export parity, correction boundaries, linked date reset and removal of stale links. External requests are blocked. The test does not follow SEC links.
