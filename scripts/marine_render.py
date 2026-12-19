"""Verify the official anonymous map widget configuration without copying positions."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page()
    response=page.goto("https://getshyppy.com/vessel-widget",wait_until="domcontentloaded")
    print("Widget",response.status,flush=True)
    page.wait_for_timeout(3500)
    print("Widget controls",page.locator("input,textarea,code,pre").evaluate_all("els=>els.map(x=>[x.tagName,x.id,x.placeholder,x.type])")[:12],flush=True)
    for el in page.locator("textarea,code,pre").all():
        value=el.evaluate("e=>e.value||e.textContent").strip()
        if value.startswith(("<iframe","<div","<script")) and 'getshyppy.com' in value:
            print("Widget template",value[:540],flush=True)
    browser.close()
