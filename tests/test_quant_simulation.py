"""Hand-priced exceptions and an end-to-end reviewed annual plan."""
from copy import deepcopy
import unittest

from test_quant_stage2_oracle import fixture as cohort, evidence, obs
from test_quant_signal_schedule import fixture as timing
from test_quant_portfolio_plan import fixture as annual, prepare, plan
from research import quant_simulation as engine


def bar(day, opening=100, closing=100, **changes):
    return dict(open=opening, close=closing, split=1, dividend=0, borrow_bps=None,
                open_at=day + "T13:30:00Z", available_at=day + "T20:00:00Z", evidence="synthetic:" + day) | changes


FRI, MON, TUE = "2020-06-05", "2020-06-08", "2020-06-09"


def sample():
    calendar, _, _ = timing()
    snapshot, strategy = cohort([1, 2, 3, 4, 5, 6])
    snapshot.update(as_of=FRI, as_of_public=FRI+"T20:00:00Z", as_of_known=FRI+"T20:00:00Z",
                    decision_at=FRI+"T20:00:00Z", execution_at=MON+"T13:30:00Z")
    listings = [evidence(issuer_id=i, listing_id="L"+i, valid_from="2010-01-01", valid_to=None,
                         revision="r1") for i in snapshot["member_ids"]]
    bars = {day: {k: bar(day) for k in ["index"] + [l["listing_id"] for l in listings]}
            for day in (FRI, MON, TUE)}
    history = dict(calendar=calendar, listings=listings, bars=bars, benchmark="index",
                   snapshots=[snapshot], source=dict(rights="synthetic", currency="USD",
                   basis="raw", evidence="scenario-1", complete_reviewed=True))
    policy = dict(strategy=strategy, budget="0.5", slots=1, fee_bps=0, slippage_bps=0,
                  initial_cash=1000, approval=evidence())
    return history, policy


class HistoricalSimulation(unittest.TestCase):
    def test_weekend_gap_is_not_earned_and_exit_gap_is_not_escaped(self):
        history, policy = sample()
        bars = history["bars"]
        bars[MON]["L5"] = bar(MON, 200, 220)
        bars[TUE]["L5"] = bar(TUE, 110, 90)
        bars[MON]["index"] = bar(MON, 150, 165)
        bars[TUE]["index"] = bar(TUE, 132, 99)
        nxt = deepcopy(history["snapshots"][0])
        nxt.update(as_of=MON, as_of_public=MON+"T20:00:00Z", as_of_known=MON+"T20:00:00Z",
                   decision_at=MON+"T20:00:00Z", execution_at=TUE+"T13:30:00Z")
        for row in nxt["issuers"]:
            row["factors"]["quality"] = [obs(1)]  # boundary tie, exit
        history["snapshots"].append(nxt)
        run = engine.simulate(history, policy)
        monday, tuesday = run["sessions"]
        self.assertEqual(monday["date"], MON)
        self.assertEqual(monday["equity"], 1050)  # 2.5 shares, cash 500
        self.assertEqual(monday["net_return"], .05)
        self.assertEqual(monday["benchmark_return"], .05)
        self.assertEqual(monday["passive_return"], .10)
        self.assertEqual(tuesday["equity"], 775)
        self.assertEqual(tuesday["net_exposure"], 0)
        self.assertAlmostEqual(tuesday["benchmark_return"], -110 / 1050)
        self.assertAlmostEqual(tuesday["passive_return"], -.40)
        self.assertAlmostEqual(run["risk"]["max_drawdown"], 275 / 1050)
        self.assertEqual(run["decisions"][1]["boundary_ties"], list("012345"))

    def test_costs_slippage_drift_and_cash_reconcile(self):
        history, policy = sample()
        policy.update(fee_bps=100, slippage_bps=200)
        history["bars"][MON]["L5"] = bar(MON, 100, 80)
        history["bars"][TUE]["L5"] = bar(TUE, 80, 70)
        first, last = engine.simulate(history, policy)["sessions"]
        self.assertEqual(first["fees"], 5)
        self.assertEqual(first["slippage"], 10)
        self.assertEqual(first["turnover"], .5)
        self.assertEqual(first["cash"], 485)
        self.assertEqual(first["equity"], 885)
        self.assertEqual(last["equity"], 835)
        self.assertEqual(last["fees"], 0)
        self.assertEqual(last["turnover"], 0)
        self.assertEqual(first["fills"][0]["fill_price"], 102)

    def test_dividend_is_for_prior_holders_split_then_explicit_total_loss(self):
        history, policy = sample()
        history["bars"][MON]["L5"] = bar(MON, dividend=30)
        history["bars"][TUE]["L5"] = bar(TUE, 49, 50, split=2, dividend=2)
        first, last = engine.simulate(history, policy)["sessions"]
        self.assertEqual(first["equity"], 1000)
        self.assertEqual(last["cash"], 510)  # $2 per original share
        self.assertEqual(last["equity"], 1010)
        history["bars"][TUE]["L5"] = dict(settlement=0, evidence="insolvency",
                                             available_at=TUE+"T13:30:00Z")
        run = engine.simulate(history, policy)
        self.assertEqual(run["sessions"][-1]["equity"], 500)
        self.assertEqual(run["sessions"][-1]["gross_exposure"], 0)
        self.assertEqual(run["risk"]["max_drawdown"], .5)
        policy["budget"] = 1
        self.assertEqual(engine.simulate(history, policy)["risk"]["max_drawdown"], 1)

    def test_late_revision_and_future_ipo_cannot_change_earlier_targets(self):
        history, policy = sample()
        run = engine.simulate(history, policy)
        day = history["snapshots"][0]
        late = TUE+"T21:00:00Z"
        day["issuers"][0]["factors"]["quality"].append(
            obs(100, "future", public_at=late, known_at=late, reviewed_at=late))
        history["listings"].append(evidence(issuer_id="6", listing_id="new", valid_from=MON,
                                            valid_to=None, revision="ipo"))
        history["listings"].append(dict(history["listings"][5], revision="amended",
            valid_to=FRI, public_at=late, known_at=late, reviewed_at=late))
        revised = engine.simulate(history, policy)
        self.assertEqual(run["decisions"], revised["decisions"])
        self.assertEqual(run["sessions"], revised["sessions"])
        self.assertNotEqual(run["run_id"], revised["run_id"])
        day["member_ids"].pop()
        day["issuers"].pop()
        with self.assertRaisesRegex(ValueError, "roster"):
            engine.simulate(history, policy)

    def test_ambiguous_or_duplicate_listing_is_not_a_second_vote(self):
        history, policy = sample()
        history["listings"].append(dict(history["listings"][0], listing_id="another"))
        with self.assertRaisesRegex(ValueError, "listing"):
            engine.simulate(history, policy)

    def test_explicit_failed_entry_stays_cash_but_missing_evidence_aborts(self):
        history, policy = sample()
        history["bars"][MON]["L5"]["open"] = None
        run = engine.simulate(history, policy)
        self.assertEqual(run["sessions"][0]["failed"], {"L5": "no_open"})
        self.assertEqual(run["sessions"][1]["equity"], 1000)
        self.assertEqual(run["sessions"][1]["gross_exposure"], 0)
        self.assertEqual(run["risk"]["benchmark_total_return"], 0)
        for day, name in ((MON, "L5"), (TUE, "L5"), (TUE, "index")):
            history, policy = sample()
            del history["bars"][day][name]
            with self.subTest(day=day, name=name), self.assertRaises(ValueError):
                engine.simulate(history, policy)

    def test_short_borrow_is_explicit_and_paid_and_a_recall_closes(self):
        history, policy = sample()
        policy["strategy"]["side"] = "short"
        result = engine.simulate(history, policy)
        self.assertEqual(result["sessions"][0]["failed"], {"L5": "no_borrow"})
        history["bars"][MON]["L5"] = bar(MON, 100, 80, borrow_bps=20)
        history["bars"][TUE]["L5"] = bar(TUE, 110, 50)
        first, last = engine.simulate(history, policy)["sessions"]
        self.assertEqual(first["borrow"], 1)
        self.assertEqual(first["equity"], 1099)
        self.assertEqual(last["equity"], 949)
        self.assertEqual(last["gross_exposure"], 0)

    def test_replay_canonical_output_parameters_and_provenance(self):
        history, policy = sample()
        run = engine.simulate(history, policy)
        policy["fee_bps"] = 1
        self.assertNotEqual(engine.simulate(history, policy)["run_id"], run["run_id"])
        history["source"]["evidence"] = "different"
        self.assertEqual(engine.replay_simulation(run), run)
        run["sessions"][0]["fees"] = False
        with self.assertRaises(ValueError):
            engine.replay_simulation(run)

    def test_rejects_wrong_basis_rights_clocks_or_invalid_policy(self):
        for key, value in (("currency", "EUR"), ("rights", "unverified"),
                           ("basis", "adjusted"), ("complete_reviewed", False)):
            history, policy = sample()
            history["source"][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                engine.simulate(history, policy)
        for stamp in (MON+"T19:59:59Z", MON+"T20:00:00.0000001Z", MON+"T21:00:00+00:60"):
            history, policy = sample()
            history["bars"][MON]["L5"]["available_at"] = stamp
            with self.assertRaises(ValueError):
                engine.simulate(history, policy)
        for key, value in (("fee_bps", True), ("slippage_bps", -1), ("budget", "1.01"),
                           ("slots", 0), ("initial_cash", 0)):
            history, policy = sample()
            policy[key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                engine.simulate(history, policy)

    def test_annual_plan_is_replayed_and_issuer_ids_bound_to_listings(self):
        history, _ = sample()
        calendar, approval, decisions = prepare(*annual())
        targets = plan(calendar, approval, decisions)
        history.update(calendar=calendar, snapshots=[])
        for i, row in enumerate(history["listings"], 1):
            row.update(listing_id="L"+str(i), issuer_id=str(i))
        history["listings"].append(dict(history["listings"][0], listing_id="L7", issuer_id="7"))
        for day, bars in history["bars"].items():
            del bars["L0"]
            bars.update(L6=bar(day), L7=bar(day))
            for name in ("L1", "L2"):
                bars[name]["borrow_bps"] = 0
        history["bars"][MON]["L7"]["close"] = 150
        policy = dict(plan=targets, initial_cash=1000, fee_bps=0, slippage_bps=0)
        row = engine.simulate(history, policy)["sessions"][0]
        self.assertEqual(row["equity"], 1100)
        self.assertEqual(row["net_exposure"], 0)
        self.assertEqual(row["gross_exposure"], .8)
        targets["targets"][0]["issuer_target_weights"]["7"] = "1"
        with self.assertRaises(ValueError):
            engine.simulate(history, policy)

    def test_momentum_uses_complete_prior_sessions_and_adjusts_actions(self):
        history, policy = sample()
        snap = history["snapshots"][0]
        snap.update(as_of=MON, as_of_known=MON+"T20:00:00Z", as_of_public=MON+"T20:00:00Z",
                    decision_at=MON+"T20:00:00Z", execution_at=TUE+"T13:30:00Z")
        policy["strategy"]["factors"] = {"momentum": dict(
            weight=1, direction="higher", max_age_days=1, method="raw-total-momentum-v1",
            lookback_sessions=1)}
        history["bars"][MON]["L0"].update(split=2, open=50, close=54, dividend=3)
        history["bars"][MON]["L1"]["close"] = 110
        history["bars"][TUE]["L1"]["close"] = 500
        row = engine.simulate(history, policy)["decisions"][0]
        self.assertEqual(row["weights"], {"L0": "1/2"})  # 111 vs 110
        self.assertEqual(row["scores"]["0"]["components"]["momentum"]["value"], "11/100")
        snap.update(as_of_known=MON+"T19:59:59Z")
        self.assertFalse(engine.simulate(history, policy)["decisions"][0]["weights"])

    def test_adverse_sale_slippage_and_explicit_expenses(self):
        history, policy = sample()
        policy.update(slippage_bps=10, fee_bps=5)
        policy["strategy"]["side"] = "short"
        history["bars"][MON]["L5"]["borrow_bps"] = 0
        first, second = engine.simulate(history, policy)["sessions"]
        self.assertEqual(first["fills"][0]["fill_price"], 99.9)
        self.assertEqual(second["fills"][0]["fill_price"], 100.1)
        self.assertEqual(second["equity"], 998.5)

    def test_no_inactive_fills_or_disappearing_positions(self):
        history, policy = sample()
        history["listings"][5]["valid_to"] = MON
        first = engine.simulate(history, policy)["sessions"][0]
        self.assertEqual(first["failed"], {"L5": "inactive_listing"})
        self.assertFalse(first["fills"])
        history["listings"][5]["valid_to"] = TUE
        with self.assertRaisesRegex(ValueError, "settlement"):
            engine.simulate(history, policy)

    def test_open_or_borrow_evidence_cannot_come_from_the_close(self):
        history, policy = sample()
        history["bars"][MON]["L5"]["open_at"] = MON+"T20:00:00Z"
        with self.assertRaises(ValueError):
            engine.simulate(history, policy)

    def test_nonfinite_outputs_or_unfunded_cash_require_explicit_failure(self):
        for params in (dict(initial_cash="1"+"0"*450), dict(budget=1, fee_bps=100, slippage_bps=200)):
            history, policy = sample()
            policy.update(params)
            with self.subTest(params=params), self.assertRaises(ValueError):
                engine.simulate(history, policy)

    def test_reviewed_history_must_pin_approved_policy(self):
        history, policy = sample()
        history["source"]["rights"] = "reviewed_private_research"
        with self.assertRaises(ValueError):
            engine.simulate(history, policy)

    def test_short_or_benchmark_cannot_recover_from_an_insolvent_open(self):
        for name in ("L5", "index"):
            history, policy = sample()
            policy["strategy"]["side"] = "short"
            policy["budget"] = 1
            history["bars"][MON]["L5"]["borrow_bps"] = 0
            history["bars"][TUE]["L5"]["borrow_bps"] = 0
            history["bars"][TUE][name].update(open=200 if name == "L5" else 250,
                                                close=75 if name == "L5" else 750)
            with self.subTest(name=name), self.assertRaises(ValueError):
                engine.simulate(history, policy)

    def test_equivalent_open_across_midnight_belongs_to_utc_session(self):
        history, policy = sample()
        history["snapshots"][0]["execution_at"] = "2020-06-09T02:30:00+13:00"
        self.assertEqual(engine.simulate(history, policy)["sessions"][0]["date"], MON)

    def test_pre_listing_prices_cannot_seed_momentum(self):
        history, policy = sample()
        snapshot = history["snapshots"][0]
        snapshot.update(as_of=MON, as_of_known=MON+"T20:00:00Z", as_of_public=MON+"T20:00:00Z",
                        decision_at=MON+"T20:00:00Z", execution_at=TUE+"T13:30:00Z")
        policy["strategy"]["factors"] = {"momentum": dict(
            weight=1, direction="higher", max_age_days=1, method="raw-total-momentum-v1",
            lookback_sessions=1)}
        history["listings"][0]["valid_from"] = MON
        history["bars"][FRI]["L0"]["close"] = 1
        history["bars"][MON]["L1"]["close"] = 110
        decision = engine.simulate(history, policy)["decisions"][0]
        self.assertEqual(decision["weights"], {"L1": "1/2"})
        self.assertIsNone(decision["scores"]["0"]["score"])

    def test_matched_and_unscaled_index_respect_split_and_dividend_basis(self):
        history, policy = sample()
        history["bars"][TUE]["index"] = bar(TUE, 45, 50, split=2, dividend=10)
        run = engine.simulate(history, policy)
        self.assertAlmostEqual(run["risk"]["passive_total_return"], .1)
        self.assertAlmostEqual(run["risk"]["benchmark_total_return"], 1/18)

    def test_seeded_bear_gaps_reconcile_to_an_independent_two_session_ledger(self):
        from fractions import Fraction
        from random import Random
        rng = Random(9103)
        for _ in range(40):
            history, policy = sample()
            a, b, c, d = (rng.randint(40, 160) for _ in range(4))
            commission, slip = rng.randrange(30), rng.randrange(80)
            policy.update(fee_bps=commission, slippage_bps=slip)
            history["bars"][MON]["L5"] = bar(MON, a, b)
            history["bars"][TUE]["L5"] = bar(TUE, c, d, split=2, dividend=3)
            shares = Fraction(500, a)
            cash = 500 - Fraction(commission + slip, 20)
            monday = cash + shares * b
            tuesday = cash + shares * (2*d + 3)
            first, last = engine.simulate(history, policy)["sessions"]
            self.assertAlmostEqual(first["equity"], float(monday))
            self.assertAlmostEqual(last["equity"], float(tuesday))
            self.assertAlmostEqual(last["net_return"], float(tuesday/monday-1))
            self.assertAlmostEqual(last["gross_exposure"], float(2*c*shares / (cash + shares*(2*c+3))))
