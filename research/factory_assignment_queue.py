"""Local Stage 0 assignment queue; advisory, not remote orchestration or authorization."""
import argparse
from contextlib import contextmanager
import csv
from datetime import datetime, timezone
import hashlib
import hmac
import json
from pathlib import Path, PurePosixPath
import re
import sqlite3
import uuid

ROLES = frozenset(("core","quant","global","corporate","brain","terminal","atlas","risk",
                   "qa","financial-auditor","data-auditor","security-auditor"))
BRANCH_PREFIX = {"corporate":"exposure","financial-auditor":"audit","data-auditor":"audit",
                 "security-auditor":"audit"}
LOCKED = ("claimed","review","held")
FEATURE = re.compile(r"YEL-[A-Z]+-[0-9]{3}")
IDENTIFIER = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}")
SHA = re.compile(r"[0-9a-f]{40}")
DIGEST = re.compile(r"[0-9a-f]{64}")
SCHEMA_VERSION = 2
LANES = frozenset(("write", "fixture", "review"))
PHASES = frozenset(("offline-ready", "accepted", "merged"))
REVIEW_ROLES = frozenset(("qa", "financial-auditor", "data-auditor", "security-auditor"))
BLOCKERS = frozenset(("unspecified", "dependency", "evidence", "review", "conflict",
                      "rights", "security", "environment", "owner", "test-failure"))
SCHEMA = """
CREATE TABLE IF NOT EXISTS assignment(
  id TEXT PRIMARY KEY, role TEXT NOT NULL, priority INTEGER NOT NULL,
  branch TEXT NOT NULL UNIQUE, feature_ids TEXT NOT NULL, paths TEXT NOT NULL,
  dependencies TEXT NOT NULL, ledger_comment INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('queued','claimed','review','held','merged','closed')),
  worker TEXT, token TEXT, pr INTEGER, base_sha TEXT, head_sha TEXT,
  disposition_ref INTEGER, merge_sha TEXT
);
"""


# Additive, transactional migration. Do not run old writers against a V2 database.
V1_COLUMNS = frozenset(("id", "role", "priority", "branch", "feature_ids", "paths",
                        "dependencies", "ledger_comment", "state", "worker", "token", "pr",
                        "base_sha", "head_sha", "disposition_ref", "merge_sha"))
V2_COLUMNS = {
    "lane": "TEXT NOT NULL DEFAULT 'write' CHECK(lane IN ('write','fixture','review'))",
    "phase_dependencies": "TEXT NOT NULL DEFAULT '[]'",
    "offline_manifest": "TEXT", "manifest_sha256": "TEXT", "tree_sha": "TEXT",
    "offline_ref": "INTEGER", "acceptance": "TEXT", "acceptance_sha256": "TEXT",
    "accepted_ref": "INTEGER", "blocker_code": "TEXT",
}
EVENT_SCHEMA = """
CREATE TABLE assignment_event(
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    task TEXT NOT NULL REFERENCES assignment(id),
    occurred_at_utc TEXT NOT NULL, kind TEXT NOT NULL,
    from_state TEXT, to_state TEXT NOT NULL,
    actor TEXT NOT NULL, ledger_comment INTEGER NOT NULL,
    details TEXT NOT NULL
)
"""
EVENT_COLUMNS = frozenset(("sequence", "task", "occurred_at_utc", "kind", "from_state",
                           "to_state", "actor", "ledger_comment", "details"))
V2_TRIGGERS = frozenset(("assignment_event_no_update", "assignment_event_no_delete",
                        "assignment_event_insert_v2", "assignment_insert_v2",
                        "assignment_update_v2", "assignment_delete_v2"))


def _columns(conn, table):
    return {r["name"] for r in conn.execute(f"PRAGMA table_info({table})")}


def _event(conn, task, kind, before, after, actor, reference, details=None):
    _identifier(actor)
    _positive(reference)
    conn.execute("""INSERT INTO assignment_event(task,occurred_at_utc,kind,from_state,to_state,
                 actor,ledger_comment,details) VALUES(?,?,?,?,?,?,?,?)""",
                 (task, datetime.now(timezone.utc).isoformat(), kind, before, after,
                  actor, reference, _json(details if details is not None else {})))


def _migrate(conn):
    version = conn.execute("PRAGMA user_version").fetchone()[0]
    if version not in (0, 1, SCHEMA_VERSION):
        raise ValueError("unsupported assignment queue schema version")
    if version == SCHEMA_VERSION:
        if (_columns(conn, "assignment") != V1_COLUMNS | V2_COLUMNS.keys()
                or _columns(conn, "assignment_event") != EVENT_COLUMNS
                or not V2_TRIGGERS <= {r[0] for r in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='trigger'")}):
            raise ValueError("incomplete assignment queue schema")
        return
    conn.execute(SCHEMA)
    if _columns(conn, "assignment") != V1_COLUMNS:
        raise ValueError("unexpected legacy assignment queue schema")
    for name, definition in V2_COLUMNS.items():
        conn.execute(f"ALTER TABLE assignment ADD COLUMN {name} {definition}")
    conn.execute(EVENT_SCHEMA)
    for operation in ("UPDATE", "DELETE"):
        conn.execute(f"""CREATE TRIGGER assignment_event_no_{operation.lower()}
            BEFORE {operation} ON assignment_event BEGIN
            SELECT RAISE(ABORT, 'assignment events are append-only'); END""")
    # V1 clients do not register this local connection marker. They may read, but
    # their writes fail rather than silently skipping V2 guards/events. This is
    # downgrade protection for cooperating clients, not authentication.
    for table, operations in (("assignment", ("INSERT", "UPDATE", "DELETE")),
                              ("assignment_event", ("INSERT",))):
        for operation in operations:
            conn.execute(f"""CREATE TRIGGER {table}_{operation.lower()}_v2
                BEFORE {operation} ON {table}
                WHEN queue_v2_writer() IS NOT 1 BEGIN
                SELECT RAISE(ABORT, 'V2 queue writer required'); END""")
    # These are present-time observations, not reconstructed historic transitions.
    for row in conn.execute("SELECT id,state,ledger_comment FROM assignment ORDER BY id"):
        _event(conn, row["id"], "migration_observed", None, row["state"], "migration",
               row["ledger_comment"], {"previous_schema": version or 1})
    conn.execute(f"PRAGMA user_version={SCHEMA_VERSION}")


def _identifier(value):
    if not isinstance(value,str) or not IDENTIFIER.fullmatch(value):
        raise ValueError("invalid assignment or worker identifier")


def _sha(value):
    if not isinstance(value,str) or not SHA.fullmatch(value):
        raise ValueError("full git SHA required")


def _positive(value):
    if type(value) is not int or not 1 <= value <= 2**63-1:
        raise ValueError("positive GitHub reference required")


def _path(value):
    if not isinstance(value,str) or len(value)>240 or not re.fullmatch(r"[A-Za-z0-9_.\-/]+",value):
        raise ValueError("invalid repository-relative file")
    parts=value.split("/")
    if any(p in ("",".","..") for p in parts) or parts[0].lower()==".git":
        raise ValueError("noncanonical or protected file path")
    if PurePosixPath(value).is_absolute():
        raise ValueError("absolute path forbidden")
    return value


def _unique_strings(values, *, allow_empty=False):
    if (type(values) is not list or (not values and not allow_empty) or len(values)>100
            or any(not isinstance(x,str) for x in values) or len(set(values))!=len(values)):
        raise ValueError("bounded unique string list required")
    return values


def _json(value):
    return json.dumps(value,separators=(",",":"),sort_keys=True)


def _digest(value):
    if not isinstance(value, str) or not DIGEST.fullmatch(value):
        raise ValueError("full SHA-256 required")


def _hash(value):
    return hashlib.sha256(_json(value).encode("utf-8")).hexdigest()


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate JSON field")
        result[key] = value
    return result


def _load_json(path):
    with path.open(encoding="utf-8") as stream:
        return json.load(stream, object_pairs_hook=_unique_object)


def _phase_pins(values, dependencies):
    if type(values) is not list or len(values) > 100:
        raise ValueError("bounded phase dependency list required")
    seen = set()
    for pin in values:
        if type(pin) is not dict or not isinstance(pin.get("phase"), str) or pin["phase"] not in PHASES:
            raise ValueError("explicit dependency phase required")
        expected = ({"id", "phase", "merge_sha"} if pin["phase"] == "merged" else
                    {"id", "phase", "tree_sha", "manifest_sha256"})
        if set(pin) != expected:
            raise ValueError("exact phase dependency pin required")
        _identifier(pin["id"])
        if pin["id"] not in dependencies or pin["id"] in seen:
            raise ValueError("duplicate or undeclared phase dependency")
        seen.add(pin["id"])
        if pin["phase"] == "merged":
            _sha(pin["merge_sha"])
        else:
            _sha(pin["tree_sha"])
            _digest(pin["manifest_sha256"])
    return sorted(values, key=lambda pin: pin["id"])


def _canonical_manifest(value, row):
    if type(value) is not dict or set(value) != {"assignment_id", "lane", "base_sha", "head_sha",
                                                 "tree_sha", "files", "dependencies"}:
        raise ValueError("exact offline manifest fields required")
    if (value["assignment_id"], value["lane"]) != (row["id"], row["lane"]):
        raise ValueError("offline manifest assignment or lane mismatch")
    for field in ("base_sha", "head_sha", "tree_sha"):
        _sha(value[field])
    if (value["base_sha"] == value["head_sha"]) != (row["lane"] != "write"):
        raise ValueError("read-only lane must use unchanged HEAD; writer must use distinct HEAD")
    files = value["files"]
    if type(files) is not list or not files or len(files) > 100:
        raise ValueError("bounded offline file manifest required")
    declared = set(json.loads(row["paths"]))
    seen = set()
    for entry in files:
        if type(entry) is not dict or set(entry) != {"path", "blob_sha", "mode"}:
            raise ValueError("exact offline file fields required")
        path = _path(entry["path"])
        if path not in declared or path.casefold() in seen:
            raise ValueError("offline file outside reservation or duplicate")
        seen.add(path.casefold())
        if entry["mode"] not in ("100644", "100755"):
            raise ValueError("offline manifest requires regular file mode")
        _sha(entry["blob_sha"])
    pins = _phase_pins(value["dependencies"], json.loads(row["dependencies"]))
    if {p["id"] for p in pins} != set(json.loads(row["dependencies"])):
        raise ValueError("every offline dependency must be pinned")
    return dict(value, files=sorted(files, key=lambda item: item["path"]), dependencies=pins)


def _review_records(reviews, row, actor, reference):
    if type(reviews) is not list or not 1 <= len(reviews) <= len(REVIEW_ROLES):
        raise ValueError("independent review receipts required")
    _identifier(row["worker"])
    roles, actors, refs = set(), set(), set()
    for review in reviews:
        if type(review) is not dict or set(review) != {"role", "reviewer", "ledger_comment"}:
            raise ValueError("exact independent review fields required")
        role, reviewer, ref = review["role"], review["reviewer"], review["ledger_comment"]
        _identifier(reviewer)
        _positive(ref)
        if (not isinstance(role, str) or role not in REVIEW_ROLES or role in roles
                or reviewer.casefold() in {row["worker"].casefold(), actor.casefold()}
                or reviewer.casefold() in actors or ref in refs
                or ref in (reference, row["offline_ref"], row["ledger_comment"])):
            raise ValueError("independent distinct reviewer and receipt required")
        roles.add(role)
        actors.add(reviewer.casefold())
        refs.add(ref)
    return sorted(reviews, key=lambda review: review["role"])


def _has_offline_evidence(conn, row):
    if any(row[field] is not None for field in
           ("offline_ref", "offline_manifest", "manifest_sha256", "tree_sha",
            "accepted_ref", "acceptance", "acceptance_sha256")):
        return True
    return conn.execute("""SELECT 1 FROM assignment_event WHERE task=? AND kind='offline_handoff'
                           AND sequence > COALESCE((SELECT MAX(sequence) FROM assignment_event
                               WHERE task=? AND kind='requeue'),0) LIMIT 1""",
                        (row["id"], row["id"])).fetchone() is not None


def _event_matches(conn, row, kind, actor, reference, details):
    # Requeue invalidates old evidence; an exact old row cannot be resurrected
    # merely by rewriting its digest. The journal is local, not a signature.
    retained = conn.execute("""SELECT * FROM assignment_event WHERE task=? AND kind=? AND
                              sequence > COALESCE((SELECT MAX(sequence) FROM assignment_event
                                  WHERE task=? AND kind='requeue'),0)
                              ORDER BY sequence DESC LIMIT 1""", (row["id"], kind, row["id"])).fetchone()
    if (retained is None or retained["actor"] != actor or retained["ledger_comment"] != reference
            or retained["details"] != _json(details)):
        raise ValueError("offline event lineage mismatch")
    return retained["sequence"]


def _stored_manifest(conn, row):
    if not row["offline_ref"] or not row["offline_manifest"]:
        raise ValueError("missing offline evidence")
    _positive(row["offline_ref"])
    _digest(row["manifest_sha256"])
    manifest = _canonical_manifest(json.loads(row["offline_manifest"], object_pairs_hook=_unique_object), row)
    if (_json(manifest) != row["offline_manifest"] or _hash(manifest) != row["manifest_sha256"]
            or any(manifest[k] != row[k] for k in ("base_sha", "head_sha", "tree_sha"))):
        raise ValueError("offline manifest integrity mismatch")
    _identifier(row["worker"])
    _event_matches(conn, row, "offline_handoff", row["worker"], row["offline_ref"],
                   {"manifest": manifest, "manifest_sha256": row["manifest_sha256"]})
    return manifest


def _stored_acceptance(conn, row):
    if not row["accepted_ref"] or not row["acceptance"]:
        raise ValueError("missing offline acceptance")
    _identifier(row["worker"])
    acceptance = json.loads(row["acceptance"], object_pairs_hook=_unique_object)
    if type(acceptance) is not dict or set(acceptance) != {"actor", "ledger_comment", "manifest_sha256", "reviews"}:
        raise ValueError("invalid offline acceptance")
    _identifier(acceptance["actor"])
    _positive(acceptance["ledger_comment"])
    if (acceptance["actor"].casefold() == row["worker"].casefold()
            or acceptance["ledger_comment"] != row["accepted_ref"]
            or acceptance["ledger_comment"] in (row["offline_ref"], row["ledger_comment"])
            or acceptance["manifest_sha256"] != row["manifest_sha256"]
            or acceptance["reviews"] != _review_records(acceptance["reviews"], row,
                                                        acceptance["actor"], row["accepted_ref"])
            or _json(acceptance) != row["acceptance"] or _hash(acceptance) != row["acceptance_sha256"]):
        raise ValueError("offline acceptance integrity mismatch")
    _event_matches(conn, row, "offline_accepted", acceptance["actor"], row["accepted_ref"],
                   {"acceptance": acceptance, "acceptance_sha256": row["acceptance_sha256"],
                    "tree_sha": row["tree_sha"]})
    return acceptance


def _dependency_snapshot(conn, row, *, release=False, visiting=frozenset(), memo=None):
    """Return the exact satisfied pins, or None. Never infer a merge from offline review."""
    if row["id"] in visiting:
        raise ValueError("cyclic assignment dependency")
    visiting = visiting | {row["id"]}
    if memo is None:
        memo = {}
    deps = json.loads(row["dependencies"])
    _unique_strings(deps, allow_empty=True)
    declared = {p["id"]: p for p in _phase_pins(json.loads(row["phase_dependencies"]), deps)}
    snapshot = []
    for task in sorted(deps):
        parent = conn.execute("SELECT * FROM assignment WHERE id=?", (task,)).fetchone()
        if parent is None or (release and parent["state"] != "merged"):
            return None
        pin = declared.get(task)
        if pin is None or pin["phase"] == "merged":
            if parent["state"] != "merged":
                return None
            _sha(parent["merge_sha"])
            if _has_offline_evidence(conn, parent):
                try:
                    _stored_manifest(conn, parent)
                    _stored_acceptance(conn, parent)
                except (ValueError, TypeError, KeyError):
                    return None
            actual = {"id": task, "phase": "merged", "merge_sha": parent["merge_sha"]}
        else:
            if parent["state"] not in ("review", "merged"):
                return None
            try:
                manifest = _stored_manifest(conn, parent)
                if pin["phase"] == "accepted":
                    _stored_acceptance(conn, parent)
                # A dependency's own evidence becomes unusable if any transitive pin drifts.
                if task in visiting:
                    raise ValueError("cyclic assignment dependency")
                if task not in memo:
                    memo[task] = _dependency_snapshot(conn, parent, visiting=visiting, memo=memo)
                if manifest["dependencies"] != memo[task]:
                    return None
            except (ValueError, TypeError, KeyError, RecursionError):
                return None
            actual = {"id": task, "phase": pin["phase"], "tree_sha": parent["tree_sha"],
                      "manifest_sha256": parent["manifest_sha256"]}
        if pin is not None and pin != actual:
            return None
        snapshot.append(actual)
    return snapshot


def _require_dependencies(conn, row, *, release=False):
    pins = _dependency_snapshot(conn, row, release=release)
    if pins is None:
        raise ValueError("dependency phase or exact pin not satisfied")
    return pins


def _require_candidate(conn, row, tree_sha, manifest_sha256):
    manifest = _stored_manifest(conn, row)
    _sha(tree_sha)
    _digest(manifest_sha256)
    if (row["tree_sha"], row["manifest_sha256"]) != (tree_sha, manifest_sha256):
        raise ValueError("offline candidate pin mismatch")
    if manifest["dependencies"] != _require_dependencies(conn, row):
        raise ValueError("offline dependency snapshot changed")
    return manifest


def _public(row):
    out=dict(row)
    out.pop("token",None)
    for field in ("feature_ids","paths","dependencies","phase_dependencies", "offline_manifest", "acceptance"):
        if out[field] is not None:
            out[field]=json.loads(out[field])
    out["worker_active"] = row["state"] == "claimed"
    out["writer_reserved"] = row["lane"] == "write" and row["state"] in LOCKED
    return out


class AssignmentQueue:
    """All callers must share the same local SQLite database, not a network filesystem."""

    def __init__(self,path):
        self.path=Path(path)
        self.path.parent.mkdir(parents=True,exist_ok=True)
        with self._transaction() as conn:
            _migrate(conn)

    @contextmanager
    def _transaction(self):
        conn=sqlite3.connect(self.path,timeout=10,isolation_level=None)
        conn.row_factory=sqlite3.Row
        conn.create_function("queue_v2_writer", 0, lambda: 1)
        try:
            conn.execute("PRAGMA foreign_keys=ON")
            conn.execute("PRAGMA recursive_triggers=ON")
            conn.execute("BEGIN IMMEDIATE")
            yield conn
            conn.execute("COMMIT")
        except BaseException:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def enqueue(self, manifest, *, registered_features, actor="chief"):
        required={"id","role","priority","branch","feature_ids","paths","dependencies","ledger_comment"}
        if (type(manifest) is not dict or not required <= set(manifest)
                or set(manifest) - required - {"lane", "phase_dependencies"}):
            raise ValueError("exact assignment manifest fields required")
        lane = manifest.get("lane", "write")
        if not isinstance(lane, str) or lane not in LANES:
            raise ValueError("invalid assignment lane")
        _identifier(actor)
        task,role,priority,branch,features,paths,deps,comment=(
            manifest[k] for k in ("id","role","priority","branch","feature_ids","paths",
                                  "dependencies","ledger_comment"))
        _identifier(task)
        if not isinstance(role, str) or role not in ROLES or type(priority) is not int or not 0<=priority<=100:
            raise ValueError("invalid role or priority")
        prefix=BRANCH_PREFIX.get(role,role)
        if (not isinstance(branch,str) or not re.fullmatch(re.escape(prefix)+r"/[a-z0-9][a-z0-9-]{0,99}",branch)
                or branch.endswith("-")):
            raise ValueError("role-scoped branch required")
        _unique_strings(features,allow_empty=True)
        if not all(FEATURE.fullmatch(f) and f in registered_features for f in features):
            raise ValueError("unknown feature ID")
        _unique_strings(paths)
        paths=[_path(p) for p in paths]
        if len({p.casefold() for p in paths})!=len(paths):
            raise ValueError("case-ambiguous paths")
        _unique_strings(deps,allow_empty=True)
        for dep in deps:
            _identifier(dep)
        _positive(comment)
        phases = _phase_pins(manifest.get("phase_dependencies", []), deps)
        if lane != "write" and (not deps or len(phases) != len(deps)):
            raise ValueError("read-only lanes require exact pins for every dependency")
        with self._transaction() as conn:
            for dep in deps:
                if dep==task or conn.execute("SELECT id FROM assignment WHERE id=?",(dep,)).fetchone() is None:
                    raise ValueError("dependencies must already exist")
            try:
                conn.execute("""INSERT INTO assignment(id,role,priority,branch,feature_ids,paths,
                             dependencies,ledger_comment,state,lane,phase_dependencies)
                             VALUES(?,?,?,?,?,?,?,?,'queued',?,?)""",
                             (task,role,priority,branch,_json(sorted(features)),_json(sorted(paths)),
                              _json(sorted(deps)),comment,lane,_json(phases)))
                _event(conn, task, "enqueue", None, "queued", actor, comment,
                       {"lane": lane, "phase_dependencies": phases})
            except sqlite3.IntegrityError as error:
                raise ValueError("assignment ID or branch already registered") from error

    def status(self):
        with self._transaction() as conn:
            result = []
            for row in conn.execute("SELECT * FROM assignment ORDER BY priority,id"):
                out = _public(row)
                out["phase"] = None
                out["evidence_status"] = "not_recorded"
                if row["state"] == "merged":
                    _sha(row["merge_sha"])
                    out["phase"] = "merged"
                if _has_offline_evidence(conn, row):
                    out["phase"] = None
                    out["evidence_status"] = "invalid_or_stale"
                    if row["state"] in ("review", "merged"):
                        try:
                            _require_candidate(conn, row, row["tree_sha"], row["manifest_sha256"])
                            if any(row[field] is not None for field in
                                   ("accepted_ref", "acceptance", "acceptance_sha256")):
                                _stored_acceptance(conn, row)
                            if row["state"] == "merged":
                                _stored_acceptance(conn, row)
                                out["phase"] = "merged"
                            else:
                                out["phase"] = "accepted" if row["accepted_ref"] else "offline-ready"
                            out["evidence_status"] = "recorded"
                        except (ValueError, TypeError, KeyError, RecursionError):
                            pass
                result.append(out)
            return result

    def events(self, task=None):
        if task is not None:
            _identifier(task)
        with self._transaction() as conn:
            rows = conn.execute("SELECT * FROM assignment_event ORDER BY sequence" if task is None else
                                "SELECT * FROM assignment_event WHERE task=? ORDER BY sequence",
                                () if task is None else (task,))
            return [dict(row, details=json.loads(row["details"])) for row in rows]

    def claim(self,role,worker, *, ledger_comment=None):
        if not isinstance(role, str) or role not in ROLES:
            raise ValueError("unknown role")
        _identifier(worker)
        if ledger_comment is not None:
            _positive(ledger_comment)
        with self._transaction() as conn:
            rows=list(conn.execute("SELECT * FROM assignment ORDER BY priority,id"))
            locked=[r for r in rows if r["state"] in LOCKED and r["lane"] == "write"]
            if any(r["state"] == "claimed" and r["worker"] is not None
                   and r["worker"].casefold() == worker.casefold() for r in rows):
                raise ValueError("worker already holds an assignment")
            paths={p.casefold() for r in locked for p in json.loads(r["paths"])}
            features={f for r in locked for f in json.loads(r["feature_ids"])}
            for row in rows:
                if row["role"]!=role or row["state"]!="queued":
                    continue
                if _dependency_snapshot(conn, row) is None:
                    continue
                if row["lane"] == "write":
                    proposed={p.casefold() for p in json.loads(row["paths"])}
                    if any(a==b or a.startswith(b+"/") or b.startswith(a+"/")
                           for a in proposed for b in paths):
                        continue
                    if set(json.loads(row["feature_ids"])) & features:
                        continue
                token=uuid.uuid4().hex
                conn.execute("UPDATE assignment SET state='claimed',worker=?,token=? WHERE id=?",
                             (worker,token,row["id"]))
                _event(conn, row["id"], "claim", "queued", "claimed", worker,
                       ledger_comment if ledger_comment is not None else row["ledger_comment"])
                out=_public(conn.execute("SELECT * FROM assignment WHERE id=?",(row["id"],)).fetchone())
                out["claim_token"]=token
                return out
            return None

    @staticmethod
    def _active(conn, task, token):
        row = conn.execute("SELECT * FROM assignment WHERE id=?", (task,)).fetchone()
        if (row is None or row["state"] != "claimed" or not isinstance(token, str)
                or not token.isascii() or not row["token"] or not hmac.compare_digest(row["token"], token)):
            raise ValueError("active claim token required")
        return row

    @staticmethod
    def _unique_pr(conn, task, pr):
        if conn.execute("SELECT id FROM assignment WHERE pr=? AND id<>?", (pr, task)).fetchone():
            raise ValueError("PR already associated with another assignment")

    def handoff(self,task,token,*,pr,base_sha,head_sha,ledger_comment=None):
        _positive(pr)
        _sha(base_sha)
        _sha(head_sha)
        if base_sha==head_sha:
            raise ValueError("base and head must differ")
        with self._transaction() as conn:
            row=self._active(conn, task, token)
            if row["lane"] != "write":
                raise ValueError("read-only lane cannot hand off a PR")
            _require_dependencies(conn, row, release=True)
            self._unique_pr(conn, task, pr)
            reference = row["ledger_comment"] if ledger_comment is None else ledger_comment
            _positive(reference)
            conn.execute("""UPDATE assignment SET state='review',pr=?,base_sha=?,head_sha=?,token=NULL
                          WHERE id=?""",(pr,base_sha,head_sha,task))
            _event(conn, task, "pr_handoff", "claimed", "review", row["worker"], reference,
                   {"pr": pr, "base_sha": base_sha, "head_sha": head_sha})

    def offline_handoff(self, task, token, *, manifest, manifest_sha256, ledger_comment):
        """Freeze exact declared evidence without a PR. Does not authenticate a Git tree."""
        _positive(ledger_comment)
        _digest(manifest_sha256)
        with self._transaction() as conn:
            row = self._active(conn, task, token)
            if ledger_comment == row["ledger_comment"]:
                raise ValueError("distinct offline handoff receipt required")
            value = _canonical_manifest(manifest, row)
            if _hash(value) != manifest_sha256:
                raise ValueError("offline manifest digest mismatch")
            pins = _require_dependencies(conn, row)
            if value["dependencies"] != pins:
                raise ValueError("offline dependency snapshot mismatch")
            if row["lane"] != "write":
                # At least one declared dependency must anchor the exact unchanged checkout.
                anchored = False
                for pin in pins:
                    parent = conn.execute("SELECT * FROM assignment WHERE id=?", (pin["id"],)).fetchone()
                    if pin["phase"] == "merged":
                        anchored |= value["head_sha"] == pin["merge_sha"]
                    elif (value["head_sha"] == parent["head_sha"]
                          and value["tree_sha"] == pin["tree_sha"]):
                        anchored = True
                        known = {item["path"]: item for item in _stored_manifest(conn, parent)["files"]}
                        if any(item["path"] in known and known[item["path"]] != item
                               for item in value["files"]):
                            raise ValueError("read-only file differs from pinned dependency manifest")
                if not anchored:
                    raise ValueError("read-only checkout must match a pinned dependency")
            conn.execute("""UPDATE assignment SET state='review',token=NULL,base_sha=?,head_sha=?,
                         tree_sha=?,offline_manifest=?,manifest_sha256=?,offline_ref=? WHERE id=?""",
                         (value["base_sha"], value["head_sha"], value["tree_sha"], _json(value),
                          manifest_sha256, ledger_comment, task))
            _event(conn, task, "offline_handoff", "claimed", "review", row["worker"], ledger_comment,
                   {"manifest": value, "manifest_sha256": manifest_sha256})

    def accept_offline(self, task, *, tree_sha, manifest_sha256, reviews, ledger_comment, actor):
        """Record independently supplied review references; not remote or production approval."""
        _identifier(actor)
        _positive(ledger_comment)
        with self._transaction() as conn:
            row = conn.execute("SELECT * FROM assignment WHERE id=?", (task,)).fetchone()
            if (row is None or row["state"] != "review" or row["accepted_ref"] is not None
                    or row["acceptance"] is not None or row["acceptance_sha256"] is not None):
                raise ValueError("unaccepted offline review required")
            _require_candidate(conn, row, tree_sha, manifest_sha256)
            if (actor.casefold() == row["worker"].casefold()
                    or ledger_comment in (row["offline_ref"], row["ledger_comment"])):
                raise ValueError("distinct acceptance actor and receipt required")
            value = {"actor": actor, "ledger_comment": ledger_comment,
                     "manifest_sha256": manifest_sha256,
                     "reviews": _review_records(reviews, row, actor, ledger_comment)}
            digest = _hash(value)
            conn.execute("UPDATE assignment SET acceptance=?,acceptance_sha256=?,accepted_ref=? WHERE id=?",
                         (_json(value), digest, ledger_comment, task))
            _event(conn, task, "offline_accepted", "review", "review", actor, ledger_comment,
                   {"acceptance": value, "acceptance_sha256": digest, "tree_sha": tree_sha})

    def attach_pr(self, task, *, pr, base_sha, head_sha, tree_sha, manifest_sha256, ledger_comment, actor):
        """Record a real PR for a frozen accepted writer; no remote API or release action."""
        _positive(pr)
        _positive(ledger_comment)
        _identifier(actor)
        _sha(base_sha)
        _sha(head_sha)
        with self._transaction() as conn:
            row = conn.execute("SELECT * FROM assignment WHERE id=?", (task,)).fetchone()
            if row is None or row["state"] != "review" or row["lane"] != "write" or row["pr"] is not None:
                raise ValueError("unattached writer offline review required")
            _require_candidate(conn, row, tree_sha, manifest_sha256)
            _stored_acceptance(conn, row)
            if (base_sha, head_sha) != (row["base_sha"], row["head_sha"]):
                raise ValueError("PR revision differs from accepted offline candidate")
            _require_dependencies(conn, row, release=True)
            if actor.casefold() == row["worker"].casefold():
                raise ValueError("independent PR attachment required")
            self._unique_pr(conn, task, pr)
            conn.execute("UPDATE assignment SET pr=? WHERE id=?", (pr, task))
            _event(conn, task, "attach_pr", "review", "review", actor, ledger_comment,
                   {"pr": pr, "base_sha": base_sha, "head_sha": head_sha,
                    "tree_sha": tree_sha, "manifest_sha256": manifest_sha256})

    def hold(self,task,*,ledger_comment,actor="chief",blocker_code="unspecified"):
        """Chief/owner records a hold; retains locks, not an authenticated role."""
        _positive(ledger_comment)
        _identifier(actor)
        if not isinstance(blocker_code, str) or blocker_code not in BLOCKERS:
            raise ValueError("unknown blocker code")
        with self._transaction() as conn:
            row = conn.execute("SELECT * FROM assignment WHERE id=?", (task,)).fetchone()
            if row is None or row["state"] not in ("claimed", "review"):
                raise ValueError("active assignment required")
            conn.execute("""UPDATE assignment SET state='held',token=NULL,disposition_ref=?,blocker_code=?
                         WHERE id=?""", (ledger_comment, blocker_code, task))
            _event(conn, task, "hold", row["state"], "held", actor, ledger_comment,
                   {"blocker_code": blocker_code})

    def record_disposition(self,task,*,pr,ledger_comment,merged,merge_sha=None,actor="owner"):
        """Manually record independently confirmed GitHub disposition; never merge remotely."""
        _positive(pr)
        _positive(ledger_comment)
        _identifier(actor)
        if type(merged) is not bool:
            raise ValueError("explicit disposition required")
        if merged:
            _sha(merge_sha)
        elif merge_sha is not None:
            raise ValueError("closed-unmerged assignment cannot have merge SHA")
        with self._transaction() as conn:
            row=conn.execute("SELECT * FROM assignment WHERE id=?",(task,)).fetchone()
            if row is None or row["state"] not in ("review","held") or row["pr"]!=pr:
                raise ValueError("matching recorded PR handoff required")
            if row["lane"] != "write":
                raise ValueError("read-only lane cannot record a PR disposition")
            if merged:
                _require_dependencies(conn, row, release=True)
                if _has_offline_evidence(conn, row):
                    if row["state"] != "review" or actor.casefold() == row["worker"].casefold():
                        raise ValueError("held or self-reviewed offline candidate cannot merge")
                    _require_candidate(conn, row, row["tree_sha"], row["manifest_sha256"])
                    _stored_acceptance(conn, row)
                    attached = conn.execute("""SELECT * FROM assignment_event WHERE task=? AND kind='attach_pr'
                                      ORDER BY sequence DESC LIMIT 1""", (task,)).fetchone()
                    if attached is None:
                        raise ValueError("missing offline PR attachment event")
                    _event_matches(conn, row, "attach_pr", attached["actor"], attached["ledger_comment"],
                                   {"pr": pr, "base_sha": row["base_sha"], "head_sha": row["head_sha"],
                                    "tree_sha": row["tree_sha"], "manifest_sha256": row["manifest_sha256"]})
            state = "merged" if merged else "closed"
            conn.execute("""UPDATE assignment SET state=?,disposition_ref=?,merge_sha=?,token=NULL,blocker_code=NULL
                          WHERE id=?""",(state,ledger_comment,merge_sha,task))
            _event(conn, task, "record_disposition", row["state"], state, actor, ledger_comment,
                   {"pr": pr, "merge_sha": merge_sha})

    def close_offline(self, task, *, tree_sha, manifest_sha256, ledger_comment, actor):
        """Explicitly abandon an unassociated offline candidate; never satisfies dependencies."""
        _identifier(actor)
        _positive(ledger_comment)
        _sha(tree_sha)
        _digest(manifest_sha256)
        with self._transaction() as conn:
            row = conn.execute("SELECT * FROM assignment WHERE id=?", (task,)).fetchone()
            if (row is None or row["state"] not in ("review", "held") or row["pr"] is not None
                    or row["offline_ref"] is None):
                raise ValueError("unattached offline candidate required")
            _stored_manifest(conn, row)
            if (row["tree_sha"], row["manifest_sha256"]) != (tree_sha, manifest_sha256):
                raise ValueError("offline candidate pin mismatch")
            if actor.casefold() == row["worker"].casefold():
                raise ValueError("independent closure required")
            conn.execute("UPDATE assignment SET state='closed',disposition_ref=?,blocker_code=NULL WHERE id=?",
                         (ledger_comment, task))
            _event(conn, task, "offline_closed", row["state"], "closed", actor, ledger_comment,
                   {"tree_sha": tree_sha, "manifest_sha256": manifest_sha256})

    def requeue(self,task,*,ledger_comment,actor="chief"):
        """Explicit owner recovery after independent confirmation no conflicting work is active."""
        _positive(ledger_comment)
        _identifier(actor)
        with self._transaction() as conn:
            row = conn.execute("SELECT * FROM assignment WHERE id=?", (task,)).fetchone()
            if row is None or row["state"] != "held":
                raise ValueError("held assignment required")
            conn.execute("""UPDATE assignment SET state='queued',worker=NULL,token=NULL,pr=NULL,
                         base_sha=NULL,head_sha=NULL,disposition_ref=?,tree_sha=NULL,offline_manifest=NULL,
                         manifest_sha256=NULL,offline_ref=NULL,acceptance=NULL,acceptance_sha256=NULL,
                         accepted_ref=NULL,blocker_code=NULL WHERE id=?""", (ledger_comment, task))
            _event(conn, task, "requeue", "held", "queued", actor, ledger_comment,
                   {"invalidated_manifest_sha256": row["manifest_sha256"],
                    "invalidated_acceptance_sha256": row["acceptance_sha256"]})


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db",required=True,help="private local SQLite path outside checkout")
    sub=parser.add_subparsers(dest="command",required=True)
    sub.add_parser("status")
    event_parser=sub.add_parser("events")
    event_parser.add_argument("--task")
    e=sub.add_parser("enqueue")
    e.add_argument("manifest",type=Path)
    e.add_argument("--registry",type=Path,default=Path("docs/blueprint/FEATURE_REGISTRY.csv"))
    e.add_argument("--actor",default="chief")
    c=sub.add_parser("claim")
    c.add_argument("role",choices=sorted(ROLES))
    c.add_argument("worker")
    c.add_argument("--ledger-comment",type=int)
    h=sub.add_parser("handoff")
    h.add_argument("task")
    h.add_argument("token")
    h.add_argument("--pr",type=int,required=True)
    h.add_argument("--base",required=True)
    h.add_argument("--head",required=True)
    h.add_argument("--ledger-comment",type=int)
    offline=sub.add_parser("offline-handoff")
    offline.add_argument("task")
    offline.add_argument("token")
    offline.add_argument("manifest",type=Path)
    offline.add_argument("--manifest-sha256",required=True)
    offline.add_argument("--ledger-comment",type=int,required=True)
    for command in ("accept-offline", "attach-pr", "close-offline"):
        a=sub.add_parser(command)
        a.add_argument("task")
        a.add_argument("--tree",required=True)
        a.add_argument("--manifest-sha256",required=True)
        a.add_argument("--ledger-comment",type=int,required=True)
        a.add_argument("--actor",required=True)
        if command=="accept-offline":
            a.add_argument("--reviews",type=Path,required=True)
        if command=="attach-pr":
            a.add_argument("--pr",type=int,required=True)
            a.add_argument("--base",required=True)
            a.add_argument("--head",required=True)
    for command in ("hold","requeue","record-merged","record-closed"):
        a=sub.add_parser(command)
        a.add_argument("task")
        a.add_argument("--ledger-comment",type=int,required=True)
        a.add_argument("--actor",default="owner" if command.startswith("record-") else "chief")
        if command.startswith("record-"):
            a.add_argument("--pr",type=int,required=True)
        if command=="record-merged":
            a.add_argument("--merge-sha",required=True)
        if command=="hold":
            a.add_argument("--blocker-code",choices=sorted(BLOCKERS),default="unspecified")
    args=parser.parse_args(argv)
    q=AssignmentQueue(args.db)
    result={"recorded":True}
    if args.command=="enqueue":
        with args.registry.open(encoding="utf-8-sig",newline="") as f:
            registered={r["Feature ID"] for r in csv.DictReader(f)}
        q.enqueue(_load_json(args.manifest),registered_features=registered,actor=args.actor)
    elif args.command=="status":
        result=q.status()
    elif args.command=="events":
        result=q.events(args.task)
    elif args.command=="claim":
        result=q.claim(args.role,args.worker,ledger_comment=args.ledger_comment)
    elif args.command=="handoff":
        q.handoff(args.task,args.token,pr=args.pr,base_sha=args.base,head_sha=args.head,
                  ledger_comment=args.ledger_comment)
    elif args.command=="offline-handoff":
        q.offline_handoff(args.task,args.token,manifest=_load_json(args.manifest),
                          manifest_sha256=args.manifest_sha256,ledger_comment=args.ledger_comment)
    elif args.command in ("accept-offline", "attach-pr", "close-offline"):
        kw={"tree_sha":args.tree,"manifest_sha256":args.manifest_sha256,
            "ledger_comment":args.ledger_comment,"actor":args.actor}
        if args.command=="accept-offline":
            kw["reviews"]=_load_json(args.reviews)
        if args.command=="attach-pr":
            kw.update(pr=args.pr,base_sha=args.base,head_sha=args.head)
        getattr(q,args.command.replace("-","_"))(args.task,**kw)
    elif args.command=="hold":
        q.hold(args.task,ledger_comment=args.ledger_comment,actor=args.actor,blocker_code=args.blocker_code)
    elif args.command=="requeue":
        q.requeue(args.task,ledger_comment=args.ledger_comment,actor=args.actor)
    else:
        q.record_disposition(args.task,pr=args.pr,ledger_comment=args.ledger_comment,
                             merged=args.command=="record-merged",merge_sha=getattr(args,"merge_sha",None),
                             actor=args.actor)
    print(json.dumps(result,indent=2))


if __name__=="__main__":
    main()
