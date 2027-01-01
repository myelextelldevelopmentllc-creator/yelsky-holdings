# January 1 · paper and rolling risk review

Isolated proposals only against 00766d38603583bd1a67efdfa0e2fa9e8fe60a05. Existing terminal and Quant owners retain their paths. No portfolio or transaction data is required. No trading, data activation, runtime change or approval is included.

* YEL-RISK-001 and YEL-RISK-015 · paper-balance.patch. An unrestricted absolute allowance of 0.00000001 accepted oversells against zero and allowed small unfunded purchases. Compare quantities, purchase amounts, fees and cash using the decimal spelling of the parsed numbers. Carry 18 additional fractional places beyond the finest share and price product for partial average-cost allocation. Allocate the remaining cost on a full sale. Convert to finite display numbers only at the boundary. Preserve the existing treatment of unmarked positions and the deposit and withdrawal schema.
* YEL-RISK-010, YEL-RISK-012 and YEL-RISK-014 · rolling-scale.patch. A fixed variance threshold treated small, genuinely variable series as flat. Maintain the prior training window in common decimal units, using exact integer sums of squares and cross products. All sample denominators cancel in the two ratios. Only exact zero variance triggers the existing tie or missing-beta rule. Exposure and simulated wealth remain floating point.

These proposals consume numbers after the current parser. They cannot recover excess digits already lost at input or fix existing invalid records. Migration and owner review are still required. There is no new price, benchmark, rights, settlement or device evidence.

In an isolated disposable checkout of the base, copy the audit into scripts and the two patches to a temporary directory. Run the following commands from that checkout with the existing offline Node runtime. The initial audit should fail. Run each later step only after checking the expected initial failures.

```sh
node scripts/audit_paper_precision.cjs
git apply --check "$review_dir/paper-balance.patch" "$review_dir/rolling-scale.patch"
git apply "$review_dir/paper-balance.patch" "$review_dir/rolling-scale.patch"
node scripts/audit_paper_precision.cjs
node tests/test_terminal_math.cjs
node tests/test_rolling_risk.cjs
```

The first local audit passed 2 of 17 controls at the base and 17 of 17 on the two proposals. Both existing suites passed after application. Preserve the independently recorded frozen decisions and rerun acceptance after any integration.
