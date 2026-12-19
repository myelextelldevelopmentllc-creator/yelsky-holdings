"""Exercise opt-in direct-link preview on synthetic decisions at a loopback site."""
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1":
    raise SystemExit("Loopback fixture only")


def party(i, name):
    return dict(kind="issuer", name=name, cik=f"{i:010d}")


focal = party(1, "Northline Systems")
records = []
for i, (name, kind, out) in enumerate([
    ("Pine River Transit", "supplies", True),
    ("Ridgeline Motors", "supplies", True),
    ("Beacon Materials", "supplies", False),
    ("Harbor Precision", "manufactures_for", False),
    ("Eastlake Components", "supplies", False),
    ("Evergreen Tooling", "supplies", True),
    ("Western Fleet", "supplies", True),
    ("Meridian Controls", "competes_with", True),
    ("Orchard Automation", "competes_with", False),
    ("Horizon Research", "owns", True),
    ("Excluded example", "competes_with", True),
], 2):
    other = party(i, name)
    records.append(dict(candidate_id=f"Synthetic-{i}", kind=kind, source=focal if out else other,
        target=other if out else focal, weight=.97, observed_at=f"2026-03-{i:02d}T12:00:00Z",
        reviewed_at="2026-04-01T12:00:00Z", decision="rejected" if i==12 else "confirmed",
        evidence_url=f"https://example.invalid/filing/{i}",evidence_label=f"Synthetic filing · Exhibit {i}",
        reviewer="Test analyst",note="Synthetic UI verification only"))
# Local timestamps fall a day later than the UTC reporting dates.
records[0].update(observed_at="2026-03-03T00:30:00+02:00",reviewed_at="2026-04-02T00:30:00+02:00")
ledger = dict(format="yelsky-disclosed-relationships-v1",decisions=records)

def contrast(node):
    # Canvas resolves both color-mix() and rgb() to sRGB channels.
    return node.evaluate("""el => {
      const ctx = document.createElement("canvas").getContext("2d");
      function luminance(color) {
        ctx.fillStyle = color;
        ctx.fillRect(0,0,1,1);
        const [r,g,b] = Array.from(ctx.getImageData(0,0,1,1).data, c => {
          const x = c / 255;
          return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
        });
        return .2126*r + .7152*g + .0722*b;
      }
      const style = getComputedStyle(el);
      const a = luminance(style.color), b = luminance(style.backgroundColor);
      return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    }""")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1280,1440,1920,2560,3440):
        page = browser.new_page(viewport={"width":width,"height":960},service_workers="block")
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.route("**/*",lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.goto(url+"#exposure",wait_until="domcontentloaded")
        page.locator("#exposure-import").set_input_files({"name":"synthetic.json","mimeType":"application/json",
                                                          "buffer":json.dumps(ledger).encode()})
        page.locator("#exposure-focal").select_option(focal["cik"])
        box = page.locator("#exposure-preview")
        expect(box).not_to_have_attribute("open","")
        expect(page.locator("#exposure-edges article")).to_have_count(10)
        box.locator("summary").click()
        expect(box.locator("[data-peers] button")).to_have_count(2)
        expect(box).not_to_contain_text("Excluded example")
        expect(box.locator("svg path[stroke-dasharray]")).to_have_count(7)
        expect(box).not_to_contain_text("97.00%")
        sheet = page.locator("#exposure-dependency")

        def share(name, amount):
            box.locator("table").get_by_role("button",name=name,exact=True).click()
            box.get_by_text("Open share worksheet",exact=True).click()
            for field, value in [
                ("Period start","2025-01-01"),("Period end","2025-12-31"),("Currency code","USD"),
                ("Reporting scope","Consolidated"),("Denominator basis","Net sales"),("Sales to buyer",amount),
                ("Part disclosed UTC","2026-03-22"),("Total disclosed UTC","2026-03-22"),
                ("Part source URL","https://example.invalid/part"),("Total source URL","https://example.invalid/total"),
                ("Part filing location","Illustration 5 · "+name),("Total filing location","Illustration 1"),
                ("Supplier revenue","1000000")
            ]:
                sheet.get_by_label(field,exact=True).fill(value)
            sheet.get_by_role("checkbox").check()
            sheet.get_by_text("Calculate reviewed share").click()
            sheet.get_by_text("Add share to preview").click()

        share("Pine River Transit","1000000")
        hundred = box.locator("button[aria-pressed=true]")
        expect(hundred).to_contain_text("100.00%")
        for theme in ("dark","light"):
            expect(page.locator("html")).to_have_attribute("data-theme",theme)
            assert contrast(hundred) >= 4.5
            assert contrast(box.locator("summary")) >= 4.5
            page.locator("#theme-toggle").click()
        box.get_by_text("Clear shares",exact=True).click()
        expect(sheet).to_be_empty()
        expect(box).not_to_contain_text("Illustration 5")
        expect(box.locator("svg path:not([stroke-dasharray])")).to_have_count(0)
        share("Ridgeline Motors","125000")
        share("Pine River Transit","325000")
        expect(box.locator("aside")).to_contain_text("32.50%")
        expect(box.locator("svg path:not([stroke-dasharray])")).to_have_count(2)
        expect(box).to_contain_text("SYNTHETIC DATA")
        box.get_by_label("Order by").select_option("share")
        expect(box.locator("tbody tr").first).to_contain_text("Pine River Transit")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not page.evaluate("JSON.stringify([localStorage,sessionStorage]).includes('Illustration 5')")
        if width in (1440,1920) and len(sys.argv)>2:
            box.evaluate("el => el.scrollIntoView({block:'start'})")
            bounds = box.bounding_box()
            assert bounds["height"] < 930
            page.screenshot(path=Path(sys.argv[2]+f"-{width}.png"),clip={
                "x":0,"y":max(0,bounds["y"]),"width":width,"height":bounds["height"]})
        box.get_by_label("Filter register").fill("orchard")
        expect(box.locator("tbody tr")).to_have_count(1)
        box.locator("[data-peers] button").last.click()
        expect(box.locator("aside")).to_contain_text("Competitor")
        expect(box.locator("aside")).not_to_contain_text("32.50%")
        box.get_by_label("Color and width").select_option("procurement")
        expect(box.locator("svg path[stroke-dasharray]")).to_have_count(7)
        box.get_by_label("Color and width").select_option("revenue")
        d = box.get_by_label("Preview through UTC")
        today = d.input_value()
        box.get_by_label("Filter register").fill("")
        d.fill("2026-04-01")
        box.locator("table").get_by_role("button",name="Pine River Transit",exact=True).click()
        expect(box.locator("aside")).to_contain_text("Reviewed 2026-04-01 UTC")
        d.fill("2026-03-31")
        expect(box.locator("table")).to_have_count(0)
        expect(page.locator("#exposure-edges")).to_be_empty()
        page.get_by_label("Review cutoff").select_option("now")
        expect(box.locator("svg path:not([stroke-dasharray])")).to_have_count(2)
        d.fill("2026-03-07")
        expect(box.locator("svg path:not([stroke-dasharray])")).to_have_count(0)
        expect(box.locator("[data-peers]")).to_have_count(0)
        d.fill("2026-03-02")
        expect(box.locator("aside")).to_contain_text("observed 2026-03-02 UTC")
        expect(box.locator("button[aria-pressed=true]")).to_contain_text("2026-03-02")
        expect(box.locator("tbody tr")).to_have_count(1)
        expect(box.locator("tbody tr")).to_contain_text("2026-03-02")
        d.fill(today)
        share("Pine River Transit","325000")
        expect(sheet).to_contain_text("Illustration 5")
        box.locator("summary").click()
        expect(sheet).to_be_empty()
        expect(box.locator("table")).to_have_count(0)
        box.locator("summary").click()
        expect(box.locator("svg path:not([stroke-dasharray])")).to_have_count(0)
        page.locator("#exposure-clear").click()
        expect(box.locator("table")).to_have_count(0)
        assert not errors,errors
        print(width,"default, direct links, peer lane, UTC, weights, contrast, inspector, register and private clearing passed",flush=True)
        page.close()
    browser.close()
