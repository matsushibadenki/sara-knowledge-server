const alb = ['', 'ja_jp/', 'zh_cn/'].map((locale) =>
  `https://docs.aws.amazon.com/${locale}elasticloadbalancing/latest/application/target-group-health-checks.html`);
const cloud = ['', '?hl=ja', '?hl=zh-cn'].map((locale) =>
  `https://docs.cloud.google.com/run/docs/configuring/request-timeout${locale}`);
const cadenceTitle = ['ALB health check', 'ALB ヘルスチェック', 'ALB 运行状况检查'].map((subject) =>
  subject + ' `HealthCheckIntervalSeconds`');
const waitTitle = cadenceTitle.map((title) => title.replace('Interval', 'Timeout'));
const cadenceNote = [
  'For an ALB health check the interval between checks ranges from 5 to 300 seconds.',
  'ALB ヘルスチェックの実行間隔の範囲は5～300秒。',
  'ALB 运行状况检查的执行间隔范围为 5 至 300 秒。',
];
const waitNote = [
  'For an ALB health check the response wait ranges from 2 to 120 seconds.',
  'ALB ヘルスチェックの応答待ちの範囲は2～120秒。',
  'ALB 运行状况检查的响应等待时间范围为 2 至 120 秒。',
];

export const documents = [
  {
    id: 'alb-cadence-min', procedure: 'alb-check-cadence', urls: alb, title: cadenceTitle, note: cadenceNote,
    fact: { operator: 'minimum', value: 5, unit: 'second' },
    questions: [
      'What is the shortest interval I can set between ALB health checks?',
      'ALB のヘルスチェックを続けて実行する間隔は、最短で何秒にできますか？',
      'ALB 运行状况检查之间的间隔，最短可以设多久？',
    ],
  },
  {
    id: 'alb-cadence-max', procedure: 'alb-check-cadence', urls: alb, title: cadenceTitle, note: cadenceNote,
    fact: { operator: 'maximum', value: 300, unit: 'second' },
    questions: [
      'What is the longest interval I can leave between two ALB health checks?',
      'ALB で次のヘルスチェックを実行するまでの間隔は、最長で何秒ですか？',
      '两次 ALB 运行状况检查之间的间隔，最长可以设多久？',
    ],
  },
  {
    id: 'alb-wait-min', procedure: 'alb-check-response', urls: alb, title: waitTitle, note: waitNote,
    fact: { operator: 'minimum', value: 2, unit: 'second' },
    questions: [
      'What is the shortest time an ALB health check can wait for a response?',
      'ALB のヘルスチェック1回で応答を待つ時間は、最短で何秒にできますか？',
      'ALB 运行状况检查单次等待响应的时间，最短可以设多久？',
    ],
  },
  {
    id: 'alb-wait-max', procedure: 'alb-check-response', urls: alb, title: waitTitle, note: waitNote,
    fact: { operator: 'maximum', value: 120, unit: 'second' },
    questions: [
      'What is the longest time a single ALB health check can wait for a reply?',
      'ALB のヘルスチェック1回で、応答を待てる時間の上限は何秒ですか？',
      '一次 ALB 运行状况检查为了等到响应，最长可以设多久？',
    ],
  },
  {
    id: 'alb-instance-default', urls: alb,
    title: ['ALB instance health check `HealthCheckTimeoutSeconds`', 'ALB instance ヘルスチェック `HealthCheckTimeoutSeconds`',
      'ALB instance 运行状况检查 `HealthCheckTimeoutSeconds`'],
    note: [
      'An ALB health check for an instance target has a default response wait of 5 seconds.',
      'ALB の instance ターゲットのヘルスチェックでは、応答待ちの既定値は5秒。',
      'ALB 的 instance 目标运行状况检查默认等待响应 5 秒。',
    ],
    fact: { operator: 'exact', value: 5, unit: 'second' },
    questions: [
      'How long will an ALB health check with an instance target wait for a response by default?',
      'ALB の instance ターゲットのヘルスチェック1回で、既定では応答を何秒待ちますか？',
      'ALB 对 instance 目标做运行状况检查时，默认等待响应多久？',
    ],
  },
  {
    id: 'alb-lambda-default', urls: alb,
    title: ['ALB Lambda health check `HealthCheckTimeoutSeconds`', 'ALB Lambda ヘルスチェック `HealthCheckTimeoutSeconds`',
      'ALB Lambda 运行状况检查 `HealthCheckTimeoutSeconds`'],
    note: [
      'An ALB health check for a Lambda target has a default response wait of 30 seconds.',
      'ALB の Lambda ターゲットのヘルスチェックでは、応答待ちの既定値は30秒。',
      'ALB 的 Lambda 目标运行状况检查默认等待响应 30 秒。',
    ],
    fact: { operator: 'exact', value: 30, unit: 'second' },
    questions: [
      'For a Lambda target, how long does an ALB health check wait for a reply by default?',
      'ALB で Lambda をターゲットにしたヘルスチェックは、既定で応答を何秒待ちますか？',
      'ALB 的目标是 Lambda 时，运行状况检查默认等待响应多久？',
    ],
  },
  {
    id: 'cloud-run-default', procedure: 'cloud-run-response', urls: cloud,
    title: ['Cloud Run request `timeoutSeconds`', 'Cloud Run リクエスト `timeoutSeconds`', 'Cloud Run 请求 `timeoutSeconds`'],
    note: [
      'For a Cloud Run request the default timeout while waiting for a response is 5 minutes.',
      'Cloud Run のリクエストでは、応答待ちの既定値は5分。',
      'Cloud Run 的请求默认等待响应 5 分钟。',
    ],
    fact: { operator: 'exact', value: 5, unit: 'minute' },
    questions: [
      'How long does a Cloud Run request get to return a response before the default timeout?',
      'Cloud Run のリクエストは、初期設定のままだと応答を何分待つとタイムアウトしますか？',
      'Cloud Run 的请求没有改设置时，默认等待响应多长时间？',
    ],
  },
  {
    id: 'cloud-run-console-min', procedure: 'cloud-run-response', urls: cloud,
    title: ['Cloud Run console request `timeoutSeconds`', 'Cloud Run コンソール リクエスト `timeoutSeconds`',
      'Cloud Run 控制台 请求 `timeoutSeconds`'],
    note: [
      'In the Cloud Run console the request timeout range is 1 to 3600 seconds.',
      'Cloud Run コンソールで設定するリクエストのタイムアウトの範囲は1～3600秒。',
      'Cloud Run 控制台的请求超时范围为 1 至 3600 秒。',
    ],
    fact: { operator: 'minimum', value: 1, unit: 'second' },
    questions: [
      'In the Cloud Run console, what is the shortest wait for a request response that I can set?',
      'Cloud Run コンソールでリクエストの応答を待つ時間は、最短で何秒にできますか？',
      '在 Cloud Run 控制台给请求设置响应等待时长，最短能设多久？',
    ],
  },
];

export const holds = [
  { id: 'alb-default-unspecified-target', distractors: ['alb-instance-default', 'alb-lambda-default'], questions: [
    'How long does an ALB health check wait for a response by default?',
    'ALB のヘルスチェックでは、既定で応答を何秒待ちますか？',
    'ALB 运行状况检查默认等待响应多久？',
  ] },
  { id: 'alb-mixed-intent', distractors: ['alb-cadence-max', 'alb-wait-max'], questions: [
    'What is the maximum ALB health check interval or wait for a response?',
    'ALB のヘルスチェックの上限は、実行間隔と応答待ちのどちらですか？',
    'ALB 运行状况检查的上限，是指执行间隔还是响应等待？',
  ] },
  { id: 'alb-both-bounds', distractors: ['alb-wait-min', 'alb-wait-max'], questions: [
    'What are the minimum and maximum values for the ALB health check response wait?',
    'ALB のヘルスチェックの応答待ちの上限と下限は、それぞれ何秒ですか？',
    'ALB 运行状况检查的响应等待上限和下限分别是多少？',
  ] },
  { id: 'cloud-run-unknown-cadence', distractors: ['cloud-run-default', 'cloud-run-console-min'], questions: [
    'What is the default interval between Cloud Run requests?',
    'Cloud Run のリクエストを繰り返す実行間隔は、既定で何秒ですか？',
    'Cloud Run 请求的默认执行间隔是多少？',
  ] },
];

export const lateCases = {
  competition: 'alb-cadence-min',
  correction: 'alb-wait-min',
  withdrawal: 'cloud-run-default',
  scope: 'alb-wait-max',
};
