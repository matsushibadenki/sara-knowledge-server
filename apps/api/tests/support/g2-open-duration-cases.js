const probe = [
  'https://kubernetes.io/docs/concepts/workloads/pods/probes/#probe-configuration',
  ...['ja', 'zh-cn'].map((locale) => `https://kubernetes.io/${locale}/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/`),
];
const ecs = ['', 'ja_jp/', 'zh_cn/'].map((locale) =>
  `https://docs.aws.amazon.com/${locale}AmazonECS/latest/developerguide/task_definition_parameters.html`);
const cors = ['en-US', 'ja', 'zh-CN'].map((locale) =>
  `https://developer.mozilla.org/${locale}/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age`);
const seconds = (value, operator = 'exact') => ({ operator, value, unit: 'second' });

export const documents = [
  {
    id: 'probe-period', urls: probe, fact: seconds(10),
    title: ['Kubernetes probe `periodSeconds`', 'Kubernetesのプローブ `periodSeconds`', 'Kubernetes 探针 `periodSeconds`'],
    note: [
      'Kubernetes runs a probe at a default interval of 10 seconds when periodSeconds is omitted.',
      'Kubernetesのプローブは、periodSecondsを省略すると既定で10秒間隔で実行される。',
      'Kubernetes 的探针未配置 periodSeconds 时，默认每隔 10 秒运行一次。',
    ],
    questions: [
      'I left the probe period seconds unset. How often does Kubernetes run it by default?',
      'Kubernetesのプローブで period seconds を空欄にしたら、既定ではどれくらいの間隔で動きますか？',
      'Kubernetes 探针的 period seconds 没填，默认隔多久跑一次？',
    ],
  },
  {
    id: 'probe-timeout', urls: probe, fact: seconds(1),
    title: ['Kubernetes probe `timeoutSeconds`', 'Kubernetesのプローブ `timeoutSeconds`', 'Kubernetes 探针 `timeoutSeconds`'],
    note: [
      'Kubernetes gives a single probe attempt 1 second by default when timeoutSeconds is omitted.',
      'Kubernetesのプローブでは、timeoutSecondsを指定しないと、1回の応答待ちは既定で1秒。',
      'Kubernetes 的探针未填写 timeoutSeconds 时，单次检查默认最多等 1 秒。',
    ],
    questions: [
      'A Kubernetes probe is slow to respond. With timeoutSeconds unset, what wait does it get by default?',
      'Kubernetesのプローブがすぐ返ってきません。timeoutSeconds を入れなければ既定で何秒待ちますか？',
      'Kubernetes 探针响应很慢，没写 timeoutSeconds 的话默认会等多久？',
    ],
  },
  {
    id: 'fargate-start-limit', urls: ecs, fact: seconds(120, 'maximum'),
    title: ['AWS Fargate container `startTimeout`', 'AWS Fargateのコンテナ `startTimeout`', 'AWS Fargate 容器 `startTimeout`'],
    note: [
      'On Fargate Linux platform 1.3.0 or later, startTimeout for container dependencies has a maximum of 120 seconds.',
      'FargateのLinuxプラットフォーム1.3.0以降で、コンテナの依存関係を待つstartTimeoutの上限は120秒。',
      'Fargate Linux 平台 1.3.0 及以后，等待容器依赖项的 startTimeout 上限为 120 秒。',
    ],
    questions: [
      'My Fargate Linux 1.4 container depends on another. What is the maximum start timeout I can set?',
      'FargateのLinux 1.4で依存コンテナの準備を待つ start timeout は、最大で何秒にできますか？',
      '在 Fargate Linux 1.4 上等依赖容器就绪，start timeout 最长能设多久？',
    ],
  },
  {
    id: 'fargate-stop-default', urls: ecs, fact: seconds(30),
    title: ['AWS Fargate container `stopTimeout`', 'AWS Fargateのコンテナ `stopTimeout`', 'AWS Fargate 容器 `stopTimeout`'],
    note: [
      'On supported Fargate Linux platforms, an omitted stopTimeout gives a container 30 seconds to exit.',
      '対応するFargate Linux環境でstopTimeoutを省略すると、コンテナは強制終了まで30秒待ってもらえる。',
      'Fargate 的受支持 Linux 平台未设 stopTimeout 时，容器在被强制终止前有 30 秒退出。',
    ],
    questions: [
      'On Fargate Linux 1.4, if I leave stopTimeout alone, how long is the default grace before force killing the container?',
      'FargateのLinux 1.4で stopTimeout を指定しないと、強制終了まで既定で何秒猶予がありますか？',
      '在 Fargate Linux 1.4 上没设 stopTimeout，默认留多久让容器退出？',
    ],
  },
  {
    id: 'fargate-health-interval', urls: ecs, fact: seconds(30),
    title: ['AWS Fargate `healthCheck.interval`', 'AWS Fargateの `healthCheck.interval`', 'AWS Fargate 的 `healthCheck.interval`'],
    note: [
      'In a Fargate task definition, healthCheck.interval defaults to 30 seconds between checks.',
      'Fargateのタスク定義では、ヘルスチェックを繰り返す間隔の既定値は30秒。',
      'Fargate 任务定义中，容器运行状况检查的默认执行间隔为 30 秒。',
    ],
    questions: [
      'I added a container health check in Fargate. How often does it run with the default health check interval?',
      'Fargateでコンテナを見張る設定にしました。health check interval の既定値だと何秒ごとに確認しますか？',
      '给 Fargate 容器加了健康检查，用默认的 health check interval 会隔多久查一次？',
    ],
  },
  {
    id: 'cors-cache-default', urls: cors, fact: seconds(5),
    title: ['CORS preflight `Access-Control-Max-Age`', 'CORSプリフライト `Access-Control-Max-Age`', 'CORS 预检 `Access-Control-Max-Age`'],
    note: [
      'The CORS preflight cache duration defaults to 5 seconds without an Access-Control-Max-Age header.',
      'Access-Control-Max-Ageを送らない場合、CORSプリフライト結果のキャッシュは既定で5秒。',
      '不发送 Access-Control-Max-Age 时，CORS 预检结果默认缓存 5 秒。',
    ],
    questions: [
      'If the server omits Access-Control-Max-Age, how long does a CORS preflight result last by default?',
      'Access-Control-Max-Age をサーバーが返さないと、CORSの事前確認は既定で何秒使い回されますか？',
      '服务端没送 Access-Control-Max-Age，CORS 预检的结果默认能复用多久？',
    ],
  },
];

export const additionalQuestions = [
  { id: 'implicit-probe-period', target: 'probe-period', questions: [
    'With the Kubernetes probe configuration left as shipped, how often does the check run by default?',
    'Kubernetesのプローブで実行頻度を指定しなければ、既定ではどれくらいの間隔で確認しますか？',
    'Kubernetes 探针没有指定运行频率时，默认多久检查一次？',
  ] },
];
export const holds = [
  { id: 'two-probe-fields', distractors: ['probe-period', 'probe-timeout'], questions: [
    'I was told to use the default probe time. Was that periodSeconds or timeoutSeconds?',
    'プローブの時間を既定値にと言われました。periodSeconds と timeoutSeconds のどちらですか？',
    '别人说探针时间用默认值，指的是 periodSeconds 还是 timeoutSeconds？',
  ] },
  { id: 'unspecified-fargate-field', distractors: ['fargate-start-limit', 'fargate-stop-default', 'fargate-health-interval'], questions: [
    'What is the default wait for the Fargate container timing setting?',
    'Fargateのコンテナの時間設定は、既定で何秒待つようになっていますか？',
    'Fargate 容器的时间设置默认要等多久？',
  ] },
  { id: 'unreviewed-fargate-bound', distractors: ['fargate-stop-default'], questions: [
    'What is the minimum stopTimeout supported on Fargate Linux 1.4?',
    'FargateのLinux 1.4で stopTimeout に指定できる最小値は何秒ですか？',
    'Fargate Linux 1.4 的 stopTimeout 最小可以设多少秒？',
  ] },
];
