"""Conservative single-security estimates using DEI point-in-time shares and raw prices."""
import json
import math
import re
from collections import Counter
from datetime import date,timedelta

SOURCE='SEC reported shares × dated close (estimate)'
UNSAFE_NAME=re.compile(r'\b(?:ADR|ADS|depositary|depository|ordinary|preferred|preference|warrants?|units?|rights?)\b|\bclass\s+[a-z0-9]+\b',re.I)


def select_shares(db,cik,price_date,*,max_age=90):
    cutoff=date.fromisoformat(price_date)-timedelta(days=1)
    rows=db.execute("SELECT end_date,value_json,filed_date,accession FROM financial_facts WHERE cik=? AND taxonomy='dei' AND tag='EntityCommonStockSharesOutstanding' AND unit='shares' AND start_date='' AND form IN ('10-K','10-K/A','10-Q','10-Q/A') AND filed_date<=? ORDER BY end_date DESC,filed_date DESC",(cik,cutoff.isoformat())).fetchall()
    eligible=[]
    for row in rows:
        try:
            end=date.fromisoformat(row['end_date']);filed=date.fromisoformat(row['filed_date']);value=json.loads(row['value_json'])
            if end>filed or end>date.fromisoformat(price_date):continue
            if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value) or not 0<value<=1e13 or not float(value).is_integer():continue
            if not re.fullmatch(r'\d{10}-\d{2}-\d{6}',row['accession']):continue
            eligible.append((end,filed,float(value),row['accession']))
        except (ValueError,TypeError):continue
    if not eligible:return None,'reported_shares_missing'
    latest=max(r[0] for r in eligible);records=[r for r in eligible if r[0]==latest]
    # Different values for the same share observation can indicate multiple classes
    # or retrospective restatement; do not pick the largest or sum them.
    conflicts=db.execute('SELECT 1 FROM share_fact_conflicts WHERE cik=? AND observation_date=? AND filed_date<=? LIMIT 1',(cik,latest.isoformat(),cutoff.isoformat())).fetchone()
    if conflicts or len({r[2] for r in records})!=1:return None,'conflicting_share_values'
    if (date.fromisoformat(price_date)-latest).days>max_age:return None,'stale_shares'
    record=max(records,key=lambda r:(r[1],r[3]))
    return {'shares':record[2],'shares_date':latest.isoformat(),'shares_filed':record[1].isoformat(),'accession':record[3]},None


def merge_caps(db,snapshot_id,fmp,quotes,split_data,as_of):
    asof=date.fromisoformat(as_of);prices={};rejections=Counter();fmp_count=0;estimated_count=0
    listings=db.execute("SELECT ticker,exchange,cik,security_name,classification FROM listing_observations WHERE snapshot_id=?",(snapshot_id,)).fetchall()
    tickers=Counter(r['ticker'] for r in listings);issuers=Counter(r['cik'] for r in listings if r['cik'])
    split_index={}
    split_valid=split_data.get('status')=='available'
    for item in split_data.get('splits',[]):
        try:
            stamp=date.fromisoformat(item['date']);ratio=item['ratio'];symbol=item['ticker']
            if isinstance(ratio,bool) or not isinstance(ratio,(int,float)) or not math.isfinite(ratio) or ratio<=0 or not isinstance(symbol,str):raise ValueError()
            split_index.setdefault(symbol,[]).append(item)
        except (ValueError,KeyError,TypeError):split_valid=False
    for row in listings:
        if row['classification']!='candidate_common':continue
        symbol,cik=row['ticker'],row['cik']
        item=fmp.get('prices',{}).get(symbol)
        if item and tickers[symbol]==1:
            try:
                cap=float(item['market_cap_usd']);stamp=date.fromisoformat(item['as_of'])
                if not isinstance(item['market_cap_usd'],bool) and math.isfinite(cap) and cap>0 and 0<=(asof-stamp).days<=30:
                    prices[symbol]={**item,'source':'FMP market capitalization','estimated':False};fmp_count+=1;continue
            except (KeyError,ValueError,TypeError):pass
        if not cik or tickers[symbol]!=1 or issuers[cik]!=1:rejections['ambiguous_security_or_issuer']+=1;continue
        if UNSAFE_NAME.search(row['security_name']) or not re.search(r'\bcommon (?:stock|shares)\b',row['security_name'],re.I):rejections['class_or_depositary_or_non_common']+=1;continue
        observations=db.execute("SELECT DISTINCT ticker FROM security_observations WHERE cik=? AND snapshot_id=(SELECT snapshot_id FROM security_observations WHERE cik=? AND (source LIKE 'https://www.sec.gov/Archives/edgar/daily-index/bulkdata/submissions.zip#%' OR source LIKE 'https://data.sec.gov/submissions/CIK%') ORDER BY observed_at DESC LIMIT 1)",(cik,cik)).fetchall()
        if len(observations)!=1 or observations[0][0]!=symbol:rejections['submission_security_mapping_unverified']+=1;continue
        quote=quotes.get(symbol)
        try:
            price_date=date.fromisoformat(quote['as_of']);close=quote['close']
            if (isinstance(close,bool) or not isinstance(close,(int,float)) or not math.isfinite(close) or close<=0 or quote.get('currency')!='USD' or quote.get('adjustment_policy')!='unadjusted' or not 1<=(asof-price_date).days<=7):raise ValueError()
        except (KeyError,ValueError,TypeError):rejections['usable_daily_price_missing']+=1;continue
        share,error=select_shares(db,cik,price_date.isoformat())
        if error:rejections[error]+=1;continue
        try:
            if not split_valid or date.fromisoformat(split_data['from'])>date.fromisoformat(share['shares_date']) or date.fromisoformat(split_data['through'])<price_date:raise ValueError()
        except (ValueError,KeyError,TypeError):rejections['complete_split_coverage_missing']+=1;continue
        relevant=[s for s in split_index.get(symbol,[]) if share['shares_date']<=s['date']<=price_date.isoformat()]
        if any(s['date']==share['shares_date'] for s in relevant):rejections['same_day_split_timing_ambiguous']+=1;continue
        if any(s['date']<=share['shares_filed'] for s in relevant):rejections['split_before_filing_restatement_ambiguous']+=1;continue
        # Duplicate action dates cannot be reconciled safely.
        if len({s['date'] for s in relevant})!=len(relevant):rejections['conflicting_split_records']+=1;continue
        ratio=math.prod(s['ratio'] for s in relevant)
        if not math.isfinite(ratio) or ratio<=0:rejections['invalid_split_adjustment']+=1;continue
        cap=share['shares']*ratio*close
        if not math.isfinite(cap) or not 0<cap<1e16:rejections['invalid_estimate']+=1;continue
        accession=share['accession']
        prices[symbol]={'market_cap_usd':cap,'as_of':price_date.isoformat(),'source':SOURCE,'estimated':True,**share,
                        'split_adjustment':ratio,'split_source':'Massive stock-split references','price_source':quote.get('source','Massive EOD'),
                        'price_date':price_date.isoformat(),'filing_url':f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-','')}/{accession}-index.html"}
        estimated_count+=1
    return {'prices':prices,'fmp_available':fmp_count,'sec_estimated':estimated_count,'rejections':dict(rejections),'split_status':split_data.get('status','unconfigured')}
