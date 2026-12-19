# Venue sessions in Monitor

YEL-CORE-022 · local schedule review · provider review open

Expand **Venue sessions** below the market board. Choose an authorized JSON file of up to 2 MiB, then set **Known by UTC**. The cutoff cannot exceed the last second of the report date. Clear the calendar to discard the in-memory extract. This panel makes no service requests and stores no observations.

## Input

Use one venue and calendar per file. This example is synthetic.

```json
{
  "venue": "TEST", "zone": "America/New_York",
  "from": "2025-03-10", "to": "2025-03-11",
  "sessions": [{
    "date": "2025-03-10", "kind": "Full", "source": "Synthetic", "version": "1",
    "published": "2025-01-02T00:00:00Z", "known": "2025-01-03T00:00:00Z",
    "windows": [{"phase":"Regular","start":"2025-03-10T13:30:00Z","end":"2025-03-10T20:00:00Z"}]
  }],
  "prints": [{
    "id":"t1","venue":"TEST","instrument":"TEST1","source":"Synthetic",
    "condition":"Lot","unit":"shares","size":100,
    "at":"2025-03-10T13:30:00Z","known":"2025-03-10T13:31:00Z"
  }]
}
```

* Use a four-character MIC and IANA time zone. The interval includes both ends and spans up to 366 calendar days. A missing day has no eligible record. Supply weekends and holidays explicitly.
* Use up to 1,500 full daily revisions. Give each a distinct knowledge time for that date, at or after publication. Among eligible versions prefer the newest publication, then the latest knowledge time. The input supplies the version label. Supply closed days as Holiday, Weekend or Closed with no windows. Full and Early close need Regular hours. Supply up to 12 disjoint windows in Pre, Regular, Post order. Split windows can represent breaks. An overnight window may begin on the previous local day.
* Use UTC seconds with a trailing Z. Inclusive starts and exclusive ends prevent double counting. The browser's zone database renders venue wall times. Keep UTC boundaries to distinguish repeated hours. A scheduled window ending conveys no guarantee of trading or data completeness.
* Supply up to 5,000 optional unique observations. Use positive integer sizes, a stable instrument ID and the original trade condition. Filter by knowledge time before grouping by venue day, phase, instrument, source, unit and condition. Unassigned observations retain the local civil date. A closing auction exactly at a boundary needs separate venue-specific interpretation. No closing price, automatic calendar correction, consolidated volume or adjustment is inferred.

## Evidence

[NYSE Group's November 8, 2024 release](https://ir.theice.com/press/news-details/2024/NYSE-Group-Announces-2025-2026-and-2027-Holiday-and-Early-Closings-Calendar/default.aspx) sets the cash-equity close at 13:00 Eastern on July 3 and November 28, 2025 and lists July 4 and November 27 as holidays. The test checks 17:00 UTC in July and 18:00 UTC in November. The test uses synthetic ingestion times and never loads market data. Eligible options can follow different hours.

Run `node tests/test_venue_sessions.cjs` and `python3 tests/browser_venue_sessions.py http://127.0.0.1:8765/` on the local financials fixture. [Synthetic desktop render](design/review/venue-sessions.png). Provider authorization, calendar ingestion, MIC validation against dated listings, exceptional halts and independent acceptance remain open.
