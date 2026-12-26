"""End-to-end UI regression using clearly labeled fictional data and a local server."""
import sys,json,copy,os,shutil,tempfile,argparse
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from contextlib import contextmanager
from pathlib import Path
from datetime import datetime, timedelta, timezone
REPO=Path(__file__).resolve().parents[1]
os.chdir(REPO)
sys.path.insert(0,str(REPO))
sys.path.insert(0,str(REPO/'tests'))
parser=argparse.ArgumentParser()
parser.add_argument('--screenshots',type=Path)
parser.add_argument('--export-preview',type=Path)
args=parser.parse_args()
if args.screenshots:args.screenshots.mkdir(parents=True,exist_ok=True)
def screenshot(page,name):
 if args.screenshots:
  page.evaluate('window.scrollTo(0,0)')
  page.screenshot(path=str(args.screenshots/name),full_page=True)
def click_route(page,route):
 link=page.locator(f'a[data-route={route}]').first
 if not link.is_visible():page.locator(f'details.side-drawer:has(a[data-route={route}]) > summary').click()
 link.click()
@contextmanager
def local_server(root):
 class Handler(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)))
 Thread(target=server.serve_forever,daemon=True).start()
 try:yield 'http://127.0.0.1:'+str(server.server_port)
 finally:server.shutdown();server.server_close()
from test_research import ResearchTests
from research.report import build_report
from playwright.sync_api import sync_playwright, expect
temporary=tempfile.TemporaryDirectory()
root=Path(temporary.name)
case=ResearchTests();case.setUp()
try:build_report(case.db,root/'index.html','2026-11-15')
finally:case.tearDown()
html=(root/'index.html').read_text();old=html.split('const report=',1)[1].split(';\nconst $',1)[0];data=json.loads(old)
base=data['rows'][0];base_history=json.loads((root/base['history_path']).read_text())['history']
names=[('ASTER','Aster Technologies'),('BRAVO','Bravo Industrial Group'),('CLAR','Clarity Software'),('DUNE','Dune Consumer Holdings'),('ELM','Elm Healthcare'),('FARO','Faro Energy'),('GROVE','Grove Manufacturing'),('HAVEN','Haven Services')]
rows=[]
config=json.loads(Path('config/screens.json').read_text())
for i in range(36):
 r=copy.deepcopy(base);ticker,name=names[i%len(names)];r['ticker']=ticker+(str(i//8) if i>=8 else '');r['name']=name+' Common Stock';r['cik']=str(9000000000+i);r['sic']=['7372','3571','2834','2000'][i%4];r['exchange']='NASDAQ' if i%2==0 else 'NYSE';factor=3700000*(i+1)
 r['metrics']={k:v*factor for k,v in r['metrics'].items()};r['market_price']={'close':round(37.21+i*3.72,2),'as_of':'2026-11-13','source':'Synthetic UI fixture','currency':'USD','adjustment_policy':'unadjusted'} if i%5 else None
 r['selection']={'fresh':True,'values':{'roic':.15,'revenue_cagr_3y':.08,'revenue_cagr_5y':.06,'fcf':r['metrics'].get('free_cash_flow'),'operating_margin':.2,'pe':15+i,'ev_ebitda':9+i/10,'ev_sales':2+i/10},'notes':{}}
 r['fmp_research']={endpoint:{'status':'available','retrieved_at_utc':'2026-11-15T15:00:00Z','rows':[{'symbol':r['ticker'],'date':r['period_end'],'currency':'USD','values':values}]} for endpoint,values in {'income-statement':{'revenue':r['metrics']['revenue'],'weightedAverageShsOutDil':10000000},'balance-sheet-statement':{'totalAssets':100000000},'cash-flow-statement':{'freeCashFlow':10000000},'shares-float':{'outstandingShares':11000000},'analyst-estimates':{'epsAvg':2,'revenueAvg':110000000}}.items()}
 r['fmp_research']['earning-call-transcript-dates']={'status':'available','rows':[{'symbol':r['ticker'],'date':'2025-11-01','values':{'year':2025,'quarter':4}}]}
 r['market_cap_usd']=r['market_price']['close']*10000000 if r['market_price'] else None
 r['market_cap_date']='2026-11-13' if r['market_price'] else None
 r['market_cap_provenance']={'estimated':True,'source':'SEC reported shares × dated close (estimate)','shares':10000000,'shares_date':'2026-10-20','shares_filed':'2026-11-01','price_date':'2026-11-13','split_adjustment':1,'split_source':'Synthetic split fixture','filing_url':'https://www.sec.gov/Archives/edgar/data/9000000001/900000000126000001/9000000001-26-000001-index.html'} if r['market_price'] else None
 r['category']='operating'
 accession=r['cik']+'-26-000001'
 r['quarterly_filing']={'status':'available','form':'10-Q','filed':'2026-11-01','period_end':'2026-09-30',
  'accession':accession,'source_url':f"https://www.sec.gov/Archives/edgar/data/{r['cik']}/{accession.replace('-', '')}/{accession}-index.html",
  'facts':[{'key':'diluted_weighted_average_shares','basis':'three_months','value':11000000,'unit':'shares',
            'start':'2026-07-01','end':'2026-09-30','tag':'WeightedAverageNumberOfDilutedSharesOutstanding',
            'filed':'2026-11-01','accession':accession}]}
 r['model']['defaults']['net_debt']=30000000;r['model']['defaults']['shares']=0
 for j,name in enumerate(config['strategies']):r['screens'][name]={'score':round(94.5-i*1.8-j*.4,1) if i%7!=0 else None,'reason':'screened' if i%7!=0 else 'insufficient_factor_coverage','signals':{},'rank':i+1,'peer_cohort':'SIC 73','components':{},'run_id':'demonstration-only'}
 history=copy.deepcopy(base_history)
 for h in history:h['values']={k:v*factor for k,v in h['values'].items()}
 r['history_path']=f'index-financials/{r["cik"]}.json';(root/r['history_path']).write_text(json.dumps({'as_of':data['as_of'],'snapshot_id':data['snapshot_id'],'cik':r['cik'],'history':history}));rows.append(r)
data['extended_research']={'status':'available','symbols':['BRAVO'],'calendar':{'status':'available','rows':[{'symbol':'BRAVO','date':'2026-11-14','values':{'epsEstimated':2,'epsActual':None,'revenueEstimated':100000000,'revenueActual':None}}]}}
data['price_refresh']={'status':'cached','provider_status':'access_denied','price_date':'2026-11-13','message':'Provider refresh denied; prior data retained.'}
data['benchmark_prices']={'SPY':{'close':501.23,'as_of':'2026-11-13','source':'Synthetic fixture'}}
rows[1]['published_price_history']={'symbol':'BRAVO','source':'Synthetic history fixture','adjustment':'split','adjustment_note':'Provider adjustment unverified','verified':False,'points':[{'date':'2026-11-12','value':45},{'date':'2026-11-13','value':46}]}
rows[1]['event_evidence']=[{'form':'8-K','filing_date':'2026-11-15','accession':'9000000001-26-000002','primary_document':'not-yet-eligible.htm'},{'form':'8-K','filing_date':'2026-11-14','accession':'9000000001-26-000001','primary_document':'bravo-8k.htm'}]
data['rows']=rows;data['score_method']={k:'percentile' for k in config['strategies']};data['screen_configs']=config['strategies'];data['run_ids']={k:'demonstration-only' for k in config['strategies']};data['strategy_catalog']={k:('Illustrative '+k.replace('_',' ')+' research lens') for k in config['strategies']}
html=html.replace('const report='+old,'const report='+json.dumps(data).replace('<','\\u003c')).replace('EQUITY RESEARCH</div>','INTERFACE PREVIEW · FICTIONAL DATA</div>').replace('RESEARCH DESK <time','FICTIONAL UI PREVIEW <time')
(root/'index.html').write_text(html)
gleif_file=root/'gleif-candidates.json'
gleif_file.write_text(json.dumps({'source':'GLEIF','query':'Aster Technologies','retrieved_at':'2026-11-28T12:00:00+00:00','candidates':[{'candidate_id':'a'*64,'lei':'5493001KJTIIGC8Y1R12','legal_name':'Aster Technologies, Inc.','jurisdiction':'US-DE','entity_status':'ACTIVE','registration_status':'ISSUED','query':'Aster Technologies','retrieved_at':'2026-11-28T12:00:00+00:00'}]}))
relationship_file=root/'relationship-candidates.json'
relationship_file.write_text(json.dumps({'format':'yelsky-disclosed-relationships-v1','candidates':[{'candidate_id':'synthetic-supply-link','source':{'kind':'issuer','cik':data['rows'][0]['cik'],'name':data['rows'][0]['name']},'target':{'kind':'legal_entity','legal_name':'Synthetic Components LLC','jurisdiction':'US-DE'},'kind':'supplies','evidence_url':'https://example.org/synthetic-agreement','evidence_label':'Synthetic agreement fixture','observed_at':'2026-11-28T12:00:00Z','reviewer':'','note':''}]}))
if args.export_preview:
 from graphite_preview import export_preview
 export_preview(root, args.export_preview, html, data)
with local_server(root) as base_url, sync_playwright() as p:
 executable=shutil.which('chromium') or shutil.which('google-chrome')
 options={'headless':True,'args':['--no-sandbox']}
 if executable:options['executable_path']=executable
 b=p.chromium.launch(**options)
 from browser_power_continuity import check_residential_power
 check_residential_power(b,local_server)
 from browser_sensor_notice import check_dated_notice
 check_dated_notice(b,local_server)
 calendar_page=b.new_page(viewport={'width':1280,'height':900})
 calendar_page.goto(base_url+'/index.html#calendar')
 calendar_page.wait_for_function("window.yelskyReportReady===true || document.getElementById('report-load-status').textContent.includes('Unable to load')")
 assert calendar_page.evaluate('window.yelskyReportReady===true'), calendar_page.locator('#report-load-status').inner_text()
 assert calendar_page.locator('#calendar-events .calendar-day').count()>=28
 calendar_page.close()
 # Run the economy workbench in a separate browser context so focus, scroll,
 # form history and local state cannot influence the legacy research workflow.
 economy_context=b.new_context(viewport={'width':1512,'height':1200})
 economy_page=economy_context.new_page();economy_errors=[]
 economy_page.on('pageerror',lambda e:economy_errors.append(str(e)))
 economy_page.goto(base_url+'/index.html')
 economy_page.wait_for_function('window.yelskyReportReady===true')
 # Private global economy comparison: fictional WDI-shaped response.
 economy_page.locator('#global-economy details:has(#economy-import) > summary').click()
 assert economy_page.locator('#economy-import').is_disabled()
 economy_page.locator('#economy-rights').check()
 def economy_row(code,name,period,value):
  return {'countryiso3code':code,'country':{'value':name},'indicator':{'id':'NY.GDP.MKTP.KD.ZG'},'date':period,'value':value}
 economy_meta={'sourceid':'2','lastupdated':'2026-11-01','page':1,'pages':1,'total':5}
 economy_rows=[economy_row('USA','United States (fictional fixture)','2024',2.1),
               economy_row('CAN','Canada (fictional fixture)','2024',-1.5),
               economy_row('GBR','United Kingdom (fictional fixture)','2024',None),
               economy_row('USA','United States (fictional fixture)','2023',8.4),
               economy_row('WLD','World aggregate','2024',99)]
 economy_file=root/'synthetic-economy.json'
 economy_file.write_text(json.dumps([economy_meta,economy_rows]))
 economy_page.locator('#economy-import').set_input_files(str(economy_file))
 economy_page.wait_for_function("document.querySelector('#economy-status').textContent.includes('Imported 4')")
 assert economy_page.locator('#economy-results tbody tr').count()==3
 assert 'United States' in economy_page.locator('#economy-results tbody tr').first.inner_text()
 assert 'Not reported' in economy_page.locator('#economy-results tbody tr').last.inner_text()
 assert '2 reported values / 3 imported economies' in economy_page.locator('#economy-coverage').inner_text()
 economy_page.locator('#economy-sort').select_option('asc')
 assert 'Canada' in economy_page.locator('#economy-results tbody tr').first.inner_text()
 economy_page.locator('#economy-year').select_option('2023')
 assert economy_page.locator('#economy-results tbody tr').count()==1
 economy_page.locator('#economy-year').select_option('2024')
 economy_page.locator('#economy-search').fill('CAN')
 assert economy_page.locator('#economy-results tbody tr').count()==1
 economy_page.locator('#economy-search').fill('')
 # Research profile, year alignment, missing-data semantics and historical trend.
 economy_page.locator('#economy-country-a').select_option('USA')
 economy_page.locator('#economy-country-b').select_option('CAN')
 economy_page.locator('#economy-profile-year').select_option('2024')
 profile_growth=economy_page.locator('#economy-profile-table tbody tr').filter(has_text='Real GDP growth')
 assert '2.1' in profile_growth.inner_text() and '-1.5' in profile_growth.inner_text()
 assert economy_page.locator('#economy-trend svg circle[data-country=USA]').count()==2
 assert economy_page.locator('#economy-trend svg circle[data-country=CAN]').count()==1
 economy_page.locator('#economy-profile-year').select_option('2023')
 assert '8.4' in profile_growth.inner_text() and 'Not imported' in profile_growth.inner_text()
 economy_page.locator('#economy-profile-year').select_option('2024')
 economy_page.locator('#economy-country-b').select_option('GBR')
 assert 'Not reported' in profile_growth.inner_text()
 assert economy_page.locator('#economy-trend svg circle[data-country=GBR]').count()==0
 # Threshold screen never replaces missing values with zero.
 economy_page.locator('#economy-screen-series-0').select_option('NY.GDP.MKTP.KD.ZG')
 economy_page.locator('#economy-screen-value-0').fill('0')
 economy_page.locator('#economy-screen-run').click()
 assert '1 matches / 3 imported economies' in economy_page.locator('#economy-screen-status').inner_text()
 assert '1 missing required observations' in economy_page.locator('#economy-screen-status').inner_text()
 assert 'United States' in economy_page.locator('#economy-screen-results tbody tr').inner_text()
 economy_page.locator('#economy-screen-series-1').select_option('NY.GDP.MKTP.KD.ZG')
 economy_page.locator('#economy-screen-direction-1').select_option('max')
 economy_page.locator('#economy-screen-value-1').fill('1')
 economy_page.locator('#economy-screen-run').click()
 assert '0 matches' in economy_page.locator('#economy-screen-status').inner_text()
 assert economy_page.locator('#economy-screen-results tbody tr').count()==0
 economy_page.locator('#economy-year').select_option('2023')
 assert 'Year changed' in economy_page.locator('#economy-screen-status').inner_text()
 economy_page.locator('#economy-year').select_option('2024')
 conflict_file=root/'conflicting-economy.json'
 conflict_file.write_text(json.dumps([dict(economy_meta,total=2),[economy_rows[0],dict(economy_rows[0],value=5)]]))
 economy_page.locator('#economy-import').set_input_files(str(conflict_file))
 economy_page.wait_for_function("document.querySelector('#economy-status').textContent.includes('Conflicting duplicate')")
 assert economy_page.locator('#economy-results tbody tr').count()==3
 # Exercise narrow viewports with actual imported tables, chart and screen results,
 # not merely the empty Desk layout. Keep the legacy no-overflow checks as well.
 economy_page.locator('#economy-screen-series-1').select_option('')
 economy_page.locator('#economy-screen-value-1').fill('')
 economy_page.locator('#economy-screen-run').click()
 assert economy_page.locator('#economy-screen-results tbody tr').count()==1
 economy_page.locator('#economy-trend details summary').click()
 for economy_width in (390,320):
  economy_page.set_viewport_size({'width':economy_width,'height':844})
  assert not economy_page.evaluate('document.documentElement.scrollWidth>innerWidth'), ('populated global economy',economy_width)
  assert economy_page.locator('#economy-screen-run').is_enabled()
  for economy_control in ('#economy-screen-direction-0','#economy-screen-direction-1','#economy-screen-run'):
   assert economy_page.locator(economy_control).evaluate('(e)=>e.getBoundingClientRect().right<=innerWidth'), (economy_control,economy_width)
 economy_page.locator('#economy-clear').click()
 assert economy_page.locator('#economy-results tbody tr').count()==0
 assert economy_page.locator('#economy-import').is_disabled()
 assert economy_page.locator('#economy-profile-table tbody tr').count()==0
 assert economy_page.locator('#economy-trend svg').count()==0
 assert economy_page.locator('#economy-screen-results tbody tr').count()==0
 assert economy_page.locator('#economy-screen-run').is_disabled()
 assert not economy_errors,economy_errors
 economy_context.close()
 page=b.new_page(viewport={'width':1512,'height':1200});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(base_url+'/index.html')
 page.wait_for_function('window.yelskyReportReady===true')
 assert page.locator('#view-desk').is_visible()
 click_route(page,'identity')
 page.locator('#identity-import').set_input_files(str(gleif_file))
 # File.text() resolves asynchronously; wait for the imported candidate option.
 expect(page.locator('#identity-candidate option[value="'+('a'*64)+'"]')).to_have_count(1,timeout=10000)
 page.locator('#identity-candidate').select_option('a'*64)
 row=data['rows'][0]
 page.locator('#identity-issuer').select_option(row['cik']+':'+row['exchange']+':'+row['ticker'])
 assert 'Aster Technologies, Inc.' in page.locator('#identity-evidence').inner_text()
 assert 'Open 10-Q filed 2026-11-01' in page.locator('#identity-evidence').inner_text()
 assert page.get_by_role('button',name='Confirm identity link',exact=True).is_disabled()
 page.locator('#identity-reviewer').fill('Synthetic reviewer')
 page.locator('#identity-note').fill('Compared filing identity and official registration evidence for this entity.')
 page.locator('#identity-attest').check()
 assert page.get_by_role('button',name='Confirm identity link',exact=True).is_enabled()
 page.get_by_role('button',name='Confirm identity link',exact=True).click()
 assert 'export the ledger' in page.locator('#identity-status').inner_text().lower()
 assert page.locator('#identity-export').is_enabled()
 click_route(page,'exposure')
 page.locator('#exposure-import').set_input_files(str(relationship_file))
 # set_input_files dispatches change but does not await the async import handler.
 # Keep the original safety assertion, and verify that no edge can be exported.
 expect(page.locator('#exposure-status')).to_have_text('Loaded 1 cited relationship candidates. 0 confirmed for local graph review. Date and relationship filters apply.',timeout=10000)
 expect(page.locator('#exposure-edges .exposure-edge')).to_have_count(0)
 expect(page.locator('#exposure-export')).to_be_disabled()
 expect(page.locator('#exposure-confirm')).to_be_disabled()
 page.locator('#exposure-reviewer').fill('Synthetic reviewer')
 page.locator('#exposure-note').fill('The synthetic agreement fixture names both parties and states the supply relationship.')
 page.locator('#exposure-attest').check()
 assert page.locator('#exposure-confirm').is_enabled()
 page.locator('#exposure-confirm').click()
 assert 'confirmed locally' in page.locator('#exposure-status').inner_text()
 assert page.locator('#exposure-edges .exposure-edge').count()==1
 assert page.locator('#exposure-edges a').inner_text()=='Synthetic agreement fixture'
 with page.expect_download() as relationship_download:page.locator('#exposure-export').click()
 exported_relationship=json.loads(relationship_download.value.path().read_text())
 assert len(exported_relationship['decisions'])==1 and exported_relationship['decisions'][0]['decision']=='confirmed'
 # Reusing an ID with changed evidence must not inherit a confirmation.
 changed_relationship=json.loads(relationship_file.read_text())
 changed_relationship['candidates'][0].update(evidence_url='https://example.org/changed-agreement',
     decision='confirmed',reviewer='Untrusted candidate field',note='Not a reviewed ledger',
     reviewed_at='2026-11-28T12:00:00Z')
 changed_file=root/'changed-relationship.json'
 changed_file.write_text(json.dumps(changed_relationship))
 page.locator('#exposure-import').set_input_files(str(changed_file))
 page.wait_for_function("document.querySelector('#exposure-candidate option:checked')?.textContent.includes('pending')")
 assert page.locator('#exposure-edges .exposure-edge').count()==0
 assert page.locator('#exposure-export').is_disabled()
 assert page.locator('#exposure-reviewer').input_value()==''
 page.locator('#exposure-import').set_input_files(str(relationship_file))
 page.wait_for_function("document.querySelector('#exposure-candidate option:checked')?.textContent.includes('confirmed')")
 assert page.locator('#exposure-export').is_enabled()
 # Rejection must survive reload and remain excluded from graph/export.
 page.locator('#exposure-attest').check()
 page.locator('#exposure-reject').click()
 assert page.locator('#exposure-edges .exposure-edge').count()==0
 page.reload()
 page.wait_for_function('window.yelskyReportReady===true')
 click_route(page,'exposure')
 page.locator('#exposure-import').set_input_files(str(relationship_file))
 page.wait_for_function("document.querySelector('#exposure-candidate option:checked')?.textContent.includes('rejected')")
 assert page.locator('#exposure-edges .exposure-edge').count()==0
 assert page.locator('#exposure-export').is_disabled()
 # An older confirmed ledger must not undo the locally saved rejection.
 old_ledger=root/'old-relationship-ledger.json'
 old_ledger.write_text(json.dumps(exported_relationship))
 page.locator('#exposure-import').set_input_files(str(old_ledger))
 # Wait for this import itself to complete; the previous selection was already rejected.
 expect(page.locator('#exposure-import')).to_have_value('',timeout=10000)
 expect(page.locator('#exposure-status')).to_have_text('Loaded 1 cited relationship candidates. 0 confirmed for local graph review. Date and relationship filters apply.')
 page.wait_for_function("document.querySelector('#exposure-candidate option:checked')?.textContent.includes('rejected')")
 assert page.locator('#exposure-edges .exposure-edge').count()==0
 assert page.locator('#exposure-export').is_disabled()
 click_route(page,'desk')
 page.set_viewport_size({'width':1512,'height':520})
 sidebar=page.locator('.sidebar')
 assert sidebar.evaluate('(el)=>el.scrollHeight>el.clientHeight')
 sidebar.evaluate('(el)=>el.scrollTop=el.scrollHeight')
 assert sidebar.evaluate('(el)=>el.scrollTop>0')
 page.set_viewport_size({'width':1512,'height':1200})
 assert page.locator('#rows tr').count()==0
 assert '$501.23' in page.locator('#desk-benchmarks').inner_text()
 assert page.locator('html').get_attribute('data-theme')=='dark'
 assert page.locator('body').evaluate('el=>getComputedStyle(el).getPropertyValue("--bg").trim()')=='#080809'
 page.locator('#theme-toggle').click();assert page.locator('html').get_attribute('data-theme')=='light'
 screenshot(page,'Dashboard-Desk-Overview.png')
 page.get_by_role('link',name='Scan builder',exact=False).first.click()
 assert page.locator('#scan-start').is_visible() and not page.locator('#scan-results').is_visible()
 page.locator('#scan-limit').fill('7')
 page.locator('#scan-form details').filter(has=page.get_by_text('Institutional selection indicators',exact=True)).locator('summary').click()
 page.locator('[data-indicator=roic]').fill('10')
 page.get_by_role('button',name='Run scan',exact=True).click()
 # Wait for the expected scan result, not an arbitrary sleep. Preserve exact count.
 try:
  expect(page.locator('#rows tr')).to_have_count(7,timeout=5000)
 except AssertionError as error:
  diagnostics={'status':page.locator('#scan-status').inner_text(),
               'metadata':page.locator('#scan-metadata').text_content(),
               'rows':page.locator('#rows tr').count(),
               'limit':page.locator('#scan-limit').input_value(),
               'strategy':page.locator('#scan-strategy').input_value(),
               'roic':page.locator('[data-indicator=roic]').input_value(),
               'invalid_fields':page.locator('#scan-form :invalid').evaluate_all(
                   '(elements)=>elements.map(e=>({id:e.id,message:e.validationMessage}))'),
               'page_errors':errors}
  raise AssertionError(f'Initial scan did not return exactly seven rows: {diagnostics}') from error
 with page.expect_download() as download_info:page.locator('#export-scan').click()
 exported=download_info.value.path().read_text(encoding='utf-8-sig');import csv,io
 scan_export=list(csv.DictReader(io.StringIO(exported)))
 assert len(scan_export)==7 and len(scan_export[0])==29
 for record in scan_export:
  source=next(r for r in rows if r['cik']==record['CIK'])
  assert (record['Ticker'],record['Exchange'])==(source['ticker'],source['exchange'])
  assert record["Research mode"]=="saved_rankings"
  assert record["Market cap date"]==(source["market_cap_date"] or "")
  assert record["Market cap status"]==("estimated" if source["market_cap_usd"] else "missing")
  for lens in ("quality","growth","value"):
   saved=source["screens"][lens]
   assert float(record["Saved "+lens+" score"])==saved["score"]
   assert int(record["Saved "+lens+" rank"])==saved["rank"]
 assert 'Scan criteria JSON' in exported
 assert page.locator('#selection-funnel .health-card').count()==6
 assert page.locator('#selection-funnel .health-card').nth(2).locator('strong').inner_text()=='30'
 assert '36 candidates evaluated' in page.locator('#scan-metadata').inner_text()
 page.locator('#scan-name').fill('Focused quality')
 page.get_by_role('button',name='Save criteria',exact=True).click()
 page.locator('#rows .row-star').first.click();assert page.locator('#watchlist-count').inner_text()=='1'
 screenshot(page,'Dashboard-Scan-Results.png')
 page.reload();page.wait_for_function('window.yelskyReportReady===true');assert page.locator('#watchlist-count').inner_text()=='1'
 assert page.locator('#rows tr').count()==0
 page.locator('#scan-presets').select_option('0');assert page.locator('#scan-limit').input_value()=='7'
 assert page.locator('#rows tr').count()==0
 page.get_by_role('button',name='Run scan',exact=True).click();assert page.locator('#rows tr').count()==7
 page.locator('#scan-score').fill('80');assert page.locator('#rows tr').count()==0
 page.get_by_role('button',name='Run scan',exact=True).click()
 page.get_by_role('link',name='Watchlist',exact=False).first.click();assert page.locator('#rows tr').count()==1
 assert page.locator('#scan-summary').is_hidden() and page.locator('#screen-title').inner_text()=='Saved companies'
 assert page.locator('#universe-heading').inner_text()=='Your watchlist.'
 ring=page.locator('#rows .ring')
 assert ring.get_attribute('aria-label')=='Quality score '+ring.inner_text()+' out of 100'
 assert page.locator('#rows .company-price-plot svg').count()==1
 page.locator('#rows button:not(.row-star)').first.click()
 assert 'Synthetic history fixture' in page.locator('#drawer-content .company-price-plot').inner_text()
 page.get_by_text('Import or replace price history',exact=True).click()
 page.get_by_label('Price source',exact=True).fill('Licensed synthetic fixture')
 page.get_by_label('Adjustment policy',exact=True).select_option('split')
 page.get_by_label('Daily USD CSV',exact=True).set_input_files({'name':'closes.csv','mimeType':'text/csv','buffer':b'date,value\n2026-11-12,40\n2026-11-13,41'})
 page.get_by_label('I have permission to display these prices').check()
 page.get_by_role('button',name='Save price history',exact=True).click()
 page.get_by_text('Price history saved in this browser.',exact=True).wait_for()
 chart=page.locator('#drawer-content .company-price-plot')
 chart.get_by_role('img').wait_for()
 assert 'Split-adjusted close' in chart.inner_text()
 slider=chart.get_by_role('slider');slider.focus();slider.press('Home')
 assert slider.get_attribute('aria-valuetext')=='2026-11-12 · $40.00'
 page.keyboard.press('Escape')
 assert page.locator('#rows .company-price-plot svg').count()==1
 page.reload();page.wait_for_function('window.yelskyReportReady===true')
 assert page.locator('#rows .company-price-plot svg').count()==1
 page.get_by_role('link',name='Desk overview',exact=False).first.click()
 assert page.locator('#desk-watchlist .company-price-plot svg').count()==1
 page.get_by_role('link',name='Scan builder',exact=False).first.click()
 page.get_by_role('button',name='Run scan',exact=True).click()
 page.locator('#density-toggle').click();assert page.locator('html').get_attribute('data-density')=='compact'
 page.locator('#search').fill('ZZZ-NO-MATCH');assert page.locator('#empty').is_visible()
 page.locator('#reset-filters').click()
 page.keyboard.press('/');assert page.locator('#global-search').evaluate('(el)=>el===document.activeElement')
 page.locator('#global-search').fill('BRAVO');assert page.locator('#global-suggestions button').count()>0
 page.locator('#global-search').press('Enter');assert page.locator('#overlay').get_attribute('aria-hidden')=='false'
 assert 'BRAVO' in page.locator('#drawer-content').inner_text()
 page.locator('#close').click()
 page.locator('#scan-query').fill('BRAVO')
 page.locator('#scan-score').fill('0');page.get_by_role('button',name='Run scan',exact=True).click();assert page.locator('#rows tr').count()>0
 page.locator('#rows button:not(.row-star)').first.click();assert page.locator('#overlay').get_attribute('aria-hidden')=='false'
 assert 'ESTIMATED' in page.locator('#drawer-content').inner_text()
 assert '2026-10-20' in page.locator('#drawer-content').inner_text()
 page.get_by_role('textbox',name='Research notes for',exact=False).fill('Verify cash flow in original filing.')
 page.get_by_text('Selection indicators & analyst review',exact=True).click()
 page.get_by_role('textbox',name='Research thesis / risks',exact=True).fill('Illustrative thesis with downside and capital-allocation risks.')
 page.get_by_role('textbox',name='Evidence / source references',exact=True).fill('Synthetic UI fixture; not a real investment assessment.')
 page.get_by_label('Competitive advantage assessment',exact=True).select_option('supported')
 page.get_by_label('Research completed',exact=True).check()
 page.get_by_label('Research designation',exact=True).select_option('candidate')
 page.get_by_role('button',name='Save analyst review',exact=True).click()
 assert page.locator('#selection-funnel .health-card').nth(5).locator('strong').inner_text()=='1'
 page.keyboard.press('Escape');assert page.locator('#overlay').get_attribute('aria-hidden')=='true'
 page.locator('#rows button:not(.row-star)').first.click();assert page.get_by_role('textbox',name='Research notes for',exact=False).input_value()=='Verify cash flow in original filing.'
 page.keyboard.press('Escape')
 click_route(page,'news');expect(page.locator('#news-status')).to_contain_text('No licensed headline feed is attached to this snapshot.')
 page.locator('.event-drawer').filter(has=page.get_by_text('Earnings calendar',exact=False)).first.locator('summary').click()
 assert 'BRAVO' in page.locator('#earnings-calendar').inner_text()
 screenshot(page,'Dashboard-News-Empty.png')
 # Render a separate, explicitly fictional publisher fixture and test link/filter behavior.
 news_data=copy.deepcopy(data);news_data['news']={'status':'available','retrieved_at_utc':'2026-11-15T15:00:00Z','items':[{'title':'Fictional issuer reports results','publisher':'Synthetic publisher','provider':'Finnhub market news','url':'https://example.org/fixture-article','published_at_utc':'2026-11-15T14:00:00Z','tickers':['BRAVO']},{'title':'Unsafe fixture link','publisher':'Synthetic publisher','url':'javascript:alert(1)','published_at_utc':'2026-11-15T14:00:00Z','tickers':[]}]}
 (root/'news.html').write_text(html.replace('const report='+json.dumps(data).replace('<','\\u003c'),'const report='+json.dumps(news_data).replace('<','\\u003c')))
 page.clock.set_fixed_time(datetime(2026,11,15,15,30,tzinfo=timezone.utc))
 page.goto(base_url+'/news.html#news');page.wait_for_function('window.yelskyReportReady===true')
 assert page.locator('#news-items a').count()==1
 assert 'Unsafe fixture link' not in page.locator('#news-items').inner_text()
 assert 'Finnhub market news' in page.locator('#news-items').inner_text()
 assert page.locator('#news-items a').get_attribute('rel')=='noopener noreferrer'
 page.locator('#news-query').fill('NO-MATCH');assert page.locator('#news-items a').count()==0
 page.locator('#news-query').fill('BRAVO');assert page.locator('#news-items a').count()==1

 # After the three-hour window, refreshing the filters must discard that same article.
 page.clock.set_fixed_time(datetime(2026,11,15,18,1,tzinfo=timezone.utc))
 page.locator('#news-query').fill('')
 expect(page.locator('#news-status')).to_contain_text('Stale news snapshot withheld.')
 expect(page.locator('#news-items a')).to_have_count(0)
 page.clock.set_fixed_time(datetime(2026,11,15,15,30,tzinfo=timezone.utc))
 click_route(page,'models')
 page.get_by_role('searchbox',name='Find company for financial model').fill('BRAVO');page.get_by_role('button',name='Open model',exact=True).click()
 page.locator('.financial-trend svg').wait_for(state='visible')
 assert page.locator('.financial-trend svg').count()==1
 page.locator('.trend-controls').get_by_role('button',name='Free cash flow',exact=True).click();assert 'Free cash flow' in page.locator('.financial-trend svg').get_attribute('aria-label')
 screenshot(page,'Dashboard-Redesign-Overview.png')
 page.get_by_role('tab',name='10-Q & assumptions',exact=True).click()
 assert page.get_by_text('Diluted weighted-average shares (EPS basis)',exact=True).is_visible()
 page.get_by_role('tab',name='10-Q & assumptions',exact=True).press('ArrowLeft')
 assert page.get_by_role('tab',name='Historical statements').get_attribute('aria-selected')=='true'
 assert page.locator('#financial-model-panel table').count()==3
 screenshot(page,'Dashboard-Redesign-Models.png')
 page.get_by_role('tab',name='Three-statement model',exact=True).click()
 opening={'revenue':1000,'cash':100,'working assets':200,'ppe':300,'other assets':100,'payables':100,'debt':200,'other liabilities':50,'equity':350}
 for label,value in opening.items():page.get_by_label('Opening '+label+' ($m)',exact=True).fill(str(value))
 page.get_by_role('button',name='Calculate linked statements',exact=True).click()
 assert page.locator('#financial-model-panel table').count()==3
 assert 'Maximum balance-sheet check: 0.0000 USD' in page.locator('#valuation-studio').inner_text()
 screenshot(page,'Linked-Three-Statement-Forecast.png')
 with page.expect_download() as book:page.get_by_role('button',name='Download formatted Excel (.xlsx)',exact=True).click()
 from openpyxl import load_workbook
 workbook=load_workbook(io.BytesIO(book.value.path().read_bytes()));assert len(workbook.sheetnames)==5
 page.get_by_role('tab',name='Overview',exact=True).click()
 page.get_by_role('tab',name='Three-statement model',exact=True).click()
 assert page.get_by_label('Opening revenue ($m)',exact=True).input_value()=='1000'
 assert page.locator('#financial-model-panel table').count()==3
 page.get_by_role('button',name='Save model draft',exact=True).click()
 page.get_by_label('Opening revenue ($m)',exact=True).fill('999')
 page.get_by_role('button',name='Load saved model draft',exact=True).click()
 assert page.get_by_label('Opening revenue ($m)',exact=True).input_value()=='1000'
 page.get_by_label('Opening cash ($m)',exact=True).fill('99')
 assert page.get_by_role('button',name='Download formatted Excel (.xlsx)',exact=True).is_disabled()
 page.get_by_role('button',name='Calculate linked statements',exact=True).click();assert 'does not balance' in page.locator('#valuation-studio').inner_text()
 page.get_by_role('tab',name='Scenario analysis',exact=True).click();assert page.locator('#financial-model-panel table').count()==2
 screenshot(page,'DCF-Scenario-Analysis.png')
 page.get_by_role('tab',name='Assumptions & forecast',exact=True).click()
 page.get_by_label('Net debt / (cash), USD millions',exact=True).fill('30')
 page.get_by_label('Verified diluted shares, millions',exact=True).fill('10')
 page.get_by_role('button',name='Use DCF scenarios in Investment Brain').click()
 assert page.locator('#view-terminal').is_visible(),page.locator('.val-actions').last.evaluate('(e)=>e.nextElementSibling?.textContent')
 assert 'Model scenarios loaded' in page.locator('#brain-company').inner_text()
 assert float(page.locator('#brain-base-value').input_value())>0
 click_route(page,'models')
 page.get_by_role('tab',name='Comparable companies',exact=True).click();assert page.locator('#financial-model-panel table').count()==2
 page.get_by_role('tab',name='Extended research',exact=True).click()
 assert page.locator('#financial-model-panel table').count()==6
 private_text='Private transcript fixture.\nGrowth commentary and risks.\n<script>not executable</script>'
 page.route('**/api/fmp/transcript?*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps({'symbol':'BRAVO','year':2025,'quarter':4,'date':'2025-11-01','content':private_text})))
 page.get_by_role('button',name='Open private transcript',exact=False).first.click()
 page.get_by_label('Find in private transcript',exact=True).wait_for()
 assert 'Private transcript fixture.' in page.locator('.transcript-reader pre').inner_text()
 page.get_by_label('Find in private transcript',exact=True).fill('Growth')
 assert page.locator('.transcript-reader pre').inner_text()=='Growth commentary and risks.'
 assert 'Private transcript fixture.' not in (root/'news.html').read_text()
 with page.expect_download() as research_book:page.get_by_role('button',name='Download formatted Excel (.xlsx)',exact=True).click()
 research_workbook=load_workbook(io.BytesIO(research_book.value.path().read_bytes()))
 assert len(research_workbook.sheetnames)==7
 assert all('Private transcript fixture.' not in str(cell.value) for sheet in research_workbook for row in sheet for cell in row)
 page.get_by_role('tab',name='Factor analysis',exact=True).click();assert page.locator('#financial-model-panel table').count()==1
 page.get_by_role('tab',name='Model templates',exact=True).click();assert page.locator('#valuation-studio .val-template').count()==13
 click_route(page,'data');assert page.locator('#data-health .health-card').count()==3;assert 'Price refresh: cached' in page.locator('#data-health').inner_text();assert 'prior cache; provider refresh failed' in page.locator('#price-connection').inner_text()
 page.route('**/api/**',lambda route:route.fulfill(status=503,content_type='application/json',body='{}'))
 page.get_by_role('button',name='Upload browser research',exact=True).click()
 page.get_by_text('Private storage is not configured yet. Your browser records remain available.',exact=True).wait_for()
 assert 'Private storage is not configured yet' in page.locator('#view-data').inner_text()
 screenshot(page,'Dashboard-Redesign-Data.png')
 page.get_by_role('link',name='Scan builder',exact=False).first.click();page.get_by_role('button',name='Run scan',exact=True).click();page.locator('#reset-filters').click()
 page.locator('#theme-toggle').click();assert page.locator('html').get_attribute('data-theme')=='dark'
 screenshot(page,'Dashboard-Redesign-Dark.png')
 click_route(page,'models')
 page.emulate_media(media='print')
 assert page.locator('.val-top').evaluate('(el)=>getComputedStyle(el).backgroundColor')=='rgb(255, 255, 255)'
 page.emulate_media(media='screen')
 page.get_by_role('link',name='Scan builder',exact=False).first.click()
 page.locator('#theme-toggle').click()
 page.set_viewport_size({'width':390,'height':844});screenshot(page,'Dashboard-Redesign-Mobile.png')
 overflow=page.evaluate('document.documentElement.scrollWidth>innerWidth');assert not overflow, 'Page-level horizontal overflow on mobile'
 click_route(page,'calendar')
 page.locator('#calendar-month').fill('2026-11')
 page.locator('#calendar-query').fill('BRAVO')
 assert page.locator('.calendar-day[aria-label="2026-11-14, 2 events"]').count()==1
 page.locator('.calendar-day[aria-label="2026-11-14, 2 events"]').click()
 assert 'BRAVO' in page.locator('#calendar-day-events').inner_text()
 page.locator('#calendar-kind').select_option('filing')
 assert page.locator('.calendar-day[aria-label="2026-11-15, 0 events"]').count()==1
 assert 'SEC filing · 8-K' in page.locator('#calendar-day-events').inner_text()
 assert page.locator('#calendar-day-events a[href^="https://www.sec.gov/Archives/edgar/data/"]').count()==1
 page.locator('#calendar-kind').select_option('all')
 screenshot(page,'Calendar-Mobile.png')
 page.set_viewport_size({'width':1440,'height':900});screenshot(page,'Calendar-Desktop.png')
 page.locator('#calendar-from').fill('2026-11-21')
 assert 'No events' in page.locator('#calendar-day-events').inner_text()
 page.locator('#calendar-from').fill('')
 page.locator('a[data-route=brain]').first.click()
 assert page.get_by_role('heading',name='Investment Brain',exact=True).is_visible()
 library_page=b.new_page()
 library_page.goto(base_url+'/index.html#brain');library_page.wait_for_function('window.yelskyReportReady===true')
 index={'format':'yelsky-brain-pilot-v1','passages':[{'document_id':'fixture','chunk_id':'fixture-1','title':'Fictional research','source_path':'fixture.pdf','text':'Cash flow matters for valuation.'},{'document_id':'fixture','chunk_id':'fixture-2','title':'Fictional research','source_path':'fixture.pdf','text':'A market crash may involve drawdowns, credit stress and weak liquidity.'}]}
 library_page.locator('#brain-import').set_input_files({'name':'fixture-index.json','mimeType':'application/json','buffer':json.dumps(index).encode()})
 library_page.get_by_text('Saved on this browser; use Remove saved library to clear it.',exact=False).wait_for()
 library_page.reload();library_page.wait_for_function('window.yelskyReportReady===true')
 library_page.get_by_text('Saved on this browser; use Remove saved library to clear it.',exact=False).wait_for()
 library_page.locator('#brain-query').fill('cash flow')
 assert 'Fictional research' in library_page.locator('#brain-results').inner_text()
 assert library_page.locator('#brain-file-count').inner_text()=='1 / 1 files shown'
 library_page.locator('#brain-sources button').first.click()
 assert 'Cash flow matters for valuation.' in library_page.locator('#brain-file-reader').inner_text()
 library_page.locator('#brain-market-sample').click()
 assert 'Insufficient evidence to decide whether a market crash is beginning' in library_page.locator('#brain-market-evidence').inner_text()
 assert '1 relevant Brain passages selected' in library_page.locator('#brain-market-status').inner_text()
 assert 'Fictional research' in library_page.locator('#brain-market-evidence').inner_text()
 # Hosted AI button must not transmit the question or imported passages.
 outbound=[]
 library_page.on('request',lambda request: outbound.append(request.url) if '/api/ai/' in request.url else None)
 library_page.locator('#brain-market-ai').click()
 assert 'Hosted AI disabled' in library_page.locator('#brain-market-answer').inner_text()
 assert not outbound

 # Use the browser clock and public UI: Brain state is private to the dashboard closure.
 fixed_time=datetime(2026,11,29,17,0,tzinfo=timezone.utc)
 library_page.clock.set_fixed_time(fixed_time)
 today='2026-11-29'
 version='a'*64
 doc={'document_id':'kae-fixture','title':'Reviewed fixture','source_path':'https://example.org/fixture','version_sha256':version,'review_until':today}
 good={**doc,'chunk_id':'kae-fixture:'+version+':0','text':'Verified capital fixture.'}
 wrong={**good,'version_sha256':'b'*64,'chunk_id':'kae-fixture:'+'b'*64+':1','text':'Wrong version capital fixture.'}
 kae={'format':'yelsky-brain-pilot-v1','coverage':{'source':'private-kae','generated_on':today},'documents':[doc],'passages':[good,wrong]}
 upload={'name':'kae.json','mimeType':'application/json','buffer':json.dumps(kae).encode()}
 library_page.locator('#brain-import').set_input_files(upload)
 library_page.get_by_text('Tab only; re-export daily',exact=False).wait_for()
 library_page.locator('#brain-query').fill('capital')
 expect(library_page.locator('#brain-results')).to_contain_text('Verified capital fixture.')
 expect(library_page.locator('#brain-results')).not_to_contain_text('Wrong version')
 # Wait for the asynchronous deletion of the previous saved library using the
 # browser storage API, then verify no private snapshot can be restored.
 library_page.wait_for_function("""() => new Promise((resolve, reject) => {
   const open = indexedDB.open('yelsky-brain-library', 1);
   open.onerror = () => reject(open.error);
   open.onsuccess = () => {
     const db = open.result;
     const tx = db.transaction('indexes', 'readonly');
     const get = tx.objectStore('indexes').get('current');
     tx.oncomplete = () => { db.close(); resolve(get.result === undefined); };
     tx.onerror = () => { db.close(); reject(tx.error); };
   };
 })""")
 library_page.reload();library_page.wait_for_function('window.yelskyReportReady===true')
 library_page.locator('#brain-query').fill('capital')
 library_page.locator('#brain-files-filter').fill('fixture')
 expect(library_page.locator('#brain-file-count')).to_have_text('0 / 0 files shown')
 library_page.locator('#brain-files-filter').fill('')
 expect(library_page.locator('#brain-results')).not_to_contain_text('Verified capital fixture.')
 # Reimport on the same day and advance the actual browser clock one day.
 library_page.locator('#brain-import').set_input_files(upload)
 library_page.get_by_text('Tab only; re-export daily',exact=False).wait_for()
 expect(library_page.locator('#brain-results')).to_contain_text('Verified capital fixture.')
 library_page.clock.set_fixed_time(fixed_time+timedelta(days=1))
 library_page.locator('#brain-query').fill('capital fixture')
 expect(library_page.locator('#brain-results')).not_to_contain_text('Verified capital fixture.')
 expect(library_page.locator('#brain-file-count')).to_have_text('0 / 0 files shown')
 expect(library_page.locator('#brain-status')).to_contain_text('Expired snapshot evidence removed')
 # Restore the clock date for the optional legacy-library smoke test.
 library_page.clock.set_fixed_time(datetime.now(timezone.utc))

 full_brain=os.environ.get('YELSKY_PRIVATE_BRAIN_INDEX')
 if full_brain:
  library_page.locator('#brain-import').set_input_files(full_brain)
  try: library_page.get_by_text('153 / 153 files shown',exact=True).wait_for(timeout=30000)
  except Exception:
   raise AssertionError(library_page.locator('#brain-status').inner_text()+' · '+library_page.locator('#brain-file-count').inner_text())
  assert library_page.locator('#brain-file-count').inner_text()=='153 / 153 files shown'
  library_page.locator('#brain-market-sample').click()
  assert '8 relevant Brain passages selected' in library_page.locator('#brain-market-status').inner_text()
  assert '[B1]' in library_page.locator('#brain-market-evidence').inner_text()
  library_page.locator('#brain-files-filter').fill('histretSP')
  assert library_page.locator('#brain-sources button').count()==2
  library_page.get_by_role('button',name='histretSP · .xls',exact=True).click()
  assert 'Sheet' in library_page.locator('#brain-file-reader').inner_text()
  assert 'Row ' in library_page.locator('#brain-file-reader').inner_text()
  library_page.locator('#brain-files-filter').fill('Buffett s Alpha')
  library_page.get_by_role('button',name='Buffett s Alpha · .pdf',exact=True).click()
  assert 'p. ' in library_page.locator('#brain-file-reader').inner_text()
  library_page.get_by_text('Saved on this browser; use Remove saved library to clear it.',exact=False).wait_for(timeout=30000)
  library_page.reload();library_page.wait_for_function('window.yelskyReportReady===true')
  library_page.get_by_text('153 / 153 files shown',exact=True).wait_for(timeout=30000)
 library_page.get_by_role('button',name='Remove saved library').click()
 library_page.get_by_text('Saved research library removed',exact=False).wait_for()
 library_page.close()
 page.locator('#brain-thesis').fill('Fictional long thesis; contrary case is lower cash flow.')
 page.locator('#brain-missing').fill('Review the next SEC filing and source pages.')
 page.locator('#brain-cost-bps').fill('15')
 page.locator('#brain-save').click()
 assert 'Decision saved with its source and snapshot dates in this browser.' in page.locator('#brain-note-status').inner_text()
 page.locator('#brain-notes details').first.locator('summary').click()
 with page.expect_download() as note_download:
  page.get_by_role('button',name='Download research note (.md)').first.click()
 assert 'Fictional long thesis' in note_download.value.path().read_text()
 assert page.locator('#brain-save-private').is_checked() is False
 click_route(page,'investments')
 page.locator('#investment-from-brain').click()
 assert 'Fictional long thesis' in page.locator('#investment-thesis').input_value()
 page.locator('#investment-security').select_option(index=1)
 page.locator('#investment-choice').select_option('watch')
 page.locator('#investment-horizon').fill('Fictional three-year review')
 page.locator('#investment-benchmark').fill('Fictional benchmark')
 page.locator('#investment-review-date').fill('2099-01-01')
 page.locator('#investment-observed-price').fill('40')
 page.locator('#investment-price-date').fill('2026-11-13')
 page.locator('#investment-price-source').fill('Fictional dated close')
 page.locator('#investment-thesis').fill('Fictional research thesis')
 page.locator('#investment-counter').fill('Cash flow may deteriorate')
 page.locator('#investment-sources').fill('Fictional SEC filing accession')
 page.locator('#investment-trigger').fill('Review next report')
 page.locator('#investment-decision-form button').click()
 assert 'Original decision saved' in page.locator('#investment-status').inner_text()
 assert 'BRAVO' in page.locator('#investment-records').inner_text()
 with page.expect_download() as journal_download:
  page.get_by_role('button',name='Download private investment journal JSON').click()
 assert 'Fictional research thesis' in journal_download.value.path().read_text()
 click_route(page,'storage')
 assert page.get_by_role('heading',name='Private research storage',exact=True).is_visible()
 click_route(page,'guide')
 assert page.get_by_role('heading',name='Rules for AI-assisted research').is_visible()
 for width in (1440,390,320):
  page.set_viewport_size({'width':width,'height':844})
  for route in ('desk','news','universe','watchlist','terminal','brain','investments','models','methodology','data','storage','calendar','guide'):
   click_route(page,route)
   assert not page.evaluate('document.documentElement.scrollWidth>innerWidth'), (route,width,page.evaluate('''[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&getComputedStyle(e).display!=='none').slice(0,8).map(e=>[e.tagName,e.className,e.id,e.textContent?.slice(0,40),Math.round(e.getBoundingClientRect().right)])'''))
  click_route(page,'models')
  for tab in ('Overview','Assumptions & forecast','10-Q & assumptions','Historical statements','Time-period projections','Valuation & sensitivity','Three-statement model','Extended research','Sources'):
   page.get_by_role('tab',name=tab,exact=True).click()
   assert not page.evaluate('document.documentElement.scrollWidth>innerWidth'), (tab,width)
 page.reload();page.wait_for_function('window.yelskyReportReady===true')
 click_route(page,'investments')
 assert 'BRAVO' in page.locator('#investment-records').inner_text()
 assert not errors,errors
 print('Desk overview, explicit scans, caps, presets, invalidation, notes, news states, navigation, models and mobile layout passed.');b.close()

temporary.cleanup()

