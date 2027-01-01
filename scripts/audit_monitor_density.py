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
    page.goto(origin + '#monitor')
    monitor = page.locator('#monitor-body tr').first
    expect(monitor).to_be_visible(timeout=60000)
    button = page.locator('#shell-sidebar-nav').get_by_role('button', name='Density')

    def toggle():
        if not button.is_visible():
            page.locator('#shell-mobile-nav').click()
        button.press('Enter')

    def read():
        return page.evaluate("""() => {
            const row=document.querySelector('#monitor-body tr');
            const head=document.querySelector('#issuer-monitor thead tr');
            return {mode:document.documentElement.dataset.density,
              row:row.getBoundingClientRect().height,header:head.getBoundingClientRect().height,
              font:getComputedStyle(row.cells[1]).fontSize,
              overflow:document.documentElement.scrollWidth>innerWidth,
              stored:localStorage.getItem('yelsky.density')};
        }""")

    results = []
    for width in (1440, 1280, 1920, 2560, 3440, 320, 390):
        page.set_viewport_size({'width': width, 'height': 960})
        if read()['mode'] == 'compact':
            toggle()
        start = read()
        toggle()
        compact = read()
        if width in (1440, 390):
            monitor.scroll_into_view_if_needed()
            page.screenshot(path=args.output / f'{mode}-{width}.png')
        toggle()
        restored = read()
        results.append({'width':width, 'start':start, 'compact':compact, 'restored':restored})
        print(mode, width, start['row'], compact['row'], restored['row'], flush=True)
    page.set_viewport_size({'width':1440,'height':960})
    toggle()
    page.reload()
    expect(monitor).to_be_visible(timeout=60000)
    reloaded = read()
    page.close()
    return {'css':sha(sheet), 'html':sha(html), 'widths':results, 'reloaded':reloaded,
            'errors':errors, 'blocked':blocks}


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which('chromium'))
    receipt = {'source':sha(original), 'chromium':b.version}
    for key, content in [('baseline', css), ('proposal', args.stylesheet.read_bytes())]:
        receipt[key] = audit(b, key, content)
        (args.output / 'density.json').write_text(json.dumps(receipt, indent=2) + '\n')
    b.close()

for mode in ('baseline', 'proposal'):
    item = receipt[mode]
    assert not item['errors'] and not item['blocked']
    assert item['reloaded']['mode'] == 'compact'
    assert item['reloaded']['row'] == item['widths'][0]['compact']['row']
    for result in item['widths']:
        a, c, r = (result[key] for key in ('start', 'compact', 'restored'))
        assert c['mode'] == c['stored'] == 'compact' and a['mode'] == r['mode'] == 'comfortable'
        assert a['font'] == c['font'] == r['font'] and a['row'] == r['row']
        assert not (a['overflow'] or c['overflow'] or r['overflow'])
        if mode == 'proposal':
            assert c['row'] < a['row'] and c['header'] < a['header']
        else:
            assert c['row'] == a['row']
