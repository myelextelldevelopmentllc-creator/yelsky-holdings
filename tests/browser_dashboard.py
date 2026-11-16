"""End-to-end UI regression using clearly labeled fictional data and a local server."""
import sys,json,copy,os,shutil,tempfile,argparse
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from contextlib import contextmanager
from pathlib import Path
REPO=Path(__file__).resolve().parents[1]
os.chdir(REPO)
sys.path.insert(0,str(REPO))
sys.path.insert(0,str(REPO/'tests'))
parser=argparse.ArgumentParser()
parser.add_argument('--screenshots',type=Path)
args=parser.parse_args()
if args.screenshots:args.screenshots.mkdir(parents=True,exist_ok=True)
def screenshot(page,name):
 if args.screenshots:page.screenshot(path=str(args.screenshots/name),full_page=True)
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
from playwright.sync_api import sync_playwright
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
 r['model']['defaults']['net_debt']=30000000;r['model']['defaults']['shares']=0
 for j,name in enumerate(config['strategies']):r['screens'][name]={'score':round(94.5-i*1.8-j*.4,1) if i%7!=0 else None,'reason':'screened' if i%7!=0 else 'insufficient_factor_coverage','signals':{},'rank':i+1,'peer_cohort':'SIC 73','components':{},'run_id':'demonstration-only'}
 history=copy.deepcopy(base_history)
 for h in history:h['values']={k:v*factor for k,v in h['values'].items()}
 r['history_path']=f'index-financials/{r["cik"]}.json';(root/r['history_path']).write_text(json.dumps({'as_of':data['as_of'],'snapshot_id':data['snapshot_id'],'history':history}));rows.append(r)
data['rows']=rows;data['score_method']={k:'percentile' for k in config['strategies']};data['screen_configs']=config['strategies'];data['run_ids']={k:'demonstration-only' for k in config['strategies']};data['strategy_catalog']={k:('Illustrative '+k.replace('_',' ')+' research lens') for k in config['strategies']}
html=html.replace('const report='+old,'const report='+json.dumps(data).replace('<','\\u003c')).replace('EQUITY RESEARCH</div>','INTERFACE PREVIEW · FICTIONAL DATA</div>')
(root/'index.html').write_text(html)
with local_server(root) as base_url, sync_playwright() as p:
 executable=shutil.which('chromium') or shutil.which('google-chrome')
 options={'headless':True,'args':['--no-sandbox']}
 if executable:options['executable_path']=executable
 b=p.chromium.launch(**options);page=b.new_page(viewport={'width':1512,'height':1200});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(base_url+'/index.html')
 page.wait_for_function('window.yelskyReportReady===true')
 assert page.locator('#rows tr').count()==25
 screenshot(page,'Dashboard-Redesign-Desktop.png')
 # Local watchlist, view routing, density, reset, global search and accessibility.
 page.locator('#rows .row-star').first.click();assert page.locator('#watchlist-count').inner_text()=='1'
 page.reload();page.wait_for_function('window.yelskyReportReady===true');assert page.locator('#watchlist-count').inner_text()=='1'
 page.get_by_role('link',name='Watchlist',exact=False).first.click();assert page.locator('#rows tr').count()==1
 assert page.locator('#universe-heading').inner_text()=='Your watchlist.'
 page.get_by_role('link',name='Stock screener',exact=False).first.click()
 page.locator('#density-toggle').click();assert page.locator('html').get_attribute('data-density')=='compact'
 page.locator('#search').fill('ZZZ-NO-MATCH');assert page.locator('#empty').is_visible()
 page.locator('#reset-filters').click();assert page.locator('#rows tr').count()==25
 page.keyboard.press('/');assert page.locator('#global-search').evaluate('(el)=>el===document.activeElement')
 page.locator('#global-search').fill('BRAVO');page.locator('#global-search').press('Enter');assert page.locator('#rows tr').count()>0
 page.locator('#rows button:not(.row-star)').first.click();assert page.locator('#overlay').get_attribute('aria-hidden')=='false'
 page.keyboard.press('Escape');assert page.locator('#overlay').get_attribute('aria-hidden')=='true'
 page.get_by_role('link',name='Financial models',exact=False).first.click()
 page.get_by_role('searchbox',name='Find company for financial model').fill('BRAVO');page.get_by_role('button',name='Open model',exact=True).click()
 page.locator('.financial-trend svg').wait_for(state='visible')
 assert page.locator('.financial-trend svg').count()==1
 page.locator('.trend-controls').get_by_role('button',name='Free cash flow',exact=True).click();assert 'Free cash flow' in page.locator('.financial-trend svg').get_attribute('aria-label')
 screenshot(page,'Dashboard-Redesign-Overview.png')
 page.get_by_role('tab',name='Historical statements',exact=True).click();assert page.locator('#valuation-studio table').count()==3
 screenshot(page,'Dashboard-Redesign-Models.png')
 page.get_by_role('tab',name='Model templates',exact=True).click();assert page.locator('#valuation-studio .val-template').count()==10
 page.get_by_role('link',name='Data & coverage',exact=False).first.click();assert page.locator('#data-health .health-card').count()==3
 screenshot(page,'Dashboard-Redesign-Data.png')
 page.get_by_role('link',name='Stock screener',exact=False).first.click();page.locator('#reset-filters').click()
 page.locator('#theme-toggle').click();assert page.locator('html').get_attribute('data-theme')=='dark'
 screenshot(page,'Dashboard-Redesign-Dark.png')
 page.get_by_role('link',name='Financial models',exact=False).first.click()
 page.emulate_media(media='print')
 assert page.locator('.val-top').evaluate('(el)=>getComputedStyle(el).backgroundColor')=='rgb(255, 255, 255)'
 page.emulate_media(media='screen')
 page.get_by_role('link',name='Stock screener',exact=False).first.click()
 page.locator('#theme-toggle').click()
 page.set_viewport_size({'width':390,'height':844});screenshot(page,'Dashboard-Redesign-Mobile.png')
 overflow=page.evaluate('document.documentElement.scrollWidth>innerWidth');assert not overflow, 'Page-level horizontal overflow on mobile'
 assert not errors,errors
 print('Navigation, watchlist, filters, global search, keyboard focus, drawer, model tabs, data coverage, density, dark mode and mobile layout passed.');b.close()

temporary.cleanup()
