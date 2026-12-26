"""A dated, non-price SEC directory is available only on an equivalent full publication."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import tomllib
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from research.bulk import import_bulk
from research.database import connect
from research.directory_publication import REFERENCE_DIGEST, directory_digest, public_directory
from research.report import build_report
from research.sec_issuers import reconcile, seed
from test_pipeline import SUBMISSIONS, TICKERS, meta
from test_research import fixture_facts


class PublicDirectory(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.db = connect(self.root / "private.sqlite")
        self.addCleanup(self.db.close)
        source = dict(TICKERS, another=dict(TICKERS["2"], ticker="AAPL.B"))
        self.snapshot = seed(self.db, source, meta(source))
        for filename, payload in [("submissions", SUBMISSIONS), ("facts", fixture_facts())]:
            with ZipFile(self.root / filename, "w") as archive:
                archive.writestr("CIK0000320193.json", json.dumps(payload))
        import_bulk(self.db, self.root / "submissions", self.root / "facts", as_of="2026-11-15")
        self.assertEqual((1, 1), reconcile(self.db, self.snapshot, "2026-11-15"))
        self.db.execute("UPDATE listing_snapshots SET created_at=?", ("2026-12-25T16:44:14+00:00",))
        self.row = dict(self.db.execute("""SELECT ticker,exchange,l.cik,security_name AS name,i.sic
            FROM listing_observations l JOIN issuers i ON i.cik=l.cik""").fetchone())
        self.current = dict(self.db.execute("SELECT * FROM listing_snapshots").fetchone())

    def view(self, *, day="2026-12-25", change=None, rows=None):
        return public_directory(self.db, {**self.current, **(change or {})}, day,
                                [deepcopy(self.row)] if rows is None else rows)

    def test_reference_matches_full_previously_published_population(self):
        receipt = self.view()
        self.assertEqual(receipt["fields_sha256"], REFERENCE_DIGEST)
        self.assertEqual(receipt["source_commit"], "07119672daf2c5ab6790446a2f717b5438494ffd")
        self.assertEqual(receipt["retrieved_at"], "2026-12-19T15:07:06.876145+00:00")
        self.assertNotEqual(receipt["build_commit"], receipt["source_commit"])
        self.assertEqual(directory_digest(receipt["rows"]), REFERENCE_DIGEST)
        self.assertEqual(len(receipt["rows"]), 5819)
        self.assertEqual(len({x[2] for x in receipt["rows"]}), 4471)
        self.assertEqual(len({tuple(x[:2]) for x in receipt["rows"]}), 5819)
        self.assertEqual(sum(x[4] is None for x in receipt["rows"]), 81)
        self.assertTrue(all(len(x) == 5 for x in receipt["rows"]))
        self.assertEqual(receipt["comparison"]["symbols"], 1)
        self.assertEqual(receipt["comparison"]["issuers"], 1)
        self.assertNotIn("private.sqlite", json.dumps(receipt))

    def test_reference_is_not_sent_to_partial_or_other_issuers(self):
        for k, value in [("name", "Altered name"), ("ticker", "X"), ("cik", "0000000099"),
                         ("sic", "123"), ("exchange", "N")]:
            self.assertIsNone(self.view(rows=[{**self.row, k: value}]))
        self.assertIsNone(self.view(rows=[]))
        self.assertIsNone(self.view(rows=[self.row, self.row]))
        for field in ("source_file", "classification", "reason"):
            with self.subTest(field=field):
                before = self.db.execute("SELECT "+field+" FROM listing_observations").fetchone()[0]
                self.db.execute("UPDATE listing_observations SET "+field+"='other'")
                self.assertIsNone(self.view())
                self.db.execute("UPDATE listing_observations SET "+field+"=?", (before,))

    def test_redated_future_or_malformed_directories_are_not_compared(self):
        for day in ("2026-12-18", "2026-12-19", "2026-12-24", "2026-12-26"):
            self.assertIsNone(self.view(day=day))
        for change in ({"snapshot_id": "a"*64}, {"sec_snapshot_id": "a"*64},
                       {"created_at": "2026-12-25"}, {"created_at": "2026-12-25T01:15:00+05:00"},
                       {"created_at": "invalid"}):
            self.assertIsNone(self.view(change=change))
        with patch("research.directory_publication.REFERENCE") as path:
            path.read_text.return_value = '[["EXTRA"]]'
            with self.assertRaisesRegex(ValueError, "reviewed edition"):
                self.view()

    def test_generated_full_report_carries_one_reference_and_other_reports_none(self):
        root = Path(__file__).resolve().parents[1]
        rules = tomllib.loads((root / "pyproject.toml").read_text())
        self.assertIn("sec_directory_history.json", rules["tool"]["setuptools"]["package-data"]["research"])
        for day, sic, eligible in (("2026-12-19", None, False), ("2026-12-25", None, True),
                                  ("2026-12-25", self.row["sic"][:2], False)):
            dest = self.root / (day+(sic or "all")) / "index.html"
            dest.parent.mkdir()
            build_report(self.db, dest, day, sic_prefix=sic, external_data=True)
            data = json.loads(dest.read_text().split("const report=", 1)[1].split(";\nconst $", 1)[0])
            self.assertEqual("directory_reference" in data, eligible)
            if eligible:
                self.assertEqual(data["directory_reference"], self.view())
                self.assertEqual(data["row_count"], 1)
