import { expect, test } from 'bun:test';
import { asksForEditionSeries, matchEditionSeries, matchPolicyGroup, statedEditionBoundary } from './support/g2-policy-context.js';

const evidence = (id, group, description) => ({
  id, relation_id: group, text: JSON.stringify({ description }),
});

test('selects better description below rank one and retains both sides of its policy group', () => {
  const unrelated = evidence('a', 'other', 'List current handlers and their thresholds');
  const support = evidence('b', 'target', 'Write a JSON object to a text stream');
  const counter = evidence('c', 'target', 'Use a separate output policy');
  expect(matchPolicyGroup('Write a JSON object into a text stream', [unrelated, support, counter]))
    .toEqual([support, counter]);
});

test('keeps rank order on weak matches and ignores the documented API label', () => {
  const first = evidence('a', 'first', 'This describes an unrelated directory');
  const second = evidence('b', 'second', 'cli.prepare — This describes another file');
  expect(matchPolicyGroup('cli.prepare', [first, second])).toEqual([first]);
  expect(matchPolicyGroup('cli.prepare', [])).toEqual([]);
});

test('normalizes full-width text for multilingual description matching', () => {
  const wrong = evidence('a', 'other', 'ログの出力レベルを取得');
  const right = evidence('b', 'target', 'ＣＳＶの先頭行を読み込む');
  expect(matchPolicyGroup('CSVの先頭行を読み込む', [wrong, right])).toEqual([right]);
});

test('extracts the explicitly stated edition boundary independently of the requested date', () => {
  const questions = [
    'Edition A of the operating note applies until 2025-06-01 (exclusive); edition B applies from that date. Which edition was effective on 2025-04-01?',
    '運用メモのA版は2025-06-01の前日まで、B版は当日から適用されます。2025-06-01に有効な版はどれですか？',
    '操作说明 A 版适用至 2025-06-01（不含当日），B 版自该日起适用。2025-07-01 适用哪个版本？',
  ];
  for (const question of questions) expect(statedEditionBoundary(question)).toBe('2025-06-01');
  expect(statedEditionBoundary('Which edition was effective on 2025-06-01?')).toBeNull();
});

test('recognizes an operating-note query with an as-of day but no edition cutoff in three languages', () => {
  for (const prompt of [
    'Which API did the applicable note prescribe on 2025-05-31?',
    '2025-06-01に適用された運用メモが指定するAPIはどれですか？',
    '2025-07-01 当日适用的操作说明指定哪个 API？',
  ]) {
    expect(asksForEditionSeries(prompt)).toBeTrue();
    expect(statedEditionBoundary(prompt)).toBeNull();
  }
  expect(asksForEditionSeries('Which editions were effective on 2025-06-01?')).toBeFalse();
});

test('identifies one relevant series independently of rank and holds when no clear series matches', () => {
  const list = evidence('a', 'list', 'List entries in archive order');
  const write = evidence('b', 'write', 'Write a string as a new entry');
  const tie = evidence('c', 'tie', 'List entries in archive order');
  expect(matchEditionSeries('List entries in archive order', [write, list])).toEqual([list]);
  expect(matchEditionSeries('List entries in archive order', [list, tie])).toEqual([]);
  expect(matchEditionSeries('Operate the tool', [write, list])).toEqual([]);
});

test('holds for explicit alternatives that match distinct series', () => {
  const list = evidence('a', 'list', 'List entries in archive order');
  const write = evidence('b', 'write', 'Write a string or bytes as a new entry');
  expect(matchEditionSeries('List entries in archive order, or write a string as a new entry', [list, write])).toEqual([]);
  expect(matchEditionSeries('Write a string or bytes as a new entry', [list, write])).toEqual([write]);
});
