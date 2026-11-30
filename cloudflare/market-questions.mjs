// Authenticated broad-market AI. Current facts come from a published asset, not client claims.
export function marketReferences(packet, sources) {
  const refs = [];
  for (const [index, item] of (packet.series || []).slice(0, 12).entries())
    refs.push({ id: 'M' + (index + 1), type: 'dated economic observation',
      label: item.label, units: item.units, status: item.status, source: item.source,
      latest: item.latest, comparison: item.comparison });
  for (const [index, ticker] of ['SPY', 'QQQ', 'DIA', 'IWM'].entries()) {
    const quote = packet.benchmarks?.[ticker];
    if (quote) refs.push({ id: 'P' + (index + 1), type: 'single dated ETF close',
      label: ticker, close: quote.close, date: quote.as_of, source: quote.source });
  }
  for (const [index, item] of (packet.headlines || []).slice(0, 6).entries())
    refs.push({ id: 'N' + (index + 1), type: 'dated news summary',
      title: item.title, summary: item.summary, date: item.published_at_utc, url: item.url });
  for (const [index, item] of sources.entries())
    refs.push({ id: 'B' + (index + 1), type: 'historical Brain passage',
      citation: item.citation, text: item.text });
  return refs;
}
// Deliberately deny hosted inference even if a legacy credential exists.
// Do not read request bodies, credentials, assets, or invoke a fetcher.
export async function draftMarketAnswer() {
  return new Response(JSON.stringify({ error: 'Hosted AI disabled: local evidence review remains available',
    code: 'hosted_inference_disabled' }), {
    status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store',
      'x-content-type-options': 'nosniff' },
  });
}
