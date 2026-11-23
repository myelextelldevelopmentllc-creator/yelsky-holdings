"""Prepare a private, page-addressable research index from a user-supplied ZIP."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
from pathlib import Path
from zipfile import ZipFile

POLICY_FILES = {
    "01_SYSTEM_INSTRUCTIONS.md",
    "02_INVESTMENT_WORKFLOW.md",
    "03_RESEARCH_AND_CITATION_POLICY.md",
    "04_RISK_POLICY.md",
    "06_KNOWLEDGE_GAPS_AND_ROADMAP.md",
    "knowledge/instructions/YELSKY_master.md",
}
PAGE = re.compile(r"^## Page (\d+)\s*$", re.MULTILINE)


def build_index(archive_path: Path) -> dict:
    documents = []
    sources = []
    original_pdfs = []
    with ZipFile(archive_path) as archive:
        archive_names = set(archive.namelist())
        manifest = {}
        if "BRAIN_MANIFEST.json" in archive_names:
            raw_manifest = archive.read("BRAIN_MANIFEST.json")
            if len(raw_manifest) > 100_000:
                raise ValueError("Oversized Brain manifest")
            manifest = json.loads(raw_manifest)
        for name in sorted(set(archive.namelist())):
            if not name.startswith("knowledge/original/") or not name.lower().endswith(".pdf"):
                continue
            info = archive.getinfo(name)
            if info.file_size > 100_000_000:
                raise ValueError(f"Oversized original PDF: {name}")
            digest = hashlib.sha256()
            with archive.open(name) as source_file:
                while chunk := source_file.read(1024 * 1024):
                    digest.update(chunk)
            original_pdfs.append({"path": name, "sha256": digest.hexdigest(), "bytes": info.file_size})
        names = [name for name in archive_names if name in POLICY_FILES or
                 (name.startswith("knowledge/extracted_pdfs/") and name.endswith(".md")) or
                 (name.startswith("knowledge/original/Notes/PDFs/") and name.endswith(".md"))]
        if not names:
            raise ValueError("Archive has no recognized research sources")
        for name in sorted(set(names)):
            info = archive.getinfo(name)
            if info.file_size > 5_000_000:
                raise ValueError(f"Oversized source: {name}")
            source = archive.read(name).decode("utf-8")
            version_id = hashlib.sha256(source.encode("utf-8")).hexdigest()
            title = source.splitlines()[0].lstrip("# ").strip()
            document_id = hashlib.sha256(name.encode()).hexdigest()[:16]
            source_path = name
            publication = re.search(r"To cite this article[^\n]*\((\d{4})\)", source[:1500])
            publication_year = int(publication.group(1)) if publication else None
            if name.startswith("knowledge/extracted_pdfs/"):
                match = re.search(r"^Source: `([^`]+)`", source, re.MULTILINE)
                if match:
                    source_path = "knowledge/" + match.group(1)
            sources.append({"document_id": document_id, "title": title,
                            "source_path": source_path, "extracted_path": name,
                            "version_sha256": version_id,
                            "publication_year": publication_year,
                            "page_marked": bool(PAGE.search(source))})
            sections = PAGE.split(source)
            pages = [(None, sections[0])] if len(sections) == 1 else [
                (int(sections[index]), sections[index + 1])
                for index in range(1, len(sections), 2)
            ]
            for page, content in pages:
                paragraphs = [part.strip() for part in re.split(r"\n\s*\n", content) if part.strip()]
                for number, paragraph in enumerate(paragraphs):
                    for offset in range(0, len(paragraph), 1500):
                        passage = paragraph[offset:offset + 1500].strip()
                        if len(passage) < 30:
                            continue
                        documents.append({
                            "document_id": document_id,
                            "chunk_id": f"{document_id}:{page or 'section'}:{number}:{offset}",
                            "title": title,
                            "source_path": source_path,
                            "extracted_path": name,
                            "page": page,
                            "publication_year": publication_year,
                            "version_sha256": version_id,
                            "text": passage,
                        })
    expected = manifest.get("corpus_manifest", {}).get("stats", {}) if isinstance(manifest, dict) else {}
    observed_pdfs = sum(source["extracted_path"].startswith("knowledge/extracted_pdfs/") for source in sources)
    observed_markdown = sum(name.startswith("knowledge/original/") and name.endswith(".md")
                            for name in archive_names)
    expected_pdfs = expected.get("pdfs") if isinstance(expected.get("pdfs"), int) else None
    expected_markdown = expected.get("md") if isinstance(expected.get("md"), int) else None
    complete = (expected_pdfs is not None and expected_markdown is not None and
                observed_pdfs >= expected_pdfs and len(original_pdfs) >= expected_pdfs and
                observed_markdown >= expected_markdown)
    coverage = {"status": "complete" if complete else "partial" if expected else "unverified",
                "expected_pdfs": expected_pdfs, "extracted_pdfs": observed_pdfs,
                "original_pdfs": len(original_pdfs), "expected_original_markdown": expected_markdown,
                "original_markdown": observed_markdown,
                "expected_source_chunks": expected.get("chunks"),
                "indexed_passages": len(documents),
                "manifest_version": manifest.get("version") if isinstance(manifest, dict) else None}
    return {"format": "yelsky-brain-pilot-v1", "documents": sources,
            "original_pdfs": original_pdfs,
            "coverage": coverage,
            "passages": documents}


def build_export_index(documents_path: Path, chunks_path: Path, extracts_root: Path,
                       manifest_path: Path, pdf_root: Path | None = None,
                       supplemental_pdfs: list[Path] | None = None,
                       data_root: Path | None = None,
                       supplemental_texts: list[Path] | None = None) -> dict:
    """Validate the user's full text export without copying its contents into site assets."""
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    expected = manifest["stats"]
    records = [json.loads(line) for line in documents_path.read_text(encoding="utf-8").splitlines() if line]
    if len(records) > 1000 or len({item.get("id") for item in records}) != len(records):
        raise ValueError("Invalid or duplicate document IDs")
    by_id = {item["id"]: item for item in records}
    pdfs = [item for item in records if item.get("file_type") == ".pdf"]
    markdown = [item for item in records if item.get("file_type") == ".md"]
    if len(pdfs) != expected["pdfs"] or len(markdown) != expected["md"]:
        raise ValueError("Document inventory does not match the manifest")
    extracts = {}
    for item in pdfs:
        paths = list(extracts_root.rglob(item["id"] + ".md"))
        if len(paths) != 1 or paths[0].stat().st_size > 5_000_000:
            raise ValueError("Missing, duplicate, or oversized PDF text extract: " + item["id"])
        extracts[item["id"]] = paths[0].read_text(encoding="utf-8")
    original_pdfs = []
    if pdf_root:
        for item in pdfs:
            candidates = list(pdf_root.rglob(Path(item["source_path"]).name))
            if len(candidates) != 1:
                raise ValueError("Missing or duplicate original PDF: " + item["source_path"])
            candidate = candidates[0]
            digest = hashlib.sha256(candidate.read_bytes()).hexdigest()
            if digest != item.get("sha256"):
                raise ValueError("Original PDF hash mismatch: " + item["source_path"])
            original_pdfs.append({"path": item["source_path"], "sha256": digest,
                                  "bytes": candidate.stat().st_size})
    passages = []
    seen = set()
    for line in chunks_path.read_text(encoding="utf-8").splitlines():
        if not line:
            continue
        chunk = json.loads(line)
        document = by_id.get(chunk.get("document_id"))
        if not document or chunk.get("source_path") != document.get("source_path"):
            raise ValueError("Chunk source does not match document inventory")
        identifier, content = chunk.get("chunk_id"), chunk.get("text")
        if (not isinstance(identifier, str) or identifier in seen or not isinstance(content, str)
                or not content.strip() or len(content) > 2000):
            raise ValueError("Invalid or duplicate research chunk")
        seen.add(identifier)
        page = chunk.get("page")
        if document.get("file_type") == ".pdf" and (not isinstance(page, int) or page < 1 or page > document.get("pages", 0)):
            raise ValueError("PDF chunk has an invalid page")
        publication = re.search(r"To cite this article[^\n]*\((\d{4})\)", extracts.get(document["id"], "")[:1500])
        passages.append({"document_id": document["id"], "chunk_id": identifier,
                         "title": chunk.get("title") or document.get("title") or "Untitled source",
                         "source_path": document["source_path"], "page": page,
                         "publication_year": int(publication.group(1)) if publication else None,
                         "version_sha256": document.get("sha256"), "text": content})
    if len(passages) != expected["chunks"]:
        raise ValueError("Chunk count does not match the manifest")
    indexed_pages = len({(item["document_id"], item["page"]) for item in passages
                         if item["page"] is not None})
    if indexed_pages + expected.get("empty_pdf_pages", 0) != expected["pdf_pages"]:
        raise ValueError("PDF page coverage does not match the manifest")
    coverage = {"status": "complete" if len(original_pdfs) == len(pdfs) else "text_complete_originals_missing", "expected_pdfs": expected["pdfs"],
                "extracted_pdfs": len(extracts), "original_pdfs": len(original_pdfs),
                "original_pdf_metadata": len(pdfs),
                "indexed_pdf_pages": indexed_pages, "expected_pdf_pages": expected["pdf_pages"],
                "empty_pdf_pages": expected.get("empty_pdf_pages", 0),
                "expected_original_markdown": expected["md"], "original_markdown": len(markdown),
                "expected_source_chunks": expected["chunks"], "indexed_passages": len(passages),
                "manifest_version": manifest.get("version")}
    sources = [{"document_id": item["id"], "title": item.get("title"),
                "source_path": item.get("source_path"), "version_sha256": item.get("sha256"),
                "file_type": item.get("file_type"), "pages": item.get("pages")}
               for item in records]
    supplemental = []
    if supplemental_pdfs:
        from pypdf import PdfReader
        for path in supplemental_pdfs:
            if not path.is_file() or path.stat().st_size > 25_000_000:
                raise ValueError("Missing or oversized supplemental PDF: " + str(path))
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            source_path = "user_uploads/" + path.name
            if any(item["source_path"] == source_path for item in sources):
                raise ValueError("Duplicate supplemental PDF: " + source_path)
            reader = PdfReader(str(path))
            if len(reader.pages) > 300:
                raise ValueError("Supplemental PDF exceeds 300 pages: " + str(path))
            document_id = "supp-" + digest[:16]
            sources.append({"document_id": document_id, "title": path.stem,
                            "source_path": source_path, "version_sha256": digest,
                            "file_type": ".pdf", "pages": len(reader.pages)})
            supplemental.append({"path": source_path, "sha256": digest,
                                 "bytes": path.stat().st_size, "pages": len(reader.pages)})
            for page_number, page_obj in enumerate(reader.pages, 1):
                page_text = " ".join((page_obj.extract_text() or "").split())
                for offset in range(0, len(page_text), 1500):
                    passage = page_text[offset:offset + 1500].strip()
                    if len(passage) < 30:
                        continue
                    passages.append({"document_id": document_id,
                        "chunk_id": f"{document_id}-p{page_number}-c{offset//1500}",
                        "title": path.stem, "source_path": source_path,
                        "page": page_number, "publication_year": None,
                        "version_sha256": digest, "text": passage})
    coverage["supplemental_pdfs"] = len(supplemental)
    coverage["supplemental_pages"] = sum(item["pages"] for item in supplemental)
    data_files = [item for item in records if item.get("file_type") in (".csv", ".xls", ".xlsx")]
    indexed_data_files = 0
    if data_root:
        for item in data_files:
            candidates = list(data_root.rglob(Path(item["source_path"]).name))
            if len(candidates) != 1 or candidates[0].stat().st_size > 10_000_000:
                raise ValueError("Missing, duplicate, or oversized data file: " + item["source_path"])
            path = candidates[0]
            if hashlib.sha256(path.read_bytes()).hexdigest() != item.get("sha256"):
                raise ValueError("Data file hash mismatch: " + item["source_path"])

            def add_rows(sheet_name, sheet_number, rows):
                buffer, first, last, chunk_number = "", None, None, 0

                def flush():
                    nonlocal buffer, first, last, chunk_number
                    if not buffer:
                        return
                    passages.append({"document_id": item["id"],
                        "chunk_id": f"data-{item['id']}-{sheet_number}-{chunk_number}",
                        "title": item.get("title") or path.stem,
                        "source_path": item["source_path"], "page": None,
                        "sheet": sheet_name, "row_start": first, "row_end": last,
                        "publication_year": None, "version_sha256": item["sha256"],
                        "text": f"Sheet {sheet_name} · rows {first}–{last}\n" + buffer.rstrip()})
                    chunk_number += 1
                    buffer, first, last = "", None, None

                for row_number, row in enumerate(rows, 1):
                    if row_number > 100_000 or len(row) > 200:
                        raise ValueError("Data file exceeds supported sheet dimensions: " + str(path))
                    cells = [f"{column + 1}={json.dumps(value, ensure_ascii=False, default=str)}"
                             for column, value in enumerate(row) if value is not None and value != ""]
                    if not cells:
                        continue
                    line = f"Row {row_number}: " + " | ".join(cells)
                    for offset in range(0, len(line), 1400):
                        segment = line[offset:offset + 1400]
                        if len(buffer) + len(segment) + 1 > 1500:
                            flush()
                        if first is None:
                            first = row_number
                        last = row_number
                        buffer += segment + "\n"
                flush()

            if item["file_type"] == ".csv":
                with path.open(encoding="utf-8-sig", newline="") as source:
                    add_rows("CSV", 0, csv.reader(source))
            elif item["file_type"] == ".xlsx":
                from openpyxl import load_workbook
                workbook = load_workbook(path, read_only=True, data_only=True, keep_links=False)
                try:
                    for number, sheet in enumerate(workbook.worksheets):
                        add_rows(sheet.title, number, sheet.iter_rows(values_only=True))
                finally:
                    workbook.close()
            else:
                import xlrd
                workbook = xlrd.open_workbook(path, on_demand=True)
                try:
                    for number, sheet in enumerate(workbook.sheets()):
                        add_rows(sheet.name, number,
                                 (sheet.row_values(row) for row in range(sheet.nrows)))
                finally:
                    workbook.release_resources()
            indexed_data_files += 1
    coverage["expected_data_files"] = len(data_files)
    coverage["indexed_data_files"] = indexed_data_files
    if coverage["status"] == "complete" and indexed_data_files < len(data_files):
        coverage["status"] = "source_files_pending"
    supplemental_text_count = 0
    for path in supplemental_texts or []:
        if not path.is_file() or path.stat().st_size > 1_000_000 or path.suffix.lower() not in (".md", ".json", ".jsonl", ".txt"):
            raise ValueError("Missing or unsupported supplemental text: " + str(path))
        source_path = "user_uploads/" + path.name
        if any(item["source_path"] == source_path for item in sources):
            raise ValueError("Duplicate supplemental text: " + source_path)
        raw = path.read_bytes()
        content = raw.decode("utf-8-sig")
        digest = hashlib.sha256(raw).hexdigest()
        document_id = "supp-" + digest[:16]
        sources.append({"document_id": document_id, "title": path.stem,
                        "source_path": source_path, "version_sha256": digest,
                        "file_type": path.suffix.lower(), "pages": None})
        for offset in range(0, len(content), 1500):
            passage = content[offset:offset + 1500]
            if not passage.strip():
                continue
            passages.append({"document_id": document_id,
                "chunk_id": f"{document_id}-c{offset//1500}",
                "title": path.stem, "source_path": source_path,
                "page": None, "publication_year": None,
                "version_sha256": digest, "text": passage})
        supplemental_text_count += 1
    coverage["supplemental_text_files"] = supplemental_text_count
    coverage["indexed_passages"] = len(passages)
    return {"format": "yelsky-brain-pilot-v1", "documents": sources,
            "original_pdfs": original_pdfs, "supplemental_pdfs": supplemental,
            "coverage": coverage, "passages": passages}


def main() -> None:
    parser = argparse.ArgumentParser(description="Build a browser import for the private research library")
    parser.add_argument("archive", type=Path, nargs="?")
    parser.add_argument("--documents", type=Path)
    parser.add_argument("--chunks", type=Path)
    parser.add_argument("--extracts-root", type=Path)
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--pdf-root", type=Path)
    parser.add_argument("--supplemental-pdf", type=Path, action="append", default=[])
    parser.add_argument("--data-root", type=Path)
    parser.add_argument("--supplemental-text", type=Path, action="append", default=[])
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.archive:
        index = build_index(args.archive)
    elif all((args.documents, args.chunks, args.extracts_root, args.manifest)):
        index = build_export_index(args.documents, args.chunks, args.extracts_root, args.manifest,
                                   args.pdf_root, args.supplemental_pdf, args.data_root,
                                   args.supplemental_text)
    else:
        parser.error("Provide a ZIP archive or all four full-export paths")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(index['passages'])} passages to {args.out}; coverage {index['coverage']['status']}")


if __name__ == "__main__":
    main()
