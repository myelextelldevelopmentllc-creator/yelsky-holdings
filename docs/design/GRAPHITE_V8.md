# Imperial Graphite V8 · desktop release review

[Assignment and paths](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132#issuecomment-7870964066) · #238 on `astra/private-company-screen` · previous head `791f1f2950d823d75aa392ab5872472522f98876` · base `07119672daf2c5ab6790446a2f717b5438494ffd`. The release ledger pins the resulting head. #249 carries the 528-row design coverage matrix. The two branches can be reviewed separately.

## Shared presentation

The prior Graphite shell used selection blue on primary functions, warm cream for both numbers and column labels and proportional navigation. YEL-UI-001, YEL-UI-002, YEL-UI-005, YEL-UI-007, YEL-UI-008, YEL-UI-009, YEL-UI-020 and YEL-UI-021 share the updated application styles in `research/design.css`. The existing command registry, data logic, routing, link groups, security selection, density setting, light appearance and analytical gestures remain intact.

| Role | Variables in the shared stylesheet | Values |
|---|---|---|
| Canvas, panels, headings, dividers | carbon, chrome, anthracite, border | #080809, #111113, #242429, #353339 |
| Principal selection, function strip, descriptors | field, toolbar, descriptor | #AA96C5, #382D48, #CC8D76 |
| Values, references, secondary selection, caution | chrome-text, steel, selected, brass | #E0DDD8, #829CB4, #34516A, #C4A36C |
| Up, down, candle bodies | gain, loss, body-up, body-down | #83B39A, #C38189, #174D32, #5B2028 |
| Low positive, low negative, wicks | positive, negative, wick-up, wick-down | #102C20, #351317, #668D74, #A15C65 |
| Control, gap, cell padding, state indicator, corner | control, gap, cell-y, cell-x, indicator, corner | 25, 3, 2, 7, 2, 1 CSS px |

Active primary actions have a weight and underline cue, with a matching text caret and focus outline. Disabled controls use dashed borders. Numeric rows use tabular figures. The light theme uses dark descriptors and aubergine selection to preserve contrast. No remote font or other dependency was added.

## Chromium evidence

Synthetic loopback fixture, 1440 × 900. Compare the same controls before and after. These are renderer samples only. Data access, financial calculations and visual signoff are separate checks.

| Surface | Before | After | Limits |
|---|---|---|---|
| Monitor | [before](v8/before/monitor-1440.png) | [after](v8/after/monitor-1440.png) | Common controls, coverage and source dates |
| Equity | [before](v8/before/equity-1440.png) | [after](v8/after/equity-1440.png) | Synthetic OHLC and filing inputs |
| Technical studies | [before](v8/before/price-1440.png) | [after](v8/after/price-1440.png) | Expanded chart, trailing study and inspector |
| Relationships | [before](v8/before/exposure-1440.png) | [after](v8/after/exposure-1440.png) | Existing surface, final owner review outstanding |
| Atlas | [before](v8/before/atlas-1440.png) | [after](v8/after/atlas-1440.png) | Existing geography, final owner review outstanding |
| Currency crosses | [before](v8/before/fx-1440.png) | [after](v8/after/fx-1440.png) | FX selector only. External frame deliberately blocked for tests. Native rates and a verified cross-rate matrix remain open. |
| Volatility | No surface on the base branch | [combined #250 fixture](v8/after/options-1440.png) | Two synthetic options verify the calculation table. No live chain or calibrated 3D surface is claimed. |

Font comparison at 1366 px used [DejaVu Sans Mono](v8/fonts/DejaVu-Sans-Mono.png), [Liberation Mono](v8/fonts/Liberation-Mono.png) and [DejaVu Sans Condensed](v8/fonts/DejaVu-Sans-Condensed.png). Cousine was unavailable locally. The two monospace samples used 706 and 704 px of navigation width. Both retained the 37 px toolbar. DejaVu Sans Mono is the desktop first choice, with Liberation Mono as fallback. Longer notes retain a proportional reading face. Samples show the same fictional SEC fixture.

## Validation and open work

Run `python3 tests/browser_financials.py --fixture PATH` and serve that directory on loopback. Pass its URL to `tests/browser_graphite_v8.py`. The test checks control fit, active and table label colors, contrast, command focus, keyboard escape, theme switching and page overflow. `tests/browser_institutional.py URL OUTPUT` adds rendered views, study checks, route switching and resizing.

Developer runs passed at 1280, 1366, 1440, 1920, 2560 and 3440 px plus a 960 CSS pixel reflow check. The latter tests the narrower layout available under magnification. Native browser zoom and assistive technology remain separate checks. Measured ratios were 7.51 to 1 on primary navigation, 5.62 to 1 on table headings and 9.47 to 1 on light-theme selection. On the combined fixture, navigation to a visible monitor row took 371–817 ms in single local runs. This excludes network latency and full publication size. The existing institutional suite exercised 17 routes and the price chart with its split panel and source display.

Independent release checks and exact commits belong in #132. This report does not confer independent acceptance on individual features. Prioritize actual cross-rate source coverage, complete derivatives inputs and owner review of the map and relationship surfaces before further visual adoption.
