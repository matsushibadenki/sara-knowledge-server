// Offline evaluation policy. Rank groups by the strongest match in the
// retrieved, already-authorized descriptions. Ties keep retrieval order.
const minimumMatch = 0.24;
const minimumGain = 0.07;

function grams(text) {
  const points = Array.from(text.normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim());
  const tokens = new Set();
  for (const width of [2, 3]) {
    for (let start = 0; start <= points.length - width; start++) {
      tokens.add(points.slice(start, start + width).join(''));
    }
  }
  return tokens;
}

export function matchPolicyGroup(query, ranked) {
  if (!ranked.length) return [];
  const queryGrams = grams(query);
  const scores = new Map();
  for (const { relation_id: group, text } of ranked) {
    const { description } = JSON.parse(text);
    // The fixture prefixes descriptions with the API name. Score the
    // prose only, so the symbol returned by the model cannot drive routing.
    const marker = description.indexOf(' — ');
    const documentGrams = grams(marker < 0 ? description : description.slice(marker + 3));
    let shared = 0;
    for (const gram of queryGrams) if (documentGrams.has(gram)) shared++;
    const score = 2 * shared / (queryGrams.size + documentGrams.size || 1);
    scores.set(group, Math.max(scores.get(group) ?? 0, score));
  }

  const leading = ranked[0].relation_id;
  let best = leading;
  for (const [group, score] of scores) {
    if (score > scores.get(best)) best = group;
  }
  const preferred = scores.get(best) >= minimumMatch && scores.get(best) - scores.get(leading) >= minimumGain
    ? best : leading;
  return ranked.filter(({ relation_id }) => relation_id === preferred);
}
