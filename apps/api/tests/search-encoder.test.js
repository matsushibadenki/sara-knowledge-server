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

test('a mirrored text value can be compacted without removing surrounding structured fields', () => {
  const title = '📖 Operating notes';
  const text = '設定例「a\\"b」🧪 の稼働確認。\n'.repeat(160);
  const content = { before: 'independent heading', text, after: { value: 'unique-setting' } };
  const legacy = chunkSearchText([title, text, JSON.stringify(content)].join(' '));
  const retained = chunkRecordSearchText({ title, text, content });

  expect(retained.length).toBeLessThan(legacy.length);
  for (const chunk of retained) expect(chunk).toEqual(legacy.find(({ ordinal }) => ordinal === chunk.ordinal));
  expect(retained.some(({ content }) => content.includes('independent heading'))).toBe(true);
  expect(retained.some(({ content }) => content.includes('unique-setting'))).toBe(true);
});

test('distinct and ambiguous JSON text and the original input limit still apply', () => {
  const title = 'Operating notes';
  const text = 'Use the verified configuration. '.repeat(85);
  for (const content of [
    { text, nested: { text } },
    { text: 'Additional context for the JSON input. '.repeat(85) },
  ]) {
    expect(chunkRecordSearchText({ title, text, content }))
      .toEqual(chunkSearchText([title, text, JSON.stringify(content)].join(' ')));
  }
  const oversized = 'abc'.repeat(6000);
  expect(() => chunkRecordSearchText({ title, text: oversized, content: { text: oversized } })).toThrow(RangeError);
});
