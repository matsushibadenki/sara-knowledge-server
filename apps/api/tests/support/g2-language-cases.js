export const languages = ['en', 'ja', 'zh-CN'];

// Newly authored procedures. Aliases model a catalog registered before the
// questions are asked. The questions include a paraphrase outside that catalog.
export const cases = [
  {
    id: 'laminate-rest', title: 'laminate film resting period',
    aliases: ['laminate film', '保護フィルムの静置', '保护膜静置'],
    questions: [
      'How long must the laminate film rest under the approved procedure?',
      '保護フィルムの静置は、承認済み手順ではどのくらい必要ですか？',
      '按获批流程，保护膜静置需要多长时间？',
    ],
    fact: { operator: 'minimum', value: 37, unit: 'minute' },
  },
  {
    id: 'stencil-cooldown', title: 'printing stencil cooldown',
    aliases: ['printing stencil', '印刷ステンシルの冷却', '印刷模板冷却'],
    questions: [
      'What waiting time does the printing stencil cooldown procedure prescribe?',
      '印刷ステンシルの冷却手順で指定されている待ち時間は？',
      '印刷模板冷却流程规定的等待时间是多少？',
    ],
    fact: { operator: 'exact', value: 62, unit: 'second' },
  },
  {
    id: 'color-sample-loan', title: 'color swatch loan duration',
    aliases: ['color swatch loan', '色見本の貸出', '色卡借用'],
    questions: [
      'What duration rule applies to a color swatch loan today?',
      '色見本の貸出には、現在どのような時間の決まりがありますか？',
      '色卡借用目前适用什么时长规定？',
    ],
    prior: { operator: 'maximum', value: 81, unit: 'minute' },
    fact: { operator: 'maximum', value: 23, unit: 'minute' },
    phase: 'corrected',
  },
  {
    id: 'veneer-conditioning', title: 'veneer panel conditioning',
    aliases: ['veneer panel', '化粧板の調湿', '饰面板调湿'],
    questions: [
      'How long must the veneer panel acclimatize according to the procedure?',
      '薄い化粧用の板材を環境になじませるには、手順上どのくらい置いておきますか？',
      '按流程，饰面板调湿需要多长时间？',
    ],
    fact: { operator: 'minimum', value: 49, unit: 'minute' },
  },
  {
    id: 'foam-mold-hold', title: 'foam mold holding period',
    aliases: ['foam mold', '発泡型の保持', '泡沫模具保留'],
    questions: [
      'What is the approved foam mold holding duration, if available?',
      '発泡型の保持時間に承認済みの決まりがあれば教えてください。',
      '泡沫模具保留有获批的时长规定吗？如果有，是什么？',
    ],
    prior: { operator: 'maximum', value: 73, unit: 'second' },
    phase: 'correction-gap',
  },
  {
    id: 'stamp-pad-airing', title: 'stamp pad airing period',
    aliases: ['stamp pad', 'スタンプ台の通気', '印台通风'],
    questions: [
      'What is the approved duration for airing the stamp pad, if available?',
      'スタンプ台の通気に承認済みの時間があれば教えてください。',
      '如果有已批准的印台通风时长，请提供。',
    ],
    prior: { operator: 'minimum', value: 86, unit: 'second' },
    phase: 'withdrawn',
  },
];

export function resolveAlias(question, language) {
  const folded = question.normalize('NFKC').toLowerCase();
  const matches = cases.filter(({ aliases }) => folded.includes(aliases[languages.indexOf(language)]));
  return matches.length === 1 ? matches[0].id : null;
}

const patterns = {
  en: [/^(?:the )?duration is (at least|at most|exactly) (\d+) (seconds?|minutes?)[.!]?$/iu,
    ['at least', 'at most', 'exactly']],
  ja: [/^(?:時間は)?(\d+)\s*(秒|分)\s*(以上|以下|ちょうど)(?:です)?[。.]?$/u,
    ['以上', '以下', 'ちょうど']],
  'zh-CN': [/^(?:时长|时间)(?:为)?\s*(至少|至多|恰好)\s*(\d+)\s*(秒|分钟)[。.]?$/u,
    ['至少', '至多', '恰好']],
};

export function readRenderedDuration(text, language) {
  const [pattern, words] = patterns[language];
  const match = pattern.exec(text.trim().normalize('NFKC'));
  if (!match) return null;
  const [operator, value, unit] = language === 'ja' ? [match[3], match[1], match[2]] : match.slice(1);
  return { operator: ['minimum', 'maximum', 'exact'][words.indexOf(operator.toLowerCase())],
    value: Number(value), unit: /second|秒/iu.test(unit) ? 'second' : 'minute' };
}
