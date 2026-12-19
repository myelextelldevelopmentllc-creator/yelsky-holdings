"""Guard the Dec 19 release evidence without granting whole-feature acceptance."""
import csv
import re
import unittest
from collections import Counter
from pathlib import Path

DOCS = Path(__file__).resolve().parents[2] / "docs/blueprint"


def rows(stem):
    with (DOCS / (stem + ".csv")).open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


class DesktopEvidence(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.release = rows("DEC19_DESKTOP_EVIDENCE")

    def test_registry_and_inventory_preserved(self):
        original = rows("FEATURE_RECONCILIATION")
        self.assertEqual(len(self.release), 528)
        self.assertEqual(len({r["ID"] for r in self.release}), 528)
        for row, inventory in zip(self.release, original, strict=True):
            with self.subTest(feature=row["ID"]):
                for key in ("ID", "Feature", "Priority", "Route", "Gate"):
                    self.assertEqual(row[key], inventory[key])
                self.assertEqual(row["Inventory category"], inventory["Implementation"])
                self.assertEqual(row["Owner action at inventory"], inventory["Action"])
                self.assertEqual(row["Included via #260"], inventory["OpenPRs"])
                self.assertEqual(row["Prior test references"], inventory["Tests"])

    def test_heads_and_scopes(self):
        md = (DOCS / "DEC19_DESKTOP_EVIDENCE.md").read_text(encoding="utf-8")
        for number in (*range(238, 260), *range(262, 284)):
            heading = rf"\| #{number} \|" if number < 260 else rf"\| \[#{number}\]\([^)]*\) \|"
            self.assertEqual(len(re.findall(heading + r" `[0-9a-f]{40}` \|", md)), 1)
        for column, numbers, count in (
            ("Released #262-268", range(262, 269), 34),
            ("Candidate #269-283", range(269, 284), 42),
        ):
            self.assertEqual(sum(bool(r[column]) for r in self.release), count)
            self.assertEqual({pr for r in self.release for pr in r[column].split()},
                             {f"#{n}" for n in numbers})
        for row in self.release:
            scoped = bool(row["Released #262-268"] or row["Candidate #269-283"])
            self.assertEqual(bool(row["Additional scope"]), scoped)
            self.assertEqual(bool(row["Additional test references"]), scoped)
            for path in row["Additional test references"].split():
                self.assertRegex(path, r"^tests/(browser|test)_[a-z0-9_]+\.(py|cjs)$")

    def test_open_access_and_visual_decisions(self):
        missing = [r for r in self.release if r["Inventory category"] == "Missing"]
        self.assertEqual(Counter(r["Gate"] for r in missing),
                         {"Security review": 14, "Visual review": 4, "Deferred access": 2})
        for row in missing:
            self.assertFalse(row["Released #262-268"])
            prs = row["Candidate #269-283"].split()
            self.assertTrue(prs)
            if row["Gate"] == "Deferred access":
                self.assertIn("Synthetic", row["Additional scope"])
                self.assertNotIn("browser_", row["Additional test references"])
            elif row["Gate"] == "Visual review":
                self.assertEqual(prs, ["#277"])
            else:
                self.assertTrue(all(269 <= int(pr[1:]) <= 276 for pr in prs))
