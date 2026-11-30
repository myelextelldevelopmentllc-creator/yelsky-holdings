"""Bounded in-memory inspection of fictional EDINET document ZIPs.

No filesystem extraction, XML parsing, malware clearance or production authorization.
"""
from dataclasses import dataclass
from hashlib import sha256
from io import BytesIO
from pathlib import PurePosixPath
import re
import stat
import unicodedata
import zipfile
import zlib

MAX_ARCHIVE = 8_000_000
MAX_MEMBER = 8_000_000
MAX_EXPANDED = 32_000_000
MAX_ENTRIES = 500
MAX_RATIO = 100
ALLOWED = frozenset({".xbrl",".xml",".xsd",".htm",".html",".css",".csv",
                     ".txt",".pdf",".png",".jpg",".jpeg",".gif"})


@dataclass(frozen=True)
class MemberDigest:
    path: str
    size: int
    sha256: str


@dataclass(frozen=True)
class ArchiveManifest:
    archive_sha256: str
    members: tuple[MemberDigest, ...]
    expanded_bytes: int
    rights: str = "synthetic_only"


def _path(info):
    name = info.orig_filename
    if (name != info.filename or len(name) > 512 or not name
            or name.startswith("/") or "\\" in name or ":" in name
            or any(ord(c)<32 or ord(c)==127 for c in name)):
        raise ValueError("unsafe archive member path")
    path = name[:-1] if info.is_dir() else name
    parts = path.split("/")
    for p in parts:
        if (not p or p in (".","..") or p.endswith((" ","."))
                or re.fullmatch(r"(?i:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])",p.split(".")[0])):
            raise ValueError("unsafe archive path segment")
    return unicodedata.normalize("NFC",path).casefold()


def inspect_fixture_zip(raw, *, rights="synthetic_only"):
    if rights != "synthetic_only" or type(raw) is not bytes or not 0 < len(raw) <= MAX_ARCHIVE:
        raise ValueError("bounded synthetic archive required")
    if not raw.startswith(b"PK\x03\x04"):
        raise ValueError("expected ZIP container")
    try:
        with zipfile.ZipFile(BytesIO(raw)) as archive:
            entries = archive.infolist()
            if not 1 <= len(entries) <= MAX_ENTRIES:
                raise ValueError("archive entry limit")
            paths, dirs, total = set(), set(), 0
            prepared = []
            for info in entries:
                path = _path(info)
                kind = stat.S_IFMT(info.external_attr >> 16)
                if (path in paths or info.flag_bits & 1
                        or info.compress_type not in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED)
                        or kind not in (0, stat.S_IFDIR if info.is_dir() else stat.S_IFREG)):
                    raise ValueError("duplicate or unsupported archive member")
                paths.add(path)
                if info.is_dir():
                    if info.file_size:
                        raise ValueError("directory contains data")
                    dirs.add(path)
                    continue
                if (PurePosixPath(path).suffix not in ALLOWED
                        or info.file_size > MAX_MEMBER
                        or info.file_size > MAX_RATIO * max(1,info.compress_size)):
                    raise ValueError("member type or expansion limit")
                total += info.file_size
                if total > MAX_EXPANDED:
                    raise ValueError("archive expansion limit")
                prepared.append((info,path))
            files = paths-dirs
            for path in paths:
                parts=path.split("/")
                if any("/".join(parts[:i]) in files for i in range(1,len(parts))):
                    raise ValueError("file/directory path collision")
            if not prepared:
                raise ValueError("no document members")
            results, expanded = [], 0
            for info,path in prepared:
                digest, size = sha256(), 0
                with archive.open(info) as stream:
                    while chunk := stream.read(65536):
                        size += len(chunk)
                        expanded += len(chunk)
                        if size > info.file_size or size > MAX_MEMBER or expanded > MAX_EXPANDED:
                            raise ValueError("stream expansion limit")
                        digest.update(chunk)
                if size != info.file_size:
                    raise ValueError("member size mismatch")
                results.append(MemberDigest(info.filename,size,digest.hexdigest()))
            return ArchiveManifest(sha256(raw).hexdigest(),tuple(sorted(results,key=lambda x:x.path)),expanded)
    except (zipfile.BadZipFile, RuntimeError, NotImplementedError, OSError, EOFError, zlib.error) as error:
        raise ValueError("invalid or unsupported archive") from error
