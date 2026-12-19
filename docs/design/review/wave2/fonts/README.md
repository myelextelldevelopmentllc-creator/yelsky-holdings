# Typography comparison

Chromium on Linux with [PR 234](https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/pull/234) at `3f84f29`. The first column shows the current synthetic monitor. The three tests use temporary browser styles, increase small context labels and selected secondary text to 12px, and use the existing muted color for the decorative footer separator. No fonts, palette changes or alternate styles shipped. Figures retain their original stack. The navigation bar measured 37px and no document overflow was detected in any of the 20 views.

I recommend the second column for owner consideration. The condensed proportional face leaves space between navigation and search while making the research-link label easier to read. Using mono for all text leaves less space for navigation at 1440. The proportional Liberation Sans fallback changed the rendering of the appearance control. Chromium confirmed the displayed face for each first function button. Iosevka, Iosevka Aile and Roboto Condensed were unavailable on this machine and remain unevaluated.

A separate spot check at 1440 × 900 found a 1.61 to 1 contrast ratio for the decorative footer separator. This was the only low-contrast item found among sampled visible direct text nodes on solid backgrounds in the default dark layout. The check omitted SVG, transparency, image backgrounds and disabled controls. It cannot establish accessibility compliance.

| Size | Current | DejaVu Sans Condensed, larger labels | Liberation Sans | DejaVu Sans Mono |
|---|---|---|---|---|
| 1280 × 800 | [Current](current-1280.png) | [Compact](compact-1280.png) | [Proportional](proportional-1280.png) | [Mono](mono-1280.png) |
| 1440 × 900 | [Current](current-1440.png) | [Compact](compact-1440.png) | [Proportional](proportional-1440.png) | [Mono](mono-1440.png) |
| 1920 × 1080 | [Current](current-1920.png) | [Compact](compact-1920.png) | [Proportional](proportional-1920.png) | [Mono](mono-1920.png) |
| 2560 × 1440 | [Current](current-2560.png) | [Compact](compact-2560.png) | [Proportional](proportional-2560.png) | [Mono](mono-2560.png) |
| 3440 × 1440 | [Current](current-3440.png) | [Compact](compact-3440.png) | [Proportional](proportional-3440.png) | [Mono](mono-3440.png) |
