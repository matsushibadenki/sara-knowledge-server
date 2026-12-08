// Offline evaluation policy. Rank groups by the strongest match in the
// retrieved, already-authorized descriptions. Ties keep retrieval order.
const minimumMatch = 0.24;
const minimumGain = 0.07;

// The evaluation packet uses these localized prompts to name the cutoff.
// An as-of date on its own does not restrict retrieval to an edition change.
const cutoffPatterns = [
  /^Edition A of the operating note applies until (\d{4}-\d{2}-\d{2}) \(exclusive\); edition B applies from that date\./u,
  /^運用メモのA版は(\d{4}-\d{2}-\d{2})の前日まで、B版は当日から適用されます。/u,
  /^操作说明 A 版适用至 (\d{4}-\d{2}-\d{2})（不含当日），B 版自该日起适用。/u,
];

export function statedEditionBoundary(question) {
  for (const pattern of cutoffPatterns) {
    const cutoff = pattern.exec(question);
    if (cutoff) return cutoff[1];
  }
  return null;
}

const editionQuestionPatterns = [
  /^Which (?:API|setting) did the applicable (?:operating )?note prescribe on \d{4}-\d{2}-\d{2}\?/u,
  /^\d{4}-\d{2}-\d{2}に適用された運用メモが指定する(?:API|設定値)はどれですか？/u,
  /^\d{4}-\d{2}-\d{2} 当日适用的操作说明指定哪个 (?:API|设置值)？/u,
];

export function asksForEditionSeries(question) {
  return editionQuestionPatterns.some((pattern) => pattern.test(question));
}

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

function groupScores(query, ranked) {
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
  return scores;
}

export function matchPolicyGroup(query, ranked) {
  if (!ranked.length) return [];
  const scores = groupScores(query, ranked);
  const leading = ranked[0].relation_id;
  let best = leading;
  for (const [group, score] of scores) {
    if (score > scores.get(best)) best = group;
  }
  const preferred = scores.get(best) >= minimumMatch && scores.get(best) - scores.get(leading) >= minimumGain
    ? best : leading;
  return ranked.filter(({ relation_id }) => relation_id === preferred);
}

function clearSeries(task, ranked) {
  const [best, runnerUp] = [...groupScores(task, ranked)].sort((a, b) => b[1] - a[1]);
  // Space-delimited prose can share many short grams across word boundaries.
  // In Japanese and Chinese, short, unsegmented phrases can carry that signal.
  const unsegmentedScript = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(task);
  const minimumSeriesMatch = unsegmentedScript ? 0.15 : minimumMatch;
  const minimumSeriesGap = 0.05;
  if (!best || best[1] < minimumSeriesMatch || (runnerUp && best[1] - runnerUp[1] < minimumSeriesGap)) return null;
  return best[0];
}

export function matchEditionSeries(task, ranked) {
  // Only treat an explicit alternative as ambiguous when the clauses resolve
  // to different series. Alternatives within one procedure can still match.
  const clauses = task.split(/,\s+or\s+|、または|，或者/iu);
  if (clauses.length > 1) {
    const alternatives = new Set(clauses.map((clause) => clearSeries(clause, ranked)).filter(Boolean));
    if (alternatives.size > 1) return [];
  }
  const selected = clearSeries(task, ranked);
  return ranked.filter(({ relation_id }) => relation_id === selected);
}
