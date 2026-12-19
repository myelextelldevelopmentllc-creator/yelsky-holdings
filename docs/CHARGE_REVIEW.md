# UK company coverage and charges

YEL-UI-029 and YEL-DEALS-030. Under Identity, use Companies House → Look up number. The authorized profile displays source check date, accounts period, accounts category when supplied, filing deadlines and links to the official register. A period end does not establish the filing date. Conflicting dates require review. The public link fallback remains available.

Registered charges keeps the existing authorized request, 20-record response limit and device checks. Review five entries per page with independent status and reported provision filters. Page changes do not call the provider. The counter distinguishes returned records from the register total. Use **All charges** for the complete register. Negative pledge, fixed charge, floating charge and all-property coverage require affirmative structured evidence. Missing flags remain unknown. The page separates creation, delivery and satisfaction. No implied priority, debt amount or market valuation.

The [charge list specification](https://developer-specs.company-information.service.gov.uk/companies-house-public-data-api/resources/chargelist) supplies the field meanings. Free-text particulars, addresses and party names stay outside the application. The linked register provides the original particulars. Party processing, live paging beyond the cap, event alerts, private-feed validation and independent review remain open. No change to provider permissions. The Worker and app require separate release decisions.

## Controls

[Companies House profile 00243011](https://find-and-update.company-information.service.gov.uk/company/00243011) and its [charges](https://find-and-update.company-information.service.gov.uk/company/00243011/charges) were consulted on December 19, 2026. The profile showed accounts to February 28, 2026. Of 14 registered charges, the two sample entries were created August 7 and June 29, 1981 and delivered August 13 and July 17 respectively. Only company-level facts were transcribed into a local adapter test. The sample does not establish connectivity or complete coverage. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

Run `node tests/test_charge_review.mjs`, `node tests/test_company_deadlines.mjs`, `node tests/test_owner_quotes.mjs` and `python3 tests/browser_charge_review.py http://127.0.0.1:9331/` on the SEC fixture. [Synthetic desktop review](design/review/charge-review.png). Browser checks intercept provider traffic.
