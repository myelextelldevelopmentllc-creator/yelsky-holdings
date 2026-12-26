"""Census and BEA Exhibit 18. Spot checks are in reported USD millions."""
from copy import deepcopy
from datetime import date, timedelta
import unittest
from unittest.mock import patch

from research import motor_trade as source


class PublicMotorTrade(unittest.TestCase):
    def test_release_cutoffs(self):
        self.assertEqual(source.published_motor_trade("2026-03-11"), {})
        days = ("03-12", "04-02", "05-05", "06-09", "07-07",
                "08-04", "09-03", "10-06", "11-04", "12-08")
        for i, name in enumerate(days, 1):
            day = date.fromisoformat("2026-" + name)
            before = source.published_motor_trade((day - timedelta(days=1)).isoformat())
            now = source.published_motor_trade(day.isoformat())
            self.assertEqual(now["editions"][:-1], before.get("editions", []))
            self.assertEqual(len(now["editions"]), i)
            self.assertEqual(now["editions"][-1]["published"][:10], day.isoformat())
        for value in ("20261208", "2026-02-29", "", "2026-01-01T00:00:00"):
            with self.assertRaises(ValueError):
                source.published_motor_trade(value)

    def test_original_national_totals_and_country_cells(self):
        series = source.published_motor_trade("2026-12-25")
        self.assertEqual(len(series["partners"]), 27)
        first, last = series["editions"][0], series["editions"][-1]
        self.assertEqual(first["exports"]["World"], (10372, 11173, 2868, 3847, 1406, 1523, 6098, 5803))
        self.assertEqual(first["imports"]["World"], (28528, 33589, 11767, 15562, 2936, 4608, 13825, 13419))
        self.assertEqual(last["published"], "2026-12-08T08:30-05:00")
        self.assertEqual((last["cb"], last["bea"], last["page"]), (196, 53, 38))
        self.assertEqual(last["imports"]["MEX"], (13678, 14125, 137534, 3045, 3410, 31317,
                                                 3491, 4194, 38203, 7142, 6522, 68013))
        self.assertEqual(last["exports"]["MEX"][0], 3702)
        self.assertEqual(last["exports"]["RUS"], (None,) * 12)
        self.assertEqual(last["imports"]["World"][0], 35257)
        self.assertEqual(last["imports"]["Other"][0], 2960)
        self.assertEqual(last["imports"]["World"][2], 340182)
        self.assertEqual(sum(last["imports"]["World"][5::3]), 340181)

    def test_all_earlier_and_later_month_cells_are_retained(self):
        rows = source.published_motor_trade("2026-12-08")["editions"]
        cells = [v for r in rows for k in ("exports", "imports") for series in r[k].values() for v in series]
        self.assertEqual((len(cells), cells.count(None)), (4640, 224))
        compared = 0
        for older, newer in zip(rows, rows[1:]):
            for flow in ("exports", "imports"):
                for code, data in newer[flow].items():
                    prior = older[flow][code]
                    self.assertEqual(prior[::len(prior)//4], data[1::3])
                    compared += 4
        self.assertEqual(compared, 1440)

    def test_malformed_or_changed_input_does_not_publish(self):
        for value in (None, True, 0, 13677, 13679, -1, "13678", 1e308):
            changed = deepcopy(list(source._OBSERVATIONS))
            grid = list(changed[-1][1])
            row = source._IMPORTS.index("MEX")
            grid[row] = (value, *grid[row][1:])
            changed[-1] = (changed[-1][0], tuple(grid))
            with patch.object(source, "_OBSERVATIONS", tuple(changed)):
                with self.assertRaises(ValueError):
                    source.published_motor_trade("2026-12-25")
        with patch.object(source, "_OBSERVATIONS", source._OBSERVATIONS[:-1]):
            with self.assertRaises(ValueError):
                source.published_motor_trade("2026-12-25")
