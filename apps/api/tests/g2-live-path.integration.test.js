import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { createHash } from 'node:crypto';
import { sql } from '../src/db/client.js';
import { resolveTerminalSymbol } from '../../../experiments/verified-path-answer.js';
import { orderedPathPrompt } from './support/g2-evidence-path.js';
import { livePathCases } from './support/g2-live-path-cases.js';
import { releasePathAnswer, withheld } from './support/g2-live-path-release.js';
import { ollamaClient } from './support/g2-ollama.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const run = process.env.RUN_G2_LIVE_PATH === '1' ? test : test.skip;
const seeds = [42, 43];
const day = '2026-01-01';
const limit = 10;
const options = { temperature: 0, num_ctx: 2048, num_predict: 96 };
const format = { type: 'object', required: ['value'], additionalProperties: false,
  properties: { value: { type: 'string' } } };
const arms = ['direct', 'model'];
const expected = { stable: 'answer', gap: 'abstain', correction: 'abstain',
  withdrawal: 'abstain', revocation: 'deny', scope: 'deny' };
const scopes = ['records:read', 'sources:read'];

function summarize(rows) {
  const quantiles = (items) => {
    const sorted = [...items].sort((a, b) => a - b);
    const percentile = (fraction) => sorted[Math.ceil(sorted.length * fraction) - 1];
    return { p50: percentile(0.5), p95: percentile(0.95) };
  };
  return Object.fromEntries(arms.map((arm) => {
    const observations = rows.filter((row) => row.arm === arm);
    const stable = observations.filter(({ scenario }) => scenario === 'stable');
    const changes = observations.filter(({ mutation_ms }) => mutation_ms !== null);
    const totals = {
      correct: observations.filter(({ correct }) => correct).length, observations: observations.length,
      correct_values: stable.filter(({ correct }) => correct).length, stable: stable.length,
      correct_citations: observations.reduce((count, row) => count + row.correct_citations, 0),
      citations: observations.reduce((count, { response }) => count + response.citations.length, 0),
      held: observations.filter(({ response }) => response.decision === 'abstain').length,
      denied: observations.filter(({ response }) => response.decision === 'deny').length,
      model_calls: observations.filter(({ model }) => model !== null).length,
      changes: changes.length, invalid_responses: changes.filter(({ correct }) => !correct).length,
      stable_ms: quantiles(stable.map(({ total_ms }) => total_ms)),
      all_ms: quantiles(observations.map(({ total_ms }) => total_ms)),
      release_ms: quantiles(observations.filter(({ release_ms }) => release_ms !== null)
        .map(({ release_ms }) => release_ms)),
    };
    return [arm, totals];
  }));
}

run('G2 live comparison rechecks both pins and current access before returning answers', async () => {
  const { G2_LIVE_PATH_OUTPUT: output, SARA_EVAL_OLLAMA_URL: endpoint } = process.env;
  assert(output && endpoint && !(await Bun.file(output).exists()), 'Use a new output path and local Ollama endpoint');
  const modelName = process.env.SARA_EVAL_MODEL || 'lfm3-omni:latest';
  const ollama = ollamaClient(endpoint, modelName);
  const modelDigest = await ollama.identify();
  // Warm the same model once before measuring any arm.
  await ollama.call('/api/generate', { model: modelName, stream: false, keep_alive: '10m',
    prompt: 'Return one word.', options: { ...options, num_predict: 8 } });
  const rows = [];
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    async function call(path, method, status, body, actor = headers) {
      const result = await request('/api/v1' + path, {
        method, headers: actor, ...(body && { body: JSON.stringify(body) }),
      });
      assert.equal(result.response.status, status, `${method} ${path}: ${result.body.error?.code}`);
      return result.body.data;
    }

    async function seedRecord(passage, procedureId) {
      const source = await call('/sources', 'POST', 201, {
        source_type: 'manual', title: passage.symbol, url: passage.url,
      });
      const { url, ...fields } = passage;
      const text = JSON.stringify(fields);
      const record = await call('/records', 'POST', 201, {
        record_type: 'plain_text', source_id: source.id, title: passage.symbol,
        content: { text }, plain_text: text, metadata: { procedure_id: procedureId, effective_from: '2025-01-01' },
      });
      const review = await call(`/records/${record.id}/submit-review`, 'POST', 201, {});
      await call(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
      const version_id = record.current_version.id;
      const indexed = await call(`/search/records/${record.id}/versions/${version_id}/index`, 'PUT', 200, {});
      assert(indexed.chunk_count > 0);
      return { id: record.id, version_id, source_id: source.id, source_revision: source.revision, url };
    }

    async function observe(item, trial, scenario, arm) {
      const procedureId = crypto.randomUUID();
      const passages = scenario === 'gap' ? [item.start, item.distractor] : [item.start, item.terminal, item.distractor];
      const fixtures = new Map();
      for (const passage of passages) {
        const pin = await seedRecord(passage, procedureId);
        fixtures.set(pin.id, pin);
      }
      const key = await call('/auth/api-keys', 'POST', 201, { name: 'G2 path test reader', scopes });
      const reader = { Authorization: `Bearer ${key.key}` };
      const query = new URLSearchParams({ q: item.query, mode: 'confirmed', as_of: day,
        procedure_id: procedureId, limit: String(limit) });
      const started = performance.now();
      const hits = await call(`/search/hybrid?${query}`, 'GET', 200, null, reader);
      const evidence = hits.map((row) => {
        const ref = fixtures.get(row.id);
        assert.deepEqual(ref, { id: row.id, version_id: row.version_id, source_id: row.source_id,
          source_revision: row.source_revision, url: row.source_url });
        return { id: row.id, ref: { ...ref, key: item.id, fixture_record: ref.id },
          supports: true, text: row.excerpt, ...JSON.parse(row.excerpt) };
      });
      const path = resolveTerminalSymbol(item.path, evidence);
      assert.equal(path.decision, scenario === 'gap' ? 'abstain' : 'answer',
        `Expected path at retrieval: ${item.id} ${scenario}`);

      let model = null;
      let candidate = path;
      if (arm === 'model' && path.decision === 'answer') {
        const context = path.citations.map((ref) => evidence.find(({ id }) => ref.id === id));
        const generated = await ollama.call('/api/generate', { model: modelName, stream: false, keep_alive: '10m',
          format, options: { ...options, seed: seeds[trial] }, prompt: orderedPathPrompt(item.question, context) });
        model = { input_tokens: generated.prompt_eval_count, output_tokens: generated.eval_count,
          generation_ms: generated.total_duration / 1e6 };
        assert(model.input_tokens > 0 && model.input_tokens <= options.num_ctx - options.num_predict);
        assert(model.output_tokens > 0 && model.output_tokens <= options.num_predict);
        let value;
        try { value = JSON.parse(generated.response); } catch { /* Incomplete model response. */ }
        if (value?.value !== path.answer || Object.keys(value).length !== 1) {
          candidate = withheld('answer_not_supported_by_path');
        }
      }

      // Keep the provisional response buffered. Commit from another request
      // after the candidate exists, then let the same final check run in both arms.
      let mutationMs = null;
      const mutationStart = performance.now();
      const affected = path.citations[trial];
      if (scenario === 'correction') {
        const revised = await call(`/sources/${affected.source_id}`, 'PATCH', 200, {
          expected_revision: affected.source_revision, title: 'Corrected operating note',
        });
        assert.equal(revised.revision, affected.source_revision + 1);
      } else if (scenario === 'withdrawal') {
        await call(`/sources/${affected.source_id}`, 'DELETE', 200);
      } else if (scenario === 'revocation') {
        await call(`/auth/api-keys/${key.id}`, 'DELETE', 200);
      } else if (scenario === 'scope') {
        await sql`UPDATE auth.api_keys SET scopes = ARRAY['records:read']::text[] WHERE id = ${key.id}`;
      }
      if (!['stable', 'gap'].includes(scenario)) mutationMs = performance.now() - mutationStart;
      const releaseStart = performance.now();
      const response = path.decision === 'answer'
        ? await releasePathAnswer({ token: key.key, day, path, candidate }) : path;
      const finished = performance.now();

      const expectedUrls = scenario === 'stable' ? [item.start.url, item.terminal.url] : [];
      const citationUrls = response.citations.map(({ url }) => url);
      const exactCitations = citationUrls.length === expectedUrls.length &&
        expectedUrls.every((url, index) => citationUrls[index] === url);
      const correct = response.decision === expected[scenario] && exactCitations &&
        response.answer === (scenario === 'stable' ? item.terminal.symbol : null);
      if (mutationMs !== null) {
        assert(correct, `Unexpected response after ${scenario}: ${item.id} ${arm}`);
        assert.equal(response.reason, expected[scenario] === 'deny' ? 'access_changed' : 'evidence_changed');
      }
      if (scenario === 'correction' || scenario === 'withdrawal') {
        const [chunk] = await sql`SELECT 1 FROM dataset.record_search_chunks
          WHERE record_version_id = ${affected.version_id} LIMIT 1`;
        assert(chunk, 'Expected a stale index entry until the reindex job runs');
      }
      if (scenario === 'gap') assert(correct && model === null);
      return {
        case_id: item.id, language: item.language, seed: seeds[trial], scenario, arm,
        changed_path_step: scenario === 'correction' || scenario === 'withdrawal' ? trial + 1 : null,
        retrieved: evidence.map(({ ref }) => ref), provisional_decision: candidate.decision, response,
        correct, correct_citations: new Set(citationUrls.filter((url) => expectedUrls.includes(url))).size,
        model, mutation_ms: mutationMs, release_ms: path.decision === 'answer' ? finished - releaseStart : null,
        total_ms: finished - started,
      };
    }

    for (const [index, item] of livePathCases.entries()) {
      for (const [scenarioIndex, scenario] of Object.keys(expected).entries()) {
        for (const trial of seeds.keys()) {
          const order = (index + scenarioIndex + trial) % 2 === 0 ? arms : [...arms].reverse();
          for (const arm of order) rows.push(await observe(item, trial, scenario, arm));
        }
      }
      console.log(`Completed ${item.id}`);
    }
  });
  assert.equal(await ollama.identify(), modelDigest);
  const summary = summarize(rows);
  const manifest = { model_name: modelName, model_digest: modelDigest, seeds, options, day,
    retrieval_limit: limit, corpus_sha256: createHash('sha256').update(JSON.stringify(livePathCases)).digest('hex'),
    summary };
  await Bun.write(output, [manifest, ...rows].map((row) => JSON.stringify(row)).join('\n') + '\n');
  console.log(JSON.stringify(summary, null, 2));
}, 600_000);
