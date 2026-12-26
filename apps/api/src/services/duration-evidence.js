export function sameDuration(a, b) {
  return a?.operator === b.operator && a.value === b.value && a.unit === b.unit;
}

export function procedureBlock(procedure, citationProcedure) {
  if (!procedure) return 'unresolved_procedure';
  return citationProcedure === procedure ? null : 'procedure_mismatch';
}

const operators = {
  en: { minimum: 'at least', maximum: 'at most', exact: 'exactly' },
  ja: { minimum: '以上', maximum: '以下', exact: 'ちょうど' },
  'zh-CN': { minimum: '至少', maximum: '至多', exact: '恰好' },
};
const units = {
  en: { minute: 'minute', second: 'second' },
  ja: { minute: '分', second: '秒' },
  'zh-CN': { minute: '分钟', second: '秒' },
};

export function renderVerifiedDuration({ operator, value, unit }, language) {
  const bounds = operators[language];
  const labels = units[language];
  if (!bounds || !labels || !Object.hasOwn(bounds, operator) || !Object.hasOwn(labels, unit)
    || !Number.isSafeInteger(value) || value < 0) return null;

  const bound = bounds[operator];
  const label = labels[unit];
  if (language === 'en') return `Duration is ${bound} ${value} ${label}${value === 1 ? '' : 's'}.`;
  if (language === 'ja') return `時間は${value}${label}${bound}です。`;
  return `时长${bound}${value}${label}。`;
}

function readFact(row) {
  if (row.edition_assertion?.key !== 'duration') return null;
  try {
    const fact = JSON.parse(row.edition_assertion.value);
    return fact && Object.keys(fact).length === 3 ? fact : null;
  } catch { return null; }
}

export function selectUniqueDuration(procedure, rows, truncated, language, operator) {
  if (!procedure) return { reason: 'unresolved_procedure' };
  if (truncated || (!operator && rows.length > 1)) return { reason: 'ambiguous_evidence' };
  if (!rows.length) return { reason: 'missing_evidence' };
  if (rows.some((row) => procedureBlock(procedure, row.procedure_id))) return { reason: 'procedure_mismatch' };
  const claims = rows.map((row) => {
    const fact = readFact(row);
    return { row, fact, text: fact && renderVerifiedDuration(fact, language) };
  });
  if (claims.some(({ text }) => !text)) return { reason: 'invalid_evidence' };
  const matching = operator ? claims.filter(({ fact }) => fact.operator === operator) : claims;
  if (!matching.length) return { reason: 'assertion_mismatch' };
  if (matching.length !== 1) return { reason: 'ambiguous_evidence' };
  const [{ row, fact, text }] = matching;

  const { id, version_id, source_id, source_revision, source_url } = row;
  if (![id, version_id, source_id].every((id) => typeof id === 'string' && id) ||
    !Number.isSafeInteger(source_revision) || source_revision < 1 ||
    typeof source_url !== 'string' || !URL.canParse(source_url) || !['http:', 'https:'].includes(new URL(source_url).protocol)) {
    return { reason: 'invalid_evidence' };
  }
  return { reason: null, fact, text, citation: { id, version_id, source_id, source_revision, source_url } };
}
