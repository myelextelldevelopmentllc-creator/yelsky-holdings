// Deterministic local scans of a published dataset. No new data ingestion is implied.
function validateScan(config, spec) {
  if (!config || !["string"].includes(typeof config.strategy) || !spec)
    throw Error("Choose an available research strategy.");
  if (!Number.isInteger(config.limit) || config.limit < 1 || config.limit > 250)
    throw Error("Choose a result limit from 1 to 250.");
  if (
    !Number.isFinite(config.minScore) ||
    config.minScore < 0 ||
    config.minScore > 100
  )
    throw Error("Minimum score must be from 0 to 100.");
  if (config.indicators)
    for (const [key, bound] of Object.entries(config.indicators)) {
      if (
        typeof SELECTION_INDICATORS === "undefined" ||
        !SELECTION_INDICATORS.some((s) => s[0] === key) ||
        !Number.isFinite(bound)
      )
        throw Error("Invalid selection indicator threshold.");
    }
  const fields = [
    "minRevenue",
    "minFcf",
    "minMargin",
    "maxLeverage",
    "minPrice",
    "maxPrice",
  ];
  for (const name of fields)
    if (
      config[name] !== null &&
      config[name] !== undefined &&
      !Number.isFinite(config[name])
    )
      throw Error("Invalid numeric criterion: " + name);
  if (config.minRevenue !== null && config.minRevenue < 0)
    throw Error("Minimum revenue cannot be negative.");
  if (
    (config.minPrice !== null && config.minPrice < 0) ||
    (config.maxPrice !== null && config.maxPrice < 0)
  )
    throw Error("Price bounds cannot be negative.");
  if (
    config.minPrice !== null &&
    config.maxPrice !== null &&
    config.minPrice > config.maxPrice
  )
    throw Error("Minimum price exceeds maximum price.");
  if (config.maxLeverage !== null && config.maxLeverage < 0)
    throw Error("Leverage limit cannot be negative.");
  if (config.weights) {
    const pairs = Object.entries(config.weights);
    if (
      !pairs.length ||
      !pairs.some(([, v]) => v > 0) ||
      pairs.some(
        ([k, v]) =>
          !Object.hasOwn(spec.weights || {}, k) || !Number.isFinite(v) || v < 0,
      )
    )
      throw Error(
        "Custom weights need valid nonnegative factors and a positive total.",
      );
  }
}
function localScan(rows, config, spec) {
  validateScan(config, spec);
  const matches = [],
    reasons = {};
  let basicPassed = 0;
  function reject(reason) {
    reasons[reason] = (reasons[reason] || 0) + 1;
  }
  for (const row of rows) {
    if (config.excludeEstimatedCaps && row.market_cap_provenance?.estimated) {
      reject("estimated_cap_excluded");
      continue;
    }
    const source = row.screens?.[config.strategy];
    if (!Number.isFinite(source?.score)) {
      reject(source?.reason || "no_source_score");
      continue;
    }
    const score = config.weights
      ? weightedScenario(source, config.weights, spec.min_weight_coverage ?? 1)
      : source.score;
    if (!Number.isFinite(score) || score < config.minScore) {
      reject("minimum_score_or_factor_coverage");
      continue;
    }
    if (
      config.query &&
      !(row.ticker + " " + row.name)
        .toLowerCase()
        .includes(config.query.toLowerCase())
    ) {
      reject("company_filter");
      continue;
    }
    if (config.sic && !(row.sic || "").startsWith(config.sic)) {
      reject("industry_filter");
      continue;
    }
    const m = row.metrics || {},
      margin =
        m.revenue > 0 && Number.isFinite(m.operating_income)
          ? m.operating_income / m.revenue
          : null,
      leverage =
        m.assets > 0 && Number.isFinite(m.liabilities)
          ? m.liabilities / m.assets
          : null;
    const requirements = [
      ["minRevenue", m.revenue, "min"],
      ["minFcf", m.free_cash_flow, "min"],
      ["minMargin", margin, "min"],
      ["maxLeverage", leverage, "max"],
      ["minPrice", row.market_price?.close, "min"],
      ["maxPrice", row.market_price?.close, "max"],
    ];
    let failed = false;
    for (const [field, value, direction] of requirements) {
      const bound = config[field];
      if (bound === null || bound === undefined) continue;
      if (
        !Number.isFinite(value) ||
        (direction === "min" ? value < bound : value > bound)
      ) {
        reject(!Number.isFinite(value) ? "missing_required_input" : field);
        failed = true;
        break;
      }
    }
    if (failed) continue;
    if (config.positiveFcf && !(m.free_cash_flow > 0)) {
      reject("positive_cash_flow");
      continue;
    }
    if (config.positiveTrailingFcf && !(row.trailing?.status === "available" && row.trailing.free_cash_flow > 0)) {
      reject("positive_trailing_cash_flow_required");
      continue;
    }
    if (config.requirePrice && !Number.isFinite(row.market_price?.close)) {
      reject("dated_price_required");
      continue;
    }
    basicPassed++;
    const financial =
      typeof indicatorPass === "function"
        ? indicatorPass(row, config.indicators)
        : { pass: true };
    if (!financial.pass) {
      reject(financial.reason);
      continue;
    }
    matches.push({ row, score });
  }
  matches.sort(
    (a, b) =>
      b.score - a.score ||
      a.row.ticker.localeCompare(b.row.ticker) ||
      a.row.exchange.localeCompare(b.row.exchange),
  );
  return {
    candidates: rows.length,
    basicPassed,
    totalMatches: matches.length,
    matches: matches
      .slice(0, config.limit)
      .map((m, i) => ({ ...m, rank: i + 1 })),
    rejections: reasons,
  };
}
