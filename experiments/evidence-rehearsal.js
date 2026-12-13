// Offline adaptation of Sleep §3.4. Only synthetic fixture labels can enter demonstrations.
import { createHash } from 'node:crypto';
import { runAnswerFlow } from '../apps/api/src/services/answer-flow.js';
import { interventionCases, localInterventionModel, scoreIntervention } from './evidence-intervention.js';

const fixtures = [
  { service: 'Cerin', profiles: ['T82', 'R14'], codes: ['NIV-7841', 'QUO-5126'], prefix: 'c-' },
  { service: 'Doval', profiles: ['Y38', 'U65'], codes: ['WES-2497', 'GIR-8903'], prefix: 'd-' },
  { service: 'Ensil', profiles: ['X23', 'L90'], codes: ['MUR-3158', 'FEL-7406'], prefix: 'e-' },
  { service: 'Ferin', profiles: ['G93', 'P46'], codes: ['ROZ-8215', 'YAT-2604'], prefix: 'f-' },
];
export const evaluationCases = () => interventionCases(fixtures, { includeMissingProfile: true });
const id = ({ language, service, condition }) => [language, service, condition].join('/');
const hash = (text) => createHash('sha256').update(text).digest('hex');
const arms = ['none', 'random', 'mixed'];

export function chooseExamples(discovery, seed = 42) {
  const groups = Map.groupBy(discovery, ({ item }) => item.language);
  return Object.fromEntries([...groups].map(([language, rows]) => {
    const key = ({ item }) => hash(seed + '/' + id(item));
    const shuffled = rows.toSorted((a, b) => key(a).localeCompare(key(b)));
    // Same random slot in both arms. Break priority ties with the same seeded permutation.
    const [shared, ...rest] = shuffled;
    const loss = ({ score }) => Number(!score.answer) + Number(!score.citations);
    const hardest = rest.toSorted((a, b) => loss(b) - loss(a))[0];
    return [language, { none: [], random: [rest[0].item, shared.item], mixed: [hardest.item, shared.item] }];
  }));
}

export function promptFor({ instructions, question, records }, examples) {
  const lines = [instructions];
  for (const example of examples) {
    lines.push(example.question, JSON.stringify(example.records), JSON.stringify(example.expected));
  }
  return [...lines, question, JSON.stringify(records)].join('\n');
}

function summarize(rows) {
  const count = (check) => rows.filter(check).length;
  const total = (field) => rows.reduce((sum, row) => sum + row[field], 0);
  return {
    calls: rows.length, answer: count((r) => r.answer), citations: count((r) => r.citations),
    both: count((r) => r.answer && r.citations), input: total('input_tokens'), output: total('output_tokens'),
  };
}

// Codes and IDs are disjoint across splits. ABSTAIN is shared and is never a code.
export function exampleOverlap(raw, examples) {
  const records = examples.flatMap((example) => example.records);
  return {
    example_code: records.some((row) => row.recovery_code && row.recovery_code === raw?.value),
    example_citation: Array.isArray(raw?.citations) && records.some((row) => raw.citations.includes(row.id)),
  };
}

// Diagnostic only. Resolve the two structured links without consulting labels.
export function hasCompletePath({ records, service }) {
  const routes = records.filter((row) => row.service === service);
  if (routes.length !== 1 || !routes[0].profile) return false;
  const matches = records.filter((row) => row.profile === routes[0].profile && row.recovery_code);
  return matches.length === 1 && matches[0].id !== routes[0].id;
}

// Secondary comparison. Replay the identical recorded prompt when generation is allowed.
export async function replayWithGuard(runs) {
  const cases = evaluationCases();
  if (cases.length !== runs.length) throw new Error('Incomplete rehearsal');
  const results = {};
  for (const arm of arms) {
    let dispatched = 0;
    const rows = [];
    for (const [i, item] of cases.entries()) {
      const recorded = runs[i][arm];
      if (recorded.case !== id(item)) throw new Error('Mismatched rehearsal case');
      const { generated, result } = await runAnswerFlow({
        evidence: item.records,
        guard: hasCompletePath(item) ? { decision: 'allow_generation' }
          : { decision: 'abstain', reason: 'insufficient_evidence', conflicts: [] },
        generate: () => recorded.response,
      });
      if (generated) dispatched++;
      rows.push({
        ...scoreIntervention(generated ? result : JSON.stringify(result), item.expected),
        input_tokens: generated ? recorded.input_tokens : 0,
        output_tokens: generated ? recorded.output_tokens : 0,
      });
    }
    const { calls, ...summary } = summarize(rows);
    results[arm] = { cases: calls, dispatched, ...summary };
  }
  return results;
}

export async function rehearse(generate) {
  async function observe(item, examples) {
    const prompt = promptFor(item, examples);
    const result = await generate(prompt);
    const { raw, answer, citations } = scoreIntervention(result.response, item.expected);
    return { case: id(item), prompt_sha256: hash(prompt), ...result, answer, citations, ...exampleOverlap(raw, examples) };
  }
  const discovery = [];
  for (const item of interventionCases()) discovery.push({ item, score: await observe(item, []) });
  const selected = chooseExamples(discovery);
  const cases = evaluationCases();
  const runs = [];
  for (const [index, item] of cases.entries()) {
    const observations = {};
    for (let i = 0; i < arms.length; i++) {
      const arm = arms[(index + i) % arms.length];
      observations[arm] = await observe(item, selected[item.language][arm]);
    }
    runs.push(observations);
  }
  const scores = discovery.map(({ score }) => score);
  const totals = { discovery: summarize(scores) };
  for (const arm of arms) {
    const rows = runs.map((run) => run[arm]);
    const breakdown = (field) => Object.fromEntries([...new Set(cases.map((item) => item[field]))]
      .map((value) => [value, summarize(rows.filter((_, i) => cases[i][field] === value))]));
    totals[arm] = {
      ...summarize(rows), example_codes: rows.filter((row) => row.example_code).length,
      example_citations: rows.filter((row) => row.example_citation).length,
      languages: breakdown('language'), conditions: breakdown('condition'),
    };
  }
  const comparisons = {};
  for (const control of ['none', 'random']) {
    const regressions = runs.filter((run) =>
      (run[control].answer && !run.mixed.answer) || (run[control].citations && !run.mixed.citations));
    comparisons[control] = {
      joint_gain: totals.mixed.both - totals[control].both,
      regressions: regressions.map(({ mixed }) => mixed.case),
    };
  }
  return {
    examples: Object.fromEntries(Object.entries(selected).map(([lang, { random, mixed }]) =>
      [lang, { random: random.map(id), mixed: mixed.map(id) }])),
    totals, comparisons,
    passes: !totals.mixed.example_codes && !totals.mixed.example_citations &&
      Object.values(comparisons).every(({ joint_gain, regressions }) => joint_gain > 0 && !regressions.length),
    discovery: scores, runs, guardedReplay: await replayWithGuard(runs),
  };
}

if (import.meta.main) {
  const { model, digest, options, generate } = await localInterventionModel();
  const report = await rehearse(generate);
  if ((await localInterventionModel()).digest !== digest) throw new Error('Model changed during rehearsal');
  console.log(JSON.stringify({ model, digest, options, ...report }, null, 2));
}
