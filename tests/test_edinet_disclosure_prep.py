from datetime import date, datetime, timezone, timedelta
from hashlib import sha256
import json
import unittest
from research.edinet_disclosure_prep import parse_fixture, fixture_format_eligible, fixture_window_eligible

DAY = date(2024,4,1)
NOW = datetime(2024,4,1,4,tzinfo=timezone.utc)


def row(**kw):
    return dict(seqNumber=1,docID="S0000001",parentDocID=None,edinetCode="E00001",
                secCode="01230",JCN="0000000000001",fundCode=None,
                issuerEdinetCode="E00002",subjectEdinetCode="E00003",
                ordinanceCode="010",formCode="030000",docTypeCode="120",
                periodStart="2023-04-01",periodEnd="2024-03-31",
                submitDateTime="2024-04-01 12:30",opeDateTime=None,
                withdrawalStatus="0",docInfoEditStatus="0",disclosureStatus="0",
                legalStatus="1",xbrlFlag="1",pdfFlag="1",attachDocFlag="0",
                englishDocFlag="0",csvFlag="1") | kw


def payload(rows, **kw):
    meta=dict(status="200",parameter={"date":DAY.isoformat(),"type":"2"},
              resultset={"count":len(rows)}) | kw
    return json.dumps({"metadata":meta,"results":rows}).encode()


class EdinetDisclosureTests(unittest.TestCase):
    def parse(self, rows):
        return parse_fixture(payload(rows),file_date=DAY,retrieved_at=NOW)

    def eligible(self, snapshot, mode=1, doc="S0000001", **kw):
        return fixture_format_eligible(snapshot,doc,mode,
            **(dict(as_of_public=NOW,as_of_known=NOW)|kw))

    def test_identifiers_provenance_and_jst(self):
        raw=payload([row()])
        snap=parse_fixture(raw,file_date=DAY,retrieved_at=NOW)
        r=snap.rows[0]
        self.assertEqual((r.filer_code,r.issuer_code,r.subject_code),("E00001","E00002","E00003"))
        self.assertEqual(r.security_code,"01230")
        self.assertEqual(r.corporate_number,"0000000000001")
        self.assertEqual(r.submitted_minute.astimezone(timezone.utc),NOW-timedelta(minutes=30))
        self.assertEqual(r.page_digest,sha256(raw).hexdigest())
        self.assertEqual(r.classification,"annual_report")

    def test_formats_and_extended_legal_status(self):
        s=self.parse([row(legalStatus="2")])
        self.assertEqual([self.eligible(s,m) for m in range(1,6)],[True,True,False,False,True])
        self.assertEqual(self.parse([row(docTypeCode="999")]).rows[0].classification,"unclassified")

    def test_all_blocking_states(self):
        for change in ({"withdrawalStatus":"1"},{"withdrawalStatus":"2"},
                       {"disclosureStatus":"1"},{"disclosureStatus":"2"},
                       {"disclosureStatus":"3"},{"legalStatus":"0"},
                       {"docInfoEditStatus":"1"},{"submitDateTime":None}):
            with self.subTest(change=change):
                self.assertFalse(self.eligible(self.parse([row(**change)])))

    def test_redacted_withdrawn_record(self):
        r=row(withdrawalStatus="2",legalStatus="0",edinetCode=None,
              secCode=None,JCN=None,issuerEdinetCode=None,subjectEdinetCode=None,
              ordinanceCode=None,formCode=None,docTypeCode=None,periodStart=None,
              periodEnd=None,submitDateTime=None)
        self.assertFalse(self.eligible(self.parse([r])))

    def test_parent_withdrawal_and_unknown_parent(self):
        child=row(seqNumber=2,docID="S0000002",parentDocID="S0000001")
        event=row(seqNumber=3,docID="S0000003",parentDocID="S0000001",withdrawalStatus="1")
        self.assertFalse(self.eligible(self.parse([child]),doc="S0000002"))
        self.assertTrue(self.eligible(self.parse([row(),child]),doc="S0000002"))
        s=self.parse([row(),child,event])
        self.assertFalse(self.eligible(s))
        self.assertFalse(self.eligible(s,doc="S0000002"))

    def test_linked_parent_identity_and_chronology_abstain(self):
        child=row(seqNumber=2,docID="S0000002",parentDocID="S0000001")
        for variant in ({"edinetCode":"E00009"},{"edinetCode":None},
                        {"JCN":"0000000000009"},{"submitDateTime":"2024-04-01 12:29"}):
            with self.subTest(variant=variant):
                self.assertFalse(self.eligible(self.parse([row(),child|variant]),doc="S0000002"))
        self.assertTrue(self.eligible(self.parse([row(),child]),doc="S0000002"))
        with self.assertRaisesRegex(ValueError,"operation before submission"):
            self.parse([row(opeDateTime="2024-04-01 12:29")])

    def test_linked_nonpublic_or_redacted_withdrawal_blocks_parent(self):
        for variant in ({"withdrawalStatus":"2","edinetCode":None,"submitDateTime":None},
                        {"disclosureStatus":"2"},{"legalStatus":"0"}):
            with self.subTest(variant=variant):
                event=row(seqNumber=2,docID="S0000002",parentDocID="S0000001")|variant
                self.assertFalse(self.eligible(self.parse([row(),event])))

    def test_duplicate_document_events_not_collapsed(self):
        s=self.parse([row(),row(seqNumber=2,disclosureStatus="1")])
        self.assertEqual(len(s.rows),2)
        self.assertFalse(self.eligible(s))
        with self.assertRaises(ValueError):
            self.parse([row(),row()])

    def test_cutoff_and_stale_snapshot(self):
        s=self.parse([row()])
        for key in ("as_of_public","as_of_known"):
            self.assertFalse(self.eligible(s,**{key:NOW-timedelta(microseconds=1)}))
            self.assertFalse(self.eligible(s,**{key:NOW+timedelta(hours=25)}))
        with self.assertRaises(ValueError):
            self.eligible(s,mode=0)

    def test_invalid_schema_and_rights(self):
        for kw in ({"legalStatus":"9"},{"pdfFlag":True},{"secCode":1230},
                   {"parentDocID":"S0000001"},{"periodStart":"2025-01-01"},
                   {"submitDateTime":"2024-04-01 14:30"}):
            with self.subTest(kw=kw),self.assertRaises(ValueError):
                self.parse([row(**kw)])
        for raw in (payload([row()],status="403"),payload([row()],resultset={"count":2}),
                    payload([row()]).replace(b'"status": "200"',b'"status": "200", "status": "200"')):
            with self.assertRaises(ValueError):
                parse_fixture(raw,file_date=DAY,retrieved_at=NOW)
        with self.assertRaises(ValueError):
            parse_fixture(payload([row()]),file_date=DAY,retrieved_at=NOW,rights="approved")

    def test_empty_list_is_not_coverage_claim(self):
        self.assertFalse(self.eligible(self.parse([])))

class EdinetWindowTests(unittest.TestCase):
    def make(self, day, rows, known=NOW):
        raw=payload(rows,parameter={"date":day.isoformat(),"type":"2"})
        return parse_fixture(raw,file_date=day,retrieved_at=known)

    def eligible(self, lists, doc="S0000001"):
        return fixture_window_eligible(lists,doc,1,as_of_public=NOW,as_of_known=NOW)

    def test_cross_day_event_blocks_parent_and_child(self):
        prior=DAY-timedelta(days=1)
        original=row(submitDateTime="2024-03-31 10:00")
        child=row(seqNumber=2,docID="S0000002",parentDocID="S0000001",
                  submitDateTime="2024-03-31 11:00")
        a=self.make(prior,[original,child])
        self.assertTrue(self.eligible([a,self.make(DAY,[])]))
        for flags in ({"withdrawalStatus":"1"},{"docInfoEditStatus":"1"},
                      {"disclosureStatus":"1"},{"disclosureStatus":"3"}):
            event=row(docID="S0000003",parentDocID="S0000001",**flags)
            b=self.make(DAY,[event])
            self.assertFalse(self.eligible([a,b]))
            self.assertFalse(self.eligible([a,b],doc="S0000002"))

    def test_missing_days_duplicate_days_and_old_refresh(self):
        prior=DAY-timedelta(days=1)
        a=self.make(prior,[row(submitDateTime="2024-03-31 10:00")])
        b=self.make(DAY,[])
        self.assertFalse(self.eligible([a]))
        self.assertFalse(self.eligible([a,b,b]))
        gap=self.make(DAY-timedelta(days=2),[row(submitDateTime="2024-03-30 10:00")])
        self.assertFalse(self.eligible([gap,b]))
        old=self.make(prior,[row(submitDateTime="2024-03-31 10:00")],NOW-timedelta(hours=2))
        self.assertFalse(self.eligible([old,b]))

    def test_invalid_requested_document(self):
        s=self.make(DAY,[row()])
        for doc in (None,"",123,"unknown"):
            self.assertFalse(self.eligible([s],doc=doc))

    def test_cyclic_and_deep_parents(self):
        a=row(parentDocID="S0000002")
        b=row(seqNumber=2,docID="S0000002",parentDocID="S0000001")
        self.assertFalse(self.eligible([self.make(DAY,[a,b])]))
        rows=[row(seqNumber=i+1,docID=f"S{i+1:07d}",
                  parentDocID=f"S{i:07d}" if i else None) for i in range(1100)]
        self.assertTrue(self.eligible([self.make(DAY,rows)],doc="S0001100"))
