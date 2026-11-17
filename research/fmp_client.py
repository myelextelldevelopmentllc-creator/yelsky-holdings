"""FMP requests with bounded, credential-redacted diagnostics."""
import json
import re
from urllib.error import HTTPError,URLError
from urllib.parse import urlencode,quote
from urllib.request import Request,urlopen


def diagnostic_message(value,key):
    text=str(value)
    for secret in (key,quote(key,safe='')):
        if secret:text=text.replace(secret,'[redacted]')
    text=re.sub(r'https?://\S+','[provider URL]',text)
    text=re.sub(r'(?i)(apikey|api_key|token|authorization)\s*[=:]\s*[^\s,;"}]+',r'\1=[redacted]',text)
    return ' '.join(text.split())[:240]


def category(message,http_status):
    lower=message.lower()
    if http_status in (401,402,403):return 'access_denied'
    if http_status==429 or any(s in lower for s in ('rate limit','limit reach','daily limit','too many requests')):return 'rate_limited'
    if any(s in lower for s in ('invalid api','invalid key','premium','subscription','restricted endpoint','upgrade','not available under')):return 'access_denied'
    if http_status in (400,422) or any(s in lower for s in ('invalid symbol','unknown symbol','invalid parameter')):return 'invalid_request'
    if http_status==404:return 'not_found'
    if http_status and http_status>=500:return 'server_error'
    return 'provider_error'


def fmp_request(key,endpoint,params,*,opener=urlopen):
    url='https://financialmodelingprep.com/stable/'+endpoint+'?'+urlencode({**params,'apikey':key})
    diag={'endpoint':endpoint,'http_status':None,'status':'unavailable','message':''}
    try:
        with opener(Request(url,headers={'Accept':'application/json'}),timeout=30) as response:
            raw=response.read(4*1024*1024+1);diag['http_status']=getattr(response,'status',None) or 200
        if len(raw)>4*1024*1024:diag.update(status='oversized',message='Provider response exceeded 4 MiB');return None,diag
        try:data=json.loads(raw)
        except ValueError:diag.update(status='invalid_json',message='Provider returned non-JSON content');return None,diag
        if isinstance(data,dict):
            error=next((data[k] for k in ('Error Message','error','message','Error') if data.get(k)),None)
            diag['message']=diagnostic_message(error or 'Expected a JSON list',key);diag['status']=category(diag['message'],diag['http_status']) if error else 'invalid_schema'
            return None,diag
        if not isinstance(data,list):diag.update(status='invalid_schema',message='Expected a JSON list');return None,diag
        diag['status']='available';return data,diag
    except HTTPError as error:
        diag['http_status']=error.code
        message='HTTP '+str(error.code)
        try:
            raw=error.read(8192).decode('utf-8','replace')
            try:
                data=json.loads(raw)
                message=data if isinstance(data,str) else next((data[k] for k in ('Error Message','error','message','Error') if isinstance(data,dict) and data.get(k)), message)
            except ValueError:
                if raw.strip() and not raw.lstrip().startswith('<'):
                    message=raw
        except OSError:
            pass
        diag['message']=diagnostic_message(message,key);diag['status']=category(diag['message'],error.code)
    except (URLError,OSError,TimeoutError,ValueError):diag.update(status='network_error',message='Provider request could not be completed')
    return None,diag
