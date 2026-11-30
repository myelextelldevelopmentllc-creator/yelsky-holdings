from dataclasses import replace
from datetime import datetime, timezone
from decimal import Decimal
from hashlib import sha256
import json
import unittest

from research.economic_wdi_package_prep import FixtureRequest, validate_fixture_pages

RETRIEVED = datetime(2026,11,30,tzinfo=timezone.utc)
SERIES = "NY.GDP.MKTP.CD"


def row(code, year, value, **changes):
    return {"indicator":{"id":SERIES}, "countryiso3code":code, "date":str(year),
            "value":value, "unit":"", "obs_status":"", "decimal":0, **changes}


def page(p, rows, **changes):
    return json.dumps([{"sourceid":"2","page":p,"pages":2,"per_page":2,
                        "total":4,"lastupdated":"2026-11-01",**changes},rows]).encode()


class WdiPackagePreparationTests(unittest.TestCase):
    def setUp(self):
        self.req = FixtureRequest(SERIES,("AAA","BBB"),2023,2024,RETRIEVED)
        self.p1 = page(1,[row("AAA",2023,0),row("AAA",2024,None)])
        self.p2 = page(2,[row("BBB",2023,-1.25),row("BBB",2024,123)])

    def test_complete_package_provenance_missingness(self):
        result = validate_fixture_pages(self.req,[self.p2,self.p1])
        self.assertEqual(result.counts,{"requested_cells":4,"reported":3,"not_reported":1})
        self.assertEqual(result.rows[0].value,Decimal("0"))
        self.assertIsNone(result.rows[1].value)
        self.assertEqual(result.rows[2].value,Decimal("-1.25"))
        self.assertEqual(result.rows[2].page_sha256,sha256(self.p2).hexdigest())
        self.assertEqual(result.page_hashes,(sha256(self.p1).hexdigest(),sha256(self.p2).hexdigest()))
        self.assertFalse(result.public_release_known)

    def test_missing_duplicate_or_mixed_pages(self):
        for pages in ([self.p1],[self.p1,self.p1],
                      [self.p1,page(2,[row("BBB",2023,1),row("BBB",2024,2)],lastupdated="2026-11-02")],
                      [self.p1,page(2,[row("BBB",2023,1)])]):
            with self.subTest(pages=pages),self.assertRaises(ValueError):
                validate_fixture_pages(self.req,pages)

    def test_wrong_source_series_scope_and_duplicate_cells(self):
        for p in (page(2,[row("BBB",2023,1),row("BBB",2024,2)],sourceid=11),
                  page(2,[row("BBB",2023,1,indicator={"id":"SP.POP.TOTL"}),row("BBB",2024,2)]),
                  page(2,[row("WLD",2023,1),row("BBB",2024,2)]),
                  page(2,[row("AAA",2023,1),row("BBB",2024,2)]),
                  page(2,[row("BBB",2022,1),row("BBB",2024,2)])):
            with self.subTest(p=p),self.assertRaises(ValueError):
                validate_fixture_pages(self.req,[self.p1,p])

    def test_bad_numeric_and_absent_fields(self):
        for value in ("1",True,float("inf"),float("nan")):
            with self.subTest(value=value),self.assertRaises(ValueError):
                validate_fixture_pages(self.req,[self.p1,page(2,[row("BBB",2023,value),row("BBB",2024,2)])])
        absent = row("BBB",2023,1)
        del absent["value"]
        with self.assertRaises(ValueError):
            validate_fixture_pages(self.req,[self.p1,page(2,[absent,row("BBB",2024,2)])])

    def test_lexical_decimal_and_duplicate_json_key(self):
        raw = page(2,[row("BBB",2023,1.25),row("BBB",2024,2)])
        raw = raw.replace(b"1.25",b"1.25000000000000000001")
        result = validate_fixture_pages(self.req,[self.p1,raw])
        self.assertEqual(result.rows[2].value,Decimal("1.25000000000000000001"))
        with self.assertRaises(ValueError):
            validate_fixture_pages(self.req,[self.p1,raw.replace(b'"page": 2',b'"page": 2, "page": 2')])

    def test_bad_pagination_and_future_metadata(self):
        for changes in ({"total":5},{"per_page":0},{"page":True},{"pages":1},
                        {"lastupdated":"2026-12-01"},{"lastupdated":"2026-02-30"}):
            p = page(2,[row("BBB",2023,1),row("BBB",2024,2)],**changes)
            with self.subTest(changes=changes),self.assertRaises(ValueError):
                validate_fixture_pages(self.req,[self.p1,p])

    def test_request_scope_and_rights(self):
        for changes in ({"rights":"approved"},{"codes":("AAA","AAA")},{"codes":()},
                        {"first_year":1959},{"last_year":2027},{"indicator":"unsupported"},
                        {"retrieved_at":datetime(2026,11,30)}):
            with self.subTest(changes=changes),self.assertRaises(ValueError):
                replace(self.req,**changes)

    def test_error_payload_and_size(self):
        for raw in (b'[{"message":[{"value":"error"}]}]',b' ',b' '*2000001):
            with self.subTest(length=len(raw)),self.assertRaises(ValueError):
                validate_fixture_pages(self.req,[raw])
