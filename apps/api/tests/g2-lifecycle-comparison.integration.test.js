import { expect, test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { encodeSearchText, ENCODER } from '../src/services/search-encoder.js';
import { manuals } from './support/g2-manual-corpus.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_G2_LIFECYCLE === '1' ? test : test.skip;
const question = 'PostgreSQL parallel backup directory format';
const day = '2024-10-01';
const [oldEdition, newEdition] = manuals.slice(0, 2);

benchmark('G2 live lifecycle: confirmed search and exact cosine over shared editions', async () => {
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    let calls = 0;
    async function api(path, method, status, payload, auth = headers) {
      calls += 1;
      const result = await request('/api/v1' + path, {
        method, headers: auth, ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
      expect(result.response.status).toBe(status);
      return result.body.data;
    }
    const key = await api('/auth/api-keys', 'POST', 201, { name: 'G2 lifecycle records only', scopes: ['records:read'] });
    const restricted = { Authorization: `Bearer ${key.key}` };
    const source = await api('/sources', 'POST', 201, { source_type: 'manual', title: oldEdition[2], url: oldEdition[1] });
    const content = ([,, title, text]) => ({ title, plain_text: text, content: { text }, source_id: source.id });
    let record = await api('/records', 'POST', 201, {
      record_type: 'plain_text', ...content(oldEdition), metadata: { effective_from: day },
    });
    async function publish() {
      const review = await api(`/records/${record.id}/submit-review`, 'POST', 201, {});
      await api(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
      await api(`/search/records/${record.id}/versions/${record.current_version.id}/index`, 'PUT', 200, {});
    }
    await publish();
    const path = '/search/hybrid?' + new URLSearchParams({ q: question, mode: 'confirmed', as_of: day, limit: '10' });
    async function lookup(arm, authorized) {
      if (arm === 'sara') return api(path, 'GET', authorized ? 200 : 403, null, authorized ? headers : restricted);
      if (!authorized) return null;
      const vector = JSON.stringify(encodeSearchText(question));
      return sql`
        SELECT r.id, s.revision AS source_revision
        FROM dataset.record_search_chunks c
        JOIN dataset.record_versions v ON v.id=c.record_version_id
        JOIN dataset.records r ON r.current_version_id=v.id
        JOIN dataset.sources s ON s.id=v.source_id AND s.revision=v.source_revision AND s.deleted_at IS NULL
        WHERE c.encoder=${ENCODER} AND r.id=${record.id}
          AND r.status='approved' AND r.deleted_at IS NULL AND v.deleted_at IS NULL AND v.is_current
          AND v.source_pin_state='pinned'
          AND (v.context_snapshot->'metadata'->>'effective_from')::date <= ${day}::date
          AND (v.context_snapshot->'metadata'->>'effective_until' IS NULL OR
               ${day}::date < (v.context_snapshot->'metadata'->>'effective_until')::date)
        ORDER BY cosine_distance(c.embedding, ${vector}::vector) LIMIT 10`;
    }
    const events = [];
    async function verify(phase, expected, since) {
      await Promise.all(['sara', 'rag'].map(async (arm) => {
        const started = performance.now();
        const rows = await lookup(arm, true);
        const wallMs = performance.now() - started;
        expect(rows.map((r) => r.source_revision)).toEqual(expected);
        expect(await lookup(arm, false)).toBeNull();
        events.push({ phase, arm, evidence: rows.length, lookup_ms: wallMs,
          mutation_plus_lookup_ms: since === undefined ? null : wallMs + (started - since) });
      }));
    }
    await verify('initial', [1]);
    const corrected = performance.now();
    await api(`/sources/${source.id}`, 'PATCH', 200, { expected_revision: 1, title: newEdition[2], url: newEdition[1] });
    await verify('old-pin-excluded', [], corrected);
    record = await api(`/records/${record.id}`, 'PATCH', 200, {
      expected_version: record.current_version.version_number, ...content(newEdition),
    });
    await publish();
    await verify('replacement-visible', [2], corrected);
    const withdrawn = performance.now();
    await api(`/sources/${source.id}`, 'DELETE', 200);
    await verify('withdrawn', [], withdrawn);
    console.log(JSON.stringify({ lifecycle: { events, api_calls_including_setup: calls, forbidden_results: 0 } }));
  });
}, 120_000);
