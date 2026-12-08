import { expect, test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { runAnswerFlow } from '../src/services/answer-flow.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const integration = process.env.RUN_INTEGRATION === '1' ? test : test.skip;

integration('procedure-scoped search holds through withdrawal and resumes with an eligible successor', async () => {
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const procedureId = 'copy-preserve-metadata-' + crypto.randomUUID();
    const relatedId = procedureId + '-related';
    const text = 'Copy file preserving metadata archiver999.';
    async function write(path, method, data, auth = headers) {
      const result = await request('/api/v1' + path, {
        method, headers: auth, ...(data === undefined ? {} : { body: JSON.stringify(data) }),
      });
      expect(result.response.ok).toBe(true);
      return result.body.data;
    }
    async function register(label, procedure, from) {
      const source = await write('/sources', 'POST', {
        source_type: 'manual', title: label, url: `https://example.test/procedures/${label}`,
      });
      const record = await write('/records', 'POST', {
        title: label, record_type: 'plain_text', source_id: source.id, content: { text }, plain_text: text,
        metadata: { procedure_id: procedure, effective_from: from },
      });
      const review = await write(`/records/${record.id}/submit-review`, 'POST', {});
      await write(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', { decision: 'approved' }, reviewer);
      await write(`/search/records/${record.id}/versions/${record.current_version.id}/index`, 'PUT', {});
      return { id: record.id, source: source.id, version: record.current_version.id };
    }
    function search(params = {}, auth = headers) {
      const query = new URLSearchParams({
        q: 'copy file preserving metadata', mode: 'confirmed', as_of: '2025-06-01', procedure_id: procedureId, ...params,
      });
      return request('/api/v1/search/hybrid?' + query, { headers: auth });
    }

    const original = await register('original', procedureId, '2025-01-01');
    const related = await register('related', relatedId, '2025-01-01');
    const openSearch = await request('/api/v1/search/hybrid?q=copy+file+preserving+metadata&mode=confirmed&as_of=2025-06-01', { headers });
    expect(openSearch.response.status).toBe(200);
    expect(openSearch.body.data.map(({ id }) => id)).toContain(related.id);
    expect((await search()).body.data.map(({ id }) => id)).toEqual([original.id]);

    await write(`/sources/${original.source}`, 'DELETE');
    for (const q of ['copy file preserving metadata', 'archivr999', 'archive procedures']) {
      const empty = await search({ q });
      expect(empty.response.status).toBe(200);
      expect(empty.body.data).toEqual([]);
      expect(empty.body.meta.procedure_id).toBe(procedureId);
      const flow = await runAnswerFlow({
        guard: empty.body.meta.answer_guard, evidence: empty.body.data,
        generate: () => { throw new Error('Unexpected model call'); },
      });
      expect(flow).toMatchObject({ generated: false, result: { reason: 'insufficient_evidence', citations: [] } });
    }

    const successor = await register('successor', procedureId, '2025-06-02');
    expect((await search()).body.data).toEqual([]);
    expect((await search({ as_of: '2025-06-02' })).body.data.map(({ id, procedure_id }) => [id, procedure_id]))
      .toEqual([[successor.id, procedureId]]);
    await write(`/sources/${successor.source}`, 'PATCH', { expected_revision: 1, title: 'Corrected' });
    expect((await search({ as_of: '2025-06-02' })).body.data).toEqual([]);
    const oldChunks = await sql`SELECT DISTINCT record_version_id FROM dataset.record_search_chunks
      WHERE record_version_id IN (${original.version}, ${successor.version})`;
    expect(oldChunks).toHaveLength(2);

    const restricted = await write('/auth/api-keys', 'POST', { name: 'Read records', scopes: ['records:read'] });
    const denied = await search({ procedure_id: relatedId }, { Authorization: `Bearer ${restricted.key}` });
    expect(denied.response.status).toBe(403);
    expect(denied.body.data).toBeNull();
    expect((await search({ mode: 'candidate' })).response.status).toBe(400);
    const withoutDay = await request(`/api/v1/search/hybrid?q=copy&mode=confirmed&procedure_id=${procedureId}`, { headers });
    expect(withoutDay.response.status).toBe(400);
  });
});

integration('procedure preflight recovers an unranked counterexample from the same procedure', async () => {
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const procedureId = 'csv-import-' + crypto.randomUUID();
    async function write(path, method, data, auth = headers) {
      const result = await request('/api/v1' + path, {
        method, headers: auth, ...(data === undefined ? {} : { body: JSON.stringify(data) }),
      });
      expect(result.response.ok).toBe(true);
      return result.body.data;
    }
    async function add(label, text, value, from, id = procedureId) {
      const source = await write('/sources', 'POST', {
        source_type: 'manual', title: label, url: `https://example.test/csv/${label}`,
      });
      const record = await write('/records', 'POST', {
        title: label, record_type: 'plain_text', source_id: source.id, content: { text }, plain_text: text,
        metadata: { procedure_id: id, effective_from: from,
          edition_assertion: { key: 'prescribed-api', value } },
      });
      const review = await write(`/records/${record.id}/submit-review`, 'POST', {});
      await write(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', { decision: 'approved' }, reviewer);
      return { id: record.id, source: source.id, version: record.current_version.id, url: source.url };
    }
    const supports = await add('csv-reader', 'CSV row mapping keyed by column names.', 'csv.DictReader', '2025-01-01');
    const opposes = await add('csv-writer', 'Write dictionaries in a specified field order.', 'csv.DictWriter', '2025-02-01');
    const revoked = await add('csv-revoked', 'Use a streaming parser.', 'external-parser', '2025-03-01');
    const superseded = await add('csv-superseded', 'Use a separate file reader.', 'alternate-reader', '2025-03-01');
    await add('csv-other', 'Use a header detector.', 'csv.Sniffer', '2025-02-01', procedureId + '-other');
    for (const item of [supports, revoked, superseded]) {
      await write(`/search/records/${item.id}/versions/${item.version}/index`, 'PUT', {});
    }
    await write(`/sources/${revoked.source}`, 'DELETE');
    await write(`/sources/${superseded.source}`, 'PATCH', { expected_revision: 1, title: 'Corrected' });

    const query = new URLSearchParams({ q: 'CSV row mapping', mode: 'confirmed', as_of: '2025-06-01', procedure_id: procedureId });
    const ranked = await request('/api/v1/search/hybrid?' + query, { headers });
    expect(ranked.response.status).toBe(200);
    expect(ranked.body.data.map(({ id, procedure_id }) => [id, procedure_id])).toEqual([[supports.id, procedureId]]);

    const scope = new URLSearchParams({ procedure_id: procedureId, as_of: '2025-06-01', limit: '10' });
    const lookup = '/api/v1/search/editions?' + scope;
    const full = await request(lookup, { headers });
    expect(full.response.status).toBe(200);
    expect(full.body.data.map(({ id, source_id, source_revision, source_url, version_id }) =>
      [id, source_id, source_revision, source_url, version_id])).toEqual(
      [opposes, supports].map((record) => [record.id, record.source, 1, record.url, record.version]));
    expect(full.body.meta).toMatchObject({ procedure_id: procedureId, truncated: false });
    const flow = await runAnswerFlow({
      guard: full.body.meta.answer_guard, evidence: full.body.data,
      generate: () => { throw new Error('Unexpected model call'); },
    });
    expect(flow).toMatchObject({
      generated: false, result: { reason: 'conflicting_evidence', citations: [opposes.id, supports.id] },
    });

    scope.set('limit', '1');
    const partial = await request('/api/v1/search/editions?' + scope, { headers });
    expect(partial.body.meta).toMatchObject({ truncated: true, answer_guard: { decision: 'abstain', reason: 'incomplete_evidence' } });
    expect((await request(lookup + '&edition_series=other', { headers })).response.status).toBe(400);
    const restricted = await write('/auth/api-keys', 'POST', { name: 'Read records', scopes: ['records:read'] });
    const denied = await request(lookup, { headers: { Authorization: `Bearer ${restricted.key}` } });
    expect(denied.response.status).toBe(403);
    expect(denied.body.data).toBeNull();
    const chunks = await sql`SELECT DISTINCT record_version_id FROM dataset.record_search_chunks
      WHERE record_version_id IN (${revoked.version}, ${superseded.version})`;
    expect(chunks).toHaveLength(2);
  });
});
