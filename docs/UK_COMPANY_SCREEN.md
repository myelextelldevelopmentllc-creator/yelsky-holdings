# UK private company screen

In the Identity workspace, use **Private company screener** below Companies House. The screen starts empty. Add a company from a connected profile or use **CSV template** for a local list. The local path works without enrollment. The public register link remains available on any browser.

## Build a list

1. Prepare a permitted UTF-8 CSV with one company per line. Use the template headings. Preserve eight-character company numbers and leading zeroes in SIC codes. Dates accept YYYY-MM-DD or DD/MM/YYYY. Quote values containing commas and double any quotation mark inside a quoted value.
2. Supply CompanyNumber, CompanyName and CompanyCategory. Optional fields include CompanyStatus, Jurisdiction, IncorporationDate, SICCode.SicText_1 through SICCode.SicText_4 and DissolutionDate. Use a coarse UK registration jurisdiction. Exclude personal data, addresses, account information and free-form notes. Extra columns are rejected. A full register dump requires preparation outside the screen.
3. Select the date of the source extract and choose **Load CSV**. A valid file replaces the current list. Duplicate numbers, malformed dates and invalid SICs stop the import. A failed import leaves the prior list unchanged. Maximum 5,000 rows and 2 MiB.
4. For a connected profile, choose **Add to screener** after verifying its registration number. Each profile keeps the date of the lookup. A duplicate never overwrites a local record.

Only recognized private limited, private guarantee and private unlimited forms enter the screen. The count of excluded forms includes public companies and unrecognized or missing forms. Name suffixes carry no classification weight.

## Interpret the results

Filters intersect. A SIC prefix matches any submitted code. **Show gaps only** selects companies missing status, jurisdiction, SIC, incorporation date or a dissolution date for dissolved status. Years are elapsed full years from incorporation through the row's snapshot date, including for dissolved companies. This is not operating lifetime.

**Registry events** groups the filtered selection by calendar year. A company with two matching codes counts once for each dated event. Unknown dates stay out of the totals and are counted separately. Jurisdiction and industry refer to each snapshot. Earlier classifications may differ. A zero means no dated event in the selection. Registry events alone cannot establish business openings, closures or security delistings.

The file stays in the tab. Leaving Identity or choosing **Clear list** clears the screen. Opening a company number visits the official register. Local extracts are user-supplied and do not establish full coverage. Confirm the source, eligibility and reuse rights independently.

[Desktop Chromium evidence](design/review/uk-screen/) uses synthetic fixtures at 1,280, 1,440, 1,920, 2,560 and 3,440 pixels. The selected profile is mocked. This evidence documents developer checks and leaves independent and live acceptance open.
