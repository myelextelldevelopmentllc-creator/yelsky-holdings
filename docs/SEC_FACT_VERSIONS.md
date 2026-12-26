# SEC observation versions and conflicts

This change covers SEC Companyfacts US GAAP inputs to the annual report and quarterly comparison readers. For the DEI common-share cover tag, existing share-class conflicts additionally capture colliding filing days and forms. Raw source permissions, taxonomies and accounting formulas remain in place.

## What is preserved

The ordinary single receipt stays in financial_facts. A second distinct receipt for the same CIK, taxonomy, tag, unit, start, end, accession and frame makes the original and the alternate durable in sec_fact_versions. The primary key includes the complete serialized receipt. Each receipt preserves the original value JSON, reported filing day, form, fiscal labels and source digest. The source table retains the retrieval time. The write is part of the same transaction as the issuer and source. An exact replay adds no receipt. A new accession remains a separate vintage.

A date-only public cutoff includes filing days strictly before that date. Earlier eligible observations remain visible when the only contradictory row is still in the future. Once conflicting versions are public the issuer report withholds that input. Unrelated fields and periods remain eligible. Two numerically identical observations such as 1 and 1.0 agree. A Boolean cannot establish a numeric observation. Incompatible US GAAP amounts or forms on the same filing day leave a nonnumeric null in the lookup projection. The share reader retains the original conflict table. It refuses to select any conflicting share count once the conflicting day is public. The quarterly reader uses the same conflict clock. A disputed later annual amendment prevents a fallback to the earlier amount until a clean later vintage is available. Both original receipts remain in the archive. The quarterly reader also refuses to promote another start, frame or tag over a disputed current or comparative observation.

The annual reviewer and quarterly reader check versions as of the requested day. The compact lookup alone cannot describe conflicting filing days. Do not treat a direct legacy SQL or raw calculator read as version-aware. A public filing cutoff is separate from what the system knew at ingestion time. Existing records whose alternates were lost in older builds need a new import from authorized original inputs. This change cannot reconstruct them.

## Source and verification

The [Virco Manufacturing 2026 10-K](https://www.sec.gov/Archives/edgar/data/751365/000162828026024204/0001628280-26-024204-index.htm) covers the year ended January 31 and was filed April 8. Use the cash flow statement [R10](https://www.sec.gov/Archives/edgar/data/751365/000162828026024204/R10.htm) to reconcile operating cash flow of −$841,000 and payments of $5,854,000 to free cash flow of −$6,695,000. [R3](https://www.sec.gov/Archives/edgar/data/751365/000162828026024204/R3.htm) reports Cash of $14,437,000. [R39](https://www.sec.gov/Archives/edgar/data/751365/000162828026024204/R39.htm) reports the separate mapped CashAndCashEquivalentsAtCarryingValue as $14.4 million. Do not combine unlike concepts or imply precision absent from the selected tag.

The [July 2026 Virco 10-Q cover](https://www.sec.gov/Archives/edgar/data/751365/000162828026060657/R1.htm) discloses 15,763,815 shares on September 4. Under the date-only rule it first appears September 5. Tests with a fabricated second day and amount explicitly check for withheld results after that day and stable evidence before it.

Run `python3 -m unittest discover -s tests -p test_sec_fact_versions.py -v`. The tests use a local re-expression of the disclosed observations and explicitly altered copies for conflict controls. They do not establish a real conflict at Virco.

## Migration and rollback

Open a backup copy of the private database through research.database.connect. Initialization adds the version table if absent. No existing table or primary key is replaced. Confirm foreign keys and integrity on the copy, import an approved snapshot twice, compare receipt counts and verify publication exclusions on both sides of the date boundary. Ordinary imports need no manual migration. If the change is rejected, preserve the migrated copy and restore the pre-change database with the prior application. Never use a legacy writer on the migrated copy. A rollback must retain both sets of receipts for review. No raw file, private metadata or cache path belongs in an issuer download.
