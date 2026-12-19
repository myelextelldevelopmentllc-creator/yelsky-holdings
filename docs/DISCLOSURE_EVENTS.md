# Reviewing issuer events across filings

YEL-INTEL-007, YEL-INTEL-011 and YEL-INTEL-013 · local evidence only

Use [SEC filing comparison](PASSAGE_REVIEW.md) and select **Review events and covenants**. For each candidate, check the text and original source before assigning a party or status. The reader distinguishes approval language, implementation language, other named groups, an isolated percentage, ambiguous counts and relative dates. Even the issuer voice can refer to a subsidiary or another firm. A percentage need not represent affected workers. The original text controls any qualifiers such as approximately. Effective immediately never supplies an absolute date.

Regulatory passages flag possible initiation, termination or uncertain disposition. A terminated order can still impose continuing obligations. For tone, a remediation phrase triggers review instead of a simple adverse classification. Scope and negation are line-level. Multiple sentences can confound these cues.

## Linking earlier disclosures

Open **Record source findings** on a relevant result. Choose an earlier accession to see its SEC index, same-topic match count and up to three excerpt previews. The candidate set requires the same filing issuer and a strictly earlier filing day. For amendments also require the same base form and reporting period. Filing dates alone cannot order same-day filings. No prior record is selected automatically.

Confirm the party and scope in the source and choose an update, reaffirmation or withdrawal to record a link. The result shows the analyst's relationship, earlier accession, current accession, filing date and source locator. A matching period or subject does not prove an event link. Without supporting evidence keep the finding unlinked. Changing the file or cutoff clears the review.

## Public language checks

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

[Desktop fixture](design/review/disclosure-events.png). Run `node tests/test_disclosure_events.cjs`, `node tests/test_passage_review.cjs`, `python3 tests/browser_disclosure_events.py http://127.0.0.1:8765/` and `python3 tests/browser_passage_review.py http://127.0.0.1:8765/` against a local financials fixture.
