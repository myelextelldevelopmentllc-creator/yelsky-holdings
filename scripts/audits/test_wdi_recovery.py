from datetime import timedelta
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, mock
from urllib.error import HTTPError
from scripts import world_indicators as w


class Recovery(TestCase):
    def page(self,code,age=1):
        return [dict(page=1,pages=1,total=100,sourceid="2",lastupdated=(w.TODAY-timedelta(days=age)).isoformat()),
                [dict(indicator=dict(id=code),country=dict(value="Fixture"),date=str(w.TODAY.year-1),
                      value=42,countryiso3code="A"+chr(65+n//10)+chr(65+n%10)) for n in range(100)]]

    def test_archive_retry_and_quota(self):
        code=w.INDICATORS[0]
        with mock.patch.object(w,"archive",side_effect=[TimeoutError(),self.page(code)]), \
                mock.patch.object(w,"query",side_effect=TimeoutError()),mock.patch.object(w.time,"sleep") as sleep:
            self.assertEqual(w.collect(code),self.page(code))
            sleep.assert_called_once()
        with mock.patch.object(w,"archive",side_effect=HTTPError("",429,"limited",{},None)),mock.patch.object(w,"query") as other:
            self.assertIsNone(w.collect(code))
            other.assert_not_called()

    def test_keep_complete_vintage_and_reject_invalid_cache(self):
        with TemporaryDirectory() as folder:
            current,backup=Path(folder)/"current",Path(folder)/"backup"
            with mock.patch.object(w,"collect",side_effect=self.page):
                w.build(current,backup)
            original=backup.read_text()
            with mock.patch.object(w,"collect",return_value=None):
                w.build(current,backup)
            self.assertEqual(json.loads(current.read_text()),json.loads(original))
            for changed in [self.page(w.INDICATORS[0],91),self.page(w.INDICATORS[1]),self.page("OTHER")]:
                rows=json.loads(original)
                rows[0]=changed
                backup.write_text(json.dumps(rows))
                self.assertFalse(w.previous(backup))
