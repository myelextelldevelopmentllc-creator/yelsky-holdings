"""Prepare a private, page-addressable research index from a user supplied pilot ZIP."""
from __future__ import annotations

import argparse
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
    with ZipFile(archive_path) as archive:
        names = [name for name in archive.namelist() if name in POLICY_FILES or
                 (name.startswith("knowledge/extracted_pdfs/") and name.endswith(".md")) or
                 (name.startswith("knowledge/original/Notes/PDFs/") and name.endswith(".md"))]
        if not names:
            raise ValueError("Archive has no recognized research sources")
        for name in sorted(set(names)):
            info = archive.getinfo(name)
            if info.file_size > 5_000_000:
                raise ValueError(f"Oversized source: {name}")
            source = archive.read(name).decode("utf-8")
            title = source.splitlines()[0].lstrip("# ").strip()
            document_id = hashlib.sha256(name.encode()).hexdigest()[:16]
            source_path = name
            publication = re.search(r"To cite this article[^\n]*\((\d{4})\)", source[:1500])
            publication_year = int(publication.group(1)) if publication else None
            if name.startswith("knowledge/extracted_pdfs/"):
                match = re.search(r"^Source: `([^`]+)`", source, re.MULTILINE)
                if match:
                    source_path = "knowledge/" + match.group(1)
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
                            "text": passage,
                        })
    return {"format": "yelsky-brain-pilot-v1", "passages": documents}


def main() -> None:
    parser = argparse.ArgumentParser(description="Build a browser import for the private research library")
    parser.add_argument("archive", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    index = build_index(args.archive)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(index['passages'])} passages to {args.out}")


if __name__ == "__main__":
    main()
