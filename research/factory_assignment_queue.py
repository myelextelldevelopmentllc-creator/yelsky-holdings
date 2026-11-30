"""Local Stage 0 assignment queue; advisory, not remote orchestration or authorization."""
import argparse
from contextlib import contextmanager
import csv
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


def _identifier(value):
    if not isinstance(value,str) or not IDENTIFIER.fullmatch(value):
        raise ValueError("invalid assignment or worker identifier")


def _sha(value):
    if not isinstance(value,str) or not SHA.fullmatch(value):
        raise ValueError("full git SHA required")


def _positive(value):
    if type(value) is not int or value < 1:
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


def _public(row):
    out=dict(row)
    out.pop("token",None)
    for field in ("feature_ids","paths","dependencies"):
        out[field]=json.loads(out[field])
    return out


class AssignmentQueue:
    """All callers must share the same local SQLite database, not a network filesystem."""

    def __init__(self,path):
        self.path=Path(path)
        self.path.parent.mkdir(parents=True,exist_ok=True)
        with self._transaction() as conn:
            conn.execute(SCHEMA)

    @contextmanager
    def _transaction(self):
        conn=sqlite3.connect(self.path,timeout=10,isolation_level=None)
        conn.row_factory=sqlite3.Row
        try:
            conn.execute("BEGIN IMMEDIATE")
            yield conn
            conn.execute("COMMIT")
        except BaseException:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def enqueue(self, manifest, *, registered_features):
        required={"id","role","priority","branch","feature_ids","paths","dependencies","ledger_comment"}
        if type(manifest) is not dict or set(manifest)!=required:
            raise ValueError("exact assignment manifest fields required")
        task,role,priority,branch,features,paths,deps,comment=(
            manifest[k] for k in ("id","role","priority","branch","feature_ids","paths",
                                  "dependencies","ledger_comment"))
        _identifier(task)
        if role not in ROLES or type(priority) is not int or not 0<=priority<=100:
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
        with self._transaction() as conn:
            for dep in deps:
                if dep==task or conn.execute("SELECT id FROM assignment WHERE id=?",(dep,)).fetchone() is None:
                    raise ValueError("dependencies must already exist")
            try:
                conn.execute("""INSERT INTO assignment(id,role,priority,branch,feature_ids,paths,
                             dependencies,ledger_comment,state) VALUES(?,?,?,?,?,?,?,?,'queued')""",
                             (task,role,priority,branch,_json(sorted(features)),_json(sorted(paths)),
                              _json(sorted(deps)),comment))
            except sqlite3.IntegrityError as error:
                raise ValueError("assignment ID or branch already registered") from error

    def status(self):
        with self._transaction() as conn:
            return [_public(r) for r in conn.execute("SELECT * FROM assignment ORDER BY priority,id")]

    def claim(self,role,worker):
        if role not in ROLES:
            raise ValueError("unknown role")
        _identifier(worker)
        with self._transaction() as conn:
            rows=list(conn.execute("SELECT * FROM assignment ORDER BY priority,id"))
            states={r["id"]:r["state"] for r in rows}
            locked=[r for r in rows if r["state"] in LOCKED]
            if any(r["worker"]==worker for r in locked):
                raise ValueError("worker already holds an assignment")
            paths={p.casefold() for r in locked for p in json.loads(r["paths"])}
            features={f for r in locked for f in json.loads(r["feature_ids"])}
            for row in rows:
                if row["role"]!=role or row["state"]!="queued":
                    continue
                if any(states[d]!="merged" for d in json.loads(row["dependencies"])):
                    continue
                proposed={p.casefold() for p in json.loads(row["paths"])}
                if any(a==b or a.startswith(b+"/") or b.startswith(a+"/")
                       for a in proposed for b in paths):
                    continue
                if set(json.loads(row["feature_ids"])) & features:
                    continue
                token=uuid.uuid4().hex
                conn.execute("UPDATE assignment SET state='claimed',worker=?,token=? WHERE id=?",
                             (worker,token,row["id"]))
                out=_public(conn.execute("SELECT * FROM assignment WHERE id=?",(row["id"],)).fetchone())
                out["claim_token"]=token
                return out
            return None

    def handoff(self,task,token,*,pr,base_sha,head_sha):
        _positive(pr)
        _sha(base_sha)
        _sha(head_sha)
        if base_sha==head_sha:
            raise ValueError("base and head must differ")
        with self._transaction() as conn:
            row=conn.execute("SELECT * FROM assignment WHERE id=?",(task,)).fetchone()
            if row is None or row["state"]!="claimed" or not token or row["token"]!=token:
                raise ValueError("active claim token required")
            if conn.execute("SELECT id FROM assignment WHERE pr=? AND id<>?",(pr,task)).fetchone():
                raise ValueError("PR already associated with another assignment")
            conn.execute("""UPDATE assignment SET state='review',pr=?,base_sha=?,head_sha=?,token=NULL
                          WHERE id=?""",(pr,base_sha,head_sha,task))

    def hold(self,task,*,ledger_comment):
        """Chief/owner records a hold; retains locks, not an authenticated role."""
        _positive(ledger_comment)
        with self._transaction() as conn:
            if conn.execute("""UPDATE assignment SET state='held',token=NULL,disposition_ref=?
                            WHERE id=? AND state IN ('claimed','review')""",(ledger_comment,task)).rowcount!=1:
                raise ValueError("active assignment required")

    def record_disposition(self,task,*,pr,ledger_comment,merged,merge_sha=None):
        """Manually record independently confirmed GitHub disposition; never merge remotely."""
        _positive(pr)
        _positive(ledger_comment)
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
            conn.execute("""UPDATE assignment SET state=?,disposition_ref=?,merge_sha=?,token=NULL
                          WHERE id=?""",("merged" if merged else "closed",ledger_comment,merge_sha,task))

    def requeue(self,task,*,ledger_comment):
        """Explicit owner recovery after independent confirmation no conflicting work is active."""
        _positive(ledger_comment)
        with self._transaction() as conn:
            if conn.execute("""UPDATE assignment SET state='queued',worker=NULL,token=NULL,pr=NULL,
                            base_sha=NULL,head_sha=NULL,disposition_ref=? WHERE id=? AND state='held'""",
                            (ledger_comment,task)).rowcount!=1:
                raise ValueError("held assignment required")


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db",required=True,help="private local SQLite path outside checkout")
    sub=parser.add_subparsers(dest="command",required=True)
    sub.add_parser("status")
    e=sub.add_parser("enqueue")
    e.add_argument("manifest",type=Path)
    e.add_argument("--registry",type=Path,default=Path("docs/blueprint/FEATURE_REGISTRY.csv"))
    c=sub.add_parser("claim")
    c.add_argument("role",choices=sorted(ROLES))
    c.add_argument("worker")
    h=sub.add_parser("handoff")
    h.add_argument("task")
    h.add_argument("token")
    h.add_argument("--pr",type=int,required=True)
    h.add_argument("--base",required=True)
    h.add_argument("--head",required=True)
    for command in ("hold","requeue","record-merged","record-closed"):
        a=sub.add_parser(command)
        a.add_argument("task")
        a.add_argument("--ledger-comment",type=int,required=True)
        if command.startswith("record-"):
            a.add_argument("--pr",type=int,required=True)
        if command=="record-merged":
            a.add_argument("--merge-sha",required=True)
    args=parser.parse_args(argv)
    q=AssignmentQueue(args.db)
    if args.command=="enqueue":
        with args.registry.open(encoding="utf-8-sig",newline="") as f:
            registered={r["Feature ID"] for r in csv.DictReader(f)}
        q.enqueue(json.loads(args.manifest.read_text(encoding="utf-8")),registered_features=registered)
        result={"recorded":True}
    elif args.command=="status":
        result=q.status()
    elif args.command=="claim":
        result=q.claim(args.role,args.worker)
    elif args.command=="handoff":
        q.handoff(args.task,args.token,pr=args.pr,base_sha=args.base,head_sha=args.head)
        result={"recorded":True}
    elif args.command in ("hold","requeue"):
        getattr(q,args.command)(args.task,ledger_comment=args.ledger_comment)
        result={"recorded":True}
    else:
        q.record_disposition(args.task,pr=args.pr,ledger_comment=args.ledger_comment,
                             merged=args.command=="record-merged",merge_sha=getattr(args,"merge_sha",None))
        result={"recorded":True}
    print(json.dumps(result,indent=2))


if __name__=="__main__":
    main()
