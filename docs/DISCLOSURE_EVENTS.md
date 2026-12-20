# Reviewing issuer events across filings

YEL-INTEL-007, YEL-INTEL-011 and YEL-INTEL-013 · dated public records and local document review

## Item 2.05 histories without an upload

Open Extended research, then **Workforce disclosures**. Choose the selected issuer or all covered issuers. The **Filed before** date excludes that day. A filing becomes visible only after its publication date, even when its cover page describes an earlier event. Follow each row to its filing index and primary document. Coverage is a historical selection. The absence of a row is inconclusive.

- GoPro’s [April 7, 2026 plan](https://www.sec.gov/Archives/edgar/data/1500435/000162828026024066/gpro-20260407.htm) described approximately 145 employees. Its [December 14 amendment](https://www.sec.gov/Archives/edgar/data/1500435/000162828026078897/gpro-20260407.htm) reported departures, a deferred phase and a projection including voluntary attrition. Each has a different scope. Do not total them.
- Yahoo’s [April 21, 2009 plan](https://www.sec.gov/Archives/edgar/data/1011006/000115752309002788/a5944552.htm) estimated a reduction of about 5%. Its [June 19 amendment](https://www.sec.gov/Archives/edgar/data/1011006/000119312509134215/d8ka.htm) added estimates for charges. The workforce percentage remained unchanged.

## Reviewing submitted text

When a passage names multiple regulators, check the original to determine which one took action. Abbreviations and full names of the same agency count together. The date suggestion is withheld for mixed topics, multiple candidate sentences, other-party workforce wording, ambiguous regulatory dispositions and tone signals. Partial remediation requires review. These filters can miss relevant statements. Always check attribution against the filing.

Use [SEC filing comparison](PASSAGE_REVIEW.md) and select **Review events and covenants**. For each candidate, check the text and original source before assigning a party or status. The reader distinguishes approval language, implementation language, other named groups, an isolated percentage, ambiguous counts and relative dates. Even the issuer voice can refer to a subsidiary or another firm. A percentage need not represent affected workers. The original text controls any qualifiers such as approximately. Effective immediately never supplies an absolute date.

Regulatory passages flag possible initiation, termination or uncertain disposition. A terminated order can still impose continuing obligations. For tone, a remediation phrase triggers review instead of a simple adverse classification. Scope and negation are line-level. Multiple sentences can confound these cues.

## Linking earlier disclosures

Open **Record source findings** on a relevant result. Choose an earlier accession to see its SEC index, same-topic match count and a list of all matching passages within the import limits. Select the supporting line to inspect its full normalized text, section and qualifications. The candidate set requires the same filing issuer and a strictly earlier filing day. For amendments also require the same base form and reporting period. Filing dates alone cannot order same-day filings. No prior record is selected automatically.

Confirm the party and scope in the source and choose an update, reaffirmation or withdrawal to record a link. Linking requires an explicit passage selection even when there is only one candidate. The saved earlier reference opens the canonical SEC filing index and includes the document, section and normalized line number. Line numbers refer to this local extraction, not EDGAR page numbers. The result shows the analyst's relationship, earlier accession, current accession, filing date and source locator. A matching period or subject does not prove an event link. Without supporting evidence keep the finding unlinked. Changing the file or cutoff clears the review.

## Checks against original and amended wording

- **YEL-INTEL-011** · Cadence Pharmaceuticals, Item 2.05. The [original 8-K](https://www.sec.gov/Archives/edgar/data/1333248/000119312509052202/d8k.htm) reports possible reductions. Two short extracts with split and plural forms were previously missed. Both now produce conditional candidates with no headcount. The [8-K/A](https://www.sec.gov/Archives/edgar/data/1333248/000119312509061043/d8ka.htm) identifies the original in its explanatory note and describes implementation affecting 11 employees. The tested clause yields 11 employees and no single effective date. Plan approval, notifications and separation dates have distinct meanings.
- **YEL-INTEL-013** · The [Flagstar 10-Q](https://www.sec.gov/Archives/edgar/data/1033012/000103301214000047/fbc2014063010-q.htm) describes termination of a prior supervisory agreement alongside issuance of a consent order. The short clause combining these actions receives an uncertain disposition. Do not infer termination of the new order.
- **YEL-INTEL-007** · [Flutter annual report, page 63](https://www.sec.gov/Archives/edgar/data/1635327/000163532726000039/flutterannualreport2025a.pdf#page=63) distinguishes current and historical controls. A line containing both a present denial and earlier weaknesses now prompts date review.

These are targeted wording controls. The paired filing relationship was checked in the SEC text. Browser tests use synthetic submissions with four possible earlier lines, require an explicit choice, verify the fourth line and source, then clear all links on a cutoff change. The tests do not import full real submissions or the annual report PDF. Event attribution, representative error rates and regulator docket matching still require independent evidence.

## Earlier public language checks

These eleven short EDGAR extracts were checked separately against the text matcher. The checks include financial statement note HTML, issuer reports, PDF text and exhibit titles. Complete-submission ingestion was tested separately with synthetic filings. The public language checks confer no evidence that a PDF or EX-99 exhibit is imported through the submission reader.

| SEC source | Observed result |
|---|---|
| [1](https://www.sec.gov/Archives/edgar/data/320017/000032001726000044/R8.htm) | Approval phrasing, 72% mentioned, relative timing. No calendar date inferred. |
| [2](https://www.sec.gov/Archives/edgar/data/1475115/000147511526000005/eb-20251231.htm) | Approval phrasing, 11% and 100 employees. The paragraph qualifies the count as approximate. |
| [3](https://www.sec.gov/Archives/edgar/data/1805385/000162828025020355/R32.htm) | Implementation phrasing and 40 members of the workforce. |
| [4](https://www.sec.gov/Archives/edgar/data/72971/000007297125000061/exhibit991-newsreleasexfeb.htm) | OCC termination language in title, 2018 order. |
| [5](https://www.sec.gov/Archives/edgar/data/72971/000007297125000085/exhibit991-newsreleasexmar.htm) | OCC termination language in title, 2021 order. |
| [6](https://www.sec.gov/Archives/edgar/data/2059653/000119312526145633/lsbk_2025_ars_annual_rep.pdf#page=96) | OCC termination language in a clause. |
| [7](https://www.sec.gov/Archives/edgar/data/1050825/000105082525000069/scs-20250228.htm) | Positive margin wording. |
| [8](https://www.sec.gov/Archives/edgar/data/887733/000114036125046419/ny20057494x773_ars.pdf#page=37) | Positive margin wording. |
| [9](https://www.sec.gov/Archives/edgar/data/1493761/000119312526167196/d18369dars.pdf#page=19) | Plural material weaknesses and remediation language. |
| [10](https://www.sec.gov/Archives/edgar/data/894627/000110465926048261/tm2612600d2_ars.pdf#page=84) | Plural material weaknesses and remediation language. |
| [11](https://www.sec.gov/Archives/edgar/data/1533924/000110465926047687/tm264823d2_ars.pdf#page=77) | Singular material weakness explicitly unremediated. |

These are selected positive examples. They cannot estimate precision or recall. Full submissions, negative examples drawn from a representative sample, attributed parties, regulator dockets and verified event histories remain open. No review status, automated legal determination or investment signal is inferred.

[Earlier desktop fixture](design/review/disclosure-events.png). Run `node tests/test_disclosure_events.cjs`, `node tests/test_passage_review.cjs`, `python3 tests/browser_disclosure_events.py http://127.0.0.1:8765/` and `python3 tests/browser_passage_review.py http://127.0.0.1:8765/` against a local financials fixture.
