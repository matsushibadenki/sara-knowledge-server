import { expect, test } from 'bun:test';
import { extractEditionProseAssertion, normalizeProseValue } from '../src/services/edition-prose.js';

test('normalizes multilingual duration statements and exact decimal units', () => {
  const key = 'request-timeout';
  for (const text of [
    'Set the request timeout to 30000 ms.',
    'Requests time out after 0.5 minutes.',
    'リクエストのタイムアウトは３０秒とする。',
    '请求超时时间设为 ０．５ 分钟。',
  ]) expect(extractEditionProseAssertion(text, key)).toEqual({ key, value: '30000 ms' });
  expect(normalizeProseValue(key, '0.025 s')).toBe('25 ms');
  expect(normalizeProseValue(key, '0.0005 s')).toBeNull();
});

test('recognizes retry counts and disabled retry policies without conflating the fields', () => {
  const count = 'maximum-retries';
  const auto = 'automatic-retry';
  const text = 'Requests may be retried up to 4 times. Do not retry automatically.';
  expect(extractEditionProseAssertion(text, count)).toEqual({ key: count, value: '4' });
  expect(extractEditionProseAssertion(text, auto)).toEqual({ key: auto, value: 'disabled' });
  expect(extractEditionProseAssertion('再試行の上限を４回に設定する。', count)).toEqual({ key: count, value: '4' });
  expect(extractEditionProseAssertion('自动重试已禁用。', auto)).toEqual({ key: auto, value: 'disabled' });
  expect(extractEditionProseAssertion('The maximum attempts is 4.', count)).toBeNull();
});

test('holds on qualified, ambiguous, unrelated and truncated text', () => {
  const key = 'request-timeout';
  for (const text of [
    'Example: Request timeout is 30 seconds.',
    'If running a dry run. Request timeout is 30 seconds.',
    'Request timeout is 30 seconds. It applies only if the node is in staging.',
    'リクエストのタイムアウトは30秒です。ただしテスト環境の場合。',
    '请求超时时间设为30秒。示例。',
    'Request timeout must be at least 30 seconds.',
    'Connection timeout is 30 seconds.',
    'Request timeout is 30 seconds. Request timeout is 40 seconds.',
    'Request timeout is 30 seconds. Request timeout is not 30 seconds.',
    'Request timeout is 30 seconds. ' + 'x'.repeat(2000),
  ]) expect(extractEditionProseAssertion(text, key)).toBeNull();
  expect(extractEditionProseAssertion('Request timeout is 30 seconds. 请求超时为30000毫秒。', key))
    .toEqual({ key, value: '30000 ms' });
});
