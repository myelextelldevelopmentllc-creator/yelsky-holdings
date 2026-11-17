"""Low-cost endpoint probe with redacted diagnostics and validated row counts."""
import json
import math
import os
from datetime import date
from .fmp_client import fmp_request


def probe(key,*,opener=None,as_of=None):
    if not key:return {'provider':'FMP probe','status':'unconfigured','rows':0,'usable_rows':0}
    as_of=as_of or date.today()
    data,diag=fmp_request(key,'market-capitalization-batch',{'symbols':'AAPL,MSFT,GOOG'},**({'opener':opener} if opener else {}))
    usable=set()
    for item in data or []:
        try:
            cap=float(item['marketCap']);stamp=date.fromisoformat(item['date'])
            if item['symbol'] in ('AAPL','MSFT','GOOG') and not isinstance(item['marketCap'],bool) and math.isfinite(cap) and 0<cap<1e16 and 0<=(as_of-stamp).days<=30:usable.add(item['symbol'])
        except (KeyError,TypeError,ValueError):continue
    if diag['status']=='available' and not usable:diag.update(status='invalid_schema',message='No valid dated market-cap rows returned')
    return {'provider':'FMP probe',**diag,'rows':len(data) if data is not None else 0,'usable_rows':len(usable),'usable_symbols':sorted(usable)}


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser();parser.add_argument('--strict',action='store_true');args=parser.parse_args()
    result=probe(os.getenv('FMP_API_KEY',''));print(json.dumps(result))
    if args.strict and (result['status']!='available' or not result['usable_rows']):raise SystemExit(1)
