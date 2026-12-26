"""Identity projection in an earlier fixture or a local December 25 archive replay.

Run with --archive PATH to cross-check every exported key against the verified
December 25 site. Only its SEC association fields are read. Use a local URL
with the candidate interface and the new producer's dated directory reference.
"""
from argparse import ArgumentParser
import csv
from hashlib import sha256
import json
from pathlib import Path
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

parser = ArgumentParser(description=__doc__)
parser.add_argument("url")
parser.add_argument("--archive", type=Path)
parser.add_argument("--screenshots", type=Path)
args = parser.parse_args()
url = args.url.rstrip("/") + "/"
if urlsplit(url).hostname != "127.0.0.1" or urlsplit(url).scheme != "http":
    parser.error("Use a local HTTP report")
if args.screenshots:
    args.screenshots.mkdir(parents=True, exist_ok=True)


def indexed(lines):
    result = {(t, v): {"cik": c, "name": name, "sic": sic} for t, v, c, name, sic in lines}
    assert len(result) == len(lines)
    return result


if args.archive:
    manifest = json.loads((args.archive / "refresh.json").read_text())
    assert manifest["as_of"] == "2026-12-25"
    assert manifest["snapshot_id"] == "ef9e15bdc4956ffe110902e1a16c15936619fc7898cbc3fbdf1df49232f4bc74"
    with (args.archive / "index.csv").open(encoding="utf-8-sig", newline="") as f:
        current = sorted([r["ticker"], r["exchange"], r["cik"], r["issuer_name"].strip(), r["sic"] or None]
                         for r in csv.DictReader(f))
    digest = sha256(json.dumps(current, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
    assert digest == "f94127d7527cabb172364b84057055a580f2042cc16a14acf3eb063935a31930"
    before = indexed(json.loads(Path("research/sec_directory_history.json").read_text()))
    after = indexed(current)
    assert len(before) == 5819 and len(after) == 5804
    changes = {k for k in set(before) | set(after) if before.get(k) != after.get(k)}
    assert len(changes) == 28


def save(page, button):
    with page.expect_download() as pending:
        button.click()
    return json.loads(pending.value.path().read_bytes())


def exercise(page, width):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
    page.goto(url+"#identity", wait_until="domcontentloaded")
    panel = page.locator("#listing-comparison")
    panel.locator("summary").click(timeout=90000)
    control = panel.get_by_role("button", name="Published comparison")
    download = panel.get_by_role("button", name="Export comparison JSON")
    status = panel.get_by_role("status")
    if not args.archive:
        # The Nov 17 dated control predates both editions.
        expect(panel).to_contain_text("No comparable earlier edition")
        expect(control).to_have_count(0)
        expect(download).to_be_disabled()
        expect(panel.locator("table")).to_have_count(0)
        assert '"directory_reference":' not in page.content()
        assert not errors, errors
        return
    expect(panel.get_by_label("Earlier SEC crosswalk JSON")).to_be_hidden()
    expect(status).to_contain_text("1–20 of 28 matches", timeout=30000)
    expect(panel).to_contain_text("SEC EDGAR")
    expect(panel).to_contain_text("No delisting")
    expect(panel.locator("tbody tr")).to_have_count(20)
    summary = save(page, download)
    assert summary["selection"] == {"view": "Changes only", "query": "", "selected": 28, "available": 5819}
    assert summary["policy"] == "sec_issuers_v1"
    assert summary["later"]["fieldsSha256"] == digest
    assert {(r["ticker"],r["venue"]) for r in summary["rows"]} == changes
    review = panel.get_by_label("Review", exact=True)
    query = panel.get_by_label("Search both dates")
    for label, n in [("Name changed",10), ("SIC changed",3), ("Only earlier",15), ("Only later",0),
                     ("CIK changed",0)]:
        review.select_option(label)
        expect(panel.locator("tbody tr")).to_have_count(n)
        if not n:
            expect(download).to_be_disabled()
    review.select_option("All keys")
    result = save(page, download)
    assert len(result["rows"]) == len(before)
    assert len({(r["ticker"],r["venue"]) for r in result["rows"]}) == len(before)
    for r in result["rows"]:
        key = (r["ticker"], r["venue"])
        assert r["earlier"] == before.get(key) and r["later"] == after.get(key)
        assert bool(r["changes"]) == (key in changes)
    for term in ("Boundless Bio", "Serapha Bio", "1782303"):
        query.fill(term)
        expect(panel.locator("tbody tr")).to_have_count(1)
        expect(panel.locator("tbody a").first).to_have_attribute(
            "href", "https://www.sec.gov/edgar/browse/?CIK=0001782303")
        expect(panel.locator("tbody tr")).to_contain_text("Name changed")
    if args.screenshots:
        panel.screenshot(path=args.screenshots/f"directory-{width}.png")
    query.fill("WTM")
    expect(panel.locator("tbody tr")).to_contain_text("Only earlier")
    expect(panel.locator("tbody tr")).to_contain_text("Not observed")
    panel.get_by_role("button", name="Use local directory").click()
    expect(download).to_be_disabled()
    expect(panel.locator("tbody tr")).to_have_count(0)
    panel.get_by_label("Earlier SEC crosswalk JSON").set_input_files(
        {"name":"control.json","mimeType":"application/json","buffer":b"{}"})
    expect(status).to_contain_text("unfiltered SEC crosswalk")
    control.click()
    expect(status).to_contain_text("1–20 of 28 matches", timeout=30000)
    expect(query).to_have_value("")
    if width == 1440:
        def damage(route):
            response = route.fetch()
            marker = '["A","N","0001090872","AGILENT TECHNOLOGIES, INC.","3826"]'
            text = response.text()
            assert text.count(marker) == 1
            route.fulfill(response=response, body=text.replace(marker, marker.replace("AGILENT", "CHANGED")))
        page.route(url, damage)
        page.reload(wait_until="domcontentloaded")
        panel.locator("summary").click(timeout=90000)
        expect(status).to_contain_text("do not reconcile")
        expect(panel.locator("tbody tr")).to_have_count(0)
        expect(download).to_be_disabled()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors, errors


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in ((1440,320,390,1280,1920,2560,3440) if args.archive else (1440,390)):
        page = browser.new_page(viewport={"width":width, "height":1024}, service_workers="block")
        exercise(page, width)
        print(width, "5,819 exported keys, 28 differences and reset passed" if args.archive else
              "no future reference in dated fixture", flush=True)
        page.close()
    browser.close()
