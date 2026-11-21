"""Check published build freshness independently of the refresh job."""
import json
import os
import sys
from datetime import datetime,timezone,timedelta
from urllib.error import HTTPError,URLError
from urllib.request import Request,urlopen


def validate_manifest(data,now=None,max_hours=3):
    now=now or datetime.now(timezone.utc)
    stamp=datetime.fromisoformat(data['generated_at_utc'])
    if stamp.tzinfo is None:
        raise ValueError('Published snapshot timestamp has no timezone')
    age=now-stamp
    if age>=timedelta(hours=max_hours):
        raise ValueError(f'Published snapshot is stale: generated {stamp.isoformat()}, age {age}')
    if age<=timedelta(minutes=-5):
        raise ValueError(f'Published snapshot is future dated: generated {stamp.isoformat()}')
    if not data.get('snapshot_id') or not data.get('screen_runs') or data.get('candidate_common',0)<1:
        raise ValueError('Published snapshot is incomplete')
    return {'status':'healthy','generated_at_utc':stamp.isoformat(),'candidate_common':data['candidate_common']}


def main():
    try:
        url=os.environ['RESEARCH_SITE_URL'].rstrip('/')+'/refresh.json'
        if not url.startswith('https://'):raise ValueError('Configure an HTTPS site URL')
        with urlopen(Request(url,headers={'Cache-Control':'no-cache'}),timeout=30) as response:
            raw=response.read(1024*1024+1)
        if len(raw)>1024*1024:raise ValueError('Oversized manifest')
        print(json.dumps(validate_manifest(json.loads(raw))))
        return 0
    except HTTPError as error:
        reason=f'HTTP {error.code} requesting refresh.json'
    except URLError as error:
        reason=f'Cannot reach published site: {error.reason}'
    except (KeyError,TypeError,ValueError,json.JSONDecodeError) as error:
        reason=f'Invalid published manifest: {error}'
    print(f'Published research health check failed: {reason}',file=sys.stderr)
    return 1


if __name__=='__main__':
    raise SystemExit(main())
