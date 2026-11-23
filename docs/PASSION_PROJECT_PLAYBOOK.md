# YELSKY HOLDINGS: research and publication playbook

## The finished project

YELSKY should demonstrate a repeatable path from an investable question to a dated, cited decision and a later outcome review. Its public pages should explain the method and show reproducible examples. Private notes, account records, and any real holdings stay private unless the owner deliberately publishes a redacted report.

## One company review

Start with the [fictional sample company review](SAMPLE_RESEARCH_CASE.md), then replace every invented input with cited observations for a real issuer.

1. **Identify.** State the ticker, exact share class, thesis question, horizon, benchmark, and decision cutoff. Use the Scan builder only to choose what deserves research.
2. **Verify.** Open the annual filing, latest 10-Q, debt and share-count disclosures, and relevant primary event releases. Record accession numbers and the date each fact became available. Read the original Brain PDF pages before relying on extracted tables.
3. **Calculate.** Build at least a base and bear case in Financial models. Use explicit FCFF when the cash-flow bridge is supportable; compare a second method such as earnings yield, an appropriate peer range, or a sector-specific model. Reconcile enterprise value, net debt, diluted shares, and per-share value. Label estimated market caps and missing inputs.
4. **Challenge.** Write the strongest opposing explanation, a bear case, financing and liquidity risks, what is already priced in, and the evidence that would change the view. Review dated news against primary filings; a headline is a lead, not proof.
5. **Classify.** Save the Brain's evidence state and calculations, then choose long candidate, short candidate, watchlist, no trade, or insufficient evidence. A classification is a research judgment. A real order remains a separate human action.
6. **Monitor.** Save the original thesis, assumptions, source IDs, close date, review date, and invalidation triggers before the result is known. Recheck against later filings and prices without rewriting the original record.

## Real investments and decision records

Before a real investment, write a dated decision memo with the company and security, decision date and time, observed price/source, thesis, counter thesis, valuation cases, maximum loss scenario, catalyst and review dates, portfolio exposure, and reason for the chosen size. After a broker confirms a fill, record the actual quantity, execution price, fees, and account-level cash flows in a **separate private journal**. Reconcile dividends, splits, taxes, currency, and transfers from broker statements. The current YELSKY paper ledger simulates transactions and cannot serve as a verified real-account performance record.

Use the [investment decision template](INVESTMENT_DECISION_TEMPLATE.md) for the original private record and later review.

For public writing, publish the reasoning and a clearly dated outcome, not account numbers, credentials, exact position size, or unlicensed research text. Disclose whether the author held the security at publication and any material change in that status. Keep a dated change log; do not silently edit an old prediction. Record no-trade and failed ideas as carefully as winners.

## What to publish

Start with four recurring formats:

| Format | Contents | Cadence |
| --- | --- | --- |
| Method note | Universe, source rules, equations, missing-data gates, known limits | Whenever method changes |
| Company research note | Thesis, valuation cases, primary citations, counter thesis, decision and review date | Before a decision |
| Outcome review | Original forecast versus observed result, benchmark, costs, mistakes and changed evidence | At each promised review date |
| Monthly research log | Ideas researched, no-trade decisions, coverage and data failures, workflow changes | Monthly |

The most convincing portfolio sample is a small set of complete company cases with both successful and unsuccessful outcomes, plus a reproducible method note. A polished article alone does not show whether the process learned. A dashboard screenshot alone does not show whether the inputs were sound.

Publish the public-facing site and method notes on a stable project page, with versioned source code and issue/decision history on GitHub. Publish longer company notes on the project site or a writing platform that supports permanent links and visible publication dates. Cross-link each article to the exact method version and a redacted evidence packet. Put a short project summary and two or three representative cases on a personal portfolio page, linking to the live app, repository, and methods. This gives readers one entry point and a path to verify the work.

## Make the Brain more useful

**Current:** A private text index can be searched and cited; the complete private index has 9,411 passages across 153 readable file entries, including the policy files, three supplemental PDFs and six spreadsheets or CSVs. The 52 original PDFs named in the export match their recorded hashes. Published SEC facts, 10-Q extracts, dated price and news feed a rule-based evidence check; Financial models has DCF, sensitivity and sector templates. A valid operating DCF with reviewed net debt and diluted shares can transfer scenario values and model assumptions into the Brain. The Brain calculates margin, downside, entry ceiling, FCF and earnings yields where inputs exist. An AI draft is optional and requires private sign-in and a configured provider. Imported text does not become a trained model. Review its source pages.

**Next engineering gates:** Add retrieval evaluation against a set of questions with known source pages; compare model claims to those pages and to arithmetic checks. Extend model transfer to validated sector and peer methods. Add security-level historical prices, verified corporate actions, filing availability dates, delisted names, and point-in-time estimates before using historical outcomes for model selection or return claims. Evaluate any adaptive rule on later unseen decisions, with costs, missed winners, and failed ideas. The browser journal records decisions and manually entered confirmed buys; broker import, sale/dividend reconciliation, tax handling, and verified performance require a separate accounting project.

## Website simplification

Organize the site around five actions: **Overview**, **Find a company**, **Review a company**, **Track decisions**, and **Inspect evidence**. Each company review should show one clear next step: read filings, inspect news, calculate cases, challenge the thesis, save a dated decision. Keep charts, peer matrix, alerts, settings and advanced model controls available through secondary sections. Preserve existing route links while simplifying the navigation and progressively revealing controls. Audit the resulting flows at desktop and phone widths, including keyboard focus and empty-data states.

## Inputs and people to add

- **Data:** Verify actual feed entitlements, history adjustment rules, corporate actions, estimate timestamps, and publication rights. Expand SEC interim extraction and share/debt reconciliation before making valuation claims.
- **Research:** Work through a small diversified set of businesses and one sector-specific case; record evidence gaps as findings. Keep the current listing universe separate from historical cohorts.
- **Feedback:** Ask an investing professional or finance professor to challenge one memo's assumptions, an accountant to review an SEC-to-model bridge, and a product designer or accessibility reviewer to walk through the company-review flow. Record what changed because of each review.
- **Portfolio:** Define a benchmark, risk budget, concentration limits, cash-flow treatment, and how real fills will be verified. This is needed before publishing performance.

## Private storage in plain language

The browser holds watchlists, saved scans, notes, Brain decisions, investment journal records, model drafts, and the paper ledger. Account storage is an optional manual copy of eligible browser records to owner-scoped server records. **Upload browser research** copies them to the account; **Download private research** replaces matching local records and then requires a reload. Server revisions guard against overwriting an unseen change and retain bounded history. The imported Brain corpus stays in browser-local library storage; it is not copied to the account. Chart imports and certain terminal settings are also browser local. Neither private storage nor the paper ledger connects to a broker or places an investment.

## Release checklist

- [x] Existing source search, citations, evidence gates, model workspace, and dated notes
- [x] Browser persistence for the imported index and additional Brain calculations
- [x] Operating DCF scenarios transferred into the Brain with model provenance
- [x] Main workflow navigation simplified, advanced tools kept reachable, desktop and phone browser checks
- [ ] Verified historical data and reproducible outcome evaluation
- [x] Separate browser journal for original decisions and manually entered confirmed buys
- [ ] Broker reconciliation, verified performance, and optional redacted public results
- [x] Public project overview, method playbook, and fictional sample case
- [ ] Real company notes and later outcome reviews after decisions and observations exist
