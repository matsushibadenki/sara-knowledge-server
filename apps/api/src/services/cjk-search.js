const japanese = new Intl.Segmenter('ja', { granularity: 'word' });
const chinese = new Intl.Segmenter('zh-CN', { granularity: 'word' });
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/u;
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}ー]/u;
const cjkWord = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const conversational = new Set([
  'から', 'した', 'する', 'でき', 'できる', 'です', 'どう', 'どこ', 'どんな', 'ない', 'なぜ',
  'たい', 'とき', 'ます', 'よい', 'ある', 'こと', 'よう', 'もの', 'いる', 'せる', 'では', 'として', 'ごと',
  '为什么', '怎么', '怎样', '如何', '可以', '一个', '这个', '这些', '哪些', '什么', '时候',
  '是否', '能够', '需要', '使用', '进行', '新的', '到了', '却没有', '期间', '几个', '中的', '作为',
]);
const broad = new Set([
  'pod', 'job', 'service', '节点', '服务', '资源', '容器', '应用',
  'ノード', 'コンテナ', 'リソース', 'アプリケーション',
]);

export function cjkBigrams(word) {
  if (!cjkWord.test(word)) return [];
  const points = Array.from(word);
  return points.slice(1).map((point, index) => points[index] + point);
}

export function cjkQuestion(text) {
  if (!cjk.test(text) || !/(?:\?|です|ます|たい)[。\s]*$/u.test(text)) return null;
  const segmenter = kana.test(text) ? japanese : chinese;
  const words = [...segmenter.segment(text)].filter(({ isWordLike }) => isWordLike).map(({ segment }) => segment);
  const identifiers = [...new Set(words.filter((word) => /^[A-Z][a-z]+(?:[A-Z][a-z0-9]+)+$/u.test(word))
    .map((word) => word.toLowerCase()))].slice(0, 4);
  const topical = words.map((word) => word.toLowerCase()).filter((word) => !conversational.has(word)
    && (cjkWord.test(word) ? Array.from(word).length >= 2 : /^[a-z][a-z0-9]{2,}$/u.test(word)));
  const terms = [...new Set(topical)].slice(0, 8);
  const pairs = terms.flatMap((first, index) => terms.slice(index + 1)
    .filter((second) => !(broad.has(first) && broad.has(second)) && !first.includes(second) && !second.includes(first))
    .map((second) => ({ parts: [first, second], cutoff: 0.15 })));
  const cues = terms.filter((term) => cjkWord.test(term) && !broad.has(term)).map(cjkBigrams);
  return pairs.length || identifiers.length ? { embeddingText: terms.join(' '), pairs, identifiers, cues } : null;
}
