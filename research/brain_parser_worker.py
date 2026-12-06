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


LEGACY_SUFFIXES = frozenset({".pdf", ".xlsx", ".xls"})
MAX_LEGACY_SHEETS = 50
MAX_LEGACY_ROWS = 100_000
MAX_LEGACY_COLUMNS = 200
MAX_LEGACY_CELLS = 200_000
MAX_LEGACY_NAME = 1024


class _LegacyXlsUnavailable(Exception):
    pass


def _legacy_render(raw, suffix):
    """Child-only legacy representation. Do not evaluate formulas or convert XLS serials."""
    import io
    from zipfile import ZipFile

    if suffix == ".pdf":
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(raw), strict=True)
        if reader.is_encrypted or not 1 <= len(reader.pages) <= MAX_PAGES:
            raise ParserError("legacy_pdf_inventory")
        pages, size = [], 0
        for page in reader.pages:
            text = " ".join((page.extract_text() or "").split())
            size += len(text.encode("utf-8"))
            if size > MAX_TEXT or "\x00" in text:
                raise ParserError("legacy_text_limit")
            pages.append(text)
        return {"format": suffix, "pages": pages}

    sheets = []
    rows_used = cells_used = text_bytes = 0

    def add_sheet(name, rows):
        nonlocal rows_used, cells_used, text_bytes
        if len(sheets) >= MAX_LEGACY_SHEETS or not isinstance(name, str) or not name or len(name) > MAX_LEGACY_NAME or "\x00" in name:
            raise ParserError("legacy_sheet_inventory")
        inventory = []
        for row in rows:
            rows_used += 1
            cells_used += len(row)
            if rows_used > MAX_LEGACY_ROWS or cells_used > MAX_LEGACY_CELLS or len(row) > MAX_LEGACY_COLUMNS:
                raise ParserError("legacy_sheet_dimensions")
            cells = []
            for column, value in enumerate(row, 1):
                if value is None or value == "":
                    continue
                encoded = json.dumps(value, ensure_ascii=False, default=str, allow_nan=False)
                text_bytes += len(encoded.encode("utf-8"))
                if text_bytes > MAX_TEXT:
                    raise ParserError("legacy_text_limit")
                cells.append([column, encoded])
            inventory.append({"width": len(row), "cells": cells})
        sheets.append({"name": name, "rows": inventory})

    if suffix == ".xlsx":
        from research.brain_ingestion import check_archive, safe_name
        from openpyxl import load_workbook
        with ZipFile(io.BytesIO(raw)) as archive:
            entries = check_archive(archive, max_entries=1000, max_expanded=75_000_000, max_file=50_000_000)
            files = {safe_name(name) for name, member in entries.items() if not member.is_dir()}
            for name in entries:
                parts = safe_name(name).split("/")
                if any("/".join(parts[:i]) in files for i in range(1, len(parts))):
                    raise ParserError("legacy_workbook_alias")
            if archive.testzip() is not None:
                raise ParserError("legacy_workbook_crc")
        workbook = load_workbook(io.BytesIO(raw), read_only=True, data_only=True, keep_links=False)
        try:
            if len(workbook.worksheets) > MAX_LEGACY_SHEETS:
                raise ParserError("legacy_sheet_inventory")
            for sheet in workbook.worksheets:
                if ((sheet.max_row or 0) > MAX_LEGACY_ROWS or (sheet.max_column or 0) > MAX_LEGACY_COLUMNS):
                    raise ParserError("legacy_sheet_dimensions")
                add_sheet(sheet.title, sheet.iter_rows(values_only=True))
        finally:
            workbook.close()
    elif suffix == ".xls":
        try:
            import xlrd
        except ImportError:
            raise _LegacyXlsUnavailable() from None
        workbook = xlrd.open_workbook(file_contents=raw, on_demand=True)
        try:
            if workbook.nsheets > MAX_LEGACY_SHEETS:
                raise ParserError("legacy_sheet_inventory")
            for number in range(workbook.nsheets):
                sheet = workbook.sheet_by_index(number)
                if sheet.nrows > MAX_LEGACY_ROWS or sheet.ncols > MAX_LEGACY_COLUMNS:
                    raise ParserError("legacy_sheet_dimensions")
                # Preserve the old row_values semantics, including date serials,
                # numeric cached formula results, bool/error codes and empty cells.
                add_sheet(sheet.name, (sheet.row_values(row) for row in range(sheet.nrows)))
        finally:
            workbook.release_resources()
    else:
        raise ParserError("parser_format_unsupported")
    return {"format": suffix, "sheets": sheets}


def _validated_legacy_output(encoded, suffix):
    from research.brain_ingestion import unique_json
    if type(encoded) is not bytes or len(encoded) > MAX_OUTPUT or suffix not in LEGACY_SUFFIXES:
        raise ParserError("legacy_output_invalid")
    data = unique_json(encoded)
    expected = {"format", "pages" if suffix == ".pdf" else "sheets"}
    if type(data) is not dict or set(data) != expected or data["format"] != suffix:
        raise ParserError("legacy_output_invalid")
    text_bytes = 0
    if suffix == ".pdf":
        pages = data["pages"]
        if type(pages) is not list or not 1 <= len(pages) <= MAX_PAGES:
            raise ParserError("legacy_output_invalid")
        for text in pages:
            if type(text) is not str or "\x00" in text or text != " ".join(text.split()):
                raise ParserError("legacy_output_invalid")
            text_bytes += len(text.encode("utf-8"))
            if text_bytes > MAX_TEXT:
                raise ParserError("legacy_output_limit")
        return data
    sheets = data["sheets"]
    if type(sheets) is not list or len(sheets) > MAX_LEGACY_SHEETS:
        raise ParserError("legacy_output_invalid")
    rows_used = cells_used = 0
    names = set()
    for sheet in sheets:
        if type(sheet) is not dict or set(sheet) != {"name", "rows"}:
            raise ParserError("legacy_output_invalid")
        name, rows = sheet["name"], sheet["rows"]
        if (type(name) is not str or not name or len(name) > MAX_LEGACY_NAME or "\x00" in name
                or name.casefold() in names or type(rows) is not list):
            raise ParserError("legacy_output_invalid")
        names.add(name.casefold())
        for row in rows:
            if type(row) is not dict or set(row) != {"width", "cells"}:
                raise ParserError("legacy_output_invalid")
            width, cells = row["width"], row["cells"]
            if type(width) is not int or not 0 <= width <= MAX_LEGACY_COLUMNS or type(cells) is not list or len(cells) > width:
                raise ParserError("legacy_output_invalid")
            rows_used += 1
            cells_used += width
            if rows_used > MAX_LEGACY_ROWS or cells_used > MAX_LEGACY_CELLS:
                raise ParserError("legacy_output_limit")
            previous = 0
            for cell in cells:
                if (type(cell) is not list or len(cell) != 2 or type(cell[0]) is not int
                        or not previous < cell[0] <= width or type(cell[1]) is not str):
                    raise ParserError("legacy_output_invalid")
                previous, encoded_cell = cell
                text_bytes += len(encoded_cell.encode("utf-8"))
                if text_bytes > MAX_TEXT:
                    raise ParserError("legacy_output_limit")
                value = unique_json(encoded_cell)
                if (type(value) not in (str, int, float, bool) or value == ""
                        or json.dumps(value, ensure_ascii=False, allow_nan=False) != encoded_cell):
                    raise ParserError("legacy_output_invalid")
    return data


def _child(suffix, *, legacy=False):
    if not _supported() or suffix not in (LEGACY_SUFFIXES if legacy else SUFFIXES):
        return 2
    try:
        os.umask(0o077)
        _limits()
        # The executable and module path are trusted application code, not input.
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
        limit = 10_000_000 if legacy and suffix != ".pdf" else MAX_INPUT
        raw = sys.stdin.buffer.read(limit + 1)
        if not raw or len(raw) > limit:
            return 2
        if legacy:
            encoded = json.dumps(_legacy_render(raw, suffix), ensure_ascii=False, allow_nan=False).encode("utf-8")
        else:
            from research.knowledge_extract import render
            text, audit = render(raw, suffix)
            if len(text.encode("utf-8")) > MAX_TEXT:
                return 2
            encoded = json.dumps({"text": text, "audit": audit}, ensure_ascii=False).encode("utf-8")
        if len(encoded) > MAX_OUTPUT:
            return 2
        sys.stdout.buffer.write(encoded)
        sys.stdout.buffer.flush()
        return 0
    except _LegacyXlsUnavailable:
        return 3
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
    return _run(raw, suffix, legacy=False)


def parse_legacy(raw: bytes, suffix: str) -> dict:
    """Bounded legacy export worker. No in-process binary parser fallback."""
    return _run(raw, suffix, legacy=True)


def _run(raw, suffix, *, legacy):
    if not _supported():
        raise ParserError("legacy_parser_platform_unsupported_use_reviewed_extracts" if legacy else "parser_platform_unsupported")
    limit = 10_000_000 if legacy and suffix != ".pdf" else MAX_INPUT
    if type(raw) is not bytes or not raw or len(raw) > limit:
        raise ParserError("parser_input_invalid")
    if not isinstance(suffix, str) or suffix not in (LEGACY_SUFFIXES if legacy else SUFFIXES):
        raise ParserError("parser_format_unsupported")
    try:
        with tempfile.TemporaryDirectory(prefix="yelsky-parser-") as folder:
            root = Path(folder)
            with (root / "input").open("w+b") as source, (root / "output").open("w+b") as result:
                source.write(raw)
                source.seek(0)
                process = subprocess.Popen(
                    [sys.executable, "-I", str(Path(__file__).resolve()), "--legacy-worker" if legacy else "--worker", suffix],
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
                if legacy and suffix == ".xls" and code == 3:
                    raise ParserError("legacy_xls_unavailable_reviewed_conversion_required")
                if code != 0:
                    raise ParserError("parser_rejected_or_resource_limit")
                result.seek(0)
                encoded = result.read(MAX_OUTPUT + 1)
                if len(encoded) > MAX_OUTPUT:
                    raise ParserError("parser_output_limit")
        return _validated_legacy_output(encoded, suffix) if legacy else _validated_output(encoded, suffix)
    except ParserError:
        raise
    except (OSError, ValueError, TypeError, UnicodeError, RecursionError):
        raise ParserError("parser_unavailable_or_invalid_output") from None


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in {"--worker", "--legacy-worker"}:
        raise SystemExit(2)
    raise SystemExit(_child(sys.argv[2], legacy=sys.argv[1] == "--legacy-worker"))
