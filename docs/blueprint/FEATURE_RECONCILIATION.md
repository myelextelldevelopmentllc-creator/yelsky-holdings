# YELSKY desktop implementation inventory

[Filter all 528 features](FEATURE_RECONCILIATION.csv) · [Registry](FEATURE_REGISTRY.csv) · [Source checks](FEATURE_SOURCE_COVERAGE.csv) · [Coordination](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132)

## What changed

This is a developer inventory at main `07119672daf2c5ab6790446a2f717b5438494ffd` plus the eleven open heads below. It leaves the original registry and sprint evidence unchanged. The 447 pending entries on main become 444 at #238 because YEL-QUANT-023, YEL-QUANT-026 and YEL-MACRO-061 gain partial evidence there. The other 84 consist of 78 partial entries, five fixture checks and one offline ledger check. None of these categories confers independent acceptance, release authority or data rights.

Across **all 528**, 31 have an implemented workflow, 132 a partial implementation, 28 offline code, 32 an open implementation as primary evidence and 305 no identified feature implementation. The table below partitions just the **444**. It counts IDs once even when multiple PRs touch one ID. The 35 P0s consist of 18 partial, four offline and 13 open implementations. All still require work or verification.

| Module | Registry | Pending at #238 | Implemented | Partial | Offline | Open PR | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|
| CORE | 22 | 10 | 0 | 1 | 3 | 4 | 2 |
| MACRO | 74 | 57 | 0 | 2 | 2 | 3 | 50 |
| BRAIN | 30 | 30 | 0 | 10 | 6 | 0 | 14 |
| QUANT | 27 | 25 | 7 | 4 | 3 | 3 | 8 |
| EXPOSURE | 35 | 35 | 1 | 6 | 3 | 1 | 24 |
| ATLAS | 82 | 70 | 0 | 2 | 1 | 0 | 67 |
| RISK | 25 | 15 | 1 | 2 | 3 | 0 | 9 |
| DEALS | 37 | 36 | 2 | 5 | 1 | 7 | 21 |
| INTEL | 50 | 48 | 0 | 4 | 0 | 0 | 44 |
| EQUITY | 42 | 41 | 0 | 2 | 3 | 3 | 33 |
| TERMINAL | 65 | 58 | 9 | 16 | 2 | 8 | 23 |
| UI | 31 | 12 | 1 | 7 | 0 | 1 | 3 |
| DIGITAL | 8 | 7 | 0 | 0 | 0 | 0 | 7 |
| All | 528 | 444 | 21 | 61 | 27 | 30 | 305 |

## Head and test key

Each link identifies the CI run on the listed commit. The CSV maps individual IDs to paths and test files. CI and local developer results leave independent review open.

| PR | Head | CI run | IDs touched or supported |
|---|---|---|---|
| [#238](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/238) | `4139233a6deb523f7b9f7b1e6c2716ce6c04b0b7` | [50466518255](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50466518255) | YEL-QUANT-023, YEL-MACRO-061, YEL-QUANT-026 |
| [#239](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/239) | `2eb203c49053fffba669674fe73c8508ced3af11` | [50466827295](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50466827295) | YEL-CORE-001, YEL-CORE-003, YEL-CORE-004, YEL-CORE-005, YEL-CORE-008, YEL-CORE-013 |
| [#240](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/240) | `56fd5b08afb4e160898758c2be1dfe2df865f3d0` | [50468669596](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50468669596) | YEL-CORE-003, YEL-CORE-004, YEL-CORE-008 |
| [#241](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/241) | `630c0ab2daa68e491b9d5bf2577345d1d7194446` | [50468831668](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50468831668) | YEL-TERMINAL-041, YEL-TERMINAL-042, YEL-TERMINAL-046, YEL-TERMINAL-047 |
| [#242](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/242) | `4427772354ca957872f795beba552ada1ae25660` | [50468936802](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50468936802) | YEL-DEALS-019, YEL-DEALS-020, YEL-DEALS-021 |
| [#243](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/243) | `0375bfe1118aef6915bb069ca746e8215747c380` | [50469220771](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50469220771) | YEL-CORE-020 |
| [#244](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/244) | `13c2e110b020557b206d7654ca9a451f6eaf28bf` | [50469356748](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50469356748) | YEL-UI-030, YEL-DEALS-031, YEL-DEALS-032 |
| [#245](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/245) | `5aa88d14115fdfd855f6586c8479dbca1702e2db` | [50469512339](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50469512339) | YEL-EQUITY-008, YEL-EQUITY-040, YEL-QUANT-027, YEL-EQUITY-041, YEL-DEALS-035 |
| [#246](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/246) | `e90909e33d4e89d99c0f39e8adada0a476c8a6c4` | [50470064194](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50470064194) | YEL-CORE-015 |
| [#247](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/247) | `08edca22c6a2d05fe06f4f55b76c250428446717` | [50470545804](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50470545804) | YEL-MACRO-043, YEL-MACRO-044, YEL-EXPOSURE-032, YEL-MACRO-065 |
| [#248](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/248) | `66b7e1d7a4486173a1ababb22f74b8595b794e1d` | [50470423548](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50470423548) | YEL-TERMINAL-024, YEL-TERMINAL-025, YEL-TERMINAL-030, YEL-TERMINAL-031, YEL-QUANT-016, YEL-QUANT-017, YEL-DEALS-023 |

## Reading and updating the ledger

- Main and Checkpoint record the two sprint snapshots. CheckpointEvidence preserves the earlier notes. Implementation records the strongest relevant code found in the named scope. Implemented means the main branch has a usable workflow for the named calculation or action, still awaiting independent verification. Partial means material behavior or coverage is missing. Offline means no integrated user workflow was established. Open PR means a pending branch supplies the primary new workflow or substantial extension. Read Scope for remaining limitations, including manual inputs. Changes to existing implementations also appear in OpenPRs.
- Missing means a search of the application, associated models, source adapters and tests found no substantive feature workflow. A named disabled template, provider credential, sample response, source registration or related function was insufficient. Blank Code, History and Tests mean no implementation evidence was identified. Confirm this against later work before coding. These are manual judgments, subject to QA. Tests are related paths, sometimes shared infrastructure checks. A path does not establish complete behavioral coverage for an ID. History lists relevant PRs or a commit when there was no identified PR. Specific numeric run results below apply to the indicated suites only.
- Route points to the existing workstream. Workstream and Dependencies retain source planning context. Gate and Action identify a review or service dependency for the relevant integration. They do not prohibit unrelated work, local calculations or tests. Standard leaves all normal independent QA and owner gates in force. Candidates and Requirement repeat planning context from the source map where available. Candidates have no implied entitlement. Check the original map by ID for detailed restrictions.
- For the 305 missing rows, 88 have standard gates, 188 need provider review, 17 need security review, six need service access checks, four need visual review and two explicitly defer source access (YEL-INTEL-043 and YEL-ATLAS-075). Start with unreserved Standard entries, and continue safe offline work on the other rows. Check #132, actual open diffs, the latest main and the scheduled continuation before claiming any paths. File a new dated reconciliation when evidence changes, preserving this snapshot.
- Keep data diagnostics separate. Confirm EIA gateway and WTO service recovery, authorized quote and news feeds, regional transport limits, and private D1 provisioning independently. Keep hosted inference, redistribution and owner-only services behind their existing controls. Atlas and Exposure final designs still require owner review.

## Reproduction and results

All implementation branches above were compared with the pinned base and applied as disjoint diffs to an isolated clean worktree. This was a local integration test. No merge commit or deployment was created. The initial trade UI caused an ambiguous Macro selector in the old portfolio/Atlas browser flow. At #247 head `08edca2`, explicit buttons restore the original single Macro opener. The corrected combined checkout passed all of the following.

| Command or group | Result |
|---|---|
| `python3 -m research.registry_validation` | Valid, 528 features, 528 coverage entries, 224 sources |
| `python3 -m unittest discover -s tests -v` | 769 passed in 51.384 seconds |
| `python3 scripts/check_javascript.py` | 32 JavaScript and Worker test files passed |
| `python3 -m unittest discover -s scripts/audits` before adding this ledger | 15 passed in 0.091 seconds |
| `python3 -m unittest discover -s scripts/audits -p test_feature_reconciliation.py -v` | 4 passed, including exact cohort counts, IDs, evidence references and deferrals |
| Local browser fixture below | 14 scripts passed, including all nine new workflows at 1280, 1440, 1920, 2560 and 3440 |

Generate the synthetic fixture with `python3 tests/browser_financials.py --fixture data/issuer-fixture` and serve it with `python3 -m http.server 9142 --bind 127.0.0.1 --directory data/issuer-fixture`. From the combined checkout, run the following against loopback.

```bash
set -e
for suite in listing_reader price_window bond_math bulk_match disclosure_pairs market_activity sec_contract trade_edges annual_diagnostics uk_screen financials connected sources world
do
  PYTHONPATH=. python3 "tests/browser_${suite}.py" http://127.0.0.1:9142/
done
```

Eight rendered desktop examples are under the matching PR's `docs/design/review/<branch-suffix>.png`. These are synthetic fixtures. The browser API has no visual surface. Integration checks also used the existing [SEC-only stage](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/runs/50466089378) offline, counting 5,818 rows, 4,471 distinct CIKs, 3,094 eligible annual revenue results, 4,092 issuers with history and 379 without. Of the histories, 3,240 supported a current ratio, 2,341 a DuPont result and 514 an operating-income/interest ratio. Missing data stayed unavailable. These counts do not validate the individual financial statements or any live provider.

No new PR is independently accepted, merged or authorized for deployment by this report.
