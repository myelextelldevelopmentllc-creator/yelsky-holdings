"""Provenance and calendar boundaries for BEA state release packets."""

from datetime import date, timedelta
import json
from unittest import TestCase
from unittest.mock import patch

from research import state_releases as state


class StateReleases(TestCase):
    def test_eligible_by_publication_instead_of_period(self):
        book = state.published_state_releases("2026-12-25")
        self.assertEqual([r["published"] for r in book], [
            "2026-02-19T08:30-05:00", "2026-12-10T08:30-05:00", "2026-12-23T08:30-05:00",
        ])
        self.assertEqual([r["issue"] for r in book], ["BEA 26-10", "BEA 26-54", "BEA 26-56"])
        self.assertEqual([r["period"] for r in book], ["2024", "2025", "2026 Q3"])
        self.assertEqual([r["source"] for r in book], [
            "https://www.bea.gov/sites/default/files/2026-02/rpp0226.pdf",
            "https://www.bea.gov/sites/default/files/2026-12/rpp1226.pdf",
            "https://www.bea.gov/sites/default/files/2026-12/gdp3q26-3rd.pdf",
        ])
        for index, release in enumerate(book):
            day = date.fromisoformat(release["published"][:10])
            earlier = state.published_state_releases(day.isoformat())
            self.assertEqual(earlier, book[:index])
            self.assertNotIn(release["source"], json.dumps(earlier))
            tomorrow = (day + timedelta(days=1)).isoformat()
            self.assertEqual(state.published_state_releases(tomorrow), book[:index + 1])
        self.assertEqual(state.published_state_releases("2025-12-31"), [])
        self.assertIn("nonmetro", book[0]["metro"])
        self.assertNotIn("2009", json.dumps(book[0]))
        self.assertEqual(book[1]["revisions"], {"realPce": "2021–2024", "realIncome": "2009–2024"})
        self.assertEqual(book[2]["revisions"], {"income": "2026 Q1 and Q2"})

    def test_original_geography_and_published_precision(self):
        book = state.published_state_releases("2026-12-25")
        codes = [r[0] for r in book[0]["rows"]]
        self.assertEqual(len(set(codes)), 52)
        self.assertEqual(codes[0], "US")
        self.assertIn("DC", codes)
        us = [[2.9, 2.9, 100], [2.6, 2.5, 100], [4.3, 4.3]]
        for i, release in enumerate(book):
            self.assertEqual(release["columns"], ["realPce", "realIncome", "rpp"] if i < 2 else ["gdp", "income"])
            rows = release["rows"]
            self.assertEqual([r[0] for r in rows], codes)
            self.assertEqual(rows[0][1:], us[i])
            for row in rows:
                self.assertEqual(len(row), len(us[i])+1)
                for cell in row[1:]:
                    self.assertIn(type(cell), (int, float))
                    self.assertEqual(cell, round(cell, 1))

    def test_reject_date_and_content_errors(self):
        for day in [None, "", "2026-02-29", "2026-W30-3", "20261225", "2026-12-23T21:00", True]:
            with self.assertRaises(ValueError):
                state.published_state_releases(day)
        raw = state._BOOK.read_bytes()
        for old, new in [(b"08:30", b"07:30"), (b"110.7", b"110.8"), (b"www.bea.gov", b"invalid"),
                         (b'"DC"', b'"AL"'), (b'"realIncome"', b'"income"')]:
            changed = raw.replace(old, new, 1)
            self.assertNotEqual(changed, raw)
            with patch.object(state, "_BOOK") as resource:
                resource.read_bytes.return_value = changed
                with self.assertRaisesRegex(ValueError, "reviewed"):
                    state.published_state_releases("2026-12-25")
