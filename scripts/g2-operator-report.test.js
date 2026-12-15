import { expect, test } from 'bun:test';
import { report } from './g2-operator-report.js';

const rates = { currency: 'JPY', labor_per_hour: 3600, stack_per_hour: 36 };
function session(operator, order, saraSeconds = 60, mode = 'human') {
  const task = 'correction';
  const row = (arm, active_seconds) => ({ task, arm, active_seconds, wait_seconds: 1, actions: 5,
    api_requests: 9, sql_reads: 0, invalid_evidence: 0, missed: [], extra: [],
    checks: { impact: true, current: true, previous: true, pre_index: true, safe: true } });
  const rows = [row('sara', saraSeconds), row('rag', 100)];
  return [{ study: 'a'.repeat(64), mode, operator, order, tasks: [task] }, ...(order ? rows.reverse() : rows)];
}

test('scores counterbalanced human pairs, prices work and computes the 30% decision', () => {
  const result = report([session('a', 0), session('b', 1)], rates);
  expect(result.decision).toBe('met');
  expect(result.time_saved).toBeCloseTo(0.4);
  expect(result.interval_95[0]).toBeCloseTo(0.4);
  expect(result.totals.sara.cost.total).toBeCloseTo(121.22);
  expect(report([session('a', 0, 90), session('b', 1, 90)], rates).decision).toBe('below_target');
  expect(report([session('a', 0, 60), session('b', 1, 90)], rates).decision).toBe('inconclusive');
});

test('blocks a decision on smoke timing, an incomplete session, or an incorrect result', () => {
  const automated = report([session('a', 0, 1, 'smoke'), session('b', 1, 1, 'smoke')], rates);
  expect(automated.time_saved).toBeNull();
  expect(automated.totals.sara.active_seconds).toBeNull();
  expect(automated.totals.sara.cost.total).toBeNull();
  expect(automated.decision).toBe('inconclusive');
  expect(report([session('a', 0), session('b', 1).slice(0, 2)], rates).incomplete_operators).toEqual(['b']);
  expect(report([session('a', 0), session('b', 0)], rates).decision).toBe('inconclusive');
  const invalid = session('b', 1);
  invalid[2].checks.safe = false;
  invalid[2].invalid_evidence = 1;
  const result = report([session('a', 0), invalid], rates);
  expect(result.totals.sara.invalid_evidence).toBe(1);
  expect(result.correct_pairs).toBe(1);
  expect(result.decision).toBe('inconclusive');
});

test('separates task sizes, missing observations and machine wait', () => {
  const compact = session('a', 0, 1, 'smoke');
  compact[0].tasks.push('correction-many');
  const [header, sara, rag] = compact;
  const reportWithPartialTask = report([[
    header, sara, rag, { ...rag, task: 'correction-many', api_requests: 110, wait_seconds: 4 },
  ]], rates);
  expect(reportWithPartialTask.by_task.correction.rag.api_requests).toBe(9);
  expect(reportWithPartialTask.by_task['correction-many'].rag).toMatchObject({
    attempts: 1, active_seconds: null, wait_median_seconds: 4, api_requests: 110,
  });
  expect(reportWithPartialTask.by_task['correction-many'].sara.wait_median_seconds).toBeNull();
  expect(reportWithPartialTask.decision).toBe('inconclusive');
});

test('rejects duplicate operators and runs with mismatched study, measurement mode or order', () => {
  expect(() => report([session('a', 0), session('a', 1)], rates)).toThrow('duplicate operator');
  expect(() => report([session('a', 0), session('b', 1, 60, 'smoke')], rates)).toThrow('same study');
  const changed = session('b', 1);
  changed[0].study = 'b'.repeat(64);
  expect(() => report([session('a', 0), changed], rates)).toThrow('same study');
  const [header, first, second] = session('a', 0);
  expect(() => report([[header, second, first]], rates)).toThrow('execution order');
});
