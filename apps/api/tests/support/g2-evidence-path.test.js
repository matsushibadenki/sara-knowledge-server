import { expect, test } from 'bun:test';
import { checkEvidencePath } from './g2-evidence-path.js';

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
