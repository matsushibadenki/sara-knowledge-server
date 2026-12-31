// Offline analogue of structured pruning: never modify the original pack.
import { contextBytes, routeEvidence } from './evidence-routing.js';
import { createHash } from 'node:crypto';

// Identity of the full paired experiment, not just its successful examples.
const fingerprint = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function evaluatePruning(pack, keepIds, validation) {
  const candidate = pack.filter(({ id }) => keepIds.has(id));
  const baselineBytes = contextBytes(pack);
  const candidateBytes = contextBytes(candidate);
  const regressions = [];
  const labels = validation.map(({ label }) => label);
  if (labels.some((label) => typeof label !== 'string' || !label.trim()) || new Set(labels).size !== labels.length) {
    throw new Error('Validation labels must be nonempty and unique.');
  }
  const manifest = {
    protocol: 'evidence-pruning-paired-v1',
    baseline: pack, candidate, validation,
    maxContextBytes: Number.MAX_SAFE_INTEGER,
  };
  const cases = [];
  for (const { label, ...request } of validation) {
    const evaluate = (evidence) => routeEvidence({
      ...request, pack: evidence, maxContextBytes: Number.MAX_SAFE_INTEGER,
    });
    const baseline = evaluate(pack);
    const proposed = evaluate(candidate);
    const matched = JSON.stringify(baseline) === JSON.stringify(proposed);
    if (!matched) regressions.push(label);
    cases.push({ label, baseline, candidate: proposed, matched });
  }
  // A set containing only rejected/unsupported lookups cannot establish usefulness.
  const reason = !cases.some(({ baseline }) => baseline.route === 'compact') ? 'no_supported_validation'
    : regressions.length ? 'regression'
    : candidateBytes >= baselineBytes ? 'no_size_reduction' : 'passed';
  const accepted = reason === 'passed';
  return {
    accepted, reason, baselineBytes, candidateBytes, regressions,
    evaluationHash: fingerprint(manifest), cases,
    pack: accepted ? candidate : pack,
  };
}

function assertDisjointRequests(splits) {
  const seen = new Set();
  for (const requests of splits) {
    if (!requests.length) throw new Error('Each evaluation split must contain requests.');
    for (const { intent, requiredIds } of requests) {
      const ids = [...new Set(requiredIds)].map((id) => JSON.stringify(id)).sort();
      const key = JSON.stringify([intent, ids]);
      if (seen.has(key)) throw new Error('Discovery, confirmation, and held-out requests must be disjoint.');
      seen.add(key);
    }
  }
}

export function compareStagedPruning(pack, candidates, { discovery, confirmation, heldOut, searchBudget }) {
  if (!Number.isSafeInteger(searchBudget) || searchBudget < 1) {
    throw new Error('Search budget must be a positive integer.');
  }
  assertDisjointRequests([discovery, confirmation, heldOut]);
  const explored = candidates.slice(0, searchBudget).map(({ name, keepIds }) => ({
    name, keepIds, result: evaluatePruning(pack, keepIds, discovery),
  }));
  // Freeze the smallest candidate that passed discovery, breaking ties by trial order.
  const selected = explored.reduce((best, candidate) => {
    if (!candidate.result.accepted) return best;
    return !best || candidate.result.candidateBytes < best.result.candidateBytes ? candidate : best;
  }, null);
  const confirmed = selected ? evaluatePruning(pack, selected.keepIds, confirmation) : null;
  const final = confirmed?.accepted ? evaluatePruning(pack, selected.keepIds, heldOut) : null;
  const pairedRequests = explored.reduce((count, { result }) => count + result.cases.length, 0)
    + (confirmed?.cases.length ?? 0) + (final?.cases.length ?? 0);
  const accepted = final?.accepted === true;
  return {
    accepted, selected: selected?.name ?? null, searchBudget,
    omittedCandidates: Math.max(0, candidates.length - explored.length),
    pairedRequests, routeEvaluations: 2 * pairedRequests,
    discovery: explored.map(({ name, result }) => ({ name, result })),
    confirmation: confirmed, heldOut: final,
    pack: accepted ? final.pack : pack,
  };
}

export function pruningExperiment() {
  const pack = ['操作手順', 'Recovery procedure', '恢复流程', 'Unused example', 'Unused note', 'Unused appendix']
    .map((statement, id) => ({ id, revision: 1, statement }));
  const discovery = [[0], [1], [2], [0, 2]];
  const validation = [
    { label: 'ja+en', intent: 'exact_lookup', requiredIds: [0, 1] },
    { label: 'zh+en', intent: 'exact_lookup', requiredIds: [2, 1] },
    { label: 'missing', intent: 'exact_lookup', requiredIds: [10] },
  ];
  return {
    coverage: evaluatePruning(pack, new Set(discovery.flat()), validation),
    // Fixed, equal-width control independent of the discovery cases.
    control: evaluatePruning(pack, new Set([0, 1, 3]), validation),
  };
}

export function stagedPruningExperiment() {
  const pack = ['操作手順', 'Recovery procedure', '恢复流程', '训练示例', 'Rollback note', 'Unused appendix']
    .map((statement, id) => ({ id, revision: 1, statement }));
  const lookup = (label, ...requiredIds) => ({ label, intent: 'exact_lookup', requiredIds });
  const splits = {
    discovery: [lookup('ja', 0), lookup('en', 1), lookup('ja+en', 0, 1)],
    confirmation: [lookup('zh', 2), lookup('ja+zh', 0, 2), lookup('missing', 8)],
    heldOut: [lookup('en+zh', 1, 2), lookup('trilingual', 0, 1, 2)],
    searchBudget: 2,
  };
  const coverage = { name: 'coverage', keepIds: new Set([0, 1, 2]) };
  const control = { name: 'equal-width', keepIds: new Set([0, 1, 3]) };
  const run = (candidates, changes = {}) => compareStagedPruning(pack, candidates, { ...splits, ...changes });
  return {
    coverage: run([coverage]),
    control: run([control]),
    discoveryOverfit: run([{ name: 'aggressive', keepIds: new Set([0, 1]) }, coverage]),
    finalRegression: run([coverage], { heldOut: [lookup('rollback', 4), ...splits.heldOut] }),
  };
}

if (import.meta.main) {
  const staged = process.argv.includes('--staged');
  const reports = staged ? stagedPruningExperiment() : pruningExperiment();
  if (staged || process.argv.includes('--json')) console.log(JSON.stringify(reports, null, 2));
  else console.table(Object.entries(reports).map(([strategy, { pack, cases, ...metrics }]) => ({
      strategy, retained: pack.length, ...metrics, regressions: metrics.regressions.join(', '),
    })));
}
