# Historical SEC issuer directory comparison

YEL-CORE-001–004, YEL-CORE-020 and YEL-UI-028. Identity → Compare two SEC
listing snapshots. The published comparison opens without selecting a file.
Local JSON is optional and stays in the current tab.

## Public derivation

The [SEC EDGAR documentation](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
describes submission metadata and company facts.
[SEC access guidance](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)
describes the ticker associations and limitations, including accuracy and scope.
The [SEC webmaster FAQ](https://www.sec.gov/files/about/webmaster-faq.htm) covers
public use. This comparison uses only five public fields from an already published
SEC-based report. It has no exchange quote data, external ticker feed, private
records, provider secrets, additional requests or live quote entitlements.

The `sec_issuers_v1` build associates an unambiguous SEC ticker with a CIK,
an observed venue in submissions and eligible USD facts. It drops unmatched
candidates. This is a report population with gaps, not a security master for
trading or a survivorship-free universe. CIKs identify legal filers. The
venue and ticker key permits comparing observations, not proving continuity
of an instrument, delisting, first/last trade, split adjustment, or membership
between observations. Retain independent aliases and do not infer a link if a
ticker moves. A change in the issuer's name need not change every listing.

* Earlier inputs retrieved 2026-12-19 15:07:06 UTC, source commit
  `07119672daf2c5ab6790446a2f717b5438494ffd`. Report generated at 18:04:47 UTC, build commit
  `f7f214ae54b293cbedc5ee070a38e3bd161b339c`, artifact 17322828925, archive
  SHA-256 `791a76a0a761341753a9aa95e2a52a5b12fc844b896d6436bd1a040718429511`.
  4,471 CIKs and 5,819 observed associations. The complete five-field digest is
  `563ad8ee923136f6484399e5b1d8a9f7e398f3373ed97de80cb2d88dea92afbb`.
* Verification input retrieved 2026-12-25 16:44:13 UTC, source and build commit
  `1404e8518814e44c7eace4f42d16ac24e991f2b6`, artifact 17860068200, archive
  SHA-256 `3e2b91f9166df393ddd1cd72fc4981682ae231f15badea8fb1accb3139192b16`.
  4,464 CIKs, 5,804 observed associations. The complete five-field digest is
  `f94127d7527cabb172364b84057055a580f2042cc16a14acf3eb063935a31930`.
  The comparison had 10 name changes, 3 SIC changes and 15 keys observed
  only in the earlier edition. These counts describe this pair only.

Read every published issuer chunk in the manifest, reconcile with its CSV and
take [ticker, exchange, ten-digit CIK, trimmed name, trimmed four-digit SIC or
null]. Sort by ticker then venue. Hash UTF-8 JSON with compact separators and
no ASCII escaping. The historical reference is packaged with the report
generator. A producer verifies the later set against all listing observations
and the historical data against the fixed digest. The browser recomputes
both field digests before display or export. CSS filters and pagination do
not control the source set. These hashes detect mismatch and do not sign data.

A later publication must be complete under this policy, unfiltered, and dated
on its snapshot UTC day after December 19. Other builds cannot acquire the
reference or leak future observations. Browser tests use the normal generated
fixture as a negative control. To exercise real comparison behavior, serve
a local reconstruction of the above public archives with the candidate UI
and the producer's directory reference, then pass `--archive PATH` with the
December 25 report directory to `tests/browser_historical_crosswalk.py`.
The archives remain historical evidence. This check alone cannot establish
current provider access or acceptance on a fresh build.

## Intraday reports

The December 19 morning and afternoon reports shared a ticker-map-derived
snapshot ID. They had 5,818 and 5,819 associations respectively, including
two added keys, one absent key and two changed names. The filings and
facts advances affected five common annual files. The 18:04 report and the
afternoon source report have identical directory fields. Their build and
source identities are retained separately. A snapshot ID by itself cannot
identify a publication.

Each new SEC report binds its annual files to a per-build identifier, shared
with all chunks when the site uses external data. The read-only site audit
checks that equality, as does the ordinary annual file reader. For explicit
comparison of annual revisions, the workflow accepts another declared build
for the same CIK and checks individual filing receipts before reporting a
change. For unkeyed legacy data it requires an identical filed observation
in a previously loaded period. The build ID detects unintentional version
mixing. It is not a signature, a vintage timestamp or a replacement for the
archive SHA-256. The old report inputs and stored snapshot IDs remain intact.
