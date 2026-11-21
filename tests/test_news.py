import io
import json
import tempfile
import unittest
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.error import HTTPError
from research.news import attach_authorized_articles, fetch_news, read_news

class NewsTests(unittest.TestCase):
    now = datetime(2026, 11, 16, 15, tzinfo=timezone.utc)
    def test_links_timestamps_and_secret_redaction(self):
        key='TEST_NEWS_KEY';calls=[]
        valid={'title':'Company update '+key,'article_url':'https://publisher.example/article','publisher':{'name':'Publisher'},'published_utc':'2026-11-16T14:30:00Z','tickers':['PAY','<script>']}
        def opener(request,**kwargs):
            calls.append(request)
            return io.BytesIO(json.dumps({'status':'OK','results':[valid,valid,dict(valid,article_url='javascript:alert(1)'),dict(valid,article_url='https://publisher.example/future',published_utc='2027-01-01T00:00:00Z'),dict(valid,article_url='https://publisher.example/'+key)]}).encode())
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'news.json';result=fetch_news(key,path,opener=opener,now=self.now)
            self.assertEqual(result['status'],'available');self.assertEqual(len(result['items']),1)
            self.assertEqual(result['items'][0]['tickers'],['PAY']);self.assertNotIn(key,path.read_text());self.assertNotIn(key,calls[0].full_url)
            self.assertEqual(read_news(path,now=self.now)['status'],'available')
            self.assertEqual(read_news(path,now=self.now+timedelta(hours=4))['status'],'stale')
    def test_denied_news_does_not_break_refresh(self):
        def opener(request,**kwargs):raise HTTPError(request.full_url,403,'Denied',{},None)
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'news.json';result=fetch_news('TEST_KEY',path,opener=opener,now=self.now)
            self.assertEqual(result['status'],'access_denied');self.assertEqual(result['items'],[])
    def test_no_key_and_malformed_payload(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'news.json'
            self.assertEqual(fetch_news('',path,now=self.now)['status'],'unconfigured')
            self.assertEqual(fetch_news('TEST_KEY',path,now=self.now,opener=lambda *a,**kw:io.BytesIO(b'[]'))['status'],'unavailable')
            path.write_text('[]');self.assertEqual(read_news(path,now=self.now)['status'],'unavailable')
    def test_full_article_requires_matching_active_display_permission(self):
        urls = [f"https://publisher.example/{index}" for index in range(4)]
        news = {"items": [{"url": url} for url in urls]}
        approved = {
            "public_display_authorized": True,
            "text": "Cleared test article",
            "credit": "Courtesy of the test publisher",
            "display_until_utc": (self.now + timedelta(days=1)).isoformat(),
        }
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "authorized-articles.json"
            path.write_text(json.dumps({
                urls[0]: approved,
                urls[1]: dict(approved, display_until_utc=self.now.isoformat()),
                urls[2]: dict(approved, public_display_authorized=False),
            }))
            result = attach_authorized_articles(news, path, now=self.now)
        self.assertEqual(result["items"][0]["authorized_article"]["text"], approved["text"])
        self.assertTrue(all("authorized_article" not in item for item in result["items"][1:]))
        self.assertNotIn("authorized_article", news["items"][0])

    def test_report_embeds_optional_news_and_benchmark_metadata(self):
        from test_research import ResearchTests
        from research.report import build_report
        case=ResearchTests();case.setUp()
        try:
            with tempfile.TemporaryDirectory() as tmp:
                root=Path(tmp)/'data';output=root/'exports'/'index.html'
                news_path=root/'raw'/'market'/'massive-news.json'
                def denied(request,**kwargs):raise HTTPError(request.full_url,403,'Denied',{},None)
                fetch_news('TEST_KEY',news_path,opener=denied)
                result=build_report(case.db,output,'2026-11-15',external_data=True)
                self.assertEqual(result['news_status'],'access_denied')
                html=output.read_text();payload=json.loads(html.split('const report=',1)[1].split(';\nconst $',1)[0])
                self.assertEqual(payload['news']['items'],[]);self.assertEqual(payload['benchmark_prices'],{})
                self.assertIn('function localScan',html);self.assertIn('function renderDesk',html)
        finally:case.tearDown()
