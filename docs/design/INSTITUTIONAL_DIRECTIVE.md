# YELSKY — Master Institutional Terminal Design and Implementation Directive

## 1. Objective

Begin the coordinated transition of the existing YELSKY online web application into its intended institutional financial and global intelligence terminal.

The product owner has established a visual direction known as **Imperial Graphite**.

This is not another experimental redesign. The objective is to implement the established design direction faithfully throughout the application while continuing development of all existing and planned features.

The finished product should feel like a specialized professional workstation rather than a conventional consumer financial website.

## 2. Authoritative references

Current live application:

https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev/#desk

Repository:

https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings

Central coordination ledger:

https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/issues/132

Historical design baseline:

`docs/design/DESIGN_BASELINE.md`

Design baseline PR:

https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/103

Recover and reconcile these references against the current repository.

The five supplied YELSKY reference images are the primary visual implementation targets:

1. YELSKY Boeing Historical Price Terminal.png
2. Imperial Graphite Equity Intelligence Dashboard.png
3. YELSKY Supply Chain Exposure Dashboard.png
4. Global Macro Portfolio Risk Terminal.png
5. Imperial Graphite Global Intelligence Atlas.png

Study these images directly before beginning frontend implementation.

They represent the intended information density, panel arrangement, toolbar hierarchy, visual character, control placement and analytical presentation.

The images are illustrative design references, not evidence that the displayed data or features currently exist. Their numerical values, timestamps, source claims and asset relationships must not be copied into production.

Where reference-image colors conflict with the exact design tokens below, the tokens take precedence.

## 3. Current application assessment

The live application has established parts of the Graphite theme but has not yet achieved the intended institutional terminal design.

The existing Desk Overview and Research Terminal exhibit several areas requiring improvement:

- A persistent sidebar occupying substantial horizontal space.
- Oversized and uniformly purple function buttons.
- Large violet search fields.
- Repeated navigation between the sidebar and function bar.
- Excessive vertical space between contextual controls.
- Dashboard-style headings and introductory explanations.
- Large vertically stacked panels instead of coordinated analytical workspaces.
- Inconsistent component sizing and spacing.
- A predominantly monospaced presentation that requires typography refinement.

Preserve the working navigation, company selection, data tables, research tools, existing functionality and accepted backend systems.

Improve their presentation and organization rather than replacing functional implementations unnecessarily.

## 4. Development strategy

Do not pause the entire project for a comprehensive visual redesign.

Establish a shared frontend design foundation that existing and future features can inherit.

Separate responsibilities into:

- Shared design infrastructure.
- Terminal shell and navigation.
- Financial charting standards.
- Financial tables and analytical components.
- Module-specific workspaces.
- Geospatial design.
- Independent visual and functional acceptance.

Continue independently eligible backend development in parallel.

Every new frontend feature must comply with the established design system. Do not permit different developers to create inconsistent one-off interfaces.

Use the existing frontend architecture wherever practical. Do not introduce React, Vue, Angular or another major framework solely to implement this visual direction.

## 5. Design philosophy

YELSKY's permanent design philosophy is:

**Retro institutional computing with modern analytical capabilities.**

The interface must communicate precision, authority, sophistication, reliability and operational efficiency.

Study Bloomberg Terminal's design principles, particularly:

- Contextual toolbars.
- Stable function organization.
- Information density.
- Semantic use of color.
- Keyboard-driven workflows.
- Compact controls.
- Precise numerical alignment.
- Familiarity between analytical functions.

Research references:

https://www.bloomberg.com/ux

https://www.bloomberg.com/company/stories/how-bloomberg-terminal-ux-designers-conceal-complexity/

https://digitalcontentnext.org/blog/2017/05/15/bloombergs-customer-centric-design-ethos/

https://data.bloomberglp.com/professional/sites/10/Getting-Started-Guide-for-Students-English.pdf

Use these principles to develop an original YELSKY interface. Do not reproduce a visually indistinguishable Bloomberg interface or copy its proprietary fonts, software, branding or assets.

Avoid:

- Generic SaaS dashboard templates.
- Excessively rounded cards.
- Decorative gradients.
- Glassmorphism.
- Neon colors.
- Glowing charts.
- Excessive animations.
- Large promotional headings.
- Unnecessary badges.
- Repetitive explanatory text.
- Wasted screen space.

Every element must have an operational, analytical or navigational purpose.

## 6. Canonical Imperial Graphite palette

Implement a centralized semantic token system consumed by every application module.

### Foundation

| Role | Hex |
|---|---|
| Carbon Black, primary background | #080809 |
| Graphite, secondary background | #111113 |
| Anthracite, ordinary headers and inactive controls | #242429 |
| Graphite separators | #353339 |
| Warm Ivory, primary text | #E0DDD8 |
| Pewter, secondary text | #96939D |

### Identity and interaction

| Role | Hex |
|---|---|
| Imperial Violet, primary accent | #AA96C5 |
| Deep Aubergine, function toolbars | #382D48 |
| Silver Amethyst, field labels | #B9A9CC |
| Prussian Blue, selected views | #34516A |
| Steel Blue, navigable links | #829CB4 |
| Antique Brass, warnings and attention states | #C4A36C |

### Financial and analytical colors

| Role | Hex |
|---|---|
| Positive surface | #102C20 |
| Negative surface | #351317 |
| Positive financial text | #83B39A |
| Negative financial text | #C38189 |
| Bullish candlestick body | #174D32 |
| Bearish candlestick body | #5B2028 |
| Bullish candle wick and outline | #668D74 |
| Bearish candle wick and outline | #A15C65 |
| Positive graph node border | #315B43 |
| Negative graph node border | #70343D |
| Chart gridlines | #272729 |
| Relationship graph connections | #395454 |

### Positive intensity scale

#101D16, #102C20, #123D28, #174D32, #1D6040

### Negative intensity scale

#211315, #351317, #48191F, #5B2028, #702932

The positive colors must feel like rich British racing green. The negative colors must feel like deep oxblood and burgundy.

They must not be replaced with generic bright green or red interface colors.

Any necessary accessibility-driven palette adjustment must be documented and presented for approval rather than made silently.

## 7. Semantic use of color

This is one of the most important requirements.

The Imperial Violet accent must not be applied indiscriminately across the application.

Use Imperial Violet primarily for:

- Active entity selectors.
- Editable analytical parameters.
- Command input focus and important command actions.
- Selected geographical or analytical objects.
- Restrained brand identification.

Use Deep Aubergine for contextual function toolbars.

Use Anthracite and Graphite for ordinary panel headers, backgrounds and inactive controls.

Use Prussian Blue for selected tabs and active views.

Use Warm Ivory for ordinary financial information.

Use Steel Blue for navigable links and relationships.

Use Antique Brass for meaningful warnings, delayed data and designated analytical series.

Use green and red only when they encode meaningful signed movements or clearly defined analytical outcomes.

Do not assume that positive correlation, rising interest rates, higher exposure or greater magnitude is inherently good.

Distinguish missing, unavailable, estimated, inferred and stale information with labels or symbols, not color alone.

## 8. Global application shell redesign

The finished application should use a unified institutional terminal shell.

### First row: global navigation

Target organization:

- Authorized YELSKY text identifier.
- Compact primary module navigation.
- Universal command and security search.
- Function directory.
- Saved workspaces.
- Alerts and settings, where implemented.

Organize access to existing modules, including Terminal, Markets, Corporate, Global, Atlas, Quant, Risk and Brain, according to the canonical feature and route registry.

Do not create nonfunctional navigation items.

### Second row: contextual function toolbar

The toolbar should adapt to the current function.

Place:

- Current entity or analytical context on the left.
- Relevant actions and menus in the center.
- Current function name on the right.

Examples of contextual menus:

Actions, Peers, Studies, Compare, Analyze, Layers, Playback and Output.

### Third row: analytical parameters

Provide only the controls relevant to the current function:

- Date or observation period.
- Currency.
- Interval.
- Metric.
- View.
- Sorting.
- Filters.

### Main workspace

Maximize the area available for data, charts, maps, analysis and research.

### Status strip

Reserve a compact status area for:

- Data source.
- Observation date and time zone.
- Data freshness.
- Coverage.
- Environment or demonstration status where applicable.
- Necessary licensing attribution.
- Useful contextual help.

Do not display unsupported online, live or real-time status indicators.

## 9. Navigation and sidebar transition

The current sidebar should evolve into a compact contextual function directory.

It must not unnecessarily occupy a large portion of the viewport.

Provide:

- Expandable and collapsible navigation.
- Clear function mnemonics.
- Current module identification.
- Frequently used functions.
- Related research functions.
- Searchable function directory.
- Keyboard shortcuts.

At desktop resolutions, favor compact horizontal global navigation and context-specific side panels.

Allow users to collapse the navigation when concentrating on charts, maps or financial analysis.

Preserve access to every existing route.

Do not remove the existing sidebar until its replacement has demonstrated equivalent functional navigation.

Eliminate redundant controls only when their functionality is available through a reliable alternative.

## 10. Component sizing and typography

The target appearance is dense, structured and readable.

Initial implementation targets:

| Component | Target |
|---|---|
| Global navigation | 32–40px high |
| Contextual toolbar | 26–32px high |
| Standard button | 24–26px high |
| Editable field | 22–24px high |
| Compact table row | 18–22px high |
| Panel header | 22–26px high |
| Panel separation | 2–4px |
| Borders | 1px |
| Corners | 0–2px |

These are design targets and may be adjusted for readable display scaling and accessible hit areas.

Avoid oversized input fields and large button groups like those currently displayed in parts of the Research Terminal.

The final font remains subject to actual browser-rendered comparison.

Evaluate:

- Iosevka.
- Iosevka Aile.
- DejaVu Sans Mono.
- Roboto Condensed.
- Other appropriate openly licensed alternatives.

Use compact, technically refined typography.

Suggested sizes:

- Function titles: 14–15px.
- Controls and primary data: 13–14px.
- Secondary data: 12px.
- Chart axes: 11–12px.
- Standard line height: approximately 18px.

Use tabular numerical alignment. Right-align financial values and preserve decimal precision.

Do not force an exaggerated bitmap or retro font onto every interface element.

Test multiple screen resolutions and support user-adjustable density and zoom.

## 11. Desk and Market Monitor

Transform the existing Desk Overview into a genuine analytical workstation.

Avoid making the entire desk one long vertically scrolling page.

Use coordinated panels that show relevant available information:

- Market indices and benchmark observations.
- Issuer financial monitor.
- Watchlist.
- Recent filings and research events.
- Economic indicators.
- Sector performance.
- Global market intelligence.
- Relevant charts.

The central workspace should adapt to actual data availability.

Prioritize the current financial monitor because it already has a substantial working dataset.

Improve:

- Table row density.
- Numeric column alignment.
- Compact issuer identification.
- Search and sorting placement.
- Column width allocation.
- Pagination controls.
- Source and filing-date visibility.
- Linked navigation to the Research Terminal.

Do not fabricate market prices, changes or market breadth statistics merely to fill reference layouts.

When data is unavailable, display a compact and honest unavailable state.

## 12. Equity Intelligence workspace

Use Imperial Graphite Equity Intelligence Dashboard.png as the principal composition reference.

The desktop equity workspace should contain:

- Compact current-security selector.
- Contextual function toolbar.
- Company and security summary.
- Main interactive analytical chart.
- Function-specific navigation.
- Compact financial summary.
- Key financial metrics.
- Related securities or company relationships.
- Relevant filings, events and research.

Where data and rights permit, additional panels may include ownership, comparable companies, exposure and estimates.

Use the available viewport efficiently.

Do not require extensive vertical scrolling solely to move between closely related information.

Allow larger individual analytical panels to open in dedicated views.

Maintain the selected security across linked functions.

Preserve the original source evidence and issuer identity.

Do not display unsupported consensus estimates, ownership statistics or financial metrics.

## 13. Financial charting

Use YELSKY Boeing Historical Price Terminal.png as the primary historical-price chart reference.

This is a product-owner-approved design direction.

Reproduce the following characteristics faithfully:

- Carbon Black plotting area.
- Thin graphite gridlines.
- Rich racing-green bullish candles.
- Deep oxblood bearish candles.
- Matching, readable candle wicks and outlines.
- Subdued volume bars beneath the price plot.
- Antique Brass moving averages.
- Numerical axes aligned on the right.
- Compact price and observation summaries above the chart.
- Clearly visible selected time range.
- Compact interval and chart-type selectors.
- Thin current-price markers.
- Appropriate chart legends.
- Visible currency, observation date and data status.

Provide actual working interactions where supported:

- Candlestick, OHLC, line and area views.
- Crosshairs.
- Tooltips.
- Pan and zoom.
- Time-range selection.
- Interval selection.
- Relevant technical studies.
- Comparison series.
- Expanded chart views.

Extend the same design language to financial statements, yield curves, economic indicators, portfolio performance, drawdowns, factor analysis and other quantitative visualizations.

Do not introduce bright, glowing or generic third-party chart themes.

Where third-party embedded charts cannot legally or technically be restyled, preserve provider attribution and functionality and document the visual exception. Do not disguise the provider or circumvent its restrictions.

Financial correctness takes precedence over matching an illustrative chart.

## 14. Supply Chain and Exposure Intelligence

Use YELSKY Supply Chain Exposure Dashboard.png as the preliminary composition reference.

The intended arrangement includes:

- Compact contextual filters above the analysis.
- Central focal company.
- Upstream counterparties on the left.
- Downstream counterparties on the right.
- Related companies and comparables.
- Muted relationship lines.
- Exposure summary.
- Coverage metrics.
- Relationship data-state indicators.
- Integrated detailed table.
- Compact evidence legend.

Use racing green and oxblood according to a defined analytical metric.

Do not assign colors randomly.

Distinguish reported, estimated, inferred, unknown and missing relationships through explicit indicators and appropriate source references.

Avoid fabricating bilateral relationships, dollar exposures or coverage statistics.

Preserve graph and table alternatives.

The visual direction is established, but the exact final layout requires a rendered product-owner review.

## 15. Global Macro and Portfolio Risk

Use Global Macro Portfolio Risk Terminal.png as a composition reference.

Build an organized multi-panel environment that can accommodate:

- Global market indices.
- Sovereign yields.
- Economic indicators.
- Growth, inflation and monetary policy charts.
- Portfolio exposure.
- Portfolio risk metrics.
- Drawdown analysis.
- Correlation matrices.
- Stress analysis.

The visual system should use consistent panel heights, narrow gaps and aligned headers.

Use color according to the meaning of each metric.

Do not color a correlation coefficient green merely because it is positive, or consider an unfavorable risk metric positive because its numerical value increased.

Unavailable calculations, data licensing restrictions and portfolio input requirements must remain explicit.

The image represents the intended organization, not a requirement to fabricate or prematurely implement unavailable data.

## 16. Atlas, maps and globes

Atlas is not visually finalized.

Use Imperial Graphite Global Intelligence Atlas.png as an exploratory reference, not an approved final production design.

Preserve the established direction:

- Near-black graphite land.
- Deep petroleum-blue oceans.
- Understated country and regional borders.
- Restrained geographical labels.
- Compact technical asset symbols.
- Thin, directional movement and trade lines.
- Collapsible layer management.
- Integrated geographical data tables.
- Compact selected-asset inspection.
- Historical observation controls.

Explore high-quality institutional 2D maps and realistic 3D globes.

Avoid:

- Gaming-style Earth rendering.
- Glowing routes.
- Neon markers.
- Decorative planetary effects.
- Large floating consumer-style map cards.
- Excessive labels at global zoom levels.

Maintain truthful geography, coordinates, asset observations, headings and timestamps.

Do not use the generated map imagery as a geographical dataset.

Build reusable map styling and interaction foundations without prematurely finalizing the cartographic identity.

Do not introduce multiple redundant map engines or mandatory paid services.

The final Atlas palette, globe rendering, asset symbols, layer-panel layout and map appearance require additional owner approval.

## 17. Brain and other analytical modules

Every existing and future analytical function must inherit the shared design system.

Brain should feel native to YELSKY rather than like an unrelated generic chatbot.

Prioritize structured research outputs, source references, evidence inspection, linked analytical entities and compact interaction controls.

Apply the same design principles to screening, valuation, watchlists, investment journals, corporate intelligence, quantitative research and research documents.

Do not recreate the design system independently inside each module.

## 18. Loading, unavailable and error states

The application must remain visually coherent when some datasets or providers are unavailable.

Improve the initial loading experience so that the terminal shell is rendered promptly, followed by progressively populated functional panels where practical.

Avoid making the entire application appear blank while waiting for the full dataset.

Implement clear, compact states for:

- Loading.
- Empty selections.
- Missing observations.
- Stale data.
- Rights-restricted data.
- Provider unavailability.
- Invalid analytical parameters.
- Request errors.

Do not hide meaningful evidence limitations merely to make the interface look complete.

A feature is not complete simply because its visual shell exists.

## 19. Workspace behavior

Develop the workstation toward:

- Resizable analytical panels.
- Configurable panel arrangements.
- Dockable or independently expandable workspaces.
- Persistent user layout preferences.
- Linked entity selections.
- Synchronized dates where analytically appropriate.
- Keyboard navigation.
- Desktop and ultrawide layouts.

Evaluate compatibility with the current architecture and browser constraints.

Implement these capabilities incrementally without destabilizing existing accepted work.

The application remains an online web application using GitHub and Cloudflare. Do not introduce a separate desktop-only application requirement.

## 20. Branding restrictions

The official YELSKY logo and final wordmark design are not approved.

Do not adopt any previously generated candlestick, industrial, globe or geometric logo concepts.

Preserve authorized existing branding or use a simple text identifier until the product owner approves the final logo.

Do not redesign or replace the favicon under this assignment without authorization.

## 21. Permanent shared design infrastructure

Create or reconcile a canonical set of:

- Semantic CSS design tokens.
- Typography standards.
- Layout and spacing tokens.
- Reusable toolbar components.
- Reusable compact input controls.
- Tab and selection styles.
- Financial table components.
- Chart configuration standards.
- Status and provenance components.
- Loading, empty and error states.
- Geospatial styling foundations.
- Visual regression references.

Avoid unnecessary new dependencies.

Use the existing component and stylesheet architecture wherever possible.

Optional tools such as Figma, Penpot or Storybook may be used if useful and authorized, but they are not prerequisites for completing the work.

Actual browser-rendered components are the final acceptance target.

## 22. Implementation sequence

### Wave 1 — Shared design foundation

Reconcile the existing Graphite tokens, shared CSS, reusable controls, typography and global layout.

Establish a single canonical implementation rather than overlapping theme files.

### Wave 2 — Terminal shell

Refine navigation, command search, contextual toolbars, function selection, information density and status strips.

Preserve all existing routes and working interactions.

### Wave 3 — Representative reference workspace

Implement the Equity Intelligence and Historical Price workspaces to demonstrate the shared design system against the supplied references.

Use permitted actual data or explicitly labeled test fixtures.

Obtain visual approval before broad rollout.

### Wave 4 — Working analytical modules

Apply the approved component system to Desk Overview, financial statements, screening, watchlists, macro, risk, valuation and other existing modules.

### Wave 5 — Graph and geospatial refinement

Develop Exposure and Atlas prototypes using the shared terminal shell while preserving their unresolved visual decisions.

### Wave 6 — Global consistency and regression acceptance

Audit every existing route and remove legacy visual inconsistencies, preserving functional behavior and data integrity.

Continue independent feature development throughout these waves.

## 23. Centralized factory coordination

Operate under the existing YELSKY centralized development factory.

Before any source implementation:

1. Inspect current main, active branches, open PRs and Issue #132.
2. Reconcile the design baseline against actual current code.
3. Identify existing feature IDs, owners and file reservations.
4. Establish exact implementation scope and noncollision.
5. Use isolated qualified branches and authorized execution profiles.
6. Include comprehensive acceptance tests.
7. Submit work for independent verification.
8. Verify current-main compatibility and authorized CI when applicable.
9. Record actual results and blockers in Issue #132.
10. Preserve the product owner's final merge authority.

Reuse existing qualified owners rather than creating competing implementations.

Do not reopen completed assignments, redispatch accepted work or interfere with current SEC and other data-provider acceptance tracks.

Do not treat this design directive as automatic source-write authorization outside existing reservations.

Management should coordinate with the Chief Architect to establish the smallest practical nonoverlapping assignments.

## 24. Visual acceptance

Require actual before-and-after browser screenshots for each representative workspace.

Test at minimum:

- 1280 × 800.
- 1440 × 900.
- 1920 × 1080.
- 2560 × 1440.
- 3440 × 1440.

Validate:

- Approved semantic colors.
- Actual rendered typography.
- Numerical alignment.
- Control placement.
- Panel spacing.
- Readable chart axes.
- Appropriate data states.
- Navigation and command behavior.
- Keyboard focus.
- Accessibility and zoom.
- Browser rendering performance.
- Existing route and functionality preservation.

At normal desktop zoom, essential analytical controls should remain visible without unnecessary scrolling.

Do not accept a generic dark dashboard simply because its primary accent is purple.

Compare the actual rendered work directly against the supplied YELSKY design references.

Where implementation differs, identify the reason and obtain approval for material design deviations.

Do not use generated screenshots as implementation evidence.

## 25. Release restrictions

Maintain zero paid API expenditure and zero unauthorized owner expenditure.

Preserve all security, licensing, source attribution, data correctness, Cloudflare ownership and independent acceptance requirements.

No automatic merges.

No automatic deployment.

No unauthorized hosted CI.

No removal of working functionality.

No fabricated data or acceptance evidence.

No unapproved logo.

No final adoption of unapproved map or globe designs.

The product owner retains final release authority.

## 26. Immediate Management deliverables

Begin with actual evidence, not another broad strategy document.

Return:

1. A concise current-main frontend assessment.
2. A current-versus-target visual discrepancy list.
3. The existing and proposed shared component boundaries.
4. Exact feature IDs and file reservations.
5. The first independently executable design-foundation assignment.
6. The planned representative reference workspace.
7. Independent acceptance ownership.
8. Clear identification of unresolved dependencies.

Record the campaign in Issue #132 and immediately continue eligible work under the existing authorized development process.

The final objective is a fully coherent, functional and refined YELSKY institutional intelligence terminal that faithfully realizes the product owner's established design direction without delaying unrelated analytical development.

# YELSKY — Mandatory Design Rejection Standards

Append this directive to the Master Institutional Terminal Design and Implementation Directive.

## Prohibited visual design practices

1. Do not create a generic SaaS dashboard.
2. Do not use neon green, neon red, bright purple or excessive saturation.
3. Do not use decorative gradients, glowing borders or glassmorphism.
4. Do not use heavily rounded cards, buttons or input fields.
5. Do not use excessive padding, margins or whitespace.
6. Do not use oversized headings or promotional slogans within analytical workspaces.
7. Do not introduce unnecessary animations or transitions.
8. Do not use decorative icons without functional purpose.
9. Do not use excessive shadows or floating cards.
10. Do not introduce inconsistent design styles between modules.

## Prohibited color practices

11. Do not use Imperial Violet on every button, heading, border or panel.
12. Do not randomly assign colors to analytical information.
13. Do not use generic success and error colors instead of the approved analytical palette.
14. Do not confuse selected, editable, disabled and navigable elements.
15. Do not use color as the sole indicator of financial movements or data states.
16. Do not alter the approved palette without documenting the reason and obtaining approval.

## Prohibited layout practices

17. Do not force every analytical function into a vertically scrolling dashboard.
18. Do not permanently dedicate excessive screen space to navigation.
19. Do not duplicate the same navigation controls in multiple locations without purpose.
20. Do not use equal-sized buttons when their content and importance differ.
21. Do not separate analytical controls from the data they affect.
22. Do not make users navigate through unnecessary intermediate pages.
23. Do not place frequently used actions unnecessarily deep inside menus.
24. Do not sacrifice usable chart or map space for decorative information.
25. Do not display empty panels merely to fill the layout.

## Prohibited typography practices

26. Do not mix unrelated typefaces throughout the platform.
27. Do not use thin, futuristic or decorative fonts.
28. Do not use excessive uppercase text outside appropriate function labels and mnemonics.
29. Do not use inconsistent numerical precision or alignment.
30. Do not make text unreadably small to achieve artificial information density.
31. Do not force monospace typography where a compact proportional typeface would provide better readability.

## Prohibited analytical visualization practices

32. Do not use glowing or unnecessarily thick chart lines.
33. Do not use bright candlestick colors or generic chart themes.
34. Do not assign green and red to metrics without meaningful signed or directional interpretations.
35. Do not use misleading scales, invalid financial calculations or decorative chart distortions.
36. Do not obscure dates, units, sources or data freshness information.
37. Do not fabricate financial values, relationships, asset positions or analytical results.
38. Do not present demonstration data as actual observations.

## Prohibited map and globe practices

39. Do not create a gaming-style globe.
40. Do not use neon geographical boundaries or illuminated shipping routes.
41. Do not flood the map with overlapping markers and labels.
42. Do not use large consumer-style map pins for every asset category.
43. Do not use generated world maps as authoritative geographical data.
44. Do not finalize the Atlas visual identity without product-owner approval.

## Prohibited development practices

45. Do not create independent visual themes for separate modules.
46. Do not introduce unnecessary frontend frameworks or dependencies.
47. Do not rewrite accepted functionality solely for cosmetic purposes.
48. Do not adopt any unapproved YELSKY logo concepts.
49. Do not copy proprietary interface assets or reproduce another platform's exact appearance.
50. Do not claim visual completion without actual browser-rendered evidence.
51. Do not approve visually inconsistent implementations.
52. Do not delay unrelated backend development because a visual decision remains unresolved.
53. Do not merge or deploy without the required product-owner authorization.

Any implementation violating these principles must be corrected before receiving final visual acceptance.

The goal is not simply to produce an attractive dark website. The goal is to establish a cohesive, precise, professional institutional intelligence workstation.
