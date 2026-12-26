"""Original and as-adjusted 3M pension presentation (SEC annual statements)."""
from copy import deepcopy
import unittest

from research.comparability import presentation_exclusions, reviewed_statement_matches
from research.report import _sec_comparison_omissions

CIK = "0000066740"
ORIGINAL = "0001558370-21-000737"
UPDATED = "0000066740-22-000010"


def column(year, updated):
    original = {2019: (4570, 5712, 1130), 2020: (5384, 6711, 1318)}
    revised = {2019: (4517, 5643, 1114), 2020: (5449, 6795, 1337), 2021: (5921, 7204, 1285)}
    tags = {"net_income":"NetIncomeLoss",
            "pretax_income":"IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
            "tax_expense":"IncomeTaxExpenseBenefit"}
    proof = {"accession":UPDATED if updated else ORIGINAL,
             "start":f"{year}-01-01", "filed":"2022-02-09" if updated else "2021-02-04"}
    amounts = (revised if updated else original)[year]
    return {"period_end":str(year)+"-12-31", "cik":CIK,
            "values":{line:v*1_000_000 for line,v in zip(tags,amounts)},
            "evidence":{line:dict(proof,tag=t) for line,t in tags.items()}}


class PensionBasis(unittest.TestCase):
    def test_hold_only_growth_across_incompatible_presentations(self):
        now, prior = column(2021, True), column(2020, False)
        pair = [now, prior]
        before = deepcopy(pair)
        changes = {}
        omitted = _sec_comparison_omissions({"cik":CIK,"history":pair}, "2022-02-10", changes=changes)
        self.assertIn("net_income_growth", omitted)
        self.assertEqual(set(changes), {"net_income_growth"})
        self.assertEqual(changes["net_income_growth"]["accessions"], [UPDATED, ORIGINAL])
        self.assertEqual(changes["net_income_growth"]["filed"], "2022-02-09")
        self.assertEqual(pair,before)
        revised = column(2020, True)
        ready = _sec_comparison_omissions({"cik":CIK, "history":[now,revised]}, "2022-02-10")
        self.assertNotIn("net_income_growth", ready)
        self.assertAlmostEqual(now["values"]["net_income"]/revised["values"]["net_income"]-1, .08662139842, places=8)

    def test_two_old_and_two_revised_columns_are_preserved(self):
        for basis in (True, False):
            pair = [column(2020, basis),column(2019,basis)]
            self.assertEqual(presentation_exclusions(CIK,pair,"2026-12-25"),{})
            for row in pair:
                for name in row["values"]:
                    self.assertTrue(reviewed_statement_matches(CIK,row,[name],None,"2022-02-10"))
            pair[1] = column(2019, not basis)
            self.assertIn("net_income_growth", presentation_exclusions(CIK,pair,"2026-12-25"))
            self.assertFalse(presentation_exclusions("0000001111",pair,"2026-12-25"))

    def test_cutoff_and_wrong_amounts(self):
        pair = [column(2021,True),column(2020,False)]
        self.assertEqual(presentation_exclusions(CIK,pair,"2022-02-09"),{})
        self.assertFalse(reviewed_statement_matches(CIK,pair[0],["net_income"],None,"2022-02-09"))
        for label in ("net_income", "tax_expense", "pretax_income"):
            row = column(2020, True)
            row["values"][label] = pair[1]["values"][label]
            self.assertFalse(reviewed_statement_matches(CIK,row,[label],None,"2022-02-10"))
            self.assertTrue(reviewed_statement_matches(CIK,row,["operating_cash"],None,"2022-02-10"))

    def test_future_or_malformed_receipts_do_not_enter_an_exclusion_note(self):
        from datetime import date
        pair = [column(2021,True),column(2020,False)]
        for bad in (None, [], {"accession": []}, {"accession": UPDATED, "filed":"2025-06-20"}):
            rows = deepcopy(pair)
            rows[0]["evidence"]["net_income"] = bad
            self.assertFalse(reviewed_statement_matches(CIK,rows[0],["net_income"],None,"2022-02-10"))
            self.assertFalse(presentation_exclusions(CIK,rows,"2022-02-10"))
        for key, bad in (("form","10-Q"), ("currency","JPY"), ("unit","shares"), ("end","2021-12-30"),
                         ("start","2021-01-04"), ("taxonomy","ifrs-full")):
            revised = deepcopy(pair[0])
            revised["evidence"]["net_income"][key] = bad
            self.assertFalse(reviewed_statement_matches(CIK,revised,["net_income"],None,"2022-02-10"))
        self.assertFalse(reviewed_statement_matches(CIK,pair[0],["net_income"],date(2021,1,3),"2022-02-10"))

    def test_derivations_cannot_reintroduce_mixed_income(self):
        pair = [column(2021,True),column(2020,False)]
        for year in pair:
            year["evidence"]["depreciation_amortization"] = dict(year["evidence"]["net_income"])
        self.assertEqual(set(presentation_exclusions(CIK,pair,"2022-02-10")),{"ffo_growth","net_income_growth"})

    def test_confirm_editions_at_either_end(self):
        for year, basis, accession, filed in ((2019, False, "0001558370-20-000581","2020-02-06"),
                                              (2020, True, "0000066740-23-000014", "2023-02-08"),
                                              (2021, True, "0000066740-24-000016", "2024-02-07")):
            row = column(year,basis)
            for receipt in row["evidence"].values():
                receipt.update(accession=accession, filed=filed)
            self.assertTrue(reviewed_statement_matches(CIK,row,row["values"],None,"2025-01-01"))
            self.assertFalse(reviewed_statement_matches(CIK,row,row["values"],None,filed))
