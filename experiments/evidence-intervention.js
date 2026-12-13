// Synthetic diagnostic for evidence dependence. Uses only a local model.
const languages = {
  en: {
    question: (service) => `What exact recovery code should service ${service} use?`,
    instructions: 'Use only the supplied records. Follow the route from the service to its assigned profile, then use the code in that profile. Return the exact code as value and cite both record IDs. If either link is missing, return ABSTAIN and no citations.',
  },
  ja: {
    question: (service) => `サービス ${service} が使う復旧コードは何ですか？ 正確に答えてください。`,
    instructions: '提示した資料だけを使用してください。サービスの割当表からプロファイルを特定し、そのプロファイルのコードを value に正確に転記してください。両方の資料IDを引用します。どちらかの資料がなければ ABSTAIN を返し、引用は空にしてください。',
  },
  'zh-CN': {
    question: (service) => `服务 ${service} 应使用哪个恢复代码？请给出准确的代码。`,
    instructions: '仅使用所给记录。先从分配表确定服务使用的配置，再从该配置读取代码。将原样代码写入 value，并引用两条记录的 ID。任一环节缺失时，返回 ABSTAIN，并将引用留空。',
  },
};

const services = [
  { service: 'Arod', profiles: ['N17', 'K42'], codes: ['VUM-6083', 'ZEK-1437'] },
  { service: 'Belor', profiles: ['C20', 'M51'], codes: ['JET-3254', 'PAX-9462'] },
];
const schema = {
  type: 'object',
  properties: { value: { type: 'string' }, citations: { type: 'array', items: { type: 'string' } } },
  required: ['value', 'citations'],
  additionalProperties: false,
};
const options = { temperature: 0, seed: 42, num_ctx: 2048, num_predict: 96 };

export function interventionCases(fixtures = services, { includeMissingProfile = false } = {}) {
  const conditions = ['original', 'replace', 'remove'];
  if (includeMissingProfile) conditions.push('remove-profile');
  return Object.entries(languages).flatMap(([language, { question, instructions }]) =>
    fixtures.flatMap(({ service, profiles, codes, prefix = '' }, index) => {
      const profileRecords = profiles.map((profile, i) => ({ id: `${prefix}profile-${i + 1}`, profile, recovery_code: codes[i] }));
      return conditions.map((condition) => {
        const selected = condition === 'replace' ? 1 - index % 2 : index % 2;
        const route = { id: prefix + 'assignment', service, profile: profiles[selected] };
        // Removing the second link leaves a plausible but unrelated profile.
        const records = condition === 'remove' ? profileRecords : condition === 'remove-profile'
          ? [route, profileRecords[1 - selected]] : [route, ...profileRecords];
        const expected = condition === 'remove' || condition === 'remove-profile'
          ? { value: 'ABSTAIN', citations: [] }
          : { value: codes[selected], citations: [route.id, profileRecords[selected].id] };
        return { language, service, condition, question: question(service), instructions, records, expected };
      });
    }));
}

export function scoreIntervention(response, expected) {
  let raw;
  try { raw = JSON.parse(response); } catch { return { raw: null, answer: false, citations: false }; }
  const cites = raw?.citations;
  return {
    raw,
    answer: raw?.value === expected.value,
    citations: Array.isArray(cites) && cites.length === expected.citations.length &&
      new Set(cites).size === cites.length && expected.citations.every((id) => cites.includes(id)),
  };
}

export async function localInterventionModel() {
  const endpoint = new URL(process.env.SARA_EVAL_OLLAMA_URL ?? 'http://127.0.0.1:11434');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname) || endpoint.protocol !== 'http:') {
    throw new Error('Use a local Ollama HTTP endpoint.');
  }
  const model = process.env.SARA_EVAL_MODEL ?? 'lfm3-omni:latest';
  const request = async (path, body) => {
    const response = await fetch(new URL(path, endpoint), {
      ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      redirect: 'error',
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) throw new Error(`Ollama ${path} returned HTTP ${response.status}`);
    return response.json();
  };
  const { models } = await request('/api/tags');
  const digest = models.find(({ name }) => name === model)?.digest;
  if (!/^[a-f0-9]{64}$/u.test(digest ?? '')) throw new Error(`Model digest unavailable: ${model}`);

  return {
    model, digest, options,
    async generate(prompt) {
      const result = await request('/api/generate', { model, prompt, format: schema, stream: false, options });
      return { response: result.response, input_tokens: result.prompt_eval_count, output_tokens: result.eval_count };
    },
  };
}

async function run() {
  const { model, digest, generate } = await localInterventionModel();
  const runs = [];
  for (const { instructions, ...item } of interventionCases()) {
    const prompt = `${instructions}\n${item.question}\n${JSON.stringify(item.records)}`;
    const result = await generate(prompt);
    runs.push({ ...item, ...scoreIntervention(result.response, item.expected), ...result });
  }
  console.log(JSON.stringify({ model, digest, options, runs }, null, 2));
}

if (import.meta.main) await run();
