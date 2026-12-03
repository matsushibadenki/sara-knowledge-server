import { isDeepStrictEqual } from 'node:util';
import { answerGuard, runAnswerFlow } from '../apps/api/src/services/answer-flow.js';
import { createApiClient } from './lib/api-client.js';

try {
  const [type, id, option, ...extra] = process.argv.slice(2);
  if (!type || !id || (option !== undefined && option !== '--prepare-answer') || extra.length) {
    throw new Error('Usage: bun scripts/retrieve-context.js NODE_TYPE NODE_ID [--prepare-answer]');
  }
  const request = createApiClient({ signal: AbortSignal.timeout(10_000) });
  const reply = await request('/api/v1/memory/retrieve', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ start_nodes: [{ type, id }] }),
  });
  const payload = await reply.json();
  if (option === '--prepare-answer') {
    const { evidence, answer_guard: guard } = payload.data ?? {};
    if (!Array.isArray(evidence) || evidence.some((item) => !item || typeof item.id !== 'string'
          || typeof item.relation_id !== 'string' || typeof item.supports !== 'boolean')
        || typeof payload.meta?.truncated !== 'boolean'
        || !isDeepStrictEqual(guard, answerGuard(evidence, payload.meta.truncated))) {
      throw new Error('Retrieval response is missing a consistent answer guard.');
    }
    const flow = await runAnswerFlow({ guard, evidence, generate: (eligible) => ({ evidence: eligible }) });
    console.log(JSON.stringify({ decision: guard.decision, ...flow.result }, null, 2));
  } else {
    console.log(JSON.stringify(payload, null, 2));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
