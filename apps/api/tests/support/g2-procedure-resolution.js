import { cases } from './g2-language-cases.js';

const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });
const terms = (text) => [...segmenter.segment(text)].filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
const duration = /どのくらい|どれくらい|どの程度|時間|何[分秒]/u;
const conditioning = /(?:環境|湿度)(?:に|へ)\s*(?:(?:なじませ|馴染ませ|順応させ|合わせ)(?:る|て))|調湿/u;

function containsSubject(words, subject) {
  if (subject.length < 2) return false;
  return words.some((word, start) => {
    if (word !== subject[0]) return false;
    let next = start + 1;
    for (const term of subject.slice(1)) {
      const match = words.slice(next, next + 3).findIndex((token) => token === term || token === term + '材');
      if (match < 0) return false;
      next += match + 1;
    }
    return true;
  });
}

export function resolveProcedure(question, language, catalog = cases) {
  const normalized = question.normalize('NFKC').toLowerCase();
  const locale = ['en', 'ja', 'zh-CN'].indexOf(language);
  const exact = catalog.filter(({ aliases }) => normalized.includes(aliases[locale]));
  if (exact.length > 1) return { id: null, reason: 'ambiguous_procedure' };
  if (language !== 'ja' || !duration.test(normalized)) {
    return exact.length ? { id: exact[0].id, reason: null } : { id: null, reason: 'unresolved_procedure' };
  }

  const words = terms(normalized);
  const candidates = catalog.flatMap((item) => {
    const [subject, action] = item.aliases[locale].split('の');
    if (exact.includes(item)) return [{ id: item.id, actionMatches: true }];
    if (!action || !containsSubject(words, terms(subject))) return [];
    return [{ id: item.id, actionMatches: action === '調湿' ? conditioning.test(normalized) : normalized.includes(action) }];
  });
  if (candidates.length > 1) return { id: null, reason: 'ambiguous_procedure' };
  const [candidate] = candidates;
  return candidate?.actionMatches ? { id: candidate.id, reason: null } : { id: null, reason: 'unresolved_procedure' };
}
