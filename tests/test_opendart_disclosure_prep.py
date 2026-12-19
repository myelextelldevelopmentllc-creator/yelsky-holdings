from datetime import date, datetime, timezone, timedelta
from dataclasses import replace
from hashlib import sha256
import json
import unittest
from research.opendart_disclosure_prep import (
    FixtureQuery, ProviderStop, parse_fixture_pages, production_enabled,
)

NOW=datetime(2024,4,3,3,tzinfo=timezone.utc)
QUERY=FixtureQuery(date(2024,4,1),date(2024,4,3),NOW,page_count=1)


def row(n=1,**kw):
    return dict(rcept_no=f"20240401{n:06d}",corp_code="00000001",stock_code="012340",
                corp_cls="Y",rcept_dt="20240401",rm="",report_nm="Synthetic report",
                flr_nm="not retained")|kw


def page(n, rows, **kw):
    return json.dumps(dict(status="000",page_no=n,page_count=1,total_count=2,
                           total_page=2,list=rows)|kw).encode()


class DartDisclosureIntegrityTests(unittest.TestCase):
    def setUp(self):
        self.a=page(1,[row()])
        self.b=page(2,[row(2,rm="UW",stock_code="",corp_cls="E")])

    def test_complete_pages_and_lineage(self):
        s=parse_fixture_pages(QUERY,[self.b,self.a])
        self.assertEqual(s.status,"complete_returned_pages")
        self.assertEqual(s.page_digests,(sha256(self.a).hexdigest(),sha256(self.b).hexdigest()))
        self.assertEqual(s.rows[0].corporation,"00000001")
        self.assertEqual(s.rows[0].stock_code,"012340")
        self.assertIsNone(s.rows[1].stock_code)
        self.assertEqual(s.rows[0].stock_binding_status,"provider_reported_unverified")
        self.assertEqual(s.rows[1].stock_binding_status,"not_reported")
        self.assertEqual(s.rows[1].state,"withdrawn_as_observed")
        self.assertFalse(hasattr(s.rows[0],"report_nm"))
        self.assertFalse(hasattr(s.rows[0],"flr_nm"))

    def test_pagination_and_duplicate_receipt(self):
        for p in ([self.a],[self.a,self.a],[self.a,page(2,[row()])],
                  [self.a,page(2,[],total_count=3,total_page=3)],
                  [self.a,page(2,[row(2)],page_count=2)]):
            with self.subTest(p=p),self.assertRaises(ValueError):
                parse_fixture_pages(QUERY,p)

    def test_no_data_is_not_failure(self):
        s=parse_fixture_pages(QUERY,[b'{"status":"013","message":"fixture"}'])
        self.assertEqual(s.status,"no_data_reported")
        self.assertEqual(s.rows,())
        for p in ([self.a,b'{"status":"013"}'],
                  [b'{"status":"013","total_count":1}']):
            with self.assertRaises(ValueError):
                parse_fixture_pages(QUERY,p)

    def test_safe_error_categories(self):
        for status,category in (("010","authentication"),("012","ip_restricted"),
                                ("020","quota"),("800","maintenance"),
                                ("901","account_expired"),("999","unknown_status")):
            with self.assertRaises(ProviderStop) as cm:
                parse_fixture_pages(QUERY,[json.dumps({"status":status,"message":"secret-like fixture"}).encode()])
            self.assertEqual(str(cm.exception),category)

    def test_scope_and_identifier_validation(self):
        for change in ({"corp_code":"123"},{"stock_code":123456},{"corp_cls":"X"},
                       {"rcept_dt":"20240404"},{"rcept_no":"x"},{"rm":"Z"}):
            with self.subTest(change=change),self.assertRaises(ValueError):
                parse_fixture_pages(QUERY,[self.a,page(2,[row(2,**change)])])
        with self.assertRaises(ValueError):
            parse_fixture_pages(replace(QUERY,corp_code="00000002"),[self.a,self.b])

    def test_correction_not_inferred_parent(self):
        s=parse_fixture_pages(QUERY,[page(1,[row(rm="U")]),
                         page(2,[row(2,report_nm="[Revision of statements] synthetic")])])
        self.assertEqual(s.rows[0].state,"superseded_as_observed")
        self.assertEqual(s.rows[1].state,"amendment_or_correction_unlinked")
        self.assertFalse(hasattr(s.rows[1],"parent_id"))

    def test_public_and_local_cutoffs(self):
        s=parse_fixture_pages(QUERY,[self.a,page(2,[row(2,rcept_no="20240403000002",rcept_dt="20240403")])])
        for k in ("as_of_public","as_of_known"):
            args=dict(as_of_public=NOW,as_of_known=NOW)
            args[k]=NOW-timedelta(microseconds=1)
            self.assertEqual(s.visible_metadata(**args),())
        self.assertEqual(len(s.visible_metadata(as_of_public=NOW,as_of_known=NOW)),1)
        next_day=datetime(2024,4,3,15,tzinfo=timezone.utc)
        self.assertEqual(len(s.visible_metadata(as_of_public=next_day,as_of_known=next_day)),2)

    def test_receipt_prefix_and_explicit_filing_date_must_agree_in_fixture(self):
        for bad in (row(2,rcept_dt="20240402"),
                    row(2,rcept_no="20240230000002"),
                    row(2,rcept_no="20240403000002")):
            with self.subTest(bad=bad),self.assertRaises(ValueError):
                parse_fixture_pages(QUERY,[self.a,page(2,[bad])])
        self.assertFalse(production_enabled())

    def test_query_and_malformed_json_guards(self):
        for kw in ({"last_reprt_at":"Y"},{"rights":"approved"},{"page_count":101},
                   {"start":date(2023,1,1)},{"retrieved_at":datetime(2024,4,3)}):
            with self.subTest(kw=kw),self.assertRaises(ValueError):
                replace(QUERY,**kw)
        for p in (b'{"status":"000","status":"013"}',b'{"status":NaN}',b'x'*1000001):
            with self.assertRaises(ValueError):
                parse_fixture_pages(QUERY,[p])
        self.assertFalse(production_enabled())
