import { expect, test } from 'bun:test';
import { discoverDurationProcedure } from '../../src/services/duration-procedure.js';

const titles = [
  { title: 'Service `worker.readTimeout`', procedure_id: 'read' },
  { title: 'Service `worker.writeTimeout`', procedure_id: 'write' },
];

test('derives procedure candidates from unfamiliar technical titles across languages', () => {
  for (const question of [
    'What is the default worker read timeout in seconds?',
    'worker.readTimeout は既定で何秒ですか？',
    '默认的 worker_read_timeout 会等多久？',
  ]) expect(discoverDurationProcedure(question, titles)).toEqual({ id: 'read', operator: 'exact', reason: null });
});

test('does not resolve partial fields, uncertain scopes or incompatible intents', () => {
  for (const question of ['What is the default read timeout?', 'What is the default task.worker.readTimeout?',
    'What is the default worker.readTimeoutExtra?', 'What is worker.readTimeout used for?']) {
    expect(discoverDurationProcedure(question, titles)).toEqual({ id: null, reason: 'unresolved_procedure' });
  }
  for (const question of ['Which is the default worker.readTimeout or worker.writeTimeout?',
    'What are the default and maximum worker.readTimeout?']) {
    expect(discoverDurationProcedure(question, titles)).toEqual({ id: null, reason: 'ambiguous_procedure' });
  }
  expect(discoverDurationProcedure('What is the default worker.readTimeout?', [
    ...titles, { title: 'Another service `worker.readTimeout`', procedure_id: 'different' },
  ])).toEqual({ id: null, reason: 'ambiguous_procedure' });
  expect(discoverDurationProcedure('What is the default worker.readTimeout?', [
    { title: 'Service `worker.readTimeout` or `another field`', procedure_id: 'mixed' },
  ])).toEqual({ id: null, reason: 'unresolved_procedure' });
});
