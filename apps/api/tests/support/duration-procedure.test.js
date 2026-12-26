import { expect, test } from 'bun:test';
import { discoverDurationProcedure } from '../../src/services/duration-procedure.js';
import { selectUniqueDuration } from '../../src/services/duration-evidence.js';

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

test('binds the requested end of a range to the operation and holds mixed questions', () => {
  const candidate = (id, operator, value, passage) => ({ title: 'Relay Agent `worker.timer`', procedure_id: id,
    passage, assertion: JSON.stringify({ operator, value, unit: 'second' }) });
  const wait = candidate('wait', 'maximum', 70, 'The Relay Agent response wait ranges from 2 to 70 seconds.');
  const interval = candidate('cadence', 'maximum', 30, 'The Relay Agent check interval ranges from 5 to 30 seconds.');
  expect(discoverDurationProcedure('What is the longest Relay Agent wait for a response?', [interval, wait], 'en').id).toBe('wait');
  expect(discoverDurationProcedure('What is the longest Relay Agent polling interval?', [wait, interval], 'en').id).toBe('cadence');
  expect(discoverDurationProcedure('What is the longest Relay Agent interval or wait for a response?', [wait, interval], 'en').reason)
    .toBe('ambiguous_procedure');
  for (const passage of ['The Relay Agent default response wait range is 2 to 70 seconds.',
    'The Relay Agent response wait is at most 70 seconds, less than the default.']) {
    const row = candidate('wait', 'exact', 70, passage);
    expect(discoverDurationProcedure('What is the default Relay Agent wait for a response?', [row], 'en').id).toBeNull();
  }
});

test('isolates reviewed operators for one procedure while keeping same-bound conflicts', () => {
  const row = (id, operator, value) => ({ id, version_id: id, source_id: 'source', source_revision: 1,
    source_url: 'https://example.invalid', procedure_id: 'worker', edition_assertion: {
      key: 'duration', value: JSON.stringify({ operator, value, unit: 'second' }),
    } });
  const min = row('min', 'minimum', 2);
  const max = row('max', 'maximum', 70);
  expect(selectUniqueDuration('worker', [min, max], false, 'en').reason).toBe('ambiguous_evidence');
  expect(selectUniqueDuration('worker', [min, max], false, 'en', 'maximum').citation.id).toBe('max');
  expect(selectUniqueDuration('worker', [min, max], false, 'en', 'exact').reason).toBe('assertion_mismatch');
  expect(selectUniqueDuration('worker', [min, max, row('other', 'maximum', 71)], false, 'en', 'maximum').reason)
    .toBe('ambiguous_evidence');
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
    .toEqual({ id: null, reason: 'ambiguous_procedure' });
  expect(discoverDurationProcedure(question + ' `worker.unknownCycle`', [{ ...schedule, passage }], language))
    .toEqual({ id: null, reason: 'unresolved_procedure' });
});
