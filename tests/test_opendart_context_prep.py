from datetime import date,datetime,timezone,timedelta
from decimal import Decimal
from hashlib import sha256
import json
import unittest
from research.opendart_context_prep import parse_master_fixture,parse_accounts_fixture,production_enabled

NOW=datetime(2024,4,3,3,tzinfo=timezone.utc)

def master_row(corp="00000001",stock="012340",day="20240401"):
    return f"<list><corp_code>{corp}</corp_code><corp_name>fixture</corp_name><stock_code>{stock}</stock_code><modify_date>{day}</modify_date></list>"

def master(*rows):
    return ("<result>"+"".join(rows)+"</result>").encode()

def row(**kw):
    return dict(rcept_no="20240401000001",stock_code="012340",bsns_year="2023",
                reprt_code="11014",fs_div="CFS",sj_div="IS",account_nm="fixture revenue",
                thstrm_dt="2023.07.01 ~ 2023.09.30",currency="KRW",
                thstrm_amount="1,200",thstrm_add_amount="3,500")|kw

def payload(*rows,status="000"):
    return json.dumps(dict(status=status,list=rows)).encode()

class ContextTests(unittest.TestCase):
    def setUp(self):
        self.m=parse_master_fixture(master(master_row()),retrieved_at=NOW)
    def parse(self,*rows,**kw):
        return parse_accounts_fixture(payload(*rows),self.m,**(dict(
            year="2023",report="11014",stocks=("012340",),corporations=("00000001",),retrieved_at=NOW)|kw))
    def test_snapshot_and_cutoffs(self):
        r=self.m.lookup("012340",as_of_public=NOW,as_of_known=NOW)
        self.assertEqual((r.corp_code,r.stock_code),("00000001","012340"))
        for key in ("as_of_public","as_of_known"):
            self.assertIsNone(self.m.lookup("012340",**(dict(as_of_public=NOW,as_of_known=NOW)|{key:NOW-timedelta(seconds=1)})))
    def test_ambiguous_and_unlisted(self):
        m=parse_master_fixture(master(master_row(),master_row("00000002"),master_row("00000003","")),retrieved_at=NOW)
        self.assertIsNone(m.lookup("012340",as_of_public=NOW,as_of_known=NOW))
        self.assertIsNone(m.rows[2].stock_code)
    def test_master_invalid(self):
        for raw in (master(master_row(),master_row()),master(master_row(day="20240404")),
                    master(master_row(stock="123")),b'<!DOCTYPE result [<!ENTITY e "a">]><result/>',b"<result/>"):
            with self.subTest(raw=raw),self.assertRaises(ValueError):
                parse_master_fixture(raw,retrieved_at=NOW)
    def test_scope_and_amount_roles(self):
        raw=payload(row(),row(fs_div="OFS",thstrm_amount="0",thstrm_add_amount="-"))
        a,b=parse_accounts_fixture(raw,self.m,year="2023",report="11014",stocks=("012340",),corporations=("00000001",),retrieved_at=NOW)
        self.assertEqual((a.scope,b.scope),("CFS","OFS"))
        self.assertEqual((a.current_amount,a.cumulative_amount),(Decimal("1200"),Decimal("3500")))
        self.assertEqual(b.current_amount,Decimal(0))
        self.assertIsNone(b.cumulative_amount)
        self.assertEqual(a.digest,sha256(raw).hexdigest())
    def test_bad_context(self):
        for change in (dict(fs_div="X"),dict(currency=""),dict(reprt_code="11011"),
                       dict(stock_code="999999"),dict(sj_div="BS"),dict(thstrm_amount="1,2"),
                       dict(thstrm_amount=True),dict(rcept_no="20240404000001")):
            with self.subTest(change=change),self.assertRaises(ValueError):
                self.parse(row(**change))
        with self.assertRaises(ValueError):
            self.parse(row(),row(thstrm_amount="2"))
    def test_period_currency_and_receipt_distinct(self):
        results=self.parse(row(),row(currency="USD"),row(rcept_no="20240402000001"),
                           row(thstrm_dt="different source period"))
        self.assertEqual(len({r.source_key for r in results}),4)
    def test_stale_master_and_rights(self):
        for kw in (dict(retrieved_at=NOW+timedelta(days=2)),dict(rights="approved"),dict(stocks=("999999",))):
            with self.subTest(kw=kw),self.assertRaises(ValueError):
                self.parse(row(),**kw)
        self.assertFalse(production_enabled())

    def test_candidate_never_verified_even_with_matching_response_code(self):
        a,=self.parse(row(corp_code="00000001"))
        self.assertIsNone(a.corporation)
        self.assertEqual(a.snapshot_corporation,"00000001")
        self.assertEqual(a.binding_status,"snapshot_candidate_unverified")
        self.assertEqual(a.receipt_prefix_day,date(2024,4,1))
        self.assertEqual((a.master_digest,a.master_retrieved_at),(self.m.digest,NOW))
        self.assertEqual(a.request_scope,(("012340","00000001"),))

    def test_explicit_corporation_scope_required_and_validated(self):
        with self.assertRaises(TypeError):
            parse_accounts_fixture(payload(row()),self.m,year="2023",report="11014",
                                   stocks=("012340",),retrieved_at=NOW)
        for kw in (dict(corporations=("00000002",)),dict(corporations=()),
                   dict(corporations=["00000001"]),dict(corporations=("bad",)),
                   dict(report=[])):
            with self.subTest(kw=kw),self.assertRaises(ValueError):
                self.parse(row(),**kw)

    def test_conflicting_response_corporation(self):
        for corp in ("00000002",None,1,""):
            with self.subTest(corp=corp),self.assertRaises(ValueError):
                self.parse(row(corp_code=corp))

    def multi(self,*rows,**kw):
        m=parse_master_fixture(master(master_row(),master_row("00000002","012341")),
                               retrieved_at=NOW)
        return parse_accounts_fixture(payload(*rows),m,**(dict(year="2023",
            report="11014",stocks=("012340","012341"),
            corporations=("00000001","00000002"),retrieved_at=NOW)|kw))

    def test_complete_multi_corporation_scope_order_independent(self):
        a=row()
        b=row(stock_code="012341",rcept_no="20240401000002")
        result=self.multi(a,b)
        self.assertEqual(result,self.multi(a,b))
        reversed_result=self.multi(b,a,stocks=("012341","012340"),
                                  corporations=("00000002","00000001"))
        self.assertEqual([x.source_key for x in result],[x.source_key for x in reversed_result])
        self.assertEqual([x.request_scope for x in result],[x.request_scope for x in reversed_result])
        self.assertEqual({x.snapshot_corporation for x in result},{"00000001","00000002"})
        self.assertTrue(all(x.corporation is None for x in result))

    def test_partial_or_extra_corporation_scope(self):
        for rows in ((row(),),(row(stock_code="012341"),),
                     (row(),row(stock_code="012342",rcept_no="20240401000003"))):
            with self.subTest(rows=rows),self.assertRaises(ValueError):
                self.multi(*rows)
        with self.assertRaises(ValueError):
            self.multi(row(),corporations=("00000001","00000001"))

    def test_cross_stock_receipt_conflict(self):
        with self.assertRaises(ValueError):
            self.multi(row(),row(stock_code="012341"))

    def test_receipt_prefix_is_not_public_availability_or_fiscal_date(self):
        a,=self.parse(row(rcept_no="20240403000001"))
        self.assertEqual(a.receipt_prefix_day,date(2024,4,3))
        self.assertFalse(hasattr(a,"public_at"))
        self.assertIsNone(a.corporation)
        with self.assertRaises(ValueError):
            self.parse(row(rcept_no="20240230000001"))
