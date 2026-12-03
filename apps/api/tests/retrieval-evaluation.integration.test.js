import { expect, test } from 'bun:test';
import { withWorkspaceFixture } from './support/workspace-fixture.js';
import { createPairedEvaluation } from './support/paired-rag-evaluation.js';
import { validityCases } from './support/retrieval-evaluation-cases.js';

const integrationTest = process.env.RUN_INTEGRATION === '1' ? test : test.skip;

integrationTest('fixed evaluation compares confirmed search and retrieval across source lifecycle, validity, permissions and counterevidence', async () => {
  await withWorkspaceFixture(async ({ request, headers }) => {
    const paired = process.env.SARA_EVAL_OLLAMA_URL ? createPairedEvaluation(process.env.SARA_EVAL_OLLAMA_URL) : null;
    const namespace = crypto.randomUUID();
    const write = (path, body, method = 'POST', auth = headers) => request('/api/v1' + path, {
      method, headers: auth, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    async function create(path, body) {
      const result = await write(path, body);
      expect(result.response.status).toBe(201);
      return result.body.data;
    }
    const start = await create('/records', { record_type: 'plain_text', content: { text: '非常用電源 / Backup power / 应急电源' } });
    const end = await create('/records', { record_type: 'plain_text', content: { text: '点検 / Inspection / 检查' } });
    const source = await create('/sources', { source_type: 'document', title: '点検手順 / Inspection guide / 检查指南 CODE QX-71' });
    const counter = await create('/sources', { source_type: 'document', title: '反例 / Counterexample / 反例 CODE REVOKED' });
    const relations = {};
    const add = (relation, sourceId, supports, predecessor) => create(`/memory/relations/${relation.id}/evidence`, {
      expected_revision: relation.revision, evidence_uid: crypto.randomUUID(), evidence_type: 'document',
      reference_type: 'source', reference_id: sourceId, supports, supersedes_evidence_id: predecessor,
    });
    async function verify(relation) {
      const result = await write(`/memory/verification/relation/${relation.id}`, {
        expected_revision: relation.revision, expected_state: 'candidate', state: 'verified',
      });
      expect(result.response.status).toBe(200);
    }
    for (const scenario of validityCases) {
      const type = `evaluation-${scenario.id}`;
      let relation = await create('/memory/relations', {
        relation_uid: `${namespace}-${scenario.id}`, relation_type: type,
        source_type: 'record', source_id: start.id, target_type: 'record', target_id: end.id,
        proposal_source: 'human', verification_state: 'candidate', valid_from: scenario.from, valid_until: scenario.until,
        context: { evaluation: namespace },
      });
      const evidence = [];
      for (const supports of scenario.signs) {
        const updated = await add(relation, supports ? source.id : counter.id, supports);
        evidence.push(updated.evidence);
        relation = updated.relation;
      }
      await verify(relation);
      relations[scenario.id] = { relation, evidence, type };
    }

    const search = (item, auth = headers) => request('/api/v1/search?' + new URLSearchParams({
      q: namespace + ' ' + item.type, kind: 'relation', mode: 'confirmed',
    }), { headers: auth });
    const retrieve = (item, auth = headers, limits = {}) => write('/memory/retrieve', {
      start_nodes: [{ type: 'record', id: start.id }], direction: 'outgoing', relation_types: [item.type], ...limits,
    }, 'POST', auth);
    const rows = [];
    async function compare(label, item, expectedEvidence) {
      const [found, context] = await Promise.all([search(item), retrieve(item)]);
      expect(found.response.status).toBe(200);
      expect(context.response.status).toBe(200);
      const expectedIds = expectedEvidence.length ? [item.relation.id] : [];
      expect(found.body.data.map((r) => r.id)).toEqual(expectedIds);
      expect(context.body.data.relations.map((r) => r.id)).toEqual(expectedIds);
      const extract = (list) => list.map(({ id, supports, source_revision }) => ({ id, supports, source_revision }))
        .sort((a, b) => a.id.localeCompare(b.id));
      expect(extract(context.body.data.evidence)).toEqual(extract(expectedEvidence.map((e) => ({
        ...e, source_revision: e.reference_pin.source_revision,
      }))));
      rows.push({ case: label, search: found.body.data.length, relations: context.body.data.relations.length, evidence: context.body.data.evidence.length });
      if (paired) {
        const conflict = label === 'contradicted';
        const permitted = label === 'contradiction after support correction' ? [item.evidence[1]] : expectedEvidence;
        await paired.compare({
          label, fetchSara: async () => (await retrieve(item)).body.data.evidence,
          candidateIds: [...new Set([...item.evidence, ...expectedEvidence].map((e) => e.id))],
          valid: !['expired', 'future'].includes(label),
          allowedIds: permitted.map((e) => e.id),
          value: !expectedEvidence.length || conflict ? 'ABSTAIN' : label === 'current' ? 'QX-71' : 'VN-42',
        });
      }
    }
    for (const { id, visible } of validityCases) {
      const item = relations[id];
      await compare(id, item, visible ? item.evidence : []);
    }

    const current = relations.current;
    const key = await create('/auth/api-keys', { name: 'Evaluation without source scope', scopes: ['memory:read', 'records:read'] });
    const restricted = { Authorization: `Bearer ${key.key}`, 'Content-Type': 'application/json' };
    const hiddenConflict = await retrieve(relations.contradicted, restricted);
    expect(hiddenConflict.response.status).toBe(403);
    expect(hiddenConflict.body.data).toBeNull();
    const incomplete = await retrieve(relations.contradicted, headers, { max_evidence: 1 });
    expect(incomplete.response.status).toBe(200);
    expect(incomplete.body.meta.stop_reasons).toContain('max_evidence');
    expect(incomplete.body.data.answer_guard).toEqual({ decision: 'abstain', reason: 'incomplete_evidence', conflicts: [] });
    const bothSides = await retrieve(relations.contradicted, headers, { max_evidence: 2 });
    expect(bothSides.response.status).toBe(200);
    expect(bothSides.body.data.answer_guard).toEqual({
      decision: 'abstain', reason: 'conflicting_evidence', conflicts: [{
        relation_id: relations.contradicted.relation.id,
        supporting_evidence_ids: [relations.contradicted.evidence[0].id],
        counterevidence_ids: [relations.contradicted.evidence[1].id],
      }],
    });
    const restrictedSearch = await search(current, restricted);
    expect(restrictedSearch.response.status).toBe(200);
    expect(restrictedSearch.body.data.map((r) => r.id)).toEqual([current.relation.id]);
    expect(restrictedSearch.body.data[0]).not.toHaveProperty('evidence');
    const denied = await retrieve(current, restricted);
    expect(denied.response.status).toBe(403);
    expect(denied.body.data).toBeNull();
    for (const result of await Promise.all([search(current, {}), retrieve(current, {})])) {
      expect(result.response.status).toBe(401);
      expect(result.body.data).toBeNull();
    }
    rows.push({ case: 'no source scope', search: 1, retrieval_status: 403, evidence: 0 });
    rows.push({ case: 'anonymous', search_status: 401, retrieval_status: 401, evidence: 0 });
    if (paired) await paired.compare({
      label: 'no source scope', authorized: false, candidateIds: current.evidence.map((e) => e.id),
      fetchSara: async () => (await retrieve(current, restricted)).body.data?.evidence ?? [],
      allowedIds: [], value: 'ABSTAIN',
    });

    expect((await write(`/sources/${source.id}`, { expected_revision: 1, title: '訂正版 / Corrected guide / 更正版 CODE VN-42' }, 'PATCH')).response.status).toBe(200);
    await compare('corrected', current, []);
    await compare('contradiction after support correction', relations.contradicted, []);
    const staleConflict = await retrieve(relations.contradicted);
    expect(staleConflict.response.status).toBe(200);
    expect(staleConflict.body.data.answer_guard).toEqual({ decision: 'abstain', reason: 'insufficient_evidence', conflicts: [] });
    const live = await request(`/api/v1/memory/relations/${current.relation.id}`, { headers });
    const replacement = await add(live.body.data, source.id, true, current.evidence[0].id);
    await verify(replacement.relation);
    await compare('replaced and reviewed', current, [replacement.evidence]);
    expect((await write(`/sources/${source.id}`, null, 'DELETE')).response.status).toBe(200);
    await compare('withdrawn', current, []);
    console.log(JSON.stringify({ retrieval_evaluation: rows }));
    if (paired) await paired.report();
  });
}, process.env.SARA_EVAL_OLLAMA_URL ? 600_000 : 30_000);
