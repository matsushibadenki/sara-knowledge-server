import { expect, test } from 'bun:test';
import { compareStagedPruning, evaluatePruning, pruningExperiment, stagedPruningExperiment } from './evidence-pruning.js';

test('held-out cross-language regression rejects equal-width pruning and restores the full pack', () => {
  const { coverage, control } = pruningExperiment();
  expect(coverage.accepted).toBe(true);
  expect(coverage.pack.map(({ id }) => id)).toEqual([0, 1, 2]);
  expect(coverage.candidateBytes).toBeLessThan(coverage.baselineBytes);
  expect(control.accepted).toBe(false);
  expect(control.regressions).toEqual(['zh+en']);
  expect(control.pack).toHaveLength(6);
});

test('empty validation cannot approve pruning and pruning cannot hide ambiguity', () => {
  const pack = [{ id: 1, revision: 1 }, { id: 1, revision: 2 }, { id: 2, revision: 1 }];
  expect(evaluatePruning(pack, new Set([1]), []).pack).toBe(pack);
  const result = evaluatePruning(pack, new Set([2]), [
    { label: 'ambiguous', intent: 'exact_lookup', requiredIds: [1] },
  ]);
  expect(result.regressions).toEqual(['ambiguous']);
  expect(result.pack).toBe(pack);
});

test('paired reports retain rejected cases and bind source revisions and validation requests', () => {
  const pack = [
    { id: 1, revision: 1, statement: '日本語' },
    { id: 2, revision: 1, statement: 'English' },
    { id: 3, revision: 1, statement: '简体中文' },
  ];
  const validation = [
    { label: 'ja', intent: 'exact_lookup', requiredIds: [1] },
    { label: 'zh', intent: 'exact_lookup', requiredIds: [3] },
  ];
  const run = (p = pack, v = validation) => evaluatePruning(p, new Set([1]), v);
  const report = run();
  expect(report.reason).toBe('regression');
  expect(report.cases.map(({ label, matched }) => [label, matched])).toEqual([['ja', true], ['zh', false]]);
  expect(report.cases[1].baseline.route).toBe('compact');
  expect(report.cases[1].candidate.reason).toBe('missing_evidence');
  expect(report.evaluationHash).toMatch(/^[a-f0-9]{64}$/);
  expect(run().evaluationHash).toBe(report.evaluationHash);
  expect(run(pack.map((item) => ({ ...item, revision: 2 }))).evaluationHash).not.toBe(report.evaluationHash);
  expect(run(pack, validation.slice(0, 1)).evaluationHash).not.toBe(report.evaluationHash);
  expect(report.pack).toBe(pack);
});

test('rejected-only validation cannot approve a smaller candidate and duplicate labels fail', () => {
  const pack = [{ id: 1, revision: 1 }, { id: 2, revision: 1 }];
  const invalid = { label: 'not-supported', intent: 'synthesis', requiredIds: [1] };
  const report = evaluatePruning(pack, new Set([1]), [invalid]);
  expect(report.accepted).toBe(false);
  expect(report.reason).toBe('no_supported_validation');
  expect(report.pack).toBe(pack);
  expect(() => evaluatePruning(pack, new Set([1]), [invalid, invalid])).toThrow('unique');
});

test('staged pruning compares equal-size candidates and keeps the baseline after a failed check', () => {
  const { coverage, control, discoveryOverfit, finalRegression } = stagedPruningExperiment();
  expect(coverage.accepted).toBe(true);
  expect(coverage.heldOut.cases).toHaveLength(2);
  expect(coverage.discovery[0].result.candidateBytes).toBe(control.discovery[0].result.candidateBytes);
  expect(control.confirmation.regressions).toEqual(['zh', 'ja+zh']);
  expect(control.heldOut).toBeNull();
  expect(control.pack).toHaveLength(6);

  expect(discoveryOverfit.selected).toBe('aggressive');
  expect(discoveryOverfit.discovery.every(({ result }) => result.accepted)).toBe(true);
  expect(discoveryOverfit.confirmation.accepted).toBe(false);
  expect(discoveryOverfit.heldOut).toBeNull();
  expect(discoveryOverfit.accepted).toBe(false);
  expect(discoveryOverfit.pack).toHaveLength(6);
  expect(discoveryOverfit.routeEvaluations).toBe(18);

  expect(finalRegression.confirmation.accepted).toBe(true);
  expect(finalRegression.heldOut.regressions).toEqual(['rollback']);
  expect(finalRegression.accepted).toBe(false);
  expect(finalRegression.pack).toHaveLength(6);
});

test('staged pruning honors the search budget and rejects renamed or reordered split overlaps', () => {
  const pack = [{ id: 1, revision: 1 }, { id: 2, revision: 1 }, { id: 3, revision: 1 }];
  const candidates = [
    { name: 'first', keepIds: new Set([1, 2]) },
    { name: 'second', keepIds: new Set([2]) },
  ];
  const lookup = (label, requiredIds) => ({ label, intent: 'exact_lookup', requiredIds });
  const splits = {
    discovery: [lookup('discovery', [1, 2])],
    confirmation: [lookup('confirmation', [1])],
    heldOut: [lookup('held-out', [2])],
    searchBudget: 1,
  };
  const result = compareStagedPruning(pack, candidates, splits);
  expect(result.discovery).toHaveLength(1);
  expect(result.omittedCandidates).toBe(1);
  expect(result.routeEvaluations).toBe(6);
  expect(result.accepted).toBe(true);
  expect(() => compareStagedPruning(pack, candidates, {
    ...splits, heldOut: [lookup('reordered', [2, 1, 2])],
  })).toThrow('must be disjoint');
});
