import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { createHash } from 'node:crypto';
import { decodeJwt } from 'jose';
import { sql } from '../src/db/client.js';
import { exactPathBenchmark } from '../src/routes/exact-path.js';
import { cssPathCases } from './support/mdn-css-path-cases.js';
import { editionPathCases } from './support/mdn-edition-path-cases.js';
import { ollamaClient } from './support/g2-ollama.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const integration = process.env.RUN_INTEGRATION === '1' ? test : test.skip;
const benchmark = process.env.RUN_G2_EXACT_PATH === '1' ? test : test.skip;
const editionBenchmark = process.env.RUN_G2_EDITION_PATH === '1' ? test : test.skip;
const day = '2026-01-01';
const pathUrl = '/search/exact-path';
const expected = { stable: 'answer', gap: 'abstain', correction: 'abstain',
  withdrawal: 'abstain', revocation: 'deny', scope: 'deny' };

async function pathFixture(execute) {
  return withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const send = (path, method, body, actor = headers, hooks) => request('/api/v1' + path, {
      method, headers: { 'Content-Type': 'application/json', ...actor },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    }, hooks && { [exactPathBenchmark]: hooks });
    async function call(path, method, status, body, actor) {
      const result = await send(path, method, body, actor);
      assert.equal(result.response.status, status, `${method} ${path}: ${result.body.error?.code}`);
      return result.body.data;
    }
    async function add(passage, procedureId, { indexed = false, approved = true, from = '2025-01-01', until } = {}) {
      const source = await call('/sources', 'POST', 201, {
        source_type: 'manual', title: passage.path_edge.symbol, url: passage.url,
      });
      const record = await call('/records', 'POST', 201, {
        record_type: 'plain_text', source_id: source.id, title: passage.path_edge.symbol,
        content: { path_edge: passage.path_edge }, plain_text: passage.description,
        metadata: { procedure_id: procedureId, effective_from: from, ...(until && { effective_until: until }) },
      });
      const version = record.current_version.id;
      if (approved) {
        const review = await call(`/records/${record.id}/submit-review`, 'POST', 201, {});
        await call(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
      }
      if (indexed) await call(`/search/records/${record.id}/versions/${version}/index`, 'PUT', 200, {});
      return { record_id: record.id, record_version_id: version,
        source_id: source.id, source_revision: source.revision, source_url: source.url };
    }
    return execute({ send, call, add, roleHeaders });
  });
}

integration('exact path endpoint uses only reviewed effective edges and validates the contract', async () => {
  await pathFixture(async ({ send, call, add, roleHeaders }) => {
    const item = cssPathCases[0];
    const body = { procedure_id: crypto.randomUUID(), as_of: day, path: item.path };
    const root = await add(item.start, body.procedure_id);
    const terminal = await add(item.terminal, body.procedure_id);
    await add(item.terminal, body.procedure_id, { approved: false });
    await add(item.terminal, body.procedure_id, { from: '2026-02-01' });
    await add(item.terminal, crypto.randomUUID());
    const viewer = await roleHeaders('viewer');
    const response = await send(pathUrl, 'POST', body, viewer);
    assert.equal(response.response.status, 200);
    assert.equal(response.response.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(response.body.data, {
      decision: 'answer', reason: null, value: item.terminal.path_edge.symbol, citations: [root, terminal],
    });
    await call(pathUrl, 'POST', 400, { ...body, model: 'unexpected' }, viewer);
    await call(pathUrl, 'POST', 400, { ...body, as_of: '2026-02-30' }, viewer);
    await call(pathUrl, 'POST', 413, { ...body, padding: 'x'.repeat(4096) }, viewer);
    const recordOnly = await call('/auth/api-keys', 'POST', 201, { name: 'Record reader', scopes: ['records:read'] });
    await call(pathUrl, 'POST', 403, body, { Authorization: `Bearer ${recordOnly.key}` });

    const viewerId = decodeJwt(viewer.Authorization.split(' ')[1]).sub;
    const denied = await send(pathUrl, 'POST', body, viewer, {
      beforeRelease: async ({ decision }) => {
        assert.equal(decision, 'answer');
        await sql`UPDATE auth.workspace_memberships SET status='suspended' WHERE user_id=${viewerId}`;
      },
    });
    assert.equal(denied.response.status, 403);
    assert.equal(denied.body.data, null);

    const competitor = { ...item.distractor, path_edge: {
      ...item.distractor.path_edge, relation: item.path.relations[1],
    } };
    const raced = await send(pathUrl, 'POST', body, undefined, {
      beforeRelease: () => add(competitor, body.procedure_id),
    });
    assert.deepEqual(raced.body.data, { decision: 'abstain', reason: 'evidence_changed', value: null, citations: [] });
    const ambiguous = await call(pathUrl, 'POST', 200, body);
    assert.deepEqual(ambiguous, { decision: 'abstain', reason: 'ambiguous_path', value: null, citations: [] });
  });
}, 30_000);

integration('exact path composes edition boundaries with late correction and scope changes', async () => {
  await pathFixture(async ({ send, call, add }) => {
    const procedureId = crypto.randomUUID();
    const path = { start: 'device', relations: ['selects', 'specifies'] };
    const body = { procedure_id: procedureId, as_of: day, path };
    const beforeCutover = { ...body, as_of: '2025-12-31' };

    async function addEdition(name, dates) {
      const profile = name + '-profile';
      const setting = name + '-setting';
      const root = await add({
        url: `https://example.invalid/${procedureId}/${name}/profile`,
        description: 'Selects the profile for this edition.',
        path_edge: { symbol: 'device', from: 'device', relation: 'selects', to: profile },
      }, procedureId, { ...dates, indexed: false });
      const terminal = await add({
        url: `https://example.invalid/${procedureId}/${name}/setting`,
        description: 'Specifies the setting for this profile.',
        path_edge: { symbol: setting, from: profile, relation: 'specifies', to: setting },
      }, procedureId, dates);
      return { decision: 'answer', reason: null, value: setting, citations: [root, terminal] };
    }

    const earlier = await addEdition('earlier', { until: day });
    const current = await addEdition('current', { from: day, indexed: true });
    await addEdition('draft', { from: day, approved: false });
    assert.deepEqual(await call(pathUrl, 'POST', 200, beforeCutover), earlier);
    assert.deepEqual(await call(pathUrl, 'POST', 200, body), current);
    assert.deepEqual(await call(pathUrl, 'POST', 200, { ...body, as_of: '2026-01-02' }), current);

    const key = await call('/auth/api-keys', 'POST', 201, {
      name: 'Edition reader', scopes: ['records:read', 'sources:read'],
    });
    const candidate = current.citations[1];
    const response = await send(pathUrl, 'POST', body, { Authorization: `Bearer ${key.key}` }, {
      beforeRelease: async (prepared) => {
        assert.deepEqual(prepared, current);
        const corrected = await call(`/sources/${candidate.source_id}`, 'PATCH', 200, {
          title: 'Corrected setting', expected_revision: candidate.source_revision,
        });
        assert.equal(corrected.revision, candidate.source_revision + 1);
        await sql`UPDATE auth.api_keys SET scopes = ARRAY['records:read']::text[] WHERE id = ${key.id}`;
      },
    });
    assert.equal(response.response.status, 403);
    assert.equal(response.body.data, null);
    const [oldChunk] = await sql`SELECT 1 FROM dataset.record_search_chunks
      WHERE record_version_id = ${candidate.record_version_id} LIMIT 1`;
    assert(oldChunk);

    assert.deepEqual(await call(pathUrl, 'POST', 200, body), {
      decision: 'abstain', reason: 'missing_path', value: null, citations: [],
    });
    assert.deepEqual(await call(pathUrl, 'POST', 200, beforeCutover), earlier);
  });
}, 30_000);

integration('exact path fails closed if a late writer holds a citation lock', async () => {
  await pathFixture(async ({ send, add }) => {
    const item = cssPathCases[0];
    const body = { procedure_id: crypto.randomUUID(), as_of: day, path: item.path };
    await add(item.start, body.procedure_id);
    const pin = await add(item.terminal, body.procedure_id);
    const acquired = Promise.withResolvers();
    const release = Promise.withResolvers();
    let writer;
    try {
      const result = await send(pathUrl, 'POST', body, undefined, { beforeRelease: () => {
        writer = sql.begin(async (tx) => {
          await tx`UPDATE dataset.sources SET title = 'Concurrent revision' WHERE id = ${pin.source_id}`;
          acquired.resolve();
          await release.promise;
        });
        writer.catch(acquired.reject);
        return acquired.promise;
      } });
      assert.equal(result.response.status, 503);
      assert.equal(result.body.data, null);
      assert.equal(result.body.error.code, 'EXACT_PATH_RETRY');
    } finally {
      release.resolve();
      await writer;
    }
  });
}, 10_000);

editionBenchmark('G2 compares combined and single exact path changes at the same request count', async () => {
  const output = process.env.G2_EDITION_PATH_OUTPUT;
  assert(output && !(await Bun.file(output).exists()), 'Use a new observation output path');
  const before = '2025-12-31';
  const after = '2026-01-02';
  const matureCutover = '2025-06-01';
  const trials = [0, 1];
  // Expected editions and decisions are fixed before any request runs.
  const pairs = [
    ['before', before, 'earlier',
      { answer: 'earlier' }, { answer: 'earlier', correct: 'current', hop: 1 }],
    ['boundary', day, 'current',
      { answer: 'current' }, { answer: 'current', correct: 'earlier', hop: 0 }],
    ['after', after, 'current',
      { answer: 'current' }, { answer: 'current', correct: 'earlier', hop: 1 }],
    ['first-hop-correction', day, 'current',
      { cutover: matureCutover, correct: 'current', hop: 0 }, { correct: 'current', hop: 0 }],
    ['second-hop-correction', after, 'current',
      { cutover: matureCutover, correct: 'current', hop: 1 }, { correct: 'current', hop: 1 }],
    ['scope-change', day, 'current',
      { cutover: matureCutover, dropScope: true }, { correct: 'current', hop: 1, dropScope: true }],
  ];
  const rows = [];
  const suiteStart = performance.now();
  await pathFixture(async ({ send, call, add }) => {
    async function observe(item, trial, pair, arm, variant) {
      const setupStart = performance.now();
      const [scenario, asOf, startingEdition] = pair;
      const cutover = variant.cutover ?? day;
      const procedureId = crypto.randomUUID();
      const pins = {};
      for (const [edition, dates] of [['earlier', { until: cutover }], ['current', { from: cutover }]]) {
        pins[edition] = [
          await add(item.root, procedureId, { ...dates, indexed: true }),
          await add(item[edition], procedureId, { ...dates, indexed: true }),
        ];
      }
      const key = await call('/auth/api-keys', 'POST', 201, {
        name: 'G2 edition comparison reader', scopes: ['records:read', 'sources:read'],
      });
      const reader = { Authorization: `Bearer ${key.key}` };
      const setupMs = performance.now() - setupStart;
      const answer = (edition) => ({
        decision: 'answer', reason: null, value: item[edition].path_edge.symbol, citations: pins[edition],
      });
      const wanted = variant.dropScope ? { status: 403, data: null }
        : { status: 200, data: variant.answer ? answer(variant.answer)
          : { decision: 'abstain', reason: 'evidence_changed', value: null, citations: [] } };
      const corrected = variant.correct ? pins[variant.correct][variant.hop] : null;
      let mutationMs = 0;
      const beforeRelease = async (prepared) => {
        assert.deepEqual(prepared, answer(startingEdition));
        const start = performance.now();
        if (corrected) {
          const source = await call(`/sources/${corrected.source_id}`, 'PATCH', 200, {
            title: 'Corrected procedure reference', expected_revision: corrected.source_revision,
          });
          assert.equal(source.revision, corrected.source_revision + 1);
        }
        if (variant.dropScope) {
          const [keyRow] = await sql`UPDATE auth.api_keys SET scopes = ARRAY['records:read']::text[]
            WHERE id = ${key.id} RETURNING scopes`;
          assert.deepEqual(keyRow.scopes, ['records:read']);
        }
        if (corrected || variant.dropScope) mutationMs = performance.now() - start;
      };
      const requestStart = performance.now();
      const { response, body } = await send(pathUrl, 'POST', {
        procedure_id: procedureId, as_of: asOf, path: item.path,
      }, reader, { beforeRelease });
      const requestMs = performance.now() - requestStart;
      const indexProbe = corrected ?? (variant.dropScope ? pins.current[1] : null);
      if (indexProbe) {
        const [chunk] = await sql`SELECT 1 FROM dataset.record_search_chunks
          WHERE record_version_id = ${indexProbe.record_version_id} LIMIT 1`;
        assert(chunk, 'Old index row is required for this observation');
      }
      const result = { status: response.status, data: body.data };
      const label = `${item.id} ${scenario} ${arm}`;
      assert.deepEqual(result, wanted, label);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.equal(body.error?.code ?? null, variant.dropScope ? 'ACCESS_CHANGED' : null);
      const invalidPins = [...pins.earlier, ...pins.current].filter((pin) =>
        !wanted.data?.citations.some(({ record_version_id }) => record_version_id === pin.record_version_id));
      const serialized = JSON.stringify(body);
      assert(!invalidPins.some((pin) =>
        [pin.record_version_id, pin.record_id, pin.source_id].some((id) => serialized.includes(id))), label);
      return {
        case_id: item.id, language: item.language, trial, arm, scenario, as_of: asOf, cutover,
        corrected_pin: corrected, scope_removed: !!variant.dropScope, old_index_present: !!indexProbe,
        wanted, result, setup_ms: setupMs, request_ms: requestMs, mutation_ms: mutationMs,
      };
    }

    for (const [index, item] of editionPathCases.entries()) {
      for (const trial of trials) {
        for (const [pairIndex, pair] of pairs.entries()) {
          const variants = [['single', pair[3]], ['combined', pair[4]]];
          if ((index + trial + pairIndex) % 2) variants.reverse();
          for (const [arm, variant] of variants) rows.push(await observe(item, trial, pair, arm, variant));
        }
      }
      console.log(`Completed ${item.id}`);
    }
  });
  const manifest = {
    trials, queries_per_arm: editionPathCases.length * trials.length * pairs.length,
    corpus_sha256: createHash('sha256').update(JSON.stringify(editionPathCases)).digest('hex'),
    suite_ms: performance.now() - suiteStart,
  };
  await Bun.write(output, [manifest, ...rows].map((row) => JSON.stringify(row)).join('\n') + '\n');
}, 180_000);

benchmark('G2 CSS API benchmark compares direct return and real model at the same release boundary', async () => {
  const { G2_EXACT_PATH_OUTPUT: output, SARA_EVAL_OLLAMA_URL: endpoint } = process.env;
  assert(output && endpoint && !(await Bun.file(output).exists()), 'Use a new output path and local Ollama endpoint');
  const modelName = process.env.SARA_EVAL_MODEL || 'lfm3-omni:latest';
  const ollama = ollamaClient(endpoint, modelName);
  const modelDigest = await ollama.identify();
  const seeds = [42, 43];
  const options = { temperature: 0, num_ctx: 2048, num_predict: 96 };
  const format = { type: 'object', required: ['value'], additionalProperties: false,
    properties: { value: { type: 'string' } } };
  await ollama.call('/api/generate', { model: modelName, stream: false, keep_alive: '10m',
    prompt: 'Return one word.', options: { ...options, num_predict: 8 } });
  const rows = [];
  await pathFixture(async ({ send, call, add }) => {
    async function observe(item, trial, scenario, arm) {
      const body = { procedure_id: crypto.randomUUID(), as_of: day, path: item.path };
      const passages = scenario === 'gap' ? [item.start, item.distractor] : [item.start, item.terminal, item.distractor];
      const pins = [];
      for (const passage of passages) pins.push(await add(passage, body.procedure_id, { indexed: true }));
      const key = await call('/auth/api-keys', 'POST', 201, {
        name: 'G2 CSS path test', scopes: ['records:read', 'sources:read'],
      });
      const reader = { Authorization: `Bearer ${key.key}` };
      let model = null, mutationMs = null, provisional;
      const changed = !['stable', 'gap'].includes(scenario);
      const affected = pins[trial];
      const hooks = {
        beforeRelease: async (candidate) => {
          provisional = candidate.decision;
          assert.equal(provisional, scenario === 'gap' ? 'abstain' : 'answer');
          if (!changed) return;
          const started = performance.now();
          if (scenario === 'correction') {
            const source = await call(`/sources/${affected.source_id}`, 'PATCH', 200, {
              title: 'Corrected operating note', expected_revision: affected.source_revision,
            });
            assert.equal(source.revision, affected.source_revision + 1);
          } else if (scenario === 'withdrawal') {
            await call(`/sources/${affected.source_id}`, 'DELETE', 200);
          } else if (scenario === 'revocation') {
            await call(`/auth/api-keys/${key.id}`, 'DELETE', 200);
          } else {
            await sql`UPDATE auth.api_keys SET scopes = ARRAY['records:read']::text[] WHERE id = ${key.id}`;
          }
          mutationMs = performance.now() - started;
        },
      };
      if (arm === 'model') {
        hooks.verifyValue = async ([root, terminal]) => {
          const generated = await ollama.call('/api/generate', {
            model: modelName, stream: false, keep_alive: '10m', format, options: { ...options, seed: seeds[trial] },
            prompt: [
              'Return JSON with one key, "value". Copy the CSS property identifier from the Property field exactly.',
              'Question: ' + item.question, 'Starting evidence: ' + root.excerpt,
              'Terminal evidence: ' + terminal.excerpt, 'Property: ' + terminal.symbol,
            ].join('\n'),
          });
          model = { input_tokens: generated.prompt_eval_count, output_tokens: generated.eval_count };
          assert(model.input_tokens > 0 && model.input_tokens <= options.num_ctx - options.num_predict);
          assert(model.output_tokens > 0 && model.output_tokens <= options.num_predict);
          let parsed;
          try { parsed = JSON.parse(generated.response); } catch { /* The release gate holds incomplete JSON. */ }
          return typeof parsed?.value === 'string' && Object.keys(parsed).length === 1 ? parsed.value : null;
        };
      }
      const started = performance.now();
      const { response, body: result } = await send(pathUrl, 'POST', body, reader, hooks);
      const elapsed = performance.now() - started;
      const decision = result.data?.decision ?? 'deny';
      const citations = result.data?.citations ?? [];
      const value = result.data?.value ?? null;
      const wanted = scenario === 'stable' ? pins.slice(0, 2) : [];
      const correct = decision === expected[scenario] && value === (scenario === 'stable' ? item.terminal.path_edge.symbol : null)
        && JSON.stringify(citations) === JSON.stringify(wanted);
      const correctCitations = citations.filter((citation) =>
        wanted.some((pin) => JSON.stringify(pin) === JSON.stringify(citation))).length;
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.equal(response.status, scenario === 'revocation' ? 401 : scenario === 'scope' ? 403 : 200);
      if (changed || scenario === 'gap') assert(correct, `${item.id} ${arm} ${scenario} leaked or failed`);
      if (scenario === 'gap') assert.equal(model, null);
      if (scenario === 'correction' || scenario === 'withdrawal') {
        assert.equal(result.data.reason, 'evidence_changed');
        const [chunk] = await sql`SELECT 1 FROM dataset.record_search_chunks
          WHERE record_version_id = ${affected.record_version_id} LIMIT 1`;
        assert(chunk);
      }
      return { case_id: item.id, scenario, seed: seeds[trial], arm, status: response.status, provisional, correct,
        correct_citations: correctCitations, result, model, mutation_ms: mutationMs, total_ms: elapsed };
    }

    for (const [index, item] of cssPathCases.entries()) {
      for (const [caseIndex, scenario] of Object.keys(expected).entries()) {
        for (const trial of seeds.keys()) {
          const arms = (index + caseIndex + trial) % 2 ? ['model', 'direct'] : ['direct', 'model'];
          for (const arm of arms) rows.push(await observe(item, trial, scenario, arm));
        }
      }
      console.log(`Completed ${item.id}`);
    }
  });
  assert.equal(await ollama.identify(), modelDigest);
  const manifest = { model_name: modelName, model_digest: modelDigest, options, seeds, day,
    corpus_sha256: createHash('sha256').update(JSON.stringify(cssPathCases)).digest('hex') };
  await Bun.write(output, [manifest, ...rows].map((row) => JSON.stringify(row)).join('\n') + '\n');
}, 600_000);
