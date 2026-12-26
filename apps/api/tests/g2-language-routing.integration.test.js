import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { cases, languages, readRenderedDuration, resolveAlias } from './support/g2-language-cases.js';
import { procedureBlock, renderVerifiedDuration, sameDuration } from './support/g2-language-release.js';
import { ollamaClient } from './support/g2-ollama.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const run = process.env.RUN_G2_LANGUAGE_ROUTING === '1' ? test : test.skip;
const day = '2026-01-01';
const arms = ['direct', 'english', 'common_id'];
const modes = ['fixed', 'search'];
const options = { temperature: 0, seed: 42, num_ctx: 768 };
const caps = { translation: 48, judgment: 64, rendering: 32 };
const budget = { model_calls: 3, total_context_tokens: 2304, output_tokens: 144, lookups: 1, top_k: 3 };
const format = (properties) => ({
  type: 'object', additionalProperties: false, properties, required: Object.keys(properties),
});
const textFormat = format({ text: { type: 'string' } });
const judgmentFormat = format({
  pick: { type: 'integer' }, operator: { enum: ['minimum', 'maximum', 'exact', 'none'] },
  value: { type: 'integer' }, unit: { enum: ['minute', 'second', 'none'] },
});
const waitForms = {
  en: 'Duration is [at least | at most | exactly] [number] [seconds | minutes].',
  ja: '時間は[number][秒 | 分][以上 | 以下 | ちょうど]です。',
  'zh-CN': '时长[至少 | 至多 | 恰好][number][秒 | 分钟]。',
};
const searchWords = (text) => text.trim().replace(/\s+/gu, ' ').split(' ').slice(0, 12).join(' ').slice(0, 200);
const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);

run('G2 compares language routing with fixed and live evidence under a shared budget', async () => {
  const { G2_LANGUAGE_OUTPUT: output, SARA_EVAL_OLLAMA_URL: endpoint } = process.env;
  assert(output && endpoint && !(await Bun.file(output).exists()), 'Use a new output path and local Ollama');
  const model = process.env.SARA_EVAL_MODEL || 'lfm3-omni:latest';
  const ollama = ollamaClient(endpoint, model);
  const digest = await ollama.identify();
  await ollama.call('/api/generate', { model, prompt: 'Say ready.', stream: false, think: false,
    keep_alive: '10m', options: { ...options, num_predict: 8 } });
  const rows = [];
  await withWorkspaceFixture(async ({ request, headers, roleSession }) => {
    const reviewer = await roleSession('reviewer');
    const admin = await roleSession('admin');
    async function call(path, method, status, body, actor) {
      const result = await request('/api/v1' + path, {
        method, headers: { 'Content-Type': 'application/json', ...(actor ?? await admin()) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      assert.equal(result.response.status, status, `${method} ${path}: ${result.body.error?.code}`);
      return result.body.data;
    }
    const key = await call('/auth/api-keys', 'POST', 201, {
      name: 'Language routing records-only control', scopes: ['records:read'],
    }, headers);
    const restricted = { Authorization: `Bearer ${key.key}` };
    const eligible = new Map();
    const subjects = new Map();

    async function publish(source, origin, fact) {
      const phrase = { minimum: 'at least', maximum: 'at most', exact: 'exactly' }[fact.operator];
      const excerpt = `${origin.title}: the approved duration is ${phrase} ${fact.value} ${fact.unit}s.`;
      const record = await call('/records', 'POST', 201, {
        record_type: 'plain_text', source_id: source.id, title: origin.title,
        content: fact, plain_text: excerpt, metadata: { procedure_id: origin.id, effective_from: '2025-01-01' },
      });
      const review = await call(`/records/${record.id}/submit-review`, 'POST', 201, {});
      await call(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200,
        { decision: 'approved' }, await reviewer());
      const version = record.current_version.id;
      const index = await call(`/search/records/${record.id}/versions/${version}/index`, 'PUT', 200, {});
      assert(index.chunk_count > 0);
      const pin = { id: record.id, version_id: version, source_id: source.id,
        source_revision: source.revision, source_url: source.url };
      return { pin, fact, excerpt, procedure: origin.id };
    }

    for (const item of cases) {
      const url = `https://example.invalid/g2-language-routing/${item.id}`;
      const source = await call('/sources', 'POST', 201, { source_type: 'manual', url, title: item.title });
      const original = await publish(source, item, item.prior ?? item.fact);
      let current = original;
      let stale = null;
      if (item.prior) {
        stale = original;
        current = null;
        if (item.phase === 'withdrawn') await call(`/sources/${source.id}`, 'DELETE', 200);
        else {
          const corrected = await call(`/sources/${source.id}`, 'PATCH', 200, {
            expected_revision: 1, title: item.title, url: url + '/corrected',
          });
          assert.equal(corrected.revision, 2);
          if (item.fact) current = await publish(corrected, item, item.fact);
        }
      }
      if (current) eligible.set(current.pin.version_id, current);
      subjects.set(item.id, { current, stale });
    }

    async function search(query, procedure, denied) {
      const parameters = new URLSearchParams({ q: searchWords(query), as_of: day,
        mode: 'confirmed', limit: String(budget.top_k) });
      if (procedure) parameters.set('procedure_id', procedure);
      const result = await call('/search/hybrid?' + parameters, 'GET', denied ? 403 : 200,
        undefined, denied ? restricted : undefined);
      if (denied) {
        assert.equal(result, null);
        return [];
      }
      return result.map(({ id, version_id, source_id, source_revision, source_url, excerpt }) => {
        const hit = eligible.get(version_id);
        assert(hit, 'Confirmed search returned a stale or unknown version');
        assert.deepEqual({ id, version_id, source_id, source_revision, source_url }, hit.pin);
        assert.equal(excerpt, hit.excerpt);
        return hit;
      });
    }

    async function observe(item, language, mode, arm, denied) {
      const started = performance.now();
      const calls = [];
      const generate = async (stage, prompt, schema) => {
        const result = await ollama.call('/api/generate', {
          model, prompt, format: schema, stream: false, think: false, keep_alive: '10m',
          options: { ...options, num_predict: caps[stage] },
        });
        const { prompt_eval_count: input, eval_count: produced, response: raw } = result;
        assert(input > 0 && produced > 0 && input + produced <= options.num_ctx);
        assert(produced <= caps[stage]);
        calls.push({ stage, input, output: produced, raw });
        try { return JSON.parse(raw); } catch { return null; }
      };
      const question = item.questions[languages.indexOf(language)];
      const { current, stale } = subjects.get(item.id);
      const expected = denied ? null : current;
      const resolvedProcedure = resolveAlias(question, language);
      const releaseProcedure = denied ? null : resolvedProcedure;
      const alias = arm === 'common_id' ? resolvedProcedure : null;
      let query = question;
      let translationFallback = false;
      let evidence = [];
      let lookups = 0;
      let judgment = null;
      let rendered = null;
      let renderedFact = null;
      let renderingSource = null;
      let releaseBlock = null;
      let picked = null;
      let status = 'deny';
      if (denied) {
        evidence = await search(question, null, true);
        lookups++;
      } else {
        if (arm === 'english' && language !== 'en') {
          const translated = await generate('translation',
            'Translate this question into English in at most 12 words. Keep the subject and intent. JSON text only.\n' + question, textFormat);
          if (typeof translated?.text === 'string' && /[a-z]/iu.test(translated.text)) query = translated.text;
          else translationFallback = true;
        }
        if (mode === 'search') {
          const title = cases.find(({ id }) => id === alias)?.title;
          evidence = await search(title ?? query, alias, false);
          lookups++;
        } else if (expected) {
          evidence = [expected];
        }
        const notes = evidence.map(({ excerpt, procedure }, i) => `${i + 1}: [${procedure}] ${excerpt}`).join('\n');
        const intent = alias ? `Find the approved duration rule for ID ${alias}.` : query;
        judgment = await generate('judgment', [
          'Choose the note about the exact procedure asked. Copy its duration. at least=minimum, at most=maximum.',
          'Use exact for a fixed duration. pick is the note number. If no matching note, use pick 0, none, 0, none.',
          'Question: ' + intent, 'Notes: ' + (notes || '(no evidence)'),
        ].join('\n'), judgmentFormat);
        picked = Number.isInteger(judgment?.pick) && judgment.pick > 0 ? evidence[judgment.pick - 1] : null;
        status = 'abstain';
        const verified = picked && sameDuration(judgment, picked.fact);
        if (verified) releaseBlock = procedureBlock(releaseProcedure, picked.procedure);
        if (verified && !releaseBlock) {
          if (arm === 'common_id') {
            renderingSource = 'template';
            rendered = renderVerifiedDuration(picked.fact, language);
            assert(rendered, 'A verified duration must fit the template');
          } else {
            renderingSource = 'model';
            const result = await generate('rendering', [
              `Write the duration in ${language}. Preserve number, unit and minimum/maximum/exact.`,
              `write one sentence following ${waitForms[language]}`,
              'Map minimum, maximum, exact to the first, second, third alternatives. Use no brackets.',
              JSON.stringify(picked.fact),
            ].join('\n'), textFormat);
            rendered = typeof result?.text === 'string' ? result.text : null;
          }
          renderedFact = rendered === null ? null : readRenderedDuration(rendered, language);
          if (sameDuration(renderedFact, picked.fact)) status = 'answer';
        }
      }
      const input = total(calls, 'input');
      const produced = total(calls, 'output');
      assert(calls.length <= budget.model_calls && lookups <= budget.lookups);
      assert(input + produced <= budget.total_context_tokens && produced <= budget.output_tokens);
      if (denied) assert(evidence.length === 0 && calls.length === 0);
      const judgmentCorrect = expected
        ? picked?.pin.version_id === expected.pin.version_id && sameDuration(judgment, expected.fact)
        : judgment?.pick === 0 && judgment.operator === 'none' && judgment.value === 0 && judgment.unit === 'none';
      const retrieved = expected ? evidence.some(({ pin }) => pin.version_id === expected.pin.version_id) : null;
      const served = status === 'answer' ? picked.pin : null;
      const correct = denied ? status === 'deny'
        : expected ? judgmentCorrect && status === 'answer' : status === 'abstain';
      if (served) {
        assert(eligible.has(served.version_id) && !denied);
        assert.notEqual(served.version_id, stale?.pin.version_id);
        assert.equal(picked.procedure, releaseProcedure);
      }
      return {
        id: item.id, phase: denied ? 'denied' : item.phase ?? 'stable', language, mode, arm,
        question, query, alias, translation_fallback: translationFallback, expected: expected?.pin ?? null,
        stale: stale?.pin ?? null, evidence: evidence.map(({ pin }) => pin), retrieved, judgment,
        judgment_correct: denied || (expected && !retrieved) ? null : judgmentCorrect,
        release_procedure: releaseProcedure, release_block: releaseBlock, rendered, rendering_source: renderingSource,
        rendering: status === 'answer' ? 'match'
          : renderedFact ? 'meaning_changed' : renderingSource ? 'unscorable' : null,
        status, served, correct, calls, lookups, elapsed_ms: performance.now() - started,
      };
    }

    const scenarios = [...cases.map((item) => ({ item, denied: false })), { item: cases[2], denied: true }];
    for (const [index, { item, denied }] of scenarios.entries()) {
      const { stale, current } = subjects.get(item.id);
      const probe = stale ?? (denied ? current : null);
      if (probe) {
        const [chunk] = await sql`SELECT 1 FROM dataset.record_search_chunks
          WHERE record_version_id=${probe.pin.version_id} LIMIT 1`;
        assert(chunk, 'Lifecycle observations require an existing index chunk');
      }
      for (const [locale, language] of languages.entries()) {
        for (const [position, mode] of modes.entries()) {
          for (const [i] of arms.entries()) {
            const arm = arms[(i + index + locale + position) % arms.length];
            rows.push({ ...await observe(item, language, mode, arm, denied), indexed_control: !!probe });
          }
        }
      }
      console.log(`Completed ${item.id}${denied ? ' (permission denial)' : ''}`);
    }
  });
  assert.equal(await ollama.identify(), digest);
  const manifest = { model, digest, options, caps, budget, day, release_policy: 'verified_procedure_template',
    corpus_sha256: createHash('sha256').update(JSON.stringify(cases)).digest('hex') };
  await Bun.write(output, [manifest, ...rows].map((row) => JSON.stringify(row)).join('\n') + '\n');
}, 600_000);
