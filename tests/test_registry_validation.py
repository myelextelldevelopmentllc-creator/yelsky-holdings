"""Check real registries and corrupted fixture copies without touching sources."""
import csv
from pathlib import Path
import shutil
import tempfile
import unittest
from research.registry_validation import TABLES, validate_registry

ROOT = Path(__file__).resolve().parents[1]/'docs/blueprint'


class RegistryTests(unittest.TestCase):
    def test_current_registry(self):
        result = validate_registry(ROOT)
        self.assertEqual(result['errors'], [])
        self.assertEqual(result['features'], result['coverage_rows'])
        self.assertEqual(result['sources'], result['access_rows'])

    def test_corruptions_fail_closed(self):
        for mutation in ('duplicate', 'missing', 'name', 'source', 'width', 'header', 'empty'):
            with self.subTest(mutation=mutation), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                for name in TABLES:
                    shutil.copyfile(ROOT/name, root/name)
                path = root/'FEATURE_SOURCE_COVERAGE.csv'
                with path.open(newline='') as stream:
                    rows = [row for row in csv.reader(stream) if row]
                if mutation == 'duplicate': rows.append(rows[1])
                if mutation == 'missing': rows.pop()
                if mutation == 'name': rows[1][1] = 'wrong name'
                if mutation == 'source': rows[1][2] = 'Unknown Provider'
                if mutation == 'width': rows[1].append('extra')
                if mutation == 'empty': rows = rows[:1]
                if mutation == 'header': rows[0][0] = 'wrong header'
                with path.open('w', newline='') as stream:
                    csv.writer(stream).writerows(rows)
                self.assertEqual(validate_registry(root)['status'], 'invalid')

    def test_missing_registry_reports_failure(self):
        with tempfile.TemporaryDirectory() as directory:
            result = validate_registry(directory)
            self.assertEqual(result['status'], 'invalid')
            self.assertEqual(len(result['errors']), 4)
