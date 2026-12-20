# Futures settlement and roll review

YEL-TERMINAL-062 and YEL-TERMINAL-063. In Identity open [Derivatives](DERIVATIVE_CONTRACTS.md). Use the private contract JSON reader with authorized material only. No vendor, order, ledger or position integration. Keep the underlying, contract series, venue, currency, units and multiplier constant. Directory filters narrow contracts, while the study uses the entire supplied schedule to prevent artificial links.

## Inputs

Add a futures object. Set authorized true only when entitled to private price analysis and identify the permission in rights without secrets. This declaration cannot grant rights. Absent permission withholds the study. Include the unit priced, calendar label, complete flag, schedule version, rule and known UTC timestamp before the first session. Supply a distinct full schedule per version.

Sessions are an ascending sessions array of up to 2,500 trading dates. Each entry contains date (YYYY-MM-DD), hold (contract ID held after settlement), prices (up to 250 records), and cash or null. Use a reviewed full exchange calendar. Keep absent sessions as rows with missing prices. Use complete false when unsure. No automatic calendar verification.

Supply a maximum of 10,000 price records within 2 MiB. Each has id, value, source and known UTC timestamp ending in seconds and Z. Use the underlying ID for cash. Price per unit times multiplier gives value per lot. Supply same-session comparable cash only. The latest eligible record wins per session and instrument. Revisions at the same instant are ambiguous. Never use positioning reports as settlement prices.

## Settlement detail

Use **Selected prices** for the inputs to the calculation at the UTC cutoff. Each session accepts a single cash observation, null when missing, or an array of 1 to 250 cash versions for the same underlying. All count toward the 10,000 record limit. Contract prices and cash revisions must identify the same session, unit and currency as the schedule where supplied.

**Settlement revisions** appears when two or more versions of one observation qualify. It shows every eligible version in that group, including the original, with its timestamp and source. The correction equals that price less the immediately preceding version for the same session, type and instrument. Only the selected version feeds the study. Moving the cutoff back hides subsequent corrections and recalculates the roll, index, basis and adjustments.

**Same-contract changes** uses adjacent sessions on a declared complete calendar. Both sessions must have a settlement for the same contract. The price change equals later less earlier and the per-lot change multiplies this difference by the contract multiplier. The comparison can include a contract that was never held. It does not measure portfolio returns, substitute another month, or bridge missing settlements. Signed and zero prices are eligible.

## Basis changes

For consecutive sessions, compare the prior closing contract with its own settlement at the next close. Subtract the change in same-underlying cash to isolate the basis move before switching. A switch adds the new settlement less the old settlement at that close. The result equals the change in closing basis, in the supplied price units. The switch gap contributes no investment return. Signed and zero prices support absolute differences even where the percentage index is withheld.

Missing cash, missing settlements on either side of the comparison, or an unverified calendar withhold the decomposition. A raw closing basis can still appear when both closing prices exist. Later complete pairs can be compared independently without restarting the return index.

## Method

Compare adjacent expiry settlements in the last supplied eligible session. The slope equals 100 times (far minus near) divided by positive near, annualized by 365 over the expiry-day difference. Cash basis is future minus cash. Neither is an implied financing rate or expected return.

The price return index starts at 100. At each settlement earn the percentage change on the contract held after the prior close. At a switch, separately report new less old settlement and use the new contract from then on. A jump across contracts is excluded from the return. Missing or nonpositive required prices, or incomplete calendar evidence, withhold the chain from the first gap. The index omits collateral interest, costs, margin, delivery and trading feasibility.

## Reproduce

Run `node tests/test_futures_curve.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_futures_curve.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/futures-curve.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
