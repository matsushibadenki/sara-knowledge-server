import { expect, test } from 'bun:test';
import { answerGuard, editionAnswerGuard, runAnswerFlow } from '../src/services/answer-flow.js';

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

test('effective editions with different values for the same assertion cite both versions without generation', async () => {
  const first = { ...support, edition_assertion: { key: 'mode', value: 'legacy' } };
  const second = { ...support, id: 'replacement', source_id: 's2', edition_assertion: { key: 'mode', value: 'current' } };
  const evidence = [first, second];
  const guard = editionAnswerGuard(evidence, false);
  const generate = () => { throw new Error('Unexpected model call'); };
  const result = await runAnswerFlow({ guard, evidence, generate });
  expect(result).toMatchObject({ generated: false, result: {
    reason: 'conflicting_evidence', citations: ['support', 'replacement'],
    edition_conflicts: [{ key: 'mode', values: [
      { value: 'legacy', editions: [first] }, { value: 'current', editions: [second] },
    ] }],
  } });
  await expect(runAnswerFlow({ guard, evidence: [first], generate })).rejects
    .toThrow('Conflict citation is outside the matching edition evidence');
});

test('agreement allows generation once per identical assertion and excerpt', async () => {
  const first = { ...support, excerpt: 'Use current mode.', edition_assertion: { key: 'mode', value: 'current' } };
  const evidence = [first, { ...first, id: 'reprint' }, { ...first, id: 'different', excerpt: 'Use current mode at noon.' }];
  const guard = editionAnswerGuard(evidence, false);
  expect(guard.decision).toBe('allow_generation');
  expect(await runAnswerFlow({ guard, evidence, generate: (context) => context.map(({ id }) => id) }))
    .toEqual({ generated: true, result: ['support', 'different'] });
});

test('different assertion keys are compatible and incomplete coverage holds', () => {
  const first = { ...support, edition_assertion: { key: 'mode', value: 'current' } };
  expect(editionAnswerGuard([first, { ...first, id: 'separate', edition_assertion: { key: 'format', value: 'text' } }], false)
    .decision).toBe('allow_generation');
  expect(editionAnswerGuard([first], true).reason).toBe('incomplete_evidence');
  expect(editionAnswerGuard([first, { ...support, id: 'unannotated' }], false).reason).toBe('incomplete_evidence');
  expect(editionAnswerGuard([support], false).decision).toBe('allow_generation');
});
