"""Owner-local read boundary for trusted host code (YEL-BRAIN-021/024).

No HTTP server, model access, credentials, writes or network calls. Never
expose the dispatcher itself to a model or document. Host authentication,
durable audit storage and multi-user isolation remain separate release gates.
"""
from datetime import date, datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import time
from uuid import uuid4

from research.knowledge_library import full_text_search

ALLOWED_TOOLS = frozenset({"searchBrain"})
FEATURE = re.compile(r"YEL-[A-Z]+-[0-9]{3}")
MAX_RESPONSE_BYTES = 512_000


def dispatch(root: Path, operation: str, arguments: dict, *,
             today: date | None = None) -> dict:
    started = time.monotonic()
    audit = {"request_id": uuid4().hex, "tool": "denied",
             "timestamp_utc": datetime.now(timezone.utc).isoformat(),
             "outcome": "invalid_request", "result_count": 0}
    results = []
    validated = False
    try:
        if not isinstance(operation, str) or operation not in ALLOWED_TOOLS:
            audit["outcome"] = "denied"
        else:
            audit["tool"] = operation
            if type(arguments) is not dict or not {"query"} <= arguments.keys() or not arguments.keys() <= {"query", "feature_id", "limit"}:
                raise ValueError("Invalid arguments")
            query = arguments["query"]
            feature = arguments.get("feature_id")
            limit = arguments.get("limit", 20)
            if not isinstance(query, str) or not query.strip() or len(query) > 300:
                raise ValueError("Invalid query")
            if "feature_id" in arguments and (not isinstance(feature, str) or not FEATURE.fullmatch(feature)):
                raise ValueError("Invalid feature")
            if type(limit) is not int or not 1 <= limit <= 100:
                raise ValueError("Invalid limit")
            if not 1 <= len(re.findall(r"[^\W_]+", query, flags=re.UNICODE)) <= 30:
                raise ValueError("Invalid search tokens")
            validated = True
            rows = full_text_search(root, query, feature=feature, limit=limit,
                                    today=today, timeout_seconds=2.0)
            results = [{"document_id": row["document_id"], "passage_id": row["chunk_id"],
                        "title": row["title"], "text": row["text"], "source_url": row["source_url"],
                        "page": row["page"], "feature_ids": row["feature_ids"],
                        "version_sha256": row["version_sha256"], "review_until": row["review_until"],
                        "retrieval": "lexical-bm25", "trust": "untrusted-source-text"}
                       for row in rows]
            if len(json.dumps(results, ensure_ascii=False).encode()) > MAX_RESPONSE_BYTES:
                results = []
                audit["outcome"] = "response_limit"
            else:
                audit["outcome"] = "ok" if results else "no_match"
    except (sqlite3.Error, OSError, TimeoutError, KeyError):
        results = []
        audit["outcome"] = "unavailable"
    except (ValueError, TypeError):
        results = []
        if validated:
            audit["outcome"] = "unavailable"
    audit["result_count"] = len(results)
    audit["evidence_digest"] = hashlib.sha256(json.dumps(
        [row["passage_id"] for row in results], separators=(",", ":")).encode()).hexdigest()
    audit["elapsed_ms"] = round((time.monotonic() - started) * 1000, 3)
    return {"results": results, "audit": audit}
