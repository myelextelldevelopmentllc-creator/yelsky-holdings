"""Build the complete private Brain import from a directory of user-provided files.

Source PDFs and research text stay outside the public site and repository.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from research.brain import build_export_index

SUPPLEMENTAL_PDFS = (
    "Summary.pdf",
    "Backtesting Review - Cheat Sheet.pdf",
    "2cents_jois.pdf",
)
SUPPLEMENTAL_TEXT = (
    "00_START_HERE.md",
    "01_SYSTEM_INSTRUCTIONS.md",
    "02_INVESTMENT_WORKFLOW.md",
    "03_RESEARCH_AND_CITATION_POLICY.md",
    "04_RISK_POLICY.md",
    "05_OUTPUT_SCHEMA.json",
    "06_KNOWLEDGE_GAPS_AND_ROADMAP.md",
    "YELSKY_master.md",
    "Summary.md",
    "Backtesting Review - Cheat Sheet.md",
    "2cents_jois.md",
    "BRAIN_MANIFEST.json",
    "manifest.json",
    "documents.jsonl",
)


def unique_file(root: Path, name: str) -> Path:
    matches = list(root.rglob(name))
    if len(matches) != 1:
        raise ValueError(f"Expected exactly one {name} under {root}; found {len(matches)}")
    return matches[0]


def main() -> None:
    parser = argparse.ArgumentParser(description="Build a private, readable YELSKY Brain file index")
    parser.add_argument("--uploads-root", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    root = args.uploads_root.resolve()
    if not root.is_dir():
        parser.error("Uploads root does not exist")
    if args.out.resolve().is_relative_to(Path(__file__).resolve().parents[1]):
        parser.error("Write the private index outside the public repository")
    index = build_export_index(
        unique_file(root, "documents.jsonl"), unique_file(root, "chunks.jsonl"),
        root, unique_file(root, "manifest.json"), root,
        [unique_file(root, name) for name in SUPPLEMENTAL_PDFS], root,
        [unique_file(root, name) for name in SUPPLEMENTAL_TEXT],
    )
    coverage = index["coverage"]
    if coverage["status"] != "complete" or len(index["documents"]) != 153 or coverage["indexed_data_files"] != 6:
        raise ValueError("Brain source coverage is incomplete; no index was written")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
    print(f"Private Brain index: {len(index['documents'])} readable files, "
          f"{len(index['passages'])} passages, {args.out.stat().st_size} bytes at {args.out}")


if __name__ == "__main__":
    main()
