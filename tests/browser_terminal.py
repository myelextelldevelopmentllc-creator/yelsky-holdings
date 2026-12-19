"""Terminal workflows against a controlled local fixture; no provider requests."""
import sys,os,shutil,tempfile,json,argparse
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
ROOT=Path(__file__).resolve().parents[1];os.chdir(ROOT);sys.path[:0]=[str(ROOT),str(ROOT/'tests')]
from test_research import ResearchTests
from test_pipeline import SUBMISSIONS,meta
from research.database import import_submissions,import_companyfacts
from research.report import build_report
from playwright.sync_api import sync_playwright
from terminal_shell_checks import check_terminal_shell
from test_filing_layout import check_filing_layout
parser=argparse.ArgumentParser();parser.add_argument('--screenshots',type=Path);args=parser.parse_args()
if args.screenshots:args.screenshots.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
with tempfile.TemporaryDirectory() as folder:
 root=Path(folder);case=ResearchTests();case.setUp()
 try:
  accn='0000320193-26-000099'
  sub=dict(SUBMISSIONS,filings={'recent':{'accessionNumber':[accn],'form':['10-Q'],'filingDate':['2026-08-01'],'reportDate':['2026-06-30'],'acceptanceDateTime':['2026-08-01T12:00:00.000Z'],'primaryDocument':['quarter.htm']}})
  import_submissions(case.db,sub,meta(sub))
  facts={'cik':320193,'facts':{'us-gaap':{'Revenues':{'units':{'USD':[{'start':'2026-04-01','end':'2026-06-30','val':42,'accn':accn,'form':'10-Q','filed':'2026-08-01'}]}},'WeightedAverageNumberOfDilutedSharesOutstanding':{'units':{'shares':[{'start':'2026-04-01','end':'2026-06-30','val':10,'accn':accn,'form':'10-Q','filed':'2026-08-01'}]}}}}}
  import_companyfacts(case.db,facts,meta(facts))
  build_report(case.db,root/'index.html','2026-11-15')
 finally:case.tearDown()
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)));Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(headless=True,executable_path=shutil.which('chromium'),args=['--no-sandbox']);page=browser.new_page(viewport={'width':1440,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto('http://127.0.0.1:'+str(server.server_port)+'/index.html#terminal');page.wait_for_function('window.yelskyReportReady===true')
   page.locator('#terminal-search').fill('AAPL');page.locator('#terminal-search-results').evaluate('(e)=>e.parentElement.open=true');page.locator('#terminal-search-results button').first.click();assert 'AAPL' in page.locator('#terminal-selected').inner_text();assert 'Financial period' in page.locator('#terminal-snapshot').inner_text()
   page.locator('[data-terminal-tab="filing"]').click();assert '42' in page.locator('#terminal-filing').inner_text();assert 'diluted weighted average shares' in page.locator('#terminal-filing').inner_text().lower();assert page.locator('#terminal-filing button').count()==0
   source = page.get_by_role('link', name='Open complete original 10-Q on SEC')
   assert source.get_attribute('href').startswith('https://www.sec.gov/Archives/edgar/data/320193/')
   page.locator('[data-terminal-tab="snapshot"]').click()
   page.get_by_role('button',name='Add to peer comparison',exact=True).click();assert 'AAPL' in page.locator('#terminal-compare-table').inner_text()
   if not page.locator('.terminal-toolbox').evaluate('(e)=>e.open'):page.locator('.terminal-toolbox summary').click()
   page.locator('[data-terminal-tab="settings"]').click();page.locator('#terminal-theme').select_option('dark');assert page.locator('html').get_attribute('data-theme')=='dark';page.locator('#terminal-theme').select_option('light');page.locator('#terminal-nav-settings button').nth(1).click();page.locator('#terminal-nav-reset').click();
   page.locator('[data-terminal-tab="check"]').click();page.locator('#terminal-check-button').click();assert 'Original quality eligibility' in page.locator('#terminal-check').inner_text()
   page.locator('[data-terminal-tab="snapshot"]').click();page.get_by_role('button',name='Load financial history',exact=True).click();page.locator('#terminal-chart svg').wait_for();assert 'SEC annual history' in page.locator('#terminal-chart').inner_text()
   page.locator('#terminal-chart-peer').select_option(index=1);page.wait_for_function("document.querySelector('#terminal-chart').textContent.includes('Amber') || document.querySelector('#terminal-chart').textContent.includes('No peer observations')");page.locator('#terminal-chart-peer').select_option('');
   page.locator('#terminal-indicator').select_option('rsi');assert 'require an imported' in page.locator('#terminal-chart-status').inner_text()
   page.get_by_text('Import custom observations',exact=True).click();page.locator('#terminal-import-kind').select_option('daily_price');page.locator('#terminal-import').set_input_files({'name':'fictional-prices.csv','mimeType':'text/csv','buffer':('date,value\n'+'\n'.join(f'2026-01-{i:02d},{100+i}' for i in range(1,29))).encode()});page.locator('#terminal-chart svg').wait_for();page.locator('#terminal-indicator').select_option('rsi');assert page.locator('#terminal-chart svg').count()==2
   page.get_by_text('Chart templates',exact=True).click();page.locator('#terminal-template-name').fill('My RSI');page.locator('#terminal-save-chart').click();assert page.locator('#terminal-templates option').count()==2
   with page.expect_download() as download:page.get_by_role('button',name='Export chart SVG',exact=True).click()
   assert 'RSI' in Path(download.value.path()).read_text()
   page.locator('#terminal-chart input[type=range]').focus();page.keyboard.press('Home');assert '2026-01-01' in page.locator('#terminal-chart output').inner_text()
   if args.screenshots:
    page.locator('#view-terminal .eyebrow').first.evaluate("e=>e.textContent='INTERFACE PREVIEW · FICTIONAL INPUTS'");page.evaluate('window.scrollTo(0,0)');page.screenshot(path=str(args.screenshots/'Chart-Studio-Fictional.png'),full_page=True)
   page.locator('[data-terminal-tab="portfolio"]').click();page.locator('#terminal-trade-price').fill('1000');page.locator('#terminal-trade-form button').click();assert 'Paper cash $1K' in page.locator('#terminal-portfolio-table').inner_text();page.locator('#terminal-trade-side').select_option('buy');page.locator('#terminal-trade-price').fill('10');page.locator('#terminal-trade-quantity').fill('2');page.locator('#terminal-trade-form button').click();assert '980' in page.locator('#terminal-portfolio-table').inner_text()
   page.locator('[data-terminal-tab="alerts"]').click();page.locator('#terminal-alert-level').fill('100');page.locator('#terminal-alert-form button').click();assert 'above $100' in page.locator('#terminal-alert-list').inner_text()
   page.locator('[data-terminal-tab="ideas"]').click();page.locator('#terminal-idea-event').fill('Fictional earnings');page.locator('#terminal-idea-review').fill('2026-11-20');page.locator('#terminal-idea-decision').select_option('no_trade');page.locator('#terminal-idea-baseline').fill('No sourced estimate');page.locator('#terminal-idea-thesis').fill('Review the next filing');page.locator('#terminal-idea-scenarios').fill('Bull improves; base stable; bear declines');page.locator('#terminal-idea-trigger').fill('Revisit after filing');page.locator('#terminal-idea-form button').click();assert 'No paper trade was created' in page.locator('#terminal-idea-status').inner_text();assert 'Fictional earnings' in page.locator('#terminal-idea-list').inner_text()
   with page.expect_download() as download:page.get_by_role('button',name='Export idea journal CSV').click()
   assert 'no_trade' in Path(download.value.path()).read_text()
   page.keyboard.press('Control+k');page.locator('#terminal-command-query').fill('AAPL');page.locator('#terminal-command-results button').first.click();assert not page.locator('#terminal-command').is_visible()
   page.reload();page.wait_for_function('window.yelskyReportReady===true');page.locator('.terminal-toolbox summary').click();page.locator('[data-terminal-tab="portfolio"]').click();assert '980' in page.locator('#terminal-portfolio-table').inner_text()
   page.locator('[data-terminal-tab="ideas"]').click();assert 'Fictional earnings' in page.locator('#terminal-idea-list').inner_text()
   page.locator('[data-terminal-tab="settings"]').click();assert page.locator('#terminal-theme').input_value()=='light'
   page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   # Preserve all direct routes, aliases and browser history on a synthetic snapshot.
   # Run after existing behavior and persistence assertions, without changing their fixtures.
   page.set_viewport_size({'width':1440,'height':1000})
   contract=json.loads((ROOT/'docs/blueprint/legacy_parity_contract.json').read_text(encoding='utf-8'))
   def assert_route(route, workspace):
    page.locator('[data-route="'+route+'"][aria-current="page"]').wait_for(state='attached')
    page.locator('[data-workspace="'+workspace+'"]').wait_for(state='visible')
    assert page.locator('[data-workspace]:visible').count()==1
   for route,definition in contract['routes'].items():
    page.evaluate('(route)=>location.hash=route',route)
    assert_route(route,definition['legacy_workspace'])
   for alias,route in contract['aliases'].items():
    page.evaluate('(route)=>location.hash=route',alias)
    assert_route(route,contract['routes'][route]['legacy_workspace'])
   page.evaluate("location.hash='desk'");assert_route('desk','desk')
   page.evaluate("location.hash='terminal'");assert_route('terminal','terminal')
   page.go_back();assert_route('desk','desk')
   page.go_forward();assert_route('terminal','terminal')
   if not page.locator('.terminal-toolbox').evaluate('(e)=>e.open'):page.locator('.terminal-toolbox summary').click()
   for tab in contract['terminal_tabs']:
    button=page.locator('[data-terminal-tab="'+tab+'"]')
    if not button.is_visible():page.locator('.terminal-toolbox summary').click()
    button.click()
    assert button.get_attribute('aria-pressed')=='true'
    assert page.locator('[data-terminal-panel="'+tab+'"]').is_visible()
    assert page.locator('[data-terminal-panel]:visible').count()==1
   page.locator('[data-terminal-tab="portfolio"]').click()
   assert '980' in page.locator('#terminal-portfolio-table').inner_text()
   page.locator('[data-terminal-tab="ideas"]').click()
   assert 'Fictional earnings' in page.locator('#terminal-idea-list').inner_text()
   if args.screenshots:
    page.evaluate('window.scrollTo(0,0)')
    page.screenshot(path=str(args.screenshots/'Legacy-Terminal-Parity.png'),full_page=True)
   check_terminal_shell(page,contract,args.screenshots)
   assert not errors,errors
   check_filing_layout(browser,root,server.server_port,args.screenshots)
   from browser_financials import fixture
   from browser_disclosure_events import check_disclosure_events
   from browser_passage_review import check_passage_review
   disclosure_root=root/'disclosure-fixture'
   disclosure_root.mkdir()
   fixture(disclosure_root)
   url='http://127.0.0.1:'+str(server.server_port)+'/disclosure-fixture/'
   check_passage_review(browser,url)
   check_disclosure_events(browser,url)
   browser.close()
 finally:server.shutdown();server.server_close()
print('Terminal search, snapshot, screen check, peers, history, CSV indicators, templates, idea watch, paper ledger, price rules, command search, persistence and mobile layout passed.')
