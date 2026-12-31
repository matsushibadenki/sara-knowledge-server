import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bulkArms, operatorPlan, orderCount, pairArms } from '../apps/api/tests/support/g2-operator-plan.js';

const checks = ['impact', 'current', 'previous', 'pre_index', 'safe'];
const fields = ['active_seconds', 'wait_seconds', 'actions', 'api_requests', 'sql_reads', 'invalid_evidence'];
const seed = 42;
const iterations = 10_000;
const threshold = 0.30;
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
const correct = (row) => checks.every((key) => row.checks[key]);
const timed = (row) => !row.timing_exclusion;
const timingKey = (operator, task, arm) => JSON.stringify([operator, task, arm]);

function timeTotals(group, mode) {
  const eligible = group.filter(timed);
  return {
    timed_attempts: mode === 'human' ? eligible.length : 0,
    raw_active_seconds: mode === 'human' && group.length ? sum(group, 'active_seconds') : null,
    active_seconds: mode === 'human' && eligible.length ? sum(eligible, 'active_seconds') : null,
  };
}

function median(values) {
  if (!values.length) return null;
  const ordered = values.toSorted((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2;
}

function taskResults(tasks, arms, rows, mode) {
  return Object.fromEntries(tasks.map((task) => {
    const byArm = arms.map((arm) => {
      const group = rows.filter((row) => row.task === task && row.arm === arm);
      const investigation = group.map((row) => row.investigation_wait_seconds);
      return [arm, {
        attempts: group.length,
        correct: group.filter(correct).length,
        ...timeTotals(group, mode),
        wait_median_seconds: median(group.map((row) => row.wait_seconds)),
        investigation_wait_median_seconds: investigation.every((value) => value !== undefined) ? median(investigation) : null,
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

function compare(sessions, comparator, comparable) {
  const pairs = sessions.flatMap(({ operator, rows }) => Array.from(Map.groupBy(rows, (row) => row.task).values())
    .flatMap((taskRows) => {
      const sara = taskRows.find(({ arm }) => arm === 'sara');
      const rag = taskRows.find(({ arm }) => arm === comparator);
      return sara && rag ? [{ operator, sara, rag }] : [];
    }));
  const matched = pairs.filter(({ sara, rag }) => correct(sara) && correct(rag));
  const timedPairs = comparable.mode === 'human' ? matched.filter(({ sara, rag }) => timed(sara) && timed(rag)) : [];
  let timeSaved = null;
  let interval = null;
  if (timedPairs.length) {
    timeSaved = 1 - sum(timedPairs.map((pair) => pair.sara), 'active_seconds')
      / sum(timedPairs.map((pair) => pair.rag), 'active_seconds');
    if (comparable.complete && timedPairs.length === pairs.length) {
      const operatorTotals = Array.from(Map.groupBy(timedPairs, (pair) => pair.operator).values(), (group) =>
        Object.fromEntries(['sara', 'rag'].map((arm) => [arm, sum(group.map((pair) => pair[arm]), 'active_seconds')])));
      interval = pairedInterval(operatorTotals);
    }
  }
  let decision = 'inconclusive';
  if (interval && interval[0] >= threshold) decision = 'met';
  if (interval && interval[1] < threshold) decision = 'below_target';
  return { paired_tasks: pairs.length, correct_pairs: matched.length,
    timed_correct_pairs: timedPairs.length,
    time_saved: timeSaved, interval_95: interval, decision };
}

export function report(logs, rates, { timingExclusions = [] } = {}) {
  assert(logs.length, 'Supply at least one session log');
  const { currency, labor_per_hour, stack_per_hour } = rates;
  assert(/^[A-Z]{3}$/.test(currency), 'Use a three-letter currency code');
  assert([labor_per_hour, stack_per_hour].every((rate) => Number.isFinite(rate) && rate >= 0), 'Use nonnegative hourly rates');

  const [{ study, mode, tasks, arms = pairArms }] = logs[0];
  assert([pairArms, bulkArms].some((set) => JSON.stringify(set) === JSON.stringify(arms)), 'Invalid comparison arms');
  assert(/^[a-f0-9]{64}$/.test(study) && ['human', 'smoke'].includes(mode), 'Invalid study header');
  assert(Array.isArray(tasks) && tasks.length && new Set(tasks).size === tasks.length
    && tasks.every((task) => typeof task === 'string' && task.length), 'Invalid task list');
  const operators = new Set();
  const annotations = new Map();
  for (const { study: annotatedStudy, operator, task, arm, reason } of timingExclusions) {
    const key = timingKey(operator, task, arm);
    assert(mode === 'human' && annotatedStudy === study && !annotations.has(key)
      && typeof reason === 'string' && reason.trim(), 'Invalid or duplicate timing exclusion');
    annotations.set(key, reason.trim());
  }
  const exclusions = [];
  const sessions = [];
  const incomplete = [];
  const orders = new Set();
  const rows = [];
  for (const [header, ...session] of logs) {
    assert(header.study === study && header.mode === mode && JSON.stringify(header.tasks) === JSON.stringify(tasks)
      && JSON.stringify(header.arms ?? pairArms) === JSON.stringify(arms),
    'Logs must use the same study, task list, comparison arms and measurement mode');
    assert(/^[a-zA-Z0-9_-]{1,64}$/.test(header.operator) && !operators.has(header.operator), 'Invalid or duplicate operator ID');
    assert(Number.isInteger(header.order) && header.order >= 0 && header.order < orderCount(arms), 'Invalid study order');
    operators.add(header.operator);
    const plan = operatorPlan(tasks, arms, header.order);
    assert(session.length <= plan.length, 'Unexpected repeated task');
    const scored = session.map((row, index) => {
      assert(row.task === plan[index].task && row.arm === plan[index].arm, 'Unexpected task or execution order');
      assert(fields.every((field) => Number.isFinite(row[field]) && row[field] >= 0)
        && row.active_seconds > 0 && fields.slice(2).every((field) => Number.isSafeInteger(row[field])),
      'Invalid timing or counters');
      const investigation = row.investigation_wait_seconds;
      assert(investigation === undefined ? arms.length === 2
        : Number.isFinite(investigation) && investigation >= 0 && investigation <= row.wait_seconds,
      'Invalid investigation wait');
      assert(checks.every((key) => typeof row.checks?.[key] === 'boolean')
        && Array.isArray(row.missed) && Array.isArray(row.extra)
        && row.checks.impact === (row.missed.length === 0 && row.extra.length === 0)
        && row.checks.safe === (row.invalid_evidence === 0), 'Invalid correctness results');
      assert(row.timing_exclusion === undefined ||
        (mode === 'human' && ['operator_excluded', 'restarted_task'].includes(row.timing_exclusion)), 'Invalid timing exclusion in log');
      const key = timingKey(header.operator, row.task, row.arm);
      const reason = annotations.get(key) ?? row.timing_exclusion;
      annotations.delete(key);
      const result = reason ? { ...row, timing_exclusion: reason } : row;
      if (reason) exclusions.push({ operator: header.operator, task: row.task, arm: row.arm, reason });
      rows.push(result);
      return result;
    });
    if (session.length < plan.length) incomplete.push(header.operator);
    else orders.add(header.order);
    sessions.push({ operator: header.operator, rows: scored });
  }
  assert(annotations.size === 0, 'Timing exclusion does not match a submitted task');

  const totals = Object.fromEntries(arms.map((arm) => {
    const group = rows.filter((row) => row.arm === arm);
    const time = timeTotals(group, mode);
    const missingHumanTime = mode === 'human' && time.timed_attempts !== group.length;
    const labor = time.active_seconds === null || missingHumanTime ? null : time.active_seconds * labor_per_hour / 3600;
    const stack = missingHumanTime ? null : ((time.active_seconds ?? 0) + sum(group, 'wait_seconds')) * stack_per_hour / 3600;
    const total = labor === null ? null : labor + stack;
    return [arm, { attempts: group.length, correct: group.filter(correct).length,
      check_failures: Object.fromEntries(checks.map((key) => [key, group.filter((row) => !row.checks[key]).length])),
      missed_entries: group.reduce((total, row) => total + row.missed.length, 0),
      extra_entries: group.reduce((total, row) => total + row.extra.length, 0),
      ...Object.fromEntries(fields.map((field) => [field, sum(group, field)])),
      ...time,
      cost: { labor, stack, model: 0, total,
        per_1000_attempts: group.length && total !== null ? total * 1000 / group.length : null },
    }];
  }));

  const comparable = { mode, complete: incomplete.length === 0 && orders.size === orderCount(arms) };
  const comparisons = Object.fromEntries(arms.slice(1).map((arm) => [arm, compare(sessions, arm, comparable)]));
  const primary = arms.at(-1);
  const primaryPairs = comparisons[primary];
  const requiredOrders = Array.from({ length: orderCount(arms) }, (_, index) => index);
  const readiness = {
    required_orders: requiredOrders.length,
    missing_completed_orders: requiredOrders.filter((order) => !orders.has(order)),
    incomplete_sessions: incomplete.length,
    missing_primary_pairs: sessions.length * tasks.length - primaryPairs.paired_tasks,
    incorrect_primary_pairs: primaryPairs.paired_tasks - primaryPairs.correct_pairs,
    excluded_correct_primary_pairs: mode === 'human' ? primaryPairs.correct_pairs - primaryPairs.timed_correct_pairs : 0,
  };
  return { study, mode, rates, operators: operators.size, orders: [...orders].sort(), incomplete_operators: incomplete,
    readiness, timing_exclusions: exclusions,
    totals, by_task: taskResults(tasks, arms, rows, mode),
    ...primaryPairs, primary_comparator: primary, comparisons,
    bootstrap: { unit: 'operator', seed, iterations }, threshold };
}

export function publicSummary(result) {
  const { study, mode, operators, readiness, primary_comparator, totals, paired_tasks, correct_pairs,
    timed_correct_pairs, interval_95, threshold, decision, bootstrap } = result;
  return {
    study, mode, operators, readiness, primary_comparator, paired_tasks, correct_pairs, timed_correct_pairs,
    time_saved: interval_95 === null ? null : result.time_saved,
    interval_95, threshold, decision, bootstrap,
    totals: Object.fromEntries(Object.entries(totals).map(([arm, group]) => [arm, {
      attempts: group.attempts, correct: group.correct, missed_entries: group.missed_entries,
      extra_entries: group.extra_entries, invalid_evidence: group.invalid_evidence,
    }])),
  };
}

export function readOperatorLogs(paths, { requireCompleteLines = false } = {}) {
  const logs = paths.map((path) => {
    const contents = readFileSync(path, 'utf8');
    if (requireCompleteLines) assert(contents.endsWith('\n'), 'Participant log has an incomplete last line');
    return contents.trim().split('\n').map((line) => JSON.parse(line));
  });
  const timingExclusions = paths.flatMap((path, index) => {
    let contents;
    try {
      contents = readFileSync(path + '.timing-exclusions.json', 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
    const [{ study, operator }] = logs[index];
    return JSON.parse(contents).map(({ task, arm, reason }) => ({ study, operator, task, arm, reason }));
  });
  return { logs, timingExclusions };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const publish = args[0] === '--public-summary';
  const [ratePath, ...paths] = publish ? args.slice(1) : args;
  assert(ratePath && paths.length, 'Usage: bun scripts/g2-operator-report.js [--public-summary] rates.json session.jsonl [session.jsonl …]');
  const rates = JSON.parse(readFileSync(ratePath, 'utf8'));
  const { logs, timingExclusions } = readOperatorLogs(paths);
  const result = report(logs, rates, { timingExclusions });
  console.log(JSON.stringify(publish ? publicSummary(result) : result, null, 2));
}
