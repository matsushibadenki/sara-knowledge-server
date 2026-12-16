import { expect, test } from 'bun:test';
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openHumanLog } from './g2-operator-log.js';

const header = { study: 'a'.repeat(64), mode: 'human', operator: 'sample', order: 0, tasks: ['correction'] };
const steps = ['sara', 'rag'].map((arm) => ({ task: { id: 'correction' }, arm }));
const first = { task: 'correction', arm: 'sara', active_seconds: 60 };

function withLog(testLog) {
  const dir = mkdtempSync(join(tmpdir(), 'g2-operator-log-'));
  try {
    testLog(join(dir, 'sample.jsonl'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('resumes at the next task and preserves the written prefix', () => withLog((path) => {
  let log = openHumanLog(path, header, steps);
  expect(() => openHumanLog(path, header, steps, { resume: true })).toThrow('EEXIST');
  expect(log.remaining).toEqual(steps);
  expect(log.begin()).toBe(false);
  log.append(first);
  log.close();
  const prefix = readFileSync(path, 'utf8');
  expect(() => openHumanLog(path, { ...header, order: 1 }, steps, { resume: true })).toThrow('does not match');
  log = openHumanLog(path, header, steps, { resume: true });
  expect(log.remaining).toEqual(steps.slice(1));
  expect(log.begin()).toBe(false);
  expect(() => log.append(first)).toThrow('Unexpected task');
  const second = { ...first, arm: 'rag' };
  log.append(second);
  log.close();
  expect(readFileSync(path, 'utf8')).toBe(prefix + JSON.stringify(second) + '\n');
  log = openHumanLog(path, header, steps, { resume: true });
  expect(log.remaining).toEqual([]);
  log.close();
}));

test('detects an interrupted task and rejects a partial JSONL tail', () => withLog((path) => {
  let log = openHumanLog(path, header, steps);
  expect(log.begin()).toBe(false);
  log.close();
  log = openHumanLog(path, header, steps, { resume: true });
  expect(log.remaining).toEqual(steps);
  expect(log.begin()).toBe(true);
  log.append({ ...first, timing_exclusion: 'restarted_task' });
  log.close();
  appendFileSync(path, '{');
  expect(() => openHumanLog(path, header, steps, { resume: true })).toThrow('incomplete last line');
  expect(readFileSync(path, 'utf8').endsWith('{')).toBe(true);
}));
