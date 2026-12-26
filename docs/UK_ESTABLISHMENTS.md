# Overseas companies and UK establishments

YEL-CORE-016 and YEL-EQUITY-018. Open **Identity → Overseas companies and UK establishments**. The selection was reviewed on December 26, 2026. It appears only when both the report date and the UK calendar have reached that date. An earlier opening or closure does not backdate this review.

Search by company name, establishment name, FC company number, BR establishment number or a supplied home registration number. Combine the search with **Incorporated in** and **Establishment status**. A company appears once in the upper table even when several of its UK establishments match below. Select the number to review the corresponding Companies House profile. **Company list** opens the establishment list for the stated FC record.

## Evidence and coverage

The selection covers four UK establishments of three companies recorded by Companies House. Each link needs agreement between the FC establishment list and the BR profile on both numbers and the status. Names can differ. The home register and number come from the UK record. They provide no independent confirmation from the home registry. A branch record alone cannot establish a subsidiary, a joint venture, ownership, a control percentage or a securities listing.

| UK company profile | Establishments on the FC list | BR profile and status |
| --- | --- | --- |
| [FC042172 · CEM 10 SAGL](https://find-and-update.company-information.service.gov.uk/company/FC042172) | [One listed](https://find-and-update.company-information.service.gov.uk/company/FC042172/ukestablishments) | [BR027290 · CEM 10 SAL](https://find-and-update.company-information.service.gov.uk/company/BR027290) opened January 1, 2018. Open at review. |
| [FC005522 · The Bank of New York Mellon](https://find-and-update.company-information.service.gov.uk/company/FC005522) | [Two listed](https://find-and-update.company-information.service.gov.uk/company/FC005522/ukestablishments) | [BR000818](https://find-and-update.company-information.service.gov.uk/company/BR000818) opened June 1, 1965. Closed at review. [BR025038](https://find-and-update.company-information.service.gov.uk/company/BR025038) opened October 14, 2022. Open at review. |
| [FC036868 · Waterford Limited](https://find-and-update.company-information.service.gov.uk/company/FC036868) | [One listed](https://find-and-update.company-information.service.gov.uk/company/FC036868/ukestablishments) | [BR021956](https://find-and-update.company-information.service.gov.uk/company/BR021956) opened February 2, 2018. Closed at review. |

- **Switzerland**. The FC profile lists home number 417447788. Both UK records support the link between CEM 10 SAGL and CEM 10 SAL despite their different names. Both names remain visible.
- **United States**. The FC profile lists State Of New York and gives the home number as N/A. It remains unavailable here. The UK company record was active at review while one branch was closed. No closure date for BR000818 was confirmed in this review. The newer branch opening cannot supply that date.
- **Guernsey**. The FC profile lists home number 7436, status Converted / Closed and a closed-on date of May 21, 2026. The [OSDS01 filing history entry](https://find-and-update.company-information.service.gov.uk/company/FC036868/filing-history) records closure of BR021956 and FC036868 on May 5 and filing on May 21. The table separates the event, filing and profile dates. It draws no conclusion about continuing operations in Guernsey.

This dated selection runs locally without a file or connected service. It has no effect on private screening, scoring or the ownership graph. Closing the review or leaving Identity clears the search. Individual information, addresses and instrument text stay outside this selection. Check the register for updates.

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

## Local checks

Run `node --test tests/test_uk_establishments.cjs` and `python3 -B tests/browser_uk_establishments.py`. The checks cover reciprocal numbers, conflicting observations, dated eligibility, company and establishment statuses, direct source links, list isolation and seven Chromium widths.
