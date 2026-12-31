import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publicSummary, report } from './g2-operator-report.js';
import { inspectOperatorLog } from './g2-operator-session.js';
import { bulkArms, operatorPlan } from '../apps/api/tests/support/g2-operator-plan.js';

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

test('retains correctness and labels excluded time without claiming that the threshold was met', () => {
  const first = session('a', 0);
  const second = session('b', 1);
  const annotation = { study: first[0].study, operator: 'a', task: 'correction', arm: 'sara', reason: 'Chat wait' };
  const results = report([first, second], rates, { timingExclusions: [annotation] });
  expect(results.decision).toBe('inconclusive');
  expect(results.correct_pairs).toBe(2);
  expect(results.timed_correct_pairs).toBe(1);
  expect(results.totals.sara.correct).toBe(2);
  expect(results.totals.sara.raw_active_seconds).toBe(120);
  expect(results.totals.sara.active_seconds).toBe(60);
  expect(results.totals.sara.cost.total).toBeNull();
  expect(results.interval_95).toBeNull();
  expect(results.timing_exclusions).toEqual([{ operator: 'a', task: 'correction', arm: 'sara', reason: 'Chat wait' }]);
  expect(first[1]).not.toHaveProperty('timing_exclusion');
  second[2].timing_exclusion = 'restarted_task';
  expect(report([first, second], rates, { timingExclusions: [annotation] }).time_saved).toBeNull();
  expect(() => report([first], rates, { timingExclusions: [{ ...annotation, operator: 'unknown' }] }))
    .toThrow('does not match a submitted task');
});

test('the session status uses saved order and timing exclusions without reporting answer content', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sara-operator-status-'));
  const path = join(dir, 'operator.jsonl');
  const [header, first] = session('participant', 0);
  const records = [
    { ...header, arms: bulkArms, tasks: ['correction', 'withdrawal'] },
    { ...first, investigation_wait_seconds: 0.4, answer: 'private answer' },
  ].map((row) => JSON.stringify(row)).join('\n');
  try {
    writeFileSync(path, records + '\n');
    writeFileSync(path + '.timing-exclusions.json', JSON.stringify([
      { task: 'correction', arm: 'sara', reason: 'assisted' },
    ]));
    writeFileSync(path + '.in-progress', '');
    const status = inspectOperatorLog(path);
    expect(status).toEqual({
      operator: 'participant', mode: 'human', order: 0, submitted: 1, total_tasks: 6,
      next: { task: 'correction', arm: 'rag' }, correct: 1, timing_exclusions: 1,
      comparable_human_pairs: 0, in_progress: true, locked: false,
    });
    expect(JSON.stringify(status)).not.toContain('private answer');
    writeFileSync(path, records);
    expect(() => inspectOperatorLog(path)).toThrow('incomplete last line');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('publishes aggregate readiness and suppresses incomplete human timing and private fields', () => {
  const first = session('private-id', 0);
  const result = report([first, session('unfinished-id', 1).slice(0, 1)], rates);
  expect(result.time_saved).toBeCloseTo(0.4);
  const summary = publicSummary(result);
  expect(summary.readiness).toEqual({ required_orders: 2, missing_completed_orders: [1],
    incomplete_sessions: 1, missing_primary_pairs: 1, incorrect_primary_pairs: 0, excluded_correct_primary_pairs: 0 });
  expect(summary.time_saved).toBeNull();
  expect(summary.decision).toBe('inconclusive');
  expect(summary.totals.sara).toEqual({ attempts: 1, correct: 1, missed_entries: 0, extra_entries: 0, invalid_evidence: 0 });
  expect(JSON.stringify(summary)).not.toMatch(/private-id|unfinished-id|active_seconds|rates/);
  first[1].timing_exclusion = 'operator_excluded';
  const excluded = publicSummary(report([first], rates));
  expect(excluded.readiness.excluded_correct_primary_pairs).toBe(1);
  expect(excluded.timed_correct_pairs).toBe(0);
  expect(publicSummary(report([session('a', 0), session('b', 1)], rates)).time_saved).toBeCloseTo(0.4);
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

test('treats bulk RAG as the primary control and requires all six human order groups', () => {
  const tasks = ['correction-many', 'withdrawal-many'];
  const sample = session('example', 0)[1];
  const logs = Array.from({ length: 6 }, (_, order) => [{
    study: 'b'.repeat(64), mode: 'human', operator: `p${order}`, order, tasks, arms: bulkArms,
  }, ...operatorPlan(tasks, bulkArms, order).map(({ task, arm }) => ({
    ...sample, task, arm, active_seconds: { sara: 60, rag: 100, rag_bulk: 75 }[arm],
    investigation_wait_seconds: 0.4,
  }))]);
  for (const task of tasks) {
    const orders = logs.map(([, ...rows]) => rows.filter((row) => row.task === task).map(({ arm }) => arm).join(','));
    expect(new Set(orders).size).toBe(6);
  }
  const result = report(logs, rates);
  expect(result.primary_comparator).toBe('rag_bulk');
  expect(result.decision).toBe('below_target');
  expect(result.time_saved).toBeCloseTo(0.2);
  expect(result.comparisons.rag.decision).toBe('met');
  expect(result.by_task['correction-many'].rag_bulk.investigation_wait_median_seconds).toBe(0.4);
  expect(report(logs.slice(0, 5), rates).decision).toBe('inconclusive');
  const wrong = logs[0].find(({ arm }) => arm === 'rag_bulk');
  wrong.checks = { ...wrong.checks, safe: false };
  wrong.invalid_evidence = 1;
  expect(report(logs, rates).decision).toBe('inconclusive');
  wrong.investigation_wait_seconds = 2;
  expect(() => report(logs, rates)).toThrow('Invalid investigation wait');
});
