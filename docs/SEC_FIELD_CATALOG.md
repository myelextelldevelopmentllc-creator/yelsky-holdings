# Annual SEC field catalog

Enter `FLDS` in the function directory to see the published annual fields. Use the arrow keys and Enter to choose a match. `FLDS sales`, `FLDS CFO` and `FLDS AssetsCurrent` resolve aliases and exact SEC tags. Try `FLDS current` to see multiple choices. Ticker commands with an explicit venue or the US EQUITY suffix retain their issuer meaning.

The result opens in the data inspector. An independent inspector keeps its own company. Use **Inspect selected company** to replace it, or link the research and inspector groups for synchronized navigation. The selector, definition, source and CSV follow the inspector CIK. The catalog does not change saved workspace keys or the separate daily close lens.

**Link SEC filing dates** includes the selected day. A receipt outside that interval disappears along with its link and download. Unlinking restores the report boundary. The report contains one retained annual period per issuer. Restricting its publication window cannot reconstruct an earlier vintage, past investment universe or intraday knowledge.

## Field access

These methods extend the read-only [browser contract](SEC_BROWSER_API.md). They use the same 15 allowed metric IDs and SEC tag sets as the existing public annual API, screens and Lab. No network lookup, subscription, private records or unrestricted query language is involved.

| Method | Result |
| --- | --- |
| `YelskySEC.describe("operating_cash")` | Detached field definition, stable ID, search aliases, tags, basis, scale, type, currency, source and reuse notice |
| `YelskySEC.coverage("revenue", "2026-11-04")` | Distinct CIK counts by receipt status, rejected identifier count, unknown starts and the range of eligible period ends |
| `YelskySEC.inspectAt("320193", "revenue", "2026-11-04")` | Receipt and status. A filing on or after the exclusive limit returns an outside status with no fact. |

The optional date defaults to the snapshot's exclusive cutoff and cannot extend it. The denominator comprises the snapshot's distinct valid CIKs, including those with missing data. Conflicting listings are withheld. Balance sheet fields are instants. An annual flow with an unknown retained start is labeled accordingly. USD amounts are in original units and PP&E payments use the positive expenditure convention. The tag alone cannot establish comparability. Check the source captions before combining or comparing periods. The linked index and typed export use the selected receipt. Original filing text and commercial data rights are outside this catalog.

## Independent source locations for review

The archived December 25, 2026 comparison uses the following original SEC annual statements. Verify the reported statement columns in USD millions against the original-unit output. The parser does not impute interest expense where the retained record lacks a supported tag.

| Issuer | Income statement | Balance sheet | Cash flow | Period end | Filed |
| --- | --- | --- | --- | --- | --- |
| Microsoft | [R2](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/R2.htm) | [R4](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/R4.htm) | [R6](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/R6.htm) | 2026-06-30 | 2026-07-29 |
| Apple | [R3](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/R3.htm) | [R5](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/R5.htm) | [R8](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/R8.htm) | 2026-09-26 | 2026-11-03 |

The annual Microsoft source is separate from the [October share-count filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm). The catalog must never substitute one receipt for the other.

Run `node --test tests/test_public_field_catalog.cjs`. Run `python3 tests/browser_public_field_catalog.py` with a loopback URL for the local SEC fixture. Supply `--archive` only for the December 25 comparison. The browser checks cover the 28 reported amounts, two missing fields, date filters, isolation, keyboard choice, source links and CSV values. Those checks have no authority to publish or promote a source.
