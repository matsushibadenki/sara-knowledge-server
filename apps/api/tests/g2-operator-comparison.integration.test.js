import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { test } from 'bun:test';
import { decodeJwt } from 'jose';
import { withWorkspaceFixture } from './support/workspace-fixture.js';
import { openHumanLog } from './support/g2-operator-log.js';
import { prepareWorkflow, study, tasks } from './support/g2-operator-workflow.js';
import { bulkArms, operatorPlan, orderCount, pairArms } from './support/g2-operator-plan.js';

const integration = process.env.RUN_INTEGRATION === '1' ? test : test.skip;
const human = process.env.G2_OPERATOR_ID ? test : test.skip;
const paired = { study, tasks, arms: pairArms };
const bulkTasks = tasks.filter(({ groups }) => groups === 12);
const bulk = {
  tasks: bulkTasks,
  arms: bulkArms,
  study: createHash('sha256').update(JSON.stringify({
    study, bulkLedgerVersion: 1,
    plans: Array.from({ length: orderCount(bulkArms) }, (_, order) =>
      operatorPlan(bulkTasks.map(({ id }) => id), bulkArms, order)),
  })).digest('hex'),
};
const suite = process.env.G2_OPERATOR_SUITE;
assert(suite === undefined || suite === 'bulk-ledger', 'G2_OPERATOR_SUITE must be bulk-ledger when set');
const answerFields = ['affected', 'current', 'current_revision', 'previous', 'previous_revision', 'citation'];

function validAnswer(answer) {
  return answer && answerFields.every((field) => Object.hasOwn(answer, field))
    && Array.isArray(answer.affected) && answer.affected.every((entry) => typeof entry === 'string')
    && new Set(answer.affected).size === answer.affected.length
    && (answer.current === null || typeof answer.current === 'string')
    && (answer.current_revision === null || Number.isInteger(answer.current_revision))
    && typeof answer.previous === 'string' && Number.isInteger(answer.previous_revision)
    && typeof answer.citation === 'string';
}

function revisionInput(value) {
  if (value === '') return null;
  return /^\d+$/.test(value) ? Number(value) : NaN;
}

async function guidedAnswer(read) {
  const labels = await read('Affected labels / 影響先の番号 / 受影响编号 (space or comma separated)');
  const current = await read('Current passage / 新版の本文 / 当前段落 (blank when withdrawn)');
  const currentRevision = await read('Current revision / 新版の版番号 / 当前版本号 (blank when withdrawn)');
  const previous = await read('Historical passage / 旧版の本文 / 历史段落');
  const previousRevision = await read('Historical revision / 旧版の版番号 / 历史版本号');
  const citation = await read('Historical citation URL / 旧版のURL / 历史引用 URL');
  return {
    affected: labels.split(/[\s,]+/u).filter(Boolean), current: current || null,
    current_revision: revisionInput(currentRevision), previous,
    previous_revision: revisionInput(previousRevision), citation,
  };
}

async function runArm(task, arm, respond, { verifyLedger = false, startAttempt } = {}) {
  return withWorkspaceFixture(async (fixture) => {
    const workflow = await prepareWorkflow(fixture, task, arm);
    let wait = 0;
    let investigationWait = 0;
    let paused = 0;
    let actions = 0;
    let timingExclusion = startAttempt?.() ? 'restarted_task' : null;
    const started = performance.now();
    async function read(display) {
      for (;;) {
        const input = (await respond(display, workflow)).trim();
        if (input === 'abort') throw new Error('Operator aborted the session');
        if (input === 'exclude-time') {
          timingExclusion ??= 'operator_excluded';
          display = typeof display === 'string'
            ? 'Timing excluded. ' + display
            : 'Timing excluded. Continue the task.';
          continue;
        }
        if (input !== 'pause') return input;
        const stopped = performance.now();
        await respond('Paused. Press Enter to resume.', workflow);
        paused += performance.now() - stopped;
        if (typeof display !== 'string') display = 'Resumed.';
      }
    }
    let previous;
    for (;;) {
      const input = await read(previous);
      const command = input.split(/\s/, 1)[0];
      actions++;
      if (command === 'submit') {
        let answer;
        if (input === 'submit') {
          answer = await guidedAnswer(read);
        } else {
          try { answer = JSON.parse(input.slice(command.length)); } catch { /* Allow the operator to fix the JSON. */ }
        }
        if (!validAnswer(answer)) {
          previous = 'Invalid submission. Expected ' + answerFields.join(', ') + '.';
          continue;
        }
        const elapsed = performance.now() - started - paused;
        const observation = { task: task.id, arm, actions, active_seconds: (elapsed - wait) / 1000, wait_seconds: wait / 1000,
          investigation_wait_seconds: investigationWait / 1000,
          ...(timingExclusion && { timing_exclusion: timingExclusion }),
          answer, ...workflow.score(answer) };
        if (verifyLedger) await workflow.verifyBulkLedger();
        return observation;
      }
      if (!Object.hasOwn(workflow.commands, command)) {
        previous = 'Commands: ' + [...Object.keys(workflow.commands), 'submit', 'pause', 'exclude-time', 'abort'].join(', ');
        continue;
      }
      const begin = performance.now();
      previous = await workflow.commands[command]();
      const commandWait = performance.now() - begin;
      wait += commandWait;
      if (command === 'ledger' || command === 'impact') investigationWait += commandWait;
    }
  });
}

async function rehearse(task, arm) {
  const steps = ['change', 'search', ...(task.replacement ? ['publish', 'search'] : []), 'history',
    arm === 'sara' ? 'impact' : 'ledger'];
  let current;
  let history;
  let step = 0;
  return runArm(task, arm, async (result, workflow) => {
    const last = steps[step - 1];
    if (last === 'search') current = result.find(({ source_url }) => source_url === workflow.sourceUrl);
    if (last === 'history') history = result;
    if (step < steps.length) return steps[step++];
    const affected = arm === 'sara' ? result.map(({ entry }) => entry) : result
      .filter(({ pins }) => pins.some(({ source, source_revision }) => source === workflow.sourceUrl && source_revision === 1))
      .map(({ entry }) => entry);
    if (arm !== 'sara') affected.push(...result
      .filter(({ pins }) => pins.some(({ snapshot }) => affected.includes(snapshot))).map(({ entry }) => entry));
    return 'submit ' + JSON.stringify({ affected, current: current?.excerpt ?? null,
      current_revision: current?.source_revision ?? null, previous: history.excerpt,
      previous_revision: history.source_revision, citation: history.citation });
  }, { verifyLedger: arm === 'rag_bulk' });
}

function writeLog(path, header) {
  writeFileSync(path, JSON.stringify(header) + '\n', { flag: 'wx', mode: 0o600 });
  return (row) => appendFileSync(path, JSON.stringify(row) + '\n');
}

function sessionPlan(config, rawOrder) {
  const order = Number(rawOrder);
  assert(/^\d+$/.test(rawOrder) && order < orderCount(config.arms), 'Invalid G2_OPERATOR_ORDER for the selected study');
  const taskIds = config.tasks.map(({ id }) => id);
  const header = {
    study: config.study, order, tasks: taskIds,
    ...(config.arms.length === 3 && { arms: config.arms }),
  };
  const steps = operatorPlan(taskIds, config.arms, order)
    .map(({ task, arm }) => ({ task: config.tasks.find(({ id }) => id === task), arm }));
  return { header, steps };
}

async function runSmoke(config, path) {
  const samples = [];
  const { header, steps } = sessionPlan(config, process.env.G2_OPERATOR_ORDER ?? '0');
  for (const { task, arm } of steps) {
    const row = await rehearse(task, arm);
    assert(Object.values(row.checks).every(Boolean), JSON.stringify(row));
    assert.equal(row.invalid_evidence, 0);
    samples.push(row);
  }
  if (path) {
    const operator = process.env.G2_OPERATOR_SMOKE_ID ?? 'automation';
    assert(/^[a-zA-Z0-9_-]{1,64}$/.test(operator), 'Invalid G2_OPERATOR_SMOKE_ID');
    const log = writeLog(path, { ...header, operator, mode: 'smoke' });
    samples.forEach(log);
  }
  console.log(JSON.stringify({ g2_operator_smoke: samples.map(({ answer, ...metrics }) => metrics) }));
}

(suite ? test.skip : integration)('G2 operator comparison reproduces correct correction and withdrawal journeys',
  () => runSmoke(paired, process.env.G2_OPERATOR_SMOKE_LOG), 120_000);
integration('G2 operator comparison compares the bulk ledger on both 108-entry tasks',
  () => runSmoke(bulk, suite ? process.env.G2_OPERATOR_SMOKE_LOG : undefined), 120_000);

integration('G2 timed operator roles reissue expired fixture credentials', async () => {
  await withWorkspaceFixture(async ({ roleSession, request }) => {
    const previous = process.env.JWT_ACCESS_EXPIRES_IN;
    try {
      process.env.JWT_ACCESS_EXPIRES_IN = '2s';
      const viewer = await roleSession('viewer');
      const headers = await viewer();
      const initial = decodeJwt(headers.Authorization.slice(7));
      await Bun.sleep(Math.max(0, initial.exp * 1000 - Date.now()) + 50);
      assert.equal((await request('/api/v1/sources', { headers })).response.status, 401);
      const renewed = await viewer();
      assert.equal(decodeJwt(renewed.Authorization.slice(7)).sub, initial.sub);
      assert.equal((await request('/api/v1/sources', { headers: renewed })).response.status, 200);
    } finally {
      if (previous === undefined) delete process.env.JWT_ACCESS_EXPIRES_IN;
      else process.env.JWT_ACCESS_EXPIRES_IN = previous;
    }
  });
}, 20_000);

human('G2 operator records a timed paired session', async () => {
  assert(stdin.isTTY && stdout.isTTY, 'Run the timed session in an interactive terminal');
  const { G2_OPERATOR_ID: operator, G2_OPERATOR_LOG: path, G2_OPERATOR_ORDER: group } = process.env;
  assert(path && /^[a-zA-Z0-9_-]{1,64}$/.test(operator), 'Set G2_OPERATOR_LOG and G2_OPERATOR_ID (pseudonym)');
  const { header, steps } = sessionPlan(suite ? bulk : paired, group);
  const log = openHumanLog(path, { ...header, operator, mode: 'human' }, steps,
    { resume: process.env.G2_OPERATOR_RESUME === '1' });
  const terminal = createInterface({ input: stdin, output: stdout });
  const stop = new AbortController();
  terminal.on('SIGINT', () => stop.abort());
  terminal.on('close', () => stop.abort());
  const question = (prompt) => terminal.question(prompt, { signal: stop.signal });
  try {
    for (const { task, arm } of log.remaining) {
      await question(`\n${task.id} · ${arm.toUpperCase()} · Enter to show the notice when ready. `);
      const row = await runArm(task, arm, async (previous, { commands, sourceUrl }) => {
        if (previous === undefined) {
          console.log(task.notice, '\nSource:', sourceUrl);
          console.log('Apply the notice, search before indexing, publish a replacement if requested, then search again.');
          console.log('Report affected entry labels, current and previous passages and revisions, and the earlier citation URL.');
          console.log('Commands:', [...Object.keys(commands), 'submit', 'pause', 'exclude-time', 'abort'].join(', '));
          console.log('Type submit to answer one field at a time. / submit で項目ごとに入力。 / 输入 submit 逐项填写。');
          console.log('Use exclude-time after untracked waiting or help. / 待ちや支援が混じったら exclude-time。 / 有未计等待或协助时输入 exclude-time。');
        } else if (Array.isArray(previous)) {
          for (const entry of previous) console.log(JSON.stringify(entry));
          if (!previous.length) console.log('[]');
        } else console.log(JSON.stringify(previous, null, 2));
        return question('> ');
      }, {
        startAttempt() {
          const restarted = log.begin();
          if (restarted) console.log('Interrupted task restarted. Timing excluded. / 中断した課題を再実行。時間比較から除外します。 / 重做中断的任务，时间不纳入比较。');
          return restarted;
        },
      });
      log.append(row);
      console.log('Submission recorded.');
    }
  } catch (error) {
    if (!stop.signal.aborted || error.name !== 'AbortError') throw error;
    console.log('Session stopped. Saved submissions are retained. / 中断しました。提出済みの記録は保持されます。 / 会话已停止，已提交记录保留。');
  } finally {
    terminal.close();
    log.close();
  }
}, 3_600_000);
