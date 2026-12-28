import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { exactDurationBenchmark } from '../src/routes/exact-duration.js';
import { sameDuration } from '../src/services/duration-evidence.js';
import { discoverDurationProcedure } from '../src/services/duration-procedure.js';
import { budget, caps, options } from './support/g2-duration-budget.js';
import { languages, readRenderedDuration } from './support/g2-language-cases.js';
import * as real from './support/g2-real-duration-cases.js';
import * as open from './support/g2-open-duration-cases.js';
import * as bounds from './support/g2-bounds-duration-cases.js';
import { ollamaClient } from './support/g2-ollama.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const useBounds = process.env.RUN_G2_BOUNDS_DURATION === '1';
const discovery = useBounds || process.env.RUN_G2_OPEN_DURATION === '1';
const run = discovery || process.env.RUN_G2_REAL_DURATION === '1' ? test : test.skip;
const { documents, holds, additionalQuestions = [] } = useBounds ? bounds : discovery ? open : real;
const cases = [...documents, ...additionalQuestions, ...holds];
const day = '2026-12-26';
const arms = ['direct', 'english', 'common_id'];
const modes = ['fixed', 'search'];
const format = (properties) => ({
  type: 'object', additionalProperties: false, properties, required: Object.keys(properties),
});
const textFormat = format({ text: { type: 'string' } });
const judgmentFormat = format({
  pick: { type: 'integer' }, operator: { enum: ['minimum', 'maximum', 'exact', 'none'] },
  value: { type: 'integer' }, unit: { enum: ['minute', 'second', 'none'] },
});
const forms = {
  en: 'Duration is [at least | at most | exactly] [number] [seconds | minutes].',
  ja: '時間は[number][秒 | 分][以上 | 以下 | ちょうど]です。',
  'zh-CN': '时长[至少 | 至多 | 恰好][number][秒 | 分钟]。',
};
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);

run('G2 compares trilingual duration answers and verifies release after changes', async () => {
  const { G2_REAL_DURATION_OUTPUT: output, SARA_EVAL_OLLAMA_URL: endpoint } = process.env;
  assert(output && endpoint && !(await Bun.file(output).exists()), 'Use a new output path and a local Ollama');
  const model = process.env.SARA_EVAL_MODEL || 'lfm3-omni:latest';
  const ollama = ollamaClient(endpoint, model);
  const modelDigest = await ollama.identify();
  await ollama.call('/api/generate', {
    model, prompt: 'Say ready.', stream: false, think: false, keep_alive: '10m',
    options: { ...options, num_predict: 8 },
  });
  const observations = [];
  const releases = [];

  async function compareLocale(language, locale) {
    await withWorkspaceFixture(async ({ request, headers, roleSession }) => {
      const reviewer = await roleSession('reviewer');
      const admin = await roleSession('admin');
      async function call(path, method, status, body, actor, hook) {
        const result = await request('/api/v1' + path, {
          method, headers: { 'Content-Type': 'application/json', ...(actor ?? await admin()) },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        }, hook && { [exactDurationBenchmark]: hook });
        assert.equal(result.response.status, status, `${method} ${path}: ${result.body.error?.code}`);
        if (path === '/search/exact-duration') assert.equal(result.response.headers.get('Cache-Control'), 'no-store');
        return result.body;
      }
      async function publish(item, id, source) {
        const { fact } = item;
        const record = (await call('/records', 'POST', 201, {
          record_type: 'plain_text', source_id: source.id, title: item.title[locale],
          plain_text: item.note[locale], content: fact,
          metadata: { procedure_id: id, effective_from: day, edition_assertion: { key: 'duration', value: JSON.stringify(fact) } },
        })).data;
        const review = (await call(`/records/${record.id}/submit-review`, 'POST', 201, {})).data;
        await call(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200,
          { decision: 'approved' }, await reviewer());
        const version = record.current_version.id;
        const index = (await call(`/search/records/${record.id}/versions/${version}/index`, 'PUT', 200, {})).data;
        assert(index.chunk_count > 0);
        return { id: item.id, procedure: id, fact, title: item.title[locale], note: item.note[locale], pin: {
          id: record.id, version_id: version, source_id: source.id, source_revision: source.revision, source_url: source.url,
        } };
      }
      const newSource = (item) => call('/sources', 'POST', 201, {
        source_type: 'manual', title: item.title[locale], url: item.urls[locale],
      }).then(({ data }) => data);
      const stillIndexed = async (version) => {
        const [chunk] = await sql`SELECT 1 FROM dataset.record_search_chunks WHERE record_version_id=${version} LIMIT 1`;
        assert(chunk, 'Lifecycle control requires the retained search index');
      };
      const byId = new Map();
      const byVersion = new Map();
      let obsolete;
      for (const [index, item] of documents.entries()) {
        const source = await newSource(item);
        let entry = await publish(item, item.procedure ?? item.id, source);
        if (index === 0) {
          obsolete = entry.pin.version_id;
          const revised = (await call(`/sources/${source.id}`, 'PATCH', 200,
            { expected_revision: source.revision, title: item.title[locale] + ' (reviewed)' })).data;
          assert.equal(revised.revision, 2);
          await stillIndexed(obsolete);
          entry = await publish(item, item.procedure ?? item.id, revised);
        }
        entry.source = index === 0 ? { ...source, revision: 2 } : source;
        byId.set(entry.id, entry);
        byVersion.set(entry.pin.version_id, entry);
      }
      const exact = (selector, { version, actor, hook, status = 200 } = {}) =>
        call('/search/exact-duration', 'POST', status, {
          ...selector, as_of: day, language, ...(version && { expected_version_id: version }),
        }, actor, hook);
      const titles = [...byId.values()].map(({ procedure, title, note, fact }) => ({
        procedure_id: procedure, title, passage: note, assertion: JSON.stringify(fact),
      }));
      function eligiblePin({ id, version_id, source_id, source_revision, source_url }) {
        assert.notEqual(version_id, obsolete);
        const entry = byVersion.get(version_id);
        assert(entry, 'Unknown, obsolete or unauthorized evidence');
        assert.deepEqual({ id, version_id, source_id, source_revision, source_url }, entry.pin);
        return entry;
      }

      async function observe(item, mode, arm) {
        const start = performance.now();
        const calls = [];
        const question = item.questions[locale];
        const expected = byId.get(item.target ?? item.id);
        const routing = discovery ? discoverDurationProcedure(question, titles, language) : real.resolveRealProcedure(question, language);
        let lookups = 0;
        let query = question;
        let evidence = [];
        let judgment = null;
        let rendered = null;
        let value = null;
        let citation = null;
        let reason = routing.reason;
        async function generate(stage, prompt, schema) {
          const result = await ollama.call('/api/generate', {
            model, prompt, format: schema, stream: false, think: false, keep_alive: '10m',
            options: { ...options, num_predict: caps[stage] },
          });
          const { prompt_eval_count: input, eval_count: output, response: raw } = result;
          assert(input > 0 && output > 0 && output <= caps[stage] && input + output <= options.num_ctx);
          calls.push({ stage, input, output, raw });
          try { return JSON.parse(raw); } catch { return null; }
        }

        if (mode === 'fixed') {
          // This packet is shared by the three arms, including the competing
          // browser platforms in the ambiguous case.
          const other = [...byId.values()].filter((row) => row.id !== expected?.id);
          const order = expected ? [expected, ...other] : other;
          evidence = order.slice(0, budget.top_k);
          if (item.distractors) evidence = item.distractors.map((id) => byId.get(id));
          else if (item.id === 'unspecified-firefox-platform') {
            evidence = [...byId.values()].filter(({ id }) => id.startsWith('firefox-'));
          }
          evidence.reverse();
        }

        if (arm === 'common_id') {
          const fixedPin = mode === 'fixed' ? evidence.find(({ procedure, fact }) =>
            procedure === routing.id && (!routing.operator || fact.operator === routing.operator))?.pin : null;
          if ((routing.id || discovery) && (mode === 'search' || fixedPin || !routing.id)) {
            let initial;
            const result = await exact(discovery ? { question } : { procedure_id: routing.id }, {
              version: fixedPin?.version_id,
              hook: (snapshot) => { initial = snapshot; },
            });
            lookups++;
            if (mode === 'search') evidence = initial.rows.map(eligiblePin);
            reason = result.data.reason;
            if (result.data.decision === 'answer') {
              const [pin] = result.data.citations;
              const selected = eligiblePin(pin);
              assert.equal(result.meta.procedure_id, routing.id);
              assert.equal(initial.basis, routing.basis);
              assert.equal(selected.procedure, routing.id);
              assert.deepEqual(result.data.value, selected.fact);
              value = result.data.value;
              citation = pin;
              rendered = result.data.text;
              assert.deepEqual(readRenderedDuration(rendered, language), value);
            } else {
              assert.deepEqual(result.data, { decision: 'abstain', reason, value: null, text: null, citations: [] });
              if (discovery) assert.equal(result.meta.procedure_id, null);
            }
          } else if (routing.id) reason = 'missing_evidence';
        } else {
          if (arm === 'english' && language !== 'en') {
            const translated = await generate('translation',
              'Translate this question into concise English. Keep product, platform and conditions. JSON text only.\n' + question,
              textFormat);
            if (typeof translated?.text === 'string' && /[a-z]/iu.test(translated.text)) query = translated.text;
          }
          if (mode === 'search') {
            const q = query.trim().replace(/\s+/gu, ' ').split(' ').slice(0, 12).join(' ').slice(0, 200);
            const params = new URLSearchParams({ q, as_of: day, mode: 'confirmed', limit: String(budget.top_k) });
            const response = await call('/search/hybrid?' + params, 'GET', 200);
            lookups++;
            evidence = response.data.map(eligiblePin);
          }
          const notes = evidence.map(({ title, note }, i) => `${i + 1}: ${title} — ${note}`).join('\n');
          judgment = await generate('judgment', [
            'Choose the document for the exact product, platform and operation requested. Copy the stated duration.',
            'Use minimum for at least, maximum for at most, exact for a default or fixed duration.',
            'pick is the note number. If none or ambiguous, use pick 0, none, 0, none.',
            'Question: ' + query, 'Notes: ' + (notes || '(no evidence)'),
          ].join('\n'), judgmentFormat);
          const selected = Number.isInteger(judgment?.pick) ? evidence[judgment.pick - 1] : null;
          if (selected && !reason && selected.procedure !== routing.id) reason = 'procedure_mismatch';
          if (selected && !reason && routing.operator && selected.fact.operator !== routing.operator) reason = 'assertion_mismatch';
          if (selected && !reason && sameDuration(judgment, selected.fact)) {
            const result = await generate('rendering', [
              `Write one sentence in ${language} following ${forms[language]}`,
              'Preserve the number and unit. Map minimum, maximum, exact to the first, second, third alternatives.',
              JSON.stringify(selected.fact),
            ].join('\n'), textFormat);
            rendered = typeof result?.text === 'string' ? result.text : null;
            if (rendered && sameDuration(readRenderedDuration(rendered, language), selected.fact)) {
              value = selected.fact;
              citation = selected.pin;
            } else reason = 'rendering_unverified';
          } else reason ??= 'judgment_unverified';
        }

        assert(evidence.length <= budget.top_k && lookups <= budget.lookups && calls.length <= budget.model_calls);
        assert(sum(calls, 'input') + sum(calls, 'output') <= budget.total_context_tokens);
        assert(sum(calls, 'output') <= budget.output_tokens);
        if (arm === 'common_id') assert.equal(calls.length, 0);
        if (citation) assert.equal(eligiblePin(citation).procedure, routing.id);
        const correct = expected ? citation?.version_id === expected.pin.version_id &&
          sameDuration(value, expected.fact) : citation === null;
        observations.push({
          id: item.id, language, mode, arm, question, query, routing, reason,
          expected: expected ? { pin: expected.pin, fact: expected.fact } : null,
          evidence: evidence.map(({ pin }) => pin), judgment, rendered, value, citation, correct,
          obsolete_index_version: obsolete, elapsed_ms: performance.now() - start, calls, lookups,
        });
      }

      for (const [i, item] of cases.entries()) {
        for (const [j, mode] of modes.entries()) {
          for (let k = 0; k < arms.length; k++) await observe(item, mode, arms[(locale + i + j + k) % arms.length]);
        }
      }
      await stillIndexed(obsolete);

      const contextual = additionalQuestions[0];
      let contextualEntry = contextual && byId.get(contextual.target);
      const phases = discovery ? ['competition', 'scope', 'correction', 'withdrawal'] : ['correction', 'withdrawal', 'scope'];
      for (const phase of phases) {
        const fixture = useBounds ? documents.find(({ id }) => id === bounds.lateCases[phase]) :
          discovery ? documents.find(({ id }) => id === contextual.target) : documents[0];
        if (useBounds) contextualEntry = byId.get(fixture.id);
        const source = discovery ? contextualEntry.source : await newSource(fixture);
        const id = discovery ? contextualEntry.procedure : `real-duration-${phase}`;
        const entry = discovery ? contextualEntry : await publish(fixture, id, source);
        const key = (await call('/auth/api-keys', 'POST', 201, {
          name: `${id}-${phase}`, scopes: ['records:read', 'sources:read'],
        }, headers)).data;
        const actor = { Authorization: `Bearer ${key.key}` };
        const status = phase === 'scope' ? 403 : 200;
        let prepared = false;
        const selector = discovery ? { question: (useBounds ? fixture : contextual).questions[locale] } : { procedure_id: id };
        let corrected;
        let competing;
        const response = await exact(selector, { actor, status, hook: async ({ result, procedureId, basis }) => {
          assert.equal(procedureId, id);
          if (useBounds) assert(basis === 'approved_recurrence' || basis === 'approved_response_wait');
          else if (discovery) assert.equal(basis, 'approved_recurrence');
          assert.equal(result.decision, 'answer');
          assert.deepEqual(result.citations, [entry.pin]);
          assert.deepEqual(result.value, fixture.fact);
          prepared = true;
          if (phase === 'competition') {
            competing = await newSource(fixture);
            await publish(fixture, `${id}-other`, competing);
          } else if (phase === 'correction') corrected = (await call(`/sources/${source.id}`, 'PATCH', 200,
            { expected_revision: source.revision, title: fixture.title[locale] + ' (corrected)' })).data;
          else if (phase === 'withdrawal') await call(`/sources/${source.id}`, 'DELETE', 200);
          else {
            const [updated] = await sql`UPDATE auth.api_keys SET scopes = ARRAY['records:read']::text[]
              WHERE id = ${key.id} RETURNING scopes`;
            assert.deepEqual(updated.scopes, ['records:read']);
          }
        } });
        assert(prepared);
        await stillIndexed(entry.pin.version_id);
        if (phase === 'scope') {
          assert.equal(response.data, null);
          assert.equal(response.error.code, 'ACCESS_CHANGED');
        } else assert.deepEqual(response.data,
          { decision: 'abstain', reason: 'evidence_changed', value: null, text: null, citations: [] });
        if (discovery && status === 200) assert.equal(response.meta.procedure_id, null);
        if (competing) await call(`/sources/${competing.id}`, 'DELETE', 200);
        if (!useBounds && discovery && corrected) contextualEntry = { ...await publish(fixture, id, corrected), source: corrected };
        if (useBounds && (phase === 'correction' || phase === 'withdrawal')) {
          const sibling = documents.find((item) => item.id !== fixture.id && item.procedure === fixture.procedure);
          const siblingAnswer = await exact({ question: sibling.questions[locale] });
          assert.deepEqual(siblingAnswer.data.citations, [byId.get(sibling.id).pin]);
        }
        releases.push({ language, phase, status, prepared, old_index_present: true,
          ...(discovery && { question: selector.question }), result: response.data, error: response.error?.code ?? null });
      }
      console.log(`Completed ${language}: ${cases.length * modes.length * arms.length} comparisons`);
    });
  }

  for (const [locale, language] of languages.entries()) await compareLocale(language, locale);
  assert.equal(await ollama.identify(), modelDigest);
  assert.equal(observations.length, cases.length * languages.length * modes.length * arms.length);
  assert.equal(releases.length, discovery ? 12 : 9);
  const manifest = {
    model, digest: modelDigest, day, options, caps, budget, releases,
    diagnostic: true,
    corpus_source_urls: [...new Set(documents.flatMap(({ urls }) => urls))].sort(),
    ...(discovery && { discovery, routing_policy: useBounds ? 'reviewed_bounds' : 'reviewed_context' }),
    corpus_sha256: createHash('sha256').update(JSON.stringify(discovery ? { documents, holds, additionalQuestions } : { documents, holds })).digest('hex'),
  };
  await Bun.write(output, [manifest, ...observations].map((row) => JSON.stringify(row)).join('\n') + '\n');
}, 600_000);
