// Resolve a caller-declared path using only eligible evidence for this query.
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;

export function validEvidencePath(path) {
  return nonempty(path?.start) && Array.isArray(path.relations) &&
    path.relations.length === 2 &&
    path.relations.every(nonempty);
}

export function checkEvidencePath(evidence, path) {
  if (!validEvidencePath(path)) throw new Error('Invalid evidence path');
  let node = path.start;
  const visited = new Set([node]);
  const ids = [];
  for (const relation of path.relations) {
    const matches = evidence.filter(({ supports, link }) =>
      supports && link?.from === node && link?.relation === relation);
    if (!matches.length) return { status: 'missing', ids };
    if (matches.length > 1) return { status: 'ambiguous', ids };
    const { id, link } = matches[0];
    if (!nonempty(link.to) || visited.has(link.to) || ids.includes(id)) return { status: 'invalid', ids };
    ids.push(id);
    visited.add(link.to);
    node = link.to;
  }
  return { status: 'complete', ids };
}

export function orderedPathEvidence(path, context) {
  if (path?.status !== 'complete') return null;
  const byId = new Map(context.map((item) => [item.id, item]));
  const required = path.ids.map((id) => byId.get(id));
  return required.every((item) => item?.supports) ? required : null;
}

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
