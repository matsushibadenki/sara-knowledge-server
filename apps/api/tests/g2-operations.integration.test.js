import { expect, test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_G2_OPERATIONS === '1' ? test : test.skip;
const count = 1000;

function percentiles(values) {
  const sorted = values.toSorted((a, b) => a - b);
  return { p50: sorted[Math.ceil(sorted.length * 0.5) - 1], p95: sorted[Math.ceil(sorted.length * 0.95) - 1] };
}

benchmark('G2: measure 1,000 queries and full source correction cycles in isolation', async () => {
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const title = 'Examining the pg_restore archive contents';
    const url = 'https://www.postgresql.org/docs/17/app-pgrestore.html';
    const body = 'Use --list to inspect a pg_restore archive table of contents before restoration.';
    let apiOperations = 0;
    async function call(path, method, status, payload, auth = headers) {
      apiOperations += 1;
      const result = await request('/api/v1' + path, {
        method, headers: auth, ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
      expect(result.response.status, `${method} ${path}: ${result.body.error?.message ?? ''}`).toBe(status);
      return result.body.data;
    }
    const source = await call('/sources', 'POST', 201, { source_type: 'manual', title, url });
    let record = await call('/records', 'POST', 201, {
      record_type: 'plain_text', title, source_id: source.id, plain_text: body, content: { text: body },
      metadata: { effective_from: '2024-10-01' },
    });

    async function approveAndIndex() {
      const review = await call(`/records/${record.id}/submit-review`, 'POST', 201, {});
      await call(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
      await call(`/search/records/${record.id}/versions/${record.current_version.id}/index`, 'PUT', 200, {});
    }

    const searchPath = '/search/hybrid?' + new URLSearchParams({
      q: title, mode: 'confirmed', as_of: '2024-12-01', limit: '10',
    });
    async function find() {
      const results = await call(searchPath, 'GET', 200);
      return results.filter((item) => item.id === record.id);
    }

    async function storage() {
      const [row] = await sql`SELECT
        (SELECT sum(pg_column_size(r)) FROM dataset.source_revisions r WHERE r.source_id=${source.id})::int AS source_history,
        (SELECT sum(pg_column_size(v)) FROM dataset.record_versions v WHERE v.record_id=${record.id})::int AS record_versions,
        (SELECT sum(pg_column_size(c)) FROM dataset.record_search_chunks c
          JOIN dataset.record_versions v ON v.id=c.record_version_id WHERE v.record_id=${record.id})::int AS search_chunks`;
      return row;
    }

    await approveAndIndex();
    expect(await find()).toMatchObject([{ source_revision: 1 }]);
    const beforeStorage = await storage();
    apiOperations = 0;
    const queryStarted = performance.now();
    const queryCpu = process.cpuUsage();
    const queryMs = [];
    for (let i = 0; i < count; i++) {
      const started = performance.now();
      expect(await find()).toMatchObject([{ source_revision: 1 }]);
      queryMs.push(performance.now() - started);
    }
    const queries = { count, calls: apiOperations, wall_ms: performance.now() - queryStarted,
      client_cpu_us: process.cpuUsage(queryCpu), ...percentiles(queryMs) };

    apiOperations = 0;
    const correctionStarted = performance.now();
    const correctionCpu = process.cpuUsage();
    const correctionMs = [];
    const exclusionMs = [];
    for (let i = 1; i <= count; i++) {
      const started = performance.now();
      const changed = await call(`/sources/${source.id}`, 'PATCH', 200, {
        expected_revision: i, title: `${title} (test revision ${i + 1})`,
      });
      expect(await find()).toEqual([]);
      exclusionMs.push(performance.now() - started);
      record = await call(`/records/${record.id}`, 'PATCH', 200, {
        expected_version: record.current_version.version_number, source_id: source.id,
      });
      await approveAndIndex();
      expect(await find()).toMatchObject([{ source_revision: changed.revision }]);
      correctionMs.push(performance.now() - started);
    }
    const corrections = { count, calls: apiOperations, wall_ms: performance.now() - correctionStarted,
      client_cpu_us: process.cpuUsage(correctionCpu), ...percentiles(correctionMs), exclusion_ms: percentiles(exclusionMs) };
    console.log(JSON.stringify({ g2_operations: { queries, corrections, before_storage_bytes: beforeStorage,
      after_storage_bytes: await storage(), forbidden_results: 0 } }));
  });
}, 900_000);
