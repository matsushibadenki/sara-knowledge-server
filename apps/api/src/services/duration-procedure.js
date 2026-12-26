import { sameDuration } from './duration-evidence.js';

// Use the source's field name in the approved title. A path such as
// `healthCheck.interval` keeps generic field names scoped to their parent.
const field = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/iu;
const splitCamelCase = (text) => text.normalize('NFKC')
  .replace(/([a-z0-9])([A-Z])/gu, '$1 $2').replace(/([A-Z])([A-Z][a-z])/gu, '$1 $2')
  .toLowerCase();

const intent = {
  exact: /\bdefault\b|既定|デフォルト|初期値|初期設定|默认|缺省/u,
  maximum: /\b(?:maximum|longest|at most|upper (?:limit|bound))\b|上限|最大|最長|最长|最多/u,
  minimum: /\b(?:minimum|shortest|at least|lower (?:limit|bound))\b|下限|最小|最短|至少/u,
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
const responseWait = {
  en: /\b(?:timeouts?|times? out|response (?:wait|deadline)|wait[^.!?]{0,42}(?:response|reply))\b/u,
  ja: /タイムアウト|応答待ち|(?:応答|返答|レスポンス)[^。！？]{0,12}待/u,
  'zh-CN': /超时|响应等待|(?:等待|等)[^。！？]{0,10}(?:响应|回复)/u,
};
const alternatives = /\b(?:or|versus)\b|または|それとも|或者|还是/u;
const qualifiedDuration = /\b(?:not|never|instead|except|examples?|less than|greater than)\b|ではない|ではなく|ただし|未満|超える|仅当|不是|并非|示例|例如|小于|大于/u;
const defaultClaim = /\bdefaults?\b|既定|デフォルト|初期値|默认|缺省/u;
const amount = '(\\d{1,9})';
const unit = '(seconds?|minutes?|秒(?:钟)?|分(?:钟)?)';
const durationValues = new RegExp(`(?<![\\w.+-])${amount}\\s*${unit}(?![a-z])`, 'gu');
const ranges = {
  en: new RegExp(`\\b(?:range(?: is|s from)?|between)\\s+${amount}\\s*(?:to|and|[–—-])\\s*${amount}\\s*${unit}(?![a-z])`, 'gu'),
  ja: new RegExp(`(?:範囲は?|範囲で)\\s*${amount}\\s*(?:~|〜|から|[–—-])\\s*${amount}\\s*${unit}`, 'gu'),
  'zh-CN': new RegExp(`(?:范围(?:为|是)?|可设为)\\s*${amount}\\s*(?:至|到|~|[–—-])\\s*${amount}\\s*${unit}`, 'gu'),
};
const technicalName = /`|\b[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*\b|\b[A-Za-z][A-Za-z0-9]*(?:[._-][A-Za-z][A-Za-z0-9]*)+\b/u;
const segmenters = Object.fromEntries(Object.keys(recurrence).map((language) => [
  language, new Intl.Segmenter(language, { granularity: 'word' }),
]));

function scopeTerms(text, segmenter, language) {
  const segments = [...segmenter.segment(text)].filter(({ isWordLike }) => isWordLike);
  const terms = new Set();
  for (const [i, { segment, index }] of segments.entries()) {
    if (segment.length >= 2 && /\p{L}/u.test(segment)) {
      const term = language === 'en' ? segment.replace(/^([a-z]{3,}[^isu])s$/u, '$1') : segment;
      terms.add(term);
    }
    const next = segments[i + 1];
    // ICU can split a two-character Han noun into single characters.
    if (next?.index === index + segment.length && /^\p{Script=Han}{2}$/u.test(segment + next.segment)) {
      terms.add(segment + next.segment);
    }
  }
  return terms;
}

function passageDuration(clause, operator, role, language) {
  const [valueMatch, ...extra] = [...clause.matchAll(durationValues)];
  if (!valueMatch || extra.length) return null;
  const [range, ...moreRanges] = [...clause.matchAll(ranges[language])];
  if (moreRanges.length) return null;
  let [, value, unit] = valueMatch;
  if (operator === 'exact') {
    if (range || !defaultClaim.test(clause) || intent.minimum.test(clause) || intent.maximum.test(clause)) return null;
    if (role === 'recurrence' && ![...clause.matchAll(recurrenceValue[language])].some(([, n, u]) => n === value && u === unit)) return null;
  } else {
    if (range) {
      const [, low, high, rangeUnit] = range;
      if (Number(low) > Number(high)) return null;
      value = operator === 'minimum' ? low : high;
      unit = rangeUnit;
    } else if (!intent[operator].test(clause) || defaultClaim.test(clause) ||
        intent[operator === 'minimum' ? 'maximum' : 'minimum'].test(clause)) return null;
  }
  return { operator, value: Number(value), unit: /^(?:sec|秒)/u.test(unit) ? 'second' : 'minute' };
}

function reviewedContext(question, normalized, candidates, language, operator) {
  const patterns = { recurrence: recurrence[language], response_wait: responseWait[language] };
  const roles = Object.keys(patterns).filter((role) => patterns[role]?.test(normalized));
  if (!roles.length || technicalName.test(question)) return null;
  if (roles.length > 1 || alternatives.test(normalized)) return { id: null, reason: 'ambiguous_procedure' };
  const [role] = roles;
  const requested = patterns[role];
  const other = patterns[role === 'recurrence' ? 'response_wait' : 'recurrence'];
  const segmenter = segmenters[language];
  const questionTerms = scopeTerms(normalized, segmenter, language);
  const possibleIds = new Set();
  const verifiedIds = new Set();
  for (const { id, subject, passage, assertion } of candidates) {
    if (passage.length > 2000 || !requested.test(passage)) continue;
    const subjectTerms = [...scopeTerms(subject, segmenter, language)];
    if (subjectTerms.length < 2 || !subjectTerms.every((term) => questionTerms.has(term))) continue;
    let fact;
    try { fact = JSON.parse(assertion); } catch { continue; }
    if (fact?.operator !== operator) continue;
    const clauses = passage.split(/\r?\n|[。！？!?;；]+|\.(?=\s|$)/u);
    const [clause, ...others] = clauses.filter((text) => requested.test(text));
    if (!clause) continue;
    possibleIds.add(id);
    if (others.length || other.test(clause) || qualifiedDuration.test(clause)) continue;
    const clauseTerms = scopeTerms(clause, segmenter, language);
    if (!subjectTerms.every((term) => clauseTerms.has(term))) continue;
    if (sameDuration(passageDuration(clause, operator, role, language), fact)) verifiedIds.add(id);
  }
  if (possibleIds.size > 1) return { id: null, reason: 'ambiguous_procedure' };
  if (!verifiedIds.size) return null;
  return { id: verifiedIds.values().next().value, operator, basis: `approved_${role}`, reason: null };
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
  if (!ids.size) {
    const contextual = reviewedContext(question.normalize('NFKC'), normalized, candidates, language, operators[0]);
    if (contextual) return contextual;
  }
  if (!ids.size) return { id: null, reason: 'unresolved_procedure' };
  return { id: ids.values().next().value, operator: operators[0], reason: null };
}
