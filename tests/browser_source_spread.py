"""Synthetic two-source price reconciliation, local only."""
import json
import shutil
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

url=sys.argv[1].rstrip("/")+"/"
if urlsplit(url).hostname!="127.0.0.1":
    raise SystemExit("Run on loopback.")
basis=dict(instrument="SYNTHETIC",venue="XNAS",currency="USD",unit="share",closeType="official",adjustment="raw")
packet=dict(**basis,sources=["Fixture A","Fixture B"],permitted=True,sessions=[],rows=[])
for day in range(1,6):
    stamp=f"2026-11-0{day+1}T20:"
    close=stamp+"00:00Z"
    packet["sessions"].append(dict(id=str(day),close=close))
    for i in range(2):
        if i and day==2:
            continue
        entry=dict(**basis,source=packet["sources"][i],session=str(day),close=close,price=100+i,version=1,
                   withdrawn=bool(i and day==5),published=stamp+"01:00Z",known=stamp+("35:00Z" if i and day==3 else "02:00Z"))
        if i and day==4:
            entry["currency"]="EUR"
        packet["rows"].append(entry)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440,1280,1920,2560,3440):
        page=browser.new_page(viewport={"width":width,"height":900},service_workers="block")
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url)
        page.locator("#monitor-search").fill("AAPL")
        page.locator("#monitor-body button").first.click()
        page.locator("#graphite-functions").get_by_text("Charts").click()
        panel=page.locator("#source-spread")
        panel.locator("summary").first.click()
        upload=panel.get_by_label("Permitted prices")
        def load(data):
            upload.set_input_files({"name":"sample.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
        load(packet)
        expect(panel).to_contain_text("2 of 5 comparable")
        assert panel.locator(".monitor-controls").bounding_box()["height"] < 105
        panel.get_by_label("Max delay").fill("5")
        expect(panel).to_contain_text("1 of 5 comparable")
        for state in ("Withdrawn","Late","Missing","Mismatch · currency","+100"):
            expect(panel).to_contain_text(state)
        panel.locator("tbody summary").first.click()
        expect(panel).to_contain_text("Published 2026-11-06")
        if width==1440 and len(sys.argv)>2:
            panel.evaluate("el=>el.scrollIntoView({block:'center'})")
            panel.screenshot(path=sys.argv[2])
        panel.get_by_label("Gaps only").check()
        expect(panel.locator("tbody tr")).to_have_count(4)
        panel.get_by_label("Known by UTC").fill("2026-11-02T20:01")
        expect(panel).to_contain_text("0 of 1 comparable")
        expect(panel).not_to_contain_text("Withdrawn")
        load(dict(packet,permitted=False))
        expect(panel).to_contain_text("permission")
        expect(panel.locator("table")).to_have_count(0)
        panel.get_by_text("Clear prices").click()
        expect(panel.locator('[role="status"]')).to_be_empty()
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(width,"basis, missing, late, withdrawal, known cutoff, filter, rights and clear passed",flush=True)
        page.close()
    browser.close()
