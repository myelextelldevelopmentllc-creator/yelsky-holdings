// Broad-market questions use the full private index for retrieval and a dated public snapshot.
let marketQuestionSources = [];
function marketQuestionPassages(question, passages, limit = 8) {
  const terms = [...new Set(brainTokens(question))];
  if (/crash|sell.?off|bear market|recession/i.test(question))
    terms.push('drawdown', 'credit', 'liquidity', 'volatility', 'breadth', 'recession');
  const scored = passages.filter(passage => !/^user_uploads\/(?:0[0-6]_|YELSKY_master|BRAIN_MANIFEST|manifest\.json|documents\.jsonl)/i.test(passage.source_path)).map(passage => {
    const title = passage.title.toLowerCase(), body = passage.text.toLowerCase();
    const score = terms.reduce((total, term) => total +
      (body.includes(term) ? 1 : 0) + (title.includes(term) ? 3 : 0), 0);
    return { passage, score };
  }).filter(item => item.score > 0).sort((a, b) =>
    b.score - a.score || a.passage.chunk_id.localeCompare(b.passage.chunk_id));
  const counts = new Map(), selected = [];
  for (const item of scored) {
    const id = item.passage.document_id;
    if ((counts.get(id) || 0) >= 2) continue;
    counts.set(id, (counts.get(id) || 0) + 1);
    selected.push(item.passage);
    if (selected.length === limit) break;
  }
  return selected;
}
function marketQuestionReview() {
  const question = $('brain-market-question').value.trim();
  const host = $('brain-market-evidence'), status = $('brain-market-status');
  host.replaceChildren();
  if (!question) { status.textContent = 'Enter a market question first.'; return false; }
  const packet = report.market_evidence || {};
  marketQuestionSources = marketQuestionPassages(question, brainPassages);
  status.textContent = 'Evidence review · snapshot ' + (packet.as_of || report.as_of) +
    ' · ' + marketQuestionSources.length + ' relevant Brain passages selected from ' +
    brainPassages.length + ' imported passages.';
  host.append(tn('h4', 'What the evidence can support'));
  if (/crash|sell.?off|bear market|recession/i.test(question))
    host.append(tn('p', 'Insufficient evidence to decide whether a market crash is beginning. A single dated ETF close is not a trend. Review credit and economic changes below, then obtain verified multi-day index returns, breadth, volatility and current primary releases before making a stronger claim.', 'val-alert'));
  else host.append(tn('p', 'These are dated observations and historical research leads. The optional AI draft can synthesize them after private model access is configured; verify its claims before using them.', 'val-note'));
  host.append(tn('p', 'Macro feed: ' + (packet.macro_status || 'unavailable') +
    ' · News feed: ' + (packet.news_status || 'unavailable') +
    ' · Financial cutoff: ' + (packet.as_of || report.as_of), 'val-note'));
  const benchmark = packet.benchmarks || {};
  if (!Object.keys(benchmark).length)
    host.append(tn('p', 'No dated broad-market ETF closes available in this snapshot.', 'val-note'));
  for (const ticker of ['SPY', 'QQQ', 'DIA', 'IWM']) {
    const item = benchmark[ticker];
    if (Number.isFinite(item?.close))
      host.append(tn('p', ticker + ' · $' + item.close.toFixed(2) + ' close on ' + item.as_of +
        ' · ' + (item.source || 'source unavailable'), 'val-note'));
  }
  for (const item of packet.series || []) {
    const latest = item.latest, comparison = item.comparison;
    if (!Number.isFinite(latest?.value)) continue;
    const change = Number.isFinite(comparison?.value) ?
      ' · prior ' + comparison.value + ' on ' + comparison.date : ' · comparison unavailable';
    const line = tn('p', item.label + ': ' + latest.value + ' (' + item.units + ') on ' +
      latest.date + change + ' · ' + item.status, 'val-note');
    if (typeof item.source === 'string' && /^https:\/\/fred\.stlouisfed\.org\/series\//.test(item.source)) {
      const link = tn('a', 'FRED source ↗'); link.href = item.source;
      link.target = '_blank'; link.rel = 'noopener noreferrer'; line.append(' ', link);
    }
    host.append(line);
  }
  if ((packet.headlines || []).length) {
    host.append(tn('h4', 'Dated news leads'));
    for (const [index, item] of packet.headlines.entries()) {
      const line = tn('p', '[N' + (index + 1) + '] ' + item.title + ' · ' +
        item.published_at_utc + ' · ' + (item.summary || 'Summary unavailable'), 'val-note');
      const url = safeArticleLink(item);
      if (url) {
        const link = tn('a', 'Open publisher ↗'); link.href = url;
        link.target = '_blank'; link.rel = 'noopener noreferrer'; line.append(' ', link);
      }
      host.append(line);
    }
  }
  const gaps = tn('ul');
  for (const gap of packet.limits || []) gaps.append(tn('li', gap));
  host.append(tn('h4', 'Missing evidence'), gaps);
  if (marketQuestionSources.length) {
    host.append(tn('h4', 'Relevant Brain passages'));
    marketQuestionSources.forEach((source, index) =>
      host.append(tn('p', '[B' + (index + 1) + '] ' + brainCitation(source) + ' · ' +
        source.text.slice(0, 350), 'val-note')));
  } else host.append(tn('p', 'Import the private Brain index to add research passages.', 'val-note'));
  return true;
}
$('brain-market-sample').onclick = () => {
  $('brain-market-question').value = 'Is the stock market in the early stages of a crash?';
  marketQuestionReview();
};
$('brain-market-review').onclick = marketQuestionReview;
async function marketAIRequest(payload) {
  let response;
  try {
    response = await fetch('/api/ai/market', { method: 'POST', credentials: 'same-origin',
      redirect: 'error', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload) });
  } catch { throw Error('Sign in to private research to request an AI draft.'); }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error ||
    (response.status === 401 ? 'Sign in to private research first.' :
      'AI draft failed (HTTP ' + response.status + ').'));
  return result;
}
$('brain-market-ai').onclick = async () => {
  if (!marketQuestionReview()) return;
  const status = $('brain-market-status'), host = $('brain-market-answer');
  host.replaceChildren();
  status.textContent = 'Preparing a cited broad-market draft…';
  try {
    const result = await marketAIRequest({ question: $('brain-market-question').value.trim(),
        snapshot_id: report.snapshot_id,
        sources: marketQuestionSources.map(source => ({ citation: brainCitation(source),
          text: source.text.slice(0, 900) })) });
    if (typeof result.memo !== 'string') throw Error('AI draft unavailable.');
    host.append(tn('p', result.memo, 'brain-passage'));
    if (Array.isArray(result.references)) {
      const refs = tn('details'); refs.append(tn('summary', 'Sources supplied to this answer'));
      for (const ref of result.references) refs.append(tn('p', ref.id + ' · ' +
        (ref.citation || ref.label || ref.title || 'Dated source'), 'val-note'));
      host.append(refs);
    }
    status.textContent = 'AI draft · snapshot ' + result.as_of + ' · verify every claim and original source.';
  } catch (error) {
    status.textContent = error.message + ' The evidence review above remains available without an AI provider.';
  }
};
