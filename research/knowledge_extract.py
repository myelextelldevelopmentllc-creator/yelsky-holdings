"""Offline, permission-gated extraction of locally acquired research originals.

No downloads, OCR, macro execution, formula evaluation or automatic rights grants.
Run PDF and spreadsheet parsers only in an isolated, resource-limited process.
"""
from __future__ import annotations

import argparse
import csv
from datetime import date
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
from zipfile import ZipFile

from research.knowledge_acquisition import (
    FIELDS, MAX_DOC, MAX_BATCH, bounded_read, private_path, prepare, registry_ids,
    review_valid, ID, PAGE,
)

from research.brain_ingestion import check_archive, safe_name, unique_json

MAX_ORIGINAL = 25_000_000
MAX_PAGES = 300
MAX_ROWS = 20_000
MAX_CELLS = 200_000
MAX_ARCHIVE = 75_000_000
ORIGINAL_FIELDS = FIELDS | {"original_sha256"}
# The incoming sha256 is deliberately omitted: it is calculated from the extract.
ORIGINAL_FIELDS = ORIGINAL_FIELDS - {"sha256"}


def render(raw: bytes, suffix: str) -> tuple[str, dict]:
    """Parser implementation for the resource-limited child, not a public intake API."""
    parts, size = [], 0

    def add(s):
        nonlocal size
        size += len(s.encode("utf-8")) + 1
        if size > MAX_DOC:
            raise ValueError("Extracted text exceeds size limit")
        parts.append(s)

    audit = {"format": suffix, "warnings": []}
    if suffix == ".pdf":
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(raw), strict=True)
        if reader.is_encrypted or not 1 <= len(reader.pages) <= MAX_PAGES:
            raise ValueError("Encrypted or unsupported page count")
        empty = []
        for n, page in enumerate(reader.pages, 1):
            text = page.extract_text() or ""
            # Only the parser may introduce page markers. A source text line
            # resembling a marker would otherwise forge a downstream locator.
            if PAGE.search(text):
                raise ValueError("Ambiguous PDF page marker; manual review required")
            if not text.strip():
                empty.append(n)
            add(f"## Page {n}\n{text}")
        if len(empty) == len(reader.pages):
            raise ValueError("No extractable PDF text; manual review required")
        audit.update(pages=len(reader.pages), empty_pages=empty)
        audit["warnings"].append("PDF text only: equations, tables, figures and reading order require visual review.")
    elif suffix == ".csv":
        cells = 0
        for n, row in enumerate(csv.reader(io.StringIO(raw.decode("utf-8-sig")), strict=True), 1):
            cells += len(row)
            if n > MAX_ROWS or cells > MAX_CELLS:
                raise ValueError("CSV row/cell limit exceeded")
            add(f"Row {n}: " + json.dumps(row, ensure_ascii=False))
        audit["warnings"].append("CSV cells are strings; units, types and headers require review.")
    elif suffix == ".xlsx":
        from openpyxl import load_workbook
        with ZipFile(io.BytesIO(raw)) as z:
            entries = check_archive(z, max_entries=1000, max_expanded=MAX_ARCHIVE, max_file=50_000_000)
            # Reject a file used as a directory prefix (including aliases).
            files = {safe_name(name) for name, member in entries.items() if not member.is_dir()}
            for name in entries:
                segments = safe_name(name).split("/")
                if any("/".join(segments[:i]) in files for i in range(1, len(segments))):
                    raise ValueError("Ambiguous workbook archive path")
            if z.testzip() is not None:
                raise ValueError("Workbook archive integrity failure")
        workbook = load_workbook(io.BytesIO(raw), read_only=True, data_only=False, keep_links=False)
        try:
            if len(workbook.worksheets) > 50:
                raise ValueError("Too many sheets")
            cells = rows = 0
            for sheet in workbook.worksheets:
                if sheet.max_row and sheet.max_column and sheet.max_row * sheet.max_column > MAX_CELLS:
                    raise ValueError("Sheet dimensions exceed limit")
                add("Sheet: " + json.dumps(sheet.title, ensure_ascii=False))
                for n, row in enumerate(sheet.iter_rows(values_only=True), 1):
                    rows += 1
                    cells += len(row)
                    if rows > MAX_ROWS or cells > MAX_CELLS:
                        raise ValueError("Workbook row/cell limit exceeded")
                    add(f"Row {n}: " + json.dumps(row, default=str, ensure_ascii=False))
        finally:
            workbook.close()
        audit["warnings"].append("Formula strings are preserved where exposed; cached values, calculations and formatting are not verified.")
    elif suffix in {".txt", ".md"}:
        add(raw.decode("utf-8-sig"))
    else:
        raise ValueError("Unsupported original type")
    text = "\n".join(parts)
    if not text.strip() or "\x00" in text:
        raise ValueError("No valid extracted text")
    return text, audit


def write_private(path: Path, data: bytes) -> None:
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as h:
        h.write(data)


def extract_batch(manifest: Path, root: Path, output: Path, registry: Path,
                  *, today: date | None = None) -> dict:
    today = today or date.today()
    manifest, root, output = map(private_path, (manifest, root, output))
    if output.exists() or output.is_relative_to(root):
        raise ValueError("Use a new private output directory outside original root")
    known = registry_ids(registry)
    lines = [line for line in bounded_read(manifest, 5_000_000).decode("utf-8").splitlines() if line.strip()]
    if not 1 <= len(lines) <= 100:
        raise ValueError("Extraction requires 1–100 originals per batch")
    output.parent.mkdir(parents=True, exist_ok=True)
    total = 0
    seen = set()
    results = []
    with tempfile.TemporaryDirectory(prefix=".kae-", dir=output.parent) as temp:
        stage = Path(temp) / "batch"
        stage.mkdir(mode=0o700)
        for line in lines:
            row = unique_json(line)
            if not isinstance(row, dict) or set(row) != ORIGINAL_FIELDS:
                raise ValueError("Unexpected original manifest fields")
            doc = row["document_id"]
            if not isinstance(doc, str) or not ID.fullmatch(doc) or doc in seen:
                raise ValueError("Invalid or duplicate document ID")
            seen.add(doc)
            if not review_valid(row, today) or not row["reviewer"].strip() or not row["rights_evidence"].strip():
                raise ValueError("Original processing rights not reviewed")
            from research.knowledge_acquisition import check_url
            check_url(row["source_url"])
            features = row["feature_ids"]
            if not isinstance(features, list) or not features or not set(features) <= known:
                raise ValueError("Unknown feature IDs")
            rel = Path(row["path"])
            path = private_path(root / rel)
            if rel.is_absolute() or not path.is_relative_to(root) or not path.is_file():
                raise ValueError("Original path must be contained")
            raw = bounded_read(path, MAX_ORIGINAL)
            total += len(raw)
            if total > MAX_BATCH:
                raise ValueError("Original byte budget exceeded")
            original_hash = hashlib.sha256(raw).hexdigest()
            if original_hash != row["original_sha256"]:
                raise ValueError("Original checksum mismatch")
            # No in-process fallback. The worker imports render only in its
            # child; rejected or unsupported inputs abort the whole batch.
            from research.brain_parser_worker import parse_original
            text, audit = parse_original(raw, path.suffix.lower())
            data = text.encode("utf-8")
            filename = hashlib.sha256(doc.encode()).hexdigest() + ".md"
            write_private(stage / filename, data)
            item = {k:v for k,v in row.items() if k != "original_sha256"}
            item.update(path=filename, sha256=hashlib.sha256(data).hexdigest())
            # Record original hash in the indexed provenance; keep exact originals separately.
            item["rights_evidence"] += "; original sha256=" + original_hash
            prepare(item, stage, known, today)
            results.append((item, {"document_id": doc, "original_sha256": original_hash,
                                   "extract_sha256": item["sha256"], **audit}))
        if sum((stage / x[0]["path"]).stat().st_size for x in results) > MAX_BATCH:
            raise ValueError("Extracted byte budget exceeded")
        for name, index in (("reviewed.jsonl",0), ("extraction-audit.jsonl",1)):
            write_private(stage/name, ("\n".join(json.dumps(x[index],ensure_ascii=False)
                                                 for x in results)+"\n").encode())
        if output.exists():
            raise FileExistsError("Output already exists")
        stage.rename(output)
    return {"extracted": len(results), "original_bytes": total, "manual_review_required": True}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for name in ("manifest","root","output","registry"):
        p.add_argument("--"+name,type=Path,required=True)
    a=p.parse_args()
    print(json.dumps(extract_batch(a.manifest,a.root,a.output,a.registry)))

if __name__ == "__main__":
    main()
