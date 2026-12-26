"""UK government factsheets, pages 7 and 8. No network or credentials."""

from decimal import Decimal as D
from unittest import TestCase
from unittest.mock import patch

from research import uk_trade


class UKTrade(TestCase):
    def setUp(self):
        self.issue, = uk_trade.published_uk_trade("2026-12-25")

    def test_known_only_after_publication_day(self):
        self.assertEqual(uk_trade.published_uk_trade("2026-06-30"), [])
        self.assertEqual(uk_trade.published_uk_trade("2026-12-21"), [])
        self.assertEqual(uk_trade.published_uk_trade("2026-12-22"), [self.issue])
        for day in ("2026-12-31Z", "2026-12-22T00:00", "2026-02-29", "20261225", None, 20261225):
            with self.subTest(day=day), self.assertRaises(ValueError):
                uk_trade.published_uk_trade(day)

    def test_date_and_rights_are_part_of_each_receipt(self):
        r = self.issue
        self.assertEqual(r["published"], "2026-12-21")
        self.assertEqual((r["start"], r["end"]), ("2025-07-01", "2026-06-30"))
        self.assertEqual((r["comparisonStart"], r["comparisonEnd"]), ("2024-07-01", "2025-06-30"))
        self.assertEqual(r["basis"], "Current GBP, non-seasonally adjusted")
        self.assertEqual(r["license"], "Open Government Licence v3.0")
        self.assertIn("© Crown copyright 2026", r["attribution"])
        self.assertIn("Office for National Statistics", r["dataSource"])
        self.assertIn("Third-party", r["limitations"])
        parts = r["partners"]
        self.assertEqual({p["iso"] for p in parts}, set("BRA CAN CHN DEU ESP IRL KOR ZAF ARE".split()))
        self.assertEqual(len(parts), 9)
        for p in parts:
            slug = "uae" if p["iso"] == "ARE" else p["partner"].lower().replace(" ", "-")
            self.assertRegex(p["source"], r"^https://assets\.publishing\.service\.gov\.uk/media/[0-9a-f]{24}/"
                             + slug + "-trade-and-investment-factsheet-2026-12-21.pdf$")

    def test_reported_shares_and_printed_rounding(self):
        # One possible denominator must fit each separate table after allowing
        # half of each amount's printed unit and 0.05 percentage point. Never
        # use a reconstructed or seasonally adjusted total in the product.
        counts = dict(tables=0, rows=0, suppressed=0, partial=0, large=0, small=0)
        for p in self.issue["partners"]:
            for kind, size in (("goods", 5), ("services", 3)):
                group = p[kind]
                if "unavailable" in group:
                    self.assertEqual((p["iso"], kind), ("ARE", "services"))
                    self.assertEqual(set(group), {"unavailable"})
                    continue
                for flow in ("exports", "imports"):
                    table = group[flow]
                    counts["tables"] += 1
                    self.assertEqual(len(table), size)
                    self.assertEqual(len({v[0] for v in table}), size)
                    bounds, levels = [], []
                    for name, amount, unit, share, change in table:
                        counts["rows"] += 1
                        counts["partial"] += name.endswith("**")
                        counts["suppressed"] += change == "*"
                        counts["large"] += change == "an increase of > 100%"
                        counts["small"] += change == "a change of less than 0.05%"
                        scale = {"million": 1, "billion": 1000}[unit]
                        value = D(amount)
                        self.assertGreater(value, 0)
                        levels.append(value * scale)
                        delta = D("0.05") if "." in amount else D("0.5")
                        low = (value-delta) * scale * 100 / (D(share) + D("0.05"))
                        high = (value+delta) * scale * 100 / (D(share) - D("0.05"))
                        bounds.append((low, high))
                    self.assertLessEqual(max(lo for lo, _ in bounds), min(hi for _, hi in bounds))
                    self.assertEqual(levels, sorted(levels, reverse=True))
        self.assertEqual(counts, dict(tables=34, rows=138, suppressed=9, partial=4, large=7, small=1))

    def test_reviewed_packet_rejects_even_one_edited_cell(self):
        data = uk_trade._BOOK.read_bytes()
        for needle in (b"18.6", b"71MI", b"2026-12-21", b"Licence", b"Other Business Services**"):
            self.assertIn(needle, data)
            with patch.object(uk_trade, "_BOOK") as bad, self.assertRaises(ValueError):
                bad.read_bytes.return_value = data.replace(needle, b"changed", 1)
                uk_trade.published_uk_trade("2026-12-25")
