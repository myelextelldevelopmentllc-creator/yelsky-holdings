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
