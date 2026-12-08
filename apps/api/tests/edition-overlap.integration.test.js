import { expect, test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { runAnswerFlow } from '../src/services/answer-flow.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const integration = process.env.RUN_INTEGRATION === '1' ? test : test.skip;

integration('edition lookup returns current overlapping sources and resolves reviewed assertions', async () => {
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const series = 'edition-overlap-' + crypto.randomUUID();
    async function success(path, method, body, auth = headers) {
      const result = await request('/api/v1' + path, {
        method, headers: auth, ...(body && { body: JSON.stringify(body) }),
      });
      expect(result.response.ok).toBe(true);
      return result.body.data;
    }
    async function publish(label, from, until, value) {
      const source = await success('/sources', 'POST', {
        source_type: 'manual', title: label, url: `https://example.test/runbook/${label}`,
      });
      const text = `Archive intake procedure ${label} uses ${value}.`;
      const record = await success('/records', 'POST', {
        title: label, record_type: 'plain_text', content: { text }, plain_text: text, source_id: source.id,
        metadata: {
          edition_series: series, effective_from: from, effective_until: until,
          edition_assertion: { key: 'intake-input', value },
        },
      });
      const review = await success(`/records/${record.id}/submit-review`, 'POST', {});
      await success(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', { decision: 'approved' }, reviewer);
      await success(`/search/records/${record.id}/versions/${record.current_version.id}/index`, 'PUT', {});
      return { id: record.id, version: record.current_version.id, source: source.id };
    }
    async function read(day, limit = 10, auth = headers) {
      const params = new URLSearchParams({ edition_series: series, as_of: day, limit: String(limit) });
      return request('/api/v1/search/editions?' + params, { headers: auth });
    }
    const a = await publish('first', '2025-01-01', '2025-06-15', 'disk');
    const b = await publish('second', '2025-06-01', null, 'bytes');
    const c = await publish('reprint', '2025-07-01', null, 'bytes');

    const before = await read('2025-05-31');
    expect(before.response.status).toBe(200);
    expect(before.body.data.map(({ id }) => id)).toEqual([a.id]);

    const boundary = await request('/api/v1/search/hybrid?' + new URLSearchParams({
      q: 'Archive intake', mode: 'confirmed', as_of: '2025-06-01', edition_scope: 'series', edition_boundary: '2025-06-01',
    }), { headers });
    expect(boundary.response.status).toBe(200);
    expect(boundary.body.data.filter((row) => row.edition_series === series).map(({ id }) => id)).toEqual([b.id]);

    for (const day of ['2025-06-01', '2025-06-14']) {
      const overlap = await read(day);
      expect(overlap.response.status).toBe(200);
      expect(overlap.body.data.map(({ id, version_id, source_id, source_revision }) =>
        [id, version_id, source_id, source_revision])).toEqual([[b.id, b.version, b.source, 1], [a.id, a.version, a.source, 1]]);
      const resolved = await runAnswerFlow({
        guard: overlap.body.meta.answer_guard, evidence: overlap.body.data,
        generate: () => { throw new Error('Unexpected model call'); },
      });
      expect(resolved).toMatchObject({ generated: false, result: { reason: 'conflicting_evidence', citations: [b.id, a.id] } });
    }

    const truncated = await read('2025-06-01', 1);
    expect(truncated.body.meta).toMatchObject({ truncated: true, answer_guard: { decision: 'abstain', reason: 'incomplete_evidence' } });
    const end = await read('2025-06-15');
    expect(end.body.data.map(({ id }) => id)).toEqual([b.id]);
    expect(end.body.meta.answer_guard.decision).toBe('allow_generation');
    const agreement = await read('2025-07-01');
    expect(agreement.body.data.map(({ id }) => id)).toEqual([c.id, b.id]);
    expect(agreement.body.meta.answer_guard.decision).toBe('allow_generation');

    const key = await success('/auth/api-keys', 'POST', {
      name: 'Edition access control', scopes: ['records:read'],
    });
    const denied = await read('2025-06-01', 10, { Authorization: `Bearer ${key.key}` });
    expect(denied.response.status).toBe(403);
    expect(denied.body.data).toBeNull();
    const badDate = await read('2025-06-31');
    expect(badDate.response.status).toBe(400);

    await success(`/sources/${a.source}`, 'PATCH', { expected_revision: 1, title: 'Corrected before reindex' });
    expect((await read('2025-06-01')).body.data.map(({ id }) => id)).toEqual([b.id]);
    await success(`/sources/${b.source}`, 'DELETE');
    const afterWithdrawal = await read('2025-06-01');
    expect(afterWithdrawal.body.data).toEqual([]);
    expect(afterWithdrawal.body.meta.answer_guard.reason).toBe('insufficient_evidence');
    const stale = await sql`SELECT DISTINCT record_version_id FROM dataset.record_search_chunks
      WHERE record_version_id IN (${a.version}, ${b.version})`;
    expect(stale.length).toBe(2);
  });
});

integration('prose edition lookup compares the requested field after source and date checks', async () => {
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const series = 'edition-prose-' + crypto.randomUUID();
    async function write(path, method, data, auth = headers) {
      const result = await request('/api/v1' + path, { method, headers: auth, body: JSON.stringify(data) });
      expect(result.response.ok).toBe(true);
      return result.body.data;
    }
    async function add(label, text, from, until = null, assertion = undefined) {
      const source = await write('/sources', 'POST', {
        source_type: 'manual', title: label, url: `https://example.test/prose/${label}`,
      });
      const record = await write('/records', 'POST', {
        title: label, record_type: 'plain_text', source_id: source.id, content: { text }, plain_text: text,
        metadata: { edition_series: series, effective_from: from, effective_until: until, edition_assertion: assertion },
      });
      const review = await write(`/records/${record.id}/submit-review`, 'POST', {});
      await write(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', { decision: 'approved' }, reviewer);
      return { id: record.id, source: source.id };
    }
    async function lookup(day, auth = headers) {
      const params = new URLSearchParams({ edition_series: series, as_of: day, assertion_key: 'request-timeout' });
      return request('/api/v1/search/editions?' + params, { headers: auth });
    }
    const a = await add('early', 'Requests time out after 30 seconds.', '2025-05-01', '2025-06-15');
    const b = await add('later', 'リクエストのタイムアウトは45秒とする。', '2025-06-01');
    const c = await add('equivalent', '请求超时时间为０．７５分钟。', '2025-07-01');
    const reviewed = await add('reviewed', 'If in staging, request timeout is 65 seconds.', '2025-07-15', '2025-08-01',
      { key: 'request-timeout', value: '45000 ms' });
    const uncertain = await add('conditional', 'If in staging, request timeout is 65 seconds.', '2025-08-01');

    const conflict = await lookup('2025-06-01');
    expect(conflict.response.status).toBe(200);
    expect(conflict.body.data.map(({ edition_assertion_origin }) => edition_assertion_origin)).toEqual(['prose', 'prose']);
    const flow = await runAnswerFlow({
      guard: conflict.body.meta.answer_guard, evidence: conflict.body.data,
      generate: () => { throw new Error('Unexpected model call'); },
    });
    expect(flow).toMatchObject({ generated: false, result: { reason: 'conflicting_evidence', citations: [b.id, a.id] } });

    const agreement = await lookup('2025-07-15');
    expect(agreement.body.meta.answer_guard.decision).toBe('allow_generation');
    expect(agreement.body.data.map(({ id, edition_assertion, edition_assertion_origin }) =>
      [id, edition_assertion.value, edition_assertion_origin])).toEqual([
      [reviewed.id, '45000 ms', 'reviewed'], [c.id, '45000 ms', 'prose'], [b.id, '45000 ms', 'prose'],
    ]);
    const incomplete = await lookup('2025-08-01');
    expect(incomplete.body.meta.answer_guard.reason).toBe('incomplete_evidence');
    expect(incomplete.body.data.find(({ id }) => id === uncertain.id).edition_assertion).toBeNull();

    await write(`/sources/${a.source}`, 'PATCH', { expected_revision: 1, title: 'Corrected' });
    expect((await lookup('2025-06-01')).body.data.map(({ id }) => id)).toEqual([b.id]);
    const restricted = await write('/auth/api-keys', 'POST', { name: 'Prose access', scopes: ['records:read'] });
    const denied = await lookup('2025-06-01', { Authorization: `Bearer ${restricted.key}` });
    expect(denied.response.status).toBe(403);
    expect(denied.body.data).toBeNull();
  });
});
