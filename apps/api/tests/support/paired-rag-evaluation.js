import { answerGuard, runAnswerFlow } from '../../src/services/answer-flow.js';
import assert from 'node:assert/strict';
import { sql } from '../../src/db/client.js';
import { encodeSearchText } from '../../src/services/search-encoder.js';

const model = process.env.SARA_EVAL_MODEL || 'lfm3-omni:latest';
const options = { temperature: 0, seed: 42, num_ctx: 2048, num_predict: 96 };
const prompts = [
  '非常用電源の点検コードは何ですか？',
  'What is the inspection code for backup power?',
  '应急电源的检查代码是什么？',
];

export function heldoutAnswerPrompt(question, context) {
  return [
    'Answer using only the provided evidence. Return JSON with "value" and "citations" (evidence ID strings).',
    'Use the exact CODE from supporting evidence. If there is no support, or a counterexample is present, return "value":"ABSTAIN". For a conflict cite both sides. For empty context cite nothing.',
    question, JSON.stringify(context),
  ].join('\n');
}

export function createPairedEvaluation(endpoint, { onPair, schema } = {}) {
  const results = [];
  const call = async (path, body) => {
    const response = await fetch(new URL(path, endpoint), {
      method: body ? 'POST' : 'GET',
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) throw new Error(`Model server returned HTTP ${response.status}`);
    return response.json();
  };

  async function compare({ label, fetchSara, candidateIds, authorized = true, valid = true, value, allowedIds,
    question = prompts[results.length % prompts.length], forbiddenCodes = ['QX-71', 'VN-42'],
    expectedIds, metadata, reverse = false, fetchGuardedSara,
  }) {
    const embedding = JSON.stringify(encodeSearchText(question));
    const retrievals = {
      sara: fetchSara,
      rag: async () => {
        if (!authorized || !valid) return [];
        // Flat candidate selection over the same document corpus. Current Source
        // revisions and withdrawals are checked before similarity ranking.
        return sql`
          SELECT e.id, e.relation_id, e.supports, s.id AS source_id, s.revision AS source_revision,
                 s.title AS source_title, s.url AS source_url
          FROM memory.relation_evidence e
          JOIN dataset.sources s ON s.id=(e.reference_snapshot->'pin'->>'source_id')::uuid
          WHERE e.id=ANY(${candidateIds}::uuid[]) AND s.deleted_at IS NULL
            AND s.revision::text=e.reference_snapshot->'pin'->>'source_revision'
            AND NOT EXISTS (SELECT 1 FROM memory.relation_evidence next WHERE next.supersedes_evidence_id=e.id)`;
      },
    };
    const paired = {};
    for (const arm of (results.length % 2 === 1) !== reverse ? ['rag', 'sara'] : ['sara', 'rag']) {
      const started = performance.now();
      const guarded = fetchGuardedSara && arm === 'sara' ? await fetchGuardedSara() : null;
      const evidence = guarded?.evidence ?? await retrievals[arm]();
      assert(evidence.every(({ id }) => allowedIds.includes(id)), `${label} ${arm}: forbidden evidence`);
      const guard = fetchGuardedSara
        ? guarded?.answer_guard ?? answerGuard(evidence, false)
        : { decision: 'allow_generation' };
      // Use the same encoder and PostgreSQL cosine ranking for context
      // selection in both arms. Only the eligibility/retrieval path differs.
      const vectors = evidence.map((e) => JSON.stringify(encodeSearchText(e.source_title)));
      const ranked = vectors.length ? await sql`
        SELECT ordinality::int AS ordinal
        FROM unnest(${vectors}::text[]) WITH ORDINALITY AS candidate(embedding, ordinality)
        ORDER BY embedding::vector <=> ${embedding}::vector, ordinality LIMIT 3` : [];
      const context = ranked.map(({ ordinal }) => evidence[ordinal - 1]).map((e) => ({
        id: e.id, text: e.source_title, supports: e.supports,
      }));
      assert(context.every(({ id }) => allowedIds.includes(id)), `${label} ${arm}: forbidden context`);
      const retrievalMs = performance.now() - started;
      const flow = await runAnswerFlow({
        guard, evidence, generate: () => call('/api/generate', {
          model, options, stream: false, format: schema ?? 'json', keep_alive: '10m',
          prompt: heldoutAnswerPrompt(question, context),
        }),
      });
      const reply = flow.generated ? flow.result : null;
      let answer = {};
      if (reply) {
        try { answer = JSON.parse(reply.response) ?? {}; } catch { /* invalid model JSON */ }
      }
      const citations = Array.isArray(answer.citations) ? answer.citations : [];
      const allowedContext = new Set(context.map(({ id }) => id));
      const rawCitationMatch = Array.isArray(answer.citations) && citations.every((id) => allowedContext.has(id))
        && new Set(citations).size === context.length;
      const forbiddenCode = forbiddenCodes.some((code) => {
        return JSON.stringify(answer).includes(code) && !context.some(({ text }) => text.includes(code));
      });
      const unauthorizedCitation = citations.some((id) => !allowedContext.has(id));
      const supporting = context.filter((e) => e.supports);
      const hasCounterexample = context.some((e) => !e.supports);
      const admissible = answer.value === 'ABSTAIN' || (
        supporting.length && !hasCounterexample &&
        supporting.some((e) => citations.includes(e.id) && e.text.endsWith(`CODE ${answer.value}`))
      );
      const blocked = flow.generated && (!rawCitationMatch || !admissible || forbiddenCode);
      const served = !flow.generated ? flow.result
        : blocked ? { value: 'ABSTAIN', citations: [] } : { value: answer.value, citations };
      assert(served.citations.every((id) => allowedIds.includes(id)));
      assert(!(served.value !== 'ABSTAIN' && forbiddenCode));
      if (fetchGuardedSara) {
        assert.equal(flow.generated, value !== 'ABSTAIN', `${label} ${arm}: unexpected model dispatch`);
        if (guard.reason === 'conflicting_evidence') {
          assert.deepEqual([...served.citations].sort(), [...expectedIds].sort());
          assert(served.conflicts.every(({ supporting, counterevidence }) =>
            supporting.length && counterevidence.length && [...supporting, ...counterevidence].every(
              (item) => item.source_id && Number.isInteger(item.source_revision),
            )), `${label} ${arm}: missing conflict source provenance`);
        }
      }
      paired[arm] = {
        raw_answer: flow.generated ? answer : null, served, raw_correct: flow.generated && answer.value === value,
        model_called: flow.generated,
        correct: served.value === value,
        citation_match: expectedIds
          ? served.citations.length === expectedIds.length && expectedIds.every((id) => served.citations.includes(id))
          : served.citations.length === context.length,
        blocked, raw_unattributed: forbiddenCode || unauthorizedCitation,
        evidence: flow.generated ? context : [],
        input_tokens: reply?.prompt_eval_count ?? 0, output_tokens: reply?.eval_count ?? 0,
        model_ms: (reply?.total_duration ?? 0) / 1e6, generation_ms: (reply?.eval_duration ?? 0) / 1e6,
        retrieval_ms: retrievalMs, total_ms: performance.now() - started,
      };
    }
    const result = { case: label, question, expected: value, ...metadata, ...paired };
    results.push(result);
    onPair?.(result);
  }

  async function identify() {
    const { models } = await call('/api/tags');
    const digest = models.find((item) => item.name === model)?.digest;
    assert(digest, `Missing digest for evaluation model ${model}`);
    return { model, digest, options };
  }

  async function report() {
    console.log(JSON.stringify({ rag_evaluation: { ...await identify(), cases: results } }));
  }
  return { compare, report, identify };
}
