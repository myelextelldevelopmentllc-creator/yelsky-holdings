"""Before/after review of the local SEC fixture. Never capture user or provider data."""
import argparse
from datetime import date, timedelta
from pathlib import Path
import math
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def capture(browser, width, height, args):
    page = browser.new_page(service_workers="block",viewport={"width":width,"height":height})
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    # Block all network origins except the local fixture. A later exact route can supply a mock.
    origin=urlsplit(args.url).netloc
    page.route("**/*",lambda r:r.continue_() if urlsplit(r.request.url).netloc==origin else r.abort())
    page.goto(args.url)
    expect(page.locator("#monitor-body button").first).to_be_visible()
    page.evaluate("""() => {
      const label=document.createElement('div');
      label.textContent='SYNTHETIC FIXTURE  /  LOCAL REVIEW';
      label.style.cssText='position:fixed;bottom:0;right:0;background:#242429;color:#C4A36C;padding:3px 8px;font:12px monospace;pointer-events:none;z-index:9999';
      document.body.append(label);
    }""")

    def shot(name):
        page.evaluate('window.scrollTo(0,0)')
        page.screenshot(path=args.out/f"{name}-{width}.png")
        if not args.before:
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (name,width)
        print(name,width,flush=True)

    if not args.before:
        assert page.locator(".topline").bounding_box()["height"]<=40
        expect(page.locator("#shell-sidebar-nav")).to_be_hidden()
        page.locator("#shell-mobile-nav").press("Enter")
        expect(page.locator("#shell-sidebar-nav")).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.locator("#shell-sidebar-nav")).to_be_hidden()
        expect(page.locator("#shell-mobile-nav")).to_be_focused()
    shot("monitor")
    page.locator("#monitor-search").fill("AAPL")
    page.locator("#monitor-body button").first.click()
    expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
    shot("filing")
    page.locator("#graphite-functions").get_by_text("Charts").click()
    expect(page.locator("#gp-plot svg")).to_be_visible()
    series=["date,open,high,low,close,volume"]
    close=100
    for i in range(60):
        start=close
        close=round(100+i*.21+3*math.sin(i*.29)+1.4*math.cos(i*1.9),2)
        high=round(max(start,close)+.8,2)
        low=round(min(start,close)-.6,2)
        series.append(f"{date(2026,1,1)+timedelta(days=i)},{start},{high},{low},{close},{10000+i*3271%17000}")
    page.locator("#gp-price").set_input_files({"name":"synthetic.csv","mimeType":"text/csv","buffer":"\n".join(series).encode()})
    expect(page.locator("#gp-source")).to_contain_text("synthetic.csv")
    shot("equity")
    if not args.before:
        expect(page.locator("#gp-facts")).to_contain_text("2026-10-20")
        expect(page.locator("#gp-history")).to_contain_text("Operating cash flow")
        expect(page.locator("#gp-plot [data-study]")).to_have_count(1)
        expect(page.locator("#gp-plot output")).to_contain_text("SMA (5) 109.922")
        assert page.locator("#gp-mode").bounding_box()["height"]<=26
        chart=page.locator("#gp-plot svg").bounding_box()
        assert chart["y"]+chart["height"]<height, chart
        first=page.locator("#gp-plot svg rect").first
        assert first.evaluate("el=>getComputedStyle(el).fill")=="rgb(23, 77, 50)"
        grip=page.locator("#gp-divider")
        original=page.locator("#gp-facts").bounding_box()["width"]
        grip.press("ArrowLeft")
        expect(grip).to_have_attribute("aria-valuenow","26")
        assert page.locator("#gp-facts").bounding_box()["width"]>original
        assert page.evaluate("localStorage.getItem('yelsky.gp.factsPercent')")=="26"
        grip.press("Home")
        expect(grip).to_have_attribute("aria-valuenow","25")
        page.locator("#gp-expand").click()
        shot("price")
        page.keyboard.press("Escape")
        expect(page.locator("#gp-facts")).to_be_visible()
        page.locator("#gp-window").select_option("20")
        expect(page.locator("#gp-source")).to_contain_text("20 observations")
        page.locator("#gp-back").click()
        expect(page.locator("#gp-plot output")).to_contain_text("2026-02-19")
        page.locator("#gp-forward").click()
        expect(page.locator("#gp-plot output")).to_contain_text("2026-03-01")
        page.locator("#gp-average").select_option("50")
        expect(page.locator("#gp-plot [data-study]")).to_have_count(0)
        page.locator("#gp-mode").select_option("Financials")
        page.keyboard.press("Control+k")
        query=page.locator("#terminal-command-query")
        query.fill("AAPL US Equity GP <GO>")
        query.press("Enter")
        expect(page.locator("#terminal-command")).to_be_hidden()
        expect(page.locator("#gp-plot svg")).to_be_visible()
        page.locator("#gp-facts").get_by_text("View SEC facts").click()
        expect(page.locator("#terminal-filing")).to_be_visible()
    for view in ("exposure","atlas","brain","risk"):
        page.evaluate("v=>location.hash=v",view)
        expect(page.locator("#view-"+view if view!="brain" else '[data-terminal-panel="brain"]')).to_be_visible()
        shot(view)
    assert not errors, errors
    page.close()


def routes(browser, width, args):
    page=browser.new_page(service_workers="block",viewport={"width":width,"height":900})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    # Block all network origins except the local fixture. A later exact route can supply a mock.
    origin=urlsplit(args.url).netloc
    page.route("**/*",lambda r:r.continue_() if urlsplit(r.request.url).netloc==origin else r.abort())
    page.goto(args.url)
    expect(page.locator("#monitor-body button").first).to_be_visible()
    for key in ("desk","terminal","universe","watchlist","brain","investments","news","models",
                "calendar","methodology","guide","data","identity","exposure","storage","atlas","risk"):
        page.evaluate("key=>location.hash=key",key)
        target={"watchlist":"universe","brain":"terminal","investments":"terminal","storage":"data"}.get(key,key)
        expect(page.locator("#view-"+target)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (key,width)
        assert page.evaluate("""()=>document.querySelector('.topline').getBoundingClientRect().bottom<=
          document.querySelector('#shell-tools').getBoundingClientRect().top+1""")
        expect(page.locator("body")).not_to_contain_text("Owner approval required for this browser")
    assert not errors,errors
    page.close()
    print(width,"17 routes passed",flush=True)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("url")
    parser.add_argument("out",type=Path)
    parser.add_argument("--before",action="store_true")
    args=parser.parse_args()
    assert urlsplit(args.url).hostname=="127.0.0.1"
    args.out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
        for w,h in [(1280,800),(1440,900),(1920,1080),(2560,1440),(3440,1440)]:
            capture(browser,w,h,args)
        if not args.before:
            for width in (390,640,768,1280,1440,1920,2560,3440):
                routes(browser,width,args)
        browser.close()
