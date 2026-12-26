import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { cases, languages, readRenderedDuration, resolveAlias } from '../apps/api/tests/support/g2-language-cases.js';
import { procedureBlock, selectUniqueDuration } from '../apps/api/src/services/duration-evidence.js';
import { resolveProcedure } from '../apps/api/tests/support/g2-procedure-resolution.js';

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
const resolvedDuration = manifest.release_policy === 'resolved_duration';
const uniqueDuration = resolvedDuration || manifest.release_policy === 'unique_duration';
const guarded = uniqueDuration || manifest.release_policy === 'verified_procedure_template';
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
  const bypass = uniqueDuration && arm === 'common_id';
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
  let fact = judgment && { operator: judgment.operator, value: judgment.value, unit: judgment.unit };
  let citation = evidence[(judgment?.pick ?? 0) - 1];
  const correctJudgment = expected
    ? isDeepStrictEqual(evidence[(judgment?.pick ?? 0) - 1], expected) && isDeepStrictEqual(fact, item.fact)
    : judgment?.pick === 0 && judgment.operator === 'none' && judgment.value === 0 && judgment.unit === 'none';
  assert.equal(row.judgment_correct, denied || bypass || (expected && !matched) ? null : correctJudgment);
  const rendered = row.rendered === null ? null : readRenderedDuration(row.rendered, language);
  const modelRendered = calls.some(({ stage }) => stage === 'rendering');
  let renderingSource = modelRendered ? 'model' : null;
  if (bypass) {
    assert.deepEqual(calls, []);
    assert.equal(judgment, null);
    const routing = resolvedDuration ? resolveProcedure(row.question, language) :
      { id: resolveAlias(row.question, language), reason: null };
    const procedure = denied ? null : routing.id;
    const editions = row.editions;
    assert.equal(editions === null, denied);
    const decision = denied ? { reason: null } :
      routing.reason ? { reason: routing.reason } : selectUniqueDuration(procedure, editions.rows, editions.truncated, language);
    if (editions) {
      assert.equal(editions.rows.length, evidence.length);
      for (const [index, row] of editions.rows.entries()) {
        const { procedure_id, edition_assertion, ...pin } = row;
        const origin = currentPins.get(pin.version_id).id;
        assert.deepEqual(pin, evidence[index]);
        assert.equal(procedure_id, origin);
        assert.deepEqual(edition_assertion, { key: 'duration', value: JSON.stringify(suite.get(origin).fact) });
      }
    }
    fact = decision.fact ?? null;
    citation = decision.citation ?? null;
    renderingSource = fact ? 'template' : null;
    assert.equal(row.release_procedure, procedure);
    assert.equal(row.release_block, decision.reason);
    assert.equal(row.rendering_source, renderingSource);
    assert.equal(row.rendered, decision.text ?? null);
    assert.deepEqual(row.served_fact, fact);
  } else if (guarded) {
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
  assert.deepEqual(served, status === 'answer' ? citation : null);
  assert.equal(row.correct, denied ? status === 'deny'
    : expected ? status === 'answer' && isDeepStrictEqual(served, expected) && isDeepStrictEqual(rendered, item.fact)
      : status === 'abstain');
}

if (uniqueDuration) {
  const controls = manifest.conflict_controls;
  assert.equal(controls.length, 9);
  const keys = new Set();
  for (const { phase, language, mode, procedure, rows, truncated, result } of controls) {
    assert(languages.includes(language) && suite.has(procedure) && modes.includes(mode));
    assert(phase === 'conflict' || (phase === 'truncated' && mode === 'search'));
    const key = JSON.stringify([phase, mode, language]);
    assert(!keys.has(key));
    keys.add(key);
    assert.equal(truncated, phase === 'truncated');
    assert.equal(rows.length, truncated ? manifest.budget.top_k : 2);
    assert.equal(new Set(rows.map((row) => row.edition_assertion.value)).size, rows.length);
    assert(rows.every((row) => row.procedure_id === procedure && !staleVersions.has(row.version_id)));
    assert.deepEqual(result, { reason: 'ambiguous_evidence' });
    assert.deepEqual(result, selectUniqueDuration(procedure, rows, truncated, language));
  }
}

if (resolvedDuration) {
  const controls = manifest.release_controls;
  assert.equal(controls.length, 9);
  const keys = new Set();
  for (const { phase, language, http, prepared, old_index_present, result, error } of controls) {
    assert(languages.includes(language) && ['correction', 'withdrawal', 'scope'].includes(phase));
    const key = JSON.stringify([phase, language]);
    assert(!keys.has(key));
    keys.add(key);
    assert(prepared && old_index_present);
    if (phase === 'scope') {
      assert.equal(http, 403);
      assert.equal(error, 'ACCESS_CHANGED');
      assert.equal(result, null);
    } else {
      assert.equal(http, 200);
      assert.equal(error, null);
      assert.deepEqual(result, { decision: 'abstain', reason: 'evidence_changed', value: null, text: null, citations: [] });
    }
  }
  const resolutions = manifest.resolution_controls;
  assert.equal(resolutions.length, 4);
  assert.equal(resolutions.filter(({ resolved }) => resolved.reason === 'ambiguous_procedure').length, 1);
  assert.equal(resolutions.filter(({ resolved }) => resolved.reason === 'unresolved_procedure').length, 2);
  for (const { question, language, resolved, lookup, value, citations } of resolutions) {
    assert.deepEqual(resolveProcedure(question, language), resolved);
    assert.equal(lookup, null);
    assert.equal(value, null);
    assert.deepEqual(citations, []);
  }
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
    missing_evidence_holds: count((r) => r.release_block === 'missing_evidence'),
    unresolved_procedure_holds: count((r) => r.release_block === 'unresolved_procedure'),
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
