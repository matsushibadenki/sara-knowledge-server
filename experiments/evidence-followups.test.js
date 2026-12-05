import { expect, test } from 'bun:test';
import { acknowledgeFollowup, planFollowups } from './evidence-followups.js';

const initial = { cursor: 0, pending: [] };
const dependents = new Map([['a', ['closed']], ['b', ['other']]]);
const event = (sequence, source, reason) => ({ sequence, source, reason });

test('retains work until acknowledged and resumes without replaying completed work', () => {
  const events = [event(1, 'a', 'correction'), event(2, 'b', 'withdrawal')];
  const first = planFollowups(initial, events, dependents, 1);
  expect(first.stop).toBe('budget_exhausted');
  expect(first.ready.map(({ topic }) => topic)).toEqual(['other']);
  const saved = JSON.parse(JSON.stringify(first.checkpoint));
  expect(planFollowups(saved, events, dependents, 1).ready).toEqual(first.ready);
  const next = planFollowups(acknowledgeFollowup(saved, first.ready[0]), events, dependents, 1);
  expect(next.stop).toBe('within_budget');
  expect(next.ready.map(({ topic }) => topic)).toEqual(['closed']);
  expect(planFollowups(acknowledgeFollowup(next.checkpoint, next.ready[0]), events, dependents, 1).ready).toEqual([]);
});

test('an older acknowledgement cannot discard a newer change for the same topic', () => {
  const first = planFollowups(initial, [event(1, 'a', 'withdrawal')], dependents, 1);
  const newer = planFollowups(first.checkpoint, [event(2, 'a', 'conflict')], dependents, 0);
  expect(newer.ready).toEqual([]);
  expect(newer.stop).toBe('budget_exhausted');
  expect(acknowledgeFollowup(newer.checkpoint, first.ready[0]).pending).toMatchObject([
    { topic: 'closed', sequence: 2, reason: 'withdrawal' },
  ]);
});

test('rejects missing events without advancing the checkpoint', () => {
  expect(() => planFollowups(initial, [event(2, 'a', 'correction')], dependents, 1)).toThrow('has a gap');
  expect(initial).toEqual({ cursor: 0, pending: [] });
});
