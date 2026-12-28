"""Keep prior annual evidence through a year boundary or an ambiguous reissue."""
from datetime import date
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, mock

from scripts import world_indicators as wdi


class Retention(TestCase):
    def setUp(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        self.data, self.backup = root / "current", root / "recovery"
        self.baseline = []
        for code in wdi.INDICATORS:
            rows = [dict(countryiso3code="A"+chr(65+i//26)+chr(65+i%26),
                         country={"value": "Region "+str(i)}, indicator={"id": code},
                         date=str(year), value=i) for i in range(100) for year in (2016, 2025)]
            self.baseline.append([dict(page=1, pages=1, total=200, sourceid="2",
                                       lastupdated="2026-12-16"), rows])
        self.saved = json.dumps(self.baseline)
        self.backup.write_text(self.saved)

    def test_new_year_outage_keeps_in_window_history_with_original_dates(self):
        with mock.patch.object(wdi, "TODAY", date(2027, 1, 1)), mock.patch.object(wdi, "collect", return_value=None):
            wdi.build(self.data, self.backup)
        result = json.loads(self.data.read_text())
        self.assertEqual(len(result), 10)
        for meta, rows in result:
            self.assertEqual((meta["lastupdated"], meta["total"]), ("2026-12-16", 100))
            self.assertEqual({r["date"] for r in rows}, {"2025"})
        self.assertEqual(self.backup.read_text(), self.saved)

    def test_same_edition_disagreement_does_not_rewrite_validated_history(self):
        def collect(code):
            page = json.loads(self.saved)[wdi.INDICATORS.index(code)]
            page[1][0]["value"] = 1
            return page
        with mock.patch.object(wdi, "TODAY", date(2026, 12, 27)), mock.patch.object(wdi, "collect", side_effect=collect):
            wdi.build(self.data, self.backup)
        self.assertEqual(json.loads(self.data.read_text()), self.baseline)
        self.assertEqual(self.backup.read_text(), self.saved)
