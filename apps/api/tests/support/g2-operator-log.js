import assert from 'node:assert/strict';
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

export function openHumanLog(path, header, steps, { resume = false } = {}) {
  const lockPath = path + '.lock';
  const markerPath = path + '.in-progress';
  const lock = openSync(lockPath, 'wx', 0o600);
  function close() {
    closeSync(lock);
    unlinkSync(lockPath);
  }
  let index = 0;
  function verifyStep(row, stepIndex) {
    const step = steps[stepIndex];
    assert(step && row.task === step.task.id && row.arm === step.arm, 'Unexpected task or execution order in participant log');
  }
  try {
    writeFileSync(lock, String(process.pid) + '\n');
    if (resume) {
      const saved = readFileSync(path, 'utf8');
      assert(saved.endsWith('\n'), 'Participant log has an incomplete last line');
      const [prior, ...rows] = saved.slice(0, -1).split('\n').map((line) => JSON.parse(line));
      assert.deepEqual(prior, header, 'Participant log does not match the selected study and operator');
      rows.forEach(verifyStep);
      index = rows.length;
    } else {
      writeFileSync(path, JSON.stringify(header) + '\n', { flag: 'wx', mode: 0o600 });
    }
    let alreadyStarted = false;
    if (existsSync(markerPath)) {
      const marker = JSON.parse(readFileSync(markerPath, 'utf8'));
      assert(resume && (marker.index === index || marker.index === index - 1), 'In-progress task does not match the saved log');
      verifyStep(marker, marker.index);
      if (marker.index === index) alreadyStarted = true;
      else unlinkSync(markerPath);
    }
    return {
      remaining: steps.slice(index),
      begin() {
        if (alreadyStarted) return true;
        const { task, arm } = steps[index];
        writeFileSync(markerPath, JSON.stringify({ index, task: task.id, arm }) + '\n', { flag: 'wx', mode: 0o600, flush: true });
        return false;
      },
      append(row) {
        verifyStep(row, index);
        appendFileSync(path, JSON.stringify(row) + '\n', { flush: true });
        unlinkSync(markerPath);
        alreadyStarted = false;
        index++;
      },
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}
