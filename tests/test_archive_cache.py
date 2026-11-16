import unittest
from datetime import datetime, timezone
from scripts.sec_archive_cache_key import archive_cache_key

class Response:
    def __init__(self, version):self.headers={'ETag':version,'Content-Length':'123'}
    def __enter__(self):return self
    def __exit__(self,*args):return False

class ArchiveCacheTests(unittest.TestCase):
    def test_unchanged_archive_versions_reuse_key(self):
        opener=lambda *args,**kwargs:Response('version-one')
        key=archive_cache_key('Analyst analyst@sample.org',opener)
        self.assertEqual(key,archive_cache_key('Analyst analyst@sample.org',opener))
        self.assertNotEqual(key,archive_cache_key('Analyst analyst@sample.org',lambda *a,**k:Response('version-two')))
    def test_metadata_failure_uses_hourly_fallback(self):
        def denied(*args,**kwargs):raise OSError('Denied')
        self.assertEqual(archive_cache_key('analyst@sample.org',denied,datetime(2026,11,16,15,tzinfo=timezone.utc)), 'hour-2026111615')
    def test_missing_contact_fails_before_network(self):
        with self.assertRaises(ValueError):archive_cache_key('')
