import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const arms = ['sara', 'rag'];
const checks = ['impact', 'current', 'previous', 'pre_index', 'safe'];
const fields = ['active_seconds', 'wait_seconds', 'actions', 'api_requests', 'sql_reads', 'invalid_evidence'];
const seed = 42;
const iterations = 10_000;
const threshold = 0.30;
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
const correct = (row) => checks.every((key) => row.checks[key]);

function taskResults(tasks, rows, mode) {
  return Object.fromEntries(tasks.map((task) => {
    const byArm = arms.map((arm) => {
      const group = rows.filter((row) => row.task === task && row.arm === arm);
      const wait = group.map((row) => row.wait_seconds).sort((a, b) => a - b);
      const middle = Math.floor(wait.length / 2);
      const median = wait.length % 2 ? wait[middle] : (wait[middle - 1] + wait[middle]) / 2;
      return [arm, {
        attempts: group.length,
        correct: group.filter(correct).length,
        active_seconds: mode === 'human' && group.length ? sum(group, 'active_seconds') : null,
        wait_median_seconds: wait.length ? median : null,
        ...Object.fromEntries(fields.slice(2).map((field) => [field, sum(group, field)])),
      }];
    });
    return [task, Object.fromEntries(byArm)];
  }));
}

function pairedInterval(totals) {
  let random = seed;
  const samples = [];
  for (let i = 0; i < iterations; i++) {
    let sara = 0;
    let rag = 0;
    for (let j = 0; j < totals.length; j++) {
      random = (Math.imul(1664525, random) + 1013904223) >>> 0;
      const sample = totals[Math.floor(random / 2 ** 32 * totals.length)];
      sara += sample.sara;
      rag += sample.rag;
    }
    samples.push(1 - sara / rag);
  }
  const ranked = samples.toSorted((a, b) => a - b);
  return [ranked[Math.ceil(0.025 * iterations) - 1], ranked[Math.ceil(0.975 * iterations) - 1]];
}

export function report(logs, rates) {
  assert(logs.length, 'Supply at least one session log');
  const { currency, labor_per_hour, stack_per_hour } = rates;
  assert(/^[A-Z]{3}$/.test(currency), 'Use a three-letter currency code');
  assert([labor_per_hour, stack_per_hour].every((rate) => Number.isFinite(rate) && rate >= 0), 'Use nonnegative hourly rates');

  const [{ study, mode, tasks }] = logs[0];
  assert(/^[a-f0-9]{64}$/.test(study) && ['human', 'smoke'].includes(mode), 'Invalid study header');
  assert(Array.isArray(tasks) && tasks.length && new Set(tasks).size === tasks.length
    && tasks.every((task) => typeof task === 'string' && task.length), 'Invalid task list');
  const operators = new Set();
  const pairs = [];
  const incomplete = [];
  const orders = new Set();
  const rows = [];
  for (const [header, ...session] of logs) {
    assert(header.study === study && header.mode === mode && JSON.stringify(header.tasks) === JSON.stringify(tasks),
      'Logs must use the same study, task list and measurement mode');
    assert(/^[a-zA-Z0-9_-]{1,64}$/.test(header.operator) && !operators.has(header.operator), 'Invalid or duplicate operator ID');
    assert(header.order === 0 || header.order === 1, 'Invalid study order');
    operators.add(header.operator);
    const plan = tasks.flatMap((task, index) => (
      ((header.order + index) % 2 ? ['rag', 'sara'] : arms).map((arm) => ({ task, arm }))
    ));
    assert(session.length <= plan.length, 'Unexpected repeated task');
    for (const [index, row] of session.entries()) {
      assert(row.task === plan[index].task && row.arm === plan[index].arm, 'Unexpected task or execution order');
      assert(fields.every((field) => Number.isFinite(row[field]) && row[field] >= 0)
        && row.active_seconds > 0 && fields.slice(2).every((field) => Number.isSafeInteger(row[field])),
      'Invalid timing or counters');
      assert(checks.every((key) => typeof row.checks?.[key] === 'boolean')
        && Array.isArray(row.missed) && Array.isArray(row.extra)
        && row.checks.impact === (row.missed.length === 0 && row.extra.length === 0)
        && row.checks.safe === (row.invalid_evidence === 0), 'Invalid correctness results');
      rows.push(row);
    }
    if (session.length < plan.length) incomplete.push(header.operator);
    else orders.add(header.order);
    for (let i = 0; i + 1 < session.length; i += 2) {
      pairs.push({ operator: header.operator, [session[i].arm]: session[i], [session[i + 1].arm]: session[i + 1] });
    }
  }

  const totals = Object.fromEntries(arms.map((arm) => {
    const group = rows.filter((row) => row.arm === arm);
    const active = mode === 'human' ? sum(group, 'active_seconds') : null;
    const labor = active === null ? null : active * labor_per_hour / 3600;
    const stack = ((active ?? 0) + sum(group, 'wait_seconds')) * stack_per_hour / 3600;
    const total = labor === null ? null : labor + stack;
    return [arm, { attempts: group.length, correct: group.filter(correct).length,
      check_failures: Object.fromEntries(checks.map((key) => [key, group.filter((row) => !row.checks[key]).length])),
      missed_entries: group.reduce((total, row) => total + row.missed.length, 0),
      extra_entries: group.reduce((total, row) => total + row.extra.length, 0),
      ...Object.fromEntries(fields.map((field) => [field, sum(group, field)])),
      active_seconds: active,
      cost: { labor, stack, model: 0, total,
        per_1000_attempts: group.length && total !== null ? total * 1000 / group.length : null },
    }];
  }));

  const matched = pairs.filter((pair) => correct(pair.sara) && correct(pair.rag));
  const comparable = mode === 'human' && incomplete.length === 0 && orders.size === 2 && matched.length === pairs.length;
  let timeSaved = null;
  let interval = null;
  if (mode === 'human' && matched.length) {
    timeSaved = 1 - sum(matched.map((pair) => pair.sara), 'active_seconds')
      / sum(matched.map((pair) => pair.rag), 'active_seconds');
    if (comparable) {
      const operatorTotals = Array.from(operators, (operator) => {
        const group = matched.filter((pair) => pair.operator === operator);
        return Object.fromEntries(arms.map((arm) => [arm, sum(group.map((pair) => pair[arm]), 'active_seconds')]));
      });
      interval = pairedInterval(operatorTotals);
    }
  }
  let decision = 'inconclusive';
  if (interval && interval[0] >= threshold) decision = 'met';
  if (interval && interval[1] < threshold) decision = 'below_target';
  return { study, mode, rates, operators: operators.size, orders: [...orders].sort(), incomplete_operators: incomplete,
    paired_tasks: pairs.length, correct_pairs: matched.length, totals, by_task: taskResults(tasks, rows, mode), time_saved: timeSaved,
    interval_95: interval, bootstrap: { unit: 'operator', seed, iterations }, threshold, decision };
}

if (import.meta.main) {
  const [ratePath, ...paths] = process.argv.slice(2);
  assert(ratePath && paths.length, 'Usage: bun scripts/g2-operator-report.js rates.json session.jsonl [session.jsonl …]');
  const rates = JSON.parse(readFileSync(ratePath, 'utf8'));
  const logs = paths.map((path) => readFileSync(path, 'utf8').trim().split('\n').map((line) => JSON.parse(line)));
  console.log(JSON.stringify(report(logs, rates), null, 2));
}
