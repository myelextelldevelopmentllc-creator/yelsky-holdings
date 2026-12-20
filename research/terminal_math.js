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
  // Exclude clearly sparse series from 252-session estimates. This cannot
  // certify exchange holidays or detect all missing individual sessions.
  function dailyWindow(data, first = 0, last = data.length - 1) {
    if (first < 0 || last <= first || last >= data.length) return false;
    const day = 86400000;
    if (Date.parse(data[last].date)-Date.parse(data[first].date) > 2*(last-first)*day) return false;
    for (let i=first+1; i<=last; i++) {
      const gap = Date.parse(data[i].date)-Date.parse(data[i-1].date);
      if (!(gap > 0 && gap <= 7*day)) return false;
    }
    return true;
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
        if (i < n || w.length < n || w.some((y) => !finite(y)) || !dailyWindow(data,i-n,i)) return null;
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
    } else if (["macd", "macd-signal", "macd-histogram"].includes(name)) {
      const fast = ema(v, 12),
        slow = ema(v, 26);
      values = v.map((x, i) =>
        finite(fast[i]) && finite(slow[i]) ? fast[i] - slow[i] : null,
      );
      if (name !== "macd") {
        const signal = ema(values, 9);
        values = name === "macd-signal" ? signal :
          values.map((v,i) => finite(signal[i]) ? v-signal[i] : null);
      }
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
    // Center relative to one actual return. Summing a repeated nonzero
    // log return can round the mean away from that constant and fake variance.
    function centered(column) {
      const origin = paired[0][column];
      const offsets = paired.map(pair => pair[column] - origin);
      const noise = 16 * Number.EPSILON * Math.max(1, Math.abs(origin));
      if (!offsets.some(value => Math.abs(value) > noise)) return null;
      const mean = offsets.reduce((sum, value) => sum + value, 0) / paired.length;
      return offsets.map(value => value - mean);
    }
    if (paired.length < 2) return null;
    const x = centered(0), y = centered(1);
    if (!x || !y) return null;
    const covariance = x.reduce((sum, value, i) => sum + value * y[i], 0);
    const varianceA = x.reduce((sum, value) => sum + value ** 2, 0);
    const varianceB = y.reduce((sum, value) => sum + value ** 2, 0);
    const value = covariance / Math.sqrt(varianceA * varianceB);
    return finite(value) ? { value: Math.max(-1, Math.min(1, value)), observations: paired.length } : null;
  }
  // Analyst-reviewed contract values, one current record per contract. No FX
  // assumptions, supplier inference, graph mutation or extrapolation to sales.
  // Full contract amounts support the same four decimal places as the table.
  // Sum integral ten-thousandths, then require a lossless numeric round trip.
  function contractUnits(value) {
    const [whole,part=""]=String(value).split(".");
    if (!finite(value) || value<0 || !/^\d+$/.test(whole) || !/^\d{0,4}$/.test(part))
      throw Error("Use nonnegative contract amounts with up to four decimal places.");
    return BigInt(whole)*10000n+BigInt(part.padEnd(4,"0"));
  }
  function contractAmount(units) {
    const value=Number(String(units/10000n)+"."+String(units%10000n).padStart(4,"0"));
    if(value>Number.MAX_SAFE_INTEGER || contractUnits(value)!==units)
      throw Error("Contract totals exceed safe display precision. Narrow the scope.");
    return value;
  }
  function contractPacket(data) {
    return JSON.parse(data,(key,value,context)=>{
      if (key==="value" && typeof value==="number") {
        const units=contractUnits(value);
        if (context?.source) {
          const raw=context.source;
          const [whole,part=""]=raw.split(".");
          if(!/^\d+(?:\.\d{1,4})?$/.test(raw) || BigInt(whole+part.padEnd(4,"0"))!==units)
            throw Error("Use plain contract amounts with up to four decimal places and no rounding.");
        } else if(value>Number.MAX_SAFE_INTEGER/10000) {
          throw Error("Update the browser to validate high precision contract amounts.");
        }
      }
      return value;
    });
  }
  function contractScope(rows, { cik, through, direction, dimension, query = "", sole = false }) {
    function day(s) {
      if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
          !finite(Date.parse(s)) || new Date(s).toISOString().slice(0,10) !== s)
        throw Error("Use valid ISO dates.");
      return Date.parse(s) / 86400000;
    }
    const dimensions = ["country", "commodity", "currency", "transport", "government", "regulation", "party", "sourcing"];
    const validCik = id => typeof id === "string" && /^\d{10}$/.test(id) && Number(id) > 0;
    const text = value => typeof value === "string" && value.trim() === value && value.length > 0 && value.length <= 300;
    day(through);
    if (!validCik(cik) || !["purchase","sale"].includes(direction) || !dimensions.includes(dimension))
      throw Error("Enter a ten-digit issuer CIK and choose a direction and grouping.");
    if (!Array.isArray(rows) || !rows.length || rows.length > 2000)
      throw Error("Use a JSON array with 1 to 2,000 contracts.");
    const selected = [], seen = new Set();
    const term = query.trim().toLowerCase();
    for (const r of rows) {
      if (!r || !validCik(r.cik) || !text(r.id) || !text(r.party) ||
          !["purchase","sale"].includes(r.direction) || !text(r.reviewer) ||
          r.status !== "confirmed" || !text(r.citation) || !text(r.url))
        throw Error("Each contract requires a distinct identity, party, direction, citation and confirmed review.");
      const key = JSON.stringify([r.cik,r.id]);
      if (seen.has(key)) throw Error("Duplicate contract. Reconcile amendments first.");
      seen.add(key);
      const url = new URL(r.url);
      if (url.protocol !== "https:" || url.username || url.password) throw Error("Use HTTPS source links without credentials.");
      const duration = day(r.end) - day(r.start);
      if (duration <= 0 || day(r.reviewed) < day(r.known)) throw Error("Check contract term and review date.");
      if (typeof r.currency !== "string" || !/^[A-Z]{3}$/.test(r.currency) ||
          (r.value !== null && (!finite(r.value) || r.value < 0 || r.value > 1e15)))
        throw Error("Use three-letter currency and a nonnegative full value or explicit null.");
      if (r.value !== null) contractUnits(r.value);
      if (r.basis != null && (!text(r.basis) || r.basis.length>100)) throw Error("Check contract valuation basis.");
      if (r.country != null && (typeof r.country !== "string" || !/^[A-Z]{2}$/.test(r.country)))
        throw Error("Use two-letter country codes.");
      if (r.sourcing != null && !["sole","multiple"].includes(r.sourcing))
        throw Error("Sourcing must be disclosed as sole, multiple or unknown (null).");
      for (const name of dimensions) if (r[name] != null && !text(r[name]))
        throw Error("Invalid contract field " + name + ".");
      if (r.cik !== cik || r.direction !== direction || r.known > through || r.reviewed > through ||
          r.start > through || through >= r.end || (sole && r.sourcing !== "sole")) continue;
      if (term && ![r.id, ...dimensions.map(key => r[key])].some(s => s?.toLowerCase().includes(term))) continue;
      selected.push({ ...r, url:url.href, duration, remaining:day(r.end) - day(through) });
    }
    const currencies = new Map();
    for (const row of selected) {
      const basis = row.basis ?? null;
      if (!currencies.has(row.currency)) currencies.set(row.currency,{ units:0n, basis, groups:new Map() });
      const bucket = currencies.get(row.currency), key = row[dimension] ?? null;
      if (basis!==bucket.basis) throw Error("Use a consistent valuation basis within each currency.");
      if (!bucket.groups.has(key)) bucket.groups.set(key, { currency:row.currency, basis, key, count:0, known:0, units:0n });
      const group = bucket.groups.get(key);
      group.count++;
      if (row.value !== null) {
        const units=contractUnits(row.value);
        group.known++;
        group.units += units;
        bucket.units += units;
      }
    }
    const groups = [];
    for (const bucket of currencies.values()) {
      const total=contractAmount(bucket.units);
      const amounts=[...bucket.groups.values()].filter(g=>g.known).map(g=>g.units);
      const ranks=new Map();
      amounts.sort((a,b)=>a===b?0:a>b?-1:1).forEach((units,i)=>{
        if(!ranks.has(units)) ranks.set(units,i+1);
      });
      for (const {units,...g} of bucket.groups.values()) {
        const value=g.known ? contractAmount(units) : null;
        groups.push({ ...g, value, rank:g.known && total>0 ? ranks.get(units) : null,
          share:g.known && total>0 ? value/total : null });
      }
    }
    return { selected, groups };
  }
  function contractComparison(rows, filters, peer, shock, percent) {
    const {cik,through,direction,dimension}=filters;
    const valid=id=>typeof id==="string" && /^\d{10}$/.test(id) && +id>0;
    if (!valid(peer) || peer===cik) throw Error("Choose a different ten-digit comparison CIK.");
    if (filters.query?.trim() || filters.sole)
      throw Error("Clear text and sole-source filters before comparing companies.");
    if (shock && (!valid(shock) || [cik,peer].includes(shock) || direction!=="purchase" ||
        !finite(percent) || percent<0 || percent>100))
      throw Error("Use a separate supplier CIK and a purchase shock between 0 and 100 percent.");
    const left=contractScope(rows,filters), right=contractScope(rows,{...filters,cik:peer});
    if (!left.selected.length || !right.selected.length) throw Error("Both issuers need eligible contracts.");
    const inputs=[...left.selected,...right.selected], basis=inputs[0].basis;
    if (typeof basis!=="string" || !basis.trim() || basis.length>100 || inputs.some(r=>r.basis!==basis))
      throw Error("Supply one comparable contract basis for both issuers.");
    const key=(id,currency)=>JSON.stringify([id,currency]);
    const books=new Map();
    // contractScope has validated the full file, including non-focal terms and review dates.
    for (const r of rows) {
      if (r.direction!==direction || r.known>through || r.reviewed>through ||
          r.start>through || r.end<=through) continue;
      const k=key(r.cik,r.currency);
      if (!books.has(k)) books.set(k,[]);
      books.get(k).push(r);
    }
    const comparisons=new Map();
    for(const [side,groups] of [["left",left.groups],["right",right.groups]]) for(const g of groups) {
      const k=key(g.key,g.currency);
      if(!comparisons.has(k)) comparisons.set(k,{name:g.key,currency:g.currency});
      comparisons.get(k)[side]=g;
    }
    const complete=book=>book?.length>0 && book.every(r=>r.value!==null && r.basis===basis && r.complete===true);
    for(const item of comparisons.values()) {
      const a=item.left, b=item.right;
      item.deltaPp=item.name!==null && a?.share!=null && b?.share!=null &&
        complete(books.get(key(cik,item.currency))) && complete(books.get(key(peer,item.currency)))?
        100*(a.share-b.share):null;
    }
    const scenarios=[], extra=new Set();
    const linked=r=>valid(r.partyCik) && r.partyCik!==r.cik && typeof r.linkCitation==="string" &&
      r.linkCitation.trim() && r.linkCitation.length<=300;
    const sum=book=>contractAmount(book.reduce((total,r)=>total+contractUnits(r.value),0n));
    if(shock) for(const company of [cik,peer]) {
      const currencies=new Set(inputs.filter(r=>r.cik===company).map(r=>r.currency));
      for(const currency of currencies) {
        const book=books.get(key(company,currency));
        const result={company,currency,direct:null,indirect:null,total:null,reason:"Incomplete primary evidence"};
        scenarios.push(result);
        if (!complete(book) || !book.every(linked) || !(sum(book)>0)) continue;
        const gross=sum(book);
        result.direct=percent*sum(book.filter(r=>r.partyCik===shock))/gross;
        result.reason="Incomplete upstream evidence";
        let indirect=0, covered=true;
        for(const r of book) {
          if(r.partyCik===shock || !r.value) continue;
          const upstream=books.get(key(r.partyCik,currency));
          if(!complete(upstream) || !upstream.every(x=>linked(x) && x.partyCik!==company) || !(sum(upstream)>0)) {
            covered=false;
            continue;
          }
          for(const x of upstream) extra.add(x);
          indirect+=percent*(r.value/gross)*(sum(upstream.filter(x=>x.partyCik===shock))/sum(upstream));
        }
        if(covered) {
          result.indirect=indirect;
          result.total=result.direct+indirect;
          result.reason="Two levels per input";
        }
      }
    }
    return {basis,comparisons:[...comparisons.values()],scenarios,
      sources:[...right.selected,...[...extra].filter(x=>x.cik!==cik && x.cik!==peer)]};
  }
  return { contractPacket, contractComparison, contractScope, series, transform, technical, dailyWindow, csv, ledger, statistics, returnCorrelation };
})();
