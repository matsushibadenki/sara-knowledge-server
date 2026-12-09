import { sql } from 'drizzle-orm';
import { encodeSearchText } from './search-encoder.js';

const japanese = new Intl.Segmenter('ja', { granularity: 'word' });
const chinese = new Intl.Segmenter('zh-CN', { granularity: 'word' });
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/u;
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}ー]/u;
const cjkWord = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const singleHan = /^\p{Script=Han}$/u;
const grammaticalHan = /^[的了吗呢吧之并在和与及是]$/u;
const conversational = new Set([
  'から', 'した', 'する', 'でき', 'できる', 'です', 'どう', 'どこ', 'どんな', 'ない', 'なぜ',
  'たい', 'とき', 'ます', 'よい', 'ある', 'こと', 'よう', 'もの', 'いる', 'せる', 'では', 'として', 'ごと',
  '为什么', '怎么', '怎样', '如何', '可以', '一个', '这个', '这些', '哪些', '什么', '时候',
  '是否', '能够', '需要', '使用', '进行', '新的', '到了', '却没有', '期间', '几个', '中的', '作为',
  'まま', 'どの', '哪个', '还是', '一起',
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
  const segments = [...segmenter.segment(text)].filter(({ isWordLike }) => isWordLike);
  const words = segments.map(({ segment }) => segment);
  const identifiers = [...new Set(words.filter((word) => /^[A-Z][a-z]+(?:[A-Z][a-z0-9]+)+$/u.test(word))
    .map((word) => word.toLowerCase()))].slice(0, 4);
  const topical = words.map((word) => word.toLowerCase()).filter((word) => !conversational.has(word)
    && (cjkWord.test(word) ? Array.from(word).length >= 2 : /^[a-z][a-z0-9]{2,}$/u.test(word)));
  const terms = [...new Set(topical)].slice(0, 8);
  const pairs = terms.flatMap((first, index) => terms.slice(index + 1)
    .filter((second) => !(broad.has(first) && broad.has(second)) && !first.includes(second) && !second.includes(first))
    .map((second) => ({ parts: [first, second], cutoff: 0.15 })));
  // Some segmenters emit technical Han words one character at a time. Recover
  // adjacent characters and preserve negation prefixes across a word boundary.
  const recovered = [];
  for (const [i, { segment, index }] of segments.entries()) {
    const next = segments[i + 1];
    if (!next || index + segment.length !== next.index || !singleHan.test(segment)) continue;
    if ((singleHan.test(next.segment) && !grammaticalHan.test(segment) && !grammaticalHan.test(next.segment))
        || (/^[未非]$/u.test(segment) && cjkWord.test(next.segment))) {
      recovered.push(segment + next.segment);
    }
  }
  const cjkTerms = [...new Set([...terms, ...recovered.slice(0, 6)])].filter((term) => cjkWord.test(term));
  const normalized = text.toLowerCase();
  const contextPairs = cjkTerms.flatMap((first, index) => cjkTerms.slice(index + 1)
    .filter((second) => !(broad.has(first) && broad.has(second)) && !first.includes(second) && !second.includes(first)
      && (normalized.indexOf(first) + first.length <= normalized.lastIndexOf(second)
        || normalized.indexOf(second) + second.length <= normalized.lastIndexOf(first)))
    .map((second) => ({
      first_term: first, second_term: second,
      grams: [...new Set([...cjkBigrams(first), ...cjkBigrams(second)])],
      pattern: `(${first}[^。！？!?]{0,32}${second}|${second}[^。！？!?]{0,32}${first})`,
    })));
  const cues = cjkTerms.map((term) => ({ term, grams: cjkBigrams(term), searchable: !broad.has(term) }));
  return pairs.length || identifiers.length || contextPairs.length
    ? { embeddingText: (terms.length ? terms : cjkTerms).join(' '), pairs, identifiers, cues, contextPairs }
    : null;
}

export function cjkCandidateCtes(localized, eligible, available, literalVersions, vectorRoom) {
  if (!localized.contextPairs.length) {
    const probes = localized.cues.filter(({ searchable }) => searchable).map(({ grams }) => ({ grams }));
    return sql`matching_versions AS MATERIALIZED (
      SELECT id FROM (
        (${literalVersions})
        UNION ALL
        SELECT hit.id
        FROM jsonb_to_recordset(${JSON.stringify(probes)}::jsonb) AS cue(grams text[])
        CROSS JOIN LATERAL (
          SELECT v.id ${available}
          AND v.cjk_search_bigrams @> cue.grams
          LIMIT 16
        ) hit
      ) matches GROUP BY id ORDER BY count(*) DESC, id LIMIT 129
    )`;
  }
  const cues = localized.cues.map((cue) => ({ ...cue,
    embedding: JSON.stringify(encodeSearchText(cue.term)),
  }));
  return sql`
    cjk_cues AS MATERIALIZED (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(cues)}::jsonb)
        AS cue(term text, grams text[], searchable boolean, embedding vector)
    ), cjk_pairs AS MATERIALIZED (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(localized.contextPairs)}::jsonb)
        AS pair(first_term text, second_term text, grams text[], pattern text)
    ), cjk_cue_hits AS MATERIALIZED (
      SELECT cue.term, hit.id
      FROM cjk_cues cue
      CROSS JOIN LATERAL (
        SELECT v.id ${eligible}
        AND ${vectorRoom} AND cue.searchable AND v.cjk_search_bigrams @> cue.grams
        LIMIT 17
      ) hit
    ), cjk_cue_counts AS MATERIALIZED (
      SELECT term, count(*) AS hits FROM cjk_cue_hits GROUP BY term
    ), cjk_pair_hits AS MATERIALIZED (
      SELECT pair.first_term, pair.second_term, hit.id
      FROM (
        SELECT pair.* FROM cjk_pairs pair
        JOIN cjk_cue_counts a ON a.term=pair.first_term AND a.hits=17
        JOIN cjk_cue_counts b ON b.term=pair.second_term AND b.hits=17
        ORDER BY cardinality(pair.grams) DESC, pair.first_term, pair.second_term LIMIT 4
      ) pair
      CROSS JOIN LATERAL (
        SELECT v.id ${available}
        AND v.cjk_search_bigrams @> pair.grams
        LIMIT 17
      ) hit
    ), cjk_specific_pairs AS MATERIALIZED (
      SELECT pair.pattern, a.embedding AS first_embedding, b.embedding AS second_embedding
      FROM cjk_pairs pair
      JOIN cjk_cues a ON a.term=pair.first_term
      JOIN cjk_cues b ON b.term=pair.second_term
      LEFT JOIN cjk_cue_counts ac ON ac.term=a.term
      LEFT JOIN cjk_cue_counts bc ON bc.term=b.term
      LEFT JOIN (
        SELECT first_term, second_term, count(*) AS hits
        FROM cjk_pair_hits GROUP BY first_term, second_term
      ) pair_count USING (first_term, second_term)
      WHERE (NOT a.searchable OR ac.hits IS NOT NULL)
        AND (NOT b.searchable OR bc.hits IS NOT NULL)
        AND (ac.hits < 17 OR bc.hits < 17 OR pair_count.hits < 17)
    ), matching_versions AS MATERIALIZED (
      SELECT id FROM (
        SELECT id, 3 AS weight FROM (${literalVersions}) literal
        UNION ALL
        SELECT hit.id, CASE WHEN count.hits < 17 THEN 2 ELSE 1 END
        FROM cjk_cue_hits hit JOIN cjk_cue_counts count USING (term)
        WHERE (SELECT count(*) FROM sample_chunks) > 128
        UNION ALL
        SELECT id, 4 FROM cjk_pair_hits
      ) matches GROUP BY id ORDER BY sum(weight) DESC, id LIMIT 129
    )`;
}
