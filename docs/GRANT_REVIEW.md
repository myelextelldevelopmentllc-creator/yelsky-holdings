# US utility patent review

YEL-TERMINAL-011 runs in Terminal → Investment journal → Patents. Supply authorized local organization-level grants with reviewed issuer links. The following packet is synthetic.

```json
{
  "patents": [{
    "patent_id":"12345678", "patent_title":"Synthetic device", "patent_date":"2024-06-01",
    "known":"2024-06-03", "assignees":[{"assignee_id":"A","assignee_organization":"Example Co"}]
  }],
  "links": [{
    "assignee_id":"A", "cik":"0000000001", "decision":"confirmed", "reviewer":"Example reviewer",
    "start":"2023-01-01", "end":null, "known":"2024-06-05", "url":"https://example.invalid/review"
  }]
}
```

Use text IDs, ISO dates and distinct grant numbers. The link interval includes start and excludes end. Both grant evidence and the organization link must be known by the selected cutoff. The issuer association must be effective on the grant date. Supply prior, non-overlapping identity intervals after resolving amendments. The screen does not infer matches from names. It counts a grant once even with multiple assignees, shows unresolved coverage and clears the file and results on issuer changes. Unknown organizations can be represented by an empty list. Keep personal details out of this file.

Up to 5 MB, 5,000 grants, 5,000 links, 50 links per assignee and 50 assignees per grant. Verify each grant PDF at USPTO and check the supplied organization source. Six- to eight-digit utility numbers only. No live ingestion, portfolio rights, assignment history, legal status, valuation or current ownership inference.

Developer checks passed with `node tests/test_grant_review.cjs`, `node tests/test_proxy_review.cjs`, `python3 tests/browser_grant_review.py http://127.0.0.1:9170/` and `python3 tests/browser_proxy_review.py http://127.0.0.1:9170/`. Both Chromium suites used the synthetic SEC fixture at 1280, 1440, 1920, 2560 and 3440 px. [Desktop capture](design/review/grant-review.png). Independent QA remains outstanding.
