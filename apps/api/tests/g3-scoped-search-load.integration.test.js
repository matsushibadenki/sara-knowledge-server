import { expect, test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { encodeSearchText, ENCODER } from '../src/services/search-encoder.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_G3_SCOPED_SEARCH_LOAD === '1' ? test : test.skip;
const clients = 20;
const queriesPerClient = 5;
const day = '2026-06-01';
const examples = [
  { text: 'Restore the last backup before restarting the service.', query: 'recovery checklist' },
  { text: '復元した設定を確認してからサービスを再起動します。', query: '復旧 確認手順' },
  { text: '先从备份恢复服务设置，再检查运行状态。', query: '恢复 实施细则' },
];

benchmark('G3 procedure and edition scope search under 20 concurrent clients', async () => {
  const scale = Number(process.env.G3_LOAD_SCALE || '100000');
  expect([10000, 100000]).toContain(scale);
  const groups = scale / 5;
  const namespace = 'g3-scoped-' + crypto.randomUUID();
  const procedure = (group) => `${namespace}-procedure-${group}`;
  const series = (group) => `${namespace}-series-${group}`;

  await withWorkspaceFixture(async ({ request, headers, scope }) => {
    const source = await request('/api/v1/sources', {
      method: 'POST', headers, body: JSON.stringify({ source_type: 'manual', title: namespace }),
    });
    expect(source.response.status).toBe(201);
    const sourceId = source.body.data.id;
    scope.defer(() => sql.begin(async (tx) => {
      await tx`UPDATE dataset.records SET current_version_id=NULL WHERE external_system=${namespace}`;
      await tx`DELETE FROM dataset.record_versions v USING dataset.records r
        WHERE v.record_id=r.id AND r.external_system=${namespace}`;
      await tx`DELETE FROM dataset.records WHERE external_system=${namespace}`;
    }));
    const fixtureRows = examples.map(({ text }, locale) => ({ locale, text, embedding: JSON.stringify(encodeSearchText(text)) }));
    await sql.begin(async (tx) => {
      await tx`CREATE TEMP TABLE scoped_search_templates (locale int, body text, embedding vector(256)) ON COMMIT DROP`;
      for (const row of fixtureRows) {
        await tx`INSERT INTO scoped_search_templates VALUES (${row.locale}, ${row.text}, ${row.embedding}::vector)`;
      }
      await tx`INSERT INTO dataset.records (id, record_type, title, status, source_id, external_system, external_id)
        SELECT md5(${namespace} || n)::uuid, 'plain_text', t.body, 'approved', ${sourceId}, ${namespace}, n::text
        FROM generate_series(0, ${scale - 1}::int) n JOIN scoped_search_templates t ON t.locale=(n%${groups}::int)%3`;
      await tx`INSERT INTO dataset.record_versions (id, record_id, version_number, content, plain_text, is_current,
          source_id, source_revision, source_pin_state, context_snapshot)
        SELECT md5(r.id::text)::uuid, r.id, 1, jsonb_build_object('text', t.body), t.body, true,
          ${sourceId}, 1, 'pinned', jsonb_build_object('title', t.body, 'metadata', jsonb_build_object(
            'procedure_id', ${procedure('')} || (r.external_id::int%${groups}::int),
            'edition_series', ${series('')} || (r.external_id::int%${groups}::int),
            'effective_from', '2025-01-01',
            'effective_until', CASE WHEN r.external_id::int >= ${4 * groups}::int THEN '2026-01-01' END))
        FROM dataset.records r JOIN scoped_search_templates t ON t.locale=(r.external_id::int%${groups}::int)%3
        WHERE r.external_system=${namespace}`;
      await tx`UPDATE dataset.records SET current_version_id=md5(id::text)::uuid WHERE external_system=${namespace}`;
      await tx`INSERT INTO dataset.record_search_chunks (record_version_id, encoder, ordinal, content, embedding)
        SELECT r.current_version_id, ${ENCODER}, 0, t.body, t.embedding
        FROM dataset.records r JOIN scoped_search_templates t ON t.locale=(r.external_id::int%${groups}::int)%3
        WHERE r.external_system=${namespace}`;
    });
    await sql`ANALYZE dataset.records, dataset.record_versions, dataset.record_search_chunks`;

    const modes = ['procedure', 'series', 'vector'];
    function search(mode, group) {
      const filters = { as_of: day, limit: '5' };
      if (mode === 'series') filters.edition_series = series(group);
      else filters.procedure_id = procedure(group);
      if (mode === 'vector') Object.assign(filters, { mode: 'confirmed', q: examples[group % 3].query });
      return request('/api/v1/search/' + (mode === 'vector' ? 'hybrid?' : 'editions?') + new URLSearchParams(filters), { headers });
    }
    const metrics = {};
    let procedureVersions;
    for (const mode of modes) {
      const results = await Promise.all(Array.from({ length: clients }, async (_, client) => {
        const samples = [];
        for (let n = 0; n < queriesPerClient; n++) {
          const group = (client * queriesPerClient + n) * 17 % groups;
          const started = performance.now();
          const { response, body } = await search(mode, group);
          const elapsedMs = performance.now() - started;
          const field = mode === 'series' ? 'edition_series' : 'procedure_id';
          const expected = mode === 'series' ? series(group) : procedure(group);
          const valid = response.ok && body.data.length === 4 && body.data.every((row) =>
            row[field] === expected && row.source_id === sourceId && row.source_revision === 1
            && (mode === 'vector' ? !row.lexical_match && !row.typo_match && Number.isFinite(row.similarity)
              : row.effective_until === null));
          samples.push({ status: response.status, elapsedMs, valid,
            versions: body.data?.map(({ version_id }) => version_id).sort() });
        }
        return samples;
      }));
      const samples = results.flat();
      const times = samples.filter(({ status }) => status === 200).map(({ elapsedMs }) => elapsedMs).sort((a, b) => a - b);
      metrics[mode] = {
        requests: samples.length, successes: times.length, complete_hits: samples.filter(({ valid }) => valid).length,
        p50_ms: times[Math.ceil(times.length * 0.50) - 1] ?? null,
        p95_ms: times[Math.ceil(times.length * 0.95) - 1] ?? null,
      };
      console.log(JSON.stringify({ scoped_search_phase: { scale, mode, ...metrics[mode] } }));
      expect(metrics[mode].complete_hits).toBe(samples.length);
      const versions = samples.map((sample) => sample.versions);
      if (mode === 'procedure') procedureVersions = versions;
      else expect(versions).toEqual(procedureVersions);
    }

    const corrected = await request(`/api/v1/sources/${sourceId}`, {
      method: 'PATCH', headers, body: JSON.stringify({ expected_revision: 1, title: `Corrected ${namespace}` }),
    });
    expect(corrected.response.status).toBe(200);
    const start = performance.now();
    for (const mode of modes) {
      const reply = await search(mode, 0);
      expect(reply.response.status).toBe(200);
      expect(reply.body.data).toEqual([]);
    }
    const correctionCheckMs = performance.now() - start;
    const [oldChunks] = await sql`SELECT count(*)::int AS count FROM dataset.record_search_chunks c
      JOIN dataset.record_versions v ON v.id=c.record_version_id WHERE v.source_id=${sourceId}`;
    expect(oldChunks.count).toBe(scale);
    const [environment] = await sql`SELECT version() AS postgres,
      current_setting('shared_buffers') AS shared_buffers,
      current_setting('max_connections') AS max_connections`;
    console.log(JSON.stringify({ g3_scoped_search: {
      scale, clients, groups, queries_per_client: queriesPerClient, metrics,
      correction: { old_chunks_before_reindex: oldChunks.count, forbidden_versions: 0, exclusion_check_ms: correctionCheckMs },
      environment,
    } }));
  });
}, 600_000);
