import { sameDuration } from './duration-evidence.js';

// Use the source's field name in the approved title. A path such as
// `healthCheck.interval` keeps generic field names scoped to their parent.
const field = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/iu;
const splitCamelCase = (text) => text.normalize('NFKC')
  .replace(/([a-z0-9])([A-Z])/gu, '$1 $2').replace(/([A-Z])([A-Z][a-z])/gu, '$1 $2')
  .toLowerCase();

const intent = {
  exact: /\bdefault\b|既定|デフォルト|初期値|默认|缺省/u,
  maximum: /\b(?:maximum|at most|upper (?:limit|bound))\b|上限|最大|最長|最长|最多/u,
  minimum: /\b(?:minimum|at least|lower (?:limit|bound))\b|下限|最小|最短|至少/u,
};

const recurrence = {
  en: /\b(?:how often|how frequently|frequency|intervals?|cadence|every|between (?:runs|checks))\b/u,
  ja: /頻度|間隔|周期|(?:秒|分)ごと|おき/u,
  'zh-CN': /频率|间隔|周期|每隔|多久[^。！？?？]{0,12}一次/u,
};
const recurrenceValue = {
  en: /\b(?:interval (?:of|is|defaults? to)|every)\s+(\d{1,9})\s*(seconds?|minutes?)\b/gu,
  ja: /(?<![\d.+-])(\d{1,9})\s*(秒|分)(?:間隔|ごと|おき)/gu,
  'zh-CN': /(?:每隔|间隔为?)\s*(\d{1,9})\s*(秒(?:钟)?|分(?:钟)?)/gu,
};
const mixedQuestion = /\b(?:or|versus|wait|timeout|times? out|deadline)\b|または|それとも|タイムアウト|待機時間|応答待ち|或者|还是|超时|等待多久|等多久/u;
const qualifiedRecurrence = /\b(?:not|never|instead|except|examples?)\b|ではない|ではなく|ただし|仅当|不是|并非|示例|例如/u;
const technicalName = /`|\b[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*\b|\b[A-Za-z][A-Za-z0-9]*(?:[._-][A-Za-z][A-Za-z0-9]*)+\b/u;
const segmenters = Object.fromEntries(Object.keys(recurrence).map((language) => [
  language, new Intl.Segmenter(language, { granularity: 'word' }),
]));

function scopeTerms(text, segmenter) {
  const segments = [...segmenter.segment(text)].filter(({ isWordLike }) => isWordLike);
  const terms = new Set();
  for (const [i, { segment, index }] of segments.entries()) {
    if (segment.length >= 2 && /\p{L}/u.test(segment)) terms.add(segment);
    const next = segments[i + 1];
    // ICU can split a two-character Han noun into single characters.
    if (next?.index === index + segment.length && /^\p{Script=Han}{2}$/u.test(segment + next.segment)) {
      terms.add(segment + next.segment);
    }
  }
  return terms;
}

function reviewedRecurrence(question, normalized, candidates, language) {
  if (!recurrence[language]?.test(normalized) || technicalName.test(question) || mixedQuestion.test(normalized)) return null;
  const segmenter = segmenters[language];
  const questionTerms = scopeTerms(normalized, segmenter);
  const hits = candidates.filter(({ subject, passage }) => {
    if (typeof passage !== 'string' || passage.length > 2000 || !recurrence[language].test(passage)) return false;
    const scope = scopeTerms(subject, segmenter);
    if (scope.size < 2 || ![...scope].every((term) => questionTerms.has(term))) return false;
    const evidenceTerms = scopeTerms(passage, segmenter);
    return [...scope].every((term) => evidenceTerms.has(term));
  });
  if (new Set(hits.map(({ id }) => id)).size > 1) return { id: null, reason: 'ambiguous_procedure' };

  // The passage identifies the requested interval. The reviewed typed assertion
  // has to agree with its amount, and remains the authority for the answer.
  for (const { id, subject, passage, assertion } of hits) {
    let fact;
    try { fact = JSON.parse(assertion); } catch { continue; }
    if (fact?.operator !== 'exact') continue;
    const clauses = passage.split(/\r?\n|[。！？!?;；]+|\.(?=\s|$)/u);
    const [clause, ...others] = clauses.filter((text) => recurrence[language].test(text));
    if (others.length || !clause || qualifiedRecurrence.test(clause) ||
        !/\bdefaults?\b|既定|デフォルト|初期値|默认|缺省/u.test(clause)) continue;
    const clauseTerms = scopeTerms(clause, segmenter);
    if (![...scopeTerms(subject, segmenter)].every((term) => clauseTerms.has(term))) continue;
    const [match, ...extra] = [...clause.matchAll(recurrenceValue[language])];
    if (!match || extra.length) continue;
    const [, amount, unit] = match;
    const value = { operator: 'exact', value: Number(amount), unit: /^(?:sec|秒)/u.test(unit) ? 'second' : 'minute' };
    if (sameDuration(value, fact)) return { id, operator: 'exact', basis: 'approved_recurrence', reason: null };
  }
  return null;
}

export function discoverDurationProcedure(question, titles, language) {
  const normalized = question.normalize('NFKC').toLowerCase();
  const operators = Object.keys(intent).filter((operator) => intent[operator].test(normalized));
  if (operators.length > 1) return { id: null, reason: 'ambiguous_procedure' };
  if (!operators.length) return { id: null, reason: 'unresolved_procedure' };

  const ids = new Set();
  const candidates = [];
  for (const { title, procedure_id: id, passage, assertion } of titles) {
    if (title.length > 500) continue;
    const parts = title.split('`');
    const name = parts[1];
    if (parts.length !== 3 || name.length > 100 || !field.test(name)) continue;
    const words = splitCamelCase(name).split(/[\s._-]+/u);
    if (words.length < 2) continue;
    const literal = name.toLowerCase().replaceAll('.', '\\.');
    const spelling = new RegExp(`(?<![a-z0-9_.-])(?:${literal}|${words.join('[\\s._-]+')})(?![a-z0-9_-]|\\.[a-z0-9])`, 'u');
    if (spelling.test(normalized)) ids.add(id);
    if (passage) candidates.push({ id, passage: passage.normalize('NFKC').toLowerCase(), assertion,
      subject: `${parts[0]} ${parts[2]}`.normalize('NFKC').toLowerCase() });
  }
  if (ids.size > 1) return { id: null, reason: 'ambiguous_procedure' };
  if (!ids.size && operators[0] === 'exact') {
    const contextual = reviewedRecurrence(question.normalize('NFKC'), normalized, candidates, language);
    if (contextual) return contextual;
  }
  if (!ids.size) return { id: null, reason: 'unresolved_procedure' };
  return { id: ids.values().next().value, operator: operators[0], reason: null };
}
