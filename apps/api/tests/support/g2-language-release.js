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
