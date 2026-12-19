from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from research.report import read_cap_records, read_prices


class CapRecordsTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "caps.csv"
        self.header = "ticker,as_of,market_cap_usd,source,shares_filed\n"
        self.record = "ABC,2026-10-29,100,source A,2026-10-28\n"

    def test_conflicting_value_or_source_fails_in_both_orders(self):
        for conflict in (self.record.replace("100", "101"), self.record.replace("A,", "B,")):
            for rows in (self.record + conflict, conflict + self.record):
                self.path.write_text(self.header + rows)
                with self.assertRaisesRegex(ValueError, "Conflicting"):
                    read_prices(self.path, "2026-10-29")

    def test_duplicate_and_out_of_order_rows_keep_selected_evidence(self):
        self.path.write_text(self.header + self.record * 2 +
                             "abc,2026-10-27,80,older,2026-10-21\n"
                             "ABC,2026-10-30,222,future,2026-10-30\n")
        prices, evidence = read_cap_records(self.path, "2026-10-29")
        self.assertEqual(prices["ABC"], (100, "2026-10-29"))
        self.assertEqual(evidence["ABC"]["source"], "source A")

    def test_future_filing_cannot_support_an_earlier_cap(self):
        self.path.write_text(self.header + self.record.replace("10-28", "10-30"))
        with self.assertRaisesRegex(ValueError, "later than"):
            read_prices(self.path, "2026-11-01")
