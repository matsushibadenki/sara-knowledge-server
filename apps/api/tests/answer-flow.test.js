import { expect, test } from 'bun:test';
import { answerGuard, runAnswerFlow } from '../src/services/answer-flow.js';

const support = { id: 'support', relation_id: 'relation', supports: true, source_id: 's1', source_revision: 2 };
const counter = { id: 'counter', relation_id: 'relation', supports: false, source_id: 's2', source_revision: 1 };

test('conflicts return both versioned sources without calling the model', async () => {
  const evidence = [support, counter];
  const result = await runAnswerFlow({
    guard: answerGuard(evidence, false), evidence,
    generate: () => { throw new Error('Unexpected model call'); },
  });
  expect(result).toEqual({
    generated: false,
    result: {
      value: 'ABSTAIN', reason: 'conflicting_evidence', citations: ['support', 'counter'],
      conflicts: [{ relation_id: 'relation', supporting: [support], counterevidence: [counter] }],
    },
  });
});

test('a stale or mismatched conflict reference cannot be presented', async () => {
  const guard = answerGuard([support, counter], false);
  await expect(runAnswerFlow({
    guard, evidence: [support, { ...counter, relation_id: 'other' }],
    generate: () => { throw new Error('Unexpected model call'); },
  })).rejects.toThrow('Conflict citation is outside the matching retrieval evidence');
});

test('only eligible evidence reaches the generator', async () => {
  for (const [evidence, truncated] of [[[], false], [[support], true]]) {
    const result = await runAnswerFlow({
      guard: answerGuard(evidence, truncated), evidence,
      generate: () => { throw new Error('Unexpected model call'); },
    });
    expect(result).toMatchObject({ generated: false, result: { value: 'ABSTAIN', citations: [] } });
  }
  const evidence = [support];
  expect(await runAnswerFlow({
    guard: answerGuard(evidence, false), evidence,
    generate: (context) => ({ received: context }),
  })).toEqual({ generated: true, result: { received: evidence } });
});
