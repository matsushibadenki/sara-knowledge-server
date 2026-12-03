import { expect, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import { db } from '../src/db/client.js';
import { memoryRelationEvidence } from '../src/db/schema/index.js';
import { ENCODER, encodeSearchText } from '../src/services/search-encoder.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const integrationTest = process.env.RUN_INTEGRATION === '1' ? test : test.skip;

integrationTest('multilingual literal search separates candidates and excludes stale confirmed knowledge', async () => {
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const suffix = crypto.randomUUID();
    const write = (path, method, body) => request('/api/v1' + path, { method, headers, body: JSON.stringify(body) });
    const find = (q, mode, extra = {}) => request('/api/v1/search?' + new URLSearchParams({ q, mode, ...extra }), { headers });
    const source = (await write('/sources', 'POST', { source_type: 'manual', title: suffix })).body.data;
    const title = `再起動手順 Ｒｅｃｏｖｅｒｙ 恢复指南 ${suffix}`;
    const record = (await write('/records', 'POST', { record_type: 'plain_text', source_id: source.id, title, content: { text: title } })).body.data;
    const second = (await write('/records', 'POST', { record_type: 'plain_text', title, content: { text: title } })).body.data;
    const indexPath = `/search/records/${record.id}/versions/${record.current_version.id}/index`;
    const indexed = await write(indexPath, 'PUT', {});
    expect(indexed.response.status).toBe(200);
    expect(indexed.body.data.chunk_count).toBe(1);
    expect((await write(indexPath, 'PUT', {})).body.data).toEqual(indexed.body.data);
    const hybrid = (mode) => request('/api/v1/search/hybrid?' + new URLSearchParams({ q: suffix, mode }), { headers });
    const candidates = await hybrid('candidate');
    expect(candidates.response.status).toBe(200);
    expect(candidates.body.data[0]).toMatchObject({ id: record.id, lexical_match: true });
    expect(candidates.body.data[0].similarity).toBeGreaterThan(0);
    for (const term of ['再起動', 'RECOVERY', '恢复指南']) {
      const result = await find(`${term} ${suffix}`, 'candidate', { kind: 'record' });
      expect(result.response.status).toBe(200);
      expect(result.body.data.map((row) => row.id)).toContain(record.id);
    }
    expect((await find(`% ${suffix}`, 'candidate')).body.data).toEqual([]);
    const first = await find(suffix, 'candidate', { kind: 'record', limit: '1' });
    const cursor = first.body.meta.next_cursor;
    expect(cursor).toBeTruthy();
    const next = await find(suffix, 'candidate', { kind: 'record', limit: '1', cursor });
    expect(new Set([first.body.data[0].id, next.body.data[0].id])).toEqual(new Set([record.id, second.id]));
    expect((await find(suffix, 'confirmed', { cursor })).response.status).toBe(400);

    const relation = (await write('/memory/relations', 'POST', {
      relation_uid: suffix, source_type: 'record', source_id: record.id, target_type: 'record', target_id: second.id,
      relation_type: 'references', proposal_source: 'human', verification_state: 'candidate', context: { text: title },
    })).body.data;
    const evidencePath = `/memory/relations/${relation.id}/evidence`;
    const addEvidence = (revision, predecessor) => write(evidencePath, 'POST', {
      expected_revision: revision, evidence_uid: crypto.randomUUID(), reference_type: 'source',
      reference_id: source.id, evidence_type: 'document', supports: true, supersedes_evidence_id: predecessor,
    });
    const verify = (revision) => write(`/memory/verification/relation/${relation.id}`, 'POST', {
      expected_revision: revision, expected_state: 'candidate', state: 'verified',
    });
    const original = (await addEvidence(relation.revision)).body.data;
    expect((await find(suffix, 'confirmed')).body.data).toEqual([]);
    expect((await verify(original.relation.revision)).response.status).toBe(200);
    const confirmed = () => find(`恢复指南 recovery ${suffix}`, 'confirmed', { kind: 'relation' });
    expect((await confirmed()).body.data.map((row) => row.id)).toEqual([relation.id]);

    const retrieve = (options = {}) => write('/memory/retrieve', 'POST', {
      start_nodes: [{ type: 'record', id: record.id }], direction: 'outgoing', ...options,
    });
    const initialContext = await retrieve({ max_depth: 1 });
    expect(initialContext.response.status).toBe(200);
    expect(initialContext.body.data.evidence).toMatchObject([{ id: original.evidence.id, source_revision: 1 }]);
    expect(initialContext.body.meta.stop_reasons).toContain('max_depth');
    const bounded = await retrieve({ max_nodes: 1 });
    expect(bounded.body.meta.stop_reasons).toContain('max_nodes');
    expect(bounded.body.data.relations).toEqual([]);
    await db.transaction(async (tx) => {
      await tx.execute(sql`LOCK TABLE memory.relations IN ACCESS EXCLUSIVE MODE`);
      const timedOut = await retrieve({ timeout_ms: 100 });
      expect(timedOut.response.status).toBe(503);
      expect(timedOut.body.meta.stop_reasons).toEqual(['timeout']);
      expect(timedOut.body.data).toBeNull();
    });

    const [incomplete] = await db.insert(memoryRelationEvidence).values({
      relationId: relation.id, evidenceUid: crypto.randomUUID(), evidenceType: 'document',
      referenceType: 'source', referenceId: source.id, supports: true,
      referenceSnapshot: { pin: { source_id: source.id } }, createdBy: original.evidence.created_by,
    }).returning();
    try {
      expect((await confirmed()).body.data).toEqual([]);
    } finally {
      await db.delete(memoryRelationEvidence).where(eq(memoryRelationEvidence.id, incomplete.id));
    }

    const review = (await write(`/records/${record.id}/submit-review`, 'POST', {})).body.data;
    expect((await request(`/api/v1/records/${record.id}/reviews/${review.id}/decision`, {
      method: 'POST', headers: reviewer, body: JSON.stringify({ decision: 'approved' }),
    })).response.status).toBe(200);
    expect((await hybrid('confirmed')).body.data.map((row) => row.id)).toEqual([record.id]);
    const confirmedRecords = () => find(`再起動 ${suffix}`, 'confirmed', { kind: 'record' });
    expect((await confirmedRecords()).body.data.map((row) => row.id)).toEqual([record.id]);
    expect((await find(suffix, 'candidate', { kind: 'record' })).body.data.map((row) => row.id)).toEqual([second.id]);

    expect((await write(`/sources/${source.id}`, 'PATCH', { expected_revision: 1, title: 'Corrected' })).response.status).toBe(200);
    expect((await confirmed()).body.data).toEqual([]);
    expect((await confirmedRecords()).body.data).toEqual([]);
    expect((await hybrid('confirmed')).body.data).toEqual([]);
    expect((await retrieve()).body.data.evidence).toEqual([]);
    const current = (await request(`/api/v1/memory/relations/${relation.id}`, { headers })).body.data;
    let replacementResponse = await addEvidence(current.revision, original.evidence.id);
    if (replacementResponse.body.error?.code === 'REVISION_CONFLICT') {
      // The Worker can demote the relation while it revalidates the corrected source.
      const { current_revision } = replacementResponse.body.error.details[0];
      replacementResponse = await addEvidence(current_revision, original.evidence.id);
    }
    expect(replacementResponse.body.error).toBeNull();
    expect(replacementResponse.response.status).toBe(201);
    const replacement = replacementResponse.body.data;
    expect((await verify(replacement.relation.revision)).response.status).toBe(200);
    expect((await confirmed()).body.data.map((row) => row.id)).toEqual([relation.id]);

    expect((await retrieve()).body.data.evidence).toMatchObject([{ id: replacement.evidence.id, source_revision: 2 }]);
    expect((await write(`/sources/${source.id}`, 'DELETE')).response.status).toBe(200);
    expect((await confirmed()).body.data).toEqual([]);
    expect((await retrieve()).body.data.evidence).toEqual([]);
    expect((await request('/api/v1/search?q=test&mode=confirmed')).response.status).toBe(401);
  });
}, 30_000);

integrationTest('hybrid ranking fills literal results first and then scores each Record once', async () => {
  await withWorkspaceFixture(async ({ request, headers }) => {
    const q = `fallback-${crypto.randomUUID()}`;
    async function createRecord(text) {
      const reply = await request('/api/v1/records', {
        method: 'POST', headers, body: JSON.stringify({ record_type: 'plain_text', content: { text } }),
      });
      expect(reply.response.status).toBe(201);
      return reply.body.data;
    }
    const literal = await createRecord(q);
    const candidate = await createRecord('Unrelated literal text');
    const chunk = JSON.stringify(encodeSearchText(q));
    await db.execute(sql`
      INSERT INTO dataset.record_search_chunks (record_version_id, encoder, ordinal, content, embedding)
      VALUES (${candidate.current_version.id}, ${ENCODER}, 0, 'first', ${chunk}::vector),
             (${candidate.current_version.id}, ${ENCODER}, 1, 'second', ${chunk}::vector)`);
    const search = async (limit) => {
      const reply = await request('/api/v1/search/hybrid?' + new URLSearchParams({
        q, mode: 'candidate', limit: String(limit),
      }), { headers });
      expect(reply.response.status).toBe(200);
      return reply.body.data;
    };
    expect((await search(1)).map(({ id }) => id)).toEqual([literal.id]);
    const both = await search(2);
    expect(both.map(({ id, lexical_match }) => [id, lexical_match]))
      .toEqual([[literal.id, true], [candidate.id, false]]);
    expect(both[1].similarity).toBeCloseTo(1);
  });
}, 30_000);
