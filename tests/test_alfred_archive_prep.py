"""Fictional values and intervals, not FRED content."""
from datetime import date, datetime, timezone
from decimal import Decimal
import json
import unittest

from research.alfred_archive_prep import parse_fixture, SERIES

START = date(2010, 1, 1)
END = date(2010, 12, 31)
NOW = datetime(2026, 11, 30, tzinfo=timezone.utc)
PERIOD = date(2009, 10, 1)


def row(start, end, value, period="2009-10-01"):
    return dict(date=period, realtime_start=start, realtime_end=end, value=value)


ROWS = [row("2010-01-01","2010-04-30","123.45"),
        row("2010-05-01","2010-07-31","124.56"),
        row("2010-08-01","2010-12-31",".")]


def payload(rows=ROWS, **changes):
    p = dict(realtime_start=str(START), realtime_end=str(END), units="lin",
             output_type=1, offset=0, count=len(rows), limit=100, observations=rows)
    p.update(changes)
    return json.dumps(p).encode()


class AlfredArchiveTests(unittest.TestCase):
    def parse(self, raw=None, **changes):
        args = dict(series=SERIES, window_start=START, window_end=END, retrieved_at=NOW)
        return parse_fixture(raw if raw is not None else payload(), **(args | changes))

    def test_inclusive_archive_bounds_and_missing_revision(self):
        f = self.parse()
        for d, value in [(date(2010,4,30),Decimal("123.45")),
                         (date(2010,5,1),Decimal("124.56")),
                         (date(2010,8,1),None)]:
            self.assertEqual(f.select(PERIOD,d,as_of_known=NOW).value,value)
        self.assertIsNone(f.select(PERIOD,date(2011,1,1),as_of_known=NOW))
        self.assertIsNone(f.select(PERIOD,date(2010,5,1),
                                  as_of_known=datetime(2026,11,29,tzinfo=timezone.utc)))

    def test_gap_is_unknown_not_forward_fill(self):
        f = self.parse(payload([ROWS[0], ROWS[2]]))
        self.assertIsNone(f.select(PERIOD,date(2010,5,1),as_of_known=NOW))

    def test_overlap_and_duplicate_rejected(self):
        for rows in ([ROWS[0],ROWS[0]], [ROWS[0],row("2010-04-30","2010-05-02","1")]):
            with self.assertRaises(ValueError):
                self.parse(payload(rows))

    def test_invalid_metadata_and_partial(self):
        for kw in ({"count":4},{"offset":1},{"limit":2},{"units":"pch"},
                   {"output_type":4},{"count":True},{"realtime_start":"2009-12-31"}):
            with self.subTest(kw=kw), self.assertRaises(ValueError):
                self.parse(payload(**kw))

    def test_invalid_rows(self):
        for r in (row("2010-01-01","2010-12-31","NaN"),
                  row("2010-01-01","2010-12-31",True),
                  row("2010-01-01","2010-12-31","-1"),
                  row("2010-01-01","2011-01-01","1"),
                  row("2010-01-01","2010-12-31","1",period="2009-11-01")):
            with self.assertRaises(ValueError):
                self.parse(payload([r]))

    def test_rights_and_request_scope_fail_closed(self):
        for kw in ({"rights":"approved"},{"series":"OTHER"},
                   {"retrieved_at":datetime(2026,11,30)}):
            with self.assertRaises(ValueError):
                self.parse(**kw)

    def test_archive_cannot_be_promoted_by_rights_label_or_fred_cache(self):
        from research.fred import fetch_fred, read_fred_snapshot
        from pathlib import Path
        import tempfile
        for rights in ("reviewed_public_domain", "free_api", "manual_import", "approved"):
            with self.subTest(rights=rights), self.assertRaises(ValueError):
                self.parse(rights=rights)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "legacy.json"
            path.write_bytes(payload())
            def denied(*args, **kwargs):
                self.fail("FRED transport invoked")
            self.assertEqual(fetch_fred("synthetic-key",path,opener=denied)["status"],"rights_blocked")
            self.assertEqual(read_fred_snapshot(path)["series"],[])
            self.assertEqual(path.read_bytes(),payload())
