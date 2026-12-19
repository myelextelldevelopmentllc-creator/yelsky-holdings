# Port and terminal activity

YEL-ATLAS-017, YEL-ATLAS-018, YEL-ATLAS-019, YEL-ATLAS-021, YEL-ATLAS-022, YEL-ATLAS-023 and YEL-ATLAS-024 use Ports. Group by port, terminal and cargo (LNG, Oil, Container, Bulk or Other). Use tonnes, or TEU for Container only. Supply infrastructure, reported owner or null, arrivals, departures, sampled arrivals in sample, queued calls and total waitHours for that sample. With zero sample set both queue and hours to null. Mean wait and queue share cover only sampled arrivals.

Throughput, portTotal and capacity are matching monthly amounts or null. Terminal throughput divided by the same port and cargo total gives share. Capacity use divides by the terminal monthly nameplate and can exceed 100%. Zero denominators are withheld. Earlier revisions never enter the terminal sum.

## Local input

Use Atlas → Regional releases with a permitted public aggregate JSON extract. Set permitted and aggregate to true. Supply mode, unit, source, basis, edition and rows. Each row has month (completed YYYY-MM), published, known (YYYY-MM-DD) and citation. Use one edition per file. Through includes only available releases. The latest publication per series and month wins, then the latest receipt. Ambiguous same-day receipts fail. Verify source definitions, complete coverage and reuse rights separately. All additions are partial. No live tracking or design approval is implied.

## Reproduce

Run `node tests/test_port_activity.cjs`. Generate and serve the local Graphite fixture from `tests/browser_financials.py --fixture` on loopback. Run `python3 tests/browser_port_activity.py http://127.0.0.1:PORT/` with an optional capture path. The [desktop capture](design/review/port-activity.png) uses synthetic inputs. Independent review, source rights, live coverage and release remain outstanding.
