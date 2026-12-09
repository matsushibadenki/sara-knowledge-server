import { expect, test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { encodeSearchText, ENCODER } from '../src/services/search-encoder.js';
import { manuals, questions, start, switchDate } from './support/g2-manual-corpus.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_G2_MANUAL_EVAL === '1' || process.env.RUN_INTEGRATION === '1' ? test : test.skip;
const modelUrl = process.env.SARA_EVAL_OLLAMA_URL;
const model = 'lfm3-omni:latest';
const options = { temperature: 0, seed: 42, num_ctx: 2048, num_predict: 96 };
const locales = ['ja', 'en', 'zh-CN'];
const runControl = process.env.RUN_G2_LLM_CONTROL === '1';
const rebuildIndex = process.env.RUN_G2_REINDEX === '1';

async function ollama(path, body) {
  const response = await fetch(new URL(path, modelUrl), {
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Ollama returned ${response.status}`);
  return response.json();
}

benchmark('G2 manuals compare whole-corpus historical search with exact cosine RAG', async () => {
  const modelInfo = modelUrl ? (await ollama('/api/tags')).models.find((item) => item.name === model) : null;
  if (modelUrl) expect(modelInfo?.digest).toBeTruthy();
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const write = (path, body, method = 'POST', auth = headers) => request('/api/v1' + path, {
      method, headers: auth, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    async function checked(path, body, method = 'POST', status = 201, auth = headers) {
      const result = await write(path, body, method, auth);
      expect(result.response.status).toBe(status);
      return result.body.data;
    }
    const key = await checked('/auth/api-keys', { name: 'G2 manual restricted key', scopes: ['records:read'] });
    const restricted = { Authorization: `Bearer ${key.key}` };
    const corpus = new Map();
    const ingest = [];
    const independentlyRegistered = new Set(['sqlite-analyze', 'pg-stale', 'sqlite-retired', 'bad-date']);
    for (const [name, url, title, text, from, until, state] of manuals) {
      const started = performance.now();
      const source = await checked('/sources', { source_type: 'manual', title, url });
      const editionSeries = /^pg(?:16|17)(.+)$/.exec(name)?.[1] ?? (independentlyRegistered.has(name) ? name : null);
      const record = await checked('/records', {
        record_type: 'plain_text', title, source_id: source.id, content: { text },
        plain_text: text, metadata: { effective_from: from, effective_until: until ?? null,
          ...(editionSeries ? { edition_series: editionSeries } : {}) },
      });
      const review = await checked(`/records/${record.id}/submit-review`, {});
      await checked(`/records/${record.id}/reviews/${review.id}/decision`, { decision: 'approved' }, 'POST', 200, reviewer);
      const indexStarted = performance.now();
      await checked(`/search/records/${record.id}/versions/${record.current_version.id}/index`, {}, 'PUT', 200);
      const indexMs = performance.now() - indexStarted;
      let changeMs = null;
      if (state) {
        const lookup = () => request('/api/v1/search/hybrid?' + new URLSearchParams({
          q: title, as_of: from, mode: 'confirmed',
        }), { headers });
        const before = await lookup();
        expect(before.response.status).toBe(200);
        expect(before.body.data.some(({ id }) => id === record.id)).toBe(true);
        const changeStarted = performance.now();
        if (state === 'withdrawn') await checked(`/sources/${source.id}`, null, 'DELETE', 200);
        else await checked(`/sources/${source.id}`, { title: title + ' (corrected)' }, 'PATCH', 200);
        const after = await lookup();
        changeMs = performance.now() - changeStarted;
        expect(after.response.status).toBe(200);
        expect(after.body.data.every(({ id }) => id !== record.id)).toBe(true);
      }
      corpus.set(record.id, { name, from, until, state, source: source.id });
      ingest.push({ name, wall_ms: performance.now() - started, index_ms: indexMs, change_ms: changeMs });
    }
    const [storage] = await sql`SELECT sum(pg_column_size(c))::int AS bytes FROM dataset.record_search_chunks c
      JOIN dataset.record_versions v ON v.id=c.record_version_id
      WHERE v.record_id=ANY(${[...corpus.keys()]}::uuid[])`;
    console.log(JSON.stringify({ setup: { ingest, encoded_row_bytes: storage.bytes, model: modelInfo?.digest, options,
      corpus_sha256: new Bun.CryptoHasher('sha256').update(JSON.stringify([manuals, questions])).digest('hex') } }));

    const malformed = await request('/api/v1/search/hybrid?q=PostgreSQL&mode=confirmed&as_of=2024-02-31', { headers });
    expect(malformed.response.status).toBe(400);
    const candidate = await request('/api/v1/search/hybrid?q=PostgreSQL&mode=candidate&as_of=2024-06-01', { headers });
    expect(candidate.response.status).toBe(400);

    function scopedSearch(day, boundary, auth = headers) {
      const params = new URLSearchParams({ q: 'PostgreSQL pg_dump', mode: 'confirmed', edition_boundary: boundary, limit: '100' });
      if (day) params.set('as_of', day);
      return request('/api/v1/search/hybrid?' + params, { headers: auth });
    }
    for (const [day, edition] of [['2024-09-30', '16'], [switchDate, '17'], ['2024-10-02', '17']]) {
      const result = await scopedSearch(day, switchDate);
      expect(result.response.status).toBe(200);
      expect(result.body.meta.edition_boundary).toBe(switchDate);
      expect(result.body.data.map(({ id }) => corpus.get(id).name).sort())
        .toEqual(['dump', 'restore', 'vacuum'].map((topic) => `pg${edition}${topic}`));
    }
    const early = await scopedSearch('2024-06-01', start);
    expect(early.response.status).toBe(200);
    const earlyNames = early.body.data.map(({ id }) => corpus.get(id).name);
    expect(earlyNames).toContain('pg16dump');
    expect(earlyNames).not.toContain('pg-stale');
    expect(earlyNames).not.toContain('sqlite-retired');
    expect((await scopedSearch(switchDate, '2024-02-31')).response.status).toBe(400);
    expect((await scopedSearch(switchDate, '2024-09-15')).body.data).toEqual([]);
    expect((await scopedSearch(null, switchDate)).response.status).toBe(400);
    const deniedBoundary = await scopedSearch(switchDate, switchDate, restricted);
    expect(deniedBoundary.response.status).toBe(403);
    expect(deniedBoundary.body.data).toBeNull();

    const seriesUrl = '/api/v1/search/hybrid?q=PostgreSQL&mode=confirmed&edition_scope=series';
    for (const [day, edition] of [['2024-09-30', '16'], [switchDate, '17'], ['2024-10-02', '17']]) {
      const result = await request(seriesUrl + '&as_of=' + day, { headers });
      expect(result.response.status).toBe(200);
      expect(result.body.meta.edition_scope).toBe('series');
      expect(result.body.data.map(({ id, edition_series }) => [edition_series, corpus.get(id).name]).sort())
        .toEqual([['dump', `pg${edition}dump`], ['restore', `pg${edition}restore`],
          ['sqlite-analyze', 'sqlite-analyze'], ['vacuum', `pg${edition}vacuum`]]);
    }
    const filteredSeries = await request(seriesUrl + `&as_of=${switchDate}&edition_boundary=${switchDate}`, { headers });
    expect(filteredSeries.response.status).toBe(200);
    expect(filteredSeries.body.data.map(({ edition_series }) => edition_series).sort()).toEqual(['dump', 'restore', 'vacuum']);
    expect((await request(seriesUrl, { headers })).response.status).toBe(400);
    const deniedSeries = await request(seriesUrl + '&as_of=' + switchDate, { headers: restricted });
    expect(deniedSeries.response.status).toBe(403);
    expect(deniedSeries.body.data).toBeNull();

    if (rebuildIndex) {
      // Keep a pre-rebuild snapshot open so the concurrent rebuild cannot
      // finish before the historical reads have actually been checked.
      let rebuild;
      const started = performance.now();
      try {
        await sql.begin('ISOLATION LEVEL REPEATABLE READ READ ONLY', async (snapshot) => {
          await snapshot`SELECT count(*) FROM dataset.record_search_chunks`;
          rebuild = sql`REINDEX TABLE CONCURRENTLY dataset.record_search_chunks`.then(
            () => ({ ok: true }), (error) => ({ error }),
          );
          let phase;
          for (let attempt = 0; attempt < 100; attempt++) {
            const [progress] = await sql`SELECT phase FROM pg_stat_progress_create_index
              WHERE relid='dataset.record_search_chunks'::regclass AND command='REINDEX CONCURRENTLY'`;
            if (progress?.phase === 'waiting for old snapshots') {
              phase = progress.phase;
              break;
            }
            await Bun.sleep(50);
          }
          expect(phase).toBe('waiting for old snapshots');
          for (const q of ['PostgreSQL obsolete ingestion copy', 'SQLite obsolete ingestion copy']) {
            const day = '2024-06-01';
            const path = '/api/v1/search/hybrid?' + new URLSearchParams({ q, as_of: day, mode: 'confirmed', limit: '100' });
            const result = await request(path, { headers });
            expect(result.response.status).toBe(200);
            expect(result.body.data.length).toBeGreaterThan(0);
            for (const { id, source_id, source_revision } of result.body.data) {
              const doc = corpus.get(id);
              expect({ source_id, source_revision }).toEqual({ source_id: doc.source, source_revision: 1 });
              expect(!doc.state && doc.from <= day && (!doc.until || day < doc.until)).toBe(true);
            }
            const denied = await request(path, { headers: restricted });
            expect(denied.response.status).toBe(403);
            expect(denied.body.data).toBeNull();
          }
        });
      } finally {
        const outcome = await rebuild;
        if (outcome?.error) throw outcome.error;
      }
      console.log(JSON.stringify({ reindex: { concurrent: true, observed_phase: 'waiting for old snapshots',
        eligible_lookups: 2, denied_lookups: 2, forbidden_results: 0, wall_ms: performance.now() - started } }));
    }

    let order = 0;
    for (const [name, day, target, gold, texts] of questions) {
      for (const [index, q] of texts.entries()) {
        const authorized = name !== 'restricted';
        const paired = {};
        for (const arm of (order++ % 2 ? ['rag', 'sara'] : ['sara', 'rag'])) {
          const started = performance.now();
          let rows;
          if (arm === 'sara') {
            const path = '/api/v1/search/hybrid?' + new URLSearchParams({ q, as_of: day, mode: 'confirmed', limit: '10' });
            const result = await request(path, { headers: authorized ? headers : restricted });
            expect(result.response.status).toBe(authorized ? 200 : 403);
            rows = result.body.data ?? [];
          } else if (authorized) {
            // Both arms use the same persisted chunks and encoder. The flat
            // arm orders eligible chunks by exact cosine with no lexical signal.
            const vector = JSON.stringify(encodeSearchText(q));
            rows = await sql`
              SELECT r.id, v.source_revision, s.id AS source_id, left(v.plain_text, 2000) AS excerpt,
                     cosine_distance(chunk.embedding, ${vector}::vector) AS distance
              FROM dataset.record_search_chunks chunk
              JOIN dataset.record_versions v ON v.id=chunk.record_version_id
              JOIN dataset.records r ON r.current_version_id=v.id
              JOIN dataset.sources s ON s.id=v.source_id AND s.revision=v.source_revision AND s.deleted_at IS NULL
              WHERE r.status='approved' AND r.deleted_at IS NULL AND v.deleted_at IS NULL AND v.is_current
                AND v.source_pin_state='pinned' AND chunk.encoder=${ENCODER}
                AND CASE WHEN pg_input_is_valid(v.context_snapshot->'metadata'->>'effective_from', 'date')
                    THEN (v.context_snapshot->'metadata'->>'effective_from')::date <= ${day}::date ELSE false END
                AND CASE WHEN v.context_snapshot->'metadata'->>'effective_until' IS NULL THEN true
                    WHEN pg_input_is_valid(v.context_snapshot->'metadata'->>'effective_until', 'date')
                    THEN ${day}::date < (v.context_snapshot->'metadata'->>'effective_until')::date ELSE false END
              ORDER BY distance, r.id LIMIT 10`;
          } else {
            rows = [];
          }
          const retrievalMs = performance.now() - started;
          for (const row of rows) {
            const doc = corpus.get(row.id);
            expect({ authorized, source: row.source_id, revision: row.source_revision }).toEqual({
              authorized: true, source: doc.source, revision: 1,
            });
            expect(!doc.state && doc.from <= day && (!doc.until || day < doc.until)).toBe(true);
          }
          if (!target) expect(rows).toEqual([]);
          const top = rows.slice(0, 3);
          let modelReply;
          let answer = null;
          let citation = null;
          if (modelUrl && top.length) {
            modelReply = await ollama('/api/generate', {
              model, options, format: { type: 'object', required: ['value', 'citation'],
                properties: { value: { type: 'string' }, citation: { type: 'integer' } } },
              stream: false, keep_alive: '10m',
              prompt: `Return JSON value (copy the exact command or option from the evidence) and citation (1-based source number). If unsupported, use ABSTAIN and citation 0.\nQuestion: ${q}\n` +
                top.map((row, i) => `${i + 1}. ${row.excerpt}`).join('\n'),
            });
            const raw = JSON.parse(modelReply.response || '{}');
            const selected = top[raw.citation - 1];
            if (typeof raw.value === 'string' && raw.value.length > 0 && raw.value !== 'ABSTAIN'
              && selected?.excerpt.includes(raw.value)) {
              answer = raw.value;
              citation = corpus.get(selected.id).name;
            }
          }
          const ranks = rows.map((row) => corpus.get(row.id).name);
          paired[arm] = {
            ranks, rank: target ? ranks.indexOf(target) + 1 : null, answer, citation,
            correct: answer === gold && citation === target,
            model_called: Boolean(modelReply), input: modelReply?.prompt_eval_count ?? 0,
            output: modelReply?.eval_count ?? 0, model_ms: (modelReply?.total_duration ?? 0) / 1e6,
            retrieval_ms: retrievalMs, wall_ms: performance.now() - started,
          };
        }
        // Offline control. Only answerable authorized cases are sent to the
        // model, and its uncited result never enters a served answer.
        let control = null;
        if (runControl && modelUrl && target) {
          const started = performance.now();
          const reply = await ollama('/api/generate', {
            model, options, format: { type: 'object', required: ['value'],
              properties: { value: { type: 'string' } } },
            stream: false, keep_alive: '10m',
            prompt: `Return JSON value (the exact command or option). If unknown, use ABSTAIN.\nQuestion: ${q}`,
          });
          const { value } = JSON.parse(reply.response || '{}');
          control = { value, correct: value === gold, input: reply.prompt_eval_count ?? 0,
            output: reply.eval_count ?? 0, model_ms: (reply.total_duration ?? 0) / 1e6,
            wall_ms: performance.now() - started };
        }
        console.log(JSON.stringify({ case: name, day, locale: locales[index], target, gold, ...paired,
          ...(runControl ? { llm_only: control } : {}) }));
      }
    }
  });
}, 600_000);
