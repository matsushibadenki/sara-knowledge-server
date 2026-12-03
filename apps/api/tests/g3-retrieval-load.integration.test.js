import { expect, test } from 'bun:test';
import { cpus, platform, totalmem } from 'node:os';
import { sql } from '../src/db/client.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_G3_LOAD === '1' ? test : test.skip;
const clients = 20;
const requestsPerClient = 10;

benchmark('G3: bound strict retrieval under concurrent reads and a source correction', async () => {
  const scale = Number(process.env.G3_LOAD_SCALE || '10000');
  expect([10000, 100000]).toContain(scale);
  const namespace = `g3-${crypto.randomUUID()}`;

  await withWorkspaceFixture(async ({ request, headers, scope }) => {
    const write = (path, body, method = 'POST') => request('/api/v1' + path, {
      method, headers, body: JSON.stringify(body),
    });
    const makeSource = async (title) => {
      const response = await write('/sources', { source_type: 'manual', title });
      expect(response.response.status).toBe(201);
      return response.body.data.id;
    };
    const stable = await makeSource('Stable manual');
    const corrected = await makeSource('Original manual');
    const [actor] = await sql`SELECT id FROM auth.users WHERE email = ${process.env.ADMIN_EMAIL}`;
    scope.defer(() => sql.begin(async (tx) => {
      await tx`DELETE FROM memory.relations WHERE relation_type=${namespace}`;
      await tx`UPDATE dataset.records SET current_version_id=NULL WHERE external_system=${namespace}`;
      await tx`DELETE FROM dataset.record_versions v USING dataset.records r
        WHERE v.record_id=r.id AND r.external_system=${namespace}`;
      await tx`DELETE FROM dataset.records WHERE external_system=${namespace}`;
    }));

    const seedStarted = performance.now();
    await sql.begin(async (tx) => {
      await tx`INSERT INTO dataset.records (id, record_type, title, status, external_system, external_id)
        SELECT md5(${namespace} || n)::uuid, 'plain_text', 'Load fixture ' || n, 'draft', ${namespace}, n::text
        FROM generate_series(1, ${scale}::int) n`;
      await tx`INSERT INTO dataset.record_versions (id, record_id, version_number, content, is_current)
        SELECT md5(id::text)::uuid, id, 1,
          jsonb_build_object('text', repeat('x', 256 + (external_id::int % 8) * 64)), true
        FROM dataset.records WHERE external_system=${namespace}`;
      await tx`UPDATE dataset.records SET current_version_id=md5(id::text)::uuid WHERE external_system=${namespace}`;
      await tx`INSERT INTO memory.relations
        (relation_uid, source_type, source_id, relation_type, target_type, target_id, verification_state, proposal_source, created_by, evidence_count)
        SELECT ${namespace} || ':' || n, 'record', md5(${namespace} || (CASE WHEN n <= 32 THEN 1 ELSE n END))::uuid,
          ${namespace}, 'record', md5(${namespace} || (n % ${scale}::int + 1))::uuid, 'verified', 'human', ${actor.id}, 1
        FROM generate_series(1, ${scale}::int) n`;
      await tx`INSERT INTO memory.relation_evidence
        (evidence_uid, relation_id, evidence_type, reference_type, reference_id, supports, created_by, reference_snapshot)
        SELECT 'fixture', r.id, 'document', 'source', source.id, true, ${actor.id},
          jsonb_build_object('pin', jsonb_build_object('source_id', source.id, 'source_revision', 1))
        FROM memory.relations r
        CROSS JOIN LATERAL (SELECT CASE WHEN r.relation_uid=${namespace + ':1'}
          THEN ${corrected}::uuid ELSE ${stable}::uuid END AS id) source
        WHERE r.relation_type=${namespace}`;
    });
    await sql`ANALYZE dataset.records, memory.relations, memory.relation_evidence`;
    const seedMs = performance.now() - seedStarted;

    const nodes = await sql`SELECT id FROM dataset.records
      WHERE external_system=${namespace} AND (external_id='1' OR external_id::int BETWEEN 33 AND 131)
      ORDER BY external_id::int`;
    expect(nodes).toHaveLength(100);
    const retrieve = (id, timeoutMs = 1500) => write('/memory/retrieve', {
      start_nodes: [{ type: 'record', id }], direction: 'outgoing', relation_types: [namespace], max_depth: 1, timeout_ms: timeoutMs,
    });
    const before = await retrieve(nodes[0].id, 3000);
    expect(before.response.status).toBe(200);
    expect(before.body.data.evidence.map((e) => e.source_id)).toContain(corrected);

    let acknowledged = false;
    let postCorrectionHotReads = 0;
    let forbidden = 0;
    let empty = 0;
    const latencies = [];
    const statuses = {};
    const phaseStarted = performance.now();
    const workers = Array.from({ length: clients }, async (_, client) => {
      for (let iteration = 0; iteration < requestsPerClient; iteration++) {
        const hot = iteration % 5 === 0;
        const afterCorrection = acknowledged;
        const started = performance.now();
        const response = await retrieve(nodes[hot ? 0 : 1 + (client * requestsPerClient + iteration) % 99].id);
        statuses[response.response.status] = (statuses[response.response.status] ?? 0) + 1;
        if (response.response.ok) {
          latencies.push(performance.now() - started);
          if (!response.body.data.evidence.length) empty++;
          if (afterCorrection && hot) postCorrectionHotReads++;
          if (afterCorrection && response.body.data.evidence.some((e) => e.source_id === corrected)) forbidden++;
        }
      }
    });
    const correctionStarted = performance.now();
    const result = await write(`/sources/${corrected}`, { expected_revision: 1, title: 'Corrected manual' }, 'PATCH');
    acknowledged = result.response.ok;
    const correctionCommitMs = performance.now() - correctionStarted;
    await Promise.all(workers);
    const wallMs = performance.now() - phaseStarted;
    expect(result.response.status).toBe(200);
    const after = await retrieve(nodes[0].id, 3000);
    expect(after.response.status).toBe(200);
    expect(after.body.data.evidence).toHaveLength(31);
    expect(after.body.data.evidence.some((e) => e.source_id === corrected)).toBe(false);
    expect(postCorrectionHotReads).toBeGreaterThan(0);
    expect(forbidden).toBe(0);
    expect(empty).toBe(0);

    const [environment] = await sql`SELECT version() AS postgres, current_setting('shared_buffers') AS shared_buffers,
      current_setting('max_connections') AS max_connections, pg_database_size(current_database())::float8 AS database_bytes`;
    const [storage] = await sql`SELECT
      (SELECT sum(pg_column_size(v))::float8 FROM dataset.record_versions v
        JOIN dataset.records r ON r.id=v.record_id WHERE r.external_system=${namespace}) AS record_version_bytes,
      (SELECT sum(pg_column_size(r))::float8 FROM memory.relations r
        WHERE r.relation_type=${namespace}) AS relation_bytes,
      (SELECT sum(pg_column_size(e))::float8 FROM memory.relation_evidence e
        JOIN memory.relations r ON r.id=e.relation_id WHERE r.relation_type=${namespace}) AS evidence_bytes`;
    const ordered = latencies.toSorted((a, b) => a - b);
    const percentile = (p) => ordered[Math.ceil(p * ordered.length) - 1] ?? null;
    console.log(JSON.stringify({ g3_load: {
      scale, clients, requested: clients * requestsPerClient, statuses, p50_ms: percentile(0.5), p95_ms: percentile(0.95),
      wall_ms: wallMs, seed_ms: seedMs, correction_commit_ms: correctionCommitMs,
      post_correction_hot_reads: postCorrectionHotReads, forbidden, empty,
      api_pool_max: Number(process.env.DATABASE_POOL_MAX || 10),
      fixture_payload_storage: storage,
      fixture: { average_text_bytes: 480, max_text_bytes: 704, hot_read_fraction: 0.2,
        outgoing_degree: { hot: 32, zero: 31, one: scale - 32 }, corrections: 1 },
      environment: { ...environment, platform: platform(), cpu: cpus()[0]?.model, logical_cpus: cpus().length,
        ram_bytes: totalmem(), topology: 'in-process API to isolated Docker PostgreSQL over bridge' },
    } }));
  });
}, 600_000);
