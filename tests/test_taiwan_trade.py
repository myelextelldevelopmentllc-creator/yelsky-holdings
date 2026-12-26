"""Release dates, label changes, units and source arithmetic in MOF releases."""

from datetime import date, timedelta
import json
from unittest import TestCase
from unittest.mock import patch

from research import taiwan_trade


class TaiwanTrade(TestCase):
    def setUp(self):
        self.book = taiwan_trade.published_taiwan_trade("2026-12-25")

    def test_day_only_and_earlier_summary_exclusion(self):
        stamps = ["2026-04-16", "2026-11-09T16:00+08:00", "2026-12-09T16:00+08:00"]
        self.assertEqual([r["published"] for r in self.book], stamps)
        self.assertEqual(taiwan_trade.published_taiwan_trade("2026-04-11"), [])
        for i, r in enumerate(self.book):
            day = date.fromisoformat(stamps[i][:10])
            before = taiwan_trade.published_taiwan_trade(day.isoformat())
            self.assertEqual(before, self.book[:i])
            self.assertNotIn(r["source"], json.dumps(before))
            self.assertEqual(taiwan_trade.published_taiwan_trade((day + timedelta(days=1)).isoformat()),
                             self.book[:i+1])
            self.assertEqual(r["license"], "OGDL-Taiwan-1.0")
            self.assertEqual(r["licenseUrl"], "https://data.gov.tw/license")
            self.assertIn("Ministry of Finance, R.O.C.", r["attribution"])
            self.assertIn(r["title"], r["attribution"])
            self.assertIn("Open Government Data License", r["notice"])

    def test_complete_march_columns_and_partner_labels(self):
        issue = self.book[0]
        self.assertEqual(issue["unit"], "USD thousands")
        self.assertEqual(issue["periods"], ["2026-03", "2026 YTD 03"])
        for flow, table, count, marks, monthly, ytd in [
            ("exports", 8, 54, 1226, 80182500, 195729541),
            ("imports", 9, 51, 1964, 58908179, 142781490),
        ]:
            data = issue[flow]
            self.assertTrue(data["pdf"].endswith(f"/11503/90{table}0_11503.pdf"))
            self.assertTrue(data["control"].endswith(f"/11503/90{table-2}0_11503.pdf"))
            self.assertEqual(data["table"], table)
            self.assertEqual(len(data["products"]), count)
            self.assertEqual(len({p["name"] for p in data["products"]}), count)
            self.assertEqual([v[0] for v in data["products"][0]["values"]], [monthly, ytd])
            missing = 0
            for index, p in enumerate(data["products"]):
                self.assertEqual((p["page"], p["pair"]), (1 + index // 3, 1 + index % 3))
                self.assertIn(p["totalPage"], range(1, 5))
                names = p.get("partners", data["partners"])
                labels = p.get("chinese", data["chinese"])
                self.assertEqual((len(names), len(set(names)), len(set(labels))), (42, 42, 42))
                self.assertEqual((names[0], names[-1]), ("Total", "Other Countries"))
                self.assertEqual(len(p["values"]), 2)
                for values in p["values"]:
                    self.assertEqual(len(values), 42)
                    self.assertTrue(all(v == "－" or (type(v) is int and v > 0) for v in values))
                    missing += values.count("－")
                    self.assertEqual(sum(v for v in values[1:] if type(v) is int), values[0])
            self.assertEqual(missing, marks)
        first = issue["imports"]["partners"]
        last = issue["imports"]["products"][-1]
        self.assertEqual(first[23:25], ["United Kingdom", "India"])
        self.assertEqual(first[36:38], ["Papua New Guinea", "Belgium"])
        self.assertEqual(last["partners"][23:25], ["India", "United Kingdom"])
        self.assertEqual(last["values"][0][23:25], [148, 3590])
        self.assertEqual(last["partners"][36:38], ["Belgium", "Papua New Guinea"])
        for col, amounts in zip(issue["imports"]["products"][-3:],
                                [(446, 1094), (899, 995), ("－", 21)], strict=True):
            for arr, belgium in zip(col["values"], amounts, strict=True):
                self.assertEqual(arr[36:38], [belgium, "－"])

    def test_national_and_partner_briefs(self):
        for r, expected in zip(self.book[1:], [(96760, 68885), (92732, 76835)], strict=True):
            self.assertEqual(r["unit"], "USD millions")
            for direction, length, total in [("exports", 7, expected[0]), ("imports", 8, expected[1])]:
                grid = r[direction]
                self.assertEqual(len(grid["partners"]), length)
                self.assertEqual(len(grid["products"]), 1)
                top = grid["products"][0]
                self.assertEqual(top["name"], "All goods")
                self.assertEqual(top["values"][0][0], total)
                for values, shares in zip(top["values"], top["shareTenths"], strict=True):
                    self.assertIsNone(shares[0])
                    for value, share in zip(values[1:], shares[1:], strict=True):
                        self.assertLessEqual(abs(100 * value / values[0] - share / 10), 0.051)

    def test_changed_or_invalid_inputs(self):
        for stamp in ["2026-02-29", "20260417", "2026-11-09T03:00", 20260417, None]:
            with self.assertRaises(ValueError):
                taiwan_trade.published_taiwan_trade(stamp)
        text = taiwan_trade._BOOK.read_text(encoding="utf8")
        for token in ["－", "80182500", "United Kingdom", "16:00", "11503", "USD thousands", "OGDL-Taiwan-1.0"]:
            self.assertIn(token, text)
            with patch.object(taiwan_trade, "_BOOK") as asset:
                asset.read_bytes.return_value = text.replace(token, "0", 1).encode()
                with self.assertRaisesRegex(ValueError, "Taiwan trade source"):
                    taiwan_trade.published_taiwan_trade("2026-12-25")
