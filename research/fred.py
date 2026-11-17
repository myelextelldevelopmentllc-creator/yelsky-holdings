"""Federal Reserve economic observations: dated levels, never trading signals."""
import os
import math
from datetime import date,datetime,timedelta,timezone
from pathlib import Path
from urllib.parse import urlencode
from .providers import request_json,save_json

SERIES={
 'FEDFUNDS':('Effective federal funds rate','Percent; monthly'),
 'DGS2':('2-year Treasury yield','Percent; daily'),
 'DGS10':('10-year Treasury yield','Percent; daily'),
 'T10Y2Y':('10-year minus 2-year Treasury spread','Percentage points; daily'),
 'CPIAUCSL':('Consumer price index','Index level; monthly, seasonally adjusted'),
 'UNRATE':('Unemployment rate','Percent; monthly'),
 'GDPC1':('Real GDP','Billions of chained dollars; quarterly, seasonally adjusted annual rate'),
 'BAMLH0A0HYM2':('High-yield credit spread','Percent; daily'),
}


def fetch_fred(key,path,*,opener=None,now=None):
    now=now or datetime.now(timezone.utc)
    result={'status':'unconfigured','retrieved_at_utc':now.isoformat(),'series':[]}
    if key:
        statuses=[]
        for code,(label,units) in SERIES.items():
            query=urlencode({'api_key':key,'file_type':'json','series_id':code,'sort_order':'desc','limit':2500,'observation_start':(now.date()-timedelta(days=6*366)).isoformat(),'observation_end':now.date().isoformat()})
            data,status=request_json('https://api.stlouisfed.org/fred/series/observations?'+query,**({'opener':opener} if opener else {}))
            values=[];missing_dates=[]
            for item in (data.get('observations',[]) if isinstance(data,dict) else []):
                try:
                    stamp=date.fromisoformat(item['date'])
                    if item['value']=='.':
                        if stamp<=now.date():missing_dates.append(stamp.isoformat())
                        continue
                    value=float(item['value'])
                    if stamp<=now.date() and math.isfinite(value):values.append({'date':stamp.isoformat(),'value':value})
                except (ValueError,KeyError,TypeError):continue
            values.sort(key=lambda x:x['date'],reverse=True)
            if status=='available' and not values:status='empty'
            if values and status=='available':
                max_age=150 if code=='GDPC1' else 70 if code in ('CPIAUCSL','UNRATE','FEDFUNDS') else 10
                if (now.date()-date.fromisoformat(values[0]['date'])).days>max_age:status='stale'
            entry={'id':code,'label':label,'units':units,'status':status,'observations':values,
                   'source':'https://fred.stlouisfed.org/series/'+code,'missing_dates':missing_dates}
            if code=='CPIAUCSL' and values:
                lookup={v['date']:v['value'] for v in values};yoy=[]
                for point in values:
                    prior_value=lookup.get(str(int(point['date'][:4])-1)+point['date'][4:])
                    if prior_value is not None and prior_value>0:yoy.append({'date':point['date'],'value':(point['value']/prior_value-1)*100})
                entry['year_over_year_observations']=yoy
                latest=values[0];prior=next((v for v in values if v['date']==str(int(latest['date'][:4])-1)+latest['date'][4:]),None)
                entry['year_over_year_pct']=(latest['value']/prior['value']-1)*100 if prior and prior['value']>0 else None
            result['series'].append(entry);statuses.append(status)
        result['status']='available' if all(s=='available' for s in statuses) else 'partial' if any(s=='available' for s in statuses) else statuses[0]
    save_json(path,result);return result


if __name__=='__main__':
    import json
    r=fetch_fred(os.getenv('FRED_API_KEY',''),Path('data/raw/macro/fred.json'))
    print(json.dumps({'provider':'FRED','status':r['status'],'series_available':sum(s['status']=='available' for s in r['series'])}))
