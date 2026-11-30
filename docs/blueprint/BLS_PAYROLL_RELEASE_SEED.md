# BLS original-publisher payroll release seed

Scope YEL-MACRO-036 and CORE-009/010/012. At audit main 21d8c8fb, PR #124 already implemented BEA original-release facts and #126 reconciled WDI validators. PRs #109 and #126 merged while reviewing; refreshed main 1e7abc46851810366c704d35c19f0e25ecd360c7. No BLS payroll module found on main or named active PRs. This branch is independent of #124 and #125; no shared files, canonical systems, provider policies, runtime, UI or new IDs.

## Documentary evidence and reuse

BLS copyright information https://www.bls.gov/opub/copyright-information.htm states BLS publications are public domain except previously copyrighted photos and illustrations. Only six agency-published numerical facts transcribed; no images, bulk archive, third-party content or API calls. Attribution: U.S. Bureau of Labor Statistics. Archive https://www.bls.gov/bls/news-release/empsit.htm warns that earlier reports may have been revised.

- USDL-24-0148, Feb 2 2024 08:30 EST: https://www.bls.gov/news.release/archives/empsit_02022024.htm, opening and Establishment Survey Data: January +353000 jobs.
- USDL-24-0451, Mar 8 2024 08:30 EST: https://www.bls.gov/news.release/archives/empsit_03082024.htm, opening and monthly revisions: January +229000, February +275000.
- USDL-24-0629, Apr 5 2024 08:30 EDT: https://www.bls.gov/news.release/archives/empsit_04052024.htm, opening and monthly revisions: January +256000, February +270000, March +303000.

Measure is total nonfarm payroll employment month-over-month change, seasonally adjusted, jobs; not persons, unemployment, a payroll level, or growth percent. Embargo timestamps normalized to UTC and used as documented release cutoffs, not independent proof of actual first transmission. Later benchmark and seasonal revisions outside this three-release window are not included. Source record digests identify the transcription, not original document bytes. Review date Nov 29 ET/Nov 30 UTC; conservative known bound Dec 1 UTC is not historical local retrieval.

## Acceptance

Retrospective publisher replay through exact last reviewed release, independent local knowledge cutoff, exact integer revision differences, and fail-closed beyond coverage. No conversion to annual/quarterly synthetic Vintage, no live observation ingestion, no historical backtest or complete coverage claim. Seven offline test methods. Next steps: owner review of source facts, monthly indicator contract and generic evidence bridge after canonical gates, broader rights-cleared dated releases. No new runtime activation, paid services, API credentials, automatic merge or production deployment. Full current-base CI required.
