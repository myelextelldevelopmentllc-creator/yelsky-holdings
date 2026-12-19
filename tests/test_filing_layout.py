"""Graphite filing geometry, exercised by browser_terminal on a loopback SEC fixture."""


def check_filing_layout(browser, root, port, screenshots):
    import json
    from browser_financials import fixture
    from playwright.sync_api import expect

    folder = root / "issuers"
    folder.mkdir()
    fixture(folder)
    # The fixture's free-form accessions (e.g. fixture-2021) correctly fail
    # receipt validation. Use SEC-shaped identifiers only on this loopback copy.
    history = folder / "index-financials" / "0000320193.json"
    packet = json.loads(history.read_text())
    for year in packet["history"]:
        for proof in year["evidence"].values():
            proof["accession"] = f'0000320193-{year["period_end"][2:4]}-000001'
    history.write_text(json.dumps(packet))
    url = f"http://127.0.0.1:{port}/issuers/"
    page = browser.new_page(viewport={"width": 1440, "height": 960}, service_workers="block")
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    page.goto(url)
    page.locator("#monitor-search").fill("AAPL")
    page.locator("#monitor-body button").first.click()
    filing = page.locator("#terminal-filing")
    receipt = filing.locator(":scope > section").first
    source = receipt.locator("a").first
    expect(source).to_be_visible()
    link = source.get_attribute("href")
    assert link.startswith("https://www.sec.gov/Archives/edgar/data/320193/")
    panel = filing.locator("#issuer-accounts")
    summary = panel.locator("summary").first
    for width in (1280, 1440, 1920, 2560, 3440):
        page.set_viewport_size({"width": width, "height": 960})
        for expanded in (False, True):
            if expanded:
                summary.click()
                expect(panel).to_contain_text("6 eligible fiscal ends")
            expect(panel).to_have_js_property("open", expanded)
            share = receipt.bounding_box()
            accounts = panel.bounding_box()
            heading = filing.locator(":scope > h2").bounding_box()
            assert share["x"] >= heading["x"] + heading["width"] - 1, (width, share, heading)
            assert accounts["y"] >= share["y"] + share["height"] - 1, (width, share, accounts)
            assert abs(accounts["x"] - heading["x"]) < 1
            assert abs(accounts["x"] + accounts["width"] - share["x"] - share["width"]) < 1
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            expect(source).to_have_attribute("href", link)
            assert source.evaluate("""a => {
                a.scrollIntoView({block:"center"});
                const r=a.getClientRects()[0];
                return a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            }"""), width
        if screenshots:
            filing.screenshot(path=str(screenshots / f"Filing-{width}.png"))
        summary.click()
        print(width, "Graphite filing, source hit test and annual accounts bounds passed")
    assert not errors, errors
    page.close()
