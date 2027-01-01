# YEL-UI-001 and YEL-UI-008 · Monitor row density

Isolated owner proposal on 00766d38603583bd1a67efdfa0e2fa9e8fe60a05. A later ID-specific padding declaration overrode the compact table rule. Only compact Monitor cell padding changes. The button, keyboard behavior, type size and saved preference remain unchanged.

Use a disposable checkout at the base. Copy audit_monitor_density.py under scripts. Use the original stylesheet when generating the local test fixture. Keep the proposed CSS in a separate temporary checkout or copy.

```sh
python3 -B tests/browser_financials.py --fixture "$scratch/report"
mkdir -p "$scratch/research"
cp research/design.css "$scratch/research/"
git apply --no-index --directory="$scratch" "$review_dir/monitor-density.patch"
python3 -B scripts/audit_monitor_density.py "$scratch/report" "$scratch/research/design.css" "$scratch/results"
```

Use a new relative scratch path inside the disposable checkout. The harness serves assets in memory and blocks all nonlocal requests. Chromium measured 25 → 21 → 25 pixels in the proposed row, 26.5 → 18.5 → 26.5 pixels in the header and a constant 13-pixel data font at all seven widths. Compact settings survived reload. The baseline stayed at 25 pixels. No page or console errors or network escapes were observed. Synthetic UI evidence only.
