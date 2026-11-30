"""Hand-calculated annual-factor and scoring integration acceptance."""
from copy import deepcopy
from decimal import Decimal, localcontext
import unittest

from research.quant_annual_factors import (
    FACTORS, calculate_reviewed_factors, factor_method, replay_annual_factors,
)
from research.quant_reliability import replay, score_snapshot

CUTOFF = "2020-06-01T20:00:00+00:00"
LATE = "2020-06-02T12:00:00+00:00"


def fixture(issuer="1"):
    records = []
    for i, year in enumerate(range(2014, 2020)):
        revenue = 100 * 2 ** i
        stamp = f"{year + 1}-02-01T12:00:00+00:00"
        records.append({"fiscal_year": year, "period_start": f"{year}-01-01",
                        "period_end": f"{year}-12-31", "public_at": stamp,
                        "known_at": stamp, "reviewed_at": stamp, "revision": f"r{year}", "reviewed": True,
                        "basis": "synthetic-consolidated-v1", "currency": "USD",
                        "evidence": f"synthetic annual {year}",
                        "values": {"revenue": revenue, "operating_income": revenue // 5,
                                   "gross_profit": revenue // 2, "net_income": revenue // 10,
                                   "operating_cash": 40, "capex": 50 if year == 2017 else 20,
                                   "assets": 400, "liabilities": 200, "cash": 10,
                                   "debt_current": 20, "debt_noncurrent": 30, "equity": 100,
                                   "pretax_income": 100, "tax_expense": 20}})
    return {"issuer_id": issuer, "category": "operating", "as_of": "2020-06-01",
            "as_of_public": CUTOFF, "as_of_known": CUTOFF,
            "basis": "synthetic-consolidated-v1", "currency": "USD",
            "complete_reviewed": True, "reviewed_at": "2020-02-01T12:00:00+00:00",
            "evidence": "synthetic reviewed bundle",
            "records": records}


def value(run, factor):
    return Decimal(run["factors"][factor]["value"])


class AnnualFactorTests(unittest.TestCase):
    def test_hand_calculated_profitability_growth_and_cash_flow(self):
        run = calculate_reviewed_factors(fixture())
        self.assertEqual(set(run["factors"]), set(FACTORS))
        self.assertFalse(run["missing"])
        expected = {"operating_margin": ".2", "gross_margin": ".5",
                    "net_margin": ".1", "liabilities_to_assets": ".5",
                    "return_on_assets": ".8", "asset_turnover": "8",
                    "cash_conversion": ".125", "cash_to_assets": ".025",
                    "capex_intensity": ".00625", "fcf_margin": ".00625",
                    "fcf_consistency": ".8", "operating_margin_stability": "0",
                    "revenue_growth_1y": "1", "revenue_cagr_3y": "1",
                    "revenue_cagr_5y": "1", "operating_cash_growth": "0",
                    "fcf_growth_1y": "0", "roic_estimate": "3.657142857143"}
        for factor, target in expected.items():
            with self.subTest(factor=factor):
                self.assertEqual(value(run, factor), Decimal(target))
        self.assertEqual(run["factors"]["roic_estimate"]["input_revisions"],
                         ["r2019", "r2018"])
        self.assertEqual(replay_annual_factors(run), run)

    def test_gap_does_not_skip_missing_year_or_shorten_window(self):
        bundle = fixture()
        bundle["records"] = [r for r in bundle["records"] if r["fiscal_year"] != 2017]
        run = calculate_reviewed_factors(bundle)
        self.assertEqual(value(run, "revenue_growth_1y"), 1)
        for name in ("fcf_consistency", "operating_margin_stability",
                     "revenue_cagr_3y", "revenue_cagr_5y"):
            self.assertEqual(run["missing"][name], "missing_fiscal_year")
        self.assertEqual(value(run, "operating_margin"), Decimal(".2"))

    def test_noncontiguous_and_stub_periods(self):
        bundle = fixture()
        bundle["records"][-2]["period_end"] = "2018-12-30"
        run = calculate_reviewed_factors(bundle)
        self.assertEqual(run["missing"]["revenue_growth_1y"], "noncontiguous_fiscal_periods")
        self.assertEqual(run["missing"]["roic_estimate"], "noncontiguous_fiscal_periods")
        bundle["records"][-1]["period_start"] = "2019-07-01"
        run = calculate_reviewed_factors(bundle)
        self.assertEqual(set(run["missing"]), set(FACTORS))
        self.assertEqual(set(run["missing"].values()), {"nonannual_fiscal_period"})

    def test_restated_inputs_use_both_cutoffs(self):
        bundle = fixture()
        original = calculate_reviewed_factors(bundle)
        revised = deepcopy(bundle["records"][-1])
        revised.update(revision="later", public_at="2020-05-20T12:00:00+00:00",
                       known_at=LATE, reviewed_at=LATE)
        revised["values"]["operating_income"] = 320
        bundle["records"].append(revised)
        late = calculate_reviewed_factors(bundle)
        self.assertEqual(late["factors"], original["factors"])
        bundle["as_of"] = "2020-06-03"
        bundle["as_of_known"] = "2020-06-03T12:00:00+00:00"
        later = calculate_reviewed_factors(bundle)
        self.assertEqual(value(later, "operating_margin"), Decimal(".1"))
        self.assertEqual(later["factors"]["operating_margin"]["known_at"], LATE)
        self.assertEqual(replay_annual_factors(original), original)

    def test_review_cutoff_and_derived_availability(self):
        bundle = fixture()
        original = calculate_reviewed_factors(bundle)
        revised = deepcopy(bundle["records"][-1])
        revised.update(revision="pending-review", public_at="2020-05-20T12:00:00+00:00",
                       known_at="2020-05-21T12:00:00+00:00", reviewed_at=LATE)
        revised["values"]["operating_income"] = 320
        bundle["records"].append(revised)
        before_review = calculate_reviewed_factors(bundle)
        self.assertEqual(before_review["factors"], original["factors"])
        bundle["as_of"] = "2020-06-03"
        bundle["as_of_known"] = "2020-06-03T12:00:00+00:00"
        after_review = calculate_reviewed_factors(bundle)
        self.assertEqual(value(after_review, "operating_margin"), Decimal(".1"))
        self.assertEqual(after_review["factors"]["operating_margin"]["known_at"], LATE)
        self.assertEqual(replay_annual_factors(before_review), before_review)
        revised["reviewed_at"] = "2020-05-20T12:00:00+00:00"
        with self.assertRaises(ValueError):
            calculate_reviewed_factors(bundle)

    def test_bundle_attestation_cannot_be_used_before_review(self):
        bundle = fixture()
        bundle["reviewed_at"] = LATE
        with self.assertRaises(ValueError):
            calculate_reviewed_factors(bundle)
        bundle["as_of"] = "2020-06-03"
        bundle["as_of_known"] = "2020-06-03T12:00:00+00:00"
        run = calculate_reviewed_factors(bundle)
        self.assertEqual(run["factors"]["operating_margin"]["known_at"], LATE)

    def test_ambiguity_and_mixed_basis(self):
        bundle = fixture()
        competitor = deepcopy(bundle["records"][-1])
        competitor["revision"] = "competing"
        competitor["values"]["revenue"] = 123
        bundle["records"].append(competitor)
        run = calculate_reviewed_factors(bundle)
        self.assertEqual(set(run["missing"].values()), {"ambiguous_annual_revision"})
        competitor["basis"] = "different-normalization"
        run = calculate_reviewed_factors(bundle)
        self.assertEqual(value(run, "operating_margin"), Decimal(".2"))
        competitor["basis"] = bundle["basis"]
        competitor["currency"] = "EUR"
        self.assertEqual(value(calculate_reviewed_factors(bundle), "operating_margin"),
                         Decimal(".2"))

    def test_zero_missing_and_nonpositive_denominator(self):
        bundle = fixture()
        current = bundle["records"][-1]["values"]
        current.update(revenue=0, net_income=-10, capex=-5, cash=0)
        run = calculate_reviewed_factors(bundle)
        self.assertEqual(value(run, "cash_to_assets"), 0)
        self.assertEqual(run["missing"]["operating_margin"], "nonpositive_denominator")
        self.assertEqual(run["missing"]["cash_conversion"], "nonpositive_denominator")
        self.assertEqual(run["missing"]["fcf_growth_1y"], "missing_required_input")
        self.assertEqual(run["missing"]["fcf_consistency"], "missing_required_input")

    def test_roic_requires_two_positive_capital_bases(self):
        bundle = fixture()
        bundle["records"][-2]["values"]["equity"] = None
        run = calculate_reviewed_factors(bundle)
        self.assertEqual(run["missing"]["roic_estimate"], "missing_required_input")
        bundle["records"][-2]["values"]["equity"] = -1000
        run = calculate_reviewed_factors(bundle)
        self.assertEqual(run["missing"]["roic_estimate"], "nonpositive_invested_capital")

    def test_window_method_versions_and_context_independence(self):
        bundle = fixture()
        five = calculate_reviewed_factors(bundle, 5)
        with localcontext() as ctx:
            ctx.prec = 8
            three = calculate_reviewed_factors(bundle, 3)
            self.assertEqual(replay_annual_factors(five), five)
        self.assertEqual(value(three, "fcf_consistency"), Decimal(".666666666667"))
        self.assertNotEqual(three["factors"]["fcf_consistency"]["method"],
                            five["factors"]["fcf_consistency"]["method"])
        self.assertNotEqual(factor_method("basis-a", 5), factor_method("basis-b", 5))
        bundle["records"].reverse()
        self.assertEqual(calculate_reviewed_factors(bundle), five)

    def test_reject_invalid_and_modified_runs(self):
        for mutate in (
            lambda b: b.update(category="insurer"),
            lambda b: b.update(complete_reviewed=False),
            lambda b: b["records"].append(deepcopy(b["records"][0])),
            lambda b: b["records"][-1]["values"].update(revenue=True),
            lambda b: b["records"][-1].update(known_at="2019-12-01T00:00:00+00:00"),
        ):
            bundle = fixture()
            mutate(bundle)
            with self.subTest(mutate=mutate), self.assertRaises(ValueError):
                calculate_reviewed_factors(bundle)
        run = calculate_reviewed_factors(fixture())
        run["factors"]["operating_margin"]["value"] = "1"
        with self.assertRaises(ValueError):
            replay_annual_factors(run)

    def test_end_to_end_scoring_with_derived_factor_and_historical_membership(self):
        members = []
        for i in range(1, 6):
            bundle = fixture(str(i))
            bundle["records"][-1]["values"]["operating_income"] = i * 100
            run = calculate_reviewed_factors(bundle)
            members.append({"issuer_id": str(i), "category": "operating",
                            "sector": "industrials", "country": "US",
                            "valid_from": "2010-01-01",
                            "valid_to": "2020-06-02" if i == 1 else None,
                            "public_at": "2020-01-01T00:00:00+00:00",
                            "known_at": "2020-01-01T00:00:00+00:00",
                            "evidence": "synthetic dated membership/classification",
                            "factors": {k: [v] for k, v in run["factors"].items()}})
        snapshot = {"as_of": "2020-06-01", "as_of_public": CUTOFF, "as_of_known": CUTOFF,
                    "universe_version": "synthetic-v1", "complete_reviewed": True,
                    "public_at": "2020-01-01T00:00:00+00:00",
                    "known_at": "2020-01-01T00:00:00+00:00",
                    "evidence": "synthetic reviewed universe", "issuers": members}
        strategy = {"version": "annual-test-v1", "side": "long", "min_peers": 5,
                    "min_coverage": "1", "scopes": ["sector_country"],
                    "winsorize_1_99": False,
                    "factors": {"operating_margin": {"weight": "1", "direction": "higher",
                                  "method": factor_method("synthetic-consolidated-v1", 5),
                                  "max_age_days": 540}}}
        scored = score_snapshot(snapshot, strategy)
        self.assertEqual(scored["results"]["1"]["score"], "10")
        self.assertEqual(scored["results"]["5"]["score"], "90")
        self.assertEqual(scored["results"]["1"]["components"]["operating_margin"]["peer_count"], 5)
        self.assertEqual(replay(scored), scored)


if __name__ == "__main__":
    unittest.main()
