"""Compare the frozen stylesheet to the proposed one in local Chromium only."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('site', type=Path)
parser.add_argument('stylesheet', type=Path)
parser.add_argument('output', type=Path)
args = parser.parse_args()
site = args.site.resolve()
args.output.mkdir(exist_ok=True, parents=True)
css = (Path(__file__).resolve().parents[1] / 'research/design.css').read_bytes()
original = (site / 'index.html').read_bytes()
assert original.count(css) == 1
origin = 'http://127.0.0.1:8751/'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def audit(browser, mode, sheet):
    html = original.replace(css, sheet)
    page = browser.new_page(viewport={'width': 1440, 'height': 960}, service_workers="block")
    page.set_default_timeout(60000)
    errors, blocks = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)

    def intercept(route):
        url = route.request.url
        if not url.startswith(origin):
            blocks.append('unapproved request')
            route.abort()
            return
        name = unquote(urlsplit(url).path).lstrip('/')
        if name in ('', 'index.html'):
            route.fulfill(content_type='text/html; charset=utf-8', body=html)
            return
        path = (site / name).resolve()
        if not path.is_relative_to(site) or not path.is_file():
            route.fulfill(status=404)
            return
        route.fulfill(path=path)

    page.route('**/*', intercept)
    page.goto(origin + '#brain')
    panel = page.locator('#evidence-tables')
    panel.locator('summary').click()
    panel.get_by_label('Tickers or CIKs').fill('AAPL, MSFT')
    expect(panel.locator('tbody tr')).to_have_count(10)
    wrap = panel.locator('.tablewrap')
    results = []
    for width in (1440, 1280, 1920, 2560, 3440, 320, 390):
        page.set_viewport_size({'width':width,'height':720})
        def read():
            return wrap.evaluate("""el=>{
              const th=el.querySelector('th:nth-child(4)'), cols=[...el.querySelectorAll('tr > :nth-child(4)')];
              return {label:th.textContent,align:cols.every(c=>getComputedStyle(c).textAlign==='right'),
                position:getComputedStyle(th).position,top:th.getBoundingClientRect().top-el.getBoundingClientRect().top,
                values:cols.slice(1).map(c=>c.textContent),scroll:el.scrollTop,limit:el.scrollHeight-el.clientHeight,
                max:getComputedStyle(el).maxHeight,overflow:document.documentElement.scrollWidth>innerWidth};
            }""")
        wrap.evaluate('el=>el.scrollTo(0,0)')
        start = read()
        links = wrap.get_by_role('link')
        expect(links.first).to_be_visible()
        panel.get_by_text("Export SEC table", exact=True).focus()
        page.keyboard.press("Tab")
        expect(links.first).to_be_focused()
        page.keyboard.press("ArrowDown")
        page.wait_for_timeout(240)
        page.keyboard.press("Tab")
        page.keyboard.press("Shift+Tab")
        expect(links.first).to_be_focused()
        gap = links.first.evaluate("""a=>a.getBoundingClientRect().top-
            a.closest('table').querySelector('thead th:last-child').getBoundingClientRect().bottom""")
        start["focusGap"] = gap
        for _ in range(links.count()-1):
            page.keyboard.press('Tab')
        expect(links.last).to_be_focused()
        last = read()
        if width in (1440,390):
            page.screenshot(path=args.output / f'{mode}-{width}.png')
        page.emulate_media(media='print')
        printed = read()
        page.emulate_media(media='screen')
        results.append({'width':width,'start':start,'last':last,'print':printed})
    page.close()
    return {'css':sha(sheet),'html':sha(html),'widths':results,'errors':errors,'blocked':blocks}


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    receipt = {'source':sha(original), 'chromium':browser.version}
    for key, sheet in [('baseline',css),('proposal',args.stylesheet.read_bytes())]:
        receipt[key] = audit(browser,key,sheet)
        (args.output / 'table.json').write_text(json.dumps(receipt,indent=2)+'\n')
        assert not receipt[key]['errors'] and not receipt[key]['blocked']
    browser.close()

for before, after in zip(receipt['baseline']['widths'],receipt['proposal']['widths']):
    a, b, p = (after[k] for k in ('start','last','print'))
    assert a['label']=='Value' and a['values']==b['values']==before['start']['values']
    assert a['align'] and not a['overflow'] and not b['overflow']
    assert a['position']==b['position']=='sticky' and abs(a['top']-b['top'])<=1
    assert a['limit']>0 and b['scroll']>0 and a['focusGap']>=0
    assert p['position']=='static' and p['max']=='none'
