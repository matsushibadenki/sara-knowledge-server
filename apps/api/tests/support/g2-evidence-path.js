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

// Only an accepted exact answer can receive citations from the verified path.
// Resolve those references again in the context that actually reached the model.
export function verifyPathCitations(path, context, value, cited) {
  if (path?.status !== 'complete' || !nonempty(value) || value === 'ABSTAIN') return null;
  const byId = new Map(context.map((item) => [item.id, item]));
  const required = path.ids.map((id) => byId.get(id));
  if (!required.every((item) => item?.supports)) return null;
  const terminal = required.at(-1);
  if (!cited.some(({ id }) => id === terminal.id) || value !== terminal.link.to ||
      value !== JSON.parse(terminal.text).symbol) return null;
  const repaired = cited.length !== required.length || !required.every(({ id }) => cited.some((item) => item.id === id));
  return { citations: repaired ? required : cited, repaired };
}
