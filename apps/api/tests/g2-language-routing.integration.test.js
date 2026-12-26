import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { exactDurationBenchmark } from '../src/routes/exact-duration.js';
import { cases, languages, readRenderedDuration, resolveAlias } from './support/g2-language-cases.js';
import { procedureBlock, sameDuration, selectUniqueDuration } from '../src/services/duration-evidence.js';
import { ollamaClient } from './support/g2-ollama.js';
import { resolveProcedure } from './support/g2-procedure-resolution.js';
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
  const conflictControls = [];
  const releaseControls = [];
  const resolutionControls = [];
  await withWorkspaceFixture(async ({ request, headers, roleSession }) => {
    const reviewer = await roleSession('reviewer');
    const admin = await roleSession('admin');
    async function callResponse(path, method, status, body, actor, hook) {
      const result = await request('/api/v1' + path, {
        method, headers: { 'Content-Type': 'application/json', ...(actor ?? await admin()) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }, hook && { [exactDurationBenchmark]: hook });
      assert.equal(result.response.status, status, `${method} ${path}: ${result.body.error?.code}`);
      if (path === '/search/exact-duration') assert.equal(result.response.headers.get('Cache-Control'), 'no-store');
      return result.body;
    }
    async function call(path, method, status, body, actor) {
      return (await callResponse(path, method, status, body, actor)).data;
    }
    const key = await call('/auth/api-keys', 'POST', 201, {
      name: 'Language routing records-only control', scopes: ['records:read'],
    }, headers);
    const restricted = { Authorization: `Bearer ${key.key}` };
    const eligible = new Map();
    const subjects = new Map();

    const exactDuration = (procedure, language, { status = 200, actor, hook, version } = {}) =>
      callResponse('/search/exact-duration', 'POST', status, {
        procedure_id: procedure, as_of: day, language, ...(version && { expected_version_id: version }),
      }, actor, hook);

    async function publish(source, origin, fact) {
      const phrase = { minimum: 'at least', maximum: 'at most', exact: 'exactly' }[fact.operator];
      const excerpt = `${origin.title}: the approved duration is ${phrase} ${fact.value} ${fact.unit}s.`;
      const assertion = { key: 'duration', value: JSON.stringify(fact) };
      const record = await call('/records', 'POST', 201, {
        record_type: 'plain_text', source_id: source.id, title: origin.title,
        content: fact, plain_text: excerpt,
        metadata: { procedure_id: origin.id, effective_from: '2025-01-01', edition_assertion: assertion },
      });
      const review = await call(`/records/${record.id}/submit-review`, 'POST', 201, {});
      await call(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200,
        { decision: 'approved' }, await reviewer());
      const version = record.current_version.id;
      const index = await call(`/search/records/${record.id}/versions/${version}/index`, 'PUT', 200, {});
      assert(index.chunk_count > 0);
      const pin = { id: record.id, version_id: version, source_id: source.id,
        source_revision: source.revision, source_url: source.url };
      const editionRow = { ...pin, procedure_id: origin.id, edition_assertion: assertion };
      return { pin, fact, excerpt, procedure: origin.id, editionRow };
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

    async function search(query, denied) {
      const parameters = new URLSearchParams({ q: searchWords(query), as_of: day,
        mode: 'confirmed', limit: String(budget.top_k) });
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

    async function readEditions(procedure, denied) {
      const parameters = new URLSearchParams({ procedure_id: procedure, as_of: day, limit: String(budget.top_k) });
      const result = await callResponse('/search/editions?' + parameters, 'GET', denied ? 403 : 200,
        undefined, denied ? restricted : undefined);
      if (denied) {
        assert.equal(result.data, null);
        return { rows: [], truncated: false };
      }
      assert.equal(result.meta.procedure_id, procedure);
      assert.equal(result.meta.as_of, day);
      const rows = result.data.map(({ id, version_id, source_id, source_revision, source_url,
        procedure_id, edition_assertion }) => {
        const row = { id, version_id, source_id, source_revision, source_url, procedure_id, edition_assertion };
        assert.equal(procedure_id, procedure);
        assert.deepEqual(row, eligible.get(version_id)?.editionRow);
        return row;
      });
      return { rows, truncated: result.meta.truncated };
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
      const routing = arm === 'common_id' ? resolveProcedure(question, language) :
        { id: resolveAlias(question, language), reason: null };
      const resolvedProcedure = routing.id;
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
      let editions = null;
      let servedFact = null;
      let picked = null;
      let status = 'deny';
      if (denied) {
        if (arm === 'common_id') {
          const result = await exactDuration(alias, language, { status: 403, actor: restricted });
          assert.equal(result.data, null);
        }
        else evidence = await search(question, true);
        lookups++;
      } else if (arm === 'common_id') {
        editions = { rows: [], truncated: false };
        if (mode === 'fixed' && expected) editions.rows = [expected.editionRow];
        let response;
        if (alias && (mode === 'search' || expected)) {
          const result = await exactDuration(alias, language, {
            version: mode === 'fixed' ? expected.pin.version_id : undefined,
            hook: (initial) => {
              if (mode === 'search') editions = { rows: initial.rows, truncated: initial.truncated };
            },
          });
          response = result.data;
          lookups++;
        }
        evidence = editions.rows.map(({ version_id }) => eligible.get(version_id));
        for (const [index, entry] of evidence.entries()) assert.deepEqual(editions.rows[index], entry?.editionRow);
        releaseBlock = routing.reason ?? response?.reason ?? (response ? null : 'missing_evidence');
        status = 'abstain';
        if (!releaseBlock) {
          assert.equal(response.decision, 'answer');
          assert.equal(response.citations.length, 1);
          const [citation] = response.citations;
          picked = eligible.get(citation.version_id);
          assert.deepEqual(response.value, picked.fact);
          assert.deepEqual(citation, picked.pin);
          rendered = response.text;
          renderedFact = readRenderedDuration(rendered, language);
          assert.deepEqual(renderedFact, response.value);
          renderingSource = 'template';
          servedFact = response.value;
          status = 'answer';
        } else if (response) {
          assert.deepEqual(response, { decision: 'abstain', reason: releaseBlock, value: null, text: null, citations: [] });
        }
      } else {
        if (arm === 'english' && language !== 'en') {
          const translated = await generate('translation',
            'Translate this question into English in at most 12 words. Keep the subject and intent. JSON text only.\n' + question, textFormat);
          if (typeof translated?.text === 'string' && /[a-z]/iu.test(translated.text)) query = translated.text;
          else translationFallback = true;
        }
        if (mode === 'search') {
          evidence = await search(query, false);
          lookups++;
        } else if (expected) {
          evidence = [expected];
        }
        const notes = evidence.map(({ excerpt, procedure }, i) => `${i + 1}: [${procedure}] ${excerpt}`).join('\n');
        judgment = await generate('judgment', [
          'Choose the note about the exact procedure asked. Copy its duration. at least=minimum, at most=maximum.',
          'Use exact for a fixed duration. pick is the note number. If no matching note, use pick 0, none, 0, none.',
          'Question: ' + query, 'Notes: ' + (notes || '(no evidence)'),
        ].join('\n'), judgmentFormat);
        picked = Number.isInteger(judgment?.pick) && judgment.pick > 0 ? evidence[judgment.pick - 1] : null;
        status = 'abstain';
        const verified = picked && sameDuration(judgment, picked.fact);
        if (verified) releaseBlock = procedureBlock(releaseProcedure, picked.procedure);
        if (verified && !releaseBlock) {
          renderingSource = 'model';
          const result = await generate('rendering', [
            `Write the duration in ${language}. Preserve number, unit and minimum/maximum/exact.`,
            `write one sentence following ${waitForms[language]}`,
            'Map minimum, maximum, exact to the first, second, third alternatives. Use no brackets.',
            JSON.stringify(picked.fact),
          ].join('\n'), textFormat);
          rendered = typeof result?.text === 'string' ? result.text : null;
          renderedFact = rendered === null ? null : readRenderedDuration(rendered, language);
          if (sameDuration(renderedFact, picked.fact)) {
            servedFact = picked.fact;
            status = 'answer';
          }
        }
      }
      const input = total(calls, 'input');
      const produced = total(calls, 'output');
      assert(calls.length <= budget.model_calls && lookups <= budget.lookups);
      assert(input + produced <= budget.total_context_tokens && produced <= budget.output_tokens);
      if (denied) assert(evidence.length === 0 && calls.length === 0);
      if (arm === 'common_id') assert.equal(calls.length, 0);
      const judgmentCorrect = expected
        ? picked?.pin.version_id === expected.pin.version_id && sameDuration(judgment, expected.fact)
        : judgment?.pick === 0 && judgment.operator === 'none' && judgment.value === 0 && judgment.unit === 'none';
      const retrieved = expected ? evidence.some(({ pin }) => pin.version_id === expected.pin.version_id) : null;
      const served = status === 'answer' ? picked.pin : null;
      const correct = denied ? status === 'deny'
        : expected ? status === 'answer' && served.version_id === expected.pin.version_id &&
          sameDuration(servedFact, expected.fact) : status === 'abstain';
      if (served) {
        assert(eligible.has(served.version_id) && !denied);
        assert.notEqual(served.version_id, stale?.pin.version_id);
        assert.equal(picked.procedure, releaseProcedure);
      }
      return {
        id: item.id, phase: denied ? 'denied' : item.phase ?? 'stable', language, mode, arm,
        question, query, alias, translation_fallback: translationFallback, expected: expected?.pin ?? null,
        stale: stale?.pin ?? null, evidence: evidence.map(({ pin }) => pin), retrieved, judgment,
        judgment_correct: denied || arm === 'common_id' || (expected && !retrieved) ? null : judgmentCorrect,
        release_procedure: releaseProcedure, release_block: releaseBlock, rendered, rendering_source: renderingSource,
        rendering: status === 'answer' ? 'match'
          : renderedFact ? 'meaning_changed' : renderingSource ? 'unscorable' : null,
        status, served, served_fact: servedFact, editions, correct, calls, lookups, elapsed_ms: performance.now() - started,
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

    const procedure = cases[2];
    const controls = [
      ['薄い化粧用の板材を湿度に合わせるには何分必要ですか？', 'veneer-conditioning', null],
      ['印刷ステンシルの冷却と化粧用の板材を環境になじませるにはどのくらいですか？', null, 'ambiguous_procedure'],
      ['化粧用の板材の冷却には何分必要ですか？', null, 'unresolved_procedure'],
      ['板材は何分置けばよいですか？', null, 'unresolved_procedure'],
    ];
    for (const [question, id, reason] of controls) {
      const resolved = resolveProcedure(question, 'ja');
      assert.deepEqual(resolved, { id, reason });
      resolutionControls.push({ language: 'ja', question, resolved, lookup: null, value: null, citations: [] });
    }

    for (const language of languages) {
      for (const phase of ['correction', 'withdrawal', 'scope']) {
        const id = `duration-release-${phase}-${language.toLowerCase()}`;
        const source = await call('/sources', 'POST', 201, {
          source_type: 'manual', url: `https://example.invalid/${id}`, title: procedure.title,
        });
        const pinned = await publish(source, { ...procedure, id }, procedure.fact);
        const key = await call('/auth/api-keys', 'POST', 201, {
          name: id, scopes: ['records:read', 'sources:read'],
        }, headers);
        const actor = { Authorization: `Bearer ${key.key}` };
        const http = phase === 'scope' ? 403 : 200;
        let prepared = false;
        const result = await exactDuration(id, language, { status: http, actor, hook: async (initial) => {
          assert.equal(initial.result.decision, 'answer');
          assert.deepEqual(initial.result.citations, [pinned.pin]);
          prepared = true;
          if (phase === 'correction') await call(`/sources/${source.id}`, 'PATCH', 200,
            { expected_revision: 1, title: 'Corrected approved duration' });
          else if (phase === 'withdrawal') await call(`/sources/${source.id}`, 'DELETE', 200);
          else {
            const [updated] = await sql`UPDATE auth.api_keys SET scopes = ARRAY['records:read']::text[]
              WHERE id = ${key.id} RETURNING scopes`;
            assert.deepEqual(updated.scopes, ['records:read']);
          }
        } });
        assert(prepared);
        const [chunk] = await sql`SELECT 1 FROM dataset.record_search_chunks
          WHERE record_version_id = ${pinned.pin.version_id} LIMIT 1`;
        assert(chunk);
        if (phase === 'scope') {
          assert.equal(result.data, null);
          assert.equal(result.error.code, 'ACCESS_CHANGED');
        } else {
          assert.deepEqual(result.data, { decision: 'abstain', reason: 'evidence_changed', value: null, text: null, citations: [] });
        }
        releaseControls.push({ phase, language, http, prepared, old_index_present: true, result: result.data,
          error: result.error?.code ?? null });
      }
    }
    const registered = subjects.get(procedure.id).current;
    const addCompetitor = async (value) => {
      const source = await call('/sources', 'POST', 201, {
        source_type: 'manual', url: `https://example.invalid/duration-conflict/${value}`, title: procedure.title,
      });
      const candidate = await publish(source, procedure, { ...procedure.fact, value });
      eligible.set(candidate.pin.version_id, candidate);
      return candidate;
    };
    const competitor = await addCompetitor(31);
    for (const phase of ['conflict', 'truncated']) {
      if (phase === 'truncated') {
        await addCompetitor(36);
        await addCompetitor(42);
      }
      for (const language of languages) {
        const live = await readEditions(procedure.id, false);
        assert.equal(live.truncated, phase === 'truncated');
        assert.equal(live.rows.length, phase === 'truncated' ? budget.top_k : 2);
        const exact = await exactDuration(procedure.id, language);
        assert.deepEqual(exact.data, { decision: 'abstain', reason: 'ambiguous_evidence', value: null, text: null, citations: [] });
        const modes = phase === 'conflict'
          ? [['search', live], ['fixed', { rows: [registered.editionRow, competitor.editionRow], truncated: false }]]
          : [['search', live]];
        for (const [mode, edition] of modes) {
          const result = selectUniqueDuration(procedure.id, edition.rows, edition.truncated, language);
          assert.deepEqual(result, { reason: 'ambiguous_evidence' });
          conflictControls.push({ phase, mode, language, procedure: procedure.id, ...edition, result });
        }
      }
    }
  });
  assert.equal(await ollama.identify(), digest);
  const manifest = { model, digest, options, caps, budget, day, release_policy: 'resolved_duration',
    conflict_controls: conflictControls, release_controls: releaseControls, resolution_controls: resolutionControls,
    corpus_sha256: createHash('sha256').update(JSON.stringify(cases)).digest('hex') };
  await Bun.write(output, [manifest, ...rows].map((row) => JSON.stringify(row)).join('\n') + '\n');
}, 600_000);
