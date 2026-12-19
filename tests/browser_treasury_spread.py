"""Loopback site with synthetic or previously published Treasury observations."""
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url=sys.argv[1].rstrip("/")+"/"
if urlsplit(url).hostname!="127.0.0.1":
    raise SystemExit("Loopback reports only")
real=len(sys.argv)>2
date="2026-12-17" if real else "2026-03-03"
receipt=json.loads(Path(sys.argv[2]).read_text()) if real else {
    "checked":"2026-03-04T05:00:00Z","series":{"t2y":[[date,4]],"t10y":[[date,6]]}}
assert set(receipt)=={"series","checked"}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280,1440,1920,2560,3440):
        p=browser.new_page(viewport={"width":width,"height":960},service_workers="block")
        errors,calls=[],[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        def public(route):
            req=route.request
            assert req.method=="GET" and not req.post_data and "authorization" not in req.headers
            calls.append(req.url)
            if len(calls)>1:
                return route.abort()
            route.fulfill(json=receipt,headers={"Access-Control-Allow-Origin":"*"})
        p.route("https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev/series",public)
        p.goto(url+"#models",wait_until="domcontentloaded")
        panel=p.locator("#bond-study")
        panel.locator("summary").click(timeout=60000)
        box=p.locator("#treasury-benchmark")
        panel.get_by_label("Clean price").fill("100")
        panel.get_by_label("Annual coupon").fill("5")
        n=panel.get_by_label("Payments remaining")
        n.fill("10")
        assert not calls
        box.get_by_text("Load Treasury dates").click()
        expect(box.locator("table")).to_have_count(0)
        box.get_by_label("Observation date").select_option(date)
        cells=box.locator("tbody td")
        expect(cells).to_have_text([date,"5.000","5.0000","4.8775" if real else "4.7500","+12.25" if real else "+25.00"])
        n.fill("20")
        expect(cells.last).to_have_text("+1.00" if real else "-100.00")
        n.fill("61")
        expect(box).to_contain_text("No extrapolation")
        expect(cells).to_have_count(0)
        n.fill("10")
        expect(cells).to_have_count(5)
        n.fill("")
        expect(cells).to_have_count(0)
        assert len(calls)==1
        box.get_by_text("Refresh Treasury dates").click()
        expect(box).to_contain_text("Treasury data unavailable")
        expect(box.get_by_label("Observation date")).to_be_disabled()
        assert len(calls)==2 and not errors,errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"receipt" if real else "fixture","dated Treasury comparisons and invalidation passed",flush=True)
        p.close()
    browser.close()
