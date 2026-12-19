"""Fail-closed resource and metadata guards for offline research ingestion.

Not a parser sandbox or proof of source rights. No extraction to filesystem.
"""
import json
import math
import re
import stat
import unicodedata
from pathlib import Path
from zipfile import ZIP_STORED, ZIP_DEFLATED

MAX_ARCHIVE_ENTRIES = 4096
MAX_ARCHIVE_EXPANDED = 1_000_000_000
MAX_ARCHIVE_FILE = 100_000_000
MAX_ARCHIVE_COMPRESSED = 512_000_000
MAX_DOCUMENTS = 1000
MAX_PASSAGES = 15000
MAX_INDEX_BYTES = 20_000_000
SAFE_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,127}\Z")


def safe_name(name):
    if not isinstance(name, str) or not name or len(name) > 1024:
        raise ValueError("Invalid archive/source path")
    if "\\" in name or ":" in name or any(ord(c) < 32 or ord(c) == 127 for c in name):
        raise ValueError("Unsafe archive/source path")
    parts = name.rstrip("/").split("/")
    if any(part in ("", ".", "..") for part in parts):
        raise ValueError("Unsafe archive/source path")
    return unicodedata.normalize("NFC", "/".join(parts)).casefold()


def check_archive(archive, *, max_entries=MAX_ARCHIVE_ENTRIES,
                  max_expanded=MAX_ARCHIVE_EXPANDED, max_file=MAX_ARCHIVE_FILE):
    entries = archive.infolist()
    if len(entries) > max_entries:
        raise ValueError("Archive entry budget exceeded")
    names = set()
    expanded = 0
    for info in entries:
        name = safe_name(info.orig_filename)
        if info.orig_filename != info.filename or name in names:
            raise ValueError("Duplicate or ambiguous archive member")
        names.add(name)
        mode = stat.S_IFMT(info.external_attr >> 16)
        if mode not in (0, stat.S_IFREG, stat.S_IFDIR):
            raise ValueError("Unsupported archive member type")
        if info.flag_bits & 1 or info.compress_type not in (ZIP_STORED, ZIP_DEFLATED):
            raise ValueError("Unsupported encrypted or compressed archive member")
        if not 0 <= info.file_size <= max_file:
            raise ValueError("Archive member byte budget exceeded")
        expanded += info.file_size
        if expanded > max_expanded:
            raise ValueError("Archive expanded byte budget exceeded")
    return {info.filename: info for info in entries}


def read_member(archive, info, limit):
    if info.file_size > limit:
        raise ValueError("Archive member exceeds read limit")
    with archive.open(info) as handle:
        raw = handle.read(limit + 1)
    if len(raw) != info.file_size or len(raw) > limit:
        raise ValueError("Archive member size mismatch")
    return raw


def read_file(path, limit):
    path = Path(path)
    if not path.is_file() or path.is_symlink():
        raise ValueError("Expected a regular input file")
    with path.open("rb") as handle:
        raw = handle.read(limit + 1)
    if len(raw) > limit:
        raise ValueError("Input file byte budget exceeded")
    return raw


def unique_json(raw):
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError("Duplicate JSON key")
            result[key] = value
        return result
    def invalid_constant(_):
        raise ValueError("Non-finite JSON number")
    def finite_float(token):
        value = float(token)
        if not math.isfinite(value):
            raise ValueError("Non-finite JSON number")
        return value
    return json.loads(raw, object_pairs_hook=pairs, parse_constant=invalid_constant,
                      parse_float=finite_float)


def object_rows(path, *, limit, max_rows):
    raw = read_file(path, limit).decode("utf-8")
    rows = []
    for line in raw.splitlines():
        if not line.strip():
            continue
        if len(rows) >= max_rows:
            raise ValueError("JSONL row budget exceeded")
        item = unique_json(line)
        if not isinstance(item, dict):
            raise ValueError("Expected JSONL object")
        rows.append(item)
    return rows


def stats_object(value, required=()):
    if not isinstance(value, dict):
        raise ValueError("Invalid manifest statistics")
    for key in set(required) | ({"pdfs", "md", "chunks", "pdf_pages", "empty_pdf_pages"} & value.keys()):
        if type(value.get(key)) is not int or value[key] < 0:
            raise ValueError("Invalid manifest count")
    return value


class BoundedPassages(list):
    def __init__(self):
        super().__init__()
        self.bytes = 0

    def append(self, item):
        if len(self) >= MAX_PASSAGES:
            raise ValueError("Index passage budget exceeded")
        self.bytes += len(json.dumps(item, ensure_ascii=False).encode("utf-8")) + 2
        if self.bytes > MAX_INDEX_BYTES:
            raise ValueError("Index byte budget exceeded")
        super().append(item)


def checked_index(index):
    if len(index["passages"]) > MAX_PASSAGES:
        raise ValueError("Index passage budget exceeded")
    if len(index["documents"]) > MAX_DOCUMENTS:
        raise ValueError("Index document budget exceeded")
    ids = [doc["document_id"] for doc in index["documents"]]
    known = set(ids)
    if len(known) != len(ids):
        raise ValueError("Duplicate indexed document ID")
    passage_ids = set()
    for passage in index["passages"]:
        if passage["document_id"] not in known or passage["chunk_id"] in passage_ids:
            raise ValueError("Unknown document or duplicate indexed passage ID")
        passage_ids.add(passage["chunk_id"])
    if len(json.dumps(index, ensure_ascii=False, allow_nan=False).encode("utf-8")) > MAX_INDEX_BYTES:
        raise ValueError("Index byte budget exceeded")
    return index

def pdf_extract_pages(text, expected_pages):
    """Verify the supplied extract's page inventory, not original PDF authenticity."""
    if not isinstance(text, str) or "\x00" in text:
        raise ValueError("Invalid PDF extract text")
    parts = re.split(r"^## Page (\d+)[ \t]*\r?$", text, flags=re.MULTILINE)
    if len(parts) == 1:
        raise ValueError("PDF extract has no page markers")
    result = {}
    for pos in range(1, len(parts), 2):
        page = int(parts[pos])
        if page in result:
            raise ValueError("Duplicate PDF extract page")
        result[page] = " ".join(parts[pos + 1].split())
    if len(result) != expected_pages or any(page != ordinal for ordinal, page in enumerate(result, 1)):
        raise ValueError("PDF extract page inventory does not match document")
    return result


def private_atomic_index(path, index):
    """Publish locally, outside the repo, with owner-only mode and atomic replacement.

    Requires a trusted owner-controlled destination directory on POSIX.
    Does not sandbox concurrent same-user processes.
    """
    import os
    import secrets

    if os.name != "posix":
        raise ValueError("Private atomic index output requires POSIX")
    checked_index(index)
    data = json.dumps(index, ensure_ascii=False, allow_nan=False).encode("utf-8")
    if len(data) > MAX_INDEX_BYTES:
        raise ValueError("Index byte budget exceeded")
    path = Path(path).expanduser()
    if path.name in ("", ".", "..") or path.is_symlink():
        raise ValueError("Unsafe private index destination")
    repo = Path(__file__).resolve().parents[1]
    parent = path.parent.resolve()
    if parent.is_relative_to(repo):
        raise ValueError("Private index must remain outside the repository")
    parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    fd = os.open(parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    temporary = None
    try:
        info = os.fstat(fd)
        if info.st_uid != os.geteuid() or info.st_mode & 0o022:
            raise ValueError("Private index requires an owner-controlled directory")
        try:
            info = os.stat(path.name, dir_fd=fd, follow_symlinks=False)
        except FileNotFoundError:
            pass
        else:
            if not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid() or info.st_nlink != 1:
                raise ValueError("Unsafe private index destination")
        candidate = ".brain-" + secrets.token_hex(16) + ".tmp"
        handle = os.open(candidate, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
                         0o600, dir_fd=fd)
        temporary = candidate
        with os.fdopen(handle, "wb") as stream:
            os.fchmod(stream.fileno(), 0o600)
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path.name, src_dir_fd=fd, dst_dir_fd=fd)
        temporary = None
    finally:
        try:
            if temporary is not None:
                os.unlink(temporary, dir_fd=fd)
        finally:
            os.close(fd)
