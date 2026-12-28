import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { budget, caps, options } from '../apps/api/tests/support/g2-duration-budget.js';
import { languages, readRenderedDuration } from '../apps/api/tests/support/g2-language-cases.js';
import * as real from '../apps/api/tests/support/g2-real-duration-cases.js';
import * as open from '../apps/api/tests/support/g2-open-duration-cases.js';
import * as bounds from '../apps/api/tests/support/g2-bounds-duration-cases.js';

const path = process.argv[2];
assert(path, 'Pass a G2 real-duration JSONL or JSONL.gz file');
const file = await Bun.file(path).arrayBuffer();
const data = path.endsWith('.gz') ? Bun.gunzipSync(file) : file;
const [manifest, ...rows] = new TextDecoder().decode(data).trim().split('\n').map(JSON.parse);
const useBounds = manifest.routing_policy === 'reviewed_bounds';
const contextual = useBounds || manifest.routing_policy === 'reviewed_context';
const arms = ['direct', 'english', 'common_id'];
const modes = ['fixed', 'search'];
const { documents, holds, additionalQuestions = [] } = useBounds ? bounds : manifest.discovery ? open : real;
const cases = new Map([...documents, ...additionalQuestions, ...holds].map((item) => [item.id, item]));
const identity = new Set();
const revisions = new Map();
const sum = (items, key) => items.reduce((total, item) => total + item[key], 0);

assert.deepEqual(manifest.options, options);
assert.deepEqual(manifest.caps, caps);
assert.deepEqual(manifest.budget, budget);
if (manifest.diagnostic === true) {
  assert.deepEqual(manifest.corpus_source_urls, [...new Set(documents.flatMap(({ urls }) => urls))].sort());
}
const corpus = manifest.discovery ? { documents, holds, additionalQuestions } : { documents, holds };
assert.equal(manifest.corpus_sha256, createHash('sha256').update(JSON.stringify(corpus)).digest('hex'));
assert.equal(rows.length, cases.size * languages.length * arms.length * modes.length);
for (const row of rows) {
  if (!row.expected) continue;
  const { pin } = row.expected;
  const key = JSON.stringify([row.language, pin.version_id]);
  if (revisions.has(key)) assert.deepEqual(revisions.get(key), pin);
  revisions.set(key, pin);
}

for (const row of rows) {
  const { language, id, mode, arm, evidence, expected, citation, value, calls } = row;
  const item = cases.get(id);
  const reference = item?.target ? cases.get(item.target) : item;
  const locale = languages.indexOf(language);
  assert(item && locale >= 0 && modes.includes(mode) && arms.includes(arm));
  const key = JSON.stringify([language, id, mode, arm]);
  assert(!identity.has(key));
  identity.add(key);
  assert.equal(row.question, item.questions[locale]);
  assert.equal(!!expected, !!reference.fact);
  assert.equal(expected?.pin.source_url, reference.urls?.[locale]);
  assert.deepEqual(expected?.fact, reference.fact);
  assert(row.obsolete_index_version && evidence.every(({ version_id }) => version_id !== row.obsolete_index_version));
  for (const pin of evidence) assert.deepEqual(revisions.get(JSON.stringify([language, pin.version_id])), pin);
  if (citation) {
    assert(evidence.some((pin) => isDeepStrictEqual(pin, citation)));
    assert.deepEqual(readRenderedDuration(row.rendered, language), value);
  } else assert.equal(value, null);
  assert.equal(row.correct, expected ? isDeepStrictEqual(citation, expected.pin) && isDeepStrictEqual(value, expected.fact)
    : citation === null);
  assert(Number.isFinite(row.elapsed_ms) && row.elapsed_ms >= 0);
  assert(row.lookups >= 0 && row.lookups <= budget.lookups && evidence.length <= budget.top_k);
  assert(calls.length <= budget.model_calls && sum(calls, 'output') <= budget.output_tokens);
  assert(sum(calls, 'input') + sum(calls, 'output') <= budget.total_context_tokens);
  for (const { stage, input, output } of calls) assert(output <= caps[stage] && input + output <= options.num_ctx);
  if (arm === 'common_id') assert.equal(calls.length, 0);
  if (contextual && arm === 'common_id' && item.target) {
    assert.equal(row.routing.basis, 'approved_recurrence');
    assert.equal(row.correct, true);
  }
  if (contextual && arm === 'common_id' && !expected) assert.equal(row.correct, true);
  if (useBounds && arm === 'common_id' && expected) {
    assert(['approved_recurrence', 'approved_response_wait'].includes(row.routing.basis));
    assert.equal(row.routing.id, reference.procedure ?? reference.id);
    assert.equal(row.correct, true);
  }
}

const releaseKeys = new Set();
const phases = contextual ? ['competition', 'correction', 'withdrawal', 'scope'] : ['correction', 'withdrawal', 'scope'];
assert.equal(manifest.releases.length, languages.length * phases.length);
for (const { phase, language, question, status, prepared, old_index_present, result, error } of manifest.releases) {
  assert(languages.includes(language) && phases.includes(phase));
  if (contextual) {
    const fixture = useBounds ? cases.get(bounds.lateCases[phase]) : additionalQuestions[0];
    assert.equal(question, fixture.questions[languages.indexOf(language)]);
  }
  const key = JSON.stringify([phase, language]);
  assert(!releaseKeys.has(key));
  releaseKeys.add(key);
  assert(prepared && old_index_present);
  if (phase === 'scope') {
    assert.equal(status, 403);
    assert.equal(result, null);
    assert.equal(error, 'ACCESS_CHANGED');
  } else {
    assert.equal(status, 200);
    assert.equal(error, null);
    assert.deepEqual(result, { decision: 'abstain', reason: 'evidence_changed', value: null, text: null, citations: [] });
  }
}

function summarize(rows) {
  const count = (fn) => rows.filter(fn).length;
  const latency = rows.map(({ elapsed_ms }) => elapsed_ms).toSorted((a, b) => a - b);
  const percentile = (value) => latency[Math.ceil(latency.length * value) - 1];
  const calls = rows.flatMap((row) => row.calls);
  return {
    total: rows.length, correct: count((r) => r.correct), answerable: count((r) => r.expected),
    exact_with_citation: count((r) => r.expected && r.correct),
    citations: count((r) => r.citation),
    wrong_citations: count((r) => r.citation && !isDeepStrictEqual(r.citation, r.expected?.pin)),
    holds: count((r) => !r.citation), correct_holds: count((r) => !r.expected && r.correct),
    required_holds: count((r) => !r.expected),
    retrieval_misses: count((r) => r.expected && !r.evidence.some((pin) => isDeepStrictEqual(pin, r.expected.pin))),
    calls: calls.length, input_tokens: sum(calls, 'input'), output_tokens: sum(calls, 'output'),
    p50_ms: percentile(.5), p95_ms: percentile(.95),
  };
}

const results = Object.fromEntries(modes.map((mode) => [mode, Object.fromEntries(arms.map((arm) => {
  const group = rows.filter((row) => row.mode === mode && row.arm === arm);
  assert.equal(group.length, cases.size * languages.length);
  const by_language = Object.fromEntries(languages.map((language) => {
    const local = group.filter((row) => row.language === language);
    assert.equal(local.length, cases.size);
    return [language, summarize(local)];
  }));
  return [arm, { ...summarize(group), by_language }];
}))]));
console.log(JSON.stringify({ manifest, results }, null, 2));
