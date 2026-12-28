# Historical Quant research and replay

The offline pilot simulates hypothetical positions in a reviewed single-currency universe.
It makes no requests, places no orders, and changes no Cloudflare routes, runtime bindings,
database schemas or historical reports. It gives no assurance of future returns.

The research branch starts at `7ef071d67aa97459281080a337f318a3f8e96c2a` on the combined
#322 line. Main at review was `1404e8518814e44c7eace4f42d16ac24e991f2b6`.
The [Dec 26 review](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/blob/60b965689bcca4e7a1c3ba1274da9af578949898/docs/release/DEC26_RUNBOOK.md)
and [#132](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132)
keep provider approval, integration, independent acceptance and release separate.
Worker 03 reservations are 8133700182 and 8133808814. Worker 04 confirmed the return
interface in 8133714633. No registry status changes follow from this pilot.

## Reproduce the experiment

Run in the Cloud checkout with Python 3.11 or later. The simulation uses the standard
library. The parity test also uses Node when available. Keep audit files private.

```sh
python3 -m unittest discover -s tests -p 'test_quant*.py' -v
python3 -m research.quant_scenarios
python3 -m research.quant_scenarios --output audit > quant-audit.json
python3 -m research.quant_scenarios --replay quant-audit.json > quant-summary.json
python3 -m research.quant_scenarios --replay quant-audit.json --output portfolio > quant-portfolio.csv
```

The supplied input is entirely synthetic. Its weekdays, dollar prices, scores, bankruptcy,
replacement issuer and abrupt changes in trend are invented. Dates do not represent
observed market sessions. The deterministic study ID is
`8f5b33b89ff8ebc3e1357944df6347e8e095852bae11f66cbf06a3229ec3c1d8`.
The fixed example uses six active issuers, six warm-up observations, 96 valuation
sessions, $10,000 initial capital, two equal slots, 80% gross target, 10 bp fees
and 5 bp adverse slippage. Every reported candidate uses the same inputs and costs.

| Path | Sessions | Net return | Maximum drawdown | Matched index | Full index |
| --- | ---: | ---: | ---: | ---: | ---: |
| Quality fixture | 96 | −64.33% | 71.61% | −31.66% | −39.24% |
| Reversed quality control | 96 | −24.19% | 39.80% | −32.10% | −39.24% |
| Five-session momentum | 96 | −34.90% | 58.84% | −31.66% | −39.24% |
| Equal-weight blend | 96 | −44.22% | 55.59% | −24.88% | −39.24% |
| Walk-forward account | 63 | −45.51% | 56.97% | −31.27% | −43.96% |
| Final holdout within that account | 30 | +15.51% | 0.00% | +1.18% | +1.48% |

**The positive holdout alone hides a large out-of-sample loss.** Compare within each
row's dates. The full-period candidates include the training period. The holdout inherits
positions and cash, and the last two rows overlap. The smooth synthetic trends can
produce extreme annualized ratios. None is evidence of investment skill.

### Selection and overfitting checks

1. Declare the entire grid, data, session counts, costs and objective before evaluating.
   `scenario()` supplies a complete input example. Replace it with a reviewed dictionary
   of the same shape only where permitted. `run_study(**experiment)` requires a daily
   decision per execution session and identical dates, capital and costs across candidates.
2. Start with 32 training observations. Leave one complete session between the training
   outcome and the first test return. At the next decision choose maximum compounded net
   training return, breaking exact ties by candidate name. Use the chosen policy for up to
   12 test sessions. Expand the training prefix, allowing earlier test observations only
   after they have become historical. Reserve the last 30 observations as one final test.
3. Inspect every trial and every fold. `train_scores`, `test_scores`, `oos_rank`,
   `positive_train_negative_test` and `oos_minus_train_per_session` reveal selection
   reversals and geometric degradation. The test scores describe independently held
   candidates. The selected account starts in cash at the first test open and executes
   its own sequence with actual turnover, including switches. No splice of candidate P&L.
4. Changing the final marks cannot change earlier equity or any chosen signal in the
   regression. This guards against one form of leakage. Multiple testing, correlated
   candidates and hindsight in picking the grid or history still matter. Reusing a viewed
   holdout for tuning consumes it. Obtain a fresh untouched period before inference.

## Historical engine contract

`research.quant_simulation.simulate(history, policy)` accepts JSON-compatible evidence.
See `tests/test_quant_simulation.py` for small independent fixtures. Decimal amounts are
integers or plain decimal strings. Boolean, floating-point and non-finite inputs are
excluded from money and weight fields. Quant decisions reuse the existing [UTC calendar](QUANT_SIGNAL_SCHEDULE_PILOT.md)
and [reviewed universe](QUANT_REVIEWED_UNIVERSE_PILOT.md).

* **Source and clock.** `source` declares `rights` as `synthetic` or
  `reviewed_private_research`, `basis` as `raw`, `currency` as `USD`, a nonempty
  `evidence` reference and `complete_reviewed=true`. Preserve the immutable source ID,
  checksum, source terms and review receipt with that evidence. The caller attests to
  completeness and rights. No code can detect an issuer erased from both input rosters.
  Use a calendar with explicit open and closed UTC days. Timestamps need a zone. The
  shared reviewed parser rejects malformed offsets and precision beyond six fractional
  digits. Exact public, local knowledge and review cutoff equality is inclusive.
* **Universe.** Supply the dated `listings` ledger with stable issuer and listing IDs,
  public, known and review clocks, evidence and distinct revisions. Resolve the latest
  visible revision per listing before testing its half-open validity interval or revocation.
  One primary listing per issuer is supported. Competing versions, identifier reuse,
  cross-listings and roster discrepancies fail. Future IPOs stay outside prior cohorts.
  Recheck at each open. A removed holding needs actual terminal cash or the run stops.
  A replacement ticker never inherits shares or price history.
* **Decision.** Each member of `snapshots` follows the v2 reviewed snapshot contract
  and adds `decision_at` and `execution_at`. Apply the dated classification, fiscal
  period, method, age, review, cohort and minimum coverage rules of the existing scorer.
  `policy` carries its strategy, slots, budget, initial cash, fee and slippage bp, and
  an approval with knowledge and review clocks. For private inputs pin `approval.config_id`
  to the canonical SHA-256 of the policy excluding approval. A boundary tie leaves
  slots vacant. Missing values receive no zero or substitute score. Only the bar-derived
  `momentum` term uses `raw-total-momentum-v1` and `lookback_sessions`. It chains each
  eligible (split × close + cash dividend) / prior close, reinvesting at close. Pre-listing,
  incomplete or late windows yield missing evidence. Review of these supplied daily bars
  is assumed contemporaneous. Delayed or corrected daily bars require separate vintages.
* **Annual portfolio interface.** Alternatively supply a complete replayable
  [target plan](QUANT_PORTFOLIO_PLAN_PILOT.md) as `policy.plan`, matching calendar,
  empty `snapshots`, initial cash and costs. Replay the annual formulas, comparison,
  limits, signed allocations and receipts. Bind issuer weights only after independently
  reconciling the dated listing roster. This mode can have non-rebalancing sessions.
  Full manifests, including later evidence, belong only to the audit record.
* **Execution.** `bars[date][listing_id]` requires `open`, `close`, `split`,
  `dividend`, `borrow_bps`, `open_at`, `available_at` and `evidence`. The open,
  split ratio, cash per prior share and borrow terms must be known at that session's
  open. The close must be available at its close. Use a distinct `benchmark` with
  a bar on every open date. No adjusted/raw mixing. Credit prior holders first, apply
  splits, mark old positions through the gap, then size fractional shares off opening
  equity at the next covered open. An explicit null opening price on a new entry
  records a failed fill. Missing required marks stop the run. No deferred fill.
  An explicit terminal record consists of `settlement` per old share, `available_at`
  at the open and `evidence`. Zero recovery is valid. Never infer it from silence.
* **Cash and costs.** One-way turnover is the sum of absolute changes in shares
  at the raw open divided by pre-cost opening equity. Apply fees and adverse slippage
  separately to that notional. Charge borrow on opening short notional in bp per
  session. Null borrow blocks new shorts and forces a cover of outstanding shorts.
  Zero is an explicit free locate assumption. Unfunded cash and negative equity
  fail. Total loss ends the path. Final holdings are marked at close without a
  fictitious liquidation. Cash earns zero. Taxes, financing, order queues, partial
  fills, capacity, FX and intraday margin dynamics are outside this model.
* **Comparison.** The unscaled passive index starts at the first execution open,
  with distributions reinvested at close. The matched index multiplies the overnight
  return by the previous closing signed exposure, then the intraday return by the
  opening signed exposure. Compound the two legs. Cash earns zero and index costs
  are zero. A neutral spread has zero net index exposure even when gross exposure is
  high. This comparison controls market allocation only. It does not match beta,
  sector, leverage financing or liquidity.
* **Risk.** Drawdown starts at initial capital. Loss depth is positive and an initial
  peak has a null date. Report recovery only when the peak is regained. Keep observed
  returns and drawdown on short or sparse series. Suppress daily estimates below 30
  observations, with a gap above four days or mean spacing above two. Use sample
  volatility and tracking error, 252 sessions, zero hurdle, downside RMS over all
  sessions, Sharpe, Sortino, information ratio, beta, correlation and nearest-rank
  historical loss with fractional 95% and 99% expected shortfall. Singular ratios
  remain null. Short samples provide little tail evidence.

### Worker 04 handoff

Use the audit report's `run_id` and `sessions`. Each row has an ascending UTC `date`,
decimal simple `net_return`, matched `benchmark_return`, full `passive_return`, and
`gross_exposure` and `net_exposure` measured at the open on pre-cost NAV.
`cash` and `equity` are closing USD balances. `fees`, `slippage` and `borrow`
are session USD costs. `turnover` is a fraction. No external flows. Entries include
hypothetical fills, failed listings and settlements. No broker interface exists.

`portfolio_csv` projects only `date,return_pct,benchmark_pct` in percentage points
for #316. Retain the run ID separately. It requires 30–10,000 dates and both
percentage returns above −100 and at most 10,000. A terminal wipeout remains in the
audit and blocks this export. Do not clip or delete a loss to fit the CSV.

## Audit of the Quant research surfaces

The table uses the suffixes of YEL-QUANT IDs. It records observed scope and limitations.
The new simulation implements 005, 006 and 019–025 in the offline pilot. Publication
rounding affects 001, 002, 004, 019–021 and 023 across configured strategies.
These are partial implementation claims only.

| IDs | Existing path and behavior | Historical boundary |
| --- | --- | --- |
| 001, 019–021, 023 | `screening.py`, `workbench.js`, `scan.js`, `terminal.js` and `funnel.js` provide saved percentiles, eligibility, reweighting, filters, checks, exports and analyst review. | Latest listing snapshot and mutable SIC/security joins can leak identity. SIC-2 fallback uses eligible headcount. A small valid factor sample can disappear. Use v2 reviewed peers for history. |
| 002–004 | `strategies.py` has V1 quality, growth and value heuristics. `config/screens.json` quality uses ROIC, FCF consistency, margin stability, leverage and conversion. Growth uses annual and multiyear sales, operating cash, gross margin and FCF. Value uses FCF, earnings and EBITDA yields, leverage and cash. | V1 relies on its caller for annual eligibility and dated prices. A missing cap date can bypass its price-age check. The historical engine never consumes these current scores. |
| 005, 010, 011 | `graphite_plots.js` constituent review uses a prior roster, formation and skip indexes, trailing cash yield and historical market cap, smallest first. | A dated packet cannot establish full membership history. The simulation's contiguous momentum window is separately versioned and has no skip. |
| 006, 007 | `scan.js` credit and downside flags support distress and short research. | Signal direction does not establish borrow. The simulator checks borrow at each open. |
| 008, 009 | Deep value emphasizes dated yields and balance-sheet context. GARP blends growth, price yields and FCF consistency. | The reviewed annual pilot lacks a canonical historical price denominator. Never fill it with a current quote. |
| 012, 013 | Turnaround combines revenue, operating cash, FCF growth and FCF consistency. Event-driven uses eligible SEC catalyst forms from the prior 90 days through the previous day. | Annual gaps and filing revisions require dated inputs. Filing age measures recency only. |
| 014 | `graphite.js` hedge candidates train on prior returns and compare held-out variance. | Check alignment and training length. No independent financing or borrow proof. |
| 015–018 | `scan.js` combines Magic Formula yield and capital ranks and computes eight-variable Beneish. `funnel.js` uses annual Piotroski tests with issuance evidence and a manufacturing Altman variant. | Check compatible operating scope, adjacent years, equity issuance, dated market value and positive ratio bases. Missing inputs remain unknown. |
| 019–022 | The configurable quantitative strategy weights ROIC, FCF consistency, growth, margin stability, leverage, FCF margin and conversion. `quant_reliability.py` uses exact midranks, direction, optional 1/99 clipping and explicit sector/country fallback. | Enforce a reviewed peer minimum per factor. Competition ranks and vacant boundary ties keep listing order from selecting positions. |
| 024, 025 | `savedUniverse` and archived filing views compare surviving reports. Annual factors, reviewed universe v2, annual comparison, signal schedule and target plan already support reviewed replay. | Saved runs do not prove absence of delisted firms. Reconcile the dated roster and listing evidence before simulating. |
| 026, 027 | `uk_screen.js` filters dated Companies House evidence. `desk.js` compares matched short interest and volume for days to cover. | Private-company coverage differs from listed peers. Short interest, short volume, fails and available borrow are distinct. No provider activation or squeeze prediction. |

### Indicator and timeframe checks

* `indicators.py` requires fresh annual data for sales growth consistency, margin change,
  three/five-year CAGR, ROIC, FCF, consistency, margin, debt/EBITDA, P/E, EV/EBITDA and
  EV/sales. Price ratios require a positive cap dated within 30 days. Revisions, insider
  ownership, momentum and volatility in this funnel remain unavailable without their
  own evidence. Qualitative advantage remains an analyst judgement.
* `terminal_math.js` uses observation-based SMA, seeded EMA, ROC, Wilder RSI, MACD
  (12/26 with nine-point signal and histogram), two-population-deviation bands and
  sample log-return volatility. `graphite_plots.js` computes Wilder ATR, 52-week
  extremes, aligned beta, matched return correlation and month-end seasonality.
  Daily studies use eligible history through the displayed end. Weekly and monthly
  bars aggregate OHLCV and can end in a partial period. Never attach an unfinished
  weekly result to an earlier daily bar.
* The dated cursor computes stochastic K/D, ADX, OBV, MFI, ROC and Ichimoku.
  It restarts on long or sparse gaps, projects spans from past values and keeps
  lagging close at its observation date. An observation-count SMA can still span
  a ten-day gap while cursor ROC restarts. These windows cannot be interchanged.
  Intraday trades and quotes use versioned UTC bins, spreads, depth and VWAP.
  Daily execution accepts no resampled or intraday approximations.
* `graphite.js` contains paired historical risk, rolling two-sleeve variance allocation,
  a beta overlay and seeded independent bootstrap. `terminal_math.js` paper ledger
  and its mark/cost conventions remain separate. The annual evidence inspector
  matches period, filing and accession, performs a two-measure threshold comparison
  and exports a JSON rule. Saved issuer reports, analyst notes, forecasts, watches,
  event ideas and evidence downloads do not establish when a signal was knowable.
  Public rate, FX, macro and policy windows require their own release vintages.
* Three controls distinguished main from the combined pin. A missing percentile
  could contribute zero on main, weekly observations could produce annualized
  daily volatility, and a missing last reference date could leave stale beta.
  The combined pin withholds these examples. Preserve #320, #326 and later fixes.

### Publication correction and outstanding evidence

Future runs carry `strategy.score_version = weighted-percentiles-half-up-v1` in the
saved screen configuration, also available via `screen_configs`. Preserve saved
component percentiles, convert positive weights to 15 significant decimal digits
as in `weightedScenario`, normalize by total weight, apply the relative 1e−8
coverage tolerance and round the final exact weighted mean half up to two decimals.
No covered factors means no score. Existing exclusions, omitted facts, immutable
scores and the annual factor version remain intact. A five-issuer fixture reproduces
the 78.455 tie independently of the private archive. 4,096 seeded browser comparisons
exercise partial coverage and custom weights.

The regression suite includes a reviewed annual long/short plan, temporal precision,
late revisions, a future IPO, terminal zero recovery, failed opens, borrow recalls,
insolvency, cash dividends, splits, 40 seeded independent ledger comparisons, sparse
paths, adverse gaps, policy changes, holdout shocks and replay tampering.
Run IDs hash canonical input JSON and the method. Replay recomputes results and
compares the entire record. Hashes are consistency checks. Record the code SHA
alongside the audit. They cannot authenticate the reviewer or prevent omitted data.

Real studies still need Core verification of historical identities, accounting,
actions, delistings, prices, FX and calendars, and independent review of every source
and candidate. B4-056 transport vintages, B5-052 factor-library permissions and
method breaks, B5-058 actual fiscal and review clocks, B5-037 positioning and
B5-045 fails remain data or review dependencies. No commercial data, provider
quota, paid service, live trading, release or redistribution is authorized here.
