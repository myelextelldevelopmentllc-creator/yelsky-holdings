import io,json,tempfile,unittest
from pathlib import Path
from datetime import date,timedelta
from urllib.error import HTTPError
from research.bulk import _selected_facts
from research.database import import_companyfacts
from research.sec_market_caps import select_shares,merge_caps,SOURCE
from research.splits import fetch_splits
from research.fmp import caps_csv
from research.report import build_report


class SecCapTests(unittest.TestCase):
    def setUp(self):
        from test_research import ResearchTests,meta
        self.case=ResearchTests();self.case.setUp();self.db=self.case.db;self.meta=meta
        self.snapshot=self.db.execute('SELECT snapshot_id FROM listing_snapshots').fetchone()[0]
        self.db.execute("INSERT INTO security_observations VALUES(?,?,?,?,?,?,?)",('share-submission','0000320193','AAPL','Nasdaq','https://www.sec.gov/Archives/edgar/daily-index/bulkdata/submissions.zip#CIK0000320193.json','2026-11-17T12:00:00+00:00','unverified'))
        self.point={'end':'2026-10-20','val':100,'filed':'2026-11-01','form':'10-Q','accn':'0000320193-26-000001'}
        self.quote={'AAPL':{'as_of':'2026-11-16','close':10.,'currency':'USD','adjustment_policy':'unadjusted','source':'Synthetic quote'}}
        self.actions={'status':'available','from':'2026-07-19','through':'2026-11-16','splits':[]}
        self.add_points([self.point])
    def tearDown(self):self.case.tearDown()
    def add_points(self,points):
        data={'cik':320193,'facts':{'dei':{'EntityCommonStockSharesOutstanding':{'units':{'shares':points}}}}}
        import_companyfacts(self.db,data,self.meta(data))
    def run_caps(self,fmp=None,actions=None):return merge_caps(self.db,self.snapshot,fmp or {},self.quote,actions or self.actions,'2026-11-17')
    def test_single_security_estimate_and_vendor_priority(self):
        result=self.run_caps();self.assertEqual(result['sec_estimated'],1);self.assertEqual(result['prices']['AAPL']['market_cap_usd'],1000)
        self.assertTrue(result['prices']['AAPL']['estimated']);self.assertIn('000032019326000001',result['prices']['AAPL']['filing_url'])
        vendor=self.run_caps({'prices':{'AAPL':{'market_cap_usd':1500,'as_of':'2026-11-16'}}})
        self.assertEqual(vendor['fmp_available'],1);self.assertEqual(vendor['sec_estimated'],0);self.assertEqual(vendor['prices']['AAPL']['market_cap_usd'],1500)
    def test_split_adjustment_and_missing_coverage(self):
        actions=dict(self.actions,splits=[{'ticker':'AAPL','date':'2026-11-05','ratio':2}])
        self.assertEqual(self.run_caps(actions=actions)['prices']['AAPL']['market_cap_usd'],2000)
        actions=dict(self.actions,splits=[{'ticker':'AAPL','date':'2026-11-05','ratio':.1}])
        self.assertEqual(self.run_caps(actions=actions)['prices']['AAPL']['market_cap_usd'],100)
        self.assertNotIn('AAPL',self.run_caps(actions={'status':'access_denied'})['prices'])
        actions=dict(self.actions,splits=[{'ticker':'AAPL','date':'2026-10-20','ratio':2}])
        self.assertNotIn('AAPL',self.run_caps(actions=actions)['prices'])
    def test_split_before_filing_is_not_double_adjusted(self):
        actions=dict(self.actions,splits=[{'ticker':'AAPL','date':'2026-10-25','ratio':2}])
        result=self.run_caps(actions=actions)
        self.assertNotIn('AAPL',result['prices'])
        self.assertEqual(result['rejections']['split_before_filing_restatement_ambiguous'],1)
    def test_stale_future_conflicting_and_weighted_shares(self):
        self.db.execute("DELETE FROM financial_facts WHERE taxonomy='dei'")
        self.add_points([dict(self.point,end='2026-01-01')])
        self.assertEqual(select_shares(self.db,'0000320193','2026-11-16')[1],'stale_shares')
        self.db.execute("DELETE FROM financial_facts WHERE taxonomy='dei'")
        self.add_points([dict(self.point,filed='2026-11-16')])
        self.assertIsNone(select_shares(self.db,'0000320193','2026-11-16')[0])
        self.add_points([self.point,dict(self.point,val=200,accn='0000320193-26-000002')])
        self.assertEqual(select_shares(self.db,'0000320193','2026-11-16')[1],'conflicting_share_values')
        self.db.execute("DELETE FROM financial_facts WHERE taxonomy='dei'")
        self.assertIsNone(select_shares(self.db,'0000320193','2026-11-16')[0])
    def test_duplicate_contexts_survive_sql_key_collapsing_as_conflict(self):
        self.add_points([self.point,dict(self.point,val=200)])
        self.assertEqual(select_shares(self.db,'0000320193','2026-11-16')[1],'conflicting_share_values')
    def test_equivalent_numeric_shares_are_not_false_conflicts(self):
        self.add_points([self.point,dict(self.point,val=100.0)])
        self.assertIsNotNone(select_shares(self.db,'0000320193','2026-11-16')[0])
    def test_share_only_facts_do_not_inflate_financial_coverage(self):
        import zipfile
        from test_pipeline import SUBMISSIONS
        from research.bulk import import_bulk
        with tempfile.TemporaryDirectory() as tmp:
            sub=Path(tmp)/'sub.zip';facts=Path(tmp)/'facts.zip'
            with zipfile.ZipFile(sub,'w') as z:z.writestr('CIK0000320193.json',json.dumps(SUBMISSIONS))
            payload={'cik':320193,'facts':{'dei':{'EntityCommonStockSharesOutstanding':{'units':{'shares':[self.point]}}}}}
            with zipfile.ZipFile(facts,'w') as z:z.writestr('CIK0000320193.json',json.dumps(payload))
            result=import_bulk(self.db,sub,facts,as_of='2026-11-17')
            self.assertEqual(result['facts_with_rows'],0)
            self.assertEqual(result['fact_rows'],1)
    def test_class_adr_and_multiple_submission_tickers_excluded(self):
        for name in ('Issuer Class A Common Stock','Issuer American Depositary Shares','Issuer Ordinary Shares'):
            self.db.execute("UPDATE listing_observations SET security_name=? WHERE ticker='AAPL'",(name,))
            self.assertNotIn('AAPL',self.run_caps()['prices'])
        self.db.execute("UPDATE listing_observations SET security_name='Issuer Common Stock' WHERE ticker='AAPL'")
        self.db.execute("INSERT INTO security_observations VALUES(?,?,?,?,?,?,?)",('share-submission','0000320193','OTHER','Nasdaq','https://www.sec.gov/Archives/edgar/daily-index/bulkdata/submissions.zip#CIK0000320193.json','2026-11-17T12:00:00+00:00','unverified'))
        self.assertNotIn('AAPL',self.run_caps()['prices'])
    def test_bulk_keeps_only_actual_point_shares(self):
        raw={'cik':320193,'facts':{'dei':{'EntityCommonStockSharesOutstanding':{'units':{'shares':[self.point,dict(self.point,start='2026-01-01')]}}},'us-gaap':{'WeightedAverageNumberOfDilutedSharesOutstanding':{'units':{'shares':[self.point]}}}}}
        selected=_selected_facts(raw,'2019-01-01')
        self.assertEqual(selected['facts']['dei']['EntityCommonStockSharesOutstanding']['units']['shares'],[self.point])
        self.assertEqual(selected['facts']['us-gaap'],{})
    def test_report_and_csv_preserve_estimate_provenance(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp);csv=caps_csv(self.run_caps(),path/'caps.csv','2026-11-17')
            output=path/'index.html';build_report(self.db,output,'2026-11-17',price_csv=csv)
            data=json.loads(output.read_text().split('const report=',1)[1].split(';\nconst $',1)[0]);row=next(r for r in data['rows'] if r['ticker']=='AAPL')
            self.assertTrue(row['market_cap_provenance']['estimated']);self.assertEqual(row['market_cap_provenance']['source'],SOURCE)
            self.assertIn('market_cap_estimated',output.with_suffix('.csv').read_text())


class SplitCoverageTests(unittest.TestCase):
    def test_split_feed_cache_and_credential_handling(self):
        calls=[]
        def opener(request,**kwargs):
            calls.append(request);return io.BytesIO(b'{"status":"OK","results":[{"ticker":"AAPL","execution_date":"2026-11-01","split_from":1,"split_to":2}]}')
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'splits.json';result=fetch_splits('TEST_KEY',path,'2026-11-16',opener=opener,sleep=lambda n:None)
            self.assertEqual(result['status'],'available');self.assertEqual(result['splits'][0]['ratio'],2)
            self.assertNotIn('TEST_KEY',path.read_text());self.assertNotIn('TEST_KEY',calls[0].full_url)
            fetch_splits('TEST_KEY',path,'2026-11-16',opener=opener,sleep=lambda n:None);self.assertEqual(len(calls),1)
    def test_denial_and_bad_pagination_cannot_certify_coverage(self):
        def denied(request,**kwargs):raise HTTPError(request.full_url,403,'Denied',{},None)
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'splits.json'
            self.assertEqual(fetch_splits('TEST_KEY',path,'2026-11-16',opener=denied,sleep=lambda n:None)['status'],'access_denied')
            result=fetch_splits('TEST_KEY',path,'2026-11-16',opener=lambda *a,**kw:io.BytesIO(b'{"status":"OK","results":[],"next_url":"https://evil.example/splits"}'),sleep=lambda n:None)
            self.assertEqual(result['status'],'incomplete')
