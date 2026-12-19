// Pure research calculations. Missing observations are never forward-filled.
const TerminalMath = (() => {
  const finite = Number.isFinite;
  function series(points) {
    const seen = new Set();
    return points
      .map((p) => ({ date: p.date, value: p.value }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((p) => {
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(p.date) ||
          !finite(Date.parse(p.date)) ||
          new Date(p.date + "T00:00:00Z").toISOString().slice(0, 10) !==
            p.date ||
          !finite(p.value) ||
          seen.has(p.date)
        )
          throw Error("Use unique valid ISO dates and finite values.");
        seen.add(p.date);
        return p;
      });
  }
  function transform(points, mode) {
    const clean = series(points);
    let peak = -Infinity,
      total = 0;
    return clean.map((p, i) => {
      let value = p.value;
      if (mode === "performance")
        value =
          clean[0].value > 0 ? (p.value / clean[0].value - 1) * 100 : null;
      if (mode === "drawdown") {
        peak = Math.max(peak, p.value);
        value = peak > 0 ? (p.value / peak - 1) * 100 : null;
      }
      if (mode === "yoy") {
        const prior = clean.find(
          (q) =>
            q.date === String(Number(p.date.slice(0, 4)) - 1) + p.date.slice(4),
        );
        value = prior?.value > 0 ? (p.value / prior.value - 1) * 100 : null;
      }
      if (mode === "cumulative") {
        total += p.value;
        value = total;
      }
      return { ...p, value };
    });
  }
  function sma(values, n) {
    return values.map((v, i) =>
      i + 1 < n || values.slice(i - n + 1, i + 1).some((x) => !finite(x))
        ? null
        : values.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n,
    );
  }
  function ema(values, n) {
    const out = values.map(() => null),
      alpha = 2 / (n + 1);
    let previous = null,
      run = [];
    values.forEach((v, i) => {
      if (!finite(v)) {
        previous = null;
        run = [];
        return;
      }
      run.push(v);
      if (previous === null) {
        if (run.length < n) return;
        previous = run.slice(-n).reduce((a, b) => a + b, 0) / n;
      } else previous = alpha * v + (1 - alpha) * previous;
      out[i] = previous;
    });
    return out;
  }
  function technical(points, name, n = 14) {
    if (!Number.isInteger(n) || n < 2 || n > 250)
      throw Error("Period must be 2–250 observations.");
    const data = series(points),
      v = data.map((p) => p.value);
    let values;
    if (name === "sma") values = sma(v, n);
    else if (name === "ema") values = ema(v, n);
    else if (name === "roc")
      values = v.map((x, i) =>
        i >= n && v[i - n] > 0 ? (x / v[i - n] - 1) * 100 : null,
      );
    else if (name === "rsi") {
      let gain = 0,
        loss = 0;
      values = v.map((x, i) => {
        if (!i) return null;
        const delta = x - v[i - 1];
        if (i <= n) {
          gain += Math.max(0, delta) / n;
          loss += Math.max(0, -delta) / n;
        } else {
          gain = (gain * (n - 1) + Math.max(0, delta)) / n;
          loss = (loss * (n - 1) + Math.max(0, -delta)) / n;
        }
        return i < n
          ? null
          : gain === 0 && loss === 0
            ? 50
            : loss === 0
              ? 100
              : 100 - 100 / (1 + gain / loss);
      });
    } else if (name === "volatility") {
      const r = v.map((x, i) =>
        i && x > 0 && v[i - 1] > 0 ? Math.log(x / v[i - 1]) : null,
      );
      values = r.map((x, i) => {
        const w = r.slice(i - n + 1, i + 1);
        if (i < n || w.length < n || w.some((y) => !finite(y))) return null;
        const m = w.reduce((a, b) => a + b, 0) / n;
        return (
          Math.sqrt(w.reduce((s, y) => s + (y - m) ** 2, 0) / (n - 1)) *
          Math.sqrt(252) *
          100
        );
      });
    } else if (name === "bb-upper" || name === "bb-lower") {
      const avg = sma(v, n);
      values = v.map((x, i) =>
        avg[i] === null
          ? null
          : avg[i] +
            (name === "bb-upper" ? 2 : -2) *
              Math.sqrt(
                v
                  .slice(i - n + 1, i + 1)
                  .reduce((s, y) => s + (y - avg[i]) ** 2, 0) / n,
              ),
      );
    } else if (name === "macd") {
      const fast = ema(v, 12),
        slow = ema(v, 26);
      values = v.map((x, i) =>
        finite(fast[i]) && finite(slow[i]) ? fast[i] - slow[i] : null,
      );
    } else throw Error("Unknown indicator.");
    return data.map((p, i) => ({ ...p, value: values[i] }));
  }
  function csv(text) {
    if (text.length > 2 * 1024 * 1024)
      throw Error("CSV must be smaller than 2 MB.");
    const lines = text
        .trim()
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/),
      headers = lines
        .shift()
        .toLowerCase()
        .split(",")
        .map((x) => x.trim());
    const di = headers.indexOf("date"),
      vi = headers.indexOf("value");
    if (di < 0 || vi < 0 || lines.length < 2 || lines.length > 10000)
      throw Error("Use date,value headers and 2–10,000 observations.");
    return series(
      lines.map((line) => {
        const cells = line.split(",");
        if (!cells[di]?.trim() || !cells[vi]?.trim())
          throw Error("Blank dates or values are not accepted.");
        return { date: cells[di].trim(), value: Number(cells[vi]) };
      }),
    );
  }
  function ledger(trades, quotes) {
    const holdings = new Map();
    let cash = 0;
    for (const t of trades) {
      if (
        !["buy", "sell", "deposit", "withdraw"].includes(t.side) ||
        !finite(t.price) ||
        t.price <= 0 ||
        !finite(t.quantity) ||
        t.quantity <= 0 ||
        !finite(t.fee) ||
        t.fee < 0
      )
        throw Error("Invalid paper transaction.");
      if (t.side === "deposit") {
        cash += t.price;
        continue;
      }
      if (t.side === "withdraw") {
        if (t.price > cash) throw Error("Withdrawal exceeds cash.");
        cash -= t.price;
        continue;
      }
      const h = holdings.get(t.key) || { quantity: 0, cost: 0, realized: 0 };
      if (t.side === "buy") {
        const cost = t.quantity * t.price + t.fee;
        if (!finite(cost))
          throw Error("Transaction amount exceeds numeric limits.");
        if (cost > cash + 1e-8) throw Error("Insufficient paper cash.");
        cash -= cost;
        h.quantity += t.quantity;
        h.cost += cost;
      } else {
        if (t.quantity > h.quantity + 1e-8)
          throw Error("Sell exceeds paper holdings.");
        const basis = h.cost * (t.quantity / h.quantity),
          proceeds = t.quantity * t.price - t.fee;
        if (!finite(proceeds) || proceeds < 0)
          throw Error("Invalid net paper proceeds.");
        h.cost -= basis;
        h.quantity -= t.quantity;
        h.realized += proceeds - basis;
        cash += proceeds;
      }
      holdings.set(t.key, h);
    }
    let knownValue = 0,
      missing = 0;
    const positions = [...holdings].map(([key, h]) => {
      const q = quotes.get(key),
        price = finite(q?.close) && q.close > 0 ? q.close : null,
        value = price === null ? null : price * h.quantity;
      if (h.quantity > 0) {
        if (value === null) missing++;
        else knownValue += value;
      }
      return {
        key,
        ...h,
        price,
        priceDate: q?.as_of || null,
        value,
        unrealized: value === null ? null : value - h.cost,
      };
    });
    return {
      cash,
      positions,
      knownValue,
      missing,
      equity: missing ? null : cash + knownValue,
    };
  }
  function statistics(points) {
    const v = points
      .map((p) => p.value)
      .filter(finite)
      .sort((a, b) => a - b);
    if (!v.length) return null;
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    return {
      mean,
      median:
        v.length % 2
          ? v[(v.length - 1) / 2]
          : (v[v.length / 2 - 1] + v[v.length / 2]) / 2,
      low: v[0],
      high: v.at(-1),
      std: Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length),
    };
  }
  function returnCorrelation(first, second, minimum = 30) {
    function returns(points) {
      const observations = series(points);
      const changes = new Map();
      for (let index = 1; index < observations.length; index++) {
        const previous = observations[index - 1].value, current = observations[index].value;
        if (previous > 0 && current > 0)
          changes.set(observations[index - 1].date + "/" + observations[index].date, Math.log(current / previous));
      }
      return changes;
    }
    const a = returns(first), b = returns(second);
    const paired = [...a].filter(([date]) => b.has(date)).map(([date, value]) => [value, b.get(date)]);
    if (paired.length < minimum) return null;
    const meanA = paired.reduce((sum, point) => sum + point[0], 0) / paired.length;
    const meanB = paired.reduce((sum, point) => sum + point[1], 0) / paired.length;
    const covariance = paired.reduce((sum, point) => sum + (point[0] - meanA) * (point[1] - meanB), 0);
    const varianceA = paired.reduce((sum, point) => sum + (point[0] - meanA) ** 2, 0);
    const varianceB = paired.reduce((sum, point) => sum + (point[1] - meanB) ** 2, 0);
    if (varianceA <= 0 || varianceB <= 0) return null;
    return { value: covariance / Math.sqrt(varianceA * varianceB), observations: paired.length };
  }
  return { series, transform, technical, csv, ledger, statistics, returnCorrelation };
})();
