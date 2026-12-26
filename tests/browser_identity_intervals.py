"""Replay two saved SEC report archives with this checkout's identity viewer.

PYTHONPATH=. python3 tests/browser_identity_intervals.py EARLIER.zip LATER.zip
Use verified-stage 17322828925 and 17860068200. No archive or private input
is committed. Chromium receives local bytes through intercepted requests only.
"""
from argparse import ArgumentParser
from contextlib import closing
import csv
from hashlib import sha256
import io
import json
from pathlib import Path
import shutil
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

from research.database import connect
from research.listing_history import audit_symbol


DIGESTS = ("791a76a0a761341753a9aa95e2a52a5b12fc844b896d6436bd1a040718429511",
           "3e2b91f9166df393ddd1cd72fc4981682ae231f15badea8fb1accb3139192b16")


def directory(archive):
    manifest = json.loads(archive.read("refresh.json"))
    rows = list(csv.DictReader(io.TextIOWrapper(archive.open("index.csv"), encoding="utf-8-sig")))
    assert len(rows) == manifest["symbols"]
    return manifest, rows


def history(directories, symbol):
    # Reconstruct two local report observations at their actual generation
    # timestamps. These are snapshot times, never legal validity boundaries.
    with closing(connect(":memory:")) as db:
        for manifest, rows in directories:
            stamp = manifest["generated_at_utc"]
            key = manifest["snapshot_id"]
            db.execute("INSERT INTO listing_snapshots VALUES(?,?,?,?,?,?,?)",
                       (key, stamp, "", "", manifest["ticker_map_sha256"], "", ""))
            for row in rows:
                if row["ticker"] != symbol:
                    continue
                db.execute("INSERT OR IGNORE INTO issuers VALUES (?,?,NULL,NULL,?)",
                           (row["cik"], row["issuer_name"], stamp))
                db.execute("INSERT INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)",
                           (key, symbol, row["exchange"], row["issuer_name"], "", "", "sec_issuer",
                            "reported", row["cik"], "index.csv"))
        return audit_symbol(db, as_of=stamp, ticker=symbol)


def open_report(browser, archive, errors):
    html = archive.read("index.html").decode()
    # The older archive predates the crosswalk. Replace only the viewer,
    # retaining each report's own metadata and unmodified public data assets.
    start = html.index("const GLEIF_REVIEW_KEY")
    end = html.index("/* Local review and display only.", start)
    script = Path("research/identity_review.js").read_text(encoding="utf-8")
    html = html[:start] + script + "\n" + html[end:]
    page = browser.new_page(viewport={"width": 1440, "height": 960}, service_workers="block")
    page.set_default_timeout(20000)
    page.on("pageerror", lambda error: errors.append(str(error)))

    def serve(route):
        url = urlsplit(route.request.url)
        path = url.path.lstrip("/")
        if url.netloc != "identity.invalid":
            route.abort()
        elif not path:
            route.fulfill(body=html, content_type="text/html; charset=utf-8")
        elif path in archive.namelist():
            route.fulfill(body=archive.read(path), content_type="text/css" if path.endswith(".css") else "application/json")
        else:
            route.abort()

    page.route("**/*", serve)
    page.goto("https://identity.invalid/#identity", wait_until="domcontentloaded")
    expect(page.locator("#entity-crosswalk")).to_be_visible(timeout=90000)
    return page


def upload(field, data):
    content = data if isinstance(data, bytes) else json.dumps(data).encode()
    field.set_input_files({"name": "review.json", "mimeType": "application/json", "buffer": content})


def export(page, button):
    with page.expect_download() as event:
        button.click()
    return json.loads(Path(event.value.path()).read_bytes())


def check(page, earlier, directories, screenshots):
    requests = []
    page.on("request", lambda req: requests.append(req.url))
    report = page.locator("#entity-crosswalk")
    mode = report.get_by_label("Issuer group")
    expect(report).to_contain_text("4464 of 4464 CIKs")
    mode.select_option("venues")
    expect(report).to_contain_text("5 of 4464 CIKs")
    expect(report.locator("tbody tr")).to_have_count(24)
    expect(report).to_contain_text("CMCSA")
    expect(report).to_contain_text("CCZ")
    mode.select_option("collisions")
    expect(report.get_by_text("Export crosswalk JSON")).to_be_disabled()
    report.get_by_text("Reset crosswalk").click()
    report.get_by_label("Crosswalk search").fill("1652044")
    expect(report.locator("tbody tr")).to_have_count(4)
    report.get_by_text("Reset crosswalk").click()
    panel = page.locator("#listing-comparison")
    panel.locator("summary").click()
    file = panel.get_by_label("Earlier SEC crosswalk JSON")
    search = panel.get_by_label("Search both dates")
    button = panel.get_by_text("Export comparison JSON")
    review = panel.get_by_label("Review", exact=True)
    upload(file, earlier)
    expect(panel).to_contain_text("1–20 of 28 matches")
    assert file.evaluate("input => input.files.length") == 1
    panel.get_by_text("Next keys").click()
    expect(panel.locator("tbody tr")).to_have_count(8)
    compared = export(page, button)
    assert len(compared["rows"]) == 28
    assert compared["earlier"]["snapshotId"] == directories[0][0]["snapshot_id"]
    assert compared["later"]["snapshotId"] == directories[1][0]["snapshot_id"]
    assert compared["earlier"]["fieldsSha256"] == "563ad8ee923136f6484399e5b1d8a9f7e398f3373ed97de80cb2d88dea92afbb"
    assert compared["later"]["fieldsSha256"] == "f94127d7527cabb172364b84057055a580f2042cc16a14acf3eb063935a31930"
    expect(panel).to_contain_text("563ad8ee9231")
    expect(panel).to_contain_text("f94127d7527c")
    for label, count in [("Name changed", 10), ("SIC changed", 3), ("Only earlier", 15),
                         ("Only later", 0), ("CIK changed", 0)]:
        review.select_option(label)
        expect(panel.locator("tbody tr")).to_have_count(count)
    review.select_option("All keys")
    expect(panel).to_contain_text("of 5819 matches")
    for term in ("Boundless Bio", "Serapha Bio", "1782303"):
        search.fill(term)
        expect(panel.locator("tbody tr")).to_have_count(1)
        expect(panel).to_contain_text("BOLD")
        expect(panel).to_contain_text("Name changed")
    assert len(export(page, button)["rows"]) == 1

    audit = page.locator("#listing-audit")
    audit.locator("summary").click()
    source = audit.get_by_label("Symbol audit JSON")
    day = audit.get_by_label("Through UTC")
    display = audit.get_by_label("Timeline view")
    download = audit.get_by_text("Export timeline JSON")
    names = history(directories, "BOLD")
    upload(source, names)
    expect(audit.locator("tbody tr")).to_have_count(2)
    expect(audit).to_contain_text("Name changed")
    assert source.evaluate("input => input.files.length") == 1
    display.select_option("intervals")
    for width in (1280, 1440, 1920, 2560, 3440):
        page.set_viewport_size({"width": width, "height": 960})
        expect(audit.locator("tbody tr")).to_have_count(2)
        expect(audit).to_contain_text("Serapha Bio")
        expect(panel).to_contain_text("Boundless Bio")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screenshots and width == 1440:
            audit.screenshot(path=screenshots / "identity-timeline.png")
            panel.screenshot(path=screenshots / "identity-comparison.png")
        print(width, "two SEC archives, name change and listing chronology passed", flush=True)

    day.fill("2026-12-19")
    expect(audit.locator("tbody tr")).to_have_count(1)
    expect(audit).not_to_contain_text("Serapha Bio")
    prefix = export(page, download)
    assert len(prefix["intervals"]) == len(prefix["observations"]) == 1
    assert "Serapha" not in json.dumps(prefix) and directories[1][0]["snapshot_id"] not in json.dumps(prefix)
    day.fill("2026-12-25")
    display.select_option("rows")
    upload(source, history(directories, "WTM"))
    expect(audit).to_contain_text("latest gap")
    assert export(page, download)["observations"][1]["status"] == "not_observed"

    # Deliberately mutate the later CIK for a possible-reuse control only.
    names["slots"][0]["timeline"][1]["observation"]["cik"] = 123
    upload(source, names)
    expect(audit).to_contain_text("possible ticker reuse")
    expect(audit).to_contain_text("0000000123")
    upload(source, b"{}")
    expect(audit).to_contain_text("Invalid symbol audit")
    expect(audit.locator("table")).to_have_count(0)
    expect(download).to_be_disabled()
    assert source.evaluate("input => input.files.length") == 0
    for invalid, message in [(dict(earlier, asOf="2026-12-26"), "distinct SEC crosswalk"),
                             (dict(earlier, selected=1), "unfiltered SEC crosswalk"),
                             (b"{", "Invalid crosswalk JSON"), (b"x" * 4194305, "4 MiB")]:
        upload(file, invalid)
        expect(panel.get_by_role("status")).to_contain_text(message)
        expect(button).to_be_disabled()
        expect(panel.locator("table")).to_have_count(0)
        expect(search).to_have_value("")
        assert file.evaluate("input => input.files.length") == 0

    # A late read from a superseded file cannot restore a cleared comparison.
    page.evaluate("""() => {
      const read=File.prototype.text;
      File.prototype.text=function(){
        File.prototype.text=read;
        return new Promise(resolve=>{window.resumeFile=async()=>resolve(await read.call(this));});
      };
    }""")
    upload(file, earlier)
    panel.get_by_text("Clear comparison").click()
    page.evaluate("async()=>{await window.resumeFile(); await new Promise(resolve=>requestAnimationFrame(resolve))}")
    expect(button).to_be_disabled()
    expect(panel.locator("table")).to_have_count(0)
    assert not requests, requests


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("earlier", type=Path)
    parser.add_argument("later", type=Path)
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    for file, expected in zip((args.earlier, args.later), DIGESTS):
        if sha256(file.read_bytes()).hexdigest() != expected:
            parser.error("Expected the specified SEC report archives in chronological order")
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    errors = []
    with ZipFile(args.earlier) as first, ZipFile(args.later) as second, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = open_report(browser, first, errors)
        earlier = export(page, page.get_by_text("Export crosswalk JSON"))
        assert (earlier["availableIssuers"], earlier["selected"]) == (4471, 5819)
        page.close()
        page = open_report(browser, second, errors)
        check(page, earlier, [directory(first), directory(second)], args.screenshots)
        browser.close()
    assert not errors, errors
    print("SEC comparison exports, timeline cutoff, reuse control and failed or cleared imports passed.")


if __name__ == "__main__":
    main()
