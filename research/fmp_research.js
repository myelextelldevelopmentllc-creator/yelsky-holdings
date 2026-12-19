const FMP_LABELS = {
  weightedAverageShsOut: "Basic weighted-average shares",
  weightedAverageShsOutDil: "Diluted weighted-average shares",
  outstandingShares: "Current shares outstanding",
  floatShares: "Float shares",
  freeFloat: "Free float (%)",
  revenueAvg: "Consensus annual revenue",
  epsAvg: "Consensus annual EPS",
  numAnalystsEps: "EPS analyst count",
  numAnalystsRevenue: "Revenue analyst count",
  capitalExpenditure: "Capital expenditure · signed source value",
};
function fmpValue(key, value) {
  if (!Number.isFinite(value)) return valueCell(null);
  if (/numAnalysts|^year$|^quarter$/.test(key)) return String(value);
  if (/eps/i.test(key)) return valueCell(value, "price");
  if (key === "freeFloat") return valueCell(value / 100, "percent");
  return valueCell(value, /shares|shsout/i.test(key) ? "shares" : "usd");
}
function renderEarningsCalendar() {
  const host = $("earnings-calendar");
  if (!host) return;
  host.replaceChildren();
  const calendar = report.extended_research?.calendar || {
      status: "unconfigured",
      rows: [],
    },
    query = $("news-query").value.trim().toLowerCase(),
    onlyWatched = $("news-scope").value === "watchlist",
    watchedTickers = new Set(
      report.rows.filter(isWatched).map((r) => r.ticker),
    );
  host.append(
    valElement(
      "p",
      "FMP calendar · " +
        calendar.status +
        (calendar.retrieved_at_utc
          ? " · retrieved " + calendar.retrieved_at_utc
          : "") +
        " · Scheduled dates can change. Empty actuals are not zeros.",
      "val-note",
    ),
  );
  const rows = (calendar.rows || []).filter(
    (r) =>
      (!query || r.symbol.toLowerCase().includes(query)) &&
      (!onlyWatched || watchedTickers.has(r.symbol)),
  );
  if (!rows.length) {
    host.append(
      valElement(
        "p",
        "No earnings events available for this filter.",
        "val-note",
      ),
    );
    return;
  }
  host.append(
    renderFinancialTable({
      title: "Earnings calendar · reported source units",
      headers: [
        "Date",
        "Company",
        "EPS estimate",
        "EPS actual",
        "Surprise (%)",
        "Revenue estimate (m)",
        "Revenue actual (m)",
      ],
      rows: rows.slice(0, 100).map((r) => {
        const v = r.values,
          surprise =
            Number.isFinite(v.epsActual) &&
            Number.isFinite(v.epsEstimated) &&
            v.epsEstimated !== 0
              ? (v.epsActual - v.epsEstimated) / Math.abs(v.epsEstimated)
              : null;
        return [
          r.date,
          r.symbol,
          valueCell(v.epsEstimated, "price"),
          valueCell(v.epsActual, "price"),
          valueCell(surprise, "percent"),
          valueCell(v.revenueEstimated),
          valueCell(v.revenueActual),
        ];
      }),
    }),
  );
  host.append(
    valElement(
      "p",
      "Up to 100 events displayed. EPS units follow the issuer/provider and are not assumed to be USD; revenue is displayed in millions of source currency.",
      "val-note",
    ),
  );
}
function renderExtendedResearch(host, row, onSections) {
  renderSecComparison(host, row, report.as_of);
  host.append(
    valElement("h3", "FMP fundamentals, estimates & transcripts"),
    valElement(
      "p",
      "Additional provider figures are shown alongside SEC facts and do not overwrite them. Annual weighted-average diluted shares differ from current shares outstanding. Consensus estimates are not reported results or historical estimate revisions. Values are in source-currency millions except EPS, counts and percentages.",
      "val-note",
    ),
  );
  const research = row.fmp_research;
  if (!research) {
    host.append(
      valElement(
        "p",
        "Extended research has not been loaded for this company. Data & coverage lists the loaded research universe.",
        "val-alert",
      ),
    );
    onSections([]);
    return;
  }
  const sections = [];
  for (const endpoint of [
    "income-statement",
    "balance-sheet-statement",
    "cash-flow-statement",
    "shares-float",
    "analyst-estimates",
  ]) {
    const entry = research[endpoint] || { status: "unavailable", rows: [] };
    host.append(
      line(
        endpoint.replaceAll("-", " "),
        entry.status +
          (entry.retrieved_at_utc ? " · " + entry.retrieved_at_utc : ""),
      ),
    );
    if (!entry.rows?.length) continue;
    const section = {
      title: endpoint.replaceAll("-", " "),
      headers: ["Period / observation date", "Metric", "Value", "Currency"],
      rows: entry.rows.flatMap((record) =>
        Object.entries(record.values).map(([key, value]) => [
          record.date,
          FMP_LABELS[key] || key.replace(/([A-Z])/g, " $1"),
          fmpValue(key, value),
          record.currency || "Not supplied",
        ]),
      ),
    };
    sections.push(section);
    host.append(renderFinancialTable(section));
  }
  const comparisons = [
    ["income-statement", "revenue", "revenue"],
    ["income-statement", "operatingIncome", "operating_income"],
    ["income-statement", "netIncome", "net_income"],
    ["balance-sheet-statement", "totalAssets", "assets"],
    ["balance-sheet-statement", "totalLiabilities", "liabilities"],
  ];
  const comparison = {
    title: "Same-period USD comparison · differences require review",
    headers: ["Metric", "SEC ($m)", "FMP ($m)", "Difference ($m)"],
    rows: comparisons.map(([endpoint, field, metric]) => {
      const record = research[endpoint]?.rows?.find(
          (r) => r.date === row.period_end && r.currency === "USD",
        ),
        source = record?.values?.[field],
        sec = row.metrics?.[metric];
      return [
        metric,
        valueCell(sec),
        valueCell(source),
        valueCell(
          Number.isFinite(sec) && Number.isFinite(source) ? source - sec : null,
        ),
      ];
    }),
  };
  sections.push(comparison);
  host.append(renderFinancialTable(comparison));
  const metadata = research["earning-call-transcript-dates"] || {
    status: "unavailable",
    rows: [],
  };
  host.append(
    valElement("h4", "Earnings-call transcripts"),
    valElement(
      "p",
      "Transcript index: " +
        metadata.status +
        ". Full text is fetched only through your authenticated private research account. It is not embedded in the public dashboard or Excel export.",
      "val-note",
    ),
  );
  const reader = valElement("section", undefined, "transcript-reader");
  for (const record of (metadata.rows || []).slice(0, 8)) {
    const year = record.values.year,
      quarter = record.values.quarter;
    host.append(
      action(
        record.date +
          " · " +
          year +
          " Q" +
          quarter +
          " · Open private transcript",
        async () => {
          reader.replaceChildren(
            valElement("p", "Loading private transcript…", "val-note"),
          );
          try {
            const response = await fetch(
              "/api/fmp/transcript?" +
                new URLSearchParams({ symbol: row.ticker, year, quarter }),
              { credentials: "same-origin", redirect: "error" },
            );
            if (response.status === 401)
              throw Error(
                "Sign in under Data & coverage to read private transcripts.",
              );
            let data;
            try {
              data = await response.json();
            } catch {
              throw Error("Private transcript service is not configured.");
            }
            if (!response.ok)
              throw Error(data.error || "Transcript request failed.");
            const label = valElement("label", "Find in transcript"),
              input = document.createElement("input"),
              content = valElement("pre", data.content);
            input.type = "search";
            input.setAttribute("aria-label", "Find in private transcript");
            label.append(input);
            const status = valElement(
              "p",
              "Use a word or phrase to find matching transcript paragraphs.",
              "val-note",
            );
            input.oninput = () => {
              const q = input.value.trim().toLowerCase();
              const paragraphs = data.content.split(/\n+/),
                matches = q
                  ? paragraphs.filter((p) => p.toLowerCase().includes(q))
                  : paragraphs;
              content.textContent = matches.join("\n\n");
              status.textContent = q
                ? matches.length + " matching paragraphs"
                : "Full transcript";
            };
            reader.replaceChildren(
              valElement(
                "h4",
                data.symbol + " · " + data.year + " Q" + data.quarter,
              ),
              valElement(
                "p",
                "FMP transcript · " + data.date + " · Private account access",
                "val-note",
              ),
              label,
              status,
              content,
            );
            reader.append(
              action("Download private transcript", () =>
                saveDownload(
                  data.content,
                  row.ticker + "-" + year + "-Q" + quarter + "-transcript.txt",
                  "text/plain",
                ),
              ),
            );
          } catch (error) {
            reader.replaceChildren(valElement("p", error.message, "val-alert"));
          }
        },
      ),
    );
  }
  host.append(reader);
  sections.push({
    title: "Extended research provenance",
    headers: ["Field", "Value"],
    rows: [
      ["Provider", "Financial Modeling Prep"],
      ["Company", row.ticker],
      ["Report cutoff", report.as_of],
      [
        "Period basis",
        "Annual source statements and annual consensus estimates; not NTM.",
      ],
      [
        "Reconciliation",
        "Review issuer currency, period and definitions before using source differences.",
      ],
      [
        "Transcripts",
        "Full text excluded from this export; private reader only.",
      ],
    ],
  });
  onSections(sections);
}

// SEC complete submissions are untrusted local text. Never mount their HTML.
function secSubmissionReview(source, issuer, cutoff) {
  if (typeof source !== "string" || source.length > 25000000)
    throw Error("Use a complete EDGAR submission up to 25 MB.");
  const header = source.match(/<SEC-HEADER>([\s\S]*?)<\/SEC-HEADER>/i)?.[1];
  if (!header) throw Error("Missing SEC header. Use the complete submission text file.");
  function field(label) {
    const lines = header.split(/\r?\n/).map(s => s.trim()).filter(s => s.startsWith(label + ":"));
    if (lines.length !== 1) throw Error("Missing or ambiguous " + label + ".");
    return lines[0].slice(label.length + 1).trim();
  }
  function date(s) {
    const iso = s.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(Date.parse(iso)) ||
        new Date(iso).toISOString().slice(0,10) !== iso) throw Error("Invalid filing date.");
    return iso;
  }
  const cik = field("CENTRAL INDEX KEY"), accession = field("ACCESSION NUMBER");
  if (!/^\d{10}$/.test(cik) || cik !== String(issuer).padStart(10,"0") || !Number(cik))
    throw Error("This submission does not identify the selected issuer.");
  if (!/^\d{10}-\d{2}-\d{6}$/.test(accession)) throw Error("Invalid accession.");
  const form = field("CONFORMED SUBMISSION TYPE");
  if (!/^(10-K|10-Q|8-K)(\/A)?$/.test(form)) throw Error("Use a 10-K, 10-Q, 8-K or amendment.");
  const filed = date(field("FILED AS OF DATE")), period = date(field("CONFORMED PERIOD OF REPORT"));
  if (filed > date(cutoff) || period > filed) throw Error("Outside the filing cutoff or inconsistent period.");
  const url = "https://www.sec.gov/Archives/edgar/data/" + Number(cik) + "/" +
    accession.replaceAll("-", "") + "/" + accession + "-index.htm";
  const documents = source.split(/<DOCUMENT>/i).slice(1);
  const primary = documents.filter(doc => doc.match(/^\s*<TYPE>([^\r\n]+)/im)?.[1].trim() === form &&
    /^\s*<SEQUENCE>1\s*$/im.test(doc));
  if (primary.length !== 1) throw Error("Expected one matching primary filing document.");
  const raw = primary[0].match(/<TEXT>([\s\S]*?)<\/TEXT>/i)?.[1];
  if (!raw) throw Error("Primary document has no text.");
  const clean = raw.replace(/<(script|style|ix:header|ix:hidden)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<\/?(?:p|div|li|br|h[1-6]|tr|table)\b[^>]*>/gi, "\n")
    .replace(/<[^<>]+>/g, " ").replace(/&(?:nbsp|#160|#xa0);/gi, " ")
    .replace(/&(?:#8217|rsquo);/gi, "'").replace(/&amp;/gi, "&");
  const lines = clean.split(/\r?\n/).map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (lines.length > 150000) throw Error("Too many document lines for this view.");
  const kinds = form.startsWith("8-K") ? {
    "1.03": ["Bankruptcy or receivership", /bankruptcy|receivership/i],
    "4.01": ["Auditor changes", /accountant|auditor/i],
    "5.02": ["Directors and officers", /director|officer|compensatory/i],
  } : {
    "1A": ["Risk factors", /risk factors/i],
    [form.startsWith("10-K") ? "3" : "1"]: ["Legal proceedings", /legal proceedings/i],
    ...(form.startsWith("10-K") ? {"9": ["Auditor changes", /accountant/i]} : {}),
  };
  const sections = [];
  let current;
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^item\s+(\d{1,2}(?:\.\d{2}|[a-z])?)(?=[\s.\-:–—]|$)/i);
    if (match || /^(?:part [ivx]+\b|signatures?$|exhibit index$)/i.test(lines[i])) {
      current = null;
      if (!match) continue;
      const item = match[1].toUpperCase(), spec = kinds[item];
      if (!spec || !spec[1].test((lines[i] + " " + (lines[i+1] || "")).slice(0,250))) continue;
      current = { item, topic:spec[0], line:i+1, paragraphs:[] };
      sections.push(current);
    }
    if (current) current.paragraphs.push(lines[i]);
  }
  // Index entries often duplicate headings. Keep the longest matching body and
  // show the candidate count so an analyst can check the filing for omissions.
  const items = [];
  for (const item of Object.keys(kinds)) {
    const matches = sections.filter(s => s.item === item)
      .map(s => ({...s, length:s.paragraphs.join(" ").length})).sort((a,b) => b.length-a.length);
    if (matches[0]?.length >= 60 && matches[0].paragraphs.length >= 2)
      items.push({...matches[0], candidates:matches.length});
  }
  if (!items.length) throw Error("No supported section with a readable body. Check the original filing.");
  items.sort((a, b) => a.line - b.line);
  return { cik, accession, form, period, filed, url, items };
}

function secSectionChanges(earlier, later) {
  const count = rows => {
    const map = new Map();
    for (const row of rows) map.set(row, (map.get(row) || 0) + 1);
    return map;
  };
  function unmatched(rows, other) {
    const left = count(other);
    return rows.filter(row => {
      if (!left.get(row)) return true;
      left.set(row, left.get(row) - 1);
      return false;
    });
  }
  return { removed:unmatched(earlier, later), added:unmatched(later, earlier) };
}

function renderSecComparison(host, row, cutoff) {
  const box = valElement("details"), grid = valElement("div", undefined, "scan-grid");
  box.id = "sec-compare";
  host.append(box);
  const files = valElement("input"), through = valElement("input"), output = valElement("div");
  files.type = "file"; files.multiple = true; files.accept = ".txt";
  through.type = "date"; through.max = through.value = cutoff;
  output.setAttribute("aria-live","polite");
  for (const [name,input] of [["EDGAR submissions",files],["Filed through",through]]) {
    const label = valElement("label", name);
    input.setAttribute("aria-label",name);
    label.append(input); grid.append(label);
  }
  let generation = 0;
  function clear() { generation++; output.replaceChildren(); }
  files.onchange = through.oninput = clear;
  const run = action("Read filing sections", async () => {
    clear();
    const ticket = generation;
    try {
      const selected = [...files.files];
      if (!selected.length || selected.length > 8 || selected.some(f => f.size > 25000000) ||
          selected.reduce((n,f) => n+f.size,0) > 50000000)
        throw Error("Choose 1–8 submissions up to 25 MB each and 50 MB total.");
      if (!through.value || through.value > cutoff) throw Error("Use a date within the report cutoff.");
      const reports = [];
      for (const file of selected) {
        const text = await file.text();
        if (ticket !== generation) return;
        const r = secSubmissionReview(text, row.cik, through.value);
        if (reports.some(s => s.accession === r.accession)) throw Error("Duplicate accession.");
        reports.push(r);
      }
      reports.sort((a,b) => a.filed.localeCompare(b.filed) || a.accession.localeCompare(b.accession));
      const topics = new Set(reports.flatMap(r => r.items.map(s => s.topic)));
      const select = valElement("select"), result = valElement("div");
      select.setAttribute("aria-label", "Disclosure topic");
      for (const topic of topics) select.append(valElement("option",topic));
      output.append(select,result);
      function show() {
        result.replaceChildren();
        let prev = null;
        for (const r of reports) {
          const item = r.items.find(s => s.topic === select.value);
          const link = valElement("a",r.accession);
          link.href = r.url; link.target = "_blank"; link.rel = "noopener noreferrer";
          const title = valElement("p", r.form + " · filed " + r.filed + " · report " + r.period + " · ");
          title.append(link);
          result.append(title);
          if (!item) {
            result.append(valElement("p","No matching section extracted. The event status is unknown.","val-note"));
            prev = null;
            continue;
          }
          result.append(valElement("p","Item " + item.item + " · normalized line " + item.line +
            " · " + item.candidates + " heading(s) · longest match shown","val-note"));
          function excerpts(name, paragraphs, expanded) {
            const group = valElement("details");
            group.open = expanded;
            group.append(valElement("summary",name + " · " + paragraphs.length + " lines"));
            let index = 0;
            function more() {
              button.remove();
              for (const p of paragraphs.slice(index,index+12)) {
                const line = valElement("p",p);
                line.style.overflowWrap = "anywhere";
                group.append(line);
              }
              index += 12;
              if (index < paragraphs.length) group.append(button);
            }
            const button = action("Next 12 lines",more);
            more();
            result.append(group);
          }
          if (prev && prev.filed < r.filed && prev.family === r.form.split("/")[0]) {
            const diff = secSectionChanges(prev.paragraphs,item.paragraphs);
            excerpts("Removed from " + prev.accession,diff.removed,true);
            excerpts("Added in " + r.accession,diff.added,true);
          } else if (prev) {
            result.append(valElement("p","Different form families or same filing date. Compare manually.","val-note"));
          }
          excerpts("Extracted text",item.paragraphs,reports.length === 1);
          prev = { ...item, filed:r.filed, accession:r.accession, family:r.form.split("/")[0] };
        }
      }
      select.onchange = show;
      show();
    } catch (e) {
      if (ticket === generation) output.replaceChildren(valElement("p",e.message,"val-alert"));
    }
  });
  box.append(valElement("summary","SEC filing comparison · risks, legal proceedings, auditors and 8-K items"),
    valElement("p",row.ticker+" · Select local complete submission .txt files for one issuer. Review extracted passages at the source. Heading matches are leads only. Formatting changes can produce differences. No uploads or exports.","val-note"),
    grid,run,output);
}
