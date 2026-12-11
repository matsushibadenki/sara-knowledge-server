import { createHash } from 'node:crypto';

export const ENCODER = 'char-ngram-hash/1';
export const DIMENSIONS = 256;
export const MAX_RECORD_CHARS = 32_768;
const OVERLAPPING_CHUNK_STRIDE = 768;
const OVERLAPPING_CHUNK_WIDTH = 896;
const PASSAGE_START = Math.ceil(MAX_RECORD_CHARS / OVERLAPPING_CHUNK_STRIDE);
const MAX_PASSAGES = 64;

const cjkTerm = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]{4,}$/u;

export function queryFragmentPairs(terms) {
  // Require corroboration from separate words when the query has more than one.
  // Skip identifiers with digits or separators, which have their own matching rules.
  const words = [...new Set(terms.map((term) => term.toLowerCase()).filter((term) =>
    /^[a-z]{4,}$/u.test(term) || cjkTerm.test(term)))].slice(0, 3);
  const groups = words.map((word) => {
    const points = Array.from(word);
    const cjk = cjkTerm.test(word);
    const width = !cjk && points.length >= 8 ? 4 : 3;
    const offsets = points.length >= 3 * width ? [0, width, points.length - width] : [0, points.length - width];
    return {
      parts: offsets.map((offset) => points.slice(offset, offset + width).join('')),
      shortCjk: cjk && points.length <= 6,
    };
  });
  if (terms.length === 1 && words[0] && Array.from(words[0]).length >= 6) {
    const { parts } = groups[0];
    return parts.flatMap((first, index) => parts.slice(index + 1)
      .filter((second) => first !== second).map((second) => ({ parts: [first, second], cutoff: 0.25 })));
  }
  const pairs = new Map();
  for (const [index, group] of groups.entries()) {
    for (const other of groups.slice(index + 1)) {
      for (const first of group.parts) {
        for (const second of other.parts) {
          if (first === second) continue;
          const parts = [first, second].sort();
          const key = parts.join(' ');
          const cutoff = group.shortCjk && other.shortCjk ? 0.15 : 0.25;
          pairs.set(key, { parts, cutoff: Math.min(cutoff, pairs.get(key)?.cutoff ?? cutoff) });
        }
      }
    }
  }
  return [...pairs.values()];
}

function encodeWithGramCodes(text, gramCodes) {
  const points = Array.from(text.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' '));
  const vector = Array(DIMENSIONS).fill(0);
  for (let i = 0; i < points.length; i++) {
    let gram = '';
    for (let width = 1; width <= 3 && i + width <= points.length; width++) {
      gram += points[i + width - 1];
      let code = gramCodes.get(gram);
      if (code === undefined) {
        if (!/[\p{L}\p{N}\p{M}]/u.test(gram)) {
          code = 0;
        } else {
          const hash = createHash('sha256').update(gram).digest();
          code = (hash[0] + 1) * (hash[1] & 1 ? -1 : 1);
        }
        gramCodes.set(gram, code);
      }
      if (code) vector[Math.abs(code) - 1] += Math.sign(code);
    }
  }
  const norm = Math.hypot(...vector);
  return norm ? vector.map((value) => value / norm) : null;
}

export function encodeSearchText(text) {
  return encodeWithGramCodes(text, new Map());
}

function* searchWindows(text) {
  const points = Array.from(text);
  if (points.length > MAX_RECORD_CHARS) throw new RangeError('Record search text exceeds 32768 characters.');
  for (let i = 0; i < points.length; i += OVERLAPPING_CHUNK_STRIDE) {
    yield { ordinal: i / OVERLAPPING_CHUNK_STRIDE, content: points.slice(i, i + OVERLAPPING_CHUNK_WIDTH).join('') };
    if (i + OVERLAPPING_CHUNK_WIDTH >= points.length) break;
  }
}

function encodeWindows(windows, gramCodes) {
  const chunks = [];
  for (const window of windows) {
    const embedding = encodeWithGramCodes(window.content, gramCodes);
    if (embedding) chunks.push({ ...window, embedding });
  }
  return chunks;
}

export function chunkSearchText(text, gramCodes = new Map()) {
  return encodeWindows(searchWindows(text), gramCodes);
}

function keepRecordWindows(windows, prefix, json, text, content) {
  if (!text || content?.text !== text) return windows;
  const prefixLength = Array.from(prefix).length;
  const startOf = ({ ordinal }) => ordinal * OVERLAPPING_CHUNK_STRIDE;
  if (Object.keys(content).length === 1) {
    // Retain the original prose and the window that crosses its end.
    return windows.filter((window) => startOf(window) < prefixLength);
  }

  const field = JSON.stringify({ text }).slice(1, -1);
  const offset = json.indexOf(field);
  // A nested object may also contain the exact serialized field. A unique
  // match lets us locate the top-level value without dropping either copy by guess.
  if (offset < 0 || offset !== json.lastIndexOf(field)) return windows;
  const valueStart = offset + '"text":"'.length;
  const valueEnd = offset + field.length - 1;
  const start = prefixLength + 1 + Array.from(json.slice(0, valueStart)).length;
  const end = start + Array.from(json.slice(valueStart, valueEnd)).length;
  return windows.filter((window) => {
    const from = startOf(window);
    return from < start || from + OVERLAPPING_CHUNK_WIDTH > end;
  });
}

export function chunkRecordSearchText({ title, text, content }) {
  const gramCodes = new Map();
  const prefix = [title, text].filter(Boolean).join(' ');
  const json = JSON.stringify(content);
  const original = [...searchWindows([prefix, json].filter(Boolean).join(' '))];
  const chunks = encodeWindows(keepRecordWindows(original, prefix, json, text, content), gramCodes);
  if (original.length <= 1) return chunks;

  // Reserve the same paragraph ordinals as before, even when mirror windows
  // are elided. Reindexing an existing version is still additive.
  const prose = text || (typeof content?.text === 'string' ? content.text : '');
  const paragraphs = [...new Set(prose.split(/\r?\n(?:[^\S\r\n]*\r?\n)+/u).map((part) => part.trim()).filter(Boolean))];
  if (paragraphs.length < 2) return chunks;
  const seen = new Set(original.map((window) => window.content));
  const passages = [];
  for (const paragraph of paragraphs) {
    for (const chunk of chunkSearchText(paragraph, gramCodes)) {
      if (seen.has(chunk.content)) continue;
      seen.add(chunk.content);
      passages.push({ ...chunk, ordinal: PASSAGE_START + passages.length });
      if (passages.length === MAX_PASSAGES) return [...chunks, ...passages];
    }
  }
  return [...chunks, ...passages];
}
