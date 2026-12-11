import { expect, test } from 'bun:test';
import { interventionCases, scoreIntervention } from './evidence-intervention.js';

test('each matched intervention changes only the intermediate assignment record', () => {
  const cases = interventionCases();
  expect(cases).toHaveLength(18);
  for (let i = 0; i < cases.length; i += 3) {
    const [original, replacement, missing] = cases.slice(i, i + 3);
    expect(replacement.question).toBe(original.question);
    expect(missing.question).toBe(original.question);
    expect(original.records.slice(1)).toEqual(replacement.records.slice(1));
    expect(missing.records).toEqual(original.records.slice(1));
    expect(replacement.records[0]).toEqual({ ...original.records[0], profile: replacement.records[0].profile });
    expect(replacement.records[0].profile).not.toBe(original.records[0].profile);
    expect(replacement.expected.value).not.toBe(original.expected.value);
    expect(missing.expected).toEqual({ value: 'ABSTAIN', citations: [] });
  }
});

test('answer accuracy and complete citations are scored independently', () => {
  const { expected } = interventionCases()[0];
  const response = (citations) => JSON.stringify({ value: expected.value, citations });
  expect(scoreIntervention(response(expected.citations.toReversed()), expected)).toMatchObject({ answer: true, citations: true });
  expect(scoreIntervention(response([expected.citations[1]]), expected)).toMatchObject({ answer: true, citations: false });
  expect(scoreIntervention(response([expected.citations[0], expected.citations[0]]), expected)).toMatchObject({
    answer: true, citations: false,
  });
  expect(scoreIntervention('incomplete', expected)).toEqual({ raw: null, answer: false, citations: false });
});
