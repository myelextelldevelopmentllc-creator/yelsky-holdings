"""Synthetic macro/news interface regression. No provider calls or real headlines."""
import sys,os,json,copy,math,calendar,tempfile,shutil,argparse
from pathlib import Path
from datetime import datetime,date,timedelta,timezone
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
REPO=Path(__file__).resolve().parents[1];os.chdir(REPO);sys.path.insert(0,str(REPO));sys.path.insert(0,str(REPO/'tests'))
from test_research import ResearchTests
from research.report import build_report
from research.fred import SERIES
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser();parser.add_argument('--screenshots',type=Path);args=parser.parse_args()
if args.screenshots:args.screenshots.mkdir(parents=True,exist_ok=True)
now=datetime(2026,11,14,18,0,tzinfo=timezone.utc);today=now.date();series=[]
for j,(code,(label,units)) in enumerate(SERIES.items()):
 points=[]
 if code in ('FEDFUNDS','CPIAUCSL','UNRATE','GDPC1'):
  for months in range(72,-1,-1):
   number=today.year*12+today.month-1-months;year,month=divmod(number,12);month+=1
   if code=='GDPC1' and month not in (1,4,7,10):continue
   d=date(year,month,1);base=280 if code=='CPIAUCSL' else 22000 if code=='GDPC1' else 3.5
   value=base+(72-months)*(.5 if code=='CPIAUCSL' else 45 if code=='GDPC1' else .012)+.12*math.sin(months/6+j)
   points.append({'date':d.isoformat(),'value':round(value,3)})
 else:
  for n in range(2196,-1,-1):
   d=today-timedelta(days=n)
   if d.weekday()>4:continue
   base=.2 if code=='T10Y2Y' else 4.5
   points.append({'date':d.isoformat(),'value':round(base+.4*math.sin(n/180+j)+.05*math.cos(n/11),3)})
 missing=[]
 if len(points)>100:
  missing=[points[-10]['date']];points=[p for p in points if p['date'] not in missing]
 entry={'id':code,'label':label,'units':units,'status':'available','source':'https://fred.stlouisfed.org/series/'+code,'observations':list(reversed(points)),'missing_dates':missing}
 if code=='CPIAUCSL':
  values={p['date']:p['value'] for p in points};entry['year_over_year_observations']=[{'date':p['date'],'value':(p['value']/values[str(int(p['date'][:4])-1)+p['date'][4:]]-1)*100} for p in points if str(int(p['date'][:4])-1)+p['date'][4:] in values]
 series.append(entry)
with tempfile.TemporaryDirectory() as tmp:
 root=Path(tmp);case=ResearchTests();case.setUp()
 try:build_report(case.db,root/'index.html','2026-11-15')
 finally:case.tearDown()
 html=(root/'index.html').read_text();old=html.split('const report=',1)[1].split(';\nconst $',1)[0];data=json.loads(old)
 data['macro']={'status':'available','retrieved_at_utc':now.isoformat(),'series':series}
 titles=['Fed policy signals put Treasury yields in focus','Aster earnings guidance improves after quarterly results','Illustrative merger changes competitive landscape','Court ruling draws regulatory attention','Market breadth steadies across major exchanges']
 items=[]
 for i in range(35):
  items.append({'title':titles[i%5]+' · fictional preview '+str(i),'url':'https://publisher.example/story/'+str(i),'publisher':['Synthetic Press','Illustrative Wire','Preview Journal'][i%3],'published_at_utc':(now-timedelta(hours=i)).isoformat(),'tickers':['AAPL'] if i==1 else ['MSFT'] if i%4==0 else [],'summary':'Synthetic interface fixture. This short summary demonstrates the card layout and is not a report about real market events.','image_url':'https://media.example/preview-'+str(i)+'.svg' if i%3==0 or i==1 else None,'provider':'Synthetic news provider'})
 items.extend([None,dict(items[0],title=None),dict(items[0],publisher=42),
               dict(items[0],url='http://publisher.example/unsecured'),
               dict(items[0],url='https://publisher.example/future',
                    published_at_utc=(now+timedelta(minutes=2)).isoformat()),
               dict(items[0],url='https://publisher.example/invalid',published_at_utc='2026-11-31T01:00:00Z')])
 data['news']={'status':'available','retrieved_at_utc':now.isoformat(),'items':items,'providers':[{'provider':'Synthetic provider','status':'available'}]}
 html=html.replace('const report='+old,'const report='+json.dumps(data).replace('<','\\u003c')).replace('ECONOMIC CONDITIONS','FICTIONAL UI PREVIEW').replace('NEWSROOM / CURRENT EVENTS','FICTIONAL UI PREVIEW / NEWSROOM')
 (root/'index.html').write_text(html)
 class Handler(SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)));Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as p:
   options={'headless':True,'args':['--no-sandbox']};executable=shutil.which('chromium')
   if executable:options['executable_path']=executable
   browser=p.chromium.launch(**options);page=browser.new_page(viewport={'width':1512,'height':1100});errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
   aapl=next(r for r in data['rows'] if r['ticker']=='AAPL');key=':'.join([aapl['cik'],aapl['exchange'],aapl['ticker']])
   page.add_init_script('localStorage.setItem("yelsky.watchlist.v1",'+json.dumps(json.dumps([key]))+')')
   svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g"><stop stop-color="#244c60"/><stop offset="1" stop-color="#142536"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><path d="M0 290 L110 200 180 230 280 120 350 155 420 85 500 110 640 30" fill="none" stroke="#86c7bb" stroke-width="3"/><text x="35" y="55" fill="#c4e4e0" font-family="sans-serif" font-size="15">SYNTHETIC IMAGE FIXTURE</text></svg>'
   page.route('https://media.example/**',lambda route:route.fulfill(status=404,body='missing') if 'preview-3.svg' in route.request.url else route.fulfill(content_type='image/svg+xml',body=svg))
   page.clock.set_fixed_time(now)
   page.goto('http://127.0.0.1:'+str(server.server_port)+'/index.html');page.wait_for_function('window.yelskyReportReady===true')
   assert page.locator('.macro-chart-card').count()==8;assert page.locator('.macro-chart svg').count()==8
   first=page.locator('.macro-chart-card').first;slider=first.get_by_role('slider');before=first.locator('.macro-readout').inner_text();slider.focus();slider.press('Home');assert first.locator('.macro-readout').inner_text()!=before
   page.locator('.macro-controls').get_by_role('button',name='3Y',exact=True).click();assert page.locator('.macro-controls').get_by_role('button',name='3Y',exact=True).get_attribute('aria-pressed')=='true'
   cpi=page.locator('[data-series=CPIAUCSL]');cpi.get_by_role('button',name='Inflation YoY',exact=True).click();assert 'same month' in cpi.locator('.macro-units').inner_text()
   page.get_by_label('Macro indicator group',exact=True).select_option('rates');assert page.locator('.macro-chart-card').count()==4
   page.get_by_label('Macro indicator group',exact=True).select_option('all')
   def screenshot(name):
    if args.screenshots:page.evaluate('window.scrollTo(0,0)');page.screenshot(path=str(args.screenshots/name),full_page=True)
   page.locator('#theme-toggle').click()
   screenshot('Macro-Charts-Desktop.png')
   page.locator('details.side-drawer:has(a[data-route=news]) > summary').click()
   page.get_by_role('link',name='News & events',exact=False).first.click();assert page.locator('.news-story').count()==9
   assert 'earnings guidance' in page.locator('.lead-story h3').inner_text();assert 'Watchlist' in page.locator('.lead-story .story-tags').inner_text()
   assert page.locator('.lead-story img').count()==1;page.locator('.lead-story img').evaluate('(img)=>img.decode()')
   briefing=page.locator('.lead-story').get_by_role('button',name='Read briefing',exact=False)
   briefing.click()
   reader=page.get_by_role('dialog')
   assert reader.get_by_text('Provider summary',exact=True).is_visible()
   assert reader.get_by_role('link',name='Open publisher article',exact=False).get_attribute('href').startswith('https://publisher.example/')
   page.keyboard.press('Escape')
   assert briefing.evaluate('(el)=>el===document.activeElement')
   assert '6 excluded records' in page.locator('#news-status').inner_text()
   assert page.locator('.news-story a[href^="http:"]').count()==0
   screenshot('Newsroom-Desktop.png')
   page.get_by_role('button',name='Load more stories',exact=True).click();assert page.locator('.news-story').count()==18
   page.locator('#news-order').select_option('latest');assert 'Fed policy' in page.locator('.lead-story h3').inner_text();assert page.locator('.news-story').count()==9
   page.locator('#news-topics').get_by_role('button',name='Deals & capital',exact=False).click();assert page.locator('.news-story').count()==7
   page.locator('#news-query').fill('NO MATCH FIXTURE');assert page.locator('.news-story').count()==0
   page.locator('#news-query').fill('');page.locator('#news-topics').get_by_role('button',name='All stories',exact=False).click();page.locator('#news-scope').select_option('watchlist');assert page.locator('.news-story').count()==1
   page.locator('#news-scope').select_option('all');page.locator('#news-window').select_option('24');assert '25 stories' in page.locator('#news-status').inner_text() or '24 stories' in page.locator('#news-status').inner_text()
   page.locator('#news-window').select_option('all');page.locator('#news-order').select_option('priority')
   page.locator('#theme-toggle').click();screenshot('Newsroom-Dark.png')
   page.locator('#theme-toggle').click();page.set_viewport_size({'width':390,'height':844});screenshot('Newsroom-Mobile.png');assert not page.evaluate('document.documentElement.scrollWidth>innerWidth')
   page.clock.set_fixed_time(now+timedelta(hours=4))
   page.locator('#news-query').fill('Treasury')
   assert page.locator('.news-story').count()==0
   assert 'Stale news snapshot withheld' in page.locator('#news-status').text_content()
   page.get_by_role('link',name='Desk overview',exact=False).first.click();screenshot('Macro-Charts-Mobile.png');assert not page.evaluate('document.documentElement.scrollWidth>innerWidth')
   from browser_trade_baseline import check_trade_history
   from browser_financials import fixture
   trade_root=root/'trade-fixture'
   trade_root.mkdir()
   fixture(trade_root)
   from browser_global_releases import check_global_releases
   fixture_url='http://127.0.0.1:'+str(server.server_port)+'/trade-fixture/'
   check_trade_history(browser,fixture_url)
   check_global_releases(browser,fixture_url)
   assert not errors,errors;browser.close();print('Macro ranges, CPI YoY, keyboard inspection, news priority/latest/topics, pagination, watchlist, images, dark mode and mobile overflow checks passed.')
 finally:server.shutdown();server.server_close()
