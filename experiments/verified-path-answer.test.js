import { expect, test } from 'bun:test';
import { resolveTerminalSymbol } from './verified-path-answer.js';

const path = { start: 'Client.request', relations: ['returns', 'reads_value'] };
const ref = (id) => ({ key: 'manual', url: `https://example.invalid/manual#${id}`, fixture_record: id });
const root = { id: 'root', ref: ref('root'), supports: true, symbol: path.start,
  link: { from: path.start, relation: 'returns', to: 'Response' } };
const terminal = { id: 'terminal', ref: ref('terminal'), supports: true, symbol: 'Response.read',
  link: { from: 'Response', relation: 'reads_value', to: 'Response.read' } };

test('returns the Record symbol and its two cited records in traversal order', () => {
  const distractor = { ...terminal, id: 'other', symbol: 'Response.other',
    link: { ...terminal.link, relation: 'lists_values', to: 'Response.other' } };
  expect(resolveTerminalSymbol(path, [distractor, terminal, root])).toEqual({
    decision: 'answer', reason: null, answer: terminal.symbol, citations: [root.ref, terminal.ref],
  });
});

test('holds on missing or ambiguous edges without returning partial citations', () => {
  expect(resolveTerminalSymbol(path, [root])).toEqual({
    decision: 'abstain', reason: 'missing', answer: null, citations: [],
  });
  const competing = { ...terminal, id: 'competing', ref: ref('competing'), symbol: 'Response.read_all',
    link: { ...terminal.link, to: 'Response.read_all' } };
  expect(resolveTerminalSymbol(path, [root, terminal, competing])).toEqual({
    decision: 'abstain', reason: 'ambiguous', answer: null, citations: [],
  });
});

test('holds if an identifier, reference, or edge identity cannot be verified', () => {
  for (const evidence of [
    [root, { ...terminal, symbol: 'Response.other' }],
    [root, { ...terminal, symbol: 'call() now', link: { ...terminal.link, to: 'call() now' } }],
    [root, { ...terminal, ref: null }],
    [root, terminal, terminal],
  ]) {
    expect(resolveTerminalSymbol(path, evidence)).toEqual({
      decision: 'abstain', reason: 'invalid', answer: null, citations: [],
    });
  }
});
