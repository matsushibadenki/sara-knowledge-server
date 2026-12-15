import { expect, test } from 'bun:test';
import {
  compareManuals, currentState, loadManuals, pageKey, rank, resolve, searchSnapshot, summarize,
} from './paired-manual-search.js';

test('one page per language, disjoint test topics, no operation labels in the index', () => {
  const dev = loadManuals();
  const holdout = loadManuals(true);
  expect(dev.documents).toHaveLength(45);
  expect(holdout.documents).toHaveLength(54);
  for (const group of Map.groupBy(holdout.documents, (d) => d.page).values()) {
    expect(group.map((d) => d.language).sort()).toEqual(['en-US', 'ja', 'zh-CN']);
    for (const item of group) expect(item).not.toHaveProperty('operation');
  }
  const seen = new Set(dev.documents.map((d) => d.url));
  for (const { expected } of holdout.questions) if (expected) expect(seen.has(expected)).toBe(false);
  for (const { documents, questions } of [dev, holdout]) {
    expect(new Set(questions.map((r) => r.q)).size * 2).toBe(questions.length);
    for (const r of questions) {
      expect(r.language).not.toBe(r.target);
      if (r.expected) expect(documents.find((d) => d.url === r.expected)?.language).toBe(r.target);
    }
  }
});

test('keep full paths and refuse unexpected page layouts', () => {
  const base = 'https://developer.mozilla.org/ja/docs/Web/API/Window/localStorage';
  expect(pageKey(base, 'ja')).toBe('https://developer.mozilla.org/docs/Web/API/Window/localStorage');
  expect(() => pageKey(base, 'zh-CN')).toThrow();
  expect(() => pageKey(base + '#unverified', 'ja')).toThrow();
  expect(() => pageKey('https://example.org/ja/docs/x', 'ja')).toThrow();
});

test('no guessing on ties, broken pairs, changed permissions or an incomplete scoring pool', () => {
  const { documents } = loadManuals();
  const state = currentState(documents);
  const source = documents[0];
  const target = documents.find((d) => d.page === source.page && d.language === 'ja');
  const q = 'Can a HorizontalPodAutoscaler add or remove replicas based on metrics?';
  const search = () => searchSnapshot(documents, state, 'en-US', 'ja', q);
  expect(search()).toBe(target.url);
  expect(rank([source, source], state, 'en-US', q).best).toBeUndefined();
  expect(resolve([...documents, target], state, source, 'ja')).toBeNull();
  expect(resolve(documents.filter((d) => d !== target), state, source, 'ja')).toBeNull();
  expect(resolve(documents, state, { ...source, page: documents.at(-1).page }, 'ja')).toBeNull();
  for (const d of [source, target]) {
    const original = state.get(d.url);
    for (const patch of [{ readable: false }, { approved: false }, { pin: 'new' }]) {
      state.set(d.url, { ...original, ...patch });
      expect(search()).toBeNull();
      expect(resolve(documents, state, source, 'ja')).toBeNull();
    }
    state.set(d.url, original);
  }
  state.delete(documents.find((d) => d.language === source.language && d !== source).url);
  expect(search()).toBeNull();
});

test('report paired retrieval and false hits separately, including the known typo failure', () => {
  for (const heldOut of [false, true]) {
    const { runs, lifecycle, removal } = compareManuals(heldOut);
    const totals = summarize(runs);
    expect(totals.paired.hits).toBeGreaterThan(totals.direct.hits);
    expect(totals.paired.hits).toBeGreaterThan(totals.shifted.hits);
    expect(totals.pairedAnchored).toEqual(heldOut
      ? { hits: 20, wrong: 0, held: 16, falseHits: 2, rejected: 10 }
      : { hits: 150, wrong: 0, held: 30, falseHits: 0, rejected: 54 });
    expect(lifecycle).toEqual({ checks: heldOut ? 132 : 900, returned: 0 });
    expect(removal).toEqual({ trials: heldOut ? 36 : 180, filteredReturns: heldOut ? 0 : 18,
      sourceReturns: 0, targetReturns: 0, unrelatedHits: 0 });
  }
});
