# Desktop command directory

Ctrl K then ? shows the function directory. Type ? GP to filter the codes. MON, SPLC and GP also resolve HOME, EXPOSURE and CHART. MACRO targets official series in the published SEC workspace. Use the arrow keys or Page Up and Page Down to move, Enter to open and Escape to close. Optional <GO> suffix is accepted.

Use CIK 320193 FA or TICKER@EXCHANGE GP. Venue text must match the report. Multiple exact securities require a choice. A CIK can describe several securities. Broader text searches return at most 40 securities with a count. @pins, @recent and @saved filter the existing browser lists. Workspace restore uses the original saved layout and ignores missing securities.

YEL-CORE-014 concerns published SEC rows only. YEL-UI-002, YEL-UI-003, YEL-UI-017, YEL-UI-020 and YEL-UI-021 have partial desktop coverage. The test visits every current workspace route and Terminal tab. Full workflow parity, broader identifiers and assistive technology review remain open. YEL-UI-023 covers function and issuer pins in one browser including duplicate handling, other open windows, reload, removal and preserving legacy keys. This meets the registry's browser option pending independent QA. It makes no cross-device claim. YEL-UI-024 covers recent issuer recall. Unsaved model drafts and longer histories still need verification.

Run `node tests/test_command_directory.cjs` and `python3 tests/browser_command_directory.py http://127.0.0.1:PORT/` against a loopback browser_financials fixture. The optional second argument saves the [desktop capture](design/review/command-directory.png). All issuer examples in this test are synthetic.

## Open published data from the keyboard

In the SEC workspace use Ctrl K, enter a code and press Enter. Use ? WDI for World Bank country profiles. ? RATES, ? LABOR, ? ENERGY, ? PRICES, ? HOUSING and ? ENV open the corresponding published US indicator group. MACRO shows all official series. MACRO followed by a group code also works. The prefix avoids taking over plain ticker searches.

Focus moves to the requested panel. Switching between loaded US groups reuses the public response. The expanded comparison opens where supported. WDI leaves an active private selection alone. These commands do not send identifiers, upload files, grant access or request private diagnostics.

Run tests/browser_published_commands.py with the loopback fixture URL. An optional second argument supplies the public checked/series receipt for testing with the archived desktop site.
