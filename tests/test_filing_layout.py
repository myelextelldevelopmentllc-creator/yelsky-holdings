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

    # Isolate the arithmetic case in a separate tab with fictional receipts.
    # Keep the six-year filing layout fixture and previous checks unchanged.
    packet["history"] = []
    for year, assets, equity in ((2026, 120, 60), (2025, 80, 40)):
        tags = {"revenue":"Revenues", "net_income":"NetIncomeLoss",
                "assets":"Assets", "equity":"StockholdersEquity",
                "cash":"CashAndCashEquivalentsAtCarryingValue","debt_current":"LongTermDebtCurrent",
                "debt_noncurrent":"LongTermDebtNoncurrent"}
        packet["history"].append({
            "period_end": f"{year}-09-30",
            "values": dict(revenue=200, net_income=12, assets=assets, equity=equity,
                           cash=12, debt_current=6 if year==2026 else 2, debt_noncurrent=18),
            "evidence": {key: dict(tag=tag, filed=f"{year}-11-01",
                                    accession=f"0000320193-{year%100:02}-000001")
                         for key, tag in tags.items()}
        })
    page = browser.new_page(viewport={"width":1280,"height":960}, service_workers="block")
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    page.route(url+"index-financials/0000320193.json", lambda r: r.fulfill(json=packet))
    page.goto(url)
    page.locator("#monitor-search").fill("AAPL")
    page.locator("#monitor-body button").first.click()
    panel = page.locator("#issuer-accounts")
    panel.locator("summary").first.click()
    expect(panel).to_contain_text("2 eligible fiscal ends")
    panel.get_by_role("combobox", name="Statement", exact=True).select_option(label="ROE drivers")
    cutoff = panel.get_by_label("Filings before")
    for width in (1280,1440,1920,2560,3440):
        page.set_viewport_size({"width":width,"height":960})
        cutoff.fill("2026-11-02")
        expect(panel.get_by_role("status")).to_contain_text("2 eligible fiscal ends")
        cells = panel.locator("tbody tr").first.locator(":scope > td")
        for i, value in enumerate(["2026-09-30","6","2","2","12","24"]):
            expect(cells.nth(i)).to_have_text(value)
        panel.get_by_text("Six SEC inputs", exact=True).click()
        expect(panel.locator("a")).to_have_count(6)
        receipts = panel.locator("details").filter(has=page.get_by_text("Six SEC inputs", exact=True))
        expect(receipts.locator("tbody tr")).to_have_count(6)
        expect(receipts.locator("tbody tr").first.locator("td")).to_have_count(4)
        expect(panel.locator("a").last).to_have_attribute("href",
            "https://www.sec.gov/Archives/edgar/data/320193/000032019325000001/0000320193-25-000001-index.htm")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if screenshots:
            panel.screenshot(path=str(screenshots / f"Returns-{width}.png"))
        cutoff.fill("2026-11-01")
        expect(panel.locator("a")).to_have_count(0)
        expect(panel).to_contain_text("No comparable opening year")
        expect(panel).not_to_contain_text("2026-09-30")
        print(width, "DuPont returns, evidence and filing cutoff passed", flush=True)
        view=panel.get_by_role("combobox", name="Statement", exact=True)
        view.select_option(label="Long-term debt")
        cutoff.fill("2026-11-02")
        debt_cells=panel.locator("tbody tr").first.locator(":scope > td")
        for i, value in enumerate(["2026-09-30","6","18","24","+4","12","0.4"]):
            expect(debt_cells.nth(i)).to_have_text(value)
        panel.get_by_text("SEC inputs · 4", exact=True).first.click()
        debt = panel.locator("details").filter(has=page.get_by_text("SEC inputs · 4", exact=True))
        expect(debt.locator("tbody tr")).to_have_count(8)
        expect(panel.locator("a").first).to_have_attribute("href",
            "https://www.sec.gov/Archives/edgar/data/320193/000032019326000001/0000320193-26-000001-index.htm")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        cutoff.fill("2026-11-01")
        expect(debt_cells.nth(0)).to_have_text("2025-09-30")
        expect(debt_cells.nth(4)).to_have_text("—")
        expect(panel.locator('a[href*="000032019326000001"]')).to_have_count(0)
        view.select_option(label="ROE drivers")
        print(width, "Long-term debt, adjacent-year change and receipt cutoff passed", flush=True)
    assert not errors, errors
    page.close()
