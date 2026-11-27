# Companies House initial capability audit
Checked 2026-11-26 ET; owner reports COMPANIES_HOUSE_API_KEY configured; live verification pending. Baseline 436 permanent features; no new IDs assigned or production code authorized. Official [public data API](https://developer-specs.company-information.service.gov.uk/companies-house-public-data-api/reference), [document API](https://developer-specs.company-information.service.gov.uk/document-api/reference), [streaming](https://developer-specs.company-information.service.gov.uk/streaming-api/reference), [developer guidelines](https://developer.company-information.service.gov.uk/developer-guidelines/), [authentication](https://developer.company-information.service.gov.uk/authentication/), [data products](https://www.gov.uk/guidance/companies-house-data-products), [rights](https://www.gov.uk/government/publications/companies-house-accreditation-to-information-fair-traders-scheme/public-task-copyright-and-crown-copyright).
## Public data: 34 documented GET operations
### Profile
- `/company/{company_number}`
- `/company/{company_number}/registered-office-address`
### Search
- `/advanced-search/companies`
- `/search`
- `/search/companies`
- `/search/officers`
- `/search/disqualified-officers`
- `/alphabetical-search/companies`
- `/dissolved-search/companies`
### Officers
- `/company/{company_number}/officers`
- `/company/{company_number}/appointments/{appointment_id}`
- `/officers/{officer_id}/appointments`
### Registers
- `/company/{company_number}/registers`
### Charges
- `/company/{company_number}/charges`
- `/company/{company_number}/charges/{charge_id}`
### Filings
- `/company/{company_number}/filing-history`
- `/company/{company_number}/filing-history/{transaction_id}`
### Insolvency
- `/company/{company_number}/insolvency`
### Exemptions
- `/company/{company_number}/exemptions`
### Disqualifications
- `/disqualified-officers/corporate/{officer_id}`
- `/disqualified-officers/natural/{officer_id}`
### UK establishments
- `/company/{company_number}/uk-establishments`
### Control
- `/company/{company_number}/persons-with-significant-control`
- `/company/{company_number}/persons-with-significant-control-statements`
- `/company/{company_number}/persons-with-significant-control-statements/{statement_id}`
- `/persons-with-significant-control/{psc_id}/notifications`
- `/company/{company_number}/persons-with-significant-control/corporate-entity-beneficial-owner/{notification_id}`
- `/company/{company_number}/persons-with-significant-control/corporate-entity/{notification_id}`
- `/company/{company_number}/persons-with-significant-control/individual-beneficial-owner/{notification_id}`
- `/company/{company_number}/persons-with-significant-control/individual/{notification_id}`
- `/company/{company_number}/persons-with-significant-control/legal-person-beneficial-owner/{notification_id}`
- `/company/{company_number}/persons-with-significant-control/legal-person/{notification_id}`
- `/company/{company_number}/persons-with-significant-control/super-secure-beneficial-owner/{super_secure_id}`
- `/company/{company_number}/persons-with-significant-control/super-secure/{super_secure_id}`
All endpoints candidate until live sample and rights gate. Protected/super-secure records: respect redaction; never probe for concealed identities. Only professional public information; minimize personal data; no residential addresses, DOB, personal contact or sensitive inferences. Registered office may be residential; aggregate geography and suppress personal addresses. 
## Other products
Document API: GET /document/{document_id} metadata; GET /document/{document_id}/content returns redirect; never forward authentication to storage host; content deferred. Separate stream key needed for nine streams: companies, filings, insolvency-cases, charges, officers, persons-with-significant-control, disqualified-officers, company-exemptions, persons-with-significant-control-statements. Timepoint checkpoint, bounded reconnect and gap handling; pending owner approval and credential. Free keyless bulk company CSV, accounts iXBRL/XBRL, PSC JSON; prefer bulk for universe-scale data. Identity/OAuth, filing mutations, obliged-entity discrepancy reporting, sandbox generators excluded from research scope. 
## Access and rights
REST basic auth key as username, empty password. 600 requests/5 min published; initial sample <=10 calls, no retries, no redirects, no raw logs. Key expiry unknown; rotate per developer guidance. Public register access does not waive third-party copyright or data protection obligations. OGL v3 for eligible Crown material, not blanket personal data or third-party filings. Attribution, lawful basis, minimization, correction/deletion and retention policy required before personal-data processing; private research, public display, exports and AI separate gates. Do not infer real ownership percentages, outstanding debt, fraud, actual operations or complete company coverage from registry records. No paid calls.
## Approval
Owner feature proposals presented separately; no new feature IDs yet. Audit only; no application implementation. Bounded live probe covers selected public company endpoints, not all 34 operations or streaming/download entitlement.

## Streaming credential evidence — 2026-11-26 ET
Streaming run [45939595228](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/45939595228), job 140310601111, independently inspected: GET /companies returned HTTP 200; credential accepted. No event payload read, stored or logged. Other eight endpoints, event schema, catch-up and long-running behavior unverified. No production activation.
