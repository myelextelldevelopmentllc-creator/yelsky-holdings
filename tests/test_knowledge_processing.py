import hashlib
import json
from datetime import date
from pathlib import Path
import tempfile
import unittest
from io import BytesIO

from research.knowledge_extract import extract_batch, render
from research.knowledge_acquisition import ingest, search
from research.knowledge_discovery import normalize


class KnowledgeProcessingTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.originals = self.root / "originals"
        self.originals.mkdir()
        self.output = self.root / "extracted"
        self.manifest = self.root / "input.jsonl"
        self.registry = self.root / "registry.csv"
        self.registry.write_text("Feature ID,Feature,Priority,Status\nYEL-DEALS-005,WACC,P1,Planned\n")
        self.day = date(2026,11,28)

    def entry(self, name="fixture.csv", data=b"metric,value\ncost of capital,0.0875\n", **kw):
        (self.originals/name).write_bytes(data)
        row = dict(document_id="fixture",path=name,title="Synthetic fixture",
                   source_url="https://example.org/research",feature_ids=["YEL-DEALS-005"],
                   original_sha256=hashlib.sha256(data).hexdigest(),reviewer="fixture",
                   reviewed_on="2026-11-27",review_until="2026-12-31",
                   rights_evidence="Synthetic test only",local_processing=True,
                   origin="local",source_revision="1")
        row.update(kw)
        return row

    def process(self,*rows):
        self.manifest.write_text("\n".join(json.dumps(r) for r in rows))
        return extract_batch(self.manifest,self.originals,self.output,self.registry,today=self.day)

    def test_csv_to_index_with_original_provenance(self):
        row=self.entry()
        self.assertEqual(self.process(row)["extracted"],1)
        audit=json.loads((self.output/"extraction-audit.jsonl").read_text())
        self.assertEqual(audit["original_sha256"],row["original_sha256"])
        db=self.root/"index.sqlite"
        ingest(self.output/"reviewed.jsonl",self.output,db,self.registry,today=self.day)
        self.assertEqual(search(db,"cost of capital",today=self.day)[0]["feature_ids"],["YEL-DEALS-005"])
        with self.assertRaises(ValueError):
            self.process(row)

    def test_denied_or_bad_hash_is_atomic(self):
        for kw in ({"local_processing":False},{"original_sha256":"bad"},
                   {"review_until":"2026-01-01"},{"feature_ids":["UNKNOWN"]}):
            with self.assertRaises(ValueError):
                self.process(self.entry(**kw))
            self.assertFalse(self.output.exists())

    def test_path_escape(self):
        with self.assertRaises(ValueError):
            self.process(self.entry(path="../outside.csv"))

    def test_xlsx_formula_preserved_as_text(self):
        try:
            from openpyxl import Workbook
        except ImportError:
            self.skipTest("Install modeling or brain extra")
        w=Workbook()
        w.active["A1"]="=1+2"
        buf=BytesIO()
        w.save(buf)
        text,audit=render(buf.getvalue(),".xlsx")
        self.assertIn("=1+2",text)
        self.assertTrue(audit["warnings"])

    def test_blank_pdf_requires_manual_review(self):
        try:
            from pypdf import PdfWriter
        except ImportError:
            self.skipTest("Install brain extra")
        w=PdfWriter()
        w.add_blank_page(width=72,height=72)
        buf=BytesIO()
        w.write(buf)
        with self.assertRaises(ValueError):
            render(buf.getvalue(),".pdf")

    def test_bibliographic_candidates_do_not_grant_rights(self):
        row={"display_name":"Example paper","doi":"https://doi.org/10.1234/TEST",
             "id":"https://openalex.org/W123","publication_year":2020,
             "open_access":{"is_oa":True}}
        a=normalize("openalex",{"results":[row,row]},["YEL-DEALS-005"],self.registry)
        b=normalize("crossref",{"message":{"items":[{"title":["Example paper"],"DOI":"10.1234/test"}]}},
                    ["YEL-DEALS-005"],self.registry)
        self.assertEqual(len(a),1)
        self.assertEqual(a[0]["candidate_id"],b[0]["candidate_id"])
        self.assertFalse(a[0]["local_processing"])
        self.assertEqual(a[0]["rights_status"],"unreviewed")

    def test_invalid_query_assignment_and_bounds(self):
        with self.assertRaises(ValueError):
            normalize("openalex",{"results":[]},["UNKNOWN"],self.registry)
        with self.assertRaises(ValueError):
            normalize("openalex",{"results":[{}]*101},["YEL-DEALS-005"],self.registry)
