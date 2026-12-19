"""Audit the V8 design plan against the pinned inventory, without granting acceptance."""
from collections import Counter
import csv
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]


def read(relative_path):
    with (ROOT / "docs" / relative_path).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


class V8Coverage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = read("design/V8_COVERAGE.csv")
        cls.inventory = {r["ID"]: r for r in read("blueprint/FEATURE_RECONCILIATION.csv")}

    def test_exact_permanent_inventory(self):
        registry = read("blueprint/FEATURE_REGISTRY.csv")
        self.assertEqual(len(self.rows), 528)
        self.assertEqual(len({r["Feature ID"] for r in self.rows}), 528)
        self.assertCountEqual([(r["Feature ID"], r["Feature"]) for r in self.rows],
                              [(r["Feature ID"], r["Feature"]) for r in registry])
        self.assertEqual(Counter(r["Implementation"] for r in self.rows),
                         {"Partial": 340, "Implemented": 31, "Open PR": 125,
                          "Offline": 12, "Missing": 20})

    def test_scope_routes_and_references(self):
        for row in self.rows:
            with self.subTest(feature=row["Feature ID"]):
                original = self.inventory[row["Feature ID"]]
                for field, key in (("Feature", "Feature"), ("Implementation", "Implementation"),
                                   ("Scope and remaining work", "Scope"), ("Owner route", "Route"),
                                   ("Gate", "Gate"), ("Test references", "Tests"),
                                   ("PR references", "OpenPRs")):
                    self.assertEqual(row[field], original[key] or "—")
                if original["Gate"] != "Standard":
                    self.assertEqual(row["Blocker or review action"], original["Action"])
                if original["Implementation"] == "Missing":
                    self.assertEqual(row["Renderer or component evidence"], "No implementation evidenced")
                    self.assertEqual(row["Data availability"], "No implementation evidenced")
                    self.assertEqual(row["Developer evidence"], "No linked implementation tests")
                elif original["Implementation"] == "Offline":
                    self.assertTrue(row["Data availability"].startswith("Offline only"))
                    self.assertEqual(row["Developer evidence"], "Offline tests only")

    def test_renderer_and_browser_references(self):
        # The isolated inventory branch does not contain all 21 implementation branches.
        # Check selectors in their components when the referenced paths are integrated.
        for row in self.rows:
            if row["Implementation"] == "Missing":
                continue
            with self.subTest(feature=row["Feature ID"]):
                original = self.inventory[row["Feature ID"]]
                components, _, anchors = row["Renderer or component evidence"].partition(" · ")
                paths = components.split()
                self.assertTrue(paths)
                self.assertTrue(set(paths).issubset(original["Code"].split()))
                sources = [ROOT / path for path in paths]
                if anchors:
                    integrated = all((ROOT / path).is_file() for path in original["Tests"].split())
                    for anchor in anchors.split(", "):
                        self.assertRegex(anchor, r"^#[a-z0-9-]+$")
                        if integrated:
                            self.assertTrue(any(anchor[1:] in path.read_text(encoding="utf-8")
                                                for path in sources), f"{anchor} absent from {paths}")
                evidence, _, suites = row["Developer evidence"].partition(" · ")
                if evidence in {"Saved snapshot on loopback", "Local browser suite passed"}:
                    self.assertTrue(suites)
                    for suite in suites.split(", "):
                        self.assertIn(f"tests/browser_{suite}.py", original["Tests"].split())

    def test_design_targets_are_separate_from_acceptance(self):
        for row in self.rows:
            with self.subTest(feature=row["Feature ID"]):
                self.assertNotIn(None, row)
                for key in ("Target layout", "Required treatment", "Required controls",
                            "Interaction check", "Data availability", "Blocker or review action",
                            "Developer evidence"):
                    self.assertNotIn(row[key].strip(), {"", "—", "TBD"})
                self.assertEqual(row["V8 acceptance"], "Pending")
                self.assertEqual(row["Independent feature reviewer"], "Unassigned")
        layouts = {r["Feature ID"]: r["Target layout"] for r in self.rows}
        self.assertEqual(layouts["YEL-TERMINAL-033"], "Price and volume chart")
        self.assertEqual(layouts["YEL-TERMINAL-061"], "Quantitative surface and node table")
        self.assertEqual(layouts["YEL-MACRO-013"], "Currency cross-rate matrix")
        self.assertEqual(layouts["YEL-EXPOSURE-001"], "Relationship network and ledger")
        self.assertEqual(layouts["YEL-ATLAS-001"], "Map and asset inspector")


if __name__ == "__main__":
    unittest.main()
