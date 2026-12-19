import os
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from scripts.market_cache_keys import cache_keys


class MarketCacheKeyTests(unittest.TestCase):
    def test_real_symbol_list_has_safe_deterministic_key(self):
        now = datetime(2026, 11, 17, tzinfo=timezone.utc)
        result = cache_keys('AAPL,MSFT,GOOG', '30', now=now)
        key = f"fmp-research-v2-{result['day']}-{result['research_hash']}"
        self.assertNotIn(',', key)
        self.assertLess(len(key), 512)
        self.assertEqual(result, cache_keys(' aapl,MSFT,GOOG,AAPL ', '30', now=now))
        self.assertNotEqual(result, cache_keys('AAPL,MSFT', '30', now=now))
        self.assertNotEqual(result, cache_keys('AAPL,MSFT,GOOG', '60', now=now))
        self.assertNotEqual(result, cache_keys('MSFT,AAPL,GOOG', '30', now=now))

    def test_workflow_script_writes_real_github_outputs(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / 'outputs'
            subprocess.run([sys.executable, 'scripts/market_cache_keys.py'], check=True,
                           env={**os.environ, 'GITHUB_OUTPUT': str(output),
                                'FMP_RESEARCH_SYMBOLS': 'AAPL,MSFT,GOOG',
                                'FMP_RESEARCH_MAX_REQUESTS': '30'})
            values = dict(line.split('=', 1) for line in output.read_text().splitlines())
            self.assertRegex(values['research_hash'], r'^[0-9a-f]{24}$')
            workflow = Path('.github/workflows/refresh-site.yml').read_text()
            self.assertIn('python3 scripts/market_cache_keys.py', workflow)
            self.assertNotIn('steps.market-cache-date.outputs.research_hash', workflow)
            self.assertIn('steps.market-cache-date.outputs.day', workflow)
            self.assertNotIn('data/raw/market/', workflow)
            self.assertNotIn('${{ env.FMP_RESEARCH_SYMBOLS }}', workflow)
