"""Complete dated Massive split window for share/price reconciliation."""
import json
import math
import time
from datetime import date,datetime,timedelta,timezone
from pathlib import Path
from urllib.parse import urlencode,urlparse,parse_qsl,urlunparse
from urllib.request import Request,urlopen
from urllib.error import HTTPError,URLError
from .providers import save_json


def fetch_splits(key,path,through,*,opener=urlopen,sleep=time.sleep):
    end=date.fromisoformat(through);start=end-timedelta(days=120);path=Path(path)
    result={'status':'unconfigured','from':start.isoformat(),'through':through,'retrieved_at_utc':datetime.now(timezone.utc).isoformat(),'splits':[],'pages':0}
    if not key:return result
    try:
        cached=json.loads(path.read_text());age=(datetime.now(timezone.utc)-datetime.fromisoformat(cached['retrieved_at_utc'])).total_seconds()
        if cached.get('status')=='available' and cached.get('from')==start.isoformat() and cached.get('through')==through and 0<=age<86400:return cached
    except (OSError,ValueError,TypeError,KeyError):pass
    url='https://api.massive.com/v3/reference/splits?'+urlencode({'execution_date.gte':start.isoformat(),'execution_date.lte':through,'limit':1000,'sort':'execution_date','order':'asc'})
    try:
        seen=set()
        while url:
            if url in seen or result['pages']>=5:raise ValueError('incomplete')
            seen.add(url);sleep(13)
            with opener(Request(url,headers={'Authorization':'Bearer '+key,'Accept':'application/json'}),timeout=30) as response:raw=response.read(2*1024*1024+1)
            result['pages']+=1
            if len(raw)>2*1024*1024:raise ValueError('oversized')
            data=json.loads(raw)
            if not isinstance(data,dict) or data.get('status') not in ('OK','DELAYED') or not isinstance(data.get('results'),list):raise ValueError('invalid')
            for item in data['results']:
                stamp=date.fromisoformat(item['execution_date'])
                if not start<=stamp<=end:continue
                before,after=item['split_from'],item['split_to'];ticker=item['ticker']
                if (not isinstance(ticker,str) or not ticker or len(ticker)>19 or not all(c.isalnum() or c in '.-' for c in ticker)
                    or any(isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) or not 0<v<1e12 for v in (before,after))):raise ValueError('invalid')
                result['splits'].append({'ticker':ticker,'date':stamp.isoformat(),'ratio':after/before})
            url=data.get('next_url')
            if url:
                parsed=urlparse(url)
                if parsed.scheme!='https' or parsed.hostname not in ('api.massive.com','api.polygon.io') or parsed.path!='/v3/reference/splits' or parsed.username or parsed.password:raise ValueError('invalid pagination')
                query=[(k,v) for k,v in parse_qsl(parsed.query) if k.lower() not in ('apikey','api_key','token')]
                url=urlunparse(('https','api.massive.com',parsed.path,'',urlencode(query),''))
        result['status']='available'
    except HTTPError as error:result['status']='access_denied' if error.code in (401,402,403) else 'rate_limited' if error.code==429 else 'unavailable'
    except (OSError,URLError,TimeoutError,ValueError,KeyError,TypeError):result['status']='incomplete'
    save_json(path,result);return result
