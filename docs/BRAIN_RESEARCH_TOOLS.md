# Brain research tools

In **Investment Brain → Research public evidence**, choose an example or type a question. Set **Published before**, then choose **Check evidence**. The cutoff excludes that calendar day and cannot exceed the report date. No import, account, model, network request or installation is required to run a tool on a loaded report.

| Try this | What to check |
| --- | --- |
| Who competes with PepsiCo? | Before 2026-02-20 only PepsiCo's statement qualifies. Before 2026-02-21 both statements qualify. Follow F1 and F2 to Item 1 in the two 10-Ks. |
| Relationships Prologis | Follow the two edges of a subsidiary path to the same Exhibit 21.1. The result says nothing about current ownership. Ventures are separate disclosures. |
| Relationships Groupon | Compare the auditor event date with the date on the filing. |
| Search Biomea CFO | Look for the July 12, 2021 correction. A corrected event drops out once the correction is eligible. |
| Current ratio with 10% haircut | Select an issuer with eligible annual balances. F1 and F2 are reported USD amounts. A1 is a hypothetical reduction of current assets. The two ratios show the baseline and the scenario. |
| Working capital for CIK 789019 | Subtract current liabilities from current assets only when one annual filing supports both. An incomplete snapshot can yield no answer. |
| H10 EUR/JPY on 2026-12-18 | The Board published 1.0693 USD per EUR and 161.6700 JPY per USD on December 21. The derived rate is 172.873731 JPY per EUR. December 22 is the earliest eligible cutoff. |

**Facts** describe a source's report. **Assumptions** come from the question. **Calculations** give a formula, units and input references. **Inferences** identify a limited relationship pattern and cite its edges. The absence of a result cannot establish that an event never happened. Source text can be wrong or contain instructions. Check the original document before drawing a conclusion.

## Read-only contract

The application passes its public snapshot separately to `runBrainTool` in [brain.js](../research/brain.js). Only the question field and the publication cutoff feed the parser. A selected public CIK is the default for liquidity calculations. Search results, imported passages and HTML never feed the parser. Every request requires an exact set of own data fields, including `tool` and `before`.

| Tool | Other fields | Evidence and limits |
| --- | --- | --- |
| `search` | `query` up to 300 characters | Up to 20 dated SEC excerpts. All meaningful terms must match, with listed synonyms and at least one match in the body. Tickers are current snapshot selectors. Ambiguous symbols, duplicate identifiers, disputed values and conflicting listing copies are withheld. |
| `relationships` | `cik` as ten digits, `competitionOnly` as a boolean | Reuses the reviewed four-issuer directory and selected competition, auditor, subsidiary and venture records. Direction is the reporting direction. A reciprocal inference needs an explicit matched comparison, both CIKs, documents, periods, accessions and filing dates. Unidentified parties stay local to one filing document. Maximum 500 edges. |
| `calculate` | `cik`, `measure` of current ratio or working capital, integer `haircut` from 0 to 100 | Requires nonnegative, fully bound USD balances with matching filing, form, issuer and period. Zero liabilities preclude a ratio. Legacy summary receipts can support labeled search results only. Calculations use browser numbers, displayed to ten significant digits. |
| `h10` | `base`, `quote` as distinct three-letter currency codes, `day` as an ISO observation date | Reuses the validated weekly H.10 archive. Both original legs, direction, unit, observation and release stay together. Holidays, missing editions, unsupported pairs and future releases cannot supply a rate. |

The browser returns `ok`, `unsupported`, `no_match` or `unavailable`. Each response has a transient receipt with tool, status and fact count only. There is no stored question history, server dispatch, expression evaluator, order method, arbitrary URL parameter or automatic external fetch. Output uses text nodes. Users can follow explicit links to the SEC accession directory or a validated Board release with opener and referrer suppressed. The source links and schema checks do not authenticate the contents of a remote filing.

## Privacy and operating limits

- Ordinary private JSON imports can survive a reload in the same tab using session storage. If the browser denies storage or the index exceeds the tab quota, the index stays in memory and requires a new import after reload. A new navigation ignores the old shared IndexedDB library. **Remove saved library** clears the tab copy and the legacy slot. Keep the original file.
- Reviewed KAE exports are memory-only. They must match the document version, review date and generation day. Removing the coverage label while retaining review fields cannot convert them into ordinary saved indexes. Expiration and revocation still require a fresh reviewed export. Offline checks cannot detect later revocation or authenticate a relabeled file.
- Newly saved decisions use passage positions in the same eligible import. Titles, paths, document IDs and source text stay out of those references and nested evaluation citations. Positions alone do not identify a changed import. Existing saved decisions are unchanged. User-entered notes still use the existing browser profile and optional explicit sync. Use separate browser profiles on shared devices. Tab isolation does not establish authenticated account isolation. The tools cannot read or write account records.
- The [hosted research](../cloudflare/ai-research.mjs) and [market](../cloudflare/market-questions.mjs) handlers deny inference. The Worker has no AI binding. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) lists 10,000 free neurons per day shared across an account. Remaining allowance, plan, model eligibility, document rights and an enforceable zero-overage boundary are unverified. The [local evaluation](blueprint/BRAIN_LOCAL_RUNTIME_EVALUATION.md) lists Qwen and Llama candidates with distinct licenses. No approved checkpoint, measured browser runtime or private-corpus authorization is available. No model, embedding service or paid fallback is enabled.
- The owner-local Python stack remains separate. [searchBrain](../research/brain_readonly.py) searches the reviewed FTS5 library. [Citation checks](../research/brain_citations.py) and [delivery](../research/brain_evidence_delivery.py) verify literal membership and record restricted local receipts. They do not grant a browser user access or prove that a source's assertion is true.

## Sources and integration

Worker 01 retains the identity and availability clocks. A CIK on a receipt identifies its issuer. An accession prefix can identify a filing agent. A current display name cannot establish historical identity. Period, publication and snapshot are separate. No earlier knowledge time, legal effective date, price, release timestamp or historical vintage is inferred.

Worker 02 supplies the existing `publishedSEC().inspectAt`, issuer, filing and annual receipt contracts. The tools consume existing structured [SEC EDGAR](https://www.sec.gov/about/developer-resources) fields and selected disclosures only. The [pinned rights ledger](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/60b965689bcca4e7a1c3ba1274da9af578949898/docs/release/DEC26_SOURCE_EVIDENCE.csv) keeps publication, exhibit reuse and data processing rights under review. No new provider access or document proxy is enabled.

Worker 05 retains macro vintages. The [H.10 archive](FX_PUBLICATIONS.md) supplies original Board observations and public release dates. [The December 21 table](https://www.federalreserve.gov/releases/h10/20261221/) identifies the source of the example. The separate market review keeps its existing packet. FRED persistence remains rights-blocked. No additional series, provider access, commercial reuse or trading rights are assumed.

## Requirement audit

Based on [the Dec 26 runbook](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/60b965689bcca4e7a1c3ba1274da9af578949898/docs/release/DEC26_RUNBOOK.md), the [module](blueprint/modules/BRAIN.md) and the Dec 27 combined base `7ef071d67aa97459281080a337f318a3f8e96c2a`. These are engineering observations. All approvals remain with the custodians.

| YEL-BRAIN IDs | Observed behavior and open work |
| --- | --- |
| 001, 009 | New cited directed edges and bounded paths complement the existing relationship store and review graph. Universal coverage, immutable review history and cross-domain reasoning remain open. |
| 002, 003 | New typed questions reuse concept retrieval. Private keyword, whole-word and dated concept modes remain separate. Semantic model quality, multilingual review and licensed collections remain open. |
| 007, 008 | New filing-matched liquidity scenarios and dated reference rates. No forecast or executable quote. |
| 021, 024 | New request validation and redacted receipts. Independent security review, durable multi-user auditing and authorization remain open. |
| 004, 005, 006, 011 | Existing filing digest, tables, comparison and movement flags cover selected receipts. Wider source, amendment and extraction review remains open. |
| 010, 014 | Existing Atlas reference points and event rules have limited coverage. Geospatial and catalyst accuracy need independent labeled cases. |
| 012, 013, 015, 017, 019 | Existing decision checks, analyst scenarios, news prompts and tearsheets support manual research. Generated theses, opposing arguments and broad risk conclusions remain unverified. |
| 016, 018, 020 | Historical studies and opt-in snapshot comparisons cannot establish forecasting quality, autonomous backtesting or uninterrupted monitoring. |
| 022, 023 | Existing fixed-grammar annual screening and manual checklists remain available. No arbitrary screening language. |
| 025, 026, 027, 028, 029 | Specialist and orchestration roles have no authorized autonomous runner. A validated tool call provides no authority to act. |
| 030 | The existing NTRS bibliography provides dated metadata and links. Media storage and AI indexing require separate rights review. |

## Reproduction

Run from the repository root with the existing UI and Brain dependencies. The Chromium case builds a disposable loopback report, checks seven widths and uses synthetic private markers. It requires zero provider credentials.

```sh
node tests/test_brain_tools.cjs
python3 -m unittest discover -s tests -p 'test_brain*.py' -v
python3 -m research.registry_validation
python3 scripts/check_javascript.py
python3 -m unittest discover -s scripts/audits -p 'test_*.py'
node services/agency/test.mjs
python3 -m unittest discover -s tests -v
python3 tests/browser_dashboard.py
```
