"""Retain only public HTTPS provider media links; no image downloading or scraping."""
import ipaddress
from urllib.parse import urlparse,parse_qsl,unquote


def image_url(value,*secrets):
    if not isinstance(value,str) or len(value)>2048:return None
    try:
        parsed=urlparse(value)
        if parsed.scheme!='https' or not parsed.hostname or parsed.username or parsed.password:return None
        host=parsed.hostname.lower()
        if host=='localhost' or host.endswith(('.local','.localhost')):return None
        try:
            if not ipaddress.ip_address(host).is_global:return None
        except ValueError:pass
        if any(key and key in unquote(value) for key in secrets):return None
        if any(k.lower() in ('apikey','api_key','token','authorization','auth') for k,v in parse_qsl(parsed.query)):return None
        return value
    except (ValueError,TypeError):return None


def summary(value,key):
    return ' '.join(value.replace(key,'[redacted]').split())[:300] if isinstance(value,str) and key else ' '.join(value.split())[:300] if isinstance(value,str) else ''
