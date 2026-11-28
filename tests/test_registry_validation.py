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
            self.assertEqual(len(result['errors']), len(TABLES))

    def test_post_policy_is_valid_only_without_query_parameters(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for name in TABLES:
                shutil.copyfile(ROOT/name, root/name)
            path = root/'PROVIDER_ENDPOINT_REGISTRY.csv'
            with path.open(encoding='utf-8-sig', newline='') as stream:
                reader = csv.DictReader(stream)
                fields, rows = reader.fieldnames, list(reader)
            rows[0]['Method'] = 'POST'
            rows[0]['Allowed query parameters'] = ''
            with path.open('w', encoding='utf-8', newline='') as stream:
                writer = csv.DictWriter(stream, fieldnames=fields)
                writer.writeheader(); writer.writerows(rows)
            self.assertEqual(validate_registry(root)['status'], 'valid')
            rows[0]['Allowed query parameters'] = 'token'
            with path.open('w', encoding='utf-8', newline='') as stream:
                writer = csv.DictWriter(stream, fieldnames=fields)
                writer.writeheader(); writer.writerows(rows)
            result = validate_registry(root)
            self.assertTrue(any('POST policy cannot allow query parameters' in error
                                for error in result['errors']))

    def test_endpoint_policy_must_bind_to_registered_source_and_review(self):
        for change, expected in [('source', 'source/access registration missing'),
                                 ('url', 'unsafe endpoint URL'),
                                 ('review', 'enabled policy lacks approved free rights evidence'),
                                 ('limits', 'invalid expiry or request limits'),
                                 ('query', 'invalid query parameter allowlist')]:
            with self.subTest(change=change), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                for name in TABLES:
                    shutil.copyfile(ROOT/name, root/name)
                path = root/'PROVIDER_ENDPOINT_REGISTRY.csv'
                with path.open(encoding='utf-8-sig', newline='') as stream:
                    reader = csv.DictReader(stream)
                    fields, rows = reader.fieldnames, list(reader)
                if change == 'source': rows[0]['Source'] = 'Unknown Provider'
                elif change == 'url': rows[0]['Endpoint URL'] = 'https://user:secret@example.com/data?token=x'
                elif change == 'review': rows[0]['Review status'] = 'pending'
                elif change == 'limits': rows[0]['Daily requests'] = '1000'
                else: rows[0]['Allowed query parameters'] = 'filter[bad] &token'
                with path.open('w', encoding='utf-8', newline='') as stream:
                    writer = csv.DictWriter(stream, fieldnames=fields)
                    writer.writeheader(); writer.writerows(rows)
                result = validate_registry(root)
                self.assertTrue(any(expected in error for error in result['errors']))
