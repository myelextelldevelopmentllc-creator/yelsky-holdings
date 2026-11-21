"""Bounded extended FMP research; source figures remain separate from SEC facts."""
import json
import math
import os
import time
from datetime import date,datetime,timedelta,timezone
from pathlib import Path
from .fmp_client import fmp_request,diagnostic_message
from .providers import save_json
from .calendars import normalize_calendar

FIELDS={
 'income-statement':['revenue','operatingIncome','netIncome','epsDiluted','weightedAverageShsOut','weightedAverageShsOutDil'],
 'balance-sheet-statement':['totalAssets','totalLiabilities','totalStockholdersEquity','cashAndCashEquivalents','shortTermDebt','longTermDebt','totalDebt'],
 'cash-flow-statement':['operatingCashFlow','capitalExpenditure','freeCashFlow'],
 'shares-float':['outstandingShares','floatShares','freeFloat'],
 'analyst-estimates':['revenueAvg','revenueLow','revenueHigh','epsAvg','epsLow','epsHigh','numAnalystsRevenue','numAnalystsEps'],
 'earning-call-transcript-dates':['year','quarter'],
 'earnings-calendar':['epsActual','epsEstimated','revenueActual','revenueEstimated'],
}


def finite(value):
    try:
        if value is None or isinstance(value,bool):return None
        number=float(value);return number if math.isfinite(number) and abs(number)<1e18 else None
    except (ValueError,TypeError):return None


def normalized_rows(endpoint,items,symbol,now,key):
    rows=[]
    for item in items[:2000]:
        if not isinstance(item,dict):continue
        ticker=item.get('symbol',symbol)
        if not isinstance(ticker,str) or not ticker or len(ticker)>19 or not all(c.isalnum() or c in '.-' for c in ticker) or symbol and ticker!=symbol:continue
        try:stamp=date.fromisoformat(str(item['date'])[:10])
        except (ValueError,KeyError,TypeError):continue
        if endpoint not in ('analyst-estimates','earnings-calendar') and stamp>now.date():continue
        if endpoint=='earnings-calendar' and not now.date()-timedelta(days=7)<=stamp<=now.date()+timedelta(days=30):continue
        currency=item.get('reportedCurrency') or item.get('currency')
        currency=currency.upper() if isinstance(currency,str) and len(currency)==3 and currency.isalpha() else None
        fields={k:finite(item.get(k)) for k in FIELDS[endpoint]}
        if endpoint=='earnings-calendar' and stamp>now.date():fields.update(epsActual=None,revenueActual=None)
        if endpoint=='earning-call-transcript-dates':
            if fields['year'] is None or fields['quarter'] not in (1,2,3,4) or not fields['year'].is_integer():continue
        if all(v is None for v in fields.values()):continue
        rows.append({'symbol':ticker,'date':stamp.isoformat(),'currency':currency,'values':fields})
    rows.sort(key=lambda r:r['date'],reverse=endpoint!='earnings-calendar')
    return rows[:500 if endpoint=='earnings-calendar' else 10]


def fetch_research(key,path,*,symbols,opener=None,sleep=time.sleep,max_requests=30,now=None,force=False,include_calendars=False):
    if not 1<=max_requests<=200:raise ValueError('FMP_RESEARCH_MAX_REQUESTS must be 1–200')
    now=now or datetime.now(timezone.utc);path=Path(path)
    symbols=list(dict.fromkeys(s.strip().upper() for s in symbols if s.strip()))
    symbols=[s for s in symbols if len(s)<20 and all(c.isalnum() or c in '.-' for c in s)][:20]
    result={'status':'unconfigured','retrieved_at_utc':now.isoformat(),'symbols':symbols,'companies':{},'calendar':{'status':'unconfigured','rows':[]},'additional_calendars':{},'requests':0,'diagnostics':[]}
    if not key:save_json(path,result);return result
    try:
        cache=json.loads(path.read_text()) if not force else {}
        if cache.get('schema_version')!=1:cache={}
    except (OSError,ValueError,TypeError):cache={}
    denied={};entries=[]
    def get(endpoint,params,symbol='',old=None):
        try:
            age=(now-datetime.fromisoformat(old['retrieved_at_utc'])).total_seconds()
            if old.get('status') in ('available','empty','access_denied') and 0<=age<(3600 if endpoint.endswith('calendar') else 86400):return old
        except (TypeError,KeyError,ValueError):pass
        base={'retrieved_at_utc':now.isoformat(),'status':'budget_exhausted','rows':[]}
        if '*' in denied:return dict(base,status=denied['*'])
        if endpoint in denied:return dict(base,status=denied[endpoint])
        if result['requests']>=max_requests:return base
        if result['requests']:sleep(1)
        data,diag=fmp_request(key,endpoint,params,**({'opener':opener} if opener else {}));result['requests']+=1
        base['status']=diag['status']
        if diag['status']!='available':
            result['diagnostics'].append(dict(diag,symbol=symbol))
            if diag['status'] in ('access_denied','rate_limited'):denied[endpoint]=diag['status']
            if diag['status']=='rate_limited' or diag['http_status']==401:denied['*']=diag['status']
            return base
        base['rows'] = normalize_calendar(endpoint,data,now,key) if endpoint in ('economic-calendar','dividends-calendar') else normalized_rows(endpoint,data,symbol,now,key)
        base['status']='available' if base['rows'] else 'empty';return base
    result['calendar']=get('earnings-calendar',{'from':(now.date()-timedelta(days=7)).isoformat(),'to':(now.date()+timedelta(days=30)).isoformat()},old=cache.get('calendar'))
    entries.append(result['calendar'])
    for symbol in symbols:
        company={}
        for endpoint in FIELDS:
            if endpoint=='earnings-calendar':continue
            params={'symbol':symbol}
            if endpoint in ('income-statement','balance-sheet-statement','cash-flow-statement'):params.update(period='annual',limit=3)
            if endpoint=='analyst-estimates':params.update(period='annual',page=0,limit=10)
            company[endpoint]=get(endpoint,params,symbol,cache.get('companies',{}).get(symbol,{}).get(endpoint));entries.append(company[endpoint])
        result['companies'][symbol]=company
    if include_calendars:
        for endpoint in ('economic-calendar', 'dividends-calendar'):
            entry = get(endpoint, {'from':(now.date()-timedelta(days=7)).isoformat(), 'to':(now.date()+timedelta(days=30)).isoformat()}, old=cache.get('additional_calendars',{}).get(endpoint))
            result['additional_calendars'][endpoint] = entry
            entries.append(entry)
    result['status']='available' if all(e['status']=='available' for e in entries) else 'partial' if any(e['status']=='available' for e in entries) else 'unavailable'
    result['schema_version']=1;save_json(path,result);return result


if __name__=='__main__':
    r=fetch_research(os.getenv('FMP_API_KEY',''),Path('data/raw/market/fmp-research.json'),symbols=os.getenv('FMP_RESEARCH_SYMBOLS','AAPL,MSFT,GOOG').split(','),max_requests=int(os.getenv('FMP_RESEARCH_MAX_REQUESTS','30')),force=os.getenv('FMP_FORCE_RESEARCH_REFRESH')=='true',include_calendars=True)
    print(json.dumps({k:r[k] for k in ('status','symbols','requests','diagnostics')}))
    print(json.dumps({'endpoints':{s:{e:v['status'] for e,v in c.items()} for s,c in r['companies'].items()},'earnings_calendar':r['calendar']['status']}))
