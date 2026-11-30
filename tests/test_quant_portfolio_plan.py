"""Synthetic research-to-target acceptance, no execution or realized P&L."""
from copy import deepcopy
import unittest

from research.quant_portfolio_plan import allocation_config_id, plan_targets, replay_targets
from test_quant_annual_comparison import fixture as comparison_fixture, execute
from test_quant_research_run import pin, FACTOR


def fixture():
    roster, inputs, left, right = comparison_fixture()
    # Move all decision cutoffs to a Friday, preserving original review times.
    roster.update(as_of="2020-06-05", as_of_public="2020-06-05T19:59:00Z",
                  as_of_known="2020-06-05T20:00:00Z")
    for issuer, item in inputs.items():
        item["bundle"].update(as_of=roster["as_of"], as_of_public=roster["as_of_public"],
                              as_of_known=roster["as_of_known"])
        inputs[issuer] = pin(item["bundle"])
    calendar = {"calendar_id": "synthetic", "evidence": "synthetic calendar",
                "complete_reviewed": True, "start": "2020-06-05", "end": "2020-06-09",
                "public_at": "2020-05-01T00:00:00Z", "known_at": "2020-05-01T01:00:00Z",
                "reviewed_at": "2020-05-01T02:00:00Z", "days": []}
    for day in range(5, 10):
        date = f"2020-06-{day:02d}"
        closed = day in (6, 7)
        calendar["days"].append({"date": date, "status": "closed" if closed else "open",
                                 "open": None if closed else date + "T13:30:00Z",
                                 "close": None if closed else date + "T20:00:00Z",
                                 "evidence": "synthetic:" + date})
    return calendar, roster, inputs, left, right


def prepare(calendar, roster, inputs, left, right, limits=None):
    run = execute(roster, inputs, left, right) if limits is None else execute(
        roster, inputs, left, right, limits=limits)
    approval = {"config_id": allocation_config_id(run, long_budget="0.4", short_budget="0.4"),
                "known_at": "2020-05-01T00:00:00Z",
                "reviewed_at": "2020-05-01T01:00:00Z", "evidence": "synthetic approval"}
    decisions = [{"comparison_run": run, "decision_at": "2020-06-05T20:00:00Z",
                  "execution_at": "2020-06-08T13:30:00Z"}]
    return calendar, approval, decisions


def plan(*args):
    return plan_targets(*args, long_budget="0.4", short_budget="0.4")


class PortfolioPlanTests(unittest.TestCase):
    def test_exact_targets_and_replay(self):
        args = prepare(*fixture())
        run = plan(*args)
        row = run["targets"][0]
        self.assertEqual(row["issuer_target_weights"],
                         {"7": "1/5", "6": "1/5", "1": "-1/5", "2": "-1/5"})
        self.assertEqual(row["gross_target"], "4/5")
        self.assertEqual(row["net_target"], "0")
        self.assertEqual(row["execution_at"], "2020-06-08T13:30:00Z")
        self.assertEqual(replay_targets(run), run)

    def test_tied_boundary_keeps_unused_budget(self):
        calendar, roster, inputs, left, right = fixture()
        bundle = inputs["6"]["bundle"]
        bundle["records"][-1]["values"]["operating_income"] = (
            inputs["7"]["bundle"]["records"][-1]["values"]["operating_income"])
        inputs["6"] = pin(bundle)
        row = plan(*prepare(calendar, roster, inputs, left, right,
                            {"long": 1, "short": 2}))["targets"][0]
        self.assertEqual(row["issuer_target_weights"], {"1": "-1/5", "2": "-1/5"})
        self.assertEqual(row["unallocated_long_budget"], "2/5")
        self.assertEqual(row["gross_target"], "2/5")
        self.assertEqual(row["net_target"], "-2/5")

    def test_conflicts_do_not_create_or_redistribute_targets(self):
        calendar, roster, inputs, left, right = fixture()
        right["factors"][FACTOR]["direction"] = "higher"
        row = plan(*prepare(calendar, roster, inputs, left, right))["targets"][0]
        self.assertEqual(row["issuer_target_weights"], {})
        self.assertEqual(row["gross_target"], "0")
        self.assertEqual(row["unallocated_long_budget"], "2/5")
        self.assertEqual(row["unallocated_short_budget"], "2/5")

    def test_policy_and_strategy_approval_pinned(self):
        args = prepare(*fixture())
        with self.assertRaises(ValueError):
            plan_targets(*args, long_budget="0.5", short_budget="0.4")
        with self.assertRaises(ValueError):
            plan_targets(*args, long_budget="0.8", short_budget="0.8")
        calendar, roster, inputs, left, right = fixture()
        left["factors"][FACTOR]["max_age_days"] += 1
        changed = prepare(calendar, roster, inputs, left, right)
        with self.assertRaises(ValueError):
            plan(args[0], args[1], changed[2])

    def test_review_and_execution_cutoffs_enforced(self):
        for field, stamp in (("reviewed_at", "2020-06-06T00:00:00Z"),
                             ("known_at", "2020-06-06T00:00:00Z")):
            calendar, approval, decisions = prepare(*fixture())
            approval[field] = stamp
            with self.subTest(field=field), self.assertRaises(ValueError):
                plan(calendar, approval, decisions)
        calendar, approval, decisions = prepare(*fixture())
        decisions[0]["execution_at"] = "2020-06-05T20:00:00Z"
        with self.assertRaises(ValueError):
            plan(calendar, approval, decisions)

    def test_forged_signal_or_comparison_rejected(self):
        calendar, approval, decisions = prepare(*fixture())
        decisions[0]["decision_id"] = "a" * 64
        with self.assertRaises(ValueError):
            plan(calendar, approval, decisions)
        del decisions[0]["decision_id"]
        decisions[0]["comparison_run"]["research_shortlists"]["long"] = ["1"]
        with self.assertRaises(ValueError):
            plan(calendar, approval, decisions)

    def test_missing_shortlists_rejected(self):
        calendar, roster, inputs, left, right = fixture()
        run = execute(roster, inputs, left, right, limits=None)
        with self.assertRaises(ValueError):
            allocation_config_id(run, long_budget="0.4", short_budget="0.4")

    def test_replay_detects_tampered_targets(self):
        run = plan(*prepare(*fixture()))
        changed = deepcopy(run)
        changed["targets"][0]["issuer_target_weights"]["7"] = "1"
        with self.assertRaises(ValueError):
            replay_targets(changed)


if __name__ == "__main__":
    unittest.main()
