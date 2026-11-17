import io,json,tempfile,unittest
from pathlib import Path
from datetime import datetime,timezone
from urllib.error import HTTPError
from urllib.parse import urlparse,parse_qs
from research.fmp_client import fmp_request
from research.fmp import fetch_caps
from research.fmp_research import fetch_research,normalized_rows

class FmpExpansionTests(unittest.TestCase):
    now=datetime(2026,11,17,12,tzinfo=timezone.utc)
    def test_redacted_http_and_soft_errors(self):
        key='DUMMY_SECRET'
        def denied(request,**kwargs):raise HTTPError(request.full_url,403,'Denied',{},io.BytesIO(json.dumps({'Error Message':'Premium endpoint '+key+' https://example.org/?apikey='+key}).encode()))
        _,diag=fmp_request(key,'test',{},opener=denied)
        self.assertEqual(diag['status'],'access_denied');self.assertEqual(diag['http_status'],403)
        self.assertNotIn(key,json.dumps(diag));self.assertNotIn('https://',diag['message'])
        _,diag=fmp_request(key,'test',{},opener=lambda *a,**kw:io.BytesIO(b'{"Error Message":"Invalid API key"}'))
        self.assertEqual(diag['status'],'access_denied')
    def test_bad_symbol_batch_does_not_abort_universe(self):
        calls=[]
        def opener(request,**kwargs):
            query=parse_qs(urlparse(request.full_url).query);symbols=query.get('symbols',query.get('symbol'))[0].split(',');calls.append(symbols)
            if 'BAD' in symbols:raise HTTPError(request.full_url,400,'Bad symbol',{},io.BytesIO(b'{"error":"invalid symbol"}'))
            return io.BytesIO(json.dumps([{'symbol':s,'date':'2026-11-17','marketCap':100} for s in symbols]).encode())
        with tempfile.TemporaryDirectory() as tmp:
            result=fetch_caps('DUMMY_SECRET',['AAA','BAD','CCC'],Path(tmp)/'caps.json',as_of='2026-11-17',opener=opener,sleep=lambda n:None,max_requests=10)
            self.assertEqual(set(result['prices']),{'AAA','CCC'});self.assertTrue(result['diagnostics']);self.assertEqual(result['requests'],5)
    def test_transient_retry_and_strict_budget(self):
        calls=[]
        def opener(request,**kwargs):
            calls.append(request)
            if len(calls)==1:raise HTTPError(request.full_url,503,'Unavailable',{},None)
            return io.BytesIO(b'[{"symbol":"AAA","date":"2026-11-17","marketCap":100}]')
        with tempfile.TemporaryDirectory() as tmp:
            result=fetch_caps('DUMMY_SECRET',['AAA'],Path(tmp)/'caps.json',as_of='2026-11-17',opener=opener,sleep=lambda n:None,max_requests=2)
            self.assertEqual(result['status'],'available');self.assertEqual(len(calls),2)
    def test_extended_research_cache_and_currency(self):
        calls=[]
        def opener(request,**kwargs):
            calls.append(request.full_url);endpoint=urlparse(request.full_url).path.split('/')[-1]
            item={'symbol':'AAPL','date':'2026-11-16','reportedCurrency':'usd','revenue':100,'operatingIncome':20,'netIncome':10,'weightedAverageShsOutDil':10,'totalAssets':200,'operatingCashFlow':15,'outstandingShares':9,'epsAvg':2,'year':2026,'quarter':3,'epsActual':1,'epsEstimated':.8}
            return io.BytesIO(json.dumps([item]).encode())
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'research.json'
            result=fetch_research('DUMMY_SECRET',path,symbols=['AAPL'],opener=opener,sleep=lambda n:None,now=self.now)
            self.assertEqual(result['requests'],7);self.assertEqual(result['status'],'available')
            self.assertEqual(result['companies']['AAPL']['income-statement']['rows'][0]['currency'],'USD')
            self.assertNotIn('DUMMY_SECRET',path.read_text())
            again=fetch_research('DUMMY_SECRET',path,symbols=['AAPL'],opener=opener,sleep=lambda n:None,now=self.now)
            self.assertEqual(again['requests'],0)
            future=normalized_rows('earnings-calendar',[{'symbol':'AAPL','date':'2026-11-20','epsActual':9,'epsEstimated':1}], '',self.now,'DUMMY_SECRET')
            self.assertIsNone(future[0]['values']['epsActual'])
    def test_global_rate_limit_stops_research_calls(self):
        calls=[]
        def opener(request,**kwargs):calls.append(request);raise HTTPError(request.full_url,429,'Rate limited',{},None)
        with tempfile.TemporaryDirectory() as tmp:
            result=fetch_research('DUMMY_SECRET',Path(tmp)/'research.json',symbols=['AAPL','MSFT'],opener=opener,sleep=lambda n:None,now=self.now)
            self.assertEqual(len(calls),1);self.assertEqual(result['calendar']['status'],'rate_limited')
    def test_report_vendor_data_remains_separate(self):
        from test_research import ResearchTests
        from research.report import build_report
        case=ResearchTests();case.setUp()
        try:
            with tempfile.TemporaryDirectory() as tmp:
                root=Path(tmp)/'data';p=root/'raw/market/fmp-research.json';p.parent.mkdir(parents=True)
                p.write_text(json.dumps({'retrieved_at_utc':datetime.now(timezone.utc).isoformat(),'status':'partial','symbols':['AAPL'],'companies':{'AAPL':{'income-statement':{'status':'available','rows':[{'symbol':'AAPL','date':'2025-12-31','currency':'USD','values':{'revenue':999}}]}}},'calendar':{'status':'available','rows':[]}}))
                output=root/'exports/index.html';build_report(case.db,output,'2026-11-15')
                data=json.loads(output.read_text().split('const report=',1)[1].split(';\nconst $',1)[0]);row=next(r for r in data['rows'] if r['ticker']=='AAPL')
                self.assertNotEqual(row['metrics']['revenue'],999);self.assertEqual(row['fmp_research']['income-statement']['rows'][0]['values']['revenue'],999)
                self.assertNotIn('DUMMY_SECRET',output.read_text())
        finally:case.tearDown()

    def test_probe_rejects_non_market_cap_payload(self):
        from research.fmp_probe import probe
        result=probe('DUMMY_SECRET',opener=lambda *a,**kw:io.BytesIO(b'[{"message":"not a market cap"}]'))
        self.assertEqual(result['status'],'invalid_schema');self.assertEqual(result['usable_rows'],0)
