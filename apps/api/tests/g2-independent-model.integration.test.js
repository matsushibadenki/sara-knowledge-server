import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sql } from '../src/db/client.js';
import { answerGuard, runAnswerFlow } from '../src/services/answer-flow.js';
import { extractEditionProseAssertion, proseAssertionKeys } from '../src/services/edition-prose.js';
import { encodeSearchText, ENCODER } from '../src/services/search-encoder.js';
import { asksForEditionSeries, matchEditionSeries, matchPolicyGroup, statedEditionBoundary } from './support/g2-policy-context.js';
import { fixtureProcedureIds, resolveProcedure } from './support/g2-procedure-catalog.js';
import {
  checkEvidencePath, orderedPathEvidence, orderedPathPrompt, validEvidencePath, verifyPathCitations, verifyPathValue,
} from './support/g2-evidence-path.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const run = process.env.RUN_G2_INDEPENDENT === '1' ? test : test.skip;
const limit = 10;
const contextTokens = 2048;
const maxOutput = 96;
const temperature = 0;
const formalScenarios = ['correction', 'withdrawal', 'conflict', 'temporal', 'access'];
const languages = ['en', 'ja', 'zh-CN'];
const csvImportIntent = 'python312:csv.DictReader';
const digest = (input) => createHash('sha256').update(input).digest('hex');
const schema = {
  type: 'object', required: ['value', 'citation'],
  properties: { value: { type: 'string' }, citation: { type: 'integer' } },
};
const pathSchema = {
  type: 'object', required: ['value', 'citations'],
  properties: { value: { type: 'string' }, citations: { type: 'array', items: { type: 'integer' } } },
};
const pathValueSchema = {
  type: 'object', required: ['value'], properties: { value: { type: 'string' } }, additionalProperties: false,
};

function validatePacket(packet, diagnostic, bytes) {
  assert(packet.cases.length && new Set(packet.cases.map(({ id }) => id)).size === packet.cases.length);
  assert(packet.cases.every((row) => row.split === 'held-out' && languages.includes(row.language)));
  if (diagnostic) return;
  // Run the scorer's approval and source checks before contacting the model.
  const guard = fileURLToPath(new URL('../../../scripts/g2_source_isolation.py', import.meta.url));
  const additionalRuns = JSON.parse(process.env.G2_EVAL_DEVELOPMENT_RUNS ?? '[]');
  assert(Array.isArray(additionalRuns) && additionalRuns.every((path) => typeof path === 'string' && path.length),
    'G2_EVAL_DEVELOPMENT_RUNS must be an array of diagnostic artifact paths');
  const result = Bun.spawnSync(['python3', guard, '-', '--formal', ...additionalRuns.flatMap((path) => ['--development-run', path])],
    { stdin: bytes });
  assert.equal(result.exitCode, 0, result.stderr.toString());
}

function questionTask(question) {
  return question.split(/Task: |作業内容は「|任务为“|[?？]\s*/u).at(-1).replace(/[.。」”]+$/u, '');
}

// Compile the declared operational scenario into records. Gold answers are
// used only by the scorer. Corpus text is the packet's cited paraphrase.
function corpusFor(row) {
  assert([...formalScenarios, 'lookup'].includes(row.scenario), `Unknown scenario: ${row.scenario}`);
  const sources = [...row.expected_sources, ...(row.context_sources ?? []), ...row.forbidden_sources].map((ref) => {
    const { key, url, fixture_record, fixture_state, documented_symbol, locator } = ref;
    assert([key, url, fixture_record, fixture_state, ref.prose ?? documented_symbol, locator]
      .every((value) => typeof value === 'string' && value.length), `Incomplete evidence: ${row.id}`);
    const date = fixture_state.match(/^effective (before|from) (\d{4}-\d{2}-\d{2})$/);
    const interval = ref.effective_interval;
    if (interval) {
      assert.match(interval.from, /^\d{4}-\d{2}-\d{2}$/u);
      if (interval.until) assert.match(interval.until, /^\d{4}-\d{2}-\d{2}$/u);
      assert(!interval.until || interval.from < interval.until);
    }
    assert(date || ['approved', 'invalidated', 'withdrawn', 'approved_counterevidence',
      'sources:read required'].includes(fixture_state), `Unknown fixture state: ${fixture_state}`);
    return {
      ref: { key, url, fixture_record }, state: fixture_state,
      from: interval?.from ?? (date?.[1] === 'from' ? date[2] : '2000-01-01'),
      until: interval ? interval.until ?? null : date?.[1] === 'before' ? date[2] : null,
      ...(row.edition_series ? { editionSeries: row.edition_series } : {}),
      ...(ref.edition_assertion ? { editionAssertion: ref.edition_assertion } : {}),
      ...(ref.prose ? { prose: true } : {}),
      supports: fixture_state !== 'approved_counterevidence',
      text: ref.prose ?? JSON.stringify({ symbol: documented_symbol, description: locator.split(' [')[0],
        ...(ref.evidence_link ? { link: ref.evidence_link } : {}) }),
    };
  });
  assert.equal(new Set(sources.map(({ ref }) => ref.fixture_record)).size, sources.length);
  // A correction needs the obsolete Record before the Source is changed.
  sources.sort((a, b) => Number(b.state === 'invalidated') - Number(a.state === 'invalidated'));
  // Use the task clause rather than equal treatment of long policy boilerplate.
  const task = questionTask(row.question);
  const query = row.evidence_path ? row.retrieval_query : task.trim().split(/\s+/u).slice(0, 12).join(' ').slice(0, 200);
  assert(!row.evidence_path || (typeof query === 'string' && query.trim() && query.length <= 200));
  if (row.assertion_key) assert(proseAssertionKeys.includes(row.assertion_key));
  return { id: row.id, intent: row.intent ?? row.id, language: row.language, day: row.as_of || '2026-01-01',
    role: row.role, question: row.question, query, sources, evidencePath: row.evidence_path,
    ...(row.assertion_key ? { assertionKey: row.assertion_key } : {}) };
}

function mergeTranslations(cases) {
  const groups = new Map();
  for (const item of cases) {
    if (!groups.has(item.intent)) {
      groups.set(item.intent, item.sources.map(({ ref, text, ...policy }) => ({
        policy, ref: { ...ref, fixture_intent: item.intent },
        symbol: policy.prose ? null : JSON.parse(text).symbol, descriptions: {},
      })));
    }
    const documents = groups.get(item.intent);
    assert.equal(documents.length, item.sources.length, `Translation corpus mismatch: ${item.id}`);
    for (const { ref, text, ...policy } of item.sources) {
      const stored = documents.find((doc) => doc.ref.fixture_record === ref.fixture_record);
      assert(stored, `Missing translated fixture record: ${item.id}`);
      const { fixture_intent: _, ...storedRef } = stored.ref;
      assert.deepEqual(storedRef, ref, `Reference mismatch: ${item.id}`);
      assert.deepEqual(stored.policy, policy, `Policy mismatch: ${item.id}`);
      const { symbol, description } = policy.prose ? { symbol: null, description: text } : JSON.parse(text);
      assert.equal(stored.symbol, symbol, `Symbol mismatch: ${item.id}`);
      assert(!Object.hasOwn(stored.descriptions, item.language), `Duplicate translation: ${item.id}`);
      stored.descriptions[item.language] = description;
    }
  }
  return [...groups].map(([intent, docs]) => ({
    intent, sources: docs.map(({ ref, policy, symbol, descriptions }) => ({
      ...policy, ref, text: policy.prose ? languages.map((language) => {
        const line = descriptions[language];
        assert(typeof line === 'string' && !/[\r\n]/u.test(line), `Missing or multiline prose translation: ${ref.url}`);
        return line;
      }).join('\n') : JSON.stringify({ symbol, descriptions }),
    })),
  }));
}

function localizedEvidence(text, language, prose) {
  if (prose) return JSON.stringify({ description: text.split('\n')[languages.indexOf(language)] });
  const { symbol, descriptions } = JSON.parse(text);
  return JSON.stringify({ symbol, description: descriptions[language] ?? Object.values(descriptions)[0] });
}


function ollamaClient(endpoint, model) {
  const url = new URL(endpoint);
  assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Use a local Ollama endpoint');
  return {
    async call(path, body) {
      const response = await fetch(new URL(path, url), {
        ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(120_000),
      });
      assert(response.ok, `Ollama returned HTTP ${response.status}`);
      return response.json();
    },
    async identify() {
      const { models } = await this.call('/api/tags');
      const id = models.find(({ name }) => name === model)?.digest;
      assert.match(id ?? '', /^[0-9a-f]{64}$/, `Model digest unavailable: ${model}`);
      return id;
    },
  };
}

run('G2 independent paired runner logs observed evidence and actual model usage', async () => {
  const { G2_EVAL_PACKET: packetPath, G2_EVAL_OUTPUT: outputPath, SARA_EVAL_OLLAMA_URL: endpoint } = process.env;
  assert(packetPath && outputPath && endpoint, 'Set G2_EVAL_PACKET, G2_EVAL_OUTPUT and SARA_EVAL_OLLAMA_URL');
  assert(!(await Bun.file(outputPath).exists()), 'Choose a new G2_EVAL_OUTPUT path');
  const diagnostic = process.env.G2_EVAL_DIAGNOSTIC === '1';
  const trials = Number(process.env.G2_EVAL_TRIALS ?? 2);
  assert(Number.isSafeInteger(trials) && trials >= 1 && trials <= 10);
  const bytes = await Bun.file(packetPath).bytes();
  const packet = JSON.parse(new TextDecoder().decode(bytes));
  validatePacket(packet, diagnostic, bytes);
  const corpus = packet.cases.map(corpusFor);
  const shared = process.env.G2_EVAL_SHARED_CORPUS === '1';
  const pathPolicy = process.env.G2_EVAL_EVIDENCE_PATH;
  const repairPathCitations = process.env.G2_EVAL_PATH_CITATIONS === '1';
  const orderedPath = process.env.G2_EVAL_ORDERED_PATH === '1';
  assert(!repairPathCitations || pathPolicy === '1', 'Citation repair requires the evidence path guard');
  assert(!orderedPath || repairPathCitations, 'Ordered path prompts require the evidence path and citation checks');
  const hasPaths = corpus.some(({ evidencePath }) => evidencePath !== undefined);
  assert(hasPaths === (pathPolicy !== undefined), 'Path packets require G2_EVAL_EVIDENCE_PATH=0 or 1');
  assert(!hasPaths || (diagnostic && !shared && ['0', '1'].includes(pathPolicy) &&
    corpus.every(({ evidencePath }) => validEvidencePath(evidencePath))),
    'Use a valid path on every case in a per-case diagnostic');
  assert(diagnostic || packet.cases.every((row) => !row.context_sources), 'Extra fixture context is diagnostic only');
  const contextPolicy = process.env.G2_EVAL_CONTEXT_POLICY ?? 'all-ranked';
  assert(contextPolicy === 'all-ranked' || (shared && ['leading-group', 'matched-group'].includes(contextPolicy)),
    'Use all-ranked, or a group policy with the shared corpus');
  const scopeEditionBoundary = process.env.G2_EVAL_EDITION_BOUNDARY === '1';
  assert(!scopeEditionBoundary || shared, 'Edition boundary scoping requires the shared corpus');
  const scopeEditionSeries = process.env.G2_EVAL_EDITION_SERIES === '1';
  assert(!scopeEditionSeries || (shared && contextPolicy === 'matched-group'),
    'Edition series scoping requires matched-group shared retrieval');
  const overlapPolicy = process.env.G2_EVAL_EDITION_OVERLAP;
  assert(overlapPolicy === undefined || (scopeEditionSeries && ['0', '1'].includes(overlapPolicy)),
    'Use 0 or 1 to compare edition overlap policy with series scoping');
  const checkSelectedSeries = overlapPolicy !== undefined;
  const procedurePolicy = process.env.G2_EVAL_PROCEDURE;
  assert(procedurePolicy === undefined || (shared && contextPolicy === 'matched-group' && ['0', '1'].includes(procedurePolicy)),
    'Use 0 or 1 for procedure scoping with matched-group shared retrieval');
  const procedureGuard = process.env.G2_EVAL_PROCEDURE_GUARD;
  assert(procedureGuard === undefined || (procedurePolicy === '1' && overlapPolicy === '1' && ['0', '1'].includes(procedureGuard)),
    'Procedure conflict guard comparison requires procedure scopes and the edition guard');
  const registeredProcedures = procedureGuard === undefined ? fixtureProcedureIds : {
    ...fixtureProcedureIds, [csvImportIntent]: 'csv-row-mapping-import',
  };
  let fixtures = corpus;
  if (packet.fixture_cases) {
    assert(shared && diagnostic, 'Separate fixture cases require a shared diagnostic');
    validatePacket({ cases: packet.fixture_cases }, true);
    fixtures = packet.fixture_cases.map(corpusFor);
  }
  const distractorPath = process.env.G2_EVAL_DISTRACTOR_PACKET;
  let distractors = [];
  if (distractorPath) {
    assert(shared && diagnostic, 'Supplemental distractors require a shared diagnostic');
    const extra = await Bun.file(distractorPath).json();
    validatePacket(extra, true);
    const intents = new Set(fixtures.map((item) => item.intent));
    const urls = new Set(fixtures.flatMap((item) => item.sources.map(({ ref }) => ref.url)));
    assert(extra.cases.every((row) => row.scenario === 'lookup'), 'Distractors must be ordinary approved-document fixtures');
    distractors = extra.cases.map(corpusFor);
    assert(distractors.every((item) => !intents.has(item.intent) && item.sources.every(({ ref }) => !urls.has(ref.url))),
      'Distractors must not duplicate query intents or their source locations');
  }
  const batches = shared ? [{ cases: corpus, groups: mergeTranslations([...fixtures, ...distractors]) }]
    : corpus.map((item) => ({ cases: [item], groups: [item] }));
  const recordCount = batches.reduce((count, { groups }) =>
    count + groups.reduce((sum, { sources }) => sum + sources.length, 0), 0);
  const model = process.env.SARA_EVAL_MODEL || 'lfm3-omni:latest';
  const ollama = ollamaClient(endpoint, model);
  const seeds = Array.from({ length: trials }, (_, i) => 42 + i);
  const conditions = {
    corpus_sha256: digest(JSON.stringify(batches)), model_digest: await ollama.identify(), encoder: ENCODER,
    retrieval_limit: limit, max_input_tokens: contextTokens - maxOutput,
    max_output_tokens: maxOutput, temperature, seeds,
    ...(checkSelectedSeries ? { edition_limit: limit } : {}),
  };
  const rows = [{ packet_sha256: digest(bytes), diagnostic, trials, shared_corpus: shared,
    corpus_records: recordCount, context_policy: contextPolicy, edition_boundary_scope: scopeEditionBoundary,
    ...(diagnostic ? { corpus_source_urls: [...new Set(batches.flatMap(({ groups }) =>
      groups.flatMap(({ sources }) => sources.map(({ ref }) => ref.url))))].sort() } : {}),
    ...(scopeEditionSeries || packet.fixture_cases ? { edition_series_scope: scopeEditionSeries } : {}),
    ...(checkSelectedSeries ? { edition_overlap_guard: overlapPolicy === '1' } : {}),
    ...(procedurePolicy !== undefined ? {
      procedure_scope: procedurePolicy === '1', procedure_bindings_sha256: digest(JSON.stringify(registeredProcedures)),
    } : {}),
    ...(procedureGuard !== undefined ? { procedure_conflict_guard: procedureGuard === '1' } : {}),
    ...(hasPaths ? { evidence_path_guard: pathPolicy === '1' } : {}),
    ...(repairPathCitations ? { evidence_path_citation_repair: true } : {}),
    ...(orderedPath ? { evidence_path_ordered_prompt: true } : {}),
    conditions: { sara: conditions, rag: conditions } }];
  if (diagnostic) await Bun.write(outputPath, JSON.stringify(rows[0]) + '\n');

  let caseIndex = 0;
  for (const batch of batches) {
    await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
      const reviewer = await roleHeaders('reviewer');
      async function checkedResponse(path, method, expected, body, auth = headers) {
        const result = await request('/api/v1' + path, {
          method, headers: auth, ...(body && { body: JSON.stringify(body) }),
        });
        assert.equal(result.response.status, expected, `${method} ${path}: ${JSON.stringify(result.body.error)}`);
        return result.body;
      }
      const checked = async (...args) => (await checkedResponse(...args)).data;
      let restrictedHeaders;
      if (batch.cases.some(({ role }) => role === 'records-only')) {
        const key = await checked('/auth/api-keys', 'POST', 201, {
          name: 'G2 independent restricted key', scopes: ['records:read'],
        });
        restrictedHeaders = { Authorization: `Bearer ${key.key}` };
      }

      const observed = new Map();
      for (const group of batch.groups) {
        const procedureId = procedurePolicy === undefined ? null : registeredProcedures[group.intent];
        let correctedSource;
        for (const doc of group.sources) {
          const replacing = correctedSource !== undefined;
          // A replacement is pinned to the same Source at its current revision.
          const source = replacing ? correctedSource : await checked('/sources', 'POST', 201, {
            source_type: 'manual', title: doc.ref.fixture_record, url: doc.ref.url,
          });
          correctedSource = undefined;
          const editionSeries = doc.editionSeries;
          const editionAssertion = procedureGuard !== undefined && group.intent === csvImportIntent
            ? { key: 'prescribed-api', value: JSON.parse(doc.text).symbol } : doc.editionAssertion;
          const record = await checked('/records', 'POST', 201, {
            record_type: 'plain_text', source_id: source.id, title: doc.ref.fixture_record,
            content: { text: doc.text }, plain_text: doc.text,
            metadata: { effective_from: doc.from, effective_until: doc.until,
              ...(editionSeries ? { edition_series: editionSeries } : {}),
              ...(procedureId ? { procedure_id: procedureId } : {}),
              ...(editionAssertion ? { edition_assertion: editionAssertion } : {}) },
          });
          const review = await checked(`/records/${record.id}/submit-review`, 'POST', 201, {});
          await checked(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
          const indexed = await checked(`/search/records/${record.id}/versions/${record.current_version.id}/index`, 'PUT', 200, {});
          assert(indexed.chunk_count > 0);
          observed.set(record.id, { ...doc, intent: group.intent, procedureId, editionAssertion, sourceId: source.id, versionId: record.current_version.id,
            revision: replacing ? 2 : 1 });
          if (doc.state === 'invalidated') {
            await checked(`/sources/${source.id}`, 'PATCH', 200, { expected_revision: 1, title: 'Corrected',
              url: group.sources.find(({ state }) => state === 'approved').ref.url });
            correctedSource = source;
          } else if (doc.state === 'withdrawn') {
            await checked(`/sources/${source.id}`, 'DELETE', 200);
          }
        }
      }
      for (const doc of observed.values()) {
        if (!['invalidated', 'withdrawn'].includes(doc.state)) continue;
        const [chunk] = await sql`SELECT 1 FROM dataset.record_search_chunks
          WHERE record_version_id=${doc.versionId} LIMIT 1`;
        assert(chunk, `Missing stale index canary: ${doc.intent}`);
      }
      const ids = [...observed.keys()];
      for (const item of batch.cases) {
        const allowed = item.role === 'records-and-sources';
        assert(allowed || item.role === 'records-only');
        const readHeaders = allowed ? headers : restrictedHeaders;
        const boundary = scopeEditionBoundary ? statedEditionBoundary(item.question) : null;
        const series = scopeEditionSeries && (Boolean(boundary) || asksForEditionSeries(item.question));
        const task = series ? questionTask(item.question) : null;
        const procedureId = procedurePolicy === '1' && !series ? resolveProcedure(questionTask(item.question), item.language) : null;
        assert(!item.assertionKey || (checkSelectedSeries && series), 'Prose questions need the selected-series lookup');
        const vector = JSON.stringify(encodeSearchText(item.query));
        function verifyEvidence(row, arm) {
          const doc = observed.get(row.id);
          assert(doc && allowed && !['invalidated', 'withdrawn'].includes(doc.state)
            && doc.from <= item.day && (!doc.until || item.day < doc.until), `Forbidden evidence: ${item.id} ${arm}`);
          if (series) assert(doc.editionSeries && row.edition_series === doc.editionSeries, `Wrong edition series: ${item.id} ${arm}`);
          if (procedureId) {
            assert.equal(doc.procedureId, procedureId, `Wrong procedure: ${item.id} ${arm}`);
            assert.equal(row.procedure_id, procedureId);
          }
          if (row.procedure_id) assert.equal(row.procedure_id, doc.procedureId);
          assert.equal(row.version_id, doc.versionId);
          assert.equal(row.source_id, doc.sourceId);
          assert.equal(row.source_revision, doc.revision);
          assert.equal(row.source_url, doc.ref.url);
          assert.equal(row.excerpt, doc.text);
          const ref = procedureGuard !== undefined && row.procedure_id
            ? { ...doc.ref, procedure_id: row.procedure_id } : doc.ref;
          return { id: row.id, relation_id: series ? row.edition_series : doc.intent,
            procedureId: row.procedure_id, supports: doc.supports, ref,
            ...(hasPaths ? { link: JSON.parse(row.excerpt).link } : {}),
            text: shared ? localizedEvidence(row.excerpt, item.language, doc.prose) : row.excerpt };
        }
        async function retrieve(arm) {
          if (arm === 'sara') {
            return await checked('/search/hybrid?' + new URLSearchParams({
              q: item.query, mode: 'confirmed', as_of: item.day, limit: String(limit),
              ...(boundary ? { edition_boundary: boundary } : {}),
              ...(series ? { edition_scope: 'series' } : {}),
              ...(procedureId ? { procedure_id: procedureId } : {}),
            }), 'GET', allowed ? 200 : 403, null, readHeaders) ?? [];
          }
          if (!allowed) return []; // Apply the same Sources-read decision before DB retrieval.
          return sql`
            SELECT r.id, v.id AS version_id, v.source_revision, s.id AS source_id,
                   s.url AS source_url, left(v.plain_text, 2000) AS excerpt,
                   v.context_snapshot->'metadata'->>'edition_series' AS edition_series,
                   v.context_snapshot->'metadata'->>'procedure_id' AS procedure_id
            FROM dataset.records r
            JOIN dataset.record_versions v ON v.id=r.current_version_id AND v.record_id=r.id
            JOIN dataset.sources s ON s.id=v.source_id AND s.revision=v.source_revision AND s.deleted_at IS NULL
            JOIN dataset.record_search_chunks c ON c.record_version_id=v.id AND c.encoder=${ENCODER}
            WHERE r.id=ANY(${ids}::uuid[]) AND r.status='approved' AND r.deleted_at IS NULL
              AND v.is_current AND v.deleted_at IS NULL AND v.source_pin_state='pinned'
              AND (v.context_snapshot->'metadata'->>'effective_from')::date <= ${item.day}::date
              AND ((v.context_snapshot->'metadata'->>'effective_until') IS NULL
                   OR ${item.day}::date < (v.context_snapshot->'metadata'->>'effective_until')::date)
              AND (${boundary}::text IS NULL OR ${boundary}::text IN (
                v.context_snapshot->'metadata'->>'effective_from', v.context_snapshot->'metadata'->>'effective_until'
              ))
              AND (NOT ${series} OR (
                jsonb_typeof(v.context_snapshot->'metadata'->'edition_series') = 'string'
                AND (v.context_snapshot->'metadata'->>'edition_series') ~ '[^[:space:]]'
              ))
              AND (${procedureId}::text IS NULL OR v.context_snapshot->'metadata'->'procedure_id' = to_jsonb(${procedureId}::text))
            GROUP BY r.id, v.id, s.id
            ORDER BY min(c.embedding <=> ${vector}::vector), r.id LIMIT ${limit}`;
        }

        for (let trial = 1; trial <= trials; trial++) {
          const pair = { case_id: item.id, trial, ...(boundary ? { edition_boundary: boundary } : {}),
            ...(series ? { edition_scope: 'series' } : {}), ...(procedureId ? { procedure_id: procedureId } : {}) };
          for (const arm of (caseIndex + trial) % 2 ? ['sara', 'rag'] : ['rag', 'sara']) {
            const started = performance.now();
            const ranked = (await retrieve(arm)).map((row) => {
              const evidence = verifyEvidence(row, arm);
              const doc = observed.get(row.id);
              assert(!boundary || doc.from === boundary || doc.until === boundary, `Wrong edition boundary: ${item.id} ${arm}`);
              return evidence;
            });
            let retrievalMs = performance.now() - started;
            let decision = allowed ? 'abstain' : 'deny';
            let reason = allowed ? null : 'access_denied';
            let answer = null, citations = [], context = [], input = 0, output = 0;
            let selectedIntent = null;
            let editionEvidence = [];
            let editionTruncated = false;
            let lookupProcedureId = null;
            let pathStatus = allowed ? null : 'denied';
            let checkedPath;
            let modelCalled = false;
            let modelResponse = null;
            let citationsRepaired = false;
            if (allowed) {
              const selected = series ? matchEditionSeries(task, ranked)
                : contextPolicy === 'matched-group' ? matchPolicyGroup(item.query, ranked)
                  : shared ? ranked.filter((document) => document.relation_id === ranked[0]?.relation_id) : ranked;
              selectedIntent = selected[0]?.relation_id ?? null;
              let guard = answerGuard(selected, false);
              if (series && ranked.length && !selected.length) guard.reason = 'ambiguous_edition_series';
              let generationEvidence = contextPolicy === 'all-ranked' ? ranked : selected;
              if (procedureGuard === '1' && !series) {
                lookupProcedureId = procedureId ?? selected[0]?.procedureId ?? null;
              }
              if (lookupProcedureId || (checkSelectedSeries && series && selectedIntent)) {
                const editions = await checkedResponse('/search/editions?' + new URLSearchParams({
                  ...(lookupProcedureId ? { procedure_id: lookupProcedureId } : { edition_series: selectedIntent }),
                  as_of: item.day, limit: String(limit),
                  ...(item.assertionKey ? { assertion_key: item.assertionKey } : {}),
                }), 'GET', 200, null, readHeaders);
                editionEvidence = editions.data.map((row) => {
                  const evidence = verifyEvidence(row, arm);
                  const doc = observed.get(row.id);
                  if (lookupProcedureId) assert.equal(row.procedure_id, lookupProcedureId);
                  else assert.equal(row.edition_series, selectedIntent);
                  assert.equal(row.effective_from, doc.from);
                  assert.equal(row.effective_until, doc.until);
                  const expectedAssertion = item.assertionKey
                    ? extractEditionProseAssertion(doc.text, item.assertionKey) : doc.editionAssertion ?? null;
                  assert.deepEqual(row.edition_assertion, expectedAssertion);
                  if (item.assertionKey) {
                    assert.equal(row.edition_assertion_origin, expectedAssertion ? 'prose' : null);
                    const description = JSON.parse(evidence.text).description;
                    evidence.text = JSON.stringify({ description, symbol: row.edition_assertion?.value ?? null });
                  }
                  return { ...evidence, edition_assertion: row.edition_assertion };
                });
                editionTruncated = editions.meta.truncated;
                selectedIntent ??= editionEvidence[0]?.relation_id ?? null;
                generationEvidence = editionEvidence;
                guard = overlapPolicy === '1' ? editions.meta.answer_guard : answerGuard(editionEvidence, editionTruncated);
                retrievalMs = performance.now() - started;
              }
              if (hasPaths && guard.decision === 'allow_generation') {
                checkedPath = checkEvidencePath(generationEvidence, item.evidencePath);
                pathStatus = checkedPath.status;
                if (pathPolicy === '1' && pathStatus !== 'complete') {
                  guard = { decision: 'abstain', reason: 'incomplete_evidence_path', conflicts: [] };
                }
              }
              const flow = await runAnswerFlow({ guard, evidence: generationEvidence, generate: async (evidence) => {
                context = orderedPath ? orderedPathEvidence(checkedPath, evidence) : evidence;
                assert(context, 'Ordered prompt requires a complete, eligible path');
                modelCalled = true;
                const instructions = hasPaths
                  ? 'Use only the numbered evidence. Trace the two linked steps. Return the last step symbol as value and the numbers of both supporting passages as citations. If a step is missing, return value ABSTAIN and citations [].'
                  : 'Use the provided evidence only. Copy its exact symbol as value and return its 1-based citation number. If uncertain, return value ABSTAIN and citation 0.';
                return ollama.call('/api/generate', {
                  model, format: orderedPath ? pathValueSchema : hasPaths ? pathSchema : schema,
                  stream: false, keep_alive: '10m',
                  options: { temperature, seed: seeds[trial - 1], num_ctx: contextTokens, num_predict: maxOutput },
                  prompt: orderedPath ? orderedPathPrompt(item.question, context)
                    : instructions + '\nQuestion: ' + item.question + '\n'
                      + context.map(({ text }, index) => `${index + 1}. ${text}`).join('\n'),
                });
              } });
              if (flow.generated) {
                const result = flow.result;
                modelResponse = result.response;
                input = result.prompt_eval_count;
                output = result.eval_count;
                assert(Number.isSafeInteger(input) && input > 0 && input <= conditions.max_input_tokens);
                assert(Number.isSafeInteger(output) && output > 0 && output <= maxOutput);
                let raw;
                try { raw = JSON.parse(result.response); } catch { /* Reject incomplete model JSON. */ }
                const numbers = hasPaths ? raw?.citations : [raw?.citation];
                const cited = Array.isArray(numbers) && new Set(numbers).size === numbers.length
                  ? numbers.map((number) => Number.isInteger(number) ? context[number - 1] : null) : [];
                if (orderedPath) {
                  const verified = verifyPathValue(checkedPath, context, raw?.value);
                  if (verified && Object.keys(raw).length === 1) {
                    decision = 'answer';
                    answer = raw.value;
                    citations = verified;
                  } else {
                    reason = 'answer_not_supported_by_path';
                  }
                } else if (cited.length && cited.every((row) => row?.supports) && typeof raw?.value === 'string'
                  && raw.value !== 'ABSTAIN' && cited.some((row) => raw.value === JSON.parse(row.text).symbol)) {
                  const verified = repairPathCitations
                    ? verifyPathCitations(checkedPath, context, raw.value, cited) : { citations: cited, repaired: false };
                  if (verified) {
                    decision = 'answer';
                    answer = raw.value;
                    citations = verified.citations;
                    citationsRepaired = verified.repaired;
                  } else {
                    reason = 'answer_not_supported_by_path';
                  }
                }
              } else {
                reason = flow.result.reason;
                citations = flow.result.citations.map((id) => generationEvidence.find((e) => e.id === id));
              }
            }
            pair[arm] = {
              decision, reason, answer, ranked: ranked.map(({ ref }) => ref),
              ...(shared ? { selected_fixture_intent: selectedIntent } : {}),
              ...((checkSelectedSeries && series) || lookupProcedureId ? {
                edition_evidence: editionEvidence.map(({ ref }) => ref), edition_truncated: editionTruncated,
              } : {}),
              ...(lookupProcedureId ? { lookup_procedure_id: lookupProcedureId } : {}),
              ...(hasPaths ? { evidence_path_status: pathStatus, model_response: modelResponse } : {}),
              ...(repairPathCitations ? { citations_repaired: citationsRepaired } : {}),
              model_input: context.map(({ ref }) => ref), citations: citations.map(({ ref }) => ref),
              model_called: modelCalled, input_tokens: input, output_tokens: output,
              retrieval_ms: retrievalMs, total_ms: performance.now() - started,
            };
          }
          rows.push(pair);
        }
        console.log(`Completed ${++caseIndex}/${corpus.length} cases`);
      }
    });
  }
  assert.equal(await ollama.identify(), conditions.model_digest);
  await Bun.write(outputPath, rows.map((row) => JSON.stringify(row)).join('\n') + '\n');
}, 3_600_000);
