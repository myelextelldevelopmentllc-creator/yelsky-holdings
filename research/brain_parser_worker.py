"""Opt-in Linux parser process boundary; not an OS security sandbox.

Trusted owner code supplies bytes and an allowlisted suffix. No model,
external service, user-selected command, or production activation.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile

MAX_INPUT = 25_000_000
MAX_TEXT = 5_000_000
MAX_OUTPUT = 8_000_000
WALL_SECONDS = 15
CPU_SECONDS = 10
ADDRESS_BYTES = 768 * 1024 * 1024
SUFFIXES = frozenset({".pdf", ".xlsx", ".csv", ".txt", ".md"})
MAX_PAGES = 300
MAX_WARNINGS = 10
MAX_WARNING_LENGTH = 500


class ParserError(ValueError):
    """Content-free failure suitable for an owner-local audit."""


def _supported():
    return sys.platform.startswith("linux")


def _limits():
    import resource
    for kind, requested in (
        (resource.RLIMIT_AS, ADDRESS_BYTES),
        (resource.RLIMIT_CPU, CPU_SECONDS),
        (resource.RLIMIT_FSIZE, MAX_OUTPUT),
        (resource.RLIMIT_NOFILE, 64),
        (resource.RLIMIT_CORE, 0),
    ):
        _, hard = resource.getrlimit(kind)
        cap = requested if hard == resource.RLIM_INFINITY else min(requested, hard)
        resource.setrlimit(kind, (cap, cap))


def _child(suffix):
    if not _supported() or suffix not in SUFFIXES:
        return 2
    try:
        os.umask(0o077)
        _limits()
        # The executable and module path are trusted application code, not input.
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
        from research.knowledge_extract import render
        raw = sys.stdin.buffer.read(MAX_INPUT + 1)
        if not raw or len(raw) > MAX_INPUT:
            return 2
        text, audit = render(raw, suffix)
        if len(text.encode("utf-8")) > MAX_TEXT:
            return 2
        encoded = json.dumps({"text": text, "audit": audit}, ensure_ascii=False).encode("utf-8")
        if len(encoded) > MAX_OUTPUT:
            return 2
        sys.stdout.buffer.write(encoded)
        sys.stdout.buffer.flush()
        return 0
    except Exception:
        # Never emit exception strings, input paths or source contents on failure.
        return 2


def _validated_output(encoded, suffix):
    from research.brain_ingestion import unique_json, pdf_extract_pages
    data = unique_json(encoded)
    if (type(data) is not dict or set(data) != {"text", "audit"}
            or not isinstance(data["text"], str) or not data["text"].strip()
            or "\x00" in data["text"] or len(data["text"].encode("utf-8")) > MAX_TEXT
            or type(data["audit"]) is not dict):
        raise ParserError("parser_output_invalid")
    text, audit = data["text"], data["audit"]
    expected = {"format", "warnings"} | ({"pages", "empty_pages"} if suffix == ".pdf" else set())
    warnings = audit.get("warnings")
    if (set(audit) != expected or audit.get("format") != suffix
            or type(warnings) is not list or len(warnings) > MAX_WARNINGS
            or any(not isinstance(w, str) or not w.strip() or "\x00" in w
                   or len(w) > MAX_WARNING_LENGTH for w in warnings)):
        raise ParserError("parser_output_invalid")
    if suffix == ".pdf":
        pages, empty = audit["pages"], audit["empty_pages"]
        if (type(pages) is not int or not 1 <= pages <= MAX_PAGES
                or type(empty) is not list or any(type(n) is not int for n in empty)
                or not text.startswith("## Page 1\n")):
            raise ParserError("parser_output_invalid")
        from research.knowledge_acquisition import PAGE
        parsed = pdf_extract_pages(text, pages)
        # Match the exact downstream KAE marker grammar as well as the
        # export parser's inventory grammar; do not allow ambiguous locators.
        markers = PAGE.findall(text)
        if (markers != [str(n) for n in range(1, pages + 1)]
                or empty != [n for n, body in parsed.items() if not body]
                or len(empty) == pages):
            raise ParserError("parser_output_invalid")
    return text, audit


def parse_original(raw: bytes, suffix: str) -> tuple[str, dict]:
    """Run one parser in a fresh Linux child with bounded resources.

    No credentials inherited from the environment. The child can still access
    resources permitted to the OS account: network/filesystem isolation and
    a dedicated low-privilege service account remain deployment gates.
    """
    if not _supported():
        raise ParserError("parser_platform_unsupported")
    if type(raw) is not bytes or not raw or len(raw) > MAX_INPUT:
        raise ParserError("parser_input_invalid")
    if not isinstance(suffix, str) or suffix not in SUFFIXES:
        raise ParserError("parser_format_unsupported")
    try:
        with tempfile.TemporaryDirectory(prefix="yelsky-parser-") as folder:
            root = Path(folder)
            with (root / "input").open("w+b") as source, (root / "output").open("w+b") as result:
                source.write(raw)
                source.seek(0)
                process = subprocess.Popen(
                    [sys.executable, "-I", str(Path(__file__).resolve()), "--worker", suffix],
                    stdin=source, stdout=result, stderr=subprocess.DEVNULL,
                    cwd=root, env={"LANG": "C.UTF-8", "LC_ALL": "C.UTF-8", "HOME": str(root),
                                   "TMPDIR": str(root)},
                    close_fds=True, start_new_session=True,
                )
                try:
                    code = process.wait(timeout=WALL_SECONDS)
                except subprocess.TimeoutExpired:
                    try:
                        os.killpg(process.pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                    finally:
                        process.wait()
                    raise ParserError("parser_deadline_exceeded") from None
                if code != 0:
                    raise ParserError("parser_rejected_or_resource_limit")
                result.seek(0)
                encoded = result.read(MAX_OUTPUT + 1)
                if len(encoded) > MAX_OUTPUT:
                    raise ParserError("parser_output_limit")
        return _validated_output(encoded, suffix)
    except ParserError:
        raise
    except (OSError, ValueError, TypeError, UnicodeError, RecursionError):
        raise ParserError("parser_unavailable_or_invalid_output") from None


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] != "--worker":
        raise SystemExit(2)
    raise SystemExit(_child(sys.argv[2]))
