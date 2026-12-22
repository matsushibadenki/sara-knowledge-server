import { checkEvidencePath, orderedPathEvidence, validEvidencePath } from '../apps/api/tests/support/g2-evidence-path.js';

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
