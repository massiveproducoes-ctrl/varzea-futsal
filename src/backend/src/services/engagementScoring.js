const MIN_HOT_INTERACTIONS = 5;
const MAX_HOT_ITEMS = 3;
const HOT_TOP_FRACTION = 0.15;

export function getReactionsTotal(reactions) {
  if (!reactions || typeof reactions !== 'object') return 0;
  return (
    Math.max(0, Number(reactions.brabo) || 0) +
    Math.max(0, Number(reactions.absurdo) || 0) +
    Math.max(0, Number(reactions.respeito) || 0)
  );
}

export function computeVelocityScore(moment, nowMs = Date.now()) {
  const likes = Math.max(0, Number(moment?.likes_count) || 0);
  const reactionsTotal = getReactionsTotal(moment?.reactions);
  const ts = Date.parse(moment?.published_at || moment?.created_at || '');
  const hours = Number.isNaN(ts) ? 0 : Math.max(0, (nowMs - ts) / 3_600_000);
  return (likes + 2 * reactionsTotal) / Math.pow(hours + 2, 1.5);
}

/**
 * Pure engagement velocity scorer.
 * Marks up to top 15% of eligible non-live/non-promo moments (capped at max 3,
 * minimum 5 interactions) with `is_hot: true`.
 */
export function computeHotFlags(moments = [], now = new Date()) {
  if (!Array.isArray(moments) || moments.length === 0) return [];
  const nowMs = now instanceof Date ? now.getTime() : Number(now) || Date.now();

  const scoredEligible = [];
  for (let i = 0; i < moments.length; i += 1) {
    const m = moments[i];
    if (!m) continue;
    const isLiveOrPromo =
      Boolean(m.is_live) || m.content_type === 'live' || m.content_type === 'promo';
    if (isLiveOrPromo) continue;

    const likes = Math.max(0, Number(m.likes_count) || 0);
    const reactionsTotal = getReactionsTotal(m.reactions);
    if (likes + reactionsTotal < MIN_HOT_INTERACTIONS) continue;

    scoredEligible.push({
      index: i,
      score: computeVelocityScore(m, nowMs),
      total: likes + reactionsTotal,
    });
  }

  scoredEligible.sort((a, b) => b.score - a.score || b.total - a.total || a.index - b.index);

  const hotCount =
    scoredEligible.length > 0
      ? Math.min(MAX_HOT_ITEMS, Math.max(1, Math.ceil(scoredEligible.length * HOT_TOP_FRACTION)))
      : 0;

  const hotIndices = new Set(scoredEligible.slice(0, hotCount).map((entry) => entry.index));

  return moments.map((m, idx) => ({
    ...m,
    is_hot: hotIndices.has(idx),
  }));
}
