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

test('finds a default cadence only when the approved passage corroborates the subject and value', () => {
  const examples = [
    ['en', 'Relay Agent', 'How often does the Relay Agent run the job by default?',
      'The Relay Agent runs the job every 20 seconds by default.'],
    ['ja', 'Relay エージェント', 'Relay エージェントは既定でどの間隔で処理しますか？',
      'Relay エージェントは既定で20秒間隔で処理を実行する。'],
    ['zh-CN', 'Relay 探针', 'Relay 探针默认多久检查一次？', 'Relay 探针默认每隔 20 秒检查一次。'],
  ];
  const assertion = JSON.stringify({ operator: 'exact', value: 20, unit: 'second' });
  for (const [language, subject, question, passage] of examples) {
    const schedule = { title: subject + ' `worker.cycleLength`', procedure_id: 'schedule', passage, assertion };
    expect(discoverDurationProcedure(question, [schedule], language)).toEqual({
      id: 'schedule', operator: 'exact', basis: 'approved_recurrence', reason: null,
    });
    expect(discoverDurationProcedure(question, [schedule, { ...schedule, procedure_id: 'other' }], language))
      .toEqual({ id: null, reason: 'ambiguous_procedure' });
    expect(discoverDurationProcedure(question, [{ ...schedule, passage: passage.replace('20', '30') }], language))
      .toEqual({ id: null, reason: 'unresolved_procedure' });
    expect(discoverDurationProcedure(question.replace('Relay ', ''), [schedule], language))
      .toEqual({ id: null, reason: 'unresolved_procedure' });
  }
  const [language, subject, question, passage] = examples[0];
  const schedule = { title: subject + ' `worker.cycleLength`', procedure_id: 'schedule', assertion };
  expect(discoverDurationProcedure(question, [{ ...schedule, passage: passage.replace('runs', 'does not run') }], language))
    .toEqual({ id: null, reason: 'unresolved_procedure' });
  expect(discoverDurationProcedure(question + ' Or is this the timeout?', [{ ...schedule, passage }], language))
    .toEqual({ id: null, reason: 'unresolved_procedure' });
  expect(discoverDurationProcedure(question + ' `worker.unknownCycle`', [{ ...schedule, passage }], language))
    .toEqual({ id: null, reason: 'unresolved_procedure' });
});
