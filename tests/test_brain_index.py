"""Private Brain indexes retain source versions and page locations."""
import tempfile
import unittest
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

from research.brain import build_index, build_export_index


class BrainIndexTests(unittest.TestCase):
    def test_export_csv_is_readable_and_source_verified(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / 'sample.csv'
            source.write_text('year,return\n2025,0.12\n', encoding='utf-8')
            path = 'original/Notes/Pages/sample.csv'
            (root / 'documents.jsonl').write_text(json.dumps({
                'id': 'sample', 'title': 'Returns table', 'source_path': path,
                'file_type': '.csv', 'sha256': hashlib.sha256(source.read_bytes()).hexdigest()
            }) + '\n', encoding='utf-8')
            (root / 'chunks.jsonl').write_text(json.dumps({
                'document_id': 'sample', 'source_path': path, 'chunk_id': 'sample-1',
                'text': 'Returns table with source notes and definitions.'
            }) + '\n', encoding='utf-8')
            (root / 'manifest.json').write_text(json.dumps({'stats': {
                'pdfs': 0, 'md': 0, 'chunks': 1, 'pdf_pages': 0
            }}), encoding='utf-8')
            args = [root / 'documents.jsonl', root / 'chunks.jsonl', root,
                    root / 'manifest.json']
            pending = build_export_index(*args)
            self.assertEqual(pending['coverage']['status'], 'source_files_pending')
            index = build_export_index(*args, data_root=root)
            self.assertEqual(index['coverage']['indexed_data_files'], 1)
            self.assertEqual(index['coverage']['status'], 'complete')
            self.assertTrue(any('Row 2: 1="2025" | 2="0.12"' in p['text']
                                for p in index['passages']))
            source.write_text('year,return\n2025,0.13\n', encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'hash mismatch'):
                build_export_index(*args, data_root=root)

    def test_versions_and_pages(self):
        with tempfile.TemporaryDirectory() as temporary:
            archive = Path(temporary) / 'brain.zip'
            with ZipFile(archive, 'w') as output:
                output.writestr('BRAIN_MANIFEST.json',
                                '{"version":"1.0","corpus_manifest":{"stats":{"pdfs":1,"md":0,"chunks":1}}}')
                output.writestr('knowledge/extracted_pdfs/source.md',
                                '# Research example\n\n## Page 2\n\nA research passage with enough words to be searchable and citeable.\n')
                output.writestr('knowledge/original/Notes/PDFs/source.pdf', b'%PDF-1.7 example')
            index = build_index(archive)
            self.assertEqual(len(index['documents']), 1)
            self.assertTrue(index['documents'][0]['page_marked'])
            self.assertEqual(index['passages'][0]['page'], 2)
            self.assertEqual(index['passages'][0]['version_sha256'],
                             index['documents'][0]['version_sha256'])
            self.assertEqual(len(index['documents'][0]['version_sha256']), 64)
            self.assertEqual(len(index['original_pdfs']), 1)
            self.assertEqual(index['original_pdfs'][0]['bytes'], 16)
            self.assertEqual(index['coverage']['status'], 'complete')
            self.assertEqual(index['coverage']['expected_pdfs'], 1)

    def test_archive_rejects_unsafe_members_before_reading(self):
        from zipfile import ZipInfo
        import stat
        import warnings
        with tempfile.TemporaryDirectory() as temporary:
            archive = Path(temporary) / 'brain.zip'
            for names in [
                ['../outside.txt'], ['/absolute.txt'], ['folder\\bad.txt'],
                ['same.txt', 'SAME.txt'], ['same.txt', 'same.txt'],
            ]:
                with self.subTest(names=names), warnings.catch_warnings():
                    warnings.simplefilter('ignore', UserWarning)
                    with ZipFile(archive, 'w') as output:
                        for name in names:
                            output.writestr(name, 'ignored')
                        output.writestr('01_SYSTEM_INSTRUCTIONS.md', '# Valid research source')
                    with self.assertRaises(ValueError):
                        build_index(archive)
            link = ZipInfo('link.txt')
            link.create_system = 3
            link.external_attr = (stat.S_IFLNK | 0o777) << 16
            with ZipFile(archive, 'w') as output:
                output.writestr(link, 'target')
                output.writestr('01_SYSTEM_INSTRUCTIONS.md', '# Valid research source')
            with self.assertRaisesRegex(ValueError, 'member type'):
                build_index(archive)

    def test_archive_budget_checks_ignored_members_and_manifest(self):
        from unittest.mock import patch
        from research.brain_ingestion import check_archive
        with tempfile.TemporaryDirectory() as temporary:
            archive = Path(temporary) / 'brain.zip'
            with ZipFile(archive, 'w') as output:
                output.writestr('ignored.txt', 'x' * 100)
                output.writestr('01_SYSTEM_INSTRUCTIONS.md', '# Valid research source')
            with ZipFile(archive) as source:
                with self.assertRaisesRegex(ValueError, 'expanded byte'):
                    check_archive(source, max_expanded=110)
                with self.assertRaisesRegex(ValueError, 'entry budget'):
                    check_archive(source, max_entries=1)
            with patch('research.brain.MAX_ARCHIVE_COMPRESSED', 1):
                with self.assertRaisesRegex(ValueError, 'compressed byte'):
                    build_index(archive)
            for invalid in ['{"corpus_manifest":{"stats":{"pdfs":true}}}',
                            '{"corpus_manifest":{"stats":{"pdfs":1,"pdfs":2}}}',
                            '{"corpus_manifest":[]}', '[]']:
                with ZipFile(archive, 'w') as output:
                    output.writestr('BRAIN_MANIFEST.json', invalid)
                    output.writestr('01_SYSTEM_INSTRUCTIONS.md', '# Valid research source')
                with self.assertRaises(ValueError):
                    build_index(archive)

    def test_duplicate_pages_and_malformed_source_reference(self):
        with tempfile.TemporaryDirectory() as temporary:
            archive = Path(temporary) / 'brain.zip'
            cases = [
                ("Invalid or duplicate page marker",
                 ["# Example", "## Page 1", "A long paragraph.",
                  "## Page 1", "Duplicate."]),
                ("Unsafe archive/source path",
                 ["# Example", "Source: `../outside.pdf`", "Text."]),
            ]
            for reason, lines in cases:
                with self.subTest(reason=reason):
                    with ZipFile(archive, 'w') as output:
                        output.writestr('knowledge/extracted_pdfs/source.md',
                                        chr(10).join(lines))
                    with self.assertRaisesRegex(ValueError, reason):
                        build_index(archive)

    def test_output_and_jsonl_limits(self):
        from unittest.mock import patch
        from research.brain_ingestion import BoundedPassages, object_rows
        with patch('research.brain_ingestion.MAX_PASSAGES', 1):
            passages = BoundedPassages()
            passages.append({'text': 'first'})
            with self.assertRaisesRegex(ValueError, 'passage budget'):
                passages.append({'text': 'second'})
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / 'records.jsonl'
            path.write_text('{"id":"a","id":"b"}' + chr(10), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'Duplicate JSON'):
                object_rows(path, limit=100, max_rows=2)
            path.write_text(chr(10).join(['{}', '{}', '']), encoding='utf-8')
            self.assertEqual(object_rows(path, limit=100, max_rows=2), [{}, {}])
            with self.assertRaisesRegex(ValueError, 'row budget'):
                object_rows(path, limit=100, max_rows=1)
            with self.assertRaisesRegex(ValueError, 'byte budget'):
                object_rows(path, limit=1, max_rows=2)

    def test_final_index_rejects_duplicate_identity(self):
        from research.brain_ingestion import checked_index
        doc = {'document_id': 'd'}
        passage = {'document_id': 'd', 'chunk_id': 'p'}
        with self.assertRaisesRegex(ValueError, 'Duplicate indexed document'):
            checked_index({'documents': [doc, doc], 'passages': []})
        with self.assertRaisesRegex(ValueError, 'duplicate indexed passage'):
            checked_index({'documents': [doc], 'passages': [passage, passage]})
        with self.assertRaisesRegex(ValueError, 'Unknown document'):
            checked_index({'documents': [], 'passages': [passage]})

    def test_full_pdf_export_requires_page_membership_and_exact_coverage(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            docs, chunks, manifest = (root / name for name in ("docs.jsonl", "chunks.jsonl", "manifest.json"))
            source = "original/Notes/PDFs/sample.pdf"
            text1 = "A verified first page passage for the synthetic research example."
            text2 = "A distinct second page passage for the synthetic research example."
            raw = b"synthetic original PDF bytes"
            original = root / "sample.pdf"
            original.write_bytes(raw)
            docs.write_text(json.dumps({"id": "sample", "source_path": source, "title": "Example",
                "file_type": ".pdf", "pages": 2, "sha256": hashlib.sha256(raw).hexdigest()}) + "\n")
            extract = root / "sample.md"
            extract.write_text("# Example\n\n## Page 1\n" + text1 + "\n\n## Page 2\n" + text2)
            manifest.write_text(json.dumps({"stats": {"pdfs": 1, "md": 0, "chunks": 2,
                "pdf_pages": 2, "empty_pdf_pages": 0}}))
            rows = [{"document_id": "sample", "source_path": source, "chunk_id": "c1", "page": 1, "text": text1},
                    {"document_id": "sample", "source_path": source, "chunk_id": "c2", "page": 2, "text": text2}]
            def write(items):
                chunks.write_text("\n".join(json.dumps(row) for row in items) + "\n")
            write(rows)
            result = build_export_index(docs, chunks, root, manifest, pdf_root=root)
            self.assertEqual(result["coverage"]["status"], "complete")
            self.assertEqual(result["documents"][0]["extract_sha256"], hashlib.sha256(extract.read_bytes()).hexdigest())
            self.assertIn("not original text verification", result["coverage"]["verification"])
            for bad in (dict(rows[1], text="Invented source text"), dict(rows[1], page=1)):
                write([rows[0], bad])
                with self.assertRaisesRegex(ValueError, "does not match supplied page"):
                    build_export_index(docs, chunks, root, manifest)
            write([rows[0], dict(rows[0], chunk_id="c2")])
            with self.assertRaisesRegex(ValueError, "Per-document PDF page coverage"):
                build_export_index(docs, chunks, root, manifest)
            write(rows)
            extract.write_text("## Page 1\n" + text1 + "\n## Page 3\n" + text2)
            with self.assertRaisesRegex(ValueError, "page inventory"):
                build_export_index(docs, chunks, root, manifest)

    def test_private_atomic_index_replacement_and_rollback(self):
        import os
        import stat
        from unittest.mock import patch
        from research.brain_ingestion import private_atomic_index
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            target = root / "index.json"
            first = {"documents": [], "passages": [], "coverage": {"status": "first"}}
            second = dict(first, coverage={"status": "second"})
            private_atomic_index(target, first)
            self.assertEqual(stat.S_IMODE(target.stat().st_mode), 0o600)
            self.assertEqual(json.loads(target.read_text()), first)
            with patch("os.replace", side_effect=OSError("synthetic failure")):
                with self.assertRaises(OSError):
                    private_atomic_index(target, second)
            self.assertEqual(json.loads(target.read_text()), first)
            self.assertEqual(list(root.glob(".brain-*.tmp")), [])
            target.chmod(0o644)
            private_atomic_index(target, second)
            self.assertEqual(json.loads(target.read_text()), second)
            self.assertEqual(stat.S_IMODE(target.stat().st_mode), 0o600)
            link = root / "link.json"
            link.symlink_to(target)
            with self.assertRaisesRegex(ValueError, "Unsafe"):
                private_atomic_index(link, first)
            alias = root / "hardlink.json"
            os.link(target, alias)
            with self.assertRaisesRegex(ValueError, "Unsafe"):
                private_atomic_index(target, first)
            self.assertEqual(json.loads(target.read_text()), second)
            writable = root / "shared"
            writable.mkdir(mode=0o777)
            writable.chmod(0o777)
            with self.assertRaisesRegex(ValueError, "owner-controlled"):
                private_atomic_index(writable / "index.json", first)

    def test_private_output_rejects_repo_and_invalid_index(self):
        from research.brain_ingestion import private_atomic_index
        with tempfile.TemporaryDirectory() as temporary:
            target = Path(temporary) / "index.json"
            with self.assertRaises(ValueError):
                private_atomic_index(target, {"documents": [], "passages": [], "invalid": float("nan")})
            self.assertFalse(target.exists())
            with self.assertRaisesRegex(ValueError, "outside the repository"):
                private_atomic_index(Path(__file__).resolve().parent / "index.json",
                                     {"documents": [], "passages": []})

    def test_extract_page_metadata_does_not_allocate_from_claimed_count(self):
        from research.brain_ingestion import pdf_extract_pages
        with self.assertRaisesRegex(ValueError, "page inventory"):
            pdf_extract_pages("## Page 1\nSample", 10**100)

    def test_finite_json_rejects_overflow_and_preserves_numeric_types(self):
        import math
        from research.brain_ingestion import unique_json
        for token in ("1e309", "-1e309", "1e999999", "NaN", "Infinity", "-Infinity"):
            for raw in (token, '[' + token + ']', '{"ignored":{"nested":[' + token + ']}}'):
                with self.subTest(raw=raw), self.assertRaisesRegex(ValueError, "Non-finite JSON number"):
                    unique_json(raw)
        for raw in ('{"x":1,"x":2}', '{"nested":{"x":1,"x":2}}'):
            with self.assertRaisesRegex(ValueError, "Duplicate JSON key"):
                unique_json(raw)
        values = unique_json(b'[1, true, null, 1e3, -1e3, 1.7976931348623157e308, -0.0, 1e-999, "1e309"]')
        self.assertEqual(values, [1, True, None, 1000.0, -1000.0, 1.7976931348623157e308, -0.0, 0.0, "1e309"])
        self.assertEqual([type(x) for x in values], [int, bool, type(None), float, float, float, float, float, str])
        self.assertEqual(math.copysign(1, values[6]), -1)

    def test_archive_manifest_overflow_rejected_even_in_ignored_metadata(self):
        with tempfile.TemporaryDirectory() as temporary:
            archive = Path(temporary) / "brain.zip"
            def write(token):
                with ZipFile(archive, "w") as output:
                    output.writestr("BRAIN_MANIFEST.json", '{"version":"1","corpus_manifest":{"stats":{"pdfs":0,"md":0,"chunks":1},"ignored":[' + token + ']}}')
                    output.writestr("01_SYSTEM_INSTRUCTIONS.md", "# Synthetic source\n\nA sufficiently long synthetic research paragraph.")
            write("1e3")
            self.assertEqual(build_index(archive)["coverage"]["status"], "complete")
            for token in ("1e309", "-1e309", "NaN", "Infinity", "-Infinity"):
                with self.subTest(token=token):
                    write(token)
                    with self.assertRaisesRegex(ValueError, "Non-finite JSON number"):
                        build_index(archive)

    def test_export_manifest_and_jsonl_overflow_preserves_existing_output(self):
        import contextlib
        import io
        from unittest.mock import patch
        from research.brain import main
        from research.brain_ingestion import object_rows
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            docs, chunks, manifest, out = (root / n for n in ("docs.jsonl", "chunks.jsonl", "manifest.json", "index.json"))
            source = "original/sample.md"
            doc = {"id":"sample", "title":"Synthetic", "source_path":source, "file_type":".md", "sha256": "a"*64}
            chunk = {"document_id":"sample", "source_path":source, "chunk_id":"sample-1", "text":"A synthetic research passage."}
            base = {docs:json.dumps(doc), chunks:json.dumps(chunk), manifest:json.dumps({"stats":{"pdfs":0,"md":1,"chunks":1,"pdf_pages":0}})}
            def write(token, target=None):
                for path, raw in base.items():
                    path.write_text((raw[:-1] + ',"ignored":{"value":' + token + '}}' if path == target else raw) + "\n", encoding="utf-8")
            args = ["brain", "--documents", str(docs), "--chunks", str(chunks), "--extracts-root", str(root), "--manifest", str(manifest), "--out", str(out)]
            write("1e3", docs)
            with patch("sys.argv", args), contextlib.redirect_stdout(io.StringIO()):
                main()
            before = out.read_bytes()
            self.assertEqual(json.loads(before)["coverage"]["status"], "complete")
            for target in (manifest, docs, chunks):
                for token in ("1e309", "-1e309"):
                    with self.subTest(target=target.name, token=token):
                        write(token, target)
                        with patch("sys.argv", args), contextlib.redirect_stdout(io.StringIO()) as log:
                            with self.assertRaisesRegex(ValueError, "Non-finite JSON number"):
                                main()
                        self.assertEqual(log.getvalue(), "")
                        self.assertEqual(out.read_bytes(), before)
                        self.assertEqual(list(root.glob(".brain-*.tmp")), [])
            docs.write_text('{"ok":1e3}\n{"ignored":[-1e309]}\n')
            with self.assertRaisesRegex(ValueError, "Non-finite JSON number"):
                object_rows(docs, limit=1000, max_rows=2)

    def test_worker_output_rejects_overflow_before_schema_validation(self):
        from research.brain_parser_worker import _validated_output
        self.assertEqual(_validated_output(b'{"text":"Research","audit":{"format":".txt","warnings":[]}}', ".txt"), ("Research", {"format":".txt", "warnings":[]}))
        for token in ("1e309", "-1e309", "NaN", "Infinity", "-Infinity"):
            for raw in (token, '{"text":"Research","audit":{"format":".txt","warnings":[' + token + ']}}', '{"text":"Research","audit":{"format":".txt","warnings":[],"ignored":{"n":' + token + '}}}'):
                with self.subTest(raw=raw), self.assertRaisesRegex(ValueError, "Non-finite JSON number"):
                    _validated_output(raw.encode(), ".txt")
        with self.assertRaisesRegex(ValueError, "Duplicate JSON key"):
            _validated_output(b'{"text":"a","text":"b","audit":{}}', ".txt")
