import io,json,tempfile,unittest
from datetime import datetime,timezone
from pathlib import Path
from research.news_media import image_url
from research.news import fetch_news,merge_news
from research.finnhub import fetch_news as fetch_finnhub
from research.fred import fetch_fred

class NewsMediaTests(unittest.TestCase):
    def test_public_images_reject_credentials_and_private_hosts(self):
        for value in ('http://example.org/a','javascript:alert(1)','https://user:pass@example.org/a','https://127.0.0.1/a','https://localhost/a','https://example.org/a?apiKey=secret','https://example.org/SECRET/a'):
            self.assertIsNone(image_url(value,'SECRET'))
        self.assertEqual(image_url('https://cdn.example.org/photo.jpg'),'https://cdn.example.org/photo.jpg')
    def test_both_providers_keep_media_and_deduplicate(self):
        now=datetime(2026,11,17,16,tzinfo=timezone.utc)
        massive={'status':'OK','results':[{'title':'Earnings results','article_url':'https://example.org/story','published_utc':now.isoformat(),'publisher':{'name':'Publisher'},'description':'An earnings summary TEST_KEY','image_url':'https://cdn.example.org/news.jpg','tickers':['PAY']}]}
        finnhub=[{'headline':'Earnings results','url':'https://example.org/story','datetime':now.timestamp(),'source':'Publisher','image':'https://cdn.example.org/other.jpg','summary':'A short summary','related':'PAY'}]
        with tempfile.TemporaryDirectory() as tmp:
            a=fetch_news('TEST_KEY',Path(tmp)/'massive.json',opener=lambda *a,**kw:io.BytesIO(json.dumps(massive).encode()),now=now)
            b=fetch_finnhub('TEST_KEY',Path(tmp)/'finnhub.json',opener=lambda *a,**kw:io.BytesIO(json.dumps(finnhub).encode()),now=now)
            result=merge_news([a,b],now=now);self.assertEqual(len(result['items']),1)
            self.assertEqual(result['items'][0]['image_url'],'https://cdn.example.org/news.jpg')
            self.assertNotIn('TEST_KEY',json.dumps(result))
            a['items'][0]['image_url']=None;self.assertEqual(merge_news([a,b],now=now)['items'][0]['image_url'],'https://cdn.example.org/other.jpg')
    def test_fred_history_request_yoy_and_gaps(self):
        now=datetime(2026,11,17,16,tzinfo=timezone.utc);calls=[]
        def opener(request,**kwargs):
            calls.append(request.full_url)
            return io.BytesIO(json.dumps({'observations':[{'date':'2026-10-01','value':'110'},{'date':'2025-10-01','value':'100'},{'date':'2026-09-01','value':'.'}]}).encode())
        with tempfile.TemporaryDirectory() as tmp:
            result=fetch_fred('TEST_KEY',Path(tmp)/'fred.json',opener=opener,now=now)
            self.assertTrue(all('limit=2500' in url and 'observation_start=' in url for url in calls))
            cpi=next(s for s in result['series'] if s['id']=='CPIAUCSL')
            self.assertAlmostEqual(cpi['year_over_year_observations'][0]['value'],10)
            self.assertEqual(cpi['missing_dates'],['2026-09-01'])
