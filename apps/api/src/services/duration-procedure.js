// Use the source's field name in the approved title. A path such as
// `healthCheck.interval` keeps generic field names scoped to their parent.
const field = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/iu;
const splitCamelCase = (text) => text.normalize('NFKC')
  .replace(/([a-z0-9])([A-Z])/gu, '$1 $2').replace(/([A-Z])([A-Z][a-z])/gu, '$1 $2')
  .toLowerCase();

const intent = {
  exact: /\bdefault\b|既定|デフォルト|初期値|默认|缺省/u,
  maximum: /\b(?:maximum|at most|upper (?:limit|bound))\b|上限|最大|最長|最长|最多/u,
  minimum: /\b(?:minimum|at least|lower (?:limit|bound))\b|下限|最小|最短|至少/u,
};

export function discoverDurationProcedure(question, titles) {
  const normalized = question.normalize('NFKC').toLowerCase();
  const operators = Object.keys(intent).filter((operator) => intent[operator].test(normalized));
  if (operators.length > 1) return { id: null, reason: 'ambiguous_procedure' };
  if (!operators.length) return { id: null, reason: 'unresolved_procedure' };

  const ids = new Set();
  for (const { title, procedure_id: id } of titles) {
    if (title.length > 500) continue;
    const parts = title.split('`');
    const name = parts[1];
    if (parts.length !== 3 || name.length > 100 || !field.test(name)) continue;
    const words = splitCamelCase(name).split(/[\s._-]+/u);
    if (words.length < 2) continue;
    const literal = name.toLowerCase().replaceAll('.', '\\.');
    const spelling = new RegExp(`(?<![a-z0-9_.-])(?:${literal}|${words.join('[\\s._-]+')})(?![a-z0-9_-]|\\.[a-z0-9])`, 'u');
    if (spelling.test(normalized)) ids.add(id);
  }
  if (ids.size > 1) return { id: null, reason: 'ambiguous_procedure' };
  if (!ids.size) return { id: null, reason: 'unresolved_procedure' };
  return { id: ids.values().next().value, operator: operators[0], reason: null };
}
