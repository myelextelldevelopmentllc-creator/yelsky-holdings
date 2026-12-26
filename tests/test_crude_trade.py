"""Publication, unit, role and printed-grid checks for the fixed Exhibit 17a series."""

from collections import Counter
from datetime import date, timedelta
import json
from unittest import TestCase
from unittest.mock import patch

from research import crude_trade


class CrudeTrade(TestCase):
    def setUp(self):
        self.issues = crude_trade.published_crude_trade("2026-12-25")

    def test_dates_pages_and_embargoes(self):
        days = ["03-12", "04-02", "05-05", "06-09", "07-07", "08-04", "09-03", "10-06", "11-04", "12-08"]
        pages = [37, 36, 36, 36, 35, 35, 36, 35, 35, 37]
        for i, (issue, day, page) in enumerate(zip(self.issues, days, pages, strict=True)):
            published = f"2026-{day}"
            stamp = published + ("T08:30-04:00" if i < 8 else "T08:30-05:00")
            self.assertEqual(issue["published"], stamp)
            link = f"https://www.bea.gov/sites/default/files/2026-{i+3:02d}/trad{i+1:02d}26.pdf#page={page}"
            self.assertEqual(issue["source"], link)
            prior = crude_trade.published_crude_trade(published)
            self.assertEqual(prior, self.issues[:i])
            self.assertNotIn(link, json.dumps(prior))
            tomorrow = (date.fromisoformat(published) + timedelta(days=1)).isoformat()
            self.assertEqual(crude_trade.published_crude_trade(tomorrow), self.issues[:i+1])
        self.assertEqual(self.issues[0]["periods"], ["2026-01", "2025-12"])
        self.assertEqual(crude_trade.published_crude_trade("2025-12-31"), [])

    def test_full_exhibit_and_repeated_months(self):
        cells, marks, repeated = 0, 0, 0
        for i, issue in enumerate(self.issues):
            rows = issue["rows"]
            self.assertEqual(len({(r["area"], r["name"]) for r in rows}), 31)
            self.assertEqual(Counter(r["role"] for r in rows),
                             {"US total": 1, "Area": 5, "Country": 20, "Residual": 5})
            self.assertEqual([r["area"] for r in rows if r["name"] == "Other"],
                             ["Europe", "South/Central America", "Africa", "Asia"])
            self.assertEqual(rows[-1]["name"], "All Other Countries")
            self.assertEqual(rows[-1]["area"], "")
            width = 3 if i else 2
            if i:
                self.assertEqual(issue["periods"], [f"2026-{i+1:02d}", f"2026-{i:02d}", f"2026 YTD {i+1:02d}"])
            for index, row in enumerate(rows):
                for field in ["barrels", "customs", "cif"]:
                    self.assertEqual(len(row[field]), width)
                    for value in row[field]:
                        self.assertTrue(value == "(-)" or (type(value) is int and value > 0))
                        cells += 1
                        marks += value == "(-)"
                    if i:
                        previous = self.issues[i-1]["rows"][index]
                        self.assertEqual((previous["area"], previous["name"], previous[field][0]),
                                         (row["area"], row["name"], row[field][1]))
                        repeated += 1
                for customs, cif in zip(row["customs"], row["cif"], strict=True):
                    if type(customs) is int:
                        self.assertGreaterEqual(cif, customs)
                    else:
                        self.assertEqual(cif, "(-)")
        self.assertEqual((cells, marks, repeated), (2697, 568, 837))
        world = self.issues[-1]["rows"][0]
        self.assertEqual(world["barrels"], [180254, 179762, 1820087])
        self.assertEqual(world["customs"], [15546211, 14467343, 136256990])
        self.assertEqual(world["cif"], [16177193, 15063068, 142333884])

    def test_areas_and_national_control_have_overlapping_rounding_intervals(self):
        # Doubled units avoid rounding a half-unit. A printed (-) admits
        # the full nonnegative half-unit interval for this consistency test.
        def bounds(value):
            return (0, 1) if value == "(-)" else (2 * value - 1, 2 * value + 1)

        checks = 0
        for issue in self.issues:
            rows = issue["rows"]
            areas = [r for r in rows if r["role"] == "Area"]
            groups = [(rows[0], areas + [rows[-1]])]
            for area in areas:
                members = [r for r in rows if r["area"] == area["name"] and r["role"] in {"Country", "Residual"}]
                groups.append((area, members))
            for total, members in groups:
                for key in ["barrels", "customs", "cif"]:
                    for i, value in enumerate(total[key]):
                        low, high = bounds(value)
                        parts = [bounds(r[key][i]) for r in members]
                        self.assertLessEqual(sum(x for x, _ in parts), high)
                        self.assertGreaterEqual(sum(y for _, y in parts), low)
                        checks += 1
        self.assertEqual(checks, 522)

    def test_invalid_dates_and_source_changes(self):
        for invalid in [None, 20261208, "2026-12-08T08:30", "20260228", "2026-02-29", "2026-W12-5"]:
            with self.assertRaises(ValueError):
                crude_trade.published_crude_trade(invalid)
        raw = crude_trade._BOOK.read_bytes()
        for token, changed in [(b"180254", b"180255"), (b"(-)", b"0"), (b"Other", b"Canada"),
                               (b"trad1026", b"trad0126"), (b"08:30", b"08:00")]:
            self.assertIn(token, raw)
            with patch.object(crude_trade, "_BOOK") as resource:
                resource.read_bytes.return_value = raw.replace(token, changed, 1)
                with self.assertRaisesRegex(ValueError, "reviewed Exhibit 17a"):
                    crude_trade.published_crude_trade("2026-12-25")
