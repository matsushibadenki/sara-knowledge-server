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
