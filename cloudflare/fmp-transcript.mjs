// Called only after Access identity verification in the main Worker.
const response = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
export async function privateTranscript(request, env, owner, fetcher = fetch) {
  const origin = new URL(request.url).origin;
  if (
    (request.headers.get("origin") &&
      request.headers.get("origin") !== origin) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return response(
      { error: "Open transcripts from your research dashboard." },
      403,
    );
  if (!env.FMP_API_KEY)
    return response(
      {
        error:
          "Private transcript access needs FMP configuration on the Worker.",
      },
      503,
    );
  const url = new URL(request.url),
    symbol = url.searchParams.get("symbol") || "",
    year = Number(url.searchParams.get("year")),
    quarter = Number(url.searchParams.get("quarter"));
  if (
    !/^[A-Z0-9][A-Z0-9.\-]{0,18}$/.test(symbol) ||
    !Number.isInteger(year) ||
    year < 2000 ||
    year > new Date().getUTCFullYear() + 1 ||
    ![1, 2, 3, 4].includes(quarter)
  )
    return response({ error: "Invalid transcript selection" }, 400);
  const key = [symbol, year, quarter].join(":");
  try {
    const saved = await env.RESEARCH_DB.prepare(
      "SELECT payload,fetched_at FROM provider_cache WHERE owner=? AND cache_key=?",
    )
      .bind(owner, key)
      .first();
    if (
      saved &&
      Date.now() - Date.parse(saved.fetched_at) >= 0 &&
      Date.now() - Date.parse(saved.fetched_at) < 86400000
    )
      return response(JSON.parse(saved.payload));
    const provider = await fetcher(
      "https://financialmodelingprep.com/stable/earning-call-transcript?" +
        new URLSearchParams({ symbol, year, quarter, apikey: env.FMP_API_KEY }),
      {
        headers: { Accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      },
    );
    if ([401, 402, 403].includes(provider.status))
      return response(
        {
          error:
            "FMP transcript endpoint access was denied for this key or plan.",
        },
        403,
      );
    if (provider.status === 429)
      return response(
        { error: "FMP transcript request limit reached. Try later." },
        429,
      );
    if (!provider.ok)
      return response({ error: "FMP transcript service is unavailable." }, 502);
    const reader = provider.body.getReader();
    let size = 0,
      parts = [];
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > 2 * 1024 * 1024) {
        await reader.cancel();
        return response({ error: "Transcript response is too large." }, 502);
      }
      parts.push(part.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
      bytes.set(part, offset);
      offset += part.length;
    }
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(data))
      return response(
        {
          error:
            "FMP transcript endpoint returned an error or unsupported response.",
        },
        502,
      );
    const item = data.find(
      (r) =>
        r.symbol === symbol &&
        Number(r.year) === year &&
        Number(r.quarter) === quarter,
    );
    if (
      !item ||
      typeof item.content !== "string" ||
      !item.content.trim() ||
      item.content.length > 250000
    )
      return response(
        { error: "No usable transcript text was returned." },
        404,
      );
    const stamp = Date.parse(item.date);
    if (!Number.isFinite(stamp) || stamp > Date.now() + 300000)
      return response({ error: "Invalid transcript date." }, 502);
    const clean = (text) =>
      String(text).split(env.FMP_API_KEY).join("[redacted]");
    const payload = {
      symbol,
      year,
      quarter,
      date: new Date(stamp).toISOString(),
      content: clean(item.content),
      provider: "FMP",
      retrieved_at_utc: new Date().toISOString(),
    };
    await env.RESEARCH_DB.prepare(
      "INSERT INTO provider_cache(owner,cache_key,payload,fetched_at) VALUES(?,?,?,?) ON CONFLICT(owner,cache_key) DO UPDATE SET payload=excluded.payload,fetched_at=excluded.fetched_at",
    )
      .bind(owner, key, JSON.stringify(payload), payload.retrieved_at_utc)
      .run();
    return response(payload);
  } catch {
    return response(
      {
        error:
          "Private transcript service is unavailable. Check its configuration and database migration.",
      },
      503,
    );
  }
}
