"""Offline WDI schema tests; payloads are fictional."""
from datetime import datetime, timezone
from decimal import Decimal
from hashlib import sha256
import json
import unittest

from research.wdi_snapshot_prep import SERIES, validate_fixture

NOW = datetime(2026,11,30,tzinfo=timezone.utc)


def row(c, y, v, **kw):
    return dict(countryiso3code=c, date=str(y), indicator={"id":SERIES},
                value=v, **kw)


def page(n, rows, **kw):
    meta = dict(page=n, pages=2, per_page=1, total=2,
                sourceid="2", lastupdated="2026-11-20")
    meta.update(kw)
    return json.dumps([meta, rows], separators=(",",":")).encode()


class WDISnapshotTests(unittest.TestCase):
    def setUp(self):
        self.p1 = page(1,[row("AAA",2024,-2.1,obs_status="E")])
        self.p2 = page(2,[row("BBB",2024,None)])
        self.args = dict(economies=["AAA","BBB"], years=[2023,2024], retrieved_at=NOW)

    def parse(self, pages, **kw):
        return validate_fixture(pages, **(self.args | kw))

    def test_complete_pages_order_independent_and_lineage(self):
        result = self.parse([self.p2,self.p1])
        self.assertEqual(result,self.parse([self.p1,self.p2]))
        self.assertEqual(result.requested_pairs,4)
        self.assertEqual(result.null_values,1)
        self.assertEqual(result.missing_pairs,(("AAA","2023"),("BBB","2023")))
        self.assertEqual(result.rows[0].value,Decimal("-2.1"))
        self.assertEqual(result.rows[0].observation_status,"E")
        self.assertEqual(result.rows[0].page_digest,sha256(self.p1).hexdigest())
        self.assertIsNone(result.rows[0].public_at)
        self.assertEqual(result.rows[0].known_at,NOW)

    def test_partial_duplicate_and_mixed_pages_fail(self):
        for pages in ([self.p1],[self.p1,self.p1],
                      [self.p1,page(2,[row("BBB",2024,None)],lastupdated="2026-11-21")],
                      [self.p1,page(2,[])],
                      [self.p1,page(2,[row("AAA",2024,1)])]):
            with self.subTest(pages=pages), self.assertRaises(ValueError):
                self.parse(pages)

    def test_wrong_source_dates_and_scope(self):
        for p in (page(2,[row("BBB",2024,1)],sourceid="57"),
                  page(2,[row("BBB",2024,1)],lastupdated="2027-01-01"),
                  page(2,[row("WLD",2024,1)]),
                  page(2,[row("BBB",2022,1)]),
                  page(2,[row("BBB",2024,1,unit="USD")])):
            with self.assertRaises(ValueError):
                self.parse([self.p1,p])

    def test_no_nan_bool_strings_or_missing_value(self):
        for v in (float("nan"),float("inf"),True,"4.2"):
            with self.assertRaises(ValueError):
                self.parse([self.p1,page(2,[row("BBB",2024,v)])])
        r = row("BBB",2024,None)
        del r["value"]
        with self.assertRaises(ValueError):
            self.parse([self.p1,page(2,[r])])

    def test_duplicate_json_key_is_rejected(self):
        p = self.p2.replace(b'"value":null',b'"value":1,"value":null')
        self.assertNotEqual(p,self.p2)
        with self.assertRaises(ValueError):
            self.parse([self.p1,p])

    def test_invalid_rights_scope_and_clock(self):
        for kw in ({"rights":"approved"},{"economies":["AAA","AAA"]},
                   {"years":[2027]},{"retrieved_at":datetime(2026,11,30)}):
            with self.assertRaises(ValueError):
                self.parse([self.p1,self.p2],**kw)
