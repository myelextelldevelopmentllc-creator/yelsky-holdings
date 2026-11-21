import io
import json
import tempfile
import unittest
from pathlib import Path
from urllib.error import HTTPError
from research.massive import fetch_eod, read_eod

class Response(io.BytesIO):
    pass

class MassiveTests(unittest.TestCase):
    def test_daily_universe_uses_one_call_and_does_not_save_key(self):
        calls=[]
        def opener(request,**kwargs):
            calls.append(request)
            return Response(json.dumps({'status':'OK','results':[{'T':'AAPL','c':123.45,'v':1000},{'T':'PAY','c':20}]}).encode())
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'prices.json'
            result=fetch_eod('TEST_SECRET_NOT_REAL',path,'2026-11-16',opener=opener)
            self.assertEqual(result['as_of'],'2026-11-13')
            self.assertEqual(read_eod(path,'2026-11-16')['prices']['AAPL']['volume_shares'],1000)
            self.assertEqual(len(calls),1)
            self.assertNotIn('TEST_SECRET_NOT_REAL',path.read_text())
            self.assertNotIn('TEST_SECRET_NOT_REAL',calls[0].full_url)
            fetch_eod('TEST_SECRET_NOT_REAL',path,'2026-11-16',opener=opener)
            self.assertEqual(len(calls),1)
            self.assertIsNone(read_eod(path,'2026-12-01'))
    def test_entitlement_failure_is_not_silently_replaced(self):
        def opener(request,**kwargs):raise HTTPError(request.full_url,403,'Denied',{},None)
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(RuntimeError,'entitlement'):
                fetch_eod('TEST_SECRET_NOT_REAL',Path(tmp)/'x.json','2026-11-16',opener=opener)
    def test_holiday_fallback_is_throttled(self):
        calls=[];pauses=[]
        def opener(request,**kwargs):
            calls.append(request.full_url)
            return Response(json.dumps({'status':'OK','results':[] if len(calls)==1 else [{'T':'AAPL','c':100}]}).encode())
        with tempfile.TemporaryDirectory() as tmp:
            result=fetch_eod('TEST_SECRET_NOT_REAL',Path(tmp)/'x.json','2026-11-17',opener=opener,sleep=pauses.append)
            self.assertEqual(result['as_of'],'2026-11-13')
            self.assertEqual(pauses,[13])
    def test_invalid_price_is_not_published(self):
        def opener(*args,**kwargs):return Response(b'{"status":"OK","results":[{"T":"AAPL","c":-1}]}')
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'x.json'
            with self.assertRaises(ValueError):fetch_eod('TEST_SECRET_NOT_REAL',path,'2026-11-16',opener=opener)
            self.assertFalse(path.exists())
