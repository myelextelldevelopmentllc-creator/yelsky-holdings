"""Public report and internal ledger consume the same reviewed FX editions."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from research import fx_publications
from research.report import _fx_reference_archive


class FXReportBinding(unittest.TestCase):
    def test_unknown_amount_or_publisher_rejected_before_report_export(self):
        original = fx_publications.published_fx_reference("2026-12-25")
        with TemporaryDirectory() as directory:
            altered = Path(directory) / "altered.json"
            for field in ("quote", "link", "release"):
                with self.subTest(field=field):
                    data = json.loads(json.dumps(original))
                    if field == "quote":
                        data[0]["rates"][5][-1] = "1.0694"
                    elif field == "link":
                        data[0]["link"] = "https://example.invalid"
                    else:
                        data[0]["release"] = "2026-12-18"
                    altered.write_text(json.dumps(data), encoding="utf-8")
                    with patch.object(fx_publications, "_BOOK", altered):
                        with self.assertRaisesRegex(ValueError, "differs from reviewed"):
                            _fx_reference_archive("2026-12-25")
        self.assertEqual(_fx_reference_archive("2026-12-25"), original)

    def test_independent_publication_and_fixing_cutoffs(self):
        # The Board observed the Friday EUR fix on the same day as the
        # ECB rate but did not release it until the following Monday.
        early = _fx_reference_archive("2026-12-18")
        later = _fx_reference_archive("2026-12-21")
        self.assertEqual(later[1:], early)
        self.assertEqual(early[0]["source"], "ECB")
        self.assertEqual(early[0]["anchor"], "EUR")
        self.assertEqual(early[0]["rates"][0], ["USD", "1.0704"])
        self.assertTrue(all(max(row["dates"]) <= "2026-12-11" for row in early if row["source"] == "H10"))
        self.assertEqual(later[0]["dates"][-1], "2026-12-18")
        self.assertIn("EUR", later[0]["inverted"])
        self.assertEqual(dict((code, values[-1]) for code, *values in later[0]["rates"])["EUR"], "1.0693")
        for bad in ("20261221", "2026-W52-1", "2026-12-21T00:00", "2026-02-29", None):
            with self.subTest(day=bad):
                with self.assertRaises(ValueError):
                    _fx_reference_archive(bad)

    def test_coverage_matches_authorized_public_release(self):
        book = _fx_reference_archive("2026-12-25")
        data = {(ccy, day): amount for issue in book if issue["source"] == "H10"
                for ccy, *values in issue["rates"] for day, amount in zip(issue["dates"], values, strict=True)}
        self.assertEqual(len(data), 1610)
        self.assertEqual(sum(v is None for v in data.values()), 69)
        self.assertEqual({day for (_, day), value in data.items() if value is None},
                         {"2026-10-12", "2026-11-11", "2026-11-26"})
        self.assertEqual(_fx_reference_archive("2026-09-20"), [])
