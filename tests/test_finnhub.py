import io
import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError

from research.finnhub import fetch_news
from research.news import fetch_all_news, read_news


class FinnhubTests(unittest.TestCase):
    now = datetime(2026, 11, 16, 15, tzinfo=timezone.utc)

    def headline(self, **changes):
        item = {'headline': 'Issuer results', 'url': 'https://publisher.example/article',
                'source': 'Publisher', 'datetime': self.now.timestamp(), 'related': 'PAY, AAPL, <bad>'}
        return dict(item, **changes)

    def test_normalization_authentication_and_bad_records(self):
        calls = []
        key = 'TEST_FINNHUB_SECRET'
        def opener(request, **kwargs):
            calls.append(request)
            return io.BytesIO(json.dumps([self.headline(headline='Update '+key),
                self.headline(), self.headline(url='javascript:alert(1)'),
                self.headline(url='https://publisher.example/'+key),
                self.headline(url='https://publisher.example/future', datetime=self.now.timestamp()+10000),
                self.headline(url='https://publisher.example/bad', datetime='invalid'),
                self.headline(url='https://publisher.example/huge', datetime=1e100),
                self.headline(url='https://publisher.example/old', datetime=1)]).encode())
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'news.json'
            result = fetch_news(key, path, opener=opener, now=self.now)
            self.assertEqual(result['status'], 'available')
            self.assertEqual(len(result['items']), 1)
            self.assertEqual(result['items'][0]['tickers'], ['PAY', 'AAPL'])
            self.assertNotIn(key, path.read_text())
            self.assertNotIn(key, calls[0].full_url)
            self.assertEqual(calls[0].get_header('X-finnhub-token'), key)

    def test_failure_states_are_optional(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'news.json'
            self.assertEqual(fetch_news('', path, now=self.now)['status'], 'unconfigured')
            for code, expected in [(401,'access_denied'), (403,'access_denied'), (429,'rate_limited'), (500,'unavailable')]:
                def opener(request, **kwargs):raise HTTPError(request.full_url, code, 'Failure', {}, None)
                self.assertEqual(fetch_news('TEST_KEY', path, now=self.now, opener=opener)['status'], expected)
            self.assertEqual(fetch_news('TEST_KEY', path, now=self.now,
                opener=lambda *a, **kw:io.BytesIO(b'{"error":"Denied"}'))['status'], 'unavailable')

    def test_finnhub_fallback_and_combined_cache(self):
        def denied(request, **kwargs):raise HTTPError(request.full_url, 403, 'Denied', {}, None)
        def finnhub(*args, **kwargs):return io.BytesIO(json.dumps([self.headline()]).encode())
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            result = fetch_all_news('MASSIVE_TEST', 'FINNHUB_TEST', directory,
                massive_opener=denied, finnhub_opener=finnhub, now=self.now)
            self.assertEqual(result['status'], 'available')
            self.assertEqual(result['providers'][0]['status'], 'access_denied')
            self.assertEqual(result['items'][0]['provider'], 'Finnhub market news')
            self.assertEqual(read_news(directory/'news.json', now=self.now)['items'], result['items'])

    def test_both_feeds_deduplicate_and_keep_ticker_tags(self):
        def massive(*args, **kwargs):return io.BytesIO(json.dumps({'status':'OK','results':[
            {'title':'Massive headline','article_url':'https://publisher.example/article','publisher':{'name':'Publisher'},
             'published_utc':self.now.isoformat(),'tickers':['MSFT']}]}).encode())
        def finnhub(*args, **kwargs):return io.BytesIO(json.dumps([self.headline()]).encode())
        with tempfile.TemporaryDirectory() as tmp:
            result = fetch_all_news('MASSIVE_TEST', 'FINNHUB_TEST', Path(tmp),
                massive_opener=massive, finnhub_opener=finnhub, now=self.now)
            self.assertEqual(len(result['items']), 1)
            self.assertEqual(result['items'][0]['title'], 'Massive headline')
            self.assertEqual(result['items'][0]['tickers'], ['AAPL','MSFT','PAY'])
            self.assertTrue(all(p['status']=='available' for p in result['providers']))

    def test_report_reads_combined_feed(self):
        from test_research import ResearchTests
        from research.report import build_report
        case = ResearchTests();case.setUp()
        try:
            with tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)/'data'
                fetch_all_news('', 'TEST_KEY', root/'raw'/'market',
                    finnhub_opener=lambda *a, **kw:io.BytesIO(json.dumps([
                        self.headline(datetime=datetime.now(timezone.utc).timestamp())]).encode()))
                output = root/'exports'/'index.html'
                result = build_report(case.db, output, '2026-11-15', external_data=True)
                self.assertEqual(result['news_status'], 'available')
                payload = json.loads(output.read_text().split('const report=',1)[1].split(';\nconst $',1)[0])
                self.assertEqual(payload['news']['items'][0]['provider'], 'Finnhub market news')
                self.assertEqual(payload['news']['providers'][0]['status'], 'unconfigured')
        finally:
            case.tearDown()
