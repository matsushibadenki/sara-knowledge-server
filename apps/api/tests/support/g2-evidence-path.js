import { checkEvidencePath, orderedPathEvidence, validEvidencePath } from '../../src/services/evidence-path.js';

export { checkEvidencePath, orderedPathEvidence, validEvidencePath } from '../../src/services/evidence-path.js';

const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;

export function verifyPathValue(path, context, value) {
  const required = orderedPathEvidence(path, context);
  if (!required || !nonempty(value) || value === 'ABSTAIN') return null;
  const terminal = required.at(-1);
  return value === terminal.link.to && value === JSON.parse(terminal.text).symbol ? required : null;
}

export function verifyPathCitations(path, context, value, cited) {
  const required = verifyPathValue(path, context, value);
  if (!required || !cited.some(({ id }) => id === required.at(-1).id)) return null;
  const repaired = cited.length !== required.length || !required.every(({ id }) => cited.some((item) => item.id === id));
  return { citations: repaired ? required : cited, repaired };
}

export function orderedPathPrompt(question, evidence) {
  const [root, terminal] = evidence.map(({ text }) => JSON.parse(text));
  return [
    'Return JSON with one key, "value". Copy the method identifier from the Method field exactly.',
    'Question: ' + question,
    'Returned object evidence: ' + root.description,
    'Method evidence: ' + terminal.description,
    'Method: ' + terminal.symbol,
  ].join('\n');
}

const identifier = /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/u;
const isSymbol = (value) => typeof value === 'string' && value !== 'ABSTAIN' && identifier.test(value);

// This route is for an explicit terminal-symbol request. The caller supplies
// only evidence already admitted for the request's access and lifecycle scope.
export function resolveTerminalSymbol(path, evidence) {
  const hold = (reason) => ({ decision: 'abstain', reason, answer: null, citations: [] });
  if (!validEvidencePath(path) || new Set(evidence.map(({ id }) => id)).size !== evidence.length) {
    return hold('invalid');
  }
  const checked = checkEvidencePath(evidence, path);
  if (checked.status !== 'complete') return hold(checked.status);

  const ordered = orderedPathEvidence(checked, evidence);
  const [root, terminal] = ordered;
  if (!isSymbol(root.symbol) || root.symbol !== path.start ||
      !isSymbol(terminal.symbol) || terminal.symbol !== terminal.link.to ||
      ordered.some(({ ref }) => !ref?.key || !ref.url || !ref.fixture_record)) {
    return hold('invalid');
  }
  return { decision: 'answer', reason: null, answer: terminal.symbol, citations: ordered.map(({ ref }) => ref) };
}
