import { expect, test } from 'bun:test';
import {
  checkEvidencePath, orderedPathEvidence, orderedPathPrompt, verifyPathCitations, verifyPathValue,
} from './g2-evidence-path.js';

const path = { start: 'submit', relations: ['returns', 'reads'] };
const root = { id: 'root', supports: true, link: { from: 'submit', relation: 'returns', to: 'Future' } };
const leaf = { id: 'leaf', supports: true, link: { from: 'Future', relation: 'reads', to: 'result' } };

test('requires every ordered link even with an eligible distractor', () => {
  expect(checkEvidencePath([leaf, root], path)).toEqual({ status: 'complete', ids: ['root', 'leaf'] });
  expect(checkEvidencePath([leaf], path)).toEqual({ status: 'missing', ids: [] });
  expect(checkEvidencePath([root, { ...leaf, link: { ...leaf.link, from: 'Task' } }], path))
    .toEqual({ status: 'missing', ids: ['root'] });
  expect(checkEvidencePath([root, { ...leaf, supports: false }], path).status).toBe('missing');
});

test('ambiguous and cyclic paths do not pass the completeness check', () => {
  expect(checkEvidencePath([root, leaf, { ...leaf, id: 'other' }], path).status).toBe('ambiguous');
  expect(checkEvidencePath([root, { ...leaf, link: { ...leaf.link, to: path.start } }], path).status).toBe('invalid');
  expect(() => checkEvidencePath([root], { ...path, relations: [] })).toThrow('Invalid evidence path');
});

test('complete citations come from the supplied path for a supported exact value', () => {
  const end = { ...leaf, text: '{"symbol":"result"}' };
  const other = { id: 'other', supports: true };
  const context = [other, end, root];
  const checked = checkEvidencePath(context, path);
  expect(verifyPathCitations(checked, context, 'result', [end, other]))
    .toEqual({ citations: [root, end], repaired: true });
  expect(verifyPathCitations(checked, context, 'result', [end, root]))
    .toEqual({ citations: [end, root], repaired: false });
  expect(verifyPathCitations(checked, context, 'wrong', [end])).toBeNull();
  expect(verifyPathCitations(checked, [end], 'result', [end])).toBeNull();
  expect(verifyPathCitations(checked, context, 'ABSTAIN', [])).toBeNull();
});

test('ordered prompts include only the verified passages, with the answer passage second', () => {
  const first = { ...root, text: '{"symbol":"submit","description":"returns a Future"}' };
  const last = { ...leaf, text: '{"symbol":"result","description":"waits for the value"}' };
  const ranked = [last, { id: 'distractor', text: 'unrelated' }, first];
  const checked = checkEvidencePath(ranked, path);
  const passages = orderedPathEvidence(checked, ranked);
  expect(passages).toEqual([first, last]);
  const prompt = orderedPathPrompt('戻り値を得るメソッドは何ですか？', passages);
  expect(prompt).toContain('Returned object evidence: returns a Future\nMethod evidence: waits for the value\nMethod: result');
  expect(prompt).not.toContain('unrelated');
  expect(verifyPathValue(checked, ranked, 'result')).toEqual(passages);
  expect(verifyPathValue(checked, ranked, 'Future')).toBeNull();
  expect(verifyPathValue(checked, [last], 'result')).toBeNull();
  expect(orderedPathEvidence(checked, ranked.slice(0, 2))).toBeNull();
  expect(orderedPathEvidence({ status: 'missing', ids: ['root'] }, ranked)).toBeNull();
});
