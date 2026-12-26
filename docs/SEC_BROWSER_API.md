# SEC annual facts in the desktop browser

YEL-CORE-015 exposes a synchronous read-only JavaScript API when an SEC-only report finishes loading. This is an in-page interface for the loaded snapshot. It does not make requests, execute user scripts, open an HTTP endpoint or grant redistribution rights.

```js
if (window.yelskyReportReady && window.YelskySEC?.version === 1) {
  const api = window.YelskySEC;
  console.log(api.source, api.cutoffExclusive, api.count, api.metrics);
  for (const cik of api.list(0, 10)) {
    console.log(cik, api.annual(cik, "revenue"));
  }
}
```

- `count` counts distinct CIKs. `list(offset = 0, limit = 50)` returns a copy of sorted ten-digit CIKs. Offset starts at zero. Limit is 1–100.
- `annual(cik, metric)` accepts a positive CIK string of 1–10 digits and one exact key from `metrics`. Invalid arguments throw. The return value is a detached object with cik, metric, period, value, unit, filed, tag, accession and index. Period is the latest reported fiscal year in the snapshot. USD values preserve zero. The canonical filing index is constructed from CIK and accession.
- Missing issuers, missing or unsupported evidence, invalid dates, and filings on or after the exclusive ISO cutoff return `null`. There is no interpolation or prior-year fallback. No intraday availability is implied.
- Only the explicit annual fact set is available. No market, personal or private feed fields are exposed. Broader contracts and any network access require separate review.

## Checking why a value is absent

Use `api.inspect(cik, metric)` to receive a detached `{status, fact}` result. Valid statuses are `available`, `missing`, `invalid` and `conflict`. Only the first contains a fact. All listings of the same CIK must agree for that line. Missing and invalid rows never supply a substitute. The API reports the number of input rows with unusable CIKs separately in `invalidIdentifiers`. The listing count, distinct issuer count and number with a usable revenue receipt are different measures.

Facts now include `basis` (instant or annual), `start` and `form` when retained. Earlier releases lack some of those fields. A null start on a flow means the exact beginning was not recorded. A null start on a balance is expected. The report covers annual US GAAP values in USD only. Where a receipt provides explicit issuer, form, unit, reported value, currency, taxonomy or period metadata, it must be consistent. The filing agent may have a different CIK from the issuer. Only the registered annual concept for the selected metric can populate its value. A filing after the date cutoff, an invalid annual interval or an ambiguous alternative yields no result.

The Lab requires matching filing dates, accessions and periods. Ratios between two flows also require the same known fiscal start. A single observation in a legacy archive can still be inspected with the start explicitly unknown. The annual question screen applies separate thresholds and shows each period. It excludes mismatched filing editions or flow starts. Output is for research and does not certify the accounting scope of a source tag.

Checks include `node --test tests/test_sec_api_receipts.cjs tests/test_sec_contract.cjs tests/test_research_screen.cjs tests/test_evidence_lab.cjs`, and `python3 tests/browser_sec_api_receipts.py http://127.0.0.1:PORT/` for a synthetic conflicting listing. The optional `--archive-dec25` mode instead checks the archived Dec 25 public data including [Microsoft's 2026 annual statement](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/R2.htm). The statement contains USD 331,839 million revenue and USD 155,237 million operating income. These controls do not grant access to private records or any third-party feed.
