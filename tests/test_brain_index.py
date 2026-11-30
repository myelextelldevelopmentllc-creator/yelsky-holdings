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
