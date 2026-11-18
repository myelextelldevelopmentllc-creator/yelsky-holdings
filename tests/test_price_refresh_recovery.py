import contextlib
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from research.massive import fetch_eod, main, read_eod, read_price_status

class PriceRefreshRecoveryTests(unittest.TestCase):
    def test_explicit_timeframe_denial_looks_back_but_key_denial_does_not(self):
        calls=[];pauses=[]
        def opener(request,**kwargs):
            calls.append(request.full_url)
            if len(calls)==1:raise HTTPError(request.full_url,403,'Denied',{},io.BytesIO(b'{"message":"Your plan does not include this data timeframe."}'))
            return io.BytesIO(b'{"status":"OK","results":[{"T":"AAPL","c":100}]}')
        with tempfile.TemporaryDirectory() as folder:
            result=fetch_eod('SECRET',Path(folder)/'eod.json','2026-11-18',opener=opener,sleep=pauses.append)
            self.assertEqual(result['as_of'],'2026-11-16');self.assertEqual(pauses,[13]);self.assertEqual(len(calls),2)
        calls.clear()
        def invalid(request,**kwargs):
            calls.append(request.full_url);raise HTTPError(request.full_url,401,'Invalid key',{},None)
        with tempfile.TemporaryDirectory() as folder:
            with self.assertRaisesRegex(RuntimeError,'denied'):fetch_eod('SECRET',Path(folder)/'eod.json','2026-11-18',opener=invalid,sleep=pauses.append)
            self.assertEqual(len(calls),1)

    def test_generic_403_probes_one_prior_session_only(self):
        calls=[];pauses=[]
        def opener(request,**kwargs):
            calls.append(request.full_url)
            if len(calls)==1:raise HTTPError(request.full_url,403,'Denied',{},io.BytesIO(b'{"status":"ERROR"}'))
            return io.BytesIO(b'{"status":"OK","results":[{"T":"AAPL","c":100}]}')
        with tempfile.TemporaryDirectory() as folder:
            result=fetch_eod('SECRET',Path(folder)/'eod.json','2026-11-18',opener=opener,sleep=pauses.append)
            self.assertEqual(result['as_of'],'2026-11-16');self.assertEqual(pauses,[13]);self.assertEqual(len(calls),2)
        def denied(request,**kwargs):
            calls.append(request.full_url);raise HTTPError(request.full_url,403,'Denied',{},io.BytesIO(b'{"message":"Endpoint not available under subscription"}'))
        calls.clear()
        with tempfile.TemporaryDirectory() as folder:
            with self.assertRaisesRegex(RuntimeError,'denied'):fetch_eod('SECRET',Path(folder)/'eod.json','2026-11-18',opener=denied,sleep=pauses.append)
            self.assertEqual(len(calls),1)

    def run_cli(self,path,as_of='2026-11-18',extra=('--allow-unavailable',),side_effect=None):
        output=io.StringIO()
        with patch.dict(os.environ,{'MASSIVE_API_KEY':'SECRET'}),patch('sys.argv',['massive','--out',str(path),'--as-of',as_of,*extra]),patch('research.massive.fetch_eod',side_effect=side_effect),contextlib.redirect_stdout(output):
            code=main()
        return code,output.getvalue()

    def test_denial_without_cache_is_explicit_unavailable_and_strict_still_fails(self):
        from research.massive import PriceProviderError
        error=PriceProviderError('Massive denied daily-bar access.','access_denied',403)
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'eod.json';code,out=self.run_cli(path,side_effect=error)
            self.assertEqual(code,0);self.assertFalse(path.exists());self.assertNotIn('SECRET',out)
            status=read_price_status(path.with_name('massive-status.json'),'2026-11-18')
            self.assertEqual(status['status'],'unavailable');self.assertEqual(status['http_status'],403)
            self.assertEqual(self.run_cli(path,extra=(),side_effect=error)[0],1)

    def test_previous_valid_price_date_is_preserved_and_old_cache_is_not_used(self):
        from research.massive import PriceProviderError
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'eod.json'
            fetch_eod('SECRET',path,'2026-11-17',opener=lambda *a,**kw:io.BytesIO(b'{"status":"OK","results":[{"T":"AAPL","c":100}]}'))
            original=path.read_bytes();code,out=self.run_cli(path,side_effect=PriceProviderError('Denied','access_denied',403))
            self.assertEqual(code,0);self.assertEqual(path.read_bytes(),original)
            status=read_price_status(path.with_name('massive-status.json'),'2026-11-18');self.assertEqual(status['status'],'cached');self.assertEqual(status['price_date'],'2026-11-16')
            self.assertEqual(self.run_cli(path,as_of='2026-12-01',side_effect=RuntimeError('Network unavailable'))[0],0)
            self.assertEqual(read_price_status(path.with_name('massive-status.json'),'2026-12-01')['status'],'unavailable');self.assertIsNone(read_eod(path,'2026-12-01'))

    def test_malformed_payload_and_corrupt_prior_cache_remain_hard_failures(self):
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'eod.json';self.assertEqual(self.run_cli(path,side_effect=ValueError('Invalid price'))[0],1)
            path.write_text('{broken');self.assertEqual(self.run_cli(path,side_effect=RuntimeError('Network unavailable'))[0],1)
