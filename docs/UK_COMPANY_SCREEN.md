# UK private company screen

YEL-CORE-016, YEL-QUANT-026 and YEL-UI-029. Open **Identity** and find **Private company screener** below Companies House. In **Company selection**, choose a dated Companies House review. The screen starts on an empty **My list**. A review needs no file, enrollment or live lookup. Review dates are limited to the dates known by both the report and the UK calendar.

## Explore the public selection

The December 20, 2026 review covers two private companies. The December 26 review covers nine eligible private companies among ten reviewed profiles. These are small UK selections. They cannot establish national or international coverage, business activity, a market price or investment eligibility. Service availability and access remain separate.

- Search for **tesco** to see [Tesco Holdings Limited](https://find-and-update.company-information.service.gov.uk/company/00243011). [Tesco PLC](https://find-and-update.company-information.service.gov.uk/company/00445790) has a public legal form and appears only in the exclusion notice. Similar names cannot establish a relationship.
- Combine the **scotland** jurisdiction with SIC prefix **931** and **Private guarantee · exempt** to find two associations. Change the status to **dissolved** to check the empty intersection.
- Reset the filters, search for **NI656008** and choose **Registry events**. The profile records incorporation in 2018 and dissolution in 2024. Both dates first enter this selection in the December 26 review. Accessing an earlier review resets the filters and removes later records.
- Choose **Accounts and filings** for profile periods and separate filing dates. Eight of the nine December 26 companies have a last accounts period in this review. Three have a filing date verified against filing history. The register number links to the profile and **Filings** opens the history. Unknown means the review lacks evidence. A future first accounts period or due date cannot supply historical accounts. No accounts figures or deadline determinations are included here.

### Source records

[Pink Sink Ltd](https://find-and-update.company-information.service.gov.uk/company/08375332) and [Moorland Site Security Limited](https://find-and-update.company-information.service.gov.uk/company/03070191) appeared in both reviews. Tesco Holdings Limited joined on December 26. Their three accounts filing receipts are in the [charge review](CHARGE_REVIEW.md#register-observations).

The remaining eligible records below came from the company profiles reviewed on December 26. A review date records when the public evidence was checked. Search indexes and the public register can change at different times. Use the source links to check for later updates.

| Register profile | Status | Incorporated | SIC | Last accounts to |
| --- | --- | --- | --- | --- |
| [SC259206 · The Scottish Sports Association](https://find-and-update.company-information.service.gov.uk/company/SC259206) | Active | 2003-11-13 | 93199 | 2026-03-31 |
| [SC334748 · Scottish Orienteering Association](https://find-and-update.company-information.service.gov.uk/company/SC334748) | Active | 2007-12-02 | 93199 | 2025-12-31 |
| [SC886053 · Aero Ground Robotics Ltd](https://find-and-update.company-information.service.gov.uk/company/SC886053) | Active | 2026-04-13 | 72190 | Unknown |
| [NI026853 · Asset Management (NI) Limited](https://find-and-update.company-information.service.gov.uk/company/NI026853) | Active | 1992-09-08 | 68320 | 2025-09-30 |
| [NI033057 · Ulster-Net (NI) Limited](https://find-and-update.company-information.service.gov.uk/company/NI033057) | Active | 1997-10-08 | 62090 | 2026-03-31 |
| [NI656008 · Northern Nano Limited](https://find-and-update.company-information.service.gov.uk/company/NI656008) | Dissolved 2024-03-12 | 2018-09-28 | 20301 | 2022-09-30 |

Jurisdiction in these reviews is a coarse registration area. The [Companies House number prefix guide, page 7](https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/809682/uniformResourceIdentifiersCustomerGuide.pdf#page=7) identifies the ordinary numeric series for England and Wales, SC for Scotland and NI for Northern Ireland. The screen uses only those series in this selection. It makes no inference about trading location or affiliates. Individual and address fields stay outside the selection.

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

## Build a list

Switch to **My list** for a permitted local CSV or connected profile. Switching to a dated review preserves the list in this tab and cancels pending imports. Adding a connected private profile returns to **My list**. Neither operation changes the published records.

1. Prepare a permitted UTF-8 CSV with one company per line. Use the template headings. Preserve eight-character company numbers and leading zeroes in SIC codes. Dates accept YYYY-MM-DD or DD/MM/YYYY. Quote values containing commas and double any quotation mark inside a quoted value.
2. Supply CompanyNumber, CompanyName and CompanyCategory. Optional fields include CompanyStatus, Jurisdiction, IncorporationDate, SICCode.SicText_1 through SICCode.SicText_4 and DissolutionDate. Use a coarse UK registration jurisdiction. Exclude personal data, addresses, account information and free-form notes. Extra columns are rejected. A full register dump requires preparation outside the screen.
3. Select the date of the source extract and choose **Load CSV**. A valid file replaces the current list. Duplicate numbers, malformed dates and invalid SICs stop the import. A failed import leaves the prior list unchanged. Maximum 5,000 rows and 2 MiB.
4. For a connected profile, choose **Add to screener** after verifying its registration number. Each profile keeps the date of the lookup. A duplicate never overwrites a local record.

Only recognized private limited, private guarantee and private unlimited forms enter the screen. The count of excluded forms includes public companies and unrecognized or missing forms. Name suffixes carry no classification weight.

## Interpret the results

Filters intersect. A SIC prefix matches any submitted code. **Show gaps only** selects companies missing status, jurisdiction, SIC, incorporation date or a dissolution date for dissolved status. For a public review this filter also includes records missing an accounts period or filing date. Years are elapsed full years from incorporation through the row's snapshot date, including for dissolved companies. This is not operating lifetime.

**Registry events** groups the filtered selection by calendar year. A company with two matching codes counts once for each dated event. Unknown dates stay out of the totals and are counted separately. Jurisdiction and industry refer to each snapshot. Earlier classifications may differ. A zero means no dated event in the selection. Registry events alone cannot establish business openings, closures or security delistings.

The file stays in the tab. Leaving Identity or choosing **Clear list** clears the screen. Opening a company number visits the official register. Local extracts are user-supplied and do not establish full coverage. Confirm the source, eligibility and reuse rights independently.

Run `node --test tests/test_uk_public_selection.cjs` and `PYTHONPATH=tests:. python3 -B -m unittest test_uk_public_selection_browser` for the dated public records, seven browser widths, cutoff and isolation controls. The connected profile in the browser check is intercepted. [Earlier desktop Chromium evidence](design/review/uk-screen/) uses synthetic fixtures. Independent and live acceptance remain open.
