import io
import json
import tempfile
import unittest
from pathlib import Path
from datetime import datetime,timezone,timedelta
from urllib.error import HTTPError
from research.fred import fetch_fred, read_fred_snapshot, normalize_synthetic_series, SERIES
from research.fmp import fetch_caps,caps_csv
from research.report import read_prices

class ProviderPhaseTests(unittest.TestCase):
    def test_fred_dates_missing_values_and_cpi_transform(self):
        now=datetime(2026,11,17,tzinfo=timezone.utc)
        rows=[{'date':'2026-10-01','value':'110'},{'date':'2025-10-01','value':'100'},
              {'date':'2027-01-01','value':'999'},{'date':'2026-09-01','value':'.'}]
        cpi=normalize_synthetic_series('CPIAUCSL',rows,now=now)
        self.assertAlmostEqual(cpi['year_over_year_pct'],10)
        self.assertEqual(len(cpi['observations']),2)
        self.assertEqual(cpi['missing_dates'],['2026-09-01'])

    def test_fred_rights_block_prevents_request_and_persistence(self):
        def no_network(*args,**kwargs):self.fail('FRED request attempted')
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'fred.json'
            for key in ('','DUMMY_KEY'):
                result=fetch_fred(key,p,opener=no_network)
                self.assertEqual(result['status'],'rights_blocked')
                self.assertEqual(result['series'],[])
                self.assertNotIn('retrieved_at_utc',result)
                self.assertFalse(p.exists())
            p.write_text('legacy fixture not authorized for reuse')
            self.assertEqual(fetch_fred('DUMMY_KEY',p,opener=no_network)['status'],'rights_blocked')
            self.assertEqual(read_fred_snapshot(p)['series'],[])
            self.assertEqual(p.read_text(),'legacy fixture not authorized for reuse')

    def test_synthetic_duplicate_and_nonfinite_rejected(self):
        now=datetime(2026,11,17,tzinfo=timezone.utc)
        row={'date':'2026-10-01','value':'1'}
        for rows in ([row,row],[{'date':'2026-10-01','value':'Infinity'}]):
            with self.assertRaises(ValueError):
                normalize_synthetic_series('CPIAUCSL',rows,now=now)

    def test_caps_dated_validated_and_daily_cached(self):
        calls=[]
        def opener(request,**kwargs):
            calls.append(request.full_url)
            return io.BytesIO(json.dumps([{'symbol':'AAPL','date':'2026-11-16','marketCap':500},{'symbol':'MSFT','date':'2027-01-01','marketCap':600},{'symbol':'BAD','date':'2026-11-16','marketCap':-1}]).encode())
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'caps.json'
            result=fetch_caps('DUMMY_KEY',['AAPL','MSFT'],p,as_of='2026-11-17',opener=opener,sleep=lambda n:None)
            self.assertEqual(result['status'],'partial');self.assertEqual(set(result['prices']),{'AAPL'})
            fetch_caps('DUMMY_KEY',['AAPL','MSFT'],p,as_of='2026-11-17',opener=opener,sleep=lambda n:None)
            self.assertEqual(len(calls),1);self.assertNotIn('DUMMY_KEY',p.read_text())
            csv=caps_csv(result,Path(tmp)/'caps.csv','2026-11-17');self.assertEqual(read_prices(csv,'2026-11-17')['AAPL'],(500.,'2026-11-16'))
            csv=caps_csv(result,csv,'2027-01-17');self.assertEqual(read_prices(csv,'2027-01-17'),{})
    def test_fmp_budget_and_entitlement(self):
        def denied(request,**kwargs):raise HTTPError(request.full_url,403,'Denied',{},None)
        with tempfile.TemporaryDirectory() as tmp:
            result=fetch_caps('DUMMY_KEY',['AAPL'],Path(tmp)/'caps.json',as_of='2026-11-17',opener=denied)
            self.assertEqual(result['status'],'access_denied');self.assertEqual(result['prices'],{})
            with self.assertRaises(ValueError):fetch_caps('',[],Path(tmp)/'caps.json',as_of='2026-11-17',max_requests=0)
