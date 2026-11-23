"""Dated market capitalization only. Never infer shares from a stock close."""
import csv
import json
import math
import os
import time
from datetime import date,datetime,timezone
from pathlib import Path
from urllib.parse import urlencode
from .providers import request_json,save_json


def market_cap_api_key(environ=None):
    """Use the FMP market-cap endpoints only after plan access is confirmed."""
    environ = os.environ if environ is None else environ
    enabled = str(environ.get('FMP_MARKET_CAPS_ENABLED', 'false')).strip().lower()
    return environ.get('FMP_API_KEY', '') if enabled in {'1', 'true', 'yes', 'on'} else ''


def fetch_caps(key,symbols,path,*,as_of,opener=None,sleep=time.sleep,max_requests=100):
    from .fmp_client import fmp_request
    if not 1<=max_requests<=200:raise ValueError('FMP_MAX_REQUESTS must be 1–200')
    symbols=sorted(set(s for s in symbols if isinstance(s,str) and s and len(s)<20 and all(c.isalnum() or c in '.-' for c in s)))
    path=Path(path)
    result={'cache_version':2,'status':'unconfigured','retrieved_at_utc':datetime.now(timezone.utc).isoformat(),'as_of':as_of,'requested':len(symbols),'requested_symbols':symbols,'prices':{},'requests':0,'request_budget':max_requests,'diagnostics':[],'rejected_rows':0}
    if key:
        try:
            cached=json.loads(path.read_text())
            if cached.get('cache_version')==2 and cached.get('as_of')==as_of:
                for symbol,item in cached.get('prices',{}).items():
                    if symbol in symbols and 0<=(date.fromisoformat(as_of)-date.fromisoformat(item['as_of'])).days<=30 and 0<float(item['market_cap_usd'])<1e16:result['prices'][symbol]=item
                if len(result['prices'])==len(symbols) or cached.get('provider_status')=='available' and cached.get('request_budget')==max_requests:return cached
        except (OSError,ValueError,TypeError,KeyError):pass
        pending=[s for s in symbols if s not in result['prices']]
        batches=[(pending[i:i+50],False) for i in range(0,len(pending),50)]
        status='empty'
        while batches and result['requests']<max_requests:
            batch,retried=batches.pop(0)
            if result['requests']:sleep(1)
            endpoint='market-capitalization' if len(batch)==1 else 'market-capitalization-batch'
            params={'symbol':batch[0]} if len(batch)==1 else {'symbols':','.join(batch)}
            data,diag=fmp_request(key,endpoint,params,**({'opener':opener} if opener else {}))
            result['requests']+=1;status=diag['status']
            if status!='available':
                result['diagnostics'].append(dict(diag,symbols=batch[:10],batch_size=len(batch)))
                if status in ('access_denied','rate_limited'):break
                if status=='invalid_request' and len(batch)>1:
                    mid=len(batch)//2;batches[0:0]=[(batch[:mid],False),(batch[mid:],False)]
                elif status in ('server_error','network_error','invalid_json') and not retried:
                    sleep(2);batches.insert(0,(batch,True))
                continue
            for item in data:
                try:
                    symbol=item['symbol'];stamp=date.fromisoformat(item['date']);cap=float(item['marketCap'])
                    if isinstance(item['marketCap'],bool):raise ValueError('Invalid cap')
                    if symbol in batch and 0<cap<1e16 and math.isfinite(cap) and 0<=(date.fromisoformat(as_of)-stamp).days<=30:
                        previous=result['prices'].get(symbol)
                        if not previous or stamp.isoformat()>previous['as_of']:result['prices'][symbol]={'market_cap_usd':cap,'as_of':stamp.isoformat()}
                    else:result['rejected_rows']+=1
                except (KeyError,ValueError,TypeError):result['rejected_rows']+=1
        result['provider_status']='available' if len(result['prices'])==len(symbols) and symbols else status if status in ('access_denied','rate_limited') else 'partial_failure' if result['diagnostics'] else 'available'
        result['status']='available' if len(result['prices'])==len(symbols) and symbols else 'partial' if result['prices'] else result['provider_status'] if result['provider_status']!='available' else 'empty'
        result['budget_exhausted']=bool(batches and result['requests']>=max_requests)
    result['missing_symbols']=[s for s in symbols if s not in result['prices']][:20]
    save_json(path,result)
    print(json.dumps({'provider':'FMP market caps','status':result['status'],'available':len(result['prices']),'requested':len(symbols),'requests':result['requests'],'diagnostics':result['diagnostics'][:10],'rejected_rows':result['rejected_rows'],'missing_symbols':result['missing_symbols']}),flush=True)
    return result


def caps_csv(snapshot,path,as_of):
    """Reject stale/future cached figures again before using them in models."""
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    with path.open('w',newline='') as file:
        writer=csv.writer(file);extras=['source','estimated','shares','shares_date','shares_filed','accession','filing_url','split_adjustment','split_source','price_date','price_source'];writer.writerow(['ticker','as_of','market_cap_usd',*extras])
        for symbol,item in snapshot.get('prices',{}).items():
            try:
                age=(date.fromisoformat(as_of)-date.fromisoformat(item['as_of'])).days
                cap=float(item['market_cap_usd'])
                if 0<=age<=30 and math.isfinite(cap) and cap>0:writer.writerow([symbol,item['as_of'],cap,*[item.get(k,'') for k in extras]])
            except (KeyError,ValueError,TypeError):continue
    return path
