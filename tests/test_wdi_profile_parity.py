"""Cross-profile regression: shared validation with distinct completeness contracts."""
from datetime import datetime, timezone
import json
import unittest
from research.wdi_snapshot_prep import SERIES, validate_fixture
from research.economic_wdi_package_prep import FixtureRequest, validate_fixture_pages

NOW = datetime(2026,11,30,tzinfo=timezone.utc)


def payload(rows):
    meta = {"sourceid":"2","page":1,"pages":1,"per_page":10,
            "total":len(rows),"lastupdated":"2026-11-01"}
    return json.dumps([meta,rows]).encode()


def row(code, value):
    return {"indicator":{"id":SERIES},"countryiso3code":code,"date":"2024",
            "value":value,"unit":"","obs_status":"","decimal":1}


class WdiProfileParityTests(unittest.TestCase):
    def setUp(self):
        self.request = FixtureRequest(SERIES,("AAA","BBB"),2024,2024,NOW)

    def legacy(self, raw):
        return validate_fixture([raw],economies=["AAA","BBB"],years=[2024],retrieved_at=NOW)

    def strict(self, raw):
        return validate_fixture_pages(self.request,[raw])

    def test_same_cells_and_hashes(self):
        raw=payload([row("BBB",None),row("AAA",-1.25)])
        a,b=self.legacy(raw),self.strict(raw)
        self.assertEqual(a.page_digests,b.page_hashes)
        self.assertEqual([(r.code,r.period,r.value,r.page_digest) for r in a.rows],
                         [(r.code,str(r.year),r.value,r.page_sha256) for r in b.rows])
        self.assertEqual(a.missing_pairs,())
        self.assertEqual(a.null_values,b.counts["not_reported"])

    def test_missing_cell_remains_distinct_from_null(self):
        raw=payload([row("AAA",None)])
        a=self.legacy(raw)
        self.assertEqual(a.missing_pairs,(("BBB","2024"),))
        self.assertEqual(a.null_values,1)
        with self.assertRaises(ValueError):
            self.strict(raw)

    def test_both_reject_duplicate_json_and_nonfinite(self):
        raw=payload([row("AAA",1),row("BBB",2)])
        for bad in (raw.replace(b'"value": 1',b'"value": 1, "value": 2'),
                    raw.replace(b'"value": 1',b'"value": NaN')):
            for parser in (self.legacy,self.strict):
                with self.assertRaises(ValueError):
                    parser(bad)
