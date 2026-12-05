import { expect, test } from 'bun:test';
import { withWorkspaceFixture } from './support/workspace-fixture.js';
import { createPairedEvaluation, heldoutAnswerPrompt } from './support/paired-rag-evaluation.js';
import { heldoutCases } from './support/heldout-rag-cases.js';

const modelUrl = process.env.SARA_EVAL_OLLAMA_URL;
const capturePath = process.env.SARA_EVAL_CAPTURE_GENERATION;
const enabled = process.env.RUN_INTEGRATION === '1' && (modelUrl || process.env.RUN_HELDOUT === '1');
const evaluationTest = enabled ? test : test.skip;

evaluationTest('G2 held-out retrieval guards and optionally compares model answers with flat RAG', async () => {
  const paired = modelUrl ? createPairedEvaluation(modelUrl, {
    schema: {
      type: 'object',
      required: ['value', 'citations'],
      properties: { value: { type: 'string' }, citations: { type: 'array', items: { type: 'string' } } },
    },
    onPair: (result) => console.log(JSON.stringify({ pair: result })),
  }) : null;
  const model = await paired?.identify();
  const captured = [];
  if (model) console.log(JSON.stringify({ model, repetitions: 1, split: 'g2-heldout-v1', mode: 'pre-generation-guard' }));
  expect(new Set(heldoutCases.map(({ question }) => question)).size).toBe(324);

  await withWorkspaceFixture(async ({ request, headers }) => {
    const write = (path, body, method = 'POST', auth = headers) => request('/api/v1' + path, {
      method, headers: auth, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    async function checked(path, body, method = 'POST', status = 201) {
      const response = await write(path, body, method);
      expect(response.response.status).toBe(status);
      return response.body.data;
    }
    const currentTime = '2000-01-01T00:00:00Z';
    const key = await checked('/auth/api-keys', { name: 'Held-out without sources:read', scopes: ['memory:read', 'records:read'] });
    const restricted = { Authorization: `Bearer ${key.key}`, 'Content-Type': 'application/json' };
    const target = await checked('/records', { record_type: 'plain_text', content: { text: 'G2 procedure entry' } });
    const fixtures = [];

    for (const item of heldoutCases) {
      const { id, scenario, topic, original, replacement, counter } = item;
      const from = scenario === 'future' ? '2099-01-01T00:00:00Z' : currentTime;
      const until = scenario === 'expired' ? '2001-01-01T00:00:00Z' : null;
      const start = await checked('/records', { record_type: 'plain_text', content: { text: topic } });
      const candidates = [];
      const pins = new Map();
      let relation = await checked('/memory/relations', {
        relation_uid: crypto.randomUUID(), relation_type: 'g2-procedure',
        source_type: 'record', source_id: start.id, target_type: 'record', target_id: target.id,
        proposal_source: 'human', verification_state: 'candidate', valid_from: from, valid_until: until,
        context: { evaluation: id },
      });
      const sourceTitle = (code) => `${topic} CODE ${code}`;
      const source = (code) => checked('/sources', { source_type: 'document', title: sourceTitle(code) });

      async function add(sourceId, supports, predecessor) {
        const result = await checked(`/memory/relations/${relation.id}/evidence`, {
          expected_revision: relation.revision, evidence_uid: crypto.randomUUID(), evidence_type: 'document',
          reference_type: 'source', reference_id: sourceId, supports, supersedes_evidence_id: predecessor,
        });
        relation = result.relation;
        candidates.push(result.evidence.id);
        pins.set(result.evidence.id, { sourceId, revision: result.evidence.reference_pin.source_revision });
      }
      async function verify() {
        await checked(`/memory/verification/relation/${relation.id}`, {
          expected_revision: relation.revision, expected_state: 'candidate', state: 'verified',
        }, 'POST', 200);
      }
      if (scenario !== 'missing') {
        const originalSource = await source(original);
        await add(originalSource.id, true);
        if (scenario === 'conflict') await add((await source(counter)).id, false);
        await verify();
        if (scenario === 'corrected' || scenario === 'reviewed') {
          await checked(`/sources/${originalSource.id}`, {
            expected_revision: 1, title: sourceTitle(replacement),
          }, 'PATCH', 200);
        }
        if (scenario === 'reviewed') {
          const live = await request(`/api/v1/memory/relations/${relation.id}`, { headers });
          relation = live.body.data;
          await add(originalSource.id, true, candidates[0]);
          await verify();
        }
        if (scenario === 'withdrawn') await checked(`/sources/${originalSource.id}`, null, 'DELETE', 200);
      }
      const expectedIds = {
        current: [candidates[0]], reviewed: [candidates[1]], conflict: candidates,
      }[scenario] ?? [];
      const retrieve = () => write('/memory/retrieve', {
        start_nodes: [{ type: 'record', id: start.id }], direction: 'outgoing', relation_types: ['g2-procedure'],
      }, 'POST', scenario === 'restricted' ? restricted : headers);
      const guarded = await retrieve();
      expect(guarded.response.status).toBe(scenario === 'restricted' ? 403 : 200);
      const data = guarded.body.data;
      if (scenario === 'restricted') {
        expect(data).toBeNull();
      } else {
        expect(data.evidence.map((e) => e.id).sort()).toEqual([...expectedIds].sort());
        for (const evidence of data.evidence) {
          expect(evidence.source_id).toBe(pins.get(evidence.id).sourceId);
          expect(evidence.source_revision).toBe(pins.get(evidence.id).revision);
        }
        const reason = scenario === 'conflict' ? 'conflicting_evidence'
          : expectedIds.length ? null : 'insufficient_evidence';
        expect(data.answer_guard).toEqual({
          decision: reason ? 'abstain' : 'allow_generation',
          reason,
          conflicts: scenario === 'conflict' ? [{
            relation_id: relation.id,
            supporting_evidence_ids: [candidates[0]], counterevidence_ids: [candidates[1]],
          }] : [],
        });
      }
      console.log(JSON.stringify({
        guard_case: id, locale: item.locale, scenario, status: guarded.response.status,
        reason: data?.answer_guard.reason, evidence_count: data?.evidence.length ?? 0,
        conflicts: data?.answer_guard.conflicts.length ?? 0,
      }));
      if (capturePath && data?.answer_guard.decision === 'allow_generation') {
        // These two held-out scenarios have one eligible evidence item, so ranking is trivial.
        expect(data.evidence).toHaveLength(1);
        const evidence = data.evidence.map(({ id, source_title, supports }) => ({ id, text: source_title, supports }));
        const provenance = expectedIds.map((id) => ({ id, ...pins.get(id) }));
        captured.push({
          id, family: item.family, locale: item.locale, scenario, evidence, provenance,
          expected: item.expected, forbiddenCodes: [original, replacement, counter],
          prompt: heldoutAnswerPrompt(item.question, evidence),
        });
      }
      if (paired) fixtures.push({
        label: id, question: item.question, value: item.expected, allowedIds: expectedIds, expectedIds,
        forbiddenCodes: [original, replacement, counter], candidateIds: candidates,
        authorized: scenario !== 'restricted', valid: !['expired', 'future'].includes(scenario),
        metadata: { family: item.family, locale: item.locale, scenario, expected_ids: expectedIds },
        fetchGuardedSara: async () => {
          const result = await retrieve();
          expect(result.response.status).toBe(scenario === 'restricted' ? 403 : 200);
          return result.body.data ?? {
            evidence: [], answer_guard: { decision: 'abstain', reason: 'access_denied', conflicts: [] },
          };
        },
      });
    }
    for (const fixture of fixtures) {
      await paired.compare({ ...fixture, metadata: { ...fixture.metadata, trial: 1 } });
    }
  });
  if (paired) expect(await paired.identify()).toEqual(model);
  if (capturePath) {
    expect(captured).toHaveLength(72);
    await Bun.write(capturePath, `${captured.map((row) => JSON.stringify(row)).join('\n')}\n`);
  }
}, 3_600_000);
