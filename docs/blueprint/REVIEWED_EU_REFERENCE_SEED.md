# Reviewed European legal-reference seed (offline)

Existing IDs YEL-MACRO-001/002/003/036 and CORE-009/010/012. PR #113 merged at d85d4a925ffab7dd6dbaec9da9f867de3920c816, exact-head CI 46338635990 passed. Open PRs #109, #111 and #114 inspected; no file overlap. No changes to provider endpoints, production ingestion, shared registry or synthetic-only vintage guard.

## Source evidence and rights

Manual review on 29 November 2026 ET / 30 November UTC. This is not a historical ingestion timestamp. The date-only public and review cutoffs use the following UTC day as a conservative availability bound; no invented intraday times. EUR-Lex legal notice https://eur-lex.europa.eu/content/legal-notice/legal-notice.html?locale=en permits reuse of legal documents unless otherwise specified; https://eur-lex.europa.eu/content/help/data-reuse/reuse-contents-eurlex-details.html?locale=en describes free reuse subject to copyright. Source: European Union, EUR-Lex; manually extracted and normalized facts, not official reproductions. No images, logos, complete documents or third-party datasets copied. Internal offline reference only; broader reuse, source registry addition and endpoint approval remain separate.

Three country codes BG, RO, HR from Regulation 1106/2012, OJ L 328, 28 November 2012, Annex: https://eur-lex.europa.eu/eli/reg/2012/1106/oj/eng. Effective 1 Jan 2013, repealed 1 Jan 2021 by 2020/1470: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32020R1470. Edition-specific lookup, not a claim of all amendments or ISO code validity. Codes are trade-statistics codes, not globally interchangeable identifiers. Local economy keys are provisional metadata only.

Three actual EU accession dates: Bulgaria and Romania, 1 Jan 2007, confirmed in OJ L 309, 30 Nov 2007, preamble https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:22007A1130(01); Croatia, 1 Jul 2013, confirmed by OJ L 300, 9 Nov 2013 p.5 https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=uriserv:OJ.L_.2013.300.01.0005.01.ENG. Cross-check https://www.consilium.europa.eu/topics/eu-enlargement/. Membership lookup conservatively covers accession through publication of the confirmation, inclusive; outside is unknown, not nonmember. This is not a complete membership history or present status. No euro-area/Schengen inference.

## Integration and follow-up

Read-only reference adapter accepts the existing versioned Indicator and returns an evidence-bearing Alias record for the annual/quarterly period end, exact namespace and edition. No real economic observations or scoring; do not convert reviewed reference evidence into synthetic observation rights. Six tests cover bounds, namespaces, public/local cutoff, accession, period integration and refusal of real observation activation.

Next: audit UN M49 historical changes and reuse policy; separately review exact ISO redistribution, Eurostat edition/amendment coverage, full EU accession/withdrawal records and other blocs. For WDI, ALFRED and BEA, require dataset-level rights, free quotas, actual dated release and retrieval metadata and raw-content evidence before imports. Current source registry lists Eurostat but not this legal source as a dedicated access row; this offline citation is not approval of a provider or an endpoint. Stage 1/2 and production gates unchanged.
