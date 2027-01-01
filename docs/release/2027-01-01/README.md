# January 1 · custodian review

These are isolated proposals against `00766d38603583bd1a67efdfa0e2fa9e8fe60a05`. None is integrated, approved for release or deployed. Management checked that applying the patches together to a temporary index reproduces the independently tested bytes of all three files. The proposal holder does not edit the reserved source files. Production rights, operation limits and storage settings stay unchanged.

| Custodian | Scope | Offline evidence |
|---|---|---|
| Worker 02 | YEL-TERMINAL-018 through 025 and YEL-DEALS-001 · annual-summary.patch | On the December 31 SEC archive, unchanged inputs loaded for 4,460 issuers. The baseline admitted 18 altered values. The final proposal withheld all 18, passed 90 other controls and 252 amendment controls. It preserves sibling evidence and a clean retry. |
| Worker 04 | YEL-RISK-006 · bootstrap-precision.patch | Seed 77 counted 1,020 break-even paths as losses. The exact reference has 478 losses in 2,000 paths. Failures fell from 8 to 0 in 28 cases. An independent check compared 244,000 paths across 122 additional cases, including true small losses. |
| Worker 09 | YEL-CORE-020 and YEL-UI-028 · local-symbols.patch | The December 31 local preview rejected 449 of 5,807 listings. The proposal matched 5,807 on December 31 and 5,804 on December 26. Independent checks covered 5,816 symbol gates and 13 order, consent, mixed input and stale-response cases. BRK-B stays local. No alias to BRK.B is inferred. |

The earlier annual proposal incorrectly hid a legitimate 10-K/A. Its combined regression run passed 138 of 139 checks. The final proposal retains the separately dated, same-value amendment and passed all 139 checks in the same 48 JS files. Unbound earlier periods still need independent original filings. The bootstrap corrects the sign at the break-even boundary without replacing the random sequence. It does not establish the quality of the model or of private inputs. The local preview cannot confer provider permission.

## Reproduction for custodians

Use an isolated checkout of the exact base and the existing offline test environment. Copy the three patches and audit scripts into temporary paths. Each audit resolves the application under its parent directory, so put the audit scripts under the checkout's scripts directory. Run them once before applying any patch and once after applying the matching proposal only in the disposable review copy. Compare each output with the baseline. A nonzero exit on the untouched base is expected evidence of the regression. Never copy source data into Git or a public artifact.

| File | Source commit |
|---|---|
| scripts/audit_annual_amounts.cjs | 64251b29c9a5add2d8ddc1dcb23df20f44e91ff3 |
| scripts/audit_bootstrap_precision.cjs and tests/test_bootstrap_precision_oracle.cjs | f35d188a9ded6569152667c978decc861e4fa87e |
| scripts/audit_local_symbols.cjs | This review branch |

```sh
git apply --check "$review_dir"/*.patch
node tests/test_bootstrap_precision_oracle.cjs
node scripts/audit_bootstrap_precision.cjs
node scripts/audit_annual_amounts.cjs "$archived_sec_site"
node scripts/audit_local_symbols.cjs "$archived_sec_site"
node --test --test-concurrency=1 tests/test_legacy_packet_pairing.cjs tests/test_financial_packet_identity.cjs tests/test_model_history_ownership.cjs tests/test_filing_date_conflicts.cjs tests/test_portfolio_risk.cjs tests/test_rolling_risk.cjs tests/test_fed_risk_history.cjs tests/test_bulk_match.cjs tests/test_identifier_desk.cjs tests/test_desk_navigation.cjs
```

No upstream fetch is required. The SEC comparison uses retained snapshot `0e7ca77d0a48fdbe0ce7828f77011b116632c1de150076119aa0b0bf0b57ae16` from main `1404e8518814e44c7eace4f42d16ac24e991f2b6`. It is historical. The proposed code must be integrated by its owners and independently rechecked on a single new revision before any acceptance can be counted.
