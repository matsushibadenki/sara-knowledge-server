// Offline planner. Input events represent trusted evidence changes, not model text.
import assert from 'node:assert/strict';

const priority = { withdrawal: 0, conflict: 1, correction: 2 };

export function planFollowups(checkpoint, events, dependents, budget) {
  if (!Number.isSafeInteger(budget) || budget < 0) throw new RangeError('Invalid follow-up budget');
  let cursor = checkpoint.cursor;
  const pending = new Map(checkpoint.pending.map((task) => [task.topic, task]));
  for (const { sequence, source, reason } of events) {
    if (!Number.isSafeInteger(sequence) || sequence < 1 || !Object.hasOwn(priority, reason)) {
      throw new Error('Invalid evidence change event');
    }
    if (sequence <= cursor) continue;
    if (sequence !== cursor + 1) throw new Error('Evidence change feed has a gap');
    cursor = sequence;
    for (const topic of dependents.get(source) ?? []) {
      const previous = pending.get(topic);
      pending.set(topic, {
        topic, sequence,
        reason: previous && priority[previous.reason] < priority[reason] ? previous.reason : reason,
        firstSequence: previous?.firstSequence ?? sequence,
      });
    }
  }
  const ranked = [...pending.values()].sort((a, b) =>
    priority[a.reason] - priority[b.reason] || a.firstSequence - b.firstSequence ||
    (a.topic < b.topic ? -1 : Number(a.topic > b.topic)));
  const ready = ranked.slice(0, budget);
  return {
    ready, stop: ranked.length > budget ? 'budget_exhausted' : 'within_budget',
    // Keep dispatched work pending until the caller explicitly acknowledges it.
    checkpoint: { cursor, pending: ranked },
  };
}

export function acknowledgeFollowup(checkpoint, { topic, sequence }) {
  return { ...checkpoint, pending: checkpoint.pending.filter((task) =>
    task.topic !== topic || task.sequence !== sequence) };
}

if (import.meta.main) {
  const topics = Array.from({ length: 100 }, (_, i) => `question-${i}`);
  const dependents = new Map([['manual', topics.slice(0, 2)], ['policy', topics.slice(1, 3)]]);
  const changes = [
    { sequence: 1, source: 'manual', reason: 'correction' },
    { sequence: 2, source: 'policy', reason: 'conflict' },
    { sequence: 3, source: 'manual', reason: 'withdrawal' },
  ];
  const initial = { cursor: 0, pending: [] };
  const first = planFollowups(initial, changes, dependents, 2);
  const saved = first.ready.reduce(acknowledgeFollowup, first.checkpoint);
  const resumed = planFollowups(JSON.parse(JSON.stringify(saved)), changes, dependents, 2);
  const selected = [...first.ready, ...resumed.ready].map(({ topic }) => topic);
  const expected = topics.filter((topic) => changes.some(({ source }) => dependents.get(source)?.includes(topic)));
  assert.deepEqual(selected.toSorted(), expected.toSorted());
  console.log(JSON.stringify({
    baselineTopics: topics.length, selected, batches: [first.stop, resumed.stop],
  }, null, 2));
}
