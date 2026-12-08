// Only compare explicit settings with a well-defined unit or meaning.
export const proseAssertionKeys = ['request-timeout', 'maximum-retries', 'automatic-retry'];

const duration = '(\\d{1,9}(?:\\.\\d{1,6})?)\\s*(milliseconds?|ms|seconds?|s|minutes?|min|ミリ秒|毫秒|秒钟|秒|分(?:钟)?)';
const bareDuration = new RegExp(`^${duration}$`, 'u');
const durations = [
  new RegExp(`^(?:(?:the )?request timeout (?:is(?: set to)?|must be)|set the request timeout to|requests? times? out after) ${duration}$`, 'u'),
  new RegExp(`^(?:リクエスト(?:の)?タイムアウト|要求タイムアウト)(?:は|を)\\s*${duration}(?:とする|に設定する|です)?$`, 'u'),
  new RegExp(`^请求超时(?:时间)?(?:为|设为|设置为|是)\\s*${duration}$`, 'u'),
];
const retries = [
  /^(?:(?:the )?maximum (?:number of )?retries (?:is(?: set to)?|must be) |(?:requests? (?:may|can) be retried|retry) (?:at most|up to) )(\d{1,9})(?: times)?$/u,
  /^(?:最大再試行回数|再試行の上限)(?:は|を)\s*(\d{1,9})\s*回(?:とする|に設定する|です)?$/u,
  /^(?:请求(?:最多|至多)重试|(?:最大重试次数|重试次数上限)(?:为|设为|设置为))\s*(\d{1,9})\s*次$/u,
];
const enable = /^(?:automatic retr(?:y is|ies are) enabled|retry automatically|自動再試行(?:は有効(?:です)?|を有効にする)|(?:开启|启用)自动重试|自动重试已启用)$/u;
const disable = /^(?:automatic retr(?:y is|ies are) disabled|do not retry automatically|自動再試行(?:は無効(?:です)?|を無効にする|を行わない)|(?:关闭|禁用)自动重试|自动重试已禁用)$/u;
const qualified = /(?:```|^\s*>|\b(?:examples?|if|unless|except|previously|formerly|proposed|draft|staging only)\b|例\s*[:：]|場合|ただし|以前は|以下.*例|示例|例如|如果|仅当|除非|此前)/imu;
const mentions = {
  'request-timeout': /request timeout|requests? times? out|リクエスト(?:の)?タイムアウト|要求タイムアウト|请求超时/u,
  'maximum-retries': /maximum (?:number of )?retries|retr(?:y|ied) (?:at most|up to)|最大再試行回数|再試行の上限|最大重试次数|重试次数上限|(?:最多|至多)重试/u,
  'automatic-retry': /automatic retr(?:y|ies)|retry automatically|自動再試行|自动重试/u,
};

function firstMatch(patterns, clause) {
  for (const pattern of patterns) {
    const result = pattern.exec(clause);
    if (result) return result;
  }
  return null;
}

function durationValue(amount, unit) {
  const [whole, fraction = ''] = amount.split('.');
  const denominator = 10n ** BigInt(fraction.length);
  const milliseconds = /^(?:milli|ms$|ミリ秒|毫秒)/u.test(unit) ? 1n
    : /^(?:min|分)/u.test(unit) ? 60000n : 1000n;
  const numerator = BigInt(whole + fraction) * milliseconds;
  if (numerator === 0n || numerator % denominator !== 0n) return null;
  return `${numerator / denominator} ms`;
}

export function normalizeProseValue(key, value) {
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFKC').toLowerCase().trim();
  if (key === 'request-timeout') {
    const match = bareDuration.exec(normalized);
    return match ? durationValue(match[1], match[2]) : null;
  }
  if (key === 'maximum-retries') return /^\d{1,9}$/u.test(normalized) ? String(Number(normalized)) : null;
  return key === 'automatic-retry' && ['enabled', 'disabled'].includes(normalized) ? normalized : null;
}

export function extractEditionProseAssertion(text, key) {
  // A capped excerpt can hide qualifiers or additional assignments.
  if (typeof text !== 'string' || !text.length || !proseAssertionKeys.includes(key) || Array.from(text).length >= 2000) return null;
  const normalized = text.normalize('NFKC').toLowerCase();
  if (qualified.test(normalized)) return null;

  const values = new Set();
  for (const sentence of normalized.split(/\r?\n|[。!?]+|\.(?=\s|$)/u)) {
    const clause = sentence.trim().replace(/^[-*]\s+/u, '').replace(/\s+/gu, ' ');
    let value = null;
    if (key === 'request-timeout') {
      const match = firstMatch(durations, clause);
      if (match) {
        value = durationValue(match[1], match[2]);
        if (value === null) return null;
      }
    } else if (key === 'maximum-retries') {
      const match = firstMatch(retries, clause);
      if (match) value = String(Number(match[1]));
    } else if (key === 'automatic-retry') {
      if (enable.test(clause)) value = 'enabled';
      else if (disable.test(clause)) value = 'disabled';
    }
    // A second mention in an unsupported form may qualify or contradict the
    // declaration we recognized. Do not silently choose the parsable clause.
    if (value === null && mentions[key].test(clause)) return null;
    if (value !== null) values.add(value);
  }
  return values.size === 1 ? { key, value: values.values().next().value } : null;
}
