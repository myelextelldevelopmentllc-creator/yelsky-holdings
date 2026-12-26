"""Dated Companies House register lookup, switch, redaction and failure recovery on loopback."""
import argparse
import csv
import io
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

WIDTHS = (1440, 320, 390, 1280, 1920, 2560, 3440)
BASE = "https://find-and-update.company-information.service.gov.uk/company/"


def examine(browser, url, width, edition, captures):
    page = browser.new_page(viewport={"width": width, "height": 960}, service_workers="block")
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    mode = "foreign"

    def respond(route):
        req = route.request
        if req.url.startswith(url):
            return route.continue_()
        if not req.url.endswith("/uk-register"):
            return route.abort()
        headers = {"Access-Control-Allow-Origin": "*",
                   "Access-Control-Allow-Headers": "Authorization, Content-Type"}
        if req.method == "OPTIONS":
            return route.fulfill(status=204, headers=headers)
        data = req.post_data_json
        requests.append(data)
        if mode == "limited":
            return route.fulfill(status=429, headers=headers)
        if mode == "denied":
            return route.fulfill(status=403, headers=headers)
        if mode == "partial":
            reply = {"checked": 1797292800000}
            if data["action"] == "profile":
                reply["profile"] = {"id": data["value"], "name": "Local response control", "type": "ltd",
                                    "accountsTo": "2025-11-30", "lastAccounts": "2025-10-31"}
            else:
                reply.update(id=data["value"], total=None, charges=[{"number": 1, "status": "satisfied"}])
            return route.fulfill(json=reply, headers=headers)
        # The negative control must never become the selected company.
        return route.fulfill(json={"checked": 1797292800000, "profile": {
            "id": "00445790", "name": "Contradictory profile", "type": "ltd",
            "status": "active", "address": "PRIVATE"}}, headers=headers)

    page.route("**/*", respond)
    page.goto(url+"#identity", wait_until="domcontentloaded")
    host = page.locator("#uk-register")
    query = host.locator("#uk-query")
    lookup = host.get_by_role("button", name="Look up number", exact=True)
    dated = host.locator("#uk-dated-results")
    profile = host.locator("#uk-published-registers")
    export = dated.get_by_role("button", name="Export reviewed companies")

    def search(text):
        query.fill(text)
        query.press("Enter")

    def save(count):
        with page.expect_download() as result:
            export.click()
        raw = result.value.path().read_bytes().decode("utf-8-sig")
        assert "PRIVATE" not in raw and "Contradictory" not in raw and "Bearer" not in raw
        rows = list(csv.DictReader(io.StringIO(raw)))
        assert len(rows) == count and all(None not in row for row in rows)
        assert all(row["Register reviewed"] == edition for row in rows)
        return rows

    query.wait_for(timeout=90000)
    search("Tesco")
    if edition == "2026-12-26":
        expect(dated).to_contain_text("TESCO HOLDINGS LIMITED")
        expect(dated).to_contain_text("TESCO PLC")
        expect(dated).to_contain_text("outside private screen")
        text = save(2)
        assert [(x["Number"], x["Private form eligible"], x["Accounts filed"]) for x in text] == [
            ("00243011", "Yes", "2026-10-26"), ("00445790", "No", "")]
        assert text[0]["Total registered charges"] == "14"
        assert text[1]["Total registered charges"] == ""
        dated.get_by_role("button", name="Review 3 of 14").click()
        expect(profile.get_by_label("Company record")).to_have_value("00243011")
        expect(profile).to_contain_text("3 of 3 selected charges")
        search("ni656008")
        expect(profile.locator("table").first).to_be_hidden()
        expect(dated).to_contain_text("Dissolved 2024-03-12")
        expect(dated).not_to_contain_text("TESCO")
    else:
        expect(dated).to_have_count(0)
    search("08375332")
    if edition:
        expect(dated).to_contain_text("PINK SINK LTD")
        entry = save(1)[0]
        assert entry["Accounts to"] == "2026-03-31" and entry["Accounts filed"] == "2026-06-19"
        assert entry["Company profile"] == BASE+"08375332"
        assert entry["Filing history"] == BASE+"08375332/filing-history"
        assert entry["Charges"] == BASE+"08375332/charges"
        dated.get_by_role("button", name="Review 6 of 6").click()
        expect(profile.get_by_label("Company record")).to_have_value("08375332")
        expect(profile.get_by_label("Register reviewed")).to_have_value(edition)
        if captures:
            captures.mkdir(exist_ok=True, parents=True)
            query.evaluate("el => el.scrollIntoView({block:'start'})")
            page.screenshot(path=captures/f"uk-{edition}-{width}.png")
        search("03070191")
        expect(dated).to_contain_text("MOORLAND SITE SECURITY LIMITED")
        expect(dated).not_to_contain_text("PINK SINK")
        expect(profile.locator("table").first).to_be_hidden()
        search("00000000")
        expect(dated).to_have_count(0)
        expect(host.get_by_role("link", name="00000000 · Profile ↗")).to_have_attribute("href", BASE+"00000000")
    else:
        expect(dated).to_have_count(0)
        expect(host.get_by_role("link", name="08375332 · Profile ↗")).to_have_attribute("href", BASE+"08375332")
    assert not requests

    page.evaluate("localStorage.setItem('yelsky.quote.device', 'b'.repeat(64))")
    query.fill("08375332")
    lookup.click()
    expect(host).to_contain_text("Register unavailable")
    expect(host).not_to_contain_text("Contradictory profile")
    expect(host).not_to_contain_text("PRIVATE")
    if edition:
        expect(dated).to_contain_text("PINK SINK LTD")
    mode = "limited"
    lookup.click()
    expect(host).to_contain_text("Request limit reached")
    mode = "denied"
    lookup.click()
    expect(host.get_by_role("link", name="08375332 · Profile ↗")).to_have_attribute("href", BASE+"08375332")
    expect(host).not_to_contain_text("Request limit reached")
    mode = "partial"
    lookup.click()
    expect(host).to_contain_text("Conflicting dates")
    expect(host).not_to_contain_text("2025-11-30")
    expect(host).not_to_contain_text("2025-10-31")
    host.get_by_role("button", name="Registered charges", exact=True).click()
    charges = host.locator("#uk-charge-review")
    expect(charges).to_contain_text("1 returned · total unknown")
    expect(charges).to_contain_text("Partial coverage")
    expect(charges).to_contain_text("Charge · 1")
    expect(charges).not_to_contain_text("null")
    host.get_by_role("button", name="Clear search", exact=True).click()
    expect(charges).to_have_count(0)
    expect(dated).to_have_count(0)
    expect(query).to_have_value("")
    assert requests == [{"action": "profile", "value": "08375332"}]*4 + [
        {"action": "charges", "value": "08375332"}], requests
    assert not errors, errors
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    page.close()
    print(width, edition or "before review", "public selection, issuer switching, rejection and recovery passed", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--edition", choices=["2026-12-20", "2026-12-26"])
    parser.add_argument("--width", choices=WIDTHS, type=int)
    parser.add_argument("--captures", type=Path)
    args = parser.parse_args()
    if urlsplit(args.url).hostname != "127.0.0.1":
        raise SystemExit("A loopback report is required.")
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch()
        for width in ([args.width] if args.width else WIDTHS):
            examine(chromium, args.url.rstrip("/")+"/", width, args.edition, args.captures)
        chromium.close()
