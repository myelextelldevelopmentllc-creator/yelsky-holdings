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


def fetch_caps(key,symbols,path,*,as_of,opener=None,sleep=time.sleep,max_requests=100):
    if not 1<=max_requests<=200:raise ValueError('FMP_MAX_REQUESTS must be 1–200')
    symbols=sorted(set(s for s in symbols if isinstance(s,str) and s and len(s)<20 and all(c.isalnum() or c in '.-' for c in s)))
    path=Path(path);now=datetime.now(timezone.utc)
    result={'status':'unconfigured','retrieved_at_utc':now.isoformat(),'as_of':as_of,'requested':len(symbols),'prices':{},'requests':0,'request_budget':max_requests}
    result['requested_symbols']=symbols
    if key:
        try:
            cached=json.loads(path.read_text())
            if cached.get('as_of')==as_of and cached.get('status') in ('available','partial') and cached.get('provider_status')=='available' and cached.get('request_budget')==max_requests and set(symbols)<=set(cached.get('requested_symbols',[])):return cached
        except (OSError,ValueError,TypeError):pass
        status='empty'
        for start in range(0,min(len(symbols),max_requests*50),50):
            if start:sleep(1)
            batch=symbols[start:start+50]
            data,status=request_json('https://financialmodelingprep.com/stable/market-capitalization-batch?'+urlencode({'symbols':','.join(batch),'apikey':key}),**({'opener':opener} if opener else {}),sleep=sleep,max_attempts=1)
            result['requests']+=1
            if status!='available':break
            if not isinstance(data,list):status='unavailable';break
            for item in data:
                try:
                    symbol=item['symbol'];stamp=date.fromisoformat(item['date']);cap=float(item['marketCap'])
                    if symbol in batch and symbol not in result['prices'] and 0<cap<1e16 and math.isfinite(cap) and 0<=(date.fromisoformat(as_of)-stamp).days<=30:
                        result['prices'][symbol]={'market_cap_usd':cap,'as_of':stamp.isoformat()}
                except (KeyError,ValueError,TypeError):continue
        result['provider_status']=status
        result['status']=('available' if len(result['prices'])==len(symbols) and symbols else 'partial' if result['prices'] else status if status!='available' else 'empty')
    save_json(path,result);return result


def caps_csv(snapshot,path,as_of):
    """Reject stale/future cached figures again before using them in models."""
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    with path.open('w',newline='') as file:
        writer=csv.writer(file);writer.writerow(['ticker','as_of','market_cap_usd'])
        for symbol,item in snapshot.get('prices',{}).items():
            try:
                age=(date.fromisoformat(as_of)-date.fromisoformat(item['as_of'])).days
                cap=float(item['market_cap_usd'])
                if 0<=age<=30 and math.isfinite(cap) and cap>0:writer.writerow([symbol,item['as_of'],cap])
            except (KeyError,ValueError,TypeError):continue
    return path
