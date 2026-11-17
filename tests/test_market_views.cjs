const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const c = vm.createContext({ URL, URLSearchParams, Intl, Date, console });
vm.runInContext(fs.readFileSync("research/market_views.js", "utf8"), c);
const series = {
  units: "Percentage points; daily",
  observations: [
    { date: "2026-11-13", value: 0.29 },
    { date: "2026-11-10", value: 0.27 },
    { date: "2024-01-01", value: -0.5 },
    { date: "2026-11-14", value: null },
  ],
  missing_dates: ["2026-11-11"],
  year_over_year_observations: [{ date: "2026-11-13", value: 3 }],
};
const points = c.normalizedMacroPoints(series, "index", "3m", "2026-11-17");
assert.deepEqual(
  Array.from(points, (p) => p.date),
  ["2026-11-10", "2026-11-11", "2026-11-13"],
);
assert.equal(points[1].value, null);
assert.equal(
  c
    .normalizedMacroPoints(series, "yoy", "1y", "2026-11-17")
    .filter((p) => p.value !== null)[0].value,
  3,
);
assert.equal(c.macroUnitSuffix(series, "index"), " pp");
assert.equal(c.macroUnitSuffix(series, "yoy"), "%");
const now = Date.parse("2026-11-17T16:00:00Z"),
  items = [
    {
      title: "General market update",
      url: "https://example.org/watch",
      tickers: ["PAY"],
      published_at_utc: "2026-11-16T16:00:00Z",
    },
    {
      title: "Company earnings beat guidance",
      url: "https://example.org/earnings",
      tickers: ["OTHER"],
      published_at_utc: "2026-11-17T15:00:00Z",
    },
    {
      title: "Fed changes interest rates",
      url: "https://example.org/macro",
      tickers: [],
      published_at_utc: "2026-11-17T15:00:00Z",
    },
  ];
const result = c.prioritizeNews(items, new Set(["PAY"]), now);
assert.equal(result[0].item.url, "https://example.org/watch");
assert.equal(result[0].watch, true);
assert.equal(result[1].topic, "earnings");
assert.equal(c.newsTopicFor(items[2]), "macro");
assert.equal(c.publicNewsImage("javascript:alert(1)"), null);
assert.equal(c.publicNewsImage("https://example.org/a?apikey=secret"), null);
assert.equal(c.publicNewsImage("https://127.0.0.1/a"), null);
assert.equal(
  c.publicNewsImage("https://cdn.example.org/photo.jpg"),
  "https://cdn.example.org/photo.jpg",
);
console.log(
  "Macro date windows, gaps, CPI mode, units, transparent priority, watchlist relevance and image URLs passed.",
);
