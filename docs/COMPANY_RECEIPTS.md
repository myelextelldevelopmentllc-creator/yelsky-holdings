# Dated Companies House lookup

In **Identity → Companies House**, use a company name or an eight-character registration number. When a connected response is unavailable, links still open the official register. Matching public observations now appear directly under the query. No import or device credential is needed for this selection.

The dated table uses the existing [UK private company review](UK_COMPANY_SCREEN.md) and [charge review](CHARGE_REVIEW.md). Its latest included review must be on or before both the report day and the current UK day. The December 20 edition covers two companies. The December 26 edition covers ten, including one public company excluded from private screening. Accounts dates show period end and filing day separately. A blank means the reviewed selection lacks that information. Firm matches never enter a screen automatically.

- Search **Tesco** on the December 26 edition. [00243011](https://find-and-update.company-information.service.gov.uk/company/00243011) and [00445790](https://find-and-update.company-information.service.gov.uk/company/00445790) are different companies. The latter is a PLC. Only the former has a private form in the selection. Its three reviewed charges cover part of a register with 14 entries. Full status, parties and instruments require the official source.
- Look up [08375332](https://find-and-update.company-information.service.gov.uk/company/08375332) and open its six reviewed charges. Switching to [03070191](https://find-and-update.company-information.service.gov.uk/company/03070191) closes the linked charge panel and clears the first result. Switching the source edition refreshes the charge filters.
- [NI656008](https://find-and-update.company-information.service.gov.uk/company/NI656008) shows dissolution on March 12, 2024. An eligible legal form does not establish current trading status.

**Export reviewed companies** includes the visible public selection, company numbers, source URLs, two time controls, counts, exclusions and attribution. Keep registration numbers as text to preserve leading zeroes. Connected responses, device identifiers, free text, addresses and officers are excluded. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

## Connected response checks

The existing owner route, request limits, GET operations, timeout and redaction remain in force. Search retains up to ten results and the charge response up to twenty. A request does not cause a second provider attempt. The client does not follow URLs from the provider. The Worker checks supplied company, search and charge references against the registration number. It accepts ordinary relative paths or the exact Companies House API origin. Link and charge-code fields are discarded after validation. Missing optional references confer no new identity evidence.

The Worker rejects non-JSON responses, repeated keys, invalid UTF-8, non-calendar date values and conflicting identifiers. An absent date stays unknown. The profile can use either reported period end. When the dates disagree, the display withholds both and directs the reader to the register. Register evidence and public observations remain separate when the service is unavailable, limited or denied. A changed private session clears in-flight results.

An empty search can omit its list only when the reported result count is zero. The [list charges operation](https://developer-specs.company-information.service.gov.uk/companies-house-public-data-api/reference/charges/list) uses the documented company path. The client sees the first twenty entries at most. A missing total stays unknown and coverage is marked partial. The Worker verifies each supplied charge ID against its self link and rejects repeated identifiers, codes and numbers in the returned selection. The private identifiers are discarded before the response leaves the Worker.

Official response definitions cover [search](https://developer-specs.company-information.service.gov.uk/companies-house-public-data-api/resources/companysearch), [company profiles](https://developer-specs.company-information.service.gov.uk/companies-house-public-data-api/resources/companyprofile), [charge lists](https://developer-specs.company-information.service.gov.uk/companies-house-public-data-api/resources/chargelist) and [individual charge paths](https://developer-specs.company-information.service.gov.uk/companies-house-public-data-api/reference/charges/get). No new API operation or entitlement is introduced.

## Review scope

YEL-CORE-008, YEL-CORE-009, YEL-CORE-010, YEL-CORE-016, YEL-UI-029, YEL-DEALS-030, YEL-EQUITY-022 and YEL-QUANT-026. Reproduce with `node --test tests/test_company_receipts.mjs` and `python3 tests/browser_company_receipts.py http://127.0.0.1:8000/ --edition 2026-12-26` on a local report including that review. For an earlier report set the matching December 20 edition or omit the option for a date before December 20.

Provider-response tests use local controls. The date-limited catalogue supplies original observations only for the listed fields. Neither establishes complete register coverage, a successful connected entitlement test, global private-market access or deployment.
