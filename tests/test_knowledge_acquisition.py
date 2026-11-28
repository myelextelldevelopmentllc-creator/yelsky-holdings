import csv
from datetime import date
import hashlib
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

from research.knowledge_acquisition import ingest, search, revoke
from research.knowledge_candidates import notion_candidates, acquisition_queue

class KnowledgeAcquisitionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.db = self.root / "index.sqlite"
        self.manifest = self.root / "manifest.jsonl"
        self.registry = self.root / "registry.csv"
        self.registry.write_text("Feature ID,Feature,Priority,Status\nYEL-DEALS-005,WACC,P1,Planned\n")
        self.day = date(2026,11,28)

    def entry(self, doc="wacc", content="## Page 2\nWeighted average cost of capital.",
              filename=None, **changes):
        path = self.root / (filename or (doc + ".md"))
        path.write_text(content,encoding="utf-8")
        row = dict(document_id=doc,path=path.name,title="Synthetic WACC fixture",
                   source_url="https://example.org/reference",
                   feature_ids=["YEL-DEALS-005"],
                   sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                   reviewer="fixture reviewer",reviewed_on="2026-11-27",
                   review_until="2026-12-31",rights_evidence="Synthetic test only",
                   local_processing=True,origin="local",source_revision="1")
        row.update(changes)
        return row

    def run_batch(self,*rows):
        self.manifest.write_text("\n".join(json.dumps(r) for r in rows),encoding="utf-8")
        return ingest(self.manifest,self.root,self.db,self.registry,today=self.day)

    def test_incremental_and_versioned(self):
        a=self.entry()
        self.assertEqual(self.run_batch(a)["inserted_versions"],1)
        self.assertEqual(self.run_batch(a)["unchanged"],1)
        self.assertEqual(search(self.db,"capital",today=self.day)[0]["page"],2)
        b=self.entry(content="## Page 3\nRevised capital formula.",source_revision="2")
        self.run_batch(b)
        self.assertEqual(search(self.db,"capital",today=self.day)[0]["page"],3)
        self.assertEqual(search(self.db,"Weighted",today=self.day),[])
        (self.root/a["path"]).write_text("## Page 2\nWeighted average cost of capital.")
        with self.assertRaises(ValueError):
            self.run_batch(a)

    def test_deduplicates_bytes_not_provenance(self):
        self.run_batch(self.entry("a"),self.entry("b"))
        with sqlite3.connect(self.db) as con:
            self.assertEqual(con.execute("SELECT count(*) FROM kae_passages").fetchone()[0],1)
        self.assertEqual(len(search(self.db,"capital",today=self.day)),2)

    def test_fail_closed_and_atomic(self):
        a=self.entry("a")
        b=self.entry("b",local_processing=False)
        with self.assertRaises(ValueError):
            self.run_batch(a,b)
        self.assertFalse(self.db.exists())
        for changes in ({"feature_ids":["UNKNOWN"]},{"sha256":"bad"},{"review_until":"2026-01-01"},
                        {"source_url":"http://example.org/"},{"path":"../outside.md"}):
            with self.assertRaises(ValueError):
                self.run_batch(self.entry(**changes))
        self.run_batch(a)
        self.assertEqual(search(self.db,"capital",today=date(2027,1,1)),[])
        self.assertEqual(search(self.db,"capital",feature="UNKNOWN",today=self.day),[])

    def test_duplicate_id_and_old_review(self):
        a=self.entry()
        with self.assertRaises(ValueError):
            self.run_batch(a,a)
        self.run_batch(a)
        old=self.entry(content="Another text",reviewed_on="2026-11-26")
        with self.assertRaises(ValueError):
            self.run_batch(old)
        self.assertEqual(len(search(self.db,"capital",today=self.day)),1)

    def test_notion_metadata_is_not_approval(self):
        path=self.root/"notion.csv"
        with path.open("w",newline="") as h:
            w=csv.writer(h)
            w.writerow(["Name","Reference","Rights","Status","Features"])
            w.writerow(["Example","https://example.org","Claimed CC0","Reviewed","YEL-DEALS-005 · WACC"])
        r=notion_candidates(path,self.registry)
        self.assertEqual(r[0]["feature_ids"],["YEL-DEALS-005"])
        self.assertIs(r[0]["local_processing"],False)

    def test_feature_queue_reconciliation(self):
        p=self.root/"coverage.csv"
        with p.open("w",newline="") as h:
            w=csv.writer(h)
            w.writerow(["Feature ID","v0.2 feature-specific candidate sources","Scope and gap","Verification"])
            w.writerow(["YEL-DEALS-005","SEC EDGAR","Need input mapping","Unverified"])
        self.assertEqual(acquisition_queue(self.registry,p)[0]["state"],"needs-review")
        p.write_text(p.read_text()+"UNKNOWN,SEC,gap,pending\n")
        with self.assertRaises(ValueError):
            acquisition_queue(self.registry,p)

    def test_revocation_blocks_retrieval_and_reingest(self):
        a=self.entry()
        self.run_batch(a)
        self.assertTrue(revoke(self.db,"wacc","reviewer","permission withdrawn",today=self.day)["revoked"])
        self.assertEqual(search(self.db,"capital",today=self.day),[])
        with self.assertRaises(ValueError):
            self.run_batch(a)

    def test_source_reference_with_query_rejected(self):
        with self.assertRaises(ValueError):
            self.run_batch(self.entry(source_url="https://example.org/?token=example"))

    def test_private_file_permissions(self):
        import os
        if os.name != "posix":
            self.skipTest("POSIX permission check")
        self.run_batch(self.entry())
        self.assertEqual(self.db.stat().st_mode & 0o077,0)
        self.db.chmod(0o644)
        with self.assertRaises(ValueError):
            search(self.db,"capital",today=self.day)
        with self.assertRaises(ValueError):
            self.run_batch(self.entry(source_revision="2"))
        with self.assertRaises(ValueError):
            revoke(self.db,"wacc","reviewer","permission withdrawn",today=self.day)
