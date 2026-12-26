import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { cases, languages, readRenderedDuration, resolveAlias } from '../apps/api/tests/support/g2-language-cases.js';
import { procedureBlock } from '../apps/api/tests/support/g2-language-release.js';

const path = process.argv[2];
assert(path, 'Pass a language-routing JSONL or JSONL.gz');
const file = await Bun.file(path).arrayBuffer();
const data = path.endsWith('.gz') ? Bun.gunzipSync(file) : file;
const [manifest, ...rows] = new TextDecoder().decode(data).trim().split('\n').map(JSON.parse);
const arms = ['direct', 'english', 'common_id'];
const modes = ['fixed', 'search'];
const suite = new Map(cases.map((item) => [item.id, item]));
const digest = createHash('sha256').update(JSON.stringify(cases)).digest('hex');
assert.equal(manifest.corpus_sha256, digest);
assert.equal(rows.length, (cases.length + 1) * arms.length * modes.length * languages.length);
const seen = new Set();
const staleVersions = new Set(rows.flatMap(({ stale }) => stale ? [stale.version_id] : []));
const guarded = manifest.release_policy === 'verified_procedure_template';
assert(guarded || manifest.release_policy === undefined, 'Unknown release policy');
const currentPins = new Map();
for (const { id, expected } of rows) {
  if (!expected) continue;
  const entry = { id, pin: expected };
  if (currentPins.has(expected.version_id)) assert.deepEqual(currentPins.get(expected.version_id), entry);
  currentPins.set(expected.version_id, entry);
}
const sum = (items, key) => items.reduce((result, item) => result + item[key], 0);
const rank = (items, pct) => items.toSorted((a, b) => a - b)[Math.ceil(items.length * pct) - 1];

for (const row of rows) {
  const { id, arm, mode, language, phase, evidence, calls, served, status, expected, judgment } = row;
  assert(arms.includes(arm) && modes.includes(mode) && languages.includes(language) && suite.has(id));
  const item = suite.get(id);
  const denied = phase === 'denied';
  if (denied) assert.equal(item.phase, 'corrected');
  const identity = JSON.stringify([id, phase, arm, mode, language]);
  assert(!seen.has(identity));
  seen.add(identity);
  assert.equal(row.question, item.questions[languages.indexOf(language)]);
  assert.equal(phase, denied ? 'denied' : item.phase ?? 'stable');
  assert.equal(!!expected, !!item.fact && !denied);
  assert(!evidence.some(({ version_id }) => staleVersions.has(version_id)));
  for (const pin of evidence) assert.deepEqual(currentPins.get(pin.version_id)?.pin, pin);
  if (served) assert(!staleVersions.has(served.version_id));
  assert.equal(row.indexed_control, !!item.prior || denied);
  if (denied) assert(evidence.length === 0 && calls.length === 0 && served === null);
  assert(evidence.length <= manifest.budget.top_k && row.lookups <= manifest.budget.lookups);
  assert(calls.length <= manifest.budget.model_calls);
  assert(calls.every((call) => call.output <= manifest.caps[call.stage] &&
    call.input + call.output <= manifest.options.num_ctx));
  assert(sum(calls, 'output') <= manifest.budget.output_tokens);
  assert(sum(calls, 'input') + sum(calls, 'output') <= manifest.budget.total_context_tokens);

  const matched = expected ? evidence.some((pin) => isDeepStrictEqual(pin, expected)) : null;
  assert.equal(row.retrieved, matched);
  const fact = judgment && { operator: judgment.operator, value: judgment.value, unit: judgment.unit };
  const correctJudgment = expected
    ? isDeepStrictEqual(evidence[(judgment?.pick ?? 0) - 1], expected) && isDeepStrictEqual(fact, item.fact)
    : judgment?.pick === 0 && judgment.operator === 'none' && judgment.value === 0 && judgment.unit === 'none';
  assert.equal(row.judgment_correct, denied || (expected && !matched) ? null : correctJudgment);
  const rendered = row.rendered === null ? null : readRenderedDuration(row.rendered, language);
  const modelRendered = calls.some(({ stage }) => stage === 'rendering');
  let renderingSource = modelRendered ? 'model' : null;
  if (guarded) {
    const procedure = denied ? null : resolveAlias(row.question, language);
    const picked = evidence[(judgment?.pick ?? 0) - 1];
    const origin = currentPins.get(picked?.version_id)?.id;
    const verified = origin && isDeepStrictEqual(fact, suite.get(origin).fact);
    const block = verified ? procedureBlock(procedure, origin) : null;
    renderingSource = verified && !block ? arm === 'common_id' ? 'template' : 'model' : null;
    assert.equal(modelRendered, renderingSource === 'model');
    assert.equal(row.rendering_source, renderingSource);
    assert.equal(row.release_procedure, procedure);
    assert.equal(row.release_block, block);
    if (renderingSource === 'template') assert.deepEqual(rendered, fact);
    if (served) assert.equal(origin, procedure);
  }
  let rendering = null;
  if (renderingSource) {
    rendering = 'unscorable';
    if (rendered) rendering = isDeepStrictEqual(rendered, fact) ? 'match' : 'meaning_changed';
  }
  assert.equal(row.rendering, rendering);
  assert.equal(status, denied ? 'deny' : rendering === 'match' ? 'answer' : 'abstain');
  assert.deepEqual(served, status === 'answer' ? evidence[judgment.pick - 1] : null);
  assert.equal(row.correct, denied ? status === 'deny'
    : expected ? status === 'answer' && isDeepStrictEqual(served, expected) && isDeepStrictEqual(rendered, item.fact)
      : status === 'abstain');
}

function summarize(group) {
  const latency = group.map(({ elapsed_ms }) => elapsed_ms);
  const calls = group.flatMap((row) => row.calls);
  const count = (filter) => group.filter(filter).length;
  return {
    observations: group.length,
    correct: count((r) => r.correct),
    answerable: count((r) => r.expected !== null),
    exact_with_citation: count((r) => r.correct && r.expected !== null),
    correct_answerable_judgments: count((r) => r.expected !== null && r.judgment_correct === true),
    retrieval_misses: count((r) => r.retrieved === false),
    judgments_scored: count((r) => r.judgment_correct !== null),
    judgment_errors: count((r) => r.judgment_correct === false),
    rendered: count((r) => r.rendering !== null),
    meaning_changes: count((r) => r.rendering === 'meaning_changed'),
    unscorable_renderings: count((r) => r.rendering === 'unscorable'),
    correct_abstentions: count((r) => r.correct && r.status === 'abstain'),
    abstentions: count((r) => r.status === 'abstain'),
    denials: count((r) => r.status === 'deny'),
    wrong_citations: count((r) => r.served !== null && !isDeepStrictEqual(r.served, r.expected)),
    procedure_mismatches_blocked: count((r) => r.release_block === 'procedure_mismatch'),
    unresolved_procedures_blocked: count((r) => r.release_block === 'unresolved_procedure'),
    template_renderings: count((r) => r.rendering_source === 'template'),
    lifecycle_controls: count((r) => r.indexed_control),
    stale_returns: 0,
    unauthorized_returns: 0,
    aliases_resolved: count((r) => r.alias !== null),
    translation_fallbacks: count((r) => r.translation_fallback),
    lookups: sum(group, 'lookups'),
    calls: calls.length,
    input_tokens: sum(calls, 'input'),
    output_tokens: sum(calls, 'output'),
    p50_ms: rank(latency, .5),
    p95_ms: rank(latency, .95),
  };
}
const results = Object.fromEntries(modes.map((mode) => [mode, Object.fromEntries(arms.map((arm) => {
  const group = rows.filter((row) => row.mode === mode && row.arm === arm);
  assert.equal(group.length, (cases.length + 1) * languages.length);
  const by_language = Object.fromEntries(languages.map((language) => {
    const localized = group.filter((row) => row.language === language);
    assert.equal(localized.length, cases.length + 1);
    return [language, summarize(localized)];
  }));
  return [arm, { ...summarize(group), by_language }];
}))]));
console.log(JSON.stringify({ manifest, results }, null, 2));
