"""Show required setup without exposing keys or claiming untested entitlements."""
import json
import os
from pathlib import Path
from .providers import read_snapshot


def readiness(root=Path('data')):
    return {'credentials':{name:bool(os.getenv(name)) for name in ('SEC_CONTACT','MASSIVE_API_KEY','FINNHUB_API_KEY','FRED_API_KEY','FMP_API_KEY')},
            'fred_status':read_snapshot(root/'raw/macro/fred.json',36).get('status'),
            'market_caps_status':read_snapshot(root/'raw/market/fmp-caps.json',36).get('status'),
            'backtesting':'Not ready: point-in-time universe, delisted securities, adjusted prices, actions and vintage fundamentals are required.',
            'private_storage':'Requires Cloudflare Access application, verified private identity settings, D1 binding and migrations. No API key alone enables it.'}

if __name__=='__main__':print(json.dumps(readiness(),indent=2))
