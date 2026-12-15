import assert from 'node:assert/strict';
import { appendFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { test } from 'bun:test';
import { withWorkspaceFixture } from './support/workspace-fixture.js';
import { prepareWorkflow, study, tasks } from './support/g2-operator-workflow.js';

const integration = process.env.RUN_INTEGRATION === '1' ? test : test.skip;
const human = process.env.G2_OPERATOR_ID ? test : test.skip;
const armOrder = (order, taskIndex) => (order + taskIndex) % 2 ? ['rag', 'sara'] : ['sara', 'rag'];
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

async function runArm(task, arm, respond) {
  return withWorkspaceFixture(async (fixture) => {
    const workflow = await prepareWorkflow(fixture, task, arm);
    let wait = 0;
    let paused = 0;
    let actions = 0;
    const started = performance.now();
    let previous;
    for (;;) {
      const input = (await respond(previous, workflow)).trim();
      const command = input.split(/\s/, 1)[0];
      if (command === 'pause') {
        const stopped = performance.now();
        await respond('Paused. Press Enter to resume.', workflow);
        paused += performance.now() - stopped;
        previous = 'Resumed.';
        continue;
      }
      if (command === 'abort') throw new Error('Operator aborted the session');
      actions++;
      if (command === 'submit') {
        let answer;
        try { answer = JSON.parse(input.slice(command.length)); } catch { /* Allow the operator to fix the JSON. */ }
        if (!validAnswer(answer)) {
          previous = 'Invalid submission. Expected ' + answerFields.join(', ') + '.';
          continue;
        }
        const elapsed = performance.now() - started - paused;
        return { task: task.id, arm, actions, active_seconds: (elapsed - wait) / 1000, wait_seconds: wait / 1000,
          answer, ...workflow.score(answer) };
      }
      if (!Object.hasOwn(workflow.commands, command)) {
        previous = 'Commands: ' + [...Object.keys(workflow.commands), 'submit', 'pause', 'abort'].join(', ');
        continue;
      }
      const begin = performance.now();
      previous = await workflow.commands[command]();
      wait += performance.now() - begin;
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
    if (arm === 'rag') affected.push(...result
      .filter(({ pins }) => pins.some(({ snapshot }) => affected.includes(snapshot))).map(({ entry }) => entry));
    return 'submit ' + JSON.stringify({ affected, current: current?.excerpt ?? null,
      current_revision: current?.source_revision ?? null, previous: history.excerpt,
      previous_revision: history.source_revision, citation: history.citation });
  });
}

function writeLog(path, header) {
  writeFileSync(path, JSON.stringify(header) + '\n', { flag: 'wx', mode: 0o600 });
  return (row) => appendFileSync(path, JSON.stringify(row) + '\n');
}

integration('G2 operator comparison reproduces correct correction and withdrawal journeys', async () => {
  const samples = [];
  const order = Number(process.env.G2_OPERATOR_ORDER ?? '0');
  assert(order === 0 || order === 1, 'Set G2_OPERATOR_ORDER to 0 or 1');
  for (const [index, task] of tasks.entries()) {
    for (const arm of armOrder(order, index)) {
      const row = await rehearse(task, arm);
      assert(Object.values(row.checks).every(Boolean), JSON.stringify(row));
      assert.equal(row.invalid_evidence, 0);
      samples.push(row);
    }
  }
  const path = process.env.G2_OPERATOR_SMOKE_LOG;
  if (path) {
    const operator = process.env.G2_OPERATOR_SMOKE_ID ?? 'automation';
    assert(/^[a-zA-Z0-9_-]{1,64}$/.test(operator), 'Invalid G2_OPERATOR_SMOKE_ID');
    const log = writeLog(path, { study, operator, mode: 'smoke', order, tasks: tasks.map(({ id }) => id) });
    samples.forEach(log);
  }
  console.log(JSON.stringify({ g2_operator_smoke: samples.map(({ answer, ...metrics }) => metrics) }));
}, 120_000);

human('G2 operator records a timed paired session', async () => {
  assert(stdin.isTTY && stdout.isTTY, 'Run the timed session in an interactive terminal');
  const { G2_OPERATOR_ID: operator, G2_OPERATOR_LOG: path, G2_OPERATOR_ORDER: group } = process.env;
  assert(path && /^[a-zA-Z0-9_-]{1,64}$/.test(operator) && ['0', '1'].includes(group),
    'Set G2_OPERATOR_LOG, G2_OPERATOR_ID (pseudonym) and G2_OPERATOR_ORDER (0 or 1)');
  const order = Number(group);
  const log = writeLog(path, { study, operator, mode: 'human', order, tasks: tasks.map(({ id }) => id) });
  const terminal = createInterface({ input: stdin, output: stdout });
  terminal.on('SIGINT', () => terminal.close());
  try {
    for (const [index, task] of tasks.entries()) {
      for (const arm of armOrder(order, index)) {
        await terminal.question(`\n${task.id} · ${arm.toUpperCase()} · Enter to show the notice when ready. `);
        const row = await runArm(task, arm, async (previous, { commands, sourceUrl }) => {
          if (previous === undefined) {
            console.log(task.notice, '\nSource:', sourceUrl);
            console.log('Apply the notice, search before indexing, publish a replacement if requested, then search again.');
            console.log('Report affected entry labels, current and previous passages and revisions, and the earlier citation URL.');
            console.log('Commands:', [...Object.keys(commands), 'pause', 'abort'].join(', '));
            console.log('submit {"affected":["1"],"current":null,"current_revision":null,"previous":"text","previous_revision":1,"citation":"url"}');
          } else console.log(JSON.stringify(previous, null, 2));
          return terminal.question('> ');
        });
        log(row);
        console.log('Submission recorded.');
      }
    }
  } finally { terminal.close(); }
}, 3_600_000);
