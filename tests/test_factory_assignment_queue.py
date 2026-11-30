import concurrent.futures
from pathlib import Path
import tempfile
import unittest

from research.factory_assignment_queue import AssignmentQueue

REG={"YEL-CORE-009","YEL-CORE-010","YEL-CORE-012"}
BASE="a"*40
HEAD="b"*40
MERGE="c"*40


def manifest(task,**changes):
    return dict(id=task,role="global",priority=10,branch="global/"+task,
                feature_ids=["YEL-CORE-009"],paths=["research/"+task+".py"],
                dependencies=[],ledger_comment=1)|changes


class AssignmentQueueTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db=Path(self.tmp.name)/"queue.sqlite3"
        self.q=AssignmentQueue(self.db)

    def add(self,task,**kw):
        self.q.enqueue(manifest(task,**kw),registered_features=REG)

    def test_atomic_concurrent_claim(self):
        self.add("one")
        def attempt(i):
            return AssignmentQueue(self.db).claim("global",f"worker-{i}")
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            results=list(pool.map(attempt,range(8)))
        self.assertEqual(sum(r is not None for r in results),1)
        self.assertEqual(self.q.status()[0]["state"],"claimed")
        self.assertNotIn("token",self.q.status()[0])

    def test_overlapping_files_and_features_block_cross_role(self):
        self.add("one")
        self.add("two",role="core",branch="core/two",feature_ids=["YEL-CORE-010"],
                 paths=["Research/ONE.py"])
        self.add("three",role="core",branch="core/three",feature_ids=["YEL-CORE-009"])
        self.add("four",role="core",branch="core/four",feature_ids=["YEL-CORE-012"])
        self.q.claim("global","worker")
        self.assertEqual(self.q.claim("core","other")["id"],"four")
        self.assertIsNone(self.q.claim("core","third"))

    def test_handoff_retains_lock_and_verified_merge_releases_dependency(self):
        self.add("one")
        self.add("two",dependencies=["one"],feature_ids=["YEL-CORE-010"])
        a=self.q.claim("global","worker")
        self.assertIsNone(self.q.claim("global","other"))
        self.q.handoff("one",a["claim_token"],pr=10,base_sha=BASE,head_sha=HEAD)
        self.assertIsNone(self.q.claim("global","other"))
        self.q.record_disposition("one",pr=10,ledger_comment=2,merged=True,merge_sha=MERGE)
        self.assertEqual(self.q.claim("global","other")["id"],"two")

    def test_closed_unmerged_does_not_unlock_dependency(self):
        self.add("one")
        self.add("two",dependencies=["one"])
        a=self.q.claim("global","worker")
        self.q.handoff("one",a["claim_token"],pr=10,base_sha=BASE,head_sha=HEAD)
        self.q.record_disposition("one",pr=10,ledger_comment=2,merged=False)
        self.assertIsNone(self.q.claim("global","other"))

    def test_hold_requires_explicit_requeue_and_invalidates_old_token(self):
        self.add("one")
        self.add("two")
        a=self.q.claim("global","worker")
        self.q.hold("one",ledger_comment=2)
        self.assertIsNone(self.q.claim("global","other"))
        self.q.requeue("one",ledger_comment=3)
        b=self.q.claim("global","other")
        self.assertNotEqual(a["claim_token"],b["claim_token"])
        with self.assertRaises(ValueError):
            self.q.handoff("one",a["claim_token"],pr=10,base_sha=BASE,head_sha=HEAD)

    def test_bad_scope_duplicate_ids_and_dependency_rejected(self):
        for kw in ({"paths":["../bad"]},{"paths":[".git/config"]},{"paths":["a//b"]},
                   {"feature_ids":["YEL-CORE-999"]},{"branch":"main"},
                   {"dependencies":["absent"]},{"priority":True},{"ledger_comment":False}):
            with self.subTest(kw=kw),self.assertRaises(ValueError):
                self.add("one",**kw)
        self.add("one")
        with self.assertRaises(ValueError):
            self.add("one")

    def test_priority_and_worker_exclusivity(self):
        self.add("later",priority=20)
        self.add("first",priority=0,feature_ids=["YEL-CORE-010"])
        self.assertEqual(self.q.claim("global","worker")["id"],"first")
        with self.assertRaises(ValueError):
            self.q.claim("global","worker")
        self.assertEqual(self.q.claim("global","other")["id"],"later")

    def test_no_disposition_without_matching_handoff(self):
        self.add("one")
        a=self.q.claim("global","worker")
        with self.assertRaises(ValueError):
            self.q.record_disposition("one",pr=10,ledger_comment=2,merged=True,merge_sha=MERGE)
        self.q.handoff("one",a["claim_token"],pr=10,base_sha=BASE,head_sha=HEAD)
        with self.assertRaises(ValueError):
            self.q.record_disposition("one",pr=11,ledger_comment=2,merged=True,merge_sha=MERGE)
        with self.assertRaises(ValueError):
            self.q.record_disposition("one",pr=10,ledger_comment=2,merged=True)
