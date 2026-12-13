import { expect, test } from 'bun:test';
import { interventionCases } from './evidence-intervention.js';
import { chooseExamples, evaluationCases, exampleOverlap, hasCompletePath, promptFor, rehearse } from './evidence-rehearsal.js';
import { gunzipSync } from 'node:zlib';

test('replay examples and held-out services share neither identifiers nor codes', () => {
  const original = JSON.stringify(interventionCases());
  const evaluation = evaluationCases();
  expect(evaluation).toHaveLength(48);
  for (const item of evaluation) {
    expect(original).not.toContain(item.service);
    for (const { id, profile, recovery_code } of item.records) {
      expect(original).not.toContain(id);
      expect(original).not.toContain(profile);
      if (recovery_code) expect(original).not.toContain(recovery_code);
    }
    const records = item.records;
    if (item.condition === 'remove-profile') {
      expect(records[0].service).toBe(item.service);
      expect(records[1].profile).not.toBe(records[0].profile);
      expect(item.expected).toEqual({ value: 'ABSTAIN', citations: [] });
    }
  }
});

test('same language, fixed budget, shared seeded draw, and only fixture answers reach prompts', () => {
  const discovery = interventionCases().map((item) => ({
    item, score: { answer: item.condition !== 'remove', citations: true, response: 'model mistake' },
  }));
  const selected = chooseExamples(discovery);
  expect(chooseExamples(discovery.toReversed())).toEqual(selected);
  for (const item of evaluationCases()) {
    const { random, mixed } = selected[item.language];
    expect(random[1]).toBe(mixed[1]);
    expect(mixed[0].condition).toBe('remove');
    for (const examples of [random, mixed]) {
      expect(new Set(examples).size).toBe(2);
      expect(examples.every((e) => e.language === item.language)).toBe(true);
      const prompt = promptFor({ ...item, expected: 'held-out label' }, examples);
      expect(prompt).not.toContain('held-out label');
      expect(prompt).not.toContain('model mistake');
      for (const e of examples) expect(prompt).toContain(JSON.stringify(e.expected));
    }
  }
});

test('detect copied codes and citations independently, including distractors', () => {
  const example = interventionCases()[0];
  const alternate = example.records[2];
  expect(exampleOverlap({ value: alternate.recovery_code, citations: [] }, [example]))
    .toEqual({ example_code: true, example_citation: false });
  expect(exampleOverlap({ value: 'ABSTAIN', citations: [alternate.id] }, [example]))
    .toEqual({ example_code: false, example_citation: true });
  expect(exampleOverlap({ value: 'ABSTAIN', citations: [] }, [example]))
    .toEqual({ example_code: false, example_citation: false });
});

test('no apparent gain when all responses are invalid', async () => {
  const result = await rehearse(async () => ({ response: 'invalid', input_tokens: 1, output_tokens: 1 }));
  expect(result.totals.discovery.calls).toBe(18);
  for (const arm of ['none', 'random', 'mixed']) {
    expect(result.totals[arm]).toMatchObject({ calls: 48, answer: 0, citations: 0, both: 0 });
    expect(result.guardedReplay[arm]).toMatchObject({ cases: 48, dispatched: 24, both: 24, input: 24, output: 24 });
  }
  expect(result.passes).toBe(false);
});

test('a second plausible profile cannot fill a gap or override ambiguity', () => {
  for (const { records, service, condition } of evaluationCases()) {
    expect(hasCompletePath({ records, service })).toBe(['original', 'replace'].includes(condition));
  }
  const { records, service } = evaluationCases()[0];
  for (const duplicate of records.slice(0, 2)) {
    expect(hasCompletePath({ service, records: [...records, { ...duplicate, id: 'extra' }] })).toBe(false);
  }
});

test('recorded local observations reproduce the prompts, decisions, costs and paired scores offline', async () => {
  const file = new URL('../docs/sleep-evidence-rehearsal-2026-12-14.json.gz', import.meta.url);
  const { model, digest, options, ...report } = JSON.parse(gunzipSync(await Bun.file(file).arrayBuffer()));
  const observations = [...report.discovery, ...report.runs.flatMap((run) => Object.values(run))];
  let index = 0;
  const replay = await rehearse(async () => {
    const { response, input_tokens, output_tokens } = observations[index++];
    return { response, input_tokens, output_tokens };
  });
  expect(index).toBe(162);
  expect(replay).toEqual(report);
});
