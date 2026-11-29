# YELSKY — Imperial Graphite design baseline v0.2

Decision date: 2026-11-29. Status: user-approved visual direction; exact implementation and accessibility validation pending. This is a design-phase reference, not authorization to rewrite the production frontend or change current development priorities. Preserve the latest Master Blueprint and feature registry. This document supersedes earlier navy/gold and neon-violet visual proposals only.

## Philosophy
Retro institutional computing with modern analytical capability. Inspired by Bloomberg's information density, stable function grammar, contextual controls and semantic color use, without copying proprietary artwork, fonts or branding. Luxury through precision, restraint and legibility; not decorative effects. No neon, glow, gratuitous gradients, oversized SaaS cards, broad whitespace, or unnecessary rounding. Maintain user-adjustable density and scale.

## Palette
| Semantic role | Hex |
|---|---|
| Carbon black / canvas | #080809 |
| Graphite / panel | #111113 |
| Anthracite / ordinary headers and inactive controls | #242429 |
| Separators | #353339 |
| Imperial violet / editable fields, entity and command input | #AA96C5 |
| Aubergine / function toolbar | #382D48 |
| Silver amethyst / field labels | #B9A9CC |
| Prussian blue / selected tabs | #34516A |
| Steel blue / links and secondary series | #829CB4 |
| Antique brass / warnings, delayed data and distinct indicator series (context and labels must distinguish) | #C4A36C |
| Warm ivory / primary data | #E0DDD8 |
| Pewter / secondary text | #96939D |
| Racing green / positive node default | #102C20 |
| Oxblood / negative node default | #351317 |
| Positive text | #83B39A |
| Negative text | #C38189 |
| Positive candle fill | #174D32 |
| Negative candle fill | #5B2028 |
| Positive candle wick and outline | #668D74 |
| Negative candle wick and outline | #A15C65 |
| Positive node outline | #315B43 |
| Negative node outline | #70343D |
| Chart gridlines | #272729 |
| Muted relationship edges | #395454 |

Positive intensity (marginal to strong): #101D16, #102C20, #123D28, #174D32, #1D6040.
Negative intensity (marginal to strong): #211315, #351317, #48191F, #5B2028, #702932.
Neutral #242429; explicitly distinguish missing/unknown from zero with a label or pattern. Use signed values, labels, or shapes in addition to color. Map intensity to the selected metric using documented thresholds and a legend; never imply a good/bad outcome where the metric does not support that interpretation. Violet is not a universal decoration; ordinary headers and data remain neutral. Use dark text on violet-filled inputs.

## Terminal grammar
Top left: entity/security and command context. Top center: function-specific menus (Peers, Actions, Studies, Compare, Output as relevant). Top right: function name. Next rows: current context, dates/as-of, editable parameters, chart/table selection, sort and filters, grouped near the affected data. Main area: analysis. Bottom: legends, data provenance, coverage, status and help. Use numbered or discoverable shortcuts, keyboard navigation, explicit focus and mouse compatibility. Proposed command conventions must be reconciled against existing routes; do not present unimplemented commands as functional. Tiled, dockable, resizable workspaces; consistent entity selection across linked panels. Character-cell alignment for dense text/tables; flexible plotting areas for charts, maps and graphs.

## Typography and components
Test Iosevka and Iosevka Aile, DejaVu Sans Mono, Roboto Condensed and relevant open licensed alternatives with actual data and global scripts. Exact font is not approved; verify license and fallback coverage. Use tabular numeric figures and right alignment. Proposed sizes: toolbar 14px, title 15px, labels and data 13px, secondary text 12px, axes 11–12px, default line height 18px. Buttons 24–26px, fields 22–24px, rows 18–22px, corners 0–2px, gaps 1–4px, 1px borders. These are test targets, not rigid limits; support readable zoom and adequate hit areas. Selection is a defined contrasting rectangle; keyboard focus visible. Shadows only if functional. Gradients only for quantitative encoding.

## Approved chart direction
Historical Price: compact toolbar and quote summary; time range, interval and chart type controls directly above plot; right-hand numerical axis; subtle thin grid; rich green and oxblood candle bodies with lighter outlines/wicks; matching subdued volume bars below; neutral off-white line chart; dark green area fill only when semantically appropriate; antique brass moving average; distinct price marker; status strip and timestamp, currency, interval, source and freshness. Toggle candlestick/line/area and studies. Synthetic prototype values are not live market data. No decorative animation or glow. Additional representative chart families: revenue and operating income bars, relative performance comparisons, sovereign yield curves, diverging sector performance bars. Choose series colors for identity rather than imply polarity; use line styles and legends as redundant cues. Validate scale, axis/label bounds, dates, gaps, splits/adjustments and data availability. Chart controls, hover/crosshair, keyboard access, loading and missing data need implementation tests.

## Exposure graph direction
Focal entity centered, upstream suppliers left, downstream customers right, comparable entities below; compact contextual toolbar and sorting/filtering above. Deep green/oxblood nodes according to selected metric, neutral for missing or neutral data as distinguished by labels, muted teal edges, restrained violet focal outline, visible legend, evidence and as-of dates. Historical Boeing screenshot informed layout; do not copy or redistribute proprietary source screenshots without permission. No fabricated relationships or inferred coverage displayed as fact.

## Design-phase gates
1. Audit current frontend, existing routes, components and data contracts; reconcile this baseline with the latest canonical registry. Do not change backend architecture solely for visual preferences.
2. Establish a versioned semantic token source and a component catalog in the existing stack. Penpot (preferred free/open-source) or Figma (optional) for exploration; Storybook or equivalent isolated component harness if compatible. No paid APIs or required paid design subscriptions.
3. Prototype five screens: terminal/market monitor, equity intelligence (including historical price), exposure graph, Atlas, Brain. Add dense financial tables, full interaction states and accessible focus.
4. Compare rendered prototypes at laptop, desktop and ultrawide sizes; test lightness contrast, color-vision deficiencies, zoom, keyboard navigation, non-Latin scripts, chart semantics and performance. Meet appropriate accessibility requirements before approval; dark fills are not sufficient alone.
5. User review and visual sign-off; version tokens and design decisions, then implement incrementally with visual regression and functional tests. Maintain all existing workflows and data integrity; use mock fixtures clearly labeled.
6. Extend approved components to remaining modules, avoiding separate one-off themes. Update documentation and feature status only with implementation evidence.

## Sources for later verification
User-provided Bloomberg supply-chain screenshot and 2026-11-29 Yelsky design conversation (approved chart and palette direction). Earlier research leads: Bloomberg UX (https://www.bloomberg.com/ux), Bloomberg Getting Started Guide (https://data.bloomberglp.com/professional/sites/10/Getting-Started-Guide-for-Students-English.pdf), Digital Content Next interview (https://digitalcontentnext.org/blog/2017/05/15/bloombergs-customer-centric-design-ethos/), Bloomberg article on concealing complexity (https://www.bloomberg.com/company/stories/how-bloomberg-terminal-ux-designers-conceal-complexity/; previously reported access restriction). These are reference leads, not independently reverified in this save operation. Original Yelsky design recommendations are distinct from Bloomberg specifications.

## Current scope
Documentation only. No production code, data sources, dependencies, feature IDs or schedules changed. Exact font, chart library, component framework and quantitative scales remain open pending audit and testing.
