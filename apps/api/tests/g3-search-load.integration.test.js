import { expect, test } from 'bun:test';
import { cpus, totalmem } from 'node:os';
import { sql } from '../src/db/client.js';
import { chunkSearchText, ENCODER } from '../src/services/search-encoder.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_G3_SEARCH_LOAD === '1' ? test : test.skip;
const clients = 20;
const callsPerClient = 5;
const terms = Array.from({ length: 100 }, (_, i) => `procedure${i.toString().padStart(3, '0')}`);
const title = (term) => `Field manual ${term}`;
const content = (term) => `Check the ${term} inspection schedule before resetting the equipment. ${'x'.repeat(350)}`;

function summary(samples) {
  const sorted = samples.toSorted((a, b) => a - b);
  return {
    p50_ms: sorted[Math.ceil(sorted.length * 0.50) - 1] ?? null,
    p95_ms: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? null,
  };
}

benchmark('G3 search scale, job wait and correction visibility before indexing', async () => {
  const scale = Number(process.env.G3_LOAD_SCALE || '10000');
  expect([10000, 100000]).toContain(scale);
  const namespace = `g3-search-${crypto.randomUUID()}`;

  await withWorkspaceFixture(async ({ request, headers, roleHeaders, scope }) => {
    const reviewer = await roleHeaders('reviewer');
    const api = (path, method = 'GET', body, auth = headers) => request('/api/v1' + path, {
      method, headers: auth, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    async function checked(path, method, status, body, auth) {
      const reply = await api(path, method, body, auth);
      expect(reply.response.status, `${method} ${path}`).toBe(status);
      return reply.body.data;
    }
    scope.defer(() => sql.begin(async (tx) => {
      await tx`UPDATE dataset.records SET current_version_id=NULL WHERE external_system=${namespace}`;
      await tx`DELETE FROM dataset.record_versions v USING dataset.records r
        WHERE v.record_id=r.id AND r.external_system=${namespace}`;
      await tx`DELETE FROM dataset.records WHERE external_system=${namespace}`;
    }));

    const seedStarted = performance.now();
    await sql.begin(async (tx) => {
      await tx`CREATE TEMP TABLE g3_search_templates (number int, title text, body text, chunk text, embedding vector(256)) ON COMMIT DROP`;
      for (const [number, term] of terms.entries()) {
        const body = content(term);
        const [chunk] = chunkSearchText([title(term), body, JSON.stringify({ text: body })].join(' '));
        await tx`INSERT INTO g3_search_templates VALUES
          (${number}, ${title(term)}, ${body}, ${chunk.content}, ${JSON.stringify(chunk.embedding)}::vector)`;
      }
      await tx`INSERT INTO dataset.records (id, record_type, title, status, external_system, external_id)
        SELECT md5(${namespace} || n)::uuid, 'plain_text', t.title, 'approved', ${namespace}, n::text
        FROM generate_series(1, ${scale}::int) n JOIN g3_search_templates t ON t.number=n%100`;
      await tx`INSERT INTO dataset.record_versions (id, record_id, version_number, content, plain_text, is_current)
        SELECT md5(r.id::text)::uuid, r.id, 1, jsonb_build_object('text', t.body), t.body, true
        FROM dataset.records r JOIN g3_search_templates t ON t.number=r.external_id::int%100
        WHERE r.external_system=${namespace}`;
      await tx`UPDATE dataset.records SET current_version_id=md5(id::text)::uuid WHERE external_system=${namespace}`;
      await tx`INSERT INTO dataset.record_search_chunks (record_version_id, encoder, ordinal, content, embedding)
        SELECT r.current_version_id, ${ENCODER}, 0, t.chunk, t.embedding
        FROM dataset.records r JOIN g3_search_templates t ON t.number=r.external_id::int%100
        WHERE r.external_system=${namespace}`;
    });
    await sql`ANALYZE dataset.records, dataset.record_versions, dataset.record_search_chunks`;
    const seedMs = performance.now() - seedStarted;
    const search = (mode, q, limit = '10') => api(`/search${mode === 'lexical' ? '' : '/hybrid'}?` +
      new URLSearchParams({ q, kind: 'record', mode: 'confirmed', limit }));
    const load = {};
    for (const mode of ['lexical', 'hybrid', 'hybrid-vector']) {
      const statuses = {};
      const samples = [];
      let wrong = 0;
      let targetHits = 0;
      const iterations = mode === 'hybrid-vector' ? 1 : callsPerClient;
      const batchStarted = performance.now();
      await Promise.all(Array.from({ length: clients }, async (_, client) => {
        for (let i = 0; i < iterations; i++) {
          const q = terms[client * callsPerClient + i];
          const started = performance.now();
          const reply = await search(mode, mode === 'hybrid-vector' ? q.replace('procedure', 'procedur') : q);
          const elapsed = performance.now() - started;
          statuses[reply.response.status] = (statuses[reply.response.status] ?? 0) + 1;
          if (reply.response.ok) {
            samples.push(elapsed);
            if (reply.body.data.some((row) => row.label === title(q))) targetHits++;
            if (mode === 'hybrid-vector') {
              if (reply.body.data.some((row) => row.lexical_match)) wrong++;
            } else if (reply.body.data.length !== 10 || reply.body.data.some((row) => row.label !== title(q))) wrong++;
          }
        }
      }));
      expect(wrong).toBe(0);
      load[mode] = { requested: clients * iterations, statuses, wrong, target_hits: targetHits, wall_ms: performance.now() - batchStarted, ...summary(samples) };
      console.log(JSON.stringify({ search_load_phase: { mode, ...load[mode] } }));
    }

    const source = await checked('/sources', 'POST', 201, { source_type: 'manual', title: 'Correction source' });
    const term = 'correction-canary';
    const recordBody = { title: term, plain_text: term, content: { text: term }, source_id: source.id };
    let record = await checked('/records', 'POST', 201, { ...recordBody, record_type: 'plain_text' });
    const indexPath = () => `/search/records/${record.id}/versions/${record.current_version.id}/index`;
    async function approve(target) {
      const review = await checked(`/records/${target.id}/submit-review`, 'POST', 201, {});
      await checked(`/records/${target.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
    }
    // Keep one eligible literal witness so exclusion verification is independent
    // from the separate vector-only saturation test.
    const witness = await checked('/records', 'POST', 201, {
      record_type: 'plain_text', title: `Control ${term}`, content: { text: term },
    });
    await approve(witness);
    await approve(record);
    await checked(indexPath(), 'PUT', 200, {});
    const controls = ['lexical', 'hybrid'];
    const oldId = record.current_version.id;
    async function checkVersions(expected) {
      await Promise.all(controls.map(async (mode) => {
        const reply = await search(mode, term, mode === 'hybrid' ? '1' : '10');
        expect(reply.response.status, mode).toBe(200);
        expect(reply.body.data.filter((row) => row.id === record.id).map((row) => row.version_id)).toEqual(expected);
      }));
    }
    await checkVersions([oldId]);
    const corrected = performance.now();
    await checked(`/sources/${source.id}`, 'PATCH', 200, { expected_revision: 1, title: 'Corrected source' });
    await checkVersions([]);
    const excludedMs = performance.now() - corrected;
    const [oldChunk] = await sql`SELECT count(*)::int AS count FROM dataset.record_search_chunks WHERE record_version_id=${oldId}`;
    expect(oldChunk.count).toBeGreaterThan(0);
    record = await checked(`/records/${record.id}`, 'PATCH', 200, {
      ...recordBody, expected_version: record.current_version.version_number,
    });
    await approve(record);
    const [beforeIndex] = await sql`SELECT count(*)::int AS count FROM dataset.record_search_chunks WHERE record_version_id=${record.current_version.id}`;
    expect(beforeIndex.count).toBe(0);
    const unindexed = await search('lexical', term);
    expect(unindexed.response.status).toBe(200);
    expect(unindexed.body.data.filter((row) => row.id === record.id).map((row) => row.version_id))
      .toEqual([record.current_version.id]);
    const indexStarted = performance.now();
    await checked(indexPath(), 'PUT', 200, {});
    await checkVersions([record.current_version.id]);
    const hybrid = await search('hybrid', term, '1');
    expect(hybrid.body.data.find((row) => row.id === record.id)?.similarity).toBeGreaterThan(0);
    const indexMs = performance.now() - indexStarted;
    const caughtUpMs = performance.now() - corrected;

    const jobPollStarted = performance.now();
    let job;
    do {
      [job] = await sql`SELECT checked_at, extract(epoch FROM (checked_at - queued_at))*1000 AS start_ms
        FROM memory.evidence_revalidation_jobs WHERE source_id=${source.id} AND source_revision=2`;
      if (job?.checked_at) break;
      await Bun.sleep(100);
    } while (performance.now() - jobPollStarted < 20_000);
    expect(job?.checked_at).toBeTruthy();

    const [environment] = await sql`SELECT version() AS postgres, current_setting('shared_buffers') AS shared_buffers,
      current_setting('max_connections') AS max_connections, pg_database_size(current_database())::float8 AS database_bytes`;
    console.log(JSON.stringify({ g3_search: {
      scale, clients, calls_per_path: clients * callsPerClient, seed_ms: seedMs,
      load, correction: { old_excluded_ms: excludedMs, index_and_check_ms: indexMs,
        new_vector_visible_ms: caughtUpMs, old_chunk_count_during_exclusion: oldChunk.count,
        revalidation_statement_start_ms: Number(job.start_ms), forbidden_versions: 0 },
      fixture: { terms: terms.length, text_bytes: content(terms[0]).length, hot_query_fraction: 0,
        encoder: ENCODER, source_corrections: 1 },
      environment: { ...environment, logical_cpus: cpus().length, ram_bytes: totalmem(),
        topology: 'in-process API to isolated Docker PostgreSQL over bridge' },
    } }));
  });
}, 600_000);
