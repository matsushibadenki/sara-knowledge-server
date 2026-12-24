// Paraphrases of localized MDN JavaScript reference pages. Dates and the
// procedure's choice of method are assigned separately by the benchmark.
const languages = [['en', 'en-US'], ['ja', 'ja'], ['zh-CN', 'zh-CN']];
const families = [
  {
    root: 'Map', node: 'ordered-iteration',
    overview: [
      'A Map stores key–value pairs and preserves the order in which keys were first inserted.',
      'Mapはキーと値の組を保持し、キーが最初に挿入された順序を維持する。',
      'Map 保存键值对，并保留键首次插入的顺序。',
    ],
    earlier: ['keys', 'Map.prototype.keys', [
      'The iterator yields the map keys in insertion order.',
      'キーを挿入順で列挙するイテレーターを返す。',
      '返回按插入顺序遍历键的迭代器。',
    ]],
    current: ['values', 'Map.prototype.values', [
      'The iterator yields the map values in insertion order.',
      '値を挿入順で列挙するイテレーターを返す。',
      '返回按插入顺序遍历值的迭代器。',
    ]],
  },
  {
    root: 'String', node: 'boundary-whitespace',
    overview: [
      'String represents text and provides methods for working with it.',
      'Stringはテキストを表し、テキストを処理するメソッドを備える。',
      'String 表示文本，并提供处理文本的方法。',
    ],
    earlier: ['trimStart', 'String.prototype.trimStart', [
      'This method returns a new string with leading whitespace removed.',
      '先頭の空白を取り除いた新しい文字列を返す。',
      '返回移除开头空白后的新字符串。',
    ]],
    current: ['trimEnd', 'String.prototype.trimEnd', [
      'This method returns a new string with trailing whitespace removed.',
      '末尾の空白を取り除いた新しい文字列を返す。',
      '返回移除末尾空白后的新字符串。',
    ]],
  },
  {
    root: 'Promise', node: 'concurrent-completion',
    overview: [
      'A Promise represents the eventual result of an asynchronous operation.',
      'Promiseは非同期処理の最終的な結果を表す。',
      'Promise 表示异步操作最终得到的结果。',
    ],
    earlier: ['race', 'Promise.race', [
      'The returned promise follows the first input to settle, whether it fulfills or rejects.',
      '返されるPromiseは、成功か失敗かを問わず、最初に決着した入力の結果に従う。',
      '返回的 Promise 跟随最先敲定的输入，无论兑现还是拒绝。',
    ]],
    current: ['any', 'Promise.any', [
      'The result fulfills with the first successful input and rejects if every input rejects.',
      '最初に成功した入力の値で履行され、すべての入力が失敗した場合は拒否される。',
      '以最先兑现的输入值兑现，所有输入均拒绝时才拒绝。',
    ]],
  },
];

export const editionPathCases = families.flatMap((family) => languages.map(([language, locale], index) => {
  const url = `https://developer.mozilla.org/${locale}/docs/Web/JavaScript/Reference/Global_Objects/${family.root}`;
  const root = {
    url, description: family.overview[index],
    path_edge: { symbol: family.root, from: family.root, relation: 'uses-procedure', to: family.node },
  };
  const terminal = ([method, symbol, descriptions]) => ({
    url: `${url}/${method}`, description: descriptions[index],
    path_edge: { symbol, from: family.node, relation: 'selects-method', to: symbol },
  });
  return {
    id: `${family.root}:${language}`, language,
    path: { start: family.root, relations: ['uses-procedure', 'selects-method'] },
    root, earlier: terminal(family.earlier), current: terminal(family.current),
  };
}));
