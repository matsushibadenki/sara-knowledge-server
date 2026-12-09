import { expect, test } from 'bun:test';
import { chunkRecordSearchText, chunkSearchText } from '../src/services/search-encoder.js';

test('an exact JSON mirror keeps the original windows covering the prose', () => {
  const title = '索引の検証';
  const first = 'この段落には検索で使用する確認事項が含まれています。';
  const last = '新版の境界条件は末尾に記載する。';
  const text = first + ('本文の検証 '.repeat(209)) + '\n\n' + last;
  const content = { text };
  const legacy = chunkSearchText([title, text, JSON.stringify(content)].join(' '));
  const chunks = chunkRecordSearchText({ title, text, content });

  expect(chunks.slice(0, 2)).toEqual(legacy.slice(0, 2));
  expect(chunks[1].content).toContain(last);
  expect(chunks.slice(2).map(({ content }) => content)).toContain(last);
  expect(chunks.some(({ ordinal }) => ordinal === legacy.at(-1).ordinal)).toBe(false);
});

test('structured JSON context and the original input limit still apply', () => {
  const title = 'Operating notes';
  const text = 'Use the verified configuration. '.repeat(85);
  for (const content of [
    { text, constraints: ['Review tokens before publication.'] },
    { text: 'Additional context for the JSON input. '.repeat(85) },
  ]) {
    expect(chunkRecordSearchText({ title, text, content }))
      .toEqual(chunkSearchText([title, text, JSON.stringify(content)].join(' ')));
  }
  const oversized = 'abc'.repeat(6000);
  expect(() => chunkRecordSearchText({ title, text: oversized, content: { text: oversized } })).toThrow(RangeError);
});
