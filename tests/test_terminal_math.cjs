const fs = require("fs"),
  vm = require("vm"),
  assert = require("assert/strict");
const box = {};
vm.createContext(box);
vm.runInContext(
  fs.readFileSync("research/terminal_math.js", "utf8") +
    ";globalThis.TM=TerminalMath;",
  box,
);
const M = box.TM,
  plain = (x) => JSON.parse(JSON.stringify(x));
const points = Array.from({ length: 40 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
  value: i + 1,
}));
const paired = points.map((point, index) => ({ ...point, value: 100 + index * index }));
assert.ok(M.returnCorrelation(paired, paired).value > .999);
// Omitting a middle date invalidates both intervals touching it.
const gap = paired.filter((_, i) => i !== 10);
assert.equal(M.returnCorrelation(paired, gap).observations, 37);
assert.equal(M.returnCorrelation(gap, paired, 38), null);
assert.equal(M.returnCorrelation(gap, gap).observations, 38);
assert.equal(M.returnCorrelation(paired.slice(0, 20), paired), null);
assert.equal(M.technical(points, "sma", 3)[2].value, 2);
assert.equal(M.technical(points, "ema", 3)[2].value, 2);
assert.equal(M.technical(points, "ema", 3)[3].value, 3);
assert.equal(M.technical(points, "rsi", 14)[14].value, 100);
assert.equal(
  M.technical(
    points.map((p) => ({ ...p, value: 5 })),
    "rsi",
    14,
  )[14].value,
  50,
);
assert.equal(M.technical(points, "macd")[24].value, null);
assert.equal(M.technical(points, "macd")[25].value, 7);
assert.equal(M.technical(points, "roc", 2)[2].value, 200);
assert.equal(
  M.transform(
    [
      { date: "2025-01-01", value: 100 },
      { date: "2026-01-01", value: 120 },
    ],
    "yoy",
  )[1].value,
  20 - 4.440892098500626e-15,
);
assert.equal(
  M.transform(
    [
      { date: "2026-01-01", value: 100 },
      { date: "2026-01-02", value: 80 },
    ],
    "drawdown",
  )[1].value,
  -20 + 4.440892098500626e-15,
);
assert.throws(() => M.csv("date,value\n2026-02-30,1\n2026-03-01,2"));
assert.throws(() => M.csv("date,value\n2026-01-01,\n2026-01-02,2"));
assert.throws(() => M.csv("date,value\n2026-01-01,1\n2026-01-01,2"));
assert.equal(M.csv("date,value\n2026-01-02,2\n2026-01-01,1")[0].value, 1);
assert.throws(() => M.technical(points, "sma", 1));
const deposit = { side: "deposit", price: 1000, quantity: 1, fee: 0 };
const buy = { side: "buy", key: "A", price: 10, quantity: 20, fee: 2 };
const sell = { side: "sell", key: "A", price: 12, quantity: 5, fee: 1 };
let book = M.ledger(
  [deposit, buy, sell],
  new Map([["A", { close: 11, as_of: "2026-11-16" }]]),
);
assert.equal(book.cash, 857);
assert.equal(book.positions[0].quantity, 15);
assert.equal(book.positions[0].cost, 151.5);
assert.equal(book.positions[0].realized, 8.5);
assert.equal(book.equity, 1022);
assert.equal(M.ledger([deposit, buy], new Map()).equity, null);
assert.throws(() => M.ledger([buy], new Map()));
assert.throws(() =>
  M.ledger([deposit, buy, { ...sell, quantity: 21 }], new Map()),
);
assert.throws(() =>
  M.ledger([deposit, { ...deposit, side: "withdraw", price: 1001 }], new Map()),
);
assert.equal(M.statistics(points).mean, 20.5);
assert.equal(M.statistics(points).median, 20.5);
assert.equal(M.statistics([]), null);
assert.throws(() =>
  M.ledger([deposit, buy, { ...sell, fee: 1000 }], new Map()),
);
console.log(
  "Series validation, indicator warmups and formulas, transformations, paper cash/basis/P&L, missing marks and trade constraints passed.",
);
