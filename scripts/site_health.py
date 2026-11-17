"""Check published build freshness independently of the refresh job."""
import json
import os
from datetime import datetime,timezone,timedelta
from urllib.request import Request,urlopen


def validate_manifest(data,now=None,max_hours=3):
    now=now or datetime.now(timezone.utc)
    stamp=datetime.fromisoformat(data['generated_at_utc'])
    if stamp.tzinfo is None or not timedelta(minutes=-5)<now-stamp<timedelta(hours=max_hours):
        raise ValueError('Published snapshot is stale or future dated')
    if not data.get('snapshot_id') or not data.get('screen_runs') or data.get('candidate_common',0)<1:
        raise ValueError('Published snapshot is incomplete')
    return {'status':'healthy','generated_at_utc':stamp.isoformat(),'candidate_common':data['candidate_common']}


if __name__=='__main__':
    try:
        url=os.environ['RESEARCH_SITE_URL'].rstrip('/')+'/refresh.json'
        if not url.startswith('https://'):raise ValueError('Configure an HTTPS site URL')
        with urlopen(Request(url,headers={'Cache-Control':'no-cache'}),timeout=30) as response:
            raw=response.read(1024*1024+1)
        if len(raw)>1024*1024:raise ValueError('Oversized manifest')
        print(json.dumps(validate_manifest(json.loads(raw))))
    except Exception:
        raise SystemExit('Published research health check failed; inspect build freshness and availability.') from None
