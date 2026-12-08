import { expect, test } from 'bun:test';
import { matchPolicyGroup } from './support/g2-policy-context.js';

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
