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


# V2 acceptance tests. The eight original methods above remain byte-for-byte.
from datetime import datetime, timezone
import hashlib
import json
import sqlite3
import subprocess
import sys
from unittest.mock import patch

from research import factory_assignment_queue as queue_module

TREE = "d" * 40
BLOB = "e" * 40
REVIEWS = [dict(role="qa", reviewer="qa-reviewer", ledger_comment=201),
           dict(role="security-auditor", reviewer="security-reviewer", ledger_comment=202)]


def evidence(task, *, lane="write", base=BASE, head=HEAD, tree=TREE, paths=None, pins=None):
    return dict(assignment_id=task, lane=lane, base_sha=base, head_sha=head, tree_sha=tree,
                files=[dict(path=p, blob_sha=BLOB, mode="100644")
                       for p in sorted(paths or ["research/" + task + ".py"])],
                dependencies=sorted(pins or [], key=lambda pin: pin["id"]))


def digest(value):
    # Independent canonical JSON oracle (not the production digest function).
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"),
                                     ensure_ascii=True).encode("utf-8")).hexdigest()


def pin(task, value, phase="offline-ready"):
    return dict(id=task, phase=phase, tree_sha=value["tree_sha"], manifest_sha256=digest(value))


class QueueV2Tests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db = Path(self.tmp.name) / "queue.sqlite3"
        self.q = AssignmentQueue(self.db)

    def add(self, task, **kw):
        self.q.enqueue(manifest(task, **kw), registered_features=REG)

    def row(self, task):
        return next(r for r in self.q.status() if r["id"] == task)

    def freeze(self, task, value=None, worker="developer", role="global", ref=100):
        value = value or evidence(task)
        claim = self.q.claim(role, worker)
        self.assertEqual(claim["id"], task)
        self.q.offline_handoff(task, claim["claim_token"], manifest=value,
                               manifest_sha256=digest(value), ledger_comment=ref)
        return value

    def accept(self, task, value, **kw):
        args = dict(tree_sha=value["tree_sha"], manifest_sha256=digest(value), reviews=REVIEWS,
                    ledger_comment=203, actor="chief") | kw
        self.q.accept_offline(task, **args)

    def attach(self, task, value, **kw):
        args = dict(pr=10, base_sha=value["base_sha"], head_sha=value["head_sha"],
                    tree_sha=value["tree_sha"], manifest_sha256=digest(value),
                    ledger_comment=204, actor="chief") | kw
        self.q.attach_pr(task, **args)

    def mutate(self, sql, params=()):
        # Explicit local corruption fixture. The connection marker is not auth.
        with sqlite3.connect(self.db) as conn:
            conn.create_function("queue_v2_writer", 0, lambda: 1)
            conn.execute(sql, params)

    def test_native_migration_preserves_every_legacy_state_and_identity(self):
        old = Path(self.tmp.name) / "legacy.sqlite3"
        rows = [
            ("queued", None, None, None, None, None),
            ("claimed", "active", "legacy-token", None, None, None),
            ("review", "reviewer", None, 31, HEAD, None),
            ("held", "held-worker", None, 32, HEAD, None),
            ("merged", "merged-worker", None, 33, HEAD, MERGE),
            ("closed", "closed-worker", None, 34, HEAD, None),
        ]
        with sqlite3.connect(old) as conn:
            conn.execute(queue_module.SCHEMA)
            for state, worker, token, pr, head, merged in rows:
                conn.execute("INSERT INTO assignment VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                             (state, "global", 10, "global/" + state, '[]',
                              json.dumps(["research/" + state]), '[]', 9, state, worker, token, pr,
                              BASE if head else None, head, 8 if state in ("held", "merged", "closed") else None,
                              merged))
            original = conn.execute("SELECT * FROM assignment ORDER BY id").fetchall()
        before = datetime.now(timezone.utc)
        upgraded = AssignmentQueue(old)
        with sqlite3.connect(old) as conn:
            self.assertEqual(conn.execute("PRAGMA user_version").fetchone()[0], 2)
            fields = [r[1] for r in conn.execute("PRAGMA table_info(assignment)")][:16]
            self.assertEqual(conn.execute("SELECT " + ",".join(fields) + " FROM assignment ORDER BY id").fetchall(), original)
        events = upgraded.events()
        self.assertEqual(len(events), 6)
        for event in events:
            self.assertIsNone(event["from_state"])
            self.assertEqual(event["kind"], "migration_observed")
            self.assertGreaterEqual(datetime.fromisoformat(event["occurred_at_utc"]), before)
        self.assertEqual(AssignmentQueue(old).events(), events)
        # A real V1 active token and matching PR handoff remain usable in V2.
        upgraded.handoff("claimed", "legacy-token", pr=35, base_sha=BASE, head_sha=HEAD)
        upgraded.record_disposition("claimed", pr=35, ledger_comment=10, merged=True, merge_sha=MERGE)
        self.assertEqual(next(r for r in upgraded.status() if r["id"] == "claimed")["state"], "merged")

    def test_migration_rollback_and_unknown_schema_fail_closed(self):
        old = Path(self.tmp.name) / "rollback.sqlite3"
        with sqlite3.connect(old) as conn:
            conn.execute(queue_module.SCHEMA)
            conn.execute("CREATE TABLE assignment_event(unrelated TEXT)")
            before = conn.execute("PRAGMA table_info(assignment)").fetchall()
        with self.assertRaises(sqlite3.OperationalError):
            AssignmentQueue(old)
        with sqlite3.connect(old) as conn:
            self.assertEqual(conn.execute("PRAGMA user_version").fetchone()[0], 0)
            self.assertEqual(conn.execute("PRAGMA table_info(assignment)").fetchall(), before)
            self.assertEqual(conn.execute("SELECT name FROM sqlite_master WHERE type='trigger'").fetchall(), [])
            conn.execute("DROP TABLE assignment_event")
            conn.execute("PRAGMA user_version=1")
        self.assertEqual(AssignmentQueue(old).status(), [])
        with sqlite3.connect(old) as conn:
            conn.execute("PRAGMA user_version=99")
        with self.assertRaisesRegex(ValueError, "unsupported"):
            AssignmentQueue(old)

    def test_migrated_db_rejects_old_writer_and_event_edits(self):
        self.add("one")
        with sqlite3.connect(self.db) as conn:
            with self.assertRaises(sqlite3.OperationalError):
                conn.execute("UPDATE assignment SET state='merged' WHERE id='one'")
            self.assertEqual(conn.execute("SELECT state FROM assignment").fetchone()[0], "queued")
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute("UPDATE assignment_event SET actor='fake'")
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute("DELETE FROM assignment_event")
            conn.create_function("queue_v2_writer", 0, lambda: 1)
            conn.execute("DROP TRIGGER assignment_event_no_delete")
        with self.assertRaisesRegex(ValueError, "incomplete"):
            AssignmentQueue(self.db)

    def test_native_concurrent_migration(self):
        old = Path(self.tmp.name) / "parallel.sqlite3"
        with sqlite3.connect(old) as conn:
            conn.execute(queue_module.SCHEMA)
            conn.execute("INSERT INTO assignment(id,role,priority,branch,feature_ids,paths,dependencies,ledger_comment,state) "
                         "VALUES ('one','global',10,'global/one','[]','[\"research/one.py\"]','[]',1,'queued')")
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            result = list(pool.map(lambda i: AssignmentQueue(old).claim("global", f"worker-{i}"), range(8)))
        self.assertEqual(sum(r is not None for r in result), 1)
        self.assertEqual([e["kind"] for e in AssignmentQueue(old).events()], ["migration_observed", "claim"])

    def test_active_worker_released_but_frozen_path_and_feature_locks_retained(self):
        self.add("one")
        self.freeze("one")
        self.add("case", role="core", branch="core/case", feature_ids=["YEL-CORE-010"], paths=["Research/ONE.py"])
        self.add("ancestor", role="core", branch="core/ancestor", feature_ids=["YEL-CORE-010"], paths=["research"])
        self.add("feature", role="core", branch="core/feature")
        self.add("free", feature_ids=["YEL-CORE-012"])
        self.assertFalse(self.row("one")["worker_active"])
        self.assertTrue(self.row("one")["writer_reserved"])
        self.assertIsNone(self.q.claim("core", "different"))
        self.assertEqual(self.q.claim("global", "developer")["id"], "free")
        self.q.hold("one", ledger_comment=110, blocker_code="review")
        self.assertTrue(self.row("one")["writer_reserved"])
        self.assertIsNone(self.q.claim("core", "different"))

    def test_offline_ready_and_accepted_are_distinct_from_merged(self):
        self.add("parent")
        value = self.freeze("parent")
        self.assertEqual(self.row("parent")["phase"], "offline-ready")
        ready, accepted = pin("parent", value), pin("parent", value, "accepted")
        self.add("early", dependencies=["parent"], phase_dependencies=[ready], feature_ids=["YEL-CORE-010"])
        self.add("late", dependencies=["parent"], phase_dependencies=[accepted], feature_ids=["YEL-CORE-012"])
        self.add("legacy", dependencies=["parent"], feature_ids=[])
        a = self.q.claim("global", "developer")
        self.assertEqual(a["id"], "early")
        self.assertIsNone(self.q.claim("global", "worker2"))
        with self.assertRaisesRegex(ValueError, "dependency"):
            self.q.handoff("early", a["claim_token"], pr=15, base_sha=BASE, head_sha=HEAD)
        self.accept("parent", value)
        self.assertEqual(self.row("parent")["phase"], "accepted")
        self.assertEqual(self.q.claim("global", "worker2")["id"], "late")
        self.assertIsNone(self.q.claim("global", "worker3"))
        self.attach("parent", value)
        self.q.record_disposition("parent", pr=10, ledger_comment=205, merged=True, merge_sha=MERGE)
        self.assertEqual(self.q.claim("global", "worker3")["id"], "legacy")

    def test_merged_phase_requires_exact_merge_sha(self):
        self.add("parent")
        value = self.freeze("parent")
        self.accept("parent", value)
        self.attach("parent", value)
        self.q.record_disposition("parent", pr=10, ledger_comment=205, merged=True, merge_sha=MERGE)
        self.add("wrong", dependencies=["parent"], phase_dependencies=[dict(id="parent",phase="merged",merge_sha=HEAD)])
        self.add("right", dependencies=["parent"], phase_dependencies=[dict(id="parent",phase="merged",merge_sha=MERGE)])
        self.assertEqual(self.q.claim("global", "developer")["id"], "right")
        self.assertIsNone(self.q.claim("global", "other"))

    def test_read_only_lanes_can_review_same_paths_never_gain_writer_rights(self):
        self.add("parent")
        value = self.freeze("parent")
        ready = pin("parent", value)
        for lane, role, branch in (("review", "qa", "qa/review"), ("fixture", "global", "global/fixture")):
            self.add(lane, role=role, branch=branch, lane=lane, dependencies=["parent"],
                     phase_dependencies=[ready], paths=["research/parent.py"])
            a = self.q.claim(role, lane + "-worker")
            self.assertFalse(a["writer_reserved"])
            with self.assertRaisesRegex(ValueError, "read-only"):
                self.q.handoff(lane, a["claim_token"], pr=10, base_sha=BASE, head_sha=HEAD)
            wrong = evidence(lane, lane=lane, base=BASE, head=BASE, paths=["research/parent.py"], pins=[ready])
            with self.assertRaisesRegex(ValueError, "pinned dependency"):
                self.q.offline_handoff(lane, a["claim_token"], manifest=wrong, manifest_sha256=digest(wrong), ledger_comment=101)
            correct = evidence(lane, lane=lane, base=HEAD, head=HEAD, paths=["research/parent.py"], pins=[ready])
            self.q.offline_handoff(lane, a["claim_token"], manifest=correct, manifest_sha256=digest(correct), ledger_comment=101)
            self.accept(lane, correct)
            with self.assertRaises(ValueError):
                self.attach(lane, correct)
            with self.assertRaises(ValueError):
                self.q.record_disposition(lane, pr=10, ledger_comment=205, merged=True, merge_sha=MERGE)
            self.assertEqual(self.row(lane)["phase"], "accepted")
        self.assertTrue(self.row("parent")["writer_reserved"])

    def test_read_only_pin_and_lane_manifest_validation(self):
        self.add("parent")
        value = self.freeze("parent")
        ready = pin("parent", value)
        for changes in (dict(lane="review"), dict(lane="fixture",dependencies=["parent"]),
                        dict(lane="write",dependencies=["parent"],phase_dependencies=[ready,ready]),
                        dict(lane="write",dependencies=["parent"],phase_dependencies=[dict(ready,phase="tested")]),
                        dict(lane="write",dependencies=["parent"],phase_dependencies=[dict(ready,tree_sha="short")]),
                        dict(lane="write",dependencies=[],phase_dependencies=[ready]), dict(lane="unknown")):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.add("bad", **changes)
        self.add("wrong", lane="review", dependencies=["parent"], phase_dependencies=[dict(ready,tree_sha=BASE)])
        self.assertIsNone(self.q.claim("global", "reviewer"))

    def test_dependency_drift_invalidates_active_claim_and_transitive_evidence(self):
        self.add("parent")
        parent = self.freeze("parent")
        ready = pin("parent", parent)
        self.add("child", dependencies=["parent"], phase_dependencies=[ready], feature_ids=["YEL-CORE-010"])
        child = self.freeze("child", evidence("child", pins=[ready]), worker="child-worker", ref=101)
        self.add("grandchild", dependencies=["child"], phase_dependencies=[pin("child", child)], feature_ids=["YEL-CORE-012"])
        a = self.q.claim("global", "grand-worker")
        self.assertEqual(a["id"], "grandchild")
        self.q.hold("parent", ledger_comment=300, blocker_code="evidence")
        self.assertEqual(self.row("child")["evidence_status"], "invalid_or_stale")
        self.assertIsNone(self.row("child")["phase"])
        with self.assertRaises(ValueError):
            self.accept("child", child)
        grand = evidence("grandchild", pins=[pin("child", child)])
        with self.assertRaisesRegex(ValueError, "dependency"):
            self.q.offline_handoff("grandchild", a["claim_token"], manifest=grand, manifest_sha256=digest(grand), ledger_comment=102)
        self.q.requeue("parent", ledger_comment=301)
        self.assertIsNone(self.row("parent")["manifest_sha256"])
        self.assertTrue(any(e["kind"] == "offline_handoff" for e in self.q.events("parent")))

    def test_writer_release_requires_merged_dependency_even_after_offline_acceptance(self):
        self.add("parent")
        parent = self.freeze("parent")
        ready = pin("parent", parent)
        self.add("child", dependencies=["parent"], phase_dependencies=[ready], feature_ids=["YEL-CORE-010"])
        child = self.freeze("child", evidence("child", pins=[ready]), worker="child-worker", ref=101)
        self.accept("child", child)
        with self.assertRaisesRegex(ValueError, "dependency"):
            self.attach("child", child, pr=11)
        self.assertIsNone(self.row("child")["pr"])
        self.accept("parent", parent)
        self.attach("parent", parent)
        self.q.record_disposition("parent", pr=10, ledger_comment=205, merged=True, merge_sha=MERGE)
        self.attach("child", child, pr=11)
        self.q.record_disposition("child", pr=11, ledger_comment=206, merged=True, merge_sha=MERGE)
        self.assertEqual(self.row("child")["phase"], "merged")

    def test_handoff_integrity_and_stale_tokens_do_not_consume_claim(self):
        self.add("one")
        a = self.q.claim("global", "developer")
        value = evidence("one")
        negatives = [dict(value, assignment_id="other"), dict(value, lane="fixture"), dict(value, head_sha=BASE),
                     dict(value, files=[dict(path="research/other.py", blob_sha=BLOB, mode="100644")]),
                     dict(value, files=[dict(path="research/one.py", blob_sha=BLOB, mode="120000")]),
                     dict(value, files=value["files"] * 2), dict(value, tree_sha="bad"), dict(value, files=[])]
        for bad in negatives:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.q.offline_handoff("one", a["claim_token"], manifest=bad, manifest_sha256=digest(bad), ledger_comment=100)
        with self.assertRaisesRegex(ValueError, "digest"):
            self.q.offline_handoff("one", a["claim_token"], manifest=value, manifest_sha256="0"*64, ledger_comment=100)
        for token in ("wrong", "é", None, 0):
            with self.subTest(token=token), self.assertRaises(ValueError):
                self.q.offline_handoff("one", token, manifest=value, manifest_sha256=digest(value), ledger_comment=100)
        self.assertEqual(self.row("one")["state"], "claimed")
        self.assertEqual(len(self.q.events("one")), 2)
        self.q.offline_handoff("one", a["claim_token"], manifest=value, manifest_sha256=digest(value), ledger_comment=100)
        with self.assertRaises(ValueError):
            self.q.offline_handoff("one", a["claim_token"], manifest=value, manifest_sha256=digest(value), ledger_comment=100)
        self.assertNotIn(a["claim_token"], json.dumps(self.q.events()))
        self.assertNotIn(a["claim_token"], json.dumps(self.q.status()))

    def test_independent_review_receipts_and_exact_promotion_required(self):
        self.add("one")
        value = self.freeze("one")
        for overrides in (dict(reviews=[]), dict(actor="DEVELOPER"), dict(ledger_comment=100),
                          dict(reviews=[dict(role="qa",reviewer="DEVELOPER",ledger_comment=201)]),
                          dict(reviews=[dict(role="qa",reviewer="chief",ledger_comment=201)]),
                          dict(reviews=[dict(role="qa",reviewer="qa",ledger_comment=100)]),
                          dict(reviews=[dict(role="qa",reviewer="qa",ledger_comment=201)]*2),
                          dict(reviews=[REVIEWS[0],dict(REVIEWS[1],ledger_comment=201)]),
                          dict(reviews=[REVIEWS[0],dict(REVIEWS[1],reviewer="QA-REVIEWER")]),
                          dict(tree_sha=BASE),dict(manifest_sha256="0"*64)):
            with self.subTest(overrides=overrides), self.assertRaises(ValueError):
                self.accept("one", value, **overrides)
        with self.assertRaises(ValueError):
            self.attach("one", value)
        self.accept("one", value)
        for overrides in (dict(base_sha=MERGE), dict(head_sha=MERGE), dict(tree_sha=MERGE),
                          dict(manifest_sha256="0"*64),dict(actor="developer")):
            with self.subTest(overrides=overrides), self.assertRaises(ValueError):
                self.attach("one", value, **overrides)
        self.attach("one", value)
        with self.assertRaises(ValueError):
            self.q.record_disposition("one", pr=10, ledger_comment=205, merged=True, merge_sha=MERGE, actor="developer")
        self.q.hold("one", ledger_comment=206, blocker_code="security")
        with self.assertRaises(ValueError):
            self.q.record_disposition("one", pr=10, ledger_comment=207, merged=True, merge_sha=MERGE)
        self.q.record_disposition("one", pr=10, ledger_comment=208, merged=False)
        self.assertEqual(self.row("one")["state"], "closed")

    def test_tampered_retained_manifest_and_acceptance_fail_closed(self):
        self.add("one")
        value = self.freeze("one")
        self.accept("one", value)
        self.mutate("UPDATE assignment SET manifest_sha256=? WHERE id='one'", ("0"*64,))
        self.assertIsNone(self.row("one")["phase"])
        with self.assertRaises(ValueError):
            self.attach("one", value)
        self.mutate("UPDATE assignment SET manifest_sha256=? WHERE id='one'", (digest(value),))
        self.assertEqual(self.row("one")["phase"], "accepted")
        self.mutate("UPDATE assignment SET acceptance_sha256=? WHERE id='one'", ("0"*64,))
        self.assertIsNone(self.row("one")["phase"])
        with self.assertRaises(ValueError):
            self.attach("one", value)
        self.assertIsNone(self.row("one")["pr"])

    def test_close_offline_never_satisfies_dependencies_and_releases_only_own_lock(self):
        self.add("one")
        value = self.freeze("one")
        self.add("dependent", dependencies=["one"], phase_dependencies=[pin("one",value)], feature_ids=["YEL-CORE-010"])
        self.add("same", role="core", branch="core/same", paths=["research/one.py"])
        self.q.close_offline("one", tree_sha=TREE, manifest_sha256=digest(value), ledger_comment=300, actor="chief")
        self.assertEqual(self.row("one")["state"], "closed")
        self.assertFalse(self.row("one")["writer_reserved"])
        self.assertIsNone(self.q.claim("global", "other"))
        self.assertEqual(self.q.claim("core", "other")["id"], "same")

    def test_events_are_atomic_ordered_and_utc_with_structured_hold(self):
        self.add("one")
        before = self.q.events()
        with patch.object(queue_module, "_event", side_effect=RuntimeError("synthetic failure")):
            with self.assertRaises(RuntimeError):
                self.q.claim("global", "worker")
        self.assertEqual(self.row("one")["state"], "queued")
        self.assertEqual(self.q.events(), before)
        a = self.q.claim("global", "worker", ledger_comment=91)
        with self.assertRaises(ValueError):
            self.q.hold("one", ledger_comment=92, blocker_code="unstructured")
        self.q.hold("one", ledger_comment=92, actor="manager", blocker_code="environment")
        self.q.requeue("one", ledger_comment=93, actor="chief")
        b = self.q.claim("global", "worker", ledger_comment=94)
        self.assertNotEqual(a["claim_token"],b["claim_token"])
        events = self.q.events("one")
        self.assertEqual([e["kind"] for e in events], ["enqueue","claim","hold","requeue","claim"])
        self.assertEqual([e["ledger_comment"] for e in events], [1,91,92,93,94])
        self.assertEqual(events[2]["details"], {"blocker_code":"environment"})
        self.assertEqual(events[2]["actor"], "manager")
        self.assertEqual([e["sequence"] for e in events], sorted(e["sequence"] for e in events))
        for e in events:
            self.assertEqual(datetime.fromisoformat(e["occurred_at_utc"]).utcoffset(), timezone.utc.utcoffset(None))
        with self.assertRaises(ValueError):
            self.q.handoff("one", a["claim_token"], pr=11, base_sha=BASE, head_sha=HEAD)

    def test_actual_separate_process_race_for_path_and_worker(self):
        self.add("first", feature_ids=[], paths=["Research/Path"])
        self.add("second", feature_ids=[], paths=["research/path/file.py"])
        self.add("third", feature_ids=[], paths=["research/other.py"])
        cmd = [sys.executable,"-m","research.factory_assignment_queue","--db",str(self.db),"claim","global"]
        def attempt(i):
            # Same worker in all processes: only one lease permitted.
            return subprocess.run(cmd+["shared-worker"],capture_output=True,text=True,timeout=15)
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            results = list(pool.map(attempt,range(6)))
        self.assertEqual(sum(r.returncode == 0 and json.loads(r.stdout) is not None for r in results), 1)
        self.assertEqual(sum(r.returncode != 0 and "worker already holds" in r.stderr for r in results),5)
        self.assertEqual(self.q.claim("global","other")["id"],"third")
        self.assertIsNone(self.q.claim("global","another"))

    def test_native_cli_offline_handoff_and_event_round_trip(self):
        root=Path(self.tmp.name)
        registry=root/"registry.csv"
        registry.write_text("Feature ID\nYEL-CORE-009\n",encoding="utf-8")
        mf=root/"assignment.json"
        mf.write_text(json.dumps(manifest("cli")),encoding="utf-8")
        value=evidence("cli")
        ev=root/"evidence.json"
        ev.write_text(json.dumps(value),encoding="utf-8")
        rv=root/"reviews.json"
        rv.write_text(json.dumps(REVIEWS),encoding="utf-8")
        def run(*args, good=True):
            proc=subprocess.run([sys.executable,"-m","research.factory_assignment_queue","--db",str(self.db),*args],
                                capture_output=True,text=True,timeout=15)
            if good:
                self.assertEqual(proc.returncode,0,proc.stderr)
                return json.loads(proc.stdout)
            self.assertNotEqual(proc.returncode,0)
            return proc
        run("enqueue",str(mf),"--registry",str(registry),"--actor","chief")
        a=run("claim","global","worker","--ledger-comment","90")
        ev.write_text('{"assignment_id":"cli","assignment_id":"wrong"}',encoding="utf-8")
        run("offline-handoff","cli",a["claim_token"],str(ev),"--manifest-sha256",digest(value),"--ledger-comment","100",good=False)
        ev.write_text(json.dumps(value),encoding="utf-8")
        run("offline-handoff","cli",a["claim_token"],str(ev),"--manifest-sha256",digest(value),"--ledger-comment","100")
        pins=("--tree",TREE,"--manifest-sha256",digest(value),"--actor","chief")
        run("accept-offline","cli",*pins,"--reviews",str(rv),"--ledger-comment","203")
        run("attach-pr","cli",*pins,"--pr","10","--base",BASE,"--head",HEAD,"--ledger-comment","204")
        run("record-merged","cli","--pr","10","--merge-sha",MERGE,"--ledger-comment","205")
        self.assertEqual(run("status")[0]["phase"],"merged")
        self.assertEqual([e["kind"] for e in run("events","--task","cli")],
                         ["enqueue","claim","offline_handoff","offline_accepted","attach_pr","record_disposition"])

    def test_rehashed_row_cannot_replace_frozen_event_manifest(self):
        self.add("one")
        value = self.freeze("one")
        changed = dict(value, files=[dict(path="research/one.py", blob_sha="f"*40, mode="100644")])
        canonical = json.dumps(changed, sort_keys=True, separators=(",", ":"))
        self.mutate("UPDATE assignment SET offline_manifest=?,manifest_sha256=? WHERE id='one'",
                    (canonical,digest(changed)))
        self.assertIsNone(self.row("one")["phase"])
        with self.assertRaisesRegex(ValueError,"event lineage"):
            self.accept("one",changed)
        self.add("dependent", dependencies=["one"], phase_dependencies=[pin("one",changed)], feature_ids=[])
        self.assertIsNone(self.q.claim("global","worker"))

    def test_read_only_file_conflicting_with_known_pin_denied(self):
        self.add("parent")
        value=self.freeze("parent")
        ready=pin("parent",value)
        self.add("review",lane="review",dependencies=["parent"],phase_dependencies=[ready],paths=["research/parent.py"])
        a=self.q.claim("global","reviewer")
        correct=evidence("review",lane="review",base=HEAD,head=HEAD,paths=["research/parent.py"],pins=[ready])
        bad=dict(correct,files=[dict(correct["files"][0],blob_sha="f"*40)])
        with self.assertRaisesRegex(ValueError,"differs from pinned"):
            self.q.offline_handoff("review",a["claim_token"],manifest=bad,manifest_sha256=digest(bad),ledger_comment=101)
        self.q.offline_handoff("review",a["claim_token"],manifest=correct,manifest_sha256=digest(correct),ledger_comment=101)
        self.assertEqual(self.row("review")["phase"],"offline-ready")

    def test_corrupt_pr_or_missing_offline_ref_cannot_record_merge(self):
        self.add("one")
        value=self.freeze("one")
        self.accept("one",value)
        self.attach("one",value)
        self.mutate("UPDATE assignment SET pr=99 WHERE id='one'")
        with self.assertRaisesRegex(ValueError,"event lineage"):
            self.q.record_disposition("one",pr=99,ledger_comment=205,merged=True,merge_sha=MERGE)
        self.mutate("UPDATE assignment SET pr=10,offline_ref=NULL WHERE id='one'")
        with self.assertRaisesRegex(ValueError,"missing offline evidence"):
            self.q.record_disposition("one",pr=10,ledger_comment=205,merged=True,merge_sha=MERGE)
        self.assertEqual(self.row("one")["state"],"review")

    def test_cleared_offline_columns_cannot_disguise_candidate_as_legacy_pr(self):
        self.add("one")
        value=self.freeze("one")
        self.accept("one",value)
        self.attach("one",value)
        self.mutate("UPDATE assignment SET offline_ref=NULL,offline_manifest=NULL,manifest_sha256=NULL,"
                    "tree_sha=NULL,accepted_ref=NULL,acceptance=NULL,acceptance_sha256=NULL WHERE id='one'")
        self.assertIsNone(self.row("one")["phase"])
        with self.assertRaisesRegex(ValueError,"missing offline evidence"):
            self.q.record_disposition("one",pr=10,ledger_comment=205,merged=True,merge_sha=MERGE)
        self.assertEqual(self.row("one")["state"],"review")
