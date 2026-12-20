"""Exercise the opt-in shell against the same published fixture and browser as the legacy checks."""
import json
from pathlib import Path

from playwright.sync_api import expect


def check_empty_link_group(browser, url):
    fresh = browser.new_page()
    try:
        fresh.goto(url)
        fresh.wait_for_function("window.yelskyReportReady === true")
        fresh.locator("#shell-switch").click()
        fresh.locator("#shell-inspect").click()
        fresh.locator("#shell-inspector-group").select_option("A")
        fresh.keyboard.press("Control+k")
        query = fresh.locator("#terminal-command-query")
        query.fill("AAPL DES")
        query.press("Enter")
        expect(fresh.locator("#shell-evidence")).to_contain_text("Select a company")
        fresh.locator("#shell-research-group").select_option("A")
        expect(fresh.locator("#terminal-selected")).to_contain_text("AAPL")
        evidence = fresh.locator("#shell-evidence")
        expect(evidence).to_contain_text("$120.00")

        def field(label, value):
            expect(evidence.locator("dt").filter(has_text=label).locator("xpath=following-sibling::dd[1]")).to_have_text(value)

        field("Report cutoff (date only)", "2026-11-15")
        field("Filed (date only)", "2026-11-01")
        field("Units", "USD")
        field("Eligibility rule", "Legacy annual US-GAAP facts: eligible from the calendar day after filing")
        field("Public availability timestamp", "Unavailable")
        field("First known locally timestamp", "Unavailable")
        field("Historical replay", "Not verified by this published snapshot")

        # Missing daily close must not inherit the issuer's annual period or currency.
        fresh.locator("#shell-metric").select_option("close")
        expect(evidence.locator(".shell-observation")).to_have_text("Unavailable")
        for label in ("Source", "Price date", "Units", "Price basis",
                      "Public availability timestamp", "First known locally timestamp"):
            field(label, "Unavailable")
        field("Report cutoff (date only)", "2026-11-15")
        field("Eligibility rule", "Unadjusted USD daily close, 1–7 calendar days before report cutoff; not an intraday or execution quote")
        fresh.locator("#shell-metric").select_option("revenue")
        field("Units", "USD")
        shell_snapshot = fresh.locator("#terminal-snapshot").inner_text()
        fresh.locator("#shell-switch").click()
        expect(fresh.locator("#terminal-snapshot")).to_have_text(shell_snapshot, use_inner_text=True)
    finally:
        fresh.close()


def check_inspector_provenance(browser, url):
    # Mutate only the local synthetic report served to a fresh browser context.
    # The normal fixture and classic parity checks remain unchanged.
    base_quote = {"close": 12.5, "currency": "USD", "as_of": "2026-11-14",
                  "source": "Synthetic fixture", "adjustment_policy": "unadjusted"}
    unavailable = "Unavailable"
    currency_error = "Unsupported or missing quote currency; USD-only inspector"
    quote_date_error = "Invalid, missing or future quote date; observation unavailable"
    quote_age_error = "Daily close must be 1–7 calendar days before report cutoff; observation unavailable"
    quote_basis_error = "Unsupported or missing quote adjustment; unadjusted daily close required"
    filing_error = "Filing date conflicts with annual eligibility; observation unavailable"
    period_error = "Invalid, missing or future financial period; observation unavailable"
    cutoff_error = "Invalid or missing report cutoff; observation unavailable"
    cases = [
        ({}, {}, "close", "$12.50", "USD per share", "Synthetic fixture", "Unadjusted close", "Published USD close"),
        *[(identity, {}, "close", unavailable, unavailable, unavailable, unavailable, "Quote does not match selected issuer")
          for identity in ({"ticker": "MSFT"}, {"symbol": "MSFT"}, {"cik": "0000789019"}, {"exchange": "OTHER"})],
        ({"currency": "EUR"}, {}, "close", unavailable, unavailable, unavailable, unavailable, currency_error),
        ({"currency": None}, {}, "close", unavailable, unavailable, unavailable, unavailable, currency_error),
        *[({"adjustment_policy": policy}, {}, "close", unavailable, unavailable, unavailable, unavailable, quote_basis_error)
          for policy in ("unknown", "split", "total_return", "constructor", None, "UNADJUSTED", "unadjusted ")],
        ({"source": None}, {}, "close", "$12.50", "USD per share", unavailable, "Unadjusted close", "USD close; quote evidence incomplete"),
        *[({"as_of": day}, {}, "close", unavailable, unavailable, unavailable, unavailable, quote_date_error)
          for day in ("not-a-date", "2026-02-30", "2026-11-16", "2026-11-1", "0000-01-01", None)],
        *[({"as_of": day}, {}, "close", unavailable, unavailable, unavailable, unavailable, quote_age_error)
          for day in ("2026-11-15", "2026-11-07", "2024-02-29")],
        ({"as_of": "2026-11-08"}, {}, "close", "$12.50", "USD per share", "Synthetic fixture", "Unadjusted close", "Published USD close"),
        ({"as_of": "2024-02-29"}, {"cutoff": "2024-03-01"}, "close", "$12.50", "USD per share", "Synthetic fixture", "Unadjusted close", "Published USD close"),
        ({"as_of": "2025-12-31"}, {"cutoff": "2026-01-01"}, "close", "$12.50", "USD per share", "Synthetic fixture", "Unadjusted close", "Published USD close"),
        *[({"as_of": day}, {"cutoff": "2026-02-06"}, "close", unavailable, unavailable, unavailable, unavailable, quote_age_error)
          for day in ("2026-02-06", "2026-01-28")],
        ({"as_of": "2026-02-05", "adjustment_policy": "total_return"}, {"cutoff": "2026-02-06"}, "close",
         unavailable, unavailable, unavailable, unavailable, quote_basis_error),
        *[({"close": amount}, {}, "close", unavailable, unavailable, unavailable, unavailable, "Invalid daily close")
          for amount in (0, -12.5)],
        *[({"close": amount}, {}, "close", unavailable, unavailable, unavailable, unavailable, "No value in this report")
          for amount in (None, True, "12.5")],
        ({}, {"cutoff": "2026-02-30"}, "close", unavailable, unavailable, unavailable, unavailable, cutoff_error),
        ({}, {"proof": None}, "revenue", "$120.00", "USD", unavailable, None, "Reported annual value; filing evidence incomplete"),
        ({}, {"filed": None}, "revenue", "$120.00", "USD", unavailable, None, "Reported annual value; filing evidence incomplete"),
        *[({}, {"filed": day}, "revenue", unavailable, unavailable, unavailable, None, filing_error)
          for day in ("2026-11-15", "2026-11-16", "2026-02-30", "2020-01-01")],
        *[({}, {"period": day}, "revenue", unavailable, unavailable, unavailable, None, period_error)
          for day in ("2026-11-16", "2026-02-30", None)],
        ({}, {"filed": "2026-11-14"}, "revenue", "$120.00", "USD", "SEC companyfacts", None, "Reported annual value with filing evidence"),
        *[({}, {"accession": value}, "revenue", "$120.00", "USD", unavailable, None,
           "Reported annual value; filing evidence incomplete")
          for value in ("NOT-AN-ACCESSION", "000032019326000001", "0000320193-26-00001",
                        "0000000000-26-000001", "0000320193-26-000000", " 0000320193-26-000001", None)],
        ({}, {"accession": "0001193125-26-000001"}, "revenue", "$120.00", "USD", "SEC companyfacts", None,
         "Reported annual value with filing evidence"),
        *[({}, {"tag": value}, "revenue", "$120.00", "USD", unavailable, None,
           "Reported annual value; filing evidence incomplete") for value in ("Assets", "Revenues ", None)],
        ({}, {"tag": "SalesRevenueNet"}, "revenue", "$120.00", "USD", "SEC companyfacts", None,
         "Reported annual value with filing evidence"),
    ]
    for quote_patch, annual_patch, metric, observation, units, source, basis, status in cases:
        quote = {**base_quote, **quote_patch}
        fresh = browser.new_page()
        try:
            def fixture(route):
                response = route.fetch()
                html = response.text()
                start = html.index("const report=") + len("const report=")
                data, consumed = json.JSONDecoder().raw_decode(html[start:])
                row = next(item for item in data["rows"] if item["ticker"] == "AAPL")
                row["market_price"] = quote
                # The shared research fixture intentionally uses placeholder accession IDs.
                # Supply canonical synthetic metadata for this test only; never relabel
                # the original fixture's placeholder as complete evidence.
                row["evidence"]["revenue"]["accession"] = "0000320193-26-000001"
                for key in ("accession", "tag"):
                    if key in annual_patch:
                        row["evidence"]["revenue"][key] = annual_patch[key]
                if "cutoff" in annual_patch:
                    data["as_of"] = annual_patch["cutoff"]
                if "period" in annual_patch:
                    row["period_end"] = annual_patch["period"]
                if "proof" in annual_patch:
                    row.setdefault("evidence", {}).pop("revenue", None)
                if "filed" in annual_patch:
                    row["evidence"]["revenue"]["filed"] = annual_patch["filed"]
                payload = json.dumps(data, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
                route.fulfill(response=response, body=html[:start] + payload + html[start + consumed:])
            fresh.route(url.split("#", 1)[0], fixture)
            fresh.goto(url)
            fresh.wait_for_function("window.yelskyReportReady === true")
            fresh.locator("#shell-switch").click()
            fresh.keyboard.press("Control+k")
            query = fresh.locator("#terminal-command-query")
            query.fill("AAPL DES")
            query.press("Enter")
            fresh.locator("#shell-inspect").click()
            fresh.locator("#shell-inspect-selection").click()
            fresh.locator("#shell-metric").select_option(metric)
            evidence = fresh.locator("#shell-evidence")
            expect(evidence.locator(".shell-observation")).to_have_text(observation)

            def field(label, value):
                expect(evidence.locator("dt").filter(has_text=label).locator("xpath=following-sibling::dd[1]")).to_have_text(value)

            field("Observation status", status)
            field("Units", units)
            field("Source", source)
            cutoff = annual_patch.get("cutoff", "2026-11-15")
            field("Report cutoff (date only)", unavailable if cutoff == "2026-02-30" else cutoff)
            field("Public availability timestamp", "Unavailable")
            field("First known locally timestamp", "Unavailable")
            if metric == "close":
                field("Price date", quote["as_of"] if observation == "$12.50" else unavailable)
                field("Price basis", basis)
                field("Eligibility rule", "Unadjusted USD daily close, 1–7 calendar days before report cutoff; not an intraday or execution quote")
            elif observation == unavailable or "proof" in annual_patch:
                for label in ("SEC tag", "Filed (date only)", "Accession"):
                    field(label, unavailable)
            else:
                if "filed" in annual_patch:
                    field("Filed (date only)", annual_patch["filed"] or unavailable)
                if "accession" in annual_patch:
                    field("Accession", annual_patch["accession"] if source == "SEC companyfacts" else unavailable)
                if "tag" in annual_patch:
                    field("SEC tag", annual_patch["tag"] if source == "SEC companyfacts" else unavailable)
                if source == "SEC companyfacts":
                    field("Filing verification", "Supplied metadata passes validation; original filing and issuer binding not independently verified")
                else:
                    field("Filing verification", "Incomplete or invalid filing metadata; original filing not independently verified")
        finally:
            fresh.close()


def check_terminal_shell(page, contract, screenshots):
    check_empty_link_group(page.context.browser, page.url)
    check_inspector_provenance(page.context.browser, page.url)
    def command(text):
        page.keyboard.press("Control+k")
        query = page.locator("#terminal-command-query")
        query.fill(text)
        expect(page.locator("#terminal-command-results [aria-selected=true]")).to_be_visible()
        query.press("Enter")
        expect(page.locator("#terminal-command")).to_be_hidden()

    def idea_csv():
        with page.expect_download() as download:
            page.get_by_role("button", name="Export idea journal CSV").click()
        return Path(download.value.path()).read_bytes()

    def legacy_records():
        return page.evaluate("""() => Object.fromEntries(Object.entries(localStorage)
          .filter(([key]) => !key.startsWith('yelsky.shell.v1.')))""")

    def shelf(opened):
        details = page.locator("#shell-navigation")
        if details.evaluate("node => node.open") != opened:
            details.locator("summary").click()

    expect(page.locator("#shell-tools")).to_be_hidden()
    classic_csv = idea_csv()
    classic_records = legacy_records()
    page.locator("#shell-switch").click()
    expect(page.locator("[data-terminal-panel=ideas]")).to_be_visible()
    assert idea_csv() == classic_csv
    assert legacy_records() == classic_records

    for route, definition in contract["routes"].items():
        page.evaluate("route => location.hash = route", route)
        expect(page.locator('[data-route="' + route + '"]')).to_have_attribute("aria-current", "page")
        expect(page.locator("[data-workspace]:visible")).to_have_count(1)
        expect(page.locator('[data-workspace="' + definition["legacy_workspace"] + '"]')).to_be_visible()
    for alias, route in contract["aliases"].items():
        page.evaluate("alias => location.hash = alias", alias)
        expect(page.locator('[data-route="' + route + '"]')).to_have_attribute("aria-current", "page")

    command("DES")
    for tab in contract["terminal_tabs"]:
        button = page.locator('[data-terminal-tab="' + tab + '"]')
        if not button.is_visible():
            page.locator(".terminal-toolbox summary").click()
        button.click()
        expect(page.locator("[data-terminal-panel]:visible")).to_have_count(1)
        expect(page.locator('[data-terminal-panel="' + tab + '"]')).to_be_visible()

    page.keyboard.press("Control+k")
    query = page.locator("#terminal-command-query")
    query.fill("no-such-function-or-company")
    expect(page.locator("#terminal-command-results")).to_contain_text("No matching")
    query.fill("")
    options = page.locator("#terminal-command-results [role=option]")
    expect(options).not_to_have_count(0)
    assert options.count() > 1, f"Expected multiple function options after clearing search, got {options.count()}"
    first = query.get_attribute("aria-activedescendant")
    assert first == options.nth(0).get_attribute("id"), f"First option was not active: {first}"
    query.press("ArrowDown")
    expect(query).to_have_attribute("aria-activedescendant", options.nth(1).get_attribute("id"))
    query.press("ArrowUp")
    expect(query).to_have_attribute("aria-activedescendant", first)
    query.press("Escape")

    command("AAPL US EQUITY FA")
    expect(page.locator("#terminal-filing")).to_be_visible()
    expect(page.locator("#terminal-filing")).to_contain_text("42")
    page.locator("#shell-research-group").select_option("A")
    page.locator("#shell-inspect").click()
    evidence = page.locator("#shell-evidence")
    expect(evidence).to_contain_text("AAPL")
    expect(evidence).to_contain_text("$120.00")
    expect(evidence).to_contain_text("Revenues")
    expect(evidence).to_contain_text("2026-11-01")
    expect(evidence).to_contain_text("Reported annual value; filing evidence incomplete")
    expect(evidence).to_contain_text("original filing not independently verified")
    command("MSFT DES")
    expect(evidence).to_contain_text("AAPL")
    page.locator("#shell-inspector-group").select_option("A")
    expect(evidence).to_contain_text("MSFT")
    expect(evidence.locator(".shell-observation")).to_have_text("Unavailable")
    page.go_back()
    expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
    expect(page.locator("#terminal-filing")).to_be_visible()
    page.go_forward()
    expect(page.locator("#terminal-selected")).to_contain_text("MSFT")
    expect(page.locator("#terminal-snapshot")).to_be_visible()
    expect(evidence).to_contain_text("MSFT")

    page.locator("#shell-research-group").select_option("B")
    command("AAPL FA")
    expect(evidence).to_contain_text("MSFT")
    page.locator("#shell-inspector-group").select_option("B")
    expect(evidence).to_contain_text("AAPL")
    page.locator("#shell-metric").select_option("close")
    expect(evidence.locator(".shell-observation")).to_have_text("Unavailable")
    shelf(True)
    page.locator("#shell-pin-function").click()
    page.locator("#shell-pin-company").click()
    page.locator("#shell-pin-company").click()
    expect(page.locator("#shell-pins li")).to_have_count(2)
    page.locator("#shell-template-name").fill("Filing desk")
    page.locator("#shell-save-workspace button").click()
    shelf(False)
    page.locator("#shell-research-group").select_option("A")
    expect(page.locator("#terminal-selected")).to_contain_text("MSFT")
    page.locator("#shell-brain").click()
    expect(page.locator("#brain-company")).to_contain_text("MSFT")
    shelf(True)
    page.locator("#shell-templates").get_by_role("button", name="Filing desk", exact=True).click()
    expect(page.locator("#terminal-filing")).to_be_visible()
    expect(page.locator("#terminal-selected")).to_contain_text("AAPL")
    expect(page.locator("#shell-research-group")).to_have_value("B")
    expect(page.locator("#shell-metric")).to_have_value("close")
    expect(page.locator("#shell-recent")).to_contain_text("MSFT")
    page.reload()
    page.wait_for_function("window.yelskyReportReady === true")
    expect(page.locator("#shell-tools")).to_be_visible()
    expect(page.locator("#terminal-filing")).to_be_visible()
    expect(evidence).to_contain_text("AAPL")
    shelf(True)
    expect(page.locator("#shell-pins li")).to_have_count(2)
    page.locator("#shell-pins").get_by_role("button", name="Research terminal · AAPL", exact=False).first.click()
    expect(page.locator("#terminal-snapshot")).to_be_visible()
    page.locator("#shell-templates").get_by_role("button", name="Remove Filing desk").click()
    expect(page.locator("#shell-templates")).to_contain_text("None saved")
    shelf(False)

    page.get_by_role("button", name="Open financial models", exact=True).click()
    page.get_by_role("tab", name="Assumptions & forecast", exact=True).click()
    shares = page.get_by_label("Verified diluted shares, millions", exact=True)
    shares.fill("17")
    command("NEWS")
    page.go_back()
    expect(shares).to_be_visible()
    expect(shares).to_have_value("17")
    records = legacy_records()
    page.locator("#shell-switch").click()
    expect(shares).to_have_value("17")
    assert records == legacy_records()
    page.locator("#shell-switch").click()
    expect(shares).to_have_value("17")
    command("SET")
    page.emulate_media(color_scheme="dark")
    page.locator("#terminal-theme").select_option("system")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    page.emulate_media(color_scheme="light")
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    page.locator("#terminal-theme").select_option("dark")
    command("AAPL DES")
    page.locator("#shell-metric").select_option("revenue")
    expect(page.locator("#terminal-snapshot")).to_contain_text("AAPL")
    for width in (1440, 320, 390):
        page.set_viewport_size({"width": width, "height": 900})
        expect(evidence).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
        if screenshots:
            page.evaluate("window.scrollTo(0, 0)")
            page.screenshot(path=screenshots / f"Terminal-2-Fictional-{width}.png")
    mobile_nav = page.locator("#shell-mobile-nav")
    expect(page.locator("[data-route=universe]")).to_be_hidden()
    mobile_nav.click()
    expect(page.locator("[data-route=universe]")).to_be_visible()
    mobile_nav.press("Escape")
    expect(mobile_nav).to_be_focused()
    expect(page.locator("[data-route=universe]")).to_be_hidden()
    mobile_nav.click()
    page.locator("[data-route=universe]").click()
    expect(page.locator("#view-universe")).to_be_visible()
    expect(mobile_nav).to_have_attribute("aria-expanded", "false")
    page.set_viewport_size({"width": 1440, "height": 1000})
    command("PORT")
    expect(page.locator("#terminal-portfolio-table")).to_contain_text("980")
    command("IDEAS")
    assert idea_csv() == classic_csv
    page.locator("#shell-switch").click()
    page.reload()
    page.wait_for_function("window.yelskyReportReady === true")
    expect(page.locator("#shell-tools")).to_be_hidden()
    expect(page.locator("#view-terminal")).to_be_visible()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")

