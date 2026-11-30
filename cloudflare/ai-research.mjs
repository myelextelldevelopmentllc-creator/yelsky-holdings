// Authenticated, bounded AI draft. Evidence is assembled and arithmetic checked here.
export function buildResearchEvidence(body) {
  const snapshot = body.snapshot && typeof body.snapshot === 'object' ? body.snapshot : {};
  const close = Number(snapshot.close?.close);
  const base = typeof body.assumptions?.base === 'number' ? body.assumptions.base : NaN;
  const bear = typeof body.assumptions?.bear === 'number' ? body.assumptions.bear : NaN;
  const calculations = {};
  if (Number.isFinite(close) && close > 0 && Number.isFinite(base) && base > 0)
    calculations.base_margin_pct = Number(((1 - close / base) * 100).toFixed(2));
  if (Number.isFinite(close) && close > 0 && Number.isFinite(bear) && bear >= 0)
    calculations.bear_change_pct = Number(((bear / close - 1) * 100).toFixed(2));
  const refs = [];
  if (snapshot.filing) refs.push({ id: 'F1', type: 'SEC filing', accession: String(snapshot.filing).slice(0, 30),
    period: String(snapshot.filing_period || '').slice(0, 10), facts: Array.isArray(snapshot.filing_facts) ? snapshot.filing_facts.slice(0, 12) : [] });
  for (const [index, item] of (Array.isArray(body.news) ? body.news : []).filter(item => item && typeof item === 'object').slice(0, 8).entries())
    refs.push({ id: 'N' + (index + 1), type: 'dated news', title: String(item.title || '').slice(0, 200),
      published_at_utc: String(item.published_at_utc || '').slice(0, 30),
      summary: String(item.summary || '').slice(0, 600), url: String(item.url || '').slice(0, 400) });
  for (const [index, source] of body.sources.entries())
    refs.push({ id: 'B' + (index + 1), type: 'Brain passage', citation: source.citation, text: source.text });
  return { ticker: body.ticker, question: body.question, thesis: String(body.thesis || '').slice(0, 2000),
    snapshot: { as_of: snapshot.as_of, annual_period: snapshot.annual_period,
      close: snapshot.close, trailing: snapshot.trailing, annual: snapshot.annual,
      model_type: snapshot.model_type }, calculations, references: refs };
}
// Deliberately deny hosted inference even if a legacy credential exists.
// Do not read request bodies, credentials, assets, or invoke a fetcher.
export async function draftResearch() {
  return new Response(JSON.stringify({ error: 'Hosted AI disabled: local evidence review remains available',
    code: 'hosted_inference_disabled' }), {
    status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store',
      'x-content-type-options': 'nosniff' },
  });
}
