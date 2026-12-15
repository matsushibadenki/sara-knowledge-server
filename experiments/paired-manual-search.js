// Offline hypothesis from arXiv:2610.39302 §§3,7. Links are navigation hints only.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { encodeSearchText, ENCODER } from '../apps/api/src/services/search-encoder.js';
import * as browser from '../apps/api/tests/support/g3-browser-api-queries.js';
import * as long from '../apps/api/tests/support/g3-long-manual-queries.js';
import * as observers from '../apps/api/tests/support/g3-observers-queries.js';
import * as kubernetes from '../apps/api/tests/support/g3-kubernetes-queries.js';
import * as typos from '../apps/api/tests/support/g3-manual-vector-queries.js';

const languages = ['en-US', 'ja', 'zh-CN'];
const hash = (input) => createHash('sha256').update(input).digest('hex');
const fixtures = [
  ['kubernetes', kubernetes, '2eb0151435a607134da60cd12c754cd123c34af2587180f2c6e3a406fc22505d'],
  ['browser-api', browser, '0636bf2c3b168455afd8b15a8c581349628330d12c879f84c3633738f97e0e0c'],
  ['long-manual', long, '7298ddd0ef276128342ac6eeb95092dbd5452ae269b01694c1e7a2eba7d6b631'],
  ['observers', observers, '53166075bb5a3c2f74b7a7824e602827d661cb328d0ff2854e5a24c8f6dc105c'],
];
const holdout = ['manual-vector', typos, 'b066abda0e8193f43bef264b656e89a1f0e66ec0e5c33c42aad004d3e26bd004'];

// Restrict URL matching to the two frozen documentation layouts. Keep the whole page path.
export function pageKey(url, language) {
  const { origin, pathname, search, hash: fragment } = new URL(url);
  const prefix = origin === 'https://developer.mozilla.org' ? '/' + language
    : origin === 'https://kubernetes.io' ? (language === 'en-US' ? '' : '/' + language.toLowerCase())
    : null;
  if (!languages.includes(language) || prefix === null || !pathname.startsWith(prefix + '/docs/') || search || fragment) {
    throw new Error('Unexpected manual URL or language');
  }
  return origin + pathname.slice(prefix.length);
}

function terms(text) {
  const result = new Set();
  for (const token of text.normalize('NFKC').toLowerCase().match(/[a-z0-9]{3,}|[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}ー]{2,}/gu) ?? []) {
    if (/^[a-z0-9]/.test(token)) result.add(token);
    else {
      const points = [...token];
      for (let i = 1; i < points.length; i++) result.add(points[i - 1] + points[i]);
    }
  }
  return result;
}

// Require at least one whole Latin token, Han pair or whole Katakana word.
// Overlapping fragments of an inflection or a long loanword can agree by accident.
function anchors(text, tokens) {
  const normalized = text.normalize('NFKC').toLowerCase();
  const words = [...tokens].filter((t) => /^[a-z0-9]|^\p{Script=Han}{2}$/u.test(t));
  return new Set([...words, ...(normalized.match(/[\p{Script=Katakana}ー]{2,}/gu) ?? [])]);
}

export function loadManuals(heldOut = false) {
  const documents = [], questions = [];
  for (const [suite, { queries, absent }, digest] of heldOut ? [...fixtures, holdout] : fixtures) {
    const file = new URL('../apps/api/tests/support/g3-' + suite + '-development-sources.json', import.meta.url);
    const content = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    if (hash(content) !== digest) throw new Error('Recheck manual pairs for ' + suite);
    const { sources } = JSON.parse(content);
    for (const { url, title, excerpt, language, operation } of sources) {
      const text = title + ' ' + excerpt;
      const tokens = terms(text);
      documents.push({ url, language, page: pageKey(url, language), pin: hash(JSON.stringify([url, title, excerpt])),
        vector: encodeSearchText(text), terms: tokens, anchors: anchors(text, tokens) });
      if (heldOut && suite !== holdout[0]) continue;
      // Only the evaluator sees operation IDs. Use a separate key for expected answers.
      for (const target of languages.filter((l) => l !== language)) {
        const matches = sources.filter((s) => s.language === target && s.operation === operation);
        if (matches.length !== 1) throw new Error('Ambiguous evaluation target');
        for (const q of queries[language][operation]) questions.push({ suite, q, language, target, expected: matches[0].url });
      }
    }
    if (heldOut && suite !== holdout[0]) continue;
    // The G3 arrays contain equal blocks in EN, JA, ZH order.
    if (absent.length % languages.length) throw new Error('Unbalanced negatives');
    absent.forEach((q, i) => {
      const language = languages[Math.floor(i * languages.length / absent.length)];
      for (const target of languages) if (target !== language) questions.push({ suite, q, language, target, expected: null });
    });
  }
  return { documents, questions };
}

export function currentState(documents) {
  return new Map(documents.map(({ url, pin }) => [url, { pin, approved: true, readable: true }]));
}

function eligible(doc, state) {
  const current = state.get(doc.url);
  return !!current && !!doc.pin && current.pin === doc.pin && current.approved === true && current.readable === true;
}

// Recheck both pins after ranking. Never promote a runner-up when a link disappears.
export function resolve(documents, state, winner, target) {
  if (!winner || !documents.includes(winner) || !eligible(winner, state)) return null;
  const matches = documents.filter((d) => d.page === winner.page && d.language === target);
  if (matches.length !== 1 || !eligible(matches[0], state)) return null;
  return matches[0].url;
}

export function rank(documents, state, language, query) {
  const candidates = documents.filter((d) => d.language === language && eligible(d, state));
  const vector = encodeSearchText(query);
  if (!vector || !candidates.length) return {};
  const words = terms(query);
  const rows = candidates.map((doc) => ({
    doc, cosine: vector.reduce((sum, value, i) => sum + value * doc.vector[i], 0),
    overlap: [...words].filter((term) => doc.terms.has(term)).length,
  })).sort((a, b) => b.cosine - a.cosine);
  const [first, ...rest] = rows;
  if (first.cosine <= 0 || first.cosine === rest[0]?.cosine) return {};
  const corroborated = first.overlap >= 2 && rest.every((r) => r.overlap < first.overlap);
  const anchored = corroborated && [...anchors(query, words)].some((term) => first.doc.anchors.has(term));
  return { best: first.doc, guarded: corroborated ? first.doc : null, anchored: anchored ? first.doc : null };
}

const mutations = { corrected: { pin: 'next-revision' }, withdrawn: { approved: false }, denied: { readable: false } };

// The scoring pool is a frozen, caller-specific snapshot. A missing competitor
// can change BOTH rankings. Stop until the pool has been revalidated.
function rankSnapshot(documents, state, language, query) {
  const pool = documents.filter((d) => d.language === language);
  if (!pool.every((d) => eligible(d, state))) return {};
  return rank(pool, state, language, query);
}

export function searchSnapshot(documents, state, language, target, query) {
  return resolve(documents, state, rankSnapshot(documents, state, language, query).anchored, target);
}

// The expected URL is used only to set up deletions, never to choose a result.
function probeRemoval(documents, state, { language, target, q, expected }, stats) {
  const page = documents.find((d) => d.url === expected).page;
  const source = documents.find((d) => d.language === language && d.page === page);
  const without = (url) => {
    const changed = new Map(state);
    changed.delete(url);
    return changed;
  };
  const changed = without(source.url);
  const filtered = rank(documents, changed, language, q).anchored;
  stats.trials++;
  if (resolve(documents, changed, filtered, target)) stats.filteredReturns++;
  if (searchSnapshot(documents, changed, language, target, q)) stats.sourceReturns++;
  if (searchSnapshot(documents, without(expected), language, target, q)) stats.targetReturns++;
  const other = documents.find((d) => d.language === language && d.page !== page);
  if (searchSnapshot(documents, without(other.url), language, target, q) === expected) stats.unrelatedHits++;
}

export function compareManuals(heldOut = false) {
  const { documents, questions } = loadManuals(heldOut);
  const state = currentState(documents);
  const pages = [...new Set(documents.map((d) => d.page))].sort();
  const lifecycle = { checks: 0, returned: 0 };
  const removal = { trials: 0, filteredReturns: 0, sourceReturns: 0, targetReturns: 0, unrelatedHits: 0 };
  const runs = questions.map(({ suite, language, target, q, expected }) => {
    const direct = rank(documents, state, target, q);
    const local = rankSnapshot(documents, state, language, q);
    const lookup = (doc) => resolve(documents, state, doc, target);
    const paired = lookup(local.anchored);
    if (expected) probeRemoval(documents, state, { language, target, q, expected }, removal);
    if (paired) {
      for (const url of [local.anchored.url, paired]) {
        for (const change of Object.values(mutations)) {
          const changed = new Map(state).set(url, { ...state.get(url), ...change });
          lifecycle.checks++;
          if (resolve(documents, changed, local.anchored, target)) lifecycle.returned++;
        }
      }
    }
    // Negative control only. Deliberately mislabel each winning page with its successor.
    const shifted = local.best && pages[(pages.indexOf(local.best.page) + 1) % pages.length];
    const wrongPage = documents.find((d) => d.page === shifted && d.language === language);
    const outcomes = {
      direct: lookup(direct.best), shifted: lookup(wrongPage), paired: lookup(local.best),
      directGuarded: lookup(direct.guarded), pairedGuarded: lookup(local.guarded),
      directAnchored: lookup(direct.anchored), pairedAnchored: paired,
    };
    return { suite, language, target, q, expected, outcomes };
  });
  return { encoder: ENCODER, pages: pages.length, lifecycle, removal, runs };
}

export function summarize(runs) {
  return Object.fromEntries(Object.keys(runs[0].outcomes).map((arm) => {
    const counts = { hits: 0, wrong: 0, held: 0, falseHits: 0, rejected: 0 };
    for (const { expected, outcomes } of runs) {
      const result = outcomes[arm];
      if (!expected) counts[result ? 'falseHits' : 'rejected']++;
      else counts[!result ? 'held' : result === expected ? 'hits' : 'wrong']++;
    }
    return [arm, counts];
  }));
}

if (import.meta.main) {
  const { runs, ...metadata } = compareManuals(process.argv.includes('--holdout'));
  const groups = { all: runs,
    ...Object.fromEntries(languages.map((l) => [l, runs.filter((r) => r.language === l)])) };
  const results = Object.fromEntries(Object.entries(groups).map(([key, rows]) => [key, summarize(rows)]));
  console.log(JSON.stringify({ ...metadata, results, runs: process.argv.includes('--details') ? runs : undefined }, null, 2));
}
