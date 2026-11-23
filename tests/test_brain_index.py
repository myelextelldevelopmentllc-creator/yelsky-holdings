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
